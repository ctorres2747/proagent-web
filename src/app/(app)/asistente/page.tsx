"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { USE_HTTP_API } from "@/config/env";
import { useAuth } from "@/features/auth/AuthProvider";
import { displayName } from "@/lib/agentDisplay";
import { asistenteService, type ReferenciaAsistente } from "@/services/http/asistente";

/**
 * Asistente en pantalla propia (revisión del shell 2026-12-09), conectado al
 * MISMO asistente de la pestaña Asistente de la app móvil
 * (`/api/web/asistente` → agente-inmobiliario `backend/asistente_asesor.py`):
 * solo consulta la cartera de quien pregunta y sugiere; nunca envía ni cambia
 * nada. El chat vive en esta pantalla: cada pregunta lleva el historial corto.
 * Paridad con proagent-mobile `src/features/asistente/AsistenteScreen.tsx`:
 * mismas sugerencias, mismo historial (12), reintento y referencias.
 */

type Mensaje = {
  id: number;
  de: "asesor" | "asistente";
  texto: string;
  referencias?: ReferenciaAsistente[];
  error?: boolean;
};

const SUGERENCIAS = [
  "¿A quién no le he respondido?",
  "¿Qué prospectos tengo sin revisar?",
  "¿Qué clientes calientes tengo?",
  "¿A quién debería atender primero hoy?",
];

/** Turnos que viajan al servidor en cada pregunta (igual que la app). */
const HISTORIAL = 12;

let siguienteId = 1;

/** Lo que va entre dos líneas "---" es la respuesta redactada para el comprador. */
function textoParaCopiar(texto: string): string {
  const m = texto.match(/^-{3,}\s*$([\s\S]*?)^-{3,}\s*$/m);
  return (m ? m[1] : texto).trim();
}

function enlace(r: ReferenciaAsistente): string {
  return r.tipo === "cliente"
    ? `/clients?cliente=${encodeURIComponent(r.id)}`
    : `/prospects?q=${encodeURIComponent(r.nombre)}`;
}

