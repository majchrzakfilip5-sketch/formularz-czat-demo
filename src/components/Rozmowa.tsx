"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { opisTerminu } from "@/lib/kalendarz";
import { toTelefon } from "@/lib/kontakt";
import {
  czekaNaOdpowiedz, czyRozmowa, ileOdPacjenta, karty, maDane, mojaWizyta, nieMamWizyty, odNowa, odwolajWizyte, pobierz, potwierdzNumer, przeniesWizyte,
  przyPierwszejOdpowiedzi, sprobujPonownie, umowWizyte, useRozmowa, widacKalendarz, wizytyNaNumer, wpiszPole, wybierzWizyte, wyslij, wyslijProsbe, zacznijZmiane, zamknieta,
  zostawWizyte,
} from "@/lib/magazyn";
import { LIMIT_WIADOMOSCI, LIMIT_ZNAKOW, type Wizyta, type WpisRozmowy } from "@/lib/schemat";
import { zWielkiej } from "@/lib/teksty";
import { USLUGI } from "@/lib/uslugi";
import { losowyPacjent, zmyslonyEmail } from "@/lib/zmysleni";
import { bezRuchu, czekaj, ID_POTWIERDZENIA, poczatekTekstu, swieza, zamienWRozmowe, type Poczatki } from "./przejscie";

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
  const skad = useRef<Poczatki | null>(null);

  const calosc = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const pole = useRef<HTMLTextAreaElement>(null);
  const imie = useRef<HTMLInputElement>(null);
  const telefon = useRef<HTMLInputElement>(null);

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
    if (!rozmowa && imie.current && telefon.current) skad.current = { tekst: poczatekTekstu(p), imie: poczatekTekstu(imie.current), numer: poczatekTekstu(telefon.current) };
    if (wyslij(tekst)) setTekst("");
  }

  /** Wpisuje zmyślone dane na oczach oglądającego, ale ich nie wysyła. */
  async function wypelnij() {
    const moje = ++pisanie.current;
    const p = losowyPacjent();
    setPuste(false);
    setTekst("");
    wpiszPole("imie", "");
    wpiszPole("telefon", "");
    const kroki: [string, (t: string) => void, number][] = [
      [p.imie, (t) => wpiszPole("imie", t), 45], [p.telefon, (t) => wpiszPole("telefon", t), 26], [p.zdanie, setTekst, 17],
    ];
    for (const [calosc, wpisz, co] of kroki) {
      for (let i = bezRuchu() ? calosc.length : 1; i <= calosc.length; i++) {
        wpisz(calosc.slice(0, i));
        await czekaj(co);
        if (moje !== pisanie.current) return;
      }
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
          <b data-leci={pola.imie.trim() ? "imie" : undefined}>{pola.imie.trim() || "Rozmowa"}</b>
          {pola.telefon.trim() && <span data-leci="numer">{pola.telefon.trim()}</span>}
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
              <Potwierdzenie key={i} wizyta={wizyta} tekst={w.content} biezaca={i === biezaca} zmieniana={krok !== null} />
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
                if (waskiEkran()) doKalendarza();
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
        <div className="czat-kontakt">
          <PoleDanych ref={imie} nazwa="Imię" pole="imie" maxLength={40} wpisano={() => pisanie.current++} />
          <PoleDanych ref={telefon} nazwa="Telefon" pole="telefon" type="tel" inputMode="tel" maxLength={20} wpisano={() => pisanie.current++} />
        </div>
        <p className="czat-demo">
          To demo, proszę nie wpisywać prawdziwych danych.{" "}
          <button type="button" className="odnosnik" onClick={wypelnij}>
            Wypełnij za mnie
          </button>
        </p>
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

const Zmyslone = ({ wypelnij }: { wypelnij: () => void }) => (
  <p className="mt-3 text-sm text-cichy">
    To demo, dane mogą być zmyślone.{" "}
    <button type="button" className="odnosnik text-tekst" onClick={wypelnij}>
      Wypełnij za mnie
    </button>
  </p>
);

type PoleProps = { nazwa: string; zle?: boolean; ref?: Ref<HTMLInputElement>; value: string; wpisano: (wartosc: string) => void } & Pick<React.ComponentProps<"input">, "type" | "inputMode" | "maxLength">;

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

/** Kto podał imię i telefon w formularzu, ten tylko potwierdza. Reszta wpisuje je tutaj. */
function KartaKontaktu() {
  const { pola, termin, czeka } = useRozmowa();
  const [wpisuje, setWpisuje] = useState(() => !maDane(pobierz()));
  const [blad, setBlad] = useState<"imie" | "telefon" | null>(null);
  const imie = useRef<HTMLInputElement>(null);
  const telefon = useRef<HTMLInputElement>(null);
  const popraw = () => setBlad(null);
  return (
    <KartaPol
      guzik="Umów wizytę"
      zajete={czeka !== null}
      blad={blad && (blad === "imie" ? "Proszę wpisać imię." : "Numer telefonu ma mieć 9 cyfr.")}
      zapisz={() => {
        const zle = umowWizyte();
        setBlad(zle);
        if (zle) (zle === "imie" ? imie : telefon).current?.focus();
      }}
    >
      <h3 className="czat-karta-tytul">{termin && zWielkiej(opisTerminu(termin))}</h3>
      {wpisuje ? (
        <>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <PoleDanych ref={imie} nazwa="Imię" pole="imie" maxLength={40} zle={blad === "imie"} wpisano={popraw} />
            <PoleDanych ref={telefon} nazwa="Telefon" pole="telefon" type="tel" inputMode="tel" maxLength={20} zle={blad === "telefon"} wpisano={popraw} />
          </div>
          <Zmyslone
            wypelnij={() => {
              const p = losowyPacjent();
              wpiszPole("imie", p.imie);
              wpiszPole("telefon", p.telefon);
              popraw();
            }}
          />
        </>
      ) : (
        <p className="mt-1 break-words text-cichy">
          {pola.imie.trim()}, {pola.telefon.trim()}
          <button type="button" className="odnosnik ml-3 text-sm text-tekst" onClick={() => setWpisuje(true)}>
            Zmień
          </button>
        </p>
      )}
    </KartaPol>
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
    >
      <PoleDanych ref={email} nazwa="E-mail" pole="email" type="email" inputMode="email" maxLength={80} zle={zly} wpisano={() => setZly(false)} />
      <Zmyslone
        wypelnij={() => {
          wpiszPole("email", zmyslonyEmail(/^\p{L}+$/u.test(imie) ? imie : losowyPacjent().imie));
          setZly(false);
        }}
      />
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
        <button type="button" className="czat-wybor mt-2.5 w-full" onClick={nieMamWizyty}>
          Nie mam jeszcze wizyty
        </button>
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
      <p className="mt-3 text-sm text-cichy">
        W demo numer można podejrzeć <Link href="/panel" className="odnosnik text-tekst">w&nbsp;panelu kliniki</Link>.
      </p>
    </KartaPol>
  );
}

function KtoraWizyta() {
  const stan = useRozmowa();
  const [nowa] = useState(swieza);
  return (
    <div className={`czat-karta grid gap-2.5 ${nowa ? "czat-wchodzi" : ""}`}>
      {wizytyNaNumer(stan, stan.zmiana?.numer ?? "").map((w) => (
        <button key={w.id} type="button" className="czat-wybor justify-start text-left" onClick={() => wybierzWizyte(w.id)}>
          {zWielkiej(opisTerminu(w.termin))}
        </button>
      ))}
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
function Potwierdzenie({ wizyta, tekst, biezaca, zmieniana }: { wizyta: Wizyta; tekst: string; biezaca: boolean; zmieniana: boolean }) {
  const dokad = [wizyta.telefon && `SMS-em na numer ${wizyta.telefon.replace(/ /g, "\u00a0")}`, wizyta.email && `e\u2011mailem na adres ${wizyta.email}`].filter(Boolean).join(" i ");
  return (
    <>
      <div id={ID_POTWIERDZENIA} data-biezaca={biezaca || undefined} className="czat-karta czat-zapisana">
        <h3 className="czat-karta-tytul">{tekst.replace(/ (we?|o) /g, " $1\u00a0")}</h3>
        <p className="mt-1 break-words">{[wizyta.imie, wizyta.telefon].filter(Boolean).join(", ") || wizyta.email}</p>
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
