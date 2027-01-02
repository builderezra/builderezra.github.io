window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let _idc = 1;
  function uid(prefix) {
    return (prefix || 'id') + '_' + (_idc++).toString(36) + Math.floor(performance.now()).toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }
  FM.uid = uid;
  const CLIP_COLORS = ['#2bbfa8', '#e0913f', '#df5b5b', '#9b6dff', '#46c98a', '#4d8bf0', '#e85f9e', '#d9b13f'];
  let _colorIdx = 0;
  FM.LIMITS = Object.freeze({
    volume: Object.freeze([0, 10]),
    speed: Object.freeze([0.01, 1000]),
    keyframes: 3600 * 120 + 1,
    duration: 3600 / 0.01,
  });
  const hasOwn = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const EASES = {
    linear:    t => t,
    easeIn:    t => t * t,
    easeOut:   t => 1 - (1 - t) * (1 - t),
    easeInOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    bounce:    t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; } if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; } t -= 2.625 / d; return n * t * t + 0.984375; },
    elastic:   t => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
    hold:      t => 0,
  };
  FM.EASES = EASES;
  FM.EASE_NAMES = Object.keys(EASES);

  function isAnimated(p) { return p && typeof p === 'object' && Array.isArray(p.kf); }
  FM.isAnimated = isAnimated;
  function hexRGBk(c) {
    c = String(c || '#000000');
    let h = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c.replace('#', '') : FM.cssHex(c, 0, '#000000').slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lerpHexKf(a, b, f) {
    const A = hexRGBk(a), B = hexRGBk(b);
    const h = i => { const x = Math.max(0, Math.min(255, Math.round(A[i] + (B[i] - A[i]) * f))); return (x < 16 ? '0' : '') + x.toString(16); };
    return '#' + h(0) + h(1) + h(2);
  }
  function bezierAt(x1, y1, x2, y2, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = a => 3 * a;
    const cx = t => ((A(x1, x2) * t + B(x1, x2)) * t + C(x1)) * t;
    const cy = t => ((A(y1, y2) * t + B(y1, y2)) * t + C(y1)) * t;
    const dx = t => 3 * A(x1, x2) * t * t + 2 * B(x1, x2) * t + C(x1);
    let t = x;
    for (let i = 0; i < 8; i++) { const xv = cx(t) - x; if (Math.abs(xv) < 1e-5) return cy(t); const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= xv / d; }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 24; i++) { const xv = cx(t); if (Math.abs(xv - x) < 1e-5) break; if (xv < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return cy(t);
  }
  FM.bezierAt = bezierAt;
  FM.EASE_PRESETS = { linear: [0, 0, 1, 1], easeIn: [.42, 0, 1, 1], easeOut: [0, 0, .58, 1], easeInOut: [.42, 0, .58, 1], overshoot: [.34, 1.56, .64, 1], anticipate: [.36, 0, .66, -.56] };
  function loopTime(p, t) { return loopAt(p.kf, p.loopMode, t); }
  function loopAt(kf, mode, t) {
    if (mode && mode !== 'none' && kf.length >= 2) {
      const lo = kf[0].t, hi = kf[kf.length - 1].t, span = hi - lo;
      if (span > 0 && t > hi) {
        let off = (t - lo) % span;
        if (mode === 'pingpong' && Math.floor((t - lo) / span) % 2 === 1) off = span - off;
        t = lo + off;
      }
    }
    return t;
  }
  FM.loopKfTime = loopTime;
  const KF_SCAN = 16;
  let IP_OK = null, IP_CLEAN = null;

  function evalProp(p, t) {
    if (!isAnimated(p)) return (typeof p === 'number' || typeof p === 'string') ? p : (p || 0);
    let kf = p.kf;
    if (IP_CLEAN !== null) { const c = IP_CLEAN.get(kf); if (c !== undefined) kf = c; }
    if (!kf.length) return 0;
    if (p.loopMode && p.loopMode !== 'none') t = loopAt(kf, p.loopMode, t);
    if (t <= kf[0].t) return kf[0].v;
    const last = kf[kf.length - 1];
    if (t >= last.t) return last.v;
    let i0 = 0;
    if (IP_OK !== null && kf.length > KF_SCAN && IP_OK.has(kf)) {
      let bl = 0, bh = kf.length - 2;
      while (bl < bh) { const m = (bl + bh) >> 1; if (kf[m + 1].t >= t) bh = m; else bl = m + 1; }
      i0 = bl;
    }
    for (let i = i0; i < kf.length - 1; i++) {
      const a = kf[i], b = kf[i + 1];
      if (t >= a.t && t <= b.t) {
        if (b.e === 'hold') return (t >= b.t) ? b.v : a.v;
        const span = b.t - a.t;
        let f = span <= 0 ? 1 : (t - a.t) / span;
        const _ez = FM.easeApply ? FM.easeApply(b.ez, f) : null;
        if (_ez != null) f = _ez;
        else if (b.bez) f = bezierAt(b.bez[0], b.bez[1], b.bez[2], b.bez[3], f);
        else if (hasOwn(EASES, b.e)) f = EASES[b.e](f);
        else if (hasOwn(FM.EASE_PRESETS, b.e)) { const z = FM.EASE_PRESETS[b.e]; f = bezierAt(z[0], z[1], z[2], z[3], f); }
        if (typeof a.v === 'string' || typeof b.v === 'string') return lerpHexKf(a.v, b.v, f);
        const mo = a.to, mi = b.ti;
        if (mo != null || mi != null) {
          const o = Number.isFinite(mo) ? mo : null, n = Number.isFinite(mi) ? mi : null;
          if (o != null || n != null) {
            const f2 = f * f, f3 = f2 * f;
            return (2 * f3 - 3 * f2 + 1) * a.v + (f3 - 2 * f2 + f) * 3 * (o || 0)
                 + (3 * f2 - 2 * f3) * b.v + (f3 - f2) * 3 * (n || 0);
          }
        }
        return a.v + (b.v - a.v) * f;
      }
    }
    return last.v;
  }
  FM.evalProp = evalProp;
  const GL3 = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];
  const IP_PASSES = 400, IP_CUTS = 65536, IP_PIECES = 65536, IP_SCAN = 1048576;
  const keyT = function (k) { return (k === null || k === undefined) ? NaN : k.t; };
  function keysBefore(kf, x, at) {
    let lo = 0, hi = kf.length;
    while (lo < hi) { const m = (lo + hi) >>> 1, y = kf[m].t; if (y < x || (at && y === x)) lo = m + 1; else hi = m; }
    return lo;
  }
  function cutCount(props, t0, t1) {
    let n = 2;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!isAnimated(p) || !p.kf.length) continue;
      const kf = p.kf;
      if (IP_OK !== null && IP_OK.has(kf)) n += keysBefore(kf, t1, false) - keysBefore(kf, t0, true);
      else for (let j = 0; j < kf.length; j++) { const x = keyT(kf[j]); if (x > t0 && x < t1) n++; }
      if (p.loopMode && p.loopMode !== 'none' && kf.length >= 2) {
        const lo = keyT(kf[0]), hi = keyT(kf[kf.length - 1]), span = hi - lo;
        if (span > 0 && t1 > hi) {
          const c0 = Math.max(1, Math.floor((t0 - lo) / span)), c1 = Math.floor((t1 - lo) / span);
          if (!(c1 <= Number.MAX_SAFE_INTEGER)) return Infinity;
          const cm = Math.min(c1, c0 + IP_PASSES);
          if (cm >= c0) n += (cm - c0 + 1) * 2 * kf.length;
        }
      }
      if (n > IP_CUTS) return n;
    }
    return n;
  }
  function inOrder(kf) {
    let prev = -Infinity;
    for (let j = 0; j < kf.length; j++) {
      const k = kf[j];
      if (k === null || typeof k !== 'object' || !(Number.isFinite(k.t) && k.t >= prev)) return false;
      prev = k.t;
    }
    return true;
  }
  function cleanKf(kf) {
    const c = [];
    for (let j = 0; j < kf.length; j++) { const k = kf[j]; if (k !== null && typeof k === 'object' && Number.isFinite(k.t)) c.push(k); }
    return c.sort(function (a, b) { return a.t - b.t; });
  }
  const IP_MEMO = new WeakMap();
  let IP_FRAME = 0, IP_TICK = false;
  function ipNext() { IP_TICK = false; IP_FRAME++; }
  function ipMemo(kf) {
    const n = kf.length;
    let m = IP_MEMO.get(kf);
    if (m === undefined || m.f !== IP_FRAME || m.n !== n || m.a !== kf[0] || m.z !== kf[n - 1]) {
      m = { f: IP_FRAME, n: n, a: kf[0], z: kf[n - 1], ok: inOrder(kf), c: null };
      IP_MEMO.set(kf, m);
      if (!IP_TICK) { IP_TICK = true; if (typeof queueMicrotask === 'function') queueMicrotask(ipNext); else Promise.resolve().then(ipNext); }
    }
    return m;
  }
  FM.integrateFrame = function () { IP_FRAME++; };
  function glPiece(f, a, b) {
    const r = (b - a) / 8;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const m = a + r * (2 * k + 1);
      for (let g = 0; g < 3; g++) s += GL3[g][1] * r * f(m + GL3[g][0] * r);
    }
    return s;
  }
  function glCuts(f, a, b, xs) {
    if (!(b > a)) return 0;
    const inn = [];
    for (let i = 0; i < xs.length; i++) { const x = xs[i]; if (x > a && x < b) inn.push(x); }
    inn.sort(function (x, y) { return x - y; });
    const step = Math.max(1, Math.ceil(inn.length / (IP_PIECES - 1)));
    let s = 0, prev = a;
    for (let i = step - 1; i < inn.length; i += step) { const x = inn[i]; if (x > prev) { s += glPiece(f, prev, x); prev = x; } }
    return s + glPiece(f, prev, b);
  }
  function passCuts(xs, M, from, to, room) {
    const c0 = Math.max(1, Math.floor((from - M.lo) / M.span)), c1 = Math.floor((to - M.lo) / M.span);
    const cm = Math.min(c1, c0 - 1 + Math.floor(room / Math.ceil(M.kf.length / M.step)));
    if (!(cm <= Number.MAX_SAFE_INTEGER)) return from;
    for (let c = c0; c <= cm; c++) {
      const base = M.lo + c * M.span, back = M.pp && c % 2 === 1;
      for (let j = 0; j < M.kf.length; j += M.step) xs.push(back ? base + (M.hi - M.kf[j].t) : base + (M.kf[j].t - M.lo));
    }
    return cm < c1 ? M.lo + (cm + 1) * M.span : to;
  }
  function periodic(f, a, b, loops, T) {
    const L = loops[0], lo = L.lo, span = L.span, P = L.pp ? 2 * span : span;
    const offs = [];
    for (let i = 0; i < loops.length; i++) {
      const M = loops[i];
      for (let j = 0; j < M.kf.length; j += M.step) { offs.push(M.kf[j].t - lo); if (M.pp) offs.push(span + (M.hi - M.kf[j].t)); }
    }
    const at = function (B) { return offs.map(function (o) { return B + o; }); };
    const ka = Math.ceil((a - lo) / P), kb = Math.floor((b - lo) / P), Ba = lo + ka * P, Bb = lo + kb * P;
    if ((b - lo) / P < 4503599627370496 && Ba + P > Ba && Bb + P > Bb) {
      if (kb < ka) return glCuts(f, a, b, at(Ba - P));
      let s = glCuts(f, a, Ba, at(Ba - P)) + glCuts(f, Bb, b, at(Bb));
      if (kb > ka) s += (kb - ka) * glCuts(f, Ba, Ba + P, at(Ba));
      return s;
    }
    const BT = lo + Math.ceil((T - lo) / P) * P;
    const I = (BT + P > BT && BT + P < Infinity) ? glCuts(f, BT, BT + P, at(BT)) : glCuts(f, lo, lo + P, at(lo));
    return I / P * (b - a);
  }
  const periodOf = function (M) { return M.pp ? 2 * M.span : M.span; };
  function meetAgain(loops, most) {
    const P = loops.map(periodOf), L = Math.max.apply(null, P);
    for (let k = 1; k <= 1000 && k * L <= most; k++) if (P.every(function (p) { const n = k * L / p; return n <= 1e6 && Math.abs(n - Math.round(n)) <= 1e-9 * n; })) return k * L;
    return 0;
  }
  function allPasses(f, a, b, loops, room) {
    const ys = [], most = Math.max.apply(null, loops.map(periodOf));
    let m = b;
    for (let i = 0; i < loops.length; i++) { const r = passCuts(ys, loops[i], a, b, room); if (r - a >= most) m = Math.min(m, r); }
    const part = glCuts(f, a, m, ys);
    return m < b ? part / (m - a) * (b - a) : part;
  }
  function integrateCapped(props, t0, t1, f) {
    let T = -Infinity;
    const xs = [], loops = [];
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!isAnimated(p) || !p.kf.length) continue;
      const kf = p.kf, n = kf.length, lo = kf[0].t, hi = kf[n - 1].t, span = hi - lo;
      if (hi > T) T = hi;
      for (let j = keysBefore(kf, t0, true), e = keysBefore(kf, t1, false); j < e; j++) xs.push(kf[j].t);
      if (p.loopMode && p.loopMode !== 'none' && n >= 2 && span > 0 && 2 * span < Infinity) loops.push({ kf: kf, step: Math.max(1, Math.ceil(n / IP_PIECES)), lo: lo, hi: hi, span: span, pp: p.loopMode === 'pingpong' });
    }
    const room = Math.floor((IP_PIECES - 1) / Math.max(1, loops.length));
    let sum = 0;
    const aEnd = Math.min(t1, T);
    if (aEnd > t0) {
      for (let i = 0; i < loops.length; i++) if (aEnd > loops[i].hi) passCuts(xs, loops[i], Math.max(t0, loops[i].hi), aEnd, room);
      sum += glCuts(f, t0, aEnd, xs);
    }
    const a = Math.max(t0, T);
    if (t1 > a) {
      const L = loops[0];
      if (!L) sum += glPiece(f, a, t1);
      else if (loops.every(function (M) { return M.lo === L.lo && M.span === L.span && M.pp === L.pp; })) sum += periodic(f, a, t1, loops, T);
      else {
        const R = meetAgain(loops, (t1 - a) / 2), n = R > 0 ? Math.floor((t1 - a) / R) : 0;
        if (n > 0) sum += n * allPasses(f, a, a + R, loops, room);
        sum += allPasses(f, a + n * R, t1, loops, room);
      }
    }
    return sum;
  }
  FM.integrateProp = function (props, t0, t1, f) { return ipRun(props, t0, t1, f, false); };
  FM.integrateExact = function (props, t0, t1, f) { return ipRun(props, t0, t1, f, true); };
  function pastPasses(props, t0, t1) {
    return props.some(function (p) {
      if (!isAnimated(p) || p.kf.length < 2 || !p.loopMode || p.loopMode === 'none') return false;
      const lo = keyT(p.kf[0]), span = keyT(p.kf[p.kf.length - 1]) - lo;
      return span > 0 && t1 > lo + span && Math.floor((t1 - lo) / span) > Math.max(1, Math.floor((t0 - lo) / span)) + IP_PASSES;
    });
  }
  function ipRun(props, t0, t1, f, exact) {
    if (!Array.isArray(props)) props = [props];
    if (!f) { const p0 = props[0]; f = function (tau) { return evalProp(p0, tau); }; }
    if (!(isFinite(t0) && isFinite(t1)) || t1 === t0) return 0;
    let sign = 1;
    if (t1 < t0) { const s = t0; t0 = t1; t1 = s; sign = -1; }
    const okWas = IP_OK, cleanWas = IP_CLEAN;
    let dirty = false, scan = 0;
    try {
      IP_CLEAN = null;
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!isAnimated(p) || p.kf.length <= KF_SCAN) continue;
        if (ipMemo(p.kf).ok) { if (IP_OK === okWas) IP_OK = new Set(okWas); IP_OK.add(p.kf); }
        else { dirty = true; scan += p.kf.length; }
      }
      const n = exact ? Infinity : cutCount(props, t0, t1);
      if (n <= IP_CUTS && !(dirty && n * scan > IP_SCAN) && !pastPasses(props, t0, t1)) return sign * integrateLoop(props, t0, t1, f);
      const cp = props.slice();
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!isAnimated(p) || !p.kf.length) continue;
        const kf = p.kf, m = kf.length > KF_SCAN ? ipMemo(kf) : null;
        if (m !== null ? m.ok : inOrder(kf)) continue;
        const c = m === null ? cleanKf(kf) : m.c !== null ? m.c : (m.c = cleanKf(kf));
        if (IP_CLEAN === null) IP_CLEAN = new Map();
        IP_CLEAN.set(kf, c);
        if (c.length > KF_SCAN) { if (IP_OK === okWas) IP_OK = new Set(okWas); IP_OK.add(c); }
        cp[i] = { kf: c, loopMode: p.loopMode };
      }
      return sign * integrateCapped(cp, t0, t1, f);
    } finally { IP_OK = okWas; IP_CLEAN = cleanWas; }
  }
  function integrateLoop(props, t0, t1, f) {
    const cuts = [t0, t1];
    const cut = function (x) { if (x > t0 && x < t1) cuts.push(x); };
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!isAnimated(p) || !p.kf.length) continue;
      const kf = p.kf;
      if (IP_OK !== null && IP_OK.has(kf)) for (let j = keysBefore(kf, t0, true), e = keysBefore(kf, t1, false); j < e; j++) cuts.push(kf[j].t);
      else for (let j = 0; j < kf.length; j++) cut(kf[j].t);
      if (p.loopMode && p.loopMode !== 'none' && kf.length >= 2) {
        const lo = kf[0].t, hi = kf[kf.length - 1].t, span = hi - lo;
        if (span > 0 && t1 > hi) {
          const c0 = Math.max(1, Math.floor((t0 - lo) / span)), c1 = Math.min(Math.floor((t1 - lo) / span), c0 + 400);
          for (let c = c0; c <= c1; c++) {
            const base = lo + c * span;
            for (let j = 0; j < kf.length; j++) { cut(base + (kf[j].t - lo)); cut(base + (hi - kf[j].t)); }
          }
        }
      }
    }
    cuts.sort(function (a, b) { return a - b; });
    let sum = 0;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1];
      if (!(b > a)) continue;
      const r = (b - a) / 8;
      for (let k = 0; k < 4; k++) {
        const m = a + r * (2 * k + 1);
        for (let g = 0; g < 3; g++) sum += GL3[g][1] * r * f(m + GL3[g][0] * r);
      }
    }
    return sum;
  }
  FM.integrateCount = function (props, t0, t1, f) { return Math.floor(FM.integrateProp(props, t0, t1, f) + 1e-9); };
  FM.smoothPathTangents = function (layer, opts) {
    const tension = opts && Number.isFinite(opts.tension) ? opts.tension : 1;
    let changed = false;
    ['x', 'y'].forEach(key => {
      const p = layer && layer.transform && layer.transform[key];
      if (!isAnimated(p) || p.kf.length < 3) return;
      const kf = p.kf;
      for (let i = 0; i < kf.length; i++) {
        const prev = kf[Math.max(0, i - 1)], next = kf[Math.min(kf.length - 1, i + 1)];
        const tan = (next.v - prev.v) / 6 * tension;
        if (!Number.isFinite(tan)) continue;
        if (i > 0 && kf[i].ti !== tan) { kf[i].ti = tan; changed = true; }
        if (i < kf.length - 1 && kf[i].to !== tan) { kf[i].to = tan; changed = true; }
      }
    });
    return changed;
  };
  FM.clearPathTangents = function (layer) {
    let changed = false;
    ['x', 'y'].forEach(key => {
      const p = layer && layer.transform && layer.transform[key];
      if (isAnimated(p)) p.kf.forEach(k => { if (k.ti !== undefined || k.to !== undefined) changed = true; delete k.ti; delete k.to; });
    });
    return changed;
  };
  FM.layerVolume = function (layer, t) { return layer.muted ? 0 : (layer.volume == null ? 1 : evalProp(layer.volume, t)); };
  const GOLDEN_ANGLE = 137.508;
  let _hue = Math.random() * 360;
  FM.randomFill = function () {
    _hue = (_hue + GOLDEN_ANGLE) % 360;
    const h = _hue, s = 0.70 + Math.random() * 0.12, l = 0.50 + Math.random() * 0.10;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; } else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    const hex = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return '#' + hex(r) + hex(g) + hex(b);
  };
  FM.defaultShapeFill = function () {
    let pref = null;
    try { pref = FM.settings && FM.settings.get ? FM.settings.get('shapeColor') : null; } catch (e) {}
    return (typeof pref === 'string' && /^#[0-9a-f]{6}$/i.test(pref)) ? pref.toLowerCase() : FM.randomFill();
  };
  FM.soloSilenced = function (layer) {
    const ls = FM.scene && FM.scene.layers;
    return !!(ls && !layer.solo && ls.some(l => l.solo));
  };
  function HALF_FRAME() {
    const fps = (FM.scene && FM.scene.project && FM.scene.project.fps) || 0;
    return fps > 0 ? (0.5 / fps) : 1e-3;
  }
  FM._halfFrame = HALF_FRAME;
  function snapKfTime(t) {
    if (!Number.isFinite(t)) return t;
    if (typeof FM.snapFrame === 'function') return FM.snapFrame(t);
    const fps = (FM.scene && FM.scene.project && FM.scene.project.fps) || 0;
    return fps > 0 ? Math.round(t * fps) / fps : t;
  }
  FM.snapKfTime = snapKfTime;

  function upsertKeyframe(p, t, v) {
    t = snapKfTime(t);
    const hit = p.kf.find(k => Math.abs(k.t - t) < HALF_FRAME());
    if (hit) { hit.v = v; return false; }
    p.kf.push({ t: t, v: v, e: 'linear' }); p.kf.sort((a, b) => a.t - b.t);
    return true;
  }
  function kfInserted() { if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); }
  const PIVOT_KEYS = ['scale', 'rotation', 'scaleX', 'scaleY', 'skewX', 'skewY', 'z', 'rotationX', 'rotationY'];
  function settlePivotBefore(layer, key, time) {
    if (layer && layer.type === 'group' && PIVOT_KEYS.indexOf(key) >= 0 && FM.settleGroupPivot) FM.settleGroupPivot(layer, FM.scene, time);
  }
  function setTransform(layer, key, value, time) {
    if (FM.perform && FM.perform.capture(layer, key, value)) return;
    if (FM.playing && FM.pause) { FM.pause(); if (FM.snapFrame) time = FM.snapFrame(time); }
    if (FM.spine && FM.spine.keysOn && FM.spine.keysOn(layer)) { FM.shiftTransform(layer, key, value, time); return; }
    settlePivotBefore(layer, key, time);
    const p = layer.transform[key];
    if (isAnimated(p)) { if (upsertKeyframe(p, time, value)) kfInserted(); }
    else layer.transform[key] = value;
  }
  FM.setTransform = setTransform;
  FM.shiftTransform = function (layer, key, value, time, whole) {
    if (FM.perform && FM.perform.capture(layer, key, value)) return;
    if (!whole && FM.spine && FM.spine.keyed && FM.spine.keyed(layer, key, value, time)) return;
    settlePivotBefore(layer, key, time);
    const p = layer.transform[key];
    if (!isAnimated(p)) { layer.transform[key] = value; return; }
    if (key === 'scale' || key === 'scaleX' || key === 'scaleY') {
      const cur = evalProp(p, time);
      if (Math.abs(cur) < 1e-3) {
        const d = value - cur;
        if (d) p.kf.forEach(k => { k.v += d; });
        return;
      }
      const ratio = value / cur;
      if (ratio !== 1 && isFinite(ratio)) p.kf.forEach(k => { k.v *= ratio; });
      return;
    }
    const delta = value - evalProp(p, time);
    if (delta) p.kf.forEach(k => { k.v += delta; });
  };
  const GAIN_KEYS = { volume: 1, opacity: 1, scale: 1, scaleX: 1, scaleY: 1, gain: 1 };
  FM.shiftProp = function (container, key, value, time, o) {
    o = o || {};
    const lo = o.min == null ? -Infinity : o.min, hi = o.max == null ? Infinity : o.max;
    const p = container[key];
    if (!isAnimated(p)) { container[key] = Math.max(lo, Math.min(hi, value)); return 0; }
    const cur = evalProp(p, time);
    let n = 0;
    if (GAIN_KEYS[key] && Math.abs(cur) >= 1e-3) {
      const ratio = value / cur;
      if (ratio !== 1 && isFinite(ratio)) p.kf.forEach(k => { if (typeof k.v === 'number') { k.v = Math.max(lo, Math.min(hi, k.v * ratio)); n++; } });
      return n;
    }
    const d = value - cur;
    if (d && isFinite(d)) p.kf.forEach(k => { if (typeof k.v === 'number') { k.v = Math.max(lo, Math.min(hi, k.v + d)); n++; } });
    return n;
  };
  FM.shiftLayerKeyframes = function (layer, delta) {
    if (!delta) return;
    FM.animatedProps(layer).forEach(p => p.kf.forEach(k => { k.t += delta; }));
  };
  FM.scaleLayerKeyframes = function (layer, factor, pivot) {
    if (!layer || !isFinite(factor) || factor <= 0 || factor === 1) return 0;
    const t0 = (pivot == null) ? (layer.start || 0) : pivot;
    let n = 0;
    FM.animatedProps(layer).forEach(p => {
      if (p === layer.speed) return;
      p.kf.forEach(k => { k.t = t0 + (k.t - t0) * factor; n++; });
    });
    return n;
  };
  function toggleKeyframe(layer, key, time) {
    let p = layer.transform[key];
    if (!isAnimated(p)) {
      const cur = (typeof p === 'number') ? p : 0;
      layer.transform[key] = { kf: [{ t: snapKfTime(time), v: cur, e: 'linear' }] };
      return true;
    }
    const hit = p.kf.find(k => Math.abs(k.t - time) < HALF_FRAME());
    if (hit) {
      p.kf = p.kf.filter(k => k !== hit);
      if (!p.kf.length) layer.transform[key] = hit.v;
      return false;
    }
    upsertKeyframe(p, time, evalProp(p, time));
    return true;
  }
  FM.toggleKeyframe = toggleKeyframe;
  function hasKeyframeAt(p, time) {
    return isAnimated(p) && p.kf.some(k => Math.abs(k.t - time) < HALF_FRAME());
  }
  FM.hasKeyframeAt = hasKeyframeAt;
  FM.FX_CONTAINER = 'filter';
  FM.isFxContainer = function (fx) { return !!(fx && fx.type === FM.FX_CONTAINER && Array.isArray(fx.effects)); };
  FM.eachFx = function (layer, fn) {
    const list = (layer && layer.effects) || [];
    for (let i = 0; i < list.length; i++) {
      const fx = list[i];
      if (!fx) continue;
      fn(fx, [i], null);
      if (FM.isFxContainer(fx)) {
        for (let j = 0; j < fx.effects.length; j++) { const ch = fx.effects[j]; if (ch) fn(ch, [i, j], fx); }
      }
    }
  };
  FM.eachRefFx = function (layer, fn) {
    FM.eachFx(layer, fn);
    const cues = (layer && Array.isArray(layer.captions)) ? layer.captions : [];
    for (let ci = 0; ci < cues.length; ci++) {
      const cue = cues[ci], list = cue && cue.effects;
      if (!Array.isArray(list)) continue;
      for (let k = 0; k < list.length; k++) {
        const fx = list[k];
        if (!fx) continue;
        fn(fx, ['cue', ci, k], cue);
        if (FM.isFxContainer(fx)) {
          for (let j = 0; j < fx.effects.length; j++) { const ch = fx.effects[j]; if (ch) fn(ch, ['cue', ci, k, j], fx); }
        }
      }
    }
  };
  const _fxRefKeys = Object.create(null);
  FM.fxRefKeys = function (fx) {
    const ty = fx && typeof fx.type === 'string' ? fx.type : '';
    let k = _fxRefKeys[ty];
    if (k) return k;
    k = ['source'];
    try {
      const ps = ty && FM.fxRegistry && FM.fxRegistry.paramsOf ? FM.fxRegistry.paramsOf(ty) : null;
      if (Array.isArray(ps)) ps.forEach(p => { if (p && p.type === 'layer' && typeof p.key === 'string' && k.indexOf(p.key) < 0) k.push(p.key); });
      if (ty && Array.isArray(ps)) _fxRefKeys[ty] = k;
    } catch (e) {}
    return k;
  };
  FM.eachFxRef = function (fx, fn) {
    if (!fx || !fx.params) return;
    const ks = FM.fxRefKeys(fx);
    for (let i = 0; i < ks.length; i++) { const v = fx.params[ks[i]]; if (typeof v === 'string' && v) fn(ks[i], v); }
  };
  FM.fxAt = function (layer, path) {
    if (!path || !path.length) return null;
    let fx = ((layer && layer.effects) || [])[path[0]];
    if (path.length > 1) fx = FM.isFxContainer(fx) ? fx.effects[path[1]] : null;
    return fx || null;
  };
  FM.fxAddr = function (path, key, prefix, sep) { return prefix + sep + path.join(sep) + sep + key; };
  FM.fxAddrParse = function (s, prefix, sep) {
    s = String(s == null ? '' : s);
    const head = prefix + sep;
    if (s.indexOf(head) !== 0) return null;
    const parts = s.slice(head.length).split(sep);
    const path = [];
    while (parts.length > 1 && path.length < 2 && /^\d+$/.test(parts[0])) path.push(parseInt(parts.shift(), 10));
    if (!path.length || !parts.length) return null;
    return { path: path, key: parts.join(sep) };
  };
  FM.fxListAnimatedProps = function (list) {
    const out = [];
    FM.eachFx({ effects: Array.isArray(list) ? list : [] }, fx => { if (fx.params) Object.keys(fx.params).forEach(k => { if (isAnimated(fx.params[k])) out.push(fx.params[k]); }); });
    return out;
  };
  FM.shiftFxKeyframes = function (list, delta) {
    if (delta && Number.isFinite(delta)) FM.fxListAnimatedProps(list).forEach(p => p.kf.forEach(k => { k.t = (k.t || 0) + delta; }));
    return list;
  };

  FM.animatedProps = function (layer) {
    const out = [];
    Object.keys(layer.transform).forEach(k => { if (isAnimated(layer.transform[k])) out.push(layer.transform[k]); });
    if (layer.type === 'camera') { ['camHand', 'camDepth', 'camLook'].forEach(k => { if (isAnimated(layer[k])) out.push(layer[k]); }); if (layer.focus && isAnimated(layer.focus.on)) out.push(layer.focus.on); }
    if (isAnimated(layer.volume)) out.push(layer.volume);
    if (isAnimated(layer.speed)) out.push(layer.speed);
    if (isAnimated(layer.fill)) out.push(layer.fill);
    if (isAnimated(layer.color)) out.push(layer.color);
    if (layer.fillGradient) ['ox', 'oy'].forEach(k => { if (isAnimated(layer.fillGradient[k])) out.push(layer.fillGradient[k]); });
    ['fillImgX', 'fillImgY'].forEach(k => { if (isAnimated(layer[k])) out.push(layer[k]); });
    if (layer.stroke) { if (isAnimated(layer.stroke.width)) out.push(layer.stroke.width); if (isAnimated(layer.stroke.color)) out.push(layer.stroke.color); }
    if (layer.crop) ['x', 'y', 'w', 'h'].forEach(k => { if (isAnimated(layer.crop[k])) out.push(layer.crop[k]); });
    if (layer.shadow) ['blur', 'dx', 'dy', 'alpha', 'color'].forEach(k => { if (isAnimated(layer.shadow[k])) out.push(layer.shadow[k]); });
    if (layer.shp) Object.keys(layer.shp).forEach(k => { if (isAnimated(layer.shp[k])) out.push(layer.shp[k]); });
    if (layer.type === 'shape') [layer.soft, layer.turns && layer.turns.at].forEach(p => { if (isAnimated(p)) out.push(p); });
    if (layer.trimPath) ['start', 'end', 'offset'].forEach(k => { if (isAnimated(layer.trimPath[k])) out.push(layer.trimPath[k]); });
  if (layer.type === 'shape' && layer.shape === 'path' && !layer.closed) {
    ['trimStart', 'trimEnd'].forEach(k => { if (isAnimated(layer[k])) out.push(layer[k]); });
  }
    if (layer.stroke && layer.stroke.dash && isAnimated(layer.stroke.dash.offset)) out.push(layer.stroke.dash.offset);
    if (layer.repeater) ['copies', 'offsetX', 'offsetY', 'rotation', 'scale', 'opacity'].forEach(k => { if (isAnimated(layer.repeater[k])) out.push(layer.repeater[k]); });
    if (layer.masks) layer.masks.forEach(m => { if (m && isAnimated(m.path)) out.push(m.path); });
    if (layer.type === 'shape' && isAnimated(layer.subs)) out.push(layer.subs);
    FM.fxListAnimatedProps(layer.effects).forEach(p => out.push(p));
    (layer.audioFx || []).forEach(fx => { if (fx && fx.params) Object.keys(fx.params).forEach(k => { if (isAnimated(fx.params[k])) out.push(fx.params[k]); }); });
    return out;
  };
  const RUNS_ON = new Set(['speed', 'spin', 'rate', 'hz', 'drift', 'driftx', 'drifty', 'driftX', 'driftY', 'evolve', 'evolution', 'boil', 'roll', 'rollspeed', 'trackspeed', 'scroll', 'scrollx', 'scrolly', 'flow', 'flowx', 'flowy',
    'expand', 'cycle', 'pulse', 'wind', 'rainbow', 'flicker', 'twinklespeed', 'bokeh angle', 'drift x', 'drift y', 'spinx', 'spiny', 'spinz', 'reroll', 'textprogress blink', 'tempo', 'pace']);
  RUNS_ON.add('dustscratch fps');
  FM.runningProps = function (layer) {
    const out = new Set(), take = fx => { const p = fx && !(fx.smw && fx.type === 'drift') && fx.params; if (p) Object.keys(p).forEach(k => { if (isAnimated(p[k]) && (RUNS_ON.has(k) || RUNS_ON.has(fx.type + ' ' + k))) out.add(p[k]); }); };
    FM.eachFx({ effects: Array.isArray(layer.effects) ? layer.effects : [] }, take); (layer.audioFx || []).forEach(take);
    return out;
  };
  FM.timedLists = function (layer, opts) {
    const out = FM.animatedProps(layer);
    if (opts && opts.cues === false) return out;
    const cues = (layer && Array.isArray(layer.captions)) ? layer.captions : [];
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (c && Array.isArray(c.effects) && c.effects.length) FM.fxListAnimatedProps(c.effects).forEach(p => out.push(p));
    }
    return out;
  };
  FM.setProp = function (container, key, value, time) {
    if (FM.playing && FM.pause) { FM.pause(); if (FM.snapFrame) time = FM.snapFrame(time); }
    const p = container[key];
    if (isAnimated(p)) { if (upsertKeyframe(p, time, value)) kfInserted(); }
    else container[key] = value;
  };
  FM.toggleProp = function (container, key, time, dflt) {
    let p = container[key];
    if (!isAnimated(p)) {
      const cur = (typeof p === 'number' || typeof p === 'string') ? p : (dflt != null ? dflt : 0);
      container[key] = { kf: [{ t: snapKfTime(time), v: cur, e: 'linear' }] };
      return true;
    }
    const hit = p.kf.find(k => Math.abs(k.t - time) < HALF_FRAME());
    if (hit) {
      p.kf = p.kf.filter(k => k !== hit);
      if (!p.kf.length) container[key] = hit.v;
      return false;
    }
    upsertKeyframe(p, time, evalProp(p, time));
    return true;
  };
  FM.sortKeyframes = function (layer) {
    (FM.animatedProps ? FM.animatedProps(layer) : []).forEach(p => { p.kf.sort((a, b) => a.t - b.t); });
  };

  FM.dedupDraggedKfs = function (layer, draggedKfs) {
    const dragged = new Set(draggedKfs || []);
    const EPS = HALF_FRAME();
    (FM.animatedProps ? FM.animatedProps(layer) : []).forEach(p => {
      const dts = p.kf.filter(k => dragged.has(k)).map(k => k.t);
      if (dts.length) p.kf = p.kf.filter(k => dragged.has(k) || !dts.some(dt => Math.abs(dt - k.t) < EPS));
      p.kf.sort((a, b) => a.t - b.t);
    });
  };
  function newScene() {
    return {
      project: { name: 'Untitled', width: 1080, height: 1920, fps: 30, duration: 0, background: '#000000' },
      layers: [],
      selectedId: null,
      version: 1,
    };
  }
  FM.newScene = newScene;
  FM.defaultTextSize = function () {
    const P = FM.scene && FM.scene.project;
    if (!P || !P.width || !P.height) return 96;
    return Math.round(Math.min(P.width, P.height) / 6.75);
  };

  function makeLayer(type, props) {
    props = props || {};
    const base = {
      id: uid('layer'),
      type: type,
      ...(type === 'null' ? { fades: 1 } : null),
      name: props.name || (type === 'null' ? 'Controller' : type[0].toUpperCase() + type.slice(1)),
      visible: true,
      locked: false,
      blendMode: 'normal',
      start: props.start != null ? props.start : 0,
      duration: props.duration != null ? props.duration : 5,
      trimStart: 0,
      reversed: false,
      effects: [],
      clipColor: CLIP_COLORS[_colorIdx++ % CLIP_COLORS.length],
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      speed: 1,
      frameBlend: false,
      wiggle: { enabled: false, amp: 12, freq: 2 },
      parent: null,
      parentMode: 'normal',
      parentWeight: 0.5,
      transform: {
        x: props.x != null ? props.x : 0,
        y: props.y != null ? props.y : 0,
        scale: props.scale != null ? props.scale : 1,
        rotation: 0,
        opacity: 1,
        anchorX: 0.5,
        anchorY: 0.5,
      },
    };
    if (type === 'text') {
      base.text = props.text || 'Text';
      base.fontSize = props.fontSize || FM.defaultTextSize();
      base.color = props.color || '#ffffff';
      base.fontFamily = props.fontFamily || 'Inter, sans-serif';
      base.align = 'center';
      base.bold = false;
      base.italic = false;
      base.letterSpacing = 0;
      base.lineHeight = 1.15;
      base.wrapWidth = props.wrapWidth || 0;
      base.stroke = { enabled: false, width: 6, color: '#000000' };
      base.textAnim = { preset: 'none', unit: 'char', durIn: 0.6, durOut: 0, stagger: 0.04 };
      if (FM.fullEditor && FM.fullEditor()) base.curveLines = true;
    }
    if (type === 'shape') {
      base.shape = props.shape || 'rect';
      base.shapeW = props.shapeW || 400;
      base.shapeH = props.shapeH || 300;
      base.fill = props.fill || FM.defaultShapeFill();
      base.stroke = { enabled: false, width: 8, color: '#ffffff' };
      base.cornerRadius = 0;
      base.sides = 5;
    }
    return Object.assign(base, props.extra || {});
  }
  FM.makeLayer = makeLayer;
  FM.jsonReplacer = function (k, v) {
    if (typeof k === 'string' && k.charCodeAt(0) === 95) return undefined;
    if (k === 'solo' && FM._exportSoloHeld) { const h = FM._exportSoloHeld.get(this); if (h) return h.solo; }
    if ((k === 'transform' || k === 'pivot') && FM.perform) { const h = FM.perform.held(this, k); if (h) return h.v; }
    return v;
  };
  FM.jsonReplacerLive = function (k, v) { return (typeof k === 'string' && k.charCodeAt(0) === 95) ? undefined : v; };
  FM.clipAt = function (scene, pid, t) {
    const p = FM.layerById(scene, pid);
    if (!p || !p.splitOf) return p;
    const covers = l => t >= (l.start || 0) - 1e-9 && t <= (l.start || 0) + (l.duration || 0) + 1e-9;
    if (covers(p)) return p;
    const ls = scene.layers;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (l !== p && l.splitOf === p.splitOf && covers(l)) return l;
    }
    const s = l => l.start || 0, e = l => (l.start || 0) + (l.duration || 0);
    let ended = e(p) <= t + 1e-9 ? p : null, first = p;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (!l || l === p || l.splitOf !== p.splitOf) continue;
      if (e(l) <= t + 1e-9 && (!ended || e(l) > e(ended))) ended = l;
      if (s(l) < s(first)) first = l;
    }
    return ended || first;
  };
  FM.refLayerAt = function (scene, id, t) {
    const p = FM.layerById(scene, id);
    if (!p || !p.splitOf) return p;
    const s = l => l.start || 0, e = l => (l.start || 0) + (l.duration || 0);
    if (t >= s(p) && t < e(p)) return p;
    const lin = p.splitOf, ls = scene.layers;
    let ended = e(p) <= t + 1e-9 ? p : null, first = p;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (!l || l === p || l.splitOf !== lin) continue;
      if (t >= s(l) && t < e(l)) return l;
      if (e(l) <= t + 1e-9 && (!ended || e(l) > e(ended))) ended = l;
      if (s(l) < s(first)) first = l;
    }
    return ended || first;
  };

  FM.fxLocalTime = function (layer, t) {
    if (!layer) return t;
    const base = (layer._clipStart != null) ? layer._clipStart : (layer.start || 0);
    const o = layer.fxTimeOffset;
    const n = (typeof o === 'number') ? o : parseFloat(o);
    return t - base + (isFinite(n) ? n : 0);
  };

  FM.cloneLayer = function (layer, plain) {
    const c = JSON.parse(JSON.stringify(layer, FM.jsonReplacer));
    c.id = uid('layer'); if (FM.copyClipSpan) FM.copyClipSpan(layer.id, c.id);
    if (plain && FM.hitTwin) FM.hitTwin(layer, c);
    delete c.splitOf;
    if (!plain) {
      c.clipColor = CLIP_COLORS[_colorIdx++ % CLIP_COLORS.length];
      c.name = (layer.name || 'Layer') + ' copy';
    }
    return c;
  };
  FM.layerById = function (scene, id) {
    return scene.layers.find(l => l.id === id) || null;
  };
  FM.selectedLayer = function (scene) {
    return scene.selectedId ? FM.layerById(scene, scene.selectedId) : null;
  };
  FM.isAncestor = function (scene, ancestorId, layerId) {
    const seen = new Set();
    let l = FM.layerById(scene, layerId);
    let p = l ? l.parent : null;
    while (p && !seen.has(p)) {
      if (p === ancestorId) return true;
      seen.add(p);
      const pl = FM.layerById(scene, p);
      p = pl ? pl.parent : null;
    }
    return false;
  };
  FM.repairParentCycles = function (layers) {
    if (!Array.isArray(layers) || !layers.length) return null;
    const byId = new Map();
    layers.forEach(l => { if (l && l.id) byId.set(l.id, l); });
    const fixed = [];
    for (const l of layers) {
      if (!l || !l.parent) continue;
      const seen = new Set([l.id]);
      let cur = l;
      while (cur && cur.parent) {
        const up = byId.get(cur.parent);
        if (!up) break;
        if (seen.has(up.id)) {
          fixed.push(cur.name || cur.id);
          cur.parent = null;
          break;
        }
        seen.add(up.id);
        cur = up;
      }
    }
    return fixed.length ? fixed : null;
  };
  FM.normalizeGroupOrder = function (layers) {
    if (!Array.isArray(layers) || layers.length < 2) return null;
    const seen = new Set();
    const ids = [];
    let dup = false;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const id = l && l.id;
      if (!id) continue;
      if (seen.has(id)) { dup = true; continue; }
      seen.add(id);
      ids.push(id);
    }
    return dup ? ids : null;
  };
  const _spInt = {};
  function holdSpeedTable(sp, layer, n, SR, lo, sig, boundaries) {
    const times = [];
    for (let i = 0; i < n; i++) times.push(layer.start + i / SR);
    boundaries.forEach(k => { if (times.indexOf(k.t) < 0) times.push(k.t); });
    times.sort((a, b) => a - b);
    const values = new Float64Array(times.length);
    let acc = 0, prev = Math.max(lo, evalProp(sp, layer.start));
    for (let i = 1; i < times.length; i++) {
      const v = Math.max(lo, evalProp(sp, times[i]));
      const key = boundaries.find(k => k.t === times[i]);
      const ki = key ? sp.kf.indexOf(key) : -1;
      const left = key && key.e === 'hold' && ki > 0 ? Math.max(lo, sp.kf[ki - 1].v) : v;
      acc += (prev + left) * (times[i] - times[i - 1]) / 2;
      values[i] = acc; prev = v;
    }
    return { sig: sig, tab: values, times: times, SR: SR };
  }
  FM.layerSourceAdvance = function (layer, into) {
    const sp = layer.speed;
    if (!isAnimated(sp)) return Math.max(0, into) * FM.speedAt(layer, layer.start);
    const sig = JSON.stringify(sp.kf) + '|' + (sp.loopMode || '') + '|' + layer.start + '|' + layer.duration;
    let c = _spInt[layer.id];
    if (!c || c.sig !== sig) {
      const SR = 120, n = Math.max(2, Math.ceil((layer.duration || 0) * SR) + 2);
      const tab = new Float32Array(n);
      const lo = FM.LIMITS.speed[0];
      let acc = 0, prev = Math.max(lo, evalProp(sp, layer.start));
      for (let i = 1; i < n; i++) {
        const v = Math.max(lo, evalProp(sp, layer.start + i / SR));
        acc += (prev + v) / (2 * SR);
        tab[i] = acc; prev = v;
      }
      c = _spInt[layer.id] = { sig: sig, tab: tab, SR: SR };
      const boundaries = sp.kf.filter(k => k.e === 'hold' && k.t > layer.start && k.t < layer.start + (n - 1) / SR);
      if (boundaries.length) c = _spInt[layer.id] = holdSpeedTable(sp, layer, n, SR, lo, sig, boundaries);
      const keys = Object.keys(_spInt);
      if (keys.length > 24) delete _spInt[keys[0]];
    }
    if (c.times) {
      const at = Math.max(c.times[0], Math.min(c.times[c.times.length - 1], layer.start + into));
      let low = 0, high = c.times.length - 1;
      while (high - low > 1) { const mid = (low + high) >> 1; if (c.times[mid] <= at) low = mid; else high = mid; }
      const f = (at - c.times[low]) / (c.times[high] - c.times[low]);
      return c.tab[low] + (c.tab[high] - c.tab[low]) * f;
    }
    const x = Math.max(0, Math.min(c.tab.length - 1, into * c.SR));
    const i0 = Math.floor(x), f = x - i0;
    const a = c.tab[i0], b = c.tab[Math.min(c.tab.length - 1, i0 + 1)];
    return a + (b - a) * f;
  };
  FM.speedAt = function (layer, t) {
    const sp = layer.speed;
    if (!isAnimated(sp)) {
      const n = (typeof sp === 'number') ? sp : parseFloat(sp);
      return (isFinite(n) && n !== 0) ? n : 1;
    }
    return Math.max(FM.LIMITS.speed[0], evalProp(sp, t == null ? (FM.time || 0) : t) || 1);
  };
  FM.maxDurForSource = function (layer, availSrc, hint) {
    if (!isAnimated(layer.speed)) return availSrc / FM.speedAt(layer, layer.start);
    let hi = Math.max(0.1, hint || layer.duration || 1);
    const save = layer.duration;
    try {
      layer.duration = hi;
      if (FM.layerSourceAdvance(layer, hi) <= availSrc) return hi;
      let lo = 0;
      for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (FM.layerSourceAdvance(layer, mid) > availSrc) hi = mid; else lo = mid; }
      return Math.max(0.1, lo);
    } finally { layer.duration = save; }
  };
  FM.speedAdvanceOver = function (layer, fromInto, toInto) {
    if (!layer || !(toInto > fromInto)) return 0;
    const s0 = layer.start, d0 = layer.duration;
    try {
      layer.start = (s0 || 0) + fromInto;
      layer.duration = Math.max(0.001, toInto - fromInto);
      const v = FM.layerSourceAdvance(layer, layer.duration);
      return isFinite(v) ? v : 0;
    } finally { layer.start = s0; layer.duration = d0; }
  };
  FM.speedAdvanceSolve = function (layer, fromInto, maxTo, budget) {
    if (!(maxTo > fromInto) || !(budget > 0)) return fromInto;
    if (FM.speedAdvanceOver(layer, fromInto, maxTo) <= budget) return maxTo;
    let lo = fromInto, hi = maxTo;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (FM.speedAdvanceOver(layer, fromInto, mid) > budget) hi = mid; else lo = mid;
    }
    return lo;
  };
  FM.revHeadGrowLimit = function (layer, delta, srcDur, trim) {
    if (!layer || !(delta < 0) || !isFinite(srcDur)) return delta;
    const avail = srcDur - ((trim || 0) + FM.layerSourceAdvance(layer, layer.duration));
    if (!(avail > 0)) return 0;
    if (FM.speedAdvanceOver(layer, delta, 0) <= avail + 1e-9) return delta;
    let lo = delta, hi = 0;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (FM.speedAdvanceOver(layer, mid, 0) > avail) lo = mid; else hi = mid;
    }
    return hi;
  };
  FM.headSourceDelta = function (layer, delta) {
    if (!isFinite(delta) || !delta) return 0;
    return delta > 0 ? FM.speedAdvanceOver(layer, 0, delta) : -FM.speedAdvanceOver(layer, delta, 0);
  };

  FM.layerLocalTime = function (layer, t) {
    if (t < layer.start || t >= layer.start + layer.duration) return null;
    const into = t - layer.start;
    if (!isAnimated(layer.speed)) {
      const sp = FM.speedAt(layer, t);
      const adv = into * sp;
      const src = layer.reversed ? (layer.duration * sp - adv) : adv;
      return layer.trimStart + src;
    }
    const adv = FM.layerSourceAdvance(layer, into);
    const total = FM.layerSourceAdvance(layer, layer.duration);
    return layer.trimStart + (layer.reversed ? total - adv : adv);
  };
  FM.fadeWindows = function (layer, clipDur) {
    const num = v => { const n = (typeof v === 'number') ? v : parseFloat(v); return (isFinite(n) && n > 0) ? n : 0; };
    let fi = num(layer.fadeIn), fo = num(layer.fadeOut);
    const span = v => Math.min(FM.LIMITS.duration, num(v));
    const lead = span(layer.fadeInLead), tail = span(layer.fadeOutTail);
    if (clipDur > 0 && fi + fo > clipDur + lead + tail) { const k = (clipDur + lead + tail) / (fi + fo); fi *= k; fo *= k; }
    return { fi: fi, fo: fo, lead: lead, tail: tail };
  };
  FM.fadeRoom = function (layer, which) {
    const d = parseFloat(layer.duration);
    return Math.max(0, (d > 0 && isFinite(d) ? d : 0) - FM.fadeHeard(layer, which === 'in' ? 'out' : 'in'));
  };
  FM.fadeHeard = function (layer, which) {
    const d = parseFloat(layer.duration), D = d > 0 && isFinite(d) ? d : 0, w = FM.fadeWindows(layer, D), h = which === 'in' ? w.fi - w.lead : w.fo - w.tail;
    return Math.max(0, D ? Math.min(D, h) : h);
  };
  FM.fadeSettle = function (layer) {
    const d = parseFloat(layer.duration), w = FM.fadeWindows(layer, d > 0 && isFinite(d) ? d : 0);
    if (w.fi < (parseFloat(layer.fadeIn) || 0)) layer.fadeIn = w.fi;
    if (w.fo < (parseFloat(layer.fadeOut) || 0)) layer.fadeOut = w.fo;
  };
  FM.fadeMul = function (layer, into, clipDur) {
    const win = FM.fadeWindows(layer, clipDur), fi = win.fi, fo = win.fo;
    const lead = win.lead || 0, end = clipDur + (win.tail || 0);
    let g = 1;
    if (fi > 0 && into + lead < fi) g = Math.max(0, (into + lead) / fi);
    if (fo > 0 && clipDur && into > end - fo) g = Math.min(g, Math.max(0, (end - into) / fo));
    return Math.max(0, Math.min(1, g));
  };
  FM.groupHidden = function (layer) {
    let pid = layer.parent, hops = 0;
    while (pid && hops++ < 64) {
      const p = FM.scene && FM.scene.layers.find(l => l.id === pid);
      if (!p) break;
      if (p.type === 'group' && !p.visible) return true;
      pid = p.parent;
    }
    return false;
  };
  FM.isLayerVisibleAt = function (layer, t) {
    if (!(layer.visible && t >= layer.start && t < layer.start + layer.duration)) return false;
    let pid = layer.parent, hops = 0;
    while (pid && hops++ < 64) {
      const p = FM.scene && FM.scene.layers.find(l => l.id === pid);
      if (!p) break;
      if (p.type === 'group' && !p.visible) return false;
      pid = p.parent;
    }
    return true;
  };
  FM.activeCaption = function (layer, t) {
    if (!layer.captions) return null;
    const lt = t - (layer.start || 0);
    const live = [];
    layer.captions.forEach(function (c, i) { if (c && lt >= c.start && lt < c.end) live.push({ c: c, i: i }); });
    if (!live.length) return null;
    live.sort(function (a2, b2) { return (a2.c.start - b2.c.start) || (a2.i - b2.i); });
    const parts = live.map(function (o) { return FM.capPart(layer, o.c, lt).text || ''; }).filter(function (s2) { return s2 !== ''; });
    return parts.length ? parts.join('\n') : null;
  };
  const _capParts = new WeakMap();
  FM.capParts = function (layer, cue) {
    const n = Math.round(+layer.capWords || 0);
    if (!(n > 0) || !cue || !FM.captionWordTimes) return [cue];
    const key = [n, cue.start, cue.end, layer.duration, cue.animFrom, cue.animTo, cue.words, cue.text].join('\u001f'), had = _capParts.get(cue);
    if (had && had.key === key) return had.parts;
    const words = String(cue.text == null ? '' : cue.text).match(/\S+/g) || [];
    let parts = [cue];
    if (words.length > n) {
      const T = FM.captionWordTimes(cue, words, layer.duration);
      parts = [];
      for (let i = 0; i < words.length; i += n) {
        const last = i + n >= words.length, p = { start: i ? T[i].s : cue.start, end: last ? cue.end : T[i + n].s, text: words.slice(i, i + n).join(' ') };
        if (!i && cue.animFrom != null) p.animFrom = cue.animFrom;
        if (last && cue.animTo != null) p.animTo = cue.animTo;
        const from = i ? p.start : (FM.captionWordStarts && T.length ? T[0].s - FM.captionWordStarts(cue, words, layer.duration)[0] : cue.start);
        p.words = T.slice(i, i + n).map(function (w) { return Math.max(0, w.s - from); });
        parts.push(p);
      }
    }
    _capParts.set(cue, { key: key, parts: parts });
    return parts;
  };
  FM.capPart = function (layer, cue, lt) {
    if (!layer.capWords || cue === FM._typingCue) return cue;
    const parts = FM.capParts(layer, cue);
    let k = parts.length - 1;
    while (k > 0 && lt < parts[k].start) k--;
    return parts[k];
  };
  FM.rescaleProjectContents = function (layers, fromW, fromH, toW, toH) {
    fromW = +fromW; fromH = +fromH; toW = +toW; toH = +toH;
    if (!(fromW > 0 && fromH > 0 && toW > 0 && toH > 0)) return null;
    const k = Math.min(toW / fromW, toH / fromH);
    if (!isFinite(k) || k <= 0) return null;
    const mapX = v => (v - fromW / 2) * k + toW / 2;
    const mapY = v => (v - fromH / 2) * k + toH / 2;
    const stat = { k: k, layers: 0, masks: 0, points: 0, shadows: 0, params: 0, clamped: 0 };
    const each = (o, key, fn) => {
      if (!o) return;
      const v = o[key];
      if (v && Array.isArray(v.kf)) { let n = 0; v.kf.forEach(p => { if (typeof p.v === 'number') { p.v = fn(p.v); n++; } }); return n > 0; }
      if (typeof v === 'number') { o[key] = fn(v); return true; }
      return false;
    };
    const mapPts = arr => {
      if (!Array.isArray(arr)) return 0;
      let n = 0;
      arr.forEach(pt => { if (Array.isArray(pt) && typeof pt[0] === 'number' && typeof pt[1] === 'number') { pt[0] = mapX(pt[0]); pt[1] = mapY(pt[1]); n++; } });
      return n;
    };

    const byId = Object.create(null);
    (layers || []).forEach(l => { if (l && l.id) byId[l.id] = l; });

    (layers || []).forEach(L => {
      if (!L) return;
      const parented = !!(L.parent && byId[L.parent]);
      if (L.transform && !parented) {
        each(L.transform, 'x', mapX);
        each(L.transform, 'y', mapY);
        each(L.transform, 'z', v => v * k);
        each(L.transform, 'scale', v => v * k);
        if (L.type === 'camera') {
          if (L.focus) { each(L.focus, 'distance', v => v * k); each(L.focus, 'dof', v => v * k); }
          if (L.fog) { each(L.fog, 'near', v => v * k); each(L.fog, 'far', v => v * k); }
        }
        stat.layers++;
      }
      (L.masks || []).forEach(m => {
        if (!m || m.own === 1) return;
        let moved = 0;
        if (Array.isArray(m.path)) moved += mapPts(m.path);
        else if (m.path && Array.isArray(m.path.kf)) m.path.kf.forEach(kf => { moved += mapPts(kf.v); });
        if (moved) { stat.masks++; stat.points += moved; }
      });
      if (L.shadow) {
        let t = false;
        t = each(L.shadow, 'blur', v => v * k) || t;
        t = each(L.shadow, 'dx', v => v * k) || t;
        t = each(L.shadow, 'dy', v => v * k) || t;
        if (t) stat.shadows++;
      }
      if (FM.eachFx && FM.fxRegistry) {
        FM.eachFx(L, fx => {
          if (!fx || !fx.params) return;
          FM.fxRegistry.paramsOf(fx.type).forEach(spec => {
            if (!spec || spec.unit !== 'px') return;
            const lo = (typeof spec.min === 'number') ? spec.min : -Infinity;
            const hi = (typeof spec.max === 'number') ? spec.max : Infinity;
            const done = each(fx.params, spec.key, v => {
              const want = v * k, got = Math.max(lo, Math.min(hi, want));
              if (Math.abs(got - want) > 1e-9) stat.clamped++;
              return got;
            });
            if (done) stat.params++;
          });
        });
      }
    });
    return stat;
  };
})(window.FM);
