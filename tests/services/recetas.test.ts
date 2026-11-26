import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { RecetaInsumo, sequelize } from "@/lib/db";
import { crearInsumo, eliminarInsumo } from "@/services/insumos";
import {
  compararConStock, consumoDeOperativo, exigirStockSuficiente, insumosNecesariosOperativo, obtenerRecetas,
  reemplazarReceta,
} from "@/services/recetas";
import { reiniciarDatos } from "../helpers/bd";
import { adminSemilla, crearAnimalPrueba, crearOperativoPrueba, crearTurnoPrueba } from "../helpers/fabricas";

beforeEach(reiniciarDatos);
afterAll(() => sequelize.close());

/** Insumos de prueba: Gasas (3 paquetes) y Guantes (10 pares). */
async function insumos() {
  const admin = await adminSemilla();
  const gasas = await crearInsumo({ nombre: "Gasas", unidad: "paquetes", stock_minimo: 1, stock_inicial: 3 }, admin.id);
  const guantes = await crearInsumo({ nombre: "Guantes", unidad: "pares", stock_minimo: 1, stock_inicial: 10 }, admin.id);
  return { gasas, guantes };
}

describe("consumo por procedimiento (receta)", () => {
  it("reemplaza la receta completa de un procedimiento y la devuelve con nombre y unidad", async () => {
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    const recetas = await reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 2 }] });
    expect(recetas).toEqual({
      castracion: [{ insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", cantidad: "2.00" }],
      chipeo: [],
    });
    expect(await obtenerRecetas()).toEqual(recetas);
  });

  it("rechaza insumos inexistentes", async () => {
    await expect(reemplazarReceta("chipeo", { items: [{ insumo_id: 999, cantidad: 1 }] })).rejects.toMatchObject({
      campos: { items: "Uno de los insumos seleccionados no existe" },
    });
  });

  it("no elimina un insumo que forma parte de una receta", async () => {
    const admin = await adminSemilla();
    // Sin stock inicial no hay movimientos: lo único que impide eliminarlo es la receta.
    const jeringas = await crearInsumo({ nombre: "Jeringas", unidad: "u", stock_minimo: 0, stock_inicial: 0 }, admin.id);
    await reemplazarReceta("chipeo", { items: [{ insumo_id: jeringas.id, cantidad: 1 }] });
    await expect(eliminarInsumo(jeringas.id)).rejects.toThrow("forma parte del consumo por procedimiento");
    await reemplazarReceta("chipeo", { items: [] });
    await expect(eliminarInsumo(jeringas.id)).resolves.toBeUndefined();
    expect(await RecetaInsumo.count()).toBe(0);
  });
});

describe("insumos necesarios de un operativo", () => {
  it("suma la receta de cada turno activo y la compara con el stock", async () => {
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    await reemplazarReceta("chipeo", { items: [{ insumo_id: guantes.id, cantidad: 1 }] });
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    // Tres castraciones activas y una cancelada (no cuenta); luego una castración y chipeo.
    for (const estado of ["pendiente", "confirmado", "confirmado", "cancelado"] as const) {
      await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, estado);
    }
    const combinado = await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, "confirmado");
    await combinado.update({ tipo_solicitado: "castracion_y_chipeo" });

    expect(await insumosNecesariosOperativo(operativo.id)).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", necesario: "4.00", disponible: "3.00", faltante: "1.00", stock_minimo: "1.00", bajo_minimo: false },
      { insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", necesario: "5.00", disponible: "10.00", faltante: "0.00", stock_minimo: "1.00", bajo_minimo: false },
    ]);
    await expect(
      exigirStockSuficiente(await consumoDeOperativo(operativo.id), "para iniciar el operativo"),
    ).rejects.toThrow("No hay insumos suficientes para iniciar el operativo: faltan 1,00 paquetes de Gasas");
  });

  it("sin receta cargada no hay insumos necesarios", async () => {
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, "confirmado");
    expect(await compararConStock(await consumoDeOperativo(operativo.id))).toEqual([]);
    await expect(insumosNecesariosOperativo(9999)).rejects.toThrow("El operativo no existe");
  });
});
