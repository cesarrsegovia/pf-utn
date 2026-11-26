# SIGCAN — Mejoras posteriores a la revisión docente — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Incorporar las observaciones del docente: turnos para el vecino que se acerca a un operativo en curso (con alta rápida de animal y dueño), matrícula `MP-####`, consumo de insumos por procedimiento con bloqueo de inicio y estados Pausado/Suspender, y castración/chip irreversibles.

**Architecture:** Una migración nueva (`0002`) agrega la tabla `receta_insumo`, el estado `pausado` y el formato de matrícula. Un servicio nuevo (`src/services/recetas.ts`) es la única fuente del cálculo "insumos necesarios vs. stock" y lo usan operativos (iniciar/reanudar), turnos (operativo en curso) y procedimientos. La suma de recetas es una función pura (`src/lib/recetas.ts`) compartida por servidor y formularios.

**Tech Stack:** Next.js 16.4.6, React 19, Sequelize 6, Zod 4, react-hook-form 7, SWR 2, Base UI 1.9 (shadcn), Vitest. **Sin dependencias nuevas.**

**Spec:** `docs/superpowers/specs/2026-11-25-mejoras-revision-docente-design.md` (aprobado por el usuario el 25/11/2026).

---

## 0. Reglas para quien implemente (leer antes de empezar)

1. **Git:** no ejecutar ningún comando de git que modifique estado (ni `add`, ni `commit`, ni `push`). Los commits los hace el usuario (`CLAUDE.md`).
2. **Desviaciones:** crear `docs/superpowers/desviaciones/mejoras-docente.md` al empezar (Task 1). Copiar el código tal como está; si algo no compila o no funciona, hacer el cambio mínimo, **registrarlo** (archivo, qué decía el plan, qué se cambió y por qué) y dejar un comentario en el código.
3. **Tests:** solo se modifican los tests existentes que este plan indica explícitamente (Tasks 3, 4, 8 y 12). Prohibido cambiar un test para que pase sin registrarlo como desviación.
4. **Dependencias:** no instalar nada ni ejecutar `npx shadcn add`.
5. **Archivos que no se tocan:** `CLAUDE.md`, `AGENTS.md`, `.env`, `db/migrations/0001-esquema-inicial.ts`, y `docs/` salvo el archivo de desviaciones.
6. **shadcn/ui con Base UI:** usar la prop `render` (nunca `asChild`). Los diálogos anidados (alta rápida) se renderizan **dentro** del `FormularioDialogo` padre pero **fuera** del `<form>` padre: así Base UI los reconoce como anidados y el envío del formulario hijo no dispara el del padre.
7. **Comentarios:** todo bloque nuevo lleva comentarios profesionales, claros y concisos en español (ya incluidos; mantenerlos).
8. **Correo:** no escribir credenciales SMTP en ningún archivo.
9. **Modelos:** todo modelo nuevo lleva `modelName` explícito (lo exige el minificado de producción).

### 0.1 Lecciones de las fases anteriores

- **L1 — Índices con `CreationOptional` (TS7053):** para indexar un `Record<Estado, …>` con `modelo.estado`, pasar por una función tipada o usar `as EstadoX`.
- **L2 — Lecturas que preceden a una actualización se bloquean** (`lock: transaction.LOCK.UPDATE`).
- **L3 — Autocomparación al cerrar cada Task:** cada archivo "Create/Replace" idéntico a su bloque y cada "Modify" aplicado.
- **L5 — Docker antes de verificar:** `docker compose up -d` y `docker ps` con `sigcan-db … (healthy)`.
- **L6 — Resultados en números absolutos** (`Tests N passed`, `OK (30 verificaciones)`).
- **L7 — "Sin desviaciones" solo con evidencia** (indicar cuántos archivos se compararon).
- **L8 — Lo no ejecutado se declara:** si un comando no se pudo ejecutar, detenerse y avisar; nunca informar un resultado que no se vio.
- **L9 — Base limpia antes de las pruebas de humo:** humos 5 → 4 → 3 después de un único `npm run db:reset:test`; el de la Fase 6 con `npm run db:demo:test` y el servidor detenido.
- **L11 (nueva) — Tests que dependen de la hora:** los tests de turnos en un operativo en curso usan un operativo de 00:00 a 23:59. No ejecutar la suite entre las 23:57 y las 00:03.

## 1. Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `db/migrations/0002-mejoras-revision-docente.ts` (crear) | Tabla `receta_insumo`, estado `pausado`, formato de matrícula |
| `db/migrations/index.ts` | Registrar la migración 0002 |
| `src/models/receta-insumo.ts` (crear) | Modelo `RecetaInsumo` |
| `src/lib/db.ts` | Importar, asociar y exportar `RecetaInsumo` |
| `src/lib/constantes.ts` | `pausado`, `TIPOS_RECETA`, `componentesDe`, `tiposPendientes`, matrícula, tolerancia, motivo `faltaInsumos` |
| `src/lib/etiquetas.ts`, `src/components/comunes/badges-dominio.tsx` | Etiqueta y color de "Pausado" |
| `src/lib/permisos.ts` | Acción `insumos:receta` (solo administrador) |
| `src/lib/fechas.ts` | `MS_POR_MINUTO`, `horaLocalActual()` |
| `src/lib/recetas.ts` (crear) | Tipos de receta y suma de consumos (pura, cliente y servidor) |
| `src/lib/restricciones.ts` | Mensajes de las restricciones nuevas |
| `src/services/recetas.ts` (crear) | Recetas, insumos necesarios, control de stock |
| `src/services/insumos.ts` | Insumo en receta no se elimina; opciones con `todos` |
| `src/services/operativos.ts` | Iniciar/reanudar con stock, pausar, finalizar, suspender; opciones incluyen en curso |
| `src/services/turnos.ts` | Turnos en operativo en curso (confirmado, stock, tolerancia) |
| `src/services/procedimientos.ts` | Receta cubierta antes de registrar |
| `src/services/animales.ts` | Castración y chip irreversibles en la edición |
| `src/services/personal.ts`, `src/services/reportes.ts` | Considerar `pausado` como vigente/sin cerrar |
| `src/schemas/insumos.ts`, `src/schemas/operativos.ts`, `src/schemas/personal.ts` | Receta, acciones de estado, matrícula |
| `src/app/api/insumos/receta/route.ts`, `src/app/api/insumos/receta/[tipo]/route.ts`, `src/app/api/operativos/[id]/insumos/route.ts` (crear) | API nueva |
| `src/app/api/insumos/opciones/route.ts`, `src/app/api/operativos/[id]/estado/route.ts` | Parámetro `todos`; comentario de acciones |
| `src/components/insumos/consumo-procedimientos.tsx`, `formulario-receta.tsx` (crear) | Pantalla "Consumo por procedimiento" |
| `src/components/insumos/gestion-insumos.tsx`, `src/app/(panel)/insumos/page.tsx` | Mostrar la sección |
| `src/components/operativos/insumos-operativo.tsx` (crear) | Tabla de insumos necesarios y aviso de faltantes |
| `src/components/operativos/detalle-operativo.tsx` (reemplazar) | Estados nuevos, aviso, tabla de insumos, turnos en curso |
| `src/components/operativos/gestion-operativos.tsx` | `esVigente` incluye `pausado` |
| `src/components/turnos/listado-turnos.tsx` | Prop `altaEnCurso` |
| `src/components/turnos/formulario-turno.tsx` (reemplazar) | Hora actual, "+ Nuevo animal", tipos pendientes |
| `src/components/animales/formulario-animal.tsx` (reemplazar) | "+ Nuevo dueño", castración/chip bloqueados, devuelve el animal |
| `src/components/vecinos/formulario-vecino.tsx` | Devuelve el vecino guardado |
| `src/components/personal/campo-matricula.tsx` (crear), `formulario-personal.tsx` | Prefijo "MP-" fijo y 4 dígitos |
| `src/components/procedimientos/formulario-procedimiento.tsx` | Insumos precargados con la receta |
| `db/seeders/demo.ts` | Receta, gasas en 2, matrículas MP |
| Tests (crear): `tests/lib/mejoras-docente.test.ts`, `tests/services/recetas.test.ts` | Dominio y servicio de recetas |
| Tests (modificar): `esquema`, `modelos`, `demo`, `operativos`, `turnos`, `procedimientos`, `animales`, `personal`, `usuarios`, `helpers/fabricas` | Ver cada Task |
| `tests/humo/fase4.mjs`, `tests/humo/fase6.mjs` | Matrícula MP; reposición de gasas antes de iniciar |
| `README.md` | Funcionalidades y cantidad de tests |

## 2. Decisiones (para la defensa)

- **Tabla nueva fuera del ERD de la Fase 2:** `receta_insumo` (consumo por procedimiento). Se llama así para no confundirla con `procedimiento_insumo`, que registra lo **usado** en cada procedimiento. La receta define lo **previsto**.
- **"Castración y chipeo" no tiene receta propia:** suma castración + chipeo (`componentesDe`).
- **Insumos necesarios de un operativo** = receta de cada turno pendiente o confirmado. Los completados ya descontaron su stock; los cancelados no cuentan.
- **Ciclo del operativo:** programado → en curso ⇄ pausado → realizado. "Suspender" es una acción que termina en `realizado` con los turnos cancelados por "Suspendido por falta de insumos" y aviso a los vecinos.
- **Sin reserva de stock:** se compara contra el stock del momento. Dos operativos del mismo día compiten por el mismo stock; el segundo se bloquea al iniciar.
- **Turno en operativo en curso:** nace **confirmado** (el vecino está presente), con aviso de confirmación y sin recordatorio. El horario puede ser el actual, con 2 minutos de tolerancia.
- **Ficha del animal:** el alta admite un animal ya castrado o con chip (castrado o chipeado antes del programa); la edición no los revierte.
- **Matrícula:** se guarda completa (`MP-1234`); la interfaz muestra "MP-" fijo. La migración convierte las existentes (`MV-1201` → `MP-1201`).

---

### Task 1: Preparación y línea de base

**Files:**
- Create: `docs/superpowers/desviaciones/mejoras-docente.md`

- [ ] **Step 1: Crear el archivo de desviaciones**

```markdown
# Desviaciones — Mejoras posteriores a la revisión docente

Plan: `docs/superpowers/plans/2026-11-25-mejoras-revision-docente.md`

## Desviaciones

(ninguna por ahora)

## Verificación final

| Verificación | Resultado |
|---|---|
| `npx tsc --noEmit` | |
| `npm run lint` | |
| `npm test` | |
| `npm run build` | |
| Humo fase 5 / 4 / 3 | |
| Humo fase 6 | |
| Archivos comparados contra el plan | |
```

- [ ] **Step 2: Base de datos levantada**

Run: `docker compose up -d` y luego `docker ps --filter name=sigcan-db`
Expected: `sigcan-db` con estado `(healthy)`.

- [ ] **Step 3: Línea de base de tests**

Run: `npm test`
Expected: `Tests  161 passed (161)`. Si no da 161, detenerse y avisar al usuario.

---

### Task 2: Dominio compartido (constantes, etiquetas, permisos, fechas y suma de recetas)

**Files:**
- Modify: `src/lib/constantes.ts`, `src/lib/etiquetas.ts`, `src/lib/permisos.ts`, `src/lib/fechas.ts`, `src/components/comunes/badges-dominio.tsx`
- Create: `src/lib/recetas.ts`
- Test: `tests/lib/mejoras-docente.test.ts`

- [ ] **Step 1: Escribir el test (falla)**

Crear `tests/lib/mejoras-docente.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { componentesDe, ESTADOS_OPERATIVO, tiposPendientes } from "@/lib/constantes";
import { horaLocalActual } from "@/lib/fechas";
import { tienePermiso } from "@/lib/permisos";
import { consumoDe, insumosDeReceta, sumarConsumos, type RecetasDto } from "@/lib/recetas";

/** Recetas de ejemplo: los guantes se usan en ambos procedimientos. */
const RECETAS: RecetasDto = {
  castracion: [
    { insumo_id: 1, insumo: "Ketamina", unidad: "ml", cantidad: "2.50" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
  chipeo: [
    { insumo_id: 3, insumo: "Microchip", unidad: "u", cantidad: "1.00" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
};

describe("dominio de las mejoras de la revisión docente", () => {
  it("el operativo admite el estado pausado", () => {
    expect(ESTADOS_OPERATIVO).toContain("pausado");
  });

  it("descompone cada tipo de procedimiento en sus procedimientos simples", () => {
    expect(componentesDe("castracion")).toEqual(["castracion"]);
    expect(componentesDe("chipeo")).toEqual(["chipeo"]);
    expect(componentesDe("castracion_y_chipeo")).toEqual(["castracion", "chipeo"]);
  });

  it("ofrece solo los procedimientos que le faltan al animal", () => {
    expect(tiposPendientes({ castrado: false, numero_chip: null })).toEqual(["castracion", "chipeo", "castracion_y_chipeo"]);
    expect(tiposPendientes({ castrado: true, numero_chip: null })).toEqual(["chipeo"]);
    expect(tiposPendientes({ castrado: false, numero_chip: "985112003456789" })).toEqual(["castracion"]);
    expect(tiposPendientes({ castrado: true, numero_chip: "985112003456789" })).toEqual([]);
  });

  it("suma las recetas de castración y chipeo para el procedimiento combinado", () => {
    expect([...consumoDe(RECETAS, "castracion")]).toEqual([[1, 250], [2, 100]]);
    expect([...consumoDe(RECETAS, "castracion_y_chipeo")]).toEqual([[1, 250], [2, 200], [3, 100]]);
    expect(insumosDeReceta(RECETAS, "chipeo")).toEqual([{ insumo_id: 3, cantidad: 1 }, { insumo_id: 2, cantidad: 1 }]);
    expect([...sumarConsumos(new Map([[1, 100]]), new Map([[1, 50], [2, 10]]))]).toEqual([[1, 150], [2, 10]]);
  });

  it("da la hora actual de Río Grande en formato HH:MM", () => {
    expect(horaLocalActual()).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
  });

  it("solo el administrador edita el consumo por procedimiento", () => {
    expect(tienePermiso("administrador", "insumos:receta")).toBe(true);
    expect(tienePermiso("operador", "insumos:receta")).toBe(false);
    expect(tienePermiso("veterinario", "insumos:receta")).toBe(false);
  });
});
```

- [ ] **Step 2: Ejecutarlo y ver que falla**

Run: `npx vitest run tests/lib/mejoras-docente.test.ts`
Expected: FAIL (no existen `componentesDe`, `@/lib/recetas`, `horaLocalActual`).

- [ ] **Step 3: `src/lib/constantes.ts`**

Reemplazar la línea de `ESTADOS_OPERATIVO`:

```ts
/** `pausado`: el operativo en curso se detuvo (por ejemplo, por falta de insumos) y puede reanudarse. */
export const ESTADOS_OPERATIVO = ["programado", "en_curso", "pausado", "realizado", "cancelado"] as const;
```

En `MOTIVOS_CANCELACION`, después de `operativoCancelado`, agregar:

```ts
  /** El operativo se suspendió porque no alcanzaban los insumos (revisión docente). */
  faltaInsumos: "Suspendido por falta de insumos",
```

Al final del archivo agregar:

```ts
/**
 * Procedimientos simples con consumo de insumos propio (receta). "Castración y chipeo"
 * no tiene receta: suma las dos (ver `componentesDe`).
 */
export const TIPOS_RECETA = ["castracion", "chipeo"] as const;
export type TipoReceta = (typeof TIPOS_RECETA)[number];

/** Procedimientos simples que componen un tipo solicitado o realizado. */
export function componentesDe(tipo: TipoProcedimiento): TipoReceta[] {
  return TIPOS_RECETA.filter((simple) => (simple === "castracion" ? incluyeCastracion(tipo) : incluyeChipeo(tipo)));
}

/**
 * Procedimientos que todavía se le pueden solicitar a un animal: lo ya hecho no se repite
 * (un animal castrado no se vuelve a castrar y uno con chip no recibe otro).
 */
export function tiposPendientes(animal: { castrado: boolean; numero_chip: string | null }): TipoProcedimiento[] {
  return TIPOS_PROCEDIMIENTO.filter(
    (tipo) => !(incluyeCastracion(tipo) && animal.castrado) && !(incluyeChipeo(tipo) && animal.numero_chip),
  );
}

/** Matrícula profesional: prefijo fijo seguido de exactamente 4 números (ej.: "MP-1234"). */
export const PREFIJO_MATRICULA = "MP-";
export const FORMATO_MATRICULA = /^MP-\d{4}$/;

/**
 * Tolerancia (en minutos) para el horario de un turno dado en un operativo en curso: el
 * vecino que se acerca se atiende "ahora", y el formulario precarga la hora actual.
 */
export const MINUTOS_TOLERANCIA_TURNO_EN_CURSO = 2;
```

