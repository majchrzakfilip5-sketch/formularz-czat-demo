import { uprosc } from "./kalendarz.ts";
import type { Notatka, WpisRozmowy } from "./schemat.ts";
import { naZdania, type Teksty } from "./teksty.ts";
import type { Rodzaj } from "./uslugi.ts";

/** Pytania o samą godzinę i grzecznościowe. Na takie odpowiada już kliknięcie w kalendarzu. */
const O_TERMIN =
  /\d{1,2}[:.]\d{2}|moze byc|\bjutro\b|pojutrze|\bto ktora\b|dotrze|dojecha|\bzapytac dentyst|(?<!\bod )\bkiedy\b(?!.*\bbol)|\b(?:poniedzial|wtor|srod[aey]|czwart(?:ek|ku)|piat(?:ek|ku)|sobot)|pasuj|pasow|odpowiad|wygodn|\bwol[ai]|termin|godzin|\bpor[aey]\b|dzien\b|umow|umaw|przeloz|odwola|dopisa|pomoc\b|da(?: pan\w*)? rade|\brano\b.*\bczy\b|po poludniu|\b(?:works?|suits?|time|hour|book|prefer|convenient|anything else)\b|підход|зручн|годин|\bчас\b|запис/u;

/** „Proszę powiedzieć, czy rusza się ząb” i „Chodzi o to, który ząb boli” to też pytania, tylko bez znaku zapytania. */
const PROSI = /^(?:(?:prosze|trzeba|wystarczy) (?:jeszcze |tylko )*(?:powiedziec|napisac|podac|wpisac|doprecyzowac)|(?:chodzi|pytam|pytamy) o)\b.*\b(?:czy|ktor\w*|gdzie|co)\b/;

/** Pytanie o zdrowie albo ząb, które jeszcze czeka na odpowiedź pacjenta. */
export const pytanieOSprawe = (reply: string): string | null =>
  naZdania(reply).findLast((z) => (z.endsWith("?") || PROSI.test(uprosc(z))) && !O_TERMIN.test(uprosc(z))) ?? null;

/** „Co?”, „z jakich?”, „w sensie?”: pacjent nie odpowiedział, tylko nie zrozumiał pytania. */
export const nieRozumie = (tekst: string) =>
  /^\W*(?:(?:ale |no |ze |a )?(?:co|czego|jak to|ze co|hm+|he+|w sensie|czyli|(?:z |o )?(?:jaki|ktor)\w*|o co (?:ci |panu |pani )?chodzi)(?: \w+){0,2}\W*)?$|\bnie (?:rozumiem|kumam|czaje)\b|\bo co chodzi\b|^\W*(?:what|huh|which one)\W*$/.test(uprosc(tekst).trim());

/** Przy tych wizytach dentysta musi wiedzieć, o który ząb chodzi. */
const O_ZAB: Rodzaj[] = ["bol", "wypelnienie", "kanalowe", "bonding", "licowka", "implant"];

const NAZWA = /jedynka|dwójka|trójka|czwórka|piątka|szóstka|siódemka|ósemka/i;
/** Jedynka i szóstka to inne leczenie, więc „górny prawy” to za mało. Bez nazwy wystarczy przód albo tył. */
const KTORY = /jedynk|dwojk|trojk|czwork|piatk|szostk|siodemk|osemk|przod|przedn|\btyl|\bkiel|\bkly|trzonow|siekacz|madrosc|\b(?:front|back|molar|canine|incisor|wisdom)|перед|зад/;
const SZCZEKA = /\bgor|\bdol|\b(?:upper|lower|top|bottom)\b|верхн|нижн/;
const STRONA = /\bpraw|\blew|\b(?:left|right)\b|прав|лів|лив/;
/** Kilka zębów naraz albo numer z karty, np. 24, w którym jest już i szczęka, i strona. */
const BEZ_MIEJSCA = /\bzeby\b|\bzebow\b|wszystk|kilka|\bcal[aey]\b|\bob(?:a|ie|u)\b|\bteeth\b|\b[1-4][1-8]\b/;

/** „Czwórka” to za mało, bo są cztery. Pytamy tylko o to, czego brakuje. */
function oMiejsce(zab: string, t: Teksty): string | null {
  const opis = uprosc(zab);
  if (BEZ_MIEJSCA.test(opis)) return null;
  const [szczeka, strona] = [SZCZEKA.test(opis), STRONA.test(opis)];
  if (szczeka && strona) return KTORY.test(opis) ? null : t.pytania.ktory;
  if (szczeka) return t.pytania.strona;
  return strona ? t.pytania.szczeka : t.pytania.miejsce(zab.match(NAZWA)?.[0].toLowerCase() ?? null);
}

