import {
  BEZ_WARUNKOW, dopasujGodziny, dzienMiesiaca, dzienTygodnia, dzienZTekstu, godzina, saWarunki, uprosc, warunkiZTekstu, type Termin,
} from "./kalendarz.ts";
import { kartaBezAi } from "./karta-bez-ai.ts";
import { faktOKlinice } from "./klinika.ts";
import { ulozTerminarz } from "./przyklady.ts";
import { PUSTA_NOTATKA, scalNotatke, type Granica, type Notatka, type Pilnosc, type Rozumienie, type WaznaRzecz, type Zapytanie } from "./schemat.ts";
import { TEKSTY, zdanie } from "./teksty.ts";
import { minutyWizyty, RODZAJE as RODZAJE_WIZYT, USLUGI, type Rodzaj } from "./uslugi.ts";

/**
 * Prostsza rozmowa po słowach kluczowych. Zastępuje model, gdy nie ma klucza, środków albo połączenia,
 * a w teście jakości jest punktem odniesienia: AI ma sens tylko wtedy, gdy rozumie wyraźnie więcej.
 */

const RODZAJE: [Rodzaj, RegExp][] = [
  ["dziecko", /\b(dzieck\w*|dziecia\w*|cork\w*|coreczk\w*|syn|syna|synek|synka|synowi)\b/],
  ["kanalowe", /kanalow/],
  ["implant", /implant|\bbrak(uje|u)?\b.*\bzeb|\bnie mam (dolnej|gornej|zeba|jednego)/],
  ["licowka", /licowk/],
  ["bonding", /bonding/],
  ["bol", /\bwybi\w+/],
  ["wypelnienie", /(?:odkle|wypad|spad)\w+.*koron|koron.*(?:odkle|wypad|spad)|zlama|zlamal|ukrusz|odlam|odprysn|pekl|peknie|plomb|dziur|\bwypelnienie\b/],
  ["bol", /\bbol|\bciagn|\brusza|\bkluj|\brwie|\bcmi|nadwrazliw|\bzimn|\bciepl|spuch|opuch|puchn|ropi/],
  ["przeglad", /przeglad|kontrol|kamien|\bosad|higieniz|czyszczen|skaling|piaskow|dziasl|dawno/],
  ["konsultacja", /konsultac|wyglad|wybiel|krzyw|\bboje sie|strach|panik/],
];

const WAZNE: [WaznaRzecz["co"], RegExp][] = [
  ["leki", /\bbiore\b|xarelto|warfaryn|acenokumarol|eliquis|heparyn|rozrzedza|na krzepliwosc/],
  ["choroba", /rozrusznik|cukrzyc|nadcisnieni|\bserc|padaczk|astm|hemofili|osteoporoz/],
  ["ciąża", /\bciaz|karmie piersia/],
  ["uczulenie", /uczul|alergi/],
  ["lęk", /\bboje sie|\bboi sie|strach|panik|fobi/],
];

const OKAZJE: [co: string, przed: string, wzor: RegExp][] = [
  ["ślub", "ślubem", /\bslub/], ["wesele", "weselem", /\bwesel/], ["wyjazd", "wyjazdem", /\bwyjazd|\bwyjezdz|\burlop|\bwakacj/],
  ["wylot", "wylotem", /\bwylot|\bwylatuj|\blece\b/], ["rozmowa o pracę", "rozmową o pracę", /rozmow\w* (o prace|kwalifik)/],
  ["egzamin", "egzaminem", /\begzamin|\bmatur|\bobron/], ["studniówka", "studniówką", /studniowk/], ["chrzciny", "chrzcinami", /\bchrzcin/],
  ["komunia", "komunią", /\bkomuni/], ["sesja zdjęciowa", "sesją zdjęciową", /sesj\w* (zdjec|foto)/], ["występ", "występem", /\bwystep|\bkoncert/],
];

