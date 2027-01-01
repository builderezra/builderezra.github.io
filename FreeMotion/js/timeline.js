window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let rulerEl, tracksEl, playheadEl, innerEl, snaplineEl, loopRegionEl, timelineEl;
  let HEAD_W = 172;
  let zoom = 1;
  let PAD = 0, scrub = null, pinch = null; const pointers = new Map();
  let lastProgScroll = -1;
  let userScrollAt = 0, scrollSettle = 0;
  const TRIM_EDGE = 46;
  let trimScrollRAF = 0;
  let clickShieldUntil = 0;
  function shieldClicks(ms) { const until = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + (ms || 300); if (until > clickShieldUntil) clickShieldUntil = until; }
  FM._clickShieldReset = function () { clickShieldUntil = 0; };
  FM._shieldClicks = shieldClicks;
  FM._clickShieldLeft = () => Math.max(0, clickShieldUntil - (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  document.addEventListener('click', (e) => {
    if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) < clickShieldUntil) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  let clipScrollRAF = 0;
  const CLIP_SCROLL_MAX = 1200;
  function isPhone() { return window.matchMedia('(max-width: 700px)').matches; }
  function clipToolAll() {
    const ids = FM.selectionIds ? FM.selectionIds() : (FM.scene.selectedId ? [FM.scene.selectedId] : []);
    return ids.map(id => FM.layerById(FM.scene, id)).filter(Boolean);
  }
  function clipToolTargets() { return clipToolAll().filter(l => !l.locked); }
  function clipToolSide(layers) {
    if (!layers || !layers.length || !FM.clipPlayheadSide) return 0;
    if (layers.some(l => FM.clipPlayheadSide(l) === 0)) return 0;
    const lastEnd = Math.max.apply(null, layers.map(l => l.start + l.duration));
    return FM.time >= lastEnd ? 1 : -1;
  }
  function clipCutTargets() { return clipToolTargets().filter(l => FM.time > l.start + 1e-4 && FM.time < l.start + l.duration - 1e-4); }
  function clipAfterCut() { FM.refreshAll(); if (FM.history) FM.history.commit(); }
  function clipTrimStart() {
    const ls = clipCutTargets(); if (!ls.length) return false;
    ls.forEach(l => {
      const cut = FM.time - l.start;
      const src = FM.headSourceDelta ? FM.headSourceDelta(l, cut) : (FM.layerSourceAdvance ? FM.layerSourceAdvance(l, cut) : cut * (l.speed || 1));
      l.start = FM.time; l.duration -= cut;
      if (l.type === 'video' && !l.reversed) l.trimStart = (l.trimStart || 0) + src;
      if (FM.shiftLayerCues) FM.shiftLayerCues(l, cut);
      if (FM.shiftLayerFxClock) FM.shiftLayerFxClock(l, cut);
    });
    clipAfterCut(); return true;
  }
  function clipTrimEnd() {
    const ls = clipCutTargets(); if (!ls.length) return false;
    ls.forEach(l => {
      const nd = FM.time - l.start;
      if (l.type === 'video' && l.reversed) {
        const gone = FM.speedAdvanceOver ? FM.speedAdvanceOver(l, nd, l.duration) : (l.duration - nd) * (FM.speedAt ? FM.speedAt(l, l.start) : 1);
        l.trimStart = (l.trimStart || 0) + gone;
      }
      l.duration = nd;
    });
    clipAfterCut(); return true;
  }
  async function clipSplit(stay) {
    const ls = clipCutTargets(); if (!ls.length) return false;
    const hist = FM.history, batch = !!(hist && hist.mute && ls.length > 1);
    const steps = () => (hist && hist._steps) ? hist._steps() : null;
    const at = steps();
    const moved = () => { const s = steps(); return !!(at && s && (s.index !== at.index || s.len !== at.len)); };
    const mine = batch ? hist.mute() : 0;
    const tails = [];
    try {
      for (const l of ls) {
        if (moved()) break;
        if (FM.layerById(FM.scene, l.id) !== l) continue;
        const had = FM.scene.layers.slice(); await FM.splitLayer(l.id, stay);
        const tail = FM.layerById(FM.scene, FM.scene.selectedId); if (tail && had.indexOf(tail) < 0) tails.push(tail.id);
      }
    }
    finally { if (batch) hist.unmute(mine); }
    if (batch && !moved()) {
      if (tails.length > 1) { FM.scene.selectedIds = tails; FM.scene.selectedId = tails[tails.length - 1]; FM.refreshAll(); }
      hist.commit();
    }
    return true;
  }
  const EDGE = 1e-4;
  function onOwnEdge(l) { return Math.abs(FM.time - l.start) <= EDGE || Math.abs(FM.time - (l.start + l.duration)) <= EDGE; }
  function allOnEdge(ls) { return !!ls.length && ls.every(onOwnEdge); }
  function blockBy(ls, t) {
    const F = FM.frames, end = Math.max.apply(null, ls.map(l => l.start + l.duration));
    return t >= end - EDGE ? F.first(t) - Math.max.apply(null, ls.map(l => F.tail(l))) : F.last(t) - Math.min.apply(null, ls.map(l => F.first(l.start)));
  }
  function blockOnEdge(ls) {
    const F = FM.frames, t = FM.time;
    return !!ls.length && (F.on(t) || ls.some(l => Math.abs(l.start + l.duration - t) <= EDGE)) && !blockBy(ls, t) && ls.every(l => F.on(l.start));
  }
  function edgeLine(ls) { return ls.length > 1 ? 'The playhead is on the clips’ edge. Move it into a clip to cut or split.' : 'The playhead is on the clip’s edge. Move it into the clip to cut or split.'; }
  function tlSeen() { return !!timelineEl && timelineEl.clientWidth > 0 && getComputedStyle(timelineEl).visibility !== 'hidden'; }
  function sayOnEdge(ls) { if (FM.toast) FM.toast(edgeLine(ls), 2600); return false; }
  function noSource(ls) { return ls.some(l => l.type === 'video' && !onOwnEdge(l)) ? 'No more source to extend into' : ls.length > 1 ? 'Those clips already reach the playhead' : 'That clip already reaches the playhead'; }
  function clipNudge(one, many, still, none) {
    const targets = clipToolTargets();
    if (!targets.length) return false;
    if (still(targets) && tlSeen()) return sayOnEdge(targets);
    if (targets.length === 1 ? one(targets[0], FM.time) : many(targets, FM.time)) {
      FM.requestRender(); FM.timeline.rebuild();
      if (FM.inspector) FM.inspector.refresh();
      if (FM.history) FM.history.commit();
      return true;
    }
    if (FM.toast) FM.toast((none || noSource)(targets), 1500);
    return false;
  }
  function clipMoveToPlayhead() {
    return clipNudge(
      (l, t) => FM.moveClipTo(l, t),
      (ls, t) => {
        const F = FM.frames, by = blockBy(ls, t);
        if (!by && ls.every(l => F.on(l.start))) return false;
        const movers = new Set(ls);
        ls.forEach(l => { if (l.type === 'group' && FM.groupDescendants) FM.groupDescendants(l.id).forEach(m => { if (m && !FM.staysPut(m)) movers.add(m); }); });
        movers.forEach(l => F.slide(l, by));
        return true;
      }, blockOnEdge, ls => ls.length > 1 ? 'Those clips are already at the playhead' : 'That clip is already at the playhead');
  }
  function clipExtendToPlayhead() {
    return clipNudge(
      (l, t) => FM.extendClipTo(l, t),
      (ls, t) => ls.reduce((moved, l) => (FM.extendClipTo(l, t) ? true : moved), false), allOnEdge);
  }
  function sayLocked() {
    const all = clipToolAll();
    if (all.length && all.every(l => l.locked) && FM.toast) FM.toast(all.length > 1 ? 'Those clips are locked' : 'That clip is locked', 1600);
  }
  function clipOpAction(name) {
    if (FM.perform && FM.perform.isActive()) FM.perform.stop({ noReplay: true });
    const body = { trimStart: clipTrimStart, trimEnd: clipTrimEnd, split: clipSplit, move: clipMoveToPlayhead, extend: clipExtendToPlayhead }[name];
    if (!body) return false;
    if (!clipToolTargets().length) { sayLocked(); return false; }
    return body();
  }
  function clipKeyAction(k, stay) {
    if (FM.perform && FM.perform.isActive()) FM.perform.stop({ noReplay: true });
    const targets = clipToolTargets();
    if (!targets.length) { sayLocked(); return false; }
    const side = clipToolSide(targets);
    if (side === 0) {
      if (k === 'a') return clipTrimStart();
      if (k === 'd') return clipTrimEnd();
      if (k === 's') return clipSplit(stay);
      return false;
    }
    if (k === 's') return clipExtendToPlayhead();
    if ((k === 'a' && side < 0) || (k === 'd' && side > 0)) return clipMoveToPlayhead();
    if ((k === 'a' || k === 'd') && blockOnEdge(targets) && tlSeen()) return sayOnEdge(targets);
    return false;
  }
  function fps() { return FM.scene.project.fps || 30; }
  function snapT(t) { const f = fps(); return Math.round(t * f) / f; }
  function panelLeft() {
    const p = document.getElementById('timeline-panel');
    if (!p) return 0;
    let L = p.getBoundingClientRect().left;
    for (let n = p; n && n !== document.documentElement; n = n.parentElement) {
      const t = getComputedStyle(n).transform;
      if (t && t !== 'none') L -= translateX(t);
    }
    return L;
  }
  function translateX(t) {
    try { if (window.DOMMatrixReadOnly) return new DOMMatrixReadOnly(t).m41 || 0; } catch (e) {}
    const m3 = /matrix3d\(([^)]+)\)/.exec(t);
    if (m3) return parseFloat(m3[1].split(',')[12]) || 0;
    const m2 = /matrix\(([^)]+)\)/.exec(t);
    if (m2) return parseFloat(m2[1].split(',')[4]) || 0;
    return 0;
  }
  function readHeadW() {
    const hs = document.querySelector('#tl-tracks .tl-headspace') || document.querySelector('#tl-tracks .track-head');
    if (hs) { const w = hs.getBoundingClientRect().width; if (w > 1) return Math.round(w); }
    const src = document.getElementById('tl-tracks') || document.body;
    return parseInt(getComputedStyle(src).getPropertyValue('--head-w'), 10) || HEAD_W;
  }
  FM._tlHeadW = readHeadW;
  const LINE_IN = 32;
  function lanesDrawn() { return !!timelineEl && getComputedStyle(timelineEl).visibility !== 'hidden'; }
  function lineMid(L) {
    const half = window.innerWidth / 2;
    if (!lanesDrawn()) return half;
    if (half >= L + HEAD_W + LINE_IN) return half;
    return Math.round(L + HEAD_W + laneViewW() / 2);
  }
  function recomputePad() {
    const L = panelLeft(), mid = lineMid(L), root = document.documentElement.style;
    root.setProperty('--tl-panel-left', L + 'px');
    if (mid !== window.innerWidth / 2) root.setProperty('--tl-line-x', (mid - L) + 'px');
    else root.removeProperty('--tl-line-x');
    lineIn(mid !== window.innerWidth / 2);
    PAD = Math.max(0, mid - L - HEAD_W);
    lineGuard();
  }
  function lineIn(on) { const cl = document.getElementById('tl-centerline'); if (cl) cl.classList.toggle('tl-in-lanes', on); }
  function lineGuard() {
    if (lanesDrawn()) return;
    const S = FM.simpleTimeline, x = S && S.lineX ? S.lineX() : null, root = document.documentElement.style;
    if (x == null) root.removeProperty('--tl-line-x'); else root.setProperty('--tl-line-x', x + 'px');
    lineIn(x != null);
  }
  function showSnap(t) { if (snaplineEl) { snaplineEl.style.left = (HEAD_W + PAD + t * pxPerSec()) + 'px'; snaplineEl.classList.remove('hidden'); } }
  function hideSnap() { if (snaplineEl) snaplineEl.classList.add('hidden'); }
  let dragging = false;
  let kfDrag = null;
  const kfDots = (g) => (g && g.dots && g.dots.length) ? g.dots : (g && g.dot ? [g.dot] : []);
  const roNow = () => !!(FM.collab && FM.collab.readOnly && FM.collab.readOnly());
  const KF_HOLD_MS = 320;
  const KF_DRAG_SLOP = 6;
  const TAP_SLOP = 10;
  let trimDrag = null;
  let clipMove = null;
  function unliftClips() { if (tracksEl) tracksEl.querySelectorAll('.clip-lifted').forEach(c => c.classList.remove('clip-lifted')); }
  let slipDrag = null;
  let cueDrag = null;
  let lpFiredAt = 0;
  let clipTap = null;
  let lastClipTap = null;
  function foreignPointer(e) {
    const g = clipMove || trimDrag || kfDrag || slipDrag || cueDrag;
    return !!(g && g.pid != null && e && e.pointerId != null && e.pointerId !== g.pid);
  }
  FM._foreignPointer = foreignPointer;
  let snapping = true;
  let rebuildPending = false;
  let nameEditing = null;
  let headPan = false;
  let reorderActive = false;
  let abandonActiveReorder = null;
  let gestureStamp = 0;
  const STALE_MS = 1200;
  function touchGesture() { gestureStamp = (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
  FM._timelineTouchGesture = touchGesture;
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', function (ev) {
      if (!(clipMove || trimDrag || kfDrag || slipDrag || reorderActive || addDragging)) return;
      if (ev.buttons !== 0) touchGesture();
    }, true);
  }
  const heldPointers = new Map();
  const HARD_STALE_MS = 20000;
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function heldCount() {
    const t = nowMs(); let n = 0;
    heldPointers.forEach((seen, id) => { if (t - seen > HARD_STALE_MS) heldPointers.delete(id); else n++; });
    return n;
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', function (ev) { heldPointers.set(ev.pointerId, nowMs()); }, true);
    const release = function (ev) { heldPointers.delete(ev.pointerId); };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', function () { heldPointers.clear(); });
    window.addEventListener('pointermove', function (ev) {
      if (!heldPointers.has(ev.pointerId)) return;
      if (ev.buttons === 0) heldPointers.delete(ev.pointerId); else heldPointers.set(ev.pointerId, nowMs());
    }, true);
  }
  function gestureIsStale() {
    const age = nowMs() - gestureStamp;
    if (age > HARD_STALE_MS) return true;
    if (age <= STALE_MS) return false;
    return heldCount() === 0;
  }
  FM._heldPointers = heldPointers;
  FM._gestureIsStale = gestureIsStale;
  (function () {
    const STALE_MS = 4000;
    let pinned = false, at = null, lastMove = 0, watch = 0;
    function pin(e) {
      if (pinned || e.pointerType !== 'touch') return;
      if (FM.editor && FM.editor.isSimple && FM.editor.isSimple()) return;
      const t = e.target && e.target.closest ? e.target.closest('#timeline') : null;
      if (!t) return;
      const st = document.getElementById('stage'); if (!st) return;
      const h = st.getBoundingClientRect().height; if (!(h > 0)) return;
      const app = document.getElementById('app') || document.documentElement; app.style.setProperty('--stage-h', h.toFixed(3) + 'px'); pinned = true;
      at = e.target; lastMove = Date.now();
      try { at.addEventListener('pointerup', unpin, true); at.addEventListener('pointercancel', unpin, true); } catch (er) {}
      watch = setInterval(function () { if (pinned && Date.now() - lastMove > STALE_MS) unpin(); }, 500);
    }
    function moved(e) { if (pinned && e.pointerType === 'touch') lastMove = Date.now(); }
    function unpin() {
      if (!pinned) return;
      pinned = false;
      clearInterval(watch); watch = 0;
      if (at) { try { at.removeEventListener('pointerup', unpin, true); at.removeEventListener('pointercancel', unpin, true); } catch (er) {} at = null; }
      const app = document.getElementById('app') || document.documentElement; app.style.removeProperty('--stage-h');
    }
    window.addEventListener('pointerdown', pin, true);
    window.addEventListener('pointermove', moved, true);
    window.addEventListener('pointerup', unpin, true);
    window.addEventListener('pointercancel', unpin, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden) unpin(); });
    window.addEventListener('pagehide', unpin);
    window.addEventListener('blur', unpin);
    FM._stagePinned = function () { return pinned; };
    FM._stageUnpin = unpin;
  })();
  function recoverStuckGesture() {
    if (addGiveUp) addGiveUp();
    restoreGestures();
    reorderActive = false; kfDrag = null; trimDrag = null; clipMove = null; slipDrag = null; unliftClips();
    FM._dragOrderIds = null; FM.dragLayerId = null; FM.dragAddAt = null; FM.dragLayerAt = null; FM.dragLayerIds = null; FM.dragLayerSpan = null;
    abandonActiveReorder = null;
    if (typeof hideTrimHud === 'function') hideTrimHud();
    if (typeof hideSnap === 'function') hideSnap();
    FM._sheetSuppressFor = null;
    if (FM.syncAddSwitch) FM.syncAddSwitch();
    if (tracksEl) [].slice.call(tracksEl.querySelectorAll('.track-row, .tl-addrow')).forEach(r => {
      r.classList.remove('row-dragging', 'row-moving', 'row-part'); r.style.transform = '';
    });
  }
  function clipColorOf(layer) {
    return (layer.clipColorSet && layer.clipColor) || shapeClipColor(layer) || cutlineClipColor(layer) || layer.clipColor || '#3a5a8c';
  }
  const CUTLINE_TYPE = { video: '#e9a07a', image: '#86b8dc', text: '#c6a6f0', shape: '#f2c14e', audio: '#ec88a4',
    group: '#aaa298', adjust: '#93cc9b', adjustment: '#93cc9b', camera: '#aaa298' };
  const CUTLINE_SPAWN = { '#2bbfa8': '#86b8dc', '#e0913f': '#e9a07a', '#df5b5b': '#ec88a4', '#9b6dff': '#c6a6f0',
    '#46c98a': '#93cc9b', '#4d8bf0': '#86b8dc', '#e85f9e': '#ec88a4', '#d9b13f': '#f2c14e' };
  const LIGHT_TYPE = { video: '#e3926a', image: '#7aaed6', text: '#b896ec', shape: '#ecb93e', audio: '#e67b9a',
    group: '#aba293', adjust: '#86c290', adjustment: '#86c290', camera: '#aba293' };
  const LIGHT_SPAWN = { '#2bbfa8': '#7aaed6', '#e0913f': '#e3926a', '#df5b5b': '#e67b9a', '#9b6dff': '#b896ec',
    '#46c98a': '#86c290', '#4d8bf0': '#7aaed6', '#e85f9e': '#e67b9a', '#d9b13f': '#ecb93e' };
  CUTLINE_TYPE.null = '#e0655c'; LIGHT_TYPE.null = '#d9604f';
  function cutlineClipColor(layer) {
    const ui = document.documentElement.getAttribute('data-ui');
    const kind = layer.type === 'video' && FM.soundOnly && (!FM.fullEditor || FM.fullEditor()) && FM.soundOnly(layer) ? 'audio' : layer.type;
    if (ui === 'light') return LIGHT_TYPE[kind] || LIGHT_SPAWN[String(layer.clipColor || '').toLowerCase()] || null;
    if (ui !== 'cutline') return null;
    return CUTLINE_TYPE[kind] || CUTLINE_SPAWN[String(layer.clipColor || '').toLowerCase()] || null;
  }
  FM._recoverStuckGesture = recoverStuckGesture;
  FM._ensureTrimHud = ensureTrimHud;
  FM._showSnap = showSnap;
  FM._clipColorOf = clipColorOf;
  function clipColorStops(layer) {
    if (!layer || layer.type !== 'shape') return null;
    const mode = FM.fillModeOf ? FM.fillModeOf(layer) : 'solid';
    if (mode === 'gradient' || mode === 'media') return null;
    const p = layer.fill;
    if (!FM.isAnimated || !FM.isAnimated(p)) return null;
    const kf = (p.kf || []).slice().sort((a, b) => a.t - b.t);
    if (kf.length < 2) return null;
    const dur = Math.max(0.0001, layer.duration || 0);
    const start = layer.start || 0;
    const seen = [];
    for (const k of kf) {
      const pct = Math.max(0, Math.min(100, ((k.t - start) / dur) * 100));
      const col = FM.evalProp(p, k.t);
      if (typeof col !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(col)) return null;
      seen.push({ pct: pct, col: col });
    }
    if (seen.every(x => x.col === seen[0].col)) return null;
    if (seen[0].pct > 0) seen.unshift({ pct: 0, col: seen[0].col });
    if (seen[seen.length - 1].pct < 100) seen.push({ pct: 100, col: seen[seen.length - 1].col });
    return seen;
  }
  FM._clipColorStops = clipColorStops;
  const stripCache = new Map();
  function sweepStripCache() {
    if (!stripCache.size) return;
    const live = new Set();
    FM.scene.layers.forEach(l => { if (l) { live.add(l.id); live.add('w' + l.id); } });
    stripCache.forEach((v, k) => { if (!live.has(k)) stripCache.delete(k); });
  }
  FM._tlStripCacheSize = () => stripCache.size;
  const EASE_LABELS = { linear: 'Linear', easeIn: 'Ease In', easeOut: 'Ease Out', easeInOut: 'Ease In-Out', overshoot: 'Overshoot', anticipate: 'Anticipate' };
  function restoreGestures() {
    const had = clipMove || trimDrag || kfDrag || slipDrag || cueDrag;
    if (cueDrag) { cueDrag.cue.start = cueDrag.s0; cueDrag.cue.end = cueDrag.e0; cueDrag.mates.forEach(m => { m.cue[m.k] = m.was; }); cueDrag = null; }
    if (slipDrag) { slipDrag.layer.trimStart = slipDrag.trim0; endSlipGhost(slipDrag); slipDrag = null; }
    if (clipMove) {
      clipMove.layer.start = clipMove.origStart;
      (clipMove.group || []).forEach(g => { g.layer.start = g.origStart; });
      endClipEdgeScroll();
      clipMove = null; unliftClips();
      FM._sheetSuppressFor = null;
    }
    if (trimDrag) {
      const L = trimDrag.layer;
      L.start = trimDrag.start; L.duration = trimDrag.dur;
      if (L.type === 'video') L.trimStart = trimDrag.trim;
      if (trimDrag.caps) L.captions = trimDrag.caps.map(c => ({ ...c }));
      FM.shiftHits(trimDrag.hits || [], 0);
      if (trimDrag.fxHad === true) L.fxTimeOffset = trimDrag.fxRaw;
      else if (trimDrag.fxHad === false) delete L.fxTimeOffset;
      trimDrag = null; hideTrimHud();
    }
    if (kfDrag) {
      if (kfDrag.orig) {
        kfDrag.kfs.forEach((k, i) => { k.t = kfDrag.orig[i]; });
        if (FM.sortKeyframes && kfDrag.layer) FM.sortKeyframes(kfDrag.layer);
      }
      if (kfDrag.holdTimer) clearTimeout(kfDrag.holdTimer);
      if (kfDrag.armTimer) clearTimeout(kfDrag.armTimer);
      kfDots(kfDrag).forEach(d => d.classList.remove('kf-dragging'));
      kfDrag = null;
    }
    if (clipTap && clipTap.axis === 'x') scrubProbe.cancel();
    if (clipTap) { if (clipTap.holdTimer) clearTimeout(clipTap.holdTimer); clipTap = null; }
    return had;
  }
  function abortGestures() {
    const had = restoreGestures();
    if (had) { hideSnap(); FM.timeline.rebuild(); FM.requestRender(); }
  }
  function gestureLayerIds() {
    const out = [];
    const add = id => { if (id && out.indexOf(id) < 0) out.push(id); };
    if (clipMove) { add(clipMove.layer && clipMove.layer.id); (clipMove.group || []).forEach(g => add(g.layer && g.layer.id)); }
    if (trimDrag) add(trimDrag.layer && trimDrag.layer.id);
    if (slipDrag) add(slipDrag.layer && slipDrag.layer.id);
    if (kfDrag) add(kfDrag.layerId || (kfDrag.layer && kfDrag.layer.id));
    if (cueDrag) add(cueDrag.layerId || (cueDrag.layer && cueDrag.layer.id));
    if (clipTap) add(clipTap.layer && clipTap.layer.id);
    return out;
  }
  function inheritLoopModes() {
    FM.scene.layers.forEach(l => { if (l.loopMode && l.loopMode !== 'none') FM.animatedProps(l).forEach(p => { if (p.loopMode == null && p.kf.length > 1) p.loopMode = l.loopMode; }); });
  }
  const rebuiltFns = [];
  function fireRebuilt(own) {
    for (let i = 0; i < rebuiltFns.length; i++) { try { rebuiltFns[i](own); } catch (e) { try { console.warn('[timeline] an onRebuilt listener threw', e); } catch (_) {} } }
  }
  rebuiltFns.push(lineGuard);
  function snapStart(layer, n, pps, excl, sup) {
    if (!snapping) return { v: n, snapped: false, guide: 0 };
    const F = FM.frames, long = F.long(layer.duration), here = F.first(FM.time), starts = [0, here], ends = [here];
    const supHit = c => !!sup && sup.indexOf(c) >= 0;
    FM.scene.layers.forEach(l => { if (l.id !== layer.id && !(excl && excl[l.id])) { const a = F.first(l.start), b = F.off(l); starts.push(a, b); ends.push(a, b); } });
    (FM.scene.project.markers || []).forEach(mk => { const c = F.at(mk.t); starts.push(c); ends.push(c); });
    let best = n, bestD = 7 / pps * fps(), snapped = false, guide = 0;
    starts.forEach(c => { const d = Math.abs(n - c); if (!supHit(c) && d < bestD) { bestD = d; best = c; snapped = true; guide = c; } });
    ends.forEach(c => { const s = c - long, d = Math.abs(n - s); if (!supHit(c) && s >= 0 && d < bestD) { bestD = d; best = s; snapped = true; guide = c; } });
    if (!snapped && FM.beat) { const b = FM.beat.catches([F.time(n), F.time(n + long)], bestD / fps(), pps, layer, excl, t => supHit(F.at(t))), s = b ? n + Math.round(b.by * fps()) : -1; if (s >= 0) { best = s; snapped = true; guide = F.at(b.t); } }
    return { v: best, snapped: snapped, guide: F.time(guide) };
  }
  function snappedTargetsOf(layer) { return restingLines(layer, FM.frames.off(layer)); }
  function restingLines(layer, end) {
    const F = FM.frames, on = [F.first(layer.start), end || F.tail(layer)], c = [0, F.first(FM.time)];
    FM.scene.layers.forEach(l => { if (l.id !== layer.id) c.push(F.first(l.start), F.off(l)); });
    (FM.scene.project.markers || []).forEach(mk => c.push(F.at(mk.t)));
    if (FM.beat) FM.beat.times(layer).forEach(t => c.push(F.at(t)));
    return c.filter(n => on.indexOf(n) >= 0);
  }
  function snapEdge(layer, edge, pps, sup) {
    if (!snapping) return { snapped: false, guide: edge };
    const F = FM.frames, n = F.at(edge), cands = [0, F.first(FM.time)], supHit = c => !!sup && sup.indexOf(c) >= 0;
    FM.scene.layers.forEach(l => { if (l.id !== layer.id) cands.push(F.first(l.start), F.off(l)); });
    (FM.scene.project.markers || []).forEach(mk => cands.push(F.at(mk.t)));
    let best = n, bestD = 7 / pps * fps(), snapped = false;
    cands.forEach(c => { const d = Math.abs(n - c); if (!supHit(c) && d < bestD) { bestD = d; best = c; snapped = true; } });
    if (!snapped && FM.beat) { const b = FM.beat.catches([edge], bestD / fps(), pps, layer, null, t => supHit(F.at(t))); if (b) { best = F.at(b.t); snapped = true; } }
    return { snapped: snapped, guide: F.time(best) };
  }
  function keyframeSlots(layer) {
    const out = [];
    const add = (c, k, addr, fx) => { if (c) out.push({ c: c, k: k, addr: addr, fx: fx || null }); };
    Object.keys(layer.transform).forEach(k => add(layer.transform, k, 'transform.' + k));
    if (layer.type === 'camera') { ['camHand', 'camDepth', 'camLook'].forEach(k => add(layer, k, k)); add(layer.focus, 'on', 'focus.on'); }
    add(layer, 'volume', 'volume'); add(layer, 'speed', 'speed');
    add(layer, 'fill', 'fill'); add(layer, 'color', 'color');
    if (layer.fillGradient) ['ox', 'oy'].forEach(k => add(layer.fillGradient, k, 'fillGradient.' + k));
    ['fillImgX', 'fillImgY'].forEach(k => add(layer, k, k));
    if (layer.stroke) ['width', 'color'].forEach(k => add(layer.stroke, k, 'stroke.' + k));
    if (layer.crop) ['x', 'y', 'w', 'h'].forEach(k => add(layer.crop, k, 'crop.' + k));
    if (layer.shadow) ['blur', 'dx', 'dy', 'alpha', 'color'].forEach(k => add(layer.shadow, k, 'shadow.' + k));
    if (layer.trimPath) ['start', 'end', 'offset'].forEach(k => add(layer.trimPath, k, 'trimPath.' + k));
    if (layer.shp && FM.shapeKindOf) { const K = FM.shapeKindOf(layer); if (K) K.sets.forEach(s => add(layer.shp, s.key, 'shp.' + s.key)); }
    if (layer.type === 'shape' && layer.shape !== 'rect') add(layer, 'soft', 'soft');
    if (layer.type === 'shape' && layer.turns) add(layer.turns, 'at', 'turns.at');
    if (layer.type === 'shape' && layer.shape === 'path' && !layer.closed) {
      add(layer, 'trimStart', 'drawOn.from');
      add(layer, 'trimEnd', 'drawOn.to');
    }
    if (layer.stroke && layer.stroke.dash) add(layer.stroke.dash, 'offset', 'dash.offset');
    if (layer.repeater) ['copies', 'offsetX', 'offsetY', 'rotation', 'scale', 'opacity'].forEach(k => add(layer.repeater, k, 'repeater.' + k));
    (layer.masks || []).forEach((m, i) => { if (m) add(m, 'path', 'mask.' + i + '.path'); });
    if (layer.type === 'shape' && layer.subs) add(layer, 'subs', 'subs');
    FM.eachFx(layer, (fx, path) => { if (fx.params) Object.keys(fx.params).forEach(k => add(fx.params, k, FM.fxAddr(path, k, 'effect', '.'), fx)); });
    (layer.audioFx || []).forEach((fx, i) => { if (fx && fx.params) Object.keys(fx.params).forEach(k => add(fx.params, k, 'audiofx.' + i + '.' + k, fx)); });
    return out;
  }
  FM._keyframeSlots = keyframeSlots;
  function easeKfOf(prop, kf) {
    const list = prop && Array.isArray(prop.kf) ? prop.kf : null;
    if (!list || list.length < 2 || !kf) return kf;
    let before = false, next = null;
    list.forEach(k => {
      if (k === kf) return;
      if (k.t < kf.t) before = true;
      else if (k.t > kf.t && (!next || k.t < next.t)) next = k;
    });
    return (!before && next) ? next : kf;
  }

  function deleteKeyframesAt(layer, tt, only) {
    const slots = keyframeSlots(layer);
    slots.forEach(({ c, k }) => {
      const p = c[k];
      if (!FM.isAnimated(p)) return;
      if (only && p !== only) return;
      const removed = p.kf.filter(kf => Math.abs(kf.t - tt) < 1e-3);
      if (!removed.length) return;
      p.kf = p.kf.filter(kf => Math.abs(kf.t - tt) >= 1e-3);
      if (p.kf.length === 0) c[k] = removed[0].v;
    });
  }
  function propKey(layer, p) {
    foundType = null;
    const hit = keyframeSlots(layer).filter(sl => sl.c[sl.k] === p)[0];
    if (!hit) return null;
    if (hit.fx && hit.fx.type) foundType = hit.fx.type;
    return hit.addr;
  }
  let foundType = null;
  function lastFxType() { const v = foundType; foundType = null; return v; }
  function resolveSlot(layer, key) {
    const hit = keyframeSlots(layer).filter(sl => sl.addr === key)[0];
    if (!hit && !layer.shp && /^shp\./.test(key) && FM.shapeKindOf) {
      const K = FM.shapeKindOf(layer); if (K && K.sets.some(s => 'shp.' + s.key === key)) { layer.shp = {}; return resolveSlot(layer, key); }
    }
    return hit ? { c: hit.c, k: hit.k, fx: hit.fx } : null;
  }
  function copyKfAt(layer, tt) {
    FM.kfClipboard = [];
    FM.animatedProps(layer).forEach(p => {
      const k = p.kf.find(kf => Math.abs(kf.t - tt) < 1e-3);
      if (k) {
        const key = propKey(layer, p);
        if (key) {
          const en = { key: key, v: Array.isArray(k.v) ? JSON.parse(JSON.stringify(k.v)) : k.v, e: k.e, bez: k.bez ? k.bez.slice() : null,
                       ez: k.ez ? { fam: k.ez.fam, preset: k.ez.preset, p: Object.assign({}, k.ez.p || {}) } : null };
          const ft = lastFxType(); if (ft) en.fxType = ft;
          if (/^shp\./.test(key)) en.shape = layer.shape;
          if (typeof k.ti === 'number' && isFinite(k.ti)) en.ti = k.ti;
          if (typeof k.to === 'number' && isFinite(k.to)) en.to = k.to;
          FM.kfClipboard.push(en);
        }
      }
    });
    return FM.kfClipboard.length;
  }
  function lockedPull(layer, e, grip, words) {
    if (!FM.heldByLock || !(words || FM.heldByLock(layer))) return;
    const tell = () => { if (words) FM.toast(words, 2200); else FM.lockedNo(layer); };
    const x = e.clientX, y = e.clientY, pid = e.pointerId, finger = e.pointerType === 'touch' && !grip; let t = 0;
    const far = ev => { if (ev.pointerId !== pid || Math.hypot(ev.clientX - x, ev.clientY - y) < (finger ? 8 : 5)) return; off(); if (!finger) tell(); };
    const up = ev => { if (ev.pointerId === pid) off(); };
    const off = () => { clearTimeout(t); window.removeEventListener('pointermove', far, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
    window.addEventListener('pointermove', far, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    if (finger) t = setTimeout(() => { off(); if (!pinch) tell(); }, 350);
  }
  function pasteKfAtPlayhead() {
    if (!FM.kfClipboard || !FM.kfClipboard.length) return;
    const layer = FM.selectedLayer(FM.scene);
    if (!layer) return;
    if (FM.lockedNo && FM.lockedNo(layer)) return;
    const t = FM.snapKfTime ? FM.snapKfTime(FM.time) : Math.round(FM.time * 1000) / 1000;
    const near = FM._halfFrame ? FM._halfFrame() : 1e-3;
    FM.kfClipboard.forEach(en => {
      if (en.shape && en.shape !== layer.shape) return;
      const slot = resolveSlot(layer, en.key);
      if (!slot) return;
      if (en.fxType && (!slot.fx || slot.fx.type !== en.fxType)) return;
      if (slot.fx && !(slot.k in slot.c)) return;
      let p = slot.c[slot.k];
      if (!FM.isAnimated(p)) { p = { kf: [] }; slot.c[slot.k] = p; }
      const hit = p.kf.find(k => Math.abs(k.t - t) < near);
      const vv = Array.isArray(en.v) ? JSON.parse(JSON.stringify(en.v)) : en.v;
      if (hit) {
        hit.v = vv; hit.e = en.e; if (en.bez) hit.bez = en.bez.slice(); else delete hit.bez;
        if (en.ti != null) hit.ti = en.ti; else delete hit.ti;
        if (en.to != null) hit.to = en.to; else delete hit.to;
        if (en.ez) hit.ez = { fam: en.ez.fam, preset: en.ez.preset, p: Object.assign({}, en.ez.p || {}) }; else delete hit.ez;
      } else {
        const nk = { t: t, v: vv, e: en.e };
        if (en.bez) nk.bez = en.bez.slice();
        if (en.ez) nk.ez = { fam: en.ez.fam, preset: en.ez.preset, p: Object.assign({}, en.ez.p || {}) };
        if (en.ti != null) nk.ti = en.ti;
        if (en.to != null) nk.to = en.to;
        p.kf.push(nk); p.kf.sort((a, b) => a.t - b.t);
      }
    });
    FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); FM.requestRender(); if (FM.history) FM.history.commit();
  }
  FM.pasteKfAtPlayhead = pasteKfAtPlayhead;
  FM.copyKfAt = copyKfAt;

  function shade(hex, pct) {
    const n = parseInt(hex.slice(1), 16);
    const f = pct / 100;
    const ch = (v) => Math.round(Math.max(0, Math.min(255, v + 255 * f)));
    const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function hexToHsl(v) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(String(v || '').trim());
    if (!m) return null;
    let h6 = m[1];
    if (h6.length === 3) h6 = h6[0] + h6[0] + h6[1] + h6[1] + h6[2] + h6[2];
    else if (h6.length === 8) h6 = h6.slice(0, 6);
    const n = parseInt(h6, 16);
    const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    let hue = 0, sat = 0;
    if (d > 0) {
      sat = d / (1 - Math.abs(2 * l - 1));
      hue = 60 * (mx === r ? (((g - b) / d) % 6) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4));
      if (hue < 0) hue += 360;
    }
    return { h: hue, s: sat, l: l };
  }
  function hslToHex(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; } else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; } else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    const hx = v => Math.round(Math.max(0, Math.min(1, v + m)) * 255).toString(16).padStart(2, '0');
    return '#' + hx(r) + hx(g) + hx(b);
  }
  function relLum(hex) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  }
  function shapeClipColor(layer) {
    if (!layer || layer.type !== 'shape') return null;
    const t0 = layer.start || 0;
    const mode = FM.fillModeOf ? FM.fillModeOf(layer) : 'solid';
    let src = null;
    if (mode === 'gradient' && layer.fillGradient) src = layer.fillGradient.c0;
    else if (mode === 'none' || mode === 'media') src = (layer.stroke && layer.stroke.enabled) ? layer.stroke.color : null;
    if (!src) src = FM.evalProp(layer.fill, t0);
    const c = hexToHsl(src);
    if (!c) return null;
    const s = c.s < 0.08 ? c.s : Math.max(0.45, Math.min(0.82, c.s));
    return hslToHex(c.h, s, Math.max(0.36, Math.min(0.58, c.l)));
  }
  const INK_DARK = { color: '#0b1016', shadow: '0 1px 1px rgba(255,255,255,.45)' };
  const INK_LIGHT = { color: '#ffffff', shadow: '0 1px 2px rgba(0,0,0,.9), 0 0 3px rgba(0,0,0,.65)' };
  function labelInkFor(hex) {
    const mid = /^#[0-9a-f]{6}$/i.test(hex) ? shade(hex, -6) : '#3a5a8c';
    const L = relLum(mid);
    const vsLight = 1.05 / (L + 0.05);
    const vsDark = (L + 0.05) / (relLum(INK_DARK.color) + 0.05);
    return vsDark > vsLight ? INK_DARK : INK_LIGHT;
  }
  function waveWindow(m, layer, srcSpan) {
    const out = { a: 0, b: 1, reversed: !!layer.reversed };
    const D = m && m.duration;
    if (!isFinite(D) || D <= 0 || !isFinite(srcSpan) || srcSpan <= 0) return out;
    const t0 = Math.max(0, Math.min(D, layer.trimStart || 0));
    const t1 = Math.max(t0, Math.min(D, t0 + srcSpan));
    if (t1 - t0 < 1e-6) return out;
    out.a = t0 / D; out.b = t1 / D;
    return out;
  }
  const WAVE_BAR_PITCH = 1.25;
  function drawWaveform(canvas, peaks, win, cssW) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const total = peaks ? peaks.length : 0;
    if (!total || !(W >= 1) || !(H >= 1)) return;
    let a = (win && isFinite(win.a)) ? Math.max(0, Math.min(1, win.a)) : 0;
    let b = (win && isFinite(win.b)) ? Math.max(0, Math.min(1, win.b)) : 1;
    if (!(b > a)) { a = 0; b = 1; }
    const i0 = Math.min(total - 1, Math.floor(a * total));
    const i1 = Math.max(i0 + 1, Math.min(total, Math.ceil(b * total)));
    const span = i1 - i0;
    const bars = Math.max(1, Math.min(span, Math.round(W / WAVE_BAR_PITCH)));
    const bw = W / bars;
    const stretch = (isFinite(cssW) && cssW > 0) ? Math.max(1, cssW / W) : 1;
    const barW = Math.max(0.6, bw - Math.min(bw * 0.3, 1.5 / stretch));
    const rev = !!(win && win.reversed);
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    for (let i = 0; i < bars; i++) {
      const s = i0 + Math.floor(i * span / bars);
      const e = (i === bars - 1) ? i1 : Math.max(s + 1, i0 + Math.floor((i + 1) * span / bars));
      let mx = 0;
      for (let j = s; j < e; j++) { const v = peaks[j]; if (v > mx) mx = v; }
      const h = Math.max(1, mx * H * 0.9);
      ctx.fillRect(rev ? W - (i + 1) * bw : i * bw, (H - h) / 2, barW, h);
    }
  }
  function barsCome(m) {
    if (!tlSeen()) { FM.timeline.rebuild(); return; }
    tracksEl.querySelectorAll('.clip').forEach(c => { if (c._paintBar && FM.media.get(c.dataset.id) === m) c._paintBar(); });
  }
  function drawFilmstrip(canvas, frames, m, back) {
    const ctx = canvas.getContext('2d'), H = canvas.height;
    ctx.clearRect(0, 0, canvas.width, H);
    const aspect = (m.width || 16) / (m.height || 9);
    const tileW = Math.max(18, Math.round(H * aspect));
    for (let x = 0, i = 0; x < canvas.width; x += tileW, i++) {
      const n = i % frames.length, f = frames[back ? frames.length - 1 - n : n];
      if (f) { try { ctx.drawImage(f, x, 0, tileW, H); } catch (e) {} }
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + tileW - 1, 0, 1, H);
    }
  }
  function beginSlipGhost(sd, clipEl) {
    const m = sd.m;
    const lane = clipEl.parentNode; if (!lane) return;
    const srcW = Math.max(8, Math.round((m.duration / sd.rate) * sd.pps));
    const bw = Math.min(8192, srcW), H = 32;
    const cv = document.createElement('canvas');
    cv.className = 'slip-ghost';
    cv.width = bw; cv.height = H;
    cv.style.width = srcW + 'px'; cv.style.height = H + 'px';
    lane.appendChild(cv);
    sd.ghost = cv; sd.gW = srcW; sd.gBW = bw; sd.gH = H;
    if (!m.stripFrames && !m._stripPending && FM.buildClipStrip) {
      m._stripPending = true;
      FM.buildClipStrip(m, 8).then(() => { m._stripPending = false; if (slipDrag === sd) renderSlipGhost(sd); });
    }
    renderSlipGhost(sd);
  }
  function renderSlipGhost(sd) {
    const cv = sd.ghost; if (!cv) return;
    const m = sd.m, L = sd.layer, pps = sd.pps, bw = sd.gBW, H = sd.gH, k = bw / sd.gW;
    const trim = L.reversed ? sd.max - (L.trimStart || 0) : (L.trimStart || 0);
    cv.style.left = (PAD + (L.start - trim / sd.rate) * pps) + 'px';
    cv.style.top = '5px';
    const g = cv.getContext('2d');
    g.clearRect(0, 0, bw, H);
    const frames = m.stripFrames || [];
    const N = Math.max(1, frames.length);
    const aspect = (m.width || 16) / (m.height || 9);
    const tileW = Math.max(18, Math.round(H * aspect));
    const drawStrip = () => {
      for (let x = 0; x < bw; x += tileW) {
        const n = Math.min(N - 1, Math.floor(x / bw * N)), f = frames.length ? frames[L.reversed ? N - 1 - n : n] : null;
        if (f) { try { g.drawImage(f, x, 0, tileW, H); } catch (e) {} }
        else { g.fillStyle = 'rgba(120,130,150,.22)'; g.fillRect(x, 0, tileW - 1, H); }
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + tileW - 1, 0, 1, H);
      }
    };
    g.save(); g.filter = 'grayscale(1) brightness(.45)'; drawStrip(); g.restore();
    const wx = (trim / sd.rate) * pps * k, ww = Math.max(2, L.duration * pps * k);
    g.save(); g.beginPath(); g.rect(wx, 0, ww, H); g.clip(); g.filter = 'none'; drawStrip(); g.restore();
    const atEnd = trim <= 1e-4 || trim >= sd.max - 1e-4;
    g.strokeStyle = atEnd ? '#ff9042' : 'rgba(47,208,181,.95)';
    g.lineWidth = 2; g.strokeRect(wx + 1, 1, ww - 2, H - 2);
    const lSec = trim / sd.rate, rSec = (sd.max - trim) / sd.rate;
    if (sd.face == null) sd.face = (document.documentElement.getAttribute('data-ui') && getComputedStyle(document.documentElement).getPropertyValue('--font-small').trim()) || '-apple-system, system-ui, sans-serif';
    g.font = '600 10px ' + sd.face; g.textBaseline = 'middle';
    if (!sd.faceAsked && FM.faceSoon) { sd.faceAsked = true; FM.faceSoon(g.font, '0.5s', () => { if (slipDrag === sd && sd.ghost) renderSlipGhost(sd); }); }
    const label = (txt, x, align) => {
      g.textAlign = align;
      const w = g.measureText(txt).width;
      const bx = align === 'left' ? x - 3 : x - w - 3;
      g.fillStyle = 'rgba(6,9,14,.72)'; g.fillRect(bx, H / 2 - 8, w + 6, 16);
      g.fillStyle = '#e8ecf4'; g.fillText(txt, x, H / 2 + 0.5);
    };
    if (lSec > 0.05 && wx > 52 * k) label('◂ ' + lSec.toFixed(1) + 's', wx - 6, 'right');
    if (rSec > 0.05 && bw - wx - ww > 52 * k) label(rSec.toFixed(1) + 's ▸', wx + ww + 6, 'left');
    const cx = wx + ww / 2;
    g.fillStyle = 'rgba(8,12,18,.82)'; g.strokeStyle = 'rgba(47,208,181,.9)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(cx - 20, H / 2 - 9, 40, 18, 9); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '600 12px ' + sd.face; g.textAlign = 'center';
    g.fillText('⇄', cx, H / 2 + 0.5);
  }
  function endSlipGhost(sd) { if (sd && sd.ghost) { sd.ghost.remove(); sd.ghost = null; } }
  let _laneW = 0, _laneFrozen = 0;
  let builtGeom = null;
  let simpleGeom = null;
  function laneViewW() {
    if (_laneFrozen && _laneW) return _laneW;
    const w = Math.max(1, ((timelineEl ? timelineEl.clientWidth : (tracksEl ? tracksEl.clientWidth : 800)) || 800) - HEAD_W);
    if (_laneFrozen) _laneW = w;
    return w;
  }
  function viewDur() { return Math.max(0, FM.scene.project.duration || 0); }
  const SPAN_AT_ZOOM1 = 5;
  const LAYOUT_MAX_CONTENT = 3.3e7;
  function maxZoomAt(lane) { return Math.min(12, LAYOUT_MAX_CONTENT / Math.max(1, viewDur() * lane / SPAN_AT_ZOOM1)); }
  function maxZoom() { return maxZoomAt(laneViewW()); }
  function effZoom() { return Math.min(zoom, maxZoom()); }
  function pxPerSec() { const lane = laneViewW(); return (lane / SPAN_AT_ZOOM1) * Math.min(zoom, maxZoomAt(lane)); }
  FM._tlPxPerSec = pxPerSec;
  let sizedLaneW = 0;
  function applyInnerWidth() {
    HEAD_W = readHeadW();
    recomputePad();
    if (!innerEl) return;
    const content = viewDur() * pxPerSec();
    sizedLaneW = laneViewW();
    innerEl.style.width = ((sizedLaneW + HEAD_W) + content) + 'px';
  }
  function timeFromX(clientX) {
    const rect = innerEl.getBoundingClientRect();
    const x = clientX - rect.left - HEAD_W - PAD;
    const t = x / pxPerSec();
    return Math.max(0, Math.min(FM.scene.project.duration, t));
  }
  function tc(t) { const f = fps(); const tot = Math.round(t * f); const ff = tot % f; const s = Math.floor(tot / f); const mm = Math.floor(s / 60); const ss = s % 60; const p2 = n => (n < 10 ? '0' : '') + n; return p2(mm) + ':' + p2(ss) + ':' + p2(ff); }
  function rulerWindow() {
    const dur = rulerDur(), pps = pxPerSec();
    if (!rulerEl || !timelineEl || !pps) return { a: 0, b: dur, all: true };
    const rr = rulerEl.getBoundingClientRect(), tr = timelineEl.getBoundingClientRect();
    if (!tr.width || !rr.width) return { a: 0, b: dur, all: true };
    const x0 = tr.left - rr.left, x1 = x0 + tr.width;
    const m = tr.width;
    return {
      a: Math.max(0, (x0 - m - PAD) / pps),
      b: Math.min(dur, (x1 + m - PAD) / pps),
      all: false,
    };
  }
  let _rulerAt = null, _rulerRAF = 0;
  function rulerDur() {
    const d = viewDur();
    if (d >= 1 || (!d && !waitingTracks())) return d;
    const f = fps();
    return Math.max(d, (Math.floor(((laneViewW() - PAD - 1) / pxPerSec() + d) * f) - 0.5) / f);
  }
  function syncMarkerClip() {
    if (rulerEl && timelineEl) rulerEl.style.setProperty('--tl-clipx', Math.max(0, timelineEl.scrollLeft) + 'px');
  }
  function markReach() {
    const panel = document.getElementById('timeline-panel'), pb = panel ? panel.getBoundingClientRect() : null;
    return pb ? Math.max(0, Math.round(pb.bottom - rulerEl.getBoundingClientRect().top - 7)) : 0;
  }
  function buildRuler() {
    const dur = rulerDur(), pps = pxPerSec(), f = fps();
    const frameW = pps / f;
    let frameStep = 1; while (frameW * frameStep < 5) frameStep *= (frameStep < 5 ? 5 : 2);
    const nice = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const majStep = nice.find(s => s * pps >= 88) || nice[nice.length - 1];
    const markH = markReach();
    let html = '';
    const totalFrames = Math.ceil(dur * f);
    const win = rulerWindow();
    _rulerAt = win;
    const winFrames = Math.max(1, (win.b - win.a) * f);
    while (winFrames / frameStep > 2000) frameStep *= 2;
    const fr0 = Math.max(0, Math.floor((win.a * f) / frameStep) * frameStep);
    const fr1 = Math.min(totalFrames, Math.ceil(win.b * f));
    for (let fr = fr0; fr <= fr1; fr += frameStep) { const t = fr / f; html += '<div class="notch" style="left:' + (PAD + t * pps) + 'px"></div>'; }
    let tickStep = majStep;
    while ((win.b - win.a) / tickStep > 800) tickStep *= 2;
    const t0 = Math.max(0, Math.floor(win.a / tickStep) * tickStep);
    for (let t = t0; t <= Math.min(dur, win.b) + 1e-6; t += tickStep) { html += '<div class="tick" style="left:' + (PAD + t * pps) + 'px"></div>'; }
    rulerEl.innerHTML = html;
    if (markH) rulerEl.style.setProperty('--tl-mark-h', markH + 'px');
    (FM.scene.project.markers || []).forEach(mk => {
      const el = document.createElement('div');
      el.className = 'tl-marker' + (mk.thumb ? ' thumb' : '');
      el.style.left = (PAD + mk.t * pps) + 'px';
      el.title = mk.thumb ? ('Thumbnail frame @ ' + mk.t.toFixed(2) + 's') : ((mk.label || 'Marker') + ' @ ' + mk.t.toFixed(2) + 's');
      el.addEventListener('pointerenter', () => markHover(true, !!mk.thumb));
      el.addEventListener('pointerleave', () => markHover(false, !!mk.thumb));
      rulerEl.appendChild(el);
    });
    markHover(!!rulerEl.querySelector('.tl-marker:hover'), !!rulerEl.querySelector('.tl-marker.thumb:hover'));
  }
  function markHover(on, thumb) {
    const ro = document.getElementById('time-readout');
    if (ro) { ro.classList.toggle('mark-hover', on && !thumb); ro.classList.toggle('thumb-hover', on && !!thumb); }
    const cl = document.getElementById('tl-centerline');
    if (cl) { cl.classList.toggle('mark-hover', on && !thumb); cl.classList.toggle('thumb-hover', on && !!thumb); }
  }

  function isSelected(id) { return id === FM.scene.selectedId || !!(FM.scene.selectedIds && FM.scene.selectedIds.indexOf(id) >= 0); }
  function inGroup(layer) {
    let pid = layer.parent, hops = 0;
    while (pid && hops++ < 64) { const p = FM.scene.layers.find(l => l.id === pid); if (!p) return false; if (p.type === 'group') return true; pid = p.parent; }
    return false;
  }
  function inSubtree(layer, gid) {
    let pid = layer.parent, hops = 0;
    while (pid && hops++ < 64) { if (pid === gid) return true; const p = FM.scene.layers.find(l => l.id === pid); if (!p) return false; pid = p.parent; }
    return false;
  }
  function hiddenByCollapse(layer, open) {
    let pid = layer.parent, hops = 0;
    while (pid && pid !== open && hops++ < 64) { const p = FM.scene.layers.find(l => l.id === pid); if (!p) return false; if (p.type === 'group' && p.collapsed) return true; pid = p.parent; }
    return false;
  }
  function hiddenByLock(layer) { const h = layer.parent && FM.heldAround ? FM.heldAround(layer) : null; return !!h && h !== layer; }
  var eyePaint = null;
  var eyeUpAt = -1e9;
  function paintEyeEl(el, visible) {
    if (!el) return;
    el.classList.toggle('off', !visible);
    el.title = visible ? 'Hide layer' : 'Show layer';
    el.setAttribute('aria-pressed', String(!visible));
    el.innerHTML = visible
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.16 3.19M6.6 6.6A18 18 0 0 0 1 12s4 8 11 8a9 9 0 0 0 5.4-1.6"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
  }
  function applyEyeTo(el) {
    if (!eyePaint || !el) return;
    var id = el.dataset && el.dataset.lid;
    if (!id || eyePaint.seen[id]) return;
    var L = FM.layerById(FM.scene, id);
    if (!L || L.visible === eyePaint.want) { eyePaint.seen[id] = 1; return; }
    eyePaint.seen[id] = 1;
    L.visible = eyePaint.want;
    paintEyeEl(el, eyePaint.want);
    eyePaint.changed++;
    FM.requestRender();
  }
  function endEyePaint() {
    if (!eyePaint) return;
    var changed = eyePaint.changed, byPointer = eyePaint.byPointer;
    eyePaint = null;
    window.removeEventListener('pointermove', onEyeMove, true);
    window.removeEventListener('pointerup', endEyePaint, true);
    window.removeEventListener('pointercancel', endEyePaint, true);
    if (changed) {
      FM.timeline.rebuild();
      if (FM.reconcileAudio) FM.reconcileAudio();
      if (FM.history) FM.history.commit();
    }
    if (byPointer) eyeUpAt = performance.now();
  }
  function onEyeMove(e) {
    if (!eyePaint) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { endEyePaint(); return; }
    var el = document.elementFromPoint(e.clientX, e.clientY);
    applyEyeTo(el && el.closest ? el.closest('.th-eye') : null);
  }
  function beginEyePaint(el, e) {
    var id = el.dataset && el.dataset.lid;
    var L = id ? FM.layerById(FM.scene, id) : null;
    if (!L) return;
    eyePaint = { want: !L.visible, seen: {}, changed: 0, byPointer: !!(e && e.type === 'pointerdown') };
    applyEyeTo(el);
    window.addEventListener('pointermove', onEyeMove, true);
    window.addEventListener('pointerup', endEyePaint, true);
    window.addEventListener('pointercancel', endEyePaint, true);
  }
  FM._eyePaintActive = function () { return !!eyePaint; };
  function allEyes() { return tracksEl ? [].slice.call(tracksEl.querySelectorAll('.th-eye')) : []; }
  function eyeOf(all, id) { return all.filter(function (e) { return e.dataset.lid === id; })[0] || all[0]; }
  function setEyeStop() {
    const all = allEyes(), at = document.activeElement, on = all.indexOf(at) >= 0 ? at : eyeOf(all, FM.scene.selectedId);
    all.forEach(function (e) { e.tabIndex = e === on ? 0 : -1; });
  }
  function goToEye(eye) {
    if (!eye) return;
    eye.focus({ preventScroll: true });
    const row = eye.closest('.track-row').getBoundingClientRect(), top = document.getElementById('tl-rulerrow').getBoundingClientRect().bottom;
    const foot = timelineEl.getBoundingClientRect().top + timelineEl.clientTop + timelineEl.clientHeight;
    if (row.top < top) timelineEl.scrollTop -= top - row.top; else if (row.bottom > foot) timelineEl.scrollTop += row.bottom - foot;
  }
  function onEyeKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (FM.overlayOwnsScreen && FM.overlayOwnsScreen()) return;
    if (e.key === 'Tab') { e.stopPropagation(); return; }
    const all = allEyes(), i = all.indexOf(this);
    let to = null;
    if (e.key === 'ArrowDown') to = all[i + 1];
    else if (e.key === 'ArrowUp') to = all[i - 1];
    else if (e.key === 'Home' && !e.shiftKey) to = all[0];
    else if (e.key === 'End' && !e.shiftKey) to = all[all.length - 1];
    else if (e.key === 'Enter' || e.key === ' ') { if (!e.repeat) { beginEyePaint(this, e); endEyePaint(); } }
    else if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    goToEye(to);
  }
  function onEyeFocus() {
    if ((eyePaint && eyePaint.byPointer) || performance.now() - eyeUpAt < 1000) this.blur(); else setEyeStop();
  }
  function sayHead(head, layer, chosen) {
    head.setAttribute('role', 'group');
    const up = followed(layer);
    head.setAttribute('aria-label', layer.name + (layer.visible ? '' : ', hidden') + (layer.locked ? ', locked' : '') + (up ? ', follows ' + (up.name || up.type) : '') + (bareMask(layer) ? ', a clipping mask with nothing below it' : ''));
    if (chosen) head.setAttribute('aria-current', 'true'); else head.removeAttribute('aria-current');
  }
  function bareMask(layer) { return layer.blendMode === 'mask-include' && !!FM.clipHasBelow && !FM.clipHasBelow(layer); }
  function followed(layer) {
    const p = layer.parent ? FM.scene.layers.find(l => l.id === layer.parent) : null;
    return p && p.type !== 'group' ? p : null;
  }
  function buildHead(layer, index) {
    const head = document.createElement('div');
    head.className = 'track-head' + (isSelected(layer.id) ? ' sel' : '') + (layer.id === FM.scene.selectedId ? ' primary' : '');
    head.dataset.idx = index;
    sayHead(head, layer, isSelected(layer.id));

    const eye = document.createElement('span');
    eye.className = 'th-eye' + (layer.visible ? '' : ' off');
    eye.innerHTML = layer.visible
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.16 3.19M6.6 6.6A18 18 0 0 0 1 12s4 8 11 8a9 9 0 0 0 5.4-1.6"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
    eye.title = layer.visible ? 'Hide layer' : 'Show layer';
    eye.setAttribute('role', 'button'); eye.setAttribute('aria-label', 'Hide ' + layer.name); eye.setAttribute('aria-pressed', String(!layer.visible));
    eye.tabIndex = -1;
    eye.addEventListener('keydown', onEyeKey); eye.addEventListener('focus', onEyeFocus); eye.addEventListener('blur', setEyeStop);
    eye.dataset.lid = layer.id;
    eye.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); beginEyePaint(eye, e); });
    eye.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - eyeUpAt < 1000) { eyeUpAt = -1e9; return; } beginEyePaint(eye, e); endEyePaint(); });
    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'th-thumb-wrap' + (layer.locked ? ' locked' : '');
    const thumb = FM.thumbOf(layer, 'th-thumb');
    thumbWrap.appendChild(thumb);
    if (layer.locked) {
      const lock = document.createElement('span');
      lock.className = 'th-lock';
      lock.title = 'Layer is locked';
      lock.innerHTML = '<svg viewBox="0 0 24 24">' +
        '<g fill="#080c11" stroke="#080c11" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M7.7 10.6V7.5a4.3 4.3 0 0 1 8.6 0v3.1"/><rect x="3.6" y="10.4" width="16.8" height="10.6" rx="2.8"/></g>' +
        '<path d="M7.7 10.6V7.5a4.3 4.3 0 0 1 8.6 0v3.1" fill="none" stroke="currentColor" stroke-width="2.9" stroke-linecap="round"/>' +
        '<rect x="3.6" y="10.4" width="16.8" height="10.6" rx="2.8" fill="currentColor"/></svg>';
      thumbWrap.appendChild(lock);
    }
    if (bareMask(layer)) {
      const bare = document.createElement('span');
      bare.className = 'th-bare'; bare.textContent = '!';
      thumbWrap.title = 'Clipping mask with nothing below it: this layer does not show';
      thumbWrap.appendChild(bare);
    }
    const up = followed(layer);
    if (up) {
      const link = document.createElement('span');
      link.className = 'th-link';
      link.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.25" width="6.5" height="6.5" rx="1.7"/><rect x="14.5" y="14.25" width="6.5" height="6.5" rx="1.7"/><path d="M6.25 9.75v5.75a2 2 0 0 0 2 2h6.25"/></svg>';
      thumbWrap.title = (thumbWrap.title ? thumbWrap.title + '. ' : '') + 'Follows ' + (up.name || up.type);
      thumbWrap.appendChild(link);
    }

    const name = document.createElement('span');
    name.className = 'th-name'; name.textContent = layer.name; name.title = layer.name + '  (double-click to rename)';
    name.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.className = 'th-name-edit'; input.value = layer.name;
      input.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') input.blur(); else if (ev.key === 'Escape') { input.value = layer.name; input.blur(); } });
      input.addEventListener('blur', () => { if (nameEditing === input) nameEditing = null; const v = input.value.trim(); if (v && v !== layer.name) { layer.name = v; if (FM.history) FM.history.commit(); } FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); });
      name.replaceWith(input); input.focus(); input.select();
      nameEditing = input;
    });
    if (layer.type === 'group') head.classList.add('group-head');
    if (inGroup(layer)) head.classList.add('in-group');
    const stripe = document.createElement('span');
    stripe.className = 'th-stripe';
    stripe.style.background = layer.labelColor || 'transparent';
    stripe.style.opacity = layer.labelColor ? '1' : '0';
    head.append(stripe, eye, thumbWrap, name);
    let headCaught = false;
    head.addEventListener('click', (e) => {
      if (Date.now() - lpFiredAt < 800) return;
      if (headCaught) { headCaught = false; return; }
      if (FM.selectMode) { FM.toggleSelect(layer.id, true); if (!oneIsOne()) FM.refreshAll(); return; }
      if (e.shiftKey || e.metaKey || e.ctrlKey) FM.toggleSelect(layer.id); else FM.selectLayer(layer.id);
    });
    let lpTimer = null, lpStart = null, panning = false, panFrom = 0, panMoved = false, lpFired = false;
    let panVY = 0, panLastY = null, panLastT = 0;
    head.addEventListener('pointerdown', (e) => {
      headCaught = caughtGlide(e);
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.th-eye')) return;
      lpStart = { x: e.clientX, y: e.clientY };
      panning = false; panMoved = false; lpFired = false;
      panVY = 0; panLastY = null; panLastT = 0;
      panFrom = timelineEl ? timelineEl.scrollTop : 0;
      clearTimeout(lpTimer);
      lpTimer = setTimeout(() => { lpTimer = null; if (!head.isConnected) return; lpFired = true; beginPaintSelect(layer); }, 380);
    });
    head.addEventListener('pointermove', (e) => {
      if (!lpStart) return;
      const dx = e.clientX - lpStart.x, dy = e.clientY - lpStart.y;
      if (lpTimer && Math.hypot(dx, dy) > 10) { clearTimeout(lpTimer); lpTimer = null; }
      if (lpTimer) return;
      if (lpFired) return;
      if (!panning && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        panning = true;
        headPan = true;
        try { head.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (panning && timelineEl) {
        e.preventDefault();
        touchGesture();
        panMoved = true;
        const pNow = e.timeStamp || performance.now(), pDt = pNow - (panLastT || pNow);
        if (pDt > 0) { const pvy = (e.clientY - (panLastY != null ? panLastY : e.clientY)) / pDt; panVY = panVY * 0.35 + (-pvy) * 0.65; }
        panLastY = e.clientY; panLastT = pNow;
        const max = Math.max(0, timelineEl.scrollHeight - timelineEl.clientHeight);
        timelineEl.scrollTop = Math.max(0, Math.min(max, panFrom - dy));
      }
    });
    head.addEventListener('click', (e) => { if (panMoved) { e.stopPropagation(); panMoved = false; } }, true);
    const endHeadPan = () => { headPan = false; if (rebuildPending) { rebuildPending = false; FM.timeline.rebuild(); } };
    head.addEventListener('pointerup', (e) => {
      if (panning && panMoved) {
        const up = (e && e.timeStamp) || performance.now();
        startScrollMomentum((up - panLastT) < 90 ? panVY : 0);
      }
      clearTimeout(lpTimer); lpTimer = null; lpStart = null; panning = false; lpFired = false; endHeadPan();
    });
    head.addEventListener('pointercancel', () => { clearTimeout(lpTimer); lpTimer = null; lpStart = null; panning = false; panMoved = false; endHeadPan(); });
    head.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() - lpFiredAt < 800) return; FM.selectLayer(layer.id); if (FM.contextMenu && FM.layerMenuItems) FM.contextMenu.show(e.clientX, e.clientY, FM.layerMenuItems(layer)); });
    return head;
  }
  function oneIsOne() {
    const ids = FM.selectionIds ? FM.selectionIds() : []; if (!FM.selectMode || ids.length !== 1) return false;
    shieldClicks(300); FM.selectLayer(ids[0]); return true;
  }
  function beginPaintSelect(layer) {
    lpFiredAt = Date.now();
    FM.selectMode = true;
    if (!isSelected(layer.id)) FM.toggleSelect(layer.id, true);
    syncPaintClasses();
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
    const anchorIdx = FM.scene.layers.indexOf(layer);
    const preSel = new Set(FM.selectionIds ? FM.selectionIds() : []);
    let gestureAdded = new Set();
    let lastEv = null, autoRAF = 0, scrollAcc = 0, lastT = 0;
    const EDGE = 44;
    const stopScroll = ev => ev.preventDefault();
    function rowIdxAtY(clientY) {
      const heads = tracksEl.querySelectorAll('.track-head');
      if (!heads.length) return null;
      let bestIdx = null, bestDist = Infinity;
      for (const hd of heads) {
        const idx = parseInt(hd.dataset.idx, 10);
        if (isNaN(idx)) continue;
        const r = hd.getBoundingClientRect();
        if (clientY >= r.top && clientY <= r.bottom) return idx;
        const d = clientY < r.top ? r.top - clientY : clientY - r.bottom;
        if (d < bestDist) { bestDist = d; bestIdx = idx; }
      }
      return bestIdx;
    }
    function paintAt(clientY) {
      const curIdx = rowIdxAtY(clientY);
      if (curIdx == null || anchorIdx < 0) return;
      const lo = Math.min(anchorIdx, curIdx), hi = Math.max(anchorIdx, curIdx);
      const want = new Set();
      for (let i = lo; i <= hi; i++) { const L = FM.scene.layers[i]; if (L && !preSel.has(L.id)) want.add(L.id); }
      let changed = false;
      gestureAdded.forEach(id => { if (!want.has(id)) { if (isSelected(id)) FM.toggleSelect(id, true); changed = true; } });
      want.forEach(id => { if (!gestureAdded.has(id)) { if (!isSelected(id)) FM.toggleSelect(id, true); changed = true; } });
      if (!changed) return;
      gestureAdded = want;
      syncPaintClasses();
      if (navigator.vibrate) { try { navigator.vibrate(5); } catch (_) {} }
    }
    function edgeScroll(now) {
      autoRAF = 0;
      if (!lastEv || !timelineEl) return;
      const vr = timelineEl.getBoundingClientRect(), y = lastEv.clientY;
      let dir = 0, depth = 0;
      if (y < vr.top + EDGE) { dir = -1; depth = (vr.top + EDGE - y) / EDGE; }
      else if (y > vr.bottom - EDGE) { dir = 1; depth = (y - (vr.bottom - EDGE)) / EDGE; }
      if (!dir) { lastT = 0; scrollAcc = 0; return; }
      depth = Math.min(1, depth); depth *= depth;
      const t = now || performance.now();
      const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
      lastT = t;
      scrollAcc += dir * 520 * depth * dt;
      const step = Math.trunc(scrollAcc);
      if (step) {
        scrollAcc -= step;
        const max = Math.max(0, timelineEl.scrollHeight - timelineEl.clientHeight);
        const b = timelineEl.scrollTop;
        timelineEl.scrollTop = Math.max(0, Math.min(max, b + step));
        if (timelineEl.scrollTop !== b) paintAt(y);
      }
      autoRAF = requestAnimationFrame(edgeScroll);
    }
    const move = (ev) => {
      lastEv = ev;
      paintAt(ev.clientY);
      const vr = timelineEl ? timelineEl.getBoundingClientRect() : null;
      if (vr && (ev.clientY < vr.top + EDGE || ev.clientY > vr.bottom - EDGE) && !autoRAF) { lastT = 0; autoRAF = requestAnimationFrame(edgeScroll); }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('touchmove', stopScroll);
      if (autoRAF) { cancelAnimationFrame(autoRAF); autoRAF = 0; }
      lpFiredAt = Date.now();
      if (!oneIsOne()) FM.refreshAll();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('touchmove', stopScroll, { passive: false });
  }
  function syncPaintClasses() {
    const sel = new Set(FM.selectionIds ? FM.selectionIds() : []);
    tracksEl.querySelectorAll('.track-head').forEach(h => {
      const L = FM.scene.layers[parseInt(h.dataset.idx, 10)];
      h.classList.toggle('sel', !!(L && sel.has(L.id)));
      if (L) sayHead(h, L, sel.has(L.id));
    });
    if (FM.syncSelectionChrome) FM.syncSelectionChrome();
  }
  function buildDragHandle(row, layer, index) {
    const h = document.createElement('button');
    h.className = 'row-drag'; h.tabIndex = -1;
    h.title = 'Drag to reorder (multiple if selected)';
    h.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    h.addEventListener('contextmenu', e => e.preventDefault());
    h.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (layer.locked) { if (!roNow()) lockedPull(layer, e, true); return; }
      const kept = FM.lockedInside && FM.lockedInside(layer);
      if (kept) { if (!roNow()) lockedPull(layer, e, true, 'A layer in this group is locked: unlock ' + (kept.name || 'it') + ' first'); return; }
      if (reorderActive) return;
      e.preventDefault(); e.stopPropagation();
      try { h.setPointerCapture(e.pointerId); } catch (_) {}
      touchGesture();
      reorderActive = true;
      FM.dragLayerId = layer.id;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
      const sel = FM.selectionIds ? FM.selectionIds() : [];
      const stays = id => { const l = FM.layerById(FM.scene, id); return !!FM.heldByLock && (FM.heldByLock(l) || !!FM.lockedInside(l)); };
      let groupIds = (sel.length > 1 && sel.indexOf(layer.id) >= 0) ? sel.filter(id => !stays(id)) : [layer.id];
      if (FM.groupDescendants) {
        const expand = [];
        groupIds.forEach(id => {
          expand.push(id);
          const l = FM.layerById(FM.scene, id);
          if (l && l.type === 'group') FM.groupDescendants(id).forEach(m => { if (expand.indexOf(m.id) < 0) expand.push(m.id); });
        });
        groupIds = expand;
      }
      const groupSet = {}; groupIds.forEach(id => { groupSet[id] = 1; });
      FM.dragLayerIds = groupIds.slice();
      FM.dragLayerSpan = Math.max(1, FM.scene.layers.filter(l => groupSet[l.id]).length);
      FM.dragLayerAt = FM.scene.layers.findIndex(l => groupSet[l.id]);
      if (FM.syncAddSwitch) FM.syncAddSwitch();

      const startY = e.clientY, startScroll = timelineEl ? timelineEl.scrollTop : 0;
      const EDGE = 44;
      let moved = false, dropBeforeId, dropAddAt = null, autoRAF = 0, lastEv = e, scrollAcc = 0, lastT = 0
      let restOrder = [];
      let statics = [], dragged = [], slotH = 43, blockH = 43, listTop = 0, grabOffset = 0, lastGap = -1, gapTops = [];
      function acquire() {
        const sc = timelineEl.scrollTop;
        const all = [].slice.call(tracksEl.querySelectorAll('.track-row, .tl-addrow')).map(r => {
          const isAdd = r.classList.contains('tl-addrow');
          const hd = isAdd ? null : r.querySelector('.track-head');
          const L = hd && FM.scene.layers[parseInt(hd.dataset.idx, 10)];
          return { id: (!isAdd && L) ? L.id : null, isAdd: isAdd, el: r, top: r.getBoundingClientRect().top + sc };
        });
        if (!all.length) { statics = []; dragged = []; return; }
        all.forEach((r, i) => {
          r.pitch = Math.max(1, i < all.length - 1 ? (all[i + 1].top - all[i].top)
                                                   : (r.el.getBoundingClientRect().height + 1));
        });
        listTop = all[0].top;
        statics = all.filter(r => r.isAdd || !groupSet[r.id]);
        dragged = all.filter(r => !r.isAdd && groupSet[r.id]);
        slotH = (dragged[0] || all[0]).pitch;
        gapTops = [listTop];
        statics.forEach(sr => gapTops.push(gapTops[gapTops.length - 1] + sr.pitch));
        restOrder = FM.scene.layers.filter(l => !groupSet[l.id]).map(l => l.id);
        blockH = Math.max(1, dragged.length) * slotH;
        const prim = dragged.find(d => d.id === layer.id) || dragged[0];
        grabOffset = prim ? (startY + startScroll) - prim.top : 0;
        dragged.forEach(d => d.el.classList.add('row-dragging'));
        statics.forEach(s => s.el.classList.add('row-part'));
      }
      const baseAbove = (sIdx) => {
        for (let k = sIdx; k < statics.length; k++) {
          if (statics[k].isAdd) continue;
          const bi = restOrder.indexOf(statics[k].id);
          if (bi >= 0) return bi;
        }
        return restOrder.length;
      };
      function layout() {
        if (!dragged.length || !dragged[0].el.isConnected) { acquire(); if (!dragged.length) return; }
        if (!statics.length) { dropBeforeId = undefined; return; }
        const sc = timelineEl.scrollTop;
        const pi = Math.max(0, dragged.findIndex(d => d.id === layer.id));
        let blockTop = (lastEv.clientY + sc) - grabOffset - pi * slotH;
        const maxTop = gapTops[statics.length];
        blockTop = Math.max(listTop - slotH * 0.4, Math.min(maxTop + slotH * 0.4, blockTop));
        let g = 0;
        for (let j = 1, best = Math.abs(blockTop - gapTops[0]); j < gapTops.length; j++) {
          const d2 = Math.abs(blockTop - gapTops[j]);
          if (d2 < best) { best = d2; g = j; }
        }
        let bottomBefore = null;
        if (FM.groupContext && statics.length) {
          const idx = FM.scene.layers.findIndex(l => l.id === statics[statics.length - 1].id);
          for (let i2 = idx + 1; i2 < FM.scene.layers.length; i2++) { if (!groupSet[FM.scene.layers[i2].id]) { bottomBefore = FM.scene.layers[i2].id; break; } }
        }
        const addIdx = statics.findIndex(sr => sr.isAdd);
        const onAdd = (addIdx >= 0 && g === addIdx);
        const ge = g;
        const tIdx = onAdd ? g + 1 : g;
        dropBeforeId = statics[tIdx] ? statics[tIdx].id : bottomBefore;
        dropAddAt = null;
        if (FM._dragDebug) {
          FM._dragGap = { g: g, ge: ge, addIdx: addIdx, before: dropBeforeId,
                          statics: statics.map(sr => sr.isAdd ? '[ADD]' : sr.id) };
        }
        const ai = statics.findIndex(sr => sr.isAdd);
        if (ai >= 0) {
          dropAddAt = baseAbove(ai) + (g <= ai ? dragged.length : 0);
        } else {
          const at = (FM.clampAddAt ? FM.clampAddAt() : (FM.addAt | 0));
          let k = 0;
          for (let i2 = 0; i2 < at && i2 < FM.scene.layers.length; i2++) if (!groupSet[FM.scene.layers[i2].id]) k++;
          const ins = baseAbove(g);
          dropAddAt = k + (ins <= k ? dragged.length : 0);
        }
        FM._dragAddAtFromRow = ai >= 0;
        FM.dragAddAt = dropAddAt;
        if (dropBeforeId !== undefined) {
          const land = dropBeforeId === null ? -1 : restOrder.indexOf(dropBeforeId);
          FM.dragLayerAt = land >= 0 ? land : restOrder.length;
        }
        if (FM.syncAddSwitch) FM.syncAddSwitch();
        if (g !== lastGap) {
          lastGap = g;
          try { if (navigator.vibrate) navigator.vibrate(5); } catch (_) {}
          const ins = baseAbove(g);
          const order = restOrder.slice(0, ins).concat(dragged.map(d => d.id), restOrder.slice(ins));
          FM._dragOrderIds = order.length === FM.scene.layers.length ? order : null;
          if (FM.requestRender) FM.requestRender();
        }
        dragged.forEach((d, k) => { d.el.style.transform = 'translateY(' + (blockTop + k * slotH - d.top) + 'px)'; });
        statics.forEach((s, j) => {
          const target = gapTops[j] + (j >= ge ? blockH : 0);
          const shift = target - s.top;
          s.el.style.transform = shift ? ('translateY(' + shift + 'px)') : '';
        });
      }
      function autoScroll(now) {
        autoRAF = 0; if (!moved || !reorderActive) return;
        const vr = timelineEl.getBoundingClientRect(), y = lastEv.clientY;
        let dir = 0, depth = 0;
        if (y < vr.top + EDGE) { dir = -1; depth = (vr.top + EDGE - y) / EDGE; }
        else if (y > vr.bottom - EDGE) { dir = 1; depth = (y - (vr.bottom - EDGE)) / EDGE; }
        if (!dir) { lastT = 0; scrollAcc = 0; return; }
        depth = Math.min(1, depth); depth *= depth;
        const t = now || performance.now();
        const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
        lastT = t;
        scrollAcc += dir * 520 * depth * dt;
        const step = Math.trunc(scrollAcc);
        if (step) {
          scrollAcc -= step;
          const b = timelineEl.scrollTop; timelineEl.scrollTop = b + step;
          if (timelineEl.scrollTop !== b) layout();
        }
        autoRAF = requestAnimationFrame(autoScroll);
      }
      const move = (ev) => {
        lastEv = ev;
        if (!moved && Math.abs(ev.clientY - startY) < 4) return;
        if (!moved) { moved = true; acquire(); }
        layout();
        const vr = timelineEl.getBoundingClientRect();
        if ((ev.clientY < vr.top + EDGE || ev.clientY > vr.bottom - EDGE) && !autoRAF) { lastT = 0; autoRAF = requestAnimationFrame(autoScroll); }
      };
      const unlisten = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', abort); if (autoRAF) cancelAnimationFrame(autoRAF); };
      const cleanup = () => {
        reorderActive = false;
        const hadPreview = !!FM._dragOrderIds;
        FM._dragOrderIds = null;
        if (hadPreview && FM.requestRender) FM.requestRender();
        FM.dragLayerId = null;
        FM.dragAddAt = null;
        FM.dragLayerAt = null; FM.dragLayerIds = null; FM.dragLayerSpan = null;
        abandonActiveReorder = null;
        if (FM.syncAddSwitch) FM.syncAddSwitch();
        [].slice.call(tracksEl.querySelectorAll('.track-row, .tl-addrow')).forEach(r => { r.classList.remove('row-dragging', 'row-moving', 'row-part'); r.style.transform = ''; });
        if (rebuildPending) FM.timeline.rebuild();
      };
      const up = () => {
        unlisten();
        if (moved && dragged.length && dragged[0].el.isConnected) {
          const g = Math.max(0, lastGap);
          const targetTop = gapTops[Math.min(g, gapTops.length - 1)];
          dragged.forEach((d, k) => {
            d.el.classList.add('row-part');
            d.el.style.transform = 'translateY(' + (targetTop + k * slotH - d.top) + 'px)';
          });
          FM.stepLater(() => { cleanup(); applyDrop(); }, 160)();
          return;
        }
        cleanup();
        if (moved) applyDrop();
      };
      const applyDrop = () => {
        const wantAdd = (dropAddAt != null && dropAddAt !== FM.addAt) ? dropAddAt : null;
        if (wantAdd != null) { FM.addAt = wantAdd; if (FM.clampAddAt) FM.clampAddAt(); }
        const before = FM.scene.layers.slice();
        if (dropBeforeId !== undefined && FM.moveLayers) FM.moveLayers(groupIds, dropBeforeId);
        const orderChanged = FM.scene.layers.some((l, i) => l !== before[i]);
        if (wantAdd != null && !orderChanged) {
          if (FM.syncAddSwitch) FM.syncAddSwitch();
          if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
        }
      };
      const abort = () => { unlisten(); cleanup(); };
      const pid = e.pointerId;
      abandonActiveReorder = () => { heldPointers.delete(pid); pointers.delete(pid); abort(); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', abort);
    });
    return h;
  }

  function buildLane(layer) {
    const pps = pxPerSec();
    const lane = document.createElement('div');
    lane.className = 'track-lane';

    const clip = document.createElement('div');
    clip.className = 'clip' + (isSelected(layer.id) ? ' sel' : '') + (layer.reversed ? ' reversed' : '') + (layer.type === 'group' ? ' group-bar' : '') + (layer.visible === false ? ' clip-hidden' : '');
    clip.style.left = (PAD + layer.start * pps) + 'px';
    clip.style.width = Math.max(8, layer.duration * pps) + 'px';
    const col = clipColorOf(layer);
    const stops = clipColorStops(layer);
    const arc = stops && 'linear-gradient(90deg, ' + stops.map(x => x.col + ' ' + x.pct.toFixed(2) + '%').join(', ') + ')';
    if (stops) {
      clip.classList.add('clip-kfcolor');
      clip.style.background = 'linear-gradient(180deg, rgba(255,255,255,.10), rgba(0,0,0,.20)), ' + arc;
    } else {
      clip.style.background = 'linear-gradient(180deg, ' + shade(col, 8) + ', ' + shade(col, -20) + ')';
    }
    clip.style.borderColor = shade(col, 24);
    clip.style.setProperty('--bar', arc || col);
    clip.dataset.id = layer.id;
    const clabel = document.createElement('span');
    clabel.className = 'clip-label';
    clabel.textContent = layer.name;
    let ink = stops ? INK_LIGHT : labelInkFor(col);
    const onPicture = (layer.type === 'video' || layer.type === 'image') && !layer.audioOnly;
    if (onPicture) ink = INK_LIGHT;
    clabel.style.color = ink.color;
    clabel.style.textShadow = ink.shadow;
    if (!onPicture && !stops && FM.newLook && FM.newLook.on && FM.newLook.on()) clabel.classList.add('on-bar');
    clip.appendChild(clabel);
    const rampSpeed = FM.isAnimated(layer.speed);
    if (rampSpeed || (layer.speed && Math.abs(layer.speed - 1) > 1e-3)) {
      const words = document.createElement('span');
      words.className = 'clip-words';
      words.textContent = layer.name;
      clabel.textContent = '';
      clabel.classList.add('has-speed');
      clabel.appendChild(words);
      const sb = document.createElement('span');
      sb.className = 'clip-speed';
      if (rampSpeed) sb.innerHTML = '<svg class="clip-speed-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 18H7c4.5 0 5.5-12 10-12h3.5"/><circle cx="7" cy="18" r="1.7" fill="currentColor" stroke="none"/><circle cx="17" cy="6" r="1.7" fill="currentColor" stroke="none"/></svg>ramp';
      else sb.textContent = (Number.isInteger(layer.speed) ? layer.speed : +layer.speed.toFixed(2)) + '×';
      clabel.appendChild(sb);
    }
    if (layer.type === 'video') {
      const m = FM.media.get(layer.id);
      if (m && isFinite(m.duration)) {
        const srcSpan = rampSpeed ? FM.layerSourceAdvance(layer, layer.duration) : layer.duration * FM.speedAt(layer, layer.start);
        const side = s => 'clip-trim ' + (layer.reversed ? (s === 'l' ? 'r' : 'l') : s);
        if (layer.trimStart > 0.03) clip.appendChild(Object.assign(document.createElement('div'), { className: side('l') }));
        if (layer.trimStart + srcSpan < m.duration - 0.05) clip.appendChild(Object.assign(document.createElement('div'), { className: side('r') }));
      }
    }
    let bar = null;
    const show = el => { if (bar && bar.parentNode === clip) bar.replaceWith(el); else clip.appendChild(el); bar = el; };
    clip._paintBar = () => {
    if (layer.type === 'video' || layer.type === 'image') {
      const m = FM.media.get(layer.id);
      if (m && m.el) {
        const hasPicture = !layer.audioOnly && (layer.type === 'image' || (m.width > 0 && m.height > 0));
        const stripW = Math.min(8192, Math.max(2, Math.round(Math.max(8, layer.duration * pps))));
        if (hasPicture) {
          const sKey = stripW + '|' + (layer.reversed ? 'r' : 'f') + (layer.trimStart || 0) + '|' + layer.duration + '|' + (m.stripFrames ? m.stripFrames.length : -1) + '|' + ((m.rev != null ? m.rev : layer.mediaRev) || 0);
          const hit = stripCache.get(layer.id);
          let strip = (hit && (hit.key === sKey || pinch)) ? hit.canvas : null;
          if (!strip) {
            strip = document.createElement('canvas');
            strip.className = 'clip-filmstrip';
            strip.width = stripW; strip.height = 32;
            if (m.stripFrames && m.stripFrames.length) {
              drawFilmstrip(strip, m.stripFrames, m, layer.reversed);
              stripCache.set(layer.id, { key: sKey, canvas: strip });
            } else if (m.stripFrames === undefined && !m._stripPending && !FM.playing && FM.buildClipStrip) {
              m._stripPending = true;
              FM.buildClipStrip(m, 8).then(() => { m._stripPending = false; barsCome(m); });
            }
          }
          show(strip);
        } else if (m.file) {
          if (m.waveform && m.waveform.length) {
            const wSpan = rampSpeed ? FM.layerSourceAdvance(layer, layer.duration) : layer.duration * (layer.speed || 1);
            const win = waveWindow(m, layer, wSpan);
            const wCssW = Math.max(8, layer.duration * pps);
            const wKey = 'w' + stripW + '|' + Math.round(wCssW) + '|' + m.waveform.length + '|' + (m.waveformV || 0)
              + '|' + win.a.toFixed(6) + '|' + win.b.toFixed(6) + '|' + (win.reversed ? 'r' : 'f');
            const whit = stripCache.get('w' + layer.id);
            let wc = (whit && (whit.key === wKey || pinch)) ? whit.canvas : null;
            if (!wc) {
              wc = document.createElement('canvas');
              wc.className = 'clip-wave';
              wc.width = stripW; wc.height = 32;
              drawWaveform(wc, m.waveform, win, wCssW);
              stripCache.set('w' + layer.id, { key: wKey, canvas: wc });
            }
            show(wc);
          } else {
            show(document.createComment('its sound'));
            if (!m._wfPending && !m.waveform) FM.getWaveform(m).then(() => { barsCome(m); });
          }
        }
      }
    }
    };
    clip._paintBar();
    if (layer.beat && FM.beat) FM.beat.draw(clip, layer, pps);
    clip.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      if (pinch) return;
      if (e.shiftKey || e.metaKey || e.ctrlKey) { FM.toggleSelect(layer.id); return; }
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (isTouch) {
        clipTap = { layer: layer, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, downTime: timeFromX(e.clientX), baseTime: FM.time, moved: false, holdTimer: null, lastMoveAt: performance.now(), startScrollTop: timelineEl ? timelineEl.scrollTop : 0, axis: null, caught: caughtGlide(e),
          onPart: !!(e.target && e.target.closest && e.target.closest('.clip-grip, .cap-cue')),
          wasPlaying: !!FM.playing || pausedByPress === e.pointerId };
        if (!layer.locked && !roNow()) {
          const armHold = () => {
            clipTap.holdTimer = setTimeout(() => {
              if (!clipTap || clipTap.moved || clipTap.layer !== layer) return;
              if (performance.now() - clipTap.lastMoveAt > 150) {
                FM._sheetSuppressFor = layer.id;
                let group = [];
                const selIds = FM.selectionIds ? FM.selectionIds() : [];
                if (selIds.length > 1 && selIds.indexOf(layer.id) >= 0) {
                  group = selIds.filter(id => id !== layer.id).map(id => { const l = FM.layerById(FM.scene, id); return l && !l.locked ? { layer: l, origStart: l.start } : null; }).filter(Boolean);
                }
                touchGesture();
                clipMove = { pid: clipTap.pointerId, layer: layer, startX: clipTap.startX, origStart: layer.start, origProjDur: (FM.scene.project.duration || 0), moved: false, downTime: clipTap.downTime, group: group, sup: restingLines(layer) };
                clipTap = null;
                clip.classList.add('clip-lifted');
                if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} }
              } else {
                armHold();
              }
            }, 350);
          };
          armHold();
        } else if (!roNow()) lockedPull(layer, e);
        try { innerEl.setPointerCapture(e.pointerId); } catch (_) {}
        if (FM.playing) FM.pause();
        return;
      }
      const selIds = FM.selectionIds ? FM.selectionIds() : [];
      let group = [];
      if (selIds.length > 1 && selIds.indexOf(layer.id) >= 0) {
        if (FM.scene.selectedId !== layer.id) { FM.scene.selectedId = layer.id; if (FM.inspector) FM.inspector.refresh(); FM.timeline.rebuild(); }
        group = selIds.filter(id => id !== layer.id).map(id => { const l = FM.layerById(FM.scene, id); return l && !l.locked ? { layer: l, origStart: l.start } : null; }).filter(Boolean);
      }
      if (layer.locked && !roNow()) lockedPull(layer, e);
      if (layer.locked || roNow()) { FM.selectLayer(layer.id); return; }
      touchGesture();
      clipMove = { pid: e.pointerId, layer: layer, startX: e.clientX, origStart: layer.start, origProjDur: (FM.scene.project.duration || 0), moved: false, downTime: timeFromX(e.clientX), group: group.filter(g => !g.layer.locked), sup: restingLines(layer) };
      try { innerEl.setPointerCapture(e.pointerId); } catch (_) {}
      if (FM.playing) FM.pause();
    });
    clip.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); FM.selectLayer(layer.id); if (FM.contextMenu && FM.layerMenuItems) FM.contextMenu.show(e.clientX, e.clientY, FM.layerMenuItems(layer)); });
    clip.addEventListener('dblclick', (e) => { e.stopPropagation(); FM.selectLayer(layer.id); if (FM.inspector && FM.inspector.openCategory) FM.inspector.openCategory('element'); });
    ['left', 'right'].forEach(edge => {
      const grip = document.createElement('div');
      grip.className = 'clip-grip ' + edge;
      grip.title = 'Trim ' + edge + ' edge';
      const ARM_MS = 300;
      FM._trimArmMs = ARM_MS;
      let armTimer = null, armAt = null;
      let armWatch = null;
      const unwatch = () => { if (!armWatch) return; if (armWatch.move) window.removeEventListener('pointermove', armWatch.move, true); window.removeEventListener('pointerup', armWatch.end, true); window.removeEventListener('pointercancel', armWatch.end, true); armWatch = null; };
      const disarm = () => { if (armTimer) { clearTimeout(armTimer); armTimer = null; } armAt = null; unwatch(); grip.classList.remove('armed'); };
      const beginTrim = (e) => {
        if (roNow()) return;
        try { grip.setPointerCapture(e.pointerId); } catch (_) {}
        const m = FM.media.get(layer.id);
        touchGesture();
        trimDrag = { pid: e.pointerId, fx0: (parseFloat(layer.fxTimeOffset) || 0), fxHad: Object.prototype.hasOwnProperty.call(layer, 'fxTimeOffset'), fxRaw: layer.fxTimeOffset, layer: layer, edge: edge, startX: e.clientX, lastX: e.clientX, _scrollFrames: 0, startScroll: timelineEl ? timelineEl.scrollLeft : 0, start: layer.start, dur: layer.duration, trim: layer.trimStart, srcDur: (m && m.duration) ? m.duration : Infinity, type: layer.type, sup: snappedTargetsOf(layer), caps: Array.isArray(layer.captions) ? layer.captions.map(c => ({ ...c })) : null };
        FM.selectLayer(layer.id);
        if (FM.playing) FM.pause();
      };
      grip.addEventListener('pointerdown', (e) => {
        const isTouch = (e.pointerType === 'touch' || e.pointerType === 'pen');
        if (!isTouch) { e.stopPropagation(); e.preventDefault(); }
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (layer.locked && !isTouch) lockedPull(layer, e);
        if (layer.locked || pinch) return;
        if (!isTouch) { beginTrim(e); return; }
        disarm();
        const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
        armAt = { x: x0, y: y0 };
        const at = { clientX: x0, pointerId: pid };
        const move = (ev) => { if (ev.pointerId !== pid) return; if (Math.abs(ev.clientX - x0) > 8 || Math.abs(ev.clientY - y0) > 8) disarm(); };
        const end = (ev) => { if (ev.pointerId === pid) disarm(); };
        armWatch = { move, end };
        window.addEventListener('pointermove', move, true);
        window.addEventListener('pointerup', end, true);
        window.addEventListener('pointercancel', end, true);
        armTimer = setTimeout(() => {
          armTimer = null; unwatch();
          if (layer.locked || pinch) return;
          if (!grip.isConnected) return;
          if (clipTap && clipTap.pointerId === pid && clipTap.layer === layer) { if (clipTap.holdTimer) clearTimeout(clipTap.holdTimer); clipTap = null; }
          grip.classList.add('armed');
          beginTrim(at);
          if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} }
          const released = (ev) => { if (ev.pointerId !== pid) return; unwatch(); grip.classList.remove('armed'); };
          armWatch = { move: null, end: released };
          window.addEventListener('pointerup', released, true);
          window.addEventListener('pointercancel', released, true);
        }, ARM_MS);
      });
      clip.appendChild(grip);
    });
    if (layer.id === FM.scene.selectedId && layer.type === 'video' && !layer.locked) {
      const m = FM.media.get(layer.id);
      const advTotal = FM.layerSourceAdvance ? FM.layerSourceAdvance(layer, layer.duration) : layer.duration * (FM.isAnimated(layer.speed) ? 1 : (layer.speed || 1));
      if (m && isFinite(m.duration) && m.duration - advTotal > 0.05) {
        const slip = document.createElement('div');
        slip.className = 'clip-slip';
        slip.title = 'Slip: slide the media inside the clip (position & length stay put)';
        slip.textContent = '⇄';
        { const d = FM.drawnIcon && FM.drawnIcon('swap'); if (d) { slip.textContent = ''; slip.appendChild(d); slip.setAttribute('data-em', 'swap'); } }
        const armSlip = (e, immediate) => {
          if (pinch || roNow()) return;
          try { slip.setPointerCapture(e.pointerId); } catch (_) {}
          touchGesture();
          slipDrag = { pid: e.pointerId, layer: layer, startX: e.clientX, trim0: layer.trimStart || 0, rate: advTotal / Math.max(1e-6, layer.duration), max: m.duration - advTotal, m: m, pps: pxPerSec() };
          FM.selectLayer(layer.id);
          if (FM.playing) FM.pause();
          beginSlipGhost(slipDrag, clip);
          if (!immediate) { slip.classList.add('armed'); if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} } }
        };
        slip.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (pinch) return;
          if (e.pointerType === 'mouse') { e.stopPropagation(); e.preventDefault(); armSlip(e, true); return; }

          const pid = e.pointerId, x0 = e.clientX, y0 = e.clientY;
          let armTimer = setTimeout(() => {
            armTimer = null;
            if (!slip.isConnected) return;
            if (clipTap && clipTap.pointerId === pid && clipTap.layer === layer) { if (clipTap.holdTimer) clearTimeout(clipTap.holdTimer); clipTap = null; }
            armSlip({ pointerId: pid, clientX: x0 }, false);
          }, FM._trimArmMs || 300);
          const cancel = () => {
            if (armTimer) { clearTimeout(armTimer); armTimer = null; }
            slip.classList.remove('armed');
            window.removeEventListener('pointermove', moved, true);
            window.removeEventListener('pointerup', cancel, true);
            window.removeEventListener('pointercancel', cancel, true);
          };
          const moved = (ev) => {
            if (ev.pointerId !== pid || !armTimer) return;
            if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel();
          };
          window.addEventListener('pointermove', moved, true);
          window.addEventListener('pointerup', cancel, true);
          window.addEventListener('pointercancel', cancel, true);
        });
        clip.appendChild(slip);
      }
    }
    if (FM.captions && FM.captions.isTrack(layer) && !layer.locked) {
      clip.title = layer.name;
      FM.captions.cues(layer).forEach((cue, ci) => {
        const seen = cueSeen(layer, cue), w = Math.max(4, (seen.e - seen.s) * pps);
        const chip = document.createElement('div');
        const wide = w >= 46;
        chip.className = 'cap-cue' + (FM.captions.indexAt(layer, FM.time) === ci ? ' live' : '') + (wide ? ' cap-cue--wide' : '');
        chip.style.left = (seen.s * pps) + 'px';
        chip.style.width = w + 'px';
        chip.dataset.ci = ci;
        if (wide) chip.style.setProperty('--in', Math.max(0, Math.min(8, w / 4 - 12)).toFixed(1) + 'px');
        const lbl = document.createElement('span');
        lbl.className = 'cap-cue-lbl';
        lbl.textContent = (cue.text || '').trim() || '…';
        chip.appendChild(lbl);
        chip.title = (cue.text || '(empty cue)') + '  ' + cue.start.toFixed(2) + ' to ' + cue.end.toFixed(2) + 's\nDrag to move (press-and-hold on touch) · edges to trim · double-click to type';
        const CUE_HOLD = 300;
        const beginCue = (mode, clientX, pointerId, captureEl, o) => {
          if (clipTap) { if (clipTap.holdTimer) clearTimeout(clipTap.holdTimer); clipTap = null; }
          if (!o.finger && FM.scene.selectedId !== layer.id) FM.selectLayer(layer.id);
          if (FM.playing) FM.pause();
          try { if (pointerId != null) (captureEl && captureEl.isConnected ? captureEl : innerEl).setPointerCapture(pointerId); } catch (_) {}
          touchGesture();
          cueDrag = { pid: (pointerId != null ? pointerId : null), layer: layer, cue: cue, mode: mode, startX: clientX, s0: cue.start, e0: cue.end, moved: false, mates: o.free ? [] : cueMates(layer, cue, mode), left: {}, finger: !!o.finger };
          lightCue(layer, cue, mode, cueDrag.mates, true);
        };
        const seekToCue = (x) => {
          const inside = q => { const r = q.getBoundingClientRect(); return x >= r.left && x < r.right; }, other = x == null || inside(chip) ? null : Array.from(clip.querySelectorAll('.cap-cue')).find(inside);
          seekCue(layer, other ? FM.captions.cues(layer)[+other.dataset.ci] || cue : cue);
        };
        const startCue = (e, mode) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (pinch) return;
          const captureEl = mode === 'move' ? chip : e.currentTarget;
          if (e.pointerType === 'touch' || e.pointerType === 'pen') {
            const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, mine = !roNow();
            const seen = mine && mode !== 'move' && chip.classList.contains('live'), clock = q => q.timeStamp || performance.now(), t0 = clock(e);
            let armed = true, timer = 0;
            const unwatch = () => {
              armed = false; clearTimeout(timer); if (seen) unlightCues();
              window.removeEventListener('pointermove', watch, true);
              window.removeEventListener('pointerup', release, true);
              window.removeEventListener('pointercancel', unwatch, true);
            };
            const watch = (ev) => {
              if (ev.pointerId !== pid) return;
              const ax = Math.abs(ev.clientX - x0), ay = Math.abs(ev.clientY - y0);
              if (seen && ax >= 4 && ax >= ay && clock(ev) - t0 >= (FM.scene.selectedId === layer.id ? 30 : 80)) { unwatch(); if (!pinch && chip.isConnected) beginCue(mode, x0, pid, captureEl, { finger: true }); return; }
              if (seen ? (ax > 4 && ax > ay) || ax >= 8 || ay >= 8 : ax > 8 || ay > 8) unwatch();
            };
            const release = (ev) => {
              if (ev.pointerId !== pid) return;
              const clean = armed && Math.abs(ev.clientX - x0) <= 8 && Math.abs(ev.clientY - y0) <= 8;
              unwatch();
              if (clean) seekToCue(ev.clientX);
            };
            timer = setTimeout(() => {
              if (!armed) return;
              unwatch();
              if (pinch || !mine || !chip.isConnected) return;
              beginCue(mode, x0, pid, captureEl, { finger: true });
              if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} }
            }, CUE_HOLD);
            window.addEventListener('pointermove', watch, true);
            window.addEventListener('pointerup', release, true);
            window.addEventListener('pointercancel', unwatch, true);
            if (seen) lightCue(layer, cue, mode, cueMates(layer, cue, mode), false);
            return;
          }
          e.stopPropagation(); e.preventDefault();
          if (roNow()) { FM.selectLayer(layer.id); seekToCue(); return; }
          beginCue(mode, e.clientX, e.pointerId, captureEl, { free: !!e.shiftKey });
        };
        chip.addEventListener('pointerdown', (e) => {
          if (e.target && e.target.closest && e.target.closest('.cap-cue-grip')) return;
          startCue(e, 'move');
        });
        chip.addEventListener('dblclick', (e) => {
          e.stopPropagation(); e.preventDefault();
          FM.selectLayer(layer.id);
          seekCue(layer, cue);
          if (FM.textEdit) FM.textEdit.start(layer.id, { selectAll: true, cue: cue });
        });
        if (wide) ['l', 'r'].forEach(side => {
          const g = document.createElement('div');
          g.className = 'cap-cue-grip ' + side;
          g.addEventListener('pointerdown', (e) => startCue(e, side === 'l' ? 'trimL' : 'trimR'));
          chip.appendChild(g);
        });
        clip.appendChild(chip);
      });
    }
    lane.appendChild(clip);
    if (layer.id === FM.scene.selectedId) {
      const focus = FM.kfFocusProps ? FM.kfFocusProps(layer) : null;
      const inFocus = (prop) => !!focus && focus.indexOf(prop) >= 0;
      const entries = [];
      const inPiece = (kt) => kt >= layer.start - 1e-3 && kt <= layer.start + layer.duration + 1e-3;
      FM.animatedProps(layer).forEach(prop => {
        const live = inFocus(prop);
        prop.kf.forEach(kf => { if (live || inPiece(kf.t)) entries.push({ prop: prop, kf: kf, t: Math.round(kf.t * 1000) / 1000, live: live }); });
      });
      entries.sort((a, b) => (a.live === b.live) ? 0 : (a.live ? 1 : -1));
      const liveStackAt = (t) => entries.filter(en => en.live && en.t === t);
      entries.forEach(entry => {
        const tt = entry.t;
        const dot = document.createElement('div');
        entry.dot = dot;
        const shapeKf = easeKfOf(entry.prop, entry.kf);
        const dotEase = shapeKf.e || (shapeKf.bez ? 'custom' : 'linear');
        const easeClass = dotEase === 'hold' ? 'ease-hold'
          : dotEase === 'linear' ? 'ease-linear'
            : (dotEase === 'overshoot' || dotEase === 'anticipate') ? 'ease-back'
              : dotEase === 'custom' ? 'ease-custom' : 'ease-smooth';
        dot.className = 'kf-dot ' + easeClass + (entry.live ? ' kf-live' : ' kf-idle');
        dot.style.left = (PAD + tt * pps) + 'px';
        const inL = (tt - layer.start) * pps, inR = (layer.start + layer.duration - tt) * pps, IN = Math.min(8, (inL + inR) / 4);
        if (inL > -0.5 && inR > -0.5) {
          if (Math.min(inL, inR) < 26) dot.classList.add('kf-edge');
          const by = inL < 2 * IN ? IN - inL / 2 : inR < 2 * IN ? inR / 2 - IN : 0;
          if (by) dot.style.setProperty('--kf-in', by.toFixed(1) + 'px');
          if (by < 0) clip.classList.add('kf-last');
        }
        dot.dataset.t = tt;
        dot.title = entry.live
          ? 'Drag to retime · double-click to delete'
          : 'Open this property\u2019s editor to move this keyframe';
        dot.addEventListener('pointerdown', (e) => {
          e.stopPropagation(); e.preventDefault();
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          if (layer.locked && entry.live && !roNow()) lockedPull(layer, e);
          if (layer.locked || pinch) return;
          try { dot.setPointerCapture(e.pointerId); } catch (_) {}
          if (!entry.live) return;
          const stack = liveStackAt(tt);
          const kfs = stack.map(en => en.kf);
          const dots = stack.map(en => en.dot).filter(Boolean);
          if (roNow()) return;
          touchGesture();
          kfDrag = { pid: e.pointerId, layer: layer, kfs: kfs, dot: dot, dots: dots, orig: kfs.map(k => k.t), armed: false,
                     downX: e.clientX, downY: e.clientY,
                     finger: e.pointerType !== 'mouse',
                     openMenu: (mx, my) => openKfMenu(mx, my) };
          kfDrag.armTimer = setTimeout(() => {
            if (!kfDrag || kfDrag.dot !== dot) return;
            kfDrag.armTimer = 0;
            kfDrag.armed = true;
            kfDots(kfDrag).forEach(d => d.classList.add('kf-dragging'));
            if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) {} }
          }, KF_HOLD_MS);
          if (FM.playing) FM.pause();
        });
        const stackOf = () => (entry.live ? liveStackAt(tt) : [entry]);
        dot.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (FM.lockedNo && FM.lockedNo(layer)) return;
          stackOf().forEach(en => deleteKeyframesAt(layer, tt, en.prop));
          FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); FM.requestRender(); if (FM.history) FM.history.commit();
        });
        const openKfMenu = (mx, my) => {
          if (!FM.contextMenu || !FM.EASE_PRESETS) return;
          const inUse = {};
          stackOf().forEach(en => { const k = easeKfOf(en.prop, en.kf); if (k) inUse[k.ez ? 'ez' : (k.e || (k.bez ? 'custom' : 'linear'))] = true; });
          const inUseKeys = Object.keys(inUse);
          const easeNow = inUseKeys.length === 1 ? inUseKeys[0] : null;
          const items = Object.keys(FM.EASE_PRESETS).map(key => ({
            label: EASE_LABELS[key] || key, checked: easeNow === key,
            action: () => {
              stackOf().forEach(en => { const k = easeKfOf(en.prop, en.kf); k.bez = FM.EASE_PRESETS[key].slice(); k.e = key; delete k.ez; });
              FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); FM.requestRender(); if (FM.history) FM.history.commit();
            },
          }));
          items.push({ sep: true });
          items.push({
            label: 'Hold (step)', checked: easeNow === 'hold',
            action: () => {
              stackOf().forEach(en => { const k = easeKfOf(en.prop, en.kf); k.e = 'hold'; delete k.bez; delete k.ez; });
              FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); FM.requestRender(); if (FM.history) FM.history.commit();
            },
          });
          items.push({ sep: true });
          const curLoop = layer.loopMode || 'none';
          [['none', 'Loop: off'], ['cycle', 'Loop: cycle'], ['pingpong', 'Loop: ping-pong']].forEach(pair => {
            items.push({
              label: pair[1], checked: curLoop === pair[0],
              action: () => {
                layer.loopMode = pair[0];
                FM.animatedProps(layer).forEach(p => { p.loopMode = pair[0]; });
                FM.requestRender(); if (FM.history) FM.history.commit();
              },
            });
          });
          items.push({ sep: true });
          items.push({ label: 'Copy keyframe', keeps: true, action: () => copyKfAt(layer, tt) });
          if (FM.kfClipboard && FM.kfClipboard.length) items.push({ label: 'Paste keyframe at playhead', action: () => pasteKfAtPlayhead() });
          items.push({ sep: true });
          items.push({ label: 'Delete keyframe', danger: true, action: () => {
            stackOf().forEach(en => deleteKeyframesAt(layer, tt, en.prop));
            FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); FM.requestRender(); if (FM.history) FM.history.commit();
          } });
          if (FM.heldByLock && FM.heldByLock(layer)) items.forEach(it => { if (it.action && !it.keeps) it.disabled = true; });
          FM.contextMenu.show(mx, my, items);
        };
        dot.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); openKfMenu(e.clientX, e.clientY); });
        dot.title = 'Drag to retime · hold or right-click for easing/delete · double-click to delete';
        if (entry.live) lane.appendChild(dot); else lane.insertBefore(dot, clip);
      });
    }
    return lane;
  }
  function addRowLabel() {
    return FM.scene.layers.length || waitingTracks() ? 'Tap to add a layer' : 'Tap here to start creating';
  }
  let addDragging = false, addGiveUp = null;
  const addProject = () => FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null; let addFrom = null;
  function isPhoneNow() { return isPhone(); }
  let preSoloScroll = null;
  function soloLayerId() {
    if (FM.selectMode || (FM.scene.selectedIds && FM.scene.selectedIds.length > 1)) return null;
    if (!isPhoneNow()) return null;
    if (FM.toolRow && FM.toolRow.list && FM.toolRow.list()) return null;
    const id = FM.scene.selectedId;
    return (id && FM.scene.layers.some(l => l.id === id)) ? id : null;
  }
  FM._soloLayerId = soloLayerId;
  function isEmptyStart() { return isPhoneNow() && !FM.scene.layers.length && !waitingTracks(); }
  const WAIT_S = 3;
  const WAIT_TRACKS = [
    { key: 'media', type: 'video', name: 'Media', words: 'Video or photo', tab: 'media', tile: 'Import media', art: 'photo' },
    { key: 'text', type: 'text', name: 'Text', words: 'A title or words', tab: 'object', tile: 'Text', art: 'tile' },
    { key: 'audio', type: 'audio', name: 'Audio', words: 'Music or sound', tab: 'audio', tile: 'Import audio', art: 'tab' },
  ];
  function waitingTracks() { return !FM.scene.layers.length && !!(FM._fullLook && FM._fullLook()); }
  FM._waitingTracks = waitingTracks;
  function syncWaiting(on) {
    if (!innerEl || innerEl.classList.contains('tl-waiting') === on) return;
    innerEl.classList.toggle('tl-waiting', on);
    HEAD_W = readHeadW();
    recomputePad();
  }
  function waitTile(t) {
    const tab = ((FM.addMenu && FM.addMenu._tabs && FM.addMenu._tabs()) || []).find(x => x.key === t.tab);
    const list = tab ? (typeof tab.options === 'function' ? tab.options() : tab.options) : null;
    return { tab: tab, tile: (list || []).find(o => o.label === t.tile) };
  }
  function buildWaitTrack(t) {
    const span = (cls, kids) => { const s = document.createElement('span'); s.className = cls; s.append(...(kids || [])); return s; };
    const art = t.art === 'photo' ? { icon: FM.addMenu && FM.addMenu.photoIcon } : waitTile(t)[t.art];
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'tl-wait';
    row.dataset.k = t.key;
    row.setAttribute('aria-label', t.name + ': ' + t.words);
    row.style.setProperty('--k', clipColorOf({ type: t.type }));
    const ic = span('tl-wait-ic'), plus = span('tl-wait-plus');
    if (art && art.icon) ic.innerHTML = String(art.icon).replace(/fm-ic-/g, 'fm-wt-');
    plus.innerHTML = PLUS_SVG;
    const slot = span('tl-wait-slot', [plus, span('tl-wait-words', [t.words])]);
    slot.style.left = PAD + 'px';
    slot.style.width = (WAIT_S * pxPerSec()) + 'px';
    row.append(span('tl-wait-head', [ic, span('tl-wait-name', [t.name])]), span('tl-wait-lane', [slot]));
    row.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (roNow()) return;
      const tile = waitTile(t).tile, has = !!(tile && tile.add), phone = isPhoneNow();
      if (has) tile.add();
      if (has && !(phone && tile.add.picks)) return;
      if (!phone) { openPanelMenu(e); return; }
      openOn(t.tab, () => openFromArea(growOrigin(e, null)));
      if (has) menuWaits();
    });
    row.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.stopPropagation();
      if (e.repeat) e.preventDefault();
    });
    return row;
  }
  function waitTab(e) {
    if (e.key !== 'Tab' || e.metaKey || e.ctrlKey || e.altKey || !timelineEl || !waitingTracks()) return;
    const at = document.activeElement, none = !at || at === document.body;
    if (!none && !timelineEl.contains(at)) return;
    if (timelineEl.closest('[inert]') || (FM.overlayOwnsScreen && FM.overlayOwnsScreen()) || (FM.fxSheetOpen && FM.fxSheetOpen())) return;
    const first = tracksEl.querySelector('.tl-wait'), panel = document.getElementById('timeline-panel'), r = timelineEl.getBoundingClientRect();
    if (!first || !panel || !panel.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) return;
    e.stopPropagation();
    if (none && !e.shiftKey) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', waitTab, true);
  function openPanelMenu(e) {
    if (document.body.classList.contains('fxb-b4r-open')) [FM.sfx, FM.elementsBrowser].forEach(b => { if (b && b.close) b.close(); });
    if (FM.selectLayer) FM.selectLayer(null);
    const panel = document.getElementById('inspector-panel'), tab = panel && panel.querySelector('.addmenu-tab.active');
    if (!tab) return;
    if (e && e.type === 'keydown') tab.focus({ preventScroll: true });
    if (!panel.animate) return;
    const lit = panel.animate([{ offset: 0, borderTopColor: 'var(--n-accent)', borderRightColor: 'var(--n-accent)', boxShadow: 'var(--n-add-shadow), 0 0 0 2px var(--n-accent)' }], { duration: 700, easing: 'ease-out' });
    lit.id = 'tl-panel-lit';
  }
  function applyEmptyStart() {
    const tlPanel = document.getElementById('timeline-panel');
    if (tlPanel) tlPanel.classList.toggle('tl-empty-start', isEmptyStart());
    const tlEl = document.getElementById('timeline'), rulerEl = document.getElementById('tl-rulerrow');
    if (tlPanel && tlEl && rulerEl && isEmptyStart()) tlPanel.style.setProperty('--tl-area-top', (tlEl.offsetTop + rulerEl.offsetHeight) + 'px');
    bindEmptyTap(tlPanel);
  }
  function bindEmptyTap(tlPanel) {
    const tl = document.getElementById('timeline');
    if (!tl || !tlPanel || tl._emptyTapBound) return;
    tl._emptyTapBound = true;
    tl.addEventListener('click', (e) => {
      if (!tlPanel.classList.contains('tl-empty-start') && !(isPhoneNow() && waitingTracks())) return;
      if (e.target.closest && e.target.closest('.tl-addrow, button, input, select, textarea, a, [role="button"], #tl-ruler, .tl-ruler')) return;
      openFromArea(growOrigin(e, null));
    });
    tl.addEventListener('pointerdown', (e) => {
      if (!tlPanel.classList.contains('tl-empty-start')) return;
      areaFx(tl, e.clientX, e.clientY);
    });
  }
  const FX_PULSE_TRAVEL = 360;
  const FX_PULSE_MS = 1100;
  const FX_PRESS_MS = 950;
  const FX_CALM_MS = 260;
  const FX_MAX = 3;
  const SVGNS = 'http://www.w3.org/2000/svg';
  let fxSafeBottom = null;
  let fxSeq = 0;
  function fxReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }
  function fxSafeBottomPx() {
    if (fxSafeBottom !== null) return fxSafeBottom;
    const p = document.createElement('div');
    p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(p);
    fxSafeBottom = parseFloat(getComputedStyle(p).paddingBottom) || 0;
    p.remove();
    return fxSafeBottom;
  }
  function emptyArea(tl) {
    const r = tl.getBoundingClientRect();
    const ruler = document.getElementById('tl-rulerrow');
    const top = ruler ? Math.min(r.bottom, Math.max(r.top, ruler.getBoundingClientRect().bottom)) : r.top;
    return { left: r.left, top: top, width: tl.clientWidth || r.width, height: r.bottom - top, bottom: r.bottom };
  }
  function fxHost(a, cls) {
    const panel = document.getElementById('timeline-panel');
    if (!panel) return null;
    const pr = panel.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'tl-areafx ' + cls;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = (a.left - pr.left - panel.clientLeft) + 'px';
    el.style.top = (a.top - pr.top - panel.clientTop) + 'px';
    el.style.width = a.width + 'px';
    el.style.height = a.height + 'px';
    panel.appendChild(el);
    return el;
  }
  function fxTeardown(el, ms) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms); }
  function fxHue(a, x, y) { return Math.round(((x - a.left) / a.width) * 300 + ((y - a.top) / a.height) * 60) % 360; }
  function fxRim(W, H, sb, IN, rt) {
    IN = IN === undefined ? 4 : IN;
    return { x0: IN, x1: W - IN, T: IN, B: H - Math.max(IN, Math.round(sb * 0.6)), rt: rt === undefined ? 14 : rt, rb: sb > 0 ? 34 : 14, cx: W / 2 };
  }
  function fxHalves(g) {
    const half = function (s) {
      const xe = s < 0 ? g.x0 : g.x1, sw = s < 0 ? 1 : 0;
      return 'M' + g.cx + ',' + g.B + ' L' + (xe - s * g.rb) + ',' + g.B + ' A' + g.rb + ',' + g.rb + ' 0 0 ' + sw + ' ' + xe + ',' + (g.B - g.rb) +
        ' L' + xe + ',' + (g.T + g.rt) + ' A' + g.rt + ',' + g.rt + ' 0 0 ' + sw + ' ' + (xe - s * g.rt) + ',' + g.T + ' L' + g.cx + ',' + g.T;
    };
    return { a: half(-1), b: half(1), from: [g.cx, g.B], meet: [g.cx, g.T] };
  }
  function areaPulse(a) {
    const host = fxHost(a, 'tl-areafx--pulse');
    if (!host) return null;
    const W = a.width, H = a.height;
    fxLap(host, W, H, fxHalves(fxRim(W, H, fxSafeBottomPx())));
    fxTeardown(host, FX_PULSE_MS + 150);
    return host;
  }
  function fxLap(host, W, H, halves) {
    const mx = halves.meet[0], my = halves.meet[1];
    const id = 'fxp' + (++fxSeq);
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = '<defs><linearGradient id="' + id + 't" x1="' + halves.from[0] + '" y1="' + halves.from[1] + '" x2="' + mx + '" y2="' + my + '" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#5ac7ed"/><stop offset=".55" stop-color="#96e8ff"/><stop offset="1" stop-color="#c9b8ff"/></linearGradient></defs>';
    host.appendChild(svg);
    const ease = 'cubic-bezier(.33,0,.2,1)';
    const travelEnd = FX_PULSE_TRAVEL / FX_PULSE_MS;
    [halves.a, halves.b].forEach(function (d) {
      const mk = function (cls, stroke, w, op) {
        const p = document.createElementNS(SVGNS, 'path');
        p.setAttribute('class', cls); p.setAttribute('d', d); p.setAttribute('fill', 'none');
        p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', w); p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-opacity', op);
        svg.appendChild(p);
        return p;
      };
      const trails = [mk('fx-trail', 'url(#' + id + 't)', 6, 0.22), mk('fx-trail', 'url(#' + id + 't)', 1.6, 1)];
      const heads = [[mk('fx-head', '#5ac7ed', 10, 0.22), 110], [mk('fx-head', '#96e8ff', 5, 0.45), 70], [mk('fx-head fx-core', '#f2fdff', 2.4, 1), 40]];
      const L = trails[1].getTotalLength();
      trails.forEach(function (tp) {
        tp.style.strokeDasharray = L + ' ' + L;
        tp.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: FX_PULSE_TRAVEL, easing: ease, fill: 'forwards' });
        tp.animate([{ opacity: 0.95 }, { opacity: 0.95, offset: travelEnd }, { opacity: 0 }], { duration: FX_PULSE_MS, fill: 'forwards' });
      });
      heads.forEach(function (hd) {
        const p = hd[0], len = hd[1];
        p.style.strokeDasharray = len + ' ' + (L * 2);
        p.animate([{ strokeDashoffset: len }, { strokeDashoffset: len - L }], { duration: FX_PULSE_TRAVEL, easing: ease, fill: 'forwards' });
        p.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: (FX_PULSE_TRAVEL - 40) / FX_PULSE_MS },
          { opacity: 0, offset: (FX_PULSE_TRAVEL + 140) / FX_PULSE_MS }, { opacity: 0 }], { duration: FX_PULSE_MS, fill: 'forwards' });
      });
    });
    return svg;
  }
  function areaPress(a, x, y) {
    const host = fxHost(a, 'tl-areafx--press');
    if (!host) return null;
    const W = a.width, H = a.height, lx = x - a.left, ly = y - a.top, h = fxHue(a, x, y), N = 6;
    host.dataset.x = String(Math.round(lx)); host.dataset.y = String(Math.round(ly)); host.dataset.h = String(h);
    const add = function (cls, css) { const d = document.createElement('div'); d.className = cls; d.style.cssText = css; host.appendChild(d); return d; };
    const tint = add('fx-tint', 'width:' + W + 'px;height:' + H + 'px;background:linear-gradient(90deg,hsla(' + h + ',95%,55%,.20),hsla(' +
      (h + 80) + ',95%,55%,.16),hsla(' + (h + 160) + ',95%,55%,.20))');
    tint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: FX_PRESS_MS, fill: 'both' });
    const CW = Math.round(W / 2.6), CH = Math.round(H * 1.5);
    for (let i = 0; i < N; i++) {
      const hh = (h + i * 42) % 360;
      const tx = W * (i + 0.5) / N, drift = (i % 2 ? 1 : -1) * 18;
      const c = add('fx-curtain', 'width:' + CW + 'px;height:' + CH + 'px;background:radial-gradient(closest-side,hsla(' + hh + ',100%,70%,.95),hsla(' +
        (hh + 18) + ',100%,60%,.55) 45%,hsla(' + (hh + 30) + ',100%,55%,0) 100%)');
      const y0 = ly - CH / 2, y1 = H / 2 - CH / 2;
      c.animate([
        { transform: 'translate(' + (lx - CW / 2) + 'px,' + y0 + 'px) scale(.12,.18)', opacity: 0 },
        { transform: 'translate(' + (tx - CW / 2) + 'px,' + y1 + 'px) scale(.85,.9)', opacity: 0.95, offset: 0.32 },
        { transform: 'translate(' + (tx - CW / 2 + drift) + 'px,' + y1 + 'px) scale(1.15,1.05) skewX(' + (drift / 3) + 'deg)', opacity: 0 }
      ], { duration: FX_PRESS_MS, delay: Math.abs(tx - lx) / W * 90, easing: 'cubic-bezier(.2,.75,.3,1)', fill: 'both' });
    }
    const core = add('fx-core', 'width:160px;height:160px;background:radial-gradient(closest-side,rgba(255,255,255,.95),hsla(' + h +
      ',100%,78%,.6) 38%,hsla(' + h + ',100%,70%,0))');
    core.animate([{ transform: 'translate(' + (lx - 80) + 'px,' + (ly - 80) + 'px) scale(.15)', opacity: 1 },
      { transform: 'translate(' + (lx - 80) + 'px,' + (ly - 80) + 'px) scale(1.4)', opacity: 0 }],
      { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' });
    fxTeardown(host, FX_PRESS_MS + 200);
    return host;
  }
  function areaCalm(a, x, y) {
    const host = fxHost(a, 'tl-areafx--calm');
    if (!host) return null;
    const h = fxHue(a, x, y);
    host.dataset.h = String(h);
    host.style.background = 'hsla(' + h + ',90%,60%,.16)';
    host.style.boxShadow = 'inset 0 0 0 1.5px rgba(150,232,255,.75)';
    host.style.borderRadius = '14px';
    host.animate([{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: FX_CALM_MS, easing: 'ease-out', fill: 'forwards' });
    fxTeardown(host, FX_CALM_MS + 120);
    return host;
  }
  function areaFx(tl, clientX, clientY) {
    if (!tl) return;
    const a = emptyArea(tl);
    if (!(a.width > 0) || !(a.height > 0)) return;
    const panel = document.getElementById('timeline-panel');
    if (!panel) return;
    if (fxReduced()) {
      if (!panel.querySelector('.tl-areafx--calm')) areaCalm(a, clientX, clientY);
      return;
    }
    if (!panel.querySelector('.tl-areafx--pulse')) areaPulse(a);
    if (panel.querySelectorAll('.tl-areafx--press').length < FX_MAX) areaPress(a, clientX, clientY);
  }
  const RIM_IN = 1.5;
  function growOrigin(e, ctl) {
    if (e && e.type !== 'keydown' && isFinite(e.clientX) && isFinite(e.clientY) && (e.clientX || e.clientY)) return { x: e.clientX, y: e.clientY };
    const plus = (ctl && ctl.querySelector && ctl.querySelector('.tl-addrow-plus')) || document.querySelector('.tl-addrow .tl-addrow-plus');
    const box = plus || ctl;
    if (!box || !box.getBoundingClientRect) return null;
    const r = box.getBoundingClientRect();
    return (r.width > 0 || r.height > 0) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }
  function openFromArea(origin) {
    const wait = waitingTracks();
    if (!(wait || isEmptyStart()) || (FM.home && FM.home.isOpen && FM.home.isOpen())) return;
    if (!(FM.mobile && FM.mobile.openAdd)) return;
    const sheet = document.getElementById('add-sheet');
    const wasOpen = !!(sheet && sheet.classList.contains('open'));
    FM.mobile.openAdd({ grow: true, origin: origin || growOrigin(null, null) });
    if (!sheet || !sheet.classList.contains('open')) return;
    if (wasOpen) return;
    guardArrival(sheet);
    if (wait) return;
    const grown = sheet.classList.contains('add-grow');
    if (grown) [].slice.call(sheet.querySelectorAll('.add-sheet-rim')).forEach(function (n) { n.remove(); });
    else if (!menuRim(sheet)) return;
    const panel = document.getElementById('timeline-panel');
    const lap = panel && panel.querySelector('.tl-areafx--pulse:not(.is-handed-over)');
    if (lap) {
      lap.classList.add('is-handed-over');
      lap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
      fxTeardown(lap, 200);
    }
  }
  function openFromRow(row, pulse) {
    if (!(FM.mobile && FM.mobile.openAdd)) return;
    const sheet = document.getElementById('add-sheet');
    const wasOpen = !!(sheet && sheet.classList.contains('open'));
    FM.mobile.openAdd({ grow: true, from: 'row', row: row });
    if (wasOpen || !sheet || !sheet.classList.contains('open') || !sheet.classList.contains('add-grow')) return;
    guardArrival(sheet);
    if (pulse) pulse.classList.remove('is-pulsing');
  }
  const DOUBLE_TAP_MS = 300;
  function guardArrival(sheet) {
    let ms = DOUBLE_TAP_MS;
    sheet.getAnimations().forEach(function (an) {
      const t = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null;
      if (t && isFinite(t.endTime)) ms = Math.max(ms, t.endTime - (+an.currentTime || 0));
    });
    if (!sheet._arriveHooked) {
      sheet._arriveHooked = true;
      sheet.addEventListener('pointerdown', function () { sheet._arrivePressAt = sheet.classList.contains('is-arriving') ? performance.now() : 0; }, true);
      sheet.addEventListener('click', function (e) {
        const at = sheet._arrivePressAt;
        sheet._arrivePressAt = 0;
        if (at && performance.now() - at < 1500) { e.stopPropagation(); e.preventDefault(); }
      }, true);
    }
    clearTimeout(sheet._arriveTimer);
    sheet.classList.add('is-arriving');
    sheet._arriveTimer = setTimeout(function () { sheet._arriveTimer = 0; sheet.classList.remove('is-arriving'); }, Math.ceil(ms));
  }
  function menuRim(sheet) {
    [].slice.call(sheet.querySelectorAll('.add-sheet-rim')).forEach(function (n) { n.remove(); });
    if (fxReduced()) return null;
    const W = sheet.offsetWidth, H = sheet.offsetHeight;
    if (!(W > 0) || !(H > 0)) return null;
    const host = document.createElement('div');
    host.className = 'add-sheet-rim';
    host.setAttribute('aria-hidden', 'true');
    host.style.left = -sheet.clientLeft + 'px'; host.style.top = -sheet.clientTop + 'px';
    host.style.width = W + 'px'; host.style.height = H + 'px';
    sheet.appendChild(host);
    const r = parseFloat(getComputedStyle(sheet).borderTopLeftRadius) || 16;
    fxLap(host, W, H, fxHalves(fxRim(W, H, fxSafeBottomPx(), RIM_IN, Math.max(0, r - RIM_IN))));
    fxTeardown(host, FX_PULSE_MS + 150);
    return host;
  }
  FM._areaFx = { area: emptyArea, fire: areaFx, PULSE_MS: FX_PULSE_MS, PULSE_TRAVEL: FX_PULSE_TRAVEL, PRESS_MS: FX_PRESS_MS, CALM_MS: FX_CALM_MS, MAX: FX_MAX, RIM_IN: RIM_IN };
  FM._isEmptyStart = isEmptyStart;
  const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.6v12.8M5.6 12h12.8"/></svg>';
  function openOn(tab, open) {
    const M = FM.addMenu; if (M && M.startOn) M.startOn(tab);
    open();
    if (M && M.startOn) M.startOn(null);
  }
  function menuWaits() { if (FM.mobile && FM.mobile.addPicks) FM.mobile.addPicks(); }
  const ADD_MARKS = [
    { key: 'media', said: 'Add media', wait: 0, art: 'fill-rule="evenodd" d="M4.6 4.5H16.2L21.8 10.1V17.4A2.1 2.1 0 0 1 19.7 19.5H4.6A2.1 2.1 0 0 1 2.5 17.4V6.6A2.1 2.1 0 0 1 4.6 4.5ZM5.1 16.7H19.2L14.6 11.7L12.3 14.2L9.2 10.7ZM12.4 8.5A1.5 1.5 0 1 0 15.4 8.5A1.5 1.5 0 1 0 12.4 8.5Z"' },
    { key: 'text', said: 'Add text', wait: 1, art: 'd="M9.97 3.47L13.91 3.47L13.91 18.64L15.8 19.36L15.8 19.9L8.09 19.9L8.09 19.36L9.97 18.64ZM18.66 4.17L4.96 4.17L6.54 3.75L4.26 7.91L3.52 7.76L4.1 1.74L4.52 1.74L6.72 2.98L5.26 2.67L18.36 2.67L17.28 2.98L19.48 1.74L19.9 1.74L20.48 7.76L19.74 7.91L17.44 3.75Z"' },
    { key: 'shape', said: 'Add a shape', tab: 'shape', art: 'd="M4.4 2.7H12.6A1.7 1.7 0 0 1 14.3 4.4V8.54A7.3 7.3 0 0 0 8.54 14.3H4.4A1.7 1.7 0 0 1 2.7 12.6V4.4A1.7 1.7 0 0 1 4.4 2.7ZM9.9 15.7A5.8 5.8 0 1 1 21.5 15.7A5.8 5.8 0 1 1 9.9 15.7Z"' },
    { key: 'sound', said: 'Add sound', tab: 'audio', art: 'd="M7.9 6.5L20.3 3.3V8L7.9 11.2ZM7.9 6.5H9.9V18H7.9ZM18.3 3.9H20.3V15.6H18.3ZM3.08 19.21A3.6 2.8 -18 0 1 9.92 16.99A3.6 2.8 -18 0 1 3.08 19.21ZM13.48 16.81A3.6 2.8 -18 0 1 20.32 14.59A3.6 2.8 -18 0 1 13.48 16.81Z"' },
  ];
  let rowLanded = false;
  let markDown = null;
  function markUp() { if (markDown) { markDown.classList.remove('is-pressed'); markDown = null; } }
  window.addEventListener('pointerup', markUp, true); window.addEventListener('pointercancel', markUp, true);
  function buildAddMarks(row, pulse) {
    const box = document.createElement('span'); box.className = 'tl-add-marks';
    ADD_MARKS.forEach(m => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tl-add-mark'; b.dataset.k = m.key; b.setAttribute('aria-label', m.said);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path ' + m.art + '/></svg>';
      b.addEventListener('pointerdown', (e) => { if ((e.pointerType === 'mouse' && e.button !== 0) || caughtGlide(e)) return; markUp(); markDown = b; b.classList.add('is-pressed'); });
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && markDown === b) markUp(); });
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation(); markUp();
        if (roNow() || addDragging) return;
        const t = m.tab ? null : WAIT_TRACKS[m.wait], tile = t && waitTile(t).tile, has = !!(tile && tile.add);
        if (has) tile.add();
        if (has && !tile.add.picks) return;
        openOn(m.tab || t.tab, () => openFromRow(row, pulse));
        if (has) menuWaits();
      });
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.stopPropagation(); if (e.repeat) e.preventDefault();
      });
      box.appendChild(b);
    });
    return box;
  }
  FM._addMarks = ADD_MARKS;
  function quickMarks(box, row, pulse) {
    const own = Array.from(box.children);
    box.replaceChildren(...FM.quickAdd.four().map(m => own.find(b => b.dataset.k === m.key) || quickMark(m, row, pulse)));
  }
  function quickMark(m, row, pulse) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tl-add-mark'; b.dataset.k = m.key; b.setAttribute('aria-label', m.said);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + m.svg + '</svg>';
    if (m.off) FM.quickAdd.dim(b, m);
    b.addEventListener('pointerdown', e => { if ((e.pointerType === 'mouse' && e.button !== 0) || caughtGlide(e)) return; markUp(); markDown = b; b.classList.add('is-pressed'); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && markDown === b) markUp(); });
    b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation(); markUp();
      if (roNow() || addDragging) return;
      const tile = m.tile && waitTile(m).tile;
      if (m.run) m.run(); else if (tile && tile.add) tile.add(); else openOn(m.tab, () => openFromRow(row, pulse));
    });
    b.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.stopPropagation(); if (e.repeat) e.preventDefault(); });
    return b;
  }
  const HOLD_ROW = 450;
  function holdsMarks(row) {
    let timer = 0, x = 0, y = 0, id = null, fired = false;
    const moved = e => { if (e.pointerId === id && Math.hypot(e.clientX - x, e.clientY - y) > 10) drop(); };
    const lifted = e => { if (e.pointerId === id) drop(); };
    const second = e => { if (e.pointerId !== id) drop(); };
    const EARS = [['pointermove', moved], ['pointerup', lifted], ['pointercancel', lifted], ['pointerdown', second]];
    function drop() { clearTimeout(timer); timer = 0; id = null; EARS.forEach(a => window.removeEventListener(a[0], a[1], true)); }
    row.addEventListener('pointerdown', e => {
      drop(); fired = false;
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || caughtGlide(e) || roNow() || addDragging) return;
      const mark = e.target.closest('.tl-add-mark'), at = mark ? Array.from(mark.parentNode.children).indexOf(mark) : 0;
      id = e.pointerId; x = e.clientX; y = e.clientY;
      EARS.forEach(a => window.addEventListener(a[0], a[1], true));
      timer = setTimeout(() => {
        drop();
        if (!tracksEl.querySelector(':scope > .tl-addrow .tl-add-marks') || addDragging) return;
        fired = true; dragging = false; scrub = null; markUp(); row.classList.remove('is-pressed');
        FM.quickAdd.open(at);
      }, HOLD_ROW);
    });
    row.addEventListener('click', e => { if (fired && e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }
  function buildAddRow() {
    const phone = isPhoneNow();
    const wait = waitingTracks(), line = !phone && !wait;
    const row = document.createElement('div');
    const empty = isEmptyStart();
    const own = !line && !empty && !!(FM._fullLook && FM._fullLook()), marked = own && !wait;
    row.className = 'tl-addrow' + (line ? ' tl-addrow--line' : '') + (empty ? ' tl-addrow--empty' : '') + (own ? ' tl-addrow--own' : '') + (addDragging ? ' tl-addrow-dragging' : '');
    row.setAttribute('role', marked ? 'group' : 'button');
    if (!marked) row.tabIndex = 0;
    const panel = document.getElementById('timeline-panel'), ring = on => { if (panel) panel.toggleAttribute('data-add-kb', on); };
    ring(false); row.addEventListener('focus', () => ring(row.matches(':focus-visible'))); row.addEventListener('blur', () => ring(false));
    row.setAttribute('aria-label', line ? 'Where new layers go: click to add, drag to move' : phone ? addRowLabel() : 'Click to add a layer');
    const inner = document.createElement('div');
    inner.className = 'tl-addrow-inner';
    const pulse = document.createElement('span');
    pulse.className = 'tl-addrow-pulse';
    pulse.setAttribute('aria-hidden', 'true');

    const plus = document.createElement('span');
    plus.className = 'tl-addrow-plus';
    plus.innerHTML = PLUS_SVG;
    const label = document.createElement('span');
    label.className = 'tl-addrow-label'; label.textContent = line ? 'New layers go here' : row.getAttribute('aria-label');
    const head = document.createElement('span');
    head.className = 'tl-addrow-head';
    head.appendChild(plus);
    if (marked) { plus.setAttribute('role', 'button'); plus.tabIndex = 0; plus.setAttribute('aria-label', 'Add a layer'); }
    if (own) inner.append(head); else inner.append(head, label);
    if (marked) inner.append(buildAddMarks(row, pulse));
    if (marked && FM.quickAdd) { quickMarks(inner.lastChild, row, pulse); holdsMarks(row); }
    row.appendChild(inner);
    row.appendChild(pulse);
    const firePulse = () => {
      pulse.classList.remove('is-pulsing');
      void pulse.offsetWidth;
      pulse.classList.add('is-pulsing');
    };
    pulse.addEventListener('animationend', () => pulse.classList.remove('is-pulsing'));
    const onMark = e => !!(e.target.closest && e.target.closest('.tl-add-mark'));
    if (!empty) row.addEventListener('pointerdown', e => { if (!onMark(e) && !caughtGlide(e)) firePulse(); });
    if (!empty) {
      const unpress = () => row.classList.remove('is-pressed');
      row.addEventListener('pointerdown', e => { if (!onMark(e) && !caughtGlide(e)) row.classList.add('is-pressed'); });
      ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(ev => row.addEventListener(ev, unpress));
    }
    const open = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      if (addDragging) return;
      if (phone) {
        if (empty) openFromArea(growOrigin(e, row));
        else if (own) openOn('object', () => openFromRow(row, pulse));
        else openFromRow(row, pulse);
      }
      else if (wait) openPanelMenu(e);
      else if (FM.selectLayer) FM.selectLayer(null);
    };
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') open(e);
      else if (e.key === 'Tab' && e.target.matches(':focus-visible')) e.stopPropagation();
    });
    if (!line) {
      row.addEventListener('click', open);
      row.appendChild(buildAddGrip(row));
      if (wait) row.lastChild.setAttribute('aria-disabled', 'true');
    } else {
      attachLineDrag(row, open);
      const hint = document.createElement('div');
      hint.className = 'tl-addrow-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.innerHTML = '<span></span><span></span><span></span>';
      row.appendChild(hint);
    }
    row._place = function () {
      const firstHead = tracksEl.querySelector('.track-head');
      const headW = firstHead ? firstHead.getBoundingClientRect().width : 0;
      const dur = Math.max(0, (FM.scene.project && FM.scene.project.duration) || 0);
      const x0 = 0;
      const x1 = own ? row.offsetWidth : headW + PAD + dur * pxPerSec();
      if (own && timelineEl.clientWidth) row.style.setProperty('--tl-w', timelineEl.clientWidth + 'px');
      row.style.setProperty('--ar-x0', x0.toFixed(1) + 'px');
      row.style.setProperty('--ar-x1', Math.max(x0 + 24, x1).toFixed(1) + 'px');
    };
    if (own && rowLanded) {
      row.classList.add('tl-addrow-landed');
      setTimeout(() => row.classList.remove('tl-addrow-landed'), 700);
    }
    return row;
  }
  const SLOP = 4;

  function attachLineDrag(row, open) {
    let down = false, moved = false, closing = false, y0 = 0, motion = null, wantAt = 0, held = 0;
    const EDGE = 44;
    let autoRAF = 0, lastEv = null, lastT = 0, scrollAcc = 0;
    const stopAuto = () => { if (autoRAF) cancelAnimationFrame(autoRAF); autoRAF = 0; lastT = 0; scrollAcc = 0; };
    function autoScroll(now) {
      autoRAF = 0;
      if (!down || !moved || !lastEv || !timelineEl || !motion) return;
      const vr = timelineEl.getBoundingClientRect(), y = lastEv.clientY;
      let dir = 0, depth = 0;
      if (y < vr.top + EDGE) { dir = -1; depth = (vr.top + EDGE - y) / EDGE; }
      else if (y > vr.bottom - EDGE) { dir = 1; depth = (y - (vr.bottom - EDGE)) / EDGE; }
      if (!dir) { lastT = 0; scrollAcc = 0; return; }
      depth = Math.min(1, depth); depth *= depth;
      const t = now || performance.now();
      const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
      lastT = t;
      scrollAcc += dir * 520 * depth * dt;
      const step = Math.trunc(scrollAcc);
      if (step) {
        scrollAcc -= step;
        const b = timelineEl.scrollTop; timelineEl.scrollTop = b + step;
        if (timelineEl.scrollTop !== b) { wantAt = motion.boundaryAt(y); motion.to(wantAt, y - y0); FM.dragAddAt = wantAt; if (FM.syncAddSwitch) FM.syncAddSwitch(); }
      }
      autoRAF = requestAnimationFrame(autoScroll);
    }
    const move = (e) => {
      if (!down || e.pointerId !== held) return;
      lastEv = e;
      if (!moved && Math.abs(e.clientY - y0) < SLOP) return;
      if (!moved) {
        moved = true; addDragging = true; row.classList.add('tl-addrow-dragging'); touchGesture();
        addGiveUp = () => { off(); home(); };
        motion = addDragMotion(row); motion.begin();
      }
      e.preventDefault();
      wantAt = motion.boundaryAt(e.clientY);
      motion.to(wantAt, e.clientY - y0);
      FM.dragAddAt = wantAt;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
      if (timelineEl) {
        const vr = timelineEl.getBoundingClientRect();
        if ((e.clientY < vr.top + EDGE || e.clientY > vr.bottom - EDGE) && !autoRAF) { lastT = 0; autoRAF = requestAnimationFrame(autoScroll); }
      }
    };
    const put = () => {
      closing = false; motion = null; addDragging = false; addGiveUp = null; row.classList.remove('tl-addrow-dragging');
      if (addProject() === addFrom) FM.addAt = wantAt;
      FM.dragAddAt = null;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
    };
    const finish = () => {
      put();
      if (rebuildPending) FM.timeline.rebuild(); else buildTracks();
    };
    const off = () => {
      down = false; stopAuto();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', lost);
    };
    const home = () => {
      if (motion) motion.abort();
      motion = null; moved = false; closing = false; addDragging = false; addGiveUp = null; row.classList.remove('tl-addrow-dragging');
      FM.dragAddAt = null; if (FM.syncAddSwitch) FM.syncAddSwitch();
    };
    const lost = (e) => { if (!down || e.pointerId !== held) return; off(); home(); if (rebuildPending) FM.timeline.rebuild(); };
    const end = (e) => {
      if (!down || e.pointerId !== held) return;
      off(); touchGesture();
      if (moved && motion) { closing = true; addGiveUp = () => { motion.abort(); put(); }; motion.settle(wantAt, finish); }
      else if (!moved) open(e);
      moved = false;
    };
    row.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (closing) { e.preventDefault(); return; }
      if (down && held !== e.pointerId && heldPointers.has(held)) return;
      if (down) { off(); if (moved) home(); }
      down = true; moved = false; y0 = e.clientY; held = e.pointerId;
      e.preventDefault();
      addFrom = addProject();
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', lost);
    });
  }
  function boundaryFor(clientY) {
    const rows = [].slice.call(tracksEl.querySelectorAll('.track-row'));
    if (!rows.length) return 0;
    const idxOf = (r) => {
      const hd = r.querySelector('.track-head');
      const i = hd ? parseInt(hd.dataset.idx, 10) : NaN;
      return isFinite(i) ? i : FM.scene.layers.length;
    };
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return idxOf(rows[i]);
      if (clientY < r.bottom) return idxOf(rows[i]) + 1;
    }
    return FM.scene.layers.length;
  }
  function addDragMotion(rowEl) {
    const scNow = () => (timelineEl ? timelineEl.scrollTop : 0);
    const sc0 = scNow();
    const rows = [].slice.call(tracksEl.querySelectorAll('.track-row')).map(r => {
      const hd = r.querySelector('.track-head');
      const i = hd ? parseInt(hd.dataset.idx, 10) : NaN;
      const b = r.getBoundingClientRect();
      return { el: r, idx: isFinite(i) ? i : FM.scene.layers.length, top: b.top + sc0, bottom: b.bottom + sc0 };
    });
    const markerTop = rowEl.getBoundingClientRect().top + sc0;
    const slot0 = FM.clampAddAt ? FM.clampAddAt() : (FM.addAt || 0);
    const markerH = () => rowEl.getBoundingClientRect().height;
    const shiftFor = (at, idx, h) => {
      if (at > slot0 && idx >= slot0 && idx < at) return -h;
      if (at < slot0 && idx >= at && idx < slot0) return h;
      return 0;
    };
    const gapTop = (at, h) => {
      const below = rows.filter(r => r.idx >= at)[0];
      if (below) return below.top + shiftFor(at, below.idx, h) - h;
      const last = rows[rows.length - 1];
      return last ? last.bottom + shiftFor(at, last.idx, h) : markerTop;
    };
    const ROOM = rowEl.classList.contains('tl-addrow--own') ? 15 : 0, listTop = tracksEl.getBoundingClientRect().top + sc0;
    let room = 0, place = null, timer = 0;
    const lay = (at) => {
      const h = markerH();
      rows.forEach(r => { r.el.style.transform = 'translateY(' + (shiftFor(at, r.idx, h) + (r.idx >= at ? room : 0)) + 'px)'; });
      if (place) { place.style.transform = 'translateY(' + Math.round(gapTop(at, h) - listTop) + 'px)'; place.style.height = (h + room) + 'px'; }
    };
    const clear = () => {
      rows.forEach(r => { r.el.classList.remove('row-part'); r.el.style.transform = ''; }); rowEl.style.transform = '';
      if (place) { place.remove(); place = null; tracksEl.classList.remove('tl-add-held'); }
    };
    return {
      any: rows.length > 0,
      boundaryAt(yv) {
        if (!rows.length) return 0;
        const y = yv + scNow();
        for (let k = 0; k < rows.length; k++) {
          if (y < rows[k].top + (rows[k].bottom - rows[k].top) / 2) return rows[k].idx;
          if (y < rows[k].bottom) return rows[k].idx + 1;
        }
        return FM.scene.layers.length;
      },
      begin() {
        rows.forEach(r => r.el.classList.add('row-part'));
        if (!ROOM) return;
        place = document.createElement('div'); place.className = 'tl-addrow-open'; place.setAttribute('aria-hidden', 'true'); place.appendChild(document.createElement('i'));
        if (timelineEl.clientWidth) place.style.setProperty('--tl-w', timelineEl.clientWidth + 'px');
        tracksEl.appendChild(place); tracksEl.classList.add('tl-add-held');
        lay(slot0); void place.offsetHeight;
        room = ROOM; lay(slot0);
      },
      to(at, dy) {
        rowEl.style.transform = 'translateY(' + Math.round(dy + (scNow() - sc0)) + 'px)';
        lay(at);
      },
      targetTopFor(at) { return gapTop(at, markerH()) - scNow(); },
      settle(at, done) {
        rowEl.classList.add('tl-addrow-settling');
        rowEl.style.transform = 'translateY(' + Math.round(gapTop(at, markerH()) - markerTop) + 'px)';
        if (ROOM) { room = 0; lay(at); }
        timer = setTimeout(() => { timer = 0; clear(); rowEl.classList.remove('tl-addrow-settling'); done(); }, 165);
      },
      soft: ROOM > 0, home: slot0,
      abort() { if (timer) { clearTimeout(timer); timer = 0; rowEl.classList.remove('tl-addrow-settling'); } clear(); },
    };
  }

  function buildAddGrip(row) {
    const grip = document.createElement('div');
    grip.className = 'tl-addrow-grip';
    grip.setAttribute('aria-label', 'Drag to choose where new layers go');
    grip.innerHTML = '<span></span><span></span><span></span>';
    let dragging = false, motion = null, wantAt = 0, y0 = 0, gripMoved = false, closing = false, held = 0;
    const move = (e) => {
      if (!dragging || e.pointerId !== held) return;
      if (!gripMoved && Math.abs(e.clientY - y0) < SLOP) return;
      gripMoved = true;
      e.preventDefault();
      wantAt = motion ? motion.boundaryAt(e.clientY) : boundaryFor(e.clientY);
      if (motion) motion.to(wantAt, e.clientY - y0);
      FM.dragAddAt = wantAt;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
    };
    const put = () => {
      closing = false; motion = null; addDragging = false; addGiveUp = null; row.classList.remove('tl-addrow-dragging');
      if (addProject() === addFrom) FM.addAt = wantAt;
      FM.dragAddAt = null;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
    };
    const finish = () => {
      put(); rowLanded = row.classList.contains('tl-addrow--own');
      if (rebuildPending) FM.timeline.rebuild(); else buildTracks();
      rowLanded = false;
    };
    const off = () => {
      dragging = false;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', lost);
    };
    const home = (flush) => {
      closing = false; motion = null; addDragging = false; addGiveUp = null; row.classList.remove('tl-addrow-dragging');
      FM.dragAddAt = null; if (FM.syncAddSwitch) FM.syncAddSwitch();
      if (flush && rebuildPending) FM.timeline.rebuild();
    };
    const end = (e) => {
      if (!dragging || e.pointerId !== held) return;
      off(); touchGesture();
      if (e.pointerType === 'mouse') shieldClicks(80);
      if (gripMoved && motion) { closing = true; addGiveUp = () => { motion.abort(); put(); }; motion.settle(wantAt, finish); }
      else if (motion && motion.soft) { closing = true; motion.settle(motion.home, () => home(true)); }
      else { if (motion) motion.abort(); home(true); }
      gripMoved = false;
    };
    const lost = (e) => { if (e.pointerId === held) { gripMoved = false; end(e); } };
    grip.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      if (closing || (dragging && held !== e.pointerId && heldPointers.has(held))) return;
      if (dragging) addGiveUp();
      dragging = true; addDragging = true; y0 = e.clientY; held = e.pointerId; touchGesture();
      addGiveUp = () => { off(); if (motion) motion.abort(); motion = null; gripMoved = false; home(false); };
      wantAt = FM.clampAddAt ? FM.clampAddAt() : (FM.addAt || 0);
      addFrom = addProject();
      row.classList.add('tl-addrow-dragging');
      motion = addDragMotion(row); motion.begin();
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', lost);
    });
    grip.addEventListener('click', (e) => { e.stopPropagation(); });
    return grip;
  }
  function liveGroupCtx() {
    const id = FM.groupContext;
    if (!id) return null;
    if (FM.scene.layers.some(l => l.id === id && l.type === 'group')) return id;
    FM.groupContext = null;
    if (FM.groupCrumb) FM.groupCrumb(); else if (document.body) document.body.classList.remove('group-editing');
    return null;
  }
  FM._liveGroupCtx = liveGroupCtx;
  function addRowWanted() {
    return !liveGroupCtx();
  }
  function syncGroupClass() {
    const _ctx = liveGroupCtx();
    const noGroups = _ctx
      ? !FM.scene.layers.some(l => l.type === 'group' && inSubtree(l, _ctx))
      : !FM.scene.layers.some(l => l.type === 'group');
    tracksEl.classList.toggle('tl-no-groups', noGroups);
    if (innerEl) innerEl.classList.toggle('tl-no-groups', noGroups);
  }
  function buildTracks() {
    if (FM.addAtFollows) FM.addAtFollows();
    drawTracks();
    const add = Array.from(tracksEl.children).filter(r => r._place)[0];
    if (add) add._place();
  }
  function drawTracks() {
    sweepStripCache();
    tracksEl.innerHTML = '';
    applyEmptyStart();
    syncGroupClass();
    if (waitingTracks()) {
      tracksEl.append(buildAddRow(), ...WAIT_TRACKS.map(buildWaitTrack));
      return;
    }
    if (!FM.scene.layers.length) {
      if (addRowWanted()) { tracksEl.appendChild(buildAddRow()); return; }
      const empty = document.createElement('div');
      empty.className = 'tl-empty'; empty.textContent = 'No layers yet';
      tracksEl.appendChild(empty);
      return;
    }
    const soloId = soloLayerId();
    const gctx = liveGroupCtx();
    FM.scene.layers.forEach((layer, index) => {
      if (soloId && layer.id !== soloId) return;
      if (hiddenByLock(layer)) return;
      if (gctx && !inSubtree(layer, gctx)) return;
      if (hiddenByCollapse(layer, gctx) && layer.id !== soloId) return;
      const row = document.createElement('div');
      row.className = 'track-row';
      row.append(buildHead(layer, index), buildLane(layer));
      if (!soloId) row.appendChild(buildDragHandle(row, layer, index));
      tracksEl.appendChild(row);
    });
    if (addRowWanted() && !soloId) {
      const at = FM.clampAddAt ? FM.clampAddAt() : 0;
      const before = [].slice.call(tracksEl.children).filter(r => {
        const hd = r.querySelector && r.querySelector('.track-head');
        const i = hd ? parseInt(hd.dataset.idx, 10) : -1;
        return isFinite(i) && i >= at;
      })[0];
      tracksEl.insertBefore(buildAddRow(), before || null);
    }
    if (FM._syncViewRail) FM._syncViewRail();
    setEyeStop();
  }
  const MOM_FRICTION = 0.947, MOM_MAX_V = 0.028, MOM_STOP = 2.2e-4;
  const MOM_MAX_V_PX = 1.76, MOM_STOP_PX = 0.0138;
  const momCapTime  = () => MOM_MAX_V_PX / pxPerSec();
  const momStopTime = () => MOM_STOP_PX / pxPerSec();
  let momentumRAF = 0;
  let momV = 0, scrollMomV = 0;
  const GLIDE_CATCH_PX = 0.05;
  let glideCatch = null;
  let pausedByPress = null;
  const caughtGlide = (e) => glideCatch != null && e && e.pointerId === glideCatch;
  function stopMomentum() { if (momentumRAF) { cancelAnimationFrame(momentumRAF); momentumRAF = 0; } }
  let _lastFling = null;
  function startMomentum(vTimePerMs) {
    _lastFling = { v: vTimePerMs, at: performance.now() };
    stopMomentum();
    let v = vTimePerMs;
    if (!isFinite(v) || Math.abs(v) < 4e-5) return;
    const _cap = momCapTime(), _stop = momStopTime();
    v = Math.max(-_cap, Math.min(_cap, v));
    momV = v;
    let last = null;
    const step = (now) => {
      const dt = last === null ? 1000 / 60 : Math.min(48, now - last); last = now;
      v *= Math.pow(MOM_FRICTION, dt / 16.67);
      momV = v;
      let t = FM.time + v * dt;
      const dur = FM.scene.project.duration;
      if (t <= 0) { t = 0; v = 0; } else if (t >= dur) { t = dur; v = 0; }
      FM.scrubTime(t, true);
      if (Math.abs(v) > _stop) momentumRAF = requestAnimationFrame(step);
      else { momentumRAF = 0; FM.setTime(FM.time); }
    };
    momentumRAF = requestAnimationFrame(step);
  }
  let scrollMomRAF = 0;
  function stopScrollMomentum() { if (scrollMomRAF) { cancelAnimationFrame(scrollMomRAF); scrollMomRAF = 0; } }
  let _lastScrollFling = null;
  FM._tlLastScrollFling = function () { return _lastScrollFling; };
  function momentumStep(pos, v, dt, viewTop, maxTop) {
    v *= Math.pow(MOM_FRICTION, dt / 16.67);
    if (Math.abs(pos - viewTop) > 2) pos = viewTop;
    pos += v * dt;
    const target = Math.max(0, Math.min(maxTop, pos));
    const clamped = target !== pos;
    return { top: target, pos: target, v: v, stop: clamped || Math.abs(v) <= 0.01 };
  }
  FM._tlMomentumStep = momentumStep;
  function startScrollMomentum(vPxPerMs) {
    _lastScrollFling = { v: vPxPerMs, at: performance.now() };
    stopScrollMomentum();
    let v = vPxPerMs;
    if (!timelineEl || !isFinite(v) || Math.abs(v) < 0.02) return;
    v = Math.max(-4.2, Math.min(4.2, v));
    scrollMomV = v;
    let last = null;
    let pos = timelineEl.scrollTop;
    const step = (now) => {
      const dt = last === null ? 1000 / 60 : Math.min(48, now - last); last = now;
      const maxTop = timelineEl.scrollHeight - timelineEl.clientHeight;
      const s = momentumStep(pos, v, dt, timelineEl.scrollTop, maxTop);
      timelineEl.scrollTop = s.top; pos = s.pos; v = s.v; scrollMomV = v;
      scrollMomRAF = s.stop ? 0 : requestAnimationFrame(step);
    };
    scrollMomRAF = requestAnimationFrame(step);
  }
  const scrubProbe = (function () {
    let t = [], raf = 0, live = false, tailUntil = 0, meta = null;
    function tick(now) { t.push(now); if (live || now < tailUntil) raf = requestAnimationFrame(tick); else { raf = 0; finish(); } }
    function begin(info) { if (raf) cancelAnimationFrame(raf); t = []; live = true; tailUntil = 0; meta = info || {}; raf = requestAnimationFrame(tick); }
    function settle() { if (!live) return; live = false; tailUntil = performance.now() + 250; }
    function cancel() { if (raf) cancelAnimationFrame(raf); raf = 0; live = false; tailUntil = 0; t = []; }
    function isLive() { return !!raf; }
    function finish() {
      if (t.length < 4) return;
      const gaps = []; for (let i = 1; i < t.length; i++) gaps.push(t[i] - t[i - 1]);
      const sorted = gaps.slice().sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)], worst = sorted[sorted.length - 1];
      const long = []; gaps.forEach((g, i) => { if (g > 33) long.push(Math.round(t[i] - t[0]) + 'ms:' + Math.round(g)); });
      const ver = (document.querySelector('.brand .ver') || {}).textContent || '';
      const lines = [
        'FreeMotion scrub report ' + new Date().toISOString().replace('T', ' ').slice(0, 19) + (ver ? ' ' + ver.trim() : ''),
        'device      ' + innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1) + 'x  ' + (navigator.userAgent || '').replace(/Mozilla\/5\.0 /, '').slice(0, 90),
        'selection   ' + (meta.selected || 'none') + '   panel ' + (meta.panel || '?') + (meta.fx ? ' + effects browser' : '') + (meta.origin ? '   from the ' + meta.origin : ''),
        'project     ' + (meta.layers == null ? '?' : meta.layers) + ' layers, ' + (meta.effects == null ? '?' : meta.effects) + ' effects on the selected layer',
        'frames      ' + t.length + ' over ' + Math.round(t[t.length - 1] - t[0]) + 'ms of scrub (+250ms tail)',
        'frame gap   median ' + med.toFixed(1) + 'ms, worst ' + worst.toFixed(1) + 'ms',
        'long frames ' + long.length + ' over 33ms' + (long.length ? '  at ' + long.slice(0, 12).join(' ') + (long.length > 12 ? ' …' : '') : ''),
        'verdict     ' + (worst <= 34 ? 'smooth here' : long.length <= 2 ? 'a couple of hitches' : 'jumpy: ' + long.length + ' long frames'),
      ];
      try { localStorage.setItem('fm.lastScrubReport', lines.join('\n')); } catch (e) {}
    }
    return { begin: begin, settle: settle, cancel: cancel, isLive: isLive, last: function () { try { return localStorage.getItem('fm.lastScrubReport') || ''; } catch (e) { return ''; } } };
  })();
  FM._scrubProbe = scrubProbe;
  function scrubMeta(origin) {
    const sel = FM.scene && FM.scene.selectedId ? FM.layerById(FM.scene, FM.scene.selectedId) : null;
    return { selected: sel ? sel.type + (sel.effects && sel.effects.length ? ' with effects' : '') : 'none', panel: (FM.inspector && FM.inspector.currentView) ? FM.inspector.currentView() : '?', fx: !!(FM.fxBrowser && FM.fxBrowser.isOpen && FM.fxBrowser.isOpen()), layers: FM.scene && FM.scene.layers ? FM.scene.layers.length : null, effects: sel && sel.effects ? sel.effects.length : 0, origin: origin || 'timeline' };
  }
  function beginScrub(e, origin) {
    scrubProbe.begin(scrubMeta(origin));
    stopMomentum();
    stopScrollMomentum();
    dragging = true;
    try { innerEl.setPointerCapture(e.pointerId); } catch (_) {}
    if (FM.playing) FM.pause();
  }
  var trimHud = null;
  function tcOf(t, fps) {
    var tot = Math.round(Math.abs(t) * fps), ff = tot % fps, sTot = Math.floor(tot / fps);
    var m = Math.floor(sTot / 60), sec = sTot % 60, p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return (t < 0 ? '-' : '') + p2(m) + ':' + p2(sec) + ':' + p2(ff);
  }
  function ensureTrimHud() {
    if (trimHud) return trimHud;
    trimHud = document.createElement('div');
    trimHud.id = 'tl-trimhud';
    trimHud.className = 'tl-trimhud hidden';
    trimHud.innerHTML =
      '<div class="tth-row">' +
        '<span class="tth-cell"><i>Start</i><b data-k="start"></b></span>' +
        '<span class="tth-cell"><i>End</i><b data-k="end"></b></span>' +
        '<span class="tth-cell"><i>Duration</i><b data-k="dur"></b></span>' +
      '</div>' +
      '<div class="tth-row">' +
        '<span class="tth-cell"><i>In</i><b data-k="in"></b></span>' +
        '<span class="tth-cell"><i>Out</i><b data-k="out"></b></span>' +
        '<span class="tth-cell"><i>Change</i><b data-k="chg"></b></span>' +
      '</div>' +
      '<div class="tth-notches" data-k="notches"></div>';
    document.body.appendChild(trimHud);
    return trimHud;
  }
  function updateTrimHud() {
    if (!trimDrag) return;
    var hud = ensureTrimHud(), L = trimDrag.layer;
    var fps = FM.scene.project.fps || 30;
    var startT = L.start, endT = L.start + L.duration;
    var set = function (k, v) { var el = hud.querySelector('[data-k="' + k + '"]'); if (el) el.textContent = v; };
    set('start', tcOf(startT, fps));
    set('end', tcOf(endT, fps));
    set('dur', tcOf(L.duration, fps));
    var hasSrc = (L.type === 'video') && (L.trimStart != null);
    if (hasSrc) {
      var sp = FM.isAnimated(L.speed) ? null : (L.speed || 1);
      set('in', tcOf(L.trimStart, fps));
      set('out', sp == null ? '~' : tcOf(L.trimStart + L.duration * sp, fps));
    } else { set('in', ''); set('out', ''); }
    var moved = (trimDrag.edge === 'right')
      ? (endT - (trimDrag.start + trimDrag.dur))
      : (startT - trimDrag.start);
    set('chg', (moved >= 0 ? '+' : '') + tcOf(moved, fps));
    var box = hud.querySelector('[data-k="notches"]');
    if (box) {
      var SPAN = 20;
      var edgeT = (trimDrag.edge === 'right') ? endT : startT;
      var edgeF = Math.round(edgeT * fps);
      var onFrame = Math.abs(edgeT * fps - edgeF) < 0.02;
      box.classList.toggle('tth-offgrid', !onFrame);
      var html = '';
      for (var k = -SPAN; k <= SPAN; k++) {
        var x = ((k + SPAN) / (SPAN * 2)) * 100;
        var isLanding = (k === 0) && onFrame;
        var cls = 'tth-n' + (isLanding ? ' on' : (((edgeF + k) % 5 === 0) ? ' five' : ''));
        html += '<i class="' + cls + '" style="left:' + x.toFixed(3) + '%"></i>';
      }
      var inF = Math.round(startT * fps), outF = Math.round(endT * fps);
      var place = function (f, cls) {
        var d = f - edgeF;
        if (d < -SPAN || d > SPAN) return '';
        var x = ((d + SPAN) / (SPAN * 2)) * 100;
        return '<i class="tth-mark ' + cls + '" style="left:' + x.toFixed(3) + '%"></i>';
      };
      html += place(inF, 'in') + place(outF, 'out');
      box.innerHTML = html;
    }
    var clipEl = tracksEl.querySelector('.clip[data-id="' + L.id + '"]');
    if (clipEl) {
      var cr = clipEl.getBoundingClientRect(), hr = hud.getBoundingClientRect();
      var w = hr.width || 200, h = hr.height || 74;
      var left = Math.min(Math.max(6, cr.left + cr.width / 2 - w / 2), window.innerWidth - w - 6);
      var top = Math.max(6, cr.top - h - 10);
      hud.style.left = Math.round(left) + 'px';
      hud.style.top = Math.round(top) + 'px';
    }
    hud.classList.remove('hidden');
  }
  function hideTrimHud() { if (trimHud) trimHud.classList.add('hidden'); }

  function applyTrimAt(clientX) {
    if (!trimDrag) return;
    const F = FM.frames, pps = pxPerSec();
    const L = trimDrag.layer, ramped = FM.isAnimated(L.speed), sp = ramped ? 1 : (L.speed || 1);
    const was = trimDrag.edge === 'right' ? trimDrag.start + trimDrag.dur : trimDrag.start;
    const movingEdge = F.time(F.first(was) + F.at((clientX - trimDrag.startX + timelineEl.scrollLeft - trimDrag.startScroll) / pps));
    const se = snapEdge(L, movingEdge, pps, trimDrag.sup);
    FM._lastTrim = { clientX: clientX, startX: trimDrag.startX, scrollLeft: timelineEl.scrollLeft, startScroll: trimDrag.startScroll, pps: pps, dt: movingEdge - was, movingEdge: movingEdge, snapped: se.snapped, guide: se.guide, edge: trimDrag.edge };
    if (se.snapped) showSnap(se.guide); else hideSnap();
    const dt = (se.snapped ? se.guide : movingEdge) - was;
    const rev = L.type === 'video' && !!L.reversed;
    const atGrab = fn => { const s0 = L.start, d0 = L.duration; L.start = trimDrag.start; L.duration = trimDrag.dur; try { return fn(); } finally { L.start = s0; L.duration = d0; } };
    const headRebase = (delta, cues) => {
      if (Math.abs(delta) > 1e-9) {
        if (cues && Array.isArray(L.captions)) L.captions = shiftCues(trimDrag.caps, delta);
        L.fxTimeOffset = (trimDrag.fx0 || 0) + delta;
        FM.shiftHits(trimDrag.hits = trimDrag.hits || FM.hitDelays(L), delta);
        trimDrag.headMoved = true;
        return;
      }
      if (!trimDrag.headMoved) return;
      trimDrag.headMoved = false;
      FM.shiftHits(trimDrag.hits || [], 0);
      if (cues && trimDrag.caps && Array.isArray(L.captions)) L.captions = trimDrag.caps.map(c => ({ ...c }));
      if (trimDrag.fxHad === true) L.fxTimeOffset = trimDrag.fxRaw;
      else if (trimDrag.fxHad === false) delete L.fxTimeOffset;
    };
    if (trimDrag.edge === 'right') {
      let nd = Math.max(0.1, trimDrag.dur + dt);
      if (rev && ramped) {
        let extra;
        if (nd > trimDrag.dur) {
          nd = Math.max(0.1, atGrab(() => FM.speedAdvanceSolve(L, trimDrag.dur, nd, trimDrag.trim)));
          extra = atGrab(() => FM.speedAdvanceOver(L, trimDrag.dur, nd));
        } else extra = -atGrab(() => FM.speedAdvanceOver(L, nd, trimDrag.dur));
        L.trimStart = Math.max(0, trimDrag.trim - extra);
        L.duration = nd;
      } else if (rev) {
        const extra = (nd - trimDrag.dur) * sp;
        let nt = trimDrag.trim - extra;
        if (nt < 0) { nd = Math.max(0.1, trimDrag.dur + trimDrag.trim / sp); nt = 0; }
        L.trimStart = nt;
        L.duration = nd;
      } else {
        if (L.type === 'video' && isFinite(trimDrag.srcDur)) nd = Math.min(nd, FM.maxDurForSource(L, trimDrag.srcDur - L.trimStart, nd));
        L.duration = nd;
      }
      F.end(L);
    } else {
      let delta = dt;
      if (trimDrag.start + delta < 0) delta = -trimDrag.start;
      if (trimDrag.dur - delta < 0.1) delta = trimDrag.dur - 0.1;
      if (rev) {
        if (isFinite(trimDrag.srcDur)) delta = atGrab(() => FM.revHeadGrowLimit(L, delta, trimDrag.srcDur, trimDrag.trim));
        delta = F.head(trimDrag.start + delta, trimDrag.start + trimDrag.dur) - trimDrag.start;
        L.start = trimDrag.start + delta;
        L.duration = trimDrag.dur - delta;
        headRebase(delta, false);
      } else {
        const srcOf = d => ramped ? atGrab(() => FM.headSourceDelta(L, d)) : d * sp;
        let srcD = srcOf(delta);
        if (L.type === 'video' && trimDrag.trim + srcD < 0) {
          if (!ramped) delta = -trimDrag.trim / sp;
          else {
            let lo = delta, hi = 0;
            atGrab(() => { for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (FM.speedAdvanceOver(L, mid, 0) > trimDrag.trim) lo = mid; else hi = mid; } });
            delta = hi;
          }
          srcD = srcOf(delta);
        }
        if (!F.on(trimDrag.start + delta)) { delta = F.head(trimDrag.start + delta, trimDrag.start + trimDrag.dur) - trimDrag.start; srcD = srcOf(delta); }
        L.start = trimDrag.start + delta;
        L.duration = trimDrag.dur - delta;
        if (L.type === 'video') L.trimStart = Math.max(0, trimDrag.trim + srcD);
        headRebase(delta, true);
      }
    }
    if (!isFinite(L.duration) || L.duration < 0.1) L.duration = trimDrag.dur;
    if (!isFinite(L.start)) L.start = trimDrag.start;
    if (L.trimStart != null && !isFinite(L.trimStart)) L.trimStart = trimDrag.trim;
    const pps2 = pxPerSec();
    const clipEl = tracksEl.querySelector('.clip[data-id="' + L.id + '"]');
    if (clipEl) { clipEl.style.left = (PAD + L.start * pps2) + 'px'; clipEl.style.width = Math.max(8, L.duration * pps2) + 'px'; }
    if (clipEl && L.beat && FM.beat) FM.beat.draw(clipEl, L, pps2);
    if (innerEl) {
      const need = (laneViewW() + HEAD_W) + Math.max(FM.scene.project.duration, L.start + L.duration) * pps2 + 120;
      if ((parseFloat(innerEl.style.width) || 0) < need - 0.5) innerEl.style.width = need + 'px';
    }
    updateTrimHud();
    FM.requestRender();
  }
  function cueSeen(layer, cue) {
    const D = layer.duration > 0 ? layer.duration : Infinity;
    return cue.end > 0 && cue.start < D ? { s: Math.max(0, cue.start), e: Math.min(D, cue.end) } : { s: cue.start, e: cue.end };
  }
  function seekCue(layer, cue, exact) {
    const seen = cueSeen(layer, cue);
    if (FM.scrubTime) FM.scrubTime((+layer.start || 0) + seen.s + Math.min(0.05, (seen.e - seen.s) / 2), exact);
  }
  const cueChip = (L, cue) => { const clip = tracksEl && tracksEl.querySelector('.clip[data-id="' + L.id + '"]'); return clip ? clip.querySelector('.cap-cue[data-ci="' + FM.captions.cues(L).indexOf(cue) + '"]') : null; };
  function cueMates(L, cue, mode) {
    if (!snapping || mode === 'move') return [];
    const k = mode === 'trimL' ? 'end' : 'start', at = mode === 'trimL' ? cue.start : cue.end;
    if (!(at > 0 && at < (L.duration > 0 ? L.duration : Infinity))) return [];
    return FM.captions.cues(L).filter(c => c !== cue && Math.abs(c[k] - at) * fps() < 1).map(c => ({ cue: c, k: k, was: c[k] }));
  }
  function lightCue(L, cue, mode, mates, held) {
    const lit = (c, k) => { const q = cueChip(L, c), a = q && q.querySelector('.cap-cue-grip.' + (k === 'start' ? 'l' : 'r')); if (a) a.classList.add('armed'); };
    if (mode !== 'move') { lit(cue, mode === 'trimL' ? 'start' : 'end'); mates.forEach(m => lit(m.cue, m.k)); }
    if (held) { const q = cueChip(L, cue); if (q) q.classList.add('held'); }
  }
  function unlightCues() { if (tracksEl) tracksEl.querySelectorAll('.cap-cue-grip.armed, .cap-cue.held').forEach(q => q.classList.remove('armed', 'held')); }
  function cueCatch(g, was, t, lo, hi, pps, free) {
    const L = g.layer, F = FM.frames, line = q => F.time(F.at(q)) - L.start, out = { t: t >= hi ? hi : t <= lo ? lo : Math.min(hi, Math.max(lo, line(L.start + t))), on: false };
    if (Math.abs(t - was) * pps > 12) g.left[was] = true;
    if (free || !snapping) return out;
    const lay = c => !g.left[was] && Math.abs(c - was) * fps() < 0.5; let near = Infinity;
    const ask = (c, reach) => { const d = Math.abs(t - c) * pps; if (d <= reach && d < near && c >= lo && c <= hi && !lay(c)) { near = d; out.t = c; out.on = true; } };
    FM.captions.cues(L).forEach(c => { if (c !== g.cue && !g.mates.some(m => m.cue === c)) { ask(c.start, 10); ask(c.end, 10); } });
    ask(0, 7); ask(L.duration, 7); ask(F.time(F.first(FM.time)) - L.start, 7);
    (FM.scene.project.markers || []).forEach(m => ask(line(m.t), 7));
    if (!out.on && FM.beat) { const b = FM.beat.catches([L.start + t], 7 / pps, pps, L, null, q => lay(q - L.start)); if (b) ask(line(b.t), 7); }
    return out;
  }
  function dragCue(x, free) {
    const g = cueDrag, L = g.layer, cue = g.cue, pps = pxPerSec(), by = (x - g.startX) / pps, MIN = FM.captions.MIN_CUE, D = L.duration > 0 ? L.duration : Infinity; let hit;
    if (Math.abs(x - g.startX) < 3) { cue.start = g.s0; cue.end = g.e0; g.mates.forEach(m => { m.cue[m.k] = m.was; }); hit = { on: false }; }
    else if (g.mode === 'move') {
      const len = g.e0 - g.s0, lo = Math.min(0, g.s0), hi = isFinite(D) ? Math.max(0, D - len, g.s0) : Infinity;
      const to = Math.min(hi, Math.max(lo, g.s0 + by)), a = cueCatch(g, g.s0, to, lo, hi, pps, free), b = cueCatch(g, g.e0, to + len, lo + len, hi + len, pps, free);
      const tail = b.on && (!a.on || Math.abs(b.t - to - len) < Math.abs(a.t - to));
      cue.start = tail ? b.t - len : a.t; cue.end = tail ? b.t : a.t + len; hit = tail ? b : a;
    } else {
      const left = g.mode === 'trimL', from = cueSeen(L, { start: g.s0, end: g.e0 }), was = left ? from.s : from.e;
      let lo = left ? 0 : from.s + MIN, hi = left ? from.e - MIN : D;
      g.mates.forEach(m => { if (left) lo = Math.max(lo, Math.max(0, m.cue.start) + MIN); else hi = Math.min(hi, Math.min(D, m.cue.end) - MIN); });
      lo = Math.min(lo, was); hi = Math.max(hi, was);
      const past = left ? g.s0 < 0 && by <= 0 : g.e0 > D && by >= 0;
      hit = past ? { t: left ? g.s0 : g.e0, on: false } : cueCatch(g, was, was + by, lo, hi, pps, free);
      cue[left ? 'start' : 'end'] = hit.t; g.mates.forEach(m => { m.cue[m.k] = hit.t; });
    }
    [cue].concat(g.mates.map(m => m.cue)).forEach(c => { const q = cueChip(L, c), seen = cueSeen(L, c); if (q) { q.style.left = (seen.s * pps) + 'px'; q.style.width = Math.max(4, (seen.e - seen.s) * pps) + 'px'; } });
    if (hit.on) showSnap(L.start + hit.t); else hideSnap();
  }
  function shiftCues(caps, delta) {
    if (!Array.isArray(caps)) return null;
    return caps.map(c => {
      const o = { ...c, start: c.start - delta, end: c.end - delta };
      if (Number.isFinite(c.animFrom)) o.animFrom = c.animFrom - delta;
      if (Number.isFinite(c.animTo)) o.animTo = c.animTo - delta;
      return o;
    });
  }
  FM.shiftLayerCues = function (layer, delta) {
    if (!layer || !isFinite(delta) || !delta || !Array.isArray(layer.captions)) return;
    layer.captions = shiftCues(layer.captions, delta);
  };
  FM.hitDelays = function (layer) {
    const out = [], own = new Set(); if (!layer || !FM.eachRefFx) return out; FM.eachFx(layer, function (e) { own.add(e); }); out.layer = layer;
    FM.eachRefFx(layer, function (e) { const how = FM.fxRegistry.strikes(e.type), p = how && e.params, put = p && +p.base >= 0; if (p && (how > 1 || FM.isAnimated(p.delay) || +p.delay) && (put || own.has(e)) && !FM.isAnimated(p.when) && !Math.round(+p.when || 0)) out.push([p, p.delay || 0, !put && layer.type === 'group']); });
    return out;
  };
  FM.shiftHits = function (hits, delta) {
    const L = hits.layer, first = d => FM.hitFrom(Object.assign({}, L, { start: (+L.start || 0) - d }), FM.scene);
    hits.forEach(function (h) { const d = h[2] && delta ? first(0) - first(delta) : delta, p = h[0], by = v => { const q = Math.round((+v - d) * 1000) / 1000; return q || !(+p.base >= 0) || Math.abs(FM.hitFrom(L, FM.scene, p) - (+L.start || 0) - p.base) < 0.002 ? q : -0.001; }; p.delay = !delta ? h[1] : FM.isAnimated(h[1]) ? Object.assign({}, h[1], { kf: h[1].kf.map(k => Object.assign({}, k, { v: Math.round((+k.v - d) * 1000) / 1000 })) }) : by(h[1]); });
  };
  FM.shiftLayerFxClock = function (layer, delta) {
    if (!layer || !isFinite(delta) || !delta) return;
    const n = parseFloat(layer.fxTimeOffset);
    layer.fxTimeOffset = (isFinite(n) ? n : 0) + delta;
    FM.shiftHits(FM.hitDelays(layer), delta);
  };
  FM.trimLayerHead = function (layer, delta) {
    if (!layer || !isFinite(delta)) return;
    const caps = Array.isArray(layer.captions) ? layer.captions.map(c => ({ ...c })) : null;
    const srcDelta = (FM.headSourceDelta ? FM.headSourceDelta(layer, delta)
                                         : delta * (FM.speedAt ? FM.speedAt(layer, layer.start) : 1));
    layer.start = (layer.start || 0) + delta;
    layer.duration = Math.max(0.1, (layer.duration || 0) - delta);
    if (layer.type === 'video') layer.trimStart = (layer.trimStart || 0) + srcDelta;
    if (caps) layer.captions = shiftCues(caps, delta);
    FM.shiftLayerFxClock(layer, delta);
  };
  function groupDragFloor(primaryDuration, primaryOrigStart, group) {
    let minDelta = -(primaryDuration - 0.1) - primaryOrigStart;
    (group || []).forEach(g => {
      const d = -(g.duration - 0.1) - g.origStart;
      if (d > minDelta) minDelta = d;
    });
    return primaryOrigStart + minDelta;
  }
  FM._groupDragFloor = groupDragFloor;
  FM._applyClipMoveAtSrc = function () { return String(applyClipMoveAt); };
  FM._clipEdgeScrollSrc = function () { return String(clipEdgeScroll); };
  function groupDragCeil(primaryOrigStart, group, projDur) {
    let maxDelta = projDur - primaryOrigStart;
    (group || []).forEach(g => {
      const d = projDur - g.origStart;
      if (d < maxDelta) maxDelta = d;
    });
    return primaryOrigStart + Math.max(0, maxDelta);
  }
  FM._groupDragCeil = groupDragCeil;
  function applyClipMoveAt(x, shiftKey, quiet) {
    if (!clipMove || !tracksEl) return;
    const pps = pxPerSec();
    const dx = x - clipMove.startX;
    const F = FM.frames, was = F.first(clipMove.origStart);
    const floor = F.first(groupDragFloor(clipMove.layer.duration, clipMove.origStart,
      (clipMove.group || []).map(g => ({ duration: g.layer.duration, origStart: g.origStart }))));
    const ceil = Math.max(was, F.last(groupDragCeil(clipMove.origStart, clipMove.group,
      (clipMove.origProjDur != null ? clipMove.origProjDur : (FM.scene.project.duration || 0)))));
    const raw = Math.min(ceil, Math.max(floor, was + F.at(dx / pps)));
    const sr = shiftKey ? { v: raw, snapped: false, guide: 0 } : snapStart(clipMove.layer, raw, pps, clipMove._excl, clipMove.sup);
    const line = Math.min(ceil, Math.max(floor, sr.v)), by = line - was;
    clipMove.layer.start = F.time(line);
    if (sr.snapped) showSnap(sr.guide); else hideSnap();
    const clipEl = tracksEl.querySelector('.clip[data-id="' + clipMove.layer.id + '"]');
    if (clipEl) clipEl.style.left = (PAD + clipMove.layer.start * pps) + 'px';
    (clipMove.group || []).forEach(g => {
      g.layer.start = F.time(F.first(g.origStart) + by);
      const ge = tracksEl.querySelector('.clip[data-id="' + g.layer.id + '"]');
      if (ge) ge.style.left = (PAD + g.layer.start * pps) + 'px';
    });
    clipMove.atCeil = line >= ceil;
    let farEnd = clipMove.layer.start + (clipMove.layer.duration || 0);
    (clipMove.group || []).forEach(g => { const e = g.layer.start + (g.layer.duration || 0); if (e > farEnd) farEnd = e; });
    const P = FM.scene.project;
    if (farEnd > (P.duration || 0) + 1e-6) {
      const wasWhole = Math.ceil(P.duration || 0);
      P.duration = Math.round(farEnd * 1000) / 1000;
      if (Math.ceil(P.duration) !== wasWhole) {
        buildRuler();
        const need = PAD + P.duration * pps + laneViewW();
        if ((parseFloat(innerEl.style.width) || 0) < need) innerEl.style.width = need + 'px';
      }
    }
    if (!quiet) FM.requestRender();
  }
  function endClipEdgeScroll() {
    if (clipScrollRAF) { cancelAnimationFrame(clipScrollRAF); clipScrollRAF = 0; }
  }

  function clipEdgeScroll() {
    clipScrollRAF = 0;
    touchGesture();
    if (!clipMove || !clipMove.moved || !timelineEl) return;
    if (++clipMove._scrollFrames > CLIP_SCROLL_MAX) return;
    const rect = timelineEl.getBoundingClientRect();
    const zone = trimZonePx(rect);
    const x = clipMove.lastX, headRight = rect.left + HEAD_W, MAX = 22;
    let v = 0;
    if (x > rect.right - zone) v = Math.min(MAX, ((x - (rect.right - zone)) / zone) * MAX);
    else if (x < headRight + zone) v = -Math.min(MAX, (((headRight + zone) - x) / zone) * MAX);
    if (v === 0) return;
    if (v > 0 && clipMove.atCeil) return;
    if (v > 0 && innerEl) {
      const pps = pxPerSec();
      const far = Math.max((clipMove.origProjDur != null ? clipMove.origProjDur : FM.scene.project.duration), clipMove.origStart + clipMove.layer.duration);
      const limit = PAD + far * pps + timelineEl.clientWidth;
      const need = Math.min(limit, timelineEl.scrollLeft + timelineEl.clientWidth + v + 120);
      if ((parseFloat(innerEl.style.width) || 0) < need) innerEl.style.width = need + 'px';
    }
    const before = timelineEl.scrollLeft;
    timelineEl.scrollLeft = Math.max(0, before + v);
    const moved = timelineEl.scrollLeft - before;
    if (!moved) return;
    clipMove.edgeScrolled = true;
    clipMove.startX -= moved;
    applyClipMoveAt(clipMove.lastX, clipMove.lastShift, true);
    clipScrollRAF = requestAnimationFrame(clipEdgeScroll);
  }
  function trimZonePx(rect) { return Math.min(TRIM_EDGE, Math.max(12, Math.round(rect.width * 0.06))); }
  FM._trimZonePx = trimZonePx;
  FM._trimDrag = function () { return trimDrag; };
  function trimEdgeScroll() {
    trimScrollRAF = 0;
    touchGesture();
    if (!trimDrag || !timelineEl) return;
    if (++trimDrag._scrollFrames > CLIP_SCROLL_MAX) return;
    const rect = timelineEl.getBoundingClientRect(), zone = trimZonePx(rect);
    const x = trimDrag.lastX, headRight = rect.left + HEAD_W, MAX = 22;
    let v = 0;
    if (x > rect.right - zone) v = Math.min(MAX, ((x - (rect.right - zone)) / zone) * MAX);
    else if (x < headRight + zone) v = -Math.min(MAX, (((headRight + zone) - x) / zone) * MAX);
    if (v === 0) return;
    if (v > 0 && innerEl) {
      const need = timelineEl.scrollLeft + timelineEl.clientWidth + v + 120;
      if ((parseFloat(innerEl.style.width) || 0) < need) innerEl.style.width = need + 'px';
    }
    const before = timelineEl.scrollLeft;
    timelineEl.scrollLeft = Math.max(0, before + v);
    if (timelineEl.scrollLeft !== before) trimDrag.edgeScrolled = true;
    applyTrimAt(trimDrag.lastX);
    trimScrollRAF = requestAnimationFrame(trimEdgeScroll);
  }
  function adoptEdgeScrolledTime(g) {
    if (!g || !g.edgeScrolled || !timelineEl || !timelineEl.clientWidth || !FM.scrubTime) return;
    FM.scrubTime(snapT(Math.max(0, timelineEl.scrollLeft / pxPerSec())));
  }
  FM.wheelZoomFactor = function (e, step) {
    let dy = +e.deltaY || 0, dx = +e.deltaX || 0;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    dy *= unit; dx *= unit;
    if (!dy || Math.abs(dx) > Math.abs(dy)) return 1;
    return Math.max(1 / step, Math.min(step, Math.exp(-dy / 100)));
  };

  FM.timeline = {
    abandonReorder() { const f = abandonActiveReorder; if (f) f(); return !!f; },
    addRowHeld: function () { return addDragging; },
    _trimming: function () { return !!trimDrag; },
    inheritLoopModes: inheritLoopModes,
    timeToX: function (t) { return HEAD_W + PAD + (t || 0) * pxPerSec(); },
    panelEdge: function () { document.documentElement.style.setProperty('--tl-panel-left', panelLeft() + 'px'); },
    host: function () {
      if (FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTimeline && FM.simpleTimeline.host) { const s = FM.simpleTimeline.host(); if (s) return s; }
      const inner = document.getElementById('tl-inner'), tl = document.getElementById('timeline'); if (!inner || !tl) return null;
      const rowH = () => { const r = document.getElementById('tl-rulerrow'); return r ? r.offsetHeight : 0; };
      return { simple: false, inner: inner, scroller: tl, rows: tl, get rowsFrom() { return rowH(); }, get headW() { const h = inner.querySelector('.tl-headspace'); return h ? h.offsetWidth : 0; }, get rulerH() { return rowH(); }, timeToX: FM.timeline.timeToX,
        els: id => { const s = String(id == null ? '' : id); return s ? Array.from(document.querySelectorAll('#tl-tracks .clip')).filter(c => c.getAttribute('data-id') === s).slice(0, 1) : []; },
        items: () => Array.from(document.querySelectorAll('#tl-tracks .clip')) };
    },
    pxPerSec: function () { return pxPerSec(); },
    panelLeft: function () { return panelLeft(); },
    gestureLive: function () {
      if (!(clipMove || trimDrag || kfDrag || slipDrag || cueDrag || reorderActive || headPan || addDragging)) return false;
      if (!gestureIsStale()) return true;
      recoverStuckGesture();
      if (FM.requestRender) FM.requestRender();
      return false;
    },
    fireRebuilt: fireRebuilt,
    onRebuilt: function (fn) {
      if (typeof fn !== 'function') return function () {};
      rebuiltFns.push(fn);
      return function () { const i = rebuiltFns.indexOf(fn); if (i >= 0) rebuiltFns.splice(i, 1); };
    },
    abortGestures: function (pred) {
      if (typeof pred === 'function' && !gestureLayerIds().some(id => pred(id))) return false;
      const live = !!(clipMove || trimDrag || kfDrag || slipDrag || cueDrag || clipTap);
      abortGestures();
      return live;
    },
    _markHover: markHover,
    _dragTrace: function (offsetsSec, projDur) {
      if (clipMove) return null;
      const L = (FM.scene.layers || [])[0];
      if (!L) return null;
      const P = FM.scene.project;
      const saveStarts = FM.scene.layers.map(l => l.start), saveDur = P.duration;
      if (projDur != null) P.duration = projDur;
      const pps = pxPerSec();
      const out = [];
      touchGesture();
      clipMove = { layer: L, origStart: L.start, origProjDur: (P.duration || 0), startX: 0, moved: true, group: [], _excl: {}, sup: null };
      try {
        (offsetsSec || []).forEach(sec => {
          applyClipMoveAt(sec * pps, true, true);
          out.push({ start: +L.start.toFixed(3), dur: +(P.duration || 0).toFixed(3), atCeil: !!clipMove.atCeil });
        });
      } finally {
        clipMove = null; hideSnap();
        FM.scene.layers.forEach((l, i) => { l.start = saveStarts[i]; });
        P.duration = saveDur;
      }
      return out;
    },
    _edgeScrollTick: function (quiet) {
      if (clipMove) return false;
      const L = (FM.scene.layers || [])[0];
      if (!L) return false;
      const save = L.start;
      touchGesture();
      clipMove = { layer: L, origStart: L.start, origProjDur: (FM.scene.project.duration || 0), startX: 0, moved: true, group: [], _excl: {}, sup: null };
      try { applyClipMoveAt(0, false, quiet !== false); }
      finally { L.start = save; clipMove = null; hideSnap(); }
      return true;
    },
    _dragState: function () {
      const live = [];
      if (clipMove) live.push('clipMove');
      if (trimDrag) live.push('trimDrag');
      if (kfDrag) live.push('kfDrag');
      if (slipDrag) live.push('slipDrag');
      if (cueDrag) live.push('cueDrag');
      if (clipTap) live.push('clipTap');
      if (pointers.size) live.push('pointers:' + pointers.size);
      return { any: live.length > 0, live: live };
    },
    _abortGestures: function () { abortGestures(); pointers.clear(); pinch = null; heldPointers.clear(); },
    get momentumTuning() {
      return { friction: MOM_FRICTION, maxV: momCapTime(), stopAt: momStopTime(),
               maxVPx: MOM_MAX_V_PX, stopAtPx: MOM_STOP_PX };
    },
    _lastFling: function () { return _lastFling; },
    _fling: startMomentum, _scrollFling: startScrollMomentum, _glides: function (stop) { if (stop) { stopMomentum(); stopScrollMomentum(); } return !!(momentumRAF || scrollMomRAF); },
    _clearFling: function () { _lastFling = null; },
    deleteKeyframesAt: deleteKeyframesAt,
    isSnapping: function () { return snapping; },
    init() {
      rulerEl = document.getElementById('tl-ruler');
      tracksEl = document.getElementById('tl-tracks');
      playheadEl = document.getElementById('tl-playhead');
      innerEl = document.getElementById('tl-inner');
      timelineEl = document.getElementById('timeline');
      HEAD_W = readHeadW();
      const zo = document.getElementById('btn-zoomout'), zi = document.getElementById('btn-zoomin');
      if (zo) zo.addEventListener('click', () => this.zoomBy(1 / 1.5));
      if (zi) zi.addEventListener('click', () => this.zoomBy(1.5));
      const sn = document.getElementById('btn-snap');
      if (sn) sn.addEventListener('click', () => {
        snapping = !snapping; sn.classList.toggle('active', snapping);
        if (FM.toast) FM.toast(snapping ? 'Snapping on' : 'Snapping off', 1500);
      });
      if (timelineEl) timelineEl.addEventListener('wheel', (e) => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        const f = FM.wheelZoomFactor(e, 1.15);
        if (f !== 1) this.zoomBy(f, timeFromX(e.clientX));
      }, { passive: false });
      if (timelineEl) timelineEl.addEventListener('scroll', () => {
        syncMarkerClip();
        if (_rulerRAF || !_rulerAt || _rulerAt.all) return;
        const w = rulerWindow();
        const covered = w.a >= _rulerAt.a && w.b <= _rulerAt.b;
        if (covered) return;
        _rulerRAF = requestAnimationFrame(() => { _rulerRAF = 0; buildRuler(); });
      }, { passive: true });
      if (timelineEl) timelineEl.addEventListener('scroll', () => {
        if (trimDrag || clipMove || kfDrag || scrub) return;
        if (!timelineEl.clientWidth) return;
        if (sizedLaneW && Math.abs(laneViewW() - sizedLaneW) > 0.5) {
          applyInnerWidth();
          FM.timeline.updatePlayhead();
          return;
        }
        let sL = timelineEl.scrollLeft;
        const maxSL = Math.max(0, FM.scene.project.duration * pxPerSec());
        if (sL > maxSL + 0.5) {
          sL = maxSL;
          timelineEl.scrollLeft = maxSL;
          lastProgScroll = maxSL;
          stopMomentum();
        }
        if (Math.abs(sL - lastProgScroll) < 1) return;
        lastProgScroll = sL;
        userScrollAt = performance.now();
        clearTimeout(scrollSettle);
        scrollSettle = setTimeout(() => { userScrollAt = 0; FM.timeline.updatePlayhead(); }, 160);
        FM.scrubTime(snapT(Math.max(0, Math.min(FM.scene.project.duration, sL / pxPerSec()))));
      }, { passive: true });
      if (timelineEl) {
        timelineEl.addEventListener('pointerdown', (e) => {
          const fast = (momentumRAF && Math.abs(momV) * pxPerSec() > GLIDE_CATCH_PX) || (scrollMomRAF && Math.abs(scrollMomV) > GLIDE_CATCH_PX);
          glideCatch = (fast && e.pointerType !== 'mouse') ? e.pointerId : null;
          pausedByPress = FM.playing ? e.pointerId : null;
          stopMomentum(); stopScrollMomentum(); if (FM.playing) FM.pause();
        }, true);
        timelineEl.addEventListener('wheel', (e) => { stopMomentum(); if (!e.ctrlKey && !e.metaKey && FM.playing) FM.pause(); }, { passive: true });
      }
      const pdist = () => { const p = [...pointers.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
      const pmidX = () => { const p = [...pointers.values()]; return (p[0].x + p[1].x) / 2; };
      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch' || !timelineEl || !(e.target instanceof Node) || !timelineEl.contains(e.target)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2 && !reorderActive && !addDragging) { dragging = false; scrub = null; abortGestures(); pinch = { startDist: pdist(), startZoom: effZoom(), anchorTime: timeFromX(pmidX()) }; if (FM.playing) FM.pause(); }
      }, true);
      window.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pointers.size === 2) {
          if (e.cancelable) e.preventDefault();
          pinch.targetZ = pinch.startZoom * (pdist() / Math.max(1, pinch.startDist));
          if (!pinch.raf) pinch.raf = requestAnimationFrame(() => { if (pinch) { pinch.raf = 0; FM.timeline.setZoom(pinch.targetZ, pinch.anchorTime); } });
        }
      }, true);
      const endPtr = (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        if (pointers.size < 2 && pinch) { if (pinch.raf) cancelAnimationFrame(pinch.raf); pinch = null; FM.timeline.rebuild(); }
      };
      window.addEventListener('pointerup', endPtr, true);
      window.addEventListener('pointercancel', endPtr, true);
      snaplineEl = document.createElement('div'); snaplineEl.id = 'tl-snapline'; snaplineEl.className = 'hidden';
      innerEl.appendChild(snaplineEl);
      loopRegionEl = document.createElement('div'); loopRegionEl.id = 'tl-loopregion'; loopRegionEl.className = 'hidden';
      innerEl.appendChild(loopRegionEl);
      const onDown = (e, fromLane) => {
        if (pinch) return;
        scrub = { startX: e.clientX, startY: e.clientY, baseTime: FM.time, startScrollTop: timelineEl.scrollTop, axis: null, moved: false, downTime: snapT(timeFromX(e.clientX)), fromLane: !!fromLane, caught: caughtGlide(e) };
        beginScrub(e);
      };
      timelineEl.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        const onWait = e.pointerType === 'touch' && e.target.closest('.tl-wait, .tl-add-mark');
        if (!onWait && e.target.closest('.clip, .clip-grip, .kf-dot, .track-head, .tl-marker, input, button, select, textarea')) return;
        if (e.pointerType === 'mouse' && e.target.closest('.tl-addrow:not(.tl-addrow--line)')) return;
        if (e.target.closest('.tl-addrow--line')) return;
        onDown(e);
        if (scrub && e.target.closest('.tl-addrow, .tl-wait')) scrub.onAdd = true;
      });
      const rulerMenuItems = (t) => {
        const P = FM.scene.project; if (!P.markers) P.markers = [];
        const near = P.markers.find(m => Math.abs(m.t - t) < 14 / pxPerSec());
        const unpinIf = (was) => { if (was) { P.thumbPinned = false; if (FM.projects && FM.projects.touchCurrent) FM.projects.touchCurrent(true); } };
        const items = [];
        if (near && near.thumb) {
          items.push({ label: 'Remove thumbnail pin', danger: true, action: () => { P.markers = P.markers.filter(m => m !== near); unpinIf(true); FM.timeline.rebuild(); if (FM.history) FM.history.commit(); } });
        }
        return items;
      };
      rulerEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!FM.contextMenu) return;
        const it = rulerMenuItems(timeFromX(e.clientX));
        if (!it.length) return;
        FM.contextMenu.show(e.clientX, e.clientY, it);
      });
      let rulerHold = 0, rulerHX = 0, rulerHY = 0;
      rulerEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        rulerHX = e.clientX; rulerHY = e.clientY;
        clearTimeout(rulerHold);
        rulerHold = setTimeout(() => {
          if (!FM.contextMenu) return;
          const it = rulerMenuItems(timeFromX(rulerHX));
          if (!it.length) return;
          if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
          FM.contextMenu.show(rulerHX, rulerHY + 10, it);
        }, 550);
      });
      rulerEl.addEventListener('pointermove', (e) => { if (rulerHold && (Math.abs(e.clientX - rulerHX) > 12 || Math.abs(e.clientY - rulerHY) > 12)) { clearTimeout(rulerHold); rulerHold = 0; } });
      ['pointerup', 'pointercancel'].forEach(ev => rulerEl.addEventListener(ev, () => { clearTimeout(rulerHold); rulerHold = 0; }));
      tracksEl.addEventListener('contextmenu', (e) => {
        if (!(e.target.classList.contains('track-lane') || e.target === tracksEl || e.target.classList.contains('tl-empty'))) return;
        e.preventDefault();
        if (!FM.contextMenu) return;
        const menu = [
          { label: 'Add text', action: () => FM.addTextLayer && FM.addTextLayer() },
          { label: 'Add rectangle', action: () => FM.addShapeLayer && FM.addShapeLayer('rect') },
          { label: 'Add ellipse', action: () => FM.addShapeLayer && FM.addShapeLayer('ellipse') },
          { label: 'Add caption track', action: () => FM.addCaptionLayer && FM.addCaptionLayer() },
          { label: 'Add controller (rig control)', action: () => FM.addNullLayer && FM.addNullLayer() },
          { label: 'Add adjustment layer', action: () => FM.addAdjustmentLayer && FM.addAdjustmentLayer() },
          { label: 'Add camera', action: () => FM.addCameraLayer && FM.addCameraLayer() },
          { label: 'Add sample clip', action: () => FM.addSampleClip && FM.addSampleClip() },
        ];
        if (FM.clipboard && FM.clipboard.length) menu.push({ label: 'Paste (' + (FM.clipboard.filter(e => !e.inside).length || FM.clipboard.length) + ')', action: () => FM.pasteClipboard && FM.pasteClipboard() });
        if (FM.kfClipboard && FM.kfClipboard.length) menu.push({ label: 'Paste keyframe(s) at playhead', action: () => pasteKfAtPlayhead() });
        menu.push({ sep: true });
        menu.push({ label: 'Import media…', action: () => { FM._wantAudioOnly = false; const fi = document.getElementById('file-input'); if (fi) fi.click(); } });
        FM.contextMenu.show(e.clientX, e.clientY, menu);
      });
      window.addEventListener('pointermove', (e) => {
        if (pinch) return;
        if (foreignPointer(e)) return;
        if (cueDrag) {
          if (e.buttons !== 0) touchGesture();
          if (!cueDrag.moved && Math.abs(e.clientX - cueDrag.startX) < 3) return;
          cueDrag.moved = true; dragCue(e.clientX, !!e.shiftKey);
          FM.requestRender();
          return;
        }
        if (clipTap) {
          const dx = e.clientX - clipTap.startX, dy = e.clientY - clipTap.startY;
          const adx = Math.abs(dx), ady = Math.abs(dy);
          clipTap.lastMoveAt = performance.now();
          const scrubIntent = adx > 4 && adx > ady;
          if (!clipTap.moved && !scrubIntent && adx < 8 && ady < 8) return;
          clipTap.moved = true;
          if (clipTap.holdTimer) { clearTimeout(clipTap.holdTimer); clipTap.holdTimer = null; }
          if (!clipTap.axis && (adx > 5 || ady > 5)) {
            clipTap.axis = (ady > adx + 4) ? 'y' : 'x';
            if (clipTap.axis === 'x' && !FM.playing) scrubProbe.begin(scrubMeta('clip'));
          }
          if (clipTap.axis === 'y') {
            const yNow = e.timeStamp || performance.now(), yDt = yNow - (clipTap.lastTY || yNow);
            if (yDt > 0) { const cvy = (e.clientY - (clipTap.lastY != null ? clipTap.lastY : e.clientY)) / yDt; clipTap.vY = (clipTap.vY || 0) * 0.35 + (-cvy) * 0.65; }
            clipTap.lastY = e.clientY; clipTap.lastTY = yNow;
            if (timelineEl) timelineEl.scrollTop = clipTap.startScrollTop - dy;
            return;
          }
          const cNow = e.timeStamp || performance.now(), cDt = cNow - (clipTap.lastT || cNow);
          if (cDt > 0) { const cvx = (e.clientX - (clipTap.lastX != null ? clipTap.lastX : e.clientX)) / cDt; clipTap.vTime = (clipTap.vTime || 0) * 0.35 + (-cvx / pxPerSec()) * 0.65; }
          clipTap.lastX = e.clientX; clipTap.lastT = cNow;
          FM.scrubTime(snapT(clipTap.baseTime - (e.clientX - clipTap.startX) / pxPerSec()));
          return;
        }
        if (clipMove) {
          const dx = e.clientX - clipMove.startX;
          if (!clipMove.moved && Math.abs(dx) < 4) return;
          clipMove.moved = true;
          if (!clipMove._grpInit) {
            clipMove._grpInit = true;
            if (!clipMove.group) clipMove.group = [];
            const have = new Set(clipMove.group.map(g => g.layer.id)); have.add(clipMove.layer.id);
            const expandGrp = (gid) => (FM.groupDescendants ? FM.groupDescendants(gid) : []).forEach(l => { if (!FM.staysPut(l) && !have.has(l.id)) { have.add(l.id); clipMove.group.push({ layer: l, origStart: l.start }); } });
            if (clipMove.layer.type === 'group') expandGrp(clipMove.layer.id);
            clipMove.group.slice().forEach(g => { if (g.layer.type === 'group') expandGrp(g.layer.id); });
            clipMove._excl = {}; clipMove._excl[clipMove.layer.id] = 1; clipMove.group.forEach(g => { clipMove._excl[g.layer.id] = 1; });
          }
          clipMove.lastX = e.clientX; clipMove.lastShift = !!e.shiftKey;
          applyClipMoveAt(e.clientX, e.shiftKey);
          const trect = timelineEl ? timelineEl.getBoundingClientRect() : null;
          const tzone = trect ? trimZonePx(trect) : 0;
          if (trect && !clipScrollRAF &&
              (e.clientX > trect.right - tzone || e.clientX < trect.left + HEAD_W + tzone)) {
            clipMove._scrollFrames = 0;
            clipScrollRAF = requestAnimationFrame(clipEdgeScroll);
          }
          return;
        }
        if (slipDrag) {
          const dt = (e.clientX - slipDrag.startX) / pxPerSec();
          slipDrag.layer.trimStart = Math.max(0, Math.min(slipDrag.max, slipDrag.trim0 - (slipDrag.layer.reversed ? -dt : dt) * slipDrag.rate));
          renderSlipGhost(slipDrag);
          FM.seekVideosToTime(); FM.requestRender();
          return;
        }
        if (trimDrag) {
          trimDrag.lastX = e.clientX;
          applyTrimAt(e.clientX);
          const rect = timelineEl.getBoundingClientRect();
          const zone = trimZonePx(rect);
          const inZone = (e.clientX > rect.right - zone || e.clientX < rect.left + HEAD_W + zone);
          const dragged = Math.abs(e.clientX - trimDrag.startX) >= 6;
          if (inZone && dragged && !trimScrollRAF) {
            trimDrag._scrollFrames = 0;
            trimScrollRAF = requestAnimationFrame(trimEdgeScroll);
          }
          return;
        }
        if (kfDrag && !kfDrag.armed) {
          const moved = Math.hypot(e.clientX - kfDrag.downX, e.clientY - kfDrag.downY);
          if (moved <= 10) return;
          if (kfDrag.armTimer) clearTimeout(kfDrag.armTimer);
          kfDots(kfDrag).forEach(d => d.classList.remove('kf-dragging'));
          const k = kfDrag;
          kfDrag = null;
          if (k.finger && !pinch && timelineEl) {
            scrub = { startX: k.downX, startY: k.downY, baseTime: FM.time, startScrollTop: timelineEl.scrollTop, axis: null, moved: false, downTime: snapT(timeFromX(k.downX)), fromLane: false };
            beginScrub(e, 'keyframe');
          } else return;
        }
        if (kfDrag) {
          const fps = FM.scene.project.fps || 30;
          if (!kfDrag.moved && Math.hypot(e.clientX - kfDrag.downX, e.clientY - kfDrag.downY) < KF_DRAG_SLOP) return;
          const orig = kfDrag.orig[0];
          let nt = Math.round((orig + (e.clientX - kfDrag.downX) / pxPerSec()) * fps) / fps;
          nt = Math.max(0, Math.min(FM.scene.project.duration, nt));
          kfDrag.moved = true;
          kfDrag.kfs.forEach(kf => { kf.t = nt; });
          if (FM.sortKeyframes) FM.sortKeyframes(kfDrag.layer);
          kfDots(kfDrag).forEach(d => { d.style.left = (PAD + nt * pxPerSec()) + 'px'; });
          FM.requestRender();
          return;
        }
        if (dragging && scrub) {
          const dx = e.clientX - scrub.startX, dy = e.clientY - scrub.startY;
          if (scrub.onAdd && !scrub.moved) {
            if (Math.hypot(dx, dy) <= TAP_SLOP) return;
            scrub.axis = (Math.abs(dy) > Math.abs(dx) + 4) ? 'y' : 'x'; scrub.moved = true; scrub.startX = e.clientX; scrub.startY = e.clientY;
            markUp();
            return;
          }
          if (!scrub.axis && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) scrub.axis = (Math.abs(dy) > Math.abs(dx) + 4) ? 'y' : 'x';
          if (scrub.axis === 'y') {
            scrub.moved = true;
            {
              const nowY = e.timeStamp || performance.now(), ddy = nowY - (scrub.lastTY || nowY);
              if (ddy > 0) { const vy = (e.clientY - (scrub.lastY != null ? scrub.lastY : e.clientY)) / ddy; scrub.vY = (scrub.vY || 0) * 0.35 + (-vy) * 0.65; }
              scrub.lastY = e.clientY; scrub.lastTY = nowY;
            }
            timelineEl.scrollTop = scrub.startScrollTop - dy;
          } else if (Math.abs(dx) > 3) {
            scrub.moved = true;
            const now = e.timeStamp || performance.now(), ddt = now - (scrub.lastT || now);
            if (ddt > 0) { const vx = (e.clientX - (scrub.lastX != null ? scrub.lastX : e.clientX)) / ddt; scrub.vTime = (scrub.vTime || 0) * 0.35 + (-vx / pxPerSec()) * 0.65; }
            scrub.lastX = e.clientX; scrub.lastT = now;
            FM.scrubTime(snapT(scrub.baseTime - dx / pxPerSec()));
          }
        }
      });
      window.addEventListener('pointerup', (e) => {
        if (foreignPointer(e)) return;
        if (trimScrollRAF) { cancelAnimationFrame(trimScrollRAF); trimScrollRAF = 0; }
        endClipEdgeScroll();
        if (cueDrag) {
          const cd = cueDrag; cueDrag = null; hideSnap(); unlightCues();
          if (cd.moved) {
            if (FM.captions) FM.captions.normalize(cd.layer);
            FM.timeline.rebuild();
            if (FM.inspector) FM.inspector.refresh();
            if (FM.textEdit && FM.textEdit.cuesChanged) FM.textEdit.cuesChanged();
            if (FM.history) FM.history.commit();
          } else {
            if (cd.finger) {
              shieldClicks(300);
              if (FM.selectMode && FM.toggleSelect) { FM.toggleSelect(cd.layer.id, true); if (!oneIsOne()) FM.refreshAll(); }
              else if (FM.scene.selectedId !== cd.layer.id) FM.selectLayer(cd.layer.id);
            }
            seekCue(cd.layer, cd.cue);
            if (rebuildPending) FM.timeline.rebuild();
          }
          FM.requestRender();
          return;
        }
        if (dragging && scrub && !scrub.moved) {
          if (!scrub.caught && (FM.scene.selectedId || (FM.scene.selectedIds && FM.scene.selectedIds.length))) FM.selectLayer(null);
        } else if (dragging && scrub && scrub.axis === 'y' && scrub.moved) {
          const upY = (e && e.timeStamp) || performance.now();
          startScrollMomentum(((upY - (scrub.lastTY || 0)) < 90) ? (scrub.vY || 0) : 0);
        } else if (dragging && scrub && scrub.axis === 'x' && scrub.moved && !FM.playing) {
          const upT = (e && e.timeStamp) || performance.now();
          const fresh = (upT - (scrub.lastT || 0)) < 90;
          startMomentum(fresh ? (scrub.vTime || 0) : 0);
        }
        if ((scrub && scrub.axis === 'x' && scrub.moved) || (clipTap && clipTap.axis === 'x' && clipTap.moved)) scrubProbe.settle(); else scrubProbe.cancel();
        if (scrub && scrub.onAdd && (scrub.moved || scrub.caught)) shieldClicks(300);
        dragging = false; scrub = null;
        if (clipTap) {
          const ct = clipTap; clipTap = null;
          shieldClicks(300);
          if (ct.holdTimer) clearTimeout(ct.holdTimer);
          if (!ct.moved) {
            if (ct.caught) { } else if (FM.selectMode && FM.toggleSelect) { FM.toggleSelect(ct.layer.id, true); if (!oneIsOne()) FM.refreshAll(); }
            else {
              const id = ct.layer.id, now = performance.now();
              const twice = !!(lastClipTap && lastClipTap.id === id && now - lastClipTap.at < 350);
              const edits = ct.layer.type === 'text' && !ct.layer.locked && !roNow();
              const opens = !ct.onPart && !ct.wasPlaying
                && (twice || (FM.scene.selectedId === id && edits));
              lastClipTap = (ct.onPart || opens || ct.wasPlaying) ? null : { id: id, at: now };
              FM.selectLayer(id);
              if (opens) {
                if (edits && FM.textEdit && FM.textEdit.start) {
                  if (!(FM.textEdit.isActive && FM.textEdit.isActive() && FM.textEdit.layerId && FM.textEdit.layerId() === id)) FM.textEdit.start(id);
                } else if (FM.inspector && FM.inspector.openCategory) FM.inspector.openCategory('element');
              }
            }
          }
          else if (ct.axis === 'x' && !FM.playing) {
            const cUp = (e && e.timeStamp) || performance.now();
            startMomentum(((cUp - (ct.lastT || 0)) < 90) ? (ct.vTime || 0) : 0);
          }
          else if (ct.axis === 'y') {
            const yUp = (e && e.timeStamp) || performance.now();
            startScrollMomentum(((yUp - (ct.lastTY || 0)) < 90) ? (ct.vY || 0) : 0);
          }
          return;
        }
        if (clipMove) {
          const cm = clipMove; clipMove = null; hideSnap(); unliftClips();
          FM._sheetSuppressFor = null;
          if (cm.moved) {
            [cm].concat(cm.group || []).forEach(g => FM.frames.keys(g.layer, g.origStart, g.layer.start));
            if (FM.autoFitDuration) FM.autoFitDuration();
            adoptEdgeScrolledTime(cm);
            FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit();
          }
          else {
            if (FM.selectMode && FM.toggleSelect) { FM.toggleSelect(cm.layer.id, true); if (!oneIsOne()) FM.refreshAll(); }
            else if (FM.scene.selectedId !== cm.layer.id) FM.selectLayer(cm.layer.id);
            else if (rebuildPending) FM.timeline.rebuild();
          }
          return;
        }
        if (slipDrag) {
          const changed = Math.abs((slipDrag.layer.trimStart || 0) - slipDrag.trim0) > 1e-4;
          endSlipGhost(slipDrag);
          slipDrag = null;
          FM.timeline.rebuild();
          if (changed) { if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit(); }
          return;
        }
        if (trimDrag) {
          if (e.pointerType !== 'mouse') shieldClicks(300);
          if (FM.autoFitDuration) FM.autoFitDuration();
          const TL = trimDrag.layer, td = trimDrag;
          const changed = Math.abs(TL.start - trimDrag.start) > 1e-4
            || Math.abs(TL.duration - trimDrag.dur) > 1e-4
            || (TL.trimStart != null && Math.abs((TL.trimStart || 0) - (trimDrag.trim || 0)) > 1e-4);
          trimDrag = null; hideSnap(); hideTrimHud();
          adoptEdgeScrolledTime(td);
          FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh();
          if (changed && FM.history) FM.history.commit();
          return;
        }
        if (kfDrag) {
          if (kfDrag.armTimer) clearTimeout(kfDrag.armTimer);
          const layer = kfDrag.layer, armed = kfDrag.armed, moved = kfDrag.moved, dot = kfDrag.dot;
          const openMenu = kfDrag.openMenu;
          kfDots(kfDrag).forEach(d => d.classList.remove('kf-dragging'));
          if (moved) {
            FM.dedupDraggedKfs(layer, kfDrag.kfs);
            kfDrag = null;
            FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit();
          } else if (armed) {
            kfDrag = null;
            const r = dot.getBoundingClientRect();
            if (openMenu) openMenu(r.left + r.width / 2, r.top - 8);
          } else {
            kfDrag = null;
          }
        }
      });
      window.addEventListener('pointercancel', () => {
        if (trimScrollRAF) { cancelAnimationFrame(trimScrollRAF); trimScrollRAF = 0; }
        endClipEdgeScroll();
        abortGestures();
        scrubProbe.cancel();
        dragging = false; scrub = null; pinch = null; pointers.clear(); hideSnap();
      });
      const panelEl = document.getElementById('timeline-panel');
      if (panelEl && window.ResizeObserver) {
        let t0 = 0;
        new ResizeObserver(() => {
          clearTimeout(t0);
          t0 = setTimeout(() => {
            applyInnerWidth();
            if (FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTimeline) {
              const r = panelEl.getBoundingClientRect();
              const movedS = !simpleGeom || (r.width > 0 && (Math.abs(r.left - simpleGeom.left) > 0.5 || Math.abs(r.width - simpleGeom.width) > 0.5));
              if (movedS) FM.timeline.rebuild();
              else FM.timeline.updatePlayhead();
              return;
            }
            const moved = builtGeom && timelineEl && timelineEl.clientWidth > 0 &&
              (Math.abs(PAD - builtGeom.pad) > 0.5 || Math.abs(laneViewW() - builtGeom.lane) > 0.5);
            if (moved) FM.timeline.rebuild();
            else FM.timeline.updatePlayhead();
          }, 60);
        }).observe(panelEl);
      }
      const nudge = document.getElementById('tl-nudge');
      if (nudge) {
        const L = document.getElementById('tl-nudge-l'), R = document.getElementById('tl-nudge-r');
        L.addEventListener('click', () => { clipMoveToPlayhead(); });
        R.addEventListener('click', () => { clipExtendToPlayhead(); });
      }
      let resizeRebuildTimer = 0;
      window.addEventListener('resize', () => {
        HEAD_W = readHeadW();
        clearTimeout(resizeRebuildTimer);
        resizeRebuildTimer = setTimeout(() => FM.timeline.rebuild(), 150);
      });
    },

    rebuild() {
      if (!tracksEl) return;
      syncWaiting(false);
      if (FM.editor && FM.editor.syncProject) FM.editor.syncProject();
      if (FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTimeline) {
        if (FM.syncAddSwitch) FM.syncAddSwitch();
        FM.timeline.inheritLoopModes();
        if (FM.autoFitDuration) FM.autoFitDuration();
        FM.simpleTimeline.rebuild();
        { const p = document.getElementById('timeline-panel'); if (p) { const r = p.getBoundingClientRect(); simpleGeom = { left: r.left, width: r.width }; } }
        { const tlPanel = document.getElementById('timeline-panel'); if (tlPanel) tlPanel.classList.toggle('tl-empty-start', isEmptyStart()); }
        fireRebuilt();
        return;
      }
      if (cueDrag) { if (!gestureIsStale()) { rebuildPending = true; return; } recoverStuckGesture(); }
      if (clipMove || trimDrag || kfDrag || slipDrag || reorderActive || headPan || addDragging) {
        const stale = gestureIsStale();
        if (!stale) { rebuildPending = true; return; }
        recoverStuckGesture();
      }
      if (nameEditing && nameEditing.isConnected && document.activeElement === nameEditing) { rebuildPending = true; return; }
      nameEditing = null;
      rebuildPending = false;
      if (FM.syncAddSwitch) FM.syncAddSwitch();
      const sTop = timelineEl ? timelineEl.scrollTop : 0;
      const soloNow = !!soloLayerId();
      if (soloNow) { if (preSoloScroll === null) preSoloScroll = sTop; }
      FM.timeline.inheritLoopModes();
      if (FM.autoFitDuration) FM.autoFitDuration();
      syncWaiting(waitingTracks());
      const eyeAt = allEyes().indexOf(document.activeElement) >= 0 ? document.activeElement.dataset.lid : null;
      _laneFrozen = 1; _laneW = 0;
      try {
        syncGroupClass();
        applyInnerWidth();
        builtGeom = { pad: PAD, lane: laneViewW() };
        buildRuler();
        buildTracks();
        this.updateLoopRegion();
        this.updatePlayhead();
        syncMarkerClip();
      } finally { _laneFrozen = 0; _laneW = 0; }
      let want = sTop;
      if (!soloNow && preSoloScroll !== null) { want = preSoloScroll; preSoloScroll = null; }
      if (timelineEl && timelineEl.scrollTop !== want) timelineEl.scrollTop = want;
      if (eyeAt) { const again = allEyes().filter(function (e) { return e.dataset.lid === eyeAt; })[0]; if (again) again.focus({ preventScroll: true }); }
      fireRebuilt();
    },

    updateLoopRegion() {
      if (!loopRegionEl) return;
      const P = FM.scene.project, pps = pxPerSec();
      if (P.loopIn != null && P.loopOut != null && P.loopOut > P.loopIn) {
        loopRegionEl.style.left = (HEAD_W + PAD + P.loopIn * pps) + 'px';
        loopRegionEl.style.width = ((P.loopOut - P.loopIn) * pps) + 'px';
        loopRegionEl.classList.remove('hidden');
      } else loopRegionEl.classList.add('hidden');
    },

    clipKey(k, stay) { return clipKeyAction(k, stay); },
    clipOp(name) { return clipOpAction(name); },
    canAdd() { return addRowWanted(); },
    addNext() {
      if (!addRowWanted() || (FM.collab && FM.collab.active && FM.collab.readOnly && FM.collab.readOnly())) return;
      FM.selectLayer(null); openOn('object', () => FM.mobile.openAdd());
      const sheet = document.getElementById('add-sheet'); if (sheet && sheet.classList.contains('open')) guardArrival(sheet);
    },
    onEdge() { const ls = clipToolTargets(); return { move: blockOnEdge(ls), extend: allOnEdge(ls) }; },
    seekCue(layer, cue, exact) { seekCue(layer, cue, exact); },
    seen() { return tlSeen(); },
    syncKeyRail() {
      const rail = document.getElementById('key-rail');
      if (!rail) return;
      const selK = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
      if (FM.inspector && FM.inspector._full && FM.inspector._full.holds && FM.inspector._full.holds(selK)) return;
      const targets = clipToolTargets();
      const n = targets.length;
      const view = (FM.inspector && FM.inspector.currentView) ? FM.inspector.currentView() : 'home';
      const inBrowser = !!(FM.fxBrowser && FM.fxBrowser.isOpen && FM.fxBrowser.isOpen());
      const shown = !!n && view === 'home' && !inBrowser && !(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
      rail.classList.toggle('hidden', !shown);
      const panel = document.getElementById('inspector-panel');
      if (panel) {
        panel.classList.toggle('keys-on', shown);
        panel.style.setProperty('--insp-extra', shown ? '7px' : '0px');
      }
      const nameBox = document.getElementById('proj-name-s');
      if (nameBox && !nameBox.classList.contains('is-many') && (shown || nameBox.title.indexOf('Layer name: ') === 0)) {
        const says = shown ? 'Layer name: ' + nameBox.value : (selK ? 'Layer name' : 'Project name');
        if (nameBox.title !== says) nameBox.title = says;
      }
      if (!shown) return;
      const side = clipToolSide(targets);
      const A = document.getElementById('key-a'), S = document.getElementById('key-s'), D = document.getElementById('key-d');
      if (!A || !S || !D) return;
      const many = n > 1 ? 'all ' + n + ' clips' : 'the clip', noSplit = side === 0 && targets.length > 0 && !targets.some(l => FM.canSplit(l));
      if (side === 0) {
        A.title = n > 1 ? 'A: trim ' + n + ' clip starts to the playhead' : 'A: trim the start to the playhead (drop everything before it)';
        S.title = n > 1 ? 'S: split all ' + n + ' at the playhead' : 'S: split at the playhead';
        if (noSplit) S.title = 'S: ' + FM.NO_SPLIT;
        D.title = n > 1 ? 'D: trim ' + n + ' clip ends to the playhead' : 'D: trim the end to the playhead (drop everything after it)';
        A.disabled = false; D.disabled = false;
      } else {
        const right = side > 0;
        A.title = right ? 'A: nothing to do, the playhead is to the right, so D moves ' + many : 'A: move ' + many + ' left to the playhead';
        D.title = right ? 'D: move ' + many + ' right to the playhead' : 'D: nothing to do, the playhead is to the left, so A moves ' + many;
        S.title = n > 1 ? 'S: extend all ' + n + ' clips to the playhead' : (right ? 'S: extend the end of the clip to the playhead' : 'S: extend the start of the clip to the playhead');
        A.disabled = right; D.disabled = !right;
        if (blockOnEdge(targets)) { A.title = 'A: ' + edgeLine(targets); D.title = 'D: ' + edgeLine(targets); A.disabled = D.disabled = false; }
        if (allOnEdge(targets)) S.title = 'S: ' + edgeLine(targets);
      }
      const edge = side !== 0 && blockOnEdge(targets), edgeS = noSplit || (side !== 0 && allOnEdge(targets));
      const state = side === 0 ? 'inside' : (side > 0 ? 'right' : 'left');
      [A, S, D].forEach(b => {
        b.setAttribute('aria-label', b.title); b.dataset.state = state;
        const dim = b === S ? edgeS : edge;
        if (dim !== (b.getAttribute('aria-disabled') === 'true')) { if (dim) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }
      });
      if (rail.dataset.wired) return;
      rail.dataset.wired = '1';
      [A, S, D].forEach(b => b.addEventListener('click', () => { clipKeyAction(b.dataset.key); }));
    },

    updatePlayhead() {
      if (!tracksEl) return;
      FM.timeline.syncKeyRail();
      if (FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTimeline) { FM.simpleTimeline.updatePlayhead(); return; }
      const pps = pxPerSec();
      const targetScroll = Math.max(0, FM.time * pps);
      const t = FM.time;
      let sL = timelineEl ? timelineEl.scrollLeft : 0;
      const visW = timelineEl ? timelineEl.clientWidth : 0;
      const maxScroll = timelineEl ? Math.max(0, timelineEl.scrollWidth - visW) : 0;
      if (timelineEl && !trimDrag && !clipMove && !kfDrag && (!userScrollAt || performance.now() - userScrollAt > 150)) {
        if (Math.abs(sL - targetScroll) > 0.5) { timelineEl.scrollLeft = targetScroll; sL = Math.min(targetScroll, maxScroll); }
        lastProgScroll = targetScroll;
      }
      const kfTol = 0.5 / Math.max(1, (FM.scene.project && FM.scene.project.fps) || 30);
      tracksEl.querySelectorAll('.kf-dot.kf-live').forEach(d => {
        d.classList.toggle('kf-here', Math.abs(parseFloat(d.dataset.t) - t) <= kfTol);
      });
      tracksEl.querySelectorAll('.clip').forEach(clipEl => {
        const l = FM.layerById(FM.scene, clipEl.dataset.id);
        clipEl.classList.toggle('under-playhead', !!l && t >= l.start && t < l.start + l.duration);
        if (l && FM.captions && FM.captions.isTrack(l)) {
          const liveI = FM.captions.indexAt(l, t);
          clipEl.querySelectorAll('.cap-cue').forEach(ch => ch.classList.toggle('live', +ch.dataset.ci === liveI));
        }
        const label = clipEl.querySelector('.clip-label');
        if (label) {
          const base = clipEl.classList.contains('sel') ? 17 : 9;
          const clipLeft = parseFloat(clipEl.style.left) || 0;
          const lLeft = base;
          label.style.left = lLeft + 'px';
          if (visW > 0) {
            const vx = HEAD_W + clipLeft + lLeft - sL;
            label.style.maxWidth = Math.max(0, visW - 39 - vx) + 'px';
          }
        }
      });
    },

    setZoom(z, anchorTime) {
      zoom = Math.max(0.02, Math.min(maxZoom(), z));
      const at = (anchorTime != null) ? anchorTime : FM.time;
      this.rebuild();
      if (timelineEl) timelineEl.scrollLeft = Math.max(0, at * pxPerSec());
      this.updatePlayhead();
      const zl = document.getElementById('tl-zoom-label');
      const ez = effZoom();
      if (zl) zl.textContent = (ez < 1 ? (Math.round(ez * 100) / 100) : (Math.round(ez * 10) / 10)) + '×';
    },
    zoomBy(f, anchorTime) { this.setZoom(effZoom() * f, anchorTime); },
    getZoom() { return effZoom(); },
    maxZoom() { return maxZoom(); },
    stopMomentum() { stopMomentum(); },
  };
})(window.FM);
