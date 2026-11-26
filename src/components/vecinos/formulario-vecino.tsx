"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CampoFormulario } from "@/components/comunes/campo-formulario";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Input } from "@/components/ui/input";
import { llamarApi } from "@/lib/cliente-api";
import { mostrarErrorFormulario } from "@/lib/formularios";
import { esquemaVecino, type DatosVecino } from "@/schemas/vecinos";
import type { VecinoDto } from "@/services/vecinos";

/** Diálogo de alta/edición de vecino (F1). La zona es un número; null hasta que se elige. */
export function FormularioVecino({ vecino, onCerrar, onGuardado }: {
  vecino: VecinoDto | null;
  onCerrar: () => void;
  /** Recibe el vecino guardado (lo usa el alta rápida del dueño desde el formulario de animal). */
  onGuardado: (vecino: VecinoDto) => void;
}) {
  const { register, control, handleSubmit, setError, formState } = useForm<DatosVecino>({
    resolver: zodResolver(esquemaVecino),
    defaultValues: {
      nombre: vecino?.nombre ?? "",
      apellido: vecino?.apellido ?? "",
      dni: vecino?.dni ?? "",
      telefono: vecino?.telefono ?? "",
      email: vecino?.email ?? "",
      direccion: vecino?.direccion ?? "",
      // null hasta que se elige una zona (el esquema responde "Seleccione una zona").
      zona_id: vecino?.zona_id ?? (null as unknown as number),
    },
  });

  async function guardar(datos: DatosVecino) {
    try {
      const guardado = await llamarApi<VecinoDto>(vecino ? `/api/vecinos/${vecino.id}` : "/api/vecinos", {
        metodo: vecino ? "PUT" : "POST",
        cuerpo: datos,
      });
      toast.success(vecino ? "Vecino actualizado" : "Vecino registrado");
      onGuardado(guardado);
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo guardar el vecino");
    }
  }

  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo={vecino ? "Editar vecino" : "Nuevo vecino"}
      descripcion="El email es opcional; sin email el vecino no recibe notificaciones."
      idFormulario="formulario-vecino"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      {/* Ids con prefijo "vecino-": este formulario puede abrirse encima del de animal (alta rápida del dueño). */}
      <form id="formulario-vecino" onSubmit={handleSubmit(guardar)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <CampoFormulario id="vecino-nombre" etiqueta="Nombre" error={errores.nombre?.message}>
          <Input id="vecino-nombre" {...register("nombre")} />
        </CampoFormulario>
        <CampoFormulario id="vecino-apellido" etiqueta="Apellido" error={errores.apellido?.message}>
          <Input id="vecino-apellido" {...register("apellido")} />
        </CampoFormulario>
        <CampoFormulario id="vecino-dni" etiqueta="DNI (sin puntos)" error={errores.dni?.message}>
          <Input id="vecino-dni" inputMode="numeric" {...register("dni")} />
        </CampoFormulario>
        <CampoFormulario id="vecino-telefono" etiqueta="Teléfono" error={errores.telefono?.message}>
          <Input id="vecino-telefono" {...register("telefono")} />
        </CampoFormulario>
        <CampoFormulario id="vecino-email" etiqueta="Email (opcional)" error={errores.email?.message}>
          <Input id="vecino-email" type="email" {...register("email")} />
        </CampoFormulario>
        <CampoFormulario id="vecino-zona_id" etiqueta="Zona" error={errores.zona_id?.message}>
          <Controller
            control={control}
            name="zona_id"
            render={({ field }) => (
              <SelectOpciones
                id="vecino-zona_id"
                url="/api/zonas/opciones"
                valor={field.value}
                onCambiar={field.onChange}
                invalido={!!errores.zona_id}
              />
            )}
          />
        </CampoFormulario>
        <div className="sm:col-span-2">
          <CampoFormulario id="vecino-direccion" etiqueta="Dirección" error={errores.direccion?.message}>
            <Input id="vecino-direccion" {...register("direccion")} />
          </CampoFormulario>
        </div>
      </form>
    </FormularioDialogo>
  );
}
