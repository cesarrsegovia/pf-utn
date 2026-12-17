import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MOTIVOS_CANCELACION } from "@/lib/constantes";
import { Notificacion, Operativo, sequelize, Turno } from "@/lib/db";
import { hoyLocal, sumarDias } from "@/lib/fechas";
import type { DatosOperativo } from "@/schemas/operativos";
import { opcionesAnimales } from "@/services/animales";
import {
  actualizarOperativo, asignarPersonal, cambiarEstadoOperativo, cancelarOperativo, crearOperativo,
  listarOperativos, opcionesOperativos, quitarPersonal,
} from "@/services/operativos";
import { opcionesPersonal } from "@/services/personal";
import { crearInsumo, registrarMovimiento } from "@/services/insumos";
import { reemplazarReceta } from "@/services/recetas";
import { confirmarTurno } from "@/services/turnos";
import { reiniciarDatos } from "../helpers/bd";
import {
  adminSemilla, crearAnimalPrueba, crearOperativoPrueba, crearPersonalPrueba, crearTurnoPrueba,
  crearVecinoPrueba, zonaSemilla,
} from "../helpers/fabricas";

beforeEach(reiniciarDatos);
afterAll(() => sequelize.close());

/** Datos válidos de un operativo a 7 días en la zona Centro. */
async function datosOperativo(cambios: Partial<DatosOperativo> = {}): Promise<DatosOperativo> {
  return {
    fecha: sumarDias(hoyLocal(), 7),
    hora_inicio: "09:00",
    hora_fin: "13:00",
    lugar: "SUM municipal",
    cupo_maximo: 10,
    zona_id: (await zonaSemilla()).id,
    ...cambios,
  };
}

/** Crea un turno de un animal nuevo con tutor en el operativo indicado. */
async function turnoEn(operativoId: number, estado: Parameters<typeof crearTurnoPrueba>[2] = "pendiente") {
  return crearTurnoPrueba((await crearAnimalPrueba()).id, operativoId, estado);
}

describe("alta, listado y edición (F4)", () => {
  it("crea un operativo programado con su cupo disponible", async () => {
    const operativo = await crearOperativo(await datosOperativo());
    expect(operativo).toMatchObject({
      estado: "programado", hora_inicio: "09:00", hora_fin: "13:00", cupo_maximo: 10,
      ocupados: 0, disponibles: 10, zona: "Centro", personal: [],
    });
  });

  it("rechaza fechas pasadas", async () => {
    await expect(crearOperativo(await datosOperativo({ fecha: sumarDias(hoyLocal(), -1) }))).rejects.toMatchObject({
      campos: { fecha: "La fecha y hora de inicio deben ser futuras" },
    });
  });

  it("calcula el cupo ocupado sin contar los turnos cancelados", async () => {
    const operativo = await crearOperativoPrueba();
    await turnoEn(operativo.id, "pendiente");
    await turnoEn(operativo.id, "cancelado");
    const { filas } = await listarOperativos({ pagina: 1, tamanio: 10, busqueda: "", periodo: "proximos" });
    expect(filas).toEqual([expect.objectContaining({ id: operativo.id, ocupados: 1, disponibles: 19 })]);
    expect(await opcionesOperativos()).toEqual([expect.objectContaining({ id: operativo.id })]);
  });

  it("no deja el cupo por debajo de los turnos ocupados", async () => {
    const operativo = await crearOperativoPrueba();
    await turnoEn(operativo.id);
    await turnoEn(operativo.id);
    await expect(
      actualizarOperativo(operativo.id, await datosOperativo({ fecha: operativo.fecha, cupo_maximo: 1 })),
    ).rejects.toMatchObject({ campos: { cupo_maximo: "No puede ser menor a los 2 turnos ya asignados" } });
  });

  it("si cambia la fecha avisa la reprogramación y recalcula los recordatorios", async () => {
    const operativo = await crearOperativoPrueba();
    const turno = await turnoEn(operativo.id);
    await confirmarTurno(turno.id);

    await actualizarOperativo(operativo.id, await datosOperativo({ fecha: sumarDias(hoyLocal(), 8), cupo_maximo: 20 }));
    const notificaciones = await Notificacion.findAll({ where: { turno_id: turno.id }, order: [["id", "ASC"]] });
    expect(notificaciones.map((n) => [n.tipo, n.estado_envio])).toEqual([
      ["confirmacion", "anulado"],
      ["recordatorio", "anulado"],
      ["reprogramacion", "pendiente"],
      ["recordatorio", "pendiente"],
    ]);
  });

  it("rechaza un horario que deja turnos afuera y la edición de operativos realizados", async () => {
    const operativo = await crearOperativoPrueba();
    await turnoEn(operativo.id); // turno a las 09:30
    await expect(
      actualizarOperativo(operativo.id, await datosOperativo({ fecha: operativo.fecha, hora_inicio: "10:00", cupo_maximo: 20 })),
    ).rejects.toThrow("1 turno quedaría fuera del nuevo horario");

    await operativo.update({ estado: "realizado" });
    await expect(actualizarOperativo(operativo.id, await datosOperativo({ fecha: operativo.fecha }))).rejects.toThrow(
      "No se puede editar un operativo realizado",
    );
  });
});

