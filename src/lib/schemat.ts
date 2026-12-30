import { z } from "zod";
import type { Termin, Warunki } from "./kalendarz.ts";
import { JEZYKI, type Jezyk } from "./teksty.ts";
import { RODZAJE } from "./uslugi.ts";

export const LIMIT_ZNAKOW = 500;
/** Bezpiecznik, żeby jedna rozmowa nie zużyła całego budżetu na AI. Zwykle do zapisu wystarcza kilka wiadomości. */
export const LIMIT_WIADOMOSCI = 20;
/** Model dostaje tylko koniec rozmowy, bo wszystko, co już wiadomo o sprawie, idzie osobno. */
export const OKNO_MODELU = 12;
export const LIMIT_TERMINU = 60;

export const PILNOSCI = ["pilne", "wkrotce", "planowe"] as const;
export const rodzajSchema = z.enum(RODZAJE);
export const pilnoscSchema = z.enum(PILNOSCI);
export type Pilnosc = z.infer<typeof pilnoscSchema>;

export const NAZWY_PILNOSCI: Record<Pilnosc, string> = {
  pilne: "pilne",
  wkrotce: "wkrótce",
  planowe: "planowe",
};

const dzienSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const minutaSchema = z.number().int().min(0).max(1440);
export const terminSchema = z.object({ dzien: dzienSchema, start: minutaSchema });
export const przedzialSchema = terminSchema.extend({ koniec: minutaSchema });

// ---------- co asystent rozumie ----------

/** Co ma się stać oprócz samej odpowiedzi. Rozmowę prowadzi asystent, a kod wykonuje i sprawdza kroki. */
export const RUCHY = ["rozmowa", "zapytaj_dentyste", "nowa_wizyta", "odwolaj", "alarm"] as const;
export const ruchSchema = z.enum(RUCHY);
export type Ruch = z.infer<typeof ruchSchema>;

export const WAZNE = ["leki", "choroba", "ciąża", "uczulenie", "lęk", "inne"] as const;
/** Coś, o czym dentysta musi wiedzieć przed wizytą. Cytat pochodzi z wiadomości pacjenta i kod to sprawdza. */
export const waznaRzeczSchema = z.object({ co: z.enum(WAZNE), cytat: z.string().trim().min(2).max(200) });
export type WaznaRzecz = z.infer<typeof waznaRzeczSchema>;

const pole = z.string().trim().max(400).nullable();
/** Krótkie pole notatki. Widzi je dentysta w panelu, a w kalendarzu przy zapisanej wizycie stoi z niego sam ząb. */
export const LIMIT_POLA_KARTY = 100;
const poleKarty = z.string().trim().max(LIMIT_POLA_KARTY).nullable();
const LIMIT_UWAG = 800;
/** Notatka dla dentysty, zawsze po polsku. */
export const notatkaSchema = z.object({
  rodzaj: rodzajSchema.nullable(),
  zab: poleKarty,
  coSieStalo: poleKarty,
  coByloRobione: poleKarty,
  /** Cała notatka, za każdym razem pisana od nowa ze wszystkiego, co już wiadomo. */
  opis: pole,
  odKiedy: pole,
  nasilenie: z.number().min(0).max(10).nullable(),
  /** To, co nie dotyczy samego zęba. Kolejne uwagi się dopisują. */
  uwagi: z.string().trim().max(LIMIT_UWAG).nullable(),
  wazne: z.array(waznaRzeczSchema).max(12),
});
export type Notatka = z.infer<typeof notatkaSchema>;
export const PUSTA_NOTATKA: Notatka = {
  rodzaj: null, zab: null, coSieStalo: null, coByloRobione: null, opis: null, odKiedy: null, nasilenie: null, uwagi: null, wazne: [],
};

const dzienTygodniaSchema = z.number().int().min(0).max(6);
export const warunkiSchema: z.ZodType<Warunki> = z.object({
  odDnia: dzienSchema.nullable(),
  doDnia: dzienSchema.nullable(),
  dni: z.array(dzienTygodniaSchema).max(7),
  bezDni: z.array(dzienTygodniaSchema).max(7),
  odGodziny: minutaSchema.nullable(),
  doGodziny: minutaSchema.nullable(),
});

