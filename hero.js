// Homepage engraving: one field of banknote-style lines that settles, in turn,
// into a fingerprint (identity), a coin rosette (capital), an aperture
// (control), and a current (flow). The portrait is not laid over the lines; it
// is cut into them, as on a banknote: each line swells where light falls on the
// face. The person stays while the system around them changes. Without
// JavaScript, WebGL 2, or motion consent a still image remains.

const hero = document.querySelector("[data-engraving]");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// One-time GPU pre-bake of portrait-tone.webp (3 side-by-side 720x720 panels):
// Pack (tone, outline, 5-tap smoothHeight) into texture 0 and pre-baked unit
// surface normals into texture 2, turning 37 portrait fetches/px into 4.
const BAKE_PACK = `#version 300 es
precision highp float;
uniform sampler2D src;
out vec4 colour;
float sheet(vec2 at, float panel) {
  at = clamp(at, 0.004, 0.996);
  return textureLod(src, vec2((at.x + panel) / 3.0, at.y), 0.0).r;
}
void main() {
  vec2 at = gl_FragCoord.xy / 720.0;
  float e = 0.0075;
  float sh = (sheet(at, 2.0) * 2.0
    + sheet(at + vec2(e, 0.0), 2.0) + sheet(at - vec2(e, 0.0), 2.0)
    + sheet(at + vec2(0.0, e), 2.0) + sheet(at - vec2(0.0, e), 2.0)) / 6.0;
  colour = vec4(sheet(at, 0.0), sheet(at, 1.0), sh, 1.0);
}`;

