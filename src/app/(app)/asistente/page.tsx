"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/features/auth/AuthProvider";
import { displayName } from "@/lib/agentDisplay";

/**
 * Asistente en pantalla propia (revisión del shell 2026-12-09).
 *
 * PENDIENTE (otro agente desarrollador): conectar esta pantalla al MISMO
 * asistente que usa la app móvil. Hoy es la maqueta del diseño y responde un
 * aviso fijo (`AVISO`). El asistente real está en agente-inmobiliario:
 * `backend/asistente_asesor.py` (`estado`, `preguntar`, `transcribir_pregunta`),
 * expuesto en `GET/POST /api/mobile/asistente` y `POST .../transcribir`.
 *
 * Pasos:
 * 1. Backend (PR a `develop`): rutas `GET/POST /api/web/asistente` en
 *    `backend/web/` que llamen a `asistente_asesor` (sin duplicar la lógica),
 *    con los mismos esquemas: entrada `{ mensajes: [{ de: "asesor"|"asistente",
 *    texto }] }` (máx. 20, el último del asesor), salida `{ texto,
 *    referencias: [{ tipo: "prospecto"|"cliente", id, nombre }] }`; estado
 *    `{ disponible, motivo, voz }`. Apagado sin `ASISTENTE_ASESOR_ENABLED`.
 * 2. Web: `src/services/http/asistente.ts` (+ interfaz y mock) y aquí:
 *    al abrir, `GET` del estado (si `disponible` es false, mostrar `motivo`);
 *    al enviar, `POST` con el historial corto (el servidor no guarda el chat),
 *    estado "Pensando…", errores con reintento, y las `referencias` como
 *    enlaces a `/prospects` y `/clients`.
 * 3. Paridad con la app: mismas sugerencias y mismo trato del historial
 *    (proagent-mobile `src/features/asistente/AsistenteScreen.tsx`).
 */

type Mensaje = { de: "asesor" | "asistente"; texto: string };

const SUGERENCIAS = [
  "¿Qué propiedades les faltan fotos?",
  "Mis clientes sin cita esta semana",
  "Redacta la descripción de una propiedad",
  "¿Quién preguntó por Envigado?",
];

const AVISO =
  "Todavía no estoy conectado en la web. Mientras tanto, pregúntame en la pestaña Asistente de la app ProAgent del celular.";

export default function AsistentePage() {
  const { session } = useAuth();
  const nombre = session ? displayName(session).split(" ")[0] : "";
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const finRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes]);

  const enviar = (t: string) => {
    const limpio = t.trim();
    if (!limpio) return;
    setMensajes((m) => [...m, { de: "asesor", texto: limpio }, { de: "asistente", texto: AVISO }]);
    setTexto("");
    inputRef.current?.focus();
  };

  const caja = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        enviar(texto);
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
            enviar(texto);
          }
        }}
        rows={1}
        placeholder="Pregúntale al asistente…"
        aria-label="Pregúntale al asistente"
        className="max-h-40 min-h-[28px] flex-1 resize-none bg-transparent py-1 text-[15px] text-[var(--pa-ink)] placeholder:text-[var(--pa-text-muted)] focus:outline-none"
      />
      <button
        type="submit"
        disabled={!texto.trim()}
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
          Pregunta por tu inventario, tus clientes o tus publicaciones.
        </p>
        <div className="mt-2.5 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SUGERENCIAS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => enviar(s)}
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
        {mensajes.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-[14px] leading-[1.55] ${
              m.de === "asesor"
                ? "self-end rounded-br-md bg-[var(--pa-navy)] text-white"
                : "self-start rounded-bl-md border border-[var(--pa-border)] bg-[var(--pa-surface)] text-[var(--pa-ink)]"
            }`}
          >
            {m.texto}
          </div>
        ))}
        <div ref={finRef} />
      </div>
      <div className="sticky bottom-4">{caja}</div>
    </div>
  );
}
