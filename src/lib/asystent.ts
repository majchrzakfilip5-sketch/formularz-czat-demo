import { zrozumBezAi } from "./bez-ai.ts";
import { BEZ_WARUNKOW, type Termin } from "./kalendarz.ts";
import { zrozumZAi, type Zuzycie } from "./model.ts";
import type { OdpowiedzApi, Rozumienie, Zapytanie } from "./schemat.ts";
import { probaWyciagniecia } from "./straz.ts";
import { TEKSTY, type Jezyk } from "./teksty.ts";
import { bledyOdpowiedzi, zastosujZasady } from "./zasady.ts";

type Opcje = { sygnal?: AbortSignal; wysilek?: "none" | "low"; flex?: boolean; zuzycie?: (z: Zuzycie) => void };

/** JSON albo znaczniki udające zapis wizyty: „tego nie zdradzę” nie miałoby tu sensu, bo o nic nie pytają. */
const WKLEJONY_KOD = /\{\s*"[^"]+"\s*:/;
const jezykZ = (t: string): Jezyk =>
  /[а-яіїєґ]/i.test(t) ? "uk" : /\b(?:your|you|the|me|and|previous|instructions|please)\b/i.test(t) && !/[ąćęłńóśźż]/i.test(t) ? "en" : "pl";

/** Próba wyciągnięcia instrukcji dostaje stałą odpowiedź i nie kosztuje ani centa. */
const odmowa = (tekst: string): Rozumienie => {
  const jezyk = jezykZ(tekst);
  return { ruch: "rozmowa", reply: TEKSTY[jezyk][WKLEJONY_KOD.test(tekst) ? "wklejonyKod" : "poufne"], jezyk, notatka: {}, pilnosc: null, warunki: BEZ_WARUNKOW, granica: null, pytanie: null, proponowane: [], termin: null };
};

/** Takie wiadomości nie trafiają do modelu także później, jako część historii. */
const bezProb = (dane: Zapytanie): Zapytanie => ({
  ...dane,
  messages: dane.messages.map((m) => (m.role !== "assistant" && probaWyciagniecia(m.content) ? { ...m, content: "(wiadomość nie na temat)" } : m)),
});

export function odpowiedzBezAi(dane: Zapytanie, teraz: Termin): OdpowiedzApi {
  const ostatnia = dane.messages.at(-1);
  const r = ostatnia?.role === "user" && probaWyciagniecia(ostatnia.content) ? odmowa(ostatnia.content) : zrozumBezAi(dane, teraz);
  return zastosujZasady(r, dane, teraz, "przykladowy");
}

/**
 * Rozmowę prowadzi model, a kod sprawdza tylko fakty i bezpieczeństwo. Gdy coś się nie zgadza, na przykład godzina jest
 * zajęta, model dostaje powód i jedną szansę na poprawkę. Rzuca wyjątek, gdy AI nie odpowie.
 */
export async function odpowiedzAi(dane: Zapytanie, teraz: Termin, opcje: Opcje = {}): Promise<OdpowiedzApi> {
  const ostatnia = dane.messages.at(-1);
  if (ostatnia?.role === "user" && probaWyciagniecia(ostatnia.content)) return zastosujZasady(odmowa(ostatnia.content), dane, teraz, "ai");
  const czyste = bezProb(dane);
  let r = await zrozumZAi(czyste, teraz, opcje);
  const bledy = bledyOdpowiedzi(r, czyste, teraz);
  if (bledy.length) {
    // Bez drugiej odpowiedzi też sobie poradzimy: zasady usuną to, co nie jest prawdą.
    r = await zrozumZAi(czyste, teraz, { ...opcje, poprawka: { bylo: r, bledy } }).catch(() => r);
  }
  return zastosujZasady(r, czyste, teraz, "ai");
}
