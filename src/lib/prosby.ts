import { pozaGrafikiem, type Przedzial, type Termin } from "./kalendarz.ts";
import { notatkaSlowami } from "./opis.ts";
import type { Granica, Notatka, Prosba, SzkicProsby } from "./schemat.ts";
import { minutyWizyty } from "./uslugi.ts";

type Dane = { notatka: Notatka; granica: Granica | null; pytanie: string | null; teraz: Termin; zajete: Przedzial[] };

/**
 * Prośba do dentysty o coś, czego nie wolno obiecać automatowi: wejście poza grafikiem albo odpowiedź medyczną.
 * Godziny liczy kod, a zgadza się na nie człowiek. Null oznacza, że nie ma o co pytać.
 */
export function ulozProsbe({ notatka, granica, pytanie, teraz, zajete }: Dane, typ: SzkicProsby["typ"]): SzkicProsby | null {
  const minuty = minutyWizyty(notatka.rodzaj);
  const propozycje = typ === "termin" ? pozaGrafikiem(teraz, granica?.dzien ?? null, minuty, zajete) : [];
  if (typ === "termin" ? !propozycje.length : !pytanie) return null;
  return { typ, powod: notatkaSlowami(notatka).join(" "), pytanie, granica, rodzaj: notatka.rodzaj, minuty, propozycje };
}

/** Prośby, które dentysta widzi w panelu i na które jeszcze nie odpowiedział. */
export const czekajace = (prosby: Prosba[]) => prosby.filter((p) => p.stan === "czeka");
/** Prośby bez odpowiedzi, razem z tymi, do których brakuje e-maila. */
export const otwarte = (prosby: Prosba[]) => prosby.filter((p) => p.stan === "czeka" || p.stan === "szkic");
