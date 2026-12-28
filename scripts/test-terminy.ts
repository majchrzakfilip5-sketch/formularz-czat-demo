/** Sprawdza kalendarz: święta, brak kolizji i dopasowanie terminów do słów pacjenta. */
import {
  CZAS_WIZYTY, dniOtwarte, dopasujGodziny, dzienTygodnia, dzienZTekstu, dodajDni, godzinyOtwarcia, grafik, miesciSie,
  minutyMiedzy, pozaGrafikiem, terazWWarszawie, warunkiZTekstu, wolneTerminy, zajetePrzedzialy, type Termin,
} from "../src/lib/kalendarz.ts";
import { wizytyPrzykladowe } from "../src/lib/przyklady.ts";

let bledy = 0;
let ile = 0;
function sprawdz(opis: string, ok: boolean, szczegoly = "") {
  ile++;
  if (ok) return;
  bledy++;
  console.log(`BŁĄD: ${opis}${szczegoly && `. ${szczegoly}`}`);
}

for (const [dzien, otwarte] of [
  ["2026-12-27", false], ["2027-01-01", false], ["2027-01-06", false], ["2027-03-29", false], ["2027-05-27", false],
  ["2026-04-06", false], ["2026-06-04", false], ["2026-12-28", true], ["2027-01-02", true],
] as const) {
  sprawdz(`${dzien} ${otwarte ? "otwarte" : "zamknięte"}`, (godzinyOtwarcia(dzien) !== null) === otwarte);
}
sprawdz("czas Warszawy", JSON.stringify(terazWWarszawie(new Date("2026-12-27T23:30:00Z"))) === '{"dzien":"2026-12-28","start":30}');

// Przez rok: terminy nie nachodzą na wizyty, nie są w przeszłości i zawsze jest z czego wybierać.
for (let i = 0; i < 365; i++) {
  const teraz: Termin = { dzien: dodajDni("2026-12-27", i), start: (i * 97) % 1440 };
  const dni = dniOtwarte(teraz, 6);
  const zajete = grafik(dni, wizytyPrzykladowe(teraz));
  const wolne = wolneTerminy(dni, zajete, teraz);
  const kolizja = wolne.some((w) => zajete.some((z) => z.dzien === w.dzien && w.start < z.koniec && z.start < w.start + CZAS_WIZYTY));
  const nakladka = zajete.some((a, x) => zajete.some((b, y) => x < y && a.dzien === b.dzien && a.start < b.koniec && b.start < a.koniec));
  const poza = [...wolne, ...zajete].some((w) => {
    const g = godzinyOtwarcia(w.dzien);
    return !g || w.start < g[0] || ("koniec" in w ? Number(w.koniec) : w.start + CZAS_WIZYTY) > g[1];
  });
  sprawdz(`${teraz.dzien}: bez kolizji`, !kolizja && !nakladka && !poza, JSON.stringify({ kolizja, nakladka, poza }));
  sprawdz(`${teraz.dzien}: nie w przeszłości`, wolne.every((w) => w.dzien > teraz.dzien || w.start > teraz.start));
  const imiona = dni.map((d) => zajete.filter((b) => b.dzien === d && b.id.startsWith(d)).map((b) => b.imie));
  sprawdz(`${teraz.dzien}: wolne w każdym kolejnym dniu`, dni.slice(1).every((d) => wolne.some((w) => w.dzien === d)));
  sprawdz(`${teraz.dzien}: imiona bez powtórzeń`, imiona.every((l) => new Set(l).size === l.length));
  sprawdz(`${teraz.dzien}: jest wybór`, wolne.length >= 6, `wolnych ${wolne.length}`);
}

