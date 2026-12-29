"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { Maximize2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  channelsService,
  driveFieldOptionsService,
  marketplaceLoginService,
  propertiesService,
  publicationsService,
  wasiCiudadesService,
  wasiFeaturesService,
  wasiLocalidadesService,
  wasiZonasService,
} from "@/services";
import type {
  Condition,
  Intent,
  Property,
} from "@/services/interfaces/properties";
import { DISPOSICIONES, ORIENTACIONES } from "@/services/interfaces/properties";
import { applyIntentToTitle } from "@/lib/intent";
import { matchesWasiOption, optionInList } from "@/lib/wasiLocation";
import {
  applyToggleRepublishDefaults,
  publishedOptInChannelsFromProperty,
} from "@/lib/channelRepublishDefaults";
import type {
  ChannelResult,
  ChannelResultStatus,
  PlatformContent,
  Publication,
} from "@/services/interfaces/publications";
import type { ChannelConnection } from "@/services/interfaces/channels";
import {
  CHANNEL_META,
  CHANNEL_ORDER,
  STATUS_META,
  type ChannelId,
  type ChannelStatus,
} from "@/design-system/channels";
import { ChannelLogo } from "@/components/ChannelLogo";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Spinner } from "@/components/Spinner";
import { WasiFeaturesCheckboxes } from "@/components/properties/WasiFeaturesCheckboxes";
import { WasiLocationCombobox } from "@/components/properties/WasiLocationCombobox";
import { DeletePropertyDialog } from "@/components/DeletePropertyDialog";
import { PropertyDeletePendingBanner } from "@/components/PropertyDeletePendingBanner";
import { formatPrice, formatThousandsInput } from "@/lib/format";
import {
  formatReelActionError,
  MIN_REEL_PHOTOS,
  REEL_SLOT_COUNT,
  reelGenerateBlockers,
} from "@/lib/reel";
import { capturedAtLabel } from "@/lib/formatCapturedAt";
import {
  adminFeeMissingFromDraft,
  checklistForTipo,
  formatDriveMissingFields,
  formatMissingFields,
  isDrivePublishReady,
  isFieldComplete,
  isResidentialTipo,
  isWasiPublishReady,
  missingFieldsFromDraft,
  DRIVE_PUBLISH_HINT,
  WASI_PUBLISH_HINT,
  WASI_IMPORTED_PUBLISH_HINT,
} from "@/lib/completeness";
import {
  validateWasiTitle,
  wasiTitleCounterTone,
  wasiTitleLength,
  WASI_TITLE_MAX_LENGTH,
} from "@/lib/wasiTitle";
import {
  DRIVE_PARKING_OPTIONS,
  DRIVE_PROPERTY_LIENS_OPTIONS,
} from "@/lib/driveFieldOptions";
import {
  DEFAULT_TIMEZONE,
  buildScheduleIso,
  formatScheduledFor,
  scheduleValidationError,
  tomorrowDateString,
} from "@/lib/schedule";
import {
  initialWizardStep,
  pickCanonicalPublication,
} from "@/lib/publicationResolve";
import { ApiError } from "@/services/http/client";
import { formatChannelDurationLine, formatChannelResultMeta } from "@/lib/channelResults";
import {
  isChannelPersonalized,
  platformContentForChannel,
} from "@/lib/publicationContent";
import { usePublicationPoll } from "@/hooks/usePublicationPoll";
import { PhotoEditorModal } from "@/features/properties/photo-editor/PhotoEditorModal";
import { normalizeStalePhotoChannel } from "@/lib/photoEdit";

type StepId =
  | "content"
  | "photos"
  | "channels"
  | "customize"
  | "preview"
  | "results";

const STEPS: { id: StepId; label: string }[] = [
  { id: "content", label: "Contenido" },
  { id: "photos", label: "Fotos y Video" },
  { id: "channels", label: "Canales" },
  { id: "customize", label: "Personalizar" },
  { id: "preview", label: "Vista previa" },
  { id: "results", label: "Resultados" },
];

const label = "mb-1.5 text-xs font-bold text-[var(--pa-muted)]";
const input =
  "w-full rounded-[10px] border border-[var(--pa-border)] bg-[var(--pa-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--pa-ink)] outline-none focus:border-[var(--pa-navy)]";

// Estrato socioeconómico colombiano: 1 a 6, sin excepciones por tipo de
// inmueble (mismo criterio que WASI/backend/completeness.py).
const ESTRATO_OPTIONS = ["1", "2", "3", "4", "5", "6"];

function mapResultStatus(status: ChannelResultStatus): ChannelStatus {
  if (status === "published") return "published";
  if (status === "imported") return "imported";
  if (status === "failed") return "error";
  if (status === "publishing" || status === "pending") return "progress";
  if (status === "scheduled") return "progress";
  if (status === "waiting" || status === "unavailable") return "none";
  return "none";
}

function channelResultChipLabel(
  apiStatus: ChannelResultStatus,
  uiStatus: ChannelStatus,
): string {
  if (apiStatus === "scheduled") return "Programado";
  if (apiStatus === "publishing" || apiStatus === "pending") {
    return "En proceso";
  }
  return STATUS_META[uiStatus].label;
}

type ContentFormSnapshot = {
  titulo: string;
  descripcion: string;
  telefonoContacto: string;
  nombreContacto: string;
  numeroApartamento: string;
  municipio: string;
  barrio: string;
  /** Sector/Localidad de WASI (ej. "Engativá" dentro de "Bogotá D.C.") —
   * "" para ciudades sin localidades. */
  localidad: string;
  /** id_zone del catálogo oficial de WASI cuando `barrio` se eligió de ahí
   * — ver ContentStep, combobox "Barrio / zona / conjunto". */
  wasiIdZone: number | null;
  tipo: string;
  intent: Intent;
  condicion: Condition | null;
  precio: string;
  alcobas: string;
  banos: string;
  parqueaderos: string;
  estrato: string;
  piso: string;
  areaM2: string;
  areaPrivada: string;
  areaConstruida: string;
  nombreConjunto: string;
  administracion: string;
  anioConstruccion: string;
  disposicion: string;
  orientacion: string;
  areaBalcon: string;
  apartamentosPorPiso: string;
  pisosEdificio: string;
  direccion: string;
  codigoPostal: string;
  featureIds: number[];
  predial: string;
  afectacionesInmueble: string;
  afectacionesDetalle: string;
  observacionesInmueble: string;
  precioMinimoCliente: string;
  puntosFavorablesExternos: string;
  puntosFavorablesInternos: string;
  detalleParqueadero: string;
  frenteFondoM: string;
};

function emptyContentForm(): ContentFormSnapshot {
  return {
    titulo: "",
    descripcion: "",
    telefonoContacto: "",
    nombreContacto: "",
    numeroApartamento: "",
    municipio: "",
    barrio: "",
    localidad: "",
    wasiIdZone: null,
    tipo: "",
    intent: "Venta",
    condicion: null,
    precio: "",
    alcobas: "",
    banos: "",
    parqueaderos: "",
    estrato: "",
    piso: "",
    areaM2: "",
    areaPrivada: "",
    areaConstruida: "",
    nombreConjunto: "",
    administracion: "",
    anioConstruccion: "",
    disposicion: "",
    orientacion: "",
    areaBalcon: "",
    apartamentosPorPiso: "",
    pisosEdificio: "",
    direccion: "",
    codigoPostal: "",
    featureIds: [],
    predial: "",
    afectacionesInmueble: "",
    afectacionesDetalle: "",
    observacionesInmueble: "",
    precioMinimoCliente: "",
    puntosFavorablesExternos: "",
    puntosFavorablesInternos: "",
    detalleParqueadero: "",
    frenteFondoM: "",
  };
}

