/**
 * Miesza na karcie graficznej trzy zdjęcia tego samego zęba: światło z lewej, światło z prawej i szkło.
 * To jeden prostokąt i trzy odczyty tekstury na piksel, więc słaba karta też nadąża.
 */
const WIERZ = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const KOD = `#version 300 es
precision highp float;
uniform sampler2D uLewe, uPrawe, uSzklo;
uniform vec2 uRes, uOdsun, uWym;
uniform vec3 uSoczewka; // środek i promień w pikselach
uniform float uSwiatlo, uFala;
out vec4 w;
vec3 lin(vec3 c) { return c * c; }
float szum(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = (px - uOdsun) / uWym;
  vec3 k = mix(lin(texture(uLewe, uv, -0.6).rgb), lin(texture(uPrawe, uv, -0.6).rgb), uSwiatlo);

  // Rentgen: w środku lekko powiększa, a na brzegu wraca do skali, więc kontur zęba się nie łamie.
  vec2 d = px - uSoczewka.xy;
  float r = length(d) / max(uSoczewka.z, 1.0);
  float okno = uSoczewka.z < 2.0 ? 0.0 : 1.0 - smoothstep(0.93, 1.0, r);
  vec2 lupa = (uSoczewka.xy + d * mix(0.92, 1.0, min(r * r, 1.0)) - uOdsun) / uWym;
  vec4 s = texture(uSzklo, lupa, -0.6);
  k = mix(k, lin(s.rgb), okno * s.a);

  // Przewijanie zamienia porcelanę w szkło od góry do dołu.
  vec4 g = texture(uSzklo, uv, -0.6);
  k = mix(k, lin(g.rgb), g.a * (1.0 - smoothstep(uFala - 0.14, uFala, uv.y)));
  w = vec4(sqrt(k) + (szum(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

export type Kadr = {
  szer: number;
  wys: number;
  /** Położenie zdjęcia na płótnie, tak jak przy object-fit: cover. */
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Ujecie = { x: number; y: number; promien: number; swiatlo: number; fala: number };

export class Studio {
  private gl: WebGL2RenderingContext;
  private miejsca: Record<string, WebGLUniformLocation | null>;
  private skala = 1;
  private program: WebGLProgram;
  private bufor: WebGLBuffer;
  private tekstury: WebGLTexture[] = [];

  constructor(private plotno: HTMLCanvasElement) {
    const gl = plotno.getContext("webgl2", { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error("brak karty graficznej");
    this.gl = gl;
    const p = (this.program = gl.createProgram());
    for (const [typ, kod] of [[gl.VERTEX_SHADER, WIERZ], [gl.FRAGMENT_SHADER, KOD]] as const) {
      const s = gl.createShader(typ)!;
      gl.shaderSource(s, kod);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "shader");
    gl.useProgram(p);
    this.bufor = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.miejsca = Object.fromEntries(
      ["uRes", "uOdsun", "uWym", "uSoczewka", "uSwiatlo", "uFala"].map((n) => [n, gl.getUniformLocation(p, n)]),
    );
    ["uLewe", "uPrawe", "uSzklo"].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i));
  }

  /** Zdjęcia rozpakowuje przeglądarka poza głównym wątkiem, więc strona się przy tym nie zacina. */
  async wczytaj(adresy: string[], sygnal: AbortSignal) {
    const obrazy = await Promise.all(
      adresy.map(async (a) => {
        const odp = await fetch(a, { signal: sygnal });
        if (!odp.ok) throw new Error(a);
        return createImageBitmap(await odp.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
      }),
    );
    const { gl } = this;
    for (const [i, obraz] of obrazy.entries()) {
      if (sygnal.aborted) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.deleteTexture(this.tekstury[i] ?? null);
      this.tekstury[i] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tekstury[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, obraz);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      obraz.close();
      // każde zdjęcie w osobnej klatce
      await new Promise(requestAnimationFrame);
    }
  }

  ustaw(k: Kadr) {
    // Zdjęcie ma 2560 px szerokości, więc gęstsze płótno nie dodałoby ostrości.
    this.skala = Math.min(window.devicePixelRatio, 2, Math.max(1, 2560 / k.szer));
    const { gl, skala, miejsca, plotno } = this;
    plotno.width = Math.round(k.szer * skala);
    plotno.height = Math.round(k.wys * skala);
    gl.viewport(0, 0, plotno.width, plotno.height);
    gl.uniform2f(miejsca.uRes, plotno.width, plotno.height);
    gl.uniform2f(miejsca.uOdsun, k.x * skala, k.y * skala);
    gl.uniform2f(miejsca.uWym, k.w * skala, k.h * skala);
  }

  rysuj(u: Ujecie) {
    const { gl, miejsca, skala } = this;
    gl.uniform3f(miejsca.uSoczewka, u.x * skala, u.y * skala, u.promien * skala);
    gl.uniform1f(miejsca.uSwiatlo, u.swiatlo);
    gl.uniform1f(miejsca.uFala, u.fala);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Zwalnia pamięć karty, ale nie wyłącza kontekstu (loseContext). Płótno ma jeden kontekst na całe życie,
   * a w `next dev` React montuje komponent dwa razy na tym samym płótnie, więc drugi raz dostałby martwy.
   */
  zamknij() {
    const { gl } = this;
    this.tekstury.forEach((t) => gl.deleteTexture(t));
    this.tekstury = [];
    gl.deleteBuffer(this.bufor);
    gl.deleteProgram(this.program);
  }
}
