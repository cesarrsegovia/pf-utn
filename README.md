# SIGCAN — Sistema de Gestión de Castración y Chipeo Animal (Río Grande)

Trabajo Final Integrador — Tecnicatura Superior en Programación, UTN FRTDF.
Integrantes: Marcos Sebastián Albornoz, Cesar Segovia.

Sistema web para el área de Zoonosis del Municipio de Río Grande: registra vecinos y animales,
organiza operativos de castración y chipeo con turnos y cupos, registra los procedimientos con
su consumo de insumos e historial clínico, notifica a los vecinos por correo y genera
indicadores del programa.

## Funcionalidades

| N° | Funcionalidad | Roles |
|---|---|---|
| F1 | Vecinos (alta, búsqueda, baja lógica con cancelación de turnos) | Administrador, operador; consulta: veterinario |
| F2 | Animales (con tutor, callejeros y asilvestrados; la castración y el chip registrados no se revierten ni se cargan en la ficha si un turno activo ya los pide) | Administrador, operador; consulta: veterinario |
| F3 | Turnos (cupo, turno único por animal, confirmación, reprogramación, cancelación; atención sin turno previo en un operativo en curso, con alta rápida de animal y dueño) | Administrador, operador |
| F4 | Operativos (estados, personal asignado, cancelación con 48 h o fuerza mayor; inicio solo con insumos suficientes y sobre el mínimo, contando el stock comprometido por otros operativos en curso; pausa y suspensión solo por falta de insumos; aviso de insumos por agotarse (5 procedimientos o menos)) | Administrador, operador; cancelación: administrador |
| F5 | Personal veterinario (matrícula MP- y 4 números) | Administrador |
| F6 | Insumos (stock, mínimos, ingresos y egresos; consumo por procedimiento, que respeta el máximo por animal) | Administrador, operador; consumo por procedimiento: administrador |
| F7 | Procedimientos (transacción: stock, animal, turno, historial; exige todos los insumos de la receta; avisa los insumos que quedan para 5 procedimientos o menos) | Veterinario |
| F8 | Historial clínico | Todos |
| F9 | Avistamientos | Administrador, operador; consulta: veterinario |
| F10 | Zonas | Administrador |
| F11 | Usuarios y roles | Administrador |
| F12 | Notificaciones por correo (confirmación, recordatorio, reprogramación, cancelación) | Administrador, operador |
| F13 | Reportes estadísticos (cinco indicadores por zona y período) | Administrador, operador |

## Stack

Next.js 16.4 (App Router, Turbopack) + TypeScript · PostgreSQL 18 · Sequelize · Tailwind CSS v4 + shadcn/ui · Recharts · JWT (jose) · bcryptjs · Nodemailer · Vitest.

## Requisitos

- Node.js 20.9 o superior (probado con 20.19).
- Puertos libres: `3000` (aplicación) y `5433` (PostgreSQL; se usa 5433 para no chocar con un PostgreSQL local en 5432).

No hace falta instalar PostgreSQL ni Docker: `npm ci` descarga PostgreSQL 18 (paquete
`embedded-postgres`) y los comandos de npm lo levantan solos, con los datos en la carpeta `.pgdata/`.

## Instalación desde cero

Desde la carpeta del proyecto:

```bash
npm ci            # 1. Dependencias (versiones exactas de package-lock.json, incluye PostgreSQL)
npm run setup     # 2. Crea .env con secretos aleatorios, la base embebida y carga la demo
npm run dev       # 3. Aplicación en http://localhost:3000
```

`npm run setup` no modifica un `.env` existente. Para activar el correo, completar después
`SMTP_USER` y `SMTP_PASS` en `.env` (ver "Notificaciones por correo"). Para empezar con una base
vacía (solo roles, administrador y zonas), ejecutar luego `npm run db:reset`.

### Cómo funciona la base embebida

- `npm run dev`, `npm start`, `npm test` y los comandos `db:*` verifican si hay un PostgreSQL
  escuchando en el puerto de `DATABASE_URL` (5433). Si no lo hay, lo inician desde `.pgdata/`; la
  primera vez crean el usuario `sigcan` y las bases `sigcan` (desarrollo) y `sigcan_test` (tests).