export default function AsistentePage() {
  const { session, token } = useAuth();
  const nombre = session ? displayName(session).split(" ")[0] : "";
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [copiado, setCopiado] = useState<number | null>(null);
  const finRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const estado = useQuery({
    queryKey: ["asistente-estado"],
    queryFn: () => asistenteService.estado(token ?? undefined),
    enabled: Boolean(token) || !USE_HTTP_API,
    staleTime: 60_000,
  });

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, pensando]);

  const enviar = async (t: string, previos: Mensaje[] = mensajes) => {
    const limpio = t.trim();
    if (!limpio || pensando) return;
    const conPregunta: Mensaje[] = [...previos, { id: siguienteId++, de: "asesor", texto: limpio }];
    setMensajes(conPregunta);
    setTexto("");
    setPensando(true);
    try {
      const historial = conPregunta
        .filter((m) => !m.error)
        .slice(-HISTORIAL)
        .map((m) => ({ de: m.de, texto: m.texto }));
      const r = await asistenteService.preguntar(historial, token ?? undefined);
      setMensajes((ms) => [
        ...ms,
        { id: siguienteId++, de: "asistente", texto: r.texto, referencias: r.referencias },
      ]);
    } catch (e) {
      setMensajes((ms) => [
        ...ms,
        {
          id: siguienteId++,
          de: "asistente",
          error: true,
          texto: e instanceof Error ? e.message : "El asistente no pudo responder.",
        },
      ]);
    } finally {
      setPensando(false);
      inputRef.current?.focus();
    }
  };

  const reintentar = () => {
    // Quita el error y la pregunta que lo causó, y la vuelve a enviar.
    const sinError = mensajes.filter((m) => !m.error);
    const ultima = sinError[sinError.length - 1];
    if (ultima?.de !== "asesor") return;
    void enviar(ultima.texto, sinError.slice(0, -1));
  };

  const copiar = async (m: Mensaje) => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(m.texto));
      setCopiado(m.id);
      setTimeout(() => setCopiado((x) => (x === m.id ? null : x)), 1800);
    } catch {
      /* sin permiso de portapapeles: el texto se puede seleccionar a mano */
    }
  };

  if (estado.isLoading) {
    return (
      <div className="flex min-h-[calc(100dvh-220px)] items-center justify-center text-[14px] text-[var(--pa-text-muted)]">
        Cargando el asistente…
      </div>
    );
  }

  if (estado.isError || (estado.data && !estado.data.disponible)) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-220px)] w-full max-w-[520px] flex-col items-center justify-center gap-3 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--pa-bg)]">
          <Sparkles size={26} strokeWidth={1.9} className="text-[var(--pa-text-muted)]" aria-hidden />
        </span>
        <h1 className="text-[20px] font-extrabold text-[var(--pa-ink)]">
          {estado.isError ? "No pudimos abrir el asistente" : "El asistente no está disponible"}
        </h1>
        <p className="text-[14px] text-[var(--pa-text-muted)]">
          {estado.isError
            ? "Revisa tu conexión e intenta de nuevo."
            : (estado.data?.motivo ?? "El asistente todavía no está activado.")}
        </p>
        {estado.isError ? (
          <button
            type="button"
            onClick={() => void estado.refetch()}
            className="mt-1 rounded-[10px] bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white"
          >
            Reintentar
          </button>
        ) : null}
      </div>
    );
  }

  const caja = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void enviar(texto);
      }}
      className="flex w-full items-end gap-2.5 rounded-2xl border border-[var(--pa-border)] bg-[var(--pa-surface)] px-4 py-3 shadow-[0_6px_20px_rgba(16,33,49,.08)] focus-within:border-[var(--pa-navy)]"
    >
      <textarea
        ref={inputRef}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void enviar(texto);
          }
        }}
        rows={1}
        placeholder="Pregúntale al asistente…"
        aria-label="Pregúntale al asistente"
        className="max-h-40 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-[15px] text-[var(--pa-ink)] placeholder:text-[var(--pa-text-muted)] focus:outline-none"
      />
      <button
        type="submit"
        disabled={!texto.trim() || pensando}
        aria-label="Enviar"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--pa-navy)] text-white disabled:bg-[#C5CDD5]"
      >
        <ArrowRight size={17} strokeWidth={2.2} aria-hidden />
      </button>
    </form>
  );

  if (!mensajes.length) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-220px)] w-full max-w-[720px] flex-col items-center justify-center gap-3.5 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--pa-navy)] shadow-[0_8px_24px_rgba(10,61,98,.25)]">
          <Sparkles size={28} strokeWidth={1.9} className="text-[var(--pa-emerald-bright)]" aria-hidden />
        </span>
        <h1 className="text-[26px] font-extrabold leading-tight text-[var(--pa-ink)]">
          ¿En qué te ayudo{nombre ? `, ${nombre}` : ""}?
        </h1>
        <p className="text-[14px] text-[var(--pa-text-muted)]">
          Pregunta por tus prospectos, tus clientes, tus conversaciones de WhatsApp o tu inventario.
        </p>
        <div className="mt-2.5 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SUGERENCIAS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void enviar(s)}
              className="rounded-[14px] border border-[var(--pa-border)] bg-[var(--pa-surface)] px-4 py-3.5 text-left text-[13.5px] font-semibold text-[var(--pa-ink)] transition-colors hover:border-[var(--pa-navy)]"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="mt-3.5 w-full">{caja}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-220px)] w-full max-w-[720px] flex-col">
      <div className="flex flex-1 flex-col gap-3 pb-4">
        {mensajes.map((m) => (
          <div key={m.id} className={`flex max-w-[85%] flex-col gap-1.5 ${m.de === "asesor" ? "self-end items-end" : "self-start"}`}>
            <div
              className={`whitespace-pre-wrap rounded-2xl px-4 py-3 text-[14px] leading-[1.55] ${
                m.de === "asesor"
                  ? "rounded-br-md bg-[var(--pa-navy)] text-white"
                  : m.error
                    ? "rounded-bl-md border border-[#F3C9C4] bg-[#FDF1EF] text-[#A1362B]"
                    : "rounded-bl-md border border-[var(--pa-border)] bg-[var(--pa-surface)] text-[var(--pa-ink)]"
              }`}
            >
              {m.texto}
            </div>
            {m.de === "asistente" && m.error ? (
              <button
                type="button"
                onClick={reintentar}
                className="self-start text-[12.5px] font-bold text-[var(--pa-navy)] hover:underline"
              >
                Reintentar
              </button>
            ) : null}
            {m.de === "asistente" && !m.error ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {m.referencias?.map((r) => (
                  <Link
                    key={`${r.tipo}-${r.id}`}
                    href={enlace(r)}
                    className="rounded-full border border-[var(--pa-border)] bg-[var(--pa-surface)] px-2.5 py-1 text-[12px] font-semibold text-[var(--pa-navy)] hover:border-[var(--pa-navy)]"
                  >
                    {r.tipo === "cliente" ? "Cliente" : "Prospecto"} · {r.nombre}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => void copiar(m)}
                  className="px-1.5 py-1 text-[12px] font-semibold text-[var(--pa-text-muted)] hover:text-[var(--pa-navy)]"
                >
                  {copiado === m.id ? "✓ Copiado" : /^-{3,}\s*$/m.test(m.texto) ? "Copiar respuesta" : "Copiar"}
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {pensando ? (
          <div className="self-start rounded-2xl rounded-bl-md border border-[var(--pa-border)] bg-[var(--pa-surface)] px-4 py-3 text-[14px] text-[var(--pa-text-muted)]">
            Pensando…
          </div>
        ) : null}
        <div ref={finRef} />
      </div>
      <div className="sticky bottom-4">{caja}</div>
    </div>
  );
}
