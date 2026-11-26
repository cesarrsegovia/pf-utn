/**
 * PostgreSQL embebido: levanta la base de SIGCAN sin Docker ni instalaciones.
 *
 * Los binarios de PostgreSQL 18 llegan con `npm ci` (paquete embedded-postgres y su variante
 * para el sistema operativo). Los datos se guardan en `.pgdata/` (ignorada por git).
 * Usuario, contraseña, puerto y nombres de base se toman de DATABASE_URL y DATABASE_URL_TEST,
 * por lo que el `.env` es el mismo que con Docker.
 *
 * Si ya hay un servidor escuchando en el puerto (por ejemplo, el contenedor de Docker o una
 * sesión anterior), se usa ese y no se levanta otro.
 */
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { rm, unlink, writeFile } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import pg from "pg";

const ejecutar = promisify(execFile);

/** Carpeta de datos del clúster embebido (relativa a la raíz del proyecto). */
export const DIRECTORIO_DATOS = path.resolve(process.cwd(), ".pgdata");
/** Registro del servidor, útil para diagnosticar un arranque fallido. */
const ARCHIVO_REGISTRO = path.join(DIRECTORIO_DATOS, "servidor.log");
/** Valores por defecto (los mismos de .env.example) si falta alguna variable. */
const URL_POR_DEFECTO = "postgres://sigcan:sigcan@localhost:5433/sigcan";
const URL_TEST_POR_DEFECTO = "postgres://sigcan:sigcan@localhost:5433/sigcan_test";

/** Resultado de `asegurarBase`: indica si se levantó aquí y cómo detenerla. */
export interface BaseEnEjecucion {
  /** true si este proceso levantó el servidor; false si ya estaba en ejecución. */
  iniciada: boolean;
  /** Detiene el servidor solo si lo levantó este proceso (no toca Docker ni otra sesión). */
  detener: () => Promise<void>;
}

/** Datos de conexión extraídos de las variables de entorno. */
function configuracion() {
  const url = new URL(process.env.DATABASE_URL ?? URL_POR_DEFECTO);
  const urlTest = new URL(process.env.DATABASE_URL_TEST ?? URL_TEST_POR_DEFECTO);
  return {
    host: url.hostname,
    puerto: Number(url.port || 5432),
    usuario: decodeURIComponent(url.username),
    clave: decodeURIComponent(url.password),
    // Bases a crear: la de desarrollo y la de tests (sin la barra inicial del path).
    bases: [url.pathname.slice(1), urlTest.pathname.slice(1)],
  };
}

/** Rutas de initdb y pg_ctl del paquete de binarios que corresponde a este sistema. */
async function binarios(): Promise<{ initdb: string; pg_ctl: string }> {
  // embedded-postgres publica un paquete por plataforma: @embedded-postgres/windows-x64, linux-x64, darwin-arm64...
  const plataforma = process.platform === "win32" ? "windows" : process.platform;
  const paquete = `@embedded-postgres/${plataforma}-${process.arch}`;
  try {
    return (await import(paquete)) as { initdb: string; pg_ctl: string };
  } catch {
    throw new Error(`PostgreSQL embebido no disponible para ${paquete}: use Docker (ver README).`);
  }
}

/**
 * Ejecuta `pg_ctl start` y espera solo a que pg_ctl termine. El servidor que lanza hereda los
 * descriptores de salida: con execFile (que espera al cierre de la salida) el comando no
 * terminaría nunca. Por eso la salida se descarta (va al registro con -l) y se escucha "exit".
 */
function iniciarServidor(pgCtl: string, args: string[]): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const proceso = spawn(pgCtl, args, { stdio: "ignore", windowsHide: true });
    proceso.once("error", rechazar);
    proceso.once("exit", (codigo) =>
      codigo === 0 ? resolver() : rechazar(new Error(`pg_ctl terminó con código ${codigo}`)),
    );
  });
}

/** Indica si hay un servidor aceptando conexiones en host:puerto. */
export function puertoEnUso(host: string, puerto: number): Promise<boolean> {
  return new Promise((resolver) => {
    const socket = net.connect({ host, port: puerto });
    const terminar = (enUso: boolean) => {
      socket.destroy();
      resolver(enUso);
    };
    socket.setTimeout(1000, () => terminar(false));
    socket.once("connect", () => terminar(true));
    socket.once("error", () => terminar(false));
  });
}