const BAKE_NORM = `#version 300 es
precision highp float;
uniform sampler2D pack;
out vec4 colour;
float h(vec2 at) {
  return textureLod(pack, clamp(at, 0.004, 0.996), 0.0).b;
}
void main() {
  vec2 at = gl_FragCoord.xy / 720.0;
  float e = 0.008;
  vec2 rise = vec2(h(at + vec2(e, 0.0)) - h(at - vec2(e, 0.0)),
                   h(at - vec2(0.0, e)) - h(at + vec2(0.0, e))) / (2.0 * e);
  vec3 n = normalize(vec3(-rise * 0.35, 1.0));
  colour = vec4(n.xy * 0.5 + 0.5, n.z, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 centre;
uniform vec2 light;
uniform vec2 turn;
uniform float spill;
uniform float LINES;
uniform float scale;
uniform float time;
uniform float moving;
uniform vec4 form;
uniform sampler2D portrait;
uniform sampler2D level;
uniform sampler2D portraitNorm;
uniform vec4 map;
uniform vec3 pane;
out vec4 colour;

const float RELIEF = 0.14;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y) - 0.5;
}

// Each form returns (line phase, crossing line phase, relief height, presence).
vec4 identity(vec2 p, float nearFace) {
  float calm = 1.0 - 0.88 * nearFace;
  vec2 q = p + (0.048 * calm) * vec2(noise(p * 1.6 + time * 0.04), noise(p * 1.6 + 7.0 - time * 0.035));
  q += (0.012 * calm) * noise(p * 6.5);
  q.y *= 0.88;
  // Pole sits deep in the chest/tie so curves sweep cleanly across jaw and collar.
  float r = length(q + vec2(-0.02, 0.68));
  float finger = length(p * vec2(1.20, 0.86));
  return vec4(vec2(r * 0.90 - 0.72), 0.60 * exp(-1.25 * dot(p, p)) + 0.08 * calm * noise(p * 2.0 + 3.0), 0.62 + 0.38 * smoothstep(1.32, 0.78, finger));
}
vec4 capital(vec2 p) {
  float r = length(p);
  // Clean banknote engine-turned rosette: restrained dome slope and distinct
  // harmonic lobes to avoid shallow-angle moire blobs or glare spots.
  float swell = smoothstep(0.10, 0.38, r) * smoothstep(0.96, 0.64, r);
  float waveA = 0.0, waveB = 0.0;
  if (swell > 0.0) {
    float a = atan(p.y, p.x) + time * 0.014;
    waveA = swell * (0.030 * sin(a * 10.0) + 0.012 * cos(a * 20.0 + time * 0.06));
    waveB = swell * (0.024 * sin(a * 6.0 + 1.1) - 0.010 * sin(a * 12.0 - time * 0.06));
  }
  float r2 = r * r;
  float dome = 1.0 - 0.36 * r2 - 0.10 * r2 * r2;
  return vec4(r * 0.58 + waveA, r * 0.58 + waveB + 0.33, 0.44 * dome, max(0.46, smoothstep(1.02, 0.95, r)));
}
vec4 control(vec2 p) {
  // Area-preserving optical aperture: pinches crisply toward the centre while
  // keeping uniform, fine intaglio line pitch across the left headline zone.
  float focus = exp(-0.42 * p.x * p.x);
  float w = mix(1.0, sqrt(0.36 + 0.64 * p.x * p.x), focus);
  float y = p.y / w;
  float phase = y * 0.50 + 0.010 * sin(p.x * 3.4 - time * 0.38);
  return vec4(phase, phase, 0.42 * w * exp(-0.68 * y * y), 0.32 + 0.68 * smoothstep(2.8, 0.85, abs(y)));
}
vec4 flow(vec2 p) {
  float t = time * 0.14;
  float h = 0.20 * sin(p.x * 1.55 + t + 1.15 * p.y) + 0.10 * sin(p.x * 2.8 - t * 1.2 - 1.8 * p.y)
          + 0.12 * noise(p * vec2(0.85, 1.45) + t * 0.42);
  return vec4(vec2(p.y * 0.76 + h), h * 1.15, 1.0);
}

float engraveGrad(float phase, float grad, float w) {
  float d = abs(fract(phase) - 0.5) * 2.0;
  float aa = max(grad * 2.05, 1e-4);
  return mix(smoothstep(aa, -aa, d - w), clamp(w, 0.0, 1.0), smoothstep(0.50, 1.30, aa));
}
float engrave(float phase, float w) {
  return engraveGrad(phase, length(vec2(dFdx(phase), dFdy(phase))), w);
}

// Bicubic pond lookup matches ripple.js so waves never crease into coarse grid polygons.
vec4 pond(vec2 p) {
  vec2 cells = vec2(textureSize(level, 0)), x = (p * map.xy + map.zw) * cells - 0.5, i = floor(x), f = x - i;
  vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = 2.0 / 3.0 - f * f * (1.0 - 0.5 * f), d = f * f * f / 6.0, c = 1.0 - a - b - d;
  vec2 one = a + b, two = c + d, u = (i - 0.5 + b / one) / cells, v = (i + 1.5 + d / two) / cells;
  return one.y * (one.x * texture(level, u) + two.x * texture(level, vec2(v.x, u.y))) + two.y * (one.x * texture(level, vec2(u.x, v.y)) + two.x * texture(level, v));
}

void main() {
  vec2 p = (gl_FragCoord.xy - centre * size) / scale;
  // The wave passing here, shared with the rest of the page (ripple.js).
  vec4 wSample = moving > 0.5 ? pond(pane.xy + vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / pane.z) : vec4(0.0);
  float wave = wSample.r;
  vec2 surge = clamp(wSample.ba, -1.5, 1.5);
  // Wider organic blend prevents a visible circular pinch around the head in Capital/Control.
  float near = smoothstep(1.24, 0.42, length((p - vec2(0.03, 0.02)) * vec2(1.20, p.y < 0.0 ? 0.55 : 0.96)));
  vec2 at = vec2(0.53, 0.40) + p * vec2(1.0, -1.0) / 2.05 + surge * 0.014;
  vec2 inside = smoothstep(vec2(0.0), vec2(0.34, 0.06), at) * smoothstep(vec2(1.0), vec2(0.80, 0.94), at);
  float hold = inside.x * inside.y;

  vec4 idForm = (form.x > 0.0 || near > 0.0 || hold > 0.0) ? identity(p, near) : vec4(0.0);
  vec4 f = vec4(0.0);
  if (form.x > 0.0) f += idForm * form.x;
  if (form.y > 0.0) f += capital(p) * form.y;
  if (form.z > 0.0) f += control(p) * form.z;
  if (form.w > 0.0) f += flow(p) * form.w;

  // Over the head every form bends into the same arcs, so the face never tears
  // and each line runs unbroken from the field into the portrait.
  if (form.x < 1.0 && near > 0.0) f.xy = mix(f.xy, idForm.xy, near);

  // The person is a solid, not a print: what is nearer moves further when the
  // view turns, and the lines ride over the brow, the nose, and the jaw.
  vec2 view = turn * vec2(1.0, -1.0) * 0.038;
  float high = 0.0, outline = 0.0, rawTone = 0.0;
  vec2 seen = at;
  // Beside the picture there is no person to look up.
  if (hold > 0.0) {
    high = textureLod(portrait, clamp(at + view * 0.5, 0.004, 0.996), 0.0).b;
    high = textureLod(portrait, clamp(at + view * (high - 0.25), 0.004, 0.996), 0.0).b;
    seen = clamp(at + view * (high - 0.25), 0.004, 0.996);
    vec3 pdat = textureLod(portrait, seen, 0.0).rgb;
    rawTone = pdat.r;
    outline = pdat.g;
    high = pdat.b;
  }
  float person = smoothstep(0.54, 0.92, outline) * hold;
  float tone = 0.0, skin = 0.0;
  vec3 faceN = vec3(0.0, 0.0, 1.0);

  vec2 slope = vec2(dFdx(f.z), dFdy(f.z)) * scale;
  vec3 n = normalize(vec3(-slope, 0.90));
  vec3 l = normalize(vec3(light, 0.75));
  float lit = clamp(dot(n, l), 0.0, 1.0);

  // Full 87944c7 luminance & relief brilliance; smooth near-face modulation without losing rim glow.
  float w = (0.16 + 0.62 * lit * lit + (form.x > 0.0 ? 0.20 * noise(p * 9.0) * form.x * (1.0 - 0.75 * near) : 0.0)) * f.w * 0.80;
  // The field falls into the person's shadow just behind the shoulder and hair.
  w *= 1.0 - 0.62 * smoothstep(0.10, 0.46, outline) * hold;

  if (person > 0.0) {
    vec3 nraw = textureLod(portraitNorm, seen, 0.0).rgb;
    faceN = normalize(vec3(nraw.xy * 2.0 - 1.0, nraw.z));
    float shape = dot(faceN, l) - l.z;
    // Crisp eye/nose-bridge modeling while keeping full highlight brilliance.
    float sculpted = pow(clamp(rawTone, 0.0, 1.0), 0.90);
    tone = clamp(sculpted * (1.0 + 0.38 * shape) + 0.025 * smoothstep(0.05, 0.32, rawTone), 0.0, 1.0);
    skin = 0.085 + 0.64 * pow(tone, 0.78);
  }

  // Feather height displacement along the silhouette so lines glide cleanly with zero sawtooth kink.
  float softEdge = smoothstep(0.14, 0.78, outline);
  f.xy -= high * (RELIEF * 0.92) * hold * softEdge;
  // The rings never stop leaving the centre; the face stays, the lines run through it.
  f.xy -= time * 0.0058;
  f.xy += wave * 0.054;
  float crest = clamp(1.0 + 1.15 * (surge.x * 0.5 - surge.y), 0.55, 1.75);
  w = mix(w, skin, person);
  lit = mix(lit, 0.14 + 0.96 * tone, person);
  f.w = max(f.w, person * 0.09);
  w *= crest;
  // Past the lower edge the same lines run on, as ink on the page: what was
  // light becomes thin and what was dark becomes full.
  float below = 1.0 - smoothstep(spill - 0.5, spill + 0.5, gl_FragCoord.y);
  w = mix(w, mix(w * 0.8, 0.12 + 0.50 * (1.0 - tone), person), below);
  // Compute phase gradient once and reuse for primary + interstitial cuts; crossing cut only exists in Capital.
  float phX = f.x * LINES;
  float room = length(vec2(dFdx(phX), dFdy(phX)));
  float ink = engraveGrad(phX, room, w);
  if (form.y > 0.0) {
    float crossWeight = mix(w, w * 0.52, form.y);
    ink = max(ink, engrave(f.y * LINES, crossWeight * (1.0 - person)));
  }
  // Light calls a second, finer interstitial cut in midtones and highlights.
  if (person > 0.0) {
    float fine = person * smoothstep(0.24, 0.80, tone) * smoothstep(0.26, 0.16, room) * (1.0 - below);
    if (fine > 0.0) ink = max(ink, engraveGrad(phX + 0.5, room, fine * max(0.0, skin - 0.27) * 0.84));
  }
  ink *= smoothstep(0.0, 0.08, f.w);

  // Full 87944c7 dual-tone metallic iridescence: cool emerald-teal left x warm bronze-gold right rim
  // into luminous bone highlights, anchored on the portrait so Control/Flow never paint bruised patches.
  const vec3 bone = vec3(0.93, 0.91, 0.86), bronze = vec3(0.84, 0.66, 0.44);
  const vec3 green = vec3(0.44, 0.67, 0.60), violet = vec3(0.45, 0.47, 0.63);
  vec3 idN = form.x >= 1.0 ? n : normalize(vec3(-vec2(dFdx(idForm.z), dFdy(idForm.z)) * scale, 0.90));
  vec3 shadeN = mix(n, normalize(mix(idN, faceN, 0.28)), person);
  float facing = shadeN.x * 0.78 + shadeN.y * 0.56 + 0.24 * noise(p * 0.9 + 11.0);
  vec3 tint = mix(violet, green, smoothstep(-0.65, -0.05, facing));
  tint = mix(tint, bronze, smoothstep(0.0, 0.48, facing));
  tint = mix(tint, bone, smoothstep(0.60, 0.96, lit) * 0.85);

  vec3 cut = tint * (0.36 + 0.76 * lit);
  float fade = spill > 0.0 ? smoothstep(0.0, 1.0, gl_FragCoord.y / spill) : 1.0;
  cut = mix(cut, vec3(0.40, 0.46, 0.43), below);
  ink *= mix(1.0, 0.85 * fade, below);
  colour = vec4(cut * ink, ink);
}`;

