#version 300 es
// Ząb w studiu fotograficznym: śledzenie ścieżek, światło błądzące w porcelanie, tło bez krawędzi.
// Każde światło trafia do osobnego obrazu, więc strona może je potem mieszać na żywo.
precision highp float;
precision highp int;
#define SWIATEL 5

uniform vec2 uRes;
uniform int uProbka;
uniform vec4 uKam;      // odległość, wysokość celu, elewacja, tangens połowy kąta
uniform vec4 uKadr;     // przesunięcie kadru x i y, odległość ostrości, przysłona
uniform vec4 uZab;      // obrót, pochylenie, podłoga, obrót kamery
uniform vec3 uTlo;      // kolor kartonu w tle
uniform vec3 uPokoj;    // światło otoczenia
uniform vec4 uSw[SWIATEL * 3];
uniform vec4 uLus[3];   // lusterko: środek i promień, kierunek tafli, kierunek trzonka i jego długość
layout(location = 0) out vec4 w0;
layout(location = 1) out vec4 w1;
layout(location = 2) out vec4 w2;
layout(location = 3) out vec4 w3;
layout(location = 4) out vec4 w4;
layout(location = 5) out vec4 w5;
layout(location = 6) out vec4 cechy;

const float PI = 3.14159265359;
uint stanRng;
float los() {
  stanRng = stanRng * 747796405u + 2891336453u;
  uint w = ((stanRng >> ((stanRng >> 28u) + 4u)) ^ stanRng) * 277803737u;
  return float((w >> 22u) ^ w) / 4294967296.0;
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

// Korzenie szerokie przy szyjce: korona przechodzi w korzeń bez progu.
float korzenie(vec3 p) {
  float m = korzen(p, -1.0, 1.30, 0.226, 1.0), r = korzen(p, 1.0, 1.25, 0.220, 0.82);
  float t = elipsoida(p - vec3(0.0, -0.10, 0.0), vec3(0.395, 0.25, 0.370));
  return smin(t, smin(m, r, 0.04), 0.12);
}
#ifdef LUSTERKO
// Lusterko pokazuje koronę z góry, więc bruzdy muszą się wić jak w prawdziwym zębie, a nie krzyżować pod linijkę.
vec3 kreteBruzdy(vec3 p) {
  float g = smoothstep(0.22, 0.44, p.y) * smoothstep(0.56, 0.30, length(p.xz));
  p.xz += g * (vec2(0.052 * sin(p.z * 7.0 + 0.5), 0.046 * sin(p.x * 7.5 + 2.3)) + 0.010 * vec2(sin(p.z * 21.0 + 1.0), cos(p.x * 18.0)));
  return p;
}
float zab(vec3 p) { return 0.78 * smin(trzonKorona(kreteBruzdy(p)), korzenie(p), 0.05); }
#else
float zab(vec3 p) { return smin(trzonKorona(p), korzenie(p), 0.05); }
#endif

// Nerw jako wiązka włókien: skręcone w kanałach korzeni, rozchodzą się w komorze ku guzkom.
// Środek każdego włókna jest funkcją wysokości, więc wystarcza jedno sprawdzenie na włókno.
#define GRUBYCH 5
#define WLOKIEN 13
float ziarno(int i, float k) { return fract(sin(float(i) * 12.9898 + k * 78.233) * 43758.5453); }
int wlokno = 0;
bool bezSkrotu = false;
float wiazka(vec3 p) {
  float naj = 1e3, d = 1e3;
  for (int s = min(uProbka, 0); s < 2; s++) {
    float strona = s == 0 ? -1.0 : 1.0, dl = s == 0 ? 1.24 : 1.16, wyg = s == 0 ? 1.0 : 0.82;
    // Daleko od wiązki wystarcza jej gruby obrys.
    float yo = clamp(p.y, -0.10 - dl, 0.36), to = clamp((-0.10 - yo) / dl, 0.0, 1.0);
    float osO = strona * (0.205 + wyg * sin(PI * min(to * 0.92, 1.0)) * 0.13 + 0.02 * to);
    float obrys = length(vec3(p.x - osO, p.z, p.y - yo)) - 0.07 - 0.25 * smoothstep(-0.32, 0.05, yo);
    if (obrys > 0.04 && !bezSkrotu) { d = min(d, obrys); naj = min(naj, obrys); continue; }
    for (int i = min(uProbka, 0); i < WLOKIEN; i++) {
      int nr = s * WLOKIEN + i;
      bool cienkie = i >= GRUBYCH;
      float h1 = ziarno(nr, 1.0), h2 = ziarno(nr, 2.0), h3 = ziarno(nr, 3.0), a = float(i) * 2.39996 + h3;
      float szczyt = cienkie ? mix(0.10, 0.33, h1) : mix(0.20, 0.36, h1);
      float rozrzut = cienkie ? mix(0.07, 0.20, h2) : mix(0.05, 0.14, h2);
      vec2 cel = vec2(strona * 0.155 + cos(a) * rozrzut, sin(a) * rozrzut * 1.15);
      float y = clamp(p.y, -0.10 - dl, szczyt), t = clamp((-0.10 - y) / dl, 0.0, 1.0);
      float os = strona * (0.205 + wyg * sin(PI * min(t * 0.92, 1.0)) * 0.13 + 0.02 * t);
      float rk = 0.036 * pow(1.0 - 0.94 * t, 0.7) * (cienkie ? 1.25 : 0.72), kat = a + y * 6.5 + 0.6 * sin(y * 8.0 + h1 * 6.0);
      float u = smoothstep(-0.30, szczyt, y);
      vec2 c = mix(vec2(os + cos(kat) * rk, sin(kat) * rk * 1.3), cel, u * u * (1.6 - 0.6 * u));
      c += 0.011 * u * vec2(sin(y * 24.0 + h1 * 9.0), cos(y * 20.0 + h2 * 9.0));
      float r = (cienkie ? 0.0060 : 0.0135) * mix(1.0, 0.45, max(u * u, t)) * (0.15 + 0.85 * smoothstep(0.0, 0.10, szczyt - y));
      float x = length(vec3(p.xz - c, p.y - y)) - r;
      if (x < naj) { naj = x; wlokno = nr; }
      d = smin(d, x, 0.010);
    }
  }
  return d * 0.62;
}

vec3 doObiektu(vec3 p) { p.xz = obr(uZab.x) * p.xz; p.xy = obr(uZab.y) * p.xy; return p; }
float zabS(vec3 p) { return zab(doObiektu(p)); }
float nerwS(vec3 p) { return wiazka(doObiektu(p)); }

vec3 normalnaZ(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = min(uProbka, 0); i < 4; i++) {
    vec3 k = 2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0;
    n += k * zabS(p + k * e);
  }
  return normalize(n);
}
vec3 normalnaN(vec3 p) {
  vec3 n = vec3(0.0);
  for (int i = min(uProbka, 0); i < 4; i++) {
    vec3 k = 2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0;
    n += k * nerwS(p + k * 0.0015);
  }
  return normalize(n);
}

