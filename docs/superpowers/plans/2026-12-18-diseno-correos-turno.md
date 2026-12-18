# Diseño HTML de los correos de aviso de turno — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enviar los cuatro avisos de turno (confirmación, recordatorio, reprogramación, cancelación) con una versión HTML "estilo calendario" acorde a SIGCAN, conservando el texto plano.

**Architecture:** Funciones puras en `src/lib/correo/` arman el HTML (plantilla), el enlace de Google Calendar y el adjunto PNG de la huella. `procesarPendientes` carga los datos actuales del turno al enviar y pasa `texto` + `html` + adjunto a `enviarCorreo`. Sin columnas nuevas ni migraciones.

**Tech Stack:** Next.js 16, TypeScript, Sequelize, Nodemailer 10, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-diseno-correos-turno-design.md`

---

## Reglas de ejecución (obligatorias)

- **Directorio de trabajo:** copia aislada del proyecto (la prepara el controlador), **nunca** `D:\Dev\proyecto-final-integrador`.
  No usar el puerto 3000 ni la base del puerto 5433: los tests usan la base embebida de la copia (puerto 5434).
- **Git:** no ejecutar `git add`, `commit`, `push` ni crear ramas. El usuario hace todo lo de git; la entrega es un parche.
- **Comentarios:** documentar cada bloque con comentarios profesionales, claros y concisos, en español (regla del proyecto).
- **Secretos:** no imprimir valores de `.env` (SMTP, JWT, etc.).
- Comandos de verificación: `npx vitest run <archivo>`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.

## Estructura de archivos

| Archivo | Acción | Responsabilidad |
|---------|--------|-----------------|
| `src/lib/correo/calendario.ts` | Crear | `EventoTurno`, `MINUTOS_EVENTO_CALENDARIO`, `enlaceGoogleCalendar()` |
| `src/lib/correo/huella.ts` | Crear | PNG de la huella en base64, `CID_HUELLA`, `ADJUNTO_HUELLA` |
| `src/lib/correo/plantilla.ts` | Crear | `DatosAviso`, `escaparHtml()`, `ESTILOS_AVISO`, `htmlAviso()` |
| `src/lib/mailer.ts` | Modificar | `AdjuntoCorreo`; `Correo` con `html?` y `adjuntos?`; `enviarCorreo` los envía |
| `src/services/notificaciones.ts` | Modificar | `procesarPendientes` arma y envía el HTML |
| `tests/lib/calendario-correo.test.ts` | Crear | Enlace de calendario |
| `tests/lib/plantilla-correo.test.ts` | Crear | Plantilla y adjunto |
| `tests/services/notificaciones.test.ts` | Modificar | El envío incluye HTML y adjunto |
| `README.md` | Modificar | Sección F12 menciona el formato HTML |

---

### Task 1: Enlace de Google Calendar

**Files:**
- Create: `src/lib/correo/calendario.ts`
- Test: `tests/lib/calendario-correo.test.ts`

- [ ] **Step 1: Escribir el test que falla**

```ts
import { describe, expect, it } from "vitest";
import { enlaceGoogleCalendar, MINUTOS_EVENTO_CALENDARIO } from "@/lib/correo/calendario";

/** Turno de ejemplo: martes 22/12/2026 a las 09:30 (hora de Río Grande, UTC−3). */
const EVENTO = {
  animal: "Firulais",
  servicio: "castración",
  fecha: "2026-12-22",
  horario: "09:30:00",
  lugar: "SUM municipal",
  zona: "Centro",
};