- [ ] **Step 4: `src/lib/etiquetas.ts`**

En `ETIQUETAS_ESTADO_OPERATIVO`, entre `en_curso` y `realizado`:

```ts
  pausado: "Pausado",
```

- [ ] **Step 5: `src/components/comunes/badges-dominio.tsx`**

En `TONOS_OPERATIVO`, entre `en_curso` y `realizado`:

```ts
  pausado: "peligro",
```

- [ ] **Step 6: `src/lib/permisos.ts`**

En `ACCIONES`, reemplazar la línea `"insumos:ver", "insumos:gestionar",` por:

```ts
  "insumos:ver", "insumos:gestionar", "insumos:receta",
```

(El administrador la recibe automáticamente; operador y veterinario no la tienen.)

- [ ] **Step 7: `src/lib/fechas.ts`**

Debajo de `export const MS_POR_HORA = …` agregar:

```ts
/** Milisegundos de un minuto (tolerancia del horario de un turno en un operativo en curso). */
export const MS_POR_MINUTO = 60 * 1000;
```

Debajo de la función `partesLocales` agregar:

```ts
/** Hora actual de Río Grande (HH:MM), por ejemplo para precargar el horario de un turno. */
export function horaLocalActual(): string {
  return partesLocales(new Date()).hora;
}
```

- [ ] **Step 8: Crear `src/lib/recetas.ts`**

```ts
import { aCentesimos, deCentesimos } from "./cantidades";
import { componentesDe, type TipoProcedimiento, type TipoReceta } from "./constantes";

/**
 * Consumo de insumos por procedimiento (receta). Funciones puras: las usan el servidor
 * (insumos necesarios de un operativo) y los formularios (precarga del procedimiento).
 * Los consumos se manejan como mapas insumo → cantidad en centésimos (ver `cantidades.ts`).
 */

/** Insumo de la receta de un procedimiento simple, tal como lo devuelve la API. */
export interface ItemRecetaDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  /** Cantidad con 2 decimales, como texto (ej.: "2.50"). */
  cantidad: string;
}

/** Recetas de los procedimientos simples (castración y chipeo). */
export type RecetasDto = Record<TipoReceta, ItemRecetaDto[]>;

/** Consumo de un tipo de procedimiento: suma de las recetas de sus componentes. */
export function consumoDe(recetas: RecetasDto, tipo: TipoProcedimiento): Map<number, number> {
  const consumo = new Map<number, number>();
  for (const simple of componentesDe(tipo)) {
    for (const item of recetas[simple]) {
      consumo.set(item.insumo_id, (consumo.get(item.insumo_id) ?? 0) + aCentesimos(item.cantidad));
    }
  }
  return consumo;
}

/** Suma dos consumos (insumo → centésimos) sin modificar los originales. */
export function sumarConsumos(a: Map<number, number>, b: Map<number, number>): Map<number, number> {
  const total = new Map(a);
  for (const [insumoId, centesimos] of b) {
    total.set(insumoId, (total.get(insumoId) ?? 0) + centesimos);
  }
  return total;
}

/** Filas de insumos para precargar el formulario de procedimiento (cantidades como número). */
export function insumosDeReceta(
  recetas: RecetasDto,
  tipo: TipoProcedimiento,
): Array<{ insumo_id: number; cantidad: number }> {
  return [...consumoDe(recetas, tipo)].map(([insumo_id, centesimos]) => ({
    insumo_id,
    cantidad: Number(deCentesimos(centesimos)),
  }));
}
```

- [ ] **Step 9: Ejecutar el test**

Run: `npx vitest run tests/lib/mejoras-docente.test.ts`
Expected: PASS (6 tests).

Run: `npx tsc --noEmit`
Expected: puede fallar en `src/models` o servicios que usan `Record<EstadoOperativo, …>` sin `pausado`. Los únicos `Record` de estados de operativo son los de los Steps 4 y 5; si aparece otro error, registrarlo como desviación y corregirlo agregando `pausado`.

---

### Task 3: Migración 0002, modelo `RecetaInsumo` y restricciones

**Files:**
- Create: `db/migrations/0002-mejoras-revision-docente.ts`, `src/models/receta-insumo.ts`
- Modify: `db/migrations/index.ts`, `src/lib/db.ts`, `src/lib/restricciones.ts`
- Modify (tests): `tests/db/esquema.test.ts`, `tests/db/modelos.test.ts`, `tests/services/usuarios.test.ts`, `tests/helpers/fabricas.ts`

- [ ] **Step 1: Actualizar los tests de esquema (fallan)**

En `tests/db/esquema.test.ts`, reemplazar el primer test completo por:

```ts
  it("crea las 17 tablas: las 16 del ERD y la receta de insumos (revisión docente)", async () => {
    const filas = await sequelize.query<{ table_name: string }>(
      `SELECT tablename AS table_name FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> 'migraciones_aplicadas'
       ORDER BY tablename`,
      { type: QueryTypes.SELECT },
    );
    expect(filas.map((fila) => fila.table_name)).toEqual([
      "animal", "historial_clinico", "insumo", "movimiento_insumo", "notificacion",
      "operativo", "operativo_veterinario", "procedimiento", "procedimiento_insumo", "receta_insumo",
      "reporte_avistamiento", "rol", "turno", "usuario", "vecino", "veterinario", "zona",
    ]);
  });
```

Y agregar, dentro del mismo `describe`, al final:

```ts
  it("rechaza matrículas fuera del formato MP- y 4 números", async () => {
    const restriccion = await restriccionViolada(
      ejecutar("INSERT INTO veterinario (tipo, nombre, apellido, matricula) VALUES ('veterinario', 'Ana', 'Ríos', 'MV-1')"),
    );
    expect(restriccion).toBe("ck_veterinario_matricula_formato");
  });

  it("la receta solo admite procedimientos simples y cantidades positivas", async () => {
    expect(
      await restriccionViolada(ejecutar("INSERT INTO receta_insumo (tipo, cantidad, insumo_id) VALUES ('castracion', 0, 1)")),
    ).toBe("ck_receta_cantidad");
    expect(
      await restriccionViolada(
        ejecutar("INSERT INTO receta_insumo (tipo, cantidad, insumo_id) VALUES ('castracion_y_chipeo', 1, 1)"),
      ),
    ).toBe("ck_receta_tipo");
  });
```

En `tests/db/modelos.test.ts`, reemplazar las dos apariciones de `"MV-0001"` por `"MP-0001"`.

En `tests/services/usuarios.test.ts`, reemplazar `matricula: "MV-100"` por `matricula: "MP-0100"`.

En `tests/helpers/fabricas.ts`, reemplazar **las dos** apariciones de `` `MP-${secuencia}` `` por:

```ts
`MP-${String(secuencia).padStart(4, "0")}`
```

- [ ] **Step 2: Ejecutar y ver que falla**

Run: `npx vitest run tests/db/esquema.test.ts`
Expected: FAIL (no existe `receta_insumo` ni las restricciones nuevas).

- [ ] **Step 3: Crear `db/migrations/0002-mejoras-revision-docente.ts`**

```ts
import type { Sequelize } from "sequelize";
import type { Migracion } from "./index";

/**
 * Mejoras posteriores a la revisión docente (25/11/2026):
 * - Tabla `receta_insumo`: consumo de insumos de cada procedimiento simple (castración y chipeo).
 * - Estado `pausado` de los operativos.
 * - Formato fijo de matrícula: "MP-" seguido de 4 números. Las existentes se normalizan
 *   con sus últimos 4 dígitos (con ceros a la izquierda): "MV-1201" → "MP-1201".
 * Como en la 0001, los valores permitidos se escriben literalmente (foto fija del esquema).
 * Nota: el SQL no usa barras invertidas (`[^0-9]` en lugar de `\D`), porque dentro de un
 * template literal de JavaScript la barra se perdería.
 */
const SQL_SUBIR = `
CREATE TABLE receta_insumo (
  id        INTEGER GENERATED BY DEFAULT AS IDENTITY,
  tipo      VARCHAR(20)   NOT NULL,
  cantidad  NUMERIC(10,2) NOT NULL,
  insumo_id INTEGER       NOT NULL,
  CONSTRAINT pk_receta_insumo PRIMARY KEY (id),
  -- Un insumo figura una sola vez en la receta de cada procedimiento.
  CONSTRAINT uq_receta_insumo UNIQUE (tipo, insumo_id),
  CONSTRAINT ck_receta_tipo CHECK (tipo IN ('castracion', 'chipeo')),
  CONSTRAINT ck_receta_cantidad CHECK (cantidad > 0),
  CONSTRAINT fk_receta_insumo FOREIGN KEY (insumo_id) REFERENCES insumo (id)
);

ALTER TABLE operativo DROP CONSTRAINT ck_operativo_estado;
ALTER TABLE operativo ADD CONSTRAINT ck_operativo_estado
  CHECK (estado IN ('programado', 'en_curso', 'pausado', 'realizado', 'cancelado'));

UPDATE veterinario
   SET matricula = 'MP-' || lpad(right(regexp_replace(matricula, '[^0-9]', '', 'g'), 4), 4, '0')
 WHERE matricula IS NOT NULL AND matricula !~ '^MP-[0-9]{4}$';
ALTER TABLE veterinario ADD CONSTRAINT ck_veterinario_matricula_formato
  CHECK (matricula IS NULL OR matricula ~ '^MP-[0-9]{4}$');
`;

/** Revierte la migración (los operativos pausados vuelven a "en curso"). */
const SQL_BAJAR = `
ALTER TABLE veterinario DROP CONSTRAINT IF EXISTS ck_veterinario_matricula_formato;
UPDATE operativo SET estado = 'en_curso' WHERE estado = 'pausado';
ALTER TABLE operativo DROP CONSTRAINT ck_operativo_estado;
ALTER TABLE operativo ADD CONSTRAINT ck_operativo_estado
  CHECK (estado IN ('programado', 'en_curso', 'realizado', 'cancelado'));
DROP TABLE IF EXISTS receta_insumo;
`;

export const mejorasRevisionDocente: Migracion = {
  nombre: "0002-mejoras-revision-docente",
  // Todo en una transacción: si la normalización de matrículas choca (matrícula repetida), no se aplica nada.
  up: async (sequelize: Sequelize) => {
    await sequelize.transaction((transaction) => sequelize.query(SQL_SUBIR, { transaction }));
  },
  down: async (sequelize: Sequelize) => {
    await sequelize.transaction((transaction) => sequelize.query(SQL_BAJAR, { transaction }));
  },
};
```

- [ ] **Step 4: Registrar la migración en `db/migrations/index.ts`**

Reemplazar la línea `import { esquemaInicial } from "./0001-esquema-inicial";` por:

```ts
import { esquemaInicial } from "./0001-esquema-inicial";
import { mejorasRevisionDocente } from "./0002-mejoras-revision-docente";
```

y la última línea por:

```ts
export const migraciones: Migracion[] = [esquemaInicial, mejorasRevisionDocente];
```

- [ ] **Step 5: Crear `src/models/receta-insumo.ts`**

```ts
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
```

- [ ] **Step 6: `src/lib/db.ts`**

1. En el comentario inicial, reemplazar `importa los 16 modelos` por `importa los 17 modelos`.
2. Debajo de `import { ProcedimientoInsumo } from "@/models/procedimiento-insumo";` agregar:

```ts
import { RecetaInsumo } from "@/models/receta-insumo";
```

3. Dentro de `declararAsociaciones()`, antes del bloque `// Avistamientos (F9)`, agregar:

```ts
  // Consumo por procedimiento (receta de insumos; revisión docente)
  Insumo.hasMany(RecetaInsumo, { foreignKey: "insumo_id", as: "recetas" });
  RecetaInsumo.belongsTo(Insumo, { foreignKey: "insumo_id", as: "insumo" });
```

4. En el `export { … }` final, reemplazar `Procedimiento, ProcedimientoInsumo, ReporteAvistamiento,` por:

```ts
  Procedimiento, ProcedimientoInsumo, RecetaInsumo, ReporteAvistamiento,
```

- [ ] **Step 7: `src/lib/restricciones.ts`**

En el comentario inicial, reemplazar `de la migración 0001` por `de las migraciones 0001 y 0002`. En `MENSAJES_RESTRICCION`, debajo de `ux_turno_activo_por_animal: …,` agregar:

```ts
  uq_receta_insumo: "El insumo ya figura en el consumo de ese procedimiento",
```

y debajo de `fk_pi_insumo: …,` agregar:

```ts
  fk_receta_insumo: "El insumo forma parte del consumo por procedimiento",
```

- [ ] **Step 8: Matrículas de la demo con el formato nuevo**

El seed de demostración crea el personal **después** de migrar, así que debe usar el formato nuevo. En `db/seeders/demo.ts` reemplazar `matricula: "MV-1201"` por `matricula: "MP-1201"` y `matricula: "MV-1302"` por `matricula: "MP-1302"`.

- [ ] **Step 9: Ejecutar los tests de base**

Run: `npx vitest run tests/db`
Expected: PASS.

---

### Task 4: Matrícula "MP-" + 4 números

**Files:**
- Modify: `src/schemas/personal.ts`, `src/components/personal/formulario-personal.tsx`
- Create: `src/components/personal/campo-matricula.tsx`
- Modify (tests): `tests/services/personal.test.ts`

- [ ] **Step 1: Ajustar y ampliar `tests/services/personal.test.ts` (falla)**

1. Reemplazar `import type { DatosPersonal } from "@/schemas/personal";` por:

```ts
import { esquemaPersonal, type DatosPersonal } from "@/schemas/personal";
```

2. Reemplazar `matricula: "MV-1234",` (en la constante `veterinaria`) por `matricula: "MP-1234",`.
3. En el test "guarda los opcionales vacíos como nulos y rechaza una matrícula repetida", reemplazar `matricula: "MV-1234"` por `matricula: "MP-1234"` y `matricula: "mv-1234"` por `matricula: "MP-1234"`.
4. Dentro de `describe("crear personal", …)`, agregar al final:

```ts
  it("exige la matrícula con el formato MP- y 4 números (revisión docente)", () => {
    const valida = (matricula: string) => esquemaPersonal.safeParse({ ...veterinaria, matricula }).success;
    expect(valida("MP-1234")).toBe(true);
    for (const invalida of ["1234", "MP-123", "MP-12345", "MP-12a4", "MV-1234", "MP 1234"]) {
      expect(valida(invalida)).toBe(false);
    }
    // Un auxiliar puede no tener matrícula.
    expect(esquemaPersonal.safeParse({ ...auxiliar, matricula: "" }).success).toBe(true);
  });
```

Run: `npx vitest run tests/services/personal.test.ts`
Expected: FAIL en el test nuevo (el esquema todavía acepta cualquier texto).

- [ ] **Step 2: `src/schemas/personal.ts`**

Reemplazar la primera línea de imports por:

```ts
import { FORMATO_MATRICULA, TIPOS_PERSONAL } from "@/lib/constantes";
```

Reemplazar la línea `matricula: textoOpcional(20),` por:

```ts
    // "MP-" seguido de exactamente 4 números (revisión docente). Vacía solo para auxiliares (ver refine).
    matricula: z
      .string()
      .trim()
      .refine((valor) => valor === "" || FORMATO_MATRICULA.test(valor), "La matrícula es «MP-» seguida de 4 números"),
```

Run: `npx vitest run tests/services/personal.test.ts`
Expected: PASS.

- [ ] **Step 3: Crear `src/components/personal/campo-matricula.tsx`**

```tsx
"use client";

import { Input } from "@/components/ui/input";
import { PREFIJO_MATRICULA } from "@/lib/constantes";

/**
 * Matrícula con el prefijo "MP-" fijo (no editable) y solo 4 números. Descarta letras y
 * signos mientras se escribe. El valor del formulario es la matrícula completa ("MP-1234"),
 * o vacío si no se cargó ningún número.
 */
export function CampoMatricula({ id, valor, onCambiar, invalido }: {
  id: string;
  valor: string;
  onCambiar: (valor: string) => void;
  invalido?: boolean;
}) {
  const numeros = valor.startsWith(PREFIJO_MATRICULA) ? valor.slice(PREFIJO_MATRICULA.length) : valor.replace(/\D/g, "");
  return (
    <div className="flex">
      <span
        className="inline-flex h-9 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground select-none"
        aria-hidden="true"
      >
        {PREFIJO_MATRICULA}
      </span>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="1234"
        className="rounded-l-none"
        aria-invalid={invalido || undefined}
        value={numeros}
        onChange={(evento) => {
          const digitos = evento.target.value.replace(/\D/g, "").slice(0, 4);
          onCambiar(digitos === "" ? "" : `${PREFIJO_MATRICULA}${digitos}`);
        }}
      />
    </div>
  );
}
```

