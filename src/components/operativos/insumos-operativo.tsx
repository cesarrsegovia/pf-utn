"use client";

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { aCentesimos, formatearCantidad } from "@/lib/cantidades";
import { cn } from "@/lib/utils";
import { textoAvisoStock, UMBRAL_AVISO_PROCEDIMIENTOS, type AvisoStockDto } from "@/lib/recetas";
import type { InsumoNecesarioDto, InsumoOperativoDto } from "@/services/recetas";

/**
 * Insumos cuyo stock no cubre lo necesario. El detalle del operativo solo muestra el aviso de
 * stock (no la tabla completa de insumos), a pedido de la revisión.
 */
export function faltantesDe(insumos: InsumoNecesarioDto[] | undefined): InsumoNecesarioDto[] {
  return (insumos ?? []).filter((insumo) => aCentesimos(insumo.faltante) > 0);
}

/**
 * Insumos en su stock mínimo o por debajo: impiden iniciar o reanudar el operativo. Incluye
 * también a los faltantes, para que el aviso aclare de entrada que reponer solo lo que falta
 * no alcanza si el stock queda en el mínimo.
 */
export function bajoMinimoDe(insumos: InsumoNecesarioDto[] | undefined): InsumoNecesarioDto[] {
  return (insumos ?? []).filter((insumo) => insumo.bajo_minimo);
}

/**
 * Insumos de receta que alcanzan para `UMBRAL_AVISO_PROCEDIMIENTOS` procedimientos o menos,
 * del más urgente al menos urgente (cuenta regresiva del operativo en marcha).
 */
export function porAgotarseDe(insumos: InsumoOperativoDto[] | undefined): AvisoStockDto[] {
  return (insumos ?? [])
    .filter(
      // Predicado de tipo: descarta los insumos sin receta (null) y deja el contador como number.
      (insumo): insumo is InsumoOperativoDto & { procedimientos_restantes: number } =>
        insumo.procedimientos_restantes !== null &&
        insumo.procedimientos_restantes <= UMBRAL_AVISO_PROCEDIMIENTOS,
    )
    .sort((a, b) => a.procedimientos_restantes - b.procedimientos_restantes);
}

/**
 * Aviso de stock del operativo: lista lo que falta para los turnos, lo que está bajo el mínimo
 * y la cuenta regresiva de insumos por agotarse. `grave` lo muestra en rojo (hay que actuar);
 * si no, en ámbar. `children` agrega acciones (pausar, suspender).
 */
export function AvisoFaltantes({ titulo, detalle, faltantes, bajoMinimo = [], porAgotarse = [], grave = false, children }: {
  titulo: string;
  detalle: string;
  faltantes: InsumoNecesarioDto[];
  bajoMinimo?: InsumoNecesarioDto[];
  porAgotarse?: AvisoStockDto[];
  grave?: boolean;
  children?: ReactNode;
}) {
  // Cada lista se arma como una oración y solo se muestra si tiene elementos.
  const lista = faltantes.map((i) => `${formatearCantidad(i.faltante, i.unidad)} de ${i.insumo}`).join(", ");
  const listaMinimo = bajoMinimo
    .map((i) => `${i.insumo} (${formatearCantidad(i.disponible, i.unidad)}; mínimo ${formatearCantidad(i.stock_minimo, i.unidad)})`)
    .join(", ");
  return (
    <div
      // El ámbar es informativo: "status" no interrumpe al lector de pantalla en cada revalidación.
      role={grave ? "alert" : "status"}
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
        {lista && <p>Faltan {lista}.</p>}
        {listaMinimo && <p>{lista ? "Además, el" : "El"} stock debe superar el mínimo: {listaMinimo}.</p>}
        {/* Cuenta regresiva: un renglón por insumo, con el mismo texto que recibe el veterinario. */}
        {porAgotarse.length > 0 && (
          <ul className="my-1 list-disc pl-5">
            {porAgotarse.map((insumo) => (
              <li key={insumo.insumo_id}>
                {textoAvisoStock(insumo)}
              </li>
            ))}
          </ul>
        )}
        <p>{detalle}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
