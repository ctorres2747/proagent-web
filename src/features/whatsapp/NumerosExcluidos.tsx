"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { whatsappExclusionesService } from "@/services/http/whatsappExclusiones";

/** "Números excluidos" de WhatsApp (épica 071, fase 6), en Configuración →
 * Canales. Cada asesor maneja su propia lista: el asistente nunca les escribe
 * y no entran a Prospectos. Solo aparece si el asesor tiene un número de
 * WhatsApp conectado a ProAgent. */

const QUERY_KEY = ["whatsapp-exclusiones-propias"];

const inputClass =
  "w-full rounded-lg border border-[var(--pa-border)] bg-white px-3 py-2 text-[13px] text-[var(--pa-ink)] focus:border-[var(--pa-navy)] focus:outline-none";
const labelClass = "mb-1 block text-[12px] font-semibold text-[var(--pa-ink)]";

function digitos(numero: string): string {
  return numero.replace(/\D/g, "");
}

export function NumerosExcluidos({ token }: { token?: string }) {
  const queryClient = useQueryClient();
  const [numero, setNumero] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lista = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => whatsappExclusionesService.listar(token),
    retry: false,
  });
  const refrescar = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  const agregar = useMutation({
    mutationFn: () => whatsappExclusionesService.agregar(numero, motivo, token),
    onMutate: () => setError(null),
    onSuccess: () => {
      setNumero("");
      setMotivo("");
      void refrescar();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "No se pudo agregar el número"),
  });
  const quitar = useMutation({
    mutationFn: (id: number) => whatsappExclusionesService.quitar(id, token),
    onMutate: () => setError(null),
    onSuccess: () => void refrescar(),
    onError: (e) => setError(e instanceof Error ? e.message : "No se pudo quitar el número"),
  });

  // Sin número de WhatsApp (o con el backend viejo / modo demo) no se muestra.
  if (!lista.data?.tiene_numero) return null;
  const exclusiones = lista.data.exclusiones;

  return (
    <section
      id="whatsapp-excluidos"
      className="rounded-xl border border-[var(--pa-border)] bg-[var(--pa-surface)] p-5"
    >
      <h2 className="text-[15px] font-bold text-[var(--pa-ink)]">WhatsApp: números excluidos</h2>
      <p className="mt-1 text-[12px] text-[var(--pa-muted)]">
        Familia, colegas, proveedores: el asistente nunca les escribe y no entran a Prospectos. Los
        contactos guardados en tu celular ya quedan fuera solos; agrega aquí los que no tengas guardados.
      </p>
      <form
        className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (digitos(numero).length < 7) {
            setError("Escribe el número completo, por ejemplo 300 123 4567");
            return;
          }
          agregar.mutate();
        }}
      >
        <div>
          <label htmlFor="wa-excluido-numero" className={labelClass}>
            Número
          </label>
          <input
            id="wa-excluido-numero"
            className={inputClass}
            inputMode="tel"
            placeholder="300 123 4567"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="wa-excluido-motivo" className={labelClass}>
            Quién es (opcional)
          </label>
          <input
            id="wa-excluido-motivo"
            className={inputClass}
            placeholder="Colega, familia…"
            maxLength={200}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
        <button
          type="submit"
          disabled={agregar.isPending}
          className="rounded-lg bg-[var(--pa-navy)] px-4 py-2 text-[13px] font-bold text-white hover:bg-[var(--pa-navy-hover)] disabled:opacity-60"
        >
          {agregar.isPending ? "Agregando…" : "Excluir"}
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-[12px] text-[var(--pa-danger)]">
          {error}
        </p>
      ) : null}
      {exclusiones.length === 0 ? (
        <p className="mt-3 text-[12px] text-[var(--pa-muted)]">Todavía no has excluido ningún número.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--pa-border)]">
          {exclusiones.map((ex) => (
            <li key={ex.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
              <span className="text-[var(--pa-ink)]">
                +{ex.telefono}
                {ex.motivo ? <span className="text-[var(--pa-muted)]"> · {ex.motivo}</span> : null}
              </span>
              <button
                type="button"
                disabled={quitar.isPending}
                className="text-[12px] font-semibold text-[var(--pa-danger)] disabled:opacity-60"
                onClick={() => quitar.mutate(ex.id)}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
