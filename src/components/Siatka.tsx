import type { CSSProperties, ReactNode } from "react";
import {
  DNI_W_WIDOKU, dzienMiesiaca, godzina, godzinyOtwarcia, nazwaDnia, OTWARCIE, skrotDnia, ZAMKNIECIE, type Termin,
} from "@/lib/kalendarz";

const PODZIALKA = 30;
const WIERSZE = (ZAMKNIECIE - OTWARCIE) / PODZIALKA;
const PODPISY = [8, 10, 12, 14, 16, 18].map((h) => h * 60);

const wiersz = (minuty: number) => (minuty - OTWARCIE) / PODZIALKA + 2;

/** Położenie bloku w siatce dni i godzin. */
export const miejsce = (dni: string[], t: Termin, koniec: number): CSSProperties => ({
  gridColumn: dni.indexOf(t.dzien) + 2,
  gridRow: `${wiersz(t.start)} / ${wiersz(koniec)}`,
});

type Props = { dni: string[]; dzis: string | null; className?: string; children: ReactNode };

/** Tydzień dentysty: kolumna to dzień, wiersz to pół godziny. Puste miejsce jest wolne. */
export function Siatka({ dni, dzis, className = "", children }: Props) {
  return (
    <div
      className={`grid gap-x-[3px] gap-y-0.5 sm:gap-x-1 ${className}`}
      style={{
        gridTemplateColumns: `2.7rem repeat(${DNI_W_WIDOKU}, minmax(0, 1fr))`,
        gridTemplateRows: `minmax(3.1rem, auto) repeat(${WIERSZE}, var(--rzad))`,
      }}
    >
      {dni.map((d, i) => (
        <p key={d} style={{ gridColumn: i + 2, gridRow: 1 }} className="leading-tight" title={`${nazwaDnia(d)}, ${dzienMiesiaca(d)}`}>
          <span className="block text-xs text-cichy">{d === dzis ? "dziś" : skrotDnia(d)}</span>
          <span className="text-xl font-medium tracking-tight tabular-nums">{Number(d.slice(8))}</span>
        </p>
      ))}
      {PODPISY.map((m) => (
        <span key={m} aria-hidden="true" style={{ gridColumn: 1, gridRow: wiersz(m) }} className="text-xs leading-none text-cichy tabular-nums">
          {godzina(m)}
        </span>
      ))}
      {dni.flatMap((d) => {
        const [od, dokad] = godzinyOtwarcia(d) ?? [OTWARCIE, OTWARCIE];
        return [
          od > OTWARCIE && <Nieczynne key={`${d}-przed`} krotko styl={miejsce(dni, { dzien: d, start: OTWARCIE }, od)} />,
          dokad < ZAMKNIECIE && <Nieczynne key={`${d}-po`} styl={miejsce(dni, { dzien: d, start: dokad }, ZAMKNIECIE)} />,
        ];
      })}
      {children}
    </div>
  );
}

/** Klinika jest zamknięta: bez kreskowania, żeby nie wyglądało jak zajęte. W wąskiej kolumnie napis stoi pionowo. */
const Nieczynne = ({ styl, krotko }: { styl: CSSProperties; krotko?: boolean }) => (
  <span aria-hidden="true" style={styl} className="@container grid min-w-0 place-items-center overflow-hidden text-xs leading-none text-cichy">
    <span className={krotko ? "@max-[4rem]:hidden" : "@max-[4rem]:[writing-mode:vertical-rl]"}>nieczynne</span>
  </span>
);
