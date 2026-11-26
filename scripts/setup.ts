/**
 * Puesta en marcha en una PC nueva (después de `npm ci`):
 *   npm run setup
 * 1) Crea `.env` a partir de `.env.example` si no existe, con secretos aleatorios.
 *    Un `.env` existente no se modifica.
 * 2) Prepara PostgreSQL (embebido si no hay otro en ejecución), migra y carga la demo.
 * Después alcanza con `npm run dev`.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const RAIZ = process.cwd();
const ARCHIVO_ENV = path.join(RAIZ, ".env");

/** Secreto aleatorio de 64 caracteres hexadecimales (supera el mínimo de 32 de JWT_SECRET). */
function secretoAleatorio(): string {
  return randomBytes(32).toString("hex");
}

// 1) Variables de entorno.
if (existsSync(ARCHIVO_ENV)) {
  console.log("Se conserva el .env existente.");
} else {
  const ejemplo = readFileSync(path.join(RAIZ, ".env.example"), "utf-8");
  // Solo se reemplazan los secretos; el resto (conexión, SMTP vacío, administrador) queda como en el ejemplo.
  const contenido = ejemplo
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secretoAleatorio()}`)
    .replace(/^CRON_SECRET=.*$/m, `CRON_SECRET=${secretoAleatorio()}`);
  writeFileSync(ARCHIVO_ENV, contenido);
  console.log("Se creó .env con secretos aleatorios (el correo queda desactivado hasta completar SMTP_USER y SMTP_PASS).");
}

// 2) Base de datos con el escenario de demostración (db:demo asegura PostgreSQL por su cuenta).
execSync("npm run db:demo", { stdio: "inherit", cwd: RAIZ });

console.log("\nListo. Iniciar la aplicación con: npm run dev  (http://localhost:3000)");
