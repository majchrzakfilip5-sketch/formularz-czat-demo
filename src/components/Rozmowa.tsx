"use client";

import { useEffect, useRef, useState } from "react";
import { KOMUNIKAT_ALARMU } from "@/lib/alarm";
import { dzienMiesiaca, godzina, nazwaDnia, opisTerminu, type Termin } from "@/lib/kalendarz";
import {
  ileOdPacjenta, krokWizyty, odNowa, przejdzDoTerminu, sprobujPonownie, useRozmowa, wrocDoRozmowy, wybierzTermin, wyslij,
  zmienTermin,
} from "@/lib/magazyn";
import { zebrane } from "@/lib/opis";
import { LIMIT_WIADOMOSCI, LIMIT_ZNAKOW } from "@/lib/schemat";
import { propozycje, useTerminarz } from "@/lib/terminarz";
import { wczesniejszyTermin } from "@/lib/zasady";
import { Kontakt } from "./Kontakt";
import { Umowione } from "./Umowione";

const STARTOWE = ["Od wczoraj boli mnie ząb", "Chcę poprawić wygląd zębów", "Dawno nie było mnie u dentysty"];

const PUSTE_DANE = { imie: "", telefon: "" };

const PYTANIE = "text-[1.6rem] leading-[1.15] tracking-tight text-na-scenie md:text-4xl md:leading-[1.12]";

