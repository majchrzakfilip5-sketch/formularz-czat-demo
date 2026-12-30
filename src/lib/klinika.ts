/**
 * To, co w prawdziwej klinice wie każda recepcja. Jedyne źródło dla AI i dla trybu bez AI.
 * Klinika jest zmyślona, więc te informacje są przykładowe i można je tu swobodnie zmieniać.
 */
export const FAKTY: { kiedy: RegExp; tekst: string }[] = [
  { kiedy: /\brat(?:y|ach|a|alnie|alna|alny)\b|\bkredyt|\binstal?lment/, tekst: "Można płacić na raty przez MediRaty. Wniosek składa się na miejscu albo online, decyzję podaje MediRaty." },
  { kiedy: /\bkart[aey]\b|\bblik|gotowk|\bprzelew|\bplac(?:i|e)|\bzaplac/, tekst: "Płaci się po wizycie: kartą, BLIK-iem albo gotówką." },
  { kiedy: /\bnfz\b|\bfundusz|\bubezpiecz/, tekst: "Klinika przyjmuje tylko prywatnie, bez NFZ." },
  { kiedy: /\bfaktur|\bparagon|\brachun/, tekst: "Fakturę można dostać przy płatności." },
  { kiedy: /\bparking|\bzaparkow|\bautem\b/, tekst: "Parking dla pacjentów jest pod kliniką, bezpłatny." },
  { kiedy: /\bwind[aey]\b|\bschod|\bwozk|niepelnospraw/, tekst: "Klinika jest na parterze, wejście bez schodów, toaleta dostosowana do wózka." },
  { kiedy: /niepelnoletn|\bbez (?:mamy|taty|rodzic|opiekun)/, tekst: "Do 18 lat na wizytę przychodzi się z rodzicem albo opiekunem prawnym i podaje jego telefon." },
  { kiedy: /\b(?:zjesc|jesc|jogurt|jedzeni)\w*.*\bwyr|\bwyr\w*.*\b(?:zjesc|jesc|jogurt|jedzeni)/, tekst: "Po wyrwaniu zęba można jeść miękkie, letnie rzeczy, gdy minie znieczulenie." },
  { kiedy: /\bspozni/, tekst: "Spóźnienie do 10 minut to nie problem. Wizytę można bezpłatnie przełożyć albo odwołać tu, na czacie." },
  { kiedy: /\bznieczul/, tekst: "Leczymy w znieczuleniu, dentysta omawia je przed zabiegiem." },
  { kiedy: /\bwybiela/, tekst: "Wybielanie robimy, cenę podaje dentysta na konsultacji." },
  { kiedy: /\baparat|\bnakladk|\bortodon/, tekst: "Aparatów i nakładek nie zakładamy." },
  { kiedy: /\brodo\b|\bkto (?:to )?(?:czyta|widzi)|\bmoje dane\b|danych osobowych|po co (?:wam )?(?:moj )?(?:telefon|numer)/, tekst: "Rozmowę czyta tylko AI i dentysta. Dane wpisane w polach widzi tylko dentysta, a telefon służy wyłącznie do kontaktu o wizycie." },
  { kiedy: /\brentgen|\brtg\b|przeswietl/, tekst: "Przyjmujemy też w ciąży, a zdjęcia rentgenowskie robimy wtedy tylko, gdy są konieczne." },
  { kiedy: /\badres|gdzie (?:dokladnie |was |wy )?(?:jestescie|znalezc|macie|sie miesc)/, tekst: "To demo zmyślonej kliniki, więc adresu nie ma." },
  { kiedy: /co (?:mam )?(?:zabrac|wziac|przyniesc)|\bprzygotowac sie/, tekst: "Na wizytę warto zabrać listę leków i zdjęcia zębów, jeśli są." },
];

export const O_KLINICE = `Klinika działa w poniedziałek-piątek 8:00-20:00, w sobotę 9:00-14:00, w niedzielę jest nieczynna. ${FAKTY.map((f) => f.tekst).join(" ")}`;

/** Odpowiedź na zwykłe pytanie do recepcji. Tekst pacjenta ma być już bez polskich znaków i małymi literami. */
export const faktOKlinice = (tekst: string) => FAKTY.find((f) => f.kiedy.test(tekst))?.tekst ?? null;
