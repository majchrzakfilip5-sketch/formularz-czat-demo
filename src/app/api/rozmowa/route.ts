import { setTimeout as czekaj } from "node:timers/promises";
import { APIError } from "openai";
import { czyAlarm } from "@/lib/alarm";
import { zapytajModel } from "@/lib/deepseek";
import { bezWizyt } from "@/lib/kalendarz";
import { ulozTerminarz } from "@/lib/przyklady";
import { odpowiedzZeScenariusza } from "@/lib/scenariusze";
import { zapytanieSchema } from "@/lib/schemat";
import { zastosujZasady } from "@/lib/zasady";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const zapytanie = zapytanieSchema.safeParse(await request.json().catch(() => null));
  if (!zapytanie.success) return Response.json({ blad: "nieprawidlowe" }, { status: 400 });
  const { messages: wiadomosci, lead, pilnosc, termin, zajete } = zapytanie.data;
  const { wolne, teraz } = ulozTerminarz();
  const dane = { wiadomosci, lead, pilnosc, termin, wolne: bezWizyt(wolne, zajete), teraz };

  const klucz = process.env.DEEPSEEK_API_KEY?.trim();
  if (!klucz) {
    await czekaj(600);
    const model = odpowiedzZeScenariusza(wiadomosci, lead);
    return Response.json(zastosujZasady({ ...dane, model, tryb: "przykladowy" }));
  }

  try {
    const model = await zapytajModel(klucz, dane);
    return Response.json(zastosujZasady({ ...dane, model, tryb: "ai" }));
  } catch (e) {
    // Tylko kod błędu, nigdy treść rozmowy.
    const kod = e instanceof APIError ? (e.status ?? "brak połączenia") : "zły JSON";
    console.error("Rozmowa: model nie odpowiedział, kod:", kod);
    if (czyAlarm(wiadomosci.at(-1)?.content ?? "")) {
      return Response.json(zastosujZasady({ ...dane, model: null, tryb: "ai" }));
    }
    return Response.json({ blad: "niedostepny" }, { status: 503 });
  }
}
