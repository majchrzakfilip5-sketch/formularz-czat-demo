#version 300 es
precision highp float;
precision highp int;

uniform vec2 uRes;
uniform int uProbka;
uniform vec4 uKam;      // odległość, wysokość celu, elewacja, kąt widzenia (tan połowy)
uniform vec4 uObiekt;   // obrót Y, pochylenie X, przesunięcie x, przesunięcie y
uniform vec4 uSoczewka; // apertura, odległość ostrości, przechył Z, skala
uniform vec4 uStan;     // kształt (0 trzonowiec, 1 siekacz), przekrój, licówka, ból
uniform vec4 uStan2;    // implant, rozsunięcie, mleczny ząb, połysk
uniform vec4 uMleczny;  // pozycja x, y, obrót, skala
layout(location = 0) out vec4 wynik;
layout(location = 1) out vec4 cechy;
vec4 pierwsza = vec4(0.0);

//WARIANT
const float PI = 3.14159265359;

// ---------- losowość ----------
uint stanRng;
float los() {
  stanRng = stanRng * 747796405u + 2891336453u;
  uint w = ((stanRng >> ((stanRng >> 28u) + 4u)) ^ stanRng) * 277803737u;
  w = (w >> 22u) ^ w;
  return float(w) / 4294967296.0;
}

