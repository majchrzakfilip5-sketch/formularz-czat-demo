import Link from "next/link";
import { dzienTygodnia, dzienMiesiaca, godzina } from "@/lib/kalendarz";
import type { Stan } from "@/lib/magazyn";
import { notatka } from "@/lib/opis";

const KIEDY = ["w niedzielę", "w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę"];

export function Umowione({ stan }: { stan: Stan }) {
  const { termin, kontakt } = stan;
  if (!termin || !kontakt) return null;
  return (
    <div className="animate-wejscie">
      <p
        tabIndex={-1}
        data-fokus
        className="max-w-[14ch] text-[clamp(2.25rem,4.9vw,4.75rem)] leading-[1.02] font-medium tracking-[-0.04em] text-balance outline-none"
      >
        Do zobaczenia {KIEDY[dzienTygodnia(termin.dzien)]} o&nbsp;{godzina(termin.start)}
      </p>
      <p className="mt-6 text-xl md:text-2xl">
        {kontakt.imie}, {dzienMiesiaca(termin.dzien)}
      </p>
      <p className="mt-5 max-w-[48ch] text-na-scenie-2">
        Dentysta przeczyta przed wizytą: {notatka(stan.lead).join(" ")}
      </p>
      <p className="mt-3 max-w-[48ch] text-na-scenie-2">To demo, więc ta wizyta istnieje tylko w&nbsp;Twojej przeglądarce.</p>
      <Link href="/panel" className="przycisk mt-8">
        Zobacz, co widzi dentysta
      </Link>
    </div>
  );
}
