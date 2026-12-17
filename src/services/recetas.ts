import { Op, type Transaction } from "sequelize";
import { aCentesimos, deCentesimos, formatearCantidad, mensajeMaximoInsumo } from "@/lib/cantidades";
import { ESTADOS_TURNO_ACTIVOS, incluyeChipeo, type TipoProcedimiento, type TipoReceta } from "@/lib/constantes";
import { Insumo, Operativo, RecetaInsumo, sequelize, Turno } from "@/lib/db";
import { ReglaNegocioError, ValidacionError } from "@/lib/errores";
import {
  cantidadPorProcedimiento, consumoDe, esInsumoMicrochip, itemsDeRecetas, procedimientosRestantes, sumarConsumos,
  UMBRAL_AVISO_PROCEDIMIENTOS, type AvisoStockDto, type RecetasDto,
} from "@/lib/recetas";
import type { DatosReceta } from "@/schemas/insumos";
import { buscarPorId } from "./comun";
import { maximoEfectivo } from "./insumos";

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

/** Insumo del detalle de un operativo: lo necesario frente al stock y la cuenta regresiva. */
export interface InsumoOperativoDto extends InsumoNecesarioDto {
  /** Procedimientos que alcanzan con el stock disponible; `null` si no está en ninguna receta. */
  procedimientos_restantes: number | null;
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

/**
 * Valida cada fila de la receta con las mismas reglas que el registro del procedimiento (F7):
 * el microchip solo en el chipeo y ninguna cantidad por encima del máximo por animal. Así la
 * receta precargada en el formulario siempre se puede registrar tal cual.
 */
function validarItemsReceta(tipo: TipoReceta, datos: DatosReceta, insumos: Insumo[]): void {
  const porId = new Map(insumos.map((insumo) => [insumo.id, insumo]));
  for (const [indice, item] of datos.items.entries()) {
    const insumo = porId.get(item.insumo_id)!;
    if (esInsumoMicrochip(insumo.nombre) && tipo !== "chipeo") {
      throw new ValidacionError("Revise los datos ingresados", {
        [`items.${indice}.insumo_id`]: "El microchip solo se usa en el chipeo",
      });
    }
    const maximo = maximoEfectivo(insumo);
    if (item.cantidad > maximo) {
      throw new ValidacionError("Revise los datos ingresados", {
        [`items.${indice}.cantidad`]: mensajeMaximoInsumo(maximo, insumo.unidad),
      });
    }
  }
}

/** Reemplaza la receta completa de un procedimiento simple, en una transacción (solo administrador). */
export async function reemplazarReceta(tipo: TipoReceta, datos: DatosReceta): Promise<RecetasDto> {
  return sequelize.transaction(async (transaction) => {
    const ids = datos.items.map((item) => item.insumo_id);
    const insumos = await Insumo.findAll({ where: { id: ids }, transaction });
    if (insumos.length !== ids.length) {
      throw new ValidacionError("Revise los datos ingresados", { items: "Uno de los insumos seleccionados no existe" });
    }
    validarItemsReceta(tipo, datos, insumos);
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

/** Consumo de los turnos activos (pendientes o confirmados) de los operativos indicados. */
async function consumoDeTurnos(operativoIds: number[], recetas: RecetasDto, transaction?: Transaction) {
  const turnos = await Turno.findAll({
    attributes: ["tipo_solicitado"],
    where: { operativo_id: operativoIds, estado: { [Op.in]: ESTADOS_TURNO_ACTIVOS } },
    transaction,
  });
  return turnos.reduce(
    (total, turno) => sumarConsumos(total, consumoDe(recetas, turno.tipo_solicitado)),
    new Map<number, number>(),
  );
}

/** Consumo de los turnos activos (pendientes o confirmados) de un operativo. */
export async function consumoDeOperativo(operativoId: number, transaction?: Transaction): Promise<Map<number, number>> {
  return consumoDeTurnos([operativoId], await obtenerRecetas(transaction), transaction);
}

/**
 * Operativos que comprometen stock al evaluar uno: él mismo y los demás en curso, porque
 * todos consumen del mismo inventario. Sin esto, dos operativos simultáneos podían "contar"
 * el mismo stock y quedarse ambos sin insumos.
 */
async function operativosComprometidos(operativoId: number, transaction?: Transaction): Promise<number[]> {
  const enCurso = await Operativo.findAll({ attributes: ["id"], where: { estado: "en_curso" }, transaction });
  return [...new Set([operativoId, ...enCurso.map((operativo) => operativo.id)])];
}

/** Stock comprometido por los turnos activos del operativo y de los demás operativos en curso. */
export async function consumoComprometido(operativoId: number, transaction?: Transaction): Promise<Map<number, number>> {
  const ids = await operativosComprometidos(operativoId, transaction);
  return consumoDeTurnos(ids, await obtenerRecetas(transaction), transaction);
}

/**
 * Consumo con el que se decide iniciar, reanudar o suspender un operativo: lo comprometido
 * más todos los insumos de las recetas (con cantidad 0 si ningún turno los pide). Así el
 * stock mínimo se controla siempre, aunque el operativo todavía no tenga turnos: durante la
 * jornada se pueden sumar atenciones sin turno de cualquier tipo. Si el llamador ya leyó las
 * recetas, puede pasarlas en `recetas` para no consultarlas de nuevo.
 */
export async function consumoParaEstadoOperativo(
  operativoId: number,
  transaction?: Transaction,
  recetas?: RecetasDto,
): Promise<Map<number, number>> {
  recetas ??= await obtenerRecetas(transaction);
  const consumo = await consumoDeTurnos(await operativosComprometidos(operativoId, transaction), recetas, transaction);
  for (const item of itemsDeRecetas(recetas)) {
    if (!consumo.has(item.insumo_id)) consumo.set(item.insumo_id, 0);
  }
  return consumo;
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

/**
 * Insumos necesarios de un operativo comparados con el stock (404 si no existe). Usa el mismo
 * consumo que los cambios de estado, para que el aviso del detalle coincida con lo que bloquea,
 * y agrega cuántos procedimientos alcanzan con cada insumo (cuenta regresiva del detalle).
 */
export async function insumosNecesariosOperativo(operativoId: number): Promise<InsumoOperativoDto[]> {
  await buscarPorId(Operativo, operativoId, "El operativo no existe");
  const recetas = await obtenerRecetas();
  const insumos = await compararConStock(await consumoParaEstadoOperativo(operativoId, undefined, recetas));
  return insumos.map((item) => ({
    ...item,
    procedimientos_restantes: procedimientosRestantes(
      aCentesimos(item.disponible),
      cantidadPorProcedimiento(recetas, item.insumo_id),
    ),
  }));
}

/**
 * Insumos (de los indicados) que alcanzan para `UMBRAL_AVISO_PROCEDIMIENTOS` procedimientos o
 * menos, por nombre. Se llama dentro de la transacción del registro para leer el stock ya
 * descontado. Los insumos que no están en ninguna receta no tienen cuenta y no se avisan.
 */
export async function avisosDeStock(insumoIds: number[], transaction?: Transaction): Promise<AvisoStockDto[]> {
  if (insumoIds.length === 0) return [];
  const recetas = await obtenerRecetas(transaction);
  const insumos = await Insumo.findAll({ where: { id: insumoIds }, order: [["nombre", "ASC"]], transaction });
  const avisos: AvisoStockDto[] = [];
  for (const insumo of insumos) {
    const disponible = aCentesimos(insumo.stock_actual);
    const restantes = procedimientosRestantes(disponible, cantidadPorProcedimiento(recetas, insumo.id));
    if (restantes !== null && restantes <= UMBRAL_AVISO_PROCEDIMIENTOS) {
      avisos.push({
        insumo_id: insumo.id,
        insumo: insumo.nombre,
        unidad: insumo.unidad,
        disponible: deCentesimos(disponible),
        procedimientos_restantes: restantes,
      });
    }
  }
  return avisos;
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