describe("personal asignado", () => {
  it("asigna y quita personal activo, sin repetir", async () => {
    const operativo = await crearOperativoPrueba();
    const veterinario = await crearPersonalPrueba();

    const detalle = await asignarPersonal(operativo.id, { veterinario_id: veterinario.id });
    expect(detalle.personal).toEqual([expect.objectContaining({ id: veterinario.id, tipo: "veterinario" })]);
    await expect(asignarPersonal(operativo.id, { veterinario_id: veterinario.id })).rejects.toMatchObject({
      campos: { veterinario_id: "Ya está asignado a este operativo" },
    });
    expect((await quitarPersonal(operativo.id, { veterinario_id: veterinario.id })).personal).toEqual([]);
  });

  it("rechaza personal inactivo y lo excluye de las opciones", async () => {
    const operativo = await crearOperativoPrueba();
    const inactivo = await crearPersonalPrueba({ activo: false });
    await expect(asignarPersonal(operativo.id, { veterinario_id: inactivo.id })).rejects.toMatchObject({
      campos: { veterinario_id: "Solo se puede asignar personal activo" },
    });
    expect(await opcionesPersonal()).toEqual([]);
  });

  it("rechaza la superposición horaria el mismo día; las franjas contiguas se permiten", async () => {
    const veterinario = await crearPersonalPrueba();
    const manana = await crearOperativoPrueba(); // 09:00 a 13:00
    const superpuesto = await crearOperativoPrueba(); // misma franja y día
    await asignarPersonal(manana.id, { veterinario_id: veterinario.id });
    await expect(asignarPersonal(superpuesto.id, { veterinario_id: veterinario.id })).rejects.toThrow(
      "ya está asignado a otro operativo",
    );

    await superpuesto.update({ hora_inicio: "13:00", hora_fin: "15:00" });
    await expect(asignarPersonal(superpuesto.id, { veterinario_id: veterinario.id })).resolves.toBeDefined();
  });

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
});

describe("cancelación (F4)", () => {
  it("exige 48 h de anticipación salvo fuerza mayor", async () => {
    const admin = await adminSemilla();
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 1 });
    await expect(
      cancelarOperativo(operativo.id, { motivo: "Lluvia", fuerza_mayor: false }, admin.id),
    ).rejects.toThrow("Faltan menos de 48 h");
    await expect(
      cancelarOperativo(operativo.id, { motivo: "Temporal de nieve: rutas cortadas", fuerza_mayor: true }, admin.id),
    ).resolves.toEqual({ turnosCancelados: 0 });
  });

  it("con más de 48 h no requiere fuerza mayor", async () => {
    const admin = await adminSemilla();
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 3 });
    await expect(
      cancelarOperativo(operativo.id, { motivo: "Reasignación de personal", fuerza_mayor: false }, admin.id),
    ).resolves.toEqual({ turnosCancelados: 0 });
  });

  it("no cancela un operativo que ya comenzó ni uno en curso", async () => {
    const admin = await adminSemilla();
    const ayer = await crearOperativoPrueba({ diasDesdeHoy: -1 });
    await expect(cancelarOperativo(ayer.id, { motivo: "Tarde", fuerza_mayor: true }, admin.id)).rejects.toThrow(
      "El operativo ya comenzó",
    );
    const enCurso = await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "en_curso" });
    await expect(cancelarOperativo(enCurso.id, { motivo: "Tarde", fuerza_mayor: true }, admin.id)).rejects.toThrow(
      "No se puede cancelar un operativo en curso",
    );
  });

  it("cancela en cascada los turnos activos, anula recordatorios y avisa a los vecinos con correo", async () => {
    const admin = await adminSemilla();
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 5 });
    const confirmado = await turnoEn(operativo.id);
    await confirmarTurno(confirmado.id);
    await turnoEn(operativo.id);
    await crearTurnoPrueba((await crearAnimalPrueba({ vecinoId: null })).id, operativo.id); // callejero: sin aviso

    const resultado = await cancelarOperativo(operativo.id, { motivo: "Falta de insumos", fuerza_mayor: false }, admin.id);
    expect(resultado).toEqual({ turnosCancelados: 3 });

    await operativo.reload();
    expect(operativo.estado).toBe("cancelado");
    expect(operativo.motivo_cancelacion).toBe("Falta de insumos");
    expect(operativo.usuario_cancelacion_id).toBe(admin.id);
    expect(operativo.fecha_cancelacion).not.toBeNull();

    const turnos = await Turno.findAll({ where: { operativo_id: operativo.id } });
    expect(turnos.map((t) => [t.estado, t.motivo_cancelacion])).toEqual(
      Array(3).fill(["cancelado", MOTIVOS_CANCELACION.operativoCancelado]),
    );
    expect(await Notificacion.count({ where: { tipo: "recordatorio", estado_envio: "pendiente" } })).toBe(0);
    expect(await Notificacion.count({ where: { tipo: "cancelacion" } })).toBe(2);
  });
});

