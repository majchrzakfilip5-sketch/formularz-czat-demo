/** Przewija do jedynej rozmowy na stronie i ustawia fokus w jej polu. */
export function przejdzDoRozmowy() {
  const panel = document.getElementById("rozmowa");
  if (!panel) return;
  const bezRuchu = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.scrollIntoView({ behavior: bezRuchu ? "auto" : "smooth", block: "start" });
  // Na ekranie dotykowym klawiatura zasłoniłaby gotowe odpowiedzi.
  if (window.matchMedia("(pointer: coarse)").matches) return;
  panel.querySelector<HTMLElement>("[data-fokus], textarea, input")?.focus({ preventScroll: true });
}
