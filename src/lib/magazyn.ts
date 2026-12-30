"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import { BEZ_WARUNKOW, najblizszaWolna, opisTerminu, tenSam, terazWWarszawie, wGodzinach, type Termin } from "./kalendarz.ts";
import { odczytajDane, toAdres, toTelefon } from "./kontakt.ts";
import { otwarte } from "./prosby.ts";
import { coDopytac, czegoBrakuje, dosycPytan, oKtoryZab, pytanieOSprawe } from "./pytania.ts";
import { przedzialWizyty, ulozTerminarz } from "./przyklady.ts";
import {
  granicaSchema, LIMIT_WIADOMOSCI, LIMIT_ZNAKOW, notatkaSchema, odpowiedzApiSchema, pilnoscSchema, prosbaSchema, PUSTA_NOTATKA, terminSchema,
  warunkiSchema, wizytaSchema, wpisRozmowySchema, type OdpowiedzApi, type Wizyta, type Wpis, type WpisRozmowy, type Zapytanie,
} from "./schemat.ts";
import { bezProsbyODane, JEZYKI, naZdania, TEKSTY } from "./teksty.ts";
import { minutyWizyty, USLUGI } from "./uslugi.ts";
import { oZmiane, tenSamNumer, type Cel } from "./zmiana.ts";

/**
 * Jedyna rozmowa na stronie. Leży w localStorage, więc panel dentysty otwarty w drugiej karcie widzi ją od razu.
 * Imię, telefon i e-mail zostają tutaj, w polach karty. Serwer dostaje wiadomości bez nich.
 */
const stanSchema = z.object({
  wiadomosci: z.array(wpisRozmowySchema),
  notatka: notatkaSchema,
  pilnosc: pilnoscSchema.nullable(),
  warunki: warunkiSchema,
  granica: granicaSchema.nullable(),
  /** Godziny z ostatniej odpowiedzi asystenta. */
  proponowane: z.array(terminSchema),
  /** Godzina wybrana, ale jeszcze niezapisana. */
  termin: terminSchema.nullable(),
  /** Godzina czeka, a zapis pojawi się dopiero wtedy, gdy wiadomo, który to ząb, albo gdy pacjent tego nie wie. */
  dopytanie: z.enum(["nie", "trwa", "po"]).default("nie"),
  /** Id wizyty zapisanej w tej rozmowie. */
  umowiona: z.string().nullable(),
  /** Zmiana zapisanej wizyty idzie krok po kroku, przyciskami. Sama rozmowa jest wtedy zamknięta. */
  zmiana: z
    .object({ krok: z.enum(["telefon", "ktora", "termin", "odwolanie", "odwolana"]), cel: z.enum(["termin", "odwolanie"]).nullable(), numer: z.string() })
    .nullable()
    .default(null),
  /** Id wszystkich wizyt z tej rozmowy. Tylko te pacjent widzi w kalendarzu z imieniem. */
  zRozmowy: z.array(z.string()).default([]),
  prosby: z.array(prosbaSchema),
  /** Kalendarz pojawia się z pierwszą odpowiedzią i zostaje do końca rozmowy. Przy alarmie i pytaniu do dentysty nie wjeżdża. */
  kalendarz: z.boolean().default(false),
  /** Imię, telefon i e-mail wpisane w pola w rozmowie albo na czacie. Wizytę zapisuje dopiero przycisk. */
  pola: z.object({ imie: z.string(), telefon: z.string(), email: z.string() }),
  /** Wszystkie zapisane wizyty. W nowej rozmowie pacjent widzi po nich tylko zajętą godzinę, a dentysta ma całość w panelu. */
  wizyty: z.array(wizytaSchema),
  /** Id wizyt, których dentysta jeszcze nie widział w panelu. */
  nowe: z.array(z.string()),
  /** Język, w którym pisze pacjent. */
  jezyk: z.enum(JEZYKI),
  przykladowy: z.boolean(),
  /** Od kiedy i w której karcie trwa oczekiwanie na odpowiedź. */
  czeka: z.object({ od: z.number(), karta: z.string() }).nullable(),
  blad: z.boolean(),
  zmieniono: z.number(),
});
export type Stan = z.infer<typeof stanSchema>;

