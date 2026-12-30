import { PrzyciskWizyty } from "./PrzyciskWizyty";
import { ZdjecieZeba } from "./ZdjecieZeba";

const WIERSZE = ["Dentysta,", "który najpierw", "słucha"];

export function Hero() {
  return (
    <section className="relative -mt-16 overflow-clip pt-16 md:-mt-20 md:pt-20">
      <ZdjecieZeba />
      <div className="szer pointer-events-none relative flex min-h-[max(46rem,calc(100svh-4rem-var(--pasek)))] flex-col md:min-h-[max(34rem,calc(100svh-5rem-var(--pasek)))] landscape:min-h-[max(34rem,calc(100svh-5rem-var(--pasek)))] landscape:justify-center landscape:pb-[15svh]">
        <h1 className="-ml-[0.04em] pt-8 text-[clamp(2.9rem,5.5vw,7.5rem)] leading-[0.96] tracking-[-0.05em] portrait:md:pt-14 portrait:md:text-[5.5rem] landscape:pt-0">
          {WIERSZE.map((w, i) => (
            <span key={w} className="-mb-[0.2em] block overflow-clip pb-[0.2em]">
              <span className="block animate-linia" style={{ animationDelay: `${i * 90}ms` }}>
                {w}
              </span>
            </span>
          ))}
        </h1>
        <p className="mt-6 max-w-[31ch] animate-wejscie text-lg leading-snug text-na-scenie-2 [animation-delay:380ms] md:mt-9 md:text-[1.4rem]">
          Proszę napisać, co się dzieje. Po&nbsp;krótkiej rozmowie termin jest w&nbsp;kalendarzu.
        </p>
        <div className="pointer-events-auto relative z-10 mt-6 w-fit animate-wejscie [animation-delay:480ms] md:mt-9">
          <PrzyciskWizyty />
        </div>
      </div>
    </section>
  );
}
