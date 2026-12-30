"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { dzienZBliska, godzina, opisTerminu, opisZBliska, terazWWarszawie } from "@/lib/kalendarz";
import { toTelefon } from "@/lib/kontakt";
import {
  czekaNaOdpowiedz, czyRozmowa, doWyboru, ileOdPacjenta, karty, maDane, mojaWizyta, nieMamWizyty, odNowa, odwolajWizyte, pobierz, potwierdzNumer, przeniesWizyte,
  przyPierwszejOdpowiedzi, sprobujPonownie, umowWizyte, usunKolejnego, useRozmowa, widacKalendarz, wizytyZRozmowy, wpiszKolejnego, wpiszPole, wybierzWizyte, wyslij, wyslijProsbe, zacznijZmiane, zamknieta,
  zostawWizyte, type Stan, type ZlePole,
} from "@/lib/magazyn";
import { LIMIT_WIADOMOSCI, LIMIT_ZNAKOW, type Wizyta, type WpisRozmowy } from "@/lib/schemat";
import { zWielkiej } from "@/lib/teksty";
import { USLUGI } from "@/lib/uslugi";
import { losowyPacjent, tenPacjent, zmyslonaRodzina, zmyslonyEmail } from "@/lib/zmysleni";
import { bezRuchu, czekaj, ID_POTWIERDZENIA, poczatekTekstu, swieza, zamienWRozmowe, type Poczatek } from "./przejscie";

/** Puste pole samo pokazuje, co można w nim napisać. */
const PODPOWIEDZI = ["boli mnie ząb na dole, gdy piję coś zimnego", "odkleiła mi się korona, a w sobotę mam ślub", "córka ma 5 lat i boi się dentysty", "chcę przegląd, najlepiej po pracy"];

/** Na telefonie fokus otworzyłby klawiaturę i zasłonił rozmowę. */
const mysz = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const waskiEkran = () => window.matchMedia("(max-width: 1023px)").matches;
const doKalendarza = () => document.querySelector("#rozmowa .kalendarz")?.scrollIntoView({ behavior: bezRuchu() ? "auto" : "smooth", block: "start" });

