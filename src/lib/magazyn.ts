"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import { czyAlarm } from "./alarm.ts";
import { opisTerminu, type Termin } from "./kalendarz.ts";
import {
  etapSchema,
  leadSchema,
  LIMIT_WIADOMOSCI,
  LIMIT_ZNAKOW,
  odpowiedzApiSchema,
  pilnoscSchema,
  PUSTY_LEAD,
  scalLead,
  terminSchema,
  wiadomoscSchema,
  wizytaSchema,
  type Wizyta,
} from "./schemat.ts";
import { pytaOTermin } from "./zasady.ts";

/**
 * Jedyna rozmowa na stronie. Żyje w pamięci i w sessionStorage tej karty.
 * Imię i telefon są tylko tutaj: żadne żądanie sieciowe ich nie zawiera.
 */
const stanSchema = z.object({
  wiadomosci: z.array(wiadomoscSchema),
  lead: leadSchema,
  pilnosc: pilnoscSchema.nullable(),
  podpowiedzi: z.array(z.string()),
  terminy: z.array(terminSchema),
  etap: etapSchema.exclude(["alarm"]),
  termin: terminSchema.nullable(),
  alarm: z.boolean(),
  przykladowy: z.boolean(),
  czeka: z.boolean(),
  blad: z.boolean(),
  kontakt: z.object({ imie: z.string(), telefon: z.string() }).nullable(),
  /** Umówione wizyty. Zostają w kalendarzu także wtedy, gdy zaczyna się nowa rozmowa. */
  wizyty: z.array(wizytaSchema).default([]),
});
export type Stan = z.infer<typeof stanSchema>;

const KLUCZ = "klinika-wizyta";
const START: Stan = {
  wiadomosci: [],
  lead: PUSTY_LEAD,
  pilnosc: null,
  podpowiedzi: [],
  terminy: [],
  etap: "rozmowa",
  termin: null,
  alarm: false,
  przykladowy: false,
  czeka: false,
  blad: false,
  kontakt: null,
  wizyty: [],
};

let stan: Stan | null = null;
let zapytanie: AbortController | null = null;
const sluchacze = new Set<() => void>();

function wczytaj(): Stan {
  try {
    const wynik = stanSchema.safeParse(JSON.parse(sessionStorage.getItem(KLUCZ) ?? "null"));
    if (!wynik.success) return START;
    // Odświeżenie w trakcie czekania: odpowiedź już nie przyjdzie, więc dajemy wybór.
    return wynik.data.czeka ? { ...wynik.data, czeka: false, blad: true } : wynik.data;
  } catch {
    return START;
  }
}

const pobierz = () => (stan ??= wczytaj());

function ustaw(zmiany: Partial<Stan>) {
  stan = { ...pobierz(), ...zmiany };
  try {
    sessionStorage.setItem(KLUCZ, JSON.stringify(stan));
  } catch {
    // Bez pamięci przeglądarki rozmowa działa dalej, tylko nie przetrwa odświeżenia.
  }
  sluchacze.forEach((s) => s());
}

function subskrybuj(sluchacz: () => void) {
  sluchacze.add(sluchacz);
  return () => void sluchacze.delete(sluchacz);
}

export const useRozmowa = () => useSyncExternalStore(subskrybuj, pobierz, () => START);

/** Krok, który widzi pacjent. Godzina mogła zostać wybrana wcześniej, wtedy od razu pytamy o kontakt. */
export const krokWizyty = (s: Stan) =>
  s.kontakt ? "umowione" : s.etap === "rozmowa" ? "rozmowa" : s.termin ? "kontakt" : "termin";

export const ileOdPacjenta = (s: Stan) => s.wiadomosci.filter((w) => w.role === "user").length;

