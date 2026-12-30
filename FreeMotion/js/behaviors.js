window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const hasOwn = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };
  const num = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; };
  const clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  const clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  function wnoise(u) { return Math.sin(u * 6.283) * 0.5 + Math.sin(u * 14.77 + 1.3) * 0.3 + Math.sin(u * 28.6 + 2.7) * 0.2; }

  const BANDS = { overall: 1, bass: 1, mid: 1, treble: 1 };
  const ALL_PROPS = ['x', 'y', 'scale', 'rotation', 'opacity'];
  const DEFAULT_PROP = { wiggle: 'x', oscillate: 'y', bounce: 'y', follow: 'x', audio: 'scale' };
  function rng(key, label, min, max, step, def, unit) {
    return { key: key, label: label, type: 'range', min: min, max: max, step: step, def: def, 'default': def, unit: unit || '' };
  }
  function seg(key, label, options, def) {
    return { key: key, label: label, type: 'segment', options: options, def: def, 'default': def };
  }
  function layerPick(key, label, filter) {
    return { key: key, label: label, type: 'layer', filter: filter || '', def: '', 'default': '' };
  }

  const DEFS = [
    { type: 'wiggle', label: 'Wiggle', props: ALL_PROPS.slice(), params: [
      rng('amp', 'Amount', 0, 2400, 0.5, 20, ''),
      rng('freq', 'Frequency', 0.1, 40, 0.1, 2, 'Hz'),
      rng('jitter', 'Hardness', 0, 1, 0.02, 0, ''),
      rng('seed', 'Seed', 0, 1000, 1, 0, ''),
    ] },
    { type: 'oscillate', label: 'Oscillate', props: ALL_PROPS.slice(), params: [
      rng('amp', 'Amount', 0, 2400, 0.5, 30, ''),
      rng('freq', 'Frequency', 0.05, 10, 0.05, 1, 'Hz'),
      rng('phase', 'Phase', 0, 360, 1, 0, '°'),
    ] },
    { type: 'bounce', label: 'Bounce', props: ALL_PROPS.slice(), params: [
      rng('elastic', 'Bounce', 0, 1, 0.01, 0.5, ''),
      rng('freq', 'Frequency', 0.1, 12, 0.1, 3, 'Hz'),
      rng('decay', 'Decay', 0.1, 20, 0.1, 4, '/s'),
    ] },
    { type: 'follow', label: 'Follow', props: ALL_PROPS.slice(), params: [
      layerPick('targetId', 'Follow layer', ''),
      rng('mult', 'Multiplier', -3, 3, 0.05, 1, '×'),
      rng('offset', 'Offset', -500, 500, 1, 0, ''),
      rng('delay', 'Delay', 0, 2, 0.01, 0, 's'),
    ] },
    { type: 'audio', label: 'Audio Drive', props: ALL_PROPS.slice(), params: [
      layerPick('sourceId', 'Audio from', 'video'),
      seg('band', 'Band', ['overall', 'bass', 'mid', 'treble'], 'overall'),
      rng('gain', 'Sensitivity', 0.5, 4, 0.1, 1, '×'),
      rng('amount', 'Amount', -400, 400, 1, 50, ''),
      rng('smooth', 'Smoothing', 0, 1, 0.01, 0.4, ''),
    ] },
  ];

  const REG = {};
  DEFS.forEach(function (d) { REG[d.type] = d; });
  const CHANNEL_UNIT = { x: 1, y: 1, rotation: 1, scale: 0.01, opacity: 0.01 };
  const AMOUNT_KEY = { wiggle: 'amp', oscillate: 'amp', audio: 'amount', follow: 'offset' };
  const AMOUNT_PCT_RANGE = { wiggle: [0, 200], oscillate: [0, 200], audio: [-200, 200], follow: [-200, 200] };
  function unitOf(prop) { return hasOwn(CHANNEL_UNIT, prop) ? CHANNEL_UNIT[prop] : 1; }
  function amountRange(type, prop) {
    if (!hasOwn(AMOUNT_KEY, type) || !hasOwn(REG, type)) return null;
    const u = unitOf(prop);
    if (u !== 1 && hasOwn(AMOUNT_PCT_RANGE, type)) return [AMOUNT_PCT_RANGE[type][0] * u, AMOUNT_PCT_RANGE[type][1] * u];
    const ak = AMOUNT_KEY[type], pd = REG[type].params.filter(function (p) { return p.key === ak; })[0];
    return pd && isFinite(pd.min) && isFinite(pd.max) ? [pd.min, pd.max] : null;
  }

  FM.behaviorRegistry = {
    all: function () { return DEFS.slice(); },
    get: function (type) { return hasOwn(REG, type) ? REG[type] : null; },
    paramsOf: function (type) { return hasOwn(REG, type) ? REG[type].params.slice() : []; },
    makeInstance: function (type, prop) {
      if (!hasOwn(REG, type)) return null;
      const d = REG[type];
      const target = (d.props.indexOf(prop) >= 0) ? prop : (DEFAULT_PROP[type] || d.props[0]);
      const params = {};
      d.params.forEach(function (pp) {
        params[pp.key] = (pp.def != null) ? pp.def : (pp['default'] != null ? pp['default'] : 0);
      });
      if (hasOwn(params, 'seed')) params.seed = Math.floor(Math.random() * 1000);
      const ak = hasOwn(AMOUNT_KEY, type) ? AMOUNT_KEY[type] : null;
      if (ak && typeof params[ak] === 'number') params[ak] = Math.round(params[ak] * unitOf(target) * 1e6) / 1e6;
      return { type: type, prop: target, enabled: true, params: params };
    },
    unitOf: unitOf,
    amountKeyOf: function (type) { return hasOwn(AMOUNT_KEY, type) ? AMOUNT_KEY[type] : null; },
    pctRangeOf: function (type) { return hasOwn(AMOUNT_PCT_RANGE, type) ? AMOUNT_PCT_RANGE[type].slice() : null; },
    amountRange: amountRange,
    retarget: function (beh, prop) {
      if (!beh) return beh;
      const ak = hasOwn(AMOUNT_KEY, beh.type) ? AMOUNT_KEY[beh.type] : null;
      const v = ak && beh.params ? beh.params[ak] : undefined;
      if (typeof v === 'number' && isFinite(v) && prop !== beh.prop) {
        let r = v / unitOf(beh.prop) * unitOf(prop);
        const rg = amountRange(beh.type, prop);
        if (rg) r = Math.max(rg[0], Math.min(rg[1], r));
        beh.params[ak] = Math.round(r * 1e6) / 1e6;
      }
      beh.prop = prop;
      return beh;
    },
  };
  function wiggleDelta(params, t) {
    const amp = num(params.amp, 0), freq = num(params.freq, 0), seed = num(params.seed, 0);
    const jit = clamp(num(params.jitter, 0), 0, 1);
    const u = t * freq + seed;
    if (jit <= 0) return amp * wnoise(u);
    let n = (Math.floor(u * 2) + ((seed * 131) | 0)) | 0;
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    const step = (((n ^ (n >>> 16)) >>> 0) / 4294967296) * 2 - 1;
    return amp * ((1 - jit) * wnoise(u) + jit * step);
  }
  function oscillateDelta(params, t) {
    const amp = num(params.amp, 0), freq = num(params.freq, 0), phase = num(params.phase, 0);
    return amp * Math.sin(2 * Math.PI * freq * t + phase * Math.PI / 180);
  }
  function bounceDelta(layer, key, params, t) {
    const p = layer.transform && layer.transform[key];
    if (!FM.isAnimated || !FM.isAnimated(p)) return 0;
    let kf = p.kf;
    if (!kf || kf.length < 2) return 0;
    if (layer.splitOf && FM.clipAt && FM.scene) {
      const prev = FM.clipAt(FM.scene, layer.id, (layer.start || 0) - 1e-4);
      const pp = prev && prev !== layer && prev.transform && prev.transform[key];
      const pk = pp && pp.kf;
      if (pk && pk.length) {
        const merged = pk.concat(kf).filter(k => k && !k.split);
        if (merged.length >= 2) kf = merged;
      }
    }
    if (kf.some(k => k && k.sb)) { const un = kf.filter(k => k && !k.sb); if (un.length >= 2) kf = un; }
    let i = -1;
    for (let j = 0; j < kf.length; j++) { if (kf[j].t <= t) i = j; else break; }
    if (i <= 0) return 0;
    const jump = kf[i].v - kf[i - 1].v;
    if (!jump) return 0;
    const dt = t - kf[i].t;
    if (dt < 0) return 0;
    const elastic = num(params.elastic, 0.5), freq = num(params.freq, 3), decay = num(params.decay, 4);
    const d = jump * elastic * Math.exp(-decay * dt) * Math.sin(2 * Math.PI * freq * dt);
    return isFinite(d) ? d : 0;
  }
  function audioDelta(params, t) {
    const sync = FM.audioEnvelopeSync;
    if (!sync) return 0;
    const scene = FM.scene; if (!scene) return 0;
    const srcId = params.sourceId;
    if (typeof srcId !== 'string' || !srcId) return 0;
    const src = FM.clipAt ? FM.clipAt(scene, srcId, t) : FM.layerById(scene, srcId);
    if (!src) return 0;
    const band = BANDS[params.band] ? params.band : 'overall';
    const gain = num(params.gain, 1);
    const smooth = clamp(num(params.smooth, 0.4), 0, 1);
    const attack = 0.005 + smooth * 0.055, release = 0.03 + smooth * 0.37;
    const env = sync(src, { band: band, gain: gain, attack: attack, release: release });
    if (!env) return 0;
    const sampleAt = FM.audioEnvelopeSampleAt || sampleEnvFallback;
    const e = sampleAt(env, t);
    const d = num(params.amount, 0) * (isFinite(e) ? e : 0);
    return isFinite(d) ? d : 0;
  }
  function sampleEnvFallback(env, t) {
    if (!env) return 0;
    const cs = env.clipStart || 0, cd = env.clipDur || 0;
    if (!(t >= cs) || t > cs + cd) return 0;
    const vals = env.values, n = vals ? vals.length : 0;
    if (!n) return 0;
    if (n === 1) return vals[0] > 0 ? vals[0] : 0;
    const fps = env.fps || 30, f = (t - cs) * fps;
    if (f <= 0) return vals[0] > 0 ? vals[0] : 0;
    if (f >= n - 1) return vals[n - 1] > 0 ? vals[n - 1] : 0;
    const i = f | 0, frac = f - i, a = vals[i], b = vals[i + 1], v = a + (b - a) * frac;
    return v > 0 ? v : 0;
  }
  function followTarget(scene, id, t) {
    return FM.refLayerAt ? FM.refLayerAt(scene, id, t) : FM.layerById(scene, id);
  }
  function followValue(layer, key, base, t, params, seen) {
    const scene = FM.scene;
    if (!scene) return base;
    const targetId = params.targetId;
    if (typeof targetId !== 'string' || !targetId || targetId === layer.id) return base;
    if (seen && seen.has && seen.has(targetId)) return base;
    const mult = num(params.mult, 1), offset = num(params.offset, 0), delay = num(params.delay, 0);
    const target = followTarget(scene, targetId, t - delay);
    if (!target || !target.transform) return base;
    const raw = FM.evalProp(target.transform[key], t - delay);
    const tv = (typeof raw === 'number' && isFinite(raw)) ? raw : 0;
    const v = mult * tv + offset;
    return isFinite(v) ? v : base;
  }
  FM.behaviorValue = function (layer, key, base, t, seen) {
    const bs = layer && layer.behaviors;
    if (!bs || !bs.length) return base;
    let replaced = base, add = 0, touched = false;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (!b || b.enabled === false || b.prop !== key || !hasOwn(REG, b.type)) continue;
      touched = true;
      const params = b.params || {};
      if (b.type === 'follow') {
        const v = followValue(layer, key, base, t, params, seen);
        if (isFinite(v)) replaced = v;
        continue;
      }
      let d = 0;
      if (b.type === 'wiggle') d = wiggleDelta(params, t);
      else if (b.type === 'oscillate') d = oscillateDelta(params, t);
      else if (b.type === 'bounce') d = bounceDelta(layer, key, params, t);
      else if (b.type === 'audio') d = audioDelta(params, t);
      if (isFinite(d)) add += d;
    }
    if (!touched) return base;
    const out = replaced + add;
    return isFinite(out) ? out : base;
  };
  FM.layerOpacity = function (layer, t) {
    const a = clamp01(FM.behaviorValue(layer, 'opacity', FM.evalProp(layer.transform.opacity, t), t));
    return layer.__trA == null ? a : a * layer.__trA;
  };
})(window.FM);
