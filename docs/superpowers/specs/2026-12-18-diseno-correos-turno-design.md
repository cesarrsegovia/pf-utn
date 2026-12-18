# Diseño de los correos de aviso de turno (F12)

**Fecha:** 2026-12-18 · **Rama:** `diseno-correos` (nueva, desde `mejoras-tribunal`; la crea y mergea el usuario) · **Estado:** aprobado

## Objetivo

Los cuatro avisos al vecino (confirmación, recordatorio, reprogramación y cancelación) se envían hoy como texto
plano. Se les da una versión HTML con la estética de SIGCAN, manteniendo el texto plano como alternativa.
El foco es el diseño: **no se agregan columnas, tablas ni migraciones**, y no cambia qué avisos se generan ni cuándo.

## Decisiones tomadas con el usuario

| Tema | Decisión |
|------|----------|
| Alcance | Los 4 tipos con la misma plantilla; cambia el color y algunos detalles por tipo. |
| Estilo | "Calendario": hoja de calendario con el día grande junto a los datos del turno. |
| Fecha anterior en la reprogramación | **No** se muestra (requeriría guardar datos nuevos). |
| Textos "llegar 10 min antes" y la línea de la cancelación | Se mantienen. |
| Botón "Agregar a mi calendario" | **Sí**, funcional (Google Calendar con fecha, hora y lugar cargados). |
| Botón "Cómo llegar" | **No**. |

## Diseño visual

Tarjeta de 560 px máx., centrada sobre fondo estepa (`#f3f5f4`), bordes de 12 px, tipografía de la plataforma.

1. **Línea de estado** (4 px) arriba de todo, en el color del tipo.
2. **Encabezado** petróleo `#16323f` (igual que la barra lateral): cuadro redondeado `#1f4253` con la huella
   `PawPrint` de lucide en calafate `#b9a2e6`, "SIGCAN" (Barlow Semi Condensed 700, blanco) y debajo
   "Zoonosis · Río Grande, Tierra del Fuego" (`#93acb7`). Una sola columna: no desborda en celular.
3. **Título:** rótulo "AVISO DE TURNO" en el color del tipo y título grande (Barlow 28 px).
4. **Saludo y texto** corto (ver tabla de textos).
5. **Recuadro** del color suave del tipo con:
   - **Hoja de calendario:** dos argollas, banda del mes (color del tipo), día en Barlow 46 px, día de semana y año.
   - **Detalles:** 🕘 hora (+ "llegar 10 min antes", salvo cancelación) · 📍 lugar · zona · 🐶 animal · servicio.
6. **Acción:** botón "📅 Agregar a mi calendario" (confirmación, recordatorio y reprogramación) o, en la
   cancelación, la línea "Puede solicitar un nuevo turno en Zoonosis o en el próximo operativo de su zona."
7. **Pie** petróleo: "Zoonosis – Municipio de Río Grande · Tierra del Fuego", "Castración y chipeo gratuitos
   de mascotas.", "Mensaje automático de SIGCAN: por favor no lo responda."

### Variaciones por tipo

| Tipo | Color / suave | Título | Texto | Detalle propio |
|------|---------------|--------|-------|----------------|
| confirmación | `#2f6b4f` / `#e3efe8` | Turno confirmado | Le confirmamos el turno de **{servicio}** de **{animal}**. Lo esperamos. | — |
| recordatorio | `#a86b12` / `#f7ecd9` | Su turno es mañana | Le recordamos el turno de **{servicio}** de **{animal}**. | Cinta "MAÑANA" sobre la hoja |
| reprogramación | `#2b5f8f` / `#e0ebf4` | Turno reprogramado | El turno de **{servicio}** de **{animal}** fue reprogramado. Estos son los nuevos datos. | — |
| cancelación | `#b23a32` / `#f6e1df` | Turno cancelado | El turno de **{servicio}** de **{animal}** fue cancelado. Motivo: {motivo}. | Hoja gris con el día tachado y sello "CANCELADO"; sin botón |

El saludo es "Hola {nombre del vecino}." y `{servicio}` va en minúscula (como en el texto actual).

### Tipografía

Se declara Google Fonts (`<link>` en el `<head>`) con Barlow Semi Condensed y Public Sans. Pilas de respaldo
para clientes que no cargan fuentes web (Gmail):

- Títulos: `'Barlow Semi Condensed','Roboto Condensed','Arial Narrow',sans-serif-condensed,'Segoe UI',Arial,sans-serif`
- Texto: `'Public Sans','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif`

