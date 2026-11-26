"use client";

import { useState } from "react";
import useSWR from "swr";
import { Pencil } from "lucide-react";
import { TablaDatos, type Columna } from "@/components/comunes/tabla-datos";
import { Button } from "@/components/ui/button";
import { formatearCantidad } from "@/lib/cantidades";
import { obtenerJson } from "@/lib/cliente-api";
import { TIPOS_RECETA, type TipoReceta } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import type { ItemRecetaDto, RecetasDto } from "@/lib/recetas";
import { FormularioReceta } from "./formulario-receta";

const COLUMNAS: Columna<ItemRecetaDto>[] = [
  { titulo: "Insumo", celda: (item) => item.insumo },
  { titulo: "Cantidad por procedimiento", celda: (item) => formatearCantidad(item.cantidad, item.unidad) },
];

/**
 * Consumo por procedimiento (revisión docente): qué insumos usa una castración y un chipeo.
 * Con estas cantidades se calculan los insumos necesarios de cada operativo. Lo edita el administrador.
 */
export function ConsumoProcedimientos({ puedeEditar }: { puedeEditar: boolean }) {
  const { data: recetas, mutate } = useSWR<RecetasDto>("/api/insumos/receta", obtenerJson);
  const [editando, setEditando] = useState<TipoReceta | null>(null);

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">Consumo por procedimiento</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Insumos que usa cada procedimiento. «Castración y chipeo» suma ambos. Un operativo no se puede iniciar si el stock no
        alcanza para sus turnos.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        {TIPOS_RECETA.map((tipo) => (
          <div key={tipo}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">{ETIQUETAS_TIPO_PROCEDIMIENTO[tipo]}</h3>
              {puedeEditar && (
                <Button variant="outline" size="sm" onClick={() => setEditando(tipo)}>
                  <Pencil /> Editar
                </Button>
              )}
            </div>
            <TablaDatos
              columnas={COLUMNAS}
              filas={recetas?.[tipo]}
              claveFila={(item) => item.insumo_id}
              cargando={!recetas}
              mensajeVacio="Sin insumos cargados"
            />
          </div>
        ))}
      </div>

      {editando && recetas && (
        <FormularioReceta
          tipo={editando}
          items={recetas[editando]}
          onCerrar={() => setEditando(null)}
          onGuardado={async () => {
            setEditando(null);
            await mutate();
          }}
        />
      )}
    </section>
  );
}
