import type {
  PhotoEditOp,
  PropertiesService,
  Property,
  PropertyChannel,
  PropertyPhoto,
  ReelRoomLabelsResponse,
} from "@/services/interfaces/properties";
import { ApiError } from "@/services/http/client";
import { etiquetaMotivoEliminacion } from "@/lib/motivoEliminacion";
import { REEL_SLOT_COUNT } from "@/lib/reel";
import type { ChannelId, ChannelStatus } from "@/design-system/channels";
import { CHANNEL_ORDER } from "@/design-system/channels";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MOCK_REEL_ROOM_LABELS: ReelRoomLabelsResponse = {
  reelSlotCount: REEL_SLOT_COUNT,
  options: [
    { value: "fachada", label: "Fachada" },
    { value: "cocina", label: "Cocina integral" },
    { value: "comedor", label: "Comedor" },
    { value: "habitacion", label: "Habitación principal" },
    { value: "vestier", label: "Vestier / Closet" },
    { value: "bano", label: "Baño" },
    { value: "balcon", label: "Balcón / Terraza" },
    { value: "vista", label: "Vista" },
    { value: "sala", label: "Sala" },
    { value: "sala", label: "Sala comedor" },
    { value: "zonas_comunes", label: "Zonas comunes" },
  ],
};

function withReelSlots(fotos: PropertyPhoto[]): PropertyPhoto[] {
  return fotos.map((f, i) => ({
    ...f,
    originalUrl: f.originalUrl || f.url,
    iaRetoqueGuardado: Boolean(f.iaRetoqueGuardado),
    roomLabel: f.roomLabel ?? null,
    reelSlot: i < REEL_SLOT_COUNT ? i + 1 : null,
  }));
}

/** Build the 5-channel status list from a compact map. */
function channels(map: Partial<Record<ChannelId, ChannelStatus>>): PropertyChannel[] {
  return CHANNEL_ORDER.map((id) => ({ id, status: map[id] ?? "none" }));
}

const DRIVE_FIELDS_DEFAULT = {
  localidad: null,
  wasiIdZone: null,
  numeroApartamento: null,
  completenessDrive: { isComplete: false, missingFields: [] as string[] },
  predial: null,
  afectacionesInmueble: null,
  afectacionesDetalle: null,
  observacionesInmueble: null,
  precioMinimoCliente: null,
  puntosFavorablesExternos: null,
  puntosFavorablesInternos: null,
  detalleParqueadero: null,
  frenteFondoM: null,
  nombreConjunto: null,
  videoUrl: null,
  videoUrlRedes: null,
  reelEstado: null,
  reelUrl: null,
  reelCoverUrl: null,
  reelMensaje: null,
  reelInstagramEstado: null,
  reelInstagramMensaje: null,
  canalesConFotosDesactualizadas: [] as string[],
} satisfies Pick<
  Property,
  | "localidad"
  | "wasiIdZone"
  | "numeroApartamento"
  | "completenessDrive"
  | "predial"
  | "afectacionesInmueble"
  | "afectacionesDetalle"
  | "observacionesInmueble"
  | "precioMinimoCliente"
  | "puntosFavorablesExternos"
  | "puntosFavorablesInternos"
  | "detalleParqueadero"
  | "frenteFondoM"
  | "nombreConjunto"
  | "videoUrl"
  | "videoUrlRedes"
  | "reelEstado"
  | "reelUrl"
  | "reelCoverUrl"
  | "reelMensaje"
  | "reelInstagramEstado"
  | "reelInstagramMensaje"
  | "canalesConFotosDesactualizadas"
>;

