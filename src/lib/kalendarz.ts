/**
 * Kalendarz dentysty. Dni to teksty "2026-12-28", godziny to minuty od północy, zawsze w czasie Warszawy.
 * Grafik jest zmyślony, ale stały: ten sam dzień wygląda tak samo u pacjenta, w panelu i na serwerze.
 */
export type Termin = { dzien: string; start: number };
export type Blok = Termin & { koniec: number; imie: string; sprawa: string; id: string };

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
export const opisTerminu = (t: Termin) => `${nazwaDnia(t.dzien)}, ${dzienMiesiaca(t.dzien)}, ${godzina(t.start)}`;
/** Wolne godziny, które nie nachodzą na podane wizyty. */
export const bezWizyt = (wolne: Termin[], wizyty: Termin[]) =>
  wolne.filter((w) => !wizyty.some((z) => z.dzien === w.dzien && Math.abs(z.start - w.start) < CZAS_WIZYTY));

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
  ["konsultacja", 60],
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

const nachodza = (a: Blok, b: Blok) => a.dzien === b.dzien && a.start < b.koniec && b.start < a.koniec;

const wedlugCzasu = (a: Termin, b: Termin) => a.dzien.localeCompare(b.dzien) || a.start - b.start;

function wolneWDniu(dzien: string, zajete: Blok[]): Termin[] {
  const g = godzinyOtwarcia(dzien);
  if (!g) return [];
  const wynik: Termin[] = [];
  let t = g[0];
  for (const b of [...zajete, { start: g[1], koniec: g[1] }]) {
    for (; t + CZAS_WIZYTY <= b.start; t += CZAS_WIZYTY) wynik.push({ dzien, start: t });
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
export function zajetePrzedzialy(dni: string[], wolne: Termin[]): (Termin & { koniec: number })[] {
  return dni.flatMap((dzien) => {
    const [od, dokad] = godzinyOtwarcia(dzien) ?? [0, 0];
    const wynik: (Termin & { koniec: number })[] = [];
    let start = od;
    for (const koniec of [...wolne.filter((w) => w.dzien === dzien).map((w) => w.start), dokad]) {
      if (koniec > start) wynik.push({ dzien, start, koniec });
      start = koniec + CZAS_WIZYTY;
    }
    return wynik;
  });
}

export const wolneTerminy = (dni: string[], zajete: Blok[], teraz: Termin): Termin[] =>
  dni
    .flatMap((dzien) => wolneWDniu(dzien, zajete.filter((z) => z.dzien === dzien)))
    .filter((w) => w.dzien > teraz.dzien || w.start >= teraz.start + CZAS_WIZYTY);

// ---------- dopasowanie do słów pacjenta ----------

const uprosc = (t: string) =>
  t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");

const RDZENIE_DNI: [RegExp, number][] = [
  [/poniedzial/, 1],
  [/wtor/, 2],
  [/srod[aeyu]/, 3],
  [/czwart/, 4],
  [/piat(ek|k)/, 5],
  [/sobot|weekend/, 6],
];

type Warunek = (t: Termin) => boolean;

function warunekDnia(t: string, dzis: string): Warunek | null {
  const poniedzialek = dodajDni(dzis, -((dzienTygodnia(dzis) + 6) % 7));
  const miedzy = (od: string, dokad: string) => (w: Termin) => w.dzien >= od && w.dzien <= dokad;
  if (/pojutrze/.test(t)) return miedzy(dodajDni(dzis, 2), dodajDni(dzis, 2));
  if (/jutr/.test(t)) return miedzy(dodajDni(dzis, 1), dodajDni(dzis, 1));
  if (/\bdzi(s|siaj)\b/.test(t)) return miedzy(dzis, dzis);

  const wybrane = RDZENIE_DNI.filter(([rdzen]) => rdzen.test(t)).map(([, nr]) => nr);
  const wDzien: Warunek = (w) => wybrane.length === 0 || wybrane.includes(dzienTygodnia(w.dzien));
  const wTygodniu = (od: number) => {
    const zakres = miedzy(dodajDni(poniedzialek, od), dodajDni(poniedzialek, od + 6));
    return (w: Termin) => zakres(w) && wDzien(w);
  };
  if (/za (dwa|2) tyg/.test(t)) return wTygodniu(14);
  if (/przyszl|nastepn|za tydzien/.test(t)) return wTygodniu(7);
  if (/w tym tygodniu/.test(t) && dzienTygodnia(dzis) !== 0) return wTygodniu(0);
  return wybrane.length ? wDzien : null;
}

function warunekGodziny(t: string): Warunek | null {
  const naMinuty = (h: string, m?: string) => Number(h) * 60 + Number(m ?? 0);
  const po = t.match(/\b(?:po|od) (?:godzinie )?(\d{1,2})(?:[:.](\d{2}))?\b/);
  const przed = t.match(/\b(?:przed|do) (?:godziny )?(\d{1,2})(?:[:.](\d{2}))?\b/);
  if (po || przed) {
    const od = po ? naMinuty(po[1], po[2]) : 0;
    const dokad = przed ? naMinuty(przed[1], przed[2]) : 24 * 60;
    return (w) => w.start >= od && w.start + (przed ? CZAS_WIZYTY : 0) <= dokad;
  }
  const okolo = t.match(/\b(?:o|na|okolo|kolo) (\d{1,2})(?:[:.](\d{2}))?\b/) ?? t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (okolo) {
    const cel = naMinuty(okolo[1], okolo[2]);
    return (w) => Math.abs(w.start - cel) <= 90;
  }
  if (/przed ?poludni|\brano\b|z rana|porann/.test(t)) return (w) => w.start < 12 * 60;
  if (/wiecz|po pracy/.test(t)) return (w) => w.start >= 16 * 60 + 30;
  if (/po ?poludni/.test(t)) return (w) => w.start >= 12 * 60;
  return null;
}

/** Do trzech wolnych terminów najbliższych temu, o co prosi pacjent. Zawsze tylko z listy wolnych. */
export function dopasujTerminy(prosba: string | null, wolne: Termin[], dzis: string): Termin[] {
  const t = uprosc(prosba ?? "");
  const dzien = warunekDnia(t, dzis);
  const pora = warunekGodziny(t);
  const ok = (w: Termin, warunek: Warunek | null) => warunek?.(w) ?? true;
  const poziomy = [
    wolne.filter((w) => ok(w, dzien) && ok(w, pora)),
    wolne.filter((w) => ok(w, dzien)),
    wolne.filter((w) => ok(w, pora)),
    wolne,
  ];
  const wynik: Termin[] = [];
  for (const kandydaci of poziomy) {
    // Najpierw po jednym z każdego dnia, żeby wybór był prawdziwy, potem reszta.
    const pierwsze = kandydaci.filter((w, i) => kandydaci.findIndex((x) => x.dzien === w.dzien) === i);
    for (const w of [...pierwsze, ...kandydaci]) {
      if (wynik.length < 3 && !wynik.some((x) => tenSam(x, w))) wynik.push(w);
    }
  }
  return wynik.sort(wedlugCzasu);
}