// ---------- klocki ----------
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float elipsoida(vec3 p, vec3 r) {
  float k0 = length(p / r), k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
float pudelko(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float kapsula(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r;
}
float stozek(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a;
  float l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1.0 / l2;
  vec3 pa = p - a;
  float y = dot(pa, ba), z = y - l2;
  vec3 xx = pa * l2 - ba * y;
  float x2 = dot(xx, xx), y2 = y * y * l2, z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
mat2 obr(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// ---------- trzonowiec ----------
float prostokatXZ(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// wysokość guzka: stożek z zaokrąglonym czubkiem i delikatnymi listwami
float guzek(vec2 p, vec2 c, float top, float nach) {
  vec2 d = p - c;
  float r = length(d);
  return top - nach * (sqrt(r * r + 0.0064) - 0.08);
}
float trzonKorona(vec3 p) {
  vec2 q = p.xz;
  float g[4];
  g[0] = guzek(q, vec2(-0.245, 0.235), 0.735, 0.80);
  g[1] = guzek(q, vec2(0.235, 0.245), 0.710, 0.80);
  g[2] = guzek(q, vec2(-0.235, -0.240), 0.780, 0.84);
  g[3] = guzek(q, vec2(0.225, -0.235), 0.750, 0.84);
  float m1 = -1e3, m2 = -1e3;
  for (int i = 0; i < 4; i++) { if (g[i] > m1) { m2 = m1; m1 = g[i]; } else m2 = max(m2, g[i]); }
  float roz = m1 - m2;                     // zero dokładnie na granicy guzków
  float bruzda = exp(-roz * roz / 0.0011);
  float h = -smin(-m1, -m2, 0.05);
  // listwy brzeżne zamykają powierzchnię żującą z obu stron
  h = -smin(-h, -(0.630 - 1.15 * max(p.x + 0.400, 0.0)), 0.08);
  h = -smin(-h, -(0.615 - 1.15 * max(0.400 - p.x, 0.0)), 0.08);
  h -= 0.040 * bruzda * smoothstep(0.52, 0.30, max(abs(p.x), abs(p.z)));
  // ściana: najszersza w połowie wysokości, węższa przy szyjce i guzkach
  float y = p.y - 0.30;
  float sz = y > 0.0 ? 1.0 - 0.62 * y * y : 1.0 - 0.95 * y * y - 0.05 * smoothstep(0.0, -0.45, y);
  float d = prostokatXZ(q, vec2(0.545, 0.500) * sz, 0.300 * sz);
  d += 0.022 * bruzda * smoothstep(0.16, 0.50, p.y);
  d = smax(d * 0.92, (p.y - h) * 0.70, 0.170);
  // linia szyjki lekko faluje jak w prawdziwym zębie
  float sy = -0.150 - 0.10 * (p.z * p.z - p.x * p.x);
  return smax(d, (sy - p.y) * 0.95, 0.035);
}
float korzen(vec3 p, float strona, float dl, float promien, float wygiecie) {
  const float Y0 = -0.10;
  float t = clamp((Y0 - p.y) / dl, 0.0, 1.0);
  float cx = strona * (0.205 + wygiecie * sin(PI * min(t * 0.92, 1.0)) * 0.13 + 0.02 * t);
  float cz = 0.0;
  float r = promien * pow(1.0 - t, 0.56) * (1.0 - 0.10 * sin(PI * t));
  float y = p.y > Y0 ? p.y - Y0 : min(p.y - (Y0 - dl), 0.0);
  float spl = mix(1.62, 1.18, t);
  return (length(vec3(p.x - cx, (p.z - cz) / spl, y)) - r) * 0.80;
}
float trzonKorzen(vec3 p) {
  float m = korzen(p, -1.0, 1.30, 0.222, 1.0), r = korzen(p, 1.0, 1.20, 0.214, 0.82);
  float t = elipsoida(p - vec3(0.0, -0.14, 0.0), vec3(0.36, 0.36, 0.345));
  return smin(t, smin(m, r, 0.05), 0.13);
}
// miazga i kanały
float kanal(vec3 p, float strona, float dl, float wygiecie) {
  const float Y0 = -0.10;
  float t = clamp((Y0 - p.y) / dl, 0.0, 1.0);
  float cx = strona * (mix(0.165, 0.205, smoothstep(0.0, 0.2, t)) + wygiecie * sin(PI * min(t * 0.92, 1.0)) * 0.13 + 0.02 * t);
  float r = mix(0.072, 0.024, pow(t, 0.75));
  float y = p.y > Y0 ? p.y - Y0 : min(p.y - (Y0 - dl * 0.96), 0.0);
  return (length(vec3(p.x - cx, p.z, y)) - r) * 0.85;
}
float trzonMiazga(vec3 p) {
  float d = elipsoida(p - vec3(0.0, 0.07, 0.0), vec3(0.235, 0.105, 0.19));
  d = smin(d, stozek(p, vec3(-0.165, 0.10, 0.0), vec3(-0.215, 0.30, 0.0), 0.075, 0.016), 0.07);
  d = smin(d, stozek(p, vec3(0.155, 0.10, 0.0), vec3(0.200, 0.28, 0.0), 0.075, 0.016), 0.07);
  d = smin(d, stozek(p, vec3(-0.120, 0.06, 0.0), vec3(-0.168, -0.12, 0.0), 0.090, 0.072), 0.08);
  d = smin(d, stozek(p, vec3(0.120, 0.06, 0.0), vec3(0.168, -0.12, 0.0), 0.090, 0.072), 0.08);
  return smin(d, min(kanal(p, -1.0, 1.30, 1.0), kanal(p, 1.0, 1.20, 0.82)), 0.03);
}

// ---------- siekacz ----------
float kw(float x) { return x * x; }
vec2 siekProfil(float y) {
  // x: środek grubości, y: połowa grubości
  float przod = mix(0.285, 0.345, smoothstep(-0.20, 0.12, y)) - 0.145 * smoothstep(0.05, 1.05, y);
  float tyl = -0.285 - 0.035 * exp(-kw(y / 0.14)) + 0.385 * smoothstep(-0.12, 0.90, y);
  return vec2(przod + tyl, przod - tyl) * 0.5;
}
float siekKorona(vec3 p) {
  float y = p.y;
  vec2 pr = siekProfil(y);
  float sz = mix(0.285, 0.440, smoothstep(-0.24, 0.62, y)) - 0.020 * smoothstep(0.6, 1.0, y);
  float t = max(pr.y, 0.03);
  float zw = mix(0.70, 1.0, smoothstep(pr.x - t, pr.x + t * 0.55, p.z));
  float d = prostokatXZ(vec2(p.x / zw, p.z - pr.x), vec2(sz, t), min(sz, t) * 0.94) * 0.90;
  // dwa ledwo widoczne zagłębienia na powierzchni wargowej
  float f = smoothstep(0.10, 0.70, y) * smoothstep(pr.x, pr.x + 0.05, p.z);
  d += 0.011 * f * (exp(-kw((p.x - 0.135) / 0.06)) + exp(-kw((p.x + 0.135) / 0.06)));
  float x6 = p.x / (p.x > 0.0 ? 0.455 : 0.475); x6 = x6 * x6 * x6; x6 *= x6;
  float h = 0.925 - 0.16 * x6;
  d = smax(d * 0.86, (y - h) * 0.80, 0.075);
  float sy = -0.125 - 0.55 * (p.z * p.z - p.x * p.x);
  return smax(d, (sy - y) * 0.85, 0.035);
}
float siekKorzen(vec3 p, float dl) {
  const float Y0 = -0.08;
  float L = 0.12 + 1.30 * dl;
  float t = clamp((Y0 - p.y) / L, 0.0, 1.0);
  float r = 0.268 * pow(1.0 - t, 0.54);
  float y = p.y > Y0 ? p.y - Y0 : min(p.y - (Y0 - L), 0.0);
  return (length(vec3(p.x - 0.03 * t, y, (p.z + 0.02 * t) * 0.95)) - r) * 0.80;
}

// ---------- implant ----------
float sruba(vec3 p) {
  float t = clamp((-0.42 - p.y) / 1.02, 0.0, 1.0);
  float r = length(p.xz);
  float a = atan(p.z, p.x) / (2.0 * PI);
  float faza = fract(p.y * 9.5 + a);
  float gwint = smoothstep(0.0, 0.32, faza) * (1.0 - smoothstep(0.42, 0.95, faza));
  float rr = mix(0.185, 0.125, t * t) + 0.050 * gwint * smoothstep(0.0, 0.06, t);
  float d = (r - rr) * 0.55;
  d = smax(d, p.y + 0.36, 0.015);
  d = smax(d, -p.y - 1.44, 0.05);
  // nacięcia przy wierzchołku
  vec3 q = p;
  float ka = PI * 2.0 / 3.0;
  float an = atan(q.z, q.x); an = mod(an + ka * 0.5, ka) - ka * 0.5;
  q.xz = r * vec2(cos(an), sin(an));
  d = smax(d, -kapsula(q, vec3(0.215, -1.08, 0.0), vec3(0.15, -1.6, 0.0), 0.05), 0.01);
  return d;
}
float lacznik(vec3 p) {
  float r = length(p.xz), y = p.y;
  float rr = y < -0.10 ? mix(0.135, 0.215, smoothstep(-0.36, -0.10, y)) : mix(0.165, 0.115, smoothstep(-0.08, 0.40, y));
  float d = (r - rr) * 0.7;
  d = smax(d, y - 0.40, 0.03);
  d = smax(d, -y - 0.355, 0.01);
  float an = atan(p.z, p.x), ka = PI / 3.0;
  an = mod(an + ka * 0.5, ka) - ka * 0.5;
  float hex = max(r * cos(an) - 0.085, abs(y + 0.42) - 0.09);
  return min(d, hex);
}

// ---------- materiały ----------
const float M_SZKLIWO = 0.0, M_KORZEN = 1.0, M_ZEBINA = 2.0, M_ZIELEN = 3.0, M_TYTAN = 4.0, M_BOL = 5.0, M_CIECIE = 6.0;

void wez(inout vec2 a, float d, float m) { if (d < a.x) a = vec2(d, m); }

vec2 trzonowiec(vec3 p, float przekroj) {
  vec2 w = vec2(1e3, 0.0);
  float kor = trzonKorona(p), kz = trzonKorzen(p);
  if (przekroj <= 0.0) {
    w = vec2(smin(kor, kz, 0.035), kor < kz ? M_SZKLIWO : M_KORZEN);
    return w;
  }
  float cale = smin(kor, kz, 0.035);
  float z = mix(0.75, 0.0, przekroj);
  float grubosc = 0.150 * smoothstep(-0.16, 0.30, p.y);
  float zebina = max(cale + max(grubosc, 0.0), -1e3);
  float miazga = trzonMiazga(p);
  // szkliwo: skorupa między powierzchnią a zębiną
  float sk = max(cale, -(zebina + 0.004));
  if (grubosc > 0.01) wez(w, max(sk, p.z - z), p.z > z - 0.004 ? M_CIECIE : (kor < kz ? M_SZKLIWO : M_KORZEN));
  float zb = max(max(zebina, -miazga), p.z - (z - 0.018));
  wez(w, zb, p.z > z - 0.024 || -miazga > zebina - 0.01 || grubosc > 0.01 ? M_ZEBINA : M_KORZEN);
  wez(w, max(miazga + 0.009, p.z - (z - 0.026)), M_ZIELEN);
  return w;
}

vec2 siekacz(vec3 p) {
  vec2 w = vec2(1e3, 0.0);
  float ro = uStan2.y, im = uStan2.x, li = uStan.z;
  vec3 pk = p - vec3(0.0, 0.52 * ro, 0.0);
  float kor = siekKorona(pk);
  if (li > 0.0) {
    // korona przygotowana pod licówkę i sama licówka
    vec2 pf = siekProfil(pk.y);
    float przod = pk.z - (pf.x + pf.y) + 0.115;
    float maska = smoothstep(-0.03, 0.04, przod) * smoothstep(-0.10, 0.02, pk.y) * smoothstep(0.90, 0.62, pk.y);
    float kp = kor + 0.030 * maska;
    vec3 pl = pk - vec3(0.0, 0.04 * li, 0.50 * li);
    pl.yz = obr(-0.13 * li) * pl.yz;
    float kl = siekKorona(pl);
    vec2 pg = siekProfil(pl.y);
    float pr = pl.z - (pg.x + pg.y) + 0.105 - 0.05 * smoothstep(0.62, 0.92, pl.y);
    float lic = smax(abs(kl + 0.014) - 0.014, -pr, 0.022);
    lic = smax(lic, -pl.y - 0.045 + 0.30 * pl.x * pl.x, 0.022);
    wez(w, kp, M_SZKLIWO);
    wez(w, lic * 0.8, M_SZKLIWO);
  } else {
    wez(w, kor, M_SZKLIWO);
  }
  float dl = 1.0 - im;
  if (dl > 0.02) {
    float kz = siekKorzen(p, dl);
    float s = smin(w.x, kz, 0.03);
    w = vec2(s, w.x < kz ? w.y : M_KORZEN);
  }
  if (im > 0.0) {
    if (ro > 0.0 || im >= 1.0) w.x = max(w.x, -(pk.y + 0.15));
    // śruba rośnie wewnątrz korzenia i odsłania się, gdy korzeń się cofa
    float ks = mix(0.55, 1.0, im);
    vec3 pi = vec3(p.x, p.y + 0.3, p.z) / ks - vec3(0.0, 0.3, 0.0);
    wez(w, lacznik(pi) * ks, M_TYTAN);
    wez(w, sruba(pi + vec3(0.0, 0.42 * ro, 0.0)) * ks, M_TYTAN);
  }
  return w;
}

vec3 doObiektu(vec3 p) {
  p -= vec3(uObiekt.z, uObiekt.w, 0.0);
  p.xy = obr(-uSoczewka.z) * p.xy;
  p.yz = obr(uObiekt.y) * p.yz;
  p.xz = obr(uObiekt.x) * p.xz;
  return p / uSoczewka.w;
}

vec2 mapa(vec3 pw) {
  vec3 p = doObiektu(pw);
#if defined(TRZON) && defined(SIEK)
  float ks = uStan.x;
  vec2 a = trzonowiec(p, uStan.y), b = siekacz(p);
  // w połowie przejścia bryła lekko puchnie, żeby korzenie nie znikały
  vec2 w = vec2((mix(a.x, b.x, ks) - 0.30 * ks * (1.0 - ks)) * 0.8, ks < 0.5 ? a.y : b.y);
#elif defined(SIEK)
  vec2 w = siekacz(p);
#else
  vec2 w = trzonowiec(p, uStan.y);
#endif
  w.x *= uSoczewka.w;
#ifdef MLECZNY
  {
    vec3 q = pw - vec3(uMleczny.x, uMleczny.y, 0.42 - 0.9 * (1.0 - uStan2.z));
    q.xz = obr(uMleczny.z) * q.xz;
    q /= uMleczny.w;
    q.y /= mix(1.0, 0.86, smoothstep(0.0, -0.4, q.y));
    vec2 m = trzonowiec(q, 0.0);
    wez(w, m.x * uMleczny.w * 0.86, m.y);
  }
#endif
  return w;
}
float mapaD(vec3 p) { return mapa(p).x; }

vec3 normalna(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = min(uProbka, 0); i < 4; i++) {
    vec3 k = 2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0;
    n += k * mapaD(p + k * e);
  }
  return normalize(n);
}

const vec3 SRODEK = vec3(0.0, -0.15, 0.0);
uniform float uPromien;

bool marsz(vec3 ro, vec3 rd, float tmax, out float t, out float m) {
  // poza kulą otaczającą nic nie ma
  vec3 oc = ro - SRODEK;
  float b = dot(oc, rd), c = dot(oc, oc) - uPromien * uPromien, h = b * b - c;
  t = 0.0; m = 0.0;
  if (h < 0.0) return false;
  h = sqrt(h);
  if (-b + h < 0.0) return false;
  t = max(0.0, -b - h);
  float kon = min(tmax, -b + h), d = 1.0;
  for (int i = min(uProbka, 0); i < 128; i++) {
    vec2 w = mapa(ro + rd * t);
    d = w.x; m = w.y;
    if (d < 0.00035) return true;
    t += d * 0.86;
    if (t > kon) return false;
  }
  return d < 0.004;
}

// ---------- światła ----------
struct Swiatlo { vec3 c, u, v, e; };
uniform vec3 uTlo;
uniform vec4 uSw[12];   // na światło: środek + moc, wektor u, wektor v
Swiatlo swiatlo(int i) {
  vec3 barwa = i == 0 ? vec3(1.0, 0.982, 0.950) : i == 1 ? vec3(0.955, 1.0, 0.985) : vec3(1.0);
  return Swiatlo(uSw[i * 3].xyz, uSw[i * 3 + 1].xyz, uSw[i * 3 + 2].xyz, barwa * uSw[i * 3].w);
}
uniform vec2 uPokoj;   // jasność otoczenia na dole i na górze
vec3 otoczenie(vec3 d) {
  // zielony pokój: ściany w kolorze tła strony, jaśniej u góry
  float g = smoothstep(-0.7, 0.9, d.y);
  return uTlo * mix(uPokoj.x, uPokoj.y, g);
}
bool prostokat(vec3 ro, vec3 rd, Swiatlo s, out float t) {
  vec3 n = normalize(cross(s.u, s.v));
  float dn = dot(rd, n);
  t = dot(s.c - ro, n) / dn;
  if (abs(dn) < 1e-5 || t < 0.0) return false;
  vec3 q = ro + rd * t - s.c;
  return abs(dot(q, s.u)) < dot(s.u, s.u) && abs(dot(q, s.v)) < dot(s.v, s.v);
}
const float SREDNIA[4] = float[4](0.64, 0.51, 0.64, 0.284);
vec3 blaskSwiatel(vec3 ro, vec3 rd) {
  vec3 c = vec3(0.0); float naj = 1e9;
  for (int i = 0; i < 4; i++) {
    float t; Swiatlo s = swiatlo(i);
    if (prostokat(ro, rd, s, t) && t < naj) {
      naj = t;
      vec3 q = ro + rd * t - s.c;
      vec2 k = abs(vec2(dot(q, s.u) / dot(s.u, s.u), dot(q, s.v) / dot(s.v, s.v)));
      // softbox z miękką krawędzią; średnie jasności są w SREDNIA
      float m = i == 3 ? (1.0 - k.x * k.x) * (1.0 - k.x * k.x) * (1.0 - k.y * k.y) * (1.0 - k.y * k.y)
        : i == 1 ? smoothstep(1.0, 0.2, k.x) * smoothstep(1.0, 0.7, k.y)
        : smoothstep(1.0, 0.6, k.x) * smoothstep(1.0, 0.6, k.y);
      c = s.e * m;
    }
  }
  return c;
}

vec3 losPolkula(vec3 n) {
  float u = los() * 2.0 * PI, z = los() * 2.0 - 1.0;
  vec3 s = vec3(sqrt(max(0.0, 1.0 - z * z)) * vec2(cos(u), sin(u)), z);
  return normalize(n + s * 0.9999);
}
vec3 losGGX(vec3 n, float a) {
  float u = los(), f = los() * 2.0 * PI;
  float ct = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), st = sqrt(max(0.0, 1.0 - ct * ct));
  vec3 up = abs(n.y) < 0.99 ? vec3(0, 1, 0) : vec3(1, 0, 0);
  vec3 tx = normalize(cross(up, n)), ty = cross(n, tx);
  return normalize(tx * st * cos(f) + ty * st * sin(f) + n * ct);
}

void material(float m, vec3 p, out vec3 alb, out float chrop, out vec3 f0, out float metal, out float sss) {
  metal = 0.0; f0 = vec3(0.046); sss = 0.040;
  float pol = uStan2.w;
  vec3 o = doObiektu(p);
  if (m == M_KORZEN) { alb = vec3(0.830, 0.800, 0.735); chrop = mix(0.42, 0.34, pol); }
  else if (m == M_ZEBINA) { alb = vec3(0.735, 0.655, 0.520); chrop = 0.55; f0 = vec3(0.03); }
  else if (m == M_ZIELEN) { alb = vec3(0.022, 0.125, 0.082); chrop = 0.24; sss = 0.0; }
  else if (m == M_TYTAN) { alb = vec3(0.74, 0.735, 0.715); f0 = alb; chrop = 0.40; metal = 1.0; sss = 0.0; }
  else if (m == M_CIECIE) { alb = vec3(0.885, 0.880, 0.860); chrop = 0.30; }
  else {
    float dol = smoothstep(0.25, -0.15, o.y);
    alb = mix(vec3(0.880, 0.875, 0.855), vec3(0.850, 0.828, 0.775), dol);
    alb = mix(alb * vec3(0.965, 0.935, 0.865), alb, pol);
    chrop = mix(0.34, 0.115, pol);
  }
  if (uStan.w > 0.0 && m == M_SZKLIWO) {
    float r = length(o - vec3(0.215, 0.27, 0.50)) - 0.105 * uStan.w;
    if (r < 0.0) { alb = vec3(0.40, 0.045, 0.020); chrop = 0.18; sss = 0.0; }
  }
}

// drobna rzeźba szkliwa i korzenia
vec3 fala(vec3 p, vec3 k, float faza, float sila) { return normalize(k) * sila * cos(dot(k, p) + faza); }
vec3 rzezba(vec3 pw, vec3 n, float m) {
  if (m != M_SZKLIWO && m != M_KORZEN) return n;
  vec3 p = doObiektu(pw);
  vec3 g = fala(p, vec3(9.0, 4.0, 6.0), 0.3, 0.020) + fala(p, vec3(-6.0, 11.0, 8.0), 1.7, 0.018)
         + fala(p, vec3(13.0, -7.0, -11.0), 4.1, 0.013) + fala(p, vec3(5.0, 19.0, -14.0), 2.2, 0.010);
  if (m == M_SZKLIWO) {
    float y = p.y * 150.0 + 2.5 * sin(p.x * 6.0) + 2.0 * sin(p.z * 7.0 + p.y * 9.0);
    g.y += 0.030 * smoothstep(0.75, 0.1, p.y) * cos(y) * (0.6 + 0.4 * sin(p.x * 11.0 + p.y * 5.0));
  }
  // z układu zęba do świata: odwrotność obrotów z doObiektu
  g.xz = g.xz * obr(uObiekt.x); g.yz = g.yz * obr(uObiekt.y); g.xy = g.xy * obr(-uSoczewka.z);
  return normalize(n - g);
}

vec4 sciezka(vec3 ro, vec3 rd) {
  vec3 kol = vec3(0.0), waga = vec3(1.0), oczekuje = vec3(0.0), nastRo = ro, nastRd = rd;
  bool lustro = true, cien = false, odMetalu = false;
  float tmax = 50.0;
  int odbicie = 0;
  for (int krok = min(uProbka, 0); krok < 10; krok++) {
    float t, m;
    bool traf = marsz(ro, rd, tmax, t, m);
    if (cien) {
      // promień do światła: dodaj, jeśli nic nie zasłania, i wróć do ścieżki
      if (!traf) kol += oczekuje;
      cien = false; tmax = 50.0; ro = nastRo; rd = nastRd;
      continue;
    }
    if (!traf) {
      if (odbicie == 0) return vec4(0.0);
      vec3 s = blaskSwiatel(ro, rd);
      bool wSwiatlo = dot(s, s) > 0.0;
      if (!wSwiatlo) kol += waga * (odMetalu ? mix(otoczenie(rd), vec3(0.30, 0.335, 0.325) * mix(0.55, 1.35, smoothstep(-0.8, 0.8, rd.y)), 0.72) : otoczenie(rd));
      else if (lustro) kol += waga * s;
      break;
    }
    if (odbicie >= 5) break;
    if (odbicie > 1) {
      float q = max(waga.x, max(waga.y, waga.z));
      if (los() > q) break;
      waga /= max(q, 1e-3);
    }
    vec3 p = ro + rd * t, n = vec3(0.0), alb = vec3(0.0), f0;
    float chrop, metal, sss = 0.0;
    bool rozproszone = false, koniec = false;
    material(m, p, alb, chrop, f0, metal, sss);
    vec3 q = p;
    for (int j = min(uProbka, 0); j < 3; j++) {
      vec3 nq = normalna(q, j == 1 ? 0.004 : 0.0012);
      if (j == 0) {
        n = odbicie == 0 ? rzezba(q, nq, m) : nq;
        if (dot(n, rd) > 0.0) n = normalize(n - 1.02 * dot(n, rd) * rd);
        if (odbicie == 0) pierwsza = vec4(n, m);
        float co = clamp(dot(n, -rd), 0.0, 1.0);
        vec3 F = f0 + (1.0 - f0) * pow(1.0 - co, 5.0) * mix(1.0, 0.55, chrop);
        float ps = metal > 0.5 ? 1.0 : clamp(max(F.x, max(F.y, F.z)) * 1.6, 0.12, 0.85);
        if (los() < ps) {
          vec3 r = reflect(rd, losGGX(n, chrop * chrop));
          if (dot(r, n) <= 0.0) r = normalize(r - 1.6 * dot(r, n) * n);
          waga *= F / ps;
          ro = p + n * 0.0016; rd = r; lustro = true; odMetalu = metal > 0.5;
          break;
        }
        waga *= alb * (1.0 - F) / (1.0 - ps);
        rozproszone = true;
        if (sss <= 0.0) break;
        // światło wychodzi kawałek dalej, stąd miękkość porcelany
        float u = los() * 2.0 * PI, z = los() * 2.0 - 1.0;
        q = p + vec3(sqrt(max(0.0, 1.0 - z * z)) * vec2(cos(u), sin(u)), z) * (-log(max(los(), 1e-4)) * sss);
      } else {
        float dq = mapaD(q);
        q -= nq * dq * 1.12;
        if (j == 2 && abs(dq) < 0.012 && dot(nq, n) > -0.2) { p = q; n = nq; }
      }
    }
    if (koniec) break;
    if (rozproszone) {
      ro = p + n * 0.0032;
      nastRo = ro; nastRd = losPolkula(n); lustro = false; odMetalu = false;
      int i = min(int(los() * 4.0), 3);
      Swiatlo s = swiatlo(i);
      vec2 r2 = vec2(los(), los()) * 2.0 - 1.0;
      vec3 dl = s.c + s.u * r2.x + s.v * r2.y - ro;
      float l2 = dot(dl, dl);
      vec3 ld = dl / sqrt(l2);
      float cp = dot(n, ld), cl = abs(dot(normalize(cross(s.u, s.v)), ld));
      if (cp > 0.0) {
        float pole = 4.0 * length(s.u) * length(s.v);
        oczekuje = waga * s.e * SREDNIA[i] * cp * cl * pole / (l2 * PI) * 4.0;
        cien = true; rd = ld; tmax = sqrt(l2);
      } else rd = nastRd;
    }
    odbicie++;
  }
  return vec4(min(kol, vec3(12.0)), 1.0);
}

void main() {
  stanRng = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uProbka) * 26699u + 1u;
  los(); los();
  vec2 j = vec2(los(), los()) + vec2(los(), los()) - 1.0;
  vec2 uv = (gl_FragCoord.xy + j * 0.75 - 0.5 * uRes) / (0.5 * uRes.y);
  float el = uKam.z;
  vec3 cel = vec3(0.0, uKam.y, 0.0);
  vec3 oko = cel + uKam.x * vec3(0.0, sin(el), cos(el));
  vec3 f = normalize(cel - oko), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 rd = normalize(f + uKam.w * (uv.x * r + uv.y * u));
  if (uSoczewka.x > 0.0) {
    float a = los() * 2.0 * PI, q = sqrt(los()) * uSoczewka.x;
    vec3 ostro = oko + rd * (uSoczewka.y / dot(rd, f));
    vec3 o2 = oko + (r * cos(a) + u * sin(a)) * q;
    rd = normalize(ostro - o2); oko = o2;
  }
  vec4 c = sciezka(oko, rd);
  if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0);
  wynik = c;
  cechy = pierwsza;
}
