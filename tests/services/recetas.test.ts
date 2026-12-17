import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { RecetaInsumo, sequelize } from "@/lib/db";
import { crearInsumo, eliminarInsumo } from "@/services/insumos";
import {
  avisosDeStock, compararConStock, consumoDeOperativo, exigirStockSuficiente, insumosNecesariosOperativo,
  obtenerRecetas, reemplazarReceta,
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

  it("rechaza cantidades sobre el máximo por animal y el microchip fuera del chipeo", async () => {
    const { guantes } = await insumos();
    const microchip = await crearInsumo(
      { nombre: "Microchip", unidad: "unidades", stock_minimo: 0, stock_inicial: 5 },
      (await adminSemilla()).id,
    );
    // Guantes en pares: máximo predeterminado de 3 por animal.
    await expect(reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 4 }] })).rejects.toMatchObject({
      campos: { "items.0.cantidad": "El máximo por animal es 3 pares" },
    });
    await expect(reemplazarReceta("chipeo", { items: [{ insumo_id: microchip.id, cantidad: 2 }] })).rejects.toMatchObject({
      campos: { "items.0.cantidad": "El máximo por animal es 1 unidades" },
    });
    await expect(reemplazarReceta("castracion", { items: [{ insumo_id: microchip.id, cantidad: 1 }] })).rejects.toMatchObject({
      campos: { "items.0.insumo_id": "El microchip solo se usa en el chipeo" },
    });
    // Dentro del máximo se guarda.
    await expect(reemplazarReceta("chipeo", { items: [{ insumo_id: microchip.id, cantidad: 1 }] })).resolves.toMatchObject({
      chipeo: [{ insumo_id: microchip.id, cantidad: "1.00" }],
    });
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

    // procedimientos_restantes: gasas 3 ÷ 1 = 3; guantes 10 ÷ 1 = 10.
    expect(await insumosNecesariosOperativo(operativo.id)).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", necesario: "4.00", disponible: "3.00", faltante: "1.00", stock_minimo: "1.00", bajo_minimo: false, procedimientos_restantes: 3 },
      { insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", necesario: "5.00", disponible: "10.00", faltante: "0.00", stock_minimo: "1.00", bajo_minimo: false, procedimientos_restantes: 10 },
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

describe("avisos de insumos por agotarse", () => {
  it("avisa los insumos de receta que alcanzan para 5 procedimientos o menos", async () => {
    // Gasas: 3 paquetes; Guantes: 10 pares. Ambos usan 1 por castración.
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    expect(await avisosDeStock([gasas.id, guantes.id])).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", disponible: "3.00", procedimientos_restantes: 3 },
    ]);
    // Un insumo que ya no está en ninguna receta no tiene cuenta regresiva.
    await reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 1 }] });
    expect(await avisosDeStock([gasas.id])).toEqual([]);
    expect(await avisosDeStock([])).toEqual([]);
  });

  it("avisa con 5 procedimientos y no con 6 (límite del umbral)", async () => {
    // Gasas alcanza justo para 5 procedimientos; Guantes para 6.
    const admin = await adminSemilla();
    const gasas = await crearInsumo({ nombre: "Gasas", unidad: "paquetes", stock_minimo: 0, stock_inicial: 5 }, admin.id);
    const guantes = await crearInsumo({ nombre: "Guantes", unidad: "pares", stock_minimo: 0, stock_inicial: 6 }, admin.id);
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    expect(await avisosDeStock([gasas.id, guantes.id])).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", disponible: "5.00", procedimientos_restantes: 5 },
    ]);
  });
});
