import type { ChannelId, ChannelStatus } from "@/design-system/channels";

export type Intent = "Venta" | "Arriendo";
export type Condition = "Nuevo" | "Usado" | "Proyecto" | "En construcción";
/** Inventario: activa / inactiva / papelera. Distinto de completitud. */
export type CicloVida = "activa" | "inactiva" | "eliminada";

/** "Información extra" de WASI (2026-12-29): el backend traduce a los códigos de la API. */
export const DISPOSICIONES = [
  { value: "frente", label: "Frente" },
  { value: "contrafrente", label: "Contrafrente" },
  { value: "interno", label: "Interno" },
  { value: "lateral", label: "Lateral" },
] as const;
export type Disposicion = (typeof DISPOSICIONES)[number]["value"];

export const ORIENTACIONES = [
  { value: "norte", label: "Norte" },
  { value: "sur", label: "Sur" },
  { value: "este", label: "Este" },
  { value: "oeste", label: "Oeste" },
] as const;
export type Orientacion = (typeof ORIENTACIONES)[number]["value"];

export interface PropertyChannel {
  id: ChannelId;
  status: ChannelStatus;
}

export interface PropertyPhoto {
  id: string;
  url: string;
  /** URL of the immutable original upload (`archivo_original`). */
  originalUrl: string;
  orden: number;
  isCover: boolean;
  /** Etiqueta de ambiente (reel Opción B); null = default por posición al renderizar. */
  roomLabel: string | null;
  /** 1..8 si la foto entra en el reel por orden; null si queda fuera. */
  reelSlot: number | null;
  /** Badge ✦ IA — true after a saved IA retouch. */
  iaRetoqueGuardado: boolean;
}

export type PhotoEditOp =
  | "enhance_light"
  | "straighten"
  | "remove_objects"
  | "custom";

export interface PhotoEditStart {
  versionId: string;
  stepId: string;
  status: "processing" | "done" | "error";
  previewUrl: string | null;
  message: string | null;
}

export interface PhotoEditPoll {
  status: "processing" | "done" | "error";
  previewUrl: string | null;
  message: string | null;
}

export interface PhotoEditUndo {
  previewUrl: string | null;
}

export interface PhotoEditSave {
  canalesConFotosDesactualizadas: string[];
}

export interface ReelRoomLabelOption {
  value: string;
  label: string;
}

export interface ReelRoomLabelsResponse {
  options: ReelRoomLabelOption[];
  reelSlotCount: number;
}

/**
 * Property DTO for the web UI. Sourced from the shared `fichas` table via the
 * backend. Same data as the internal captación Kanban — different surface.
 * Rich fields power the desktop inventory + publish wizard; most are optional
 * so the HTTP bridge can map whatever the backend currently exposes.
 */
