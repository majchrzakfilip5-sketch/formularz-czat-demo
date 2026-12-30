import { uprosc } from "./kalendarz.ts";
import type { Notatka, WaznaRzecz } from "./schemat.ts";

/** „Nie zapisuj, że się boję”, „proszę tego nie notować”. „Nie zapisuj mnie na jutro” to już sprawa wizyty. */
const NIE_ZAPISUJ =
  /\bnie (?:(?:trzeba|chce|musi\w*|prosze|pani|pan|tego|to|mu|jej|dentysci?e) )*(?:zapisuj\w*|zapisywac|zapisywal\w*|wpisuj\w*|wpisywac|notuj\w*|notowac|przekazuj\w*|przekazywac|mow|mowcie|wspominaj\w*|wspominac)(?! (?:mnie|nas|na|wizyt|termin))(?!\p{L})/u;
const JEDNAK_ZAPISZ = /\b(?:jednak|dobra|mozesz|mozna|prosze)\b.{0,20}(?<!nie )\b(?:zapisz|zapisac|przekaz|przekazac|wpisz|wpisac)\b(?! (?:mnie|nas|na))/;

/** Czego dotyczy zakaz. „Lęk” i „lek” po usunięciu ogonków wyglądają tak samo, więc samego „lek” tu nie ma. */
const TEMATY: [WaznaRzecz["co"], RegExp][] = [
  ["lęk", /\bbo(?:je|i|jac|jaz\w*)\b|\bobaw|\bstrach|\bpanik|\bfobi|\bstres|lęk/],
  ["leki", /\bleki\b|\blekach\b|\bbiore\b|\btablet/],
  ["choroba", /\bchor/],
  ["ciąża", /\bciaz/],
  ["uczulenie", /\buczul|\balergi/],
];
const oTym = (co: WaznaRzecz["co"], tekst: string) => {
  const wzor = TEMATY.find(([c]) => c === co)?.[1];
  return wzor ? wzor.test(uprosc(tekst)) || wzor.test(tekst.toLowerCase()) : false;
};

/** Pacjent poprosił, żeby czegoś nie zapisywać, a bot się zgodził. Dentysta nie może tego potem zobaczyć w notatce. */
export function bezZakazanych(notatka: Notatka, odPacjenta: string[]): Notatka {
  let tematy: WaznaRzecz["co"][] = [];
  let cytaty: string[] = [];
  odPacjenta.forEach((tresc, i) => {
    const t = uprosc(tresc);
    if (JEDNAK_ZAPISZ.test(t)) [tematy, cytaty] = [[], []];
    else if (NIE_ZAPISUJ.test(t)) {
      const wprost = TEMATY.filter(([co]) => oTym(co, tresc)).map(([co]) => co);
      // Samo „nie zapisuj tego” dotyczy tego, o czym pacjent napisał przed chwilą.
      const przedtem = uprosc(odPacjenta[i - 1] ?? "");
      const chodziO = wprost.length ? [] : notatka.wazne.filter((w) => przedtem.includes(uprosc(w.cytat)));
      tematy.push(...wprost, ...chodziO.map((w) => w.co).filter((co) => co !== "inne"));
      cytaty.push(...chodziO.map((w) => uprosc(w.cytat)));
    }
  });
  if (!tematy.length && !cytaty.length) return notatka;
  const bezTego = (tekst: string | null) => {
    if (!tekst || !tematy.some((co) => oTym(co, tekst))) return tekst;
    const zdania = tekst.split(/(?<=[.!?])\s+/).map((z) => z.replace(/[.!?]$/, "").split(/,\s+/).filter((czesc) => !tematy.some((co) => oTym(co, czesc))).join(", "));
    return zdania.filter(Boolean).map((z) => `${z.charAt(0).toUpperCase()}${z.slice(1)}.`).join(" ") || null;
  };
  return {
    ...notatka,
    wazne: notatka.wazne.filter((w) => !tematy.includes(w.co) && !cytaty.includes(uprosc(w.cytat))),
    opis: bezTego(notatka.opis),
    uwagi: bezTego(notatka.uwagi),
  };
}
