import Image from "next/image";
import { ViewTransition } from "react";
import { Cennik } from "@/components/Cennik";
import { Hero } from "@/components/Hero";
import { KalendarzPacjenta } from "@/components/KalendarzPacjenta";
import { Naglowek } from "@/components/Naglowek";
import { PrzyciskWizyty } from "@/components/PrzyciskWizyty";
import { Rozmowa } from "@/components/Rozmowa";
import lusterko from "../../public/studio/wizyta.webp";

const WIZYTA = [
  ["Opisujesz problem", "Wystarczy jedno zdanie i kilka krótkich odpowiedzi.", ""],
  ["Wybierasz godzinę", "Widzisz wolne terminy i od razu masz miejsce w kalendarzu.", "lg:ml-[12%]"],
  ["Poznajesz plan i cenę", "Dentysta zna już Twoją sprawę. Leczenie zaczyna się dopiero, gdy się na nie zgodzisz.", "lg:ml-[24%]"],
];

export default function Strona() {
  return (
    <>
      <div className="bg-scena text-na-scenie">
        <Naglowek strona="start" />
      </div>

      <main>
        <div className="bg-scena text-na-scenie">
          <Hero />
          <section id="rozmowa" aria-label="Umawianie wizyty" className="relative z-20 scroll-mt-2 lg:scroll-mt-36">
            <div className="szer grid gap-x-16 gap-y-14 pb-20 md:pb-32 lg:grid-cols-[7fr_5fr]">
              <Rozmowa />
              <div className="lg:-mt-32">
                <ViewTransition name="kalendarz" share="kalendarz" default="none">
                  <KalendarzPacjenta />
                </ViewTransition>
              </div>
            </div>
          </section>
        </div>

        <Cennik />

        <section id="wizyta" className="scroll-mt-10 bg-plat">
          <div className="szer pt-24 pb-24 md:pt-36 md:pb-36">
            <h2 className="text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] tracking-[-0.045em]">Jak wygląda wizyta</h2>
            <div className="mt-14 grid gap-x-16 gap-y-14 md:mt-20 lg:grid-cols-[7fr_5fr]">
              <ol className="grid content-between gap-y-14 lg:py-4">
                {WIZYTA.map(([nazwa, opis, wciecie]) => (
                  <li key={nazwa} className={wciecie}>
                    <h3 className="text-3xl tracking-[-0.03em] md:text-5xl">{nazwa}</h3>
                    <p className="mt-3 max-w-[36ch] text-cichy md:mt-4 md:text-xl md:leading-normal">{opis}</p>
                  </li>
                ))}
              </ol>
              <Image src={lusterko} alt="Porcelanowy ząb, a nad nim lusterko dentystyczne z odbiciem jego powierzchni" unoptimized className="aspect-[7/8] w-full rounded object-cover" />
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-scena text-na-scenie">
        <div className="szer pt-24 pb-10 md:pt-40">
          <h2 className="max-w-[12ch] text-[clamp(2.75rem,8vw,8.5rem)] leading-[0.95] tracking-[-0.045em]">Wolisz od&nbsp;razu napisać?</h2>
          <PrzyciskWizyty className="mt-10 md:mt-14" />
          <div className="mt-24 grid gap-x-16 gap-y-5 text-sm text-na-scenie-2 md:mt-40 md:grid-cols-[2fr_1fr]">
            <p className="max-w-[44ch]">Strona demonstracyjna. Ta klinika nie istnieje, a&nbsp;ceny i&nbsp;wizyty w&nbsp;kalendarzu są przykładowe.</p>
            <p>
              pon.-pt. 8:00-20:00
              <br />
              sob. 9:00-14:00
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
