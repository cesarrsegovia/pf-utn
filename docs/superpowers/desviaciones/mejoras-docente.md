# Desviaciones — Mejoras posteriores a la revisión docente

Plan: `docs/superpowers/plans/2026-11-25-mejoras-revision-docente.md`

Línea de base (Task 1, 25/11/2026 10:22): Docker `sigcan-db` healthy; `npm test` → 161 passed (24 archivos).

## Desviaciones

- `db/migrations/0002-mejoras-revision-docente.ts` (supervisor, tras la revisión del bloque A): se amplió el comentario de `SQL_BAJAR` para aclarar que la normalización de matrículas no se revierte. Solo comentario; sin cambio de comportamiento.
- `src/components/reportes/reportes-estadisticos.tsx` (supervisor, tras la revisión del bloque C): el texto de "Sin cerrar" menciona también los operativos pausados, que la consulta de `reportes.ts` ya cuenta (omisión del plan).
- `src/components/procedimientos/formulario-procedimiento.tsx` (supervisor, tras la revisión del bloque D): `useSWR` de la receta con `revalidateOnFocus: false`, para que una revalidación no pise los insumos que el veterinario ya editó; se reenvolvió el comentario de cabecera.
- `src/components/vecinos/formulario-vecino.tsx` (supervisor, tras la revisión del bloque E): ids de los campos con prefijo `vecino-`, porque con el alta rápida el formulario se abre sobre el de animal y el id `nombre` se repetía.
- `src/components/operativos/detalle-operativo.tsx` (supervisor, tras la revisión del bloque E): al cambiar el estado también se revalida `/api/operativos/opciones` (selector de operativos del formulario de turno).
- Tasks 12 y 13 (implementador): sin desviaciones de código; los bloques del plan se aplicaron tal cual (`db/seeders/demo.ts`, `tests/db/demo.test.ts`, `tests/humo/fase4.mjs`, `tests/humo/fase6.mjs`, `README.md`: 5 archivos comparados contra el plan). Nota de proceso: el test de la demo se agregó junto con el seeder, por lo que no se observó el FAIL previo del Step 1 (solo el PASS posterior, 7 tests).
- Pasada de refactorización (Task 13 Step 2): `grep -rn programadosVigentes src` sin resultados. `exigirStockSuficiente`, `consumoDeOperativo` y `consumoDeProcedimiento` se definen solo en `src/services/recetas.ts`; `operativos.ts`, `procedimientos.ts` y `turnos.ts` los importan y llaman, sin reimplementar el cálculo. Los textos de estado de operativo salen de `ETIQUETAS_ESTADO_OPERATIVO` (sin literales "En curso"/"Pausado" fuera de `etiquetas.ts`). Sin cambios de código.
- Pruebas de humo: la primera tentativa de `next start` falló por ejecutarse desde otro directorio (sin `.next`); se relanzó desde la raíz. Los humos corrieron sobre un servidor sano y se detuvo al terminar (nada escuchando en 3107).

## Verificación final

| Verificación | Resultado |
|---|---|
| `npx tsc --noEmit` | Sin errores (exit 0) |
| `npm run lint` | 0 errores, 1 advertencia conocida (`src/lib/cliente-api.ts` 29:5) |
| `npm test` | Test Files 26 passed (26); Tests 190 passed (190) |
| `npm run build` | OK (exit 0) |
| Humo fase 5 / 4 / 3 | Fase 5: OK (28 verificaciones); Fase 4: OK; Fase 3: OK (tras `db:reset:test`, servidor en 3107, SMTP desactivado) |
| Humo fase 6 | OK (30 verificaciones) (tras `db:demo:test`); servidor detenido, 0 procesos escuchando en 3107 |
| Archivos comparados contra el plan | Tasks 12-13: 5 archivos, sin desviaciones. `npm run db:demo` → "Base reiniciada con datos de demostración (2 migraciones aplicadas)". Step 6 (recorrido manual): NO EJECUTADO, a cargo del revisor |