describe("enlace de Google Calendar", () => {
  it("arma el evento con fecha en UTC, duración fija, lugar y detalle", () => {
    const url = new URL(enlaceGoogleCalendar(EVENTO));
    expect(`${url.origin}${url.pathname}`).toBe("https://calendar.google.com/calendar/render");
    const parametros = url.searchParams;
    expect(parametros.get("action")).toBe("TEMPLATE");
    expect(parametros.get("text")).toBe("Turno de castración – Firulais (SIGCAN)");
    // 09:30 en UTC−3 son las 12:30 UTC; el evento dura 60 minutos.
    expect(MINUTOS_EVENTO_CALENDARIO).toBe(60);
    expect(parametros.get("dates")).toBe("20261222T123000Z/20261222T133000Z");
    expect(parametros.get("location")).toBe("SUM municipal, Centro, Río Grande, Tierra del Fuego");
    expect(parametros.get("details")).toBe("Llegar 10 minutos antes. Zoonosis – Municipio de Río Grande.");
  });

  it("cruza correctamente al día siguiente en UTC", () => {
    const url = new URL(enlaceGoogleCalendar({ ...EVENTO, horario: "22:00" }));
    expect(url.searchParams.get("dates")).toBe("20261223T010000Z/20261223T020000Z");
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `npx vitest run tests/lib/calendario-correo.test.ts`
Expected: FAIL (no se puede resolver `@/lib/correo/calendario`).

- [ ] **Step 3: Implementación**

```ts
import { instanteLocal, MS_POR_MINUTO } from "@/lib/fechas";

/**
 * Enlace "Agregar a mi calendario" de los avisos de turno (F12). Usa la plantilla pública de
 * Google Calendar: al abrirlo, el vecino ve el evento ya cargado y decide si lo guarda.
 * No se envía ningún dato a Google hasta que el vecino hace clic.
 */

/** Datos del turno que definen el evento (también los usa la plantilla del correo). */
export interface EventoTurno {
  /** Nombre visible del animal. */
  animal: string;
  /** Servicio en minúscula ("castración", "chipeo", "castración y chipeo"). */
  servicio: string;
  /** Fecha del operativo, YYYY-MM-DD. */
  fecha: string;
  /** Horario del turno, HH:MM o HH:MM:SS. */
  horario: string;
  lugar: string;
  zona: string;
}

/** Duración del evento: el sistema no define una duración de turno, se usa una hora. */
export const MINUTOS_EVENTO_CALENDARIO = 60;

/** Instante → formato compacto UTC de Google Calendar (YYYYMMDDTHHMMSSZ). */
function formatoCalendario(instante: Date): string {
  return instante.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Devuelve la URL de Google Calendar con el evento del turno precargado. */
export function enlaceGoogleCalendar(evento: EventoTurno): string {
  // La fecha y hora son de Río Grande; Google Calendar las recibe en UTC.
  const inicio = instanteLocal(evento.fecha, evento.horario);
  const fin = new Date(inicio.getTime() + MINUTOS_EVENTO_CALENDARIO * MS_POR_MINUTO);
  const parametros = new URLSearchParams({
    action: "TEMPLATE",
    text: `Turno de ${evento.servicio} – ${evento.animal} (SIGCAN)`,
    dates: `${formatoCalendario(inicio)}/${formatoCalendario(fin)}`,
    location: `${evento.lugar}, ${evento.zona}, Río Grande, Tierra del Fuego`,
    details: "Llegar 10 minutos antes. Zoonosis – Municipio de Río Grande.",
  });
  return `https://calendar.google.com/calendar/render?${parametros}`;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `npx vitest run tests/lib/calendario-correo.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Sin commit** (lo hace el usuario).

---

### Task 2: Adjunto de la huella y adjuntos en el mailer

**Files:**
- Modify: `src/lib/mailer.ts`
- Create: `src/lib/correo/huella.ts`
- Test: `tests/lib/plantilla-correo.test.ts` (se crea acá; la Task 3 le agrega casos)

- [ ] **Step 1: Escribir el test que falla**

```ts
import { describe, expect, it } from "vitest";
import { ADJUNTO_HUELLA, CID_HUELLA } from "@/lib/correo/huella";

describe("huella de SIGCAN (adjunto embebido)", () => {
  it("es un PNG con el cid que referencia la plantilla", () => {
    expect(CID_HUELLA).toBe("huella@sigcan");
    expect(ADJUNTO_HUELLA).toMatchObject({ nombre: "sigcan-huella.png", tipo: "image/png", cid: CID_HUELLA });
    // Firma de los archivos PNG: 89 50 4E 47.
    expect([...ADJUNTO_HUELLA.contenido.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `npx vitest run tests/lib/plantilla-correo.test.ts`
Expected: FAIL (no se puede resolver `@/lib/correo/huella`).

- [ ] **Step 3: Ampliar `Correo` en `src/lib/mailer.ts`**

Reemplazar la interfaz `Correo` por:

```ts
/** Archivo adjunto. Con `cid`, la imagen se muestra dentro del HTML (`<img src="cid:...">`). */
export interface AdjuntoCorreo {
  nombre: string;
  contenido: Buffer;
  /** Tipo MIME, por ejemplo "image/png". */
  tipo: string;
  cid: string;
}

/** Correo listo para enviar. El texto plano es obligatorio; el HTML es la versión con diseño. */
export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  html?: string;
  adjuntos?: AdjuntoCorreo[];
}
```

Y reemplazar `enviarCorreo` por:

```ts
/**
 * Envía un correo. Con `html`, el mensaje sale con ambas versiones (multipart/alternative):
 * el cliente muestra el HTML y, si no puede, el texto plano. Lanza un error si el SMTP lo rechaza.
 */
export async function enviarCorreo(correo: Correo): Promise<void> {
  await obtenerTransporte().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: correo.para,
    subject: correo.asunto,
    text: correo.texto,
    html: correo.html,
    // Adjuntos embebidos: Nodemailer los referencia desde el HTML por su cid.
    attachments: correo.adjuntos?.map((adjunto) => ({
      filename: adjunto.nombre,
      content: adjunto.contenido,
      contentType: adjunto.tipo,
      cid: adjunto.cid,
    })),
  });
}
```

Actualizar también el comentario del módulo si menciona "texto plano" solamente.

- [ ] **Step 4: Crear `src/lib/correo/huella.ts`**

El PNG (44×44 px, ícono `PawPrint` de lucide en `#b9a2e6` sobre fondo transparente, 1372 bytes) ya está generado; copiar el base64 exacto:

```ts
import type { AdjuntoCorreo } from "@/lib/mailer";

/**
 * Huella de la marca SIGCAN para el encabezado de los correos: el mismo ícono `PawPrint`
 * de la barra lateral, en lila calafate. Va como PNG embebido (cid) porque los clientes de
 * correo no muestran SVG y así no depende de un servidor público. Se dibuja a 22 px (2x).
 */

/** Identificador con el que la plantilla referencia la imagen: `<img src="cid:huella@sigcan">`. */
export const CID_HUELLA = "huella@sigcan";

/** PNG 44×44 generado a partir del SVG de lucide `paw-print` (trazo #b9a2e6). */
const HUELLA_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACwAAAAsCAMAAAApWqozAAAB6VBMVEVMaXGqqv////+5ouW4ouW4oeW5oeW2o+a7pei5oeawnOu5oeW5oua4ouW2o+y2o+OymeW5oeW5oea7qu66o+i6oea4oeXGquK0peG5oeW5oea6o+W5oeV/f/+5oue5oeW3n+e5ouW5ouW4oeW4oua5ouW5oubMmf+5oea4ouK5oeW5ouW7oeW4oeW4ouS5oua4oea4oeW5oua5oeW4ouW4ouW4nuS5oea/v/+7oeS4oea4ouW7pOi/n9+5oua8oOK4oeS5oua5oea4oua2oOm4oeW4oea3o+q5oue5ouW4oOe5ouW4oeW5oua4ouW3oeS6oue4oeS5oua5oua5oua5oua5oee/qum5oOa5oua4oua0n+m7oeS6o+S5oea5oua4oeW4ouW5oOa3oeS3o+e5oeW4oeW5oea5ouS6o+S4ouW5oeW4oeW2nea4oea4oeW4oea5oua5ouW3oea4ouW4m+K4oua4n+W5oea4oua5oea4ouW4ouW5oOa4oee5ouW4oeW5oua4oua4ouW5oea4oua4oea4oeW4oea5oOW3o+S4oua3o+e4ouW4oeW5ouW5oua5oeW4oua4ouW4ouW5oue5oue5oea4ouS6oeW5ouW5oeW4oeW2oOO6oea5oue4ouW4oea5oubx2U4DAAAAonRSTlMAAwH9d/6AKiL5DfFx+g4cCvyIDzg/eAkRqeN64AIWliCt8vDv6nwF7iS0oh77OvV7vZK/qkUdkwQT2rUtCO0bV9HQdCPI5RkLY0HUlJrLRFVih6W7nXUMVMa4GCZDfbCOUEk5S6Hdr1hOgsrTFXNlkPh2aMESfyhy4ZmVtj5MhJ9mSIqez5voiVEn90CY0tzii8Nbo2AsxWFHgebHLjRrbKaOkKM3AAAACXBIWXMAAD2EAAA9hAHVrK90AAACa0lEQVQ4y62Vd3vaMBDGhSlhBAg7BVICGUDSJM1u0mbv1TSze++9926T7r330iftK9kuxgbs52nvD93p7mdbOp3OhPyjjMUMo58mvXRkymEEXZWgXMqGDMBOKslHky5rqqDUkpgqBv1YF7aCKidkAqpZF/4MapwQD9RqXXgU1De/8AXqmP4GJ4FVfMXg7WLT776FhbkP+eCAV8rGHJsl7cy0R/PRb6tY3PK8G/asnMf3+eiS12+G3z1jlr8SXDqNoWql7vo3AptPpX5DHTF0mgFCfkCFdOEZUL8I+Ql1PivQueXKClHuHvBLvriFUtfiogv7faJAbfNyxniqtgVF9wbZU65gjxZTlRzm23dMi7Pjiupus1ONrKthkY5kNaXV0Y4M6x9B8GEoMGRjYt0ZesHpi2LN9vZmFfY5hO6fVN6W2TVw7c6ZoQHsuUZVIYwO5mA3mymtVTvHAd/IVEBKtuLw+zT39gQy6BbJcJrah9tE/3ZVHkWJwruPGUFehdRym7sFJPmQKVcRnYZ2X5VyabnH/WGYg2q4C84k9CboV3suYOzn/v3suSKP9poXQbdi7e1EaMG0kweW2Wd6HtXlgrdSGoFawtTGA54mviqXU9DC16D7SF2E0rOlYqT7jJnjBwUNPMMb31MMrX9jl5t54Tk1MFkvZaOyRLFIByteV7sSvsSMmEiX3cxOwAPlUTZkvtOXmG5qVPdrNzpoj7QL0gh4b6ELuhbALtGMoejrCzYLK3JiPsVOfke/fhtlr6Yvr/tq69n244Xh0hbFFb+l11Y8d2Q2MmHgB9QQxumYBwbdxv6DwqhtjPwH+QOFAR/DU9BguAAAAABJRU5ErkJggg==";

/** Adjunto listo para `Correo.adjuntos`. */
export const ADJUNTO_HUELLA: AdjuntoCorreo = {
  nombre: "sigcan-huella.png",
  contenido: Buffer.from(HUELLA_PNG_BASE64, "base64"),
  tipo: "image/png",
  cid: CID_HUELLA,
};
```

- [ ] **Step 5: Ejecutar y verificar que pasa**

Run: `npx vitest run tests/lib/plantilla-correo.test.ts tests/services/notificaciones.test.ts`
Expected: PASS (los tests de notificaciones no cambian todavía: `html` y `adjuntos` son opcionales).

- [ ] **Step 6: Sin commit.**

---

### Task 3: Plantilla HTML "estilo calendario"

**Files:**
- Create: `src/lib/correo/plantilla.ts`
- Test: `tests/lib/plantilla-correo.test.ts` (agregar casos)

- [ ] **Step 1: Agregar los tests que fallan** (al final de `tests/lib/plantilla-correo.test.ts`, sumando el import)

```ts
import { escaparHtml, htmlAviso, type DatosAviso } from "@/lib/correo/plantilla";

/** Aviso de ejemplo: martes 22/12/2026, 09:30, castración de Firulais. */
const DATOS: DatosAviso = {
  vecino: "María",
  animal: "Firulais",
  servicio: "castración",
  fecha: "2026-12-22",
  horario: "09:30:00",
  lugar: "SUM municipal",
  zona: "Centro",
};

describe("plantilla de los avisos de turno", () => {
  it("confirmación: marca, título, texto, calendario, detalles y botón", () => {
    const html = htmlAviso("confirmacion", DATOS);
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain("cid:huella@sigcan");
    expect(html).toContain(">SIGCAN<");
    expect(html).toContain("Turno confirmado");
    expect(html).toContain("#2f6b4f");
    expect(html).toContain("Hola María.");
    expect(html).toContain("Le confirmamos el turno de <strong>castración</strong> de <strong>Firulais</strong>. Lo esperamos.");
    // Hoja de calendario: mes, día, día de semana y año.
    for (const texto of [">DIC<", ">22<", ">Martes<", ">2026<"]) expect(html).toContain(texto);
    expect(html).toContain("09:30 h");
    expect(html).toContain("llegar 10 min antes");
    expect(html).toContain("SUM municipal");
    expect(html).toContain("Centro");
    expect(html).toContain("https://calendar.google.com/calendar/render?action=TEMPLATE&amp;");
    expect(html).toContain("Agregar a mi calendario");
    expect(html).not.toContain("MAÑANA");
    expect(html).toContain("Castración y chipeo gratuitos de mascotas.");
    expect(html).toContain("Mensaje automático de SIGCAN: por favor no lo responda.");
  });

  it("recordatorio: cinta MAÑANA y color ámbar", () => {
    const html = htmlAviso("recordatorio", DATOS);
    expect(html).toContain("Su turno es mañana");
    expect(html).toContain("MAÑANA");
    expect(html).toContain("#a86b12");
    expect(html).toContain("Le recordamos el turno de <strong>castración</strong> de <strong>Firulais</strong>.");
    expect(html).toContain("Agregar a mi calendario");
  });

  it("reprogramación: nuevos datos con botón de calendario", () => {
    const html = htmlAviso("reprogramacion", DATOS);
    expect(html).toContain("Turno reprogramado");
    expect(html).toContain("#2b5f8f");
    expect(html).toContain("El turno de <strong>castración</strong> de <strong>Firulais</strong> fue reprogramado. Estos son los nuevos datos.");
    expect(html).toContain("Agregar a mi calendario");
  });

  it("cancelación: motivo, día tachado, sello y sin botón ni 'llegar antes'", () => {
    const html = htmlAviso("cancelacion", { ...DATOS, motivo: "falta de insumos" });
    expect(html).toContain("Turno cancelado");
    expect(html).toContain("#b23a32");
    expect(html).toContain("El turno de <strong>castración</strong> de <strong>Firulais</strong> fue cancelado.");
    expect(html).toContain("Motivo: falta de insumos.");
    expect(html).toContain("line-through");
    expect(html).toContain("CANCELADO");
    expect(html).toContain("Puede solicitar un nuevo turno en Zoonosis o en el próximo operativo de su zona.");
    expect(html).not.toContain("calendar.google.com");
    expect(html).not.toContain("llegar 10 min antes");
    // Sin motivo registrado se informa como en el texto plano.
    expect(htmlAviso("cancelacion", { ...DATOS, motivo: null })).toContain("Motivo: no informado.");
  });

  it("escapa los datos ingresados por usuarios", () => {
    expect(escaparHtml(`<b>"Tom" & 'Jerry'</b>`)).toBe("&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;");
    const html = htmlAviso("cancelacion", {
      ...DATOS,
      vecino: "<img src=x>",
      animal: "<script>alert(1)</script>",
      lugar: "Sala <b>",
      motivo: "<a href=x>y</a>",
    });
    expect(html).not.toMatch(/<script>|<img src=x>|<a href=x>|Sala <b>/);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Motivo: &lt;a href=x&gt;y&lt;/a&gt;.");
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `npx vitest run tests/lib/plantilla-correo.test.ts`
Expected: FAIL (no se puede resolver `@/lib/correo/plantilla`).

- [ ] **Step 3: Crear `src/lib/correo/plantilla.ts`**

```ts
import type { TipoNotificacion } from "@/lib/constantes";
import { horaCorta } from "@/lib/fechas";
import { enlaceGoogleCalendar, type EventoTurno } from "./calendario";
import { CID_HUELLA } from "./huella";

/**
 * Plantilla HTML de los avisos de turno (F12), "estilo calendario". Maquetada con tablas y
 * estilos en línea porque los clientes de correo (Gmail, Outlook) ignoran clases, variables
 * CSS y SVG. Todas las funciones son puras: reciben datos y devuelven HTML.
 */

/** Datos de un aviso: el turno, el nombre del vecino y, en la cancelación, el motivo. */
export interface DatosAviso extends EventoTurno {
  vecino: string;
  motivo?: string | null;
}

/* ───────────────────────── Paleta y tipografía (iguales a la plataforma) ───────────────────────── */

const PETROLEO = "#16323f"; // barra lateral
const PETROLEO_CLARO = "#1f4253"; // cuadro de la huella
const PETROLEO_TENUE = "#93acb7"; // textos secundarios sobre petróleo
const TINTA = "#17222a";
const GRIS = "#5b6b73";
const GRIS_CLARO = "#9aa6ac";
const BORDE = "#d9e0dc";
const SEPARADOR = "#edf1ef";
const FONDO = "#f3f5f4"; // estepa

/** Pilas de fuentes: la de la plataforma primero y, para Gmail (sin fuentes web), las más parecidas. */
const FUENTE_TEXTO = "font-family:'Public Sans','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;";
const FUENTE_TITULO =
  "font-family:'Barlow Semi Condensed','Roboto Condensed','Arial Narrow',sans-serif-condensed,'Segoe UI',Arial,sans-serif;";
const FUENTES_WEB =
  "https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&family=Public+Sans:wght@400;600;700&display=swap";

/* ───────────────────────── Variaciones por tipo de aviso ───────────────────────── */

/** Servicio y animal ya escapados, para armar los textos. */
interface Sujeto {
  servicio: string;
  animal: string;
}

interface EstiloAviso {
  titulo: string;
  /** Color principal (línea superior, rótulo, mes, botón). */
  color: string;
  /** Fondo suave del recuadro del calendario. */
  suave: string;
  /** Cinta sobre la hoja de calendario (solo recordatorio). */
  cinta?: string;
  /** Turno cancelado: hoja gris, día tachado, sello y sin botón. */
  cancelado?: boolean;
  /** Texto principal (HTML); `motivo` ya viene escapado. */
  texto: (sujeto: Sujeto, motivo: string) => string;
}

/** `el turno de <strong>castración</strong> de <strong>Firulais</strong>` (con mayúscula opcional). */
function turnoDe({ servicio, animal }: Sujeto, mayuscula = false): string {
  return `${mayuscula ? "El" : "el"} turno de <strong>${servicio}</strong> de <strong>${animal}</strong>`;
}

/** Título, colores y texto de cada tipo de aviso. */
export const ESTILOS_AVISO: Record<TipoNotificacion, EstiloAviso> = {
  confirmacion: {
    titulo: "Turno confirmado",
    color: "#2f6b4f",
    suave: "#e3efe8",
    texto: (sujeto) => `Le confirmamos ${turnoDe(sujeto)}. Lo esperamos.`,
  },
  recordatorio: {
    titulo: "Su turno es mañana",
    color: "#a86b12",
    suave: "#f7ecd9",
    cinta: "MAÑANA",
    texto: (sujeto) => `Le recordamos ${turnoDe(sujeto)}.`,
  },
  reprogramacion: {
    titulo: "Turno reprogramado",
    color: "#2b5f8f",
    suave: "#e0ebf4",
    texto: (sujeto) => `${turnoDe(sujeto, true)} fue reprogramado. Estos son los nuevos datos.`,
  },
  cancelacion: {
    titulo: "Turno cancelado",
    color: "#b23a32",
    suave: "#f6e1df",
    cancelado: true,
    texto: (sujeto, motivo) =>
      `${turnoDe(sujeto, true)} fue cancelado.<br><span style="color:${GRIS};">Motivo: ${motivo}.</span>`,
  },
};

/* ───────────────────────── Utilidades ───────────────────────── */

/** Escapa los caracteres especiales de HTML (datos ingresados por usuarios). */
export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/** YYYY-MM-DD → partes de la hoja de calendario (el día de semana se calcula en UTC, sin zona). */
function partesFecha(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
  return { dia: String(dia), mes: MESES[mes - 1], semana: DIAS_SEMANA[semana], anio: String(anio) };
}

/* ───────────────────────── Bloques ───────────────────────── */

/** Encabezado igual a la marca de la barra lateral: huella en cuadro redondeado + "SIGCAN". */
function encabezado(estilo: EstiloAviso): string {
  return `
  <tr><td style="background:${PETROLEO};padding:0;">
    <div style="height:4px;line-height:4px;font-size:0;background:${estilo.color};">&nbsp;</div>
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td width="38" style="padding:16px 0 16px 24px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="38" height="38" align="center" valign="middle" style="background:${PETROLEO_CLARO};border-radius:6px;">
            <img src="cid:${CID_HUELLA}" width="22" height="22" alt="" style="display:block;border:0;">
          </td>
        </tr></table>
      </td>
      <td style="padding:16px 24px 16px 12px;line-height:1.15;">
        <div style="${FUENTE_TITULO}font-size:22px;font-weight:700;letter-spacing:1px;color:#ffffff;">SIGCAN</div>
        <div style="${FUENTE_TEXTO}font-size:12px;color:${PETROLEO_TENUE};white-space:nowrap;">Zoonosis · Río Grande, Tierra del Fuego</div>
      </td>
    </tr></table>
  </td></tr>`;
}

/** Hoja de calendario: argollas, banda del mes, día grande, día de semana y año. */
function hojaCalendario(estilo: EstiloAviso, fecha: string): string {
  const { dia, mes, semana, anio } = partesFecha(fecha);
  const colorMes = estilo.cancelado ? GRIS_CLARO : estilo.color;
  const estiloDia = estilo.cancelado ? `text-decoration:line-through;color:${GRIS_CLARO};` : `color:${TINTA};`;
  const argolla = `<span style="display:inline-block;width:6px;height:12px;border-radius:3px;background:${TINTA};margin:0 14px;vertical-align:bottom;"></span>`;
  const cinta = estilo.cinta
    ? `<tr><td style="padding-bottom:6px;"><span style="display:inline-block;padding:2px 10px;border-radius:999px;background:${estilo.color};color:#ffffff;font-size:10px;font-weight:700;letter-spacing:1.5px;">${estilo.cinta}</span></td></tr>`
    : "";
  const sello = estilo.cancelado
    ? `<tr><td style="padding-top:8px;"><span style="display:inline-block;padding:2px 8px;border:1.5px solid ${estilo.color};border-radius:4px;color:${estilo.color};font-size:10px;font-weight:700;letter-spacing:1.5px;">CANCELADO</span></td></tr>`
    : "";
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" width="96" style="text-align:center;">
    ${cinta}
    <tr><td style="font-size:0;line-height:0;height:8px;">${argolla}${argolla}</td></tr>
    <tr><td>
      <table role="presentation" cellpadding="0" cellspacing="0" width="96" style="border:1px solid ${BORDE};border-radius:10px;overflow:hidden;box-shadow:0 2px 0 ${BORDE};">
        <tr><td style="background:${colorMes};color:#ffffff;font-size:13px;font-weight:700;letter-spacing:2px;padding:7px 0 5px;">${mes}</td></tr>
        <tr><td style="background:#ffffff;${FUENTE_TITULO}font-size:46px;font-weight:700;line-height:1;padding:10px 0 2px;${estiloDia}">${dia}</td></tr>
        <tr><td style="background:#ffffff;font-size:11px;color:${GRIS};padding:0 0 4px;">${semana}</td></tr>
        <tr><td style="background:#ffffff;font-size:10px;color:${GRIS_CLARO};padding:0 0 9px;">${anio}</td></tr>
      </table>
    </td></tr>
    ${sello}
  </table>`;
}

/** Renglón de detalle con ícono (hora, lugar, animal). Los textos ya vienen escapados. */
function filaDetalle(icono: string, principal: string, secundario: string, ultima = false): string {
  const borde = ultima ? "" : `border-bottom:1px solid ${SEPARADOR};`;
  const extra = secundario ? `<span style="font-size:13px;color:${GRIS};"> · ${secundario}</span>` : "";
  return `
    <tr><td style="padding:8px 0;${borde}">
      <span style="display:inline-block;width:22px;font-size:15px;">${icono}</span>
      <span style="font-size:14px;font-weight:600;">${principal}</span>${extra}
    </td></tr>`;
}

/** Botón "Agregar a mi calendario" o, en la cancelación, cómo pedir un nuevo turno. */
function accion(estilo: EstiloAviso, datos: DatosAviso): string {
  if (estilo.cancelado) {
    return `<p style="margin:0;font-size:14px;line-height:1.55;color:${GRIS};">Puede solicitar un nuevo turno en Zoonosis o en el próximo operativo de su zona.</p>`;
  }
  // El enlace se escapa para el atributo href (los & de la URL pasan a &amp;).
  const enlace = escaparHtml(enlaceGoogleCalendar(datos));
  return `<a href="${enlace}" target="_blank" style="display:inline-block;padding:10px 16px;border-radius:6px;background:${estilo.color};color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;">📅 Agregar a mi calendario</a>`;
}

/** Pie institucional sobre petróleo. */
function pie(): string {
  return `
  <tr><td style="background:${PETROLEO};padding:18px 24px;font-size:11px;line-height:1.6;color:${PETROLEO_TENUE};">
    <strong style="color:#ffffff;">Zoonosis – Municipio de Río Grande</strong> · Tierra del Fuego<br>
    Castración y chipeo gratuitos de mascotas.<br>
    Mensaje automático de SIGCAN: por favor no lo responda.
  </td></tr>`;
}

/* ───────────────────────── Documento ───────────────────────── */

/** Arma el HTML completo de un aviso de turno. Los datos se escapan acá. */
export function htmlAviso(tipo: TipoNotificacion, datos: DatosAviso): string {
  const estilo = ESTILOS_AVISO[tipo];
  const sujeto: Sujeto = { servicio: escaparHtml(datos.servicio), animal: escaparHtml(datos.animal) };
  const motivo = escaparHtml(datos.motivo || "no informado");
  const lugar = escaparHtml(datos.lugar);
  const zona = escaparHtml(datos.zona);
  const hora = `${horaCorta(datos.horario)} h`;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${estilo.titulo}</title>
<link rel="stylesheet" href="${FUENTES_WEB}">
</head>
<body style="margin:0;padding:0;background:${FONDO};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FONDO};padding:20px 10px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid ${BORDE};${FUENTE_TEXTO}color:${TINTA};">
  ${encabezado(estilo)}

  <!-- Rótulo, título y texto -->
  <tr><td style="padding:24px 24px 0;">
    <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${estilo.color};">Aviso de turno</div>
    <h1 style="margin:2px 0 6px;${FUENTE_TITULO}font-size:28px;font-weight:700;line-height:1.1;color:${TINTA};">${estilo.titulo}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.55;">Hola ${escaparHtml(datos.vecino)}. ${estilo.texto(sujeto, motivo)}</p>
  </td></tr>

  <!-- Calendario y detalles del turno -->
  <tr><td style="padding:0 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${estilo.suave};border-radius:10px;">
      <tr>
        <td width="120" valign="top" align="center" style="padding:16px 0 16px 12px;">${hojaCalendario(estilo, datos.fecha)}</td>
        <td valign="top" style="padding:16px 18px 12px 12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${filaDetalle("🕘", hora, estilo.cancelado ? "" : "llegar 10 min antes")}
            ${filaDetalle("📍", lugar, zona)}
            ${filaDetalle("🐶", sujeto.animal, sujeto.servicio, true)}
          </table>
        </td>
      </tr>
    </table>
  </td></tr>

  <!-- Acción -->
  <tr><td style="padding:18px 24px 22px;">${accion(estilo, datos)}</td></tr>

  ${pie()}
</table>
</td></tr>
</table>
</body>
</html>`;
}
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `npx vitest run tests/lib/plantilla-correo.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Sin commit.**

---

### Task 4: Enviar el HTML desde el procesador de notificaciones

**Files:**
- Modify: `src/services/notificaciones.ts` (imports y `procesarPendientes`, líneas ~1-11 y ~139-184)
- Test: `tests/services/notificaciones.test.ts:29-45`

- [ ] **Step 1: Actualizar el test existente para que falle**

En el test "envía las pendientes vencidas y deja las programadas a futuro", reemplazar la línea
`expect(enviados).toEqual([{ para: vecino.email, asunto: "SIGCAN – Turno confirmado", texto: "Mensaje de prueba" }]);` por:

```ts
    // Sale el texto plano guardado y, además, la versión HTML armada con los datos del turno.
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ para: vecino.email, asunto: "SIGCAN – Turno confirmado", texto: "Mensaje de prueba" });
    expect(enviados[0].html).toContain("Turno confirmado");
    expect(enviados[0].html).toContain(`Hola ${vecino.nombre}.`);
    expect(enviados[0].html).toContain("<strong>Animal de prueba</strong>");
    expect(enviados[0].html).toContain("SUM municipal");
    expect(enviados[0].html).toContain("09:30 h");
    expect(enviados[0].adjuntos).toEqual([expect.objectContaining({ cid: "huella@sigcan", tipo: "image/png" })]);
