# Demo: formularz, który zamienia się w czat

Zwykły formularz po wysłaniu staje się rozmową z AI, a rozmowa kończy się wizytą w kalendarzu. Strona zmyślonej kliniki stomatologicznej jest tu tylko tłem.

Na żywo: https://formularz-czat-demo.vercel.app

![Strona pacjenta: ząb z rentgenem pod kursorem, a pod nim czarny formularz z pytaniem „Co się dzieje?”](docs/strona.jpg)

- `/` to strona pacjenta: formularz, który zamienia się w rozmowę, a obok niej kalendarz i zapis na wizytę
- `/panel` to osobne miejsce dla dentysty: wizyty, notatki z rozmów i prośby, na które trzeba odpowiedzieć. Wizyty umówione na stronie są zielone i tylko je można kliknąć, reszta to przykładowe zajęte godziny
- `/kod` opisuje zwykłym językiem, jak to powstało: czego nauczyła się Luna, na kim była sprawdzana i co robi kod

![Panel kliniki: kalendarz dentysty i notatka z rozmowy](docs/panel.jpg)

Zbudowane w Next.js 16, React 19, TypeScript i Tailwind 4. Ząb rysuje własny shader w WebGL. Rozmowę prowadzi `gpt-6-luna` od OpenAI.

## Po co tu AI

Zwykły formularz daje dentyście „Jan Kowalski, 16:00”. Tutaj pacjent pisze po swojemu, na przykład „odkleiła mi się korona z górnej czwórki, a mąż odbiera dzieci tylko we wtorki i czwartki”, a dentysta przed wizytą wie, który to ząb, co się stało, czy boli i co było z nim robione. Godzina jest wynikiem rozmowy, nie jej celem.

1. Formularz ma na początku tylko jedno pytanie: „Co się dzieje?”. Po „Wyślij” zamienia się w rozmowę: tekst staje się pierwszą wiadomością, a pole zjeżdża na dół jako pole czatu.
2. Z pierwszą odpowiedzią obok pojawia się kalendarz. AI dopytuje o to, czego brakuje, i proponuje jedną lub dwie godziny. Można wziąć którąś z nich, napisać inną albo od razu kliknąć ją w kalendarzu, w którym niepasujące godziny są przygaszone.
3. Kliknięcie godziny nie omija pytań. Gdy nie wiadomo jeszcze, który to ząb, godzina czeka, a przycisk zapisu pojawia się po odpowiedzi. Sama „czwórka” nie wystarcza, bo są cztery. O imię i telefon strona pyta dopiero na końcu, przy wybranej godzinie, obok przycisku „Umów wizytę”.
4. Wizyta wskakuje w wybraną godzinę, a dentysta ma w panelu gotową notatkę z rozmowy, z danymi i z całą rozmową pod spodem. Rozmowa się wtedy zamyka: pole do pisania znika, a kalendarza nie da się już przypadkiem kliknąć.
5. Gdy żadna godzina nie pasuje albo pada pytanie medyczne, pytanie za zgodą pacjenta trafia do dentysty i odpowiada na nie człowiek.

AI prowadzi rozmowę, a kod pilnuje tylko faktów i bezpieczeństwa:

- AI dostaje prawdziwy kalendarz, a kod sprawdza każdą godzinę z odpowiedzi. Gdy coś się nie zgadza, AI dostaje powód i raz poprawia się samo. Po drugiej pomyłce kod usuwa fałszywe zdanie i podaje prawdziwą godzinę.
- Kto nie chce odpowiadać, i tak dostaje godzinę. Tego pilnuje instrukcja AI, kod nie wycina pytań.
- „Nie zapisuj tego” naprawdę usuwa tę informację z notatki dla dentysty.
- Leki, choroby i inne ważne rzeczy trafiają do dentysty jako dosłowny cytat.
- Gdy zmienia się rodzaj wizyty, kod przelicza jej długość. Jeśli nie mieści się już o wybranej godzinie, pokazuje najbliższą pasującą.
- Ceny i długości wizyt pochodzą z jednej tabeli (`src/lib/uslugi.ts`).
- Po wzięciu wielu tabletek przeciwbólowych naraz pacjent dostaje stały tekst z numerem 112, a nie słowa AI.
- Pozostałe nagłe objawy rozpoznaje AI. Kieruje wtedy pod 112, a kod pilnuje, żeby nie padła żadna godzina. Prostsza wersja bez AI ich nie rozpoznaje.
- Przy wybitym zębie pacjent dostaje pierwszą pomoc i numer infolinii NFZ, która wskaże dyżur, a nie wizytę w klinice.
- Typowe próby wyciągnięcia instrukcji modelu zatrzymuje kod, zanim trafią do AI. Odpowiedzi i notatka też są sprawdzane.
- Gdy AI nie odpowiada albo nie ma klucza, rozmowę przejmuje prostsza wersja bez AI i nadal da się umówić wizytę.

