import {
  DISPOSICIONES,
  ORIENTACIONES,
  type Disposicion,
  type Orientacion,
} from "@/services/interfaces/properties";
import type {
  CicloVida,
  Intent,
  PhotoEditPoll,
  PhotoEditSave,
  PhotoEditStart,
  PhotoEditUndo,
  PropertiesService,
  Property,
  PropertyChannel,
  PropertyPhoto,
  ReelRoomLabelsResponse,
} from "@/services/interfaces/properties";
import type { ChannelStatus } from "@/design-system/channels";
import { CHANNEL_ORDER } from "@/design-system/channels";
import { etiquetaMotivoEliminacion } from "@/lib/motivoEliminacion";
import { normalizeStalePhotoChannel, photoEditCopyFromErrorCode } from "@/lib/photoEdit";
import { apiDownloadBlob, apiFetch, apiUploadForm } from "./client";

// Dedicated web API (backend/web en agente-inmobiliario). Reemplazó al puente
// temporal /api/mobile/properties*. El DTO web ya viene en el shape que espera
// el mapper de abajo (snake_case + channels), con reglas E-INV-01 por rol.
const LIST_PATH = "/api/web/properties";
const detailPath = (id: string) => `/api/web/properties/${id}`;

interface RawPhoto {
  id: string | number;
  url?: string | null;
  original_url?: string | null;
  archivo_original_url?: string | null;
  orden?: number | null;
  is_cover?: boolean | null;
  room_label?: string | null;
  reel_slot?: number | null;
  ia_retoque_guardado?: boolean | null;
  iaRetoqueGuardado?: boolean | null;
}

interface RawProperty {
  id: number | string;
  code?: string | null;
  titulo?: string | null;
  title?: string | null;
  tipo?: string | null;
  tipo_inmueble?: string | null;
  intent?: string | null;
  intencion?: string | null;
  municipio?: string | null;
  barrio?: string | null;
  localidad?: string | null;
  wasi_id_zone?: number | string | null;
  direccion?: string | null;
  codigo_postal?: string | null;
  precio?: number | string | null;
  alcobas?: number | string | null;
  habitaciones?: number | string | null;
  banos?: number | string | null;
  parqueaderos?: number | string | null;
  estrato?: number | string | null;
  piso?: number | string | null;
  area_m2?: number | string | null;
  area_privada?: number | string | null;
  area_construida?: number | string | null;
  nombre_conjunto?: string | null;
  administracion?: number | string | null;
  anio_construccion?: number | string | null;
  disposicion?: string | null;
  orientacion?: string | null;
  area_balcon?: number | string | null;
  apartamentos_por_piso?: number | string | null;
  pisos_edificio?: number | string | null;
  condicion?: string | null;
  feature_ids?: number[] | null;
  features?: string[] | null;
  descripcion?: string | null;
  telefono_contacto?: string | null;
  nombre_contacto?: string | null;
  numero_apartamento?: string | null;
  completeness?: number | null;
  missing_fields?: string[] | null;
  completeness_drive?: { is_complete?: boolean; missing_fields?: string[] } | null;
  predial?: string | null;
  afectaciones_inmueble?: string | null;
  afectaciones_detalle?: string | null;
  observaciones_inmueble?: string | null;
  precio_minimo_cliente?: string | null;
  puntos_favorables_externos?: string | null;
  puntos_favorables_internos?: string | null;
  detalle_parqueadero?: string | null;
  frente_fondo_m?: string | null;
  video_url?: string | null;
  video_url_redes?: string | null;
  reel_estado?: string | null;
  reel_url?: string | null;
  reel_cover_url?: string | null;
  reel_mensaje?: string | null;
  reel_instagram_estado?: string | null;
  reel_instagram_mensaje?: string | null;
  portada_url?: string | null;
  fotos?: RawPhoto[] | null;
  owner_agente_id?: number | string | null;
  owner_agente_nombre?: string | null;
  channels?: { id: string; status: string }[] | null;
  captured_at?: string | null;
  source_url?: string | null;
  canales_con_fotos_desactualizadas?: string[] | null;
  canalesConFotosDesactualizadas?: string[] | null;
  ciclo_vida?: string | null;
  eliminada_en?: string | null;
  motivo_eliminacion?: string | null;
  motivo_eliminacion_detalle?: string | null;
  motivo_eliminacion_etiqueta?: string | null;
}

