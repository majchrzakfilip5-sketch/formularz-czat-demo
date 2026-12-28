import { uprosc } from "./kalendarz.ts";
import type { Notatka } from "./schemat.ts";

/**
 * Pola notatki dla dentysty po słowach kluczowych, dla wersji bez AI. Rozpoznaje tylko najczęstsze zwroty,
 * a czego nie rozpozna, zostawia puste.
 */
type Karta = Pick<Notatka, "zab" | "coSieStalo" | "coByloRobione">;
type Znalezione = { karta: Partial<Karta>; /** Słowa pacjenta o wcześniejszym leczeniu. */ leczenie: string | null };

const NAZWY = ["jedynka", "dwójka", "trójka", "czwórka", "piątka", "szóstka", "siódemka", "ósemka"];
const NUMER = /\b(jedyn[ck]|dwoj[ck]|troj[ck]|czwor[ck]|piatk(?!u)|szost[ck]|siodem|osemk|osemc)\w*/;
const RDZENIE = ["jedyn", "dwoj", "troj", "czwor", "piatk", "szost", "siodem", "osem"];
const GORA = /\b(?:gorn\w+|(?:na |u )?gor(?:ze|a|y)\b)/, DOL = /\b(?:doln\w+|(?:na |u )?(?:dol|dole|dolu)\b)/;
const PRAWO = /\b(?:po |z )?praw(?:a|ej|y|ym|ą)\b/, LEWO = /\b(?:po |z )?lew(?:a|ej|y|ym|ą)\b/;

/** Ten sam tekst małymi literami i bez polskich znaków, ale z zachowaną długością, żeby dało się wyciąć oryginał. */
const prosto = (t: string) => Array.from({ length: t.length }, (_, i) => (uprosc(t[i]) || " ")[0]).join("");

function rozbierz(t: string) {
  const s = prosto(t);
  const n = s.match(NUMER);
  return {
    trafienia: [n, s.match(GORA) ?? s.match(DOL), s.match(PRAWO) ?? s.match(LEWO)].filter((m) => m !== null),
    numer: n ? RDZENIE.findIndex((r) => n[1].startsWith(r)) : -1,
    szczeka: GORA.test(s) ? "gór" : DOL.test(s) ? "dol" : null,
    strona: PRAWO.test(s) ? "prawa" : LEWO.test(s) ? "lewa" : null,
  };
}

function zab(tekst: string, znany: string | null): string | null {
  const nowy = rozbierz(tekst);
  if (!nowy.trafienia.length) return null;
  const byl = rozbierz(znany ?? "");
  const numer = nowy.numer >= 0 ? nowy.numer : byl.numer, szczeka = nowy.szczeka ?? byl.szczeka, strona = nowy.strona ?? byl.strona;
  return numer >= 0
    ? [szczeka && `${szczeka}na`, strona, NAZWY[numer]].filter(Boolean).join(" ")
    : [szczeka && (szczeka === "gór" ? "góra" : "dół"), strona && `${strona} strona`].filter(Boolean).join(", ");
}

const CO_SIE_STALO: [RegExp, string][] = [
  [/\bwybi\w+/, "wybity ząb"],
  [/(?:odkle|wypad|spad)\w+(?: \w+){0,3} koron\w*|koron\w*(?: \w+){0,2} (?:odkle|wypad|spad)\w+/, "odklejona korona"],
  [/(?:odkle|wypad)\w+(?: \w+){0,3} plomb\w*|plomb\w*(?: \w+){0,2} (?:odkle|wypad)\w+/, "wypadła plomba"],
  [/\bukrusz\w+(?: mi)?(?: sie)?/, "ukruszony ząb"],
  [/\b(?:z|od)lam\w+(?: mi)?(?: sie)?|\bodprysn\w+/, "złamany ząb"],
  [/\bpek(?:l|n)\w+(?: mi)?/, "pęknięty ząb"],
  [/\buderz\w+(?: sie)?/, "uderzony ząb"],
  [/\brusza(?: mi)?(?: sie)?|\bsie rusza/, "rusza się"],
  [/\b(?:s|o)puch\w+|\bpuchn\w+/, "opuchlizna"],
  [/\bkrwaw\w+/, "krwawienie"],
  [/\bciagn\w+|\bcmi\b|\bkluj\w+/, "wrażliwy ząb"],
  [/(?<!nie )(?<!nic )(?<!nic mnie )(?<!nie mnie )\bbol(?:i|a|ą)\w*/, "boli"],
  [/\bnic (?:mnie |mi )?nie boli|\bnie boli/, "nie boli"],
];
const PRZY: [RegExp, string][] = [
  [/\bzimn\w+|\blod(?:y|ow|ach)\b/, "na zimno"], [/\bciepl\w+|\bgorac\w+|\bkaw\w+|\bherbat\w+/, "na ciepło"], [/\bslodk\w+|\bslodycz\w+/, "na słodkie"],
  [/\b(?:na)?gryz\w+/, "przy gryzieniu"],
];
const ROBIONE: [RegExp, string][] = [
  [/\b(?:byl|mial|robion|leczon|po )\w*(?: \w+){0,2} ?kanalow\w+|kanalow\w+ (?:byl|robion)\w+/, "leczenie kanałowe"],
  [/\bstar\w+ plomb\w*|\b(?:byl|mial)\w*(?: \w+){0,2} plomb\w*/, "plomba"],
  [/\b(?:byl|mial)\w*(?: \w+){0,2} koron\w*/, "korona"],
  [/\bnie byl\w* leczon\w*|\bnigdy (?:nie )?(?:byl\w* )?leczon\w*|\bnic nie (?:bylo )?robion\w*/, "nic"],
];

/** Kolejne rozpoznane rzeczy dopisują się do znanych, ale pole zostaje krótkie. */
const dopisz = (znane: string | null, nowe: string[]) =>
  [...new Set([...(znane?.split(", ") ?? []), ...nowe])].filter((x, _, l) => !(x === "boli" && l.includes("nie boli") && nowe.includes("nie boli"))).slice(0, 4).join(", ");

export function kartaBezAi(tekst: string, znana: Karta): Znalezione {
  const s = prosto(tekst);
  const z = zab(tekst, znana.zab);
  const stalo = CO_SIE_STALO.filter(([w]) => w.test(s)), przy = PRZY.filter(([w]) => w.test(s));
  const robione = ROBIONE.find(([w]) => w.test(s));
  const nowe = [...stalo.map(([, n]) => n), ...(stalo.some(([, n]) => n === "boli" || n === "wrażliwy ząb") || znana.coSieStalo ? przy.map(([, n]) => n) : [])];
  return {
    karta: {
      ...(z ? { zab: z } : {}),
      ...(nowe.length ? { coSieStalo: dopisz(znana.coSieStalo, nowe) } : {}),
      ...(robione ? { coByloRobione: robione[1] } : {}),
    },
    leczenie: (robione && s.match(robione[0])?.[0]) || null,
  };
}
