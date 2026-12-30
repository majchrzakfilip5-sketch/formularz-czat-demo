"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useRozmowa } from "@/lib/magazyn";
import { Licznik } from "./Licznik";

/**
 * Pasek nie należy do kliniki, tylko do demo. Dzięki niemu panel dentysty jest osobnym miejscem,
 * do którego pacjent nie ma przejścia, a oglądający może zagrać obie strony i przeczytać, jak to działa.
 */
export function PasekDemo() {
  const adres = usePathname();
  const [naPanelu, naKodzie] = [adres === "/panel", adres === "/kod"];
  const trwa = useRozmowa().wiadomosci.length > 0;
  return (
    <nav aria-label="Strony demo" data-pasek className="sticky top-0 z-50 h-(--pasek) bg-pasek text-sm text-mgla">
      <div className="szer flex h-full items-end gap-1">
        <p className="mr-4 self-center max-md:hidden">Demo: formularz, który zamienia się w&nbsp;czat</p>
        <Zakladka href={trwa ? "/#rozmowa" : "/"} aktywna={!naPanelu && !naKodzie} kolor="bg-scena text-na-scenie">
          <span className="max-sm:hidden">Strona kliniki</span>
          <span className="sm:hidden">Strona</span>
        </Zakladka>
        <Zakladka href="/panel" aktywna={naPanelu} kolor="panel bg-tlo text-tekst">
          Panel kliniki
          <Licznik />
        </Zakladka>
        <Zakladka href="/kod" aktywna={naKodzie} kolor="bg-tlo text-tekst">
          Kod
        </Zakladka>
      </div>
    </nav>
  );
}

type Props = { href: string; aktywna: boolean; kolor: string; children: ReactNode };

/** Aktywna zakładka ma kolor strony pod nią, jak karta w przeglądarce. */
const Zakladka = ({ href, aktywna, kolor, children }: Props) => (
  <Link
    href={href}
    aria-current={aktywna ? "page" : undefined}
    className={`flex h-9 items-center gap-2.5 rounded-t-[7px] px-4 font-medium -outline-offset-2 transition-colors duration-200 ${
      aktywna ? kolor : "hover:bg-akcent hover:text-tlo"
    }`}
  >
    {children}
  </Link>
);
