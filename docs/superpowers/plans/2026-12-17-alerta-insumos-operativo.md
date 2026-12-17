# Alerta de insumos por agotarse — Plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o
> superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** avisar en cuenta regresiva (5…0 procedimientos) cuando un insumo de las recetas se agota
durante un operativo: toast al veterinario al registrar y cartel en el detalle del operativo.

**Arquitectura:** el cálculo vive en funciones puras de `src/lib/recetas.ts` (compartidas por servidor y
cliente). El servidor las usa en dos lugares: `avisosDeStock`, que alimenta la respuesta de
`registrarProcedimiento`, y `insumosNecesariosOperativo`, que alimenta el endpoint del detalle. La
interfaz solo muestra lo que devuelve la API.

**Stack:** Next.js 16, Sequelize + PostgreSQL, Vitest, SWR, sonner (toasts).

**Spec:** `docs/superpowers/specs/2026-12-17-alerta-insumos-operativo-design.md`

---

## Reglas de ejecución

- **Directorio de trabajo:** copia de la rama `mejoras-tribunal` con `correcciones-qa.patch` ya aplicado:
  `C:/Users/Cesar/AppData/Local/Temp/claude/5840a4e79c3d2a94/2805c91f-9fa7-435c-80d3-9ae43ddf87f4/scratchpad/sigcan-tribunal`
  (en adelante `$APP`). Todas las rutas del plan son relativas a `$APP`.
- **Git:** nada de commits ni otros comandos que modifiquen el repositorio (CLAUDE.md del proyecto). Al
  final se entrega un parche y el usuario lo aplica y commitea.
- **Comentarios:** cada bloque nuevo lleva comentarios profesionales, claros y concisos (CLAUDE.md).
- **Base de datos:** los tests usan la base `sigcan_test` del Postgres embebido de `$APP` (puerto 5434).
  No tocar el puerto 5433 ni el proyecto del usuario.
- **Comando de tests:** `npx vitest run <archivo>` desde `$APP`.

## Mapa de archivos

| Archivo | Cambio |
|---|---|
| `src/lib/recetas.ts` | Umbral, `AvisoStockDto`, `cantidadPorProcedimiento`, `procedimientosRestantes`, `textoAvisoStock` |
| `tests/lib/avisos-stock.test.ts` | **Nuevo:** tests de las funciones puras |
| `src/services/recetas.ts` | `InsumoOperativoDto`, `avisosDeStock`; `insumosNecesariosOperativo` agrega `procedimientos_restantes` |
| `tests/services/recetas.test.ts` | Ajuste del `toEqual` existente y test de `avisosDeStock` |
| `src/services/procedimientos.ts` | `ProcedimientoDto.avisos_stock` |
| `tests/services/procedimientos.test.ts` | Tests de avisos al registrar |
| `src/components/procedimientos/formulario-procedimiento.tsx` | Toast de advertencia por cada aviso |
| `src/components/operativos/insumos-operativo.tsx` | `porAgotarseDe` y prop `porAgotarse` del aviso |
| `src/components/operativos/detalle-operativo.tsx` | Revalidación cada 30 s y cartel amarillo/rojo unificado |
| `README.md` | Mención en F4 y F7 |

---

### Tarea 1: funciones puras del aviso

**Archivos:**
- Modificar: `src/lib/recetas.ts`
- Crear: `tests/lib/avisos-stock.test.ts`

- [ ] **Paso 1: escribir el test que falla**