- Al cerrar `npm run dev` con Ctrl+C, la base se detiene. Si el proceso se corta de golpe, la base
  puede quedar en ejecución: la próxima vez se reutiliza, o se detiene con `npm run db:detener`.
- Para borrar todos los datos locales: detener la base y eliminar la carpeta `.pgdata/`.

### Alternativa: Docker

Si se prefiere Docker, `docker compose up -d` levanta el mismo PostgreSQL 18 en el puerto 5433
con las mismas credenciales. Como el puerto queda ocupado, los comandos de npm usan ese
contenedor y no inician la base embebida (el `.env` es el mismo). Las dos bases no comparten
datos: al cambiar de una a otra, ejecutar `npm run db:demo`.

## Actualizar una instalación existente

Después de traer cambios del repositorio:

```bash
npm ci                        # por si cambiaron las dependencias
npm run db:migrar             # aplica solo las migraciones nuevas, sin borrar datos
npm run dev
```

Las migraciones están en `db/migrations/` y se registran en la tabla `migraciones_aplicadas`, de
modo que cada una se ejecuta una sola vez. `npm run db:migrar` **conserva los datos**; en cambio,
`db:reset` y `db:demo` **borran la base de desarrollo** y la vuelven a crear.

La migración `0002` (mejoras posteriores a la revisión docente) agrega el consumo por
procedimiento, el estado "Pausado" de los operativos y el formato de matrícula `MP-####`; las
matrículas existentes se convierten automáticamente (por ejemplo, `MV-1201` pasa a `MP-1201`).

La migración `0003` agrega el máximo por animal, configurable en la edición del insumo. Si se
deja vacío, SIGCAN aplica su límite de inventario predeterminado para la unidad registrada.

La migración `0004` agrega el estado "Suspendido" de los operativos (antes un operativo
suspendido por falta de insumos quedaba como "Realizado"); los ya suspendidos se reclasifican
solos. En los reportes, un operativo suspendido cuenta como realizado.

## Ejecución en modo producción

```bash
npm run build
npm start                     # http://localhost:3000
```

Usa la misma base (embebida o Docker) y el mismo `.env` que el modo desarrollo. Al iniciar el servidor arranca el
procesador de notificaciones (si el correo está configurado).

## Datos de demostración

`npm run db:demo` **borra la base de desarrollo** y carga un escenario con fechas relativas al día
de ejecución: 30 vecinos en 6 zonas, 50 animales, 8 operativos realizados, 2 cancelados, uno
**de hoy** listo para iniciar y 3 futuros, insumos con consumo real y 18 avistamientos.
**Ejecutarlo el mismo día de la demostración**: con datos de otro día no hay operativo "de hoy".
Las gasas arrancan con 2 paquetes: el operativo de hoy **no se puede iniciar** hasta registrar
un ingreso (Insumos → botón de movimiento ⇄ de "Gasas estériles" → Ingreso), lo que muestra el control de
insumos por procedimiento.

| Rol | Email | Contraseña |
|---|---|---|
| Administrador | `admin@sigcan.local` | `Admin1234` |
| Operador | `operador@sigcan.local` | `Operador1234` |
| Veterinaria (asignada al operativo de hoy) | `veterinaria@sigcan.local` | `Veterinaria1234` |
| Veterinario | `veterinario@sigcan.local` | `Veterinario1234` |