const KLUCZ = "klinika-rozmowa";
const DOBA = 24 * 60 * 60 * 1000;
const NAJDLUZEJ = 50_000;
const START: Stan = {
  wiadomosci: [],
  notatka: PUSTA_NOTATKA,
  pilnosc: null,
  warunki: BEZ_WARUNKOW,
  granica: null,
  proponowane: [],
  termin: null,
  dopytanie: "nie",
  umowiona: null,
  zmiana: null,
  zRozmowy: [],
  prosby: [],
  kalendarz: false,
  pola: { imie: "", telefon: "", email: "" },
  wizyty: [],
  nowe: [],
  jezyk: "pl",
  przykladowy: false,
  czeka: null,
  blad: false,
  zmieniono: 0,
};

let stan: Stan | null = null;
let zapytanie: AbortController | null = null;
const sluchacze = new Set<() => void>();

/** Ta sama karta po odświeżeniu, żeby odróżnić przerwane oczekiwanie od rozmowy trwającej obok. */
let karta = "";
function mojaKarta(): string {
  if (karta) return karta;
  try {
    karta = sessionStorage.getItem(KLUCZ) ?? crypto.randomUUID();
    sessionStorage.setItem(KLUCZ, karta);
  } catch {
    karta = "jedyna";
  }
  return karta;
}

function wczytaj(): Stan {
  try {
    const wynik = stanSchema.safeParse(JSON.parse(localStorage.getItem(KLUCZ) ?? "null"));
    if (!wynik.success || Date.now() - wynik.data.zmieniono > DOBA) return START;
    const { czeka } = wynik.data;
    // Odświeżenie w trakcie czekania: odpowiedź już nie przyjdzie, więc dajemy wybór.
    const przerwane = czeka && (czeka.karta === mojaKarta() || Date.now() - czeka.od > NAJDLUZEJ);
    return przerwane ? { ...wynik.data, czeka: null, blad: true } : wynik.data;
  } catch {
    return START;
  }
}

export const pobierz = () => (stan ??= wczytaj());

function ustaw(zmiany: Partial<Stan>) {
  stan = { ...pobierz(), ...zmiany, zmieniono: Date.now() };
  try {
    localStorage.setItem(KLUCZ, JSON.stringify(stan));
  } catch {
    // Bez pamięci przeglądarki rozmowa działa dalej, tylko nie przetrwa odświeżenia.
  }
  sluchacze.forEach((s) => s());
}

function zInnejKarty(e: StorageEvent) {
  if (e.key !== KLUCZ && e.key !== null) return;
  const nowy = wczytaj();
  // Własne oczekiwanie nadal trwa, zmieniło się tylko to, co zrobiła druga karta.
  stan = zapytanie && stan?.czeka ? { ...nowy, czeka: stan.czeka, blad: false } : nowy;
  sluchacze.forEach((s) => s());
}

function subskrybuj(sluchacz: () => void) {
  if (sluchacze.size === 0) window.addEventListener("storage", zInnejKarty);
  sluchacze.add(sluchacz);
  return () => {
    sluchacze.delete(sluchacz);
    if (sluchacze.size === 0) window.removeEventListener("storage", zInnejKarty);
  };
}

export const useRozmowa = () => useSyncExternalStore(subskrybuj, pobierz, () => START);

export const ileOdPacjenta = (s: Stan) => s.wiadomosci.filter((w) => w.role === "user" || w.role === "prywatne").length;
export const mojaWizyta = (s: Stan) => s.wizyty.find((w) => w.id === s.umowiona) ?? null;
export const wizytyZRozmowy = (s: Stan) => s.wizyty.filter((w) => w.id === s.umowiona || s.zRozmowy.includes(w.id));

/** Stałe zdania w języku tej rozmowy. */
const t = () => TEKSTY[pobierz().jezyk];

const dopisz = (...wpisy: WpisRozmowy[]) => [...pobierz().wiadomosci, ...wpisy];

/** Formularz staje się rozmową razem z pierwszą wiadomością. */
export const czyRozmowa = (s: Stan) => s.wiadomosci.length > 0;
export const widacKalendarz = (s: Stan) => czyRozmowa(s) && (s.kalendarz || s.umowiona !== null);
/** Imię i dobry numer są już podane, więc przed zapisem wystarczy potwierdzić. */
export const maDane = (s: Stan) => Boolean(s.pola.imie.trim() && toTelefon(s.pola.telefon));

