"use client";

import { useMemo, useSyncExternalStore } from "react";
import { bezWizyt, dopasujTerminy, tenSam, type Termin } from "./kalendarz.ts";
import { useRozmowa, type Stan } from "./magazyn.ts";
import { ulozTerminarz, type Terminarz } from "./przyklady.ts";

// Strona jest budowana wcześniej, więc dzisiejszą datę poznajemy dopiero w przeglądarce.
let pamiec: Terminarz | null = null;
const terminarz = () => (pamiec ??= ulozTerminarz());

const bezZmian = () => () => {};

/** Kalendarz kliniki bez godzin, które pacjent już zajął swoimi wizytami. */
export function useTerminarz(): Terminarz | null {
  const t = useSyncExternalStore(bezZmian, terminarz, () => null);
  const { wizyty } = useRozmowa();
  return useMemo(() => t && { ...t, wolne: bezWizyt(t.wolne, wizyty.map((w) => w.termin)) }, [t, wizyty]);
}

/** Do trzech wolnych godzin pokazanych jako przyciski: wskazane przez asystenta albo dopasowane do prośby. */
export function propozycje(t: Terminarz | null, s: Stan): Termin[] {
  if (!t || s.kontakt) return [];
  const wskazane = t.wolne.filter((w) => !tenSam(w, s.termin) && s.terminy.some((x) => tenSam(x, w)));
  if (wskazane.length) return wskazane;
  return s.etap === "termin" && !s.termin ? dopasujTerminy(s.lead.preferowanyTermin, t.wolne, t.teraz.dzien) : [];
}