- [ ] **Step 4: `src/components/personal/formulario-personal.tsx`**

1. Debajo de `import type { PersonalDto } from "@/services/personal";` agregar:

```ts
import { CampoMatricula } from "./campo-matricula";
```

2. Reemplazar la descripción del `FormularioDialogo` por:

```tsx
      descripcion="La matrícula (MP- y 4 números) es obligatoria para veterinarios. La cuenta de acceso es necesaria para registrar procedimientos."
```

3. Reemplazar el bloque del campo matrícula:

```tsx
        <CampoFormulario id="matricula" etiqueta="Matrícula" error={errores.matricula?.message}>
          <Input id="matricula" {...register("matricula")} />
        </CampoFormulario>
```

por:

```tsx
        <CampoFormulario id="matricula" etiqueta="Matrícula" error={errores.matricula?.message}>
          <Controller
            control={control}
            name="matricula"
            render={({ field }) => (
              <CampoMatricula id="matricula" valor={field.value} onCambiar={field.onChange} invalido={!!errores.matricula} />
            )}
          />
        </CampoFormulario>
```

Run: `npx tsc --noEmit`
Expected: sin errores.

---

### Task 5: Servicio de recetas, insumos necesarios y API

**Files:**
- Create: `src/services/recetas.ts`, `src/app/api/insumos/receta/route.ts`, `src/app/api/insumos/receta/[tipo]/route.ts`, `src/app/api/operativos/[id]/insumos/route.ts`
- Modify: `src/schemas/insumos.ts`, `src/services/insumos.ts`, `src/app/api/insumos/opciones/route.ts`
- Test: `tests/services/recetas.test.ts`

- [ ] **Step 1: Escribir el test (falla)**

Crear `tests/services/recetas.test.ts`:

```ts
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { RecetaInsumo, sequelize } from "@/lib/db";
import { crearInsumo, eliminarInsumo } from "@/services/insumos";
import {
  compararConStock, consumoDeOperativo, exigirStockSuficiente, insumosNecesariosOperativo, obtenerRecetas,
  reemplazarReceta,
} from "@/services/recetas";
import { reiniciarDatos } from "../helpers/bd";
import { adminSemilla, crearAnimalPrueba, crearOperativoPrueba, crearTurnoPrueba } from "../helpers/fabricas";

beforeEach(reiniciarDatos);
afterAll(() => sequelize.close());

/** Insumos de prueba: Gasas (3 paquetes) y Guantes (10 pares). */
async function insumos() {
  const admin = await adminSemilla();
  const gasas = await crearInsumo({ nombre: "Gasas", unidad: "paquetes", stock_minimo: 1, stock_inicial: 3 }, admin.id);
  const guantes = await crearInsumo({ nombre: "Guantes", unidad: "pares", stock_minimo: 1, stock_inicial: 10 }, admin.id);
  return { gasas, guantes };
}

describe("consumo por procedimiento (receta)", () => {
  it("reemplaza la receta completa de un procedimiento y la devuelve con nombre y unidad", async () => {
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    const recetas = await reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 2 }] });
    expect(recetas).toEqual({
      castracion: [{ insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", cantidad: "2.00" }],
      chipeo: [],
    });
    expect(await obtenerRecetas()).toEqual(recetas);
  });

  it("rechaza insumos inexistentes", async () => {
    await expect(reemplazarReceta("chipeo", { items: [{ insumo_id: 999, cantidad: 1 }] })).rejects.toMatchObject({
      campos: { items: "Uno de los insumos seleccionados no existe" },
    });
  });

  it("no elimina un insumo que forma parte de una receta", async () => {
    const admin = await adminSemilla();
    // Sin stock inicial no hay movimientos: lo único que impide eliminarlo es la receta.
    const jeringas = await crearInsumo({ nombre: "Jeringas", unidad: "u", stock_minimo: 0, stock_inicial: 0 }, admin.id);
    await reemplazarReceta("chipeo", { items: [{ insumo_id: jeringas.id, cantidad: 1 }] });
    await expect(eliminarInsumo(jeringas.id)).rejects.toThrow("forma parte del consumo por procedimiento");
    await reemplazarReceta("chipeo", { items: [] });
    await expect(eliminarInsumo(jeringas.id)).resolves.toBeUndefined();
    expect(await RecetaInsumo.count()).toBe(0);
  });
});

describe("insumos necesarios de un operativo", () => {
  it("suma la receta de cada turno activo y la compara con el stock", async () => {
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    await reemplazarReceta("chipeo", { items: [{ insumo_id: guantes.id, cantidad: 1 }] });
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    // Tres castraciones activas y una cancelada (no cuenta); luego una castración y chipeo.
    for (const estado of ["pendiente", "confirmado", "confirmado", "cancelado"] as const) {
      await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, estado);
    }
    const combinado = await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, "confirmado");
    await combinado.update({ tipo_solicitado: "castracion_y_chipeo" });

    expect(await insumosNecesariosOperativo(operativo.id)).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", necesario: "4.00", disponible: "3.00", faltante: "1.00" },
      { insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", necesario: "5.00", disponible: "10.00", faltante: "0.00" },
    ]);
    await expect(
      exigirStockSuficiente(await consumoDeOperativo(operativo.id), "para iniciar el operativo"),
    ).rejects.toThrow("No hay insumos suficientes para iniciar el operativo: faltan 1,00 paquetes de Gasas");
  });

  it("sin receta cargada no hay insumos necesarios", async () => {
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, "confirmado");
    expect(await compararConStock(await consumoDeOperativo(operativo.id))).toEqual([]);
    await expect(insumosNecesariosOperativo(9999)).rejects.toThrow("El operativo no existe");
  });
});
```

Run: `npx vitest run tests/services/recetas.test.ts`
Expected: FAIL (no existe `@/services/recetas`).

- [ ] **Step 2: Esquemas en `src/schemas/insumos.ts`**

Reemplazar las dos primeras líneas (imports) por:

```ts
import { TIPOS_MOVIMIENTO, TIPOS_RECETA } from "@/lib/constantes";
import { cantidadNoNegativa, cantidadPositiva, esquemaListado, idSeleccionado, textoRequerido, z } from "./comun";
```

Al final del archivo agregar:

```ts
/** Receta (consumo) de un procedimiento simple: insumos sin repetir y cantidades positivas. */
export const esquemaReceta = z
  .object({
    items: z
      .array(z.object({ insumo_id: idSeleccionado("Seleccione un insumo"), cantidad: cantidadPositiva }))
      .max(20, "Máximo 20 insumos"),
  })
  .refine((datos) => new Set(datos.items.map((item) => item.insumo_id)).size === datos.items.length, {
    path: ["items"],
    message: "No repita insumos: sume las cantidades en una sola fila",
  });
export type DatosReceta = z.infer<typeof esquemaReceta>;

/** Procedimiento simple de la URL (`/api/insumos/receta/[tipo]`). */
export const esquemaTipoReceta = z.enum(TIPOS_RECETA, "Procedimiento no válido");

/** Opciones de insumos: con stock (por defecto) o todos (`todos=1`, para cargar recetas). */
export const esquemaOpcionesInsumos = z.object({ todos: z.enum(["0", "1"]).default("0") });
```

- [ ] **Step 3: Crear `src/services/recetas.ts`**

```ts
import { Op, type Transaction } from "sequelize";
import { aCentesimos, deCentesimos, formatearCantidad } from "@/lib/cantidades";
import { ESTADOS_TURNO_ACTIVOS, type TipoProcedimiento, type TipoReceta } from "@/lib/constantes";
import { Insumo, Operativo, RecetaInsumo, sequelize, Turno } from "@/lib/db";
import { ReglaNegocioError, ValidacionError } from "@/lib/errores";
import { consumoDe, sumarConsumos, type RecetasDto } from "@/lib/recetas";
import type { DatosReceta } from "@/schemas/insumos";
import { buscarPorId } from "./comun";

/**
 * Consumo de insumos por procedimiento (revisión docente). Es la única fuente del cálculo
 * "insumos necesarios vs. stock" que usan operativos (iniciar y reanudar), turnos (operativo
 * en curso) y procedimientos (receta cubierta antes de registrar).
 */

/** Insumo necesario comparado con el stock actual (cantidades con 2 decimales, como texto). */
export interface InsumoNecesarioDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  necesario: string;
  disponible: string;
  /** Lo que falta para cubrir lo necesario ("0.00" si alcanza). */
  faltante: string;
}

/** Recetas de castración y chipeo con el nombre y la unidad de cada insumo, por nombre. */
export async function obtenerRecetas(transaction?: Transaction): Promise<RecetasDto> {
  const filas = await RecetaInsumo.findAll({
    include: [{ association: "insumo", attributes: ["id", "nombre", "unidad"] }],
    order: [["insumo", "nombre", "ASC"]],
    transaction,
  });
  const recetas: RecetasDto = { castracion: [], chipeo: [] };
  for (const fila of filas) {
    recetas[fila.tipo].push({
      insumo_id: fila.insumo_id,
      insumo: fila.insumo!.nombre,
      unidad: fila.insumo!.unidad,
      cantidad: deCentesimos(aCentesimos(fila.cantidad)),
    });
  }
  return recetas;
}

/** Reemplaza la receta completa de un procedimiento simple, en una transacción (solo administrador). */
export async function reemplazarReceta(tipo: TipoReceta, datos: DatosReceta): Promise<RecetasDto> {
  return sequelize.transaction(async (transaction) => {
    const ids = datos.items.map((item) => item.insumo_id);
    const existentes = await Insumo.count({ where: { id: ids }, transaction });
    if (existentes !== ids.length) {
      throw new ValidacionError("Revise los datos ingresados", { items: "Uno de los insumos seleccionados no existe" });
    }
    await RecetaInsumo.destroy({ where: { tipo }, transaction });
    await RecetaInsumo.bulkCreate(
      datos.items.map((item) => ({ tipo, insumo_id: item.insumo_id, cantidad: deCentesimos(aCentesimos(item.cantidad)) })),
      { transaction },
    );
    return obtenerRecetas(transaction);
  });
}

/** Consumo de un tipo de procedimiento según las recetas cargadas (insumo → centésimos). */
export async function consumoDeProcedimiento(tipo: TipoProcedimiento, transaction?: Transaction): Promise<Map<number, number>> {
  return consumoDe(await obtenerRecetas(transaction), tipo);
}

/** Consumo de los turnos activos (pendientes o confirmados) de un operativo. */
export async function consumoDeOperativo(operativoId: number, transaction?: Transaction): Promise<Map<number, number>> {
  const recetas = await obtenerRecetas(transaction);
  const turnos = await Turno.findAll({
    attributes: ["tipo_solicitado"],
    where: { operativo_id: operativoId, estado: { [Op.in]: ESTADOS_TURNO_ACTIVOS } },
    transaction,
  });
  return turnos.reduce(
    (total, turno) => sumarConsumos(total, consumoDe(recetas, turno.tipo_solicitado)),
    new Map<number, number>(),
  );
}

/** Compara un consumo con el stock actual: necesario, disponible y faltante de cada insumo (por nombre). */
export async function compararConStock(consumo: Map<number, number>, transaction?: Transaction): Promise<InsumoNecesarioDto[]> {
  if (consumo.size === 0) return [];
  const insumos = await Insumo.findAll({ where: { id: [...consumo.keys()] }, order: [["nombre", "ASC"]], transaction });
  return insumos.map((insumo) => {
    const necesario = consumo.get(insumo.id)!;
    const disponible = aCentesimos(insumo.stock_actual);
    return {
      insumo_id: insumo.id,
      insumo: insumo.nombre,
      unidad: insumo.unidad,
      necesario: deCentesimos(necesario),
      disponible: deCentesimos(disponible),
      faltante: deCentesimos(Math.max(necesario - disponible, 0)),
    };
  });
}

/** Insumos necesarios para los turnos activos de un operativo (404 si el operativo no existe). */
export async function insumosNecesariosOperativo(operativoId: number): Promise<InsumoNecesarioDto[]> {
  await buscarPorId(Operativo, operativoId, "El operativo no existe");
  return compararConStock(await consumoDeOperativo(operativoId));
}

/**
 * Lanza un error de negocio (409) si el stock no cubre el consumo. `para` completa el mensaje:
 * «No hay insumos suficientes para iniciar el operativo: faltan 2,00 paquetes de Gasas estériles».
 */
export async function exigirStockSuficiente(
  consumo: Map<number, number>,
  para: string,
  transaction?: Transaction,
): Promise<void> {
  const faltantes = (await compararConStock(consumo, transaction)).filter((item) => aCentesimos(item.faltante) > 0);
  if (faltantes.length > 0) {
    const detalle = faltantes.map((item) => `${formatearCantidad(item.faltante, item.unidad)} de ${item.insumo}`).join(", ");
    throw new ReglaNegocioError(`No hay insumos suficientes ${para}: faltan ${detalle}`);
  }
}
```

- [ ] **Step 4: `src/services/insumos.ts`**

1. Reemplazar `import { Insumo, MovimientoInsumo, ProcedimientoInsumo, sequelize } from "@/lib/db";` por:

```ts
import { Insumo, MovimientoInsumo, ProcedimientoInsumo, RecetaInsumo, sequelize } from "@/lib/db";
```

2. Reemplazar la función `opcionesInsumos` completa por:

```ts
/**
 * Insumos para las listas desplegables: con stock disponible (formulario de procedimientos, F7)
 * o todos (`todos`), para cargar el consumo por procedimiento aunque hoy no haya stock.
 */
export async function opcionesInsumos(todos = false): Promise<Opcion[]> {
  const insumos = await Insumo.findAll({
    where: todos ? {} : { stock_actual: { [Op.gt]: 0 } },
    order: [["nombre", "ASC"]],
  });
  return insumos.map((insumo) => ({
    id: insumo.id,
    etiqueta: `${insumo.nombre} (disponible: ${formatearCantidad(insumo.stock_actual, insumo.unidad)})`,
  }));
}
```

3. En `eliminarInsumo`, debajo de `const insumo = await buscarPorId(Insumo, id, "El insumo no existe", { transaction });` agregar:

```ts
    // Un insumo de la receta no se elimina: dejaría sin sentido el cálculo de insumos necesarios.
    const enRecetas = await RecetaInsumo.count({ where: { insumo_id: id }, transaction });
    if (enRecetas > 0) {
      throw new ReglaNegocioError(
        "No se puede eliminar el insumo porque forma parte del consumo por procedimiento: quítelo antes de esa receta",
      );
    }
```

- [ ] **Step 5: API**

Reemplazar `src/app/api/insumos/opciones/route.ts` por:

```ts
import { NextResponse, type NextRequest } from "next/server";
import { leerParametros, manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { esquemaOpcionesInsumos } from "@/schemas/insumos";
import { opcionesInsumos } from "@/services/insumos";

/** GET /api/insumos/opciones[?todos=1] — insumos con stock (procedimientos) o todos (consumo por procedimiento). */
export const GET = manejarApi(async (request: NextRequest) => {
  await requerirSesion("insumos:ver");
  const { todos } = leerParametros(request, esquemaOpcionesInsumos);
  return NextResponse.json(await opcionesInsumos(todos === "1"));
});
```

Crear `src/app/api/insumos/receta/route.ts`:

```ts
import { NextResponse } from "next/server";
import { manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { obtenerRecetas } from "@/services/recetas";

/** GET /api/insumos/receta — consumo por procedimiento (castración y chipeo). */
export const GET = manejarApi(async () => {
  await requerirSesion("insumos:ver");
  return NextResponse.json(await obtenerRecetas());
});
```

Crear `src/app/api/insumos/receta/[tipo]/route.ts`:

