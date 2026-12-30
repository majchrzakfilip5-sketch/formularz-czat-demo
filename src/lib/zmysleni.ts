/** Zmyśleni pacjenci do przycisków „Tylko w demo”. Każdy przychodzi z czymś innym, żeby było widać różne rozmowy. */
export type Zmyslony = { imie: string; telefon: string; zdanie: string };

export const ZMYSLENI: Zmyslony[] = [
  { imie: "Anna", telefon: "500 000 000", zdanie: "odkleiła mi się korona z górnej czwórki, a mąż odbiera dzieci tylko we wtorki i czwartki" },
  { imie: "Marek", telefon: "500 100 200", zdanie: "coś mnie ciągnie na dole po prawej, jak piję kawę, a w piątek lecę na tydzień do Londynu" },
  { imie: "Ola", telefon: "500 300 400", zdanie: "synek ma 6 lat, uderzył się w jedynkę na sankach i trochę się rusza" },
  { imie: "Tomasz", telefon: "500 210 310", zdanie: "wypadła mi plomba z dolnej szóstki po lewej, nie boli, ale ciągle zahaczam o nią językiem" },
  { imie: "Magda", telefon: "500 120 450", zdanie: "chcę przegląd i czyszczenie z kamienia, najlepiej w sobotę rano" },
  { imie: "Kuba", telefon: "500 640 120", zdanie: "boli mnie dolna ósemka i spuchło mi dziąsło, w nocy prawie nie spałem" },
  { imie: "Zofia", telefon: "500 770 330", zdanie: "od tygodnia boli mnie górny ząb przy zimnym, a biorę Xarelto" },
  { imie: "Natalia", telefon: "500 480 910", zdanie: "ukruszyła mi się jedynka, a za tydzień mam rozmowę o pracę" },
  { imie: "Iwona", telefon: "500 590 080", zdanie: "nie byłam u dentysty 8 lat i chyba mam kilka dziur" },
  { imie: "Adam", telefon: "500 860 240", zdanie: "brakuje mi dolnej szóstki po prawej, ile kosztuje implant? mogę tylko po 16" },
];

export const zmyslonyEmail = (imie: string) => `${imie.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").toLowerCase()}@example.com`;

/** Rozmowa zaczęta zdaniem Iwony kończy się danymi Iwony, a własna kimkolwiek. */
export const tenPacjent = (pierwszaWiadomosc = "") => ZMYSLENI.find((p) => p.zdanie === pierwszaWiadomosc) ?? losowyPacjent();

let talia: Zmyslony[] = [];
let ostatni: Zmyslony | null = null;
/** Losowo, ale nikt nie wraca, zanim nie przejdą wszyscy, i nigdy ta sama osoba dwa razy pod rząd. */
export function losowyPacjent(): Zmyslony {
  if (!talia.length) {
    talia = [...ZMYSLENI];
    for (let i = talia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [talia[i], talia[j]] = [talia[j], talia[i]];
    }
    if (talia.at(-1) === ostatni) talia.reverse();
  }
  return (ostatni = talia.pop()!);
}

const DZIECI = ["Zosia", "Janek", "Hania", "Staś"];
/** Imiona do karty dla kilku osób, każde inne. */
export const zmyslonaRodzina = (ile: number, dzieci: boolean) => (dzieci ? DZIECI : ZMYSLENI.map((p) => p.imie)).slice(0, ile);
