/**
 * CLI de base de datos.
 *   npm run db:migrar        aplica las migraciones pendientes
 *   npm run db:seed          carga los datos iniciales (idempotente)
 *   npm run db:reset         borra todo, migra y siembra
 *   npm run db:reset:test    igual que reset, pero sobre la base de test
 *   npm run db:demo          borra todo, migra, siembra y carga los datos de demostración
 *   npm run db:demo:test     igual que demo, pero sobre la base de test (prueba de humo de la Fase 6)
 *   npm run db:detener       detiene el PostgreSQL embebido (si quedó en ejecución tras un cierre abrupto)
 *
 * Cada comando levanta el PostgreSQL embebido si no hay un servidor en ejecución (ver base-embebida.ts).
 */
import { loadEnvConfig } from "@next/env";
import { asegurarBase, detenerBaseEmbebida } from "./base-embebida";

const [comando, ...opciones] = process.argv.slice(2);

// Con --test se apunta a DATABASE_URL_TEST (ver src/lib/conexion.ts).
if (opciones.includes("--test")) {
  Object.assign(process.env, { NODE_ENV: "test" });
}

// Carga .env con las mismas reglas que Next.js antes de crear la conexión.
loadEnvConfig(process.cwd());

async function main() {
  // "detener" no necesita conexión: se atiende antes de asegurar la base.
  if (comando === "detener") {
    await detenerBaseEmbebida();
    console.log("PostgreSQL embebido detenido");
    return;
  }

  // PostgreSQL disponible antes de conectar: usa el que esté en ejecución o levanta el embebido.
  const base = await asegurarBase();

  // Importación dinámica: la conexión debe crearse después de cargar las variables de entorno.
  const { sequelize } = await import("@/lib/db");
  const { crearMigrador } = await import("../db/migrador");
  const { sembrarDatosIniciales } = await import("../db/seeders/inicial");
  const { sembrarDatosDemo } = await import("../db/seeders/demo");
  const migrador = crearMigrador(sequelize);

  /** Elimina el esquema completo (tablas, índices y registro de migraciones), lo recrea y siembra los datos iniciales. */
  async function reiniciarBase(): Promise<number> {
    await sequelize.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const aplicadas = await migrador.up();
    await sembrarDatosIniciales();
    return aplicadas.length;
  }

  try {
    switch (comando) {
      case "migrar": {
        const aplicadas = await migrador.up();
        console.log(`Migraciones aplicadas: ${aplicadas.length}`);
        break;
      }
      case "seed": {
        await sembrarDatosIniciales();
        console.log("Datos iniciales cargados");
        break;
      }
      case "reset": {
        const aplicadas = await reiniciarBase();
        console.log(`Base reiniciada: ${aplicadas} migraciones aplicadas y datos iniciales cargados`);
        break;
      }
      case "demo": {
        const aplicadas = await reiniciarBase();
        await sembrarDatosDemo();
        console.log(`Base reiniciada con datos de demostración (${aplicadas} migraciones aplicadas)`);
        break;
      }
      default:
        console.error("Comando desconocido. Usar: migrar | seed | reset | demo [--test] | detener");
        process.exitCode = 1;
    }
  } finally {
    await sequelize.close();
    // Si la base se levantó solo para este comando, se detiene al terminar.
    await base.detener();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
