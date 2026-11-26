import type { Migracion } from "./index";

/**
 * Migración 0003: máximo por animal de cada insumo.
 * Columna opcional: si queda en NULL, SIGCAN aplica el máximo predeterminado según nombre y
 * unidad (ver `maximoInsumoPredeterminado`). Si se carga, debe ser mayor a 0.
 */
export const maximoPorProcedimiento: Migracion = {
  nombre: "0003-maximo-por-procedimiento",
  up: async (sequelize) => {
    await sequelize.query(`
      ALTER TABLE insumo ADD COLUMN maximo_por_procedimiento NUMERIC(10,2)
        CONSTRAINT ck_insumo_maximo_procedimiento CHECK (maximo_por_procedimiento > 0)
    `);
  },
  down: async (sequelize) => {
    await sequelize.query("ALTER TABLE insumo DROP COLUMN maximo_por_procedimiento");
  },
};