Crear `tests/lib/avisos-stock.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  cantidadPorProcedimiento, procedimientosRestantes, textoAvisoStock, UMBRAL_AVISO_PROCEDIMIENTOS, type RecetasDto,
} from "@/lib/recetas";

/** Recetas de ejemplo: los guantes se usan en ambos procedimientos, con distinta cantidad. */
const RECETAS: RecetasDto = {
  castracion: [
    { insumo_id: 1, insumo: "Ketamina", unidad: "ml", cantidad: "2.50" },
    { insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "1.00" },
  ],
  chipeo: [{ insumo_id: 2, insumo: "Guantes", unidad: "pares", cantidad: "2.00" }],
};

describe("aviso de insumos por agotarse", () => {
  it("el umbral es de 5 procedimientos", () => {
    expect(UMBRAL_AVISO_PROCEDIMIENTOS).toBe(5);
  });

  it("toma la mayor cantidad que pide una receta simple (centésimos); 0 si el insumo no figura", () => {
    expect(cantidadPorProcedimiento(RECETAS, 1)).toBe(250);
    expect(cantidadPorProcedimiento(RECETAS, 2)).toBe(200);
    expect(cantidadPorProcedimiento(RECETAS, 99)).toBe(0);
  });

  it("calcula cuántos procedimientos alcanzan, redondeando hacia abajo", () => {
    expect(procedimientosRestantes(750, 250)).toBe(3);
    expect(procedimientosRestantes(749, 250)).toBe(2);
    expect(procedimientosRestantes(0, 100)).toBe(0);
    expect(procedimientosRestantes(-100, 100)).toBe(0);
    // Sin receta no hay cuenta.
    expect(procedimientosRestantes(500, 0)).toBeNull();
  });

  it("redacta el aviso en plural, en singular y cuando ya no alcanza", () => {
    expect(textoAvisoStock({ insumo: "Ketamina", unidad: "ml", disponible: "7.50", procedimientos_restantes: 3 })).toBe(
      "Quedan 7,50 ml de Ketamina: alcanzan para 3 procedimientos más.",
    );
    expect(textoAvisoStock({ insumo: "Guantes", unidad: "pares", disponible: "1.00", procedimientos_restantes: 1 })).toBe(
      "Quedan 1,00 pares de Guantes: alcanzan para 1 procedimiento más.",
    );
    expect(textoAvisoStock({ insumo: "Guantes", unidad: "pares", disponible: "0.50", procedimientos_restantes: 0 })).toBe(
      "Guantes: el stock (0,50 pares) no alcanza para otro procedimiento.",
    );
  });
});
```

- [ ] **Paso 2: verificar que falla**

Run: `npx vitest run tests/lib/avisos-stock.test.ts`
Expected: FAIL. `cantidadPorProcedimiento` (y el resto) no están exportados por `@/lib/recetas`.

- [ ] **Paso 3: implementar**

En `src/lib/recetas.ts`:

1. Reemplazar la primera línea de imports por la siguiente:

```ts
import { aCentesimos, deCentesimos, formatearCantidad } from "./cantidades";
```

2. Agregar al final del archivo:

```ts
/** Se avisa que un insumo se agota cuando alcanza para esta cantidad de procedimientos o menos. */
export const UMBRAL_AVISO_PROCEDIMIENTOS = 5;

/** Insumo por agotarse: stock disponible y cuántos procedimientos alcanzan con él. */
export interface AvisoStockDto {
  insumo_id: number;
  insumo: string;
  unidad: string;
  /** Stock disponible con 2 decimales, como texto (ej.: "7.50"). */
  disponible: string;
  procedimientos_restantes: number;
}

/**
 * Cantidad de un insumo que consume un procedimiento, en centésimos: la mayor entre las recetas
 * simples (castración y chipeo). No se usa la del combinado, que sumaría ambas y adelantaría el
 * aviso a la mitad. Devuelve 0 si el insumo no figura en ninguna receta.
 */
export function cantidadPorProcedimiento(recetas: RecetasDto, insumoId: number): number {
  const cantidades = [...recetas.castracion, ...recetas.chipeo]
    .filter((item) => item.insumo_id === insumoId)
    .map((item) => aCentesimos(item.cantidad));
  return Math.max(0, ...cantidades);
}

/**
 * Procedimientos que alcanzan con el stock disponible (ambos valores en centésimos), redondeando
 * hacia abajo. `null` si el insumo no se consume en ningún procedimiento.
 */
export function procedimientosRestantes(disponible: number, porProcedimiento: number): number | null {
  if (porProcedimiento <= 0) return null;
  return Math.floor(Math.max(disponible, 0) / porProcedimiento);
}

/** Texto del aviso, compartido por el toast del veterinario y el cartel del detalle del operativo. */
export function textoAvisoStock(aviso: Omit<AvisoStockDto, "insumo_id">): string {
  const stock = formatearCantidad(aviso.disponible, aviso.unidad);
  if (aviso.procedimientos_restantes === 0) {
    return `${aviso.insumo}: el stock (${stock}) no alcanza para otro procedimiento.`;
  }
  const procedimientos = aviso.procedimientos_restantes === 1
    ? "1 procedimiento"
    : `${aviso.procedimientos_restantes} procedimientos`;
  return `Quedan ${stock} de ${aviso.insumo}: alcanzan para ${procedimientos} más.`;
}
```