/** Dzień, którego nie da się przesunąć, na przykład ślub. */
export const granicaSchema = z.object({ dzien: dzienSchema, co: z.string().trim().min(1).max(60) });
export type Granica = z.infer<typeof granicaSchema>;

/** Wspólny wynik czytania wiadomości: przez model albo przez zapasową wersję bez AI. */
export type Rozumienie = {
  ruch: Ruch;
  reply: string;
  jezyk: Jezyk;
  notatka: Partial<Notatka>;
  pilnosc: Pilnosc | null;
  warunki: Warunki;
  granica: Granica | null;
  /** Pytanie, na które powinien odpowiedzieć człowiek, nie AI. */
  pytanie: string | null;
  /** Godziny, które asystent proponuje w tej odpowiedzi. */
  proponowane: Termin[];
  /** Godzina, na którą pacjent się zdecydował. */
  termin: Termin | null;
};

// ---------- prośba do dentysty ----------

export const szkicProsbySchema = z.object({
  typ: z.enum(["termin", "pytanie"]),
  powod: z.string(),
  pytanie: z.string().nullable(),
  granica: granicaSchema.nullable(),
  rodzaj: rodzajSchema.nullable(),
  minuty: z.number().int(),
  /** Pacjent ma już tę godzinę, ale pyta o wcześniejszą. */
  wczesniejNiz: terminSchema.nullable().default(null),
  /** Godziny poza grafikiem albo między pacjentami, które dentysta może przyjąć jednym kliknięciem. */
  propozycje: z.array(terminSchema),
});
export type SzkicProsby = z.infer<typeof szkicProsbySchema>;

export const prosbaSchema = szkicProsbySchema.extend({
  id: z.string(),
  /** Szkic czeka na e-mail pacjenta i dentysta go nie widzi. Dzięki temu do panelu nie trafiają puste zgłoszenia. */
  stan: z.enum(["szkic", "czeka", "przyjeta", "odmowa", "odpowiedz"]),
});
export type Prosba = z.infer<typeof prosbaSchema>;

// ---------- rozmowa ----------

/** Dentysta i zapis pojawiają się w tej samej rozmowie, więc asystent wie, co się wydarzyło. */
export const wpisSchema = z.discriminatedUnion("role", [
  z.strictObject({ role: z.literal("user"), content: z.string().trim().min(1).max(LIMIT_ZNAKOW) }),
  z.strictObject({ role: z.literal("assistant"), content: z.string().trim().min(1).max(1500) }),
  z.strictObject({ role: z.literal("dentysta"), content: z.string().trim().min(1).max(LIMIT_ZNAKOW) }),
  z.strictObject({ role: z.literal("zapis"), content: z.string().trim().min(1).max(200) }),
]);
/** Wiadomość z imieniem, telefonem albo e-mailem. Serwer dostaje tylko wersję bez tych danych. */
export const wpisRozmowySchema = z.union([
  wpisSchema,
  z.strictObject({ role: z.literal("prywatne"), content: z.string().min(1), bezDanych: z.string().trim().min(1).max(LIMIT_ZNAKOW) }),
]);
export type Wpis = z.infer<typeof wpisSchema>;
export type WpisRozmowy = z.infer<typeof wpisRozmowySchema>;

export const wizytaSchema = z.object({
  id: z.string(),
  /** Puste, gdy wizytę potwierdził dentysta, a pacjent zostawił tylko e-mail. */
  imie: z.string(),
  telefon: z.string(),
  email: z.string().optional(),
  notatka: notatkaSchema,
  pilnosc: pilnoscSchema.nullable(),
  termin: terminSchema,
  minuty: z.number().int(),
  rozmowa: z.array(wpisRozmowySchema),
});
export type Wizyta = z.infer<typeof wizytaSchema>;

