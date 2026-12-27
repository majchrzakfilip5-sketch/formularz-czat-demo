import { czyAlarm, ODPOWIEDZ_ALARMU } from "./alarm.ts";
import { PUSTY_LEAD, type Lead, type OdpowiedzModelu, type Pilnosc, type Wiadomosc } from "./schemat.ts";

const DOKONCZ = "Chcę dokończyć umawianie";

type Stan = { lead: Lead; pilnosc: Pilnosc };
type Krok = {
  reply: string;
  /** Pytanie o porę wizyty. Zbędne, gdy godzina jest już wybrana w kalendarzu. */
  oTermin?: true;
  podpowiedzi: string[];
  zapisz: (odpowiedz: string, stan: Stan) => Stan;
};
type Sciezka = { start: (tekst: string) => Stan; kroki: Krok[]; koniec: string };

const wLeadzie = (stan: Stan, zmiany: Partial<Lead>): Stan => ({
  ...stan,
  lead: { ...stan.lead, ...zmiany },
});

const dopisz = (stare: string | null, nowe: string) => (stare ? `${stare} ${nowe}` : nowe);
const zdanie = (t: string) => {
  const s = t.trim();
  return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");
};
const zaprzecza = (t: string) => /^(nie|nic|bez|brak|raczej nie|żadn)/i.test(t.trim());

function liczbaZeSkali(t: string): number | null {
  const n = Number(t.match(/\d+/)?.[0] ?? NaN);
  return n >= 0 && n <= 10 ? n : null;
}

const krokTermin = (reply: string): Krok => ({
  reply,
  oTermin: true,
  podpowiedzi: ["Jutro rano", "W tym tygodniu po 16", "Dowolny termin"],
  zapisz: (o, s) => wLeadzie(s, { preferowanyTermin: o }),
});

const BOL: Sciezka = {
  start: () => ({
    lead: { ...PUSTY_LEAD, temat: "bol", opis: "Ból zęba od wczoraj.", odKiedy: "od wczoraj" },
    pilnosc: "wkrotce",
  }),
  kroki: [
    {
      reply: "Ból zęba potrafi zepsuć cały dzień, przykro mi. Jak mocno boli w skali od 0 do 10?",
      podpowiedzi: ["Około 4", "Około 7", "Prawie nie do wytrzymania"],
      zapisz: (o, s) => {
        const n = liczbaZeSkali(o);
        const mocno = n === null ? /wytrzyma|bardzo|okropn|strasz/i.test(o) : n >= 7;
        const lead = n === null ? { uwagi: zdanie(`Siła bólu: ${o}`) } : { nasilenie: n };
        return { ...wLeadzie(s, lead), pilnosc: mocno ? "pilne" : s.pilnosc };
      },
    },
    {
      reply: "Dziękuję, to pomoże ocenić, jak szybko trzeba działać. Czy widać opuchliznę albo jest gorączka?",
      podpowiedzi: ["Nie, tylko ból", "Lekka opuchlizna", "Mam gorączkę"],
      zapisz: (o, s) => ({
        ...wLeadzie(s, { uwagi: dopisz(s.lead.uwagi, zaprzecza(o) ? "Bez opuchlizny i gorączki." : zdanie(o)) }),
        pilnosc: zaprzecza(o) ? s.pilnosc : "pilne",
      }),
    },
    krokTermin("Zapisane dla dentysty. Kiedy pasuje Ci wizyta?"),
  ],
  koniec:
    "Dziękuję, dentysta przeczyta to przed wizytą. Poniżej są wolne godziny.",
};

const WYGLAD: Sciezka = {
  start: () => ({
    lead: { ...PUSTY_LEAD, temat: "estetyka", opis: "Chce poprawić wygląd zębów." },
    pilnosc: "planowe",
  }),
  kroki: [
    {
      reply: "Jasne. Co najbardziej chcesz zmienić: kolor, kształt czy coś innego?",
      podpowiedzi: ["Kolor", "Kształt", "Przerwę między zębami"],
      zapisz: (o, s) => wLeadzie(s, { cel: o }),
    },
    {
      reply: "Dobrze wiedzieć, od tego dentysta zacznie rozmowę. Czy jest jakaś okazja albo termin, na który Ci zależy?",
      podpowiedzi: ["Ślub w maju", "Bez konkretnej okazji", "Jak najszybciej"],
      zapisz: (o, s) => wLeadzie(s, { uwagi: zdanie(`Okazja lub termin: ${o}`) }),
    },
    {
      ...krokTermin("To pomoże ułożyć plan. Kiedy pasuje Ci konsultacja?"),
      podpowiedzi: ["W przyszłym tygodniu", "W sobotę rano", "Po południu, dowolny dzień"],
    },
  ],
  koniec:
    "Dziękuję, dentysta będzie znać Twój cel jeszcze przed konsultacją. Poniżej są wolne godziny.",
};

const PRZEGLAD: Sciezka = {
  start: () => ({
    lead: { ...PUSTY_LEAD, temat: "przeglad", opis: "Dawno nie było wizyty, chce zrobić przegląd." },
    pilnosc: "planowe",
  }),
  kroki: [
    {
      reply: "Dobrze, że piszesz. Kiedy mniej więcej była ostatnia wizyta?",
      podpowiedzi: ["Około 2 lata temu", "Ponad 5 lat temu", "Nie pamiętam"],
      zapisz: (o, s) => wLeadzie(s, { ostatniaWizyta: o }),
    },
    {
      reply: "Bez obaw, od tego jest przegląd. Czy coś Cię teraz niepokoi?",
      podpowiedzi: ["Nic konkretnego", "Krwawią mi dziąsła", "Boję się dentysty"],
      zapisz: (o, s) => (zaprzecza(o) ? s : wLeadzie(s, { uwagi: zdanie(o) })),
    },
    krokTermin("Zapisane. Kiedy pasuje Ci wizyta?"),
  ],
  koniec:
    "Dziękuję, to wystarczy, żeby umówić przegląd. Poniżej są wolne godziny.",
};

