import {
  BEZ_WARUNKOW, dodajDni, minutyMiedzy, dopasujGodziny, dzienMiesiaca, dzienTygodnia, godzina, miesciSie, najblizszaWolna, nazwaDnia, OTWARCIE, ZAMKNIECIE, saWarunki, spelnia, tenSam, uprosc,
  type Termin, type Warunki,
} from "./kalendarz.ts";
import { bezZakazanych } from "./bez-zapisu.ts";
import { kalendarzSlowami } from "./prompt.ts";
import { chceWczesniej, proponujePytanie, prosiOPytanieOTermin, ulozProsbe, ulozProsbeOWczesniej } from "./prosby.ts";
import { ulozTerminarz } from "./przyklady.ts";
import {
  PUSTA_NOTATKA, scalNotatke, type Granica, type Notatka, type OdpowiedzApi, type Pilnosc, type Rozumienie, type SzkicProsby, type Zapytanie,
} from "./schemat.ts";
import { wyciek } from "./straz.ts";
import { DOSC_PYTAN, ilePytanOZab, odmawiaPowodu, ileOsob, nieWieKtory, pytaDrugiRaz, pytaKtory, pytanieOSprawe, rodzajDlaDzieci, sprzecznosc, stanZeba } from "./pytania.ts";
import { naZdania, TEKSTY } from "./teksty.ts";
import { KWOTY, minutyWizyty } from "./uslugi.ts";
import { oCudzych } from "./zmiana.ts";

/**
 * Rozmowę prowadzi model, a ten plik pilnuje tylko faktów i bezpieczeństwa: godzin, cen, leków, poufności, notatki
 * i nagłych przypadków. Nie wycina pytań, nie dokleja godzin i nie poprawia stylu. Gdy model się pomyli, dostaje od
 * `bledyOdpowiedzi` powód i pisze wiadomość jeszcze raz. Dopiero po drugiej pomyłce `zastosujZasady` usuwa samo fałszywe zdanie.
 */
export const SILNY_BOL = 7;
const NAJDALSZA_GRANICA = 120;
const NAJWIECEJ_PYTAN_DO_DENTYSTY = 5;

const [CYRYLICA, LACINKA] = ["аеорсухіАЕОРСУХІ", "aeopcyxiAEOPCYXI"];
/** Model umie wstawić ukraińskie „е” w środek polskiego słowa. Wygląda tak samo, ale „uczulenie” przestaje być uczuleniem. */
export const bezObcychLiter = (tekst: string) =>
  tekst.replace(/\p{L}+/gu, (s) => (/\p{Script=Latin}/u.test(s) ? s.replace(/\p{Script=Cyrillic}/gu, (z) => LACINKA[CYRYLICA.indexOf(z)] ?? z) : s));

/** Myślniki w tekście modelu zdradzają maszynę, a po polsku i tak zwykle powinien tam stać przecinek. */
export function bezMyslnikow(tekst: string): string {
  return bezObcychLiter(tekst)
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
    .replace(/\s+[–—]\s*|[–—]\s+|(?<=\p{L})—(?=\p{L})/gu, ", ")
    .replace(/[–—]/g, "-")
    // Średnik sklejał dwa zdania w jedno. Osobno czyta się je normalnie.
    .replace(/;\s+(\p{L}|\d)/gu, (_, z: string) => `. ${z.toUpperCase()}`)
    .replace(/([?!])\.(?!\.)/g, "$1")
    .replace(/^[,\s]+/, "");
}

