/**
 * KINGDOM 500 - STORM AT SEA
 * A realistic, live background for the home page hero, drawn with one WebGL
 * shader: rolling storm clouds, a heaving sea with whitecaps, driving rain and
 * lightning that lights up the clouds and the water.
 * No video file to download, so it stays light on phones.
 */

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uFlash;
uniform float uFlashX;
uniform float uHorizon;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

// Height of the sea at a point on the water plane: long storm swells plus chop.
float sea(vec2 w, float t) {
  float h = 0.0;
  h += 0.55 * sin(w.x * 0.55 + t * 0.9 + sin(w.y * 0.35) * 1.4);
  h += 0.35 * sin(w.x * 0.9 - w.y * 0.6 + t * 1.3);
  h += 0.22 * sin(w.x * 1.7 + w.y * 1.1 - t * 1.7);
  h += 0.6 * (fbm(w * 0.7 + vec2(t * 0.25, -t * 0.12)) - 0.5);
  return h;
}

vec3 skyColor(vec2 uv, float t, float aspect) {
  vec2 q = vec2(uv.x * aspect, uv.y);
  // Two layers of cloud drifting at different speeds give depth.
  float c1 = fbm(q * vec2(1.6, 3.2) + vec2(t * 0.025, t * 0.004));
  float c2 = fbm(q * vec2(3.4, 6.0) + vec2(t * 0.06, -t * 0.01) + c1 * 1.5);
  float clouds = smoothstep(0.25, 0.85, c1 * 0.65 + c2 * 0.55);
  float h = clamp((uv.y - uHorizon) / (1.0 - uHorizon), 0.0, 1.0);
  vec3 low = vec3(0.20, 0.22, 0.26);
  vec3 high = vec3(0.04, 0.05, 0.08);
  vec3 col = mix(low, high, pow(h, 0.7));
  col = mix(col, vec3(0.015, 0.02, 0.03), clouds * 0.8);
  col += vec3(0.10, 0.11, 0.13) * (1.0 - clouds) * (1.0 - h) * 0.6;
  // Lightning lights the clouds from inside, strongest near the strike.
  float d = abs(uv.x - uFlashX) * aspect;
  float glow = uFlash * exp(-d * 2.2) * (0.35 + clouds * 1.4);
  col += vec3(0.75, 0.80, 1.0) * glow + vec3(0.25, 0.27, 0.35) * uFlash * 0.35;
  return col;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  float t = uTime;
  vec3 col;

  // The horizon heaves a little with the swell.
  float horizon = uHorizon + 0.008 * sin(t * 0.6) + 0.004 * sin(t * 1.3 + uv.x * 3.0);

  if (uv.y > horizon) {
    col = skyColor(uv, t, aspect);
  } else {
    // Project the screen point onto the water plane.
    float depth = horizon - uv.y;
    float z = 0.35 / (depth + 0.012);
    vec2 w = vec2((uv.x - 0.5) * aspect * z * 2.2, z * 3.0);
    float e = 0.06;
    float h = sea(w, t);
    float hx = sea(w + vec2(e, 0.0), t) - h;
    float hz = sea(w + vec2(0.0, e), t) - h;
    // Exaggerate the slopes so the swell reads as heavy, rolling water.
    vec3 n = normalize(vec3(-hx / e * 2.2, 1.0, -hz / e * 2.2));
    vec3 view = normalize(vec3((uv.x - 0.5) * aspect, -depth - 0.08, 1.0));
    float fres = pow(1.0 - max(dot(n, -view), 0.0), 4.0);
    vec3 deep = vec3(0.012, 0.03, 0.04);
    vec3 body = vec3(0.04, 0.09, 0.10);
    col = mix(deep, body, clamp(h * 0.5 + 0.5, 0.0, 1.0) * 0.8);
    // Reflection of the stormy sky.
    vec3 refl = skyColor(vec2(uv.x + n.x * 0.08, horizon + depth * 0.6 + n.z * 0.05), t, aspect);
    col = mix(col, refl, 0.25 + fres * 0.55);
    // Light falls from the storm sky: wave faces turned toward it are lighter, troughs darker.
    float lit = max(dot(n, normalize(vec3(0.25, 0.75, -0.6))), 0.0);
    col *= 0.45 + 1.1 * lit;
    // Whitecaps where the swell peaks, streaking down the wave faces.
    float foam = smoothstep(0.45, 0.95, h + fbm(w * 2.5 + t * 0.4) * 0.55);
    foam += smoothstep(0.75, 1.0, fbm(vec2(w.x * 1.5 - t * 0.3, w.y * 4.0))) * smoothstep(0.2, 0.7, h) * 0.6;
    foam *= smoothstep(0.0, 0.08, depth);
    col = mix(col, vec3(0.66, 0.72, 0.74), clamp(foam, 0.0, 1.0) * 0.6);
    // Lightning flashes off the waves.
    float d = abs(uv.x - uFlashX) * aspect;
    col += vec3(0.55, 0.6, 0.75) * uFlash * (0.15 + fres * 0.8) * exp(-d * 1.4);
    // Mist where the sea meets the sky.
    col = mix(col, vec3(0.16, 0.18, 0.21), exp(-depth * 18.0) * 0.85);
    // Darker toward the bottom of the screen.
    col *= 0.65 + 0.35 * smoothstep(0.0, horizon, uv.y);
  }

  // Driving rain: thin slanted streaks in three depths.
  float rain = 0.0;
  for (int i = 0; i < RAIN_LAYERS; i++) {
    float fi = float(i);
    float s = 70.0 + fi * 55.0;
    vec2 r = vec2(uv.x * aspect * s + uv.y * s * 0.35, uv.y * s * 0.12 + t * (9.0 + fi * 4.0));
    vec2 cell = floor(r);
    float rnd = hash(cell + fi * 13.0);
    float streak = smoothstep(0.92, 1.0, rnd) * smoothstep(0.5, 0.0, abs(fract(r.x) - 0.5) * 6.0) * fract(r.y);
    rain += streak * (0.35 - fi * 0.08);
  }
  col += vec3(0.55, 0.6, 0.68) * rain * (0.35 + uFlash);

  // Vignette and a touch of film grain.
  vec2 v = uv - 0.5;
  col *= 1.0 - dot(v, v) * 0.9;
  col += (hash(uv * uRes + t) - 0.5) * 0.025;
  gl_FragColor = vec4(col, 1.0);
}`;

/** Phones and small tablets get a lighter storm: fewer cloud layers, lower resolution and 30 frames a second. */
export const isLiteDevice = () => (window.matchMedia?.('(pointer: coarse)').matches ?? false) || window.innerWidth < 760;

export function startStorm(canvas, { horizon = 0.42 } = {}) {
  const lite = isLiteDevice();
  const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error('[Kingdom 500 Storm]', gl.getShaderInfoLog(s)); return null; }
    return s;
  };
  const vs = shader(gl.VERTEX_SHADER, VERT);
  const fs = shader(gl.FRAGMENT_SHADER, (lite ? '#define OCTAVES 4\n#define RAIN_LAYERS 2\n' : '#define OCTAVES 6\n#define RAIN_LAYERS 3\n') + FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = name => gl.getUniformLocation(prog, name);
  const uRes = u('uRes'), uTime = u('uTime'), uFlash = u('uFlash'), uFlashX = u('uFlashX'), uHorizon = u('uHorizon');

  // Render below full resolution: the scene is soft and this keeps phones cool.
  const scale = lite ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5) * 0.65;
  const minFrame = lite ? 1000 / 30 - 2 : 0;
  let lastDraw = 0;
  const resize = () => {
    // Phones fire resize while the address bar slides; skip it when nothing changed.
    const cw = Math.max(1, Math.round(canvas.clientWidth * scale));
    const ch = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (cw === canvas.width && ch === canvas.height) return;
    canvas.width = cw; canvas.height = ch;
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!raf) draw(frozen ? start + 12000 : performance.now());
  };

  let raf = 0, visible = true, frozen = false, start = performance.now();
  let flash = 0, flashX = 0.5, flashStart = -1;
  const flashCurve = s => (s < 0 ? 0 : s < 0.06 ? 1 : s < 0.14 ? 0.25 : s < 0.22 ? 0.85 : Math.max(0, 0.85 * Math.exp(-(s - 0.22) * 6)));

  const draw = now => {
    const t = (now - start) / 1000;
    flash = flashStart < 0 ? 0 : flashCurve(t - flashStart);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uFlash, flash);
    gl.uniform1f(uFlashX, flashX);
    gl.uniform1f(uHorizon, horizon);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const frame = now => {
    if (now - lastDraw >= minFrame) { lastDraw = now; draw(now); }
    raf = visible && !document.hidden ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  resize();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); });
  io.observe(canvas);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', wake);
  wake();

  return {
    /** Strike lightning at a horizontal position from 0 (left) to 1 (right). */
    flash(x = Math.random()) { flashX = x; flashStart = (performance.now() - start) / 1000; },
    /** Draw a single still frame (for visitors who ask for reduced motion). */
    still() { cancelAnimationFrame(raf); raf = 0; visible = false; frozen = true; io.disconnect(); draw(start + 12000); },
    stop() {
      cancelAnimationFrame(raf); raf = 0; visible = false; io.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', wake);
    },
  };
}
