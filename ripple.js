// The page is still water. Scrolling, a finger, or the pointer sets it moving:
// waves spread, cross, and die away within a couple of seconds, and the engraved
// lines ride on them, from the portrait at the top to the last paragraph. At rest
// nothing runs. Without JavaScript, WebGL 2, or motion consent the page is
// complete as it stands.

globalThis.water = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const SPEED = 0.23, KEEP = 0.991, RATE = 1 / 120;
  // The surface reaches this far past the screen above and below, in CSS pixels.
  const OVER = 140;
  const surface = document.createElement("div");
  let pool = document.createElement("canvas");
  // Start fetching the immutable vein geometry immediately so it overlaps init.
  const leafFetch = fetch("/leaf.bin?v=1", { cache: "force-cache" }).then((r) => r.arrayBuffer());

  let width = 1, height = 1, cell = 12, cols = 1, rows = 1, level, speed, stir, sheet, shift = 0;
  let fields = null;
  let awake = false, frame = 0, last = 0, spare = 0, quiet = 0, scrolled = scrollY, travelled = 120, clock = 0;
  let finger = null, waterVersion = 0, waterActive = false;
  const layers = [];

  const measure = () => {
    const w = document.documentElement.clientWidth, h = Math.max(innerHeight, pool.clientHeight || 0);
    // Keep the existing buffer while the address bar expands/collapses within the OVER cushion.
    if (w === width && h <= height + OVER && height - h < 200) return;
    width = w; height = h;
    cell = Math.min(15, Math.max(8, width / 80));
    cols = Math.ceil(width / cell) + 2; rows = Math.ceil(height / cell) + 3;
    level = new Float32Array(cols * rows); speed = new Float32Array(cols * rows);
    stir = new Float32Array(cols * rows); sheet = new Float32Array(cols * rows * 4);
    fields = [level, speed, stir];
    shift = 0;
    waterActive = false;
    waterVersion++;
    read(false);
    for (let i = 0; i < layers.length; i++) layers[i].resize?.();
  };

  // Words are printed on the material itself. For every point of the page this map
  // holds the distance to the nearest line of text, so the pigment can withdraw
  // from the words and come back between them, with no edge anywhere.
  const words = { cols: 1, rows: 1, data: new Uint8Array(1), menu: new Uint8Array(1), page: 1, wide: 1, dirty: true, bodyW: 0, bodyH: 0 };
  let scratchA = new Float32Array(0), scratchB = new Float32Array(0), wordsRG = new Uint8Array(0);

  // Branchless-interior sliding-register two-pass Chamfer distance transform.
  const spread = (far, c, r, near, slant) => {
    if (c <= 1) {
      for (let j = 1; j < r; j++) far[j] = Math.min(far[j], far[j - 1] + near);
      for (let j = r - 2; j >= 0; j--) far[j] = Math.min(far[j], far[j + 1] + near);
      return;
    }
    let d = far[0];
    for (let i = 1; i < c; i++) { d = Math.min(far[i], d + near); far[i] = d; }
    const c1 = c - 1;
    for (let j = 1; j < r; j++) {
      const row = j * c, prev = row - c;
      let p0 = far[prev], p1 = far[prev + 1];
      d = Math.min(far[row], p0 + near, p1 + slant);
      far[row] = d;
      for (let i = 1; i < c1; i++) {
        const p2 = far[prev + i + 1];
        const a = Math.min(far[row + i], d + near);
        const b = Math.min(p1 + near, p0 + slant);
        d = Math.min(a, Math.min(b, p2 + slant));
        far[row + i] = d;
        p0 = p1; p1 = p2;
      }
      far[row + c1] = Math.min(far[row + c1], d + near, p1 + near, p0 + slant);
    }
    const lastRow = (r - 1) * c;
    d = far[lastRow + c1];
    for (let i = c1 - 1; i >= 0; i--) { d = Math.min(far[lastRow + i], d + near); far[lastRow + i] = d; }
    for (let j = r - 2; j >= 0; j--) {
      const row = j * c, next = row + c;
      let n0 = far[next + c1], n1 = far[next + c1 - 1];
      d = Math.min(far[row + c1], n0 + near, n1 + slant);
      far[row + c1] = d;
      for (let i = c1 - 1; i >= 1; i--) {
        const n2 = far[next + i - 1];
        const a = Math.min(far[row + i], d + near);
        const b = Math.min(n1 + near, n0 + slant);
        d = Math.min(a, Math.min(b, n2 + slant));
        far[row + i] = d;
        n0 = n1; n1 = n2;
      }
      far[row] = Math.min(far[row], d + near, n1 + near, n0 + slant);
    }
  };

  const chartWords = (menu) => {
    const range = document.createRange();
    const root = menu ? (document.querySelector(".site-header") || document.body) : document.body;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const page = Math.max(1, surface.clientHeight), step = Math.max(8, page / 4000);
    const c = Math.ceil(width / step), r = Math.ceil(page / step), total = c * r;
    if (scratchA.length < total) {
      scratchA = new Float32Array(total);
      scratchB = new Float32Array(total);
    }
    const far = scratchA, back = scratchB;
    let maxRow = 0;
    const sy = scrollY, invStep = 1 / step;
    const mark = (box) => {
      if (box.width < 3 || box.height < 6) return;
      const top = box.top + sy;
      const j0 = Math.max(0, Math.floor(top * invStep));
      const j1 = Math.min(r, Math.ceil((top + box.height) * invStep));
      const i0 = Math.max(0, Math.floor(box.left * invStep));
      const i1 = Math.max(0, Math.min(c, Math.ceil(box.right * invStep)));
      if (i0 >= i1 || j0 >= j1) return;
      if (j1 > maxRow) maxRow = j1;
      for (let j = j0; j < j1; j++) far.fill(0, j * c + i0, j * c + i1);
    };
    far.fill(255, 0, total);
    const exclude = ".nav-more-menu, .thesis-toc, .capital-hero, .opener .page-title, .opener .site-header, .home-page .site-header, .visually-hidden, script, style, noscript";
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (!node.data.trim()) continue;
      const inside = node.parentElement;
      if (!inside || (!menu && inside.closest(exclude))) continue;
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      for (let q = 0; q < rects.length; q++) mark(rects[q]);
    }
    const extras = document.querySelectorAll(menu ? ".site-header .brand-mark" : "main .button, .recommendation-card, .map-rows, .feature-list, body:not(.opener):not(.home-page) .site-header .brand-mark");
    for (let q = 0; q < extras.length; q++) mark(extras[q].getBoundingClientRect());

    const join = width > 620 ? 44 : 12;
    // Menu links occupy only the top band of the page; rows far below are strictly 255.
    const activeRows = menu ? Math.min(r, maxRow + Math.ceil((255 + join * 2) * invStep) + 2) : r;
    const activeN = activeRows * c;

    // Columns beside each other are read together, so no stray patch stands between.
    if (width > 620) {
      const maxGap = Math.ceil(360 * invStep);
      for (let j = 0; j < activeRows; j++) {
        const base = j * c;
        for (let i = 0, end = -1; i < c; i++) {
          if (far[base + i]) continue;
          if (end >= 0 && i - end > 1 && i - end < maxGap) far.fill(0, base + end, base + i);
          end = i;
        }
      }
    }
    const near = step, slant = step * 1.414;
    if (activeRows > 0) {
      spread(far, c, activeRows, near, slant);
      for (let k = 0; k < activeN; k++) back[k] = far[k] < join ? 255 : 0;
      spread(back, c, activeRows, near, slant);
      for (let k = 0; k < activeN; k++) far[k] = back[k] > join || far[k] === 0 ? 0 : 255;
      spread(far, c, activeRows, near, slant);
    }
    const out = new Uint8Array(total);
    for (let k = 0; k < activeN; k++) out[k] = far[k];
    if (activeN < total) out.fill(255, activeN, total);
    return { cols: c, rows: r, page: r * step, wide: c * step, data: out };
  };

  // While the menu is open its words are printed instead, on the same material.
  const read = (menuOnly = false) => {
    const open = document.documentElement.classList.contains("menu-open");
    if (menuOnly && open && words.data.length > 1) {
      const m = chartWords(true);
      if (m.cols === words.cols && m.rows === words.rows) {
        words.menu = m.data;
        words.dirty = true;
        return;
      }
    }
    const map = chartWords(false);
    const menu = open ? chartWords(true).data : (words.menu.length === map.data.length ? words.menu : map.data);
    words.cols = map.cols; words.rows = map.rows;
    words.page = map.page; words.wide = map.wide;
    words.data = map.data; words.menu = menu;
    words.bodyW = width; words.bodyH = surface.clientHeight;
    words.dirty = true;
  };

  // Four numbers a cell: height, how stirred it is, and which way it slopes.
  const compose = () => {
    const lean = 6 / cell, c = cols, r = rows;
    for (let j = 0; j < r; j++) {
      const row = j * c, hasUp = j > 0, hasDn = j < r - 1;
      for (let i = 0; i < c; i++) {
        const k = row + i, m = k << 2;
        sheet[m] = level[k];
        sheet[m + 1] = stir[k];
        sheet[m + 2] = i > 0 && i < c - 1 ? (level[k + 1] - level[k - 1]) * lean : 0;
        sheet[m + 3] = hasUp && hasDn ? (level[k + c] - level[k - c]) * lean : 0;
      }
    }
    waterVersion++;
  };

  // A smooth dent at a point of the viewport, in CSS pixels.
  const drop = (x, y, size, depth) => {
    const cx = x / cell, cy = (y + shift) / cell, r = size / cell, invR = 1 / r;
    const j0 = Math.max(1, Math.floor(cy - r)), j1 = Math.min(rows - 2, Math.floor(cy + r));
    const i0 = Math.max(1, Math.floor(cx - r)), i1 = Math.min(cols - 2, Math.floor(cx + r));
    for (let j = j0; j <= j1; j++) {
      const dy = j - cy, row = j * cols;
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i - cx, dy) * invR;
        if (d < 1) level[row + i] -= depth * (0.5 + 0.5 * Math.cos(Math.PI * d));
      }
    }
    waterActive = true;
  };

  // The water belongs to the page, so it travels with it.
  const travel = (dy) => {
    shift += dy;
    const n = Math.trunc(shift / cell);
    if (!n) return;
    shift -= n * cell;
    if (Math.abs(n) >= rows) { level.fill(0); speed.fill(0); stir.fill(0); return; }
    for (let f = 0; f < 3; f++) {
      const field = fields[f];
      if (n > 0) { field.copyWithin(0, n * cols); field.fill(0, (rows - n) * cols); }
      else { field.copyWithin(-n * cols, 0, (rows + n) * cols); field.fill(0, 0, -n * cols); }
    }
  };

  const step = () => {
    const c = cols, r = rows;
    for (let j = 1; j < r - 1; j++) {
      for (let k = j * c + 1, end = k + c - 2; k < end; k++) {
        speed[k] = (speed[k] + SPEED * (level[k - 1] + level[k + 1] + level[k - c] + level[k + c] - 4 * level[k])) * KEEP;
      }
    }
    for (let k = 0, len = level.length; k < len; k++) level[k] = (level[k] + speed[k]) * 0.991;
    // Open water: the edge takes the wave with it instead of sending it back.
    for (let j = 0; j < r; j++) { const row = j * c; level[row] = level[row + 1] * 0.9; level[row + c - 1] = level[row + c - 2] * 0.9; }
    const lastRow = (r - 1) * c, prevRow = (r - 2) * c;
    for (let i = 0; i < c; i++) { level[i] = level[c + i] * 0.9; level[lastRow + i] = level[prevRow + i] * 0.9; }
  };

  const push = (dy, dt) => {
    const force = Math.min(1, Math.abs(dy) / Math.max(dt, 0.008) / 1500) ** 0.7;
    if (force < 0.01) return;
    waterActive = true;
    // A swell enters with the new content ...
    const edge = dy > 0 ? rows - 9 : 2;
    const sgn = Math.sign(dy) * Math.cos(clock * 24);
    for (let j = 0; j < 7; j++) {
      const rise = 0.17 * force * Math.sin(Math.PI * (j + 1) / 8) * sgn;
      const row = (edge + j) * cols;
      for (let i = 1; i < cols - 1; i++) level[row + i] -= rise * (0.6 + 0.4 * Math.sin(i * 5.5 / cols + clock * 2.3));
    }
    // ... and every stretch of the way drops a stone where the hand is.
    travelled += Math.abs(dy);
    if (travelled > 120) {
      travelled = 0;
      const at = finger ?? [width * (0.5 + 0.36 * Math.sin(clock * 2.1)), height * (0.5 + 0.2 * Math.sin(clock * 3.3))];
      drop(at[0], at[1], 58, 0.7 + 1.1 * force);
    }
  };

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; clock += dt;
    const dy = scrollY - scrolled;
    scrolled = scrollY;
    if (dy) { travel(dy); push(dy, dt); }
    spare = Math.min(spare + dt, RATE * 5);
    while (spare >= RATE) { step(); spare -= RATE; }
    // The stir outlives the wave a little, so whole rings show and not just crests.
    const fade = Math.exp(-dt * 2.6), c = cols, end = level.length - c;
    let most = 0;
    for (let k = c; k < end; k++) {
      const a = Math.abs(level[k]);
      const b = (stir[k] * 0.6 + (stir[k - 1] + stir[k + 1] + stir[k - c] + stir[k + c]) * 0.1) * fade;
      const v = a > b ? a : b;
      stir[k] = v;
      if (v > most) most = v;
    }
    stir.fill(0, 0, c); stir.fill(0, end);
    waterActive = most > 1e-4;
    compose();
    for (let i = 0; i < layers.length; i++) layers[i].draw?.(dt);
    quiet = most < 0.035 && !dy ? quiet + dt : 0;
    // The last trace is eased out, so that falling asleep cannot be seen.
    if (quiet) {
      for (let f = 0; f < 3; f++) {
        const field = fields[f];
        for (let k = 0, len = field.length; k < len; k++) field[k] *= 0.93;
      }
    }
    if (quiet > 0.75) sleep();
  };
  const sleep = () => {
    cancelAnimationFrame(frame); frame = 0; awake = false; quiet = 0; waterActive = false;
    level.fill(0); speed.fill(0); stir.fill(0); sheet.fill(0); waterVersion++;
    for (let i = 0; i < layers.length; i++) layers[i].draw?.(0);
  };
  const rest = () => {
    if (awake) return;
    scrolled = scrollY;
    // With reduced motion only the pattern is drawn, fixed to the page like print.
    const limit = reduced.matches ? Math.min(1, layers.length) : layers.length;
    for (let i = 0; i < limit; i++) layers[i].draw(0);
  };
  // The still picture, drawn again when the words or fonts change.
  const settle = (force = false) => {
    const bw = document.documentElement.clientWidth, bh = surface.clientHeight;
    if (!force && bw === words.bodyW && bh === words.bodyH) return;
    read(false);
    for (let i = 0; i < layers.length; i++) layers[i].layout?.();
    rest();
  };
  const wake = () => {
    if (awake || reduced.matches || document.hidden) return;
    awake = true; waterActive = true; last = performance.now(); spare = 0;
    frame = requestAnimationFrame(tick);
  };

  // Lets a WebGL context read the water level as a texture on unit 1, uploading
  // only when the simulation grid actually changed.
  const texture = (gl) => {
    const handle = gl.createTexture();
    const mapOut = new Float32Array(4);
    let size = 0, seenVersion = -1;
    return () => {
      if (size !== cols * rows || seenVersion !== waterVersion) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, handle);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        if (size !== cols * rows) {
          size = cols * rows;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, sheet);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        } else {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.FLOAT, sheet);
        }
        seenVersion = waterVersion;
        gl.activeTexture(gl.TEXTURE0);
      }
      // Viewport pixels to texture: scale, then offset.
      mapOut[0] = 1 / (cols * cell);
      mapOut[1] = 1 / (rows * cell);
      mapOut[2] = 0.5 / cols;
      mapOut[3] = (shift / cell + 0.5) / rows;
      return mapOut;
    };
  };
  const program = (gl, fragment, vertex = "#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }") => {
    const made = gl.createProgram();
    const vs = gl.createShader(gl.VERTEX_SHADER), fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(vs, vertex); gl.compileShader(vs); gl.attachShader(made, vs);
    gl.shaderSource(fs, "#version 300 es\nprecision highp float;\n" + fragment); gl.compileShader(fs); gl.attachShader(made, fs);
    gl.linkProgram(made);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) { gl.deleteProgram(made); return null; }
    gl.useProgram(made);
    const fn = (name) => gl.getUniformLocation(made, name);
    fn.program = made;
    return fn;
  };

  // The water is kept on a coarse grid. Read through a cubic curve it is round
  // again; read straight, every line on it would break into short straight pieces.
  const POND = `
vec4 pond(vec2 p) {
  vec2 cells = vec2(textureSize(level, 0)), x = (p * map.xy + map.zw) * cells - 0.5, i = floor(x), f = x - i;
  vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = 2.0 / 3.0 - f * f * (1.0 - 0.5 * f), d = f * f * f / 6.0, c = 1.0 - a - b - d;
  vec2 one = a + b, two = c + d, u = (i - 0.5 + b / one) / cells, v = (i + 1.5 + d / two) / cells;
  return one.y * (one.x * texture(level, u) + two.x * texture(level, vec2(v.x, u.y))) + two.y * (one.x * texture(level, vec2(u.x, v.y)) + two.x * texture(level, v));
}`;

  // ---------- Skin: one seamless tile of punctures and slow patches, grown on the device
  // Two-pass core-WebGL2 RGBA8 bake: evaluates bowl() once per pixel (5x less GPU ALU)
  // into 16-bit fixed-point height, then derives seamless central-difference normals.

  const SKIN_HEIGHT = `
out vec4 colour;
vec2 seed(vec2 c, float n) {
  c = mod(c, n);
  vec3 q = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973) + n * 0.0137);
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float soft(vec2 x, float n) {
  x *= n; vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(seed(i, n).x, seed(i + vec2(1, 0), n).x, f.x), mix(seed(i + vec2(0, 1), n).x, seed(i + 1.0, n).x, f.x), f.y);
}
float bowl(vec2 x) {
  float n = 84.0, low = 0.0;
  x += (vec2(soft(x, 13.0), soft(x + 0.4, 13.0)) - 0.5) * 0.02;
  vec2 i = floor(x * n), f = fract(x * n);
  for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    vec2 g = vec2(a, b), o = seed(i + g, n), v = g + 0.5 + (o - 0.5) * 0.72 - f;
    float d = length(v) / (0.13 + 0.37 * o.y * o.y);
    low = min(low, -(0.25 + 0.75 * o.y) * exp(-d * d * 1.5));
    low += 0.13 * exp(-(d - 1.35) * (d - 1.35) * 7.0);
  }
  return low + 0.20 * (soft(x, 190.0) - 0.5) + 0.12 * (soft(x + 0.3, 420.0) - 0.5);
}
void main() {
  vec2 x = gl_FragCoord.xy / 1024.0;
  float h = bowl(x);
  float q = floor(clamp((h + 2.0) * 0.25, 0.0, 1.0) * 65535.0 + 0.5);
  float hi = floor(q / 256.0) / 255.0;
  float lo = mod(q, 256.0) / 255.0;
  float patches = 0.58 * soft(x, 4.0) + 0.27 * soft(x + 0.2, 9.0) + 0.15 * soft(x + 0.7, 21.0);
  colour = vec4(hi, lo, patches, 1.0);
}`;
  const SKIN_NORMAL = `
uniform sampler2D src;
out vec4 colour;
float decode(ivec2 c) {
  vec2 rg = texelFetch(src, c & 1023, 0).rg;
  return ((rg.r * 65280.0 + rg.g * 255.0) / 65535.0) * 4.0 - 2.0;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec3 mid = texelFetch(src, c, 0).rgb;
  float h = ((mid.r * 65280.0 + mid.g * 255.0) / 65535.0) * 4.0 - 2.0;
  vec2 lean = vec2(decode(c + ivec2(1, 0)) - decode(c - ivec2(1, 0)),
                   decode(c + ivec2(0, 1)) - decode(c - ivec2(0, 1))) * 0.7;
  colour = vec4(0.5 - lean * 1.5, clamp(-h, 0.0, 1.0), mid.b);
}`;
  const skin = (gl) => {
    const before = gl.getParameter(gl.CURRENT_PROGRAM), side = 1024;
    const temp = gl.createTexture(), tile = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, temp);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tile);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, side, side);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const p1 = program(gl, SKIN_HEIGHT), p2 = p1 && program(gl, SKIN_NORMAL);
    if (p1 && p2) {
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, side, side);
      gl.useProgram(p1.program);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, temp, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(p2.program);
      gl.uniform1i(p2("src"), 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tile, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.activeTexture(gl.TEXTURE2);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    if (p1) gl.deleteProgram(p1.program);
    if (p2) gl.deleteProgram(p2.program);
    gl.deleteTexture(temp);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(before);
  };

  // ---------- Leaf: the veins grown by scripts/build-veins.py, laid into two textures
  // Fine sheet: distance (R), thickness (G), pre-baked gradient tube (BA).
  // Wide sheet: blade sink (R), pre-baked gradient sink (GB).

  const LEAF = { wide: 1440, tall: 2880 };
  const chart = (buf) => {
    const raw = new DataView(buf), len = raw.byteLength;
    let fineBuf = new Float32Array(46000 * 6), fineN = 0;
    let broadBuf = new Float32Array(26000 * 6), broadN = 0;
    let wx = new Float32Array(512), wy = new Float32Array(512), ww = new Float32Array(512);
    const pushSeg = (arr, n, x0, y0, x1, y1, w0, w1) => {
      if (n + 6 > arr.length) {
        const next = new Float32Array(arr.length * 2);
        next.set(arr);
        arr = next;
      }
      arr[n] = x0; arr[n + 1] = y0; arr[n + 2] = x1; arr[n + 3] = y1; arr[n + 4] = w0; arr[n + 5] = w1;
      return arr;
    };
    const emitFine = (x0, y0, x1, y1, w0, w1) => {
      fineBuf = pushSeg(fineBuf, fineN, x0, y0, x1, y1, w0, w1); fineN += 6;
      const rFine = (w0 > w1 ? w0 : w1) + 9;
      if ((y0 < y1 ? y0 : y1) - rFine < 0) { fineBuf = pushSeg(fineBuf, fineN, x0, y0 + LEAF.tall, x1, y1 + LEAF.tall, w0, w1); fineN += 6; }
      if ((y0 > y1 ? y0 : y1) + rFine > LEAF.tall) { fineBuf = pushSeg(fineBuf, fineN, x0, y0 - LEAF.tall, x1, y1 - LEAF.tall, w0, w1); fineN += 6; }
    };
    const emitBroad = (x0, y0, x1, y1, w0, w1) => {
      broadBuf = pushSeg(broadBuf, broadN, x0, y0, x1, y1, w0, w1); broadN += 6;
      const rBroad = (w0 > w1 ? w0 : w1) + 60;
      if ((y0 < y1 ? y0 : y1) - rBroad < 0) { broadBuf = pushSeg(broadBuf, broadN, x0, y0 + LEAF.tall, x1, y1 + LEAF.tall, w0, w1); broadN += 6; }
      if ((y0 > y1 ? y0 : y1) + rBroad > LEAF.tall) { broadBuf = pushSeg(broadBuf, broadN, x0, y0 - LEAF.tall, x1, y1 - LEAF.tall, w0, w1); broadN += 6; }
    };
    for (let k = 0; k < len;) {
      const count = raw.getUint16(k, true);
      if (count > wx.length) {
        const cap = count * 2;
        wx = new Float32Array(cap); wy = new Float32Array(cap); ww = new Float32Array(cap);
      }
      let x = raw.getInt16(k + 2, true) * 0.25, y = raw.getInt16(k + 4, true) * 0.25;
      k += 6;
      for (let n = 0; n < count; n++, k += 3) {
        x += raw.getInt8(k) * 0.25; y += raw.getInt8(k + 1) * 0.25;
        const w = 0.027 * raw.getUint8(k + 2);
        wx[n] = x; wy[n] = y; ww[n] = w > 0.5 ? w : 0.5;
      }
      // Fine sheet uses 7px Catmull-Rom chords; 360x720 blade sheet (4px/texel) uses native chords directly.
      let fx = wx[0], fy = wy[0], fw = ww[0];
      for (let n = 1; n < count; n++) {
        const iA = n > 1 ? n - 2 : 0, iB = n - 1, iC = n, iD = n + 1 < count ? n + 1 : count - 1;
        const ax = wx[iA], bx = wx[iB], cx = wx[iC], dx = wx[iD];
        const ay = wy[iA], by = wy[iB], cy = wy[iC], dy = wy[iD];
        const bw = ww[iB], cw = ww[iC];
        emitBroad(bx, by, cx, cy, bw, cw);
        const cuts = Math.max(1, Math.round(Math.hypot(cx - bx, cy - by) / 7));
        const invCuts = 1 / cuts;
        const x1 = cx - ax, x2 = 2 * ax - 5 * bx + 4 * cx - dx, x3 = 3 * bx - ax - 3 * cx + dx;
        const y1 = cy - ay, y2 = 2 * ay - 5 * by + 4 * cy - dy, y3 = 3 * by - ay - 3 * cy + dy;
        for (let m = 1; m <= cuts; m++) {
          const t = m * invCuts, u = t * t, v = u * t;
          const tx = 0.5 * (2 * bx + x1 * t + x2 * u + x3 * v);
          const ty = 0.5 * (2 * by + y1 * t + y2 * u + y3 * v);
          const tw = bw + (cw - bw) * t;
          emitFine(fx, fy, tx, ty, fw, tw);
          fx = tx; fy = ty; fw = tw;
        }
      }
    }
    return { fine: fineBuf.subarray(0, fineN), broad: broadBuf.subarray(0, broadN) };
  };
  const lay = (gl, pieces) => {
    const before = gl.getParameter(gl.CURRENT_PROGRAM);
    const at = program(gl, `
in vec2 spot; flat in vec4 ends; flat in vec2 thick;
uniform float broad;
out vec4 colour;
void main() {
  vec2 along = ends.zw - ends.xy, v = spot - ends.xy;
  float t = clamp(dot(v, along) / max(dot(along, along), 1e-4), 0.0, 1.0);
  float far = length(v - along * t), r = mix(thick.x, thick.y, t);
  colour = broad > 0.5
    ? vec4(min(1.0, 0.34 + 0.16 * r) * exp(-max(0.0, far - r) / (9.0 + 3.6 * r)), 0.0, 0.0, 1.0)
    : vec4(0.5 + (r - far) / 20.0, far < r + 2.0 ? r / 8.0 : 0.0, 0.0, 1.0);
}`, `#version 300 es
layout(location = 0) in vec4 line; layout(location = 1) in vec2 wide;
uniform float broad;
out vec2 spot; flat out vec4 ends; flat out vec2 thick;
void main() {
  vec2 along = normalize(line.zw - line.xy + 1e-5), across = vec2(-along.y, along.x);
  float wmax = max(wide.x, wide.y);
  float reach = wmax + (broad > 0.5 ? min(60.0, (9.0 + 3.6 * wmax) * 5.0) : 9.0);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  spot = mix(line.xy, line.zw, corner.x * 0.5 + 0.5) + along * corner.x * reach + across * corner.y * reach;
  ends = line; thick = wide;
  gl_Position = vec4(spot / vec2(${LEAF.wide}.0, ${LEAF.tall}.0) * 2.0 - 1.0, 0.0, 1.0);
}`);
    const grad = at && program(gl, `
uniform sampler2D src;
uniform vec2 stepUV;
uniform vec2 invSize;
uniform float scale;
uniform float mode;
out vec4 colour;
void main() {
  vec2 uv = gl_FragCoord.xy * invSize;
  vec2 mid = textureLod(src, uv, 0.0).rg;
  vec2 g = vec2(textureLod(src, uv + vec2(stepUV.x, 0.0), 0.0).r - textureLod(src, uv - vec2(stepUV.x, 0.0), 0.0).r,
                textureLod(src, uv + vec2(0.0, stepUV.y), 0.0).r - textureLod(src, uv - vec2(0.0, stepUV.y), 0.0).r) * scale;
  vec2 enc = clamp(g, -1.0, 1.0) * 0.5 + 0.5;
  colour = mode < 0.5 ? vec4(mid.r, mid.g, enc.x, enc.y) : vec4(mid.r, enc.x, enc.y, 1.0);
}`);
    if (!at || !grad) {
      if (at) gl.deleteProgram(at.program);
      if (grad) gl.deleteProgram(grad.program);
      gl.useProgram(before);
      return;
    }
    const buffer = gl.createBuffer(), layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(1, 1);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const configs = [
      [4, 1536, 0, pieces.fine, 1.2 / LEAF.wide, 1.2 / LEAF.tall, 8.0],
      [5, 360, 1, pieces.broad, 4.8 / LEAF.wide, 4.8 / LEAF.tall, 1.25],
    ];
    for (let i = 0; i < configs.length; i++) {
      const [unit, side, broad, segs, sx, sy, scale] = configs[i];
      const rawTex = gl.createTexture(), outTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rawTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side * 2);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rawTex, 0);
      gl.viewport(0, 0, side, side * 2);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(at.program);
      gl.bindVertexArray(layout);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, segs, gl.STATIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.MAX);
      gl.uniform1f(at("broad"), broad);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, segs.length / 6);
      gl.disable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);

      // Bake gradients into the unused RGBA channels so RINGS does 1 lookup instead of 5.
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, outTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side * 2);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outTex, 0);
      gl.bindVertexArray(null);
      gl.useProgram(grad.program);
      gl.uniform1i(grad("src"), 0);
      gl.uniform2f(grad("stepUV"), sx, sy);
      gl.uniform2f(grad("invSize"), 1 / side, 1 / (side * 2));
      gl.uniform1f(grad("scale"), scale);
      gl.uniform1f(grad("mode"), broad);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteTexture(rawTex);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.bindVertexArray(null);
    gl.deleteVertexArray(layout);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(at.program);
    gl.deleteProgram(grad.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(before);
  };

  // ---------- The page: ridges on a living blade, printed under the words and whole elsewhere

  const RINGS = `
uniform vec2 size, centre;
uniform vec4 map;
uniform float menu, heave, dpr, pitch, flow, top, over, growth, moving, calmWide;
uniform vec3 deep, body, glint, cool, bone, paper, faint, grain;
uniform vec4 list, figure;
uniform vec3 fall, night;
uniform vec4 stage;
uniform vec2 area, leaf;
uniform vec4 whorls[8];
uniform float base;
uniform sampler2D level, tile, words, veins, blade;
out vec4 colour;
const vec3 SUN = normalize(vec3(-0.52, -0.66, 0.62));
${POND}
// Lines of one spacing everywhere: where the pattern opens up, a new line grows
// between each two, so the density never lets go.
vec2 weave(float phase, float scale, float more, float aa, float w) {
  float side = (fract(phase * scale + 0.5) - 0.5) * 2.0, other = (fract(phase * scale) - 0.5) * 2.0;
  float a = w * (1.0 - 0.5 * more), b = w * 0.5 * more;
  float one = smoothstep(aa, -aa, abs(side) - a), two = smoothstep(aa, -aa, abs(other) - b) * smoothstep(0.0, 0.08, b);
  return one > two ? vec2(one, side / max(a, 0.05)) : vec2(two, other / max(b, 0.05));
}
// Pigment comes in line by line: each has its own reach, so the ends lie loose like
// the tips of brush hair and never on one contour.
float pigment(float phase, float scale, float more, float aa, float d, float loose, float gain) {
  float whole = 0.0;
  for (int k = 0; k < 2; k++) {
    float turn = phase * scale + (k == 0 ? 0.5 : 0.0), side = (fract(turn) - 0.5) * 2.0;
    for (int m = 0; m < 2; m++) {
      float next = m == 0 ? 0.0 : side < 0.0 ? -1.0 : 1.0, id = (floor(turn) + next + (k == 0 ? 0.0 : 0.5)) / scale;
      float own = fract(sin(mod(id, 512.0) * 91.17) * 437.58) - 0.5, v = smoothstep(fall.x, fall.y, d + own * loose);
      float a = (v * 1.25 + gain * v) * (k == 0 ? 1.0 - 0.5 * more : 0.5 * more);
      whole = max(whole, smoothstep(aa, -aa, abs(side - 2.0 * next) - a) * smoothstep(0.0, 0.12, v) * (k == 0 ? 1.0 : smoothstep(0.0, 0.08, a)));
    }
  }
  return whole;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr - vec2(0.0, over);
  vec4 water = moving > 0.5 ? pond(p) : vec4(0.0);
  vec2 wave = water.rg, slope = water.ba;
  vec2 q = p - centre;
  float r = length(q * vec2(1.0, 0.86)), moved = smoothstep(0.02, 0.36, wave.g);
  // Whorls stand along the page, left and right in turn, as in a fingerprint:
  // the lines close around each of them and squeeze through between.
  float bow = 26.0 * sin(p.x / 210.0 + q.y / 330.0);
  float turn = floor((p.y + top) / 620.0);
  int first = clamp(int(turn - base), 0, 5);
  for (int k = first; k < first + 3; k++) {
    vec4 whorl = whorls[k];
    vec2 d = p - whorl.xy;
    d.x *= whorl.z;
    bow += whorl.w * exp2(dot(d, d) * -2.7744135e-5);
  }
  float calm = (r * 0.55 + bow) / 24.0, phase = calm + wave.r * heave / 24.0 - flow;
  // Spacing is judged on calm water, so a wave squeezes the lines and never tears them.
  float g = max(length(vec2(dFdx(calm), dFdy(calm))) * dpr, 1e-5);
  vec2 climb = vec2(dFdx(phase), dFdy(phase));
  float run_ = length(climb);
  float open_ = clamp(-log2(g * pitch), -3.0, 7.0), step_ = floor(open_), more = smoothstep(0.0, 1.0, open_ - step_);
  float scale = exp2(step_), aa = max(run_ * scale * 2.0, 1e-4);

  // The surface belongs to the page and is pushed about by the wave.
  vec2 ground = vec2(p.x, p.y + top) - slope * 26.0;
  vec2 gx = vec2(0.0), gy = vec2(0.0);
  if (moving > 0.5) { gx = dFdx(ground) * 1024.0; gy = dFdy(ground) * 1024.0; }
  const vec2 thin = vec2(1.0, 0.27);
  float patches = texture(tile, ground / 1300.0).a;
  // Behind a portrait the veins sink away, so none of them crosses the person.
  float below = p.y + top - fall.z, loose = 2.0 * (patches - 0.5);
  float apart = smoothstep(stage.z > 0.5 ? 0.0 : 80.0, stage.z > 0.5 ? 150.0 : 330.0, length(max(abs(p - figure.xy) - figure.zw, 0.0)));
  if (stage.w > 1.5) apart *= smoothstep(-160.0, 260.0, below + 120.0 * loose);
  else if (stage.w > 0.5 && stage.z > 0.5) apart *= smoothstep(-80.0, 120.0, below + 50.0 * loose);
  apart = mix(apart, 1.0, menu);
  float grown = growth;
  vec2 lobe = (ground * leaf.y + vec2(leaf.x, 0.0)) / vec2(${LEAF.wide}.0, ${LEAF.tall}.0);
  // Single fetch per sheet: gradients were pre-baked into the unused channels.
  float flipX = 1.0 - 2.0 * mod(floor(lobe.x), 2.0);
  vec4 rib = textureLod(veins, lobe, 0.0);
  float thick = rib.g * 8.0 / leaf.y, edge = (rib.r - 0.5) * 20.0 / leaf.y;
  vec2 tube = edge > -9.0 ? (rib.ba * 2.0 - 1.0) * vec2(flipX, 1.0) : vec2(0.0);
  vec3 bl = textureLod(blade, lobe, 0.0).rgb;
  vec2 sink = (bl.gb * 2.0 - 1.0) * (0.8 * leaf.y) * vec2(flipX, 1.0);

  // Near words the ridges are a blind emboss in the paper. Further out each one takes
  // pigment as a hairline and widens until they touch and the material is whole:
  // tone comes from the width of a line, as in any engraving, and never from a blur.
  vec2 near = textureLod(words, vec2(p.x, p.y + top) / area, 0.0).rg * 255.0;
  float d = mix(min(near.x, length(max(abs(p - list.xy) - list.zw, 0.0))), near.y, menu);
  float bare = d;
  d += 190.0 * (patches - 0.5) * smoothstep(12.0, 110.0, d);
  d *= 1.0 + 0.9 * (patches - 0.5);
  float vivid = smoothstep(fall.x, fall.y, d);
  // Right under an opening the material is always whole; on the homepage it glows organically through the coat hem.
  float under = stage.w < 0.5 ? 0.0 : stage.w > 1.5
    ? smoothstep(stage.z > 0.5 ? 200.0 : 300.0, -140.0, below + 70.0 * loose) * smoothstep(14.0, 92.0, bare) * (1.0 - menu)
    : smoothstep(stage.z > 0.5 ? 120.0 : 210.0, 20.0, below) * max(smoothstep(8.0, 70.0, bare), smoothstep(26.0, 0.0, below)) * (1.0 - menu);
  vivid = max(vivid, under);

  float w = 0.60 + 0.08 * sin(r / 90.0 + p.y / 140.0) + moved * clamp(1.5 * (slope.x * 0.5 - slope.y), -0.30, 0.34);
  vec2 line = weave(phase, scale, more, aa, w);
  float ink = vivid <= 0.0 ? 0.0 : vivid >= 1.0 ? 1.0 : pigment(phase, scale, more, aa, max(d, mix(fall.x, fall.y * 1.25, under)), (fall.y - fall.x) * 0.55 * smoothstep(8.0, 80.0, bare), 0.25 * moved * clamp(slope.x * 0.5 - slope.y, -1.0, 1.0));
  ink = max(ink, smoothstep(0.80, 1.0, vivid));

  // A vein tapers towards the words and goes on under them as relief alone.
  float shy = edge - thick * 0.45 * (1.0 - smoothstep(0.0, 0.6, vivid)) - (1.0 - grown) * (thick + 1.0);
  float vein = smoothstep(-0.75, 0.75, shy) * mix(0.42, 1.0, smoothstep(0.5, 1.7, thick)) * apart;
  float blind = smoothstep(-0.8, 0.8, edge - (1.0 - grown) * (thick + 1.0));

  // The lie of the surface: ridge, puncture, the blade swelling between its veins,
  // the vein as a cord on top, and the wave under it all.
  vec2 across = normalize(vec2(climb.x, -climb.y) + 1e-6);
  float round_ = clamp(line.y, -1.0, 1.0) * line.x;
  vec2 swell = sink * 3.4 * grown * grain.x;
  // Round, not folded: level along the crown and steep at the sides.
  float crown = clamp(1.0 - edge / max(thick, 0.6), 0.0, 1.0);
  vec2 cordDir = normalize(tube + 1e-5);
  vec2 cord = -cordDir * crown * smoothstep(-1.6, 0.2, edge) * min(1.1, 0.35 + thick * 0.3) * grown * apart;
  vec2 surge = -slope * 2.6;
  float shown = mix(ink, smoothstep(0.03, 0.62, vivid), vein);

  float homeRun = 0.0, homeHaze = 0.0;
  if (stage.w > 1.5 && below < 480.0) {
    homeRun = smoothstep(stage.z > 0.5 ? 210.0 : 420.0, stage.z > 0.5 ? -80.0 : -260.0, below + (stage.z > 0.5 ? 60.0 : 95.0) * loose);
    float veil = homeRun * homeRun * (3.0 - 2.0 * homeRun);
    homeHaze = veil * sqrt(max(veil, 0.0));
  }

  vec3 skin = vec3(0.0);
  if (shown > 0.0) {
    float wide = moving > 0.5 ? log2(max(max(length(gx), length(gy)), 1e-6)) : calmWide;
    float fibreLod = moving > 0.5 ? log2(max(max(length(gx * thin), length(gy * thin)), 1e-6) / 140.0) : calmWide - 7.129283;
    // Preserve 100% micro-relief & specular vibrancy at normal view; only soften extreme sub-pixel flicker.
    float mipFade = 1.0 / (1.0 + 0.14 * max(0.0, wide - 1.3));
    vec4 pits = textureLod(tile, ground / 500.0, wide - 8.965784);
    float fibre = textureLod(tile, ground * thin / 140.0, fibreLod).a;
    float low = bl.r;
    vec2 lean = across * round_ * 0.62 * (1.0 - 0.94 * vein);
    lean += (pits.rg - 0.5) * 2.4 * mipFade * grain.y * (1.0 - vein) * (0.45 + 0.55 * line.x);
    vec3 n = normalize(vec3(lean + swell + cord + surge, 1.0));
    // The eye is close, so the angle changes over the screen and as the page moves by.
    vec3 eye = normalize(vec3((vec2(0.5, 0.45) * vec2(size.x / dpr, size.y / dpr - 2.0 * over) - p) / 1500.0, 1.0));
    vec3 half_ = normalize(SUN + eye);
    float day = max(dot(n, SUN), 0.0), gloss = max(dot(n, half_), 0.0);
    // Exact multiply chain for gloss^16 and gloss^90 (zero transcendental pow calls).
    float g2 = gloss * gloss, g4 = g2 * g2, g8 = g4 * g4, sheen = g8 * g8, g32 = sheen * sheen, g64 = g32 * g32;
    float spark = g64 * sheen * g8 * g2 * mipFade;
    float cover = (0.55 + 0.45 * line.x) * (1.0 - 0.55 * pits.b * grain.y) * (1.0 - 0.45 * low * (1.0 - vein) * grain.x);
    // Structural colour: the hue follows the angle of the surface and slow patches in it.
    float film = 0.5 + 1.9 * (patches - 0.5) + 0.55 * dot(n.xy, vec2(0.75, -0.65)) + 0.85 * (eye.y - 0.4 * eye.x) + 0.25 * (pits.b - 0.3);
    vec3 hue = mix(cool, body, smoothstep(0.08, 0.42, film));
    hue = mix(hue, glint, smoothstep(0.50, 0.92, film) * grain.z);
    float pool = smoothstep(0.18, 0.78, 0.5 + 1.5 * (textureLod(tile, ground / 2100.0 + 0.3, wide - 11.036174).a - 0.5) + 0.5 * dot(swell, SUN.xy));
    skin = deep * (0.7 + 1.0 * day) + hue * cover * (0.14 + 0.55 * day * day + (0.55 * sheen + 0.34 * spark * (0.3 + line.x)) * (0.35 + 1.3 * pool));
    vec3 cordlight = bone * (0.20 + 0.66 * day + 0.40 * sheen);
    // Under the light side of a cord lies its shadow.
    float shade = smoothstep(-9.0, 0.0, edge) * (1.0 - vein) * clamp(dot(cordDir, SUN.xy), 0.0, 1.0) * min(1.0, thick * 0.4) * grown * apart;
    skin *= 1.0 - 0.72 * shade;
    skin = mix(skin, cordlight, vein);
    skin *= mix(0.78 + 0.44 * fibre, 0.90 + 0.20 * fibre, grain.y);

    // Under an opening the dark the words stand on runs out into the leaf seamlessly.
    if (stage.w > 0.5 && below < 480.0) {
      if (stage.w < 1.5) {
        float y = 1.0 + below / stage.y, u = p.x * dpr / size.x;
        float head = 1.0 - clamp(y / (stage.z > 0.5 ? 0.16 : 0.26), 0.0, 1.0);
        float side = stage.z > 0.5 ? clamp((y - 0.34) / 0.28, 0.0, 1.0) : u < 0.40 ? mix(1.0, 0.78, clamp((u - 0.14) / 0.26, 0.0, 1.0)) : 0.78 * clamp((0.72 - u) / 0.32, 0.0, 1.0);
        float cover_ = 1.0 - (1.0 - head) * (1.0 - side);
        float run = smoothstep(stage.z > 0.5 ? 150.0 : 250.0, -30.0, below + 70.0 * loose);
        float cut = max(weave(phase, scale, more, aa, run * 1.3).x * smoothstep(0.0, 0.1, run), smoothstep(0.7, 1.0, run));
        skin = mix(skin, night, (1.0 - menu) * cover_ * mix(cut, run, vein));
      } else {
        float trace = weave(phase, scale, more, aa, homeRun * 1.05).x * smoothstep(0.0, 0.35, homeRun);
        skin = mix(skin, night, (1.0 - menu) * mix(homeHaze, max(homeHaze, trace * 0.5), 0.30 * (1.0 - vein)));
      }
    }
  }

  // Under words the sheet lies almost flat: the ridges and the cords are felt, no more.
  vec2 press = across * round_ * 0.42 + swell * 0.16 + cord * 0.8 + surge * 0.45;
  float relief = dot(normalize(vec3(press, 1.0)), SUN) / SUN.z - 1.0;
  vec3 quiet = mix(paper, body, faint.x + faint.y * line.x * 0.8 + faint.z * blind * min(1.0, 0.3 + thick * 0.3) + 0.10 * faint.y * moved);
  quiet *= 1.0 + 0.085 * clamp(relief, -1.0, 1.0);
  if (stage.w > 1.5 && below < 480.0) {
    quiet = mix(quiet, night, (1.0 - menu) * homeHaze);
  }
  colour = vec4(mix(quiet, skin, shown), 1.0);
}`;

  let turn = () => {};
  let revived = 0;
  const page = () => {
    surface.className = "water";
    surface.setAttribute("aria-hidden", "true");
    const gl = pool.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    const at = gl && program(gl, RINGS);
    if (!at) return false;
    surface.append(pool);
    document.body.prepend(surface);
    document.documentElement.classList.add("has-water");
    const level = texture(gl);
    skin(gl);
    ["level", "tile", "words", "veins", "blade"].forEach((name, k) => gl.uniform1i(at(name), k + 1));
    const map3 = gl.createTexture();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, map3);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    const list = document.querySelector(".thesis-toc"), person = document.querySelector(".opener .page-title-visual");
    // The surface tone, read once per change instead of once per frame.
    let paper = [1, 1, 1], night = false, ground = [0, 0, 0];
    const tone = () => {
      paper = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).slice(0, 3).map((n) => n / 255);
      night = paper[0] < 0.5;
      ground = getComputedStyle(document.body).getPropertyValue("--tone").match(/[\da-f]{2}/gi)?.map((n) => parseInt(n, 16) / 255) ?? ground;
    };
    const upload = () => {
      words.dirty = false;
      const len = words.data.length, need = len * 2;
      if (wordsRG.length < need) wordsRG = new Uint8Array(need);
      const d = words.data, m = words.menu;
      for (let k = 0; k < len; k++) { wordsRG[k << 1] = d[k]; wordsRG[(k << 1) | 1] = m[k]; }
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, map3);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, words.cols, words.rows, 0, gl.RG, gl.UNSIGNED_BYTE, wordsRG.subarray(0, need));
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.activeTexture(gl.TEXTURE0);
      tone();
    };
    const names = Object.fromEntries(["size", "centre", "map", "dpr", "pitch", "flow", "top", "over", "growth", "moving", "calmWide", "deep", "body", "glint", "cool", "bone", "grain", "paper", "faint", "menu", "heave", "night", "stage", "list", "figure", "fall", "area", "leaf", "whorls", "base"].map((n) => [n, at(n)]));
    const opening = document.querySelector(".capital-hero, .opener .page-title");
    const home = document.body.classList.contains("home-page");
    // Each subject is one living material: shadow, full-saturation pigment body, luminous highlight,
    // cool shadow turn, and sculpted veins; then swell, pores, and glint (>= 87944c7 vibrancy).
    const materials = {
      "monero-page": { deep: [0.085, 0.012, 0.008], body: [0.86, 0.20, 0.02], glint: [1.0, 0.66, 0.20], cool: [0.50, 0.02, 0.05], bone: [0.98, 0.56, 0.24], grain: [1.0, 1.0, 1.0] },
      "aave-page": { deep: [0.040, 0.014, 0.12], body: [0.42, 0.20, 0.86], glint: [0.34, 0.84, 0.95], cool: [0.62, 0.12, 0.62], bone: [0.68, 0.62, 0.98], grain: [1.0, 1.0, 1.0] },
      "plasma-page": { deep: [0.00, 0.085, 0.19], body: [0.01, 0.40, 0.68], glint: [0.20, 0.70, 0.84], cool: [0.00, 0.22, 0.52], bone: [0.90, 0.97, 0.98], grain: [0.55, 0.22, 0.45] },
    };
    const material = Object.entries(materials).find(([name]) => document.body.classList.contains(name))?.[1]
      ?? { deep: [0.006, 0.050, 0.030], body: [0.03, 0.50, 0.27], glint: [0.98, 0.80, 0.24], cool: [0.00, 0.30, 0.34], bone: [0.66, 0.74, 0.36], grain: [1.0, 1.0, 1.0] };
    // Upload static uniforms once instead of every frame.
    gl.uniform1f(names.over, OVER);
    for (const name of ["deep", "body", "glint", "cool", "bone", "grain"]) gl.uniform3fv(names[name], material[name]);

    const whorlsBuf = new Float32Array(32);
    const paperBuf = new Float32Array(3), faintBuf = new Float32Array(3);
    // Document-relative rects cached on resize/settle to eliminate per-frame getBoundingClientRect.
    let openingDoc = null, personDoc = null;
    const updateLayout = () => {
      const sy = scrollY;
      if (opening) {
        const b = opening.getBoundingClientRect();
        openingDoc = { top: b.top + sy, height: b.height, bottom: b.bottom + sy };
      } else openingDoc = null;
      if (person) {
        const s = person.getBoundingClientRect();
        personDoc = { cx: s.left + s.width * 0.5, cyDoc: s.top + sy + s.height * 0.5, hw: s.width * 0.5, hh: s.height * 0.5 };
      } else personDoc = null;
    };

    let open = document.documentElement.classList.contains("menu-open") ? 1 : 0, aim = open;
    let dpr = 1, grown = 0, flow = 0, passed = scrollY;
    // Phones take the drawing away from pages in the background. It is laid again.
    const lost = () => {
      layers.splice(layers.indexOf(layer), 1);
      pool.remove(); pool = document.createElement("canvas");
      const again = () => {
        if (document.hidden) { document.addEventListener("visibilitychange", again, { once: true }); return; }
        if (++revived < 6 && page()) { height = 0; measure(); rest(); return; }
        // Without the surface the page is plain paper.
        surface.remove(); document.documentElement.classList.remove("has-water");
      };
      setTimeout(again, 300);
    };
    const layer = {
      layout: updateLayout,
      resize() {
        // One picture for every device, as fine as its screen shows it.
        dpr = Math.min(devicePixelRatio || 1, 2);
        pool.width = Math.round(width * dpr); pool.height = Math.round((height + 2 * OVER) * dpr);
        pool.style.height = `${height + 2 * OVER}px`;
        gl.viewport(0, 0, pool.width, pool.height);
        updateLayout();
        layer.draw(0);
      },
      // dt is the time since the last frame, or 0 for the picture at rest.
      draw(dt = 0) {
        const top = scrollY;
        const boxTop = openingDoc ? openingDoc.top - top : 0;
        const boxH = openingDoc ? openingDoc.height : 1;
        const boxBottom = openingDoc ? openingDoc.bottom - top : -999;
        if (home && !open && boxBottom > height + 420) {
          if (!layer.blank) { gl.clearColor(ground[0], ground[1], ground[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); layer.blank = true; }
          return;
        }
        if (layer.blank) { gl.clearColor(0, 0, 0, 0); layer.blank = false; }
        // Read sticky .thesis-toc before any DOM style write to avoid read-after-write layout thrashing.
        const rail = list?.getBoundingClientRect();
        if (words.dirty) upload();
        const map = level();
        // The surface is set down where the page is now and scrolls with it, so the
        // words never leave their ground, however late the next frame comes.
        pool.style.transform = `translateY(${top - OVER}px)`;
        gl.uniform1f(names.growth, 1 - (1 - grown) ** 3);
        gl.uniform1f(names.moving, waterActive ? 1 : 0);
        gl.uniform1f(names.calmWide, Math.log2(1024 / dpr));
        gl.uniform2f(names.area, words.wide, words.page);
        // The midrib keeps its place on the screen. Wide screens see the leaf larger,
        // small ones see more of it.
        const wide = width > 620;
        const zoom = Math.min(1, LEAF.wide / width) * (wide ? 1 : 1.5);
        gl.uniform2f(names.leaf, 0.62 * (LEAF.wide - width * zoom), zoom);
        // Where a page opens on ink, the open menu stands on that ink too.
        const ink = opening ? open : 0;
        const l0 = night ? 0.035 : 0.02, l1 = night ? 0.08 : 0.07, l2 = night ? 0.09 : 0.065;
        paperBuf[0] = paper[0] + (ground[0] - paper[0]) * ink;
        paperBuf[1] = paper[1] + (ground[1] - paper[1]) * ink;
        paperBuf[2] = paper[2] + (ground[2] - paper[2]) * ink;
        faintBuf[0] = l0 + (0.035 - l0) * ink;
        faintBuf[1] = l1 + (0.08 - l1) * ink;
        faintBuf[2] = l2 + (0.09 - l2) * ink;
        gl.uniform1f(names.menu, open);
        gl.uniform3fv(names.paper, paperBuf);
        gl.uniform3fv(names.faint, faintBuf);
        gl.uniform3fv(names.night, ground);
        gl.uniform4f(names.stage, boxTop, boxH, wide ? 0 : 1, openingDoc ? (home ? 2 : 1) : 0);
        // A small screen has short waves; they may not fold the lines over each other.
        gl.uniform1f(names.heave, Math.min(44, cell * 3.4));
        gl.uniform3f(names.fall, wide ? 18 : 10, wide ? 235 : 96, openingDoc ? openingDoc.bottom : -999);
        if (rail) gl.uniform4f(names.list, rail.left + rail.width * 0.5, rail.top + rail.height * 0.5, rail.width * 0.5, rail.height * 0.5);
        else gl.uniform4f(names.list, -9999, -9999, 0, 0);
        if (personDoc) gl.uniform4f(names.figure, personDoc.cx, personDoc.cyDoc - top, personDoc.hw, personDoc.hh);
        else gl.uniform4f(names.figure, -9999, -9999, 0, 0);
        gl.uniform2f(names.size, pool.width, pool.height);
        gl.uniform2f(names.centre, width * (openingDoc ? (home && wide ? 0.79 : 0.62) : 0.86), openingDoc ? boxTop + boxH * (wide ? 0.72 : 0.4) : -top - 120);
        gl.uniform4fv(names.map, map);
        // Whorls stand along the page, left and right in turn.
        const base = Math.floor((top - OVER) / 620) - 1;
        gl.uniform1f(names.base, base + 1);
        for (let n = 0; n < 8; n++) {
          const k = base + n, side = (((k % 2) + 2) % 2) * 2 - 1, o = n << 2;
          whorlsBuf[o] = width * (0.5 + side * (0.30 + 0.12 * Math.sin(k * 2.7)));
          whorlsBuf[o + 1] = (k + 0.5 + 0.25 * Math.sin(k * 4.1)) * 620 - top;
          whorlsBuf[o + 2] = 1 / (1 + 0.35 * Math.sin(k * 1.9));
          whorlsBuf[o + 3] = 170 + 60 * Math.sin(k * 3.3);
        }
        gl.uniform4fv(names.whorls, whorlsBuf);
        gl.uniform1f(names.dpr, dpr);
        gl.uniform1f(names.pitch, wide ? 7.6 : 6.2);
        // Scrolling pumps the rings outward, but never by more than a quarter of a
        // line between two frames: beyond that they would seem to run backwards.
        flow += Math.max(-2.6 * dt, Math.min(2.6 * dt, (top - passed) * 0.004)); passed = top;
        gl.uniform1f(names.top, top);
        gl.uniform1f(names.flow, reduced.matches ? 0 : flow);
        // Draw behind the homepage opening so the hero dissolves into the leaf with no seam.
        // Above the dissolve start (boxBottom - margin), RINGS is mathematically solid `night`;
        // clearing that band and scissoring the shader draw is bit-exact and skips ~57% of pixels at scrollY=0.
        if (home && !open) {
          const solidBottom = boxBottom - (wide ? 365 : 150);
          const solidPx = Math.floor((solidBottom + OVER) * dpr);
          if (solidPx > 0) {
            const drawH = Math.max(0, pool.height - solidPx);
            gl.enable(gl.SCISSOR_TEST);
            gl.clearColor(ground[0], ground[1], ground[2], 1);
            gl.scissor(0, drawH, pool.width, pool.height - drawH);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (drawH > 0) {
              gl.scissor(0, 0, pool.width, drawH);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.disable(gl.SCISSOR_TEST);
            return;
          }
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    // The lines withdraw from the page's words and gather around the menu's.
    turn = (on) => {
      aim = on ? 1 : 0;
      if (on) read(true);
      if (reduced.matches) { open = aim; rest(); return; }
      const from = open, start = performance.now();
      const move = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / 620)), goal = on ? 1 : 0;
        if (aim !== goal || !layers.includes(layer)) return;
        open = from + (goal - from) * t * t * (3 - 2 * t);
        if (!awake) layer.draw(0);
        if (t < 1) requestAnimationFrame(move);
      };
      requestAnimationFrame(move);
    };
    pool.addEventListener("webglcontextlost", lost);
    layers.unshift(layer);
    // The veins arrive a moment later and grow in; everything else is there at once.
    leafFetch.then((buf) => {
      if (!layers.includes(layer)) return;
      lay(gl, chart(buf));
      gl.viewport(0, 0, pool.width, pool.height);
      // It grows once a visit; on the pages after that the same leaf is already there.
      let known = false;
      try { known = sessionStorage.getItem("leaf") === "1"; sessionStorage.setItem("leaf", "1"); } catch { /* grows each time */ }
      if (reduced.matches || known) { grown = 1; if (!awake) layer.draw(0); return; }
      const start = performance.now();
      const grow = (now) => {
        grown = Math.min(1, Math.max(0, (now - start) / 1400));
        if (!awake) layer.draw(0);
        if (grown < 1 && layers.includes(layer)) requestAnimationFrame(grow);
      };
      requestAnimationFrame(grow);
    }).catch(() => { /* no veins this time: the ridges stand alone */ });
    return true;
  };

  // ---------- What moves the water

  const listen = () => {
    let due = 0;
    addEventListener("scroll", () => {
      if (!reduced.matches) wake();
      else due ||= requestAnimationFrame(() => { due = 0; rest(); });
    }, { passive: true });
    addEventListener("resize", measure, { passive: true });
    addEventListener("touchstart", (event) => {
      const touch = event.touches[0];
      finger = [touch.clientX, touch.clientY];
      if (reduced.matches) return;
      wake(); drop(finger[0], finger[1], 40, 0.9);
    }, { passive: true });
    addEventListener("touchmove", (event) => { const touch = event.touches[0]; finger = [touch.clientX, touch.clientY]; }, { passive: true });
    addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      const next = [event.clientX, event.clientY];
      if (!finger) { finger = next; return; }
      const far = Math.hypot(next[0] - finger[0], next[1] - finger[1]);
      if (far < 14) return;
      finger = next;
      wake(); drop(next[0], next[1], 34, Math.min(0.42, 0.05 + far / 260));
    }, { passive: true });
    addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      wake(); drop(event.clientX, event.clientY, 46, 1.5);
    }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden && awake) sleep(); });
    reduced.addEventListener("change", () => { if (awake) sleep(); settle(true); });
    // Each new heading lands like a stone.
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting || !awake) return;
      drop(entry.boundingClientRect.left + Math.min(120, entry.boundingClientRect.width / 2), entry.boundingClientRect.top + 20, 54, 1.1);
    }), { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll("main h2").forEach((node) => seen.observe(node));
  };

  const fontsLoadedAtInit = document.fonts?.status === "loaded";
  if (page()) {
    height = 0; measure();
    listen();
    new ResizeObserver(() => settle(false)).observe(document.body);
    if (!fontsLoadedAtInit) document.fonts?.ready.then(() => settle(true));
  }
  return {
    texture,
    menu: (on) => turn(on),
    touch: (x, y) => { wake(); drop(x, y, 60, 1.8); },
    get awake() { return awake; },
    get moving() { return waterActive; },
  };
})();
