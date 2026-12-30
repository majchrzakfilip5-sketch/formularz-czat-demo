"use client";

import { cennikZaczyna, useRozmowa, zacznijOd } from "@/lib/magazyn";
import { RODZAJE, USLUGI } from "@/lib/uslugi";
import { przejdzDoRozmowy } from "./przejdz";

export function Cennik() {
  const wolno = cennikZaczyna(useRozmowa());

  function umow(zdanie: string) {
    zacznijOd(zdanie);
    przejdzDoRozmowy();
  }

  return (
    <section id="cennik" className="szer scroll-mt-4 pt-24 pb-24 md:pt-36 md:pb-40">
      <h2 className="text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] tracking-[-0.045em]">Usługi i&nbsp;ceny</h2>
      <ul className="mt-10 md:mt-16">
        {RODZAJE.map((r) => USLUGI[r]).map(({ nazwa, opis, cena, zdanie }) => (
          <li
            key={nazwa}
            className={`group relative -mx-3 grid grid-cols-[1fr_auto] items-baseline gap-x-5 rounded px-3 py-4 transition-colors duration-200 ${wolno ? "hover:bg-plat" : ""} md:-mx-5 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_9.5rem_5rem] md:gap-x-8 md:px-5 md:py-5`}
          >
            <h3 className="text-xl leading-tight tracking-[-0.02em] md:text-[2rem] md:tracking-[-0.03em]">{nazwa}</h3>
            <p className="text-base leading-snug text-cichy max-md:col-start-1 max-md:row-start-2 max-md:mt-1 md:text-lg">{opis}</p>
            <p className="text-right text-xl whitespace-nowrap tabular-nums max-md:col-start-2 max-md:row-start-1 md:text-[1.6rem] md:tracking-[-0.02em]">
              {cena}
            </p>
            {/* Przycisk obejmuje cały wiersz, więc można kliknąć w dowolnym miejscu. */}
            {wolno && (
              <button
                type="button"
                onClick={() => umow(zdanie)}
                aria-label={`Umów: ${nazwa}`}
                className="text-right font-medium text-akcent underline decoration-1 underline-offset-[0.3em] after:absolute after:inset-0 after:rounded group-hover:decoration-2 focus-visible:outline-none focus-visible:after:outline-2 max-md:col-start-2 max-md:row-start-2"
              >
                Umów
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <p className="text-cichy">Ceny przykładowe</p>
        {!wolno && (
          <p>
            Rozmowa już trwa.{" "}
            <button type="button" onClick={przejdzDoRozmowy} className="font-medium text-akcent underline decoration-1 underline-offset-[0.3em] hover:decoration-2">
              Wróć do rozmowy
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