/** W zwykłym zdaniu „tylko”, „gorzej”, „dolega” i „prawie” nie mówią nic o miejscu, więc słowa muszą być całe. */
const W_ZDANIU = {
  ktory: /jedynk|dwojk|trojk|czwork|piatk[aeio]|szostk|siodemk|osemk|\bz? ?przod(?:u|zie)?\b|\bprzedni|\btyl(?:u|n\w*)?\b|\bkiel\b|\bkla\b/,
  szczeka: /\bgor(?:a|y|ze|e|n\w*)\b|\bdol(?:e|u|n\w*)?\b/,
  strona: /\bpraw(?:a|y|o|ej|ym|ego|a strona)\b|\blew(?:a|y|o|ej|ym|ego)\b/,
};
/** „Dolna górna prawa”: słowa padły oba, a ząb jest jeden. „Górna i dolna” albo „nie górna, tylko dolna” to co innego. */
const WYJASNIA = /\b(?:i|oraz|jednak|tylko|nie|znaczy|czy|raczej|ob(?:a|ie|u))\b/;
export function sprzecznosc(tekst: string): "góra czy dół" | "prawa czy lewa" | null {
  const t = uprosc(tekst);
  if (WYJASNIA.test(t)) return null;
  // „Dolny górny, chyba ten na dole”: po sprzeczności padło jedno miejsce, więc pacjent sam ją wyjaśnił.
  if ([/\b(?:gorn|gora\b|gorze\b|doln|dole\b|dol\b)/g, /\b(?:praw|lew)(?:a|y|o|ej|ym)\b/g].some((r) => (t.match(r) ?? []).length === 3)) return null;
  if (/\bgorn\w*|\bgora\b|\bgorze\b/.test(t) && /\bdoln\w*|\bdol(?:e|u)?\b/.test(t)) return "góra czy dół";
  return /\bpraw(?:a|y|o|ej|ym)\b/.test(t) && /\blew(?:a|y|o|ej|ym)\b/.test(t) ? "prawa czy lewa" : null;
}
type OZebie = { ktory: boolean; szczeka: boolean; strona: boolean };

/** Co już wiadomo o zębie: z notatki i z ostatniej wiadomości, której model jeszcze do notatki nie wpisał. */
export function wiadomoOZebie(zab: string | null, ostatnia: string): OZebie {
  const [z, o] = [uprosc(zab ?? ""), uprosc(ostatnia)];
  const jest = (wNotatce: RegExp, wZdaniu: RegExp) => wNotatce.test(z) || wZdaniu.test(o);
  const spor = sprzecznosc(ostatnia);
  return { ktory: jest(KTORY, W_ZDANIU.ktory), szczeka: spor !== "góra czy dół" && jest(SZCZEKA, W_ZDANIU.szczeka), strona: spor !== "prawa czy lewa" && jest(STRONA, W_ZDANIU.strona) };
}

/** Po tylu pytaniach o ząb rozmowa robi się przesłuchaniem. */
export const DOSC_PYTAN = 3;
export const ilePytanOZab = (wiadomosci: { role: string; content: string }[]) =>
  wiadomosci.filter((m) => m.role === "assistant" && /\bz[ae]b|przod|\btyl|\bgor|\bdol|stroni|najbardziej/.test(uprosc(pytanieOSprawe(m.content) ?? ""))).length;

export const ilePytanOPowod = (wiadomosci: { role: string; content: string }[]) =>
  wiadomosci.filter((m) => m.role === "assistant" && m.content.includes("?") && /z czym|\bbol|przeglad/.test(uprosc(m.content))).length;

const LICZBY: [number, string][] = [[4, "czworo|czworg\\w*|czwork\\w*|czterech|cztery|4"], [3, "troje|trojg\\w*|trojk\\w*|trzech|trzy|3"], [2, "dwoje|dwojg\\w*|dwojk\\w*|dwoch|dwie|obu|oboje|obojga|2"]];
const BLISCY = "(?:siebie|mnie|ja|syn\\w*|cork\\w*|maz|meza|zon[ae]|mam[ae]|tat[ae]|brat\\w*|siostr\\w*|dziecko)";
/** „Mam dwoje dzieci, więc mogę tylko rano”: przychodzi jedna osoba. */
const TYLKO_WZMIANKA = /\b(?:boli mnie|mnie boli|umowic sie|zapisac sie|dla siebie|nie mam z kim)\b/;
const O_DZIECIACH = /\bdziec\w* (?:do|na)\b|zapisac (?:je|ich|dzieci|\w+ dzieci)|dla (?:nich|dzieci|\w+ dzieci)/;