const MOCK_PROPERTIES: Property[] = [
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-1042",
    code: "PI-1042",
    titulo: "Apartamento de 3 alcobas en Envigado, cerca al parque principal",
    tipo: "Apartamento",
    intent: "Venta",
    municipio: "Envigado",
    barrio: "Zona 5 - Parque principal",
    direccion: "Cra 43A #35 Sur - 12",
    codigoPostal: "055422",
    precio: 380_000_000,
    esArriendo: false,
    alcobas: 3,
    banos: 2,
    parqueaderos: 1,
    estrato: 5,
    piso: 4,
    areaM2: 95,
    areaPrivada: 88,
    areaConstruida: 95,
    administracion: 320_000,
    anioConstruccion: 2018,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: ["Balcón", "Parqueadero visitantes", "Piscina"],
    descripcion:
      "Amplio apartamento con acabados de alta calidad, ubicado a pocas cuadras del Parque de Envigado. Cocina integral, balcón y conjunto cerrado con parqueadero.",
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 92,
    missingFields: ["photos"],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-admin",
    ownerAgenteNombre: "Andreina Torres",
    channels: channels({
      wasi: "published",
      facebook: "published",
      instagram: "published",
      web: "published",
    }),
  },
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-0987",
    code: "PI-0987",
    titulo: "Casa de 4 alcobas en Sabaneta",
    tipo: "Casa",
    intent: "Venta",
    municipio: "Sabaneta",
    barrio: "Aves María",
    direccion: "Calle 68 Sur #45-20",
    codigoPostal: "055450",
    precio: 650_000_000,
    esArriendo: false,
    alcobas: 4,
    banos: 3,
    parqueaderos: 2,
    estrato: 4,
    piso: null,
    areaM2: 180,
    areaPrivada: 165,
    areaConstruida: 180,
    administracion: null,
    anioConstruccion: 2015,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: ["Patio", "Zona BBQ"],
    descripcion: "Casa familiar amplia en conjunto cerrado con zonas comunes.",
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 64,
    missingFields: ["photos", "neighborhood"],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-admin",
    ownerAgenteNombre: "Andreina Torres",
    channels: channels({ wasi: "progress" }),
  },
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-1103",
    code: "PI-1103",
    titulo: "Apartamento amplio en Laureles",
    tipo: "Apartamento",
    intent: "Arriendo",
    municipio: "Laureles",
    barrio: "Segundo Parque",
    direccion: "Cra 76 #C1-30",
    codigoPostal: "050031",
    precio: 2_300_000,
    esArriendo: true,
    alcobas: 3,
    banos: 2,
    parqueaderos: 1,
    estrato: 5,
    piso: 6,
    areaM2: 110,
    areaPrivada: 104,
    areaConstruida: 110,
    administracion: 480_000,
    anioConstruccion: 2012,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: ["Ascensor", "Vigilancia 24h", "Balcón"],
    descripcion: "Apartamento luminoso a una cuadra del Segundo Parque de Laureles.",
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 100,
    missingFields: [],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-asesor",
    ownerAgenteNombre: "Laura Méndez",
    channels: channels({
      wasi: "published",
      facebook: "error",
      instagram: "published",
      web: "published",
    }),
  },
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-1187",
    code: "PI-1187",
    titulo: "Apartaestudio en Belén",
    tipo: "Apartaestudio",
    intent: "Venta",
    municipio: "Belén",
    barrio: "La Mota",
    direccion: null,
    codigoPostal: null,
    precio: 210_000_000,
    esArriendo: false,
    alcobas: 1,
    banos: 1,
    parqueaderos: 1,
    estrato: 4,
    piso: 3,
    areaM2: 42,
    areaPrivada: 40,
    areaConstruida: 42,
    administracion: 210_000,
    anioConstruccion: 2020,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: [],
    descripcion: null,
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 40,
    missingFields: ["description", "photos", "neighborhood"],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-asesor",
    ownerAgenteNombre: "Laura Méndez",
    channels: channels({}),
  },
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-1201",
    code: "PI-1201",
    titulo: "Casa campestre en Rionegro",
    tipo: "Casa",
    intent: "Venta",
    municipio: "Rionegro",
    barrio: "Llanogrande",
    direccion: "Vía Llanogrande km 4",
    codigoPostal: "054040",
    precio: 920_000_000,
    esArriendo: false,
    alcobas: 4,
    banos: 4,
    parqueaderos: 4,
    estrato: 6,
    piso: null,
    areaM2: 320,
    areaPrivada: 300,
    areaConstruida: 320,
    administracion: null,
    anioConstruccion: 2019,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: ["Piscina", "Zona BBQ", "Vigilancia 24h"],
    descripcion: "Casa campestre con amplios jardines y zonas sociales.",
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 85,
    missingFields: ["photos"],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-admin",
    ownerAgenteNombre: "Andreina Torres",
    channels: channels({
      wasi: "published",
      facebook: "published",
      instagram: "progress",
      whatsapp: "published",
      web: "published",
    }),
  },
  {
    ...DRIVE_FIELDS_DEFAULT,
    id: "PI-1233",
    code: "PI-1233",
    titulo: "Oficina 60 m² en El Poblado",
    tipo: "Oficina",
    intent: "Arriendo",
    municipio: "El Poblado",
    barrio: "Ciudad del Río",
    direccion: "Cra 48 #10-45",
    codigoPostal: "050021",
    precio: 3_100_000,
    esArriendo: true,
    alcobas: null,
    banos: 1,
    parqueaderos: 1,
    estrato: 6,
    piso: 8,
    areaM2: 60,
    areaPrivada: 60,
    areaConstruida: 60,
    administracion: 600_000,
    anioConstruccion: 2016,
    disposicion: null,
    orientacion: null,
    areaBalcon: null,
    apartamentosPorPiso: null,
    pisosEdificio: null,
    condicion: "Usado",
    featureIds: [],
    features: ["Ascensor", "Vigilancia 24h"],
    descripcion: "Oficina lista para estrenar en zona empresarial de El Poblado.",
    telefonoContacto: "3001112233",
    nombreContacto: "Contacto demo",
    completeness: 70,
    missingFields: ["photos", "neighborhood"],
    portadaUrl: null,
    fotos: [],
    ownerAgenteId: "mock-admin",
    ownerAgenteNombre: "Andreina Torres",
    channels: channels({ wasi: "published", web: "progress" }),
  },
];

