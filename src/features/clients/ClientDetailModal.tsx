"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Phone, Trash2, Upload, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { TIPOS_BUSQUEDA } from "@/lib/tipoInmueble";
import { ConversacionWhatsApp } from "@/features/whatsapp/ConversacionWhatsApp";
import { formatActivityDate, formatAppointment } from "@/lib/formatRelativeTime";
import { clientsService } from "@/services";
import type {
  Client,
  ClientActividadItem,
  ClientChannel,
  ClientDiscardReason,
  ClientEvent,
  ClientPaymentMethod,
  ClientStage,
  ClientWrite,
} from "@/services/interfaces/clients";
import type { Property } from "@/services/interfaces/properties";
import { ChannelBadge } from "./ChannelBadge";
import {
  CLIENT_CHANNEL_META,
  CLIENT_CHANNEL_ORDER,
} from "@/design-system/clientChannels";
import { formatThousandsInput } from "@/lib/format";
import { TEMP_META, TempIcon } from "./TemperatureChip";

function presupuestoNumero(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

function presupuestoTexto(value: number | null): string {
  return value != null ? formatThousandsInput(String(value)) : "";
}

// "Nuevo contacto" ya no tiene columna ni botón (pedido de Cristhian,
// 2026-10-07), pero el valor histórico sigue siendo válido en datos viejos
// -- por eso STAGE_LABEL cubre los 6 estados aunque STAGE_OPTIONS solo
// ofrezca los 5 seleccionables desde la ficha.
const STAGE_OPTIONS: { id: ClientStage; label: string }[] = [
  { id: "calificando", label: "Calificado" },
  { id: "visitas", label: "En visitas" },
  { id: "negociando", label: "Negociando" },
  { id: "cerrado", label: "Cerrado" },
  { id: "descartado", label: "Descartado" },
];

const STAGE_LABEL: Record<ClientStage, string> = {
  nuevo: "Nuevo contacto",
  calificando: "Calificado",
  visitas: "En visitas",
  negociando: "Negociando",
  cerrado: "Cerrado",
  descartado: "Descartado",
};

const DISCARD_REASONS: { id: ClientDiscardReason; label: string }[] = [
  { id: "compro_otro_asesor", label: "Compró con otro asesor" },
  { id: "sin_presupuesto", label: "Sin presupuesto" },
  { id: "credito_no_aprobado", label: "Crédito no aprobado" },
  { id: "no_responde", label: "No responde" },
  { id: "ya_no_busca", label: "Ya no busca" },
  { id: "otro", label: "Otro" },
];

// Lista cerrada compartida con Calificar prospecto (src/lib/tipoInmueble.ts).
const PROPERTY_TYPES = TIPOS_BUSQUEDA;

const PAYMENT_OPTIONS: { id: ClientPaymentMethod; label: string }[] = [
  { id: "contado", label: "Contado" },
  { id: "credito", label: "Crédito" },
  { id: "mixto", label: "Mixto" },
];

function chipClass(activeNow: boolean) {
  return `rounded-[8px] border px-3 py-1.5 text-[12px] font-semibold ${
    activeNow
      ? "border-[var(--pa-navy)] bg-[var(--pa-navy-050)] text-[var(--pa-navy)]"
      : "border-[var(--pa-border)] bg-white text-[var(--pa-text-secondary)]"
  }`;
}

function onlyDigits(s: string): string {
  return s.replace(/\D/g, "");
}

function defaultEtiquetaFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  return base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function formatCount(n: number): string {
  return new Intl.NumberFormat("es-CO").format(n);
}

function eventText(e: ClientEvent, discardReasonLabel?: string | null): string {
  if (e.estadoAnterior === null) return `Cliente creado · ${STAGE_LABEL[e.estadoNuevo]}`;
  if (e.estadoNuevo === "descartado") {
    return discardReasonLabel ? `Descartado · ${discardReasonLabel}` : "Descartado";
  }
  return `Pasó a ${STAGE_LABEL[e.estadoNuevo]}`;
}

function actividadText(a: ClientActividadItem): string {
  if (a.tipo === "prospect_message") {
    const msg = typeof a.payload.mensaje === "string" ? a.payload.mensaje : "";
    return msg ? `Mensaje del prospecto · ${msg}` : "Mensaje del prospecto";
  }
  if (a.tipo === "merged_prospect") {
    const code =
      typeof a.payload.property_code === "string" ? a.payload.property_code : null;
    const title =
      typeof a.payload.property_title === "string" ? a.payload.property_title : null;
    const ref = code ?? title;
    const nombre = typeof a.payload.nombre === "string" ? a.payload.nombre : null;
    if (ref && nombre) return `Prospecto unificado · ${nombre} (${ref})`;
    if (ref) return `Prospecto unificado · ${ref}`;
    return nombre ? `Prospecto unificado · ${nombre}` : "Prospecto unificado";
  }
  if (a.tipo === "whatsapp") {
    // backend/whatsapp_crm.py: una entrada al día por conversación.
    return a.payload.evento === "asesor_escribio_por_whatsapp"
      ? "Le escribiste por WhatsApp"
      : "Escribió por WhatsApp";
  }
  return a.tipo;
}

type TimelineRow =
  | { kind: "event"; fecha: string; event: ClientEvent }
  | { kind: "actividad"; fecha: string; actividad: ClientActividadItem };

function buildActivityTimeline(client: Client): TimelineRow[] {
  const rows: TimelineRow[] = [
    ...client.events.map((e) => ({ kind: "event" as const, fecha: e.fecha, event: e })),
    ...client.actividad.map((a) => ({
      kind: "actividad" as const,
      fecha: a.fecha,
      actividad: a,
    })),
  ];
  rows.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
  return rows;
}

const sectionTitle =
  "text-[11px] font-extrabold uppercase tracking-[.06em] text-[var(--pa-faint)]";
const label = "mb-1.5 block text-[11px] font-bold text-[var(--pa-text-secondary)]";
const section = "border-b border-[var(--pa-bg-alt)] py-4";
const input =
  "w-full rounded-[9px] border border-[var(--pa-border)] bg-white px-2.5 py-2 text-[13px]";

/** Ficha central de un cliente (handoff `clientes-ficha-central-README.md`)
 * — reemplaza el panel lateral. Modal centrado de 920px, dos columnas
 * independientes, acciones rápidas (Llamar/WhatsApp) y línea de tiempo de
 * Actividad (versión simple: reusa el historial de estado ya existente). */
export function ClientDetailModal({
  client,
  allProperties,
  zoneSuggestions,
  onPatch,
  onLinkProperty,
  onUnlinkProperty,
  onClose,
  busy,
  error,
}: {
  client: Client;
  allProperties: Property[];
  zoneSuggestions: string[];
  onPatch: (patch: ClientWrite) => void;
  onLinkProperty: (propertyId: string) => void;
  onUnlinkProperty: (propertyId: string) => void;
  onClose: () => void;
  busy?: boolean;
  /** Mensaje del último guardado fallido (ej. 422 de presupuesto inválido).
   * Sin esto, un PATCH rechazado por el API fallaba en silencio -- revisión
   * 2026-10-07. */
  error?: string | null;
}) {
  const { token, session } = useAuth();
  const queryClient = useQueryClient();
  const canManageDocuments = session?.id === client.ownerAgenteId;

  const [discardOpen, setDiscardOpen] = useState(false);
  const [cerradoOpen, setCerradoOpen] = useState(false);
  const [pendingFechaCierre, setPendingFechaCierre] = useState("");
  const [nombre, setNombre] = useState(client.nombre);
  const [telefono, setTelefono] = useState(client.telefono);
  const [canal, setCanal] = useState<ClientChannel>(client.canal);
  const [canalOtro, setCanalOtro] = useState(client.canalOtro ?? "");
  const [presupuestoMin, setPresupuestoMin] = useState(presupuestoTexto(client.presupuestoMin));
  const [presupuestoMax, setPresupuestoMax] = useState(presupuestoTexto(client.presupuestoMax));
  const [notas, setNotas] = useState(client.notas ?? "");
  const [proximaCita, setProximaCita] = useState(client.proximaCita ?? "");
  const [fechaPrimerContacto, setFechaPrimerContacto] = useState(
    client.fechaPrimerContacto ?? "",
  );
  const [fechaCierre, setFechaCierre] = useState(client.fechaCierre ?? "");
  const [docEtiqueta, setDocEtiqueta] = useState("");
  const [pendingDocFile, setPendingDocFile] = useState<File | null>(null);
  const [docUploadOk, setDocUploadOk] = useState<string | null>(null);
  const docFileRef = useRef<HTMLInputElement>(null);
  const [zonaInput, setZonaInput] = useState("");
  const [propertySearch, setPropertySearch] = useState("");
  const [entered, setEntered] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const activityTimeline = useMemo(() => buildActivityTimeline(client), [client]);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDiscardOpen(false);
    setNombre(client.nombre);
    setTelefono(client.telefono);
    setPresupuestoMin(presupuestoTexto(client.presupuestoMin));
    setPresupuestoMax(presupuestoTexto(client.presupuestoMax));
    setNotas(client.notas ?? "");
    setProximaCita(client.proximaCita ?? "");
    setFechaPrimerContacto(client.fechaPrimerContacto ?? "");
    setFechaCierre(client.fechaCierre ?? "");
    setCerradoOpen(false);
    setPendingDocFile(null);
    setDocEtiqueta("");
    setDocUploadOk(null);
    if (docFileRef.current) docFileRef.current.value = "";
  }, [client.id, client.nombre, client.telefono, client.presupuestoMin, client.presupuestoMax, client.notas, client.proximaCita, client.fechaPrimerContacto, client.fechaCierre]);

  useEffect(() => {
    setCanal(client.canal);
    setCanalOtro(client.canalOtro ?? "");
  }, [client.id]);

  const { data: documents = [], isLoading: docsLoading } = useQuery({
    queryKey: ["client-documents", client.id],
    queryFn: () => clientsService.listDocuments(client.id, token ?? undefined),
    enabled: !!token,
  });

  const uploadDocMutation = useMutation({
    mutationFn: ({ file, etiqueta }: { file: File; etiqueta: string }) =>
      clientsService.uploadDocument(
        client.id,
        { etiqueta, file },
        token ?? undefined,
      ),
    onSuccess: (_data, { file }) => {
      queryClient.invalidateQueries({ queryKey: ["client-documents", client.id] });
      setDocUploadOk(file.name);
      setPendingDocFile(null);
      setDocEtiqueta("");
      if (docFileRef.current) docFileRef.current.value = "";
    },
    onSettled: () => {
      if (docFileRef.current) docFileRef.current.value = "";
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) =>
      clientsService.deleteDocument(client.id, docId, token ?? undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client-documents", client.id] });
    },
  });

  // Entrada: opacidad + escala en 160ms (handoff §2). prefers-reduced-motion
  // se respeta dejando `entered` directo en true sin transición perceptible
  // (la clase de transición solo se aplica si el usuario no lo pidió).
  useEffect(() => {
    const t = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // Foco entra al cerrar, queda atrapado dentro, vuelve al origen al cerrar;
  // Esc cierra (el bloque de descarte primero si está abierto); el body no
  // scrollea mientras la ficha está abierta.
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setDiscardOpen((open) => {
          if (open) return false;
          onClose();
          return open;
        });
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guardado automático con debounce de 500ms — sin botón "Guardar" (handoff
  // §6). Un solo efecto combinado (revisión 2026-10-07: antes eran 6
  // efectos independientes, uno por campo -- editar dos campos seguidos
  // disparaba dos PATCH separados en vez de uno). También frena el envío
  // si el presupuesto quedaría inválido (mín > máx): antes el error se veía
  // en pantalla pero el PATCH se mandaba igual y el API lo rechazaba (422)
  // sin que nada lo mostrara.
  useEffect(() => {
    const patch: ClientWrite = {};
    if (nombre !== client.nombre && nombre.trim()) patch.nombre = nombre.trim();
    if (telefono !== client.telefono && telefono.trim()) patch.telefono = telefono.trim();
    const min = presupuestoNumero(presupuestoMin);
    if (min !== client.presupuestoMin) patch.presupuestoMin = min;
    const max = presupuestoNumero(presupuestoMax);
    if (max !== client.presupuestoMax) patch.presupuestoMax = max;
    if (notas !== (client.notas ?? "")) patch.notas = notas;
    if (proximaCita !== (client.proximaCita ?? "")) patch.proximaCita = proximaCita || null;
    if (fechaPrimerContacto !== (client.fechaPrimerContacto ?? "")) {
      patch.fechaPrimerContacto = fechaPrimerContacto || null;
    }
    if (fechaCierre !== (client.fechaCierre ?? "")) {
      const omitirFechaCierreVacia =
        client.estado === "cerrado" && !fechaCierre.trim();
      if (!omitirFechaCierreVacia) {
        patch.fechaCierre = fechaCierre || null;
      }
    }
    if (canal === "otro") {
      const trimmed = canalOtro.trim();
      if (
        trimmed &&
        (canal !== client.canal || trimmed !== (client.canalOtro ?? ""))
      ) {
        patch.canal = "otro";
        patch.canalOtro = trimmed;
      }
    }
    if (Object.keys(patch).length === 0) return;

    const effectiveMin = patch.presupuestoMin !== undefined ? patch.presupuestoMin : client.presupuestoMin;
    const effectiveMax = patch.presupuestoMax !== undefined ? patch.presupuestoMax : client.presupuestoMax;
    if (effectiveMin != null && effectiveMax != null && effectiveMin > effectiveMax) return;

    const t = setTimeout(() => onPatch(patch), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nombre, telefono, canal, canalOtro, presupuestoMin, presupuestoMax, notas, proximaCita, fechaPrimerContacto, fechaCierre]);

  const presupuestoMinN = presupuestoNumero(presupuestoMin);
  const presupuestoMaxN = presupuestoNumero(presupuestoMax);
  const presupuestoError =
    presupuestoMinN != null && presupuestoMaxN != null && presupuestoMinN > presupuestoMaxN;

  const filteredZoneSuggestions = useMemo(() => {
    const q = zonaInput.trim().toLowerCase();
    return zoneSuggestions
      .filter((z) => !client.zonas.includes(z))
      .filter((z) => !q || z.toLowerCase().includes(q))
      .slice(0, 6);
  }, [zonaInput, zoneSuggestions, client.zonas]);

  function addZona(z: string) {
    const v = z.trim();
    if (!v || client.zonas.includes(v)) return;
    onPatch({ zonas: [...client.zonas, v] });
    setZonaInput("");
  }

  function removeZona(z: string) {
    onPatch({ zonas: client.zonas.filter((x) => x !== z) });
  }

  function toggleTipo(t: string) {
    const has = client.tiposInmueble.includes(t);
    onPatch({
      tiposInmueble: has
        ? client.tiposInmueble.filter((x) => x !== t)
        : [...client.tiposInmueble, t],
    });
  }

  function changeStage(stage: ClientStage) {
    if (stage === "descartado") {
      setDiscardOpen(true);
      return;
    }
    if (stage === "cerrado") {
      const fc = (fechaCierre || client.fechaCierre || "").slice(0, 10);
      if (!fc) {
        setPendingFechaCierre(fechaCierre.slice(0, 10));
        setCerradoOpen(true);
        return;
      }
      onPatch({ estado: "cerrado", fechaCierre: fc, motivoDescarte: null });
      return;
    }
    onPatch({ estado: stage, motivoDescarte: null });
  }

  function confirmCerrado() {
    const fc = pendingFechaCierre.trim();
    if (!fc) return;
    setFechaCierre(fc);
    onPatch({ estado: "cerrado", fechaCierre: fc, motivoDescarte: null });
    setCerradoOpen(false);
  }

  async function downloadDocumento(docId: string, nombre: string) {
    if (!token) return;
    const blob = await clientsService.downloadDocument(client.id, docId, token);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }

  function onPickDocumento(file: File | undefined) {
    if (!file) return;
    setDocUploadOk(null);
    uploadDocMutation.reset();
    setPendingDocFile(file);
    setDocEtiqueta((prev) => prev.trim() || defaultEtiquetaFromFilename(file.name));
  }

  function cancelPendingDocumento() {
    setPendingDocFile(null);
    setDocEtiqueta("");
    uploadDocMutation.reset();
    if (docFileRef.current) docFileRef.current.value = "";
  }

  function confirmUploadDocumento() {
    const etiqueta = docEtiqueta.trim();
    if (!pendingDocFile || !etiqueta) return;
    uploadDocMutation.mutate({ file: pendingDocFile, etiqueta });
  }

  function confirmDiscard(reason: ClientDiscardReason) {
    onPatch({ estado: "descartado", motivoDescarte: reason });
    setDiscardOpen(false);
  }

  const linkedIds = new Set(client.linkedProperties.map((p) => p.id));
  const searchResults = useMemo(() => {
    const q = propertySearch.trim().toLowerCase();
    if (!q) return [];
    return allProperties
      .filter((p) => !linkedIds.has(p.id))
      .filter(
        (p) =>
          p.titulo.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q),
      )
      .slice(0, 4);
  }, [propertySearch, allProperties, linkedIds]);

  const phoneDigits = onlyDigits(client.telefono);
  const discardReasonLabel = client.motivoDescarte
    ? DISCARD_REASONS.find((r) => r.id === client.motivoDescarte)?.label ?? client.motivoDescarte
    : null;

  const transition = "transition-[opacity,transform] duration-[160ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none";

  return (
    <>
      <button
        type="button"
        aria-label="Cerrar ficha"
        className={`fixed inset-0 z-[55] bg-[rgba(16,33,49,.45)] ${transition} ${entered ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-detail-nombre"
        className={`fixed left-1/2 top-1/2 z-[56] flex w-[920px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--pa-border)] bg-white shadow-[0_1px_2px_rgba(16,33,49,.06),0_24px_64px_rgba(16,33,49,.24)] ${transition} ${
          entered ? "scale-100 opacity-100" : "scale-[.98] opacity-0"
        }`}
        style={{ maxHeight: "min(88vh, calc(100dvh - 24px))" }}
      >
        {/* Encabezado (fijo) */}
        <div className="shrink-0 border-b border-[var(--pa-border)] px-6 py-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--pa-bg-alt)] text-[13px] font-extrabold text-[var(--pa-text-secondary)]">
                {client.nombre
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("") || "?"}
              </span>
              <div className="min-w-0 flex-1">
                <input
                  id="client-detail-nombre"
                  className="w-full rounded-[7px] border border-transparent bg-transparent px-1 -mx-1 text-[15px] font-extrabold text-[var(--pa-ink)] hover:bg-[var(--pa-bg)] focus:border-[var(--pa-border)] focus:bg-white focus:outline-none"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  aria-label="Nombre del cliente"
                />
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-[var(--pa-text-secondary)]">
                  <input
                    className="w-[140px] shrink-0 whitespace-nowrap rounded-[7px] border border-transparent bg-transparent px-1 -mx-1 hover:bg-[var(--pa-bg)] focus:border-[var(--pa-border)] focus:bg-white focus:outline-none"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    aria-label="Teléfono del cliente"
                  />
                  <span className="text-[var(--pa-faint)]">·</span>
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <ChannelBadge channel={canal} channelOther={canalOtro || null} />
                    <select
                      aria-label="Canal de origen"
                      className="max-w-[160px] rounded-[7px] border border-transparent bg-transparent px-1 py-0.5 text-[12.5px] font-semibold text-[var(--pa-text-secondary)] hover:bg-[var(--pa-bg)] focus:border-[var(--pa-border)] focus:bg-white focus:outline-none"
                      value={canal}
                      onChange={(e) => {
                        const next = e.target.value as ClientChannel;
                        setCanal(next);
                        if (next === "otro") {
                          setCanalOtro(
                            client.canal === "otro" ? (client.canalOtro ?? "") : "",
                          );
                          return;
                        }
                        setCanalOtro("");
                        if (next !== client.canal) {
                          onPatch({ canal: next, canalOtro: null });
                        }
                      }}
                    >
                      {CLIENT_CHANNEL_ORDER.map((c) => (
                        <option key={c} value={c}>
                          {CLIENT_CHANNEL_META[c].label}
                        </option>
                      ))}
                    </select>
                    {canal === "otro" ? (
                      <input
                        className="w-[140px] rounded-[7px] border border-[var(--pa-border)] bg-white px-1.5 py-0.5 text-[12.5px] font-semibold text-[var(--pa-ink)] focus:outline-none"
                        value={canalOtro}
                        onChange={(e) => setCanalOtro(e.target.value)}
                        placeholder="¿Cuál canal?"
                        aria-label="Nombre del canal"
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[#5B6B79] hover:bg-[#F6F7F9]"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-3.5 flex gap-2">
            {(["cold", "warm", "hot"] as const).map((t) => {
              const active = client.temperatura === t;
              const meta = TEMP_META[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onPatch({ temperatura: t })}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-[12px] font-bold"
                  style={
                    active
                      ? { background: meta.bg, color: meta.text, border: `1px solid ${meta.border}` }
                      : { background: "#fff", color: "var(--pa-text-secondary)", border: "1px solid var(--pa-border)" }
                  }
                >
                  <TempIcon value={t} color={active ? meta.iconColor : "#9AA6B2"} size={14} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Barra de acciones rápidas (fija) — "Agendar visita" queda oculto
            (handoff §4: no hay agenda todavía, recomendación del doc). */}
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-[var(--pa-border)] bg-[#FAFBFC] px-6 py-3">
          <a
            href={phoneDigits ? `tel:+57${phoneDigits}` : undefined}
            aria-disabled={!phoneDigits}
            className={`inline-flex h-9 shrink-0 items-center gap-[7px] whitespace-nowrap rounded-[9px] bg-[var(--pa-navy)] px-3.5 text-[12.5px] font-bold text-white ${
              !phoneDigits ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <Phone size={15} strokeWidth={2} /> Llamar
          </a>
          <a
            href={phoneDigits ? `https://wa.me/57${phoneDigits}` : undefined}
            target="_blank"
            rel="noopener"
            aria-disabled={!phoneDigits}
            className={`inline-flex h-9 shrink-0 items-center gap-[7px] whitespace-nowrap rounded-[9px] border border-[var(--pa-border)] bg-white px-3.5 text-[12.5px] font-bold text-[var(--pa-ink)] ${
              !phoneDigits ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <WhatsAppIcon /> WhatsApp
          </a>
        </div>

        {/* Cuerpo: dos columnas independientes, nunca scroll horizontal */}
        <div className="flex flex-1 flex-wrap items-start gap-x-8 overflow-y-auto overflow-x-hidden px-6 pb-2 pt-1">
          {/* Columna izquierda */}
          <div className="flex min-w-0 flex-[1_1_340px] flex-col">
            <div className={section}>
              <div className={sectionTitle}>Estado</div>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {STAGE_OPTIONS.map((s) => {
                  const isActive = client.estado === s.id;
                  const isDescartado = s.id === "descartado";
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => changeStage(s.id)}
                      className={`rounded-[9px] px-2 py-2 text-[11.5px] font-bold ${
                        isActive
                          ? isDescartado
                            ? "border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]"
                            : "bg-[var(--pa-navy)] text-white"
                          : isDescartado
                            ? "border border-[var(--pa-border)] text-[var(--pa-danger)]"
                            : "border border-[var(--pa-border)] text-[var(--pa-text-secondary)]"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {discardOpen ? (
                <div className="mt-3 rounded-[10px] bg-[var(--pa-bg)] p-3">
                  <div className="text-[12.5px] font-bold text-[var(--pa-ink)]">
                    Elige un motivo para descartar
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-[var(--pa-danger)]">
                    Obligatorio. El cliente no se descarta hasta elegir un motivo.
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {DISCARD_REASONS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => confirmDiscard(r.id)}
                        className="rounded-[8px] border border-[var(--pa-border)] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--pa-text-secondary)] hover:border-[var(--pa-navy)]"
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDiscardOpen(false)}
                    className="mt-2 text-[11.5px] font-semibold text-[var(--pa-muted)] hover:underline"
                  >
                    Cancelar
                  </button>
                </div>
              ) : cerradoOpen ? (
                <div className="mt-3 rounded-[10px] bg-[var(--pa-bg)] p-3">
                  <div className="text-[12.5px] font-bold text-[var(--pa-ink)]">
                    Fecha de cierre de la operación
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-[var(--pa-danger)]">
                    Obligatoria para pasar a Cerrado.
                  </div>
                  <input
                    type="date"
                    className={`${input} mt-2`}
                    value={pendingFechaCierre}
                    onChange={(e) => setPendingFechaCierre(e.target.value)}
                  />
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={confirmCerrado}
                      disabled={!pendingFechaCierre.trim()}
                      className="rounded-[8px] bg-[var(--pa-navy)] px-3 py-1.5 text-[11.5px] font-bold text-white disabled:opacity-50"
                    >
                      Confirmar cierre
                    </button>
                    <button
                      type="button"
                      onClick={() => setCerradoOpen(false)}
                      className="text-[11.5px] font-semibold text-[var(--pa-muted)] hover:underline"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : client.estado === "descartado" && client.motivoDescarte ? (
                <div className="mt-3 rounded-[10px] bg-[var(--pa-bg)] p-3">
                  <div className="text-[11px] font-bold text-[var(--pa-text-secondary)]">
                    Motivo del descarte
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {DISCARD_REASONS.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => confirmDiscard(r.id)}
                        className={chipClass(r.id === client.motivoDescarte)}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className={section}>
              <div className={sectionTitle}>Próxima cita</div>
              <input
                type="datetime-local"
                className={`${input} mt-2.5`}
                value={proximaCita ? proximaCita.slice(0, 16) : ""}
                onChange={(e) => setProximaCita(e.target.value)}
              />
              {client.proximaCita ? (
                <p className="mt-1 text-[11.5px] font-semibold text-[var(--pa-navy)]">
                  {formatAppointment(client.proximaCita)}
                </p>
              ) : null}
            </div>

            {/* Sección propia (revisión 2026-11-10): mezclarla con "Próxima
                cita" confundía una cita futura con un dato de contacto
                pasado. */}
            <div className={section}>
              <div className={sectionTitle}>Seguimiento</div>
              <div className={`${label} mt-2.5`}>Fecha del primer contacto</div>
              <input
                type="date"
                className={input}
                value={fechaPrimerContacto ? fechaPrimerContacto.slice(0, 10) : ""}
                onChange={(e) => setFechaPrimerContacto(e.target.value)}
                aria-label="Fecha del primer contacto"
              />
              <div className={`${label} mt-3`}>Fecha de cierre</div>
              <input
                type="date"
                className={input}
                value={fechaCierre ? fechaCierre.slice(0, 10) : ""}
                onChange={(e) => setFechaCierre(e.target.value)}
                aria-label="Fecha de cierre"
              />
              {client.estado === "cerrado" ? (
                <p className="mt-1 text-[11px] font-semibold text-[var(--pa-muted)]">
                  Obligatoria mientras el cliente está en Cerrado.
                </p>
              ) : null}
            </div>

            <div className={section}>
              <div className="flex items-center justify-between">
                <div className={sectionTitle}>Inmuebles de interés</div>
                <span className="text-[11px] font-bold text-[var(--pa-faint)]">
                  {formatCount(client.linkedProperties.length)}
                </span>
              </div>
              <input
                className={`${input} mt-2.5`}
                placeholder="Vincular por código o título del inventario"
                value={propertySearch}
                onChange={(e) => setPropertySearch(e.target.value)}
              />
              {propertySearch ? (
                <div className="mt-1.5">
                  {searchResults.length === 0 ? (
                    <p className="text-[11.5px] text-[var(--pa-faint)]">
                      Sin resultados en el inventario.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {searchResults.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-[9px] border border-[var(--pa-border)] px-2 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12px] font-bold text-[var(--pa-ink)]">
                              {p.code} · {p.titulo}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onLinkProperty(p.id);
                              setPropertySearch("");
                            }}
                            className="shrink-0 text-[11.5px] font-bold text-[var(--pa-navy)] hover:underline"
                          >
                            Vincular
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              <div className="mt-2">
                {client.linkedProperties.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--pa-faint)]">
                    Aún no hay inmuebles vinculados.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {client.linkedProperties.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center gap-2 rounded-[9px] border border-[var(--pa-border)] p-1.5"
                      >
                        <div className="flex h-[44px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-[var(--pa-bg-alt)] text-[10px] font-bold text-[var(--pa-muted)]">
                          {p.portadaUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.portadaUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            `F-${p.id}`
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-[12px] font-bold text-[var(--pa-ink)]">
                            {p.titulo}
                          </div>
                          {p.precio != null ? (
                            <div className="text-[12.5px] font-extrabold text-[var(--pa-navy)]">
                              {new Intl.NumberFormat("es-CO", {
                                style: "currency",
                                currency: "COP",
                                maximumFractionDigits: 0,
                              }).format(p.precio)}
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => onUnlinkProperty(p.id)}
                          className="shrink-0 text-[11.5px] font-semibold text-[var(--pa-text-secondary)] hover:text-[var(--pa-danger)]"
                        >
                          Desvincular
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className={section}>
              <div className={sectionTitle}>Documentos</div>
              <p className="mt-1 text-[11px] text-[var(--pa-muted)]">
                Elige el archivo y ponle un nombre corto para encontrarlo después (PDF, imágenes,
                Office — máx. 10 MB).
              </p>
              <input
                ref={docFileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
                className="hidden"
                onChange={(e) => onPickDocumento(e.target.files?.[0])}
              />
              {!pendingDocFile ? (
                <div className="mt-2.5">
                  <button
                    type="button"
                    disabled={uploadDocMutation.isPending}
                    onClick={() => docFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--pa-border)] bg-white px-3 py-2 text-[12px] font-bold text-[var(--pa-navy)] disabled:opacity-50"
                  >
                    <Upload size={14} />
                    {uploadDocMutation.isPending ? "Subiendo…" : "Adjuntar documento"}
                  </button>
                  {docUploadOk ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-[var(--pa-success)]">
                      {docUploadOk} adjuntado correctamente.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="mt-2.5 rounded-[10px] border border-[var(--pa-border)] bg-[var(--pa-bg-alt)] p-3">
                  <p className="text-[11px] font-semibold text-[var(--pa-muted)]">Archivo seleccionado</p>
                  <p className="mt-0.5 truncate text-[12px] font-bold text-[var(--pa-ink)]">
                    {pendingDocFile.name}
                    <span className="font-semibold text-[var(--pa-faint)]">
                      {" "}
                      · {formatCount(pendingDocFile.size)} bytes
                    </span>
                  </p>
                  <label className="mt-2.5 block text-[11px] font-bold text-[var(--pa-text-secondary)]">
                    Tipo o nombre del documento
                  </label>
                  <input
                    className={`${input} mt-1`}
                    placeholder="Ej. Compraventa, Certificado de libertad"
                    value={docEtiqueta}
                    onChange={(e) => setDocEtiqueta(e.target.value)}
                    disabled={uploadDocMutation.isPending}
                  />
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!docEtiqueta.trim() || uploadDocMutation.isPending}
                      onClick={confirmUploadDocumento}
                      className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--pa-navy)] px-3 py-2 text-[12px] font-bold text-white disabled:opacity-50"
                    >
                      {uploadDocMutation.isPending ? "Subiendo…" : "Subir"}
                    </button>
                    <button
                      type="button"
                      disabled={uploadDocMutation.isPending}
                      onClick={cancelPendingDocumento}
                      className="rounded-[9px] border border-[var(--pa-border)] bg-white px-3 py-2 text-[12px] font-bold text-[var(--pa-text-secondary)] disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    {uploadDocMutation.isError ? (
                      <span className="text-[11px] font-semibold text-[var(--pa-danger)]">
                        {uploadDocMutation.error instanceof Error
                          ? uploadDocMutation.error.message
                          : "No se pudo subir el archivo"}
                      </span>
                    ) : null}
                  </div>
                </div>
              )}
              <div className="mt-2">
                {docsLoading ? (
                  <p className="text-[11.5px] text-[var(--pa-faint)]">Cargando…</p>
                ) : documents.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--pa-faint)]">Sin documentos adjuntos.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {documents.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex items-center gap-2 rounded-[9px] border border-[var(--pa-border)] px-2 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-bold text-[var(--pa-ink)]">
                            {doc.etiqueta}
                          </div>
                          <div className="truncate text-[11px] text-[var(--pa-muted)]">
                            {doc.nombreOriginal} · {formatCount(doc.tamanoBytes)} bytes
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadDocumento(doc.id, doc.nombreOriginal)}
                          className="shrink-0 rounded-[7px] p-1.5 text-[var(--pa-navy)] hover:bg-[var(--pa-bg-alt)]"
                          aria-label="Descargar"
                        >
                          <Download size={16} />
                        </button>
                        {canManageDocuments ? (
                          <button
                            type="button"
                            onClick={() => deleteDocMutation.mutate(doc.id)}
                            disabled={deleteDocMutation.isPending}
                            className="shrink-0 rounded-[7px] p-1.5 text-[var(--pa-danger)] hover:bg-[var(--pa-danger-bg)]"
                            aria-label="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className={section}>
              <div className={sectionTitle}>Notas</div>
              <textarea
                className={`${input} mt-2.5 min-h-[96px] resize-y`}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Notas libres…"
              />
            </div>
          </div>

          {/* Columna derecha */}
          <div className="flex min-w-0 flex-[1_1_340px] flex-col">
            <div className={section}>
              <div className={sectionTitle}>Datos de búsqueda</div>

              <div className="mt-2.5">
                <div className={label}>Presupuesto (millones COP)</div>
                <div className="flex items-center gap-2">
                  <input
                    className={input}
                    placeholder="Mín"
                    inputMode="numeric"
                    value={formatThousandsInput(presupuestoMin)}
                    onChange={(e) => setPresupuestoMin(formatThousandsInput(e.target.value))}
                  />
                  <span className="text-[var(--pa-faint)]">—</span>
                  <input
                    className={input}
                    placeholder="Máx"
                    inputMode="numeric"
                    value={formatThousandsInput(presupuestoMax)}
                    onChange={(e) => setPresupuestoMax(formatThousandsInput(e.target.value))}
                  />
                </div>
                {presupuestoError ? (
                  <p className="mt-1 text-[11px] font-semibold text-[var(--pa-danger)]">
                    El mínimo no puede ser mayor que el máximo.
                  </p>
                ) : null}
              </div>

              <div className="mt-3">
                <div className={label}>Zonas de interés</div>
                <div className="flex flex-wrap gap-1.5">
                  {client.zonas.map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => removeZona(z)}
                      className={`${chipClass(true)} inline-flex items-center gap-1`}
                      title="Quitar"
                    >
                      {z} <X size={11} />
                    </button>
                  ))}
                </div>
                <div className="relative mt-1.5">
                  <input
                    className={input}
                    placeholder="Escribe una zona y Enter…"
                    value={zonaInput}
                    onChange={(e) => setZonaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addZona(zonaInput);
                      }
                    }}
                  />
                  {zonaInput && filteredZoneSuggestions.length > 0 ? (
                    <ul className="absolute z-10 mt-1 w-full rounded-[9px] border border-[var(--pa-border)] bg-white py-1 shadow-[var(--pa-shadow-overlay)]">
                      {filteredZoneSuggestions.map((z) => (
                        <li key={z}>
                          <button
                            type="button"
                            className="block w-full px-3 py-1.5 text-left text-[12.5px] hover:bg-[var(--pa-bg)]"
                            onClick={() => addZona(z)}
                          >
                            {z}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>

              <div className="mt-3">
                <div className={label}>Tipo de inmueble</div>
                <div className="flex flex-wrap gap-1.5">
                  {PROPERTY_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTipo(t)}
                      className={chipClass(client.tiposInmueble.includes(t))}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3">
                <div className={label}>Forma de pago</div>
                <div className="flex rounded-[10px] bg-[var(--pa-bg-alt)] p-[3px]">
                  {PAYMENT_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onPatch({ formaPago: p.id })}
                      className={`flex-1 rounded-[8px] px-2 py-1.5 text-[12px] font-bold ${
                        client.formaPago === p.id
                          ? "bg-white text-[var(--pa-navy)] shadow-[0_1px_3px_rgba(16,24,32,.12)]"
                          : "text-[var(--pa-text-secondary)]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <WhatsAppSeccion clienteId={client.id} token={token ?? undefined} />

            <div className={section}>
              <div className={sectionTitle}>Actividad</div>
              <div className="mt-2.5">
                {activityTimeline.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--pa-faint)]">Sin actividad todavía.</p>
                ) : (
                  activityTimeline.map((row, i) => {
                    const isFirst = i === 0;
                    const isDiscard =
                      row.kind === "event" && row.event.estadoNuevo === "descartado";
                    const dotColor = isFirst ? "#0A3D62" : isDiscard ? "#C23B2B" : "#C9D0D7";
                    const isLast = i === activityTimeline.length - 1;
                    const title =
                      row.kind === "event"
                        ? eventText(
                            row.event,
                            isFirst && isDiscard ? discardReasonLabel : null,
                          )
                        : actividadText(row.actividad);
                    return (
                      <div key={`${row.fecha}-${i}-${row.kind}`} className="flex gap-3">
                        <div className="flex w-[10px] shrink-0 flex-col items-center">
                          <span
                            className="h-[10px] w-[10px] shrink-0 rounded-full border-2"
                            style={{
                              borderColor: dotColor,
                              background: isFirst ? dotColor : "#fff",
                            }}
                          />
                          {!isLast ? <span className="w-[2px] flex-1 bg-[var(--pa-bg-alt)]" /> : null}
                        </div>
                        <div className="min-w-0 flex-1 pb-3.5">
                          <div className="text-[12.5px] font-bold text-[var(--pa-ink)]">{title}</div>
                          <div className="text-[11.5px] text-[var(--pa-faint)]">
                            {formatActivityDate(row.fecha)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {error ? (
          <div className="shrink-0 border-t border-[var(--pa-bg-alt)] bg-[var(--pa-danger-bg)] px-6 py-2 text-center text-[11px] font-semibold text-[var(--pa-danger)]">
            No se pudo guardar: {error}
          </div>
        ) : busy ? (
          <div className="shrink-0 border-t border-[var(--pa-bg-alt)] px-6 py-2 text-center text-[11px] font-semibold text-[var(--pa-muted)]">
            Guardando…
          </div>
        ) : null}
      </div>
    </>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12.04 2c-5.52 0-10 4.48-10 10 0 1.76.46 3.48 1.34 5l-1.42 5.18 5.3-1.39a9.95 9.95 0 0 0 4.78 1.22h.01c5.52 0 10-4.48 10-10s-4.49-10.01-10.01-10.01Zm0 18.17h-.01a8.17 8.17 0 0 1-4.16-1.14l-.3-.18-3.14.82.84-3.06-.2-.31a8.14 8.14 0 0 1-1.25-4.3c0-4.51 3.67-8.17 8.18-8.17 2.18 0 4.23.85 5.78 2.4a8.1 8.1 0 0 1 2.39 5.78c0 4.51-3.67 8.16-8.13 8.16Zm4.47-6.12c-.25-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.25-.63.79-.78.95-.14.16-.28.18-.53.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.28.37-.42.12-.14.16-.25.25-.41.08-.16.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.42-.55-.42-.14 0-.3-.01-.46-.01-.16 0-.43.06-.65.31-.22.25-.86.84-.86 2.05 0 1.21.88 2.38 1 2.54.12.16 1.73 2.64 4.2 3.7.59.25 1.04.4 1.4.52.59.19 1.12.16 1.54.1.47-.07 1.44-.59 1.64-1.15.2-.57.2-1.05.14-1.15-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}


/** Conversación de WhatsApp del cliente (épica 071). Solo aparece si hay. */
function WhatsAppSeccion({ clienteId, token }: { clienteId: string; token?: string }) {
  return (
    <ConversacionWhatsApp
      clienteId={clienteId}
      token={token}
      envoltorio={(contenido) => (
        <div className={section}>
          <div className={sectionTitle}>WhatsApp</div>
          <div className="mt-2.5">{contenido}</div>
        </div>
      )}
    />
  );
}
