import { pozaGrafikiem, uprosc, wcisniecie, type Przedzial, type Termin, type Warunki } from "./kalendarz.ts";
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
  return { typ, powod: notatkaSlowami(notatka).join(" "), pytanie, granica, rodzaj: notatka.rodzaj, minuty, wczesniejNiz: null, propozycje };
}

type DaneWczesniej = { notatka: Notatka; granica: Granica | null; warunki: Warunki; niz: Termin; teraz: Termin; pacjenta: Przedzial[] };

/** Pacjent chce przyjść wcześniej, a wolnych godzin już nie ma. Null, gdy nawet dentysta nie miałby kiedy go przyjąć. */
export function ulozProsbeOWczesniej({ notatka, granica, warunki, niz, teraz, pacjenta }: DaneWczesniej): SzkicProsby | null {
  const minuty = minutyWizyty(notatka.rodzaj);
  const propozycje = wcisniecie(teraz, niz, minuty, warunki, pacjenta);
  if (!propozycje.length) return null;
  return { typ: "termin", powod: notatkaSlowami(notatka).join(" "), pytanie: null, granica, rodzaj: notatka.rodzaj, minuty, wczesniejNiz: niz, propozycje };
}

/** „Wcześniej nie dam rady”, „byłem wcześniej u kogoś innego” i „wcześniej po 15 nic nie ma?” to nie prośba o wcześniejszą godzinę. */
const NIE_O_TO = /wczesniej (?:po|od) (?:\d|poludniu|pracy|szkole)|\b(?:po|od) \d{1,2}(?::\d\d)?\b.{0,20}wczesniej|wczesniej niz (?!o?\s*\d)|nie (?:moge|dam rady|zdaze|pasuje|chce)\b.{0,20}wczesniej|wczesniej.{0,15}\bnie (?:moge|dam|zdaze|pasuj|chce)|(?:byl[ae]?m|mial[ae]?m|robil\w*|leczyl\w*|bolal\w*|juz) (?:\w+ )?wczesniej|wczesniej (?:byl|mial|robil|leczyl|bolal|nic)/;
const WCZESNIEJ = /\b(?:cos|jakos|troche|duzo|moze|mozna|sie|da|uda\w*|dalo\w*|przyjm\w*|przyjsc|macie|jest|bedzie|nic|termin\w*|godzin\w*|dzis|dzisiaj|jutro|a|i|to)\b.{0,20}\bwczesniej\b|\bwczesniej\b.{0,25}(?:sie|da|uda|mozna|macie|jest|przyjm|termin|godzin|\?)|^wczesniej\W*$|wczesniejsz\w+ (?:termin|godzin|por)|\b(?:anything|something|any|come|see me|slot) (?:\w+ )?earlier|\bearlier\?|раніше/;
export const chceWczesniej = (tekst: string) => WCZESNIEJ.test(uprosc(tekst)) && !NIE_O_TO.test(uprosc(tekst));

/** „A zapytasz dentysty, czy mnie przyjmie?” to już zgoda, więc nikt nie musi jej potwierdzać drugi raz. */
export const prosiOPytanieOTermin = (tekst: string) => {
  const t = uprosc(tekst);
  return /\b(?:za|s|do)?pyta\w*\b.{0,30}(?:dentyst|lekarz|doktor)|(?:dentyst|lekarz|doktor)\w*.{0,30}\b(?:za|s|do)?pyta/.test(t) && /przyjm|wczesn|pozniej|termin|godzin|wcisn|\bpor[aey]\b|zostan|znajdzie/.test(t);
};
/** Asystent dopiero proponuje pytanie do dentysty. */
export const proponujePytanie = (reply: string) => /\b(?:za|s)pyta\w* (?:o to )?(?:dentyst|lekarz)|(?:dentyst|lekarz)\w* .{0,20}\b(?:za|s)pyta|ask the dentist|запита\w* (?:про це )?стоматолог/.test(uprosc(reply));

/** Prośby, które dentysta widzi w panelu i na które jeszcze nie odpowiedział. */
export const czekajace = (prosby: Prosba[]) => prosby.filter((p) => p.stan === "czeka");
/** Prośby bez odpowiedzi, razem z tymi, do których brakuje e-maila. */
export const otwarte = (prosby: Prosba[]) => prosby.filter((p) => p.stan === "czeka" || p.stan === "szkic");
