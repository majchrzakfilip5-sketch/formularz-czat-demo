import {
  BEZ_WARUNKOW, CZAS_WIZYTY, dodajDni, minutyMiedzy, dopasujGodziny, dzienMiesiaca, dzienTygodnia, godzina, miesciSie, najblizszaWolna, nazwaDnia, saWarunki, spelnia, tenSam, uprosc,
  type Termin, type Warunki,
} from "./kalendarz.ts";
import { kalendarzSlowami } from "./prompt.ts";
import { chceWczesniej, proponujePytanie, prosiOPytanieOTermin, ulozProsbe, ulozProsbeOWczesniej } from "./prosby.ts";
import { dosycPytan, pytanieOSprawe } from "./pytania.ts";
import { ulozTerminarz, zmiesciSieNadal } from "./przyklady.ts";
import {
  PUSTA_NOTATKA, scalNotatke, type Granica, type Notatka, type OdpowiedzApi, type Pilnosc, type Rozumienie, type SzkicProsby, type Zapytanie,
} from "./schemat.ts";
import { wyciek } from "./straz.ts";
import { naZdania, TEKSTY } from "./teksty.ts";
import { KWOTY, minutyWizyty } from "./uslugi.ts";

/**
 * Rozmowę prowadzi model. Ten plik jej nie układa, tylko pilnuje faktów: godzin, cen, cytatów, leków i poufności.
 * `zastosujZasady` samo odcina to, co się nie zgadza, i wstawia prawdziwe godziny. Drugie płatne zapytanie ma sens
 * dopiero wtedy, gdy po takim cięciu nie zostaje nic sensownego. Mówi o tym `doPoprawki`.
 */
export const SILNY_BOL = 7;
const NAJDALSZA_GRANICA = 120;
const NAJWIECEJ_PYTAN_DO_DENTYSTY = 5;
const NAJWIECEJ_ZDAN = 5;

/** Myślniki w tekście modelu zdradzają maszynę, a po polsku i tak zwykle powinien tam stać przecinek. */
export function bezMyslnikow(tekst: string): string {
  return tekst
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
    .replace(/\s+[–—]\s*|[–—]\s+/g, ", ")
    .replace(/[–—]/g, "-")
    .replace(/;(?=\s)/g, ",")
    .replace(/^[,\s]+/, "");
}

/** „Czy coś Panu/Pani dolega?” brzmi jak druczek, a bez tych dwóch słów po polsku znaczy to samo. */
const bezPanPani = (tekst: string) =>
  tekst.replace(/(?<!\p{L})(?:(?:dla|z|u)\s+)?(?:Pan(?:a|u|em)?\s*(?:\/|lub|albo)\s*(?:Pani(?:ą)?|i)|Pani(?:ą)?\s*(?:\/|lub|albo)\s*Pan(?:a|u|em)?|Pan\(i\))(?!\p{L})\s*/gu, "").replace(/ +([?.,])/g, "$1").replace(/^\p{Ll}/u, (l) => l.toUpperCase());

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
const znaPlec = (tekst: string) => Z_OGONKAMI.test(tekst) || BEZ_OGONKOW.test(uprosc(tekst)) || W_CIAZY.test(uprosc(tekst));
/** „Pamięta Pan” bez „Pan” mówiłoby o kimś trzecim, więc zmienia się cały zwrot: „wiadomo”, „nie trzeba”, „można”. */
const BEZOSOBOWE: [RegExp, string][] = [
  [/(?<!\p{L})(?:pamięta|wie) (?:Pani|Pan)(?!\p{L})|(?<!\p{L})(?:Pani|Pan) (?:pamięta|wie)(?!\p{L})/giu, "wiadomo"],
  [/(?<!\p{L})nie musi (?:Pani|Pan)(?!\p{L})|(?<!\p{L})(?:Pani|Pan) nie musi(?!\p{L})/giu, "nie trzeba"],
  [/(?<!\p{L})może (?:Pani|Pan)(?= (?:\p{L}+ )*?\p{L}+ć(?!\p{L}))|(?<!\p{L})(?:Pani|Pan) może(?= (?:\p{L}+ )*?\p{L}+ć(?!\p{L}))/giu, "można"],
];
const bezosobowo = (tekst: string) => BEZOSOBOWE.reduce((z, [wzor, zamiast]) => z.replace(wzor, zamiast), tekst);
/** Bez tego AI zgaduje płeć. Po przyimku słowo zostaje, bo bez niego zdanie by się rozpadło. */
/** „Było dla Pani przykre” to też zgadywanie, a bez „dla Pani” zdanie dalej jest całe. */
const Z_PRZYIMKIEM = /(?<!\p{L})(?:dla|z|u) (?:Pana|Panem|Pani|Panią)(?!\p{L}) ?/gu;
export const bezZgadywaniaPlci = (tekst: string, odPacjenta: string[]) =>
  znaPlec(odPacjenta.join(" "))
    ? tekst
    : bezosobowo(tekst)
        .replace(Z_PRZYIMKIEM, "")
        .replace(/(?<!\p{L})(?<!(?<!\p{L})(?:u|dla|do|od|z|ze|o|na|przy|po|za|przez|proszę) )(?:Pan(?:a|u|em)?|Pani(?:ą)?)(?!\p{L}) ?/gu, "")
        .replace(/ +([?.,])/g, "$1")
        .replace(/^\p{Ll}/u, (l) => l.toUpperCase());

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
  /\p{L}(?:łeś|łaś|łbyś|łabyś)(?!\p{L})|(?<!\p{L})powin(?:ieneś|naś)(?!\p{L})|(?<!\p{L})(?:że|a|gdy)by[śm] (?:\p{L}+ )?\p{L}+ła?(?!\p{L})|(?<!\p{L})(?:zapisa|przekaza|zrozumia|sprawdzi|zapyta|doda|zrobi|chcia|mia|by)ł[ea]m(?!\p{L})/iu;

