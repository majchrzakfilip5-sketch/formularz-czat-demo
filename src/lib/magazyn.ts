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
} from "./schemat.ts";

/**
 * Jedyna rozmowa na stronie. Żyje w pamięci i w sessionStorage tej karty.
 * Imię i telefon są tylko tutaj: żadne żądanie sieciowe ich nie zawiera.
 */
const stanSchema = z.object({
  wiadomosci: z.array(wiadomoscSchema),
  lead: leadSchema,
  pilnosc: pilnoscSchema.nullable(),
  podpowiedzi: z.array(z.string()),
  etap: etapSchema.exclude(["alarm"]),
  termin: terminSchema.nullable(),
  alarm: z.boolean(),
  przykladowy: z.boolean(),
  czeka: z.boolean(),
  blad: z.boolean(),
  kontakt: z.object({ imie: z.string(), telefon: z.string() }).nullable(),
  wyslano: z.number().nullable(),
});
export type Stan = z.infer<typeof stanSchema>;

const KLUCZ = "klinika-wizyta";
const START: Stan = {
  wiadomosci: [],
  lead: PUSTY_LEAD,
  pilnosc: null,
  podpowiedzi: [],
  etap: "rozmowa",
  termin: null,
  alarm: false,
  przykladowy: false,
  czeka: false,
  blad: false,
  kontakt: null,
  wyslano: null,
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
  ustaw({ czeka: true, blad: false, podpowiedzi: [] });
  const { wiadomosci, lead, pilnosc } = pobierz();
  try {
    const odp = await fetch("/api/rozmowa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: wiadomosci, lead, pilnosc }),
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

export const przejdzDoTerminu = () => ustaw({ etap: "termin", blad: false, podpowiedzi: [] });

export const wrocDoRozmowy = () => ustaw({ etap: "rozmowa" });

/** Godzinę można wybrać w każdej chwili, także przed pierwszym słowem. Wtedy rozmowa już o nią nie pyta. */
export function wybierzTermin(termin: Termin) {
  const { lead, kontakt } = pobierz();
  if (kontakt) return;
  ustaw({ termin, lead: { ...lead, preferowanyTermin: opisTerminu(termin) } });
}

/** Przed rozmową cofa też prośbę o termin, inaczej asystent już by o nią nie zapytał. */
export function zmienTermin() {
  const { lead, wiadomosci } = pobierz();
  ustaw({ termin: null, lead: wiadomosci.length ? lead : { ...lead, preferowanyTermin: null } });
}

export function odNowa() {
  zapytanie?.abort();
  zapytanie = null;
  ustaw(START);
}

export function umowWizyte(kontakt: { imie: string; telefon: string }) {
  const { lead, pilnosc, wiadomosci, termin } = pobierz();
  if (!termin) return;
  const opis = lead.opis ?? wiadomosci[0]?.content.slice(0, 400) ?? null;
  ustaw({ kontakt, lead: { ...lead, opis }, wyslano: Date.now() });
  // Tylko temat, pilność i godzina. Wynik nie ma wpływu na to, co widzi pacjent.
  fetch("/api/powiadom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ temat: lead.temat, pilnosc, termin: opisTerminu(termin) }),
    keepalive: true,
  }).catch(() => {});
}
