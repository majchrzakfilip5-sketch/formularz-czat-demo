/** Sprawdza zasady umawiania na zmyślonych odpowiedziach modelu, także takich, które je łamią. Bez sieci. */
import { bezWizyt, dodajDni, dzienTygodnia, godzina, minutyMiedzy, opisTerminu, tenSam, type Termin } from "../src/lib/kalendarz.ts";
import { ulozTerminarz } from "../src/lib/przyklady.ts";
import { odpowiedzModeluSchema, PUSTY_LEAD, type Lead, type Wiadomosc } from "../src/lib/schemat.ts";
import { pytaOTermin, wczesniejszyTermin, zastosujZasady } from "../src/lib/zasady.ts";

let bledy = 0;
let ile = 0;
function sprawdz(opis: string, ok: boolean, szczegoly: unknown = "") {
  ile++;
  if (ok) return;
  bledy++;
  console.log(`BŁĄD: ${opis}`, szczegoly);
}

for (const t of [
  "Kiedy pasuje Ci wizyta?", "To pomoże ułożyć plan. Kiedy pasuje Ci konsultacja?", "Jaki termin Ci odpowiada?",
  "Kiedy możesz przyjść?", "Który dzień będzie najlepszy?", "O której godzinie najwygodniej Ci przyjść?",
  "Czy pasuje Ci jutro rano?", "Wolisz rano czy po południu?", "Kiedy chcesz się umówić?", "Jaka pora dnia jest dla Ciebie najlepsza?",
  "Rozumiem, to pilne. Na kiedy chcesz się umówić?", "Kiedy byłoby Ci najwygodniej przyjść?", "Czy ten termin Ci odpowiada?",
]) sprawdz(`pytanie o termin: ${t}`, pytaOTermin(t));
for (const t of [
  "Od kiedy boli?", "Dobrze, że piszesz. Kiedy mniej więcej była ostatnia wizyta?", "Kiedy wypadła plomba?",
  "Czy jest jakaś okazja albo termin, na który Ci zależy?", "Kiedy boli najbardziej: rano czy wieczorem?",
  "Jak mocno boli w skali od 0 do 10?", "Co najbardziej chcesz zmienić: kolor, kształt czy coś innego?",
  "Zapisane, wizyta jest wybrana.", "Czy widać opuchliznę albo jest gorączka?", "Od kiedy to trwa?", "Ile lat ma dziecko?",
  "Którego zęba brakuje i od kiedy?", "Czy to pierwsza wizyta dziecka?", "Kiedy ostatnio był przegląd?",
]) sprawdz(`inne pytanie: ${t}`, !pytaOTermin(t));

const { wolne, teraz } = ulozTerminarz({ dzien: "2027-01-13", start: 600 });

const umowiona = wolne[4];
const poWizycie = bezWizyt(wolne, [umowiona]);
sprawdz("godzina umówionej wizyty znika z wolnych", !poWizycie.some((w) => tenSam(w, umowiona)));
sprawdz("inne dni zostają bez zmian", wolne.filter((w) => w.dzien !== umowiona.dzien).every((w) => poWizycie.includes(w)));
sprawdz("wizyta o pół godziny później też blokuje", !bezWizyt(wolne, [{ ...umowiona, start: umowiona.start + 30 }]).some((w) => tenSam(w, umowiona)));
sprawdz("bez wizyt lista się nie zmienia", bezWizyt(wolne, []).length === wolne.length);
const zapis = (t: Termin) => `${t.dzien} ${godzina(t.start)}`;
const pozniej = wolne.find((w) => minutyMiedzy(teraz, w) > 3 * 1440)!;

type Proba = { reply: string; stage?: string; terminy?: unknown; podpowiedzi?: string[]; lead?: Partial<Lead> };
function odpowiedz(pisze: string[], model: Proba, termin: Termin | null = null, tryb: "ai" | "przykladowy" = "ai", znany = PUSTY_LEAD) {
  const wiadomosci = pisze.flatMap((content, i): Wiadomosc[] => [
    ...(i ? [{ role: "assistant" as const, content: "Dalej?" }] : []),
    { role: "user", content },
  ]);
  const m = odpowiedzModeluSchema.parse({ lead: {}, stage: "rozmowa", ...model });
  return zastosujZasady({ model: m, wiadomosci, lead: znany, pilnosc: null, termin, tryb, wolne, teraz });
}

