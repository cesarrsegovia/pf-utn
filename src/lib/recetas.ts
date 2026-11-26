import { aCentesimos, deCentesimos } from "./cantidades";
import { componentesDe, type TipoProcedimiento, type TipoReceta } from "./constantes";

/**
 * Consumo de insumos por procedimiento (receta). Funciones puras: las usan el servidor
 * (insumos necesarios de un operativo) y los formularios (precarga del procedimiento).
 * Los consumos se manejan como mapas insumo → cantidad en centésimos (ver `cantidades.ts`).
 */

/** Insumo de la receta de un procedimiento simple, tal como lo devuelve la API. */
export interface ItemRecetaDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  /** Cantidad con 2 decimales, como texto (ej.: "2.50"). */
  cantidad: string;
}

/** Recetas de los procedimientos simples (castración y chipeo). */
export type RecetasDto = Record<TipoReceta, ItemRecetaDto[]>;

/** Reconoce el microchip por su nombre en el catálogo de insumos. */
export function esInsumoMicrochip(nombre: string): boolean {
  return /^(?:micro[ -]?)?chips?\b/i.test(nombre.trim());
}

/** Consumo de un tipo de procedimiento: suma de las recetas de sus componentes. */
export function consumoDe(recetas: RecetasDto, tipo: TipoProcedimiento): Map<number, number> {
  const consumo = new Map<number, number>();
  for (const simple of componentesDe(tipo)) {
    for (const item of recetas[simple]) {
      consumo.set(item.insumo_id, (consumo.get(item.insumo_id) ?? 0) + aCentesimos(item.cantidad));
    }
  }
  return consumo;
}

/** Suma dos consumos (insumo → centésimos) sin modificar los originales. */
export function sumarConsumos(a: Map<number, number>, b: Map<number, number>): Map<number, number> {
  const total = new Map(a);
  for (const [insumoId, centesimos] of b) {
    total.set(insumoId, (total.get(insumoId) ?? 0) + centesimos);
  }
  return total;
}

/** Filas de insumos para precargar el formulario de procedimiento (cantidades como número). */
export function insumosDeReceta(
  recetas: RecetasDto,
  tipo: TipoProcedimiento,
): Array<{ insumo_id: number; cantidad: number }> {
  return [...consumoDe(recetas, tipo)].map(([insumo_id, centesimos]) => ({
    insumo_id,
    cantidad: Number(deCentesimos(centesimos)),
  }));
}
