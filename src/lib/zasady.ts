import { czyAlarm, ODPOWIEDZ_ALARMU } from "./alarm.ts";
import { dopasujTerminy, godzina, minutyMiedzy, opisTerminu, tenSam, type Termin } from "./kalendarz.ts";
import { scalLead, type Lead, type OdpowiedzApi, type OdpowiedzModelu, type Pilnosc, type Wiadomosc } from "./schemat.ts";

const PO_ILU_TERMIN = 7;
/** Gdy godzina jest już wybrana, asystent zadaje od 1 do 3 pytań i przechodzi do kontaktu. */
const NAJWIECEJ_PYTAN = 3;
const SILNY_BOL = 7;
const DOBA = 24 * 60;

const PRZEJSCIE_DO_TERMINU = "Dziękuję, dentysta ma już najważniejsze informacje. Poniżej są wolne godziny.";
const PRZEJSCIE_DO_KONTAKTU = "Dziękuję, to wystarczy. Godzina jest już wybrana, zostały dane kontaktowe.";
const GODZINY_Z_KALENDARZA = "Sprawdzone w kalendarzu. Najbliżej tego są te wolne godziny.";
const PYTANIE_OGOLNE = {
  reply: "Zapisane. Czy dentysta powinien wiedzieć o czymś jeszcze, na przykład o alergii albo lęku przed wizytą?",
  podpowiedzi: ["Nie, to wszystko", "Mam alergię na lek", "Boję się dentysty"],
};

/** Zakres liczb dostaje łącznik, a myślnik w zdaniu przecinek. */
export function bezMyslnikow(tekst: string): string {
  return tekst
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
    .replace(/\s+[–—]\s*|[–—]\s+/g, ", ")
    .replace(/[–—]/g, "-")
    .replace(/^[,\s]+/, "");
}

const zdania = (tekst: string) => tekst.match(/[^.!?]+[.!?]*/g) ?? [];

const CHEC = "(?:pasuj|pasowa|odpowiada|możesz|mógł|mogł|chcesz|chciał|wolisz|woli|przyjść|umówić|dogodn|najlep|najwygod|wygodn)";
const O_TERMIN = [
  new RegExp(`(?<!od )(?<!\\p{L})kiedy(?!\\p{L}).*${CHEC}`, "iu"),
  new RegExp(`(?<!\\p{L})(?:jak\\p{L}*|któr\\p{L}*|ten|ta|taki|taka)\\s+(?:\\p{L}+\\s+)?(?:termin|dzień|dni|godzin|por[aęy]|tydzień|tygod)\\p{L}*.*${CHEC}`, "iu"),
  new RegExp(`(?<!\\p{L})o której.*${CHEC}`, "iu"),
  /(?:pasuje|pasowałb\p{L}*|pasowałoby|odpowiada) (?:ci|tobie)(?!\p{L})/iu,
  /(?:wolisz|wolał\p{L}*) (?:rano|przed|po |popołud|wiecz|wcześniej|później)/iu,
];

/** Czy w tekście pada pytanie o porę wizyty. "Od kiedy boli?" i "Kiedy była ostatnia wizyta?" to coś innego. */
export const pytaOTermin = (tekst: string): boolean =>
  zdania(tekst).some((z) => z.includes("?") && !/ostatni/i.test(z) && O_TERMIN.some((wzor) => wzor.test(z)));

const GODZINY_OTWARCIA = /(?<!\d)(?:8:00\s*(?:-|do|a)\s*20:00|9:00\s*(?:-|do|a)\s*14:00)(?!\d)/g;
const GODZINA = /(?<!\d)(\d{1,2}):(\d{2})(?!\d)|\bo (?:godzinie )?(\d{1,2})(?:\.(\d{2}))?(?![\d:]|\.\d|\s*(?:na|zł|lat)(?!\p{L}))/giu;

/** Czy tekst podaje godzinę spoza listy, czyli taką, której kod nie potwierdził jako wolnej. */
function obcaGodzina(tekst: string, dozwolone: Termin[]): boolean {
  return [...tekst.replace(GODZINY_OTWARCIA, "").matchAll(GODZINA)].some(([, h, m, sama, minuty]) => {
    // Samo "o 2" to częściej liczba niż pora, więc bez minut liczą się tylko godziny pracy kliniki.
    if (sama && !minuty && (Number(sama) < 8 || Number(sama) > 20)) return false;
    const start = Number(h ?? sama) * 60 + Number(m ?? minuty ?? 0);
    return !dozwolone.some((t) => t.start === start);
  });
}

type Sprawa = { lead: Lead; pilnosc: Pilnosc | null; termin: Termin | null };

