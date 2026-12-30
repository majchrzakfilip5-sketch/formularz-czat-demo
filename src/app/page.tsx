import Image from "next/image";
import Link from "next/link";
import { Cennik } from "@/components/Cennik";
import { Hero } from "@/components/Hero";
import { Naglowek } from "@/components/Naglowek";
import { PrzyciskWizyty } from "@/components/PrzyciskWizyty";
import { Umawianie } from "@/components/Umawianie";
import lusterko from "../../public/studio/wizyta.webp";

const WIZYTA = [
  ["Opis problemu", "Wystarczy jedno zdanie i kilka krótkich odpowiedzi.", ""],
  ["Wybór godziny", "Kalendarz otwiera się w trakcie rozmowy, a wybrany termin od razu do niego trafia.", "lg:ml-[12%]"],
  ["Plan i cena", "Dentysta zna już sprawę z rozmowy. Leczenie zaczyna się dopiero po zgodzie pacjenta.", "lg:ml-[24%]"],
];

export default function Strona() {
  return (
    <>
      <div className="bg-scena text-na-scenie">
        <Naglowek />
      </div>

      <main>
        <div className="bg-scena text-na-scenie">
          <Hero />
          <Umawianie />
        </div>

        <div className="relative bg-tlo">
          <Cennik />
        </div>

        <section id="wizyta" className="scroll-mt-10 bg-plat">
          <div className="szer pt-16 pb-16 md:pt-20 md:pb-20">
            <h2 className="text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] tracking-[-0.045em]">Jak wygląda wizyta</h2>
            <div className="mt-8 grid gap-x-16 gap-y-10 md:mt-12 lg:grid-cols-[7fr_5fr]">
              <ol className="grid content-between gap-y-8">
                {WIZYTA.map(([nazwa, opis, wciecie]) => (
                  <li key={nazwa} className={wciecie}>
                    <h3 className="text-3xl tracking-[-0.03em] md:text-5xl">{nazwa}</h3>
                    <p className="mt-3 max-w-[36ch] text-cichy md:mt-4 md:text-xl md:leading-normal">{opis}</p>
                  </li>
                ))}
              </ol>
              <Image src={lusterko} alt="Porcelanowy ząb, a nad nim pochylone lusterko dentystyczne, w którym widać koronę z góry" unoptimized className="aspect-[5/4] w-full rounded object-cover" />
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-scena text-na-scenie">
        <div className="szer pt-24 pb-10 md:pt-40">
          <h2 className="max-w-[12ch] text-[clamp(2.75rem,8vw,8.5rem)] leading-[0.95] tracking-[-0.045em]">Najprościej od&nbsp;razu napisać</h2>
          <PrzyciskWizyty className="mt-10 md:mt-14" />
          <div className="mt-24 grid gap-x-16 gap-y-5 text-sm text-na-scenie-2 md:mt-40 md:grid-cols-[2fr_1fr_auto] md:items-end">
            <p className="max-w-[44ch]">Strona demonstracyjna. Ta klinika nie istnieje, a&nbsp;ceny i&nbsp;wizyty w&nbsp;kalendarzu są przykładowe.</p>
            <p>
              pon.-pt. 8:00-20:00
              <br />
              sob. 9:00-14:00
            </p>
            <Link href="/kod" className="justify-self-start rounded border border-current px-5 py-2.5 text-base font-medium text-na-scenie transition-colors duration-200 hover:bg-na-scenie hover:text-scena">
              Kod
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
