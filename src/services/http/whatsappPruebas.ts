import { apiFetch } from "./client";

/** Pantalla de prueba de WhatsApp (épica 071, fase 0b) para la revisión de
 * Meta de la app "ProAgent". Solo la cuenta Owner; el backend responde 404
 * si está apagada (`WHATSAPP_PRUEBAS_ENABLED`). Backend:
 * agente-inmobiliario `backend/web/whatsapp_pruebas.py`. */

export interface DuenoNumero {
  id: number;
  username: string;
  nombre: string | null;
}

/** Bot de WhatsApp (fase 3): interruptores y claves de IA en el servidor. */
export interface EstadoBot {
  global: boolean;
  numero: boolean;
  ia: boolean;
  transcripcion: boolean;
  modelo: string;
}

export type EstadoBotConversacion = "inactivo" | "activo" | "pausado";

export interface WhatsAppPruebasEstado {
  configurado: boolean;
  faltan: string[];
  dueno: DuenoNumero | null;
  bot?: EstadoBot;
  numero: { numero: string | null; nombre_verificado: string | null; calidad: string | null } | null;
  error?: string;
}

export interface PlantillaWhatsApp {
  id: string | null;
  nombre: string | null;
  estado: string | null;
  categoria: string | null;
  idioma: string | null;
  cuerpo: string | null;
}

export interface MensajeEnviado {
  wamid: string | null;
  estado: string | null;
}

export type CategoriaPlantilla = "UTILITY" | "MARKETING";

/** Conversaciones recibidas por el webhook (backend/whatsapp_webhook.py) y lo
 * enviado desde esta pantalla. */
export interface ConversacionWhatsApp {
  id: number;
  phone_number_id: string;
  wa_id: string | null;
  nombre_perfil: string | null;
  ultima_actividad_at: string | null;
  ultima_entrante_at: string | null;
  ultimo_texto: string | null;
  ultima_direccion: DireccionMensaje | null;
  clasificacion: ClasificacionConversacion | null;
  prospecto_id: number | null;
  cliente_id: number | null;
  lead_id: number | null;
  /** Quién escribió primero. El bot nunca entra si fue el asesor. */
  iniciada_por: "asesor" | "comprador" | null;
  estado_bot: EstadoBotConversacion | null;
  motivo_pausa: string | null;
}

/** Cómo entró el número al CRM (backend/whatsapp_crm.py). */
export type ClasificacionConversacion =
  | "prospecto"
  | "cliente"
  | "propietario"
  | "excluido"
  | "sin_dueno"
  | "por_confirmar";

export interface ExclusionWhatsApp {
  id: number;
  telefono: string;
  motivo: string | null;
  creado_at: string;
}

export type DireccionMensaje = "entrante" | "saliente" | "asesor_echo" | "bot";

export interface MensajeWhatsApp {
  id: number;
  direccion: DireccionMensaje;
  tipo: string;
  texto: string | null;
  /** El texto es la transcripción de una nota de voz. */
  transcripcion?: boolean;
  estado_entrega: string | null;
  error: string | null;
  fecha: string;
}

/** Números con asesor dueño: el de prueba y los conectados por "Conectar mi
 * WhatsApp". Aquí se enciende el bot del número de cada asesor. */
export interface NumeroConectado {
  phone_number_id: string;
  numero: string | null;
  prueba: boolean;
  dueno: string | null;
  dueno_username: string | null;
  estado: "conectado" | "desconectado" | null;
  conectado_at: string | null;
  motivo_desconexion: string | null;
  sync_contactos: string | null;
  sync_historial: string | null;
  historial_progreso: number | null;
  bot: boolean;
  contactos: number;
  conversaciones_conocidas: number;
}

export const whatsappPruebasService = {
  numeros: (token?: string) =>
    apiFetch<{ numeros: NumeroConectado[] }>("/api/web/whatsapp/pruebas/numeros", { token }),

  botDeNumero: (phoneNumberId: string, activo: boolean, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/pruebas/numeros/${encodeURIComponent(phoneNumberId)}/bot`, {
      method: "PUT",
      token,
      body: { activo },
    }),

  estado: (token?: string) =>
    apiFetch<WhatsAppPruebasEstado>("/api/web/whatsapp/pruebas", { token }),

  enviarTexto: (numero: string, texto: string, token?: string) =>
    apiFetch<MensajeEnviado>("/api/web/whatsapp/pruebas/mensaje", {
      method: "POST",
      token,
      body: { numero, tipo: "texto", texto },
    }),

  enviarPlantilla: (
    numero: string,
    plantilla: string,
    idioma: string,
    parametros: string[],
    token?: string,
  ) =>
    apiFetch<MensajeEnviado>("/api/web/whatsapp/pruebas/mensaje", {
      method: "POST",
      token,
      body: { numero, tipo: "plantilla", plantilla, idioma, parametros },
    }),

  plantillas: (token?: string) =>
    apiFetch<{ plantillas: PlantillaWhatsApp[] }>("/api/web/whatsapp/pruebas/plantillas", { token }),

  conversaciones: (token?: string) =>
    apiFetch<{ conversaciones: ConversacionWhatsApp[] }>("/api/web/whatsapp/pruebas/conversaciones", {
      token,
    }),

  mensajes: (conversacionId: number, token?: string) =>
    apiFetch<{ mensajes: MensajeWhatsApp[] }>(
      `/api/web/whatsapp/pruebas/conversaciones/${conversacionId}/mensajes`,
      { token },
    ),

  asignarDueno: (username: string | null, token?: string) =>
    apiFetch<{ dueno: DuenoNumero | null }>("/api/web/whatsapp/pruebas/numero/dueno", {
      method: "PUT",
      token,
      body: { username },
    }),

  exclusiones: (token?: string) =>
    apiFetch<{ exclusiones: ExclusionWhatsApp[] }>("/api/web/whatsapp/pruebas/exclusiones", { token }),

  agregarExclusion: (numero: string, motivo: string, token?: string) =>
    apiFetch<ExclusionWhatsApp>("/api/web/whatsapp/pruebas/exclusiones", {
      method: "POST",
      token,
      body: { numero, motivo: motivo || null },
    }),

  quitarExclusion: (id: number, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/pruebas/exclusiones/${id}`, { method: "DELETE", token }),

  /** Los mismos botones del aviso "por confirmar" de Prospectos. */
  esComprador: (conversacionId: number, token?: string) =>
    apiFetch<Record<string, unknown>>(`/api/web/whatsapp/pruebas/conversaciones/${conversacionId}/comprador`, {
      method: "POST",
      token,
    }),

  noEsComprador: (conversacionId: number, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/pruebas/conversaciones/${conversacionId}/excluir`, {
      method: "POST",
      token,
      body: { motivo: null },
    }),

  botNumero: (activo: boolean, token?: string) =>
    apiFetch<{ bot: EstadoBot }>("/api/web/whatsapp/pruebas/numero/bot", {
      method: "PUT",
      token,
      body: { activo },
    }),

  reiniciarBot: (conversacionId: number, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/pruebas/conversaciones/${conversacionId}/bot/reiniciar`, {
      method: "POST",
      token,
    }),

  crearPlantilla: (
    datos: { nombre: string; categoria: CategoriaPlantilla; idioma: string; cuerpo: string; ejemplos: string[] },
    token?: string,
  ) =>
    apiFetch<PlantillaWhatsApp>("/api/web/whatsapp/pruebas/plantillas", {
      method: "POST",
      token,
      body: datos,
    }),
};