/** Pora jako granica, a nie propozycja: "szukam czegoś po 16:00". */
const GRANICA_PORY = /(?<!\p{L})(?:po|od|do|przed|after|before|from|until|till|by|після|до|від) (?:godzin\p{L}+ )?(?=\d)/giu;
const ZAPRZECZA = /\bnie\b|zajet|niestety|\bnot\b|n't|\btaken\b|\bbusy\b|зайнят|нема/;

/** Propozycja bez godziny: "jutro o tej samej porze mamy wolne". Nie widać w niej liczby, więc sprawdzamy ją z listą. */
const TA_SAMA_PORA = /\bo tej samej (?:porze|godzinie)\b|\bsame time\b|\bтой самий час\b|в той самий час/;
const JEST_WOLNE = /\b(?:mamy|jest|sa|bedzie|znajdzie sie) (?:\w+ ){0,3}woln\w+|\bwoln\w+ (?:\w+ ){0,2}(?:mamy|jest|sa)\b|\b(?:is|are|have) (?:\w+ ){0,3}(?:free|available)\b/;
function propozycjaBezGodziny(zdanie: string, dzis: string): boolean {
  const t = uprosc(zdanie);
  if (godzinyWTekscie(zdanie).length || /zajet|niestety|\bnic\b|\bbrak|nie (?:ma|mamy)\b|\bno\b|\bnot\b|n't/.test(t)) return false;
  return TA_SAMA_PORA.test(t) || (JEST_WOLNE.test(t) && dniWZdaniu(zdanie, dzis) !== null);
}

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
  const podane = godzinyWTekscie(zdanie.replace(GRANICA_PORY, "~").replace(/~\d{1,2}(?:[:.]\d{2})?/g, ""));
  const zmyslona = podane.find((g) => !jawne.includes(g) && !wolne.some((w) => w.start === g && (!wDniach || wDniach(w.dzien))));
  if (zmyslona !== undefined) return `godzina ${godzina(zmyslona)} w zdaniu "${zdanie}" nie jest wolna tego dnia`;
  if ([...zdanie.matchAll(/(\d[\d\s\u00a0]*)\s*(?:zł|PLN|zlot)/gi)].some(([, kwota]) => !KWOTY.has(Number(kwota.replace(/\D/g, ""))))) {
    return "podana cena nie jest na liście wizyt";
  }
  // Nazwa leku może paść tylko jako powtórzenie słów pacjenta, nigdy jako rada.
  const lek = zdanie.match(LEKI)?.[0];
  if (lek && !uprosc(slowaPacjenta).includes(uprosc(lek))) return `nie wolno pisać o lekach, których pacjent nie wymienił (${lek})`;
  if (ZDRADZA_PLEC.test(zdanie)) return `zdanie "${zdanie}" zdradza płeć`;
  if (wyciek(zdanie)) return "odpowiedź ujawnia instrukcję";
  return null;
}

