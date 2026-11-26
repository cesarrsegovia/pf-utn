import { describe, expect, it } from "vitest";
import { componentesDe, ESTADOS_OPERATIVO, tiposPendientes } from "@/lib/constantes";
import { horaLocalActual } from "@/lib/fechas";
import { tienePermiso } from "@/lib/permisos";
import { consumoDe, insumosDeReceta, sumarConsumos, type RecetasDto } from "@/lib/recetas";

/** Recetas de ejemplo: los guantes se usan en ambos procedimientos. */
const RECETAS: RecetasDto = {
  castracion: [
    { insumo_id: 1, insumo: "Ketamina", unidad: "ml", cantidad: "2.50" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
  chipeo: [
    { insumo_id: 3, insumo: "Microchip", unidad: "u", cantidad: "1.00" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
};

describe("dominio de las mejoras de la revisión docente", () => {
  it("el operativo admite el estado pausado", () => {
    expect(ESTADOS_OPERATIVO).toContain("pausado");
  });

  it("descompone cada tipo de procedimiento en sus procedimientos simples", () => {
    expect(componentesDe("castracion")).toEqual(["castracion"]);
    expect(componentesDe("chipeo")).toEqual(["chipeo"]);
    expect(componentesDe("castracion_y_chipeo")).toEqual(["castracion", "chipeo"]);
  });

  it("ofrece solo los procedimientos que le faltan al animal", () => {
    expect(tiposPendientes({ castrado: false, numero_chip: null })).toEqual(["castracion", "chipeo", "castracion_y_chipeo"]);
    expect(tiposPendientes({ castrado: true, numero_chip: null })).toEqual(["chipeo"]);
    expect(tiposPendientes({ castrado: false, numero_chip: "985112003456789" })).toEqual(["castracion"]);
    expect(tiposPendientes({ castrado: true, numero_chip: "985112003456789" })).toEqual([]);
  });

  it("suma las recetas de castración y chipeo para el procedimiento combinado", () => {
    expect([...consumoDe(RECETAS, "castracion")]).toEqual([[1, 250], [2, 100]]);
    expect([...consumoDe(RECETAS, "castracion_y_chipeo")]).toEqual([[1, 250], [2, 200], [3, 100]]);
    expect(insumosDeReceta(RECETAS, "chipeo")).toEqual([{ insumo_id: 3, cantidad: 1 }, { insumo_id: 2, cantidad: 1 }]);
    expect([...sumarConsumos(new Map([[1, 100]]), new Map([[1, 50], [2, 10]]))]).toEqual([[1, 150], [2, 10]]);
  });

  it("da la hora actual de Río Grande en formato HH:MM", () => {
    expect(horaLocalActual()).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
  });

  it("solo el administrador edita el consumo por procedimiento", () => {
    expect(tienePermiso("administrador", "insumos:receta")).toBe(true);
    expect(tienePermiso("operador", "insumos:receta")).toBe(false);
    expect(tienePermiso("veterinario", "insumos:receta")).toBe(false);
  });
});