```ts
import { NextResponse } from "next/server";
import { leerCuerpo, manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { esquemaReceta, esquemaTipoReceta } from "@/schemas/insumos";
import { reemplazarReceta } from "@/services/recetas";

/** Contexto de la ruta con el parámetro dinámico `[tipo]` (en Next.js 16 llega como Promise). */
type ContextoTipo = { params: Promise<{ tipo: string }> };

/** PUT /api/insumos/receta/:tipo — reemplaza el consumo de castración o chipeo (solo administrador). */
export const PUT = manejarApi<ContextoTipo>(async (request, { params }) => {
  await requerirSesion("insumos:receta");
  const tipo = esquemaTipoReceta.parse((await params).tipo);
  const datos = await leerCuerpo(request, esquemaReceta);
  return NextResponse.json(await reemplazarReceta(tipo, datos));
});
```

Crear `src/app/api/operativos/[id]/insumos/route.ts`:

```ts
import { NextResponse } from "next/server";
import { leerId, manejarApi, type ContextoId } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { insumosNecesariosOperativo } from "@/services/recetas";

/** GET /api/operativos/:id/insumos — insumos necesarios para los turnos activos, comparados con el stock. */
export const GET = manejarApi<ContextoId>(async (_request, { params }) => {
  await requerirSesion("operativos:ver");
  return NextResponse.json(await insumosNecesariosOperativo(await leerId(params)));
});
```

- [ ] **Step 6: Ejecutar**

Run: `npx vitest run tests/services/recetas.test.ts tests/services/insumos.test.ts`
Expected: PASS (los 5 tests nuevos y los de insumos existentes).

Run: `npx tsc --noEmit`
Expected: sin errores.

---

### Task 6: Pantalla "Consumo por procedimiento" (Insumos)

**Files:**
- Create: `src/components/insumos/formulario-receta.tsx`, `src/components/insumos/consumo-procedimientos.tsx`
- Modify: `src/components/insumos/gestion-insumos.tsx`, `src/app/(panel)/insumos/page.tsx`

- [ ] **Step 1: Crear `src/components/insumos/formulario-receta.tsx`**

```tsx
"use client";

import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { llamarApi } from "@/lib/cliente-api";
import type { TipoReceta } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import { mostrarErrorFormulario } from "@/lib/formularios";
import type { ItemRecetaDto } from "@/lib/recetas";
import { esquemaReceta, type DatosReceta } from "@/schemas/insumos";

/**
 * Edición del consumo de un procedimiento simple (solo administrador): filas de insumo y
 * cantidad. Se ofrecen todos los insumos, aunque hoy no tengan stock.
 */
export function FormularioReceta({ tipo, items, onCerrar, onGuardado }: {
  tipo: TipoReceta;
  items: ItemRecetaDto[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { register, control, handleSubmit, setError, formState } = useForm<DatosReceta>({
    resolver: zodResolver(esquemaReceta),
    defaultValues: { items: items.map((item) => ({ insumo_id: item.insumo_id, cantidad: Number(item.cantidad) })) },
  });
  const filas = useFieldArray({ control, name: "items" });
  const procedimiento = ETIQUETAS_TIPO_PROCEDIMIENTO[tipo];

  async function guardar(datos: DatosReceta) {
    try {
      await llamarApi(`/api/insumos/receta/${tipo}`, { metodo: "PUT", cuerpo: datos });
      toast.success(`Consumo de «${procedimiento}» actualizado`);
      onGuardado();
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo guardar el consumo");
    }
  }

  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo={`Consumo de «${procedimiento}»`}
      descripcion="Insumos y cantidades que usa cada procedimiento. Con ellos se calcula lo necesario para cada operativo y se precarga el registro del procedimiento."
      idFormulario="formulario-receta"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      <form id="formulario-receta" onSubmit={handleSubmit(guardar)} className="grid gap-2" noValidate>
        {filas.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">Sin insumos. Agregue los que usa el procedimiento.</p>
        )}
        {filas.fields.map((campo, indice) => (
          <div key={campo.id} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-start gap-2">
            <div className="grid gap-1">
              <Controller
                control={control}
                name={`items.${indice}.insumo_id`}
                render={({ field }) => (
                  <SelectOpciones
                    id={`receta-insumo-${indice}`}
                    url="/api/insumos/opciones?todos=1"
                    valor={field.value}
                    onCambiar={field.onChange}
                    placeholder="Insumo…"
                    invalido={!!errores.items?.[indice]?.insumo_id}
                  />
                )}
              />
              {errores.items?.[indice]?.insumo_id && (
                <p className="text-sm text-destructive" role="alert">{errores.items[indice]?.insumo_id?.message}</p>
              )}
            </div>
            <div className="grid gap-1">
              <Input
                type="number"
                step="0.01"
                min={0}
                aria-label="Cantidad"
                placeholder="Cantidad"
                {...register(`items.${indice}.cantidad`, { valueAsNumber: true })}
              />
              {errores.items?.[indice]?.cantidad && (
                <p className="text-sm text-destructive" role="alert">{errores.items[indice]?.cantidad?.message}</p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar insumo"
              title="Quitar insumo"
              onClick={() => filas.remove(indice)}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {(errores.items?.message ?? errores.items?.root?.message) && (
          <p className="text-sm text-destructive" role="alert">{errores.items?.message ?? errores.items?.root?.message}</p>
        )}
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => filas.append({ insumo_id: null as unknown as number, cantidad: undefined as unknown as number })}
        >
          <Plus /> Agregar insumo
        </Button>
      </form>
    </FormularioDialogo>
  );
}
```

- [ ] **Step 2: Crear `src/components/insumos/consumo-procedimientos.tsx`**

```tsx
"use client";

import { useState } from "react";
import useSWR from "swr";
import { Pencil } from "lucide-react";
import { TablaDatos, type Columna } from "@/components/comunes/tabla-datos";
import { Button } from "@/components/ui/button";
import { formatearCantidad } from "@/lib/cantidades";
import { obtenerJson } from "@/lib/cliente-api";
import { TIPOS_RECETA, type TipoReceta } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import type { ItemRecetaDto, RecetasDto } from "@/lib/recetas";
import { FormularioReceta } from "./formulario-receta";

const COLUMNAS: Columna<ItemRecetaDto>[] = [
  { titulo: "Insumo", celda: (item) => item.insumo },
  { titulo: "Cantidad por procedimiento", celda: (item) => formatearCantidad(item.cantidad, item.unidad) },
];

/**
 * Consumo por procedimiento (revisión docente): qué insumos usa una castración y un chipeo.
 * Con estas cantidades se calculan los insumos necesarios de cada operativo. Lo edita el administrador.
 */
export function ConsumoProcedimientos({ puedeEditar }: { puedeEditar: boolean }) {
  const { data: recetas, mutate } = useSWR<RecetasDto>("/api/insumos/receta", obtenerJson);
  const [editando, setEditando] = useState<TipoReceta | null>(null);

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">Consumo por procedimiento</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Insumos que usa cada procedimiento. «Castración y chipeo» suma ambos. Un operativo no se puede iniciar si el stock no
        alcanza para sus turnos.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        {TIPOS_RECETA.map((tipo) => (
          <div key={tipo}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">{ETIQUETAS_TIPO_PROCEDIMIENTO[tipo]}</h3>
              {puedeEditar && (
                <Button variant="outline" size="sm" onClick={() => setEditando(tipo)}>
                  <Pencil /> Editar
                </Button>
              )}
            </div>
            <TablaDatos
              columnas={COLUMNAS}
              filas={recetas?.[tipo]}
              claveFila={(item) => item.insumo_id}
              cargando={!recetas}
              mensajeVacio="Sin insumos cargados"
            />
          </div>
        ))}
      </div>

      {editando && recetas && (
        <FormularioReceta
          tipo={editando}
          items={recetas[editando]}
          onCerrar={() => setEditando(null)}
          onGuardado={async () => {
            setEditando(null);
            await mutate();
          }}
        />
      )}
    </section>
  );
}
```

- [ ] **Step 3: `src/components/insumos/gestion-insumos.tsx`**

1. Debajo de `import { FormularioInsumo } from "./formulario-insumo";` agregar:

```ts
import { ConsumoProcedimientos } from "./consumo-procedimientos";
```

2. Reemplazar la firma:

```tsx
export function GestionInsumos({ puedeGestionar }: { puedeGestionar: boolean }) {
```

por:

```tsx
export function GestionInsumos({ puedeGestionar, puedeEditarReceta }: {
  puedeGestionar: boolean;
  /** Solo el administrador edita el consumo por procedimiento. */
  puedeEditarReceta: boolean;
}) {
```

3. Inmediatamente después del cierre `/>` de `<ListadoPaginado … />` agregar:

```tsx
      <ConsumoProcedimientos puedeEditar={puedeEditarReceta} />
```

- [ ] **Step 4: `src/app/(panel)/insumos/page.tsx`**

Reemplazar la línea del `return` por:

```tsx
  return (
    <GestionInsumos
      puedeGestionar={tienePermiso(sesion.rol, "insumos:gestionar")}
      puedeEditarReceta={tienePermiso(sesion.rol, "insumos:receta")}
    />
  );
```

Run: `npx tsc --noEmit` y `npm run lint`
Expected: sin errores (la advertencia conocida de `cliente-api.ts` se mantiene).

---

### Task 7: Operativos — iniciar y reanudar con stock, pausar, finalizar y suspender

**Files:**
- Modify: `src/schemas/operativos.ts`, `src/services/operativos.ts`, `src/services/personal.ts`, `src/services/reportes.ts`, `src/app/api/operativos/[id]/estado/route.ts`, `src/components/operativos/gestion-operativos.tsx`
- Test: `tests/services/operativos.test.ts`

- [ ] **Step 1: Ampliar `tests/services/operativos.test.ts` (falla)**

1. Reemplazar `import { Notificacion, sequelize, Turno } from "@/lib/db";` por:

```ts
import { Notificacion, Operativo, sequelize, Turno } from "@/lib/db";
```

2. Debajo de `import { opcionesPersonal } from "@/services/personal";` agregar:

```ts
import { crearInsumo, registrarMovimiento } from "@/services/insumos";
import { reemplazarReceta } from "@/services/recetas";
```

3. Dentro de `describe("personal asignado", …)`, al final, agregar:

```ts
  it("al cambiar fecha u horario vuelve a controlar la superposición del personal (revisión docente)", async () => {
    const veterinario = await crearPersonalPrueba();
    const manana = await crearOperativoPrueba(); // 09:00 a 13:00, en 7 días
    const tarde = await crearOperativoPrueba();
    await tarde.update({ hora_inicio: "14:00", hora_fin: "18:00" });
    await asignarPersonal(manana.id, { veterinario_id: veterinario.id });
    await asignarPersonal(tarde.id, { veterinario_id: veterinario.id });
    await expect(
      actualizarOperativo(tarde.id, await datosOperativo({ fecha: tarde.fecha, hora_inicio: "12:00", hora_fin: "16:00" })),
    ).rejects.toThrow("ya está asignado a otro operativo");
  });
```

4. Al final del archivo agregar:

```ts
describe("estados con control de insumos (revisión docente)", () => {
  /** Operativo de hoy con un turno confirmado de castración; la receta pide 1 paquete de gasas. */
  async function operativoConReceta(stockGasas: number) {
    const admin = await adminSemilla();
    const gasas = await crearInsumo(
      { nombre: "Gasas", unidad: "paquetes", stock_minimo: 0, stock_inicial: stockGasas },
      admin.id,
    );
    await reemplazarReceta("castracion", { items: [{ insumo_id: gasas.id, cantidad: 1 }] });
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    const turno = await turnoEn(operativo.id, "confirmado");
    return { operativo, turno, gasas, admin };
  }

  it("no inicia el operativo si el stock no cubre sus turnos; con stock, sí", async () => {
    const { operativo, gasas, admin } = await operativoConReceta(0);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).rejects.toThrow(
      "No hay insumos suficientes para iniciar el operativo: faltan 1,00 paquetes de Gasas",
    );
    await registrarMovimiento(gasas.id, { tipo: "ingreso", cantidad: 5, motivo: "Reposición" }, admin.id);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).resolves.toEqual({ turnosCancelados: 0 });
  });

  it("pausa y reanuda; reanudar también exige stock", async () => {
    const { operativo, gasas, admin } = await operativoConReceta(1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).rejects.toThrow(
      "Solo se puede iniciar un operativo programado o reanudar uno pausado",
    );
    await cambiarEstadoOperativo(operativo.id, { estado: "pausado" });
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "pausado" })).rejects.toThrow(
      "Solo se puede pausar un operativo en curso",
    );
    // Las gasas se usan fuera del operativo: ya no alcanzan para reanudar.
    await registrarMovimiento(gasas.id, { tipo: "egreso", cantidad: 1, motivo: "Uso en guardia" }, admin.id);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).rejects.toThrow(
      "No hay insumos suficientes para reanudar el operativo",
    );
    await registrarMovimiento(gasas.id, { tipo: "ingreso", cantidad: 2, motivo: "Reposición" }, admin.id);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).resolves.toEqual({ turnosCancelados: 0 });
    expect((await Operativo.findByPk(operativo.id))!.estado).toBe("en_curso");
  });

  it("finaliza también un operativo pausado", async () => {
    const { operativo, turno } = await operativoConReceta(1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await cambiarEstadoOperativo(operativo.id, { estado: "pausado" });
    expect(await cambiarEstadoOperativo(operativo.id, { estado: "realizado" })).toEqual({ turnosCancelados: 1 });
    await turno.reload();
    expect(turno.motivo_cancelacion).toBe(MOTIVOS_CANCELACION.noSePresento);
  });

  it("suspender cancela los turnos activos por falta de insumos y avisa a los vecinos con correo", async () => {
    const { operativo, turno } = await operativoConReceta(1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    expect(await cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).toEqual({ turnosCancelados: 1 });
    await turno.reload();
    expect([turno.estado, turno.motivo_cancelacion]).toEqual(["cancelado", MOTIVOS_CANCELACION.faltaInsumos]);
    expect((await Operativo.findByPk(operativo.id))!.estado).toBe("realizado");
    const avisos = await Notificacion.findAll({ where: { turno_id: turno.id } });
    expect(avisos.map((aviso) => aviso.tipo)).toEqual(["cancelacion"]);
    expect(avisos[0].mensaje).toContain(MOTIVOS_CANCELACION.faltaInsumos);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).rejects.toThrow(
      "Solo se puede suspender un operativo en curso o pausado",
    );
  });

  it("las opciones de turnos incluyen los operativos en curso, no los pausados", async () => {
    const programado = await crearOperativoPrueba();
    const enCurso = await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "en_curso" });
    await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "pausado" });
    expect((await opcionesOperativos()).map((opcion) => opcion.id)).toEqual([enCurso.id, programado.id]);
  });
});
```

Run: `npx vitest run tests/services/operativos.test.ts`
Expected: FAIL en los tests nuevos de estados y opciones (el de superposición ya pasa: confirma que la regla existía).

- [ ] **Step 2: `src/schemas/operativos.ts`**

Reemplazar el bloque final (comentario + `esquemaEstadoOperativo`) por:

```ts
/**
 * Cambio de estado manual: iniciar o reanudar ("en_curso"), pausar ("pausado"), finalizar
 * ("realizado") o suspender por falta de insumos ("suspendido": termina en realizado).
 */
export const esquemaEstadoOperativo = z.object({
  estado: z.enum(["en_curso", "pausado", "realizado", "suspendido"], "Estado no válido"),
});
export type DatosEstadoOperativo = z.infer<typeof esquemaEstadoOperativo>;
```

- [ ] **Step 3: `src/services/operativos.ts`**

1. Debajo de `import { anularAvisosPendientes, cargarTurnoNotificable, notificar, programarRecordatorio } from "./notificaciones";` agregar:

```ts
import { consumoDeOperativo, exigirStockSuficiente } from "./recetas";
```

2. Reemplazar la función `programadosVigentes` y las dos que la usan (`opcionesOperativos` y `proximosOperativosConCupo`) por:

