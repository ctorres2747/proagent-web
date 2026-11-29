import { apiFetch } from "./client";

/** Pantalla de prueba de WhatsApp (épica 071, fase 0b) para la revisión de
 * Meta de la app "ProAgent". Solo la cuenta Owner; el backend responde 404
 * si está apagada (`WHATSAPP_PRUEBAS_ENABLED`). Backend:
 * agente-inmobiliario `backend/web/whatsapp_pruebas.py`. */

export interface WhatsAppPruebasEstado {
  configurado: boolean;
  faltan: string[];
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

export const whatsappPruebasService = {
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
