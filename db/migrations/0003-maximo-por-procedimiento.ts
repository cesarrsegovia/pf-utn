import type { Migracion } from "./index";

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
