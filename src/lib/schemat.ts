import { z } from "zod";

export const LIMIT_ZNAKOW = 500;
export const LIMIT_WIADOMOSCI = 14;
export const OKNO_MODELU = 20;
export const LIMIT_TERMINU = 60;

export const TEMATY = ["bol", "estetyka", "przeglad", "implant", "dziecko", "inne"] as const;
export const PILNOSCI = ["pilne", "wkrotce", "planowe"] as const;

export const tematSchema = z.enum(TEMATY);
export const pilnoscSchema = z.enum(PILNOSCI);
export type Temat = z.infer<typeof tematSchema>;
export type Pilnosc = z.infer<typeof pilnoscSchema>;

export const NAZWY_TEMATOW: Record<Temat, string> = {
  bol: "ból",
  estetyka: "wygląd zębów",
  przeglad: "przegląd",
  implant: "implant",
  dziecko: "wizyta dziecka",
  inne: "inna sprawa",
};

export const NAZWY_PILNOSCI: Record<Pilnosc, string> = {
  pilne: "pilne",
  wkrotce: "wkrótce",
  planowe: "planowe",
};

export const terminSchema = z.object({
  dzien: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.number().int().min(0).max(1439),
});

const pole = z.string().trim().max(400).nullable();

export const leadSchema = z.object({
  temat: tematSchema.nullable(),
  opis: pole,
  odKiedy: pole,
  nasilenie: z.number().min(0).max(10).nullable(),
  cel: pole,
  ostatniaWizyta: pole,
  preferowanyTermin: pole,
  uwagi: pole,
});
export type Lead = z.infer<typeof leadSchema>;

export const PUSTY_LEAD: Lead = {
  temat: null,
  opis: null,
  odKiedy: null,
  nasilenie: null,
  cel: null,
  ostatniaWizyta: null,
  preferowanyTermin: null,
  uwagi: null,
};

export const etapSchema = z.enum(["rozmowa", "termin", "alarm"]);

/** Odpowiedź modelu. Zbyt długie podpowiedzi odrzucamy zamiast psuć całą rozmowę. */
export const odpowiedzModeluSchema = z.object({
  reply: z.string().trim().min(1).max(1000),
  lead: leadSchema.partial(),
  pilnosc: pilnoscSchema.nullish().transform((v) => v ?? null),
  podpowiedzi: z
    .array(z.string().trim())
    .nullish()
    .transform((lista) => (lista ?? []).filter((p) => p && p.length <= 40).slice(0, 3)),
  /** Godziny wskazane z listy wolnych, w zapisie "2026-12-30 14:30". Serwer sprawdza każdą. */
  terminy: z
    .array(z.string())
    .nullish()
    .catch(null)
    .transform((lista) => (lista ?? []).map((t) => t.trim().replace(/ 0(?=\d:)/, " "))),
  stage: etapSchema,
});
export type OdpowiedzModelu = z.infer<typeof odpowiedzModeluSchema>;

export const odpowiedzApiSchema = z.object({
  reply: z.string(),
  lead: leadSchema,
  pilnosc: pilnoscSchema.nullable(),
  podpowiedzi: z.array(z.string()),
  terminy: z.array(terminSchema),
  stage: etapSchema,
  tryb: z.enum(["ai", "przykladowy"]),
});
export type OdpowiedzApi = z.infer<typeof odpowiedzApiSchema>;

export const wiadomoscSchema = z.discriminatedUnion("role", [
  z.strictObject({ role: z.literal("user"), content: z.string().trim().min(1).max(LIMIT_ZNAKOW) }),
  z.strictObject({ role: z.literal("assistant"), content: z.string().trim().min(1).max(1000) }),
]);
export type Wiadomosc = z.infer<typeof wiadomoscSchema>;

/** Wizyta umówiona przez rozmowę, z kontaktem i notatką dla dentysty. */
export const wizytaSchema = z.object({
  id: z.string(),
  imie: z.string(),
  telefon: z.string(),
  lead: leadSchema,
  pilnosc: pilnoscSchema.nullable(),
  termin: terminSchema,
  rozmowa: z.array(wiadomoscSchema),
});
export type Wizyta = z.infer<typeof wizytaSchema>;

export const zapytanieSchema = z.strictObject({
  messages: z
    .array(wiadomoscSchema)
    .min(1)
    .max(LIMIT_WIADOMOSCI * 2)
    .refine((m) => m.at(-1)?.role === "user")
    .refine((m) => m.filter((w) => w.role === "user").length <= LIMIT_WIADOMOSCI),
  lead: leadSchema,
  pilnosc: pilnoscSchema.nullable(),
  /** Godzina wybrana już w kalendarzu. */
  termin: terminSchema.nullable(),
  /** Godziny wcześniej umówionych wizyt tego pacjenta. Serwer ich nie zna, bo zostają w przeglądarce. */
  zajete: z.array(terminSchema).max(200).default([]),
});

export const powiadomienieSchema = z.strictObject({
  temat: tematSchema.nullable(),
  pilnosc: pilnoscSchema.nullable(),
  termin: z.string().trim().min(1).max(LIMIT_TERMINU),
});

/** Nowa wartość nadpisuje starą, ale null ani pusty tekst nigdy niczego nie kasują. */
export function scalLead(znane: Lead, nowe: Partial<Lead>): Lead {
  const zmiany = Object.entries(nowe).filter(([, v]) => v !== null && v !== undefined && v !== "");
  return { ...znane, ...Object.fromEntries(zmiany) };
}
