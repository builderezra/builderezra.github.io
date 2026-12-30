window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const hasOwn = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };
  const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
  const clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  function isAnimated(p) { return p && typeof p === 'object' && Array.isArray(p.kf); }
  const COMPOP = { add: 'source-over', subtract: 'destination-out', intersect: 'destination-in' };
  function maskMode(m) { const md = m && m.mode; return hasOwn(COMPOP, md) ? md : 'add'; }
  let _idc = 1;
  function maskId() {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    return 'mask_' + (_idc++).toString(36) + Math.floor(now).toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  const masks = {};
  masks.make = function (mode) {
    return {
      id: maskId(),
      enabled: true,
      mode: hasOwn(COMPOP, mode) ? mode : 'add',
      feather: 0,
      opacity: 1,
      invert: false,
      closed: true,
      path: []
    };
  };
  const arc = (cx, cy, rad, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (from + (to - from) * i / n) * Math.PI / 180, p = [cx + Math.cos(t) * rad, cy + Math.sin(t) * rad]; return i && i < n ? [p[0], p[1], 1] : p; });
  const SHAPES = {
    circle: () => Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6) * 0.4, Math.sin(i * Math.PI / 6) * 0.4, 1]),
    box: a => { const w = 0.42 * Math.max(1, a) - 0.1, h = 0.42 * Math.max(1, 1 / a) - 0.1; return [].concat(arc(w, h, 0.1, 0, 90, 6), arc(-w, h, 0.1, 90, 180, 6), arc(-w, -h, 0.1, 180, 270, 6), arc(w, -h, 0.1, 270, 360, 6)); },
    split: () => [[-40, -40], [0, -40], [0, 40], [-40, 40]],
    heart: () => Array.from({ length: 18 }, (_, i) => { const t = i * Math.PI / 9, p = [0.4 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 40 - 0.063]; return i % 9 ? [p[0], p[1], 1] : p; }),
    star: () => Array.from({ length: 10 }, (_, i) => { const t = (i * 36 - 90) * Math.PI / 180, d = i % 2 ? 0.19 : 0.44; return [Math.cos(t) * d, Math.sin(t) * d + 0.042]; }),
    strip: () => [[-40, -0.2], [40, -0.2], [40, 0.2], [-40, 0.2]],
    arch: () => [[-0.28, 0.42]].concat(arc(0, -0.14, 0.28, 180, 360, 8), [[0.28, 0.42]]),
    diamond: () => [[0, -0.46], [0.34, 0], [0, 0.46], [-0.34, 0]]
  };
  const GRIPS = { circle: () => [0.2828, 0.2828], box: a => [0.42 * Math.max(1, a) - 0.029, 0.42 * Math.max(1, 1 / a) - 0.029], split: () => [0, 0.3], heart: () => [0.18, 0.144], star: () => [0.2586, 0.398], strip: () => [0.3, 0.2], arch: () => [0.28, 0.42], diamond: () => [0.17, 0.23] };
  const r4 = v => Math.round(v * 1e4) / 1e4;
  function placer(s) {
    const c = Math.cos(s.r * Math.PI / 180), n = Math.sin(s.r * Math.PI / 180), z = s.k === 'split' ? 1 : s.z;
    return p => { const x = p[0] * z, y = p[1] * z, q = [r4(s.x + x * c - y * n), r4(s.y + x * n + y * c)]; return p[2] === 1 ? [q[0], q[1], 1] : q; };
  }
  masks.SHAPES = Object.keys(SHAPES);
  masks.cleanShape = function (s) {
    if (!s || typeof s !== 'object' || typeof s.k !== 'string' || !hasOwn(SHAPES, s.k)) return null;
    const f = (v, lo, hi, d) => r4(clamp(num(v, d), lo, hi)), r = num(s.r, 0);
    return { k: s.k, x: f(s.x, -3, 3, 0), y: f(s.y, -3, 3, 0), z: f(s.z, 0.1, 6, 1), r: r4(((r + 180) % 360 + 360) % 360 - 180), a: f(s.a, 0.2, 5, 1) };
  };
  masks.shapePath = s => SHAPES[s.k](s.a).map(placer(s));
  masks.shapeGrip = s => placer(s)(GRIPS[s.k](s.a));
  masks.uncut = function (layer) {
    const own = (layer && Array.isArray(layer.masks) ? layer.masks : []).filter(m => m && m.own === 1 && m.enabled !== false); if (!own.length) return layer;
    return Object.assign({}, layer, { masks: layer.masks.filter(m => own.indexOf(m) < 0), effects: (layer.effects || []).filter(f => !(f && f.type === 'penmask' && own.some(m => m.id === f.maskId))) });
  };

  FM.masks = masks;
  function easeF(kf, f) {
    const ez = FM.easeApply ? FM.easeApply(kf.ez, f) : null;
    if (ez != null) return ez;
    if (kf.bez && FM.bezierAt) return FM.bezierAt(kf.bez[0], kf.bez[1], kf.bez[2], kf.bez[3], f);
    if (FM.EASES && hasOwn(FM.EASES, kf.e)) return FM.EASES[kf.e](f);
    if (FM.EASE_PRESETS && hasOwn(FM.EASE_PRESETS, kf.e) && FM.bezierAt) { const z = FM.EASE_PRESETS[kf.e]; return FM.bezierAt(z[0], z[1], z[2], z[3], f); }
    return f;
  }
  function kfPts(kf) { return (kf && Array.isArray(kf.v)) ? kf.v : []; }
  FM.evalMaskPath = function (mask, t) {
    const path = mask && mask.path;
    if (!path) return [];
    if (Array.isArray(path)) return path;
    if (!isAnimated(path)) return [];
    const kf = path.kf;
    if (!kf.length) return [];
    if (FM.loopKfTime) t = FM.loopKfTime(path, t);
    if (t <= kf[0].t) return kfPts(kf[0]);
    const last = kf[kf.length - 1];
    if (t >= last.t) return kfPts(last);
    for (let i = 0; i < kf.length - 1; i++) {
      const a = kf[i], b = kf[i + 1];
      if (t >= a.t && t <= b.t) {
        const av = kfPts(a), bv = kfPts(b);
        if (b.e === 'hold') return (t >= b.t) ? bv : av;
        if (!av.length || av.length !== bv.length) return (t >= b.t) ? bv : av;
        const span = b.t - a.t;
        let f = span <= 0 ? 1 : (t - a.t) / span;
        f = easeF(b, f);
        const out = new Array(av.length);
        for (let k = 0; k < av.length; k++) {
          const pa = av[k], pb = bv[k];
          const x = pa[0] + (pb[0] - pa[0]) * f;
          const y = pa[1] + (pb[1] - pa[1]) * f;
          out[k] = (pa[2] === 1) ? [x, y, 1] : [x, y];
        }
        return out;
      }
    }
    return kfPts(last);
  };
  let _bufCv = null, _tmpCv = null;
  function sized(cv, W, H) { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return cv; }
  FM.buildMaskAlpha = function (layer, t, W, H, out, s, ox, oy, scene) {
    if (!(W > 0) || !(H > 0)) return null;
    s = (s > 0 && isFinite(s)) ? s : 1;
    ox = isFinite(ox) ? +ox : 0; oy = isFinite(oy) ? +oy : 0;
    const mapped = s !== 1 || ox !== 0 || oy !== 0;
    const list = layer && layer.masks;
    if (!Array.isArray(list) || !list.length) return null;
    const enabled = [];
    for (let i = 0; i < list.length; i++) { if (list[i] && list[i].enabled) enabled.push(list[i]); }
    if (!enabled.length) return null;

    if (!out || typeof out.getContext !== 'function') {
      if (!_bufCv) _bufCv = document.createElement('canvas');
      out = _bufCv;
    }
    if (!_tmpCv) _tmpCv = document.createElement('canvas');
    const buf = sized(out, W, H), tmp = sized(_tmpCv, W, H);
    const bctx = buf.getContext('2d'), tctx = tmp.getContext('2d');

    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalAlpha = 1; bctx.globalCompositeOperation = 'source-over'; bctx.filter = 'none';
    bctx.clearRect(0, 0, W, H);
    const evald = enabled.map(m => FM.evalMaskPath(m, t));
    const space = enabled.some(m => m.own === 1) && FM.maskSpace ? FM.maskSpace(layer, t, scene) : null;
    const seedIdx = evald.findIndex(p => p && p.length >= 3);
    if (seedIdx < 0) return null;
    const seedMode = maskMode(enabled[seedIdx]);
    if (seedMode === 'subtract' || seedMode === 'intersect') { bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, W, H); }

    let drew = false;
    for (let i = 0; i < enabled.length; i++) {
      const m = enabled[i];
      const pts = evald[i];
      if (!pts || pts.length < 3) continue;
      const own = m.own === 1 ? space : null; if (m.own === 1 && !own) continue;
      const feather = clamp(num(m.feather, 0), 0, 500) * (own ? own.px / 1080 : 1);
      const opacity = clamp(num(m.opacity, 1), 0, 1);
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.globalAlpha = 1; tctx.globalCompositeOperation = 'source-over';
      const noFilt = feather > 0 && FM.ctxFilterOK && !FM.ctxFilterOK() && typeof FM._drawBlurredDrawNoFilter === 'function';
      tctx.filter = feather > 0 && !noFilt ? ('blur(' + (feather * s) + 'px)') : 'none';
      tctx.clearRect(0, 0, W, H);
      tctx.fillStyle = '#fff';
      if (mapped) tctx.setTransform(s, 0, 0, s, -ox * s, -oy * s);
      const fillPath = (g) => {
        g.beginPath();
        FM.buildSubPath(g, pts, m.closed !== false, own ? own.map : null);
        g.fill();
      };
      if (noFilt) FM._drawBlurredDrawNoFilter(tctx, feather * s, g => { g.fillStyle = '#fff'; fillPath(g); });
      else fillPath(tctx);
      if (mapped) tctx.setTransform(1, 0, 0, 1, 0, 0);
      if (m.invert) {
        tctx.filter = 'none';
        tctx.globalCompositeOperation = 'source-out';
        tctx.fillRect(0, 0, W, H);
      }
      tctx.filter = 'none'; tctx.globalCompositeOperation = 'source-over';
      bctx.globalCompositeOperation = COMPOP[maskMode(m)];
      bctx.globalAlpha = opacity;
      bctx.filter = 'none';
      bctx.drawImage(tmp, 0, 0);
      drew = true;
    }
    if (!drew) return null;
    return buf;
  };

})(window.FM);