// Dalsze tygodnie są luźniejsze, a gdy dzień się zbliża, wizyt tylko przybywa.
const luz = [0, 0, 0];
for (let i = 0; i < 365; i++) {
  const teraz: Termin = { dzien: dodajDni("2026-12-27", i), start: 0 };
  const dni = dniOtwarte(teraz, 18);
  const wolne = wolneTerminy(dni, grafik(dni, wizytyPrzykladowe(teraz)), teraz);
  const udzial = [0, 1, 2].map((nr) => {
    const widok = dni.slice(nr * 6, nr * 6 + 6);
    const otwarte = widok.reduce((suma, d) => suma + godzinyOtwarcia(d)![1] - godzinyOtwarcia(d)![0], 0);
    return (wolne.filter((w) => widok.includes(w.dzien)).length * CZAS_WIZYTY) / otwarte;
  });
  udzial.forEach((u, nr) => (luz[nr] += u / 365));
  sprawdz(`${teraz.dzien}: później jest luźniej`, udzial[1] > udzial[0] && udzial[2] > udzial[0], udzial.map((u) => u.toFixed(2)).join(" "));
  const jutro = grafik(dniOtwarte({ dzien: dodajDni(teraz.dzien, 1), start: 0 }, 18));
  const zniklo = grafik(dni).filter((b) => b.dzien > teraz.dzien && !jutro.some((j) => j.id === b.id));
  sprawdz(`${teraz.dzien}: żadna wizyta nie znika`, zniklo.length === 0, zniklo.map((b) => b.id).join(" "));
  const pokryte = [...wolne.map((w) => [w.start, w.start + CZAS_WIZYTY, w.dzien] as const), ...zajetePrzedzialy(dni, wolne).map((z) => [z.start, z.koniec, z.dzien] as const)];
  sprawdz(`${teraz.dzien}: wolne i zajęte wypełniają dzień`, dni.every((d) => {
    const [od, dokad] = godzinyOtwarcia(d)!;
    const dnia = pokryte.filter((p) => p[2] === d).sort((a, b) => a[0] - b[0]);
    return dnia[0][0] === od && dnia.at(-1)![1] === dokad && dnia.every((p, n) => n === 0 || p[0] === dnia[n - 1][1]);
  }));
}
console.log(`Średnio wolne: ${luz.map((l) => `${Math.round(l * 100)}%`).join(", ")} w kolejnych widokach`);

// Prośby pacjentów na tle dwunastu różnych śród. Zegar stoi na 10:00.
type Pasuje = (t: Termin, wzgledem: (ile: number) => string) => boolean;
const PROSBY: [string, Pasuje][] = [
  ["Jutro rano", (t, za) => t.dzien === za(1) && t.start < 720],
  ["pojutrze", (t, za) => t.dzien === za(2)],
  ["W tym tygodniu po 16", (t, za) => t.dzien <= za(4) && t.start >= 960],
  ["w przyszłym tygodniu", (t, za) => t.dzien >= za(5) && t.dzien <= za(11)],
  ["W sobotę rano", (t) => dzienTygodnia(t.dzien) === 6 && t.start < 720],
  ["wtorek lub czwartek po 17", (t) => [2, 4].includes(dzienTygodnia(t.dzien)) && t.start >= 1020],
  ["mogę w piątek po 16", (t) => dzienTygodnia(t.dzien) === 5 && t.start >= 960],
  ["Po południu, dowolny dzień", (t) => t.start >= 720],
  ["we środę przed 12", (t) => dzienTygodnia(t.dzien) === 3 && t.start + 60 <= 720],
  ["najlepiej o 9:00", (t) => Math.abs(t.start - 540) <= 90],
  ["wieczorem", (t) => t.start >= 990],
  ["za dwa tygodnie", (t, za) => t.dzien >= za(12) && t.dzien <= za(18)],
];
const trafione = new Map<string, number>();
let teraz: Termin = { dzien: "2027-01-13", start: 600 };
let wolne: Termin[] = [];
for (let tydzien = 0; tydzien < 12; tydzien++) {
  teraz = { dzien: dodajDni("2027-01-13", tydzien * 7), start: 600 };
  const dni = dniOtwarte(teraz, 18);
  wolne = wolneTerminy(dni, grafik(dni, wizytyPrzykladowe(teraz)), teraz);
  for (const [prosba, pasuje] of PROSBY) {
    const ok = (t: Termin) => pasuje(t, (ile) => dodajDni(teraz.dzien, ile));
    const mozliwych = Math.min(3, wolne.filter(ok).length);
    const { godziny: wynik, dokladnie } = dopasujGodziny(warunkiZTekstu(prosba, teraz.dzien), wolne);
    if (mozliwych) trafione.set(prosba, (trafione.get(prosba) ?? 0) + 1);
    sprawdz(`${teraz.dzien} "${prosba}"`, dokladnie === mozliwych > 0 && wynik.length === (mozliwych || 3) && wynik.filter(ok).length === mozliwych, JSON.stringify(wynik));
  }
}
for (const [prosba] of PROSBY) sprawdz(`"${prosba}" ma pokrycie w teście`, (trafione.get(prosba) ?? 0) >= 6, `${trafione.get(prosba)}`);
for (const prosba of [null, "", "Dowolny termin", "Jak najszybciej", "asdf"]) {
  sprawdz(`"${prosba}" daje 3 terminy`, dopasujGodziny(warunkiZTekstu(prosba, teraz.dzien), wolne).godziny.length === 3);
}
sprawdz("brak wolnych nie psuje dopasowania", dopasujGodziny(warunkiZTekstu("jutro", teraz.dzien), []).godziny.length === 0);
for (const prosba of ["po pracy, byle nie w piątek", "nie mogę w piątek, najlepiej po pracy"]) {
  const { godziny } = dopasujGodziny(warunkiZTekstu(prosba, teraz.dzien), wolne);
  sprawdz(`"${prosba}" omija piątek`, godziny.length > 0 && godziny.every((g) => dzienTygodnia(g.dzien) !== 5 && g.start >= 990), JSON.stringify(godziny));
}

