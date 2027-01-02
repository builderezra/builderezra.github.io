(function () {
  'use strict';
  const FM = window.FM = window.FM || {}, T = FM._FX_TABLES;
  if (!T || !FM.EFFECTS || !FM.glFx) return;
  const cl = (v, a, b) => v < a ? a : (v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const rgb = c => FM._hexToRGB(c).map(v => v / 255);
  const h2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483589); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const vn = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), e = h2(xi + 1, yi + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy;
  };
  const vn3 = (x, y, z, s) => { const zi = Math.floor(z); let f = z - zi; f = f * f * (3 - 2 * f); return mix(vn(x, y, s + zi * 101), vn(x, y, s + zi * 101 + 101), f); };
  const fbm = (x, y, s, o) => { let v = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { v += a * vn(x, y, s + i * 17); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 4.7; } return v / n; };
  const NOISE = [
    'float h2(vec2 i, float s){ uint h = (uint(int(i.x)) * 374761393u) ^ (uint(int(i.y)) * 668265263u) ^ (uint(int(s)) * 2147483589u); h = (h ^ (h >> 13u)) * 1274126177u; h = h ^ (h >> 16u); h = h * 2246822519u; return float(h ^ (h >> 13u)) / 4294967296.0; }',
    'float vn(vec2 p, float s){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float a = h2(i, s), b = h2(i + vec2(1.0, 0.0), s), c = h2(i + vec2(0.0, 1.0), s), e = h2(i + vec2(1.0, 1.0), s); return a + (b - a) * f.x + (c - a) * f.y + (a - b - c + e) * f.x * f.y; }',
    'float vn3(vec3 p, float s){ float z = floor(p.z), f = p.z - z; f = f * f * (3.0 - 2.0 * f); return mix(vn(p.xy, s + z * 101.0), vn(p.xy, s + z * 101.0 + 101.0), f); }',
    'float fbm(vec2 p, float s, int o){ float v = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < o; i++) { v += a * vn(p, s + float(i) * 17.0); n += a; a *= 0.5; p = p * 2.03 + vec2(11.3, 4.7); } return v / n; }'
  ].join('\n');
  const SMALL = 90000;
  function halved(fn, keep) {
    return function (d, W, H, p, t, ps, bb, layer, scene, fx, OX, OY) {
      if (W * H <= SMALL) return fn(d, W, H, p, t, ps, bb, layer, scene, fx, OX || 0, OY || 0);
      const w = Math.ceil(W / 2), h = Math.ceil(H / 2), s = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const X = 2 * x + i, Y = 2 * y + j; if (X >= W || Y >= H) continue; const o = (Y * W + X) * 4, e = d[o + 3]; r += d[o] * e; g += d[o + 1] * e; b += d[o + 2] * e; a += e; n++; }
        const o = (y * w + x) * 4; if (a) { s[o] = r / a; s[o + 1] = g / a; s[o + 2] = b / a; s[o + 3] = a / n; }
      }
      fn(s, w, h, p, t, ps / 2, bb, layer, scene, fx, OX || 0, OY || 0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const z = (y * W + x) * 4; if (keep && !d[z + 3]) continue;
        const u = cl(x / 2 - 0.25, 0, w - 1), v = cl(y / 2 - 0.25, 0, h - 1), xi = u | 0, yi = v | 0, fx1 = u - xi, fy1 = v - yi, xj = Math.min(w - 1, xi + 1), yj = Math.min(h - 1, yi + 1); let r = 0, g = 0, b = 0, a = 0;
        for (let c = 0; c < 4; c++) { const o = ((c > 1 ? yj : yi) * w + (c & 1 ? xj : xi)) * 4, k = (c > 1 ? fy1 : 1 - fy1) * (c & 1 ? fx1 : 1 - fx1) * s[o + 3]; r += s[o] * k; g += s[o + 1] * k; b += s[o + 2] * k; a += k; }
        if (a > 0) { d[z] = r / a; d[z + 1] = g / a; d[z + 2] = b / a; if (!keep) d[z + 3] = a; } else if (!keep) d[z + 3] = 0;
      }
    };
  }
  function effect(type, o) {
    const frame = (x, W, H, ps) => { const P = x.scene && x.scene.project; x.PW = P && P.width > 0 ? P.width : W / ps; x.PH = P && P.height > 0 ? P.height : H / ps; return x; };
    FM.glFx.recipes[type] = function (q, W, H, ps, col, frameMin, x) { const s = o.read(q, col, frame(x, W, H, ps)); return s ? o.chip(s, W, H, ps, x.ox || 0, x.oy || 0) : []; };
    const loop = function (d, W, H, p, t, ps, bb, layer, scene, fx, OX, OY) {
      const a = FM.glFx.at(p, t, layer), x = Object.assign({}, a.extra, { scene: scene }), s = o.read((k, z) => { const v = a.get(k); return v == null || !isFinite(+v) ? z : +v; }, (k, z) => { const v = a.get(k); return v == null ? z : v; }, frame(x, W, H, ps));
      if (s) o.loop(d, W, H, s, ps, OX || 0, OY || 0);
    };
    T.PIXEL_FX[type] = o.soft ? loop : halved(loop, o.keep);
  }
  function rows(list) { list.forEach(r => { FM.EFFECTS.push(r); T.POSTFX[r.type] = 1; }); }
  const CELLS = ['vec4 fmPix(vec2 s){',
    '  vec2 at = (floor(s * res) + u_first) * u_cell - u_corner; vec3 c = vec3(0.0); float a = 0.0, m = 0.0;',
    '  for (int j = 0; j < 12; j++) { if (float(j) >= u_n) break;',
    '    for (int i = 0; i < 12; i++) { if (float(i) >= u_n) break;',
    '      vec2 p = (at + (vec2(float(i), float(j)) + 0.5) / u_n * u_cell) / u_plate; if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) continue;',
    '      vec4 e = fmSrc(p); m += 1.0; a += e.a; if (e.a > 0.0) c += u_light > 0.5 ? e.rgb * e.rgb / e.a : e.rgb;',
    '    } }',
    '  if (a <= 0.0) return vec4(0.0);',
    '  c /= a; return vec4(u_light > 0.5 ? sqrt(c) : c, a / m);',
    '}'].join('\n');
  function cells(W, H, ps, ox, oy, w, h, light) {
    const i = Math.floor(ox / w + 1e-6), j = Math.floor(oy / h + 1e-6), nx = Math.max(1, Math.ceil((ox + W / ps) / w - 1e-6) - i), ny = Math.max(1, Math.ceil((oy + H / ps) / h - 1e-6) - j);
    return { i: i, j: j, nx: nx, ny: ny, pass: { body: CELLS, dims: [nx, ny], hdr: 1, as: 'cell', u: { first: [i, j], cell: [w, h], corner: [ox, oy], plate: [W / ps, H / ps], n: cl(Math.ceil(Math.max(w, h) * ps / 2), 2, 12), light: light ? 1 : 0 } } };
  }
  const LAMP = ['vec4 cell(vec2 P){ return READ((floor(P / u_cell + 1e-4) - u_first + 0.5) / u_many); }',
    'vec3 lamp(vec2 P, vec4 c){',
    '  vec2 e = abs(P / u_cell - floor(P / u_cell + 1e-4) - 0.5) * u_cell * u_ps;',
    '  float r = u_cell * u_ps * 0.5 * u_fill * (0.72 + 0.28 * max(c.r, max(c.g, c.b))), q = u_square > 0.5 ? max(e.x, e.y) : length(e), C = u_cell * u_ps, k = smoothstep(2.0, 3.5, C * res.x / full.x);      // k: 0 = finer than this pass can show, so their average',
    '  return min(c.rgb * u_bright * (1.0 + 0.3 * mix(0.3333, clamp(1.0 - q / r, 0.0, 1.0), k)), vec3(1.25)) * mix(min(1.0, (u_square > 0.5 ? 4.0 : 3.1416) * r * r / (C * C)), clamp(r - q + 0.5, 0.0, 1.0), k);',
    '}'].join('\n');
  const LAMPS = LAMP.replace('READ', 'fmPrev') + '\nvec4 fmPix(vec2 s){ vec2 P = s * full / u_ps + u_corner; vec4 c = cell(P); return vec4(lamp(P, c) * c.a, c.a); }';
  const WALL = LAMP.replace('READ', 'fmAux') + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec2 P = s * full / u_ps + u_corner; vec4 c = cell(P); if (c.a < 0.02) return vec4(0.0);',
    '  vec3 v = min(lamp(P, c), vec3(1.0)), l = min(fmPrev(s).rgb * u_glow, vec3(1.0));',
    '  return vec4(min(vec3(u_wall) + v + l - v * l, vec3(1.0)) * c.a, c.a);',
    '}'].join('\n');
  function blur(src, W, H, r) {
    r = Math.max(1, Math.round(r)); const a = Float32Array.from(src), b = new Float32Array(src.length), k = 1 / (2 * r + 1);
    for (let n = 0; n < 3; n++) {
      for (let y = 0; y < H; y++) { const o = y * W; let s = a[o] * r; for (let x = 0; x < r; x++) s += a[o + Math.min(W - 1, x)]; for (let x = 0; x < W; x++) { s += a[o + Math.min(W - 1, x + r)]; b[o + x] = s * k; s -= a[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let s = b[x] * r; for (let y = 0; y < r; y++) s += b[x + Math.min(H - 1, y) * W]; for (let y = 0; y < H; y++) { s += b[x + Math.min(H - 1, y + r) * W]; a[x + y * W] = s * k; s -= b[x + Math.max(0, y - r) * W]; } }
    }
    return a;
  }
  function cellsOf(d, W, H, ps, ox, oy, w, h, light) {
    const c = cells(W, H, ps, ox, oy, w, h, light), C = new Float32Array(c.nx * c.ny * 4), N = new Float32Array(c.nx * c.ny);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = cl(Math.floor(((x + 0.5) / ps + ox) / w) - c.i, 0, c.nx - 1), j = cl(Math.floor(((y + 0.5) / ps + oy) / h) - c.j, 0, c.ny - 1), k = j * c.nx + i, z = (y * W + x) * 4, a = d[z + 3] / 255; N[k]++;
      for (let n = 0; n < 3; n++) { const v = d[z + n] / 255; C[k * 4 + n] += (light ? v * v : v) * a; } C[k * 4 + 3] += a;
    }
    for (let k = 0; k < N.length; k++) { const a = C[k * 4 + 3]; if (!a) continue; for (let n = 0; n < 3; n++) C[k * 4 + n] = light ? Math.sqrt(C[k * 4 + n] / a) : C[k * 4 + n] / a; C[k * 4 + 3] = a / N[k]; }
    c.C = C; return c;
  }
  effect('ledscreen', {
    read: q => ({ c: cl(q('size', 15), 5, 60), fill: cl(q('fill', 74), 30, 100) / 100, glow: cl(q('glow', 55), 0, 100) / 100 * 1.15, bright: cl(q('bright', 135), 50, 200) / 100, wall: cl(q('back', 8), 0, 60) / 1000, square: Math.round(q('shape', 0)) === 1 }),
    chip: function (s, W, H, ps, ox, oy) {
      const c = cells(W, H, ps, ox, oy, s.c, s.c, true), u = { ps: ps, corner: [ox, oy], cell: s.c, first: [c.i, c.j], many: [c.nx, c.ny], fill: s.fill, bright: s.bright, square: s.square ? 1 : 0 };
      const g = FM.glFx.gauss(s.c * ps * 0.75, { size: 0.5, hdr: 1 });
      return [c.pass, { body: LAMPS, u: u, size: 0.5, hdr: 1 }].concat(g.passes, [{ body: WALL, aux: 'cell', u: Object.assign({ glow: s.glow, wall: s.wall }, u) }]);
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const n = W * H, c = cellsOf(d, W, H, ps, ox, oy, s.c, s.c, true), O = [0, 1, 2].map(() => new Float32Array(n)), A = new Float32Array(n), R = s.c * ps * 0.5 * s.fill, show = sm(2, 3.5, s.c * ps), flat = (s.square ? 4 : Math.PI) / (s.c * ps * s.c * ps);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const X = ((x + 0.5) / ps + ox) / s.c, Y = ((y + 0.5) / ps + oy) / s.c, i = Math.floor(X), j = Math.floor(Y), k = (cl(j - c.j, 0, c.ny - 1) * c.nx + cl(i - c.i, 0, c.nx - 1)) * 4, a = c.C[k + 3]; if (!a) continue;
        const dx = Math.abs(X - i - 0.5) * s.c * ps, dy = Math.abs(Y - j - 0.5) * s.c * ps, r = R * (0.72 + 0.28 * Math.max(c.C[k], c.C[k + 1], c.C[k + 2])), q = s.square ? Math.max(dx, dy) : Math.hypot(dx, dy), on = mix(Math.min(1, flat * r * r), cl(r - q + 0.5, 0, 1), show), m = on * s.bright * (1 + 0.3 * mix(0.3333, cl(1 - q / r, 0, 1), show)), z = y * W + x;
        for (let h = 0; h < 3; h++) O[h][z] = Math.min(1.25 * on, c.C[k + h] * m); A[z] = a;
      }
      const G = O.map(p => blur(p.map((v, z) => v * A[z]), W, H, s.c * ps * 0.75));
      for (let z = 0; z < n; z++) { const a = A[z], o = z * 4; if (a < 0.02) { d[o + 3] = 0; continue; } for (let h = 0; h < 3; h++) { const v = Math.min(1, O[h][z]), l = Math.min(1, G[h][z] * s.glow); d[o + h] = (s.wall + v + l - v * l) * 255; } d[o + 3] = a * 255; }
    }
  });
  const BURN = NOISE + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec2 P = s * full / u_ps + u_corner, k = P / u_frame - 0.5; float u = 0.5 + dot(k, u_way);',
    '  float n = fbm(P * u_fine + vec2(u_run * 0.33, -u_run * 0.21), 40.0, 4), m = vn3(vec3(P * u_fine * 0.6 + vec2(3.0, -u_run * 0.4), u_run * 0.7), 77.0);',
    '  float f = (u_from - u * 1.05 + (n - 0.5) * 1.15 + (m - 0.5) * 0.95) * u_fl;',
    '  float halo = exp(min(0.0, f) * 7.0) * 0.55, a = smoothstep(-0.05, 0.5, f), b = smoothstep(0.34, 0.86, f), w = smoothstep(0.78, 1.3, f * u_heat);',
    '  return vec4(min(vec3(1.0), (halo * vec3(0.8, 0.42, 0.3) * u_ink + a * vec3(0.75, 0.95, 0.5) * u_ink + b * vec3(0.5, 0.5, 0.16) + w * vec3(1.0, 1.0, 0.92)) * u_all + u_end), 1.0);',
    '}'].join('\n');
  const LAY = 'vec4 fmPix(vec2 s){ vec4 p = fmSrc(s); vec3 l = fmPrev(s).rgb; return vec4(p.rgb + l * (p.a - p.rgb), p.a); }';
  effect('filmburn', {
    soft: true,
    read: function (q, col, x) {
      const am = cl(q('amount', 55), 0, 100) / 100, an = q('side', 90) * Math.PI / 180; if (!(am > 0)) return null;
      return { frame: [x.PW, x.PH], way: [Math.cos(an), Math.sin(an)], from: am * 1.75 - 0.42 + sm(0.7, 1, am) * 1.3, all: sm(0, 0.1, am), end: sm(0.86, 1, am), run: x.rate('speed', 1, 0, 3), fine: cl(q('detail', 2.1), 0.8, 6) / Math.max(x.PW, x.PH),
        fl: 1 + (h2(Math.floor(x.t * 14), 3, 9) - 0.5) * cl(q('flicker', 35), 0, 100) / 100, heat: 0.72 + (0.5 + cl(q('heat', 60), 0, 100) / 100) * 0.3, ink: rgb(col('color', '#ff5a14')) };
    },
    chip: (s, W, H, ps, ox, oy) => [{ body: BURN, three: 1, hdr: 1, size: cl(200 / Math.min(W, H), 0.25, 1), u: Object.assign({ ps: ps, corner: [ox, oy] }, s) }, { body: LAY }],
    loop: function (d, W, H, s, ps, ox, oy) {
      const k = Math.max(1, Math.round(Math.min(W, H) / 160)), w = Math.ceil(W / k) + 1, h = Math.ceil(H / k) + 1, L = new Float32Array(w * h * 3), [r1, g1, b1] = s.ink;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = x * k / ps + ox, Y = y * k / ps + oy, u = 0.5 + (X / s.frame[0] - 0.5) * s.way[0] + (Y / s.frame[1] - 0.5) * s.way[1], n = fbm(X * s.fine + s.run * 0.33, Y * s.fine - s.run * 0.21, 40, 4), m = vn3(X * s.fine * 0.6 + 3, Y * s.fine * 0.6 - s.run * 0.4, s.run * 0.7, 77);
        const f = (s.from - u * 1.05 + (n - 0.5) * 1.15 + (m - 0.5) * 0.95) * s.fl, halo = Math.exp(Math.min(0, f) * 7) * 0.55, a = sm(-0.05, 0.5, f), b = sm(0.34, 0.86, f), v = sm(0.78, 1.3, f * s.heat), o = (y * w + x) * 3;
        L[o] = Math.min(1, (halo * r1 * 0.8 + a * r1 * 0.75 + b * 0.5 + v) * s.all + s.end); L[o + 1] = Math.min(1, (halo * g1 * 0.42 + a * g1 * 0.95 + b * 0.5 + v) * s.all + s.end); L[o + 2] = Math.min(1, (halo * b1 * 0.3 + a * b1 * 0.5 + b * 0.16 + v * 0.92) * s.all + s.end);
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const z = (y * W + x) * 4; if (!d[z + 3]) continue;
        const u = (x + 0.5) / k, v = (y + 0.5) / k, xi = u | 0, yi = v | 0, fx = u - xi, fy = v - yi, o = (yi * w + xi) * 3, e = o + w * 3;
        for (let c = 0; c < 3; c++) d[z + c] += (255 - d[z + c]) * mix(mix(L[o + c], L[o + 3 + c], fx), mix(L[e + c], L[e + 3 + c], fx), fy);
      }
    }
  });
  T.CANVAS_FX.dustscratch = function (A, B, W, H, bb, p, t, tl, layer, ps, expand, scene) {
    p = p || {}; const S = ps > 0 ? ps : 1, P = scene && scene.project, PW = P && P.width > 0 ? P.width : W / S, PH = P && P.height > 0 ? P.height : H / S, ox = (A && A.__fmOX) || 0, oy = (A && A.__fmOY) || 0;
    const q = (k, d, lo, hi) => { const v = p[k] == null ? d : +FM.evalProp(p[k], t); return v === v ? cl(v, lo, hi) : d; }, X = x => (x - ox) * S, Y = y => (y - oy) * S;
    const f = FM.glFx.at(p, t, layer).extra.count('fps', 14, 4, 30), seed = Math.round(q('seed', 3, 0, 99)), z = q('size', 1, 0.4, 3), R = (i, k) => h2(i, f, k + seed * 31), LIGHT = 'rgb(244,236,228)', DARK = 'rgb(12,12,12)';
    const jump = q('jump', 30, 0, 100) / 100, jy = Math.round(((R(1, 1) - 0.5) * 16 + (R(2, 1) > 0.93 ? 46 : 0)) * jump * S), fl = 1 + (R(9, 4) - 0.55) * q('flicker', 35, 0, 100) / 200;
    B.save(); B.globalAlpha = 1; B.globalCompositeOperation = 'source-over'; B.drawImage(A, 0, jy);
    if (jy > 0) B.drawImage(A, 0, 0, W, 1, 0, 0, W, jy); else if (jy < 0) B.drawImage(A, 0, H - 1, W, 1, 0, H + jy, W, -jy);
    if (fl > 1) { B.globalCompositeOperation = 'lighter'; B.globalAlpha = fl - 1; B.drawImage(A, 0, jy); }
    B.globalCompositeOperation = 'source-atop';
    if (fl < 1) { B.globalAlpha = 1 - fl; B.fillStyle = '#000'; B.fillRect(0, 0, W, H); }
    const ink = v => { B.globalAlpha = Math.abs(v); B.fillStyle = B.strokeStyle = v > 0 ? LIGHT : DARK; };
    for (let i = 0, c = q('dust', 40, 0, 100) * 0.9 * (0.6 + R(7, 2)); i < c; i++) {
      const x = R(i, 10) * PW, y = R(i, 11) * PH, r = (1.1 + Math.pow(R(i, 12), 7) * 9) * z, m = 1 + (R(i, 14) * 3.4 | 0);
      ink(R(i, 13) > 0.3 ? 0.92 : -0.85); B.beginPath();
      for (let j = 0; j < m; j++) { const cx = X(x + (R(i, 20 + j) - 0.5) * r * 2.2), cy = Y(y + (R(i, 30 + j) - 0.5) * r * 2.2), e = Math.max(0.4, r * (0.5 + R(i, 40 + j) * 0.6) * S); B.moveTo(cx + e, cy); B.arc(cx, cy, e, 0, 6.2832); }
      B.fill();
    }
    B.lineCap = B.lineJoin = 'round'; B.lineWidth = Math.max(0.7, (1.6 * z + 0.6) * S);
    for (let i = 0, c = q('hairs', 35, 0, 100) / 100 * 5 * R(3, 3); i < c; i++) {
      let x = R(i, 50) * PW, y = R(i, 51) * PH, a = R(i, 52) * 6.2832; const b = (R(i, 53) - 0.5) * 0.16, l = 50 + R(i, 54) * 190;
      ink(R(i, 55) > 0.35 ? 0.85 : -0.75); B.beginPath(); B.moveTo(X(x), Y(y));
      for (let s = 0; s < l; s += 3) { a += 3 * (b * 0.35 + (vn(s * 0.05, i, 9 + f) - 0.5) * 0.143); x += Math.cos(a) * 3; y += Math.sin(a) * 3; B.lineTo(X(x), Y(y)); }
      B.stroke();
    }
    const many = q('scratches', 40, 0, 100) / 100 * 0.85, step = 12;
    for (let i = 0; i < 4 && many > 0; i++) {
      const g = Math.floor(t * 1.4 + i * 0.37); if (!(h2(g, i, 60 + seed) < many)) continue;
      const x0 = h2(g, i, 61 + seed) * PW, w = ((0.6 + h2(g, i, 62) * 1.1) * z + 0.4) * S, v = h2(g, i, 63) > 0.4 ? 0.7 : -0.6, at = y => X(x0 + (vn(y * 0.006, f * 0.35, 64 + i) - 0.5) * 22);
      for (let k = Math.max(0, Math.floor(oy / step)), n = Math.min(PH, oy + H / S) / step; k < n; k++) {
        const e = sm(0.28, 0.62, vn((k + 0.5) * step * 0.022, f * 0.8, 70 + i)); if (e < 0.02) continue;
        const y0 = Math.round(Y(k * step)), y1 = Math.round(Y((k + 1) * step)), a = at(k * step), b = at((k + 1) * step); if (y1 <= y0) continue;
        ink(v * e); B.beginPath(); B.moveTo(a - w, y0); B.lineTo(a + w, y0); B.lineTo(b + w, y1); B.lineTo(b - w, y1); B.closePath(); B.fill();
      }
    }
    B.restore();
  };
  T.CFX_NO_BBOX.dustscratch = 1;
  const WORDS = 'FREE MOTION ', FACE = 'Courier New, monospace', WIDE = 0.6875, _sheets = new Map();
  function sheet(words, face, h) {
    words = Array.from(String(words == null ? '' : words).replace(/\s/g, ' ')).slice(0, 240); if (!words.some(c => c !== ' ')) words = Array.from(WORDS);
    h = 2 * Math.round(cl(h, 8, 64) / 2); const key = [h, FM.fontGen || 0, face, words.join('')].join('|'); if (_sheets.has(key)) return _sheets.get(key);
    const w = Math.round(h * WIDE), all = Array.from(new Set(words.filter(c => c !== ' '))).slice(0, 48), tw = Math.ceil(w / 4), rows = all.length * h, data = new Float32Array(tw * (rows + Math.ceil(words.length / tw)) * 4);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    let f = face; const set = px => { g.font = 'bold ' + px + 'px ' + f; }; set(100); if (g.font.indexOf('100px') < 0) { f = FACE; set(100); }
      const m = g.measureText('H'), cap = m && m.actualBoundingBoxAscent > 30 ? cl(m.actualBoundingBoxAscent, 40, 110) / 100 : 0.72, px = 0.78 * h / cap;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    all.forEach(function (ch, n) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); set(px); const e = g.measureText(ch).width || 0, k = e > w * 0.98 ? w * 0.98 / e : 1;
      g.translate(w / 2, h * 0.89); g.scale(k, 1); g.fillText(ch, 0, 0);
      let D = null; try { D = g.getImageData(0, 0, w, h).data; } catch (_) { return; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[((n * h + y) * tw + (x >> 2)) * 4 + (x & 3)] = D[(y * w + x) * 4 + 3] / 255;
    });
    words.forEach((ch, i) => { data[(rows * tw + i) * 4] = ch === ' ' ? -1 : all.indexOf(ch); });
    const s = { w: w, h: h, tw: tw, rows: rows, many: words.length, tab: { w: tw, h: data.length / tw / 4, data: data } };
    if (_sheets.size > 11) _sheets.clear(); _sheets.set(key, s); return s;
  }
  const ENDS = ['float under(float v){ float n = 0.0, m = 0.0; for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) { vec4 c = fmPrev((floor((vec2(float(i), float(j)) + 0.5) / 16.0 * u_many) + 0.5) / u_many); if (c.a > 0.02) { m += 1.0; if (dot(c.rgb, vec3(0.3, 0.59, 0.11)) < v) n += 1.0; } } return m > 0.0 ? n / m : 0.0; }',
    'float find(float share){ float a = 0.0, b = 1.0; for (int i = 0; i < 9; i++) { float v = (a + b) * 0.5; if (under(v) > share) b = v; else a = v; } return (a + b) * 0.5; }',
    'vec4 fmPix(vec2 s){ return vec4(find(0.04), find(0.97), 0.0, 1.0); }'].join('\n');
  const LETTERS = ['float ink(vec2 q, float n){ q = clamp(q, vec2(0.0), u_cut - 1.0); vec4 c = fmTab(vec2(floor(q.x / 4.0), n * u_cut.y + q.y)); float k = q.x - 4.0 * floor(q.x / 4.0); return k < 0.5 ? c.x : k < 1.5 ? c.y : k < 2.5 ? c.z : c.w; }',
    'vec4 fmPix(vec2 s){',
    '  float a = fmSrc(s).a; if (a <= 0.0) return vec4(0.0);',
    '  vec2 P = (s * full / u_ps + u_corner) / u_cell, i = floor(P + 1e-4), f = P - i; vec4 c = fmPrev((clamp(i - u_first, vec2(0.0), u_many - 1.0) + 0.5) / u_many); vec2 e = fmAux(vec2(0.5)).rg;',
    '  float q0 = dot(c.rgb, vec3(0.3, 0.59, 0.11)), sp = e.y - e.x, n0 = mix(0.5 + 0.5 * q0, clamp((q0 - e.x) / max(0.08, sp), 0.0, 1.0), smoothstep(0.05, 0.3, sp)), L = 0.07 + 0.93 * clamp((n0 - 0.45) * u_strong + 0.5, 0.0, 1.0);',
    '  vec3 full1 = c.rgb / max(0.02, max(c.r, max(c.g, c.b))), to = mix(u_ink, full1, u_own) * L;',
    '  float at = i.x + i.y * u_line + u_shift, k = at - u_words * floor((at + 0.01) / u_words), n = fmTab(vec2(k - u_wide * floor((k + 0.01) / u_wide), u_rows + floor((k + 0.01) / u_wide))).x, v = 0.0;',
    '  vec2 g = (f - 0.5) / (0.66 + 0.44 * L) + 0.5;',
    '  if (n > -0.5 && g.x > 0.0 && g.y > 0.0 && g.x < 1.0 && g.y < 1.0) { vec2 q = g * u_cut - 0.5, z = floor(q), b = q - z; v = mix(mix(ink(z, n), ink(z + vec2(1.0, 0.0), n), b.x), mix(ink(z + vec2(0.0, 1.0), n), ink(z + 1.0, n), b.x), b.y); }',
    '  return vec4(mix(u_paper, to, v) * a, a);',
    '}'].join('\n');
  effect('letterpicture', {
    keep: true,
    read: (q, col, x) => { const h = cl(q('size', 26), 10, 80); return { words: col('words', WORDS), face: String(col('face', FACE)), w: h * WIDE, h: h, line: Math.ceil(x.PW / (h * WIDE)), strong: (1 + cl(q('contrast', 55), 0, 100) / 100 * 1.6) * 0.75, own: cl(q('colour', 70), 0, 100) / 100, ink: rgb(col('ink', '#ffffff')), paper: rgb(col('back', '#0b0a09')), shift: x.count('roll', 0, -10, 10) }; },
    chip: function (s, W, H, ps, ox, oy) {
      const c = cells(W, H, ps, ox, oy, s.w, s.h, false), g = sheet(s.words, s.face, s.h * ps), many = [c.nx, c.ny];
      return [c.pass, { body: ENDS, dims: [1, 1], hdr: 1, as: 'ends', u: { many: many } }, { body: LETTERS, from: 'cell', aux: 'ends', tab: g.tab, u: { ps: ps, corner: [ox, oy], cell: [s.w, s.h], first: [c.i, c.j], many: many, cut: [g.w, g.h], strong: s.strong, ink: s.ink, paper: s.paper, own: s.own, line: s.line, shift: s.shift % g.many, words: g.many, wide: g.tw, rows: g.rows } }];
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const c = cellsOf(d, W, H, ps, ox, oy, s.w, s.h, false), g = sheet(s.words, s.face, s.h * ps), D = g.tab.data, lum = k => 0.3 * c.C[k] + 0.59 * c.C[k + 1] + 0.11 * c.C[k + 2], all = [];
      for (let k = 0; k < c.C.length; k += 4) if (c.C[k + 3] > 0.02) all.push(lum(k)); if (!all.length) return; all.sort((a, b) => a - b);
      const lo = all[all.length * 0.04 | 0], sp = all[all.length * 0.97 | 0] - lo, hi = lo + Math.max(0.08, sp), pic = sm(0.05, 0.3, sp), ink = (x, y, n) => { x = cl(x, 0, g.w - 1); y = cl(y, 0, g.h - 1); return D[((n * g.h + y) * g.tw + (x >> 2)) * 4 + (x & 3)]; };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4; if (!d[o + 3]) continue;
        const X = ((x + 0.5) / ps + ox) / s.w, Y = ((y + 0.5) / ps + oy) / s.h, i = Math.floor(X), j = Math.floor(Y), k = (cl(j - c.j, 0, c.ny - 1) * c.nx + cl(i - c.i, 0, c.nx - 1)) * 4, L = 0.07 + 0.93 * cl((mix(0.5 + 0.5 * lum(k), cl((lum(k) - lo) / (hi - lo), 0, 1), pic) - 0.45) * s.strong + 0.5, 0, 1), top = Math.max(0.02, c.C[k], c.C[k + 1], c.C[k + 2]);
        const at = i + j * s.line + s.shift, n = D[(g.rows * g.tw + ((at % g.many) + g.many) % g.many) * 4], u = (X - i - 0.5) / (0.66 + 0.44 * L) + 0.5, r = (Y - j - 0.5) / (0.66 + 0.44 * L) + 0.5; let v = 0;
        if (n >= 0 && u > 0 && r > 0 && u < 1 && r < 1) { const gx = u * g.w - 0.5, gy = r * g.h - 0.5, xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi; v = mix(mix(ink(xi, yi, n), ink(xi + 1, yi, n), fx), mix(ink(xi, yi + 1, n), ink(xi + 1, yi + 1, n), fx), fy); }
        for (let e = 0; e < 3; e++) d[o + e] = mix(s.paper[e], mix(s.ink[e], c.C[k + e] / top, s.own) * L, v) * 255;
      }
    }
  });
  const SHINE = 'vec4 shine(vec4 c, vec3 l){ l = min(max(l, vec3(0.0)), vec3(1.0)); float m = max(l.r, max(l.g, l.b)); return vec4(c.rgb + l - c.rgb * l, c.a + (1.0 - c.a) * m); }';
  const shine = (d, i, r, g, b) => { const a = d[i + 3] / 255, m = Math.min(1, Math.max(r, g, b)), oa = a + (1 - a) * m; if (oa <= 0) return; const f = (c, l) => { l = cl(l, 0, 1); const s = c / 255 * a; return (s + l - s * l) / oa * 255; }; d[i] = f(d[i], r); d[i + 1] = f(d[i + 1], g); d[i + 2] = f(d[i + 2], b); d[i + 3] = oa * 255; };
  const planes = (d, n) => { const P = [0, 1, 2, 3].map(() => new Float32Array(n)); for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) P[c][i] = d[i * 4 + c] / 255 * a; P[3][i] = a; } return P; };
  const at = (P, W, H, x, y) => { x = cl(x, 0, W - 1.001); y = cl(y, 0, H - 1.001); const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * W + xi, j = xi < W - 1 ? 1 : 0, k = yi < H - 1 ? W : 0; return (P[i] * (1 - fx) + P[i + j] * fx) * (1 - fy) + (P[i + k] * (1 - fx) + P[i + k + j] * fx) * fy; };
  const atz = (P, W, H, x, y) => x < 0 || y < 0 || x > W - 1 || y > H - 1 ? 0 : at(P, W, H, x, y);
  const put = (d, i, r, g, b, a) => { if (a <= 0) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; return; } d[i] = r / a * 255; d[i + 1] = g / a * 255; d[i + 2] = b / a * 255; d[i + 3] = a * 255; };
  const DOT = 26, GLINT_IN = 'vec4 fmPix(vec2 s){ vec2 d = 0.25 / res; vec3 c = fmSrc(s + d).rgb + fmSrc(s - d).rgb + fmSrc(s + vec2(d.x, -d.y)).rgb + fmSrc(s + vec2(-d.x, d.y)).rgb; return vec4(dot(c, vec3(0.31, 0.39, 0.3)) * 0.25, 0.0, 0.0, 1.0); }';
  const GLINT_PAIR = 'vec4 fmPix(vec2 s){ return vec4(fmAux(s).r, fmPrev(s).r, 0.0, 1.0); }';
  const GLINT_CELL = ['float worth(vec2 P){ vec2 s = (P - u_corner) / u_plate; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return 0.0; vec2 a = fmAux(s).rg; float b = fmPrev(s).g;',
    '  return smoothstep(u_thr - 0.12, u_thr + 0.22, a.x) * (max(1.5 * (a.x - a.y), a.y - b) + 0.35 * smoothstep(0.93, 1.0, a.y) * (1.0 - smoothstep(0.78, 0.92, b))); }',
    'vec4 fmPix(vec2 s){',
    '  vec2 at = (floor(s * res) + u_first) * u_cell, top = at; float v = 0.0;',
    '  for (int j = 0; j < 9; j++) for (int i = 0; i < 9; i++) { vec2 P = at + (vec2(float(i), float(j)) + 0.5) / 9.0 * u_cell; float w = worth(P); if (w > v) { v = w; top = P; } }',
    '  if (v < 0.05) return vec4(0.0, 0.5, 0.5, 1.0);',
    '  vec2 c = vec2(0.0); float n = 0.0; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { vec2 P = top + vec2(float(i), float(j)) / 9.0 * u_cell; float w = max(0.0, worth(P) - 0.7 * v); c += P * w; n += w; }',
    '  return vec4(v, (c / n - at) / u_cell, 1.0);',
    '}'].join('\n');
  const GLINT_TOP = ['vec4 fmPix(vec2 s){',
    '  ivec2 me = ivec2(floor(s * res)), all = ivec2(res); vec4 c = texelFetch(prev, me, 0); float k = c.r < 0.05 ? 0.0 : 1.0;',
    '  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 q = me + ivec2(i, j); if ((i == 0 && j == 0) || q.x < 0 || q.y < 0 || q.x >= all.x || q.y >= all.y || k <= 0.0) continue; vec4 n = texelFetch(prev, q, 0); if (n.r < 0.05) continue;',
    '    if (length(vec2(float(i), float(j)) + n.yz - c.yz) * u_cell < 12.0) { if (n.r > c.r || (n.r == c.r && j * 3 + i < 0)) k = 0.0; } else k *= 1.0 - smoothstep(1.06, 1.5, n.r / c.r); }',
    '  return vec4(c.r * k, c.yz, 1.0);',
    '}'].join('\n');
  const GLINT_RANK = ['float of(int x, int y){ return texelFetch(prev, ivec2(x, y), 0).r + float(y * int(u_many.x) + x) * 2.5e-7; }',
    'vec4 fmPix(vec2 s){',
    '  int me = int(floor(s.x * res.x)), nx = int(u_many.x), ny = int(u_many.y); float a = 0.0, b = 2.6;',
    '  for (int n = 0; n < 22; n++) { float m = (a + b) * 0.5; int c = 0; for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) if (of(x, y) > m) c++; if (c > me) a = m; else b = m; }',
    '  vec3 r = vec3(0.0); for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) { float v = of(x, y); if (v <= b && v > r.x) r = vec3(v, float(x), float(y)); }',
    '  return vec4(r.x < 0.01 ? vec3(0.0) : r, 1.0);',
    '}'].join('\n');
  const GLINT_STAR = NOISE + '\n' + ['vec4 fmPix(vec2 s){',
    '  ivec2 me = ivec2(floor(s * res)); vec4 r = texelFetch(prev, ivec2(me.x, 0), 0); if (r.r < 0.05) return vec4(0.0);',
    '  vec4 c = texelFetch(aux, ivec2(r.yz), 0); if (me.y == 0) return vec4(r.yz, c.yz);',
    '  float m = texelFetch(prev, ivec2(0), 0).r, out1 = texelFetch(prev, ivec2(int(u_n), 0), 0).r, q = sqrt(r.r / m); vec2 P = (u_first + r.yz + c.yz) * u_cell;',
    '  float h = clamp((vn(P / 70.0, 3.0) - 0.5) * 1.6 + 0.5, 0.0, 1.0), k = q * (1.0 - u_tw * smoothstep(0.35, 0.75, vn3(vec3(P / 60.0, u_t * 2.1), 4.0))) * u_amount * (out1 > 0.0 ? smoothstep(1.0, 1.25, r.r / out1) : 1.0);',
    '  if (me.y == 2) return vec4(u_len * (0.35 + 0.65 * q) * (0.55 + 0.6 * h) * (0.5 + 0.5 * k), q, 0.0, 1.0);',
    '  vec3 p = fmPlain(fmSrc((P - u_corner) / u_plate)); return vec4(0.55 + 0.45 * p / max(0.004, max(p.r, max(p.g, p.b))), k);',
    '}'].join('\n');
  const GLINT = SHINE + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec2 P = s * full / u_ps + u_corner; vec3 L = vec3(0.0); float part = 6.2831853 / u_arms;',
    '  for (int n = 0; n < int(u_n); n++) {',
    '    vec4 b = texelFetch(prev, ivec2(n, 2), 0); if (b.x <= 0.0) break; vec4 a = texelFetch(prev, ivec2(n, 0), 0); vec2 d = P - (u_first + a.xy + a.zw) * u_cell; float r = length(d), R = b.x * 1.2 + 30.0; if (r > R) continue;',
    '    vec4 c = texelFetch(prev, ivec2(n, 1), 0); float w = r > 0.0 ? atan(d.y, d.x) - u_turn : 0.0, z = floor(w / part + 0.5), g = w - z * part, u = r * cos(g), v = abs(r * sin(g)), l = b.x * (u_arms > 4.5 && mod(z - u_arms * floor(z / u_arms), 2.0) > 0.5 ? 0.5 : 1.0);',
    '    vec3 f = max(vec3(0.0), 1.0 - u / (l * u_bow)), e = max(vec3(0.55) + 1.7 * f, vec3(0.7 / u_ps));',
    '    L += (exp(-v * v / (e * e)) * f * f * 0.95 + (exp(-r * r / (9.0 * (1.0 + b.y))) * 1.2 + exp(-r / (17.0 * (0.5 + b.y))) * 0.22) * (1.0 - smoothstep(0.6, 1.0, r / R))) * c.a * c.rgb;',
    '  }',
    '  return shine(fmSrc(s), L);',
    '}'].join('\n');
  effect('starglint', {
    read: (q, col, x) => { const k = cl(q('amount', 115), 0, 200) / 100; if (!(k > 0)) return null; const rb = cl(q('rainbow', 45), 0, 100) / 100; return { k: k, n: Math.round(cl(q('stars', 22), 1, 80)), arms: Math.round(cl(q('points', 4), 4, 8)), len: cl(q('length', 150), 20, 500), turn: q('angle', 14) * Math.PI / 180, thr: cl(q('threshold', 62), 0, 98) / 100, tw: cl(q('twinkle', 60), 0, 100) / 100, bow: [1 + 0.18 * rb, 1, 1 - 0.34 * rb], t: x.t }; },
    chip: function (s, W, H, ps, ox, oy) {
      const k = cl(1 / (3 * ps), 0.2, 1), c = cells(W, H, ps, ox, oy, DOT, DOT, false), G = FM.glFx.gauss, first = [c.i, c.j], cell = { cell: DOT, first: first, corner: [ox, oy], plate: [W / ps, H / ps] };
      return [{ body: GLINT_IN, size: k, hdr: 1, as: 'light' }].concat(G(10 * ps, { size: k, hdr: 1 }).passes, [{ body: GLINT_PAIR, size: k, hdr: 1, aux: 'light', as: 'pair' }], G(60 * ps, { size: k, hdr: 1 }).passes,
        [{ body: GLINT_CELL, dims: [c.nx, c.ny], hdr: 2, aux: 'pair', u: Object.assign({ thr: s.thr }, cell) }, { body: GLINT_TOP, three: 1, dims: [c.nx, c.ny], hdr: 2, as: 'tops', u: { cell: DOT } }, { body: GLINT_RANK, three: 1, dims: [s.n + 1, 1], hdr: 2, u: { many: [c.nx, c.ny] } },
          { body: GLINT_STAR, three: 1, dims: [s.n, 3], hdr: 2, aux: 'tops', u: Object.assign({ n: s.n, tw: s.tw, t: s.t, amount: s.k, len: s.len }, cell) }, { body: GLINT, three: 1, u: { ps: ps, corner: [ox, oy], cell: DOT, first: first, n: s.n, arms: s.arms, turn: s.turn, bow: s.bow } }]);
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const n = W * H, z = cl(1 / (3 * ps), 0.2, 1), lw = Math.max(1, Math.round(W * z)), lh = Math.max(1, Math.round(H * z)), ax = W / lw, ay = H / lh, L = new Float32Array(lw * lh), many = new Uint16Array(lw * lh);
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const k = Math.floor(y / ay) * lw + Math.floor(x / ax); L[k] += (0.31 * d[i] + 0.39 * d[i + 1] + 0.3 * d[i + 2]) / 255 * d[i + 3] / 255; many[k]++; }
      for (let k = 0; k < L.length; k++) if (many[k] > 1) L[k] /= many[k];
      const S = L, N = blur(L, lw, lh, 10 * ps / ax), F = blur(N, lw, lh, 60 * ps / ax), c = cells(W, H, ps, ox, oy, DOT, DOT, false), best = [], O = new Float32Array(n * 3), Q = [];
      const worth = i => sm(s.thr - 0.12, s.thr + 0.22, S[i]) * (Math.max(1.5 * (S[i] - N[i]), N[i] - F[i]) + 0.35 * sm(0.93, 1, N[i]) * (1 - sm(0.78, 0.92, F[i])));
      for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { const k = (Math.floor(((y + 0.5) * ay / ps + oy) / DOT) - c.j) * c.nx + Math.floor(((x + 0.5) * ax / ps + ox) / DOT) - c.i, v = worth(y * lw + x); if (v >= 0.05 && !(best[k] && best[k].v >= v)) best[k] = { v: v, x: x, y: y }; }
      best.forEach(function (b) {
        const r = Math.max(1, Math.round(8.7 * ps / ax)); let X = 0, Y = 0, m = 0;
        for (let y = Math.max(0, b.y - r); y <= Math.min(lh - 1, b.y + r); y++) for (let x = Math.max(0, b.x - r); x <= Math.min(lw - 1, b.x + r); x++) { const w = Math.max(0, worth(y * lw + x) - 0.7 * b.v); X += (x + 0.5) * ax * w; Y += (y + 0.5) * ay * w; m += w; }
        b.X = X / m / ps + ox; b.Y = Y / m / ps + oy; b.i = cl((X / m) | 0, 0, W - 1) + cl((Y / m) | 0, 0, H - 1) * W;
      });
      best.forEach(function (b, k) {
        let w = 1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = k % c.nx + i, v = (k / c.nx | 0) + j, o = (i || j) && u >= 0 && v >= 0 && u < c.nx && v < c.ny ? best[v * c.nx + u] : null; if (!o) continue; if (Math.hypot(o.X - b.X, o.Y - b.Y) < 12) { if (o.v > b.v || (o.v === b.v && j * 3 + i < 0)) w = 0; } else w *= 1 - sm(1.06, 1.5, o.v / b.v); }
        if (b.v * w >= 0.05) Q.push({ v: b.v * w, X: b.X, Y: b.Y, i: b.i });
      });
      Q.sort((a, b) => b.v - a.v); const last = Q[s.n] ? Q[s.n].v : 0, part = 2 * Math.PI / s.arms;
      Q.slice(0, s.n).forEach(function (o) {
        const q = Math.sqrt(o.v / Q[0].v), h = cl((vn(o.X / 70, o.Y / 70, 3) - 0.5) * 1.6 + 0.5, 0, 1), k = q * (1 - s.tw * sm(0.35, 0.75, vn3(o.X / 60, o.Y / 60, s.t * 2.1, 4))) * s.k * (last ? sm(1, 1.25, o.v / last) : 1), l = s.len * (0.35 + 0.65 * q) * (0.55 + 0.6 * h) * (0.5 + 0.5 * k), R = l * 1.2 + 30, e = o.i * 4, top = Math.max(1, d[e], d[e + 1], d[e + 2]), C = [0, 1, 2].map(z => (0.55 + 0.45 * d[e + z] / top) * k), cx = (o.X - ox) * ps, cy = (o.Y - oy) * ps;
        for (let y = Math.max(0, Math.floor(cy - R * ps)); y <= Math.min(H - 1, cy + R * ps); y++) for (let x = Math.max(0, Math.floor(cx - R * ps)); x <= Math.min(W - 1, cx + R * ps); x++) {
          const dx = (x + 0.5 - cx) / ps, dy = (y + 0.5 - cy) / ps, r = Math.hypot(dx, dy); if (r > R) continue;
          const w = Math.atan2(dy, dx) - s.turn, z = Math.floor(w / part + 0.5), g = w - z * part, u = r * Math.cos(g), v = Math.abs(r * Math.sin(g)), a = l * (s.arms > 4 && (((z % s.arms) + s.arms) % s.arms) % 2 ? 0.5 : 1), core = (Math.exp(-r * r / (9 * (1 + q))) * 1.2 + Math.exp(-r / (17 * (0.5 + q))) * 0.22) * (1 - sm(0.6, 1, r / R));
          for (let j = 0; j < 3; j++) { const f = Math.max(0, 1 - u / (a * s.bow[j])), t = Math.max(0.55 + 1.7 * f, 0.7 / ps); O[(y * W + x) * 3 + j] += (Math.exp(-v * v / (t * t)) * f * f * 0.95 + core) * C[j]; }
        }
      });
      for (let i = 0; i < n; i++) if (O[i * 3] + O[i * 3 + 1] + O[i * 3 + 2] > 0.006) shine(d, i * 4, O[i * 3], O[i * 3 + 1], O[i * 3 + 2]);
    }
  });
  const FLOOR_ROWS = 'vec4 fmPix(vec2 s){ ivec2 q = ivec2(floor(s * res)); float a = 0.0; int n = int(u_n), w = int(u_w); for (int i = 0; i < n; i++) { int x = q.x * n + i; if (x >= w) break; a = max(a, u_raw > 0.5 ? texelFetch(src, ivec2(x, q.y), 0).a : texelFetch(prev, ivec2(x, q.y), 0).r); } return vec4(a, 0.0, 0.0, 1.0); }';
  const FLOOR_ENDS = ['vec4 fmPix(vec2 s){ int h = int(u_h), a = 0, b = 0; for (int y = h - 1; y >= 0; y--) if (texelFetch(prev, ivec2(0, y), 0).r > 0.5) { b = y + 1; break; }',
    '  for (int y = 0; y < h; y++) if (texelFetch(prev, ivec2(0, y), 0).r > 0.5) { a = y; break; } return vec4(float(b / 32), float(b % 32), float(a / 32), float(a % 32)); }'].join('\n');
  const FLOOR = ['vec4 flip(vec2 s, float part, vec4 e){',
    '  float low = e.x * 32.0 + e.y, high = e.z * 32.0 + e.w; if (low <= 0.0) return vec4(0.0); vec2 p = s * full, P = p / u_ps + u_corner; float q = p.y - low - u_gap * u_ps; if (q < 0.0) return vec4(0.0);',
    '  float k = q / (max(8.0 * u_ps, low - high) * u_fade), a = u_strong * pow(max(0.0, 1.0 - k / 1.35), 1.7), l = clamp(k * 2.4 * u_soft, 0.0, 2.0), w = part < 0.5 ? max(0.0, 1.0 - l) : part < 1.5 ? 1.0 - abs(l - 1.0) : max(0.0, l - 1.0); if (a * w <= 0.0) return vec4(0.0);',
    '  float x = u_wave * (sin(P.y * 0.16 + u_t * 3.1) * 5.0 + sin(P.y * 0.37 - u_t * 4.3 + P.x * 0.01) * 2.5) * min(1.0, k * 3.0 + 0.15), y = u_wave * sin(P.x * 0.02 + P.y * 0.22 + u_t * 2.2) * 4.0 * min(1.0, k * 3.0);',
    '  vec2 z = vec2(p.x + x * u_ps, low - (q + y * u_ps) / u_tall) / full; if (z.x < 0.0 || z.y < 0.0 || z.x > 1.0 || z.y > 1.0) return vec4(0.0); return fmSrc(z) * a * w;',
    '}'].join('\n');
  const FLOOR_PART = FLOOR + '\nvec4 fmPix(vec2 s){ return flip(s, u_part, fmPrev(vec2(0.5))); }', FLOOR_ADD = 'vec4 fmPix(vec2 s){ return fmPrev(s) + fmAux(s); }';
  const FLOOR_LAY = FLOOR + '\nvec4 fmPix(vec2 s){ vec4 c = fmSrc(s), m = flip(s, 0.0, fmPrev(vec2(0.5))); if (u_soft > 0.0) m += fmAux(s); return c + min(m, vec4(1.0)) * (1.0 - c.a); }';
  effect('floormirror', {
    read: (q, col, x) => { const k = cl(q('strength', 72), 0, 100) / 100; return k > 0 ? { strong: k, fade: cl(q('fade', 70), 5, 100) / 100, gap: q('gap', 6), soft: cl(q('soften', 45), 0, 100) / 100, wave: cl(q('ripple', 25), 0, 100) / 100, tall: cl(q('squash', 90), 30, 150) / 100, t: x.t } : null; },
    chip: function (s, W, H, ps, ox, oy) {
      const a = Math.ceil(W / 8), b = Math.ceil(a / 8), row = (n, w, raw, out) => ({ body: FLOOR_ROWS, three: 1, dims: [out, H], u: { n: n, w: w, raw: raw } }), u = Object.assign({ ps: ps, corner: [ox, oy] }, s), part = n => ({ body: FLOOR_PART, size: 0.5, hdr: 1, from: 'ends', u: Object.assign({ part: n }, u) }), G = FM.glFx.gauss;
      const L = [row(8, W, 1, a), row(8, a, 0, b), row(b, b, 0, 1), { body: FLOOR_ENDS, three: 1, dims: [1, 1], hdr: 2, as: 'ends', u: { h: H } }];
      if (s.soft > 0) L.push.apply(L, [part(2)].concat(G(15 * ps, { size: 0.5, hdr: 1, as: 'far' }).passes, [part(1)], G(5 * ps, { size: 0.5, hdr: 1 }).passes, [{ body: FLOOR_ADD, size: 0.5, hdr: 1, aux: 'far', as: 'soft' }]));
      L.push({ body: FLOOR_LAY, from: 'ends', aux: s.soft > 0 ? 'soft' : 'src', u: u }); return L;
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const n = W * H, P = planes(d, n); let low = 0, high = 0; for (let i = n - 1; i >= 0; i--) if (P[3][i] > 0.5) { low = (i / W | 0) + 1; break; } if (!low) return; for (let i = 0; i < n; i++) if (P[3][i] > 0.5) { high = i / W | 0; break; }
      const near = P.map(q => blur(q, W, H, 5 * ps)), far = P.map(q => blur(q, W, H, 15 * ps)), len = Math.max(8 * ps, low - high) * s.fade;
      for (let y = Math.max(0, Math.ceil(low + s.gap * ps - 0.5)); y < H; y++) {
        const q = y + 0.5 - low - s.gap * ps, k = q / len; if (k >= 1.35) break; if (q < 0) continue; const a = s.strong * Math.pow(1 - k / 1.35, 1.7), l = cl(k * 2.4 * s.soft, 0, 2), Y = (y + 0.5) / ps + oy;
        for (let x = 0; x < W; x++) {
          const i = y * W + x; if (P[3][i] > 0.996) continue; const X = (x + 0.5) / ps + ox, wx = s.wave * (Math.sin(Y * 0.16 + s.t * 3.1) * 5 + Math.sin(Y * 0.37 - s.t * 4.3 + X * 0.01) * 2.5) * Math.min(1, k * 3 + 0.15) * ps, wy = s.wave * Math.sin(X * 0.02 + Y * 0.22 + s.t * 2.2) * 4 * Math.min(1, k * 3) * ps, sx = x + wx, sy = low - (q + wy) / s.tall - 0.5;
          const v = c => l < 1 ? mix(atz(P[c], W, H, sx, sy), atz(near[c], W, H, sx, sy), l) : mix(atz(near[c], W, H, sx, sy), atz(far[c], W, H, sx, sy), l - 1), f = (1 - P[3][i]) * a; put(d, i * 4, P[0][i] + v(0) * f, P[1][i] + v(1) * f, P[2][i] + v(2) * f, P[3][i] + v(3) * f);
        }
      }
    }
  });
  const _glass = new Map();
  function glass(n, X, Y, seed, W, H) {
    const key = [n, X, Y, seed, W, H].join('|'); if (_glass.has(key)) return _glass.get(key);
    const S = [[X + Math.min(W, H) / 270, Y]], R = Math.hypot(W, H) * 0.62, far = Math.max(Math.hypot(X, Y), Math.hypot(W - X, Y), Math.hypot(X, H - Y), Math.hypot(W - X, H - Y)), sd = seed * 7;
    for (let k = 1; S.length < n; k++) { const m = 5 + Math.round(k * 2.6), r = R * Math.pow(k / Math.max(3, Math.sqrt(n / 1.5)), 1.5); for (let j = 0; j < m && S.length < n; j++) { const a = (j + h2(k, j, sd) * 0.75 + (k & 1) * 0.5) / m * 6.283, q = r * (0.78 + 0.5 * h2(j, k, sd + 1)); S.push([X + Math.cos(a) * q, Y + Math.sin(a) * q]); } }
    const L = [];
    S.forEach(function (s, k) {
      let P = [[0, 0], [W, 0], [W, H], [0, H]];
      for (let o = 0; o < n && P.length; o++) {
        if (o === k) continue; const ex = S[o][0] - s[0], ey = S[o][1] - s[1], c = (S[o][0] * S[o][0] + S[o][1] * S[o][1] - s[0] * s[0] - s[1] * s[1]) / 2, f = p => p[0] * ex + p[1] * ey - c, Q = [];
        for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = f(a), v = f(b); if (u <= 0) Q.push(a); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const m = u / (u - v); Q.push([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]); } }
        P = Q;
      }
      if (P.length < 3) return; let A = 0, x = 0, y = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], w = a[0] * b[1] - b[0] * a[1]; A += w; x += (a[0] + b[0]) * w; y += (a[1] + b[1]) * w; }); if (Math.abs(A) < 1) return; x /= 3 * A; y /= 3 * A;
      const dx = x - X, dy = y - Y, l = Math.hypot(dx, dy) || 1, big = Math.sqrt(Math.abs(A) / 2); L.push({ P: P, x: x, y: y, ux: dx / l, uy: dy / l, late: l / far * 0.32, z: h2(k, 1, sd + 9), an: h2(k, 2, sd) - 0.5, ti: h2(k, 3, sd) - 0.3, ax: h2(k, 4, sd) * 3.14, big: big });
    });
    L.sort((a, b) => a.z - b.z); if (_glass.size > 15) _glass.clear(); _glass.set(key, L); return L;
  }
  T.CANVAS_FX.shatter = function (A, B, W, H, bb, p, t, tl, layer, ps, expand, scene) {
    p = p || {}; const S = ps > 0 ? ps : 1, pr = scene && scene.project, PW = pr && pr.width > 0 ? pr.width : W / S, PH = pr && pr.height > 0 ? pr.height : H / S, ox = (A && A.__fmOX) || 0, oy = (A && A.__fmOY) || 0, U = Math.min(PW, PH) / 1080;
    const q = (k, d, lo, hi) => { const v = p[k] == null ? d : +FM.evalProp(p[k], t); return v === v ? cl(v, lo, hi) : d; }, b0 = q('break', 45, 0, 100) / 100; if (!(b0 > 0)) { B.drawImage(A, 0, 0); return; }
    const L = glass(Math.round(q('pieces', 70, 12, 160)), Math.round(q('cx', 50, 0, 100) / 100 * PW), Math.round(q('cy', 45, 0, 100) / 100 * PH), Math.round(q('seed', 2, 0, 99)), PW, PH), F = q('force', 60, 0, 100) / 100, G = q('gravity', 55, 0, 100) / 100, TU = q('turn', 60, 0, 100) / 100, lit = q('edge', 55, 0, 100) / 100 * sm(0, 0.04, b0), X = x => (x - ox) * S, Y = y => (y - oy) * S;
    const path = (g, P, grow, cx, cy) => { g.beginPath(); P.forEach((a, i) => { const x = X(a[0]), y = Y(a[1]), l = grow ? Math.hypot(x - cx, y - cy) || 1 : 1, k = grow ? 1 + grow / l : 1; if (i) g.lineTo(cx + (x - cx) * k, cy + (y - cy) * k); else g.moveTo(cx + (x - cx) * k, cy + (y - cy) * k); }); g.closePath(); };
    const now = L.map(o => { const w = cl((b0 - o.late) / 0.68, 0, 1), e = Math.pow(w, 0.75); return { o: o, w: w, ti: o.ti * 3.4 * TU * w, an: o.an * 5 * TU * w, sc: 1 + (o.z - 0.35) * 0.9 * w * F, x: o.ux * F * (260 + 420 * o.z) * e * U, y: (o.uy * F * (240 + 300 * o.z) * e + G * 1500 * w * w * (0.7 + 0.6 * o.z)) * U + PH * 1.15 * Math.pow(w, 6) }; });
    const a = A.getContext('2d'); a.save(); a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-atop';
    now.forEach(function (n) { const v = 0.35 * Math.sin(n.ti) * sm(0, 0.06, n.w); if (Math.abs(v) < 0.004) return; a.globalAlpha = Math.min(1, Math.abs(v)); a.fillStyle = v > 0 ? '#fff' : '#000'; path(a, n.o.P, 0, 0, 0); a.fill(); });
    if (lit > 0) {
      const step = [[], [], [], [], [], [], []]; L.forEach(o => o.P.forEach(function (u, i) { const v = o.P[(i + 1) % o.P.length], ex = v[1] - u[1], ey = u[0] - v[0], l = Math.hypot(ex, ey); if (l < 0.5 * U) return; const s = ex * (u[0] - o.x) + ey * (u[1] - o.y) < 0 ? -1 : 1, nx = ex / l * s, ny = ey / l * s, k = 0.42 + 0.58 * (-nx * 0.6 - ny * 0.8); if (k > 0.05 && !((u[0] <= 0 && v[0] <= 0) || (u[1] <= 0 && v[1] <= 0) || (u[0] >= PW && v[0] >= PW) || (u[1] >= PH && v[1] >= PH))) step[Math.min(6, k * 7 | 0)].push([u, v, nx, ny]); }));
      a.strokeStyle = '#fff'; a.lineCap = 'butt';
      [[3.2, 0.42], [1.5, 0.5]].forEach(wide => step.forEach(function (E, i) { if (!E.length) return; a.globalAlpha = Math.min(1, lit * 0.9 * wide[1] * (i + 0.5) / 7 * 1.25); a.lineWidth = Math.max(0.6, wide[0] * U * S); a.beginPath(); E.forEach(e => { const h = a.lineWidth / 2, x = -e[2] * h, y = -e[3] * h; a.moveTo(X(e[0][0]) + x, Y(e[0][1]) + y); a.lineTo(X(e[1][0]) + x, Y(e[1][1]) + y); }); a.stroke(); }));
    }
    a.restore();
    B.save(); B.imageSmoothingEnabled = true;
    const rest = now.filter(n => !(n.w > 0)); if (rest.length) { B.save(); B.beginPath(); rest.forEach(n => n.o.P.forEach((u, i) => { if (i) B.lineTo(X(u[0]), Y(u[1])); else B.moveTo(X(u[0]), Y(u[1])); })); B.clip(); B.drawImage(A, 0, 0); B.restore(); }
    now.forEach(function (n) {
      if (!(n.w > 0)) return; const ca = Math.cos(n.an) * n.sc, sa = Math.sin(n.an) * n.sc, cx = Math.cos(n.o.ax), sx = Math.sin(n.o.ax), co = Math.max(0.06, Math.abs(Math.cos(n.ti))), k1 = cx * cx * co + sx * sx, k2 = cx * sx * (co - 1), k3 = sx * sx * co + cx * cx, mx = X(n.o.x), my = Y(n.o.y);
      const M = [ca * k1 - sa * k2, sa * k1 + ca * k2, ca * k2 - sa * k3, sa * k2 + ca * k3], x0 = mx + n.x * S, y0 = my + n.y * S; let l = 1e9, r = -1e9, u = 1e9, d = -1e9, l1 = 1e9, r1 = -1e9, u1 = 1e9, d1 = -1e9;
      n.o.P.forEach(function (e) { const x = X(e[0]) - mx, y = Y(e[1]) - my, xx = x0 + M[0] * x + M[2] * y, yy = y0 + M[1] * x + M[3] * y; l = Math.min(l, xx); r = Math.max(r, xx); u = Math.min(u, yy); d = Math.max(d, yy); l1 = Math.min(l1, x + mx); r1 = Math.max(r1, x + mx); u1 = Math.min(u1, y + my); d1 = Math.max(d1, y + my); });
      if (r < 0 || d < 0 || l > W || u > H) return; l1 = Math.max(0, Math.floor(l1 - 2)); u1 = Math.max(0, Math.floor(u1 - 2)); r1 = Math.min(W, Math.ceil(r1 + 2)); d1 = Math.min(H, Math.ceil(d1 + 2)); if (r1 <= l1 || d1 <= u1) return;
      B.save(); B.globalAlpha = 1 - sm(0.9, 1, n.w); B.setTransform(M[0], M[1], M[2], M[3], x0 - M[0] * mx - M[2] * my, y0 - M[1] * mx - M[3] * my); path(B, n.o.P, n.w < 0.02 ? 0.5 : 0, mx, my); B.clip(); B.drawImage(A, l1, u1, r1 - l1, d1 - u1, l1, u1, r1 - l1, d1 - u1); B.restore();
    });
    B.restore();
  };
  T.CFX_NO_BBOX.shatter = 1;
  const FIRE_ROOM = 'vec4 fmPix(vec2 s){ float n = 0.0; for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) if (fmSrc((vec2(float(i), float(j)) + 0.5) / 16.0).a < 0.5) n += 1.0; return vec4(u_from > 1.5 || (u_from < 0.5 && n < 4.0) ? 1.0 : 0.0, 0.0, 0.0, 1.0); }';
  const FIRE_SOLID = 'vec4 fmPix(vec2 s){ vec2 d = 0.25 / res; float a = (fmSrc(s + d).a + fmSrc(s - d).a + fmSrc(s + vec2(d.x, -d.y)).a + fmSrc(s + vec2(-d.x, d.y)).a) * 0.25; return vec4(a > 0.3 ? 0.0 : 2.5, a, fmPrev(vec2(0.5)).r, 1.0); }';
  const FIRE_STEP = 'vec4 fmPix(vec2 s){ vec4 c = fmPrev(s); vec2 q = s + vec2(0.0, u_rows / res.y); float b = q.y > 1.0 ? 2.5 : fmPrev(q).r + u_far; return vec4(min(c.r, min(b, 2.5)), c.gba); }';
  const FIRE_SIDES = ['vec4 fmPix(vec2 s){ vec4 c = fmPrev(s); float M = 9.0, up = 0.0, a = 0.0, b = 0.0, n = 0.0;',
    '  for (int i = -7; i <= 7; i++) { float x = float(i) * 4.0, d = fmPrev(s + vec2(x * u_ps / full.x, 0.0)).r, e = x / min(20.0, 6.0 + 0.2 * d * u_high), k = exp(-x * x / 288.0), v = d + 0.5 * e * e; if (v < M) { M = v; up = d; } n += k; if (d < 1.9) { a += k; b += k * x; } }',
    '  return vec4(min(2.5, M + (0.35 * (1.0 - a / n) + 0.5 * min(1.0, abs(b) / (10.0 * max(a, 0.001)))) * smoothstep(0.02, 0.35, M)), c.gb, min(up, 1.9));',
    '}'].join('\n');
  const FIRE = far => NOISE + '\n' + SHINE + '\n' + ['vec4 fire(vec2 s, float inn, float edge){',
    '  vec2 P = s * full / u_ps + u_corner; float u = P.y + u_run * 330.0, f1 = 1.0 / 62.0, f2 = 1.0 / 24.0, low = (u_tall - P.y) / u_high, r0 = edge > 0.5 ? low : FAR(s).r; if (r0 > 1.9) return vec4(0.0);',
    '  float wb = (vn(vec2(P.x * f1 * 1.3, u * f1 * 0.8), 3.0 + u_sd) - 0.5) * 74.0 * min(1.0, (edge > 0.5 ? r0 : FAR(s).a) * 1.6), q = edge > 0.5 ? low : max(FAR(s + vec2(wb * u_ps / full.x, 0.0)).r, r0 * 0.75);',
    '  float hx = 0.32 + 0.95 * vn3(vec3(P.x * f1 * 1.5 + wb * f1 * 0.5, u * f1 * 0.16, u_run * 1.5), 9.0 + u_sd), nz = fbm(vec2((P.x + wb * 0.6) * f2, u * f2 * 0.3), 20.0 + u_sd, 3) - 0.5;',
    '  float h = clamp((1.0 - q / hx + nz * (0.35 + u_fine * 1.5) * min(1.0, q * 2.2 + 0.12)) * (1.0 - inn) * (1.05 + u_heat * 0.5), 0.0, 1.25); if (h < 0.02) return vec4(0.0);',
    '  float a = smoothstep(0.0, 0.3, h), b = smoothstep(0.22, 0.66, h), w = smoothstep(0.6, 1.12, h);',
    '  vec4 F = vec4(min(vec3(1.0), vec3(u_ink.r * (0.75 * a + 0.25 * b) + 0.2 * b + w * 0.4, u_ink.g * (0.28 * a + 0.75 * b) + b * 0.32 + w * 0.55, u_ink.b * a * 0.5 + b * 0.05 + w * 0.55)), 1.0) * min(1.0, a * u_amount);',
      '  F.a = min(F.a, max(F.r, max(F.g, F.b)) / (0.75 * max(0.05, max(u_ink.r, max(u_ink.g, u_ink.b))))); return F;',
    '}'].join('\n').split('FAR').join(far);
  const FIRE_LIGHT = FIRE('fmPrev') + '\nvec4 fmPix(vec2 s){ float e = fmPrev(s).b, i = e > 0.5 ? 0.0 : fmSrc(s).a; return vec4(fire(s, i, e).r * (1.0 - i), 0.0, 0.0, 1.0); }';
  const FIRE_LAY = FIRE('fmAux') + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec4 c = fmSrc(s), m = fmAux(s); float e = m.b > 0.5 ? 1.0 : 0.0; vec4 F = fire(s, e > 0.5 ? 0.0 : c.a, e); vec3 g = fmPrev(s).r * 0.5 * u_amount * u_ink * vec3(1.0, 0.8, 0.5);',
    '  if (e > 0.5) return vec4(shine(vec4(c.rgb * (1.0 - F.a) + F.rgb * c.a, c.a), g * c.a).rgb, c.a);',
    '  if (c.a > 0.0 && u_hot > 0.0) { vec2 P = s * full / u_ps + u_corner; float n = 0.55 + 0.45 * vn(vec2(P.x / 24.0, (P.y + u_run * 330.0) / 48.0), 31.0), y = 1.0 - 0.55 * smoothstep(0.0, 1.0, fmAux(s + vec2(0.0, 10.0 * u_ps / full.y)).g); c.rgb = mix(c.rgb / c.a, vec3(1.0, (150.0 + 95.0 * n * y) / 255.0, (40.0 + 110.0 * n * y * y) / 255.0), u_hot * c.a) * c.a; }',
    '  return shine(c + F * (1.0 - c.a), g * (1.0 - c.a));',
    '}'].join('\n');
  const SIDES = Array.from({ length: 15 }, (_, i) => Math.exp(-Math.pow((i - 7) * 4, 2) / 288)), SIDES_SUM = SIDES.reduce((a, v) => a + v, 0);
  function fireSides(D, W, H, ps, high) {
    const O = new Float32Array(D.length), U = new Float32Array(D.length), step = SIDES.map((_, i) => Math.round((i - 7) * 4 * ps)), far = SIDES.map((_, i) => 0.5 * Math.pow((i - 7) * 4, 2));
    for (let y = 0; y < H; y++) for (let x = 0, o = y * W; x < W; x++) { let M = 9, up = 0, a = 0, b = 0; for (let i = 0; i < 15; i++) { const d = D[o + Math.max(0, Math.min(W - 1, x + step[i]))], e = Math.min(20, 6 + 0.2 * d * high), v = d + far[i] / (e * e); if (v < M) { M = v; up = d; } if (d < 1.9) { a += SIDES[i]; b += SIDES[i] * (i - 7) * 4; } } O[o + x] = Math.min(2.5, M + (0.35 * (1 - a / SIDES_SUM) + 0.5 * Math.min(1, Math.abs(b) / (10 * Math.max(a, 0.001)))) * sm(0.02, 0.35, M)); U[o + x] = Math.min(1.9, up); }
    return [O, U];
  }
  effect('flames', {
    read: (q, col, x) => { const k = cl(q('amount', 100), 0, 100) / 100; return k > 0 ? { amount: k, high: cl(q('height', 250), 20, 600), heat: cl(q('heat', 60), 0, 100) / 100, fine: cl(q('detail', 55), 0, 100) / 100, run: x.rate('speed', 1, 0, 3), hot: cl(q('hot', 70), 0, 100) / 100, ink: rgb(col('color', '#ff5a10')), from: Math.round(q('from', 0)), sd: Math.round(cl(q('seed', 1), 0, 99)) * 5, tall: x.PH } : null; },
    chip: function (s, W, H, ps, ox, oy) {
      const k = cl(1 / (4 * ps), 0.125, 1), u = Object.assign({ ps: ps, corner: [ox, oy] }, s), h = Math.max(1, Math.round(H * k)), px = H / ps / h, G = FM.glFx.gauss, L = [{ body: FIRE_ROOM, dims: [1, 1], hdr: 2, u: { from: s.from } }, { body: FIRE_SOLID, size: k, hdr: 2 }];
      for (let n = 1; n * px < 2 * s.high && n < h; n *= 2) L.push({ body: FIRE_STEP, size: k, hdr: 2, u: { rows: n, far: n * px / s.high } });
      L.push({ body: FIRE_SIDES, size: k, hdr: 2, u: { ps: ps, high: s.high } });
        return L.concat(G(4 * ps, { size: k, hdr: 2, as: 'far' }).passes, [{ body: FIRE_LIGHT, three: 1, size: k, hdr: 1, u: u }], G(26 * ps, { size: k, hdr: 1 }).passes, [{ body: FIRE_LAY, three: 1, aux: 'far', u: u }]);
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const n = W * H, P = planes(d, n), D = new Float32Array(n), A = blur(P[3], W, H, 1.5 * ps), f1 = 1 / 62, f2 = 1 / 24, [br, bg, bb] = s.ink, Gl = new Float32Array(n), hi = s.high * ps; let room = 0;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) if (P[3][((j + 0.5) / 16 * H | 0) * W + ((i + 0.5) / 16 * W | 0)] < 0.5) room++; const edge = s.from === 2 || (!s.from && room < 4);
      if (!edge) for (let x = 0; x < W; x++) { let q = 1e6; for (let y = H - 1; y >= 0; y--) { const i = y * W + x; q = A[i] > 0.3 ? 0 : q + 1; D[i] = Math.min(q / hi, 2.5); } } const [S, U] = edge ? [] : fireSides(D, W, H, ps, s.high).map(p => blur(p, W, H, 4 * ps));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = i * 4, X = (x + 0.5) / ps + ox, Y = (y + 0.5) / ps + oy, u = Y + s.run * 330, low = (s.tall - Y) / s.high, inn = edge ? 0 : P[3][i], r0 = edge ? low : S[i], pa = P[3][i];
        if (!edge && pa > 0 && s.hot) { const k = s.hot * pa, g = 0.55 + 0.45 * vn(X * f2, u * f2 * 0.5, 31), e = 1 - 0.55 * sm(0, 1, at(A, W, H, x, y + 10 * ps)); d[o] = mix(d[o], 255, k); d[o + 1] = mix(d[o + 1], 150 + 95 * g * e, k); d[o + 2] = mix(d[o + 2], 40 + 110 * g * e * e, k); }
        if (r0 > 1.9) continue; const wb = (vn(X * f1 * 1.3, u * f1 * 0.8, 3 + s.sd) - 0.5) * 74 * Math.min(1, (edge ? r0 : U[i]) * 1.6), q = edge ? low : Math.max(at(S, W, H, x + wb * ps, y), r0 * 0.75), hx = 0.32 + 0.95 * vn3(X * f1 * 1.5 + wb * f1 * 0.5, u * f1 * 0.16, s.run * 1.5, 9 + s.sd), nz = fbm((X + wb * 0.6) * f2, u * f2 * 0.3, 20 + s.sd, 3) - 0.5;
        const h = cl((1 - q / hx + nz * (0.35 + s.fine * 1.5) * Math.min(1, q * 2.2 + 0.12)) * (1 - inn) * (1.05 + s.heat * 0.5), 0, 1.25); if (h < 0.02) continue;
        const a = sm(0, 0.3, h), b = sm(0.22, 0.66, h), w = sm(0.6, 1.12, h), al = Math.min(1, a * s.amount), r = Math.min(1, br * (0.75 * a + 0.25 * b) + 0.2 * b + w * 0.4) * al, g = Math.min(1, bg * (0.28 * a + 0.75 * b) + b * 0.32 + w * 0.55) * al, c = Math.min(1, bb * a * 0.5 + b * 0.05 + w * 0.55) * al, af = Math.min(al, Math.max(r, g, c) / (0.75 * Math.max(0.05, br, bg, bb))); Gl[i] = r * (1 - inn);
        if (edge) { d[o] = d[o] * (1 - af) + r * 255; d[o + 1] = d[o + 1] * (1 - af) + g * 255; d[o + 2] = d[o + 2] * (1 - af) + c * 255; } else { const f = 1 - pa; put(d, o, d[o] / 255 * pa + r * f, d[o + 1] / 255 * pa + g * f, d[o + 2] / 255 * pa + c * f, pa + f * af); }
      }
      const L = blur(Gl, W, H, 26 * ps); for (let i = 0; i < n; i++) { const g = L[i] * 0.5 * s.amount * (edge ? 1 : 1 - P[3][i]), a = d[i * 4 + 3]; if (g < 0.004 || (edge && !a)) continue; shine(d, i * 4, g * br, g * bg * 0.8, g * bb * 0.5); if (edge) d[i * 4 + 3] = a; }
    }
  });
  const RAIN = NOISE + '\n' + ['vec4 best; float top;',
    'void drop(vec2 p, vec2 at, float rr, float tall, float turn){ vec2 d = p - at; if (abs(d.x) > rr * 1.25 || abs(d.y) > rr * tall * 1.35) return; d = vec2(d.x, d.y / (d.y < 0.0 ? tall : 1.0)) / rr; float a = d.x == 0.0 && d.y == 0.0 ? 0.0 : atan(d.y, d.x);',
    '  float q = length(d) / (1.0 + 0.09 * sin(a * 2.0 + turn) + 0.06 * sin(a * 3.0 + turn * 2.3)); if (q >= 1.0) return; float h = sqrt(1.0 - q * q) * rr; if (h > top) { top = h; float c = clamp((1.0 - q) * rr * u_ps * 0.8, 0.0, 1.0); best = vec4(d * c, rr * c, c); } }',
    'float x0, y0, r, len, g, k;',
    'float way(float y, vec2 c){ return x0 + sin(y * 0.012 / u_z + c.x * 2.0) * 8.0 * u_z + sin(y * 0.031 / u_z + c.y) * 3.0 * u_z; }',
    'bool runs(vec2 c){',
    '  if (h2(c, 20.0 + u_sd) > u_runs * 0.75) return false; float ph = u_run * (0.16 + 0.16 * h2(vec2(c.x, 5.0), 21.0 + u_sd)) + h2(vec2(c.x, 6.0), 22.0 + u_sd); g = floor(ph); float q = ph - g, go = (q + 0.04 * sin(q * 18.849)) * 1.9;',
    '  x0 = (c.x + 0.5) * 74.0 * u_z + (h2(c, 23.0 + u_sd) - 0.5) * 37.0 * u_z; y0 = (c.y + go) * 380.0 * u_z; k = smoothstep(0.0, 0.05, q) * (1.0 - smoothstep(0.88, 1.0, q)); r = u_z * (9.0 + 9.0 * h2(c, 24.0 + u_sd)) * k; len = min(go, 1.1) * 380.0 * u_z; return r > 0.5; }'].join('\n');
  const RAIN_MAP = RAIN + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec2 P = s * full / u_ps + u_corner; best = vec4(0.0); top = 0.0;',
    '  for (int l = 0; l < 2; l++) { float w = (l == 1 ? 58.0 : 27.0) * u_z, L = float(l); vec2 a = floor(P / w - 0.5);',
    '    for (int n = 0; n < 4; n++) { vec2 c = a + vec2(float(n % 2), float(n / 2)); float r0 = h2(c, 1.0 + L * 9.0 + u_sd), life = u_run * (0.1 + 0.12 * h2(c, 7.0 + L + u_sd)) + h2(c, 8.0 + L + u_sd), n1 = floor(life), q = life - n1; if (h2(vec2(c.x * 7.0 + n1, c.y), 2.0 + L * 9.0 + u_sd) > u_drops * (l == 1 ? 0.42 : 0.85)) continue;',
    '      float R = w * (0.13 + 0.27 * r0 * r0) * smoothstep(0.0, 0.12, q) * (1.0 - smoothstep(0.82, 1.0, q)); if (R > 1.0) drop(P, (c + 0.2 + 0.6 * vec2(h2(vec2(c.x + n1, c.y), 3.0 + L + u_sd), h2(vec2(c.x, c.y + n1), 4.0 + L + u_sd))) * w, R, 1.08 + 0.2 * r0, r0 * 20.0); } }',
    '  vec2 a = vec2(floor(P.x / (74.0 * u_z) - 0.5), floor(P.y / (380.0 * u_z)));',
    '  for (int n = 0; n < 8; n++) { vec2 c = a + vec2(float(n % 2), float(n / 2) - 2.0); if (!runs(c) || P.y > y0 + r * 1.4 || P.y < y0 - len - 30.0 * u_z) continue;',
    '    drop(P, vec2(way(y0, c), y0), r, 1.55, c.x); float d = len / 11.0, e = min(1.0, d / (20.0 * u_z)), b0 = floor((y0 - P.y) / max(d, 0.01) + 0.5);',
    '    for (int i = 0; i < 2; i++) { float b = b0 - float(i); if (b < 1.0 || b > 10.0) continue; float y = y0 - b * d - h2(vec2(c.x, b), 25.0 + g) * 10.0 * u_z * e, w = r * e * (0.12 + 0.3 * h2(vec2(c.x + b, c.y), 26.0 + g)) * (1.0 - b / 13.0); if (w > 1.0) drop(P, vec2(way(y, c) + (h2(vec2(b, c.x), 27.0) - 0.5) * r * 0.5, y), w, 1.1, b); } }',
    '  return best;',
    '}'].join('\n');
  const RAIN_WIPE = RAIN + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec2 P = s * full / u_ps + u_corner, a = vec2(floor(P.x / (74.0 * u_z) - 0.5), floor(P.y / (380.0 * u_z))); float v = 0.0, soft = 1.5 / u_ps;',
    '  for (int n = 0; n < 8; n++) { vec2 c = a + vec2(float(n % 2), float(n / 2) - 2.0); if (!runs(c) || P.y > y0 || P.y < y0 - len) continue; float e = (y0 - P.y) / len; v = max(v, clamp(r * (0.72 - 0.34 * e) - abs(P.x - way(P.y, c)), 0.0, soft) / soft * (1.0 - smoothstep(0.55, 1.0, e)) * k); }',
    '  return vec4(v, 0.0, 0.0, 1.0);',
    '}'].join('\n');
  const RAIN_GLASS = 'vec4 fmPix(vec2 s){ vec4 c = fmSrc(s), f = fmPrev(s), v = mix(c, f, min(1.0, u_mist * 1.4)); v.rgb = v.rgb * (1.0 - 0.1 * u_mist) + 0.055 * u_mist * f.a; return mix(v, c, fmAux(s).r * 0.92); }';
  const RAIN_LAY = ['vec4 fmPix(vec2 s){',
    '  vec4 o = fmPrev(s), m = fmAux(s); if (m.a < 0.004) return o; vec2 d = m.xy / m.a; float r = m.z / m.a, e = min(1.0, length(d)), far = r * (1.0 + u_bend) * 1.3; vec2 at = s - (d * far + vec2(0.0, r * 0.4)) * u_ps / full, w = max(0.5, (1.0 + u_bend) * 0.325) / full;',
    '  vec4 v = (fmSrc(at + w) + fmSrc(at - w) + fmSrc(at + vec2(w.x, -w.y)) + fmSrc(at + vec2(-w.x, w.y))) * 0.25; v += o * (1.0 - v.a);',
    '  float dark = 1.0 - 0.5 * pow(e, 5.0) - 0.16 * clamp(-d.y, 0.0, 1.0), light = exp(-dot(d + vec2(0.34, 0.42), d + vec2(0.34, 0.42)) * 26.0) * 0.75 + clamp(d.y, 0.0, 1.0) * e * e * e * 0.2;',
    '  return mix(o, vec4(min(v.rgb * dark + light * v.a, vec3(v.a)), v.a), m.a * smoothstep(0.05, 0.6, o.a));',
    '}'].join('\n');
  effect('rainglass', {
    read: (q, col, x) => ({ drops: cl(q('drops', 55), 0, 100) / 100, runs: cl(q('runs', 55), 0, 100) / 100, z: cl(q('size', 1), 0.4, 3), mist: cl(q('mist', 60), 0, 100) / 100, bend: 0.8 + cl(q('bend', 60), 0, 100) / 100 * 3.4, run: x.rate('speed', 1, 0, 3), sd: Math.round(cl(q('seed', 4), 0, 99)) * 13 }),
    chip: function (s, W, H, ps, ox, oy) {
      const u = { ps: ps, corner: [ox, oy], z: s.z, sd: s.sd, run: s.run, drops: s.drops, runs: s.runs };
      return FM.glFx.gauss(Math.max(0.5, 15 * s.mist * ps), { hdr: 1, as: 'fog' }).passes.concat([{ body: RAIN_MAP, three: 1, size: 0.5, hdr: 1, as: 'map', u: u }, { body: RAIN_WIPE, three: 1, size: 0.5, as: 'wipe', u: u }, { body: RAIN_GLASS, from: 'fog', aux: 'wipe', hdr: 1, u: { mist: s.mist } }, { body: RAIN_LAY, aux: 'map', u: { ps: ps, bend: s.bend } }]);
    },
    loop: function (d, W, H, s, ps, ox, oy) {
      const n = W * H, P = planes(d, n), fog = P.map(q => blur(q, W, H, Math.max(1, 15 * ps * s.mist))), M = new Float32Array(n * 5), clr = new Float32Array(n), T = s.run, z = s.z, sd = s.sd, x1 = ox + W / ps, y1 = oy + H / ps;
      const drop = (X, Y, r, tall, k) => { const x = (X - ox) * ps, y = (Y - oy) * ps, R = r * ps; for (let j = Math.max(0, Math.floor(y - R * tall * 1.3)); j <= Math.min(H - 1, y + R * tall * 1.3); j++) for (let i = Math.max(0, Math.floor(x - R * 1.2)); i <= Math.min(W - 1, x + R * 1.2); i++) { const dx = (i + 0.5 - x) / R, dy = (j + 0.5 - y) / (R * (j + 0.5 < y ? tall : 1)), a = Math.atan2(dy, dx), q = Math.hypot(dx, dy) / (1 + 0.09 * Math.sin(a * 2 + k) + 0.06 * Math.sin(a * 3 + k * 2.3)); if (q >= 1) continue; const o = (j * W + i) * 5, h = Math.sqrt(1 - q * q) * r; if (h > M[o]) { M[o] = h; M[o + 1] = dx; M[o + 2] = dy; M[o + 3] = R; M[o + 4] = cl((1 - q) * R * 0.8, 0, 1); } } };
      for (let l = 0; l < 2; l++) { const w = (l ? 58 : 27) * z; for (let j = Math.floor(oy / w) - 1; j * w < y1 + w; j++) for (let i = Math.floor(ox / w) - 1; i * w < x1 + w; i++) { const r0 = h2(i, j, 1 + l * 9 + sd), life = T * (0.1 + 0.12 * h2(i, j, 7 + l + sd)) + h2(i, j, 8 + l + sd), g = Math.floor(life), q = life - g; if (h2(i * 7 + g, j, 2 + l * 9 + sd) > s.drops * (l ? 0.42 : 0.85)) continue; const r = w * (0.13 + 0.27 * r0 * r0) * sm(0, 0.12, q) * (1 - sm(0.82, 1, q)); if (r > 1) drop((i + 0.2 + 0.6 * h2(i + g, j, 3 + l + sd)) * w, (j + 0.2 + 0.6 * h2(i, j + g, 4 + l + sd)) * w, r, 1.08 + 0.2 * r0, r0 * 20); } }
      const cw = 74 * z, ch = 380 * z;
      for (let i = Math.floor(ox / cw) - 1; i * cw < x1 + cw; i++) for (let j = Math.floor(oy / ch) - 2; j * ch < y1 + ch; j++) {
        if (h2(i, j, 20 + sd) > s.runs * 0.75) continue; const ph = T * (0.16 + 0.16 * h2(i, 5, 21 + sd)) + h2(i, 6, 22 + sd), g = Math.floor(ph), q = ph - g, go = (q + 0.04 * Math.sin(q * 18.849)) * 1.9, x0 = (i + 0.5) * cw + (h2(i, j, 23 + sd) - 0.5) * cw * 0.5, y0 = (j + go) * ch, left = sm(0, 0.05, q) * (1 - sm(0.88, 1, q)), r = z * (9 + 9 * h2(i, j, 24 + sd)) * left, tl = Math.min(go, 1.1) * ch; if (!(r > 0.5)) continue;
        const wx = y => x0 + Math.sin(y * 0.012 / z + i * 2) * 8 * z + Math.sin(y * 0.031 / z + j) * 3 * z;
        for (let y = Math.max(0, Math.floor((y0 - tl - oy) * ps)); y < Math.min(H, (y0 - oy) * ps); y++) { const Y = (y + 0.5) / ps + oy, e = (y0 - Y) / tl; if (e < 0 || e > 1) continue; const x = (wx(Y) - ox) * ps, w = r * (0.72 - 0.34 * e) * ps, k = (1 - sm(0.55, 1, e)) * left; for (let m = Math.max(0, Math.floor(x - w - 2)); m <= Math.min(W - 1, x + w + 2); m++) { const v = cl(w - Math.abs(m + 0.5 - x), 0, 1.5) / 1.5 * k; if (v > clr[y * W + m]) clr[y * W + m] = v; } }
        const dd = tl / 11, e = Math.min(1, dd / (20 * z)); for (let b = 1; b < 11; b++) { const y = y0 - b * dd - h2(i, b, 25 + g) * 10 * z * e, br = r * e * (0.12 + 0.3 * h2(i + b, j, 26 + g)) * (1 - b / 13); if (br > 1) drop(wx(y) + (h2(b, i, 27) - 0.5) * r * 0.5, y, br, 1.1, b); } drop(wx(y0), y0, r, 1.55, i);
      }
      const mk = s.mist, bd = s.bend, o = [0, 0, 0, 0];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, c = clr[i] * 0.92, m = i * 5; for (let q = 0; q < 4; q++) { let v = mix(P[q][i], fog[q][i], Math.min(1, mk * 1.4)); if (q < 3) v = v * (1 - 0.1 * mk) + 0.055 * mk * fog[3][i]; o[q] = mix(v, P[q][i], c); }
        const k = M[m + 4] * sm(0.05, 0.6, o[3]); if (k > 0) { const dx = M[m + 1], dy = M[m + 2], R = M[m + 3], e = Math.min(1, Math.hypot(dx, dy)), sx = x - dx * R * (1 + bd) * 1.3, sy = y - dy * R * (1 + bd) * 1.3 - R * 0.4, dk = 1 - 0.5 * Math.pow(e, 5) - 0.16 * cl(-dy, 0, 1), li = Math.exp(-((dx + 0.34) * (dx + 0.34) + (dy + 0.42) * (dy + 0.42)) * 26) * 0.75 + cl(dy, 0, 1) * e * e * e * 0.2, a0 = at(P[3], W, H, sx, sy), a = a0 + o[3] * (1 - a0); for (let q = 0; q < 3; q++) o[q] = mix(o[q], Math.min(a, (at(P[q], W, H, sx, sy) + o[q] * (1 - a0)) * dk + li * a), k); o[3] = mix(o[3], a, k); }
        put(d, i * 4, o[0], o[1], o[2], o[3]);
      }
    }
  });
  const PRISM_AT = Array.from({ length: 17 }, (_, j) => { const u = j / 16; return [Math.exp(-Math.pow((u - 0.16) / 0.2, 2)) + 0.4 * Math.exp(-Math.pow((u - 1) / 0.12, 2)), Math.exp(-Math.pow((u - 0.48) / 0.2, 2)), Math.exp(-Math.pow((u - 0.8) / 0.19, 2))]; }), PRISM_SUM = [0, 1, 2].map(c => PRISM_AT.reduce((a, v) => a + v[c], 0));
  const PRISM_GHOST = ['vec4 fmPix(vec2 s){',
    '  vec2 U = (s * full / u_ps + u_corner - u_mid) / u_half; vec3 L = vec3(0.0);',
    '  for (int k = 0; k < 6; k++) { if (float(k) >= u_n) break; float K = float(k), a = u_turn + K * 6.2831853 / u_n, o = u_far * (1.0 + 0.16 * sin(K * 2.1)); vec2 v = vec2(cos(a), sin(a)); float m = smoothstep(u_free - 0.25, u_free + 0.4, dot(U, v)); if (m <= 0.004) continue;',
    '    for (int j = 0; j < 17; j++) { float u = float(j) / 16.0; vec3 at = vec3(u) - vec3(0.16, 0.48, 0.8), w = exp(-at * at / vec3(0.04, 0.04, 0.0361)); w.r += 0.4 * exp(-pow((1.0 - u) / 0.12, 2.0)); L += m * w / u_sum * fmSrc(s - v * (o + (float(j) - 8.0) * u_wide / 8.0) * u_ps / full).rgb; } }',
    '  return vec4(L * u_amount, 1.0);',
    '}'].join('\n');
  const PRISM = SHINE + '\nvec4 fmPix(vec2 s){ vec4 c = fmSrc(s); c.rgb *= 1.0 - 0.3 * u_amount * smoothstep(u_free, u_free + 0.7, length((s * full / u_ps + u_corner - u_mid) / u_half)); return shine(c, fmPrev(s).rgb * 0.85); }';
  effect('prism', {
    read: (q, col, x) => { const k = cl(q('amount', 80), 0, 100) / 100, D = cl(q('distance', 210), 0, 500); return k > 0 ? { amount: k, n: Math.round(cl(q('copies', 3), 1, 6)), far: D, wide: D * 0.3 * cl(q('rainbow', 55), 0, 100) / 100, turn: ((q('turn', 20) * Math.PI / 180 + x.rate('spin', 0.12, -1, 1) * 6.283) % 6.2831853), free: cl(q('clear', 38), 0, 100) / 100, mid: [x.PW / 2, x.PH / 2], half: Math.min(x.PW, x.PH) / 2 } : null; },
    chip: (s, W, H, ps, ox, oy) => { const u = Object.assign({ ps: ps, corner: [ox, oy], sum: PRISM_SUM }, s); return [{ body: PRISM_GHOST, size: 0.5, hdr: 1, u: u }, { body: PRISM, u: u }]; },
    loop: function (d, W, H, s, ps, ox, oy) {
      const P = planes(d, W * H), V = []; for (let k = 0; k < s.n; k++) { const a = s.turn + k * 2 * Math.PI / s.n; V.push([Math.cos(a), Math.sin(a), s.far * (1 + 0.16 * Math.sin(k * 2.1)) * ps]); }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const ux = ((x + 0.5) / ps + ox - s.mid[0]) / s.half, uy = ((y + 0.5) / ps + oy - s.mid[1]) / s.half, L = [0, 0, 0], i = (y * W + x) * 4;
        for (const v of V) { const m = sm(s.free - 0.25, s.free + 0.4, ux * v[0] + uy * v[1]) * s.amount; if (m <= 0.004) continue; for (let j = 0; j < 17; j += 2) { const o = v[2] + (j - 8) * s.wide * ps / 8; for (let c = 0; c < 3; c++) L[c] += 2 * m * PRISM_AT[j][c] / PRISM_SUM[c] * at(P[c], W, H, x - v[0] * o, y - v[1] * o); } }
        const e = 1 - 0.3 * s.amount * sm(s.free, s.free + 0.7, Math.hypot(ux, uy)); for (let c = 0; c < 3; c++) d[i + c] *= e; if (L[0] + L[1] + L[2] > 0.003) shine(d, i, L[0] * 0.85, L[1] * 0.85, L[2] * 0.85);
      }
    }
  });
  const PRESS = NOISE + '\n' + ['vec4 fmPix(vec2 s){',
    '  vec4 me = fmSrc(s); if (me.a <= 0.0) return vec4(0.0); vec2 P = s * full / u_ps + u_corner; vec3 o = u_stock; float w = min(0.5, 2.42 / (u_dot * u_ps)), fine = min(1.0, 2.0 * u_ps), show = 0.25 * smoothstep(2.0, 3.5, u_dot * u_ps);',
    '  for (int k = 0; k < 3; k++) { float K = float(k), an = k == 0 ? 0.26 : k == 1 ? 1.31 : 0.0, sd = u_seed + K; vec2 off = (vec2(h2(vec2(K, 1.0), u_seed), h2(vec2(K, 2.0), u_seed)) - 0.5) * 2.0 * u_miss; vec4 e = fmSrc((P - off - u_corner) * u_ps / full); vec3 c = fmPlain(e), ink = k == 0 ? u_a : k == 1 ? u_b : u_c;',
    '    float dark = 1.0 - max(c.r, max(c.g, c.b)), v = 1.0 - (k == 0 ? c.r : k == 1 ? c.g : c.b); v = clamp((v - dark * 0.3) * 1.12, 0.0, 1.0); if (k == 2) v = clamp(v * 1.1 - dark * 0.5, 0.0, 1.0); v *= smoothstep(0.0, 0.6, e.a);',
    '    vec2 r = vec2(P.x * cos(an) + P.y * sin(an), -P.x * sin(an) + P.y * cos(an)) / u_dot; float q = 0.5 + show * (cos(r.x * 6.2831853) + cos(r.y * 6.2831853)), m = max(smoothstep(1.0 - v - w, 1.0 - v + w, q), smoothstep(0.95, 0.98, v)) * smoothstep(0.0, 0.03, v);',
    '    m *= 1.0 - u_grain * 0.5 * mix(0.3, smoothstep(0.45, 0.95, h2(floor(P / 2.0), 90.0 + K + u_now)), fine) - u_grain * 0.32 * smoothstep(0.5, 0.8, vn(P / 26.0, 50.0 + K)); o *= 1.0 - m * (1.0 - ink); }',
    '  return vec4(o, 1.0) * me.a;',
    '}'].join('\n');
  effect('printshop', {
    keep: 1,
    read: (q, col, x) => ({ a: rgb(col('ink1', '#0b57c9')), b: rgb(col('ink2', '#ff4b6e')), c: rgb(col('ink3', '#ffd021')), stock: rgb(col('stock', '#f3efe4')), dot: cl(q('dot', 13), 4, 40), miss: cl(q('misprint', 9), 0, 40), grain: cl(q('grain', 45), 0, 100) / 100, seed: Math.round(cl(q('seed', 5), 0, 99)), now: Math.floor(x.t * 5 + 1e-6) }),
    chip: (s, W, H, ps, ox, oy) => [{ body: PRESS, three: 1, u: Object.assign({ ps: ps, corner: [ox, oy] }, s) }],
    loop: function (d, W, H, s, ps, ox, oy) {
      const P = planes(d, W * H), I = [s.a, s.b, s.c], w = Math.min(0.5, 2.42 / (s.dot * ps)), fine = Math.min(1, 2 * ps), show = 0.25 * sm(2, 3.5, s.dot * ps), O = [0, 1, 2].map(k => [(h2(k, 1, s.seed) - 0.5) * 2 * s.miss * ps, (h2(k, 2, s.seed) - 0.5) * 2 * s.miss * ps]), co = [0.26, 1.31, 0].map(Math.cos), si = [0.26, 1.31, 0].map(Math.sin);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (!d[i + 3]) continue; const X = (x + 0.5) / ps + ox, Y = (y + 0.5) / ps + oy, o = [s.stock[0], s.stock[1], s.stock[2]];
        for (let k = 0; k < 3; k++) {
          const sx = x - O[k][0], sy = y - O[k][1], a = at(P[3], W, H, sx, sy); if (a < 0.004) continue; const r = at(P[0], W, H, sx, sy) / a, g = at(P[1], W, H, sx, sy) / a, b = at(P[2], W, H, sx, sy) / a, K = 1 - Math.max(r, g, b); let v = cl((1 - (k ? k > 1 ? b : g : r) - K * 0.3) * 1.12, 0, 1); if (k === 2) v = cl(v * 1.1 - K * 0.5, 0, 1); v *= sm(0, 0.6, a);
          const q = 0.5 + show * (Math.cos((X * co[k] + Y * si[k]) / s.dot * 6.2831853) + Math.cos((Y * co[k] - X * si[k]) / s.dot * 6.2831853)); let m = Math.max(sm(1 - v - w, 1 - v + w, q), sm(0.95, 0.98, v)) * sm(0, 0.03, v); if (!m) continue;
          m *= 1 - s.grain * 0.5 * mix(0.3, sm(0.45, 0.95, h2(Math.floor(X / 2), Math.floor(Y / 2), 90 + k + s.now)), fine) - s.grain * 0.32 * sm(0.5, 0.8, vn(X / 26, Y / 26, 50 + k)); for (let c = 0; c < 3; c++) o[c] *= 1 - m * (1 - I[k][c]);
        }
        d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255;
      }
    }
  });
  const NET = NOISE + '\n' + ['float cell(vec2 p, float q){ vec2 at = floor(p); float a = 9.0, b = 9.0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 n = at + vec2(float(i), float(j)); float h = h2(n, q), g = h2(n, q + 1.0), v = length(p - n - 0.5 - 0.42 * vec2(sin(u_run * (0.7 + h) + h * 6.283), cos(u_run * (0.8 + g * 0.8) + g * 6.283))); if (v < a) { b = a; a = v; } else b = min(b, v); } return b - a; }',
    'vec4 fmPix(vec2 s){ vec2 q = (s * full / u_ps + u_corner) / u_net; float T = u_run; vec2 w = vec2(q.x + 0.32 * sin(q.y * 1.7 + T * 0.6) + 0.22 * (vn(vec2(q.x * 1.3, q.y * 1.3 + T * 0.2), 5.0) - 0.5) * 2.0, q.y * 1.25 + 0.32 * cos(q.x * 1.5 - T * 0.5));',
    '  float a = exp(-cell(w, 1.0) * u_thin), b = exp(-cell(vec2(w.x * 1.63 + 7.1, w.y * 1.63 - 3.3 + T * 0.1), 11.0) * u_thin * 0.8); return vec4((a * a * 0.62 + b * b * 0.34 + a * b * 1.1) * 0.5, 0.0, 0.0, 1.0); }'].join('\n');
  const NET_LAY = ['vec4 fmPix(vec2 s){',
    '  vec4 e = fmSrc(s); if (e.a <= 0.0) return e; vec3 d = fmPlain(e); float c = fmPrev(s).r * 2.0, l = dot(d, vec3(0.3, 0.59, 0.11)) * 0.588235, k = 1.0 - u_shade + c * u_light * 1.35;',
    '  d = mix(d, l * vec3(0.55, 0.5, 0.5) + d * vec3(0.25, 0.62, 0.8), u_water) * mix(vec3(k), k * u_ink, 0.8) + c * u_light * 0.101961 * u_ink; return vec4(min(d, vec3(1.0)), 1.0) * e.a;',
    '}'].join('\n');
  effect('waterlight', {
    keep: 1,
    read: (q, col, x) => ({ net: cl(q('size', 230), 40, 500), run: x.rate('speed', 1, 0, 3), thin: 3.4 + cl(q('sharp', 42), 0, 100) / 100 * 13, light: cl(q('light', 75), 0, 200) / 100, shade: cl(q('shade', 22), 0, 100) / 100, water: cl(q('water', 22), 0, 100) / 100, ink: rgb(col('color', '#d2f7ff')) }),
    chip: (s, W, H, ps, ox, oy) => { const u = Object.assign({ ps: ps, corner: [ox, oy] }, s); return [{ body: NET, three: 1, size: cl(10 * s.thin / (s.net * ps), 0.3, 1), hdr: 1, u: u }, { body: NET_LAY, u: u }]; },
    loop: function (d, W, H, s, ps, ox, oy) {
      const T = s.run, N = new Map(), [tr, tg, tb] = s.ink, li = s.light, wa = s.water, dot = (x, y, q) => { const k = q + '|' + x + '|' + y; let v = N.get(k); if (!v) { const h = h2(x, y, q), g = h2(x, y, q + 1); v = [x + 0.5 + 0.42 * Math.sin(T * (0.7 + h) + h * 6.283), y + 0.5 + 0.42 * Math.cos(T * (0.8 + g * 0.8) + g * 6.283)]; N.set(k, v); } return v; }, near = {};
      const cell = (x, y, q) => { const X = Math.floor(x), Y = Math.floor(y); let o = near[q]; if (!o || o.x !== X || o.y !== Y) { o = near[q] = { x: X, y: Y, l: [] }; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) o.l.push(dot(X + i, Y + j, q)); } let a = 9, b = 9; for (let n = 0; n < 9; n++) { const v = Math.hypot(x - o.l[n][0], y - o.l[n][1]); if (v < a) { b = a; a = v; } else if (v < b) b = v; } return b - a; };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4; if (!d[o + 3]) continue; const X = ((x + 0.5) / ps + ox) / s.net, Y = ((y + 0.5) / ps + oy) / s.net, wx = X + 0.32 * Math.sin(Y * 1.7 + T * 0.6) + 0.22 * (vn(X * 1.3, Y * 1.3 + T * 0.2, 5) - 0.5) * 2, wy = Y * 1.25 + 0.32 * Math.cos(X * 1.5 - T * 0.5), a = Math.exp(-cell(wx, wy, 1) * s.thin), b = Math.exp(-cell(wx * 1.63 + 7.1, wy * 1.63 - 3.3 + T * 0.1, 11) * s.thin * 0.8), c = a * a * 0.62 + b * b * 0.34 + a * b * 1.1, k = 1 - s.shade + c * li * 1.35, l = (0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]) * 0.588235, e = c * li * 26;
        d[o] = mix(d[o], l * 0.55 + d[o] * 0.25, wa) * mix(k, k * tr, 0.8) + e * tr; d[o + 1] = mix(d[o + 1], l * 0.5 + d[o + 1] * 0.62, wa) * mix(k, k * tg, 0.8) + e * tg; d[o + 2] = mix(d[o + 2], l * 0.5 + d[o + 2] * 0.8, wa) * mix(k, k * tb, 0.8) + e * tb;
      }
    }
  });
  const WHOLE = { letterpicture: 1, starglint: 1, floormirror: 1, shatter: 1, flames: 1, prism: 1 }, before = FM.adjNeedsFrame;
  FM.adjNeedsFrame = function (scene) {
    const r = before ? before(scene) : null; if (r) return r;
    const has = L => (L || []).some(e => e && e.enabled !== false && (WHOLE[e.type] || has(e.effects)));
    return ((scene && scene.layers) || []).some(l => l && l.visible !== false && has(l.effects)) ? { maxScale: Infinity } : null;
  };
  FM.fxFaces = function (layers) {
    const out = [], see = L => (Array.isArray(L) ? L : []).forEach(e => { if (!e) return; if (e.type === 'letterpicture' && e.params && typeof e.params.face === 'string') out.push(e.params.face); see(e.effects); });
    (Array.isArray(layers) ? layers : []).forEach(l => { if (l) see(l.effects); }); return out;
  };

  const pc = (key, label, def, max) => ({ key: key, label: label, min: 0, max: max || 100, step: 1, def: def, unit: '%' });
  rows([
    { type: 'ledscreen', label: 'LED Screen', desc: 'The picture on a stadium screen: rows of glowing lamps with dark between them.', params: [
      { key: 'size', label: 'Lamp size', min: 5, max: 60, step: 1, def: 15, unit: 'px' },
      { key: 'fill', label: 'Fill', min: 30, max: 100, step: 1, def: 74, unit: '%' },
      pc('glow', 'Glow', 55),
      { key: 'bright', label: 'Brightness', min: 50, max: 200, step: 1, def: 135, unit: '%' },
      pc('back', 'Wall brightness', 8, 60),
      { key: 'shape', label: 'Lamps', options: [[0, 'Round'], [1, 'Square']], def: 0 },
    ] },
    { type: 'filmburn', label: 'Film Burn', desc: 'The hot flash at the end of a film roll: it burns in from one side and eats the picture. Keyframe Amount to use it as a cut.', params: [
      pc('amount', 'Amount', 55),
      { key: 'side', label: 'Direction', min: 0, max: 360, step: 1, def: 90, unit: '°' },
      pc('heat', 'Heat', 60),
      { key: 'detail', label: 'Detail', min: 0.8, max: 6, step: 0.1, def: 2.1 },
      { key: 'speed', label: 'Speed', min: 0, max: 3, step: 0.05, def: 1, unit: '×' },
      pc('flicker', 'Flicker', 35),
    ], color: true, defColor: '#ff5a14', colorLabel: 'Burn colour' },
    { type: 'dustscratch', label: 'Dust and Scratches', desc: 'An old print through a projector: specks, hairs, running scratches, a jump and a flicker, new on every picture of the film.', params: [
      pc('dust', 'Dust', 40), pc('hairs', 'Hairs', 35), pc('scratches', 'Scratches', 40), pc('jump', 'Jump', 30), pc('flicker', 'Flicker', 35),
      { key: 'size', label: 'Size', min: 0.4, max: 3, step: 0.05, def: 1, unit: '×' },
      { key: 'fps', label: 'Film speed', min: 4, max: 30, step: 1, def: 14, unit: 'fps' },
      { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 3 },
    ] },
    { type: 'letterpicture', label: 'Letter Picture', desc: 'Writes the picture out of letters: your own words, in the picture’s colours.', params: [
      { key: 'words', label: 'Words', words: true, def: WORDS },
      { key: 'face', label: 'Font', words: true, faces: true, def: FACE },
      { key: 'size', label: 'Letter size', min: 10, max: 80, step: 1, def: 26, unit: 'px' },
      pc('contrast', 'Contrast', 55),
      pc('colour', 'Picture’s colours', 70),
      { key: 'ink', label: 'Letter colour', swatch: true, def: '#ffffff' },
      { key: 'back', label: 'Background', swatch: true, def: '#0b0a09' },
      { key: 'roll', label: 'Letters move', min: -10, max: 10, step: 0.5, def: 0, unit: '/s' },
    ] },
    { type: 'starglint', label: 'Star Glint', desc: 'Puts a star on the brightest small lights: sun on water, a headlight, chrome.', params: [
      { key: 'stars', label: 'Stars', min: 1, max: 80, step: 1, def: 22 },
      { key: 'points', label: 'Points', min: 4, max: 8, step: 1, def: 4 },
      { key: 'length', label: 'Length', min: 20, max: 500, step: 5, def: 150, unit: 'px' },
      { key: 'angle', label: 'Angle', min: 0, max: 90, step: 1, def: 14, unit: '°' },
      { key: 'threshold', label: 'Only brighter than', min: 0, max: 98, step: 1, def: 62, unit: '%' },
      pc('twinkle', 'Twinkle', 60), pc('rainbow', 'Rainbow', 45), pc('amount', 'Amount', 115, 200),
    ] },
    { type: 'floormirror', label: 'Floor Reflection', desc: 'Stands the layer on a shiny floor: a mirrored copy under it that fades, softens and ripples like wet ground.', params: [
      pc('strength', 'Strength', 72),
      { key: 'fade', label: 'Length', min: 5, max: 100, step: 1, def: 70, unit: '%' },
      { key: 'gap', label: 'Gap', min: -40, max: 120, step: 1, def: 6, unit: 'px' },
      pc('soften', 'Softness', 45), pc('ripple', 'Ripple', 25),
      { key: 'squash', label: 'Height', min: 30, max: 150, step: 1, def: 90, unit: '%' },
    ] },
    { type: 'shatter', label: 'Shatter', desc: 'The picture cracks and falls apart like glass. Keyframe Break from 0 to 100.', params: [
      pc('break', 'Break', 45),
      { key: 'pieces', label: 'Pieces', min: 12, max: 160, step: 1, def: 70 },
      { key: 'cx', label: 'Centre X', min: 0, max: 100, step: 1, def: 50, unit: '%' },
      { key: 'cy', label: 'Centre Y', min: 0, max: 100, step: 1, def: 45, unit: '%' },
      pc('force', 'Force', 60), pc('gravity', 'Gravity', 55), pc('turn', 'Tumble', 60), pc('edge', 'Light on the cracks', 55),
      { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 2 },
    ] },
    { type: 'flames', label: 'Flames', desc: 'Sets the layer on fire: flames climb off its outline, or up from the bottom edge of a full picture.', params: [
      { key: 'height', label: 'Height', min: 20, max: 600, step: 5, def: 250, unit: 'px' },
      pc('heat', 'Heat', 60), pc('detail', 'Detail', 55),
      { key: 'speed', label: 'Speed', min: 0, max: 3, step: 0.05, def: 1, unit: '×' },
      pc('hot', 'Layer glows', 70), pc('amount', 'Amount', 100),
      { key: 'from', label: 'From', options: [[0, 'Auto'], [1, 'Its outline'], [2, 'The bottom edge']], def: 0 },
      { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 1 },
    ], color: true, defColor: '#ff5a10', colorLabel: 'Flame colour' },
    { type: 'rainglass', label: 'Rain on Glass', desc: 'Drops on the window in front of the picture: they bend it, run down and wipe the mist.', params: [
      pc('drops', 'Drops', 55), pc('runs', 'Running drops', 55),
      { key: 'size', label: 'Size', min: 0.4, max: 3, step: 0.05, def: 1, unit: '×' },
      pc('mist', 'Mist', 60), pc('bend', 'Bend', 60),
      { key: 'speed', label: 'Speed', min: 0, max: 3, step: 0.05, def: 1, unit: '×' },
      { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 4 },
    ] },
    { type: 'prism', label: 'Prism', desc: 'Cut glass held at the edge of the lens: ghost copies with rainbow sides, clear in the middle.', params: [
      { key: 'copies', label: 'Copies', min: 1, max: 6, step: 1, def: 3 },
      { key: 'distance', label: 'Distance', min: 0, max: 500, step: 5, def: 210, unit: 'px' },
      pc('rainbow', 'Rainbow', 55),
      { key: 'turn', label: 'Angle', min: 0, max: 360, step: 1, def: 20, unit: '°' },
      { key: 'spin', label: 'Turns by itself', min: -1, max: 1, step: 0.02, def: 0.12, unit: '/s' },
      pc('clear', 'Clear middle', 38), pc('amount', 'Amount', 80),
    ] },
    { type: 'printshop', label: 'Screen Print', desc: 'Three inks printed one after the other, dots and all, never quite lined up: a gig poster.', params: [
      { key: 'ink1', label: 'First ink', swatch: true, def: '#0b57c9' },
      { key: 'ink2', label: 'Second ink', swatch: true, def: '#ff4b6e' },
      { key: 'ink3', label: 'Third ink', swatch: true, def: '#ffd021' },
      { key: 'stock', label: 'Paper', swatch: true, def: '#f3efe4' },
      { key: 'dot', label: 'Dot size', min: 4, max: 40, step: 0.5, def: 13, unit: 'px' },
      { key: 'misprint', label: 'Misprint', min: 0, max: 40, step: 1, def: 9, unit: 'px' },
      pc('grain', 'Worn ink', 45),
      { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 5 },
    ] },
    { type: 'waterlight', label: 'Water Light', desc: 'The moving net of light at the bottom of a pool, falling on whatever is in the picture.', params: [
      { key: 'size', label: 'Size', min: 40, max: 500, step: 5, def: 230, unit: 'px' },
      { key: 'speed', label: 'Speed', min: 0, max: 3, step: 0.05, def: 1, unit: '×' },
      pc('sharp', 'Sharpness', 42), pc('light', 'Light', 75, 200), pc('shade', 'Shade', 22), pc('water', 'Water colour', 22),
    ], color: true, defColor: '#d2f7ff', colorLabel: 'Light colour' },
  ]);

  FM._newFx = { h2: h2, vn: vn, vn3: vn3, fbm: fbm, NOISE: NOISE, sheet: sheet };
})();