- [ ] **Paso 4: verificar que pasa**

Run: `npx vitest run tests/lib/avisos-stock.test.ts`
Expected: PASS (4 tests).

---

### Tarea 2: servicio de recetas (`avisosDeStock` y cuenta en el detalle)

**Archivos:**
- Modificar: `src/services/recetas.ts`
- Modificar: `tests/services/recetas.test.ts`

- [ ] **Paso 1: escribir y ajustar los tests**

En `tests/services/recetas.test.ts`:

1. Agregar `avisosDeStock` al import de `@/services/recetas`. Queda así:

```ts
import {
  avisosDeStock, compararConStock, consumoDeOperativo, exigirStockSuficiente, insumosNecesariosOperativo,
  obtenerRecetas, reemplazarReceta,
} from "@/services/recetas";
```

2. En el test "suma la receta de cada turno activo y la compara con el stock", reemplazar el
`expect(await insumosNecesariosOperativo(operativo.id)).toEqual([...])` por:

```ts
    // procedimientos_restantes: gasas 3 ÷ 1 = 3; guantes 10 ÷ 1 = 10.
    expect(await insumosNecesariosOperativo(operativo.id)).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", necesario: "4.00", disponible: "3.00", faltante: "1.00", stock_minimo: "1.00", bajo_minimo: false, procedimientos_restantes: 3 },
      { insumo_id: guantes.id, insumo: "Guantes", unidad: "pares", necesario: "5.00", disponible: "10.00", faltante: "0.00", stock_minimo: "1.00", bajo_minimo: false, procedimientos_restantes: 10 },
    ]);
```

3. Agregar al final del archivo:

```ts
describe("avisos de insumos por agotarse", () => {
  it("avisa los insumos de receta que alcanzan para 5 procedimientos o menos", async () => {
    // Gasas: 3 paquetes; Guantes: 10 pares. Ambos usan 1 por castración.
    const { gasas, guantes } = await insumos();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: gasas.id, cantidad: 1 }, { insumo_id: guantes.id, cantidad: 1 }],
    });
    expect(await avisosDeStock([gasas.id, guantes.id])).toEqual([
      { insumo_id: gasas.id, insumo: "Gasas", unidad: "paquetes", disponible: "3.00", procedimientos_restantes: 3 },
    ]);
    // Un insumo que ya no está en ninguna receta no tiene cuenta regresiva.
    await reemplazarReceta("castracion", { items: [{ insumo_id: guantes.id, cantidad: 1 }] });
    expect(await avisosDeStock([gasas.id])).toEqual([]);
    expect(await avisosDeStock([])).toEqual([]);
  });
});
```

- [ ] **Paso 2: verificar que falla**

Run: `npx vitest run tests/services/recetas.test.ts`
Expected: FAIL. `avisosDeStock` no existe y al `toEqual` le falta `procedimientos_restantes`.

- [ ] **Paso 3: implementar**

En `src/services/recetas.ts`:

1. Reemplazar el import de `@/lib/recetas` por:

```ts
import {
  cantidadPorProcedimiento, consumoDe, esInsumoMicrochip, procedimientosRestantes, sumarConsumos,
  UMBRAL_AVISO_PROCEDIMIENTOS, type AvisoStockDto, type RecetasDto,
} from "@/lib/recetas";
```

2. Debajo de la interfaz `InsumoNecesarioDto`, agregar:

```ts
/** Insumo del detalle de un operativo: lo necesario frente al stock y la cuenta regresiva. */
export interface InsumoOperativoDto extends InsumoNecesarioDto {
  /** Procedimientos que alcanzan con el stock disponible; `null` si no está en ninguna receta. */
  procedimientos_restantes: number | null;
}
```

