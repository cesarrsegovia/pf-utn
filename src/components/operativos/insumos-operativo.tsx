"use client";

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { TablaDatos, type Columna } from "@/components/comunes/tabla-datos";
import { aCentesimos, formatearCantidad } from "@/lib/cantidades";
import { cn } from "@/lib/utils";
import type { InsumoNecesarioDto } from "@/services/recetas";

/** Insumos cuyo stock no cubre lo necesario. */
export function faltantesDe(insumos: InsumoNecesarioDto[] | undefined): InsumoNecesarioDto[] {
  return (insumos ?? []).filter((insumo) => aCentesimos(insumo.faltante) > 0);
}

const COLUMNAS: Columna<InsumoNecesarioDto>[] = [
  { titulo: "Insumo", celda: (i) => i.insumo },
  { titulo: "Necesario", celda: (i) => formatearCantidad(i.necesario, i.unidad) },
  { titulo: "Disponible", celda: (i) => formatearCantidad(i.disponible, i.unidad) },
  {
    titulo: "Faltante",
    celda: (i) =>
      aCentesimos(i.faltante) > 0 ? (
        <span className="font-semibold text-destructive">{formatearCantidad(i.faltante, i.unidad)}</span>
      ) : (
        "—"
      ),
  },
];

/** Insumos que necesitan los turnos activos del operativo según el consumo por procedimiento (revisión docente). */
export function InsumosOperativo({ insumos }: { insumos: InsumoNecesarioDto[] | undefined }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Insumos necesarios</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">Para los turnos pendientes y confirmados.</p>
      <TablaDatos
        columnas={COLUMNAS}
        filas={insumos}
        claveFila={(i) => i.insumo_id}
        cargando={!insumos}
        mensajeVacio="Sin insumos necesarios: no hay turnos activos o falta cargar el consumo por procedimiento"
      />
    </section>
  );
}

/**
 * Aviso de stock insuficiente con la lista de faltantes. `grave` (operativo en marcha) lo
 * muestra en rojo; si no, en ámbar. `children` agrega acciones (pausar, suspender).
 */
export function AvisoFaltantes({ titulo, detalle, faltantes, grave = false, children }: {
  titulo: string;
  detalle: string;
  faltantes: InsumoNecesarioDto[];
  grave?: boolean;
  children?: ReactNode;
}) {
  const lista = faltantes.map((i) => `${formatearCantidad(i.faltante, i.unidad)} de ${i.insumo}`).join(", ");
  return (
    <div
      role="alert"
      className={cn(
        "mb-6 flex flex-wrap items-start gap-3 rounded-lg border px-4 py-3 text-sm",
        grave ? "border-destructive/40 bg-destructive/10" : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <TriangleAlert
        className={cn("mt-0.5 size-5 shrink-0", grave ? "text-destructive" : "text-amber-600 dark:text-amber-400")}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{titulo}</p>
        <p>Faltan {lista}. {detalle}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
