import { uprosc } from "./kalendarz.ts";
import type { Notatka, WpisRozmowy } from "./schemat.ts";
import { naZdania, type Teksty } from "./teksty.ts";
import type { Rodzaj } from "./uslugi.ts";

/** Pytania o samą godzinę i grzecznościowe. Na takie odpowiada już kliknięcie w kalendarzu. */
const O_TERMIN =
  /\d{1,2}[:.]\d{2}|moze byc|\bjutro\b|pojutrze|\bto ktora\b|dotrze|dojecha|\bzapytac dentyst|(?<!\bod )\bkiedy\b(?!.*\bbol)|\b(?:poniedzial|wtor|srod[aey]|czwart(?:ek|ku)|piat(?:ek|ku)|sobot)|pasuj|pasow|odpowiad|wygodn|\bwol[ai]|termin|godzin|\bpor[aey]\b|dzien\b|umow|umaw|przeloz|odwola|dopisa|pomoc\b|da(?: pan\w*)? rade|\brano\b.*\bczy\b|po poludniu|\b(?:works?|suits?|time|hour|book|prefer|convenient|anything else)\b|підход|зручн|годин|\bчас\b|запис/u;

/** „Proszę powiedzieć, czy rusza się ząb” to też pytanie, tylko bez znaku zapytania. */
const PROSI = /^(?:prosze|trzeba|wystarczy) (?:jeszcze |tylko )*(?:powiedziec|napisac|podac|wpisac|doprecyzowac)\b.*\b(?:czy|ktor\w*|gdzie|co)\b/;

/** Pytanie o zdrowie albo ząb, które jeszcze czeka na odpowiedź pacjenta. */
export const pytanieOSprawe = (reply: string): string | null =>
  naZdania(reply).findLast((z) => (z.endsWith("?") || PROSI.test(uprosc(z))) && !O_TERMIN.test(uprosc(z))) ?? null;

/** Czy to pytanie o to, który ząb albo gdzie leży. */
export const oKtoryZab = (pytanie: string) =>
  /\bktor\w* (?:to )?z[ae]b|\bwiadomo ktor|\bz (?:przodu|tylu)\b|\bgor|\bdol|\bstron|\bpraw|\blew|which tooth|\b(?:upper|lower|left|right|side)\b|який зуб|якого зуба|верхн|нижн|вгорі|ліворуч|боку/.test(uprosc(pytanie));

/** Przy tych wizytach dentysta musi wiedzieć, o który ząb chodzi. */
const O_ZAB: Rodzaj[] = ["bol", "wypelnienie", "kanalowe", "bonding", "licowka", "implant"];

const NAZWA = /jedynka|dwójka|trójka|czwórka|piątka|szóstka|siódemka|ósemka/i;
const SZCZEKA = /\bgor|\bdol|\b(?:upper|lower|top|bottom)\b|верхн|нижн/;
const STRONA = /\bpraw|\blew|\b(?:left|right)\b|прав|лів|лив/;
/** Kilka zębów naraz albo numer z karty, np. 24, w którym jest już i szczęka, i strona. */
const BEZ_MIEJSCA = /\bzeby\b|\bzebow\b|wszystk|kilka|\bcal[aey]\b|\bob(?:a|ie|u)\b|\bteeth\b|\b[1-4][1-8]\b/;

/** „Czwórka” to za mało, bo są cztery. Pytamy tylko o to, czego brakuje. */
function oMiejsce(zab: string, t: Teksty): string | null {
  const opis = uprosc(zab);
  if (BEZ_MIEJSCA.test(opis)) return null;
  const [szczeka, strona] = [SZCZEKA.test(opis), STRONA.test(opis)];
  if (szczeka) return strona ? null : t.pytania.strona;
  return strona ? t.pytania.szczeka : t.pytania.miejsce(zab.match(NAZWA)?.[0].toLowerCase() ?? null);
}

function brakujace({ rodzaj, zab, opis, coSieStalo }: Notatka, t: Teksty): string | null {
  if (!rodzaj && !opis && !coSieStalo) return t.pytania.sprawa;
  if (!rodzaj || !O_ZAB.includes(rodzaj)) return null;
  if (zab) return oMiejsce(zab, t);
  return rodzaj === "bol" ? t.pytania.bolacyZab : t.pytania.zab;
}