async function zapytaj() {
  zapytanie?.abort();
  const moje = (zapytanie = new AbortController());
  ustaw({ czeka: true, blad: false, podpowiedzi: [], terminy: [] });
  const { wiadomosci, lead, pilnosc, termin, wizyty } = pobierz();
  const zajete = wizyty.map((w) => w.termin);
  try {
    const odp = await fetch("/api/rozmowa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: wiadomosci, lead, pilnosc, termin, zajete }),
      signal: AbortSignal.any([moje.signal, AbortSignal.timeout(50_000)]),
    });
    if (!odp.ok) throw new Error("odpowiedz");
    const o = odpowiedzApiSchema.parse(await odp.json());
    if (zapytanie !== moje) return;
    const obecny = pobierz();
    const alarm = obecny.alarm || o.stage === "alarm";
    const doTerminu = o.stage === "termin" || ileOdPacjenta(obecny) >= LIMIT_WIADOMOSCI;
    ustaw({
      wiadomosci: [...obecny.wiadomosci, { role: "assistant", content: o.reply }],
      lead: scalLead(obecny.lead, o.lead),
      pilnosc: alarm ? "pilne" : (o.pilnosc ?? obecny.pilnosc),
      podpowiedzi: doTerminu ? [] : o.podpowiedzi,
      terminy: o.terminy,
      etap: doTerminu ? "termin" : "rozmowa",
      alarm,
      przykladowy: o.tryb === "przykladowy",
      czeka: false,
    });
  } catch {
    if (zapytanie === moje) ustaw({ czeka: false, blad: true });
  }
}

export function wyslij(tekst: string): boolean {
  const s = pobierz();
  const content = tekst.trim().slice(0, LIMIT_ZNAKOW);
  if (!content || s.czeka || ileOdPacjenta(s) >= LIMIT_WIADOMOSCI) return false;
  // Ostrzeżenie pojawia się od razu, bez czekania na serwer.
  const alarm = s.alarm || czyAlarm(content);
  ustaw({
    wiadomosci: [...s.wiadomosci, { role: "user", content }],
    alarm,
    pilnosc: alarm ? "pilne" : s.pilnosc,
  });
  void zapytaj();
  return true;
}

/** Pierwsza wiadomość z innego miejsca strony. Rozpoczętej rozmowy nie zmienia. */
export function zacznijOd(tekst: string) {
  if (pobierz().wiadomosci.length === 0) wyslij(tekst);
}

export const sprobujPonownie = () => void zapytaj();

export const przejdzDoTerminu = () => ustaw({ etap: "termin", blad: false, podpowiedzi: [], terminy: [] });

export const wrocDoRozmowy = () => ustaw({ etap: "rozmowa" });

/**
 * Jedyny sposób wyboru godziny: z przycisku w rozmowie i z kalendarza, w każdej chwili aż do zapisu.
 * Rozmowa toczy się dalej. Jeśli asystent właśnie czekał na godzinę, wybór jest odpowiedzią.
 */
export function wybierzTermin(termin: Termin) {
  const s = pobierz();
  if (s.kontakt) return;
  const ostatnia = s.wiadomosci.at(-1);
  const czekalNaGodzine =
    s.etap === "rozmowa" && ostatnia?.role === "assistant" && (s.terminy.length > 0 || pytaOTermin(ostatnia.content));
  ustaw({ termin, terminy: [], lead: { ...s.lead, preferowanyTermin: opisTerminu(termin) } });
  // Odpowiedź w drodze nie zna jeszcze tej godziny i mogłaby o nią zapytać, więc prosimy o nową.
  if (s.czeka) void zapytaj();
  else if (czekalNaGodzine) wyslij(opisTerminu(termin));
}

/** Przed rozmową cofa też prośbę o termin, inaczej asystent już by o nią nie zapytał. */
export function zmienTermin() {
  const { lead, wiadomosci } = pobierz();
  ustaw({ termin: null, lead: wiadomosci.length ? lead : { ...lead, preferowanyTermin: null } });
}

export function odNowa() {
  zapytanie?.abort();
  zapytanie = null;
  ustaw({ ...START, wizyty: pobierz().wizyty });
}

export function umowWizyte(kontakt: { imie: string; telefon: string }) {
  const { lead, pilnosc, wiadomosci, termin, wizyty } = pobierz();
  if (!termin) return;
  const opis = lead.opis ?? wiadomosci[0]?.content.slice(0, 400) ?? null;
  const wizyta: Wizyta = {
    ...kontakt,
    id: `wlasna-${wizyty.length + 1}`,
    lead: { ...lead, opis },
    pilnosc,
    termin,
    rozmowa: wiadomosci,
  };
  ustaw({ kontakt, lead: wizyta.lead, wizyty: [...wizyty, wizyta] });
  // Tylko temat, pilność i godzina. Wynik nie ma wpływu na to, co widzi pacjent.
  fetch("/api/powiadom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ temat: lead.temat, pilnosc, termin: opisTerminu(termin) }),
    keepalive: true,
  }).catch(() => {});
}