describe("cambios de estado", () => {
  it("solo inicia el operativo el día programado", async () => {
    const futuro = await crearOperativoPrueba({ diasDesdeHoy: 7 });
    await expect(cambiarEstadoOperativo(futuro.id, { estado: "en_curso" })).rejects.toThrow(
      "solo se puede iniciar el día programado",
    );
    const deHoy = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    await expect(cambiarEstadoOperativo(deHoy.id, { estado: "en_curso" })).resolves.toEqual({ turnosCancelados: 0 });
    await expect(cambiarEstadoOperativo(deHoy.id, { estado: "en_curso" })).rejects.toThrow(
      "Solo se puede iniciar un operativo programado",
    );
  });

  it("al finalizar cancela con 'No se presentó' los turnos que siguen activos, sin enviar avisos", async () => {
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "en_curso" });
    const ausente = await turnoEn(operativo.id, "confirmado");
    const atendido = await turnoEn(operativo.id, "completado");

    expect(await cambiarEstadoOperativo(operativo.id, { estado: "realizado" })).toEqual({ turnosCancelados: 1 });
    await ausente.reload();
    expect([ausente.estado, ausente.motivo_cancelacion]).toEqual(["cancelado", MOTIVOS_CANCELACION.noSePresento]);
    await atendido.reload();
    expect(atendido.estado).toBe("completado");
    expect(await Notificacion.count()).toBe(0);
  });
});

describe("opciones para el formulario de turnos", () => {
  it("ofrece animales sin tutor o con tutor activo", async () => {
    const callejero = await crearAnimalPrueba({ vecinoId: null });
    const conTutor = await crearAnimalPrueba();
    await crearAnimalPrueba({ vecinoId: (await crearVecinoPrueba({ activo: false })).id });
    const ids = (await opcionesAnimales()).map((opcion) => opcion.id).sort((a, b) => a - b);
    expect(ids).toEqual([callejero.id, conTutor.id].sort((a, b) => a - b));
  });

  it("no ofrece animales con un turno activo ni los ya castrados y chipeados", async () => {
    const disponible = await crearAnimalPrueba();
    const conTurnoActivo = await crearAnimalPrueba();
    await crearTurnoPrueba(conTurnoActivo.id, (await crearOperativoPrueba()).id, "confirmado");
    const conTurnoCancelado = await crearAnimalPrueba();
    await crearTurnoPrueba(conTurnoCancelado.id, (await crearOperativoPrueba()).id, "cancelado");
    const completo = await crearAnimalPrueba({ numeroChip: "985112000000555" });
    await completo.update({ castrado: true });
    const soloCastrado = await crearAnimalPrueba();
    await soloCastrado.update({ castrado: true });

    const ids = (await opcionesAnimales()).map((opcion) => opcion.id).sort((a, b) => a - b);
    expect(ids).toEqual([disponible.id, conTurnoCancelado.id, soloCastrado.id].sort((a, b) => a - b));
  });
});