function snapshotFromProperty(property: Property): ContentFormSnapshot {
  return {
    titulo: property.titulo ?? "",
    descripcion: property.descripcion ?? "",
    telefonoContacto: property.telefonoContacto ?? "",
    nombreContacto: property.nombreContacto ?? "",
    numeroApartamento: property.numeroApartamento ?? "",
    municipio: property.municipio ?? "",
    barrio: property.barrio ?? "",
    localidad: property.localidad ?? "",
    wasiIdZone: property.wasiIdZone ?? null,
    tipo: property.tipo ?? "",
    intent: property.intent,
    condicion: property.condicion,
    precio: property.precio != null ? String(property.precio) : "",
    alcobas: property.alcobas != null ? String(property.alcobas) : "",
    banos: property.banos != null ? String(property.banos) : "",
    parqueaderos:
      property.parqueaderos != null ? String(property.parqueaderos) : "",
    estrato: property.estrato != null ? String(property.estrato) : "",
    piso: property.piso != null ? String(property.piso) : "",
    areaM2: property.areaM2 != null ? String(property.areaM2) : "",
    areaPrivada:
      property.areaPrivada != null ? String(property.areaPrivada) : "",
    areaConstruida:
      property.areaConstruida != null ? String(property.areaConstruida) : "",
    nombreConjunto: property.nombreConjunto ?? "",
    administracion:
      property.administracion != null ? String(property.administracion) : "",
    anioConstruccion:
      property.anioConstruccion != null ? String(property.anioConstruccion) : "",
    disposicion: property.disposicion ?? "",
    orientacion: property.orientacion ?? "",
    areaBalcon: property.areaBalcon != null ? String(property.areaBalcon) : "",
    apartamentosPorPiso:
      property.apartamentosPorPiso != null ? String(property.apartamentosPorPiso) : "",
    pisosEdificio: property.pisosEdificio != null ? String(property.pisosEdificio) : "",
    direccion: property.direccion ?? "",
    codigoPostal: property.codigoPostal ?? "",
    featureIds: [...(property.featureIds ?? [])],
    predial: property.predial ?? "",
    afectacionesInmueble: property.afectacionesInmueble ?? "",
    afectacionesDetalle: property.afectacionesDetalle ?? "",
    observacionesInmueble: property.observacionesInmueble ?? "",
    precioMinimoCliente: property.precioMinimoCliente ?? "",
    puntosFavorablesExternos: property.puntosFavorablesExternos ?? "",
    puntosFavorablesInternos: property.puntosFavorablesInternos ?? "",
    detalleParqueadero: property.detalleParqueadero ?? "",
    frenteFondoM: property.frenteFondoM ?? "",
  };
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function parsePrecioInput(v: string): number | null {
  const t = v.replace(/\./g, "").replace(/,/g, "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Número con decimales (superficie de balcón): acepta coma o punto decimal. */
function parseDecimalInput(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Regla de WASI: "La cantidad de pisos debe ser mayor o igual al nivel". */
function pisosEdificioError(piso: string, pisosEdificio: string): string | null {
  const p = parseIntInput(piso);
  const total = parseIntInput(pisosEdificio);
  if (p == null || total == null || total >= p) return null;
  return `La cantidad de pisos del edificio (${total}) debe ser mayor o igual al piso del inmueble (${p}).`;
}

function parseIntInput(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function featureIdsEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, i) => v === sb[i]);
}

function contentFormsEqual(a: ContentFormSnapshot, b: ContentFormSnapshot): boolean {
  return (
    a.titulo === b.titulo &&
    a.descripcion === b.descripcion &&
    a.telefonoContacto === b.telefonoContacto &&
    a.nombreContacto === b.nombreContacto &&
    a.numeroApartamento === b.numeroApartamento &&
    a.municipio === b.municipio &&
    a.barrio === b.barrio &&
    a.localidad === b.localidad &&
    a.wasiIdZone === b.wasiIdZone &&
    a.tipo === b.tipo &&
    a.intent === b.intent &&
    a.condicion === b.condicion &&
    a.precio === b.precio &&
    a.alcobas === b.alcobas &&
    a.banos === b.banos &&
    a.parqueaderos === b.parqueaderos &&
    a.estrato === b.estrato &&
    a.piso === b.piso &&
    a.areaM2 === b.areaM2 &&
    a.areaPrivada === b.areaPrivada &&
    a.areaConstruida === b.areaConstruida &&
    a.nombreConjunto === b.nombreConjunto &&
    a.administracion === b.administracion &&
    a.anioConstruccion === b.anioConstruccion &&
    a.disposicion === b.disposicion &&
    a.orientacion === b.orientacion &&
    a.areaBalcon === b.areaBalcon &&
    a.apartamentosPorPiso === b.apartamentosPorPiso &&
    a.pisosEdificio === b.pisosEdificio &&
    a.direccion === b.direccion &&
    a.codigoPostal === b.codigoPostal &&
    featureIdsEqual(a.featureIds, b.featureIds) &&
    a.predial === b.predial &&
    a.afectacionesInmueble === b.afectacionesInmueble &&
    a.afectacionesDetalle === b.afectacionesDetalle &&
    a.observacionesInmueble === b.observacionesInmueble &&
    a.precioMinimoCliente === b.precioMinimoCliente &&
    a.puntosFavorablesExternos === b.puntosFavorablesExternos &&
    a.puntosFavorablesInternos === b.puntosFavorablesInternos &&
    a.detalleParqueadero === b.detalleParqueadero &&
    a.frenteFondoM === b.frenteFondoM
  );
}

function formatActionError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  return fallback;
}

export default function PublishWizardPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token } = useAuth();
  const [step, setStep] = useState<StepId>("content");
  const [publication, setPublication] = useState<Publication | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingProperty, setDeletingProperty] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // true mientras se espera que el worker de la PC confirme el cierre del
  // anuncio de Marketplace (eliminación "pendiente" — ver backend
  // publication_remove.py, eliminar_propiedad_completa). La ficha sigue
  // viva hasta esa confirmación; sin este estado, un fallo de red o un PC
  // apagada hacía parecer que "no pasó nada" (bug real reportado por
  // Cristhian con la ficha F-41, 2026-10-04).
  const [deletePending, setDeletePending] = useState(false);
  const [deletePendingBannerVisible, setDeletePendingBannerVisible] = useState(true);

  // Mientras deletePending, confirma periódicamente si la propiedad ya
  // desapareció (404 = delete_ficha_completa ya corrió). Tope de 3 min
  // (36 × 5s) — más que suficiente: el worker de Marketplace pollea cada
  // ~60s y en pruebas reales confirma en menos de 90s.
  useEffect(() => {
    if (!deletePending) return;
    let cancelled = false;
    let attempts = 0;
    const poll = () => {
      attempts += 1;
      propertiesService
        .get(params.id, token ?? undefined)
        .then((prop) => {
          if (cancelled) return;
          if (prop.cicloVida === "eliminada") {
            queryClient.invalidateQueries({ queryKey: ["properties"] });
            router.push("/properties");
            return;
          }
          if (attempts < 36) {
            setTimeout(poll, 5000);
          } else {
            setDeletePending(false);
            setDeleteError(
              "Sigue eliminándose en segundo plano (esperando que tu PC cierre el anuncio de Marketplace) — está tardando más de lo normal, revisa en unos minutos.",
            );
          }
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof ApiError && err.status === 404) {
            queryClient.invalidateQueries({ queryKey: ["properties"] });
            router.push("/publications");
            return;
          }
          if (attempts < 36) setTimeout(poll, 5000);
        });
    };
    const t = setTimeout(poll, 3000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deletePending]);

  // Content form
  const [contentForm, setContentForm] = useState<ContentFormSnapshot>(emptyContentForm);
  const patchContent = (patch: Partial<ContentFormSnapshot>) =>
    setContentForm((prev) => ({ ...prev, ...patch }));
  const [savedContent, setSavedContent] = useState<ContentFormSnapshot | null>(
    null,
  );

  // Customize form
  const [sharedTitle, setSharedTitle] = useState("");
  const [sharedBody, setSharedBody] = useState("");
  const [platformContent, setPlatformContent] = useState<
    Partial<Record<ChannelId, { title: string; body: string }>>
  >({});

  // Channels
  const [selectedChannels, setSelectedChannels] = useState<
    Record<ChannelId, boolean>
  >({
    wasi: true,
    facebook: true,
    instagram: true,
    whatsapp: false,
    entrega: false,
    web: false,
    wasi_secundario: false,
  });
  const [savedSelectedChannels, setSavedSelectedChannels] = useState<
    Record<ChannelId, boolean> | null
  >(null);
  const [savedCustomizeSnapshot, setSavedCustomizeSnapshot] = useState<{
    sharedTitle: string;
    sharedBody: string;
    platformContent: Partial<Record<ChannelId, { title: string; body: string }>>;
  } | null>(null);
  const [republishedChannelIds, setRepublishedChannelIds] = useState<
    Set<ChannelId>
  >(() => new Set());

  const { data: channelConnections } = useQuery({
    queryKey: ["channel-connections"],
    queryFn: () => channelsService.list(token ?? undefined),
  });

  const {
    data: property,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["property", params.id],
    queryFn: () => propertiesService.get(params.id, token ?? undefined),
    enabled: Boolean(params.id),
    // Bug real (2026-09-02): otro asesor (ej. Andreina) edita título/descripción
    // de una ficha, pero quien la tenía abierta (o vuelve a ella luego) seguía
    // viendo la versión vieja indefinidamente. El default global de la app
    // (Providers.tsx: staleTime 30s + refetchOnWindowFocus:false, para no
    // golpear la API de más en el resto del dashboard) hace que una pestaña ya
    // montada nunca vuelva a pedir datos sola — nada dispara un refetch aunque
    // pase el staleTime, salvo un mount real o foco de ventana. Varias personas
    // editan la MISMA ficha en este dashboard, así que acá sí conviene refrescar
    // al volver a la pestaña y al montar de verdad, sin esperar 30s de gracia.
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    staleTime: 0,
  });

  // Seed form from property when loaded. Con refetchOnWindowFocus (arriba),
  // si otro asesor editó la ficha el refetch traía datos nuevos y este efecto
  // pisaba en silencio lo que el agente estaba escribiendo. Ahora: si el
  // formulario de la MISMA ficha tiene cambios sin guardar, se conservan y se
  // avisa; solo se re-siembra cuando no hay cambios locales o cambia la ficha.
  const contentFormRef = useRef(contentForm);
  contentFormRef.current = contentForm;
  const savedContentRef = useRef(savedContent);
  savedContentRef.current = savedContent;
  const seededPropertyIdRef = useRef<string | null>(null);
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState(false);
  useEffect(() => {
    if (!property) return;
    const snapshot = snapshotFromProperty(property);
    const saved = savedContentRef.current;
    const sameProperty = seededPropertyIdRef.current === property.id;
    const hasLocalEdits =
      saved !== null && !contentFormsEqual(contentFormRef.current, saved);
    if (sameProperty && hasLocalEdits) {
      if (!contentFormsEqual(snapshot, saved)) setRemoteUpdateNotice(true);
      return;
    }
    seededPropertyIdRef.current = property.id;
    setRemoteUpdateNotice(false);
    setContentForm(snapshot);
    setSavedContent(snapshot);
  }, [property]);

  // Create draft when property id is available; deps omit full property
  // object so query invalidation does not recreate the draft mid-wizard.
  useEffect(() => {
    if (!property) return;
    const propId = property.id;
    const seedTitle = property.titulo;
    const seedBody = property.descripcion;
    let cancelled = false;
    setPublication(null);
    setDraftBusy(true);
    setDraftError(null);

    publicationsService
      .list("all", token ?? undefined)
      .then(async (all) => {
        if (cancelled) return;
        let pub = pickCanonicalPublication(all, propId);
        if (!pub) {
          pub = await publicationsService.createDraft(propId, token ?? undefined);
        } else {
          pub = await publicationsService.get(pub.id, token ?? undefined);
        }
        if (cancelled) return;
        setPublication(pub);

        // Pedido de Cristhian (2026-09-02): se elimina la sugerencia
        // automática de título/descripción (Sprint 049) — pisaba con texto
        // de plantilla (placeholders tipo "[barrio]", "[XX] Millones COP")
        // aun cuando la ficha SÍ tenía una descripción real, cada vez que
        // sharedTitle/sharedBody del borrador coincidían con el seed de la
        // ficha — que es el caso normal, tanto si la ficha está vacía como
        // si el agente ya la escribió y nunca la volvió a tocar desde el
        // borrador. sharedTitle/sharedBody ahora siempre reflejan lo que de
        // verdad hay en la ficha (o lo que el agente ya guardó en el
        // borrador): si está vacío, se queda vacío y el chequeo de
        // completitud lo marca como obligatorio, en vez de disfrazarlo.
        const realTitle = pub.sharedTitle || seedTitle || "";
        const realBody = pub.sharedBody || seedBody || "";

        setSharedTitle(realTitle);
        setSharedBody(realBody);
        const contentMap: Partial<
          Record<ChannelId, { title: string; body: string }>
        > = {};
        for (const pc of pub.platformContent ?? []) {
          contentMap[pc.channelId] = { title: pc.title, body: pc.body };
        }
        setPlatformContent(contentMap);
        if (pub.selectedChannels.length === 0) {
          const wasiReady = isWasiPublishReady(property.missingFields);
          const wasiImported = (property.channels ?? []).some(
            (c) => c.id === "wasi" && c.status === "imported",
          );
          const toggles = applyToggleRepublishDefaults(
            {
              wasi: wasiReady && !wasiImported,
              facebook: true,
              instagram: true,
              whatsapp: false,
              entrega: false,
              web: false,
              wasi_secundario: false,
            },
            publishedOptInChannelsFromProperty(property),
          );
          setSelectedChannels(toggles);
          setSavedSelectedChannels(toggles);
        } else {
          const toggles = applyToggleRepublishDefaults(
            Object.fromEntries(
              CHANNEL_ORDER.map((id) => [
                id,
                pub.selectedChannels.includes(id),
              ]),
            ) as Record<ChannelId, boolean>,
            publishedOptInChannelsFromProperty(property),
          );
          if (!isWasiPublishReady(property.missingFields)) {
            toggles.wasi = false;
          }
          if (
            (property.channels ?? []).some(
              (c) => c.id === "wasi" && c.status === "imported",
            )
          ) {
            toggles.wasi = false;
          }
          setSelectedChannels(toggles);
          setSavedSelectedChannels(toggles);
          setSavedCustomizeSnapshot({
            sharedTitle: pub.sharedTitle || seedTitle || "",
            sharedBody: pub.sharedBody || seedBody || "",
            platformContent: contentMap,
          });
        }
        setStep(initialWizardStep(pub));
      })
      .catch(() => {
        if (!cancelled) {
          setDraftError("No se pudo crear el borrador de publicación.");
        }
      })
      .finally(() => {
        if (!cancelled) setDraftBusy(false);
      });

    return () => {
      cancelled = true;
    };
    // Solo re-crear borrador al cambiar de propiedad (no en cada refetch).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- property?.id
  }, [property?.id, token]);

  const enabledChannels = useMemo(
    () => CHANNEL_ORDER.filter((id) => selectedChannels[id]),
    [selectedChannels],
  );

  const connectionById = useMemo(() => {
    const map = new Map<ChannelId, ChannelConnection>();
    for (const c of channelConnections ?? []) {
      map.set(c.channelId, c);
    }
    return map;
  }, [channelConnections]);

  const currentContent = useMemo<ContentFormSnapshot>(
    () => contentForm,
    [contentForm],
  );

  const isContentDirty = useMemo(() => {
    if (!savedContent) return false;
    return !contentFormsEqual(currentContent, savedContent);
  }, [currentContent, savedContent]);

  const isChannelsDirty = useMemo(() => {
    if (!savedSelectedChannels) return false;
    return CHANNEL_ORDER.some(
      (id) => selectedChannels[id] !== savedSelectedChannels[id],
    );
  }, [savedSelectedChannels, selectedChannels]);

  const isCustomizeDirty = useMemo(() => {
    if (!savedCustomizeSnapshot) return false;
    if (
      sharedTitle !== savedCustomizeSnapshot.sharedTitle ||
      sharedBody !== savedCustomizeSnapshot.sharedBody
    ) {
      return true;
    }
    for (const id of enabledChannels) {
      const current = platformContent[id] ?? {
        title: sharedTitle,
        body: sharedBody,
      };
      const saved = savedCustomizeSnapshot.platformContent[id] ?? {
        title: savedCustomizeSnapshot.sharedTitle,
        body: savedCustomizeSnapshot.sharedBody,
      };
      if (
        current.title !== saved.title ||
        current.body !== saved.body
      ) {
        return true;
      }
    }
    return false;
  }, [
    enabledChannels,
    platformContent,
    savedCustomizeSnapshot,
    sharedBody,
    sharedTitle,
  ]);

  // Aviso nativo del navegador al cerrar/recargar con cambios sin guardar.
  const hasUnsavedChanges = isContentDirty || isChannelsDirty || isCustomizeDirty;
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  const wasiPublishReady = property
    ? isWasiPublishReady(property.missingFields)
    : true;
  const wasiChannelImported =
    property?.channels?.some(
      (c) => c.id === "wasi" && c.status === "imported",
    ) ?? false;
  // Sin Google Drive conectado para este asesor, los campos exclusivos de
  // Drive no cuentan como un bloqueo real -- lo que de verdad decide si el
  // canal se puede marcar es la conexión (más abajo, channelSelectable),
  // no datos que no va a usar ningún canal (pedido de Cristhian 2026-11-25).
  const driveChannelConnected = connectionById.get("entrega")?.status === "connected";
  const drivePublishReady =
    property && driveChannelConnected
      ? isDrivePublishReady(property.completenessDrive?.missingFields ?? [])
      : true;

  const channelSelectable = (id: ChannelId): boolean => {
    if (id === "wasi" && wasiChannelImported) return false;
    if (id === "wasi" && !wasiPublishReady) return false;
    if (id === "entrega" && !drivePublishReady) return false;
    const conn = connectionById.get(id);
    if (!conn) return id !== "web";
    return conn.status === "connected" || conn.status === "needs_auth";
  };

  const channelToggleHint = (id: ChannelId): string | undefined => {
    if (id === "wasi" && wasiChannelImported) return WASI_IMPORTED_PUBLISH_HINT;
    if (id === "wasi" && !wasiPublishReady) return WASI_PUBLISH_HINT;
    if (id === "entrega" && !drivePublishReady) {
      const missing = property?.completenessDrive?.missingFields ?? [];
      return missing.length
        ? `${DRIVE_PUBLISH_HINT}: ${formatMissingFields(missing)}`
        : DRIVE_PUBLISH_HINT;
    }
    const conn = connectionById.get(id);
    if (!channelSelectable(id) && conn?.issue) return conn.issue;
    return undefined;
  };

  useEffect(() => {
    if (!property || (wasiPublishReady && !wasiChannelImported)) return;
    setSelectedChannels((prev) => {
      if (!prev.wasi) return prev;
      return { ...prev, wasi: false };
    });
  }, [property?.id, wasiPublishReady, wasiChannelImported]);

  useEffect(() => {
    if (!property || drivePublishReady) return;
    setSelectedChannels((prev) => {
      if (!prev.entrega) return prev;
      return { ...prev, entrega: false };
    });
  }, [property?.id, drivePublishReady]);

  const saveContentChanges = async (options?: { advance?: boolean }) => {
    if (!property || !publication) return;
    const wasiTitleError = validateWasiTitle(contentForm.titulo);
    if (wasiTitleError) {
      setActionError(wasiTitleError);
      return;
    }
    const pisosError = pisosEdificioError(contentForm.piso, contentForm.pisosEdificio);
    if (pisosError) {
      setActionError(pisosError);
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await propertiesService.update(
        property.id,
        {
          titulo: contentForm.titulo,
          descripcion: contentForm.descripcion,
          telefonoContacto: contentForm.telefonoContacto,
          nombreContacto: contentForm.nombreContacto,
          numeroApartamento: contentForm.numeroApartamento || null,
          municipio: contentForm.municipio,
          barrio: contentForm.barrio || null,
          localidad: contentForm.localidad || null,
          wasiIdZone: contentForm.wasiIdZone,
          intent: contentForm.intent,
          tipo: contentForm.tipo || undefined,
          condicion: contentForm.condicion ?? undefined,
          precio: parsePrecioInput(contentForm.precio),
          alcobas: parseIntInput(contentForm.alcobas),
          banos: parseIntInput(contentForm.banos),
          parqueaderos: parseIntInput(contentForm.parqueaderos),
          estrato: parseIntInput(contentForm.estrato),
          piso: parseIntInput(contentForm.piso),
          areaM2: parseIntInput(contentForm.areaM2),
          areaPrivada: parseIntInput(contentForm.areaPrivada),
          areaConstruida: parseIntInput(contentForm.areaConstruida),
          nombreConjunto: contentForm.nombreConjunto || null,
          administracion: parsePrecioInput(contentForm.administracion),
          anioConstruccion: parseIntInput(contentForm.anioConstruccion),
          disposicion:
            DISPOSICIONES.find((d) => d.value === contentForm.disposicion)?.value ?? null,
          orientacion:
            ORIENTACIONES.find((o) => o.value === contentForm.orientacion)?.value ?? null,
          areaBalcon: parseDecimalInput(contentForm.areaBalcon),
          apartamentosPorPiso: parseIntInput(contentForm.apartamentosPorPiso),
          pisosEdificio: parseIntInput(contentForm.pisosEdificio),
          direccion: contentForm.direccion || null,
          codigoPostal: contentForm.codigoPostal || null,
          featureIds: contentForm.featureIds,
          predial: contentForm.predial || null,
          afectacionesInmueble: contentForm.afectacionesInmueble || null,
          afectacionesDetalle: contentForm.afectacionesDetalle || null,
          observacionesInmueble: contentForm.observacionesInmueble || null,
          precioMinimoCliente: contentForm.precioMinimoCliente || null,
          puntosFavorablesExternos: contentForm.puntosFavorablesExternos || null,
          puntosFavorablesInternos: contentForm.puntosFavorablesInternos || null,
          detalleParqueadero: contentForm.detalleParqueadero || null,
          frenteFondoM: contentForm.frenteFondoM || null,
        },
        token ?? undefined,
      );
      const pub = await publicationsService.patch(
        publication.id,
        {
          sharedTitle: contentForm.titulo,
          sharedBody: contentForm.descripcion,
        },
        token ?? undefined,
      );
      setPublication(pub);
      setSharedTitle(pub.sharedTitle || contentForm.titulo);
      setSharedBody(pub.sharedBody || contentForm.descripcion);
      setSavedContent(currentContent);
      setRemoteUpdateNotice(false);
      await queryClient.invalidateQueries({
        queryKey: ["property", params.id],
      });
      if (options?.advance) setStep("photos");
    } catch {
      setActionError("No se pudo guardar el contenido.");
    } finally {
      setActionBusy(false);
    }
  };

  const onContentContinue = async () => {
    await saveContentChanges({ advance: true });
  };

  const onChannelsContinue = async () => {
    await saveChannelsChanges({ advance: true });
  };

  const saveChannelsChanges = async (options?: { advance?: boolean }) => {
    if (!publication) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const pub = await publicationsService.patch(
        publication.id,
        { selectedChannels: enabledChannels },
        token ?? undefined,
      );
      setPublication(pub);
      const toggles = Object.fromEntries(
        CHANNEL_ORDER.map((id) => [id, enabledChannels.includes(id)]),
      ) as Record<ChannelId, boolean>;
      setSavedSelectedChannels(toggles);
      if (options?.advance) setStep("customize");
    } catch {
      setActionError("No se pudieron guardar los canales.");
    } finally {
      setActionBusy(false);
    }
  };

  const saveCustomizeChanges = async (options?: { advance?: boolean }) => {
    if (!publication) return;
    setActionBusy(true);
    setActionError(null);
    try {
      let pub = await publicationsService.patch(
        publication.id,
        { sharedTitle, sharedBody },
        token ?? undefined,
      );
      for (const channelId of enabledChannels) {
        const draft = platformContent[channelId] ?? {
          title: sharedTitle,
          body: sharedBody,
        };
        pub = await publicationsService.patch(
          publication.id,
          {
            platformContent: {
              channelId,
              title: draft.title,
              body: draft.body,
              isAiGenerated: false,
            },
          },
          token ?? undefined,
        );
      }
      setPublication(pub);
      setSavedCustomizeSnapshot({
        sharedTitle,
        sharedBody,
        platformContent: { ...platformContent },
      });
      if (options?.advance) setStep("preview");
    } catch {
      setActionError("No se pudo guardar la personalización.");
    } finally {
      setActionBusy(false);
    }
  };

  const onCustomizeContinue = async () => {
    await saveCustomizeChanges({ advance: true });
  };

  const publishWithChannels = async (
    channels: ChannelId[],
    opts?: { scheduledFor?: string; timezone?: string },
  ) => {
    if (!publication) return;
    if (channels.length === 0) {
      setActionError("Selecciona al menos un canal para publicar.");
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      const pub = await publicationsService.publish(
        publication.id,
        { ...opts, channelIds: channels },
        token ?? undefined,
      );
      setPublication(pub);
      setStep("results");
    } catch (err) {
      setActionError(
        formatActionError(err, "No se pudo completar la publicación."),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const onPublishNow = async (channels?: ChannelId[]) => {
    await publishWithChannels(channels ?? enabledChannels);
  };

  const onSchedulePublish = async (
    date: string,
    time: string,
    channels?: ChannelId[],
  ) => {
    if (!publication) return;
    const validation = scheduleValidationError(date, time);
    if (validation) {
      setActionError(validation);
      return;
    }
    const scheduledFor = buildScheduleIso(date, time);
    if (!scheduledFor) {
      setActionError("Fecha u hora inválida.");
      return;
    }
    await publishWithChannels(channels ?? enabledChannels, {
      scheduledFor,
      timezone: DEFAULT_TIMEZONE,
    });
  };

  const [cancelScheduleOpen, setCancelScheduleOpen] = useState(false);

  const requestCancelSchedule = () => {
    if (!publication) return;
    setCancelScheduleOpen(true);
  };

  const onCancelSchedule = async () => {
    if (!publication) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const pub = await publicationsService.patch(
        publication.id,
        { status: "draft", scheduledFor: null, timezone: null },
        token ?? undefined,
      );
      setPublication(pub);
      setCancelScheduleOpen(false);
      setStep("preview");
    } catch {
      setActionError("No se pudo cancelar la programación.");
    } finally {
      setActionBusy(false);
    }
  };

  const onSaveDraft = async () => {
    if (!publication) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const pub = await publicationsService.patch(
        publication.id,
        { status: "draft" },
        token ?? undefined,
      );
      setPublication(pub);
      router.push("/publications");
    } catch {
      setActionError("No se pudo guardar el borrador.");
    } finally {
      setActionBusy(false);
    }
  };

  if (isLoading || draftBusy) {
    return (
      <div className="py-3 text-sm text-[var(--pa-muted)]">
        Cargando propiedad…
      </div>
    );
  }
  if (isError || !property) {
    return (
      <div>
        <button
          onClick={() => router.push("/publications")}
          className="text-sm text-[var(--pa-muted)] hover:underline"
        >
          ← Publicación
        </button>
        <p className="mt-4 text-sm text-[var(--pa-danger)]">
          No se pudo cargar la propiedad.
        </p>
      </div>
    );
  }
  if (draftError || !publication) {
    return (
      <div>
        <button
          onClick={() => router.push("/publications")}
          className="text-sm text-[var(--pa-muted)] hover:underline"
        >
          ← Publicación
        </button>
        <p className="mt-4 text-sm text-[var(--pa-danger)]">
          {draftError ?? "No se pudo crear el borrador de publicación."}
        </p>
      </div>
    );
  }

  // Display property with local edits overlaid for preview
  const displayProperty: Property = {
    ...property,
    titulo: sharedTitle || contentForm.titulo || property.titulo,
    descripcion: sharedBody || contentForm.descripcion || property.descripcion,
    telefonoContacto: contentForm.telefonoContacto || property.telefonoContacto,
    nombreContacto: contentForm.nombreContacto || property.nombreContacto,
    numeroApartamento: contentForm.numeroApartamento || property.numeroApartamento,
    municipio: contentForm.municipio || property.municipio,
    barrio: contentForm.barrio || property.barrio,
    localidad: contentForm.localidad || property.localidad,
    tipo: contentForm.tipo || property.tipo,
    intent: contentForm.intent,
    condicion: contentForm.condicion ?? property.condicion,
    precio: parsePrecioInput(contentForm.precio) ?? property.precio,
    alcobas: parseIntInput(contentForm.alcobas) ?? property.alcobas,
    banos: parseIntInput(contentForm.banos) ?? property.banos,
    parqueaderos:
      parseIntInput(contentForm.parqueaderos) ?? property.parqueaderos,
    estrato: parseIntInput(contentForm.estrato) ?? property.estrato,
    piso: parseIntInput(contentForm.piso) ?? property.piso,
    areaM2: parseIntInput(contentForm.areaM2) ?? property.areaM2,
    areaPrivada: parseIntInput(contentForm.areaPrivada) ?? property.areaPrivada,
    areaConstruida:
      parseIntInput(contentForm.areaConstruida) ?? property.areaConstruida,
    administracion:
      parsePrecioInput(contentForm.administracion) ?? property.administracion,
    anioConstruccion:
      parseIntInput(contentForm.anioConstruccion) ?? property.anioConstruccion,
    direccion: contentForm.direccion || property.direccion,
    codigoPostal: contentForm.codigoPostal || property.codigoPostal,
    featureIds: contentForm.featureIds,
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[20px] font-extrabold leading-tight text-[var(--pa-ink)]">
            <span className="min-w-0">{property.titulo || "Propiedad sin título"}</span>
            <span className="rounded-md bg-[var(--pa-bg-alt)] px-2 py-0.5 text-[11px] font-bold text-[var(--pa-muted)]">
              {property.code}
            </span>
          </h1>
          {capturedAtLabel(property.capturedAt) ? (
            <div className="mt-0.5 text-[12px] text-[var(--pa-muted)]">
              {capturedAtLabel(property.capturedAt)}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {(property.cicloVida ?? "activa") === "eliminada" ? (
          <button
            type="button"
            onClick={() => {
              void propertiesService
                .restore(property.id, token ?? undefined)
                .then(() => {
                  queryClient.invalidateQueries({ queryKey: ["properties"] });
                  queryClient.invalidateQueries({ queryKey: ["property", property.id] });
                })
                .catch((err) => {
                  setDeleteError(formatActionError(err, "No se pudo restaurar."));
                });
            }}
            className="rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--pa-navy)]"
          >
            Restaurar de papelera
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                const next =
                  (property.cicloVida ?? "activa") === "inactiva" ? "activa" : "inactiva";
                void propertiesService
                  .setCicloVida(property.id, next, token ?? undefined)
                  .then(() => {
                    queryClient.invalidateQueries({ queryKey: ["property", property.id] });
                    queryClient.invalidateQueries({ queryKey: ["properties"] });
                  })
                  .catch((err) => {
                    setDeleteError(formatActionError(err, "No se pudo cambiar el estado."));
                  });
              }}
              className="rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--pa-ink)]"
            >
              {(property.cicloVida ?? "activa") === "inactiva" ? "Reactivar" : "Marcar inactiva"}
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteDialogOpen(true);
              }}
              disabled={deletePending}
              className="rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--pa-muted)] transition-colors hover:border-[var(--pa-danger)] hover:text-[var(--pa-danger)] disabled:opacity-50"
            >
              Eliminar
            </button>
          </>
        )}
        </div>
      </div>

      {deleteError ? (
        <p className="mb-4 text-sm text-[var(--pa-danger)]">{deleteError}</p>
      ) : null}
      {(property.cicloVida ?? "activa") === "inactiva" ? (
        <p className="mb-4 rounded-lg bg-[var(--pa-bg-alt)] px-3 py-2 text-sm text-[var(--pa-ink)]">
          Esta propiedad está inactiva: no se despublicó de los canales, pero no
          se puede publicar hasta reactivarla.
        </p>
      ) : null}
      {(property.cicloVida ?? "activa") === "eliminada" ? (
        <p className="mb-4 rounded-lg bg-[var(--pa-bg-alt)] px-3 py-2 text-sm text-[var(--pa-ink)]">
          Está en la papelera (6 meses). Restaurarla no republica sola.
          {property.motivoEliminacionEtiqueta
            ? ` Motivo: ${property.motivoEliminacionEtiqueta}.`
            : ""}
        </p>
      ) : null}
      {deletePending && deletePendingBannerVisible ? (
        <PropertyDeletePendingBanner
          variant="detail"
          onDismiss={() => setDeletePendingBannerVisible(false)}
        />
      ) : null}

      <DeletePropertyDialog
        open={deleteDialogOpen}
        titulo={property.titulo}
        busy={deletingProperty}
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={(payload) => {
          void (async () => {
            setDeletingProperty(true);
            try {
              const result = await propertiesService.delete(
                property.id,
                token ?? undefined,
                { motivo: payload.motivo, detalle: payload.detalle },
              );
              setDeleteDialogOpen(false);
              queryClient.invalidateQueries({ queryKey: ["properties"] });
              if (result.pendiente) {
                setDeletePendingBannerVisible(true);
                setDeletePending(true);
              }
              router.push("/properties");
            } catch (err) {
              setDeleteError(formatActionError(err, "No se pudo eliminar la propiedad."));
              setDeleteDialogOpen(false);
            } finally {
              setDeletingProperty(false);
            }
          })();
        }}
      />

      <ConfirmDialog
        open={cancelScheduleOpen}
        title="¿Cancelar la publicación programada?"
        message="La publicación volverá a borrador. Podrás programarla o publicarla de nuevo cuando quieras."
        confirmLabel="Cancelar programación"
        tone="danger"
        busy={actionBusy}
        onCancel={() => {
          if (actionBusy) return;
          setCancelScheduleOpen(false);
        }}
        onConfirm={() => void onCancelSchedule()}
      />

      {/* Stepper */}
      <nav
        aria-label="Pasos de la publicación"
        className="mb-7 mt-4 flex items-center gap-1 overflow-x-auto [scrollbar-width:thin]"
      >
        {STEPS.map((st, i) => (
          <div key={st.id} className="flex items-center">
            <button
              type="button"
              aria-current={step === st.id ? "step" : undefined}
              onClick={() => setStep(st.id)}
              className={`whitespace-nowrap rounded-[9px] px-4 py-2 text-xs transition-colors ${
                step === st.id
                  ? "bg-white font-bold text-[var(--pa-navy)] shadow-sm"
                  : "font-semibold text-[var(--pa-muted)] hover:bg-white/60"
              }`}
            >
              <span className="mr-1.5 tabular-nums opacity-70">{i + 1}.</span>
              {st.label}
            </button>
            {i < STEPS.length - 1 && (
              <span aria-hidden className="px-1 text-sm text-[#C9D1D8]">›</span>
            )}
          </div>
        ))}
      </nav>

      {remoteUpdateNotice && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-[var(--pa-warning-bg)] px-3 py-2 text-sm text-[var(--pa-warning-ink)]"
        >
          Otra persona actualizó esta ficha mientras editabas. Conservamos tus
          cambios sin guardar; al guardar, reemplazarán la versión del servidor.
        </p>
      )}
      {actionError && (
        <p className="mb-4 text-sm text-[var(--pa-danger)]">{actionError}</p>
      )}

      {step === "content" && (
        <ContentStep
          property={property}
          form={contentForm}
          onPatch={patchContent}
          token={token ?? undefined}
          // Pedido de Cristhian 2026-11-10 (Nataly, sin WASI propio conectado
          // todavía): sin esto, Ciudad/Barrio quedaban atados al catálogo de
          // WASI aunque el asesor no tuviera ninguna cuenta WASI que
          // consultar -- el combobox nunca validaba nada y el campo Barrio
          // se bloqueaba (disabled) para siempre. Con el canal no conectado,
          // el bloque de Ubicación cae a texto libre sin ningún catálogo.
          wasiConnected={
            (channelConnections ?? []).find((c) => c.channelId === "wasi")?.status ===
            "connected"
          }
          // Pedido de Cristhian 2026-11-25: sin Google Drive conectado para
          // este asesor, sus campos exclusivos (predial, afectaciones,
          // parqueadero, puntos favorables, observaciones, precio mínimo)
          // no deben pedirse como obligatorios para publicar.
          driveConnected={
            (channelConnections ?? []).find((c) => c.channelId === "entrega")?.status ===
            "connected"
          }
          busy={actionBusy}
          isDirty={isContentDirty}
          onSave={() => void saveContentChanges()}
          onNext={() => void onContentContinue()}
        />
      )}
      {step === "photos" && (
        <PhotosStep
          property={property}
          token={token ?? undefined}
          onPropertyUpdated={() =>
            void queryClient.invalidateQueries({
              queryKey: ["property", params.id],
            })
          }
          onNext={() => setStep("channels")}
        />
      )}
      {step === "channels" && (
        <ChannelsStep
          toggles={selectedChannels}
          connections={channelConnections ?? []}
          stalePhotoChannels={property.canalesConFotosDesactualizadas ?? []}
          channelSelectable={channelSelectable}
          channelToggleHint={channelToggleHint}
          onToggle={(id) => {
            if (!channelSelectable(id)) return;
            setSelectedChannels((t) => ({ ...t, [id]: !t[id] }));
          }}
          publicationId={publication.id}
          token={token ?? undefined}
          onAiApplied={(title, body) => {
            setSharedTitle(title);
            setSharedBody(body);
          }}
          busy={actionBusy}
          isDirty={isChannelsDirty}
          onSave={() => void saveChannelsChanges()}
          onNext={() => void onChannelsContinue()}
        />
      )}
      {step === "customize" && (
        <CustomizeStep
          selectedChannels={enabledChannels}
          sharedTitle={sharedTitle}
          sharedBody={sharedBody}
          platformContent={platformContent}
          portadaUrl={property.portadaUrl}
          onPlatformContentChange={(channelId, title, body) => {
            setPlatformContent((prev) => ({
              ...prev,
              [channelId]: { title, body },
            }));
            if (channelId === enabledChannels[0]) {
              setSharedTitle(title);
              setSharedBody(body);
            }
          }}
          busy={actionBusy}
          isDirty={isCustomizeDirty}
          onSave={() => void saveCustomizeChanges()}
          onNext={() => void onCustomizeContinue()}
        />
      )}
      {step === "preview" && publication && (
        <PreviewStep
          property={displayProperty}
          publication={publication}
          connections={channelConnections ?? []}
          channelSelectable={channelSelectable}
          channelToggleHint={channelToggleHint}
          selectedChannels={selectedChannels}
          onToggleChannel={(id) => {
            if (!channelSelectable(id)) return;
            setSelectedChannels((t) => ({ ...t, [id]: !t[id] }));
          }}
          busy={actionBusy}
          actionError={actionError}
          onPublishNow={(channels) => void onPublishNow(channels)}
          onSchedule={(date, time, channels) =>
            void onSchedulePublish(date, time, channels)
          }
          onDraft={() => void onSaveDraft()}
          onCancelSchedule={requestCancelSchedule}
        />
      )}
      {step === "results" && publication && (
        <ResultsStep
          property={displayProperty}
          publication={publication}
          publicationId={publication.id}
          channelResults={publication.channelResults}
          connections={channelConnections ?? []}
          sharedTitle={publication.sharedTitle}
          sharedBody={publication.sharedBody}
          platformContent={publication.platformContent}
          republishedChannelIds={republishedChannelIds}
          token={token ?? undefined}
          busy={actionBusy}
          actionError={actionError}
          onCancelSchedule={requestCancelSchedule}
          onReprogram={() => setStep("preview")}
          onRepublished={(channelId) =>
            setRepublishedChannelIds((prev) => new Set(prev).add(channelId))
          }
          onResultUpdated={(result) => {
            setPublication((prev) => {
              if (!prev) return prev;
              const others = prev.channelResults.filter(
                (r) => r.channelId !== result.channelId,
              );
              return {
                ...prev,
                channelResults: [...others, result],
              };
            });
          }}
          onPublicationRefresh={(pub) => setPublication(pub)}
        />
      )}
    </div>
  );
}

