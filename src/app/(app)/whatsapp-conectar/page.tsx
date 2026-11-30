"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/features/auth/AuthProvider";
import { ApiError } from "@/services/http/client";
import {
  whatsappAltaService,
  type AltaWhatsAppEstado,
  type NumeroConectado,
  type SyncEstado,
} from "@/services/http/whatsappAlta";

/** Conectar WhatsApp (épica 071, fase 1). El asesor conecta su WhatsApp
 * Business existente a ProAgent sin dejar de usarlo en el celular
 * (coexistencia), con el flujo de Meta (Embedded Signup). El navegador solo
 * recibe un código de un solo uso; el servidor lo canjea. */

const QUERY_KEY = ["whatsapp-alta"];
const SDK_URL = "https://connect.facebook.net/es_LA/sdk.js";

interface FacebookSdk {
  init: (opciones: Record<string, unknown>) => void;
  login: (callback: (respuesta: { authResponse?: { code?: string } | null }) => void, opciones: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

/** Carga el SDK de JavaScript de Meta una sola vez. */
function cargarSdk(appId: string, version: string): Promise<FacebookSdk> {
  if (window.FB) return Promise.resolve(window.FB);
  return new Promise((resolve, reject) => {
    window.fbAsyncInit = () => {
      if (!window.FB) return reject(new Error("No cargó el SDK de Meta"));
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      resolve(window.FB);
    };
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("No se pudo cargar el SDK de Meta (¿bloqueador de anuncios?)"));
    document.body.appendChild(script);
  });
}

function mensajeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "Ocurrió un error";
}

function fechaLocal(valor: string | null): string {
  if (!valor) return "—";
  const fecha = new Date(`${valor.replace(" ", "T")}Z`);
  return Number.isNaN(fecha.getTime()) ? valor : fecha.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
}

const SYNC_TEXTO: Record<Exclude<SyncEstado, null>, string> = {
  pedido: "Pedido a Meta, esperando…",
  recibido: "Recibidos",
  recibiendo: "Recibiendo…",
  completo: "Completo",
  rechazado: "No compartiste el historial al conectar (ya no se puede cambiar)",
  error: "Falló el pedido",
};

const PASOS_ANTES = [
  "Ten a mano el celular con tu WhatsApp Business (versión 2.24.17 o más reciente) y desbloqueado.",
  "En WhatsApp Business apaga el saludo automático y el mensaje de ausencia: si no, el comprador recibiría dos saludos.",
  "Si usas WhatsApp para Windows, cámbialo por WhatsApp Web: no se puede vincular. Al conectar se desvinculan tus otros dispositivos y los vuelves a vincular.",
  "En la ventana de Meta elige “Conectar tu WhatsApp Business existente” y confirma con el código que te llega al celular.",
  "Cuando WhatsApp te pregunte, acepta compartir el historial: esa decisión no se puede cambiar después.",
  "Deja WhatsApp Business abierto unos minutos mientras se cargan tus contactos y tus últimos 60 días de chats.",
];

