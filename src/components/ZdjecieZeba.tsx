"use client";

import { useEffect, useRef, useState } from "react";
import { Studio, type Kadr } from "./studio";

const plik = (kadr: "poziom" | "pion", szer: number) => `/studio/${kadr}-lewe-${szer}.jpg ${szer}w`;

/** Środek korony na zdjęciu: tam sam krąży rentgen, gdy nie ma myszy. */
const KORONA = { poziom: { x: 0.7, y: 0.5 }, pion: { x: 0.52, y: 0.75 } };

/**
 * Zdjęcie zęba w studiu. Zwykły obraz widać od razu i wszędzie, a jeśli przeglądarka ma kartę graficzną,
 * na wierzch wchodzi płótno: światło idzie za kursorem, a pod nim działa rentgen.
 */
export function ZdjecieZeba() {
  const obraz = useRef<HTMLImageElement>(null);
  const plotno = useRef<HTMLCanvasElement>(null);
  const [gotowe, setGotowe] = useState(false);

  useEffect(() => {
    const img = obraz.current;
    const el = plotno.current;
    if (!img || !el) return;
    const bezRuchu = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zMysza = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let studio: Studio | undefined;
    let pobieranie = new AbortController();
    let wczytany = "";
    let kadr: Kadr | undefined;
    let ustawienie: "poziom" | "pion" = "poziom";
    let petla = 0;
    let widoczny = false;
    let start = 0;
    let poprzednia = 0;
    let mysz: { x: number; y: number } | null = null;
    const u = { x: 0, y: 0, promien: 0, swiatlo: 0, fala: 0 };

    const zmierz = () => {
      const szer = el.clientWidth;
      const wys = el.clientHeight;
      if (!studio || !szer || !img.naturalWidth) return;
      const s = Math.max(szer / img.naturalWidth, wys / img.naturalHeight);
      const w = img.naturalWidth * s;
      const h = img.naturalHeight * s;
      const [px, py] = getComputedStyle(img).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
      ustawienie = img.naturalWidth > img.naturalHeight ? "poziom" : "pion";
      kadr = { szer, wys, w, h, x: (szer - w) * px, y: (wys - h) * py };
      studio.ustaw(kadr);
    };

    const klatka = (czas: number) => {
      petla = requestAnimationFrame(klatka);
      if (!studio || !kadr) return;
      const dt = Math.min(64, czas - (poprzednia || czas));
      poprzednia = czas;
      start ||= czas;
      const t = (czas - start) / 1000;
      const r = el.getBoundingClientRect();
      const wZasiegu = mysz && mysz.y > r.top && mysz.y < r.bottom;

      // Bez myszy rentgen po chwili sam przesuwa się po koronie. Z myszą idzie za kursorem.
      const sam = !mysz && !bezRuchu && t > 1.6;
      const cel = wZasiegu
        ? { x: mysz!.x - r.left, y: mysz!.y - r.top }
        : {
            x: kadr.x + kadr.w * (KORONA[ustawienie].x + Math.sin(t * 0.5) * (ustawienie === "poziom" ? 0.075 : 0.2)),
            y: kadr.y + kadr.h * (KORONA[ustawienie].y + Math.sin(t * 0.83) * 0.09),
          };
      const rozmiar = kadr.h * (ustawienie === "poziom" ? 0.25 : 0.15);
      const plynnie = (ms: number) => 1 - Math.exp(-dt / ms);
      if (u.promien < 1) {
        u.x = cel.x;
        u.y = cel.y;
      } else if (wZasiegu || sam) {
        u.x += (cel.x - u.x) * plynnie(70);
        u.y += (cel.y - u.y) * plynnie(70);
      }
      u.promien += ((wZasiegu || sam ? rozmiar : 0) - u.promien) * plynnie(200);
      const swiatlo = bezRuchu ? 0 : wZasiegu ? Math.min(0.8, Math.max(0, (cel.x / kadr.szer - 0.25) / 0.6)) : zMysza ? 0 : 0.5 - Math.cos(t * 0.35) * 0.5;
      u.swiatlo += (swiatlo - u.swiatlo) * plynnie(260);
      u.fala = bezRuchu ? 0 : Math.min(1, Math.max(0, (-r.top / r.height - 0.06) / 0.5)) * 1.3;
      studio.rysuj(u);
    };

    const pusc = () => {
      cancelAnimationFrame(petla);
      poprzednia = 0;
      if (widoczny && studio && kadr) petla = requestAnimationFrame(klatka);
    };

    /** Zawsze te same pliki, które przeglądarka wybrała dla zwykłego obrazu. */
    const wczytaj = async () => {
      const adres = img.currentSrc;
      if (!adres || adres === wczytany) return;
      wczytany = adres;
      pobieranie.abort();
      pobieranie = new AbortController();
      const { signal } = pobieranie;
      try {
        studio ??= new Studio(el);
        await studio.wczytaj([adres, adres.replace("-lewe-", "-prawe-"), adres.replace("-lewe-", "-szklo-").replace(".jpg", ".webp")], signal);
        if (signal.aborted) return;
        zmierz();
        if (kadr) studio.rysuj(u);
        setGotowe(true);
        pusc();
      } catch {
        // Zostaje zwykłe zdjęcie.
        if (!signal.aborted) setGotowe(false);
      }
    };

    const ruch = (e: PointerEvent) => {
      if (e.pointerType === "mouse") mysz = { x: e.clientX, y: e.clientY };
    };
    const zgubiony = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(petla);
      studio = undefined;
      setGotowe(false);
    };
    const rozmiary = new ResizeObserver(() => {
      zmierz();
      if (studio && kadr) studio.rysuj(u);
    });
    const widac = new IntersectionObserver(([w]) => {
      widoczny = w.isIntersecting;
      pusc();
    });

    img.addEventListener("load", wczytaj);
    if (img.complete) void wczytaj();
    window.addEventListener("pointermove", ruch, { passive: true });
    el.addEventListener("webglcontextlost", zgubiony);
    rozmiary.observe(el);
    widac.observe(el);
    return () => {
      pobieranie.abort();
      cancelAnimationFrame(petla);
      img.removeEventListener("load", wczytaj);
      window.removeEventListener("pointermove", ruch);
      el.removeEventListener("webglcontextlost", zgubiony);
      rozmiary.disconnect();
      widac.disconnect();
      studio?.zamknij();
    };
  }, []);

  return (
    <div className="studio absolute inset-0">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" sizes="100vw" srcSet={`${plik("pion", 828)}, ${plik("pion", 1280)}`} />
        <img
          ref={obraz}
          src="/studio/poziom-lewe-1600.jpg"
          srcSet={`${plik("poziom", 1600)}, ${plik("poziom", 2560)}`}
          sizes="100vw"
          alt="Porcelanowy ząb trzonowy w świetle studyjnym"
          fetchPriority="high"
          className="kadr-studia absolute inset-0 size-full object-cover"
        />
      </picture>
      <canvas
        ref={plotno}
        aria-hidden="true"
        className={`absolute inset-0 size-full transition-opacity duration-500 ${gotowe ? "" : "opacity-0"}`}
      />
    </div>
  );
}
