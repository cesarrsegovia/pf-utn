import { NextResponse } from "next/server";
import { manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { obtenerRecetas } from "@/services/recetas";

/** GET /api/insumos/receta — consumo por procedimiento (castración y chipeo). */
export const GET = manejarApi(async () => {
  await requerirSesion("insumos:ver");
  return NextResponse.json(await obtenerRecetas());
});