3. Reemplazar la función `insumosNecesariosOperativo` completa por:

```ts
/**
 * Insumos necesarios de un operativo comparados con el stock (404 si no existe). Usa el mismo
 * consumo que los cambios de estado, para que el aviso del detalle coincida con lo que bloquea,
 * y agrega cuántos procedimientos alcanzan con cada insumo (cuenta regresiva del detalle).
 */
export async function insumosNecesariosOperativo(operativoId: number): Promise<InsumoOperativoDto[]> {
  await buscarPorId(Operativo, operativoId, "El operativo no existe");
  const recetas = await obtenerRecetas();
  const insumos = await compararConStock(await consumoParaEstadoOperativo(operativoId));
  return insumos.map((item) => ({
    ...item,
    procedimientos_restantes: procedimientosRestantes(
      aCentesimos(item.disponible),
      cantidadPorProcedimiento(recetas, item.insumo_id),
    ),
  }));
}

/**
 * Insumos (de los indicados) que alcanzan para `UMBRAL_AVISO_PROCEDIMIENTOS` procedimientos o
 * menos, por nombre. Se llama dentro de la transacción del registro para leer el stock ya
 * descontado. Los insumos que no están en ninguna receta no tienen cuenta y no se avisan.
 */
export async function avisosDeStock(insumoIds: number[], transaction?: Transaction): Promise<AvisoStockDto[]> {
  if (insumoIds.length === 0) return [];
  const recetas = await obtenerRecetas(transaction);
  const insumos = await Insumo.findAll({ where: { id: insumoIds }, order: [["nombre", "ASC"]], transaction });
  const avisos: AvisoStockDto[] = [];
  for (const insumo of insumos) {
    const disponible = aCentesimos(insumo.stock_actual);
    const restantes = procedimientosRestantes(disponible, cantidadPorProcedimiento(recetas, insumo.id));
    if (restantes !== null && restantes <= UMBRAL_AVISO_PROCEDIMIENTOS) {
      avisos.push({
        insumo_id: insumo.id,
        insumo: insumo.nombre,
        unidad: insumo.unidad,
        disponible: deCentesimos(disponible),
        procedimientos_restantes: restantes,
      });
    }
  }
  return avisos;
}
```

- [ ] **Paso 4: verificar que pasa**

Run: `npx vitest run tests/services/recetas.test.ts`
Expected: PASS.

---

### Tarea 3: avisos en la respuesta del registro de procedimientos

**Archivos:**
- Modificar: `src/services/procedimientos.ts`
- Modificar: `tests/services/procedimientos.test.ts`

- [ ] **Paso 1: escribir el test que falla**

Agregar al final de `tests/services/procedimientos.test.ts` (ya importa `reemplazarReceta`):

```ts
describe("avisos de insumos por agotarse", () => {
  it("devuelve los insumos usados que alcanzan para 5 procedimientos o menos", async () => {
    // Ketamina 10 ml y Sutura 5 u; la castración pide 2,5 ml y 1 u.
    const e = await escenario();
    await reemplazarReceta("castracion", {
      items: [{ insumo_id: e.ketamina.id, cantidad: 2.5 }, { insumo_id: e.sutura.id, cantidad: 1 }],
    });
    const resultado = await registrarProcedimiento(e.datos, e.usuario.id);
    // Quedan 7,50 ml (3 procedimientos) y 4 u (4 procedimientos).
    expect(resultado.avisos_stock).toEqual([
      { insumo_id: e.ketamina.id, insumo: "Ketamina", unidad: "ml", disponible: "7.50", procedimientos_restantes: 3 },
      { insumo_id: e.sutura.id, insumo: "Sutura", unidad: "u", disponible: "4.00", procedimientos_restantes: 4 },
    ]);
  });

  it("con stock holgado no hay avisos", async () => {
    const e = await escenario();
    await reemplazarReceta("castracion", { items: [{ insumo_id: e.ketamina.id, cantidad: 1 }] });
    const resultado = await registrarProcedimiento(
      { ...e.datos, insumos: [{ insumo_id: e.ketamina.id, cantidad: 1 }] },
      e.usuario.id,
    );
    // Quedan 9 ml: alcanzan para 9 procedimientos, más que el umbral.
    expect(resultado.avisos_stock).toEqual([]);
  });
});
```

