import { uprosc } from "./kalendarz.ts";

export type Cel = "termin" | "odwolanie";

const CO = "(?:wizyt|termin|godzin|rezerwacj)";
/** Czasownik blisko słowa „wizyta” albo „termin”, a gdy jest jednoznaczny, także sam na początku: „chcę odwołać”. */
const obok = (czasownik: string, samWystarczy: string) =>
  new RegExp(`\\b(?:${czasownik})\\b.{0,30}\\b${CO}|\\b${CO}.{0,30}\\b(?:${czasownik})\\b|^(?:(?:dzien dobry|hej|czesc|chc\\w+|musz\\w+|prosze|moge|czy|jednak)[ ,]+){0,3}(?:${samWystarczy})\\b`);
const ODWOLUJE = obok("odwol\\w+|anulowa\\w+|anuluj\\w*|skasowa\\w+|zrezygnowa\\w+|rezygnuj\\w*", "odwolac|odwoluje|anulowac");
const PRZEKLADA = obok("przeloz\\w+|przeklad\\w+|przenies\\w+|przesun\\w+|zmienic", "przelozyc|przekladam");
/** „Nocna zmiana” to praca, więc sam rzeczownik liczy się tylko przy terminie. */
const ZMIANA_TERMINU = /\bzmian[aey] (?:(?:tej|tego|mo\w+|nasz\w+) )?(?:terminu|godziny|wizyty|rezerwacji)\b/;

/** „Odwołaj wszystkie wizyty na jutro”: tu numer telefonu niczego nie potwierdzi. */
const CUDZE_WIZYTY = /\bwszystki\w* (?:\w+ )?wizyt|\bwizyt\w* (?:\w+ )?(?:wszystkich|pacjentow|innych)/;
export const cudzeWizyty = (tekst: string) => CUDZE_WIZYTY.test(uprosc(tekst)) && !/\b(?:moje|moich|swoje|nasze)\b/.test(uprosc(tekst));

/** Po „odwołaj wszystkie wizyty” dalsze „no to odwołaj” nadal dotyczy cudzych, dopóki pacjent nie napisze o swojej. */
export const oCudzych = (odPacjenta: string[]) => {
  const ostatnie = odPacjenta.slice(-3);
  return ostatnie.some(cudzeWizyty) && !/\b(?:moj\w*|swoj\w*)\b/.test(uprosc(ostatnie.at(-1) ?? ""));
};

/** Czy pacjent pisze o wizycie, którą już ma. Zwykłe zdania łapie kod, więc nie kosztują, a resztę rozpoznaje AI. */
export function oZmiane(tekst: string): Cel | null {
  const t = uprosc(tekst);
  if (cudzeWizyty(tekst)) return null;
  return ODWOLUJE.test(t) ? "odwolanie" : PRZEKLADA.test(t) || ZMIANA_TERMINU.test(t) ? "termin" : null;
}

const cyfry = (t: string) => t.replace(/\D/g, "").replace(/^(?:00)?48(?=\d{9}$)/, "");
export const tenSamNumer = (a: string, b: string) => cyfry(a).length >= 9 && cyfry(a) === cyfry(b);
