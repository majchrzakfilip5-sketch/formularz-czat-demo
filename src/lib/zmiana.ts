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

/** Czy pacjent pisze o wizycie, którą już ma. Zwykłe zdania łapie kod, więc nie kosztują, a resztę rozpoznaje AI. */
export function oZmiane(tekst: string): Cel | null {
  const t = uprosc(tekst);
  return ODWOLUJE.test(t) ? "odwolanie" : PRZEKLADA.test(t) || ZMIANA_TERMINU.test(t) ? "termin" : null;
}

const cyfry = (t: string) => t.replace(/\D/g, "").replace(/^(?:00)?48(?=\d{9}$)/, "");
export const tenSamNumer = (a: string, b: string) => cyfry(a).length >= 9 && cyfry(a) === cyfry(b);