/** Bez odpowiedzi nie ma zapisu, chyba że zerwało się połączenie. Wtedy lepsza wizyta bez szczegółów niż żadna. */
export const czekaNaOdpowiedz = (s: Stan) => s.termin !== null && s.dopytanie === "trwa" && !s.blad;

/** Po zapisie nie ma już o czym pisać, a zmianę wizyty prowadzą przyciski, więc pole czatu znika. */
export const zamknieta = (s: Stan) => s.umowiona !== null || s.zmiana !== null;
/** Zapisanej wizyty nie da się przenieść przypadkowym kliknięciem: godziny działają dopiero po „Zmień termin”. */
export const godzinyDoKlikania = (s: Stan) => !zamknieta(s) || s.zmiana?.krok === "termin";

export type Karta = "email" | "kontakt";
/** Karty z polami na dane, które są teraz w rozmowie. Tych danych nie czyta model. */
export const karty = (s: Stan): Karta[] => [
  ...(s.prosby.some((p) => p.stan === "szkic") ? ["email" as const] : []),
  ...(s.termin && !s.umowiona && czyRozmowa(s) && !czekaNaOdpowiedz(s) ? ["kontakt" as const] : []),
];
export const wpiszPole = (pole: keyof Stan["pola"], wartosc: string) => ustaw({ pola: { ...pobierz().pola, [pole]: wartosc } });

const bezDanych = (w: WpisRozmowy): Wpis => (w.role === "prywatne" ? { role: "user", content: w.bezDanych } : w);

function tresc(s: Stan): Zapytanie {
  return {
    messages: s.wiadomosci.map(bezDanych),
    notatka: s.notatka,
    pilnosc: s.pilnosc,
    warunki: s.warunki,
    granica: s.granica,
    termin: s.termin,
    umowiona: mojaWizyta(s)?.termin ?? null,
    zajete: s.wizyty.map(przedzialWizyty),
    proponowane: s.proponowane,
    prosby: s.prosby.map(({ typ, stan }) => ({ typ, stan })).slice(-20),
  };
}

const zajetePrzezPacjenta = (s: Stan) => s.wizyty.map(przedzialWizyty);

/** Obok propozycji stoi cały kalendarz. Mówimy o tym raz, przy pierwszych godzinach w rozmowie. */
function zKalendarza(reply: string, o: OdpowiedzApi) {
  const dopisek = TEKSTY[o.jezyk].zKalendarza;
  const zbedny = !o.proponowane.length || o.termin || /kalendarz|calendar|календар/i.test(reply) || pobierz().wiadomosci.some((w) => w.content.includes(dopisek));
  if (zbedny) return reply;
  // Pytanie o ząb zostaje na końcu, bo na nie pacjent ma odpowiedzieć.
  const zdania = naZdania(reply);
  const pytanie = pytanieOSprawe(zdania.at(-1) ?? "") ? zdania.splice(-1) : [];
  return [...zdania, dopisek, ...pytanie].join(" ");
}

/** Raz pokazanego zapisu już nie chowamy. Po limicie wiadomości pacjent nie mógłby odpowiedzieć. */
const moznaDopytac = (s: Stan) => !s.umowiona && s.dopytanie !== "po" && ileOdPacjenta(s) + 1 < LIMIT_WIADOMOSCI;

/**
 * Godzina jest wybrana, a dentysta nie wie jeszcze, który to ząb: zamiast zapisu pada pytanie. Na „czwórka” pytamy dalej,
 * bo są cztery. Gdy odpowiedź nic o zębie nie wniosła, nie męczymy tym samym drugi raz.
 */
function dopytajPoAi(s: Stan, o: OdpowiedzApi): string | null {
  const wTrakcie = s.dopytanie === "trwa";
  if (!o.termin || (s.termin && !wTrakcie) || !moznaDopytac(s) || dosycPytan(s.wiadomosci, o.notatka.zab !== s.notatka.zab)) return null;
  const teksty = TEKSTY[o.jezyk];
  const brakuje = czegoBrakuje(s.wiadomosci, o.notatka, teksty);
  const zadane = pytanieOSprawe(o.reply);
  if (wTrakcie) {
    const poprzednie = pytanieOSprawe(s.wiadomosci.findLast((w) => w.role === "assistant")?.content ?? "") ?? "";
    const bezZmian = o.notatka.zab === s.notatka.zab && oKtoryZab(poprzednie);
    if (!brakuje || bezZmian || poprzednie === brakuje) return null;
    return zadane && oKtoryZab(zadane) ? zadane : brakuje;
  }
  if (zadane && !/poni[żz]ej|below|нижче/iu.test(o.reply)) return o.reply;
  const pytanie = zadane ?? brakuje;
  return pytanie && teksty.najpierwPytanie(o.termin, pytanie);
}

