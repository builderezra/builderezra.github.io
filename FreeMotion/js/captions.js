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
      if (!cues.length) return { count: 0, stats: most.res.stats, from: [most.l] };
      capLayer.start = fit.start;
      capLayer.duration = fit.duration;
      if (FM.fullEditor()) FM.frames.end(capLayer);
      capLayer.captions = cues;
      capLayer.text = '';
      if (!wasTrack) C.settle(capLayer);
      C.normalize(capLayer);
      return { count: cues.length, stats: most.res.stats, from: heard.filter((h, i) => raw.some(c => c.of === i)).map(h => h.l) };
    },
  };
  FM.captions = C;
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

  FM.captionsEditor = {
    mount(container, layer) {
      container.innerHTML = '';
      container._capDrawn = (layer && Array.isArray(layer.captions)) ? { layer: layer, cues: layer.captions.slice() } : null;
      if (!layer || !Array.isArray(layer.captions)) return;
      listenForGripDown();
      container.appendChild(FM.captionsEditor.detectRow(layer, () => refreshAll(container, layer)));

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
          const SEC_PER_PX = 0.02;
          grip._capPointerDown = (ev) => {
            id = ev.pointerId; x0 = ev.clientX; end0 = c.end;
            try { grip.setPointerCapture(id); } catch (_) {}
            ev.preventDefault(); ev.stopPropagation();
          };
          grip.addEventListener('pointermove', (ev) => {
            if (id === null || ev.pointerId !== id) return;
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
            if (FM.toast) FM.toast(r.count + ' cue' + (r.count === 1 ? '' : 's') + ' from ' + from + '. Tap one to type');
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