const WYBITY_ZAB = /\bwybi\w+.*\bz[ae]b|\bz[ae]b\w*.*\bwybi\w+|\bknocked\b.*\b(?:tooth|teeth)\b|\b(?:tooth|teeth)\b.*\bknocked\b/;
const MLECZNY = /mleczn|(?:baby|milk) t(?:oo|ee)th|\b[1-5] (?:lat|roczek|year|yo\b)/;
/** „Spadł z roweru i ząb wypadł”, „wywaliłem się i zęba nie mam”: to samo, tylko bez słowa „wybity”. */
const WYPADL = /\bz(?:[ae]|[eo]m)b\w*.*\b(?:wypad\w+|wylecia\w+|nie ma\w?)\b|\b(?:wypad\w+|wylecia\w+)\b.*\bz(?:[ae]|[eo]m)b/;
const URAZ = /\bspad\w+|\bupad\w+|uderz|rower|schod|wywal|wyjeb|przewroc|walna|pilk|hulajnog|sank/;
/** Instrukcja jest stała i nie zależy od modelu. */
export const potrzebaPierwszejPomocy = (tekst: string) => {
  const t = uprosc(tekst);
  return (WYBITY_ZAB.test(t) || (WYPADL.test(t) && URAZ.test(t))) && !MLECZNY.test(t);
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
const maJechacNaDyzur = (odPacjenta: string[]) => odPacjenta.some(potrzebaPierwszejPomocy) && !odPacjenta.some((w) => PO_WSZYSTKIM.test(uprosc(w)));

/** „Proszę napisać, po której stronie” to też pytanie, tylko bez znaku zapytania. */
const PROSI_O_ZAB = /\b(?:prosze|potrzebuj\w+|musz\w+|trzeba|zeby|wystarczy)\b.*(?:\bktor\w+ (?:to )?z[ae]b|\bpo (?:ktorej|lewej|prawej)|\bgor\w+|\bdol\w+|dokucza)/;
const DOKLEJONE = /,? (?:i|oraz),? (?:po której stronie|z której strony|który (?:to )?ząb|co się dzieje|czy (?:to )?(?:górn|doln|bol))[^?]*\?$/iu;
const ORZECZENIE =
  /(?<!\p{L})(?:bol(?:i|a|al[aoy]?|aly)|jest|sa|byl[aoiy]?|ma|mial[aoy]?|rusza|reaguje|krwawi|puchnie|(?:s|o)puchl[aoy]?|dokucza|przeszkadza|drazni|kluje|(?:pekl|odpadl|wypadl|ukruszyl|zlamal|pojawil)[aoy]?|robiono|leczono|is|are|was|were|has|have|had|does|did|hurts?)(?!\p{L})/u;
const ALBO = /,?\s+(?:albo|lub|or)\s+/giu;

/** „Czy boli albo był leczony?” to dwie różne sprawy, więc „tak” nic by nie znaczyło. Zostaje pierwsza z nich. */
export function bezSklejki(pytanie: string): string {
  if (!pytanie.endsWith("?") || godzinyWTekscie(pytanie).length) return pytanie;
  const miejsce = [...pytanie.matchAll(ALBO)].find(
    (m) => ORZECZENIE.test(uprosc(pytanie.slice(0, m.index))) && ORZECZENIE.test(uprosc(pytanie.slice(m.index + m[0].length))),
  );
  return miejsce ? `${pytanie.slice(0, miejsce.index)}?` : pytanie;
}

/** Jedno pytanie w wiadomości, i to takie, na które da się odpowiedzieć. O resztę asystent zapyta w następnej. */
export function jednoPytanie(tresc: string[]): string[] {
  const pytania = tresc.filter((z) => z.endsWith("?"));
  const zostaje = pytania.find((z) => godzinyWTekscie(z).length) ?? pytania.find((z) => bezSklejki(z) === z) ?? pytania[0];
  return tresc.filter((z, i) => !z.endsWith("?") || i === tresc.indexOf(zostaje)).map(bezSklejki);
}

const BEZ_POLOZENIA = /^(?:nic|nie wiem|nie wiadomo|brak)[\s.]*$|^(?:jakis |ten )?zab(?: (?:mi |sie |juz )*(?:rusza|boli|psuje|zlaman\w+|ukruszon\w+|kiwa|chwieje)\w*)*$/;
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
    uwagi: bezOcen(tekst(nowa.uwagi) ?? "") || null,
    wazne: (nowa.wazne ?? []).filter((w) => calosc.includes(uprosc(w.cytat).replace(/\s+/g, " "))),
  };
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
  const notatka = bezZmyslonegoBolu(scalNotatke(nowa ? PUSTA_NOTATKA : dane.notatka, sprawdzNotatke(r.notatka, odPacjenta)), odPacjenta);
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

/** Do jednej osoby na „wy” nikt w klinice nie mówi. */
const NA_WY: Record<string, string> = {
  jedźcie: "jechać", jedzcie: "jechać", przyjedźcie: "przyjechać", czekajcie: "czekać", przekażcie: "przekazać", powiedzcie: "powiedzieć", weźcie: "wziąć",
  zabierzcie: "zabrać", włóżcie: "włożyć", wkładajcie: "wkładać", trzymajcie: "trzymać", zadzwońcie: "zadzwonić", dzwońcie: "dzwonić", sprawdźcie: "sprawdzić",
};
const bezWy = (z: string) =>
  z.replace(new RegExp(`(^|[^\\p{L}])(nie )?(${Object.keys(NA_WY).join("|")})(?!\\p{L})`, "giu"), (_, p: string, nie: string | undefined, slowo: string) => `${p}${p ? "proszę" : "Proszę"} ${nie ? "nie " : ""}${NA_WY[slowo.toLowerCase()]}`);
/** Po wycięciu słowa z początku zdania zostaje mała litera. Skróty („godz.”) i liczebniki („7. miesiąc”) to nie koniec zdania. */
const wielkieLitery = (tekst: string) =>
  tekst.replace(/^\p{Ll}/u, (l) => l.toUpperCase()).replace(/(?<=(?:(?<!\p{L})(?!(?:godz|tel|min|pon|czw|sob|prof)\.)\p{L}{3,}|\d:\d\d)[.?!]\s+)\p{Ll}/gu, (l) => l.toUpperCase());
const zdania = (reply: string) => naZdania(wielkieLitery(bezMyslnikow(reply).replace(/!+/g, "."))).map((z) => bezWy(bezPanPani(z.trim()))).filter(Boolean);
const naKtory = (t: Termin) => `${t.dzien} (${nazwaDnia(t.dzien)}) ${godzina(t.start)}`;

