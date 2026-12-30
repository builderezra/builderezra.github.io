window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const N = 1024, H = 256, BINS = N / 2 + 1;
  const OLA = 1.5;
  const DEFAULTS = Object.freeze({ amount: 0.6, reduction: 12, sensitivity: 0.5, keepVoice: true });
  const KNEE_DB = 6;
  const VOICE_LO = 80, VOICE_HI = 8000;
  const VOICE_CAP_DB = 6;
  const ATTACK_S = 0.005, RELEASE_S = 0.06;
  const SPEECH_PAD_S = 0.05;
  const MIN_PROFILE = 16;
  const MAX_PROFILE = 400;
  const KEEP_FRACTION = 0.75;
  const QUIET_FRACTION = 0.1;
  const MAX_SECS = 300;
  const PREVIEW_SECS = 10, WARMUP_S = 0.5;
  const CHUNK = 128;
  const WIN = new Float64Array(N), REV = new Uint16Array(N), COS = new Float64Array(N / 2), SIN = new Float64Array(N / 2);
  (function () {
    for (let i = 0; i < N; i++) WIN[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const bits = Math.round(Math.log2(N));
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); REV[i] = r; }
    for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); }
  })();
  function fft(re, im, inv) {
    for (let i = 0; i < N; i++) {
      const j = REV[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let start = 0; start < N; start += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = COS[k], wi = inv ? SIN[k] : -SIN[k];
          const a = start + j, b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }
  function slotFor(pairs) {
    return { re: pairs.map(() => new Float64Array(N)), im: pairs.map(() => new Float64Array(N)), p5: new Float64Array(BINS) };
  }
  function analyse(chans, pairs, len, s, slot, scratch) {
    scratch.fill(0);
    for (let q = 0; q < pairs.length; q++) {
      const re = slot.re[q], im = slot.im[q], a = chans[pairs[q][0]], b = pairs[q][1] >= 0 ? chans[pairs[q][1]] : null;
      for (let i = 0; i < N; i++) {
        const n = s + i;
        if (n >= 0 && n < len) { re[i] = a[n] * WIN[i]; im[i] = b ? b[n] * WIN[i] : 0; }
        else { re[i] = 0; im[i] = 0; }
      }
      fft(re, im, false);
      if (b) {
        for (let k = 0; k < BINS; k++) {
          const kn = (N - k) & (N - 1);
          const xr = re[k] + re[kn], xi = im[k] - im[kn], yr = im[k] + im[kn], yi = re[kn] - re[k];
          scratch[k] += 0.25 * (xr * xr + xi * xi + yr * yr + yi * yi);
        }
      } else {
        for (let k = 0; k < BINS; k++) scratch[k] += re[k] * re[k] + im[k] * im[k];
      }
    }
    const nch = pairs.reduce((n, p) => n + (p[1] >= 0 ? 2 : 1), 0);
    for (let k = 0; k < BINS; k++) {
      let sum = 0, m = 0;
      for (let d = -2; d <= 2; d++) { const kk = k + d; if (kk >= 0 && kk < BINS) { sum += scratch[kk]; m++; } }
      slot.p5[k] = sum / m / nch;
    }
  }
  function num(v, lo, hi, d) { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
  function settle(o) {
    o = o || {};
    return {
      amount: num(o.amount, 0, 1, DEFAULTS.amount),
      reduction: num(o.reduction, 0, 30, DEFAULTS.reduction),
      sensitivity: num(o.sensitivity, 0, 1, DEFAULTS.sensitivity),
      keepVoice: o.keepVoice == null ? DEFAULTS.keepVoice : !!o.keepVoice,
    };
  }
  function makeBuffer(nch, len, sr) {
    len = Math.max(1, len | 0);
    try { if (typeof AudioBuffer === 'function') return new AudioBuffer({ numberOfChannels: nch, length: len, sampleRate: sr }); } catch (e) { }
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (OAC) { try { return new OAC(nch, len, sr).createBuffer(nch, len, sr); } catch (e) { } }
    if (FM.audioCtx) return FM.audioCtx().createBuffer(nch, len, sr);
    throw new Error('this browser cannot make an audio buffer');
  }
  function abortError() { const e = new Error('Stopped'); e.name = 'AbortError'; return e; }
  function aborted(signal) { return !!(signal && signal.aborted); }
  function yieldUI() {
    return new Promise(resolve => {
      if (typeof MessageChannel === 'function') {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => { ch.port1.close(); resolve(); };
        ch.port2.postMessage(0);
      } else setTimeout(resolve, 0);
    });
  }
  function speechSamples(speech, sr, len) {
    if (!speech || !Array.isArray(speech.segments)) return null;
    const raw = [];
    speech.segments.forEach(s => {
      if (!s) return;
      const a = Math.max(0, Math.round(+s.start * sr)), b = Math.min(len, Math.round(+s.end * sr));
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) raw.push([a, b]);
    });
    raw.sort((x, y) => x[0] - y[0]);
    const out = [];
    raw.forEach(r => { const l = out[out.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push(r.slice()); });
    return out;
  }
  async function detect(buffer) {
    try {
      const r = FM.detectSpeech ? await FM.detectSpeech(buffer) : null;
      return r && Array.isArray(r.segments) ? r : null;
    } catch (e) { return null; }
  }
  function buildProfile(chans, pairs, nch, len, sr, segs) {
    const starts = [];
    for (let s = 0, last = Math.max(0, len - N); s <= last; s += N / 2) starts.push(s);
    const energy = s => {
      let e = 0;
      for (let c = 0; c < nch; c++) { const d = chans[c]; for (let i = s, z = Math.min(len, s + N); i < z; i++) e += d[i] * d[i]; }
      return e;
    };
    let from = segs === null ? 'quietest' : (segs.length ? 'pauses' : 'no-speech');
    let pool = [], keep = KEEP_FRACTION;
    if (segs !== null) {
      const pad = Math.round(SPEECH_PAD_S * sr);
      let p = 0;
      for (const s of starts) {
        const a = s - pad, b = s + N + pad;
        while (p < segs.length && segs[p][1] <= a) p++;
        if (!(p < segs.length && segs[p][0] < b)) pool.push(s);
      }
    }
    if (pool.length < MIN_PROFILE) { pool = starts; keep = QUIET_FRACTION; from = 'quietest'; }
    const ranked = pool.map(s => [energy(s), s]).sort((x, y) => x[0] - y[0]);
    const n = Math.min(ranked.length, Math.max(Math.min(MIN_PROFILE, ranked.length), Math.ceil(ranked.length * keep)));
    const chosen = ranked.slice(0, n);
    const use = chosen.length <= MAX_PROFILE ? chosen
      : Array.from({ length: MAX_PROFILE }, (_, i) => chosen[Math.floor(i * chosen.length / MAX_PROFILE)]);
    const slot = slotFor(pairs), scratch = new Float64Array(BINS), power = new Float64Array(BINS);
    for (const pick of use) {
      analyse(chans, pairs, len, pick[1], slot, scratch);
      for (let k = 0; k < BINS; k++) power[k] += slot.p5[k];
    }
    for (let k = 0; k < BINS; k++) power[k] /= Math.max(1, use.length);
    return { power: power, from: from, frames: use.length };
  }
  FM.reduceNoiseBuffer = async function (input, options) {
    if (!input || !(input.length > 0) || typeof input.getChannelData !== 'function') throw new Error('This clip has no audio to clean');
    options = options || {};
    const o = settle(options);
    const info = options.info && typeof options.info === 'object' ? options.info : {};
    const signal = options.signal, onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const listenRemoved = !!options.listenRemoved;
    const sr = input.sampleRate, nch = Math.max(1, input.numberOfChannels | 0), len = input.length;
    const rg = Array.isArray(options.range) ? options.range : [0, len];
    const r0 = Math.max(0, Math.min(len, Math.floor(+rg[0] || 0)));
    const r1 = Math.max(r0, Math.min(len, Math.floor(rg[1] == null ? len : +rg[1])));
    const out = makeBuffer(nch, r1 - r0, sr);
    const chans = [], outCh = [];
    for (let c = 0; c < nch; c++) { chans.push(input.getChannelData(c)); outCh.push(out.getChannelData(c)); }
    if (aborted(signal)) throw abortError();
    if (!(o.reduction > 0) || !(o.amount > 0) || r1 <= r0) {
      if (!listenRemoved) for (let c = 0; c < nch; c++) outCh[c].set(chans[c].subarray(r0, r1));
      info.profileFrom = 'none'; info.profileFrames = 0; info.untouched = true;
      if (onProgress) onProgress(1);
      return out;
    }
    const speech = ('speech' in options) ? options.speech : await detect(input);
    if (aborted(signal)) throw abortError();
    const segs = speechSamples(speech, sr, len);
    const pairs = [];
    for (let c = 0; c < nch; c += 2) pairs.push([c, c + 1 < nch ? c + 1 : -1]);
    const prof = buildProfile(chans, pairs, nch, len, sr, segs);
    info.profileFrom = prof.from; info.profileFrames = prof.frames; info.untouched = false;
    info.speechSegments = segs ? segs.length : null;

    const R = o.reduction, cap = Math.min(R, VOICE_CAP_DB), amt = o.amount;
    const thr = Math.pow(10, (3 + 12 * o.sensitivity) / 10);
    const ref = new Float64Array(BINS);
    for (let k = 0; k < BINS; k++) ref[k] = prof.power[k] * thr;
    const kLo = Math.max(0, Math.ceil(VOICE_LO * N / sr)), kHi = Math.min(N / 2, Math.floor(VOICE_HI * N / sr));
    const aA = 1 - Math.exp(-H / (sr * ATTACK_S)), aR = 1 - Math.exp(-H / (sr * RELEASE_S));
    const floorLin = Math.pow(10, -amt * R / 20);
    const gS = new Float64Array(BINS), lin = new Float64Array(BINS), scratch = new Float64Array(BINS);
    const acc = chans.map(() => new Float64Array(N));
    const ring = [slotFor(pairs), slotFor(pairs), slotFor(pairs)];
    const g0 = r0 > 0 ? Math.max(0, Math.floor((r0 - Math.round(WARMUP_S * sr)) / H) * H) : 0;
    const sStart = g0 - (N - H);
    const count = Math.floor((r1 - 1 - sStart) / H) + 1;
    const scale = 1 / (N * OLA);
    let sp = 0, first = true;
    const talking = n => {
      if (!segs) return false;
      while (sp < segs.length && segs[sp][1] <= n) sp++;
      return sp < segs.length && segs[sp][0] <= n;
    };
    for (let j = 0; j <= count; j++) {
      if (j < count) analyse(chans, pairs, len, sStart + j * H, ring[j % 3], scratch);
      const t = j - 1;
      if (t < 0) continue;
      const cur = ring[t % 3], prev = t > 0 ? ring[(t - 1) % 3] : null, next = t + 1 < count ? ring[(t + 1) % 3] : null;
      const s = sStart + t * H;
      const protect = o.keepVoice && talking(s + N / 2);
      for (let k = 0; k < BINS; k++) {
        let d = cur.p5[k], m = 1;
        if (prev) { d += prev.p5[k]; m++; }
        if (next) { d += next.p5[k]; m++; }
        d /= m;
        let gt = 0;
        if (ref[k] > 0) {
          const db = 10 * Math.log10(d / ref[k] + 1e-30);
          gt = db >= 0 ? 0 : (db <= -KNEE_DB ? -R : R * db / KNEE_DB);
        }
        if (protect && k >= kLo && k <= kHi && gt < -cap) gt = -cap;
        if (first) gS[k] = gt;
        else { const g0 = gS[k]; gS[k] = g0 + (gt - g0) * (gt > g0 ? aA : aR); }
      }
      first = false;
      for (let k = 0; k < BINS; k++) {
        const g = 0.25 * gS[k > 0 ? k - 1 : k] + 0.5 * gS[k] + 0.25 * gS[k < BINS - 1 ? k + 1 : k];
        lin[k] = g === 0 ? 1 : (g === -R ? floorLin : Math.pow(10, amt * g / 20));
      }
      for (let q = 0; q < pairs.length; q++) {
        const re = cur.re[q], im = cur.im[q];
        re[0] *= lin[0]; im[0] *= lin[0];
        re[N / 2] *= lin[N / 2]; im[N / 2] *= lin[N / 2];
        for (let k = 1; k < N / 2; k++) { const g = lin[k]; re[k] *= g; im[k] *= g; re[N - k] *= g; im[N - k] *= g; }
        fft(re, im, true);
        const A = acc[pairs[q][0]], B = pairs[q][1] >= 0 ? acc[pairs[q][1]] : null;
        for (let i = 0; i < N; i++) { const w = WIN[i] * scale; A[i] += re[i] * w; if (B) B[i] += im[i] * w; }
      }
      for (let c = 0; c < nch; c++) {
        const A = acc[c], src = chans[c], dst = outCh[c];
        for (let i = 0; i < H; i++) {
          const n = s + i;
          if (n >= r0 && n < r1) dst[n - r0] = listenRemoved ? src[n] - A[i] : A[i];
        }
        A.copyWithin(0, H);
        A.fill(0, N - H);
      }
      if (t % CHUNK === CHUNK - 1 || t === count - 1) {
        if (onProgress) onProgress((t + 1) / count);
        if (t < count - 1) {
          if (aborted(signal)) throw abortError();
          await yieldUI();
          if (aborted(signal)) throw abortError();
        }
      }
    }
    return out;
  };
  function isTwin(l) { return !!(l && l.karaokeOf && l.twinKind === 'denoise'); }
  function twinOf(layer) {
    if (!layer || !FM.scene || !Array.isArray(FM.scene.layers)) return null;
    return FM.scene.layers.find(l => isTwin(l) && l.karaokeOf === layer.id) || null;
  }
  function sourceOf(layer) { return isTwin(layer) ? (FM.layerById ? FM.layerById(FM.scene, layer.karaokeOf) : null) : layer; }
  function state(layer) {
    if (!layer) return 'off';
    if (isTwin(layer)) return 'twin';
    if (twinOf(layer)) return 'on';
    if (layer.karaokeOf || (FM.karaokeTwinOf && FM.karaokeTwinOf(layer))) return 'blocked';
    return 'off';
  }

  const settingsBy = new Map();
  const openBy = new Set();
  const listeners = new Set();
  let job = null;
  let preview = null;
  function notify() {
    listeners.forEach(fn => { let keep = false; try { keep = fn() !== false; } catch (e) { keep = false; } if (!keep) listeners.delete(fn); });
  }
  function settingsFor(layer) {
    const id = layer && layer.id;
    if (!settingsBy.has(id)) settingsBy.set(id, Object.assign({}, DEFAULTS));
    return settingsBy.get(id);
  }
  function speechFor(rec, buffer) {
    const file = rec ? rec.file : undefined;
    if (rec && rec._nrSpeech && rec._nrSpeech.file === file) return Promise.resolve(rec._nrSpeech.result);
    if (rec && rec._nrSpeechP && rec._nrSpeechP.file === file) return rec._nrSpeechP.p;
    const p = detect(buffer);
    if (!rec) return p;
    const entry = { file: file, p: p };
    rec._nrSpeechP = entry;
    p.then(r => {
      if (rec._nrSpeechP === entry) rec._nrSpeechP = null;
      if (r && rec.file === file) rec._nrSpeech = { file: file, result: r };
    });
    return p;
  }

  async function decodedOf(layer) {
    if (FM.layerAudioBuffer) return FM.layerAudioBuffer(layer);
    const m = layer && FM.media && FM.media.get(layer.id);
    if (!m) return null;
    if (m.audioBuffer !== undefined) return m.audioBuffer || null;
    return m.file && FM.decodeAudio ? ((await FM.decodeAudio(m.file)) || null) : null;
  }
  function safeName(s) { return String(s || 'audio').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'audio'; }
  function say(msg, ms, onTap) { if (FM.toast) FM.toast(msg, ms, onTap); }
  function clock(n) { n = Math.round(n); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); }

  function restore(layer) {
    if (!layer || !FM.scene) return false;
    const srcId = isTwin(layer) ? layer.karaokeOf : layer.id;
    const twins = FM.scene.layers.filter(l => isTwin(l) && l.karaokeOf === srcId);
    if (!twins.length) return false;
    stopPreview();
    const wasMuted = !!twins[0].twinSourceWasMuted;
    if (FM.history && FM.history.mute) FM.history.mute();
    try { twins.forEach(t => { if (FM.deleteLayer) FM.deleteLayer(t.id); }); }
    finally { if (FM.history && FM.history.unmute) FM.history.unmute(); }
    const src = FM.layerById ? FM.layerById(FM.scene, srcId) : null;
    if (src) { src.muted = wasMuted; FM.scene.selectedId = src.id; FM.scene.selectedIds = [src.id]; }
    if (FM.refreshAll) FM.refreshAll();
    if (FM.history) FM.history.commit();
    say('Original sound back');
    return true;
  }

  async function apply(layer, settings) {
    if (!layer || !FM.scene) return false;
    const st = state(layer);
    if (st === 'on' || st === 'twin') return restore(layer);
    if (st === 'blocked') { say('Turn Remove vocals off first. A clip can have Remove vocals or Reduce noise, not both', 4000); return false; }
    if (job) { say('Still reducing noise on another clip. Wait for it, or tap the message to stop it', 3000); return false; }
    const m = FM.media && FM.media.get(layer.id);
    if (!m) { say('This clip has no audio'); return false; }
    if (m.duration > MAX_SECS) { say('Reduce noise works on files up to ' + clock(MAX_SECS) + ' long. This one is ' + clock(m.duration), 4500); return false; }
    stopPreview();
    const opts = settle(settings);
    const controller = typeof AbortController === 'function' ? new AbortController()
      : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
    const me = job = { layerId: layer.id, progress: 0, controller: controller };
    notify();
    const pressedIn = FM.startedIn ? FM.startedIn() : null;
    const left = () => !!FM.stillIn && !FM.stillIn(pressedIn);
    let shown = -1;
    const stop = () => { controller.abort(); };
    const progress = f => {
      me.progress = f;
      const pct = Math.floor(f * 100);
      if (pct !== shown) { shown = pct; say('Reducing noise… ' + pct + '%. Tap to stop', 0, stop); notify(); }
    };
    FM._rendering = (FM._rendering || 0) + 1;
    try {
      say('Reducing noise… Tap to stop', 0, stop);
      const ab = await decodedOf(layer);
      if (controller.signal.aborted) throw abortError();
      if (!ab) { say('This clip has no audio'); return false; }
      if (ab.duration > MAX_SECS) { say('Reduce noise works on files up to ' + clock(MAX_SECS) + ' long. This one is ' + clock(ab.duration), 4500); return false; }
      const speech = await speechFor(m, ab);
      const info = {};
      const cleaned = await FM.reduceNoiseBuffer(ab, Object.assign({}, opts, { speech: speech, signal: controller.signal, onProgress: progress, info: info }));
      const file = new File([FM.audioBufferToWav(cleaned)], safeName(layer.name) + ' (noise reduced).wav', { type: 'audio/wav' });
      let rec = null;
      try { rec = await FM.loadVideoFile(file); } catch (e) { rec = null; }
      if (!rec) { say('Could not add the cleaned sound', 4000); return false; }
      const drop = msg => { if (FM.letGoMedia) FM.letGoMedia(rec); say(msg, 4500); return false; };
      if (left()) return drop('Not added. You switched projects while the noise was being reduced');
      const src = FM.layerById ? FM.layerById(FM.scene, layer.id) : layer;
      if (!src) return drop('Not added. The clip was deleted while its noise was being reduced');
      if (state(src) !== 'off') return drop('Not added. The clip changed while its noise was being reduced');
      if (FM.history && FM.history.mute) FM.history.mute();
      let nl = null;
      try { FM.addMediaLayer(rec); nl = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; }
      finally { if (FM.history && FM.history.unmute) FM.history.unmute(); }
      if (!nl || nl === src || (FM.media && FM.media.get(nl.id) !== rec)) { if (FM.refreshAll) FM.refreshAll(); return drop('Could not add the cleaned sound'); }
      nl.name = (src.name || 'Audio') + ' (noise reduced)';
      nl.karaokeOf = src.id;
      nl.twinKind = 'denoise';
      nl.denoise = { amount: opts.amount, reduction: opts.reduction, sensitivity: opts.sensitivity, keepVoice: opts.keepVoice };
      nl.twinSourceWasMuted = !!src.muted;
      nl.start = src.start; nl.duration = src.duration;
      nl.trimStart = src.trimStart || 0;
      nl.reversed = !!src.reversed;
      nl.speed = FM.isAnimated && FM.isAnimated(src.speed) ? JSON.parse(JSON.stringify(src.speed)) : (src.speed == null ? 1 : src.speed);
      nl.volume = FM.isAnimated && FM.isAnimated(src.volume) ? JSON.parse(JSON.stringify(src.volume)) : (src.volume == null ? 1 : src.volume);
      if (FM.spine && FM.spine.keysToo) FM.spine.keysToo(src, nl);
      nl.fadeIn = src.fadeIn || 0;
      nl.fadeOut = src.fadeOut || 0;
      if (src.fadeInLead != null) nl.fadeInLead = src.fadeInLead;
      if (src.fadeOutTail != null) nl.fadeOutTail = src.fadeOutTail;
      if (Array.isArray(src.audioFx) && src.audioFx.length) nl.audioFx = JSON.parse(JSON.stringify(src.audioFx, FM.jsonReplacer));
      nl.muted = !!src.muted;
      if (src.visible === false) nl.visible = false;
      if (nl.transform) nl.transform.opacity = 0;
      src.muted = true;
      FM.scene.selectedId = src.id; FM.scene.selectedIds = [src.id];
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.commit();
      if (FM.hideToast) FM.hideToast();
      say(info.profileFrom === 'no-speech' ? 'No voice found, so the whole clip was treated as noise. Press Restore original audio if that took too much'
        : info.profileFrom === 'quietest' ? 'No clear pauses between words, so the noise was learned from the quietest moments. Restore original audio undoes it'
        : 'Noise reduced. Restore original audio puts it back', 4500);
      return true;
    } catch (e) {
      if (FM.hideToast) FM.hideToast();
      if (e && e.name === 'AbortError') say('Stopped. Nothing was changed');
      else say('Could not reduce the noise: ' + (e && e.message || e), 4500);
      return false;
    } finally {
      FM._rendering = Math.max(0, (FM._rendering || 1) - 1);
      if (job === me) job = null;
      notify();
    }
  }

  function toggle(layer, settings) {
    const st = state(layer);
    return (st === 'on' || st === 'twin') ? Promise.resolve(restore(layer)) : apply(layer, settings);
  }
  function cancel() { if (job) job.controller.abort(); }
  function fileSecondsAtPlayhead(layer) {
    const dur = layer.duration || 0, into = Math.max(0, Math.min(dur, (FM.time || 0) - (layer.start || 0)));
    const adv = x => { try { return FM.layerSourceAdvance ? FM.layerSourceAdvance(layer, x) : x; } catch (e) { return x; } };
    const trim = layer.trimStart || 0;
    const t = layer.reversed ? trim + adv(dur) - adv(into) : trim + adv(into);
    return Number.isFinite(t) ? t : trim;
  }
  async function previewRemoved(layer, settings) {
    const src = sourceOf(layer);
    if (!src) return;
    if (preview) { stopPreview(); return; }
    if (job) { say('Wait for the noise reduction to finish', 2500); return; }
    const ctx = FM.audioCtx ? FM.audioCtx() : null;
    if (!ctx) throw new Error('sound is not available here');
    const me = preview = { layerId: src.id, node: null };
    notify();
    try {
      const ab = await decodedOf(src);
      if (preview !== me) return;
      if (!ab) { say('This clip has no audio'); return; }
      const speech = await speechFor(FM.media && FM.media.get(src.id), ab);
      if (preview !== me) return;
      const want = Math.round(PREVIEW_SECS * ab.sampleRate);
      let from = Math.max(0, Math.min(ab.length - 1, Math.round(fileSecondsAtPlayhead(src) * ab.sampleRate)));
      if (ab.length - from < want) from = Math.max(0, ab.length - want);
      const removed = await FM.reduceNoiseBuffer(ab, Object.assign({}, settle(settings), { speech: speech, listenRemoved: true, range: [from, from + want] }));
      if (preview !== me) return;
      const node = ctx.createBufferSource();
      node.buffer = removed;
      node.connect(ctx.destination);
      node.onended = () => { if (preview === me) { preview = null; notify(); } };
      me.node = node;
      node.start();
      notify();
    } catch (e) {
      if (preview === me) { preview = null; notify(); }
      throw e;
    }
  }
  function stopPreview() {
    const p = preview;
    preview = null;
    if (p && p.node) { try { p.node.stop(); } catch (e) { } }
    if (p) notify();
  }
  function previewing(layer) { const s = layer ? sourceOf(layer) : null; return !!(preview && (!layer || (s && preview.layerId === s.id))); }

  FM.noiseReduction = {
    defaults: () => Object.assign({}, DEFAULTS),
    settle: settle,
    state: state,
    twinOf: twinOf,
    isTwin: isTwin,
    sourceOf: sourceOf,
    settingsFor: settingsFor,
    isOpen: layer => !!(layer && openBy.has(layer.id)),
    setOpen: (layer, on) => { if (layer) { if (on) openBy.add(layer.id); else openBy.delete(layer.id); } },
    speechFor: speechFor,
    apply: apply,
    restore: restore,
    toggle: toggle,
    cancel: cancel,
    job: () => job,
    preview: previewRemoved,
    stopPreview: stopPreview,
    previewing: previewing,
    listen: fn => { if (typeof fn === 'function') listeners.add(fn); },
    MAX_SECS: MAX_SECS,
    VOICE_CAP_DB: VOICE_CAP_DB,
  };
})(window.FM);
