# Klinika

Demo: strona zmyślonej kliniki stomatologicznej, na której formularz z jednym polem zamienia się w rozmowę z asystentem AI, a rozmowa kończy się wizytą w kalendarzu dentysty.

![Strona pacjenta: ząb z rentgenem pod kursorem, rozmowa i kalendarz z wolnymi godzinami](docs/strona.jpg)

- `/` to widok pacjenta: strona, rozmowa, kalendarz z wolnymi godzinami i zapis na wizytę
- `/panel` to widok kliniki: ten sam kalendarz z notatkami dla dentysty

![Panel kliniki: kalendarz dentysty i notatka z rozmowy z pacjentką](docs/panel.jpg)

Zbudowane w Next.js 16, React 19, TypeScript i Tailwind 4. Ząb rysuje własny shader w WebGL.

Imię, telefon i umówione wizyty zostają w przeglądarce (`sessionStorage`). Do modelu trafia tylko treść rozmowy, wybrana godzina i lista wolnych godzin, a do Telegrama temat, pilność i godzina wizyty.

## Uruchomienie

Potrzebny jest Node 22.18 lub nowszy.

```bash
npm install
npm run dev
```

Testy, przy działającym `npm run dev`:

```bash
npm run test:alarm     # wykrywanie nagłych objawów, bez sieci
npm run test:terminy   # kalendarz i dopasowanie godzin, bez sieci
npm run test:zasady    # zasady umawiania, bez sieci
npm run test:rozmowy   # rozmowy na lokalnym API
```

## Zasady umawiania

Pilnuje ich kod w `src/lib/zasady.ts`, nie sam prompt, więc działają z każdym modelem.

- Wolne godziny liczy kod. Model dostaje listę i może tylko wskazać pozycje z niej, a godzina spoza listy nie trafia na ekran.
- Proponowane godziny są przyciskami. Kliknięcie robi to samo, co kliknięcie w kalendarzu.
- Gdy godzina jest wybrana, asystent o nią nie pyta: zadaje od 1 do 3 pytań i przechodzi do kontaktu.
- Godzinę można zmienić w każdej chwili, bez utraty rozmowy i wpisanych danych.
- Przy bólu 7 lub więcej i godzinie dalszej niż doba strona proponuje najwcześniejszą wolną, a wybrana zostaje, jeśli pacjent nic nie zmieni.
- Wizyta powstaje dopiero po podaniu kontaktu. Wtedy zajmuje godzinę i pojawia się w panelu, także po rozpoczęciu nowej rozmowy.

## Klucze

Skopiuj `.env.example` do `.env.local` i uzupełnij. Na Vercel dodaj te same nazwy w Settings, Environment Variables.

| Zmienna | Bez niej |
|---|---|
| `DEEPSEEK_API_KEY` | działa tryb przykładowy z gotowymi scenariuszami |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | powiadomienia są pomijane |

## Zdjęcia zęba

Ząb nie jest zdjęciem ze stocka. Liczy go własny program (śledzenie ścieżek światła na karcie graficznej) z pliku `render/studio.glsl`. Każdy kadr powstaje trzy razy: światło z lewej, światło z prawej i wersja ze szkła. Strona miesza je na żywo w `src/components/studio.ts`, dlatego światło idzie za kursorem, a pod nim działa rentgen. Bez karty graficznej widać zwykłe zdjęcie.

Nowe zdjęcia, w folderze z zainstalowanym `playwright-core`:

```bash
export PLAYWRIGHT=/folder/z/playwright-core
node render/studio.mjs 3840 130 /tmp/zdjecia porcelana poziom,pion 2560
node render/studio.mjs 2100 130 /tmp/zdjecia porcelana wizyta 1400
MASKA=1 node render/studio.mjs 2560 32 /tmp/zdjecia porcelana poziom,pion
node render/pakuj.mjs /tmp/zdjecia
```

`studio.mjs` ma też tła `grafit` i `kobalt`. Kolory strony są w `src/app/globals.css`.

## Czego brakuje do prawdziwego wdrożenia

- zapis zgłoszeń w bazie i logowanie do panelu
- integracja z CRM lub kalendarzem kliniki
- zgoda na przetwarzanie danych, w tym danych o zdrowiu, polityka prywatności i umowa z dostawcą AI
- limit zapytań na użytkownika, bo publiczne API zużywa płatny klucz i może wysyłać powiadomienia
- weryfikacja medyczna reguł alarmowych i treści odpowiedzi
