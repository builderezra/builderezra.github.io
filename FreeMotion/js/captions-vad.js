window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const DEFAULTS = {
    frame: 0.025,
    hop: 0.010,
    minGap: 0.30,
    minCue: 0.35,
    maxCue: 6.0,
    pad: 0.08,
    absFloorDb: -60,
    enterRun: 3,
    chunkFrames: 1500,
    onProgress: null,
  };
  function yieldToUI() {
    return new Promise(resolve => {
      if (typeof MessageChannel === 'function') {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => { ch.port1.close(); resolve(); };
        ch.port2.postMessage(0);
      } else setTimeout(resolve, 0);
    });
  }
  function pct(sortedArr, p) {
    if (!sortedArr.length) return 0;
    const i = Math.max(0, Math.min(sortedArr.length - 1, Math.round(p * (sortedArr.length - 1))));
    return sortedArr[i];
  }
  function stdOf(arr, from, to) {
    let n = 0, sum = 0;
    for (let i = from; i < to; i++) { const v = arr[i]; if (isFinite(v)) { sum += v; n++; } }
    if (n < 2) return 0;
    const mean = sum / n;
    let acc = 0;
    for (let i = from; i < to; i++) { const v = arr[i]; if (isFinite(v)) { const d = v - mean; acc += d * d; } }
    return Math.sqrt(acc / n);
  }
  function channelsOf(buffer) {
    if (!buffer) return null;
    const rate = buffer.sampleRate;
    if (typeof buffer.getChannelData === 'function') {
      const n = buffer.numberOfChannels || 1, chans = [];
      for (let c = 0; c < n; c++) chans.push(buffer.getChannelData(c));
      return { rate: rate, chans: chans, length: buffer.length || chans[0].length };
    }
    if (buffer.data) return { rate: rate, chans: [buffer.data], length: buffer.data.length };
    return null;
  }
  FM.detectSpeech = async function (buffer, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const src = channelsOf(buffer);
    if (!src || !src.length) return { segments: [], stats: { reason: 'no audio' } };

    const rate = src.rate, chans = src.chans, nCh = chans.length, total = src.length;
    const N = Math.max(8, Math.round(o.frame * rate));
    const H = Math.max(1, Math.round(o.hop * rate));
    const nFrames = Math.max(0, Math.floor((total - N) / H) + 1);
    if (nFrames < 4) return { segments: [], stats: { reason: 'too short', frames: nFrames } };

    const db = new Float32Array(nFrames);
    const zcr = new Float32Array(nFrames);
    let maxBlockMs = 0;
    let f = 0;
    while (f < nFrames) {
      const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const stop = Math.min(nFrames, f + o.chunkFrames);
      for (; f < stop; f++) {
        const s0 = f * H, s1 = s0 + N;
        let sq = 0, cross = 0, prev = 0;
        for (let i = s0; i < s1; i++) {
          let v = 0;
          for (let c = 0; c < nCh; c++) v += chans[c][i];
          v /= nCh;
          sq += v * v;
          if (i > s0 && ((v >= 0) !== (prev >= 0))) cross++;
          prev = v;
        }
        const rms = Math.sqrt(sq / N);
        db[f] = 20 * Math.log10(rms + 1e-12);
        zcr[f] = cross / (N - 1);
      }
      const el = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      if (el > maxBlockMs) maxBlockMs = el;
      if (o.onProgress) { try { o.onProgress(f / nFrames); } catch (e) {} }
      if (f < nFrames) await yieldToUI();
    }
    const sorted = Float32Array.from(db).sort();
    const floorDb = pct(sorted, 0.10);
    const loudDb = pct(sorted, 0.95);
    const range = Math.max(0, loudDb - floorDb);
    let enterDb = floorDb + Math.max(6, Math.min(18, range * 0.45));
    let exitDb = floorDb + Math.max(3, (enterDb - floorDb) * 0.55);
    if (enterDb < o.absFloorDb) enterDb = o.absFloorDb;
    if (exitDb < o.absFloorDb - 6) exitDb = o.absFloorDb - 6;

    const minGapFrames = Math.max(1, Math.round(o.minGap / o.hop));
    const raw = [];
    let state = 0, run = 0, silRun = 0, segStartF = 0;
    for (let i = 0; i < nFrames; i++) {
      const above = db[i] > enterDb;
      if (!state) {
        if (above) { run++; if (run >= o.enterRun) { state = 1; segStartF = i - run + 1; silRun = 0; } }
        else run = 0;
      } else {
        if (db[i] < exitDb) {
          silRun++;
          if (silRun >= minGapFrames) { raw.push([segStartF, i - silRun + 1]); state = 0; run = 0; silRun = 0; }
        } else silRun = 0;
      }
    }
    if (state) raw.push([segStartF, nFrames]);

    let active = 0;
    for (const r of raw) active += (r[1] - r[0]);
    const activeFraction = nFrames ? active / nFrames : 0;
    const clipDbStd = stdOf(db, 0, nFrames), clipZcrStd = stdOf(zcr, 0, nFrames);
    const stats = {
      frames: nFrames, rate: rate, floorDb: +floorDb.toFixed(2), loudDb: +loudDb.toFixed(2),
      enterDb: +enterDb.toFixed(2), exitDb: +exitDb.toFixed(2),
      activeFraction: +activeFraction.toFixed(3), clipDbStd: +clipDbStd.toFixed(2),
      clipZcrStd: +clipZcrStd.toFixed(4), maxBlockMs: +maxBlockMs.toFixed(1), rejected: 0,
    };
    if (activeFraction > 0.98 && clipDbStd < 2 && clipZcrStd < 0.02) {
      stats.reason = 'steady sound (no speech-like modulation)';
      return { segments: [], stats: stats };
    }
    const kept = [];
    for (const r of raw) {
      const dStd = stdOf(db, r[0], r[1]), zStd = stdOf(zcr, r[0], r[1]);
      if ((r[1] - r[0]) >= minGapFrames && dStd < 0.8 && zStd < 0.015) { stats.rejected++; continue; }
      kept.push(r);
    }
    const dur = total / rate;
    let segs = kept.map(r => ({
      start: Math.max(0, r[0] * o.hop - o.pad),
      end: Math.min(dur, (r[1] - 1) * o.hop + o.frame + o.pad),
    }));
    const merged = [];
    for (const s of segs) {
      const last = merged[merged.length - 1];
      if (last && s.start <= last.end) { last.end = Math.max(last.end, s.end); } else merged.push(s);
    }
    segs = merged.filter(s => (s.end - s.start) >= o.minCue);
    const out = [];
    for (const s of segs) {
      const stack = [s];
      while (stack.length) {
        const cur = stack.shift();
        if (cur.end - cur.start <= o.maxCue) { out.push(cur); continue; }
        const a = Math.round(cur.start / o.hop), b = Math.round(cur.end / o.hop);
        const guard = Math.round(o.minCue / o.hop);
        let best = -1, bestDb = Infinity;
        for (let i = a + guard; i < b - guard; i++) if (db[i] < bestDb) { bestDb = db[i]; best = i; }
        if (best < 0) { out.push(cur); continue; }
        const cut = best * o.hop;
        stack.unshift({ start: cut, end: cur.end });
        out.push({ start: cur.start, end: cut });
      }
    }
    out.sort((a, b) => a.start - b.start);
    stats.segments = out.length;
    return { segments: out.map(s => ({ start: +s.start.toFixed(3), end: +s.end.toFixed(3) })), stats: stats };
  };

  FM.vadDefaults = function () { return Object.assign({}, DEFAULTS); };
})(window.FM);
