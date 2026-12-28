import type { Zuzycie } from "../src/lib/model.ts";

/** Dolary za milion tokenów gpt-6-luna w zwykłym trybie. Flex kosztuje połowę. Stan na 28 grudnia 2026. */
const CENNIK = { wejscie: 0.1, zPamieci: 0.01, doPamieci: 0.125, wyjscie: 0.5 };

/** Koszt jednego zapytania w centach. Zapis do pamięci podręcznej zastępuje zwykłą cenę wejścia, a nie dolicza się do niej. */
export const koszt = (z: Zuzycie, flex = z.flex) =>
  (((z.wejscie - z.zPamieci - z.doPamieci) * CENNIK.wejscie + z.zPamieci * CENNIK.zPamieci + z.doPamieci * CENNIK.doPamieci + z.wyjscie * CENNIK.wyjscie) / 1e4) *
  (flex ? 0.5 : 1);
export const centy = (c: number) => `${c.toFixed(4).replace(".", ",")} centa`;

export const opisZuzycia = (z: Zuzycie) =>
  `wejście ${z.wejscie}, cached_tokens ${z.zPamieci}, cache_write_tokens ${z.doPamieci}, wyjście ${z.wyjscie}, ${(z.ms / 1000).toFixed(1)} s, ${z.flex ? "flex" : "zwykły"}, ${centy(koszt(z))}`;