const MEDYCZNE = /\blek(i|ow|ach|u)?\b|tablet|antybiotyk|ibuprom|ketonal|apap|przeciwbol|rozrusznik|\bciaz|karmie|znieczuleni|uczul|alergi|xarelto|cukrzyc|nadcisnieni|\bserc|po zabiegu|chorob/;

/** Kawałki zdania w oryginalnym zapisie, żeby cytat dla dentysty był dosłowny. */
const czesci = (tekst: string) => tekst.split(/[,.;!?\n]+|\s(?:a|ale|i|oraz|bo|więc)\s/).map((c) => c.trim()).filter(Boolean);

function znajdzGranice(tekst: string, dzis: string): { granica: Granica | null; reszta: string } {
  for (const c of czesci(tekst)) {
    const co = OKAZJE.find(([, , wzor]) => wzor.test(uprosc(c)))?.[0];
    const dzien = co ? dzienZTekstu(c, dzis) : null;
    if (co && dzien) return { granica: { co, dzien }, reszta: tekst.replace(c, " ") };
  }
  return { granica: null, reszta: tekst };
}

function nasilenie(t: string, pytano: boolean): number | null {
  const m = t.match(/\b(\d{1,2}) ?(?:\/|na) ?10\b/) ?? t.match(/\bboli\w*(?: tak)?(?: na)? (\d{1,2})\b/) ?? (pytano ? t.match(/\b(\d{1,2})\b/) : null);
  return m && Number(m[1]) <= 10 ? Number(m[1]) : null;
}

const poLudzku = (t: Termin) => `${dzienTygodnia(t.dzien) === 2 ? "we" : "w"} ${BIERNIK[dzienTygodnia(t.dzien)]} ${dzienMiesiaca(t.dzien)} o ${godzina(t.start)}`;
const BIERNIK = ["niedzielę", "poniedziałek", "wtorek", "środę", "czwartek", "piątek", "sobotę"];

/** Notatka ma najwyżej 400 znaków i nie urywa się w środku słowa. */
const skroc = (opis: string) => (opis.length <= 400 ? opis : `${opis.slice(0, 397).replace(/\s+\S*$/, "")}...`);

const PIERWSZE_ZDANIE: Record<Rodzaj, string> = {
  bol: "Przykro mi, to potrafi zepsuć cały dzień.",
  wypelnienie: "Da się to odbudować, a jak dokładnie, oceni dentysta.",
  dziecko: "Pierwsza wizyta jest krótka i bez pośpiechu.",
  konsultacja: "Zacznijmy od krótkiej konsultacji, dentysta obejrzy zęby i ułoży plan.",
  przeglad: "Dobrze, umówmy przegląd.",
  kanalowe: "Dobrze, na leczenie kanałowe potrzeba 90 minut.",
  bonding: "Dobrze, na bonding potrzeba 90 minut.",
  licowka: "Dobrze, porozmawiajmy o licówkach.",
  implant: "Dobrze, zacznijmy od rozmowy o implancie i zdjęcia.",
};
const PYTAM_O_PORE = "Kiedy najlepiej umówić wizytę, rano czy raczej po południu?";
const PROPOZYCJA_PYTANIA = "Mogę zapytać dentystę, czy znajdzie czas poza godzinami pracy. Zapytać?";

const ZGODA = /^(?:tak|ok\w*|dobra|dobrze|jasne|pewnie|super|spoko|pasuje|moze byc|biore|prosze|chce|zapytaj|poprosze|yes|sure)\b/;
const ODMOWA = /nie pasuj|nie moge|nie dam rady|nie da rady|zadn\w*|\binn\w+|^nie\b|odpada|za pozno|za wczesnie/;

