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

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 centre;
uniform vec2 light;
uniform float scale;
uniform float time;
uniform vec4 form;
uniform sampler2D portrait;
out vec4 colour;

const float TAU = 6.2831853;
const float LINES = 64.0;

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
vec4 identity(vec2 p) {
  vec2 q = p + 0.06 * vec2(noise(p * 1.7 + time * 0.05), noise(p * 1.7 + 7.0 - time * 0.04));
  q += 0.018 * noise(p * 7.0);
  q.y *= 0.86;
  float r = length(q + vec2(-0.03, 0.50));
  float finger = length(p * vec2(1.24, 0.86));
  return vec4(vec2(r * 0.92 - 0.70), 0.62 * exp(-1.3 * dot(p, p)) + 0.10 * noise(p * 2.0 + 3.0), smoothstep(1.06, 0.80, finger));
}
vec4 capital(vec2 p) {
  float r = length(p), a = atan(p.y, p.x) + time * 0.02;
  float swell = smoothstep(0.02, 0.34, r) * smoothstep(0.90, 0.66, r);
  float petals = swell * (0.055 * sin(a * 9.0) + 0.030 * sin(a * 18.0 + time * 0.12));
  float dome = 1.0 - 0.55 * r * r - 0.18 * r * r * r * r;
  return vec4(r * 0.62 + petals, r * 0.62 - petals, 0.62 * dome, smoothstep(0.99, 0.97, r));
}
vec4 control(vec2 p) {
  float w = sqrt(0.012 + p.x * p.x * 0.55);
  float y = p.y / w;
  float phase = y * 0.40 + 0.012 * sin(p.x * 4.0 - time * 0.5);
  return vec4(phase, phase, 0.55 * w * exp(-0.9 * y * y), smoothstep(2.6, 1.1, abs(y)));
}
vec4 flow(vec2 p) {
  float t = time * 0.16;
  float h = 0.22 * sin(p.x * 1.7 + t + 1.3 * p.y) + 0.12 * sin(p.x * 3.1 - t * 1.4 - 2.1 * p.y)
          + 0.16 * noise(p * vec2(0.9, 1.6) + t * 0.5);
  return vec4(vec2(p.y * 0.8 + h), h * 1.3, 1.0);
}

float engrave(float phase, float w) {
  float d = abs(fract(phase * LINES) - 0.5) * 2.0;
  float aa = max(length(vec2(dFdx(phase), dFdy(phase))) * LINES * 2.0, 1e-4);
  return mix(smoothstep(aa, -aa, d - w), clamp(w, 0.0, 1.0), smoothstep(0.7, 1.6, aa));
}

