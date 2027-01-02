window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const KEY = 'fm.fx.userpresets', MAX_PRESETS = 120, MAX_KF = 240;
  FM.EFFECT_PRESETS = [
    { id: 's-beatslam', fx: 'shake', name: 'Beat Slam', desc: 'One violent hit that dies fast. Park the playhead on the beat', dur: 0.45,
      params: { amount: { kf: [{ t: -0.0333, v: 0, e: 'linear' }, { t: 0, v: 700, e: 'hold' }, { t: 0.45, v: 0, e: 'linear' }] },
        twist: { kf: [{ t: -0.0333, v: 0, e: 'linear' }, { t: 0, v: 25, e: 'hold' }, { t: 0.45, v: 0, e: 'linear' }] },
        zoom: { kf: [{ t: -0.0333, v: 0, e: 'linear' }, { t: 0, v: 40, e: 'hold' }, { t: 0.45, v: 0, e: 'linear' }] }, speed: 16, jitter: 1, smear: 0.7, direction: 0 } },
    { id: 's-quake', fx: 'shake', name: 'Earthquake', desc: 'Rolls in, rattles, settles', dur: 3,
      params: { amount: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 0.6, v: 520, e: 'linear' }, { t: 2.2, v: 380, e: 'easeOut' }, { t: 3, v: 0, e: 'linear' }] },
        twist: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 0.6, v: 30, e: 'linear' }, { t: 2.2, v: 22, e: 'easeOut' }, { t: 3, v: 0, e: 'linear' }] },
        zoom: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 0.6, v: 18, e: 'linear' }, { t: 2.2, v: 13, e: 'easeOut' }, { t: 3, v: 0, e: 'linear' }] }, speed: 9, jitter: 0.55, smear: 0.4, direction: 0 } },
    { id: 's-handheld', fx: 'shake', name: 'Handheld Cam', desc: 'Subtle constant drift, documentary feel', dur: 0,
      params: { amount: 26, speed: 2.2, twist: 1.5, zoom: 0, jitter: 0.1, smear: 0, direction: 0 } },
    { id: 's-hypex', fx: 'shake', name: 'Hype Shake X', desc: 'Fast hard horizontal rattle', dur: 0,
      params: { amount: 300, speed: 22, twist: 0, zoom: 10, jitter: 0.9, smear: 0.5, direction: 1 } },
    { id: 's-rumble', fx: 'shake', name: 'Rumble Build', desc: 'Riser: grows to a peak, cut it at the drop', dur: 1.8,
      params: { amount: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 1.8, v: 640, e: 'linear' }] }, zoom: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 1.8, v: 45, e: 'linear' }] },
        twist: { kf: [{ t: 0, v: 0, e: 'easeIn' }, { t: 1.8, v: 12, e: 'linear' }] }, speed: 13, jitter: 0.8, smear: 0.55, direction: 0 } },
    { id: 'is-slam', fx: 'impactshake', name: 'Slam Down', desc: 'A heavy blow straight down', dur: 2.5, params: { strength: 22, angle: 90, speed: 5.2, length: 0.9, twist: 2, punch: 20, windup: 35, rumble: 55, rest: 1.6 } },
    { id: 'is-side', fx: 'impactshake', name: 'Side Kick', desc: 'Knocked sideways, turning a little', dur: 1.25, params: { strength: 18, angle: 5, speed: 7.5, length: 0.55, twist: 6, punch: 6, windup: 20, rumble: 20, rest: 0.7 } },
    { id: 'is-knock', fx: 'impactshake', name: 'Light Knock', desc: 'A small bump, for a tap or a landing', dur: 0.75, params: { strength: 5, angle: 80, speed: 8, length: 0.35, twist: 0.8, punch: 3, rumble: 0 } },
    { id: 'is-marks', fx: 'impactshake', name: 'Bookmark Punch', desc: 'A blow on every bookmark you set', dur: 0, params: { when: 1 } },
    { id: 'bs-floor', fx: 'beatshake', name: 'Four on the Floor', desc: 'Every beat, one way then the other', dur: 0, params: { strength: 8, on: 1, accent: 35, way: 1, angle: 90, length: 0.36, punch: 9 } },
    { id: 'bs-second', fx: 'beatshake', name: 'Every Second Beat', desc: 'Leaves a beat of rest between hits', dur: 0, params: { strength: 12, on: 2, accent: 20, way: 1, angle: 78, length: 0.6, punch: 12, twist: 2.5 } },
    { id: 'bs-heavy', fx: 'beatshake', name: 'Heavy and Slow', desc: 'One big hit a bar, for a hard drop', dur: 0, params: { strength: 20, on: 3, accent: 0, way: 2, length: 1.1, speed: 4.6, punch: 20, windup: 45, twist: 3.5, rumble: 45 } },
    { id: 'hs-interview', fx: 'handheldshake', name: 'Interview', desc: 'Barely there: someone holding still', dur: 0, params: { amount: 1.2, speed: 0.8, tremble: 25, lean: 0.4, breath: 0.8, walk: 0 } },
    { id: 'hs-walk', fx: 'handheldshake', name: 'Walking', desc: 'Footsteps, a sway and a lean', dur: 0, params: { amount: 3, speed: 1, tremble: 40, lean: 1.1, breath: 1, walk: 60 } },
    { id: 'hs-run', fx: 'handheldshake', name: 'Running', desc: 'Fast hard steps', dur: 0, params: { amount: 5.5, speed: 1.55, tremble: 70, lean: 2, breath: 1.5, walk: 90, blur: 70 } },
    { id: 'hs-nervous', fx: 'handheldshake', name: 'Nervous', desc: 'Small, quick and restless', dur: 0, params: { amount: 2.2, speed: 1.7, tremble: 100, lean: 0.9, breath: 0.6, walk: 0 } },
    { id: 'rs-quake', fx: 'rumbleshake', name: 'Big Earthquake', desc: 'Grows, throws the picture about and dies away', dur: 4.6, params: { strength: 12, speed: 8, grow: 1, last: 3.2, die: 1.4, swell: 70, jolts: 80, twist: 2.4 } },
    { id: 'rs-truck', fx: 'rumbleshake', name: 'Truck Going By', desc: 'Swells up, passes and fades', dur: 4, params: { strength: 3.2, speed: 13, grow: 1.6, last: 2.2, die: 1.8, swell: 35, jolts: 15, twist: 0.5 } },
    { id: 'rs-engine', fx: 'rumbleshake', name: 'Engine', desc: 'A steady fine buzz that never stops', dur: 0, params: { strength: 1.4, speed: 18, grow: 0, last: 0, swell: 15, jolts: 0, twist: 0.2 } },
    { id: 'rs-bass', fx: 'rumbleshake', name: 'Deep Bass', desc: 'Slow and heavy, as if the speakers move the room', dur: 0, params: { strength: 5, speed: 5, grow: 0.3, last: 0, swell: 85, jolts: 25, twist: 0.8 } },
    { id: 'p-zoomhit', fx: 'zoomblur', name: 'Zoom Hit', desc: 'Radial blur punch that clears instantly', dur: 0.35,
      params: { amount: { kf: [{ t: -0.0333, v: 0, e: 'linear' }, { t: 0, v: 0.85, e: 'hold' }, { t: 0.35, v: 0, e: 'linear' }] } } },
    { id: 'p-glitchpop', fx: 'rgbsplit', name: 'Glitch Pop', desc: 'Two stutter bursts of channel split', dur: 0.76,
      params: { amount: { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 0.08, v: 26, e: 'linear' }, { t: 0.16, v: 4, e: 'linear' }, { t: 0.24, v: 18, e: 'linear' }, { t: 0.32, v: 0, e: 'linear' }, { t: 0.6, v: 0, e: 'linear' }, { t: 0.68, v: 30, e: 'linear' }, { t: 0.76, v: 0, e: 'linear' }] } } },
    { id: 'p-focuspull', fx: 'blur', name: 'Focus Pull', desc: 'Starts soft, snaps sharp', dur: 0.9,
      params: { radius: { kf: [{ t: 0, v: 28, e: 'easeOut' }, { t: 0.9, v: 0, e: 'linear' }] } } },
    { id: 'p-pixreveal', fx: 'pixelate', name: 'Pixel Reveal', desc: 'Chunky mosaic resolves to clean', dur: 1,
      params: { size: { kf: [{ t: 0, v: 64, e: 'easeOut' }, { t: 1, v: 1, e: 'linear' }] } } },
    { id: 'p-untwist', fx: 'twirl', name: 'Untwist In', desc: 'Spun-up warp unwinds to normal', dur: 0.8,
      params: { amount: { kf: [{ t: 0, v: 330, e: 'easeOut' }, { t: 0.8, v: 0, e: 'linear' }] }, edges: 0, smooth: 0 } },
    { id: 'p-neonpulse', fx: 'glow', name: 'Neon Flicker', desc: 'Glow stutters like a waking neon sign', dur: 2.4, params: {
      radius: { kf: [{ t: 0, v: 4, e: 'easeInOut' }, { t: 0.4, v: 40, e: 'easeInOut' }, { t: 0.8, v: 12, e: 'easeInOut' }, { t: 1.2, v: 34, e: 'easeInOut' }, { t: 1.6, v: 10, e: 'easeInOut' }, { t: 2, v: 30, e: 'easeInOut' }, { t: 2.4, v: 6, e: 'linear' }] }, color: '#19c3ff' } },
    { id: 'p-chromadrift', fx: 'chromaticaberration', name: 'Chroma Drift', desc: 'Slow breathing fringe that rotates', dur: 3, params: {
      amount: { kf: [{ t: 0, v: 2, e: 'easeInOut' }, { t: 1.5, v: 14, e: 'easeInOut' }, { t: 3, v: 2, e: 'linear' }] },
      angle: { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 3, v: 180, e: 'linear' }] } } },
    { id: 'h-slam', fx: 'hit', name: 'Slam', desc: 'From a corner, home at once', dur: 1.5, params: { move: 1, amount: 56, time: 0.3, streak: 80, twist: 6, size: 112 } },
    { id: 'h-swing', fx: 'hit', name: 'Swing', desc: 'Drops in and rocks', dur: 1.14, params: { rumble: 30, rest: 0.9, move: 0, amount: 30, from: 3, time: 0.24, twist: 3, size: 94 } },
    { id: 'h-fly', fx: 'hit', name: 'Fly Through', desc: 'Shoots past and glides back', dur: 1.26, params: { rumble: 30, rest: 0.9, move: 2, amount: 46, time: 0.36, streak: 130, twist: 6, size: 88 } },
    { id: 'h-slide', fx: 'hit', name: 'Slide In', desc: 'Straight in from the left, no rumble', dur: 0.25, params: { rumble: 0, move: 3, amount: 45, from: 1, time: 0.25, streak: 110, twist: 0, size: 100 } },
    { id: 'h-tap', fx: 'hit', name: 'Light Tap', desc: 'A small, sharp jolt', dur: 0.66, params: { rumble: 15, rest: 0.5, move: 1, amount: 18, time: 0.16, streak: 0, twist: 1.5, size: 97 } },
    { id: 'h-streak', fx: 'hit', name: 'Streak Frame', desc: 'One smeared frame, then still', dur: 0.06, params: { rumble: 0, move: 1, amount: 45, time: 0.06, streak: 200, twist: 0, size: 100 } },
    { id: 'h-drop', fx: 'hit', name: 'Big Drop', desc: 'Far, turned and small, a long rumble', dur: 2.5, params: { rumble: 75, rest: 1.8, speed: 9, move: 0, amount: 110, time: 0.7, swings: 4, streak: 140, twist: 20, size: 65 } },
    { id: 'h-marks', fx: 'hit', name: 'Every Bookmark', desc: 'Lands on the cut and on each bookmark', dur: 1.5, params: { when: 2 } },
    { id: 'h-after', fx: 'hit', name: 'Aftershock', desc: 'A short hit, three seconds of rumble', dur: 3.25, params: { move: 1, amount: 32, time: 0.25, streak: 60, twist: 4, size: 104, rumble: 60, rest: 3, speed: 7 } },
  ];
  const EASE_OK = (function () {
    const ok = { custom: 1 };
    [FM.EASES, FM.EASE_PRESETS].forEach(function (t) { if (t) Object.keys(t).forEach(function (k) { ok[k] = 1; }); });
    if (Object.keys(ok).length <= 1) { ok.linear = 1; ok.easeIn = 1; ok.easeOut = 1; ok.easeInOut = 1; }
    return ok;
  })();
  let _clamped = 0;
  let _why = '';
  let _note = '';
  let _trimmedId = '';
  const AHEAD = -0.1;
  function stillAhead(kf) { const a = kf[0], b = kf[1], c = kf[2]; return !!(a && b && a.v === 0 && b.e === 'hold' && !(c && c.e === 'hold') && b.t - a.t <= 0.05); }
  function beginsAt(kf) {
    if (stillAhead(kf)) return kf[1].t;
    return kf.reduce((m, k) => (k && Number.isFinite(k.t) ? Math.min(m, k.t) : m), Infinity);
  }
  function stillFrame(kf) {
    const a = kf[0], b = kf[1];
    if (a && b && a.t === 0 && kf.length < MAX_KF && a.e === 'hold' && b.e !== 'hold' && a.v !== 0 && kf[kf.length - 1].v === 0) kf.unshift({ t: Math.round((a.t - 0.0333) * 10000) / 10000, v: 0, e: 'linear' });
  }
  function fromStart(kf, from) {
    const F = 2 * FM._halfFrame(), first = Math.ceil(from / F - 1e-4) * F;
    if (kf.length > 1 && kf[1].e === 'hold' && kf[1].t - kf[0].t < F - 1e-6) kf[0].t = kf[1].t - F;
    while (kf.length > 1 && kf[0].t < from && kf[1].t <= first + 1e-4) kf.shift();
    if (kf.length > 1 && kf[0].t < from) kf[0].t = from;
  }
  function saneKf(raw, kind) {
    if (!Array.isArray(raw) || !raw.length) return null;
    if (raw.length > MAX_KF) { raw = raw.slice(0, MAX_KF); _clamped++; }
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const k = raw[i];
      const vOk = !!k && typeof k === 'object' && (Number.isFinite(k.v) || (kind === 'color' && typeof k.v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(k.v)));
      if (!k || typeof k !== 'object' || !Number.isFinite(k.t) || !vOk) return null;
      const c = { t: Math.min(600, Math.max(AHEAD, k.t)), v: k.v, e: (typeof k.e === 'string' && EASE_OK[k.e]) ? k.e : 'linear' };
      if (Array.isArray(k.bez) && k.bez.length === 4 && k.bez.every(Number.isFinite)) c.bez = k.bez.map(n => Math.max(-1e4, Math.min(1e4, n)));
      if (k.ez && typeof k.ez === 'object' && typeof k.ez.fam === 'string' && typeof k.ez.preset === 'string') {
        const ep = {};
        let epOK = true;
        Object.keys(k.ez.p || {}).forEach(function (kk) {
          const vv = k.ez.p[kk];
          if (typeof vv === 'number' && Number.isFinite(vv)) ep[kk] = vv; else epOK = false;
        });
        if (epOK) c.ez = { fam: k.ez.fam, preset: k.ez.preset, p: ep };
      }
      if (Number.isFinite(k.ti)) c.ti = k.ti;
      if (Number.isFinite(k.to)) c.to = k.to;
      out.push(c);
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }
  function saneKids(raw) {
    if (!Array.isArray(raw) || !raw.length) return undefined;
    if (!FM._sanitizeFxList) return undefined;
    let out;
    try { out = FM._sanitizeFxList(raw.slice(0, 40)); } catch (e) { return undefined; }
    return (Array.isArray(out) && out.length) ? out : undefined;
  }

  function sanePreset(raw) {
    _why = '';
    if (!raw || typeof raw !== 'object') { _why = 'it isn’t a preset'; return null; }
    if (FM.fxRegistry && FM.fxRegistry.migrate && typeof raw.fx === 'string') { const m = FM.fxRegistry.migrate({ type: raw.fx, params: raw.params }); if (m && (m.type !== raw.fx || m.params !== raw.params)) raw = Object.assign({}, raw, { fx: m.type, params: m.params }); }
    const reg = FM.fxRegistry && FM.fxRegistry.get(String(raw.fx || ''));
    if (!reg) { _why = raw.fx ? ('this build has no “' + String(raw.fx).slice(0, 40) + '” effect') : 'it names no effect (an effect-stack preset can’t be saved here)'; return null; }
    const kinds = {};
    reg.params.forEach(p => { if (p.type !== 'layer') kinds[p.key] = p.type; });
    const params = {};
    const rp = raw.params;
    if (!rp || typeof rp !== 'object') { _why = 'it carries no parameters'; return null; }
    for (const key of Object.keys(kinds)) {
      if (!Object.prototype.hasOwnProperty.call(rp, key)) continue;
      const v = rp[key];
      if (kinds[key] === 'words') { if (typeof v === 'string' && v.length <= 240) params[key] = v; continue; }
      if (typeof v === 'number' && Number.isFinite(v)) params[key] = v;
      else if (typeof v === 'string' && v.length <= 32) params[key] = v;
      else if (v && typeof v === 'object' && Array.isArray(v.kf)) {
        const kf = saneKf(v.kf, kinds[key]);
        if (kf) {
          const o = { kf: kf };
          if (v.loopMode === 'cycle' || v.loopMode === 'pingpong' || v.loopMode === 'none') o.loopMode = v.loopMode;
          params[key] = o;
        }
      }
    }
    if (!Object.keys(params).length) { _why = 'none of its values are settings ' + reg.label + ' has'; return null; }
    const out = {
      id: String(raw.id || '').slice(0, 40) || ('u' + Math.random().toString(36).slice(2, 9)),
      fx: reg.type,
      name: String(raw.name || 'Preset').slice(0, 40),
      desc: String(raw.desc || '').slice(0, 90),
      dur: Number.isFinite(raw.dur) ? Math.min(60, Math.max(0, raw.dur)) : 0,
      params: params,
      effects: saneKids(raw.effects),
    };
    if (raw.rel === 1) out.rel = 1;
    return out;
  }

  function readCustom() {
    try {
      return readRaw().map(sanePreset).filter(Boolean);
    } catch (e) { return []; }
  }
  function readRaw() {
    return FM.storage.listFor(KEY);
  }
  function writeCustom(arr, what) {
    if (FM.storage.saveList(KEY, arr, true)) return true;
    if (FM.toast) FM.toast('Storage full. Preset not ' + (what || 'saved'), 3200);
    return false;
  }
  const TAP_KEY = 'fm.fx.tapPreset';
  function tapMap() { try { const m = JSON.parse(localStorage.getItem(TAP_KEY) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (e) { return {}; } }
  function tapWrite(m) { try { localStorage.setItem(TAP_KEY, JSON.stringify(m)); } catch (e) {} }

  FM.effectPresets = {
    for: function (type) {
      return {
        mine: readCustom().filter(p => p.fx === type),
        shipped: FM.EFFECT_PRESETS.filter(p => p.fx === type),
      };
    },
    custom: readCustom,
    tapOf: function (type) { const id = tapMap()[type]; return typeof id === 'string' && FM.EFFECT_PRESETS.concat(readCustom()).find(p => p.id === id && p.fx === type) || null; },
    setTap: function (type, id) { const m = tapMap(); if (id) m[type] = id; else delete m[type]; tapWrite(m); },

    stillAhead: stillAhead,
    capture: function (fx, name) {
      const reg = FM.fxRegistry.get(fx.type); if (!reg) return null;
      const params = {};
      let minT = Infinity, maxT = 0, any = false;
      reg.params.forEach(p => {
        if (p.type === 'layer') return;
        if (!Object.prototype.hasOwnProperty.call(fx.params || {}, p.key)) return;
        const v = fx.params[p.key];
        const c = JSON.parse(JSON.stringify(v === undefined ? null : v));
        if (c === null) return;
        params[p.key] = c; any = true;
        if (c && typeof c === 'object' && Array.isArray(c.kf)) { minT = Math.min(minT, beginsAt(c.kf)); c.kf.forEach(k => { if (Number.isFinite(k.t)) maxT = Math.max(maxT, k.t); }); }
      });
      const kids = (FM.isFxContainer && FM.isFxContainer(fx) && Array.isArray(fx.effects))
        ? JSON.parse(JSON.stringify(fx.effects.slice(0, 40)))
        : null;
      if (!any && !(kids && kids.length)) return null;
      const kidProps = (kids && FM.fxListAnimatedProps) ? FM.fxListAnimatedProps(kids) : [];
      kidProps.forEach(c => { minT = Math.min(minT, beginsAt(c.kf)); c.kf.forEach(k => { if (k && Number.isFinite(k.t)) maxT = Math.max(maxT, k.t); }); });
      if (!Number.isFinite(minT)) minT = 0;
      const r4 = v => Math.round(v * 10000) / 10000;
      Object.keys(params).forEach(key => {
        const c = params[key];
        if (c && typeof c === 'object' && Array.isArray(c.kf)) { c.kf.forEach(k => { k.t = r4(Math.max(AHEAD, (k.t || 0) - minT)); }); stillFrame(c.kf); }
      });
      kidProps.forEach(c => { c.kf.forEach(k => { if (k && typeof k === 'object') k.t = r4(Math.max(AHEAD, (k.t || 0) - minT)); }); stillFrame(c.kf); });
      const his = [fx].concat(kids || []).map((e, i) => e && FM.fxRegistry.strikes(e.type) ? (i ? e.params : params) : null).filter(Boolean), hits = his.filter(q => typeof q.delay === 'number' && !FM.isAnimated(q.when) && !Math.round(+q.when || 0)), own = hits.length > 1 && FM.hitFrom && FM.eachRefFx ? ((FM.scene && FM.scene.layers) || []).find(l => { let on = false; FM.eachRefFx(l, e => { if (e === fx) on = true; }); return on; }) : null;
      const zero = own ? FM.hitFrom(own, FM.scene, fx.params) - (+own.start || 0) : 0, stood = q => q.delay + (+q.base >= 0 && q.delay ? +q.base : zero), least = Math.min.apply(null, hits.map(stood));
      hits.forEach(q => { q.delay = r4(stood(q) - least); }); his.forEach(q => { q.base = -1; });
      _clamped = 0;
      const out = sanePreset({
        id: 'u' + Math.random().toString(36).slice(2, 9),
        fx: fx.type, name: name, desc: 'Your preset',
        dur: r4(Math.max(0, maxT - minT)),
        params: params,
        effects: kids || undefined,
        rel: kids ? 1 : undefined,
      });
      _trimmedId = (_clamped && out) ? out.id : '';
      return out;
    },
    save: function (preset) {
      _clamped = 0; _note = '';
      const p = sanePreset(preset);
      const why = _why;
      const clamped = _clamped || (p && _trimmedId === p.id);
      _trimmedId = '';
      if (!p) { if (FM.toast) FM.toast('Couldn’t save that preset: ' + (why || 'it didn’t validate'), 3600); return false; }
      const raw = readRaw();
      if (raw.length >= MAX_PRESETS && !raw.some(x => x && x.id === p.id)) {
        if (FM.toast) FM.toast('You have ' + MAX_PRESETS + ' saved presets, the most FreeMotion keeps. Delete one first', 4200);
        return false;
      }
      const arr = raw.filter(x => !(x && x.id === p.id));
      arr.unshift(p);
      if (!writeCustom(arr)) return false;
      if (clamped) {
        _note = 'Saved “' + p.name + '”. One parameter had over ' + MAX_KF + ' keyframes, so only the first ' + MAX_KF + ' were kept';
        if (FM.toast) FM.toast(_note, 4000);
      }
      return true;
    },
    lastNote: function () { return _note; },
    remove: function (id) {
      writeCustom(readRaw().filter(p => !(p && p.id === id)), 'deleted');
      const T = FM.fxThumbs; if (T && T._uncache) ['f:', 'p:'].forEach(k => T._uncache(k + id));
    },
    _storageKey: KEY,
    fromStart: fromStart,
    makeInstance: function (preset, atTime, from) {
      const inst = FM.fxRegistry.makeInstance(preset.fx); if (!inst) return null;
      const t0 = Number.isFinite(atTime) ? atTime : 0;
      Object.keys(preset.params).forEach(key => {
        if (!(key in inst.params)) return;
        const v = JSON.parse(JSON.stringify(preset.params[key]));
        if (v && typeof v === 'object' && Array.isArray(v.kf)) {
          v.kf.forEach(k => { k.t = (k.t || 0) + t0; });
          fromStart(v.kf, from);
        }
        inst.params[key] = v;
      });
      if (!FM.EFFECT_PRESETS.some(p => p === preset || p.id === preset.id)) FM.fxRegistry.asSaved(inst, preset.params);
      if (Array.isArray(preset.effects) && preset.effects.length) {
        inst.effects = JSON.parse(JSON.stringify(preset.effects));
        if (preset.rel === 1 && FM.shiftFxKeyframes) { FM.shiftFxKeyframes(inst.effects, t0); FM.fxListAnimatedProps(inst.effects).forEach(p => fromStart(p.kf, from)); }
        if (FM.reconcileMaskMarkers) FM.reconcileMaskMarkers(inst);
        if (inst.type === FM.FX_CONTAINER) {
          const nm = String(preset.name || '').trim();
          if (nm) inst.name = nm.slice(0, 64);
          if (typeof preset.id === 'string' && preset.id) inst.fid = preset.id;
        }
      }
      if (FM._sanitizeFxList) { const out = FM._sanitizeFxList([inst]); return out.length ? out[0] : null; }
      return inst;
    },
    exportCode: function () { return JSON.stringify(readCustom(), null, 2); },
  };
})(window.FM);
