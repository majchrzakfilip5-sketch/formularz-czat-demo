"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { dzienMiesiaca, godzina, nachodza, nazwaDnia, opisTerminu, OSTATNI_WIDOK, type Blok, type Przedzial } from "@/lib/kalendarz";
import { obejrzane, useRozmowa } from "@/lib/magazyn";
import { nazwaWaznej, notatkaSlowami, polaNotatki } from "@/lib/opis";
import { czekajace } from "@/lib/prosby";
import { jakoBlok, podpis } from "@/lib/przyklady";
import type { Wizyta, WpisRozmowy } from "@/lib/schemat";
import { numerWidoku, useTerminarz, widokTygodnia } from "@/lib/terminarz";
import { ProsbaDoDentysty } from "./ProsbaDoDentysty";
import { miejsce, Siatka } from "./Siatka";

const KTO: Record<WpisRozmowy["role"], string> = {
  user: "Pacjent", prywatne: "Pacjent", assistant: "Asystent", dentysta: "Dentysta", zapis: "Kalendarz",
};

export function PanelKliniki() {
  const { wizyty, prosby, nowe: nieobejrzane } = useRozmowa();
  const t = useTerminarz();
  const [wybraneId, setWybraneId] = useState<string | null>(null);
  const [reczny, setReczny] = useState<number | null>(null);
  const szczegoly = useRef<HTMLElement>(null);

  useEffect(() => {
    if (nieobejrzane.length) obejrzane();
  }, [nieobejrzane.length]);

  const wlasne = wizyty.toReversed();
  const wybrana = wlasne.find((w) => w.id === wybraneId) ?? wlasne[0];

  const czekaja = czekajace(prosby);
  const odpowiedziane = czekaja.length === 0 && prosby.some((p) => p.stan !== "szkic");
  // Godziny poza grafikiem, o które prosi pacjent. Dentysta widzi, gdzie by wypadły, zanim się zgodzi.
  // Przy pytaniu o wcześniejszą godzinę wybiera ją sam, więc w kalendarzu nic by nie podpowiadało.
  const doDecyzji = czekaja.filter((p) => !p.wczesniejNiz).flatMap((p) => p.propozycje.map((g): Przedzial => ({ ...g, koniec: g.start + p.minuty })));

  const cel = doDecyzji[0] ?? czekaja[0]?.propozycje[0] ?? wlasne[0]?.termin;
  const nr = reczny ?? (t && cel ? numerWidoku(t, cel.dzien) : 0);
  const nowe = wlasne.map(jakoBlok);
  const widok = widokTygodnia(t, nr, [...nowe, ...doDecyzji]);
  const { dni } = widok;
  const bloki = [...(t?.zajete ?? []), ...nowe]
    .filter((b) => dni.includes(b.dzien))
    .sort((a, b) => a.dzien.localeCompare(b.dzien) || a.start - b.start);

  function pokaz(id: string) {
    setWybraneId(id);
    const el = szczegoly.current;
    if (!el || window.matchMedia("(min-width: 1024px)").matches) return;
    const bezRuchu = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: bezRuchu ? "auto" : "smooth", block: "start" });
  }

  // Wizyta między pacjentami stoi obok tej, na którą zachodzi, żeby było widać obie.
  const obok = (p: Przedzial) => ({ ...miejsce(widok, p, p.koniec), ...(t?.zajete.some((z) => nachodza(z, p)) ? { marginLeft: "50%" } : {}) });

  // Przykładowe wizyty tylko zajmują czas. Kliknąć można te, które ktoś naprawdę umówił na stronie.
  const zRozmowy = (b: Blok) => wlasne.some((w) => w.id === b.id);

  return (
    <div className="mt-8 grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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

          <div className="hidden bg-tlo [--rzad:clamp(1.45rem,3svh,2rem)] md:block">
            <Siatka widok={widok} dzis={t?.teraz.dzien ?? null} className="min-h-[calc(3.1rem+24*(var(--rzad)+2px))]">
              {bloki.map((b) =>
                zRozmowy(b) ? (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={b.id === wybrana?.id}
                    onClick={() => pokaz(b.id)}
                    style={obok(b)}
                    className={`z-10 min-w-0 animate-wejscie overflow-hidden rounded-[3px] bg-wolne px-2 py-1 text-left text-xs leading-tight text-na-wolnym transition-colors duration-200 hover:bg-akcent ${
                      b.id === wybrana?.id ? "outline-2 outline-offset-2 outline-akcent" : ""
                    }`}
                  >
                    <span className="block truncate font-medium">{b.imie}</span>
                    {b.koniec - b.start > 30 && <span className="block truncate">{b.sprawa}</span>}
                  </button>
                ) : (
                  <p
                    key={b.id}
                    style={{ ...miejsce(widok, b, b.koniec), ...(nowe.some((n) => nachodza(n, b)) ? { marginRight: "calc(50% + 3px)" } : {}) }}
                    className="min-w-0 overflow-hidden rounded-[3px] bg-plat px-2 py-1 text-xs leading-tight text-cichy"
                  >
                    <span className="block truncate">{b.imie}</span>
                    {b.koniec - b.start > 30 && <span className="block truncate">{b.sprawa}</span>}
                  </p>
                ),
              )}
              {doDecyzji
                .filter((g) => dni.includes(g.dzien))
                .map((g) => (
                  <p
                    key={`decyzja-${g.dzien}-${g.start}`}
                    style={obok(g)}
                    className="z-10 grid animate-wejscie place-items-center rounded-[3px] bg-tlo text-sm leading-none font-medium text-sygnal tabular-nums outline-2 -outline-offset-2 outline-sygnal"
                  >
                    {godzina(g.start)}?
                  </p>
                ))}
            </Siatka>
          </div>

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
                            className={`${uklad} bg-wolne text-na-wolnym ${b.id === wybrana?.id ? "outline-2 outline-offset-2 outline-akcent" : ""}`}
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

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-10">
        {(czekaja.length > 0 || odpowiedziane) && (
          <div aria-live="polite" className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {czekaja.map((p) => (
              <ProsbaDoDentysty key={p.id} prosba={p} />
            ))}
            {odpowiedziane && (
              <p className="animate-wejscie rounded bg-plat px-5 py-4 text-lg">
                {prosby.some((p) => p.stan === "przyjeta") ? "Pacjent dostał potwierdzenie." : "Pacjent dostał odpowiedź."}{" "}
                <Link href="/#rozmowa" className="odnosnik">
                  Zobacz, co widzi pacjent
                </Link>
              </p>
            )}
          </div>
        )}
        <article ref={szczegoly} aria-live="polite" className="min-w-0 scroll-mt-6">
          {wybrana ? (
            <Szczegoly key={wybrana.id} wizyta={wybrana} />
          ) : (
            t && (
              <div className="animate-wejscie">
                <h2 className="text-2xl md:text-3xl">Nowych wizyt jeszcze nie ma</h2>
                <p className="mt-3 max-w-[36ch] text-cichy">Wizyta umówiona na stronie kliniki pojawi się w kalendarzu na zielono, a tutaj notatka z rozmowy.</p>
                <p className="mt-5">
                  <Link href="/#rozmowa" className="odnosnik">
                    Przejdź do umawiania
                  </Link>
                </p>
              </div>
            )
          )}
        </article>
      </div>
    </div>
  );
}

