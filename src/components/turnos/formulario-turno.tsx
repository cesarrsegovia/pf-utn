"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import useSWR, { useSWRConfig } from "swr";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormularioAnimal } from "@/components/animales/formulario-animal";
import { CampoFormulario } from "@/components/comunes/campo-formulario";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { llamarApi, obtenerJson } from "@/lib/cliente-api";
import { TIPOS_PROCEDIMIENTO, tiposPendientes } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import { horaLocalActual } from "@/lib/fechas";
import { mostrarErrorFormulario } from "@/lib/formularios";
import { esquemaSolicitarTurno, type DatosSolicitarTurno } from "@/schemas/turnos";
import type { AnimalDto } from "@/services/animales";

/** Animales que pueden pedir turno (la misma clave que usa el selector, para refrescarlo). */
const URL_ANIMALES = "/api/animales/opciones";

/**
 * Diálogo de solicitud de turno (F3). Desde el detalle de un operativo llega preseleccionado.
 * Con el operativo en curso (vecino que se acerca sin turno; revisión docente) el horario se
 * precarga con la hora actual y el turno queda confirmado. El animal, y su dueño, se pueden
 * dar de alta sin salir ("Nuevo animal"). Solo se ofrecen los procedimientos que le faltan.
 */
export function FormularioTurno({ operativoId, enCurso = false, onCerrar, onGuardado }: {
  operativoId?: number;
  /** El operativo preseleccionado está en curso. */
  enCurso?: boolean;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { register, control, handleSubmit, setError, setValue, getValues, formState } = useForm<DatosSolicitarTurno>({
    resolver: zodResolver(esquemaSolicitarTurno),
    defaultValues: {
      // null hasta que se elige (el esquema responde "Seleccione …").
      animal_id: null as unknown as number,
      operativo_id: operativoId ?? (null as unknown as number),
      horario: enCurso ? horaLocalActual() : "",
      tipo_solicitado: "castracion_y_chipeo",
    },
  });
  const { mutate } = useSWRConfig();
  const [nuevoAnimal, setNuevoAnimal] = useState(false);
  // Con el operativo en curso, el horario sigue a la hora actual hasta que el usuario lo cambie a mano.
  const [horarioEditado, setHorarioEditado] = useState(false);

  /**
   * Hora del turno sin turno previo: si no se editó, se toma la actual en cada momento clave
   * (al volver del alta rápida y al guardar), porque cargar dueño y animal puede llevar más
   * que la tolerancia del servidor y la hora precargada al abrir quedaría vencida.
   */
  function horarioVigente(horario: string): string {
    if (!enCurso || horarioEditado) return horario;
    const ahora = horaLocalActual();
    setValue("horario", ahora);
    return ahora;
  }

  // El animal elegido define qué procedimientos se le pueden solicitar.
  const animalId = useWatch({ control, name: "animal_id" });
  const { data: animal } = useSWR<AnimalDto>(animalId ? `/api/animales/${animalId}` : null, obtenerJson);
  const tipos = animal ? tiposPendientes(animal) : [...TIPOS_PROCEDIMIENTO];

  // Si el procedimiento elegido ya no corresponde al animal, se pasa al primero disponible.
  useEffect(() => {
    if (!animal) return;
    const pendientes = tiposPendientes(animal);
    if (pendientes.length > 0 && !pendientes.includes(getValues("tipo_solicitado"))) {
      setValue("tipo_solicitado", pendientes[0]);
    }
  }, [animal, getValues, setValue]);

  async function guardar(datos: DatosSolicitarTurno) {
    try {
      await llamarApi("/api/turnos", { metodo: "POST", cuerpo: { ...datos, horario: horarioVigente(datos.horario) } });
      toast.success(
        enCurso ? "Turno confirmado: el animal ya puede ser atendido" : "Turno solicitado: queda pendiente de confirmación",
      );
      onGuardado();
    } catch (error) {
      mostrarErrorFormulario(error, setError, "No se pudo solicitar el turno");
    }
  }

  /** Alta rápida: el animal nuevo queda elegido en el formulario. */
  async function animalCreado(creado: AnimalDto) {
    setNuevoAnimal(false);
    horarioVigente(getValues("horario"));
    await mutate(URL_ANIMALES);
    setValue("animal_id", creado.id, { shouldValidate: true });
  }

  const errores = formState.errors;
  return (
    <FormularioDialogo
      titulo="Nuevo turno"
      descripcion={
        enCurso
          ? "Operativo en curso: el turno queda confirmado para ahora. Si el animal o su dueño no están registrados, agréguelos con «Nuevo animal»."
          : "Solo se listan los animales sin tutor o con tutor activo y los operativos que admiten turnos."
      }
      idFormulario="formulario-turno"
      enviando={formState.isSubmitting}
      amplio
      onCerrar={onCerrar}
    >
      <form id="formulario-turno" onSubmit={handleSubmit(guardar)} className="grid gap-4" noValidate>
        <CampoFormulario id="animal_id" etiqueta="Animal" error={errores.animal_id?.message}>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Controller
                control={control}
                name="animal_id"
                render={({ field }) => (
                  <SelectOpciones
                    id="animal_id"
                    url={URL_ANIMALES}
                    valor={field.value}
                    onCambiar={field.onChange}
                    invalido={!!errores.animal_id}
                  />
                )}
              />
            </div>
            <Button type="button" variant="outline" onClick={() => setNuevoAnimal(true)}>
              <Plus /> Nuevo animal
            </Button>
          </div>
        </CampoFormulario>
        <CampoFormulario id="operativo_id" etiqueta="Operativo" error={errores.operativo_id?.message}>
          <Controller
            control={control}
            name="operativo_id"
            render={({ field }) => (
              <SelectOpciones
                id="operativo_id"
                url="/api/operativos/opciones"
                valor={field.value}
                onCambiar={field.onChange}
                invalido={!!errores.operativo_id}
              />
            )}
          />
        </CampoFormulario>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoFormulario id="horario" etiqueta="Horario" error={errores.horario?.message}>
            <Input
              id="horario"
              type="time"
              {...register("horario", { onChange: () => setHorarioEditado(true) })}
            />
          </CampoFormulario>
          <CampoFormulario id="tipo_solicitado" etiqueta="Procedimiento" error={errores.tipo_solicitado?.message}>
            <NativeSelect id="tipo_solicitado" className="w-full" {...register("tipo_solicitado")}>
              {tipos.map((tipo) => (
                <NativeSelectOption key={tipo} value={tipo}>{ETIQUETAS_TIPO_PROCEDIMIENTO[tipo]}</NativeSelectOption>
              ))}
            </NativeSelect>
          </CampoFormulario>
        </div>
        {animal && tipos.length === 0 && (
          <p className="text-sm text-destructive" role="alert">
            El animal ya está castrado y chipeado: no queda procedimiento por solicitar.
          </p>
        )}
      </form>
      {/* Alta rápida anidada: fuera del <form> para que su envío no dispare el del turno. */}
      {nuevoAnimal && <FormularioAnimal animal={null} onCerrar={() => setNuevoAnimal(false)} onGuardado={animalCreado} />}
    </FormularioDialogo>
  );
}
