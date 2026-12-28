import {
  DNI_W_WIDOKU, dniOtwarte, dzienTygodnia, grafik, miesciSie, OSTATNI_WIDOK, tenSam, terazWWarszawie, wolneTerminy, type Blok, type Przedzial,
  type Termin,
} from "./kalendarz.ts";
import { PUSTA_NOTATKA, type Wizyta, type Wpis } from "./schemat.ts";
import { minutyWizyty, USLUGI } from "./uslugi.ts";

const rozmowa = (...teksty: string[]): Wpis[] =>
  teksty.map((content, i) => ({ role: i % 2 === 0 ? "user" : "assistant", content }));

/** Zmyślone wizyty umówione przez rozmowę. Terminy liczą się od dziś, żeby kalendarz zawsze był bieżący. */
const PRZYKLADY: (Omit<Wizyta, "termin" | "minuty"> & { kiedy: (dni: string[]) => Termin })[] = [
  {
    id: "przyklad-1",
    imie: "Marta",
    telefon: "500 000 101",
    kiedy: (dni) => ({ dzien: dni[0], start: 11 * 60 }),
    pilnosc: "pilne",
    notatka: {
      ...PUSTA_NOTATKA,
      rodzaj: "wypelnienie",
      coSieStalo: "złamany po upadku na rowerze",
      opis: "Złamany ząb po upadku na rowerze.",
      odKiedy: "od dziś rano",
      nasilenie: 7,
      wazne: [{ co: "leki", cytat: "biorę Xarelto" }],
    },
    rozmowa: rozmowa(
      "Dziś rano spadłam z roweru i złamał mi się ząb, boli tak na 7",
      "Przykro mi, to musiało być nieprzyjemne. Zapisuję to jako pilne. Czy są jakieś leki przyjmowane na stałe?",
      "Tak, biorę Xarelto",
      "Dziękuję, to ważne. Dentysta zobaczy to na samej górze notatki. Poniżej są najbliższe godziny.",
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
    notatka: { ...PUSTA_NOTATKA, rodzaj: "implant", zab: "dolna lewa szóstka", opis: "Brakuje dolnej szóstki po lewej stronie.", odKiedy: "od około roku" },
    rozmowa: rozmowa(
      "Ile kosztuje implant? Nie mam dolnej szóstki po lewej od roku, mogę tylko we wtorek albo czwartek po 17",
      "Implant z koroną kosztuje od 6500 zł, a dokładną cenę poda lekarz po badaniu. Poniżej są godziny we wtorki i czwartki po 17.",
    ),
  },
  {
    id: "przyklad-3",
    imie: "Ilona",
    telefon: "500 000 103",
    kiedy: (dni) => ({ dzien: dni[1], start: 9 * 60 + 30 }),
    pilnosc: "wkrotce",
    notatka: {
      ...PUSTA_NOTATKA,
      rodzaj: "dziecko",
      opis: "Pięcioletnia córka, ząb boli przy słodyczach. Pierwsza wizyta u dentysty.",
      odKiedy: "od kilku dni",
      wazne: [{ co: "lęk", cytat: "trochę boi się lekarzy" }],
    },
    rozmowa: rozmowa(
      "Córka ma 5 lat i od kilku dni boli ją ząb, jak je słodycze",
      "Przykro mi, że ją boli. Czy to będzie jej pierwsza wizyta u dentysty?",
      "Tak, i trochę boi się lekarzy",
      "Rozumiem. Dentysta będzie o tym wiedzieć i zacznie spokojnie. Poniżej są najbliższe godziny.",
    ),
  },
  {
    id: "przyklad-4",
    imie: "Grzegorz",
    telefon: "500 000 104",
    kiedy: (dni) => ({ dzien: dni.find((d) => dzienTygodnia(d) === 6) ?? dni[2], start: 12 * 60 + 30 }),
    pilnosc: "planowe",
    notatka: { ...PUSTA_NOTATKA, rodzaj: "przeglad", opis: "Przegląd i usunięcie kamienia. Ostatnia wizyta ponad 3 lata temu." },
    rozmowa: rozmowa(
      "Przegląd i kamień, ostatnio ponad 3 lata temu, najlepiej w sobotę",
      "Dobrze, zapisuję przegląd z higienizacją. Poniżej są godziny w sobotę.",
    ),
  },
];

export function wizytyZRozmow(teraz: Termin): Wizyta[] {
  const dni = dniOtwarte({ ...teraz, start: 0 }, 12);
  return PRZYKLADY.map(({ kiedy, ...p }) => ({ ...p, termin: kiedy(dni), minuty: minutyWizyty(p.notatka.rodzaj) }));
}

export const przedzialWizyty = (w: Pick<Wizyta, "termin" | "minuty">): Przedzial => ({ ...w.termin, koniec: w.termin.start + w.minuty });

/** Imię, a gdy pacjent zostawił tylko adres, to adres. */
export const podpis = (w: Wizyta) => w.imie || w.email || "Pacjent";

export const jakoBlok = (w: Wizyta): Blok => ({
  ...przedzialWizyty(w),
  id: w.id,
  imie: podpis(w),
  sprawa: w.notatka.rodzaj ? USLUGI[w.notatka.rodzaj].sprawa : "wizyta",
});

export const wizytyPrzykladowe = (teraz: Termin): Blok[] => wizytyZRozmow(teraz).map(jakoBlok);

export type Terminarz = { teraz: Termin; dni: string[]; zajete: Blok[]; wolne: Termin[] };

/**
 * Jedno źródło wolnych godzin: z tej samej listy korzysta kalendarz na stronie i asystent na serwerze.
 * Wizyty pacjenta zna tylko jego przeglądarka, dlatego przychodzą osobno.
 */
export function ulozTerminarz(teraz: Termin = terazWWarszawie(), minuty?: number, pacjenta: Przedzial[] = []): Terminarz {
  const dni = dniOtwarte(teraz, DNI_W_WIDOKU * OSTATNI_WIDOK);
  const zajete = grafik(dni, wizytyPrzykladowe(teraz));
  return { teraz, dni, zajete, wolne: wolneTerminy(dni, [...zajete, ...pacjenta], teraz, minuty) };
}

/** Czy zapisana wizyta zmieści się o swojej godzinie także z inną długością. Jej samej nie liczymy jako przeszkody. */
export function zmiesciSieNadal(zapisana: Termin, minuty: number, pacjenta: Przedzial[], teraz: Termin): boolean {
  const { zajete } = ulozTerminarz(teraz);
  return miesciSie(zapisana, minuty, [...zajete, ...pacjenta.filter((p) => !tenSam(p, zapisana))]);
}
