window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const N = 32, CELL = 4, SIDE = N * CELL, NN = N * N, DIRS = 9, PLANES = DIRS + 3, ALL = [0, 1, 2, 3];
  const BITS = Uint8Array.from({ length: N }, (_, i) => { let r = 0, q = i; for (let b = 1; b < N; b <<= 1) { r = (r << 1) | (q & 1); q >>= 1; } return r; });
  const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin(2 * Math.PI * i / N));
  const HANN = Float64Array.from({ length: NN }, (_, i) => (0.5 - 0.5 * Math.cos(2 * Math.PI * (i % N + 0.5) / N)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (Math.floor(i / N) + 0.5) / N)));
  const planes = () => Array.from({ length: PLANES }, () => new Float64Array(NN)), away = i => (i > N / 2 ? i - N : i);
  function wave(re, im, o, step, back) {
    for (let i = 0; i < N; i++) { const j = BITS[i]; if (j > i) { const a = o + i * step, b = o + j * step, x = re[a], y = im[a]; re[a] = re[b]; im[a] = im[b]; re[b] = x; im[b] = y; } }
    for (let len = 2; len <= N; len <<= 1) for (let half = len >> 1, hop = N / len, i = 0; i < N; i += len) for (let k = 0; k < half; k++) {
      const c = COS[k * hop], s = back ? SIN[k * hop] : -SIN[k * hop], a = o + (i + k) * step, b = a + half * step, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  function waves(re, im, back) {
    for (let i = 0; i < N; i++) wave(re, im, i * N, 1, back);
    for (let i = 0; i < N; i++) wave(re, im, i, N, back);
    if (back) for (let i = 0; i < NN; i++) { re[i] /= NN; im[i] /= NN; }
  }
  function levels(d, w, h) {
    const c = ALL.map(() => new Float32Array(w * h)), out = [{ w: w, h: h, c: c }];
    for (let i = 0, j = 0; j < w * h; i += 4, j++) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255; c[0][j] = r; c[1][j] = g; c[2][j] = b; c[3][j] = 0.299 * r + 0.587 * g + 0.114 * b; }
    while (out.length < 3) {
      const a = out[out.length - 1], W = a.w >> 1, H = a.h >> 1; if (W < 8 || H < 8) break;
      out.push({ w: W, h: H, c: a.c.map(p => {
        const o = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 2 * y * a.w + 2 * x; o[y * W + x] = (p[k] + p[k + 1] + p[k + a.w] + p[k + a.w + 1]) / 4; }
        return o;
      }) });
    }
    return out;
  }
  function read(P, cx, cy, bw, bh, nx, ny, list, out) {
    const step = Math.max(bw / nx, bh / ny), q = Math.min(P.length - 1, step > 3 ? 2 : step > 1.5 ? 1 : 0), A = P[q], z = 1 << q, W = A.w, H = A.h, X = new Int32Array(nx), F = new Float64Array(nx);
    for (let x = 0; x < nx; x++) { const v = clamp((cx + ((x + 0.5) / nx - 0.5) * bw) / z - 0.5, 0, W - 1); X[x] = Math.min(W - 2, Math.floor(v)); F[x] = v - X[x]; }
    for (let y = 0; y < ny; y++) {
      const v = clamp((cy + ((y + 0.5) / ny - 0.5) * bh) / z - 0.5, 0, H - 1), j = Math.min(H - 2, Math.floor(v)), fy = v - j, a = j * W, b = a + W;
      for (let k = 0; k < list.length; k++) {
        const p = A.c[list[k]], o = out[k];
        for (let x = 0; x < nx; x++) { const i = X[x], f = F[x], t = p[a + i] + (p[a + i + 1] - p[a + i]) * f, u = p[b + i] + (p[b + i + 1] - p[b + i]) * f; o[y * nx + x] = t + (u - t) * fy; }
      }
    }
  }
  const patch = ALL.map(() => new Float32Array(SIDE * SIDE)), power = new Float64Array(NN);
  function feel(P, cx, cy, ww, wh, out) {
    read(P, cx, cy, ww, wh, SIDE, SIDE, ALL, patch);
    const [R, G, B, L] = patch; out.forEach(p => p.fill(0)); power.fill(0);
    for (let y = 0; y < SIDE; y++) {
      const up = Math.max(0, y - 1) * SIDE, dn = Math.min(SIDE - 1, y + 1) * SIDE, at = y * SIDE, row = Math.floor(y / CELL) * N;
      for (let x = 0; x < SIDE; x++) {
        const i = at + x, c = row + Math.floor(x / CELL), gx = L[at + Math.min(SIDE - 1, x + 1)] - L[at + Math.max(0, x - 1)], gy = L[dn + x] - L[up + x], m = Math.sqrt(gx * gx + gy * gy);
        out[DIRS][c] += L[i]; out[DIRS + 1][c] += R[i] - G[i]; out[DIRS + 2][c] += (R[i] + G[i]) / 2 - B[i];
        if (m < 0.004) continue;
        let a = Math.atan2(gy, gx); if (a < 0) a += Math.PI;
        const b = a / Math.PI * DIRS, k = Math.floor(b), f = b - k; out[k % DIRS][c] += m * (1 - f); out[(k + 1) % DIRS][c] += m * f;
      }
    }
    for (let k = 0; k < DIRS; k++) for (let c = 0; c < NN; c++) power[c] += out[k][c] * out[k][c];
    for (let c = 0; c < NN; c++) {
      const x = c % N, y = (c - x) / N; let s = 0, n = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(N - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(N - 1, x + 1); u++) { s += power[v * N + u]; n++; }
      const q = HANN[c] / Math.sqrt(s / n + 0.09); for (let k = 0; k < DIRS; k++) out[k][c] = Math.min(0.5 * HANN[c], out[k][c] * q);
    }
    for (let k = DIRS; k < PLANES; k++) {
      let s = 0, n = 0; for (let c = 0; c < NN; c++) { s += out[k][c] * HANN[c]; n += HANN[c]; }
      const mean = s / n, z = (k === DIRS ? 1 : 2) / (CELL * CELL); for (let c = 0; c < NN; c++) out[k][c] = (out[k][c] - mean) * z * HANN[c];
    }
  }
  function finder(d, w, h, box) {
    let x = box.x, y = box.y, bw = box.w, bh = box.h, vx = 0, vy = 0, lost = 0, trial = null, spot = 0, tint = 0.5, seen = null, stir = 0, last = null;
    const far = (bw + bh) / 2, kx = 1 + 2 * Math.min(2, far / bw), ky = 1 + 2 * Math.min(2, far / bh);
    const F = planes(), re = new Float64Array(NN), im = new Float64Array(NN), filter = only => ({ a: planes(), b: planes(), all: new Float64Array(NN), lean: 0, v: 1, keen: 1, only: only }), GOAL = new Float64Array(NN), R = new Float64Array(NN), Ri = new Float64Array(NN), T = new Float64Array(NN), H = new Float64Array(NN);
    { const s = Math.max(0.8, 0.09 * N / Math.sqrt(kx * ky)); for (let i = 0; i < NN; i++) { const a = away(i % N), b = away(Math.floor(i / N)); GOAL[i] = Math.exp(-(a * a + b * b) / (2 * s * s)); } waves(GOAL, new Float64Array(NN), false); }
    const both = filter(null), alone = filter(Float64Array.from({ length: NN }, (_, i) => { const m = Math.max(Math.abs((i % N + 0.5) / N - 0.5) * kx, Math.abs((Math.floor(i / N) + 0.5) / N - 0.5) * ky); return m < 0.5 ? 1 : m < 0.75 ? 0.5 + 0.5 * Math.cos((m - 0.5) * 4 * Math.PI) : 0; }));
    function learn(P, rate, o) {
      const q = o || [0, 0, 1]; feel(P, x + q[0] * bw * kx / N, y + q[1] * bh * ky / N, bw * kx * q[2], bh * ky * q[2], F); const keep = 1 - rate;
      [both, alone].forEach(W => {
        const all = W.all; for (let i = 0; i < NN; i++) all[i] *= keep;
        for (let k = 0; k < PLANES; k++) {
          const a = W.a[k], b = W.b[k]; if (W.only) for (let i = 0; i < NN; i++) re[i] = F[k][i] * W.only[i]; else re.set(F[k]); im.fill(0); waves(re, im, false);
          for (let i = 0; i < NN; i++) { a[i] = keep * a[i] + rate * GOAL[i] * re[i]; b[i] = keep * b[i] - rate * GOAL[i] * im[i]; all[i] += rate * (re[i] * re[i] + im[i] * im[i]); }
        }
      });
    }
    function ask(P, cx, cy, z, W) {
      feel(P, cx, cy, bw * kx * z, bh * ky * z, F); R.fill(0); Ri.fill(0);
      for (let k = 0; k < PLANES; k++) { const r = F[k], m = im.fill(0), a = W.a[k], b = W.b[k]; waves(r, m, false); for (let i = 0; i < NN; i++) { R[i] += a[i] * r[i] - b[i] * m[i]; Ri[i] += a[i] * m[i] + b[i] * r[i]; } }
      for (let i = 0; i < NN; i++) { const q = 1 / (W.all[i] + W.lean); R[i] *= q; Ri[i] *= q; }
      waves(R, Ri, true);
    }
    function top(A) {
      let k = 0; for (let i = 1; i < NN; i++) if (A[i] > A[k]) k = i;
      const i = k % N, j = (k - i) / N, v = A[k], at = (a, b) => A[((j + b + N) % N) * N + (i + a + N) % N], fit = (l, r) => { const q = l - 2 * v + r; return q < -1e-9 ? clamp((l - r) / (2 * q), -0.5, 0.5) : 0; };
      return { k: k, v: v, x: away(i) + fit(at(-1, 0), at(1, 0)), y: away(j) + fit(at(0, -1), at(0, 1)) };
    }
    function sure(k) {
      const i = k % N, j = (k - i) / N; let v = -1, s = 0, ss = 0, n = 0;
      for (let q = 0; q < NN; q++) { const a = Math.abs(away((q % N - i + N) % N)), b = Math.abs(away((Math.floor(q / N) - j + N) % N)); if (a <= 1 && b <= 1) v = Math.max(v, R[q]); if (a > 4 || b > 4) { s += R[q]; ss += R[q] * R[q]; n++; } }
      const mean = s / n; return { v: v, keen: (v - mean) / Math.sqrt(Math.max(1e-12, ss / n - mean * mean)) };
    }
    const mine = new Float64Array(4096), others = new Float64Array(4096), sum = new Float64Array((SIDE + 1) * (SIDE + 1)), hue = i => (Math.min(15, patch[0][i] * 16) << 8) | (Math.min(15, patch[1][i] * 16) << 4) | Math.min(15, patch[2][i] * 16);
    function learnHues(rate) {
      const a = new Float64Array(4096), b = new Float64Array(4096); let na = 0, nb = 0;
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const m = Math.max(Math.abs((i + 0.5) / SIDE - 0.5) * kx, Math.abs((j + 0.5) / SIDE - 0.5) * ky); if (m < 0.4) { a[hue(j * SIDE + i)]++; na++; } else if (m > 0.6) { b[hue(j * SIDE + i)]++; nb++; } }
      for (let c = 0; c < 4096; c++) { mine[c] += rate * (a[c] / (na || 1) - mine[c]); others[c] += rate * (b[c] / (nb || 1) - others[c]); }
    }
    function hues() {
      const S1 = SIDE + 1, hx = SIDE / kx / 2, hy = SIDE / ky / 2;
      for (let j = 0; j < SIDE; j++) for (let i = 0, s = 0; i < SIDE; i++) { const c = hue(j * SIDE + i); s += (mine[c] + 1e-4) / (mine[c] + others[c] + 2e-4); sum[(j + 1) * S1 + i + 1] = sum[j * S1 + i + 1] + s; }
      for (let q = 0; q < NN; q++) {
        const cx = SIDE / 2 + away(q % N) * CELL, cy = SIDE / 2 + away(Math.floor(q / N)) * CELL, x0 = clamp(Math.round(cx - hx), 0, SIDE), x1 = clamp(Math.round(cx + hx), 0, SIDE), y0 = clamp(Math.round(cy - hy), 0, SIDE) * S1, y1 = clamp(Math.round(cy + hy), 0, SIDE) * S1;
        H[q] = (sum[y1 + x1] - sum[y0 + x1] - sum[y1 + x0] + sum[y0 + x0]) / (4 * hx * hy);
      }
    }
    function seek(P, cx, cy, W, z) {
      ask(P, cx, cy, z || 1, W); hues(); for (let i = 0; i < NN; i++) T[i] = 0.7 * R[i] / W.v + 0.3 * H[i];
      const t = top(T), q = sure(t.k), a = { x: cx + t.x * bw * kx / N, y: cy + t.y * bh * ky / N, v: q.v, keen: q.keen, tint: H[t.k] }; if (!last) last = a; return a;
    }
    const good = (r, share, W) => r.v > share * W.v && r.keen > share * W.keen;
    const nx = clamp(Math.round(bw), 16, 56), ny = clamp(Math.round(bh), 16, 56), M = nx * ny, soft = Float64Array.from({ length: M }, (_, i) => { const u = (i % nx + 0.5) / nx - 0.5, v = (Math.floor(i / nx) + 0.5) / ny - 0.5; return Math.exp(-(u * u + v * v) / 0.18); }), SOFT = soft.reduce((a, b) => a + b, 0);
    const now = new Float64Array(M), looks = [], arrays = () => new Float64Array(M); let look = null;
    function level(a) {
      let s = 0, ss = 0; for (let i = 0; i < M; i++) { s += soft[i] * a[i]; ss += soft[i] * a[i] * a[i]; }
      const mean = s / SOFT, dev = Math.sqrt(Math.max(1e-9, ss / SOFT - mean * mean)); for (let i = 0; i < M; i++) a[i] = (a[i] - mean) / Math.max(dev, 0.01); return dev;
    }
    function hold(P, known) {
      if (!look || looks.includes(look)) look = { own: arrays(), sx: arrays(), sy: arrays(), rich: 0 }; const { own, sx, sy } = look; read(P, x, y, bw, bh, nx, ny, [3], [own]); look.rich = level(own);
      if (known) { if (looks.length > 3) looks.splice(1, 1); looks.push(look); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, l = Math.max(0, i - 1), r = Math.min(nx - 1, i + 1), u = Math.max(0, j - 1), b = Math.min(ny - 1, j + 1); sx[k] = (own[j * nx + r] - own[j * nx + l]) / (r - l) * nx; sy[k] = (own[b * nx + i] - own[u * nx + i]) / (b - u) * ny; }
    }
    function snug(P, least, l) {
      const { own, sx, sy } = l || look; let cx = x, cy = y, z = 1, like = 0;
      for (let go = 0; go < 12; go++) {
        read(P, cx, cy, bw * z, bh * z, nx, ny, [3], [now]); level(now); let a = 0, b = 0, c = 0, e = 0, f = 0, g = 0, p = 0, q = 0, s = 0; like = 0;
        for (let k = 0; k < M; k++) {
          const r = now[k] - own[k], wt = soft[k] / (1 + r * r / 0.36), u = (k % nx + 0.5) / nx - 0.5, v = (Math.floor(k / nx) + 0.5) / ny - 0.5, X = sx[k], Y = sy[k], Z = u * X + v * Y; like += soft[k] * now[k] * own[k];
          a += wt * X * X; b += wt * X * Y; c += wt * X * Z; e += wt * Y * Y; f += wt * Y * Z; g += wt * Z * Z; p += wt * X * r; q += wt * Y * r; s += wt * Z * r;
        }
        like /= SOFT; const rim = (a + e + g) * 1e-3 + 1e-9; a += rim; e += rim; g += rim;
        const A = e * g - f * f, C = c * f - b * g, D = b * f - c * e, det = a * A + b * C + c * D; if (!(Math.abs(det) > 1e-12)) break;
        const dx = clamp((A * p + C * q + D * s) / det, -0.1, 0.1), dy = clamp((C * p + (a * g - c * c) * q + (b * c - a * f) * s) / det, -0.1, 0.1), dz = clamp((D * p + (b * c - a * f) * q + (a * e - b * b) * s) / det, -0.05, 0.05);
        cx -= dx / (1 + dz) * bw * z; cy -= dy / (1 + dz) * bh * z; z /= 1 + dz;
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1e-3) break;
      }
      if (like < least || Math.abs(cx - x) > 0.2 * bw || Math.abs(cy - y) > 0.2 * bh || z < 0.88 || z > 1.14) return 0;
      x = cx; y = cy; bw *= z; bh *= z; return like;
    }
    function turned(P) {
      const A = P[P.length - 1], n = A.w * A.h, c = new Float64Array(512); let q = 0; for (let i = 0; i < n; i++) c[(Math.min(7, A.c[0][i] * 8) << 6) | (Math.min(7, A.c[1][i] * 8) << 3) | Math.min(7, A.c[2][i] * 8)] += 1 / n;
      if (seen) for (let i = 0; i < 512; i++) q += Math.abs(c[i] - seen[i]) / 2;
      const hit = !!seen && q > 0.35 && q > 5 * stir; if (!hit) stir += 0.1 * (q - stir); seen = c; return hit;
    }
    function around() {
      const a = bw * 1.1, b = bh * 1.1, out = []; for (let j = -Math.ceil(h / b); j <= Math.ceil(h / b); j++) for (let i = -Math.ceil(w / a); i <= Math.ceil(w / a); i++) { const u = x + i * a, v = y + j * b; if (u > -bw / 4 && v > -bh / 4 && u < w + bw / 4 && v < h + bh / 4) out.push([u, v, i * i + j * j]); }
      return out.sort((p, q) => p[2] - q[2]);
    }
    let first = levels(d, w, h); turned(first); learn(first, 1); [both, alone].forEach(W => { W.lean = 0.02 * W.all.reduce((a, b) => a + b, 0) / NN; }); learnHues(1); hold(first, true);
    {
      tint = seek(first, x, y, both).tint; const two = [both, alone], got = two.map(() => []);
      [[0.37, 0.21, 1.04], [-0.29, 0.33, 0.96], [0.18, -0.41, 1.07], [-0.44, -0.16, 0.93]].forEach(o => { two.forEach((W, i) => got[i].push(seek(first, x + o[0] * bw * kx / N, y + o[1] * bh * ky / N, W, o[2]))); learn(first, 0.15, o); });
      two.forEach((W, i) => { const least = k => 0.8 * Math.min.apply(null, got[i].map(r => r[k])); W.v = Math.max(0.05, least('v')); W.keen = clamp(least('keen'), 5, 20); });
    } first = null;
    function step(d1) {
      last = null;
      const P = levels(d1, w, h), cut = turned(P), from = [x, y, bw, bh]; let r = null, ok = false;
      const W = trial ? alone : both;
      if (!lost && !cut) {
        r = seek(P, x + 0.6 * vx, y + 0.6 * vy, W); ok = good(r, 0.45, W);
        if (!ok && Math.hypot(vx, vy) > 0.1 * Math.min(bw, bh)) { r = seek(P, x, y, W); ok = good(r, 0.45, W); }
      }
      if (ok) {
        x = r.x; y = r.y; let best = 1, v = 0;
        [1, 1.03, 1 / 1.03].forEach(z => { ask(P, x, y, z, W); const q = top(R).v * (z === 1 ? 1 : 0.985); if (q > v) { v = q; best = z; } }); bw *= best; bh *= best;
        const like = snug(P, 0.75), z = bw / box.w; if (z < 0.1 || z > 8 || bw > 2 * w || bh > 2 * h) { bw = from[2]; bh = from[3]; }
        if (like < 0.88 && good(r, 0.6, both)) hold(P, good(r, 0.85, both));
        vx = 0.5 * vx + 0.5 * (x - from[0]); vy = 0.5 * vy + 0.5 * (y - from[1]);
        if (trial) learn(P, 0.3); else if (good(r, 0.6, both) || like > 0.9) { learn(P, 0.02); learnHues(0.04); both.v += 0.05 * (r.v - both.v); both.keen += 0.05 * (Math.min(r.keen, 60) - both.keen); tint += 0.05 * (r.tint - tint); }
        trial = null; return { x: x, y: y, w: bw, h: bh, z: bw / box.w, ok: true, cut: false };
      }
      if (trial) { x = trial[0]; y = trial[1]; bw = trial[2]; bh = trial[3]; trial = null; }
      if (!lost || cut) spot = 0;
      lost++; vx = vy = 0;
      const all = around(), go = cut || lost === 1 ? 40 : 6, at = { x: x, y: y, w: bw, h: bh, z: bw / box.w, ok: false, cut: cut }, likely = []; let best = null;
      for (let k = 0; k < Math.min(go, all.length); k++) { const q = all[spot++ % all.length], s = seek(P, q[0], q[1], alone); if (good(s, 0.3, alone) && s.tint > 0.4 * tint) likely.push(s); }
      likely.sort((p, q) => q.v * q.keen - p.v * p.keen).slice(0, 3).forEach(q => [1, 0.8, 1.25].forEach(z => {
        const s = seek(P, q.x, q.y, alone, z); if (good(s, 0.6, alone) && s.tint > 0.6 * tint && (!best || s.v * s.keen > best.v * best.keen)) { best = s; best.z = z; }
      }));
      if (best) {
        const put = () => { x = best.x; y = best.y; bw = at.w * best.z; bh = at.h * best.z; return true; }, shown = looks.filter(l => l.rich > 0.03), least = good(best, 1, alone) ? 0.4 : 0.6;
        if (shown.length ? shown.some(l => put() && snug(P, least, l)) : put()) { trial = [at.x, at.y, at.w, at.h]; lost = 0; }
        else [x, y, bw, bh] = [at.x, at.y, at.w, at.h];
      }
      return at;
    }
    return { step: step, at: () => ({ x: x, y: y, w: bw, h: bh, last: last, usual: both.v, keen: both.keen, tint: tint, own: [alone.v, alone.keen] }) };
  }
  const LONG = 448, MOST = 1800, MANY = 900, CUTS = 200;
  function moments(layer) {
    const fps = +((FM.scene || {}).project || {}).fps || 30, s = +layer.start || 0, n = Math.max(1, Math.round((+layer.duration || 0) * fps)), all = [], out = [];
    for (let i = 0; i < n; i++) { const t = s + i / fps, f = FM.layerLocalTime(layer, t + 1e-6); if (f != null && isFinite(f)) all.push([f, t]); }
    all.sort((a, b) => a[0] - b[0]);
    all.forEach(q => {
      const l = out[out.length - 1]; if (!l) { out.push(q); return; }
      const gap = q[0] - l[0]; if (gap < 1 / 45) return;
      for (let j = 1, k = Math.ceil(gap / 0.055); j <= k; j++) out.push(j === k ? q : [l[0] + gap * j / k, l[1] + (q[1] - l[1]) * j / k]);
    });
    const hop = Math.ceil(out.length / MOST); return hop > 1 ? out.filter((q, i) => i % hop === 0 || i === out.length - 1) : out;
  }
  function thin(ts, cols, tol) {
    const keep = new Uint8Array(ts.length), todo = [[0, ts.length - 1]]; keep[0] = keep[ts.length - 1] = 1;
    while (todo.length) {
      const [a, b] = todo.pop(); let worst = 1, at = 0;
      for (let i = a + 1; i < b; i++) { const f = (ts[i] - ts[a]) / (ts[b] - ts[a] || 1); for (let k = 0; k < cols.length; k++) { const c = cols[k], e = Math.abs(c[i] - c[a] - (c[b] - c[a]) * f) / tol[k]; if (e > worst) { worst = e; at = i; } } }
      if (at) { keep[at] = 1; todo.push([a, at], [at, b]); }
    }
    return Array.from(keep.keys()).filter(i => keep[i]);
  }
  const thinTo = (ts, cols, tol, most) => { let k = 1, out = thin(ts, cols, tol); while (out.length > most && k < 4096) { k *= 1.5; out = thin(ts, cols, tol.map(q => q * k)); } return out; };
  function place(F, f) {
    const p = F.p, n = p.length / 4; let a = 0, b = n - 1; if (f <= p[0]) return [p[1], p[2], p[3]]; if (f >= p[4 * b]) return [p[4 * b + 1], p[4 * b + 2], p[4 * b + 3]];
    while (b - a > 1) { const m = (a + b) >> 1; if (p[4 * m] <= f) a = m; else b = m; }
    const s = p[4 * a], e = p[4 * b], cut = (F.c || []).find(q => q > s && q <= e), k = cut === undefined ? (f - s) / (e - s || 1) : f >= cut ? 1 : 0;
    return [1, 2, 3].map(i => p[4 * a + i] + (p[4 * b + i] - p[4 * a + i]) * k);
  }
  function gather(list, got, old, box, asp) {
    const ts = [], xs = [], ys = [], zs = [], cuts = [], add = (t, x, y, z) => { if (ts.length && t - ts[ts.length - 1] < 2e-4) return; ts.push(t); xs.push(x); ys.push(y); zs.push(z); };
    const fill = (a, b) => { if (!old) return; for (let i = 0; i < old.p.length; i += 4) if (old.p[i] > a && old.p[i] < b) add(old.p[i], old.p[i + 1], old.p[i + 2], old.p[i + 3]); (old.c || []).forEach(c => { if (c > a && c <= b) cuts.push(c); }); };
    let last = -Infinity;
    list.forEach((t, i) => { const g = got[i]; if (g && g.cut) cuts.push(t); if (!g || !g.ok) return; if (t - last > 0.34) fill(last, t); add(t, g.x, g.y, g.z); last = t; });
    fill(last, Infinity); if (!ts.length) return null;
    const near = i => Math.hypot((xs[i] - xs[i - 1]) / box.w, (ys[i] - ys[i - 1]) / box.h) < 0.5 * zs[i] && Math.abs(Math.log(zs[i] / zs[i - 1])) < 0.25, p = [], c = [], ends = [];
    Array.from(new Set(cuts)).sort((a, b) => a - b).forEach(q => { const i = ts.findIndex(t => t >= q - 1e-6); if (i > 0 && ends.indexOf(i) < 0 && c.length < CUTS && !near(i)) { c.push(q); ends.push(i); } });
    let from = 0; ends.concat(ts.length).forEach(to => {
      const g = k => k.slice(from, to), at = thinTo(g(ts), [g(xs), g(ys), g(zs)], [0.0004 / Math.max(1, asp), 0.0004 * Math.min(1, asp), 0.008], Math.max(2, Math.floor(MANY * (to - from) / ts.length)));
      at.forEach(i => p.push(ts[from + i], xs[from + i], ys[from + i], zs[from + i])); from = to;
    });
    return { p: p, c: c };
  }
  const scaled = (F, box) => { const k = F.w / box.w; return { p: F.p.map((v, i) => (i % 4 === 3 ? v * k : v)), c: F.c }; };
  async function run(layer, box, o) {
    const rec = FM.media ? FM.media.get(layer.id) : null, mw = rec ? +rec.width : 0, mh = rec ? +rec.height : 0, f0 = FM.layerLocalTime(layer, FM.time);
    if (!rec || !rec.el || !(mw > 0 && mh > 0) || f0 == null || !FM.eachFrameOf) return { none: true };
    const list = moments(layer), n = list.length, got = new Array(n); if (!n) return { none: true };
    let k0 = 0; list.forEach((q, i) => { if (Math.abs(q[0] - f0) < Math.abs(list[k0][0] - f0)) k0 = i; }); list[k0] = [f0, FM.time];
    const all = list.map((_, i) => i), order = all.slice(k0).concat(all.slice(0, k0).reverse()), turn = n - k0, long = Math.max(mw, mh);
    const small = Math.min(1, 960 / long, Math.max(LONG / long, 26 / Math.max(1, Math.min(box.w * mw, box.h * mh)))), W = Math.max(16, Math.round(mw * small)), H = Math.max(16, Math.round(mh * small));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }), look = el => { g.drawImage(el, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
    const start = { x: box.x * W, y: box.y * H, w: Math.max(8, box.w * W), h: Math.max(8, box.h * H) }, K = o.old, q0 = K ? place(K, f0) : null, other = (a, b) => Math.abs(Math.log(a / b)) > 0.05;
    const knows = !!K && f0 >= K.p[0] && f0 <= K.p[K.p.length - 4], old = K && (!knows || other(K.w * q0[2], box.w) || other(K.h * q0[2], box.h) || Math.hypot((q0[0] - box.x) / box.w, (q0[1] - box.y) / box.h) > 0.05) ? K : null;
    let left = knows ? -Infinity : Infinity, right = knows ? Infinity : -Infinity;
    let first = null, eye = null, same = 0, met = false, blind = 0;
    const through = await FM.eachFrameOf(rec, order.map(i => list[i][0]), async (el, i, there) => {
      const at = order[i]; if (i === turn) { eye = null; same = blind = 0; }
      if (i && !first) return false;
      blind = there ? 0 : blind + 1; if (blind > 2) return i < turn ? turn : n;
      if (there) {
        const d = look(el);
        if (!i) { first = d; eye = finder(d, W, H, start); got[at] = { x: box.x, y: box.y, z: 1, ok: true }; }
        else {
          if (!eye) eye = finder(first, W, H, start);
          const r = eye.step(d), new0 = got[at] && got[at].cut; got[at] = { x: r.x / W, y: r.y / H, z: r.z, ok: r.ok, cut: !!new0 };
          if (r.cut) { if (i < turn) got[at].cut = true; else got[at + 1] = Object.assign(got[at + 1] || {}, { cut: true }); }
          const q = old && r.ok && list[at][0] >= old.p[0] && list[at][0] <= old.p[old.p.length - 4] ? place(old, list[at][0]) : null; same = q && Math.hypot((q[0] - r.x / W) / box.w, (q[1] - r.y / H) / box.h) < 0.12 ? same + 1 : 0;
        }
      }
      const a = got[at]; if (o.tell) await o.tell((i + 1) / n, list[at][1], a && a.z ? { x: a.x, y: a.y, w: box.w * a.z, h: box.h * a.z } : null, i);
      if (same >= 6) { met = true; if (knows) { if (i < turn) right = list[at][0]; else left = list[at][0]; } return i < turn ? turn : n; }
      return true;
    }, o.stop);
    if (o.stop && o.stop()) return null;
    if (!through || !first) return { none: true };
    const seen = got.filter(q => q && q.ok).length; if (seen < Math.min(4, n) && !met) return { none: true };
    const stays = f => f < left || f > right, path = gather(list.map(q => q[0]), got, old ? scaled({ w: old.w, p: old.p.filter((v, i) => stays(old.p[i - i % 4])), c: (old.c || []).filter(stays) }, box) : null, box, mw / mh), a = path.p[0], b = path.p[path.p.length - 4]; let lost = null;
    if (list[n - 1][0] - b > 0.3) lost = list.find(q => q[0] > b + 1e-3)[1]; else if (a - list[0][0] > 0.3) lost = list.filter(q => q[0] < a - 1e-3).pop()[1];
    return { path: { w: box.w, h: box.h, p: path.p, c: path.c }, lost: lost };
  }
  function clean(r) {
    if (!r || typeof r !== 'object' || !Array.isArray(r.p) || r.p.length < 4 || r.p.length > 4 * (MANY + 3 * CUTS) || r.p.length % 4) return null;
    const num = (v, lo, hi, d, q) => (typeof v === 'number' && isFinite(v) ? Math.round(clamp(v, lo, hi) * q) / q : d), some = (v, lo, hi, d) => d.map((q, i) => num(Array.isArray(v) ? v[i] : null, lo[i], hi[i], q, 1e5));
    const p = r.p.map((v, i) => (i % 4 === 0 ? num(v, 0, 1e6, NaN, 1e4) : i % 4 === 3 ? num(v, 0.02, 50, NaN, 1e3) : num(v, -2, 3, NaN, 1e5))), w = num(r.w, 0.001, 1, NaN, 1e5), h = num(r.h, 0.001, 1, NaN, 1e5);
    if (p.some(v => v !== v) || w !== w || h !== h) return null;
    for (let i = 4; i < p.length; i += 4) if (!(p[i] > p[i - 4])) return null;
    const out = { way: r.way === 'lock' ? 'lock' : 'view', w: w, h: h, p: p, at: some(r.at, [-0.5, -0.5], [0.5, 0.5], [0, 0]), was: some(r.was, [0, -20, -20], [1e5, 20, 20], [100, 0, 0]) };
    const c = []; (Array.isArray(r.c) ? r.c : []).forEach(q => { const v = num(q, 0, 1e6, NaN, 1e4); if (v === v && c.length < CUTS && (!c.length || v > c[c.length - 1])) c.push(v); }); if (c.length) out.c = c;
    return out;
  }
  const ROAM = 0.2, RIM = 0.05, LOOSE = 0.04, EASE = 0.4;
  function taut(lo, hi, want) {
    const n = lo.length, q = new Float64Array(n); let a = -Infinity, b = Infinity, ia = 0, ib = 0, k = 0, i0, v;
    for (; k < n && Math.max(a, lo[k]) <= Math.min(b, hi[k]); k++) { if (lo[k] >= a) { a = lo[k]; ia = k; } if (hi[k] <= b) { b = hi[k]; ib = k; } }
    if (k === n) return q.fill(clamp(want, a, b));
    if (lo[k] > b) { i0 = ib; v = b; } else { i0 = ia; v = a; }
    for (let i = 0; i <= i0; i++) q[i] = v;
    while (i0 < n - 1) {
      let s = -Infinity, u = Infinity, is = i0, iu = i0, j = i0 + 1, to = 0, v1 = v;
      for (; j < n; j++) {
        const l = (lo[j] - v) / (j - i0), h = (hi[j] - v) / (j - i0);
        if (l > u) { to = iu; v1 = hi[iu]; break; } if (h < s) { to = is; v1 = lo[is]; break; }
        if (l >= s) { s = l; is = j; } if (h <= u) { u = h; iu = j; }
      }
      if (j === n) { if (s > 0) { to = is; v1 = lo[is]; } else if (u < 0) { to = iu; v1 = hi[iu]; } else to = n - 1; }
      for (let i = i0 + 1; i <= to; i++) q[i] = v + (v1 - v) * (i - i0) / (to - i0);
      i0 = to; v = v1;
    }
    return q;
  }
  function way(s, W, H, kind, at, rate) {
    const n = s.length, k = Math.max(1, Math.round(EASE * rate)), two = () => [new Float64Array(n), new Float64Array(n)], lo = two(), hi = two(), room = two(), like = two();
    const by = (K, x, y) => [K[0] * x + K[2] * y, K[1] * x + K[3] * y], ab = (K, x, y) => [Math.abs(K[0]) * x + Math.abs(K[2]) * y, Math.abs(K[1]) * x + Math.abs(K[3]) * y], F = [W, H];
    s.forEach((q, i) => {
      const M = q.M, det = M[0] * M[3] - M[1] * M[2] || 1e-12, I = [M[3] / det, -M[1] / det, -M[2] / det, M[0] / det], reach = ab(I, W / 2, H / 2), ext = ab(M, q.b[0], q.b[1]), mid = [0, 0], f = [0, 0];
      const want = at.map((v, r) => { const m = Math.max(0.1 * F[r], Math.abs(F[r] / 2 - ext[r])); return clamp(v * F[r], -m, m); }), to = by(I, want[0], want[1]);
      for (let r = 0; r < 2; r++) {
        const free = Math.max(LOOSE * F[r], F[r] / 2 - RIM * F[r] - ext[r]), L = want[r] - free, U = want[r] + free, z = clamp(0, L, U), a = Math.max(L, z - ROAM * F[r]), b = Math.min(U, z + ROAM * F[r]); mid[r] = (a + b) / 2; f[r] = (b - a) / 2;
      }
      const d0 = by(I, mid[0], mid[1]), h0 = ab(I, f[0], f[1]), over = ab(M, h0[0], h0[1]), g = Math.min(1, over[0] > 1e-9 ? f[0] / over[0] : 1, over[1] > 1e-9 ? f[1] / over[1] : 1);
      for (let r = 0; r < 2; r++) {
        const c = room[r][i] = Math.abs(q.half[r] - reach[r]), v = q.m[r] - to[r]; like[r][i] = v;
        lo[r][i] = clamp(v + d0[r] - h0[r] * g, -c, c); hi[r][i] = clamp(v + d0[r] + h0[r] * g, -c, c);
      }
    });
    const bells = Array.from({ length: k + 1 }, (_, w) => Float64Array.from({ length: w + 1 }, (_, d) => 1 + Math.cos(Math.PI * d / (w + 1))));
    return [0, 1].map(r => {
      const out = new Float64Array(n), c = room[r], v = like[r];
      if (kind === 'lock') {
        const g = j => (j < 0 ? 2 * v[0] - v[Math.min(n - 1, -j)] : j >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * (n - 1) - j)] : v[j]);
        for (let i = 0; i < n; i++) out[i] = clamp((17 * v[i] + 12 * (g(i - 1) + g(i + 1)) - 3 * (g(i - 2) + g(i + 2))) / 35, -c[i], c[i]);
        return out;
      }
      const A = new Float64Array(n), B = new Float64Array(n), calm = new Int32Array(n), P = lo[r], Q = hi[r]; let a = Infinity, b = -Infinity;
      for (let i = 0; i < n; i++) {
        let l = P[i], u = Q[i], d = 0;
        while (d < k) { const x = Math.max(0, i - d - 1), y = Math.min(n - 1, i + d + 1), l1 = Math.max(l, P[x], P[y]), u1 = Math.min(u, Q[x], Q[y]); if (l1 > u1) break; l = l1; u = u1; d++; }
        A[i] = l; B[i] = u; calm[i] = d; a = Math.min(a, v[i]); b = Math.max(b, v[i]);
      }
      const q = taut(A, B, (a + b) / 2);
      for (let i = 0; i < n; i++) {
        let m = 0; while (m < k && (i - m - 1 < 0 || calm[i - m - 1] > m) && (i + m + 1 >= n || calm[i + m + 1] > m)) m++;
        const g = bells[m]; let t = g[0] * q[i], w = g[0]; for (let d = 1; d <= m; d++) { if (i >= d) { t += g[d] * q[i - d]; w += g[d]; } if (i + d < n) { t += g[d] * q[i + d]; w += g[d]; } }
        out[i] = clamp(t / w, -c[i], c[i]);
      }
      return out;
    });
  }
  const moving = p => !!(FM.isAnimated && FM.isAnimated(p)), WAYS = ['scale', 'scaleX', 'scaleY', 'rotation', 'rotationX', 'rotationY', 'skewX', 'skewY', 'anchorX', 'anchorY', 'z'];
  const still = L => !L.parent && !(Array.isArray(L.behaviors) && L.behaviors.length) && !WAYS.some(k => moving(L.transform[k])) && !(L.crop && Object.keys(L.crop).some(k => moving(L.crop[k])));
  const within = (L, t) => clamp(t, +L.start || 0, (+L.start || 0) + Math.max(0, (+L.duration || 0) - 1e-4)), sizeOf = S => [+S.project.width || 1, +S.project.height || 1];
  function lies(L, t, S) {
    const sp = FM.maskSpace(L, t, S), m = FM.media ? FM.media.get(L.id) : null, cr = m && m.width > 0 && m.height > 0 ? FM.cropOf(L, t) : null; if (!sp || !cr || !(cr.w > 0 && cr.h > 0)) return null;
    const o = sp.map([0, 0]), e = sp.map([1, 0]), g = sp.map([0, 1]), up = FM.spine.fineSpace(L, t), ev = k => FM.evalProp(L.transform[k] == null ? 0 : L.transform[k], t);
    return { M: [e[0] - o[0], e[1] - o[1], g[0] - o[0], g[1] - o[1]], o: o, half: [sp.w / 2, sp.h / 2], lean: FM.tiltMap ? FM.tiltMap(L, t, S) : null, up: up, stands: up.to([ev('x'), ev('y')]), cr: cr, u: Math.min(cr.w, cr.h), mw: m.width, mh: m.height };
  }
  const now = (L, t) => lies(L, within(L, t), FM.scene);
  const inClip = (g, q) => ({ x: (q.x * g.mw - g.cr.x - g.cr.w / 2) / g.u, y: (q.y * g.mh - g.cr.y - g.cr.h / 2) / g.u, w: q.w * g.mw / 2 / g.u, h: q.h * g.mh / 2 / g.u });
  const inFile = (g, q) => ({ x: (q.x * g.u + g.cr.x + g.cr.w / 2) / g.mw, y: (q.y * g.u + g.cr.y + g.cr.h / 2) / g.mh, w: q.w * 2 * g.u / g.mw, h: q.h * 2 * g.u / g.mh });
  const seenAt = (g, q) => { const p = [g.o[0] + g.M[0] * q[0] + g.M[2] * q[1], g.o[1] + g.M[1] * q[0] + g.M[3] * q[1]]; return g.lean ? g.lean.to(p) : p; };
  let kept = { key: '', v: null };
  function pictures(L, S) {
    const fps = +S.project.fps || 30, s = +L.start || 0, D = +L.duration || 0, key = JSON.stringify([L.id, s, D, fps, L.trimStart, !!L.reversed, L.speed]); if (kept.key === key) return kept.v;
    const n = Math.max(1, Math.round(D * fps)), hop = Math.max(1, Math.ceil(n / 3600)), ts = []; for (let i = 0; i < n; i += hop) ts.push(s + i / fps);
    if (s + D - ts[ts.length - 1] > 1e-3) ts.push(s + D);
    return (kept = { key: key, v: { ts: ts, fs: ts.map(t => FM.layerLocalTime(L, within(L, t))), rate: fps / hop } }).v;
  }
  function lie(L, F, scene) {
    const S = scene || FM.scene, [W, H] = sizeOf(S), { ts, fs, rate } = pictures(L, S), one = still(L), fixed = one ? lies(L, within(L, ts[0]), S) : null, s = [], xs = [], ys = [], kx = [], ky = [], starts = [0]; if ((one && !fixed) || fs.some(f => f == null)) return null;
    for (let i = 0; i < ts.length; i++) {
      const g = fixed || lies(L, within(L, ts[i]), S); if (!g || !g.up.back) return null;
      const q = place(F, fs[i]), b = inClip(g, { x: q[0], y: q[1], w: F.w * q[2], h: F.h * q[2] }); s.push({ g: g, m: [b.x, b.y], b: [b.w, b.h], half: g.half, M: g.M });
      if (i && (F.c || []).some(c => (fs[i - 1] < c && fs[i] >= c) || (fs[i] < c && fs[i - 1] >= c))) starts.push(i);
    }
    const piece = f => starts.forEach((a, k) => f(a, k + 1 < starts.length ? starts[k + 1] : ts.length, k)), least = Math.min(W, H), round = v => Math.round(v * 1000) / 1000;
    piece((a, b) => {
      const q = way(s.slice(a, b), W, H, F.way, F.at || [0, 0], rate);
      for (let i = a; i < b; i++) { const g = s[i].g, p = seenAt(g, [q[0][i - a], q[1][i - a]]), to = g.up.back([g.stands[0] + W / 2 - p[0], g.stands[1] + H / 2 - p[1]]); xs.push(to[0]); ys.push(to[1]); }
    });
    const ends = v => [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))], ex = ends(xs), ey = ends(ys);
    if (Math.max(ex[1] - ex[0], ey[1] - ey[0]) < 0.001 * least) return { x: round((ex[0] + ex[1]) / 2), y: round((ey[0] + ey[1]) / 2) };
    const tol = (F.way === 'lock' ? 0.0002 : 0.0003) * least;
    piece((a, b, k) => {
      const cut = v => v.slice(a, b);
      thinTo(cut(ts), [cut(xs), cut(ys)], [tol, tol], Math.max(2, Math.floor(1200 * (b - a) / ts.length))).forEach((i, j) => { const e = k && !j ? 'hold' : 'linear'; kx.push({ t: ts[a + i], v: round(xs[a + i]), e: e }); ky.push({ t: ts[a + i], v: round(ys[a + i]), e: e }); });
    });
    return { x: { kf: kx }, y: { kf: ky } };
  }
  function spare(g, W, H) { const M = g.M, det = Math.abs(M[0] * M[3] - M[1] * M[2]); return [det * g.half[0] / (Math.abs(M[3]) * W / 2 + Math.abs(M[2]) * H / 2), det * g.half[1] / (Math.abs(M[1]) * W / 2 + Math.abs(M[0]) * H / 2)]; }
  function zoom(L, scene) {
    const S = scene || FM.scene, [W, H] = sizeOf(S), ts = still(L) ? [+L.start || 0] : pictures(L, S).ts; let z = Infinity;
    for (const t of ts) { const g = lies(L, within(L, t), S); if (!g) return null; z = Math.min(z, 100 * Math.min.apply(null, spare(g, W, H))); }
    return isFinite(z) ? z : null;
  }
  function setZoom(L, v, t) { const z = zoom(L), s = FM.evalProp(L.transform.scale == null ? 1 : L.transform.scale, t); if (z > 0 && v > 0 && Math.abs(v / z - 1) > 1e-6) FM.shiftTransform(L, 'scale', s * v / z, t, true); }
  function wish(L) {
    const g = now(L, FM.time || 0), z = zoom(L); if (!g || z == null) return 120;
    const [W, H] = sizeOf(FM.scene), a = spare(g, W, H); return Math.max(z, Math.max(a[0], a[1]) / Math.min(a[0], a[1]) > 1.15 ? 100 : 120);
  }

  FM.follow = {
    run: run, clean: clean, lie: lie, zoom: zoom, setZoom: setZoom, wish: wish, place: place,
    stand(L, t, q) { const g = now(L, t), [W, H] = sizeOf(FM.scene); if (!g) return null; const p = seenAt(g, q || [0, 0]); return [p[0] / W - 0.5, p[1] / H - 0.5]; },
    putAt(L, t, at) { const g = now(L, t), [W, H] = sizeOf(FM.scene); if (!g || !g.up.back) return null; const p = seenAt(g, [0, 0]); return g.up.back([g.stands[0] + (at[0] + 0.5) * W - p[0], g.stands[1] + (at[1] + 0.5) * H - p[1]]); },
    toClip(L, q, t) { const g = now(L, t); return g ? inClip(g, q) : null; }, toFile(L, q, t) { const g = now(L, t); return g ? inFile(g, q) : null; },
    boxAt(L, F, t) { const g = now(L, t), f = FM.layerLocalTime(L, within(L, t)); if (!g || f == null) return null; const q = place(F, f); return inClip(g, { x: q[0], y: q[1], w: F.w * q[2], h: F.h * q[2] }); },
    _parts: { finder: finder, way: way, taut: taut, thin: thin, moments: moments, gather: gather, waves: waves }
  };
})(window.FM);
