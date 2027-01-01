window.FM = window.FM || {};
(function (FM) {
  'use strict';
  FM.exportFitRect = function (pw, ph, ow, oh) {
    pw = Math.max(1, pw || 1); ph = Math.max(1, ph || 1);
    ow = Math.max(1, ow || 1); oh = Math.max(1, oh || 1);
    const k = Math.min(ow / pw, oh / ph);
    const dw = pw * k, dh = ph * k;
    return {
      dx: (ow - dw) / 2, dy: (oh - dh) / 2, dw: dw, dh: dh,
      letterboxed: Math.abs(dw - ow) > 0.5 || Math.abs(dh - oh) > 0.5,
    };
  };
  window.addEventListener('beforeunload', function (e) {
    if (!FM._exporting) return;
    e.preventDefault();
    e.returnValue = 'An export is still rendering. Leaving now loses it.';
    return e.returnValue;
  });

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function savesByShare() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  async function deliver(blob, name) {
    let file = null;
    try { file = new File([blob], name, { type: blob.type || 'video/mp4' }); } catch (e) {}
    if (file && savesByShare() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    download(blob, name);
    return 'downloaded';
  }
  const FOLD_BYTES = 4 << 20;
  function createMp4Sink(type, foldBytes) {
    const FOLD = foldBytes || FOLD_BYTES;
    const parts = [];
    let pending = [];
    let pendingBytes = 0;
    let length = 0;
    const patches = [];
    let peakPending = 0, patchesSeen = 0;
    function fold() {
      if (!pending.length) return;
      parts.push(new Blob(pending));
      pending = []; pendingBytes = 0;
    }
    function append(u8) {
      if (!u8.byteLength) return;
      pending.push(u8); pendingBytes += u8.byteLength; length += u8.byteLength;
      if (pendingBytes > peakPending) peakPending = pendingBytes;
      if (pendingBytes >= FOLD) fold();
    }

    return {
      onData(data, position) {
        const u8 = data.slice();
        if (position === length) { append(u8); return; }
        if (position > length) { append(new Uint8Array(position - length)); append(u8); return; }
        const end = position + u8.byteLength;
        if (end <= length) { patches.push({ pos: position, data: u8 }); patchesSeen++; return; }
        patches.push({ pos: position, data: u8.subarray(0, length - position) }); patchesSeen++;
        append(u8.subarray(length - position));
      },
      finish() {
        fold();
        let blob = new Blob(parts, { type: type });
        parts.length = 0;
        for (const p of patches) {
          const end = p.pos + p.data.byteLength;
          blob = new Blob([blob.slice(0, p.pos), p.data, blob.slice(Math.min(end, blob.size))], { type: type });
        }
        patches.length = 0;
        return blob;
      },
      get length() { return length; },
      get patchCount() { return patchesSeen; },
      get peakHeapBytes() { return peakPending; },
    };
  }
  FM._createMp4Sink = createMp4Sink;
  let _staleSeeks = [];
  const onceShown = (el, t, go) => { if (FM.whenShown) FM.whenShown(el, t, go); else go(); };
  function seekVideo(m, time, label) {
    return new Promise(res => {
      const el = m.el;
      if (!el || el.error || el.readyState === 0) { res(); return; }
      const target = FM.frameSeekTarget ? FM.frameSeekTarget(time, m.duration)
        : Math.min(Math.max(time, 0), Math.max(0, (m.duration || 0) - 0.001));
      if (Math.abs(el.currentTime - target) < 1e-4 && !el.seeking && el.readyState >= 2) { onceShown(el, target, res); return; }
      let done = false, netTimer = 0, landed = false;
      const finish = () => { if (done) return; done = true; clearTimeout(netTimer); el.removeEventListener('seeked', onSeeked); res(); };
      const onSeeked = () => { if (el.seeking || landed) return; landed = true; onceShown(el, target, finish); };
      el.addEventListener('seeked', onSeeked);
      try { el.currentTime = target; } catch (e) { finish(); }
      let was = leaves;
      const net = () => {
        if (leaves !== was) {
          was = leaves; landed = false;
          netTimer = setTimeout(net, 1500);
          try { el.currentTime = target; } catch (e) { finish(); }
          return;
        }
        _staleSeeks.push((label || 'a video layer') + ' at ' + target.toFixed(2) + 's');
        finish();
      };
      netTimer = setTimeout(net, 1500);
    });
  }
  FM._exportSeekVideo = seekVideo;

  function resetSeekWatch() { _staleSeeks = []; FM._lastStaleSeeks = null; }
  function reportSeekWatch() {
    FM._lastStaleSeeks = _staleSeeks.slice();
    if (!_staleSeeks.length) return;
    console.warn('[export] ' + _staleSeeks.length + ' frame(s) were rendered before the video reached the '
      + 'right position, so they repeat the frame before them:\n  · ' + _staleSeeks.join('\n  · '));
    if (FM.toast) FM.toast(_staleSeeks.length + ' frame' + (_staleSeeks.length === 1 ? '' : 's')
      + ' could not be read from the video in time and repeat the frame before (see the console)', 6000);
  }
  async function holdVideoElements(scene, onStatus) {
    const recs = [];
    scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (m && m.el && recs.indexOf(m) < 0) recs.push(m);
    });
    if (!FM.holdSeekLock || !recs.length) return function () {};
    const holds = recs.map(m => FM.holdSeekLock(m));
    const release = function () { holds.forEach(h => h.release()); };
    let got = false, said = false;
    const all = Promise.all(holds.map(h => h.ready)).then(() => { got = true; });
    while (!got) {
      if (FM._exportCancel) { release(); throw new Error('CANCELLED'); }
      await Promise.race([all, new Promise(r => setTimeout(r, 100))]);
      if (!got && !said && onStatus) { said = true; onStatus('Finishing the timeline thumbnails…'); }
    }
    return release;
  }
  let readers = [];
  const slowAt = (layer, t) => (FM.speedAt ? FM.speedAt(layer, t) : (layer.speed || 1)) < 1;
  function frameGrid(rec, fps) {
    const dur = rec.duration || 0, count = Math.max(1, Math.round(dur * fps));
    return { fps: fps, effFps: count / Math.max(1e-6, dur), count: count, frames: [], duration: dur, scaled: false };
  }
  function letGo(rec, keep) {
    const held = rec._exportFrames.frames;
    Object.keys(held).forEach(i => { if (keep && keep.has(+i)) return; try { held[i].close(); } catch (e) {} delete held[i]; });
  }
  function dropReaders() { readers.forEach(rec => { letGo(rec); rec._exportFrames = null; }); readers = []; }
  async function takeFrames(rec, wants) {
    const fc = rec._exportFrames, keep = new Set();
    wants.forEach(w => { const p = FM.frameCachePick(fc, w.local, w.blend); keep.add(p.a); if (p.b >= 0) keep.add(p.b); });
    letGo(rec, keep);
    for (const i of keep) {
      if (fc.frames[i]) continue;
      const at = i * fc.duration / fc.count;
      await seekVideo(rec, at, wants[0].name);
      try { fc.frames[i] = await createImageBitmap(rec.el); } catch (e) {}
      if (typeof FM._frameCacheTrace === 'function') { try { FM._frameCacheTrace(i, FM.frameSeekTarget(at, fc.duration), rec.el); } catch (e) {} }
    }
  }

  async function seekAllVideos(scene, t) {
    const ps = [], reads = new Map(readers.map(rec => [rec, []])), after = [];
    const ask = (layer, m, local, own) => {
      const name = layer.name || layer.type || layer.id, blend = !!(layer.frameBlend && slowAt(layer, t));
      if (!reads.has(m)) ps.push(seekVideo(m, local, name));
      else if (layer.reversed || blend) reads.get(m).push({ local: local, blend: blend, name: name });
      else after.push([m, own == null ? local : own, name]);
    };
    scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const local = FM.layerLocalTime(layer, t);
      if (local == null) return;
      const m = FM.media.get(layer.id);
      if (m) ask(layer, m, local);
    });
    if (FM.transitionSeeks) FM.transitionSeeks(scene, t).forEach(s => {
      const m = FM.media.get(s.layer.id);
      if (m) ask(s.layer, m, reads.has(m) ? FM.layerLocalTime(FM.transitionProxy(s.layer, FM.transitionAt(scene, t), t), t) : s.local, s.local);
    });
    reads.forEach((wants, m) => ps.push(takeFrames(m, wants).then(() => Promise.all(after.filter(a => a[0] === m).map(a => seekVideo(a[0], a[1], a[2]))))));
    await Promise.all(ps);
  }
  function clipGeom(ab, layer) {
    const sr = ab.sampleRate;
    const startSample = Math.floor(layer.trimStart * sr);
    const availSec = Math.max(0, ab.duration - layer.trimStart);
    if (FM.isAnimated && FM.isAnimated(layer.speed)) {
      return { sr: sr, startSample: startSample, availSec: availSec, ramped: true,
               totalAdv: FM.layerSourceAdvance(layer, layer.duration),
               lenSamples: Math.max(1, Math.floor(layer.duration * sr)) };
    }
    const sp = FM.speedAt(layer, layer.start);
    const lenSec = layer.reversed ? layer.duration : Math.min(layer.duration, availSec / sp);
    return { sr: sr, startSample: startSample, availSec: availSec, ramped: false, sp: sp,
             lenSamples: Math.max(1, Math.floor(lenSec * sr)) };
  }
  function makeClipBuffer(oac, ab, layer, g, k0, k1) {
    g = g || clipGeom(ab, layer);
    const sr = g.sr, startSample = g.startSample, availSec = g.availSec, lenSamples = g.lenSamples;
    const a0 = Math.max(0, Math.min(lenSamples - 1, k0 || 0));
    const a1 = Math.max(a0 + 1, Math.min(lenSamples, k1 == null ? lenSamples : k1));
    const out = oac.createBuffer(ab.numberOfChannels, a1 - a0, sr);
    if (g.ramped) {
      const totalAdv = g.totalAdv;
      for (let ch = 0; ch < ab.numberOfChannels; ch++) {
        const src = ab.getChannelData(ch);
        const dst = out.getChannelData(ch);
        for (let i = a0; i < a1; i++) {
          const adv = FM.layerSourceAdvance(layer, i / sr);
          const posSec = layer.reversed ? (totalAdv - adv) : adv;
          if (posSec < 0 || posSec > availSec) continue;
          const pos = startSample + posSec * sr;
          const i0 = Math.floor(pos), frac = pos - i0;
          const a = src[i0] || 0, b = src[i0 + 1] || 0;
          dst[i - a0] = a + (b - a) * frac;
        }
      }
      return out;
    }
    const sp = g.sp;
    for (let ch = 0; ch < ab.numberOfChannels; ch++) {
      const src = ab.getChannelData(ch);
      const dst = out.getChannelData(ch);
      for (let i = a0; i < a1; i++) {
        const pos = FM.srcSampleAt(startSample, i, lenSamples, sp, layer.reversed);
        const i0 = Math.floor(pos), frac = pos - i0;
        const a = src[i0] || 0, b = src[i0 + 1] || 0;
        dst[i - a0] = a + (b - a) * frac;
      }
    }
    return out;
  }
  FM.srcSampleAt = function (startSample, i, lenSamples, speed, reversed) {
    return reversed ? (startSample + (lenSamples - 1 - i) * speed) : (startSample + i * speed);
  };
  function noteLine(el, key, text) {
    if (!text) return;
    const r = el._fmNoteKeys;
    const lines = (r && r.text === el.textContent) ? r.lines.slice()
      : (el.textContent ? el.textContent.split('\n').filter(Boolean) : []).map(function (t) { return { key: t, text: t }; });
    let at = -1;
    lines.forEach(function (l, i) { if (at < 0 && l.key === key) at = i; });
    if (at < 0) lines.push({ key: key, text: text }); else lines[at] = { key: key, text: text };
    el.textContent = lines.map(function (l) { return l.text; }).join('\n');
    el._fmNoteKeys = { text: el.textContent, lines: lines };
  }
  function exportSay(msg, key) {
    try {
      const el = document.getElementById('export-note');
      if (!el) return;
      noteLine(el, key || msg, msg);
      el.classList.remove('hidden');
      el.classList.add('export-note-warn');
    } catch (e) {}
  }
  FM._exportSay = exportSay;
  function exportInfo(msg, key) {
    try {
      const el = document.getElementById('export-note');
      if (!el || !msg) return;
      noteLine(el, key || msg, msg);
      el.classList.remove('hidden');
    } catch (e) {}
  }
  FM._exportInfo = exportInfo;
  function limitMix(buf, ceiling) {
    const n = buf.length, nc = buf.numberOfChannels, sr = buf.sampleRate || 48000;
    const ch = []; for (let c = 0; c < nc; c++) ch.push(buf.getChannelData(c));
    const A = Math.max(1, Math.round(0.005 * sr)), fall = 1 / A;
    const rise = 1 / Math.max(1, Math.round(0.25 * sr));
    const B = Math.max(A * 8, 1 << 15);
    const g = new Float32Array(B + A);
    let rel = 1, low = 1, out = 0;
    for (let b0 = 0; b0 < n; b0 += B) {
      const b1 = Math.min(n, b0 + B), e = Math.min(n, b1 + A), len = e - b0;
      let r = rel;
      for (let i = 0; i < len; i++) {
        let a = 0; for (let c = 0; c < nc; c++) { const v = ch[c][b0 + i]; const x = v < 0 ? -v : v; if (x > a) a = x; }
        const need = a > ceiling ? ceiling / a : 1;
        r = Math.min(need, r + rise);
        g[i] = r;
        if (b0 + i === b1 - 1) rel = r;
      }
      for (let i = len - 2; i >= 0; i--) { const v = g[i + 1] + fall; if (v < g[i]) g[i] = v; }
      for (let i = 0; i < b1 - b0; i++) {
        const k = g[i];
        if (k < low) low = k;
        for (let c = 0; c < nc; c++) {
          const d = ch[c]; const y = k < 1 ? (d[b0 + i] *= k) : d[b0 + i];
          const ay = y < 0 ? -y : y; if (ay > out) out = ay;
        }
      }
    }
    return { low: low, peak: out };
  }
  FM._limitMix = limitMix;
  const FINE_POINTER = () => !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  async function mixAudioOf(m, rate, deviceRate, ours) {
    const have = m.audioBuffer;
    if (have === null) return null;
    if (have && have.sampleRate === rate) return have;
    const c = m._mixAudio;
    if (c && c.rate === rate && c.file === m.file) return c.buf || have || null;
    const all = m.file.size > FM.media.WAVE_MAX_BYTES && FINE_POINTER() ? { whole: true } : null;
    if (have === undefined && deviceRate() === rate) {
      m.audioBuffer = await (all ? FM.decodeAudio(m.file, all) : FM.decodeAudio(m.file));
      if (m.audioBuffer) ours.push({ m: m, buf: m.audioBuffer });
      if (!m.audioBuffer || m.audioBuffer.sampleRate === rate) return m.audioBuffer;
    }
    let buf = null;
    try { buf = (await FM.decodeAudio(m.file, Object.assign({ rate: rate }, all))) || null; }
    catch (e) { if (!m.audioBuffer) throw e; buf = null; }
    m._mixAudio = { rate: rate, file: m.file, buf: buf };
    if (buf) { ours.push({ m: m, buf: buf }); return buf; }
    if (m.audioBuffer === undefined) m.audioBuffer = null;
    return m.audioBuffer || null;
  }
  const PCM_KEPT = 24e6;
  function letPcmGo(ours) {
    const size = r => r.buf.length * r.buf.numberOfChannels * 4;
    let held = 0;
    ours.slice().sort((a, b) => size(a) - size(b)).forEach(r => {
      held += size(r);
      if (held <= PCM_KEPT) return;
      if (r.m.audioBuffer === r.buf) r.m.audioBuffer = undefined;
      if (r.m._mixAudio && r.m._mixAudio.buf === r.buf) r.m._mixAudio = null;
    });
  }
  async function buildAudioMix(scene, from, to, onStatus, ours) {
    if (!Array.isArray(ours)) { ours = []; try { return await buildAudioMix(scene, from, to, onStatus, ours); } finally { letPcmGo(ours); } }
    const P = scene.project;
    const sampleRate = 48000, channels = 2;
    from = from || 0; to = (to == null) ? P.duration : to;
    const dur = Math.max(0.01, to - from);
    const length = Math.ceil(dur * sampleRate);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return null;
    const back = mediaBack(scene, onStatus, () => FM._exporting && FM._exportCancel);
    if (back) await back;
    if (FM._exporting && FM._exportCancel) return null;
    const oac = new OAC(channels, length, sampleRate);
    const soloActive = scene.layers.some(l => l.solo);
    let any = false;
    const chains = [];
    let devRate = null;
    const deviceRate = () => {
      if (devRate === null) { try { devRate = FM.deviceAudioRate ? (+FM.deviceAudioRate() || 0) : 0; } catch (e) { devRate = 0; } }
      return devRate;
    };
    const dropped = [];
    const suppressed = [];
    const suppressedHere = [];
    const nameOf = l => l.name || l.type || l.id;
    const couldSound = r => !!r && (!!r.audioBuffer || (!!r.file && r.kind !== 'image' && !/^image\//i.test(r.file.type || '')));
    const wholeProject = (from <= 0.001) && (to >= (P.duration || 0) - 0.001);
    for (const layer of scene.layers) {
      if (FM._exporting && FM._exportCancel) return null;
      const hiddenOrSolo = layer.visible === false || (FM.groupHidden && FM.groupHidden(layer)) || (soloActive && !layer.solo);
      if (hiddenOrSolo) {
        const sm = FM.media.get(layer.id);
        if (couldSound(sm)) {
          suppressed.push(nameOf(layer) + (layer.visible === false ? ' (hidden)'
                          : (soloActive && !layer.solo) ? ' (another layer is soloed)' : ' (inside a hidden group)'));
          const _sEnd = layer.start + (layer.duration || 0);
          if (Math.min(_sEnd, to) > Math.max(layer.start, from)) suppressedHere.push(suppressed[suppressed.length - 1]);
        }
        continue;
      }
      if (layer.type !== 'video') {
        const mm = FM.media.get(layer.id);
        if (couldSound(mm)) dropped.push(nameOf(layer) + ' (type "' + layer.type + '": the mixer only takes "video" layers)');
        continue;
      }
      const m = FM.media.get(layer.id);
      if (!m || !m.file) {
        if (m) dropped.push(nameOf(layer) + ' (no file on its media record: a bundled or URL-backed clip?)');
        else dropped.push(nameOf(layer) + ' (no media record at all)');
        continue;
      }
      let ab;
      const tooBig = m.audioBuffer === undefined && !m._mixAudio && !!m.file && !FINE_POINTER() && await FM.soundTooBig(m.file, sampleRate);
      if (tooBig && await FM.soundTrackInFile(m.file) !== false) { dropped.push(nameOf(layer) + ' (its file is too big to read its sound on this device)'); continue; }
      try { ab = tooBig ? null : await mixAudioOf(m, sampleRate, deviceRate, ours); }
      catch (e) { if (m.audioBuffer === undefined) m.audioBuffer = null; dropped.push(nameOf(layer) + ' (its audio would not decode: ' + (e && e.message ? e.message : e) + ')'); continue; }
      if (!ab) {
        if (FM.soundTrackInFile && (await FM.soundTrackInFile(m.file)) === false) continue;
        const why = FM.soundWhy ? FM.soundWhy(m.file) : '';
        dropped.push(nameOf(layer) + ' (its audio would not decode' + (why ? ': ' + why : '') + ')'); continue;
      }
      if (FM.loudness && FM.loudness.uses(layer)) {
        try { await FM.loudness.prepare(layer, m); } catch (e) { console.warn('loudness measurement failed', layer.id, e); }
      }
      const geom = clipGeom(ab, layer);
      const clipEnd = layer.start + Math.min(layer.duration, geom.lenSamples / geom.sr);
      const oStart = Math.max(layer.start, from), oEnd = Math.min(clipEnd, to);
      if (oEnd <= oStart) {
        if (wholeProject) {
          dropped.push(nameOf(layer) + ' (sits at ' + layer.start.toFixed(2) + '\u2013' + clipEnd.toFixed(2) +
                       's, outside the exported ' + from.toFixed(2) + '\u2013' + to.toFixed(2) + 's)');
        }
        continue;
      }
      any = true;
      const k0 = Math.max(0, Math.floor((oStart - layer.start) * geom.sr));
      const k1 = Math.ceil((oEnd - layer.start) * geom.sr) + 2;
      const buf = makeClipBuffer(oac, ab, layer, geom, k0, k1);
      const node = oac.createBufferSource(); node.buffer = buf;
      const gain = oac.createGain();
      const animVol = FM.isAnimated(layer.volume);
      const vol = FM.layerVolume(layer, layer.start);
      const clipDur = layer.duration;
      const win = FM.fadeWindows(layer, clipDur);
      const fi = win.fi, fo = win.fo;
      const fLead = win.lead || 0, fTail = win.tail || 0;
      if (animVol) {
        const steps = Math.max(2, Math.ceil((oEnd - oStart) * 30));
        for (let i = 0; i <= steps; i++) {
          const sceneT = oStart + (oEnd - oStart) * (i / steps);
          const g = Math.max(0, FM.layerVolume(layer, sceneT) * FM.fadeMul(layer, sceneT - layer.start, clipDur));
          const ot = Math.max(0, sceneT - from);
          if (i === 0) gain.gain.setValueAtTime(g, ot); else gain.gain.linearRampToValueAtTime(g, ot);
        }
      } else if (fi > 0 || fo > 0) {
        const startOut = oStart - from;
        const csOut = layer.start - from, ceOut = (layer.start + layer.duration) - from;
        const at = tm => Math.max(0, tm);
        gain.gain.setValueAtTime(FM.fadeMul(layer, oStart - layer.start, clipDur) * vol, at(startOut));
        if (fi > 0 && csOut - fLead + fi > startOut) gain.gain.linearRampToValueAtTime(vol, at(csOut - fLead + fi));
        if (fo > 0) {
          const foEnd = ceOut + fTail, foStart = foEnd - fo;
          if (foStart > startOut) gain.gain.setValueAtTime(vol, at(foStart));
          gain.gain.linearRampToValueAtTime(0, at(foEnd));
        }
      } else {
        gain.gain.value = vol;
      }
      const DS = FM.DECLICK_S || 0.045;
      const seamAt = FM.declickSeamAt || (() => false);
      const visEnd = layer.start + layer.duration;
      const rampIn = !(oStart > layer.start + 1e-6) && !seamAt(layer, layer.start, scene.layers);
      const rampOut = !(to < visEnd - 1e-6) && !seamAt(layer, visEnd, scene.layers);
      let edge = null;
      if (rampIn || rampOut) {
        edge = oac.createGain();
        const a = layer.start - from, b = visEnd - from;
        const k = t => { let v = 1; if (rampIn) v = Math.min(v, (t - a) / DS); if (rampOut) v = Math.min(v, (b - t) / DS); return Math.max(0, Math.min(1, v)); };
        const pts = [0, a, a + DS, (a + b) / 2, b - DS, b].filter(t => t >= 0).sort((x, y) => x - y);
        pts.forEach((t, i) => {
          if (i === 0) edge.gain.setValueAtTime(k(t), t);
          else if (t > pts[i - 1]) edge.gain.linearRampToValueAtTime(k(t), t);
        });
        edge.connect(gain);
      }
      let chain = null;
      try { chain = FM.buildAudioFxChain ? FM.buildAudioFxChain(oac, layer, from) : null; }
      catch (e) { console.warn('audio fx chain failed', layer.id, e); chain = null; }
      if (chain) {
        try {
          chain.schedule(from, to);
          gain.connect(chain.input);
          chain.output.connect(oac.destination);
          chains.push(chain);
        } catch (e) {
          console.warn('audio fx chain failed', layer.id, e);
          try { gain.disconnect(); } catch (e2) {}
          try { chain.dispose(); } catch (e2) {}
          chain = null;
        }
      }
      const boosted = FM.audioFxLive && FM.audioFxLive.needsBoost && FM.audioFxLive.needsBoost(layer);
      let limiter = null;
      if (boosted) {
        try {
          limiter = FM.audioFxLive.makeLimiter(oac);
          limiter.output.connect(oac.destination);
        } catch (e) { limiter = null; }
      }
      const sink = limiter ? limiter.input : oac.destination;
      if (chain) {
        if (limiter) { try { chain.output.disconnect(); chain.output.connect(limiter.input); } catch (e) {} }
      } else {
        gain.connect(sink);
      }
      node.connect(edge || gain);
      node.start(oStart - from, Math.max(0, (oStart - layer.start) - k0 / geom.sr), oEnd - oStart);
    }
    if (dropped.length) {
      console.warn('[export] ' + dropped.length + ' layer(s) contributed no audio:\n  · ' + dropped.join('\n  · '));
      const _msg = any
        ? dropped.length + ' clip' + (dropped.length === 1 ? '' : 's') + ' had no usable audio. The rest are in the file'
        : 'Exporting with NO SOUND: ' + dropped.length + ' audio clip' + (dropped.length === 1 ? '' : 's') + ' could not be read';
      if (!any) FM._audioTrackDropped = 'all-unreadable';
      exportSay(_msg, any ? 'clips-unread' : 'all-unreadable');
      if (FM.toast) FM.toast(_msg + ' (see the console)', 5200);
    }
    if (!any && suppressedHere.length) {
      console.warn('[export] the soundtrack is empty because these layers are hidden or solo-suppressed:\n  · ' + suppressedHere.join('\n  · '));
      FM._audioTrackDropped = 'all-suppressed';
      const _sup = 'Exporting with NO SOUND: ' + suppressedHere.length + ' audio clip' + (suppressedHere.length === 1 ? ' is' : 's are') + ' hidden or muted by solo';
      exportSay(_sup, 'all-suppressed');
      if (FM.toast) FM.toast(_sup, 5600);
    }
    FM._lastAudioDrops = dropped;
    FM._lastAudioSuppressed = suppressed;
    if (!any) return null;
    const rendered = await oac.startRendering();
    chains.forEach(c => { try { c.dispose(); } catch (e) {} });
    let peak = 0;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const d = rendered.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > peak) peak = v; }
    }
    FM._lastMixPeak = peak;
    FM._lastMixGain = 1;
    FM._lastMixRawPeak = peak;
    if (peak > 1) {
      const lim = limitMix(rendered, 0.995);
      FM._lastMixGain = lim.low;
      peak = lim.peak;
      FM._lastMixPeak = peak;
      console.info('[export] the mix summed to ' + FM._lastMixRawPeak.toFixed(2) + ', held down by up to ' +
                   (-20 * Math.log10(lim.low)).toFixed(1) + ' dB where it overlapped, so it does not clip through AAC; the rest is untouched');
    }
    if (peak <= 0.0001) {
      console.warn('[export] the mix rendered but is pure silence: every contributing clip is muted or at zero volume');
      FM._audioTrackDropped = 'mix-silent';
      exportSay('Exporting with NO SOUND: every audio clip is muted or at zero volume', 'mix-silent');
      if (FM.toast) FM.toast('Exporting with NO SOUND: every audio clip is muted or at zero volume', 5600);
    }
    return { audioBuffer: rendered, sampleRate, channels };
  }
  const AAC_FRAME = 1024;
  const _primingByEncoder = new WeakMap();
  function shutCodec(c) { if (c && c.state !== 'closed') { try { c.close(); } catch (e) {} } }
  async function aacPriming(sampleRate, channels) {
    const Enc = window.AudioEncoder, Dec = window.AudioDecoder;
    if (typeof Enc !== 'function' || typeof Dec !== 'function' || typeof AudioData !== 'function') return 0;
    const key = sampleRate + '/' + channels;
    const known = _primingByEncoder.get(Enc);
    if (known && known[key] != null) return known[key];
    let enc = null, dec = null;
    try {
      const F = AAC_FRAME, N = 12 * F, WIN = 4 * F;
      const AT = [1500, 1500 + 5 * F + 517];
      const sig = new Float32Array(N); AT.forEach(a => { sig[a] = 0.9; });
      const chunks = []; let cfg = null, err = null;
      const pw = encWatch(), dw = encWatch();
      enc = new Enc({ output: (c, m) => { pw.out(); chunks.push(c); if (!cfg && m && m.decoderConfig) cfg = aacMeta(m, sampleRate, channels).decoderConfig; }, error: e => { err = e; pw.error = e; } });
      enc.configure({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: 160000 });
      for (let off = 0; off < N; off += F) {
        const planar = new Float32Array(F * channels);
        for (let c = 0; c < channels; c++) planar.set(sig.subarray(off, off + F), c * F);
        const ad = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: F, numberOfChannels: channels, timestamp: Math.round(off / sampleRate * 1e6), data: planar });
        try { enc.encode(ad); } finally { ad.close(); }
      }
      await encWait(enc, pw, { p: enc.flush(), what: 'audio probe' }); enc.close();
      if (err || !cfg || !chunks.length) return 0;
      const heard = []; let derr = null;
      dec = new Dec({ output: ad => { dw.out(); try { const d = new Float32Array(ad.numberOfFrames); ad.copyTo(d, { planeIndex: 0, format: 'f32-planar' }); heard.push(d); } finally { ad.close(); } }, error: e => { derr = e; dw.error = e; } });
      dec.configure(cfg);
      chunks.forEach(c => dec.decode(c));
      await encWait(dec, dw, { p: dec.flush(), what: 'audio probe' }); dec.close();
      if (derr) return 0;
      let len = 0; heard.forEach(d => { len += d.length; });
      const all = new Float32Array(len); let at = 0; heard.forEach(d => { all.set(d, at); at += d.length; });
      const lands = AT.map(a => {
        let pk = 0, pi = -1;
        for (let i = a; i < Math.min(all.length, a + WIN); i++) { const v = Math.abs(all[i]); if (v > pk) { pk = v; pi = i; } }
        return pk > 0.3 ? pi - a : -1;
      });
      if (lands[0] < 0 || lands[0] !== lands[1]) return 0;
      const k = known || {}; k[key] = lands[0]; _primingByEncoder.set(Enc, k);
      return lands[0];
    } catch (e) { if (e && e.message === 'CANCELLED') throw e; return 0; }
    finally { shutCodec(enc); shutCodec(dec); }
  }
  function dropPriming(got, skip, total, sampleRate) {
    const cfgFrom = got.find(g => g.meta && g.meta.decoderConfig);
    const want = Math.ceil(total / AAC_FRAME);
    const kept = got.slice(skip, skip + want);
    if (!kept.length) return null;
    const t0 = kept[0].chunk.timestamp;
    return kept.map((g, i) => {
      const c = g.chunk;
      const data = new Uint8Array(c.byteLength); c.copyTo(data);
      const init = { type: c.type, timestamp: c.timestamp - t0, data: data };
      if (i === want - 1) init.duration = Math.round((total - i * AAC_FRAME) / sampleRate * 1e6);
      else if (c.duration != null) init.duration = c.duration;
      const meta = (i === 0 && cfgFrom) ? Object.assign({}, g.meta || {}, { decoderConfig: cfgFrom.meta.decoderConfig }) : g.meta;
      return { chunk: new EncodedAudioChunk(init), meta: meta };
    });
  }
  async function decodedPeak(chunks) {
    const Dec = window.AudioDecoder;
    if (typeof Dec !== 'function' || !chunks || !chunks.length) return null;
    const first = chunks.find(g => g.meta && g.meta.decoderConfig);
    if (!first) return null;
    let peak = 0, err = null, dec = null;
    try {
      dec = new Dec({ output: ad => { try { const n = ad.numberOfFrames; for (let c = 0; c < ad.numberOfChannels; c++) { const d = new Float32Array(n); ad.copyTo(d, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; } } } finally { ad.close(); } }, error: e => { err = e; } });
      dec.configure(first.meta.decoderConfig);
      chunks.forEach(g => dec.decode(g.chunk));
      await Promise.race([dec.flush(), new Promise((_, no) => setTimeout(() => no(new Error('decode timeout')), 15000))]);
      return err ? null : peak;
    } catch (e) { return null; }
    finally { try { if (dec && dec.state !== 'closed') dec.close(); } catch (e) {} }
  }
  const ASC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  function lcAsc(sampleRate, channels) {
    const fi = ASC_RATES.indexOf(sampleRate);
    const rateBits = fi < 0 ? '1111' + (sampleRate >>> 0).toString(2).padStart(24, '0') : fi.toString(2).padStart(4, '0');
    let bits = '00010' + rateBits + (channels & 15).toString(2).padStart(4, '0');
    bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
    const out = new Uint8Array(bits.length / 8);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    return out;
  }
  function bytesOf(d) {
    if (d instanceof ArrayBuffer) return new Uint8Array(d.slice(0));
    if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
    return new Uint8Array(0);
  }
  function ascPlausible(b) { return !!b && b.length >= 2 && (b[0] >> 3) !== 0; }
  function dsiOfEsDescriptor(b, at, end) {
    let i = at;
    const size = lim => {
      let n = 0;
      for (let k = 0; k < 4; k++) { if (i >= lim) return -1; const x = b[i++]; n = n * 128 + (x & 0x7f); if (!(x & 0x80)) return n; }
      return -1;
    };
    if (!(i < end) || b[i++] !== 0x03) return null;
    let n = size(end);
    if (n < 0 || i + n > end) return null;
    const esEnd = i + n;
    if (i + 3 > esEnd) return null;
    i += 2;
    const flags = b[i++];
    if (flags & 0x80) i += 2;
    if (flags & 0x40) { if (i >= esEnd) return null; i += 1 + b[i]; }
    if (flags & 0x20) i += 2;
    if (!(i < esEnd) || b[i++] !== 0x04) return null;
    n = size(esEnd);
    if (n < 0 || i + n > esEnd) return null;
    const dcEnd = i + n;
    i += 13;
    if (!(i < dcEnd) || b[i++] !== 0x05) return null;
    n = size(dcEnd);
    if (n < 0 || i + n > dcEnd) return null;
    return b.slice(i, i + n);
  }
  FM._dsiOfEsDescriptor = dsiOfEsDescriptor;
  function aacAscFor(desc, sampleRate, channels) {
    if (desc == null) return null;
    const b = bytesOf(desc);
    if (ascPlausible(b)) return { how: 'as-is', from: b, to: b };
    const at = (b.length > 4 && !b[0] && !b[1] && !b[2] && !b[3] && b[4] === 0x03) ? 4 : 0;
    const dsi = dsiOfEsDescriptor(b, at, b.length);
    if (dsi && ascPlausible(dsi)) return { how: 'repaired', from: b, to: dsi };
    return { how: 'fallback', from: b, to: lcAsc(sampleRate, channels) };
  }
  function aacMeta(meta, sampleRate, channels, note) {
    const dc = meta && meta.decoderConfig;
    const r = dc ? aacAscFor(dc.description, sampleRate, channels) : null;
    if (!r) return meta;
    if (note) note(r);
    if (r.how === 'as-is') return meta;
    return Object.assign({}, meta, { decoderConfig: Object.assign({}, dc, { description: r.to.slice().buffer }) });
  }
  function hexOf(b, max) { return Array.from(b.subarray(0, max || b.length), x => ' ' + x.toString(16).padStart(2, '0')).join(''); }
  function aacDescLine(d) {
    if (!d) return '- (the encoder gave no description: the muxer wrote its own AAC-LC one)';
    if (d.how === 'as-is') return d.to.length + ' B' + hexOf(d.to, 8) + ' (as the encoder gave it)';
    return 'encoder ' + d.from.length + ' B' + hexOf(d.from, 4) + ' → file ' + d.to.length + ' B' + hexOf(d.to, 8) +
      (d.how === 'repaired' ? ' (Safari\'s AAC encoder, WebKit bug 302253: repaired)'
                            : ' (not an AudioSpecificConfig: fallback ASC from ' + d.rate + ' Hz / ' + d.ch + ' ch)');
  }
  const AAC_TYPES = { 1: 'AAC Main', 2: 'AAC-LC', 3: 'AAC SSR', 4: 'AAC LTP', 5: 'HE-AAC', 29: 'HE-AAC v2' };
  function ascRead(d) {
    if (!d || d.length < 2) return null;
    const bits = (s, n) => { let v = 0; for (let k = s; k < s + n; k++) v = v * 2 + (((d[k >> 3] || 0) >> (7 - (k & 7))) & 1); return v; };
    const aot = bits(0, 5), fi = bits(5, 4);
    if (fi !== 15) return { aot: aot, rate: ASC_RATES[fi] || 0, ch: bits(9, 4) };
    if (d.length * 8 < 37) return null;
    return { aot: aot, rate: bits(9, 24), ch: bits(33, 4) };
  }
  function ascName(r) { return r ? (AAC_TYPES[r.aot] || 'object type ' + r.aot) + ', ' + r.rate + ' Hz, ' + r.ch + ' ch' : 'unreadable'; }
  function boxesIn(b, s, e) {
    const out = [], dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let i = s;
    while (i + 8 <= e) {
      let n = dv.getUint32(i), h = 8;
      if (n === 1) { if (i + 16 > e) break; n = dv.getUint32(i + 8) * 4294967296 + dv.getUint32(i + 12); h = 16; }
      else if (n === 0) n = e - i;
      if (n < h || i + n > e) break;
      out.push({ type: String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]), s: i + h, e: i + n });
      i += n;
    }
    return out;
  }
  async function fileAacCheck(blob, sampleRate, channels) {
    const size = blob.size;
    let off = 0, moov = null;
    while (off + 8 <= size) {
      const h = new Uint8Array(await blob.slice(off, Math.min(size, off + 16)).arrayBuffer());
      const dv = new DataView(h.buffer);
      let n = dv.getUint32(0), hl = 8;
      if (n === 1) { if (h.length < 16) break; n = dv.getUint32(8) * 4294967296 + dv.getUint32(12); hl = 16; }
      else if (n === 0) n = size - off;
      if (n < hl || off + n > size) break;
      if (String.fromCharCode(h[4], h[5], h[6], h[7]) === 'moov') { moov = new Uint8Array(await blob.slice(off + hl, off + n).arrayBuffer()); break; }
      off += n;
    }
    if (!moov) return { ok: null, why: 'no moov box found in the file' };
    const kids = (box, skip) => boxesIn(moov, box.s + (skip || 0), box.e);
    const one = (box, type) => box ? kids(box).find(k => k.type === type) : null;
    const four = at => String.fromCharCode(moov[at], moov[at + 1], moov[at + 2], moov[at + 3]);
    for (const trak of kids({ s: 0, e: moov.length }).filter(k => k.type === 'trak')) {
      const mdia = one(trak, 'mdia'), hdlr = one(mdia, 'hdlr');
      if (!hdlr || hdlr.s + 12 > hdlr.e || four(hdlr.s + 8) !== 'soun') continue;
      const stsd = one(one(one(mdia, 'minf'), 'stbl'), 'stsd');
      const entry = stsd ? kids(stsd, 8)[0] : null;
      if (!entry) return { ok: false, dsi: null, read: null, why: 'its audio track has no sample description' };
      if (entry.type !== 'mp4a') return { ok: null, why: 'the audio track is ' + entry.type + ', not AAC: not checked' };
      const ver = entry.s + 10 <= entry.e ? ((moov[entry.s + 8] << 8) | moov[entry.s + 9]) : 0;
      const esds = kids(entry, ver === 1 ? 44 : ver === 2 ? 64 : 28).find(k => k.type === 'esds');
      const dsi = esds ? dsiOfEsDescriptor(moov, esds.s + 4, esds.e) : null;
      if (!dsi) return { ok: false, dsi: null, read: null, why: esds ? 'its esds does not parse' : 'its mp4a carries no esds' };
      const r = ascRead(dsi);
      const rateOk = !!r && (r.rate === sampleRate || ((r.aot === 5 || r.aot === 29) && r.rate * 2 === sampleRate));
      const ok = dsi.length >= 2 && dsi.length <= 5 && !!r && !!AAC_TYPES[r.aot] && rateOk && r.ch === (channels === 8 ? 7 : channels);
      return { ok: ok, dsi: dsi, read: r, why: ok ? '' : 'the mix is ' + sampleRate + ' Hz, ' + channels + ' ch: no player can decode this track' };
    }
    return { ok: false, dsi: null, read: null, why: 'the file has no audio track' };
  }
  function fileAacLine(f) {
    if (!f) return '-';
    if (f.ok == null) return '- (' + f.why + ')';
    return (f.dsi ? 'esds ' + f.dsi.length + ' B' + hexOf(f.dsi, 8) + ' = ' + ascName(f.read) : 'no AAC description') + (f.ok ? ' ✓' : ' ✗ ' + f.why);
  }
  async function encodeAudio(out, mix) {
    const { audioBuffer, sampleRate, channels } = mix;
    const push = (chunk, meta) => { if (typeof out === 'function') out(chunk, meta); else out.addAudioChunk(chunk, meta); };
    const total = audioBuffer.length;
    FM._lastAacDesc = null;
    const prime = total > 0 ? await aacPriming(sampleRate, channels) : 0;
    const skip = prime > 0 ? Math.ceil(prime / AAC_FRAME) : 0;
    const lead = skip * AAC_FRAME - prime;
    const got = [];
    let encErr = null;
    const aw = encWatch();
    const enc = new AudioEncoder({
      output: (chunk, meta) => {
        aw.out();
        meta = aacMeta(meta, sampleRate, channels, r => { FM._lastAacDesc = { how: r.how, from: r.from, to: r.to, rate: sampleRate, ch: channels }; });
        if (skip) got.push({ chunk: chunk, meta: meta }); else push(chunk, meta);
      },
      error: e => { encErr = e; aw.error = e; console.error('audio encode', e); },
    });
    const chData = [], frameSize = 1024, fed = lead + total;
    let ts = 0;
    try {
      enc.configure({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: 160000 });
      for (let c = 0; c < channels; c++) {
        chData.push(audioBuffer.numberOfChannels > c ? audioBuffer.getChannelData(c) : audioBuffer.getChannelData(0));
      }
      for (let off = 0; off < fed; off += frameSize) {
        const n = Math.min(frameSize, fed - off);
        const planar = new Float32Array(n * channels);
        const a = Math.max(off, lead);
        if (off + n > a) for (let c = 0; c < channels; c++) planar.set(chData[c].subarray(a - lead, off + n - lead), c * n + (a - off));
        if (enc.encodeQueueSize > 32) await encWait(enc, aw, { done: () => enc.encodeQueueSize <= 32, what: 'audio' });
        if (encErr) throw encErr;
        if (FM._exporting && FM._exportCancel) { try { enc.close(); } catch (e) {} throw new Error('CANCELLED'); }
        const ad = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round(ts), data: planar });
        try { enc.encode(ad); } finally { ad.close(); }
        ts += (n / sampleRate) * 1e6;
      }
      await encWait(enc, aw, { p: enc.flush(), what: 'audio' });
      if (encErr) throw encErr;
    } finally { shutCodec(enc); }
    if (skip) {
      let kept = null;
      try { kept = dropPriming(got, skip, total, sampleRate); } catch (e) { console.warn('[export] could not cut the AAC warm-up out: the sound stays as the encoder made it', e); kept = null; }
      (kept || got).forEach(g => push(g.chunk, g.meta));
    }
  }

  FM._encodeAudio = encodeAudio;
  async function pickVideoCodec(w, h, fps, bitrate) {
    const candidates = ['avc1.640034', 'avc1.640028', 'avc1.4d0028', 'avc1.42e01e'];
    for (const c of candidates) {
      try {
        const s = await VideoEncoder.isConfigSupported({ codec: c, width: w, height: h, bitrate, framerate: fps });
        if (s && s.supported) return c;
      } catch (e) {}
    }
    throw new Error('NO_VIDEO_CODEC');
  }
  const MP4_RUNGS = [2160, 1440, 1080, 720, 480, 360];
  async function largestMp4Size(w, h, fps, bitrate) {
    const short = Math.min(w, h);
    for (const t of MP4_RUNGS) {
      if (!(t < short - 1)) continue;
      const s = t / short;
      const fw = Math.max(2, Math.round(w * s / 2) * 2), fh = Math.max(2, Math.round(h * s / 2) * 2);
      const br = Math.max(1, Math.round(bitrate * (fw * fh) / (w * h)));
      try { await pickVideoCodec(fw, fh, fps, br); return { w: fw, h: fh }; } catch (e) { }
    }
    return null;
  }
  const _tickCh = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  let _tickQ = [];
  if (_tickCh) _tickCh.port1.onmessage = () => { const q = _tickQ; _tickQ = []; q.forEach(r => r()); };
  function nextTick() {
    if (!_tickCh) return new Promise(r => setTimeout(r, 0));
    return new Promise(r => { _tickQ.push(r); _tickCh.port2.postMessage(0); });
  }
  const ENC_STALL_MARGIN = 5;
  const ENC_FIRST_MS = 90000;
  const ENC_STALL_MS = 20000;
  function encStallMs(started) { return FM._exportStallMs > 0 ? FM._exportStallMs : (started ? ENC_STALL_MS : ENC_FIRST_MS); }
  FM._encStallMs = encStallMs; FM._encStallMargin = ENC_STALL_MARGIN;
  let leaves = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) leaves++; });
  async function inFront(wake) {
    const from = performance.now(), most = savesByShare() ? Infinity : FM._exportBackMs || 20000;
    while (document.hidden && performance.now() - from < most) await new Promise(r => setTimeout(r, 250));
    for (let left = wake; left > 0 && !FM._exportCancel; left -= 100) await new Promise(r => setTimeout(r, 100));
  }
  function encWatch() { const w = { at: 0, error: null, size: null }; w.out = function () { w.at = performance.now(); }; return w; }
  async function encWait(enc, watch, o) {
    const cancelled = o.cancelled || (() => !!(FM._exporting && FM._exportCancel));
    let from = performance.now(), turn = from;
    let settled = false, val, perr = null;
    const pd = o.p ? o.p.then(v => { settled = true; val = v; }, e => { settled = true; perr = e || new Error((o.what || 'codec') + ' flush failed'); }) : null;
    for (;;) {
      if (pd ? settled : o.done()) break;
      if (watch.error) break;
      if (cancelled()) { try { enc.close(); } catch (e) {} throw new Error('CANCELLED'); }
      const now = performance.now();
      if (now - turn > Math.max(1000, Math.min(5000, encStallMs(watch.at > 0) / 4))) from = now;
      turn = now;
      if (now - Math.max(from, watch.at) > encStallMs(watch.at > 0)) {
        try { enc.close(); } catch (e) {}
        const s = new Error('ENCODER_STALLED');
        s.fmWhat = o.what || 'codec';
        if (watch.size) { try { s.fmSize = await Promise.race([watch.size(), new Promise(r => setTimeout(() => r(null), 5000))]); } catch (e) {} }
        if (cancelled()) throw new Error('CANCELLED');
        throw s;
      }
      if (pd) await Promise.race([pd, new Promise(r => setTimeout(r, 100))]); else await nextTick();
    }
    if (perr && !watch.error) throw perr;
    return val;
  }
  FM._encWait = encWait;
  function endAudition() {
    try { if (FM.audioFxLive && FM.audioFxLive.stopAudition) FM.audioFxLive.stopAudition(); } catch (e) {}
  }
  const MEDIA_BACK_STALL_MS = 30000;
  let _mediaBackGaveUp = null;
  function mediaBack(scene, onStatus, cancelled) {
    let run = (FM.storage && FM.storage.hydrateRun) ? FM.storage.hydrateRun() : null;
    if (run === _mediaBackGaveUp) run = null;
    const gifs = FM.gifsBack ? FM.gifsBack(scene) : null;
    if (!run && !gifs) return null;
    return (async function () {
      const settled = Promise.all([Promise.resolve(run).then(() => true, () => true), gifs]).then(() => true);
      const seen = new Map();
      const moved = () => {
        let any = false;
        for (const l of ((scene && scene.layers) || [])) {
          if (!l || l.type === 'text') continue;
          const m = FM.media.get(l.id) || null;
          if (seen.get(l.id) !== m) { seen.set(l.id, m); any = true; }
        }
        return any;
      };
      moved();
      let quietSince = Date.now(), said = false;
      for (;;) {
        if (cancelled && cancelled()) return;
        const back = await Promise.race([settled, new Promise(r => setTimeout(() => r(false), 100))]);
        if (back) return;
        if (cancelled && cancelled()) return;
        if (!said && onStatus) { said = true; onStatus('Loading clips…'); }
        if (moved()) quietSince = Date.now();
        else if (Date.now() - quietSince >= MEDIA_BACK_STALL_MS) {
          if (run) _mediaBackGaveUp = run;
          console.warn('[export] no clip came back from the device in ' + (MEDIA_BACK_STALL_MS / 1000) + ' s: exporting with the clips that are here');
          return;
        }
      }
    })();
  }
  let gifCopies = [];
  function closeGifCopies(list) {
    (list || []).forEach(c => {
      c.recs.forEach(r => { if (r && r._exportAnim === c.anim) delete r._exportAnim; });
      (c.anim.frames || []).forEach(f => { if (f && f.close) { try { f.close(); } catch (e) {} } });
    });
  }
  function releaseGifCopies() {
    const list = gifCopies;
    gifCopies = [];
    closeGifCopies(list);
  }
  function exportBytes() { return (FM._exportBytes > 0) ? FM._exportBytes : 1610612736; }
  function freeExportCaches(list) {
    (list || []).forEach(m => { try { FM.clearFrameCache(m); } catch (e) {} });
    releaseGifCopies();
    dropReaders();
  }
  function stillFrames(scene, recs, full, at) {
    const keep = new Set();
    for (const l of scene.layers) {
      if (!l || recs.indexOf(FM.media.get(l.id)) < 0) continue;
      const local = FM.layerLocalTime(FM.drawnLayer(scene, l, at), at);
      if (local == null) continue;
      keep.add(FM.animFrameIndexAt(full, local));
    }
    return keep.size ? Array.from(keep).sort((x, y) => x - y) : null;
  }
  const momentOn = v => v != null && (v && typeof v === 'object' ? Array.isArray(v.kf) && v.kf.some(q => q && Number(q.v) !== 0) : Number(v) !== 0);
  function drawsOtherMoments(scene, L, notBlur) {
    for (let x = L, hops = 0; x && hops < 64; hops++) {
      if (!notBlur && FM.layerHasMotionBlur && FM.layerHasMotionBlur(x)) return true;
      let any = false;
      const walk = effs => (effs || []).forEach(e => {
        if (any || !e || e.enabled === false) return;
        if (Array.isArray(e.effects)) { walk(e.effects); return; }
        const q = e.params || {};
        if (e.type === 'timeecho' && (q.count == null || momentOn(q.count))) any = true;
        else if (e.type === 'linearrepeat' && momentOn(q.delay)) any = true;
        else if (e.type === 'matchgrade' && (momentOn(q.sample) || momentOn(q.smooth))) any = true;
      });
      walk(x.effects);
      if (any) return true;
      const up = x.parent;
      x = up ? scene.layers.find(l => l && l.id === up && l.type === 'group') : null;
    }
    return false;
  }
  function shownOtherMoments(scene, L, notBlur, seen, been) {
    been = been || new Set();
    if (been.has(L)) return false;
    been.add(L);
    const s = seen.get(L);
    return drawsOtherMoments(scene, L, notBlur) || !!(s && s.by.some(by => shownOtherMoments(scene, by, notBlur, seen, been)));
  }
  const copyFrames = c => (c.kept ? c.kept.length : c.frames.length);
  async function gifCopyStep(scene, drawn, acct) {
    const thinned = acct.thinned, onStatus = acct.onStatus, cancelled = acct.cancelled || (() => false);
    const at = (typeof acct.at === 'number' && isFinite(acct.at) && FM.animFrameIndexAt && FM.layerLocalTime) ? acct.at : null;
    const gifGroups = [];
    for (const l of scene.layers) {
      if (!l || !drawn(l)) continue;
      const g = FM.media.get(l.id);
      if (!g || g._released || !g.anim || !g.anim.frames || g.anim.frames.length < 2) continue;
      let grp = gifGroups.find(x => x.recs.indexOf(g) >= 0 || (g.file && FM.sameGifFile && FM.sameGifFile(x.file, g.file)));
      if (!grp) { grp = { file: g.file || null, recs: [], name: l.name || (g.file && g.file.name) || 'GIF', full: null }; gifGroups.push(grp); }
      if (grp.recs.indexOf(g) < 0) grp.recs.push(g);
    }
    const gifTodo = [], seen = at != null ? FM.seenLayers(scene) : null;
    for (const grp of gifGroups) {
      if (cancelled()) break;
      let full = null;
      try { full = (grp.file && FM.gifFullSize) ? await FM.gifFullSize(grp.file) : null; } catch (e) { full = null; }
      grp.recs = grp.recs.filter(r => r && !r._released && r.anim);
      if (!grp.recs.length) continue;
      const a0 = grp.recs[0].anim;
      if (!full) {
        if (grp.recs.some(r => r.width > 0 && r.anim.width < r.width)) thinned.push({ name: grp.name, gif: true, w: a0.width, h: a0.height });
        continue;
      }
      grp.full = full;
      grp.recs = grp.recs.filter(r => r.anim.width < full.width || r.anim.height < full.height);
      if (!grp.recs.length) continue;
      const elsewhen = at != null && scene.layers.some(l => l && grp.recs.indexOf(FM.media.get(l.id)) >= 0 && shownOtherMoments(scene, l, false, seen));
      grp.keep = (at != null && full.starts && !elsewhen) ? stillFrames(scene, grp.recs, full, at) : null;
      grp.need = grp.keep ? full.width * full.height * 4 * grp.keep.length : full.need;
      gifTodo.push(grp);
    }
    const GIF_PHONE_CAP_K = 4;
    const gifLim = FM.frameCacheLimits ? FM.frameCacheLimits() : null;
    const gifOnPhone = !!(gifLim && gifLim.maxBytes > 0 && FM.previewFrameTotal && FM.previewFrameTotal(gifLim) <= gifLim.maxBytes);
    let gifCapLeft = gifOnPhone ? GIF_PHONE_CAP_K * (FM._gifBudget ? FM._gifBudget() : 64 * 1024 * 1024) : Infinity;
    gifTodo.sort((x, y) => x.need - y.need);
    let gifsLeft = gifTodo.length;
    for (const grp of gifTodo) {
      if (cancelled()) break;
      const share = Math.min(Math.floor(Math.max(0, acct.remaining) / Math.max(1, gifsLeft + (acct.others || 0))), Math.floor(Math.max(0, gifCapLeft) / Math.max(1, gifsLeft)));
      gifsLeft--;
      grp.recs = grp.recs.filter(r => r && !r._released && r.anim);
      if (!grp.recs.length) continue;
      const a = grp.recs[0].anim, held = a.width * a.height * 4 * a.frames.length;
      let k = grp.need <= share ? 1 : Math.sqrt(share / grp.need);
      const kSide = kk => [Math.max(1, Math.round(grp.full.width * kk)), Math.max(1, Math.round(grp.full.height * kk))];
      const nKeep = grp.keep ? grp.keep.length : grp.full.frames;
      while (k < 1 && k > 0.01 && kSide(k)[0] * kSide(k)[1] * 4 * nKeep > share) k *= 0.995;
      let copy = null;
      if (k >= 1 || (kSide(k)[0] > a.width && kSide(k)[1] > a.height)) {
        if (onStatus) onStatus('Decoding frames…');
        try { copy = FM.decodeGifFullSize ? await (grp.keep ? FM.decodeGifFullSize(grp.file, k, { keep: grp.keep }) : FM.decodeGifFullSize(grp.file, k)) : null; } catch (e) { copy = null; }
        grp.recs = grp.recs.filter(r => r && !r._released && r.anim);
      }
      if (copy && copy.frames && copy.frames.length && grp.recs.length) {
        if (copy.kept) copy.rest = grp.recs[0].anim;
        acct.keep({ anim: copy, recs: grp.recs.slice() });
        const cb = copy.width * copy.height * 4 * copyFrames(copy);
        acct.remaining -= cb; gifCapLeft -= cb;
        if (copy.width < grp.full.width || copy.height < grp.full.height) thinned.push({ name: grp.name, gif: true, w: copy.width, h: copy.height, fullW: grp.full.width, fullH: grp.full.height });
      } else {
        if (copy && copy.frames) copy.frames.forEach(f => { try { if (f && f.close) f.close(); } catch (e) {} });
        if (grp.recs.length) thinned.push({ name: grp.name, gif: true, w: a.width, h: a.height, fullW: grp.full.width, fullH: grp.full.height });
      }
    }
  }

  async function prepareCaches(scene, fps, onStatus, span) {
    FM._exportThinned = [];
    dropReaders();
    const back = mediaBack(scene, onStatus, () => FM._exportCancel);
    if (back) await back;
    const built = [];
    const mgFrames = FM.matchGradeFrameLayers ? FM.matchGradeFrameLayers(scene) : {};
    const EXPORT_BYTES = exportBytes();
    const fcBytes = fc => (fc && fc.w > 0 && fc.h > 0 && fc.count > 0) ? fc.w * fc.h * 4 * fc.count : 0;
    const spanFrom = (span && span.from != null) ? span.from : -Infinity, spanTo = (span && span.to != null) ? span.to : Infinity;
    const seen = FM.seenLayers(scene);
    const inExport = l => { const s = seen.get(l); return !!s && s.at.some(w => !(w.from >= spanTo || w.to <= spanFrom)); };
    const measured = l => mgFrames[l.id] === 1 || (!!mgFrames[l.id] && inExport(l));
    const playsFrames = l => (l.visible !== false || seen.has(l)) && (l.reversed || (l.frameBlend && (FM.isAnimated(l.speed) || (l.speed || 1) < 1)));
    const partOf = rec => FM.clipSpan(rec, scene.layers.filter(l => l.type === 'video' && FM.media.get(l.id) === rec && (measured(l) || (playsFrames(l) && inExport(l)))));
    const ahead = rec => scene.layers.some(l => FM.media.get(l.id) === rec && shownOtherMoments(scene, l, true, seen));
    const pending = new Set();
    for (const l of scene.layers) {
      if (l.type !== 'video' || !playsFrames(l)) continue;
      if (!inExport(l) && !measured(l)) continue;
      const r = FM.media.get(l.id);
      if (r && r.el && ahead(r)) pending.add(r);
    }
    const accounted = new Set();
    let remaining = EXPORT_BYTES;
    const thinned = [];
    FM._exportThinned = thinned;
    releaseGifCopies();
    const gifAcct = { remaining: remaining, others: pending.size, thinned: thinned, onStatus: onStatus, cancelled: () => FM._exportCancel,
      keep: c => { gifCopies.push(c); c.recs.forEach(r => { r._exportAnim = c.anim; }); } };
    await gifCopyStep(scene, inExport, gifAcct);
    remaining = gifAcct.remaining;
    for (const layer of scene.layers) {
      if (FM._exportCancel) break;
      if (layer.type !== 'video') continue;
      const needs = playsFrames(layer);
      if (needs && !inExport(layer) && !measured(layer)) continue;
      if (!needs) {
        if (!measured(layer)) continue;
        const mm = FM.media.get(layer.id);
        if (!mm || !mm.el) continue;
        if (mm._building) { try { await mm._building; } catch (e) {} }
        const mgLim = FM.frameCacheLimits ? FM.frameCacheLimits() : { maxDim: 640, maxBytes: 128 * 1024 * 1024 };
        const mfc = mm.frameCache, mpart = partOf(mm);
        const mfull = mfc ? Math.min(900, mfc.full || Math.max(1, Math.round((mfc.duration || 0) * (mfc.fps || fps))),
          (mfc.w > 0 && mfc.h > 0) ? Math.max(1, Math.floor(mgLim.maxBytes / (mfc.w * mfc.h * 4))) : Infinity) : 0;
        if (mfc && ((mfc.account && mfc.count < mfull) || !FM.frameCacheCovers(mfc, mpart))) FM.clearFrameCache(mm);
        if (!mm.frameCache) {
          if (onStatus) onStatus('Decoding frames…');
          await FM.buildFrameCache(mm, fps, p => { if (onStatus) onStatus('Decoding frames… ' + Math.round(p * 100) + '%'); },
            Object.assign({}, mgLim, { shouldAbort: () => FM._exportCancel }, mpart));
          if (FM._exportCancel) break;
          built.push(mm);
        }
        continue;
      }
      const m = FM.media.get(layer.id);
      if (!m || !m.el) continue;
      if (!ahead(m)) {
        if (m._building) { try { await m._building; } catch (e) {} }
        FM.clearFrameCache(m);
        if (!m._exportFrames) { m._exportFrames = frameGrid(m, fps); readers.push(m); }
        continue;
      }
      const part = partOf(m), unfit = () => m.frameCache && (m.frameCache.fps !== fps || m.frameCache.scaled || !FM.frameCacheCovers(m.frameCache, part));
      if (unfit()) FM.clearFrameCache(m);
      if (m._building) { try { await m._building; } catch (e) {} if (unfit()) FM.clearFrameCache(m); }
      if (!m.frameCache) {
        if (onStatus) onStatus('Decoding frames…');
        let left = 0; pending.forEach(r => { if (!accounted.has(r)) left++; });
        const share = Math.max(1, Math.floor(Math.max(0, remaining) / Math.max(1, left)));
        await FM.buildFrameCache(m, fps, p => { if (onStatus) onStatus('Decoding frames… ' + Math.round(p * 100) + '%'); },
          Object.assign({ maxBytes: share, shouldAbort: () => FM._exportCancel }, part));
        if (FM._exportCancel) break;
        const fc = m.frameCache;
        if (fc && fc.count > 0 && fc.duration > 0 && fc.count < (fc.full || Math.round(fc.duration * fps)) && (fc.effFps || fc.count / fc.duration) < Math.min(0.9 * fps, 29.5)) {
          thinned.push({ name: layer.name || m.name || 'clip', effFps: Math.round((fc.effFps || fc.count / fc.duration) * 10) / 10 });
        }
      }
      if (!accounted.has(m)) { accounted.add(m); remaining -= fcBytes(m.frameCache); }
      built.push(m);
    }
    if (FM.resetMotionFlowCache) FM.resetMotionFlowCache();
    if (FM.audioEnvelopePrewarm) {
      const warmed = new Set();
      for (const layer of scene.layers) {
        for (const bh of (layer.behaviors || [])) {
          if (!bh || bh.type !== 'audio' || bh.enabled === false || !bh.params) continue;
          const src = bh.params.sourceId ? FM.layerById(scene, bh.params.sourceId) : null;
          if (!src) continue;
          const sRaw = +bh.params.smooth;
          const smooth = Math.max(0, Math.min(1, isFinite(sRaw) && bh.params.smooth != null ? sRaw : 0.4));
          const opts = {
            band: bh.params.band, gain: (bh.params.gain != null) ? +bh.params.gain : 1,
            attack: 0.005 + smooth * 0.055, release: 0.03 + smooth * 0.37,
          };
          const halves = src.splitOf ? [src].concat(scene.layers.filter(l => l && l !== src && l.splitOf === src.splitOf)) : [src];
          const optKey = JSON.stringify(opts);
          for (const half of halves) {
            const k = half.id + '\n' + optKey;
            if (warmed.has(k)) continue;
            warmed.add(k);
            try {
              await FM.audioEnvelopePrewarm(half, opts);
            } catch (e) { }
          }
        }
      }
    }
    if (FM.audioSpectrum && FM.audioSpectrum.prewarm) {
      try { await FM.audioSpectrum.prewarm(scene); } catch (e) { }
    }
    if (FM.prewarmFillImages) {
      try { await FM.prewarmFillImages(scene); } catch (e) { }
    }
    return built;
  }
  async function aacSupported(mix) {
    if (typeof AudioEncoder === 'undefined') return false;
    try {
      const s = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: mix.sampleRate, numberOfChannels: mix.channels, bitrate: 160000 });
      return !!(s && s.supported);
    } catch (e) { return false; }
  }
  async function encodeM4A(mix) {
    if (typeof window.Mp4Muxer === 'undefined') return { blob: null, reason: 'no-muxer' };
    if (!(await aacSupported(mix))) return { blob: null, reason: 'aac-unavailable' };
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      audio: { codec: 'aac', numberOfChannels: mix.channels, sampleRate: mix.sampleRate },
      fastStart: 'in-memory',
    });
    let n = 0;
    try {
      await encodeAudio((chunk, meta) => { n++; muxer.addAudioChunk(chunk, meta); }, mix);
    } catch (e) {
      console.warn('[export] audio-only AAC encode failed', e);
      return { blob: null, reason: 'encode-failed' };
    }
    if (!n) return { blob: null, reason: 'no-chunks' };
    muxer.finalize();
    const buf = muxer.target.buffer;
    if (!buf || !buf.byteLength) return { blob: null, reason: 'empty' };
    const blob = new Blob([buf], { type: 'audio/mp4' });
    let chk = null;
    try { chk = await fileAacCheck(blob, mix.sampleRate, mix.channels); } catch (e) { chk = null; }
    if (chk && chk.ok === false) {
      console.warn('[export] the M4A’s audio track cannot be decoded: ' + fileAacLine(chk));
      return { blob: null, reason: 'track-undecodable' };
    }
    return { blob: blob, reason: '' };
  }
  function makeBlit(projCanvas, outW, outH, fit, barFillNow) {
    return function (ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const barFill = (fit && fit.letterboxed && barFillNow) ? barFillNow() : null;
      if (barFill) { ctx.fillStyle = barFill; ctx.fillRect(0, 0, outW, outH); }
      else ctx.clearRect(0, 0, outW, outH);
      if (fit) ctx.drawImage(projCanvas, fit.dx, fit.dy, fit.dw, fit.dh);
      else ctx.drawImage(projCanvas, 0, 0, outW, outH);
      ctx.restore();
    };
  }
  function stillBarFill(P) {
    return function () { return (FM._exportTransparent || P.background == null) ? null : P.background; };
  }
  const FRAMES_MAX = 900;
  let tallyFrame = 0, tallyFrames = 0, tallyFps = 0;
  function tally(frame, frames, fps) { tallyFrame = frame; tallyFrames = frames; tallyFps = fps; }
  function progressNow() {
    if (!(tallyFrames > 0 && tallyFps > 0)) return null;
    return { frame: tallyFrame, frames: tallyFrames, time: tallyFrame / tallyFps, length: tallyFrames / tallyFps };
  }

  FM.exporter = {
    prepareCaches,
    releaseGifCopies,
    async stillGifCopies(scene, drawn, onStatus, at) {
      const copies = [], thinned = [];
      try {
        await gifCopyStep(scene, drawn, { remaining: exportBytes(), others: 0, thinned: thinned, onStatus: onStatus, at: at, keep: c => { copies.push(c); } });
      } catch (e) { closeGifCopies(copies); throw e; }
      return { copies: copies, thinned: thinned };
    },
    closeGifCopies,
    stillGifMoved: (scene, copies, at) => copies.filter(c => c.anim.kept && (stillFrames(scene, c.recs, c.anim, at) || []).some(i => c.anim.kept.indexOf(i) < 0)),
    async stillClipFrames(scene, layers, at) {
      const fps = scene.project.fps || 30, got = new Map();
      const close = list => list.forEach(b => { if (b && b.close) { try { b.close(); } catch (e) {} } });
      try {
        for (const l of layers) {
          const rec = FM.media.get(l.id), dur = (rec && rec.duration) || 0, q = FM.drawnLayer(scene, l, at), local = FM.layerLocalTime(q, at);
          if (!(dur > 0) || local == null) continue;
          const sc = got.get(rec) || frameGrid(rec, fps), p = FM.frameCachePick(sc, local, !!(l.frameBlend && slowAt(q, at)));
          const want = [p.a, p.b].filter(i => i >= 0 && !sc.frames[i]);
          const bmps = await FM.captureFramesAt(rec, want.map(i => i * dur / sc.count));
          if (!bmps || bmps.some(b => !b)) { close(bmps || []); continue; }
          want.forEach((i, z) => { sc.frames[i] = bmps[z]; });
          got.set(rec, sc);
        }
      } catch (e) { got.forEach(sc => close(sc.frames)); throw e; }
      return { recs: got, close: () => { got.forEach(sc => close(sc.frames)); got.clear(); } };
    },
    seekAllVideos,
    buildAudioMix,
    deliver,
    mediaBack,
    encodeM4A,
    aacSupported,
    FRAMES_MAX,
    progress: progressNow,
    async runToEnd(opts) {
      let best = 0, still = 0, was = null;
      for (;;) {
        const at = leaves;
        try { return await FM.exporter.run(opts); } catch (err) {
          const e = was && /^(NO_VIDEO_CODEC|VIDEO_TOO_BIG)$/.test(err.message) ? was : err, kept = e.fmKept || 0;
          if (e.message === 'CANCELLED' || FM._exportCancel) throw new Error('CANCELLED');
          if (kept > best) { best = kept; still = 0; } else still++;
          if (!(e.fmDied || leaves !== at) || still > 1) throw e;
          was = e;
          if (opts.onProgress) opts.onProgress(best / (e.fmOf || 1), 'Carrying on…', true);
          FM._exporting = true;
          await inFront(still ? 2000 : 400);
          FM._exporting = false;
          if (FM._exportCancel) { if (FM.exportResume) { try { await FM.exportResume.clear(); } catch (e2) {} } throw new Error('CANCELLED'); }
        }
      }
    },

    async run(opts) {
      endAudition();
      if (typeof VideoEncoder === 'undefined' || typeof window.Mp4Muxer === 'undefined') {
        throw new Error('NO_WEBCODECS');
      }
      const scene = FM.scene, P = scene.project;
      const scale = opts.scale || 1, fps = opts.fps || P.fps || 30;
      const custom = opts.outW > 0 && opts.outH > 0;
      const outW = Math.max(2, Math.round((custom ? opts.outW : P.width * scale) / 2) * 2);
      const outH = Math.max(2, Math.round((custom ? opts.outH : P.height * scale) / 2) * 2);
      const fit = FM.exportFitRect(P.width, P.height, outW, outH);
      const barFillNow = () => (FM._exportTransparent || P.background == null) ? null : P.background;
      const bitrate = Math.min(80e6, opts.bitrate || Math.round(outW * outH * fps * 0.12));
      const start = (opts.from != null) ? Math.max(0, opts.from) : 0;
      const end = (opts.to != null) ? Math.min(P.duration, opts.to) : P.duration;
      const totalFrames = Math.max(1, Math.round((end - start) * fps));
      FM._exportCancel = false;
      resetSeekWatch();
      tally(0, 0, 0);
      FM._audioTrackDropped = null;
      FM._lastAudioDrops = [];
      FM._lastAudioSuppressed = [];
      FM._lastMixRawPeak = null;
      FM._lastMixGain = null;
      FM._lastMixPeak = null;
      FM._lastAacDesc = null;
      try {
        const _n = document.getElementById('export-note');
        if (_n) { _n.textContent = ''; _n.classList.add('hidden'); _n.classList.remove('export-note-warn'); }
      } catch (e) {}
      let codec = null;
      try { codec = await pickVideoCodec(outW, outH, fps, bitrate); }
      catch (e) {
        if (!e || e.message !== 'NO_VIDEO_CODEC') throw e;
        const fits = await largestMp4Size(outW, outH, fps, bitrate);
        if (!fits) throw e;
        const big = new Error('VIDEO_TOO_BIG');
        big.fmSize = { w: outW, h: outH, fitW: fits.w, fitH: fits.h, custom: custom };
        throw big;
      }

      const projCanvas = document.createElement('canvas');
      projCanvas.width = P.width; projCanvas.height = P.height;
      projCanvas.__fmKeep = true;
      const projCtx = projCanvas.getContext('2d');
      const blit = makeBlit(projCanvas, outW, outH, fit, barFillNow);
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW; outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');

      let exportCaches = [];
      FM._exporting = true;
      let delivered = false, recorder = null, poster = null, releaseVideos = null, encoder = null, died = null;
      try {
      let mix = null;
      try { mix = await buildAudioMix(scene, start, end, s => opts.onProgress && opts.onProgress(0, s, true)); }
      catch (e) {
        console.warn('[export] the soundtrack could not be built: exporting video only', e);
        FM._audioTrackDropped = 'mix-failed';
        exportSay('Exporting WITHOUT SOUND: the soundtrack could not be built', 'mix-failed');
        if (FM.toast) FM.toast('Exporting WITHOUT SOUND: the soundtrack could not be built', 6000);
        mix = null;
      }
      if (FM._exportCancel) throw new Error('CANCELLED');
      if (mix) {
        let audioOK = false;
        try {
          if (typeof AudioEncoder !== 'undefined') {
            const s = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: mix.sampleRate, numberOfChannels: mix.channels, bitrate: 160000 });
            audioOK = !!(s && s.supported);
          }
        } catch (e) { audioOK = false; }
        if (!audioOK) {
          console.warn('AAC audio encoding unavailable in this browser: exporting video only');
          FM._audioTrackDropped = 'aac-unavailable';
          exportSay('Exporting WITHOUT SOUND: this browser cannot encode AAC', 'aac-unavailable');
          if (FM.toast) FM.toast('Exporting WITHOUT SOUND: this browser cannot encode AAC', 6000);
          mix = null;
        } else if (FM._audioTrackDropped !== 'mix-silent') FM._audioTrackDropped = null;
      }
      const mixed = !!mix;
      let audioChunks = null, audioStats = null;
      if (mix) {
        audioChunks = [];
        try {
          await encodeAudio((chunk, meta) => audioChunks.push({ chunk: chunk, meta: meta }), mix);
        } catch (e) {
          if (e && e.message === 'CANCELLED') throw e;
          console.warn('[export] the soundtrack failed to encode: exporting video only', e);
          FM._audioTrackDropped = 'encode-failed';
          exportSay('Exporting WITHOUT SOUND: the soundtrack failed to encode', 'encode-failed');
          if (FM.toast) FM.toast('Exporting WITHOUT SOUND: the soundtrack failed to encode', 6000);
          mix = null; audioChunks = null;
        }
        if (mix && audioChunks && !audioChunks.length) {
          console.warn('[export] the audio encoder produced no chunks at all: exporting video only');
          FM._audioTrackDropped = 'encode-empty';
          exportSay('Exporting WITHOUT SOUND: the soundtrack came out empty', 'encode-empty');
          if (FM.toast) FM.toast('Exporting WITHOUT SOUND: the soundtrack came out empty', 6000);
          mix = null; audioChunks = null;
        }
        if (mix && audioChunks) {
          let bytes = 0; audioChunks.forEach(g => { bytes += g.chunk.byteLength || 0; });
          const lastC = audioChunks[audioChunks.length - 1].chunk;
          audioStats = { frames: audioChunks.length, bytes: bytes, seconds: ((lastC.timestamp || 0) + (lastC.duration != null ? lastC.duration : AAC_FRAME / mix.sampleRate * 1e6)) / 1e6, peak: await decodedPeak(audioChunks) };
        }
        if (FM._exportCancel) throw new Error('CANCELLED');
        if (mix) mix = { sampleRate: mix.sampleRate, channels: mix.channels };
      }
      try { exportCaches = (await prepareCaches(scene, fps, s => opts.onProgress && opts.onProgress(0, s, true), { from: start, to: end })) || []; } catch (e) { console.warn('cache prep failed', e); }
      if (FM._exportCancel) throw new Error('CANCELLED');
      releaseVideos = await holdVideoElements(scene, s => opts.onProgress && opts.onProgress(0, s, true));
      const frameDurUs = 1e6 / fps;
      const XR = FM.exportResume;
      let sig = null, saved = null;
      if (XR) {
        try {
          sig = XR.signature({ project: P, layers: scene.layers, w: outW, h: outH, fps: fps,
                               bitrate: bitrate, codec: codec, from: start, to: end,
                               frames: totalFrames, audio: mixed });
          saved = await XR.load(sig);
        } catch (e) { console.warn('resume lookup failed', e); sig = sig || null; saved = null; }
      }
      const sink = createMp4Sink('video/mp4');
      const muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.StreamTarget({ onData: sink.onData }),
        video: { codec: 'avc', width: outW, height: outH },
        audio: mix ? { codec: 'aac', numberOfChannels: mix.channels, sampleRate: mix.sampleRate } : undefined,
        fastStart: false,
      });
      let resumeFrom = 0, replayed = null, resumedPct = 0, resumedParts = 0;
      if (saved) {
        try {
          replayed = await XR.replayInto(muxer, saved);
        } catch (e) {
          console.warn('resume replay failed: discarding the saved render', e);
          try { await XR.clear(); } catch (e2) {}
          throw e;
        }
        if (replayed.chunks > 0) resumeFrom = Math.max(0, Math.min(totalFrames, XR.nextFrameForTs(replayed.lastTs, frameDurUs)));
        else { saved = null; replayed = null; }
      }
      if (resumeFrom > 0) {
        resumedPct = Math.round(resumeFrom / totalFrames * 100);
        resumedParts = replayed ? replayed.parts : 0;
        if (opts.onProgress) opts.onProgress(resumeFrom / totalFrames, 'Picking up where the last render stopped…', true);
        if (opts.onNote) opts.onNote('Picking up an interrupted export at ' + resumedPct + '%. ' +
          (resumedParts === 1 ? 'The part already rendered was kept'
                              : 'The ' + resumedParts + ' parts already rendered were kept') +
          ', so that time is not being spent again.');
        if (FM.toast) FM.toast('Picking up the interrupted export at ' + resumedPct + '%', 3000);
      } else if (XR && sig) {
        try { await XR.clear(); } catch (e) {}
      }

      recorder = (XR && sig)
        ? XR.createRecorder(sig, { parts: replayed ? replayed.parts : 0, bytes: replayed ? replayed.bytes : 0,
                                   lastTs: replayed ? replayed.lastTs : -1,
                                   config: saved ? saved.config : null })
        : null;
      let vidErr = null;
      const vw = encWatch();
      vw.size = async () => { const fits = await largestMp4Size(outW, outH, fps, bitrate); return { w: outW, h: outH, fitW: fits ? fits.w : 0, fitH: fits ? fits.h : 0, custom: custom, stalled: true }; };
      encoder = new VideoEncoder({
        output: (chunk, meta) => { vw.out(); muxer.addVideoChunk(chunk, meta); if (recorder) recorder.add(chunk, meta); },
        error: e => { vidErr = e; died = e; vw.error = e; console.error('video encode', e); },
      });
      encoder.configure({ codec, width: outW, height: outH, bitrate, framerate: fps });
      const preroll = XR ? XR.prerollFrames(scene, fps, start + resumeFrom / fps) : 0;
      if (resumeFrom > 0 && preroll > 0) {
        const warmFrom = Math.max(0, resumeFrom - preroll);
        if (opts.onProgress) opts.onProgress(resumeFrom / totalFrames, 'Warming the effects back up at the join…', true);
        for (let f = warmFrom; f < resumeFrom; f++) {
          if (FM._exportCancel) { encoder.close(); throw new Error('CANCELLED'); }
          const t = start + f / fps;
          await seekAllVideos(scene, t);
          FM.renderScene(projCtx, scene, t);
          await nextTick();
        }
      }

      for (let f = resumeFrom; f < totalFrames; f++) {
        if (FM._exportCancel) { encoder.close(); throw new Error('CANCELLED'); }
        const t = start + f / fps;
        await seekAllVideos(scene, t);
        FM.renderScene(projCtx, scene, t);
        blit(outCtx);
        if (!poster && opts.onReady) {
          try {
            poster = document.createElement('canvas');
            const pk = Math.min(1, 320 / Math.max(outW, outH));
            poster.width = Math.max(1, Math.round(outW * pk));
            poster.height = Math.max(1, Math.round(outH * pk));
            poster.getContext('2d').drawImage(outCanvas, 0, 0, poster.width, poster.height);
          } catch (e) { poster = null; }
        }
        const frame = new VideoFrame(outCanvas, { timestamp: Math.round(f * frameDurUs), duration: Math.round(frameDurUs) });
        try { encoder.encode(frame, { keyFrame: f % (fps * 2) === 0 || f === resumeFrom }); } finally { frame.close(); }
        if (encoder.encodeQueueSize > 8) await encWait(encoder, vw, { done: () => encoder.encodeQueueSize <= 8, what: 'video' });
        if (vidErr) throw vidErr;
        await nextTick();
        tally(f + 1, totalFrames, fps);
        if (opts.onProgress) opts.onProgress((f + 1) / totalFrames, mix ? 'audio + video' : 'video');
      }

      freeExportCaches(exportCaches); exportCaches = [];
      await encWait(encoder, vw, { p: encoder.flush(), what: 'video' });
      if (vidErr) throw vidErr;
      encoder.close();
      reportSeekWatch();
      if (releaseVideos) { releaseVideos(); releaseVideos = null; }
      if (recorder) { try { await recorder.settle(); } catch (e) {} }
      if (audioChunks) { for (const a of audioChunks) muxer.addAudioChunk(a.chunk, a.meta); audioChunks = null; }
      muxer.finalize();
      const outBlob = sink.finish();
      const outName = (opts.name || 'freemotion-export') + '.mp4';
      let fileAac = null;
      if (mix) {
        try { fileAac = await fileAacCheck(outBlob, mix.sampleRate, mix.channels); }
        catch (e) { fileAac = { ok: null, why: 'could not be read: ' + ((e && e.message) || e) }; }
        if (fileAac.ok === false) {
          console.warn('[export] the finished file’s audio track cannot be decoded: ' + fileAacLine(fileAac));
          FM._audioTrackDropped = 'track-undecodable';
          exportSay('This file has NO SOUND: its audio track cannot be played', 'track-undecodable');
          if (FM.toast) FM.toast('This file has NO SOUND: its audio track cannot be played', 6000);
        }
      }
      const trackBad = !!(fileAac && fileAac.ok === false);
      if (typeof opts.onReady === 'function') {
        try {
          const rep = [
            'FreeMotion export report',
            'when       ' + new Date().toISOString(),
            'file       ' + outName + '  ' + Math.round(outBlob.size / 1024) + ' KB',
            'video      ' + outW + 'x' + outH + ' @' + fps + 'fps, ' + Math.max(0, end - start).toFixed(2) + 's',
            'audio      ' + (mix ? 'TRACK WRITTEN' + (audioStats ? ' · ' + audioStats.frames + ' frames · ' + (audioStats.bytes / 1024).toFixed(1) + ' KB · ' + audioStats.seconds.toFixed(2) + 's' : '') : 'NO TRACK'),
            'decoded peak ' + (audioStats ? (audioStats.peak == null ? '- (could not be measured on this browser)' : audioStats.peak.toFixed(3)) : '-'),
            'aac desc   ' + (mix ? aacDescLine(FM._lastAacDesc) : '-'),
            'file audio ' + (mix ? fileAacLine(fileAac) : '-'),
            'dropped    ' + (FM._audioTrackDropped || 'no'),
            'mix peak   ' + (FM._lastMixRawPeak == null ? '-' : FM._lastMixRawPeak.toFixed(3)) +
              (FM._lastMixGain != null && FM._lastMixGain < 1 ? '  (limited: x' + FM._lastMixGain.toFixed(3) + ' at the loudest overlap only)' : ''),
            'drops      ' + JSON.stringify(FM._lastAudioDrops || []),
            'suppressed ' + JSON.stringify(FM._lastAudioSuppressed || []),
            'AAC encode ' + (typeof AudioEncoder === 'undefined' ? 'AudioEncoder MISSING in this browser' : 'AudioEncoder present'),
            'canvas fx  ' + (FM.fxHealth ? FM.fxHealth().line : '?'),
            'resumed    ' + (resumedPct > 0 ? 'YES, picked up at ' + resumedPct + '% from ' + resumedParts + ' saved part' + (resumedParts === 1 ? '' : 's') : 'no (rendered start to finish)'),
            'protected  ' + (!recorder ? 'NO, crash-resume is not available in this browser'
                            : recorder.recording ? 'yes, the whole way'
                            : recorder.capped ? 'up to the 512MB cap, then stopped saving on purpose (the render itself was never at risk)'
                            : 'NO, protection stopped part-way: the store refused a write (out of space, or private browsing)'),
            'device     ' + (navigator.userAgent || '').slice(0, 120),
          ].join('\n');
          localStorage.setItem('fm.lastExportReport', rep);
        } catch (e) {}
        await opts.onReady({
          blob: outBlob, name: outName, poster: poster,
          width: outW, height: outH, fps: fps, seconds: Math.max(0, end - start),
          hasAudio: !!mix && !trackBad, audioDropped: FM._audioTrackDropped || null,
          audioMissing: (FM._lastAudioDrops || []).slice(),
          resumedPct: resumedPct, resumedParts: resumedParts,
          thinned: (FM._exportThinned || []).slice(),
          protected: !recorder ? null : (recorder.recording ? true : recorder.capped ? 'capped' : false),
          save: () => deliver(outBlob, outName),
        });
      } else {
        await deliver(outBlob, outName);
      }
      delivered = true;
      } catch (err) {
        const e = died || err;
        if (recorder && !FM._exportCancel) { try { await recorder.settle(); } catch (e2) {} }
        if (e && typeof e === 'object') {
          e.fmDied = !!died; e.fmOf = totalFrames;
          e.fmKept = (recorder && recorder.parts) ? Math.min(totalFrames, FM.exportResume.nextFrameForTs(recorder.lastTs, 1e6 / fps)) : 0;
        }
        throw e;
      } finally {
        tally(0, 0, 0);
        freeExportCaches(exportCaches);
        shutCodec(encoder);
        if (releaseVideos) releaseVideos();
        FM._exporting = false;
        if (FM.releaseScratch) FM.releaseScratch();
        if (FM.exportResume && (delivered || FM._exportCancel)) {
          if (recorder) { try { await recorder.stop(); } catch (e) {} }
          try { await FM.exportResume.clear(); } catch (e) {}
        }
      }
    },
    async runGif(opts) {
      endAudition();
      if (!FM.gifEncoder) throw new Error('NO_GIF_ENCODER');
      const scene = FM.scene, P = scene.project;
      const scale = opts.scale || 1, fps = Math.min(50, opts.fps || P.fps || 30);
      const custom = opts.outW > 0 && opts.outH > 0;
      let outW = Math.max(1, Math.round(custom ? opts.outW : P.width * scale));
      let outH = Math.max(1, Math.round(custom ? opts.outH : P.height * scale));
      const cap = opts.maxWidth || 640;
      const longest = Math.max(outW, outH);
      if (longest > cap) {
        const k = cap / longest;
        outW = Math.max(1, Math.round(outW * k));
        outH = Math.max(1, Math.round(outH * k));
      }
      const start = (opts.from != null) ? Math.max(0, opts.from) : 0;
      const end = (opts.to != null) ? Math.min(P.duration, opts.to) : P.duration;
      const totalFrames = Math.max(1, Math.round((end - start) * fps));
      FM._exportCancel = false;
      resetSeekWatch();
      tally(0, 0, 0);
      const projCanvas = document.createElement('canvas');
      projCanvas.width = P.width; projCanvas.height = P.height;
      projCanvas.__fmKeep = true;
      const projCtx = projCanvas.getContext('2d');
      const fit = custom ? FM.exportFitRect(P.width, P.height, outW, outH) : null;
      const blit = makeBlit(projCanvas, outW, outH, fit, stillBarFill(P));
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW; outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
      let exportCaches = [];
      const transparent = !!opts.transparent;
      FM._exporting = true;
      let releaseVideos = null;
      try {
        try { exportCaches = (await prepareCaches(scene, fps, s => opts.onProgress && opts.onProgress(0, s, true), { from: start, to: end })) || []; } catch (e) { console.warn('cache prep failed', e); }
        const memLoss = (FM._exportThinned || []).slice();
        if (FM._exportCancel) throw new Error('CANCELLED');
        releaseVideos = await holdVideoElements(scene, s => opts.onProgress && opts.onProgress(0, s, true));
        if (transparent) FM._exportTransparent = true;
        const gif = FM.gifEncoder.create(outW, outH, { transparent, dither: !!opts.dither, loop: true });
        const csAt = k => Math.round(k * 100 / fps);
        let poster = null;
        for (let f = 0; f < totalFrames; f++) {
          if (FM._exportCancel) throw new Error('CANCELLED');
          const t = start + f / fps;
          await seekAllVideos(scene, t);
          FM.renderScene(projCtx, scene, t);
          outCtx.clearRect(0, 0, outW, outH);
          blit(outCtx);
          if (!poster && opts.onReady) {
            try {
              poster = document.createElement('canvas');
              const pk = Math.min(1, 320 / Math.max(outW, outH));
              poster.width = Math.max(1, Math.round(outW * pk));
              poster.height = Math.max(1, Math.round(outH * pk));
              poster.getContext('2d').drawImage(outCanvas, 0, 0, poster.width, poster.height);
            } catch (e) { poster = null; }
          }
          const data = outCtx.getImageData(0, 0, outW, outH).data;
          gif.addFrame(data, (csAt(f + 1) - csAt(f)) * 10);
          tally(f + 1, totalFrames, fps);
          if (opts.onProgress) opts.onProgress((f + 1) / totalFrames, 'gif');
          await nextTick();
        }
        const blob = gif.finish();
        const name = (opts.name || 'freemotion-export') + '.gif';
        if (typeof opts.onReady === 'function') {
          freeExportCaches(exportCaches); exportCaches = [];
          if (releaseVideos) { releaseVideos(); releaseVideos = null; }
          FM._exportTransparent = false;
          await opts.onReady({ blob, name, poster, width: outW, height: outH, fps, seconds: Math.max(0, end - start),
            hasAudio: false, thinned: memLoss, save: () => deliver(blob, name) });
        } else await deliver(blob, name);
        return { thinned: memLoss };
      } finally {
        tally(0, 0, 0);
        if (releaseVideos) releaseVideos();
        FM._exportTransparent = false;
        freeExportCaches(exportCaches);
        FM._exporting = false;
        if (FM.releaseScratch) FM.releaseScratch();
      }
    },
    async runFrames(opts) {
      endAudition();
      if (!FM.zipWrite) throw new Error('NO_ZIP_WRITER');
      const scene = FM.scene, P = scene.project;
      const scale = opts.scale || 1, fps = opts.fps || P.fps || 30;
      const custom = opts.outW > 0 && opts.outH > 0;
      const outW = Math.max(1, Math.round(custom ? opts.outW : P.width * scale));
      const outH = Math.max(1, Math.round(custom ? opts.outH : P.height * scale));
      const start = (opts.from != null) ? Math.max(0, opts.from) : 0;
      const end = (opts.to != null) ? Math.min(P.duration, opts.to) : P.duration;
      const totalFrames = Math.max(1, Math.round((end - start) * fps));
      const estBytesPerFrame = outW * outH * 4;
      if (totalFrames > FRAMES_MAX || totalFrames * estBytesPerFrame > 2 * 1024 * 1024 * 1024) {
        const err = new Error('FRAMES_TOO_BIG');
        err.fmFrames = totalFrames; err.fmMax = FRAMES_MAX; err.fmOver = totalFrames > FRAMES_MAX ? 'frames' : 'memory';
        throw err;
      }
      FM._exportCancel = false;
      resetSeekWatch();
      tally(0, 0, 0);
      const projCanvas = document.createElement('canvas');
      projCanvas.width = P.width; projCanvas.height = P.height;
      projCanvas.__fmKeep = true;
      const projCtx = projCanvas.getContext('2d');
      const fit = custom ? FM.exportFitRect(P.width, P.height, outW, outH) : null;
      const blit = makeBlit(projCanvas, outW, outH, fit, stillBarFill(P));
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW; outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');

      let exportCaches = [];
      const transparent = !!opts.transparent;
      FM._exporting = true;
      let releaseVideos = null;
      try {
        try { exportCaches = (await prepareCaches(scene, fps, s => opts.onProgress && opts.onProgress(0, s, true), { from: start, to: end })) || []; } catch (e) { console.warn('cache prep failed', e); }
        const memLoss = (FM._exportThinned || []).slice();
        if (FM._exportCancel) throw new Error('CANCELLED');
        releaseVideos = await holdVideoElements(scene, s => opts.onProgress && opts.onProgress(0, s, true));
        if (transparent) FM._exportTransparent = true;
        const zip = FM.zipWrite.create();
        const base = opts.name || 'freemotion-export';
        let poster = null;
        for (let f = 0; f < totalFrames; f++) {
          if (FM._exportCancel) throw new Error('CANCELLED');
          const t = start + f / fps;
          await seekAllVideos(scene, t);
          FM.renderScene(projCtx, scene, t);
          outCtx.clearRect(0, 0, outW, outH);
          blit(outCtx);
          if (!poster && opts.onReady) {
            try {
              poster = document.createElement('canvas');
              const pk = Math.min(1, 320 / Math.max(outW, outH));
              poster.width = Math.max(1, Math.round(outW * pk));
              poster.height = Math.max(1, Math.round(outH * pk));
              poster.getContext('2d').drawImage(outCanvas, 0, 0, poster.width, poster.height);
            } catch (e) { poster = null; }
          }
          const blob = await new Promise(res => outCanvas.toBlob(res, 'image/png'));
          const buf = new Uint8Array(await blob.arrayBuffer());
          const idx = String(f).padStart(4, '0');
          zip.add(base + '_' + idx + '.png', buf);
          tally(f + 1, totalFrames, fps);
          if (opts.onProgress) opts.onProgress((f + 1) / totalFrames, 'frames');
        }
        const zipBlob = zip.finish();
        const name = base + '_frames.zip';
        if (typeof opts.onReady === 'function') {
          freeExportCaches(exportCaches); exportCaches = [];
          if (releaseVideos) { releaseVideos(); releaseVideos = null; }
          FM._exportTransparent = false;
          await opts.onReady({ blob: zipBlob, name, poster, width: outW, height: outH, fps, seconds: Math.max(0, end - start),
            hasAudio: false, thinned: memLoss, save: () => deliver(zipBlob, name) });
        } else await deliver(zipBlob, name);
        return { thinned: memLoss };
      } finally {
        tally(0, 0, 0);
        if (releaseVideos) releaseVideos();
        FM._exportTransparent = false;
        freeExportCaches(exportCaches);
        FM._exporting = false;
        if (FM.releaseScratch) FM.releaseScratch();
      }
    },
  };
})(window.FM);
