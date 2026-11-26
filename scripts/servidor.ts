/**
 * Arranque de la aplicación con su base de datos.
 *   npm run dev     → asegura PostgreSQL y ejecuta `next dev`
 *   npm start       → asegura PostgreSQL y ejecuta `next start`
 * Al cerrar Next.js (Ctrl+C), detiene la base si la levantó este proceso.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { asegurarBase, puertoEnUso } from "./base-embebida";

// Carga .env con las mismas reglas que Next.js (necesario para leer DATABASE_URL).
loadEnvConfig(process.cwd());

async function main() {
  // Puerto ocupado: casi siempre es un servidor anterior que siguió en ejecución. Se avisa con la
  // solución en lugar del EADDRINUSE de Next.js (si se indica otro puerto con -p, se omite la verificación).
  const argumentos = process.argv.slice(2);
  const puertoApp = Number(process.env.PORT ?? 3000);
  if (!argumentos.includes("-p") && (await puertoEnUso("localhost", puertoApp))) {
    throw new Error(
      `El puerto ${puertoApp} ya está en uso (probablemente un servidor anterior de SIGCAN). ` +
        `Cerrarlo con: Stop-Process -Id (Get-NetTCPConnection -LocalPort ${puertoApp} -State Listen).OwningProcess -Force`,
    );
  }

  const base = await asegurarBase();

  // Ejecuta el CLI de Next.js con el mismo Node, pasando "dev" o "start" y el resto de los argumentos.
  const cliNext = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const next = spawn(process.execPath, [cliNext, ...argumentos], { stdio: "inherit" });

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
