"use client";

import { useEffect, useState } from "react";
import {
  deletePropertyConfirmMessage,
  deletePropertyConfirmTitle,
} from "@/lib/deleteProperty";
import {
  MOTIVOS_ELIMINACION,
  type MotivoEliminacionId,
} from "@/lib/motivoEliminacion";

export interface DeleteMotivoPayload {
  motivo: MotivoEliminacionId;
  detalle?: string;
}

interface DeletePropertyDialogProps {
  open: boolean;
  titulo: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (payload: DeleteMotivoPayload) => void;
}

export function DeletePropertyDialog({
  open,
  titulo,
  busy = false,
  onCancel,
  onConfirm,
}: DeletePropertyDialogProps) {
  const [motivo, setMotivo] = useState<MotivoEliminacionId | "">("");
  const [detalle, setDetalle] = useState("");

  useEffect(() => {
    if (!open) {
      setMotivo("");
      setDetalle("");
    }
  }, [open]);

  if (!open) return null;

  const otroOk = motivo !== "otro" || detalle.trim().length > 0;
  const canSubmit = Boolean(motivo) && otroOk && !busy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={busy ? undefined : onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-property-title"
        className="w-full max-w-md rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id="delete-property-title"
          className="text-[15px] font-extrabold text-[var(--pa-ink)]"
        >
          {deletePropertyConfirmTitle()}
        </h2>
        <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-[var(--pa-muted)]">
          {deletePropertyConfirmMessage(titulo)}
        </p>
        <fieldset className="mt-4">
          <legend className="mb-2 text-[12px] font-bold text-[var(--pa-ink)]">
            Motivo de eliminación
          </legend>
          <div className="flex flex-col gap-1.5">
            {MOTIVOS_ELIMINACION.map((opt) => (
              <label
                key={opt.id}
                className="flex cursor-pointer items-start gap-2 rounded-[10px] px-2 py-1.5 text-[13px] text-[var(--pa-ink)] hover:bg-[var(--pa-bg)]"
              >
                <input
                  type="radio"
                  name="motivo-eliminacion"
                  value={opt.id}
                  checked={motivo === opt.id}
                  disabled={busy}
                  onChange={() => setMotivo(opt.id)}
                  className="mt-0.5 accent-[var(--pa-navy)]"
                />
                {opt.label}
              </label>
            ))}
          </div>
          {motivo === "otro" ? (
            <textarea
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              disabled={busy}
              maxLength={280}
              rows={2}
              placeholder="Describe el motivo"
              className="mt-2 w-full rounded-[10px] border border-[var(--pa-border)] bg-white px-2.5 py-2 text-[13px] text-[var(--pa-ink)]"
            />
          ) : null}
        </fieldset>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-[10px] border border-[var(--pa-border)] px-4 py-2 text-xs font-bold text-[var(--pa-ink)] disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => {
              if (!motivo) return;
              onConfirm({
                motivo,
                detalle: motivo === "otro" ? detalle.trim() : undefined,
              });
            }}
            className="rounded-[10px] bg-[var(--pa-danger)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? "Moviendo…" : "Mover a papelera"}
          </button>
        </div>
      </div>
    </div>
  );
}
