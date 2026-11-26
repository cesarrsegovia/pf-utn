"use client";

import { Input } from "@/components/ui/input";
import { PREFIJO_MATRICULA } from "@/lib/constantes";

/**
 * Matrícula con el prefijo "MP-" fijo (no editable) y solo 4 números. Descarta letras y
 * signos mientras se escribe. El valor del formulario es la matrícula completa ("MP-1234"),
 * o vacío si no se cargó ningún número.
 */
export function CampoMatricula({ id, valor, onCambiar, invalido }: {
  id: string;
  valor: string;
  onCambiar: (valor: string) => void;
  invalido?: boolean;
}) {
  const numeros = valor.startsWith(PREFIJO_MATRICULA) ? valor.slice(PREFIJO_MATRICULA.length) : valor.replace(/\D/g, "");
  return (
    <div className="flex">
      <span
        className="inline-flex h-9 items-center rounded-l-md border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground select-none"
        aria-hidden="true"
      >
        {PREFIJO_MATRICULA}
      </span>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="1234"
        className="rounded-l-none"
        aria-invalid={invalido || undefined}
        value={numeros}
        onChange={(evento) => {
          const digitos = evento.target.value.replace(/\D/g, "").slice(0, 4);
          onCambiar(digitos === "" ? "" : `${PREFIJO_MATRICULA}${digitos}`);
        }}
      />
    </div>
  );
}
