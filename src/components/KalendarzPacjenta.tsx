"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { dzienMiesiaca, godzina, opisTerminu, OSTATNI_WIDOK, saWarunki, spelnia, tenSam, zajetePrzedzialy, type Przedzial, type Termin } from "@/lib/kalendarz";
import { godzinyDoKlikania, mojaWizyta, useRozmowa, wizytyZRozmowy, wybierzTermin } from "@/lib/magazyn";
import { zabKrotko } from "@/lib/opis";
import { przedzialWizyty } from "@/lib/przyklady";
import { numerWidoku, proponowaneWolne, useTerminarz, widokTygodnia } from "@/lib/terminarz";
import { przejdzDoRozmowy } from "./przejdz";
import { bezRuchu, ID_POTWIERDZENIA, lotDoGodziny, swieza } from "./przejscie";
import { miejsce, Siatka } from "./Siatka";

export function KalendarzPacjenta({ widoczny }: { widoczny: boolean }) {
  const stan = useRozmowa();
  const t = useTerminarz();
  const { termin, warunki } = stan;
  // Wizyty z wcześniejszych rozmów to tutaj zwykłe zajęte godziny. Z imieniem widzi je tylko dentysta.
  const wizyty = wizytyZRozmowy(stan);
  const minuty = t?.minuty ?? 60;
  const pasujace = proponowaneWolne(t, stan);
  const wizyta = mojaWizyta(stan);
  const klikalne = godzinyDoKlikania(stan);

  const wybrana: Przedzial | null = termin && { ...termin, koniec: termin.start + minuty };
  const kolejne: Przedzial[] = termin ? stan.kolejni.map((k) => ({ ...k.termin, koniec: k.termin.start + minuty })) : [];

  // Widok sam przechodzi do dni, w których coś się dzieje, dopóki ktoś nie przełączy go ręcznie.
  const cel = termin ?? pasujace[0] ?? wizyta?.termin ?? null;
  const klucz = cel ? `${cel.dzien}-${cel.start}` : "";
  const zapis = wizyta ? `${wizyta.id}-${wizyta.termin.dzien}-${wizyta.termin.start}` : "";
  const [reczny, setReczny] = useState({ klucz: "", nr: 0 });
  const nr = reczny.klucz === klucz ? reczny.nr : t && cel ? numerWidoku(t, cel.dzien) : 0;
  const widok = widokTygodnia(t, nr, [...wizyty.map(przedzialWizyty), ...(wybrana ? [wybrana] : []), ...kolejne]);
  const { dni } = widok;
  const widac = <T extends Termin>(lista: T[]) => lista.filter((x) => dni.includes(x.dzien));

  const calosc = useRef<HTMLDivElement>(null);
  const blok = useRef<HTMLDivElement>(null);
  const zapisany = useRef<HTMLDivElement>(null);
  const poprzedniZapis = useRef(zapis);

  // Kalendarz wjeżdża do rozmowy, a wolne godziny pojawiają się w nim dzień po dniu.
  useLayoutEffect(() => {
    if (!widoczny || !swieza() || bezRuchu()) return;
    calosc.current?.querySelectorAll<HTMLElement>(".godzina").forEach((g) => {
      const [kolumna, rzad] = [g.style.gridColumnStart, g.style.gridRowStart].map(Number);
      g.animate([{ opacity: 0, transform: "scale(0.86)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 480 + kolumna * 45 + rzad * 9, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" });
    });
  }, [widoczny]);

  // Wybrana godzina lekko rośnie, a po zapisie potwierdzenie z rozmowy zwija się i wskakuje w nią.
  useLayoutEffect(() => {
    const zapisano = zapis !== poprzedniZapis.current;
    poprzedniZapis.current = zapis;
    if (!klucz || !swieza() || bezRuchu()) return;
    const karta = document.getElementById(ID_POTWIERDZENIA);
    if (zapisano && zapisany.current && karta) return lotDoGodziny(zapisany.current, karta);
    blok.current?.animate([{ transform: "scale(0.8)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.3, 0.9, 0.2, 1)" });
  }, [klucz, zapis]);

  function wybierz(w: Termin) {
    wybierzTermin(w);
    // Następny krok jest w rozmowie, więc na telefonie wracamy do niej.
    if (window.matchMedia("(max-width: 1023px)").matches) przejdzDoRozmowy();
  }

  const pasuje = (w: Termin) => spelnia(warunki, w, minuty);
  const podpowiedz = klikalne && wizyta ? "Proszę wybrać nową godzinę. Zielone są wolne." : wizyta ? (wizyty.length > 1 ? "Umówione wizyty są zaznaczone na czarno." : "Umówiona wizyta jest zaznaczona na czarno.") : null;
  const zostaly = saWarunki(warunki) && !termin && !wizyta && t !== null && widac(t.wolne).some(pasuje);

  return (
    <div ref={calosc} className="kalendarz min-w-0 self-start px-3 pt-5 pb-5 text-tekst [--rzad:clamp(1.05rem,2svh,1.3rem)] sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pl-1 sm:pl-0">
          <h2 className="text-xl tracking-tight sm:text-2xl">Kalendarz dentysty</h2>
          <div className="flex items-baseline gap-4 text-sm">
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
              disabled={!t || nr >= OSTATNI_WIDOK - 1}
              onClick={() => setReczny({ klucz, nr: nr + 1 })}
            >
              Później
            </button>
          </div>
        </div>
        <p className="mt-1 min-h-12 pl-1 text-sm text-cichy sm:min-h-6 sm:pl-0">
          {dni.length > 0 && (podpowiedz ? podpowiedz : zostaly ? "Zostały tylko pasujące godziny." : `Od ${dzienMiesiaca(dni[0])}. Zielone godziny są wolne, reszta zajęta.`)}
        </p>

        <Siatka widok={widok} dzis={t?.teraz.dzien ?? null} className="mt-4 h-[calc(3.1rem+24*(var(--rzad)+2px))] [--rzad-min:0px]">
          {t &&
            zajetePrzedzialy(dni.filter((d) => t.dni.includes(d)), t.wolne, minuty).map((z) => (
              <span key={`${z.dzien}-${z.start}`} aria-hidden="true" style={miejsce(widok, z, z.koniec)} className="zajete" />
            ))}
          {t &&
            widac(t.wolne).map((w) => {
              const proponowana = pasujace.some((p) => tenSam(p, w));
              return (
                <button
                  key={`${w.dzien}-${w.start}`}
                  type="button"
                  disabled={!klikalne}
                  aria-label={`${opisTerminu(w)}${proponowana ? ", propozycja" : pasuje(w) ? "" : ", poza podaną porą"}`}
                  onClick={() => wybierz(w)}
                  style={miejsce(widok, w, w.start + minuty)}
                  className={`godzina ${proponowana ? "godzina-proponowana" : pasuje(w) ? "" : "godzina-poza"}`}
                >
                  {godzina(w.start)}
                </button>
              );
            })}
          {wizyty.filter((w) => dni.includes(w.termin.dzien)).map((w) => (
            <Moja key={w.id} blada={w.id === wizyta?.id && wybrana !== null} ref={w.id === wizyta?.id ? zapisany : undefined} styl={miejsce(widok, w.termin, w.termin.start + w.minuty)} opis={`Umówiona wizyta: ${[opisTerminu(w.termin), w.imie, w.notatka.zab].filter(Boolean).join(", ")}`}>
              <Podpis imie={w.imie.split(" ")[0] || godzina(w.termin.start)} zab={zabKrotko(w.notatka.zab)} jednaLinia={w.minuty <= 30} />
            </Moja>
          ))}
          {widac(kolejne).map((k) => (
            <Moja key={`kolejna-${k.start}`} styl={miejsce(widok, k, k.koniec)} opis={`Wybrana godzina: ${opisTerminu(k)}`}>
              <span className="font-medium tabular-nums">{godzina(k.start)}</span>
            </Moja>
          ))}
          {wybrana && dni.includes(wybrana.dzien) && (
            <Moja ref={blok} styl={miejsce(widok, wybrana, wybrana.koniec)} opis={`Wybrana godzina: ${opisTerminu(wybrana)}`}>
              <span className="font-medium tabular-nums">{godzina(wybrana.start)}</span>
            </Moja>
          )}
        </Siatka>
    </div>
  );
}

type MojaProps = { styl: React.CSSProperties; opis: string; /** Stara godzina, gdy wybrana jest już nowa. */ blada?: boolean; ref?: React.Ref<HTMLDivElement>; children: React.ReactNode };

const Moja = ({ styl, opis, blada, ref, children }: MojaProps) => (
  <div ref={ref} data-moja role="img" aria-label={opis} title={opis} style={styl} className={`@container z-10 min-h-0 min-w-0 origin-top-left overflow-hidden rounded-[3px] text-center text-xs transition-colors duration-300 ${blada ? "bg-kreska text-cichy line-through" : "bg-akcent text-tlo"}`}>
    <div className="flex h-full flex-col items-center justify-center px-0.5 leading-[1.15]">{children}</div>
  </div>
);

/** Imię i ząb, tyle ile się zmieści. Całość jest w panelu, więc w wąskiej kolumnie zostaje „górna 1” albo samo „1”. */
function Podpis({ imie, zab, jednaLinia }: { imie: string; zab: string | null; jednaLinia: boolean }) {
  const bezStrony = zab?.replace(/,? (?:prawa|lewa)/, "") ?? "";
  const [szeroko, wasko] = jednaLinia ? [bezStrony, zab?.match(/\d/)?.[0]] : [zab, bezStrony];
  return (
    <span className={`flex max-w-full items-center justify-center ${jednaLinia ? "gap-1 @max-[4.6rem]:text-[0.75rem]" : "flex-col"}`}>
      <span className="max-w-full min-w-0 truncate font-medium">{imie}</span>
      {zab && (
        <span className={`max-w-full truncate text-[0.75rem] tracking-[-0.01em] ${jednaLinia ? "shrink-0" : ""}`}>
          <span className="@max-[4.6rem]:hidden">{szeroko}</span>
          <span className="@min-[4.6rem]:hidden">{wasko}</span>
        </span>
      )}
    </span>
  );
}
