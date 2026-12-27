"use client";

import { useState } from "react";
import { umowWizyte } from "@/lib/magazyn";

const poprawneImie = (v: string) => v.trim().length >= 2;
const poprawnyTelefon = (v: string) => /^(\+48)?\d{9}$/.test(v.replace(/\s/g, ""));

export type DaneKontaktowe = { imie: string; telefon: string };

type Props = {
  /** Trzymane w rozmowie, żeby zmiana godziny nie kasowała wpisanych danych. */
  dane: DaneKontaktowe;
  ustaw: (dane: DaneKontaktowe) => void;
  zmienGodzine: () => void;
  umow: (co: () => void) => void;
};

export function Kontakt({ dane, ustaw, zmienGodzine, umow }: Props) {
  const { imie, telefon } = dane;
  const [sprawdzone, setSprawdzone] = useState(false);

  const bledy = {
    imie: sprawdzone && !poprawneImie(imie) ? "Wpisz co najmniej 2 znaki." : null,
    telefon: sprawdzone && !poprawnyTelefon(telefon) ? "Wpisz 9 cyfr, na przykład 500 000 000." : null,
  };

  function wyslij(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSprawdzone(true);
    const zle = !poprawneImie(imie) ? "imie" : !poprawnyTelefon(telefon) ? "telefon" : null;
    if (zle) (e.currentTarget.elements.namedItem(zle) as HTMLElement).focus();
    else umow(() => umowWizyte({ imie: imie.trim(), telefon: telefon.trim() }));
  }

  return (
    <form onSubmit={wyslij} noValidate className="mt-6 animate-wejscie px-0.5 pb-1">
      <div className="grid gap-4 sm:grid-cols-2">
        <Pole nazwa="imie" etykieta="Imię" wartosc={imie} ustaw={(v) => ustaw({ ...dane, imie: v })} blad={bledy.imie} fokus />
        <Pole nazwa="telefon" etykieta="Telefon" typ="tel" wartosc={telefon} ustaw={(v) => ustaw({ ...dane, telefon: v })} blad={bledy.telefon} />
      </div>
      <p className="mt-4 text-na-scenie-2">
        To demo, więc nie podawaj prawdziwych danych.{" "}
        <button
          type="button"
          className="odnosnik text-na-scenie"
          onClick={() => ustaw({ imie: "Anna Testowa", telefon: "500 000 000" })}
        >
          Wstaw przykładowe dane
        </button>
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3">
        <button type="submit" className="przycisk">
          Umów wizytę
        </button>
        <button type="button" className="odnosnik py-2" onClick={zmienGodzine}>
          Zmień godzinę
        </button>
      </div>
    </form>
  );
}

type PoleProps = {
  nazwa: string;
  etykieta: string;
  typ?: string;
  wartosc: string;
  ustaw: (v: string) => void;
  blad: string | null;
  fokus?: boolean;
};

function Pole({ nazwa, etykieta, typ = "text", wartosc, ustaw, blad, fokus }: PoleProps) {
  return (
    <div>
      <label htmlFor={nazwa} className="block font-medium">
        {etykieta}
      </label>
      <input
        id={nazwa}
        name={nazwa}
        type={typ}
        value={wartosc}
        onChange={(e) => ustaw(e.target.value)}
        maxLength={60}
        autoComplete="off"
        aria-invalid={blad !== null}
        aria-describedby={blad ? `${nazwa}-blad` : undefined}
        data-fokus={fokus || undefined}
        className="mt-1.5 h-14 w-full rounded bg-pole px-4 text-xl text-na-scenie outline-offset-0 outline-na-scenie focus:outline-2"
      />
      {blad && (
        <p id={`${nazwa}-blad`} role="alert" className="mt-1.5">
          {blad}
        </p>
      )}
    </div>
  );
}
