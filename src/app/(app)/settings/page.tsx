"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthProvider";
import { agentInitials } from "@/lib/agentDisplay";
import { CHANNEL_META, CHANNEL_ORDER, type ChannelId } from "@/design-system/channels";
import { ChannelLogo } from "@/components/ChannelLogo";
import { PasswordInput } from "@/components/PasswordInput";
import { ProfilePhotoCropModal } from "@/components/ProfilePhotoCropModal";
import { Toast } from "@/components/Toast";
import { MetasDesempenoSection } from "@/features/inicio/MetasDesempenoSection";
import { NumerosExcluidos } from "@/features/whatsapp/NumerosExcluidos";
import {
  channelsService,
  facebookConnectService,
  googleDriveService,
  profileService,
  soporteService,
  workerService,
} from "@/services";
import {
  CONSENTIMIENTO_QUERY_KEY,
  ConsentimientoSoporteBox,
} from "@/features/soporte/ConsentimientoSoporte";
import { API_URL } from "@/config/env";
import type { AgentProfile } from "@/services/interfaces/profile";
import type { ChannelConnection } from "@/services/interfaces/channels";

type Tab = "perfil" | "canales";

function profileToSessionPatch(profile: AgentProfile) {
  return {
    nombre: profile.nombre,
    nombrePreferido: profile.nombrePreferido,
    fotoPerfilUrl: profile.fotoPerfilUrl,
    telefono: profile.telefono,
    instagramHandle: profile.instagramHandle,
    bioCorta: profile.bioCorta,
  };
}

