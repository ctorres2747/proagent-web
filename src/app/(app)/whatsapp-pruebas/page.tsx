"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "@/features/auth/AuthProvider";
import { ApiError } from "@/services/http/client";
import {
  whatsappPruebasService,
  type CategoriaPlantilla,
  type ClasificacionConversacion,
  type ConversacionWhatsApp,
  type DuenoNumero,
  type EstadoBot,
  type DireccionMensaje,
  type PlantillaWhatsApp,
} from "@/services/http/whatsappPruebas";

/** WhatsApp · Pruebas (épica 071, fase 0b). Envía un mensaje y crea
 * plantillas desde ProAgent con la cuenta de prueba de Meta: es lo que
 * muestran los dos videos de la revisión de la app. Solo la cuenta Owner. */

const inputClass =
  "w-full rounded-lg border border-[var(--pa-border)] bg-white px-3 py-2 text-[13px] text-[var(--pa-ink)] focus:border-[var(--pa-navy)] focus:outline-none";
const labelClass = "mb-1 block text-[12px] font-semibold text-[var(--pa-ink)]";
const botonClass =
  "rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white hover:bg-[var(--pa-navy-hover)] disabled:opacity-60";

const ESTADOS: Record<string, string> = {
  APPROVED: "Aprobada",
  PENDING: "En revisión",
  REJECTED: "Rechazada",
  PAUSED: "Pausada",
  DISABLED: "Desactivada",
};

function mensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Error inesperado";
}

function contarVariables(cuerpo: string): number {
  const numeros = new Set(Array.from(cuerpo.matchAll(/\{\{(\d+)\}\}/g), (m) => m[1]));
  return numeros.size;
}

function Resultado({ ok, error }: { ok: string | null; error: string | null }) {
  if (ok) {
    return (
      <p role="status" className="rounded-lg bg-[var(--pa-success-bg)] px-3 py-2 text-[12px] text-[var(--pa-ink)]">
        {ok}
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-[var(--pa-danger-bg)] px-3 py-2 text-[12px] text-[var(--pa-danger)]">
        {error}
      </p>
    );
  }
  return null;
}