- [ ] **Paso 2: verificar que falla**

Run: `npx vitest run tests/services/procedimientos.test.ts`
Expected: FAIL. `resultado.avisos_stock` es `undefined`.

- [ ] **Paso 3: implementar**

En `src/services/procedimientos.ts`:

1. Imports: agregar `import type { AvisoStockDto } from "@/lib/recetas";` junto a los de `@/lib/...`, y
cambiar el import de `./recetas` por:

```ts
import { avisosDeStock, consumoDeProcedimiento, exigirInsumosDeReceta, exigirStockSuficiente } from "./recetas";
```

2. En `ProcedimientoDto`, después de `descripcion`, agregar:

```ts
  /** Insumos usados que quedaron por agotarse (5 procedimientos o menos); vacío si no hay. */
  avisos_stock: AvisoStockDto[];
```

3. En `registrarProcedimiento`, entre la creación del historial (paso 10) y el `return`, agregar:

```ts
    // 11) Cuenta regresiva de insumos: con el stock ya descontado, avisa los que se agotan.
    const avisos = await avisosDeStock(datos.insumos.map((uso) => uso.insumo_id), transaction);
```

y en el objeto que devuelve agregar la propiedad `avisos_stock: avisos,` después de `descripcion,`.

- [ ] **Paso 4: verificar que pasa**

Run: `npx vitest run tests/services/procedimientos.test.ts`
Expected: PASS (todos, incluidos los existentes).

---

### Tarea 4: toast al veterinario

**Archivos:**
- Modificar: `src/components/procedimientos/formulario-procedimiento.tsx`

- [ ] **Paso 1: implementar**

1. Cambiar el import de `@/lib/recetas` por:

```ts
import { esInsumoMicrochip, insumosDeReceta, textoAvisoStock, type RecetasDto } from "@/lib/recetas";
```

2. Agregar `import type { ProcedimientoDto } from "@/services/procedimientos";` junto al import de `TurnoDto`.

3. En `registrar()`, reemplazar las dos líneas:

```ts
      await llamarApi("/api/procedimientos", { metodo: "POST", cuerpo: porConfirmar });
      toast.success("Procedimiento registrado: el turno quedó completado");
```

por:

```ts
      const resultado = await llamarApi<ProcedimientoDto>("/api/procedimientos", { metodo: "POST", cuerpo: porConfirmar });
      toast.success("Procedimiento registrado: el turno quedó completado");
      // Cuenta regresiva de insumos: un aviso por insumo por agotarse, visible 10 s para leerlo.
      for (const aviso of resultado.avisos_stock) {
        toast.warning(textoAvisoStock(aviso), { duration: 10_000 });
      }
```

- [ ] **Paso 2: verificar tipos**

Run: `npx tsc --noEmit`
Expected: sin errores.

---

### Tarea 5: cartel en el detalle del operativo

**Archivos:**
- Modificar: `src/components/operativos/insumos-operativo.tsx`
- Modificar: `src/components/operativos/detalle-operativo.tsx`

- [ ] **Paso 1: `insumos-operativo.tsx`**

1. Imports. Reemplazar:

```ts
import type { InsumoNecesarioDto } from "@/services/recetas";
```

por:

```ts
import { textoAvisoStock, UMBRAL_AVISO_PROCEDIMIENTOS } from "@/lib/recetas";
import type { InsumoNecesarioDto, InsumoOperativoDto } from "@/services/recetas";
```

2. Debajo de `bajoMinimoDe`, agregar:

```ts
/**
 * Insumos de receta que alcanzan para `UMBRAL_AVISO_PROCEDIMIENTOS` procedimientos o menos,
 * del más urgente al menos urgente (cuenta regresiva del operativo en marcha).
 */
export function porAgotarseDe(insumos: InsumoOperativoDto[] | undefined): InsumoOperativoDto[] {
  return (insumos ?? [])
    .filter((insumo) => insumo.procedimientos_restantes !== null && insumo.procedimientos_restantes <= UMBRAL_AVISO_PROCEDIMIENTOS)
    .sort((a, b) => a.procedimientos_restantes! - b.procedimientos_restantes!);
}
```