const OGOLNA: Sciezka = {
  start: (tekst) => ({
    lead: { ...PUSTY_LEAD, temat: "inne", opis: zdanie(tekst) },
    pilnosc: "wkrotce",
  }),
  kroki: [
    {
      reply: "Dziękuję, zapisane. Od kiedy to trwa?",
      podpowiedzi: ["Od kilku dni", "Od kilku miesięcy", "Trudno powiedzieć"],
      zapisz: (o, s) => wLeadzie(s, { odKiedy: o }),
    },
    {
      reply: "Rozumiem. Czy dentysta powinien wiedzieć o czymś jeszcze, na przykład o alergii albo lęku przed wizytą?",
      podpowiedzi: ["Nie, to wszystko", "Mam alergię na lek", "Boję się dentysty"],
      zapisz: (o, s) => (zaprzecza(o) ? s : wLeadzie(s, { uwagi: zdanie(o) })),
    },
    krokTermin("Zapisane. Kiedy pasuje Ci wizyta?"),
  ],
  koniec: "Dziękuję, dentysta przeczyta to przed wizytą. Poniżej są wolne godziny.",
};

/** Ta sama ścieżka rozmowy, ale zaczęta innym zdaniem, więc z inną notatką. */
const zNotatka = (s: Sciezka, zmiany: Partial<Lead>): Sciezka => ({ ...s, start: (t) => wLeadzie(s.start(t), zmiany) });

const STARTY: Record<string, Sciezka> = {
  "od wczoraj boli mnie ząb": BOL,
  "chcę poprawić wygląd zębów": WYGLAD,
  "dawno nie było mnie u dentysty": PRZEGLAD,
  // zdania z listy usług
  "chcę umówić pierwszą wizytę dziecka": {
    ...OGOLNA,
    start: () => ({ lead: { ...PUSTY_LEAD, temat: "przeglad", opis: "Pierwsza wizyta dziecka." }, pilnosc: "planowe" }),
    kroki: [
      {
        reply: "Super, pierwsza wizyta jest spokojna i bez pośpiechu. Ile lat ma dziecko?",
        podpowiedzi: ["2-3 lata", "4-6 lat", "7 lat lub więcej"],
        zapisz: (o, s) => wLeadzie(s, { uwagi: zdanie(`Wiek dziecka: ${o}`) }),
      },
      {
        reply: "Dziękuję. Czy coś je boli albo czegoś się boi?",
        podpowiedzi: ["Nie, to kontrola", "Boi się dentysty", "Czasem boli je ząb"],
        zapisz: (o, s) => (zaprzecza(o) ? s : wLeadzie(s, { uwagi: dopisz(s.lead.uwagi, zdanie(o)) })),
      },
      OGOLNA.kroki[2],
    ],
  },
  "boli mnie ząb": zNotatka(BOL, { opis: "Ból zęba.", odKiedy: null }),
  "chcę zrobić przegląd i higienizację": zNotatka(PRZEGLAD, { opis: "Chce zrobić przegląd i higienizację." }),
  "chcę poprawić wygląd zębów, myślę o bondingu": zNotatka(WYGLAD, { opis: "Chce poprawić wygląd zębów, myśli o bondingu." }),
  "chcę umówić konsultację": zNotatka(PRZEGLAD, { opis: "Chce umówić konsultację." }),
  "chcę poprawić wygląd zębów, myślę o licówkach": zNotatka(WYGLAD, { opis: "Chce poprawić wygląd zębów, myśli o licówkach." }),
};

/** Cała rozmowa jest liczona od nowa z historii, więc serwer niczego nie musi pamiętać. */
export function odpowiedzZeScenariusza(wiadomosci: Wiadomosc[], znany: Lead = PUSTY_LEAD): OdpowiedzModelu {
  const [pierwsza, ...kolejne] = wiadomosci.filter((w) => w.role === "user").map((w) => w.content);
  const sciezka = STARTY[pierwsza.toLowerCase().replace(/[.!]+$/, "")] ?? OGOLNA;
  const odpowiedzi = kolejne.filter((t) => t !== DOKONCZ && !czyAlarm(t));

  const stan = sciezka.kroki
    .slice(0, odpowiedzi.length)
    .reduce((s, krok, i) => krok.zapisz(odpowiedzi[i], s), sciezka.start(pierwsza));

  if (czyAlarm(kolejne.at(-1) ?? pierwsza)) {
    return { reply: ODPOWIEDZ_ALARMU, ...stan, pilnosc: "pilne", podpowiedzi: [DOKONCZ], terminy: [], stage: "alarm" };
  }
  const krok = sciezka.kroki[odpowiedzi.length];
  if (!krok || (krok.oTermin && znany.preferowanyTermin)) {
    return { reply: sciezka.koniec, ...stan, podpowiedzi: [], terminy: [], stage: "termin" };
  }
  return { reply: krok.reply, ...stan, podpowiedzi: krok.podpowiedzi, terminy: [], stage: "rozmowa" };
}