const vec3 SRODEK = vec3(0.0, -0.30, 0.0);
const float PROMIEN = 1.36;
bool kula(vec3 ro, vec3 rd, out float a, out float b) {
  vec3 oc = ro - SRODEK;
  float k = dot(oc, rd), h = k * k - dot(oc, oc) + PROMIEN * PROMIEN;
  if (h < 0.0) return false;
  h = sqrt(h); a = max(0.0, -k - h); b = -k + h;
  return b > 0.0;
}
bool marszZ(vec3 ro, vec3 rd, float tmax, out float t) {
  float kon; t = 0.0;
  if (!kula(ro, rd, t, kon)) return false;
  kon = min(kon, tmax);
  float d = 1.0;
  for (int i = min(uProbka, 0); i < 160; i++) {
    d = zabS(ro + rd * t);
    if (d < 0.0003) return true;
    t += d * 0.86;
    if (t > kon) return false;
  }
  return d < 0.003;
}
bool marszN(vec3 ro, vec3 rd, float tmax, out float t) {
  float kon; t = 0.0;
  if (!kula(ro, rd, t, kon)) return false;
  kon = min(kon, tmax);
  for (int i = min(uProbka, 0); i < 170; i++) {
    float d = nerwS(ro + rd * t);
    if (d < 0.0004) return true;
    t += d * 0.9;
    if (t > kon) return false;
  }
  return false;
}

