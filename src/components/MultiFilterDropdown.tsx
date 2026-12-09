"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";

/**
 * Filtro con selección múltiple (p. ej. varios municipios). Mismo chip que
 * FilterDropdown; el panel queda abierto mientras se marcan opciones.
 */
export function MultiFilterDropdown({
  label,
  active,
  open,
  onToggle,
  onClose,
  options,
  selected,
  onChange,
}: {
  label: string;
  active: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  options: { value: string; label: string; count?: number }[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open, onClose]);

  const toggle = (value: string) =>
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value],
    );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors ${
          active || open
            ? "border-[var(--pa-navy)] bg-[var(--pa-navy)] text-white"
            : "border-[var(--pa-border)] bg-[var(--pa-surface)] text-[#45525E] hover:border-[var(--pa-navy)]"
        }`}
      >
        {label} ▾
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 min-w-[230px] rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] shadow-lg">
          <div className="max-h-64 overflow-y-auto py-1" role="group" aria-label={label}>
            {options.length === 0 ? (
              <p className="px-4 py-2 text-[13px] text-[var(--pa-muted)]">
                Sin opciones
              </p>
            ) : null}
            {options.map((opt) => {
              const on = selected.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(opt.value)}
                  className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] hover:bg-[var(--pa-bg)]"
                >
                  <span
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border ${
                      on
                        ? "border-[var(--pa-navy)] bg-[var(--pa-navy)] text-white"
                        : "border-[#C5CDD5] bg-white"
                    }`}
                    aria-hidden
                  >
                    {on ? <Check size={12} strokeWidth={3.2} /> : null}
                  </span>
                  <span
                    className={`flex-1 ${on ? "font-bold text-[var(--pa-navy)]" : "text-[var(--pa-ink)]"}`}
                  >
                    {opt.label}
                  </span>
                  {opt.count != null ? (
                    <span className="text-[12px] font-semibold text-[var(--pa-faint)]">
                      {opt.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-[var(--pa-border)] px-4 py-2">
            <button
              type="button"
              disabled={!selected.length}
              onClick={() => onChange([])}
              className="text-[12.5px] font-bold text-[var(--pa-navy)] disabled:text-[var(--pa-faint)]"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[var(--pa-navy)] px-3 py-1.5 text-[12.5px] font-bold text-white"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
