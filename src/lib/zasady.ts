import { czyAlarm, ODPOWIEDZ_ALARMU } from "./alarm.ts";
import { scalLead, type Lead, type OdpowiedzApi, type OdpowiedzModelu, type Pilnosc, type Wiadomosc } from "./schemat.ts";

const PO_ILU_TERMIN = 7;
const PRZEJSCIE_DO_TERMINU = "Dziękuję, dentysta ma już najważniejsze informacje. Poniżej są wolne godziny.";

/** Zakres liczb dostaje łącznik, a myślnik w zdaniu przecinek. */
export function bezMyslnikow(tekst: string): string {
  return tekst
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
    .replace(/\s+[–—]\s*|[–—]\s+/g, ", ")
    .replace(/[–—]/g, "-")
    .replace(/^[,\s]+/, "");
}

type Wejscie = {
  /** null oznacza, że model nie odpowiedział. Dopuszczalne tylko przy alarmie. */
  model: OdpowiedzModelu | null;
  wiadomosci: Wiadomosc[];
  lead: Lead;
  pilnosc: Pilnosc | null;
  tryb: OdpowiedzApi["tryb"];
};

/** Reguły serwera nakładane na każdą odpowiedź, z modelu i ze scenariusza. */
export function zastosujZasady({ model, wiadomosci, lead: znany, pilnosc, tryb }: Wejscie): OdpowiedzApi {
  const odPacjenta = wiadomosci.filter((w) => w.role === "user");
  const alarmTeraz = czyAlarm(odPacjenta.at(-1)?.content ?? "");
  const alarmWRozmowie = odPacjenta.some((w) => czyAlarm(w.content));

  const nowy = Object.fromEntries(
    Object.entries(model?.lead ?? {}).map(([k, v]) => [k, typeof v === "string" ? bezMyslnikow(v) : v]),
  ) as Partial<Lead>;
  const lead = scalLead(znany, nowy);

  let reply = bezMyslnikow(model?.reply ?? ODPOWIEDZ_ALARMU);
  let podpowiedzi = (model?.podpowiedzi ?? []).map(bezMyslnikow);
  let stage = model?.stage ?? "alarm";

  if (alarmTeraz) stage = "alarm";
  if (stage === "alarm" && !reply.includes("112")) {
    reply = ODPOWIEDZ_ALARMU;
    podpowiedzi = [];
  }

  const komplet = lead.temat && lead.opis && lead.preferowanyTermin;
  if (!alarmTeraz && stage !== "termin" && odPacjenta.length >= PO_ILU_TERMIN && komplet) {
    stage = "termin";
    reply = PRZEJSCIE_DO_TERMINU;
  }
  if (stage === "termin") podpowiedzi = [];

  return {
    reply,
    lead,
    pilnosc: alarmWRozmowie || stage === "alarm" ? "pilne" : (model?.pilnosc ?? pilnosc),
    podpowiedzi,
    stage,
    tryb,
  };
}
