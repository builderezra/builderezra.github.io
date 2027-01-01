(function () {
  'use strict';
  const FM = (window.FM = window.FM || {}), N = 256, HALF = 1 / 1024;
  const U = n => { const o = []; do { const b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
  const I = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return [0x41, ...o]; } o.push(b | 128); } };
  const get = i => [0x20, i], set = i => [0x21, i], tee = i => [0x22, i], ADD = [0x6a], SUB = [0x6b], MUL = [0x6c], LT = [0x48], GT = [0x4a], SEL = [0x1b];
  const load = at => [0xfd, 0, 2, ...U(at)], splat = at => [0xfd, 9, 2, ...U(at)], store = at => [0xfd, 11, 2, ...U(at)], VADD = [0xfd, 0xe4, 1], VMUL = [0xfd, 0xe6, 1], VMIN = [0xfd, 0xe8, 1], VMAX = [0xfd, 0xe9, 1];
  const all = v => [0x43, ...new Uint8Array(new Float32Array([v]).buffer), 0xfd, 19];
  const loop = (...body) => [0x03, 0x40, ...body.flat(), 0x0d, 0, 0x0b];
  const step = (i, by) => [...get(i), ...I(by), ...ADD, ...set(i)], down = i => [...get(i), ...I(1), ...SUB, ...tee(i)];
  const most = (a, b) => [...a, ...b, ...a, ...b, ...GT, ...SEL], least = (a, b) => [...a, ...b, ...a, ...b, ...LT, ...SEL];
  const ACTS = [v => [], v => [...get(v), ...all(0), ...VMAX, ...set(v)], v => [...get(v), ...get(v), ...all(3), ...VADD, ...all(0), ...VMAX, ...all(6), ...VMIN, ...VMUL, ...all(1 / 6), ...VMUL, ...set(v)]];
  function kernels() {
    const F = [], fn = (name, params, ints, vecs, body) => F.push({ name, params, ints, vecs, body: body.flat() });
    const block = (v, act) => [
      ...Array.from({ length: v }, (_, k) => [...get(9), ...load(16 * k), ...set(14 + k)]).flat(), ...get(0), ...set(11), ...get(2), ...set(12),
      ...loop(get(11), splat(0), set(13), ...Array.from({ length: v }, (_, k) => [...get(14 + k), ...get(13), ...get(8), ...load(16 * k), ...VMUL, ...VADD, ...set(14 + k)]), step(8, 16 * v), step(11, 4), down(12)),
      ...Array.from({ length: v }, (_, k) => [...ACTS[act](14 + k), ...get(5), ...get(14 + k), ...store(16 * k)]).flat(), ...step(5, 16 * v), ...step(9, 16 * v)];
    ACTS.forEach((_, a) => fn('pw' + a, 8, 5, 5, [loop(get(3), set(8), get(4), set(9), get(6), set(10), get(6), [0x04, 0x40], loop(block(4, a), down(10)), [0x0b], get(7), [0x04, 0x40], block(2, a), [0x0b], get(0), get(2), I(4), MUL, ADD, set(0), down(1))]));
    ACTS.forEach((_, a) => fn('dw' + a, 12, 13, 1, [I(0), set(12), loop(
      get(12), get(10), MUL, get(11), SUB, set(14), most([...I(0), ...get(14), ...SUB], I(0)), set(16), least(get(9), [...get(5), ...get(14), ...SUB]), set(17), I(0), set(13), loop(
        get(13), get(10), MUL, get(11), SUB, set(15), most([...I(0), ...get(15), ...SUB], I(0)), set(18), least(get(9), [...get(4), ...get(15), ...SUB]), set(19), I(0), set(20), loop(
          get(2), get(20), ADD, load(0), set(25), get(16), set(21), loop(
            get(0), get(14), get(21), ADD, get(4), MUL, get(15), ADD, get(18), ADD, get(6), MUL, ADD, get(20), ADD, set(22), get(1), get(21), get(9), MUL, get(18), ADD, get(6), MUL, ADD, get(20), ADD, set(23), get(19), get(18), SUB, set(24),
            loop(get(25), get(22), load(0), get(23), load(0), VMUL, VADD, set(25), get(22), get(6), ADD, set(22), get(23), get(6), ADD, set(23), down(24)), step(21, 1), get(21), get(17), LT),
          ACTS[a](25), get(3), get(25), store(0), step(3, 16), step(20, 16), get(20), get(6), LT),
        step(13, 1), get(13), get(7), LT),
      step(12, 1), get(12), get(8), LT)]));
    fn('add', 4, 0, 0, [loop(get(2), get(0), load(0), get(1), load(0), VADD, store(0), step(0, 16), step(1, 16), step(2, 16), down(3))]);
    fn('by', 5, 1, 0, [loop(I(0), set(5), loop(get(2), get(0), load(0), get(1), get(5), ADD, load(0), VMUL, store(0), step(0, 16), step(2, 16), step(5, 16), get(5), get(4), LT), down(3))]);
    fn('sum', 4, 3, 1, [I(0), set(4), loop(all(0), set(7), get(0), get(4), ADD, set(5), get(1), set(6), loop(get(7), get(5), load(0), VADD, set(7), get(5), get(2), ADD, set(5), down(6)), get(3), get(4), ADD, get(7), store(0), step(4, 16), get(4), get(2), LT)]);
    fn('mix', 5, 4, 0, [I(0), set(5), loop(
      get(5), I(1), [0x76], get(4), MUL, set(6),
      least(most([...get(5), ...I(1), [0x76], ...get(5), ...I(1), 0x71, ...I(1), ...[0x74], ...ADD, ...I(1), ...SUB].flat(), I(0)), [...get(3), ...I(1), ...SUB]), get(4), MUL, set(7), I(0), set(8),
      loop(get(2), get(0), get(6), ADD, get(8), ADD, load(0), all(.5625), VMUL, get(0), get(7), ADD, get(8), ADD, load(0), get(1), get(6), ADD, get(8), ADD, load(0), VADD, all(.1875), VMUL, VADD, get(1), get(7), ADD, get(8), ADD, load(0), all(.0625), VMUL, VADD, store(0), step(2, 16), step(8, 16), get(8), get(4), LT),
      step(5, 1), get(5), get(3), I(2), MUL, LT)]);
    const sec = (id, b) => [id, ...U(b.length), ...b], vec = L => [...U(L.length), ...L.flat()], str = s => [...U(s.length), ...Array.from(s, c => c.charCodeAt(0))];
    const code = F.map(f => { const b = [...U((f.ints ? 1 : 0) + (f.vecs ? 1 : 0)), ...(f.ints ? [...U(f.ints), 0x7f] : []), ...(f.vecs ? [...U(f.vecs), 0x7b] : []), ...f.body, 0x0b]; return [...U(b.length), ...b]; });
    return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(F.map(f => [0x60, ...U(f.params), ...Array(f.params).fill(0x7f), 0]))), ...sec(2, vec([[...str('m'), ...str('m'), 2, 0, 1]])), ...sec(3, vec(F.map((f, i) => U(i)))), ...sec(7, vec(F.map((f, i) => [...str(f.name), 0, ...U(i)]))), ...sec(10, vec(code))]);
  }
  const swish = v => v * Math.min(Math.max(v + 3, 0), 6) / 6, ACT = [v => v, v => (v > 0 ? v : 0), swish];
  const plain = H => {
    const K = {};
    for (let a = 0; a < 3; a++) {
      const f = ACT[a];
      K['pw' + a] = (i, n, ic, w, b, o, big, small) => {
        i >>= 2; w >>= 2; b >>= 2; o >>= 2; const acc = new Float64Array(16);
        for (; n > 0; n--, i += ic) for (let r = 0, wq = w, bq = b; r < big + small; r++) { const m = r < big ? 16 : 8; for (let k = 0; k < m; k++) acc[k] = H[bq + k]; for (let c = 0; c < ic; c++, wq += m) { const v = H[i + c]; if (v !== 0) for (let k = 0; k < m; k++) acc[k] += v * H[wq + k]; } for (let k = 0; k < m; k++) H[o++] = f(acc[k]); bq += m; }
      };
      K['dw' + a] = (i, w, b, o, iw, ih, ps, ow, oh, k, s, pad) => {
        i >>= 2; w >>= 2; b >>= 2; o >>= 2; const c = ps >> 2;
        for (let oy = 0; oy < oh; oy++) for (let ox = 0; ox < ow; ox++) {
          const y = oy * s - pad, x = ox * s - pad, y0 = Math.max(-y, 0), y1 = Math.min(k, ih - y), x0 = Math.max(-x, 0), x1 = Math.min(k, iw - x);
          for (let ch = 0; ch < c; ch++) { let v = H[b + ch]; for (let ky = y0; ky < y1; ky++) for (let kx = x0; kx < x1; kx++) v += H[i + ((y + ky) * iw + x + kx) * c + ch] * H[w + (ky * k + kx) * c + ch]; H[o++] = f(v); }
        }
      };
    }
    K.add = (a, b, o, n) => { a >>= 2; b >>= 2; o >>= 2; for (n *= 4; n > 0; n--) H[o++] = H[a++] + H[b++]; };
    K.by = (a, r, o, n, ps) => { a >>= 2; r >>= 2; o >>= 2; for (const c = ps >> 2; n > 0; n--) for (let k = 0; k < c; k++) H[o++] = H[a++] * H[r + k]; };
    K.sum = (i, n, ps, o) => { i >>= 2; o >>= 2; const c = ps >> 2; for (let k = 0; k < c; k++) { let v = 0; for (let p = 0, q = i + k; p < n; p++, q += c) v += H[q]; H[o + k] = v; } };
    K.mix = (a, b, o, w, ps) => { a >>= 2; b >>= 2; o >>= 2; const c = ps >> 2; for (let x = 0; x < 2 * w; x++) { const n = (x >> 1) * c, d = Math.min(Math.max((x >> 1) + ((x & 1) << 1) - 1, 0), w - 1) * c; for (let k = 0; k < c; k++) H[o++] = .5625 * H[a + n + k] + .1875 * (H[a + d + k] + H[b + n + k]) + .0625 * H[b + d + k]; } };
    return K;
  };
  function build(slow) {
    const mem = new WebAssembly.Memory({ initial: 256 }), H = new Float32Array(mem.buffer); let K = null;
    if (!slow) try { K = new WebAssembly.Instance(new WebAssembly.Module(kernels()), { m: { m: mem } }).exports; } catch (e) { K = null; }
    const fast = !!K; K = K || plain(H);
    const s = atob(FM._personModel); let at = 0, end = 16;
    const half = () => { const h = s.charCodeAt(at) | s.charCodeAt(at + 1) << 8, e = h >> 10 & 31, m = h & 1023; at += 2; return (h & 32768 ? -1 : 1) * (e ? Math.pow(2, e - 15) * (1 + m * HALF) : m * Math.pow(2, -24)); };
    const room = n => { const p = end; end += Math.ceil(n / 4) * 16; return p; };
    const read = n => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = half(); return o; };
    const table = (ic, oc) => {
      const w = read(ic * oc), b = read(oc), W = room(ic * oc), Q = room(oc), big = oc >> 4, small = oc >> 3 & 1; H.set(b, Q >> 2); let p = W >> 2;
      for (let r = 0, o = 0; r < big + small; r++) { const m = r < big ? 16 : 8; for (let c = 0; c < ic; c++) for (let k = 0; k < m; k++) H[p++] = w[(o + k) * ic + c]; o += m; }
      return { ic, oc, W, Q, big, small };
    };
    const own = (k, c) => { const w = read(k * k * c), b = read(c), W = room(w.length), Q = room(c); H.set(w, W >> 2); H.set(b, Q >> 2); return { k, c, W, Q }; };
    const L = [], se = (c, m) => [table(c, m), table(m, c)], up = (c, o) => ({ c1: table(c, o), g: se(o, o), c2: table(o, o), d: own(3, o) });
    const inv = (i, m, o, k, s2, act, sq) => ({ i, m, o, s: s2, act, a: table(i, m), d: own(k, m), se: sq ? se(m, sq) : null, b: table(m, o), add: s2 === 1 && i === o });
    const first = table(27, 16); L.push(inv(16, 16, 16, 3, 2, 1, 8), inv(16, 72, 24, 3, 2, 1, 0), inv(24, 88, 24, 3, 1, 1, 0), inv(24, 96, 32, 5, 2, 2, 24), inv(32, 128, 32, 5, 1, 2, 32), inv(32, 128, 32, 5, 1, 2, 32), inv(32, 96, 32, 5, 1, 2, 24), inv(32, 96, 32, 5, 1, 2, 24));
    const wide = table(32, 128), gate = table(32, 128), U1 = up(128, 24), U2 = up(24, 16), U3 = up(16, 16), last = read(2 * 2 * 16), lastB = read(1)[0];
    if (at !== s.length) throw new Error('the person model is ' + s.length + ' bytes, not ' + at);
    const n0 = N / 2, T = { pic: room(n0 * n0 * 27), A: room(n0 * n0 * 16), x: room(64 * 64 * 72 + 128 * 128 * 16), y: room(64 * 64 * 72 + 128 * 128 * 16), z: room(n0 * n0 * 24), B: room(64 * 64 * 16), C: room(32 * 32 * 24), r: room(128), q: room(128), g: room(128) };
    if (end > mem.buffer.byteLength) throw new Error('the person model wants ' + end + ' bytes');
    const run1 = (t, act, i, n, o) => K['pw' + act](i, n, t.ic, t.W, t.Q, o, t.big, t.small);
    const same = (n, k, s) => (Math.max((Math.ceil(n / s) - 1) * s + k - n, 0)) >> 1;
    const each = (d, act, i, n, s, o) => { const m = Math.ceil(n / s), p = same(n, d.k, s); K['dw' + act](i, d.W, d.Q, o, n, n, d.c * 4, m, m, d.k, s, p); return m; };
    const sig = (p, c) => { p >>= 2; for (let k = 0; k < c; k++) H[p + k] = 1 / (1 + Math.exp(-H[p + k])); };
    const mean = (i, n, c, o) => { K.sum(i, n * n, c * 4, o); o >>= 2; for (let k = 0, f = 1 / (n * n); k < c; k++) H[o + k] *= f; };
    const squeeze = (g, i, n, act) => { mean(i, n, g[0].ic, T.r); run1(g[0], act, T.r, 1, T.q); run1(g[1], 0, T.q, 1, T.g); sig(T.g, g[1].oc); };
    const twice = (i, n, c, o) => { const row = n * c * 4; for (let y = 0; y < 2 * n; y++) { const a = y >> 1, f = Math.min(Math.max(a + ((y & 1) << 1) - 1, 0), n - 1); K.mix(i + a * row, i + f * row, o + y * 2 * row, n, c * 4); } };
    const grow = (u, i, n, skip, o) => {
      const m = 2 * n, c = u.c1.oc, nn = m * m; twice(i, n, u.c1.ic, T.x); run1(u.c1, 0, T.x, nn, T.y); K.add(skip, T.y, T.x, nn * c / 4); squeeze(u.g, T.x, m, 1);
      K.by(skip, T.g, T.x, nn, c * 4); K.add(T.x, T.y, T.x, nn * c / 4); run1(u.c2, 1, T.x, nn, T.y); each(u.d, 1, T.y, m, 1, T.x); K.add(T.y, T.x, o, nn * c / 4);
    };
    const run = (pic, out) => {
      out = out || new Float32Array(N * N); let p = T.pic >> 2;
      for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) for (let ky = 0; ky < 3; ky++) { const q = ((y + ky) * N + x) * 3; if (y + ky >= N) { H.fill(0, p, p + 9); p += 9; continue; } for (let k = 0; k < 9; k++) H[p++] = x + (k / 3 | 0) < N ? pic[q + k] : 0; }
      run1(first, 2, T.pic, n0 * n0, T.A); let i = T.A, n = n0;
      L.forEach((l, k) => {
        run1(l.a, l.act, i, n * n, T.x); const m = each(l.d, l.act, T.x, n, l.s, T.y); if (l.se) { squeeze(l.se, T.y, m, 1); K.by(T.y, T.g, T.y, m * m, l.m * 4); }
        const o = k === 0 ? T.B : k === 1 || k === 2 ? T.C : T.z; run1(l.b, 0, T.y, m * m, l.add ? T.x : o); if (l.add) K.add(T.x, i, o, m * m * l.o / 4); i = o; n = m;
      });
      mean(T.z, 16, 32, T.r); run1(gate, 0, T.r, 1, T.g); sig(T.g, 128); run1(wide, 1, T.z, 256, T.y); K.by(T.y, T.g, T.z, 256, 512);
      grow(U1, T.z, 16, T.C, T.z); grow(U2, T.z, 32, T.B, T.z); grow(U3, T.z, 64, T.A, T.z);
      for (let y = 0, z = T.z >> 2; y < n0; y++) for (let x = 0; x < n0; x++, z += 16) for (let k = 0; k < 4; k++) { let v = lastB; for (let c = 0; c < 16; c++) v += H[z + c] * last[k * 16 + c]; out[(2 * y + (k >> 1)) * N + 2 * x + (k & 1)] = 1 / (1 + Math.exp(-v)); }
      return out;
    };
    return { run, fast, bytes: end };
  }
  let ready = null, slowly = null;
  const person = slow => slow ? slowly || (slowly = build(true)) : ready || (ready = build(false));

  FM.cutout = { N, person, rest() { ready = slowly = null; }, _kernels: kernels };
})();
(function () {
  'use strict';
  const FM = window.FM, C = FM.cutout, N = C.N, G = 128, GG = G * G, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let small = null, sg = null; const pic = new Float32Array(N * N * 3), one = new Float32Array(N * N);
  const unbox = (b, q) => (q === 1 ? [b[1], 1 - b[2], b[3], 1 - b[0]] : q === 2 ? [1 - b[2], 1 - b[3], 1 - b[0], 1 - b[1]] : q === 3 ? [1 - b[3], b[0], 1 - b[1], b[2]] : b);
  const unturn = (m, q) => { if (!q) return m; const o = new Float32Array(N * N); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++) o[i++] = m[q === 1 ? x * N + N - 1 - y : q === 2 ? (N - 1 - y) * N + N - 1 - x : (N - 1 - x) * N + y]; return o; };
  function take(src, sw, sh, u, q) {
    const b = unbox(u, q);
    if (!small) { small = document.createElement('canvas'); small.width = small.height = N; sg = small.getContext('2d', { willReadFrequently: true }); }
    sg.globalCompositeOperation = 'copy'; sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'medium'; sg.drawImage(src, b[0] * sw, b[1] * sh, (b[2] - b[0]) * sw, (b[3] - b[1]) * sh, 0, 0, N, N);
    const d = sg.getImageData(0, 0, N, N).data; if (!q) for (let i = 0, k = 0; i < d.length; i += 4) { pic[k++] = d[i] / 255; pic[k++] = d[i + 1] / 255; pic[k++] = d[i + 2] / 255; }
    else for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (q === 1 ? (N - 1 - x) * N + y : q === 2 ? (N - 1 - y) * N + N - 1 - x : x * N + N - 1 - y) * 4; pic[k++] = d[i] / 255; pic[k++] = d[i + 1] / 255; pic[k++] = d[i + 2] / 255; }
    return pic;
  }
  function boxOf(m) {
    let x0 = N, y0 = N, x1 = -1, y1 = -1, n = 0;
    for (let y = 1; y < N - 1; y++) for (let x = 1, i = y * N + 1; x < N - 1; x++, i++) {
      if (m[i] <= .5) continue; let c = 0; for (let k = -1; k < 2; k++) c += (m[i + k - N] > .5) + (m[i + k] > .5) + (m[i + k + N] > .5);
      if (c < 6) continue; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return n < 24 ? null : [(x0 - 1) / N, (y0 - 1) / N, (x1 + 2) / N, (y1 + 2) / N];
  }
  const STEP = 32, LEAST = .2, ROOM = .14;
  function piece(b, w, h, room) {
    const L = Math.max(w, h), q = L / STEP, x0 = b[0] * w, y0 = b[1] * h, x1 = b[2] * w, y1 = b[3] * h, s = Math.max(Math.max(x1 - x0, y1 - y0) * (1 + 2 * room), LEAST * L);
    const side = (a, z, n) => { if (s >= n) return [0, n]; const m = clamp((a + z) / 2 - s / 2, 0, n - s); return [Math.max(0, Math.floor(m / q) * q), Math.min(n, Math.ceil((m + s) / q) * q)]; }, X = side(x0, x1, w), Y = side(y0, y1, h);
    return [X[0] / w, Y[0] / h, X[1] / w, Y[1] / h];
  }
  function hint(m) {
    const k = 17, col = new Float32Array(N); let best = .008 * k * k, at = null;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) { col[x] += m[y * N + x]; if (y >= k) col[x] -= m[(y - k) * N + x]; }
      if (y >= k - 1) for (let x = 0, t = 0; x < N; x++) { t += col[x]; if (x >= k) t -= col[x - k]; if (x >= k - 1 && t > best) { best = t; at = [(x - 7.5) / N, (y - 7.5) / N]; } }
    }
    return at;
  }
  function sides(m, b) {
    const on = k => { let n = 0; for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) if (m[k === 0 ? i * N + j : k === 1 ? j * N + i : k === 2 ? i * N + N - 1 - j : (N - 1 - j) * N + i] > .5) { n++; break; } return n > 6; };
    return [b[0] > 1e-4 && on(0), b[1] > 1e-4 && on(1), b[2] < 1 - 1e-4 && on(2), b[3] < 1 - 1e-4 && on(3)];
  }
  const inPicture = (k, b) => k && [b[0] + k[0] * (b[2] - b[0]), b[1] + k[1] * (b[3] - b[1]), b[0] + k[2] * (b[2] - b[0]), b[1] + k[3] * (b[3] - b[1])];
  function sure(m) {
    const up = new Uint16Array(N).fill(2); let n = 0, s = 0;
    for (let y = 0; y < N + 2; y++) {
      for (let x = 0; x < N; x++) up[x] = y >= N || m[y * N + x] > .5 ? up[x] + 1 : 0; if (y < 2) continue;
      for (let x = 0, k = 2, i = (y - 2) * N - 2; x < N + 2; x++) { k = x >= N || up[x] > 4 ? k + 1 : 0; if (x > 1 && k > 4) { n++; s += m[i + x]; } }
    }
    return n < 24 ? 0 : s / n;
  }
  const FAINT = .85, SURE = .95;
  function find(ask, w, h) {
    const L = Math.max(w, h), s = Math.min(w, h); let b = null, m = null, asked = 0, got = null;
    const look = q => { m = ask(b = q); asked++; const k = inPicture(boxOf(m), q); return k && { b: q, m: Float32Array.from(m), k, s: sure(m) }; }, better = g => !!g && (!got || g.s >= SURE || g.s >= got.s - .03) && !!(got = g);
    better(look([0, 0, 1, 1])); let who = got && got.k; const whole = !!who;
    if (!who) {
      const at = hint(m); if (at) { const side = (v, n) => { const l = Math.min(n, L / 2), a = clamp(v * n - l / 2, 0, n - l); return [a / n, (a + l) / n]; }, X = side(at[0], w), Y = side(at[1], h); if (better(look([X[0], Y[0], X[1], Y[1]]))) who = got.k; }
    }
    if (!who && L > s * 1.2) {
      const n = Math.ceil((L / s - 1) / .6 - 1e-6) + 1;
      for (let i = 0; i < n; i++) { const o = (L - s) * i / (n - 1) / L, g = look(w > h ? [o, 0, o + s / L, 1] : [0, o, 1, o + s / L]), k = g && g.k; if (g) { better(g); who = who ? [Math.min(who[0], k[0]), Math.min(who[1], k[1]), Math.max(who[2], k[2]), Math.max(who[3], k[3])] : k; } }
    }
    if (!who) return null;
    const p = piece(who, w, h, ROOM); if (!whole || p[2] - p[0] <= .8 || p[3] - p[1] <= .8) better(look(p));
    for (let t = 0; t < 2; t++) {
      const q = got.b, out = sides(got.m, q); if (!out.some(Boolean)) break; const gw = (q[2] - q[0]) / 2, gh = (q[3] - q[1]) / 2;
      if (!better(look(piece([Math.max(0, q[0] - gw * out[0]), Math.max(0, q[1] - gh * out[1]), Math.min(1, q[2] + gw * out[2]), Math.min(1, q[3] + gh * out[3])], w, h, 0)))) break;
    }
    return got.s < FAINT ? null : { b: got.b, m: got.m, s: got.s, asked, last: got.b === b };
  }
  const sums = new Float64Array(G);
  const tmp = new Float32Array(GG * 9);
  function mean(a, k, r) {
    for (let c = 0; c < k; c++) {
      for (let y = 0; y < G; y++) { let s = 0, n = 0, i = y * G * k + c; const o = y * G; for (let x = 0; x < r; x++) { s += a[i + x * k]; n++; } for (let x = 0; x < G; x++) { if (x + r < G) { s += a[i + (x + r) * k]; n++; } if (x - r > 0) { s -= a[i + (x - r - 1) * k]; n--; } tmp[o + x] = s / n; } }
      sums.fill(0); let n = 0; for (let y = 0; y < r; y++) { n++; for (let x = 0; x < G; x++) sums[x] += tmp[y * G + x]; }
      for (let y = 0; y < G; y++) {
        const add = y + r < G ? (y + r) * G : -1, off = y - r > 0 ? (y - r - 1) * G : -1; if (add >= 0) n++; if (off >= 0) n--; const f = 1 / n;
        for (let x = 0, o = y * G * k + c; x < G; x++, o += k) { let s = sums[x]; if (add >= 0) s += tmp[add + x]; if (off >= 0) s -= tmp[off + x]; sums[x] = s; a[o] = s * f; }
      }
    }
    return a;
  }
  const halve = (a, k, o) => { for (let y = 0, p = 0; y < G; y++) for (let x = 0; x < G; x++) { const i = (y * 2 * N + x * 2) * k; for (let c = 0; c < k; c++) o[p++] = (a[i + c] + a[i + k + c] + a[i + N * k + c] + a[i + (N + 1) * k + c]) / 4; } return o; };
  const M9 = new Float32Array(GG * 9), M4 = new Float32Array(GG * 4), M1 = new Float32Array(GG);
  function curve(soft) { const w = .3 + .2 * Math.min(1, soft * 5); return { lo: .5 - w, wide: 2 * w }; }
  function maps(I, p, o) {
    const T = new Float32Array(GG * 12), r = 5, eps = Math.pow(10, -2.5 - 2.5 * o.detail), q = M9;
    for (let i = 0, a = 0, k = 0; i < GG; i++, a += 3, k += 9) { const x = I[a], y = I[a + 1], z = I[a + 2]; q[k] = x * x; q[k + 1] = x * y; q[k + 2] = x * z; q[k + 3] = y * y; q[k + 4] = y * z; q[k + 5] = z * z; q[k + 6] = x * p[i]; q[k + 7] = y * p[i]; q[k + 8] = z * p[i]; }
    for (let i = 0, a = 0, k = 0; i < GG; i++, a += 3, k += 4) { M4[k] = I[a]; M4[k + 1] = I[a + 1]; M4[k + 2] = I[a + 2]; M4[k + 3] = p[i]; }
    mean(q, 9, r); mean(M4, 4, r);
    for (let i = 0, k = 0, g = 0; i < GG; i++, k += 9, g += 4) {
      const x = M4[g], y = M4[g + 1], z = M4[g + 2], m = M4[g + 3], a = q[k] - x * x + eps, b = q[k + 1] - x * y, c = q[k + 2] - x * z, d = q[k + 3] - y * y + eps, e = q[k + 4] - y * z, f = q[k + 5] - z * z + eps, u = q[k + 6] - x * m, v = q[k + 7] - y * m, w = q[k + 8] - z * m;
      const A = d * f - e * e, B = c * e - b * f, D = b * e - c * d, t = 1 / (a * A + b * B + c * D), E = a * f - c * c, F = b * c - a * e, H = a * d - b * b, ax = (A * u + B * v + D * w) * t, ay = (B * u + E * v + F * w) * t, az = (D * u + F * v + H * w) * t;
      M4[g] = ax; M4[g + 1] = ay; M4[g + 2] = az; M4[g + 3] = m - ax * x - ay * y - az * z;
    }
    mean(M4, 4, r); T.set(M4, 0);
    const cv = curve(o.soft); for (let i = 0, a = 0, k = 0; i < GG; i++, a += 3, k += 4) M1[i] = clamp((M4[k] * I[a] + M4[k + 1] * I[a + 1] + M4[k + 2] * I[a + 2] + M4[k + 3] - cv.lo) / cv.wide, 0, 1);
    const sure = i => { const s = o.keep ? 1 - M1[i] : M1[i]; return clamp((s - .85) / .15, 0, 1) + 1e-6; }, near = new Float32Array(GG * 4);
    for (let i = 0, a = 0, k = 0; i < GG; i++, a += 3, k += 4) { const w = sure(i); near[k] = I[a] * w; near[k + 1] = I[a + 1] * w; near[k + 2] = I[a + 2] * w; near[k + 3] = w; }
    const far = mean(new Float32Array(near), 4, 14); mean(near, 4, 3);
    for (let i = 0, k = 0, t = GG * 4; i < GG; i++, k += 4, t += 4) { const s = near[k + 3], z = far[k + 3], w = clamp(s * 50 - .2, 0, 1); for (let c = 0; c < 3; c++) T[t + c] = near[k + c] / s * w + far[k + c] / z * (1 - w); }
    const g = o.grow * 5, S = new Float32Array(M1);
    if (g) { const R = Math.ceil(Math.abs(g)) + 1, W = 2 * R + 1, d = Math.abs(g) / W, at = (1 - d) * (1 - d) / 2, cutAt = g > 0 ? at : 1 - at, up = W / (1 - d); mean(S, 1, R); mean(S, 1, R); for (let i = 0; i < GG; i++) S[i] = clamp((S[i] - cutAt) * up + .5, 0, 1); }
    for (let i = 0, t = GG * 8; i < GG; i++, t += 4) T[t] = S[i];
    if (o.soft > .2) { if (g > 0) for (let i = 0; i < GG; i++) S[i] = Math.max(S[i], M1[i]); else if (g < 0) for (let i = 0; i < GG; i++) S[i] = Math.min(S[i], M1[i]); const R = Math.max(1, Math.round((o.soft - .2) / .8 * 8)); mean(S, 1, R); mean(S, 1, R); }
    for (let i = 0, t = GG * 8 + 1; i < GG; i++, t += 4) T[t] = S[i];
    return T;
  }
  const BODY = ['vec4 fmCellAt(vec2 g, float row){ vec2 q = clamp(g, vec2(0.0), vec2(127.0)), i = min(floor(q), vec2(126.0)), f = q - i; i.y += row * 128.0;',
    '  return mix(mix(fmTab(i), fmTab(i + vec2(1.0, 0.0)), f.x), mix(fmTab(i + vec2(0.0, 1.0)), fmTab(i + vec2(1.0)), f.x), f.y); }',
    'vec4 fmPix(vec2 s){',
    '  vec4 o = fmSrc(s); vec3 c = fmPlain(o); vec2 g = (s - u_box.xy) / (u_box.zw - u_box.xy) * 128.0 - 0.5; float a = 0.0; vec3 near = c;',
    '  vec2 e = min((s - u_box.xy) * full, (u_box.zw - s) * full) / u_rim; float in1 = clamp(min(u_open.x > 0.5 && g.x < 64.0 || u_open.z > 0.5 && g.x >= 64.0 ? 1.0 : e.x, u_open.y > 0.5 && g.y < 64.0 || u_open.w > 0.5 && g.y >= 64.0 ? 1.0 : e.y), 0.0, 1.0);',
    '  if (u_none < 0.5 && in1 > 0.0) {',
    '    vec4 m = fmCellAt(g, 0.0), w = fmCellAt(g, 2.0); near = fmCellAt(g, 1.0).rgb; a = clamp((dot(m.rgb, c) + m.a - u_lo) / u_wide, 0.0, 1.0);',
    '    if (u_grow > 0.0) a = max(a, w.r); else if (u_grow < 0.0) a = min(a, w.r); a = mix(a, w.g, u_soft) * in1;',
    '  }',
    '  if (u_keep > 0.5) a = 1.0 - a;',
    '  c = mix(c, near, u_clean * clamp((1.0 - a) * 1.5, 0.0, 1.0)); a = a + (1.0 - a) * u_left; a *= o.a; return vec4(c * a, a);',
    '}'].join('\n');
  function pass(f, T, o, W, H) {
    const cv = curve(o.soft), b = f ? f.b : [0, 0, 1, 1];
    return [{ body: BODY, three: 1, tab: { w: G, h: G * 3, data: T }, u: { box: b, rim: Math.max(1, Math.min((b[2] - b[0]) * W, (b[3] - b[1]) * H) / G * 2), open: [b[0] <= 1e-4 ? 1 : 0, b[1] <= 1e-4 ? 1 : 0, b[2] >= 1 - 1e-4 ? 1 : 0, b[3] >= 1 - 1e-4 ? 1 : 0], none: f ? 0 : 1,
      lo: cv.lo, wide: cv.wide, grow: Math.sign(o.grow), soft: clamp(o.soft * 5 - 1, 0, 1), keep: o.keep ? 1 : 0, clean: o.left > 0 ? 0 : o.clean, left: o.left } }];
  }
  function loop(d, W, H, ps) {
    const u = ps.u, T = ps.tab.data, b = u.box, bw = b[2] - b[0], bh = b[3] - b[1], R = new Float64Array(12);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      if (!d[i + 3]) continue; const sx = (x + .5) / W, sy = (y + .5) / H, gx = (sx - b[0]) / bw * G - .5, gy = (sy - b[1]) / bh * G - .5, r = d[i] / 255, g = d[i + 1] / 255, l = d[i + 2] / 255; let a = 0, nr = r, ng = g, nl = l;
      const ex = (gx < 64 ? u.open[0] : u.open[2]) > .5 ? 1 : Math.min(sx - b[0], b[2] - sx) * W / u.rim, ey = (gy < 64 ? u.open[1] : u.open[3]) > .5 ? 1 : Math.min(sy - b[1], b[3] - sy) * H / u.rim, in1 = clamp(Math.min(ex, ey), 0, 1);
      if (!u.none && in1 > 0) {
        const cx = clamp(gx, 0, G - 1), cy = clamp(gy, 0, G - 1), ix = Math.min(Math.floor(cx), G - 2), iy = Math.min(Math.floor(cy), G - 2), fx = cx - ix, fy = cy - iy, w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, p = (iy * G + ix) * 4;
        for (let k = 0; k < 10; k++) { const q = p + (k >> 2) * GG * 4 + (k & 3); R[k] = T[q] * w0 + T[q + 4] * w1 + T[q + G * 4] * w2 + T[q + G * 4 + 4] * w3; }
        a = clamp((R[0] * r + R[1] * g + R[2] * l + R[3] - u.lo) / u.wide, 0, 1); nr = R[4]; ng = R[5]; nl = R[6]; if (u.grow > 0) a = Math.max(a, R[8]); else if (u.grow < 0) a = Math.min(a, R[8]); a = (a + (R[9] - a) * u.soft) * in1;
      }
      if (u.keep) a = 1 - a; const k = u.clean * clamp((1 - a) * 1.5, 0, 1); a += (1 - a) * u.left;
      d[i] = (r + (nr - r) * k) * 255 + .5; d[i + 1] = (g + (ng - g) * k) * 255 + .5; d[i + 2] = (l + (nl - l) * k) * 255 + .5; d[i + 3] = d[i + 3] * a + .5;
    }
    return d;
  }
  const SEEN = 24, SHEETS = 6, SHEET_PX = 8400000, LIVE = 28, seen = [], sheets = []; let use = 0, plate = null, asks = 0;
  const now = () => performance.now(), latest = (a, f) => { let q = null; for (const x of a) if (f(x) && (!q || x.use > q.use)) q = x; return q; }, oldest = (a, f) => { let j = -1; for (let i = 0; i < a.length; i++) if (f(a[i]) && (j < 0 || a[i].use < a[j].use)) j = i; return j; };
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  function answer(src, sw, sh, o) {
    const turn = o.turn || 0; let e = latest(seen, x => x.tok === o.tok && x.turn === turn && (o.live || !x.quick)); if (e) { e.use = ++use; return e; }
    const P = C.person(), size = q => (q % 2 ? [sh, sw] : [sw, sh]), ask = q => b => { asks++; return P.run(take(src, sw, sh, b, q), one); }, last = o.live ? latest(seen, x => x.who === o.who && x.b && x.turn === turn) : null; let f = null, quick = false, q = 0;
    if (last) {
      const u = last.u, m = ask(q = last.q)(u), k = inPicture(boxOf(m), u); if (k && !sides(m, u).some(Boolean) && area(piece(k, ...size(q), ROOM)) > .6 * area(u)) { const s = sure(m); if (s >= FAINT) { f = { b: u, m, s, last: true }; quick = true; } }
    }
    if (!f) { f = find(ask(q = 0), sw, sh); if (turn) { const g = find(ask(turn), ...size(turn)); if (g && (!f || g.s > f.s)) { f = g; q = turn; } else if (f) f.last = false; } }
    if (f && (q || !f.last)) take(src, sw, sh, unbox(f.b, q));
    e = { tok: o.tok, who: o.who, turn, quick, s: f ? f.s : 0, q, u: f ? f.b : null, b: f ? unbox(f.b, q) : null, I: f ? halve(pic, 3, new Float32Array(GG * 3)) : null, p: f ? halve(unturn(f.m, q), 1, new Float32Array(GG)) : null, use: ++use, T: null, To: '' };
    seen.push(e); if (seen.length > SEEN) seen.splice(oldest(seen, x => x !== e), 1);
    return e;
  }
  function surely(src, o) { const sw = src.videoWidth || src.naturalWidth || src.width || 0, sh = src.videoHeight || src.naturalHeight || src.height || 0; return sw > 0 && sh > 0 && answer(src, sw, sh, { tok: o.tok, who: o.who, turn: o.turn }).s >= SURE; }
  function sees(src, o) {
    if (!surely(src, o)) return false; const q = o.part; if (!q) return true;
    const e = answer(src, src.videoWidth || src.naturalWidth || src.width, src.videoHeight || src.naturalHeight || src.height, { tok: o.tok, who: o.who, turn: o.turn }), b = e.b; let k = 0; if (!b) return false;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const u = b[0] + (x + .5) / G * (b[2] - b[0]), v = b[1] + (y + .5) / G * (b[3] - b[1]); if (u >= q[0] && u < q[2] && v >= q[1] && v < q[3] && e.p[y * G + x] > .5) k++; }
    return k >= 24;
  }
  function sheet(W, H, not) {
    let n = 0, x = null; for (const q of sheets) n += q.cv.width * q.cv.height;
    while (sheets.length && (n + W * H > SHEET_PX || sheets.length >= SHEETS)) { const j = oldest(sheets, q => q.cv !== not); if (j < 0) break; const old = sheets.splice(j, 1)[0]; n -= old.cv.width * old.cv.height; if (!x) x = old.cv; else old.cv.width = old.cv.height = 0; }
    x = x || document.createElement('canvas'); if (x.width !== W || x.height !== H) { x.width = W; x.height = H; } return x;
  }
  function cut(src, w, h, o) {
    const sw = src.videoWidth || src.naturalWidth || src.width || 0, sh = src.videoHeight || src.naturalHeight || src.height || 0; if (!(sw > 0 && sh > 0 && w > 0 && h > 0)) return null;
    const q = Math.max(1, Math.ceil(Math.min(1, o.k || 1, Math.max(sw / w, sh / h)) * 8 - 1e-6)) / 8, W = Math.max(1, Math.round(w * q)), H = Math.max(1, Math.round(h * q)), how = [o.keep, o.detail, o.grow, o.soft, o.clean, o.left, W, H, o.turn || 0].join();
    let s = latest(sheets, x => x.tok === o.tok && x.how === how && (o.live || !x.quick)); if (s) { s.use = ++use; return s.cv; }
    if (o.live && (s = latest(sheets, x => x.who === o.who && x.how === how)) && now() - s.at < Math.max(LIVE, 2 * s.ms)) { s.use = ++use; return s.cv; }
    const t0 = now(), e = answer(src, sw, sh, o), line = [o.keep, o.detail, o.grow, o.soft].join();
    if (e.b && e.To !== line) { e.T = maps(e.I, e.p, o); e.To = line; }
    const P = pass(e.b ? e : null, e.T || NONE, o, W, H); if (!plate) plate = document.createElement('canvas'); if (plate.width !== W || plate.height !== H) { plate.width = W; plate.height = H; }
    const g = plate.getContext('2d'); g.globalCompositeOperation = 'copy'; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
    const cv = sheet(W, H, src), c = cv.getContext('2d'), chip = FM.glFx && FM.glFx.run ? FM.glFx.run(plate, W, H, P, true) : null; c.globalCompositeOperation = 'copy';
    if (chip) c.drawImage(chip, 0, 0); else { const im = g.getImageData(0, 0, W, H); loop(im.data, W, H, P[0]); c.putImageData(im, 0, 0); }
    cv._fmGen = o.gen(); sheets.push({ cv, tok: o.tok, who: o.who, how, quick: e.quick, use: ++use, at: now(), ms: now() - t0 });
    return cv;
  }
  const NONE = new Float32Array(GG * 12);
  function release() { seen.length = 0; sheets.forEach(x => { x.cv.width = x.cv.height = 0; }); sheets.length = 0; if (plate) plate.width = plate.height = 0; if (small) { small.width = small.height = 0; small = null; } if (C.rest) C.rest(); }

  Object.assign(C, { G, find, maps, pass, loop, cut, sees, release, _sure: sure, _take: take, _boxOf: boxOf, _piece: piece, _halve: halve, _mean: mean, _hint: hint, _state: () => ({ seen: seen.length, sheets: sheets.length, asks }) });
})();
