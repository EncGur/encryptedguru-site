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
  let words = [], glow = 1;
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

  // Where the words are, so that the lines keep clear of them.
  const read = () => {
    words = [...document.querySelectorAll("main :is(h1, h2, h3, h4, p, li, dt, dd, summary, figcaption, small, .map-row, .button), .site-footer :is(p, a)")]
      .map((node) => { const box = node.getBoundingClientRect(); return [box.left - 10, box.top + scrollY - 6, box.right + 10, box.bottom + scrollY + 6]; })
      .filter(([left, top, right, bottom]) => right > left + 20 && bottom > top + 12)
      .sort((a, b) => a[1] - b[1]);
  };
  // Four numbers a cell: height, how stirred it is, and how much text covers it.
  const compose = () => {
    for (let k = 0, m = 0; k < level.length; k++, m += 4) { sheet[m] = level[k]; sheet[m + 1] = stir[k]; sheet[m + 2] = 0; }
    for (const [left, top, right, bottom] of words) {
      const from = (top - scrollY + shift) / cell, to = (bottom - scrollY + shift) / cell;
      if (to < 0) continue;
      if (from > rows) break;
      for (let j = Math.max(0, Math.floor(from)); j < Math.min(rows, Math.ceil(to)); j++) {
        for (let i = Math.max(0, Math.floor(left / cell)); i < Math.min(cols, Math.ceil(right / cell)); i++) sheet[(j * cols + i) * 4 + 2] = 1;
      }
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
    quiet = most < 0.02 && !dy ? quiet + dt : 0;
    if (quiet > 0.25) sleep();
  };
  const sleep = () => {
    cancelAnimationFrame(frame); frame = 0; awake = false; quiet = 0;
    level.fill(0); speed.fill(0); stir.fill(0); compose();
    for (const layer of layers) layer.draw?.(0);
  };
  const wake = () => {
    if (awake || off || reduced.matches || document.hidden) return;
    // On a dark page the ink has to be a little lighter to read as the same ink.
    glow = Number(getComputedStyle(document.body).backgroundColor.match(/\d+/)?.[0] ?? 255) < 90 ? 1.35 : 1;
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

  // ---------- The page: the outer rings of the engraving, seen only as waves pass

  const RINGS = `
uniform vec2 size, centre;
uniform vec4 map;
uniform float dpr, pitch, rest, peak;
uniform vec3 ink;
uniform sampler2D level;
out vec4 colour;
float at(vec2 p) { return texture(level, p * map.xy + map.zw).r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr;
  float h = at(p);
  vec2 slope = vec2(at(p + vec2(6, 0)) - at(p - vec2(6, 0)), at(p + vec2(0, 6)) - at(p - vec2(0, 6)));
  vec2 q = p - centre;
  float r = length(q * vec2(1.0, 0.86)), a = atan(q.y, q.x);
  float phase = r / pitch + 0.9 * sin(a * 3.0 + r / 420.0) + 0.6 * sin(p.x / 170.0 + q.y / 260.0) + h * 2.2;
  vec4 here = texture(level, p * map.xy + map.zw);
  float moved = smoothstep(0.02, 0.42, here.g), clear = 1.0 - smoothstep(0.15, 0.85, here.b);
  float w = 0.09 + moved * clamp(0.26 + 1.1 * (slope.x * 0.5 - slope.y), 0.05, 0.72);
  float d = abs(fract(phase) - 0.5) * 2.0;
  float aa = max(length(vec2(dFdx(phase), dFdy(phase))) * 2.0, 1e-4);
  float line = mix(smoothstep(aa, -aa, d - w), w, smoothstep(0.7, 1.6, aa));
  float alpha = line * mix(rest * 0.5 + 0.09 * moved, rest + peak * moved, clear);
  colour = vec4(ink * alpha, alpha);
}`;

  const pool = document.createElement("canvas");
  const page = () => {
    pool.className = "water";
    pool.setAttribute("aria-hidden", "true");
    const gl = pool.getContext("webgl2", { antialias: false, alpha: true, powerPreference: "low-power" });
    const at = gl && program(gl, RINGS);
    if (!at) return false;
    document.body.prepend(pool);
    const level = texture(gl);
    gl.uniform1i(at("level"), 1);
    const names = Object.fromEntries(["size", "centre", "map", "dpr", "pitch", "rest", "peak", "ink"].map((n) => [n, at(n)]));
    const opening = document.querySelector(".capital-hero, .opener .page-title");
    const home = document.body.classList.contains("home-page");
    const inks = { "monero-page": [0.74, 0.36, 0.12], "aave-page": [0.45, 0.36, 0.78], "plasma-page": [0.36, 0.46, 0.42] };
    const ink = Object.entries(inks).find(([name]) => document.body.classList.contains(name))?.[1] ?? [0.27, 0.46, 0.38];
    let dpr = 1, slow = 0;
    const layer = {
      resize() {
        dpr = Math.min(devicePixelRatio || 1, 1.5) * layer.quality;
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
          if (layer.quality < 0.5) { layers.splice(layers.indexOf(layer), 1); pool.remove(); return; }
          layer.quality *= 0.7; layer.resize(); return;
        }
        const box = opening?.getBoundingClientRect();
        if (box && box.bottom > height + 40) { if (!layer.blank) { gl.clear(gl.COLOR_BUFFER_BIT); layer.blank = true; } return; }
        layer.blank = false;
        const map = level();
        gl.uniform2f(names.size, pool.width, pool.height);
        gl.uniform2f(names.centre, width * (box ? home && width > 620 ? 0.79 : 0.62 : 0.86), box ? box.top + box.height * (width > 620 ? 0.72 : 0.4) : -scrollY - 120);
        gl.uniform4fv(names.map, map);
        gl.uniform1f(names.dpr, dpr);
        gl.uniform1f(names.pitch, width > 620 ? 13 : 10);
        gl.uniform1f(names.rest, 0.07);
        gl.uniform1f(names.peak, 0.72);
        gl.uniform3fv(names.ink, ink.map((part) => Math.min(1, part * glow)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    pool.addEventListener("webglcontextlost", () => { layers.splice(layers.indexOf(layer), 1); pool.remove(); });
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
    addEventListener("scroll", wake, { passive: true });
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
    reduced.addEventListener("change", () => { if (awake) sleep(); document.documentElement.classList.toggle("still-water", off || reduced.matches); });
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
      document.documentElement.classList.toggle("still-water", off || reduced.matches);
    };
    button.addEventListener("click", () => {
      off = !off;
      try { off ? localStorage.setItem("ripples", "off") : localStorage.removeItem("ripples"); } catch { /* this page only */ }
      if (off && awake) sleep();
      show();
    });
    menu.append(button);
    show();
  };

  measure();
  if (page()) {
    height = 0; measure();
    listen(); control();
    addEventListener("load", read);
    document.fonts?.ready.then(read);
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
  return { texture, get awake() { return awake; } };
})();
