window.FM = window.FM || {};
(function (FM) {
  'use strict';
  let _ac = null;
  FM.audioCtx = function () {
    FM.playbackSession();
    if (!_ac) { const AC = window.AudioContext || window.webkitAudioContext; _ac = new AC(); }
    if (_ac.state === 'suspended') _ac.resume();
    else if (_ac.state === 'interrupted') _ac.resume().catch(() => {});
    return _ac;
  };
  FM.playbackSession = function () {
    let s = null;
    try { s = navigator.audioSession; } catch (e) { s = null; }
    if (!s) return false;
    try {
      if (FM.voiceRec && FM.voiceRec.micLive && FM.voiceRec.micLive()) return false;
      if (s.type === 'auto') s.type = 'playback';
      return s.type === 'playback';
    } catch (e) { return false; }
  };
  FM.audioCtxIfAny = function () { return _ac; };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dbToLin(db) { return Math.pow(10, db / 20); }
  function hardKneeMakeupCancel(thresholdDb, ratio) {
    const r = ratio > 1 ? ratio : 1;
    return dbToLin(0.6 * (1 - 1 / r) * Math.min(0, thresholdDb));
  }
  FM._hardKneeMakeupCancel = hardKneeMakeupCancel;
  function makeupCancel(thresholdDb, kneeDb, ratio) {
    const lt = dbToLin(thresholdDb), slope = 1 / (ratio > 1 ? ratio : 1);
    const lin2db = x => 20 * Math.log10(x);
    const knee = (x, k) => (x < lt ? x : lt + (1 - Math.exp(-k * (x - lt))) / k);
    const slopeAt = (x, k) => { if (x < lt) return 1; const x2 = x * 1.001; return (lin2db(knee(x2, k)) - lin2db(knee(x, k))) / (lin2db(x2) - lin2db(x)); };
    const kneeEnd = dbToLin(thresholdDb + kneeDb);
    let lo = 0.1, hi = 10000, k = 5;
    for (let i = 0; i < 15; i++) { if (slopeAt(kneeEnd, k) < slope) hi = k; else lo = k; k = Math.sqrt(lo * hi); }
    const yEnd = lin2db(knee(kneeEnd, k));
    const full = 1 < kneeEnd ? knee(1, k) : dbToLin(yEnd + slope * (0 - (thresholdDb + kneeDb)));
    return Math.pow(full, 0.6);
  }
  FM._compMakeupCancel = makeupCancel;
  function limHoldLin(ceilingDb) { return dbToLin(Math.min(0, (1 - 1 / 20) * Math.min(0, ceilingDb) + 1)); }
  function lookaheadSecs(ctx) { return Math.min(1023, Math.floor(0.006 * ctx.sampleRate)) / ctx.sampleRate; }
  const HARD_CLIP = new Float32Array([-1, 1]);
  const OVERSAMPLE_FRAMES = { none: 0, '2x': 128, '4x': 192 };
  function oversampleSecs(ctx, over) { return (OVERSAMPLE_FRAMES[over] || 0) / ctx.sampleRate; }
  function dryLine(make, secs) { const n = make(0.1); n.delayTime.value = secs; return n; }
  const LIM_CLIP_OVER = '4x';
  function curveFrom(fn, n) {
    n = n || 4096;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1)) * 2 - 1);
    return c;
  }
  function driveCurve(drive) {
    const k = clamp(drive, 0, 100) * 0.35;
    if (k < 1e-3) return curveFrom(x => x);
    const norm = Math.tanh(k);
    return curveFrom(x => Math.tanh(k * x) / norm);
  }
  const DIST_TYPES = [[0, 'Soft'], [1, 'Hard clip'], [2, 'Tube'], [3, 'Fuzz'], [4, 'Wavefold'], [5, 'Rectify']];
  const DIST_DC = [false, false, true, true, false, true];
  const TUBE_B = 0.2;
  function distCurve(type, drive) {
    const k = clamp(drive, 0, 100) * 0.35;
    switch (type) {
      case 1: return curveFrom(x => clamp((1 + k) * x, -1, 1));
      case 2: {
        if (k < 1e-3) return curveFrom(x => x);
        const f = x => Math.tanh(k * x + TUBE_B) - Math.tanh(TUBE_B), n = Math.max(Math.abs(f(1)), Math.abs(f(-1)));
        return curveFrom(x => f(x) / n);
      }
      case 3: {
        const g = 1 + 3 * k, np = 1 - Math.exp(-g), nn = 1 - Math.exp(-1.6 * g);
        return curveFrom(x => (x >= 0 ? (1 - Math.exp(-g * x)) / np : -0.75 * (1 - Math.exp(1.6 * g * x)) / nn));
      }
      case 4: { const g = 1 + k / 5; return curveFrom(x => Math.sin(Math.PI / 2 * g * x)); }
      case 5: { if (k < 1e-3) return curveFrom(x => Math.abs(x)); const n = Math.tanh(k); return curveFrom(x => Math.abs(Math.tanh(k * x) / n)); }
      default: return driveCurve(drive);
    }
  }
  function distGain0(type, drive) {
    const k = clamp(drive, 0, 100) * 0.35;
    switch (type) {
      case 1: return 1 + k;
      case 2: { if (k < 1e-3) return 1; const t = Math.tanh(TUBE_B), n = Math.max(Math.abs(Math.tanh(k + TUBE_B) - t), Math.abs(Math.tanh(-k + TUBE_B) - t)); return k * (1 - t * t) / n; }
      case 3: { const g = 1 + 3 * k; return (g / (1 - Math.exp(-g)) + 0.75 * 1.6 * g / (1 - Math.exp(-1.6 * g))) / 2; }
      case 4: return Math.PI / 2 * (1 + k / 5);
      default: return k < 1e-3 ? 1 : k / Math.tanh(k);
    }
  }
  const _crushCache = {};
  function crushCurve(bits) {
    const b = Math.round(clamp(bits, 1, 16));
    if (_crushCache[b]) return _crushCache[b];
    const step = 2 / Math.pow(2, b);
    return (_crushCache[b] = curveFrom(x => Math.round(x / step) * step, b <= 10 ? 8192 : Math.pow(2, b) * 8 + 1));
  }
  function lofiCurve(amount) {
    const a = clamp(amount, 0, 1);
    const step = 2 / Math.pow(2, Math.max(2, Math.round(16 - a * 10)));
    const k = a * 3;
    const norm = Math.tanh(k) || 1;
    return curveFrom(x => { const q = Math.round(x / step) * step; return k < 1e-3 ? q : Math.tanh(k * q) / norm; }, 8192);
  }
  const BITE = curveFrom(x => Math.tanh(1.8 * x) / Math.tanh(1.8));
  const WAH_RECTIFY = curveFrom(x => Math.abs(x), 2049);
  const WAH_CLAMP = curveFrom(x => clamp(x, 0, 1), 2049);
  const WAH_FOLLOW_HZ = 12;
  function gritCurve(grit) {
    const g = clamp(grit, 0, 100);
    if (g === 30) return BITE;
    const k = g * 6 / 100;
    if (k < 1e-3) return curveFrom(x => x);
    const n = Math.tanh(k);
    return curveFrom(x => Math.tanh(k * x) / n);
  }
  const SQUELCH_RECT = curveFrom(x => Math.abs(x), 4097);
  const SQUELCH_PUSH = 32;
  const SQUELCH_KNEE = curveFrom(x => { const u = clamp((x - 0.128) / (0.384 - 0.128), 0, 1); return u * u * (3 - 2 * u); }, 1025);
  const _noiseCache = {};
  function noiseBuffer(ctx, secs, seed) {
    const sr = ctx.sampleRate, key = secs + '|' + seed + '|' + sr;
    if (_noiseCache[key]) return _noiseCache[key];
    const len = Math.max(2, Math.round(sr * secs)), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), r = rng(seed);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    return (_noiseCache[key] = buf);
  }
  const PINK_RMS = 0.25, CRACKLE_PER_SEC = 12;
  const _bedCache = {};
  function pinkBuffer(ctx, secs, seed) {
    const sr = ctx.sampleRate, key = 'pink|' + secs + '|' + seed + '|' + sr;
    if (_bedCache[key]) return _bedCache[key];
    const len = Math.max(2, Math.round(sr * secs)), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), r = rng(seed);
    const w = new Float64Array(len), y = new Float64Array(len);
    for (let i = 0; i < len; i++) w[i] = r() * 2 - 1;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, e = 0;
    for (let lap = 0; lap < 2; lap++) {
      for (let i = 0; i < len; i++) {
        const x = w[i];
        b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
        b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
        const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362;
        b6 = x * 0.115926;
        if (lap) { y[i] = p; e += p * p; }
      }
    }
    const k = PINK_RMS / Math.sqrt(Math.max(1e-30, e / len));
    for (let i = 0; i < len; i++) d[i] = y[i] * k;
    return (_bedCache[key] = buf);
  }
  function crackleBuffer(ctx, secs, seed) {
    const sr = ctx.sampleRate, key = 'crackle|' + secs + '|' + seed + '|' + sr;
    if (_bedCache[key]) return _bedCache[key];
    const len = Math.max(2, Math.round(sr * secs)), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), r = rng(seed);
    const acc = new Float64Array(len), n = Math.max(1, Math.round(secs * CRACKLE_PER_SEC));
    for (let k = 0; k < n; k++) {
      const at = Math.floor(r() * len), dur = Math.max(2, Math.round(sr * (0.0002 + 0.0013 * r()))), u = r();
      const lvl = 0.08 + 0.92 * u * u * u * u;
      for (let i = 0; i < dur; i++) acc[(at + i) % len] += lvl * (r() * 2 - 1) * Math.exp(-5 * i / dur);
    }
    let pk = 0;
    for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(acc[i]));
    const g = pk > 0 ? 1 / pk : 0;
    for (let i = 0; i < len; i++) d[i] = acc[i] * g;
    return (_bedCache[key] = buf);
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const _irCache = {};
  const DAMP_HZ = 600;
  function dampIR(d, sr, dmp) {
    const len = d.length, top = Math.log(4 * sr), bot = Math.log(DAMP_HZ);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const u = dmp * i / len, a = 1 - Math.exp(-2 * Math.PI * Math.exp(bot * u + top * (1 - u)) / sr);
      y += a * (d[i] - y);
      d[i] = y;
    }
  }
  function impulse(ctx, size, decay, damping) {
    const sr = ctx.sampleRate, dmp = damping > 0 ? Math.min(1, damping) : 0;
    const key = size.toFixed(3) + '|' + decay.toFixed(3) + '|' + sr + (dmp > 0 ? '|' + dmp.toFixed(3) : '');
    if (_irCache[key]) return _irCache[key];
    const len = Math.max(1, Math.floor(sr * decay));
    const buf = ctx.createBuffer(2, len, sr);
    const density = 0.1 + size * 0.9;
    const pow = 2.4 - size * 1.4;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const r = rng(Math.floor(size * 1e4) * 31 + Math.floor(decay * 1e4) * 7 + ch * 977 + 1);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, pow);
        d[i] = r() < density ? (r() * 2 - 1) * env : 0;
      }
      if (dmp > 0) dampIR(d, sr, dmp);
    }
    const keys = Object.keys(_irCache);
    if (keys.length > 12) delete _irCache[keys[0]];
    _irCache[key] = buf;
    return buf;
  }
  const RND8 = (function () { const r = rng(0x5eed8); const v = []; for (let i = 0; i < 8; i++) v.push(r() * 2 - 1); return v; })();
  const SAW_FALL = 0.02;
  function sawUp(p) {
    const u = (p + 0.5) - Math.floor(p + 0.5) - 0.5, edge = 0.5 - SAW_FALL / 2;
    if (u >= -edge && u <= edge) return u / edge;
    const d = u > edge ? u - edge : u + 0.5 + SAW_FALL / 2;
    return 1 - 2 * d / SAW_FALL;
  }
  const LFO_WAVE = {
    sine: p => Math.sin(2 * Math.PI * p),
    ramp: p => p,
    win: p => Math.sin(Math.PI * p),
    hann: p => 0.5 - 0.5 * Math.cos(2 * Math.PI * p),
    tri: p => (p < 0.25 ? 4 * p : (p < 0.75 ? 2 - 4 * p : 4 * p - 4)),
    square: p => Math.tanh(6 * Math.sin(2 * Math.PI * p)) / Math.tanh(6),
    sawup: sawUp,
    sawdown: p => -sawUp(p),
    random: p => {
      const x = p * 8, j = Math.min(7, Math.floor(x)), f = x - j, prev = RND8[(j + 7) % 8];
      return f < 0.2 ? prev + (RND8[j] - prev) * (0.5 - 0.5 * Math.cos(Math.PI * f / 0.2)) : RND8[j];
    },
  };
  function waveFn(name) {
    if (name.indexOf('back:') !== 0) return LFO_WAVE[name];
    const f = LFO_WAVE[name.slice(5)] || LFO_WAVE.sine;
    return p => Math.min(1, Math.max(0, -2 * f(p)));
  }
  const _lfoCache = {};
  function lfoBuffer(ctx, wave, secs) {
    const sr = ctx.sampleRate;
    const key = wave + '|' + secs.toFixed(4) + '|' + sr;
    if (_lfoCache[key]) return _lfoCache[key];
    const len = Math.max(2, Math.round(sr * secs));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0), fn = waveFn(wave);
    for (let i = 0; i < len; i++) d[i] = fn(i / len);
    const keys = Object.keys(_lfoCache);
    if (keys.length > 12) delete _lfoCache[keys[0]];
    _lfoCache[key] = buf;
    return buf;
  }
  function shop(ctx) {
    const nodes = [], oscs = [], lfos = [];
    return {
      nodes: nodes, oscs: oscs, lfos: lfos,
      gain: function (v) { const n = ctx.createGain(); if (v != null) n.gain.value = v; nodes.push(n); return n; },
      adder: function (to) {
        let tail = to, any = false;
        return function (src) {
          if (any) { const n = ctx.createGain(); nodes.push(n); n.connect(tail); tail = n; }
          any = true; src.connect(tail);
        };
      },
      delay: function (max) { const n = ctx.createDelay(max || 1); nodes.push(n); return n; },
      biquad: function (type, freq, q, gain) { const n = ctx.createBiquadFilter(); n.type = type; if (freq != null) n.frequency.value = freq; if (q != null) n.Q.value = q; if (gain != null) n.gain.value = gain; nodes.push(n); return n; },
      shaper: function (curve, over) { const n = ctx.createWaveShaper(); if (curve) n.curve = curve; n.oversample = over || 'none'; nodes.push(n); return n; },
      panner: function (v) { const n = ctx.createStereoPanner(); if (v != null) n.pan.value = v; nodes.push(n); return n; },
      comp: function () { const n = ctx.createDynamicsCompressor(); nodes.push(n); return n; },
      convolver: function () { const n = ctx.createConvolver(); nodes.push(n); return n; },
      splitter: function (c) { const n = ctx.createChannelSplitter(c || 2); nodes.push(n); return n; },
      merger: function (c) { const n = ctx.createChannelMerger(c || 2); nodes.push(n); return n; },
      lfo: function (hz, spec) {
        spec = spec || {};
        const secs = spec.buffer ? spec.buffer.duration : (spec.secs || 1);
        const n = ctx.createBufferSource();
        n.buffer = spec.buffer || lfoBuffer(ctx, spec.wave || 'sine', secs);
        n.loop = true;
        n.playbackRate.value = hz * secs;
        nodes.push(n); oscs.push(n);
        lfos.push({ n: n, hz: hz, key: spec.key || null, mul: spec.mul || 1, phase: spec.phase || 0, hzOf: spec.hzOf || null, cycOf: spec.cycOf || null });
        return n;
      },
      noise: function (secs, seed) {
        const n = ctx.createBufferSource();
        n.buffer = noiseBuffer(ctx, secs, seed);
        n.loop = true;
        nodes.push(n); oscs.push(n);
        lfos.push({ n: n, hz: 1 / n.buffer.duration, key: null, mul: 1, phase: 0 });
        return n;
      },
      bed: function (buf) {
        const n = ctx.createBufferSource();
        n.buffer = buf;
        n.loop = true;
        nodes.push(n); oscs.push(n);
        lfos.push({ n: n, hz: 1 / buf.duration, key: null, mul: 1, phase: 0 });
        return n;
      },
    };
  }
  let HELD = false;
  const WROTE = new WeakMap();
  function unit(o) {
    const aps = o.params || {}, xf = o.xf || {}, custom = o.custom || {};
    return {
      input: o.input, output: o.output,
      window: o.window || null,
      meter: o.meter || null,
      param: function (key) { return (aps[key] && !xf[key]) ? aps[key] : null; },
      set: function (key, v, when, sceneT) {
        const ap = aps[key];
        if (ap) { put(ap, xf[key] ? xf[key](v) : v, when, false); return; }
        if (custom[key]) custom[key](v, when, false, sceneT);
      },
      ramp: function (key, v, when, sceneT) {
        const ap = aps[key];
        if (ap) { put(ap, xf[key] ? xf[key](v) : v, when, true); return; }
        if (custom[key]) custom[key](v, when, true, sceneT);
      },
      arm: function (sceneAtStart, rateFor) {
        const list = o.lfos || [];
        for (let i = 0; i < list.length; i++) {
          const l = list[i];
          const hz = l.hzOf ? l.hzOf(rateFor) * l.mul : (l.key ? rateFor(l.key) * l.mul : l.hz);
          const own = l.cycOf ? l.cycOf(sceneAtStart) : null;
          const cyc = (typeof own === 'number' && isFinite(own) ? own : (isFinite(hz) ? hz : 0) * sceneAtStart) + l.phase;
          const ph = isFinite(cyc) ? cyc - Math.floor(cyc) : 0;
          try { l.n.start(l.n.context.currentTime, ph * l.n.buffer.duration); } catch (e) {}
        }
      },
      dispose: function () {
        (o.oscs || []).forEach(n => { try { n.stop(); } catch (e) {} });
        (o.nodes || []).forEach(n => { try { n.disconnect(); } catch (e) {} });
      },
    };
  }
  function multi(list) {
    return function (v, when, ramp) {
      for (let i = 0; i < list.length; i++) {
        if (typeof list[i] === 'function') { list[i](v, when, ramp); continue; }
        const ap = list[i][0], f = list[i][1];
        const x = typeof f === 'function' ? f(v) : v * (f == null ? 1 : f);
        put(ap, x, when, ramp);
      }
    };
  }
  function bypassPair(s, from, nodeIn, nodeOut, on) {
    const gOn = s.gain(on ? 1 : 0), gOff = s.gain(on ? 0 : 1), sum = s.gain(1);
    from.connect(nodeIn); nodeOut.connect(gOn); gOn.connect(sum);
    from.connect(gOff); gOff.connect(sum);
    return { out: sum, gOn: gOn, gOff: gOff };
  }
  const PAIR_FADE = 0.02;
  function pairTargets(pair, isOn) {
    const on = pair.gOn.gain, off = pair.gOff.gain;
    let target = null, from = 0, t0 = 0, t1 = 0;
    return [function (v, when, ramp) {
      const x = isOn(v) ? 1 : 0;
      if (ramp || target === null || (x === target && when >= t1)) {
        if (!ramp && HELD && target !== null) return;
        if (ramp) { on.linearRampToValueAtTime(x, when); off.linearRampToValueAtTime(1 - x, when); }
        else { on.setValueAtTime(x, when); off.setValueAtTime(1 - x, when); }
        target = from = x; t0 = t1 = when;
        return;
      }
      if (x === target) return;
      const cur = when >= t1 ? target : from + (target - from) * (when - t0) / (t1 - t0);
      on.cancelScheduledValues(when); off.cancelScheduledValues(when);
      on.setValueAtTime(cur, when); off.setValueAtTime(1 - cur, when);
      on.linearRampToValueAtTime(x, when + PAIR_FADE); off.linearRampToValueAtTime(1 - x, when + PAIR_FADE);
      from = cur; target = x; t0 = when; t1 = when + PAIR_FADE;
    }];
  }
  const CU_ROUTES = [[1, 0, 0, 1], [0.5, 0.5, 0.5, 0.5], [1, 0, 1, 0], [0, 1, 0, 1], [0, 1, 1, 0]];
  const cuBalL = b => (b > 0 ? 1 - b : 1), cuBalR = b => (b < 0 ? 1 + b : 1);
  const cuSign = v => [v >= 0.5 ? -1 : 1];
  function cuFade(aps, valuesOf) {
    let target = null, from = null, t0 = 0, t1 = 0;
    return function (v, when, ramp) {
      const x = valuesOf(v);
      const same = target !== null && x.every((y, i) => y === target[i]);
      if (ramp || target === null || (same && when >= t1)) {
        if (!ramp && HELD && target !== null) return;
        for (let i = 0; i < aps.length; i++) put(aps[i], x[i], when, ramp);
        target = from = x; t0 = t1 = when;
        return;
      }
      if (same) return;
      const k = when >= t1 ? 1 : (when - t0) / (t1 - t0);
      const cur = target.map((y, i) => from[i] + (y - from[i]) * k);
      for (let i = 0; i < aps.length; i++) {
        aps[i].cancelScheduledValues(when); aps[i].setValueAtTime(cur[i], when);
        aps[i].linearRampToValueAtTime(x[i], when + PAIR_FADE);
        WROTE.delete(aps[i]);
      }
      from = cur; target = x; t0 = when; t1 = when + PAIR_FADE;
    };
  }
  const BUTTERWORTH_DB = 20 * Math.log10(Math.SQRT1_2);
  function msWidth(s, w0) {
    const msIn = s.gain(1);
    msIn.channelCount = 2; msIn.channelCountMode = 'explicit'; msIn.channelInterpretation = 'speakers';
    const split = s.splitter(2), merge = s.merger(2);
    const mid = s.gain(0.5);
    split.connect(mid, 0); split.connect(mid, 1);
    const sP = s.gain(0.5), sN = s.gain(-0.5), side = s.gain(1);
    split.connect(sP, 0); split.connect(sN, 1); sP.connect(side); sN.connect(side);
    const wG = s.gain(w0), wN = s.gain(-1);
    side.connect(wG); wG.connect(wN);
    mid.connect(merge, 0, 0); wG.connect(merge, 0, 0);
    mid.connect(merge, 0, 1); wN.connect(merge, 0, 1);
    msIn.connect(split);
    return { input: msIn, output: merge, w: wG };
  }
  function put(ap, x, when, ramp) {
    if (ramp) { ap.linearRampToValueAtTime(x, when); WROTE.delete(ap); return; }
    if (HELD && WROTE.get(ap) === x) return;
    ap.setValueAtTime(x, when);
    WROTE.set(ap, x);
  }
  const DE_Q = Math.SQRT1_2, DE_SMOOTH_HZ = 100, DE_RMAX = 4;
  const DE_CAL = (Math.sqrt(17) / 4) * (Math.PI / 2);
  const DE_HOW = curveFrom(x => { const e = clamp(Math.log2(Math.max(1e-9, x * DE_RMAX)), 0, 1); return e * e * (3 - 2 * e); }, 4097);
  function deOver(db) { return DE_CAL / (dbToLin(db) * DE_RMAX); }
  function deDepth(db) { return 1 - dbToLin(-db); }
  const FLANGE_TAPS = 16, PHASE_PASSES = 6;
  const FLANGE_MANUAL = 4;
  const CHORUS_TAPS = 8;
  const AUTOPAN_BEHIND_CENTS = 1200 * Math.log2(20000 / 4000), AUTOPAN_ROOM = 0.15;
  const LOFI_WOW = [0.5, 0.0025], LOFI_FLUTTER = [8, 0.00025], LOFI_HISS = 0.2, LOFI_CRACKLE = 0.3;
  function inUse(raw) { return (FM.isAnimated(raw) || (typeof raw === 'number' && raw > 0)) ? 1 : 0; }
  function powOf(k) { return function (v) { return Math.pow(v, k); }; }
  function valueAt(inst, p, t) {
    const raw = inst && inst.params ? inst.params[p.key] : undefined;
    let v = FM.isAnimated(raw) ? FM.evalProp(raw, t) : raw;
    if (typeof v !== 'number' || !isFinite(v)) v = p.legacy !== undefined ? p.legacy : p.def;
    v = clamp(v, p.min, p.max);
    if (p.options) {
      let best = p.options[0][0];
      for (let i = 1; i < p.options.length; i++) if (Math.abs(p.options[i][0] - v) < Math.abs(best - v)) best = p.options[i][0];
      return best;
    }
    if (p.toggle) return v >= 0.5 ? 1 : 0;
    return v;
  }
  function staticOf(inst, type, key) {
    const ps = (REG[type] && REG[type].params) || [];
    for (let i = 0; i < ps.length; i++) if (ps[i].key === key) return valueAt(inst, ps[i], 0);
    return 0;
  }
  function paramOf(type, key) { return ((REG[type] && REG[type].params) || []).filter(p => p.key === key)[0]; }
  function initNum(inst, key, dflt, lo, hi) {
    let v = inst && inst.params ? inst.params[key] : undefined;
    if (FM.isAnimated(v)) v = FM.evalProp(v, 0);
    if (typeof v !== 'number' || !isFinite(v)) v = dflt;
    return clamp(v, lo, hi);
  }
  function wetDry(s, inst, key, dflt) {
    const v = initNum(inst, key, dflt, 0, 1);
    const dry = s.gain(1 - v), wet = s.gain(v);
    return { dry: dry, wet: wet, set: multi([[wet.gain, null], [dry.gain, x => 1 - x]]) };
  }
  function curveBank(s, input, dest, makeCurve, lo, hi, steps, over) {
    const N = Math.max(3, steps || 12);
    let built = null, muted = false;
    function ensure() {
      if (built) return built;
      FM._curveBanksBuilt = (FM._curveBanksBuilt || 0) + 1;
      built = [];
      for (let i = 0; i < N; i++) {
        const v = lo + (hi - lo) * (i / (N - 1));
        const n = s.shaper(makeCurve(v), over || '4x');
        const g = s.gain(0);
        input.connect(n); n.connect(g); g.connect(dest);
        built.push({ v: v, g: g.gain });
      }
      return built;
    }
    return {
      at: function (v, when, ramp, staticGain) {
        const b = ensure();
        if (!muted) { muted = true; try { staticGain.setValueAtTime(0, Math.max(0, when)); } catch (e) {} }
        const span = (hi - lo) / (N - 1);
        let idx = Math.floor((v - lo) / span);
        if (idx < 0) idx = 0; if (idx > N - 2) idx = N - 2;
        const w = Math.max(0, Math.min(1, (v - b[idx].v) / span));
        for (let i = 0; i < N; i++) {
          const target = i === idx ? 1 - w : (i === idx + 1 ? w : 0);
          try { ramp ? b[i].g.linearRampToValueAtTime(target, when) : b[i].g.setValueAtTime(target, when); } catch (e) {}
        }
      },
    };
  }

  function P(key, label, min, max, step, def, unit, kf) {
    return { key: key, label: label, min: min, max: max, step: step, def: def, unit: unit || '', keyframable: !!kf };
  }
  function CHOICE(key, label, options, def, o) {
    const vals = options.map(x => x[0]);
    return Object.assign({ key: key, label: label, min: Math.min.apply(null, vals), max: Math.max.apply(null, vals), step: 1, def: def, unit: '', keyframable: false, options: options }, o || {});
  }
  function TOGGLE(key, label, def, o) {
    return Object.assign({ key: key, label: label, min: 0, max: 1, step: 1, def: def, unit: '', keyframable: false, toggle: true }, o || {});
  }
  const LFO_SHAPES = [[0, 'Sine'], [1, 'Triangle'], [2, 'Square'], [3, 'Saw up'], [4, 'Saw down'], [5, 'Random']];
  const SHAPE_WAVES = ['sine', 'tri', 'square', 'sawup', 'sawdown', 'random'];
  const SHAPE = () => CHOICE('shape', 'Shape', LFO_SHAPES, 0, { rebuild: true });
  function waveOf(inst, type) { return SHAPE_WAVES[staticOf(inst, type, 'shape')] || 'sine'; }
  const PCT = p => Object.assign(p, { percent: true });
  const MIX = def => PCT(P('mix', 'Mix', 0, 1, 0.01, def, '', true));
  const NOTES = [[0, '1/1'], [1, '1/2'], [2, '1/4'], [3, '1/8'], [4, '1/8·'], [5, '1/8T'], [6, '1/16']];
  const NOTE_OF_BAR = [1, 1 / 2, 1 / 4, 1 / 8, 3 / 16, 1 / 12, 1 / 16];
  const TEMPO_MIN = 40;
  function syncSecs(inst, type) {
    const bpm = staticOf(inst, type, 'bpm');
    return bpm > 0 ? (60 / Math.max(TEMPO_MIN, bpm)) * 4 * NOTE_OF_BAR[staticOf(inst, type, 'note')] : null;
  }
  function TEMPO(type, key, lo, hi, noteDef) {
    const rate = key === 'rate';
    const readout = function (inst) {
      const s = syncSecs(inst, type);
      if (s == null) return '';
      const raw = rate ? 1 / s : s, v = clamp(raw, lo, hi), lim = Math.abs(v - raw) > 1e-9 ? ' (as far as it goes)' : '';
      return '= ' + (rate ? v.toFixed(2) + ' Hz' : (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s')) + lim;
    };
    return [Object.assign(P('bpm', 'Tempo', 0, 240, 1, 0, 'BPM', false), { offUntil: TEMPO_MIN }),
      CHOICE('note', 'Note', NOTES, noteDef == null ? 2 : noteDef, { overriddenBy: 'bpm', deadAt: 0, deadAtText: 'Off', readout: readout, readoutBy: ['bpm'] })];
  }
  const SYNCED = p => Object.assign(p, { overriddenBy: 'bpm', liveWhen: 0, liveWhenText: 'Off' });
  function tempoSync(inst, type, key, lo, hi, write) {
    const pd = paramOf(type, key), rate = key === 'rate';
    const now = function (sceneT, own) {
      const s = syncSecs(inst, type);
      if (s != null) return clamp(rate ? 1 / s : s, lo, hi);
      return own !== undefined ? own : valueAt(inst, pd, isFinite(sceneT) ? sceneT : 0);
    };
    const o = { now: now, hzOf: rf => { const s = syncSecs(inst, type); return s != null ? clamp(1 / s, lo, hi) : rf(key); } };
    o[key] = function (v, when, ramp, sceneT) { write(now(sceneT, v), when, ramp, sceneT); };
    o.bpm = o.note = function (v, when, ramp, sceneT) { write(now(sceneT), when, ramp, sceneT); };
    return o;
  }
  const DEAD0 = (p, by) => Object.assign(p, { overriddenBy: by, deadAt: 0 });
  const HUM_MAX = 8, HUM_DB = 60, HUM_TOP = 0.45;
  function humCut(a) { return a >= 1 ? 1 : (a <= 0 ? 0 : 1 - Math.pow(10, -HUM_DB * a / 20)); }

  const DEFS = [];
  const SLOPES_DB = [[12, '12 dB'], [24, '24 dB'], [36, '36 dB'], [48, '48 dB']];
  const SLOPES_WORDS = [[12, 'Gentle'], [24, 'Steep'], [36, 'Steeper'], [48, 'Steepest']];
  function bwStageDb(N) {
    const out = [];
    for (let k = 1; k <= N; k++) out.push(20 * Math.log10(1 / (2 * Math.cos((2 * k - 1) * Math.PI / (4 * N)))));
    return out;
  }
  function filterDef(type, label, biq, fMin, fMax, fDef, qMin, qMax, qDef) {
    const lphp = biq === 'lowpass' || biq === 'highpass';
    return {
      type: type, label: label, category: 'eq',
      params: [P('freq', 'Frequency', fMin, fMax, 1, fDef, 'Hz', true), P('q', 'Resonance', qMin, qMax, 0.1, qDef, '', true),
        CHOICE('slope', 'Slope', lphp ? SLOPES_DB : SLOPES_WORDS, 12, { rebuild: true })],
      build: function (ctx, inst) {
        const s = shop(ctx);
        const N = Math.max(1, Math.round(staticOf(inst, type, 'slope') / 12));
        if (N === 1) {
          const n = s.biquad(biq, fDef, qDef);
          return unit({ input: n, output: n, nodes: s.nodes, oscs: s.oscs, params: { freq: n.frequency, q: n.Q } });
        }
        const bw = bwStageDb(N), st = [];
        for (let i = 0; i < N; i++) st.push(s.biquad(biq, fDef, (lphp && i < N - 1) ? bw[i] : qDef));
        for (let i = 1; i < N; i++) st[i - 1].connect(st[i]);
        const qOf = lphp ? [st[N - 1]] : st;
        return unit({ input: st[0], output: st[N - 1], nodes: s.nodes, oscs: s.oscs,
          custom: { freq: multi(st.map(n => [n.frequency, null])), q: multi(qOf.map(n => [n.Q, null])) } });
      },
    };
  }
  const GEQ_BANDS = [[31.25, 'hz31', '31 Hz'], [62.5, 'hz62', '62 Hz'], [125, 'hz125', '125 Hz'], [250, 'hz250', '250 Hz'], [500, 'hz500', '500 Hz'],
    [1000, 'hz1k', '1 kHz'], [2000, 'hz2k', '2 kHz'], [4000, 'hz4k', '4 kHz'], [8000, 'hz8k', '8 kHz'], [16000, 'hz16k', '16 kHz']];
  const GEQ_Q = 1;
  function geqSet(a) { const o = {}; GEQ_BANDS.forEach((b, i) => { o[b[1]] = a[i]; }); return o; }
  DEFS.push({
    type: 'bassTreble', label: 'Bass & Treble', category: 'eq',
    params: [
      P('bass', 'Bass', -24, 24, 0.5, 0, 'dB', true), P('treble', 'Treble', -24, 24, 0.5, 0, 'dB', true),
      DEAD0(P('bassFreq', 'Bass at', 40, 500, 1, 200, 'Hz', true), 'bass'), DEAD0(P('trebleFreq', 'Treble at', 1000, 16000, 10, 3000, 'Hz', true), 'treble'),
    ],
    build: function (ctx) {
      const s = shop(ctx);
      const lo = s.biquad('lowshelf', 200, null, 0);
      const hi = s.biquad('highshelf', 3000, null, 0);
      lo.connect(hi);
      return unit({ input: lo, output: hi, nodes: s.nodes, oscs: s.oscs, params: { bass: lo.gain, treble: hi.gain, bassFreq: lo.frequency, trebleFreq: hi.frequency } });
    },
  }, {
    type: 'eq3', label: '3-Band EQ', category: 'eq',
    params: [
      P('low', 'Low', -24, 24, 0.5, 0, 'dB', true),
      P('mid', 'Mid', -24, 24, 0.5, 0, 'dB', true),
      P('high', 'High', -24, 24, 0.5, 0, 'dB', true),
      DEAD0(P('midFreq', 'Mid Freq', 200, 6000, 10, 1000, 'Hz', true), 'mid'),
      DEAD0(P('midWidth', 'Mid width', 0.1, 10, 0.1, 1, '×', true), 'mid'),
      DEAD0(P('lowFreq', 'Low at', 40, 1000, 1, 250, 'Hz', true), 'low'),
      DEAD0(P('highFreq', 'High at', 1000, 16000, 10, 4000, 'Hz', true), 'high'),
    ],
    build: function (ctx) {
      const s = shop(ctx);
      const lo = s.biquad('lowshelf', 250, null, 0);
      const mid = s.biquad('peaking', 1000, 1, 0);
      const hi = s.biquad('highshelf', 4000, null, 0);
      lo.connect(mid).connect(hi);
      return unit({
        input: lo, output: hi, nodes: s.nodes, oscs: s.oscs,
        params: { low: lo.gain, mid: mid.gain, high: hi.gain, midFreq: mid.frequency, midWidth: mid.Q, lowFreq: lo.frequency, highFreq: hi.frequency },
        xf: { midWidth: function (w) { return 1 / w; } },
      });
    },
  }, {
    type: 'graphiceq', label: 'Graphic EQ', category: 'eq',
    desc: 'Ten sliders an octave apart, from the deep bass at 31 Hz to the air at 16 kHz: push up or pull down the part you want.',
    params: GEQ_BANDS.map(b => P(b[1], b[2], -12, 12, 0.5, 0, 'dB', true)),
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), custom = {};
      let at = input;
      GEQ_BANDS.forEach(function (b) {
        const g0 = initNum(inst, b[1], 0, -12, 12);
        const bell = s.biquad('peaking', Math.min(b[0], ctx.sampleRate / 2), GEQ_Q, g0);
        const pair = bypassPair(s, at, bell, bell, g0 !== 0);
        custom[b[1]] = multi([[bell.gain, null]].concat(pairTargets(pair, v => v !== 0)));
        at = pair.out;
      });
      return unit({ input: input, output: at, nodes: s.nodes, oscs: s.oscs, custom: custom });
    },
  },
    filterDef('lowpass', 'Low-Pass', 'lowpass', 40, 20000, 8000, 0.1, 20, 1),
    filterDef('highpass', 'High-Pass', 'highpass', 20, 12000, 200, 0.1, 20, 1),
    filterDef('bandpass', 'Band-Pass', 'bandpass', 60, 12000, 1200, 0.1, 20, 2),
    filterDef('notch', 'Notch', 'notch', 40, 12000, 1000, 0.1, 30, 8),
  {
    type: 'humremove', label: 'Hum Remover', category: 'eq',
    desc: 'Cuts the steady hum of mains power and its harmonics: 50 Hz in Australia, 60 Hz in North America.',
    params: [
      DEAD0(CHOICE('mains', 'Mains', [[50, '50 Hz'], [60, '60 Hz']], 50, { rebuild: true, note: '50 Hz in Australia, New Zealand, Europe and most of Asia; 60 Hz in North America.' }), 'amount'),
      DEAD0(P('harmonics', 'Harmonics', 1, HUM_MAX, 1, 4, '', false), 'amount'),
      DEAD0(Object.assign(P('width', 'Width', 0.5, 10, 0.5, 2, 'Hz', true), { note: 'How wide the cut is at the mains frequency. The 2nd harmonic is cut twice as wide, the 3rd three times: mains drifts that way.' }), 'amount'),
      Object.assign(PCT(P('amount', 'Amount', 0, 1, 0.01, 1, '', true)), { note: '50 % takes the hum 30 dB down, 100 % all of it.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), out = s.gain(1);
      const mains = staticOf(inst, 'humremove', 'mains');
      const n0 = Math.round(initNum(inst, 'harmonics', 4, 1, HUM_MAX)), q0 = mains / initNum(inst, 'width', 2, 0.5, 10);
      const g0 = humCut(initNum(inst, 'amount', 1, 0, 1));
      const notches = [], switches = [];
      let at = input;
      for (let k = 1; k <= HUM_MAX && mains * k < HUM_TOP * ctx.sampleRate; k++) {
        const n = s.biquad('notch', mains * k, q0);
        const pair = bypassPair(s, at, n, n, k <= n0);
        notches.push(n);
        switches.push(pairTargets(pair, v => k <= Math.round(v))[0]);
        at = pair.out;
      }
      const keep = s.gain(1 - g0), cut = s.gain(g0);
      input.connect(keep); keep.connect(out);
      at.connect(cut); cut.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        custom: {
          harmonics: multi(switches),
          width: multi(notches.map(n => [n.Q, w => mains / w])),
          amount: multi([[cut.gain, humCut], [keep.gain, a => 1 - humCut(a)]]),
        } });
    },
  },
  {
    type: 'telephone', label: 'Telephone', category: 'eq',
    params: [
      CHOICE('style', 'Style', [[0, 'Phone'], [1, 'Radio'], [2, 'Megaphone'], [3, 'Walkie-talkie'], [4, 'Old radio']], 0, { sets: {
        0: { lowcut: 300, highcut: 3400, grit: 30, noise: 0 },
        1: { lowcut: 150, highcut: 5000, grit: 20, noise: 0 },
        2: { lowcut: 500, highcut: 2800, grit: 70, noise: 0 },
        3: { lowcut: 400, highcut: 2600, grit: 55, noise: 0.1 },
        4: { lowcut: 200, highcut: 4000, grit: 25, noise: 0.35 },
      } }),
      P('lowcut', 'Low cut', 100, 1000, 1, 300, 'Hz', true),
      P('highcut', 'High cut', 1500, 8000, 10, 3400, 'Hz', true),
      P('grit', 'Grit', 0, 100, 1, 30, '', true),
      PCT(P('noise', 'Noise', 0, 1, 0.01, 0, '', true)),
      TOGGLE('squelch', 'Squelch', 0, { rebuild: true, note: 'Walkie-talkie: the line goes silent between words, hiss and all, and opens again when you speak.' }),
      MIX(1),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const hp = s.biquad('highpass', initNum(inst, 'lowcut', 300, 100, 1000), 1);
      const lp = s.biquad('lowpass', initNum(inst, 'highcut', 3400, 1500, 8000), 1);
      let grit = initNum(inst, 'grit', 30, 0, 100);
      const over = '2x';
      const bite = s.shaper(gritCurve(grit), over);
      const bg = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      const dryLag = dryLine(s.delay, oversampleSecs(ctx, over));
      input.connect(dryLag); dryLag.connect(wd.dry); wd.dry.connect(out);
      let line = wd.wet;
      if (staticOf(inst, 'telephone', 'squelch') > 0) {
        const sq = s.gain(0), rect = s.shaper(SQUELCH_RECT), lvl = s.biquad('lowpass', 25, Math.SQRT1_2);
        const push = s.gain(SQUELCH_PUSH), knee = s.shaper(SQUELCH_KNEE), soft = s.biquad('lowpass', 50, Math.SQRT1_2);
        input.connect(rect); rect.connect(lvl); lvl.connect(push); push.connect(knee); knee.connect(soft); soft.connect(sq.gain);
        sq.connect(wd.wet); line = sq;
      }
      input.connect(hp); hp.connect(lp); lp.connect(bite); bite.connect(bg); bg.connect(line); wd.wet.connect(out);
      const hiss = s.noise(2, 0x7e1e), nG = s.gain(initNum(inst, 'noise', 0, 0, 1) * 0.12);
      hiss.connect(nG); nG.connect(hp);
      const bank = curveBank(s, lp, line, gritCurve, 0, 100, 12, over);
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        params: { lowcut: hp.frequency, highcut: lp.frequency },
        custom: {
          grit: function (v, when, ramp) {
            v = clamp(v, 0, 100);
            if (!FM.isAnimated(inst.params && inst.params.grit)) {
              if (v !== grit) { grit = v; bite.curve = gritCurve(v); }
              return;
            }
            bank.at(v, when, ramp, bg.gain);
          },
          noise: multi([[nG.gain, 0.12]]),
          mix: wd.set,
        },
      });
    },
  });
  DEFS.push({
    type: 'reverb', label: 'Reverb', category: 'space',
    params: [
      PCT(P('size', 'Size', 0, 1, 0.01, 0.5, '', true)), P('decay', 'Decay', 0.1, 8, 0.1, 2, 's', true),
      PCT(P('damping', 'Damping', 0, 1, 0.01, 0, '', false)),
      P('predelay', 'Pre-delay', 0, 0.25, 0.001, 0, 's', true),
      P('highcut', 'Tone', 1000, 20000, 10, 20000, 'Hz', true),
      P('lowcut', 'Low cut', 20, 1000, 1, 20, 'Hz', true),
      PCT(P('width', 'Width', 0, 1, 0.01, 1, '', true)),
      MIX(0.3),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const conv = s.convolver();
      const convG = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 0.3);
      input.connect(wd.dry).connect(out);
      const pd0 = initNum(inst, 'predelay', 0, 0, 0.25), hc0 = initNum(inst, 'highcut', 20000, 1000, 20000);
      const lc0 = initNum(inst, 'lowcut', 20, 20, 1000), w0 = initNum(inst, 'width', 1, 0, 1);
      const pd = s.delay(0.3); pd.delayTime.value = pd0;
      const pre = bypassPair(s, input, pd, pd, pd0 > 0);
      const wetBus = s.gain(1);
      const lp = s.biquad('lowpass', hc0, BUTTERWORTH_DB);
      const hc = bypassPair(s, wetBus, lp, lp, hc0 < 20000);
      const hp = s.biquad('highpass', lc0, BUTTERWORTH_DB);
      const lc = bypassPair(s, hc.out, hp, hp, lc0 > 20);
      const ms = msWidth(s, w0), wG = ms.w;
      const wp = bypassPair(s, lc.out, ms.input, ms.output, w0 < 1);
      pre.out.connect(conv); conv.connect(convG); convG.connect(wetBus);
      wp.out.connect(wd.wet); wd.wet.connect(out);
      let size = initNum(inst, 'size', 0.5, 0, 1), decay = initNum(inst, 'decay', 2, 0.1, 8);
      let damp = initNum(inst, 'damping', 0, 0, 1);
      conv.buffer = impulse(ctx, size, decay, damp);

      const pdef = (key) => ((REG['reverb'] || {}).params || []).filter(p => p.key === key)[0];
      const isAnim = () => !!(inst && inst.params && (FM.isAnimated(inst.params.size) || FM.isAnimated(inst.params.decay)));
      let banked = false, windowed = false;
      const buildBank = function (fromScene, toScene) {
        windowed = true;
        if (banked || !isAnim()) return;
        const span = Math.max(0, (toScene || 0) - fromScene);
        if (span <= 0) return;
        const sP = pdef('size'), dP = pdef('decay');
        if (!sP || !dP) return;
        let lo = Infinity, hi = -Infinity;
        ['size', 'decay'].forEach(function (k) {
          const raw = inst && inst.params ? inst.params[k] : null;
          if (!FM.isAnimated(raw)) return;
          raw.kf.forEach(function (f) { if (f && typeof f.t === 'number') { lo = Math.min(lo, f.t); hi = Math.max(hi, f.t); } });
        });
        const a = Math.max(lo, fromScene), b = Math.min(hi, toScene);
        if (!(b > a)) return;
        let maxDecay = 0.1;
        for (let k = 0; k <= 24; k++) maxDecay = Math.max(maxDecay, valueAt(inst, dP, a + (b - a) * (k / 24)));
        const K = Math.max(2, Math.min(6, Math.round(16 / maxDecay)));
        const rooms = [];
        for (let i = 0; i < K; i++) {
          const t = a + (b - a) * (i / (K - 1));
          const sz = valueAt(inst, sP, t), dc = valueAt(inst, dP, t);
          const key = sz.toFixed(2) + '|' + dc.toFixed(2);
          const prev = rooms[rooms.length - 1];
          if (prev && prev.key === key) { prev.t1 = t; continue; }
          rooms.push({ key: key, sz: sz, dc: dc, t0: t, t1: t });
        }
        if (rooms.length < 2) return;
        banked = true;
        FM._irBanksBuilt = (FM._irBanksBuilt || 0) + 1;
        FM._irBankRooms = (FM._irBankRooms || 0) + rooms.length;
        try { convG.gain.setValueAtTime(0, 0); } catch (e) {}
        const cs = rooms.map(r => ((r.t0 + r.t1) / 2 - fromScene) / span);
        const N = Math.max(128, Math.min(4096, Math.round(span * 20)));
        for (let i = 0; i < rooms.length; i++) {
          const r = rooms[i];
          const c = s.convolver();
          c.buffer = impulse(ctx, r.sz, r.dc, damp);
          const g = s.gain(0);
          pre.out.connect(c); c.connect(g); g.connect(wetBus);
          const curve = new Float32Array(N);
          for (let n = 0; n < N; n++) {
            const x = n / (N - 1);
            let w;
            if (x <= cs[i]) w = (i === 0) ? 1 : Math.max(0, (x - cs[i - 1]) / Math.max(1e-6, cs[i] - cs[i - 1]));
            else w = (i === rooms.length - 1) ? 1 : Math.max(0, (cs[i + 1] - x) / Math.max(1e-6, cs[i + 1] - cs[i]));
            curve[n] = Math.sqrt(w);
          }
          try { g.gain.setValueCurveAtTime(curve, 0, Math.max(0.001, span)); } catch (e) {}
        }
      };
      const q = (v, step) => Math.round(v / step) * step;
      const qSize = () => (windowed ? 0.01 : 0.05), qDecay = () => (windowed ? 0.01 : 0.25);
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        window: buildBank,
        custom: {
          size: function (v) {
            v = clamp(v, 0, 1);
            if (banked) return;
            if (isAnim()) v = q(v, qSize());
            if (v !== size) { size = v; conv.buffer = impulse(ctx, size, decay, damp); }
          },
          decay: function (v) {
            v = clamp(v, 0.1, 8);
            if (banked) return;
            if (isAnim()) v = q(v, qDecay());
            if (v !== decay) { decay = v; conv.buffer = impulse(ctx, size, decay, damp); }
          },
          damping: function (v) {
            v = clamp(v, 0, 1);
            if (banked) return;
            if (v !== damp) { damp = v; conv.buffer = impulse(ctx, size, decay, damp); }
          },
          predelay: multi([[pd.delayTime, null]].concat(pairTargets(pre, v => v > 0))),
          highcut: multi([[lp.frequency, null]].concat(pairTargets(hc, v => v < 20000))),
          lowcut: multi([[hp.frequency, null]].concat(pairTargets(lc, v => v > 20))),
          width: multi([[wG.gain, null]].concat(pairTargets(wp, v => v < 1))),
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'delay', label: 'Echo / Delay', category: 'space',
    params: [
      SYNCED(P('time', 'Time', 0.01, 2, 0.01, 0.35, 's', true)), ...TEMPO('delay', 'time', 0.01, 2),
      PCT(P('feedback', 'Feedback', 0, 0.9, 0.01, 0.35, '', true)),
      P('tone', 'Tone', 500, 20000, 10, 20000, 'Hz', true),
      P('lowcut', 'Low cut', 20, 1000, 1, 20, 'Hz', true),
      PCT(P('wobble', 'Tape wobble', 0, 1, 0.01, 0, '', true)),
      MIX(0.35),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const d = s.delay(2.2); d.delayTime.value = 0.35;
      const dw = s.delay(2.2); dw.delayTime.value = 0.35;
      const fb = s.gain(0.35);
      const wd = wetDry(s, inst, 'mix', 0.35);
      input.connect(wd.dry).connect(out);
      input.connect(d); input.connect(dw);
      const wob0 = initNum(inst, 'wobble', 0, 0, 1), tone0 = initNum(inst, 'tone', 20000, 500, 20000), low0 = initNum(inst, 'lowcut', 20, 20, 1000);
      const wOn = s.gain(wob0 > 0 ? 1 : 0), wOff = s.gain(wob0 > 0 ? 0 : 1), line = s.gain(1);
      d.connect(wOff); wOff.connect(line); dw.connect(wOn); wOn.connect(line);
      const lfo = s.lfo(0.7);
      const wAmp = s.gain(wob0 * 0.002);
      lfo.connect(wAmp); wAmp.connect(dw.delayTime);
      const lp = s.biquad('lowpass', tone0, BUTTERWORTH_DB);
      const tone = bypassPair(s, line, lp, lp, tone0 < 20000);
      const hp = s.biquad('highpass', low0, BUTTERWORTH_DB);
      const low = bypassPair(s, tone.out, hp, hp, low0 > 20);
      const tap = low.out;
      tap.connect(fb); fb.connect(d); fb.connect(dw);
      tap.connect(wd.wet); wd.wet.connect(out);
      const ts = tempoSync(inst, 'delay', 'time', 0.01, 2, (x, when, ramp) => { put(d.delayTime, x, when, ramp); put(dw.delayTime, x, when, ramp); });
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: { feedback: fb.gain },
        custom: {
          time: ts.time, bpm: ts.bpm, note: ts.note,
          tone: multi([[lp.frequency, null]].concat(pairTargets(tone, v => v < 20000))),
          lowcut: multi([[hp.frequency, null]].concat(pairTargets(low, v => v > 20))),
          wobble: multi([[wAmp.gain, 0.002]].concat(pairTargets({ gOn: wOn, gOff: wOff }, v => v > 0))),
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'pingpong', label: 'Ping-Pong Delay', category: 'space',
    params: [SYNCED(P('time', 'Time', 0.01, 1.5, 0.01, 0.3, 's', true)), ...TEMPO('pingpong', 'time', 0.01, 1.5),
      PCT(P('feedback', 'Feedback', 0, 0.85, 0.01, 0.4, '', true)),
      P('offset', 'Right-side timing', 0.5, 2, 0.01, 1, '×', true),
      P('tone', 'Tone', 500, 20000, 10, 20000, 'Hz', true),
      PCT(P('width', 'Width', 0, 1, 0.01, 1, '', true)),
      MIX(0.35)],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 0.35);
      input.connect(wd.dry).connect(out);
      const off0 = initNum(inst, 'offset', 1, 0.5, 2), tone0 = initNum(inst, 'tone', 20000, 500, 20000), w0 = initNum(inst, 'width', 1, 0, 1);
      const dL = s.delay(1.7), dR = s.delay(1.7), dR2 = s.delay(3.2);
      dL.delayTime.value = 0.3; dR.delayTime.value = 0.3; dR2.delayTime.value = 0.3 * off0;
      const xL = s.gain(0.4), xR = s.gain(0.4);
      const merge = s.merger(2);
      input.connect(dL);
      const lpL = s.biquad('lowpass', tone0, BUTTERWORTH_DB), lpR = s.biquad('lowpass', tone0, BUTTERWORTH_DB);
      const tL = bypassPair(s, dL, lpL, lpL, tone0 < 20000);
      tL.out.connect(merge, 0, 0); tL.out.connect(xR);
      xR.connect(dR); xR.connect(dR2);
      const offOn = Math.abs(off0 - 1) > 1e-9;
      const rOff = s.gain(offOn ? 0 : 1), rOn = s.gain(offOn ? 1 : 0), rSum = s.gain(1);
      dR.connect(rOff); rOff.connect(rSum); dR2.connect(rOn); rOn.connect(rSum);
      const tR = bypassPair(s, rSum, lpR, lpR, tone0 < 20000);
      tR.out.connect(merge, 0, 1); tR.out.connect(xL); xL.connect(dL);
      const ms = msWidth(s, w0);
      const wp = bypassPair(s, merge, ms.input, ms.output, w0 < 1);
      wp.out.connect(wd.wet); wd.wet.connect(out);
      const pO = paramOf('pingpong', 'offset');
      const offSwitch = pairTargets({ gOn: rOn, gOff: rOff }, v => Math.abs(v - 1) > 1e-9)[0];
      const ts = tempoSync(inst, 'pingpong', 'time', 0.01, 1.5, function (t, when, ramp, sceneT) {
        put(dL.delayTime, t, when, ramp); put(dR.delayTime, t, when, ramp);
        put(dR2.delayTime, t * valueAt(inst, pO, isFinite(sceneT) ? sceneT : 0), when, ramp);
      });
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        custom: {
          time: ts.time, bpm: ts.bpm, note: ts.note,
          offset: function (v, when, ramp, sceneT) { put(dR2.delayTime, ts.now(sceneT) * v, when, ramp); offSwitch(v, when, ramp); },
          feedback: multi([[xL.gain, null], [xR.gain, null]]),
          tone: multi([[lpL.frequency, null], [lpR.frequency, null]].concat(pairTargets(tL, v => v < 20000), pairTargets(tR, v => v < 20000))),
          width: multi([[ms.w.gain, null]].concat(pairTargets(wp, v => v < 1))),
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'width', label: 'Stereo Width', category: 'space',
    params: [P('width', 'Width', 0, 2, 0.01, 1.5, '', true),
      Object.assign(P('monobass', 'Keep bass centred', 0, 300, 1, 0, 'Hz', true), { offUntil: 40 }),
      TOGGLE('trim', 'Auto trim', 0, { rebuild: true, note: 'Turns the sound down as it gets wider, so wider is not also louder.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const split = s.splitter(2), merge = s.merger(2);
      const mid = s.gain(0.5);
      split.connect(mid, 0); split.connect(mid, 1);
      const sP = s.gain(0.5), sN = s.gain(-0.5), side = s.gain(1);
      split.connect(sP, 0); split.connect(sN, 1);
      sP.connect(side); sN.connect(side);
      const mbHz = v => clamp(v, 40, 300), mb0 = initNum(inst, 'monobass', 0, 0, 300);
      const hp1 = s.biquad('highpass', mbHz(mb0), BUTTERWORTH_DB), hp2 = s.biquad('highpass', mbHz(mb0), BUTTERWORTH_DB);
      hp1.connect(hp2);
      const mb = bypassPair(s, side, hp1, hp2, mb0 > 0);
      const w = s.gain(1.5), wN = s.gain(-1);
      mb.out.connect(w); w.connect(wN);
      mid.connect(merge, 0, 0); w.connect(merge, 0, 0);
      mid.connect(merge, 0, 1); wN.connect(merge, 0, 1);
      input.connect(split);
      const custom = { monobass: multi([[hp1.frequency, mbHz], [hp2.frequency, mbHz]].concat(pairTargets(mb, v => v > 0))) };
      if (!(staticOf(inst, 'width', 'trim') > 0)) {
        merge.connect(out);
        return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, params: { width: w.gain }, custom: custom });
      }
      const trimOf = v => (v > 1 ? Math.sqrt(2 / (1 + v * v)) : 1);
      const tg = s.gain(trimOf(initNum(inst, 'width', 1.5, 0, 2)));
      merge.connect(tg); tg.connect(out);
      custom.width = multi([[w.gain, null], [tg.gain, trimOf]]);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, custom: custom });
    },
  }, {
    type: 'channelutility', label: 'Channel Utility', category: 'space',
    desc: 'Mono, one side on both speakers, or left and right swapped; flips a side recorded backwards, and sets the balance.',
    params: [
      CHOICE('mode', 'Channels', [[0, 'Stereo'], [1, 'Mono'], [2, 'Left → both'], [3, 'Right → both'], [4, 'Swap']], 0, { note: 'Mono plays the two sides at half each, so a clip with sound on one side only gets quieter: use Left → both or Right → both for that.' }),
      TOGGLE('invertL', 'Invert left', 0),
      TOGGLE('invertR', 'Invert right', 0, { note: 'Each tick flips that side of the clip over (its polarity) before Channels sends it anywhere: for a side recorded backwards, which cancels the other in Mono.' }),
      Object.assign(P('balance', 'Balance', -1, 1, 0.01, 0, '', true), { note: 'All the way left plays only the left speaker, all the way right only the right. In the middle both play as they are, and neither is ever turned up.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), out = s.gain(1);
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const split = s.splitter(2), merge = s.merger(2);
      const route = CU_ROUTES[staticOf(inst, 'channelutility', 'mode')] || CU_ROUTES[0];
      const iL = s.gain(cuSign(staticOf(inst, 'channelutility', 'invertL'))[0]), iR = s.gain(cuSign(staticOf(inst, 'channelutility', 'invertR'))[0]);
      const ll = s.gain(route[0]), rl = s.gain(route[1]), lr = s.gain(route[2]), rr = s.gain(route[3]);
      const b0 = initNum(inst, 'balance', 0, -1, 1), bL = s.gain(cuBalL(b0)), bR = s.gain(cuBalR(b0));
      input.connect(split);
      split.connect(iL, 0); split.connect(iR, 1);
      iL.connect(ll); iL.connect(lr); iR.connect(rl); iR.connect(rr);
      ll.connect(bL); rl.connect(bL); lr.connect(bR); rr.connect(bR);
      bL.connect(merge, 0, 0); bR.connect(merge, 0, 1);
      merge.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        custom: {
          mode: cuFade([ll.gain, rl.gain, lr.gain, rr.gain], v => CU_ROUTES[Math.round(v)] || CU_ROUTES[0]),
          invertL: cuFade([iL.gain], cuSign),
          invertR: cuFade([iR.gain], cuSign),
          balance: multi([[bL.gain, cuBalL], [bR.gain, cuBalR]]),
        } });
    },
  }, {
    type: 'stereoizer', label: 'Stereoiser', category: 'space',
    desc: 'Makes a mono or narrow sound wide. The bass stays in the middle, and on one speaker it sounds just as it did.',
    params: [
      PCT(P('amount', 'Amount', 0, 1, 0.01, 0.5, '', true)),
      P('delay', 'Delay', 1, 30, 0.5, 12, 'ms', true),
      TOGGLE('monoSafe', 'Mono-safe', 1, { note: 'On: on a phone’s one speaker, or anything else that plays in mono, it sounds exactly as it did. Off: the right side’s highs come a moment late instead. It can sound wider in headphones, but on one speaker some notes go hollow.' }),
      P('lowcut', 'Low cut', 20, 1000, 10, 150, 'Hz', true),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), out = s.gain(1);
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const split = s.splitter(2), merge = s.merger(2);
      const a0 = initNum(inst, 'amount', 0.5, 0, 1), d0 = initNum(inst, 'delay', 12, 1, 30) / 1000, lc0 = initNum(inst, 'lowcut', 150, 20, 1000);
      const safe0 = staticOf(inst, 'stereoizer', 'monoSafe') > 0;
      const mid = s.gain(0.5);
      split.connect(mid, 0); split.connect(mid, 1);
      const hp1 = s.biquad('highpass', lc0, BUTTERWORTH_DB), hp2 = s.biquad('highpass', lc0, BUTTERWORTH_DB), dl = s.delay(0.05), g = s.gain(a0 / 2);
      dl.delayTime.value = d0;
      mid.connect(hp1); hp1.connect(hp2); hp2.connect(dl);
      dl.connect(g);
      const hr1 = s.biquad('highpass', lc0, BUTTERWORTH_DB), hr2 = s.biquad('highpass', lc0, BUTTERWORTH_DB), hd = s.delay(0.05), hn = s.gain(-1), hz = s.gain(a0);
      hd.delayTime.value = d0;
      split.connect(hr1, 1); hr1.connect(hr2); hr2.connect(hd); hr2.connect(hn);
      hd.connect(hz); hn.connect(hz);
      const ms = { gOn: s.gain(safe0 ? 1 : 0), gOff: s.gain(safe0 ? 0 : 1) }, gN = s.gain(-1), rAdd = s.gain(1);
      g.connect(ms.gOn); ms.gOn.connect(gN); gN.connect(rAdd);
      hz.connect(ms.gOff); ms.gOff.connect(rAdd);
      split.connect(merge, 0, 0); ms.gOn.connect(merge, 0, 0);
      split.connect(merge, 1, 1); rAdd.connect(merge, 0, 1);
      input.connect(split); merge.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        custom: {
          amount: multi([[g.gain, 0.5], [hz.gain, null]]),
          delay: multi([[dl.delayTime, 0.001], [hd.delayTime, 0.001]]),
          monoSafe: pairTargets(ms, v => v >= 0.5)[0],
          lowcut: multi([[hp1.frequency, null], [hp2.frequency, null], [hr1.frequency, null], [hr2.frequency, null]]),
        } });
    },
  }, {
    type: 'pan', label: 'Pan', category: 'space',
    params: [P('pan', 'Pan', -1, 1, 0.05, 0, '', true)],
    build: function (ctx) {
      const s = shop(ctx);
      const p = s.panner(0);
      return unit({ input: p, output: p, nodes: s.nodes, oscs: s.oscs, params: { pan: p.pan } });
    },
  }, {
    type: 'autopan', label: 'Auto-Pan (8D)', category: 'space',
    params: [SYNCED(P('rate', 'Rate', 0.05, 8, 0.01, 0.4, 'Hz', true)), ...TEMPO('autopan', 'rate', 0.05, 8),
      PCT(P('depth', 'Depth', 0, 1, 0.01, 1, '', true)), SHAPE(),
      P('centre', 'Centre', -1, 1, 0.01, 0, '', true),
      Object.assign(PCT(P('realism', 'Realism', 0, 1, 0.01, 0, '', true)), { rebuild: true, rebuildIf: inUse }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), wave = waveOf(inst, 'autopan');
      const rates = [], ts = tempoSync(inst, 'autopan', 'rate', 0.05, 8, (x, when, ramp) => rates.forEach(ap => put(ap, x, when, ramp)));
      const p = s.panner(0);
      const lfo = s.lfo(0.4, { key: 'rate', wave: wave, hzOf: ts.hzOf });
      rates.push(lfo.playbackRate);
      const amp = s.gain(1);
      lfo.connect(amp); amp.connect(p.pan);
      const custom = { rate: ts.rate, bpm: ts.bpm, note: ts.note };
      if (!inUse(inst.params && inst.params.realism)) {
        return unit({ input: p, output: p, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: { depth: amp.gain, centre: p.pan }, custom: custom });
      }
      const input = s.gain(1), out = s.gain(1), r0 = initNum(inst, 'realism', 0, 0, 1);
      const lp1 = s.biquad('lowpass', 20000, BUTTERWORTH_DB), lp2 = s.biquad('lowpass', 20000, BUTTERWORTH_DB);
      const back = s.lfo(0.4, { key: 'rate', wave: 'back:' + wave, phase: 0.25, hzOf: ts.hzOf });
      rates.push(back.playbackRate);
      const bd = s.gain(-AUTOPAN_BEHIND_CENTS * r0);
      back.connect(bd); bd.connect(lp1.detune); bd.connect(lp2.detune);
      input.connect(lp1); lp1.connect(lp2); lp2.connect(p); p.connect(out);
      const room = s.convolver(); room.buffer = impulse(ctx, 0.35, 1.2);
      const send = s.gain(AUTOPAN_ROOM * r0);
      input.connect(room); room.connect(send); send.connect(out);
      custom.realism = multi([[bd.gain, -AUTOPAN_BEHIND_CENTS], [send.gain, AUTOPAN_ROOM]]);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: { depth: amp.gain, centre: p.pan }, custom: custom });
    },
  });
  const NG_STEP = curveFrom(x => (x >= 0.5 ? 1 : 0), 16385);
  const NG_Z = new Float32Array([-1, 0]);
  const NG_RELEASE = curveFrom(x => (x <= -0.5 ? 1 : (x >= 0 ? 0 : Math.pow(10, -3 * (2 * x + 1)))), 4097);
  const NG_LOOKAHEAD = [[0, 'Off'], [2, '2 ms'], [5, '5 ms'], [10, '10 ms'], [20, '20 ms']];
  const NG_DETECT_HZ = 120, NG_OPEN_HZ = 400, NG_BOX = 256, NG_T0 = 4, NG_RAMP = 1e5;
  function ngOver(db) { return (Math.PI / 4) / dbToLin(db); }
  function ngHyst(db) { return 0.5 * (1 - dbToLin(-db)); }
  function ngLagSecs(ctx, inst) { return Math.round(staticOf(inst, 'noisegate', 'lookahead') / 1000 * ctx.sampleRate) / ctx.sampleRate; }
  function ngGain(ctx, s, st, ones, inst) {
    const fast = s.biquad('lowpass', NG_OPEN_HZ, BUTTERWORTH_DB), fastU = s.shaper(WAH_CLAMP);
    st.connect(fast); fast.connect(fastU);
    const clock = s.gain(0), now = ctx.currentTime;
    ones.connect(clock);
    clock.gain.setValueAtTime(NG_T0, now);
    clock.gain.linearRampToValueAtTime(NG_T0 + NG_RAMP, now + NG_RAMP);
    const stamp = s.gain(0), keep = s.gain(1), notSt = s.gain(-1), last = s.gain(1), loop = s.delay(0.01);
    loop.delayTime.value = 0;
    clock.connect(stamp); st.connect(stamp.gain);
    st.connect(notSt); notSt.connect(keep.gain);
    stamp.connect(last); last.connect(loop); loop.connect(keep); keep.connect(last);
    const since = s.gain(1), back = s.gain(-1), hold = s.gain(-initNum(inst, 'hold', 0.05, 0, 0.5));
    const per = s.gain(1 / initNum(inst, 'release', 0.15, 0.02, 1));
    const toSince = s.adder(since); toSince(clock); last.connect(back); toSince(back); ones.connect(hold); toSince(hold); since.connect(per);
    const zc = s.shaper(NG_Z), box = s.convolver(), rel = s.shaper(NG_RELEASE);
    const ir = ctx.createBuffer(1, NG_BOX, ctx.sampleRate);
    ir.getChannelData(0).fill(1 / NG_BOX);
    box.normalize = false; box.buffer = ir;
    per.connect(zc); zc.connect(box); box.connect(rel);
    const both = s.gain(1), g = s.shaper(WAH_CLAMP);
    fastU.connect(both); rel.connect(both); both.connect(g);
    return { out: g, set: {
      hold: (v, when, ramp) => put(hold.gain, -v, when, ramp),
      release: (v, when, ramp) => put(per.gain, 1 / v, when, ramp),
    } };
  }
  DEFS.push({
    type: 'gain', label: 'Gain / Boost', category: 'dyn',
    params: [P('gain', 'Gain', -24, 24, 0.5, 0, 'dB', true)],
    build: function (ctx) {
      const s = shop(ctx);
      const g = s.gain(1);
      return unit({ input: g, output: g, nodes: s.nodes, oscs: s.oscs, params: { gain: g.gain }, xf: { gain: dbToLin } });
    },
  }, {
    type: 'loudnessmatch', label: 'Loudness Match', category: 'dyn',
    desc: 'Turns a clip up or down to a set loudness, measured the way TV and the streaming services measure it.',
    hint: 'It measures the clip’s own sound. The clip’s Volume and fades, and its other effects, still change the level from there.',
    params: [
      CHOICE('target', 'Target', [[-23, '−23 LUFS'], [-16, '−16 LUFS'], [-14, '−14 LUFS'], [-9, '−9 LUFS']], -16,
        { note: '−23 TV · −16 podcasts · −14 YouTube and Spotify · −9 loud.', readout: lmReadout, readoutWatch: lmWatch }),
      TOGGLE('guard', 'Peak guard', 1, { note: 'Turns the match down if it would push the loudest moment over Peak ceiling.' }),
      Object.assign(P('ceiling', 'Peak ceiling', -6, 0, 0.5, -1, 'dB', false), { overriddenBy: 'guard', liveWhen: 1 }),
    ],
    build: function (ctx, inst, layer) { return lmBuild(ctx, inst, layer); },
  }, {
    type: 'compressor', label: 'Compressor', category: 'dyn',
    params: [
      P('threshold', 'Threshold', -60, 0, 0.5, -24, 'dB', true),
      P('ratio', 'Ratio', 1, 20, 0.1, 4, ':1', true),
      P('attack', 'Attack', 0, 0.5, 0.001, 0.01, 's', true),
      P('release', 'Release', 0.01, 1, 0.01, 0.25, 's', true),
      P('knee', 'Knee', 0, 40, 0.5, 30, 'dB', true),
      P('output', 'Output', -24, 24, 0.5, 0, 'dB', true),
      MIX(1),
      TOGGLE('automakeup', 'Auto makeup', 1, { rebuild: true, note: 'On: the Compressor turns the result back up by the amount it squashes the loudest sound. Off: quiet parts stay at their own level, and Output is the only boost.' }),
    ],
    meter: 'reduction',
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const c = s.comp();
      const autoMakeup = staticOf(inst, 'compressor', 'automakeup') !== 0;
      const lag = s.delay(0.05);
      lag.delayTime.value = lookaheadSecs(ctx);
      const wd = wetDry(s, inst, 'mix', 1);
      if (autoMakeup) {
        input.connect(c); c.connect(wd.wet); wd.wet.connect(out);
        input.connect(lag); lag.connect(wd.dry); wd.dry.connect(out);
        return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, meter: { node: c, dry: wd.dry.gain, wet: wd.wet.gain },
          params: { threshold: c.threshold, ratio: c.ratio, attack: c.attack, release: c.release, knee: c.knee, output: out.gain },
          xf: { output: dbToLin }, custom: { mix: wd.set } });
      }
      const mk = s.gain(makeupCancel(staticOf(inst, 'compressor', 'threshold'), staticOf(inst, 'compressor', 'knee'), staticOf(inst, 'compressor', 'ratio')));
      input.connect(c); c.connect(mk); mk.connect(wd.wet); wd.wet.connect(out);
      input.connect(lag); lag.connect(wd.dry); wd.dry.connect(out);
      const curveKey = function (key) {
        return function (v, when, ramp, sceneT) {
          const at = k => (k === key ? v : valueAt(inst, paramOf('compressor', k), isFinite(sceneT) ? sceneT : 0));
          const g = makeupCancel(at('threshold'), at('knee'), at('ratio'));
          put(c[key], v, when, ramp); put(mk.gain, g, when, ramp);
        };
      };
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, meter: { node: c, dry: wd.dry.gain, wet: wd.wet.gain },
        params: { attack: c.attack, release: c.release, output: out.gain },
        xf: { output: dbToLin }, custom: { threshold: curveKey('threshold'), knee: curveKey('knee'), ratio: curveKey('ratio'), mix: wd.set } });
    },
  }, {
    type: 'deesser', label: 'De-esser', category: 'dyn',
    desc: 'Turns down the harsh s and sh sounds in a voice, and leaves the rest of the voice as it was.',
    params: [
      Object.assign(P('frequency', 'Frequency', 3000, 10000, 100, 6000, 'Hz', true), { note: 'Where the s sounds are: about 5 to 8 kHz for most voices.' }),
      P('threshold', 'Threshold', -60, 0, 0.5, -30, 'dB', true),
      Object.assign(P('reduction', 'Reduction', 0, 24, 0.5, 6, 'dB', true), { note: 'How far a caught s is turned down. Much past 12 dB a voice can start to sound lispy.' }),
      TOGGLE('listen', 'Listen', 0, { note: 'Plays only what the De-esser takes out. If you hear words and not just s sounds, raise Threshold or move Frequency.' }),
      MIX(1),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), sum = s.gain(1), out = s.gain(1);
      const f0 = initNum(inst, 'frequency', 6000, 3000, 10000);
      const band = s.biquad('bandpass', f0, DE_Q);
      const cut = s.gain(0);
      input.connect(sum); input.connect(band); band.connect(cut); cut.connect(sum);
      const dhp = s.biquad('highpass', f0 / 2, BUTTERWORTH_DB);
      const det = s.gain(1);
      det.channelCount = 2; det.channelCountMode = 'explicit'; det.channelInterpretation = 'speakers';
      const split = s.splitter(2), absL = s.shaper(WAH_RECTIFY), absR = s.shaper(WAH_RECTIFY), negR = s.gain(-1), dif = s.gain(1);
      const absD = s.shaper(WAH_RECTIFY), louder = s.gain(0.5), level = s.biquad('lowpass', DE_SMOOTH_HZ, BUTTERWORTH_DB);
      band.connect(dhp); dhp.connect(det); det.connect(split); split.connect(absL, 0); split.connect(absR, 1);
      const toLouder = s.adder(louder); toLouder(absL); toLouder(absR); absL.connect(dif); absR.connect(negR); negR.connect(dif); dif.connect(absD); toLouder(absD);
      louder.connect(level);
      const over = s.gain(deOver(initNum(inst, 'threshold', -30, -60, 0))), how = s.shaper(DE_HOW);
      const depth = s.gain(deDepth(initNum(inst, 'reduction', 6, 0, 24))), mixG = s.gain(-initNum(inst, 'mix', 1, 0, 1));
      level.connect(over); over.connect(how); how.connect(depth); depth.connect(mixG); mixG.connect(cut.gain);
      const removed = s.gain(-1);
      cut.connect(removed);
      const on0 = staticOf(inst, 'deesser', 'listen') > 0;
      const pair = { gOn: s.gain(on0 ? 1 : 0), gOff: s.gain(on0 ? 0 : 1) };
      removed.connect(pair.gOn); pair.gOn.connect(out); sum.connect(pair.gOff); pair.gOff.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        params: { threshold: over.gain, reduction: depth.gain, mix: mixG.gain },
        xf: { threshold: deOver, reduction: deDepth, mix: v => -v },
        custom: {
          frequency: multi([[band.frequency, null], [dhp.frequency, 0.5]]),
          listen: multi(pairTargets(pair, v => v >= 0.5)),
        } });
    },
  }, {
    type: 'limiter', label: 'Limiter', category: 'dyn',
    dryLag: lookaheadSecs,
    dryLagWhile: { key: 'clip', on: v => v > 0, over: LIM_CLIP_OVER },
    outputMax: 0,
    params: [
      P('ceiling', 'Ceiling', -24, 0, 0.5, -1, 'dB', true),
      P('input', 'Input gain', 0, 24, 0.5, 0, 'dB', true),
      P('release', 'Release', 0.01, 1, 0.01, 0.05, 's', true),
      TOGGLE('clip', 'Clip at ceiling', 0, { note: 'Nothing gets past the ceiling, not even the start of a hit. Pushed hard it can sound crunchy.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const pre = s.gain(1);
      const c = s.comp();
      c.ratio.value = 20; c.knee.value = 0; c.attack.value = 0.001; c.release.value = 0.05;
      c.threshold.value = -1;
      const trim = s.gain(hardKneeMakeupCancel(-1, 20));
      const post = s.gain(1), out = s.gain(1);
      const clipIn = s.gain(1 / limHoldLin(-1)), clipOut = s.gain(limHoldLin(-1));
      const clip = s.shaper(HARD_CLIP);
      const gOn = s.gain(0), gOff = s.gain(1);
      pre.connect(c); c.connect(trim); trim.connect(post);
      post.connect(clipIn); clipIn.connect(clip); clip.connect(clipOut); clipOut.connect(gOn); gOn.connect(out);
      post.connect(gOff); gOff.connect(out);
      const ceil0 = staticOf(inst, 'limiter', 'ceiling');
      const cIn = s.gain(1 / dbToLin(ceil0)), cOut = s.gain(dbToLin(ceil0));
      const cClip = s.shaper(HARD_CLIP, LIM_CLIP_OVER);
      cIn.connect(cClip); cClip.connect(cOut);
      const atCeil = bypassPair(s, out, cIn, cOut, staticOf(inst, 'limiter', 'clip') > 0);
      return unit({ input: pre, output: atCeil.out, nodes: s.nodes, oscs: s.oscs,
        params: { release: c.release },
        custom: {
          ceiling: multi([[c.threshold, null], [trim.gain, v => hardKneeMakeupCancel(v, 20)],
            [clipIn.gain, v => 1 / limHoldLin(v)], [clipOut.gain, limHoldLin],
            [cIn.gain, v => 1 / dbToLin(v)], [cOut.gain, dbToLin]]),
          input: multi([[pre.gain, v => dbToLin(v * 20 / 19)], [post.gain, v => dbToLin(-v / 19)],
            [gOn.gain, v => (v > 0 ? 1 : 0)], [gOff.gain, v => (v > 0 ? 0 : 1)]]),
          clip: multi(pairTargets(atCeil, v => v > 0)),
        } });
    },
  }, {
    type: 'noisegate', label: 'Noise Gate', category: 'dyn',
    desc: 'Mutes the room between words and sounds, and lets each one finish before it closes.',
    dryLag: ngLagSecs,
    params: [
      P('threshold', 'Threshold', -60, 0, 0.5, -40, 'dB', true),
      P('floor', 'Floor', 0, 100, 1, 0, '%', true),
      P('hold', 'Hold', 0, 0.5, 0.01, 0.05, 's', true),
      P('release', 'Release', 0.02, 1, 0.01, 0.15, 's', true),
      CHOICE('lookahead', 'Lookahead', NG_LOOKAHEAD, 5, { rebuild: true, note: 'The sound waits this long, so the gate is open before a word starts. It plays that much after the picture.' }),
      P('hysteresis', 'Hysteresis', 0, 12, 0.5, 6, 'dB', true),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1), gate = s.gain(0);
      const lag = ngLagSecs(ctx, inst);
      if (lag > 0) { const d = s.delay(0.05); d.delayTime.value = lag; input.connect(d); d.connect(gate); } else input.connect(gate);
      const det = s.gain(1);
      det.channelCount = 2; det.channelCountMode = 'explicit'; det.channelInterpretation = 'speakers';
      const split = s.splitter(2), absL = s.shaper(WAH_RECTIFY), absR = s.shaper(WAH_RECTIFY), negR = s.gain(-1), dif = s.gain(1);
      const absD = s.shaper(WAH_RECTIFY), louder = s.gain(0.5), level = s.biquad('lowpass', NG_DETECT_HZ, BUTTERWORTH_DB);
      input.connect(det); det.connect(split); split.connect(absL, 0); split.connect(absR, 1);
      const toLouder = s.adder(louder); toLouder(absL); toLouder(absR); absL.connect(dif); absR.connect(negR); negR.connect(dif); dif.connect(absD); toLouder(absD);
      louder.connect(level);
      const over = s.gain(ngOver(initNum(inst, 'threshold', -40, -60, 0))), sum = s.gain(1), st = s.shaper(NG_STEP);
      const was = s.delay(0.01), hyst = s.gain(ngHyst(initNum(inst, 'hysteresis', 6, 0, 12)));
      was.delayTime.value = 0;
      level.connect(over); over.connect(sum); sum.connect(st); st.connect(was); was.connect(hyst); hyst.connect(sum);
      const one = ctx.createBufferSource(), oneBuf = ctx.createBuffer(1, 128, ctx.sampleRate);
      oneBuf.getChannelData(0).fill(1);
      one.buffer = oneBuf; one.loop = true;
      s.nodes.push(one); s.oscs.push(one);
      one.start(ctx.currentTime);
      const env = ngGain(ctx, s, st, one, inst);
      const f0 = clamp(initNum(inst, 'floor', 0, 0, 100) / 100, 0, 1), open = s.gain(1 - f0);
      gate.gain.value = f0;
      env.out.connect(open); open.connect(gate.gain);
      const fl = v => clamp(v / 100, 0, 1);
      return unit({ input: input, output: gate, nodes: s.nodes, oscs: s.oscs,
        params: { threshold: over.gain, hysteresis: hyst.gain }, xf: { threshold: ngOver, hysteresis: ngHyst },
        custom: { floor: multi([[gate.gain, fl], [open.gain, v => 1 - fl(v)]]), hold: env.set.hold, release: env.set.release } });
    },
  }, {
    type: 'tremolo', label: 'Tremolo', category: 'dyn',
    params: [
      SYNCED(P('rate', 'Rate', 0.1, 20, 0.1, 5, 'Hz', true)), ...TEMPO('tremolo', 'rate', 0.1, 20),
      PCT(P('depth', 'Depth', 0, 1, 0.01, 0.7, '', true)), SHAPE(),
      Object.assign(P('stereo', 'Stereo phase', 0, 180, 5, 0, '°', false), { rebuild: true }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), wave = waveOf(inst, 'tremolo'), st = staticOf(inst, 'tremolo', 'stereo');
      const rates = [], ts = tempoSync(inst, 'tremolo', 'rate', 0.1, 20, (x, when, ramp) => rates.forEach(ap => put(ap, x, when, ramp)));
      if (!(st > 0)) {
        const carrier = s.gain(1);
        const lfo = s.lfo(5, { key: 'rate', wave: wave, hzOf: ts.hzOf });
        rates.push(lfo.playbackRate);
        const amp = s.gain(0.35);
        lfo.connect(amp); amp.connect(carrier.gain);
        return unit({
          input: carrier, output: carrier, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
          custom: { rate: ts.rate, bpm: ts.bpm, note: ts.note, depth: multi([[carrier.gain, v => 1 - v / 2], [amp.gain, v => v / 2]]) },
        });
      }
      const input = s.gain(1), out = s.gain(1);
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const split = s.splitter(2), merge = s.merger(2);
      const cL = s.gain(1), cR = s.gain(1);
      const lfoL = s.lfo(5, { key: 'rate', wave: wave, hzOf: ts.hzOf }), lfoR = s.lfo(5, { key: 'rate', wave: wave, phase: st / 360, hzOf: ts.hzOf });
      rates.push(lfoL.playbackRate, lfoR.playbackRate);
      const aL = s.gain(0.35), aR = s.gain(0.35);
      lfoL.connect(aL); aL.connect(cL.gain); lfoR.connect(aR); aR.connect(cR.gain);
      input.connect(split); split.connect(cL, 0); split.connect(cR, 1);
      cL.connect(merge, 0, 0); cR.connect(merge, 0, 1); merge.connect(out);
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: {
          rate: ts.rate, bpm: ts.bpm, note: ts.note,
          depth: multi([[cL.gain, v => 1 - v / 2], [aL.gain, v => v / 2], [cR.gain, v => 1 - v / 2], [aR.gain, v => v / 2]]),
        },
      });
    },
  });
  DEFS.push({
    type: 'distortion', label: 'Distortion', category: 'char',
    params: [
      P('drive', 'Drive', 0, 100, 1, 30, '', true),
      CHOICE('curve', 'Type', DIST_TYPES, 0, { rebuild: true }),
      P('tone', 'Tone', 500, 20000, 10, 20000, 'Hz', true),
      TOGGLE('autogain', 'Auto level', 0, { rebuild: true, note: 'Keeps quiet sound at its own level as Drive goes up, so Drive changes the grit, not the volume.' }),
      P('output', 'Output', -24, 6, 0.5, 0, 'dB', true),
      MIX(1),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const ct = staticOf(inst, 'distortion', 'curve'), autoLvl = staticOf(inst, 'distortion', 'autogain') > 0;
      const curveOf = v => distCurve(ct, v);
      let drive = initNum(inst, 'drive', 30, 0, 100);
      const over = '4x';
      const sh = s.shaper(curveOf(drive), over);
      const shg = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      const dryLag = dryLine(s.delay, oversampleSecs(ctx, over));
      input.connect(dryLag); dryLag.connect(wd.dry); wd.dry.connect(out);
      const wetSum = s.gain(1);
      input.connect(sh); sh.connect(shg); shg.connect(wetSum);
      let tail = wetSum;
      if (DIST_DC[ct]) { const dc = s.biquad('highpass', 10, BUTTERWORTH_DB); tail.connect(dc); tail = dc; }
      const ag = autoLvl ? s.gain(1 / distGain0(ct, drive)) : null;
      if (ag) { tail.connect(ag); tail = ag; }
      const tone0 = initNum(inst, 'tone', 20000, 500, 20000);
      const lp = s.biquad('lowpass', tone0, BUTTERWORTH_DB);
      const tone = bypassPair(s, tail, lp, lp, tone0 < 20000);
      tone.out.connect(wd.wet); wd.wet.connect(out);
      const bank = curveBank(s, input, wetSum, curveOf, 0, 100, 12, over);
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        params: { output: out.gain }, xf: { output: dbToLin },
        custom: {
          drive: function (v, when, ramp) {
            v = clamp(v, 0, 100);
            if (ag) { const g = 1 / distGain0(ct, v); try { put(ag.gain, g, when, ramp); } catch (e) {} }
            if (!FM.isAnimated(inst.params && inst.params.drive)) {
              if (v !== drive) { drive = v; sh.curve = curveOf(v); }
              return;
            }
            bank.at(v, when, ramp, shg.gain);
          },
          tone: multi([[lp.frequency, null]].concat(pairTargets(tone, v => v < 20000))),
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'bitcrush', label: 'Bit Crush', category: 'char',
    params: [P('bits', 'Bits', 1, 16, 1, 6, '', true),
      P('tone', 'Tone', 1000, 20000, 10, 20000, 'Hz', true),
      MIX(1)],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      let bits = initNum(inst, 'bits', 6, 1, 16);
      const sh = s.shaper(crushCurve(bits), 'none');
      const shg = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      input.connect(wd.dry).connect(out);
      const wetSum = s.gain(1);
      input.connect(sh); sh.connect(shg); shg.connect(wetSum);
      const tone0 = initNum(inst, 'tone', 20000, 1000, 20000);
      const lp = s.biquad('lowpass', tone0, BUTTERWORTH_DB);
      const tone = bypassPair(s, wetSum, lp, lp, tone0 < 20000);
      tone.out.connect(wd.wet); wd.wet.connect(out);
      const bank = curveBank(s, input, wetSum, crushCurve, 1, 16, 16, 'none');
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs,
        custom: {
          bits: function (v, when, ramp) {
            v = clamp(Math.round(v), 1, 16);
            if (!FM.isAnimated(inst.params && inst.params.bits)) {
              if (v !== bits) { bits = v; sh.curve = crushCurve(v); }
              return;
            }
            bank.at(v, when, ramp, shg.gain);
          },
          tone: multi([[lp.frequency, null]].concat(pairTargets(tone, v => v < 20000))),
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'lofi', label: 'Lo-Fi', category: 'char',
    params: [PCT(P('amount', 'Amount', 0, 1, 0.01, 0.6, '', true)),
      PCT(P('wow', 'Wow', 0, 1, 0.01, 0, '', true)), PCT(P('flutter', 'Flutter', 0, 1, 0.01, 0, '', true)),
      PCT(P('hiss', 'Hiss', 0, 1, 0.01, 0, '', true)), PCT(P('crackle', 'Crackle', 0, 1, 0.01, 0, '', true)),
      MIX(1)],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      let amount = initNum(inst, 'amount', 0.6, 0, 1);
      const hp = s.biquad('highpass', 20, 0.7);
      const lp = s.biquad('lowpass', 20000, 0.7);
      const sh = s.shaper(null, 'none');
      const shg = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      const shape = function (a) {
        hp.frequency.value = 20 + a * 480;
        lp.frequency.value = 20000 - a * 16000;
        sh.curve = lofiCurve(a);
      };
      shape(amount);
      input.connect(wd.dry).connect(out);
      const wow0 = initNum(inst, 'wow', 0, 0, 1), flt0 = initNum(inst, 'flutter', 0, 0, 1);
      const wD = s.delay(0.01); wD.delayTime.value = LOFI_WOW[1];
      const wA = s.gain(wow0 * LOFI_WOW[1]);
      s.lfo(LOFI_WOW[0]).connect(wA); wA.connect(wD.delayTime);
      const wow = bypassPair(s, input, wD, wD, wow0 > 0);
      const fD = s.delay(0.01); fD.delayTime.value = LOFI_FLUTTER[1];
      const fA = s.gain(flt0 * LOFI_FLUTTER[1]);
      s.lfo(LOFI_FLUTTER[0]).connect(fA); fA.connect(fD.delayTime);
      const flutter = bypassPair(s, wow.out, fD, fD, flt0 > 0);
      const toWet = s.adder(wd.wet), bankOut = s.gain(1);
      flutter.out.connect(hp); hp.connect(lp); lp.connect(sh); sh.connect(shg); toWet(shg); wd.wet.connect(out);
      const hiss = s.bed(pinkBuffer(ctx, 4, 0x415c)), hissHp = s.biquad('highpass', 2000, BUTTERWORTH_DB);
      const hissG = s.gain(initNum(inst, 'hiss', 0, 0, 1) * LOFI_HISS);
      hiss.connect(hissHp); hissHp.connect(hissG); toWet(hissG);
      const crk = s.bed(crackleBuffer(ctx, 3, 0xc7ac)), crkG = s.gain(initNum(inst, 'crackle', 0, 0, 1) * LOFI_CRACKLE);
      crk.connect(crkG); toWet(crkG); toWet(bankOut);
      const bank = curveBank(s, lp, bankOut, lofiCurve, 0, 1, 12, 'none');
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: {
          wow: multi([[wA.gain, LOFI_WOW[1]]].concat(pairTargets(wow, v => v > 0))),
          flutter: multi([[fA.gain, LOFI_FLUTTER[1]]].concat(pairTargets(flutter, v => v > 0))),
          hiss: multi([[hissG.gain, LOFI_HISS]]),
          crackle: multi([[crkG.gain, LOFI_CRACKLE]]),
          amount: function (v, when, ramp) {
            v = clamp(v, 0, 1);
            if (!FM.isAnimated(inst.params && inst.params.amount)) {
              if (v !== amount) { amount = v; shape(v); }
              return;
            }
            const hz1 = 20 + v * 480, hz2 = 20000 - v * 16000;
            try { ramp ? hp.frequency.linearRampToValueAtTime(hz1, when) : hp.frequency.setValueAtTime(hz1, when); } catch (e) {}
            try { ramp ? lp.frequency.linearRampToValueAtTime(hz2, when) : lp.frequency.setValueAtTime(hz2, when); } catch (e) {}
            bank.at(v, when, ramp, shg.gain);
          },
          mix: wd.set,
        },
      });
    },
  }, {
    type: 'chorus', label: 'Chorus', category: 'char',
    params: [
      P('rate', 'Rate', 0.05, 5, 0.01, 0.8, 'Hz', true), PCT(P('depth', 'Depth', 0, 1, 0.01, 0.5, '', true)), SHAPE(),
      Object.assign(P('voices', 'Voices', 1, 6, 1, 3, '', false), { rebuild: true }),
      Object.assign(PCT(P('spread', 'Spread', 0, 1, 0.01, 0, '', true)), { rebuild: true, rebuildIf: inUse }),
      PCT(P('feedback', 'Feedback', 0, 0.6, 0.01, 0, '', true)),
      MIX(0.5),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), wave = waveOf(inst, 'chorus');
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 0.5);
      input.connect(wd.dry).connect(out);
      const N = Math.round(staticOf(inst, 'chorus', 'voices')), spreadOn = inUse(inst.params && inst.params.spread);
      const sum = s.gain(1 / N), toSum = s.adder(sum);
      const rates = [1, 1.31, 0.77, 1.13, 0.89, 1.21], bases = [0.015, 0.021, 0.027, 0.018, 0.024, 0.030];
      const fb0 = initNum(inst, 'feedback', 0, 0, 0.6), sp0 = initNum(inst, 'spread', 0, 0, 1);
      const rateT = [], depthT = [], tapT = [], spreadT = [];
      const fbSum = s.gain(1 / N), toFb = s.adder(fbSum);
      const ssum = spreadOn ? s.gain(1) : null, toSides = spreadOn ? s.adder(ssum) : null;
      for (let i = 0; i < N; i++) {
        const d = s.delay(0.08);
        d.delayTime.value = bases[i];
        const lfo = s.lfo(0.8 * rates[i], { key: 'rate', mul: rates[i], wave: wave });
        const amp = s.gain(0.5 * 0.004);
        lfo.connect(amp); amp.connect(d.delayTime);
        input.connect(d);
        rateT.push([lfo.playbackRate, rates[i]]);
        depthT.push([amp.gain, 0.004]);
        let vo = null, toVo = null;
        if (spreadOn) {
          vo = s.gain(1 / N); toVo = s.adder(vo);
          toVo(d);
          const pos = N > 1 ? -1 + 2 * i / (N - 1) : 0;
          const up = s.gain(1);
          up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
          const split = s.splitter(2), merge = s.merger(2);
          const gL = s.gain(Math.min(1, 1 - sp0 * pos)), gR = s.gain(Math.min(1, 1 + sp0 * pos));
          vo.connect(up); up.connect(split); split.connect(gL, 0); split.connect(gR, 1);
          gL.connect(merge, 0, 0); gR.connect(merge, 0, 1); toSides(merge);
          spreadT.push([gL.gain, v => Math.min(1, 1 - v * pos)], [gR.gain, v => Math.min(1, 1 + v * pos)]);
        } else toSum(d);
        let prev = d;
        for (let k = 1; k < CHORUS_TAPS; k++) {
          const dk = s.delay(0.08); dk.delayTime.value = bases[i];
          amp.connect(dk.delayTime);
          prev.connect(dk); prev = dk;
          const g = s.gain(Math.pow(fb0, k));
          dk.connect(g); (toVo || toFb)(g);
          tapT.push([g.gain, powOf(k)]);
        }
      }
      if (spreadOn) ssum.connect(wd.wet);
      else {
        const all = s.gain(1);
        sum.connect(all); fbSum.connect(all);
        const fbOn = s.gain(fb0 > 0 ? 1 : 0), fbOff = s.gain(fb0 > 0 ? 0 : 1), psum = s.gain(1);
        sum.connect(fbOff); fbOff.connect(psum); all.connect(fbOn); fbOn.connect(psum);
        psum.connect(wd.wet);
        tapT.push.apply(tapT, pairTargets({ gOn: fbOn, gOff: fbOff }, v => v > 0));
      }
      wd.wet.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: { rate: multi(rateT), depth: multi(depthT), feedback: multi(tapT), spread: multi(spreadT), mix: wd.set } });
    },
  }, {
    type: 'flanger', label: 'Flanger', category: 'char',
    params: [P('rate', 'Rate', 0.05, 5, 0.01, 0.3, 'Hz', true), PCT(P('depth', 'Depth', 0, 1, 0.01, 0.6, '', true)),
      P('manual', 'Manual', 0.5, 10, 0.1, 4, 'ms', true),
      PCT(P('feedback', 'Feedback', -0.9, 0.9, 0.01, 0.5, '', true)), SHAPE(), MIX(0.5),
      Object.assign(P('stereo', 'Stereo phase', 0, 180, 5, 0, '°', false), { rebuild: true })],
    build: function (ctx, inst) {
      const s = shop(ctx), wave = waveOf(inst, 'flanger');
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 0.5);
      input.connect(wd.dry).connect(out);
      const fb0 = initNum(inst, 'feedback', 0.5, -0.9, 0.9), m0 = initNum(inst, 'manual', 4, 0.5, 10);
      const st = staticOf(inst, 'flanger', 'stereo');
      const rateT = [], depthT = [], manT = [], tapT = [];
      const lane = function (src, phase) {
        const lfo = s.lfo(0.3, { key: 'rate', wave: wave, phase: phase });
        rateT.push([lfo.playbackRate, null]);
        const amp = s.gain(0.6 * 0.003);
        const span = s.gain(m0 / FLANGE_MANUAL);
        lfo.connect(amp); amp.connect(span);
        depthT.push([amp.gain, 0.003]); manT.push([span.gain, v => v / FLANGE_MANUAL]);
        const sum = s.gain(1), toSum = s.adder(sum);
        let prev = src;
        for (let k = 0; k < FLANGE_TAPS; k++) {
          const d = s.delay(0.05); d.delayTime.value = m0 / 1000;
          span.connect(d.delayTime);
          manT.push([d.delayTime, v => v / 1000]);
          prev.connect(d); prev = d;
          const g = s.gain(Math.pow(fb0, k));
          d.connect(g); toSum(g);
          if (k) tapT.push([g.gain, powOf(k)]);
        }
        return { sum: sum, lfo: lfo };
      };
      const custom = { depth: multi(depthT), manual: multi(manT), feedback: multi(tapT), mix: wd.set };
      if (!(st > 0)) {
        const one = lane(input, 0);
        one.sum.connect(wd.wet); wd.wet.connect(out);
        return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: { rate: one.lfo.playbackRate }, custom: custom });
      }
      const up = s.gain(1);
      up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
      const split = s.splitter(2), merge = s.merger(2), gl = s.gain(1), gr = s.gain(1);
      input.connect(up); up.connect(split); split.connect(gl, 0); split.connect(gr, 1);
      lane(gl, 0).sum.connect(merge, 0, 0); lane(gr, st / 360).sum.connect(merge, 0, 1);
      merge.connect(wd.wet); wd.wet.connect(out);
      custom.rate = multi(rateT);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, custom: custom });
    },
  }, {
    type: 'phaser', label: 'Phaser', category: 'char',
    params: [
      P('rate', 'Rate', 0.05, 5, 0.01, 0.5, 'Hz', true), PCT(P('depth', 'Depth', 0, 1, 0.01, 0.7, '', true)), PCT(P('feedback', 'Feedback', 0, 0.9, 0.01, 0.4, '', true)), SHAPE(),
      CHOICE('stages', 'Stages', [[2, '2'], [4, '4'], [6, '6'], [8, '8']], 4, { rebuild: true }),
      P('centre', 'Centre', 0.25, 4, 0.01, 1, '×', true),
      MIX(0.5),
      Object.assign(P('stereo', 'Stereo phase', 0, 180, 5, 0, '°', false), { rebuild: true }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), wave = waveOf(inst, 'phaser');
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 0.5);
      input.connect(wd.dry).connect(out);
      const n = staticOf(inst, 'phaser', 'stages'), st = staticOf(inst, 'phaser', 'stereo');
      const bases = n === 4 ? [200, 400, 800, 1600] : Array.from({ length: n }, (_, i) => 200 * Math.pow(8, i / (n - 1)));
      const c0 = initNum(inst, 'centre', 1, 0.25, 4), fb0 = initNum(inst, 'feedback', 0.4, 0, 0.9);
      const rateT = [], depthT = [], centreT = [], tapT = [];
      const lane = function (src, phase) {
        const lfo = s.lfo(0.5, { key: 'rate', wave: wave, phase: phase });
        rateT.push([lfo.playbackRate, null]);
        const amps = bases.map(function (b) {
          const a = s.gain(0.7 * b * 0.7), cg = s.gain(c0);
          lfo.connect(a); a.connect(cg);
          depthT.push([a.gain, b * 0.7]); centreT.push([cg.gain, null]);
          return cg;
        });
        const sum = s.gain(1), toSum = s.adder(sum);
        let prev = src;
        for (let k = 0; k < PHASE_PASSES; k++) {
          bases.forEach(function (b, i) {
            const ap = s.biquad('allpass', b * c0, 1);
            amps[i].connect(ap.frequency);
            centreT.push([ap.frequency, b]);
            prev.connect(ap); prev = ap;
          });
          const g = s.gain(Math.pow(fb0, k));
          prev.connect(g); toSum(g);
          if (k) tapT.push([g.gain, powOf(k)]);
        }
        return sum;
      };
      if (!(st > 0)) lane(input, 0).connect(wd.wet);
      else {
        const up = s.gain(1);
        up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
        const split = s.splitter(2), merge = s.merger(2), gl = s.gain(1), gr = s.gain(1);
        input.connect(up); up.connect(split); split.connect(gl, 0); split.connect(gr, 1);
        lane(gl, 0).connect(merge, 0, 0); lane(gr, st / 360).connect(merge, 0, 1);
        merge.connect(wd.wet);
      }
      wd.wet.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: { rate: multi(rateT), depth: multi(depthT), feedback: multi(tapT), centre: multi(centreT), mix: wd.set } });
    },
  }, {
    type: 'vibrato', label: 'Vibrato', category: 'char',
    params: [P('rate', 'Rate', 0.1, 12, 0.1, 5, 'Hz', true), PCT(P('depth', 'Depth', 0, 1, 0.01, 0.3, '', true)), SHAPE()],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const d = s.delay(0.05); d.delayTime.value = 0.005;
      const lfo = s.lfo(5, { key: 'rate', wave: waveOf(inst, 'vibrato') });
      const amp = s.gain(0.3 * 0.003);
      lfo.connect(amp); amp.connect(d.delayTime);
      return unit({ input: d, output: d, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: { rate: lfo.playbackRate }, custom: { depth: multi([[amp.gain, 0.003]]) } });
    },
  }, {
    type: 'autowah', label: 'Auto-Wah', category: 'char',
    desc: 'A filter that sweeps up and down by itself, or opens as the sound gets louder: the guitar wah, on anything.',
    params: [
      CHOICE('mode', 'Motion', [[0, 'LFO'], [1, 'Envelope']], 0, { rebuild: true }),
      P('base', 'Base', 200, 4000, 1, 500, 'Hz', true),
      P('range', 'Range', 100, 5000, 1, 2500, 'Hz', true),
      P('resonance', 'Resonance', 0.5, 15, 0.1, 5, '', true),
      P('rate', 'Rate', 0.1, 8, 0.01, 2, 'Hz', true),
      P('sensitivity', 'Sensitivity', 0.25, 10, 0.05, 4, '', true),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), input = s.gain(1);
      const wah = s.biquad('bandpass', initNum(inst, 'base', 500, 200, 4000), initNum(inst, 'resonance', 5, 0.5, 15));
      const span = s.gain(initNum(inst, 'range', 2500, 100, 5000));
      input.connect(wah); span.connect(wah.frequency);
      const aps = { base: wah.frequency, range: span.gain, resonance: wah.Q };
      if (staticOf(inst, 'autowah', 'mode') === 1) {
        const rect = s.shaper(WAH_RECTIFY), mono = s.gain(1);
        mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
        const smooth = s.biquad('lowpass', WAH_FOLLOW_HZ, BUTTERWORTH_DB);
        const sens = s.gain(initNum(inst, 'sensitivity', 4, 0.25, 10)), held = s.shaper(WAH_CLAMP);
        input.connect(rect); rect.connect(mono); mono.connect(smooth); smooth.connect(sens); sens.connect(held); held.connect(span);
        aps.sensitivity = sens.gain;
      } else {
        const rateP = paramOf('autowah', 'rate');
        const cycOf = function (sceneAtStart) {
          const raw = inst && inst.params ? inst.params.rate : undefined;
          if (!rateP || !FM.isAnimated(raw) || typeof FM.integrateProp !== 'function') return null;
          return FM.integrateProp(raw, 0, sceneAtStart, function (t) { return valueAt(inst, rateP, t); });
        };
        const lfo = s.lfo(initNum(inst, 'rate', 2, 0.1, 8), { key: 'rate', wave: 'hann', cycOf: cycOf });
        lfo.connect(span);
        aps.rate = lfo.playbackRate;
      }
      return unit({ input: input, output: wah, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos, params: aps });
    },
  }, {
    type: 'ringmod', label: 'Ring Mod', category: 'char',
    params: [
      P('freq', 'Frequency', 10, 2000, 1, 220, 'Hz', true),
      CHOICE('shape', 'Shape', [[0, 'Sine'], [1, 'Square'], [2, 'Triangle']], 0, { rebuild: true }),
      P('sweep', 'Sweep rate', 0, 5, 0.01, 0, 'Hz', true),
      PCT(P('sweepdepth', 'Sweep depth', 0, 1, 0.01, 0, '', true)),
      MIX(1),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const ring = s.gain(0);
      const RING_SECS = 0.1;
      const wave = ['sine', 'square', 'tri'][staticOf(inst, 'ringmod', 'shape')] || 'sine';
      const lfo = s.lfo(220, { key: 'freq', secs: RING_SECS, wave: wave });
      lfo.connect(ring.gain);
      const f0 = initNum(inst, 'freq', 220, 10, 2000), sd0 = initNum(inst, 'sweepdepth', 0, 0, 1);
      const ringB = s.gain(0);
      const lfoB = s.lfo(220, { key: 'freq', secs: RING_SECS, wave: wave });
      lfoB.connect(ringB.gain);
      const sw = s.lfo(0, { key: 'sweep' });
      const swDepth = s.gain(sd0 * 0.5), swRate = s.gain(f0 * RING_SECS);
      sw.connect(swDepth); swDepth.connect(swRate); swRate.connect(lfoB.playbackRate);
      const rOff = s.gain(sd0 > 0 ? 0 : 1), rOn = s.gain(sd0 > 0 ? 1 : 0), rSum = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      input.connect(wd.dry).connect(out);
      input.connect(ring); ring.connect(rOff); rOff.connect(rSum);
      input.connect(ringB); ringB.connect(rOn); rOn.connect(rSum);
      rSum.connect(wd.wet); wd.wet.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        params: { sweep: sw.playbackRate },
        custom: {
          freq: multi([[lfo.playbackRate, RING_SECS], [lfoB.playbackRate, RING_SECS], [swRate.gain, RING_SECS]]),
          sweepdepth: multi([[swDepth.gain, 0.5]].concat(pairTargets({ gOn: rOn, gOff: rOff }, v => v > 0))),
          mix: wd.set,
        } });
    },
  }, {
    type: 'vocalremove', label: 'Vocal Remove', category: 'char',
    params: [PCT(P('amount', 'Amount', 0, 1, 0.01, 1, '', true)), Object.assign(PCT(P('bassKeep', 'Keep Bass', 0, 1, 0.01, 1, '', true)), { overriddenBy: 'mode', liveWhen: 0 }),
      Object.assign(P('bassFreq', 'Keep bass below', 60, 400, 1, 180, 'Hz', true), { overriddenBy: 'mode', liveWhen: 0, alsoGate: { by: 'bassKeep', deadAt: 0 } }),
      Object.assign(PCT(P('highKeep', 'Keep highs', 0, 1, 0.01, 0, '', true)), { overriddenBy: 'mode', liveWhen: 0 }),
      CHOICE('mode', 'Mode', [[0, 'Remove vocals'], [1, 'Centre only']], 0, { rebuild: true, note: 'Centre only is approximate: it keeps what both speakers share, which is mostly the voice, but also the bass and anything else mixed to the middle.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'amount', 1);
      input.connect(wd.dry).connect(out);
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const split = s.splitter(2);
      input.connect(split);
      if (staticOf(inst, 'vocalremove', 'mode') === 1) {
        const mid = s.gain(0.5);
        split.connect(mid, 0); split.connect(mid, 1);
        mid.connect(wd.wet); wd.wet.connect(out);
        return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, custom: { amount: wd.set } });
      }
      const sP = s.gain(1), sN = s.gain(-1), side = s.gain(1);
      split.connect(sP, 0); split.connect(sN, 1);
      sP.connect(side); sN.connect(side);
      const mono = s.gain(0.5);
      split.connect(mono, 0); split.connect(mono, 1);
      const lp = s.biquad('lowpass', initNum(inst, 'bassFreq', 180, 60, 400), 0.5);
      const bass = s.gain(1);
      mono.connect(lp); lp.connect(bass);
      const toWet = s.adder(wd.wet); toWet(side); toWet(bass);
      const hp = s.biquad('highpass', 8000, BUTTERWORTH_DB), highs = s.gain(initNum(inst, 'highKeep', 0, 0, 1));
      mono.connect(hp); hp.connect(highs); toWet(highs);
      wd.wet.connect(out);
      return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs, params: { bassKeep: bass.gain, bassFreq: lp.frequency, highKeep: highs.gain }, custom: { amount: wd.set } });
    },
  }, {
    type: 'pitch', label: 'Pitch Shift', category: 'char',
    params: [P('semitones', 'Semitones', -24, 24, 1, 0, 'st', true), P('cents', 'Fine tune', -100, 100, 1, 0, '¢', true),
      Object.assign(P('grain', 'Grain', 20, 200, 1, 100, 'ms', false), { rebuild: true }),
      MIX(1)],
    hint: 'The shifted sound lands a little late (about 1/20 of a second an octave up, half the Grain). Keep Mix at 100% for a clean result: lower, the late copy sounds like an echo.',
    build: function (ctx, inst) {
      const s = shop(ctx);
      const input = s.gain(1), out = s.gain(1);
      const wd = wetDry(s, inst, 'mix', 1);
      input.connect(wd.dry).connect(out);
      const G = staticOf(inst, 'pitch', 'grain') / 1000;
      const gA = s.delay(0.2), gB = s.delay(0.2);
      const mA = s.gain(0), mB = s.gain(0);
      const rampA = s.lfo(1 / G, { wave: 'ramp', secs: G }), rampB = s.lfo(1 / G, { wave: 'ramp', secs: G, phase: 0.5 });
      rampA.connect(mA); rampB.connect(mB);
      mA.connect(gA.delayTime); mB.connect(gB.delayTime);
      const lA = s.gain(1), lB = s.gain(1);
      const wA = s.gain(0), wB = s.gain(0);
      const winA = s.lfo(1 / G, { wave: 'win', secs: G }), winB = s.lfo(1 / G, { wave: 'win', secs: G, phase: 0.5 });
      winA.connect(lA); lA.connect(wA.gain);
      winB.connect(lB); lB.connect(wB.gain);
      const toWet = s.adder(wd.wet);
      input.connect(gA); gA.connect(wA); toWet(wA);
      input.connect(gB); gB.connect(wB); toWet(wB);
      const LONG_AT = 12;
      const SHORT_MAX = 0.2;
      const LONG_LEN = Math.max(0.5, 3.25 * G);
      const gA2 = s.delay(LONG_LEN), gB2 = s.delay(LONG_LEN);
      mA.connect(gA2.delayTime); mB.connect(gB2.delayTime);
      const lA2 = s.gain(0), lB2 = s.gain(0);
      const wA2 = s.gain(0), wB2 = s.gain(0);
      winA.connect(lA2); lA2.connect(wA2.gain);
      winB.connect(lB2); lB2.connect(wB2.gain);
      input.connect(gA2); gA2.connect(wA2); toWet(wA2);
      input.connect(gB2); gB2.connect(wB2); toWet(wB2);
      const sqA = s.gain(0), sqB = s.gain(0);
      winA.connect(sqA); winA.connect(sqA.gain);
      winB.connect(sqB); winB.connect(sqB.gain);
      const qA = s.gain(0), qB = s.gain(0);
      sqA.connect(qA); qA.connect(wA.gain);
      sqB.connect(qB); qB.connect(wB.gain);
      wd.wet.connect(out);
      let st = Math.round(initNum(inst, 'semitones', 0, -24, 24));
      let ct = initNum(inst, 'cents', 0, -100, 100);
      const dOf = function (v) { const r = Math.pow(2, v / 12); return Math.abs(1 - r) * G; };
      const upOf = function (v) { return Math.pow(2, v / 12) > 1; };
      const targets = function (v, fine) {
        const up = upOf(v), D = dOf(v);
        const long = v > LONG_AT, on = v ? 1 : 0;
        const Ds = Math.min(D, SHORT_MAX);
        const depth = long ? 0 : on, b = fine ? Math.min(1, Math.abs(v)) : 1;
        return [
          [gA.delayTime, up ? Ds : 0], [gB.delayTime, up ? Ds : 0],
          [gA2.delayTime, up ? D : 0], [gB2.delayTime, up ? D : 0],
          [mA.gain, up ? -D : D], [mB.gain, up ? -D : D],
          [lA.gain, depth * b], [lB.gain, depth * b], [qA.gain, depth * (1 - b)], [qB.gain, depth * (1 - b)],
          [wA.gain, v ? 0 : 1],
          [lA2.gain, long ? 1 : 0], [lB2.gain, long ? 1 : 0],
        ];
      };
      const built0 = targets(st + ct / 100, ct);
      built0.forEach(function (t) { t[0].value = t[1]; });
      const SLEW = 0.02;
      let slewAt = -Infinity, slewTo = built0.map(function (t) { return t[1]; }), glided = false;
      const reshape = function (v, fine) {
        FM._pitchReshapes = (FM._pitchReshapes || 0) + 1;
        const now = ctx.currentTime, tg = targets(v, fine), end = now + SLEW;
        const again = now <= slewAt, moving = now < slewAt + SLEW;
        tg.forEach(function (t, i) {
          const ap = t[0];
          try {
            if (glided) { const cur = ap.value; ap.cancelScheduledValues(now); ap.setValueAtTime(cur, now); }
            else if (again) ap.cancelScheduledValues(end);
            else if (!moving) ap.setValueAtTime(slewTo[i], now);
            ap.linearRampToValueAtTime(t[1], end);
          } catch (e) { try { ap.value = t[1]; } catch (e2) {} }
        });
        slewAt = now; slewTo = tg.map(function (t) { return t[1]; }); glided = false;
      };
      const kfd = function (key) { return FM.isAnimated(inst && inst.params ? inst.params[key] : undefined); };
      const other = function (key, t, lo, hi) {
        const raw = inst && inst.params ? inst.params[key] : undefined;
        let v = FM.isAnimated(raw) ? FM.evalProp(raw, isFinite(t) ? t : 0) : raw;
        if (typeof v !== 'number' || !isFinite(v)) v = 0;
        return clamp(v, lo, hi);
      };
      const glide = function (v, fine, when, ramp) {
        FM._pitchGlides = (FM._pitchGlides || 0) + 1;
        glided = true;
        targets(v, fine).forEach(function (t) {
          try { ramp ? t[0].linearRampToValueAtTime(t[1], when) : t[0].setValueAtTime(t[1], when); } catch (e) {}
        });
      };
      return unit({
        input: input, output: out, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: {
          semitones: function (v, when, ramp, sceneT) {
            if (!kfd('semitones') && !kfd('cents')) { v = Math.round(clamp(v, -24, 24)); if (v !== st) { st = v; reshape(st + ct / 100, ct); } return; }
            if (!kfd('semitones')) return;
            const c = other('cents', sceneT, -100, 100);
            glide(clamp(v, -24, 24) + c / 100, c, Math.max(0, when || 0), !!ramp);
          },
          cents: function (v, when, ramp, sceneT) {
            if (!kfd('semitones') && !kfd('cents')) { v = clamp(v, -100, 100); if (v !== ct) { ct = v; reshape(st + ct / 100, ct); } return; }
            if (kfd('semitones')) return;
            const c = clamp(v, -100, 100);
            glide(Math.round(other('semitones', sceneT, -24, 24)) + c / 100, c, Math.max(0, when || 0), !!ramp);
          },
          mix: wd.set,
        },
      });
    },
  });
  const TG_PATTERNS = [[0, 'Eighths'], [1, '16ths'], [2, 'Offbeat'], [3, 'Trance'], [4, 'Dotted'], [5, 'Long'], [6, 'Triplets'], [7, 'Half-time'], [8, 'Random']];
  const TG_STR = ['x-x-x-x-x-x-x-x-', 'x-x-x-x-x-x-x-x-x-x-x-x-x-x-x-x-', '--xx--xx--xx--xx', 'xx-xx-x-xx-xx-x-',
    'x--x--x-x--x--x-', 'xxx-xxx-xxx-xxx-', 'x-x-x-x-x-x-x-x-x-x-x-x-', 'xx--xx--xx--xx--'];
  const TG_RANDOM = (function () { const r = rng(0x7a6e9); let s = ''; for (let b = 0; b < 8; b++) for (let i = 0; i < 16; i++) s += (i === 0 || r() < 0.55) ? 'x' : '-'; return s; })();
  const TG_STUTTER = [[0, 'Off'], [1, '×2'], [2, '×4'], [3, '×8']], TG_REPS = [0, 2, 4, 8];
  const TG_DECLICK = 0.0025, TG_MAXDELAY = 8;
  function tgStr(pat) { return pat === 8 ? TG_RANDOM : (TG_STR[pat] || TG_STR[3]); }
  function tgOpen(str) {
    const n = str.length, out = [];
    for (let i = 0; i < n;) {
      if (str[i] !== 'x') { i++; continue; }
      let j = i; while (j < n && str[j] === 'x') j++;
      out.push([i / n, j / n]); i = j;
    }
    if (out.length > 1 && str[0] === 'x' && str[n - 1] === 'x') { const first = out.shift(); out[out.length - 1][1] = 1 + first[1]; }
    return out;
  }
  const tgRise = x => (x <= 0 ? 0 : (x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x)));
  const _tgCache = {};
  function tgCached(key, make) {
    if (_tgCache[key]) return _tgCache[key];
    const keys = Object.keys(_tgCache); if (keys.length > 16) delete _tgCache[keys[0]];
    return (_tgCache[key] = make());
  }
  function tgGate(ctx, pat, A, R, secs) {
    const sr = ctx.sampleRate, len = Math.max(64, Math.round(sr * Math.min(secs, 8)));
    return tgCached('g|' + pat + '|' + A + '|' + R + '|' + secs.toFixed(6) + '|' + len + '|' + sr, function () {
      const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), a = A / secs, r = R / secs;
      tgOpen(tgStr(pat)).forEach(function (iv) {
        const x0 = iv[0], x1 = iv[1], top = tgRise((x1 - x0) / a);
        for (let i = Math.floor(x0 * len), end = Math.ceil((x1 + r) * len); i <= end; i++) {
          const p = i / len, v = p < x0 ? 0 : (p <= x1 ? tgRise((p - x0) / a) : top * (1 - tgRise((p - x1) / r)));
          const k = ((i % len) + len) % len;
          if (v > d[k]) d[k] = v;
        }
      });
      return buf;
    });
  }
  function tgStutter(ctx, reps, secs) {
    const sr = ctx.sampleRate, len = Math.max(64, Math.round(sr * Math.min(secs, 8)));
    return tgCached('s|' + reps + '|' + secs.toFixed(6) + '|' + len + '|' + sr, function () {
      const del = ctx.createBuffer(1, len, sr), env = ctx.createBuffer(1, len, sr), dd = del.getChannelData(0), de = env.getChannelData(0);
      const w0 = 0.75, S = 0.25 / reps, D = Math.min(TG_DECLICK / secs, S / 4);
      for (let i = 0; i < len; i++) {
        const p = i / len;
        let k = p >= w0 ? Math.floor((p - w0) / S + 1e-9) : 0; if (k > reps - 1) k = reps - 1;
        dd[i] = k * S;
        let dist = p < 1 - p ? p : 1 - p;
        for (let j = 1; j < reps; j++) { const q = Math.abs(p - (w0 + j * S)); if (q < dist) dist = q; }
        de[i] = tgRise(dist / D);
      }
      return [del, env];
    });
  }
  const tgOctave = raw => (FM.isAnimated(raw) ? 'k' : ((typeof raw === 'number' && raw > 0) ? Math.floor(Math.log2(raw)) : 'off'));
  const TG_TEMPO = TEMPO('trancegate', 'rate', 0.5, 16, 6);
  Object.assign(TG_TEMPO[0], { rebuild: true, rebuildIf: tgOctave });
  Object.assign(TG_TEMPO[1], { rebuild: true });
  DEFS.push({
    type: 'trancegate', label: 'Trance Gate', category: 'dyn',
    params: [
      CHOICE('pattern', 'Pattern', TG_PATTERNS, 3, { rebuild: true }),
      Object.assign(SYNCED(P('rate', 'Step rate', 0.5, 16, 0.1, 8, 'Hz', true)), { rebuild: true, rebuildIf: tgOctave }),
      ...TG_TEMPO,
      PCT(P('depth', 'Depth', 0, 1, 0.01, 1, '', true)),
      Object.assign(P('attack', 'Attack', 0.5, 50, 0.5, 2, 'ms', false), { rebuild: true }),
      Object.assign(P('release', 'Release', 0.5, 100, 0.5, 10, 'ms', false), { rebuild: true }),
      CHOICE('stutter', 'Stutter', TG_STUTTER, 0, { rebuild: true, note: 'Repeats a slice of the last beat of every bar.' }),
    ],
    build: function (ctx, inst) {
      const s = shop(ctx), pat = staticOf(inst, 'trancegate', 'pattern'), reps = TG_REPS[staticOf(inst, 'trancegate', 'stutter')] || 0;
      const A = staticOf(inst, 'trancegate', 'attack') / 1000, R = staticOf(inst, 'trancegate', 'release') / 1000;
      const steps = pat === 8 ? 128 : 16;
      const loops = [], bars = [];
      const ts = tempoSync(inst, 'trancegate', 'rate', 0.5, 16, function (x, when, ramp) {
        loops.forEach(l => put(l[0], x / l[1] * l[2], when, ramp));
        bars.forEach(ap => put(ap, 16 / x, when, ramp));
      });
      const rate0 = ts.now(0), cyc0 = steps / rate0, bar0 = 16 / rate0, d0 = initNum(inst, 'depth', 1, 0, 1);
      const input = s.gain(1), vca = s.gain(1 - d0), amp = s.gain(d0);
      const gBuf = tgGate(ctx, pat, A, R, cyc0);
      const gl = s.lfo(1 / cyc0, { key: 'rate', mul: 1 / steps, buffer: gBuf, hzOf: ts.hzOf });
      loops.push([gl.playbackRate, steps, gBuf.duration]);
      gl.connect(amp); amp.connect(vca.gain);
      let head = input;
      if (reps) {
        const sb = tgStutter(ctx, reps, bar0), dl = s.delay(TG_MAXDELAY), scale = s.gain(bar0), dip = s.gain(0);
        const dLfo = s.lfo(1 / bar0, { key: 'rate', mul: 1 / 16, buffer: sb[0], hzOf: ts.hzOf });
        const eLfo = s.lfo(1 / bar0, { key: 'rate', mul: 1 / 16, buffer: sb[1], hzOf: ts.hzOf });
        loops.push([dLfo.playbackRate, 16, sb[0].duration], [eLfo.playbackRate, 16, sb[1].duration]);
        bars.push(scale.gain);
        dLfo.connect(scale); scale.connect(dl.delayTime);
        eLfo.connect(dip.gain);
        input.connect(dl); dl.connect(dip); head = dip;
      }
      head.connect(vca);
      return unit({
        input: input, output: vca, nodes: s.nodes, oscs: s.oscs, lfos: s.lfos,
        custom: { rate: ts.rate, bpm: ts.bpm, note: ts.note, depth: multi([[vca.gain, v => 1 - v], [amp.gain, null]]) },
      });
    },
  });
  const outMax = d => (typeof d.outputMax === 'number' ? d.outputMax : 12);
  const OUTPUT_P = d => P('output', 'Output', -24, outMax(d), 0.5, 0, 'dB', true);
  const NO_MIX = { gain: 1, vocalremove: 1 }, NO_OUTPUT = { gain: 1 };
  function mixOutput(ctx, inst, d, u, addMix, addOut) {
    if (!u) return u;
    const nodes = [];
    const g = v => { const n = ctx.createGain(); n.gain.value = v; nodes.push(n); return n; };
    const out = g(addOut ? dbToLin(initNum(inst, 'output', 0, -24, outMax(d))) : 1);
    let input = u.input, mixSet = null, dryFlip = null;
    if (addMix) {
      const m0 = initNum(inst, 'mix', 1, 0, 1);
      const inG = g(1), wet = g(m0), dry = g(1 - m0);
      inG.connect(u.input); u.output.connect(wet); wet.connect(out);
      let from = inG;
      const lagS = d.dryLag ? d.dryLag(ctx, inst) : 0;
      if (lagS > 0) { const lag = ctx.createDelay(0.05); lag.delayTime.value = lagS; nodes.push(lag); inG.connect(lag); from = lag; }
      if (d.dryLagWhile) {
        const w = d.dryLagWhile;
        const extra = dryLine(mx => { const n = ctx.createDelay(mx); nodes.push(n); return n; }, oversampleSecs(ctx, w.over));
        const pair = bypassPair({ gain: g }, from, extra, extra, w.on(staticOf(inst, d.type, w.key)));
        dryFlip = multi(pairTargets(pair, w.on));
        from = pair.out;
      }
      from.connect(dry); dry.connect(out);
      input = inG;
      mixSet = multi([[wet.gain, null], [dry.gain, x => 1 - x]]);
    } else u.output.connect(out);
    const own = key => (addMix && key === 'mix') || (addOut && key === 'output');
    const drive = function (key, v, when, ramp) {
      if (key === 'mix') { mixSet(v, when, ramp); return; }
      put(out.gain, dbToLin(v), when, ramp);
    };
    const flipDry = function (key, v, when, ramp) { if (dryFlip && key === d.dryLagWhile.key) dryFlip(v, when, ramp); };
    return {
      input: input, output: out, window: u.window, meter: u.meter, arm: u.arm,
      param: function (key) { return own(key) ? null : u.param(key); },
      set: function (key, v, when, sceneT) { if (own(key)) drive(key, v, when, false); else { u.set(key, v, when, sceneT); flipDry(key, v, when, false); } },
      ramp: function (key, v, when, sceneT) { if (own(key)) drive(key, v, when, true); else { u.ramp(key, v, when, sceneT); flipDry(key, v, when, true); } },
      dispose: function () { u.dispose(); nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); },
    };
  }
  DEFS.forEach(function (d) {
    const has = k => d.params.some(p => p.key === k);
    const addMix = !has('mix') && !NO_MIX[d.type], addOut = !has('output') && !NO_OUTPUT[d.type];
    if (addOut) {
      const mi = d.params.findIndex(p => p.key === 'mix');
      if (mi >= 0) d.params.splice(mi, 0, OUTPUT_P(d)); else d.params.push(OUTPUT_P(d));
    }
    if (addMix) d.params.push(MIX(1));
    if (!addMix && !addOut) return;
    const build = d.build;
    d.build = function (ctx, inst, layer) { return mixOutput(ctx, inst, d, build.call(d, ctx, inst, layer), addMix, addOut); };
  });
  const LM_SLICE = 0.01, LM_BLOCK = 0.4, LM_HOP = 0.1;
  const LM_RATE = 24000, LM_MAX_BYTES = 64 * 1024 * 1024, LM_MAX_SECS = 300;
  const LM_STEP = 1 << 18, LM_MAX_GAIN = 64, LM_FADE = 0.05;
  function lmFilters(rate) {
    const sk = Math.tan(Math.PI * 1681.974450955533 / rate), sq = 0.7071752369554196;
    const vh = Math.pow(10, 3.999843853973347 / 20), vb = Math.pow(vh, 0.4996667741545416), sa = 1 + sk / sq + sk * sk;
    const hk = Math.tan(Math.PI * 38.13547087602444 / rate), hq = 0.5003270373238773, ha = 1 + hk / hq + hk * hk;
    return [[(vh + vb * sk / sq + sk * sk) / sa, 2 * (sk * sk - vh) / sa, (vh - vb * sk / sq + sk * sk) / sa, 2 * (sk * sk - 1) / sa, (1 - sk / sq + sk * sk) / sa],
      [1, -2, 1, 2 * (hk * hk - 1) / ha, (1 - hk / hq + hk * hk) / ha]];
  }
  function lmWeights(n) {
    if (n === 4) return [1, 1, 1.41, 1.41];
    if (n === 5) return [1, 1, 1, 1.41, 1.41];
    const w = [];
    for (let i = 0; i < n; i++) w.push(n <= 3 || i < 3 ? 1 : (i === 3 ? 0 : 1.41));
    return w;
  }
  function lmProfiler(buf) {
    const sr = buf.sampleRate, len = buf.length, nch = buf.numberOfChannels, w = lmWeights(nch), f = lmFilters(sr);
    const sl = Math.max(1, Math.round(sr * LM_SLICE)), n = Math.ceil(len / sl);
    const e = new Float64Array(n), pk = new Float32Array(n), st = [], sh = f[0], hp = f[1];
    for (let c = 0; c < nch; c++) st.push(new Float64Array(8));
    let at = 0;
    return { prof: { sr: sr, sl: sl, len: len, nch: nch, e: e, pk: pk }, step: function (frames) {
      const to = Math.min(len, at + frames);
      for (let c = 0; c < nch; c++) {
        const d = buf.getChannelData(c), g = w[c], z = st[c];
        let x1 = z[0], x2 = z[1], y1 = z[2], y2 = z[3], u1 = z[4], u2 = z[5], v1 = z[6], v2 = z[7];
        for (let i = at; i < to; i++) {
          const x = d[i] || 0, k = (i / sl) | 0, ax = x < 0 ? -x : x;
          if (ax > pk[k]) pk[k] = ax;
          const y = sh[0] * x + sh[1] * x1 + sh[2] * x2 - sh[3] * y1 - sh[4] * y2;
          x2 = x1; x1 = x; y2 = y1; y1 = y;
          const v = y - 2 * u1 + u2 - hp[3] * v1 - hp[4] * v2;
          u2 = u1; u1 = y; v2 = v1; v1 = v;
          if (g) e[k] += g * v * v;
        }
        z[0] = x1; z[1] = x2; z[2] = y1; z[3] = y2; z[4] = u1; z[5] = u2; z[6] = v1; z[7] = v2;
      }
      at = to;
      return at >= len;
    } };
  }
  function lmOf(p, t0, t1, heard) {
    const sd = p.sl / p.sr, n = p.e.length, k2 = heard && p.nch === 1 ? 2 : 1;
    const a = clamp(Math.round(t0 / sd), 0, n), b = clamp(Math.round(t1 / sd), 0, n);
    if (!(b > a)) return null;
    let peak = 0;
    for (let k = clamp(Math.floor(t0 / sd), 0, n), kb = clamp(Math.ceil(t1 / sd), 0, n); k < kb; k++) if (p.pk[k] > peak) peak = p.pk[k];
    const frames = (k0, k1) => Math.min(k1 * p.sl, p.len) - k0 * p.sl;
    const sum = (k0, k1) => { let s = 0; for (let k = k0; k < k1; k++) s += p.e[k]; return s; };
    const bs = Math.max(1, Math.round(LM_BLOCK / sd)), hop = Math.max(1, Math.round(LM_HOP / sd)), z = [];
    for (let k = a; k + bs <= b; k += hop) z.push(k2 * sum(k, k + bs) / frames(k, k + bs));
    if (!z.length) z.push(k2 * sum(a, b) / frames(a, b));
    const L = x => -0.691 + 10 * Math.log10(x), mean = list => list.reduce((s, x) => s + x, 0) / list.length;
    const gated = z.filter(x => x > 0 && L(x) > -70);
    if (!gated.length) return { lufs: null, peak: peak };
    const rel = L(mean(gated)) - 10;
    return { lufs: L(mean(gated.filter(x => L(x) > rel))), peak: peak };
  }
  function lmMedia(layer) {
    if (!layer || layer.id == null || !FM.media || typeof FM.media.get !== 'function') return null;
    return FM.media.get(layer.id) || null;
  }
  function lmOwner(inst) {
    const ls = (FM.scene && FM.scene.layers) || [];
    for (let i = 0; i < ls.length; i++) if (ls[i] && Array.isArray(ls[i].audioFx) && ls[i].audioFx.indexOf(inst) >= 0) return ls[i];
    return null;
  }
  function lmRec(media) {
    const src = media.file || media.audioBuffer || null;
    let r = media._loud;
    if (!r || r.src !== src) r = media._loud = { src: src, prof: null, pending: null, last: '', memo: null };
    return r;
  }
  function lmWhyNot(media) {
    if (media.audioBuffer) return '';
    if (media.audioBuffer === null || !media.file || typeof FM.decodeAudio !== 'function') return 'nosound';
    if (!(media.file.size <= LM_MAX_BYTES) || !(media.duration > 0 && media.duration <= LM_MAX_SECS)) return 'toolong';
    return '';
  }
  function lmFor(layer, r) {
    const t0 = Math.max(0, +layer.trimStart || 0), d = Math.max(0, +layer.duration || 0);
    let adv = FM.layerSourceAdvance ? FM.layerSourceAdvance(layer, d) : d;
    if (!(adv >= 0) || !isFinite(adv)) adv = d;
    const m = r.memo, t1 = t0 + adv;
    if (m && m.t0 === t0 && m.t1 === t1 && m.prof === r.prof) return m.val;
    r.memo = { t0: t0, t1: t1, prof: r.prof, val: lmOf(r.prof, t0, t1, true) };
    return r.memo.val;
  }
  function lmMeasured(layer, media) {
    const r = lmRec(media);
    return r.prof ? lmFor(layer, r) : null;
  }
  function lmPrepare(layer, media) {
    if (!media) return Promise.resolve(null);
    const r = lmRec(media);
    if (r.prof) return Promise.resolve(lmFor(layer, r));
    if (!r.pending) {
      const why = lmWhyNot(media);
      if (why) { r.last = why; return Promise.resolve(null); }
      const have = media.audioBuffer, file = media.file;
      r.last = 'measuring';
      r.pending = (async function () {
        const buf = have || await FM.decodeAudio(file, { rate: LM_RATE });
        if (!buf || typeof buf.getChannelData !== 'function' || !(buf.length > 0)) return null;
        const pr = lmProfiler(buf);
        while (!pr.step(LM_STEP)) await new Promise(res => setTimeout(res, 0));
        return pr.prof;
      })().then(prof => prof, () => null).then(function (prof) {
        if (media._loud === r) {
          r.pending = null;
          if (prof) { r.prof = prof; r.last = ''; } else r.last = 'failed';
        }
        lmTell();
        return prof;
      });
      lmTell();
    }
    return r.pending.then(() => (r.prof ? lmFor(layer, r) : null));
  }
  function lmLinear(m, target, guard, ceilDb) {
    if (!m || typeof m.lufs !== 'number' || !isFinite(m.lufs)) return -1;
    let g = Math.min(dbToLin(target - m.lufs), LM_MAX_GAIN);
    if (guard >= 0.5 && m.peak > 0) g = Math.min(g, dbToLin(ceilDb) / m.peak);
    return g;
  }
  function lmGain(m, target, guard, ceilDb) {
    const g = lmLinear(m, target, guard, ceilDb);
    if (g < 0) return null;
    const want = target - m.lufs, full = dbToLin(want);
    return { g: g, want: want, held: g < full, byGuard: g < Math.min(full, LM_MAX_GAIN) };
  }
  function lmBuild(ctx, inst, layer) {
    const s = shop(ctx), input = s.gain(1), gain = s.gain(1), direct = s.gain(1), out = s.gain(1);
    const pre = s.gain(1), clip = s.shaper(HARD_CLIP), post = s.gain(1), guarded = s.gain(0);
    input.connect(gain); gain.connect(direct); direct.connect(out);
    gain.connect(pre); pre.connect(clip); clip.connect(post); post.connect(guarded); guarded.connect(out);
    const media = lmMedia(layer);
    if (media) lmPrepare(layer, media);
    const v = { target: staticOf(inst, 'loudnessmatch', 'target'), guard: staticOf(inst, 'loudnessmatch', 'guard'), ceiling: staticOf(inst, 'loudnessmatch', 'ceiling') };
    const aps = [gain.gain, guarded.gain, direct.gain, pre.gain, post.gain], now = new Float64Array(5), last = new Float64Array(5);
    let first = true;
    function apply(when) {
      const g = media ? lmLinear(lmMeasured(layer, media), v.target, v.guard, v.ceiling) : -1;
      const cap = dbToLin(v.ceiling), on = g >= 0 && v.guard >= 0.5 ? 1 : 0;
      now[0] = g >= 0 ? g : 1; now[1] = on; now[2] = 1 - on; now[3] = 1 / cap; now[4] = cap;
      let same = !first;
      for (let i = 0; i < 5 && same; i++) same = now[i] === last[i];
      if (same) return;
      for (let i = 0; i < 5; i++) {
        if (first) aps[i].setValueAtTime(now[i], when);
        else aps[i].setTargetAtTime(now[i], when, LM_FADE / 3);
        last[i] = now[i];
      }
      first = false;
    }
    const setter = key => function (x, when) { v[key] = x; apply(when); };
    return unit({ input: input, output: out, nodes: s.nodes, oscs: s.oscs,
      custom: { target: setter('target'), guard: setter('guard'), ceiling: setter('ceiling') } });
  }
  const lmDb = x => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1);
  const lmLufs = x => (x < 0 ? '−' : '') + Math.abs(x).toFixed(1) + ' LUFS';
  function lmState(layer, inst) {
    const until = ' It plays at its own level until then.';
    const media = lmMedia(layer);
    if (!media) return { state: 'none', text: 'There is no sound here to measure, so it plays at its own level.' };
    const r = lmRec(media);
    if (!r.prof) {
      if (r.pending) return { state: 'measuring', text: 'Measuring this clip…' + until };
      const why = lmWhyNot(media) || r.last;
      if (why === 'toolong') return { state: 'toolong', text: 'This file is too big to measure here before it is exported (over 64 MB or 5 minutes). The export measures it and matches it; the preview plays it at its own level until then.' };
      if (why === 'nosound') return { state: 'nosound', text: 'This clip has no sound to measure, so it plays at its own level.' };
      if (why === 'failed') return { state: 'failed', text: 'Its sound could not be read, so it plays at its own level. It is tried again the next time it plays or is exported.' };
      return { state: 'waiting', text: 'Not measured yet.' + until };
    }
    const m = lmFor(layer, r);
    if (!m) return { state: 'none', text: 'This clip plays none of its file’s sound, so there is nothing to match.' };
    if (m.lufs == null) return { state: 'silent', peak: m.peak, gain: 0, text: 'Nothing in this clip is louder than −70 LUFS, so there is nothing to match: it plays at its own level.' };
    const target = staticOf(inst, 'loudnessmatch', 'target');
    const gg = lmGain(m, target, staticOf(inst, 'loudnessmatch', 'guard'), staticOf(inst, 'loudnessmatch', 'ceiling'));
    const db = 20 * Math.log10(gg.g), reaches = m.lufs + db;
    let text = 'It measures ' + lmLufs(m.lufs) + ', its loudest sample at ' + lmDb(20 * Math.log10(Math.max(m.peak, 1e-9))) + ' dB';
    if (!gg.held) text += ': ' + lmDb(db) + ' dB brings it to ' + lmLufs(target) + '.';
    else text += '. It needs ' + lmDb(gg.want) + ' dB to reach ' + lmLufs(target) + ', but ' + (gg.byGuard ? 'Peak guard holds it to ' + lmDb(db) + ' dB' : 'it lifts ' + lmDb(db) + ' dB at most') + ', so it reaches ' + lmLufs(reaches) + '.';
    return { state: 'measured', lufs: m.lufs, peak: m.peak, gain: db, reaches: reaches, held: gg.held, byGuard: !!(gg.held && gg.byGuard), text: text };
  }
  function lmReadout(inst) {
    const layer = lmOwner(inst), media = lmMedia(layer);
    if (media) { const r = lmRec(media); if (!r.prof && !r.pending && r.last !== 'failed') lmPrepare(layer, media); }
    const st = lmState(layer, inst);
    if (st.state === 'measured') return 'Measured ' + lmLufs(st.lufs) + ' · ' + lmDb(st.gain) + ' dB' + (st.held ? (st.byGuard ? ' · held by Peak guard' : ' · the most it lifts') : '');
    return { measuring: 'Measuring…', toolong: 'Measured when exported', failed: 'Its sound could not be read', waiting: 'Not measured yet', silent: 'Too quiet to match' }[st.state] || 'No sound here';
  }
  const LM_WATCH = [];
  let lmTelling = false;
  function lmTell() {
    if (lmTelling) return;
    lmTelling = true;
    try {
      for (let i = LM_WATCH.length - 1; i >= 0; i--) {
        let keep = false;
        try { keep = LM_WATCH[i]() !== false; } catch (e) { keep = false; }
        if (!keep) LM_WATCH.splice(i, 1);
      }
    } finally { lmTelling = false; }
  }
  function lmWatch(inst, fn) {
    if (typeof fn === 'function') LM_WATCH.push(fn);
    if (LM_WATCH.length > 16) lmTell();
  }
  FM.loudness = {
    prepare: lmPrepare,
    state: lmState,
    gainOf: lmGain,
    uses: function (layer) { return !!(layer && Array.isArray(layer.audioFx) && layer.audioFx.some(f => f && f.type === 'loudnessmatch' && f.enabled !== false)); },
    measure: function (buf, t0, t1) {
      const pr = lmProfiler(buf);
      while (!pr.step(LM_STEP)) { }
      return lmOf(pr.prof, t0 || 0, t1 == null ? buf.length / buf.sampleRate : t1, false);
    },
  };
  const REG = Object.create(null);
  const CATEGORY_LABELS = { eq: 'EQ / Filter', space: 'Space / Stereo', dyn: 'Dynamics', char: 'Character', voice: 'Voice' };
  const CATEGORY_ORDER = ['eq', 'space', 'dyn', 'char', 'voice'];
  const TAGS = {
    bassTreble: ['bass boost', 'bass', 'treble', 'tone', 'warmer', 'brighter'],
    eq3: ['equaliser', 'equalizer', 'eq', 'tone', 'mids'],
    graphiceq: ['graphic eq', 'graphic equaliser', 'graphic equalizer', 'equaliser', 'equalizer', 'eq', '10 band', 'ten band', 'bass', 'bass boost', 'treble', 'tone'],
    lowpass: ['muffled', 'underwater', 'next room', 'through a wall', 'dull', 'dark'],
    highpass: ['thin', 'rumble', 'cut bass', 'wind noise'],
    bandpass: ['focus', 'narrow'],
    notch: ['hum', 'buzz', 'remove hum'],
    humremove: ['hum', 'mains hum', 'electrical hum', 'buzz', 'ground loop', 'power line', 'remove hum', 'de-hum', 'dehum', '50 hz', '60 hz'],
    telephone: ['phone', 'phone call', 'radio', 'walkie', 'walkie talkie', 'megaphone', 'call'],
    reverb: ['room', 'hall', 'church', 'cave', 'cathedral', 'echo'],
    delay: ['repeat', 'echo'],
    pingpong: ['bounce', 'left right', 'stereo echo'],
    width: ['wide', 'stereo', 'mono', 'narrow'],
    channelutility: ['mono', 'swap', 'swap channels', 'swap left and right', 'left channel', 'right channel', 'phase', 'phase invert', 'polarity', 'flip polarity', 'invert', 'balance'],
    stereoizer: ['mono to stereo', 'make stereo', 'fake stereo', 'pseudo stereo', 'stereo widener', 'widen', 'wider', 'wide', 'width', 'spread', 'haas'],
    pan: ['left', 'right', 'balance'],
    autopan: ['8d', '8d audio', 'spatial', 'rotate', 'surround', 'spin'],
    gain: ['louder', 'quieter', 'volume', 'boost'],
    loudnessmatch: ['loudness', 'lufs', 'normalise', 'normalize', 'match volume', 'same volume', 'r128', 'streaming', 'youtube', 'spotify'],
    compressor: ['podcast', 'level', 'even out', 'punch'],
    deesser: ['de-ess', 'deess', 'sibilance', 'sibilant', 'esses', 'harsh s', 'sharp s'],
    limiter: ['loud', 'loudness', 'clipping', 'maximise', 'maximize'],
    noisegate: ['noise gate', 'gate', 'room noise', 'background noise', 'hiss', 'silence', 'breaths', 'expander'],
    tremolo: ['wobble', 'pulse', 'throb'],
    trancegate: ['stutter', 'chop', 'chopper', 'gate', 'rhythm', 'beat', 'trance', 'pump', 'sidechain', 'on off'],
    distortion: ['fuzz', 'overdrive', 'crunch', 'guitar', 'distorted', 'blown out'],
    bitcrush: ['8-bit', '8 bit', 'retro', 'game', 'chiptune', 'crushed'],
    lofi: ['vintage', 'cassette', 'tape', 'old', 'retro', 'lo fi'],
    chorus: ['double', 'thicken', 'shimmer', 'ensemble'],
    flanger: ['jet', 'whoosh', 'sweep'],
    phaser: ['swirl', 'sweep', 'swoosh'],
    vibrato: ['warble', 'wobble', 'wavy'],
    autowah: ['wah', 'wah wah', 'auto wah', 'guitar', 'funk', 'sweep', 'filter sweep', 'envelope filter', 'envelope follower'],
    ringmod: ['robot', 'robot voice', 'dalek', 'metallic', 'alien'],
    vocalremove: ['karaoke', 'instrumental', 'acapella', 'a cappella', 'remove vocals', 'no vocals', 'backing track'],
    pitch: ['chipmunk', 'deep voice', 'helium', 'higher', 'lower', 'key', 'voice changer', 'fine tune', 'detune'],
  };
  DEFS.forEach(d => { d.tags = TAGS[d.type] || []; });
  const PRESETS = {
    reverb: [
      ['Small room', { size: 0.25, decay: 0.6, damping: 0.4, predelay: 0.005, highcut: 9000, lowcut: 120, width: 0.7, mix: 0.2 }],
      ['Bathroom', { size: 0.15, decay: 1.2, damping: 0, predelay: 0.002, highcut: 12000, lowcut: 150, width: 0.6, mix: 0.35 }],
      ['Hall', { size: 0.75, decay: 2.8, damping: 0.3, predelay: 0.03, highcut: 8000, lowcut: 80, width: 1, mix: 0.3 }],
      ['Cathedral', { size: 1, decay: 6.5, damping: 0.5, predelay: 0.06, highcut: 6000, lowcut: 60, width: 1, mix: 0.4 }],
      ['Plate', { size: 0.55, decay: 1.8, damping: 0, predelay: 0.01, highcut: 14000, lowcut: 200, width: 0.9, mix: 0.3 }],
    ],
    delay: [
      ['Slapback', { time: 0.09, bpm: 0, feedback: 0.1, tone: 20000, lowcut: 20, wobble: 0, mix: 0.3 }],
      ['Tape', { time: 0.35, bpm: 0, feedback: 0.45, tone: 4500, lowcut: 150, wobble: 0.4, mix: 0.35 }],
      ['Canyon', { time: 1.2, bpm: 0, feedback: 0.6, tone: 6000, lowcut: 100, wobble: 0, mix: 0.4 }],
    ],
    compressor: [
      ['Voice', { threshold: -20, ratio: 3, attack: 0.01, release: 0.15, knee: 6 }],
      ['Glue', { threshold: -12, ratio: 2, attack: 0.03, release: 0.3, knee: 10 }],
      ['Squash', { threshold: -35, ratio: 10, attack: 0.002, release: 0.1, knee: 3 }],
    ],
    eq3: [
      ['Voice clarity', { low: -4, mid: 3, high: 3, lowFreq: 120, midFreq: 3000, midWidth: 1.2, highFreq: 8000 }],
      ['Bass boost', { low: 6, mid: 0, high: 0, lowFreq: 100, midFreq: 1000, midWidth: 1, highFreq: 4000 }],
      ['De-mud', { low: 0, mid: -5, high: 1, lowFreq: 250, midFreq: 350, midWidth: 1.2, highFreq: 6000 }],
    ],
    graphiceq: [
      ['Flat', geqSet([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      ['Bass boost', geqSet([2, 5, 4, 1.5, 0, 0, 0, 0, 0, 0])],
      ['Treble boost', geqSet([0, 0, 0, 0, 0, 0, 1.5, 3, 5, 4])],
      ['Vocal presence', geqSet([-8, -5, -2, -1.5, 0, 1, 3, 4, 2, 0])],
      ['Loudness smile', geqSet([4, 5, 3, 0, -2, -2, 0, 2, 4, 4])],
      ['Telephone-ish', geqSet([-12, -12, -10, -4, 2, 5, 4, -6, -12, -12])],
      ['Podcast', geqSet([-12, -6, 1, 1, -2, 0, 1, 3, 2, 1])],
      ['Bass cut', geqSet([-12, -10, -6, -2, 0, 0, 0, 0, 0, 0])],
    ],
    distortion: [
      ['Warm', { drive: 15, curve: 2, tone: 8000, autogain: 1 }],
      ['Crunch', { drive: 45, curve: 1, tone: 6000, autogain: 1 }],
      ['Fuzz', { drive: 80, curve: 3, tone: 5000, autogain: 1 }],
    ],
    pitch: [
      ['Chipmunk', { semitones: 7, cents: 0 }],
      ['Helium', { semitones: 12, cents: 0 }],
      ['Deep', { semitones: -5, cents: 0 }],
      ['Monster', { semitones: -12, cents: 0 }],
    ],
  };
  DEFS.forEach(d => { d.presets = PRESETS[d.type] || []; });
  const vfx = (type, params) => ({ type: type, params: params });
  const VOICES = [
    { id: 'chipmunk', name: 'Chipmunk', desc: 'High and quick-sounding, like a cartoon chipmunk.',
      tags: ['chipmunk', 'squeaky', 'cartoon', 'high voice', 'high pitched'],
      stack: [vfx('pitch', { semitones: 7 }), vfx('eq3', { high: 3 })] },
    { id: 'helium', name: 'Helium', desc: 'A whole octave up: the balloon voice.',
      tags: ['helium', 'balloon', 'squeaky', 'high voice', 'high pitched'],
      stack: [vfx('pitch', { semitones: 12 })] },
    { id: 'deep', name: 'Deep', desc: 'Lower and heavier, with more chest.',
      tags: ['deep', 'deep voice', 'low voice', 'low pitched', 'heavy', 'bass voice'],
      stack: [vfx('pitch', { semitones: -5 }), vfx('bassTreble', { bass: 4 })] },
    { id: 'monster', name: 'Monster', desc: 'Way down, growling, in a big room.',
      tags: ['monster', 'demon', 'beast', 'growl', 'scary', 'villain', 'evil'],
      stack: [vfx('pitch', { semitones: -10 }), vfx('distortion', { drive: 20, curve: 2, autogain: 1 }), vfx('reverb', { mix: 0.3 })] },
    { id: 'robot', name: 'Robot', desc: 'Buzzing and metallic, like a machine talking.',
      tags: ['robot', 'robot voice', 'machine', 'metallic', 'dalek', 'cyborg', 'android'],
      stack: [vfx('ringmod', { freq: 60, shape: 1, mix: 0.6 }), vfx('flanger', { rate: 0.05, depth: 0.15, feedback: 0.7, mix: 0.5 })] },
    { id: 'alien', name: 'Alien', desc: 'Up a little, ringing and swirling, not from here.',
      tags: ['alien', 'martian', 'ufo', 'sci fi', 'outer space', 'extraterrestrial'],
      stack: [vfx('pitch', { semitones: 4 }), vfx('ringmod', { freq: 400, mix: 0.35 }), vfx('phaser', { rate: 0.8, depth: 0.7, feedback: 0.6, mix: 0.5 })] },
    { id: 'megaphone', name: 'Megaphone', desc: 'Shouted through a loudhailer.',
      tags: ['megaphone', 'loudhailer', 'bullhorn', 'loudspeaker', 'announcement', 'protest'],
      stack: [vfx('telephone', { style: 2, lowcut: 500, highcut: 2800, grit: 70, noise: 0 })] },
    { id: 'walkie', name: 'Walkie-talkie', desc: 'Over a handheld radio, a bit of hiss behind it.',
      tags: ['walkie', 'walkie talkie', 'two way radio', 'police radio', 'cb radio'],
      stack: [vfx('telephone', { style: 3, lowcut: 400, highcut: 2600, grit: 55, noise: 0.1 })] },
    { id: 'radio', name: 'Radio', desc: 'An old AM radio: thin, a little dirty, hissing.',
      tags: ['radio', 'am radio', 'old radio', 'broadcast', 'transistor', 'wireless'],
      stack: [vfx('bandpass', { freq: 1800, q: 0.7 }), vfx('distortion', { drive: 15, curve: 2, autogain: 1 }),
              vfx('telephone', { style: 1, lowcut: 150, highcut: 5000, grit: 20, noise: 0.3 })] },
    { id: 'underwater', name: 'Underwater', desc: 'Muffled and wobbling, like talking under the water.',
      tags: ['underwater', 'under water', 'submerged', 'muffled', 'drowning', 'pool', 'ocean'],
      stack: [vfx('lowpass', { freq: 450, q: 2, slope: 24 }), vfx('vibrato', { rate: 1.2, depth: 0.2 }), vfx('reverb', { size: 0.7, mix: 0.4 })] },
    { id: 'cave', name: 'Cave', desc: 'A long rocky echo that hangs around.',
      tags: ['cave', 'cavern', 'echo', 'tunnel', 'canyon'],
      stack: [vfx('reverb', { size: 0.9, decay: 5, mix: 0.35 }), vfx('delay', { time: 0.25, feedback: 0.3, mix: 0.3 })] },
    { id: 'stadium', name: 'Stadium', desc: 'Over the PA in a huge open stadium.',
      tags: ['stadium', 'arena', 'announcer', 'pa system', 'sports', 'big crowd'],
      stack: [vfx('reverb', { size: 1, decay: 3.5, mix: 0.45 }), vfx('delay', { time: 0.12, feedback: 0.15, mix: 0.25 })] },
    { id: 'oldrecord', name: 'Old record', desc: 'A worn old record: narrow, crunchy and slightly warbling.',
      tags: ['old record', 'record', 'vinyl', 'gramophone', 'phonograph', 'vintage', 'old timey', '1920s'],
      stack: [vfx('lofi', { amount: 0.7 }), vfx('lowpass', { freq: 4500, slope: 24 }), vfx('vibrato', { rate: 0.55, depth: 0.25 })] },
    { id: 'phone', name: 'Phone call', desc: 'On the other end of a phone call.', extra: true,
      tags: ['phone', 'phone call', 'telephone', 'call', 'on the phone'],
      stack: [vfx('telephone', { style: 0, lowcut: 300, highcut: 3400, grit: 30, noise: 0 })] },
    { id: 'ghost', name: 'Ghost', desc: 'Breathy and far away, trailing off into a huge empty space.', extra: true,
      tags: ['ghost', 'spooky', 'haunted', 'spirit', 'halloween', 'eerie', 'whisper'],
      stack: [vfx('highpass', { freq: 300 }), vfx('pitch', { semitones: -2 }), vfx('chorus', { rate: 0.3, depth: 0.7, voices: 4, mix: 0.5 }),
              vfx('reverb', { size: 1, decay: 6.5, predelay: 0.06, mix: 0.55 })] },
    { id: 'choir', name: 'Choir', desc: 'One voice turned into a small crowd singing together.', extra: true,
      tags: ['choir', 'crowd', 'group', 'many voices', 'ensemble', 'harmony', 'singers'],
      stack: [vfx('chorus', { rate: 0.6, depth: 0.6, voices: 6, spread: 1, mix: 0.6 }), vfx('reverb', { size: 0.75, decay: 2.8, mix: 0.3 })] },
  ];

  FM.AUDIO_EFFECTS = DEFS;
  DEFS.forEach(d => { REG[d.type] = d; });
  FM.AFX_CATEGORIES = CATEGORY_ORDER
    .filter(k => (k === 'voice' ? VOICES.length > 0 : DEFS.some(d => d.category === k)))
    .map(k => ({ key: k, label: CATEGORY_LABELS[k] || k }));
  FM.AFX_FEATURED = ['pitch', 'reverb', 'delay', 'eq3', 'compressor', 'vocalremove', 'telephone', 'autopan'];

  FM.audioFxRegistry = {
    get: function (id) { return REG[id] || null; },
    all: function () { return DEFS.slice(); },
    byCategory: function (catKey) { return DEFS.filter(d => d.category === catKey); },
    categories: function () { return FM.AFX_CATEGORIES; },
    paramsOf: function (id) { return (REG[id] && REG[id].params) || []; },
    makeInstance: function (id) {
      const d = REG[id]; if (!d) return null;
      const params = {};
      d.params.forEach(p => { params[p.key] = p.def; });
      return { type: d.type, enabled: true, params: params };
    },
    supportsLayer: function (id, layer) { return !!(REG[id] && layer && layer.type === 'video'); },
    rebuildKey: function (inst) {
      const d = inst && REG[inst.type];
      if (!d) return '';
      let s = '';
      for (let i = 0; i < d.params.length; i++) {
        const p = d.params[i];
        if (p.rebuild) s += ':' + p.key + '=' + (p.rebuildIf ? p.rebuildIf(inst.params ? inst.params[p.key] : undefined) : valueAt(inst, p, 0));
      }
      return s;
    },
    presetsOf: function (id) { return ((REG[id] && REG[id].presets) || []).map(p => ({ name: p[0], params: Object.assign({}, p[1]) })); },
  };
  const AFX_PRESET_KEY = 'fm.afx.userpresets', AFX_PRESET_MAX = 120;
  function cleanValues(type, raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    ((REG[type] && REG[type].params) || []).forEach(p => {
      if (!Object.prototype.hasOwnProperty.call(raw, p.key)) return;
      const v = raw[p.key];
      if (typeof v === 'number' && isFinite(v)) out[p.key] = valueAt({ params: { [p.key]: v } }, p, 0);
    });
    return out;
  }
  function readMine() { return FM.storage.listFor(AFX_PRESET_KEY); }
  FM.audioFxPresets = {
    apply: function (inst, preset) {
      if (!inst || !REG[inst.type] || !preset) return null;
      const vals = cleanValues(inst.type, preset.params), keys = Object.keys(vals);
      if (!keys.length) return null;
      if (!inst.params || typeof inst.params !== 'object') inst.params = {};
      keys.forEach(k => { inst.params[k] = vals[k]; });
      return keys;
    },
    mine: function (id) {
      if (!REG[id]) return [];
      return readMine().filter(x => x && x.type === id && typeof x.name === 'string' && x.name.trim())
        .map(x => ({ name: x.name.trim().slice(0, 40), params: cleanValues(id, x.params) }))
        .filter(x => Object.keys(x.params).length);
    },
    save: function (inst, name) {
      const nm = String(name || '').trim().slice(0, 40);
      if (!inst || !REG[inst.type] || !nm) return false;
      const params = cleanValues(inst.type, inst.params);
      if (!Object.keys(params).length) return false;
      const arr = readMine().filter(x => !(x && x.type === inst.type && typeof x.name === 'string' && x.name.trim() === nm)).slice(0, AFX_PRESET_MAX - 1);
      arr.unshift({ type: inst.type, name: nm, params: params });
      if (FM.storage.saveList(AFX_PRESET_KEY, arr, true)) return true;
      if (FM.toast) FM.toast('Storage full. Preset not saved', 3200);
      return false;
    },
    remove: function (id, name) {
      const nm = String(name || '').trim();
      const arr = readMine().filter(x => !(x && x.type === id && typeof x.name === 'string' && x.name.trim() === nm));
      return FM.storage.saveList(AFX_PRESET_KEY, arr, true);
    },
    _storageKey: AFX_PRESET_KEY,
  };
  const VOICE_KEY = 'fm.afx.uservoices', VOICE_SAVE_MAX = 60;
  const VOICE_ROOM = 16;
  const MY_VOICE_ID = /^my-[a-z0-9]{1,24}$/;
  function voiceOut(v, mine) {
    return { id: v.id, name: v.name, desc: v.desc || (mine ? 'Your voice' : ''), tags: (v.tags || []).slice(), mine: !!mine,
      stack: v.stack.map(m => ({ type: m.type, params: Object.assign({}, m.params) })) };
  }
  function readVoices() { return FM.storage.listFor(VOICE_KEY); }
  function cleanVoice(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !MY_VOICE_ID.test(x.id)) return null;
    if (typeof x.name !== 'string' || !x.name.trim() || !Array.isArray(x.stack) || !x.stack.length || x.stack.length > VOICE_ROOM) return null;
    const stack = [];
    for (let i = 0; i < x.stack.length; i++) {
      const m = x.stack[i];
      if (!m || typeof m !== 'object' || typeof m.type !== 'string' || !REG[m.type]) return null;
      stack.push({ type: m.type, params: cleanValues(m.type, m.params) });
    }
    return voiceOut({ id: x.id, name: x.name.trim().slice(0, 40), stack: stack }, true);
  }
  FM.audioVoices = {
    max: VOICE_ROOM,
    all: function () { return VOICES.map(v => voiceOut(v, false)); },
    mine: function () {
      const seen = Object.create(null);
      return readVoices().map(cleanVoice).filter(v => {
        if (!v || seen[v.id]) return false;
        seen[v.id] = true;
        return true;
      });
    },
    get: function (id) {
      const v = VOICES.filter(x => x.id === id)[0];
      if (v) return voiceOut(v, false);
      if (typeof id !== 'string' || !MY_VOICE_ID.test(id)) return null;
      return this.mine().filter(x => x.id === id)[0] || null;
    },
    instances: function (id) {
      const v = this.get(id);
      if (!v) return null;
      const out = [];
      for (let i = 0; i < v.stack.length; i++) {
        const m = v.stack[i], inst = FM.audioFxRegistry.makeInstance(m.type);
        if (!inst) return null;
        const vals = cleanValues(m.type, m.params);
        Object.keys(vals).forEach(k => { inst.params[k] = vals[k]; });
        out.push(inst);
      }
      return out;
    },
    addTo: function (layer, id) {
      const v = this.get(id);
      if (!v) return { ok: false, why: 'unknown' };
      if (!layer || !v.stack.every(m => FM.audioFxRegistry.supportsLayer(m.type, layer))) return { ok: false, why: 'nosound', name: v.name };
      const have = Array.isArray(layer.audioFx) ? layer.audioFx.length : 0;
      if (have + v.stack.length > VOICE_ROOM) return { ok: false, why: 'full', name: v.name, have: have, need: v.stack.length };
      const added = this.instances(id);
      if (!added || !added.length) return { ok: false, why: 'unknown' };
      if (!Array.isArray(layer.audioFx)) layer.audioFx = [];
      added.forEach(inst => { layer.audioFx.push(inst); });
      return { ok: true, added: added, name: v.name };
    },
    stackOf: function (layer) {
      return ((layer && Array.isArray(layer.audioFx)) ? layer.audioFx : [])
        .filter(f => f && f.enabled !== false && typeof f.type === 'string' && REG[f.type])
        .slice(0, VOICE_ROOM)
        .map(f => ({ type: f.type, params: cleanValues(f.type, f.params) }));
    },
    save: function (layer, name) {
      const nm = String(name == null ? '' : name).trim().slice(0, 40);
      const stack = this.stackOf(layer);
      if (!nm || !stack.length) return null;
      const raw = readVoices();
      const same = raw.filter(x => x && typeof x.id === 'string' && MY_VOICE_ID.test(x.id) && typeof x.name === 'string' && x.name.trim() === nm)[0];
      let id = same ? same.id : null;
      if (!id) {
        const taken = Object.create(null);
        raw.forEach(x => { if (x && typeof x.id === 'string') taken[x.id] = true; });
        let n = Date.now();
        do { id = 'my-' + (n++).toString(36); } while (taken[id]);
      }
      const arr = raw.filter(x => !(x && x.id === id)).slice(0, VOICE_SAVE_MAX - 1);
      arr.unshift({ id: id, name: nm, stack: stack });
      if (FM.storage.saveList(VOICE_KEY, arr, true)) return id;
      if (FM.toast) FM.toast('Storage full. Voice not saved', 3200);
      return null;
    },
    remove: function (id) {
      if (typeof id !== 'string' || !MY_VOICE_ID.test(id)) return false;
      const raw = readVoices(), arr = raw.filter(x => !(x && x.id === id));
      if (arr.length === raw.length) return false;
      return FM.storage.saveList(VOICE_KEY, arr, true);
    },
    _storageKey: VOICE_KEY,
  };
  FM.layerHasAudioFx = function (layer) {
    const fx = layer && layer.audioFx;
    return !!(fx && fx.length && fx.some(f => f && f.enabled !== false && REG[f.type]));
  };
  FM.buildAudioFxChain = function (ctx, layer, sceneAtCtxZero) {
    const list = ((layer && layer.audioFx) || []).filter(f => f && f.enabled !== false && REG[f.type]);
    if (!list.length) return null;
    const input = ctx.createGain(), output = ctx.createGain();
    const built = [];
    let prev = input;
    list.forEach(inst => {
      const def = REG[inst.type];
      let u = null;
      try { u = def.build(ctx, inst, layer); } catch (e) { u = null; }
      if (!u) return;
      prev.connect(u.input);
      prev = u.output;
      built.push({ u: u, inst: inst, def: def });
    });
    prev.connect(output);

    const anchor = (typeof sceneAtCtxZero === 'number' && isFinite(sceneAtCtxZero)) ? sceneAtCtxZero : null;
    let armed = false;
    function rateAt(b, key, sceneT) {
      const ps = b.def.params;
      for (let i = 0; i < ps.length; i++) if (ps[i].key === key) return valueAt(b.inst, ps[i], sceneT);
      return 0;
    }
    function arm(anchorScene) {
      if (armed) return;
      armed = true;
      const sceneAtStart = anchorScene + ctx.currentTime;
      for (let i = 0; i < built.length; i++) {
        const b = built[i];
        try { b.u.arm(sceneAtStart, key => rateAt(b, key, sceneAtStart)); } catch (e) {}
      }
    }
    if (anchor !== null) arm(anchor);

    return {
      input: input,
      output: output,
      applyAt: function (sceneTime) {
        const when = ctx.currentTime;
        if (!armed) arm(anchor !== null ? anchor : sceneTime - when);
        for (let i = 0; i < built.length; i++) {
          const b = built[i], ps = b.def.params;
          for (let j = 0; j < ps.length; j++) {
            HELD = !FM.isAnimated(b.inst.params ? b.inst.params[ps[j].key] : undefined);
            try { b.u.set(ps[j].key, valueAt(b.inst, ps[j], sceneTime), when, sceneTime); } finally { HELD = false; }
          }
        }
      },
      schedule: function (fromScene, toScene) {
        fromScene = fromScene || 0;
        if (!armed) arm(anchor !== null ? anchor : fromScene);
        const span = Math.max(0, (toScene || 0) - fromScene);
        for (let i = 0; i < built.length; i++) {
          const b = built[i], ps = b.def.params;
          if (b.u.window) { try { b.u.window(fromScene, toScene || fromScene); } catch (e) { console.warn('fx window hook failed', e); } }
          for (let j = 0; j < ps.length; j++) {
            const p = ps[j];
            const raw = b.inst.params ? b.inst.params[p.key] : undefined;
            if (p.keyframable && span > 0 && FM.isAnimated(raw)) {
              const steps = Math.max(2, Math.ceil(span * 30));
              for (let k = 0; k <= steps; k++) {
                const sceneT = fromScene + span * (k / steps);
                const v = valueAt(b.inst, p, sceneT);
                const ct = Math.max(0, sceneT - fromScene);
                if (k === 0) b.u.set(p.key, v, ct, sceneT); else b.u.ramp(p.key, v, ct, sceneT);
              }
            } else {
              b.u.set(p.key, valueAt(b.inst, p, fromScene), 0, fromScene);
            }
          }
        }
      },
      meterOf: function (inst) {
        for (let i = 0; i < built.length; i++) if (built[i].inst === inst) return built[i].u.meter || null;
        return null;
      },
      dispose: function () {
        built.forEach(b => { try { b.u.dispose(); } catch (e) {} });
        try { input.disconnect(); } catch (e) {}
        try { output.disconnect(); } catch (e) {}
        built.length = 0;
      },
    };
  };
})(window.FM);
