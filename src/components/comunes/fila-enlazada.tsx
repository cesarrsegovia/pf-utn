"use client";

import type { MouseEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { TableRow } from "@/components/ui/table";

/** Elementos con acción propia dentro de la fila: su clic no debe abrir el detalle. */
const INTERACTIVOS = "a, button, input, select, textarea, label, [role='button'], [role='menuitem'], [role='checkbox']";

/**
 * Fila de tabla que abre `href` al hacer clic en cualquier parte de ella.
 * - Respeta los botones y enlaces de la fila (acciones) y no navega si se está seleccionando texto.
 * - Ctrl/Cmd + clic o clic con la rueda abre el detalle en otra pestaña, como un enlace.
 * - Para teclado y lectores de pantalla, la fila conserva su enlace visible (ej.: la fecha o el nombre).
 */
export function FilaEnlazada({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();

  function abrir(evento: MouseEvent<HTMLTableRowElement>, nuevaPestania: boolean) {
    if ((evento.target as HTMLElement).closest(INTERACTIVOS)) return;
    if (window.getSelection()?.toString()) return;
    if (nuevaPestania) window.open(href, "_blank", "noopener");
    else router.push(href);
  }

  return (
    <TableRow
      className="cursor-pointer"
      onClick={(evento) => abrir(evento, evento.ctrlKey || evento.metaKey)}
      // Botón central (rueda): button === 1.
      onAuxClick={(evento) => evento.button === 1 && abrir(evento, true)}
    >
      {children}
    </TableRow>
  );
}
