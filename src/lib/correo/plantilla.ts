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
const ESTILOS_AVISO: Record<TipoNotificacion, EstiloAviso> = {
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
  <!-- Línea de estado del aviso (fila propia: Outlook ignora la altura de un div) -->
  <tr><td height="4" style="height:4px;font-size:0;line-height:0;mso-line-height-rule:exactly;background:${estilo.color};">&nbsp;</td></tr>
  <tr><td style="background:${PETROLEO};padding:0;">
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
  // Argollas: las dos anillas de la hoja, arriba del borde.
  const argolla = `<span style="display:inline-block;width:6px;height:12px;border-radius:3px;background:${TINTA};margin:0 14px;vertical-align:bottom;"></span>`;
  // Cinta: etiqueta sobre la hoja (solo el recordatorio la define, "MAÑANA").
  const cinta = estilo.cinta
    ? `<tr><td style="padding-bottom:6px;"><span style="display:inline-block;padding:2px 10px;border-radius:999px;background:${estilo.color};color:#ffffff;font-size:10px;font-weight:700;letter-spacing:1.5px;">${estilo.cinta}</span></td></tr>`
    : "";
  // Sello "CANCELADO" bajo la hoja; con él, el mes y el día pasan a gris para verse inactivos.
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
  // Un motivo ausente o vacío se informa como "no informado" (igual que en el texto plano).
  const motivo = escaparHtml(datos.motivo || "no informado");
  const lugar = escaparHtml(datos.lugar);
  const zona = escaparHtml(datos.zona);
  const hora = `${escaparHtml(horaCorta(datos.horario))} h`;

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
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FONDO};">
<tr><td align="center" style="padding:20px 10px;">
<!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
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
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}