```

Y agregar este test dentro del mismo `describe`:

```ts
  it("en la cancelación el HTML muestra el motivo guardado en el turno", async () => {
    const { turno, vecino } = await turnoConTutor();
    await turno.update({ estado: "cancelado", motivo_cancelacion: "Falta de insumos" });
    await crearNotificacionPrueba(turno.id, vecino.id, { tipo: "cancelacion" });
    const { enviados, enviar } = envioSimulado();

    expect(await procesarPendientes(enviar)).toEqual({ enviadas: 1, fallidas: 0 });
    expect(enviados[0].html).toContain("Turno cancelado");
    expect(enviados[0].html).toContain("Motivo: Falta de insumos.");
    expect(enviados[0].html).not.toContain("calendar.google.com");
  });
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `npx vitest run tests/services/notificaciones.test.ts`
Expected: FAIL (`enviados[0].html` es `undefined`).

- [ ] **Step 3: Implementación en `src/services/notificaciones.ts`**

Imports: agregar `nombreAnimal` ya está; sumar:

```ts
import { ADJUNTO_HUELLA } from "@/lib/correo/huella";
import { htmlAviso, type DatosAviso } from "@/lib/correo/plantilla";
```

Agregar esta función antes de `procesarPendientes` (sección "Envío"):

```ts
/**
 * Datos de la versión HTML de un aviso, tomados del turno actual. Devuelve null si falta algo
 * (el aviso se envía igual, solo en texto plano). Es seguro usar los datos actuales porque los
 * avisos desactualizados se anulan al cancelar, reprogramar o completar el turno.
 */
function datosAviso(turno: Turno | undefined, vecino: string | undefined): DatosAviso | null {
  const operativo = turno?.operativo;
  if (!turno?.animal || !operativo?.zona || !vecino) return null;
  return {
    vecino,
    animal: nombreAnimal(turno.animal),
    servicio: ETIQUETAS_TIPO_PROCEDIMIENTO[turno.tipo_solicitado].toLowerCase(),
    fecha: operativo.fecha,
    horario: turno.horario,
    lugar: operativo.lugar,
    zona: operativo.zona.nombre,
    motivo: turno.motivo_cancelacion,
  };
}
```

