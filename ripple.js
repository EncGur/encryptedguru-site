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

  let width = 1, height = 1, cell = 12, cols = 1, rows = 1, level, speed, stir, sheet, shift = 0;
  let awake = false, frame = 0, last = 0, spare = 0, quiet = 0, scrolled = scrollY, travelled = 120, clock = 0;
  let finger = null;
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
    shift = 0;
    read();
    layers.forEach((layer) => layer.resize?.());
  };

  // Words are printed on the material itself. For every point of the page this map
  // holds the distance to the nearest line of text, so the pigment can withdraw
  // from the words and come back between them, with no edge anywhere.
  const words = { cols: 1, rows: 1, data: new Uint8Array(1), page: 1, dirty: true };
  // While the menu is open its words are printed instead, on the same material.
  const read = () => {
    const open = document.documentElement.classList.contains("menu-open");
    const map = chartWords(false), menu = open ? chartWords(true).data : words.menu?.length === map.data.length ? words.menu : map.data;
    Object.assign(words, map, { menu, dirty: true });
  };
  const chartWords = (menu) => {
    const range = document.createRange();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const page = Math.max(1, surface.clientHeight), step = Math.max(8, page / 4000);
    const cols = Math.ceil(width / step), rows = Math.ceil(page / step);
    let far = new Float32Array(cols * rows).fill(255);
    const mark = (box) => {
      if (box.width < 3 || box.height < 6) return;
      const top = box.top + scrollY;
      for (let j = Math.max(0, Math.floor(top / step)); j < Math.min(rows, (top + box.height) / step); j++) {
        far.fill(0, j * cols + Math.max(0, Math.floor(box.left / step)), j * cols + Math.max(0, Math.min(cols, Math.ceil(box.right / step))));
      }
    };
    while (walk.nextNode()) {
      const inside = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || (menu ? !inside.closest(".site-header") : inside.closest(".nav-more-menu, .thesis-toc, .capital-hero, .opener .page-title, .opener .site-header, .home-page .site-header, .visually-hidden, script, style, noscript"))) continue;
      range.selectNodeContents(walk.currentNode);
      for (const box of range.getClientRects()) mark(box);
    }
    document.querySelectorAll(menu ? ".site-header .brand-mark" : "main .button, .recommendation-card, .map-rows, .feature-list, body:not(.opener):not(.home-page) .site-header .brand-mark").forEach((node) => mark(node.getBoundingClientRect()));
    // Distance spreads from cell to cell, once down the page and once back up.
    const near = step, slant = step * 1.414;
    const spread = (far) => {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = j * cols + i; let d = far[k];
        if (i) d = Math.min(d, far[k - 1] + near);
        if (j) { d = Math.min(d, far[k - cols] + near); if (i) d = Math.min(d, far[k - cols - 1] + slant); if (i < cols - 1) d = Math.min(d, far[k - cols + 1] + slant); }
        far[k] = d;
      }
      for (let j = rows - 1; j >= 0; j--) for (let i = cols - 1; i >= 0; i--) {
        const k = j * cols + i; let d = far[k];
        if (i < cols - 1) d = Math.min(d, far[k + 1] + near);
        if (j < rows - 1) { d = Math.min(d, far[k + cols] + near); if (i) d = Math.min(d, far[k + cols - 1] + slant); if (i < cols - 1) d = Math.min(d, far[k + cols + 1] + slant); }
        far[k] = d;
      }
      return far;
    };
    // Columns beside each other are read together, so no stray patch stands between.
    if (width > 620) for (let j = 0; j < rows; j++) for (let i = 0, end = -1; i < cols; i++) {
      if (far[j * cols + i]) continue;
      if (end >= 0 && i - end > 1 && (i - end) * step < 360) far.fill(0, j * cols + end, j * cols + i);
      end = i;
    }
    const join = width > 620 ? 44 : 12;
    spread(far);
    const back = spread(far.map((d) => d < join ? 255 : 0));
    far = spread(back.map((d, k) => d > join || far[k] === 0 ? 0 : 255));
    return { cols, rows, page: rows * step, wide: cols * step, data: Uint8Array.from(far) };
  };
  // Four numbers a cell: height, how stirred it is, and which way it slopes.
  const compose = () => {
    const last = level.length - cols, lean = 6 / cell;
    for (let k = 0, m = 0; k < level.length; k++, m += 4) {
      sheet[m] = level[k]; sheet[m + 1] = stir[k];
      sheet[m + 2] = k % cols && (k + 1) % cols ? (level[k + 1] - level[k - 1]) * lean : 0;
      sheet[m + 3] = k >= cols && k < last ? (level[k + cols] - level[k - cols]) * lean : 0;
    }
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
    quiet = most < 0.035 && !dy ? quiet + dt : 0;
    // The last trace is eased out, so that falling asleep cannot be seen.
    if (quiet) for (const field of [level, speed, stir]) for (let k = 0; k < field.length; k++) field[k] *= 0.93;
    if (quiet > 0.75) sleep();
  };
  const sleep = () => {
    cancelAnimationFrame(frame); frame = 0; awake = false; quiet = 0;
    level.fill(0); speed.fill(0); stir.fill(0); compose();
    for (const layer of layers) layer.draw?.(0);
  };
  const rest = () => {
    if (awake) return;
    scrolled = scrollY;
    compose();
    // With reduced motion only the pattern is drawn, fixed to the page like print.
    for (const layer of reduced.matches ? layers.slice(0, 1) : layers) layer.draw(0);
  };
  // The still picture, drawn again when the words or fonts change.
  const settle = () => {
    read();
    rest();
  };
  const wake = () => {
    if (awake || reduced.matches || document.hidden) return;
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
  const program = (gl, fragment, vertex = "#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }") => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;\n" + fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null;
    gl.useProgram(made);
    return (name) => gl.getUniformLocation(made, name);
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
  // Red, green: which way the surface leans. Blue: depth of the puncture. Alpha: patches.

  const SKIN = `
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
// A puncture is a small bowl with a raised rim, deeper on some than on others.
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
  vec2 x = gl_FragCoord.xy / 1024.0; float e = 0.7 / 1024.0;
  float h = bowl(x);
  vec2 lean = vec2(bowl(x + vec2(e, 0)) - bowl(x - vec2(e, 0)), bowl(x + vec2(0, e)) - bowl(x - vec2(0, e)));
  float patches = 0.58 * soft(x, 4.0) + 0.27 * soft(x + 0.2, 9.0) + 0.15 * soft(x + 0.7, 21.0);
  colour = vec4(0.5 - lean * 1.5, clamp(-h, 0.0, 1.0), patches);
}`;
  const skin = (gl) => {
    const before = gl.getParameter(gl.CURRENT_PROGRAM), tile = gl.createTexture(), side = 1024;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tile);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, side, side);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (program(gl, SKIN)) {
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

  // ---------- Leaf: the veins grown by scripts/build-veins.py, laid into two textures
  // Fine sheet: distance to the edge of the nearest vein, and how thick that vein is.
  // Wide sheet: how far the blade has sunk towards its veins.

  const LEAF = { wide: 1440, tall: 2880 };
  const chart = async () => {
    const raw = new DataView(await (await fetch("/leaf.bin?v=1", { cache: "force-cache" })).arrayBuffer()), out = [];
    for (let k = 0; k < raw.byteLength;) {
      const count = raw.getUint16(k, true), way = [];
      let x = raw.getInt16(k + 2, true) / 4, y = raw.getInt16(k + 4, true) / 4;
      k += 6;
      for (let n = 0; n < count; n++, k += 3) {
        x += raw.getInt8(k) / 4; y += raw.getInt8(k + 1) / 4;
        way.push([x, y, Math.max(0.5, 5.4 * raw.getUint8(k + 2) / 200)]);
      }
      // A curve through the points, cut into short straight pieces.
      let from = way[0];
      for (let n = 1; n < count; n++) {
        const a = way[Math.max(0, n - 2)], b = way[n - 1], c = way[n], d = way[Math.min(count - 1, n + 1)];
        const cuts = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 7));
        for (let m = 1; m <= cuts; m++) {
          const t = m / cuts, u = t * t, v = u * t;
          const to = [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * v));
          to.push(b[2] + (c[2] - b[2]) * t);
          out.push(from[0], from[1], to[0], to[1], from[2], to[2]);
          from = to;
        }
      }
    }
    return new Float32Array(out);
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
    ? vec4(min(1.0, 0.34 + 0.16 * r) * exp(-max(0.0, far - r) / (9.0 + 3.6 * r)))
    : vec4(0.5 + (r - far) / 20.0, far < r + 2.0 ? r / 8.0 : 0.0, 0.0, 1.0);
}`, `#version 300 es
layout(location = 0) in vec4 line; layout(location = 1) in vec2 wide;
uniform float broad, shift;
out vec2 spot; flat out vec4 ends; flat out vec2 thick;
void main() {
  vec2 along = normalize(line.zw - line.xy + 1e-5), across = vec2(-along.y, along.x);
  float reach = max(wide.x, wide.y) + (broad > 0.5 ? 60.0 : 9.0);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  spot = mix(line.xy, line.zw, corner.x * 0.5 + 0.5) + along * corner.x * reach + across * corner.y * reach;
  ends = line; thick = wide;
  gl_Position = vec4((spot + vec2(0.0, shift)) / vec2(${LEAF.wide}.0, ${LEAF.tall}.0) * 2.0 - 1.0, 0.0, 1.0);
}`);
    if (!at) return;
    const buffer = gl.createBuffer(), layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, pieces, gl.STATIC_DRAW);
    for (const [slot, size, from] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 24, from);
      gl.vertexAttribDivisor(slot, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    for (const [unit, side, broad] of [[4, 1536, 0], [5, 360, 1]]) {
      const sheet = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side * 2);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet, 0);
      gl.viewport(0, 0, side, side * 2);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(at("broad"), broad);
      for (const shift of [-LEAF.tall, 0, LEAF.tall]) {
        gl.uniform1f(at("shift"), shift);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pieces.length / 6);
      }
    }
    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.bindVertexArray(null);
    gl.deleteBuffer(buffer);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(before);
  };

  // ---------- The page: ridges on a living blade, printed under the words and whole elsewhere

  const RINGS = `
