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
