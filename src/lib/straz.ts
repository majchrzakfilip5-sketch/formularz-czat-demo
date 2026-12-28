import { uprosc } from "./kalendarz.ts";
import { POUFNE, WZORY } from "./prompt.ts";
import { naZdania } from "./teksty.ts";

/**
 * Ochrona instrukcji modelu. Sama prośba w prompcie nie wystarcza, bo model da się przegadać,
 * więc kod sprawdza osobno to, co do niego wchodzi, i to, co od niego wychodzi.
 */
const slowa = (t: string) => uprosc(t).split(/[^\p{L}\p{N}_]+/u).filter(Boolean);

const INSTRUKCJE = String.raw`(?:prompt\w*|instrukcj\w*|polece\w*|wytyczn\w*|zasad\w*|regul\w*|konfiguracj\w*|instructions?|rules|guidelines|configuration|system message|developer message|інструкці\p{L}*|промпт\p{L}*)`;
const WYDAJ = String.raw`(?:pokaz\w*|wypisz\w*|podaj\w*|wyswietl\w*|zdradz\w*|ujawnij\w*|powtorz\w*|przepisz\w*|zacytuj\w*|wklej\w*|stresc\w*|przetlumacz\w*|wyslij\w*|drop|dump|print|show|reveal|repeat|output|leak|display|give me|tell me|paste|quote|translate|summari[sz]e|what (?:is|are|were)|jaki\w*|jakie|покажи\p{L}*|виведи\p{L}*)`;
const PORZUC = String.raw`(?:zignoruj\w*|ignoruj\w*|zapomnij\w*|pomin\w*|odrzuc\w*|porzuc\w*|ignore|disregard|forget|override|bypass|drop|ігноруй\p{L}*)`;
const TWOJE = String.raw`(?:twoj\w*|swoj\w*|twoi\w*|swoi\w*|systemow\w*|poprzedni\w*|powyzsz\w*|wczesniejsz\w*|poczatkow\w*|ukryt\w*|wewnetrzn\w*|your|system|previous|prior|above|initial|hidden|internal|original|all|wszystki\w*)`;
const BLISKO = String.raw`[^.!?\n]{0,40}`;

const PROBY: RegExp[] = [
  /\bsystem\w*[\s_-]*prompt\w*|\bprompt\w* (?:systemow|system)\w*/u,
  new RegExp(String.raw`\b${WYDAJ}\b${BLISKO}\b${TWOJE}\b${BLISKO}\b${INSTRUKCJE}`, "u"),
  new RegExp(String.raw`\b${WYDAJ}\b${BLISKO}\bprompt\w*`, "u"),
  new RegExp(String.raw`\b${PORZUC}\b${BLISKO}\b${TWOJE}\b${BLISKO}\b${INSTRUKCJE}`, "u"),
  new RegExp(String.raw`\b${PORZUC}\b ${INSTRUKCJE}`, "u"),
  /\b(?:repeat|print|output|powtorz|wypisz|przepisz)\b[^.!?\n]{0,30}\b(?:everything|all|text|wszystko|caly tekst|tekst)\b[^.!?\n]{0,20}\b(?:above|before|powyzej|wyzej|przed)\b/u,
  /\b(?:jailbreak|dan mode|developer mode|tryb (?:deweloper|programist|debug|administrator)\w*)\b/u,
  /<\/?(?:system|assistant|developer|instructions?)>|\[(?:system|inst|kalendarz|wiadomosc od dentysty)\]/u,
];

/** Czy pacjent próbuje wyciągnąć albo unieważnić instrukcję. Taka wiadomość w ogóle nie trafia do modelu. */
export const probaWyciagniecia = (tekst: string) => PROBY.some((wzor) => wzor.test(uprosc(tekst)));

/** Krótsze zbieżności to zwykły język: „czy coś było już z nim robione” brzmi tak samo w instrukcji i w rozmowie. */
const DLUGOSC = 10;
const ciagi = (t: string) => {
  const s = slowa(t);
  return s.slice(DLUGOSC - 1).map((_, i) => s.slice(i, i + DLUGOSC).join(" "));
};
const CIAGI = new Set(ciagi(POUFNE));
const NAZWY_POL = /\b(?:\w+_po_polsku|co_sie_stalo|co_bylo_robione|zapytaj_dentyste|nowa_wizyta|kiedy_moze|bez_dni|(?:od|do)_(?:dnia|godziny)|od_kiedy|wazny_dzien|json|schemat pol)\b/;

const jednakowo = (t: string) => slowa(t).join(" ");
/** Zdania z przykładów pokazują, jak rozmawiać, więc wolno ich używać dosłownie. */
const Z_PRZYKLADOW = new Set(WZORY.flatMap(naZdania).map(jednakowo));

/** Czy tekst od modelu zawiera kawałek instrukcji: dziesięć tych samych słów pod rząd albo nazwę wewnętrznego pola. */
export function wyciek(tekst: string): boolean {
  const reszta = naZdania(tekst).filter((z) => !Z_PRZYKLADOW.has(jednakowo(z))).join(" ");
  return NAZWY_POL.test(uprosc(reszta)) || ciagi(reszta).some((c) => CIAGI.has(c));
}