function EnviarMensaje({ token, plantillas }: { token?: string; plantillas: PlantillaWhatsApp[] }) {
  const [numero, setNumero] = useState("");
  const [tipo, setTipo] = useState<"texto" | "plantilla">("texto");
  const [texto, setTexto] = useState("Hola, este es un mensaje enviado desde ProAgent.");
  const [plantillaSel, setPlantillaSel] = useState("");
  const [parametros, setParametros] = useState<string[]>([]);
  const [ok, setOk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const aprobadas = plantillas.filter((p) => p.estado === "APPROVED" && p.nombre);
  const elegida = aprobadas.find((p) => `${p.nombre}|${p.idioma}` === plantillaSel) ?? null;
  const nVariables = elegida?.cuerpo ? contarVariables(elegida.cuerpo) : 0;

  const enviar = useMutation({
    mutationFn: () =>
      tipo === "texto"
        ? whatsappPruebasService.enviarTexto(numero, texto, token)
        : whatsappPruebasService.enviarPlantilla(
            numero,
            elegida?.nombre ?? "",
            elegida?.idioma ?? "es",
            parametros.slice(0, nVariables),
            token,
          ),
    onMutate: () => {
      setOk(null);
      setError(null);
    },
    onSuccess: () => setOk("Mensaje enviado. Revisa el WhatsApp del destinatario."),
    onError: (e) => setError(mensajeError(e)),
  });

  const puedeEnviar =
    numero.trim().length >= 7 && (tipo === "texto" ? texto.trim().length > 0 : Boolean(elegida));

  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Enviar un mensaje</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Un texto libre solo llega si el destinatario le escribió al número en las últimas 24 horas.
        Fuera de esa ventana, usa una plantilla aprobada.
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (puedeEnviar) enviar.mutate();
        }}
      >
        <div>
          <label htmlFor="wa-numero" className={labelClass}>
            Número de destino (con indicativo)
          </label>
          <input
            id="wa-numero"
            className={inputClass}
            inputMode="tel"
            placeholder="57 300 123 4567"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </div>
        <fieldset>
          <legend className={labelClass}>Tipo de mensaje</legend>
          <div className="flex gap-4 text-[13px] text-[var(--pa-ink)]">
            <label className="flex items-center gap-2">
              <input type="radio" name="wa-tipo" checked={tipo === "texto"} onChange={() => setTipo("texto")} />
              Texto
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="wa-tipo"
                checked={tipo === "plantilla"}
                onChange={() => setTipo("plantilla")}
              />
              Plantilla aprobada
            </label>
          </div>
        </fieldset>
        {tipo === "texto" ? (
          <div>
            <label htmlFor="wa-texto" className={labelClass}>
              Mensaje
            </label>
            <textarea
              id="wa-texto"
              rows={4}
              className={inputClass}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor="wa-plantilla" className={labelClass}>
                Plantilla
              </label>
              <select
                id="wa-plantilla"
                className={inputClass}
                value={plantillaSel}
                onChange={(e) => {
                  setPlantillaSel(e.target.value);
                  setParametros([]);
                }}
              >
                <option value="">Elige una plantilla</option>
                {aprobadas.map((p) => (
                  <option key={`${p.nombre}|${p.idioma}`} value={`${p.nombre}|${p.idioma}`}>
                    {p.nombre} ({p.idioma})
                  </option>
                ))}
              </select>
              {aprobadas.length === 0 ? (
                <p className="mt-1 text-[11px] text-[var(--pa-muted)]">No hay plantillas aprobadas todavía.</p>
              ) : null}
            </div>
            {elegida?.cuerpo ? (
              <p className="rounded-lg bg-[var(--pa-bg)] px-3 py-2 text-[12px] text-[var(--pa-ink)]">{elegida.cuerpo}</p>
            ) : null}
            {Array.from({ length: nVariables }, (_, i) => (
              <div key={i}>
                <label htmlFor={`wa-param-${i}`} className={labelClass}>
                  {`Valor de {{${i + 1}}}`}
                </label>
                <input
                  id={`wa-param-${i}`}
                  className={inputClass}
                  value={parametros[i] ?? ""}
                  onChange={(e) => {
                    const nuevos = [...parametros];
                    nuevos[i] = e.target.value;
                    setParametros(nuevos);
                  }}
                />
              </div>
            ))}
          </div>
        )}
        <button type="submit" className={botonClass} disabled={!puedeEnviar || enviar.isPending}>
          {enviar.isPending ? "Enviando…" : "Enviar mensaje"}
        </button>
        <Resultado ok={ok} error={error} />
      </form>
    </section>
  );
}