3. En `AvisoFaltantes`:
   - Agregar `porAgotarse = []` a la desestructuración de props y `porAgotarse?: InsumoOperativoDto[];` al tipo.
   - Actualizar el comentario JSDoc: «…lista lo que falta para los turnos, lo que está bajo el mínimo
     y la cuenta regresiva de los insumos por agotarse…».
   - Insertar justo antes de `<p>{detalle}</p>`:

```tsx
        {/* Cuenta regresiva: un renglón por insumo, con el mismo texto que recibe el veterinario. */}
        {porAgotarse.length > 0 && (
          <ul className="my-1 list-disc pl-5">
            {porAgotarse.map((insumo) => (
              <li key={insumo.insumo_id}>
                {textoAvisoStock({ ...insumo, procedimientos_restantes: insumo.procedimientos_restantes! })}
              </li>
            ))}
          </ul>
        )}
```

- [ ] **Paso 2: `detalle-operativo.tsx`**

1. Imports:

```ts
import type { InsumoOperativoDto } from "@/services/recetas";
import { AvisoFaltantes, bajoMinimoDe, faltantesDe, porAgotarseDe } from "./insumos-operativo";
```

(reemplazan `import type { InsumoNecesarioDto } …` y el import actual de `./insumos-operativo`).

2. Encima de `export function DetalleOperativo`, agregar:

```ts
/** Título del aviso de stock con el operativo en marcha, del problema más grave al más leve. */
function tituloStockEnMarcha(faltan: boolean, bajoMinimo: boolean, agotado: boolean): string {
  if (faltan) return "No alcanzan los insumos para los turnos que quedan.";
  if (bajoMinimo) return "Hay insumos para reponer antes de reanudar.";
  if (agotado) return "Hay insumos que no alcanzan para otro procedimiento.";
  return "Insumos por agotarse en este operativo.";
}
```

3. Reemplazar la línea del `useSWR` de insumos por:

```ts
  // En curso, los insumos se revalidan cada 30 s: la cuenta regresiva baja con cada
  // procedimiento que registran los veterinarios, sin recargar la página.
  const { data: insumos, mutate: mutarInsumos } = useSWR<InsumoOperativoDto[]>(
    `/api/operativos/${id}/insumos`,
    obtenerJson,
    { refreshInterval: operativo?.estado === "en_curso" ? 30_000 : 0 },
  );
```

4. Después de `const avisarStock = …;`, agregar:

```ts
  // Cuenta regresiva (solo en marcha). Llegar a 0 es tan grave como un faltante: hay que actuar.
  const porAgotarse = enMarcha ? porAgotarseDe(insumos) : [];
  const agotado = porAgotarse.some((insumo) => insumo.procedimientos_restantes === 0);
  const graveEnMarcha = faltantes.length > 0 || bajoMinimo.length > 0 || agotado;
```

5. Reemplazar el bloque completo `{avisarStock && enMarcha && ( <AvisoFaltantes grave … </AvisoFaltantes> )}` por:

```tsx
      {/* En marcha, un solo cartel: rojo con acciones si hay faltantes, bajo mínimo al reanudar o
          un insumo agotado; amarillo e informativo si solo hay insumos por agotarse. */}
      {(avisarStock || porAgotarse.length > 0) && enMarcha && (
        <AvisoFaltantes
          grave={graveEnMarcha}
          titulo={tituloStockEnMarcha(faltantes.length > 0, bajoMinimo.length > 0, agotado)}
          detalle={!graveEnMarcha
            ? "Registre un ingreso de esos insumos para no interrumpir el operativo."
            : reanudar
              ? "Reponga el stock (por encima del mínimo) para reanudarlo o suspéndalo."
              : "Pause el operativo hasta reponer el stock o suspéndalo."}
          faltantes={faltantes}
          bajoMinimo={bajoMinimo}
          porAgotarse={porAgotarse}
        >
          {graveEnMarcha && puedeGestionar && operativo.estado === "en_curso" && (
            <Button variant="outline" onClick={() => setAccion("pausado")}><Pause /> Pausar</Button>
          )}
          {graveEnMarcha && puedeGestionar && (
            <Button variant="destructive" onClick={() => setAccion("suspendido")}><OctagonX /> Suspender</Button>
          )}
        </AvisoFaltantes>
      )}
```