En `procesarPendientes`, reemplazar el bloque desde `// Emails actuales de los destinatarios` hasta el `await enviar(...)` inclusive por:

```ts
    // Datos actuales de destinatarios y turnos (consultas aparte: no se combina lock con include).
    const vecinos = await Vecino.findAll({
      attributes: ["id", "nombre", "email"],
      where: { id: [...new Set(pendientes.map((notificacion) => notificacion.vecino_id))] },
      transaction,
    });
    const vecinosPorId = new Map(vecinos.map((vecino) => [vecino.id, vecino]));
    const turnos = await Turno.findAll({
      where: { id: [...new Set(pendientes.map((notificacion) => notificacion.turno_id))] },
      include: [{ association: "animal" }, { association: "operativo", include: [{ association: "zona" }] }],
      transaction,
    });
    const turnosPorId = new Map(turnos.map((turno) => [turno.id, turno]));

    const resultado: ResultadoProcesamiento = { enviadas: 0, fallidas: 0 };
    for (const notificacion of pendientes) {
      try {
        const vecino = vecinosPorId.get(notificacion.vecino_id);
        if (!vecino?.email) throw new Error("El vecino no tiene email registrado");
        const para = vecino.email;
        // Versión con diseño: si faltan datos del turno, el aviso sale solo en texto plano.
        const datos = datosAviso(turnosPorId.get(notificacion.turno_id), vecino.nombre);
        await enviar({
          para,
          asunto: ASUNTOS_NOTIFICACION[notificacion.tipo],
          texto: notificacion.mensaje,
          ...(datos && { html: htmlAviso(notificacion.tipo, datos), adjuntos: [ADJUNTO_HUELLA] }),
        });
```

