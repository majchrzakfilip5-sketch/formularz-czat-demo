// Zdjęcia do hero: ten sam ząb w porcelanie (dwa ustawienia świateł) i ze szkła. Do sekcji o wizycie: ząb z lusterkiem.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zloz } from './zloz.mjs';
const TU = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.env.PLAYWRIGHT ?? TU, 'x.js'))('playwright-core');
const sharp = createRequire(import.meta.url)('sharp');
const lin = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));

/** Softbox: środek, kierunek na ząb, połowa szerokości i wysokości, moc. */
function softbox(c, cel, sz, wy, moc) {
  const n = cel.map((v, i) => v - c[i]), l = Math.hypot(...n), f = n.map((v) => v / l);
  const x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const gora = Math.abs(f[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0];
  const p = x(f, gora), lp = Math.hypot(...p), pr = p.map((v) => v / lp), up = x(pr, f);
  // u × v ma wskazywać na ząb
  return [[...c, moc], [...up.map((v) => v * wy), 0], [...pr.map((v) => v * sz), 0]];
}
const Z = [0, -0.1, 0];
const SWIATLA = [
  softbox([-4.4, 1.6, 3.0], Z, 0.75, 2.9, 14),    // 0 główne z lewej, wysoki pas
  softbox([-0.6, 3.4, 5.0], Z, 1.3, 1.3, 9),      // 1 od przodu
  softbox([4.0, 1.4, 3.6], Z, 0.9, 2.9, 12),     // 2 główne z prawej
  softbox([3.4, 1.0, -2.4], Z, 0.35, 2.4, 26),    // 3 kontra z tyłu, prawa krawędź
  softbox([0.6, 5.4, -0.6], [0.9, -0.4, -3.4], 2.2, 1.5, 8), // 4 górne, maluje poświatę na tle
].flat();
export const KOLORY = {
  porcelana: { uTlo: lin('#c6cbd0'), uPokoj: [0.36, 0.38, 0.40] },
  grafit: { uTlo: lin('#33363b'), uPokoj: [0.05, 0.053, 0.058] },
  kobalt: { uTlo: lin('#304f9e'), uPokoj: [0.08, 0.10, 0.17] },
};
/** Światła w kolejności: lewe, przednie, prawe, kontra, górne, otoczenie. A i B to dwa ustawienia, między którymi przechodzi strona. */
export const SKLAD = {
  porcelana: { A: [1.1, 0.25, 0.30, 1, 0.7, 0.6], B: [0.30, 0.25, 1.15, 0.6, 0.7, 0.6], S: [0.7, 0.2, 0.5, 1, 0.8, 0.7], eksp: 0.64 },
  grafit: { A: [1, 0.22, 0.26, 1.2, 1.5, 1], B: [0.24, 0.22, 1.1, 0.7, 1.5, 1], S: [0.8, 0.1, 0.5, 1.3, 1.6, 1.4], eksp: 0.6 },
  kobalt: { A: [1, 0.22, 0.28, 1.1, 1.3, 1], B: [0.26, 0.22, 1.1, 0.6, 1.3, 1], S: [0.7, 0.1, 0.45, 1.1, 1.3, 1.2], eksp: 0.62 },
};
/** Lusterko wisi nad zębem i pochyla się nad koroną, żeby na pierwszy rzut oka było jasne, że odbija ją z góry. */
function lusterko(c, promien, [odl, wysCelu, elewacja], trzonek) {
  const norm = (v) => v.map((x) => x / Math.hypot(...v)), KORONA = [0, 0.30, -0.08];
  const oko = [0, wysCelu + odl * Math.sin(elewacja), odl * Math.cos(elewacja)];
  const a = norm(oko.map((v, i) => v - c[i])), b = norm(KORONA.map((v, i) => v - c[i]));
  return [[...c, promien], [...norm(a.map((v, i) => v + b[i])), 0], [...norm(trzonek), 3.2]];
}
const KAMERA_WIZYTY = [4.4, 0.70, 0.17, 0.31];
/** Poziomy na komputer: ząb z prawej. Pionowy na telefon: ząb pod tekstem. */
const KADRY = {
  poziom: { prop: 9 / 16, uKam: [6.4, 0.13, 0.26, 0.142], uKadr: [0.76, -0.10, 5.6, 0.03], uZab: [0.85, 0.26, -2.6, 0], uSw: SWIATLA },
  pion: { prop: 16 / 9, uKam: [6.4, 0.13, 0.26, 0.235], uKadr: [0.02, -0.42, 5.6, 0.03], uZab: [0.85, 0.26, -2.6, 0], uSw: SWIATLA },
  wizyta: { prop: 8 / 7, uKam: KAMERA_WIZYTY, uKadr: [0, 0, 4.3, 0.022], uZab: [0.85, 0.26, -2.6, 0], uSw: SWIATLA, uLus: lusterko([0.08, 1.28, -0.06], 0.72, KAMERA_WIZYTY, [0.72, 0.62, 0.32]) },
};

/** PLAYWRIGHT=folder node render/studio.mjs <szerokość> <próbki> <folder> <kolory> <kadry> <szerokość wyniku> */
const [szer = '960', probki = '60', dokad = 'studio', ktore = Object.keys(KOLORY).join(), kadry = 'poziom,pion', wynik = szer] = process.argv.slice(2);
mkdirSync(dokad, { recursive: true });
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage();
await p.setContent(readFileSync(join(TU, 'studio.html'), 'utf8'));
const s3 = readFileSync(join(TU, 'scena3.glsl'), 'utf8');
const ksztalty = s3.slice(s3.indexOf('// ---------- klocki'), s3.indexOf('// ---------- siekacz'));
await p.evaluate(([a, c]) => window.start(a, c), [readFileSync(join(TU, 'studio.glsl'), 'utf8').replace('//KSZTALTY', ksztalty), readFileSync(join(TU, 'odszum.glsl'), 'utf8')]);
const nadpis = JSON.parse(process.env.KADR ?? '{}');
for (const kolor of ktore.split(',')) for (const kadr of kadry.split(',')) for (const szklo of process.env.SZKLO ? [true] : kadr === 'wizyta' ? [false] : [false, true]) {
  const { prop, ...k } = { ...KADRY[kadr], ...nadpis }, w = kadr === 'pion' ? Math.round(+szer * 0.5) : +szer, h = Math.round(w * prop / 2) * 2;
  const ms = await p.evaluate((k) => window.licz(k), { ...k, ...KOLORY[kolor], szklo, w, h, probki: szklo ? Math.round(+probki * 1.5) : +probki });
  if (process.env.MASKA) {
    const m = Buffer.from(await p.evaluate(() => window.maska()), 'base64');
    await sharp(m, { raw: { width: w, height: h, channels: 1 } }).flip().resize({ width: kadr === 'pion' ? Math.round(+wynik * 0.5) : +wynik }).toColourspace('b-w').png().toFile(join(dokad, `maska-${kadr}.png`));
    break;
  }
  const swiatla = [];
  for (let i = 0; i < 6; i++) {
    const dane = await p.evaluate(([n, s]) => window.obraz(n, s), [i, szklo ? [0.5, 0.3] : [0.6, 0.4, 0.25]]);
    swiatla.push(Buffer.from(dane, 'base64'));
  }
  const s = SKLAD[kolor], wy = kadr === 'pion' ? Math.round(+wynik * 0.5) : +wynik;
  for (const [nazwa, wagi] of szklo ? [['szklo', s.S]] : [['lewe', s.A], ['prawe', s.B]]) {
    const obraz = zloz(swiatla, w, h, wagi, s.eksp).flip().resize({ width: wy, kernel: 'lanczos3' });
    await obraz.png({ compressionLevel: 4 }).toFile(join(dokad, `${kolor}-${kadr}-${nazwa}.png`));
  }
  console.log(kolor, kadr, szklo ? 'szkło' : 'porcelana', Math.round(ms / 1000), 's');
}
await b.close();
