window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, f) => a + (b - a) * f;
  function hash01(seed, i) {
    let x = (seed * 374761393 + i * 668265263) | 0;
    x = (x ^ (x >>> 13)) * 1274126177 | 0;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
  }
  function fBounce(t, p) {
    const n = clamp(p.n, 1, 8), d = clamp(p.d, 0.15, 3);
    return 1 - Math.pow(1 - t, d * 4) * Math.cos(n * Math.PI * t);
  }
  function fElastic(t, p) {
    const a = clamp(p.a, 0.05, 2), per = clamp(p.p, 1, 8);
    const c = (2 * Math.PI) / per;
    const raw = u => Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * c) * a + 1;
    return raw(t) - raw(0) * (1 - t) - (raw(1) - 1) * t;
  }
  function fCyclic(t, p) {
    const c = Math.max(1, Math.round(p.c)), a = clamp(p.a, 0, 1.2);
    return t + a * Math.sin(2 * Math.PI * c * t);
  }
  function fRandom(t, p) {
    const a = clamp(p.a, 0, 1.2), j = Math.max(2, Math.round(p.j)), seed = p.seed | 0;
    const x = t * j, i = Math.min(j - 1, Math.floor(x)), f = x - i;
    const nAt = k => (k <= 0 || k >= j) ? 0 : hash01(seed, k) * 2 - 1;
    const s = f * f * (3 - 2 * f);
    return t + a * lerp(nAt(i), nAt(i + 1), s);
  }
  function fSteps(t, p) {
    const n = Math.max(2, Math.round(p.n));
    return clamp(Math.floor(t * n) / (n - 1), 0, 1);
  }
  function fElasticSteps(t, p) {
    const n = Math.max(2, Math.round(p.n)), w = clamp(p.w, 0, 1);
    const x = t * n, i = Math.floor(x), f = x - i;
    const base = clamp(i / (n - 1), 0, 1);
    if (t <= 0) return 0;
    const wob = w * Math.pow(2, -7 * f) * Math.sin(f * Math.PI * 3) / (n - 1);
    return base + wob;
  }
  const BOUNCE = {
    key: 'bounce', label: 'Bounce', defaults: { n: 3, d: 0.5 },
    fn: fBounce,
    points: [
      { key: 'trough',
        at: p => { const x = 1 / Math.max(1, clamp(p.n, 1, 8)); return { x: x, y: fBounce(x, p) }; },
        drag: (p, x, y) => {
          const n = clamp(Math.round(1 / Math.max(0.08, x)), 1, 8);
          return { n: n, d: n < 2 ? clamp(p.d, 0.15, 3) : clamp(Math.log(clamp(y - 1, 1e-4, 0.9999)) / (4 * Math.log(1 - 1 / n)), 0.15, 3) };
        } },
    ],
  };

  const ELASTIC = {
    key: 'elastic', label: 'Spring', defaults: { a: 1, p: 3 },
    fn: fElastic,
    points: [
      { key: 'amp', rail: 'h',
        at: p => ({ x: clamp(p.a / 2, 0.025, 1), y: 1.18 }),
        drag: (p, x) => Object.assign({}, p, { a: clamp(x * 2, 0.05, 2) }) },
      { key: 'period', stalk: true,
        at: p => ({ x: 0.06 + (clamp(p.p, 1, 8) - 1) / 7 * 0.88, y: 0.45 }),
        drag: (p, x) => Object.assign({}, p, { p: clamp(1 + (x - 0.06) / 0.88 * 7, 1, 8) }) },
    ],
  };

  const CYCLIC = {
    key: 'cyclic', label: 'Wave', defaults: { c: 3, a: 0.35 },
    fn: fCyclic,
    points: [
      { key: 'amp', rail: 'v',
        at: p => { const x = 0.25 / Math.max(1, Math.round(p.c)); return { x: x, y: x + clamp(p.a, 0, 1.2) }; },
        drag: (p, x, y) => Object.assign({}, p, { a: clamp(y - 0.25 / Math.max(1, Math.round(p.c)), 0, 1.2) }) },
      { key: 'cycles', rail: 'h',
        at: p => ({ x: clamp(Math.max(1, Math.round(p.c)) / 8, 0.06, 1), y: -0.15 }),
        drag: (p, x) => Object.assign({}, p, { c: clamp(Math.round(x * 8), 1, 8) }) },
    ],
  };

  const RANDOM = {
    key: 'random', label: 'Jitter', defaults: { a: 0.3, j: 12, seed: 7 },
    fn: fRandom,
    points: [
      { key: 'amp', rail: 'v',
        at: p => ({ x: 0.04, y: clamp(p.a, 0, 1.2) }),
        drag: (p, x, y) => Object.assign({}, p, { a: clamp(y, 0, 1.2) }) },
      { key: 'jag', rail: 'h',
        at: p => ({ x: 0.06 + (clamp(Math.round(p.j), 2, 32) - 2) / 30 * 0.88, y: -0.15 }),
        drag: (p, x) => Object.assign({}, p, { j: clamp(Math.round(2 + (x - 0.06) / 0.88 * 30), 2, 32) }) },
    ],
  };

  const STEPS = {
    key: 'steps', label: 'Stairs', defaults: { n: 4 },
    fn: fSteps,
    points: [
      { key: 'count', rail: 'h',
        at: p => ({ x: clamp(Math.max(2, Math.round(p.n)) / 12, 0.08, 1), y: 0 }),
        drag: (p, x) => ({ n: clamp(Math.round(x * 12), 2, 12) }) },
    ],
  };

  const ELASTIC_STEPS = {
    key: 'elasticSteps', label: 'Soft Stairs', defaults: { n: 4, w: 0.5 },
    fn: fElasticSteps,
    points: [
      { key: 'count', rail: 'h',
        at: p => ({ x: clamp(Math.max(2, Math.round(p.n)) / 12, 0.08, 1), y: 0 }),
        drag: (p, x) => Object.assign({}, p, { n: clamp(Math.round(x * 12), 2, 12) }) },
      { key: 'wobble', rail: 'v',
        at: p => ({ x: 0.04, y: clamp(p.w, 0, 1) }),
        drag: (p, x, y) => Object.assign({}, p, { w: clamp(y, 0, 1) }) },
    ],
  };
  function fBall(t, p) {
    const n = clamp(Math.round(p.n), 1, 8), r = Math.sqrt(clamp(p.h, 0.04, 0.8));
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let T = 1;
    for (let k = 1, w = r; k <= n; k++, w *= r) T += 2 * w;
    const s = t * T;
    if (s <= 1) return s * s;
    for (let k = 1, w = r, a = 1; k <= n; k++, a += 2 * w, w *= r) if (s <= a + 2 * w) { const d = s - a - w; return 1 - (w * w - d * d); }
    return 1;
  }
  const BALL = {
    key: 'ball', label: 'Ball', defaults: { n: 3, h: 0.25 },
    fn: fBall,
    points: [
      { key: 'high', rail: 'v',
        at: p => { const n = clamp(Math.round(p.n), 1, 8), h = clamp(p.h, 0.04, 0.8), r = Math.sqrt(h); let T = 1; for (let k = 1, w = r; k <= n; k++, w *= r) T += 2 * w; return { x: (1 + r) / T, y: 1 - h }; },
        drag: (p, x, y) => Object.assign({}, p, { h: clamp(1 - y, 0.04, 0.8) }) },
      { key: 'count', rail: 'h',
        at: p => ({ x: clamp(Math.round(p.n), 1, 8) / 8, y: 0 }),
        drag: (p, x) => Object.assign({}, p, { n: clamp(Math.round(x * 8), 1, 8) }) },
    ],
  };
  FM.EASE_FAMILIES = [
    { key: 'bezier', label: 'Bezier', bez: true, presets: [
      { key: 'linear', label: 'Linear' },
      { key: 'easeIn', label: 'Ease In' },
      { key: 'easeOut', label: 'Ease Out' },
      { key: 'easeInOut', label: 'Ease In-Out' },
      { key: 'overshoot', label: 'Overshoot' },
      { key: 'anticipate', label: 'Anticipate' },
    ] },
    { key: 'bounce', label: 'Bounce', presets: [BOUNCE, ELASTIC, CYCLIC, RANDOM], more: [BALL] },
    { key: 'steps', label: 'Steps', presets: [STEPS, ELASTIC_STEPS] },
  ];
  FM.EASE_FAMILIES[1].presets = [BOUNCE, CYCLIC, ELASTIC, RANDOM];
  FM.easeFamily = function (key) { return FM.EASE_FAMILIES.filter(function (f) { return f.key === key; })[0] || null; };
  FM.easePreset = function (fam, preset) {
    const F = FM.easeFamily(fam);
    if (!F || F.bez) return null;
    const is = function (p) { return p.key === preset; };
    return F.presets.filter(is)[0] || (F.more || []).filter(is)[0] || null;
  };
  FM.easeApply = function (ez, f) {
    if (!ez || typeof ez !== 'object') return null;
    const P = FM.easePreset(ez.fam, ez.preset);
    if (!P) return null;
    const p = Object.assign({}, P.defaults, ez.p || {});
    let y = P.fn(f, p);
    return Number.isFinite(y) ? y : null;
  };
})(window.FM);
