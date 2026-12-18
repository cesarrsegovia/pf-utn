import { describe, expect, it } from "vitest";
import { ADJUNTO_HUELLA, CID_HUELLA } from "@/lib/correo/huella";
import { escaparHtml, htmlAviso, type DatosAviso } from "@/lib/correo/plantilla";

describe("huella de SIGCAN (adjunto embebido)", () => {
  it("es un PNG con el cid que referencia la plantilla", () => {
    expect(CID_HUELLA).toBe("huella@sigcan");
    expect(ADJUNTO_HUELLA).toMatchObject({ nombre: "sigcan-huella.png", tipo: "image/png", cid: CID_HUELLA });
    // Firma de los archivos PNG: 89 50 4E 47.
    expect([...ADJUNTO_HUELLA.contenido.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});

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
    expect(html).not.toContain("MAÑANA");
    expect(html).toContain("#2b5f8f");
    expect(html).toContain("El turno de <strong>castración</strong> de <strong>Firulais</strong> fue reprogramado. Estos son los nuevos datos.");
    expect(html).toContain("Agregar a mi calendario");
  });

  it("cancelación: motivo, día tachado, sello y sin botón ni 'llegar antes'", () => {
    const html = htmlAviso("cancelacion", { ...DATOS, motivo: "falta de insumos" });
    expect(html).toContain("Turno cancelado");
    expect(html).not.toContain("MAÑANA");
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
