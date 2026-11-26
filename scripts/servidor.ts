/**
 * Arranque de la aplicación con su base de datos.
 *   npm run dev     → asegura PostgreSQL y ejecuta `next dev`
 *   npm start       → asegura PostgreSQL y ejecuta `next start`
 * Al cerrar Next.js (Ctrl+C), detiene la base si la levantó este proceso.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { asegurarBase } from "./base-embebida";

// Carga .env con las mismas reglas que Next.js (necesario para leer DATABASE_URL).
loadEnvConfig(process.cwd());

async function main() {
  const base = await asegurarBase();

  // Ejecuta el CLI de Next.js con el mismo Node, pasando "dev" o "start" y el resto de los argumentos.
  const cliNext = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const next = spawn(process.execPath, [cliNext, ...process.argv.slice(2)], { stdio: "inherit" });

  // Ctrl+C llega también a Next.js, que se cierra solo: aquí se ignora la señal para
  // esperar su salida y recién entonces detener la base.
  for (const senal of ["SIGINT", "SIGTERM"] as const) {
    process.on(senal, () => {
      if (next.exitCode === null) next.kill(senal);
    });
  }

  next.on("exit", async (codigo) => {
    await base.detener().catch((error) => console.error("No se pudo detener PostgreSQL:", error));
    process.exit(codigo ?? 0);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