function przyjmij(o: OdpowiedzApi) {
  const s = pobierz();
  const notatka = { ...o.notatka, opis: o.notatka.opis ?? s.notatka.opis };
  const zapisana = mojaWizyta(s);
  // Dentysta potwierdził wizytę, gdy odpowiedź była w drodze. Rozmowa jest już zamknięta, ale notatka ma być pełna.
  if (zapisana) return ustaw({ czeka: null, notatka, pilnosc: o.pilnosc, wizyty: s.wizyty.map((w) => (w === zapisana ? { ...w, notatka, pilnosc: o.pilnosc } : w)) });
  const oWizycie = o.ruch === "odwolaj";
  const pytanie = dopytajPoAi(s, o);
  ustaw({
    wiadomosci: dopisz({ role: "assistant", content: pytanie ?? zKalendarza(o.termin && maDane(s) ? bezProsbyODane(o.reply) : o.reply, o) }),
    notatka,
    pilnosc: o.pilnosc,
    warunki: o.warunki,
    granica: o.granica,
    jezyk: o.jezyk,
    proponowane: o.proponowane,
    kalendarz: s.kalendarz || (o.ruch !== "alarm" && o.ruch !== "zapytaj_dentyste" && !oWizycie),
    termin: o.termin,
    dopytanie: pytanie ? "trwa" : s.dopytanie === "trwa" ? "po" : s.dopytanie,
    zmiana: oWizycie ? { krok: "telefon", cel: oZmiane(s.wiadomosci.findLast((w) => w.role === "user")?.content ?? ""), numer: "" } : null,
    prosby: o.prosba
      ? [...s.prosby, { ...o.prosba, id: `prosba-${Date.now()}`, stan: "szkic" }]
      : o.ruch === "alarm" ? s.prosby.filter((p) => p.stan !== "szkic") : s.prosby,
    przykladowy: o.tryb === "przykladowy",
    czeka: null,
  });
  if (!kliknieta) return;
  // Godzina kliknięta w trakcie czekania: teraz wiadomo już, jak długa jest wizyta.
  const wybrana = kliknieta;
  kliknieta = null;
  ustaw({ termin: null });
  wybierzTermin(wybrana);
}

/** Pierwsza odpowiedź czeka, aż formularz do końca zamieni się w rozmowę. Bez strony, w testach, przychodzi od razu. */
type Odegraj = () => Promise<void>;
let odegraj: Odegraj | null = null;
export function przyPierwszejOdpowiedzi(f: Odegraj) {
  odegraj = f;
  return () => {
    if (odegraj === f) odegraj = null;
  };
}

async function zapytaj() {
  if (ileOdPacjenta(pobierz()) > LIMIT_WIADOMOSCI) return;
  zapytanie?.abort();
  const moje = (zapytanie = new AbortController());
  const pierwsza = pobierz().wiadomosci.length === 1;
  ustaw({ czeka: { od: Date.now(), karta: mojaKarta() }, blad: false });
  try {
    const odp = await fetch("/api/rozmowa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tresc(pobierz())),
      signal: AbortSignal.any([moje.signal, AbortSignal.timeout(NAJDLUZEJ)]),
    });
    if (!odp.ok) throw new Error("odpowiedz");
    const calosc = odpowiedzApiSchema.parse(await odp.json());
    if (pierwsza && zapytanie === moje) await odegraj?.();
    if (zapytanie === moje) przyjmij(calosc);
  } catch {
    if (zapytanie === moje) ustaw({ czeka: null, blad: true });
  } finally {
    if (zapytanie === moje) zapytanie = null;
  }
}

const SAME_DANE = "Podaję dane kontaktowe.";

