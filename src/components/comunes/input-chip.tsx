"use client";

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { LONGITUD_CHIP } from "@/lib/constantes";

/**
 * Campo de número de microchip: solo dígitos y como máximo LONGITUD_CHIP (15) caracteres.
 * Descarta letras, signos y el excedente mientras se escribe o se pega, antes de avisar al
 * formulario. Acepta las mismas props que Input (incluido `{...register("campo")}`).
 */
export function InputChip({ onChange, ...props }: ComponentProps<typeof Input>) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      placeholder={`${LONGITUD_CHIP} dígitos`}
      {...props}
      maxLength={LONGITUD_CHIP}
      onChange={(evento) => {
        const limpio = evento.target.value.replace(/\D/g, "").slice(0, LONGITUD_CHIP);
        if (limpio !== evento.target.value) evento.target.value = limpio;
        onChange?.(evento);
      }}
    />
  );
}
