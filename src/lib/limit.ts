/**
 * Hamulec na koszty: po przekroczeniu rozmowa działa dalej, tylko bez AI.
 * Liczniki są w pamięci jednego serwera, więc ostatecznym bezpiecznikiem jest konto OpenAI bez automatycznych doładowań.
 */
const GODZINA = 60 * 60 * 1000;
const NA_OSOBE = 60;
const NA_WSZYSTKICH = 600;

const uzycia = new Map<string, number[]>();

export function wolnoZapytacAi(kto: string, teraz = Date.now()): boolean {
  for (const [k, czasy] of uzycia) {
    const swieze = czasy.filter((t) => teraz - t < GODZINA);
    if (swieze.length) uzycia.set(k, swieze);
    else uzycia.delete(k);
  }
  const jego = uzycia.get(kto) ?? [];
  const razem = [...uzycia.values()].reduce((suma, c) => suma + c.length, 0);
  if (jego.length >= NA_OSOBE || razem >= NA_WSZYSTKICH) return false;
  uzycia.set(kto, [...jego, teraz]);
  return true;
}
