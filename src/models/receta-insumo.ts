import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes, type NonAttribute } from "sequelize";
import { sequelize } from "@/lib/conexion";
import type { TipoReceta } from "@/lib/constantes";
import type { Insumo } from "./insumo";

/**
 * Consumo previsto de un insumo en un procedimiento simple (receta). Con estas cantidades
 * se calculan los insumos necesarios de cada operativo (revisión docente).
 */
export class RecetaInsumo extends Model<InferAttributes<RecetaInsumo>, InferCreationAttributes<RecetaInsumo>> {
  declare id: CreationOptional<number>;
  declare tipo: TipoReceta;
  /** NUMERIC(10,2): pg la devuelve como texto. */
  declare cantidad: string;
  declare insumo_id: number;

  declare insumo?: NonAttribute<Insumo>;
}

RecetaInsumo.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    tipo: { type: DataTypes.STRING(20), allowNull: false },
    cantidad: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    insumo_id: { type: DataTypes.INTEGER, allowNull: false },
  },
  // modelName explícito: el minificado de producción renombra las clases y haría colisionar los modelos.
  { sequelize, modelName: "RecetaInsumo", tableName: "receta_insumo" },
);
