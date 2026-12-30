import { uprosc } from "./kalendarz.ts";

/** Czyta e-mail, telefon i imię z wiadomości na czacie. Dzieje się to w przeglądarce, żeby te dane nie szły do modelu. */
export type DaneZWiadomosci = {
  email: string | null;
  telefon: string | null;
  imie: string | null;
  /** To samo zdanie bez danych. Puste, gdy poza nimi nic w nim nie było. */
  reszta: string;
};

const ADRES = /[^\s@<>,;:]+@[^\s@<>,;:]+\.\p{L}{2,}/u;
const TELEFON = /(?:\+?\s?48[\s-]?)?(?<![\d+])\d{3}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/;

export const toAdres = (t: string) => new RegExp(`^${ADRES.source}$`, "u").test(t.trim());
/** Dziewięć cyfr, a z kierunkowym najwyżej piętnaście. */
export const toTelefon = (t: string) => /^\d{9,15}$/.test(t.replace(/[\s()+.-]/g, ""));

const WYPELNIACZE =
  /^(?:jestem|nazywam|sie|mam|na|imie|nazwisko|to|moj|moje|moja|tel|telefon|numer|nr|mail|e-mail|email|adres|i|a|oraz|prosze|zapisz|zapisac|dla|name|my|is|i'm|im|am|phone|number|and|it's|мене|звати|це|телефон|номер|і|та)$/;
/** Słowa, po których widać, że to odpowiedź albo zmiana zdania, a nie imię. */
const NIE_IMIE =
  /^(?:tak|nie|nic|no|ok\w*|dobr\w*|jasne|super|spoko|hej|halo|czesc|dzie\w*|moze|mog\w*|musz\w*|chc\w*|da|jest|jednak|inn\w*|zmie\w*|wol\w*|rano|wieczor\w*|jutro|pojutrze|dzis\w*|poniedzial\w*|wtor\w*|srod\w*|czwart\w*|piat\w*|sobot\w*|niedziel\w*|czekaj|chwil\w*|moment|stop|anuluj|odwola\w*|ile|co|jak|gdzie|kiedy|po|przed|o|w|we|z|za|czemu|dlaczego|pytan\w*|problem\w*|termin\w*|godzin\w*|wizyt\w*|cen\w*|koszt\w*|bol\w*|zab\w*|zeb\w*|dentyst\w*|(?:gorn|doln|lew|praw|przedni|tyln)(?:a|y|e|ej|ego|o)|jedynk\w*|dwojk\w*|trojk\w*|czwork\w*|piatk\w*|szostk\w*|siodemk\w*|osemk\w*|koron\w*|plomb\w*|implant\w*|przeglad\w*|kamien\w*|dziasl\w*|policz\w*|spuch\w*|test|asdf|lol|haha\w*|kurde|rezygn\w*|pozniej|wczesniej|yes|not|sure|thanks|thank|okay|later|cancel|why|what|how|when|can|так|ні|добре|дякую|коли|скільки)$/;

