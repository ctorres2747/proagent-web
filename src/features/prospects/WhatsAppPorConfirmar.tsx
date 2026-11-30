"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import {
  whatsappPorConfirmarService,
  type ConversacionPorConfirmar,
} from "@/services/http/whatsappPorConfirmar";

/** Aviso de la bandeja de Prospectos: conversaciones de WhatsApp que el
 * asesor empezó con un número desconocido (puede ser un comprador o su
 * notario). "Es comprador" crea el prospecto en Contactado; "No es
 * comprador" excluye el número para siempre. Si no hay ninguna, no se ve. */
export function WhatsAppPorConfirmar({
  token,
  onResuelto,
  onError,
}: {
  token: string | undefined;
  onResuelto: (mensaje: string) => void;
  onError: (mensaje: string) => void;
}) {
  const queryClient = useQueryClient();
  const [abierto, setAbierto] = useState(false);

  const { data } = useQuery({
    queryKey: ["whatsapp-por-confirmar"],
    queryFn: () => whatsappPorConfirmarService.listar(token),
    enabled: Boolean(token),
    refetchInterval: 60_000,
    // Si el backend todavía no tiene el endpoint, el aviso no aparece.
    retry: false,
  });
  const pendientes = data?.conversaciones ?? [];

  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: ["whatsapp-por-confirmar"] });
    void queryClient.invalidateQueries({ queryKey: ["prospects"] });
    void queryClient.invalidateQueries({ queryKey: ["prospect-counts"] });
    void queryClient.invalidateQueries({ queryKey: ["nav-counts"] });
  };

  const comprador = useMutation({
    mutationFn: (c: ConversacionPorConfirmar) => whatsappPorConfirmarService.esComprador(c.id, token),
    onSuccess: (_, c) => {
      refrescar();
      onResuelto(`${nombre(c)} entró a Prospectos · Contactado`);
    },
    onError: (e) => {
      refrescar();
      onError(e instanceof Error ? e.message : "No se pudo crear el prospecto");
    },
  });

  const noComprador = useMutation({
    mutationFn: (c: ConversacionPorConfirmar) => whatsappPorConfirmarService.noEsComprador(c.id, null, token),
    onSuccess: (_, c) => {
      refrescar();
      onResuelto(`${nombre(c)} quedó excluido: no vuelve a aparecer`);
    },
    onError: (e) => {
      refrescar();
      onError(e instanceof Error ? e.message : "No se pudo excluir el número");
    },
  });

  if (pendientes.length === 0) return null;
  const ocupado = comprador.isPending || noComprador.isPending;

  return (
    <div className="mt-5 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-success-bg)]">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
      >
        <MessageCircle size={18} className="shrink-0 text-[var(--pa-success)]" />
        <span className="font-bold text-[var(--pa-ink)]">
          {pendientes.length === 1
            ? "1 conversación de WhatsApp por confirmar"
            : `${pendientes.length} conversaciones de WhatsApp por confirmar`}
        </span>
        <span className="ml-auto text-[13px] font-semibold text-[var(--pa-success)]">{abierto ? "Ocultar" : "Revisar"}</span>
      </button>

      {abierto ? (
        <div className="border-t border-[var(--pa-border)] px-4 pb-4">
          <p className="pt-3 text-[13px] text-[var(--pa-muted)]">
            Les escribiste primero desde tu WhatsApp y no están en Prospectos ni en Clientes. ¿Son compradores?
          </p>
          <ul className="mt-3 space-y-2">
            {pendientes.map((c) => (
              <li key={c.id} className="rounded-lg border bg-white p-3">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold text-[var(--pa-ink)]">{nombre(c)}</span>
                  {c.telefono ? <span className="text-[13px] text-[var(--pa-muted)]">{c.telefono}</span> : null}
                  <span className="ml-auto text-[12px] text-[var(--pa-muted)]">{fecha(c.ultima_actividad_at)}</span>
                </div>
                {c.ultimo_texto ? (
                  <p className="mt-1 line-clamp-2 text-[13px] text-[var(--pa-ink)]">
                    <span className="text-[var(--pa-muted)]">{c.ultima_direccion === "entrante" ? "Él/ella: " : "Tú: "}</span>
                    {c.ultimo_texto}
                  </p>
                ) : null}
                {!c.contesto ? <p className="mt-1 text-[12px] text-[var(--pa-muted)]">Todavía no contesta.</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={ocupado}
                    className="rounded-lg bg-[var(--pa-success)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                    onClick={() => comprador.mutate(c)}
                  >
                    Es comprador
                  </button>
                  <button
                    type="button"
                    disabled={ocupado}
                    className="rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
                    onClick={() => noComprador.mutate(c)}
                  >
                    No es comprador
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function nombre(c: ConversacionPorConfirmar): string {
  return c.nombre_perfil?.trim() || c.telefono || "Contacto de WhatsApp";
}

/** El backend guarda en UTC ("YYYY-MM-DD HH:MM:SS"). */
function fecha(utc: string | null): string {
  if (!utc) return "";
  const d = new Date(`${utc.replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
