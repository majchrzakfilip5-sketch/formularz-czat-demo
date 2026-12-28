import { pobierz } from "@/lib/magazyn";

/**
 * Zamiana formularza w rozmowę. Pole i przycisk przestawia CSS, bo to cały czas te same elementy.
 * Tutaj leci tylko to, co zmienia miejsce w dokumencie: wpisany tekst staje się wiadomością, a imię i numer nagłówkiem.
 */
const CZAS = 760;
const EASING = "cubic-bezier(0.3, 0, 0.15, 1)";

export const bezRuchu = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const czekaj = (ms: number) => new Promise<void>((r) => setTimeout(r, bezRuchu() ? 0 : ms));

/** Zmiana sprzed chwili. Po odświeżeniu strony rozmowa po prostu jest, bez odgrywania jej od nowa. */
export const swieza = () => Date.now() - pobierz().zmieniono < 1000;

type Poczatek = { x: number; y: number; w: number; px: number; tlo: string; kolor: string };
export type Poczatki = Record<"tekst" | "imie" | "numer", Poczatek>;

/** Miejsce, w którym w polu zaczyna się wpisany tekst. */
export function poczatekTekstu(pole: HTMLInputElement | HTMLTextAreaElement): Poczatek {
  const r = pole.getBoundingClientRect(), s = getComputedStyle(pole);
  const [px, lewy, gorny] = [s.fontSize, s.paddingLeft, s.paddingTop].map(parseFloat);
  // W zwykłym polu przeglądarka ustawia wiersz na środku, w dużym na górze.
  const wSrodku = pole.tagName === "INPUT" ? (r.height - gorny - px * 1.5) / 2 : 0;
  return { x: r.left + lewy, y: r.top + gorny + wSrodku, w: r.width - 2 * lewy, px, tlo: s.backgroundColor, kolor: s.color };
}

function przelec(el: HTMLElement, skad: Poczatek, od: Keyframe = {}) {
  const r = el.getBoundingClientRect(), s = getComputedStyle(el);
  const [px, lewy, gorny] = [s.fontSize, s.paddingLeft, s.paddingTop].map(parseFloat);
  const skala = skad.px / px;
  el.animate(
    [
      { transform: `translate(${skad.x - r.left - lewy * skala}px, ${skad.y - r.top - gorny * skala}px) scale(${skala})`, transformOrigin: "0 0", ...od },
      { transform: "none", transformOrigin: "0 0" },
    ],
    { duration: CZAS, easing: EASING, fill: "backwards" },
  );
}

export function zamienWRozmowe(czat: HTMLElement, skad: Poczatki) {
  const dymek = czat.querySelector<HTMLElement>("[data-pierwszy]");
  if (dymek) {
    // Ta sama szerokość w literach, dzięki czemu wiersze łamią się w dymku tam, gdzie w formularzu.
    const s = getComputedStyle(dymek);
    dymek.style.maxWidth = `min(100%, ${Math.ceil((skad.tekst.w * parseFloat(s.fontSize)) / skad.tekst.px + 2 * parseFloat(s.paddingLeft))}px)`;
    if (!bezRuchu()) przelec(dymek, skad.tekst, { backgroundColor: skad.tekst.tlo, color: skad.tekst.kolor });
  }
  if (bezRuchu()) return;
  const [imie, numer] = ["imie", "numer"].map((n) => czat.querySelector<HTMLElement>(`[data-leci="${n}"]`));
  if (imie) przelec(imie, skad.imie);
  if (numer) przelec(numer, skad.numer);
}

/** Po tym kalendarz poznaje, skąd leci wizyta po zapisaniu. */
export const ID_POTWIERDZENIA = "wizyta-zapisana";

/** Kopia potwierdzenia z rozmowy zwija się w blok i wskakuje na wybraną godzinę. Potwierdzenie w rozmowie zostaje. */
export function lotDoGodziny(blok: HTMLElement, karta: HTMLElement) {
  const opcje = { duration: 760, easing: "cubic-bezier(0.3, 0.9, 0.2, 1)" };
  const a = karta.getBoundingClientRect(), b = blok.getBoundingClientRect();
  if (bezRuchu() || !a.width || !b.width) return;
  const [sx, sy] = [a.width / b.width, a.height / b.height];
  blok.animate(
    [
      { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${sx}, ${sy})`, borderRadius: `${6 / sx}px / ${6 / sy}px` },
      { transform: "none", borderRadius: "3px" },
    ],
    opcje,
  );
  blok.firstElementChild?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: opcje.duration });

  const kopia = karta.cloneNode(true) as HTMLElement;
  kopia.setAttribute("aria-hidden", "true");
  kopia.removeAttribute("id");
  Object.assign(kopia.style, {
    position: "fixed", inset: "auto", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`,
    margin: "0", maxHeight: "none", zIndex: "40", pointerEvents: "none", transformOrigin: "0 0",
  });
  // W tym samym rodzicu, żeby kopia wyglądała dokładnie tak jak potwierdzenie.
  karta.after(kopia);
  // Zaokrąglenie animuje się tu tak samo jak w bloku. Bez niego przeglądarka liczy oba loty osobno i rozjeżdżają się o klatkę.
  const lot = kopia.animate(
    [
      { transform: "none", borderRadius: "6px" },
      { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${1 / sx}, ${1 / sy})`, borderRadius: `${3 * sx}px / ${3 * sy}px` },
    ],
    opcje,
  );
  kopia.animate([{ opacity: 1 }, { opacity: 0 }], { duration: opcje.duration * 0.45, fill: "forwards" });
  const sprzataj = () => kopia.remove();
  lot.finished.then(sprzataj, sprzataj);
  setTimeout(sprzataj, opcje.duration + 200);
}
