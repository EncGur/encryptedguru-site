// Research portraits: the opening is cut again on every frame, the way the
// homepage is. The rings (or the current) keep travelling, pass behind the
// person, and run over the face, following the brow, the nose, and the jaw.
// Between the lines the photograph itself stays visible, at full resolution.
// Without JavaScript, WebGL 2, or motion consent the still picture remains.

(() => {
  const opening = document.querySelector(".opener .page-title-visual");
  const name = ["monero", "plasma", "aave"].find((page) => document.body.classList.contains(`${page}-page`));
  if (!opening || !name) return;
  const title = opening.closest(".page-title"), still = opening.querySelector("img");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 620px)");
  const VERSION = "1";

  // The same measures as scripts/build-portraits.py, in pixels of the photograph:
  // [frame width, frame height, left, top], [photo width, height used, height].
  // Collar origins sit well below the coat hem so no bullseye pole ever appears on the lapel.
  const PAGES = {
    monero: { lines: [632, 612, 578, 10], reach: 1500, wide: [2154, 1554, 900, 170, 1254], tall: [1254, 1524, 0, 250, 1214], photo: [1254, 1254], collar: [655, 1880] },
    plasma: { lines: [0, 0, 0, 9.4], reach: 1300, wide: [1906, 1538, 820, 190, 1348], tall: [1086, 1428, 0, 250, 1118], photo: [1086, 1448], collar: [0, 0] },
    aave: { lines: [543, 560, 440, 9.4], reach: 1400, wide: [1986, 1468, 900, 110, 1358], tall: [1086, 1348, 0, 190, 1098], photo: [1086, 1448], collar: [570, 1860] },
  };
  const page = PAGES[name];

  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 frame;   // width, height, left, top
uniform vec4 lines;   // centre, disc, pitch
uniform vec4 photo;   // width, height used, height, reach
uniform vec4 map;
uniform vec4 pane;    // left, top in the window; window pixels per canvas pixel; canvas height
uniform vec2 light, turn, collar;
uniform float time, sink, header, moving;
uniform bool tall;
uniform sampler2D figure, level, world, field;
out vec4 colour;

const float RELIEF = 10.5;

vec4 pond(vec2 p) {
  vec2 cells = vec2(textureSize(level, 0)), x = (p * map.xy + map.zw) * cells - 0.5, i = floor(x), f = x - i;
  vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = 2.0 / 3.0 - f * f * (1.0 - 0.5 * f), d = f * f * f / 6.0, c = 1.0 - a - b - d;
  vec2 one = a + b, two = c + d, u = (i - 0.5 + b / one) / cells, v = (i + 1.5 + d / two) / cells;
  return one.y * (one.x * texture(level, u) + two.x * texture(level, vec2(v.x, u.y))) + two.y * (one.x * texture(level, vec2(u.x, v.y)) + two.x * texture(level, v));
}
float height(vec2 at) { return textureLod(field, vec2(clamp((at.x + frame.z) / frame.x, 0.002, 0.998) * 0.5, (at.y + frame.w) / frame.y), 0.0).b; }
float phase(vec2 p, vec2 centre, float pitch) {
  if (lines.z == 0.0) return (p.y + 46.0 * sin(p.x / 260.0 + p.y / 520.0) + 22.0 * sin(p.x / 118.0 - p.y / 300.0 + 1.0)) / pitch;
  vec2 d = p - centre;
  float r = length(d), a = atan(d.y, d.x);
  float calm = smoothstep(lines.z * 0.95, lines.z * 1.9, r);
  return (r + calm * (16.0 * sin(5.0 * a + r / 190.0) + 9.0 * sin(9.0 * a - r / 120.0))) / pitch;
}
// How much of this pixel a line of the given width covers.
float cut(float at, float step, float width) {
  return clamp((width * 0.5 - abs(fract(at) - 0.5)) / step + 0.5, 0.0, 1.0);
}
float luma(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }

void main() {
  float unit = frame.y / pane.w;  // photograph pixels per canvas pixel
  vec2 here = vec2(gl_FragCoord.x, pane.w - gl_FragCoord.y);
  vec2 full = here * unit, share = full / frame.xy;
  vec4 wSample = moving > 0.5 ? pond(pane.xy + here * pane.z) : vec4(0.0);
  float wave = wSample.r;
  vec2 surge = clamp(wSample.ba, -1.5, 1.5);
  float crest = clamp(1.0 + 1.15 * (surge.x * 0.5 - surge.y), 0.60, 1.65);
  vec2 at = full - frame.zw + surge * 18.0;
  // Fade strictly to 0.0 before the canvas bottom edge so no horizontal seam can ever appear.
  float foot = 1.0 - (tall ? smoothstep(0.68, 0.95, share.y) : smoothstep(0.74, 0.95, share.y));
  float end = smoothstep(0.0, 0.30, foot);
  float flow = time * 0.45 - wave * 3.8;

  // Behind: the surroundings of the photograph, a little further away.
  vec2 back = at - vec2(turn.x, -turn.y) * 11.0 - vec2(0.0, sink);
  vec2 seat = (back + frame.zw) / frame.xy;
  vec2 sheet = vec2(clamp(seat.x, 0.002, 0.998) * 0.5, seat.y);
  vec3 place = texture(field, sheet).rgb;
  float far = place.g * photo.w;
  float run = phase(back, lines.xy, lines.w) - 5.5 * place.r;
  float open = 1.0 - smoothstep(photo.w * 0.10, photo.w, far);
  open *= tall ? smoothstep(-0.02, 0.05, min(share.x, 1.0 - share.x))
               : (0.48 + 0.52 * smoothstep(0.28, 0.54, share.x)) * smoothstep(0.0, 0.12, share.x);
  float shine = texture(field, sheet + vec2(0.5, 0.0)).r * 1.02;
  float width = open * (0.22 + 0.42 * shine) * smoothstep(0.0, 0.12, share.y) * (0.08 + 0.92 * foot);
  // The slope is taken before the flow is added, so a line never breaks where the phase wraps.
  float grain = max(length(vec2(dFdx(run), dFdy(run))) * 1.1, 1e-4);
  float ink = cut(run - flow, grain, min(0.80, width * crest)) * smoothstep(0.0, 0.10, open) * (0.08 + 0.92 * smoothstep(header * 0.85, header * 1.75, share.y)) * end;
  if (!tall) ink *= (0.60 + 0.40 * smoothstep(0.28, 0.54, share.x)) * (1.0 - smoothstep(0.76, 0.88, share.y) * (1.0 - smoothstep(0.32, 0.58, share.x)));
  // Full-saturation world colour matching 87944c7 vibrancy, with clean alpha fade before canvas bottom.
  vec3 lit = texture(world, seat).rgb * (1.0 - 0.45 * pow(place.r, 90.0 / 26.0)) * mix(1.0, crest, 0.35);
  vec4 behind = vec4(lit * ink, ink);

  // Skip all foreground portrait relief/normal/figure sampling well outside the photograph bounds.
  if (at.x < -40.0 || at.x > photo.x + 40.0 || at.y < -40.0 || at.y > photo.y + 40.0) {
    colour = behind;
    return;
  }

  // In front: the person is a solid. What is nearer moves further when the view
  // turns, and the lines ride over it.
  vec2 view = vec2(turn.x, -turn.y) * -28.0;
  float high = height(at + view * 0.4);
  high = height(at + view * (high - 0.2));
  high = height(at + view * (high - 0.2));
  vec2 seen = at + view * (high - 0.2);
  vec4 person = texture(figure, vec2(seen.x, min(seen.y, photo.y - 1.0)) / photo.xz, -0.6);
  // Over the person the rings sweep cleanly from below the coat hem and lie closer together.
  float over = phase(at, collar, lines.w * 0.74) - high * RELIEF;
  float fine = max(length(vec2(dFdx(over), dFdy(over))) * 1.1, 1e-4);

  if (person.a <= 0.001) {
    colour = behind;
    return;
  }

  person.rgb /= person.a;
  float side = smoothstep(0.0, 0.10, seen.x / photo.x) * (tall ? smoothstep(0.0, 0.10, 1.0 - seen.x / photo.x) : 1.0);
  float ripple = 0.024 * sin(seen.x / 95.0);
  float solid = 1.0 - (tall ? smoothstep(0.64, 0.90, share.y + ripple) : smoothstep(0.64, 0.86, share.y + ripple));
  float tone = clamp(luma(person.rgb), 0.0, 1.0);

  // The light turns with the view and models the face.
  float e = 8.0;
  vec2 rise = vec2(height(seen + vec2(e, 0)) - height(seen - vec2(e, 0)), height(seen - vec2(0, e)) - height(seen + vec2(0, e))) * photo.x / (2.0 * e);
  vec3 l = normalize(vec3(light, 0.78));
  float shape = dot(normalize(vec3(-rise * 0.34, 1.0)), l) - l.z;

  // Preserve 100% photographic colour, warmth, and sharpness (zero grey desaturation).
  float swell = clamp((0.26 + 0.52 * pow(tone, 0.70) + 0.22 * shape) * crest, 0.10, 0.90);
  float ridge = cut(over - flow, fine, swell);
  ridge = mix(ridge, swell, smoothstep(0.66, 1.36, fine));
  float peak = max(person.r, max(person.g, person.b));
  float gain = mix(0.46, 1.34, ridge) * (1.0 + 0.40 * shape);
  vec3 skin = person.rgb * min(gain, 1.0 / max(peak, 1e-3));
  // Down the coat the grooves open and the lines alone run on into the page.
  float coat = max(cut(over - flow, fine, max(solid * 1.5, (0.24 + 0.36 * (1.0 - tone)) * (0.04 + 0.96 * foot))), smoothstep(0.76, 1.0, solid));
  float body = person.a * coat * end * side;

  colour = vec4(skin * body, body) + behind * (1.0 - body);
}`;

  const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const fetchPicture = async (file) => {
    const picture = new Image();
    picture.src = `/${name}-${file}.webp?v=${VERSION}`;
    await picture.decode();
    return picture;
  };

  let started = false, revivals = 0;
  const start = async () => {
    if (started) return;
    started = true;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return;
    const program = gl.createProgram();
    const vs = gl.createShader(gl.VERTEX_SHADER), fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(vs, VERTEX); gl.compileShader(vs); gl.attachShader(program, vs);
    gl.shaderSource(fs, FRAGMENT); gl.compileShader(fs); gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const at = Object.fromEntries(["frame", "lines", "photo", "map", "pane", "light", "turn", "collar", "time", "sink", "header", "moving", "tall", "figure", "level", "world", "field"].map((key) => [key, gl.getUniformLocation(program, key)]));
    const level = globalThis.water?.texture(gl);
    ["figure", "level", "world", "field"].forEach((key, unit) => gl.uniform1i(at[key], unit));
    if (level) gl.uniform4fv(at.map, level());

    const handles = {};
    const load = (unit, picture, sharp) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, handles[unit] ??= gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, sharp);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (sharp) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sharp ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE0);
    };

    const pointer = [0, 0], state = { time: 0, light: [-0.3, 0.5], turn: [0, 0] };
    let shape = null, visible = false, frame = 0, last = 0, quality = 1;
    let docRight = 0, docBottom = 0, titleH = 1;

    // Phones and wide windows show different crops, each with its own backdrop.
    const dress = async () => {
      const tall = narrow.matches, end = tall ? "-720" : "";
      const [world, field] = await Promise.all([fetchPicture(`world${end}`), fetchPicture(`field${end}`)]);
      if (tall !== narrow.matches) return dress();
      load(2, world, false); load(3, field, false);
      shape = tall ? page.tall : page.wide;
      gl.uniform4f(at.frame, ...shape.slice(0, 4));
      gl.uniform4f(at.photo, page.photo[0], shape[4], page.photo[1], page.reach);
      gl.uniform4f(at.lines, page.lines[0], page.lines[1], page.lines[2], page.lines[3] * (tall ? 1.45 : 1));
      gl.uniform2f(at.collar, ...page.collar);
      gl.uniform1i(at.tall, tall ? 1 : 0);
      gl.uniform1f(at.header, tall ? 84 / 390 * shape[0] / shape[1] : 84 / 905);
      resize();
    };
    const resize = () => {
      if (!shape || !canvas.isConnected) return;
      quality = Math.min(devicePixelRatio || 1, 2);
      const box = canvas.getBoundingClientRect(), ratio = shape[0] / shape[1];
      docRight = box.right + scrollX;
      docBottom = box.bottom + scrollY;
      titleH = Math.max(1, title.offsetHeight);
      const wide = Math.min(box.width, box.height * ratio);
      const w = Math.max(1, Math.round(wide * quality)), h = Math.max(1, Math.round(w / ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      draw();
    };
    const draw = () => {
      if (!shape) return;
      const scale = quality, sy = scrollY;
      const left = docRight - scrollX - canvas.width / scale, top = docBottom - sy - canvas.height / scale;
      const active = Boolean(globalThis.water?.moving);
      gl.uniform1f(at.moving, active ? 1 : 0);
      if (active && level) gl.uniform4fv(at.map, level());
      gl.uniform4f(at.pane, left, top, 1 / scale, canvas.height);
      gl.uniform2f(at.light, state.light[0], state.light[1]);
      gl.uniform2f(at.turn, state.turn[0], state.turn[1]);
      gl.uniform1f(at.time, state.time);
      // Scrolling moves the lines behind the person a little slower than the person.
      gl.uniform1f(at.sink, Math.min(1, Math.max(0, sy / innerHeight)) * 0.05 * shape[1]);
      const gone = Math.max(0, Math.floor((-top - 400) * scale));
      if (gone > 0) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, 0, canvas.width, Math.max(0, canvas.height - gone));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disable(gl.SCISSOR_TEST);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
    const step = (now) => {
      frame = requestAnimationFrame(step);
      const dt = Math.min(Math.max(0, now - last), 50) / 1000;
      last = now;
      state.time += dt;
      const fLight = 1 - Math.exp(-dt * 2.45);
      const leaving = Math.min(1, Math.max(0, scrollY / titleH));
      state.light[0] += (-0.3 + 0.25 * Math.sin(state.time * 0.13) + pointer[0] * 0.5 - state.light[0]) * fLight;
      state.light[1] += (0.5 + pointer[1] * 0.4 - state.light[1]) * fLight;
      // The head follows the pointer a little, and breathes when nobody is there.
      state.turn[0] += (0.5 * Math.sin(state.time * 0.23) + pointer[0] * 0.9 - state.turn[0]) * (1 - Math.exp(-dt * 1.83));
      state.turn[1] += (0.25 * Math.sin(state.time * 0.17) + pointer[1] * 0.6 + leaving * 1.4 - state.turn[1]) * (1 - Math.exp(-dt * 4.35));
      draw();
    };
    const run = () => {
      const go = visible && !document.hidden && !reduced.matches && shape;
      if (go && !frame) { last = performance.now(); frame = requestAnimationFrame(step); }
      if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
    };
    const consent = () => {
      canvas.hidden = reduced.matches;
      if (reduced.matches) opening.classList.remove("is-living");
      run();
    };

    try {
      const [figure] = await Promise.all([fetchPicture("figure"), dress()]);
      load(0, figure, true);
    } catch { return; }

    const onPointer = (event) => {
      if (event.pointerType !== "mouse") return;
      pointer[0] = event.clientX / innerWidth * 2 - 1;
      pointer[1] = 1 - event.clientY / innerHeight * 2;
    };
    title.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", run);
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    const size = new ResizeObserver(resize);
    const crop = () => { dress().catch(() => {}); };
    narrow.addEventListener("change", crop);
    reduced.addEventListener("change", consent);
    canvas.addEventListener("animationend", () => { if (!reduced.matches) opening.classList.add("is-living"); });
    // A lost surface gives the still picture back, then is built again.
    canvas.addEventListener("webglcontextlost", () => {
      visible = false; run(); sight.disconnect(); size.disconnect();
      document.removeEventListener("visibilitychange", run);
      title.removeEventListener("pointermove", onPointer);
      narrow.removeEventListener("change", crop); reduced.removeEventListener("change", consent);
      canvas.remove(); opening.classList.remove("is-living");
      started = false;
      if (revivals++ < 5) setTimeout(begin, 1000);
    });
    opening.append(canvas);
    resize();
    consent();
    sight.observe(canvas);
    size.observe(opening);
  };
  const begin = () => {
    if (reduced.matches) reduced.addEventListener("change", begin, { once: true });
    else start();
  };
  if (still.complete) begin();
  else { still.addEventListener("load", begin, { once: true }); still.addEventListener("error", begin, { once: true }); }
})();