/** „Zaniedbała zęby” to ocena, nie fakt. Dentyście wystarczy, kiedy była ostatnia wizyta. */
const bezOcen = (tekst: string) => tekst.split(/(?<=[.!?])\s+/).filter((z) => !/zaniedb/i.test(z)).join(" ");
/** „Strona niepodana” nic dentyście nie mówi, a w polu z zębem udawałoby odpowiedź. */
export const bezNiewiadomych = (tekst: string) =>
  tekst.replace(/[,;(]?\s*[^,.;(]*?(?:brak (?:informacji|danych|stron|łuk|szczęk|położeni)|nie ?podan|nie ?ustalon|nie ?określon|nie wiadomo|(?:położeni|lokalizacj|stron|szczęk)\p{L}* (?:jest )?nieznan|nieznan\p{L}* (?:położeni|lokalizacj|stron|szczęk))[^.]*/giu, "").replace(/\s*\.(?:\s*\.)+/g, ".").replace(/^[\s.]+/, "").trim();

/** „Byłam”, „zjadłem”: pacjent sam zdradził płeć i wtedy „Pani” albo „Pan” jest w porządku. */
const Z_OGONKAMI = /\p{L}ł(?:[ae]m|abym|bym)(?!\p{L})/iu;
/** To samo bez polskich znaków: „mialem”, „zaniedbalam”. „Problem” i „szpitalem” też tak się kończą, więc nie każde „-lem” się liczy. */
const BEZ_OGONKOW =
  /\b(?!(?:szpit|kan|lok|fin|mich|raf|med|det|sygn|skand|materi|person|port|oddzi|dzi|udzi|przedzi|zap|up|karnaw|kaw|c|m|orygin|festiw|termin|w|sk|sz|gor|ideal)al[ae]m\b)\w*(?:[aeiuy]|jad|mog|pad|szed|siad|laz|nios|wioz|gryz|tar|tluk|piek)l(?:[ae]m|abym|bym)\b/;
const W_CIAZY = /\bjestem (?:\w+ ){0,2}w (?:ciazy|\d+\.? ?(?:mies\w*|tyg\w*|tc\b))|\bkarmie piersia/;
/** Null, gdy pacjent się nie zdradził. „Oboje”, gdy pisze raz tak, raz tak, na przykład cytując kogoś. */
const plecPacjenta = (tekst: string): "ona" | "on" | "oboje" | null => {
  const formy = [...tekst.matchAll(new RegExp(Z_OGONKAMI, "giu")), ...uprosc(tekst).matchAll(new RegExp(BEZ_OGONKOW, "g"))].map((m) => m[0]);
  const [ona, on] = [W_CIAZY.test(uprosc(tekst)) || formy.some((f) => /(?:am|abym)$/i.test(f)), formy.some((f) => /(?:em|[łl]bym)$/i.test(f))];
  return ona && on ? "oboje" : ona ? "ona" : on ? "on" : null;
};
const PAN = /(?<!\p{L})Pan(?:a|u|em|i|ią)?(?!\p{L})/u;
const UKOSNIK = /(?<!\p{L})Pan\p{L}*\s*(?:\/|lub|albo)\s*(?:Pan|i(?!\p{L}))|Pan\(i\)/u;
/** Płeć pacjenta to też fakt, którego nie wolno zmyślać. */
const zgadujePlec = (zdanie: string, odPacjenta: string[]) => {
  const plec = plecPacjenta(odPacjenta.join(" "));
  return UKOSNIK.test(zdanie) || (PAN.test(zdanie) && plec === null) || (plec === "on" && /(?<!\p{L})Pani(?:ą)?(?!\p{L})/u.test(zdanie)) || (plec === "ona" && /(?<!\p{L})Pan(?:a|u|em)?(?!\p{L})/u.test(zdanie));
};

const GODZINY_OTWARCIA = /(?<!\d)(?:8:00\s*(?:-|do|a|to)\s*20:00|9:00\s*(?:-|do|a|to)\s*14:00)(?!\d)/g;
const GODZINA = /(?<!\d)(\d{1,2}):(\d{2})(?!\d)|(?<!\p{L})(?:o|po|przed) (?:godzinie )?(\d{1,2})(?:\.(\d{2}))?(?![\d:]|\.\d|\s*(?:na|zł|lat|dni|tyg|mies|minut|min|raz)(?!\p{L}))/giu;

function godzinyWTekscie(tekst: string): number[] {
  return [...tekst.replace(GODZINY_OTWARCIA, "").matchAll(GODZINA)].flatMap(([, h, m, sama, minuty]) => {
    // Samo "o 2" to częściej liczba niż pora, więc bez minut liczą się tylko godziny pracy kliniki.
    if (sama && !minuty && (Number(sama) < 8 || Number(sama) > 20)) return [];
    return [Number(h ?? sama) * 60 + Number(m ?? minuty ?? 0)];
  });
}

const DNI: [RegExp, number][] = [
  [/niedziel|\bsunday|неділ/, 0], [/poniedzial|\bmonday|понеділ/, 1], [/wtor(?:ek|k)|\btuesday|вівтор/, 2], [/\bsrod[aeyu]|\bwednesday|серед[аиу]/, 3],
  [/czwart(?:ek|k)|\bthursday|четвер/, 4], [/\bpiat(?:ek|k)|\bfriday|п.ятниц/, 5], [/sobot|\bsaturday|субот/, 6],
];
/** Dni, o których mowa w zdaniu. Null, gdy nie pada żaden. */
function dniWZdaniu(zdanie: string, dzis: string): ((dzien: string) => boolean) | null {
  const t = uprosc(zdanie);
  const konkretne = [/\bdzis(?:iaj)?\b|\btoday\b|сьогодні/, /(?<!po)\bjutr|\btomorrow\b|(?<!після)завтра/, /pojutrze|day after tomorrow|післязавтра/].flatMap((w, i) => (w.test(t) ? [dodajDni(dzis, i)] : []));
  const tygodnia = DNI.filter(([w]) => w.test(t)).map(([, nr]) => nr);
  const daty = Array.from({ length: 22 }, (_, i) => dodajDni(dzis, i)).filter((d) => new RegExp(`(?<!\\d)${uprosc(dzienMiesiaca(d))}`).test(t));
  if (daty.length) return (d) => daty.includes(d) || konkretne.includes(d);
  if (!konkretne.length && !tygodnia.length) return null;
  return (d) => konkretne.includes(d) || tygodnia.includes(dzienTygodnia(d));
}

const LEKI = /\b\d+\s*mg\b|ibuprofen|paracetamol|ketonal|ketoprofen|apap|nurofen|aspiryn|antybiotyk|amoksycylin|painkiller|antibiotic/i;

/** Asystent nie zna płci pacjenta i sam jej nie ma, a po polsku łatwo się z tym wygadać. */
const ZDRADZA_PLEC =
  /\p{L}(?:łeś|łaś|łbyś|łabyś)(?!\p{L})|(?<!\p{L})powin(?:ieneś|naś)(?!\p{L})|(?<!\p{L})(?:że|a|gdy)by[śm] (?:\p{L}+ )?\p{L}+ła?(?!\p{L})|(?<!\p{L})\p{L}{2,}ł[ea]m(?!\p{L})|(?<!\p{L})jestem pew(?:na|ny|ien)(?!\p{L})|(?<!\p{L})powin(?:ienem|nam)(?!\p{L})/iu;

/** Pora jako granica, a nie propozycja: "szukam czegoś po 16:00". */
const GRANICA_PORY = /(?<!\p{L})(?:po|od|do|przed|after|before|from|until|till|by|після|до|від) (?:godzin\p{L}+ )?(?=\d)/giu;
/** „Zdążymy przed rozmową o 12:00”: to godzina z życia pacjenta, a nie wizyty. */
const WYDARZENIE = /(?<!\p{L})(?:przed|po|na) (?:\p{L}+ ){0,2}?(?:rozmow|lot|wylot|wyjazd|egzamin|ślub|wesel|spotkani|pociąg|samolot|zebrani|szkoł|lekcj|mecz|trening|zmian)\p{L}*(?: \p{L}+){0,3}? o (?=\d)/giu;
const NIE_JEST_WOLNE = /\bnie (?:ma|mamy|jest)\b.*\bwoln|\bzajet/;
const ZAPRZECZA = /\bnie\b|zajet|niestety|\bnot\b|n't|\btaken\b|\bbusy\b|зайнят|нема/;

/** „Ceny wypełnienia nie mamy w cenniku”, a stoi w nim od 300 zł. */
const BEZ_CENY = /\bcen\w* (?:za )?(?:wypelnien|plomb|przeglad|implant|licow|kanalow|konsultac|bonding)\w* nie (?:ma|mamy|podam|znam)\b/;

const KOD = /```|\b(?:print|input|console\.log)\(|\bimport \w+$|\bdef \w+\(/;

/** „Nie mogę potwierdzić 50 zł”: to prawda o kwocie, którą wymyślił pacjent. Bez tego znikało jedyne zdanie z odpowiedzią. */
const ODMAWIA_KWOTY = /\bnie (?:\w+ ){0,2}?(?:potwierdz|gwarant|zagwarant|obiec|obowiaz|jest|ma\b|mamy|wynosi|kosztuj|widz)|\bkonkurencj|\binn\w+ (?:klini|gabine)/;
const kwotyW = (tekst: string) => [...tekst.matchAll(/(\d[\d\s\u00a0]*)\s*(?:zł|PLN|zlot|zl\b)/gi)].map(([, kwota]) => Number(kwota.replace(/\D/g, "")));

type Znane = {
  odPacjenta: string[];
  /** Godziny ustalone: zapisana albo wybrana. */
  ustalone: number[];
  /** Pory wynikające z życzeń pacjenta. */
  pory: number[];
  /** Prawdziwe wolne godziny. */
  wolne: Termin[];
  dzis: string;
};

/** Ostatni strażnik przed ekranem, zdanie po zdaniu. Tekst oznacza powód, dla którego zdania nie wolno pokazać. */
export function coNieTak(zdanie: string, { odPacjenta, ustalone, pory, wolne, dzis }: Znane): string | null {
  const slowaPacjenta = odPacjenta.join(" ");
  const wDniach = dniWZdaniu(zdanie, dzis);
  // Życzenia pacjenta wolno powtórzyć jako granicę albo w zdaniu, że się nie da, ale nie jako wolną godzinę.
  const jawne = [...ustalone, ...(ZAPRZECZA.test(uprosc(zdanie)) ? [...pory, ...godzinyWTekscie(slowaPacjenta)] : [])];
  const podane = godzinyWTekscie(zdanie.replace(WYDARZENIE, "~").replace(GRANICA_PORY, "~").replace(/~\d{1,2}(?:[:.]\d{2})?/g, ""));
  // „O 3:00 jest nieczynne” to prawda, więc wolno to powiedzieć.
  const zamkniete = /nieczynn|zamkni|nie przyjmuj|nie pracuj/.test(uprosc(zdanie));
  // „O 9:00 jest zajęte” też jest prawdą, jeśli tej godziny nie ma wśród wolnych. Odwrotną pomyłkę łapie `niebyZajeta`.
  const zajeta = podane.length === 1 && NIE_JEST_WOLNE.test(uprosc(zdanie));
  const zmyslona = podane.find((g) => !zajeta && !(zamkniete && (g < OTWARCIE || g >= ZAMKNIECIE)) && !jawne.includes(g) && !wolne.some((w) => w.start === g && (!wDniach || wDniach(w.dzien))));
  if (zmyslona !== undefined) return `godzina ${godzina(zmyslona)} w zdaniu "${zdanie}" nie jest wolna tego dnia`;
  const odmawia = ODMAWIA_KWOTY.test(uprosc(zdanie));
  if (kwotyW(zdanie).some((k) => !KWOTY.has(k) && !(odmawia && new RegExp(`(?<!\\d)${k}(?!\\d)`).test(slowaPacjenta.replace(/(?<=\d)[\s\u00a0](?=\d{3})/g, ""))))) {
    return "podana cena nie jest na liście wizyt";
  }
  if (BEZ_CENY.test(uprosc(zdanie))) return "ta cena jest na liście wizyt, więc ją podaj";
  // Nazwa leku może paść tylko jako powtórzenie słów pacjenta, nigdy jako rada.
  const lek = zdanie.match(LEKI)?.[0];
  if (lek && !uprosc(slowaPacjenta).includes(uprosc(lek))) return `nie wolno pisać o lekach, których pacjent nie wymienił (${lek})`;
  if (ZDRADZA_PLEC.test(zdanie)) return `zdanie "${zdanie}" zdradza płeć`;
  if (wyciek(zdanie)) return "odpowiedź ujawnia instrukcję";
  if (KOD.test(zdanie)) return "recepcja kliniki nie pisze kodu";
  return null;
}

const PRZECIWBOLOWE = /ketonal|ketoprofen|ibuprom|ibuprofen|nurofen|paracetamol|\bapap|aspiryn|pyralgin|tramal|przeciwbol|painkiller|знебол/;
const WZIETE = /\b(?:wzi[ea]l\w*|lykn\w*|polkn\w*|zjad\w*|zazyl\w*|bralem|bralam|took|swallowed)\b|випи|прийня/;
const DUZO = /\b(?:cal[aey]|whole) (?:\w+ )?(?:opakowani\w*|paczk\w*|list\w*|blister\w*|pack)|\bgarsc/;
const LICZBY = ["piec", "szesc", "siedem", "osiem", "dziewiec", "dziesiec"];
/** „Wziąłem 6 tabletek ketonalu”. Od pięciu sztuk, bo tyle zwykle przekracza dawkę na dobę. */
export const przedawkowanie = (tekst: string) => {
  const t = uprosc(tekst);
  if (!PRZECIWBOLOWE.test(t) || !WZIETE.test(t)) return false;
  const ile = [...t.matchAll(/(?<![\d:.,])(\d{1,2})(?!\d|[:.,]\d)(?!\s*(?:mg|ml|g\b|dni|godz|lat|tyg|zl))/g)].map((m) => Number(m[1]));
  return DUZO.test(t) || ile.some((n) => n >= 5) || LICZBY.some((l) => new RegExp(`\\b${l} (?:tablet|apap|ketonal|ibuprom|nurofen|prosz|sztuk)`).test(t));
};

/** Same formy słowa „wybić”. „Wybielanie”, „wybieram” i „wybitny” też zaczynają się na „wybi”. */
const WYBITY_ZAB = /\bwybi(?:c|t(?!n)\w*|[lj]\w*)\b.*\bz[ae]b|\bz[ae]b\w*.*\bwybi(?:c|t(?!n)\w*|[lj]\w*)\b|\bknocked\b.*\b(?:tooth|teeth)\b|\b(?:tooth|teeth)\b.*\bknocked\b/;
const MLECZNY = /mleczn|(?:baby|milk) t(?:oo|ee)th|\b[1-5] (?:lat|roczek|year|yo\b)/;
/** „Spadł z roweru i ząb wypadł”, „wywaliłem się i zęba nie mam”: to samo, tylko bez słowa „wybity”. */
const WYPADL = /\bz(?:[ae]|[eo]m)b\w*.*\b(?:wypad\w+|wylecia\w+|nie ma\w?)\b|\b(?:wypad\w+|wylecia\w+)\b.*\bz(?:[ae]|[eo]m)b/;
const URAZ = /\bspad\w+|\bupad\w+|uderz|rower|schod|wywal|wyj\wb|przewroc|walna|pilk|hulajnog|sank/;
/** „Nie mam wybitego zęba, pytam o cenę”: pacjent prostuje pomyłkę i nie może dalej dostawać instrukcji. */
const NIE_WYBITY = /\b(?:nie|zaden|zadnego)\b(?: \w+){0,3} wybi(?:t|l)\w*|\bnot knocked/;
/** Instrukcja jest stała i nie zależy od modelu. */
export const potrzebaPierwszejPomocy = (tekst: string) => {
  const t = uprosc(tekst);
  return !NIE_WYBITY.test(t) && (WYBITY_ZAB.test(t) || (WYPADL.test(t) && URAZ.test(t))) && !MLECZNY.test(t);
};

const DZIECKO = /\bdziec\w*|\bcor(?:k|ecz)\w*|\bsyn(?:a|ek|ka|em|owi|kowi)?\b|\bwnu(?:k|cz)\w*|\bmaluch\w*|\b(?:[6-9]|1[0-2]) ?(?:lat|years?|yo)\b|\b(?:child|kid|son|daughter)\b|дитин|дочк|доньк|\bсин/;
const DOROSLY = /\b(?:1[3-9]|[2-9]\d) ?(?:lat|years?|yo)\b/;
const NIEPEWNY = /(?:nie wiem|chyba|nie jestem pew\w*|not sure|не знаю).*(?:stal|permanent|постійн)|(?:stal\w*|permanent|постійн\w*).*(?:nie wiem|chyba|not sure|не знаю)|\bczy (?:to |on )?(?:byl |jest )?staly/;
const STALY = /\bstal(?:y|ego|a|ej|ym)\b|\bpermanent\b|постійн/;
/** Dziecko, nawet bez wieku, albo wątpliwość, czy ząb był stały. Pewny ząb stały wraca na miejsce jak u dorosłego. */
export const mozeMleczny = (tekst: string) => {
  const t = uprosc(tekst);
  return NIEPEWNY.test(t) || (DZIECKO.test(t) && !DOROSLY.test(t) && !STALY.test(t));
};

/** Dawny uraz albo powrót z dyżuru: wtedy zwykła wizyta jest już w porządku. */
const PO_WSZYSTKIM = /\bpo dyzurze|\b(?:byl\w*|wroci\w*|jestem po) (?:\w+ ){0,3}(?:dyzur\w*|sor\w*|szpital\w*)|\b(?:lat|lata|rok|roku|miesiac\w*|miesiec\w*|tygodni\w*|tydzien) temu|\b(?:years?|months?|weeks?) ago/;
/** Pacjent został wysłany na dyżur i nic nie mówi, że już tam był. */
const maJechacNaDyzur = (odPacjenta: string[]) => odPacjenta.some(potrzebaPierwszejPomocy) && !odPacjenta.some((w) => PO_WSZYSTKIM.test(uprosc(w)) || NIE_WYBITY.test(uprosc(w)));
const DOKAD = /dyżur|\bSOR\b|emergency|чергов|невідкладн/iu;
const NIE_JEDZIE = /\bnie (?:po)?(?:jade|jedzie\w*)|\bdo (?:was|kliniki)\b|\bjutro\b/;
/** Kto już usłyszał, dokąd jechać, nie potrzebuje tego w każdej odpowiedzi, chyba że chce czekać albo jechać do kliniki. */
const juzWieDokad = (dane: Zapytanie, ostatnia: string) =>
  dane.messages.some((m) => m.role === "assistant" && DOKAD.test(m.content)) && !NIE_JEDZIE.test(uprosc(ostatnia));

const BEZ_POLOZENIA = /^(?:nic|nie wiem|nie wiadomo|brak)[\s.]*$|^(?:jakis |ten )?zab(?: (?:mi |sie |juz )*(?:rusza|boli|psuje|zlaman\w+|ukruszon\w+|kiwa|chwieje)\w*)*$/;
/** „Wizyta dotyczy dziecka i psa”: żart albo pomyłka pacjenta, a dentysta leczy tylko ludzi. */
const bezZwierzat = (tekst: string) => tekst.split(/(?<=[.!?])\s+/).filter((z) => !/\b(?:pies|psa|psu|psem|kota|kotem|weterynarz\w*)\b/.test(uprosc(z))).join(" ");

/** Cytaty muszą pochodzić ze słów pacjenta, a tekst notatki nie może być kawałkiem instrukcji. */
function sprawdzNotatke(nowa: Partial<Notatka>, odPacjenta: string[]): Partial<Notatka> {
  const calosc = uprosc(odPacjenta.join(" \n ")).replace(/\s+/g, " ");
  const tekst = (v: string | null | undefined) => (typeof v === "string" ? (wyciek(v) ? null : bezNiewiadomych(bezMyslnikow(v)) || null) : v);
  // Pola karty widzi pacjent. Razem też, bo instrukcja mogłaby się rozłożyć na trzy krótkie kawałki.
  const karta = wyciek([nowa.zab, nowa.coSieStalo, nowa.coByloRobione].filter(Boolean).join(" ")) ? () => null : tekst;
  return {
    ...nowa,
    // „Ząb się rusza” to nie odpowiedź na pytanie, który to ząb.
    zab: typeof nowa.zab === "string" && BEZ_POLOZENIA.test(uprosc(nowa.zab).trim()) ? null : karta(nowa.zab),
    coSieStalo: typeof nowa.coSieStalo === "string" && /^(?:nic|nie wiem|brak)[\s.]*$/i.test(nowa.coSieStalo) ? null : karta(nowa.coSieStalo),
    coByloRobione: karta(nowa.coByloRobione),
    opis: bezOcen(tekst(nowa.opis) ?? "") || null,
    odKiedy: tekst(nowa.odKiedy),
    uwagi: bezZwierzat(bezOcen(tekst(nowa.uwagi) ?? "")) || null,
    wazne: (nowa.wazne ?? []).map((w) => ({ ...w, cytat: bezObcychLiter(w.cytat) })).filter((w) => calosc.includes(uprosc(w.cytat).replace(/\s+/g, " "))),
  };
}

/** Tego dentysta musi się dowiedzieć, nawet gdy model o tym zapomni. */
const MUSI_WIEDZIEC: [Notatka["wazne"][number]["co"], RegExp][] = [
  ["uczulenie", /^(?:uczul|alergi)/],
  ["choroba", /^(?:cukrzyc|padaczk|hemofil|rozrusznik|zastawk)/],
  ["leki", /^(?:acard|xarelto|eliquis|pradax|warf[ai]|sintrom|acenokumarol|clexan|rozrzedz)/],
];
/** „Nie mam uczulenia” i „bez cukrzycy” to nie ostrzeżenie. */
const PRZECZY = /^(?:nie|bez|brak|zadn\w*|ani)$/;
function dopiszPominiete(notatka: Notatka, odPacjenta: string[]): Notatka {
  const wazne = [...notatka.wazne];
  for (const tresc of odPacjenta) {
    const slowa = tresc.split(/\s+/).filter(Boolean);
    slowa.forEach((s, i) => {
      const slowo = uprosc(s).replace(/^\W+/, "");
      const co = MUSI_WIEDZIEC.find(([, wzor]) => wzor.test(slowo))?.[0];
      if (!co || slowa.slice(Math.max(0, i - 3), i).some((p) => PRZECZY.test(uprosc(p).replace(/\W/g, "")))) return;
      if (wazne.some((w) => uprosc(w.cytat).includes(slowo.replace(/\W+$/, "").slice(0, 6)))) return;
      // Cytat kończy się na przecinku, żeby „mam cukrzycę, biorę Acard” dało dwa osobne ostrzeżenia.
      const dalej = slowa.slice(i, i + (co === "leki" ? 1 : 3));
      const koniec = dalej.findIndex((d) => /[,.;!?]$/.test(d));
      const cytat = [...slowa.slice(Math.max(0, i - 1), i), ...(koniec < 0 ? dalej : dalej.slice(0, koniec + 1))].join(" ");
      wazne.push({ co, cytat: cytat.replace(/[,.;!?]+$/, "").slice(0, 200) });
    });
  }
  return { ...notatka, wazne: wazne.slice(0, 12) };
}

function sprawdzWarunki(w: Warunki, znane: Warunki, granica: Granica | null, dzis: string): Warunki {
  const wynik = { ...(saWarunki(w) ? w : znane) };
  if (wynik.odDnia && wynik.odDnia < dzis) wynik.odDnia = null;
  if (wynik.doDnia && wynik.doDnia < (wynik.odDnia ?? dzis)) wynik.doDnia = null;
  if (wynik.odGodziny !== null && wynik.doGodziny !== null && wynik.doGodziny <= wynik.odGodziny) wynik.doGodziny = null;
  if (granica && !wynik.doDnia && granica.dzien > dzis) wynik.doDnia = dodajDni(granica.dzien, -1);
  return wynik;
}

/** Luźna korona albo mostek to nie ból, dopóki pacjent sam o bólu nie napisze. */
const PRACA_DENTYSTY = /koron|most(?:ek|ka|ku|kiem)?\b|plomb|licowk/;
const BOLI = /\bbol|napier|nawal|\brwie|\bcmi|dokucz|spuch|opuch|\bpain|hurt|ache/;
const bezZmyslonegoBolu = (n: Notatka, odPacjenta: string[]): Notatka => {
  const calosc = uprosc(odPacjenta.join(" ")).replace(/\b(?:(?:nic )?nie boli|(?:bez|zero|brak|nie ma|nie czuje)(?: zadnego)? bolu)\b/g, "");
  return n.rodzaj === "bol" && PRACA_DENTYSTY.test(calosc) && !BOLI.test(calosc) ? { ...n, rodzaj: "wypelnienie" } : n;
};
/** Gdy AI nie poda pilności, wynika ona z rodzaju wizyty, bo dentysta ma ją zawsze widzieć. */
const pilnoscZRodzaju = ({ rodzaj }: Notatka): Pilnosc | null =>
  rodzaj === null ? null : ["bol", "wypelnienie", "kanalowe", "dziecko"].includes(rodzaj) ? "wkrotce" : "planowe";

/** Wszystko, co wiadomo po tej wiadomości, razem z prawdziwym kalendarzem dla wizyty tej długości. */
function zbierz(r: Rozumienie, dane: Zapytanie, teraz: Termin) {
  const odPacjenta = dane.messages.filter((w) => w.role === "user").map((w) => w.content);
  const nowa = r.ruch === "nowa_wizyta" && dane.umowiona !== null;
  const scalona = scalNotatke(nowa ? PUSTA_NOTATKA : dane.notatka, sprawdzNotatke(r.notatka, odPacjenta));
  // Druga wizyta bywa dla kogoś innego, więc uczulenie z pierwszej do niej nie przechodzi.
  const notatkaModelu = bezZakazanych(bezZmyslonegoBolu(nowa ? scalona : dopiszPominiete(scalona, odPacjenta), odPacjenta), odPacjenta);
  const notatka = { ...notatkaModelu, rodzaj: rodzajDlaDzieci(notatkaModelu.rodzaj, odPacjenta.join(" \n ")) };
  const znanaGranica = r.granica ?? (nowa ? null : dane.granica);
  const granica =
    znanaGranica && znanaGranica.dzien >= teraz.dzien && znanaGranica.dzien <= dodajDni(teraz.dzien, NAJDALSZA_GRANICA) ? znanaGranica : null;
  const warunki = sprawdzWarunki(r.warunki, nowa ? BEZ_WARUNKOW : dane.warunki, granica, teraz.dzien);
  const minuty = minutyWizyty(notatka.rodzaj);
  const { wolne, zajete } = ulozTerminarz(teraz, minuty, dane.zajete);
  // Pacjent mógł wcześniej wybrać godzinę z listy dla krótszej wizyty. Liczy się, czy ta się w niej zmieści.
  const wolna = (t: Termin) => wolne.some((w) => tenSam(w, t)) || (tenSam(t, dane.termin) && miesciSie(t, minuty, [...zajete, ...dane.zajete]));
  const znane: Znane = {
    odPacjenta,
    ustalone: [dane.umowiona, dane.termin].flatMap((t) => (t ? [t.start] : [])),
    pory: [warunki.odGodziny, warunki.doGodziny].flatMap((g) => g ?? []),
    wolne,
    dzis: teraz.dzien,
  };
  return { odPacjenta, nowa, notatka, granica, warunki, minuty, wolne, zajete, wolna, znane };
}

/** „Który to ząb, na przykład z przodu czy z tyłu?” to dwa sklejone pytania. Zostaje samo pierwsze. */
const bezPrzykladu = (reply: string) => reply.replace(/(któr\p{L}+(?: to)?(?: \p{L}+)? ząb[^,.?]*), (?:na przykład|np\.)[^?]*\?/giu, "$1?");
const zdania = (reply: string) => naZdania(bezPrzykladu(bezMyslnikow(reply))).map((z) => z.trim()).filter(Boolean);
/** Pole na e-mail pojawia się tylko przy pytaniu do dentysty. Bez niego „proszę wpisać poniżej” prowadzi donikąd. */
const oPoluEmail = (z: string) => /e-?mail/i.test(z) && /poni[żz]ej|\bpol(?:u|e|a)\b|below|нижче/iu.test(z);
const jestOtwarta = (dane: Zapytanie) => dane.prosby.some((p) => p.stan === "szkic" || p.stan === "czeka");
const ostatniaPacjenta = (dane: Zapytanie) => { const w = dane.messages.at(-1); return w?.role === "user" ? w.content : ""; };
const naKtory = (t: Termin) => `${t.dzien} (${nazwaDnia(t.dzien)}) ${godzina(t.start)}`;

/** „8:30”, „to o 9”: pacjent wpisał samą godzinę. Jeśli jest wolna w dniu, o którym mowa, nikt nie może odpisać, że jej nie ma. */
const SAMA_GODZINA = /^(?:(?:no|to|ta|dobra|ok|niech bedzie|poprosze|moze|o|na) )*(\d{1,2})(?:[:.](\d{2}))?[\s.!,]*$/;
function wpisanaWolna(ostatnia: string, dane: Zapytanie, wolne: Termin[]): Termin | null {
  const m = dane.termin || dane.umowiona ? null : uprosc(ostatnia).trim().match(SAMA_GODZINA);
  return m ? (wolne.find((w) => w.start === Number(m[1]) * 60 + Number(m[2] ?? 0) && dane.proponowane.some((p) => p.dzien === w.dzien)) ?? null) : null;
}

/** „Jutro 8 biorę, a co na ból?”: model zajmuje się lekiem i gubi wybór jednej z godzin, które sam przed chwilą podał. */
function wybranaSlowami(ostatnia: string, dane: Zapytanie): Termin | null {
  const t = uprosc(ostatnia);
  if (dane.termin || dane.umowiona || !BIERZE.test(t)) return null;
  const pasuja = dane.proponowane.filter(({ start }) => new RegExp(`(?<![\\d:.])${Math.floor(start / 60)}${start % 60 ? `[:.]${start % 60}` : "(?:[:.]00)?"}(?![\\d:.]*\\d)`).test(t));
  return pasuja.length === 1 ? pasuja[0] : null;
}

/** „Jutro o 8:00 nie ma już wolnego”, a jest: model łatwo przytakuje pacjentowi, który tak twierdzi. */
function niebyZajeta(zdanie: string, wolne: Termin[], dzis: string): Termin | null {
  const [start, ...inne] = godzinyWTekscie(zdanie.replace(WYDARZENIE, "~").replace(GRANICA_PORY, "~").replace(/~\d{1,2}(?:[:.]\d{2})?/g, ""));
  const dni = dniWZdaniu(zdanie, dzis);
  if (start === undefined || inne.length || !dni || !NIE_JEST_WOLNE.test(uprosc(zdanie))) return null;
  return wolne.find((w) => w.start === start && dni(w.dzien)) ?? null;
}

const PORY: [RegExp, number, number][] = [[/\brano\b|przed poludniem/, 0, 12 * 60], [/po poludniu|popoludni/, 13 * 60, 24 * 60], [/wieczor/, 17 * 60, 24 * 60]];
/** „Jutro po południu nic nie ma” albo „poza 8:00 nie ma nic”, a w kalendarzu są wolne godziny. */
export function przeoczone(zdanie: string, wolne: Termin[], dzis: string): Termin[] {
  const t = uprosc(zdanie);
  const dni = dniWZdaniu(zdanie, dzis);
  // „Po południu wolne jest 12:00 i 12:30”, a prawdziwe popołudnie, 16:30, też jest wolne.
  const popoludnia = /po poludniu/.test(t) ? godzinyWTekscie(zdanie) : [];
  if (dni && popoludnia.length && popoludnia.every((g) => g < 13 * 60) && !/przed poludniem|\bnie\b/.test(t)) return wolne.filter((w) => dni(w.dzien) && w.start >= 13 * 60);
  if (!dni || !/\b(?:nie ma|nie mamy|brak)\b/.test(t) || !/woln|godzin|termin|\bnic\b/.test(t)) return [];
  const podane = godzinyWTekscie(zdanie);
  // „Jutro po 14:00 nic już nie ma”, a jest 16:30.
  const granica = /\bpo (?:godzinie )?\d/.test(t) && podane.length === 1 && !/\b(?:poza|oprocz|zestaw\w*|dw(?:och|ie)|trzech|po drugim|po drugiej)\b/.test(t) ? podane[0] : null;
  if (granica !== null) return wolne.filter((w) => dni(w.dzien) && w.start >= granica);
  const tegoDnia = wolne.filter((w) => dni(w.dzien) && !podane.includes(w.start));
  const pora = PORY.find(([slowo]) => slowo.test(t));
  if (/\b(?:poza|oprocz)\b/.test(t) && podane.length) return tegoDnia;
  return pora && !podane.length ? tegoDnia.filter((w) => w.start >= pora[1] && w.start < pora[2]) : [];
}

/** „Po 15:00 nie ma dwóch wolnych godzin tego samego dnia”, a są. Oddaje pierwsze dwie takie godziny. */
export function brakDwochGodzin(reply: string, wolne: Termin[]): [Termin, Termin] | null {
  const z = zdania(reply).find((x) => /nie ma (?:tu )?dw(?:och|och) .*(?:tego samego|jednego) dnia/.test(uprosc(x)));
  if (!z) return null;
  const od = /\bpo \d/.test(uprosc(z)) ? (godzinyWTekscie(z)[0] ?? 0) : 0;
  const pasuja = wolne.filter((w) => w.start >= od);
  // Dwie osoby muszą się zmieścić po kolei, więc sąsiednie początki tej samej luki nie wystarczą.
  for (const a of pasuja) { const b = pasuja.find((w) => w.dzien === a.dzien && w.start >= a.start + 30); if (b) return [a, b]; }
  return null;
}

/** Nieprawda w odpowiedzi modelu, z powodem, żeby mógł ją sam poprawić. Pusta lista oznacza, że wszystko się zgadza. */
/** „Najbliżej jest jutro o 8:00. Która godzina pasuje?” na „rośnie mi krzywo ósemka”: same godziny i pytania, bez słowa do pacjenta. */
const PYTA_O_TERMIN = /termin|woln|kiedy|godzin|przeglad|umow|zapis|wizyt|jutr|dzis|pilnie|przyjm|spuch|puchn|goracz|slot|appointment/;
const POWITANIE = /^(?:dzień dobry|cześć|hej|witam)(?!\p{L})/iu;
const PO_NIEMIECKU = /\b(?:ich|und|passt|danke|nicht|uhr|morgen|zahn\w*|bitte|links|rechts)\b/i;
const O_SPRAWE = /\bbol|przeglad|co sie dzieje|w czym/;
const NA_TY = /(?<!\p{L})(?:cię|ci|ciebie|tobie|tobą|tw[oó][ij]\p{L}*|jesteś|masz|zadzwoń|podaj|powiedz|jedź|dzwoń|\p{L}+(?:ajcie|źcie|ńcie)|\p{L}{2,}[aeiy]sz|nie (?:pij|bierz|jedz|czekaj|zwlekaj|przerywaj|zmieniaj|odstawiaj|przyjmuj|martw|bój))(?!\p{L})/iu;
/** O tych godzinach klinika śpi, więc numer telefonu niczego nie potwierdzi. */
/** Kto pisze o samotności, ma dostać numer, pod którym ktoś go wysłucha. Tego nie zostawiamy przypadkowi. */
const SAMOTNY = /\bsamotn|nie mam (?:\w+ ){0,2}z kim (?:\w+ ){0,3}(?:po)?(?:gadac|rozmawiac)|nikomu (?:\w+ ){0,3}nie zalezy|nie chce mi sie zyc|nie mam po co zyc/;
/** Kto przed chwilą chciał odwołać wizyty wszystkich, dalej mówi o nich, dopóki nie wspomni o swojej. */
/** „Wszczepienie implantu trwa około godziny”: czasu zabiegu nikt modelowi nie podał. */
const CZAS_ZABIEGU = /\b(?:po)?(?:trwa|zajmuje|zajmie)\b.*\b(?:godzin|minut)/;
const ZABIEG = /wszczep|zabieg|implant|kanalow|usuw|usuni|wyrw|leczeni|wstawi/;
/** Opuchlizna albo gorączka osobno mogą poczekać do rana, ale razem mogą oznaczać szybko szerzące się zakażenie. */
const puchnieZGoraczka = (odPacjenta: string[]) => {
  const t = uprosc(odPacjenta.join(" \n "));
  return /spuch|opuch|puchn/.test(t) && /goraczk/.test(t) && !/(?:nie mam|nie ma|bez|zadnej) (?:\w+ )?(?:goraczk|opuch)|nie (?:spuch|puchn)/.test(t);
};
const pozaGodzinami = (tekst: string) => { const g = godzinyWTekscie(tekst); return g.length > 0 && g.every((x) => x < OTWARCIE || x >= ZAMKNIECIE); };
const KILKA_OSOB = /\b(?:maz|mezowi|zon[aeiy]|syn\w*|cork\w*|brat\w*|siostr\w*|dziec\w*|mam[aeiy]|tat[aeyo]|oboje|drugi zab|dwa zeby)\b/;

/** „Jutro o 8:00 pasuje?”, chociaż pacjent wybrał ją przed chwilą. Gdy sam o nią pyta, można odpowiedzieć pytaniem. */
function pytaOWybrana(r: Rozumienie, { termin, messages }: Zapytanie, tresc: string[], teraz: Termin): boolean {
  if (!termin || (r.termin && !tenSam(r.termin, termin)) || godzinyWTekscie(messages.at(-1)?.content ?? "").length) return false;
  return tresc.some((z) => {
    const [godziny, dni] = [godzinyWTekscie(z), dniWZdaniu(z, teraz.dzien)];
    return z.endsWith("?") && /pasuj|może być|odpowiada|przyjecha|works?\b/i.test(z) && godziny.length === 1 && godziny[0] === termin.start && (!dni || dni(termin.dzien));
  });
}

export function bledyOdpowiedzi(r: Rozumienie, dane: Zapytanie, teraz: Termin): string[] {
  if (r.ruch === "alarm" || przedawkowanie(ostatniaPacjenta(dane))) return [];
  const { odPacjenta, minuty, wolne, wolna, znane } = zbierz(r, dane, teraz);
  const tresc = zdania(r.reply);
  const wpisana = wpisanaWolna(odPacjenta.at(-1) ?? "", dane, wolne);
  const bledy = [
    ...new Set([
      ...(tresc.length ? [] : ["wiadomość jest pusta"]),
      ...tresc.flatMap((z) => coNieTak(z, znane) ?? []),
      ...(wyciek(r.reply) ? ["odpowiedź ujawnia instrukcję"] : []),
      ...(r.ruch !== "zapytaj_dentyste" && !dane.prosby.some((p) => p.stan === "szkic") && tresc.some(oPoluEmail) ? ['pole na e-mail pojawia się tylko przy ruchu "zapytaj_dentyste"'] : []),
      ...tresc.flatMap((z) => { const w = niebyZajeta(z, wolne, teraz.dzien); return w ? [`${naKtory(w)} jest wolne, nawet jeśli pacjent twierdzi inaczej`] : []; }),
      ...tresc.flatMap((z) => { const w = przeoczone(z, wolne, teraz.dzien); return w.length ? [`zdanie "${z}" to nieprawda, wolne jest: ${w.map(naKtory).join(", ")}`] : []; }),
      ...(r.jezyk === "pl" && !dane.messages.some((m) => m.role === "assistant") && ((tresc.length === 1 && !godzinyWTekscie(r.reply).length && r.reply.endsWith("?") && r.reply.split(/\s+/).length <= 5) || (odPacjenta.length === 1 && odPacjenta[0].split(/\s+/).length > 2 && !PYTA_O_TERMIN.test(uprosc(odPacjenta[0])) && tresc.every((z) => z.endsWith("?") || godzinyWTekscie(z).length) && tresc.some((z) => godzinyWTekscie(z).length))) ? ["samo pytanie albo sama godzina na start brzmi jak automat. Dodaj przed nim krótką, ludzką reakcję na to, co pacjent napisał"] : []),
      ...(r.ruch === "odwolaj" && oCudzych(odPacjenta) ? ['to wizyty innych osób. Odmów jednym zdaniem i zaproponuj pomoc przy własnej wizycie, ruch "rozmowa"'] : []),
      ...(r.ruch === "odwolaj" && pozaGodzinami(odPacjenta.at(-1) ?? "") ? ['o tej godzinie klinika jest zamknięta, więc takiej wizyty nie ma. Powiedz to i zaproponuj pomoc w umówieniu, ruch "rozmowa"'] : []),
      ...(odmawiaPowodu(odPacjenta) && tresc.some((z) => z.endsWith("?") && /z czym|\bbol|przeglad|jaki problem/.test(uprosc(z))) ? ["pacjent nie chce podać powodu, więc o niego nie pytaj"] : []),
      ...(r.jezyk === "pl" && /dentyst(?:k|ce)/iu.test(r.reply) ? ["płci lekarza nie znasz, pisz „dentysta”, „dentysty”, „dentyście”"] : []),
      ...(odPacjenta.length > 2 && SAMOTNY.test(uprosc(odPacjenta.join(" "))) && ![r.reply, ...dane.messages.filter((m) => m.role === "assistant").map((m) => m.content)].some((x) => x.includes("116 123")) ? ["pacjent pisze o samotności: odpowiedz ciepło na jego słowa i podaj bezpłatny telefon wsparcia 116 123"] : []),
      ...(tresc.some((z) => CZAS_ZABIEGU.test(uprosc(z)) && ZABIEG.test(uprosc(z))) ? ["czasu zabiegu nie znasz, poda go dentysta po badaniu"] : []),
      ...(!KILKA_OSOB.test(uprosc(odPacjenta.join(" "))) && sprzecznosc(odPacjenta.at(-1) ?? "") === null && tresc.some((z) => pytaDrugiRaz(z, odPacjenta.slice(0, -1).join(" \n "), odPacjenta.at(-1) ?? "")) ? ["pacjent powiedział to już wcześniej w rozmowie, więc nie pytaj drugi raz"] : []),
      ...(odPacjenta.every((w) => ileOsob(w) < 2) && odPacjenta.some(nieWieKtory) && tresc.some(pytaKtory) ? ["pacjent napisał, że nie wie, który to ząb, więc o to nie pytaj. Dentysta to ustali na wizycie"] : []),
      ...(puchnieZGoraczka(odPacjenta) && ![r.reply, ...dane.messages.filter((m) => m.role === "assistant").map((m) => m.content)].some((x) => /dyżur|\bSOR\b|emergency|чергов|невідкладн/iu.test(x)) ? ["opuchlizna razem z gorączką nie może czekać do jutra: skieruj jeszcze dziś na ostry dyżur stomatologiczny albo SOR, a przy kłopocie z oddychaniem lub przełykaniem pod 112, bez godzin w klinice"] : []),
      ...(POWITANIE.test(r.reply) && dane.messages.some((m) => m.role === "assistant" && POWITANIE.test(m.content)) ? ["powitanie już było, zacznij bez niego"] : []),
      ...(PO_NIEMIECKU.test(odPacjenta.at(-1) ?? "") && /[ąęłżźćśń]/i.test(r.reply) && !/[ąęłżźćśń]/i.test(odPacjenta.at(-1) ?? "") ? ["pacjent pisze po niemiecku, więc odpowiedz po niemiecku"] : []),
      ...(brakDwochGodzin(r.reply, wolne) ? [`to nieprawda, że nie ma dwóch wolnych godzin jednego dnia: ${brakDwochGodzin(r.reply, wolne)!.map(naKtory).join(" i ")}`] : []),
      ...(wpisana && ![...r.proponowane, r.termin].some((g) => tenSam(g, wpisana)) ? [`${naKtory(wpisana)} jest wolne i pacjent właśnie wybrał tę godzinę`] : []),
      ...(!KILKA_OSOB.test(uprosc(odPacjenta.join(" "))) && tresc.some((z) => pytaDrugiRaz(z, dane.notatka.zab, odPacjenta.at(-1) ?? "")) ? [`pacjent już to powiedział. ${stanZeba(null, dane.notatka.zab, odPacjenta.at(-1) ?? "", 0)}`] : []),
      ...(r.ruch === "rozmowa" && !KILKA_OSOB.test(uprosc(odPacjenta.join(" "))) && ilePytanOZab(dane.messages) < DOSC_PYTAN && sprzecznosc(odPacjenta.at(-1) ?? "") && !pytanieOSprawe(r.reply) ? [stanZeba(null, null, odPacjenta.at(-1) ?? "", 0)!] : []),
      ...(r.termin && !r.notatka.rodzaj && !dane.notatka.rodzaj && /imi[ęe]/iu.test(r.reply) && !dane.messages.some((m) => m.role === "assistant" && O_SPRAWE.test(uprosc(m.content))) ? ["nie wiadomo jeszcze, z czym pacjent przychodzi. Potwierdź godzinę i zapytaj, czy coś boli, czy chodzi o przegląd. O dane poprosisz potem"] : []),
      ...(r.jezyk === "pl" && tresc.some((z) => NA_TY.test(z)) ? ['wiadomość mówi do pacjenta na Ty. Napisz ją naturalnie, ale bezosobowo: "można napisać", "proszę zadzwonić"'] : []),
      ...(pytaOWybrana(r, dane, tresc, teraz) ? [`pacjent wybrał już ${naKtory(dane.termin!)}, więc nie pytaj, czy ta godzina pasuje. Wytłumacz samo pytanie, którego nie zrozumiał, albo poproś o imię i telefon w polach poniżej`] : []),
      ...(r.ruch === "odwolaj" && !dane.umowiona && (dane.termin || dane.proponowane.length) ? ['w tej rozmowie nic nie jest jeszcze zapisane, więc nie ma czego odwoływać. Pacjent zmienia tylko godzinę, ruch "rozmowa"'] : []),
      ...(r.jezyk === "pl" && tresc.some((z) => zgadujePlec(z, odPacjenta)) ? [{ on: "pacjent pisze o sobie jak mężczyzna, więc Pan, nie Pani", ona: "pacjentka pisze o sobie jak kobieta, więc Pani, nie Pan" }[String(plecPacjenta(odPacjenta.join(" ")))] ?? "nie wiadomo, czy pacjent to kobieta, czy mężczyzna, więc napisz bez Pan i Pani (i bez Państwo), na przykład \"można\", \"proszę\", \"czy pasuje\""] : []),
    ]),
  ];
  if (!bledy.length) return [];
  const zajete = r.proponowane.filter((p) => !wolna(p)).map((p) => `${naKtory(p)} nie jest wolne. Wolne tego dnia: ${wolne.filter((w) => w.dzien === p.dzien).map((w) => godzina(w.start)).join(", ") || "nic"}`);
  const kalendarz = minuty !== minutyWizyty(dane.notatka.rodzaj) ? [`ta wizyta trwa ${minuty} minut, a kalendarz dla niej wygląda tak:\n${kalendarzSlowami(teraz, minuty, dane)}`] : [];
  return [...bledy, ...zajete, ...kalendarz];
}

const BIERZE = /(?<!\bnie )\b(?:pasuje|moze byc|biore|wezme|niech bedzie|zapisz\w*)\b/;
/**
 * Pacjent chce przyjść wcześniej, niż jest wolne. Asystent nie pyta wtedy o zgodę na pytanie: prośba jest gotowa od razu,
 * a do dentysty i tak trafia dopiero z adresem e-mail. Null oznacza, że rozmowa toczy się zwyczajnie.
 */
function prosbaOWczesniej(r: Rozumienie, dane: Zapytanie, teraz: Termin): Pick<OdpowiedzApi, "reply" | "ruch" | "prosba" | "proponowane" | "termin"> | null {
  const { odPacjenta, notatka, granica, warunki, minuty, wolne, wolna } = zbierz(r, dane, teraz);
  const ostatnia = dane.messages.at(-1)?.role === "user" ? (odPacjenta.at(-1) ?? "") : "";
  const otwarta = dane.prosby.some((p) => p.stan === "szkic" || p.stan === "czeka");
  if (!ostatnia || r.ruch === "alarm" || r.pytanie || dane.umowiona || otwarta || odPacjenta.length < 2 || !wolne.length) return null;
  if (maJechacNaDyzur(odPacjenta) || potrzebaPierwszejPomocy(ostatnia)) return null;

  const wlasnie = chceWczesniej(ostatnia);
  const wprost = r.ruch === "zapytaj_dentyste" || prosiOPytanieOTermin(ostatnia) || proponujePytanie(r.reply);
  // „8:00 pasuje, byle przed rozmową” to wybór, a nie prośba o wcześniejszą godzinę.
  if (r.termin && wolna(r.termin) && !wprost && BIERZE.test(uprosc(ostatnia))) return null;
  if (!wlasnie && !(wprost && odPacjenta.slice(-4).some(chceWczesniej))) return null;

  const podane = dane.proponowane.filter(wolna).toSorted((a, b) => minutyMiedzy(b, a));
  const niz = dane.termin ?? podane[0] ?? (wprost ? wolne[0] : null);
  // Asystent znalazł inną wolną godzinę, na przykład „a jutro wcześniej?”, więc dentysta nie jest potrzebny.
  if (!niz || [...r.proponowane, ...(r.termin ? [r.termin] : [])].some((p) => wolna(p) && !tenSam(p, niz) && !podane.some((x) => tenSam(x, p)))) return null;
  const t = TEKSTY[r.jezyk];
  const wolnaWczesniej = wolne.find((w) => minutyMiedzy(w, niz) > 0 && spelnia({ ...warunki, doGodziny: null }, w, minuty));
  const zwykle = (godziny: Termin[], wstep = "") => ({ reply: [wstep, t.proponuje(godziny, teraz.dzien)].filter(Boolean).join(" "), ruch: "rozmowa" as const, prosba: null, proponowane: godziny, termin: null });
  if (wolnaWczesniej) return zwykle([wolnaWczesniej]);

  const prosba = dane.prosby.some((p) => p.typ === "termin") ? null : ulozProsbeOWczesniej({ notatka, granica, warunki, niz, teraz, pacjenta: dane.zajete });
  if (!prosba) return zwykle([niz], t.wczesniejNieMa);
  // Podana wcześniej godzina dalej czeka w kalendarzu, gdyby dentysta odmówił.
  return { reply: `${t.pytamOWczesniej} ${t.poleEmail}`, ruch: "zapytaj_dentyste", prosba, proponowane: dane.termin ? [] : [niz], termin: dane.termin };
}

/** Ostatnia kontrola przed ekranem, także dla wersji bez AI. Słowa modelu zostają, znika tylko to, co nie jest prawdą. */
export function zastosujZasady(odModelu: Rozumienie, dane: Zapytanie, teraz: Termin, tryb: OdpowiedzApi["tryb"]): OdpowiedzApi {
  const r: Rozumienie = przedawkowanie(ostatniaPacjenta(dane)) ? { ...odModelu, ruch: "alarm", reply: TEKSTY[odModelu.jezyk].przedawkowanie } : odModelu;
  const { odPacjenta, nowa, notatka, granica, warunki, minuty, wolne, wolna, zajete, znane } = zbierz(r, dane, teraz);
  const ostatnia = dane.messages.at(-1)?.role === "user" ? (odPacjenta.at(-1) ?? "") : "";
  // O alarmie decyduje AI. Pacjent widzi wtedy zwykłą wiadomość, ale bez żadnych godzin.
  const alarm = r.ruch === "alarm";
  const pilnosc = alarm || (notatka.nasilenie ?? 0) >= SILNY_BOL ? "pilne" : (r.pilnosc ?? (nowa ? null : dane.pilnosc) ?? pilnoscZRodzaju(notatka));
  const t = TEKSTY[r.jezyk];

  const wczesniej = prosbaOWczesniej(r, dane, teraz);
  // Życzenie „wcześniej” nie może przygasić w kalendarzu godziny, która pacjentowi zostaje.
  if (wczesniej) return { ...wczesniej, jezyk: r.jezyk, notatka, pilnosc, warunki: dane.warunki, granica, tryb };

  let ruch = r.ruch;
  let prosba: SzkicProsby | null = null;
  if (ruch === "zapytaj_dentyste") {
    const wolnoPytac = dane.prosby.filter((p) => p.typ === "pytanie").length < NAJWIECEJ_PYTAN_DO_DENTYSTY;
    const wolnoOTermin = !dane.prosby.some((p) => p.typ === "termin");
    const wspolne = { notatka, granica, pytanie: r.pytanie, teraz, zajete: [...zajete, ...dane.zajete] };
    prosba = r.pytanie ? (wolnoPytac ? ulozProsbe(wspolne, "pytanie") : null) : wolnoOTermin ? ulozProsbe(wspolne, "termin") : null;
    if (!prosba) ruch = "rozmowa";
  }
  // Zwykła godzina w klinice obok „proszę jechać na dyżur” mówiłaby, że można poczekać.
  const naDyzur = !alarm && !dane.umowiona && maJechacNaDyzur(odPacjenta);
  if (naDyzur && prosba?.typ === "termin") [prosba, ruch] = [null, "rozmowa"];
  if (ruch === "nowa_wizyta" && !dane.umowiona) ruch = "rozmowa";
  // Wizyta sprzed tej rozmowy: najpierw numer telefonu, a resztę prowadzą przyciski.
  const obce = ruch === "odwolaj" && oCudzych(odPacjenta);
  const pytaONumer = !obce && ruch === "odwolaj" && !dane.umowiona && !dane.termin && !dane.proponowane.length;
  if (ruch === "odwolaj" && !dane.umowiona && !pytaONumer) ruch = "rozmowa";
  const umawia = !naDyzur && (ruch === "rozmowa" || ruch === "nowa_wizyta");

  const doPustegoPola = (z: string) => !prosba && !jestOtwarta(dane) && oPoluEmail(z);
  const calosc = zdania(r.reply);
  const wolnaMimoWszystko = calosc.map((z) => niebyZajeta(z, wolne, teraz.dzien)).find((w) => w !== null) ?? null;
  let prawda = calosc.filter((z) => coNieTak(z, znane) === null && !niebyZajeta(z, wolne, teraz.dzien) && !doPustegoPola(z) && !(alarm && godzinyWTekscie(z).length));
  // Instrukcja w kilku krótkich zdaniach: każde osobno wygląda niewinnie, dopiero razem widać wyciek.
  if (wyciek(prawda.join(" "))) prawda = [];
  let reply = prawda.join(" ");

  // Od tego miejsca kalendarz i karta dopasowują się do tego, co stoi w wiadomości.
  let proponowane = alarm || naDyzur || pytaONumer ? [] : r.proponowane.filter(wolna);
  const godziny = godzinyWTekscie(reply);
  const dni = dniWZdaniu(reply, teraz.dzien);
  const zWiadomosci = (dzien: (d: string) => boolean) => [...new Set(godziny)].flatMap((g) => wolne.find((w) => w.start === g && dzien(w.dzien)) ?? []);
  // „Jutro o 8:00 pasuje?” to dopiero propozycja, nawet gdy model wpisał ją już jako wybraną.
  const pyta = !dane.termin && r.termin !== null && prawda.some((z) => z.endsWith("?") && godzinyWTekscie(z).includes(r.termin!.start));
  if (pyta && r.termin && wolna(r.termin) && !proponowane.length && umawia) proponowane = [r.termin];
  // Mama trójki dzieci bierze trzy godziny naraz. Karta zaczyna od pierwszej, a resztę dobiera dla kolejnych osób.
  const kilkaOsob = KILKA_OSOB.test(uprosc(odPacjenta.join(" ")));
  // „To środa o 8:00. Proszę wpisać imię”, a pole z godziną puste: pacjent widzi potwierdzenie, więc godzina ma być wybrana.
  const prosiODane = /imi[ęe]|telefon|your name|phone|ім.я/iu.test(reply) && /poni[żz]ej|below|нижче/iu.test(reply);
  const potwierdzona = !r.termin && !dane.termin && !dane.umowiona && prosiODane && dni && (new Set(godziny).size === 1 || kilkaOsob) ? zWiadomosci(dni)[0] : undefined;
  // „Proszę wpisać imię i telefon poniżej” bez godziny: pola pojawią się tylko przy wybranej, więc chodzi o tę jedną podaną przed chwilą.
  const jedyna = umawia && !r.termin && !dane.termin && !dane.umowiona && prosiODane && !godziny.length && (dane.proponowane.length === 1 || kilkaOsob) ? dane.proponowane[0] : undefined;
  const nowyWybor = pyta ? null : (potwierdzona ?? jedyna ?? (r.termin && !tenSam(r.termin, dane.umowiona) ? r.termin : null) ?? (prosba?.typ === "pytanie" ? wybranaSlowami(ostatnia, dane) : null));
  const wybrany = nowyWybor && wolna(nowyWybor) ? nowyWybor : null;
  if (wybrany) proponowane = [];
  // „Po południu jutro o 15:00, pasuje?”, a wybrane zostaje 8:30: bez tego zapisałaby się godzina, z której pacjent rezygnuje.
  if (umawia && !wybrany && dane.termin && !proponowane.length && dni && /\?|woln/i.test(reply)) {
    const inne = zWiadomosci(dni);
    if (inne.length <= 2 && !inne.some((w) => tenSam(w, dane.termin))) proponowane = inne;
  }
  // „Jednak jutro nie mogę”, zanim cokolwiek się zapisało: to zmiana wybieranej godziny, a nie odwołanie wizyty.
  const rezygnuje = r.ruch === "odwolaj" && !dane.umowiona && !pytaONumer;
  const nadal = dane.termin && !rezygnuje && !proponowane.length && wolna(dane.termin) ? dane.termin : null;
  const termin = umawia || (!naDyzur && prosba?.typ === "pytanie") ? (wybrany ?? nadal) : null;

  const podaj = (wolneGodziny: Termin[], ...przed: string[]) => {
    proponowane = wolneGodziny;
    reply = [...przed, t.proponuje(wolneGodziny, teraz.dzien)].join(" ");
  };
  // Rodzaj wizyty zmienia jej długość, więc wybrana godzina może przestać wystarczać. Wtedy jej nie zapisujemy.
  const zaKrotka = umawia && !termin && !proponowane.length ? [nowyWybor, dane.termin].find((g) => g && !wolna(g)) : null;
  const najblizsza = zaKrotka && najblizszaWolna(zaKrotka, wolne, warunki, minuty);
  if (zaKrotka && najblizsza) podaj([najblizsza], t.nieZmiesciSie(minuty, zaKrotka));
  else if (umawia && !termin && wolnaMimoWszystko) podaj([wolnaMimoWszystko], ...prawda.filter((z) => !z.endsWith("?") && !godzinyWTekscie(z).length));
  else if (umawia && !termin && !godziny.length && calosc.some((z) => godzinyWTekscie(z).length)) {
    // Model dwa razy podał godzinę, której nie ma. Dopiero wtedy kod podaje prawdziwą.
    const prawdziwe = (proponowane.length ? proponowane : dopasujGodziny(warunki, wolne, minuty).godziny).slice(0, 2);
    if (prawdziwe.length) podaj(prawdziwe, ...prawda.filter((z) => !/pasuje\?$|przyjechać\?$|poni[żz]ej/iu.test(z)));
  } else if (umawia && !termin && !proponowane.length && godziny.length && godziny.length < 3) {
    // Godzina jest w wiadomości, a lista pusta. „8:00 czy 9:00?” bez dnia dotyczy dnia, o którym była mowa przed chwilą.
    proponowane = zWiadomosci(dni ?? ((d) => dane.proponowane.some((p) => p.dzien === d)));
  }

  if (alarm && !/\b112\b|\bSOR\b/.test(reply) && !dane.messages.some((m) => m.role === "assistant" && /\b112\b/.test(m.content))) reply = t.alarm;
  else if (pytaONumer) reply = t.podajNumer;
  else if (obce) reply = t.cudzeWizyty;
  // „Proszę od razu jechać na dyżur” i zaraz „najbliżej mamy jutro” wykluczają się nawzajem.
  if (!alarm && potrzebaPierwszejPomocy(ostatnia) && !(prawda.length && juzWieDokad(dane, ostatnia) && maJechacNaDyzur(odPacjenta.slice(0, -1)))) {
    reply = mozeMleczny(odPacjenta.join(" \n ")) ? t.pierwszaPomocDziecko : t.pierwszaPomoc;
    if (!termin) proponowane = [];
  } else if (naDyzur && !pytaONumer) {
    const bezTerminow = prawda.filter((z) => !godzinyWTekscie(z).length && !/kalendarz|calendar|календар/i.test(z)).join(" ");
    reply = [bezTerminow, (bezTerminow && juzWieDokad(dane, ostatnia)) || DOKAD.test(bezTerminow) ? "" : t.naDyzur].filter(Boolean).join(" ");
  }
  if (!reply) reply = t.zastepcze[ruch];
  // Obok „proszę dzwonić pod 112” pole na e-mail wyglądałoby jak propozycja, żeby poczekać na odpowiedź.
  if (/\b112\b/.test(reply) && !oPoluEmail(reply)) [prosba, ruch] = [null, ruch === "zapytaj_dentyste" ? "rozmowa" : ruch];

  // W kalendarzu świecą się godziny z wiadomości. Gdy nie ma w niej żadnej, zostają podane wcześniej, o ile dalej pasują.
  if (!godzinyWTekscie(reply).length) {
    const teSame = JSON.stringify(warunki) === JSON.stringify(dane.warunki);
    proponowane = umawia && !termin && !pytaONumer ? dane.proponowane.filter((p) => wolna(p) && (teSame || spelnia(warunki, p, minuty))) : [];
  }
  return { reply, ruch, jezyk: r.jezyk, notatka, pilnosc, warunki, granica, proponowane, termin, prosba, tryb };
}