```ts
/** Operativos de hoy en adelante en los estados indicados, en orden cronológico y con su cupo calculado. */
async function operativosVigentes(estados: EstadoOperativo[]): Promise<OperativoDto[]> {
  const operativos = await Operativo.findAll({
    attributes: { include: [ATRIBUTO_OCUPADOS] },
    where: { estado: { [Op.in]: estados }, fecha: { [Op.gte]: hoyLocal() } },
    include: [INCLUIR_ZONA],
    order: [["fecha", "ASC"], ["hora_inicio", "ASC"]],
  });
  return operativos.map(aDto);
}

/**
 * Operativos que admiten turnos para las listas desplegables: programados y en curso (el
 * vecino que se acerca a un operativo en curso puede recibir turno si queda cupo).
 */
export async function opcionesOperativos(): Promise<Opcion[]> {
  return (await operativosVigentes(["programado", "en_curso"])).map((o) => ({
    id: o.id,
    etiqueta:
      `${formatearFecha(o.fecha)} ${o.hora_inicio}–${o.hora_fin} · ${o.zona} · ${o.lugar} (${o.disponibles} libres)` +
      (o.estado === "en_curso" ? " · en curso" : ""),
  }));
}

/** Próximos operativos programados que todavía tienen cupo disponible (dashboard). */
export async function proximosOperativosConCupo(limite: number): Promise<OperativoDto[]> {
  return (await operativosVigentes(["programado"])).filter((operativo) => operativo.disponibles > 0).slice(0, limite);
}
```

3. Reemplazar la función `cambiarEstadoOperativo` completa (con su comentario) por:

```ts
/**
 * Cambios de estado manuales (F4 y revisión docente):
 * - en_curso: inicia un operativo programado (solo el día programado) o reanuda uno pausado.
 *   En ambos casos el stock debe cubrir los insumos de los turnos activos.
 * - pausado: detiene un operativo en curso (sin procedimientos ni turnos nuevos).
 * - realizado: finaliza un operativo en curso o pausado; los turnos activos se cancelan
 *   con "No se presentó" (sin aviso, como hasta ahora).
 * - suspendido: termina antes de tiempo por falta de insumos. Queda realizado, los turnos
 *   activos se cancelan con ese motivo y cada vecino con correo recibe el aviso.
 */
export async function cambiarEstadoOperativo(id: number, datos: DatosEstadoOperativo): Promise<ResultadoCambioEstado> {
  return sequelize.transaction(async (transaction) => {
    const operativo = await bloquearOperativo(id, transaction);

    if (datos.estado === "en_curso") {
      const reanudar = operativo.estado === "pausado";
      if (!reanudar && operativo.estado !== "programado") {
        throw new ReglaNegocioError("Solo se puede iniciar un operativo programado o reanudar uno pausado");
      }
      if (!reanudar && operativo.fecha !== hoyLocal()) {
        throw new ReglaNegocioError(`El operativo solo se puede iniciar el día programado (${formatearFecha(operativo.fecha)})`);
      }
      await exigirStockSuficiente(
        await consumoDeOperativo(id, transaction),
        reanudar ? "para reanudar el operativo" : "para iniciar el operativo",
        transaction,
      );
      await operativo.update({ estado: "en_curso" }, { transaction });
      return { turnosCancelados: 0 };
    }

    if (datos.estado === "pausado") {
      if (operativo.estado !== "en_curso") {
        throw new ReglaNegocioError("Solo se puede pausar un operativo en curso");
      }
      await operativo.update({ estado: "pausado" }, { transaction });
      return { turnosCancelados: 0 };
    }

    // Finalizar o suspender: desde en curso o pausado; en ambos casos queda realizado.
    if (operativo.estado !== "en_curso" && operativo.estado !== "pausado") {
      throw new ReglaNegocioError(
        `Solo se puede ${datos.estado === "realizado" ? "finalizar" : "suspender"} un operativo en curso o pausado`,
      );
    }
    await operativo.update({ estado: "realizado" }, { transaction });
    if (datos.estado === "realizado") {
      const ids = await cancelarTurnosActivos(id, MOTIVOS_CANCELACION.noSePresento, transaction);
      return { turnosCancelados: ids.length };
    }
    const ids = await cancelarTurnosActivos(id, MOTIVOS_CANCELACION.faltaInsumos, transaction);
    for (const turnoId of ids) {
      const notificable = await cargarTurnoNotificable(turnoId, transaction);
      await notificar(notificable, "cancelacion", transaction, MOTIVOS_CANCELACION.faltaInsumos);
    }
    return { turnosCancelados: ids.length };
  });
}
```

> El test existente "solo inicia el operativo el día programado" espera el texto "Solo se puede iniciar un operativo programado": el mensaje nuevo lo contiene, por eso no se modifica.

- [ ] **Step 4: Estado `pausado` en el resto del sistema**

`src/services/personal.ts`, en `verificarSinOperativosVigentes`: reemplazar `estado: { [Op.in]: ["programado", "en_curso"] }` por `estado: { [Op.in]: ["programado", "en_curso", "pausado"] }`, y en el mensaje de error reemplazar `"No se puede dar de baja: el integrante está asignado a un operativo programado o en curso"` por `"No se puede dar de baja: el integrante está asignado a un operativo programado o en curso (o pausado)"` (los tests existentes buscan el texto "operativo programado o en curso", que se conserva). En el comentario de la función, reemplazar "programado o en curso" por "programado, en curso o pausado". En `gestion-operativos.tsx`, el comentario de `esVigente` pasa a "Un operativo admite cambios mientras está programado, en curso o pausado."

`src/services/reportes.ts`, en `cumplimientoOperativos`: reemplazar `WHERE o.estado IN ('programado', 'en_curso')` por `WHERE o.estado IN ('programado', 'en_curso', 'pausado')`.

`src/components/operativos/gestion-operativos.tsx`: reemplazar el cuerpo de `esVigente` por:

```ts
  return estado === "programado" || estado === "en_curso" || estado === "pausado";
```

`src/app/api/operativos/[id]/estado/route.ts`: reemplazar el comentario de `POST` por:

```ts
/** POST /api/operativos/:id/estado — { estado }: "en_curso" (iniciar o reanudar), "pausado", "realizado" (finalizar) o "suspendido". */
```

- [ ] **Step 5: Ejecutar**

Run: `npx vitest run tests/services/operativos.test.ts tests/services/personal.test.ts tests/services/reportes.test.ts`
Expected: PASS.

Run: `npx tsc --noEmit`
Expected: el componente `detalle-operativo.tsx` puede seguir compilando (usa `"en_curso" | "realizado"`); se reemplaza en la Task 11.

---

### Task 8: Turnos en un operativo en curso

**Files:**
- Modify: `src/services/turnos.ts`
- Test: `tests/services/turnos.test.ts`

- [ ] **Step 1: Ajustar y ampliar `tests/services/turnos.test.ts` (falla)**

1. Reemplazar `import { instanteLocal, MS_POR_HORA } from "@/lib/fechas";` por:

```ts
import { horaLocalActual, instanteLocal, MS_POR_HORA } from "@/lib/fechas";
```

2. Debajo de `import type { DatosSolicitarTurno } from "@/schemas/turnos";` agregar:

```ts
import { crearInsumo } from "@/services/insumos";
import { reemplazarReceta } from "@/services/recetas";
```

3. Reemplazar `import { crearAnimalPrueba, crearOperativoPrueba, crearTurnoPrueba, crearVecinoPrueba } from "../helpers/fabricas";` por:

```ts
import {
  adminSemilla, crearAnimalPrueba, crearOperativoPrueba, crearTurnoPrueba, crearVecinoPrueba,
} from "../helpers/fabricas";
```

4. Reemplazar el test completo `it("rechaza operativos que no están programados", …)` (ahora un operativo en curso **sí** admite turnos) por:

```ts
  it("rechaza operativos pausados o realizados", async () => {
    const { operativo, datos } = await escenario();
    await operativo.update({ estado: "pausado" });
    await expect(solicitarTurno(datos)).rejects.toThrow("El operativo no admite turnos: está pausado");
    await operativo.update({ estado: "realizado" });
    await expect(solicitarTurno(datos)).rejects.toThrow("El operativo no admite turnos: está realizado");
  });
```

5. Al final del archivo agregar:

```ts
/** Operativo de hoy en curso de 00:00 a 23:59, para que la hora actual siempre esté dentro de la franja (L11). */
async function operativoEnCursoTodoElDia() {
  const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "en_curso" });
  await operativo.update({ hora_inicio: "00:00", hora_fin: "23:59" });
  return operativo;
}

describe("turnos en un operativo en curso (revisión docente)", () => {
  it("el turno nace confirmado, con aviso de confirmación y sin recordatorio", async () => {
    const operativo = await operativoEnCursoTodoElDia();
    const animal = await crearAnimalPrueba();
    const turno = await solicitarTurno({
      animal_id: animal.id, operativo_id: operativo.id, horario: horaLocalActual(), tipo_solicitado: "castracion",
    });
    expect(turno.estado).toBe("confirmado");
    expect(await notificacionesDe(turno.id)).toEqual([["confirmacion", "pendiente"]]);
  });

  it("rechaza un horario que ya pasó", async () => {
    const operativo = await operativoEnCursoTodoElDia();
    const animal = await crearAnimalPrueba();
    await expect(
      solicitarTurno({ animal_id: animal.id, operativo_id: operativo.id, horario: "00:00", tipo_solicitado: "castracion" }),
    ).rejects.toMatchObject({ campos: { horario: "El horario del turno ya pasó" } });
  });

  it("exige stock para lo ya comprometido más el turno nuevo", async () => {
    const admin = await adminSemilla();
    const gasas = await crearInsumo({ nombre: "Gasas", unidad: "paquetes", stock_minimo: 0, stock_inicial: 1 }, admin.id);
    await reemplazarReceta("castracion", { items: [{ insumo_id: gasas.id, cantidad: 1 }] });
    const operativo = await operativoEnCursoTodoElDia();
    // Un turno confirmado ya compromete el único paquete de gasas.
    await crearTurnoPrueba((await crearAnimalPrueba()).id, operativo.id, "confirmado");
    const animal = await crearAnimalPrueba();
    const datos: DatosSolicitarTurno = {
      animal_id: animal.id, operativo_id: operativo.id, horario: horaLocalActual(), tipo_solicitado: "castracion",
    };
    await expect(solicitarTurno(datos)).rejects.toThrow(
      "No hay insumos suficientes para atender este turno: faltan 1,00 paquetes de Gasas",
    );
    // El chipeo no usa gasas: ese turno sí se puede dar.
    await expect(solicitarTurno({ ...datos, tipo_solicitado: "chipeo" })).resolves.toMatchObject({ estado: "confirmado" });
  });
});
```

Run: `npx vitest run tests/services/turnos.test.ts`
Expected: FAIL en los tests nuevos.

- [ ] **Step 2: Imports de `src/services/turnos.ts`**

1. Reemplazar el bloque de import de `@/lib/constantes` por:

```ts
import {
  ESTADOS_TURNO_ACTIVOS, ESTADOS_TURNO_CON_CUPO, esTurnoActivo, incluyeCastracion, incluyeChipeo,
  MINUTOS_TOLERANCIA_TURNO_EN_CURSO, type EstadoOperativo, type EstadoTurno, type TipoProcedimiento,
} from "@/lib/constantes";
```

2. Reemplazar `import { horaCorta, hoyLocal, instanteLocal } from "@/lib/fechas";` por:

```ts
import { horaCorta, hoyLocal, instanteLocal, MS_POR_MINUTO } from "@/lib/fechas";
import { sumarConsumos } from "@/lib/recetas";
```

3. Debajo de `import { anularAvisosPendientes, cargarTurnoNotificable, notificar, programarRecordatorio } from "./notificaciones";` agregar:

```ts
import { consumoDeOperativo, consumoDeProcedimiento, exigirStockSuficiente } from "./recetas";
```

- [ ] **Step 3: Reemplazar `validarDisponibilidad` (función completa con su comentario)**

```ts
/**
 * Verifica que el operativo (ya bloqueado) admita un turno en ese horario: programado o en
 * curso, horario dentro de la franja, no vencido y con cupo disponible. En un operativo en
 * curso se atiende al vecino que se acerca: el horario puede ser el actual, con una tolerancia
 * de `MINUTOS_TOLERANCIA_TURNO_EN_CURSO`. `excluirTurnoId` descuenta el turno que se está
 * reprogramando (no compite consigo mismo por el cupo).
 */
async function validarDisponibilidad(
  operativo: Operativo,
  horario: string,
  transaction: Transaction,
  excluirTurnoId?: number,
): Promise<void> {
  if (operativo.estado !== "programado" && operativo.estado !== "en_curso") {
    throw new ReglaNegocioError(
      `El operativo no admite turnos: está ${ETIQUETAS_ESTADO_OPERATIVO[operativo.estado as EstadoOperativo].toLowerCase()}`,
    );
  }
  const inicio = horaCorta(operativo.hora_inicio);
  const fin = horaCorta(operativo.hora_fin);
  if (horario < inicio || horario >= fin) {
    throw new ValidacionError("Revise los datos ingresados", {
      horario: `El horario debe estar entre las ${inicio} y las ${fin}`,
    });
  }
  const tolerancia = operativo.estado === "en_curso" ? MINUTOS_TOLERANCIA_TURNO_EN_CURSO * MS_POR_MINUTO : 0;
  if (instanteLocal(operativo.fecha, horario).getTime() + tolerancia <= Date.now()) {
    throw new ValidacionError("Revise los datos ingresados", { horario: "El horario del turno ya pasó" });
  }
  const ocupados = await Turno.count({
    where: {
      operativo_id: operativo.id,
      estado: { [Op.in]: ESTADOS_TURNO_CON_CUPO },
      ...(excluirTurnoId ? { id: { [Op.ne]: excluirTurnoId } } : {}),
    },
    transaction,
  });
  if (ocupados >= operativo.cupo_maximo) {
    throw new ReglaNegocioError("El operativo no tiene cupo disponible");
  }
}

/**
 * En un operativo en curso, el stock debe alcanzar para sus turnos activos más el nuevo (o
 * el que llega reprogramado desde otro operativo): no se da un turno que no se podrá atender.
 */
async function exigirStockParaTurnoNuevo(
  operativo: Operativo,
  tipo: TipoProcedimiento,
  transaction: Transaction,
): Promise<void> {
  if (operativo.estado !== "en_curso") return;
  const consumo = sumarConsumos(
    await consumoDeOperativo(operativo.id, transaction),
    await consumoDeProcedimiento(tipo, transaction),
  );
  await exigirStockSuficiente(consumo, "para atender este turno", transaction);
}
```

- [ ] **Step 4: Reemplazar `solicitarTurno` (función completa con su comentario)**

```ts
/**
 * Solicitud de turno (F3). En un operativo programado queda pendiente hasta que se confirma
 * y no genera avisos. En uno en curso (vecino que se acerca sin turno previo) el stock debe
 * alcanzar para atenderlo, y el turno nace confirmado con su aviso de confirmación (el
 * recordatorio no aplica: el turno es inmediato).
 */
export async function solicitarTurno(datos: DatosSolicitarTurno): Promise<TurnoDto> {
  return sequelize.transaction(async (transaction) => {
    const operativo = await bloquearOperativo(datos.operativo_id, transaction);
    const animal = await exigirReferencia(Animal, datos.animal_id, "animal_id", "El animal seleccionado no existe", transaction);
    await validarAnimal(animal, datos.tipo_solicitado, transaction);
    await validarDisponibilidad(operativo, datos.horario, transaction);
    await exigirStockParaTurnoNuevo(operativo, datos.tipo_solicitado, transaction);
    const enCurso = operativo.estado === "en_curso";
    const turno = await Turno.create(
      {
        horario: datos.horario,
        tipo_solicitado: datos.tipo_solicitado,
        estado: enCurso ? "confirmado" : "pendiente",
        animal_id: animal.id,
        operativo_id: operativo.id,
      },
      { transaction },
    );
    if (enCurso) {
      const notificable = await cargarTurnoNotificable(turno.id, transaction);
      await notificar(notificable, "confirmacion", transaction);
    }
    return obtenerTurnoDto(turno.id, transaction);
  });
}
```

- [ ] **Step 5: `reprogramarTurno`**

Debajo de la línea `await validarDisponibilidad(destino, datos.horario, transaction, turno.id);` agregar:

```ts
    // Si llega a un operativo en curso desde otro, también se suma a sus insumos necesarios.
    if (turno.operativo_id !== destino.id) {
      await exigirStockParaTurnoNuevo(destino, turno.tipo_solicitado, transaction);
    }
```

- [ ] **Step 6: Ejecutar**

Run: `npx vitest run tests/services/turnos.test.ts tests/services/operativos.test.ts`
Expected: PASS.

---

### Task 9: Procedimientos — receta cubierta y formulario precargado

**Files:**
- Modify: `src/services/procedimientos.ts`, `src/components/procedimientos/formulario-procedimiento.tsx`
- Test: `tests/services/procedimientos.test.ts`

