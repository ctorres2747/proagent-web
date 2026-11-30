export interface WasiInventoryItem {
  idProperty: number;
  titulo: string;
  municipio: string | null;
  precio: number | null;
  yaImportada: boolean;
  fichaId: string | null;
}

export interface WasiInventoryPreview {
  items: WasiInventoryItem[];
  maxLote: number;
}

export interface WasiImportItemResult {
  idProperty: number;
  fichaId: string | null;
  created: boolean;
  fotosDescargadas: number;
  skippedReason: string | null;
}

export interface WasiImportResult {
  results: WasiImportItemResult[];
  created: number;
  already: number;
  failed: number;
  skipped: number;
}

export interface WasiImportService {
  preview(token?: string, viewAsAgenteId?: string): Promise<WasiInventoryPreview>;
  importBatch(
    idProperties: number[],
    opts?: { fotos?: boolean; viewAsAgenteId?: string },
    token?: string,
  ): Promise<WasiImportResult>;
}