function num(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function mapChannels(raw: RawProperty["channels"]): PropertyChannel[] {
  const byId = new Map<string, ChannelStatus>();
  for (const c of raw ?? []) {
    const status = (
      ["published", "progress", "error", "none", "imported"] as const
    ).includes(c.status as ChannelStatus)
      ? (c.status as ChannelStatus)
      : "none";
    byId.set(c.id, status);
  }
  return CHANNEL_ORDER.map((id) => ({ id, status: byId.get(id) ?? "none" }));
}

function mapStaleChannels(raw: RawProperty): string[] {
  const list =
    raw.canales_con_fotos_desactualizadas ??
    raw.canalesConFotosDesactualizadas ??
    [];
  return Array.isArray(list)
    ? list.map((id) => normalizeStalePhotoChannel(String(id)))
    : [];
}

function mapPhotos(raw: RawProperty["fotos"]): PropertyPhoto[] {
  return (raw ?? []).map((f, index) => {
    const url = f.url ?? "";
    const original = f.original_url ?? f.archivo_original_url ?? url;
    return {
      id: String(f.id),
      url,
      originalUrl: original || url,
      orden: typeof f.orden === "number" ? f.orden : index,
      isCover: Boolean(f.is_cover ?? index === 0),
      roomLabel: f.room_label?.trim() ? f.room_label.trim() : null,
      reelSlot:
        typeof f.reel_slot === "number" && f.reel_slot >= 1 ? f.reel_slot : null,
      iaRetoqueGuardado: Boolean(f.ia_retoque_guardado ?? f.iaRetoqueGuardado),
    };
  });
}

function mapProperty(raw: RawProperty): Property {
  const intent: Intent =
    (raw.intent ?? raw.intencion) === "Arriendo" ? "Arriendo" : "Venta";
  const fotos = mapPhotos(raw.fotos);
  return {
    id: String(raw.id),
    code: raw.code ?? String(raw.id),
    titulo: raw.titulo ?? raw.title ?? "(sin título)",
    tipo: raw.tipo ?? raw.tipo_inmueble ?? "",
    intent,
    municipio: raw.municipio ?? "",
    barrio: raw.barrio ?? null,
    localidad: raw.localidad ?? null,
    wasiIdZone: num(raw.wasi_id_zone),
    direccion: raw.direccion ?? null,
    codigoPostal: raw.codigo_postal ?? null,
    precio: num(raw.precio),
    esArriendo: intent === "Arriendo",
    alcobas: num(raw.alcobas ?? raw.habitaciones),
    banos: num(raw.banos),
    parqueaderos: num(raw.parqueaderos),
    estrato: num(raw.estrato),
    piso: num(raw.piso),
    areaM2: num(raw.area_m2),
    areaPrivada: num(raw.area_privada),
    areaConstruida: num(raw.area_construida),
    nombreConjunto: raw.nombre_conjunto ?? null,
    administracion: num(raw.administracion),
    anioConstruccion: num(raw.anio_construccion),
    disposicion: DISPOSICIONES.some((d) => d.value === raw.disposicion)
      ? (raw.disposicion as Disposicion)
      : null,
    orientacion: ORIENTACIONES.some((o) => o.value === raw.orientacion)
      ? (raw.orientacion as Orientacion)
      : null,
    areaBalcon: num(raw.area_balcon),
    apartamentosPorPiso: num(raw.apartamentos_por_piso),
    pisosEdificio: num(raw.pisos_edificio),
    condicion:
      raw.condicion === "Nuevo" ||
      raw.condicion === "Usado" ||
      raw.condicion === "Proyecto" ||
      raw.condicion === "En construcción"
        ? raw.condicion
        : null,
    featureIds: Array.isArray(raw.feature_ids)
      ? raw.feature_ids.map((x) => Number(x)).filter((n) => Number.isFinite(n))
      : [],
    features: Array.isArray(raw.features) ? raw.features : [],
    descripcion: raw.descripcion ?? null,
    telefonoContacto: raw.telefono_contacto?.trim()
      ? raw.telefono_contacto.trim()
      : null,
    nombreContacto: raw.nombre_contacto?.trim()
      ? raw.nombre_contacto.trim()
      : null,
    numeroApartamento: raw.numero_apartamento?.trim()
      ? raw.numero_apartamento.trim()
      : null,
    completeness: typeof raw.completeness === "number" ? raw.completeness : 0,
    missingFields: Array.isArray(raw.missing_fields) ? raw.missing_fields : [],
    completenessDrive: {
      isComplete: Boolean(raw.completeness_drive?.is_complete),
      missingFields: Array.isArray(raw.completeness_drive?.missing_fields)
        ? raw.completeness_drive.missing_fields
        : [],
    },
    predial: raw.predial ?? null,
    afectacionesInmueble: raw.afectaciones_inmueble ?? null,
    afectacionesDetalle: raw.afectaciones_detalle ?? null,
    observacionesInmueble: raw.observaciones_inmueble ?? null,
    precioMinimoCliente: raw.precio_minimo_cliente ?? null,
    puntosFavorablesExternos: raw.puntos_favorables_externos ?? null,
    puntosFavorablesInternos: raw.puntos_favorables_internos ?? null,
    detalleParqueadero: raw.detalle_parqueadero ?? null,
    frenteFondoM: raw.frente_fondo_m ?? null,
    videoUrl: raw.video_url ?? null,
    videoUrlRedes: raw.video_url_redes ?? null,
    reelEstado:
      raw.reel_estado === "generando" ||
      raw.reel_estado === "listo" ||
      raw.reel_estado === "error"
        ? raw.reel_estado
        : null,
    reelUrl: raw.reel_url ?? null,
    reelCoverUrl: raw.reel_cover_url ?? null,
    reelMensaje: raw.reel_mensaje ?? null,
    reelInstagramEstado:
      raw.reel_instagram_estado === "en_proceso" ||
      raw.reel_instagram_estado === "publicado" ||
      raw.reel_instagram_estado === "error"
        ? raw.reel_instagram_estado
        : null,
    reelInstagramMensaje: raw.reel_instagram_mensaje ?? null,
    portadaUrl: raw.portada_url ?? fotos[0]?.url ?? null,
    fotos,
    ownerAgenteId:
      raw.owner_agente_id !== null && raw.owner_agente_id !== undefined
        ? String(raw.owner_agente_id)
        : null,
    ownerAgenteNombre: raw.owner_agente_nombre?.trim()
      ? raw.owner_agente_nombre.trim()
      : null,
    channels: mapChannels(raw.channels),
    capturedAt: raw.captured_at ?? null,
    sourceUrl: raw.source_url ?? null,
    canalesConFotosDesactualizadas: mapStaleChannels(raw),
    cicloVida:
      raw.ciclo_vida === "inactiva" || raw.ciclo_vida === "eliminada"
        ? raw.ciclo_vida
        : "activa",
    eliminadaEn: raw.eliminada_en ?? null,
    motivoEliminacion: raw.motivo_eliminacion ?? null,
    motivoEliminacionDetalle: raw.motivo_eliminacion_detalle ?? null,
    motivoEliminacionEtiqueta:
      raw.motivo_eliminacion_etiqueta ??
      etiquetaMotivoEliminacion(
        raw.motivo_eliminacion,
        raw.motivo_eliminacion_detalle,
      ),
  };
}

function toWriteBody(
  data: Parameters<PropertiesService["create"]>[0],
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (data.titulo !== undefined) body.titulo = data.titulo;
  if (data.descripcion !== undefined) body.descripcion = data.descripcion;
  if (data.tipo !== undefined) body.tipo = data.tipo;
  if (data.municipio !== undefined) body.municipio = data.municipio;
  if (data.barrio !== undefined) body.barrio = data.barrio;
  if (data.localidad !== undefined) body.localidad = data.localidad;
  if (data.wasiIdZone !== undefined) body.wasi_id_zone = data.wasiIdZone;
  // La operación se guarda en la ficha: antes el servidor la deducía del
  // título y el precio, y con precio < 20M "Venta" volvía a salir "Arriendo".
  if (data.intent !== undefined) body.intent = data.intent;
  if (data.direccion !== undefined) body.direccion = data.direccion;
  if (data.codigoPostal !== undefined) body.codigo_postal = data.codigoPostal;
  if (data.precio !== undefined) body.precio = data.precio;
  if (data.alcobas !== undefined) body.alcobas = data.alcobas;
  if (data.banos !== undefined) body.banos = data.banos;
  if (data.parqueaderos !== undefined) body.parqueaderos = data.parqueaderos;
  if (data.estrato !== undefined) body.estrato = data.estrato;
  if (data.piso !== undefined) body.piso = data.piso;
  if (data.areaM2 !== undefined) body.area_m2 = data.areaM2;
  if (data.areaPrivada !== undefined) body.area_privada = data.areaPrivada;
  if (data.areaConstruida !== undefined) body.area_construida = data.areaConstruida;
  if (data.nombreConjunto !== undefined) body.nombre_conjunto = data.nombreConjunto;
  if (data.administracion !== undefined) body.administracion = data.administracion;
  if (data.anioConstruccion !== undefined) {
    body.anio_construccion = data.anioConstruccion;
  }
  if (data.disposicion !== undefined) body.disposicion = data.disposicion;
  if (data.orientacion !== undefined) body.orientacion = data.orientacion;
  if (data.areaBalcon !== undefined) body.area_balcon = data.areaBalcon;
  if (data.apartamentosPorPiso !== undefined) {
    body.apartamentos_por_piso = data.apartamentosPorPiso;
  }
  if (data.pisosEdificio !== undefined) body.pisos_edificio = data.pisosEdificio;
  if (data.condicion !== undefined) body.condicion = data.condicion;
  if (data.featureIds !== undefined) body.feature_ids = data.featureIds;
  if (data.telefonoContacto !== undefined) {
    body.telefono_contacto = data.telefonoContacto;
  }
  if (data.nombreContacto !== undefined) body.nombre_contacto = data.nombreContacto;
  if (data.numeroApartamento !== undefined) {
    body.numero_apartamento = data.numeroApartamento;
  }
  if (data.predial !== undefined) body.predial = data.predial;
  if (data.afectacionesInmueble !== undefined) {
    body.afectaciones_inmueble = data.afectacionesInmueble;
  }
  if (data.afectacionesDetalle !== undefined) {
    body.afectaciones_detalle = data.afectacionesDetalle;
  }
  if (data.observacionesInmueble !== undefined) {
    body.observaciones_inmueble = data.observacionesInmueble;
  }
  if (data.precioMinimoCliente !== undefined) {
    body.precio_minimo_cliente = data.precioMinimoCliente;
  }
  if (data.puntosFavorablesExternos !== undefined) {
    body.puntos_favorables_externos = data.puntosFavorablesExternos;
  }
  if (data.puntosFavorablesInternos !== undefined) {
    body.puntos_favorables_internos = data.puntosFavorablesInternos;
  }
  if (data.detalleParqueadero !== undefined) {
    body.detalle_parqueadero = data.detalleParqueadero;
  }
  if (data.frenteFondoM !== undefined) body.frente_fondo_m = data.frenteFondoM;
  if (data.videoUrl !== undefined) body.video_url = data.videoUrl;
  if (data.videoUrlRedes !== undefined) body.video_url_redes = data.videoUrlRedes;
  return body;
}

export const propertiesService: PropertiesService = {
  async list(token?: string, opts?: { cicloVida?: CicloVida }): Promise<Property[]> {
    const raw = await apiFetch<RawProperty[]>(LIST_PATH, {
      token,
      query: { ciclo_vida: opts?.cicloVida ?? "activa" },
    });
    return Array.isArray(raw) ? raw.map(mapProperty) : [];
  },
  async get(id: string, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(detailPath(id), { token });
    return mapProperty(raw);
  },
  async create(data, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(LIST_PATH, {
      method: "POST",
      token,
      body: toWriteBody(data),
    });
    return mapProperty(raw);
  },
  async update(id, data, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(detailPath(id), {
      method: "PATCH",
      token,
      body: toWriteBody(data),
    });
    return mapProperty(raw);
  },
  async delete(
    id: string,
    token?: string,
    opts?: { motivo: string; detalle?: string | null },
  ): Promise<{ pendiente: boolean }> {
    const res = await apiFetch<{ ok: boolean; pendiente?: boolean }>(detailPath(id), {
      method: "DELETE",
      token,
      query: {
        motivo_eliminacion: opts?.motivo,
        motivo_eliminacion_detalle: opts?.detalle || undefined,
      },
    });
    return { pendiente: Boolean(res.pendiente) };
  },
  async setCicloVida(id, cicloVida, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/ciclo-vida`, {
      method: "PATCH",
      token,
      body: { ciclo_vida: cicloVida },
    });
    return mapProperty(raw);
  },
  async restore(id: string, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/restore`, {
      method: "POST",
      token,
    });
    return mapProperty(raw);
  },
  async uploadPhotos(id, files, token?: string): Promise<Property> {
    const form = new FormData();
    for (const file of files) {
      form.append("files", file, file.name);
    }
    const raw = await apiUploadForm<RawProperty>(
      `${detailPath(id)}/photos`,
      form,
      token,
    );
    return mapProperty(raw);
  },
  async reorderPhotos(id, photoIds, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/photos/order`, {
      method: "PUT",
      token,
      body: { photo_ids: photoIds },
    });
    return mapProperty(raw);
  },
  async deletePhoto(id, photoId, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(
      `${detailPath(id)}/photos/${photoId}`,
      { method: "DELETE", token },
    );
    return mapProperty(raw);
  },
  async uploadDriveFile(id, file, token?: string): Promise<void> {
    const form = new FormData();
    form.append("file", file, file.name);
    await apiUploadForm<{ ok: boolean }>(
      `${detailPath(id)}/drive-files`,
      form,
      token,
    );
  },
  async listReelRoomLabels(token?: string): Promise<ReelRoomLabelsResponse> {
    const raw = await apiFetch<{
      options: { value: string; label: string }[];
      reel_slot_count: number;
    }>("/api/web/reel/room-labels", { token });
    return {
      options: raw.options ?? [],
      reelSlotCount: raw.reel_slot_count ?? 8,
    };
  },
  async patchPhotoRoomLabel(
    id,
    photoId,
    roomLabel,
    token?: string,
  ): Promise<Property> {
    const raw = await apiFetch<RawProperty>(
      `${detailPath(id)}/photos/${photoId}`,
      {
        method: "PATCH",
        token,
        body: { room_label: roomLabel },
      },
    );
    return mapProperty(raw);
  },
  async generateReel(id, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/reel`, {
      method: "POST",
      token,
    });
    return mapProperty(raw);
  },
  async deleteReel(id, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/reel`, {
      method: "DELETE",
      token,
    });
    return mapProperty(raw);
  },
  async publishReelToInstagram(id, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/reel/instagram`, {
      method: "POST",
      token,
    });
    return mapProperty(raw);
  },
  async deleteReelFromInstagram(id, token?: string): Promise<Property> {
    const raw = await apiFetch<RawProperty>(`${detailPath(id)}/reel/instagram`, {
      method: "DELETE",
      token,
    });
    return mapProperty(raw);
  },
  async startPhotoEdit(propertyId, photoId, op, mask, token, instruction) {
    const form = new FormData();
    form.append("op", op);
    if (mask) form.append("mask", mask, mask.name || "mask.png");
    if (instruction?.trim()) form.append("instruction", instruction.trim());
    const raw = await apiUploadForm<Record<string, unknown>>(
      `${detailPath(propertyId)}/photos/${photoId}/edits`,
      form,
      token,
    );
    return mapEditStart(raw);
  },
  async pollPhotoEdit(propertyId, photoId, stepId, token) {
    const raw = await apiFetch<Record<string, unknown>>(
      `${detailPath(propertyId)}/photos/${photoId}/edits/${stepId}`,
      { token },
    );
    return mapEditPoll(raw);
  },
  async undoLastPhotoEditStep(propertyId, photoId, versionId, token) {
    const raw = await apiFetch<Record<string, unknown> | undefined>(
      `${detailPath(propertyId)}/photos/${photoId}/versions/${versionId}/steps/last`,
      { method: "DELETE", token },
    );
    return mapEditUndo(raw ?? {});
  },
  async savePhotoEdit(propertyId, photoId, versionId, token) {
    const raw = await apiFetch<Record<string, unknown>>(
      `${detailPath(propertyId)}/photos/${photoId}/versions/${versionId}/save`,
      { method: "POST", token },
    );
    return mapEditSave(raw);
  },
  async discardPhotoEdit(propertyId, photoId, versionId, token) {
    await apiFetch(
      `${detailPath(propertyId)}/photos/${photoId}/versions/${versionId}`,
      { method: "DELETE", token },
    );
  },
  async downloadPhoto(propertyId, photoId, version, filename, token, fallbackUrl) {
    try {
      const blob = await apiDownloadBlob(
        `${detailPath(propertyId)}/photos/${photoId}/download`,
        token,
        { version },
      );
      const href = URL.createObjectURL(blob);
      triggerDownload(href, filename);
      URL.revokeObjectURL(href);
    } catch {
      if (!fallbackUrl) throw new Error("No se pudo descargar la foto");
      const res = await fetch(fallbackUrl, { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo descargar la foto");
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      triggerDownload(href, filename);
      URL.revokeObjectURL(href);
    }
  },
};

function strField(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function mapEditStatus(raw: unknown): "processing" | "done" | "error" {
  const s = String(raw ?? "").toLowerCase();
  if (s === "done" || s === "completed" || s === "ready" || s === "ok") return "done";
  if (s === "error" || s === "failed" || s === "fail") return "error";
  return "processing";
}

function mapEditFailureMessage(raw: Record<string, unknown>): string | null {
  const errorMessage = strField(raw.errorMessage ?? raw.error_message);
  if (errorMessage) return errorMessage;
  const fromCode = photoEditCopyFromErrorCode(
    strField(raw.errorCode ?? raw.error_code) ?? undefined,
  );
  if (fromCode) return fromCode;
  return strField(raw.message ?? raw.error ?? raw.detail);
}

function mapEditStart(raw: Record<string, unknown>): PhotoEditStart {
  return {
    versionId: String(raw.versionId ?? raw.version_id ?? ""),
    stepId: String(raw.stepId ?? raw.step_id ?? ""),
    status: mapEditStatus(raw.status),
    previewUrl: strField(
      raw.previewUrl ?? raw.preview_url ?? raw.resultUrl ?? raw.result_url,
    ),
    message: mapEditFailureMessage(raw),
  };
}

function mapEditPoll(raw: Record<string, unknown>): PhotoEditPoll {
  return {
    status: mapEditStatus(raw.status),
    previewUrl: strField(
      raw.previewUrl ?? raw.preview_url ?? raw.resultUrl ?? raw.result_url,
    ),
    message: mapEditFailureMessage(raw),
  };
}

function mapEditUndo(raw: Record<string, unknown>): PhotoEditUndo {
  return {
    previewUrl: strField(
      raw.previewUrl ?? raw.preview_url ?? raw.resultUrl ?? raw.result_url,
    ),
  };
}

function mapEditSave(raw: Record<string, unknown>): PhotoEditSave {
  const list =
    raw.canales_con_fotos_desactualizadas ??
    raw.canalesConFotosDesactualizadas ??
    [];
  return {
    canalesConFotosDesactualizadas: Array.isArray(list)
      ? list.map((id) => normalizeStalePhotoChannel(String(id)))
      : [],
  };
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
