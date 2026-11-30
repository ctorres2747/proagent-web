import { apiFetch } from "./client";

/** Conversaciones de WhatsApp que el asesor empezó con un número que no está
 * en ningún lado (épica 071). Esperan que diga si es comprador. Backend:
 * agente-inmobiliario `backend/web/whatsapp_por_confirmar.py`. */
export interface ConversacionPorConfirmar {
  id: number;
  owner_agente_id: number;
  nombre_perfil: string | null;
  telefono: string | null;
  ultimo_texto: string | null;
  ultima_direccion: "entrante" | "saliente" | "asesor_echo" | null;
  /** El comprador ya contestó. */
  contesto: boolean;
  ultima_actividad_at: string | null;
}

export const whatsappPorConfirmarService = {
  listar: (token?: string) =>
    apiFetch<{ conversaciones: ConversacionPorConfirmar[] }>("/api/web/whatsapp/por-confirmar", { token }),

  esComprador: (id: number, token?: string) =>
    apiFetch<Record<string, unknown>>(`/api/web/whatsapp/por-confirmar/${id}/comprador`, {
      method: "POST",
      token,
    }),

  noEsComprador: (id: number, motivo: string | null, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/por-confirmar/${id}/excluir`, {
      method: "POST",
      token,
      body: { motivo },
    }),
};
