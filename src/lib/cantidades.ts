/**
 * Cantidades de stock (columnas NUMERIC(10,2), que pg devuelve como texto).
 * Se opera en centésimos enteros para evitar errores de coma flotante (0.1 + 0.2).
 */

/** Límites de carga de inventario por defecto, expresados en la unidad del catálogo. */
export function maximoInsumoPredeterminado(nombre: string, unidad: string): number {
  const insumo = nombre.trim().toLowerCase();
  const medida = unidad.trim().toLowerCase();
  if (/^guantes?\b/.test(insumo)) return /^par(?:es)?$/.test(medida) ? 3 : 6;
  if (/^gasas?\b/.test(insumo)) return /^paquetes?$/.test(medida) ? 5 : 10;
  if (/^suturas?\b/.test(insumo)) return 4;
  return /^ml$/.test(medida) ? 30 : 10;
}

export function mensajeMaximoInsumo(maximo: number, unidad: string): string {
  return `El máximo por animal es ${maximo.toLocaleString("es-AR")} ${unidad}`;
}

/** Convierte una cantidad (texto o número) a centésimos enteros. */
export function aCentesimos(valor: string | number): number {
  return Math.round(Number(valor) * 100);
}

/** Convierte centésimos a texto con dos decimales, listo para guardar en NUMERIC(10,2). */
export function deCentesimos(centesimos: number): string {
  return (centesimos / 100).toFixed(2);
}

/** Formato argentino con dos decimales y unidad opcional (ej.: "2,00 ml"). */
export function formatearCantidad(valor: string | number, unidad?: string): string {
  const texto = Number(valor).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return unidad ? `${texto} ${unidad}` : texto;
}