// ---------- tło: podłoga, łuk i ściana z jednego kartonu ----------
const float SCIANA = -4.2, LUK = 2.6;
bool karton(vec3 ro, vec3 rd, out float t, out vec3 n) {
  float F = uZab.z; t = 1e9;
  if (rd.y < 0.0) { float s = (F - ro.y) / rd.y; if (s > 0.0 && ro.z + rd.z * s > SCIANA + LUK) { t = s; n = vec3(0, 1, 0); } }
  if (rd.z < 0.0) { float s = (SCIANA - ro.z) / rd.z; if (s > 0.0 && s < t && ro.y + rd.y * s > F + LUK) { t = s; n = vec3(0, 0, 1); } }
  vec2 o = ro.zy - vec2(SCIANA + LUK, F + LUK), d = rd.zy;
  float a = dot(d, d), b = dot(o, d), c = dot(o, o) - LUK * LUK, h = b * b - a * c;
  if (h > 0.0) {
    float s = (-b + sqrt(h)) / a;
    vec2 q = o + d * s;
    if (s > 0.0 && s < t && q.x < 0.0 && q.y < 0.0) { t = s; n = vec3(0.0, -q.y, -q.x) / LUK; }
  }
  return t < 1e8;
}

// ---------- lusterko dentystyczne ----------
#ifdef LUSTERKO
float lusterko(vec3 p) {
  vec3 n = uLus[1].xyz, q = p - uLus[0].xyz, os = uLus[2].xyz;
  float R = uLus[0].w, h = dot(q, n), r = length(q - h * n);
  vec2 k = vec2(r - R, abs(h + 0.035) - 0.035);
  float tarcza = min(max(k.x, k.y), 0.0) + length(max(k, 0.0));
  float rant = length(vec2(r - R, h + 0.028)) - 0.040;
  // trzonek: cienka szyjka wychodzi z rantu i przechodzi w grubszy uchwyt z rowkami
  vec3 a = q + n * 0.035 - normalize(os - dot(os, n) * n) * R;
  float t = clamp(dot(a, os), 0.0, uLus[2].w);
  float gr = mix(0.036, 0.068, smoothstep(0.42, 0.62, t));
  gr -= 0.007 * smoothstep(0.72, 0.76, t) * smoothstep(0.35, 0.75, 0.5 + 0.5 * cos(t * 95.0));
  float trzon = (length(a - os * t) - gr) * 0.85;
  return smin(min(tarcza, rant), trzon, 0.03);
}
bool marszL(vec3 ro, vec3 rd, float tmax, out float t) {
  t = 0.0;
  for (int i = min(uProbka, 0); i < 130; i++) {
    float d = lusterko(ro + rd * t);
    if (d < 0.0004) return true;
    t += d;
    if (t > min(tmax, 14.0)) return false;
  }
  return false;
}
vec3 normalnaL(vec3 p) {
  vec3 n = vec3(0.0);
  for (int i = min(uProbka, 0); i < 4; i++) {
    vec3 k = 2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0;
    n += k * lusterko(p + k * 0.0008);
  }
  return normalize(n);
}
// szkło lusterka, bez rantu
bool tafla(vec3 p) {
  vec3 q = p - uLus[0].xyz; float h = dot(q, uLus[1].xyz);
  return h > -0.004 && length(q - h * uLus[1].xyz) < uLus[0].w - 0.026;
}
#endif

// ---------- światła ----------
struct Sw { vec3 c, u, v; float e; };
Sw swiatlo(int i) { return Sw(uSw[i * 3].xyz, uSw[i * 3 + 1].xyz, uSw[i * 3 + 2].xyz, uSw[i * 3].w); }
// softbox: jasny środek, wyraźna krawędź
float profil(vec2 k) { vec2 b = smoothstep(vec2(1.0), vec2(0.90), abs(k)); return b.x * b.y * (0.55 + 0.45 * exp(-1.6 * dot(k, k))); }
int trafSwiatlo(vec3 ro, vec3 rd, float tmax, out float e) {
  int naj = -1; float tn = tmax;
  for (int i = min(uProbka, 0); i < SWIATEL; i++) {
    Sw s = swiatlo(i); vec3 n = normalize(cross(s.u, s.v));
    float dn = dot(rd, n);
    if (dn > -1e-5) continue;             // świeci tylko w jedną stronę
    float t = dot(s.c - ro, n) / dn;
    if (t < 0.0 || t > tn) continue;
    vec3 q = ro + rd * t - s.c;
    vec2 k = vec2(dot(q, s.u) / dot(s.u, s.u), dot(q, s.v) / dot(s.v, s.v));
    if (max(abs(k.x), abs(k.y)) > 1.0) continue;
    naj = i; tn = t; e = s.e * profil(k);
  }
  return naj;
}