export interface Property {
  id: string;
  /** Human reference code, e.g. PI-1042. */
  code: string;
  titulo: string;
  tipo: string;
  intent: Intent;
  municipio: string;
  barrio: string | null;
  /** Sector/Localidad de WASI (ej. "Engativá" dentro de "Bogotá D.C.") —
   * solo aplica a ciudades que tienen localidades ahí; `null` en el resto. */
  localidad: string | null;
  /** id_zone del catálogo oficial de WASI cuando `barrio` se eligió de ahí
   * (en vez de texto libre) — ver WasiLocationCombobox en el wizard. */
  wasiIdZone: number | null;
  direccion: string | null;
  codigoPostal: string | null;
  /** Numeric price (COP). For arriendo, monthly. */
  precio: number | null;
  /** Whether the price is a monthly rent (affects formatting). */
  esArriendo: boolean;
  alcobas: number | null;
  banos: number | null;
  parqueaderos: number | null;
  estrato: number | null;
  piso: number | null;
  areaM2: number | null;
  areaPrivada: number | null;
  areaConstruida: number | null;
  nombreConjunto: string | null;
  administracion: number | null;
  anioConstruccion: number | null;
  /** "Información extra" de WASI. Opción en español (ver DISPOSICIONES / ORIENTACIONES). */
  disposicion: Disposicion | null;
  orientacion: Orientacion | null;
  /** Superficie de balcón en m². */
  areaBalcon: number | null;
  apartamentosPorPiso: number | null;
  /** Debe ser >= piso (regla de WASI). */
  pisosEdificio: number | null;
  condicion: Condition | null;
  /** WASI feature IDs (`fichas.features_ids`). */
  featureIds: number[];
  features: string[];
  descripcion: string | null;
  /** Teléfono de contacto del propietario (persistido en ficha). */
  telefonoContacto: string | null;
  nombreContacto: string | null;
  /** N° de apartamento — dato interno del inmueble, nunca se publica en ningún canal. */
  numeroApartamento: string | null;
  /** 0..100 completeness indicator (mirrors mobile). */
  completeness: number;
  /** Required fields still missing (mobile keys: title, photos, …). */
  missingFields: string[];
  /** Drive (Entrega Inmobiliaria) completeness — Sprint 046. */
  completenessDrive: { isComplete: boolean; missingFields: string[] };
  predial: string | null;
  afectacionesInmueble: string | null;
  afectacionesDetalle: string | null;
  observacionesInmueble: string | null;
  precioMinimoCliente: string | null;
  puntosFavorablesExternos: string | null;
  puntosFavorablesInternos: string | null;
  detalleParqueadero: string | null;
  frenteFondoM: string | null;
  portadaUrl: string | null;
  fotos: PropertyPhoto[];
  /** Link de YouTube/Vimeo del recorrido del inmueble, horizontal -- se
   * envía a WASI (campo "video" de su API) y se sincroniza a los portales
   * aliados. Campo aparte de videoUrlRedes (2026-12-08): antes compartían
   * el mismo link, forzando la misma orientación en WASI y en redes. */
  videoUrl: string | null;
  /** Link de YouTube/Vimeo del recorrido, vertical -- se usa como enlace del
   * producto en el catálogo de WhatsApp. No se envía a WASI. */
  videoUrlRedes: string | null;
  /** Reel vertical (Remotion Opción B) generado en el servidor a partir de las
   * fotos — asset local, no es un canal. `null` = nunca se generó; mientras
   * `"generando"` el cliente re-pide la propiedad cada pocos segundos. */
  reelEstado: "generando" | "listo" | "error" | null;
  reelUrl: string | null;
  /** Portada del reel (frame de cierre), pensada como poster del <video>.
   * `null` si el still falló (no bloquea el reel en sí) o es un reel
   * legado Fase A (FFmpeg) que nunca tuvo cover. */
  reelCoverUrl: string | null;
  reelMensaje: string | null;
  /** Estado de publicación del Reel ya generado como Reel de Instagram —
   * distinto de `reelEstado` (que es solo el render local). `null` = nunca
   * se publicó/ya se quitó. */
  reelInstagramEstado: "en_proceso" | "publicado" | "error" | null;
  reelInstagramMensaje: string | null;
  /** Owning agent id (ownership: an agent sees only their own). */
  ownerAgenteId: string | null;
  /** Display name of owning agent (admin inventory filter). */
  ownerAgenteNombre: string | null;
  channels: PropertyChannel[];
  /** ISO datetime when linked lead was captured by scraper; null for manual alta. */
  capturedAt?: string | null;
  /** Link to the original scraped listing (linked lead); null for manual alta. */
  sourceUrl?: string | null;
  /**
   * Published channels (and `reel` if applicable) whose remote listing still
   * has the pre-save photo. Empty when nothing was published or banners are clear.
   */
  canalesConFotosDesactualizadas: string[];
  /** Default activa. Ver docs/ciclo-vida-inventario.md en el API. */
  cicloVida?: CicloVida;
  eliminadaEn?: string | null;
  motivoEliminacion?: string | null;
  motivoEliminacionDetalle?: string | null;
  motivoEliminacionEtiqueta?: string | null;
}

