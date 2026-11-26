"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR, { useSWRConfig } from "swr";
import { ArrowLeft, Ban, CheckCircle2, OctagonX, Pause, Pencil, Play } from "lucide-react";
import { toast } from "sonner";
import { BadgeOperativo } from "@/components/comunes/badges-dominio";
import { ConfirmarDialogo } from "@/components/comunes/confirmar-dialogo";
import { EncabezadoPagina } from "@/components/comunes/encabezado-pagina";
import { ListadoTurnos } from "@/components/turnos/listado-turnos";
import { Button, buttonVariants } from "@/components/ui/button";
import { llamarApi, obtenerJson } from "@/lib/cliente-api";
import { formatearFecha } from "@/lib/fechas";
import { mensajeDeError } from "@/lib/formularios";
import type { OperativoDetalleDto, ResultadoCambioEstado } from "@/services/operativos";
import type { InsumoNecesarioDto } from "@/services/recetas";
import { FormularioCancelarOperativo } from "./formulario-cancelar-operativo";
import { FormularioOperativo } from "./formulario-operativo";
import { esVigente, textoCupo } from "./gestion-operativos";
import { AvisoFaltantes, faltantesDe } from "./insumos-operativo";
import { formatearCantidad } from "@/lib/cantidades";
import { PersonalOperativo } from "./personal-operativo";

/** Acciones de cambio de estado del detalle (ver `cambiarEstadoOperativo`). */
type AccionEstado = "en_curso" | "pausado" | "realizado" | "suspendido";

/** Título, descripción y botón del diálogo de confirmación de cada acción. */
function textosAccion(accion: AccionEstado, reanudar: boolean): { titulo: string; descripcion: string; confirmar: string } {
  switch (accion) {
    case "en_curso":
      return reanudar
        ? {
            titulo: "Reanudar operativo",
            descripcion: "El operativo vuelve a estar en curso. Solo es posible si el stock alcanza para los turnos que quedan.",
            confirmar: "Reanudar",
          }
        : {
            titulo: "Iniciar operativo",
            descripcion: "El operativo pasará a estar en curso. Solo es posible el día programado y si el stock alcanza para sus turnos.",
            confirmar: "Iniciar",
          };
    case "pausado":
      return {
        titulo: "Pausar operativo",
        descripcion: "Mientras esté pausado no se registran procedimientos ni se dan turnos nuevos. Podrá reanudarlo cuando se reponga el stock.",
        confirmar: "Pausar",
      };
    case "realizado":
      return {
        titulo: "Finalizar operativo",
        descripcion: "El operativo pasará a realizado. Los turnos que sigan pendientes o confirmados se cancelarán con el motivo \"No se presentó\".",
        confirmar: "Finalizar",
      };
    case "suspendido":
      return {
        titulo: "Suspender operativo",
        descripcion: "El operativo termina antes de tiempo por falta de insumos. Los turnos que quedan se cancelan con ese motivo y se avisa por correo a cada vecino.",
        confirmar: "Suspender",
      };
  }
}

/** Mensaje de éxito de cada acción. */
function mensajeExito(accion: AccionEstado, reanudar: boolean, turnosCancelados: number): string {
  switch (accion) {
    case "en_curso":
      return reanudar ? "Operativo reanudado" : "Operativo iniciado";
    case "pausado":
      return "Operativo pausado";
    case "realizado":
      return `Operativo finalizado. Turnos sin presentarse: ${turnosCancelados}`;
    case "suspendido":
      return `Operativo suspendido. Turnos cancelados: ${turnosCancelados}`;
  }
}

/**
 * Detalle de un operativo (F4): datos, cupo, personal, aviso de insumos faltantes, cambios de estado
 * (iniciar, pausar, reanudar, finalizar, suspender), cancelación y turnos. Si el stock no
 * alcanza, muestra un aviso con lo que falta (revisión docente).
 */
