"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CZAS_WIZYTY, DNI_W_WIDOKU, dzienMiesiaca, godzina, opisTerminu, OSTATNI_WIDOK, tenSam, zajetePrzedzialy, type Termin } from "@/lib/kalendarz";
import { useRozmowa, wybierzTermin } from "@/lib/magazyn";
import { notatka } from "@/lib/opis";
import { NAZWY_TEMATOW } from "@/lib/schemat";
import { propozycje, useTerminarz } from "@/lib/terminarz";
import { przejdzDoRozmowy } from "./przejdz";
import { miejsce, Siatka } from "./Siatka";

export function KalendarzPacjenta() {
  const stan = useRozmowa();
  const t = useTerminarz();
  const { termin, kontakt, lead } = stan;
  const pasujace = propozycje(t, stan);

  // Widok sam przechodzi do dni z propozycją, dopóki ktoś nie przełączy go ręcznie.
  const cel = termin ?? pasujace[0] ?? null;
  const klucz = cel ? `${cel.dzien}-${cel.start}` : "";
  const [reczny, setReczny] = useState({ klucz: "", nr: 0 });
  const zCelu = t && cel ? Math.max(0, Math.floor(t.dni.indexOf(cel.dzien) / DNI_W_WIDOKU)) : 0;
  const nr = reczny.klucz === klucz ? reczny.nr : zCelu;
  const dni = t?.dni.slice(nr * DNI_W_WIDOKU, (nr + 1) * DNI_W_WIDOKU) ?? [];

  const zasobnik = useRef<HTMLDivElement>(null);
  const blok = useRef<HTMLDivElement>(null);
  const poprzedni = useRef<Termin | null | undefined>(undefined);

  // Notatka z rozmowy zwija się do bloku i wskakuje na swoje miejsce w tygodniu.
  useLayoutEffect(() => {
    const byl = poprzedni.current;
    poprzedni.current = termin;
    const el = blok.current;
    if (!el || !termin || byl === undefined || tenSam(byl, termin)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const b = el.getBoundingClientRect();
    const a = !byl && lead.opis ? zasobnik.current?.getBoundingClientRect() : undefined;
    const zNotatki = a && a.height > 20;
    const [sx, sy] = zNotatki ? [a.width / b.width, a.height / b.height] : [0.8, 0.8];
    const start = zNotatki
      ? `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${sx}, ${sy})`
      : `translate(${b.width * 0.1}px, ${b.height * 0.1}px) scale(${sx}, ${sy})`;
    const czas = zNotatki ? 760 : 320;
    const easing = "cubic-bezier(0.3, 0.9, 0.2, 1)";
    el.animate(
      [
        { transform: start, borderRadius: `${4 / sx}px / ${4 / sy}px` },
        { transform: "none", borderRadius: "3px" },
      ],
      { duration: czas, easing },
    );
    el.firstElementChild?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: czas });
  }, [termin, lead.opis]);

  function wybierz(w: Termin) {
    const odPoczatku = stan.wiadomosci.length === 0;
    wybierzTermin(w);
    // Godzina wybrana przed rozmową: następny krok to pytanie, więc na telefonie wracamy do niego.
    if (odPoczatku && window.matchMedia("(max-width: 1023px)").matches) przejdzDoRozmowy();
  }

  const widacNotatke = lead.opis !== null && !termin;

  return (
    <div className="rounded bg-tlo px-3 pt-5 pb-5 text-tekst [--rzad:clamp(0.95rem,2svh,1.3rem)] sm:p-6 lg:animate-arkusz">
      <div className="flex items-baseline justify-between gap-4 pl-1 sm:pl-0">
        <h2 className="text-xl tracking-tight sm:text-2xl">Kalendarz dentysty</h2>
        <div className="flex gap-4 text-sm">
          <button
            type="button"
            className="odnosnik py-1 disabled:text-cien disabled:no-underline"
            disabled={nr === 0}
            onClick={() => setReczny({ klucz, nr: nr - 1 })}
          >
            Wcześniej
          </button>
          <button
            type="button"
            className="odnosnik py-1 disabled:text-cien disabled:no-underline"
            disabled={!t || nr === OSTATNI_WIDOK - 1}
            onClick={() => setReczny({ klucz, nr: nr + 1 })}
          >
            Później
          </button>
        </div>
      </div>
      <p className="mt-1 min-h-6 pl-1 text-sm text-cichy sm:pl-0">
        {dni.length > 0 && `Od ${dzienMiesiaca(dni[0])}.${kontakt ? "" : " Zielone godziny są wolne."}`}
      </p>

      <div
        className={`grid transition-[grid-template-rows] duration-500 ease-miekko ${widacNotatke ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pt-4">
            <div
              ref={zasobnik}
              aria-live="polite"
              className={`rounded bg-akcent px-4 py-3 text-tlo transition-opacity duration-300 ${widacNotatke ? "" : "opacity-0 duration-0"}`}
            >
              {lead.opis !== null && (
                <>
                  <p className="font-medium">
                    {lead.temat && lead.temat !== "inne" ? `Nowa wizyta: ${NAZWY_TEMATOW[lead.temat]}` : "Nowa wizyta"}
                  </p>
                  <p className="text-sm break-words text-mgla">{notatka(lead).join(" ")}</p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <Siatka dni={dni} dzis={t?.teraz.dzien ?? null} className="mt-4 min-h-[calc(3.1rem+24*(var(--rzad)+2px))]">
        {t &&
          zajetePrzedzialy(dni, t.wolne).map((z) => (
            <span key={`${z.dzien}-${z.start}`} aria-hidden="true" style={miejsce(dni, z, z.koniec)} className="niedostepne">
              {z.koniec - z.start >= CZAS_WIZYTY && <span className="max-sm:hidden">zajęte</span>}
            </span>
          ))}
        {t?.wolne
          .filter((w) => dni.includes(w.dzien) && !tenSam(w, termin))
          .map((w) => (
            <button
              key={`${w.dzien}-${w.start}`}
              type="button"
              disabled={kontakt !== null}
              aria-label={opisTerminu(w)}
              onClick={() => wybierz(w)}
              style={miejsce(dni, w, w.start + CZAS_WIZYTY)}
              className={`rounded-[3px] text-xs leading-none font-medium tabular-nums transition-colors duration-200 -outline-offset-2 enabled:hover:bg-akcent enabled:hover:text-tlo disabled:bg-plat disabled:text-cien ${
                pasujace.some((p) => tenSam(p, w)) ? "bg-wolne-mocne text-tlo" : "bg-wolne text-na-wolnym"
              }`}
            >
              {godzina(w.start)}
            </button>
          ))}
        {termin && dni.includes(termin.dzien) && (
          <div
            ref={blok}
            style={miejsce(dni, termin, termin.start + CZAS_WIZYTY)}
            className="z-10 origin-top-left overflow-hidden rounded-[3px] bg-akcent text-center text-xs leading-tight text-tlo"
          >
            <p className="flex h-full flex-col justify-center">
              <span className="font-medium tabular-nums">{godzina(termin.start)}</span>
              <span className="truncate">{kontakt?.imie.split(" ")[0] ?? "Ty"}</span>
            </p>
          </div>
        )}
      </Siatka>
    </div>
  );
}
