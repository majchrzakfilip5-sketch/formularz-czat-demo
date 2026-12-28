/**
 * Klinika nie zna płci pacjenta, więc pisze bezosobowo: ani „Ty”, ani „Pan/Pani”.
 * Zwraca pierwsze słowo, które to łamie, albo null.
 */
const NIEWLASCIWE =
  /(?<!\p{L})(?:ty|ci|cię|ciebie|tobie|tobą|tw[oó][ij]\p{L}*|pan|pani|pani[ąe]|pan[aeu]m?|państw\p{L}*|\p{L}{2,}[aeiy]sz|\p{L}+ł[ea]ś|podaj|zostaw|mów|powiedz|zadzwoń|jedź|chwyć|opłucz|włóż|zagryź|trzymaj|czekaj|wkładaj|zacznij|spróbuj|wybierz|zobacz|sprawdź|kliknij|daj)(?!\p{L})/iu;

export const formaTy = (tekst: string) => tekst.match(NIEWLASCIWE)?.[0] ?? null;