(El resto del bucle — `notificacion.update(... "enviado" ...)`, contadores y `catch` — queda igual.)

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `npx vitest run tests/services/notificaciones.test.ts`
Expected: PASS (todos los tests del archivo, incluido el nuevo).

- [ ] **Step 5: Sin commit.**

---

### Task 5: README, refactor y verificación completa

**Files:**
- Modify: `README.md` (sección "Notificaciones por correo (F12)", línea ~125)

- [ ] **Step 1: README** — agregar al final del primer párrafo de la sección F12:

```markdown
Los avisos salen con diseño HTML (encabezado SIGCAN, hoja de calendario con fecha, hora y lugar,
y botón "Agregar a mi calendario" de Google Calendar, salvo en la cancelación) y con su versión
en texto plano para los clientes que no muestran HTML.
```

- [ ] **Step 2: Pasada de refactorización** (regla del proyecto): revisar los archivos nuevos y modificados
  buscando duplicación, nombres poco claros o comentarios faltantes. Ejemplo concreto a revisar: que
  `plantilla.ts` no repita estilos que podrían ser constantes, sin cambiar el HTML resultante ni los tests.

- [ ] **Step 3: Suite completa y chequeos**

Run: `npx vitest run` → Expected: todos PASS (215 previos + 9 nuevos = 224).
Run: `npx tsc --noEmit` → Expected: sin errores.
Run: `npm run lint` → Expected: solo el aviso conocido de `src/lib/cliente-api.ts`.
Run: `npm run build` → Expected: build OK.

