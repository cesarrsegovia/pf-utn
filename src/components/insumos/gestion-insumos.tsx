"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { AccionesFila } from "@/components/comunes/acciones-fila";
import { BadgeEstado } from "@/components/comunes/badge-estado";
import { ConfirmarDialogo } from "@/components/comunes/confirmar-dialogo";
import { EncabezadoPagina } from "@/components/comunes/encabezado-pagina";
import { FiltroSelect } from "@/components/comunes/filtro-select";
import { ListadoPaginado } from "@/components/comunes/listado-paginado";
import type { Columna } from "@/components/comunes/tabla-datos";
import { Button } from "@/components/ui/button";
import { useEdicion } from "@/hooks/use-edicion";
import { useListado } from "@/hooks/use-listado";
import { formatearCantidad } from "@/lib/cantidades";
import { llamarApi } from "@/lib/cliente-api";
import { mensajeDeError } from "@/lib/formularios";
import type { InsumoDto } from "@/services/insumos";
import { ConsumoProcedimientos } from "./consumo-procedimientos";
import { FormularioInsumo } from "./formulario-insumo";
import { FormularioMovimiento } from "./formulario-movimiento";

/** Badge de alerta de stock: rojo si el stock actual está en o por debajo del mínimo. */
export function BadgeStock({ insumo }: { insumo: InsumoDto }) {
  return <BadgeEstado texto={insumo.bajo_minimo ? "Bajo mínimo" : "Normal"} tono={insumo.bajo_minimo ? "peligro" : "exito"} />;
}

/**
 * Pantalla de F6: listado con alerta de stock bajo, alta, edición y baja. El nombre abre el
 * detalle (historial de movimientos); el botón de la fila registra un ingreso o egreso directo.
 */
export function GestionInsumos({ puedeGestionar, puedeEditarReceta }: {
  puedeGestionar: boolean;
  /** Solo el administrador edita el consumo por procedimiento. */
  puedeEditarReceta: boolean;
}) {
  const listado = useListado<InsumoDto>("/api/insumos", { stock: "todos" });
  const edicion = useEdicion<InsumoDto>();
  // Insumo sobre el que se registra un movimiento de stock desde el listado (null: diálogo cerrado).
  const [aMover, setAMover] = useState<InsumoDto | null>(null);

  async function eliminar() {
    if (!edicion.aEliminar) return;
    try {
      await llamarApi(`/api/insumos/${edicion.aEliminar.id}`, { metodo: "DELETE" });
      toast.success("Insumo eliminado");
      edicion.cerrarEliminar();
      await listado.recargar();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo eliminar el insumo"));
    }
  }

  const columnas: Columna<InsumoDto>[] = [
    {
      titulo: "Nombre",
      celda: (i) => <Link href={`/insumos/${i.id}`} className="font-medium text-primary underline underline-offset-4">{i.nombre}</Link>,
    },
    { titulo: "Stock actual", celda: (i) => formatearCantidad(i.stock_actual, i.unidad) },
    { titulo: "Stock mínimo", celda: (i) => formatearCantidad(i.stock_minimo, i.unidad) },
    { titulo: "Estado", celda: (i) => <BadgeStock insumo={i} /> },
    ...(puedeGestionar
      ? [{
          titulo: "Acciones",
          className: "w-36 text-right",
          celda: (i: InsumoDto) => (
            <AccionesFila onEditar={() => edicion.abrirEdicion(i)} onEliminar={() => edicion.pedirEliminar(i)}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Registrar movimiento de ${i.nombre}`}
                title="Registrar ingreso o egreso de stock"
                onClick={() => setAMover(i)}
              >
                <ArrowLeftRight />
              </Button>
            </AccionesFila>
          ),
        }]
      : []),
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Insumos"
        descripcion="Stock de insumos veterinarios. Para sumar o descontar stock use el botón de movimiento (⇄) de cada fila; el nombre abre su historial."
        acciones={puedeGestionar && <Button onClick={edicion.abrirAlta}><Plus /> Nuevo insumo</Button>}
      />
      <ListadoPaginado
        listado={listado}
        columnas={columnas}
        claveFila={(i) => i.id}
        enlaceFila={(i) => `/insumos/${i.id}`}
        placeholderBusqueda="Buscar insumo"
        filtros={
          <FiltroSelect
            etiqueta="Stock"
            valor={listado.filtros.stock}
            opciones={[
              { valor: "todos", etiqueta: "Todos" },
              { valor: "bajo_minimo", etiqueta: "Bajo mínimo" },
            ]}
            onCambiar={(valor) => listado.filtrar("stock", valor)}
          />
        }
      />
      <ConsumoProcedimientos puedeEditar={puedeEditarReceta} />

      {edicion.formulario && (
        <FormularioInsumo
          insumo={edicion.formulario.registro}
          onCerrar={edicion.cerrarFormulario}
          onGuardado={async () => {
            edicion.cerrarFormulario();
            await listado.recargar();
          }}
        />
      )}
      {aMover && (
        <FormularioMovimiento
          insumo={aMover}
          onCerrar={() => setAMover(null)}
          onGuardado={async () => {
            setAMover(null);
            await listado.recargar();
          }}
        />
      )}
      <ConfirmarDialogo
        abierto={edicion.aEliminar !== null}
        titulo="Eliminar insumo"
        descripcion={`¿Eliminar ${edicion.aEliminar?.nombre}? Solo es posible si no tiene movimientos de stock ni usos en procedimientos.`}
        textoConfirmar="Eliminar"
        onConfirmar={eliminar}
        onCerrar={edicion.cerrarEliminar}
      />
    </>
  );
}