/** Przy silnym bólu i godzinie dalszej niż doba: najbliższa wolna. To tylko propozycja, wybór pacjenta zostaje. */
export function wczesniejszyTermin({ lead, pilnosc, termin }: Sprawa, wolne: Termin[], teraz: Termin): Termin | null {
  const silny = lead.nasilenie === null ? lead.temat === "bol" && pilnosc === "pilne" : lead.nasilenie >= SILNY_BOL;
  if (!silny || !termin || minutyMiedzy(teraz, termin) <= DOBA) return null;
  const pierwszy = wolne[0];
  return pierwszy && minutyMiedzy(pierwszy, termin) > 0 ? pierwszy : null;
}

type Wejscie = Sprawa & {
  /** null oznacza, że model nie odpowiedział. Dopuszczalne tylko przy alarmie. */
  model: OdpowiedzModelu | null;
  wiadomosci: Wiadomosc[];
  tryb: OdpowiedzApi["tryb"];
  wolne: Termin[];
  teraz: Termin;
};

/** Reguły serwera nakładane na każdą odpowiedź, z modelu i ze scenariusza. */
export function zastosujZasady({ model, wiadomosci, lead: znany, pilnosc, termin, tryb, wolne, teraz }: Wejscie): OdpowiedzApi {
  const odPacjenta = wiadomosci.filter((w) => w.role === "user");
  const ostatnia = odPacjenta.at(-1)?.content ?? "";
  const alarmTeraz = czyAlarm(ostatnia);
  const alarmWRozmowie = odPacjenta.some((w) => czyAlarm(w.content));

  const nowy = Object.fromEntries(
    Object.entries(model?.lead ?? {}).map(([k, v]) => [k, typeof v === "string" ? bezMyslnikow(v) : v]),
  ) as Partial<Lead>;
  const lead = scalLead(znany, { ...nowy, ...(termin && { preferowanyTermin: opisTerminu(termin) }) });

  let reply = bezMyslnikow(model?.reply ?? ODPOWIEDZ_ALARMU);
  let podpowiedzi = (model?.podpowiedzi ?? []).map(bezMyslnikow);
  let stage = model?.stage ?? "alarm";
  // Model tylko wskazuje pozycje z listy. Wszystko, czego na niej nie ma, odpada.
  let terminy = wolne
    .filter((w) => model?.terminy.includes(`${w.dzien} ${godzina(w.start)}`) && !tenSam(w, termin))
    .slice(0, 3);

  if (alarmTeraz) stage = "alarm";
  if (stage === "alarm" && !reply.includes("112")) {
    reply = ODPOWIEDZ_ALARMU;
    podpowiedzi = [];
  }

  if (termin && stage !== "alarm") {
    // Krok z kontaktem zasłania rozmowę, więc odpowiedź na pytanie pacjenta musi najpierw zostać na ekranie.
    const pacjentPyta = tryb === "ai" && ostatnia.includes("?");
    if (pytaOTermin(reply)) {
      reply = zdania(reply).filter((z) => !pytaOTermin(z)).join("").trim();
      podpowiedzi = [];
      stage = "termin";
    }
    if (odPacjenta.length > NAJWIECEJ_PYTAN) stage = "termin";
    if (stage === "termin") {
      if (pacjentPyta && reply) {
        stage = "rozmowa";
        if (!reply.includes("?")) podpowiedzi = ["To wszystko"];
      } else if (odPacjenta.length === 1) {
        stage = "rozmowa";
        ({ reply, podpowiedzi } = PYTANIE_OGOLNE);
      } else {
        reply = PRZEJSCIE_DO_KONTAKTU;
        terminy = [];
      }
    }
  }

  const komplet = lead.temat && lead.opis && lead.preferowanyTermin;
  if (!termin && !alarmTeraz && stage !== "termin" && odPacjenta.length >= PO_ILU_TERMIN && komplet) {
    stage = "termin";
    reply = PRZEJSCIE_DO_TERMINU;
  }

  const potwierdzone = termin ? [...terminy, termin] : terminy;
  if (stage !== "alarm" && obcaGodzina(reply, potwierdzone)) {
    reply = GODZINY_Z_KALENDARZA;
    terminy = dopasujTerminy(ostatnia, wolne.filter((w) => !tenSam(w, termin)), teraz.dzien);
  }
  if (stage === "alarm") terminy = [];
  // Godziny są przyciskami z kalendarza, nigdy zwykłą podpowiedzią.
  podpowiedzi = stage === "termin" || terminy.length ? [] : podpowiedzi.filter((p) => !obcaGodzina(p, []));

  return {
    reply,
    lead,
    pilnosc: alarmWRozmowie || stage === "alarm" ? "pilne" : (model?.pilnosc ?? pilnosc),
    podpowiedzi,
    terminy,
    stage,
    tryb,
  };
}
