"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { wasiImportService } from "@/services";
import type { WasiInventoryItem } from "@/services/interfaces/wasiImport";

export function WasiImportModal({
  token,
  viewAsAgenteId,
  onClose,
}: {
  token?: string;
  viewAsAgenteId?: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [fotos, setFotos] = useState(false);

  const previewQuery = useQuery({
    queryKey: ["wasi-inventory", viewAsAgenteId ?? "self"],
    queryFn: () => wasiImportService.preview(token, viewAsAgenteId ?? undefined),
  });

  const items = previewQuery.data?.items ?? [];
  const maxLote = previewQuery.data?.maxLote ?? 20;
  const pendientes = useMemo(
    () => items.filter((i) => !i.yaImportada),
    [items],
  );

  const importMutation = useMutation({
    mutationFn: () =>
      wasiImportService.importBatch(
        [...selected],
        { fotos, viewAsAgenteId: viewAsAgenteId ?? undefined },
        token,
      ),
    onSuccess: async () => {
      setSelected(new Set());
      await queryClient.invalidateQueries({ queryKey: ["wasi-inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["properties"] });
    },
  });

  function toggle(item: WasiInventoryItem) {
    if (item.yaImportada) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(item.idProperty)) next.delete(item.idProperty);
      else if (next.size < maxLote) next.add(item.idProperty);
      return next;
    });
  }

  function selectPendientes() {
    setSelected(new Set(pendientes.slice(0, maxLote).map((i) => i.idProperty)));
  }

  const error =
    (previewQuery.error instanceof Error && previewQuery.error.message) ||
    (importMutation.error instanceof Error && importMutation.error.message) ||
    null;

  return (
    <>
      <button
        type="button"
        aria-label="Cerrar"
        className="fixed inset-0 z-[55] bg-[rgba(16,33,49,.28)]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-labelledby="wasi-import-title"
        className="fixed left-1/2 top-1/2 z-[56] flex max-h-[min(88vh,calc(100dvh-24px))] w-full max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-[var(--pa-border)] bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--pa-border)] px-5 py-4">
          <div>
            <h3
              id="wasi-import-title"
              className="text-[15px] font-extrabold text-[var(--pa-ink)]"
            >
              Importar de WASI
            </h3>
            <p className="mt-0.5 text-[12px] text-[var(--pa-muted)]">
              Crea fichas locales. No republica ni oculta avisos en WASI.
              Máximo {maxLote} por lote. Traer fotos puede tardar varios
              minutos; déjalo apagado si el lote es grande.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--pa-bg)]"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {previewQuery.isLoading ? (
            <p className="py-8 text-center text-[13px] text-[var(--pa-muted)]">
              Cargando inventario WASI…
            </p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--pa-muted)]">
              No hay propiedades activas en WASI para este asesor.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--pa-border)]">
              {items.map((item) => {
                const checked = selected.has(item.idProperty);
                return (
                  <li key={item.idProperty}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 py-2.5 ${
                        item.yaImportada ? "cursor-default opacity-60" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        disabled={item.yaImportada}
                        checked={checked}
                        onChange={() => toggle(item)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-[var(--pa-ink)]">
                          {item.titulo}
                        </span>
                        <span className="text-[12px] text-[var(--pa-muted)]">
                          {item.municipio ?? "Sin municipio"}
                          {item.precio != null
                            ? ` · ${formatPrice(item.precio)}`
                            : ""}
                          {item.yaImportada ? " · Ya en inventario" : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {error ? (
          <p className="px-5 pb-2 text-[12px] font-semibold text-[var(--pa-danger)]">
            {error}
          </p>
        ) : null}

        {importMutation.isSuccess ? (
          <div className="px-5 pb-2">
            <p className="text-[12px] font-semibold text-[var(--pa-accent)]">
              {importMutation.data.created} fichas nuevas
              {importMutation.data.already
                ? ` · ${importMutation.data.already} ya estaban`
                : ""}
              {importMutation.data.failed
                ? ` · ${importMutation.data.failed} con error`
                : ""}
              .
            </p>
            {importMutation.data.results.some((r) => r.skippedReason) ? (
              <ul className="mt-1.5 space-y-1 text-[12px] font-semibold text-[var(--pa-danger)]">
                {importMutation.data.results
                  .filter((r) => r.skippedReason)
                  .map((r) => (
                    <li key={r.idProperty}>
                      WASI #{r.idProperty}: {r.skippedReason}
                    </li>
                  ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--pa-border)] px-5 py-3">
          <button
            type="button"
            onClick={selectPendientes}
            disabled={pendientes.length === 0}
            className="text-[12px] font-semibold text-[var(--pa-navy)] underline disabled:opacity-40"
          >
            Elegir pendientes ({Math.min(pendientes.length, maxLote)})
          </button>
          <label className="ml-auto flex items-center gap-1.5 text-[12px] font-semibold text-[var(--pa-text-secondary)]">
            <input
              type="checkbox"
              checked={fotos}
              onChange={(e) => setFotos(e.target.checked)}
            />
            Traer fotos
          </label>
          <button
            type="button"
            disabled={selected.size === 0 || importMutation.isPending}
            onClick={() => importMutation.mutate()}
            className="rounded-[10px] bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-50"
          >
            {importMutation.isPending
              ? "Importando…"
              : `Importar ${selected.size || ""}`.trim()}
          </button>
        </div>
      </div>
    </>
  );
}