function Card({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-6">
      {title && (
        <div className="mb-4 text-[13px] font-extrabold uppercase tracking-wide text-[var(--pa-ink)]">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const className = `rounded-full px-3.5 py-2 text-xs font-semibold ${
    active
      ? "bg-[var(--pa-navy)] text-white"
      : "border border-[var(--pa-border)] bg-[var(--pa-bg)] text-[#45525E]"
  }`;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={className}
      >
        {children}
      </button>
    );
  }
  return <span className={className}>{children}</span>;
}

function ControlledField({
  label: l,
  value,
  onChange,
  missing = false,
  thousands = false,
  listId,
  suggestions,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  missing?: boolean;
  /** Formatea con puntos de mil mientras se escribe (precio, administración,
   * etc.) — el valor guardado ya incluye los puntos; parsePrecioInput los
   * quita antes de mandar el número al backend, así que no cambia nada del
   * lado del guardado. */
  thousands?: boolean;
  /** Sugerencias nativas (<datalist>) — el usuario puede seguir escribiendo
   * cualquier texto, esto solo ayuda a elegir un valor ya reconocido (ej.
   * zonas de WASI para "Barrio / zona / conjunto"). */
  listId?: string;
  suggestions?: string[];
}) {
  return (
    <div>
      <div
        className={`mb-1.5 text-xs font-bold ${missing ? "text-[var(--pa-danger)]" : "text-[var(--pa-muted)]"}`}
      >
        {l}
      </div>
      <input
        inputMode={thousands ? "numeric" : undefined}
        list={listId}
        className={`${input} ${missing ? "border-[var(--pa-danger)] focus:border-[var(--pa-danger)]" : ""}`}
        value={thousands ? formatThousandsInput(value) : value}
        onChange={(e) =>
          onChange(thousands ? formatThousandsInput(e.target.value) : e.target.value)
        }
      />
      {listId && suggestions?.length ? (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
}

function ReadOnlyField({
  label: l,
  value,
}: {
  label: string;
  value: string | number | null;
}) {
  return (
    <div>
      <div className={label}>{l}</div>
      <input className={input} defaultValue={value ?? ""} readOnly />
    </div>
  );
}

function PrimaryBlock({
  children,
  onClick,
  className = "",
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-xl bg-[var(--pa-navy)] px-6 py-3.5 text-center text-[13px] font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

/** Subir un archivo suelto (contrato, cédula, certificado…) a la carpeta de
 * Drive de la propiedad — vive en el bloque "Google Drive" de
 * Contenido, no en la pestaña Resultados (pedido de Cristhian: el paso a
 * Resultados no es obvio para una propiedad recién creada). Funciona incluso
 * si Drive nunca se publicó — el backend crea la carpeta en el momento. */
function DriveFileUploadField({
  propertyId,
  token,
}: {
  propertyId: string;
  token?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const onFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setUploadedName(null);
    try {
      await propertiesService.uploadDriveFile(propertyId, file, token);
      setUploadedName(file.name);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo subir el archivo a Google Drive.",
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="sm:col-span-3 border-t border-[var(--pa-border)] pt-3">
      <div className={label}>Archivos adicionales (contrato, cédula, certificado…)</div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => void onFileSelected(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        title="Sube un contrato, cédula, certificado u otro archivo a la carpeta de Drive de esta propiedad"
        className="rounded-lg border border-[var(--pa-border)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--pa-ink)] disabled:opacity-50"
      >
        {uploading ? "Subiendo…" : "+ Agregar archivo"}
      </button>
      {uploadedName ? (
        <p className="mt-1.5 text-xs font-semibold text-[var(--pa-success)]">
          ✅ {uploadedName} subido a la carpeta de Drive.
        </p>
      ) : null}
      {error ? (
        <p className="mt-1.5 text-xs font-semibold text-[var(--pa-danger)]">{error}</p>
      ) : null}
    </div>
  );
}

const PROPERTY_TYPES = ["Apartamento", "Casa", "Apartaestudio", "Oficina", "Local"];
const INTENTS = ["Venta", "Arriendo"] as const satisfies readonly Intent[];
const CONDITIONS = [
  "Nuevo",
  "Usado",
  "Proyecto",
  "En construcción",
] as const satisfies readonly Condition[];

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function ContentStep({
  property,
  form,
  onPatch,
  token,
  wasiConnected,
  driveConnected,
  busy,
  isDirty,
  onSave,
  onNext,
}: {
  property: Property;
  form: ContentFormSnapshot;
  onPatch: (patch: Partial<ContentFormSnapshot>) => void;
  token?: string;
  /** false = este asesor no tiene WASI conectado (ni propio ni pool) --
   * Ciudad/Barrio caen a texto libre en vez de combobox validado contra un
   * catálogo que no existe para él. */
  wasiConnected: boolean;
  /** false = este asesor tiene Google Drive desactivado/sin conectar --
   * los campos exclusivos de Drive (predial, afectaciones, parqueadero,
   * puntos favorables, observaciones, precio mínimo) dejan de marcarse
   * como obligatorios: a nadie le sirve que la ficha "esté incompleta"
   * por datos que no va a usar ningún canal. */
  driveConnected: boolean;
  busy: boolean;
  isDirty: boolean;
  onSave: () => void;
  onNext: () => void;
}) {
  const [ciudadValida, setCiudadValida] = useState(false);
  const [barrioValido, setBarrioValido] = useState(false);
  const [ciudadQuery, setCiudadQuery] = useState(form.municipio);
  const [legacyCiudad, setLegacyCiudad] = useState<string | null>(null);
  const [legacyBarrio, setLegacyBarrio] = useState<string | null>(null);

  // Qué ciudad "es dueña" de los valores actuales de Localidad/Barrio — para
  // decidir si de verdad hay que limpiarlos al tocar Ciudad. Arranca en el
  // municipio YA GUARDADO de la ficha (no en `form.municipio`, que puede
  // traer ya un valor sin confirmar si el usuario está a mitad de escribir).
  const barrioCityRef = useRef(property.municipio ?? "");
  // Mismo criterio que barrioCityRef, para la Localidad (sesión 2026-11-17,
  // review PR #169): el primer intento limpiaba Barrio en CADA commit de
  // Localidad sin comparar si el valor había cambiado de verdad — un blur
  // sin tocar nada, o re-elegir la misma localidad (tab entre campos),
  // borraba el barrio ya escrito. Mismo bug que el de Ciudad, aplicado al
  // campo nuevo.
  const barrioLocalidadRef = useRef(property.localidad ?? "");
  useEffect(() => {
    barrioCityRef.current = property.municipio ?? "";
    barrioLocalidadRef.current = property.localidad ?? "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property.id]);

  useEffect(() => {
    setCiudadQuery(form.municipio);
  }, [form.municipio]);

  useEffect(() => {
    let active = true;
    const saved = (property.municipio || form.municipio || "").trim();
    if (!wasiConnected) {
      // Sin WASI conectado no hay catálogo contra qué validar -- texto
      // libre siempre "válido" (no hay nada que reconocer o rechazar).
      setCiudadValida(Boolean(saved));
      setLegacyCiudad(null);
      return;
    }
    if (!saved) {
      setCiudadValida(false);
      setLegacyCiudad(null);
      return;
    }
    wasiCiudadesService
      .resolve(saved, token)
      .then((result) => {
        if (!active) return;
        if (result.canonical) {
          if (!matchesWasiOption(saved, result.canonical)) {
            onPatch({ municipio: result.canonical });
          }
          setCiudadValida(true);
          setLegacyCiudad(null);
        } else {
          setCiudadValida(false);
          setLegacyCiudad(saved);
        }
      })
      .catch(() => {
        // Error de red/servidor puntual -- no dejar el campo atascado en
        // "inválido" para siempre; se trata como no reconocido (texto libre).
        if (!active) return;
        setCiudadValida(false);
        setLegacyCiudad(saved);
      });
    return () => {
      active = false;
    };
  }, [property.id, token, wasiConnected]);

  const debouncedCiudadQuery = useDebouncedValue(ciudadQuery, 300);

  const {
    data: wasiCatalog,
    isLoading: wasiCatalogLoading,
    isError: wasiCatalogError,
  } = useQuery({
    queryKey: ["wasi-features"],
    queryFn: () => wasiFeaturesService.list(token),
  });

  const { data: ciudadesData, isFetching: ciudadesLoading } = useQuery({
    queryKey: ["wasi-ciudades", debouncedCiudadQuery],
    queryFn: () => wasiCiudadesService.search(debouncedCiudadQuery, token),
    enabled: wasiConnected && debouncedCiudadQuery.trim().length >= 2,
    retry: false,
  });

  const ciudadOptions = useMemo(
    () => (ciudadesData?.ciudades ?? []).map((c) => c.name),
    [ciudadesData],
  );

  // Sector / Localidad (sesión 2026-11-17, ficha F-155): solo aplica a
  // ciudades que WASI modela con localidades (hoy: Bogotá D.C., 20
  // localidades reales) — para el resto (Sabaneta, Envigado...) la lista
  // viene vacía y el combobox no se muestra. `tieneLocalidadGuardada` evita
  // esconderlo de golpe si la ficha YA tiene una localidad guardada pero el
  // catálogo todavía no respondió (o WASI no está conectado).
  const { data: localidadesData, isFetching: localidadesLoading } = useQuery({
    queryKey: ["wasi-localidades", form.municipio],
    queryFn: () => wasiLocalidadesService.list(form.municipio, token),
    enabled: wasiConnected && ciudadValida && Boolean(form.municipio.trim()),
    retry: false,
  });
  const localidadOptions = localidadesData?.localidades ?? [];
  const tieneLocalidadGuardada = Boolean((form.localidad || "").trim());
  const mostrarLocalidad =
    wasiConnected && (localidadOptions.length > 0 || tieneLocalidadGuardada);

  const { data: wasiZonas, isFetching: zonasLoading } = useQuery({
    queryKey: ["wasi-zonas", form.municipio, form.localidad],
    queryFn: () => wasiZonasService.list(form.municipio, form.localidad || undefined, token),
    // Si la ciudad tiene localidades, esperar a que se elija una antes de
    // pedir zonas — zones-from-city siempre da 0 para esas ciudades
    // (verificado en vivo: Bogotá D.C./794), el catálogo real vive por
    // localidad (zones-from-location).
    enabled:
      wasiConnected &&
      ciudadValida &&
      Boolean(form.municipio.trim()) &&
      (!mostrarLocalidad || tieneLocalidadGuardada),
    retry: false,
  });

  const barrioOptions = wasiZonas?.zonas ?? [];
  const zonasDetalle = wasiZonas?.zonasDetalle ?? [];

  useEffect(() => {
    if (!wasiConnected) {
      setBarrioValido(Boolean((form.barrio || "").trim()));
      setLegacyBarrio(null);
      return;
    }
    if (!ciudadValida) return;
    const savedBarrio = (form.barrio || "").trim();
    if (!savedBarrio) {
      setBarrioValido(false);
      setLegacyBarrio(null);
      return;
    }
    if (barrioOptions.length === 0) return;
    if (optionInList(savedBarrio, barrioOptions)) {
      setBarrioValido(true);
      setLegacyBarrio(null);
    } else {
      setBarrioValido(false);
      setLegacyBarrio(savedBarrio);
    }
  }, [wasiConnected, ciudadValida, form.barrio, barrioOptions]);

  // id_zone exacto de WASI cuando el texto de Barrio coincide con una opción
  // del catálogo (standar/allied/own) — se manda a publicar en vez de texto
  // libre, evitando que WASI cree una zona duplicada en cada guardado (ver
  // backend wasi_client._payload_propiedad). Si el texto no matchea nada
  // (escrito a mano, o todavía cargando), queda en null — comportamiento de
  // siempre (zone como texto libre).
  useEffect(() => {
    const savedBarrio = (form.barrio || "").trim();
    const match = savedBarrio
      ? zonasDetalle.find((z) => matchesWasiOption(z.name, savedBarrio))
      : undefined;
    const nextId = match?.idZone ?? null;
    if (nextId !== form.wasiIdZone) onPatch({ wasiIdZone: nextId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.barrio, zonasDetalle]);

  // Bug real 2026-10-01 (ficha F-114, Nataly): WASI nunca valida el barrio
  // contra un catalogo fijo — "zone" viaja como texto libre y WASI crea la
  // zona sola si no existe (ver wasi_client.py). El catalogo de
  // zones-from-city es solo una lista de sugerencias de lo ya usado antes;
  // para una ciudad nueva (Bogota, zona de Nataly) arranca vacia, asi que
  // ciudadValida/barrioValido nunca podian dar true — bloqueaba guardar
  // CUALQUIER campo, ni siquiera relacionado con ubicacion. El combobox con
  // sugerencias se mantiene (ayuda a escribir consistente con lo ya usado),
  // pero ya no es un requisito para guardar ni continuar.
  const handleSave = () => {
    onSave();
  };

  const handleNext = () => {
    onNext();
  };
  const {
    data: driveFieldOptions,
    isLoading: driveOptionsLoading,
  } = useQuery({
    queryKey: ["drive-field-options"],
    queryFn: () => driveFieldOptionsService.list(token),
  });
  const parkingOptions =
    driveFieldOptions?.parkingDetail?.length
      ? driveFieldOptions.parkingDetail
      : DRIVE_PARKING_OPTIONS;
  const liensOptions =
    driveFieldOptions?.propertyLiens?.length
      ? driveFieldOptions.propertyLiens
      : DRIVE_PROPERTY_LIENS_OPTIONS;
  const tipoActual = form.tipo || property.tipo;
  const esResidencial = isResidentialTipo(tipoActual);
  // Sin Google Drive conectado para este asesor, los campos exclusivos de
  // Drive dejan de ser "obligatorios" -- no tiene sentido pedirlos para un
  // canal que no va a usar.
  const driveMissing = driveConnected ? property.completenessDrive?.missingFields ?? [] : [];
  const driveMissingSummary = formatDriveMissingFields(driveMissing);
  const driveReady = isDrivePublishReady(driveMissing);
  const liveMissing = missingFieldsFromDraft({
    titulo: form.titulo,
    descripcion: form.descripcion,
    tipo: form.tipo,
    intent: form.intent,
    precio: form.precio,
    municipio: form.municipio,
    barrio: form.barrio,
    telefonoContacto: form.telefonoContacto,
    alcobas: form.alcobas,
    banos: form.banos,
    areaM2: form.areaM2,
    areaPrivada: form.areaPrivada,
    areaConstruida: form.areaConstruida,
    direccion: form.direccion,
    codigoPostal: form.codigoPostal,
    anioConstruccion: form.anioConstruccion,
    estrato: form.estrato,
    photoCount: property.fotos.length,
  });
  const fieldMissing = (key: string) => liveMissing.includes(key);
  const adminFeeMissing = adminFeeMissingFromDraft(
    form.administracion,
    form.tipo || property.tipo,
  );
  const wasiTitleLen = wasiTitleLength(form.titulo);
  const wasiTitleError = validateWasiTitle(form.titulo);
  const wasiTitleTone = wasiTitleCounterTone(wasiTitleLen);
  const titleBlocked = Boolean(wasiTitleError);
  const missingSummary = formatMissingFields(liveMissing);
  // Fuente única del panel de Completitud: el porcentaje, el «N de M», la
  // lista de pendientes y la de completos salen todos de esta misma lista,
  // así no pueden desincronizarse si alguien cambia qué campos cuentan.
  const checklist = checklistForTipo(form.tipo || property.tipo).map((item) => ({
    key: item.key,
    label: item.label,
    done: isFieldComplete(item.key, liveMissing),
  }));
  const pendingItems = checklist.filter((c) => !c.done);
  const doneItems = checklist.filter((c) => c.done);
  const checklistDone = doneItems.length;
  const completenessPct =
    checklist.length > 0 ? Math.round((checklistDone / checklist.length) * 100) : 0;
  return (
    <div className="grid grid-cols-1 items-start gap-7 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="@container flex min-w-0 flex-col gap-6">
        {/* Resumen compacto cuando el panel lateral baja al final (<1280 px). */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-4 py-2.5 text-xs xl:hidden">
          <span className="font-extrabold text-[var(--pa-navy)]">
            Completitud {completenessPct}%
          </span>
          {missingSummary ? (
            <span className="font-semibold text-[var(--pa-warning-ink)]">
              Falta: {missingSummary}
            </span>
          ) : (
            <span className="font-semibold text-[var(--pa-success)]">
              ✓ Información completa
            </span>
          )}
        </div>
        {property.sourceUrl ? (
          <a
            href={property.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 self-start rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--pa-navy)] underline-offset-2 hover:underline"
          >
            Ver publicación original del scraper ↗
          </a>
        ) : null}
        <Card title="Básicos">
          <div className="grid gap-4">
            <div>
              <div
                className={`mb-1.5 text-xs font-bold ${
                  fieldMissing("title") || titleBlocked
                    ? "text-[var(--pa-danger)]"
                    : "text-[var(--pa-muted)]"
                }`}
              >
                Título *
              </div>
              <input
                className={`${input} ${
                  fieldMissing("title") || titleBlocked
                    ? "border-[var(--pa-danger)] focus:border-[var(--pa-danger)]"
                    : ""
                }`}
                value={form.titulo}
                onChange={(e) => onPatch({ titulo: e.target.value })}
              />
              <div className="mt-1 flex flex-col gap-1">
                <span
                  className={`text-[11px] font-semibold ${
                    wasiTitleTone === "error"
                      ? "text-[var(--pa-danger)]"
                      : wasiTitleTone === "warn"
                        ? "text-[var(--pa-warning-ink)]"
                        : "text-[var(--pa-muted)]"
                  }`}
                >
                  {wasiTitleLen}/{WASI_TITLE_MAX_LENGTH}
                </span>
                {wasiTitleError ? (
                  <p className="text-xs font-semibold text-[var(--pa-danger)]">
                    {wasiTitleError}
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <div
                className={`mb-1.5 text-xs font-bold ${fieldMissing("description") ? "text-[var(--pa-danger)]" : "text-[var(--pa-muted)]"}`}
              >
                Descripción *
              </div>
              <textarea
                className={`${input} min-h-[88px] font-normal leading-relaxed text-[#45525E] ${fieldMissing("description") ? "border-[var(--pa-danger)]" : ""}`}
                value={form.descripcion}
                onChange={(e) => onPatch({ descripcion: e.target.value })}
                placeholder="Usa líneas que empiecen con «- » para viñetas en WASI"
              />
              <p className="mt-1 text-[11px] text-[var(--pa-muted)]">
                Tip: cada línea con «- » se convierte en viñeta al publicar en WASI.
              </p>
            </div>
            {/* Antes: `sm:grid-cols-4` (por ancho de pantalla) metía Tipo,
                Intención y los dos precios en columnas de ~130 px dentro de
                la tarjeta en laptops: chips apilados, «Arriendo» encima del
                precio y etiquetas en 2 líneas. Ahora la grilla responde al
                ancho de la columna (container query). */}
            <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:gap-6">
              <div>
                <div
                  className={`mb-1.5 text-xs font-bold ${fieldMissing("type") ? "text-[var(--pa-danger)]" : "text-[var(--pa-muted)]"}`}
                >
                  Tipo
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PROPERTY_TYPES.map((t) => (
                    <Chip
                      key={t}
                      active={t === (form.tipo || property.tipo)}
                      onClick={() => onPatch({ tipo: t })}
                    >
                      {t}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <div className={label}>Intención</div>
                <div className="flex flex-wrap gap-1.5">
                  {INTENTS.map((it) => (
                    <Chip
                      key={it}
                      active={it === form.intent}
                      onClick={() =>
                        onPatch({
                          intent: it,
                          titulo: applyIntentToTitle(form.titulo, it),
                        })
                      }
                    >
                      {it}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3.5 @lg:grid-cols-2">
              <ControlledField
                label="Precio de publicación (COP) *"
                value={form.precio}
                onChange={(v) => onPatch({ precio: v })}
                missing={fieldMissing("price")}
                thousands
              />
              <ControlledField
                label={`Precio mínimo para el cliente (COP)${driveConnected ? " *" : ""}`}
                value={form.precioMinimoCliente}
                onChange={(v) => onPatch({ precioMinimoCliente: v })}
                missing={driveMissing.includes("minNetPrice")}
                thousands
              />
            </div>
          </div>
        </Card>

        <Card title="Ubicación">
          <div className="grid grid-cols-1 gap-3.5 @lg:grid-cols-2">
            {wasiConnected ? (
              <>
                <WasiLocationCombobox
                  label="Ciudad"
                  value={form.municipio}
                  onChange={(value) => {
                    // Bug real 2026-11-17 (ficha F-155, Jesvel): esto antes
                    // comparaba contra form.municipio EN CADA TECLA — al
                    // corregir un typo de la ciudad, cualquier tecla que
                    // todavía no reconstruyera el texto final borraba
                    // Barrio/Localidad, aunque ya estuvieran bien escritos.
                    // Ahora el texto se actualiza libre en cada tecla; la
                    // limpieza de los campos dependientes se decide solo en
                    // onCommit (abajo), cuando la ciudad "se asienta" de
                    // verdad (blur o selección de la lista).
                    setCiudadQuery(value);
                    onPatch({ municipio: value });
                  }}
                  onValidChange={setCiudadValida}
                  onCommit={(value) => {
                    if (!matchesWasiOption(value, barrioCityRef.current)) {
                      onPatch({ localidad: "", barrio: "", wasiIdZone: null });
                      barrioLocalidadRef.current = "";
                      setBarrioValido(false);
                      setLegacyBarrio(null);
                    }
                    barrioCityRef.current = value;
                  }}
                  options={ciudadOptions}
                  loading={ciudadesLoading}
                  missing={fieldMissing("city") || !ciudadValida}
                  helperText={
                    legacyCiudad
                      ? "No reconocido por WASI — selecciona de la lista"
                      : null
                  }
                  placeholder="Escribe para buscar ciudad…"
                />
                {mostrarLocalidad ? (
                  <WasiLocationCombobox
                    label="Sector / Localidad"
                    value={form.localidad}
                    onChange={(value) => onPatch({ localidad: value })}
                    onCommit={(value) => {
                      // Bug real (review PR #169): limpiar sin comparar
                      // contra el valor anterior borraba Barrio con solo
                      // hacer blur o re-elegir la MISMA localidad (ej. tab
                      // entre campos) — mismo criterio que Ciudad, ahora
                      // comparando contra barrioLocalidadRef.
                      if (!matchesWasiOption(value, barrioLocalidadRef.current)) {
                        onPatch({ barrio: "", wasiIdZone: null });
                        setBarrioValido(false);
                        setLegacyBarrio(null);
                      }
                      barrioLocalidadRef.current = value;
                    }}
                    options={localidadOptions}
                    loading={localidadesLoading}
                    disabled={!ciudadValida}
                    placeholder={
                      ciudadValida
                        ? "Escribe para buscar localidad…"
                        : "Elige ciudad primero"
                    }
                  />
                ) : null}
                <WasiLocationCombobox
                  label="Barrio / zona / conjunto *"
                  value={form.barrio}
                  onChange={(value) => onPatch({ barrio: value })}
                  onValidChange={setBarrioValido}
                  options={barrioOptions}
                  loading={zonasLoading}
                  disabled={!ciudadValida || (mostrarLocalidad && !form.localidad.trim())}
                  missing={fieldMissing("neighborhood") || !barrioValido}
                  helperText={
                    legacyBarrio
                      ? "No reconocido por WASI — selecciona de la lista"
                      : !ciudadValida
                        ? "Selecciona primero una ciudad válida"
                        : mostrarLocalidad && !form.localidad.trim()
                          ? "Selecciona primero un sector / localidad"
                          : null
                  }
                  placeholder={
                    !ciudadValida
                      ? "Elige ciudad primero"
                      : mostrarLocalidad && !form.localidad.trim()
                        ? "Elige sector / localidad primero"
                        : "Escribe para buscar barrio…"
                  }
                />
              </>
            ) : (
              <>
                {/* Sin WASI conectado para este asesor no hay catálogo que
                    consultar -- texto libre, igual que Dirección/Código
                    postal (pedido de Cristhian 2026-11-10, caso real: Nataly
                    sin su propia cuenta WASI todavía). */}
                <ControlledField
                  label="Ciudad"
                  value={form.municipio}
                  onChange={(v) => onPatch({ municipio: v })}
                  missing={fieldMissing("city")}
                />
                <ControlledField
                  label="Barrio / zona / conjunto *"
                  value={form.barrio}
                  onChange={(v) => onPatch({ barrio: v })}
                  missing={fieldMissing("neighborhood")}
                />
              </>
            )}
            <ControlledField
              label="Dirección *"
              value={form.direccion}
              onChange={(v) => onPatch({ direccion: v })}
              missing={fieldMissing("address")}
            />
            <ControlledField
              label="Código postal *"
              value={form.codigoPostal}
              onChange={(v) => onPatch({ codigoPostal: v })}
              missing={fieldMissing("postalCode")}
            />
          </div>
        </Card>

        <Card title="Detalles">
          <div className="grid grid-cols-2 gap-3.5 @xl:grid-cols-3 @3xl:grid-cols-4">
            <ControlledField
              label="Nombre conjunto"
              value={form.nombreConjunto}
              onChange={(v) => onPatch({ nombreConjunto: v })}
            />
            <ControlledField
              label="Alcobas"
              value={form.alcobas}
              onChange={(v) => onPatch({ alcobas: v })}
              missing={fieldMissing("bedrooms")}
            />
            <ControlledField
              label="Baños"
              value={form.banos}
              onChange={(v) => onPatch({ banos: v })}
              missing={fieldMissing("bathrooms")}
            />
            <ControlledField
              label="Parqueaderos"
              value={form.parqueaderos}
              onChange={(v) => onPatch({ parqueaderos: v })}
            />
            <div>
              <div
                className={`mb-1.5 text-xs font-bold ${fieldMissing("stratum") ? "text-[var(--pa-danger)]" : "text-[var(--pa-muted)]"}`}
              >
                Estrato *
              </div>
              <select
                className={`${input} ${fieldMissing("stratum") ? "border-[var(--pa-danger)] focus:border-[var(--pa-danger)]" : ""}`}
                value={form.estrato}
                onChange={(e) => onPatch({ estrato: e.target.value })}
              >
                <option value="">Seleccionar…</option>
                {ESTRATO_OPTIONS.map((e) => (
                  <option key={e} value={e}>
                    Estrato {e}
                  </option>
                ))}
              </select>
            </div>
            <ControlledField
              label="Piso"
              value={form.piso}
              onChange={(v) => onPatch({ piso: v })}
            />
            <ControlledField
              label="N° Apartamento"
              value={form.numeroApartamento}
              onChange={(v) => onPatch({ numeroApartamento: v })}
            />
            <ControlledField
              label="Área (m²) *"
              value={form.areaM2}
              onChange={(v) => onPatch({ areaM2: v })}
              missing={fieldMissing("areaM2")}
            />
            <ControlledField
              label="Área privada *"
              value={form.areaPrivada}
              onChange={(v) => onPatch({ areaPrivada: v })}
              missing={fieldMissing("privateAreaM2")}
            />
            <ControlledField
              label="Área construida *"
              value={form.areaConstruida}
              onChange={(v) => onPatch({ areaConstruida: v })}
              missing={fieldMissing("builtAreaM2")}
            />
            <ControlledField
              label="Administración (COP)"
              value={form.administracion}
              onChange={(v) => onPatch({ administracion: v })}
              missing={adminFeeMissing}
              thousands
            />
            <ControlledField
              label="Año de construcción"
              value={form.anioConstruccion}
              onChange={(v) => onPatch({ anioConstruccion: v })}
              missing={fieldMissing("buildingYear")}
            />
            <div className="col-span-2">
              <div className={label}>Estado</div>
              <div className="flex flex-wrap gap-1.5">
                {CONDITIONS.map((c) => (
                  <Chip
                    key={c}
                    active={c === form.condicion}
                    onClick={() => onPatch({ condicion: c })}
                  >
                    {c}
                  </Chip>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* "Información extra" de WASI (2026-12-29): opcional, se envía a WASI al publicar. */}
        <Card title="Información extra">
          <p className="-mt-2 mb-3.5 text-[12px] text-[var(--pa-muted)]">
            Opcional. Se envía a WASI al publicar.
          </p>
          <div className="grid grid-cols-2 gap-3.5 @xl:grid-cols-3 @3xl:grid-cols-4">
            <div>
              <div className="mb-1.5 text-xs font-bold text-[var(--pa-muted)]">Disposición</div>
              <select
                className={input}
                value={form.disposicion}
                onChange={(e) => onPatch({ disposicion: e.target.value })}
              >
                <option value="">Seleccionar…</option>
                {DISPOSICIONES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-bold text-[var(--pa-muted)]">Orientación</div>
              <select
                className={input}
                value={form.orientacion}
                onChange={(e) => onPatch({ orientacion: e.target.value })}
              >
                <option value="">Seleccionar…</option>
                {ORIENTACIONES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <ControlledField
              label="Superficie de balcón (m²)"
              value={form.areaBalcon}
              onChange={(v) => onPatch({ areaBalcon: v })}
            />
            <ControlledField
              label="Apartamentos por piso"
              value={form.apartamentosPorPiso}
              onChange={(v) => onPatch({ apartamentosPorPiso: v })}
            />
            <div>
              <ControlledField
                label="Pisos del edificio"
                value={form.pisosEdificio}
                onChange={(v) => onPatch({ pisosEdificio: v })}
                missing={Boolean(pisosEdificioError(form.piso, form.pisosEdificio))}
              />
              {pisosEdificioError(form.piso, form.pisosEdificio) ? (
                <p className="mt-1 text-[11px] text-[var(--pa-danger)]">
                  Debe ser mayor o igual al piso del inmueble.
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        <Card title="Google Drive">
          <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-3">
            <ControlledField
              label={`Predial${driveConnected ? " *" : ""}`}
              value={form.predial}
              onChange={(v) => onPatch({ predial: v })}
              thousands
            />
            <div className="@xl:col-span-2">
              <div className={label}>Afectaciones{driveConnected ? " *" : ""}</div>
              <select
                className={input}
                value={form.afectacionesInmueble}
                onChange={(e) =>
                  onPatch({ afectacionesInmueble: e.target.value })
                }
              >
                <option value="">Seleccionar…</option>
                {liensOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            {form.afectacionesInmueble && form.afectacionesInmueble !== "ninguna" ? (
              <ControlledField
                label="Detalle afectación"
                value={form.afectacionesDetalle}
                onChange={(v) => onPatch({ afectacionesDetalle: v })}
              />
            ) : null}
            {esResidencial ? (
              <div className="@xl:col-span-2">
                <div className={label}>Parqueadero{driveConnected ? " *" : ""}</div>
                <select
                  className={input}
                  value={form.detalleParqueadero}
                  onChange={(e) =>
                    onPatch({ detalleParqueadero: e.target.value })
                  }
                  disabled={driveOptionsLoading}
                >
                  <option value="">Seleccionar…</option>
                  {parkingOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <ControlledField
              label="Frente × fondo"
              value={form.frenteFondoM}
              onChange={(v) => onPatch({ frenteFondoM: v })}
            />
            <div className="@xl:col-span-3">
              <div className={label}>Puntos favorables externos{driveConnected ? " *" : ""}</div>
              <textarea
                className={`${input} min-h-[48px] resize-y`}
                value={form.puntosFavorablesExternos}
                onChange={(e) =>
                  onPatch({ puntosFavorablesExternos: e.target.value })
                }
              />
            </div>
            <div className="@xl:col-span-3">
              <div className={label}>Puntos favorables internos</div>
              <textarea
                className={`${input} min-h-[48px] resize-y`}
                value={form.puntosFavorablesInternos}
                onChange={(e) =>
                  onPatch({ puntosFavorablesInternos: e.target.value })
                }
              />
            </div>
            <div className="@xl:col-span-3">
              <div className={label}>Observaciones inmueble{driveConnected ? " *" : ""}</div>
              <textarea
                className={`${input} min-h-[48px] resize-y`}
                value={form.observacionesInmueble}
                onChange={(e) =>
                  onPatch({ observacionesInmueble: e.target.value })
                }
              />
            </div>
            <DriveFileUploadField propertyId={property.id} token={token} />
          </div>
        </Card>

        <Card title="Contacto">
          <div className="grid grid-cols-1 gap-3.5 @lg:grid-cols-2">
            <ControlledField
              label="Nombre"
              value={form.nombreContacto}
              onChange={(v) => onPatch({ nombreContacto: v })}
            />
            <ControlledField
              label="Teléfono *"
              value={form.telefonoContacto}
              onChange={(v) => onPatch({ telefonoContacto: v })}
              missing={fieldMissing("contactPhone")}
            />
          </div>
        </Card>

        <Card title="Características WASI">
          <WasiFeaturesCheckboxes
            catalog={wasiCatalog ?? null}
            selectedIds={form.featureIds}
            onChange={(featureIds) => onPatch({ featureIds })}
            loading={wasiCatalogLoading}
            error={
              wasiCatalogError
                ? "No se pudo cargar el catálogo WASI."
                : null
            }
          />
        </Card>
      </div>

      <div className="flex flex-col gap-4 xl:sticky xl:top-4">
        <Card>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--pa-muted)]">
              Completitud
            </div>
            <div className="text-xs font-semibold text-[var(--pa-muted)]">
              {checklistDone} de {checklist.length}
            </div>
          </div>
          <div className="mb-2.5 text-[28px] font-extrabold text-[var(--pa-navy)]">
            {completenessPct}%
          </div>
          <div
            className="mb-4 h-2 overflow-hidden rounded bg-[var(--pa-bg-alt)]"
            role="progressbar"
            aria-label="Completitud de la ficha"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completenessPct}
          >
            <div
              className="h-full rounded bg-[var(--pa-accent)]"
              style={{ width: `${completenessPct}%` }}
            />
          </div>
          {pendingItems.length > 0 ? (
            <>
              <div className="mb-1.5 text-xs font-bold text-[var(--pa-ink)]">
                Pendiente para publicar
              </div>
              <ul className="space-y-1 text-xs font-semibold text-[var(--pa-warning-ink)]">
                {pendingItems.map((c) => (
                  <li key={c.label} className="flex items-start gap-1.5">
                    <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--pa-warning)]" />
                    <span>
                      {c.label}
                      {c.key === "photos" ? (
                        <span className="font-normal text-[var(--pa-muted)]">
                          {" "}— se agregan en «Fotos y Video»
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-xs font-semibold text-[var(--pa-success)]">
              ✓ Información completa
            </p>
          )}
          {doneItems.length > 0 ? (
            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-xs font-semibold text-[var(--pa-navy)] [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Ver {doneItems.length} completos</span>
                <span className="hidden group-open:inline">Ocultar completos</span>
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-[var(--pa-muted)]">
                {doneItems.map((c) => (
                  <li key={c.label}>✓ {c.label}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </Card>
        <Card>
          <div className="mb-3 text-xs font-bold uppercase tracking-wide text-[var(--pa-muted)]">
            Google Drive
          </div>
          {!driveConnected ? (
            <p className="text-xs font-semibold text-[var(--pa-muted)]">
              Google Drive no está conectado — estos campos son opcionales.
            </p>
          ) : driveReady ? (
            <p className="text-xs font-semibold text-[var(--pa-success)]">
              ✓ Listo para publicar en Drive
            </p>
          ) : driveMissing.length > 0 ? (
            <>
              <div className="mb-1.5 text-xs font-bold text-[var(--pa-ink)]">
                Falta para Drive ({driveMissing.length})
              </div>
              <p className="text-xs font-semibold leading-relaxed text-[var(--pa-warning-ink)]">
                {capitalize(driveMissingSummary)}
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold text-[var(--pa-warning-ink)]">
              Completa los campos de Google Drive.
            </p>
          )}
        </Card>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || busy || titleBlocked}
            className="rounded-xl border border-[var(--pa-navy)] bg-[var(--pa-surface)] px-6 py-3.5 text-center text-[13px] font-bold text-[var(--pa-navy)] transition-opacity hover:bg-[var(--pa-bg)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Guardando…" : "Guardar cambios"}
          </button>
          <PrimaryBlock onClick={handleNext} disabled={busy || titleBlocked}>
            {busy ? "Guardando…" : "Continuar a fotos"}
          </PrimaryBlock>
        </div>
      </div>
    </div>
  );
}

function PhotosStep({
  property,
  token,
  onPropertyUpdated,
  onNext,
}: {
  property: Property;
  token?: string;
  onPropertyUpdated: () => void;
  onNext: () => void;
}) {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const fotos = property.fotos ?? [];

  const { data: reelRoomLabels } = useQuery({
    queryKey: ["reel-room-labels"],
    queryFn: () => propertiesService.listReelRoomLabels(token),
    enabled: Boolean(token),
    retry: false,
    staleTime: 5 * 60_000,
  });

  // Bug real (2026-10-27): el chequeo de Instagram usaba session?.instagramHandle
  // (el @ del que está VIENDO la ficha) sin importar de quién es realmente la
  // ficha -- un admin gestionando el inventario de otro asesor (sin su propio
  // @ configurado, normal: un admin no publica con su Instagram) se quedaba
  // con "Regenerar" bloqueado en silencio para SIEMPRE, sin ningún aviso
  // (el mensaje de blockers solo se mostraba antes del primer reel generado).
  // El @ real que usa el reel es el del DUEÑO de la ficha
  // (`resolve_owner_instagram` en el backend), no el del viewer.
  const isOwnFicha = !property.ownerAgenteId || property.ownerAgenteId === session?.id;
  const reelBlockers = useMemo(
    () =>
      reelGenerateBlockers({
        photoCount: fotos.length,
        precio: property.precio,
        instagramHandle: session?.instagramHandle,
        checkInstagramHandle: isOwnFicha,
      }),
    [fotos.length, property.precio, session?.instagramHandle, isOwnFicha],
  );
  const canStartReel = reelBlockers.length === 0;

  // Video del recorrido, horizontal -- se envía a WASI (campo "video", URL
  // de YouTube o Vimeo) y se sincroniza a los portales aliados. Estado local
  // propio para no guardar en cada tecla; "Guardar" dispara el PATCH igual
  // que las acciones de fotos de este mismo step.
  const [videoUrl, setVideoUrl] = useState(property.videoUrl ?? "");
  const [videoSaved, setVideoSaved] = useState(false);
  useEffect(() => {
    setVideoUrl(property.videoUrl ?? "");
  }, [property.id, property.videoUrl]);
  const videoDirty = videoUrl.trim() !== (property.videoUrl ?? "");

  // Video para redes, vertical -- enlace del producto en el catálogo de
  // WhatsApp. Campo aparte del de WASI (2026-12-08): antes compartían el
  // mismo link, forzando la misma orientación en los dos usos.
  const [videoUrlRedes, setVideoUrlRedes] = useState(property.videoUrlRedes ?? "");
  const [videoRedesSaved, setVideoRedesSaved] = useState(false);
  useEffect(() => {
    setVideoUrlRedes(property.videoUrlRedes ?? "");
  }, [property.id, property.videoUrlRedes]);
  const videoRedesDirty = videoUrlRedes.trim() !== (property.videoUrlRedes ?? "");

  // Descargar todas las fotos en un solo .zip (pedido real: se necesitan
  // las fotos fuera del dashboard, ej. para subirlas a una herramienta de
  // reels con IA -- no había ninguna forma de bajarlas hasta ahora).
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [editorIndex, setEditorIndex] = useState<number | null>(null);
  const iaCount = fotos.filter((f) => f.iaRetoqueGuardado).length;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onPropertyUpdated();
    } catch {
      setError("No se pudo guardar el cambio.");
    } finally {
      setBusy(false);
    }
  };

  const onUpload = (files: FileList | null) => {
    if (!files?.length) return;
    void run(async () => {
      await propertiesService.uploadPhotos(
        property.id,
        Array.from(files),
        token,
      );
    });
  };

  const onDelete = (photoId: string) => {
    void run(async () => {
      await propertiesService.deletePhoto(property.id, photoId, token);
    });
  };

  const onDownloadAll = async () => {
    if (!fotos.length || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const zip = new JSZip();
      let agregadas = 0;
      for (let i = 0; i < fotos.length; i += 1) {
        try {
          // Bug real (2026-10-17): las miniaturas de esta misma vista ya
          // cargaron esta URL como <img> (modo "no-cors", el navegador no
          // exige CORS para imágenes) y el navegador la cachea. Un fetch()
          // posterior a la MISMA URL reutiliza esa respuesta cacheada en
          // vez de pedirla de nuevo -- y esa versión no trae la info de CORS
          // que fetch() sí exige, así que el navegador la bloquea aunque el
          // servidor responda bien en una petición fresca (confirmado: curl
          // directo al servidor sí trae Access-Control-Allow-Origin). Forzar
          // "no-store" evita que reuse esa entrada de caché contaminada.
          const res = await fetch(fotos[i].url, { cache: "no-store" });
          if (!res.ok) continue;
          const blob = await res.blob();
          const extMatch = /\.(\w{2,5})(?:\?.*)?$/.exec(fotos[i].url);
          const ext = extMatch ? extMatch[1] : "jpg";
          zip.file(`${property.code}-${String(i + 1).padStart(2, "0")}.${ext}`, blob);
          agregadas += 1;
        } catch (err) {
          // una foto que falle no debe tumbar el resto del zip -- pero sí
          // queda en consola para poder diagnosticar sin tener que pedir
          // capturas de DevTools cada vez.
          console.error(`No se pudo descargar la foto ${i + 1}:`, err);
        }
      }
      if (agregadas === 0) {
        setDownloadError("No se pudo descargar ninguna foto.");
        return;
      }
      const content = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${property.code}-fotos.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError("No se pudo generar el archivo .zip.");
    } finally {
      setDownloading(false);
    }
  };

  const onSaveVideo = () => {
    const trimmed = videoUrl.trim();
    void run(async () => {
      await propertiesService.update(property.id, { videoUrl: trimmed || null }, token);
      setVideoSaved(true);
      setTimeout(() => setVideoSaved(false), 2000);
    });
  };

  const onSaveVideoRedes = () => {
    const trimmed = videoUrlRedes.trim();
    void run(async () => {
      await propertiesService.update(property.id, { videoUrlRedes: trimmed || null }, token);
      setVideoRedesSaved(true);
      setTimeout(() => setVideoRedesSaved(false), 2000);
    });
  };

  // Reel Opción B (Remotion en el servidor) — render en background (varios
  // minutos). Mientras `reelEstado === "generando"` se re-pide la ficha.
  const [reelBusy, setReelBusy] = useState(false);
  const [reelActionError, setReelActionError] = useState<string | null>(null);

  useEffect(() => {
    if (property.reelEstado !== "generando") return;
    const interval = setInterval(() => onPropertyUpdated(), 4000);
    return () => clearInterval(interval);
  }, [property.reelEstado, onPropertyUpdated]);

  const onGenerateReel = () => {
    if (!canStartReel) return;
    setReelBusy(true);
    setReelActionError(null);
    void propertiesService
      .generateReel(property.id, token)
      .then(() => onPropertyUpdated())
      .catch((err: unknown) => setReelActionError(formatReelActionError(err)))
      .finally(() => setReelBusy(false));
  };

  const onRegenerateReel = () => {
    if (!canStartReel) return;
    setReelBusy(true);
    setReelActionError(null);
    void propertiesService
      .deleteReel(property.id, token)
      .then(() => propertiesService.generateReel(property.id, token))
      .then(() => onPropertyUpdated())
      .catch((err: unknown) => setReelActionError(formatReelActionError(err)))
      .finally(() => setReelBusy(false));
  };

  // Publicar el reel ya generado como Reel de Instagram -- corre en
  // background (instagram_worker, comparte la cola/cupo con los posts de
  // feed), mismo polling que el render del reel en sí.
  const [igReelBusy, setIgReelBusy] = useState(false);
  const [igReelActionError, setIgReelActionError] = useState<string | null>(null);

  useEffect(() => {
    if (property.reelInstagramEstado !== "en_proceso") return;
    const interval = setInterval(() => onPropertyUpdated(), 3000);
    return () => clearInterval(interval);
  }, [property.reelInstagramEstado, onPropertyUpdated]);

  const onPublishReelInstagram = () => {
    setIgReelBusy(true);
    setIgReelActionError(null);
    void propertiesService
      .publishReelToInstagram(property.id, token)
      .then(() => onPropertyUpdated())
      .catch((err: unknown) => setIgReelActionError(formatReelActionError(err)))
      .finally(() => setIgReelBusy(false));
  };

  const onDeleteReelInstagram = () => {
    setIgReelBusy(true);
    setIgReelActionError(null);
    void propertiesService
      .deleteReelFromInstagram(property.id, token)
      .then(() => onPropertyUpdated())
      .catch((err: unknown) => setIgReelActionError(formatReelActionError(err)))
      .finally(() => setIgReelBusy(false));
  };

  const onRoomLabelChange = (photoId: string, label: string) => {
    if (!reelRoomLabels) return;
    void (async () => {
      setError(null);
      try {
        await propertiesService.patchPhotoRoomLabel(
          property.id,
          photoId,
          label.trim() || null,
          token,
        );
        onPropertyUpdated();
      } catch {
        setError("No se pudo guardar la etiqueta de ambiente.");
      }
    })();
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= fotos.length) return;
    const ids = fotos.map((f) => f.id);
    const tmp = ids[index];
    ids[index] = ids[next];
    ids[next] = tmp;
    void run(async () => {
      await propertiesService.reorderPhotos(property.id, ids, token);
    });
  };

  // Arrastrar y soltar: saca la foto de `from` y la inserta en `to` — permite
  // llevar cualquier foto a cualquier posición (ej. la última a primera) en
  // un solo movimiento, en vez de ir de a una con las flechas.
  const moveToIndex = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= fotos.length || to >= fotos.length) {
      return;
    }
    const ids = fotos.map((f) => f.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    void run(async () => {
      await propertiesService.reorderPhotos(property.id, ids, token);
    });
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null) moveToIndex(dragIndex, targetIndex);
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <div className="max-w-[920px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[13px] text-[var(--pa-muted)]">
          La primera foto es la portada. Arrastra una foto y suéltala donde
          quieras (o usa las flechas). Las primeras {REEL_SLOT_COUNT} fotos
          alimentan el reel automático (etiqueta de ambiente opcional). Facebook
          Marketplace e Instagram usan como máximo 10 fotos por publicación.
          Haz clic en una foto para verla en grande, descargarla o retocarla con
          IA.
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
        {iaCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#E6F5EE] px-3.5 py-2 text-[13px] font-bold text-[#1E6B47]">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} />
            {iaCount} de {fotos.length} retocadas con IA
          </span>
        )}
        {fotos.length > 0 && (
          <button
            type="button"
            disabled={downloading}
            onClick={() => void onDownloadAll()}
            className="shrink-0 rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-ink)] disabled:opacity-50"
          >
            {downloading ? "Descargando…" : "⬇ Descargar fotos (.zip)"}
          </button>
        )}
        </div>
      </div>
      {error && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{error}</p>
      )}
      {downloadError && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{downloadError}</p>
      )}
      <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3.5">
        {fotos.map((p, i) => (
          <div
            key={p.id}
            draggable={!busy}
            onDragStart={(e) => {
              setDragIndex(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnter={() => {
              if (dragIndex !== null) setOverIndex(i);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleDrop(i);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            className={`group relative cursor-grab overflow-hidden rounded-xl bg-[var(--pa-bg-alt)] transition-opacity active:cursor-grabbing ${
              dragIndex === i ? "opacity-40" : ""
            } ${overIndex === i && dragIndex !== null && dragIndex !== i ? "ring-2 ring-[var(--pa-accent)]" : ""}`}
          >
            <div className="relative aspect-[4/3] w-full">
              <button
                type="button"
                aria-label={`Ampliar foto ${i + 1}: ${p.roomLabel ?? "sin ambiente"}`}
                onClick={() => setEditorIndex(i)}
                className="absolute inset-0 z-0 cursor-zoom-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </button>
              {i === 0 && (
                <span className="pointer-events-none absolute left-2 top-2 z-[1] rounded-md bg-[var(--pa-navy)] px-2 py-0.5 text-[10px] font-bold text-white">
                  ★ Portada
                </span>
              )}
              <div className="pointer-events-none absolute right-2 top-2 z-[1] flex flex-col items-end gap-1.5">
                {i < REEL_SLOT_COUNT && (
                  <span className="rounded-md bg-[rgba(22,33,43,0.65)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                    Reel
                  </span>
                )}
                {p.iaRetoqueGuardado && (
                  <span className="rounded-[7px] bg-[#2FC98A] px-2 py-1 text-[11px] font-extrabold text-[#06331F]">
                    ✦ IA
                  </span>
                )}
              </div>
              <span className="pointer-events-none absolute bottom-2 left-1/2 z-[1] flex h-[22px] w-[22px] -translate-x-1/2 items-center justify-center rounded-md bg-[rgba(22,33,43,0.6)] text-[11px] font-bold text-white">
                {i + 1}
              </span>
              <button
                type="button"
                aria-label={`Ampliar foto ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setEditorIndex(i);
                }}
                className="absolute bottom-2.5 right-2.5 z-[2] flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[rgba(8,26,42,.72)] text-white opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
              >
                <Maximize2 className="h-4 w-4" strokeWidth={2.2} />
              </button>
              <div
                className="absolute left-2 bottom-2 z-[2] flex gap-1"
                onClick={(e) => e.stopPropagation()}
              >
              <button
                type="button"
                disabled={busy || i === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  move(i, -1);
                }}
                className="rounded bg-[rgba(22,33,43,0.7)] px-1.5 py-0.5 text-[10px] font-bold text-white disabled:opacity-40"
              >
                ←
              </button>
              <button
                type="button"
                disabled={busy || i === fotos.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  move(i, 1);
                }}
                className="rounded bg-[rgba(22,33,43,0.7)] px-1.5 py-0.5 text-[10px] font-bold text-white disabled:opacity-40"
              >
                →
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(p.id);
                }}
                className="rounded bg-[rgba(194,59,43,0.9)] px-1.5 py-0.5 text-[10px] font-bold text-white disabled:opacity-40"
              >
                ✕
              </button>
              </div>
            </div>
            {reelRoomLabels && i < reelRoomLabels.reelSlotCount ? (
              <div
                className="border-t border-[var(--pa-border)] bg-white p-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <label className="mb-0.5 block text-[9px] font-bold uppercase tracking-wide text-[var(--pa-muted)]">
                  Ambiente (reel)
                </label>
                <select
                  value={p.roomLabel ?? ""}
                  disabled={busy}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onRoomLabelChange(p.id, e.target.value)}
                  className="w-full rounded border border-[var(--pa-border)] bg-white px-1 py-0.5 text-[10px] text-[var(--pa-ink)]"
                >
                  <option value="">Sin etiqueta (no sale texto en el reel)</option>
                  {reelRoomLabels.options.map((opt) => (
                    <option key={`${opt.value}-${opt.label}`} value={opt.label}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        ))}
        <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#C9D1D8] p-2.5 text-center text-xs text-[var(--pa-faint)]">
          <span className="text-[22px]">+</span>
          {busy ? "Subiendo…" : "Haz clic para subir"}
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              onUpload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      <div className="mb-5 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-4">
        <div className="mb-2 text-[13px] font-bold text-[var(--pa-ink)]">
          Video para WASI (horizontal)
        </div>
        <div className="mb-3 text-[12px] text-[var(--pa-muted)]">
          Link de YouTube o Vimeo en formato horizontal — se publica en WASI y
          se sincroniza a los portales aliados (opcional).
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            disabled={busy}
            className="min-w-[280px] flex-1 rounded-lg border border-[var(--pa-border)] px-3 py-2 text-[13px]"
          />
          <button
            type="button"
            disabled={busy || !videoDirty}
            onClick={onSaveVideo}
            className="rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-40"
          >
            Guardar
          </button>
          {videoSaved && !videoDirty && (
            <span className="text-[12px] font-semibold text-[var(--pa-accent)]">
              ✓ Guardado
            </span>
          )}
        </div>
      </div>

      <div className="mb-5 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-4">
        <div className="mb-2 text-[13px] font-bold text-[var(--pa-ink)]">
          Video para redes (vertical)
        </div>
        <div className="mb-3 text-[12px] text-[var(--pa-muted)]">
          Link de YouTube o Vimeo en formato vertical — se usa como enlace en
          el catálogo de WhatsApp (opcional, distinto del de WASI).
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={videoUrlRedes}
            onChange={(e) => setVideoUrlRedes(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            disabled={busy}
            className="min-w-[280px] flex-1 rounded-lg border border-[var(--pa-border)] px-3 py-2 text-[13px]"
          />
          <button
            type="button"
            disabled={busy || !videoRedesDirty}
            onClick={onSaveVideoRedes}
            className="rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-40"
          >
            Guardar
          </button>
          {videoRedesSaved && !videoRedesDirty && (
            <span className="text-[12px] font-semibold text-[var(--pa-accent)]">
              ✓ Guardado
            </span>
          )}
        </div>
      </div>

      <div className="mb-5 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-4">
        <div className="mb-2 text-[13px] font-bold text-[var(--pa-ink)]">
          🎬 Reel automático
        </div>
        <div className="mb-3 text-[12px] text-[var(--pa-muted)]">
          Reel vertical 15 s (1080×1920) con plantilla Ventana + panel: recorrido
          por las fotos, datos del inmueble y cierre con tu Instagram — generado
          en el servidor (Remotion). Requiere al menos {MIN_REEL_PHOTOS} fotos,
          precio y tu @ en{" "}
          <Link href="/settings" className="font-semibold text-[var(--pa-navy)] underline">
            Ajustes → Perfil
          </Link>
          .
        </div>
        {reelBlockers.length > 0 ? (
          <p className="mb-2 text-[12px] text-[#8A4E12]">
            Falta {reelBlockers.join("; ")} para generar o regenerar el reel.
          </p>
        ) : null}
        {reelActionError && (
          <p className="mb-2 text-[12px] text-[var(--pa-danger)]">{reelActionError}</p>
        )}
        {!property.reelEstado && (
          <button
            type="button"
            disabled={reelBusy || !canStartReel}
            onClick={onGenerateReel}
            className="rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-40"
          >
            {reelBusy ? "Encolando…" : "Generar reel"}
          </button>
        )}
        {property.reelEstado === "generando" && (
          <div className="flex items-center gap-2 text-[13px] text-[var(--pa-muted)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--pa-accent)]" />
            Generando reel… puede tardar varios minutos. No cierres esta ficha.
          </div>
        )}
        {property.reelEstado === "listo" && property.reelUrl && (
          <div className="flex flex-col gap-2">
            <video
              controls
              src={property.reelUrl}
              poster={property.reelCoverUrl ?? undefined}
              className="w-[220px] rounded-lg"
            />
            {property.reelInstagramEstado === "publicado" && (
              <p className="text-[12px] text-[#8A4E12]">
                Si regeneras el video, en Instagram seguirá la versión anterior hasta
                que quites el Reel y lo vuelvas a publicar.
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={reelBusy || !canStartReel}
                onClick={onRegenerateReel}
                className="rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-ink)] disabled:opacity-50"
              >
                🔁 Regenerar
              </button>
              <a
                href={property.reelUrl}
                download
                className="flex items-center rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-ink)]"
              >
                ⬇ Descargar
              </a>
            </div>
            <div className="mt-2 border-t border-[var(--pa-border)] pt-2">
              {igReelActionError && (
                <p className="mb-2 text-[12px] text-[var(--pa-danger)]">{igReelActionError}</p>
              )}
              {(!property.reelInstagramEstado || property.reelInstagramEstado === "error") && (
                <div className="flex flex-col gap-2">
                  {property.reelInstagramEstado === "error" && (
                    <p className="text-[12px] text-[var(--pa-danger)]">
                      {property.reelInstagramMensaje ?? "No se pudo publicar el reel en Instagram."}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={igReelBusy}
                    onClick={onPublishReelInstagram}
                    className="w-fit rounded-lg bg-[var(--pa-navy)] px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-40"
                  >
                    {igReelBusy
                      ? "Publicando…"
                      : property.reelInstagramEstado === "error"
                        ? "Reintentar"
                        : "📸 Publicar como Reel en Instagram"}
                  </button>
                </div>
              )}
              {property.reelInstagramEstado === "en_proceso" && (
                <div className="flex items-center gap-2 text-[13px] text-[var(--pa-muted)]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--pa-accent)]" />
                  Publicando en Instagram…
                </div>
              )}
              {property.reelInstagramEstado === "publicado" && (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-[var(--pa-accent)]">
                    ✓ Publicado como Reel en Instagram
                  </span>
                  <button
                    type="button"
                    disabled={igReelBusy}
                    onClick={onDeleteReelInstagram}
                    className="rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-danger)] disabled:opacity-50"
                  >
                    Quitar de Instagram
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {property.reelEstado === "error" && (
          <div className="flex flex-col gap-2">
            <p className="text-[12px] text-[var(--pa-danger)]">
              {property.reelMensaje ?? "No se pudo generar el reel."}
            </p>
            <button
              type="button"
              disabled={reelBusy}
              onClick={onGenerateReel}
              className="w-fit rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-ink)] disabled:opacity-50"
            >
              Reintentar
            </button>
          </div>
        )}
      </div>

      <PrimaryBlock onClick={onNext} disabled={busy} className="w-[220px]">
        Continuar a canales
      </PrimaryBlock>
      {editorIndex !== null && fotos.length > 0 && (
        <PhotoEditorModal
          property={property}
          photos={fotos}
          startIndex={Math.min(editorIndex, fotos.length - 1)}
          token={token}
          onClose={() => setEditorIndex(null)}
          onSaved={onPropertyUpdated}
        />
      )}
    </div>
  );
}

const AI_ACTIONS: {
  label: string;
  action: "generate" | "improve" | "shorten" | "professional" | "persuasive";
}[] = [
  { label: "Sugerir", action: "generate" },
  { label: "Mejorar", action: "improve" },
  { label: "Acortar", action: "shorten" },
  { label: "Más profesional", action: "professional" },
  { label: "Más persuasivo", action: "persuasive" },
];

function connectionBadge(conn: ChannelConnection | undefined): {
  label: string;
  className: string;
  hint?: string;
} {
  if (!conn) {
    return {
      label: "Sin datos",
      className: "bg-[var(--pa-bg-alt)] text-[var(--pa-faint)]",
    };
  }
  if (conn.status === "connected") {
    return {
      label: "Conectado",
      className: "bg-[var(--pa-success-bg)] text-[var(--pa-accent)]",
    };
  }
  if (conn.status === "unavailable") {
    return {
      label: "No disponible",
      className: "bg-[var(--pa-bg-alt)] text-[var(--pa-muted)]",
      hint: conn.issue ?? "Próximamente",
    };
  }
  if (conn.status === "needs_auth") {
    return {
      label: "Requiere autorización",
      className: "bg-[var(--pa-warning-bg)] text-[var(--pa-warning-ink)]",
      hint: conn.issue ?? undefined,
    };
  }
  return {
    label: "No configurado",
    className: "bg-[var(--pa-warning-bg)] text-[var(--pa-warning-ink)]",
    hint: conn.issue ?? "Revisa la configuración en el VPS",
  };
}

function ChannelsStep({
  toggles,
  connections,
  stalePhotoChannels,
  channelSelectable,
  channelToggleHint,
  onToggle,
  publicationId,
  token,
  onAiApplied,
  busy,
  isDirty,
  onSave,
  onNext,
}: {
  toggles: Record<ChannelId, boolean>;
  connections: ChannelConnection[];
  stalePhotoChannels: string[];
  channelSelectable: (id: ChannelId) => boolean;
  channelToggleHint: (id: ChannelId) => string | undefined;
  onToggle: (id: ChannelId) => void;
  publicationId: string;
  token?: string;
  onAiApplied: (title: string, body: string) => void;
  busy: boolean;
  isDirty: boolean;
  onSave: () => void;
  onNext: () => void;
}) {
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string>("generate");
  const stale = new Set(stalePhotoChannels.map(normalizeStalePhotoChannel));

  const runAi = async (
    action: (typeof AI_ACTIONS)[number]["action"],
  ) => {
    setAiBusy(true);
    setAiError(null);
    setLastAction(action);
    try {
      const suggestion = await publicationsService.aiSuggest(
        publicationId,
        action,
        token,
      );
      onAiApplied(suggestion.title, suggestion.body);
      await publicationsService.patch(
        publicationId,
        {
          sharedTitle: suggestion.title,
          sharedBody: suggestion.body,
        },
        token,
      );
    } catch {
      setAiError("No se pudo generar la sugerencia de IA.");
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="max-w-[920px]">
      <div className="mb-1 text-xl font-extrabold text-[var(--pa-ink)]">
        ¿Dónde publicar?
      </div>
      <div className="mb-6 text-[13px] text-[var(--pa-muted)]">
        Activa los canales conectados para esta propiedad.
      </div>
      {stale.has("reel") && (
        <div className="mb-4 rounded-xl border border-[var(--pa-warning)]/30 bg-[var(--pa-warning-bg)] px-4 py-3 text-[13px] text-[var(--pa-warning-ink)]">
          <span className="font-bold">Reel.</span> Hay fotos actualizadas.
          Vuelve a publicar para reflejarlas.
        </div>
      )}
      <div className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
        {CHANNEL_ORDER.map((id) => {
          const meta = CHANNEL_META[id];
          const on = toggles[id];
          const conn = connections.find((c) => c.channelId === id);
          // "wasi_secundario" es opcional (onboarding Alvaro, 2026-12-26):
          // sin fila conectada, ni siquiera existe la card para este asesor.
          if (id === "wasi_secundario" && !conn) return null;
          const badge = connectionBadge(conn);
          const selectable = channelSelectable(id);
          const toggleHint = channelToggleHint(id);
          const displayName =
            id === "wasi_secundario" && conn?.accountName && conn.accountName !== id
              ? `WASI ${conn.accountName}`
              : meta.name;
          return (
            <div
              key={id}
              className={`rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-[18px] ${
                !selectable ? "opacity-80" : ""
              }`}
            >
              <div className="mb-3 flex items-start gap-3">
                <ChannelLogo channelId={id} size={40} />
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="text-sm font-bold leading-snug text-[var(--pa-ink)]">
                    {displayName}
                  </div>
                  {meta.subtitle ? (
                    <div className="text-[11px] leading-snug text-[var(--pa-muted)]">
                      {meta.subtitle}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label={`Alternar ${displayName}`}
                  disabled={!selectable}
                  onClick={() => onToggle(id)}
                  className={`relative mt-1 h-[22px] w-10 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    on ? "bg-[var(--pa-navy)]" : "bg-[var(--pa-border)]"
                  }`}
                >
                  <span
                    className="absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all"
                    style={{ left: on ? 21 : 3 }}
                  />
                </button>
              </div>
              <span
                className={`inline-block rounded-md px-2.5 py-1 text-[10px] font-bold ${badge.className}`}
              >
                {badge.label}
              </span>
              {badge.hint && (
                <p className="mt-2 text-[11px] leading-snug text-[var(--pa-muted)]">
                  {badge.hint}
                </p>
              )}
              {toggleHint ? (
                <p className="mt-2 text-[11px] leading-snug text-[var(--pa-muted)]">
                  {toggleHint}
                </p>
              ) : null}
              {stale.has(id) && (
                <p className="mt-2 rounded-lg bg-[var(--pa-warning-bg)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--pa-warning-ink)]">
                  Hay fotos actualizadas. Vuelve a publicar para reflejarlas.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mb-6 rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-6 py-5">
        <div className="mb-3.5 flex items-center gap-2">
          <span className="rounded-md bg-[var(--pa-info-bg)] px-2 py-0.5 text-[11px] font-bold text-[#47586A]">
            IA
          </span>
          <span className="text-[13px] font-bold text-[var(--pa-ink)]">
            Contenido con IA
          </span>
        </div>
        {aiError && (
          <p className="mb-2 text-xs text-[var(--pa-danger)]">{aiError}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {AI_ACTIONS.map((a) => (
            <button
              key={a.action}
              type="button"
              disabled={aiBusy || busy}
              onClick={() => void runAi(a.action)}
              className={`rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50 ${
                lastAction === a.action
                  ? "bg-[var(--pa-navy)] text-white"
                  : "border border-[var(--pa-border)] text-[#45525E]"
              }`}
            >
              {aiBusy && lastAction === a.action ? "Generando…" : a.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-[var(--pa-faint)]">
          La IA sugiere; siempre revisas y apruebas antes de publicar.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onSave}
          disabled={!isDirty || busy}
          className="rounded-xl border border-[var(--pa-navy)] bg-[var(--pa-surface)] px-6 py-3.5 text-center text-[13px] font-bold text-[var(--pa-navy)] transition-opacity hover:bg-[var(--pa-bg)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Guardando…" : "Guardar cambios"}
        </button>
        <PrimaryBlock onClick={onNext} disabled={busy || aiBusy} className="w-[240px]">
          {busy ? "Guardando…" : "Continuar a personalizar"}
        </PrimaryBlock>
      </div>
    </div>
  );
}

const PLATFORM_LIMITS: Record<string, number> = {
  wasi: 1000,
  facebook: 500,
  instagram: 2200,
  whatsapp: 300,
};

function CustomizeStep({
  selectedChannels,
  sharedTitle,
  sharedBody,
  platformContent,
  portadaUrl,
  onPlatformContentChange,
  busy,
  isDirty,
  onSave,
  onNext,
}: {
  selectedChannels: ChannelId[];
  sharedTitle: string;
  sharedBody: string;
  platformContent: Partial<Record<ChannelId, { title: string; body: string }>>;
  portadaUrl: string | null;
  onPlatformContentChange: (
    channelId: ChannelId,
    title: string,
    body: string,
  ) => void;
  busy: boolean;
  isDirty: boolean;
  onSave: () => void;
  onNext: () => void;
}) {
  const platforms = selectedChannels.map((id) => ({
    id,
    label: CHANNEL_META[id].name,
  }));
  const [active, setActive] = useState<ChannelId>(
    selectedChannels[0] ?? "wasi",
  );

  const activeContent = platformContent[active] ?? {
    title: sharedTitle,
    body: sharedBody,
  };
  const limit = PLATFORM_LIMITS[active] ?? 1000;

  const switchChannel = (next: ChannelId) => {
    setActive(next);
  };

  return (
    <div className="max-w-[960px]">
      <div className="mb-1 text-xl font-extrabold text-[var(--pa-ink)]">
        Personalizar por canal
      </div>
      <p className="mb-6 text-[13px] text-[var(--pa-muted)]">
        Ajusta título y descripción para cada canal seleccionado.
      </p>
      <div className="mb-6 flex w-fit max-w-full flex-wrap gap-1.5 rounded-xl bg-[var(--pa-bg-alt)] p-1">
        {platforms.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => switchChannel(p.id)}
            className={`rounded-[9px] px-[18px] py-2.5 text-xs transition-colors ${
              active === p.id
                ? "bg-white font-bold text-[var(--pa-navy)] shadow-sm"
                : "font-semibold text-[var(--pa-muted)]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1fr_340px]">
        <Card>
          <div className={label}>Título ({CHANNEL_META[active].name})</div>
          <input
            className={`${input} mb-4`}
            value={activeContent.title}
            onChange={(e) =>
              onPlatformContentChange(active, e.target.value, activeContent.body)
            }
          />
          <div className="mb-1.5 flex items-center justify-between">
            <div className={label}>Descripción</div>
            <span className="text-[11px] text-[var(--pa-faint)]">
              {activeContent.body.length}/{limit}
            </span>
          </div>
          <textarea
            className={`${input} min-h-[140px] font-normal leading-relaxed text-[#45525E]`}
            value={activeContent.body}
            onChange={(e) =>
              onPlatformContentChange(
                active,
                activeContent.title,
                e.target.value,
              )
            }
          />
        </Card>
        <div>
          <div className="mb-2.5 text-[11px] font-bold uppercase text-[var(--pa-faint)]">
            Vista previa
          </div>
          <div className="overflow-hidden rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)]">
            {portadaUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={portadaUrl}
                alt=""
                className="aspect-[4/3] w-full object-cover"
              />
            ) : (
              <div className="aspect-[4/3] w-full bg-[repeating-linear-gradient(45deg,#E4E8EC,#E4E8EC_10px,#EDEFF2_10px,#EDEFF2_20px)]" />
            )}
            <div className="p-3.5">
              <div className="mb-1 text-[13px] font-bold text-[var(--pa-ink)]">
                {activeContent.title}
              </div>
              <div className="line-clamp-4 text-xs leading-relaxed text-[#45525E]">
                {activeContent.body}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onSave}
          disabled={!isDirty || busy}
          className="rounded-xl border border-[var(--pa-navy)] bg-[var(--pa-surface)] px-6 py-3.5 text-center text-[13px] font-bold text-[var(--pa-navy)] transition-opacity hover:bg-[var(--pa-bg)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Guardando…" : "Guardar cambios"}
        </button>
        <PrimaryBlock onClick={onNext} disabled={busy} className="w-[220px]">
          {busy ? "Guardando…" : "Ir a vista previa"}
        </PrimaryBlock>
      </div>
    </div>
  );
}

function PreviewStep({
  property,
  publication,
  connections,
  channelSelectable,
  channelToggleHint,
  selectedChannels,
  onToggleChannel,
  busy,
  actionError,
  onPublishNow,
  onSchedule,
  onDraft,
  onCancelSchedule,
}: {
  property: Property;
  publication: Publication;
  connections: ChannelConnection[];
  channelSelectable: (id: ChannelId) => boolean;
  channelToggleHint: (id: ChannelId) => string | undefined;
  selectedChannels: Record<ChannelId, boolean>;
  onToggleChannel: (id: ChannelId) => void;
  busy: boolean;
  actionError: string | null;
  onPublishNow: (channels: ChannelId[]) => void;
  onSchedule: (date: string, time: string, channels: ChannelId[]) => void;
  onDraft: () => void;
  onCancelSchedule: () => void;
}) {
  const [scheduling, setScheduling] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(tomorrowDateString());
  const [scheduleTime, setScheduleTime] = useState("17:00");
  const isScheduled = publication.status === "scheduled";
  const activeChannels = useMemo(
    () => CHANNEL_ORDER.filter((id) => selectedChannels[id]),
    [selectedChannels],
  );
  const facts = [
    property.alcobas !== null ? `${property.alcobas} alcobas` : null,
    property.banos !== null ? `${property.banos} baños` : null,
    property.parqueaderos !== null ? `${property.parqueaderos} parqueadero` : null,
    property.areaM2 !== null ? `${property.areaM2} m²` : null,
  ].filter(Boolean) as string[];

  return (
    <div className="grid max-w-[1100px] grid-cols-1 gap-7 lg:grid-cols-[1fr_340px]">
      <div className="overflow-hidden rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)]">
        {property.portadaUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={property.portadaUrl}
            alt=""
            className="h-[280px] w-full object-cover"
          />
        ) : (
          <div className="h-[280px] w-full bg-[repeating-linear-gradient(45deg,#E4E8EC,#E4E8EC_12px,#EDEFF2_12px,#EDEFF2_24px)]" />
        )}
        <div className="p-[22px]">
          <div className="mb-1.5 text-[19px] font-extrabold text-[var(--pa-ink)]">
            {property.titulo}
          </div>
          <div className="mb-2.5 text-xl font-extrabold text-[var(--pa-navy)]">
            {formatPrice(property.precio, property.esArriendo)}
          </div>
          <div className="mb-3.5 flex flex-wrap gap-4 text-[13px] text-[var(--pa-muted)]">
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
          </div>
          <div className="text-[13px] leading-relaxed text-[#45525E]">
            {property.descripcion ??
              `${property.tipo} en ${property.municipio}, ${property.barrio ?? ""}.`}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Card>
          <div className="mb-3 text-xs font-bold uppercase text-[var(--pa-muted)]">
            Canales a publicar
          </div>
          <div className="space-y-2">
            {CHANNEL_ORDER.map((id) => {
              const meta = CHANNEL_META[id];
              const conn = connections.find((c) => c.channelId === id);
              // "wasi_secundario" es opcional (onboarding Alvaro, 2026-12-26):
              // a diferencia de los demás canales, no existe fila por
              // defecto para nadie — sin conexión, ni siquiera se muestra
              // la card (los demás sí se muestran deshabilitados).
              if (id === "wasi_secundario" && !conn) return null;
              const selectable = channelSelectable(id);
              const toggleHint = channelToggleHint(id);
              const on = selectedChannels[id];
              const displayName =
                id === "wasi_secundario" && conn?.accountName && conn.accountName !== id
                  ? `WASI ${conn.accountName}`
                  : meta.name;
              return (
                <div
                  key={id}
                  className={`flex items-center gap-3 rounded-xl border border-[var(--pa-border)] px-3 py-2.5 ${
                    !selectable ? "opacity-70" : ""
                  }`}
                >
                  <ChannelLogo channelId={id} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold text-[var(--pa-ink)]">
                      {displayName}
                    </div>
                    {!selectable && toggleHint ? (
                      <div className="text-[10px] text-[var(--pa-muted)]">
                        {toggleHint}
                      </div>
                    ) : null}
                    {busy && on ? (
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--pa-warning-ink)]">
                        <Spinner size={12} />
                        Publicando…
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label={`Alternar ${displayName}`}
                    disabled={!selectable || busy}
                    onClick={() => onToggleChannel(id)}
                    className={`relative h-[22px] w-10 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      on ? "bg-[var(--pa-navy)]" : "bg-[var(--pa-border)]"
                    }`}
                  >
                    <span
                      className="absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all"
                      style={{ left: on ? 21 : 3 }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
          {activeChannels.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--pa-danger)]">
              Activa al menos un canal para publicar.
            </p>
          ) : null}
        </Card>
        <Card>
          <div className="mb-3 text-xs font-bold uppercase text-[var(--pa-muted)]">
            Checklist
          </div>
          <div className="space-y-1.5 text-[13px] text-[var(--pa-ink)]">
            <div>✓ Fotos completas</div>
            <div>✓ Precio definido</div>
            <div>✓ Canales conectados</div>
            <div>○ Contenido revisado</div>
          </div>
        </Card>
        {actionError && (
          <p className="text-sm text-[var(--pa-danger)]">{actionError}</p>
        )}
        {isScheduled ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--pa-warning)]/40 bg-[var(--pa-surface)] p-[18px]">
            <div className="text-[13px] font-bold text-[var(--pa-ink)]">
              Publicación programada
            </div>
            <div className="text-xs text-[var(--pa-muted)]">
              {formatScheduledFor(publication.scheduledFor, publication.timezone)}
            </div>
            <PrimaryBlock onClick={() => setScheduling(true)} disabled={busy}>
              Reprogramar
            </PrimaryBlock>
            <button
              type="button"
              onClick={onCancelSchedule}
              disabled={busy}
              className="rounded-xl border border-[var(--pa-danger)] px-6 py-3 text-center text-[13px] font-bold text-[var(--pa-danger)] disabled:opacity-50"
            >
              {busy ? "Cancelando…" : "Cancelar programación"}
            </button>
          </div>
        ) : !scheduling ? (
          <>
            <PrimaryBlock
              onClick={() => onPublishNow(activeChannels)}
              disabled={busy || activeChannels.length === 0}
            >
              {busy ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Spinner size={14} className="text-white" />
                  Publicando…
                </span>
              ) : (
                "Publicar ahora"
              )}
            </PrimaryBlock>
            <button
              type="button"
              onClick={() => setScheduling(true)}
              disabled={busy || activeChannels.length === 0}
              className="rounded-xl border border-[var(--pa-border)] px-6 py-3 text-center text-[13px] font-bold text-[var(--pa-ink)] disabled:opacity-50"
            >
              Programar…
            </button>
            <button
              type="button"
              onClick={onDraft}
              disabled={busy}
              className="py-1.5 text-center text-[13px] font-bold text-[var(--pa-muted)] disabled:opacity-50"
            >
              Guardar como borrador
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-[18px]">
            <div>
              <div className={label}>Fecha</div>
              <input
                className={input}
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </div>
            <div>
              <div className={label}>Hora</div>
              <input
                className={input}
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
              />
            </div>
            <PrimaryBlock
              onClick={() => onSchedule(scheduleDate, scheduleTime, activeChannels)}
              disabled={busy || activeChannels.length === 0}
            >
              {busy ? "Programando…" : "Confirmar programación"}
            </PrimaryBlock>
            <button
              type="button"
              onClick={() => setScheduling(false)}
              disabled={busy}
              className="py-1.5 text-center text-[13px] font-bold text-[var(--pa-muted)]"
            >
              Volver
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultsStep({
  property,
  publication,
  publicationId,
  channelResults,
  connections,
  sharedTitle,
  sharedBody,
  platformContent,
  republishedChannelIds,
  token,
  busy,
  actionError,
  onCancelSchedule,
  onReprogram,
  onRepublished,
  onResultUpdated,
  onPublicationRefresh,
}: {
  property: Property;
  publication: Publication;
  publicationId: string;
  channelResults: ChannelResult[];
  connections: ChannelConnection[];
  sharedTitle: string;
  sharedBody: string;
  platformContent: PlatformContent[];
  republishedChannelIds: Set<ChannelId>;
  token?: string;
  busy: boolean;
  actionError: string | null;
  onCancelSchedule: () => void;
  onReprogram: () => void;
  onRepublished: (channelId: ChannelId) => void;
  onResultUpdated: (result: ChannelResult) => void;
  onPublicationRefresh: (publication: Publication) => void;
}) {
  const { session } = useAuth();
  const isAdmin = session?.role === "admin";
  // Pedido de Cristhian (2026-11-07): el re-login de Marketplace ya no es
  // solo de admin -- el asesor dueño de la ficha también puede reiniciar SU
  // propia sesión sin depender de uno (backend: _require_marketplace_login_access).
  const canRequestMarketplaceLogin =
    isAdmin || property.ownerAgenteId === session?.id;
  const [retrying, setRetrying] = useState<ChannelId | null>(null);
  const [republishing, setRepublishing] = useState<ChannelId | null>(null);
  const [removing, setRemoving] = useState<ChannelId | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [republishError, setRepublishError] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // Re-login de Marketplace: cuando falla "Sesión de Andreina no activa" en
  // el resultado de Facebook, se ofrece un botón que dispara/encola que la
  // PC abra el navegador de login — en vez de tener que correr el comando
  // por SSH/AnyDesk. Ver POST /api/marketplace/login (backend compartido).
  const [mpLoginState, setMpLoginState] = useState<
    "idle" | "pending" | "done" | "error"
  >("idle");
  const [mpLoginMessage, setMpLoginMessage] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    kind: "remove" | "republish";
    channelId: ChannelId;
  } | null>(null);

  const { pollTimedOut } = usePublicationPoll(
    publicationId,
    publication,
    onPublicationRefresh,
    token,
  );

  const pendingWasiSecundarioConn =
    pendingConfirm?.channelId === "wasi_secundario"
      ? connections.find((c) => c.channelId === "wasi_secundario")
      : undefined;
  const pendingChannelName = pendingConfirm
    ? pendingWasiSecundarioConn?.accountName &&
      pendingWasiSecundarioConn.accountName !== pendingConfirm.channelId
      ? `WASI ${pendingWasiSecundarioConn.accountName}`
      : CHANNEL_META[pendingConfirm.channelId].name
    : "";

  // "wasi_secundario" es opcional (onboarding Alvaro, 2026-12-26): sin
  // conexión ni resultado real para este asesor, ni siquiera entra en el
  // resumen de resultados — para cualquier otro agente, esto nunca aparece.
  const resultChannelIds = CHANNEL_ORDER.filter(
    (id) =>
      id !== "wasi_secundario" ||
      connections.some((c) => c.channelId === "wasi_secundario") ||
      channelResults.some((r) => r.channelId === "wasi_secundario"),
  );
  const results = resultChannelIds.map((id) => {
    const found = channelResults.find((r) => r.channelId === id);
    if (!found) {
      return {
        id,
        status: "none" as ChannelStatus,
        meta: "No se intentó publicar",
        error: null as string | null,
        note: null as string | null,
        personalized: false,
        canRetry: false,
        canRemove: false,
        canRepublish: false,
        inFlight: false,
        apiStatus: null as ChannelResultStatus | null,
        durationLine: null as string | null,
      };
    }
    const uiStatus = mapResultStatus(found.status);
    const isPublished = found.status === "published";
    const inFlight =
      found.status === "publishing" || found.status === "pending";
    const channelPc = platformContentForChannel(platformContent, id);
    return {
      id,
      status: uiStatus,
      apiStatus: found.status,
      inFlight,
      meta: formatChannelResultMeta(found, {
        republished: republishedChannelIds.has(id),
      }),
      error: found.status === "failed" ? found.errorMessage : null,
      // inFlight incluido (sesión 2026-10-09): el backend ahora manda
      // progreso real ("Subiendo foto N/total") en statusNote mientras el
      // canal está "publishing" (WASI), no solo cuando ya terminó.
      note: isPublished || inFlight ? found.statusNote : null,
      personalized: isChannelPersonalized(sharedTitle, sharedBody, channelPc),
      canRetry: found.status === "failed",
      canRemove: isPublished,
      canRepublish: isPublished,
      durationLine: formatChannelDurationLine(found),
    };
  });
  const publishedCount = results.filter((r) => r.status === "published").length;
  // Único canal que depende de un navegador Playwright corriendo en una PC
  // puntual -- WhatsApp/WASI/Instagram/Entrega publican vía API desde el VPS
  // y no se interrumpen si esta computadora se apaga (pedido de Cristhian,
  // 2026-11-07, alcance confirmado explícitamente a solo Marketplace).
  const marketplaceInFlight = results.some(
    (r) => r.id === "facebook" && r.inFlight,
  );
  const scheduledCount = results.filter(
    (r) => r.status === "progress" && channelResults.find((c) => c.channelId === r.id)?.status === "scheduled",
  ).length;
  const isScheduled = publication.status === "scheduled";
  const actionBusy = retrying !== null || republishing !== null || removing !== null;
  const pct =
    results.length === 0
      ? 0
      : Math.round((publishedCount / results.length) * 100);

  const mpLoginPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    return () => {
      if (mpLoginPollRef.current) clearInterval(mpLoginPollRef.current);
    };
  }, []);

  const onMarketplaceLogin = async () => {
    setMpLoginState("pending");
    setMpLoginMessage(null);
    try {
      await marketplaceLoginService.trigger(property.id, token);
    } catch (err) {
      setMpLoginState("error");
      setMpLoginMessage(
        err instanceof ApiError
          ? err.message
          : "No se pudo iniciar el re-login de Marketplace.",
      );
      return;
    }
    if (mpLoginPollRef.current) clearInterval(mpLoginPollRef.current);
    mpLoginPollRef.current = setInterval(async () => {
      try {
        const status = await marketplaceLoginService.getStatus(property.id, token);
        if (status.estado === "pendiente" || status.estado === null) return;
        if (mpLoginPollRef.current) {
          clearInterval(mpLoginPollRef.current);
          mpLoginPollRef.current = null;
        }
        setMpLoginState(status.estado === "completado" ? "done" : "error");
        setMpLoginMessage(status.mensaje);
      } catch {
        // Red momentánea -- se reintenta en el próximo tick, no se corta el poll.
      }
    }, 5000);
  };

  const onRetry = async (channelId: ChannelId) => {
    setRetrying(channelId);
    setRetryError(null);
    try {
      const result = await publicationsService.retryChannel(
        publicationId,
        channelId,
        token,
      );
      onResultUpdated(result);
      const refreshed = await publicationsService.get(publicationId, token);
      onPublicationRefresh(refreshed);
    } catch {
      setRetryError(
        `No se pudo reintentar la publicación de ${CHANNEL_META[channelId].name}.`,
      );
    } finally {
      setRetrying(null);
    }
  };

  const runConfirmedChannelAction = async () => {
    if (!pendingConfirm) return;
    const { kind, channelId } = pendingConfirm;
    if (kind === "republish") {
      setRepublishing(channelId);
      setRepublishError(null);
      try {
        const result = await publicationsService.republishChannel(
          publicationId,
          channelId,
          token,
        );
        onResultUpdated(result);
        const refreshed = await publicationsService.get(publicationId, token);
        onPublicationRefresh(refreshed);
        onRepublished(channelId);
        setPendingConfirm(null);
      } catch {
        setRepublishError(
          `No se pudo republicar en ${CHANNEL_META[channelId].name}.`,
        );
      } finally {
        setRepublishing(null);
      }
      return;
    }
    setRemoving(channelId);
    setRemoveError(null);
    try {
      const result = await publicationsService.removeChannel(
        publicationId,
        channelId,
        token,
      );
      onResultUpdated(result);
      const refreshed = await publicationsService.get(publicationId, token);
      onPublicationRefresh(refreshed);
      setPendingConfirm(null);
    } catch {
      setRemoveError(
        `No se pudo quitar la publicación de ${CHANNEL_META[channelId].name}.`,
      );
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div className="max-w-[760px]">
      {isScheduled && (
        <div className="mb-5 rounded-2xl border border-[var(--pa-warning)]/40 bg-[var(--pa-surface)] px-6 py-5">
          <div className="mb-1 text-[13px] font-bold text-[var(--pa-ink)]">
            Publicación programada
          </div>
          <div className="mb-4 text-xs text-[var(--pa-muted)]">
            {formatScheduledFor(publication.scheduledFor, publication.timezone)}
            {scheduledCount > 0
              ? ` · ${scheduledCount} canal${scheduledCount === 1 ? "" : "es"} pendiente${scheduledCount === 1 ? "" : "s"}`
              : ""}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onReprogram}
              disabled={busy}
              className="rounded-[10px] bg-[var(--pa-navy)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Reprogramar
            </button>
            <button
              type="button"
              onClick={onCancelSchedule}
              disabled={busy}
              className="rounded-[10px] border border-[var(--pa-danger)] px-4 py-2 text-xs font-bold text-[var(--pa-danger)] disabled:opacity-50"
            >
              {busy ? "Cancelando…" : "Cancelar programación"}
            </button>
          </div>
        </div>
      )}
      <div className="mb-5 rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-6 py-5">
        <div className="mb-2.5 text-[13px] font-bold text-[var(--pa-ink)]">
          {isScheduled
            ? `${scheduledCount || results.length} canal${(scheduledCount || results.length) === 1 ? "" : "es"} programado${(scheduledCount || results.length) === 1 ? "" : "s"}`
            : `${publishedCount} de ${results.length} canales publicados`}{" "}
          · {property.titulo}
        </div>
        <div className="h-2 overflow-hidden rounded bg-[var(--pa-bg-alt)]">
          <div
            className="h-full bg-[var(--pa-accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      {marketplaceInFlight && (
        <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-[var(--pa-warning-ink)] bg-[var(--pa-warning)]/15 px-4 py-3">
          <span className="text-base leading-none" aria-hidden="true">
            ⚠️
          </span>
          <p className="text-xs font-semibold text-[var(--pa-warning-ink)]">
            Publicando en Facebook Marketplace — no apagues ni suspendas esta
            computadora mientras el proceso termina, o la publicación quedará
            a medias.
          </p>
        </div>
      )}
      {actionError && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{actionError}</p>
      )}
      {retryError && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{retryError}</p>
      )}
      {removeError && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{removeError}</p>
      )}
      {republishError && (
        <p className="mb-3 text-sm text-[var(--pa-danger)]">{republishError}</p>
      )}
      {pollTimedOut && (
        <p className="mb-3 text-sm text-[var(--pa-muted)]">
          La publicación sigue en proceso. Puedes esperar un poco más o refrescar
          la página para ver el resultado.
        </p>
      )}
      {results.map((r) => {
        const wasiSecundarioConn =
          r.id === "wasi_secundario"
            ? connections.find((c) => c.channelId === "wasi_secundario")
            : undefined;
        const resultDisplayName =
          wasiSecundarioConn?.accountName && wasiSecundarioConn.accountName !== r.id
            ? `WASI ${wasiSecundarioConn.accountName}`
            : CHANNEL_META[r.id].name;
        return (
        <div
          key={r.id}
          className="mb-3 flex items-center gap-3.5 rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-5 py-4"
        >
          <ChannelLogo channelId={r.id} size={36} />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-bold text-[var(--pa-ink)]">
              {resultDisplayName}
            </div>
            <div className="text-[11px] text-[var(--pa-faint)]">{r.meta}</div>
            {r.durationLine ? (
              <div className="text-[10px] text-[var(--pa-muted)]">{r.durationLine}</div>
            ) : null}
            {r.personalized ? (
              <div className="mt-1 inline-block rounded-md bg-[var(--pa-info-bg)] px-2 py-0.5 text-[10px] font-bold text-[#47586A]">
                Publicación personalizada
              </div>
            ) : null}
            {r.error ? (
              <div className="mt-1 text-xs text-[var(--pa-danger)]">{r.error}</div>
            ) : null}
            {r.note ? (
              r.id === "entrega" && /^https?:\/\//.test(r.note) ? (
                <a
                  href={r.note}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-xs font-semibold text-[var(--pa-navy)] underline"
                >
                  Ver carpeta en Google Drive ↗
                </a>
              ) : (
                <div className="mt-1 text-xs text-[var(--pa-muted)]">{r.note}</div>
              )
            ) : null}
            {r.id === "facebook" && mpLoginState === "done" ? (
              <div className="mt-1 text-xs text-[var(--pa-success)]">
                ✅ Sesión de Marketplace reiniciada — reintenta la publicación.
              </div>
            ) : null}
            {r.id === "facebook" && mpLoginState === "error" && mpLoginMessage ? (
              <div className="mt-1 text-xs text-[var(--pa-danger)]">
                No se pudo reiniciar la sesión: {mpLoginMessage}
              </div>
            ) : null}
          </div>
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[10px] font-bold ${STATUS_META[r.status].chip}`}
          >
            {r.inFlight ? <Spinner size={10} /> : null}
            {retrying === r.id
              ? "Reintentando…"
              : republishing === r.id
                ? "Republicando…"
                : r.apiStatus
                  ? channelResultChipLabel(r.apiStatus, r.status)
                  : STATUS_META[r.status].label}
          </span>
          {r.canRetry && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void onRetry(r.id)}
              className="whitespace-nowrap rounded-lg border border-[var(--pa-border)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--pa-ink)] disabled:opacity-50"
            >
              {retrying === r.id ? "Reintentando…" : "Reintentar"}
            </button>
          )}
          {canRequestMarketplaceLogin &&
            r.id === "facebook" &&
            mpLoginState !== "done" &&
            r.error?.includes("Sesión de Andreina no activa") && (
              <button
                type="button"
                disabled={actionBusy || mpLoginState === "pending"}
                onClick={() => void onMarketplaceLogin()}
                title="Abre un navegador en la PC para que alguien reinicie la sesión de Facebook a mano"
                className="whitespace-nowrap rounded-lg border border-[var(--pa-warning-ink)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--pa-warning-ink)] disabled:opacity-50"
              >
                {mpLoginState === "pending" ? "Abriendo sesión…" : "🔑 Reintentar login"}
              </button>
            )}
          {r.canRepublish && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() =>
                setPendingConfirm({ kind: "republish", channelId: r.id })
              }
              className="whitespace-nowrap rounded-lg border border-[var(--pa-navy)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--pa-navy)] disabled:opacity-50"
            >
              {republishing === r.id ? "Republicando…" : "Republicar"}
            </button>
          )}
          {r.canRemove && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() =>
                setPendingConfirm({ kind: "remove", channelId: r.id })
              }
              className="whitespace-nowrap rounded-lg border border-[var(--pa-danger)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--pa-danger)] disabled:opacity-50"
            >
              {removing === r.id ? "Quitando…" : "Quitar"}
            </button>
          )}
        </div>
        );
      })}

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === "remove"
            ? `¿Quitar de ${pendingChannelName}?`
            : `¿Republicar en ${pendingChannelName}?`
        }
        message={
          pendingConfirm?.kind === "remove"
            ? "El anuncio se ocultará o eliminará en ese canal. Podrás republicar después si lo necesitas."
            : "Se actualizará el anuncio con el título, descripción y fotos actuales de esta publicación."
        }
        confirmLabel={
          pendingConfirm?.kind === "remove" ? "Quitar" : "Republicar"
        }
        tone={pendingConfirm?.kind === "remove" ? "danger" : "primary"}
        busy={republishing !== null || removing !== null}
        onCancel={() => {
          if (republishing !== null || removing !== null) return;
          setPendingConfirm(null);
        }}
        onConfirm={() => void runConfirmedChannelAction()}
      />
    </div>
  );
}