function ProfileTab({
  token,
  onSaved,
  onError,
}: {
  token?: string;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { updateSession } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["agent-profile"],
    queryFn: () => profileService.get(token),
  });

  const [form, setForm] = useState({
    nombre: "",
    nombrePreferido: "",
    telefono: "",
    instagramHandle: "",
    bioCorta: "",
  });
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm({
      nombre: data.nombre ?? "",
      nombrePreferido: data.nombrePreferido ?? "",
      telefono: data.telefono ?? "",
      instagramHandle: data.instagramHandle ?? "",
      bioCorta: data.bioCorta ?? "",
    });
    setAvatarUrl(data.fotoPerfilUrl);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      profileService.update(
        {
          nombre: form.nombre.trim() || null,
          nombrePreferido: form.nombrePreferido.trim() || null,
          telefono: form.telefono.trim() || null,
          instagramHandle: form.instagramHandle.trim() || null,
          bioCorta: form.bioCorta.trim() || null,
        },
        token,
      ),
    onSuccess: (profile) => {
      updateSession(profileToSessionPatch(profile));
      onSaved("Perfil guardado");
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo guardar el perfil");
    },
  });

  const photoMutation = useMutation({
    mutationFn: (file: File) => profileService.uploadPhoto(file, token),
    onSuccess: (profile) => {
      setAvatarUrl(profile.fotoPerfilUrl);
      updateSession(profileToSessionPatch(profile));
      onSaved("Foto actualizada");
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo subir la foto");
    },
  });

  if (isLoading) {
    return <p className="text-[13px] text-[var(--pa-muted)]">Cargando perfil…</p>;
  }
  if (isError || !data) {
    return (
      <p className="text-[13px] text-[var(--pa-danger)]">
        No se pudo cargar tu perfil.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {cropFile ? (
        <ProfilePhotoCropModal
          file={cropFile}
          busy={photoMutation.isPending}
          onCancel={() => setCropFile(null)}
          onConfirm={(file) => {
            setCropFile(null);
            photoMutation.mutate(file);
          }}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-[var(--pa-bg-alt)] text-xl font-bold text-[#45525E]">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setAvatarUrl(null)}
              />
            ) : (
              agentInitials({
                id: data.id,
                username: data.username,
                nombre: form.nombre || data.nombre,
                role: "asesor",
              })
            )}
          </div>
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setCropFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={photoMutation.isPending}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[13px] font-semibold text-[var(--pa-ink)] hover:bg-[var(--pa-bg)] disabled:opacity-50"
          >
            {photoMutation.isPending ? "Subiendo…" : "Cambiar foto"}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Nombre completo
          </span>
          <input
            value={form.nombre}
            onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
            className="w-full rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[14px]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Nombre preferido
          </span>
          <input
            value={form.nombrePreferido}
            onChange={(e) =>
              setForm((f) => ({ ...f, nombrePreferido: e.target.value }))
            }
            className="w-full rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[14px]"
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Correo (solo lectura)
          </span>
          <input
            value={data.email}
            readOnly
            className="w-full cursor-not-allowed rounded-lg border border-[var(--pa-border)] bg-[var(--pa-bg)] px-3 py-2 text-[14px] text-[var(--pa-muted)]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Teléfono
          </span>
          <input
            value={form.telefono}
            onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
            placeholder="300 123 4567"
            className="w-full rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[14px]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Instagram (también se usa para conectar el canal de Instagram)
          </span>
          <input
            value={form.instagramHandle}
            onChange={(e) =>
              setForm((f) => ({ ...f, instagramHandle: e.target.value }))
            }
            placeholder="@tuusuario"
            className="w-full rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[14px]"
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[12px] font-semibold text-[var(--pa-muted)]">
            Bio corta
          </span>
          <textarea
            value={form.bioCorta}
            onChange={(e) => setForm((f) => ({ ...f, bioCorta: e.target.value }))}
            rows={2}
            maxLength={160}
            className="w-full resize-none rounded-lg border border-[var(--pa-border)] bg-[var(--pa-surface)] px-3 py-2 text-[14px]"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={saveMutation.isPending}
        onClick={() => saveMutation.mutate()}
        className="rounded-lg bg-[var(--pa-navy)] px-4 py-2.5 text-[13px] font-bold text-white hover:opacity-95 disabled:opacity-50"
      >
        {saveMutation.isPending ? "Guardando…" : "Guardar perfil"}
      </button>

      <MetasDesempenoSection
        token={token}
        onFeedback={(message, type) =>
          type === "error" ? onError(message) : onSaved(message)
        }
      />
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-[var(--pa-accent)]" : "bg-[var(--pa-border)]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function WorkerInstallSection({ token }: { token?: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [expiraEnMinutos, setExpiraEnMinutos] = useState<number | null>(null);

  const statusQuery = useQuery({
    queryKey: ["worker-status"],
    queryFn: () => workerService.getStatus(token),
    refetchInterval: 15000,
  });

  const enrollMutation = useMutation({
    mutationFn: () => workerService.createEnrollCode(token),
    onSuccess: (data) => {
      setCode(data.code);
      setExpiraEnMinutos(data.expiraEnMinutos);
    },
  });

  // D9: con el requisito encendido hay que aceptar el soporte remoto antes de
  // generar el código (el backend responde 403 si no).
  const consentimientoQuery = useQuery({
    queryKey: CONSENTIMIENTO_QUERY_KEY,
    queryFn: () => soporteService.getConsentimiento(token),
  });
  const consentimiento = consentimientoQuery.data;
  const puedeInstalar =
    consentimiento?.estado === "aceptado" || consentimiento?.estado === "no_requerido";

  const status = statusQuery.data;
  const installerUrl = `${API_URL}/downloads/instalador-worker-marketplace-v10.exe`;

  return (
    <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--pa-border)] bg-[var(--pa-bg-alt)] p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-[var(--pa-ink)]">
          Worker de Marketplace en esta PC
        </p>
        {status?.configurado ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              status.conectado
                ? "bg-[var(--pa-success-bg)] text-[var(--pa-accent)]"
                : "bg-[var(--pa-warning-bg)] text-[var(--pa-warning-ink)]"
            }`}
          >
            {status.conectado ? "Activo" : "Sin actividad reciente"}
          </span>
        ) : null}
      </div>
      <p className="text-[11px] text-[var(--pa-muted)]">
        Marketplace necesita un programa corriendo en tu propia PC (usa tu
        sesión de Facebook e IP residencial). Genera un código, descarga el
        instalador y pégalo cuando te lo pida — el resto queda listo solo.
      </p>

      {consentimiento && !puedeInstalar ? (
        <p className="text-[11px] text-[var(--pa-warning-ink)]">
          Para instalar, primero acepta la autorización de soporte remoto (arriba, en
          esta misma pestaña).
        </p>
      ) : null}

      {code ? (
        <div className="space-y-2 rounded-lg border border-dashed border-[var(--pa-border)] bg-[var(--pa-bg)] p-3">
          <p className="text-[11px] text-[var(--pa-muted)]">
            Código de instalación (válido {expiraEnMinutos} min):
          </p>
          <p className="text-center font-mono text-[20px] font-bold tracking-[0.3em] text-[var(--pa-ink)]">
            {code}
          </p>
          <a
            href={installerUrl}
            className="block rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-center text-[12px] font-bold text-white"
          >
            Descargar instalador (Windows)
          </a>
        </div>
      ) : (
        <button
          type="button"
          disabled={enrollMutation.isPending || !puedeInstalar}
          title={puedeInstalar ? undefined : "Primero acepta la autorización de soporte remoto"}
          onClick={() => enrollMutation.mutate()}
          className="rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[12px] font-bold text-white disabled:opacity-60"
        >
          {status?.configurado ? "Generar código nuevo" : "Instalar en esta PC"}
        </button>
      )}
      {enrollMutation.isError ? (
        <p className="text-[11px] text-[var(--pa-danger)]">
          No se pudo generar el código. Intenta de nuevo.
        </p>
      ) : null}
    </div>
  );
}

function ChannelRow({
  connection,
  token,
  instagramHandle,
  onGoToProfile,
  onSaved,
  onError,
}: {
  connection: ChannelConnection;
  token?: string;
  instagramHandle: string;
  onGoToProfile: () => void;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const id = connection.channelId;
  const meta = CHANNEL_META[id];
  const isWasiSecundario = id === "wasi_secundario";
  const isWasiChannel = id === "wasi" || isWasiSecundario;
  // "WASI secundario" (onboarding Alvaro, 2026-12-26): el id de canal es
  // genérico a propósito — el nombre que lo distingue en pantalla ("WASI
  // Comercial Inmobiliaria") es el `accountName` que el propio asesor pone
  // al conectarlo. El backend hace fallback a `channel_id` cuando nunca se
  // puso uno (ver mapConnection) — por eso se descarta ese valor acá.
  const wasiSecundarioEmpresa =
    connection.accountName && connection.accountName !== id ? connection.accountName : null;
  const displayName = isWasiSecundario
    ? wasiSecundarioEmpresa
      ? `WASI ${wasiSecundarioEmpresa}`
      : "WASI secundario"
    : meta.name;
  const fbPerAgent = id === "facebook" && connection.marketplacePerAgentEnabled === true;
  // Facebook legacy (flag off): pool Andreina — "conectar" marca la fila lista.
  const [mode, setMode] = useState<"own" | "pool">(
    id === "facebook" && !fbPerAgent ? "pool" : "own",
  );
  const [wasiCompany, setWasiCompany] = useState("");
  const [wasiToken, setWasiToken] = useState("");
  const [wasiUser, setWasiUser] = useState("");
  const [empresaLabel, setEmpresaLabel] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [catalogToken, setCatalogToken] = useState("");
  const [instagramBusinessId, setInstagramBusinessId] = useState("");
  const [instagramToken, setInstagramToken] = useState("");
  const [driveParentFolder, setDriveParentFolder] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [fbConnectPending, setFbConnectPending] = useState(false);

  const fbConnectMutation = useMutation({
    mutationFn: () => facebookConnectService.trigger(token),
    onSuccess: (data) => {
      setFbConnectPending(Boolean(data.pendiente));
      onSaved(data.message);
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo conectar Facebook");
    },
  });

  // Entrega Drive con la cuenta de Google propia (solo asesores
  // independientes; el backend decide con `driveConexionDisponible`).
  const drivePropia = id === "entrega" && Boolean(connection.credentials?.driveCuentaPropia);
  const driveReconectar = drivePropia && Boolean(connection.credentials?.driveReconectar);
  const driveDisponible = id === "entrega" && Boolean(connection.credentials?.driveConexionDisponible);
  const driveInactiva = id === "entrega" && Boolean(connection.credentials?.driveCuentaInactiva);

  const driveConectarMutation = useMutation({
    mutationFn: () => googleDriveService.conectar(token),
    onSuccess: (data) => {
      // Google pide la cuenta y el permiso; al terminar vuelve a
      // /settings?drive=ok|error|cancelado (lo lee SettingsPage).
      window.location.href = data.url;
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo iniciar la conexión con Google Drive");
    },
  });

  const driveDesconectarMutation = useMutation({
    mutationFn: () => googleDriveService.desconectar(token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["channel-connections"] });
      onSaved("Google Drive desconectado. Tus carpetas siguen en tu Drive.");
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo desconectar Google Drive");
    },
  });

  useEffect(() => {
    if (id !== "facebook" || !fbConnectPending) return;
    const poll = setInterval(async () => {
      try {
        const data = await facebookConnectService.getStatus(token);
        if (data.estado === "completado") {
          setFbConnectPending(false);
          void queryClient.invalidateQueries({ queryKey: ["channel-connections"] });
          onSaved("Facebook Marketplace conectado");
        } else if (data.estado === "error") {
          setFbConnectPending(false);
          onError(data.mensaje ?? "No se pudo completar el inicio de sesión en Facebook");
        }
      } catch {
        /* ignore poll errors */
      }
    }, 3000);
    return () => clearInterval(poll);
  }, [fbConnectPending, id, onError, onSaved, queryClient, token]);

  const patchMutation = useMutation({
    mutationFn: (body: Parameters<typeof channelsService.patch>[1]) =>
      channelsService.patch(id, body, token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["channel-connections"] });
      onSaved(`${displayName} actualizado`);
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "No se pudo actualizar el canal");
    },
  });

  const statusLabel =
    connection.status === "connected"
      ? "Conectado"
      : connection.status === "unavailable"
        ? "No disponible"
        : "Sin conectar";

  const statusClass =
    connection.status === "connected"
      ? "bg-[var(--pa-success-bg)] text-[var(--pa-accent)]"
      : connection.status === "unavailable"
        ? "bg-[var(--pa-bg-alt)] text-[var(--pa-faint)]"
        : "bg-[var(--pa-warning-bg)] text-[var(--pa-warning-ink)]";

  // Solo lo usa Facebook (Marketplace no tiene credenciales propias — "Guardar
  // conexión" ahí solo marca la fila como lista, mode "pool").
  const connectPool = () => {
    patchMutation.mutate({ status: "connected", mode: "pool" });
  };

  // "Editar" (own ya conectado) y "Conectar con mis datos" (sin conectar o
  // heredado de la cuenta compartida) abren el mismo panel, precargado con
  // lo que haya guardado —
  // el token NUNCA se precarga (el backend tampoco lo devuelve): se deja en
  // blanco y, si el asesor no escribe uno nuevo, el backend conserva el
  // actual (mismo criterio que Stripe/Twilio: nunca se re-muestra un secreto
  // ya guardado, solo se reemplaza si se pega uno nuevo).
  const openEditPanel = () => {
    setMode("own");
    setWasiCompany(connection.credentials?.wasiIdCompany ?? "");
    setWasiUser(connection.credentials?.wasiIdUser ?? "");
    setEmpresaLabel(wasiSecundarioEmpresa ?? "");
    setCatalogId(connection.credentials?.catalogId ?? "");
    setInstagramBusinessId(connection.credentials?.instagramBusinessId ?? "");
    setDriveParentFolder(
      connection.credentials?.driveParentFolderUrl ??
        connection.credentials?.driveParentFolderId ??
        "",
    );
    setWasiToken("");
    setCatalogToken("");
    setInstagramToken("");
    setExpanded(true);
  };

  const connectOwn = () => {
    if (id === "instagram" && !instagramHandle.trim()) {
      onError("Agrega tu Instagram en la pestaña Perfil antes de conectar este canal");
      return;
    }
    if (id === "instagram" && !instagramBusinessId.trim()) {
      onError("Indica el ID de cuenta Business de Instagram");
      return;
    }
    if (id === "instagram" && !instagramToken.trim() && !connection.credentials?.instagramTokenLast4) {
      onError("Indica el token de acceso de Meta para Instagram");
      return;
    }
    if (id === "whatsapp" && !catalogToken.trim() && !connection.credentials?.catalogTokenLast4) {
      onError("Indica el token de acceso de Meta para el catálogo");
      return;
    }
    if (isWasiSecundario && !empresaLabel.trim()) {
      onError("Indica el nombre de la empresa para diferenciar esta cuenta WASI");
      return;
    }
    const credentials: NonNullable<Parameters<typeof channelsService.patch>[1]["credentials"]> =
      {};
    if (isWasiChannel) {
      credentials.wasiIdCompany = wasiCompany || null;
      credentials.wasiToken = wasiToken || null;
      credentials.wasiIdUser = wasiUser || null;
    } else if (id === "instagram") {
      credentials.instagramAccount = instagramHandle.trim() || null;
      credentials.instagramBusinessId = instagramBusinessId || null;
      credentials.instagramToken = instagramToken || null;
    } else if (id === "whatsapp") {
      credentials.catalogId = catalogId || null;
      credentials.catalogToken = catalogToken || null;
    }
    patchMutation.mutate({
      status: "connected",
      mode: "own",
      credentials,
      ...(isWasiSecundario ? { accountName: empresaLabel.trim() } : null),
    });
  };

  const connectEntrega = () => {
    if (!driveParentFolder.trim()) {
      onError("Indica el link o ID de la carpeta padre en Google Drive");
      return;
    }
    patchMutation.mutate({
      status: "connected",
      mode: "own",
      credentials: { driveParentFolderId: driveParentFolder.trim() },
    });
  };

  const disconnect = () => {
    patchMutation.mutate({ status: "not_connected" });
    setExpanded(false);
  };

  const canConfigure = id !== "web" && connection.status !== "unavailable";
  const isEntrega = id === "entrega";

  // Confirmación de que hay un token guardado, sin exponerlo (mismo patrón
  // que Stripe/GitHub: últimos 4 caracteres). Solo aplica en modo own.
  const tokenLast4 =
    isWasiChannel
      ? connection.credentials?.wasiTokenLast4
      : id === "instagram"
        ? connection.credentials?.instagramTokenLast4
        : id === "whatsapp"
          ? connection.credentials?.catalogTokenLast4
          : null;
  const showTokenBadge =
    connection.status === "connected" && connection.mode === "own" && tokenLast4;

  // Facebook (pool) siempre tiene "algo" para prender — no pide credenciales
  // propias. Entrega usa la carpeta guardada. Los demás necesitan un token
  // ya guardado (persiste tras desconectar, ver fix 2026-08-29) para poder
  // prenderse de nuevo sin reabrir el panel.
  const hasSavedSetup =
    (id === "facebook" && !fbPerAgent) ||
    (isEntrega ? Boolean(connection.credentials?.driveParentFolderId) : Boolean(tokenLast4));

  // El interruptor es el control principal para excluir/incluir el canal de
  // Canales/Estado en Publicación (pedido de Cristhian, 2026-08-29) — sin
  // pisar la configuración guardada. Apagar siempre desconecta. Prender:
  // si ya hay algo guardado, reconecta directo (sin reabrir el panel); si
  // nunca se configuró nada, no hay con qué prender — abre el panel para
  // cargar credenciales por primera vez.
  const handleToggle = (next: boolean) => {
    if (!next) {
      disconnect();
      return;
    }
    if (id === "facebook") {
      if (fbPerAgent) {
        fbConnectMutation.mutate();
      } else {
        connectPool();
      }
      return;
    }
    if (hasSavedSetup) {
      patchMutation.mutate({ status: "connected", mode: connection.mode ?? "own" });
      return;
    }
    openEditPanel();
  };

  return (
    <div className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <ChannelLogo channelId={id} size={36} />
          <div>
            <p className="text-[14px] font-bold text-[var(--pa-ink)]">{displayName}</p>
            {meta.subtitle ? (
              <p className="text-[12px] text-[var(--pa-muted)]">{meta.subtitle}</p>
            ) : null}
            {isWasiSecundario ? null : (
              <p className="mt-0.5 text-[12px] text-[var(--pa-muted)]">
                {connection.accountName}
              </p>
            )}
            {showTokenBadge ? (
              <p className="mt-0.5 text-[11px] text-[var(--pa-muted)]">
                Token: <span className="font-mono">····{tokenLast4}</span>
              </p>
            ) : null}
            {drivePropia && !driveReconectar && connection.credentials?.driveParentFolderUrl ? (
              <p className="mt-0.5 text-[11px] text-[var(--pa-muted)]">
                Tus fichas se guardan en{" "}
                <a
                  href={connection.credentials.driveParentFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[var(--pa-navy)] underline"
                >
                  Inventario de Propiedades
                </a>{" "}
                de tu Google Drive.
              </p>
            ) : null}
            {driveInactiva ? (
              <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
                Tu Google Drive propio quedó guardado pero no se usa: ahora eres parte de un
                equipo y tus fichas se entregan con la cuenta del equipo. Puedes desconectarlo.
              </p>
            ) : null}
            {connection.issue ? (
              <p className="mt-1 text-[12px] text-[var(--pa-warning-ink)]">
                {connection.issue}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusClass}`}
          >
            {statusLabel}
          </span>
          {canConfigure ? (
            <ToggleSwitch
              checked={connection.status === "connected"}
              onChange={handleToggle}
              disabled={patchMutation.isPending}
              label={`${connection.status === "connected" ? "Desconectar" : "Conectar"} ${displayName}`}
            />
          ) : null}
        </div>
      </div>

      {canConfigure ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {fbPerAgent ? (
            <>
              <button
                type="button"
                disabled={fbConnectMutation.isPending || fbConnectPending}
                onClick={() => fbConnectMutation.mutate()}
                className="rounded-lg bg-[#1877F2] px-4 py-2 text-[12px] font-bold text-white disabled:opacity-60"
              >
                {connection.status === "connected"
                  ? "Reconectar con Facebook"
                  : "Conectar con Facebook"}
              </button>
              {fbConnectPending ? (
                <span className="self-center text-[11px] text-[var(--pa-muted)]">
                  Esperando login en la PC…
                </span>
              ) : null}
            </>
          ) : null}
          {driveDisponible || drivePropia || driveInactiva ? (
            <>
              {(!drivePropia && !driveInactiva) || driveReconectar ? (
                <button
                  type="button"
                  disabled={driveConectarMutation.isPending}
                  onClick={() => driveConectarMutation.mutate()}
                  className="rounded-lg bg-[var(--pa-navy)] px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-60"
                >
                  {driveReconectar ? "Reconectar mi Google Drive" : "Conectar mi Google Drive"}
                </button>
              ) : null}
              {drivePropia || driveInactiva ? (
                <button
                  type="button"
                  disabled={driveDesconectarMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        "¿Desconectar tu Google Drive? Tus fichas dejarán de publicarse ahí. Las carpetas ya creadas se quedan en tu Drive.",
                      )
                    ) {
                      driveDesconectarMutation.mutate();
                    }
                  }}
                  className="rounded-lg border border-[var(--pa-border)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-muted)] disabled:opacity-60"
                >
                  Desconectar mi Google Drive
                </button>
              ) : null}
            </>
          ) : null}
          {id !== "facebook" && !drivePropia &&
            (connection.status !== "connected" ? (
              <>
                <button
                  type="button"
                  onClick={() => (expanded ? setExpanded(false) : openEditPanel())}
                  className="rounded-lg border border-[var(--pa-navy)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-navy)]"
                >
                  {expanded
                    ? "Ocultar"
                    : isEntrega
                      ? "Configurar carpeta"
                      : "Conectar con mis datos"}
                </button>
              </>
            ) : (
              <>
                {!isEntrega ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (expanded) {
                        setExpanded(false);
                      } else {
                        openEditPanel();
                      }
                    }}
                    className="rounded-lg border border-[var(--pa-navy)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-navy)]"
                  >
                    {expanded
                      ? "Ocultar"
                      : connection.mode === "own"
                        ? "Editar"
                        : "Conectar con mis datos"}
                  </button>
                ) : null}
                {isEntrega ? (
                  <button
                    type="button"
                    onClick={() => (expanded ? setExpanded(false) : openEditPanel())}
                    className="rounded-lg border border-[var(--pa-navy)] px-3 py-1.5 text-[12px] font-semibold text-[var(--pa-navy)]"
                  >
                    {expanded ? "Ocultar" : "Editar carpeta padre"}
                  </button>
                ) : null}
              </>
            ))}
        </div>
      ) : null}

      {id === "facebook" && fbPerAgent ? <WorkerInstallSection token={token} /> : null}

      {expanded && canConfigure ? (
        <div className="mt-4 space-y-3 border-t border-[var(--pa-border)] pt-4">
          {isWasiChannel && mode === "own" ? (
            <div className="space-y-1.5">
              {isWasiSecundario ? (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    Nombre de la empresa
                  </span>
                  <input
                    placeholder="Ej: Comercial Inmobiliaria"
                    value={empresaLabel}
                    onChange={(e) => setEmpresaLabel(e.target.value)}
                    name="wasi-secundario-empresa"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                  />
                  <span className="mt-1 block text-[11px] text-[var(--pa-muted)]">
                    Así se va a distinguir esta cuenta de tu WASI principal.
                  </span>
                </label>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    ID company
                  </span>
                  <input
                    placeholder="Ej: 25696111"
                    value={wasiCompany}
                    onChange={(e) => setWasiCompany(e.target.value)}
                    name="wasi-id-company"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    Token
                  </span>
                  <PasswordInput
                    value={wasiToken}
                    onChange={setWasiToken}
                    placeholder={
                      connection.status === "connected" && connection.mode === "own"
                        ? "Dejar vacío para no cambiarlo"
                        : ""
                    }
                    autoComplete="new-password"
                    name="wasi-token"
                    inputClassName="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 pr-8 text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    ID user
                  </span>
                  <input
                    placeholder="Ej: 259967"
                    value={wasiUser}
                    onChange={(e) => setWasiUser(e.target.value)}
                    name="wasi-id-user"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                  />
                </label>
              </div>
              {connection.status === "connected" && connection.mode === "own" ? (
                <p className="text-[11px] text-[var(--pa-muted)]">
                  El token ya guardado no se muestra por seguridad. Déjalo vacío para
                  conservarlo, o pega uno nuevo para reemplazarlo.
                </p>
              ) : null}
            </div>
          ) : null}

          {id === "instagram" && mode === "own" ? (
            <div className="space-y-2">
              {instagramHandle.trim() ? (
                <p className="text-[13px] text-[var(--pa-muted)]">
                  Se usará tu Instagram de perfil:{" "}
                  <span className="font-semibold text-[var(--pa-ink)]">{instagramHandle}</span>
                  {" · "}
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="font-semibold text-[var(--pa-navy)] underline underline-offset-2"
                  >
                    cambiarlo en Perfil
                  </button>
                </p>
              ) : (
                <p className="text-[13px] text-[var(--pa-warning-ink)]">
                  No tienes Instagram en tu perfil.{" "}
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="font-semibold underline underline-offset-2"
                  >
                    Agrégalo en Perfil
                  </button>{" "}
                  para conectar este canal.
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    ID de cuenta Business
                  </span>
                  <input
                    placeholder="Ej: 17841400958506775"
                    value={instagramBusinessId}
                    onChange={(e) => setInstagramBusinessId(e.target.value)}
                    name="instagram-business-id"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    Token de acceso Meta
                  </span>
                  <PasswordInput
                    value={instagramToken}
                    onChange={setInstagramToken}
                    placeholder={
                      connection.status === "connected" && connection.mode === "own"
                        ? "Dejar vacío para no cambiarlo"
                        : ""
                    }
                    autoComplete="new-password"
                    name="instagram-token"
                    inputClassName="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 pr-8 text-[13px]"
                  />
                </label>
              </div>
              {connection.status === "connected" && connection.mode === "own" ? (
                <p className="text-[11px] text-[var(--pa-muted)]">
                  El token ya guardado no se muestra por seguridad. Déjalo vacío para
                  conservarlo, o pega uno nuevo para reemplazarlo.
                </p>
              ) : null}
            </div>
          ) : null}

          {id === "whatsapp" && mode === "own" ? (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    ID catálogo Meta
                  </span>
                  <input
                    placeholder="Ej: 1568921391356201"
                    value={catalogId}
                    onChange={(e) => setCatalogId(e.target.value)}
                    name="whatsapp-catalog-id"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                    Token de acceso Meta
                  </span>
                  <PasswordInput
                    value={catalogToken}
                    onChange={setCatalogToken}
                    placeholder={
                      connection.status === "connected" && connection.mode === "own"
                        ? "Dejar vacío para no cambiarlo"
                        : ""
                    }
                    autoComplete="new-password"
                    name="whatsapp-catalog-token"
                    inputClassName="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 pr-8 text-[13px]"
                  />
                </label>
              </div>
              {connection.status === "connected" && connection.mode === "own" ? (
                <p className="text-[11px] text-[var(--pa-muted)]">
                  El token ya guardado no se muestra por seguridad. Déjalo vacío para
                  conservarlo, o pega uno nuevo para reemplazarlo.
                </p>
              ) : null}
            </div>
          ) : null}

          {id === "facebook" && fbPerAgent ? (
            <div className="space-y-3">
              <p className="text-[12px] text-[var(--pa-muted)]">
                Marketplace publica desde tu cuenta de Facebook. Al conectar, se abrirá
                un navegador en la PC configurada para ti — inicia sesión ahí cuando
                aparezca (tienes unos minutos).
              </p>
              <button
                type="button"
                disabled={fbConnectMutation.isPending || fbConnectPending}
                onClick={() => fbConnectMutation.mutate()}
                className="rounded-lg bg-[#1877F2] px-4 py-2 text-[12px] font-bold text-white disabled:opacity-60"
              >
                {connection.status === "connected"
                  ? "Reconectar con Facebook"
                  : "Conectar con Facebook"}
              </button>
              {fbConnectPending ? (
                <p className="text-[11px] text-[var(--pa-muted)]">
                  Esperando inicio de sesión en la PC…
                </p>
              ) : null}
            </div>
          ) : null}

          {id === "entrega" ? (
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[var(--pa-muted)]">
                  Carpeta padre (link o ID)
                </span>
                <input
                  value={driveParentFolder}
                  onChange={(e) => setDriveParentFolder(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/…"
                  className="w-full rounded-lg border border-[var(--pa-border)] px-2 py-1.5 text-[13px]"
                />
              </label>
              <p className="text-[11px] text-[var(--pa-muted)]">
                Los archivos se guardan en la cuenta de Google Drive conectada
                al backend (configurada en el VPS). Esta carpeta define dónde
                queda todo organizado — se creará{" "}
                <strong>Captaciones_Proinversores</strong> automáticamente
                dentro de ella.
              </p>
            </div>
          ) : null}

          <button
            type="button"
            disabled={patchMutation.isPending}
            onClick={() => {
              if (id === "entrega") connectEntrega();
              else if (mode === "pool") connectPool();
              else connectOwn();
            }}
            className="rounded-lg bg-[var(--pa-navy)] px-3 py-2 text-[12px] font-bold text-white"
          >
            {connection.status === "connected" ? "Actualizar conexión" : "Guardar conexión"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ChannelsTab({
  token,
  onGoToProfile,
  onSaved,
  onError,
}: {
  token?: string;
  onGoToProfile: () => void;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["channel-connections"],
    queryFn: () => channelsService.list(token),
  });
  // Mismo query key que ProfileTab — React Query lo cachea/comparte, así que
  // entrar directo a la pestaña Canales no duplica el fetch de perfil.
  const { data: profile } = useQuery({
    queryKey: ["agent-profile"],
    queryFn: () => profileService.get(token),
  });
  const instagramHandle = profile?.instagramHandle ?? "";
  const { data: consentimiento } = useQuery({
    queryKey: CONSENTIMIENTO_QUERY_KEY,
    queryFn: () => soporteService.getConsentimiento(token),
  });

  if (isLoading) {
    return <p className="text-[13px] text-[var(--pa-muted)]">Cargando canales…</p>;
  }
  if (isError) {
    return (
      <p className="text-[13px] text-[var(--pa-danger)]">
        No se pudieron cargar los canales.
      </p>
    );
  }

  const byId = new Map((data ?? []).map((c) => [c.channelId, c]));
  const conectados = (data ?? []).filter((c) => c.status === "connected").length;

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[var(--pa-muted)]">
        Conecta solo los canales que usarás al publicar. Por defecto todos están
        apagados hasta que los actives.
      </p>
      {conectados === 0 ? (
        <div className="rounded-xl border border-[var(--pa-warning-ink)]/30 bg-[var(--pa-warning-bg)] px-4 py-3 text-[13px] text-[var(--pa-warning-ink)]">
          Todavía no tienes ningún canal conectado — no vas a poder publicar
          hasta que conectes al menos uno. Recomendado: conecta{" "}
          <strong>WASI</strong> con tus propias credenciales.
        </div>
      ) : null}
      {consentimiento ? (
        <ConsentimientoSoporteBox consentimiento={consentimiento} token={token} />
      ) : null}
      {CHANNEL_ORDER.map((id: ChannelId) => {
        const conn = byId.get(id);
        if (!conn) return null;
        return (
          <ChannelRow
            key={id}
            connection={conn}
            token={token}
            instagramHandle={instagramHandle}
            onGoToProfile={onGoToProfile}
            onSaved={onSaved}
            onError={onError}
          />
        );
      })}
      <NumerosExcluidos token={token} />
    </div>
  );
}

export default function SettingsPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<Tab>("perfil");
  // El aviso del soporte remoto enlaza a /settings#soporte (pestaña Canales).
  useEffect(() => {
    if (window.location.hash === "#soporte") setTab("canales");
  }, []);
  const [toast, setToast] = useState<{ message: string; type?: "error" } | null>(
    null,
  );
  // Vuelta de Google al conectar Google Drive (Entrega con cuenta propia):
  // /settings?drive=ok|error|cancelado[&detalle=...]. Se muestra el aviso y se
  // limpia la URL para que recargar no lo repita.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const drive = params.get("drive");
    if (!drive) return;
    setTab("canales");
    if (drive === "ok") {
      setToast({ message: "Google Drive conectado. Tus fichas se publicarán en tu Drive." });
    } else if (drive === "cancelado") {
      setToast({ message: "Cancelaste la conexión con Google Drive.", type: "error" });
    } else {
      setToast({
        message: params.get("detalle") || "No se pudo conectar Google Drive.",
        type: "error",
      });
    }
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
  }, []);

  return (
    <div className="w-full">
      <header className="mb-6">
        <h1 className="text-[22px] font-extrabold text-[var(--pa-ink)]">
          Configuración
        </h1>
        <p className="mt-1 text-[13px] text-[var(--pa-muted)]">
          Tu perfil y las conexiones de publicación por canal.
        </p>
      </header>

      <div className="mb-6 flex gap-1 rounded-xl border border-[var(--pa-border)] bg-[var(--pa-bg)] p-1 w-fit">
        {(
          [
            ["perfil", "Perfil"],
            ["canales", "Canales"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors ${
              tab === id
                ? "bg-[var(--pa-surface)] text-[var(--pa-ink)] shadow-sm"
                : "text-[var(--pa-muted)] hover:text-[var(--pa-ink)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="max-w-4xl">
        {tab === "perfil" ? (
          <ProfileTab
            token={token ?? undefined}
            onSaved={(message) => setToast({ message })}
            onError={(message) => setToast({ message, type: "error" })}
          />
        ) : (
          <ChannelsTab
            token={token ?? undefined}
            onGoToProfile={() => setTab("perfil")}
            onSaved={(message) => setToast({ message })}
            onError={(message) => setToast({ message, type: "error" })}
          />
        )}
      </div>

      {toast ? (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}