/** „Dwóch synów”, „trójka dzieci”, „siebie i męża”. Sama „trójka” to ząb, więc liczebnik musi stać obok osób. */
export function ileOsob(tekst: string): number {
  const t = uprosc(tekst);
  if (/\bmam (?:\w+ )?\w+ (?:\w+ )?dziec/.test(t) && TYLKO_WZMIANKA.test(t) && !O_DZIECIACH.test(t)) return 1;
  const ile = LICZBY.find(([, slowa]) => new RegExp(`\\b(?:${slowa}) (?:\\w+ )?(?:dziec|syn|cork|chlop|osob)|\\bnas (?:${slowa})\\b`).test(t))?.[0];
  return ile ?? (new RegExp(`\\b${BLISCY} i ${BLISCY}\\b`).test(t) && /zapis|umow|przeglad|wizyt/.test(t) ? 2 : 1);
}

/** Kilkoro dzieci na przeglądzie to krótkie wizyty dziecięce od pierwszej wiadomości. Inaczej godziny zmieniałyby się po podaniu wieku. */
export const rodzajDlaDzieci = (rodzaj: Rodzaj | null, tekst: string): Rodzaj | null =>
  (rodzaj === null || rodzaj === "przeglad") && ileOsob(tekst) > 1 && /\b(?:dziec|syn|cork|chlop)/.test(uprosc(tekst)) ? "dziecko" : rodzaj;

export const odmawiaPowodu = (odPacjenta: string[]) => odPacjenta.some((t) => /\bnie (?:powiem|chce (?:o tym )?(?:mowic|pisac))\b/.test(uprosc(t)));

/** Podpowiedź dla modelu, żeby nie pytał drugi raz o to samo. Null, gdy o zębie nic jeszcze nie wiadomo. */
export function stanZeba(rodzaj: Rodzaj | null, zab: string | null, ostatnia: string, pytano: number): string | null {
  const w = wiadomoOZebie(zab, ostatnia);
  if ((rodzaj && !O_ZAB.includes(rodzaj)) || (!Object.values(w).some(Boolean) && pytano < DOSC_PYTAN)) return null;
  const wszystko = w.ktory && w.szczeka && w.strona;
  if (pytano >= DOSC_PYTAN && !wszystko) return "Ząb: było już dość pytań o niego, więc nie zadawaj następnego. Reszta okaże się na wizycie.";
  const spor = sprzecznosc(ostatnia);
  if (spor) return `Ząb: pacjent podał naraz dwa sprzeczne miejsca. Nie zgaduj, zapytaj krótko: ${spor}?`;
  if (wszystko) return "Ząb: wiadomo już wszystko. Nie pytaj o niego więcej, przejdź do godzin albo do danych.";
  const brakuje = [!w.ktory && "bardziej z przodu czy z tyłu", !w.szczeka && "góra czy dół", !w.strona && "po której stronie"].filter(Boolean);
  const jest = [w.ktory && "który", w.szczeka && "góra czy dół", w.strona && "strona"].filter(Boolean);
  return `Ząb: wiadomo już ${jest.join(" i ")}, o to nie pytaj. Nie wiadomo: ${brakuje.join(" i ")}.`;
}

/** Pytanie o to, co pacjent już powiedział. Przy kilku osobach drugi ząb to nowa sprawa. */
export function pytaDrugiRaz(zdanie: string, zab: string | null, ostatnia: string): boolean {
  if (!zdanie.endsWith("?") || nieRozumie(ostatnia)) return false;
  const [z, w] = [uprosc(zdanie), wiadomoOZebie(zab, ostatnia)];
  return (w.ktory && /przod\w* (?:czy|albo|lub) (?:bardziej )?(?:z )?tyl/.test(z)) || (w.szczeka && /\bgor\w*,? (?:czy|albo|lub) (?:na )?(?:dol|w dol)/.test(z)) || (w.strona && /po ktorej stronie|\bpraw\w* (?:czy|albo|lub) (?:po )?lew|\blew\w* (?:czy|albo|lub) (?:po )?praw/.test(z));
}

function brakujace({ rodzaj, zab, opis, coSieStalo }: Notatka, t: Teksty): string | null {
  if (!rodzaj && !opis && !coSieStalo) return t.pytania.sprawa;
  if (!rodzaj || !O_ZAB.includes(rodzaj)) return null;
  if (zab) return oMiejsce(zab, t);
  return rodzaj === "bol" ? t.pytania.bolacyZab : t.pytania.zab;
}