export function wyslij(tekst: string): boolean {
  const s = pobierz();
  const content = tekst.trim().slice(0, LIMIT_ZNAKOW);
  if (!content || s.czeka || zamknieta(s) || ileOdPacjenta(s) >= LIMIT_WIADOMOSCI) return false;
  const widoczne = karty(s);
  // Zanim pojawią się pola, za imię uchodzi tylko imię z nazwiskiem, bo „szóstka” to odpowiedź na pytanie.
  const czekaNaImie = widoczne.includes("kontakt") ? (s.pola.imie.trim() ? "poprawka" : true) : czyRozmowa(s) && "poprawka";
  const { email, telefon, imie, reszta } = odczytajDane(content, czekaNaImie);
  const prywatne = Boolean(email || telefon || imie);
  // W trakcie wybierania godziny „zmień termin” dotyczy tego wyboru, a nie wizyty sprzed tej rozmowy.
  const wybiera = s.termin !== null || s.proponowane.length > 0 || s.wiadomosci.some((w) => w.content === t().podajNumer);
  const cel = wybiera ? null : oZmiane(content);
  ustaw({
    wiadomosci: dopisz(prywatne ? { role: "prywatne", content, bezDanych: reszta || SAME_DANE } : { role: "user", content }),
    blad: false,
    // Dane z czatu tylko wypełniają pola. Wizytę i prośbę zapisuje dopiero przycisk pod nimi.
    pola: { imie: imie ?? s.pola.imie, telefon: telefon ?? s.pola.telefon, email: email ?? s.pola.email },
  });
  if (cel) {
    ustaw({ zmiana: { krok: "telefon", cel, numer: "" }, wiadomosci: dopisz({ role: "assistant", content: t().podajNumer }) });
    if (telefon) potwierdzNumer(telefon);
  } else if (!prywatne || reszta) void zapytaj();
  else {
    const gdzie = email && widoczne.includes("email") ? "email" : (telefon || imie) && widoczne.includes("kontakt") ? "kontakt" : "pozniej";
    const pytanie = czekaNaOdpowiedz(s) ? pytanieOSprawe(s.wiadomosci.findLast((w) => w.role === "assistant")?.content ?? "") : null;
    ustaw({ wiadomosci: dopisz({ role: "assistant", content: [t().daneWPolach[gdzie], pytanie].filter(Boolean).join(" ") }) });
  }
  return true;
}

/** Pozycja z cennika to też wiadomość do asystenta, ta sama kliknięta dwa razy pod rząd liczy się raz. */
export function zacznijOd(tekst: string) {
  if (zamknieta(pobierz())) odNowa();
  if (pobierz().wiadomosci.findLast((w) => w.role === "user")?.content !== tekst) wyslij(tekst);
}

export const sprobujPonownie = () => void zapytaj();

/** Godzina kliknięta, gdy odpowiedź jest jeszcze w drodze. */
let kliknieta: Termin | null = null;

/** Kliknięcie godziny w kalendarzu znaczy to samo co napisanie jej na czacie, ale odpowiada kod, więc nic nie kosztuje. */
export function wybierzTermin(termin: Termin) {
  const s = pobierz();
  if (tenSam(s.termin, termin) || !godzinyDoKlikania(s)) return;
  if (s.zmiana) {
    const wolne = ulozTerminarz(terazWWarszawie(), minutyWizyty(s.notatka.rodzaj), zajetePrzezPacjenta(s)).wolne;
    // Kliknięcie tylko zaznacza nową godzinę. Wizytę przenosi dopiero przycisk.
    return wolne.some((w) => tenSam(w, termin)) ? ustaw({ termin }) : undefined;
  }
  if (s.czeka) kliknieta = termin;
  // Godzina kliknięta w trakcie odpowiedzi czeka na jej koniec.
  if (s.czeka) return ustaw({ termin });

  const minuty = minutyWizyty(s.notatka.rodzaj);
  const { wolne } = ulozTerminarz(terazWWarszawie(), minuty, zajetePrzezPacjenta(s));
  const pacjent: Wpis = { role: "user", content: t().chce(termin) };
  if (!wolne.some((w) => tenSam(w, termin))) {
    const inna = najblizszaWolna(termin, wolne, s.warunki, minuty);
    const odpowiedz = [t().nieZmiesciSie(minuty, termin), inna && t().proponuje([inna])].filter(Boolean).join(" ");
    return ustaw({ termin: null, proponowane: inna ? [inna] : [], blad: false, wiadomosci: dopisz(pacjent, { role: "assistant", content: odpowiedz }) });
  }
  // Kliknięcie nie może ominąć pytania o ząb, bo dentysta dostałby samo imię i godzinę.
  const pytanie = moznaDopytac(s) ? coDopytac(s.wiadomosci, s.notatka, t()) : null;
  const odpowiedz = pytanie ? t().najpierwPytanie(termin, pytanie) : maDane(s) ? bezProsbyODane(t().wybrano(termin)) : t().wybrano(termin);
  ustaw({ termin, dopytanie: pytanie ? "trwa" : s.dopytanie === "trwa" ? "po" : s.dopytanie, proponowane: [], kalendarz: true, blad: false, wiadomosci: dopisz(pacjent, { role: "assistant", content: odpowiedz }) });
}