vec3 kulaLos() { float u = los() * 2.0 * PI, z = los() * 2.0 - 1.0; return vec3(sqrt(max(0.0, 1.0 - z * z)) * vec2(cos(u), sin(u)), z); }
vec3 polkula(vec3 n) { return normalize(n + kulaLos() * 0.9999); }
vec3 ggx(vec3 n, float a) {
  float u = los(), f = los() * 2.0 * PI;
  float ct = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), st = sqrt(max(0.0, 1.0 - ct * ct));
  vec3 up = abs(n.y) < 0.99 ? vec3(0, 1, 0) : vec3(1, 0, 0);
  vec3 tx = normalize(cross(up, n)), ty = cross(n, tx);
  return normalize(tx * st * cos(f) + ty * st * sin(f) + n * ct);
}

// odcień światła otoczenia w szkle, taki sam jak tam, gdzie widać przez nie tło
const vec3 WYPELNIENIE = vec3(2.25, 2.22, 2.18);
vec3 L[SWIATEL + 1];      // ostatni: światło otoczenia
vec4 pierwsza = vec4(0.0);

// przepuszczalność na drodze do światła
float cien(vec3 p, vec3 d, float tm) {
  float t;
#ifdef LUSTERKO
  if (marszL(p, d, tm, t)) return 0.0;
#endif
#ifdef SZKLO
  if (marszN(p, d, tm, t)) return 0.0;
  vec3 q = p;
  return marszZ(p + d * 0.01, d, tm, t) ? 0.72 : 1.0;
#else
  return marszZ(p, d, tm, t) ? 0.0 : 1.0;
#endif
}
// jedno losowe światło; faza < 0 oznacza powierzchnię z normalną n, inaczej rozproszenie w objętości
void bezposrednie(vec3 p, vec3 n, vec3 waga, bool objetosc) {
  int i = min(int(los() * float(SWIATEL)), SWIATEL - 1);
  Sw s = swiatlo(i);
  vec2 k = vec2(los(), los()) * 2.0 - 1.0;
  vec3 d = s.c + s.u * k.x + s.v * k.y - p;
  float l2 = dot(d, d), l = sqrt(l2); d /= l;
  vec3 ns = normalize(cross(s.u, s.v));
  float cl = -dot(d, ns), cp = objetosc ? 0.25 : dot(n, d);
  if (cl <= 0.0 || cp <= 0.0) return;
  float g = s.e * profil(k) * cp * cl * 4.0 * length(s.u) * length(s.v) / (l2 * PI) * float(SWIATEL);
  L[i] += min(waga * g * cien(p, d, l), vec3(6.0));
}

// Światło wchodzi pod powierzchnię, odbija się w środku i wychodzi gdzie indziej.
bool bladzenie(inout vec3 p, inout vec3 n, inout vec3 waga) {
  vec3 d = polkula(-n);
  p -= n * 0.0015;
  for (int k = min(uProbka, 0); k < 72; k++) {
    float gl = -zabS(p);
    float w = smoothstep(0.05, 0.17, gl);   // głębiej jest gęstsza, cieplejsza masa
    float s = -log(max(los(), 1e-6)) * mix(0.030, 0.014, w), t = 0.0;
    bool wyszlo = false;
    for (int j = min(uProbka, 0); j < 14; j++) {
      float dd = -zabS(p + d * t);
      if (dd < 0.0005) { wyszlo = true; break; }
      t += max(dd, 0.002);
      if (t >= s) { t = s; break; }
    }
    p += d * t;
    if (wyszlo) { n = normalnaZ(p, 0.0012); p += n * 0.0012; return true; }
    waga *= mix(vec3(0.9972, 0.9958, 0.9925), vec3(0.9950, 0.9895, 0.9770), w);
    if (k > 24) { float q = 0.96; if (los() > q) return false; waga /= q; }
    d = kulaLos();
  }
  return false;
}

