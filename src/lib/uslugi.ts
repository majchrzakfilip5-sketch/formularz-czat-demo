/** Jedyne źródło wiedzy o wizytach: korzystają z niego cennik, kalendarz, asystent i panel dentysty. */
export const RODZAJE = [
  "bol", "przeglad", "wypelnienie", "kanalowe", "bonding", "licowka", "implant", "dziecko", "konsultacja",
] as const;
export type Rodzaj = (typeof RODZAJE)[number];

type Usluga = {
  nazwa: string;
  opis: string;
  cena: string;
  minuty: 30 | 60 | 90;
  /** Krótka nazwa w kalendarzu dentysty. */
  sprawa: string;
  /** Pierwsza wiadomość pacjenta, gdy zaczyna od tej pozycji w cenniku. */
  zdanie: string;
  /** Dla dentysty: co przygotować przed wizytą. */
  przygotuj: string;
  /** Dla asystenta: kiedy wybrać tę wizytę. */
  kiedy: string;
};

const nb = "\u00a0";

export const USLUGI: Record<Rodzaj, Usluga> = {
  bol: {
    nazwa: "Wizyta z bólem",
    opis: `W${nb}najbliższym wolnym terminie`,
    cena: "od 250 zł",
    minuty: 60,
    sprawa: "ból",
    zdanie: "Boli mnie ząb",
    przygotuj: "Zdjęcie RTG bolącego zęba i znieczulenie",
    kiedy: "każdy ból, nadwrażliwość, opuchlizna, wybity ząb. Także wtedy, gdy ktoś sam zgaduje przyczynę",
  },
  przeglad: {
    nazwa: "Przegląd i\u00a0higienizacja",
    opis: `Kontrola, usunięcie kamienia i${nb}osadu`,
    cena: "350 zł",
    minuty: 60,
    sprawa: "higienizacja",
    zdanie: "Chcę zrobić przegląd i higienizację",
    przygotuj: "Zestaw do higienizacji",
    kiedy: "kontrola bez bólu, kamień, osad, krwawiące dziąsła, długa przerwa od ostatniej wizyty",
  },
  wypelnienie: {
    nazwa: "Wypełnienie",
    opis: "Ubytek, ukruszony albo złamany ząb",
    cena: "od 300 zł",
    minuty: 60,
    sprawa: "wypełnienie",
    zdanie: "Ukruszył mi się ząb",
    przygotuj: "Dobór koloru, materiał do odbudowy i znieczulenie",
    kiedy: "ząb ukruszony, złamany albo bez kawałka, dziura w zębie, plomba, korona lub mostek, które wypadły albo się ruszają, o ile ból nie jest główną sprawą",
  },
  kanalowe: {
    nazwa: "Leczenie kanałowe",
    opis: `Pod mikroskopem, w${nb}znieczuleniu`,
    cena: "od 1200 zł",
    minuty: 90,
    sprawa: "leczenie kanałowe",
    zdanie: "Potrzebuję leczenia kanałowego",
    przygotuj: "Mikroskop, koferdam i zdjęcie RTG zęba",
    kiedy: "tylko gdy ktoś pisze, że lekarz już je zalecił albo zaczął",
  },
  bonding: {
    nazwa: "Bonding, jeden ząb",
    opis: `Poprawa kształtu i${nb}koloru`,
    cena: "od 600 zł",
    minuty: 90,
    sprawa: "bonding",
    zdanie: "Chcę poprawić wygląd zębów, myślę o bondingu",
    przygotuj: "Dobór koloru i zdjęcia przed zabiegiem",
    kiedy: "ktoś wprost prosi o bonding",
  },
  licowka: {
    nazwa: "Licówka porcelanowa",
    opis: "Cienka warstwa na przód zęba",
    cena: "od 2200 zł",
    minuty: 60,
    sprawa: "licówka",
    zdanie: "Chcę poprawić wygląd zębów, myślę o licówkach",
    przygotuj: "Zdjęcia uśmiechu i skaner do planu",
    kiedy: "ktoś wprost prosi o licówki",
  },
  implant: {
    nazwa: "Implant z\u00a0koroną",
    opis: `W${nb}miejsce brakującego zęba`,
    cena: "od 6500 zł",
    minuty: 60,
    sprawa: "implant",
    zdanie: "Brakuje mi zęba, chcę zapytać o implant",
    przygotuj: "Zdjęcie panoramiczne albo skierowanie na tomografię",
    kiedy: "brakuje całego zęba, pytanie o implant",
  },
  dziecko: {
    nazwa: "Pierwsza wizyta dziecka",
    opis: `Spokojnie i${nb}bez pośpiechu`,
    cena: "200 zł",
    minuty: 30,
    sprawa: "wizyta dziecka",
    zdanie: "Chcę umówić pierwszą wizytę dziecka",
    przygotuj: "Spokojny początek: najpierw pokazać gabinet, potem badanie",
    kiedy: "sprawa dotyczy dziecka, także gdy je boli",
  },
  konsultacja: {
    nazwa: "Konsultacja",
    opis: `Badanie i${nb}plan leczenia z${nb}ceną`,
    cena: "200 zł",
    minuty: 30,
    sprawa: "konsultacja",
    zdanie: "Chcę umówić konsultację",
    przygotuj: "Badanie i plan leczenia z cenami",
    kiedy: "wygląd zębów bez wybranego zabiegu, ósemka, która nie boli, sam lęk przed dentystą, druga opinia i wszystko, czego nie da się pewnie dopasować",
  },
};

/** Wszystkie kwoty, które wolno podać pacjentowi. */
export const KWOTY = new Set(Object.values(USLUGI).map((u) => Number(u.cena.replace(/\D/g, ""))));

/** Zanim wiadomo, jaka to wizyta, kalendarz liczy godzinę. */
export const minutyWizyty = (rodzaj: Rodzaj | null) => (rodzaj ? USLUGI[rodzaj].minuty : 60);