function compile(gl, frag) {
  const prog = gl.createProgram();
  const vs = gl.createShader(gl.VERTEX_SHADER), fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(vs, VERTEX); gl.compileShader(vs); gl.attachShader(prog, vs);
  gl.shaderSource(fs, frag); gl.compileShader(fs); gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); return null; }
  return prog;
}

function engrave(canvas, portrait) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = compile(gl, FRAGMENT);
  const pPack = program && compile(gl, BAKE_PACK);
  const pNorm = pPack && compile(gl, BAKE_NORM);
  if (!program || !pPack || !pNorm) return null;

  const makeTex = (unit) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const srcTex = makeTex(3);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, portrait);
  const packTex = makeTex(0);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 720, 720);
  const normTex = makeTex(2);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 720, 720);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, 720, 720);
  gl.useProgram(pPack);
  gl.uniform1i(gl.getUniformLocation(pPack, "src"), 3);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, packTex, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(pNorm);
  gl.uniform1i(gl.getUniformLocation(pNorm, "pack"), 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, normTex, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(srcTex);
  gl.deleteProgram(pPack);
  gl.deleteProgram(pNorm);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, packTex);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, normTex);
  gl.activeTexture(gl.TEXTURE0);

  gl.useProgram(program);
  const at = Object.fromEntries(["size", "centre", "light", "turn", "spill", "LINES", "scale", "time", "moving", "form", "map", "pane"].map((name) => [name, gl.getUniformLocation(program, name)]));
  const level = globalThis.water?.texture(gl);
  gl.uniform1i(gl.getUniformLocation(program, "portrait"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "level"), 1);
  gl.uniform1i(gl.getUniformLocation(program, "portraitNorm"), 2);
  if (level) gl.uniform4fv(at.map, level());

  const syncSize = (state) => {
    const { width } = canvas;
    const spill = state.spill, height = canvas.height - spill;
    const wide = width > height * 0.72;
    gl.viewport(0, 0, width, canvas.height);
    gl.uniform2f(at.size, width, canvas.height);
    const shortWide = wide && height < width * 0.52;
    gl.uniform2f(at.centre, shortWide ? 0.83 : wide ? 0.78 : 0.54, (spill + height * (wide ? 0.51 : 0.73)) / canvas.height);
    const scale = wide ? height * 0.50 : Math.min(width * 0.62, height * 0.30);
    gl.uniform1f(at.scale, scale);
    // Lines about four pixels apart, however large the opening is.
    gl.uniform1f(at.LINES, Math.min(150, scale / state.quality / (wide ? 4.6 : 3.3)));
    gl.uniform1f(at.spill, spill);
  };
  const draw = (state) => {
    gl.uniform2f(at.light, state.light[0], state.light[1]);
    gl.uniform2f(at.turn, state.turn[0], state.turn[1]);
    gl.uniform1f(at.time, state.time);
    const active = Boolean(globalThis.water?.moving);
    gl.uniform1f(at.moving, active ? 1 : 0);
    if (active && level) gl.uniform4fv(at.map, level());
    gl.uniform3f(at.pane, 0, state.top, state.quality);
    gl.uniform4fv(at.form, state.form);
    // What has long left the top of the screen is not drawn.
    const gone = Math.max(0, Math.floor((-state.top - 400) * state.quality));
    if (gone > 0) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, canvas.width, Math.max(0, canvas.height - gone));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
  return { syncSize, draw };
}

