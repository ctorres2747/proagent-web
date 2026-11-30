import type {
  WasiImportResult,
  WasiImportService,
  WasiInventoryItem,
  WasiInventoryPreview,
} from "@/services/interfaces/wasiImport";

const MOCK_ITEMS: WasiInventoryItem[] = [
  {
    idProperty: 101,
    titulo: "Apartamento en Envigado",
    municipio: "Envigado",
    precio: 380_000_000,
    yaImportada: false,
    fichaId: null,
  },
  {
    idProperty: 102,
    titulo: "Casa en Sabaneta",
    municipio: "Sabaneta",
    precio: 520_000_000,
    yaImportada: true,
    fichaId: "7",
  },
];

export const wasiImportService: WasiImportService = {
  async preview(): Promise<WasiInventoryPreview> {
    return { items: MOCK_ITEMS.map((i) => ({ ...i })), maxLote: 20 };
  },
  async importBatch(idProperties): Promise<WasiImportResult> {
    const results = idProperties.map((id) => {
      const existing = MOCK_ITEMS.find((i) => i.idProperty === id);
      if (existing?.yaImportada) {
        return {
          idProperty: id,
          fichaId: existing.fichaId,
          created: false,
          fotosDescargadas: 0,
          skippedReason: null,
        };
      }
      return {
        idProperty: id,
        fichaId: String(9000 + id),
        created: true,
        fotosDescargadas: 3,
        skippedReason: null,
      };
    });
    const created = results.filter((r) => r.created).length;
    const already = results.filter((r) => !r.created && !r.skippedReason).length;
    const failed = results.filter((r) => Boolean(r.skippedReason)).length;
    return {
      results,
      created,
      already,
      failed,
      skipped: already + failed,
    };
  },
};
