"use client";

import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import useSWR from "swr";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AreaTexto } from "@/components/comunes/area-texto";
import { CampoFormulario } from "@/components/comunes/campo-formulario";
import { ConfirmarDialogo } from "@/components/comunes/confirmar-dialogo";
import { FormularioDialogo } from "@/components/comunes/formulario-dialogo";
import { SelectOpciones } from "@/components/comunes/select-opciones";
import { Button } from "@/components/ui/button";
import { InputChip } from "@/components/comunes/input-chip";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { mensajeMaximoInsumo } from "@/lib/cantidades";
import { llamarApi, obtenerJson } from "@/lib/cliente-api";
import { incluyeChipeo, TIPOS_PROCEDIMIENTO, tipoIncluido } from "@/lib/constantes";
import { ETIQUETAS_TIPO_PROCEDIMIENTO } from "@/lib/etiquetas";
import { mostrarErrorFormulario } from "@/lib/formularios";
import { esInsumoMicrochip, insumosDeReceta, itemsDeRecetas, textoAvisoStock, type RecetasDto } from "@/lib/recetas";
import { esquemaProcedimiento, type DatosProcedimiento } from "@/schemas/procedimientos";
import type { OpcionInsumo } from "@/services/insumos";
import type { ProcedimientoDto } from "@/services/procedimientos";
import type { TurnoDto } from "@/services/turnos";

/**
 * Registro de procedimiento (F7). Solo ofrece los tipos incluidos en lo solicitado, pide el
 * chip si corresponde y una lista de insumos usados, precargada con el consumo por procedimiento.
 * Antes de enviar pide confirmación, porque la operación no se puede deshacer.
 */
