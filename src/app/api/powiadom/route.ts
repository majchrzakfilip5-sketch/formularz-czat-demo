import { NAZWY_PILNOSCI, powiadomienieSchema } from "@/lib/schemat";
import { USLUGI } from "@/lib/uslugi";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const dane = powiadomienieSchema.safeParse(await request.json().catch(() => null));
  if (!dane.success) return Response.json({ blad: "nieprawidlowe" }, { status: 400 });

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const czat = process.env.TELEGRAM_CHAT_ID?.trim();
  if (token && czat) {
    const { rodzaj, pilnosc, termin } = dane.data;
    const text =
      `Nowa wizyta z demo. Wizyta: ${rodzaj ? USLUGI[rodzaj].nazwa : "nie podano"}. ` +
      `Pilność: ${pilnosc ? NAZWY_PILNOSCI[pilnosc] : "nie podano"}. ` +
      `Termin: ${termin.replace(/\s+/g, " ").replace(/\.+$/, "")}.`;
    try {
      const odp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: czat, text }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!odp.ok) console.error("Telegram: status", odp.status);
    } catch {
      // Bez szczegółów błędu, bo adres zawiera token.
      console.error("Telegram: brak odpowiedzi");
    }
  }
  return new Response(null, { status: 204 });
}
