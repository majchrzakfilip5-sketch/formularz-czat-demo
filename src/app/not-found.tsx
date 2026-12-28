import type { Metadata } from "next";
import Link from "next/link";
import { Naglowek } from "@/components/Naglowek";
import { ZdjecieZeba } from "@/components/ZdjecieZeba";

export const metadata: Metadata = { title: "Nie ma takiej strony. Klinika" };

export default function BrakStrony() {
  return (
    <div className="flex min-h-[calc(100svh-var(--pasek))] flex-col bg-scena text-na-scenie">
      <Naglowek />
      <main className="relative -mt-16 flex min-h-[46rem] flex-1 flex-col overflow-clip pt-16 md:-mt-20 md:min-h-[34rem] md:pt-20 landscape:min-h-[34rem]">
        <ZdjecieZeba />
        <div className="szer pointer-events-none relative flex flex-1 flex-col landscape:justify-center landscape:pb-[7svh]">
          <h1 className="-ml-[0.04em] max-w-[8ch] pt-8 text-[clamp(2.9rem,6.3vw,8.5rem)] leading-[0.96] tracking-[-0.05em] portrait:md:pt-14 portrait:md:text-[5.5rem] landscape:pt-0">
            Nie ma takiej strony
          </h1>
          <p className="mt-6 max-w-[31ch] text-lg leading-snug text-na-scenie-2 md:mt-9 md:text-[1.4rem]">
            Adres jest błędny albo strona została przeniesiona.
          </p>
          <Link href="/" className="przycisk pointer-events-auto relative z-10 mt-6 w-fit md:mt-9">
            Strona główna
          </Link>
        </div>
      </main>
    </div>
  );
}
