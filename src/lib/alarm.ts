/**
 * Strażnik alarmowy. Działa niezależnie od modelu, w przeglądarce i na serwerze.
 * W razie wątpliwości woli zaalarmować niepotrzebnie niż przeoczyć zagrożenie.
 */

export const KOMUNIKAT_ALARMU =
  "To może wymagać pilnej pomocy. Zadzwoń pod 112 albo jedź na najbliższy SOR. Nie czekaj na wizytę w klinice.";
export const ODPOWIEDZ_ALARMU =
  "Najpierw zadzwoń pod 112 albo jedź na najbliższy SOR. Wizytę możemy umówić później.";

function normalizuj(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9.,;!?\n]+/g, " ")
    // "opuchlizna, która rośnie" to jedna myśl, więc przecinek nie może jej rozdzielać
    .replace(/\s*,\s*(?=(ktor|co )\w*)/g, " ")
    .replace(/ +/g, " ");
}

// Do końca frazy, czyli do interpunkcji albo spójnika zaczynającego nową myśl.
const RESZTA = String.raw`(?:(?! (?:ale|lecz|tylko|bo|natomiast|jednak|za to|a|i|oraz|mam|mi) )[^.,;!?\n])*`;
const WTRET = String.raw`(?:(?!mam |ma )\w+ ){0,2}`;

/** Zaprzeczone objawy i zwroty, które tylko brzmią groźnie. Usuwamy je przed szukaniem. */
const NIEGROZNE: RegExp[] = [
  // Dopełniacz po przeczeniu: "nie mam problemu z oddychaniem", "bez opuchlizny", "ani duszności"
  String.raw`\b(?:nie (?:mam|ma|mialam|mialem|mialo|bylo|czuje|odczuwam|widze|widac|zauwazylam|zauwazylem|wystepuje)|bez|brak|ani|zadn\w+) ${WTRET}(?:problem(?:u|ow)|trudnosci|klopot(?:u|ow)|dusznosci|opuchlizny|obrzeku|krwawienia|krwotoku|utraty|omdlen\w*)\b${RESZTA}`,
  String.raw`\bnie (?:puchnie|spuchl\w*|opuchl\w*|napuchl\w*|krwawi\w*|dusze sie|dusi mnie|zemdlal\w*|mdleje|omdlal\w*|rosnie|narasta|powieksza)\b${RESZTA}`,
  String.raw`\bnie (?:jest |mam |mialam |mialem )?(?:\w+ )?(?:spuchni\w*|opuchni\w*|napuchni\w*|nieprzytomn\w*)`,
  String.raw`\bnie (?:jest )?(?:mi )?(?:jest )?(?:ciezko|trudno)(?: mi)?(?: sie)? (?:oddych|polyk|przelyk)\w*`,
  String.raw`\bnie (?:strac\w*|utrac\w*|trac\w*) przytomn\w*`,
  String.raw`\b(?:nieswiez|brzydk|przykr|nieprzyjemn|smierdz)\w* (?:\w+ )?(?:oddech|oddec|zapach)\w*`,
  String.raw`\b(?:oddech|oddec)\w* (?:jest )?(?:nieswiez|brzydk|przykr|nieprzyjemn|smierdz)\w*`,
  String.raw`\bmdlej\w* (?:\w+ )?na widok${RESZTA}`,
].map((w) => new RegExp(w, "g"));

const TRUDNO = String.raw`(?:nie (?:moge|moze|mozna|da sie|daje rady|jestem w stanie|mam jak|mam czym|potrafie|umiem)|ledwo|ledwie|trudno|trudniej|ciezko|ciezej|ciezki|coraz gorzej|slabo|zle|problem\w*|trudnosc\w*|klopot\w*|utrudni\w*)`;
const ODDECH = String.raw`(?:oddych\w*|oddech\w*|oddec\w*|tchu)`;
const POLYKANIE = String.raw`(?:polyk\w*|przelyk\w*|polkn\w*|przelkn\w*)`;
const OPUCHLIZNA = String.raw`(?:puchn\w*|spuch\w*|opuch\w*|napuch\w*|obrzek\w*|obrzmi\w*)`;
const MIEJSCE = String.raw`(?:szyj\w*|szyi|gardl\w*|oko|oka|oku|okiem|oczy|oczu|oczach|oczami|powiek\w*)`;
const SZYBKO = String.raw`(?:szybko|blyskawicznie|gwaltownie|coraz (?:bardziej|wieksz\w*|mocniej)|rosnie|rosnac\w*|narasta\w*|powieksza\w*|z (?:godziny|minuty) na (?:godzine|minute))`;
const KREW = String.raw`(?:krwaw\w*|krew|krwi)`;
const BEZ_KONCA = String.raw`(?:nie (?:chce )?(?:przesta\w*|ustaj\w*|ustapi\w*|ustepuj\w*|zatrzym\w*|da sie (?:\w+ )?zatamowac|mog\w* (?:\w+ )?(?:zatamowac|zatrzymac))|bez przerwy|bez konca)`;

// Domyślnie objawy muszą paść w jednej frazie. Dla miejsca opuchlizny wystarczy jedno zdanie.
const FRAZA = String.raw`[^.,;!?\n]{0,40}`;
const ZDANIE = String.raw`[^.;!?\n]{0,60}`;

const obok = (a: string, b: string, odstep: string) =>
  new RegExp(String.raw`\b${a}\b${odstep}\b${b}\b|\b${b}\b${odstep}\b${a}\b`);

const GROZNE: RegExp[] = [
  obok(TRUDNO, ODDECH, FRAZA),
  obok(TRUDNO, POLYKANIE, FRAZA),
  /\b(?:dusznosc\w*|duszno|dusze sie|sie dusze|dusi mnie|mnie dusi|zaczynam sie dusic)\b/,
  /\b(?:brak\w*|zlapac) (?:mi )?(?:tchu|oddechu|oddech|powietrza)\b/,
  obok(OPUCHLIZNA, MIEJSCE, ZDANIE),
  obok(OPUCHLIZNA, SZYBKO, FRAZA),
  obok(KREW, BEZ_KONCA, ZDANIE),
  /\b(?:caly czas (?:leci|leje sie|cieknie) (?:mi )?krew|krew (?:mi )?(?:leci|leje sie|cieknie) (?:mi )?caly czas)\b/,
  /\bkrwotok\w*\b/,
  /\b(?:strac|utrac|utrat|trac)\w* (?:\w+ ){0,2}przytomn\w*/,
  /\b(?:nieprzytomn\w*|zemdlal\w*|mdleje|omdlal\w*|omdleni\w*)\b/,
];

export function czyAlarm(tekst: string): boolean {
  const czysty = NIEGROZNE.reduce((t, wzor) => t.replace(wzor, " , "), normalizuj(tekst));
  return GROZNE.some((wzor) => wzor.test(czysty));
}