/** Częste imiona, żeby „kacper” małą literą było imieniem, a „spadaj bocie” albo „jesteś AI” już nie. */
const IMIONA = new Set(
  ("adam adrian agata agnieszka aleksander aleksandra alicja alina amelia andrzej aneta angelika ania anna antoni antonina arkadiusz artur asia barbara bartek bartosz basia beata blanka blazej bogdan bogumila bozena cezary cyprian czeslaw damian daniel danuta daria dariusz dawid dominik dominika dorota edward edyta ela elzbieta emilia eryk ewa ewelina fabian filip franciszek gabriel gabriela genowefa grazyna grzegorz halina hanna helena henryk hubert iga ignacy igor irena ireneusz iwona iza izabela jacek jadwiga jakub jan janina janusz jaroslaw jerzy joanna jola jolanta jozef julia julian justyna kacper kaja kamil kamila karol karolina kasia katarzyna kazimierz kinga klaudia konrad kornelia krystian krystyna krzysiek krzysztof kuba laura lena leon leszek lidia lucja lukasz maciej maciek magda magdalena maja maks malgorzata marcel marcin marek maria marian mariusz marta martyna marzena mateusz michal michalina mieczyslaw mikolaj milena miroslaw monika natalia nikodem nikola nina norbert ola olaf olga oliwia oliwier oskar patrycja patryk pawel piotr piotrek przemek przemyslaw radek radoslaw rafal renata robert roksana roman ryszard sandra sebastian slawomir stanislaw stas stefan sylwia szymon tadeusz teresa tomasz tomek tymon tymoteusz urszula wanda weronika wieslaw wiktor wiktoria wioletta witold wladyslaw wojciech wojtek zbigniew zenon zofia zosia zuzanna zygmunt " +
    "andrij bohdan dmytro halyna ihor iryna ivan kateryna larysa liudmyla maksym mariia mykola nadia nataliia oksana oleh oleksandr oleksandra olena petro serhii svitlana tetiana vasyl viktoriia volodymyr yulia yurii " +
    "alex alice david emma jack james jessica john kate kevin laura mark mary michael peter sarah thomas tom").split(" "),
);
const PRZEDSTAWIA = /\b(?:jestem|nazywam sie|mam na imie|imie(?: i nazwisko)?|my name is|i am|i.m|this is|мене звати)\b/;
/** Jedno nieznane słowo to za mało, bo „Spadaj” też zaczyna się wielką literą. Imię z nazwiskiem wielkimi literami wystarczy. */
const wygladaNaImie = (slowa: string[], tekst: string) => {
  const wielkie = slowa.every((s) => /^\p{Lu}\p{Ll}/u.test(s));
  return IMIONA.has(uprosc(slowa[0]).replace(/[.]$/, "")) || (wielkie && (slowa.length > 1 || PRZEDSTAWIA.test(uprosc(tekst)))) || /^\p{Script=Cyrillic}/u.test(slowa[0] ?? "");
};

const oczysc = (t: string) => t.replace(/\s+/g, " ").replace(/\s+([,.;])/g, "$1").replace(/^[\s,.;:-]+|[\s,;:-]+$/g, "").trim();
/** Zostają tylko słowa, które coś mówią: "mój numer to" bez numeru nie jest już wiadomością. */
const niesie = (t: string) => t.split(/\s+/).filter((s) => s && !WYPELNIACZE.test(uprosc(s).replace(/[.,:;]/g, ""))).length > 1;

/** Gdy imię jest już wpisane, za nowe uznajemy tylko imię z nazwiskiem wielkimi literami, żeby zwykłe zdanie go nie zastąpiło. */
const poprawiaImie = (slowa: string[]) => slowa.length > 1 && slowa.length <= 3 && slowa.every((s) => /^\p{Lu}/u.test(s));

export function odczytajDane(tekst: string, czekaNaImie: boolean | "poprawka"): DaneZWiadomosci {
  const email = tekst.match(ADRES)?.[0].replace(/\.$/, "") ?? null;
  const bezMaila = email ? tekst.replace(email, ",") : tekst;
  const telefon = bezMaila.match(TELEFON)?.[0].trim() ?? null;
  const bezNumeru = telefon ? bezMaila.replace(telefon, ",") : bezMaila;

  const [pierwsza = "", ...dalej] = bezNumeru.split(/[,;\n]+|\.\s/).map((c) => c.trim()).filter(Boolean);
  const slowa = pierwsza.split(/\s+/).filter((s) => s && !WYPELNIACZE.test(uprosc(s).replace(/[.:]/g, "")));
  const toImie =
    czekaNaImie && (czekaNaImie !== "poprawka" || poprawiaImie(slowa)) && slowa.length > 0 && slowa.length <= 4 && !tekst.includes("?") && (Boolean(telefon || email) || wygladaNaImie(slowa, pierwsza)) &&
    slowa.every((s, i) => {
      if (!/^\p{L}[\p{L}'’.-]*$/u.test(s)) return false;
      // „Oksana” i „Jan Dobrowolski” zaczynają się jak „ok” i „dobra”, ale znane imię rozstrzyga.
      const znane = IMIONA.has(uprosc(slowa[0])) && (i === 0 || /^\p{Lu}/u.test(s));
      return znane || !NIE_IMIE.test(uprosc(s).replace(/\.$/, ""));
    });
  const imie = toImie ? slowa.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(" ").replace(/\.$/, "") : null;

  const reszta = oczysc(imie ? dalej.join(", ") : bezNumeru);
  return { email, telefon, imie, reszta: niesie(reszta) ? reszta : "" };
}
