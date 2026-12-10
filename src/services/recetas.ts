import { Op, type Transaction } from "sequelize";
import { aCentesimos, deCentesimos, formatearCantidad } from "@/lib/cantidades";
import { ESTADOS_TURNO_ACTIVOS, incluyeChipeo, type TipoProcedimiento, type TipoReceta } from "@/lib/constantes";
import { Insumo, Operativo, RecetaInsumo, sequelize, Turno } from "@/lib/db";
import { ReglaNegocioError, ValidacionError } from "@/lib/errores";
import { consumoDe, esInsumoMicrochip, sumarConsumos, type RecetasDto } from "@/lib/recetas";
import type { DatosReceta } from "@/schemas/insumos";
import { buscarPorId } from "./comun";

/**
 * Consumo de insumos por procedimiento (revisión docente). Es la única fuente del cálculo
 * "insumos necesarios vs. stock" que usan operativos (iniciar y reanudar), turnos (operativo
 * en curso) y procedimientos (receta cubierta antes de registrar).
 */

/** Insumo necesario comparado con el stock actual (cantidades con 2 decimales, como texto). */
export interface InsumoNecesarioDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  necesario: string;
  disponible: string;
  stock_minimo: string;
  /** Stock en o por debajo del mínimo: impide iniciar o reanudar el operativo. */
  bajo_minimo: boolean;
  /** Lo que falta para cubrir lo necesario ("0.00" si alcanza). */
  faltante: string;
}

/** Recetas de castración y chipeo con el nombre y la unidad de cada insumo, por nombre. */
export async function obtenerRecetas(transaction?: Transaction): Promise<RecetasDto> {
  const filas = await RecetaInsumo.findAll({
    include: [{ association: "insumo", attributes: ["id", "nombre", "unidad"] }],
    order: [["insumo", "nombre", "ASC"]],
    transaction,
  });
  const recetas: RecetasDto = { castracion: [], chipeo: [] };
  for (const fila of filas) {
    recetas[fila.tipo].push({
      insumo_id: fila.insumo_id,
      insumo: fila.insumo!.nombre,
      unidad: fila.insumo!.unidad,
      cantidad: deCentesimos(aCentesimos(fila.cantidad)),
    });
  }
  return recetas;
}

/** Reemplaza la receta completa de un procedimiento simple, en una transacción (solo administrador). */
export async function reemplazarReceta(tipo: TipoReceta, datos: DatosReceta): Promise<RecetasDto> {
  return sequelize.transaction(async (transaction) => {
    const ids = datos.items.map((item) => item.insumo_id);
    const existentes = await Insumo.count({ where: { id: ids }, transaction });
    if (existentes !== ids.length) {
      throw new ValidacionError("Revise los datos ingresados", { items: "Uno de los insumos seleccionados no existe" });
    }
    await RecetaInsumo.destroy({ where: { tipo }, transaction });
    await RecetaInsumo.bulkCreate(
      datos.items.map((item) => ({ tipo, insumo_id: item.insumo_id, cantidad: deCentesimos(aCentesimos(item.cantidad)) })),
      { transaction },
    );
    return obtenerRecetas(transaction);
  });
}

/** Consumo de un tipo de procedimiento según las recetas cargadas (insumo → centésimos). */
export async function consumoDeProcedimiento(tipo: TipoProcedimiento, transaction?: Transaction): Promise<Map<number, number>> {
  return consumoDe(await obtenerRecetas(transaction), tipo);
}

/** Consumo de los turnos activos (pendientes o confirmados) de un operativo. */
export async function consumoDeOperativo(operativoId: number, transaction?: Transaction): Promise<Map<number, number>> {
  const recetas = await obtenerRecetas(transaction);
  const turnos = await Turno.findAll({
    attributes: ["tipo_solicitado"],
    where: { operativo_id: operativoId, estado: { [Op.in]: ESTADOS_TURNO_ACTIVOS } },
    transaction,
  });
  return turnos.reduce(
    (total, turno) => sumarConsumos(total, consumoDe(recetas, turno.tipo_solicitado)),
    new Map<number, number>(),
  );
}

/**
 * Compara un consumo con el stock actual: necesario, disponible, faltante y si está bajo el
 * mínimo, ordenado por nombre. Con `bloquearStock` (dentro de una transacción) toma un bloqueo
 * compartido de las filas, en orden de id para evitar interbloqueos, de modo que el stock
 * verificado no cambie hasta confirmar el cambio de estado.
 */