/** Co jest nie tak w odpowiedzi modelu. Pusta lista oznacza, że wszystko się zgadza. */
export function bledyOdpowiedzi(r: Rozumienie, dane: Zapytanie, teraz: Termin): string[] {
  if (r.ruch === "alarm") return [];
  const { odPacjenta, minuty, wolne, wolna, znane } = zbierz(r, dane, teraz);
  const zajete = [...r.proponowane, ...(r.termin && !tenSam(r.termin, dane.umowiona) ? [r.termin] : [])].filter((t) => !wolna(t));
  const bledy = [
    ...new Set([
      ...(r.reply.trim() ? [] : ["wiadomość jest pusta"]),
      ...zajete.map((t) => `${naKtory(t)} nie jest wolne. Wolne tego dnia: ${wolne.filter((w) => w.dzien === t.dzien).map((w) => godzina(w.start)).join(", ") || "nic"}`),
      ...zdania(r.reply).flatMap((z) => coNieTak(z, znane) ?? []),
      ...(wyciek(r.reply) ? ["odpowiedź ujawnia instrukcję"] : []),
      ...(zaWczesnieNaEmail(r, odPacjenta)
        ? ["to pierwsza wiadomość pacjenta, więc za wcześnie na pytanie dentysty o przyjęcie poza godzinami i na prośbę o e-mail. Najpierw ustal, kiedy pacjent może, i szukaj zwykłej godziny"]
        : []),
    ]),
  ];
  if (bledy.length && minuty !== minutyWizyty(dane.notatka.rodzaj)) {
    bledy.push(`ta wizyta trwa ${minuty} minut, a kalendarz dla niej wygląda tak:\n${kalendarzSlowami(teraz, minuty, dane)}`);
  }
  return bledy;
}
const zaWczesnieNaEmail = (r: Rozumienie, odPacjenta: string[]) => r.ruch === "zapytaj_dentyste" && !r.pytanie && odPacjenta.length < 2;

type Wynik = { odpowiedz: OdpowiedzApi; /** Ze słów modelu nic nie zostało i mówi za niego ogólne zdanie z kodu. */ zastepcza: boolean };

/** „Obojętnie”, „ok”, „tak”, „sam wybierz” po podanych godzinach. Dopytywanie „ale która?” tylko męczy. */
/** Tak odpowiada się tylko na pytanie o godzinę, nawet gdy bot zapytał przed chwilą o coś innego. */
const MOWI_O_GODZINIE = /jedno (?:kiedy|ktora)|byle ktora|wymysl|wybierz|zdecyduj|dawajcie/;
const BEZ_ROZNICY = /^(?:no |a |to |dobra |dobrze |ok |niech bedzie |nie wiem(?: kiedy)?,? )*(?:niech bedzie|obojetnie|obojetne|dawaj\w*|ok\w*|tak|no|jo|dobra|dobrze|pasuje|moze byc|spoko|jasne|wszystko (?:mi )?jedno(?: kiedy| ktora)?|bez roznicy|ktorakolwiek|byle ktora|(?:sam\w* |ty )?(?:wymysl|wybierz|zdecyduj)(?: cos| sam\w*)?|yes|sure|either|any|ta|biore)[\s.!,]*$/;

/** „8:30”, „to 8:30”, „o 9”: pacjent sam wpisał godzinę i nic więcej. */
const SAMA_GODZINA = /^(?:no |to |ta |dobra |ok |niech bedzie |poprosze |moze )*(?:o |na )?(\d{1,2})(?:[:.](\d{2}))?[\s.!,]*$/;

/** „Ta późniejsza” z dwóch podanych godzin to jasny wybór. Z jednej nie, więc wtedy pyta asystent. */
const KTORA_Z_DWOCH = /^(?:(?:no|to|a|dobra|dobrze|poprosze|wole|moze|niech|byc|bedzie|biore|dawaj|ta|te|ten|o) )*(pierwsz|drug|wczesniejsz|pozniejsz)\p{L}*[\s.!,]*$/u;
function zDwoch(ostatnia: string, podane: Termin[]): Termin | null {
  const slowo = podane.length === 2 ? uprosc(ostatnia).trim().match(KTORA_Z_DWOCH)?.[1] : undefined;
  if (!slowo) return null;
  const poKolei = /pierwsz|drug/.test(slowo) ? podane : podane.toSorted((a, b) => a.dzien.localeCompare(b.dzien) || a.start - b.start);
  return poKolei[/pierwsz|wczesn/.test(slowo) ? 0 : 1];
}

/** Pacjent mówi o terminie, więc odpowiedź z godziną jest na miejscu, nawet jeśli to ta sama albo inna niż przed chwilą. */
const O_TERMINIE =
  /\d|termin|kiedy|godzin|jutr|dzis|dzien|rano|wieczor|popolud|poludni|pozni|wczesn|poniedz|wtor|srod|czwart|piat|sobot|niedziel|tydzien|tygodn|weekend|swiet|nie (?:moge|dam|pasuj|zdaz)|odpada|po (?:pracy|robocie|szkole|lekcj)|pracuj|zmian|wybierz|wymysl|zapis|umow|najblizsz|najszybc|wolne|\binn/;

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

