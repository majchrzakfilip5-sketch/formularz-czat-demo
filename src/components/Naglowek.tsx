"use client";

import Link from "next/link";
import { useRef } from "react";

const KOD = "https://github.com/majchrzakfilip5-sketch/klinika";
const LINKI = [
  { href: "/#cennik", nazwa: "Usługi i ceny" },
  { href: "/#wizyta", nazwa: "Wizyta" },
  { href: "/panel", nazwa: "Panel kliniki" },
  { href: KOD, nazwa: "Kod" },
];

export function Naglowek({ strona }: { strona: "start" | "panel" }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const biezacy = (href: string) => (strona === "panel" && href === "/panel" ? ("page" as const) : undefined);
  const nowaKarta = (href: string) => (href === KOD ? { target: "_blank", rel: "noopener" } : {});
  const zamknij = () => menu.current?.removeAttribute("open");

  return (
    <header className="relative z-30">
      <div className="szer flex h-16 items-center gap-4 md:h-20">
        <Link href="/" className="text-2xl font-medium tracking-tight">
          Klinika
        </Link>
        <p className={`mr-auto translate-y-[2px] text-xs ${strona === "start" ? "text-na-scenie-2" : "text-cichy"}`}>
          strona demo
        </p>
        <nav aria-label="Główna" className="hidden gap-9 md:flex">
          {LINKI.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={biezacy(l.href)}
              {...nowaKarta(l.href)}
              className="relative py-2 after:absolute after:inset-x-0 after:bottom-1 after:h-px after:origin-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-miekko hover:after:origin-left hover:after:scale-x-100 aria-[current]:after:scale-x-100"
            >
              {l.nazwa}
              {l.href === KOD && <span className="sr-only"> na GitHubie, w nowej karcie</span>}
            </Link>
          ))}
        </nav>
        <details ref={menu} className="md:hidden">
          <summary className="list-none py-2 [&::-webkit-details-marker]:hidden">Menu</summary>
          <nav
            aria-label="Główna, wersja mobilna"
            className="absolute inset-x-0 top-full bg-tlo px-4 py-4 text-3xl font-medium tracking-tight text-akcent"
          >
            {LINKI.map((l) => (
              <Link key={l.href} href={l.href} aria-current={biezacy(l.href)} {...nowaKarta(l.href)} onClick={zamknij} className="block py-2.5">
                {l.nazwa}
                {l.href === KOD && <span className="sr-only"> na GitHubie, w nowej karcie</span>}
              </Link>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}
