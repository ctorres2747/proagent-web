/** Completeness helpers — aligned with API `backend/completeness.py` (Sprint 032). */

/** Sprint 062 — pendientes Inicio + deep link `?filtro=incompletas` (≠ filtro Inventario Incompleto &lt;70%). */
export const INICIO_PENDIENTES_COMPLETENESS_MAX = 50;

export const FIELD_LABELS: Record<string, string> = {
  title: "título",
  description: "descripción",
  type: "tipo",
  intent: "intención",
  price: "precio",
  city: "ciudad",
  neighborhood: "barrio / zona / conjunto",
  contactPhone: "teléfono",
  photos: "fotos",
  buildingYear: "año de construcción",
  areaM2: "área",
  privateAreaM2: "área privada",
  builtAreaM2: "área construida",
  postalCode: "código postal",
  bedrooms: "alcobas",
  bathrooms: "baños",
  // Drive (Entrega) — Sprint 046
  stratum: "estrato",
  adminFee: "administración",
  address: "dirección",
  contactName: "nombre del contacto",
  parking: "parqueaderos",
  externalHighlights: "puntos favorables externos",
  propertyObservations: "observaciones del inmueble",
  minNetPrice: "precio mínimo para cliente",
  predial: "predial",
  propertyLiens: "afectaciones del inmueble",
  floor: "piso",
  parkingDetail: "detalle de parqueadero",
};

export function formatDriveMissingFields(missingFields: string[]): string {
  return missingFields.map((f) => FIELD_LABELS[f] ?? f).join(", ");
}

export function formatMissingFields(missingFields: string[]): string {
  return missingFields.map((f) => FIELD_LABELS[f] ?? f).join(", ");
}

export const COMPLETENESS_CHECKLIST: {
  key: string;
  label: string;
}[] = [
  { key: "title", label: "Título" },
  { key: "description", label: "Descripción" },
  { key: "type", label: "Tipo" },
  { key: "intent", label: "Intención" },
  { key: "price", label: "Precio" },
  { key: "city", label: "Ciudad" },
  { key: "neighborhood", label: "Barrio / zona / conjunto" },
  { key: "contactPhone", label: "Teléfono" },
  { key: "photos", label: "Fotos" },
  { key: "buildingYear", label: "Año de construcción" },
  { key: "areaM2", label: "Área (m²)" },
  { key: "privateAreaM2", label: "Área privada" },
  { key: "builtAreaM2", label: "Área construida" },
  { key: "address", label: "Dirección" },
  { key: "postalCode", label: "Código postal" },
  { key: "stratum", label: "Estrato" },
  { key: "bedrooms", label: "Alcobas" },
  { key: "bathrooms", label: "Baños" },
];

const RESIDENTIAL_TYPES = new Set([
  "apartamento",
  "casa",
  "apartaestudio",
  "apto",
  "estudio",
]);

export function isResidentialTipo(tipo: string | null | undefined): boolean {
  const key = (tipo ?? "").trim().toLowerCase();
  if (!key) return false;
  return RESIDENTIAL_TYPES.has(key) || key.startsWith("apart");
}

export function checklistForTipo(tipo: string | null | undefined) {
  return COMPLETENESS_CHECKLIST.filter((item) => {
    if (item.key === "bedrooms" || item.key === "bathrooms") {
      return isResidentialTipo(tipo);
    }
    return true;
  });
}

export function isFieldComplete(
  key: string,
  missingFields: string[],
): boolean {
  return !missingFields.includes(key);
}

export const WASI_PUBLISH_HINT = "Falta datos para publicar en WASI";
export const WASI_IMPORTED_PUBLISH_HINT =
  "Esta ficha está importada de WASI. Quita el canal WASI (no oculta el aviso del portal) si quieres publicar una copia nueva.";
export const DRIVE_PUBLISH_HINT = "Faltan datos obligatorios para Google Drive";

export function isWasiPublishReady(missingFields: string[]): boolean {
  return missingFields.length === 0;
}

export function isDrivePublishReady(missingDriveFields: string[]): boolean {
  return missingDriveFields.length === 0;
}

function parseDraftNumber(value: string | null | undefined): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const n = Number(raw.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseDraftMoney(value: string | null | undefined): number | null {
  const raw = String(value ?? "")
    .trim()
    .replace(/\./g, "")
    .replace(/,/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Live Drive rule for administración — mirrors backend admin_fee_missing_for_drive.
 * Falta solo si nunca se llenó (null). 0 es una respuesta válida en
 * cualquier tipo de inmueble -- no todo apartamento paga administración
 * (depende del edificio/barrio), no solo Casa.
 */
export function adminFeeMissingFromDraft(
  administracion: string,
  _tipo: string | null | undefined,
): boolean {
  return parseDraftMoney(administracion) == null;
}

/** Live missing fields while editing (aligned with backend/completeness.py). */
export function missingFieldsFromDraft(input: {
  titulo: string;
  descripcion: string;
  tipo: string;
  intent?: string;
  precio: string;
  municipio: string;
  barrio: string;
  telefonoContacto: string;
  alcobas: string;
  banos: string;
  areaM2: string;
  areaPrivada: string;
  areaConstruida: string;
  direccion: string;
  codigoPostal: string;
  anioConstruccion: string;
  estrato: string;
  photoCount: number;
}): string[] {
  const missing: string[] = [];
  const precio = parseDraftNumber(
    input.precio.replace(/\./g, "").replace(/,/g, ""),
  );
  const tipo = input.tipo;

  if (!input.titulo.trim()) missing.push("title");
  if (!input.descripcion.trim()) missing.push("description");
  if (!tipo.trim()) missing.push("type");
  if (!input.intent?.trim()) missing.push("intent");
  if (precio == null || precio <= 0) missing.push("price");
  if (!input.municipio.trim()) missing.push("city");
  if (!input.barrio.trim()) missing.push("neighborhood");
  if (!input.telefonoContacto.trim()) missing.push("contactPhone");
  if (input.photoCount <= 0) missing.push("photos");
  const year = parseDraftNumber(input.anioConstruccion);
  if (year == null || year <= 0) missing.push("buildingYear");
  const area = parseDraftNumber(input.areaM2);
  if (area == null || area <= 0) missing.push("areaM2");
  const areaPrivada = parseDraftNumber(input.areaPrivada);
  if (areaPrivada == null || areaPrivada <= 0) missing.push("privateAreaM2");
  const areaConstruida = parseDraftNumber(input.areaConstruida);
  if (areaConstruida == null || areaConstruida <= 0) {
    missing.push("builtAreaM2");
  }
  if (!input.direccion.trim()) missing.push("address");
  if (!input.codigoPostal.trim()) missing.push("postalCode");
  const estrato = parseDraftNumber(input.estrato);
  if (estrato == null || estrato < 1 || estrato > 6) missing.push("stratum");
  if (isResidentialTipo(tipo)) {
    if (parseDraftNumber(input.alcobas) == null) missing.push("bedrooms");
    if (parseDraftNumber(input.banos) == null) missing.push("bathrooms");
  }
  return missing;
}