function CrearPlantilla({ token }: { token?: string }) {
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState("confirmacion_visita");
  const [categoria, setCategoria] = useState<CategoriaPlantilla>("UTILITY");
  const [idioma, setIdioma] = useState("es");
  const [cuerpo, setCuerpo] = useState("Hola {{1}}, te confirmamos la visita al inmueble el {{2}}. Proinversores.");
  const [ejemplos, setEjemplos] = useState<string[]>(["Ana", "viernes a las 10 a. m."]);
  const [ok, setOk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nVariables = contarVariables(cuerpo);

  const crear = useMutation({
    mutationFn: () =>
      whatsappPruebasService.crearPlantilla(
        { nombre, categoria, idioma, cuerpo, ejemplos: ejemplos.slice(0, nVariables) },
        token,
      ),
    onMutate: () => {
      setOk(null);
      setError(null);
    },
    onSuccess: (p) => {
      setOk(`Plantilla "${p.nombre}" creada. Estado: ${ESTADOS[p.estado ?? ""] ?? p.estado ?? "—"}.`);
      queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-plantillas"] });
    },
    onError: (e) => setError(mensajeError(e)),
  });

  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Crear una plantilla</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Meta revisa cada plantilla antes de poder usarla. Las variables se escriben {"{{1}}"}, {"{{2}}"}…
        y cada una necesita un ejemplo.
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          crear.mutate();
        }}
      >
        <div>
          <label htmlFor="wa-tpl-nombre" className={labelClass}>
            Nombre (minúsculas, números y _)
          </label>
          <input
            id="wa-tpl-nombre"
            className={inputClass}
            value={nombre}
            onChange={(e) => setNombre(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wa-tpl-categoria" className={labelClass}>
              Categoría
            </label>
            <select
              id="wa-tpl-categoria"
              className={inputClass}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaPlantilla)}
            >
              <option value="UTILITY">Utilidad</option>
              <option value="MARKETING">Marketing</option>
            </select>
          </div>
          <div>
            <label htmlFor="wa-tpl-idioma" className={labelClass}>
              Idioma
            </label>
            <select id="wa-tpl-idioma" className={inputClass} value={idioma} onChange={(e) => setIdioma(e.target.value)}>
              <option value="es">Español</option>
              <option value="es_CO">Español (Colombia)</option>
              <option value="en_US">Inglés (EE. UU.)</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="wa-tpl-cuerpo" className={labelClass}>
            Texto
          </label>
          <textarea
            id="wa-tpl-cuerpo"
            rows={4}
            className={inputClass}
            value={cuerpo}
            onChange={(e) => setCuerpo(e.target.value)}
          />
        </div>
        {Array.from({ length: nVariables }, (_, i) => (
          <div key={i}>
            <label htmlFor={`wa-tpl-ej-${i}`} className={labelClass}>
              {`Ejemplo de {{${i + 1}}}`}
            </label>
            <input
              id={`wa-tpl-ej-${i}`}
              className={inputClass}
              value={ejemplos[i] ?? ""}
              onChange={(e) => {
                const nuevos = [...ejemplos];
                nuevos[i] = e.target.value;
                setEjemplos(nuevos);
              }}
            />
          </div>
        ))}
        <button type="submit" className={botonClass} disabled={crear.isPending || !nombre || !cuerpo.trim()}>
          {crear.isPending ? "Creando…" : "Crear plantilla"}
        </button>
        <Resultado ok={ok} error={error} />
      </form>
    </section>
  );
}

const ESTADOS_ENTREGA: Record<string, string> = {
  sent: "Enviado",
  delivered: "Entregado",
  read: "Leído",
  failed: "Falló",
};

const DIRECCION: Record<DireccionMensaje, { etiqueta: string; className: string }> = {
  entrante: { etiqueta: "Comprador", className: "mr-auto bg-[var(--pa-bg)]" },
  saliente: { etiqueta: "ProAgent", className: "ml-auto bg-[var(--pa-success-bg)]" },
  asesor_echo: { etiqueta: "Asesor (celular)", className: "ml-auto bg-[var(--pa-navy-050)]" },
  bot: { etiqueta: "Asistente (bot)", className: "ml-auto bg-[var(--pa-warning-bg)]" },
};

const MOTIVOS_PAUSA: Record<string, string> = {
  asesor_intervino: "el asesor escribió",
  perfil_completo: "terminó las preguntas",
  pidio_persona: "pidió una persona",
  tema_complejo: "tema para el asesor",
  no_entiende: "no entendió el nombre",
  adjunto: "mandó un adjunto",
  excluido: "el número quedó excluido",
};

function EtiquetaBot({ c }: { c: ConversacionWhatsApp }) {
  if (c.estado_bot === "activo") {
    return (
      <span className="ml-2 rounded-full bg-[var(--pa-warning-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--pa-ink)]">
        Bot activo
      </span>
    );
  }
  if (c.estado_bot === "pausado") {
    return (
      <span className="ml-2 rounded-full bg-[var(--pa-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--pa-muted)]">
        Bot pausado{c.motivo_pausa ? ` · ${MOTIVOS_PAUSA[c.motivo_pausa] ?? c.motivo_pausa}` : ""}
      </span>
    );
  }
  return null;
}

