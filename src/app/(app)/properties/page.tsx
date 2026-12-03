"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, Trash2 } from "lucide-react";
import { useAgentView } from "@/features/agentView/AgentViewProvider";
import { useAuth } from "@/features/auth/AuthProvider";
import { propertiesService, fichasService } from "@/services";
import type { CicloVida, Property } from "@/services/interfaces/properties";
import { CompletenessBar } from "@/components/CompletenessBar";
import { CoverImage } from "@/components/CoverImage";
import { FilterDropdown } from "@/components/FilterDropdown";
import {
  isPriceRangeActive,
  matchesPriceRange,
  PriceRangeFilter,
  type PriceRange,
} from "@/components/PriceRangeFilter";
import { formatPrice } from "@/lib/format";
import { capturedAtLabel } from "@/lib/formatCapturedAt";
import { formatMissingFields, INICIO_PENDIENTES_COMPLETENESS_MAX } from "@/lib/completeness";
import {
  buildMunicipioOptions,
  propertyMatchesMunicipio,
} from "@/lib/municipio";
import { matchesPropertySearch } from "@/lib/propertySearch";
import {
  PaginationBar,
  PropertyListSkeleton,
  PropertySearchInput,
  ViewToggle,
} from "@/components/properties/PropertyListUi";
import { DeletePropertyDialog } from "@/components/DeletePropertyDialog";
import { PropertyDeletePendingBanner } from "@/components/PropertyDeletePendingBanner";
import { Toast } from "@/components/Toast";
import { ApiError } from "@/services/http/client";
import { PAGE_SIZE_OPTIONS, usePagination } from "@/hooks/usePagination";
import { WasiImportModal } from "@/features/properties/WasiImportModal";

const FILTER_TYPES = ["Todos", "Apartamento", "Casa", "Local", "Lote", "Oficina", "Finca"];
const FILTER_ESTADOS = ["Todos", "Incompleto", "Casi listo", "Completo"];
const CICLO_CHIPS: { id: CicloVida; label: string }[] = [
  { id: "activa", label: "Activas" },
  { id: "inactiva", label: "Inactivas" },
  { id: "eliminada", label: "Papelera" },
];

type FilterKey = "tipo" | "municipio" | "estado" | "precio";

