import type {
  FichasService,
  Lead,
  LeadActivity,
  LeadActivityCreate,
  LeadCreate,
  LeadEstado,
  LeadsService,
  ProximaActividad,
} from "@/services/interfaces/leads";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const BOARD_ESTADOS: LeadEstado[] = [
  "Pendiente",
  "En contacto",
  "Captado",
  "Descartado",
  "Vendida",
];

const mockLeads: Lead[] = [
  {
    id: 101,
    portal: "MercadoLibre",
    municipio: "Envigado",
    barrio: "Zúñiga",
    tipoInmueble: "Apartamento",
    precio: "$ 420.000.000",
    precioNum: 420_000_000,
    areaM2: "92",
    habitaciones: "3",
    banos: "2",
    telefono: null,
    nombrePublicador: null,
    linkPublicacion: "https://mercadolibre.com.co/mock-101",
    imagenUrl: null,
    fechaCaptura: "2026-08-14T10:00:00",
    estado: "Pendiente",
    notas: null,
    fechaRecontacto: null,
    fechaActualizacion: "2026-08-14T10:00:00",
    ownerAgenteId: 1,
    enRevision: true,
    proximaActividad: null,
  },
  {
    id: 102,
    portal: "Facebook",
    municipio: "Sabaneta",
    barrio: "Conjunto Portobelo",
    tipoInmueble: "Casa",
    precio: "$ 680.000.000",
    precioNum: 680_000_000,
    areaM2: "140",
    habitaciones: "4",
    banos: "3",
    telefono: "3001112233",
    nombrePublicador: "María López",
    linkPublicacion: "https://facebook.com/marketplace/mock-102",
    imagenUrl: null,
    fechaCaptura: "2026-08-13T15:30:00",
    estado: "En contacto",
    notas: "Interesada en visita el sábado",
    fechaRecontacto: "2026-08-16",
    fechaActualizacion: "2026-08-14T09:00:00",
    ownerAgenteId: 1,
    enRevision: false,
    proximaActividad: {
      id: 1,
      tipo: "visita",
      titulo: "Visita",
      fechaHora: "2026-11-26T09:00:00-05:00",
      todoElDia: false,
    },
  },
  {
    id: 103,
    portal: "MercadoLibre",
    municipio: "El Poblado",
    barrio: null,
    tipoInmueble: "Apartamento",
    precio: "$ 890.000.000",
    precioNum: 890_000_000,
    areaM2: "110",
    habitaciones: "3",
    banos: "2",
    telefono: "3015558877",
    nombrePublicador: "Carlos Ruiz",
    linkPublicacion: "https://mercadolibre.com.co/mock-103",
    imagenUrl: null,
    fechaCaptura: "2026-08-12T08:00:00",
    estado: "Captado",
    notas: "Listo para publicar",
    fechaRecontacto: null,
    fechaActualizacion: "2026-08-14T11:00:00",
    ownerAgenteId: 1,
    enRevision: false,
    proximaActividad: {
      id: 2,
      tipo: "recontactar",
      titulo: "Recontactar",
      fechaHora: "2026-11-20T10:00:00-05:00",
      todoElDia: false,
    },
  },
  {
    id: 104,
    portal: "Manual",
    municipio: "Laureles",
    barrio: null,
    tipoInmueble: "Local",
    precio: "$ 2.500.000/mes",
    precioNum: 2_500_000,
    areaM2: "45",
    habitaciones: null,
    banos: "1",
    telefono: "3029991122",
    nombrePublicador: "Pedro Gómez",
    linkPublicacion: "manual-mock-104",
    imagenUrl: null,
    fechaCaptura: "2026-08-10T12:00:00",
    estado: "Vendida",
    notas: "Ya vendió por otro lado",
    fechaRecontacto: null,
    fechaActualizacion: "2026-08-11T16:00:00",
    ownerAgenteId: 1,
    enRevision: false,
    proximaActividad: null,
  },
  {
    id: 105,
    portal: "Facebook",
    municipio: "Envigado",
    barrio: null,
    tipoInmueble: "Casa",
    precio: "$ 550.000.000",
    precioNum: 550_000_000,
    areaM2: "180",
    habitaciones: "4",
    banos: "3",
    telefono: null,
    nombrePublicador: null,
    linkPublicacion: "https://facebook.com/marketplace/mock-105",
    imagenUrl: null,
    fechaCaptura: "2026-11-30T17:42:00",
    estado: "Descartado",
    notas: "Fuera de zona",
    fechaRecontacto: null,
    fechaActualizacion: "2026-11-30T18:00:00",
    ownerAgenteId: 1,
    enRevision: false,
    proximaActividad: null,
  },
];

let nextActivityId = 3;
const mockActivities: Record<number, LeadActivity[]> = {
  102: [
    {
      id: 1,
      tipo: "visita",
      titulo: "Visita",
      fechaHora: "2026-11-26T09:00:00-05:00",
      todoElDia: false,
      estado: "pendiente",
      nota: null,
      agenteId: 1,
      completadaAt: null,
      createdAt: "2026-11-24T10:00:00-05:00",
    },
  ],
  103: [
    {
      id: 2,
      tipo: "recontactar",
      titulo: "Recontactar",
      fechaHora: "2026-11-20T10:00:00-05:00",
      todoElDia: false,
      estado: "pendiente",
      nota: null,
      agenteId: 1,
      completadaAt: null,
      createdAt: "2026-11-18T10:00:00-05:00",
    },
  ],
};

