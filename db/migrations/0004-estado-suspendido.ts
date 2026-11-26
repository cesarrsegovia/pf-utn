import type { Migracion } from "./index";

/**
 * Migración 0004: estado "suspendido" de los operativos.
 * Hasta ahora un operativo suspendido por falta de insumos quedaba como "realizado". Se agrega
 * el estado propio y se reclasifican los ya suspendidos: los realizados que tienen turnos
 * cancelados con el motivo de la suspensión.
 */
const SQL_SUBIR = `
ALTER TABLE operativo DROP CONSTRAINT ck_operativo_estado;
ALTER TABLE operativo ADD CONSTRAINT ck_operativo_estado
  CHECK (estado IN ('programado', 'en_curso', 'pausado', 'realizado', 'suspendido', 'cancelado'));

UPDATE operativo o
   SET estado = 'suspendido'
 WHERE o.estado = 'realizado'
   AND EXISTS (
     SELECT 1 FROM turno t
      WHERE t.operativo_id = o.id
        AND t.estado = 'cancelado'
        AND t.motivo_cancelacion = 'Suspendido por falta de insumos'
   );
`;

/** Revierte: los suspendidos vuelven a "realizado" (como antes de esta migración). */
const SQL_BAJAR = `
UPDATE operativo SET estado = 'realizado' WHERE estado = 'suspendido';
ALTER TABLE operativo DROP CONSTRAINT ck_operativo_estado;
ALTER TABLE operativo ADD CONSTRAINT ck_operativo_estado
  CHECK (estado IN ('programado', 'en_curso', 'pausado', 'realizado', 'cancelado'));
`;

export const estadoSuspendido: Migracion = {
  nombre: "0004-estado-suspendido",
  // En una transacción: la restricción y la reclasificación se aplican juntas o no se aplican.
  up: async (sequelize) => {
    await sequelize.transaction((transaction) => sequelize.query(SQL_SUBIR, { transaction }));
  },
  down: async (sequelize) => {
    await sequelize.transaction((transaction) => sequelize.query(SQL_BAJAR, { transaction }));
  },
};