// Jak blisko nerwu przechodzi promień, gdyby szkło go nie załamywało.
float obokNerwu(vec3 ro, vec3 rd) {
  float t, kon, naj = 1e3;
  bezSkrotu = true;   // gruby obrys zaniżałby odległość
  if (!kula(ro, rd, t, kon)) { bezSkrotu = false; return naj; }
  for (int i = min(uProbka, 0); i < 90 && t < kon; i++) { float d = nerwS(ro + rd * t); naj = min(naj, d); if (d < 0.001) break; t += max(d * 0.8, 0.004); }
  bezSkrotu = false;
  return naj;
}

float fresnel(float c, float f0) { return f0 + (1.0 - f0) * pow(1.0 - c, 5.0); }

void sciezka(vec3 ro, vec3 rd) {
  vec3 waga = vec3(1.0);
  bool lustro = false, wSrodku = false, odbicie = false;
#ifdef SZKLO
  // Guzki załamują obraz nerwu na sam czubek korony i wygląda to jak czerwone plamy. Pokazujemy go tylko tam, gdzie jest.
  float doNerwu = obokNerwu(ro, rd);
  bool widacNerw = doNerwu < mix(0.07, 0.12, los());
  // Jaka część promieni zgubionych w szkle dostaje równe, jasne tło. Bez tego w środku robiły się brudne smugi i ciemne plamy.
  float wypelnij = 0.0;
#endif
  for (int odb = min(uProbka, 0); odb < 9; odb++) {
    if (odb > 2) { float q = clamp(max(waga.x, max(waga.y, waga.z)), 0.05, 1.0); if (los() > q) return; waga /= q; }

#ifdef SZKLO
    if (wSrodku) {
      // wnętrze szkła: nerw, mleczna zębina albo wyjście na zewnątrz
      float tn = 0.0; bool nerw = widacNerw && marszN(ro, rd, 4.0, tn);
      float t = 0.0; bool wyszlo = false, rozpr = false;
      float s = -log(max(los(), 1e-6)) / 0.10;
      for (int j = min(uProbka, 0); j < 90; j++) {
        float dd = -zabS(ro + rd * t);
        if (dd < 0.0004 && t > 0.003) { wyszlo = true; break; }
        t += max(dd * 0.9, 0.0025);
        if (nerw && t >= tn) { t = tn; break; }
        if (t >= s) {
          if (-zabS(ro + rd * s) > 0.13) { t = s; rozpr = true; break; }
          s += -log(max(los(), 1e-6)) / 0.10;
        }
      }
      ro += rd * t;
      waga *= exp(-t * vec3(0.050, 0.030, 0.022));
      if (rozpr) {
        waga *= vec3(0.97, 0.98, 0.99);
        bezposrednie(ro, vec3(0), waga, true);
        rd = kulaLos(); lustro = false; continue;
      }
      if (nerw && !wyszlo) {
        vec3 n = normalnaN(ro);
        float c = clamp(dot(n, -rd), 0.0, 1.0), F = fresnel(c, 0.04);
        if (los() < max(F, 0.12)) { waga *= F / max(F, 0.12); rd = reflect(rd, ggx(n, 0.06)); ro += n * 0.002; lustro = true; continue; }
        nerwS(ro);
        int nr = wlokno % WLOKIEN;
        // tętnice, jedna ciemniejsza żyła i jaśniejsze cienkie odgałęzienia
        vec3 barwa = nr >= GRUBYCH ? vec3(0.60, 0.030, 0.026) : nr == 2 ? vec3(0.20, 0.008, 0.020) : vec3(0.46, 0.012, 0.016);
        waga *= barwa * (1.0 - F) / (1.0 - max(F, 0.12));
        ro += n * 0.002;
        bezposrednie(ro, n, waga, false);
        rd = polkula(n); lustro = false; continue;
      }
      if (!wyszlo) { L[SWIATEL] += waga * uTlo * WYPELNIENIE * wypelnij; return; }
      vec3 n = normalnaZ(ro, 0.0012);
      vec3 r = refract(rd, -n, 1.17);
      float c = clamp(dot(rd, n), 0.0, 1.0);
      // Promień uwięziony w szkle nie gaśnie do czerni, tylko oddaje światło otoczenia.
      if (odb > 1 && los() < wypelnij) { L[SWIATEL] += waga * uTlo * WYPELNIENIE; return; }
      if (r == vec3(0.0) || los() < fresnel(c, 0.04)) { rd = reflect(rd, -n); ro -= n * 0.003; }
      else { rd = r; ro += n * 0.003; wSrodku = false; }
      lustro = true;
      continue;
    }
#endif

    float t, tk; vec3 nk;
    bool z = marszZ(ro, rd, 40.0, t), k = karton(ro, rd, tk, nk);
    float tmax = z ? t : k ? tk : 1e9, e = 0.0;
#ifdef LUSTERKO
    float tl; bool l = marszL(ro, rd, tmax, tl);
    if (l) tmax = tl;
#endif
#ifdef SZKLO
    // Po przejściu przez szkło lampy dawały w rozwidleniu korzeni białe strzępy. Zostają tylko odbicia na wierzchu.
    if (odb > 1 && los() < wypelnij) { L[SWIATEL] += waga * uTlo * WYPELNIENIE; return; }
#endif
    if (lustro) {
      int i = trafSwiatlo(ro, rd, tmax, e);
      if (i >= 0) { L[i] += min(waga * e, vec3(odb > 1 ? 3.0 : 20.0)); return; }
    }
#ifdef LUSTERKO
    if (l) {
      vec3 p = ro + rd * tl;
      bool szyba = tafla(p);
      vec3 n = szyba ? uLus[1].xyz : normalnaL(p);
      if (odb == 0) { pierwsza = vec4(n, 3.0); odbicie = szyba; }
      if (szyba) { rd = reflect(rd, n); waga *= vec3(0.93, 0.945, 0.94); }
      else {
        vec3 r = reflect(rd, ggx(n, 0.028));
        if (dot(r, n) <= 0.0) r = normalize(r - 1.6 * dot(r, n) * n);
        rd = r; waga *= vec3(0.70, 0.71, 0.72);
      }
      ro = p + n * 0.003; lustro = true;
#ifdef SZKLO
      widacNerw = obokNerwu(ro, rd) < mix(0.07, 0.12, los());
#endif
      continue;
    }
    // odszumianie ma widzieć krawędzie w odbiciu, a nie samą płaską taflę
    if (odb == 1 && odbicie && !z) pierwsza = vec4(k ? nk : vec3(0.0), 4.0);
#endif
#ifdef SZKLO
    // Szkło załamuje obraz tego, co jest poza kadrem. Ciemny dół pokoju robił w nim czarne dziury.
    if (!z && !k && los() < wypelnij) { L[SWIATEL] += waga * uTlo * WYPELNIENIE; return; }
#endif
    if (!z && !k) { L[SWIATEL] += waga * uPokoj * mix(0.35, 1.0, smoothstep(-0.2, 0.9, rd.y)); return; }

    if (z && (!k || t < tk)) {
      vec3 p = ro + rd * t, n = normalnaZ(p, 0.0012);
      if (dot(n, rd) > 0.0) n = normalize(n - 1.02 * dot(n, rd) * rd);
      if (odb == 0) pierwsza = vec4(n, 1.0);
      else if (odb == 1 && odbicie) pierwsza = vec4(n, 5.0);
      float c = clamp(dot(n, -rd), 0.0, 1.0), F = fresnel(c, 0.045);
#ifdef SZKLO
      // Jak filtr polaryzacyjny w aparacie: lampa odbita w szkle nie kładzie się bladą plamą na nerwie.
      vec3 kontur = vec3(1.0);
      if (odb == 0) {
        float dol = smoothstep(0.06, -0.05, doObiektu(p).y);
        // Prawy brzeg korzenia zostaje bez filtra, żeby miał jasną krawędź.
        float brzeg = smoothstep(0.45, 0.80, n.x);
        F *= mix(1.0, smoothstep(0.10, 0.24, doNerwu), dol * (1.0 - brzeg));
        wypelnij = mix(0.86, 0.97, smoothstep(0.30, -0.10, doObiektu(p).y));
        // Środek jest jasny, a ku brzegom szkło chłodnie i ciemnieje. Bez tego ząb rozpływał się w tle.
        kontur = mix(vec3(0.10, 0.15, 0.19), vec3(0.62, 0.68, 0.73), smoothstep(0.0, 0.42, c));
        kontur = mix(kontur, vec3(1.0), smoothstep(0.30, 0.95, c));
        kontur = mix(vec3(1.0), kontur, mix(0.25, 1.0, smoothstep(0.0, 0.06, doNerwu)));   // cień łuku nie kładzie się na nerwie
      }
      if (los() < max(F, 0.15)) { waga *= F / max(F, 0.15); rd = reflect(rd, n); ro = p + n * 0.002; lustro = true; continue; }
      waga *= kontur * (1.0 - F) / (1.0 - max(F, 0.15));
      // Wchodząc do szkła promień się nie załamuje. Na łuku między korzeniami łamał obraz nerwu w supeł.
      if (odb > 0) rd = refract(rd, n, 1.0 / 1.17);
      ro = p - n * 0.003; wSrodku = true; lustro = true;
      continue;
#else
      vec3 o = doObiektu(p);
      float kor = smoothstep(-0.10, -0.24, o.y + 0.10 * (o.z * o.z - o.x * o.x));
      float chrop = mix(0.075, 0.30, kor), ps = clamp(F * 1.7, 0.14, 0.9);
      if (los() < ps) {
        vec3 r = reflect(rd, ggx(n, chrop * chrop));
        if (dot(r, n) <= 0.0) r = normalize(r - 1.6 * dot(r, n) * n);
        waga *= F / ps; ro = p + n * 0.0015; rd = r; lustro = true;
        continue;
      }
      waga *= (1.0 - F) / (1.0 - ps);
      waga *= mix(vec3(1.0), vec3(0.965, 0.925, 0.850), kor);
      if (!bladzenie(p, n, waga)) return;
      ro = p + n * 0.0015;
      bezposrednie(ro, n, waga, false);
      rd = polkula(n); lustro = false;
      continue;
#endif
    }

    // karton: całkiem matowy, bo połysk robił w tle plamy od lamp
    vec3 p = ro + rd * tk;
    if (odb == 0) pierwsza = vec4(nk, 2.0);
#ifdef SZKLO
    // Przez szkło widać też fragmenty tła, do których nie sięga żadna lampa. Bez tego byłyby w zębie czarne plamy.
    else if (los() < wypelnij) { L[SWIATEL] += waga * uTlo * WYPELNIENIE; return; }
#endif
    waga *= uTlo;
    ro = p + nk * 0.002;
    bezposrednie(ro, nk, waga, false);
    rd = polkula(nk); lustro = false;
  }
}

