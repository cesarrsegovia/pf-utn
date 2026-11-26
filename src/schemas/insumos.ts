import { TIPOS_MOVIMIENTO, TIPOS_RECETA } from "@/lib/constantes";
import { cantidadNoNegativa, cantidadPositiva, esquemaListado, idSeleccionado, textoRequerido, z } from "./comun";

/** Campos comunes del alta y la edición de insumos (F6). */
const camposInsumo = {
  nombre: textoRequerido(80),
  unidad: textoRequerido(20),
  stock_minimo: cantidadNoNegativa,
  maximo_por_procedimiento: cantidadPositiva.nullish(),
};

/** Alta: el stock inicial se registra como un movimiento de ingreso. */
export const esquemaCrearInsumo = z.object({ ...camposInsumo, stock_inicial: cantidadNoNegativa });
export type DatosCrearInsumo = z.infer<typeof esquemaCrearInsumo>;

/** Edición: el stock no se modifica aquí, solo mediante movimientos. */
export const esquemaEditarInsumo = z.object(camposInsumo);
export type DatosEditarInsumo = z.infer<typeof esquemaEditarInsumo>;

/** Movimiento manual de stock: el motivo es obligatorio para la trazabilidad. */
export const esquemaMovimiento = z.object({
  tipo: z.enum(TIPOS_MOVIMIENTO, "Seleccione el tipo de movimiento"),
  cantidad: cantidadPositiva,
  motivo: textoRequerido(255),
});
export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;

/** Listado de insumos: texto y filtro de stock ("bajo_minimo" = stock actual ≤ mínimo). */
export const esquemaListadoInsumos = esquemaListado.extend({
  stock: z.enum(["todos", "bajo_minimo"]).default("todos"),
});
export type ParametrosListadoInsumos = z.infer<typeof esquemaListadoInsumos>;

/** Receta (consumo) de un procedimiento simple: insumos sin repetir y cantidades positivas. */
export const esquemaReceta = z
  .object({
    items: z
      .array(z.object({ insumo_id: idSeleccionado("Seleccione un insumo"), cantidad: cantidadPositiva }))
      .max(20, "Máximo 20 insumos"),
  })
  .refine((datos) => new Set(datos.items.map((item) => item.insumo_id)).size === datos.items.length, {
    path: ["items"],
    message: "No repita insumos: sume las cantidades en una sola fila",
  });
export type DatosReceta = z.infer<typeof esquemaReceta>;

/** Procedimiento simple de la URL (`/api/insumos/receta/[tipo]`). */
export const esquemaTipoReceta = z.enum(TIPOS_RECETA, "Procedimiento no válido");

/** Opciones de insumos: con stock (por defecto) o todos (`todos=1`, para cargar recetas). */
export const esquemaOpcionesInsumos = z.object({ todos: z.enum(["0", "1"]).default("0") });