uniform vec2 size, centre;
uniform vec4 map;
uniform float menu, heave, dpr, pitch, flow, top, over, growth;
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
// Returns how much of the ridge covers this point, and where across it we are.
vec2 weave(float g, float phase, float run, float w) {
  float open_ = clamp(-log2(g * pitch), -3.0, 7.0), step_ = floor(open_), more = smoothstep(0.0, 1.0, open_ - step_);
  float scale = exp2(step_), aa = max(run * scale * 2.0, 1e-4);
  float side = (fract(phase * scale + 0.5) - 0.5) * 2.0, other = (fract(phase * scale) - 0.5) * 2.0;
  float a = w * (1.0 - 0.5 * more), b = w * 0.5 * more;
  float one = smoothstep(aa, -aa, abs(side) - a), two = smoothstep(aa, -aa, abs(other) - b) * smoothstep(0.0, 0.08, b);
  return one > two ? vec2(one, side / max(a, 0.05)) : vec2(two, other / max(b, 0.05));
}
// Pigment comes in line by line: each has its own reach, so the ends lie loose like
// the tips of brush hair and never on one contour.
float pigment(float g, float phase, float run, float d, float loose, float gain) {
  float open_ = clamp(-log2(g * pitch), -3.0, 7.0), step_ = floor(open_), more = smoothstep(0.0, 1.0, open_ - step_);
  float scale = exp2(step_), aa = max(run * scale * 2.0, 1e-4), whole = 0.0;
  for (int k = 0; k < 2; k++) {
    float turn = phase * scale + (k == 0 ? 0.5 : 0.0), side = (fract(turn) - 0.5) * 2.0;
    // This line and the nearer neighbour: a wide one laps over into the next lane.
    for (int m = 0; m < 2; m++) {
      float next = m == 0 ? 0.0 : side < 0.0 ? -1.0 : 1.0, id = (floor(turn) + next + (k == 0 ? 0.0 : 0.5)) / scale;
      float own = fract(sin(mod(id, 512.0) * 91.17) * 437.58) - 0.5, v = smoothstep(fall.x, fall.y, d + own * loose);
      float a = (v * 1.25 + gain * v) * (k == 0 ? 1.0 - 0.5 * more : 0.5 * more);
      whole = max(whole, smoothstep(aa, -aa, abs(side - 2.0 * next) - a) * smoothstep(0.0, 0.12, v) * (k == 0 ? 1.0 : smoothstep(0.0, 0.08, a)));
    }
  }
  return whole;
}
float sunk(vec2 g) { return textureLod(blade, g, 0.0).r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr - vec2(0.0, over);
  vec4 water = pond(p);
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
    d.x /= whorl.z;
    bow += whorl.w * exp(-dot(d, d) / 52000.0);
  }
  float calm = (r * 0.55 + bow) / 24.0, phase = calm + wave.r * heave / 24.0 - flow;
  // Spacing is judged on calm water, so a wave squeezes the lines and never tears them.
  float g = max(length(vec2(dFdx(calm), dFdy(calm))) * dpr, 1e-5);
  vec2 climb = vec2(dFdx(phase), dFdy(phase));
  float run_ = length(climb);

  // The surface belongs to the page and is pushed about by the wave.
  vec2 ground = vec2(p.x, p.y + top) - slope * 26.0;
  // Every pixel works out only what it shows: the material where there is material,
  // the slope of a vein where there is a vein. The result is the same to the eye.
  vec2 gx = dFdx(ground) * 1024.0, gy = dFdy(ground) * 1024.0, thin = vec2(1.0, 0.27);
  float patches = texture(tile, ground / 1300.0).a;
  // Behind a portrait the veins sink away, so none of them crosses the person.
  float below = p.y + top - fall.z, loose = 2.0 * (patches - 0.5);
  float apart = smoothstep(stage.z > 0.5 ? 0.0 : 80.0, stage.z > 0.5 ? 150.0 : 330.0, length(max(abs(p - figure.xy) - figure.zw, 0.0)));
  if (stage.w > 1.5) apart *= smoothstep(-160.0, 260.0, below + 120.0 * loose);
  else if (stage.w > 0.5 && stage.z > 0.5) apart *= smoothstep(-80.0, 120.0, below + 50.0 * loose);
  apart = mix(apart, 1.0, menu);
  float grown = growth;
  vec2 lobe = (ground * leaf.y + vec2(leaf.x, 0.0)) / vec2(${LEAF.wide}.0, ${LEAF.tall}.0);
  vec2 dx = vec2(1.2 / ${LEAF.wide}.0, 0.0) * leaf.y, dy = vec2(0.0, 1.2 / ${LEAF.tall}.0) * leaf.y;
  vec2 rib = textureLod(veins, lobe, 0.0).rg;
  float thick = rib.g * 8.0 / leaf.y, edge = (rib.r - 0.5) * 20.0 / leaf.y;
  vec2 tube = vec2(0.0);
  if (edge > -9.0) tube = vec2(textureLod(veins, lobe + dx, 0.0).r - textureLod(veins, lobe - dx, 0.0).r, textureLod(veins, lobe + dy, 0.0).r - textureLod(veins, lobe - dy, 0.0).r) * 8.0;
  vec2 sink = vec2(sunk(lobe + dx * 4.0) - sunk(lobe - dx * 4.0), sunk(lobe + dy * 4.0) - sunk(lobe - dy * 4.0));

  // Near words the ridges are a blind emboss in the paper. Further out each one takes
  // pigment as a hairline and widens until they touch and the material is whole:
  // tone comes from the width of a line, as in any engraving, and never from a blur.
  vec2 near = texture(words, vec2(p.x, p.y + top) / area).rg * 255.0;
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
  vec2 line = weave(g, phase, run_, w);
  float ink = vivid <= 0.0 ? 0.0 : vivid >= 1.0 ? 1.0 : pigment(g, phase, run_, max(d, mix(fall.x, fall.y * 1.25, under)), (fall.y - fall.x) * 0.55 * smoothstep(8.0, 80.0, bare), 0.25 * moved * clamp(slope.x * 0.5 - slope.y, -1.0, 1.0));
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
  vec2 cord = -normalize(tube + 1e-5) * crown * smoothstep(-1.6, 0.2, edge) * min(1.1, 0.35 + thick * 0.3) * grown * apart;
  vec2 surge = -slope * 2.6;
  float shown = mix(ink, smoothstep(0.03, 0.62, vivid), vein);
  vec3 skin = vec3(0.0);
  if (shown > 0.0) {
  float wide = log2(max(max(length(gx), length(gy)), 1e-6));
  // Preserve 100% micro-relief & specular vibrancy at normal view; only soften extreme sub-pixel flicker.
  float mipFade = 1.0 / (1.0 + 0.14 * max(0.0, wide - 1.3));
  vec4 pits = textureLod(tile, ground / 500.0, wide - log2(500.0));
  float fibre = textureLod(tile, ground * thin / 140.0, log2(max(max(length(gx * thin), length(gy * thin)), 1e-6) / 140.0)).a;
  float low = sunk(lobe);
  vec2 lean = across * round_ * 0.62 * (1.0 - 0.94 * vein);
  lean += (pits.rg - 0.5) * 2.4 * mipFade * grain.y * (1.0 - vein) * (0.45 + 0.55 * line.x);
  vec3 n = normalize(vec3(lean + swell + cord + surge, 1.0));
  // The eye is close, so the angle changes over the screen and as the page moves by.
  vec3 eye = normalize(vec3((vec2(0.5, 0.45) * vec2(size.x / dpr, size.y / dpr - 2.0 * over) - p) / 1500.0, 1.0));
  vec3 half_ = normalize(SUN + eye);
  float day = max(dot(n, SUN), 0.0), gloss = max(dot(n, half_), 0.0);
  float sheen = pow(gloss, 16.0), spark = pow(gloss, 90.0) * mipFade;
  float cover = (0.55 + 0.45 * line.x) * (1.0 - 0.55 * pits.b * grain.y) * (1.0 - 0.45 * low * (1.0 - vein) * grain.x);
  // Structural colour: the hue follows the angle of the surface and slow patches in it.
  float film = 0.5 + 1.9 * (patches - 0.5) + 0.55 * dot(n.xy, vec2(0.75, -0.65)) + 0.85 * (eye.y - 0.4 * eye.x) + 0.25 * (pits.b - 0.3);
  vec3 hue = mix(cool, body, smoothstep(0.08, 0.42, film));
  hue = mix(hue, glint, smoothstep(0.50, 0.92, film) * grain.z);
  float pool = smoothstep(0.18, 0.78, 0.5 + 1.5 * (textureLod(tile, ground / 2100.0 + 0.3, wide - log2(2100.0)).a - 0.5) + 0.5 * dot(swell, SUN.xy));
  skin = deep * (0.7 + 1.0 * day) + hue * cover * (0.14 + 0.55 * day * day + (0.55 * sheen + 0.34 * spark * (0.3 + line.x)) * (0.35 + 1.3 * pool));
  vec3 cordlight = bone * (0.20 + 0.66 * day + 0.40 * sheen);
  // Under the light side of a cord lies its shadow.
  float shade = smoothstep(-9.0, 0.0, edge) * (1.0 - vein) * clamp(dot(normalize(tube + 1e-5), SUN.xy), 0.0, 1.0) * min(1.0, thick * 0.4) * grown * apart;
  skin *= 1.0 - 0.72 * shade;
  skin = mix(skin, cordlight, vein);
  skin *= mix(0.78 + 0.44 * fibre, 0.90 + 0.20 * fibre, grain.y);

  // Under an opening the dark the words stand on runs out into the leaf seamlessly.
  if (stage.w > 0.5 && below < 480.0) {
    float y = 1.0 + below / stage.y, u = p.x * dpr / size.x, cover_ = 1.0;
    if (stage.w < 1.5) {
      float head = 1.0 - clamp(y / (stage.z > 0.5 ? 0.16 : 0.26), 0.0, 1.0);
      float side = stage.z > 0.5 ? clamp((y - 0.34) / 0.28, 0.0, 1.0) : u < 0.40 ? mix(1.0, 0.78, clamp((u - 0.14) / 0.26, 0.0, 1.0)) : 0.78 * clamp((0.72 - u) / 0.32, 0.0, 1.0);
      cover_ = 1.0 - (1.0 - head) * (1.0 - side);
      float run = smoothstep(stage.z > 0.5 ? 150.0 : 250.0, -30.0, below + 70.0 * loose);
      float cut = max(weave(g, phase, run_, run * 1.3).x * smoothstep(0.0, 0.1, run), smoothstep(0.7, 1.0, run));
      skin = mix(skin, night, (1.0 - menu) * cover_ * mix(cut, run, vein));
    } else {
      float run = smoothstep(stage.z > 0.5 ? 210.0 : 420.0, stage.z > 0.5 ? -80.0 : -260.0, below + (stage.z > 0.5 ? 60.0 : 95.0) * loose);
      float veil = run * run * (3.0 - 2.0 * run);
      float haze = veil * sqrt(max(veil, 0.0));
      float trace = weave(g, phase, run_, run * 1.05).x * smoothstep(0.0, 0.35, run);
      skin = mix(skin, night, (1.0 - menu) * mix(haze, max(haze, trace * 0.5), 0.30 * (1.0 - vein)));
    }
  }
  }

  // Under words the sheet lies almost flat: the ridges and the cords are felt, no more.
  vec2 press = across * round_ * 0.42 + swell * 0.16 + cord * 0.8 + surge * 0.45;
  float relief = dot(normalize(vec3(press, 1.0)), SUN) / SUN.z - 1.0;
  vec3 quiet = mix(paper, body, faint.x + faint.y * line.x * 0.8 + faint.z * blind * min(1.0, 0.3 + thick * 0.3) + 0.10 * faint.y * moved);
  quiet *= 1.0 + 0.085 * clamp(relief, -1.0, 1.0);
  if (stage.w > 1.5 && below < 480.0) {
    float qr = smoothstep(stage.z > 0.5 ? 210.0 : 420.0, stage.z > 0.5 ? -80.0 : -260.0, below + (stage.z > 0.5 ? 60.0 : 95.0) * loose);
    float qv = qr * qr * (3.0 - 2.0 * qr);
    quiet = mix(quiet, night, (1.0 - menu) * qv * sqrt(max(qv, 0.0)));
  }
  colour = vec4(mix(quiet, skin, shown), 1.0);
}`;

  let turn = () => {};
  let revived = 0;
  const page = () => {
    surface.className = "water";
    surface.setAttribute("aria-hidden", "true");
    const gl = pool.getContext("webgl2", { antialias: false, alpha: true, powerPreference: "low-power" });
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
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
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
      gl.activeTexture(gl.TEXTURE3);
      const both = new Uint8Array(words.data.length * 2);
      for (let k = 0; k < words.data.length; k++) { both[2 * k] = words.data[k]; both[2 * k + 1] = words.menu[k]; }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, words.cols, words.rows, 0, gl.RG, gl.UNSIGNED_BYTE, both);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.activeTexture(gl.TEXTURE0);
      tone();
    };
    const names = Object.fromEntries(["size", "centre", "map", "dpr", "pitch", "flow", "top", "over", "growth", "deep", "body", "glint", "cool", "bone", "grain", "paper", "faint", "menu", "heave", "night", "stage", "list", "figure", "fall", "area", "leaf", "whorls", "base"].map((n) => [n, at(n)]));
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
      resize() {
        // One picture for every device, as fine as its screen shows it.
        dpr = Math.min(devicePixelRatio || 1, 2);
        pool.width = Math.round(width * dpr); pool.height = Math.round((height + 2 * OVER) * dpr);
        pool.style.height = `${height + 2 * OVER}px`;
        gl.viewport(0, 0, pool.width, pool.height);
        layer.draw(0);
      },
      // dt is the time since the last frame, or 0 for the picture at rest.
      draw(dt = 0) {
        const box = opening?.getBoundingClientRect();
        if (home && !open && box.bottom > height + 420) { if (!layer.blank) { gl.clearColor(ground[0], ground[1], ground[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); layer.blank = true; } return; }
        if (layer.blank) { gl.clearColor(0, 0, 0, 0); layer.blank = false; }
        const map = level(), top = scrollY;
        if (words.dirty) upload();
        // The surface is set down where the page is now and scrolls with it, so the
        // words never leave their ground, however late the next frame comes.
        pool.style.transform = `translateY(${top - OVER}px)`;
        gl.uniform1f(names.over, OVER);
        gl.uniform1f(names.growth, 1 - (1 - grown) ** 3);
        gl.uniform2f(names.area, words.wide, words.page);
        // The midrib keeps its place on the screen. Wide screens see the leaf larger,
        // small ones see more of it.
        const zoom = Math.min(1, LEAF.wide / width) * (width > 620 ? 1 : 1.5);
        gl.uniform2f(names.leaf, 0.62 * (LEAF.wide - width * zoom), zoom);
        // Where a page opens on ink, the open menu stands on that ink too.
        const ink = opening ? open : 0, light = night ? [0.035, 0.08, 0.09] : [0.02, 0.07, 0.065];
        gl.uniform1f(names.menu, open);
        gl.uniform3fv(names.paper, paper.map((n, k) => n + (ground[k] - n) * ink));
        gl.uniform3fv(names.faint, light.map((n, k) => n + ([0.035, 0.08, 0.09][k] - n) * ink));
        gl.uniform3fv(names.night, ground);
        gl.uniform4f(names.stage, box?.top ?? 0, box?.height ?? 1, width > 620 ? 0 : 1, box ? home ? 2 : 1 : 0);
        // A small screen has short waves; they may not fold the lines over each other.
        gl.uniform1f(names.heave, Math.min(44, cell * 3.4));
        gl.uniform3f(names.fall, width > 620 ? 18 : 10, width > 620 ? 235 : 96, box ? box.bottom + top : -999);
        const rail = list?.getBoundingClientRect();
        if (rail) gl.uniform4f(names.list, rail.left + rail.width / 2, rail.top + rail.height / 2, rail.width / 2, rail.height / 2);
        else gl.uniform4f(names.list, -9999, -9999, 0, 0);
        const sitter = person?.getBoundingClientRect();
        if (sitter) gl.uniform4f(names.figure, sitter.left + sitter.width / 2, sitter.top + sitter.height / 2, sitter.width / 2, sitter.height / 2);
        else gl.uniform4f(names.figure, -9999, -9999, 0, 0);
        gl.uniform2f(names.size, pool.width, pool.height);
        gl.uniform2f(names.centre, width * (box ? home && width > 620 ? 0.79 : 0.62 : 0.86), box ? box.top + box.height * (width > 620 ? 0.72 : 0.4) : -scrollY - 120);
        gl.uniform4fv(names.map, map);
        // Whorls stand along the page, left and right in turn.
        const base = Math.floor((top - OVER) / 620) - 1;
        gl.uniform1f(names.base, base + 1);
        gl.uniform4fv(names.whorls, Array.from({ length: 8 }, (_, n) => {
          const k = base + n, side = (((k % 2) + 2) % 2) * 2 - 1;
          return [width * (0.5 + side * (0.30 + 0.12 * Math.sin(k * 2.7))), (k + 0.5 + 0.25 * Math.sin(k * 4.1)) * 620 - top, 1 + 0.35 * Math.sin(k * 1.9), 170 + 60 * Math.sin(k * 3.3)];
        }).flat());
        gl.uniform1f(names.dpr, dpr);
        gl.uniform1f(names.pitch, width > 620 ? 7.6 : 6.2);
        // Scrolling pumps the rings outward, but never by more than a quarter of a
        // line between two frames: beyond that they would seem to run backwards.
        flow += Math.max(-2.6 * dt, Math.min(2.6 * dt, (top - passed) * 0.004)); passed = top;
        gl.uniform1f(names.top, top);
        gl.uniform1f(names.flow, reduced.matches ? 0 : flow);
        for (const name of ["deep", "body", "glint", "cool", "bone", "grain"]) gl.uniform3fv(names[name], material[name]);
        // Draw behind the full homepage opening so the hero dissolves into the leaf with no scissor seam.
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    // The lines withdraw from the page's words and gather around the menu's.
    turn = (on) => {
      aim = on ? 1 : 0;
      if (on) read();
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
    chart().then((pieces) => {
      lay(gl, pieces);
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

  // ---------- Pictures: every drawn surface bends with the wave that crosses it

  const PICTURE = `
