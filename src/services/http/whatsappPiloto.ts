import { apiFetch } from "./client";

/** Tablero del piloto del asistente de WhatsApp (épica 071). Backend:
 * agente-inmobiliario `backend/web/whatsapp_piloto.py`. */
export interface MetricasPiloto {
  dias: number;
  nuevas: number;
  empezo_comprador: number;
  empezo_asesor: number;
  del_historial: number;
  bot_atendio: number;
  bot_activas: number;
  bot_completo: number;
  pausas: Record<string, number>;
  clasificacion: Record<string, number>;
  canal_origen: Record<string, number>;
  calificados: number;
  por_confirmar: number;
  serie: { dia: string; nuevas: number; bot: number }[];
}

export const whatsappPilotoService = {
  metricas: (dias: number, token?: string) =>
    apiFetch<MetricasPiloto>(`/api/web/whatsapp/piloto?dias=${dias}`, { token }),
};
