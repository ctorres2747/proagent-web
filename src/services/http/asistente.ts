import { USE_HTTP_API } from "@/config/env";

import { apiFetch } from "./client";

/** Asistente del asesor: el MISMO de la pestaña Asistente de la app móvil.
 * Backend: agente-inmobiliario `backend/web/asistente.py` →
 * `backend/asistente_asesor.py` (herramientas de solo lectura sobre la
 * cartera de quien pregunta; apagado sin `ASISTENTE_ASESOR_ENABLED`). El chat
 * no se guarda en el servidor: cada pregunta lleva el historial corto. */

export interface AsistenteEstado {
  disponible: boolean;
  motivo: string | null;
  voz: boolean;
}

export interface TurnoAsistente {
  de: "asesor" | "asistente";
  texto: string;
}

export interface ReferenciaAsistente {
  tipo: "prospecto" | "cliente";
  id: string;
  nombre: string;
}

export interface RespuestaAsistente {
  texto: string;
  referencias: ReferenciaAsistente[];
}

const http = {
  estado: (token?: string) => apiFetch<AsistenteEstado>("/api/web/asistente", { token }),
  preguntar: (mensajes: TurnoAsistente[], token?: string) =>
    apiFetch<RespuestaAsistente>("/api/web/asistente", {
      method: "POST",
      token,
      body: { mensajes },
    }),
};

/** Modo mock (sin backend): respuestas fijas para ver la pantalla. */
const mock: typeof http = {
  estado: async () => ({ disponible: true, motivo: null, voz: false }),
  preguntar: async (mensajes) => {
    await new Promise((r) => setTimeout(r, 600));
    const pregunta = mensajes[mensajes.length - 1]?.texto ?? "";
    return {
      texto: `(Modo de prueba) Te respondería sobre: "${pregunta}". Por ejemplo:\n- Ana Gómez lleva 2 días esperando respuesta.\n- Juan Pérez es un cliente caliente sin cita.`,
      referencias: [
        { tipo: "prospecto", id: "p1", nombre: "Ana Gómez" },
        { tipo: "cliente", id: "c1", nombre: "Juan Pérez" },
      ],
    };
  },
};

export const asistenteService = USE_HTTP_API ? http : mock;
