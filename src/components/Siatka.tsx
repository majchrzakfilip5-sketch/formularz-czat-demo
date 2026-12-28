import type { CSSProperties, ReactNode } from "react";
import { dzienMiesiaca, godzina, godzinyOtwarcia, nazwaDnia, OTWARCIE, skrotDnia, type Termin } from "@/lib/kalendarz";
import type { Widok } from "@/lib/terminarz";

const PODZIALKA = 30;
const CO_DWIE_GODZINY = 120;

const wiersz = (widok: Widok, minuty: number) => (minuty - widok.od) / PODZIALKA + 2;

/** Położenie bloku w siatce dni i godzin. */
export const miejsce = (widok: Widok, t: Termin, koniec: number): CSSProperties => ({
  gridColumn: widok.dni.indexOf(t.dzien) + 2,
  gridRow: `${wiersz(widok, t.start)} / ${wiersz(widok, koniec)}`,
});

type Props = { widok: Widok; dzis: string | null; className?: string; children: ReactNode };

/** Tydzień dentysty: kolumna to dzień, wiersz to pół godziny. Puste miejsce jest wolne. */
export function Siatka({ widok, dzis, className = "", children }: Props) {
  const { dni, od, dokad } = widok;
  const podpisy: number[] = [];
  for (let m = Math.ceil(od / CO_DWIE_GODZINY) * CO_DWIE_GODZINY; m < dokad; m += CO_DWIE_GODZINY) podpisy.push(m);
  return (
    <div
      data-siatka
      className={`grid gap-x-[3px] gap-y-0.5 sm:gap-x-1 ${className}`}
      style={{
        gridTemplateColumns: `2.7rem repeat(${Math.max(dni.length, 1)}, minmax(0, 1fr))`,
        gridTemplateRows: `minmax(3.1rem, auto) repeat(${(dokad - od) / PODZIALKA}, minmax(var(--rzad-min, var(--rzad)), 1fr))`,
      }}
    >
      {dni.map((d, i) => (
        <p key={d} style={{ gridColumn: i + 2, gridRow: 1 }} className="leading-tight" title={`${nazwaDnia(d)}, ${dzienMiesiaca(d)}`}>
          <span className="block text-xs text-cichy">{d === dzis ? "dziś" : skrotDnia(d)}</span>
          <span className="text-xl font-medium tracking-tight tabular-nums">{Number(d.slice(8))}</span>
        </p>
      ))}
      {podpisy.map((m) => (
        <span key={m} aria-hidden="true" style={{ gridColumn: 1, gridRow: wiersz(widok, m) }} className="text-xs leading-none text-cichy tabular-nums">
          {godzina(m)}
        </span>
      ))}
      {dni.flatMap((d) => {
        const [otwarcie, zamkniecie] = godzinyOtwarcia(d) ?? [od, od];
        return [
          otwarcie > od && <Nieczynne key={`${d}-przed`} krotko cicho={od < OTWARCIE} styl={miejsce(widok, { dzien: d, start: od }, otwarcie)} />,
          zamkniecie < dokad && (
            <Nieczynne key={`${d}-po`} cicho={dokad - zamkniecie < CO_DWIE_GODZINY} styl={miejsce(widok, { dzien: d, start: zamkniecie }, dokad)} />
          ),
        ];
      })}
      {children}
    </div>
  );
}

/** Klinika jest zamknięta: bez kreskowania, żeby nie wyglądało jak zajęte. W wąskiej kolumnie napis stoi pionowo. */
const Nieczynne = ({ styl, krotko, cicho }: { styl: CSSProperties; krotko?: boolean; cicho?: boolean }) => (
  <span aria-hidden="true" style={styl} className="@container grid min-w-0 place-items-center overflow-hidden text-xs leading-none text-cichy">
    {!cicho && <span className={krotko ? "@max-[4rem]:hidden" : "@max-[4rem]:[writing-mode:vertical-rl]"}>nieczynne</span>}
  </span>
);
