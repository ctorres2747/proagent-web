/** Publishing channels shared across the ProAgent suite.
 *
 * "wasi_secundario" (onboarding Alvaro, sesión 2026-12-26): segunda cuenta
 * WASI de un asesor — el backend solo la expone en la lista de canales de
 * quien ya tenga la fila habilitada (ver `agent_channels.py`), así que para
 * cualquier otro asesor esto nunca aparece en pantalla. El nombre de canal
 * es genérico a propósito: la empresa que lo distingue en la UI ("WASI
 * Comercial Inmobiliaria", etc.) sale de `accountName`, no de este id. */
export type ChannelId =
  | "wasi"
  | "facebook"
  | "instagram"
  | "whatsapp"
  | "web"
  | "entrega"
  | "wasi_secundario";

/** Per-channel publication status. */
export type ChannelStatus =
  | "published"
  | "progress"
  | "error"
  | "none"
  | "imported";

export const CHANNEL_ORDER: ChannelId[] = [
  "wasi",
  "facebook",
  "instagram",
  "whatsapp",
  "entrega",
  "web",
  "wasi_secundario",
];

export const CHANNEL_META: Record<
  ChannelId,
  {
    name: string;
    /** Línea secundaria en cards (Marketplace, Catálogo…). Vacío = no mostrar. */
    subtitle: string;
    short: string;
    logo: string;
  }
> = {
  wasi: {
    name: "WASI",
    subtitle: "",
    short: "W",
    logo: "/channels/wasi.svg",
  },
  facebook: {
    name: "Facebook",
    subtitle: "Marketplace",
    short: "F",
    logo: "/channels/facebook.svg",
  },
  instagram: {
    name: "Instagram",
    subtitle: "",
    short: "I",
    logo: "/channels/instagram.svg",
  },
  whatsapp: {
    name: "WhatsApp",
    subtitle: "Catálogo",
    short: "Wa",
    logo: "/channels/whatsapp.svg",
  },
  entrega: {
    name: "Google Drive",
    subtitle: "",
    short: "GD",
    logo: "/channels/entrega.svg",
  },
  web: {
    name: "Sitio web",
    subtitle: "",
    short: "Web",
    logo: "/channels/web.svg",
  },
  // Nombre estático de respaldo (antes de que el asesor ponga el nombre de
  // la empresa) — en pantalla casi siempre se muestra "WASI {accountName}"
  // en su lugar (ver settings/page.tsx y properties/[id]/page.tsx).
  wasi_secundario: {
    name: "WASI secundario",
    subtitle: "",
    short: "W2",
    logo: "/channels/wasi.svg",
  },
};

/** Status label + Tailwind classes (never color-only — always a text label). */
export const STATUS_META: Record<
  ChannelStatus,
  { label: string; chip: string }
> = {
  published: {
    label: "Publicado",
    chip: "bg-[var(--pa-success-bg)] text-[var(--pa-accent)]",
  },
  progress: {
    label: "En proceso",
    chip: "bg-[var(--pa-warning-bg)] text-[var(--pa-warning-ink)]",
  },
  error: {
    label: "Error",
    chip: "bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]",
  },
  none: {
    label: "Sin publicar",
    chip: "bg-[var(--pa-bg-alt)] text-[var(--pa-faint)]",
  },
  imported: {
    label: "Importado",
    chip: "bg-[var(--pa-info-bg)] text-[var(--pa-navy)]",
  },
};