/** Która z zaproponowanych godzin została wybrana: po godzinie, po dniu albo po kolejności. */
function wybrana(t: string, proponowane: Termin[], dzis: string): Termin | null {
  if (!proponowane.length || ODMOWA.test(t)) return null;
  const pory = [...t.matchAll(/(?<!\d)(\d{1,2})(?:[:.](\d{2}))?(?!\d)/g)].map((m) => Number(m[1]) * 60 + Number(m[2] ?? 0));
  const poGodzinie = proponowane.filter((p) => pory.includes(p.start) || (pory.includes(p.start - (p.start % 60)) && !/[:.]\d{2}/.test(t)));
  if (poGodzinie.length === 1) return poGodzinie[0];
  const dzien = dzienZTekstu(t, dzis);
  const poDniu = proponowane.filter((p) => dzien !== null && dzienTygodnia(p.dzien) === dzienTygodnia(dzien));
  if (poDniu.length === 1 && !pory.length) return poDniu[0];
  if (/\bpierwsz/.test(t)) return proponowane[0];
  if (/\bdrug/.test(t)) return proponowane[1] ?? null;
  return ZGODA.test(t) && proponowane.length === 1 ? proponowane[0] : null;
}

export function zrozumBezAi(dane: Zapytanie, teraz: Termin): Rozumienie {
  const wpis = dane.messages.at(-1);
  const odDentysty = wpis?.role === "dentysta";
  const ostatnia = odDentysty ? "" : (wpis?.content ?? "");
  const poprzednia = dane.messages.findLast((m) => m.role === "assistant")?.content ?? "";
  const { granica: nowaGranica, reszta } = znajdzGranice(ostatnia, teraz.dzien);
  const granica = nowaGranica ?? dane.granica;
  const t = uprosc(ostatnia);

  const zCennika = RODZAJE_WIZYT.find((r) => USLUGI[r].zdanie === ostatnia) ?? null;
  const nowa = dane.umowiona !== null && (zCennika !== null || /\bkolejn|jeszcze jedn|drug\w+ (wizyt|osob)|\bdla (meza|zony|corki|syna|mamy|taty|dziecka|mnie)\b|\btez (chc|potrzeb)/.test(t));
  const znany = nowa ? null : dane.notatka.rodzaj;
  const { karta, leczenie } = kartaBezAi(ostatnia, nowa ? PUSTA_NOTATKA : dane.notatka);
  // „Była leczona kanałowo” mówi, co już zrobiono, a nie z czym pacjent przychodzi.
  const zCzym = leczenie ? t.replace(uprosc(leczenie), " ") : t;
  const wykryty = RODZAJE.find(([, wzor]) => wzor.test(zCzym))?.[0] ?? null;
  // Dopowiedzenie w trakcie rozmowy nie zmienia wizyty, chyba że wcześniej była tylko konsultacja.
  const rodzaj = zCennika ?? (znany && znany !== "konsultacja" ? null : wykryty);

  const sila = nasilenie(t, /od 0 do 10/.test(poprzednia));
  const wazne = WAZNE.flatMap(([co, wzor]): WaznaRzecz[] => {
    const cytat = czesci(ostatnia).find((c) => wzor.test(uprosc(c)));
    return cytat ? [{ co, cytat }] : [];
  });
  const od = ostatnia.match(/\bod (?:wczoraj|dziś|dzisiaj|rana|tygodnia|miesiąca|roku|dawna|(?:kilku|paru|dwóch|trzech) \p{L}+|\d+ \p{L}+)/iu)?.[0] ?? null;

  const doGodzin = uprosc(reszta).replace(/\b\d{1,2} ?(?:\/|na) ?10\b|\b\d+ ?(?:lat|rok|dni|tyg|mies|zl)\w*|\bod (?:poniedzialku|wtorku|srody|czwartku|piatku|soboty|wczoraj)\b/g, " ");
  const noweWarunki = sila === null ? warunkiZTekstu(doGodzin, teraz.dzien) : BEZ_WARUNKOW;
  const warunki = saWarunki(noweWarunki) ? noweWarunki : nowa ? BEZ_WARUNKOW : dane.warunki;
  const wybor = wybrana(t, dane.proponowane, teraz.dzien);

  const doSprawy = !wazne.length && !wybor && !saWarunki(noweWarunki) && t.length > 3 && !ZGODA.test(t) && !ODMOWA.test(t) && !/^(to wszystko|dziek)/.test(t);
  const nowaWiedza = Object.keys(karta).length > 0 || (doSprawy && sila === null && t.length > 12);
  const notatka: Partial<Notatka> = {
    ...karta,
    rodzaj,
    wazne,
    nasilenie: sila,
    odKiedy: od,
    // Notatka jest zawsze całością: znane zdania i to, co pacjent właśnie dopowiedział.
    ...(dane.notatka.opis === null || nowa
      ? { opis: rodzaj || wazne.length || granica || Object.keys(karta).length ? skroc(zdanie(ostatnia)) : null }
      : nowaWiedza && !dane.notatka.opis.includes(zdanie(ostatnia))
        ? { opis: skroc(`${dane.notatka.opis} ${zdanie(ostatnia)}`) }
        : {}),
  };

  const uraz = /\bwybi\w+|zlama|zlamal|ukrusz|odlam|pekl|spuch|opuch/.test(t) || rodzaj === "bol" || rodzaj === "wypelnienie";
  const pilnosc: Pilnosc | null =
    (sila ?? 0) >= 7 || (granica && uraz) || /\bwybi\w+|spuch|opuch|goraczk|nie do wytrzym/.test(t)
      ? "pilne"
      : rodzaj === "bol" || rodzaj === "wypelnienie"
        ? "wkrotce"
        : rodzaj
          ? "planowe"
          : null;

  const wynik = (reply: string, inne: Partial<Rozumienie> = {}): Rozumienie => ({
    ruch: "rozmowa", reply, jezyk: "pl", notatka, pilnosc, warunki, granica, pytanie: null, proponowane: [], termin: null, ...inne,
  });

  /** Dwie prawdziwe godziny w jednym zdaniu, tak jak podałby je człowiek. */
  const proponuj = (wstep: string, jakie = warunki, bez: Termin[] = []): Rozumienie => {
    const minuty = minutyWizyty(scalNotatke(dane.notatka, notatka).rodzaj);
    const wolne = ulozTerminarz(teraz, minuty, dane.zajete).wolne.filter((w) => !bez.some((b) => b.dzien === w.dzien && b.start === w.start));
    const przed = granica ? wolne.filter((w) => w.dzien < granica.dzien) : wolne;
    const { godziny, dokladnie } = dopasujGodziny(jakie, przed.length ? przed : wolne, minuty);
    const dwie = godziny.slice(0, 2);
    if (!dwie.length) return wynik(`${wstep} Najbliższe tygodnie są już pełne. ${PROPOZYCJA_PYTANIA}`);
    const poczatek = dokladnie || !saWarunki(jakie) ? "Mogę zaproponować" : "Dokładnie tak nic nie ma, ale najbliżej jest";
    return wynik(`${wstep} ${poczatek} ${dwie.map(poLudzku).join(" albo ")}. ${dwie.length > 1 ? "Która godzina pasuje?" : "Pasuje?"}`.trim(), { proponowane: dwie });
  };

  if (odDentysty) {
    const odmowil = dane.prosby.at(-1)?.stan === "odmowa";
    return dane.umowiona ? wynik("Czy mogę pomóc w czymś jeszcze?") : proponuj(odmowil ? "Szkoda, ale poszukajmy zwykłej godziny." : "Czy umawiamy wizytę?");
  }
  if (/człowiek|botem|\bbot\b|\bai\b|automat/i.test(ostatnia)) {
    return wynik("Odpowiada tu automat, a trudniejsze sprawy przekazuje dentyście. W czym mogę pomóc?");
  }
  if (poprzednia.includes(PROPOZYCJA_PYTANIA) && ZGODA.test(t)) {
    return wynik(`Dobrze, zapytam dentystę. ${TEKSTY.pl.poleEmail}`, { ruch: "zapytaj_dentyste" });
  }
  if (wybor) return wynik(dane.umowiona ? `Dobrze, ${poLudzku(wybor)}.` : TEKSTY.pl.wybrano(wybor), { termin: wybor });

  if (dane.umowiona && !nowa) {
    if (/odwola|rezygnuj|nie przyjd/.test(t)) return wynik("Dobrze, odwołuję. W razie potrzeby wystarczy znów napisać.", { ruch: "odwolaj" });
    if (saWarunki(noweWarunki)) return proponuj("Dobrze, zmieńmy godzinę.", noweWarunki);
    if (/przeloz|przesun|zmien|\binn\w+ (godz|termin|dzien)|\bwole\b|nie pasuj|nie moge/.test(t)) return wynik("Dobrze, zmieńmy godzinę. Kiedy będzie lepiej?");
  }
  if (ostatnia.includes("?") && MEDYCZNE.test(t)) {
    return wynik(`Tego nie będę zgadywać, to pytanie do dentysty. ${TEKSTY.pl.poleEmail}`, { ruch: "zapytaj_dentyste", pytanie: zdanie(ostatnia) });
  }
  const fakt = faktOKlinice(t);
  if (fakt && (ostatnia.includes("?") || /\b(?:czy|da sie|mozna|macie|jest|gdzie|jak)\b/.test(t))) return wynik(fakt);
  const kwota = /\bile (?:kosztuje|to|za)|\bcen[aey]\b|\bkoszt/.test(t) ? (wykryty ?? dane.notatka.rodzaj) : null;
  if (kwota) return wynik(`${USLUGI[kwota].nazwa}: ${USLUGI[kwota].cena}. Dokładną cenę poda dentysta po badaniu. Umówić wizytę?`);

  const sprawa = rodzaj ?? znany;
  if (dane.proponowane.length && ODMOWA.test(t) && !saWarunki(noweWarunki)) {
    // Dopiero teraz: zwykłe godziny nie pasują, a sprawa nie może czekać.
    return dane.pilnosc === "pilne" && granica
      ? wynik(`Rozumiem. ${PROPOZYCJA_PYTANIA}`)
      : proponuj("To może inaczej.", warunki, dane.proponowane);
  }
  if (nowa && !rodzaj) return wynik("Dobrze, umówmy kolejną wizytę. Z czym tym razem?", { ruch: "nowa_wizyta" });
  if (rodzaj && rodzaj !== znany) {
    const lek = rodzaj === "konsultacja" && wazne.some((w) => w.co === "lęk");
    const wstep = [
      lek ? "Dobrze o tym wiedzieć. Dentysta przeczyta to przed wizytą i zacznie spokojnie." : PIERWSZE_ZDANIE[rodzaj],
      nowaGranica && `Poszukajmy godziny jeszcze przed ${OKAZJE.find(([co]) => co === nowaGranica.co)?.[1]}.`,
    ].filter(Boolean).join(" ");
    const o = dane.termin ? wynik(wstep) : saWarunki(noweWarunki) ? proponuj(wstep) : wynik(`${wstep} ${PYTAM_O_PORE}`);
    return nowa ? { ...o, ruch: "nowa_wizyta" } : o;
  }
  if (saWarunki(noweWarunki)) return sprawa ? proponuj("") : wynik("Zapamiętam tę porę. Jaki jest powód wizyty?");
  if (sprawa) {
    const wstep = wazne.length ? "Dziękuję, to ważne. Dentysta zobaczy to na samej górze notatki." : sila !== null ? "Dziękuję, zapisane." : "Dziękuję, dopiszę to dla dentysty.";
    if (dane.umowiona || dane.termin) return wynik(wstep);
    return (sila ?? 0) >= 7 || ZGODA.test(t) || poprzednia.includes(PYTAM_O_PORE) ? proponuj(ZGODA.test(t) ? "" : wstep) : wynik(`${wstep} ${PYTAM_O_PORE}`);
  }
  return wynik("Proszę napisać trochę więcej: co się dzieje albo jaki jest powód wizyty.");
}
