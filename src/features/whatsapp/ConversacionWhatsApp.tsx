"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import {
  whatsappConversacionService,
  type ConversacionFicha,
  type MensajeConversacion,
} from "@/services/http/whatsappConversacion";

/** La conversación de WhatsApp junto al prospecto o al cliente. El asesor ya
 * la ve en su celular (coexistencia); acá la ve además desde el computador, y
 * el admin la ve para revisar cómo le va al bot. Si no hay conversación, no
 * muestra nada. */

const QUIEN: Record<MensajeConversacion["direccion"], { etiqueta: string; className: string }> = {
  entrante: { etiqueta: "Comprador", className: "mr-auto bg-[var(--pa-bg)]" },
  bot: { etiqueta: "Asistente", className: "ml-auto bg-[var(--pa-warning-bg)]" },
  asesor_echo: { etiqueta: "Asesor", className: "ml-auto bg-[var(--pa-navy-050)]" },
  saliente: { etiqueta: "ProAgent", className: "ml-auto bg-[var(--pa-success-bg)]" },
};

const MOTIVOS_PAUSA: Record<string, string> = {
  asesor_intervino: "el asesor escribió",
  perfil_completo: "terminó las preguntas",
  pidio_persona: "el comprador pidió una persona",
  tema_complejo: "tema para el asesor",
  no_entiende: "no entendió el nombre",
  adjunto: "el comprador mandó un adjunto",
  excluido: "el número quedó excluido",
};

function fechaLocal(utc: string | null): string {
  if (!utc) return "";
  const d = new Date(`${utc.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime()) ? utc : d.toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

function estadoBot(c: ConversacionFicha): string | null {
  if (c.estado_bot === "activo") return "El asistente está atendiendo esta conversación.";
  if (c.estado_bot === "pausado") {
    const motivo = c.motivo_pausa ? MOTIVOS_PAUSA[c.motivo_pausa] ?? c.motivo_pausa : null;
    return `El asistente dejó de escribir${motivo ? ` (${motivo})` : ""}.`;
  }
  return null;
}

function Conversacion({ c, token, onBorrada }: { c: ConversacionFicha; token?: string; onBorrada: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const borrar = useMutation({
    mutationFn: () => whatsappConversacionService.suprimir(c.id, token),
    onSuccess: onBorrada,
  });
  const bot = estadoBot(c);
  return (
    <div>
      <div className="rounded-lg border border-[var(--pa-border)] p-3">
        <p className="text-[12px] font-semibold text-[var(--pa-ink)]">
          {c.nombre_perfil ? `${c.nombre_perfil} · ` : ""}
          {c.telefono ?? "Sin número"}
        </p>
        {bot ? <p className="mt-1 text-[11.5px] text-[var(--pa-muted)]">{bot}</p> : null}
        <ol className="mt-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto">
          {c.mensajes.map((m) => {
            const q = QUIEN[m.direccion] ?? QUIEN.entrante;
            return (
              <li key={m.id} className={`max-w-[85%] rounded-lg px-2.5 py-1.5 ${q.className}`}>
                <p className="text-[10px] font-semibold text-[var(--pa-muted)]">
                  {q.etiqueta} · {fechaLocal(m.fecha)}
                  {m.transcripcion ? " · nota de voz transcrita" : ""}
                </p>
                <p className="whitespace-pre-wrap break-words text-[12px] text-[var(--pa-ink)]">
                  {m.texto ?? `[${m.tipo}]`}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
      {/* Fuera de la caja, alineado a la izquierda. */}
      <div className="mt-2 text-left">
        {confirmar ? (
          <div className="rounded-lg bg-[var(--pa-danger-bg)] p-2.5 text-[12px] text-[var(--pa-ink)]">
            <p>
              Se borran los mensajes de este número guardados en ProAgent y el prospecto que nació de WhatsApp, y el
              número queda excluido. No se puede deshacer. En tu WhatsApp el chat sigue igual.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={borrar.isPending}
                onClick={() => borrar.mutate()}
                className="rounded-lg bg-[var(--pa-danger)] px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-60"
              >
                Sí, borrar sus datos
              </button>
              <button type="button" onClick={() => setConfirmar(false)} className="text-[12px] font-semibold">
                Cancelar
              </button>
            </div>
            {borrar.isError ? <p className="mt-1 text-[var(--pa-danger)]">No se pudieron borrar los datos.</p> : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmar(true)}
            className="text-[11.5px] font-semibold text-[var(--pa-danger)]"
          >
            El comprador pidió borrar sus datos
          </button>
        )}
      </div>
    </div>
  );
}

export function ConversacionWhatsApp({
  prospectoId,
  clienteId,
  token,
  onBorrada,
  envoltorio,
}: {
  prospectoId?: string;
  clienteId?: string;
  token?: string;
  /** Envuelve el panel (p. ej. con el título de la sección) solo si hay
   * conversación: sin conversación no se muestra nada. */
  envoltorio?: (contenido: ReactNode) => ReactNode;
  /** Después de borrar (p. ej. cerrar el panel si el prospecto ya no existe). */
  onBorrada?: () => void;
}) {
  const queryClient = useQueryClient();
  const clave = ["whatsapp-conversacion", prospectoId ?? null, clienteId ?? null];
  const { data, isLoading, isError } = useQuery({
    queryKey: clave,
    queryFn: () =>
      prospectoId
        ? whatsappConversacionService.deProspecto(prospectoId, token)
        : whatsappConversacionService.deCliente(clienteId ?? "", token),
    enabled: Boolean(token) && Boolean(prospectoId || clienteId),
    retry: false,
  });
  if (isLoading) return <p className="text-[11.5px] text-[var(--pa-faint)]">Cargando conversación…</p>;
  if (isError) return null;
  const conversaciones = data?.conversaciones ?? [];
  if (conversaciones.length === 0) {
    return prospectoId ? (
      <p className="text-[11.5px] text-[var(--pa-faint)]">Este prospecto no tiene conversación de WhatsApp guardada.</p>
    ) : null;
  }
  const contenido = (
    <div className="flex flex-col gap-3">
      {conversaciones.map((c) => (
        <Conversacion
          key={c.id}
          c={c}
          token={token}
          onBorrada={() => {
            void queryClient.invalidateQueries({ queryKey: ["whatsapp-conversacion"] });
            void queryClient.invalidateQueries({ queryKey: ["prospects"] });
            void queryClient.invalidateQueries({ queryKey: ["prospect-counts"] });
            onBorrada?.();
          }}
        />
      ))}
    </div>
  );
  return envoltorio ? envoltorio(contenido) : contenido;
}
