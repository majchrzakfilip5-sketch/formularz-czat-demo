/**
 * Kalendarz dentysty. Dni to teksty "2026-12-28", godziny to minuty od północy, zawsze w czasie Warszawy.
 * Grafik jest zmyślony, ale stały: ten sam dzień wygląda tak samo u pacjenta, w panelu i na serwerze.
 */
export type Termin = { dzien: string; start: number };
export type Przedzial = Termin & { koniec: number };
export type Blok = Przedzial & { imie: string; sprawa: string; id: string };

export const CZAS_WIZYTY = 60;
export const OTWARCIE = 8 * 60;
export const ZAMKNIECIE = 20 * 60;
export const DNI_W_WIDOKU = 6;
export const OSTATNI_WIDOK = 3;

const DNI = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const DNI_KROTKO = ["nd.", "pon.", "wt.", "śr.", "czw.", "pt.", "sob."];

const data = (dzien: string) => new Date(`${dzien}T12:00:00Z`);
export const dzienTygodnia = (dzien: string) => data(dzien).getUTCDay();
export function dodajDni(dzien: string, ile: number): string {
  const d = data(dzien);
  d.setUTCDate(d.getUTCDate() + ile);
  return d.toISOString().slice(0, 10);
}

export function terazWWarszawie(chwila: Date = new Date()): Termin {
  const [dzien, zegar] = chwila
    .toLocaleString("sv-SE", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" })
    .split(" ");
  const [h, m] = zegar.split(":").map(Number);
  return { dzien, start: h * 60 + m };
}

export const godzina = (minuty: number) => `${Math.floor(minuty / 60)}:${String(minuty % 60).padStart(2, "0")}`;
export const dzienMiesiaca = (dzien: string) =>
  data(dzien).toLocaleDateString("pl-PL", { day: "numeric", month: "long", timeZone: "UTC" });
export const nazwaDnia = (dzien: string) => DNI[dzienTygodnia(dzien)];
export const skrotDnia = (dzien: string) => DNI_KROTKO[dzienTygodnia(dzien)];
/** „Jutro, czwartek, 31 grudnia, 8:00”: na czacie pada „jutro”, więc pacjent ma widzieć, że to ten sam dzień. */
export const dzienZBliska = (t: Termin, dzis: string) => `${t.dzien === dzis ? "dziś, " : t.dzien === dodajDni(dzis, 1) ? "jutro, " : ""}${nazwaDnia(t.dzien)}, ${dzienMiesiaca(t.dzien)}`;
export const opisZBliska = (t: Termin, dzis: string) => `${dzienZBliska(t, dzis)}, ${godzina(t.start)}`;
export const opisTerminu = (t: Termin) => `${nazwaDnia(t.dzien)}, ${dzienMiesiaca(t.dzien)}, ${godzina(t.start)}`;
export const tenSam = (a: Termin | null, b: Termin | null) =>
  a !== null && b !== null && a.dzien === b.dzien && a.start === b.start;

export const minutyMiedzy = (od: Termin, dokad: Termin) =>
  Math.round((data(dokad.dzien).getTime() - data(od.dzien).getTime()) / 60_000) + dokad.start - od.start;

const SWIETA_STALE = ["01-01", "01-06", "05-01", "05-03", "08-15", "11-01", "11-11", "12-24", "12-25", "12-26"];

function wielkanoc(rok: number): string {
  const a = rok % 19;
  const b = Math.floor(rok / 100);
  const c = rok % 100;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return `${rok}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/** Godziny otwarcia albo null, gdy klinika jest zamknięta. */
export function godzinyOtwarcia(dzien: string): [od: number, dokad: number] | null {
  const dt = dzienTygodnia(dzien);
  if (dt === 0 || SWIETA_STALE.includes(dzien.slice(5))) return null;
  const niedzielaWielkanocna = wielkanoc(Number(dzien.slice(0, 4)));
  if (dzien === dodajDni(niedzielaWielkanocna, 1) || dzien === dodajDni(niedzielaWielkanocna, 60)) return null;
  return dt === 6 ? [9 * 60, 14 * 60] : [OTWARCIE, ZAMKNIECIE];
}

/** Kolejne dni, w które klinika jest otwarta. Dzisiejszy odpada, gdy nie zmieści się już żadna wizyta. */
export function dniOtwarte(teraz: Termin, ile: number): string[] {
  const dni: string[] = [];
  for (let i = 0; dni.length < ile; i++) {
    const dzien = dodajDni(teraz.dzien, i);
    const g = godzinyOtwarcia(dzien);
    if (g && (i > 0 || teraz.start + 2 * CZAS_WIZYTY <= g[1])) dni.push(dzien);
  }
  return dni;
}

function losowanie(ziarno: string): () => number {
  let h = 2166136261;
  for (const znak of ziarno) h = Math.imul(h ^ znak.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const IMIONA = [
  "Karolina", "Tomasz", "Agnieszka", "Michał", "Zofia", "Piotr", "Natalia", "Jakub", "Ewa", "Krzysztof", "Hanna",
  "Marcin", "Joanna", "Adam", "Magda", "Łukasz", "Irena", "Kamil", "Beata", "Oskar", "Dorota", "Rafał",
];
const SPRAWY: [nazwa: string, minuty: number][] = [
  ["przegląd", 30],
  ["higienizacja", 60],
  ["leczenie kanałowe", 90],
  ["wypełnienie", 60],
  ["kontrola", 30],
  ["bonding", 90],
  ["konsultacja", 30],
];

function dzienPracy(dzien: string): Blok[] {
  const g = godzinyOtwarcia(dzien);
  if (!g) return [];
  const los = losowanie(dzien);
  const pierwszeImie = Math.floor(los() * IMIONA.length);
  const bloki: Blok[] = [];
  let t = g[0] + (los() < 0.35 ? CZAS_WIZYTY : 0);
  while (t < g[1]) {
    for (let ile = 1 + Math.floor(los() * 3); ile > 0 && t < g[1]; ile--) {
      const [sprawa, minuty] = SPRAWY[Math.floor(los() * SPRAWY.length)];
      const koniec = Math.min(t + minuty, g[1]);
      // Krok 7 przy 22 imionach: w jednym dniu nikt się nie powtarza.
      const imie = IMIONA[(pierwszeImie + bloki.length * 7) % IMIONA.length];
      bloki.push({ id: `${dzien}-${t}`, dzien, start: t, koniec, imie, sprawa });
      t = koniec;
    }
    t += los() < 0.2 ? 2 * CZAS_WIZYTY : CZAS_WIZYTY;
  }
  return bloki;
}

export const nachodza = (a: Przedzial, b: Przedzial) => a.dzien === b.dzien && a.start < b.koniec && b.start < a.koniec;

const wedlugCzasu = (a: Termin, b: Termin) => a.dzien.localeCompare(b.dzien) || a.start - b.start;

function wolneWDniu(dzien: string, zajete: Przedzial[], minuty = CZAS_WIZYTY): Termin[] {
  const g = godzinyOtwarcia(dzien);
  if (!g) return [];
  const wynik: Termin[] = [];
  let t = g[0];
  for (const b of [...zajete.toSorted(wedlugCzasu), { start: g[1], koniec: g[1] }]) {
    for (; t + minuty <= Math.min(b.start, g[1]); t += minuty) wynik.push({ dzien, start: t });
    t = Math.max(t, b.koniec);
  }
  return wynik;
}

/** Jaka część wizyt jest już umówiona w kolejnych widokach. Bieżący tydzień jest najpełniejszy. */
const OBLOZENIE = [1, 0.5, 0.25];

/** Zajęte godziny w kolejnych dniach, licząc od dziś. Wizyty z `stale` mają pierwszeństwo przed wylosowanymi. */
export function grafik(dni: string[], stale: Blok[] = []): Blok[] {
  return dni.flatMap((dzien, i) => {
    const oblozenie = OBLOZENIE[Math.min(Math.floor(i / DNI_W_WIDOKU), OBLOZENIE.length - 1)];
    const losowe = dzienPracy(dzien).filter((b) => !stale.some((s) => nachodza(s, b)));
    const zeStalymi = () => [...stale.filter((s) => s.dzien === dzien), ...losowe].sort(wedlugCzasu);
    // W każdym otwartym dniu zostaje przynajmniej jedna wolna godzina.
    while (losowe.length && !wolneWDniu(dzien, zeStalymi()).length) {
      losowe.splice(losowe.findIndex((b) => b.koniec - b.start >= CZAS_WIZYTY), 1);
    }
    // Próg zależy tylko od samej wizyty: gdy dzień się zbliża, wizyt przybywa, ale żadna nie znika.
    return zeStalymi().filter((b) => stale.includes(b) || losowanie(b.id)() < oblozenie);
  });
}

/** Wszystko poza wolnymi godzinami, zlane w przedziały. Pacjent widzi, że jest zajęte, ale nie widzi cudzych wizyt. */
export function zajetePrzedzialy(dni: string[], wolne: Termin[], minuty = CZAS_WIZYTY): Przedzial[] {
  return dni.flatMap((dzien) => {
    const [od, dokad] = godzinyOtwarcia(dzien) ?? [0, 0];
    const wynik: Przedzial[] = [];
    let start = od;
    for (const koniec of [...wolne.filter((w) => w.dzien === dzien).map((w) => w.start), dokad]) {
      if (koniec > start) wynik.push({ dzien, start, koniec });
      start = koniec + minuty;
    }
    return wynik;
  });
}

export const wolneTerminy = (dni: string[], zajete: Przedzial[], teraz: Termin, minuty = CZAS_WIZYTY): Termin[] =>
  dni
    .flatMap((dzien) => wolneWDniu(dzien, zajete.filter((z) => z.dzien === dzien), minuty))
    .filter((w) => w.dzien > teraz.dzien || w.start >= teraz.start + CZAS_WIZYTY);

/** Czy klinika jest wtedy otwarta. */
export function wGodzinach(t: Termin): boolean {
  const g = godzinyOtwarcia(t.dzien);
  return g !== null && t.start >= g[0] && t.start < g[1];
}

/** Czy wizyta tej długości zmieści się od wybranej godziny. */
export function miesciSie(t: Termin, minuty: number, zajete: Przedzial[]): boolean {
  const g = godzinyOtwarcia(t.dzien);
  const wizyta = { ...t, koniec: t.start + minuty };
  return g !== null && t.start >= g[0] && wizyta.koniec <= g[1] && !zajete.some((z) => nachodza(z, wizyta));
}

/** Godziny, na które dentysta mógłby zostać dłużej. Wolno je zaproponować tylko jemu, nie pacjentowi. */
export function pozaGrafikiem(teraz: Termin, przed: string | null, minuty: number, zajete: Przedzial[]): Termin[] {
  const dni = Array.from({ length: 14 }, (_, i) => dodajDni(teraz.dzien, i)).filter((d) => d < (przed ?? dodajDni(teraz.dzien, 4)));
  const realne = (t: Termin) =>
    minutyMiedzy(teraz, t) >= 2 * CZAS_WIZYTY && !zajete.some((z) => nachodza(z, { ...t, koniec: t.start + minuty }));
  const poZamknieciu = dni.flatMap((dzien) => {
    const g = godzinyOtwarcia(dzien);
    return g ? [{ dzien, start: g[1] }] : [];
  });
  // Dopiero gdy innej drogi nie ma: dzień wolny od pracy albo wczesny ranek w dniu, którego nie da się przesunąć.
  const ostatecznie = [
    ...dni.filter((d) => !godzinyOtwarcia(d)).flatMap((dzien) => [{ dzien, start: 10 * 60 }, { dzien, start: 18 * 60 }]),
    ...(przed ? [{ dzien: przed, start: 7 * 60 }] : []),
  ].sort(wedlugCzasu);
  const lista = [poZamknieciu, ostatecznie].map((l) => l.filter(realne)).find((l) => l.length) ?? [];
  // Najszybciej, jak się da, i najbliżej ważnego dnia.
  return lista.length > 2 ? [lista[0], lista[lista.length - 1]] : lista;
}

const NAJWIECEJ_GODZIN = 10;
/**
 * Godziny przed `przed`, z których wybiera dentysta, gdy wolnych już nie ma: między umówionymi pacjentami albo po zamknięciu,
 * zawsze w najbliższym możliwym dniu. Pacjentowi żadnej z nich nie wolno obiecać.
 */
export function wcisniecie(teraz: Termin, przed: Termin, minuty: number, w: Warunki, pacjenta: Przedzial[]): Termin[] {
  for (let dzien = teraz.dzien; dzien <= przed.dzien; dzien = dodajDni(dzien, 1)) {
    const g = godzinyOtwarcia(dzien);
    if (!g) continue;
    const godziny: Termin[] = [];
    for (let start = g[0]; start <= g[1]; start += 30) {
      const t = { dzien, start };
      const cala = start + minuty <= g[1] || start === g[1];
      const zdazy = minutyMiedzy(teraz, t) >= CZAS_WIZYTY && minutyMiedzy(t, przed) >= 30;
      if (cala && zdazy && spelnia({ ...w, doGodziny: null }, t, minuty) && !pacjenta.some((p) => nachodza(p, { ...t, koniec: start + minuty }))) godziny.push(t);
    }
    if (godziny.length) return godziny.length > NAJWIECEJ_GODZIN ? godziny.filter((t) => t.start % 60 === 0) : godziny;
  }
  return [];
}

// ---------- dopasowanie do słów pacjenta ----------

export const uprosc = (t: string) =>
  t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");

const RDZENIE_DNI: [RegExp, number][] = [
  [/poniedzial/, 1],
  [/wtor/, 2],
  [/srod[aeyu]/, 3],
  [/czwart/, 4],
  [/piat(ek|k)/, 5],
  [/sobot|weekend/, 6],
];

/** Kiedy pacjent może przyjść. Godziny to minuty od północy, "do" oznacza koniec wizyty. */
export type Warunki = {
  odDnia: string | null;
  doDnia: string | null;
  dni: number[];
  bezDni: number[];
  odGodziny: number | null;
  doGodziny: number | null;
};
export const BEZ_WARUNKOW: Warunki = { odDnia: null, doDnia: null, dni: [], bezDni: [], odGodziny: null, doGodziny: null };
export const saWarunki = (w: Warunki) => w.dni.length + w.bezDni.length > 0 || [w.odDnia, w.doDnia, w.odGodziny, w.doGodziny].some((x) => x !== null);

const dniWTekscie = (t: string) => RDZENIE_DNI.filter(([rdzen]) => rdzen.test(t)).map(([, nr]) => nr);

function dniZTekstu(t: string, dzis: string): Partial<Warunki> {
  const dzien = (ile: number) => ({ odDnia: dodajDni(dzis, ile), doDnia: dodajDni(dzis, ile) });
  if (/pojutrze/.test(t)) return dzien(2);
  if (/jutr/.test(t)) return dzien(1);
  if (/\bdzi(s|siaj)\b/.test(t)) return dzien(0);

  const poniedzialek = dodajDni(dzis, -((dzienTygodnia(dzis) + 6) % 7));
  const dni = dniWTekscie(t);
  const wTygodniu = (od: number) => ({ odDnia: dodajDni(poniedzialek, od), doDnia: dodajDni(poniedzialek, od + 6), dni });
  if (/za (dwa|2) tyg/.test(t)) return wTygodniu(14);
  if (/przyszl|nastepn|za tydzien/.test(t)) return wTygodniu(7);
  if (/w tym tygodniu/.test(t) && dzienTygodnia(dzis) !== 0) return wTygodniu(0);
  return { dni };
}

function godzinyZTekstu(t: string): Partial<Warunki> {
  const naMinuty = (h: string, m?: string) => Number(h) * 60 + Number(m ?? 0);
  const po = t.match(/\b(?:po|od) (?:godzinie )?(\d{1,2})(?:[:.](\d{2}))?\b/);
  const przed = t.match(/\b(?:przed|do) (?:godziny )?(\d{1,2})(?:[:.](\d{2}))?\b/);
  if (po || przed) return { odGodziny: po ? naMinuty(po[1], po[2]) : null, doGodziny: przed ? naMinuty(przed[1], przed[2]) : null };
  const okolo = t.match(/\b(?:o|na|okolo|kolo) (\d{1,2})(?:[:.](\d{2}))?\b/) ?? t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (okolo) {
    const cel = naMinuty(okolo[1], okolo[2]);
    return { odGodziny: cel - 90, doGodziny: cel + 90 + CZAS_WIZYTY };
  }
  if (/przed ?poludni|\brano\b|z rana|porann/.test(t)) return { doGodziny: 12 * 60 + 30 };
  if (/wiecz|po pracy/.test(t)) return { odGodziny: 16 * 60 + 30 };
  if (/po ?poludni/.test(t)) return { odGodziny: 12 * 60 };
  return {};
}

/** Czyta prośbę o termin bez AI, po słowach kluczowych. */
export function warunkiZTekstu(prosba: string | null, dzis: string): Warunki {
  const wykluczone: number[] = [];
  const t = uprosc(prosba ?? "").replace(/\b(?:nie|oprocz|poza|bez)(?: moge)?(?: we?)? (\w+)(?: (?:i|ani|ani we?|i we?) (\w+))?/g, (calosc, ...slowa) => {
    const dni = dniWTekscie(slowa.slice(0, 2).join(" "));
    wykluczone.push(...dni);
    return dni.length ? " " : calosc;
  });
  return { ...BEZ_WARUNKOW, ...dniZTekstu(t, dzis), ...godzinyZTekstu(t), bezDni: wykluczone };
}

const pasujeDzien = (w: Warunki, t: Termin) =>
  (!w.odDnia || t.dzien >= w.odDnia) && (!w.doDnia || t.dzien <= w.doDnia) && (!w.dni.length || w.dni.includes(dzienTygodnia(t.dzien)));
const pasujePora = (w: Warunki, t: Termin, minuty: number) =>
  (w.odGodziny === null || t.start >= w.odGodziny) && (w.doGodziny === null || t.start + minuty <= w.doGodziny);
const dozwolonyDzien = (w: Warunki, t: Termin) => !w.bezDni.includes(dzienTygodnia(t.dzien));

/** Czy ta godzina spełnia wszystko, o co prosił pacjent. Pozostałe przygasają w kalendarzu. */
export const spelnia = (w: Warunki, t: Termin, minuty = CZAS_WIZYTY) => dozwolonyDzien(w, t) && pasujeDzien(w, t) && pasujePora(w, t, minuty);

/** Wolna godzina najbliżej tej, na którą wizyta się nie zmieściła. Pierwszeństwo mają godziny zgodne z prośbą. */
export function najblizszaWolna(t: Termin, wolne: Termin[], w: Warunki, minuty = CZAS_WIZYTY): Termin | null {
  const daleko = (x: Termin) => Math.abs(minutyMiedzy(t, x));
  const pula = [wolne.filter((x) => spelnia(w, x, minuty)), wolne].find((l) => l.length) ?? [];
  return pula.toSorted((a, b) => daleko(a) - daleko(b))[0] ?? null;
}

/** Do trzech wolnych godzin najbliższych prośbie, zawsze tylko z listy wolnych. */
export function dopasujGodziny(w: Warunki, wolne: Termin[], minuty = CZAS_WIZYTY): { godziny: Termin[]; dokladnie: boolean } {
  const dzien = (t: Termin) => pasujeDzien(w, t);
  const pora = (t: Termin) => pasujePora(w, t, minuty);
  const dozwolone = wolne.filter((t) => dozwolonyDzien(w, t));
  const idealne = dozwolone.filter((t) => dzien(t) && pora(t));
  const wynik: Termin[] = [];
  for (const kandydaci of [idealne, dozwolone.filter(dzien), dozwolone.filter(pora), dozwolone, wolne]) {
    // Najpierw po jednym z każdego dnia, żeby wybór był prawdziwy, potem reszta.
    const pierwsze = kandydaci.filter((k, i) => kandydaci.findIndex((x) => x.dzien === k.dzien) === i);
    for (const k of [...pierwsze, ...kandydaci]) {
      if (wynik.length < 3 && !wynik.some((x) => tenSam(x, k))) wynik.push(k);
    }
    // Gdy coś pasuje w pełni, nie dokładamy godzin, o które nikt nie prosił.
    if (kandydaci === idealne && idealne.length) break;
  }
  return { godziny: wynik.sort(wedlugCzasu), dokladnie: idealne.length > 0 };
}

const INNE_DNI: [RegExp, number][] = [...RDZENIE_DNI, [/niedziel/, 0]];

/** Dzień, o którym mowa w zdaniu, np. "w niedzielę mam ślub". Zawsze w przyszłości. */
export function dzienZTekstu(tekst: string, dzis: string): string | null {
  const t = uprosc(tekst);
  if (/pojutrze/.test(t)) return dodajDni(dzis, 2);
  if (/jutr/.test(t)) return dodajDni(dzis, 1);
  if (/\bdzi(s|siaj)\b/.test(t)) return dzis;
  const za = t.match(/za (\d{1,2}|dwa|trzy|cztery) dni/);
  if (za) return dodajDni(dzis, Number(za[1]) || { dwa: 2, trzy: 3, cztery: 4 }[za[1]]!);
  if (/za tydzien/.test(t)) return dodajDni(dzis, 7);
  if (/za (dwa|2) tygodnie/.test(t)) return dodajDni(dzis, 14);
  const nr = INNE_DNI.find(([rdzen]) => rdzen.test(t))?.[1];
  return nr === undefined ? null : dodajDni(dzis, (nr - dzienTygodnia(dzis) + 7) % 7 || 7);
}