- [ ] **Step 1: Ampliar `tests/services/procedimientos.test.ts` (falla)**

Debajo de `import { registrarProcedimiento, turnosParaAtender } from "@/services/procedimientos";` agregar:

```ts
import { reemplazarReceta } from "@/services/recetas";
```

Al final del archivo agregar:

```ts
describe("insumos de la receta (revisión docente)", () => {
  it("no registra el procedimiento si el stock no cubre la receta, aunque no se carguen esos insumos", async () => {
    const e = await escenario();
    const admin = await adminSemilla();
    const guantes = await crearInsumo({ nombre: "Guantes", unidad: "pares", stock_minimo: 0, stock_inicial: 0 }, admin.id);
    await reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 1 }] });
    await expect(registrarProcedimiento(e.datos, e.usuario.id)).rejects.toThrow(
      "No hay insumos suficientes para la castración y chipeo: faltan 1,00 pares de Guantes",
    );
    await esperarSinCambios(e);
  });

  it("no registra procedimientos en un operativo pausado", async () => {
    const e = await escenario();
    await e.operativo.update({ estado: "pausado" });
    await expect(registrarProcedimiento(e.datos, e.usuario.id)).rejects.toThrow(
      "El operativo debe estar en curso (está pausado)",
    );
  });
});
```

Run: `npx vitest run tests/services/procedimientos.test.ts`
Expected: FAIL en el primer test nuevo (el segundo ya pasa: la regla "en curso" existía).

- [ ] **Step 2: `src/services/procedimientos.ts`**

1. Debajo de `import { anularAvisosPendientes } from "./notificaciones";` agregar:

```ts
import { consumoDeProcedimiento, exigirStockSuficiente } from "./recetas";
```

2. Insertar entre el final del bloque `// 4) Chip: …` (después de su `}` de cierre) y la línea `// 5) Procedimiento.`:

```ts
    // 5) Receta: sin stock para el consumo del procedimiento no se puede realizar, aunque se
    //    quiten insumos de la lista (por ejemplo, castrar sin guantes; revisión docente).
    await exigirStockSuficiente(
      await consumoDeProcedimiento(datos.tipo, transaction),
      `para la ${ETIQUETAS_TIPO_PROCEDIMIENTO[datos.tipo].toLowerCase()}`,
      transaction,
    );
```

3. Renumerar los comentarios siguientes: `// 5) Procedimiento.` → `// 6) Procedimiento.`, `// 6) Insumos:` → `// 7) Insumos:`, `// 7) Animal:` → `// 8) Animal:`, `// 8) Turno completado` → `// 9) Turno completado`, `// 9) Historial clínico` → `// 10) Historial clínico`.

Run: `npx vitest run tests/services/procedimientos.test.ts`
Expected: PASS.

- [ ] **Step 3: `src/components/procedimientos/formulario-procedimiento.tsx`**

1. Reemplazar `import { useState } from "react";` por `import { useEffect, useState } from "react";` y debajo de `import { zodResolver } from "@hookform/resolvers/zod";` agregar `import useSWR from "swr";`.
2. Reemplazar `import { llamarApi } from "@/lib/cliente-api";` por `import { llamarApi, obtenerJson } from "@/lib/cliente-api";` y debajo de `import { mostrarErrorFormulario } from "@/lib/formularios";` agregar:

```ts
import { insumosDeReceta, type RecetasDto } from "@/lib/recetas";
```

3. En el comentario de la función, reemplazar `una lista de insumos usados.` por `una lista de insumos usados, precargada con el consumo por procedimiento.`
4. Debajo de `const tipo = useWatch({ control, name: "tipo" });` agregar:

```ts
  // Precarga los insumos del consumo por procedimiento del tipo elegido; el veterinario puede ajustarlos.
  const { replace } = insumos;
  const { data: recetas } = useSWR<RecetasDto>("/api/insumos/receta", obtenerJson);
  useEffect(() => {
    if (recetas) replace(insumosDeReceta(recetas, tipo));
  }, [recetas, tipo, replace]);
```

5. Debajo de `<legend className="text-sm font-medium">Insumos usados</legend>` agregar:

```tsx
            <p className="text-xs text-muted-foreground">
              Se precargan con el consumo por procedimiento. Ajuste las cantidades si usó otras.
            </p>
```

Run: `npx tsc --noEmit` y `npm run lint`
Expected: sin errores.

---

### Task 10: Ficha del animal — castración y chip irreversibles

**Files:**
- Modify: `src/services/animales.ts`
- Test: `tests/services/animales.test.ts`

- [ ] **Step 1: Ampliar `tests/services/animales.test.ts` (falla)**

Al final del archivo agregar:

```ts
describe("castración y chip registrados (revisión docente)", () => {
  const CHIP = "985112003456789";

  it("permite el alta de un animal ya castrado y con chip", async () => {
    const vecino = await crearVecinoPrueba();
    await expect(crearAnimal(datosAnimal(vecino.id, { castrado: true, numero_chip: CHIP }))).resolves.toMatchObject({
      castrado: true,
      numero_chip: CHIP,
    });
  });

  it("no revierte la castración ni cambia o borra el chip desde la ficha", async () => {
    const vecino = await crearVecinoPrueba();
    const animal = await crearAnimal(datosAnimal(vecino.id, { castrado: true, numero_chip: CHIP }));
    await expect(actualizarAnimal(animal.id, datosAnimal(vecino.id, { castrado: false, numero_chip: "" }))).rejects.toMatchObject({
      campos: {
        castrado: "La castración ya registrada no se puede revertir",
        numero_chip: "El chip ya registrado no se puede modificar",
      },
    });
    await expect(
      actualizarAnimal(animal.id, datosAnimal(vecino.id, { castrado: true, numero_chip: "985112000000001" })),
    ).rejects.toMatchObject({ campos: { numero_chip: "El chip ya registrado no se puede modificar" } });
    // Los demás datos se siguen pudiendo editar.
    await expect(
      actualizarAnimal(animal.id, datosAnimal(vecino.id, { nombre: "Toby", castrado: true, numero_chip: CHIP })),
    ).resolves.toMatchObject({ nombre: "Toby" });
  });

  it("permite registrar en la ficha la castración o el chip que faltaban", async () => {
    const vecino = await crearVecinoPrueba();
    const animal = await crearAnimal(datosAnimal(vecino.id));
    await expect(
      actualizarAnimal(animal.id, datosAnimal(vecino.id, { castrado: true, numero_chip: CHIP })),
    ).resolves.toMatchObject({ castrado: true, numero_chip: CHIP });
  });
});
```

Run: `npx vitest run tests/services/animales.test.ts`
Expected: FAIL en el segundo test nuevo.

- [ ] **Step 2: `src/services/animales.ts`**

1. Antes de la función `aAtributos` agregar:

```ts
/**
 * Lo ya realizado no se deshace desde la ficha (revisión docente): un animal castrado no
 * vuelve a "sin castrar" y un chip registrado no se cambia ni se borra. Así no se puede
 * pedir una segunda castración ni colocar un segundo chip.
 */
function exigirProcedimientosIrreversibles(animal: Animal, datos: DatosAnimal): void {
  const campos: Record<string, string> = {};
  if (animal.castrado && !datos.castrado) {
    campos.castrado = "La castración ya registrada no se puede revertir";
  }
  if (animal.numero_chip && nuloSiVacio(datos.numero_chip) !== animal.numero_chip) {
    campos.numero_chip = "El chip ya registrado no se puede modificar";
  }
  if (Object.keys(campos).length > 0) {
    throw new ValidacionError("Revise los datos ingresados", campos);
  }
}
```

2. En `actualizarAnimal`, debajo de `const animal = await buscarAnimal(id, transaction);` agregar:

```ts
    exigirProcedimientosIrreversibles(animal, datos);
```

Run: `npx vitest run tests/services/animales.test.ts`
Expected: PASS.

---

### Task 11: Interfaz — detalle del operativo, turno en curso y altas rápidas

**Files:**
- Create: `src/components/operativos/insumos-operativo.tsx`
- Replace: `src/components/operativos/detalle-operativo.tsx`, `src/components/turnos/formulario-turno.tsx`, `src/components/animales/formulario-animal.tsx`
- Modify: `src/components/turnos/listado-turnos.tsx`, `src/components/vecinos/formulario-vecino.tsx`

- [ ] **Step 1: Crear `src/components/operativos/insumos-operativo.tsx`**

```tsx
"use client";

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { TablaDatos, type Columna } from "@/components/comunes/tabla-datos";
import { aCentesimos, formatearCantidad } from "@/lib/cantidades";
import { cn } from "@/lib/utils";
import type { InsumoNecesarioDto } from "@/services/recetas";

/** Insumos cuyo stock no cubre lo necesario. */
export function faltantesDe(insumos: InsumoNecesarioDto[] | undefined): InsumoNecesarioDto[] {
  return (insumos ?? []).filter((insumo) => aCentesimos(insumo.faltante) > 0);
}

const COLUMNAS: Columna<InsumoNecesarioDto>[] = [
  { titulo: "Insumo", celda: (i) => i.insumo },
  { titulo: "Necesario", celda: (i) => formatearCantidad(i.necesario, i.unidad) },
  { titulo: "Disponible", celda: (i) => formatearCantidad(i.disponible, i.unidad) },
  {
    titulo: "Faltante",
    celda: (i) =>
      aCentesimos(i.faltante) > 0 ? (
        <span className="font-semibold text-destructive">{formatearCantidad(i.faltante, i.unidad)}</span>
      ) : (
        "—"
      ),
  },
];

/** Insumos que necesitan los turnos activos del operativo según el consumo por procedimiento (revisión docente). */
export function InsumosOperativo({ insumos }: { insumos: InsumoNecesarioDto[] | undefined }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Insumos necesarios</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">Para los turnos pendientes y confirmados.</p>
      <TablaDatos
        columnas={COLUMNAS}
        filas={insumos}
        claveFila={(i) => i.insumo_id}
        cargando={!insumos}
        mensajeVacio="Sin insumos necesarios: no hay turnos activos o falta cargar el consumo por procedimiento"
      />
    </section>
  );
}

/**
 * Aviso de stock insuficiente con la lista de faltantes. `grave` (operativo en marcha) lo
 * muestra en rojo; si no, en ámbar. `children` agrega acciones (pausar, suspender).
 */
export function AvisoFaltantes({ titulo, detalle, faltantes, grave = false, children }: {
  titulo: string;
  detalle: string;
  faltantes: InsumoNecesarioDto[];
  grave?: boolean;
  children?: ReactNode;
}) {
  const lista = faltantes.map((i) => `${formatearCantidad(i.faltante, i.unidad)} de ${i.insumo}`).join(", ");
  return (
    <div
      role="alert"
      className={cn(
        "mb-6 flex flex-wrap items-start gap-3 rounded-lg border px-4 py-3 text-sm",
        grave ? "border-destructive/40 bg-destructive/10" : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <TriangleAlert
        className={cn("mt-0.5 size-5 shrink-0", grave ? "text-destructive" : "text-amber-600 dark:text-amber-400")}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{titulo}</p>
        <p>Faltan {lista}. {detalle}</p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
```

- [ ] **Step 2: Reemplazar `src/components/operativos/detalle-operativo.tsx`**

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR, { useSWRConfig } from "swr";
import { ArrowLeft, Ban, CheckCircle2, OctagonX, Pause, Pencil, Play } from "lucide-react";
import { toast } from "sonner";
import { BadgeOperativo } from "@/components/comunes/badges-dominio";
import { ConfirmarDialogo } from "@/components/comunes/confirmar-dialogo";
import { EncabezadoPagina } from "@/components/comunes/encabezado-pagina";
import { ListadoTurnos } from "@/components/turnos/listado-turnos";
import { Button, buttonVariants } from "@/components/ui/button";
import { llamarApi, obtenerJson } from "@/lib/cliente-api";
import { formatearFecha } from "@/lib/fechas";
import { mensajeDeError } from "@/lib/formularios";
import type { OperativoDetalleDto, ResultadoCambioEstado } from "@/services/operativos";
import type { InsumoNecesarioDto } from "@/services/recetas";
import { FormularioCancelarOperativo } from "./formulario-cancelar-operativo";
import { FormularioOperativo } from "./formulario-operativo";
import { esVigente, textoCupo } from "./gestion-operativos";
import { AvisoFaltantes, faltantesDe, InsumosOperativo } from "./insumos-operativo";
import { PersonalOperativo } from "./personal-operativo";

/** Acciones de cambio de estado del detalle (ver `cambiarEstadoOperativo`). */
type AccionEstado = "en_curso" | "pausado" | "realizado" | "suspendido";

/** Título, descripción y botón del diálogo de confirmación de cada acción. */
function textosAccion(accion: AccionEstado, reanudar: boolean): { titulo: string; descripcion: string; confirmar: string } {
  switch (accion) {
    case "en_curso":
      return reanudar
        ? {
            titulo: "Reanudar operativo",
            descripcion: "El operativo vuelve a estar en curso. Solo es posible si el stock alcanza para los turnos que quedan.",
            confirmar: "Reanudar",
          }
        : {
            titulo: "Iniciar operativo",
            descripcion: "El operativo pasará a estar en curso. Solo es posible el día programado y si el stock alcanza para sus turnos.",
            confirmar: "Iniciar",
          };
    case "pausado":
      return {
        titulo: "Pausar operativo",
        descripcion: "Mientras esté pausado no se registran procedimientos ni se dan turnos nuevos. Podrá reanudarlo cuando se reponga el stock.",
        confirmar: "Pausar",
      };
    case "realizado":
      return {
        titulo: "Finalizar operativo",
        descripcion: "El operativo pasará a realizado. Los turnos que sigan pendientes o confirmados se cancelarán con el motivo \"No se presentó\".",
        confirmar: "Finalizar",
      };
    case "suspendido":
      return {
        titulo: "Suspender operativo",
        descripcion: "El operativo termina antes de tiempo por falta de insumos. Los turnos que quedan se cancelan con ese motivo y se avisa por correo a cada vecino.",
        confirmar: "Suspender",
      };
  }
}

/** Mensaje de éxito de cada acción. */
function mensajeExito(accion: AccionEstado, reanudar: boolean, turnosCancelados: number): string {
  switch (accion) {
    case "en_curso":
      return reanudar ? "Operativo reanudado" : "Operativo iniciado";
    case "pausado":
      return "Operativo pausado";
    case "realizado":
      return `Operativo finalizado. Turnos sin presentarse: ${turnosCancelados}`;
    case "suspendido":
      return `Operativo suspendido. Turnos cancelados: ${turnosCancelados}`;
  }
}

/**
 * Detalle de un operativo (F4): datos, cupo, personal, insumos necesarios, cambios de estado
 * (iniciar, pausar, reanudar, finalizar, suspender), cancelación y turnos. Si el stock no
 * alcanza, muestra un aviso con lo que falta (revisión docente).
 */
