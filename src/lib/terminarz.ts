"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DNI_W_WIDOKU, OTWARCIE, tenSam, terazWWarszawie, ZAMKNIECIE, type Przedzial, type Termin } from "./kalendarz.ts";
import { useRozmowa, type Stan } from "./magazyn.ts";
import { przedzialWizyty, ulozTerminarz, type Terminarz } from "./przyklady.ts";
import { minutyWizyty } from "./uslugi.ts";

// Strona jest budowana wcześniej, więc dzisiejszą datę poznajemy dopiero w przeglądarce.
let otwarto: Termin | null = null;
const chwila = () => (otwarto ??= terazWWarszawie());
const bezZmian = () => () => {};

export type TerminarzPacjenta = Terminarz & { minuty: number };

/** Kalendarz kliniki po odjęciu wizyt pacjenta. Długość wolnych pól zależy od tego, z czym przychodzi. */
export function useTerminarz(): TerminarzPacjenta | null {
  const teraz = useSyncExternalStore(bezZmian, chwila, () => null);
  const { wizyty, termin, notatka } = useRozmowa();
  return useMemo(() => {
    if (!teraz) return null;
    const minuty = minutyWizyty(notatka.rodzaj);
    const pacjenta: Przedzial[] = wizyty.map(przedzialWizyty);
    if (termin) pacjenta.push({ ...termin, koniec: termin.start + minuty });
    return { ...ulozTerminarz(teraz, minuty, pacjenta), minuty };
  }, [teraz, wizyty, termin, notatka.rodzaj]);
}

/** Godziny, które asystent właśnie zaproponował. W kalendarzu są ciemniejsze. */
export const proponowaneWolne = (t: TerminarzPacjenta | null, s: Stan): Termin[] =>
  t && !s.termin ? t.wolne.filter((w) => s.proponowane.some((p) => tenSam(p, w))) : [];

export type Widok = { dni: string[]; od: number; dokad: number };

/** Tydzień w kalendarzu. Rozszerza się o dzień lub godziny, w których klinika jest zamknięta, gdy coś się tam dzieje. */
export function widokTygodnia(t: Terminarz | null, nr: number, dodatkowe: Przedzial[]): Widok {
  if (!t) return { dni: [], od: OTWARCIE, dokad: ZAMKNIECIE };
  const dni = t.dni.slice(nr * DNI_W_WIDOKU, (nr + 1) * DNI_W_WIDOKU);
  const nastepny = t.dni[(nr + 1) * DNI_W_WIDOKU] ?? "9999";
  for (const { dzien } of dodatkowe) {
    if (!dni.includes(dzien) && (nr === 0 || dzien > dni[0]) && dzien < nastepny) dni.push(dzien);
  }
  const widoczne = dodatkowe.filter((p) => dni.includes(p.dzien));
  return {
    dni: dni.sort(),
    od: Math.min(OTWARCIE, ...widoczne.map((p) => p.start)),
    dokad: Math.max(ZAMKNIECIE, ...widoczne.map((p) => p.koniec)),
  };
}

/** W którym tygodniu kalendarza leży ten dzień, także gdy klinika jest wtedy zamknięta. */
export const numerWidoku = (t: Terminarz, dzien: string) =>
  Math.floor(Math.max(0, t.dni.findLastIndex((d) => d <= dzien)) / DNI_W_WIDOKU);