// Każda długość wizyty mieści się w wolnym miejscu, a zajęte i wolne dalej wypełniają dzień.
for (const minuty of [30, 60, 90]) {
  for (let i = 0; i < 365; i++) {
    const chwila: Termin = { dzien: dodajDni("2026-12-27", i), start: (i * 97) % 1440 };
    const dni = dniOtwarte(chwila, 6);
    const zajete = grafik(dni, wizytyPrzykladowe(chwila));
    const lista = wolneTerminy(dni, zajete, chwila, minuty);
    sprawdz(`${chwila.dzien}, ${minuty} min: mieści się`, lista.every((w) => miesciSie(w, minuty, zajete)));
    const dalej = dniOtwarte(chwila, 18);
    const wszystkie = wolneTerminy(dalej, grafik(dalej, wizytyPrzykladowe(chwila)), chwila, minuty).length;
    sprawdz(`${chwila.dzien}, ${minuty} min: jest wybór`, wszystkie >= 6, `wolnych ${wszystkie}`);
    const pasy = [...lista.map((w) => ({ ...w, koniec: w.start + minuty })), ...zajetePrzedzialy(dni, lista, minuty)];
    sprawdz(`${chwila.dzien}, ${minuty} min: dzień wypełniony`, dni.every((d) => {
      const [od, dokad] = godzinyOtwarcia(d)!;
      const dnia = pasy.filter((p) => p.dzien === d).sort((a, b) => a.start - b.start);
      return dnia[0].start === od && dnia.at(-1)!.koniec === dokad && dnia.every((p, n) => n === 0 || p.start === dnia[n - 1].koniec);
    }));
  }
}
sprawdz("wizyta nie wystaje poza zamknięcie", !miesciSie({ dzien: "2027-01-02", start: 13 * 60 }, 90, []) && miesciSie({ dzien: "2027-01-02", start: 13 * 60 }, 60, []));

// Godziny poza grafikiem: zawsze poza godzinami otwarcia, przed ważnym dniem i z zapasem na dojazd.
for (let i = 0; i < 365; i++) {
  const chwila: Termin = { dzien: dodajDni("2026-12-27", i), start: (i * 97) % 1440 };
  for (const za of [null, 1, 2, 4, 7]) {
    const przed = za === null ? null : dodajDni(chwila.dzien, za);
    const lista = pozaGrafikiem(chwila, przed, 60, []);
    sprawdz(`${chwila.dzien}, za ${za} dni: poza grafikiem`, lista.length >= 1 && lista.length <= 2 && lista.every((g) => {
      const otwarte = godzinyOtwarcia(g.dzien);
      const poza = !otwarte || g.start >= otwarte[1] || g.start + 60 <= otwarte[0];
      return poza && minutyMiedzy(chwila, g) >= 120 && (!przed || g.dzien < przed || (g.dzien === przed && g.start === 420));
    }), JSON.stringify({ przed, lista }));
  }
}

for (const [zdanie, dzis, dzien] of [
  ["w niedzielę mam ślub", "2026-12-31", "2027-01-03"], ["w niedzielę mam ślub", "2027-01-03", "2027-01-10"],
  ["jutro mam ślub", "2026-12-31", "2027-01-01"], ["ślub za 3 dni", "2026-12-31", "2027-01-03"],
  ["w sobotę wesele", "2027-01-01", "2027-01-02"], ["za dwa tygodnie ślub", "2027-01-01", "2027-01-15"], ["mam ślub", "2027-01-01", null],
] as const) sprawdz(`${dzis}: "${zdanie}"`, dzienZTekstu(zdanie, dzis) === dzien, String(dzienZTekstu(zdanie, dzis)));

console.log(`Terminy: ${ile - bledy} z ${ile} sprawdzeń OK`);
process.exit(bledy ? 1 : 0);