/** Jedyna droga do zapisu nowej wizyty: przycisk „Umów wizytę”. Zwraca pole, które trzeba poprawić. */
export function umowWizyte(): "imie" | "telefon" | null {
  const s = pobierz();
  if (!s.pola.imie.trim()) return "imie";
  if (!toTelefon(s.pola.telefon)) return "telefon";
  // Odpowiedź w drodze może jeszcze coś dopisać do notatki, a po zapisie nie miałaby gdzie się pokazać.
  if (karty(s).includes("kontakt") && !s.czeka) zapiszWizyte();
  return null;
}

/** Dopiero z adresem prośba trafia do dentysty, bo inaczej nie byłoby komu odpowiedzieć. Zwraca false, gdy adres jest zły. */
export function wyslijProsbe(): boolean {
  const s = pobierz();
  if (!toAdres(s.pola.email)) return false;
  ustaw({
    prosby: s.prosby.map((p) => (p.stan === "szkic" ? { ...p, stan: "czeka" } : p)),
    wiadomosci: dopisz({ role: "assistant", content: t().prosbaWyslana }),
  });
  return true;
}

type DaneWizyty = { termin: Termin; minuty: number; kontakt: Pick<Wizyta, "imie" | "telefon" | "email">; wiadomosci: WpisRozmowy[] };

/** Zapisana wizyta i wszystko, co się przez nią zmienia. Gdy ta rozmowa ma już wizytę, przenosi ją na nową godzinę. */
function zWizyta(s: Stan, { termin, minuty, kontakt, wiadomosci }: DaneWizyty) {
  const stara = mojaWizyta(s);
  const { zab, coSieStalo, coByloRobione } = s.notatka;
  // Karta ma już treść, więc surowe słowa pacjenta są potrzebne tylko wtedy, gdy nie wiadomo nic więcej.
  // Surowe słowa pacjenta bywają wulgarne, więc trafiają do notatki tylko wtedy, gdy nie wiadomo nawet, o jaką wizytę chodzi.
  const zastepczy = s.notatka.rodzaj ? `${s.notatka.rodzaj === "bol" ? "Ból zęba" : USLUGI[s.notatka.rodzaj].nazwa}. Bez szczegółów, do ustalenia na wizycie.` : (wiadomosci.find((w) => w.role === "user")?.content.slice(0, 400) ?? null);
  const opis = s.notatka.opis ?? (zab || coSieStalo || coByloRobione ? null : zastepczy);
  const wizyta: Wizyta = {
    ...kontakt,
    id: stara?.id ?? `wlasna-${Date.now()}`,
    notatka: { ...s.notatka, opis },
    pilnosc: s.pilnosc,
    termin,
    minuty,
    rozmowa: wiadomosci,
  };
  return {
    notatka: wizyta.notatka,
    wizyty: [...s.wizyty.filter((w) => w !== stara), wizyta],
    umowiona: wizyta.id,
    zmiana: null,
    blad: false,
    zRozmowy: [...s.zRozmowy.filter((id) => id !== wizyta.id), wizyta.id],
    termin: null,
    proponowane: [],
    wiadomosci,
  };
}

/** Tylko rodzaj wizyty, pilność i godzina. Wynik nie ma wpływu na to, co widzi pacjent. */
function powiadom({ rodzaj }: Stan["notatka"], pilnosc: Stan["pilnosc"], termin: Termin) {
  fetch("/api/powiadom", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rodzaj, pilnosc, termin: opisTerminu(termin) }),
    keepalive: true,
  }).catch(() => {});
}

