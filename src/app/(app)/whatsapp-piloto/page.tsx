"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useAuth } from "@/features/auth/AuthProvider";
import { whatsappPilotoService, type MetricasPiloto } from "@/services/http/whatsappPiloto";

/** Tablero del piloto del asistente de WhatsApp (épica 071): cuántos
 * compradores nuevos escribieron, qué hizo el bot con ellos y cuántos
 * pasaron a cliente. Los chats que llegaron en el historial al conectar el
 * número no cuentan como nuevos. */

// Serie única validada (dataviz, paleta de referencia: azul, modo claro).
const COLOR_DATOS = "#257de0";
const RANGOS = [7, 30, 90] as const;

const MOTIVOS: Record<string, string> = {
  perfil_completo: "Terminó las preguntas",
  asesor_intervino: "El asesor escribió",
  pidio_persona: "Pidió una persona",
  tema_complejo: "Tema para el asesor",
  no_entiende: "No entendió el nombre",
  adjunto: "Mandó foto o documento",
  excluido: "Número excluido",
};

const CANALES: Record<string, string> = {
  facebook: "Facebook",
  mercadolibre: "MercadoLibre",
  ciencuadras: "Ciencuadras",
  metrocuadrado: "Metrocuadrado",
  referido: "Un conocido",
  otro: "Otro",
  sin_respuesta: "No respondió",
};

function porcentaje(parte: number, total: number): string {
  return total > 0 ? `${Math.round((parte / total) * 100)}%` : "—";
}

/** Días seguidos (con 0 donde no hubo conversaciones), en hora de Bogotá. */
function diasDelRango(dias: number, serie: MetricasPiloto["serie"]) {
  const porDia = new Map(serie.map((d) => [d.dia, d]));
  const hoy = new Date(Date.now() - 5 * 3600 * 1000);
  return Array.from({ length: dias }, (_, i) => {
    const d = new Date(hoy);
    d.setUTCDate(hoy.getUTCDate() - (dias - 1 - i));
    const clave = d.toISOString().slice(0, 10);
    return porDia.get(clave) ?? { dia: clave, nuevas: 0, bot: 0 };
  });
}

function fechaCorta(dia: string): string {
  const [, m, d] = dia.split("-");
  return `${Number(d)}/${Number(m)}`;
}

function Tile({ titulo, valor, detalle }: { titulo: string; valor: string | number; detalle?: string }) {
  return (
    <div className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-4">
      <p className="text-[12px] font-semibold text-[var(--pa-muted)]">{titulo}</p>
      <p className="mt-1 text-[26px] font-extrabold leading-none text-[var(--pa-ink)]">{valor}</p>
      {detalle ? <p className="mt-1.5 text-[11.5px] text-[var(--pa-muted)]">{detalle}</p> : null}
    </div>
  );
}