describe("estados con control de insumos (revisión docente)", () => {
  /** Operativo de hoy con un turno confirmado de castración; la receta pide 1 paquete de gasas. */
  async function operativoConReceta(stockGasas: number, minimoGasas = 0) {
    const admin = await adminSemilla();
    const gasas = await crearInsumo(
      { nombre: "Gasas", unidad: "paquetes", stock_minimo: minimoGasas, stock_inicial: stockGasas },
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

  it("si falta stock y además queda bajo el mínimo, el mensaje informa ambas condiciones", async () => {
    const { operativo } = await operativoConReceta(0, 3);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).rejects.toThrow(
      "faltan 1,00 paquetes de Gasas. Además, el stock debe superar el mínimo: Gasas",
    );
  });

  it("bloquea el inicio si el stock alcanza para los turnos pero está por debajo o justo en el mínimo", async () => {
    const { operativo, gasas, admin } = await operativoConReceta(2, 3);
    const iniciar = () => cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await expect(iniciar()).rejects.toThrow("Reabastezca los insumos para iniciar el operativo: Gasas");
    await registrarMovimiento(gasas.id, { tipo: "ingreso", cantidad: 1, motivo: "Reposición parcial" }, admin.id);
    await expect(iniciar()).rejects.toThrow("El stock debe superar el mínimo");
    expect((await Operativo.findByPk(operativo.id))?.estado).toBe("programado");
    await registrarMovimiento(gasas.id, { tipo: "ingreso", cantidad: 1, motivo: "Reposición suficiente" }, admin.id);
    await expect(iniciar()).resolves.toEqual({ turnosCancelados: 0 });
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
    const { operativo, turno, gasas, admin } = await operativoConReceta(1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await registrarMovimiento(gasas.id, { tipo: "egreso", cantidad: 1, motivo: "Uso en guardia" }, admin.id);
    expect(await cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).toEqual({ turnosCancelados: 1 });
    await turno.reload();
    expect([turno.estado, turno.motivo_cancelacion]).toEqual(["cancelado", MOTIVOS_CANCELACION.faltaInsumos]);
    expect((await Operativo.findByPk(operativo.id))!.estado).toBe("suspendido");
    const avisos = await Notificacion.findAll({ where: { turno_id: turno.id } });
    expect(avisos.map((aviso) => aviso.tipo)).toEqual(["cancelacion"]);
    expect(avisos[0].mensaje).toContain(MOTIVOS_CANCELACION.faltaInsumos);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).rejects.toThrow(
      "Solo se puede suspender un operativo en curso o pausado",
    );
  });

  it("no se suspende por falta de insumos si el stock alcanza", async () => {
    const { operativo, turno } = await operativoConReceta(1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).rejects.toThrow(
      "el stock alcanza para los turnos que quedan",
    );
    await turno.reload();
    expect(turno.estado).toBe("confirmado");
    expect((await Operativo.findByPk(operativo.id))!.estado).toBe("en_curso");
  });

  it("se puede suspender un operativo pausado que no puede reanudarse por el stock mínimo", async () => {
    const { operativo, gasas, admin } = await operativoConReceta(3, 1);
    await cambiarEstadoOperativo(operativo.id, { estado: "en_curso" });
    await registrarMovimiento(gasas.id, { tipo: "egreso", cantidad: 2, motivo: "Uso en guardia" }, admin.id);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).rejects.toThrow("el stock alcanza");
    await cambiarEstadoOperativo(operativo.id, { estado: "pausado" });
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "suspendido" })).resolves.toEqual({ turnosCancelados: 1 });
  });

  it("un operativo sin turnos tampoco inicia con un insumo de la receta en el mínimo o por debajo", async () => {
    const admin = await adminSemilla();
    const gasas = await crearInsumo({ nombre: "Gasas", unidad: "paquetes", stock_minimo: 20, stock_inicial: 10 }, admin.id);
    await reemplazarReceta("castracion", { items: [{ insumo_id: gasas.id, cantidad: 1 }] });
    const operativo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).rejects.toThrow(
      "Reabastezca los insumos para iniciar el operativo: Gasas",
    );
    await registrarMovimiento(gasas.id, { tipo: "ingreso", cantidad: 11, motivo: "Reposición" }, admin.id);
    await expect(cambiarEstadoOperativo(operativo.id, { estado: "en_curso" })).resolves.toEqual({ turnosCancelados: 0 });
  });

  it("el stock se comparte: cuenta los turnos de los demás operativos en curso", async () => {
    const { operativo: primero } = await operativoConReceta(1);
    await cambiarEstadoOperativo(primero.id, { estado: "en_curso" });
    // El único paquete de gasas ya está comprometido por el turno del primer operativo.
    const segundo = await crearOperativoPrueba({ diasDesdeHoy: 0 });
    await turnoEn(segundo.id, "confirmado");
    await expect(cambiarEstadoOperativo(segundo.id, { estado: "en_curso" })).rejects.toThrow(
      "No hay insumos suficientes para iniciar el operativo: faltan 1,00 paquetes de Gasas",
    );
  });

  it("las opciones de turnos incluyen los operativos en curso, no los pausados", async () => {
    const programado = await crearOperativoPrueba();
    const enCurso = await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "en_curso" });
    await crearOperativoPrueba({ diasDesdeHoy: 0, estado: "pausado" });
    expect((await opcionesOperativos()).map((opcion) => opcion.id)).toEqual([enCurso.id, programado.id]);
  });
});
