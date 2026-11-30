import type {
  WasiImportResult,
  WasiImportService,
  WasiInventoryPreview,
} from "@/services/interfaces/wasiImport";
import { apiFetch } from "./client";

interface RawItem {
  id_property: number;
  titulo: string;
  municipio?: string | null;
  precio?: number | null;
  ya_importada?: boolean;
  ficha_id?: number | null;
}

interface RawPreview {
  items: RawItem[];
  max_lote?: number;
}

interface RawImport {
  results: {
    id_property: number;
    ficha_id: number;
    created: boolean;
    fotos_descargadas?: number;
    skipped_reason?: string | null;
  }[];
  created: number;
  already?: number;
  failed?: number;
  skipped: number;
}

function mapItem(raw: RawItem) {
  return {
    idProperty: raw.id_property,
    titulo: raw.titulo,
    municipio: raw.municipio ?? null,
    precio: raw.precio ?? null,
    yaImportada: Boolean(raw.ya_importada),
    fichaId: raw.ficha_id != null && raw.ficha_id > 0 ? String(raw.ficha_id) : null,
  };
}

function viewAsQuery(viewAsAgenteId?: string) {
  return viewAsAgenteId ? { view_as_agente_id: viewAsAgenteId } : undefined;
}

export const wasiImportService: WasiImportService = {
  async preview(token?: string, viewAsAgenteId?: string): Promise<WasiInventoryPreview> {
    const raw = await apiFetch<RawPreview>("/api/web/wasi/inventory", {
      token,
      query: viewAsQuery(viewAsAgenteId),
    });
    return {
      items: (raw.items ?? []).map(mapItem),
      maxLote: raw.max_lote ?? 20,
    };
  },
  async importBatch(idProperties, opts, token?: string): Promise<WasiImportResult> {
    const raw = await apiFetch<RawImport>("/api/web/wasi/import", {
      method: "POST",
      token,
      query: viewAsQuery(opts?.viewAsAgenteId),
      body: { id_properties: idProperties, fotos: opts?.fotos ?? false },
    });
    return {
      created: raw.created,
      already: raw.already ?? 0,
      failed: raw.failed ?? 0,
      skipped: raw.skipped,
      results: (raw.results ?? []).map((r) => ({
        idProperty: r.id_property,
        fichaId: r.ficha_id > 0 ? String(r.ficha_id) : null,
        created: r.created,
        fotosDescargadas: r.fotos_descargadas ?? 0,
        skippedReason: r.skipped_reason ?? null,
      })),
    };
  },
};
