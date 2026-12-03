"use client";

import { Eye } from "lucide-react";
import { LeadCoverImage } from "@/components/LeadCoverImage";
import { PortalLogo } from "@/components/PortalLogo";
import {
  LeadFollowUpIndicator,
  shouldShowFollowUp,
} from "@/features/captacion/LeadFollowUpIndicator";
import { muestraMarcaEnRevision } from "@/lib/enRevision";
import { formatLeadPrice } from "@/lib/format";
import { capturedAtLabel } from "@/lib/formatCapturedAt";
import type { Lead, LeadActivityCreate } from "@/services/interfaces/leads";

/** Lead card compacta — cabe en 4 columnas dentro del max-w compartido del shell. */
export function LeadCard({
  lead,
  active,
  now,
  onClick,
  onOpenActivities,
  onSchedule,
  schedulePending,
}: {
  lead: Lead;
  active: boolean;
  now: Date;
  onClick: () => void;
  onOpenActivities: (activityId?: number) => void;
  onSchedule: (data: LeadActivityCreate) => Promise<void> | void;
  schedulePending?: boolean;
}) {
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className={`flex w-full min-w-0 cursor-pointer flex-col rounded-xl border bg-[var(--pa-surface)] p-2.5 text-left transition-shadow hover:shadow-sm ${
        active
          ? "border-[var(--pa-navy)] ring-1 ring-[var(--pa-navy)]"
          : "border-[var(--pa-border)]"
      }`}
    >
      <div className="relative">
        <LeadCoverImage url={lead.imagenUrl} variant="compact" />
        {muestraMarcaEnRevision(lead.estado) && lead.enRevision ? (
          <span
            title="En revisión"
            className="absolute right-1 top-1 inline-flex rounded-md bg-[var(--pa-surface)]/95 p-1 text-[var(--pa-warning-ink)] shadow-sm"
          >
            <Eye size={14} strokeWidth={2.2} aria-hidden />
            <span className="sr-only">En revisión</span>
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex min-w-0 items-start gap-1.5">
        <div className="min-w-0 flex-1 line-clamp-2 text-[12px] font-bold leading-snug text-[var(--pa-ink)]">
          {lead.tipoInmueble ?? "Inmueble"}
          {lead.municipio ? ` · ${lead.municipio}` : ""}
        </div>
        <PortalLogo
          portal={lead.portal}
          size={16}
          className="mt-px shrink-0"
        />
      </div>
      <div className="mt-1 text-[13px] font-extrabold text-[var(--pa-navy)]">
        {formatLeadPrice(lead)}
      </div>
      {capturedAtLabel(lead.fechaCaptura) ? (
        <div className="mt-1 text-[10px] text-[var(--pa-muted)]">
          {capturedAtLabel(lead.fechaCaptura)}
        </div>
      ) : null}
      {lead.estado === "Vendida" ? (
        <span
          title="Ya no está disponible: la vendieron por otro lado."
          className="mt-1 inline-flex w-fit rounded-md bg-[var(--pa-bg)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--pa-muted)]"
        >
          Vendida
        </span>
      ) : null}
      {shouldShowFollowUp(lead.estado) ? (
        <LeadFollowUpIndicator
          proxima={lead.proximaActividad}
          now={now}
          onOpenActivities={onOpenActivities}
          onSchedule={onSchedule}
          pending={schedulePending}
        />
      ) : null}
    </article>
  );
}
