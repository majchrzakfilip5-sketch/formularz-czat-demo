import type { Metadata } from "next";
import { Naglowek } from "@/components/Naglowek";
import { PanelKliniki } from "@/components/PanelKliniki";

export const metadata: Metadata = { title: "Panel kliniki. Kalendarz dentysty" };

export default function StronaPanelu() {
  return (
    <div className="min-h-svh bg-tlo">
      <Naglowek strona="panel" />
      <main className="szer pt-8 pb-24 md:pt-14">
        <h1 className="text-[clamp(2.75rem,6.4vw,6.5rem)] leading-[0.95] tracking-[-0.045em]">Kalendarz dentysty</h1>
        <p className="mt-6 max-w-[52ch] text-cichy md:text-xl md:leading-normal">
          Wizyty na ciemniejszym tle umówił asystent. Kliknij jedną z&nbsp;nich, żeby przeczytać notatkę. Twoje wizyty widać tylko w&nbsp;tej
          przeglądarce.
        </p>
        <PanelKliniki />
      </main>
    </div>
  );
}
