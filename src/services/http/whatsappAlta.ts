import { apiFetch } from "./client";

/** "Conectar mi WhatsApp" (épica 071, fase 1): alta del WhatsApp Business
 * del asesor por Embedded Signup con coexistencia. Backend:
 * agente-inmobiliario `backend/web/whatsapp_alta.py`. 404 si está apagada
 * (`WHATSAPP_ALTA_ENABLED`). */

export type SyncEstado = "pedido" | "recibido" | "recibiendo" | "completo" | "rechazado" | "error" | null;

export interface NumeroConectado {
  phone_number_id: string;
  numero: string | null;
  estado: "conectado" | "desconectado" | null;
  conectado_at: string | null;
  desconectado_at: string | null;
  motivo_desconexion: string | null;
  sync_contactos: SyncEstado;
  sync_historial: SyncEstado;
  historial_progreso: number | null;
  sync_error: string | null;
  contactos: number;
  conversaciones_conocidas: number;
}

export interface AltaWhatsAppEstado {
  puede_conectar: boolean;
  faltan: string[];
  app_id: string | null;
  config_id: string | null;
  graph_version: string;
  numero: NumeroConectado | null;
}

export const whatsappAltaService = {
  estado: (token?: string) => apiFetch<AltaWhatsAppEstado>("/api/web/whatsapp/alta", { token }),

  conectar: (
    datos: { code: string; waba_id: string | null; phone_number_id: string | null },
    token?: string,
  ) =>
    apiFetch<{ numero: NumeroConectado | null }>("/api/web/whatsapp/alta", {
      method: "POST",
      token,
      body: datos,
    }),

  sincronizar: (token?: string) =>
    apiFetch<{ numero: NumeroConectado | null }>("/api/web/whatsapp/alta/sincronizar", {
      method: "POST",
      token,
    }),
};