El administrador se toma de `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (valores por defecto arriba).

## Notificaciones por correo (F12)

Las notificaciones se registran siempre; se envían si están completos `SMTP_HOST`, `SMTP_USER` y
`SMTP_PASS` en `.env` (con Gmail: `smtp.gmail.com`, puerto 465 y una contraseña de aplicación).
Con el correo configurado, un procesador interno envía las pendientes cada minuto; sin él, quedan
registradas como pendientes y la pantalla de Notificaciones lo indica. El envío también se puede
forzar desde Notificaciones → "Procesar pendientes" o con `POST /api/notificaciones/procesar` y el
encabezado `Authorization: Bearer <CRON_SECRET>`. En la demo, solo la vecina "Prueba Correo"
(perro "Toby") tiene email.

Los avisos salen con diseño HTML (encabezado SIGCAN, hoja de calendario con fecha, hora y lugar,
y botón "Agregar a mi calendario" de Google Calendar, salvo en la cancelación) y con su versión
en texto plano para los clientes que no muestran HTML.

## Scripts

| Script | Descripción |
|---|---|
| `npm run setup` | Puesta en marcha: `.env` (si falta), base embebida y demo |
| `npm run dev` | Servidor de desarrollo (inicia la base si hace falta) |
| `npm run build` / `npm start` | Build y ejecución de producción |
| `npm run lint` | ESLint |
| `npm test` | Tests automáticos (recrean la base `sigcan_test`; inician la base si hace falta) |
| `npm run db:migrar` | Aplica las migraciones pendientes (conserva los datos) |
| `npm run db:seed` | Carga datos iniciales (idempotente) |
| `npm run db:reset` | Borra la base de desarrollo, migra y siembra los datos iniciales |
| `npm run db:demo` | Igual que `db:reset` y además carga los datos de demostración |
| `npm run db:reset:test` / `npm run db:demo:test` | Lo mismo sobre la base de test |
| `npm run db:detener` | Detiene la base embebida si quedó en ejecución |

## Verificación

- **Tests automáticos:** `npm test` (190 tests: servicios, reglas de negocio, restricciones de la base y escenario de demostración).
- **Pruebas de humo** contra el build de producción (`tests/humo/fase3.mjs` a `fase6.mjs`): ver las instrucciones al comienzo de cada archivo.
- **Recorridos por rol y prueba funcional:** `docs/verificacion/`.

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `No se pudo iniciar PostgreSQL embebido` | Revisar `.pgdata/servidor.log`. Si la carpeta quedó dañada y no hay datos que conservar, borrar `.pgdata/` y ejecutar `npm run setup`. |
| `ECONNREFUSED` en el puerto 5433 al ejecutar algo fuera de npm (por ejemplo, las pruebas de humo con `next start`) | La base no está en ejecución: usar `npm run dev` / `npm start`, o dejarla levantada con Docker. |
| Con Docker: `npm test` falla con `database "sigcan_test" does not exist` | El volumen de Docker es anterior al script de inicio. Crear la base a mano: `docker exec sigcan-db psql -U sigcan -d sigcan -c "CREATE DATABASE sigcan_test OWNER sigcan;"` |
| La página se recarga sola sin parar, los estilos no se actualizan o aparece un error de compilación de Next.js | Caché de desarrollo dañada: detener `npm run dev`, borrar la carpeta `.next/dev` y volver a iniciar. |
| El puerto 3000 está ocupado | Quedó un servidor anterior en ejecución: cerrarlo (en Windows, `Get-NetTCPConnection -LocalPort 3000` muestra el proceso) o usar `npx next dev -p 3001`. |
| El inicio no muestra un operativo "de hoy" | Los datos de demostración son de otro día: ejecutar `npm run db:demo`. |
| El operativo de hoy no se puede iniciar ("No hay insumos suficientes") | Es el comportamiento esperado: registre el ingreso de los insumos que faltan (se listan en el detalle del operativo) y vuelva a iniciarlo. |

## Estructura

```
db/            migraciones y seeders (inicial y demostración)
docker/        script de inicio de PostgreSQL para la alternativa con Docker (crea la base de test)
scripts/       CLI de base de datos, base embebida, arranque (dev/start) y setup
src/app/       páginas (panel por rol) y API REST (Route Handlers)
src/components/ componentes de interfaz por módulo y comunes
src/services/  lógica de negocio (transacciones y reglas)
src/schemas/   validación (Zod) compartida entre cliente y servidor
src/lib/       conexión, asociaciones, permisos, fechas, correo y utilidades
src/models/    un modelo Sequelize por tabla del ERD
tests/         tests automáticos (Vitest) y pruebas de humo
docs/          consigna, diseño, planes y verificación (no se versiona: ver .gitignore)
```
