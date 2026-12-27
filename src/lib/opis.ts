import { NAZWY_TEMATOW, NAZWY_PILNOSCI, type Lead, type Pilnosc } from "./schemat.ts";

export type Pole = { nazwa: string; wartosc: string | null };

export function polaNotatki(lead: Lead, pilnosc: Pilnosc | null): Pole[] {
  return [
    { nazwa: "Temat", wartosc: lead.temat && NAZWY_TEMATOW[lead.temat] },
    { nazwa: "Pilność", wartosc: pilnosc && NAZWY_PILNOSCI[pilnosc] },
    { nazwa: "Opis", wartosc: lead.opis },
    { nazwa: "Od kiedy", wartosc: lead.odKiedy },
    { nazwa: "Nasilenie bólu", wartosc: lead.nasilenie === null ? null : `${lead.nasilenie} na 10` },
    { nazwa: "Cel", wartosc: lead.cel },
    { nazwa: "Ostatnia wizyta", wartosc: lead.ostatniaWizyta },
    { nazwa: "Prośba o termin", wartosc: lead.preferowanyTermin },
    { nazwa: "Uwagi", wartosc: lead.uwagi },
  ];
}

export function zebrane(lead: Lead): string[] {
  const pary: [unknown, string][] = [
    [lead.opis, "problem"],
    [lead.odKiedy, "od kiedy"],
    [lead.nasilenie, "nasilenie"],
    [lead.cel, "cel"],
    [lead.ostatniaWizyta, "ostatnia wizyta"],
    [lead.uwagi, "uwagi"],
    [lead.preferowanyTermin, "termin"],
  ];
  return pary.filter(([wartosc]) => wartosc !== null).map(([, nazwa]) => nazwa);
}

const zdanie = (t: string) => {
  const s = t.trim().replace(/[.\s]+$/, "");
  return s.charAt(0).toUpperCase() + s.slice(1) + (/[!?]$/.test(s) ? "" : ".");
};

/** Notatka dla dentysty złożona z pól w kodzie, bez udziału AI. Każdy element to osobne zdanie. */
export function notatka(lead: Lead): string[] {
  const zawiera = (t: string) => lead.opis?.toLowerCase().includes(t.toLowerCase());
  return [
    lead.opis,
    lead.odKiedy && !zawiera(lead.odKiedy) && `Od kiedy: ${lead.odKiedy}`,
    lead.nasilenie !== null && `Ból ${lead.nasilenie} na 10`,
    lead.cel && `Chce zmienić: ${lead.cel.charAt(0).toLowerCase()}${lead.cel.slice(1)}`,
    lead.ostatniaWizyta && `Ostatnia wizyta: ${lead.ostatniaWizyta.charAt(0).toLowerCase()}${lead.ostatniaWizyta.slice(1)}`,
    lead.uwagi,
  ]
    .filter((t): t is string => Boolean(t))
    .map(zdanie);
}