export default function PropertiesPage() {
  const { token } = useAuth();
  const { viewAgenteId } = useAgentView();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [view, setView] = useState<"table" | "cards">("table");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [deletePendingNotice, setDeletePendingNotice] = useState(false);
  const [search, setSearch] = useState("");
  const [tipoFilter, setTipoFilter] = useState("Todos");
  const [municipioFilter, setMunicipioFilter] = useState("Todos");
  const [estadoFilter, setEstadoFilter] = useState("Todos");
  const [priceRange, setPriceRange] = useState<PriceRange>({ min: "", max: "" });
  const [openFilter, setOpenFilter] = useState<FilterKey | null>(null);
  const [shortcutFaltanDatos, setShortcutFaltanDatos] = useState(false);
  const [debajo50Inicio, setDebajo50Inicio] = useState(false);
  const [creatingFromLead, setCreatingFromLead] = useState(false);
  const leadHandledRef = useRef<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type?: "error" } | null>(
    null,
  );
  const [wasiImportOpen, setWasiImportOpen] = useState(false);
  const [cicloVida, setCicloVida] = useState<CicloVida>("activa");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const filtro = params.get("filtro");
    const umbral = params.get("umbral");
    if (filtro === "incompletas" || umbral === "50") {
      setDebajo50Inicio(true);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const leadRaw = params.get("crearDesdeLead");
    if (!leadRaw || !token || creatingFromLead) return;
    // Guardia síncrona: el estado `creatingFromLead` no alcanza a cortar la
    // segunda ejecución del efecto (StrictMode / re-render antes del commit)
    // y se podían crear dos fichas desde el mismo lead.
    if (leadHandledRef.current === leadRaw) return;
    const leadId = Number(leadRaw);
    if (!Number.isFinite(leadId)) return;
    leadHandledRef.current = leadRaw;
    setCreatingFromLead(true);
    fichasService
      .createFromLead(leadId, token)
      .then((ficha) => {
        void queryClient.invalidateQueries({ queryKey: ["properties"] });
        setToast({ message: "Propiedad creada desde el lead. Abriendo ficha…" });
        router.replace(`/properties/${ficha.id}`);
      })
      .catch((err) => {
        setCreatingFromLead(false);
        const params = new URLSearchParams(window.location.search);
        params.delete("crearDesdeLead");
        const q = params.toString();
        router.replace(q ? `/properties?${q}` : "/properties");
        setToast({
          message:
            err instanceof Error
              ? err.message
              : "No se pudo crear la propiedad desde el lead.",
          type: "error",
        });
      });
  }, [token, router, queryClient, creatingFromLead]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["properties", cicloVida],
    queryFn: () => propertiesService.list(token ?? undefined, { cicloVida }),
  });

  const municipioOptions = useMemo(
    () => buildMunicipioOptions((data ?? []).map((p) => p.municipio)),
    [data],
  );

  const filtered = useMemo(() => {
    const municipioKey =
      municipioFilter === "Todos" ? null : municipioFilter;
    return (data ?? []).filter((p) => {
      if (tipoFilter !== "Todos" && p.tipo !== tipoFilter) return false;
      if (!propertyMatchesMunicipio(p.municipio, municipioKey)) return false;
      if (estadoFilter === "Incompleto" && p.completeness >= 70) return false;
      if (debajo50Inicio && p.completeness >= INICIO_PENDIENTES_COMPLETENESS_MAX)
        return false;
      if (estadoFilter === "Casi listo" && (p.completeness < 70 || p.completeness >= 100))
        return false;
      if (estadoFilter === "Completo" && p.completeness < 100) return false;
      if (!matchesPriceRange(p.precio, priceRange)) return false;
      if (viewAgenteId && p.ownerAgenteId !== viewAgenteId) return false;
      if (shortcutFaltanDatos && p.completeness >= 100) return false;
      return matchesPropertySearch(p, search);
    });
  }, [
    data,
    search,
    tipoFilter,
    municipioFilter,
    estadoFilter,
    priceRange,
    viewAgenteId,
    shortcutFaltanDatos,
    debajo50Inicio,
  ]);

  // Menor completitud primero — son las que más urge completar.
  const sorted = useMemo(
    () => [...filtered].sort((a, b) => a.completeness - b.completeness),
    [filtered],
  );

  const { page, setPage, totalPages, pageSize, setPageSize, offset } =
    usePagination(sorted.length, "proagent.properties.pageSize");
  const pageItems = useMemo(
    () => sorted.slice(offset, offset + pageSize),
    [sorted, offset, pageSize],
  );

  const hasActiveFilters =
    tipoFilter !== "Todos" ||
    municipioFilter !== "Todos" ||
    estadoFilter !== "Todos" ||
    isPriceRangeActive(priceRange) ||
    search.trim().length > 0 ||
    shortcutFaltanDatos ||
    debajo50Inicio;

  const clearFilters = () => {
    setTipoFilter("Todos");
    setMunicipioFilter("Todos");
    setEstadoFilter("Todos");
    setPriceRange({ min: "", max: "" });
    setSearch("");
    setShortcutFaltanDatos(false);
    setDebajo50Inicio(false);
    setOpenFilter(null);
  };

  const deleteMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      motivo: string;
      detalle?: string;
    }) =>
      propertiesService.delete(payload.id, token ?? undefined, {
        motivo: payload.motivo,
        detalle: payload.detalle,
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      setDeletePendingNotice(result.pendiente);
      setToast({
        message: result.pendiente
          ? "En papelera. Marketplace puede tardar en cerrar el anuncio."
          : "Propiedad movida a la papelera (6 meses).",
      });
    },
    onError: (err) => {
      setToast({
        message:
          err instanceof ApiError && err.message
            ? err.message
            : "No se pudo eliminar. Si ves canales inactivos, recarga e inténtalo de nuevo.",
        type: "error",
      });
    },
    onSettled: () => {
      setDeletingId(null);
      setDeleteTarget(null);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => propertiesService.restore(id, token ?? undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      setToast({ message: "Propiedad restaurada al inventario activo." });
    },
    onError: (err) => {
      setToast({
        message:
          err instanceof ApiError && err.message
            ? err.message
            : "No se pudo restaurar.",
        type: "error",
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      propertiesService.create(
        { titulo: "Nueva propiedad", municipio: "Medellín" },
        token ?? undefined,
      ),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      router.push(`/properties/${created.id}`);
    },
  });

  const open = (p: Property) => router.push(`/properties/${p.id}`);

  const onDelete = (p: Property) => {
    setDeleteTarget(p);
  };

  const onCreate = () => createMutation.mutate();

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-extrabold text-[var(--pa-ink)]">
            Inventario
          </h1>
          <p className="mt-1 text-[13px] text-[var(--pa-muted)]">
            {isLoading
              ? "Cargando inventario…"
              : `${filtered.length} de ${data?.length ?? 0} inmuebles · ${
                  CICLO_CHIPS.find((c) => c.id === cicloVida)?.label ?? "Activas"
                }`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setWasiImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--pa-border)] bg-[var(--pa-surface)] px-4 py-2.5 text-[13px] font-semibold text-[var(--pa-navy)] hover:bg-[var(--pa-bg)]"
          >
            <Download size={14} strokeWidth={2.4} aria-hidden />
            Importar de WASI
          </button>
          <button
            type="button"
            onClick={onCreate}
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--pa-navy)] px-4 py-2.5 text-[13px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden />
            {createMutation.isPending ? "Creando…" : "Nueva propiedad"}
          </button>
          <ViewToggle view={view} onView={setView} />
        </div>
      </div>

      <div className="mb-6 rounded-xl border border-[#E4E8EC] bg-[var(--pa-surface)] p-3">
        <div className="mb-3 flex flex-wrap gap-2">
          {CICLO_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setCicloVida(chip.id)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-semibold ${
                cicloVida === chip.id
                  ? "bg-[var(--pa-navy)] text-white"
                  : "bg-[var(--pa-bg)] text-[var(--pa-ink)] hover:bg-[var(--pa-border)]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <div className="mb-3">
          <PropertySearchInput value={search} onChange={setSearch} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShortcutFaltanDatos((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
              shortcutFaltanDatos
                ? "bg-[#FCEEE0] text-[#8A4E12]"
                : "bg-[#FCEEE0]/60 text-[#8A4E12] hover:bg-[#FCEEE0]"
            }`}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97B2B]"
              aria-hidden
            />
            Faltan datos
          </button>
          {debajo50Inicio ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEEE0] px-4 py-2 text-[13px] font-semibold text-[#8A4E12]">
              Debajo de {INICIO_PENDIENTES_COMPLETENESS_MAX}%
            </span>
          ) : null}
          <span className="hidden h-6 w-px bg-[var(--pa-border)] sm:block" aria-hidden />
          <FilterDropdown
          label={`Tipo${tipoFilter !== "Todos" ? `: ${tipoFilter}` : ""}`}
          active={tipoFilter !== "Todos"}
          open={openFilter === "tipo"}
          onToggle={() =>
            setOpenFilter((f) => (f === "tipo" ? null : "tipo"))
          }
          onClose={() => setOpenFilter(null)}
          options={FILTER_TYPES.map((v) => ({ value: v, label: v }))}
          selected={tipoFilter}
          onSelect={setTipoFilter}
        />
        <FilterDropdown
          label={`Municipio${
            municipioFilter !== "Todos"
              ? `: ${municipioOptions.find((m) => m.key === municipioFilter)?.label ?? municipioFilter}`
              : ""
          }`}
          active={municipioFilter !== "Todos"}
          open={openFilter === "municipio"}
          onToggle={() =>
            setOpenFilter((f) => (f === "municipio" ? null : "municipio"))
          }
          onClose={() => setOpenFilter(null)}
          options={[
            { value: "Todos", label: "Todos" },
            ...municipioOptions.map((m) => ({
              value: m.key,
              label: m.label,
            })),
          ]}
          selected={municipioFilter}
          onSelect={setMunicipioFilter}
        />
        <FilterDropdown
          label={`Estado${estadoFilter !== "Todos" ? `: ${estadoFilter}` : ""}`}
          active={estadoFilter !== "Todos"}
          open={openFilter === "estado"}
          onToggle={() =>
            setOpenFilter((f) => (f === "estado" ? null : "estado"))
          }
          onClose={() => setOpenFilter(null)}
          options={FILTER_ESTADOS.map((v) => ({ value: v, label: v }))}
          selected={estadoFilter}
          onSelect={setEstadoFilter}
        />
        <PriceRangeFilter
          range={priceRange}
          onChange={setPriceRange}
          open={openFilter === "precio"}
          onToggle={() =>
            setOpenFilter((f) => (f === "precio" ? null : "precio"))
          }
          onClose={() => setOpenFilter(null)}
        />
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={clearFilters}
            className="text-[13px] font-semibold text-[var(--pa-navy)] underline"
          >
            Limpiar filtros
          </button>
        ) : null}
          <span className="ml-auto hidden text-[12px] font-medium text-[var(--pa-muted)] lg:inline">
            4 filtros disponibles
          </span>
        </div>
      </div>

      {deleteMutation.isError && (
        <p className="mb-4 text-sm text-[var(--pa-danger)]">
          {deleteMutation.error instanceof ApiError && deleteMutation.error.message
            ? deleteMutation.error.message
            : "No se pudo eliminar la propiedad."}
        </p>
      )}
      {deletePendingNotice ? (
        <PropertyDeletePendingBanner
          variant="list"
          onDismiss={() => setDeletePendingNotice(false)}
        />
      ) : null}
      {createMutation.isError && (
        <p className="mb-4 text-sm text-[var(--pa-danger)]">
          No se pudo crear la propiedad.
        </p>
      )}

      {isLoading && <PropertyListSkeleton />}
      {isError && (
        <p className="text-sm text-[var(--pa-danger)]">
          No se pudieron cargar las propiedades.
        </p>
      )}

      {data && data.length === 0 && (
        <EmptyState
          onCreate={onCreate}
          creating={createMutation.isPending}
        />
      )}

      {data && data.length > 0 && filtered.length === 0 && (
        <p className="text-sm text-[var(--pa-muted)]">
          Ningún inmueble coincide con los filtros.
        </p>
      )}

      {filtered.length > 0 && view === "cards" && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
          {pageItems.map((p) => (
            <PropertyCard
              key={p.id}
              p={p}
              onClick={() => open(p)}
              onDelete={() => onDelete(p)}
              onRestore={() => restoreMutation.mutate(p.id)}
              deleting={deletingId === p.id}
              restoring={restoreMutation.isPending && restoreMutation.variables === p.id}
            />
          ))}
        </div>
      )}

      {filtered.length > 0 && view === "table" && (
        <PropertyTable
          properties={pageItems}
          startIndex={offset}
          onOpen={open}
          onDelete={onDelete}
          onRestore={(p) => restoreMutation.mutate(p.id)}
          deletingId={deletingId}
          restoringId={
            restoreMutation.isPending ? restoreMutation.variables ?? null : null
          }
        />
      )}

      {filtered.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--pa-border)]">
          <PaginationBar
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            total={filtered.length}
          />
        </div>
      )}

      {creatingFromLead ? (
        <p className="mb-4 text-[13px] font-semibold text-[var(--pa-navy)]">
          Creando propiedad desde el lead…
        </p>
      ) : null}

      <DeletePropertyDialog
        open={deleteTarget !== null}
        titulo={deleteTarget?.titulo ?? ""}
        busy={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={(payload) => {
          if (!deleteTarget) return;
          setDeletingId(deleteTarget.id);
          deleteMutation.mutate({
            id: deleteTarget.id,
            motivo: payload.motivo,
            detalle: payload.detalle,
          });
        }}
      />
      {toast ? (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      ) : null}
      {wasiImportOpen ? (
        <WasiImportModal
          token={token ?? undefined}
          viewAsAgenteId={viewAgenteId}
          onClose={() => setWasiImportOpen(false)}
        />
      ) : null}
    </div>
  );
}

function PropertyCard({
  p,
  onClick,
  onDelete,
  onRestore,
  deleting,
  restoring,
}: {
  p: Property;
  onClick: () => void;
  onDelete: () => void;
  onRestore: () => void;
  deleting: boolean;
  restoring: boolean;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-3.5 text-left transition-shadow hover:shadow-sm">
      <button type="button" onClick={onClick} className="text-left">
        <div className="relative mb-3.5 h-[150px] overflow-hidden rounded-xl">
          <CoverImage
            url={p.portadaUrl}
            alt={p.titulo}
            className="h-full w-full"
            placeholderClassName="h-full w-full"
          />
          <span className="absolute left-2.5 top-2.5 rounded-md bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[var(--pa-ink)]">
            {p.code}
          </span>
        </div>
        <div className="mb-1 line-clamp-1 text-sm font-bold text-[var(--pa-ink)]">
          {p.titulo}
        </div>
        <div className="mb-2.5 text-xs text-[var(--pa-muted)]">
          {p.tipo} · {p.intent} · {p.municipio}
        </div>
        {capturedAtLabel(p.capturedAt) ? (
          <div className="mb-2 text-[11px] text-[var(--pa-muted)]">
            {capturedAtLabel(p.capturedAt)}
          </div>
        ) : null}
        <div className="mb-3 text-[15px] font-extrabold text-[var(--pa-navy)]">
          {formatPrice(p.precio, p.esArriendo)}
        </div>
        {p.cicloVida === "eliminada" && p.motivoEliminacionEtiqueta ? (
          <p className="mb-2 text-[11px] font-semibold text-[var(--pa-muted)]">
            Motivo: {p.motivoEliminacionEtiqueta}
          </p>
        ) : null}
        <div className="mb-3">
          <CompletenessBar value={p.completeness} />
          {p.missingFields.length > 0 ? (
            <p className="mt-1 line-clamp-2 text-[11px] text-[var(--pa-warning-ink)]">
              Falta: {formatMissingFields(p.missingFields)}
            </p>
          ) : null}
        </div>
      </button>
      {p.cicloVida === "eliminada" ? (
        <button
          type="button"
          onClick={onRestore}
          disabled={restoring}
          className="mt-3 self-start text-xs font-bold text-[var(--pa-navy)] hover:underline disabled:opacity-50"
        >
          {restoring ? "Restaurando…" : "Restaurar"}
        </button>
      ) : (
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          className="mt-3 self-start text-xs font-bold text-[var(--pa-danger)] hover:underline disabled:opacity-50"
        >
          {deleting ? "Moviendo…" : "Eliminar"}
        </button>
      )}
    </div>
  );
}

function PropertyTable({
  properties,
  startIndex = 0,
  onOpen,
  onDelete,
  onRestore,
  deletingId,
  restoringId,
}: {
  properties: Property[];
  startIndex?: number;
  onOpen: (p: Property) => void;
  onDelete: (p: Property) => void;
  onRestore: (p: Property) => void;
  deletingId: string | null;
  restoringId: string | null;
}) {
  const cols =
    "grid-cols-[36px_64px_minmax(0,2fr)_minmax(92px,1fr)_minmax(124px,1.1fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_44px]";
  return (
    <div className="rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)]">
      <div
        className={`sticky top-0 z-10 grid ${cols} gap-3 rounded-t-2xl border-b border-[var(--pa-border)] bg-[var(--pa-bg)] px-5 py-3.5 text-[11px] font-bold uppercase tracking-wide text-[var(--pa-muted)]`}
      >
        <div className="truncate">#</div>
        <div />
        <div className="truncate">Título</div>
        <div className="truncate">Tipo</div>
        <div className="truncate">Precio</div>
        <div className="truncate">Ubicación</div>
        <div className="truncate">Barrio / zona / conjunto</div>
        <div className="truncate">Completitud</div>
        <div />
      </div>
      {properties.map((p, index) => (
        <div
          key={p.id}
          className={`grid w-full ${cols} items-center gap-3 border-b border-[var(--pa-bg-alt)] px-5 py-3 last:rounded-b-2xl last:border-b-0 hover:bg-[var(--pa-bg)]`}
        >
          <div className="text-[12px] font-bold tabular-nums text-[var(--pa-faint)]">
            {startIndex + index + 1}
          </div>
          <button
            type="button"
            onClick={() => onOpen(p)}
            className="h-11 w-11 overflow-hidden rounded-lg"
            aria-label={`Abrir ${p.titulo}`}
          >
            <CoverImage
              url={p.portadaUrl}
              alt=""
              className="h-full w-full"
              placeholderClassName="h-11 w-11"
            />
          </button>
          <button type="button" onClick={() => onOpen(p)} className="min-w-0 text-left">
            <div className="truncate text-[13px] font-bold text-[var(--pa-ink)]">
              {p.titulo}
            </div>
            <div className="truncate text-[11px] text-[var(--pa-faint)]">{p.code}</div>
            {capturedAtLabel(p.capturedAt) ? (
              <div className="truncate text-[10px] text-[var(--pa-muted)]">
                {capturedAtLabel(p.capturedAt)}
              </div>
            ) : null}
            {p.cicloVida === "eliminada" && p.motivoEliminacionEtiqueta ? (
              <div className="truncate text-[10px] font-semibold text-[var(--pa-muted)]">
                Motivo: {p.motivoEliminacionEtiqueta}
              </div>
            ) : null}
          </button>
          <button type="button" onClick={() => onOpen(p)} className="min-w-0 text-left text-xs text-[var(--pa-muted)]">
            <span className="block truncate">{p.tipo}</span>
            <span className="block truncate text-[11px] text-[var(--pa-faint)]">{p.intent}</span>
          </button>
          {/* El precio es el dato clave: nunca truncado (antes «$ 210.000.…» a 1366 px). */}
          <button type="button" onClick={() => onOpen(p)} className="whitespace-nowrap text-left text-[13px] font-bold tabular-nums text-[var(--pa-navy)]">
            {formatPrice(p.precio, p.esArriendo)}
          </button>
          <button type="button" onClick={() => onOpen(p)} className="truncate text-left text-xs text-[var(--pa-muted)]">
            {p.municipio}
          </button>
          <button type="button" onClick={() => onOpen(p)} className="truncate text-left text-xs text-[var(--pa-muted)]">
            {p.barrio || "—"}
          </button>
          <button type="button" onClick={() => onOpen(p)} className="min-w-0 text-left">
            <CompletenessBar value={p.completeness} compact />
            <span className="text-[11px] font-bold text-[var(--pa-muted)]">
              {p.completeness}%
            </span>
            {p.missingFields.length > 0 ? (
              <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--pa-warning-ink)]">
                Falta: {formatMissingFields(p.missingFields)}
              </p>
            ) : null}
          </button>
          {p.cicloVida === "eliminada" ? (
            <button
              type="button"
              onClick={() => onRestore(p)}
              disabled={restoringId === p.id}
              aria-label={`Restaurar ${p.titulo || p.code}`}
              title="Restaurar"
              className="justify-self-end text-[11px] font-bold text-[var(--pa-navy)] hover:underline disabled:opacity-50"
            >
              {restoringId === p.id ? "…" : "Restaurar"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDelete(p)}
              disabled={deletingId === p.id}
              aria-label={`Eliminar ${p.titulo || p.code}`}
              title="Mover a papelera"
              className="flex h-8 w-8 items-center justify-center justify-self-end rounded-lg text-[var(--pa-muted)] transition-colors hover:bg-[var(--pa-danger-bg)] hover:text-[var(--pa-danger)] disabled:opacity-50"
            >
              {deletingId === p.id ? "…" : <Trash2 size={16} aria-hidden />}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  onCreate,
  creating,
}: {
  onCreate: () => void;
  creating?: boolean;
}) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-dashed border-[#D7DCE1] bg-[var(--pa-surface)] px-10 py-20 text-center">
      <div className="mb-5 h-16 w-16 rounded-2xl bg-[var(--pa-bg-alt)]" />
      <div className="mb-2 text-[17px] font-extrabold text-[var(--pa-ink)]">
        Aún no tienes inmuebles captados
      </div>
      <div className="mb-6 max-w-[340px] text-[13px] text-[var(--pa-muted)]">
        Registra tu primer inmueble para empezar a publicarlo en tus canales.
      </div>
      <button
        type="button"
        onClick={onCreate}
        disabled={creating}
        className="rounded-[10px] bg-[var(--pa-navy)] px-5 py-3 text-[13px] font-bold text-white disabled:opacity-50"
      >
        {creating ? "Creando…" : "Registrar el primero"}
      </button>
    </div>
  );
}
