"use client";

import { useEffect, useRef } from "react";
import { useRozmowa, widacKalendarz } from "@/lib/magazyn";
import { KalendarzPacjenta } from "./KalendarzPacjenta";
import { Rozmowa } from "./Rozmowa";

/** Obok formularza stoi najpierw napis, a z pierwszą odpowiedzią w to samo miejsce wjeżdża kalendarz. */
export function Umawianie() {
  const kalendarz = widacKalendarz(useRozmowa());
  const calosc = useRef<HTMLDivElement>(null);
  // Przejścia działają dopiero po wczytaniu, więc rozmowa sprzed odświeżenia nie odgrywa się od nowa.
  useEffect(() => {
    const raz = setTimeout(() => calosc.current?.setAttribute("data-ruch", ""), 400);
    return () => clearTimeout(raz);
  }, []);
  return (
    <section id="rozmowa" aria-label="Umawianie wizyty" className="relative z-20 scroll-mt-4 lg:scroll-mt-5">
      <div ref={calosc} className="szer umawianie" data-kalendarz={kalendarz || undefined}>
        <div className="umawianie-obok">
          <div className="umawianie-napis">
            <h2>Formularz, który&nbsp;odpisuje</h2>
            <p>Po wysłaniu zamienia się w&nbsp;rozmowę. AI dopyta o&nbsp;to, co ważne dla dentysty, i&nbsp;znajdzie wolną godzinę.</p>
            <p className="text-sm">Odpowiada prawdziwe AI, GPT‑6&nbsp;Luna od&nbsp;OpenAI</p>
          </div>
          <KalendarzPacjenta widoczny={kalendarz} />
        </div>
        <Rozmowa />
      </div>
    </section>
  );
}
