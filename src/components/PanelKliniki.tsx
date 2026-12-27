"use client";

import { useRef, useState, ViewTransition } from "react";
import { DNI_W_WIDOKU, dzienMiesiaca, godzina, nazwaDnia, opisTerminu, OSTATNI_WIDOK, type Blok } from "@/lib/kalendarz";
import { useRozmowa } from "@/lib/magazyn";
import { notatka, polaNotatki } from "@/lib/opis";
import { jakoBlok, wizytyZRozmow, type Wizyta } from "@/lib/przyklady";
import { useTerminarz } from "@/lib/terminarz";
import { miejsce, Siatka } from "./Siatka";

const WLASNA = "wlasna";

export function PanelKliniki() {
  const stan = useRozmowa();
  const t = useTerminarz();
  const [wybraneId, setWybraneId] = useState<string | null>(null);
  const [reczny, setReczny] = useState<number | null>(null);
  const szczegoly = useRef<HTMLElement>(null);

  const przyklady = t ? wizytyZRozmow(t.teraz) : [];
  const wlasna: Wizyta | null =
    stan.kontakt && stan.termin
      ? { id: WLASNA, ...stan.kontakt, lead: stan.lead, pilnosc: stan.pilnosc, termin: stan.termin, rozmowa: stan.wiadomosci }
      : null;
  const zRozmow = wlasna ? [wlasna, ...przyklady] : przyklady;
  const wybrana = zRozmow.find((w) => w.id === wybraneId) ?? zRozmow[0];

  const nr = reczny ?? (t && wlasna ? Math.max(0, Math.floor(t.dni.indexOf(wlasna.termin.dzien) / DNI_W_WIDOKU)) : 0);
  const dni = t?.dni.slice(nr * DNI_W_WIDOKU, (nr + 1) * DNI_W_WIDOKU) ?? [];
  const bloki = [...(t?.zajete ?? []), ...(wlasna ? [jakoBlok(wlasna)] : [])]
    .filter((b) => dni.includes(b.dzien))
    .sort((a, b) => a.dzien.localeCompare(b.dzien) || a.start - b.start);

  function pokaz(id: string) {
    setWybraneId(id);
    const el = szczegoly.current;
    if (!el || window.matchMedia("(min-width: 1024px)").matches) return;
    const bezRuchu = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: bezRuchu ? "auto" : "smooth", block: "start" });
  }

  const zRozmowy = (b: Blok) => zRozmow.some((w) => w.id === b.id);

  return (
    <div className="mt-10 grid gap-x-14 gap-y-14 md:mt-14 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 max-lg:order-last">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl tracking-tight">{dni.length > 0 ? `Od ${dzienMiesiaca(dni[0])}` : "Kalendarz"}</h2>
          <div className="flex gap-5 text-sm">
            <button type="button" className="odnosnik py-1 disabled:text-cien disabled:no-underline" disabled={nr === 0} onClick={() => setReczny(nr - 1)}>
              Wcześniej
            </button>
            <button
              type="button"
              className="odnosnik py-1 disabled:text-cien disabled:no-underline"
              disabled={!t || nr === OSTATNI_WIDOK - 1}
              onClick={() => setReczny(nr + 1)}
            >
              Później
            </button>
          </div>
        </div>

        <ViewTransition name="kalendarz" share="kalendarz" default="none">
          <div className="hidden bg-tlo [--rzad:clamp(1.45rem,3svh,2rem)] md:block">
            <Siatka dni={dni} dzis={t?.teraz.dzien ?? null} className="min-h-[calc(3.1rem+24*(var(--rzad)+2px))]">
              {bloki.map((b) =>
                zRozmowy(b) ? (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={b.id === wybrana?.id}
                    onClick={() => pokaz(b.id)}
                    style={miejsce(dni, b, b.koniec)}
                    className={`min-w-0 overflow-hidden rounded-[3px] px-2 py-1 text-left text-xs leading-tight transition-colors duration-200 -outline-offset-2 ${
                      b.id === wybrana?.id ? "bg-akcent text-tlo" : "bg-propozycja text-akcent hover:bg-akcent hover:text-tlo"
                    }`}
                  >
                    <span className="block truncate font-medium">{b.imie}</span>
                    <span className="block truncate">{b.sprawa}</span>
                  </button>
                ) : (
                  <p
                    key={b.id}
                    style={miejsce(dni, b, b.koniec)}
                    className="min-w-0 overflow-hidden rounded-[3px] bg-plat px-2 py-1 text-xs leading-tight"
                  >
                    <span className="block truncate">{b.imie}</span>
                    {b.koniec - b.start > 30 && <span className="block truncate text-cichy">{b.sprawa}</span>}
                  </p>
                ),
              )}
            </Siatka>
          </div>
        </ViewTransition>

        <ol className="grid gap-8 md:hidden">
          {dni.map((d) => (
            <li key={d}>
              <h3 className="text-lg tracking-tight">
                {nazwaDnia(d)}, {dzienMiesiaca(d)}
              </h3>
              <ul className="mt-2 grid gap-1">
                {bloki
                  .filter((b) => b.dzien === d)
                  .map((b) => {
                    const tresc = (
                      <>
                        <span className="tabular-nums">{godzina(b.start)}</span>
                        <span className="min-w-0 truncate font-medium">{b.imie}</span>
                        <span className="truncate text-right text-sm">{b.sprawa}</span>
                      </>
                    );
                    const uklad = "grid w-full grid-cols-[3.2rem_1fr_auto] items-baseline gap-x-2 rounded px-3 py-2.5 text-left";
                    return (
                      <li key={b.id}>
                        {zRozmowy(b) ? (
                          <button
                            type="button"
                            aria-pressed={b.id === wybrana?.id}
                            onClick={() => pokaz(b.id)}
                            className={`${uklad} ${b.id === wybrana?.id ? "bg-akcent text-tlo" : "bg-propozycja text-akcent"}`}
                          >
                            {tresc}
                          </button>
                        ) : (
                          <p className={`${uklad} bg-plat text-cichy`}>{tresc}</p>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </li>
          ))}
        </ol>
      </div>

      <article ref={szczegoly} aria-live="polite" className="min-w-0 scroll-mt-6">
        {wybrana && <Szczegoly key={wybrana.id} wizyta={wybrana} />}
      </article>
    </div>
  );
}

function Szczegoly({ wizyta }: { wizyta: Wizyta }) {
  const pola = [{ nazwa: "Telefon", wartosc: wizyta.telefon }, ...polaNotatki(wizyta.lead, wizyta.pilnosc)];
  return (
    <div className="animate-wejscie">
      <h2 className="text-4xl break-words md:text-5xl">{wizyta.imie}</h2>
      <p className="mt-3 text-cichy">
        {opisTerminu(wizyta.termin)}
        <br />
        {wizyta.id === WLASNA ? "Twoja wizyta" : "Przykładowa wizyta"}
      </p>
      <p className="mt-7 text-2xl leading-snug font-medium tracking-tight break-words">{notatka(wizyta.lead).join(" ")}</p>
      <dl className="mt-7 grid gap-y-2.5 text-sm">
        {pola.map((p) => (
          <div key={p.nazwa} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4">
            <dt className="text-cichy">{p.nazwa}</dt>
            <dd
              className={`break-words ${
                p.wartosc === null ? "text-cichy" : p.nazwa === "Pilność" && p.wartosc === "pilne" ? "font-medium text-sygnal" : ""
              }`}
            >
              {p.wartosc ?? "nie podano"}
            </dd>
          </div>
        ))}
      </dl>
      <details className="mt-7">
        <summary className="odnosnik w-fit list-none py-2 font-medium [&::-webkit-details-marker]:hidden">Cała rozmowa</summary>
        <ol className="mt-3 grid gap-4">
          {wizyta.rozmowa.map((w, i) => (
            <li key={i} className={w.role === "user" ? "pl-10 font-medium" : "pr-6 text-cichy"}>
              <span className="sr-only">{w.role === "user" ? "Pacjent: " : "Asystent: "}</span>
              <p className="break-words whitespace-pre-wrap">{w.content}</p>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