void main() {
  stanRng = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uProbka) * 26699u + 1u;
  los(); los();
  for (int i = 0; i <= SWIATEL; i++) L[i] = vec3(0.0);
  vec2 j = vec2(los(), los()) + vec2(los(), los()) - 1.0;
  vec2 uv = (gl_FragCoord.xy + j * 0.7 - 0.5 * uRes) / (0.5 * uRes.y) - uKadr.xy;
  float el = uKam.z, ky = uZab.w;
  vec3 cel = vec3(0.0, uKam.y, 0.0);
  vec3 oko = cel + uKam.x * vec3(sin(ky) * cos(el), sin(el), cos(ky) * cos(el));
  vec3 f = normalize(cel - oko), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 rd = normalize(f + uKam.w * (uv.x * r + uv.y * u));
  if (uKadr.w > 0.0) {
    float a = los() * 2.0 * PI, q = sqrt(los()) * uKadr.w;
    vec3 ostro = oko + rd * (uKadr.z / dot(rd, f)), o2 = oko + (r * cos(a) + u * sin(a)) * q;
    rd = normalize(ostro - o2); oko = o2;
  }
  sciezka(oko, rd);
  for (int i = 0; i <= SWIATEL; i++) if (any(isnan(L[i])) || any(isinf(L[i]))) L[i] = vec3(0.0);
  w0 = vec4(L[0], 1.0); w1 = vec4(L[1], 1.0); w2 = vec4(L[2], 1.0); w3 = vec4(L[3], 1.0); w4 = vec4(L[4], 1.0); w5 = vec4(L[5], 1.0);
  cechy = pierwsza;
}
