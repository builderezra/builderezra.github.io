window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const BANDS = { overall: 1, bass: 1, mid: 1, treble: 1 };
  const PROP_OK = { scale: 1, opacity: 1, rotation: 1, x: 1, y: 1 };
  function parseFxProp(prop) {
    const a = FM.fxAddrParse(prop, 'fx', ':');
    return a ? { path: a.path, idx: a.path[0], key: a.key } : null;
  }
  function fxParamSchema(type, key) {
    const list = (FM.fxRegistry && FM.fxRegistry.paramsOf(type)) || [];
    return list.find(p => p.key === key && p.keyframable && p.type === 'range') || null;
  }
  async function getBuffer(layer) {
    const m = FM.media && FM.media.get(layer.id);
    if (!m) return null;
    if (m.audioBuffer === undefined) {
      if (!m.file || !FM.decodeAudio) return null;
      await FM.wholeSound(m);
    }
    return m.audioBuffer || null;
  }

  function monoize(buf) {
    const n = buf.length, nc = Math.max(1, buf.numberOfChannels);
    const out = new Float32Array(n);
    for (let c = 0; c < nc; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i]; }
    if (nc > 1) { const inv = 1 / nc; for (let i = 0; i < n; i++) out[i] *= inv; }
    return out;
  }
  async function renderBand(ab, band) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return null;
    let octx;
    try { octx = new OAC(ab.numberOfChannels, ab.length, ab.sampleRate); } catch (e) { return null; }
    const src = octx.createBufferSource(); src.buffer = ab;
    const bq = (type, freq) => { const f = octx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.707; return f; };
    let node = src;
    if (band === 'bass') { const lp = bq('lowpass', 200); node.connect(lp); node = lp; }
    else if (band === 'treble') { const hp = bq('highpass', 2000); node.connect(hp); node = hp; }
    else if (band === 'mid') { const hp = bq('highpass', 200), lp = bq('lowpass', 2000); node.connect(hp); hp.connect(lp); node = lp; }
    node.connect(octx.destination);
    src.start(0);
    try { return await octx.startRendering(); } catch (e) { return null; }
  }
  async function bandMono(layer, ab, band) {
    const m = FM.media.get(layer.id);
    const sr = ab.sampleRate, key = band + '@' + sr;
    if (!m._audioBandCache) m._audioBandCache = {};
    if (m._audioBandCache[key]) return m._audioBandCache[key];
    let buf = ab;
    if (band !== 'overall') { const r = await renderBand(ab, band); buf = r || ab; }
    const mono = monoize(buf);
    m._audioBandCache[key] = mono;
    return mono;
  }
  FM.audioEnvelope = async function (layer, opts) {
    opts = opts || {};
    const ab = await getBuffer(layer);
    if (!ab) return null;

    const P = FM.scene && FM.scene.project;
    const fps = Math.max(1, opts.fps || (P && P.fps) || 30);
    const band = BANDS[opts.band] ? opts.band : 'overall';
    const gain = (opts.gain != null) ? opts.gain : 1;
    const attack = (opts.attack != null) ? opts.attack : 0.02;
    const release = (opts.release != null) ? opts.release : 0.15;
    const floor = Math.max(0, Math.min(0.98, opts.floor || 0));

    const sr = ab.sampleRate;
    const mono = await bandMono(layer, ab, band);
    const len = mono.length;
    const trimStart = layer.trimStart || 0;
    const startSample = trimStart * sr;
    const availSec = Math.max(0, ab.duration - trimStart);
    const reversed = !!layer.reversed;
    const ramped = FM.isAnimated && FM.isAnimated(layer.speed);
    const totalAdv = ramped ? FM.layerSourceAdvance(layer, layer.duration) : 0;
    const spStatic = ramped ? 1 : FM.speedAt(layer, layer.start);
    const lenSec = ramped ? 0 : (reversed ? layer.duration : Math.min(layer.duration, availSec / (spStatic || 1)));

    function srcSample(tLocal) {
      if (ramped) {
        const adv = FM.layerSourceAdvance(layer, tLocal);
        const posSec = reversed ? (totalAdv - adv) : adv;
        if (posSec < 0 || posSec > availSec) return -1;
        return startSample + posSec * sr;
      }
      if (tLocal < 0 || tLocal > lenSec) return -1;
      const from = reversed ? (lenSec - tLocal) : tLocal;
      if (reversed && from * spStatic > availSec + 1e-6) return -1;
      return startSample + from * spStatic * sr;
    }

    const clipStart = layer.start || 0;
    const clipDur = Math.max(0, layer.duration || 0);
    const n = Math.max(1, Math.ceil(clipDur * fps));
    const minWin = Math.max(1, Math.round(sr / fps));
    const rms = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const cs = srcSample(i / fps);
      if (cs < 0) { rms[i] = 0; continue; }
      const csAdj = srcSample((i < n ? i + 1 : i - 1) / fps);
      const span = (csAdj < 0) ? minWin : Math.abs(csAdj - cs);
      const win = Math.max(minWin, Math.round(span));
      let s0 = Math.round(cs) - (win >> 1), s1 = s0 + win;
      if (s0 < 0) s0 = 0;
      if (s1 > len) s1 = len;
      if (s1 <= s0) { rms[i] = 0; continue; }
      let acc = 0;
      for (let j = s0; j < s1; j++) { const v = mono[j]; acc += v * v; }
      rms[i] = Math.sqrt(acc / (s1 - s0));
    }
    const aC = Math.exp(-1 / Math.max(1e-4, attack * fps));
    const rC = Math.exp(-1 / Math.max(1e-4, release * fps));
    const env = new Float32Array(n + 1);
    let e = 0;
    for (let i = 0; i <= n; i++) {
      const target = rms[i];
      const c = target > e ? aC : rC;
      e = target + (e - target) * c;
      if (!(e >= 0)) e = 0;
      env[i] = e;
    }
    let peak = 0;
    for (let i = 0; i <= n; i++) if (env[i] > peak) peak = env[i];
    const scale = peak > 1e-9 ? 1 / peak : 0;
    const invFloor = 1 / Math.max(1e-6, 1 - floor);
    const times = new Array(n + 1), values = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      let v = env[i] * scale;
      v *= gain;
      if (v > 1) v = 1; else if (!(v > 0)) v = 0;
      if (floor > 0) { v = (v - floor) * invFloor; if (v < 0) v = 0; else if (v > 1) v = 1; }
      values[i] = v;
      times[i] = clipStart + i / fps;
    }
    return { fps: fps, band: band, times: times, values: values, clipStart: clipStart, clipDur: clipDur };
  };
  function envSig(layer, opts) {
    opts = opts || {};
    const P = FM.scene && FM.scene.project;
    const fps = Math.max(1, opts.fps || (P && P.fps) || 30);
    const band = BANDS[opts.band] ? opts.band : 'overall';
    const gain = (opts.gain != null) ? opts.gain : 1;
    const attack = (opts.attack != null) ? opts.attack : 0.02;
    const release = (opts.release != null) ? opts.release : 0.15;
    const floor = Math.max(0, Math.min(0.98, opts.floor || 0));
    const sp = layer ? layer.speed : 1;
    const spSig = (sp && typeof sp === 'object' && Array.isArray(sp.kf) && sp.kf.length)
      ? 'r' + sp.kf.length + '@' + sp.kf[0].t + ':' + sp.kf[0].v + '~' + sp.kf[sp.kf.length - 1].t + ':' + sp.kf[sp.kf.length - 1].v
      : String(sp || 1);
    const timing = layer ? ((layer.start || 0) + '|' + (layer.trimStart || 0) + '|' + (layer.duration || 0) + '|' + (layer.reversed ? 1 : 0) + '|' + spSig) : '';
    return fps + '|' + band + '|' + gain + '|' + attack + '|' + release + '|' + floor + '|' + timing;
  }
  const ENV_CACHE_MAX = 6;
  const ENV_SEEN_MAX = 32;
  function lruPut(map, key, val, max) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    while (map.size > max) map.delete(map.keys().next().value);
  }
  function envMap(m, k) { if (!(m[k] instanceof Map)) m[k] = new Map(); return m[k]; }
  FM._envCaps = { cache: ENV_CACHE_MAX, seen: ENV_SEEN_MAX };
  FM.audioEnvelopeSync = function (layer, opts) {
    if (!layer) return null;
    const m = FM.media && FM.media.get(layer.id);
    if (!m) return null;
    const sig = envSig(layer, opts);
    const cache = envMap(m, '_audioEnvCache');
    if (cache.has(sig)) { const hit = cache.get(sig); lruPut(cache, sig, hit, ENV_CACHE_MAX); return hit; }
    const seen = envMap(m, '_audioEnvSeen');
    if (!seen.has(sig)) { lruPut(seen, sig, 1, ENV_SEEN_MAX); return null; }
    if (!m._audioEnvPending) m._audioEnvPending = {};
    if (!m._audioEnvPending[sig]) {
      m._audioEnvPending[sig] = 1;
      Promise.resolve().then(function () { return FM.audioEnvelope(layer, opts); }).then(function (env) {
        lruPut(envMap(m, '_audioEnvCache'), sig, env || null, ENV_CACHE_MAX);
        delete m._audioEnvPending[sig];
        if (env && FM.requestRender) FM.requestRender();
      }).catch(function () { if (m._audioEnvPending) delete m._audioEnvPending[sig]; });
    }
    return null;
  };
  FM.audioEnvelopePrewarm = async function (layer, opts) {
    if (!layer) return null;
    const m = FM.media && FM.media.get(layer.id);
    if (!m) return null;
    const sig = envSig(layer, opts);
    const cache = envMap(m, '_audioEnvCache');
    if (cache.has(sig)) return cache.get(sig);
    const env = await FM.audioEnvelope(layer, opts).catch(function () { return null; });
    lruPut(cache, sig, env || null, ENV_CACHE_MAX);
    return env;
  };
  FM.audioEnvelopeSampleAt = function (env, t) {
    if (!env) return 0;
    const cs = env.clipStart || 0, cd = env.clipDur || 0;
    if (!(t >= cs) || t > cs + cd) return 0;
    const vals = env.values;
    const n = vals ? vals.length : 0;
    if (n === 0) return 0;
    if (n === 1) { const v0 = vals[0]; return v0 >= 0 ? v0 : 0; }
    const fps = env.fps || 30;
    const f = (t - cs) * fps;
    if (f <= 0) { const v0 = vals[0]; return v0 >= 0 ? v0 : 0; }
    if (f >= n - 1) { const vn = vals[n - 1]; return vn >= 0 ? vn : 0; }
    const i = f | 0, frac = f - i;
    const a = vals[i], b = vals[i + 1];
    const v = a + (b - a) * frac;
    return v >= 0 ? v : 0;
  };
  function rdpKeep(times, vals, keep, tol) {
    const stack = [[0, vals.length - 1]];
    while (stack.length) {
      const seg = stack.pop(), a = seg[0], b = seg[1];
      if (b <= a + 1) continue;
      const t0 = times[a], v0 = vals[a], t1 = times[b], v1 = vals[b], dt = (t1 - t0) || 1e-6;
      let worst = -1, wd = tol;
      for (let i = a + 1; i < b; i++) {
        const pred = v0 + (v1 - v0) * (times[i] - t0) / dt;
        const d = Math.abs(vals[i] - pred);
        if (d > wd) { wd = d; worst = i; }
      }
      if (worst >= 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
    }
  }
  function together(layer, target) {
    const s0 = layer.start || 0, s1 = s0 + Math.max(0, layer.duration || 0);
    const t0 = target.start || 0, t1 = t0 + Math.max(0, target.duration || 0);
    const late = t0 > s0 + 1e-3, early = t1 < s1 - 1e-3, from = late ? t0 : s0, to = early ? t1 : s1;
    return to - from > 1e-3 ? { from: from, to: to, late: late, early: early } : null;
  }
  const NOT_THERE = 'not on screen during this sound';
  function secs(v) { return Math.round(v * 100) / 100 + ' s'; }
  function whenLine(layer, target) {
    const w = together(layer, target);
    if (!w || !(w.late || w.early)) return '';
    return 'Keys from ' + secs(w.from) + ' to ' + secs(w.to);
  }

  FM.closeAudioReactSheet = function (root) { closeSheet(root || document.getElementById('ar-sheet') || document.querySelector('.ar-sheet')); };
  FM.audioReact = {
    async bake(layer, opts) {
      opts = opts || {};
      const env = await FM.audioEnvelope(layer, opts);
      if (!env) { if (FM.toast) FM.toast('This clip has no audio'); return 0; }
      const targetId = opts.targetLayerId || layer.id;
      const target = (FM.scene && FM.scene.layers.find(l => l.id === targetId)) || layer;
      const prop = opts.prop;
      const fxT = parseFxProp(prop);
      let fx = null, fxSchema = null;
      if (fxT) {
        fx = FM.fxAt(target, fxT.path);
        fxSchema = fx && fxParamSchema(fx.type, fxT.key);
        if (!fx || !fxSchema) { if (FM.toast) FM.toast('That effect control is no longer there'); return 0; }
      } else if (!PROP_OK[prop] || !target || !target.transform) {
        if (FM.toast) FM.toast('Pick a property to drive'); return 0;
      }

      const outMin = (opts.outMin != null) ? opts.outMin : 0;
      const outMax = (opts.outMax != null) ? opts.outMax : 1;
      const range = outMax - outMin;
      const both = together(layer, target);
      if (!both) { if (FM.toast) FM.toast((target.name || 'That layer') + ' is ' + NOT_THERE); return 0; }
      let times = env.times, vals = env.values;
      if (both.late || both.early) {
        const inT = [], inV = [];
        if (both.late) { inT.push(both.from); inV.push(FM.audioEnvelopeSampleAt(env, both.from)); }
        times.forEach((t, i) => { if (!(both.late && t <= both.from + 1e-6) && !(both.early && t > both.to + 1e-6)) { inT.push(t); inV.push(vals[i]); } });
        times = inT; vals = inV;
      }
      const N = vals.length;

      const mapped = new Array(N), lim = propLimits(prop, fxSchema);
      for (let i = 0; i < N; i++) mapped[i] = Math.max(lim[0], Math.min(lim[1], outMin + vals[i] * range));
      const keep = new Array(N).fill(0);
      keep[0] = keep[N - 1] = 1;
      const tol = Math.max(1e-4, Math.abs(range) * 0.02);
      rdpKeep(times, mapped, keep, tol);
      const kf = [];
      for (let i = 0; i < N; i++) if (keep[i]) kf.push({ t: times[i], v: mapped[i], e: 'linear' });
      if (kf.length < 2) { if (FM.toast) FM.toast('Could not build keyframes'); return 0; }

      if (fx) { fx.params = fx.params || {}; fx.params[fxT.key] = { kf: kf }; }
      else target.transform[prop] = { kf: kf };
      if (FM.history) FM.history.commit();
      if (FM.requestRender) FM.requestRender();
      if (FM.timeline) FM.timeline.rebuild();
      if (FM.inspector) FM.inspector.refresh();
      if (FM.canvasEdit) FM.canvasEdit.update();
      const propLabel = fxSchema
        ? (((FM.fxRegistry && FM.fxRegistry.get(fx.type) || {}).label || fx.type) + ' · ' + fxSchema.label)
        : ({ scale: 'Scale', opacity: 'Opacity', rotation: 'Rotation', x: 'Position X', y: 'Position Y' }[prop] || prop);
      if (FM.toast) FM.toast('Baked ' + kf.length + ' keyframes onto ' + (target.name || 'layer') + ' · ' + propLabel + '. Undo to remove', 3200);
      return kf.length;
    },

    openSheet: openSheet,
  };
  const PROP_META = {
    scale:    { label: 'Scale',      unit: '%', def: [100, 140], toStore: v => v / 100 },
    opacity:  { label: 'Opacity',    unit: '%', def: [40, 100],  toStore: v => v / 100 },
    rotation: { label: 'Rotation',   unit: '°', def: [-8, 8], toStore: v => v },
    x:        { label: 'Position X', unit: 'px', def: null,       toStore: v => v },
    y:        { label: 'Position Y', unit: 'px', def: null,       toStore: v => v },
  };
  function propLimits(prop, sch) {
    if (sch) return [sch.min != null ? sch.min : -Infinity, sch.max != null ? sch.max : Infinity];
    return prop === 'opacity' ? [0, 1] : prop === 'scale' ? [0, Infinity] : [-Infinity, Infinity];
  }
  function boxLimits(prop, meta) { const k = meta.toStore(1), r = propLimits(prop, meta.schema); return meta.show ? r.map(v => meta.show(v)) : [r[0] / k, r[1] / k]; }
  function pastEnd(text, r) {
    const v = parseFloat(String(text).replace(/[^0-9.+-]/g, '')), minus = /^[^0-9.]*-/.test(text);
    return minus ? (v < r[0] ? r[0] : null) : (v > r[1] ? r[1] : null);
  }

  function isAudioOnly(l) {
    if (!l || l.type !== 'video') return false;
    if (l.audioOnly) return true;
    const m = FM.media && FM.media.get(l.id);
    return !!(m && (!m.width || !m.height));
  }
  function defaultTarget(scene, layer, sel) {
    const drawn = l => !!l && l.visible !== false && !isAudioOnly(l) && !!together(layer, l);
    if (sel && drawn(sel)) return sel.id;
    const recent = FM._recentSel || [];
    for (let i = 0; i < recent.length; i++) {
      const l = scene.layers.find(x => x.id === recent[i]);
      if (l && l !== layer && drawn(l)) return l.id;
    }
    const own = l => drawn(l) && l !== layer && l.type !== 'camera' && l.type !== 'null' && l.type !== 'adjustment';
    const pick = scene.layers.find(own);
    return pick ? pick.id : layer.id;
  }
  function targetRows(scene, layer) {
    const rows = scene.layers.map(l => {
      const nm = l.name || l.type || 'Layer';
      return { layer: l, text: nm + (isAudioOnly(l) && !/\(audio\)\s*$/.test(nm) ? ' (audio)' : ''), off: !together(layer, l), twin: false };
    });
    const alike = () => { const by = new Map(); rows.forEach(r => by.set(r.text, (by.get(r.text) || []).concat(r))); return Array.from(by.values()).filter(g => g.length > 1); };
    const at = v => (Math.round(v * 100) / 100).toFixed(2);
    alike().forEach(g => g.forEach(r => { const s = r.layer.start || 0; r.twin = true; r.text += ' · ' + at(s) + ' to ' + at(s + (r.layer.duration || 0)) + ' s'; }));
    alike().forEach(g => g.forEach((r, i) => { r.text += ' · ' + (i + 1) + ' of ' + g.length; }));
    return rows;
  }
  function fillTargets(sel, rows, targetId) {
    rows.forEach(r => {
      const o = document.createElement('option');
      o.value = r.layer.id;
      o.textContent = r.text + (r.off ? ' · ' + NOT_THERE : '');
      if (r.twin && r.layer.labelColor) o.dataset.tag = r.layer.labelColor;
      o.disabled = r.off;
      if (r.layer.id === targetId) o.selected = true;
      sel.appendChild(o);
    });
  }
  function closeSheet(root) {
    if (!root) return;
    if (root._ar2Shut) { const s = root._ar2Shut; root._ar2Shut = null; s(); }
    if (root._arKeyHandler) { window.removeEventListener('keydown', root._arKeyHandler, true); root._arKeyHandler = null; }
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  function openSheet(layer) {
    if (!layer) return;
    const scene = FM.scene; if (!scene) return;
    const at = layer.start || 0;
    const sel = FM.selectedLayer ? FM.selectedLayer(scene) : null;
    const st = {
      band: 'overall', gain: 1, smoothing: 0.4, floor: 0,
      targetId: defaultTarget(scene, layer, sel),
      prop: 'scale', min: 100, max: 140,
      reqId: 0, debounce: 0,
    };
    function targetLayer() { return scene.layers.find(l => l.id === st.targetId) || layer; }
    function metaOf(prop) {
      const fxT = parseFxProp(prop);
      if (!fxT) return PROP_META[prop] || PROP_META.scale;
      const eff = FM.fxAt(targetLayer(), fxT.path);
      const sch = eff && fxParamSchema(eff.type, fxT.key);
      if (!sch) return PROP_META.scale;
      const U = FM.fxUnitOf(sch);
      return { label: sch.label, unit: U.unit, def: null, toStore: v => v / U.k, show: v => (U.k === 1 ? v : Math.round(v * U.k * 1e6) / 1e6), schema: sch, eff: eff };
    }
    function defRange(prop) {
      const meta = metaOf(prop);
      if (meta.def) return meta.def.slice();
      const t = targetLayer(), fxT = parseFxProp(prop);
      if (fxT && meta.schema) {
        const sch = meta.schema;
        const cur = FM.evalProp((meta.eff.params || {})[fxT.key], at);
        const lo = cur == null ? sch.min : cur;
        return [meta.show(lo >= sch.max ? sch.min : lo), meta.show(sch.max)];
      }
      const cur = Math.round(FM.evalProp(t.transform[prop], at) || 0);
      return [cur, cur + 80];
    }
    function smoothingTimes() {
      return { attack: 0.005 + st.smoothing * 0.055, release: 0.03 + st.smoothing * 0.37 };
    }
    (function initRange() { const r = defRange(st.prop); st.min = r[0]; st.max = r[1]; })();
    if (FM._fullLook && FM._fullLook()) { ar2Sheet(layer, st, targetLayer, metaOf, defRange, smoothingTimes); return; }
    const root = document.createElement('div');
    root.id = 'ar-sheet';
    const wide = window.innerWidth >= 640;
    root.style.cssText = 'position:fixed;inset:0;z-index:190;display:flex;justify-content:center;align-items:' +
      (wide ? 'center' : 'flex-end') + ';background:rgba(0,0,0,.5);';
    root.addEventListener('pointerdown', e => { if (e.target === root) closeSheet(root); });
    root._arKeyHandler = e => {
      if (e.key === 'Escape') { closeSheet(root); return; }
      const inSheet = root.contains(e.target);
      const editing = inSheet && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '');
      if (!editing) e.stopPropagation();
    };
    window.addEventListener('keydown', root._arKeyHandler, true);

    const sheet = document.createElement('div');
    sheet.className = 'ar-card';
    sheet.style.cssText = 'width:100%;max-width:460px;max-height:92vh;overflow:auto;background:var(--panel);' +
      'border:1px solid var(--line);border-radius:' + (wide ? '14px' : '16px 16px 0 0') +
      ';padding:16px 16px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -6px 30px rgba(0,0,0,.5);' +
      '-webkit-user-select:none;user-select:none;';
    sheet.addEventListener('pointerdown', e => e.stopPropagation());
    root.appendChild(sheet);
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:2px;';
    const h = document.createElement('div');
    h.textContent = 'Audio → keyframes';
    h.style.cssText = 'font-size:16px;font-weight:700;flex:1;';
    const close = document.createElement('button');
    close.setAttribute('aria-label', 'Close');
    close.style.cssText = 'width:40px;height:40px;flex:0 0 40px;display:flex;align-items:center;justify-content:center;background:var(--panel-2);border:1px solid var(--line);border-radius:8px;color:var(--text-dim);cursor:pointer;';
    close.innerHTML = svg('M6 6l12 12M18 6L6 18');
    close.addEventListener('click', () => closeSheet(root));
    head.appendChild(h); head.appendChild(close);
    sheet.appendChild(head);
    sheet.appendChild(fieldLabel('Band'));
    const bandSeg = document.createElement('div');
    bandSeg.className = 'seg';
    bandSeg.style.cssText = 'margin-bottom:12px;';
    const bandBtns = {};
    ['overall', 'bass', 'mid', 'treble'].forEach(b => {
      const btn = document.createElement('button');
      btn.className = 'seg-btn' + (b === st.band ? ' on' : '');
      btn.style.minHeight = '40px';
      btn.textContent = b[0].toUpperCase() + b.slice(1);
      btn.addEventListener('click', () => {
        st.band = b;
        Object.keys(bandBtns).forEach(k => bandBtns[k].classList.toggle('on', k === b));
        recompute();
      });
      bandBtns[b] = btn; bandSeg.appendChild(btn);
    });
    sheet.appendChild(bandSeg);
    const preWrap = document.createElement('div');
    preWrap.style.cssText = 'position:relative;height:74px;background:var(--panel-2);border:1px solid var(--line);border-radius:8px;overflow:hidden;margin-bottom:14px;';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100%;height:100%;display:block;';
    const preMsg = document.createElement('div');
    preMsg.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11.5px;color:var(--text-faint);pointer-events:none;';
    preWrap.appendChild(canvas); preWrap.appendChild(preMsg);
    sheet.appendChild(preWrap);
    const gainRow = slider('Sensitivity', 0.5, 4, 0.1, st.gain, v => '×' + v.toFixed(1), v => { st.gain = v; recompute(); },
      'How hard the sound pushes. Turn it up if the movement is too small to notice, down if it slams to the limit and stays there.');
    const smoothRow = slider('Smoothing', 0, 1, 0.01, st.smoothing, v => Math.round(v * 100) + '%', v => { st.smoothing = v; recompute(); },
      'How quickly it settles back. Low is twitchy and snaps on every beat; high glides and rides the overall loudness.');
    const floorRow = slider('Threshold', 0, 0.8, 0.01, st.floor, v => v <= 0 ? 'off' : Math.round(v * 100) + '%', v => { st.floor = v; recompute(); },
      'How loud a sound has to be before anything moves. Raise it so only the beats count and quiet parts sit still.');
    sheet.appendChild(gainRow.row); sheet.appendChild(smoothRow.row); sheet.appendChild(floorRow.row);
    sheet.appendChild(fieldLabel('Target layer'));
    const targetSel = document.createElement('select');
    styleSelect(targetSel);
    fillTargets(targetSel, targetRows(scene, layer), st.targetId);
    targetSel.addEventListener('change', () => { st.targetId = targetSel.value; buildPropOptions(); resetRange(); sayWhen(); });
    sheet.appendChild(targetSel);
    const when = document.createElement('div');
    when.className = 'ar-when'; when.setAttribute('role', 'status');
    when.style.cssText = 'font-size:12px;line-height:1.35;color:var(--text-dim);margin:-4px 0 12px;overflow-wrap:anywhere;';
    function sayWhen() { when.textContent = whenLine(layer, targetLayer()); when.style.display = when.textContent ? '' : 'none'; }
    sayWhen();
    sheet.appendChild(when);

    sheet.appendChild(fieldLabel('Property'));
    const propSel = document.createElement('select');
    styleSelect(propSel);
    function buildPropOptions() {
      propSel.textContent = '';
      const addOpt = (parent, value, label) => {
        const o = document.createElement('option'); o.value = value; o.textContent = label;
        if (value === st.prop) o.selected = true; parent.appendChild(o);
      };
      const base = document.createElement('optgroup'); base.label = 'Transform';
      Object.keys(PROP_META).forEach(p => addOpt(base, p, PROP_META[p].label));
      propSel.appendChild(base);

      let n = 0;
      FM.eachFx(targetLayer(), (eff, path, parent) => {
        if (eff.enabled === false) return;
        if (parent && parent.enabled === false) return;
        const reg = FM.fxRegistry && FM.fxRegistry.get(eff.type);
        const controls = ((reg && reg.params) || []).filter(p => p.keyframable && p.type === 'range' && !p.retired);
        if (!controls.length) return;
        const g = document.createElement('optgroup');
        const own = (reg && reg.label) || eff.type;
        const preg = parent && FM.fxRegistry && FM.fxRegistry.get(parent.type);
        g.label = parent ? (((preg && preg.label) || parent.type) + ' \u203a ' + own) : own;
        controls.forEach(c => { addOpt(g, FM.fxAddr(path, c.key, 'fx', ':'), c.label); n++; });
        propSel.appendChild(g);
      });
      if (parseFxProp(st.prop) && !propSel.querySelector('option[value="' + st.prop + '"]')) {
        st.prop = 'scale';
        const opt = propSel.querySelector('option[value="scale"]'); if (opt) opt.selected = true;
      }
      return n;
    }
    buildPropOptions();
    propSel.addEventListener('change', () => { st.prop = propSel.value; resetRange(); });
    sheet.appendChild(propSel);
    sheet.appendChild(fieldLabel('Range (quiet → loud)'));
    const rangeRow = document.createElement('div');
    rangeRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:16px;';
    const minIn = rangeField('min');
    const arrow = document.createElement('span'); arrow.textContent = '→'; arrow.style.cssText = 'color:var(--text-dim);flex:0 0 auto;';
    const maxIn = rangeField('max');
    const unit = document.createElement('span'); unit.style.cssText = 'color:var(--text-dim);flex:0 0 auto;min-width:20px;';
    unit.textContent = metaOf(st.prop).unit;
    rangeRow.appendChild(minIn); rangeRow.appendChild(arrow); rangeRow.appendChild(maxIn); rangeRow.appendChild(unit);
    sheet.appendChild(rangeRow);
    function rangeField(which) {
      const inp = numField(st[which], v => {
        const r = boxLimits(st.prop, metaOf(st.prop)), end = pastEnd(inp.value, r);
        if (end != null) inp.value = end;
        st[which] = Math.max(r[0], Math.min(r[1], v));
      });
      inp.addEventListener('change', () => { inp.value = st[which]; });
      return inp;
    }
    function resetRange() {
      const d = defRange(st.prop), ends = boxLimits(st.prop, metaOf(st.prop)), r = d.map(v => Math.max(ends[0], Math.min(ends[1], v)));
      st.min = r[0]; st.max = r[1];
      minIn.value = st.min; maxIn.value = st.max;
      unit.textContent = metaOf(st.prop).unit;
    }
    const foot = document.createElement('div');
    foot.style.cssText = 'display:flex;gap:10px;';
    const cancel = document.createElement('button');
    cancel.className = 'btn'; cancel.textContent = 'Cancel';
    cancel.style.cssText += ';flex:1;justify-content:center;min-height:44px;';
    cancel.addEventListener('click', () => closeSheet(root));
    const apply = document.createElement('button');
    apply.className = 'btn btn-accent'; apply.textContent = 'Apply';
    apply.style.cssText += ';flex:1;justify-content:center;min-height:44px;';
    apply.addEventListener('click', async () => {
      const meta = metaOf(st.prop);
      apply.disabled = true; apply.textContent = 'Applying…';
      const times = smoothingTimes();
      const n = await FM.audioReact.bake(layer, {
        band: st.band, gain: st.gain, attack: times.attack, release: times.release, floor: st.floor,
        targetLayerId: st.targetId, prop: st.prop,
        outMin: meta.toStore(st.min), outMax: meta.toStore(st.max),
      });
      closeSheet(root);
      if (!n && FM.toast) FM.toast('Nothing baked');
    });
    foot.appendChild(cancel); foot.appendChild(apply);
    sheet.appendChild(foot);

    document.body.appendChild(root);
    function draw(values) {
      const dpr = window.devicePixelRatio || 1;
      const w = preWrap.clientWidth, hgt = preWrap.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(hgt * dpr));
      const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, hgt);
      if (!values || !values.length) return;
      const pad = 5, bh = hgt - pad * 2;
      g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, hgt - pad); g.lineTo(w, hgt - pad); g.stroke();
      const xat = i => (values.length < 2) ? 0 : (i / (values.length - 1)) * w;
      const yat = v => (hgt - pad) - v * bh;
      g.beginPath();
      g.moveTo(0, hgt - pad);
      for (let i = 0; i < values.length; i++) g.lineTo(xat(i), yat(values[i]));
      g.lineTo(w, hgt - pad); g.closePath();
      g.fillStyle = 'rgba(41,217,187,.18)'; g.fill();
      g.beginPath();
      for (let i = 0; i < values.length; i++) { const x = xat(i), y = yat(values[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#29d9bb').trim();
      g.lineWidth = 1.8; g.stroke();
    }
    function recompute() {
      clearTimeout(st.debounce);
      preMsg.textContent = 'Decoding…';
      const id = ++st.reqId;
      st.debounce = setTimeout(async () => {
        const times = smoothingTimes();
        let env = null;
        try {
          env = await FM.audioEnvelope(layer, { band: st.band, gain: st.gain, attack: times.attack, release: times.release, floor: st.floor });
        } catch (e) { env = null; }
        if (id !== st.reqId || !root.parentNode) return;
        if (!env) { preMsg.textContent = 'This clip has no audio'; draw(null); return; }
        preMsg.textContent = '';
        draw(env.values);
      }, 160);
    }
    recompute();
  }
  const AR2_ICO = {
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    ud: '<path d="M8.5 9 12 5.5 15.5 9M8.5 15l3.5 3.5 3.5-3.5"/>',
    caret: '<path d="M7 10l5 5 5-5"/>',
    tick: '<path d="M5 12.5l4.3 4.3L19 7.2"/>',
  };
  const AR2_STAGE_MIN = 150;
  function ar2Desk() { return !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches && FM.fxB4r && FM.fxB4r.wanted && FM.fxB4r.wanted()); }
  function ar2Menu(box, sel) {
    const items = [], kids = Array.from(sel.children), groups = kids.filter(g => g.tagName === 'OPTGROUP').length;
    const tick = on => { const s = document.createElement('span'); s.className = 'ctx-ic ar2-mtick'; if (on) s.innerHTML = ar2Svg('tick'); return s; };
    const lead = o => { const f = document.createDocumentFragment(); f.append(tick(o.value === sel.value)); if (o.dataset.tag) { const d = ar2El('i', 'ar2-mdot'); d.style.backgroundColor = o.dataset.tag; f.append(d); } return f; };
    kids.forEach(g => {
      const opts = g.tagName === 'OPTGROUP' ? Array.from(g.children) : [g];
      if (g.tagName === 'OPTGROUP' && groups > 1) { const h = document.createElement('div'); h.className = 'ar2-mhead'; h.textContent = g.label; items.push({ headEl: h }); }
      opts.forEach(o => items.push({ label: o.textContent, disabled: o.disabled, iconEl: lead(o), action: () => {
        if (sel.value === o.value) return;
        sel.value = o.value; sel.dispatchEvent(new Event('change'));
      } }));
    });
    const r = (box.closest('#ar-sheet.ar2-desk') ? box : (box.closest('.ar2-ddw') || box)).getBoundingClientRect();
    FM.contextMenu.show(r.left, r.bottom + 6, items, { from: r, opener: box, fit: true });
  }
  function ar2Svg(k, cls) { return '<svg class="ar2-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + AR2_ICO[k] + '</svg>'; }
  function ar2El(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function ar2Clock(s) { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = Math.round(s - m * 60); return r === 60 ? (m + 1) + ':00' : m + ':' + (r < 10 ? '0' : '') + r; }
  const AR2_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1800, 3600];
  function ar2Tick(s, tenths) {
    if (!tenths) return ar2Clock(s);
    const d = Math.round(s * 10), m = Math.floor(d / 600), r = d - m * 600;
    return m + ':' + (r < 100 ? '0' : '') + Math.floor(r / 10) + '.' + (r % 10);
  }
  const AR2_NS = 'http://www.w3.org/2000/svg';
  function ar2Path(svg, cls) { const p = document.createElementNS(AR2_NS, cls === 'gt' ? 'rect' : cls === 'gpd' ? 'circle' : 'path'); p.setAttribute('class', cls); svg.appendChild(p); return p; }

  function ar2Sheet(layer, st, targetLayer, metaOf, defRange, smoothingTimes) {
    const scene = FM.scene;
    const desk = ar2Desk();
    const at0 = layer.start || 0, dur = Math.max(0.001, layer.duration || 0);
    let raw = null, sound = null, busy = false, raf = 0, lastT = null, ro = null, fitNeed = -1, natH = 0, roomCss = '';

    const root = ar2El('div', 'ar2' + (desk ? ' ar2-desk' : ''));
    root.id = 'ar-sheet';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Audio to keyframes');
    const menuUp = () => { const m = document.getElementById('ctx-menu'); return !!m && !m.classList.contains('hidden'); };
    root.addEventListener('pointerdown', e => { if (e.target === root && !menuUp()) closeSheet(root); });
    const menuKeys = e => { if (menuUp() && document.getElementById('ctx-menu').contains(e.target)) e.stopPropagation(); };
    document.addEventListener('keydown', menuKeys);
    root._arKeyHandler = e => {
      if (menuUp() && document.getElementById('ctx-menu').contains(e.target)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(root); return; }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target && e.target.classList && e.target.classList.contains('ar2-thh') && root.contains(e.target)) {
        e.preventDefault(); e.stopPropagation();
        setFloor(Math.round(Math.max(0, Math.min(0.8, st.floor + (e.key === 'ArrowUp' ? 0.01 : -0.01))) * 100) / 100);
        return;
      }
      const own = root.contains(e.target) && (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') || arHand(e));
      if (!own) e.stopPropagation();
    };
    const arHand = e => !!(e.target && e.target.closest && e.target.closest('.fx-v2-hit'));
    window.addEventListener('keydown', root._arKeyHandler, true);
    root.addEventListener('keydown', e => { if (arHand(e)) e.stopPropagation(); });
    const card = ar2El('div', 'ar2-card');
    root.appendChild(card);
    const head = ar2El('div', 'ar2-head');
    head.appendChild(ar2El('i', 'ar2-grab'));
    if (FM.sheetPull) FM.sheetPull(card, { close: () => closeSheet(root) });
    head.appendChild(ar2El('span', 'ar2-title', 'Audio → keyframes'));
    const src = ar2El('span', 'ar2-src');
    const srcDot = ar2El('i');
    try { const c = FM._clipColorOf ? FM._clipColorOf(layer) : ''; if (c) srcDot.style.background = c; } catch (e) {}
    src.append(srcDot, ar2El('span', null, layer.name || 'Clip'));
    head.appendChild(src);
    head.appendChild(ar2El('span', 'ar2-sp'));
    const xBtn = ar2El('button', 'ar2-ib ar2-x'); xBtn.type = 'button'; xBtn.setAttribute('aria-label', 'Close'); xBtn.innerHTML = ar2Svg('x');
    xBtn.addEventListener('click', () => closeSheet(root));
    head.appendChild(xBtn);
    const bandRow = ar2El('div', 'ar2-band');
    bandRow.appendChild(ar2El('span', 'ar2-lbl', 'Band'));
    const seg = ar2El('div', 'ar2-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Band');
    ['overall', 'bass', 'mid', 'treble'].forEach(b => {
      const btn = ar2El('button', b === st.band ? 'on' : '', b[0].toUpperCase() + b.slice(1));
      btn.type = 'button'; btn.dataset.band = b; btn.setAttribute('aria-pressed', b === st.band ? 'true' : 'false');
      btn.addEventListener('click', () => {
        st.band = b;
        Array.from(seg.children).forEach(n => { const on = n.dataset.band === b; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        recompute();
      });
      seg.appendChild(btn);
    });
    bandRow.appendChild(seg);
    const soundBlk = ar2El('div', 'ar2-blk ar2-sound');
    const sLbl = ar2El('div', 'ar2-lbl', 'Sound');
    sLbl.appendChild(ar2El('b', null, (layer.name || 'Clip') + ' · ' + ar2Clock(dur)));
    const wcard = ar2El('div', 'ar2-wcard');
    const wsvg = document.createElementNS(AR2_NS, 'svg'); wsvg.setAttribute('class', 'ar2-wv'); wsvg.setAttribute('preserveAspectRatio', 'none'); wsvg.setAttribute('aria-hidden', 'true');
    const wph = ar2El('i', 'ar2-wph');
    wcard.append(wsvg, wph);
    soundBlk.append(sLbl, wcard);
    const graphBlk = ar2El('div', 'ar2-blk ar2-reaction');
    const gLbl = ar2El('div', 'ar2-lbl', 'Reaction'), gWho = ar2El('b');
    gLbl.appendChild(gWho);
    const gcard = ar2El('div', 'ar2-graph');
    const yax = ar2El('div', 'ar2-yax');
    const plot = ar2El('div', 'ar2-plot');
    gcard.append(yax, plot);
    const tax = ar2El('div', 'ar2-tax');
    graphBlk.append(gLbl, gcard, tax);
    const svg = document.createElementNS(AR2_NS, 'svg'); svg.setAttribute('class', 'ar2-gr'); svg.setAttribute('aria-hidden', 'true');
    plot.appendChild(svg);
    const P = {};
    ['gg1', 'gg2', 'gg3'].forEach(k => { P[k] = ar2Path(svg, 'gg'); });
    P.gb = ar2Path(svg, 'gb'); P.graw = ar2Path(svg, 'graw'); P.gt = ar2Path(svg, 'gt'); P.gtl = ar2Path(svg, 'gtl');
    P.ga = ar2Path(svg, 'ga'); P.gl = ar2Path(svg, 'gl'); P.gph = ar2Path(svg, 'gph'); P.gpd = ar2Path(svg, 'gpd');
    const msg = ar2El('div', 'ar2-msg');
    plot.appendChild(msg);
    function unitOf() { return metaOf(st.prop).unit || ''; }
    function fmtV(v) { const u = unitOf(), n = Math.round(v * 100) / 100; return n + (u === '%' || u === '°' || !u ? u : ' ' + u); }
    function limits() { return boxLimits(st.prop, metaOf(st.prop)); }
    function inRange(v) { const r = limits(); return Math.max(r[0], Math.min(r[1], v)); }
    function stepOf() { const m = metaOf(st.prop); if (m.schema && m.schema.step) return m.show(m.schema.step); if (m.schema) return Math.max(0.01, (m.schema.max - m.schema.min) / 200); return 1; }
    function chip(which, label) {
      const box = ar2El('span', 'ar2-chip ar2-chip-' + which);
      box.setAttribute('aria-label', label);
      const inp = ar2El('input', 'ar2-chip-in'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.setAttribute('aria-label', label);
      box.appendChild(inp);
      box.insertAdjacentHTML('beforeend', ar2Svg('ud'));
      const get = () => (which === 'max' ? st.max : st.min), put = v => { v = inRange(v); if (which === 'max') st.max = v; else st.min = v; paintRange(); drawGraph(); };
      const typed = () => parseFloat(String(inp.value).replace(/[^0-9.+-]/g, ''));
      let drag = null;
      box.addEventListener('pointerdown', e => {
        if (document.activeElement === inp) return;
        e.preventDefault();
        drag = { id: e.pointerId, y: e.clientY, v: get(), moved: false };
        try { box.setPointerCapture(e.pointerId); } catch (err) {}
      });
      box.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dy = drag.y - e.clientY;
        if (!drag.moved && Math.abs(dy) < 4) return;
        drag.moved = true;
        const s = stepOf();
        put(Math.round((drag.v + Math.round(dy / 3) * s) / s) * s);
      });
      const up = e => {
        if (!drag || e.pointerId !== drag.id) return;
        const tap = !drag.moved && e.type === 'pointerup'; drag = null;
        if (tap) { inp.focus(); inp.select(); }
      };
      box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
      inp.addEventListener('change', () => { const v = typed(); if (isFinite(v)) put(v); else paintRange(); });
      inp.addEventListener('input', () => {
        const end = pastEnd(inp.value, limits());
        if (end == null) return;
        put(end); inp.value = String(Math.round(get() * 100) / 100);
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); put(get() + (e.key === 'ArrowUp' ? 1 : -1) * stepOf()); }
      });
      inp.addEventListener('blur', paintRange);
      return { box: box, inp: inp };
    }
    const loud = chip('max', 'Range loud'), quiet = chip('min', 'Range quiet');
    yax.append(ar2El('span', 'ar2-glab ar2-glab-top', 'Loud'), loud.box, ar2El('span', 'ar2-yl', 'Range'), quiet.box, ar2El('span', 'ar2-glab ar2-glab-bot', 'Quiet'));
    function paintRange() {
      if (document.activeElement !== loud.inp) loud.inp.value = fmtV(st.max);
      if (document.activeElement !== quiet.inp) quiet.inp.value = fmtV(st.min);
      const t = targetLayer(), m = metaOf(st.prop);
      gWho.textContent = (t.name || t.type || 'Layer') + ' · ' + m.label;
    }
    const thh = ar2El('span', 'ar2-thh');
    thh.setAttribute('role', 'slider'); thh.tabIndex = 0; thh.setAttribute('aria-label', 'Threshold'); thh.setAttribute('aria-valuemin', '0'); thh.setAttribute('aria-valuemax', '80');
    const thhV = ar2El('b');
    thh.append(document.createTextNode('Threshold '), thhV);
    thh.insertAdjacentHTML('beforeend', ar2Svg('ud', 'ar2-ic-s'));
    plot.appendChild(thh);
    let thDrag = null, thOff = 0;
    thh.addEventListener('pointerdown', e => {
      const r = plot.getBoundingClientRect();
      e.preventDefault(); thDrag = e.pointerId; thOff = e.clientY - r.top - yOf(st.floor, r.height);
      try { thh.setPointerCapture(e.pointerId); } catch (err) {}
    });
    thh.addEventListener('pointermove', e => {
      if (thDrag !== e.pointerId) return;
      const r = plot.getBoundingClientRect(), H = r.height, v = ((H - 10) - (e.clientY - r.top - thOff)) / Math.max(1, H - 20);
      setFloor(Math.round(Math.max(0, Math.min(0.8, v)) * 100) / 100);
    });
    const thUp = e => { if (thDrag === e.pointerId) thDrag = null; };
    thh.addEventListener('pointerup', thUp); thh.addEventListener('pointercancel', thUp);
    const rulers = ar2El('div', 'ar2-rulers');
    function ruler(label, o) {
      const row = ar2El('div', 'ar2-irow');
      row.appendChild(ar2El('span', 'ar2-irl', label));
      const val = ar2El('input', 'ar2-val'); val.type = 'text'; val.setAttribute('aria-label', label); val.value = o.say(o.read());
      let strip;
      if (FM._tickStrip) strip = FM._tickStrip({ min: o.min, max: o.max, step: o.step, unit: o.unit, dflt: o.dflt, q: 0, read: o.read, apply: v => { o.set(v); val.value = o.say(v); }, release: () => {} });
      else {
        strip = ar2El('input', 'ar2-range'); strip.type = 'range'; strip.min = o.min; strip.max = o.max; strip.step = o.step; strip.value = o.read();
        strip.setAttribute('aria-label', label);
        strip.addEventListener('input', () => { const v = parseFloat(strip.value); o.set(v); val.value = o.say(v); });
      }
      strip.classList.add('ar2-strip');
      strip._says = o.say;
      if (FM._rulerHand) FM._rulerHand(strip, val, { label: label, unit: '', show: v => { val.value = o.say(v); } });
      val.addEventListener('change', () => {
        let v = parseFloat(String(val.value).replace(/[^0-9.+-]/g, ''));
        if (!isFinite(v)) v = /off/i.test(val.value) ? o.min : o.read();
        v = Math.max(o.min, Math.min(o.max, Math.round(v / o.step) * o.step));
        o.set(v); val.value = o.say(v);
        if (strip._sync) strip._sync(v); else strip.value = v;
      });
      val.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); val.blur(); } });
      row.append(strip, val);
      rulers.appendChild(row);
      return { row: row, val: val, strip: strip, o: o };
    }
    const rGain = ruler('Sensitivity', { min: 0.5, max: 4, step: 0.1, unit: '', dflt: 1, read: () => st.gain, set: v => { st.gain = Math.round(v * 10) / 10; drawGraph(); }, say: v => '×' + (+v).toFixed(1) });
    const rSmooth = ruler('Smoothing', { min: 0, max: 100, step: 1, unit: '%', dflt: 40, read: () => Math.round(st.smoothing * 100), set: v => { st.smoothing = Math.round(v) / 100; recompute(); }, say: v => Math.round(v) + '%' });
    const rFloor = ruler('Threshold', { min: 0, max: 80, step: 1, unit: '%', dflt: 0, read: () => Math.round(st.floor * 100), set: v => { st.floor = Math.round(v) / 100; drawGraph(); }, say: v => (v <= 0 ? 'Off' : Math.round(v) + '%') });
    function setFloor(v) {
      st.floor = v;
      rFloor.val.value = rFloor.o.say(Math.round(v * 100));
      if (rFloor.strip._sync) rFloor.strip._sync(Math.round(v * 100)); else rFloor.strip.value = Math.round(v * 100);
      drawGraph();
    }
    function ddBox(key) {
      const w = ar2El('div', 'ar2-ddw');
      w.appendChild(ar2El('span', 'ar2-k', key));
      const box = ar2El('button', 'ar2-dd'), v = ar2El('span', 'ar2-v'), sel = ar2El('select', 'ar2-sel');
      box.type = 'button'; box.setAttribute('aria-haspopup', 'menu');
      sel.setAttribute('aria-label', key); sel.hidden = true; sel.tabIndex = -1;
      box.append(v);
      box.insertAdjacentHTML('beforeend', ar2Svg('caret'));
      w.append(box, sel);
      box.addEventListener('click', () => { if (FM.contextMenu) ar2Menu(box, sel); });
      return { w: w, v: v, sel: sel, box: box };
    }
    const tgt = ddBox('Target layer'), prop = ddBox('Property'), rows = targetRows(scene, layer);
    fillTargets(tgt.sel, rows, st.targetId);
    const when = ar2El('p', 'ar2-when');
    when.setAttribute('role', 'status');
    function propOptions() {
      const sel = prop.sel;
      sel.textContent = '';
      const addOpt = (parent, value, label) => { const o = document.createElement('option'); o.value = value; o.textContent = label; if (value === st.prop) o.selected = true; parent.appendChild(o); };
      const base = document.createElement('optgroup'); base.label = 'Transform';
      Object.keys(PROP_META).forEach(p => addOpt(base, p, PROP_META[p].label));
      sel.appendChild(base);
      FM.eachFx(targetLayer(), (eff, path, parent) => {
        if (eff.enabled === false || (parent && parent.enabled === false)) return;
        const reg = FM.fxRegistry && FM.fxRegistry.get(eff.type);
        const controls = ((reg && reg.params) || []).filter(p => p.keyframable && p.type === 'range' && !p.retired);
        if (!controls.length) return;
        const g = document.createElement('optgroup');
        const own = (reg && reg.label) || eff.type, preg = parent && FM.fxRegistry && FM.fxRegistry.get(parent.type);
        g.label = parent ? (((preg && preg.label) || parent.type) + ' › ' + own) : own;
        controls.forEach(c => addOpt(g, FM.fxAddr(path, c.key, 'fx', ':'), c.label));
        sel.appendChild(g);
      });
      if (parseFxProp(st.prop) && !Array.from(sel.options).some(o => o.value === st.prop)) { st.prop = 'scale'; sel.value = 'scale'; }
    }
    function paintDD() {
      const t = targetLayer(), row = rows.find(r => r.twin && r.layer === t);
      const says = row ? row.text : (t.name || t.type || 'Layer');
      tgt.v.textContent = '';
      const dot = ar2El('i', 'ar2-sw');
      try { const c = FM._clipColorOf ? FM._clipColorOf(t) : ''; if (c) dot.style.background = c; } catch (e) {}
      if (row && t.labelColor) dot.style.backgroundColor = t.labelColor;
      tgt.v.append(dot, document.createTextNode(says));
      prop.v.textContent = metaOf(st.prop).label;
      tgt.box.setAttribute('aria-label', 'Target layer: ' + says);
      prop.box.setAttribute('aria-label', 'Property: ' + metaOf(st.prop).label);
      when.textContent = whenLine(layer, t); when.hidden = !when.textContent;
    }
    function resetRange() { const r = defRange(st.prop); st.min = inRange(r[0]); st.max = inRange(r[1]); paintRange(); paintDD(); drawGraph(); }
    propOptions();
    tgt.sel.addEventListener('change', () => { st.targetId = tgt.sel.value; propOptions(); resetRange(); });
    prop.sel.addEventListener('change', () => { st.prop = prop.sel.value; resetRange(); });
    const foot = ar2El('div', 'ar2-foot');
    const cancel = ar2El('button', 'ar2-btn', 'Cancel'); cancel.type = 'button';
    cancel.addEventListener('click', () => closeSheet(root));
    const apply = ar2El('button', 'ar2-btn ar2-pri', 'Apply'); apply.type = 'button';
    apply.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      const meta = metaOf(st.prop);
      apply.disabled = true; apply.textContent = 'Applying…';
      const times = smoothingTimes();
      const n = await FM.audioReact.bake(layer, {
        band: st.band, gain: st.gain, attack: times.attack, release: times.release, floor: st.floor,
        targetLayerId: st.targetId, prop: st.prop,
        outMin: meta.toStore(st.min), outMax: meta.toStore(st.max),
      });
      closeSheet(root);
      if (!n && FM.toast) FM.toast('Nothing baked');
    });
    foot.append(cancel, apply);
    card.appendChild(head);
    if (desk) {
      const cols = ar2El('div', 'ar2-cols'), c1 = ar2El('div', 'ar2-col'), c2 = ar2El('div', 'ar2-col ar2-col2');
      c1.append(bandRow, soundBlk, graphBlk);
      c2.append(rulers, ar2El('i', 'ar2-rule'), tgt.w, when, prop.w);
      cols.append(c1, c2);
      card.append(cols, foot);
    } else {
      const body = ar2El('div', 'ar2-body'), targets = ar2El('div', 'ar2-targets');
      targets.append(tgt.w, prop.w);
      body.append(bandRow, graphBlk, rulers, targets, when);
      card.append(body, foot);
    }
    paintRange(); paintDD();
    document.body.appendChild(root);
    window.addEventListener('resize', reform);
    if (desk) { document.body.classList.add('ar2-open'); FM.fxB4r.on(card); }
    else {
      const bar = document.getElementById('topbar-m') || document.getElementById('topbar');
      const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
      roomCss = 'calc(100% - ' + top + 'px)';
      card.style.setProperty('--ar2-room', roomCss);
      stageFit();
      window.addEventListener('resize', stageReflow);
    }
    function stageFit() {
      if (desk || !root.parentNode) return;
      const app = document.getElementById('app'), main = document.getElementById('main');
      if (!app || !main) return;
      const hugged = document.body.classList.contains('ar2-hug');
      if (!hugged) natH = main.getBoundingClientRect().height;
      const H = document.documentElement.clientHeight, sTop = Math.round(main.getBoundingClientRect().top);
      const mh = card.style.maxHeight; card.style.maxHeight = 'none';
      const need = Math.ceil(card.getBoundingClientRect().height);
      card.style.maxHeight = mh;
      fitNeed = need;
      let S = Math.floor(H - sTop - need);
      const room = S < AR2_STAGE_MIN && natH > AR2_STAGE_MIN ? Math.max(120, H - sTop - AR2_STAGE_MIN) + 'px' : roomCss;
      if (card.style.getPropertyValue('--ar2-room') !== room) card.style.setProperty('--ar2-room', room);
      if (S >= natH - 0.5 || natH <= AR2_STAGE_MIN) { stageUnhug(); return; }
      if (S < AR2_STAGE_MIN) S = AR2_STAGE_MIN;
      if (hugged && app.style.getPropertyValue('--ar2-stage-h') === S + 'px') return;
      const vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
      document.body.classList.add('ar2-hug');
      app.style.setProperty('--ar2-stage-h', S + 'px');
      stageRefit(keep);
    }
    function stageUnhug() {
      if (!document.body.classList.contains('ar2-hug')) return;
      const vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null, app = document.getElementById('app');
      document.body.classList.remove('ar2-hug');
      if (app) app.style.removeProperty('--ar2-stage-h');
      stageRefit(keep);
    }
    function stageRefit(keep) {
      try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
      const vp = FM.viewport;
      if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
      try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    }
    function stageReflow() { stageUnhug(); stageFit(); }
    function stageBack() {
      window.removeEventListener('resize', stageReflow);
      const was = document.body.classList.contains('ar2-hug');
      stageUnhug();
      if (was && document.body.classList.contains('m-editing') && FM._dockSheet) FM._dockSheet();
    }
    function reform() {
      if (busy || !root.parentNode || ar2Desk() === desk) return;
      closeSheet(root);
      ar2Sheet(layer, st, targetLayer, metaOf, defRange, smoothingTimes);
    }
    function yOf(v, H) { return (H - 10) - v * (H - 20); }
    function drawGraph() {
      const W = Math.max(1, Math.round(plot.clientWidth)), H = Math.max(1, Math.round(plot.clientHeight));
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      [0.75, 0.5, 0.25].forEach((f, i) => P['gg' + (i + 1)].setAttribute('d', 'M0 ' + yOf(f, H).toFixed(1) + ' H' + W));
      P.gb.setAttribute('d', 'M0 ' + yOf(0, H).toFixed(1) + ' H' + W);
      const fl = st.floor, yt = yOf(fl, H), y0 = yOf(0, H);
      P.gt.setAttribute('x', '0'); P.gt.setAttribute('width', String(W));
      P.gt.setAttribute('y', yt.toFixed(1)); P.gt.setAttribute('height', Math.max(0, y0 - yt).toFixed(1));
      P.gt.style.display = P.gtl.style.display = fl > 0 ? '' : 'none';
      P.gtl.setAttribute('d', 'M0 ' + yt.toFixed(1) + ' H' + W);
      thh.style.top = Math.min(yt, H - 16).toFixed(1) + 'px';
      thhV.textContent = fl > 0 ? Math.round(fl * 100) + '%' : 'Off';
      thh.setAttribute('aria-valuenow', String(Math.round(fl * 100))); thh.setAttribute('aria-valuetext', thhV.textContent);
      if (!raw || !raw.length) { ['graw', 'ga', 'gl'].forEach(k => P[k].setAttribute('d', '')); drawHead(true); return; }
      const n = raw.length, cols = Math.min(W, n), pre = new Array(cols);
      for (let c = 0; c < cols; c++) {
        let m = 0;
        for (let i = Math.floor(c * n / cols), z = Math.max(i + 1, Math.floor((c + 1) * n / cols)); i < z && i < n; i++) if (raw[i] > m) m = raw[i];
        pre[c] = Math.min(1, m * st.gain);
      }
      const post = pre.map(v => (fl > 0 ? Math.max(0, Math.min(1, (v - fl) / Math.max(1e-6, 1 - fl))) : v));
      const xOf = c => (cols < 2 ? 0 : c / (cols - 1) * W);
      let dr = '', dl = '';
      for (let c = 0; c < cols; c++) {
        const x = xOf(c).toFixed(1);
        dr += (c ? ' L' : 'M') + x + ' ' + yOf(pre[c], H).toFixed(1);
        dl += (c ? ' L' : 'M') + x + ' ' + yOf(post[c], H).toFixed(1);
      }
      P.graw.setAttribute('d', dr); P.gl.setAttribute('d', dl);
      P.ga.setAttribute('d', 'M0 ' + y0.toFixed(1) + ' L' + dl.slice(1) + ' L' + W + ' ' + y0.toFixed(1) + ' Z');
      P._post = post;
      drawHead(true);
    }
    function drawTax() {
      const cs = getComputedStyle(tax), W = tax.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (!(W > 0)) return;
      const tenths = dur < 10, one = ar2El('span', null, ar2Tick(dur, tenths));
      tax.textContent = ''; tax.appendChild(one);
      const w = one.offsetWidth, step = AR2_STEPS.find(s => (tenths || s >= 1) && s / dur * (W - w) >= w + 8) || AR2_STEPS[AR2_STEPS.length - 1];
      tax.textContent = '';
      for (let i = 0; i * step <= dur + 1e-6; i++) {
        const p = Math.min(1, i * step / dur) * 100, n = ar2El('span', null, ar2Tick(i * step, tenths));
        n.style.left = p + '%'; n.style.transform = 'translateX(' + -p + '%)';
        tax.appendChild(n);
      }
    }
    function drawHead(force) {
      const t = FM.time || 0;
      if (!force && t === lastT) return;
      lastT = t;
      const W = Math.max(1, plot.clientWidth), H = Math.max(1, plot.clientHeight), f = (t - at0) / dur, inside = f >= 0 && f <= 1;
      P.gph.style.display = P.gpd.style.display = inside ? '' : 'none';
      wph.style.display = inside ? '' : 'none';
      if (!inside) return;
      const x = (f * W).toFixed(1), post = P._post;
      P.gph.setAttribute('d', 'M' + x + ' 0 V' + H);
      const v = post && post.length ? post[Math.min(post.length - 1, Math.round(f * (post.length - 1)))] : 0;
      P.gpd.setAttribute('cx', x); P.gpd.setAttribute('cy', yOf(v, H).toFixed(1)); P.gpd.setAttribute('r', '4');
      wph.style.left = 'calc(10px + (100% - 20px) * ' + f.toFixed(4) + ')';
    }
    function drawSound() {
      if (!desk) return;
      const W = Math.max(1, Math.round(wcard.clientWidth - 20)), H = 64, n = sound ? sound.length : 0, bars = Math.max(1, Math.floor(W / 3.4));
      wsvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      wsvg.textContent = '';
      for (let b = 0; b < bars; b++) {
        let m = 0;
        if (n) for (let i = Math.floor(b * n / bars), z = Math.max(i + 1, Math.floor((b + 1) * n / bars)); i < z && i < n; i++) if (sound[i] > m) m = sound[i];
        const h = Math.max(2, m * (H - 4)), r = document.createElementNS(AR2_NS, 'rect');
        r.setAttribute('x', (b * W / bars).toFixed(1)); r.setAttribute('y', ((H - h) / 2).toFixed(1)); r.setAttribute('width', '2'); r.setAttribute('height', h.toFixed(1)); r.setAttribute('rx', '1');
        wsvg.appendChild(r);
      }
    }
    function recompute() {
      clearTimeout(st.debounce);
      msg.textContent = raw ? '' : 'Decoding…';
      const id = ++st.reqId;
      st.debounce = setTimeout(async () => {
        const times = smoothingTimes();
        let env = null;
        try { env = await FM.audioEnvelope(layer, { band: st.band, gain: 1, attack: times.attack, release: times.release, floor: 0 }); } catch (e) { env = null; }
        if (id !== st.reqId || !root.parentNode) return;
        if (!env) { msg.textContent = 'This clip has no audio'; raw = null; drawGraph(); return; }
        msg.textContent = '';
        raw = env.values;
        drawGraph();
      }, 160);
    }
    if (desk) {
      FM.audioEnvelope(layer, { band: 'overall', gain: 1, attack: 0.005, release: 0.03, floor: 0 }).then(env => {
        if (!root.parentNode || !env) return;
        sound = env.values; drawSound();
      }, () => {});
    }
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => { drawGraph(); drawSound(); drawTax(); if (!desk && Math.abs(card.getBoundingClientRect().height - fitNeed) > 2) stageFit(); });
      ro.observe(plot); if (desk) ro.observe(wcard); else ro.observe(card);
    }
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!(FM._fullLook && FM._fullLook())) { closeSheet(root); return; }
      drawHead(false);
    };
    raf = requestAnimationFrame(frame);
    root._ar2Shut = () => {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      clearTimeout(st.debounce); st.reqId++;
      if (ro) ro.disconnect();
      window.removeEventListener('resize', reform);
      document.removeEventListener('keydown', menuKeys);
      if (menuUp() && FM.contextMenu && FM.contextMenu.hide) FM.contextMenu.hide();
      if (desk) { document.body.classList.remove('ar2-open'); if (FM.fxB4r && FM.fxB4r.off) FM.fxB4r.off(card); }
      else stageBack();
    };
    drawGraph();
    drawTax();
    recompute();
  }
  function svg(path) {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="' + path + '"/></svg>';
  }
  function fieldLabel(text) {
    const d = document.createElement('div');
    d.textContent = text;
    d.style.cssText = 'font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.4px;color:var(--text-faint);margin:0 0 6px;';
    return d;
  }
  function styleSelect(s) {
    s.style.cssText = 'width:100%;min-height:44px;background:var(--panel-2);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 10px;font-size:13px;margin-bottom:12px;-webkit-appearance:none;appearance:none;';
  }
  function numField(val, onInput) {
    const inp = document.createElement('input');
    inp.type = 'number'; inp.value = val;
    inp.style.cssText = 'flex:1;min-width:0;min-height:44px;background:var(--panel-2);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 10px;font-size:14px;text-align:center;';
    inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (!isNaN(v)) onInput(v); });
    return inp;
  }
  function slider(label, min, max, step, val, fmt, onInput, hint) {
    const row = document.createElement('div');
    row.style.cssText = 'margin-bottom:12px;';
    const top = document.createElement('div');
    top.style.cssText = 'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;';
    const lb = document.createElement('span'); lb.textContent = label; lb.style.cssText = 'font-size:12.5px;color:var(--text);';
    const vb = document.createElement('span'); vb.textContent = fmt(val); vb.style.cssText = 'font-size:12px;color:var(--accent);font-variant-numeric:tabular-nums;';
    top.appendChild(lb); top.appendChild(vb);
    row.appendChild(top);
    if (hint) lb.title = hint;
    const inp = document.createElement('input');
    inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = val;
    inp.style.cssText = 'width:100%;height:40px;accent-color:var(--accent);';
    inp.addEventListener('input', () => { const v = parseFloat(inp.value); vb.textContent = fmt(v); onInput(v); });
    row.appendChild(inp);
    return { row: row, input: inp };
  }
})(window.FM);