export function FormularioProcedimiento({ turno, onCerrar, onGuardado }: {
  turno: TurnoDto;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { register, control, handleSubmit, setError, setValue, formState } = useForm<DatosProcedimiento>({
    resolver: zodResolver(esquemaProcedimiento),
    defaultValues: {
      turno_id: turno.id,
      tipo: turno.tipo_solicitado,
      numero_chip_colocado: "",
      observaciones: "",
      insumos: [],
    },
  });
  const insumos = useFieldArray({ control, name: "insumos" });
  const tipo = useWatch({ control, name: "tipo" });
  const filas = useWatch({ control, name: "insumos" });
  // Opciones con unidad y máximo por animal (misma clave SWR que la lista desplegable, una sola consulta).
  const { data: opciones } = useSWR<OpcionInsumo[]>("/api/insumos/opciones", obtenerJson);
  const idsMicrochip = opciones?.filter((opcion) => opcion.es_microchip).map((opcion) => opcion.id) ?? [];
  // Fila que ya tiene el microchip (-1 si ninguna): las demás no pueden elegirlo (uno por animal).
  const filaMicrochip = filas.findIndex((fila) => idsMicrochip.includes(fila.insumo_id));

  // Precarga los insumos del consumo por procedimiento del tipo elegido; el veterinario puede ajustarlos.
  // El microchip se quita si el tipo no incluye chipeo y, si lo incluye, se fija en 1.
  const { replace } = insumos;
  // Sin revalidar al volver el foco: una receta que cambia en el servidor no debe pisar lo ya editado.
  const { data: recetas } = useSWR<RecetasDto>("/api/insumos/receta", obtenerJson, { revalidateOnFocus: false });
  useEffect(() => {
    if (!recetas) return;
    const ids = itemsDeRecetas(recetas)
      .filter((item) => esInsumoMicrochip(item.insumo))
      .map((item) => item.insumo_id);
    const precarga = insumosDeReceta(recetas, tipo);
    const microchip = incluyeChipeo(tipo) ? precarga.find((fila) => ids.includes(fila.insumo_id)) : undefined;
    replace([
      ...precarga.filter((fila) => !ids.includes(fila.insumo_id)),
      ...(microchip ? [{ ...microchip, cantidad: 1 }] : []),
    ]);
  }, [recetas, tipo, replace]);
  const [porConfirmar, setPorConfirmar] = useState<DatosProcedimiento | null>(null);

  /**
   * Valida el máximo por animal de cada fila antes de pedir confirmación (el servidor lo vuelve
   * a verificar). Marca la primera fila que lo supera; si todas cumplen, abre la confirmación.
   */
  function prepararRegistro(datos: DatosProcedimiento) {
    for (const [indice, uso] of datos.insumos.entries()) {
      const opcion = opciones?.find(({ id }) => id === uso.insumo_id);
      if (opcion && uso.cantidad > opcion.maximo_por_procedimiento) {
        const message = mensajeMaximoInsumo(opcion.maximo_por_procedimiento, opcion.unidad);
        setError(`insumos.${indice}.cantidad`, { message }, { shouldFocus: true });
        return;
      }
    }
    setPorConfirmar(datos);
  }

  /** Envía los datos ya validados y confirmados. */
  async function registrar() {
    if (!porConfirmar) return;
    try {
      const resultado = await llamarApi<ProcedimientoDto>("/api/procedimientos", { metodo: "POST", cuerpo: porConfirmar });
      toast.success("Procedimiento registrado: el turno quedó completado");
      // Cuenta regresiva de insumos: un aviso por insumo por agotarse, visible 10 s para leerlo.
      for (const aviso of resultado.avisos_stock) {
        toast.warning(textoAvisoStock(aviso), { duration: 10_000 });
      }
      setPorConfirmar(null);
      onGuardado();
    } catch (error) {
      setPorConfirmar(null);
      mostrarErrorFormulario(error, setError, "No se pudo registrar el procedimiento");
    }
  }

  const tiposPermitidos = TIPOS_PROCEDIMIENTO.filter((valor) => tipoIncluido(valor, turno.tipo_solicitado));
  const errores = formState.errors;
  return (
    <>
      <FormularioDialogo
        titulo={`Procedimiento de ${turno.animal}`}
        descripcion={`Solicitado: ${ETIQUETAS_TIPO_PROCEDIMIENTO[turno.tipo_solicitado]} · ${turno.horario} · ${turno.lugar}`}
        idFormulario="formulario-procedimiento"
        enviando={porConfirmar !== null}
        textoEnviar="Registrar"
        amplio
        onCerrar={onCerrar}
      >
        <form
          id="formulario-procedimiento"
          onSubmit={handleSubmit(prepararRegistro)}
          className="grid gap-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario id="tipo" etiqueta="Procedimiento realizado" error={errores.tipo?.message}>
              {/* Si el tipo deja de incluir chipeo, el campo se oculta: se vacía para no enviar un chip descartado. */}
              <NativeSelect
                id="tipo"
                className="w-full"
                {...register("tipo", {
                  onChange: (evento) => {
                    if (!incluyeChipeo(evento.target.value)) setValue("numero_chip_colocado", "");
                  },
                })}
              >
                {tiposPermitidos.map((valor) => (
                  <NativeSelectOption key={valor} value={valor}>{ETIQUETAS_TIPO_PROCEDIMIENTO[valor]}</NativeSelectOption>
                ))}
              </NativeSelect>
            </CampoFormulario>
            {incluyeChipeo(tipo) && (
              <CampoFormulario id="numero_chip_colocado" etiqueta="Chip colocado (15 dígitos)" error={errores.numero_chip_colocado?.message}>
                <InputChip id="numero_chip_colocado" {...register("numero_chip_colocado")} />
              </CampoFormulario>
            )}
          </div>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Insumos usados</legend>
            <p className="text-xs text-muted-foreground">
              Se precargan con el consumo por procedimiento. El chipeo admite un solo microchip por animal.
            </p>
            {insumos.fields.length === 0 && (
              <p className="text-sm text-muted-foreground">Sin insumos. Agregue los que se usaron.</p>
            )}
            {insumos.fields.map((campo, indice) => {
              const opcion = opciones?.find(({ id }) => id === filas[indice]?.insumo_id);
              const maximo = opcion?.maximo_por_procedimiento;
              return (
                <div key={campo.id} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-start gap-2">
                  <div className="grid gap-1">
                    <Controller
                      control={control}
                      name={`insumos.${indice}.insumo_id`}
                      render={({ field }) => (
                        <SelectOpciones
                          id={`insumo-${indice}`}
                          url="/api/insumos/opciones"
                          valor={field.value}
                          onCambiar={(id) => {
                            field.onChange(id);
                            if (id !== null && idsMicrochip.includes(id)) {
                              setValue(`insumos.${indice}.cantidad`, 1, { shouldValidate: true });
                            }
                          }}
                          placeholder="Insumo…"
                          invalido={!!errores.insumos?.[indice]?.insumo_id}
                          excluir={!incluyeChipeo(tipo) || (filaMicrochip >= 0 && filaMicrochip !== indice)
                            ? idsMicrochip
                            : undefined}
                        />
                      )}
                    />
                    {errores.insumos?.[indice]?.insumo_id && (
                      <p className="text-sm text-destructive" role="alert">{errores.insumos[indice]?.insumo_id?.message}</p>
                    )}
                  </div>
                  <div className="grid gap-1">
                    <Input
                      type="number"
                      step="0.01"
                      min={0.01}
                      max={maximo}
                      aria-label="Cantidad"
                      aria-describedby={opcion ? `maximo-insumo-${indice}` : undefined}
                      placeholder="Cantidad"
                      readOnly={opcion?.es_microchip}
                      {...register(`insumos.${indice}.cantidad`, { valueAsNumber: true })}
                    />
                    {opcion && (
                      <span id={`maximo-insumo-${indice}`} className="text-xs text-muted-foreground">
                        Máx. {maximo?.toLocaleString("es-AR")} {opcion.es_microchip ? "microchip" : opcion.unidad}
                      </span>
                    )}
                    {errores.insumos?.[indice]?.cantidad && (
                      <p className="text-sm text-destructive" role="alert">{errores.insumos[indice]?.cantidad?.message}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar insumo"
                    title="Quitar insumo"
                    onClick={() => insumos.remove(indice)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
            {(errores.insumos?.message ?? errores.insumos?.root?.message) && (
              <p className="text-sm text-destructive" role="alert">
                {errores.insumos?.message ?? errores.insumos?.root?.message}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() => insumos.append({ insumo_id: null as unknown as number, cantidad: undefined as unknown as number })}
            >
              <Plus /> Agregar insumo
            </Button>
          </fieldset>

          <CampoFormulario id="observaciones" etiqueta="Observaciones (opcional)" error={errores.observaciones?.message}>
            <AreaTexto id="observaciones" {...register("observaciones")} />
          </CampoFormulario>
        </form>
      </FormularioDialogo>

      <ConfirmarDialogo
        abierto={porConfirmar !== null}
        titulo="Confirmar registro"
        descripcion="Se descontará el stock de los insumos, el turno quedará completado y se creará la entrada del historial clínico. Esta operación no se puede deshacer."
        textoConfirmar="Registrar"
        onConfirmar={registrar}
        onCerrar={() => setPorConfirmar(null)}
      />
    </>
  );
}
