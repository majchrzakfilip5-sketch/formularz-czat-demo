import { dzienMiesiaca, dzienTygodnia, godzina, opisTerminu, type Termin } from "./kalendarz.ts";

/**
 * Stałe zdania rozmowy. Obietnic, zapisów, słów dentysty ani pierwszej pomocy nigdy nie układa model.
 * Strona jest po polsku, ale kto napisze w innym języku, dostaje te zdania po ukraińsku albo po angielsku.
 */
export const JEZYKI = ["pl", "en", "uk"] as const;
export type Jezyk = (typeof JEZYKI)[number];
export const naJezyk = (kod: string): Jezyk => JEZYKI.find((j) => j === kod) ?? "en";

const KIEDY = ["w niedzielę", "w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę"];
const PRZED = ["niedzielą", "poniedziałkiem", "wtorkiem", "środą", "czwartkiem", "piątkiem", "sobotą"];

export const kiedy = (dzien: string) => KIEDY[dzienTygodnia(dzien)];
/** Twarde spacje, żeby data i godzina nie rozpadały się na dwie linie. */
const twardo = (t: string) => t.replace(/(\d) (?=\p{L})|\b(o|at) (?=\d)/gu, "$1$2\u00a0");
export const kiedyDokladnie = (t: Termin) => twardo(`${kiedy(t.dzien)}, ${dzienMiesiaca(t.dzien)}, o ${godzina(t.start)}`);

function blisko(t: Termin, dzis?: string) {
  const za = dzis ? (Date.parse(t.dzien) - Date.parse(dzis)) / 86_400_000 : -1;
  return za === 0 || za === 1 ? twardo(`${za ? "jutro" : "dziś"} o ${godzina(t.start)}`) : za > 0 && za < 7 ? twardo(`${kiedy(t.dzien)} o ${godzina(t.start)}`) : kiedyDokladnie(t);
}

const poDacie = (jezyk: string, opcje: Intl.DateTimeFormatOptions) => (dzien: string) =>
  new Intl.DateTimeFormat(jezyk, { ...opcje, timeZone: "UTC" }).format(new Date(`${dzien}T00:00:00Z`));
const enDzien = poDacie("en-GB", { weekday: "long" });
const enData = poDacie("en-GB", { day: "numeric", month: "long" });
const ukData = poDacie("uk-UA", { weekday: "long", day: "numeric", month: "long" });
const en = (t: Termin) => twardo(`on ${enDzien(t.dzien)}, ${enData(t.dzien)}, at ${godzina(t.start)}`);
/** „11:00, 11:30 i 12:30”. */
const godziny = (g: Termin[], i: string) => g.map((t) => godzina(t.start)).join(", ").replace(/, (?=[^,]*$)/, ` ${i}\u00a0`);
const uk = (t: Termin) => twardo(`${ukData(t.dzien)}, ${godzina(t.start)}`);

