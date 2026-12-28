import OpenAI from "openai";
import { z } from "zod";
import { BEZ_WARUNKOW, godzina, type Termin, type Warunki } from "./kalendarz.ts";
import { kontekst, PROMPT } from "./prompt.ts";
import { JEZYKI, naJezyk } from "./teksty.ts";
import { LIMIT_POLA_KARTY, OKNO_MODELU, pilnoscSchema, rodzajSchema, ruchSchema, WAZNE, type Rozumienie, type Wpis, type Zapytanie } from "./schemat.ts";

/** Najtańszy model OpenAI. Celowo bez zapasowego: gdy nie odpowie, rozmowę przejmuje wersja bez AI. */
export const MODEL = "gpt-6-luna";
const NAJDLUZEJ = 12_000;
/** Bezpiecznik na koszt. Urwana odpowiedź jest do wyrzucenia, więc zapas jest tańszy od zbyt ciasnego limitu. */
const NAJWIECEJ_TOKENOW = 1_000;
/** Tryb Flex jest o połowę tańszy, ale odpowiada, kiedy ma wolne moce. Nadaje się do testów, nie do czatu. */
const NAJDLUZEJ_FLEX = 5 * 60_000;

const DNI = ["ndz", "pon", "wt", "sr", "czw", "pt", "sob"] as const;
const dni = z.array(z.enum(DNI));
const tekst = z.string().nullable();
const chwila = z.object({ dzien: z.string(), godzina: z.string() });

/** Kolejność ma znaczenie: model najpierw zapisuje, co zrozumiał, a dopiero na końcu odpowiada. */
const odczytSchema = z.object({
  jezyk: z.enum([...JEZYKI, "inny"]),
  rodzaj: rodzajSchema.nullable(),
  wazne: z.array(z.object({ co: z.enum(WAZNE), cytat: z.string() })),
  zab: tekst,
  co_sie_stalo: tekst,
  co_bylo_robione: tekst,
  opis_po_polsku: tekst,
  uwagi_po_polsku: tekst,
  od_kiedy: tekst,
  bol: z.number().nullable(),
  wazny_dzien: z.object({ co: z.string(), dzien: z.string() }).nullable(),
  kiedy_moze: z
    .object({ od_dnia: tekst, do_dnia: tekst, dni, bez_dni: dni, od_godziny: tekst, do_godziny: tekst })
    .nullable(),
  pilnosc: pilnoscSchema.nullable(),
  pytanie_po_polsku: tekst,
  ruch: ruchSchema,
  termin: chwila.nullable(),
  proponowane: z.array(chwila),
  reply: z.string(),
});
type Odczyt = z.infer<typeof odczytSchema>;

const FORMAT = {
  type: "json_schema",
  json_schema: { name: "odczyt", strict: true, schema: z.toJSONSchema(odczytSchema) as Record<string, unknown> },
} as const;

