// Zamienia zdjęcia ze studio.mjs na pliki dla strony. node render/pakuj.mjs <folder> [folder wyjściowy] [kolor]
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const sharp = createRequire(import.meta.url)('sharp');
const [zrodlo, cel = 'public/studio'] = process.argv.slice(2);
mkdirSync(cel, { recursive: true });
const ROZMIARY = { poziom: [2560, 1600], pion: [1280, 828] };
const zadania = [];
const kolor = process.argv[4] ?? 'porcelana';
const wizyta = join(zrodlo, `${kolor}-wizyta-lewe.png`);
if (existsSync(wizyta)) zadania.push(sharp(wizyta).resize({ width: 1400 }).webp({ quality: 90, effort: 6 }).toFile(join(cel, 'wizyta.webp')));
for (const kadr of ['poziom', 'pion']) for (const rodzaj of ['lewe', 'prawe', 'szklo']) for (const szer of ROZMIARY[kadr]) {
  const plik = join(zrodlo, `${kolor}-${kadr}-${rodzaj}.png`);
  if (!existsSync(plik)) continue;
  zadania.push((async () => {
    let o = sharp(plik).removeAlpha().resize({ width: szer, kernel: 'lanczos3' }).sharpen({ sigma: 0.6, m1: 0.4, m2: 1.2 });
    if (rodzaj === 'szklo') {
      // Kanał alfa mówi stronie, gdzie jest ząb. Lekko poszerzony, żeby kontur nie był obcięty.
      const { data, info } = await o.raw().toBuffer({ resolveWithObject: true });
      const m = await sharp(join(zrodlo, `maska-${kadr}.png`)).resize({ width: info.width, height: info.height, fit: 'fill' }).blur(1.6).linear(4, 0).toColourspace('b-w').raw().toBuffer();
      o = sharp(data, { raw: info }).joinChannel(m, { raw: { width: info.width, height: info.height, channels: 1 } });
    }
    // Gładkie szare tło w WebP dostaje kolorowe pasy, więc zdjęcia z tłem są w JPEG bez uproszczania koloru.
    const plikWynik = join(cel, `${kadr}-${rodzaj}-${szer}.${rodzaj === 'szklo' ? 'webp' : 'jpg'}`);
    const w = await (rodzaj === 'szklo'
      ? o.webp({ quality: 94, alphaQuality: 90, effort: 6, smartSubsample: true, exact: true })
      : o.jpeg({ quality: 93, chromaSubsampling: '4:4:4', mozjpeg: true })
    ).toFile(plikWynik);
    return `${kadr}-${rodzaj}-${szer} ${Math.round(w.size / 1024)} KB`;
  })());
}
console.log((await Promise.all(zadania)).filter((x) => typeof x === 'string').join('\n'));
