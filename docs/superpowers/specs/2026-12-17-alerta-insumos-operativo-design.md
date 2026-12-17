# Alerta de insumos por agotarse durante el operativo — Diseño

**Fecha:** 2026-12-17
**Base:** rama `mejoras-tribunal` con el parche `correcciones-qa.patch` (correcciones del QA) ya aplicado.

## Objetivo

Mientras un operativo está en marcha, avisar con anticipación que un insumo se está agotando,
en cuenta regresiva (5, 4, 3, 2, 1, 0), para que el equipo reponga stock o decida pausar o
suspender antes de quedarse sin insumos a mitad de un procedimiento.

## Decisiones tomadas

1. **La cuenta se mide en procedimientos, no en unidades.** Para cada insumo de las recetas:
   `alcanzan = piso(stock disponible ÷ cantidad por procedimiento)`.
   - "Cantidad por procedimiento" es la mayor que pide una receta simple (castración o chipeo)
     para ese insumo. No se usa la del combinado (sumaría ambas y adelantaría el aviso a la mitad).
   - Un insumo que no figura en ninguna receta no tiene cuenta (`null`).
2. **Umbral:** se avisa cuando `alcanzan ≤ 5`. Queda en la constante `UMBRAL_AVISO_PROCEDIMIENTOS`.
3. **Stock físico:** la cuenta usa el stock disponible, sin restar los turnos pendientes. La falta
   de stock para los turnos que quedan ya la cubre el aviso rojo de faltantes existente.
4. **Quién lo ve:**
   - **Veterinario:** al registrar un procedimiento, un aviso amarillo (toast) por cada insumo
     usado que quedó en 5 o menos.
   - **Administrador y operador:** en el detalle del operativo en curso o pausado, un cartel
     con la cuenta de cada insumo en 5 o menos.

## Textos

Generados por una única función pura (`textoAvisoStock`), compartida por servidor y cliente:

- `alcanzan > 1`: «Quedan 3,00 pares de Guantes de látex: alcanzan para 3 procedimientos más.»
- `alcanzan = 1`: «Quedan 1,00 pares de Guantes de látex: alcanzan para 1 procedimiento más.»
- `alcanzan = 0`: «Guantes de látex: el stock (0,50 pares) no alcanza para otro procedimiento.»

## Componentes

### Dominio puro (`src/lib/recetas.ts`)
- `UMBRAL_AVISO_PROCEDIMIENTOS = 5`.
- `cantidadPorProcedimiento(recetas, insumoId)`: mayor cantidad (centésimos) entre las recetas
  simples; 0 si el insumo no figura.
- `procedimientosRestantes(disponible, porProcedimiento)`: `piso(disponible / porProcedimiento)`
  en centésimos; `null` si `porProcedimiento` es 0.
- `textoAvisoStock(aviso)`: el texto de la sección anterior.
- Tipo `AvisoStockDto { insumo_id, insumo, unidad, disponible, procedimientos_restantes }`.

### Servidor (`src/services/recetas.ts`)
- `avisosDeStock(insumoIds, transaction)`: lee esos insumos y las recetas y devuelve los que
  tienen `procedimientos_restantes ≤ UMBRAL` (ordenados por nombre).
- `insumosNecesariosOperativo` devuelve `InsumoOperativoDto` = `InsumoNecesarioDto` +
  `procedimientos_restantes: number | null`.

### Registro de procedimientos (`src/services/procedimientos.ts`)
- `ProcedimientoDto.avisos_stock: AvisoStockDto[]`, calculado dentro de la transacción después
  del descuento, solo para los insumos usados en ese procedimiento.

### Interfaz
- **Formulario de procedimiento:** tras el éxito, un `toast.warning` por aviso (10 s).
- **Detalle del operativo (en curso o pausado):**
  - El listado de insumos se revalida cada 30 s mientras el operativo está en curso.
  - Un único cartel reúne faltantes, bajo el mínimo (al reanudar) y por agotarse.
  - **Rojo, con Pausar y Suspender:** si hay faltantes, si al reanudar algo queda bajo el
    mínimo o si algún insumo llega a 0.
  - **Amarillo, sin botones:** si solo hay insumos en 5 o menos.

## Reglas que no cambian

- Suspender sigue exigiendo que el stock no alcance para los turnos que quedan (o el mínimo al
  reanudar). Si un insumo llega a 0 sin turnos pendientes que lo necesiten, corresponde finalizar:
  el servidor lo rechaza con el mensaje actual.
- No se envían correos ni se agregan avisos al dashboard (fuera de alcance).

## Pruebas

- **Unitarias (lib):**
  - `cantidadPorProcedimiento`: máximo entre recetas; 0 si el insumo no figura.
  - `procedimientosRestantes`: piso con decimales; `null` sin receta.
  - `textoAvisoStock`: plural, singular y 0.
- **Servicio de procedimientos:** devuelve los avisos cuando quedan 5 o menos y ninguno con
  stock holgado.
- **Servicio de recetas:** `insumosNecesariosOperativo` incluye `procedimientos_restantes`.
- **Verificación manual (UI):**
  - Al registrar aparece el toast.
  - El cartel del detalle pasa de amarillo a rojo al llegar a 0.
