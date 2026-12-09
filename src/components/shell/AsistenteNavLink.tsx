"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";

/**
 * "Asistente" de primero en el menú, con estilo de IA (revisión del shell
 * 2026-12-09): abre su propia pantalla (`/asistente`), como la pestaña
 * Asistente de la app móvil. Reemplaza al botón verde flotante.
 */
export function AsistenteNavLink({
  active,
  collapsed,
  onNavigate,
}: {
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href="/asistente"
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? "Asistente" : undefined}
      title={collapsed ? "Asistente" : undefined}
      className={`flex items-center rounded-[10px] text-[13px] font-extrabold text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pa-focus-ring)] ${
        collapsed ? "min-h-11 justify-center" : "gap-3 px-3 py-2.5"
      } ${
        active
          ? "bg-[rgba(47,201,138,.3)] shadow-[inset_0_0_0_1px_rgba(47,201,138,.8)]"
          : "bg-[rgba(47,201,138,.16)] shadow-[inset_0_0_0_1px_rgba(47,201,138,.45)] hover:bg-[rgba(47,201,138,.24)]"
      }`}
    >
      <Sparkles size={19} strokeWidth={1.9} className="shrink-0 text-[var(--pa-emerald-bright)]" aria-hidden />
      {!collapsed ? (
        <>
          <span className="flex-1">Asistente</span>
          <span className="text-[10px] font-extrabold tracking-[.04em] text-[var(--pa-emerald-bright)]">IA</span>
        </>
      ) : null}
    </Link>
  );
}