## Zmiana i odwołanie wizyty

- Od razu po zapisie służą do tego przyciski „Zmień termin” i „Odwołaj wizytę”. Kliknięcie nowej godziny tylko ją zaznacza, a wizytę przenosi dopiero „Przenieś wizytę”.
- W nowej rozmowie wystarczy napisać „chcę przełożyć wizytę”. Najpierw trzeba podać numer telefonu z zapisu i dopiero wtedy widać wizytę. Gdy na ten numer jest ich kilka, pacjent wybiera którą.
- Zwykłe prośby rozpoznaje kod, inne AI. Resztę prowadzą przyciski, bez zapytań do AI.
- Numer telefonu wystarcza w demo. Prawdziwa klinika powinna wysłać na niego kod SMS i ograniczyć liczbę prób.

## Dane pacjenta

Wizyty z wcześniejszych rozmów pacjent widzi w kalendarzu jako zwykłe zajęte godziny. Imię i notatkę widzi tylko panel kliniki.

Imię, telefon i e-mail zostają w przeglądarce (`localStorage`, do doby). Wpisane w pola w ogóle nie trafiają na serwer, a wpisane na czacie przechodzą do pól i do OpenAI wiadomość idzie bez nich. OpenAI dostaje resztę rozmowy i kalendarz. E-maile w demo nie są wysyłane, strona pokazuje tylko ich treść.

## Koszt AI

- Stała instrukcja i schemat odpowiedzi są zawsze na początku zapytania i identyczne co do znaku, więc OpenAI liczy je z pamięci podręcznej za jedną dziesiątą ceny. Data, kalendarz i stan rozmowy idą dopiero za nimi.
- Kliknięcie godziny, pola z danymi, potwierdzenie i przyciski demo nie pytają AI.
- Drugie zapytanie na tę samą wiadomość idzie tylko wtedy, gdy w odpowiedzi nie zgadza się jakiś fakt.
- AI dostaje 12 ostatnich wiadomości i to, co już ustalono. Rozmowa ma najwyżej 20 wiadomości pacjenta, a jedna osoba najwyżej 60 zapytań na godzinę.

## Uruchomienie

Potrzebny jest Node 22.18 lub nowszy.

```bash
npm install
npm run dev
```

Skopiuj `.env.example` do `.env.local` i uzupełnij. Na Vercel dodaj te same nazwy w Settings, Environment Variables.

| Zmienna | Bez niej |
|---|---|
| `OPENAI_API_KEY` | rozmowę prowadzi prostsza wersja bez AI |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | powiadomienia są pomijane |

## Testy

```bash
npm run test:terminy     # kalendarz i dopasowanie godzin
npm run test:zasady      # sprawdzanie odpowiedzi AI, ochrona instrukcji, zapis wizyty i kształt zapytania do OpenAI
npm run test:rozmowy     # całe rozmowy, wersja bez AI
```

Te trzy działają bez sieci i bez klucza. Kolejne korzystają z płatnego API, w trybie Flex za połowę ceny:

```bash
npm run test:pamiec      # trzy wiadomości: tokeny, pamięć podręczna, koszt i czas każdej
npm run test:rozmowy:ai  # całe rozmowy z prawdziwym modelem
npm run test:ocena       # te same wpisy przez AI i przez wersję bez AI
```

## Zdjęcia zęba

Ząb nie jest zdjęciem ze stocka. Liczy go własny program (śledzenie ścieżek światła na karcie graficznej) z pliku `render/studio.glsl`. Każdy kadr powstaje trzy razy: światło z lewej, światło z prawej i wersja ze szkła. Strona miesza je na żywo w `src/components/studio.ts`, dlatego światło idzie za kursorem, a pod nim działa rentgen. Bez karty graficznej widać zwykłe zdjęcie.

Nowe zdjęcia, w folderze z zainstalowanym `playwright-core`:

```bash
export PLAYWRIGHT=/folder/z/playwright-core
node render/studio.mjs 3840 260 /tmp/zdjecia porcelana poziom,pion 2560
node render/studio.mjs 2100 260 /tmp/zdjecia porcelana wizyta 1400
MASKA=1 node render/studio.mjs 2560 32 /tmp/zdjecia porcelana poziom,pion
node render/pakuj.mjs /tmp/zdjecia
```

`studio.mjs` ma też tła `grafit` i `kobalt`. Kolory strony są w `src/app/globals.css`.

## Czego brakuje do prawdziwego wdrożenia

- zapis zgłoszeń w bazie i logowanie do panelu
- integracja z CRM lub kalendarzem kliniki
- zgoda na przetwarzanie danych, w tym danych o zdrowiu, polityka prywatności i umowa z dostawcą AI
- trwały limit zapytań: obecny (60 na godzinę na osobę) jest w pamięci serwera i znika po restarcie
- prawdziwa wysyłka e-maili
- weryfikacja medyczna instrukcji dla AI i treści odpowiedzi, także przy nagłych objawach