/** Crea el clúster la primera vez: usuario y contraseña de la URL, UTF-8 y orden alfabético en español. */
async function inicializarCluster(initdb: string, usuario: string, clave: string) {
  // initdb lee la contraseña de un archivo temporal, que se borra aunque falle.
  const archivoClave = path.join(tmpdir(), `sigcan-pg-${randomBytes(6).toString("hex")}`);
  await writeFile(archivoClave, `${clave}\n`);
  try {
    await ejecutar(initdb, [
      `--pgdata=${DIRECTORIO_DATOS}`,
      `--username=${usuario}`,
      `--pwfile=${archivoClave}`,
      "--auth=scram-sha-256",
      "--encoding=UTF8",
      // ICU (incluido en los binarios) ordena con acentos como en español; "C" solo para lo que no cubre ICU.
      "--locale-provider=icu",
      "--icu-locale=es-AR",
      "--locale=C",
    ]);
  } catch (error) {
    // Si initdb falla a mitad de camino, se borra la carpeta para que el próximo intento empiece limpio.
    await rm(DIRECTORIO_DATOS, { recursive: true, force: true });
    throw error;
  } finally {
    await unlink(archivoClave).catch(() => undefined);
  }
}

/** Crea las bases de desarrollo y de tests si todavía no existen. */
async function crearBasesFaltantes(cfg: ReturnType<typeof configuracion>) {
  const cliente = new pg.Client({
    host: cfg.host,
    port: cfg.puerto,
    user: cfg.usuario,
    password: cfg.clave,
    database: "postgres",
  });
  await cliente.connect();
  try {
    for (const base of cfg.bases) {
      const { rowCount } = await cliente.query("SELECT 1 FROM pg_database WHERE datname = $1", [base]);
      // CREATE DATABASE no admite parámetros: se escapa el nombre como identificador.
      if (!rowCount) await cliente.query(`CREATE DATABASE ${cliente.escapeIdentifier(base)}`);
    }
  } finally {
    await cliente.end();
  }
}

/** Detiene el servidor embebido de `.pgdata/` (modo "fast": cierra las conexiones y guarda en orden). */
export async function detenerBaseEmbebida(): Promise<void> {
  const { pg_ctl } = await binarios();
  await ejecutar(pg_ctl, ["stop", "-D", DIRECTORIO_DATOS, "-m", "fast", "-w"]);
}

/**
 * Deja PostgreSQL disponible en el puerto de DATABASE_URL:
 * 1) si ya hay un servidor escuchando, lo usa tal cual;
 * 2) si no, crea el clúster en `.pgdata/` (solo la primera vez), lo inicia y crea las bases.
 */
export async function asegurarBase(): Promise<BaseEnEjecucion> {
  const cfg = configuracion();
  const sinCambios: BaseEnEjecucion = { iniciada: false, detener: async () => undefined };

  // 1) Servidor existente (Docker, PostgreSQL instalado u otra terminal con `npm run dev`).
  if (await puertoEnUso(cfg.host, cfg.puerto)) return sinCambios;

  // 2) Servidor embebido.
  const { initdb, pg_ctl } = await binarios();
  if (!existsSync(path.join(DIRECTORIO_DATOS, "PG_VERSION"))) {
    console.log("Creando la base embebida en .pgdata/ (solo la primera vez)...");
    await inicializarCluster(initdb, cfg.usuario, cfg.clave);
  }

  // Un cierre abrupto (proceso terminado a la fuerza) deja el archivo de bloqueo. Como nadie
  // escucha en el puerto, ese bloqueo es viejo y se puede borrar.
  await unlink(path.join(DIRECTORIO_DATOS, "postmaster.pid")).catch(() => undefined);

  try {
    // -w espera a que acepte conexiones; -l envía la salida del servidor al registro.
    await iniciarServidor(pg_ctl, [
      "start",
      "-D", DIRECTORIO_DATOS,
      "-l", ARCHIVO_REGISTRO,
      "-o", `-p ${cfg.puerto}`,
      "-w",
      "-t", "60",
    ]);
  } catch {
    throw new Error(`No se pudo iniciar PostgreSQL embebido: revisar ${ARCHIVO_REGISTRO}`);
  }
  await crearBasesFaltantes(cfg);
  console.log(`PostgreSQL embebido en el puerto ${cfg.puerto} (datos en .pgdata/)`);

  return { iniciada: true, detener: detenerBaseEmbebida };
}