export function DetalleOperativo({ id, puedeGestionar, puedeCancelar, puedeGestionarTurnos }: {
  id: number;
  puedeGestionar: boolean;
  puedeCancelar: boolean;
  puedeGestionarTurnos: boolean;
}) {
  const { data: operativo, error, mutate } = useSWR<OperativoDetalleDto>(`/api/operativos/${id}`, obtenerJson);
  const { data: insumos, mutate: mutarInsumos } = useSWR<InsumoNecesarioDto[]>(`/api/operativos/${id}/insumos`, obtenerJson);
  const { mutate: mutarCache } = useSWRConfig();
  const [editando, setEditando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [accion, setAccion] = useState<AccionEstado | null>(null);

  const volver = (
    <Link href="/operativos" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft /> Volver
    </Link>
  );

  /** Recarga el cupo y los insumos necesarios: cambian con cada turno nuevo, cancelado o atendido. */
  async function actualizarCupoEInsumos() {
    await Promise.all([mutate(), mutarInsumos()]);
  }

  /**
   * Recarga el operativo, sus insumos y todos los listados de turnos en caché. Finalizar,
   * suspender o cancelar el operativo cambia el estado de sus turnos en el servidor.
   */
  async function actualizarOperativoYTurnos() {
    await Promise.all([
      actualizarCupoEInsumos(),
      // También la lista de operativos que admiten turnos (cambia al iniciar, pausar o finalizar).
      mutarCache(
        (clave) => typeof clave === "string" && (clave.startsWith("/api/turnos") || clave === "/api/operativos/opciones"),
      ),
    ]);
  }

  if (error) return <EncabezadoPagina titulo="Operativo no encontrado" descripcion={error.message} acciones={volver} />;
  if (!operativo) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  const reanudar = operativo.estado === "pausado";
  const enMarcha = operativo.estado === "en_curso" || operativo.estado === "pausado";
  const faltantes = faltantesDe(insumos);
  const bajoMinimo = (insumos ?? []).filter((insumo) => insumo.bajo_minimo);
  const textos = accion ? textosAccion(accion, reanudar) : null;

  /** Ejecuta la acción confirmada en el diálogo. */
  async function cambiarEstado() {
    if (!accion) return;
    try {
      const { turnosCancelados } = await llamarApi<ResultadoCambioEstado>(`/api/operativos/${id}/estado`, {
        metodo: "POST",
        cuerpo: { estado: accion },
      });
      toast.success(mensajeExito(accion, reanudar, turnosCancelados));
      setAccion(null);
      await actualizarOperativoYTurnos();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo cambiar el estado del operativo"));
      setAccion(null);
      await mutarInsumos();
    }
  }

  const vigente = esVigente(operativo.estado);
  return (
    <>
      <EncabezadoPagina
        titulo={`Operativo del ${formatearFecha(operativo.fecha)}`}
        descripcion={`${operativo.hora_inicio} a ${operativo.hora_fin} · ${operativo.lugar} (${operativo.zona}) · Cupo: ${textoCupo(operativo)}`}
        acciones={
          <>
            {volver}
            {puedeGestionar && vigente && (
              <Button variant="outline" onClick={() => setEditando(true)}><Pencil /> Editar</Button>
            )}
            {puedeGestionar && operativo.estado === "programado" && (
              <Button onClick={() => setAccion("en_curso")}><Play /> Iniciar</Button>
            )}
            {puedeGestionar && operativo.estado === "pausado" && (
              <Button onClick={() => setAccion("en_curso")}><Play /> Reanudar</Button>
            )}
            {puedeGestionar && operativo.estado === "en_curso" && (
              <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
            )}
            {puedeGestionar && enMarcha && (
              <Button onClick={() => setAccion("realizado")}><CheckCircle2 /> Finalizar</Button>
            )}
            {puedeGestionar && enMarcha && (
              <Button variant="destructive" onClick={() => setAccion("suspendido")}><OctagonX /> Suspender</Button>
            )}
            {puedeCancelar && operativo.estado === "programado" && (
              <Button variant="destructive" onClick={() => setCancelando(true)}><Ban /> Cancelar</Button>
            )}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <BadgeOperativo estado={operativo.estado} />
        {operativo.motivo_cancelacion && (
          <span className="text-sm text-muted-foreground">Motivo de cancelación: {operativo.motivo_cancelacion}</span>
        )}
      </div>

      {bajoMinimo.length > 0 && (operativo.estado === "programado" || reanudar) && (
        <div role="alert" className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <p className="font-semibold">Hay insumos que necesitan reposición</p>
          <p>Registrá un ingreso de stock en Insumos para superar el mínimo antes de {reanudar ? "reanudar" : "iniciar"}.</p>
          <ul className="mt-1 list-disc pl-5">
            {bajoMinimo.map((insumo) => (
              <li key={insumo.insumo_id}>
                {insumo.insumo}: {formatearCantidad(insumo.disponible, insumo.unidad)} disponibles ·
                mínimo {formatearCantidad(insumo.stock_minimo, insumo.unidad)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Aviso de stock: antes de iniciar (informativo) o con el operativo en marcha (con acciones). */}
      {faltantes.length > 0 && operativo.estado === "programado" && (
        <AvisoFaltantes
          titulo="Falta stock para iniciar este operativo."
          detalle="Registre el ingreso de esos insumos antes de iniciarlo."
          faltantes={faltantes}
        />
      )}
      {faltantes.length > 0 && enMarcha && (
        <AvisoFaltantes
          grave
          titulo="No alcanzan los insumos para los turnos que quedan."
          detalle={reanudar ? "Reponga el stock para reanudarlo o suspéndalo." : "Pause el operativo hasta reponer el stock o suspéndalo."}
          faltantes={faltantes}
        >
          {puedeGestionar && operativo.estado === "en_curso" && (
            <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
          )}
          {puedeGestionar && (
            <Button variant="destructive" onClick={() => setAccion("suspendido")}><OctagonX /> Suspender</Button>
          )}
        </AvisoFaltantes>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <PersonalOperativo operativo={operativo} puedeGestionar={puedeGestionar && vigente} onCambio={mutate} />
        <section>
          <h2 className="mb-3 text-lg font-semibold">Turnos</h2>
          <ListadoTurnos
            operativoId={id}
            puedeGestionar={puedeGestionarTurnos}
            permitirAlta={operativo.estado === "programado" || operativo.estado === "en_curso"}
            altaEnCurso={operativo.estado === "en_curso"}
            onCambio={() => void actualizarCupoEInsumos()}
          />
        </section>
      </div>

      {editando && (
        <FormularioOperativo
          operativo={operativo}
          onCerrar={() => setEditando(false)}
          onGuardado={async () => {
            setEditando(false);
            await mutate();
          }}
        />
      )}
      {cancelando && (
        <FormularioCancelarOperativo
          operativo={operativo}
          onCerrar={() => setCancelando(false)}
          onCancelado={async () => {
            setCancelando(false);
            await actualizarOperativoYTurnos();
          }}
        />
      )}
      <ConfirmarDialogo
        abierto={accion !== null}
        titulo={textos?.titulo ?? ""}
        descripcion={textos?.descripcion ?? ""}
        textoConfirmar={textos?.confirmar ?? ""}
        onConfirmar={cambiarEstado}
        onCerrar={() => setAccion(null)}
      />
    </>
  );
}
