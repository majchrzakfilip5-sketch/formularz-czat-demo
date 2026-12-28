/**
 * Pierwszy płatny test: trzy wiadomości jednej rozmowy i prawdziwe zużycie każdej z nich.
 * Od drugiej wiadomości cached_tokens ma być większe od zera. Jeśli nie jest, pamięć podręczna nie działa
 * i nie ma sensu puszczać dalszych, droższych testów.
 */
import { odpowiedzAi } from "../src/lib/asystent.ts";
import { BEZ_WARUNKOW, opisTerminu, terazWWarszawie } from "../src/lib/kalendarz.ts";
import { kluczOpenAi, type Zuzycie } from "../src/lib/model.ts";
import { PUSTA_NOTATKA, type Zapytanie } from "../src/lib/schemat.ts";
import { centy, koszt, opisZuzycia } from "./koszt.ts";

if (!kluczOpenAi()) throw new Error("Brak klucza OPENAI_API_KEY");
const flex = !process.argv.includes("--zwykly");
const teraz = terazWWarszawie();
const PACJENT = ["odkleiła mi się korona z górnej czwórki, a mąż odbiera dzieci tylko we wtorki i czwartki", "z prawej, nie boli", "ta pierwsza"];

let dane: Zapytanie = {
  messages: [], notatka: PUSTA_NOTATKA, pilnosc: null, warunki: BEZ_WARUNKOW, granica: null, termin: null, umowiona: null, zajete: [], proponowane: [], prosby: [],
};
const wszystkie: Zuzycie[] = [];
for (const [i, content] of PACJENT.entries()) {
  dane = { ...dane, messages: [...dane.messages, { role: "user", content }] };
  const uzyte: Zuzycie[] = [];
  const o = await odpowiedzAi(dane, teraz, { flex, zuzycie: (u) => uzyte.push(u) });
  wszystkie.push(...uzyte);
  console.log(`\nPacjent: ${content}\nAI: ${o.reply}`);
  console.log(`karta: ${[o.notatka.zab, o.notatka.coSieStalo, o.notatka.coByloRobione].map((p) => p ?? "-").join(" | ")}; termin: ${o.termin ? opisTerminu(o.termin) : "-"}`);
  for (const u of uzyte) console.log(opisZuzycia(u));
  dane = {
    ...dane, messages: [...dane.messages, { role: "assistant", content: o.reply }],
    notatka: o.notatka, pilnosc: o.pilnosc, warunki: o.warunki, granica: o.granica, termin: o.termin, proponowane: o.proponowane,
  };
  if (i > 0 && uzyte[0].zPamieci === 0) {
    console.log("\nSTOP: druga wiadomość nie skorzystała z pamięci podręcznej. Najpierw trzeba to naprawić.");
    process.exit(1);
  }
}
const suma = (f: (u: Zuzycie) => number) => wszystkie.reduce((s, u) => s + f(u), 0);
console.log(`\nRazem: ${centy(suma(koszt))}. To samo w zwykłym trybie czatu: ${centy(suma((u) => koszt(u, false)))}.`);
