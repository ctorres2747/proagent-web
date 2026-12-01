import { apiFetch } from "./client";

/** Conversación de WhatsApp en la ficha del prospecto o del cliente (épica
 * 071). Backend: agente-inmobiliario `backend/web/whatsapp_conversacion.py`. */

export interface MensajeConversacion {
  id: number;
  direccion: "entrante" | "saliente" | "asesor_echo" | "bot";
  tipo: string;
  texto: string | null;
  /** El texto es la transcripción de una nota de voz. */
  transcripcion: boolean;
  fecha: string;
}

export interface ConversacionFicha {
  id: number;
  telefono: string | null;
  nombre_perfil: string | null;
  clasificacion: string | null;
  estado_bot: "inactivo" | "activo" | "pausado" | null;
  motivo_pausa: string | null;
  ultima_actividad_at: string | null;
  mensajes: MensajeConversacion[];
}

export const whatsappConversacionService = {
  deProspecto: (prospectoId: string, token?: string) =>
    apiFetch<{ conversaciones: ConversacionFicha[] }>(
      `/api/web/whatsapp/conversacion?prospecto_id=${encodeURIComponent(prospectoId)}`,
      { token },
    ),

  deCliente: (clienteId: string, token?: string) =>
    apiFetch<{ conversaciones: ConversacionFicha[] }>(
      `/api/web/whatsapp/conversacion?cliente_id=${encodeURIComponent(clienteId)}`,
      { token },
    ),

  suprimir: (conversacionId: number, token?: string) =>
    apiFetch<{ ok: boolean; prospecto_borrado: boolean; cliente_id: string | null }>(
      `/api/web/whatsapp/conversacion/${conversacionId}/suprimir`,
      { method: "POST", token },
    ),
};