export interface PropertiesService {
  list(token?: string, opts?: { cicloVida?: CicloVida }): Promise<Property[]>;
  get(id: string, token?: string): Promise<Property>;
  create(
    data: Partial<
      Pick<
        Property,
        | "titulo"
        | "descripcion"
        | "tipo"
        | "municipio"
        | "barrio"
        | "localidad"
        | "wasiIdZone"
        | "intent"
        | "direccion"
        | "codigoPostal"
        | "precio"
        | "alcobas"
        | "banos"
        | "parqueaderos"
        | "estrato"
        | "piso"
        | "areaM2"
        | "areaPrivada"
        | "areaConstruida"
        | "nombreConjunto"
        | "administracion"
        | "anioConstruccion"
        | "disposicion"
        | "orientacion"
        | "areaBalcon"
        | "apartamentosPorPiso"
        | "pisosEdificio"
        | "condicion"
        | "featureIds"
        | "telefonoContacto"
        | "nombreContacto"
        | "numeroApartamento"
        | "predial"
        | "afectacionesInmueble"
        | "afectacionesDetalle"
        | "observacionesInmueble"
        | "precioMinimoCliente"
        | "puntosFavorablesExternos"
        | "puntosFavorablesInternos"
        | "detalleParqueadero"
        | "frenteFondoM"
        | "videoUrl"
        | "videoUrlRedes"
      >
    >,
    token?: string,
  ): Promise<Property>;
  update(
    id: string,
    data: Partial<
      Pick<
        Property,
        | "titulo"
        | "descripcion"
        | "tipo"
        | "municipio"
        | "barrio"
        | "localidad"
        | "wasiIdZone"
        | "intent"
        | "direccion"
        | "codigoPostal"
        | "precio"
        | "alcobas"
        | "banos"
        | "parqueaderos"
        | "estrato"
        | "piso"
        | "areaM2"
        | "areaPrivada"
        | "areaConstruida"
        | "nombreConjunto"
        | "administracion"
        | "anioConstruccion"
        | "disposicion"
        | "orientacion"
        | "areaBalcon"
        | "apartamentosPorPiso"
        | "pisosEdificio"
        | "condicion"
        | "featureIds"
        | "telefonoContacto"
        | "nombreContacto"
        | "numeroApartamento"
        | "predial"
        | "afectacionesInmueble"
        | "afectacionesDetalle"
        | "observacionesInmueble"
        | "precioMinimoCliente"
        | "puntosFavorablesExternos"
        | "puntosFavorablesInternos"
        | "detalleParqueadero"
        | "frenteFondoM"
        | "videoUrl"
        | "videoUrlRedes"
      >
    >,
    token?: string,
  ): Promise<Property>;
  /** `pendiente: true` = encolado (ej. cerrar un anuncio de Marketplace vía
   * el worker de la PC) — la propiedad sigue existiendo hasta que se
   * confirme; `false` = ya se borró del todo en este mismo request. */
  delete(
    id: string,
    token?: string,
    opts?: { motivo: string; detalle?: string | null },
  ): Promise<{ pendiente: boolean }>;
  setCicloVida(
    id: string,
    cicloVida: "activa" | "inactiva",
    token?: string,
  ): Promise<Property>;
  restore(id: string, token?: string): Promise<Property>;
  uploadPhotos(id: string, files: File[], token?: string): Promise<Property>;
  reorderPhotos(
    id: string,
    photoIds: string[],
    token?: string,
  ): Promise<Property>;
  deletePhoto(id: string, photoId: string, token?: string): Promise<Property>;
  /** Sube un archivo suelto (contrato, cédula, certificado…) a la carpeta de
   * Google Drive ya publicada de la propiedad. */
  uploadDriveFile(id: string, file: File, token?: string): Promise<void>;
  /** Opciones del dropdown de etiqueta de ambiente (GET /api/web/reel/room-labels). */
  listReelRoomLabels(token?: string): Promise<ReelRoomLabelsResponse>;
  /** Etiqueta de ambiente de una foto (primeros slots del reel). */
  patchPhotoRoomLabel(
    propertyId: string,
    photoId: string,
    roomLabel: string | null,
    token?: string,
  ): Promise<Property>;
  /** Encola el render del reel (Remotion, backend) a partir de las fotos ya
   * subidas. Responde de inmediato con `reelEstado: "generando"`. */
  generateReel(id: string, token?: string): Promise<Property>;
  /** Borra el reel ya generado (archivo + estado), para poder regenerar. */
  deleteReel(id: string, token?: string): Promise<Property>;
  /** Publica el reel ya generado (reelEstado "listo") como Reel de
   * Instagram. Republicar = borra el anterior y crea uno nuevo. */
  publishReelToInstagram(id: string, token?: string): Promise<Property>;
  /** Quita el Reel publicado en Instagram (no borra el video local). */
  deleteReelFromInstagram(id: string, token?: string): Promise<Property>;
  startPhotoEdit(
    propertyId: string,
    photoId: string,
    op: PhotoEditOp,
    mask?: File | null,
    token?: string,
    instruction?: string,
  ): Promise<PhotoEditStart>;
  pollPhotoEdit(
    propertyId: string,
    photoId: string,
    stepId: string,
    token?: string,
  ): Promise<PhotoEditPoll>;
  undoLastPhotoEditStep(
    propertyId: string,
    photoId: string,
    versionId: string,
    token?: string,
  ): Promise<PhotoEditUndo>;
  savePhotoEdit(
    propertyId: string,
    photoId: string,
    versionId: string,
    token?: string,
  ): Promise<PhotoEditSave>;
  discardPhotoEdit(
    propertyId: string,
    photoId: string,
    versionId: string,
    token?: string,
  ): Promise<void>;
  downloadPhoto(
    propertyId: string,
    photoId: string,
    version: "original" | "active",
    filename: string,
    token?: string,
    fallbackUrl?: string,
  ): Promise<void>;
}