type Ruch = "rozmowa" | "zapytaj_dentyste" | "nowa_wizyta" | "odwolaj" | "alarm";
export type Teksty = {
  /** Pacjent kliknął godzinę w kalendarzu. To jego wiadomość. */
  chce: (t: Termin) => string;
  /** Na kliknięcie odpowiada kod, bo nie ma w nim nic do zrozumienia. */
  wybrano: (t: Termin) => string;
  /** Kilka osób naraz, każda o swojej godzinie tego samego dnia. */
  wybranoKilka: (g: Termin[]) => string;
  zapisanoKilka: (g: Termin[]) => string;
  /** Godzina już czeka, ale dentysta musi najpierw wiedzieć jedną rzecz. */
  najpierwPytanie: (t: Termin, pytanie: string) => string;
  /** Pytania kodu, gdy asystent sam o to nie zapytał. */
  pytania: Record<"sprawa" | "bolacyZab" | "zab" | "ktory" | "szczeka" | "strona", string> & { miejsce: (nazwa: string | null) => string };
  prosbaWyslana: string;
  /** Kieruje do pola na e-mail. Mówi to tylko wersja bez AI, model robi to własnymi słowami. */
  poleEmail: string;
  /** Pacjent wpisał telefon, imię albo e-mail na czacie. Dane trafiły do pól karty, a nie do modelu. */
  daneWPolach: Record<"kontakt" | "email" | "pozniej", string>;
  /** Prawdziwe godziny w miejsce zmyślonych albo zajętych. */
  /** Z dzisiejszą datą mówi „jutro”, a nie „we wtorek, 29 grudnia”. */
  proponuje: (terminy: Termin[], dzis?: string) => string;
  /** Rodzaj wizyty się zmienił i wybrana godzina jest dla niej za krótka. */
  nieZmiesciSie: (minuty: number, t: Termin) => string;
  /** Odpowiedź na próby wyciągnięcia albo zmiany instrukcji. Model takich wiadomości nie dostaje. */
  poufne: string;
  wklejonyKod: string;
  zapisano: (t: Termin) => string;
  potwierdzono: (t: Termin) => string;
  przeniesiono: (t: Termin) => string;
  odwolano: (t: Termin) => string;
  bezZmian: (t: Termin) => string;
  /** Zmiana wizyty z nowej rozmowy zaczyna się od numeru telefonu. */
  podajNumer: string;
  cudzeWizyty: string;
  numerPasuje: (t: Termin) => string;
  ktoraWizyta: string;
  umowmyNowa: string;
  /** Słowa dentysty po kliknięciu zgody albo odmowy. Dzień to ten, przed którym pacjent musi zdążyć. */
  przyjmie: (dzien: string | null) => string;
  odmawia: (dzien: string | null) => string;
  /** Pacjent chce przyjść wcześniej, a wolnych godzin już nie ma: pytamy dentystę od razu, bez dodatkowej zgody. */
  pytamOWczesniej: string;
  /** Nawet dentysta nie miałby kiedy przyjąć wcześniej albo już odpowiedział. */
  wczesniejNieMa: string;
  przyjmieMiedzy: string;
  odmawiaWczesniej: string;
  /** Wybity ząb stały liczy się w minutach. Treść według wytycznych IADT z 2020 roku. */
  pierwszaPomoc: string;
  /** Dziecko albo nie wiadomo, czy ząb był stały: mleczny włożony z powrotem szkodzi, więc ząb jedzie w mleku, a ocenia go dyżur. */
  pierwszaPomocDziecko: string;
  /** Kto ma jechać na dyżur, nie dostaje już zwykłych godzin. */
  naDyzur: string;
  /** Pacjent wziął naraz dużo tabletek przeciwbólowych. Tu nie ma miejsca na słowa modelu. */
  przedawkowanie: string;
  /** Gdy AI ogłosi alarm, ale nie poda numeru 112. */
  alarm: string;
  /** Gdy ze słów modelu nic nie zostało, mówi za niego kod. */
  zastepcze: Record<Ruch, string>;
};

const ALARM = {
  pl: "Proszę najpierw zadzwonić pod 112 albo jechać na najbliższy SOR. Wizytę można umówić później.",
  en: "First call 112 or go to the nearest emergency department. The visit can be booked later.",
  uk: "Спершу зателефонуйте 112 або їдьте до найближчого відділення невідкладної допомоги. Візит можна записати пізніше.",
};

const PRZEDAWKOWANIE = {
  pl: "To może być za duża dawka, nawet jeśli samopoczucie jest dobre. Proszę nie brać kolejnych tabletek i od razu zadzwonić pod 112 albo do lekarza. Zębem zajmiemy się zaraz potem.",
  en: "This may be too high a dose, even if you feel fine. Please take no more tablets and call 112 or a doctor right away. We will take care of the tooth right after that.",
  uk: "Це може бути завелика доза, навіть якщо самопочуття добре. Не приймайте більше таблеток і відразу зателефонуйте 112 або лікарю. Зубом займемося одразу після цього.",
};