function EstadoNumero({ numero, onSincronizar, sincronizando }: {
  numero: NumeroConectado;
  onSincronizar: () => void;
  sincronizando: boolean;
}) {
  const conectado = numero.estado !== "desconectado";
  const reintentar = numero.sync_contactos === "error" || numero.sync_historial === "error";
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">{numero.numero ?? "Tu WhatsApp"}</h2>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            conectado ? "bg-[var(--pa-success-bg)] text-[var(--pa-ink)]" : "bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]"
          }`}
        >
          {conectado ? "Conectado" : "Desconectado"}
        </span>
      </div>
      {conectado ? (
        <p className="mt-1 text-[12px] text-[var(--pa-muted)]">Conectado el {fechaLocal(numero.conectado_at)}.</p>
      ) : (
        <p className="mt-2 rounded-lg bg-[var(--pa-danger-bg)] px-3 py-2 text-[13px] text-[var(--pa-ink)]">
          Se desconectó el {fechaLocal(numero.desconectado_at)}
          {numero.motivo_desconexion ? ` (${numero.motivo_desconexion})` : ""}. Abre WhatsApp Business en tu celular y
          vuelve a conectarlo abajo.
        </p>
      )}
      <dl className="mt-4 grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
        <div className="rounded-lg bg-[var(--pa-bg)] p-3">
          <dt className="text-[12px] font-semibold text-[var(--pa-muted)]">Contactos</dt>
          <dd className="mt-1 text-[var(--pa-ink)]">
            {numero.sync_contactos ? SYNC_TEXTO[numero.sync_contactos] : "Sin pedir"} · {numero.contactos} cargados
          </dd>
        </div>
        <div className="rounded-lg bg-[var(--pa-bg)] p-3">
          <dt className="text-[12px] font-semibold text-[var(--pa-muted)]">Historial (últimos 60 días)</dt>
          <dd className="mt-1 text-[var(--pa-ink)]">
            {numero.sync_historial ? SYNC_TEXTO[numero.sync_historial] : "Sin pedir"}
            {numero.sync_historial === "recibiendo" && numero.historial_progreso != null
              ? ` · ${numero.historial_progreso}%`
              : ""}
            {" · "}
            {numero.conversaciones_conocidas} chats conocidos
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[12px] text-[var(--pa-muted)]">
        Tus contactos y los chats de tu historial quedan como “conocidos”: el asistente nunca les escribe.
      </p>
      {numero.sync_error ? (
        <p className="mt-2 text-[12px] text-[var(--pa-danger)]">{numero.sync_error}</p>
      ) : null}
      {reintentar ? (
        <button
          type="button"
          disabled={sincronizando}
          onClick={onSincronizar}
          className="mt-3 rounded-lg border border-[var(--pa-border)] bg-white px-4 py-2 text-[13px] font-bold text-[var(--pa-ink)] disabled:opacity-60"
        >
          {sincronizando ? "Pidiendo…" : "Reintentar la carga"}
        </button>
      ) : null}
    </section>
  );
}

function BotonConectar({ estado, token, yaConectado }: { estado: AltaWhatsAppEstado; token?: string; yaConectado: boolean }) {
  const queryClient = useQueryClient();
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // El SDK avisa por un mensaje del navegador qué cuenta y número eligió el
  // asesor; el código llega en la respuesta del login. Llegan en cualquier
  // orden: se guarda lo del mensaje y se usa al recibir el código.
  const sesion = useRef<{ waba_id: string | null; phone_number_id: string | null }>({ waba_id: null, phone_number_id: null });

  useEffect(() => {
    const escuchar = (evento: MessageEvent) => {
      let origen: URL;
      try {
        origen = new URL(evento.origin);
      } catch {
        return;
      }
      if (origen.protocol !== "https:" || !(origen.hostname === "facebook.com" || origen.hostname.endsWith(".facebook.com"))) {
        return;
      }
      let datos: { type?: string; event?: string; data?: Record<string, string> };
      try {
        datos = typeof evento.data === "string" ? JSON.parse(evento.data) : evento.data;
      } catch {
        return;
      }
      if (datos?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (datos.event === "CANCEL") {
        setAviso("Cerraste la ventana de Meta antes de terminar. Puedes intentarlo de nuevo.");
      } else if (datos.event?.startsWith("FINISH")) {
        sesion.current = {
          waba_id: datos.data?.waba_id ?? null,
          phone_number_id: datos.data?.phone_number_id ?? null,
        };
      }
    };
    window.addEventListener("message", escuchar);
    return () => window.removeEventListener("message", escuchar);
  }, []);

  const conectar = useMutation({
    mutationFn: (code: string) =>
      // Una pausa corta para que llegue el mensaje con la cuenta y el número
      // si el código llegó primero. Si no llega, el servidor los busca.
      new Promise((r) => setTimeout(r, 1500)).then(() =>
        whatsappAltaService.conectar({ code, ...sesion.current }, token),
      ),
    onSuccess: () => {
      setAviso("¡Listo! Tu WhatsApp quedó conectado. Deja WhatsApp Business abierto mientras se cargan tus chats.");
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e) => setError(mensajeError(e)),
  });

  const abrir = async () => {
    setAviso(null);
    setError(null);
    sesion.current = { waba_id: null, phone_number_id: null };
    if (!estado.app_id || !estado.config_id) return;
    try {
      const fb = await cargarSdk(estado.app_id, estado.graph_version);
      fb.login(
        (respuesta) => {
          const code = respuesta.authResponse?.code;
          if (code) conectar.mutate(code);
          else setAviso((actual) => actual ?? "No se completó la conexión. Puedes intentarlo de nuevo.");
        },
        {
          config_id: estado.config_id,
          response_type: "code",
          override_default_response_type: true,
          extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
        },
      );
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const ocupado = conectar.isPending;
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">
        {yaConectado ? "Volver a conectar" : "Antes de conectar"}
      </h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[13px] text-[var(--pa-ink)]">
        {PASOS_ANTES.map((paso) => (
          <li key={paso}>{paso}</li>
        ))}
      </ol>
      <button
        type="button"
        disabled={ocupado}
        onClick={() => void abrir()}
        className="mt-4 rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white hover:bg-[var(--pa-navy-hover)] disabled:opacity-60"
      >
        {ocupado ? "Conectando…" : yaConectado ? "Volver a conectar mi WhatsApp" : "Conectar mi WhatsApp"}
      </button>
      {aviso ? <p className="mt-3 text-[13px] text-[var(--pa-ink)]">{aviso}</p> : null}
      {error ? <p className="mt-3 text-[13px] text-[var(--pa-danger)]">{error}</p> : null}
    </section>
  );
}

export default function WhatsAppConectarPage() {
  const { token } = useAuth();
  const tk = token ?? undefined;
  const queryClient = useQueryClient();
  const estado = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => whatsappAltaService.estado(tk),
    enabled: Boolean(token),
    retry: false,
    // Mientras se carga el historial, se refresca solo.
    refetchInterval: (q) => {
      const n = q.state.data?.numero;
      return n && [n.sync_contactos, n.sync_historial].some((s) => s === "pedido" || s === "recibiendo") ? 10_000 : false;
    },
  });
  const sincronizar = useMutation({
    mutationFn: () => whatsappAltaService.sincronizar(tk),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });

  if (estado.isError) {
    const status = estado.error instanceof ApiError ? estado.error.status : 0;
    return (
      <p className="text-[13px] text-[var(--pa-muted)]">
        {status === 404 ? "La conexión de WhatsApp todavía no está disponible." : "No se pudo cargar esta pantalla."}
      </p>
    );
  }
  const datos = estado.data;
  return (
    <div className="w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-[22px] font-extrabold text-[var(--pa-ink)]">Conectar WhatsApp</h1>
        <p className="mt-1 text-[13px] text-[var(--pa-muted)]">
          Conecta tu WhatsApp Business a ProAgent. Sigues usándolo igual en tu celular; ProAgent recibe tus
          conversaciones con compradores para llevarlas a Prospectos.
        </p>
      </header>
      {estado.isLoading || !datos ? (
        <p className="text-[13px] text-[var(--pa-muted)]">Cargando…</p>
      ) : !datos.puede_conectar ? (
        <p className="text-[13px] text-[var(--pa-muted)]">
          Por ahora la conexión de WhatsApp está en prueba con algunos asesores. Te avisaremos cuando esté disponible
          para ti.
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {datos.numero ? (
            <EstadoNumero
              numero={datos.numero}
              onSincronizar={() => sincronizar.mutate()}
              sincronizando={sincronizar.isPending}
            />
          ) : null}
          {sincronizar.isError ? (
            <p className="text-[13px] text-[var(--pa-danger)]">{mensajeError(sincronizar.error)}</p>
          ) : null}
          {datos.faltan.length > 0 ? (
            <p className="rounded-lg bg-[var(--pa-warning-bg)] px-3 py-2 text-[13px] text-[var(--pa-ink)]">
              Falta configurar en el servidor: {datos.faltan.join(", ")}.
            </p>
          ) : !datos.numero || datos.numero.estado === "desconectado" ? (
            <BotonConectar estado={datos} token={tk} yaConectado={Boolean(datos.numero)} />
          ) : null}
        </div>
      )}
    </div>
  );
}
