import { apiFetch } from "./client";

/** "Números excluidos" de WhatsApp (épica 071, fase 6): la lista propia de
 * cada asesor (familia, colegas, proveedores). El bot nunca les habla y no
 * entran a Prospectos. Backend: agente-inmobiliario
 * `backend/web/whatsapp_exclusiones.py`. */

export interface ExclusionPropia {
  id: number;
  telefono: string;
  motivo: string | null;
  creado_at: string;
}

export interface ExclusionesPropias {
  /** Sin un número de WhatsApp conectado la lista no aplica (no se muestra). */
  tiene_numero: boolean;
  exclusiones: ExclusionPropia[];
}

export const whatsappExclusionesService = {
  listar: (token?: string) => apiFetch<ExclusionesPropias>("/api/web/whatsapp/exclusiones", { token }),
  agregar: (numero: string, motivo: string, token?: string) =>
    apiFetch<ExclusionPropia>("/api/web/whatsapp/exclusiones", {
      method: "POST",
      body: { numero, motivo: motivo.trim() || null },
      token,
    }),
  quitar: (id: number, token?: string) =>
    apiFetch<{ ok: boolean }>(`/api/web/whatsapp/exclusiones/${id}`, { method: "DELETE", token }),
};
