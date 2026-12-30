"use client";

import { useId, useState } from "react";
import { dzienMiesiaca, godzina, nazwaDnia, opisTerminu } from "@/lib/kalendarz";
import { odpowiedzJakoDentysta, useRozmowa } from "@/lib/magazyn";
import { cytatySpoza, opisGranicy } from "@/lib/opis";
import { LIMIT_ZNAKOW, type Prosba } from "@/lib/schemat";
import { kiedy, kiedyDokladnie } from "@/lib/teksty";

const NA_WIZYCIE = "Omówimy to na wizycie, zanim cokolwiek zrobimy.";

/** Prośba, na którą odpowiada człowiek. Istnieje tylko w panelu, pacjent widzi samą odpowiedź. */
export function ProsbaDoDentysty({ prosba }: { prosba: Prosba }) {
  const { pola: { email }, notatka } = useRozmowa();
  const [tekst, setTekst] = useState("");
  const [przyjmuje, setPrzyjmuje] = useState(false);
  const pole = useId();
  const { granica, typ, propozycje, powod, pytanie, minuty, wczesniejNiz } = prosba;
  const tresc = typ === "pytanie" ? pytanie : powod || pytanie;
  const odpowiedz = (o: Parameters<typeof odpowiedzJakoDentysta>[1]) => odpowiedzJakoDentysta(prosba.id, o);

  return (
    <section aria-label="Prośba do dentysty" data-prosba className="animate-wejscie rounded bg-akcent p-4 text-tlo sm:p-5">
      <h2 className="flex items-center gap-2.5 text-lg leading-tight font-medium tracking-tight">
        <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-[4px] bg-alarm text-na-alarmie text-sm leading-none">
          !
        </span>
        {wczesniejNiz ? "Pacjent pyta o wcześniejszą godzinę" : typ === "termin" ? "Pacjent prosi o wejście poza grafikiem" : "Pacjent pyta dentystę"}
      </h2>
      <p className="mt-3 text-lg leading-snug break-words">{tresc}</p>
      <p className="mt-1.5 text-sm text-mgla">
        {wczesniejNiz && `Najbliższa wolna jest ${kiedyDokladnie(wczesniejNiz)}. `}
        {granica && `${opisGranicy(granica)}: ${nazwaDnia(granica.dzien)}, ${dzienMiesiaca(granica.dzien)}. `}
        {typ === "termin" && `Potrzeba około ${minuty} minut.`}
        {cytatySpoza(tresc, notatka.wazne).map((c) => ` ${c}.`)}
      </p>

      <p className="mt-1.5 text-sm break-words text-mgla">Kontakt: {email}</p>

      <p className="mt-4 text-sm text-mgla">
        {przyjmuje ? `O której znajdzie się czas ${kiedy(propozycje[0].dzien)}?` : wczesniejNiz ? "Odpowiedź od razu trafi do pacjenta:" : typ === "termin" ? "Zgoda od razu potwierdzi pacjentowi wizytę:" : "Odpowiedź od razu trafi do pacjenta:"}
      </p>
      {typ === "termin" ? (
        <div className="mt-2 grid gap-1.5">
          {wczesniejNiz && !przyjmuje && (
            <button type="button" onClick={() => setPrzyjmuje(true)} className="odpowiedz-dentysty">
              Tak, przyjmę wcześniej
            </button>
          )}
          {przyjmuje && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1.5">
              {propozycje.map((t) => (
                <button key={t.start} type="button" aria-label={`Przyjmę ${kiedyDokladnie(t)}`} onClick={() => odpowiedz({ termin: t })} className="odpowiedz-dentysty justify-center tabular-nums">
                  {godzina(t.start)}
                </button>
              ))}
            </div>
          )}
          {!wczesniejNiz && propozycje.map((t) => (
            <button key={opisTerminu(t)} type="button" onClick={() => odpowiedz({ termin: t })} className="odpowiedz-dentysty">
              Przyjmę {kiedyDokladnie(t)}
            </button>
          ))}
          <button type="button" onClick={() => odpowiedz("odmowa")} className="odpowiedz-dentysty odpowiedz-dentysty-cicha">
            Nie dam rady
          </button>
        </div>
      ) : (
        <form
          className="mt-2 grid gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (tekst.trim()) odpowiedz({ tekst });
          }}
        >
          <label htmlFor={pole} className="sr-only">
            Odpowiedź dentysty
          </label>
          <textarea
            id={pole}
            rows={2}
            value={tekst}
            maxLength={LIMIT_ZNAKOW}
            onChange={(e) => setTekst(e.target.value)}
            placeholder="Napisz odpowiedź"
            className="field-sizing-content max-h-40 w-full resize-none rounded bg-tlo px-4 py-3 text-tekst outline-offset-2 outline-tlo placeholder:text-cichy focus:outline-2"
          />
          <div className="grid gap-1.5 sm:grid-cols-[1fr_auto]">
            <button type="button" onClick={() => odpowiedz({ tekst: NA_WIZYCIE })} className="odpowiedz-dentysty odpowiedz-dentysty-cicha">
              {NA_WIZYCIE}
            </button>
            <button type="submit" className="odpowiedz-dentysty justify-center">
              Odpowiedz
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
