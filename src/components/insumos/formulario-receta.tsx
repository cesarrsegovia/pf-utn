"use client";

import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { llamarApi } from "@/lib/cliente-api";
import type { TipoReceta } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import { mostrarErrorFormulario } from "@/lib/formularios";
import type { ItemRecetaDto } from "@/lib/recetas";
import { esquemaReceta, type DatosReceta } from "@/schemas/insumos";

/**
 * Edición del consumo de un procedimiento simple (solo administrador): filas de insumo y
 * cantidad. Se ofrecen todos los insumos, aunque hoy no tengan stock.
 */
export function FormularioReceta({ tipo, items, onCerrar, onGuardado }: {
  tipo: TipoReceta;
  items: ItemRecetaDto[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { register, control, handleSubmit, setError, formState } = useForm<DatosReceta>({
    resolver: zodResolver(esquemaReceta),
    defaultValues: { items: items.map((item) => ({ insumo_id: item.insumo_id, cantidad: Number(item.cantidad) })) },
  });
  const filas = useFieldArray({ control, name: "items" });
  const procedimiento = ETIQUETAS_TIPO_PROCEDIMIENTO[tipo];

  async function guardar(datos: DatosReceta) {
    try {
      await llamarApi(`/api/insumos/receta/${tipo}`, { metodo: "PUT", cuerpo: datos });
      toast.success(`Consumo de «${procedimiento}» actualizado`);
      onGuardado();
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo guardar el consumo");
    }
  }

  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo={`Consumo de «${procedimiento}»`}
      descripcion="Insumos y cantidades que usa cada procedimiento. Con ellos se calcula lo necesario para cada operativo y se precarga el registro del procedimiento."
      idFormulario="formulario-receta"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      <form id="formulario-receta" onSubmit={handleSubmit(guardar)} className="grid gap-2" noValidate>
        {filas.fields.length === 0 && (
          <p className="text-sm text-muted-foreground">Sin insumos. Agregue los que usa el procedimiento.</p>
        )}
        {filas.fields.map((campo, indice) => (
          <div key={campo.id} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-start gap-2">
            <div className="grid gap-1">
              <Controller
                control={control}
                name={`items.${indice}.insumo_id`}
                render={({ field }) => (
                  <SelectOpciones
                    id={`receta-insumo-${indice}`}
                    url="/api/insumos/opciones?todos=1"
                    valor={field.value}
                    onCambiar={field.onChange}
                    placeholder="Insumo…"
                    invalido={!!errores.items?.[indice]?.insumo_id}
                  />
                )}
              />
              {errores.items?.[indice]?.insumo_id && (
                <p className="text-sm text-destructive" role="alert">{errores.items[indice]?.insumo_id?.message}</p>
              )}
            </div>
            <div className="grid gap-1">
              <Input
                type="number"
                step="0.01"
                min={0}
                aria-label="Cantidad"
                placeholder="Cantidad"
                {...register(`items.${indice}.cantidad`, { valueAsNumber: true })}
              />
              {errores.items?.[indice]?.cantidad && (
                <p className="text-sm text-destructive" role="alert">{errores.items[indice]?.cantidad?.message}</p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Quitar insumo"
              title="Quitar insumo"
              onClick={() => filas.remove(indice)}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {(errores.items?.message ?? errores.items?.root?.message) && (
          <p className="text-sm text-destructive" role="alert">{errores.items?.message ?? errores.items?.root?.message}</p>
        )}
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => filas.append({ insumo_id: null as unknown as number, cantidad: undefined as unknown as number })}
        >
          <Plus /> Agregar insumo
        </Button>
      </form>
    </FormularioDialogo>
  );
}
