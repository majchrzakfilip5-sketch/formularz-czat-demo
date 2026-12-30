import type { Metadata } from "next";
import { PanelKliniki } from "@/components/PanelKliniki";

export const metadata: Metadata = { title: "Panel kliniki. Kalendarz dentysty" };

export default function StronaPanelu() {
  return (
    <div className="panel overflow-x-clip min-h-[calc(100svh-var(--pasek))] bg-tlo text-tekst">
      <main className="szer animate-wejscie md:animate-panel pt-7 pb-20 md:pt-9">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <h1 className="text-3xl md:text-4xl">Panel kliniki</h1>
          <p className="text-cichy">Widzi go tylko dentysta. Na zielono są wizyty umówione na stronie, po kliknięciu widać notatkę z rozmowy.</p>
        </div>
        <PanelKliniki />
      </main>
    </div>
  );
}
