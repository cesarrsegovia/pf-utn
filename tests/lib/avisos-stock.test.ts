import { describe, expect, it } from "vitest";
import {
  cantidadPorProcedimiento, procedimientosRestantes, textoAvisoStock, UMBRAL_AVISO_PROCEDIMIENTOS, type RecetasDto,
} from "@/lib/recetas";

/** Recetas de ejemplo: los guantes se usan en ambos procedimientos, con distinta cantidad. */
const RECETAS: RecetasDto = {
  castracion: [
    { insumo_id: 1, insumo: "Ketamina", unidad: "ml", cantidad: "2.50" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
  chipeo: [{ insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "2.00" }],
};

describe("aviso de insumos por agotarse", () => {
  it("el umbral es de 5 procedimientos", () => {
    expect(UMBRAL_AVISO_PROCEDIMIENTOS).toBe(5);
  });

  it("toma la mayor cantidad que pide una receta simple (centésimos); 0 si el insumo no figura", () => {
    expect(cantidadPorProcedimiento(RECETAS, 1)).toBe(250);
    expect(cantidadPorProcedimiento(RECETAS, 2)).toBe(200);
    expect(cantidadPorProcedimiento(RECETAS, 99)).toBe(0);
  });

  it("calcula cuántos procedimientos alcanzan, redondeando hacia abajo", () => {
    expect(procedimientosRestantes(750, 250)).toBe(3);
    expect(procedimientosRestantes(749, 250)).toBe(2);
    expect(procedimientosRestantes(0, 100)).toBe(0);
    expect(procedimientosRestantes(-100, 100)).toBe(0);
    // Sin receta no hay cuenta.
    expect(procedimientosRestantes(500, 0)).toBeNull();
  });

  it("redacta el aviso en plural, en singular y cuando ya no alcanza", () => {
    expect(textoAvisoStock({ insumo: "Ketamina", unidad: "ml", disponible: "7.50", procedimientos_restantes: 3 })).toBe(
      "Quedan 7,50 ml de Ketamina: alcanzan para 3 procedimientos más.",
    );
    expect(textoAvisoStock({ insumo: "Guantes", unidad: "pares", disponible: "1.00", procedimientos_restantes: 1 })).toBe(
      "Quedan 1,00 pares de Guantes: alcanzan para 1 procedimiento más.",
    );
    expect(textoAvisoStock({ insumo: "Guantes", unidad: "pares", disponible: "0.50", procedimientos_restantes: 0 })).toBe(
      "Guantes: el stock (0,50 pares) no alcanza para otro procedimiento.",
    );
  });
});
