import type { LeadEstado } from "@/services/interfaces/leads";

/** Columnas del tablero. Vendida no es columna: vive en Descartado. */
export const COLUMNAS_CAPTACION: LeadEstado[] = [
  "Pendiente",
  "En contacto",
  "Captado",
  "Descartado",
];

/** Filtro de estado: las columnas más Vendida (subtipo de Descartado). */
export const ESTADO_FILTER_OPTIONS: LeadEstado[] = [
  ...COLUMNAS_CAPTACION,
  "Vendida",
];

export function columnaCaptacion(estado: string): string {
  return estado === "Vendida" ? "Descartado" : estado;
}

export function leadEnColumna(leadEstado: string, columna: string): boolean {
  return columnaCaptacion(leadEstado) === columna;
}

export function matchesEstadoFilter(
  leadEstado: string,
  filter: string,
): boolean {
  if (!filter || filter === "Todos") return true;
  if (filter === "Descartado") {
    return leadEstado === "Descartado" || leadEstado === "Vendida";
  }
  return leadEstado === filter;
}
