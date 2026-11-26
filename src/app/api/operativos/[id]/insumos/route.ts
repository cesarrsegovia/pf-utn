import { NextResponse } from "next/server";
import { leerId, manejarApi, type ContextoId } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { insumosNecesariosOperativo } from "@/services/recetas";

/** GET /api/operativos/:id/insumos — insumos necesarios para los turnos activos, comparados con el stock. */
export const GET = manejarApi<ContextoId>(async (_request, { params }) => {
  await requerirSesion("operativos:ver");
  return NextResponse.json(await insumosNecesariosOperativo(await leerId(params)));
});