export function Rozmowa() {
  const stan = useRozmowa();
  const terminarz = useTerminarz();
  const { wiadomosci, czeka, blad, termin } = stan;
  const [tekst, setTekst] = useState("");
  const [dane, setDane] = useState(PUSTE_DANE);

  const sekcja = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const pole = useRef<HTMLTextAreaElement>(null);
  // Ustawiane dopiero po działaniu pacjenta, żeby odświeżenie strony nie ruszało fokusu ani widoku.
  const dziala = useRef(false);
  const dotyk = useRef(false);

  const trwa = wiadomosci.length > 0;
  const krok = krokWizyty(stan);
  const pasujace = propozycje(terminarz, stan);
  const wczesniej = krok === "kontakt" && terminarz ? wczesniejszyTermin(stan, terminarz.wolne, terminarz.teraz) : null;
  const postep = zebrane(stan.lead);
  const moznaWrocic = ileOdPacjenta(stan) < LIMIT_WIADOMOSCI;

  useEffect(() => {
    if (!trwa && krok !== "umowione") return;
    const el = lista.current;
    const bezRuchu = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = bezRuchu || !dziala.current ? "auto" : "smooth";
    el?.scrollTo({ top: el.scrollHeight, behavior });

    if (!dziala.current || czeka) return;
    // Po wyborze godziny widać ją od razu w kalendarzu obok, a na telefonie początek nowego kroku.
    if (krok === "kontakt" || krok === "umowione") {
      document.getElementById("rozmowa")?.scrollIntoView({ behavior, block: "start" });
      return;
    }
    // Najmniejszy możliwy ruch strony i tylko wtedy, gdy dół rozmowy wyszedł poza ekran.
    sekcja.current?.scrollIntoView({ behavior, block: "nearest" });
  }, [trwa, wiadomosci.length, czeka, blad, krok]);

  useEffect(() => {
    if (!dziala.current || czeka) return;
    const cel = sekcja.current?.querySelector<HTMLElement>("[data-fokus]") ?? pole.current;
    // Na ekranie dotykowym po kliknięciu podpowiedzi klawiatura zasłoniłaby kolejne podpowiedzi.
    if (dotyk.current && cel?.matches("input, textarea")) return;
    cel?.focus({ preventScroll: true });
  }, [czeka, krok, trwa]);

  /** Każde działanie pacjenta pozwala przesunąć fokus i widok do następnego kroku. */
  function dzialanie(co: () => void) {
    dziala.current = true;
    dotyk.current = window.matchMedia("(pointer: coarse)").matches;
    co();
  }

  function wyslijTekst(tresc: string, zPrzycisku: boolean) {
    dziala.current = true;
    dotyk.current = zPrzycisku && window.matchMedia("(pointer: coarse)").matches;
    if (!wyslij(tresc)) return;
    if (!zPrzycisku) setTekst("");
    if (!dotyk.current) pole.current?.focus({ preventScroll: true });
  }

  const odNowaPrzycisk = (
    <button
      type="button"
      className="odnosnik py-1"
      onClick={() =>
        dzialanie(() => {
          setTekst("");
          setDane(PUSTE_DANE);
          odNowa();
        })
      }
    >
      {krok === "umowione" ? "Umów kolejną wizytę" : "Zacznij od nowa"}
    </button>
  );

  if (krok === "umowione") {
    return (
      <div ref={sekcja} className="min-w-0 scroll-my-6 pt-10 lg:pt-6">
        <Umowione stan={stan} />
        <p className="mt-8 text-sm text-na-scenie-2">{odNowaPrzycisk}</p>
      </div>
    );
  }

  return (
    <div ref={sekcja} className="min-w-0 scroll-my-6 pt-10 lg:pt-6">
      {stan.alarm && (
        <p role="alert" className="mb-6 rounded bg-sygnal px-5 py-4 text-lg font-medium text-tlo">
          {KOMUNIKAT_ALARMU}
        </p>
      )}

      <div
        ref={lista}
        className={`relative -mr-3 overflow-y-auto overscroll-contain pr-3 [scrollbar-width:thin] ${
          krok === "kontakt" || (krok === "rozmowa" && !trwa) ? "" : "max-h-[min(36rem,calc(100svh-13rem))]"
        }`}
      >
        <label
          htmlFor="odpowiedz"
          className={`block origin-left font-medium transition-[font-size,color] duration-500 ease-miekko ${
            trwa ? "text-base tracking-normal text-na-scenie-2" : "pb-[0.18em] text-[clamp(2.25rem,4.9vw,4.75rem)] leading-none tracking-[-0.04em]"
          }`}
        >
          Co Cię sprowadza?
        </label>
        {!trwa && termin && (
          <p className="mt-4 animate-wejscie text-na-scenie-2">
            Wybrana godzina: {opisTerminu(termin)}.{" "}
            <button type="button" className="odnosnik" onClick={zmienTermin}>
              Usuń
            </button>
          </p>
        )}

        <div
          className={`grid transition-[grid-template-rows] duration-500 ease-miekko ${trwa ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        >
          <div className="min-h-0 overflow-hidden">
            <div role="log" aria-live="polite" aria-label="Rozmowa" className="font-medium">
              {(krok === "kontakt" ? [] : wiadomosci).map((w, i) => {
                const ostatnia = i === wiadomosci.length - 1;
                return w.role === "user" ? (
                  <p key={i} data-wiadomosc className="mt-5 ml-auto w-fit max-w-[82%] animate-wejscie break-words whitespace-pre-wrap">
                    <span className="sr-only">Ty: </span>
                    {w.content}
                  </p>
                ) : (
                  <p
                    key={i}
                    data-wiadomosc
                    className={`mt-5 max-w-[34ch] animate-wejscie break-words whitespace-pre-wrap transition-[font-size,color] duration-500 ease-miekko ${
                      ostatnia ? PYTANIE : "text-base leading-normal text-na-scenie-2"
                    }`}
                  >
                    <span className="sr-only">Asystent: </span>
                    {w.content}
                  </p>
                );
              })}
              {czeka && <p className="mt-5 animate-pisze text-na-scenie-2">Asystent pisze</p>}
              {blad && <p className={`mt-5 animate-wejscie ${PYTANIE}`}>Asystent chwilowo nie odpowiada</p>}
              {krok === "kontakt" && termin && (
                <>
                  <p className="mt-5 ml-auto w-fit max-w-[82%] animate-wejscie">
                    <span className="sr-only">Wybrana godzina: </span>
                    {opisTerminu(termin)}
                  </p>
                  {wczesniej && (
                    <div className="mt-5 grid animate-wejscie gap-3">
                      <p className="max-w-[44ch] text-na-scenie-2">
                        Przy takim bólu możesz przyjść wcześniej. Oto najbliższa wolna godzina, ale wybrana też może zostać.
                      </p>
                      <PrzyciskGodziny termin={wczesniej} wybierz={() => dzialanie(() => wybierzTermin(wczesniej))} />
                    </div>
                  )}
                  <p className={`mt-5 animate-wejscie ${PYTANIE}`}>Na kogo zapisać wizytę?</p>
                </>
              )}
            </div>

            {blad && (
              <div className="mt-6 grid animate-wejscie gap-2">
                <button type="button" className="odpowiedz" onClick={() => dzialanie(sprobujPonownie)}>
                  Spróbuj ponownie
                </button>
                <button type="button" className="odpowiedz" onClick={() => dzialanie(przejdzDoTerminu)}>
                  Wybierz godzinę bez rozmowy
                </button>
              </div>
            )}
            {krok === "rozmowa" && !czeka && !blad && (stan.podpowiedzi.length > 0 || pasujace.length > 0) && (
              <div className="mt-6 grid animate-wejscie gap-2">
                {pasujace.map((t) => (
                  <PrzyciskGodziny key={opisTerminu(t)} termin={t} wybierz={() => dzialanie(() => wybierzTermin(t))} />
                ))}
                {stan.podpowiedzi.map((p) => (
                  <button key={p} type="button" className="odpowiedz" onClick={() => wyslijTekst(p, true)}>
                    {p}
                  </button>
                ))}
              </div>
            )}
            {krok === "termin" && !blad && (
              <div className="mt-6 grid animate-wejscie gap-2">
                {pasujace.map((t, i) => (
                  <PrzyciskGodziny
                    key={opisTerminu(t)}
                    termin={t}
                    fokus={i === 0}
                    wybierz={() => dzialanie(() => wybierzTermin(t))}
                  />
                ))}
                <p className="mt-2 text-sm text-na-scenie-2">
                  Każdą inną wolną godzinę możesz kliknąć w kalendarzu.{" "}
                  {moznaWrocic && (
                    <button type="button" className="odnosnik" onClick={() => dzialanie(wrocDoRozmowy)}>
                      Wróć do rozmowy
                    </button>
                  )}
                </p>
              </div>
            )}
            {krok === "kontakt" && (
              <Kontakt dane={dane} ustaw={setDane} zmienGodzine={() => dzialanie(zmienTermin)} umow={dzialanie} />
            )}
          </div>
        </div>
      </div>

      {krok === "rozmowa" && (
        <form
          className={`flex gap-3 ${trwa ? "mt-6 items-end" : "mt-6 flex-col items-start gap-5 sm:flex-row sm:items-end md:mt-10"}`}
          onSubmit={(e) => {
            e.preventDefault();
            wyslijTekst(tekst, false);
          }}
        >
          <textarea
            ref={pole}
            id="odpowiedz"
            value={tekst}
            onChange={(e) => setTekst(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                wyslijTekst(tekst, false);
              }
            }}
            rows={1}
            maxLength={LIMIT_ZNAKOW}
            aria-label={trwa ? "Napisz odpowiedź" : undefined}
            placeholder={trwa ? "Napisz odpowiedź" : "Na przykład: od wczoraj boli mnie ząb"}
            className={`block max-h-40 w-full min-w-0 flex-1 resize-none border-b-2 border-linia bg-transparent pb-3 caret-na-scenie field-sizing-content outline-none transition-colors duration-200 placeholder:text-na-scenie-2 focus:border-na-scenie ${
              trwa ? "text-xl" : "text-xl md:text-2xl"
            }`}
          />
          <button type="submit" disabled={czeka} className="przycisk shrink-0">
            {trwa ? "Wyślij" : "Dalej"}
          </button>
        </form>
      )}

      {!trwa && (
        <>
          <p className="mt-10 text-na-scenie-2">Albo wybierz:</p>
          <div className="mt-3 grid gap-2">
            {STARTOWE.map((s) => (
              <button key={s} type="button" className="odpowiedz" onClick={() => wyslijTekst(s, true)}>
                {s}
              </button>
            ))}
          </div>
        </>
      )}

      {trwa && (
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 text-sm text-na-scenie-2">
          {odNowaPrzycisk}
          {postep.length > 0 && <p className="lg:hidden">Zebrane: {postep.join(", ")}</p>}
          {stan.przykladowy && <p>Tryb przykładowy</p>}
        </div>
      )}
    </div>
  );
}

/** Wolna godzina w rozmowie. Kliknięcie robi dokładnie to samo, co kliknięcie jej w kalendarzu. */
function PrzyciskGodziny({ termin, wybierz, fokus }: { termin: Termin; wybierz: () => void; fokus?: boolean }) {
  return (
    <button type="button" data-fokus={fokus || undefined} data-godzina className="odpowiedz" onClick={wybierz}>
      <span>
        {nazwaDnia(termin.dzien)}, {dzienMiesiaca(termin.dzien)}
      </span>
      <span className="text-2xl font-medium tracking-tight tabular-nums">{godzina(termin.start)}</span>
    </button>
  );
}
