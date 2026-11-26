import { NextResponse, type NextRequest } from "next/server";
import { leerParametros, manejarApi } from "@/lib/api";
import { requerirSesion } from "@/lib/sesion";
import { esquemaOpcionesInsumos } from "@/schemas/insumos";
import { opcionesInsumos } from "@/services/insumos";

/** GET /api/insumos/opciones[?todos=1] — insumos con stock (procedimientos) o todos (consumo por procedimiento). */
export const GET = manejarApi(async (request: NextRequest) => {
  await requerirSesion("insumos:ver");
  const { todos } = leerParametros(request, esquemaOpcionesInsumos);
  return NextResponse.json(await opcionesInsumos(todos === "1"));
});