function ReiniciarBot({ conversacionId, token }: { conversacionId: number; token?: string }) {
  const queryClient = useQueryClient();
  const reiniciar = useMutation({
    mutationFn: () => whatsappPruebasService.reiniciarBot(conversacionId, token),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-conversaciones"] }),
  });
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={reiniciar.isPending}
        onClick={() => reiniciar.mutate()}
        className="rounded-lg border border-[var(--pa-border)] bg-white px-3 py-1.5 text-[12px] font-bold text-[var(--pa-ink)] disabled:opacity-60"
      >
        Reiniciar el bot en esta conversación
      </button>
      <span className="text-[11px] text-[var(--pa-muted)]">
        Vuelve a empezar (saludo y preguntas) con el próximo mensaje del comprador.
      </span>
      {reiniciar.isError ? <span className="text-[11px] text-[var(--pa-danger)]">{mensajeError(reiniciar.error)}</span> : null}
    </div>
  );
}

const SYNC: Record<string, string> = {
  pedido: "pedido a Meta",
  recibido: "recibido",
  recibiendo: "recibiendo",
  completo: "completo",
  rechazado: "no lo compartió",
  error: "falló",
};

/** Números con asesor dueño (el de prueba y los de "Conectar mi WhatsApp"):
 * estado de la conexión y de la carga, y el bot de cada uno. */
