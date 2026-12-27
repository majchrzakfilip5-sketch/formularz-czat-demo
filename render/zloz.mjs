// Miesza światła policzone przez studio.html i wywołuje z nich zdjęcie.
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');
const T = Float32Array.from({ length: 256 }, (_, v) => { const y = Math.min((v / 255) ** 2.2, 0.996); return y / (1 - y); });

export function zloz(swiatla, w, h, wagi, eksp) {
  const n = w * h * 4, wyn = Buffer.alloc(w * h * 3), waga = wagi.map((x) => x * eksp);
  for (let i = 0, o = 0; i < n; i += 4) for (let c = 0; c < 3; c++, o++) {
    let x = 0;
    for (let k = 0; k < waga.length; k++) if (waga[k]) x += T[swiatla[k][i + c]] * waga[k];
    x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    x = Math.min(1, Math.max(0, x));
    // ziarno pół stopnia jasności: gładkie tło nie dzieli się na pasy
    wyn[o] = Math.min(255, Math.max(0, 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) + Math.random()));
  }
  return sharp(wyn, { raw: { width: w, height: h, channels: 3 } });
}