const NIE_WIE = /\bnwm\b|\bniewiem\b|\bskad (?:ja )?mam wiedziec|\b(?:ch\wj|cholera|kto|bog) (?:go |to )?wie\b|\bnie (?:wiem|pamietam|mam pojecia|jestem pew|umiem|potrafie)|(?:trudno|ciezko) powiedziec|not sure|don.?t (?:know|remember)|no idea|не знаю|не пам/;
export const powiedzialNieWiem = (tekst: string) => NIE_WIE.test(uprosc(tekst));
const NIE_ZNA = "(?:nie (?:wie\\w*|pamieta\\w*|mam pojecia|umie\\w*|potrafi\\w*|jestem pew\\w*)|niewiem|nwm|(?:trudno|ciezko) powiedziec)";
const KTORY_ZAB = "\\bktor(?:y|e|ego)\\b(?! (?:dzien|termin|zestaw))";
const NIE_WIE_KTORY = new RegExp(`\\b${NIE_ZNA}\\b[^.!?\\n]{0,25}${KTORY_ZAB}|${KTORY_ZAB}[^.!?\\n]{0,25}\\b${NIE_ZNA}\\b`);
/** „16:30 może być, tylko nie wiem który ząb”: pacjent mówi to sam, zanim ktokolwiek zapyta. */
export const nieWieKtory = (tekst: string) => NIE_WIE_KTORY.test(uprosc(tekst));
/** „Który to ząb?”. Pytanie, czy bardziej z przodu, czy z tyłu, jest łatwiejsze i nadal może paść. */
export const pytaKtory = (zdanie: string) => zdanie.endsWith("?") && /\bktor[ye]\b.*\b(?:zab|zeby|bol\w*)\b/.test(uprosc(zdanie)) && !/przod|\btyl/.test(uprosc(zdanie));

/** Kto na pytanie o ząb odpowiedział „nie wiem”, tego już o niego nie pytamy. */
const nieWie = (wiadomosci: WpisRozmowy[]) =>
  wiadomosci.some((w, i) => (w.role === "user" || w.role === "prywatne") && (nieWieKtory(w.content) || (NIE_WIE.test(uprosc(w.content)) && wiadomosci[i - 1]?.role === "assistant" && pytanieOSprawe(wiadomosci[i - 1].content) !== null)));

/** „Dawaj termin”, „nie pytaj”, „wolę nie mówić”. */
const NIE_CHCE =
  /\bnie (?:chce|bede|mam czasu|mam ochoty)\b.{0,25}(?:podaw|mow|pis|odpowiad|na pytan)|\bwol\w+ nie (?:mowic|pisac|podawac)|\bnie pytaj|(?:\btyle|z tymi|dosc|przestan\w*) .{0,12}pyta|wypytuj|\bdawaj(?:cie)? (?:mi )?(?:ten |jakis )?(?:termin|godzin)|\bpo prostu\b.{0,25}(?:termin|zapis|umow)|\bprosze juz\b|nieistotn|niewazne|\bco to (?:zmienia|za roznica)|(?:powiem|porozmawi\w+|opowiem).{0,25}(?:dentyst|na miejscu)|dentysta (?:sam )?(?:zobaczy|sprawdzi)|sp\werdal|just book|stop asking/;

/** Czego dentysta jeszcze nie wie, a powinien, zanim wizyta się zapisze. */
export const czegoBrakuje = (wiadomosci: WpisRozmowy[], notatka: Notatka, t: Teksty): string | null => (nieWie(wiadomosci) ? null : brakujace(notatka, t));

/**
 * Pacjent kliknął godzinę w kalendarzu, więc odpowiada kod, a nie AI. Najpierw liczy się pytanie, które asystent już zadał,
 * a kliknięcie je ominęło. Kto nie chciał odpowiadać, nie dostaje żadnego.
 */
export function coDopytac(wiadomosci: WpisRozmowy[], notatka: Notatka, t: Teksty): string | null {
  if (wiadomosci.some((w) => (w.role === "user" || w.role === "prywatne") && NIE_CHCE.test(uprosc(w.content)))) return null;
  const ostatnia = wiadomosci.at(-1);
  return (ostatnia?.role === "assistant" ? pytanieOSprawe(ostatnia.content) : null) ?? czegoBrakuje(wiadomosci, notatka, t);
}