function NumerosConectados({ token }: { token?: string }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["whatsapp-pruebas-numeros"],
    queryFn: () => whatsappPruebasService.numeros(token),
    refetchInterval: 30_000,
  });
  const cambiar = useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) =>
      whatsappPruebasService.botDeNumero(id, activo, token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-numeros"] });
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-estado"] });
    },
  });
  const numeros = data?.numeros ?? [];
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Números conectados</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        El de prueba y los que cada asesor conecta con &quot;Conectar mi WhatsApp&quot;. Aquí se enciende el bot de cada
        número (además del interruptor del servidor).
      </p>
      {isLoading ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">Cargando…</p>
      ) : numeros.length === 0 ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">Todavía no hay números con asesor dueño.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--pa-border)]">
          {numeros.map((n) => (
            <li key={n.phone_number_id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 text-[12px] text-[var(--pa-muted)]">
                <p className="text-[13px] font-semibold text-[var(--pa-ink)]">
                  {n.numero ?? n.phone_number_id} · {n.dueno ?? "—"}
                  {n.prueba ? " · número de prueba" : ""}
                </p>
                {n.prueba ? null : (
                  <p>
                    {n.estado === "desconectado"
                      ? `Desconectado${n.motivo_desconexion ? ` (${n.motivo_desconexion})` : ""}`
                      : `Conectado el ${fechaLocal(n.conectado_at)}`}
                    {" · "}contactos: {n.sync_contactos ? SYNC[n.sync_contactos] ?? n.sync_contactos : "sin pedir"} ({n.contactos})
                    {" · "}historial: {n.sync_historial ? SYNC[n.sync_historial] ?? n.sync_historial : "sin pedir"}
                    {n.sync_historial === "recibiendo" && n.historial_progreso != null ? ` ${n.historial_progreso}%` : ""}
                    {" · "}
                    {n.conversaciones_conocidas} chats conocidos
                  </p>
                )}
              </div>
              <label className="flex shrink-0 items-center gap-2 text-[12px] font-semibold text-[var(--pa-ink)]">
                <input
                  type="checkbox"
                  checked={n.bot}
                  disabled={cambiar.isPending}
                  onChange={(e) => cambiar.mutate({ id: n.phone_number_id, activo: e.target.checked })}
                />
                Bot encendido
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Bot de 2 preguntas (épica 071, fase 3): interruptor para el número de prueba. */
function BotWhatsApp({ token, bot }: { token?: string; bot: EstadoBot | undefined }) {
  const queryClient = useQueryClient();
  const cambiar = useMutation({
    mutationFn: (activo: boolean) => whatsappPruebasService.botNumero(activo, token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-estado"] });
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-numeros"] });
    },
  });
  if (!bot) return null;
  const linea = (ok: boolean, si: string, no: string) => (
    <li className={ok ? "text-[var(--pa-ink)]" : "text-[var(--pa-danger)]"}>{ok ? `✓ ${si}` : `✗ ${no}`}</li>
  );
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Bot de WhatsApp</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Saluda a los compradores nuevos, les pide el nombre y por dónde vieron la propiedad, y se calla en cuanto el
        asesor escribe. Solo atiende prospectos nuevos que escribieron primero.
      </p>
      <ul className="mt-3 space-y-1 text-[12px]">
        {linea(bot.global, "Encendido en el servidor", "Apagado en el servidor (WHATSAPP_BOT_ENABLED)")}
        {linea(bot.ia, `IA lista (${bot.modelo})`, "Sin IA (falta ANTHROPIC_API_KEY): pregunta igual, sin entender respuestas libres")}
        {linea(bot.transcripcion, "Transcribe notas de voz", "Sin transcripción (falta OPENAI_API_KEY): no entiende notas de voz")}
      </ul>
      <label className="mt-4 flex items-center gap-2 text-[13px] font-semibold text-[var(--pa-ink)]">
        <input
          type="checkbox"
          checked={bot.numero}
          disabled={cambiar.isPending}
          onChange={(e) => cambiar.mutate(e.target.checked)}
        />
        Bot encendido para este número
      </label>
      {cambiar.isError ? <p className="mt-2 text-[12px] text-[var(--pa-danger)]">{mensajeError(cambiar.error)}</p> : null}
    </section>
  );
}

/** Las fechas llegan en UTC ("2026-11-30 14:05:00"); se muestran en la hora local. */
function fechaLocal(valor: string | null): string {
  if (!valor) return "—";
  const fecha = new Date(`${valor.replace(" ", "T")}Z`);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

const CLASIFICACION: Record<ClasificacionConversacion, { etiqueta: string; className: string }> = {
  prospecto: { etiqueta: "Prospecto", className: "bg-[var(--pa-success-bg)] text-[var(--pa-ink)]" },
  cliente: { etiqueta: "Cliente", className: "bg-[var(--pa-navy-050)] text-[var(--pa-navy)]" },
  propietario: { etiqueta: "Propietario (captación)", className: "bg-[var(--pa-warning-bg)] text-[var(--pa-ink)]" },
  excluido: { etiqueta: "Excluido", className: "bg-[var(--pa-bg)] text-[var(--pa-muted)]" },
  sin_dueno: { etiqueta: "Sin asesor dueño", className: "bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]" },
  por_confirmar: { etiqueta: "Por confirmar", className: "bg-[var(--pa-warning-bg)] text-[var(--pa-ink)]" },
};

/** "Es comprador" / "No es comprador" de una conversación que empezó el
 * asesor (los mismos botones del aviso en Prospectos). */
function ResolverPorConfirmar({ conversacionId, token }: { conversacionId: number; token?: string }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const resolver = useMutation({
    mutationFn: (comprador: boolean) =>
      comprador
        ? whatsappPruebasService.esComprador(conversacionId, token)
        : whatsappPruebasService.noEsComprador(conversacionId, token),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-conversaciones"] });
      void queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-exclusiones"] });
    },
    onError: (e) => setError(mensajeError(e)),
  });
  return (
    <div className="mb-3 rounded-lg bg-[var(--pa-warning-bg)] p-3">
      <p className="text-[12px] text-[var(--pa-ink)]">
        El asesor escribió primero a un número desconocido. ¿Es comprador? (Andreina lo ve como aviso en Prospectos.)
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" className={botonClass} disabled={resolver.isPending} onClick={() => resolver.mutate(true)}>
          Es comprador
        </button>
        <button
          type="button"
          className="rounded-lg border border-[var(--pa-border)] bg-white px-4 py-2 text-[13px] font-bold text-[var(--pa-ink)] disabled:opacity-60"
          disabled={resolver.isPending}
          onClick={() => resolver.mutate(false)}
        >
          No es comprador
        </button>
      </div>
      {error ? <p className="mt-2 text-[12px] text-[var(--pa-danger)]">{error}</p> : null}
    </div>
  );
}

function EtiquetaClasificacion({ valor }: { valor: ClasificacionConversacion | null }) {
  if (!valor) return null;
  const c = CLASIFICACION[valor];
  if (!c) return null;
  return <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${c.className}`}>{c.etiqueta}</span>;
}

function nombreConversacion(c: ConversacionWhatsApp): string {
  const numero = c.wa_id ? `+${c.wa_id}` : "Sin número";
  return c.nombre_perfil ? `${c.nombre_perfil} · ${numero}` : numero;
}

function MensajesConversacion({ conversacionId, token }: { conversacionId: number; token?: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["whatsapp-pruebas-mensajes", conversacionId],
    queryFn: () => whatsappPruebasService.mensajes(conversacionId, token),
    refetchInterval: 10_000,
  });
  if (isLoading) return <p className="text-[12px] text-[var(--pa-muted)]">Cargando mensajes…</p>;
  if (isError) return <p className="text-[12px] text-[var(--pa-danger)]">No se pudieron cargar los mensajes.</p>;
  const mensajes = data?.mensajes ?? [];
  if (mensajes.length === 0) return <p className="text-[12px] text-[var(--pa-muted)]">Sin mensajes.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {mensajes.map((m) => {
        const d = DIRECCION[m.direccion] ?? DIRECCION.entrante;
        return (
          <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 ${d.className}`}>
            <p className="text-[10px] font-semibold text-[var(--pa-muted)]">
              {d.etiqueta} · {fechaLocal(m.fecha)}
              {m.transcripcion ? " · nota de voz transcrita" : ""}
              {m.estado_entrega ? ` · ${ESTADOS_ENTREGA[m.estado_entrega] ?? m.estado_entrega}` : ""}
            </p>
            <p className="whitespace-pre-wrap break-words text-[13px] text-[var(--pa-ink)]">{m.texto ?? `[${m.tipo}]`}</p>
            {m.error ? <p className="text-[11px] text-[var(--pa-danger)]">{m.error}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

function MensajesRecibidos({ token }: { token?: string }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["whatsapp-pruebas-conversaciones"],
    queryFn: () => whatsappPruebasService.conversaciones(token),
    refetchInterval: 10_000,
  });
  const conversaciones = data?.conversaciones ?? [];
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Mensajes recibidos</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Lo que llega al número por el webhook y lo enviado desde aquí. Se actualiza cada 10 segundos.
      </p>
      {isLoading ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">Cargando…</p>
      ) : isError ? (
        <p className="mt-3 text-[12px] text-[var(--pa-danger)]">No se pudieron cargar las conversaciones.</p>
      ) : conversaciones.length === 0 ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">
          Todavía no hay conversaciones. Escríbele al número desde un celular de prueba.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--pa-border)]">
          {conversaciones.map((c) => (
            <li key={c.id} className="py-2">
              <button
                type="button"
                className="block w-full text-left"
                aria-expanded={abierta === c.id}
                onClick={() => setAbierta((actual) => (actual === c.id ? null : c.id))}
              >
                <p className="text-[13px] font-semibold text-[var(--pa-ink)]">
                  {nombreConversacion(c)}
                  <EtiquetaClasificacion valor={c.clasificacion} />
                  <EtiquetaBot c={c} />
                </p>
                <p className="truncate text-[12px] text-[var(--pa-muted)]">
                  {fechaLocal(c.ultima_actividad_at)} · {c.ultimo_texto ?? "—"}
                </p>
              </button>
              {abierta === c.id ? (
                <div className="mt-3">
                  {c.clasificacion === "por_confirmar" ? (
                    <ResolverPorConfirmar conversacionId={c.id} token={token} />
                  ) : null}
                  {c.clasificacion === "prospecto" && c.wa_id ? (
                    <ReiniciarBot conversacionId={c.id} token={token} />
                  ) : null}
                  <MensajesConversacion conversacionId={c.id} token={token} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DuenoYExclusiones({ token, dueno }: { token?: string; dueno: DuenoNumero | null }) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(dueno?.username ?? "");
  const [numero, setNumero] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const exclusiones = useQuery({
    queryKey: ["whatsapp-pruebas-exclusiones"],
    queryFn: () => whatsappPruebasService.exclusiones(token),
  });
  const refrescar = () => {
    queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-estado"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-exclusiones"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-pruebas-conversaciones"] });
  };
  const asignar = useMutation({
    mutationFn: () => whatsappPruebasService.asignarDueno(username.trim() || null, token),
    onMutate: () => setError(null),
    onSuccess: refrescar,
    onError: (e) => setError(mensajeError(e)),
  });
  const agregar = useMutation({
    mutationFn: () => whatsappPruebasService.agregarExclusion(numero, motivo, token),
    onMutate: () => setError(null),
    onSuccess: () => {
      setNumero("");
      setMotivo("");
      refrescar();
    },
    onError: (e) => setError(mensajeError(e)),
  });
  const quitar = useMutation({
    mutationFn: (id: number) => whatsappPruebasService.quitarExclusion(id, token),
    onSuccess: refrescar,
    onError: (e) => setError(mensajeError(e)),
  });

  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Dueño del número y excluidos</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Lo que llega al número entra a los Prospectos de su asesor dueño. Antes se cruza con los propietarios
        de Captación, los clientes y esta lista de excluidos (familia, colegas, proveedores).
      </p>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          asignar.mutate();
        }}
      >
        <div className="flex-1">
          <label htmlFor="wa-dueno" className={labelClass}>
            Usuario del asesor dueño
          </label>
          <input
            id="wa-dueno"
            className={inputClass}
            placeholder="correo con el que entra a ProAgent"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <button type="submit" className={botonClass} disabled={asignar.isPending}>
          Guardar dueño
        </button>
      </form>
      <p className="mt-2 text-[12px] text-[var(--pa-ink)]">
        Dueño actual: <strong>{dueno ? dueno.nombre || dueno.username : "ninguno"}</strong>
      </p>

      <form
        className="mt-5 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (numero.trim().length >= 7) agregar.mutate();
        }}
      >
        <div>
          <label htmlFor="wa-excluir" className={labelClass}>
            Número a excluir
          </label>
          <input
            id="wa-excluir"
            className={inputClass}
            inputMode="tel"
            placeholder="300 123 4567"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="wa-motivo" className={labelClass}>
            Motivo (opcional)
          </label>
          <input
            id="wa-motivo"
            className={inputClass}
            placeholder="Familia"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
        <button type="submit" className={botonClass} disabled={!dueno || agregar.isPending}>
          Excluir
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-[12px] text-[var(--pa-danger)]">
          {error}
        </p>
      ) : null}
      <ul className="mt-3 divide-y divide-[var(--pa-border)]">
        {(exclusiones.data?.exclusiones ?? []).map((ex) => (
          <li key={ex.id} className="flex items-center justify-between gap-3 py-2 text-[12px]">
            <span className="text-[var(--pa-ink)]">
              +{ex.telefono}
              {ex.motivo ? <span className="text-[var(--pa-muted)]"> · {ex.motivo}</span> : null}
            </span>
            <button
              type="button"
              className="text-[11px] font-semibold text-[var(--pa-danger)]"
              onClick={() => quitar.mutate(ex.id)}
            >
              Quitar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ListaPlantillas({ plantillas, cargando }: { plantillas: PlantillaWhatsApp[]; cargando: boolean }) {
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[16px] font-bold text-[var(--pa-ink)]">Plantillas de la cuenta</h2>
      {cargando ? (
        <p className="mt-2 text-[12px] text-[var(--pa-muted)]">Cargando…</p>
      ) : plantillas.length === 0 ? (
        <p className="mt-2 text-[12px] text-[var(--pa-muted)]">Todavía no hay plantillas.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--pa-border)]">
          {plantillas.map((p) => (
            <li key={p.id ?? `${p.nombre}|${p.idioma}`} className="py-2">
              <p className="text-[13px] font-semibold text-[var(--pa-ink)]">
                {p.nombre} <span className="font-normal text-[var(--pa-muted)]">· {p.idioma} · {p.categoria}</span>
              </p>
              <p className="text-[12px] text-[var(--pa-muted)]">{ESTADOS[p.estado ?? ""] ?? p.estado}</p>
              {p.cuerpo ? <p className="mt-1 break-words text-[12px] text-[var(--pa-ink)]">{p.cuerpo}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function WhatsAppPruebasPage() {
  const { token } = useAuth();
  const tk = token ?? undefined;
  const estado = useQuery({
    queryKey: ["whatsapp-pruebas-estado"],
    queryFn: () => whatsappPruebasService.estado(tk),
    retry: false,
  });
  const listo = estado.data?.configurado === true;
  const plantillas = useQuery({
    queryKey: ["whatsapp-pruebas-plantillas"],
    queryFn: () => whatsappPruebasService.plantillas(tk),
    enabled: listo,
  });

  if (estado.isError) {
    const status = estado.error instanceof ApiError ? estado.error.status : 0;
    return (
      <p className="text-[13px] text-[var(--pa-muted)]">
        {status === 404
          ? "La pantalla de pruebas de WhatsApp está apagada en el servidor (WHATSAPP_PRUEBAS_ENABLED)."
          : status === 403
            ? "Esta sección es solo para la cuenta Owner."
            : "No se pudo cargar la pantalla de pruebas de WhatsApp."}
      </p>
    );
  }

  return (
    <div className="w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-[22px] font-extrabold text-[var(--pa-ink)]">WhatsApp · Pruebas</h1>
        <p className="mt-1 text-[13px] text-[var(--pa-muted)]">
          Recibe y envía mensajes y crea plantillas desde ProAgent con la cuenta de WhatsApp conectada.
        </p>
      </header>
      {estado.isLoading ? (
        <p className="text-[13px] text-[var(--pa-muted)]">Cargando…</p>
      ) : !listo ? (
        <p className="rounded-lg bg-[var(--pa-warning-bg)] px-3 py-2 text-[13px] text-[var(--pa-ink)]">
          Falta configurar en el servidor: {estado.data?.faltan.join(", ")}.
        </p>
      ) : (
        <div className="space-y-6">
          <p className="text-[13px] text-[var(--pa-ink)]">
            Número que envía:{" "}
            <strong>{estado.data?.numero?.numero ?? "—"}</strong>
            {estado.data?.numero?.nombre_verificado ? ` · ${estado.data.numero.nombre_verificado}` : ""}
          </p>
          {estado.data?.error ? (
            <p role="alert" className="text-[12px] text-[var(--pa-danger)]">
              Meta respondió: {estado.data.error}
            </p>
          ) : null}
          <BotWhatsApp token={tk} bot={estado.data?.bot} />
          <NumerosConectados token={tk} />
          <MensajesRecibidos token={tk} />
          <DuenoYExclusiones key={estado.data?.dueno?.username ?? "sin-dueno"} token={tk} dueno={estado.data?.dueno ?? null} />
          <EnviarMensaje token={tk} plantillas={plantillas.data?.plantillas ?? []} />
          <CrearPlantilla token={tk} />
          <ListaPlantillas plantillas={plantillas.data?.plantillas ?? []} cargando={plantillas.isLoading} />
        </div>
      )}
    </div>
  );
}