### Compatibilidad

Maquetado con tablas y estilos en línea (sin clases, variables CSS ni SVG). La huella va como **PNG adjunto
embebido** (`cid:`), así se ve sin depender de un servidor público. Outlook de escritorio pierde bordes
redondeados y sombra; el diseño se mantiene.

## Arquitectura

### Datos: se arman al enviar, desde el turno

El texto plano guardado en `Notificacion.mensaje` no cambia y sigue siendo la parte `text/plain` del correo y lo
que muestra el listado de notificaciones. La versión HTML se arma **al enviar** con los datos actuales del turno:

- animal (nombre vía `nombreAnimal`), `tipo_solicitado`, `horario`, `motivo_cancelacion`;
- operativo (`fecha`, `lugar`) y su zona;
- nombre del vecino.

Esto es seguro porque los avisos desactualizados ya se anulan (`anularAvisosPendientes`) cuando el turno se
cancela, reprograma o completa. El motivo de la cancelación sale de `Turno.motivo_cancelacion` (lo completan
todas las vías de cancelación); si fuera nulo se muestra "no informado", igual que el texto plano.

Si un aviso no tiene turno con sus datos completos, se envía **solo el texto plano** (degradación, no error).

### Unidades

| Archivo | Responsabilidad |
|---------|-----------------|
| `src/lib/correo/plantilla.ts` (nuevo) | Funciones puras: `htmlAviso(tipo, datos)` arma el HTML completo; `escaparHtml()`; tabla de variaciones por tipo. Sin acceso a BD. |
| `src/lib/correo/calendario.ts` (nuevo) | `enlaceGoogleCalendar(datos)`: URL `https://calendar.google.com/calendar/render?action=TEMPLATE` con `text`, `dates` (inicio en UTC con `instanteLocal`, fin a los 60 min), `location` y `details`. |
| `src/lib/correo/huella.ts` (nuevo) | PNG de la huella en base64 (44×44 px, se muestra a 22 px) y el adjunto `cid` listo para Nodemailer. |
| `src/lib/mailer.ts` | `Correo` suma `html?` y `adjuntos?`; `enviarCorreo` los pasa a `sendMail`. |
| `src/services/notificaciones.ts` | `procesarPendientes` carga los turnos de las pendientes (consulta aparte, sin combinar con el bloqueo), arma `DatosAviso` y envía `texto` + `html` + adjunto. |

`DatosAviso` (tipo exportado por `plantilla.ts`): `vecino`, `animal`, `servicio`, `fecha` (YYYY-MM-DD),
`horario` (HH:MM), `lugar`, `zona`, `motivo?`.

### Evento de calendario

- Título: "Turno de {servicio} – {animal} (SIGCAN)".
- Inicio: fecha y hora del turno en `America/Argentina/Ushuaia`, convertido a UTC (`YYYYMMDDTHHMMSSZ`).
- Duración: 60 minutos (constante `MINUTOS_EVENTO_CALENDARIO` en `calendario.ts`; el sistema no define duración de turno).
- Lugar: "{lugar}, {zona}, Río Grande, Tierra del Fuego".
- Detalle: "Llegar 10 minutos antes. Zoonosis – Municipio de Río Grande."

## Seguridad

Todos los valores dinámicos (nombres, lugar, zona, motivo) se escapan antes de insertarse en el HTML; los
parámetros del enlace de calendario se codifican con `URLSearchParams`. El enlace no incluye datos del vecino.

## Pruebas

- `tests/lib/plantilla-correo.test.ts`: título, colores y texto de cada tipo; cinta "MAÑANA" solo en el
  recordatorio; botón de calendario en 3 tipos y no en la cancelación; motivo en la cancelación; escape de HTML
  (un motivo con `<script>` sale escapado); referencia `cid:` de la huella.
- `tests/lib/calendario-correo.test.ts`: URL con fechas en UTC correctas (09:30 local → 12:30Z) y fin a 60 min.
- `tests/services/notificaciones.test.ts`: `procesarPendientes` envía `html` y el adjunto junto al `texto`.
- Verificación manual: generar los 4 HTML con datos de ejemplo para revisarlos en el navegador y, con
  autorización del usuario, un envío real a `mepotdf@gmail.com` desde el entorno de prueba aislado.

## Fuera de alcance

Fecha anterior en la reprogramación, botón "Cómo llegar", nuevas columnas o migraciones, modo oscuro
específico, cambios en cuándo o a quién se envían los avisos, y en el texto plano guardado.
