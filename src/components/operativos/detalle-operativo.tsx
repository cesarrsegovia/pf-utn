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
import { formatearFecha, hoyLocal } from "@/lib/fechas";
import { mensajeDeError } from "@/lib/formularios";
import type { OperativoDetalleDto, ResultadoCambioEstado } from "@/services/operativos";
import type { InsumoOperativoDto } from "@/services/recetas";
import { FormularioCancelarOperativo } from "./formulario-cancelar-operativo";
import { FormularioOperativo } from "./formulario-operativo";
import { esVigente, textoCupo } from "./gestion-operativos";
import { AvisoFaltantes, bajoMinimoDe, faltantesDe, porAgotarseDe } from "./insumos-operativo";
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
            descripcion: "El operativo vuelve a estar en curso. Solo es posible si el stock alcanza para los turnos que quedan y supera el mínimo.",
            confirmar: "Reanudar",
          }
        : {
            titulo: "Iniciar operativo",
            descripcion: "El operativo pasará a estar en curso. Solo es posible el día programado y si el stock alcanza para sus turnos y supera el mínimo.",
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

/** Título del aviso de stock con el operativo en marcha, del problema más grave al más leve. */
function tituloStockEnMarcha(faltan: boolean, bajoMinimo: boolean, agotado: boolean): string {
  if (faltan) return "No alcanzan los insumos para los turnos que quedan.";
  if (bajoMinimo) return "Hay insumos para reponer antes de reanudar.";
  if (agotado) return "Hay insumos que no alcanzan para otro procedimiento.";
  return "Insumos por agotarse en este operativo.";
}

/**
 * Detalle de un operativo (F4): datos, cupo, personal, aviso de insumos faltantes y cuenta regresiva de insumos por agotarse, cambios de estado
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
  // En curso, los insumos se revalidan cada 30 s: la cuenta regresiva baja con cada
  // procedimiento que registran los veterinarios, sin recargar la página.
  const { data: insumos, mutate: mutarInsumos } = useSWR<InsumoOperativoDto[]>(
    `/api/operativos/${id}/insumos`,
    obtenerJson,
    { refreshInterval: operativo?.estado === "en_curso" ? 30_000 : 0 },
  );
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
  // El stock bajo el mínimo solo bloquea al iniciar o reanudar (programado o pausado).
  const bajoMinimo = operativo.estado === "programado" || reanudar ? bajoMinimoDe(insumos) : [];
  const avisarStock = faltantes.length > 0 || bajoMinimo.length > 0;
  // Cuenta regresiva (solo en marcha). Llegar a 0 es tan grave como un faltante: hay que actuar.
  const porAgotarse = enMarcha ? porAgotarseDe(insumos) : [];
  const agotado = porAgotarse.some((insumo) => insumo.procedimientos_restantes === 0);
  const graveEnMarcha = avisarStock || agotado;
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
      // Cierra el diálogo y refresca el stock para que el aviso muestre por qué no se pudo.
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
            {/* Iniciar: solo un operativo programado y el mismo día (la regla que valida el servidor). */}
            {puedeGestionar && operativo.estado === "programado" && operativo.fecha === hoyLocal() && (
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

      {/* Aviso único de stock (faltantes y bajo el mínimo): antes de iniciar (informativo)
          o con el operativo en marcha (con acciones: pausar y, si falta stock, suspender). */}
      {avisarStock && operativo.estado === "programado" && (
        <AvisoFaltantes
          titulo={faltantes.length > 0 ? "Falta stock para iniciar este operativo." : "Hay insumos para reponer antes de iniciar."}
          detalle="Registre el ingreso de esos insumos: para iniciarlo, el stock debe cubrir los turnos y superar el mínimo."
          faltantes={faltantes}
          bajoMinimo={bajoMinimo}
        />
      )}
      {/* En marcha, un solo cartel: rojo con acciones si hay faltantes, bajo mínimo al reanudar o
          un insumo agotado; amarillo e informativo si solo hay insumos por agotarse. */}
      {(avisarStock || porAgotarse.length > 0) && enMarcha && (
        <AvisoFaltantes
          grave={graveEnMarcha}
          titulo={tituloStockEnMarcha(faltantes.length > 0, bajoMinimo.length > 0, agotado)}
          detalle={!graveEnMarcha
            ? "Registre un ingreso de esos insumos para no interrumpir el operativo."
            : (reanudar
              ? "Reponga el stock (por encima del mínimo) para reanudarlo"
              : "Pause el operativo hasta reponer el stock") + (avisarStock ? " o suspéndalo." : ".")}
          faltantes={faltantes}
          bajoMinimo={bajoMinimo}
          porAgotarse={porAgotarse}
        >
          {graveEnMarcha && puedeGestionar && operativo.estado === "en_curso" && (
            <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
          )}
          {/* Suspender solo procede por falta de stock (regla del servidor); un insumo en 0 sin turnos
              que lo necesiten se resuelve finalizando. */}
          {avisarStock && puedeGestionar && (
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
