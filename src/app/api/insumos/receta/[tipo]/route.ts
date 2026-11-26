import { NextResponse } from "next/server";
import { leerCuerpo, manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { esquemaReceta, esquemaTipoReceta } from "@/schemas/insumos";
import { reemplazarReceta } from "@/services/recetas";

/** Contexto de la ruta con el parámetro dinámico `[tipo]` (en Next.js 16 llega como Promise). */
type ContextoTipo = { params: Promise<{ tipo: string }> };

/** PUT /api/insumos/receta/:tipo — reemplaza el consumo de castración o chipeo (solo administrador). */
export const PUT = manejarApi<ContextoTipo>(async (request, { params }) => {
  await requerirSesion("insumos:receta");
  const tipo = esquemaTipoReceta.parse((await params).tipo);
  const datos = await leerCuerpo(request, esquemaReceta);
  return NextResponse.json(await reemplazarReceta(tipo, datos));
});