function toProxima(act: LeadActivity | undefined): ProximaActividad | null {
  if (!act) return null;
  return {
    id: act.id,
    tipo: act.tipo,
    titulo: act.titulo,
    fechaHora: act.fechaHora,
    todoElDia: act.todoElDia,
  };
}

function syncProxima(leadId: number): ProximaActividad | null {
  const pending = (mockActivities[leadId] ?? [])
    .filter((a) => a.estado === "pendiente")
    .sort((a, b) => a.fechaHora.localeCompare(b.fechaHora) || a.id - b.id);
  const proxima = toProxima(pending[0]);
  const idx = mockLeads.findIndex((l) => l.id === leadId);
  if (idx >= 0) {
    mockLeads[idx] = { ...mockLeads[idx], proximaActividad: proxima };
  }
  return proxima;
}

function touch(lead: Lead): Lead {
  return {
    ...lead,
    fechaActualizacion: new Date().toISOString(),
  };
}

export const leadsService: LeadsService = {
  async list() {
    await delay(300 + Math.random() * 400);
    return mockLeads.filter((l) => BOARD_ESTADOS.includes(l.estado));
  },

  async get(id) {
    await delay(200);
    const lead = mockLeads.find((l) => l.id === id);
    if (!lead) throw new Error("Lead no encontrado");
    return lead;
  },

  async update(id, data) {
    await delay(250 + Math.random() * 200);
    const idx = mockLeads.findIndex((l) => l.id === id);
    if (idx < 0) throw new Error("Lead no encontrado");
    const current = mockLeads[idx];
    if (data.estado === "Captado") {
      const telefono = data.telefono ?? current.telefono;
      const nombre = data.nombrePublicador ?? current.nombrePublicador;
      if (!telefono?.trim() || !nombre?.trim()) {
        throw new Error(
          "Para pasar a Captado se requieren nombre y teléfono del propietario",
        );
      }
    }
    const updated = touch({
      ...current,
      ...data,
      estado: data.estado ?? current.estado,
      enRevision: ["Captado", "Descartado", "Vendida", "Archivado"].includes(
        data.estado ?? current.estado,
      )
        ? false
        : (data.enRevision ?? current.enRevision),
    });
    mockLeads[idx] = updated;
    return updated;
  },

  async create(data: LeadCreate) {
    await delay(300);
    const id = Math.max(0, ...mockLeads.map((l) => l.id)) + 1;
    const lead: Lead = {
      id,
      portal: "Manual",
      municipio: data.municipio ?? null,
      barrio: data.barrio ?? null,
      tipoInmueble: data.tipoInmueble ?? null,
      precio: data.precio ?? null,
      precioNum: null,
      areaM2: data.areaM2 ?? null,
      habitaciones: data.habitaciones ?? null,
      banos: data.banos ?? null,
      telefono: data.telefono ?? null,
      nombrePublicador: data.nombrePublicador ?? null,
      linkPublicacion: data.linkPublicacion?.trim() || `manual-mock-${id}`,
      imagenUrl: null,
      fechaCaptura: new Date().toISOString(),
      estado: data.estado ?? "Pendiente",
      notas: data.notas ?? null,
      fechaRecontacto: null,
      fechaActualizacion: new Date().toISOString(),
      ownerAgenteId: 1,
      enRevision: false,
      proximaActividad: null,
    };
    mockLeads.unshift(lead);
    return lead;
  },

  async listActivities(leadId) {
    await delay(150);
    return [...(mockActivities[leadId] ?? [])];
  },

  async createActivity(leadId, data: LeadActivityCreate) {
    await delay(200);
    const lead = mockLeads.find((l) => l.id === leadId);
    if (!lead) throw new Error("Lead no encontrado");
    const activity: LeadActivity = {
      id: nextActivityId++,
      tipo: data.tipo,
      titulo: data.titulo ?? null,
      fechaHora: data.fechaHora,
      todoElDia: Boolean(data.todoElDia),
      estado: "pendiente",
      nota: data.nota ?? null,
      agenteId: 1,
      completadaAt: null,
      createdAt: new Date().toISOString(),
    };
    mockActivities[leadId] = [...(mockActivities[leadId] ?? []), activity];
    return syncProxima(leadId);
  },

  async patchActivity(leadId, activityId, data) {
    await delay(200);
    const list = mockActivities[leadId] ?? [];
    const idx = list.findIndex((a) => a.id === activityId);
    if (idx < 0) throw new Error("Actividad no encontrada");
    const current = list[idx];
    list[idx] = {
      ...current,
      ...data,
      estado: data.estado ?? current.estado,
      completadaAt:
        data.estado === "completada"
          ? new Date().toISOString()
          : current.completadaAt,
    };
    mockActivities[leadId] = list;
    return syncProxima(leadId);
  },
};

let nextMockFichaId = 9001;

export const fichasService: FichasService = {
  async createFromLead(leadId) {
    await delay(400);
    const lead = mockLeads.find((l) => l.id === leadId);
    if (!lead) throw new Error("Lead no encontrado");
    if (lead.estado !== "Captado") {
      throw new Error("Solo leads Captado pueden publicarse");
    }
    return { id: nextMockFichaId++ };
  },
};
