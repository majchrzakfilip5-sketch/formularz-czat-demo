import { bezRuchu } from "./przejscie";

/** Przewija do jedynej rozmowy na stronie i ustawia fokus w jej polu. */
export function przejdzDoRozmowy() {
  // Formularz mógł się właśnie zamienić w rozmowę, więc czekamy na nowy układ.
  requestAnimationFrame(() => {
    const sekcja = document.getElementById("rozmowa");
    if (!sekcja) return;
    // Na telefonie nad trwającą rozmową stoi jeszcze napis, więc celem jest sama rozmowa.
    (sekcja.querySelector(".czat-trwa") ?? sekcja).scrollIntoView({ behavior: bezRuchu() ? "auto" : "smooth", block: "start" });
    // Na ekranie dotykowym klawiatura zasłoniłaby rozmowę.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    sekcja.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
  });
}
