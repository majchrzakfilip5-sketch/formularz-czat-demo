import {
  CZAS_WIZYTY, DNI_W_WIDOKU, dniOtwarte, dzienTygodnia, grafik, OSTATNI_WIDOK, terazWWarszawie, wolneTerminy, type Blok,
  type Termin,
} from "./kalendarz.ts";
import { NAZWY_TEMATOW, PUSTY_LEAD, type Wiadomosc, type Wizyta } from "./schemat.ts";

const rozmowa = (...teksty: string[]): Wiadomosc[] =>
  teksty.map((content, i) => ({ role: i % 2 === 0 ? "user" : "assistant", content }));

/** Zmyślone wizyty umówione przez rozmowę. Terminy liczą się od dziś, żeby kalendarz zawsze był bieżący. */
const PRZYKLADY: (Omit<Wizyta, "termin"> & { kiedy: (dni: string[]) => Termin })[] = [
  {
    id: "przyklad-1",
    imie: "Marta",
    telefon: "500 000 101",
    kiedy: (dni) => ({ dzien: dni[0], start: 11 * 60 }),
    pilnosc: "pilne",
    lead: {
      ...PUSTY_LEAD,
      temat: "bol",
      opis: "Złamany ząb po upadku na rowerze.",
      odKiedy: "od dziś rano",
      nasilenie: 7,
      preferowanyTermin: "jak najszybciej",
      uwagi: "Bez gorączki, lekka opuchlizna wargi.",
    },
    rozmowa: rozmowa(
      "Dziś rano spadłam z roweru i złamał mi się ząb",
      "Przykro mi, to musiało być nieprzyjemne. Jak mocno boli w skali od 0 do 10?",
      "7",
      "To brzmi na pilną sprawę. Czy widać opuchliznę albo jest gorączka?",
      "Lekko spuchnięta warga, gorączki nie ma",
      "Zapisane dla dentysty. Kiedy pasuje Ci wizyta?",
      "Jak najszybciej",
      "Złamany ząb i lekka opuchlizna wargi są w notatce. Poniżej są najbliższe wolne godziny.",
    ),
  },
  {
    id: "przyklad-2",
    imie: "Paweł",
    telefon: "500 000 102",
    kiedy: (dni) => ({
      dzien: dni.slice(1).find((d) => [2, 4].includes(dzienTygodnia(d))) ?? dni[1],
      start: 17 * 60 + 30,
    }),
    pilnosc: "planowe",
    lead: {
      ...PUSTY_LEAD,
      temat: "implant",
      opis: "Brakuje dolnej szóstki po lewej stronie.",
      odKiedy: "od około roku",
      preferowanyTermin: "wtorek lub czwartek po 17",
    },
    rozmowa: rozmowa(
      "Ile kosztuje implant?",
      "Implant z koroną kosztuje od 6500 zł, a dokładną cenę poda lekarz po badaniu. Którego zęba brakuje?",
      "Dolna szóstka po lewej, od około roku",
      "Dziękuję, zapisane. Kiedy pasuje Ci konsultacja?",
      "Wtorek lub czwartek po 17",
      "Brak dolnej szóstki po lewej jest w notatce. Poniżej są wolne godziny w te dni.",
    ),
  },
  {
    id: "przyklad-3",
    imie: "Ilona",
    telefon: "500 000 103",
    kiedy: (dni) => ({ dzien: dni[1], start: 9 * 60 + 30 }),
    pilnosc: "wkrotce",
    lead: {
      ...PUSTY_LEAD,
      temat: "dziecko",
      opis: "Pięcioletnia córka skarży się na ząb przy jedzeniu słodyczy.",
      odKiedy: "od kilku dni",
      preferowanyTermin: "jak najszybciej, rano",
      uwagi: "Pierwsza wizyta u dentysty, dziecko boi się lekarzy.",
    },
    rozmowa: rozmowa(
      "Córka ma 5 lat i od kilku dni boli ją ząb, jak je słodycze",
      "Przykro mi, że ją boli. Czy to będzie jej pierwsza wizyta u dentysty?",
      "Tak, i trochę boi się lekarzy",
      "Rozumiem, zapiszę to, żeby wizyta była spokojna. Kiedy pasuje Wam termin?",
      "Jak najszybciej, rano",
      "Ból przy słodyczach i pierwsza wizyta są w notatce. Poniżej są wolne poranne godziny.",
    ),
  },
  {
    id: "przyklad-4",
    imie: "Grzegorz",
    telefon: "500 000 104",
    kiedy: (dni) => ({ dzien: dni.find((d) => dzienTygodnia(d) === 6) ?? dni[2], start: 12 * 60 + 30 }),
    pilnosc: "planowe",
    lead: {
      ...PUSTY_LEAD,
      temat: "przeglad",
      opis: "Chce zrobić przegląd i higienizację.",
      ostatniaWizyta: "ponad 3 lata temu",
      preferowanyTermin: "w sobotę",
    },
    rozmowa: rozmowa(
      "Chcę zrobić przegląd i usunąć kamień",
      "Zapisane, przegląd i usunięcie kamienia. Kiedy była ostatnia wizyta u dentysty?",
      "Ponad 3 lata temu",
      "Dziękuję. Kiedy pasuje Ci wizyta?",
      "W sobotę",
      "Przegląd z higienizacją jest w notatce. Poniżej są wolne godziny w sobotę.",
    ),
  },
];

export function wizytyZRozmow(teraz: Termin): Wizyta[] {
  const dni = dniOtwarte({ ...teraz, start: 0 }, 12);
  return PRZYKLADY.map(({ kiedy, ...p }) => ({ ...p, termin: kiedy(dni) }));
}

export const jakoBlok = (w: Wizyta): Blok => ({
  ...w.termin,
  id: w.id,
  koniec: w.termin.start + CZAS_WIZYTY,
  imie: w.imie,
  sprawa: w.lead.temat ? NAZWY_TEMATOW[w.lead.temat] : "wizyta",
});

export const wizytyPrzykladowe = (teraz: Termin): Blok[] => wizytyZRozmow(teraz).map(jakoBlok);

export type Terminarz = { teraz: Termin; dni: string[]; zajete: Blok[]; wolne: Termin[] };

/** Jedno źródło wolnych godzin: z tej samej listy korzysta kalendarz na stronie i asystent na serwerze. */
export function ulozTerminarz(teraz: Termin = terazWWarszawie()): Terminarz {
  const dni = dniOtwarte(teraz, DNI_W_WIDOKU * OSTATNI_WIDOK);
  const zajete = grafik(dni, wizytyPrzykladowe(teraz));
  return { teraz, dni, zajete, wolne: wolneTerminy(dni, zajete, teraz) };
}