export function DetalleOperativo({ id, puedeGestionar, puedeCancelar, puedeGestionarTurnos }: {
  id: number;
  puedeGestionar: boolean;
  puedeCancelar: boolean;
  puedeGestionarTurnos: boolean;
}) {
  const { data: operativo, error, mutate } = useSWR<OperativoDetalleDto>(`/api/operativos/${id}`, obtenerJson);
  const { data: insumos, mutate: mutarInsumos } = useSWR<InsumoNecesarioDto[]>(`/api/operativos/${id}/insumos`, obtenerJson);
  const { mutate: mutarCache } = useSWRConfig();
  const [editando, setEditando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [accion, setAccion] = useState<AccionEstado | null>(null);

  const volver = (
    <Link href="/operativos" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft /> Volver
    </Link>
  );

  /** Recarga el cupo y los insumos necesarios: cambian con cada turno nuevo, cancelado o atendido. */
  async function actualizarCupoEInsumos() {
    await Promise.all([mutate(), mutarInsumos()]);
  }

  /**
   * Recarga el operativo, sus insumos y todos los listados de turnos en caché. Finalizar,
   * suspender o cancelar el operativo cambia el estado de sus turnos en el servidor.
   */
  async function actualizarOperativoYTurnos() {
    await Promise.all([
      actualizarCupoEInsumos(),
      mutarCache((clave) => typeof clave === "string" && clave.startsWith("/api/turnos")),
    ]);
  }

  if (error) return <EncabezadoPagina titulo="Operativo no encontrado" descripcion={error.message} acciones={volver} />;
  if (!operativo) return <p className="text-sm text-muted-foreground">Cargando…</p>;

  const reanudar = operativo.estado === "pausado";
  const enMarcha = operativo.estado === "en_curso" || operativo.estado === "pausado";
  const faltantes = faltantesDe(insumos);
  const textos = accion ? textosAccion(accion, reanudar) : null;

  /** Ejecuta la acción confirmada en el diálogo. */
  async function cambiarEstado() {
    if (!accion) return;
    try {
      const { turnosCancelados } = await llamarApi<ResultadoCambioEstado>(`/api/operativos/${id}/estado`, {
        metodo: "POST",
        cuerpo: { estado: accion },
      });
      toast.success(mensajeExito(accion, reanudar, turnosCancelados));
      setAccion(null);
      await actualizarOperativoYTurnos();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo cambiar el estado del operativo"));
    }
  }

  const vigente = esVigente(operativo.estado);
  return (
    <>
      <EncabezadoPagina
        titulo={`Operativo del ${formatearFecha(operativo.fecha)}`}
        descripcion={`${operativo.hora_inicio} a ${operativo.hora_fin} · ${operativo.lugar} (${operativo.zona}) · Cupo: ${textoCupo(operativo)}`}
        acciones={
          <>
            {volver}
            {puedeGestionar && vigente && (
              <Button variant="outline" onClick={() => setEditando(true)}><Pencil /> Editar</Button>
            )}
            {puedeGestionar && operativo.estado === "programado" && (
              <Button onClick={() => setAccion("en_curso")}><Play /> Iniciar</Button>
            )}
            {puedeGestionar && operativo.estado === "pausado" && (
              <Button onClick={() => setAccion("en_curso")}><Play /> Reanudar</Button>
            )}
            {puedeGestionar && operativo.estado === "en_curso" && (
              <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
            )}
            {puedeGestionar && enMarcha && (
              <Button onClick={() => setAccion("realizado")}><CheckCircle2 /> Finalizar</Button>
            )}
            {puedeGestionar && enMarcha && (
              <Button variant="destructive" onClick={() => setAccion("suspendido")}><OctagonX /> Suspender</Button>
            )}
            {puedeCancelar && operativo.estado === "programado" && (
              <Button variant="destructive" onClick={() => setCancelando(true)}><Ban /> Cancelar</Button>
            )}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <BadgeOperativo estado={operativo.estado} />
        {operativo.motivo_cancelacion && (
          <span className="text-sm text-muted-foreground">Motivo de cancelación: {operativo.motivo_cancelacion}</span>
        )}
      </div>

      {/* Aviso de stock: antes de iniciar (informativo) o con el operativo en marcha (con acciones). */}
      {faltantes.length > 0 && operativo.estado === "programado" && (
        <AvisoFaltantes
          titulo="Falta stock para iniciar este operativo."
          detalle="Registre el ingreso de esos insumos antes de iniciarlo."
          faltantes={faltantes}
        />
      )}
      {faltantes.length > 0 && enMarcha && (
        <AvisoFaltantes
          grave
          titulo="No alcanzan los insumos para los turnos que quedan."
          detalle={reanudar ? "Reponga el stock para reanudarlo o suspéndalo." : "Pause el operativo hasta reponer el stock o suspéndalo."}
          faltantes={faltantes}
        >
          {puedeGestionar && operativo.estado === "en_curso" && (
            <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
          )}
          {puedeGestionar && (
            <Button variant="destructive" onClick={() => setAccion("suspendido")}><OctagonX /> Suspender</Button>
          )}
        </AvisoFaltantes>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <PersonalOperativo operativo={operativo} puedeGestionar={puedeGestionar && vigente} onCambio={mutate} />
          <InsumosOperativo insumos={insumos} />
        </div>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Turnos</h2>
          <ListadoTurnos
            operativoId={id}
            puedeGestionar={puedeGestionarTurnos}
            permitirAlta={operativo.estado === "programado" || operativo.estado === "en_curso"}
            altaEnCurso={operativo.estado === "en_curso"}
            onCambio={() => void actualizarCupoEInsumos()}
          />
        </section>
      </div>

      {editando && (
        <FormularioOperativo
          operativo={operativo}
          onCerrar={() => setEditando(false)}
          onGuardado={async () => {
            setEditando(false);
            await mutate();
          }}
        />
      )}
      {cancelando && (
        <FormularioCancelarOperativo
          operativo={operativo}
          onCerrar={() => setCancelando(false)}
          onCancelado={async () => {
            setCancelando(false);
            await actualizarOperativoYTurnos();
          }}
        />
      )}
      <ConfirmarDialogo
        abierto={accion !== null}
        titulo={textos?.titulo ?? ""}
        descripcion={textos?.descripcion ?? ""}
        textoConfirmar={textos?.confirmar ?? ""}
        onConfirmar={cambiarEstado}
        onCerrar={() => setAccion(null)}
      />
    </>
  );
}
```

- [ ] **Step 3: `src/components/turnos/listado-turnos.tsx`**

1. Reemplazar la firma:

```tsx
export function ListadoTurnos({ operativoId, puedeGestionar, permitirAlta = true, onCambio }: {
  operativoId?: number;
  puedeGestionar: boolean;
  /** Muestra "Nuevo turno" (en el detalle, solo si el operativo admite turnos). */
  permitirAlta?: boolean;
  onCambio?: () => void;
}) {
```

por:

```tsx
export function ListadoTurnos({ operativoId, puedeGestionar, permitirAlta = true, altaEnCurso = false, onCambio }: {
  operativoId?: number;
  puedeGestionar: boolean;
  /** Muestra "Nuevo turno" (en el detalle, solo si el operativo admite turnos). */
  permitirAlta?: boolean;
  /** El operativo del detalle está en curso: el turno nuevo se da para ahora y queda confirmado. */
  altaEnCurso?: boolean;
  onCambio?: () => void;
}) {
```

2. Reemplazar:

```tsx
        <FormularioTurno operativoId={operativoId} onCerrar={() => setNuevo(false)} onGuardado={alGuardar(() => setNuevo(false))} />
```

por:

```tsx
        <FormularioTurno
          operativoId={operativoId}
          enCurso={altaEnCurso}
          onCerrar={() => setNuevo(false)}
          onGuardado={alGuardar(() => setNuevo(false))}
        />
```

- [ ] **Step 4: `src/components/vecinos/formulario-vecino.tsx` devuelve el vecino guardado**

1. Reemplazar `onGuardado: () => void;` por:

```tsx
  /** Recibe el vecino guardado (lo usa el alta rápida del dueño desde el formulario de animal). */
  onGuardado: (vecino: VecinoDto) => void;
```

2. En `guardar`, reemplazar:

```ts
      await llamarApi(vecino ? `/api/vecinos/${vecino.id}` : "/api/vecinos", {
```

por:

```ts
      const guardado = await llamarApi<VecinoDto>(vecino ? `/api/vecinos/${vecino.id}` : "/api/vecinos", {
```

y `onGuardado();` por `onGuardado(guardado);`.

(Los demás usos de `FormularioVecino` pasan funciones sin parámetros: siguen siendo válidos.)

- [ ] **Step 5: Reemplazar `src/components/animales/formulario-animal.tsx`**

```tsx
"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSWRConfig } from "swr";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { CampoFormulario } from "@/components/comunes/campo-formulario";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { FormularioVecino } from "@/components/vecinos/formulario-vecino";
import { llamarApi } from "@/lib/cliente-api";
import { CONDICIONES_ANIMAL, SEXOS_ANIMAL } from "@/lib/constantes";
import { ETIQUETAS_CONDICION, ETIQUETAS_SEXO } from "@/lib/etiquetas";
import { mostrarErrorFormulario, numeroONulo } from "@/lib/formularios";
import { esquemaAnimal, type DatosAnimal } from "@/schemas/animales";
import type { AnimalDto } from "@/services/animales";
import type { VecinoDto } from "@/services/vecinos";

/** Valores del formulario: vacíos para alta, los del animal para edición. */
function valoresIniciales(animal: AnimalDto | null): DatosAnimal {
  return {
    nombre: animal?.nombre ?? "",
    raza: animal?.raza ?? "",
    sexo: animal?.sexo ?? "M",
    edad_estimada: animal?.edad_estimada ?? null,
    condicion: animal?.condicion ?? "con_tutor",
    vecino_id: animal?.vecino_id ?? null,
    numero_chip: animal?.numero_chip ?? "",
    castrado: animal?.castrado ?? false,
  };
}

/**
 * Diálogo de alta/edición de animal (F2). El tutor solo se pide si la condición es "con tutor"
 * y, si todavía no está registrado, se da de alta sin salir ("Nuevo dueño"). La castración y
 * el chip ya registrados no se pueden deshacer (revisión docente). `onGuardado` recibe el
 * animal guardado: lo usa el alta rápida del formulario de turnos.
 */
export function FormularioAnimal({ animal, onCerrar, onGuardado }: {
  animal: AnimalDto | null;
  onCerrar: () => void;
  onGuardado: (animal: AnimalDto) => void;
}) {
  const { register, control, handleSubmit, setError, setValue, formState } = useForm<DatosAnimal>({
    resolver: zodResolver(esquemaAnimal),
    defaultValues: valoresIniciales(animal),
  });
  const condicion = useWatch({ control, name: "condicion" });
  const { mutate } = useSWRConfig();
  const [nuevoTutor, setNuevoTutor] = useState(false);

  async function guardar(datos: DatosAnimal) {
    try {
      const guardado = await llamarApi<AnimalDto>(animal ? `/api/animales/${animal.id}` : "/api/animales", {
        metodo: animal ? "PUT" : "POST",
        cuerpo: datos,
      });
      toast.success(animal ? "Animal actualizado" : "Animal registrado");
      onGuardado(guardado);
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo guardar el animal");
    }
  }

  // En edición se ofrece también el tutor actual, aunque haya sido dado de baja.
  const urlTutores = `/api/vecinos/opciones${animal?.vecino_id ? `?incluirId=${animal.vecino_id}` : ""}`;

  /** Alta rápida del dueño: el vecino nuevo queda elegido como tutor. */
  async function tutorCreado(vecino: VecinoDto) {
    setNuevoTutor(false);
    await mutate(urlTutores);
    setValue("vecino_id", vecino.id, { shouldValidate: true });
  }

  // Lo ya registrado no se deshace: la castración no vuelve atrás y el chip no se cambia.
  const castracionRegistrada = animal?.castrado ?? false;
  const chipRegistrado = Boolean(animal?.numero_chip);
  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo={animal ? "Editar animal" : "Nuevo animal"}
      idFormulario="formulario-animal"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      <form id="formulario-animal" onSubmit={handleSubmit(guardar)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <CampoFormulario id="nombre" etiqueta="Nombre (opcional)" error={errores.nombre?.message}>
          <Input id="nombre" {...register("nombre")} />
        </CampoFormulario>
        <CampoFormulario id="raza" etiqueta="Raza (opcional)" error={errores.raza?.message}>
          <Input id="raza" {...register("raza")} />
        </CampoFormulario>
        <CampoFormulario id="sexo" etiqueta="Sexo" error={errores.sexo?.message}>
          <NativeSelect id="sexo" className="w-full" {...register("sexo")}>
            {SEXOS_ANIMAL.map((sexo) => (
              <NativeSelectOption key={sexo} value={sexo}>{ETIQUETAS_SEXO[sexo]}</NativeSelectOption>
            ))}
          </NativeSelect>
        </CampoFormulario>
        <CampoFormulario id="edad_estimada" etiqueta="Edad estimada en años (opcional)" error={errores.edad_estimada?.message}>
          <Input id="edad_estimada" type="number" min={0} {...register("edad_estimada", { setValueAs: numeroONulo })} />
        </CampoFormulario>
        <CampoFormulario id="condicion" etiqueta="Condición" error={errores.condicion?.message}>
          <NativeSelect id="condicion" className="w-full" {...register("condicion")}>
            {CONDICIONES_ANIMAL.map((valor) => (
              <NativeSelectOption key={valor} value={valor}>{ETIQUETAS_CONDICION[valor]}</NativeSelectOption>
            ))}
          </NativeSelect>
        </CampoFormulario>
        {condicion === "con_tutor" && (
          <CampoFormulario id="vecino_id" etiqueta="Tutor" error={errores.vecino_id?.message}>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Controller
                  control={control}
                  name="vecino_id"
                  render={({ field }) => (
                    <SelectOpciones
                      id="vecino_id"
                      url={urlTutores}
                      valor={field.value}
                      onCambiar={field.onChange}
                      invalido={!!errores.vecino_id}
                    />
                  )}
                />
              </div>
              <Button type="button" variant="outline" onClick={() => setNuevoTutor(true)}>
                <Plus /> Nuevo dueño
              </Button>
            </div>
          </CampoFormulario>
        )}
        <CampoFormulario
          id="numero_chip"
          etiqueta={chipRegistrado ? "Número de chip (registrado, no se modifica)" : "Número de chip (opcional, 15 dígitos)"}
          error={errores.numero_chip?.message}
        >
          <Input id="numero_chip" inputMode="numeric" readOnly={chipRegistrado} {...register("numero_chip")} />
        </CampoFormulario>
        <Controller
          control={control}
          name="castrado"
          render={({ field }) => (
            <div className="flex items-center gap-2 self-end pb-2">
              <Checkbox
                id="castrado"
                checked={field.value}
                disabled={castracionRegistrada}
                onCheckedChange={(marcado) => field.onChange(marcado === true)}
              />
              <Label htmlFor="castrado">{castracionRegistrada ? "Castrado (registrado, no se revierte)" : "Castrado"}</Label>
            </div>
          )}
        />
        {errores.castrado?.message && (
          <p className="text-sm text-destructive sm:col-span-2" role="alert">{errores.castrado.message}</p>
        )}
      </form>
      {/* Alta rápida anidada: fuera del <form> para que su envío no dispare el del animal. */}
      {nuevoTutor && <FormularioVecino vecino={null} onCerrar={() => setNuevoTutor(false)} onGuardado={tutorCreado} />}
    </FormularioDialogo>
  );
}
```

- [ ] **Step 6: Reemplazar `src/components/turnos/formulario-turno.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import useSWR, { useSWRConfig } from "swr";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormularioAnimal } from "@/components/animales/formulario-animal";
import { CampoFormulario } from "@/components/comunes/campo-formulario";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { llamarApi, obtenerJson } from "@/lib/cliente-api";
import { TIPOS_PROCEDIMIENTO, tiposPendientes } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import { horaLocalActual } from "@/lib/fechas";
import { mostrarErrorFormulario } from "@/lib/formularios";
import { esquemaSolicitarTurno, type DatosSolicitarTurno } from "@/schemas/turnos";
import type { AnimalDto } from "@/services/animales";

/** Animales que pueden pedir turno (la misma clave que usa el selector, para refrescarlo). */
const URL_ANIMALES = "/api/animales/opciones";

/**
 * Diálogo de solicitud de turno (F3). Desde el detalle de un operativo llega preseleccionado.
 * Con el operativo en curso (vecino que se acerca sin turno; revisión docente) el horario se
 * precarga con la hora actual y el turno queda confirmado. El animal, y su dueño, se pueden
 * dar de alta sin salir ("Nuevo animal"). Solo se ofrecen los procedimientos que le faltan.
 */
export function FormularioTurno({ operativoId, enCurso = false, onCerrar, onGuardado }: {
  operativoId?: number;
  /** El operativo preseleccionado está en curso. */
  enCurso?: boolean;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { register, control, handleSubmit, setError, setValue, getValues, formState } = useForm<DatosSolicitarTurno>({
    resolver: zodResolver(esquemaSolicitarTurno),
    defaultValues: {
      // null hasta que se elige (el esquema responde "Seleccione …").
      animal_id: null as unknown as number,
      operativo_id: operativoId ?? (null as unknown as number),
      horario: enCurso ? horaLocalActual() : "",
      tipo_solicitado: "castracion_y_chipeo",
    },
  });
  const { mutate } = useSWRConfig();
  const [nuevoAnimal, setNuevoAnimal] = useState(false);

  // El animal elegido define qué procedimientos se le pueden solicitar.
  const animalId = useWatch({ control, name: "animal_id" });
  const { data: animal } = useSWR<AnimalDto>(animalId ? `/api/animales/${animalId}` : null, obtenerJson);
  const tipos = animal ? tiposPendientes(animal) : [...TIPOS_PROCEDIMIENTO];

  // Si el procedimiento elegido ya no corresponde al animal, se pasa al primero disponible.
  useEffect(() => {
    if (!animal) return;
    const pendientes = tiposPendientes(animal);
    if (pendientes.length > 0 && !pendientes.includes(getValues("tipo_solicitado"))) {
      setValue("tipo_solicitado", pendientes[0]);
    }
  }, [animal, getValues, setValue]);

  async function guardar(datos: DatosSolicitarTurno) {
    try {
      await llamarApi("/api/turnos", { metodo: "POST", cuerpo: datos });
      toast.success(
        enCurso ? "Turno confirmado: el animal ya puede ser atendido" : "Turno solicitado: queda pendiente de confirmación",
      );
      onGuardado();
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo solicitar el turno");
    }
  }

  /** Alta rápida: el animal nuevo queda elegido en el formulario. */
  async function animalCreado(creado: AnimalDto) {
    setNuevoAnimal(false);
    await mutate(URL_ANIMALES);
    setValue("animal_id", creado.id, { shouldValidate: true });
  }

  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo="Nuevo turno"
      descripcion={
        enCurso
          ? "Operativo en curso: el turno queda confirmado para ahora. Si el animal o su dueño no están registrados, agréguelos con «Nuevo animal»."
          : "Solo se listan los animales sin tutor o con tutor activo y los operativos que admiten turnos."
      }
      idFormulario="formulario-turno"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      <form id="formulario-turno" onSubmit={handleSubmit(guardar)} className="grid gap-4" noValidate>
        <CampoFormulario id="animal_id" etiqueta="Animal" error={errores.animal_id?.message}>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Controller
                control={control}
                name="animal_id"
                render={({ field }) => (
                  <SelectOpciones
                    id="animal_id"
                    url={URL_ANIMALES}
                    valor={field.value}
                    onCambiar={field.onChange}
                    invalido={!!errores.animal_id}
                  />
                )}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => setNuevoAnimal(true)}>
              <Plus /> Nuevo animal
            </Button>
          </div>
        </CampoFormulario>
        <CampoFormulario id="operativo_id" etiqueta="Operativo" error={errores.operativo_id?.message}>
          <Controller
            control={control}
            name="operativo_id"
            render={({ field }) => (
              <SelectOpciones
                id="operativo_id"
                url="/api/operativos/opciones"
                valor={field.value}
                onCambiar={field.onChange}
                invalido={!!errores.operativo_id}
              />
            )}
          />
        </CampoFormulario>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoFormulario id="horario" etiqueta="Horario" error={errores.horario?.message}>
            <Input id="horario" type="time" {...register("horario")} />
          </CampoFormulario>
          <CampoFormulario id="tipo_solicitado" etiqueta="Procedimiento" error={errores.tipo_solicitado?.message}>
            <NativeSelect id="tipo_solicitado" className="w-full" {...register("tipo_solicitado")}>
              {tipos.map((tipo) => (
                <NativeSelectOption key={tipo} value={tipo}>{ETIQUETAS_TIPO_PROCEDIMIENTO[tipo]}</NativeSelectOption>
              ))}
            </NativeSelect>
          </CampoFormulario>
        </div>
        {animal && tipos.length === 0 && (
          <p className="text-sm text-destructive" role="alert">
            El animal ya está castrado y chipeado: no queda procedimiento por solicitar.
          </p>
        )}
      </form>
      {/* Alta rápida anidada: fuera del <form> para que su envío no dispare el del turno. */}
      {nuevoAnimal && <FormularioAnimal animal={null} onCerrar={() => setNuevoAnimal(false)} onGuardado={animalCreado} />}
    </FormularioDialogo>
  );
}
```

- [ ] **Step 7: Compilar y lint**

Run: `npx tsc --noEmit`
Expected: sin errores. (Los usos existentes de `FormularioAnimal` y `FormularioVecino` pasan `onGuardado` sin parámetros: son compatibles.)

Run: `npm run lint`
Expected: 0 errores (1 advertencia conocida en `cliente-api.ts`). Si `react-hooks` marca alguna dependencia de los `useEffect` nuevos, registrar la desviación y aplicar la corrección mínima que indique la regla.

---

### Task 12: Datos de demostración y pruebas de humo

**Files:**
- Modify: `db/seeders/demo.ts`, `tests/db/demo.test.ts`, `tests/humo/fase4.mjs`, `tests/humo/fase6.mjs`

- [ ] **Step 1: Test de la demo (falla)**

En `tests/db/demo.test.ts`:

1. Reemplazar la línea de import de `@/lib/db` por:

```ts
import {
  Animal, HistorialClinico, Insumo, MovimientoInsumo, Operativo, Procedimiento, sequelize, Turno, Usuario, Vecino,
} from "@/lib/db";
```

2. Reemplazar `import { rangoUltimosMeses } from "@/lib/fechas";` por `import { hoyLocal, rangoUltimosMeses } from "@/lib/fechas";`.
3. Debajo de `import { generarReportes } from "@/services/reportes";` agregar `import { insumosNecesariosOperativo } from "@/services/recetas";`.
4. Al final del `describe("seed de demostración", …)` agregar:

```ts
  it("con el consumo por procedimiento de la demo, al operativo de hoy le faltan gasas (revisión docente)", async () => {
    const operativoHoy = (await Operativo.findOne({ where: { fecha: hoyLocal() } }))!;
    const faltantes = (await insumosNecesariosOperativo(operativoHoy.id)).filter((insumo) => insumo.faltante !== "0.00");
    expect(faltantes).toEqual([
      expect.objectContaining({ insumo: "Gasas estériles", necesario: "4.00", disponible: "2.00", faltante: "2.00" }),
    ]);
  });
```

Run: `npx vitest run tests/db/demo.test.ts`
Expected: FAIL (la demo no tiene receta y tiene 15 paquetes de gasas).

- [ ] **Step 2: `db/seeders/demo.ts`**

1. Reemplazar el import de `@/lib/constantes` por:

```ts
import {
  incluyeCastracion, incluyeChipeo, MOTIVOS_CANCELACION, TIPOS_PROCEDIMIENTO, TIPOS_RECETA,
  type EstadoOperativo, type EstadoTurno, type NombreRol, type TipoProcedimiento, type TipoReceta,
} from "@/lib/constantes";
```

2. En el import de `@/lib/db`, reemplazar `ProcedimientoInsumo, ReporteAvistamiento,` por `ProcedimientoInsumo, RecetaInsumo, ReporteAvistamiento,`.
3. Reemplazar la línea de las gasas en `INSUMOS_DEMO` (y su comentario) por:

```ts
  // Sin consumo pasado y bajo el mínimo. Con 2 paquetes no alcanza para las 4 castraciones del
  // operativo de hoy: muestra el bloqueo de inicio hasta registrar un ingreso (revisión docente).
  { clave: "gasas", nombre: "Gasas estériles", unidad: "paquetes", inicial: 2, minimo: 20 },
```

4. Debajo de la función `usosDe` agregar:

```ts
/**
 * Consumo por procedimiento de la demo (receta). Coincide con lo que consumieron los
 * procedimientos pasados y suma un paquete de gasas por castración.
 */
const RECETA_DEMO: Record<TipoReceta, Array<[ClaveInsumo, number]>> = {
  castracion: [["ketamina", 2.5], ["xilacina", 1], ["sutura", 1], ["guantes", 1], ["gasas", 1]],
  chipeo: [["microchip", 1], ["guantes", 1]],
};
```

5. Dentro de la transacción, después del bucle del paso `// 11) Stock final de cada insumo …` (antes del cierre `});` de la transacción), agregar:

```ts
    // 12) Consumo por procedimiento: con él se calculan los insumos necesarios de cada operativo.
    for (const tipo of TIPOS_RECETA) {
      for (const [clave, cantidad] of RECETA_DEMO[tipo]) {
        await RecetaInsumo.create(
          { tipo, insumo_id: insumos.get(clave)!.id, cantidad: deCentesimos(aCentesimos(cantidad)) },
          opciones,
        );
      }
    }
```

Run: `npx vitest run tests/db/demo.test.ts`
Expected: PASS (los valores de la demo no cambian: las gasas siguen siendo el único insumo bajo el mínimo y la ketamina queda en 460,00).

- [ ] **Step 3: Humo de la Fase 4 (matrícula)**

En `tests/humo/fase4.mjs`, reemplazar `` matricula: `H${sufijo}`, `` por:

```js
matricula: `MP-${sufijo.slice(-4)}`,
```

- [ ] **Step 4: Humo de la Fase 6 (gasas antes de iniciar)**

En `tests/humo/fase6.mjs`:

1. En el comentario inicial, reemplazar `"Prueba de humo de la Fase 6: OK (28 verificaciones)"` por `"Prueba de humo de la Fase 6: OK (30 verificaciones)"`, y en la descripción, reemplazar `el circuito completo del\n * día (iniciar el operativo,` por `el circuito completo del\n * día (bloqueo de inicio por falta de gasas, reposición, iniciar el operativo,` — es decir, agregar "bloqueo de inicio por falta de gasas, reposición, " antes de "iniciar el operativo".
2. Reemplazar:

```js
// 5) Circuito del día: iniciar, atender un turno y finalizar
r = await llamar("admin", "POST", `/api/operativos/${operativoHoy}/estado`, { estado: "en_curso" });
verificar("inicio del operativo de hoy", r.estado === 200, r);
```

por:

```js
// 5) Circuito del día: sin gasas suficientes no se inicia; se reponen, se inicia, se atiende un turno y se finaliza
r = await llamar("admin", "POST", `/api/operativos/${operativoHoy}/estado`, { estado: "en_curso" });
verificar(
  "sin gasas suficientes el operativo no se inicia (409)",
  r.estado === 409 && String(r.datos?.error?.mensaje).includes("Gasas estériles"),
  r,
);
r = await llamar("oper", "GET", "/api/insumos?busqueda=Gasas");
const gasas = r.datos.filas[0];
r = await llamar("oper", "POST", `/api/insumos/${gasas.id}/movimientos`, {
  tipo: "ingreso", cantidad: 10, motivo: "Reposición (prueba de humo)",
});
verificar("ingreso de 10 paquetes de gasas", r.estado === 201 && r.datos.stock_actual === "12.00", r);
r = await llamar("admin", "POST", `/api/operativos/${operativoHoy}/estado`, { estado: "en_curso" });
verificar("inicio del operativo de hoy", r.estado === 200, r);
```

---

### Task 13: README, refactorización y verificación final

**Files:**
- Modify: `README.md`, `docs/superpowers/desviaciones/mejoras-docente.md`

- [ ] **Step 1: README**

En la tabla "Funcionalidades" de `README.md`, reemplazar las filas F2 a F6 por:

```markdown
| F2 | Animales (con tutor, callejeros y asilvestrados; la castración y el chip registrados no se revierten) | Administrador, operador; consulta: veterinario |
| F3 | Turnos (cupo, turno único por animal, confirmación, reprogramación, cancelación; atención sin turno previo en un operativo en curso, con alta rápida de animal y dueño) | Administrador, operador |
| F4 | Operativos (estados, personal asignado, cancelación con 48 h o fuerza mayor; inicio solo con insumos suficientes, pausa y suspensión por falta de insumos) | Administrador, operador; cancelación: administrador |
| F5 | Personal veterinario (matrícula MP- y 4 números) | Administrador |
| F6 | Insumos (stock, mínimos, ingresos y egresos; consumo por procedimiento) | Administrador, operador; consumo por procedimiento: administrador |
```

En "Actualizar una instalación existente", al final del párrafo que explica las migraciones, agregar:

```markdown
La migración `0002` (mejoras posteriores a la revisión docente) agrega el consumo por
procedimiento, el estado "Pausado" de los operativos y el formato de matrícula `MP-####`; las
matrículas existentes se convierten automáticamente (por ejemplo, `MV-1201` pasa a `MP-1201`).
```

En "Datos de demostración", al final del primer párrafo agregar:

```markdown
Las gasas arrancan con 2 paquetes: el operativo de hoy **no se puede iniciar** hasta registrar
un ingreso (Insumos → Gasas estériles → Registrar movimiento), lo que muestra el control de
insumos por procedimiento.
```

En "Verificación", reemplazar `(161 tests:` por `(190 tests:` y en "Problemas frecuentes" agregar la fila:

```markdown
| El operativo de hoy no se puede iniciar ("No hay insumos suficientes") | Es el comportamiento esperado: registre el ingreso de los insumos que faltan (se listan en el detalle del operativo) y vuelva a iniciarlo. |
```

- [ ] **Step 2: Pasada de refactorización (`CLAUDE.md`)**

Revisar los archivos tocados en este plan buscando duplicación y código sin uso:
- Que no quede ninguna referencia a `programadosVigentes` (`grep -rn programadosVigentes src` → sin resultados).
- Que `exigirStockSuficiente`, `consumoDeOperativo` y `consumoDeProcedimiento` se usen solo desde `src/services/recetas.ts` (no reimplementar el cálculo en otro archivo).
- Que todos los textos de estado de operativo salgan de `ETIQUETAS_ESTADO_OPERATIVO`.
- Que cada bloque nuevo tenga su comentario en español.

Registrar en el archivo de desviaciones lo revisado y cualquier cambio hecho.

- [ ] **Step 3: Verificación completa**

Con Docker levantado (L5) y **fuera** de la franja 23:57–00:03 (L11):

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

Expected: `tsc` sin errores; lint con 0 errores (1 advertencia conocida); `Tests  190 passed (190)` (161 + 29 nuevos: 6 de dominio, 5 de recetas, 6 de operativos, 3 de turnos, 2 de procedimientos, 3 de animales, 1 de personal, 2 de esquema y 1 de la demo); build OK.

Si el total no es 190, informar el número exacto y qué archivo difiere (no ajustar tests para llegar al número).

- [ ] **Step 4: Pruebas de humo (L9)**

```bash
npm run db:reset:test
```

Levantar el servidor de producción contra la base de test con el correo desactivado (PowerShell):

```powershell
$env:DATABASE_URL = "postgres://sigcan:sigcan@localhost:5433/sigcan_test"; $env:SMTP_HOST = ""; npx next start -p 3107
```

En otra terminal: `node tests/humo/fase5.mjs http://localhost:3107` → `OK (28 verificaciones)`; `node tests/humo/fase4.mjs http://localhost:3107` → `Prueba de humo de la Fase 4: OK`; `node tests/humo/fase3.mjs http://localhost:3107` → `Prueba de humo de la Fase 3: OK`.

Detener el servidor, ejecutar `npm run db:demo:test`, volver a levantarlo y correr `node tests/humo/fase6.mjs http://localhost:3107` → `Prueba de humo de la Fase 6: OK (30 verificaciones)`. Detener el servidor y comprobar que nada quede escuchando en el puerto 3107.

- [ ] **Step 5: Base de desarrollo con la demo nueva**

Run: `npm run db:demo`
Expected: `Base reiniciada con datos de demostración (2 migraciones aplicadas)`.

- [ ] **Step 6: Recorrido manual (para el revisor o el usuario)**

Con `npm run dev` y la demo cargada:
1. Personal → Nuevo integrante: el campo matrícula muestra "MP-" fijo y no acepta letras ni más de 4 números.
2. Insumos → "Consumo por procedimiento": como administrador se puede editar; como operador solo se ve.
3. Operativos → operativo de hoy: tabla "Insumos necesarios" con Gasas en rojo y aviso ámbar. "Iniciar" muestra "No hay insumos suficientes para iniciar el operativo: faltan 2,00 paquetes de Gasas estériles".
4. Registrar un ingreso de 10 gasas → el aviso desaparece → Iniciar funciona.
5. "Nuevo turno" con el operativo en curso: horario precargado con la hora actual; "+ Nuevo animal" → "+ Nuevo dueño" crea el vecino y el animal sin salir; el turno queda **confirmado**.
6. Pausar → el operativo queda "Pausado", la veterinaria no ve turnos para atender; Reanudar → vuelve a "En curso".
7. Suspender → turnos activos cancelados con "Suspendido por falta de insumos".
8. Animales → editar un animal castrado: la casilla "Castrado" está bloqueada; uno con chip: el chip es de solo lectura.
9. Nuevo turno para un animal castrado sin chip: el procedimiento solo ofrece "Chipeo".

- [ ] **Step 7: Checklist de cierre (obligatorio)**

Completar la tabla "Verificación final" del archivo de desviaciones con el resultado de cada comando (o `NO EJECUTADO: <motivo>`, L8), la lista de archivos comparados contra el plan (L3/L7) y las desviaciones registradas. La tarea no termina hasta que cada fila tenga su evidencia.
