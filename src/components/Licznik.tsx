"use client";

import { useRozmowa } from "@/lib/magazyn";
import { czekajace } from "@/lib/prosby";

/** Czerwona liczba przy panelu: prośby bez odpowiedzi i wizyty, których dentysta jeszcze nie widział. */
export function Licznik({ className = "" }: { className?: string }) {
  const { prosby, nowe } = useRozmowa();
  const ile = czekajace(prosby).length + nowe.length;
  if (!ile) return null;
  return (
    <span
      data-licznik
      className={`inline-grid h-6 min-w-6 animate-licznik place-items-center rounded-[4px] bg-alarm px-1.5 align-middle text-sm leading-none font-medium tracking-normal text-na-alarmie tabular-nums ${className}`}
    >
      <span aria-hidden="true">{ile}</span>
      <span className="sr-only">, {ile === 1 ? "1 nowa sprawa" : `nowe sprawy: ${ile}`}</span>
    </span>
  );
}
