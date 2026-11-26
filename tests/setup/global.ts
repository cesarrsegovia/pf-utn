import { execSync } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import { asegurarBase } from "../../scripts/base-embebida";

/**
 * Se ejecuta una vez por corrida: asegura PostgreSQL (el embebido si no hay otro en ejecución)
 * y deja la base de test con el esquema y los datos iniciales.
 * La función devuelta es el teardown de Vitest: detiene la base si la levantó esta corrida.
 */
export default async function prepararBaseDeTest() {
  loadEnvConfig(process.cwd());
  const base = await asegurarBase();
  execSync("npm run db:reset:test", { stdio: "inherit" });
  return base.detener;
}