const NIE_WIE = /\bnwm\b|\bniewiem\b|\bskad (?:ja )?mam wiedziec|\b(?:chuj|cholera|kto|bog) (?:go |to )?wie\b|\bnie (?:wiem|pamietam|mam pojecia|jestem pew|umiem|potrafie)|(?:trudno|ciezko) powiedziec|not sure|don.?t (?:know|remember)|no idea|не знаю|не пам/;
/** Kto na pytanie o ząb odpowiedział „nie wiem”, tego już o niego nie pytamy. */
const nieWie = (wiadomosci: WpisRozmowy[]) =>
  wiadomosci.some((w, i) => (w.role === "user" || w.role === "prywatne") && NIE_WIE.test(uprosc(w.content)) && wiadomosci[i - 1]?.role === "assistant" && pytanieOSprawe(wiadomosci[i - 1].content) !== null);

/** „Dawaj termin”, „nie pytaj”, „wolę nie mówić”. */
const NIE_CHCE =
  /\bnie (?:chce|bede|mam czasu|mam ochoty)\b.{0,25}(?:podaw|mow|pis|odpowiad|na pytan)|\bwol\w+ nie (?:mowic|pisac|podawac)|\bnie pytaj|(?:\btyle|z tymi|dosc|przestan\w*) .{0,12}pyta|wypytuj|\bdawaj(?:cie)? (?:mi )?(?:ten |jakis )?(?:termin|godzin)|\bpo prostu\b.{0,25}(?:termin|zapis|umow)|\bprosze juz\b|nieistotn|niewazne|\bco to (?:zmienia|za roznica)|(?:powiem|porozmawi\w+|opowiem).{0,25}(?:dentyst|na miejscu)|dentysta (?:sam )?(?:zobaczy|sprawdzi)|spierdal|just book|stop asking/;

const KLIKNIECIE = /^(?:Pasuje mi|I would like|Мені підходить) /;

/** Pacjent nie chce odpowiadać albo pytania nic nie dają. Wtedy lepsza wizyta bez szczegółów niż przesłuchanie. */
export function dosycPytan(wiadomosci: Pick<WpisRozmowy, "role" | "content">[], postep: boolean): boolean {
  if (wiadomosci.some((w) => (w.role === "user" || w.role === "prywatne") && NIE_CHCE.test(uprosc(w.content)))) return true;
  // Liczą się tylko pytania, na które pacjent coś odpisał. Kliknięcie godziny to nie odpowiedź ani unik.
  const zadane = wiadomosci.flatMap((w, i) => {
    const odpowiedz = wiadomosci[i + 1];
    return w.role === "assistant" && odpowiedz && !KLIKNIECIE.test(odpowiedz.content) ? (pytanieOSprawe(w.content) ?? []) : [];
  });
  // To samo pytanie drugi raz z rzędu bez skutku: trzeci raz nikt już nie odpowie.
  const sens = (z?: string) => uprosc(z ?? "").replace(/^.*(?=\b(?:czy|ktor\w*|gdzie|od kiedy)\b)/u, "").replace(/^czy /, "").replace(/\b(?:teraz|jeszcze|i|a)\b|[^\p{L} ]/gu, "").replace(/\s+/g, " ").trim();
  const wKolko = zadane.length >= 2 && sens(zadane.at(-1)).includes(" ") && zadane.slice(0, -1).some((z) => sens(z) === sens(zadane.at(-1)));
  return zadane.length >= 6 || (!postep && (zadane.length >= 4 || wKolko || zadane.filter(oKtoryZab).length >= 2));
}

/** Czego dentysta jeszcze nie wie, a powinien, zanim wizyta się zapisze. */
export const czegoBrakuje = (wiadomosci: WpisRozmowy[], notatka: Notatka, t: Teksty): string | null => (nieWie(wiadomosci) ? null : brakujace(notatka, t));

/** Pacjent kliknął godzinę. Najpierw liczy się pytanie, które asystent już zadał, a kliknięcie je ominęło. */
export function coDopytac(wiadomosci: WpisRozmowy[], notatka: Notatka, t: Teksty): string | null {
  if (dosycPytan(wiadomosci, false)) return null;
  const ostatnia = wiadomosci.at(-1);
  return (ostatnia?.role === "assistant" ? pytanieOSprawe(ostatnia.content) : null) ?? czegoBrakuje(wiadomosci, notatka, t);
}
