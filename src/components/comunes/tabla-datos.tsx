import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilaEnlazada } from "./fila-enlazada";

/** Definición de una columna: título y cómo renderizar la celda a partir de la fila. */
export interface Columna<T> {
  titulo: string;
  celda: (fila: T) => ReactNode;
  className?: string;
}

/**
 * Tabla genérica con estados de carga y de lista vacía.
 * `integrada` quita el marco propio cuando la tabla va dentro de una tarjeta.
 * `enlaceFila` hace que toda la fila abra el detalle del registro (ver FilaEnlazada).
 */
export function TablaDatos<T>({ columnas, filas, claveFila, cargando, mensajeVacio = "No hay registros para mostrar", integrada, enlaceFila }: {
  columnas: Columna<T>[];
  filas: T[] | undefined;
  claveFila: (fila: T) => string | number;
  cargando?: boolean;
  mensajeVacio?: string;
  integrada?: boolean;
  enlaceFila?: (fila: T) => string;
}) {
  const mensaje = cargando ? "Cargando…" : !filas?.length ? mensajeVacio : null;

  return (
    // Contenedor blanco sobre el fondo "estepa", con encabezado de columnas destacado.
    <div className={cn("overflow-hidden bg-card", integrada ? "border-t" : "rounded-lg border")}>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            {columnas.map((columna) => (
              <TableHead key={columna.titulo} className={columna.className}>{columna.titulo}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {mensaje ? (
            <TableRow>
              <TableCell colSpan={columnas.length} className="h-28 text-center text-muted-foreground">{mensaje}</TableCell>
            </TableRow>
          ) : (
            filas!.map((fila) => {
              const celdas = columnas.map((columna) => (
                <TableCell key={columna.titulo} className={columna.className}>{columna.celda(fila)}</TableCell>
              ));
              // El enlace se calcula aquí (también en componentes de servidor) y la fila cliente solo recibe el texto.
              return enlaceFila ? (
                <FilaEnlazada key={claveFila(fila)} href={enlaceFila(fila)}>{celdas}</FilaEnlazada>
              ) : (
                <TableRow key={claveFila(fila)}>{celdas}</TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