export const zapytanieSchema = z.strictObject({
  messages: z
    .array(wpisSchema)
    .min(1)
    .max(LIMIT_WIADOMOSCI * 4)
    .refine((m) => m.at(-1)?.role === "user" || m.at(-1)?.role === "dentysta")
    .refine((m) => m.filter((w) => w.role === "user").length <= LIMIT_WIADOMOSCI),
  notatka: notatkaSchema,
  pilnosc: pilnoscSchema.nullable(),
  warunki: warunkiSchema,
  granica: granicaSchema.nullable(),
  /** Godzina wybrana w kalendarzu, ale jeszcze niezapisana. */
  termin: terminSchema.nullable(),
  /** Wizyta zapisana w tej rozmowie. */
  umowiona: terminSchema.nullable(),
  /** Wizyty tego pacjenta. Serwer ich nie zna, bo zostają w przeglądarce. */
  zajete: z.array(przedzialSchema).max(50),
  /** Godziny z poprzedniej odpowiedzi asystenta. */
  proponowane: z.array(terminSchema).max(6),
  /** Prośby z tej rozmowy, żeby nie pytać dentysty dwa razy o to samo. */
  prosby: z.array(prosbaSchema.pick({ typ: true, stan: true })).max(20),
});
export type Zapytanie = z.infer<typeof zapytanieSchema>;

export const odpowiedzApiSchema = z.object({
  reply: z.string(),
  ruch: ruchSchema,
  jezyk: z.enum(JEZYKI),
  notatka: notatkaSchema,
  pilnosc: pilnoscSchema.nullable(),
  warunki: warunkiSchema,
  granica: granicaSchema.nullable(),
  proponowane: z.array(terminSchema),
  termin: terminSchema.nullable(),
  prosba: szkicProsbySchema.nullable(),
  tryb: z.enum(["ai", "przykladowy"]),
});
export type OdpowiedzApi = z.infer<typeof odpowiedzApiSchema>;

export const powiadomienieSchema = z.strictObject({
  rodzaj: rodzajSchema.nullable(),
  pilnosc: pilnoscSchema.nullable(),
  termin: z.string().trim().min(1).max(LIMIT_TERMINU),
});

/** Nowa wartość nadpisuje starą, ale null ani pusty tekst nigdy niczego nie kasują. Uwagi i ważne rzeczy tylko się dopisuje. */
export function scalNotatke(znana: Notatka, nowa: Partial<Notatka>): Notatka {
  const zmiany = Object.entries(nowa).filter(([k, v]) => k !== "wazne" && k !== "uwagi" && v !== null && v !== undefined && v !== "");
  // AI często powtarza starą uwagę z jednym nowym słowem na końcu. Zostaje dłuższa, a nie obie.
  const slowa = (z: string) => [...new Set((z.toLowerCase().match(/\p{L}{3,}|\d+/gu) ?? []).map((x) => x.slice(0, 5)))];
  /** „Pisze w sprawie teściowej, która nie ma komputera” mówi to samo, co „teściowa nie ma komputera”, tylko innymi słowami. */
  const zawiera = (dluzsza: string, krotsza: string) => {
    const [d, k] = [slowa(dluzsza), slowa(krotsza)];
    return k.length <= d.length && k.filter((x) => d.includes(x)).length >= k.length * (k.length > 3 ? 0.75 : 1);
  };
  const wszystkie = [znana.uwagi, nowa.uwagi].flatMap((u) => (u ?? "").split(/(?<=[.!?])\s+(?=\p{Lu})/u)).filter(Boolean);
  const uwagi = wszystkie.filter((z, i) => !wszystkie.some((inna, j) => i !== j && zawiera(inna, z) && (!zawiera(z, inna) || j < i))).join(" ");
  const klucz = (w: WaznaRzecz) => w.cytat.toLowerCase();
  const wazne = [...znana.wazne, ...(nowa.wazne ?? []).filter((w) => !znana.wazne.some((x) => klucz(x) === klucz(w)))];
  return { ...znana, ...Object.fromEntries(zmiany), uwagi: uwagi.slice(0, LIMIT_UWAG).trim() || null, wazne: wazne.slice(0, 12) };
}