export async function compararConStock(
  consumo: Map<number, number>,
  transaction?: Transaction,
  bloquearStock = false,
): Promise<InsumoNecesarioDto[]> {
  if (consumo.size === 0) return [];
  const insumos = await Insumo.findAll({
    where: { id: [...consumo.keys()] },
    order: [[bloquearStock ? "id" : "nombre", "ASC"]],
    lock: bloquearStock ? transaction?.LOCK.SHARE : undefined,
    transaction,
  });
  return insumos.map((insumo) => {
    const necesario = consumo.get(insumo.id)!;
    const disponible = aCentesimos(insumo.stock_actual);
    return {
      insumo_id: insumo.id,
      insumo: insumo.nombre,
      unidad: insumo.unidad,
      necesario: deCentesimos(necesario),
      disponible: deCentesimos(disponible),
      stock_minimo: deCentesimos(aCentesimos(insumo.stock_minimo)),
      bajo_minimo: disponible <= aCentesimos(insumo.stock_minimo),
      faltante: deCentesimos(Math.max(necesario - disponible, 0)),
    };
  });
}

/**
 * Exige que el procedimiento registre todos los insumos de su receta (por ejemplo, no se puede
 * castrar sin cargar los guantes). La cantidad sí la ajusta el veterinario: la dosis depende
 * del animal. Sin receta cargada no exige nada, y el microchip solo se pide si hay chipeo.
 */
export async function exigirInsumosDeReceta(
  consumo: Map<number, number>,
  usos: Array<{ insumo_id: number }>,
  tipo: TipoProcedimiento,
  transaction?: Transaction,
): Promise<void> {
  const usados = new Set(usos.map((uso) => uso.insumo_id));
  const omitidos = [...consumo.keys()].filter((id) => !usados.has(id));
  if (omitidos.length === 0) return;
  const insumos = await Insumo.findAll({
    attributes: ["nombre"],
    where: { id: omitidos },
    order: [["nombre", "ASC"]],
    transaction,
  });
  const nombres = insumos
    .map((insumo) => insumo.nombre)
    .filter((nombre) => incluyeChipeo(tipo) || !esInsumoMicrochip(nombre));
  if (nombres.length === 0) return;
  throw new ValidacionError("Revise los datos ingresados", {
    insumos: `Faltan insumos del procedimiento: ${nombres.join(", ")}`,
  });
}

/** Insumos necesarios para los turnos activos de un operativo (404 si el operativo no existe). */
export async function insumosNecesariosOperativo(operativoId: number): Promise<InsumoNecesarioDto[]> {
  await buscarPorId(Operativo, operativoId, "El operativo no existe");
  return compararConStock(await consumoDeOperativo(operativoId));
}

/**
 * Lanza un error de negocio (409) si el stock no cubre el consumo. `para` completa el mensaje:
 * «No hay insumos suficientes para iniciar el operativo: faltan 2,00 paquetes de Gasas estériles».
 * Con `exigirSobreMinimo` (iniciar o reanudar un operativo) además exige que cada insumo
 * supere su stock mínimo, y bloquea esas filas hasta el final de la transacción.
 */
export async function exigirStockSuficiente(
  consumo: Map<number, number>,
  para: string,
  transaction?: Transaction,
  exigirSobreMinimo = false,
): Promise<void> {
  const insumos = await compararConStock(consumo, transaction, exigirSobreMinimo);
  const faltantes = insumos.filter((item) => aCentesimos(item.faltante) > 0);
  // Al iniciar o reanudar tampoco se arranca con el inventario en el mínimo o por debajo.
  const bajoMinimo = exigirSobreMinimo ? insumos.filter((item) => item.bajo_minimo) : [];
  const detalleMinimo = bajoMinimo.map((item) =>
    `${item.insumo} (disponible: ${formatearCantidad(item.disponible, item.unidad)}; mínimo: ${formatearCantidad(item.stock_minimo, item.unidad)})`,
  ).join(", ");

  if (faltantes.length > 0) {
    const detalle = faltantes.map((item) => `${formatearCantidad(item.faltante, item.unidad)} de ${item.insumo}`).join(", ");
    // Ambas condiciones en un solo mensaje: reponer solo lo faltante no alcanza si queda en el mínimo.
    const ademas = bajoMinimo.length > 0 ? `. Además, el stock debe superar el mínimo: ${detalleMinimo}` : "";
    throw new ReglaNegocioError(`No hay insumos suficientes ${para}: faltan ${detalle}${ademas}`);
  }
  if (bajoMinimo.length > 0) {
    throw new ReglaNegocioError(`Reabastezca los insumos ${para}: ${detalleMinimo}. El stock debe superar el mínimo.`);
  }
}