async function start() {
  const portrait = new Image();
  portrait.src = "/portrait-tone.webp?v=2";
  try { await portrait.decode(); } catch { return; }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const renderer = engrave(canvas, portrait);
  if (!renderer) return;

  const HOLD = 9, CHANGE = 4.5, FORMS = 4;
  const controls = hero.querySelector("[data-engraving-controls]");
  const choices = [...controls.querySelectorAll("[data-form]")];
  const still = hero.querySelector("picture");
  const pointer = [0, 0];
  const state = { time: 0, form: new Float32Array([1, 0, 0, 0]), light: [-0.45, 0.6], turn: [0, 0], spill: 0, top: 0, quality: 1 };
  let from = 0, to = 0, held = 0, change = 1, visible = false, frame = 0, last = 0;
  let heroTopDoc = 0, heroH = 1;

  const resize = () => {
    const quality = Math.min(devicePixelRatio || 1, 2);
    const box = hero.querySelector(".engraving").getBoundingClientRect();
    const hBox = hero.getBoundingClientRect();
    heroTopDoc = hBox.top + scrollY;
    heroH = Math.max(1, hBox.height);
    canvas.width = Math.round(box.width * quality);
    canvas.height = Math.round(box.height * quality);
    state.quality = quality;
    state.spill = Math.max(0, Math.round((box.height - heroH) * quality));
    state.top = heroTopDoc - scrollY;
    renderer.syncSize(state);
    renderer.draw(state);
  };
  const mark = () => choices.forEach((button, index) => button.setAttribute("aria-pressed", String(index === to)));
  const go = (index) => {
    if (index === to) return;
    from = change < 0.5 ? from : to;
    to = index; change = 0; held = 0;
    mark();
  };
  const step = (now) => {
    frame = requestAnimationFrame(step);
    const dt = Math.min(now - last, 50) / 1000;
    last = now;
    state.time += dt;
    if (change < 1) change = Math.min(1, change + dt / CHANGE);
    else if ((held += dt) > HOLD) go((to + 1) % FORMS);
    const ease = change * change * change * (change * (change * 6 - 15) + 10);
    state.form.fill(0);
    state.form[from] += 1 - ease;
    state.form[to] += ease;
    const fLight = 1 - Math.exp(-dt * 2.45);
    state.light[0] += (-0.45 + 0.25 * Math.sin(state.time * 0.13) + pointer[0] * 0.5 - state.light[0]) * fLight;
    state.light[1] += (0.6 + pointer[1] * 0.4 - state.light[1]) * fLight;
    // The head follows the pointer a little, and breathes when nobody is there.
    // Scrolling away tips it back, as a card is tilted in the hand.
    state.top = heroTopDoc - scrollY;
    const leaving = Math.min(1, -state.top / heroH);
    state.turn[0] += (0.55 * Math.sin(state.time * 0.23) + pointer[0] * 0.9 - state.turn[0]) * (1 - Math.exp(-dt * 1.83));
    state.turn[1] += (0.25 * Math.sin(state.time * 0.17) + pointer[1] * 0.6 + leaving * 1.9 - state.turn[1]) * (1 - Math.exp(-dt * 4.35));
    renderer.draw(state);
  };
  const run = () => {
    const go = visible && !document.hidden && !reduced.matches;
    if (go && !frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
  };

  const onPointer = (event) => {
    if (event.pointerType !== "mouse") return;
    pointer[0] = event.clientX / innerWidth * 2 - 1;
    pointer[1] = 1 - event.clientY / innerHeight * 2;
  };
  const onChoice = choices.map((button, index) => {
    const fn = () => go(index);
    button.addEventListener("click", fn);
    return [button, fn];
  });
  hero.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", run);
  const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
  const boxObserver = new ResizeObserver(resize);
  sight.observe(hero);
  boxObserver.observe(hero);
  const consent = () => {
    canvas.hidden = reduced.matches;
    if (reduced.matches) still.hidden = false;
    controls.hidden = reduced.matches;
    run();
  };
  reduced.addEventListener("change", consent);
  canvas.addEventListener("webglcontextlost", () => {
    visible = false; run(); sight.disconnect(); boxObserver.disconnect();
    document.removeEventListener("visibilitychange", run);
    hero.removeEventListener("pointermove", onPointer);
    reduced.removeEventListener("change", consent);
    onChoice.forEach(([button, fn]) => button.removeEventListener("click", fn));
    canvas.remove(); still.hidden = false; controls.hidden = true;
    if (++revivals < 6) setTimeout(() => { if (!reduced.matches) start(); }, 1000);
  });
  canvas.addEventListener("animationend", () => { still.hidden = true; });

  hero.querySelector(".engraving").append(canvas);
  resize();
  mark();
  consent();
}

let revivals = 0;
if (hero) {
  if (reduced.matches) reduced.addEventListener("change", start, { once: true });
  else start();
}