function zapiszWizyte() {
  const s = pobierz();
  const { termin, notatka, pilnosc } = s;
  if (!termin) return;
  const zmiany = zWizyta(s, {
    termin,
    minuty: minutyWizyty(notatka.rodzaj),
    kontakt: { imie: s.pola.imie.trim(), telefon: s.pola.telefon.trim(), email: podanyEmail(s) },
    wiadomosci: dopisz({ role: "zapis", content: t().zapisano(termin) }),
  });
  ustaw({
    ...zmiany,
    nowe: [...s.nowe, zmiany.umowiona],
    // Pacjent wybrał inną drogę, więc dentysta nie musi już odpowiadać w sprawie godziny.
    prosby: s.prosby.filter((p) => p.typ !== "termin" || !otwarte([p]).length),
  });
  powiadom(notatka, pilnosc, termin);
}

const podanyEmail = (s: Stan) => (toAdres(s.pola.email) ? s.pola.email.trim() : undefined);

/** Przyszłe wizyty na ten numer, od najbliższej. */
export const wizytyNaNumer = (s: Stan, numer: string) => {
  const { dzien, start } = terazWWarszawie();
  const klucz = ({ termin }: Wizyta) => termin.dzien + String(termin.start).padStart(4, "0");
  return s.wizyty
    .filter((w) => tenSamNumer(w.telefon, numer) && (w.termin.dzien > dzien || (w.termin.dzien === dzien && w.termin.start > start)))
    .sort((a, b) => klucz(a).localeCompare(klucz(b)));
};

/** W nowej rozmowie wizytę pokazuje i zmienia dopiero numer podany przy zapisie. Zwraca false, gdy nic do niego nie pasuje. */
export function potwierdzNumer(numer: string): boolean {
  const s = pobierz();
  if (s.zmiana?.krok !== "telefon") return false;
  const [pierwsza, ...inne] = wizytyNaNumer(s, numer);
  if (!pierwsza) return false;
  ustaw({ zmiana: { ...s.zmiana, krok: "ktora", numer } });
  if (inne.length) ustaw({ wiadomosci: dopisz({ role: "assistant", content: t().ktoraWizyta }) });
  else wybierzWizyte(pierwsza.id);
  return true;
}

export function wybierzWizyte(id: string) {
  const s = pobierz();
  const { zmiana } = s;
  const wizyta = zmiana?.krok === "ktora" ? wizytyNaNumer(s, zmiana.numer).find((w) => w.id === id) : null;
  if (!zmiana || !wizyta) return;
  ustaw({
    umowiona: wizyta.id,
    notatka: wizyta.notatka,
    pilnosc: wizyta.pilnosc,
    warunki: BEZ_WARUNKOW,
    zmiana: zmiana.cel && { ...zmiana, krok: zmiana.cel },
    kalendarz: true,
    wiadomosci: dopisz({ role: "assistant", content: t().numerPasuje(wizyta.termin) }),
  });
}

/** Pacjent jednak nie ma wizyty, więc rozmowa idzie dalej zwykłą drogą. */
export function nieMamWizyty() {
  if (pobierz().zmiana?.krok !== "telefon") return;
  ustaw({ zmiana: null, wiadomosci: dopisz({ role: "assistant", content: t().umowmyNowa }) });
}

export function zacznijZmiane(krok: Cel) {
  if (pobierz().umowiona) ustaw({ termin: null, zmiana: { krok, cel: krok, numer: "" } });
}

export function zostawWizyte() {
  const s = pobierz();
  const wizyta = mojaWizyta(s);
  if (!wizyta || !s.zmiana) return;
  // W rozmowie, w której wizyta powstała, potwierdzenie już stoi wyżej.
  const nowe = s.zRozmowy.includes(wizyta.id) ? {} : { zRozmowy: [...s.zRozmowy, wizyta.id], wiadomosci: dopisz({ role: "zapis", content: t().bezZmian(wizyta.termin) }) };
  ustaw({ zmiana: null, termin: null, ...nowe });
}