export function Rozmowa() {
  const stan = useRozmowa();
  const { wiadomosci, blad, pola } = stan;
  const czeka = stan.czeka !== null;
  const rozmowa = czyRozmowa(stan);
  const wizyta = mojaWizyta(stan);
  const widoczneKarty = karty(stan);
  const krok = stan.zmiana?.krok ?? null;
  const limit = ileOdPacjenta(stan) >= LIMIT_WIADOMOSCI;

  const [tekst, setTekst] = useState("");
  const [puste, setPuste] = useState(false);
  const pisanie = useRef(0);
  const skad = useRef<Poczatek | null>(null);

  const calosc = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const pole = useRef<HTMLTextAreaElement>(null);

  // Formularz właśnie stał się rozmową: tekst odrywa się od pola jako pierwsza wiadomość.
  useLayoutEffect(() => {
    const [c, p] = [calosc.current, skad.current];
    skad.current = null;
    if (!rozmowa || !c || !swieza()) return;
    if (p) zamienWRozmowe(c, p);
    if (mysz()) pole.current?.focus({ preventScroll: true });
    if (!waskiEkran()) return;
    const raz = setTimeout(() => c.scrollIntoView({ behavior: bezRuchu() ? "auto" : "smooth", block: "start" }), 60);
    return () => clearTimeout(raz);
  }, [rozmowa]);

  // Godzina kliknięta, a jedno pytanie zostało: pole czeka na odpowiedź.
  const dopytuje = czekaNaOdpowiedz(stan) && !czeka;
  useEffect(() => {
    if (dopytuje && mysz()) pole.current?.focus({ preventScroll: true });
  }, [dopytuje, stan.termin]);

  // Szybka odpowiedź nie wpada w środek zamiany formularza w rozmowę.
  useEffect(() => przyPierwszejOdpowiedzi(() => czekaj((pobierz().czeka?.od ?? 0) + 1700 - Date.now())), []);

  // Podpowiedź zmienia się sama, ale nigdy pod palcami piszącego ani poza ekranem.
  useLayoutEffect(() => {
    const p = pole.current;
    if (rozmowa || !p || bezRuchu()) return;
    let koniec = false;
    const zajete = () => {
      const r = p.getBoundingClientRect();
      return document.hidden || document.activeElement === p || p.value !== "" || r.bottom < 0 || r.top > window.innerHeight;
    };
    void (async () => {
      for (let i = 0; !koniec; i++) {
        const [stara, nowa] = [0, 1].map((n) => PODPOWIEDZI[(i + n) % PODPOWIEDZI.length]);
        do await czekaj(2600);
        while (!koniec && zajete());
        for (let n = stara.length; n >= 0 && !koniec; n -= 2) {
          p.placeholder = `${stara.slice(0, n)}|`;
          await czekaj(12);
        }
        for (let n = 1; n <= nowa.length && !koniec; n++) {
          p.placeholder = nowa.slice(0, n) + (n < nowa.length ? "|" : "");
          await czekaj(38);
        }
      }
    })();
    return () => {
      koniec = true;
    };
  }, [rozmowa]);

  // Widać koniec rozmowy, ale nigdy kosztem początku bieżącej odpowiedzi.
  const ile = wiadomosci.length, ileKart = widoczneKarty.length;
  useEffect(() => {
    const l = lista.current;
    if (!l || !rozmowa) return;
    const przewin = () => {
      const od = l.querySelector<HTMLElement>("[data-biezaca]");
      const dol = l.scrollHeight - l.clientHeight;
      l.scrollTo({ top: Math.max(0, Math.min(dol, od ? od.offsetTop - 16 : dol)), behavior: bezRuchu() || !swieza() ? "auto" : "smooth" });
    };
    const razy = [30, 480, 900].map((ms) => setTimeout(przewin, ms));
    return () => razy.forEach(clearTimeout);
  }, [rozmowa, ile, ileKart, czeka, blad, krok, stan.termin]);

  function wyslijTekst(e?: FormEvent) {
    e?.preventDefault();
    const p = pole.current;
    if (!p) return;
    if (!tekst.trim()) {
      setPuste(!rozmowa);
      return p.focus();
    }
    pisanie.current++;
    if (!rozmowa) skad.current = poczatekTekstu(p);
    if (wyslij(tekst)) setTekst("");
  }

  /** Pisze zmyśloną wiadomość na oczach oglądającego, ale jej nie wysyła. */
  async function wypelnij() {
    const moje = ++pisanie.current;
    const { zdanie } = losowyPacjent();
    setPuste(false);
    for (let i = bezRuchu() ? zdanie.length : 1; i <= zdanie.length; i++) {
      setTekst(zdanie.slice(0, i));
      await czekaj(17);
      if (moje !== pisanie.current) return;
    }
    if (mysz()) pole.current?.focus({ preventScroll: true });
  }

  const ostatni = wiadomosci.at(-1);
  const odPacjenta = wiadomosci.findLastIndex((w) => w.role === "user" || w.role === "prywatne");
  // Zgoda dentysty i potwierdzenie przychodzą razem, więc widok zaczyna się od słów dentysty.
  const biezaca = krok && krok !== "odwolana" ? -1 : ostatni?.role === "zapis" && wiadomosci[ile - 2]?.role !== "dentysta" ? ile - 1 : Math.max(odPacjenta + 1, wiadomosci.findLastIndex((w) => w.role === "dentysta"));
  const ostatniZapis = wiadomosci.findLastIndex((w) => w.role === "zapis");

  function zacznijNowa() {
    pisanie.current++;
    setTekst("");
    odNowa();
  }

  return (
    <div
      ref={calosc}
      className={`czat ${rozmowa ? "czat-trwa" : ""}`}
      data-bez-ai={(rozmowa && stan.przykladowy) || undefined}
      data-zamknieta={!zamknieta(stan) ? undefined : krok && krok !== "odwolana" ? "karta" : "przyciski"}
    >
      <header className="czat-naglowek">
        <p>
          <b>{pola.imie.trim() || "Rozmowa"}</b>
          {pola.telefon.trim() && <span>{pola.telefon.trim()}</span>}
        </p>
        <button type="button" className="odnosnik" onClick={zacznijNowa}>
          Nowa rozmowa
        </button>
        {stan.przykladowy && <small>AI chwilowo nie odpowiada, więc działa prostsza wersja</small>}
      </header>

      <div ref={lista} role="region" aria-label="Rozmowa" tabIndex={rozmowa ? 0 : undefined} className="czat-lista">
        <div role="log" aria-live="polite" aria-label="Wiadomości" className="contents">
          {wiadomosci.map((w, i) =>
            i === ostatniZapis && wizyta ? (
              <Potwierdzenie key={i} wizyty={wiadomosci.findIndex((x) => x.role === "zapis") === i ? [wizyta, ...wizytyZRozmowy(stan).filter((x) => x !== wizyta)] : [wizyta]} tekst={w.content} biezaca={i === biezaca} zmieniana={krok !== null} />
            ) : (
              <Wiadomosc key={i} wpis={w} pierwsza={i === 0} biezaca={i === biezaca} />
            ),
          )}
          {rozmowa && czeka && (
            <p className="czat-dymek czat-oni kropki" data-biezaca style={{ animationDelay: ile === 1 ? "700ms" : undefined }}>
              <span className="sr-only">AI pisze</span>
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <i aria-hidden="true" />
            </p>
          )}
          {blad && (
            <p className="czat-dymek czat-oni" data-biezaca>
              Coś przerwało połączenie.{" "}
              <button type="button" className="odnosnik" onClick={sprobujPonownie}>
                Wyślij ponownie
              </button>
            </p>
          )}
        </div>
        {!czeka && widacKalendarz(stan) && !stan.termin && !zamknieta(stan) && (
          <button
            type="button"
            className="odnosnik shrink-0 self-start text-sm lg:hidden"
            onClick={doKalendarza}
          >
            Wszystkie wolne godziny
          </button>
        )}
        {!czeka && stan.prosby.some((p) => p.stan === "czeka") && (
          <WDemo>
            W demo można też odpowiedzieć za dentystę: prośba czeka <Link href="/panel" className="odnosnik text-tekst">w&nbsp;panelu kliniki</Link>.
          </WDemo>
        )}
        {rozmowa && !czeka && <PodgladEmaila />}
        {widoczneKarty.includes("email") && <KartaEmail />}
        {widoczneKarty.includes("kontakt") && <KartaKontaktu />}
        {krok === "telefon" && <KartaNumeru />}
        {krok === "ktora" && <KtoraWizyta />}
        {(krok === "termin" || krok === "odwolanie") && wizyta && <KartaZmiany key={krok} wizyta={wizyta} />}
      </div>

      {krok === "odwolana" ? (
        <div className="czat-koniec">
          <button type="button" className="czat-wybor" onClick={zacznijNowa}>
            Umów nową wizytę
          </button>
        </div>
      ) : (
        wizyta && !krok && (
          <div className="czat-koniec">
            <button
              type="button"
              className="czat-wybor"
              onClick={() => {
                zacznijZmiane("termin");
                if (pobierz().zmiana?.krok === "termin" && waskiEkran()) doKalendarza();
              }}
            >
              Zmień termin
            </button>
            <button type="button" className="czat-wybor" onClick={() => zacznijZmiane("odwolanie")}>
              Odwołaj wizytę
            </button>
          </div>
        )
      )}

      <form className="contents" noValidate onSubmit={wyslijTekst}>
        <label htmlFor="co-sie-dzieje" className="czat-pytanie">
          Co się dzieje?
        </label>
        <textarea
          ref={pole}
          id="co-sie-dzieje"
          rows={1}
          value={tekst}
          maxLength={LIMIT_ZNAKOW}
          disabled={rozmowa && limit}
          aria-label={rozmowa ? "Wiadomość" : undefined}
          aria-invalid={puste || undefined}
          placeholder={!rozmowa ? PODPOWIEDZI[0] : limit ? "Ta rozmowa jest już bardzo długa. Proszę zacząć nową." : dopytuje ? "Odpowiedź" : "Wiadomość"}
          className="czat-pole"
          onChange={(e) => {
            pisanie.current++;
            setPuste(false);
            setTekst(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            wyslijTekst();
          }}
        />
        <p role="alert" className="czat-blad">
          {puste && "Proszę napisać, co się dzieje."}
        </p>
        <TylkoWDemo wstaw={wypelnij} co="Wstaw przykładową wiadomość">
          Dane powinny być zmyślone.
        </TylkoWDemo>
        <button type="submit" aria-label="Wyślij" disabled={czeka || (rozmowa && limit)} className="czat-wyslij">
          <span>Wyślij</span>
          <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 15V2M2.5 7.5 8 2l5.5 5.5" />
          </svg>
        </button>
      </form>
    </div>
  );
}

const WDemo = ({ children }: { children: ReactNode }) => <p className="max-w-[52ch] shrink-0 text-sm text-cichy">{children}</p>;

function Wiadomosc({ wpis: { role, content }, pierwsza, biezaca }: { wpis: WpisRozmowy; pierwsza: boolean; biezaca: boolean }) {
  const [nowa] = useState(swieza);
  const odPacjenta = role === "user" || role === "prywatne";
  const kto = { user: "Pacjent", prywatne: "Pacjent", assistant: "Asystent", dentysta: "Dentysta", zapis: "Kalendarz" }[role];
  return (
    <p
      data-biezaca={biezaca || undefined}
      data-pierwszy={pierwsza || undefined}
      className={`czat-dymek ${odPacjenta ? "czat-ja" : role === "dentysta" ? "czat-dentysta" : "czat-oni"} ${nowa && !pierwsza ? "czat-wchodzi" : ""}`}
    >
      <span className={role === "dentysta" ? "block text-sm opacity-70" : "sr-only"}>{role === "dentysta" ? kto : `${kto}: `}</span>
      {odPacjenta ? content : content.replaceAll("e-mail", "e\u2011mail")}
    </p>
  );
}

type KartaPolProps = { blad: string | null; guzik: string; zajete?: boolean; zapisz: () => void; children: ReactNode; pod?: ReactNode };

/** Pola w rozmowie. Tego, co jest w nich wpisane, nie czyta AI. */
function KartaPol({ blad, guzik, zajete, zapisz, children, pod }: KartaPolProps) {
  const ja = useRef<HTMLFormElement>(null);
  const [nowa] = useState(swieza);
  useEffect(() => {
    if (!nowa || !mysz()) return;
    const raz = setTimeout(() => ja.current?.querySelector<HTMLElement>("input, button[type=submit]")?.focus({ preventScroll: true }), 700);
    return () => clearTimeout(raz);
  }, [nowa]);
  // Komunikat wydłuża kartę, a przycisk pod nim ma zostać na widoku.
  useEffect(() => {
    if (blad) ja.current?.scrollIntoView({ block: "nearest" });
  }, [blad]);
  return (
    <form
      ref={ja}
      noValidate
      className={`czat-karta ${nowa ? "czat-wchodzi" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        zapisz();
      }}
    >
      {children}
      <p role="alert" className="text-sm leading-tight text-sygnal not-empty:mt-3">
        {blad}
      </p>
      <button type="submit" disabled={zajete} className="przycisk mt-4 w-full">
        {guzik}
      </button>
      {pod}
    </form>
  );
}

/** Skrót dla oglądającego demo. Stoi w przerywanej ramce pod formularzem, żeby nikt nie wziął go za część strony kliniki. */
const TylkoWDemo = ({ wstaw, co, children }: { wstaw?: () => void; co?: string; children?: ReactNode }) => (
  <div className="czat-demo">
    <p>
      <b>Tylko w demo</b>
      {children}
    </p>
    {wstaw && (
      <button type="button" className="odnosnik" onClick={wstaw}>
        {co}
      </button>
    )}
  </div>
);

type PoleProps = { nazwa: string; zle?: boolean; ref?: Ref<HTMLInputElement>; value: string; wpisano: (wartosc: string) => void } & Pick<React.ComponentProps<"input">, "type" | "inputMode" | "maxLength"> & { "data-pole"?: ZlePole };

const Pole = ({ nazwa, zle, wpisano, ...reszta }: PoleProps) => (
  <label className="czat-dana">
    <span>{nazwa}</span>
    <input {...reszta} autoComplete="off" aria-invalid={zle || undefined} onChange={(e) => wpisano(e.target.value)} />
  </label>
);

/** Pole, którego treść zostaje w rozmowie i trafia do wizyty. */
function PoleDanych({ pole, wpisano, ...reszta }: Omit<PoleProps, "value" | "wpisano"> & { pole: "imie" | "telefon" | "email"; wpisano: () => void }) {
  const { pola } = useRozmowa();
  return (
    <Pole
      {...reszta}
      value={pola[pole]}
      wpisano={(wartosc) => {
        wpiszPole(pole, wartosc);
        wpisano();
      }}
    />
  );
}

/** Imię i telefon dopiero tutaj, gdy godzina jest wybrana. Kto podał je już na czacie, ten tylko potwierdza. */
function KartaKontaktu() {
  const { pola, termin, czeka, kolejni, notatka } = useRozmowa();
  const [podane, setPodane] = useState(() => maDane(pobierz()));
  const [blad, setBlad] = useState<ZlePole | null>(null);
  const ja = useRef<HTMLDivElement>(null);
  const popraw = () => setBlad(null);
  const razem = kolejni.length > 0;
  const wpisuje = razem || !podane;
  return (
    <KartaPol
      guzik={razem ? "Umów wszystkich" : "Umów wizytę"}
      zajete={czeka !== null}
      blad={blad && (blad.startsWith("telefon") ? "Numer telefonu ma mieć 9 cyfr." : razem ? "Proszę wpisać imię każdej osoby." : "Proszę wpisać imię.")}
      zapisz={() => {
        const zle = umowWizyte();
        setBlad(zle);
        if (zle) ja.current?.querySelector<HTMLInputElement>(`[data-pole="${zle}"]`)?.focus();
      }}
      pod={
        wpisuje && (
          <TylkoWDemo
            co="Wstaw przykładowe dane"
            wstaw={() => {
              const p = tenPacjent(pobierz().wiadomosci[0]?.content);
              const imiona = razem ? zmyslonaRodzina(kolejni.length + 1, notatka.rodzaj === "dziecko") : [p.imie];
              wpiszPole("imie", imiona[0]);
              wpiszPole("telefon", p.telefon);
              kolejni.forEach((k, i) => wpiszKolejnego(i, { imie: imiona[i + 1], telefon: k.telefon === null ? null : losowyPacjent().telefon }));
              popraw();
            }}
          />
        )
      }
    >
      <div ref={ja}>
        <h3 className="czat-karta-tytul">
          {termin && zWielkiej(razem ? `${dzienZBliska(termin, terazWWarszawie().dzien)}, ${kolejni.length + 1} osoby` : opisZBliska(termin, terazWWarszawie().dzien))}
        </h3>
        {!wpisuje ? (
          <p className="mt-1 break-words text-cichy">
            {pola.imie.trim()}, {pola.telefon.trim()}
            <button type="button" className="odnosnik ml-3 text-sm text-tekst" onClick={() => setPodane(false)}>
              Zmień
            </button>
          </p>
        ) : !razem ? (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <PoleDanych data-pole="imie" nazwa="Imię" pole="imie" maxLength={40} zle={blad === "imie"} wpisano={popraw} />
            <PoleDanych data-pole="telefon" nazwa="Telefon" pole="telefon" type="tel" inputMode="tel" maxLength={20} zle={blad === "telefon"} wpisano={popraw} />
          </div>
        ) : (
          <div className="mt-3 grid gap-2.5">
            <PoleDanych data-pole="imie" nazwa={`Imię osoby na ${termin && godzina(termin.start)}`} pole="imie" maxLength={40} zle={blad === "imie"} wpisano={popraw} />
            {kolejni.map((k, i) => (
              <KolejnaOsoba key={k.termin.start} nr={i} osoba={k} blad={blad} popraw={popraw} />
            ))}
            <PoleDanych data-pole="telefon" nazwa={kolejni.every((k) => k.telefon !== null) ? `Telefon osoby na ${termin && godzina(termin.start)}` : "Wspólny telefon"} pole="telefon" type="tel" inputMode="tel" maxLength={20} zle={blad === "telefon"} wpisano={popraw} />
          </div>
        )}
      </div>
    </KartaPol>
  );
}

/** Każda osoba ma swoje imię i godzinę. Telefon jest wspólny, dopóki ktoś nie poda dla niej innego. */
function KolejnaOsoba({ nr, osoba, blad, popraw }: { nr: number; osoba: Stan["kolejni"][number]; blad: ZlePole | null; popraw: () => void }) {
  const kiedy = godzina(osoba.termin.start);
  const wpisz = (zmiana: Parameters<typeof wpiszKolejnego>[1]) => {
    wpiszKolejnego(nr, zmiana);
    popraw();
  };
  const wlasny = osoba.telefon !== null;
  return (
    <div className="grid gap-1.5">
      <Pole data-pole={`imie-${nr}`} nazwa={`Imię osoby na ${kiedy}`} maxLength={40} value={osoba.imie} zle={blad === `imie-${nr}`} wpisano={(imie) => wpisz({ imie })} />
      {wlasny && (
        <Pole data-pole={`telefon-${nr}`} nazwa={`Telefon osoby na ${kiedy}`} type="tel" inputMode="tel" maxLength={20} value={osoba.telefon ?? ""} zle={blad === `telefon-${nr}`} wpisano={(telefon) => wpisz({ telefon })} />
      )}
      <p className="flex justify-between gap-4 text-sm">
        <button type="button" className="odnosnik" aria-label={`${wlasny ? "Użyj wspólnego numeru" : "Użyj innego numeru"}, osoba na ${kiedy}`} onClick={() => wpisz({ telefon: wlasny ? null : "" })}>
          {wlasny ? "Użyj wspólnego numeru" : "Użyj innego numeru"}
        </button>
        <button
          type="button"
          className="odnosnik"
          aria-label={`Usuń osobę na ${kiedy}`}
          onClick={() => {
            usunKolejnego(nr);
            popraw();
          }}
        >
          Usuń osobę
        </button>
      </p>
    </div>
  );
}

function KartaEmail() {
  const imie = useRozmowa().pola.imie.trim().split(" ")[0];
  const [zly, setZly] = useState(false);
  const email = useRef<HTMLInputElement>(null);
  return (
    <KartaPol
      guzik="Wyślij do dentysty"
      blad={zly ? "Proszę sprawdzić adres." : null}
      zapisz={() => {
        if (wyslijProsbe()) return;
        setZly(true);
        email.current?.focus();
      }}
      pod={
        <TylkoWDemo
          co="Wstaw przykładowy adres"
          wstaw={() => {
            wpiszPole("email", zmyslonyEmail(/^\p{L}+$/u.test(imie) ? imie : losowyPacjent().imie));
            setZly(false);
          }}
        />
      }
    >
      <PoleDanych ref={email} nazwa="E-mail" pole="email" type="email" inputMode="email" maxLength={80} zle={zly} wpisano={() => setZly(false)} />
    </KartaPol>
  );
}

/** Nowa rozmowa nie wie, kto pisze, więc wizytę pokazuje dopiero numer podany przy zapisie. */
function KartaNumeru() {
  const [numer, setNumer] = useState("");
  const [blad, setBlad] = useState<string | null>(null);
  const pole = useRef<HTMLInputElement>(null);
  return (
    <KartaPol
      guzik="Dalej"
      blad={blad}
      zapisz={() => {
        if (potwierdzNumer(numer)) return;
        setBlad(toTelefon(numer) ? "Na ten numer nie ma żadnej wizyty. Proszę sprawdzić cyfry." : "Numer telefonu ma mieć 9 cyfr.");
        pole.current?.focus();
      }}
      pod={
        <>
          <button type="button" className="czat-wybor mt-2.5 w-full" onClick={nieMamWizyty}>
            Nie mam jeszcze wizyty
          </button>
          <TylkoWDemo>
            Numer można podejrzeć <Link href="/panel" className="odnosnik text-tekst">w&nbsp;panelu kliniki</Link>.
          </TylkoWDemo>
        </>
      }
    >
      <Pole
        ref={pole}
        nazwa="Telefon podany przy zapisie"
        type="tel"
        inputMode="tel"
        maxLength={20}
        value={numer}
        zle={blad !== null}
        wpisano={(wartosc) => {
          setNumer(wartosc);
          setBlad(null);
        }}
      />
    </KartaPol>
  );
}

function KtoraWizyta() {
  const stan = useRozmowa();
  const [nowa] = useState(swieza);
  return (
    <div className={`czat-karta grid gap-2.5 ${nowa ? "czat-wchodzi" : ""}`}>
      {doWyboru(stan).map((w) => (
        <button key={w.id} type="button" className="czat-wybor justify-start text-left" onClick={() => {
            wybierzWizyte(w.id);
            if (pobierz().zmiana?.krok === "termin" && waskiEkran()) doKalendarza();
          }}>
          {stan.zmiana?.numer ? zWielkiej(opisTerminu(w.termin)) : `${w.imie}, ${opisTerminu(w.termin)}`}
        </button>
      ))}
      {!stan.zmiana?.numer && (
        <button type="button" className="odnosnik w-fit text-sm" onClick={zostawWizyte}>
          Zostaw bez zmian
        </button>
      )}
    </div>
  );
}

/** Zapisanej wizyty nic nie zmienia od razu. Najpierw widać, co się stanie, a dopiero potem jest przycisk. */
function KartaZmiany({ wizyta }: { wizyta: Wizyta }) {
  const { termin, zmiana } = useRozmowa();
  const [nowa] = useState(swieza);
  const ja = useRef<HTMLDivElement>(null);
  const odKiedy = useRef(0);
  const odwoluje = zmiana?.krok === "odwolanie";
  const gotowe = odwoluje || termin !== null;
  useEffect(() => {
    odKiedy.current = Date.now();
    ja.current?.focus({ preventScroll: true });
  }, [gotowe]);
  // Drugi klik z dwukliku trafiałby w przycisk, który dopiero co się tu pojawił.
  const zrob = (co: () => void) => () => {
    if (Date.now() - odKiedy.current > 500) co();
  };
  return (
    <div ref={ja} role="group" aria-labelledby="zmiana-wizyty" tabIndex={-1} className={`czat-karta outline-none ${nowa ? "czat-wchodzi" : ""}`}>
      <h3 id="zmiana-wizyty" className="czat-karta-tytul">
        {odwoluje ? "Odwołać wizytę?" : termin ? "Przenieść wizytę?" : "Proszę wybrać nową godzinę w\u00a0kalendarzu"}
      </h3>
      <dl className="czat-porownanie">
        <dt>{odwoluje ? "Wizyta" : "Teraz"}</dt>
        <dd className={termin ? "line-through decoration-1" : ""}>{opisTerminu(wizyta.termin)}</dd>
        {termin && (
          <>
            <dt>Po zmianie</dt>
            <dd>{opisTerminu(termin)}</dd>
          </>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {gotowe && (
          <button type="button" className={`przycisk flex-[1_1_11rem] ${odwoluje ? "przycisk-odwolaj" : ""}`} onClick={zrob(odwoluje ? odwolajWizyte : przeniesWizyte)}>
            {odwoluje ? "Odwołaj wizytę" : "Przenieś wizytę"}
          </button>
        )}
        <button type="button" className="czat-wybor flex-[1_1_11rem]" onClick={zrob(zostawWizyte)}>
          Zostaw bez zmian
        </button>
      </div>
    </div>
  );
}

/** Zapisana wizyta w miejscu pól kontaktu. Notatkę z rozmowy widzi tylko dentysta, w panelu. */
function Potwierdzenie({ wizyty, tekst, biezaca, zmieniana }: { wizyty: Wizyta[]; tekst: string; biezaca: boolean; zmieniana: boolean }) {
  const [wizyta] = wizyty;
  const kolejno = [...wizyty].sort((a, b) => a.termin.start - b.termin.start);
  const numery = [...new Set(wizyty.map((w) => w.telefon).filter(Boolean))].map((n) => n.replace(/ /g, "\u00a0"));
  const dokad = [numery.length > 0 && `SMS-em na ${numery.length > 1 ? "numery" : "numer"} ${numery.join(", ")}`, wizyta.email && `e\u2011mailem na adres ${wizyta.email}`].filter(Boolean).join(" i ");
  return (
    <>
      <div id={ID_POTWIERDZENIA} data-biezaca={biezaca || undefined} className="czat-karta czat-zapisana">
        <h3 className="czat-karta-tytul">{tekst.replace(/ (we?|o) /g, " $1\u00a0")}</h3>
        {wizyty.length > 1 ? (
          <ul className="mt-1">
            {kolejno.map((w) => (
              <li key={w.id} className="break-words">
                <span className="tabular-nums">{godzina(w.termin.start)}</span> {w.imie}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 break-words">{[wizyta.imie, wizyta.telefon].filter(Boolean).join(", ") || wizyta.email}</p>
        )}
        {!zmieniana && <p className="mt-3 break-words">{dokad && `Potwierdzenie wysłane ${dokad}. `}To wszystko, nic więcej nie trzeba robić.</p>}
      </div>
      {!zmieniana && (
        <WDemo>
          To demo, więc wiadomość naprawdę nie wychodzi. Można za to zobaczyć drugą stronę: notatka z tej rozmowy jest już <Link href="/panel" className="odnosnik text-tekst">w&nbsp;panelu kliniki</Link>.
        </WDemo>
      )}
    </>
  );
}

/** Demo nie wysyła poczty, więc pokazuje pacjentowi treść wiadomości, którą by dostał od dentysty. */
function PodgladEmaila() {
  const stan = useRozmowa();
  const wizyta = mojaWizyta(stan);
  const zapis = stan.wiadomosci.at(-1)?.role === "zapis";
  const odDentysty = stan.wiadomosci.findLast((w) => w.role !== "zapis" && w.role !== "assistant");
  if (!stan.pola.email || odDentysty?.role !== "dentysta") return null;
  const usluga = zapis && wizyta?.notatka.rodzaj ? USLUGI[wizyta.notatka.rodzaj] : null;
  return (
    <div className="max-w-[34rem] shrink-0 text-sm text-cichy">
      {!zapis && (
        <p>
          To samo przychodzi na <span className="font-medium break-words text-tekst">{stan.pola.email}</span>. W demo e-mail nie wychodzi.
        </p>
      )}
      <details>
        <summary className="odnosnik w-fit list-none py-1 text-tekst [&::-webkit-details-marker]:hidden">Treść e-maila</summary>
        <div className="mt-2 rounded bg-plat px-5 py-4 text-tekst">
          <p className="font-medium">{zapis && wizyta ? `Potwierdzenie wizyty: ${opisTerminu(wizyta.termin)}` : "Odpowiedź dentysty"}</p>
          <p className="mt-1.5 break-words whitespace-pre-wrap">
            {odDentysty.content}
            {usluga && wizyta && `\n${usluga.nazwa}, ${wizyta.minuty} minut, ${usluga.cena}.`}
          </p>
        </div>
      </details>
    </div>
  );
}
