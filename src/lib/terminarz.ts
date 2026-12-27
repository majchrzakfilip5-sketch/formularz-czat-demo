"use client";

import { useSyncExternalStore } from "react";
import {
  DNI_W_WIDOKU, dniOtwarte, dopasujTerminy, grafik, OSTATNI_WIDOK, terazWWarszawie, wolneTerminy, type Blok, type Termin,
} from "./kalendarz.ts";
import type { Stan } from "./magazyn.ts";
import { wizytyPrzykladowe } from "./przyklady.ts";

export type Terminarz = { teraz: Termin; dni: string[]; zajete: Blok[]; wolne: Termin[] };

// Strona jest budowana wcześniej, więc dzisiejszą datę poznajemy dopiero w przeglądarce.
let pamiec: Terminarz | null = null;
function terminarz(): Terminarz {
  if (pamiec) return pamiec;
  const teraz = terazWWarszawie();
  const dni = dniOtwarte(teraz, DNI_W_WIDOKU * OSTATNI_WIDOK);
  const zajete = grafik(dni, wizytyPrzykladowe(teraz));
  return (pamiec = { teraz, dni, zajete, wolne: wolneTerminy(dni, zajete, teraz) });
}

const bezZmian = () => () => {};
export const useTerminarz = () => useSyncExternalStore(bezZmian, terminarz, () => null);

/** Trzy godziny pasujące do rozmowy. Pojawiają się dopiero, gdy wiadomo już, o co chodzi. */
export const propozycje = (t: Terminarz | null, s: Stan): Termin[] =>
  t && s.etap === "termin" && !s.termin ? dopasujTerminy(s.lead.preferowanyTermin, t.wolne, t.teraz.dzien) : [];
