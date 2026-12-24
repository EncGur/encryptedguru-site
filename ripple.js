// The page is still water. Scrolling, a finger, or the pointer sets it moving:
// waves spread, cross, and die away within a couple of seconds, and the engraved
// lines ride on them, from the portrait at the top to the last paragraph. At rest
// nothing runs. Without JavaScript, WebGL 2, or motion consent the page is
// complete as it stands.

globalThis.water = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const SPEED = 0.23, KEEP = 0.991, RATE = 1 / 120;
  let off = false;
  try { off = localStorage.getItem("ripples") === "off"; } catch { /* storage blocked: ripples stay on */ }

  let width = 1, height = 1, cell = 12, cols = 1, rows = 1, level, speed, stir, sheet, shift = 0;
  let awake = false, frame = 0, last = 0, spare = 0, quiet = 0, scrolled = scrollY, travelled = 120, clock = 0;
  let finger = null;
  const layers = [];

  const measure = () => {
    const w = document.documentElement.clientWidth, h = Math.max(innerHeight, pool.clientHeight || 0);
    if (w === width && h <= height && height - h < 160) return;
    width = w; height = h;
    cell = Math.min(15, Math.max(8, width / 80));
    cols = Math.ceil(width / cell) + 2; rows = Math.ceil(height / cell) + 3;
    level = new Float32Array(cols * rows); speed = new Float32Array(cols * rows);
    stir = new Float32Array(cols * rows); sheet = new Float32Array(cols * rows * 4);
    shift = 0;
    read();
    layers.forEach((layer) => layer.resize?.());
  };

  // Words lie on paper: straight-edged labels, laid on the material like the ones
  // beside a specimen. They are part of the document, so they never lag behind it.
  const table = document.createElement("div");
  table.className = "labels";
  table.setAttribute("aria-hidden", "true");
  const read = () => {
    const range = document.createRange();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const grounds = new Map();
    // Text that already stands on a ground of its own needs no label.
    const covered = (node) => {
      if (!node || node === document.body) return false;
      if (!grounds.has(node)) {
        const style = getComputedStyle(node);
        grounds.set(node, style.position === "fixed" || !/^rgba\(.*, 0\)$|^transparent$/.test(style.backgroundColor) && node.clientHeight > 90 || covered(node.parentElement));
      }
      return grounds.get(node);
    };
    const wide = width > 620, near = wide ? 40 : 46, tall = wide ? 54 : 46, pad = wide ? 28 : 12;
    let boxes = [];
    const entries = new Map();
    const join = (a, b) => { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); };
    while (walk.nextNode()) {
      const inside = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || inside.closest(".nav-more-menu, .thesis-toc, .opener .page-title, .opener .site-header, .visually-hidden, script, style, noscript") || covered(inside)) continue;
      range.selectNodeContents(walk.currentNode);
      for (const box of range.getClientRects()) {
        if (box.width < 3 || box.height < 6) continue;
        const next = [box.left, box.top + scrollY, box.right, box.bottom + scrollY], entry = inside.closest(".recommendation-card, .feature-list, .map-rows");
        // One entry, one label, however far apart its columns stand.
        if (entry && entries.has(entry)) join(entries.get(entry), next);
        else { boxes.push(next); if (entry) entries.set(entry, next); }
      }
    }
    document.querySelectorAll("body:not(.opener):not(.home-page) .site-header .brand-mark").forEach((mark) => {
      const box = mark.getBoundingClientRect();
      boxes.push([box.left, box.top + scrollY, box.right, box.bottom + scrollY]);
    });
    // Lines that stand close together share one label.
    for (let count = 0; count !== boxes.length;) {
      count = boxes.length;
      const merged = [];
      for (const box of boxes) {
        const home = merged.find((m) => box[0] - near < m[2] + near && m[0] - near < box[2] + near && box[1] - tall < m[3] && m[1] < box[3] + tall);
        if (home) join(home, box);
        else merged.push(box);
      }
      boxes = merged;
    }
    while (table.children.length > boxes.length) table.lastChild.remove();
    while (table.children.length < boxes.length) table.append(document.createElement("div"));
    boxes.forEach(([left, top, right, bottom], k) => {
      // On a phone every label has the same width, so the material runs in bands.
      const from = wide ? Math.max(0, left - pad) : 8, to = wide ? Math.min(width, right + pad) : width - 8, style = table.children[k].style;
      style.left = `${from}px`; style.top = `${top - pad * 0.8}px`;
      style.width = `${to - from}px`; style.height = `${bottom - top + pad * 1.6}px`;
    });
  };
  // Two numbers a cell are used: height, and how stirred it is.
  const compose = () => {
    for (let k = 0, m = 0; k < level.length; k++, m += 4) { sheet[m] = level[k]; sheet[m + 1] = stir[k]; }
  };

  // A smooth dent at a point of the viewport, in CSS pixels.
  const drop = (x, y, size, depth) => {
    const cx = x / cell, cy = (y + shift) / cell, r = size / cell;
    for (let j = Math.max(1, Math.floor(cy - r)); j <= Math.min(rows - 2, cy + r); j++) {
      for (let i = Math.max(1, Math.floor(cx - r)); i <= Math.min(cols - 2, cx + r); i++) {
        const d = Math.hypot(i - cx, j - cy) / r;
        if (d < 1) level[j * cols + i] -= depth * (0.5 + 0.5 * Math.cos(Math.PI * d));
      }
    }
  };

  // The water belongs to the page, so it travels with it.
  const travel = (dy) => {
    shift += dy;
    const n = Math.trunc(shift / cell);
    if (!n) return;
    shift -= n * cell;
    if (Math.abs(n) >= rows) { level.fill(0); speed.fill(0); stir.fill(0); return; }
    for (const field of [level, speed, stir]) {
      if (n > 0) { field.copyWithin(0, n * cols); field.fill(0, (rows - n) * cols); }
      else { field.copyWithin(-n * cols, 0, (rows + n) * cols); field.fill(0, 0, -n * cols); }
    }
  };

  const step = () => {
    for (let j = 1; j < rows - 1; j++) {
      for (let k = j * cols + 1, end = k + cols - 2; k < end; k++) {
        speed[k] = (speed[k] + SPEED * (level[k - 1] + level[k + 1] + level[k - cols] + level[k + cols] - 4 * level[k])) * KEEP;
      }
    }
    for (let k = 0; k < level.length; k++) level[k] = (level[k] + speed[k]) * 0.991;
    // Open water: the edge takes the wave with it instead of sending it back.
    for (let j = 0; j < rows; j++) { level[j * cols] = level[j * cols + 1] * 0.9; level[j * cols + cols - 1] = level[j * cols + cols - 2] * 0.9; }
    for (let i = 0; i < cols; i++) { level[i] = level[cols + i] * 0.9; level[(rows - 1) * cols + i] = level[(rows - 2) * cols + i] * 0.9; }
  };

  const push = (dy, dt) => {
    const force = Math.min(1, Math.abs(dy) / Math.max(dt, 0.008) / 1500) ** 0.7;
    if (force < 0.01) return;
    // A swell enters with the new content ...
    const edge = dy > 0 ? rows - 9 : 2;
    for (let j = 0; j < 7; j++) {
      const rise = 0.17 * force * Math.sin(Math.PI * (j + 1) / 8) * Math.cos(clock * 24) * Math.sign(dy);
      for (let i = 1; i < cols - 1; i++) level[(edge + j) * cols + i] -= rise * (0.6 + 0.4 * Math.sin(i * 5.5 / cols + clock * 2.3));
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
    const fade = Math.exp(-dt * 2.6);
    for (let k = cols; k < level.length - cols; k++) stir[k] = Math.max(Math.abs(level[k]), (stir[k] * 0.6 + (stir[k - 1] + stir[k + 1] + stir[k - cols] + stir[k + cols]) * 0.1) * fade);
    stir.fill(0, 0, cols); stir.fill(0, stir.length - cols);
    compose();
    let most = 0;
    for (let k = 0; k < level.length; k += 3) most = Math.max(most, stir[k]);
    for (const layer of layers) layer.draw?.(dt);
    quiet = most < 0.02 && !dy ? quiet + dt : 0;
    if (quiet > 0.25) sleep();
  };
  const sleep = () => {
    cancelAnimationFrame(frame); frame = 0; awake = false; quiet = 0;
    level.fill(0); speed.fill(0); stir.fill(0); compose();
    for (const layer of layers) layer.draw?.(0);
  };
  const rest = () => {
    if (awake || off) return;
    scrolled = scrollY;
    compose();
    // With reduced motion only the pattern is drawn, fixed to the page like print.
    for (const layer of reduced.matches ? layers.slice(0, 1) : layers) layer.draw(0);
  };
  // The still picture, drawn again when the words, the fonts, or the appearance change.
  const settle = () => {
    read();
    rest();
  };
  const wake = () => {
    if (awake || off || reduced.matches || document.hidden) return;
    awake = true; last = performance.now(); spare = 0;
    frame = requestAnimationFrame(tick);
  };

  // Lets a WebGL context read the water level as a texture on unit 1.
  const texture = (gl) => {
    const handle = gl.createTexture();
    let size = 0;
    return () => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, handle);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (size !== cols * rows) {
        size = cols * rows;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, sheet);
        for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.FLOAT, sheet);
      gl.activeTexture(gl.TEXTURE0);
      // Viewport pixels to texture: scale, then offset.
      return [1 / (cols * cell), 1 / (rows * cell), 0.5 / cols, (shift / cell + 0.5) / rows];
    };
  };
  const program = (gl, fragment) => {
    const made = gl.createProgram();
    const vertex = "#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }";
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;\n" + fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null;
    gl.useProgram(made);
    return (name) => gl.getUniformLocation(made, name);
  };

  // ---------- Matter: one seamless tile of living surface, grown once per context
  // Red: pores. Green and blue: distance to the large and the small veins.
  // Alpha: slow patches, where the surface turns another colour.

  const MATTER = `
out vec4 colour;
vec2 seed(vec2 c, float n) {
  c = mod(c, n);
  vec3 q = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973) + n * 0.0137);
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float soft(vec2 x, float n) {
  x *= n; vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seed(i, n).x, seed(i + vec2(1, 0), n).x, f.x), mix(seed(i + vec2(0, 1), n).x, seed(i + 1.0, n).x, f.x), f.y);
}
// Distance to the border between two cells: the way a leaf divides its area.
float border(vec2 x, float n) {
  x *= n; vec2 i = floor(x), f = fract(x), near, cell; float best = 9.0, edge = 9.0;
  for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    vec2 g = vec2(a, b), v = g + seed(i + g, n) * 0.86 - f; float d = dot(v, v);
    if (d < best) { best = d; near = v; cell = g; }
  }
  for (int b = -2; b <= 2; b++) for (int a = -2; a <= 2; a++) {
    vec2 g = cell + vec2(a, b), v = g + seed(i + g, n) * 0.86 - f;
    if (dot(near - v, near - v) > 1e-5) edge = min(edge, dot(0.5 * (near + v), normalize(v - near)));
  }
  return edge;
}
void main() {
  vec2 x = gl_FragCoord.xy / 1024.0, i, f;
  float pore = 0.0;
  i = floor(x * 128.0); f = fract(x * 128.0);
  for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    vec2 g = vec2(a, b), o = seed(i + g, 128.0), v = g + 0.15 + o * 0.7 - f;
    pore = max(pore, (0.35 + 0.65 * o.y) * smoothstep(0.62, 0.05, length(v)));
  }
  vec2 bend = vec2(soft(x, 9.0), soft(x + 0.37, 9.0)) * 0.034 + vec2(soft(x, 34.0), soft(x + 0.61, 34.0)) * 0.009;
  float patches = 0.55 * soft(x, 5.0) + 0.28 * soft(x, 11.0) + 0.17 * soft(x, 26.0);
  colour = vec4(pore, sqrt(clamp(border(x + bend, 15.0) * 2.0, 0.0, 1.0)), sqrt(clamp(border(x + bend * 0.6, 44.0) * 2.0, 0.0, 1.0)), patches);
}`;
  // Binds the tile to unit 2 of a context.
  const matter = (gl) => {
    const before = gl.getParameter(gl.CURRENT_PROGRAM), tile = gl.createTexture(), side = 1024;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tile);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, side, side);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (program(gl, MATTER)) {
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tile, 0);
      gl.viewport(0, 0, side, side);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(frame);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(before);
  };

  // ---------- The page: the outer rings of the engraving, drawn close enough to shimmer

  // Veins as a leaf grows them: a midrib, side veins that rise from it, a net
  // between those, and a finer net inside the net. The homepage engraving uses the
  // same function in the same coordinates, so a vein runs from one into the other.
  const VEINS = `
vec2 veins(vec2 ground, float wide, vec4 leaf) {
  float sway = (leaf.a - 0.5) * 60.0;
  float off = ground.x - wide * (0.60 + 0.10 * sin(ground.y / 620.0) + 0.02 * sin(ground.y / 190.0)) + sway * 0.8;
  float reach = abs(off), climb = (ground.y + sway + reach * 0.62 - 0.00016 * reach * reach + (off > 0.0 ? 118.0 : 0.0)) / 236.0;
  float rib = smoothstep(4.6, 2.6, reach);
  float side = abs(fract(climb) - 0.5) * 200.0, thick = 2.9 - 1.7 * smoothstep(0.0, 760.0, reach);
  float branch = smoothstep(thick + 1.0, thick - 0.9, side);
  float net = smoothstep(0.185, 0.095, leaf.g + 0.05 * (leaf.a - 0.5)), lace = smoothstep(0.26, 0.10, leaf.b);
  return vec2(max(max(rib, branch), max(0.72 * net, 0.30 * lace)), fract(climb));
}`;
  const RINGS = VEINS + `
uniform vec2 size, centre;
uniform vec4 map;
uniform float dpr, pitch, flow, top;
uniform vec3 deep, body, glint;
uniform vec3 grain;
uniform vec3 bone;
uniform sampler2D level, tile;
out vec4 colour;
float at(vec2 p) { return texture(level, p * map.xy + map.zw).r; }
// Lines of one spacing everywhere: where the pattern opens up, a new line grows
// between each two, so the density never lets go.
// Returns how much of the ridge covers this point, and where across it we are.
vec2 weave(float calm, float phase, float w) {
  // Spacing is judged on calm water, so a wave squeezes the lines and never tears them.
  float g = max(length(vec2(dFdx(calm), dFdy(calm))) * dpr, 1e-5);
  float open_ = clamp(-log2(g * pitch), -3.0, 7.0), step_ = floor(open_), more = open_ - step_;
  more = smoothstep(0.0, 1.0, more);
  float scale = exp2(step_), aa = max(length(vec2(dFdx(phase), dFdy(phase))) * scale * 2.0, 1e-4);
  float side = (fract(phase * scale + 0.5) - 0.5) * 2.0, other = (fract(phase * scale) - 0.5) * 2.0;
  float a = w * (1.0 - 0.5 * more), b = w * 0.5 * more;
  float one = smoothstep(aa, -aa, abs(side) - a), two = smoothstep(aa, -aa, abs(other) - b) * smoothstep(0.0, 0.08, b);
  return one > two ? vec2(one, side / max(a, 0.05)) : vec2(two, other / max(b, 0.05));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr;
  float h = at(p);
  vec2 slope = vec2(at(p + vec2(6, 0)) - at(p - vec2(6, 0)), at(p + vec2(0, 6)) - at(p - vec2(0, 6)));
  vec2 q = p - centre;
  float r = length(q * vec2(1.0, 0.86));
  float moved = smoothstep(0.02, 0.36, texture(level, p * map.xy + map.zw).g);
  // Whorls stand along the page, left and right in turn, as in a fingerprint:
  // the lines close around each of them and squeeze through between.
  float bow = 26.0 * sin(p.x / 210.0 + q.y / 330.0);
  float turn = floor((p.y + top) / 620.0);
  for (float k = turn - 1.0; k < turn + 2.0; k++) {
    float side = mod(k, 2.0) * 2.0 - 1.0;
    vec2 d = p - vec2(size.x / dpr * (0.5 + side * (0.30 + 0.12 * sin(k * 2.7))), (k + 0.5 + 0.25 * sin(k * 4.1)) * 620.0 - top);
    d.x /= 1.0 + 0.35 * sin(k * 1.9);
    bow += (170.0 + 60.0 * sin(k * 3.3)) * exp(-dot(d, d) / 52000.0);
  }
  float w = 0.50 + 0.10 * sin(r / 90.0 + p.y / 140.0) + moved * clamp(1.5 * (slope.x * 0.5 - slope.y), -0.30, 0.34);
  // The surface belongs to the page and is pushed about by the wave.
  vec2 ground = vec2(p.x, p.y + top) - slope * 26.0;
  vec4 leaf = texture(tile, ground / 1180.0);
  float pore = texture(tile, ground / 430.0).r, patches = leaf.a;
  vec2 grown = veins(ground, size.x / dpr, leaf);
  float vein = grown.x * grain.x;
  float phase = (r * 0.55 + bow + h * 34.0) / 24.0 - flow;
  vec2 line = weave((r * 0.55 + bow) / 24.0, phase, w);
  // One light, from the upper left. Each ridge has a lit flank and a shaded one.
  vec2 across = normalize(vec2(dFdx(phase), -dFdy(phase)) + 1e-6), sun = vec2(-0.55, -0.83);
  float flank = clamp(line.y, -1.0, 1.0) * dot(across, sun);
  float bump = (pore - texture(tile, (ground + sun * 1.3) / 430.0).r) * 1.7 * grain.y;
  // Broad light: the surface is not flat, it swells between the side veins.
  float swell = 0.22 * sin(grown.y * 6.2832 + 0.6) + 0.9 * (patches - 0.5);
  float lit = 0.40 + 0.42 * flank + bump + 0.38 * swell + 1.6 * dot(slope, sun);
  // Structural colour: it turns with the angle of the ridge and from patch to patch.
  float film = clamp(0.46 + 2.1 * (patches - 0.5) + 0.30 * dot(across, vec2(0.8, -0.6)) + 1.4 * (slope.x - slope.y), 0.0, 1.0);
  vec3 skin = mix(deep, body, smoothstep(0.08, 0.78, lit));
  skin = mix(skin, glint, smoothstep(0.46, 1.05, lit) * smoothstep(0.26, 0.84, film) * grain.z);
  skin += glint * 0.55 * pow(pore, 3.0) * smoothstep(0.62, 1.0, lit) * grain.y;
  vec3 furrow = mix(deep * 0.7, body * 0.55, 0.45 * film + 0.25 * swell) * (1.0 - 0.4 * pore * grain.y);
  skin = mix(furrow, skin, line.x);
  skin = mix(skin, bone, vein * (0.86 + 0.14 * line.x));
  // Fibre and grain, so that no part of the ground is ever flat.
  skin *= 0.93 + 0.14 * texture(tile, ground * vec2(1.0, 0.31) / 150.0).r;
  float alpha = 1.0;
  colour = vec4(skin * alpha, alpha);
}`;

  const pool = document.createElement("canvas");
  const page = () => {
    pool.className = "water";
    pool.setAttribute("aria-hidden", "true");
    const gl = pool.getContext("webgl2", { antialias: false, alpha: true, powerPreference: "low-power" });
    const at = gl && program(gl, RINGS);
    if (!at) return false;
    document.body.prepend(pool, table);
    document.documentElement.classList.add("has-water");
    const level = texture(gl);
    matter(gl);
    gl.uniform1i(at("level"), 1);
    gl.uniform1i(at("tile"), 2);
    const names = Object.fromEntries(["size", "centre", "map", "dpr", "pitch", "flow", "top", "deep", "body", "glint", "grain", "bone"].map((n) => [n, at(n)]));
    const opening = document.querySelector(".capital-hero, .opener .page-title");
    const home = document.body.classList.contains("home-page");
    // Each subject is one material: shadow, body, glint, and vein colour, then how
    // strongly veins, pores, and glint show.
    const materials = {
      "monero-page": [[0.13, 0.02, 0.01], [0.66, 0.17, 0.02], [1.0, 0.62, 0.16], [0.98, 0.72, 0.38], [0.62, 1.0, 1.0]],
      "aave-page": [[0.06, 0.02, 0.18], [0.34, 0.16, 0.68], [0.34, 0.80, 0.90], [0.80, 0.76, 0.98], [0.62, 1.0, 1.0]],
      "plasma-page": [[0.00, 0.14, 0.29], [0.01, 0.37, 0.60], [0.16, 0.62, 0.76], [0.93, 0.97, 0.96], [1.0, 0.45, 0.6]],
    };
    const material = Object.entries(materials).find(([name]) => document.body.classList.contains(name))?.[1]
      ?? [[0.012, 0.085, 0.05], [0.035, 0.38, 0.23], [0.90, 0.76, 0.24], [0.86, 0.80, 0.42], [0.62, 1.0, 1.0]];
    let dpr = 1, slow = 0;
    // Without the surface the page is plain paper again, labels and all.
    const leave = () => {
      layers.splice(layers.indexOf(layer), 1); pool.remove(); table.remove();
      document.documentElement.classList.remove("has-water");
    };
    const layer = {
      resize() {
        // Never more than about four million pixels, whatever the screen.
        dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (width * height))) * layer.quality;
        pool.width = Math.round(width * dpr); pool.height = Math.round(height * dpr);
        gl.viewport(0, 0, pool.width, pool.height);
        layer.draw(0);
      },
      quality: 1,
      draw(dt) {
        // Slower devices get a coarser pool first, and none at all if that is not enough.
        slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 24) {
          slow = 0;
          if (layer.quality < 0.5) { leave(); return; }
          layer.quality *= 0.7; layer.resize(); return;
        }
        const box = opening?.getBoundingClientRect();
        if (home && box.bottom > height + 40) { if (!layer.blank) { gl.clear(gl.COLOR_BUFFER_BIT); layer.blank = true; } return; }
        layer.blank = false;
        const map = level();
        gl.uniform2f(names.size, pool.width, pool.height);
        gl.uniform2f(names.centre, width * (box ? home && width > 620 ? 0.79 : 0.62 : 0.86), box ? box.top + box.height * (width > 620 ? 0.72 : 0.4) : -scrollY - 120);
        gl.uniform4fv(names.map, map);
        gl.uniform1f(names.dpr, dpr);
        gl.uniform1f(names.pitch, width > 620 ? 7.6 : 6.2);
        // Scrolling pumps the rings outward, faster than the page itself moves.
        gl.uniform1f(names.top, scrollY);
        gl.uniform1f(names.flow, reduced.matches ? 0 : (scrollY * 0.004) % 1000);
        ["deep", "body", "glint", "bone", "grain"].forEach((name, k) => gl.uniform3fv(names[name], material[k]));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    pool.addEventListener("webglcontextlost", leave);
    layers.push(layer);
    return true;
  };

  // ---------- Pictures: every drawn surface bends with the wave that crosses it

  const PICTURE = `
uniform vec4 map, box, crop;
uniform float high, bend;
uniform sampler2D world, level;
out vec4 colour;
float at(vec2 p) { return texture(level, p * map.xy + map.zw).r; }
void main() {
  vec2 uv = vec2(gl_FragCoord.x, high - gl_FragCoord.y) / vec2(box.w, high);
  vec2 p = box.xy + uv * vec2(box.z, box.z * high / box.w);
  vec2 slope = vec2(at(p + vec2(6, 0)) - at(p - vec2(6, 0)), at(p + vec2(0, 6)) - at(p - vec2(0, 6)));
  uv += slope * bend / box.z * vec2(1.0, box.w / high);
  vec4 c = texture(world, crop.xy + uv * crop.zw, -0.6);
  float shine = clamp(1.0 + 1.6 * (slope.x * 0.5 - slope.y), 0.45, 1.9);
  colour = vec4(min(c.rgb * shine, vec3(1.0)), c.a);
}`;

  const picture = (still) => {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, powerPreference: "low-power" });
    const at = gl && program(gl, PICTURE);
    if (!at) return;
    const level = texture(gl);
    gl.uniform1i(at("level"), 1);
    const names = Object.fromEntries(["map", "box", "crop", "high", "bend"].map((n) => [n, at(n)]));
    const sheet = gl.createTexture();
    const cover = getComputedStyle(still).objectFit === "cover";
    let source = "", shown = false;
    const load = () => {
      source = still.currentSrc;
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, still);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    };
    const layer = {
      resize() { if (shown) layer.draw(); },
      draw() {
        const frame = (shown ? canvas : still).getBoundingClientRect();
        if (frame.bottom < -60 || frame.top > height + 60 || !frame.width || !still.complete || !still.naturalWidth) return;
        if (source !== still.currentSrc) load();
        const ratio = still.naturalWidth / still.naturalHeight;
        // Openings show the whole picture, set in the lower right; drawings fill their frame.
        const wide = cover ? frame.width : Math.min(frame.width, frame.height * ratio);
        const tall = cover ? frame.height : wide / ratio;
        const w = Math.round(wide * Math.min(devicePixelRatio || 1, 2)), h = Math.round(w * tall / wide);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
        const x = Math.min(1, frame.width / frame.height / ratio), y = Math.min(1, ratio * frame.height / frame.width);
        gl.uniform4f(names.crop, ...(cover ? [(1 - x) / 2, (1 - y) / 2, x, y] : [0, 0, 1, 1]));
        gl.uniform4fv(names.map, level());
        gl.uniform4f(names.box, frame.right - wide, frame.bottom - tall, wide, w);
        gl.uniform1f(names.high, h);
        gl.uniform1f(names.bend, width > 620 ? 105 : 76);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!shown) { shown = true; (still.closest("picture") ?? still).after(canvas); still.classList.add("is-drawn"); }
      },
    };
    canvas.addEventListener("webglcontextlost", () => { layers.splice(layers.indexOf(layer), 1); canvas.remove(); still.classList.remove("is-drawn"); });
    layers.push(layer);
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
      if (off || reduced.matches) return;
      wake(); drop(finger[0], finger[1], 40, 0.9);
    }, { passive: true });
    addEventListener("touchmove", (event) => { const touch = event.touches[0]; finger = [touch.clientX, touch.clientY]; }, { passive: true });
    addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || off || reduced.matches) return;
      const next = [event.clientX, event.clientY];
      if (!finger) { finger = next; return; }
      const far = Math.hypot(next[0] - finger[0], next[1] - finger[1]);
      if (far < 14) return;
      finger = next;
      wake(); drop(next[0], next[1], 34, Math.min(0.42, 0.05 + far / 260));
    }, { passive: true });
    addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || off || reduced.matches) return;
      wake(); drop(event.clientX, event.clientY, 46, 1.5);
    }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden && awake) sleep(); });
    reduced.addEventListener("change", () => { if (awake) sleep(); settle(); });
    // Each new heading lands like a stone.
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting || !awake) return;
      drop(entry.boundingClientRect.left + Math.min(120, entry.boundingClientRect.width / 2), entry.boundingClientRect.top + 20, 54, 1.1);
    }), { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll("main h2, main .plate").forEach((node) => seen.observe(node));
  };

  const control = () => {
    const menu = document.querySelector(".nav-more-menu");
    if (!menu) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    const show = () => {
      button.textContent = off ? "Turn ripples on" : "Turn ripples off";
      document.documentElement.classList.toggle("still-water", off);
    };
    button.addEventListener("click", () => {
      off = !off;
      try { off ? localStorage.setItem("ripples", "off") : localStorage.removeItem("ripples"); } catch { /* this page only */ }
      if (off && awake) sleep();
      show();
      settle();
    });
    menu.append(button);
    show();
  };

  measure();
  if (page()) {
    height = 0; measure();
    listen(); control();
    settle();
    new ResizeObserver(settle).observe(document.body);
    document.fonts?.ready.then(settle);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", settle);
    new MutationObserver(settle).observe(document.documentElement, { attributeFilter: ["data-theme"] });
    document.querySelectorAll(".page-title-visual img, .plate img, .path-card-featured > img").forEach((still) => {
      // Decode ahead of need, but only build the surface once the picture is near.
      const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        still.decode().then(() => picture(still), () => {});
      }, { rootMargin: "60% 0px" });
      near.observe(still);
    });
  }
  return { texture, matter, VEINS, get awake() { return awake; } };
})();
