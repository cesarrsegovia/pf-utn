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
