import { zdanie } from "./teksty.ts";
import { NAZWY_PILNOSCI, type Granica, type Notatka, type Pilnosc, type WaznaRzecz } from "./schemat.ts";
import { USLUGI } from "./uslugi.ts";

export type Pole = { nazwa: string; wartosc: string | null };

export function polaNotatki(n: Notatka, pilnosc: Pilnosc | null, minuty: number): Pole[] {
  const u = n.rodzaj && USLUGI[n.rodzaj];
  return [
    { nazwa: "Ząb", wartosc: n.zab },
    { nazwa: "Wizyta", wartosc: u ? `${u.nazwa}, ${minuty} min` : `${minuty} min` },
    { nazwa: "Przygotuj", wartosc: u && u.przygotuj },
    { nazwa: "Pilność", wartosc: pilnosc && NAZWY_PILNOSCI[pilnosc] },
    { nazwa: "Od kiedy", wartosc: n.odKiedy },
    { nazwa: "Siła bólu", wartosc: n.nasilenie === null ? null : `${n.nasilenie} na 10` },
  ];
}

/** Notatka dla dentysty: opis sprawy i uwagi spoza niej. Czas i siła bólu są już w opisie, a w panelu mają też własne wiersze. */
export function notatkaSlowami(n: Notatka): string[] {
  const zKarty = [n.zab, n.coSieStalo, n.coByloRobione].filter(Boolean).join(", ");
  return [n.opis ?? zKarty, n.uwagi].filter((t): t is string => Boolean(t)).map(zdanie);
}

const CYFRY: [RegExp, string][] = [
  [/jedynk\p{L}*/iu, "1"], [/dwójk\p{L}*/iu, "2"], [/trójk\p{L}*/iu, "3"], [/czwórk\p{L}*/iu, "4"],
  [/piątk\p{L}*/iu, "5"], [/szóstk\p{L}*/iu, "6"], [/siódemk\p{L}*/iu, "7"], [/ósemk\p{L}*/iu, "8"],
];
/** Który ząb, tak żeby zmieścił się w okienku kalendarza: "górna prawa 1". Całość jest w panelu. */
export const zabKrotko = (zab: string | null) => zab && CYFRY.reduce((t, [slowo, cyfra]) => t.replace(slowo, cyfra), zab.replace(/ strona$/, ""));

const NAZWY_WAZNYCH: Record<WaznaRzecz["co"], string> = {
  leki: "Leki",
  choroba: "Choroba",
  ciąża: "Ciąża",
  uczulenie: "Uczulenie",
  lęk: "Lęk przed wizytą",
  inne: "Ważne",
};
export const nazwaWaznej = (w: WaznaRzecz) => NAZWY_WAZNYCH[w.co];

/** Jedno zdanie może być naraz lekiem i chorobą, a pokazujemy je raz. */
export const cytatyRaz = (wazne: WaznaRzecz[]) => [...new Set(wazne.map((w) => w.cytat))];

/** Cytaty, których nie widać już w tekście obok. */
export const cytatySpoza = (tekst: string | null, wazne: WaznaRzecz[]) =>
  cytatyRaz(wazne).filter((c) => !tekst?.toLowerCase().includes(c.toLowerCase())).map((c) => `„${c}”`);

export const opisGranicy = (g: Granica) => zdanie(g.co).replace(/\.$/, "");