function Szczegoly({ wizyta }: { wizyta: Wizyta }) {
  const { notatka, pilnosc, minuty } = wizyta;
  const pola = [
    { nazwa: "Telefon", wartosc: wizyta.telefon },
    { nazwa: "E-mail", wartosc: wizyta.imie ? (wizyta.email ?? null) : null },
    ...polaNotatki(notatka, pilnosc, minuty),
  ].filter((p) => p.wartosc);
  return (
    <div className="animate-wejscie">
      <h2 className={wizyta.imie ? "text-4xl break-words md:text-5xl" : "text-2xl break-words md:text-3xl"}>{podpis(wizyta)}</h2>
      <p className="mt-3 text-cichy">
        {opisTerminu(wizyta.termin)}
      </p>
      {notatka.wazne.length > 0 && (
        <dl className="mt-6 grid gap-3 rounded bg-alarm px-5 py-4 text-na-alarmie">
          {notatka.wazne.map((w) => (
            <div key={`${w.co}-${w.cytat}`}>
              <dt className="text-sm">{nazwaWaznej(w)}</dt>
              <dd className="text-xl leading-snug font-medium tracking-tight break-words">„{w.cytat}”</dd>
            </div>
          ))}
        </dl>
      )}
      <h3 className="mt-7 text-sm font-normal tracking-normal text-cichy">Notatka z rozmowy</h3>
      <p className="mt-1.5 text-2xl leading-snug font-medium tracking-tight break-words">{notatkaSlowami(notatka).join(" ")}</p>
      <dl className="mt-7 grid gap-y-2.5 text-sm">
        {pola.map((p) => (
          <div key={p.nazwa} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4">
            <dt className="text-cichy">{p.nazwa}</dt>
            <dd className={`break-words ${p.nazwa === "Pilność" && p.wartosc === "pilne" ? "font-medium text-sygnal" : ""}`}>{p.wartosc}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-7">
        <summary className="odnosnik w-fit list-none py-2 font-medium [&::-webkit-details-marker]:hidden">Cała rozmowa</summary>
        <ol className="mt-3 grid gap-4">
          {wizyta.rozmowa.map((w, i) => (
            <li key={i} className={w.role === "user" || w.role === "prywatne" ? "pl-10 font-medium" : "pr-6 text-cichy"}>
              <span className={w.role === "dentysta" ? "font-medium text-tekst" : "sr-only"}>{KTO[w.role]}: </span>
              <p className="break-words whitespace-pre-wrap">{w.content}</p>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