function Barras({ dias, serie }: { dias: number; serie: MetricasPiloto["serie"] }) {
  const datos = useMemo(() => diasDelRango(dias, serie), [dias, serie]);
  const max = Math.max(1, ...datos.map((d) => d.nuevas));
  const [foco, setFoco] = useState<number | null>(null);
  const enFoco = foco !== null ? datos[foco] : null;
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[var(--pa-ink)]">Conversaciones nuevas por día</h2>
        <p className="text-[12px] text-[var(--pa-muted)]" aria-live="polite">
          {enFoco
            ? `${fechaCorta(enFoco.dia)}: ${enFoco.nuevas} nuevas · ${enFoco.bot} con el bot`
            : "Pasa el mouse por una barra para ver el detalle"}
        </p>
      </div>
      <div className="relative mt-4 h-40">
        <span className="absolute left-0 top-0 text-[10px] text-[var(--pa-muted)]">{max}</span>
        <div className="absolute inset-x-0 top-2 border-t border-dashed border-[var(--pa-border)]" />
        <div className="absolute inset-x-0 bottom-0 border-t border-[var(--pa-border)]" />
        <div className="absolute inset-x-6 bottom-0 top-2 flex items-end gap-[2px]">
          {datos.map((d, i) => (
            <button
              key={d.dia}
              type="button"
              aria-label={`${fechaCorta(d.dia)}: ${d.nuevas} nuevas, ${d.bot} con el bot`}
              onMouseEnter={() => setFoco(i)}
              onMouseLeave={() => setFoco(null)}
              onFocus={() => setFoco(i)}
              onBlur={() => setFoco(null)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className="block w-full rounded-t-[4px]"
                style={{
                  height: d.nuevas ? `${Math.max(3, (d.nuevas / max) * 100)}%` : "0%",
                  background: COLOR_DATOS,
                  opacity: foco === null || foco === i ? 1 : 0.45,
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between px-6 text-[10px] text-[var(--pa-muted)]">
        <span>{fechaCorta(datos[0].dia)}</span>
        <span>{fechaCorta(datos[datos.length - 1].dia)}</span>
      </div>
      <details className="mt-3 text-[12px] text-[var(--pa-ink)]">
        <summary className="cursor-pointer text-[var(--pa-muted)]">Ver como tabla</summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <thead className="text-[var(--pa-muted)]">
            <tr>
              <th className="py-1 font-semibold">Día</th>
              <th className="py-1 font-semibold">Nuevas</th>
              <th className="py-1 font-semibold">Con el bot</th>
            </tr>
          </thead>
          <tbody>
            {datos
              .filter((d) => d.nuevas > 0)
              .map((d) => (
                <tr key={d.dia} className="border-t border-[var(--pa-border)]">
                  <td className="py-1">{fechaCorta(d.dia)}</td>
                  <td className="py-1">{d.nuevas}</td>
                  <td className="py-1">{d.bot}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Desglose({
  titulo,
  datos,
  nombres,
  vacio,
}: {
  titulo: string;
  datos: Record<string, number>;
  nombres: Record<string, string>;
  vacio: string;
}) {
  const filas = Object.entries(datos);
  const max = Math.max(1, ...filas.map(([, v]) => v));
  return (
    <section className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5">
      <h2 className="text-[15px] font-bold text-[var(--pa-ink)]">{titulo}</h2>
      {filas.length === 0 ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">{vacio}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {filas.map(([clave, valor]) => (
            <li key={clave}>
              <div className="flex justify-between text-[12px] text-[var(--pa-ink)]">
                <span>{nombres[clave] ?? clave}</span>
                <span className="font-semibold">{valor}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-[var(--pa-bg)]">
                <div
                  className="h-2 rounded-full"
                  style={{ width: `${(valor / max) * 100}%`, background: COLOR_DATOS }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function WhatsAppPilotoPage() {
  const { token } = useAuth();
  const [dias, setDias] = useState<(typeof RANGOS)[number]>(30);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["whatsapp-piloto", dias],
    queryFn: () => whatsappPilotoService.metricas(dias, token ?? undefined),
    enabled: Boolean(token),
    refetchInterval: 60_000,
  });

  return (
    <div className="w-full max-w-5xl">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold text-[var(--pa-ink)]">WhatsApp · Piloto</h1>
          <p className="mt-1 text-[13px] text-[var(--pa-muted)]">
            Cómo le va al asistente con los compradores nuevos. No cuenta los chats que llegaron en el historial al
            conectar el número.
          </p>
        </div>
        <div className="flex rounded-[10px] bg-[var(--pa-bg)] p-[3px]" role="group" aria-label="Rango de días">
          {RANGOS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={dias === r}
              onClick={() => setDias(r)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${
                dias === r ? "bg-white text-[var(--pa-ink)] shadow-sm" : "text-[var(--pa-muted)]"
              }`}
            >
              {r} días
            </button>
          ))}
        </div>
      </header>

      {isLoading || !data ? (
        <p className="text-[13px] text-[var(--pa-muted)]">{isError ? "No se pudo cargar el tablero." : "Cargando…"}</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Tile
              titulo="Conversaciones nuevas"
              valor={data.nuevas}
              detalle={`${data.empezo_comprador} escribió el comprador · ${data.empezo_asesor} el asesor`}
            />
            <Tile
              titulo="Atendidas por el bot"
              valor={data.bot_atendio}
              detalle={`${porcentaje(data.bot_atendio, data.empezo_comprador)} de las que escribió el comprador`}
            />
            <Tile
              titulo="Completaron las preguntas"
              valor={data.bot_completo}
              detalle={`${porcentaje(data.bot_completo, data.bot_atendio)} de las atendidas · ${data.bot_activas} en curso`}
            />
            <Tile
              titulo="Pasaron a cliente"
              valor={data.calificados}
              detalle={`${porcentaje(data.calificados, data.nuevas)} de las nuevas`}
            />
            <Tile titulo="Por confirmar" valor={data.por_confirmar} detalle="Pendientes del asesor (hoy)" />
          </div>

          <Barras dias={data.dias} serie={data.serie} />

          <div className="grid gap-5 md:grid-cols-2">
            <Desglose
              titulo="Por qué se calló el bot"
              datos={data.pausas}
              nombres={MOTIVOS}
              vacio="El bot todavía no atendió a nadie en este rango."
            />
            <Desglose
              titulo="Dónde vieron la propiedad"
              datos={data.canal_origen}
              nombres={CANALES}
              vacio="Todavía no hay respuestas a esa pregunta."
            />
          </div>

          {data.del_historial ? (
            <p className="text-[12px] text-[var(--pa-muted)]">
              Además llegaron {data.del_historial} chats del historial al conectar el número (no cuentan arriba).
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
