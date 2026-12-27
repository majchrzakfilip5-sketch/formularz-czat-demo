#version 300 es
precision highp float;
// filtr falkowy (a-trous) prowadzony normalną, materiałem i jasnością
uniform sampler2D uKol, uCechy;
uniform vec2 uRes;
uniform int uKrok;
uniform float uSila, uN, uM;
out vec4 wynik;
float kw(float x) { return x * x; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), M = ivec2(uRes) - 1;
  vec4 c = texelFetch(uKol, p, 0) / uN, g = texelFetch(uCechy, p, 0) / uM;
  if (c.a < 0.002) { wynik = c; return; }
  vec3 cc = c.rgb / c.a;
  float lc = dot(cc, vec3(0.333));
  vec3 n = g.xyz / max(length(g.xyz), 1e-4);
  // Pierwszy przebieg porównuje z sąsiadami, a nie z samym sobą: samotny ciemny lub jasny punkt wtapia się w otoczenie.
  if (uKrok == 1) {
    float sm = 0.0, w0 = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      ivec2 q = clamp(p + ivec2(x, y), ivec2(0), M);
      vec4 cq = texelFetch(uKol, q, 0) / uN, gq = texelFetch(uCechy, q, 0) / uM;
      if (cq.a < 0.002) continue;
      float a = pow(max(dot(n, gq.xyz / max(length(gq.xyz), 1e-4)), 0.0), 60.0) * exp(-kw((gq.w - g.w) / 0.12));
      sm += dot(cq.rgb / cq.a, vec3(0.333)) * a; w0 += a;
    }
    if (w0 > 1.5) { float o = sm / w0; if (lc < o * 0.55 || lc > o * 1.8 + 0.05) lc = o; }
  }
  float K[3] = float[3](0.375, 0.25, 0.0625);
  vec4 s = vec4(0.0); float w = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 q = clamp(p + ivec2(x, y) * uKrok, ivec2(0), M);
    vec4 cq = texelFetch(uKol, q, 0) / uN, gq = texelFetch(uCechy, q, 0) / uM;
    if (cq.a < 0.002) continue;
    vec3 k = cq.rgb / cq.a;
    float lq = dot(k, vec3(0.333));
    float wn = pow(max(dot(n, gq.xyz / max(length(gq.xyz), 1e-4)), 0.0), 90.0);
    float wl = exp(-abs(lq - lc) / (uSila * (0.05 + lc)));
    float wa = exp(-kw((cq.a - c.a) / 0.15)) * exp(-kw((gq.w / max(cq.a, 1e-3) - g.w / max(c.a, 1e-3)) / 0.2));
    float ww = K[abs(x)] * K[abs(y)] * wn * wl * wa + (x == 0 && y == 0 ? 1e-5 : 0.0);
    s += vec4(k, 1.0) * ww; w += ww;
  }
  wynik = vec4(s.rgb / w * c.a, c.a);
}