const data = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
function minuty(v: string | null): number | null {
  const m = v?.match(/^(\d{1,2}):(\d{2})$/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}
const naTermin = (c: Odczyt["termin"]): Termin[] => {
  const [dzien, start] = [data(c?.dzien ?? null), minuty(c?.godzina ?? null)];
  return dzien && start !== null ? [{ dzien, start }] : [];
};
const przytnij = (v: string | null, ile = 400) => v?.trim().slice(0, ile) || null;

function naWarunki(k: Odczyt["kiedy_moze"]): Warunki {
  if (!k) return BEZ_WARUNKOW;
  const numery = (d: (typeof DNI)[number][]) => [...new Set(d.map((x) => DNI.indexOf(x)))];
  return {
    odDnia: data(k.od_dnia),
    doDnia: data(k.do_dnia),
    dni: numery(k.dni),
    bezDni: numery(k.bez_dni),
    odGodziny: minuty(k.od_godziny),
    doGodziny: minuty(k.do_godziny),
  };
}

/** Wszystko, co przychodzi z modelu, jest tu sprowadzane do typów strony. Sens i dozwolone kroki sprawdza zasady.ts. */
export function naRozumienie(o: Odczyt): Rozumienie {
  const dzien = data(o.wazny_dzien?.dzien ?? null);
  const co = przytnij(o.wazny_dzien?.co ?? null, 60);
  return {
    ruch: o.ruch,
    reply: o.reply.trim().slice(0, 900),
    jezyk: naJezyk(o.jezyk),
    notatka: {
      rodzaj: o.rodzaj,
      zab: przytnij(o.zab, LIMIT_POLA_KARTY),
      coSieStalo: przytnij(o.co_sie_stalo, LIMIT_POLA_KARTY),
      coByloRobione: przytnij(o.co_bylo_robione, LIMIT_POLA_KARTY),
      opis: przytnij(o.opis_po_polsku),
      odKiedy: przytnij(o.od_kiedy),
      nasilenie: o.bol !== null && o.bol >= 0 && o.bol <= 10 ? Math.round(o.bol) : null,
      uwagi: przytnij(o.uwagi_po_polsku),
      wazne: o.wazne.map((w) => ({ co: w.co, cytat: w.cytat.trim().slice(0, 200) })).filter((w) => w.cytat.length > 1),
    },
    pilnosc: o.pilnosc,
    warunki: naWarunki(o.kiedy_moze),
    granica: dzien && co ? { dzien, co } : null,
    pytanie: przytnij(o.pytanie_po_polsku),
    proponowane: o.proponowane.flatMap(naTermin).slice(0, 6),
    termin: naTermin(o.termin)[0] ?? null,
  };
}

/** Słowa dentysty i kalendarza też przychodzą z przeglądarki, więc nie dostają rangi polecenia. */
const PODPISY = { dentysta: "[wiadomość od dentysty] ", zapis: "[kalendarz] " } as const;
const naWiadomosc = ({ role, content }: Wpis) =>
  role === "assistant" || role === "user" ? { role, content } : ({ role: "user", content: PODPISY[role] + content } as const);

const naPoprawke = ({ bylo, bledy }: { bylo: Rozumienie; bledy: string[] }) =>
  `Twoja poprzednia odpowiedź nie została wysłana: "${bylo.reply}" (proponowane: ${bylo.proponowane.map((t) => `${t.dzien} ${godzina(t.start)}`).join(", ") || "nic"}).
Co jest źle:\n${bledy.map((b) => `- ${b}`).join("\n")}\nWypełnij wszystkie pola od nowa i napisz poprawioną wiadomość. O poprawce nie wspominaj.`;

/** Tokeny jednego zapytania. Wejście zawiera już te z pamięci podręcznej i te, które się w niej zapisały. */
export type Zuzycie = { wejscie: number; zPamieci: number; doPamieci: number; wyjscie: number; flex: boolean; ms: number };

/**
 * Stały początek każdego zapytania. OpenAI liczy go z pamięci podręcznej za jedną dziesiątą ceny, dopóki jest identyczny
 * co do znaku, dlatego data, kalendarz i stan rozmowy idą dopiero za znacznikiem.
 */
const STALY_POCZATEK = {
  role: "system",
  content: [{ type: "text", text: PROMPT, prompt_cache_breakpoint: { mode: "explicit" } }],
} as const satisfies OpenAI.ChatCompletionMessageParam;

export const kluczOpenAi = () => process.env.OPENAI_API_KEY || process.env.OPEN_AI_API_KEY || null;

let klient: OpenAI | null = null;

/** Rzuca wyjątek, gdy model nie odpowie na czas albo odpowie nie w tym kształcie. */
export async function zrozumZAi(
  dane: Zapytanie, teraz: Termin,
  opcje: { sygnal?: AbortSignal; wysilek?: "none" | "low"; flex?: boolean; zuzycie?: (z: Zuzycie) => void; poprawka?: { bylo: Rozumienie; bledy: string[] } } = {},
): Promise<Rozumienie> {
  klient ??= new OpenAI({ apiKey: kluczOpenAi() ?? "", maxRetries: 0 });
  const start = performance.now();
  const odp = await klient.chat.completions.create(
    {
      model: MODEL,
      reasoning_effort: opcje.wysilek ?? "none",
      max_completion_tokens: NAJWIECEJ_TOKENOW * (opcje.wysilek === "low" ? 3 : 1),
      // Rozmowy pacjentów nie zostają w historii OpenAI.
      store: false,
      service_tier: opcje.flex ? "flex" : "default",
      // Do pamięci trafia tylko stały początek. Bez trybu "explicit" OpenAI dopisywałoby tam też każdą rozmowę, a zapis kosztuje.
      prompt_cache_options: { mode: "explicit", ttl: "30m" },
      response_format: FORMAT,
      messages: [
        STALY_POCZATEK,
        { role: "system", content: kontekst(dane, teraz) },
        ...dane.messages.slice(-OKNO_MODELU).map(naWiadomosc),
        ...(opcje.poprawka ? [{ role: "system", content: naPoprawke(opcje.poprawka) } as const] : []),
      ],
    },
    { timeout: opcje.flex ? NAJDLUZEJ_FLEX : NAJDLUZEJ * (opcje.wysilek === "low" ? 2 : 1), signal: opcje.sygnal },
  );
  const u = odp.usage;
  if (u) {
    opcje.zuzycie?.({
      wejscie: u.prompt_tokens,
      zPamieci: u.prompt_tokens_details?.cached_tokens ?? 0,
      doPamieci: u.prompt_tokens_details?.cache_write_tokens ?? 0,
      wyjscie: u.completion_tokens,
      flex: odp.service_tier === "flex",
      ms: performance.now() - start,
    });
  }
  return naRozumienie(odczytSchema.parse(JSON.parse(odp.choices[0]?.message.content ?? "")));
}