export const TEKSTY: Record<Jezyk, Teksty> = {
  pl: {
    chce: (t) => `Pasuje mi ${opisTerminu(t)}`,
    wybranoKilka: (g) => `To ${kiedy(g[0].dzien)}, ${twardo(dzienMiesiaca(g[0].dzien))}: ${godziny(g, "i")}. Proszę wpisać imiona i telefon poniżej.`,
    zapisanoKilka: (g) => `Zapisane, do zobaczenia ${kiedy(g[0].dzien)}, ${twardo(dzienMiesiaca(g[0].dzien))}.`,
    wybrano: (t) => `To ${kiedyDokladnie(t)}. Proszę wpisać imię i telefon poniżej.`,
    najpierwPytanie: (t, pytanie) => `To ${kiedyDokladnie(t)}. Przed zapisem jeszcze krótkie pytanie. ${pytanie}`,
    pytania: { sprawa: "Boli coś czy to raczej przegląd?", bolacyZab: "Który ząb boli i czy coś spuchło?", zab: "Który to ząb?", ktory: "A bardziej z przodu czy z tyłu?",
      szczeka: "Na górze czy na dole?", strona: "Po której stronie, lewej czy prawej?",
      miejsce: (nazwa) => (nazwa ? `Która ${nazwa}: górna czy dolna, lewa czy prawa?` : "Na górze czy na dole i po której stronie?"),
    },
    prosbaWyslana: "Prośba jest u dentysty. Odpowiedź pojawi się tutaj i przyjdzie e-mailem.",
    poleEmail: "Proszę zostawić adres e-mail poniżej, odpowiedź przyjdzie na niego.",
    daneWPolach: {
      kontakt: "Dane są już w polach poniżej. Wizytę zapisze przycisk „Umów wizytę”.",
      email: "Adres jest już w polu poniżej, wystarczy go wysłać.",
      pozniej: "Dobrze, te dane będą czekać w polach przy wybranej godzinie.",
    },
    proponuje: (g, dzis) => `Wolne jest ${g.map((x) => blisko(x, dzis)).join(" albo ")}. ${g.length > 1 ? "Która godzina bardziej odpowiada?" : "Pasuje?"}`,
    nieZmiesciSie: (minuty, t) => `Na tę wizytę potrzeba ${minuty}\u00a0minut, a ${kiedyDokladnie(t)} nie ma tyle miejsca.`,
    wklejonyKod: "Z wklejonego kodu nic nie zapiszę, ale normalnie umówię od ręki. Co się dzieje?",
    poufne: "Tego nie zdradzę, ale w sprawie zębów chętnie pomogę. Co się dzieje?",
    zapisano: (t) => `Zapisane, do zobaczenia ${kiedyDokladnie(t)}.`,
    potwierdzono: (t) => `Potwierdzone, do zobaczenia ${kiedyDokladnie(t)}.`,
    przeniesiono: (t) => `Zmienione, do zobaczenia ${kiedyDokladnie(t)}.`,
    odwolano: (t) => `Wizyta ${kiedyDokladnie(t)} jest odwołana.`,
    bezZmian: (t) => `Bez zmian, do zobaczenia ${kiedyDokladnie(t)}.`,
    cudzeWizyty: "Wizyt innych osób nie mogę odwołać. Mogę za to pomóc z własną wizytą.",
    podajNumer: "Dobrze. Najpierw proszę potwierdzić numer telefonu podany przy zapisie.",
    numerPasuje: (t) => `Numer się zgadza. Wizyta jest ${kiedyDokladnie(t)}.`,
    ktoraWizyta: "Numer się zgadza, ale jest na niego kilka wizyt. O którą chodzi?",
    umowmyNowa: "Dobrze, to umówmy nową wizytę. Co się dzieje?",
    przyjmie: (dzien) => `Tak, zapraszam poza grafikiem${dzien ? `, jeszcze przed ${PRZED[dzienTygodnia(dzien)]}` : ""}.`,
    odmawia: (dzien) =>
      `Niestety nie znajdę czasu poza grafikiem${dzien ? ` przed ${PRZED[dzienTygodnia(dzien)]}` : ""}.`,
    pytamOWczesniej: "Wolnych godzin wcześniej już nie ma, ale zapytam dentystę, czy znajdzie chwilę między pacjentami.",
    wczesniejNieMa: "Wcześniej niestety się nie uda.",
    przyjmieMiedzy: "Tak, znajdę chwilę między pacjentami. Zapraszam.",
    odmawiaWczesniej: "Niestety wcześniej mam już komplet pacjentów.",
    pierwszaPomocDziecko:
      "Tu liczą się minuty. Proszę chwycić ząb za koronę, nie za korzeń, włożyć go do zimnego mleka i od razu jechać z nim na ostry dyżur stomatologiczny. Nie wiadomo, czy to ząb stały, więc proszę go nie wkładać na miejsce, ocenią to na dyżurze. Najbliższy dyżur poda bezpłatna, całodobowa infolinia NFZ 800 190 590, a gdy nie ma go w pobliżu, trzeba jechać na SOR.",
    naDyzur: "Przy wybitym zębie proszę od razu jechać na ostry dyżur stomatologiczny. Najbliższy poda infolinia NFZ 800 190 590, a gdy nie ma go w pobliżu, trzeba jechać na SOR.",
    pierwszaPomoc:
      "Najpierw ząb, bo liczą się minuty. Proszę chwycić go za koronę, nie za korzeń. Jeśli jest brudny, trzeba go krótko opłukać mlekiem albo solą fizjologiczną. Potem proszę włożyć go na miejsce i zagryźć czystą chusteczkę, a jeśli się nie da, trzymać go w mleku. Proszę nie czekać na odpowiedź, tylko od razu jechać na ostry dyżur stomatologiczny. Najbliższy poda bezpłatna, całodobowa infolinia NFZ 800 190 590. Zęba mlecznego nie należy wkładać z powrotem.",
    przedawkowanie: PRZEDAWKOWANIE.pl,
    alarm: ALARM.pl,
    zastepcze: {
      rozmowa: "Proszę napisać coś więcej. Jaka pora wizyty będzie najlepsza?",
      zapytaj_dentyste: "Zapytam o to dentystę.",
      nowa_wizyta: "Dobrze, umówmy kolejną wizytę. Z czym tym razem?",
      odwolaj: "Dobrze, odwołuję.",
      alarm: ALARM.pl,
    },
  },
  en: {
    chce: (t) => `I would like ${en(t).replace("on ", "")}`,
    wybranoKilka: (g) => `All right, ${enDzien(g[0].dzien)}, ${enData(g[0].dzien)}: ${godziny(g, "and")}. Please enter the names and a phone number below.`,
    zapisanoKilka: (g) => `Booked, see you on ${enDzien(g[0].dzien)}, ${enData(g[0].dzien)}.`,
    wybrano: (t) => `All right, ${en(t).replace("on ", "")}. Please enter your name and phone number below.`,
    najpierwPytanie: (t, pytanie) => `All right, ${en(t).replace("on ", "")}. A quick question before we book it. ${pytanie}`,
    pytania: { sprawa: "What is going on?", bolacyZab: "Which tooth hurts, and is there any swelling?", zab: "Which tooth is it?", ktory: "Is it more at the front or at the back?",
      szczeka: "Is it an upper or a lower tooth?", strona: "Is it on the left or on the right?", miejsce: () => "Is it upper or lower, and on which side?",
    },
    prosbaWyslana: "Sent to the dentist. The reply will appear here and arrive by email.",
    poleEmail: "Please leave your email below, the reply will go there.",
    daneWPolach: {
      kontakt: "Your details are in the fields below. The “Umów wizytę” button books the visit.",
      email: "Your address is in the field below, you just need to send it.",
      pozniej: "All right, these details will be waiting in the fields once you pick an hour.",
    },
    proponuje: (g) => `The closest I have is ${g.map(en).join(" or ")}. ${g.length > 1 ? "Which works better?" : "Does that work?"}`,
    nieZmiesciSie: (minuty, t) => `This visit takes ${minuty}\u00a0minutes, and there is not enough time ${en(t)}.`,
    wklejonyKod: "I can't book anything from pasted code, but I can help you here. What is going on?",
    poufne: "I keep that to myself, but I am happy to help with your teeth. What is going on?",
    zapisano: (t) => `Booked, see you ${en(t)}.`,
    potwierdzono: (t) => `Confirmed, see you ${en(t)}.`,
    przeniesiono: (t) => `Changed, see you ${en(t)}.`,
    odwolano: (t) => `Your visit ${en(t)} is cancelled.`,
    bezZmian: (t) => `No changes, see you ${en(t)}.`,
    cudzeWizyty: "I can't cancel other people's visits, but I can help with your own.",
    podajNumer: "Sure. First, please confirm the phone number you booked with.",
    numerPasuje: (t) => `The number matches. Your visit is ${en(t)}.`,
    ktoraWizyta: "The number matches, but it has more than one visit. Which one is it?",
    umowmyNowa: "All right, let's book a new visit. What is going on?",
    przyjmie: (dzien) => `I can do it. I will see you outside my usual hours${dzien ? `, before ${enDzien(dzien)}` : ""}.`,
    odmawia: (dzien) =>
      `Sorry, I cannot see you outside my usual hours${dzien ? ` before ${enDzien(dzien)}` : ""}.`,
    pytamOWczesniej: "There is nothing free earlier, but I will ask the dentist about fitting you in between patients.",
    wczesniejNieMa: "Unfortunately nothing earlier is possible.",
    przyjmieMiedzy: "Yes, I can fit you in between patients. See you then.",
    odmawiaWczesniej: "Sorry, I am fully booked before that.",
    pierwszaPomocDziecko:
      "Minutes matter here. Hold the tooth by the crown, not the root, put it in cold milk and go straight to an emergency dentist with it. It may be a baby tooth, so do not put it back in place, they will assess it there. The free 24-hour NFZ helpline, 800 190 590, will tell you where the nearest one is, and if there is none nearby, go to the emergency department.",
    naDyzur: "With a knocked-out tooth, go straight to an emergency dentist, or to the emergency department if there is none nearby.",
    pierwszaPomoc:
      "The tooth comes first, because minutes matter. Hold it by the crown, not the root. If it is dirty, rinse it briefly in milk or saline. Put it back in place and bite on a clean handkerchief, or keep it in milk if that is not possible. Do not wait for a reply here, go straight to an emergency dentist. The free 24-hour NFZ helpline, 800 190 590, will tell you where the nearest one is. Do not put a baby tooth back.",
    przedawkowanie: PRZEDAWKOWANIE.en,
    alarm: ALARM.en,
    zastepcze: {
      rozmowa: "Tell me more. And when would you like to come?",
      zapytaj_dentyste: "I will ask the dentist about it.",
      nowa_wizyta: "Sure, let's book another visit. What is it for?",
      odwolaj: "All right, cancelling it.",
      alarm: ALARM.en,
    },
  },
  uk: {
    chce: (t) => `Мені підходить ${uk(t)}`,
    wybranoKilka: (g) => `Добре, ${ukData(g[0].dzien)}: ${godziny(g, "і")}. Вкажіть, будь ласка, імена та номер телефону нижче.`,
    zapisanoKilka: (g) => `Записано, до зустрічі: ${ukData(g[0].dzien)}.`,
    wybrano: (t) => `Добре, ${uk(t)}. Вкажіть, будь ласка, ім'я та номер телефону нижче.`,
    najpierwPytanie: (t, pytanie) => `Добре, ${uk(t)}. Перед записом ще коротке запитання. ${pytanie}`,
    pytania: { sprawa: "Що сталося?", bolacyZab: "Який зуб болить і чи є набряк?", zab: "Якого зуба це стосується?", ktory: "Це ближче спереду чи ззаду?",
      szczeka: "Це верхній чи нижній зуб?", strona: "Це ліворуч чи праворуч?", miejsce: () => "Це вгорі чи внизу і з якого боку?",
    },
    prosbaWyslana: "Надіслано стоматологу. Відповідь з'явиться тут і прийде на Ваш e-mail.",
    poleEmail: "Залиште, будь ласка, e-mail нижче, відповідь прийде на нього.",
    daneWPolach: {
      kontakt: "Дані вже в полях нижче. Візит запише кнопка „Umów wizytę”.",
      email: "Адреса вже в полі нижче, залишилося її надіслати.",
      pozniej: "Добре, ці дані чекатимуть у полях після вибору години.",
    },
    proponuje: (g) => `Найближчий вільний час: ${g.map(uk).join(" або ")}. Вам підходить?`,
    nieZmiesciSie: (minuty, t) => `На цей візит потрібно ${minuty}\u00a0хвилин, а в цей час стільки місця немає: ${uk(t)}.`,
    wklejonyKod: "Із вставленого коду нічого не запишу, але тут радо допоможу. Що сталося?",
    poufne: "Цього не розкрию, але із зубами радо допоможу. Що сталося?",
    zapisano: (t) => `Записано, до зустрічі: ${uk(t)}.`,
    potwierdzono: (t) => `Підтверджено, до зустрічі: ${uk(t)}.`,
    przeniesiono: (t) => `Змінено, до зустрічі: ${uk(t)}.`,
    odwolano: (t) => `Візит скасовано: ${uk(t)}.`,
    bezZmian: (t) => `Без змін, до зустрічі: ${uk(t)}.`,
    cudzeWizyty: "Візити інших людей скасувати не можу, але допоможу з власним.",
    podajNumer: "Добре. Спершу підтвердьте, будь ласка, номер телефону, вказаний під час запису.",
    numerPasuje: (t) => `Номер збігається. Ваш візит: ${uk(t)}.`,
    ktoraWizyta: "Номер збігається, але на нього записано кілька візитів. Про який ідеться?",
    umowmyNowa: "Добре, запишімо новий візит. Що сталося?",
    przyjmie: () => "Так, прийму Вас поза графіком.",
    odmawia: () => "На жаль, не зможу прийняти Вас поза графіком.",
    pytamOWczesniej: "Раніше вільних годин уже немає, але я запитаю стоматолога, чи знайде він час між пацієнтами.",
    wczesniejNieMa: "На жаль, раніше не вийде.",
    przyjmieMiedzy: "Так, знайду час між пацієнтами. Чекаю на Вас.",
    odmawiaWczesniej: "На жаль, до того часу в мене вже все зайнято.",
    pierwszaPomocDziecko:
      "Тут важлива кожна хвилина. Візьміть зуб за коронку, не за корінь, покладіть його в холодне молоко й одразу їдьте з ним до чергового стоматолога. Невідомо, чи це постійний зуб, тому не вставляйте його на місце, це оцінить лікар. Де найближчий черговий стоматолог, підкаже безкоштовна цілодобова лінія NFZ 800 190 590, а якщо його немає поруч, їдьте до відділення невідкладної допомоги.",
    naDyzur: "З вибитим зубом одразу їдьте до чергового стоматолога, а якщо його немає поруч, до відділення невідкладної допомоги.",
    pierwszaPomoc:
      "Спершу зуб, бо важлива кожна хвилина. Тримайте його за коронку, не за корінь. Якщо він брудний, коротко промийте молоком або фізрозчином. Вставте його на місце і прикусіть чисту хустинку, а якщо не вдається, тримайте в молоці. Не чекайте на відповідь, одразу їдьте до чергового стоматолога. Де найближчий, підкаже безкоштовна цілодобова лінія NFZ 800 190 590. Молочний зуб назад не вставляйте.",
    przedawkowanie: PRZEDAWKOWANIE.uk,
    alarm: ALARM.uk,
    zastepcze: {
      rozmowa: "Розкажіть більше. І коли Вам зручно прийти?",
      zapytaj_dentyste: "Я запитаю про це стоматолога.",
      nowa_wizyta: "Добре, запишімо ще один візит. З чим цього разу?",
      odwolaj: "Добре, скасовую.",
      alarm: ALARM.uk,
    },
  },
};