- [ ] **Step 4: Sin commit.**

---

### Task 6: Verificación visual y entrega (controlador)

- [ ] **Step 1: Vista previa real.** Con un script temporal en el scratchpad (no se agrega al proyecto) que
  importe `htmlAviso` vía `npx tsx`, generar los 4 HTML con datos de ejemplo, abrirlos en Chrome a 600 px y
  a 360 px y tomar capturas. Las imágenes `cid:` no se ven en el archivo suelto: para la vista previa,
  reemplazar `cid:huella@sigcan` por un `data:image/png;base64,...` con el mismo PNG.
- [ ] **Step 2: Envío real (solo con autorización del usuario).** Desde la copia aislada, con el SMTP del
  `.env` de la copia (sin imprimirlo), enviar los 4 avisos a `mepotdf@gmail.com` llamando a `enviarCorreo`
  con `texto`, `html` y `ADJUNTO_HUELLA`. Pedir al usuario que confirme cómo se ven en Gmail (web y celular).
- [ ] **Step 3: Parche.** Generar `correos-html.patch` (diff de la copia contra `mejoras-tribunal`, incluyendo
  los archivos nuevos), aplicarlo a una copia limpia y verificar contenido idéntico.
- [ ] **Step 4: Instrucciones al usuario** (él ejecuta git):

```
git checkout -b diseno-correos
git apply <ruta>\correos-html.patch
npm test
npm run build
```