- [ ] **Paso 3: verificar tipos y lint**

Run: `npx tsc --noEmit` y `npm run lint`
Expected: `tsc` sin errores; lint solo con el warning conocido de `src/lib/cliente-api.ts`.

---

### Tarea 6: README, suite completa y verificación en la app

**Archivos:**
- Modificar: `README.md` (filas F4 y F7 de la tabla de funcionalidades)

- [ ] **Paso 1: README**

- En la fila F4, después de «pausa y suspensión solo por falta de insumos», agregar «; aviso de
  insumos por agotarse (5 procedimientos o menos)».
- En la fila F7, después de «exige todos los insumos de la receta», agregar «; avisa los insumos
  que quedan para 5 procedimientos o menos».

- [ ] **Paso 2: suite completa**

Run: `npm test`
Expected: todos pasan (206 previos + 4 de la tarea 1 + 1 de la tarea 2 + 2 de la tarea 3 = 213).

- [ ] **Paso 3: build**

Run: `npm run build`
Expected: build sin errores.

- [ ] **Paso 4: verificación manual en la app**

1. Levantar el servidor: `npm start -- -p 3100`, en segundo plano. Usa la base demo de `$APP`; **no** correr `db:demo`.
2. Como admin (`admin@sigcan.local` / `Admin1234`), dejar un insumo de la receta de castración en
   el stock justo para 6 procedimientos con un egreso. Ejemplo: Sutura absorbible (1 u por castración)
   en 6,00 u. Anotar el egreso para revertirlo al final.
3. Como veterinario asignado al operativo en curso, registrar una castración en la UI.
   - Esperado: toast amarillo «Quedan 5,00 unidades de Sutura absorbible: alcanzan para 5 procedimientos más.»
4. En el detalle del operativo, como admin: cartel amarillo con esa línea y sin botones.
5. Llevar la sutura a 0,50 u con otro egreso.
   - Esperado (en ≤30 s o al volver a la pestaña): cartel rojo con «…no alcanza para otro
     procedimiento.» y los botones Pausar y Suspender.
6. Restaurar el stock con un ingreso y detener el servidor y la base (`pg_ctl stop` sobre `$APP/.pgdata`).

---

### Tarea 7: refactor y entrega

- [ ] **Paso 1: pasada de refactorización (CLAUDE.md)**

Revisar los archivos tocados:
- Que no haya imports sin usar (`InsumoNecesarioDto` en el detalle, `consumoDeOperativo`).
- Que los comentarios estén al día.
- Que no se repita lógica: el texto del aviso sale solo de `textoAvisoStock`.

Repetir `npx tsc --noEmit`, `npm run lint` y `npm test`.

- [ ] **Paso 2: parche combinado**

Regenerar el parche contra la rama original, con las correcciones del QA más esta funcionalidad:

```bash
S="C:/Users/Cesar/AppData/Local/Temp/claude/5840a4e79c3d2a94/2805c91f-9fa7-435c-80d3-9ae43ddf87f4/scratchpad"
rm -rf "$S/parche" && mkdir -p "$S/parche/a" "$S/parche/b"
cd /d/Dev/proyecto-final-integrador && git archive origin/mejoras-tribunal src tests README.md | tar -x -C "$S/parche/a"
cd "$S/sigcan-tribunal" && cp -r src tests README.md "$S/parche/b/"
cd "$S/parche" && git diff --no-index a b > "$S/correcciones-qa.patch"
sed -i -e 's#^diff --git a/a/#diff --git a/#' -e 's# b/b/# b/#' -e 's#^--- a/a/#--- a/#' -e 's#^+++ b/b/#+++ b/#' "$S/correcciones-qa.patch"
cd "$S/parche/a" && git apply --check "$S/correcciones-qa.patch" && echo "APLICA OK"
```

Expected: `APLICA OK`. El archivo nuevo `tests/lib/avisos-stock.test.ts` aparece en el parche como `new file`.