void main() {
  vec2 p = (gl_FragCoord.xy - centre * size) / scale;
  vec4 f = vec4(0.0);
  if (form.x > 0.0) f += identity(p) * form.x;
  if (form.y > 0.0) f += capital(p) * form.y;
  if (form.z > 0.0) f += control(p) * form.z;
  if (form.w > 0.0) f += flow(p) * form.w;

  // Over the head every form bends into the same arcs, so the face never tears
  // and each line runs unbroken from the field into the portrait.
  float near = smoothstep(1.0, 0.45, length((p - vec2(0.03, 0.02)) * vec2(1.25, p.y < 0.0 ? 0.55 : 1.0)));
  if (form.x < 1.0) f.xy = mix(f.xy, identity(p).xy, near);

  vec2 slope = vec2(dFdx(f.z), dFdy(f.z)) * scale;
  vec3 n = normalize(vec3(-slope, 0.9));
  vec3 l = normalize(vec3(light, 0.75));
  float lit = clamp(dot(n, l), 0.0, 1.0);

  // Engraving: tone comes from the swelling of each line, not from its colour.
  float w = (0.05 + 0.66 * pow(lit, 2.2) + 0.20 * noise(p * 9.0) * form.x) * f.w;
  // The portrait takes over the width of the same lines.
  vec2 at = vec2(0.53, 0.40) + p * vec2(1.0, -1.0) / 2.05;
  vec2 inside = smoothstep(vec2(0.0), vec2(0.34, 0.06), at) * smoothstep(vec2(1.0), vec2(0.80, 0.94), at);
  at = clamp(at, 0.002, 0.998);
  float tone = texture(portrait, at * vec2(0.5, 1.0)).r;
  float person = texture(portrait, at * vec2(0.5, 1.0) + vec2(0.5, 0.0)).r * inside.x * inside.y;
  w = mix(w * 0.8, 0.06 + 0.92 * pow(tone, 0.85), person);
  lit = mix(lit, 0.15 + 0.95 * tone, person);
  f.w = max(f.w, person);
  float ink = max(engrave(f.x, w), engrave(f.y, w * (1.0 - 0.9 * person))) * smoothstep(0.0, 0.08, f.w);

  // Colour-shifting ink: bronze where the relief faces the light, green, then
  // violet as it turns away.
  vec3 bone = vec3(0.92, 0.91, 0.86), bronze = vec3(0.80, 0.63, 0.45);
  vec3 green = vec3(0.45, 0.63, 0.57), violet = vec3(0.45, 0.46, 0.62);
  float turn = n.x * 0.75 + n.y * 0.55 + 0.25 * noise(p * 0.9 + 11.0);
  vec3 tint = mix(violet, green, smoothstep(-0.65, -0.05, turn));
  tint = mix(tint, bronze, smoothstep(0.0, 0.5, turn));
  tint = mix(tint, bone, smoothstep(0.62, 0.96, lit) * 0.85);

  colour = vec4(tint * (0.35 + 0.75 * lit) * ink, ink);
}`;

function engrave(canvas, portrait) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const at = Object.fromEntries(["size", "centre", "light", "scale", "time", "form"].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, portrait);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  return (state) => {
    const { width, height } = canvas;
    const wide = width > height * 0.72;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(at.size, width, height);
    gl.uniform2f(at.centre, wide ? 0.78 : 0.54, wide ? 0.51 : 0.73);
    gl.uniform1f(at.scale, wide ? height * 0.50 : Math.min(width * 0.62, height * 0.30));
    gl.uniform2f(at.light, state.light[0], state.light[1]);
    gl.uniform1f(at.time, state.time);
    gl.uniform4fv(at.form, state.form);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

async function start() {
  const portrait = new Image();
  portrait.src = "/portrait-tone.webp?v=1";
  try { await portrait.decode(); } catch { return; }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const draw = engrave(canvas, portrait);
  if (!draw) return;

  const HOLD = 9, CHANGE = 4.5, FORMS = 4;
  // The motion is slow, so phones draw every other frame and save the battery.
  const PACE = matchMedia("(pointer: coarse)").matches ? 30 : 15;
  const controls = hero.querySelector("[data-engraving-controls]");
  const choices = [...controls.querySelectorAll("[data-form]")];
  const toggle = controls.querySelector("[data-toggle]");
  const pointer = [0, 0];
  const state = { time: 0, form: new Float32Array([1, 0, 0, 0]), light: [-0.45, 0.6] };
  let from = 0, to = 0, held = 0, change = 1, paused = false, visible = false, frame = 0, last = 0;
  let quality = Math.min(devicePixelRatio || 1, PACE > 20 ? 1.5 : 2), slow = 0, patient = false;

  const resize = () => {
    const box = hero.getBoundingClientRect();
    canvas.width = Math.round(box.width * quality);
    canvas.height = Math.round(box.height * quality);
    draw(state);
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
    const gap = now - last;
    if (gap < PACE) return;
    last = now;
    const dt = Math.min(gap, 50) / 1000;
    // Give up resolution, not smoothness, on slower devices.
    slow = gap > PACE + 18 && gap < 200 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 20 && quality > 0.8) { quality *= 0.8; slow = 0; resize(); }
    // Still too slow at the lowest resolution: hold the picture, unless asked to play.
    if (slow > 45 && !patient) { slow = 0; setPaused(true); return; }
    state.time += dt;
    if (change < 1) change = Math.min(1, change + dt / CHANGE);
    else if ((held += dt) > HOLD) go((to + 1) % FORMS);
    const ease = change * change * change * (change * (change * 6 - 15) + 10);
    state.form.fill(0);
    state.form[from] += 1 - ease;
    state.form[to] += ease;
    state.light[0] += (-0.45 + 0.25 * Math.sin(state.time * 0.13) + pointer[0] * 0.5 - state.light[0]) * 0.04;
    state.light[1] += (0.6 + pointer[1] * 0.4 - state.light[1]) * 0.04;
    draw(state);
  };
  const run = () => {
    const go = !paused && visible && !document.hidden && !reduced.matches;
    if (go && !frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
  };

  choices.forEach((button, index) => button.addEventListener("click", () => { patient = true; go(index); setPaused(false); }));
  const setPaused = (value) => {
    paused = value;
    toggle.textContent = paused ? "Play" : "Pause";
    toggle.setAttribute("aria-label", paused ? "Play the background animation" : "Pause the background animation");
    run();
  };
  toggle.addEventListener("click", () => { patient = true; setPaused(!paused); });
  hero.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    pointer[0] = event.clientX / innerWidth * 2 - 1;
    pointer[1] = 1 - event.clientY / innerHeight * 2;
  }, { passive: true });
  document.addEventListener("visibilitychange", run);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(hero);
  new ResizeObserver(resize).observe(hero);
  const consent = () => {
    canvas.hidden = reduced.matches;
    controls.hidden = reduced.matches;
    run();
  };
  reduced.addEventListener("change", consent);
  canvas.addEventListener("webglcontextlost", () => { visible = false; run(); canvas.remove(); controls.hidden = true; });

  hero.querySelector(".engraving").append(canvas);
  resize();
  mark();
  consent();
}

if (hero) {
  if (reduced.matches) reduced.addEventListener("change", start, { once: true });
  else start();
}
