import { setTimeout as czekaj } from "node:timers/promises";
import { odpowiedzAi, odpowiedzBezAi } from "@/lib/asystent";
import { terazWWarszawie, type Termin } from "@/lib/kalendarz";
import { wolnoZapytacAi } from "@/lib/limit";
import { kluczOpenAi } from "@/lib/model";
import { zapytanieSchema, type OdpowiedzApi, type Zapytanie } from "@/lib/schemat";

export const runtime = "nodejs";
export const maxDuration = 30;

type Kto = { ip: string; sygnal: AbortSignal };

/** Odpowiada AI, a gdy to niemożliwe, prostsza wersja po słowach kluczowych. Pacjent zawsze dostaje odpowiedź. */
async function odpowiedz(dane: Zapytanie, teraz: Termin, { ip, sygnal }: Kto): Promise<OdpowiedzApi> {
  if (!kluczOpenAi()) await czekaj(700);
  else if (wolnoZapytacAi(ip)) {
    try {
      return await odpowiedzAi(dane, teraz, { sygnal });
    } catch (e) {
      // Bez treści rozmowy: w logach zostaje sam rodzaj błędu.
      if (!sygnal.aborted) console.error("AI nie odpowiedziało:", e instanceof Error ? e.name : "nieznany błąd");
    }
  }
  return odpowiedzBezAi(dane, teraz);
}

/** Odpowiedź idzie w całości: strona najpierw wypełnia pola karty, a dopiero potem pokazuje wiadomość. */
export async function POST(request: Request) {
  const zapytanie = zapytanieSchema.safeParse(await request.json().catch(() => null));
  if (!zapytanie.success) return Response.json({ blad: "nieprawidlowe" }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "lokalnie";
  const calosc = await odpowiedz(zapytanie.data, terazWWarszawie(), { ip, sygnal: request.signal });
  return Response.json(calosc, { headers: { "Cache-Control": "no-store" } });
}