// Godziny tylko z kalendarza.
const [a, b] = wolne.slice(4);
let o = odpowiedz(["Boli mnie ząb, co macie wolnego?"], { reply: "Te godziny są wolne.", terminy: [zapis(a), "2027-01-14 03:15", "2030-01-01 9:00", zapis(b)] });
sprawdz("zostają tylko wolne", o.terminy.length === 2 && tenSam(o.terminy[0], a) && tenSam(o.terminy[1], b), o);
o = odpowiedz(["Boli mnie ząb"], { reply: "Te godziny są wolne.", terminy: wolne.slice(0, 9).map(zapis) });
sprawdz("najwyżej trzy", o.terminy.length === 3);
sprawdz("zero wiodące w godzinie", odpowiedz(["x"], { reply: "Są wolne.", terminy: wolne.filter((w) => w.start < 600).slice(0, 1).map((w) => `${w.dzien} 0${godzina(w.start)}`) }).terminy.length === 1);
for (const terminy of [null, undefined, "jutro", [1, 2], {}]) {
  sprawdz("zły zapis godzin nie psuje rozmowy", odpowiedz(["x"], { reply: "Od kiedy boli?", terminy }).reply === "Od kiedy boli?", terminy);
}
for (const reply of ["W środę o 3:15 jest wolne.", "Zapraszam o 13:07.", "Może jutro o 9?", "Może o 18.45?", "Wolne jest od 10:00 do 11:00."]) {
  o = odpowiedz(["Czy macie coś w sobotę?"], { reply });
  sprawdz(`zmyślona godzina znika: ${reply}`, !o.reply.includes(reply) && o.terminy.length === 3 && o.terminy.every((t) => wolne.some((w) => tenSam(w, t))), o);
}
sprawdz("zamiast zmyślonej godziny jest prośba pacjenta", dzienTygodnia(odpowiedz(["Czy macie coś w sobotę?"], { reply: "Jest 7:10." }).terminy[0].dzien) === 6);
for (const reply of [
  "Klinika jest otwarta w tygodniu 8:00-20:00, a w sobotę 9:00-14:00.", "Jak mocno boli w skali od 0 do 10?",
  "Ból 8 na 10 to dużo. Czy jest gorączka?", "Konsultacja kosztuje 200 zł, a implant od 6500 zł.", "Chodzi o 2 zęby czy o jeden?",
]) sprawdz(`zwykła odpowiedź zostaje: ${reply}`, odpowiedz(["x"], { reply }).reply === reply);
sprawdz("wskazana godzina może być w tekście", odpowiedz(["x"], { reply: `Wolne o ${godzina(a.start)}.`, terminy: [zapis(a)] }).reply.startsWith("Wolne"));
sprawdz("podpowiedź z godziną odpada", odpowiedz(["x"], { reply: "Od kiedy?", podpowiedzi: ["Od wczoraj", "Jutro o 14:20"] }).podpowiedzi.join() === "Od wczoraj");

// Godzina wybrana wcześniej.
o = odpowiedz(["Boli mnie ząb", "8"], { reply: "Rozumiem. Kiedy pasuje Ci wizyta?", podpowiedzi: ["Jutro"] }, pozniej);
sprawdz("nie pyta o wybraną godzinę", o.stage === "termin" && !pytaOTermin(o.reply) && !o.podpowiedzi.length && !o.terminy.length, o);
o = odpowiedz(["Boli mnie ząb"], { reply: "Kiedy pasuje Ci wizyta?" }, pozniej);
sprawdz("pyta przynajmniej raz", o.stage === "rozmowa" && o.reply.includes("?") && !pytaOTermin(o.reply) && o.podpowiedzi.length > 0, o);
sprawdz("koniec bez żadnego pytania", odpowiedz(["Boli mnie ząb"], { reply: "Gotowe.", stage: "termin" }, pozniej).stage === "rozmowa");
for (const n of [1, 2, 3, 4, 5]) {
  const etap = odpowiedz(Array(n).fill("odpowiedź"), { reply: "A od kiedy boli?" }, pozniej).stage;
  sprawdz(`po ${n - 1} odpowiedziach etap ${etap}`, etap === (n > 3 ? "termin" : "rozmowa"));
  sprawdz("bez wybranej godziny pytań może być więcej", odpowiedz(Array(n).fill("odpowiedź"), { reply: "A od kiedy boli?" }).stage === "rozmowa");
}
o = odpowiedz(["a", "b", "c", "Ile kosztuje konsultacja?"], { reply: "Konsultacja kosztuje 200 zł. Kiedy pasuje Ci wizyta?" }, pozniej);
sprawdz("odpowiedź na pytanie pacjenta nie ginie", o.stage === "rozmowa" && o.reply === "Konsultacja kosztuje 200 zł." && o.podpowiedzi.length === 1, o);
sprawdz("model nie zmienia wybranej godziny", odpowiedz(["x"], { reply: "Od kiedy?", lead: { preferowanyTermin: "kiedyś" } }, pozniej).lead.preferowanyTermin === opisTerminu(pozniej));
o = odpowiedz(["a", "b", "c", "Puchnie mi szyja i ciężko mi się oddycha"], { reply: "Kiedy pasuje Ci wizyta?", terminy: [zapis(a)] }, pozniej);
sprawdz("alarm jest ważniejszy", o.stage === "alarm" && o.reply.includes("112") && !o.terminy.length, o);

// Wcześniejsza godzina przy silnym bólu.
const bol = (nasilenie: number | null, termin: Termin | null, pilnosc: "pilne" | "wkrotce" = "pilne") =>
  wczesniejszyTermin({ lead: { ...PUSTY_LEAD, temat: "bol", nasilenie }, pilnosc, termin }, wolne, teraz);
for (const n of [7, 8, 10]) sprawdz(`ból ${n}: najwcześniejsza wolna`, tenSam(bol(n, pozniej), wolne[0]));
for (const n of [0, 4, 6]) sprawdz(`ból ${n}: bez propozycji`, bol(n, pozniej) === null);
sprawdz("bardzo silny ból opisany słowami", tenSam(bol(null, pozniej), wolne[0]) && bol(null, pozniej, "wkrotce") === null);
sprawdz("bez wybranej godziny", bol(9, null) === null);
sprawdz("najwcześniejsza już wybrana", bol(9, wolne[0]) === null);
sprawdz("dokładnie doba to jeszcze nie dalej", bol(9, { dzien: dodajDni(teraz.dzien, 1), start: teraz.start }) === null);
sprawdz("minuta ponad dobę", bol(9, { dzien: dodajDni(teraz.dzien, 1), start: teraz.start + 1 }) !== null);

console.log(`Zasady: ${ile - bledy} z ${ile} sprawdzeń OK`);
process.exit(bledy ? 1 : 0);