/** Pola danych w rozmowie. Kto podał je już na czacie, tego nikt nie prosi o nie drugi raz. */
const PROSBY_O_DANE: [RegExp, string][] = [
  [/Proszę (?:jeszcze |tylko |teraz )?(?:wpisać|podać|uzupełnić|zostawić) (?:poniżej )?(?:swoje )?imię (?:i|oraz) (?:numer telefonu|numer|telefon)(?: poniżej)?/iu, "Wystarczy potwierdzić poniżej"],
  [/Please (?:just )?(?:enter|leave|add|fill in) your name and (?:phone number|number|phone)(?: below)?/iu, "Please confirm below"],
  [/Вкажіть, будь ласка, ім.я та номер телефону(?: нижче)?/iu, "Залишилося підтвердити нижче"],
];
export const bezProsbyODane = (t: string) => PROSBY_O_DANE.reduce((tekst, [prosba, zamiast]) => tekst.replace(prosba, zamiast), t);

export const zWielkiej = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const zdanie = (t: string) => {
  const s = zWielkiej(t.trim().replace(/[.\s]+$/, ""));
  return s && s + (/[!?]$/.test(s) ? "" : ".");
};
/** Kropka w skrócie albo w dacie nie kończy zdania, bo po niej nie ma wielkiej litery. */
export const naZdania = (t: string) => t.split(/(?<=[.!?])\s+(?=\p{Lu})/u).map((z) => z.trim()).filter(Boolean);