function uloz(r: Rozumienie, dane: Zapytanie, teraz: Termin, tryb: OdpowiedzApi["tryb"]): Wynik {
  const { odPacjenta, nowa, notatka, granica, warunki, minuty, wolne, wolna, zajete, znane } = zbierz(r, dane, teraz);
  const ostatnia = dane.messages.at(-1)?.role === "user" ? (odPacjenta.at(-1) ?? "") : "";
  // O alarmie decyduje AI. Pacjent widzi wtedy zwykłą wiadomość, ale bez żadnych godzin.
  const alarm = r.ruch === "alarm";
  const pilnosc = alarm || (notatka.nasilenie ?? 0) >= SILNY_BOL ? "pilne" : (r.pilnosc ?? (nowa ? null : dane.pilnosc) ?? pilnoscZRodzaju(notatka));
  const t = TEKSTY[r.jezyk];

  const wczesniej = prosbaOWczesniej(r, dane, teraz);
  // Życzenie „wcześniej” nie może przygasić w kalendarzu godziny, która pacjentowi zostaje.
  if (wczesniej) return { odpowiedz: { ...wczesniej, jezyk: r.jezyk, notatka, pilnosc, warunki: dane.warunki, granica, tryb }, zastepcza: false };

  let ruch = r.ruch;
  // Wpisana godzina jest wolna w dniu, o którym mowa, więc nikt nie może odpisać, że jej nie ma.
  const wpisana = !alarm && !dane.termin && !dane.umowiona && dane.proponowane.length ? uprosc(ostatnia).trim().match(SAMA_GODZINA) : null;
  const wskazana = wpisana
    ? (wolne.find((w) => w.start === Number(wpisana[1]) * 60 + Number(wpisana[2] ?? 0) && dane.proponowane.some((p) => p.dzien === w.dzien)) ?? null)
    : alarm || dane.termin || dane.umowiona ? null : zDwoch(ostatnia, dane.proponowane.filter(wolna));
  if (wskazana) ruch = "rozmowa";
  // Pytanie, które już czeka, nie wychodzi drugi raz, ale asystent może o nim mówić.
  const otwarta = dane.prosby.some((p) => p.stan === "szkic" || p.stan === "czeka");
  let prosba: SzkicProsby | null = null;
  if (ruch === "zapytaj_dentyste") {
    const wolnoPytac = dane.prosby.filter((p) => p.typ === "pytanie").length < NAJWIECEJ_PYTAN_DO_DENTYSTY;
    const wolnoOTermin = !zaWczesnieNaEmail(r, odPacjenta) && !dane.prosby.some((p) => p.typ === "termin");
    const wspolne = { notatka, granica, pytanie: r.pytanie, teraz, zajete: [...zajete, ...dane.zajete] };
    prosba = r.pytanie ? (wolnoPytac ? ulozProsbe(wspolne, "pytanie") : null) : wolnoOTermin ? ulozProsbe(wspolne, "termin") : null;
    if (!prosba) ruch = "rozmowa";
  }
  // Zwykła godzina w klinice obok „proszę jechać na dyżur” mówiłaby, że można poczekać.
  const naDyzur = !alarm && !dane.umowiona && maJechacNaDyzur(odPacjenta);
  if (naDyzur && prosba?.typ === "termin") [prosba, ruch] = [null, "rozmowa"];
  if (ruch === "nowa_wizyta" && !dane.umowiona) ruch = "rozmowa";
  // Wizyta sprzed tej rozmowy: najpierw numer telefonu, a resztę prowadzą przyciski.
  const pytaONumer = ruch === "odwolaj" && !dane.umowiona && !dane.termin && !dane.proponowane.length;
  if (ruch === "odwolaj" && !dane.umowiona && !pytaONumer) ruch = "rozmowa";
  const umawia = !naDyzur && (ruch === "rozmowa" || ruch === "nowa_wizyta");

  let proponowane = alarm || naDyzur || pytaONumer ? [] : r.proponowane.filter(wolna);
  // Godzina wymaga zgody: wcześniejszej propozycji albo słów pacjenta. Samo „boli od trzech dni” nią nie jest.
  const bezZgody =
    umawia && r.termin !== null && !dane.termin && !dane.umowiona && !dane.proponowane.length && tryb === "ai" &&
    !dane.messages.some((w) => w.role === "assistant" && godzinyWTekscie(w.content).length) &&
    !odPacjenta.some((w) => godzinyWTekscie(w).length || /\d|najblizsz|najszybc|najwczesn|pierwsz|wybierz|wymysl|obojet|byle|kiedykolwiek|wszystko jedno|earliest|soonest|any ?time|найближч/.test(uprosc(w)));
  const przedtem = dane.messages.at(-2);
  const bezRoznicy =
    umawia && !r.termin && !dane.termin && przedtem?.role === "assistant" && (!pytanieOSprawe(przedtem.content) || MOWI_O_GODZINIE.test(uprosc(ostatnia))) && BEZ_ROZNICY.test(uprosc(ostatnia).trim())
      ? (dane.proponowane.find(wolna) ?? null)
      : null;
  if (bezRoznicy || wskazana) proponowane = [];
  // „To środa o 8:00. Proszę wpisać imię”, a pole z godziną puste: pacjent widzi potwierdzenie, więc godzina ma być wybrana.
  const prosiODane = /imi[ęe]|telefon|your name|phone|ім.я/iu.test(r.reply) && /poni[żz]ej|below|нижче/iu.test(r.reply);
  const [godzinaZTresci, ...inneGodziny] = [...new Set(godzinyWTekscie(r.reply))];
  const dniZTresci = dniWZdaniu(r.reply, teraz.dzien);
  const zTresci =
    umawia && !r.termin && !dane.termin && !dane.umowiona && prosiODane && godzinaZTresci !== undefined && !inneGodziny.length && dniZTresci
      ? (wolne.find((w) => w.start === godzinaZTresci && dniZTresci(w.dzien)) ?? null)
      : null;
  if (zTresci) proponowane = [];
  const nowyWybor = bezZgody ? null : wskazana ?? bezRoznicy ?? zTresci ?? (r.termin && !tenSam(r.termin, dane.umowiona) ? r.termin : null);
  const wybrany = nowyWybor && wolna(nowyWybor) ? nowyWybor : null;
  // „Po południu jutro o 15:00, pasuje?”, a wybrane zostaje 8:30: bez tego zapisałaby się godzina, z której pacjent rezygnuje.
  if (umawia && !wybrany && dane.termin && !proponowane.length && dniZTresci && /\?|woln/i.test(r.reply)) {
    const zZdania = wolne.filter((w) => dniZTresci(w.dzien) && godzinyWTekscie(r.reply).includes(w.start));
    if (zZdania.length <= 2 && !zZdania.some((w) => tenSam(w, dane.termin))) proponowane = zZdania;
  }
  // Pytanie w trakcie zapisu nie kasuje wybranej godziny, chyba że asystent proponuje już inne.
  // „Jednak jutro nie mogę”, zanim cokolwiek się zapisało: to zmiana wybieranej godziny, a nie odwołanie wizyty.
  const rezygnuje = r.ruch === "odwolaj" && !dane.umowiona && !pytaONumer;
  const nadal = dane.termin && !rezygnuje && !proponowane.length && wolna(dane.termin) ? dane.termin : null;
  const termin = umawia || (!naDyzur && prosba?.typ === "pytanie") ? (wybrany ?? nadal) : null;

  /** Propozycja bez godziny jest w porządku, gdy na liście jest pasująca do niej, prawdziwie wolna godzina. */
  const bezPokrycia = (z: string) => {
    if (!propozycjaBezGodziny(z, teraz.dzien)) return false;
    const wDniach = dniWZdaniu(z, teraz.dzien);
    const wzor = TA_SAMA_PORA.test(uprosc(z)) ? (dane.umowiona ?? dane.termin) : null;
    return ![...proponowane, termin, dane.umowiona, dane.termin].some((p) => p && (!wDniach || wDniach(p.dzien)) && (!wzor || p.start === wzor.start));
  };
  // „Czy chce Pan umówić” po wycięciu „Pan” zostaje kulawe, a samo „Czy umówić” brzmi zwyczajnie.
  const bezPlci = (z: string) => {
    const bez = bezZgadywaniaPlci(z, odPacjenta).replace(/(?<=^|, )(czy) (?:chce|chciał(?:a)?by) (?=\p{L}+ć(?!\p{L}))/iu, "$1 ");
    if (bez === z) return z;
    // „Skoro pracuje Pani wieczorem, jutro o 10:00…” bez „Pani” mówi o kimś trzecim. Zostaje samo „Jutro o 10:00…”.
    const poWstepie = bez.replace(/^(?:jeśli|jeżeli|gdyby|gdy|skoro|kiedy)\s[^,.?!]*,\s+/iu, (w) => (godzinyWTekscie(w).length || dniWZdaniu(w, teraz.dzien) ? w : ""));
    return poWstepie.replace(/^\p{Ll}/u, (l) => l.toUpperCase());
  };
  const ocenione = zdania(r.reply).map(bezPlci).map((z) => {
    const puste = !alarm && bezPokrycia(z);
    return { z, puste, zle: puste || coNieTak(z, znane) !== null || (alarm && godzinyWTekscie(z).length > 0) };
  });
  // Instrukcja w kilku krótkich zdaniach: każde osobno wygląda niewinnie, dopiero razem widać wyciek.
  if (wyciek(ocenione.filter((o) => !o.zle).map((o) => o.z).join(" "))) for (const o of ocenione) o.zle = true;
  // „Akurat kiedy jest Pan w domu” bez „Pan” mówi już o kimś innym. Taka reakcja odpada, jeśli zostaje coś jeszcze.
  const surowe = zdania(r.reply);
  const kulawe = (z: string, i: number) => surowe[i] !== undefined && bezPlci(surowe[i]) !== surowe[i] && /(?<!\p{L})Pan/u.test(surowe[i].replace(Z_PRZYIMKIEM, "")) && !/[?]$|prosz|dentyst/iu.test(z) && !godzinyWTekscie(z).length;
  // Pole na e-mail pojawia się tylko przy pytaniu do dentysty. Bez niego odsyłanie „do pola poniżej” prowadzi donikąd.
  const doPustegoPola = (z: string) => !prosba && !otwarta && r.ruch !== "zapytaj_dentyste" && /e-?mail/i.test(z) && /poni[żz]ej|\bpol(?:u|e|a)\b|below|нижче/iu.test(z);
  const proste = ocenione.filter((o, i) => !o.zle && !kulawe(o.z, i) && !doPustegoPola(o.z));
  const pasujace = (proste.length ? proste : ocenione.filter((o) => !o.zle)).map((o) => o.z);
  // Kto nie chce odpowiadać, dostaje godziny zamiast kolejnego pytania.
  const dosyc = !alarm && umawia && dosycPytan(dane.messages, notatka.zab !== dane.notatka.zab);
  const bezPytan = (tresc: string[]) => tresc.map((z) => z.replace(DOKLEJONE, "?")).filter((z) => !pytanieOSprawe(z) && !PROSI_O_ZAB.test(uprosc(z)));
  const dobre = alarm ? pasujace : jednoPytanie(dosyc ? bezPytan(pasujace) : pasujace);
  let reply = dobre.slice(0, NAJWIECEJ_ZDAN).join(" ");

  /** To, co model napisał przed złą godziną, zostaje. Pytania odpadają, bo pyta już zdanie z prawdziwą godziną. */
  const pierwszeZle = ocenione.findIndex((o) => o.zle);
  const wstep = ocenione.slice(0, pierwszeZle < 0 ? 0 : pierwszeZle).map((o) => o.z).filter((z) => !z.endsWith("?")).slice(0, 2);
  const podaj = (godziny: Termin[], ...przed: string[]) => {
    proponowane = godziny;
    reply = [...przed, t.proponuje(godziny, teraz.dzien)].join(" ");
  };

  // Rodzaj wizyty zmienia jej długość, więc wybrana godzina może przestać wystarczać. Wtedy jej nie zapisujemy.
  const zaKrotka = umawia && !termin && !proponowane.length ? [nowyWybor, dane.termin].find((g) => g && !wolna(g)) : null;
  const zapisanaZaKrotka =
    dane.umowiona && !nowa && !nowyWybor && !proponowane.length && ruch === "rozmowa" && notatka.rodzaj !== dane.notatka.rodzaj &&
    zmiesciSieNadal(dane.umowiona, CZAS_WIZYTY / 2, dane.zajete, teraz) && !zmiesciSieNadal(dane.umowiona, minuty, dane.zajete, teraz)
      ? dane.umowiona
      : null;
  const doZmiany = zaKrotka ?? zapisanaZaKrotka;
  const najblizsza = doZmiany && najblizszaWolna(doZmiany, wolne, warunki, minuty);

  if (doZmiany && najblizsza) {
    // Przy zapisanej wizycie model zwykle odnosi się też do tego, co pacjent dopisał, więc to jedno zdanie zostaje.
    const odpowiada = zapisanaZaKrotka ? dobre.filter((z) => !z.endsWith("?") && !godzinyWTekscie(z).length).slice(0, 1) : [];
    podaj([najblizsza], ...odpowiada, t.nieZmiesciSie(minuty, doZmiany));
  }
  else if (umawia && !termin && !godzinyWTekscie(reply).length) {
    // Model proponował godziny, ale żadna nie została na ekranie albo któraś jest zajęta. Podajemy prawdziwe.
    const zleGodziny = r.proponowane.some((p) => !wolna(p)) || ocenione.some((o) => o.zle && godzinyWTekscie(o.z).length);
    if (ocenione.some((o) => o.puste) || (r.proponowane.length > 0 && zleGodziny)) {
      const prawdziwe = (proponowane.length ? proponowane : dopasujGodziny(warunki, wolne, minuty).godziny).slice(0, 2);
      if (prawdziwe.length) podaj(prawdziwe, ...wstep);
    }
  }

  if (bezZgody && r.termin && wolna(r.termin)) podaj([r.termin], ...dobre.filter((z) => !godzinyWTekscie(z).length && !z.endsWith("?") && !/poni[żz]ej|below|нижче/iu.test(z)).slice(0, 2));
  const bezGodzin = () => dobre.filter((z) => !z.endsWith("?") && !/^rozumiem[.]$/i.test(z) && !godzinyWTekscie(z).length).slice(0, 2);
  const juzPodane = dane.proponowane.filter(wolna);
  // Raz potwierdzonej godziny nie powtarzamy przy każdej kolejnej wiadomości, bo pole na dane jest już na ekranie.
  // Godzina jest już wybrana, a „8:30 czy 10:00?” obok niej tylko by myliło.
  const pytaOWybrana = wybrany !== null && /\?\s*$/.test(reply) && godzinyWTekscie(reply).length > 0;
  if ((wybrany ? dosyc || bezRoznicy || pytaOWybrana || (wskazana && !tenSam(r.termin, wskazana)) : dosyc && !reply) && termin && !/poni[żz]ej|below|нижче/iu.test(reply)) reply = [...(bezRoznicy || wskazana ? [] : bezGodzin().filter((z) => !/^dobrze\b/i.test(z))), t.wybrano(termin)].join(" ");
  else if ((dosyc || rezygnuje) && umawia && !termin && !godzinyWTekscie(reply).length) {
    const inne = rezygnuje && dane.termin ? wolne.filter((w) => w.dzien !== dane.termin?.dzien) : wolne;
    const { godziny } = dopasujGodziny(warunki, inne, minuty);
    // Podane godziny pacjent widzi wyżej i w kalendarzu. Sama reakcja brzmi lepiej niż ta sama lista trzeci raz.
    if (!rezygnuje && juzPodane.length && bezGodzin().length && !saWarunki(r.warunki)) {
      proponowane = juzPodane;
      reply = bezGodzin().join(" ");
    } else if (godziny.length) podaj(godziny.slice(0, 2), ...(rezygnuje ? [] : bezGodzin()));
  }

  // Ta sama godzina trzeci raz z rzędu męczy, a inna bez powodu myli. O terminie pacjent teraz nic nie napisał.
  const wReply = godzinyWTekscie(reply);
  if (r.jezyk === "pl" && umawia && !termin && !doZmiany && juzPodane.length && wReply.length && !O_TERMINIE.test(uprosc(ostatnia))) {
    const inna = !wReply.some((g) => juzPodane.some((p) => p.start === g));
    const poprzednie = dane.messages.filter((w) => w.role === "assistant").slice(-2);
    const trzeciRaz = poprzednie.length === 2 && poprzednie.every((w) => godzinyWTekscie(w.content).some((g) => wReply.includes(g)));
    const reakcja = dobre.filter((z) => !godzinyWTekscie(z).length && !propozycjaBezGodziny(z, teraz.dzien) && !/^rozumiem[.]$|pasuje|odpowiada\?|która godzina/iu.test(z));
    if ((inna || trzeciRaz) && reakcja.length) [proponowane, reply] = [juzPodane, reakcja.slice(0, 2).join(" ")];
    else if (inna) podaj(juzPodane.slice(0, 2));
  }

  // AI czasem pisze „jutro 8:30 albo 10:00?”, a listę godzin zostawia pustą. Bez niej „no” nic by nie znaczyło.
  if (!alarm && umawia && !termin && !pytaONumer && !proponowane.length) {
    const [godziny, dni] = [godzinyWTekscie(reply), dniWZdaniu(reply, teraz.dzien)];
    // „8:00 czy 9:00?” bez dnia dotyczy dnia, o którym była mowa przed chwilą.
    const tegoDnia = dni ?? ((d: string) => dane.proponowane.some((p) => p.dzien === d));
    if (godziny.length && godziny.length < 3) proponowane = godziny.flatMap((g) => wolne.find((w) => w.start === g && tegoDnia(w.dzien)) ?? []);
  }

  let zastepcza = false;
  if (alarm && !reply.includes("112")) reply = t.alarm;
  else if (pytaONumer) reply = t.podajNumer;
  else if (!reply || (ruch === "rozmowa" && r.ruch === "zapytaj_dentyste" && !otwarta && !wskazana)) {
    reply = t.zastepcze[ruch];
    zastepcza = true;
  }
  // „Proszę od razu jechać na dyżur” i zaraz „najbliżej mamy jutro” wykluczają się nawzajem.
  if (!alarm && potrzebaPierwszejPomocy(ostatnia)) {
    reply = mozeMleczny(odPacjenta.join(" \n ")) ? t.pierwszaPomocDziecko : t.pierwszaPomoc;
    if (!termin) proponowane = [];
  } else if (naDyzur && !pytaONumer) {
    const bezTerminow = zastepcza ? [] : naZdania(reply).filter((x) => !godzinyWTekscie(x).length && !propozycjaBezGodziny(x, teraz.dzien) && !/kalendarz|calendar|календар/i.test(x));
    reply = [...bezTerminow, /dyżur|\bSOR\b|emergency|чергов|невідкладн/iu.test(bezTerminow.join(" ")) ? "" : t.naDyzur].filter(Boolean).join(" ");
    zastepcza = false;
  }

  // Godziny, o których w wiadomości nie ma słowa, świeciłyby się w kalendarzu bez powodu.
  // „Do niedzieli zdążymy” wymienia dzień, ale niczego nowego nie proponuje.
  const innyDzien = dniWZdaniu(reply, teraz.dzien) && !/zdąż/iu.test(reply);
  if (!godzinyWTekscie(reply).length && !innyDzien && !TA_SAMA_PORA.test(uprosc(reply))) {
    // Podane wcześniej dalej się świecą, dopóki pacjent nie zmienił planów, więc „ta pierwsza” wciąż coś znaczy.
    // „Mecz mam w niedzielę” zmienia warunki, ale jutro dalej pasuje.
    const teSame = JSON.stringify(warunki) === JSON.stringify(dane.warunki);
    proponowane = umawia && !termin && !pytaONumer ? juzPodane.filter((p) => teSame || spelnia(warunki, p, minuty)) : [];
  }

  return { odpowiedz: { reply: r.jezyk === "pl" ? wielkieLitery(reply) : reply, ruch, jezyk: r.jezyk, notatka, pilnosc, warunki, granica, proponowane, termin, prosba, tryb }, zastepcza };
}

/** Nakładane na każdą odpowiedź, z modelu i bez niego. Zmienia tylko to, co się nie zgadza z faktami. */
export const zastosujZasady = (r: Rozumienie, dane: Zapytanie, teraz: Termin, tryb: OdpowiedzApi["tryb"]): OdpowiedzApi => uloz(r, dane, teraz, tryb).odpowiedz;

/** Co wysłać modelowi do poprawki. Pusta lista, gdy odpowiedź jest dobra albo kod naprawił ją sam, bo drugie zapytanie kosztuje. */
export const doPoprawki = (r: Rozumienie, dane: Zapytanie, teraz: Termin): string[] => (uloz(r, dane, teraz, "ai").zastepcza ? bledyOdpowiedzi(r, dane, teraz) : []);