export const propertiesService: PropertiesService = {
  async list(): Promise<Property[]> {
    await delay(300 + Math.random() * 400);
    return [...MOCK_PROPERTIES];
  },
  async get(id: string): Promise<Property> {
    await delay(200 + Math.random() * 300);
    const found = MOCK_PROPERTIES.find((p) => p.id === id);
    if (!found) throw new Error(`Propiedad ${id} no encontrada`);
    return found;
  },
  async create(data): Promise<Property> {
    await delay(250);
    const id = `PI-${Math.floor(Math.random() * 9000) + 1000}`;
    const created: Property = {
      ...DRIVE_FIELDS_DEFAULT,
      id,
      code: id,
      titulo: data.titulo ?? "(sin título)",
      tipo: data.tipo ?? "Apartamento",
      intent: data.intent ?? "Venta",
      municipio: data.municipio ?? "Medellín",
      barrio: data.barrio ?? null,
      localidad: data.localidad ?? null,
      wasiIdZone: data.wasiIdZone ?? null,
      direccion: data.direccion ?? null,
      codigoPostal: data.codigoPostal ?? null,
      precio: data.precio ?? null,
      esArriendo: data.intent === "Arriendo",
      alcobas: data.alcobas ?? null,
      banos: data.banos ?? null,
      parqueaderos: data.parqueaderos ?? null,
      estrato: data.estrato ?? null,
      piso: data.piso ?? null,
      areaM2: data.areaM2 ?? null,
      areaPrivada: data.areaPrivada ?? null,
      areaConstruida: data.areaConstruida ?? null,
      nombreConjunto: data.nombreConjunto ?? null,
      administracion: data.administracion ?? null,
      anioConstruccion: data.anioConstruccion ?? null,
      disposicion: data.disposicion ?? null,
      orientacion: data.orientacion ?? null,
      areaBalcon: data.areaBalcon ?? null,
      apartamentosPorPiso: data.apartamentosPorPiso ?? null,
      pisosEdificio: data.pisosEdificio ?? null,
      condicion: data.condicion ?? null,
      featureIds: [],
    features: [],
      descripcion: data.descripcion ?? null,
      telefonoContacto: data.telefonoContacto ?? null,
      nombreContacto: data.nombreContacto ?? null,
      completeness: 40,
    missingFields: ["description", "photos", "neighborhood"],
      portadaUrl: null,
      fotos: [],
      ownerAgenteId: "mock-admin",
    ownerAgenteNombre: "Andreina Torres",
      channels: channels({}),
    };
    MOCK_PROPERTIES.unshift(created);
    return created;
  },
  async update(id, data): Promise<Property> {
    await delay(200);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const merged = { ...MOCK_PROPERTIES[idx], ...data, id };
    MOCK_PROPERTIES[idx] = merged;
    return merged;
  },
  async delete(
    id: string,
    _token?: string,
    opts?: { motivo: string; detalle?: string | null },
  ): Promise<{ pendiente: boolean }> {
    await delay(200 + Math.random() * 200);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    if (!opts?.motivo) throw new Error("Elige un motivo de eliminación");
    MOCK_PROPERTIES[idx] = {
      ...MOCK_PROPERTIES[idx],
      cicloVida: "eliminada",
      motivoEliminacion: opts.motivo,
      motivoEliminacionDetalle: opts.detalle ?? null,
      motivoEliminacionEtiqueta: etiquetaMotivoEliminacion(
        opts.motivo,
        opts.detalle,
      ),
    };
    return { pendiente: false };
  },
  async setCicloVida(id, cicloVida): Promise<Property> {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    MOCK_PROPERTIES[idx] = { ...MOCK_PROPERTIES[idx], cicloVida };
    return MOCK_PROPERTIES[idx];
  },
  async restore(id: string): Promise<Property> {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    MOCK_PROPERTIES[idx] = {
      ...MOCK_PROPERTIES[idx],
      cicloVida: "activa",
      motivoEliminacion: null,
      motivoEliminacionDetalle: null,
      motivoEliminacionEtiqueta: null,
    };
    return MOCK_PROPERTIES[idx];
  },
  async uploadPhotos(id, files) {
    await delay(250);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const prop = MOCK_PROPERTIES[idx];
    const start = prop.fotos.length;
    const added = files.map((file, i) => {
      const url = URL.createObjectURL(file);
      return {
        id: `mock-photo-${Date.now()}-${i}`,
        url,
        originalUrl: url,
        orden: start + i,
        isCover: start + i === 0,
        roomLabel: null,
        reelSlot: null,
        iaRetoqueGuardado: false,
      };
    });
    const fotos = withReelSlots(
      [...prop.fotos, ...added].map((f, i) => ({
        ...f,
        orden: i,
        isCover: i === 0,
      })),
    );
    const next = {
      ...prop,
      fotos,
      portadaUrl: fotos[0]?.url ?? null,
      completeness: Math.min(100, prop.completeness + 5),
    };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async reorderPhotos(id, photoIds) {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const prop = MOCK_PROPERTIES[idx];
    const byId = new Map(prop.fotos.map((f) => [f.id, f]));
    const fotos = withReelSlots(
      photoIds
        .map((pid) => byId.get(pid))
        .filter(Boolean)
        .map((f, i) => ({ ...f!, orden: i, isCover: i === 0 })),
    );
    const next = { ...prop, fotos, portadaUrl: fotos[0]?.url ?? null };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async deletePhoto(id, photoId) {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const prop = MOCK_PROPERTIES[idx];
    const fotos = withReelSlots(
      prop.fotos
        .filter((f) => f.id !== photoId)
        .map((f, i) => ({ ...f, orden: i, isCover: i === 0 })),
    );
    const next = { ...prop, fotos, portadaUrl: fotos[0]?.url ?? null };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async uploadDriveFile(id, file) {
    await delay(300);
    const prop = MOCK_PROPERTIES.find((p) => p.id === id);
    if (!prop) throw new Error(`Propiedad ${id} no encontrada`);
    void file;
  },
  async listReelRoomLabels(): Promise<ReelRoomLabelsResponse> {
    await delay(80);
    return MOCK_REEL_ROOM_LABELS;
  },
  async patchPhotoRoomLabel(id, photoId, roomLabel) {
    await delay(120);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const prop = MOCK_PROPERTIES[idx];
    const fotos = withReelSlots(
      prop.fotos.map((f) =>
        f.id === photoId ? { ...f, roomLabel: roomLabel?.trim() || null } : f,
      ),
    );
    const next = { ...prop, fotos };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async generateReel(id): Promise<Property> {
    await delay(200);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    if (MOCK_PROPERTIES[idx].fotos.length < 4) {
      throw new Error("Se necesitan al menos 4 fotos para generar el reel");
    }
    const marcado = { ...MOCK_PROPERTIES[idx], reelEstado: "generando" as const, reelMensaje: null };
    MOCK_PROPERTIES[idx] = marcado;
    // Primera simulación real de una transición async en este mock (el
    // resto del archivo solo fakea latencia, nunca cambia de estado solo)
    // -- el render real tarda uno o dos minutos; acá unos segundos alcanzan
    // para que la UI local pueda probar el polling sin backend.
    setTimeout(() => {
      const i = MOCK_PROPERTIES.findIndex((p) => p.id === id);
      if (i < 0 || MOCK_PROPERTIES[i].reelEstado !== "generando") return;
      MOCK_PROPERTIES[i] = {
        ...MOCK_PROPERTIES[i],
        reelEstado: "listo",
        reelUrl:
          "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        reelCoverUrl: MOCK_PROPERTIES[i].portadaUrl,
        reelMensaje: null,
      };
    }, 4000);
    return marcado;
  },
  async deleteReel(id): Promise<Property> {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const next = {
      ...MOCK_PROPERTIES[idx],
      reelEstado: null,
      reelUrl: null,
      reelCoverUrl: null,
      reelMensaje: null,
    };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async publishReelToInstagram(id): Promise<Property> {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    if (MOCK_PROPERTIES[idx].reelEstado !== "listo") {
      throw new Error("El reel todavía no está listo — genera el video antes de publicarlo");
    }
    const marcado = {
      ...MOCK_PROPERTIES[idx],
      reelInstagramEstado: "en_proceso" as const,
      reelInstagramMensaje: null,
    };
    MOCK_PROPERTIES[idx] = marcado;
    setTimeout(() => {
      const i = MOCK_PROPERTIES.findIndex((p) => p.id === id);
      if (i < 0 || MOCK_PROPERTIES[i].reelInstagramEstado !== "en_proceso") return;
      MOCK_PROPERTIES[i] = {
        ...MOCK_PROPERTIES[i],
        reelInstagramEstado: "publicado",
        reelInstagramMensaje: null,
      };
    }, 2500);
    return marcado;
  },
  async deleteReelFromInstagram(id): Promise<Property> {
    await delay(150);
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error(`Propiedad ${id} no encontrada`);
    const next = {
      ...MOCK_PROPERTIES[idx],
      reelInstagramEstado: null,
      reelInstagramMensaje: null,
    };
    MOCK_PROPERTIES[idx] = next;
    return next;
  },
  async startPhotoEdit(propertyId, photoId, op, _mask, _token, instruction) {
    const key = `${propertyId}:${photoId}`;
    const draft = MOCK_EDIT_DRAFTS.get(key) ?? {
      versionId: `v-${Date.now()}`,
      steps: [] as PhotoEditOp[],
      previewUrl: null as string | null,
      readyAt: 0,
    };
    if (op === "custom") {
      const text = (instruction ?? "").trim();
      if (text.length < 8 || text.length > 280) {
        throw new ApiError(400, "El pedido debe tener entre 8 y 280 caracteres.");
      }
      if (/pon un sof|piscina|cielo azul|amoblar|amueblar/i.test(text)) {
        throw new ApiError(
          422,
          "Ese pedido cambiaría el inmueble. Prueba con luz, sombras o un detalle que ya esté en la foto.",
        );
      }
    }
    const stepId = `s-${Date.now()}`;
    draft.steps.push(op);
    draft.readyAt = Date.now() + 400;
    MOCK_EDIT_DRAFTS.set(key, draft);
    MOCK_EDIT_STEPS.set(stepId, { key, readyAt: draft.readyAt });
    return {
      versionId: draft.versionId,
      stepId,
      status: "processing" as const,
      previewUrl: null,
      message: null,
    };
  },
  async pollPhotoEdit(_propertyId, photoId, stepId) {
    void photoId;
    const step = MOCK_EDIT_STEPS.get(stepId);
    if (!step) {
      return { status: "error" as const, previewUrl: null, message: "Paso no encontrado" };
    }
    const draft = MOCK_EDIT_DRAFTS.get(step.key);
    if (Date.now() < step.readyAt) {
      return { status: "processing" as const, previewUrl: null, message: null };
    }
    if (draft && !draft.previewUrl) {
      const sep = step.key.indexOf(":");
      const pid = step.key.slice(0, sep);
      const fid = step.key.slice(sep + 1);
      const photo = MOCK_PROPERTIES.find((p) => p.id === pid)?.fotos.find(
        (f) => f.id === fid,
      );
      draft.previewUrl = photo?.url ?? null;
    }
    return {
      status: "done" as const,
      previewUrl: draft?.previewUrl ?? null,
      message: null,
    };
  },
  async undoLastPhotoEditStep(propertyId, photoId) {
    const key = `${propertyId}:${photoId}`;
    const draft = MOCK_EDIT_DRAFTS.get(key);
    if (draft?.steps.length) draft.steps.pop();
    return { previewUrl: draft?.previewUrl ?? null };
  },
  async savePhotoEdit(propertyId, photoId) {
    const idx = MOCK_PROPERTIES.findIndex((p) => p.id === propertyId);
    if (idx < 0) throw new Error(`Propiedad ${propertyId} no encontrada`);
    const fotos = MOCK_PROPERTIES[idx].fotos.map((f) =>
      f.id === photoId ? { ...f, iaRetoqueGuardado: true } : f,
    );
    const published = MOCK_PROPERTIES[idx].channels
      .filter((c) => c.status === "published")
      .map((c) => c.id);
    const stale: string[] = [...published];
    if (MOCK_PROPERTIES[idx].reelInstagramEstado === "publicado") stale.push("reel");
    MOCK_PROPERTIES[idx] = {
      ...MOCK_PROPERTIES[idx],
      fotos,
      canalesConFotosDesactualizadas: stale,
    };
    MOCK_EDIT_DRAFTS.delete(`${propertyId}:${photoId}`);
    return { canalesConFotosDesactualizadas: stale };
  },
  async discardPhotoEdit(propertyId, photoId) {
    MOCK_EDIT_DRAFTS.delete(`${propertyId}:${photoId}`);
  },
  async downloadPhoto(_propertyId, _photoId, _version, filename, _token, fallbackUrl) {
    if (!fallbackUrl) throw new Error("No se pudo descargar la foto");
    const a = document.createElement("a");
    a.href = fallbackUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  },
};

const MOCK_EDIT_DRAFTS = new Map<
  string,
  { versionId: string; steps: PhotoEditOp[]; previewUrl: string | null; readyAt: number }
>();
const MOCK_EDIT_STEPS = new Map<string, { key: string; readyAt: number }>();