export function przeniesWizyte() {
  const s = pobierz();
  const stara = mojaWizyta(s);
  if (!stara || !s.termin || s.zmiana?.krok !== "termin") return;
  const wpis: WpisRozmowy = { role: "zapis", content: t().przeniesiono(s.termin) };
  const wizyta: Wizyta = { ...stara, termin: s.termin, minuty: minutyWizyty(stara.notatka.rodzaj), rozmowa: [...stara.rozmowa, wpis] };
  ustaw({
    wizyty: s.wizyty.map((w) => (w === stara ? wizyta : w)),
    nowe: [...s.nowe.filter((id) => id !== wizyta.id), wizyta.id],
    zRozmowy: [...s.zRozmowy.filter((id) => id !== wizyta.id), wizyta.id],
    termin: null,
    zmiana: null,
    wiadomosci: dopisz(wpis),
  });
  powiadom(wizyta.notatka, wizyta.pilnosc, wizyta.termin);
}

export function odwolajWizyte() {
  const s = pobierz();
  const wizyta = mojaWizyta(s);
  if (!wizyta || s.zmiana?.krok !== "odwolanie") return;
  ustaw({
    wizyty: s.wizyty.filter((w) => w !== wizyta),
    nowe: s.nowe.filter((id) => id !== wizyta.id),
    umowiona: null,
    termin: null,
    zmiana: { krok: "odwolana", cel: null, numer: "" },
    kalendarz: true,
    wiadomosci: dopisz({ role: "zapis", content: t().odwolano(wizyta.termin) }),
  });
}

/** Dentysta otworzył panel, więc nowe wizyty przestają być nowe. */
export const obejrzane = () => ustaw({ nowe: [] });

export type OdpowiedzDentysty = { termin: Termin } | { tekst: string } | "odmowa";

/** Kliknięcie dentysty w panelu. Odpowiedź od razu trafia do pacjenta, a zgoda od razu potwierdza wizytę. */
export function odpowiedzJakoDentysta(id: string, o: OdpowiedzDentysty) {
  const s = pobierz();
  const prosba = s.prosby.find((p) => p.id === id && p.stan === "czeka");
  if (!prosba) return;
  const zgoda = typeof o === "object" && "termin" in o && prosba.propozycje.some((p) => tenSam(p, o.termin)) ? o.termin : null;
  const tekst =
    typeof o === "object" && "tekst" in o ? o.tekst.trim().slice(0, LIMIT_ZNAKOW)
    : zgoda && wGodzinach(zgoda) ? t().przyjmieMiedzy
    : zgoda ? t().przyjmie(prosba.granica?.dzien ?? null)
    : prosba.wczesniejNiz ? t().odmawiaWczesniej
    : t().odmawia(prosba.granica?.dzien ?? null);
  if (!tekst) return;
  const wynik = zgoda ? "przyjeta" : typeof o === "object" ? "odpowiedz" : "odmowa";
  const prosby: Stan["prosby"] = s.prosby.map((p) => (p === prosba ? { ...p, stan: wynik } : p));
  const odDentysty: Wpis = { role: "dentysta", content: tekst };
  if (zgoda) {
    const { imie, telefon } = mojaWizyta(s) ?? s.pola;
    const kontakt = { imie: imie.trim(), telefon: telefon.trim(), email: podanyEmail(s) };
    const wiadomosci = dopisz(odDentysty, { role: "zapis", content: t().potwierdzono(zgoda) });
    ustaw({ ...zWizyta(s, { termin: zgoda, minuty: prosba.minuty, kontakt, wiadomosci }), prosby });
    return;
  }
  ustaw({ prosby, wiadomosci: dopisz(odDentysty) });
  // Kto nie ma jeszcze wizyty, temu asystent od razu szuka dalej.
  if (!s.umowiona) void zapytaj();
}

/** Zaczyna od nowa. Zapisane wizyty zostają, a prośby bez odpowiedzi znikają razem z rozmową. */
export function odNowa() {
  zapytanie?.abort();
  zapytanie = null;
  kliknieta = null;
  const { wizyty, nowe, ...s } = pobierz();
  // Po załatwionej sprawie pola są puste. Inaczej numer, którym potwierdza się zmianę wizyty, stałby na ekranie.
  ustaw({ ...START, wizyty, nowe, pola: zamknieta({ wizyty, nowe, ...s }) ? START.pola : s.pola });
}