uniform vec4 map, box, crop;
uniform float high, bend;
uniform sampler2D world, level;
out vec4 colour;
${POND}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, high - gl_FragCoord.y) / vec2(box.w, high);
  vec2 p = box.xy + uv * vec2(box.z, box.z * high / box.w);
  vec2 slope = pond(p).ba;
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
    reduced.addEventListener("change", () => { if (awake) sleep(); settle(); });
    // Each new heading lands like a stone.
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting || !awake) return;
      drop(entry.boundingClientRect.left + Math.min(120, entry.boundingClientRect.width / 2), entry.boundingClientRect.top + 20, 54, 1.1);
    }), { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll("main h2").forEach((node) => seen.observe(node));
  };

  measure();
  if (page()) {
    height = 0; measure();
    listen();
    settle();
    new ResizeObserver(settle).observe(document.body);
    document.fonts?.ready.then(settle);
    document.querySelectorAll(".path-card-featured > img").forEach((still) => {
      // Decode ahead of need, but only build the surface once the picture is near.
      const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        still.decode().then(() => picture(still), () => {});
      }, { rootMargin: "60% 0px" });
      near.observe(still);
    });
  }
  return { texture, menu: (on) => turn(on), touch: (x, y) => { wake(); drop(x, y, 60, 1.8); }, get awake() { return awake; } };
})();
