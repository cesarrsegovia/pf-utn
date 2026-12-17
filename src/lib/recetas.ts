import { aCentesimos, deCentesimos, formatearCantidad } from "./cantidades";
import { componentesDe, TIPOS_RECETA, type TipoProcedimiento, type TipoReceta } from "./constantes";

/**
 * Consumo de insumos por procedimiento (receta). Funciones puras: las usan el servidor
 * (insumos necesarios de un operativo) y los formularios (precarga del procedimiento). También calculan la cuenta regresiva de insumos por agotarse y
 * el texto del aviso (servidor, toast del veterinario y detalle del operativo).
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

/** Todos los ítems de las recetas simples (castración y chipeo) en una sola lista. */
export function itemsDeRecetas(recetas: RecetasDto): ItemRecetaDto[] {
  return TIPOS_RECETA.flatMap((tipo) => recetas[tipo]);
}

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

/** Se avisa que un insumo se agota cuando alcanza para esta cantidad de procedimientos o menos. */
export const UMBRAL_AVISO_PROCEDIMIENTOS = 5;

/** Insumo por agotarse: stock disponible y cuántos procedimientos alcanzan con él. */
export interface AvisoStockDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  /** Stock disponible con 2 decimales, como texto (ej.: "7.50"). */
  disponible: string;
  procedimientos_restantes: number;
}

/**
 * Cantidad de un insumo que consume un procedimiento, en centésimos: la mayor entre las recetas
 * simples (castración y chipeo). No se usa la del combinado, que sumaría ambas y adelantaría el
 * aviso a la mitad. Devuelve 0 si el insumo no figura en ninguna receta.
 */
export function cantidadPorProcedimiento(recetas: RecetasDto, insumoId: number): number {
  const cantidades = itemsDeRecetas(recetas)
    .filter((item) => item.insumo_id === insumoId)
    .map((item) => aCentesimos(item.cantidad));
  return Math.max(0, ...cantidades);
}

/**
 * Procedimientos que alcanzan con el stock disponible (ambos valores en centésimos), redondeando
 * hacia abajo. `null` si el insumo no se consume en ningún procedimiento.
 */
export function procedimientosRestantes(disponible: number, porProcedimiento: number): number | null {
  if (porProcedimiento <= 0) return null;
  return Math.floor(Math.max(disponible, 0) / porProcedimiento);
}

/** Texto del aviso, compartido por el toast del veterinario y el cartel del detalle del operativo. */
export function textoAvisoStock(aviso: Omit<AvisoStockDto, "insumo_id">): string {
  const stock = formatearCantidad(aviso.disponible, aviso.unidad);
  if (aviso.procedimientos_restantes === 0) {
    return `${aviso.insumo}: el stock (${stock}) no alcanza para otro procedimiento.`;
  }
  const procedimientos = aviso.procedimientos_restantes === 1
    ? "1 procedimiento"
    : `${aviso.procedimientos_restantes} procedimientos`;
  return `Quedan ${stock} de ${aviso.insumo}: alcanzan para ${procedimientos} más.`;
}
