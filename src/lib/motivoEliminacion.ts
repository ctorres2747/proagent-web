export type MotivoEliminacionId =
  | "vendida_otro_lado"
  | "venta_pausada"
  | "desistio_vender"
  | "condiciones_no_viables"
  | "duplicada"
  | "otro";

export const MOTIVOS_ELIMINACION: {
  id: MotivoEliminacionId;
  label: string;
}[] = [
  { id: "vendida_otro_lado", label: "La vendieron por otro lado" },
  { id: "venta_pausada", label: "Venta pausada" },
  { id: "desistio_vender", label: "Desistió de vender" },
  { id: "condiciones_no_viables", label: "Precio o condiciones no viables" },
  { id: "duplicada", label: "Duplicada o cargada por error" },
  { id: "otro", label: "Otro" },
];

export function etiquetaMotivoEliminacion(
  codigo: string | null | undefined,
  detalle?: string | null,
): string | null {
  if (!codigo) return null;
  if (codigo === "otro") return (detalle ?? "").trim() || "Otro";
  const found = MOTIVOS_ELIMINACION.find((m) => m.id === codigo);
  const label = found?.label ?? codigo;
  const extra = (detalle ?? "").trim();
  return extra ? `${label} · ${extra}` : label;
}
