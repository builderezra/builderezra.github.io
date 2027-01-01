window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const MIN_CUE = 0.10;
  const DEFAULT_CUE = 2.0;
  function num(v, d) { const n = parseFloat(v); return isNaN(n) ? d : n; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function together(lists) {
    const all = [];
    lists.forEach((list, of) => {
      const had = all.slice();
      list.forEach(c => {
        let free = [[c.a, c.b]];
        had.forEach(o => { free = [].concat.apply([], free.map(([a, b]) => (o.b <= a || o.a >= b ? [[a, b]] : [[a, o.a], [o.b, b]].filter(p => p[1] > p[0])))); });
        const most = free.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
        if (most && most[1] - most[0] >= (c.b - c.a) / 2) all.push({ a: most[0], b: most[1], text: c.text, of: of });
      });
    });
    return all.sort((x, y) => x.a - y.a);
  }

  const C = {
    MIN_CUE: MIN_CUE,
    isTrack(layer) {
      return !!layer && layer.type === 'text' && Array.isArray(layer.captions) && layer.captions.length > 0;
    },
    cues(layer) { return (layer && Array.isArray(layer.captions)) ? layer.captions : []; },
    localTime(layer, t) { return (t == null ? (FM.time || 0) : t) - (layer.start || 0); },
    indexAt(layer, t) {
      const cues = C.cues(layer), lt = C.localTime(layer, t);
      let hit = -1;
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i];
        if (lt >= c.start && lt < c.end && (hit < 0 || c.start > cues[hit].start)) hit = i;
      }
      return hit;
    },
    cueAt(layer, t) { const i = C.indexAt(layer, t); return i < 0 ? null : C.cues(layer)[i]; },
    animSpan(cue, dur) {
      const D = dur > 0 ? dur : Infinity, s = num(cue && cue.start, 0), e = num(cue && cue.end, D);
      const from = (Number.isFinite(cue && cue.animFrom) && s <= 1e-3) ? Math.min(Math.max(0, s), cue.animFrom) : Math.max(0, s);
      const to = (Number.isFinite(cue && cue.animTo) && e >= D - 1e-3) ? Math.max(Math.min(D, e), cue.animTo) : Math.min(D, e);
      return { from: from, to: to };
    },
    wordTimes(layer, cue) { return FM.captionWordTimes ? FM.captionWordTimes(cue, null, layer && layer.duration) : []; },
    bakeWords(layer, force) {
      if (!FM.captionWordStarts) return 0;
      let n = 0;
      C.cues(layer).forEach(c => {
        if (!c) return;
        const words = String(c.text == null ? '' : c.text).match(/\S+/g) || [];
        if (!words.length) return;
        const w = c.words;
        const fits = Array.isArray(w) && w.length === words.length && w.every((v, i) => typeof v === 'number' && isFinite(v) && v >= 0 && (i === 0 || v >= w[i - 1]));
        if (fits && !force) return;
        const bare = Object.assign({}, c); delete bare.words;
        c.words = FM.captionWordStarts(bare, words, layer.duration);
        n++;
      });
      return n;
    },
    nearestIndex(layer, t) {
      const cues = C.cues(layer), lt = C.localTime(layer, t);
      let best = -1, bd = Infinity;
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i];
        const d = lt < c.start ? c.start - lt : lt > c.end ? lt - c.end : 0;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    },
    normalize(layer, edited) {
      const cues = C.cues(layer);
      const dur = layer.duration > 0 ? layer.duration : Infinity;
      cues.forEach(c => {
        const s = num(c.start, NaN), e = num(c.end, NaN);
        if (c !== edited && isFinite(s) && (s < 0 || s >= dur || e > dur)) {
          c.start = s;
          c.end = isFinite(e) && e >= s + MIN_CUE ? e : s + MIN_CUE;
          if (typeof c.text !== 'string') c.text = String(c.text == null ? '' : c.text);
          return;
        }
        c.start = clamp(num(c.start, 0), 0, isFinite(dur) ? Math.max(0, dur - MIN_CUE) : 1e9);
        c.end = num(c.end, c.start + MIN_CUE);
        if (isFinite(dur)) c.end = Math.min(c.end, dur);
        if (c.end < c.start + MIN_CUE) c.end = Math.min(c.start + MIN_CUE, isFinite(dur) ? dur : c.start + MIN_CUE);
        if (typeof c.text !== 'string') c.text = String(c.text == null ? '' : c.text);
      });
      cues.sort((a, b) => a.start - b.start || a.end - b.end);
      return cues;
    },
    cueRoom(layer, at, overlapOK) {
      const dur = layer.duration > 0 ? layer.duration : (at + DEFAULT_CUE);
      let start = clamp(num(at, 0), 0, Math.max(0, dur - MIN_CUE));
      C.cues(layer).forEach(c => { if (start >= c.start - 1e-6 && start < c.end - 1e-6) start = Math.min(c.end, Math.max(0, dur - MIN_CUE)); });
      let end = Math.min(start + DEFAULT_CUE, dur);
      let nextStart = Infinity;
      C.cues(layer).forEach(c => { if (c.start > start + 1e-6 && c.start < nextStart) nextStart = c.start; });
      if (isFinite(nextStart)) end = Math.min(end, Math.max(start + MIN_CUE, nextStart));
      if (end < start + MIN_CUE) end = start + MIN_CUE;
      const s = +start.toFixed(3), e = +end.toFixed(3);
      if (!overlapOK && C.cues(layer).some(c => num(c.start, 0) < e - 1e-6 && num(c.end, 0) > s + 1e-6)) return null;
      return { start: s, end: e };
    },
    addCue(layer, at, text, refuse) {
      if (!Array.isArray(layer.captions)) layer.captions = [];
      const r = C.cueRoom(layer, at, !refuse);
      if (!r) return -1;
      const cue = { start: r.start, end: r.end, text: text == null ? '' : String(text) };
      layer.captions.push(cue);
      C.normalize(layer);
      return layer.captions.indexOf(cue);
    },
    addAfter(layer, cue, text) {
      const cues = C.cues(layer);
      if (!cue || cues.indexOf(cue) < 0) return -1;
      const dur = layer.duration > 0 ? layer.duration : Infinity;
      const end = num(cue.end, 0);
      let next = dur, covered = false;
      cues.forEach(c => {
        if (c === cue) return;
        const cs = num(c.start, 0), ce = num(c.end, 0);
        if (cs >= end - 1e-6 && cs < next) next = cs;
        if (cs < end - 1e-6 && ce > end + 1e-6) covered = true;
      });
      if (!covered && next - end >= MIN_CUE - 1e-6) return C.addCue(layer, end, text, true);
      const s = Math.max(0, num(cue.start, 0)), ve = Math.min(end, dur);
      if (!(ve - s >= 2 * MIN_CUE - 1e-6)) return -1;
      const mid = +((s + ve) / 2).toFixed(3);
      if (cues.some(c => c !== cue && num(c.start, 0) < end - 1e-6 && num(c.end, 0) > mid + 1e-6)) return -1;
      const nc = { start: mid, end: +end.toFixed(3), text: text == null ? '' : String(text) };
      cue.end = mid;
      layer.captions.push(nc);
      C.normalize(layer);
      return layer.captions.indexOf(nc);
    },
    closeGaps(layer, look) {
      const dur = layer && layer.duration > 0 ? layer.duration : Infinity; let n = 0, to = -Infinity, last = null;
      C.cues(layer).filter(c => c.end > 0 && c.start < dur).sort((a, b) => a.start - b.start || a.end - b.end).forEach(c => {
        if (last && c.start - to > 1e-6) { n++; to = c.start; if (!look) last.end = c.start; }
        if (c.end > to) { to = c.end; last = c; }
      });
      return n;
    },
    makeTrack(layer) {
      const dur = layer.duration > 0 ? layer.duration : DEFAULT_CUE;
      layer.captions = [{ start: 0, end: Math.min(DEFAULT_CUE, dur), text: layer.text || '' }];
      layer.text = '';
      C.settle(layer);
      return layer.captions;
    },
    SIZE_DIV: 22, DOWN: 0.82,
    settle(layer) {
      if (!layer || layer.type !== 'text') return;
      const P = (FM.scene && FM.scene.project) || {}, W = P.width > 0 ? P.width : 1080, H = P.height > 0 ? P.height : 1920;
      const tr = layer.transform || (layer.transform = {}), s = Math.abs(Number(FM.evalProp ? FM.evalProp(tr.scale, FM.time || 0) : tr.scale)) || 1, k = s > 0.05 ? s : 1;
      const most = Math.max(1, Math.round(H / C.SIZE_DIV / k));
      if (!(Number(layer.fontSize) <= most)) layer.fontSize = most;
      const his = v => !!(FM.isAnimated && FM.isAnimated(v));
      if (!layer.parent) { if (!his(tr.x)) tr.x = W / 2; if (!his(tr.y)) tr.y = Math.round(H * C.DOWN); }
      C.giveWrap(layer);
    },
    WRAP_FRAC: 0.86,
    giveWrap(layer) {
      if (!layer || layer.type !== 'text' || Number(layer.wrapWidth) > 0) return;
      const P = FM.scene && FM.scene.project, W = (P && P.width > 0) ? P.width : 1080;
      const tr = layer.transform || {};
      const k = Math.abs(Number(FM.evalProp ? FM.evalProp(tr.scale, FM.time || 0) : tr.scale)) || 1;
      layer.wrapWidth = Math.max(20, Math.round(W * C.WRAP_FRAC / (k > 0.05 ? k : 1)));
    },
    audioSources() {
      return (FM.scene ? FM.scene.layers : []).filter(l => {
        if (l.type !== 'video') return false;
        const m = FM.media.get(l.id);
        return !!(m && m.file);
      });
    },
    sourceToLocal(capLayer, srcLayer, bufT) {
      const trim = srcLayer.trimStart || 0;
      const ramped = FM.isAnimated && FM.isAnimated(srcLayer.speed);
      const sp = ramped
        ? (FM.layerSourceAdvance(srcLayer, srcLayer.duration) / Math.max(0.01, srcLayer.duration))
        : FM.speedAt(srcLayer, srcLayer.start);
      const into = srcLayer.reversed
        ? (trim + (srcLayer.duration || 0) * sp - bufT) / Math.max(0.01, sp)
        : (bufT - trim) / Math.max(0.01, sp);
      const projT = (srcLayer.start || 0) + into;
      return projT - (capLayer.start || 0);
    },
    sourceWindow(srcLayer) {
      const trim = srcLayer.trimStart || 0;
      const adv = FM.layerSourceAdvance ? FM.layerSourceAdvance(srcLayer, srcLayer.duration || 0)
        : (srcLayer.duration || 0) * FM.speedAt(srcLayer, srcLayer.start);
      return { a: trim, b: trim + (isFinite(adv) ? adv : 0) };
    },
    segmentToLocal(capLayer, srcLayer, s, e) {
      const w = C.sourceWindow(srcLayer);
      const lo = Math.max(s, w.a), hi = Math.min(e, w.b);
      if (!(hi > lo)) return null;
      const x = C.sourceToLocal(capLayer, srcLayer, lo), y = C.sourceToLocal(capLayer, srcLayer, hi);
      return { a: Math.min(x, y), b: Math.max(x, y) };
    },
    fitCues(capLayer, raw, mode) {
      const out = { cues: [], start: capLayer.start || 0, duration: capLayer.duration || 0 };
      if (!raw || !raw.length) return out;
      if (mode !== 'project' && mode !== 'source') {
        const dur = capLayer.duration > 0 ? capLayer.duration : Infinity;
        raw.forEach(c => {
          let a = c.a, b = c.b;
          if (isFinite(dur)) { a = clamp(a, 0, dur); b = clamp(b, 0, dur); }
          else a = Math.max(0, a);
          if (b - a >= MIN_CUE) out.cues.push({ a: a, b: b, text: c.text });
        });
        return out;
      }
      let minA = 0, maxB = 0;
      raw.forEach(c => { if (c.a < minA) minA = c.a; if (c.b > maxB) maxB = c.b; });
      const capStart = capLayer.start || 0;
      let shift = Math.min(minA < 0 ? -minA : 0, Math.max(0, capStart)); if (shift && FM.fullEditor()) shift = capStart - FM.frames.time(FM.frames.last(capStart - shift));
      raw.forEach(c => {
        const a = Math.max(0, c.a + shift), b = c.b + shift;
        if (b - a >= MIN_CUE) out.cues.push({ a: a, b: b, text: c.text });
      });
      out.start = capStart - shift;
      out.duration = Math.max(capLayer.duration || 0, maxB + shift);
      return out;
    },
    besides(said, kept, by) {
      return [].concat(...said.map(c => kept.reduce((parts, k) => [].concat(...parts.map(p => (k.end + by <= p.a || k.start + by >= p.b ? [p]
        : [Object.assign({}, p, { b: k.start + by }), Object.assign({}, p, { a: k.end + by })].filter(q => q.b - q.a >= SHORT)))), [c])));
    },
    async detect(capLayer, srcLayer, onProgress, mode, more) {
      if (!FM.decodeAudio || !FM.detectSpeech) throw new Error('speech detection unavailable');
      const live0 = l => !!(l && FM.scene && Array.isArray(FM.scene.layers) && FM.layerById(FM.scene, l.id) === l);
      const capWasLive = live0(capLayer), clips = [srcLayer].concat(more || []).map(l => ({ l: l, live: live0(l), file: (FM.media.get(l.id) || {}).file }));
      const reread = l => (FM.scene && Array.isArray(FM.scene.layers)) ? FM.layerById(FM.scene, l.id) : null;
      const files = Array.from(new Set(clips.map(c => c.file))), said = new Map(); let failed = null;
      for (let i = 0; i < files.length; i++) {
        try {
          if (!files[i]) throw new Error('that clip has no media file');
          const buf = await FM.decodeAudio(files[i], { rate: 8000 });
          if (!buf) throw new Error('no decodable audio in that clip');
          said.set(files[i], await FM.detectSpeech(buf, { onProgress: p => { if (onProgress) onProgress(p, i + 1, files.length); } }));
        } catch (err) { failed = failed || err; }
        if (capWasLive && !reread(capLayer)) return { count: 0, gone: true, stats: {} };
      }
      if (!said.size) throw failed;
      if (capWasLive) capLayer = reread(capLayer);
      const heard = clips.filter(c => said.has(c.file)).map(c => ({ l: c.live ? reread(c.l) : c.l, res: said.get(c.file) })).filter(h => h.l);
      if (!heard.length) return { count: 0, gone: true, stats: {} };
      const swing = h => +((h.res.stats || {}).clipDbStd) || 0, most = heard.reduce((a, b) => (swing(b) > swing(a) ? b : a));
      const dur = capLayer.duration > 0 ? capLayer.duration : Infinity;
      const wasTrack = C.isTrack(capLayer);
      const old = C.cues(capLayer).filter(c => (c.text || '').trim());
      if (!old.length && (capLayer.text || '').trim()) old.push({ first: true, text: capLayer.text });
      const lists = heard.map(h => h.res.segments.map(s => C.segmentToLocal(capLayer, h.l, s.start, s.end)).filter(Boolean)), raw = together(lists);
      const fit = C.fitCues(capLayer, raw, mode);
      const moved = (+capLayer.start || 0) - fit.start;
      const kept = FM.fullEditor() ? old.filter(o => !o.first && !/^(First|Second) caption$/.test(o.text)) : [];
      if (kept.length) {
        kept.forEach(o => { old.splice(old.indexOf(o), 1); });
        fit.cues = C.besides(fit.cues, kept, moved); fit.duration = Math.max(fit.duration, (+capLayer.duration || 0) + moved);
      }
      const used = new Set();
      const cues = [];
      fit.cues.forEach(c => {
        const a = c.a, b = c.b;
        let bestI = -1, bestOv = 0;
        old.forEach((o, i) => {
          if (used.has(i)) return;
          const ov = o.first ? b - a : Math.min(b, o.end + moved) - Math.max(a, o.start + moved);
          if (ov > bestOv) { bestOv = ov; bestI = i; }
        });
        let text = '';
        if (bestI >= 0) { text = old[bestI].text; used.add(bestI); }
        cues.push({ start: +a.toFixed(3), end: +b.toFixed(3), text: text });
      });
      if (!cues.length && kept.length && raw.length) return { count: 0, kept: kept.length, stats: most.res.stats, from: [most.l] };
      if (!cues.length) return { count: 0, stats: most.res.stats, from: [most.l] };
      capLayer.start = fit.start;
      capLayer.duration = fit.duration;
      if (FM.fullEditor()) FM.frames.end(capLayer);
      capLayer.captions = cues;
      if (kept.length) {
        if (moved) kept.forEach(o => { ['start', 'end', 'animFrom', 'animTo'].forEach(k => { if (typeof o[k] === 'number') o[k] = +(o[k] + moved).toFixed(3); }); });
        capLayer.captions = cues.concat(kept);
      }
      capLayer.text = '';
      if (!wasTrack) C.settle(capLayer);
      C.normalize(capLayer);
      return { count: cues.length, kept: kept.length, stats: most.res.stats, from: heard.filter((h, i) => raw.some(c => c.of === i)).map(h => h.l) };
    },
  };
  FM.captions = C;
  const PAUSE = 1, SHORT = 0.6, LONG = 42, SUBS_MAX = 5000, SUBS_BYTES = 5 * 1024 * 1024;
  const CJK = '\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\uff66-\\uff9f', CJK_MARK = '\\u3001\\u3002\\uff01\\uff0c\\uff1f\\uff1a\\uff1b\\u300d\\u300f\\uff09';
  function scriptWords(text) {
    const re = new RegExp('[' + CJK + '][' + CJK_MARK + ']*\\s*|[^\\s' + CJK + ']+\\s*', 'g'), wide = new RegExp('^[' + CJK + ']');
    return (String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/^\s+/, '').match(re) || []).map(s => {
      const w = s.trim(), end = /\n/.test(s) || /[.!?…。！？]["'”’»)\]」』）]*$/.test(w) ? 2 : /[,;:–—、，；：]["'”’»)\]」』）]*$/.test(w) ? 1 : 0;
      return { s: s, n: wide.test(w) ? 2 : Array.from(w).length + (/\s$/.test(s) ? 1 : 0), end: end };
    });
  }
  const lettersOf = ws => ws.reduce((n, w) => n + w.n, 0), wordsOut = ws => ws.map(w => w.s).join('').replace(/\s+/g, ' ').trim();
  function cutAfter(ws, end) { const out = [[]]; ws.forEach(w => { out[out.length - 1].push(w); if (w.end >= end) out.push([]); }); return out.filter(p => p.length); }
  function halves(ws) {
    if (lettersOf(ws) <= LONG || ws.length < 2) return [ws];
    const half = lettersOf(ws) / 2; let n = 0, k = 1, by = Infinity;
    for (let i = 0; i < ws.length - 1; i++) { n += ws[i].n; if (Math.abs(n - half) < by) { by = Math.abs(n - half); k = i + 1; } }
    return halves(ws.slice(0, k)).concat(halves(ws.slice(k)));
  }
  function scriptPieces(ws, secs) {
    const per = secs / Math.max(1, lettersOf(ws)), out = [];
    cutAfter(ws, 2).forEach(sen => {
      if (lettersOf(sen) <= LONG) { out.push(sen); return; }
      let line = [];
      cutAfter(sen, 1).forEach(p => { if (line.length && lettersOf(line) + lettersOf(p) > LONG) { out.push.apply(out, halves(line)); line = []; } line = line.concat(p); });
      out.push.apply(out, halves(line));
    });
    for (let i = 0; out.length > 1 && i < out.length;) {
      if (lettersOf(out[i]) * per >= SHORT - 1e-9) { i++; continue; }
      const on = i < out.length - 1 && (!i || out[i][out[i].length - 1].end < 2 || lettersOf(out[i + 1]) <= lettersOf(out[i - 1])), at = on ? i : i - 1;
      out.splice(at, 2, out[at].concat(out[at + 1])); i = at;
    }
    return out;
  }

  Object.assign(C, {
    spread(script, said, long) {
      const ws = scriptWords(script), all = lettersOf(ws), out = [], blocks = [];
      if (!ws.length) return out;
      (said || []).filter(s => s && s.b > s.a).slice().sort((x, y) => x.a - y.a).forEach(s => { const last = blocks[blocks.length - 1]; if (last && s.a - last.b < PAUSE) last.b = Math.max(last.b, s.b); else blocks.push({ a: s.a, b: s.b }); });
      if (!blocks.length) blocks.push({ a: 0, b: Math.max(MIN_CUE, num(long, 0)) });
      const time = blocks.reduce((n, b) => n + b.b - b.a, 0);
      let from = 0, done = 0, gone = 0;
      blocks.forEach((b, k) => {
        gone += b.b - b.a;
        let to = ws.length;
        if (k < blocks.length - 1) {
          const want = all * gone / time, left = blocks.length - 1 - k, enough = ws.length - from > left;
          let n = done, best = Infinity; to = from;
          for (let i = from; i <= ws.length; i++) {
            const cost = Math.abs(n - want) - (i > from && ws[i - 1].end ? (ws[i - 1].end > 1 ? 18 : 9) : 0);
            if (cost < best && !(enough && (i === from || ws.length - i < left))) { best = cost; to = i; }
            if (i < ws.length) n += ws[i].n;
          }
        }
        const mine = ws.slice(from, to); from = to; done += lettersOf(mine);
        if (!mine.length) return;
        const sum = lettersOf(mine); let n = 0;
        scriptPieces(mine, b.b - b.a).forEach(p => {
          const s = b.a + (b.b - b.a) * n / sum; n += lettersOf(p);
          out.push({ start: +s.toFixed(3), end: +(b.a + (b.b - b.a) * n / sum).toFixed(3), text: wordsOut(p) });
        });
      });
      return out;
    },
    cutCue(layer, cue, at, look) {
      const s = cue ? num(cue.start, 0) : 0, e = cue ? num(cue.end, 0) : 0, text = String((cue && cue.text) || ''), words = text.match(/\S+/g) || [];
      if (C.cues(layer).indexOf(cue) < 0 || words.length < 2 || !(at - s >= MIN_CUE - 1e-6) || !(e - at >= MIN_CUE - 1e-6)) return null;
      if (look) return cue;
      const T = C.wordTimes(layer, cue), when = i => (T[i] ? T[i].s : s + (e - s) * i / words.length);
      let k = 1;
      for (let i = 2; i < words.length; i++) if (Math.abs(when(i) - at) < Math.abs(when(k) - at)) k = i;
      let i = 0, n = 0; const re = /\S+/g; while (n <= k) { i = re.exec(text).index; n++; }
      const tail = Object.assign({}, cue, { start: +at.toFixed(3), text: text.slice(i) }), own = FM.captionWordStarts ? FM.captionWordStarts(cue, words, layer.duration) : null;
      delete tail.animFrom; delete tail.words;
      if (own && own.length === words.length) { tail.words = words.slice(k).map((w, j) => Math.max(0, +(when(k + j) - tail.start).toFixed(3))); cue.words = own.slice(0, k); } else delete cue.words;
      cue.end = tail.start; cue.text = text.slice(0, i).trimEnd(); delete cue.animTo;
      layer.captions.push(tail);
      C.normalize(layer);
      return tail;
    },
    nextCue(layer, cue) { const cues = C.cues(layer).slice().sort((a, b) => a.start - b.start || a.end - b.end), i = cues.indexOf(cue); return i < 0 ? null : cues[i + 1] || null; },
    joinCue(layer, cue) {
      const b = C.nextCue(layer, cue);
      if (!b) return null;
      const says = c => String(c.text || '').match(/\S+/g) || [], A = says(cue), B = says(b), T = C.wordTimes(layer, cue).concat(C.wordTimes(layer, b)), own = A.length && FM.captionWordStarts ? FM.captionWordStarts(cue, A, layer.duration) : [];
      const zero = own.length && T[0] ? T[0].s - own[0] : num(cue.start, 0), w = T.map(x => Math.max(0, +(x.s - zero).toFixed(3)));
      cue.text = [cue.text, b.text].map(t => String(t || '').trim()).filter(Boolean).join(' ');
      cue.end = Math.max(num(cue.end, 0), num(b.end, 0));
      if (b.animTo != null) cue.animTo = b.animTo; else delete cue.animTo;
      if (w.length === A.length + B.length && w.length && w.every((v, i) => !i || v >= w[i - 1])) cue.words = w; else delete cue.words;
      layer.captions.splice(layer.captions.indexOf(b), 1);
      C.normalize(layer);
      return cue;
    },
    shiftFrom(layer) { return C.cues(layer).map(c => ({ c: c, start: c.start, end: c.end, animFrom: c.animFrom, animTo: c.animTo })); },
    shiftAll(layer, by, was) {
      (was || C.shiftFrom(layer)).forEach(o => { ['start', 'end', 'animFrom', 'animTo'].forEach(k => { if (typeof o[k] === 'number') o.c[k] = by ? +(o[k] + by).toFixed(3) : o[k]; }); });
      return layer;
    },
    SUBS_BYTES: SUBS_BYTES,
    readSubs(file) {
      const lines = String(file == null ? '' : file).slice(0, SUBS_BYTES).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n'), out = { cues: [], bad: 0, more: 0 };
      const one = '(?:(\\d{1,3}):)?(\\d{1,2}):(\\d{1,2})[.,](\\d{1,3})', T = new RegExp('^\\s*' + one + '\\s*-->\\s*' + one + '(?:\\s.*)?$');
      const sec = (m, i) => (+m[i] || 0) * 3600 + +m[i + 1] * 60 + +m[i + 2] + +(m[i + 3] + '00').slice(0, 3) / 1000;
      const plain = s => s.replace(/<\/?[a-z][^<>]*>|<\d[\d:.]*>|\{\\[^{}]*\}/gi, '').replace(/&(amp|lt|gt|nbsp|quot|lrm|rlm);/g, (all, k) => ({ amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', lrm: '', rlm: '' }[k])).trim();
      let i = 0, head = true;
      while (i < lines.length) {
        if (!lines[i].trim()) { i++; continue; }
        const from = i; while (i < lines.length && lines[i].trim()) i++;
        const block = lines.slice(from, i), at = []; block.forEach((l, k) => { if (T.test(l)) at.push(k); });
        const skip = head ? /^WEBVTT/.test(block[0]) : false; head = false;
        if (!at.length) { if (!skip && !/^(NOTE|STYLE|REGION)(\s|$)/.test(block[0])) out.bad++; continue; }
        at.forEach((k, j) => {
          const m = T.exec(block[k]), a = sec(m, 1), b = sec(m, 5), stop = j + 1 < at.length ? at[j + 1] - (/^\s*\d+\s*$/.test(block[at[j + 1] - 1]) && at[j + 1] - 1 > k ? 1 : 0) : block.length;
          if (!(b > a)) { out.bad++; return; }
          const text = block.slice(k + 1, stop).map(plain).filter(Boolean).join('\n');
          if (!text) return;
          if (out.cues.length >= SUBS_MAX) { out.more++; return; }
          out.cues.push({ start: a, end: Math.max(b, a + MIN_CUE), text: text });
        });
      }
      out.cues.sort((x, y) => x.start - y.start || x.end - y.end);
      return out;
    },
    async speech(layer, tell) {
      const all = C.audioSources(), named = all.find(l => l.id === FM._capSrcId), fileOf = l => (FM.media.get(l.id) || {}).file, asked = new Set();
      const from = (FM._capScope === 'source' && named ? [named] : (named ? [named] : []).concat(all.filter(l => l !== named))).filter(l => !FM.hasAudioTrack || FM.hasAudioTrack(l) !== false);
      for (const l of from) {
        const file = fileOf(l);
        if (!file || asked.has(file)) continue;
        asked.add(file);
        const copy = Object.assign(JSON.parse(JSON.stringify(layer)), { text: '', captions: [{ start: 0, end: MIN_CUE, text: '' }] });
        try { if ((await C.detect(copy, l, tell, 'clip', from.filter(o => o !== l && fileOf(o) === file))).count) return C.cues(copy).map(c => ({ a: c.start, b: c.end })); } catch (e) { }
      }
      return [];
    },
    lights: layer => (layer.effects || []).filter(e => e && e.type === 'wordhighlight'),
    lit: layer => C.lights(layer).filter(e => e.enabled !== false).pop() || null,
    lookOf(layer) { const T = FM.captionLooks, key = T ? T.of(layer) : '', l = key && T.list.find(x => x.key === key); return l && l.hl && !C.lit(layer) ? '' : key; },
    wear(layer, key) {
      const T = FM.captionLooks; if (!T) return false;
      const copy = o => JSON.parse(JSON.stringify(o)), now = T.of(layer), was = layer.capWas, grad = layer.fillGradient, light = key && T.list.some(l => l.key === key && l.hl);
      const fields = o => { const t = T.list[0].text, out = {}; Object.keys(t).forEach(k => { if (o && o[k] != null && (typeof o[k] === typeof t[k] || FM.isAnimated(o[k]))) out[k] = copy(o[k]); }); return out; };
      const put = k => { if (T.of(layer) !== k) (T.plan(null, layer.id, k).writes || []).forEach(w => w()); };
      if (key ? C.lookOf(layer) === key : !was && !now) return false;
      FM.textBox(layer, () => {
        if (key) {
          if (!was && now !== key) { layer.capWas = { look: now, text: fields(layer) }; if (grad && grad.enabled) layer.capWas.grad = true; }
          put(key); if (light) C.lights(layer).pop().enabled = true;
          if (grad) grad.enabled = false;
          return;
        }
        put(was && T.list.some(l => l.key === was.look) ? was.look : 'clean');
        Object.assign(layer, fields(was ? was.text : FM.makeLayer('text', {})));
        if (was && was.grad && grad) grad.enabled = true;
        delete layer.capWas;
      });
      if (!key) FM.storage._sanitizeLayers([layer]);
      return true;
    },
    putScript(layer, cues) {
      const was = C.isTrack(layer);
      layer.captions = cues.map(c => ({ start: c.start, end: c.end, text: c.text })); layer.text = '';
      if (!was) C.settle(layer);
      C.normalize(layer);
      return layer.captions.length;
    },
    putSubs(layer, cues) {
      const from = layer.start || 0, was = C.isTrack(layer), fit = C.fitCues(layer, cues.map(c => ({ a: c.start - from, b: c.end - from, text: c.text })), 'project');
      if (!fit.cues.length) return 0;
      layer.start = fit.start; layer.duration = fit.duration;
      if (FM.fullEditor()) FM.frames.end(layer);
      layer.captions = fit.cues.map(c => ({ start: +c.a.toFixed(3), end: +c.b.toFixed(3), text: c.text }));
      layer.text = '';
      if (!was) C.settle(layer);
      C.normalize(layer);
      return layer.captions.length;
    },
    writeSubs(layer) {
      const from = layer.start || 0, long = layer.duration > 0 ? layer.duration : Infinity, two = n => String(n).padStart(2, '0');
      const say = t => { const ms = Math.max(0, Math.round(t * 1000)); return two(Math.floor(ms / 3600000)) + ':' + two(Math.floor(ms / 60000) % 60) + ':' + two(Math.floor(ms / 1000) % 60) + ',' + String(ms % 1000).padStart(3, '0'); };
      return C.cues(layer).filter(c => String(c.text || '').trim() && c.end > 0 && c.start < long).slice().sort((a, b) => a.start - b.start || a.end - b.end).map((c, i) =>
        (i + 1) + '\r\n' + say(from + Math.max(0, c.start)) + ' --> ' + say(from + Math.min(long, c.end)) + '\r\n' + String(c.text).trim().split(/\s*\n\s*/).join('\r\n') + '\r\n').join('\r\n');
    }
  });
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function commitH() { if (FM.history) FM.history.commit(); }
  function refreshAll(container, layer) {
    FM.captionsEditor.mount(container, layer);
    FM.requestRender();
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    if (FM.textEdit && FM.textEdit.cuesChanged) FM.textEdit.cuesChanged();
  }
  let gripDownListening = false;
  function listenForGripDown() {
    if (gripDownListening) return;
    document.addEventListener('pointerdown', ev => {
      const grip = ev.target && ev.target.closest && ev.target.closest('.cap-grip');
      if (grip && grip._capPointerDown) grip._capPointerDown(ev);
    }, true);
    gripDownListening = true;
  }
  function capLooks(layer, container) {
    const from = FM.captionLooks && FM.simpleTools && FM.simpleTools.looksGrid; if (!from) return null;
    const strip = el('div', 'cap-looks'), now = C.lookOf(layer);
    const wear = key => { if (C.wear(layer, key)) { refreshAll(container, layer); commitH(); } };
    const none = el('button', ''); none.dataset.look = ''; none.append(el('span', ''), el('span', '', 'None'));
    none.firstChild.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M6.8 17.2 17.2 6.8"/></svg>';
    none.addEventListener('click', () => wear(''));
    [none].concat(Array.from(from('captions', wear).children)).forEach(b => {
      const key = b.dataset.look, on = key ? key === now : !now && !layer.capWas;
      b.className = 'cap-look' + (on ? ' on' : ''); b.type = 'button'; b.firstChild.className = 'cap-look-plate'; b.lastChild.className = 'cap-look-n';
      delete b.dataset.tool; b.setAttribute('aria-pressed', String(on));
      strip.appendChild(b);
    });
    strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Looks');
    strip.addEventListener('scroll', () => { container._looksAt = strip.scrollLeft; }, { passive: true });
    return strip;
  }
  function capTools(layer, container) {
    const box = el('div', 'cap-tools'), done = () => { refreshAll(container, layer); FM.requestRender(); commitH(); }, say = m => { if (FM.toast) FM.toast(m); };
    const key = (name, words, title, run) => { const b = el('button', 'cap-tool', words); b.type = 'button'; b.title = title; b.dataset.captool = name; b.addEventListener('click', run); return b; };
    const row = (...keys) => { const r = el('div', 'cap-tools-row'); r.append(...keys); box.appendChild(r); return r; };
    const here = () => { const i = C.indexAt(layer, FM.time); if (i < 0) say('No caption at the playhead'); return i < 0 ? null : layer.captions[i]; };
    const script = el('div', 'cap-script'), words = document.createElement('textarea'); let before = '';
    script.hidden = true; words.rows = 5; words.placeholder = 'Paste the script'; words.setAttribute('aria-label', 'Script');
    const open = key('script', 'Paste script', 'Spread a whole script over the speech', () => {
      script.hidden = !script.hidden; open.setAttribute('aria-expanded', String(!script.hidden));
      if (script.hidden) return;
      words.value = before = C.isTrack(layer) ? C.cues(layer).map(c => String(c.text || '').trim()).filter(Boolean).join('\n') : String(layer.text || '');
      words.focus();
    });
    open.setAttribute('aria-expanded', 'false');
    const spread = key('spread', 'Done', 'Spread these words over the speech', async () => {
      if (!words.value.trim()) { say('No words yet'); return; }
      if (words.value === before && C.isTrack(layer)) { open.click(); return; }
      spread.disabled = true; spread.textContent = 'Listening…';
      const said = await C.speech(layer), now = FM.layerById(FM.scene, layer.id);
      spread.disabled = false; spread.textContent = 'Done';
      if (!now) { say('Nothing added. The captions are gone'); return; }
      layer = now;
      const n = C.putScript(now, C.spread(words.value, said, now.duration));
      done(); say(n + (n === 1 ? ' caption' : ' captions') + (said.length ? '' : ', no speech heard'));
    });
    script.append(words, spread); row(open); box.appendChild(script);
    if (FM._spokenRows) box.appendChild(FM._spokenRows(layer));
    const at = row(el('span', 'cap-tools-lbl', 'Words at once'));
    at.setAttribute('role', 'radiogroup'); at.setAttribute('aria-label', 'Words at once');
    [[1, 'One'], [2, 'Two'], [3, 'Three'], [0, 'Line']].forEach(w => {
      const on = (layer.capWords || 0) === w[0], b = key('words' + w[0], w[1], w[0] ? w[1] + ' at a time' : 'The whole line', () => { if (w[0]) layer.capWords = w[0]; else delete layer.capWords; done(); });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
      at.appendChild(b);
    });
    row(key('cut', 'Cut', 'Cut the caption at the playhead', () => { const c = here(); if (!c) return; if (C.cutCue(layer, c, C.localTime(layer, FM.time))) done(); else say(/\S\s+\S/.test(c.text || '') ? 'Too close to its end' : 'One word cannot be cut'); }),
      key('join', 'Join', 'Join the caption at the playhead with the next one', () => { const c = here(); if (!c) return; if (C.joinCue(layer, c)) done(); else say('No caption after this one'); }),
      key('open', 'Open .srt', 'Open a subtitle file', () => pick.click()), key('save', 'Save .srt', 'Save the captions as a subtitle file', () => {
        const file = C.writeSubs(layer);
        if (!file) { say('No words to save'); return; }
        const url = URL.createObjectURL(new Blob([file], { type: 'application/x-subrip' })), a = document.createElement('a');
        a.href = url; a.download = (String((FM.scene && FM.scene.project && FM.scene.project.name) || '').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 80) || 'captions') + '.srt';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }));
    const pick = document.createElement('input');
    pick.type = 'file'; pick.accept = '.srt,.vtt'; pick.hidden = true;
    pick.addEventListener('change', async () => {
      const f = pick.files && pick.files[0];
      if (!f) return;
      if (f.size > C.SUBS_BYTES) { say('That file is too big'); return; }
      let r = null;
      try { r = C.readSubs(await f.text()); } catch (e) { say('That file cannot be read'); return; }
      const now = FM.layerById(FM.scene, layer.id);
      if (!now) return;
      const n = C.putSubs(now, r.cues), lost = r.bad + r.more;
      if (!n) { say('No captions in that file'); return; }
      layer = now; done();
      say(n + (n === 1 ? ' caption' : ' captions') + ' opened' + (lost ? ', ' + lost + ' left out' : ''));
    });
    box.appendChild(pick);
    if (FM._rangeRow) {
      let by = 0, was = null;
      box.appendChild(FM._rangeRow('Shift all (s)', () => by, v => { was = was || C.shiftFrom(layer); by = v; C.shiftAll(layer, v, was); }, -3, 3, 0.05, () => { by = 0; was = null; refreshAll(container, layer); }));
    }
    return box;
  }

  FM.captionsEditor = {
    redraw(row, layer) { const page = row.closest('.cap-tools'); if (page && page.parentNode) refreshAll(page.parentNode, layer); },
    mount(container, layer) {
      container.innerHTML = '';
      container._capDrawn = (layer && Array.isArray(layer.captions)) ? { layer: layer, cues: layer.captions.slice() } : null;
      if (!layer || !Array.isArray(layer.captions)) return;
      listenForGripDown();
      container.appendChild(FM.captionsEditor.detectRow(layer, () => refreshAll(container, layer)));
      if (FM._fullLook && FM._fullLook()) {
        const looks = capLooks(layer, container), at = container._looksAt;
        if (looks) { container.insertBefore(looks, container.firstChild); if (at) looks.scrollLeft = at; }
        container.appendChild(capTools(layer, container));
      }

      layer.captions.forEach((c) => {
        const row = el('div', 'cap-row');
        const t = el('button', 'cap-text' + ((c.text || '').trim() ? '' : ' cap-empty'));
        t.type = 'button';
        t.textContent = (c.text || '').trim() || 'Empty';
        t.title = 'Edit this cue’s text';
        t.addEventListener('click', () => {
          FM.timeline.seekCue(layer, c);
          if (FM.selectLayer) FM.selectLayer(layer.id);
          if (FM.textEdit) FM.textEdit.start(layer.id, { selectAll: true, cue: c });
        });
        const shown = v => String(+(+v || 0).toFixed(2));
        const room = () => (layer.duration > 0 ? layer.duration : Infinity);
        const s = document.createElement('input');
        s.type = 'number'; s.className = 'cap-time'; s.step = '0.1'; s.value = shown(c.start); s.title = 'Start (s)';
        s.addEventListener('input', () => { c.start = num(s.value, c.start); FM.requestRender(); });
        s.addEventListener('change', () => {
          const hi = Math.max(0, Math.min(num(c.end, Infinity), room()) - MIN_CUE);
          c.start = clamp(num(s.value, c.start), 0, isFinite(hi) ? hi : 1e9);
          C.normalize(layer, c); refreshAll(container, layer); commitH();
        });

        const e = document.createElement('input');
        e.type = 'number'; e.className = 'cap-time'; e.step = '0.1'; e.value = shown(c.end); e.title = 'End (s)';
        e.addEventListener('input', () => { c.end = num(e.value, c.end); FM.requestRender(); });
        e.addEventListener('change', () => {
          const lo = Math.max(0, num(c.start, 0)) + MIN_CUE;
          c.end = clamp(num(e.value, c.end), lo, Math.max(lo, room()));
          C.normalize(layer, c); refreshAll(container, layer); commitH();
        });
        const grip = el('button', 'cap-grip'); grip.type = 'button';
        grip.title = 'Drag to make this caption longer or shorter';
        grip.setAttribute('aria-label', 'Drag to change how long this caption lasts');
        { const mark = FM.drawnIcon && FM.drawnIcon('move'); if (mark) grip.appendChild(mark); }
        (function () {
          let id = null, x0 = 0, end0 = 0;
          let head = false, start0 = 0;
          const SEC_PER_PX = 0.02;
          grip._capPointerDown = (ev) => {
            id = ev.pointerId; x0 = ev.clientX; end0 = c.end;
            const box = grip.getBoundingClientRect();
            start0 = c.start; head = !!(FM._fullLook && FM._fullLook()) && box.width > 0 && ev.clientX < box.left + box.width / 2;
            try { grip.setPointerCapture(id); } catch (_) {}
            ev.preventDefault(); ev.stopPropagation();
          };
          grip.addEventListener('pointermove', (ev) => {
            if (id === null || ev.pointerId !== id) return;
            if (head) {
              c.start = +Math.max(0, Math.min(c.end - 0.1, start0 + (ev.clientX - x0) * SEC_PER_PX)).toFixed(3);
              s.value = shown(c.start); FM.requestRender(); ev.preventDefault();
              return;
            }
            const dur = layer.duration > 0 ? layer.duration : Infinity;
            let v = end0 + (ev.clientX - x0) * SEC_PER_PX;
            if (isFinite(dur)) v = Math.min(v, dur);
            v = Math.max(v, c.start + 0.1);
            c.end = +v.toFixed(3);
            e.value = shown(c.end);
            FM.requestRender();
            ev.preventDefault();
          });
          const done = (ev) => {
            if (id === null || (ev && ev.pointerId !== id)) return;
            try { grip.releasePointerCapture(id); } catch (_) {}
            id = null;
            C.normalize(layer); refreshAll(container, layer); commitH();
          };
          grip.addEventListener('pointerup', done);
          grip.addEventListener('pointercancel', done);
        })();
        const del = el('button', 'cap-del', '✕');
        if (FM.drawnX) FM.drawnX(del, 18);
        del.type = 'button'; del.title = 'Delete caption'; del.setAttribute('aria-label', 'Delete caption');
        del.addEventListener('click', () => {
          const k = layer.captions.indexOf(c);
          if (k >= 0) layer.captions.splice(k, 1);
          refreshAll(container, layer); commitH();
        });

        if (FM._fullLook && FM._fullLook()) { grip.classList.add('cap-grip-two'); grip.title = 'Drag either end'; grip.setAttribute('aria-label', 'Drag to change when this caption starts or ends'); }
        const times = el('div', 'cap-times'); times.append(s, e, grip);
        row.append(t, times, del);
        container.appendChild(row);
      });

      const add = el('button', 'btn cap-add', '+ Add cue at playhead');
      add.type = 'button'; add.setAttribute('aria-label', 'Add cue at playhead');
      { const P = FM.newLook && FM.newLook.on && FM.newLook.on() && FM.simpleTools && FM.simpleTools.ICON && FM.simpleTools.ICON.plus;
        if (P) {
          const tpl = document.createElement('template');
          tpl.innerHTML = '<svg class="cap-add-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + P + '</svg>';
          add.textContent = 'Add cue at playhead'; add.prepend(tpl.content.firstChild);
        } }
      add.addEventListener('click', () => {
        if (C.addCue(layer, Math.max(0, C.localTime(layer, FM.time)), null, true) < 0) { if (FM.toast) FM.toast('No room for a new caption at the playhead', 2400); return; }
        refreshAll(container, layer); commitH();
      });
      container.appendChild(add);
      if (layer.captions.length > 1 && FM.fullEditor()) {
        const close = el('button', 'btn cap-close'); close.type = 'button'; close.disabled = !C.closeGaps(layer, true);
        close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 5v14M20.5 5v14M6.5 12h4M8.4 9.6l2.4 2.4-2.4 2.4M17.5 12h-4M15.6 9.6 13.2 12l2.4 2.4"/></svg>';
        close.appendChild(el('span', '', 'Close gaps'));
        close.addEventListener('click', () => { if (C.closeGaps(layer)) { refreshAll(container, layer); commitH(); } });
        container.appendChild(close);
      }
    },
    detectRow(layer, rerender) {
      const wrap = el('div', 'cap-detect');
      const sources = C.audioSources();
      const scope = document.createElement('select');
      scope.className = 'cap-scope';
      [['clip', 'Just this caption clip'], ['project', 'The whole project'], ['source', 'One audio clip…']]
        .forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (v === (FM._capScope || 'clip')) o.selected = true; scope.appendChild(o); });
      wrap.appendChild(scope);

      let sel = null;
      if (sources.length) {
        sel = document.createElement('select');
        sel.className = 'cap-src';
        sources.forEach(l => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.name || 'Clip'; if (l.id === FM._capSrcId) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', () => { FM._capSrcId = sel.value; });
        wrap.appendChild(sel);
      }
      const syncScope = () => {
        FM._capScope = scope.value;
        if (sel) sel.classList.toggle('hidden', scope.value !== 'source');
      };
      scope.addEventListener('change', syncScope);
      syncScope();
      const btn = el('button', 'btn cap-detect-btn');
      btn.innerHTML = '<svg class="cap-detect-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5h-6L7 19.8V16h-.5A2.5 2.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4z"/><path d="M8.5 9v2M11 7.5v5M13.5 8.5v3M16 9.3v1.4"/></svg>';
      const lab = el('span', 'cap-detect-l', 'Detect speech'); btn.appendChild(lab);
      btn.title = 'Find where someone is talking and lay down empty cues at those times, all on this device';
      if (!sources.length) { btn.disabled = true; btn.title = 'Import a video or audio clip first. Detection reads that clip’s audio'; }
      btn.addEventListener('click', async () => {
        const mode = scope.value;
        const chosen = (mode === 'source' && sel) ? sel.value : (FM._capSrcId || (sources[0] && sources[0].id));
        const src = sources.find(l => l.id === chosen) || sources[0];
        if (!src) return;
        const ordered = (mode === 'source') ? [src] : [src].concat(sources.filter(l => l.id !== src.id));
        const queue = ordered.filter(l => !FM.hasAudioTrack || FM.hasAudioTrack(l) !== false);
        if (!queue.length) {
          if (FM.toast) FM.toast('No sound in “' + (src.name || 'that clip') + '”. Choose a clip with sound', 5000);
          return;
        }
        btn.disabled = true;
        const label = lab.textContent;
        lab.textContent = 'Decoding…';
        try {
          const fileOf = l => (FM.media.get(l.id) || {}).file, all = new Set(queue.map(fileOf)).size, done = new Set();
          let r = null, used = null, firstError = null;
          for (const cand of queue) {
            if (done.has(fileOf(cand))) continue;
            const with_ = queue.filter(l => l !== cand && (mode === 'project' || fileOf(l) === fileOf(cand))), before = done.size;
            [cand].concat(with_).forEach(l => done.add(fileOf(l)));
            try {
              const found = await C.detect(layer, cand, (p, i) => { lab.textContent = 'Listening…' + (all > 1 ? ' (' + (before + i) + '/' + all + ')' : '') + ' ' + Math.round(p * 100) + '%'; }, mode, with_);
              r = found; used = (found.from && found.from[0]) || cand;
              if (r.kept) break;
              if (r.count || r.gone) break;
            } catch (err) {
              if (!firstError) firstError = { err: err, clip: cand };
            }
          }
          lab.textContent = label; btn.disabled = false;
          if (!r) {
            if (firstError && FM.reportError) FM.reportError('detecting speech for captions', firstError.err);
            const failed = firstError && firstError.clip;
            const noAudio = firstError && /no decodable audio|no media file/i.test(String(firstError.err && firstError.err.message));
            if (FM.toast) FM.toast((noAudio ? 'No sound in “' : 'Could not detect speech in “') +
              ((failed && failed.name) || 'that clip') + '”: ' +
              (noAudio ? 'choose a clip with sound' : 'see Settings → Last error for details'), 6000);
            return;
          }
          if (r.gone) {
            if (FM.toast) FM.toast('Nothing added. The captions or their clip changed while it was listening. Try again', 5000);
            return;
          }
          if (!r.count && r.kept) { if (FM.toast) FM.toast('Nothing new. ' + r.kept + ' typed caption' + (r.kept === 1 ? '' : 's') + ' kept', 4000); return; }
          const src2 = used;
          if (!r.count) {
            const nm = String(src2.name || 'that clip');
            const shortNm = nm.length > 16 ? nm.slice(0, 15) + '…' : nm;
            const st = r.stats || {};
            const musicLike = typeof st.clipDbStd === 'number' && st.clipDbStd < 3;
            if (FM.toast) {
              FM.toast(musicLike
                ? 'No speech in “' + shortNm + '”. That reads as music, not talking'
                : 'No speech found in “' + shortNm + '”', musicLike ? 5000 : 3000);
            }
            try { console.info('FreeMotion speech detection found nothing in “' + nm + '”:', st); } catch (e) {}
          } else {
            commitH();
            const from = mode === 'project' && r.from.length > 1 ? r.from.length + ' clips' : '“' + (src2.name || 'clip') + '”';
            if (FM.toast) FM.toast(r.count + ' cue' + (r.count === 1 ? '' : 's') + ' from ' + from + (r.kept ? '. ' + r.kept + ' typed kept' : '. Tap one to type'));
          }
          if (rerender) rerender(); else FM.requestRender();
          if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
          if (FM.inspector) FM.inspector.refresh();
          if (FM.textEdit && FM.textEdit.cuesChanged) FM.textEdit.cuesChanged();
        } catch (err) {
          lab.textContent = label; btn.disabled = false;
          if (FM.reportError) FM.reportError('detecting speech for captions', err);
          if (FM.toast) FM.toast('Speech detection failed. The details are in Settings \u2192 Last error \u2192 Copy', 6000);
        }
      });
      wrap.appendChild(btn);
      return wrap;
    },
  };
})(window.FM);
