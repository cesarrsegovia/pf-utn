import type { Sequelize } from "sequelize";
import { esquemaInicial } from "./0001-esquema-inicial";
import { mejorasRevisionDocente } from "./0002-mejoras-revision-docente";
import { maximoPorProcedimiento } from "./0003-maximo-por-procedimiento";
import { estadoSuspendido } from "./0004-estado-suspendido";

/** Contrato que cumple cada archivo de migración. */
export interface Migracion {
  nombre: string;
  up: (sequelize: Sequelize) => Promise<void>;
  down: (sequelize: Sequelize) => Promise<void>;
}

/**
 * Migraciones en orden de aplicación. Se listan explícitamente (en lugar de buscar
 * archivos por patrón) para que funcionen igual con tsx, Vitest y Next.js.
 */
export const migraciones: Migracion[] = [
  esquemaInicial, mejorasRevisionDocente, maximoPorProcedimiento, estadoSuspendido,
];
