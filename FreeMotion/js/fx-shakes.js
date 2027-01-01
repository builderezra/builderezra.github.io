(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  if (!FM._jolt || !FM.EFFECTS) return;
  const TAU = Math.PI * 2, RAD = Math.PI / 180, WIND = 0.14;
  const cl = (v, a, b) => v < a ? a : (v > b ? b : v), lerp = (a, b, f) => a + (b - a) * f;
  const smooth = v => { v = cl(v, 0, 1); return v * v * (3 - 2 * v); };
  function hash(a, b, c) {
    let n = Math.imul(a | 0, 0x9E3779B1) ^ Math.imul((b | 0) + 1, 0x85EBCA77) ^ Math.imul((c | 0) + 1, 0xC2B2AE3D);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function noise(seed, ch, u) {
    u += hash(seed, ch, 771) * 64;
    const i = Math.floor(u), f = u - i, s = f * f * f * (f * (f * 6 - 15) + 10);
    return 2 * lerp((hash(seed, ch, i) * 2 - 1) * f, (hash(seed, ch, i + 1) * 2 - 1) * (f - 1), s);
  }
  const rough = (seed, ch, u) => (0.75 * noise(seed, ch, u) + 0.5 * noise(seed, ch + 1, u * 1.83)) / 0.85;
  const zero = () => ({ x: 0, y: 0, r: 0, z: 0 });
  function blow(p, u, k, i, n, w, len, end, out) {
    if (u < -WIND || u > Math.max(len * 2.2, end)) return;
    const A = p.strength / 100 * k, tau = len / 3, a = (p.angle + (p.way === 1 ? 180 * (i & 1) : p.way === 2 ? 360 * hash(p.seed, 5, i) : 0)) * RAD, cx = Math.cos(a), cy = Math.sin(a);
    const side = hash(p.seed, 6, i) < 0.5 ? -1 : 1, up = p.windup / 100 * 0.22 * A; let main = 0, across = 0;
    if (u < 0) main = -up * smooth(1 + u / WIND);
    else {
      const last = 1 - smooth((u / len - 1.4) / 0.8);
      if (last > 0) {
        const s = TAU * p.speed, e = Math.exp(-u / tau) * last, pk = Math.atan(s * tau) / s, norm = Math.exp(-pk / tau) * Math.sin(s * pk), q = TAU * n;
        main = A * e * Math.sin(q) / norm - up * Math.exp(-u / 0.022); across = 0.3 * side * A * e * Math.sin(1.31 * q) / norm;
        out.r += p.twist * k * side * Math.exp(-u / (tau * 1.2)) * last * Math.sin(0.83 * q) / norm;
        out.z += p.punch / 100 * k * (1 - Math.exp(-u / 0.011)) * Math.exp(-u / (len * 0.42)) * last * 1.12;
      }
      if (p.rumble > 0) {
        const R = p.rumble / 100, d = p.seed + (i % 997) * 17, fast = 0.6 * Math.min(1, u / 0.02) * Math.exp(-u / (tau * 0.8)) * last;
        const slow = 0.75 * smooth(u / 0.12) * Math.pow(1 - cl((u - len / 2) / Math.max(0.05, end - len / 2), 0, 1), 1.5);
        out.x += R * A * (fast * noise(d, 11, u * 19) + slow * rough(d, 13, w)); out.y += R * A * (fast * noise(d, 12, u * 19) + slow * rough(d, 15, w));
        out.r += R * p.twist * k * 0.5 * slow * rough(d, 17, w * 0.9);
      }
    }
    out.x += cx * main - cy * across; out.y += cy * main + cx * across;
  }
  function struck(p, c, hard) {
    const o = zero(); p.blows.forEach(b => blow(p, c - b.at, hard(b.i), b.i, p.bounces(b.at, c), p.trembles(b.at, c), b.len, b.end, o)); return o;
  }
  const impact = (p, c) => struck(p, c, () => 1), beat = (p, c) => struck(p, c, i => (i & 3) === 0 ? 1 : 1 - 0.6 * p.accent / 100);
  function heard(c, count, at, long, len) {
    const L = []; let i = Math.floor(count(c + WIND + 0.1)), a = at(i, c), next = at(i + 1, c);
    for (; c - a < 0.1 + Math.max(2.2 * long, next - a); next = a, a = at(--i, a)) L.push({ at: a, i: i, len: len(a), end: next - a });
    return L;
  }
  const HF = [0.31, 0.73, 1.61, 4.3, 8.1], HA = [1, 0.62, 0.34, 0.105, 0.06];
  function held(p, ch, w) {
    let s = 0;
    for (let j = 0; j < 5; j++) { const a = j > 2 ? HA[j] * p.tremble / 50 : HA[j]; if (a) s += a * noise(p.seed + j * 31, ch, w * HF[j] * (0.92 + 0.16 * hash(p.seed, ch * 7 + j, 3))); }
    return s / 0.86;
  }
  function handheld(p, c) {
    const A = p.amount / 100, w = p.walked(c), o = { x: A * held(p, 21, w), y: 0.8 * A * held(p, 22, w), r: p.lean * held(p, 23, w), z: p.breath / 100 * (0.5 + 0.5 * cl(held(p, 24, w * 0.6), -1, 1)) };
    if (p.walk > 0) {
      const ph = w * 1.85, i = Math.floor(ph), f = ph - i, st = 0.78 + 0.44 * hash(p.seed, 25, i), sn = 0.78 + 0.44 * hash(p.seed, 25, i + 1), k = p.walk / 100 * A;
      const dip = Math.exp(-f / 0.13) * st * (1 - Math.exp(-f / 0.02)) + 0.5 * (1 - Math.sin(Math.PI * f)) * lerp(st, sn, f);
      o.y += 1.5 * k * (dip - 0.35); o.x += 1.1 * k * Math.sin(Math.PI * ph); o.r += p.walk / 100 * 0.8 * p.lean * Math.sin(Math.PI * ph + 0.5);
    }
    return o;
  }
  const grown = (p, t) => t < 0 ? 0 : (p.grow > 0 ? smooth(t / p.grow) : 1) * (p.last > 0 ? 1 - smooth((t - p.last) / Math.max(0.05, p.die)) : 1);
  function rumble(p, c) {
    const o = zero(), t = c - p.from, A = p.strength / 100; let e = grown(p, t); if (!(e > 0)) return o;
    const s = cl(0.5 + 1.1 * noise(p.seed, 31, t * 0.9) + 0.35 * noise(p.seed, 32, t * 2.3), 0, 1), q = p.bounces(p.from, c); e *= 1 - p.swell / 100 * 0.85 * (1 - s);
    o.y = A * e * (rough(p.seed, 33, q) + 0.55 * noise(p.seed, 43, t * 1.4)); o.x = A * e * (0.55 * rough(p.seed, 35, q) + 0.6 * noise(p.seed, 44, t * 1.1));
    o.r = p.twist * e * (0.5 * rough(p.seed, 37, q) + 0.8 * noise(p.seed, 45, t * 0.9)); o.z = 0.12 * A * e;
    if (p.jolts > 0) {
      const J = { strength: p.strength * 1.5 * p.jolts / 100, angle: 90, speed: 6.5, twist: p.twist * 0.9 * p.jolts / 100, punch: 0, rumble: 0, windup: 0, way: 2, seed: p.seed + 400 }, ev = 0.62, n = Math.floor(t / ev);
      for (let i = Math.max(0, n - 2); i <= n; i++) if (hash(p.seed, 46, i) < 0.72) { const u = t - i * ev - 0.5 * ev * hash(p.seed, 47, i); if (u >= 0) blow(J, u, e * (0.5 + 0.5 * hash(p.seed, 48, i)), i, 6.5 * u, 0, 0.42, 0, o); }
    }
    return o;
  }
  const MOVES = { impactshake: impact, beatshake: beat, handheldshake: handheld, rumbleshake: rumble };
  const ROW = {};
  const EVERY = [0.5, 1, 2, 4], _beats = new Map();
  function read(type, p, layer, t, scene) {
    const P = {}, rows = ROW[type], val = (k, at) => { const r = rows[k]; let v = p[k] == null ? r.def : Number(FM.evalProp(p[k], at)); if (!isFinite(v)) v = r.def; return r.options ? Math.round(v) : cl(v, r.past ? -r.past : r.min, r.past || r.max); };
    Object.keys(rows).forEach(k => { P[k] = val(k, t); }); P.seed = Math.round(P.seed);
    const rate = (k, how) => { const f = how || (v => v), now = f(P[k]), sum = {}; if (!FM.isAnimated(p[k])) return (a, c) => now * (c - a); return (a, c) => { if (!(a in sum)) sum[a] = FM.integrateExact(p[k], a, t, u => f(val(k, u))); return sum[a] + now * (c - t); }; };
    if (type === 'handheldshake') { const go = rate('speed'), t0 = t - FM.fxLocalTime(layer, t); P.walked = c => go(t0, c); return P; }
    P.bounces = rate('speed'); if (rows.pace) P.trembles = rate('pace');
    const from = FM.hitFrom(layer, scene, p), bar = +(layer._clipStart != null ? layer._clipStart : layer.start) || 0;
    P.from = (P.base < 0 || (!P.delay && !FM.isAnimated(p.delay)) ? from : bar + P.base) + P.delay;
    const swings = at => FM.isAnimated(p.length) ? val('length', at) : P.length;
    if (type === 'beatshake') P.way = cl(P.way, 0, 2);
    if (type === 'beatshake' && !P.when) {
      const f = u => val('tempo', u) / 60 / EVERY[cl(P.on, 0, 3)], step = 1 / f(t), sum = FM.isAnimated(p.tempo) ? c => FM.integrateExact(p.tempo, P.from, c, f) : null, id = sum && JSON.stringify([p.tempo, P.on, P.from]);
      let known = sum && _beats.get(id); if (sum && !known) { if (_beats.size > 20) _beats.clear(); _beats.set(id, known = new Map()); }
      const find = (i, c) => { let lo = -Infinity, hi = Infinity; for (let n = 0; n < 24; n++) { const d = sum(c) - i; if (Math.abs(d) < 1e-7) break; if (d > 0) hi = c; else lo = c; c -= d / f(c); if (!(c > lo && c < hi)) c = (lo + hi) / 2; } return c; };
      P.blows = heard(t, sum || (c => (c - P.from) / step), sum ? (i, c) => { if (!known.has(i)) known.set(i, find(i, c)); return known.get(i); } : i => P.from + i * step, FM.isAnimated(p.length) ? rows.length.max : P.length, swings);
    }
    if (type === 'impactshake' || P.when) {
      const all = [], L = [], out = bar + +(layer._clipDuration != null ? layer._clipDuration : layer.duration);
      if (P.when) ((scene.project && scene.project.markers) || []).filter(m => m && !m.thumb && m.t >= from - 1e-6).map(m => m.t + P.delay).sort((a, b) => a - b).forEach(v => { if (!(v - all[all.length - 1] < 0.02)) all.push(v); });
      const add = (at, i, over) => { if (!(t - at > -0.5 && t - at < 20) || L.some(b => Math.abs(b.at - at) < 0.02)) return; const len = swings(at), end = over(len); if (t - at < 0.1 + Math.max(2.2 * len, end)) L.push({ at: at, i: i, len: len, end: end }); };
      if (type === 'impactshake') { const over = at => len => P.rumble > 0 ? len + val('rest', at) : 0; P.way = 0; if (P.when !== 1) add(P.from, 0, over(P.from)); all.forEach(at => add(at, Math.round(at * 1000) + 1, over(at))); }
      else all.forEach((at, i) => add(at, i, () => Math.min(1.5, i + 1 < all.length ? all[i + 1] - at : 1.5)));
      P.blows = L; P.none = P.when === 1 && !all.some(v => !(v >= out));
    }
    return P;
  }
  const still = q => Math.abs(q.x) < 1e-5 && Math.abs(q.y) < 1e-5 && Math.abs(q.r) < 1e-3 && Math.abs(q.z) < 1e-5;
  const _reach = new Map(), BIG = { strength: 1, amount: 1, twist: 1, lean: 1, walk: 1, tremble: 1, rumble: 1, jolts: 1 }, NOT = { blur: 1, delay: 1, base: 1, edges: 1 }, SIZES = [0.5, 0.7, 0.9, 1.2, 2];
  function reach(type, p, P, turned) {
    const k = Object.assign({}, P), rows = ROW[type];
    Object.keys(rows).forEach(q => {
      const v = p[q]; if (!FM.isAnimated(v) || !v.kf || !v.kf.length) return;
      k[q] = cl(BIG[q] ? Math.max.apply(null, v.kf.map(z => Math.abs(+z.v) || 0)) : (+v.kf[0].v || 0), rows[q].min, rows[q].max);
    });
    const id = type + (turned ? turned.map(v => '/' + v.toFixed(3)).join('') : '') + Object.keys(rows).map(q => NOT[q] ? '' : +(+k[q]).toFixed(4)).join('/'); let R = _reach.get(id); if (R) return R;
    const X = [], Y = [], C = [], D = [], look = (end, pace, set) => { const step = Math.max(1 / 32 / pace, end / 2400); for (let c = 0; c < end; c += step) { if (set) set(c); const q = MOVES[type](k, c), a = q.r * RAD, u = Math.cos(a), v = Math.sin(a), g = 1 / Math.max(0.05, 1 + q.z); X.push((q.x * u + q.y * v) * g); Y.push((q.y * u - q.x * v) * g); C.push(u * g); D.push(v * g); } };
    k.from = 0; k.bounces = (a, c) => k.speed * (c - a); k.trembles = (a, c) => k.pace * (c - a); k.walked = c => k.speed * c;
    if (type === 'impactshake') {
      const n = [0, 0], end = Math.max(k.length * 2.2, k.length + k.rest); for (let i = 0; i < 60 && n[0] + n[1] < (k.when ? 8 : 1); i++) { const s = hash(k.seed, 6, i) < 0.5 ? 0 : 1; if (n[s] > 3) continue; n[s]++; k.blows = [{ at: 0, i: i, len: k.length, end: k.length + k.rest }]; look(end, k.speed); }
    } else {
      const step = type === 'beatshake' ? 60 / k.tempo * EVERY[cl(k.on, 0, 3)] : 0;
      look(type === 'rumbleshake' && k.last > 0 ? k.last + k.die : 20, type === 'handheldshake' ? 2 * k.speed : k.speed / 2, step ? c => { k.blows = heard(c, v => v / step, i => i * step, k.length, () => k.length); } : null);
    }
    const E = D.map(Math.abs), kept = new Set(), most = (a, b, c, d, Z) => { let m = 0, far = -1e9; for (let i = 0; i < X.length; i++) { const v = a * X[i] + b * Y[i] + c * C[i] + d * Z[i]; if (v > far) { far = v; m = i; } } kept.add(m); };
    if (!turned) SIZES.forEach(x => SIZES.forEach(y => { most(1, 0, x, y, E); most(-1, 0, x, y, E); most(0, 1, x, y, E); most(0, -1, x, y, E); }));
    else for (let j = 0; j < 16; j++) {
      const c = Math.cos(Math.PI * j / 16), s = Math.sin(Math.PI * j / 16); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(w => {
        const x = w[0] * turned[0] / 2, y = w[1] * turned[1] / 2, u = c * x + s * y, v = c * y - s * x, m = u < 0 ? -1 : 1, n = v < 0 ? -1 : 1; most(-m * c, -m * s, m * u, m * v, D); most(n * s, -n * c, n * v, -n * u, D);
      });
    }
    R = Array.from(kept, i => [X[i], Y[i], C[i], D[i]]); if (_reach.size > 60) _reach.clear(); _reach.set(id, R); return R;
  }
  function lies(layer, t, scene, b) {
    const q = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: (b.x1 - b.x0) / 2, h: (b.y1 - b.y0) / 2, c: 1, s: 0 }, M = /^(image|video|shape)$/.test(layer.type) && FM._layerCTM ? FM._layerCTM(layer, t, scene) : null; if (!M) return q;
    const z = (layer.crop && FM.cropOf && FM.cropOf(layer, t)) || (FM.layerSize && FM.layerSize(layer)), a = Math.hypot(M.a, M.b), d = Math.hypot(M.c, M.d); if (!z || !(a > 0 && d > 0) || Math.abs(M.a * M.c + M.b * M.d) > 1e-3 * a * d || Math.abs(M.b) < 1e-3 * a) return q;
    return Object.assign(q, { w: a * z.w / 2, h: d * z.h / 2, c: M.a / a, s: M.b / a });
  }
  function closer(q, W, H, R) {
    const S = Math.min(W, H), c = Math.abs(q.c), s = Math.abs(q.s), bw = q.w * c + q.h * s, bh = q.w * s + q.h * c, span = r => cl((r - 0.75) / 0.25, 0, 1); if (!(q.w > 0) || !(q.h > 0)) return 1;
    const wide = span(2 * bw / W), high = span(2 * bh / H), kx = c * c * wide + s * s * high, ky = s * s * wide + c * c * high; if (!(kx > 0 || ky > 0)) return 1;
    const pin = (m, r, all) => m + cl(8 * r / all - 3, 0, 1) * ((Math.max(m - r, 0) + Math.min(m + r, all)) / 2 - m), px = pin(q.x, bw, W), py = pin(q.y, bh, H), a = (q.x - px) * q.c + (q.y - py) * q.s, b = (q.y - py) * q.c - (q.x - px) * q.s;
    const K = [[0, 0], [W, 0], [W, H], [0, H]].map(v => [cl((v[0] - px) * q.c + (v[1] - py) * q.s, a - q.w, a + q.w), cl((v[1] - py) * q.c - (v[0] - px) * q.s, b - q.h, b + q.h)]); let X = 0, Y = 0;
    for (const z of R) { const u = (q.c * z[0] + q.s * z[1]) * S + a, v = (q.c * z[1] - q.s * z[0]) * S + b; for (const k of K) { X = Math.max(X, Math.abs(k[0] * z[2] + k[1] * z[3] - u)); Y = Math.max(Y, Math.abs(k[1] * z[2] - k[0] * z[3] - v)); } }
    return 1 + 1.03 * Math.max(0, kx * (X / q.w - 1), ky * (Y / q.h - 1));
  }
  const calm = (type, P, t) => type === 'impactshake' ? P.blows.every(b => t < b.at || t - b.at > b.len) : type === 'rumbleshake' && grown(P, t - P.from) < 0.3;
  const pose = type => (p, layer, t, scene) => {
    const pr = scene && scene.project; if (!pr || !layer) return null;
    const P = read(type, p || {}, layer, t, scene), W = pr.width, H = pr.height, S = Math.min(W, H), open = P.blur / 100 / (pr.fps || 30), go = d => MOVES[type](P, t + d);
    const box = P.edges === 3 && !P.none && !(FM._edgeless && FM._edgeless(layer, p, t)) ? lies(layer, t, scene, FM._layerAABB(layer, t, scene) || { x0: 0, y0: 0, x1: W, y1: H }) : null, z = box ? closer(box, W, H, reach(type, p || {}, P, box.s ? [W / S, H / S] : null)) : 1;
    const q = go(0), a = open > 0 ? go(-open / 2) : q, b = open > 0 ? go(open / 2) : q; if (z === 1 && still(a) && still(q) && still(b)) return null;
    const at = m => ({ x: m.x * S, y: m.y * S, turn: m.r * RAD, size: Math.max(0.05, (1 + m.z) * z) }), way = (m, n) => Math.hypot(m.x - n.x, m.y - n.y) * S + (Math.abs(m.r - n.r) * RAD + Math.abs(m.z - n.z)) * Math.hypot(W, H) / 2;
    return Object.assign(at(q), { len: way(a, q) + way(q, b), calm: calm(type, P, t), shutter: true, zoom: z, mid: z > 1 ? { x: box.x, y: box.y } : null, put: u => at(u ? go(u * open) : q) });
  };
  const EDGES = def => ({ key: 'edges', label: 'Edges', def: def, options: [[0, 'Mirror'], [1, 'Repeat'], [3, 'Zoom in'], [2, 'Empty']] }), BLUR = def => ({ key: 'blur', label: 'Motion blur', min: 0, max: 100, step: 1, def: def, unit: '%' });
  const SEED = { key: 'seed', label: 'Pattern', min: 0, max: 999, step: 1, def: 1 }, DELAY = { key: 'delay', label: 'Delay', min: -10, max: 600, past: 360000, step: 0.01, def: 0, unit: 's' };
  const BASE = { key: 'base', label: 'Counted from', min: -1, max: 360000, step: 0.001, def: -1, unit: 's', retired: 1 };
  const ROWS = [
    { type: 'impactshake', label: 'Impact Shake', desc: 'One hard blow: the clip is thrown, bounces back and rumbles on. By itself or on every bookmark.', tags: ['camera shake', 'hit', 'punch', 'slam', 'bump', 'drop', 'beat drop', 'explosion', 'bounce', 'jolt'], params: [
      { key: 'strength', label: 'Strength', min: 0, max: 60, step: 0.5, def: 14, unit: '%' },
      { key: 'rumble', label: 'Rumble', min: 0, max: 100, step: 1, def: 40, unit: '%' },
      { key: 'rest', label: 'Rumble length', min: 0.1, max: 5, step: 0.1, def: 1.2, unit: 's', overriddenBy: 'rumble', liveAbove: 0 },
      { key: 'pace', label: 'Rumble speed', min: 1, max: 20, step: 0.5, def: 9, overriddenBy: 'rumble', liveAbove: 0 },
      { key: 'angle', label: 'Direction', min: 0, max: 360, step: 1, def: 68, unit: '°' },
      { key: 'length', label: 'Length', min: 0.15, max: 2, step: 0.01, def: 0.65, unit: 's' },
      { key: 'speed', label: 'Bounce speed', min: 2, max: 14, step: 0.1, def: 6.5, unit: 'Hz' },
      { key: 'twist', label: 'Twist', min: 0, max: 20, step: 0.1, def: 3, unit: '°' },
      { key: 'punch', label: 'Punch in', min: 0, max: 60, step: 0.5, def: 12, unit: '%' },
      { key: 'windup', label: 'Wind-up', min: 0, max: 100, step: 1, def: 0, unit: '%' },
      BLUR(70), EDGES(0),
      { key: 'when', label: 'Hits on', options: ['Clip start', 'Bookmarks', 'Both'], def: 0 },
      DELAY, SEED, BASE,
    ] },
    { type: 'beatshake', label: 'Beat Shake', desc: 'A blow on every beat of the tempo you set, or on every bookmark, each one the other way and the first of four the hardest.', tags: ['camera shake', 'music', 'bpm', 'on the beat', 'drop', 'bass', 'bounce', 'pulse', 'rhythm'], params: [
      { key: 'strength', label: 'Strength', min: 0, max: 40, step: 0.5, def: 8, unit: '%' },
      { key: 'when', label: 'Hits on', options: ['Tempo', 'Bookmarks'], def: 0 },
      { key: 'tempo', label: 'Tempo', min: 60, max: 200, step: 0.5, def: 120, unit: ' BPM', overriddenBy: 'when', liveWhen: 0 },
      { key: 'on', label: 'Hit every', def: 1, options: [[0, 'Half'], [1, 'Beat'], [2, '2 beats'], [3, '4 beats']], overriddenBy: 'when', liveWhen: 0 },
      { key: 'accent', label: 'First of four', min: 0, max: 100, step: 1, def: 45, unit: '%' },
      { key: 'way', label: 'Each hit', def: 1, options: [[1, 'Other way'], [0, 'Same way'], [2, 'Any way']] },
      { key: 'angle', label: 'Direction', min: 0, max: 360, step: 1, def: 90, unit: '°' },
      { key: 'rumble', label: 'Rumble', min: 0, max: 100, step: 1, def: 25, unit: '%' },
      { key: 'pace', label: 'Rumble speed', min: 1, max: 20, step: 0.5, def: 9, overriddenBy: 'rumble', liveAbove: 0 },
      { key: 'length', label: 'Length', min: 0.15, max: 1.5, step: 0.01, def: 0.42, unit: 's' },
      { key: 'speed', label: 'Bounce speed', min: 2, max: 14, step: 0.1, def: 6, unit: 'Hz' },
      { key: 'twist', label: 'Twist', min: 0, max: 20, step: 0.1, def: 1.8, unit: '°' },
      { key: 'punch', label: 'Punch in', min: 0, max: 60, step: 0.5, def: 9, unit: '%' },
      { key: 'windup', label: 'Wind-up', min: 0, max: 100, step: 1, def: 25, unit: '%' },
      BLUR(70), EDGES(0), DELAY, SEED, BASE,
    ] },
    { type: 'handheldshake', label: 'Handheld Shake', desc: 'The small sway and tremble of a camera held in two hands, never the same twice. Walking adds footsteps.', tags: ['camera shake', 'hand held', 'camera man', 'documentary', 'walking', 'footsteps', 'vlog', 'cinematic'], params: [
      { key: 'amount', label: 'Amount', min: 0, max: 15, step: 0.1, def: 2.6, unit: '%' },
      { key: 'speed', label: 'Speed', min: 0.2, max: 3, step: 0.05, def: 1, unit: '×' },
      { key: 'tremble', label: 'Tremble', min: 0, max: 100, step: 1, def: 45, unit: '%' },
      { key: 'walk', label: 'Walking', min: 0, max: 100, step: 1, def: 0, unit: '%' },
      { key: 'lean', label: 'Lean', min: 0, max: 6, step: 0.1, def: 0.9, unit: '°' },
      { key: 'breath', label: 'Breathing', min: 0, max: 10, step: 0.1, def: 1.2, unit: '%' },
      BLUR(50), EDGES(3), SEED,
    ] },
    { type: 'rumbleshake', label: 'Rumble Shake', desc: 'The ground shaking: a fast tremble that swells and sinks, with jolts in it. It grows, holds and dies away by itself.', tags: ['camera shake', 'earthquake', 'quake', 'truck', 'engine', 'bass', 'tremor', 'vibrate', 'thunder'], params: [
      { key: 'strength', label: 'Strength', min: 0, max: 30, step: 0.1, def: 6.5, unit: '%' },
      { key: 'speed', label: 'Speed', min: 4, max: 20, step: 0.5, def: 10, unit: 'Hz' },
      { key: 'grow', label: 'Grows for', min: 0, max: 3, step: 0.05, def: 0.7, unit: 's' },
      { key: 'last', label: 'Dies after', min: 0, max: 60, step: 0.1, def: 2.2, unit: 's' },
      { key: 'die', label: 'Dies for', min: 0, max: 3, step: 0.05, def: 0.9, unit: 's', overriddenBy: 'last', liveAbove: 0 },
      { key: 'swell', label: 'Swells', min: 0, max: 100, step: 1, def: 60, unit: '%' },
      { key: 'jolts', label: 'Jolts', min: 0, max: 100, step: 1, def: 45, unit: '%' },
      { key: 'twist', label: 'Twist', min: 0, max: 10, step: 0.1, def: 1.4, unit: '°' },
      BLUR(80), EDGES(0), DELAY, SEED, BASE,
    ] },
  ];
  ROWS.reverse().forEach(r => {
    r.params = r.params.map(q => Object.assign({}, q)); ROW[r.type] = {}; r.params.forEach(q => { ROW[r.type][q.key] = q; });
    FM.EFFECTS.push(r); FM._jolt(r.type, pose(r.type));
  });
  FM.fxShakes = { pose: pose, rows: ROW, read: read, moves: MOVES, reach: reach, closer: closer, noise: noise, hash: hash };
})();
