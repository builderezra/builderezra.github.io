window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const W = () => FM.spineWords || {};
  const SECTIONS = ['captions', 'text', 'overlay', 'behind'];
  const GLYPH = { captions: 'Cc', text: 'Aa', overlay: '◧', behind: '▤' };
  const EM_D = {
    overlay: '<rect x="3" y="3" width="12" height="12" rx="2" fill="currentColor" stroke="none" opacity=".42"/><rect x="3" y="3" width="12" height="12" rx="2"/><path d="M15 9h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-4"/>',
    behind: '<path d="M15 9h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-4h6z" fill="currentColor" stroke="none" opacity=".42"/><rect x="3" y="3" width="12" height="12" rx="2"/><path d="M15 9h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-4"/>',
    moves: '<path d="M8 12h8"/><path d="M5 8.5 8.5 12 5 15.5 1.5 12z" fill="currentColor"/><path d="M19 8.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const emOn = () => !!(FM.newLook && FM.newLook.on && FM.newLook.on());
  function emInto(node, name) {
    if (!emOn() || !EM_D[name]) return node;
    node.textContent = '';
    node.insertAdjacentHTML('beforeend', '<svg class="sm-em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + EM_D[name] + '</svg>');
    return node;
  }
  window.addEventListener('fm-look', () => { if (root && document.body.classList.contains('ed-simple') && FM.simpleTimeline && FM.simpleTimeline.redraw) FM.simpleTimeline.redraw(); });
  const RULER = 18, MAIN_H = 56, SOUND_H = 32, LANE = 32;
  let root = null, scroller = null, inner = null, rulerEl = null, secEl = null, mainEl = null, soundEl = null, sayEl = null, liveEl = null;
  let lastProg = -1, userScrollAt = 0, settleT = 0, R = null, strips = new Map();

  const pps = () => (FM.timeline && FM.timeline.pxPerSec) ? FM.timeline.pxPerSec() : 100;
  const LINE_IN = 32;
  const midX = () => window.innerWidth / 2 - (FM.timeline && FM.timeline.panelLeft ? FM.timeline.panelLeft() : 0);
  function lineX(m) {
    const w = scroller ? scroller.clientWidth : 0;
    if (!w || !document.body.classList.contains('ed-simple')) return null;
    return (m == null ? midX() : m) >= LINE_IN ? null : Math.round(w / 2);
  }
  function origin() {
    const m = midX(), x = lineX(m);
    return x != null ? x : Math.max(0, m);
  }
  function el(tag, cls, text) { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; }
  const secWant = () => Math.max(LANE, (scroller.clientHeight || 170) - RULER - MAIN_H - SOUND_H);
  function fitSec() {
    if (!secEl || !scroller) return 0;
    const h = secWant();
    if (secEl.style.height !== h + 'px') secEl.style.height = h + 'px';
    return h;
  }
  let stripW = 0;
  function sizeStrip() {
    stripW = scroller.clientWidth || window.innerWidth;
    inner.style.width = (stripW + Math.max(0, FM.scene.project.duration || 0) * pps()) + 'px';
  }
  let refitQueued = false;
  function queueRefit() {
    if (refitQueued) return;
    refitQueued = true;
    requestAnimationFrame(() => {
      refitQueued = false; refitSec();
      if (scroller.clientWidth && FM.simpleTimeline && document.body.classList.contains('ed-simple') && !(G && G.phase === 'drag')) FM.simpleTimeline.updatePlayhead();
    });
  }
  function refitSec() {
    if (!secEl || !scroller || !scroller.clientHeight || !document.body.classList.contains('ed-simple')) return;
    if (document.body.classList.contains('tl-resizing')) { queueRefit(); return; }
    if (secEl.style.height === secWant() + 'px' || !FM.simpleTimeline) return;
    const fromBottom = secEl.scrollHeight - secEl.scrollTop - secEl.clientHeight;
    FM.simpleTimeline.redraw();
    secEl.scrollTop = Math.max(0, secEl.scrollHeight - secEl.clientHeight - fromBottom);
  }
  function ensureDom() {
    if (root) return true;
    root = document.getElementById('sm-timeline');
    if (!root) return false;
    scroller = root.querySelector('#sm-scroll'); inner = root.querySelector('#sm-inner');
    rulerEl = root.querySelector('#sm-ruler'); secEl = root.querySelector('#sm-sections');
    mainEl = root.querySelector('#sm-main'); soundEl = root.querySelector('#sm-sound');
    if (window.ResizeObserver) new ResizeObserver(queueRefit).observe(scroller);
    sayEl = document.getElementById('sm-say'); liveEl = document.getElementById('sm-live');
    scroller.addEventListener('scroll', () => {
      const sL = scroller.scrollLeft;
      if (Math.abs(sL - lastProg) < 1) return;
      if (!scroller.clientWidth) return;
      if (stripW && Math.abs(scroller.clientWidth - stripW) > 0.5) { sizeStrip(); FM.simpleTimeline.updatePlayhead(); return; }
      if (G && G.phase === 'drag') { lastProg = sL; return; }
      lastProg = sL; userScrollAt = performance.now();
      clearTimeout(settleT); settleT = setTimeout(() => { userScrollAt = 0; FM.simpleTimeline.updatePlayhead(); }, 160);
      const dur = (FM.scene.project && FM.scene.project.duration) || 0;
      const t = Math.max(0, Math.min(dur, sL / pps()));
      if (FM.scrubTime) FM.scrubTime(FM.snapFrame ? FM.snapFrame(t) : t);
    }, { passive: true });
    scroller.addEventListener('pointerdown', () => { if (FM.playing && FM.pause) FM.pause(); }, { capture: true });
    scroller.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const f = FM.wheelZoomFactor ? FM.wheelZoomFactor(e, 1.15) : (e.deltaY < 0 ? 1.15 : 1 / 1.15);
      if (f !== 1 && FM.timeline && FM.timeline.zoomBy) FM.timeline.zoomBy(f);
    }, { passive: false });
    inner.addEventListener('click', e => {
      if (e.target === inner || e.target === secEl || e.target === mainEl || e.target === soundEl || e.target.classList.contains('sm-lane')) {
        if (FM.selectLayer && FM.scene.selectedId) FM.selectLayer(null);
      }
    });
    inner.addEventListener('pointerdown', onItemDown);
    inner.addEventListener('click', e => { const k = e.target.closest && e.target.closest('.sm-key'), t = k ? keyNear(k.parentNode, e.clientX) : null; if (t != null) { e.stopPropagation(); keyGo(t); } }, true);
    scroller.addEventListener('pointerdown', onTouchPtr, true); scroller.addEventListener('pointermove', onTouchPtr, true);
    scroller.addEventListener('pointerup', onTouchPtr, true); scroller.addEventListener('pointercancel', onTouchPtr, true);
    document.addEventListener('touchmove', e => { if (G && G.phase === 'drag' && e.cancelable) e.preventDefault(); }, { passive: false });
    root.addEventListener('click', e => { if (nowMs() < swallowUntil || (spentPress && e.detail > 0)) { swallowUntil = 0; spentPress = false; e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener('pointerdown', () => { spentPress = false; }, true);
    wireSay();
    return true;
  }
  let sayT = 0, ptrDown = false;
  function wireSay() {
    if (!sayEl || sayEl._wired) return;
    sayEl._wired = true;
    document.addEventListener('pointerdown', e => { ptrDown = true; lastPtr = performance.now(); const ln = lineOf(); if (ln && ln.textContent && !sayEl.contains(e.target)) clearSay(); }, true);
    document.addEventListener('pointerup', () => { ptrDown = false; }, true);
    document.addEventListener('pointercancel', () => { ptrDown = false; }, true);
    window.addEventListener('fm-editor-refuse', ev => {
      const dlg = document.getElementById('canvas-dialog');
      if (dlg && !dlg.classList.contains('hidden')) return;
      if (!(FM.editor && FM.editor.isSimple())) return;
      const t = ev.detail && ev.detail.text; if (t) sayLine(t);
    });
  }
  const lineOf = () => (sayEl && sayEl.querySelector('.sm-line')) || sayEl;
  let raisedBy = null, lastPtr = -1e9;
  function clearSay() {
    clearTimeout(sayT); const ln = lineOf(); if (ln) ln.textContent = ''; if (sayEl) sayEl.classList.remove('sm-saying', 'sm-say-has-b', 'sm-say-wrap');
    if (raisedBy != null) {
      const tr = document.getElementById('sm-tray'), ae = document.activeElement;
      if (tr && (!ae || ae === document.body || (sayEl && sayEl.contains(ae)))) {
        const t = (raisedBy && tr.querySelector('[data-tool="' + raisedBy + '"]')) || tr.querySelector('button');
        if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} }
      }
      raisedBy = null;
    }
  }
  function armClear(ms) {
    clearTimeout(sayT);
    sayT = setTimeout(function again() {
      if (sayEl && (sayEl.matches(':hover') || sayEl.contains(document.activeElement))) { sayT = setTimeout(again, 1000); return; }
      clearSay();
    }, ms || 10000);
  }
  function pulse(ids) {
    (ids || []).forEach(id => {
      const n = root && root.querySelector('.sm-item[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (!n) return;
      n.classList.remove('sm-pulse'); void n.offsetWidth; n.classList.add('sm-pulse');
      setTimeout(() => n.classList.remove('sm-pulse'), 700);
    });
  }
  function sayLine(text, opts) {
    opts = opts || {};
    if (opts.live) { if (liveEl) liveEl.textContent = text; pulse(opts.pulse); return; }
    if (!sayEl) return;
    const ln = lineOf();
    const tr = document.getElementById('sm-tray'), ae = document.activeElement;
    if (tr && ae && tr.contains(ae) && !ptrDown && performance.now() - lastPtr > 500) raisedBy = (ae.dataset && ae.dataset.tool) || '';
    ln.textContent = ''; sayEl.classList.add('sm-saying'); sayEl.classList.toggle('sm-say-wrap', !!opts.wrap);
    const tx = el('span', 'sm-say-t', text); tx.title = opts.title || text; ln.appendChild(tx);
    const btns = (opts.buttons || []).slice(0, 2);
    if (opts.full && !btns.length) btns.push({ label: (W().lines || {}).openFull || 'Open in Full', fn: () => { if (FM.editor) FM.editor.request('full', { hop: true }); } });
    const t0 = performance.now(); let up = !ptrDown;
    if (!up) document.addEventListener('pointerup', () => { up = true; }, { once: true, capture: true });
    const armed = () => up && performance.now() - t0 >= 400;
    btns.forEach(bd => {
      const b = el('button', 'sm-say-b', bd.label); b.type = 'button'; b.setAttribute('aria-disabled', 'true');
      if (emOn() && / ›$/.test(String(bd.label))) { b.textContent = String(bd.label).replace(/ ›$/, ''); b.insertAdjacentHTML('beforeend', '<svg class="sm-em sm-say-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>'); }
      b.addEventListener('pointerdown', ev => { if (!armed()) { ev.preventDefault(); ev.stopPropagation(); } });
      b.addEventListener('click', ev => { ev.stopPropagation(); if (!armed()) { ev.preventDefault(); return; } const at = b.getBoundingClientRect(); clearSay(); try { bd.fn(at); } catch (e) {} });
      ln.appendChild(b);
    });
    sayEl.classList.toggle('sm-say-has-b', btns.length > 0);
    if (raisedBy != null && btns.length) { const fb = ln.querySelector('.sm-say-b'); if (fb) { try { fb.focus({ preventScroll: true }); } catch (e) {} } }
    if (btns.length) setTimeout(function arm() { if (!sayEl.isConnected || !sayEl.querySelector('.sm-say-b')) return; if (!armed()) { setTimeout(arm, 60); return; } sayEl.querySelectorAll('.sm-say-b').forEach(b => b.setAttribute('aria-disabled', 'false')); }, 400);
    armClear(opts.ms > 0 ? opts.ms : (btns.length ? 10000 : 4000));
  }

  let laterRAF = 0;
  function later() { if (laterRAF) return; laterRAF = requestAnimationFrame(() => { laterRAF = 0; if (FM.editor && FM.editor.isSimple()) FM.timeline.rebuild(); }); }
  function stripFor(layer, m, cssW, h) {
    const bw = Math.max(8, Math.min(4096, Math.round(cssW)));
    const key = bw + '|' + h + '|' + (layer.reversed ? 'r' : 'f') + (layer.trimStart || 0) + '|' + layer.duration + '|' + (m.stripFrames ? m.stripFrames.length : -1) + '|' + (layer.mediaRev || 0);
    const hit = strips.get(layer.id);
    if (hit && hit.key === key) return hit.canvas;
    if (!(m.stripFrames && m.stripFrames.length)) {
      if (m.el && m.stripFrames === undefined && !m._stripPending && !m._smAsked && !FM.playing && FM.buildClipStrip) {
        m._stripPending = true; m._smAsked = true;
        FM.buildClipStrip(m, 8).then(() => { m._stripPending = false; later(); }, () => { m._stripPending = false; });
      }
      return null;
    }
    const c = el('canvas', 'sm-strip'); c.width = bw; c.height = h;
    const g = c.getContext('2d'), aspect = (m.width || 16) / (m.height || 9), k = bw / cssW;
    const tileW = Math.max(12, Math.round(h * aspect * k));
    for (let x = 0, i = 0; x < bw; x += tileW, i++) { const n = i % m.stripFrames.length, f = m.stripFrames[layer.reversed ? m.stripFrames.length - 1 - n : n]; if (f) { try { g.drawImage(f, x, 0, tileW, h); } catch (e) {} } }
    strips.set(layer.id, { key: key, canvas: c });
    if (strips.size > 60) strips.delete(strips.keys().next().value);
    return c;
  }
  function badge(node, u) {
    if (u.pro !== 'none') { const b = emInto(el('span', 'sm-pro', '✦'), 'moves'); b.title = (W().lines || {}).pro || 'Has moves and effects'; node.appendChild(b); }
    if (u.media === 'missing') node.appendChild(el('span', 'sm-nofoot', (W().lines || {}).noFootage || 'No footage'));
    if (u.kind === 'effect' && FM.spine && FM.spine.segmentOver && FM.spine.segmentOver(R, node.dataset.id)) {
      const hint = (W().lines || {}).segmentOver || 'runs over the next clip';
      node.appendChild(el('span', 'sm-fx-over', hint));
      node.title = (node.title ? node.title + ' · ' : '') + hint;
      node.setAttribute('aria-label', node.title);
    }
    if (u.hidden) node.classList.add('sm-hidden');
    if (u.kind === 'undecided') node.classList.add('sm-loading');
  }
  function itemNode(layer, u, x, w, cls) {
    const n = el('div', 'sm-item ' + cls);
    n.dataset.id = layer.id;
    n.setAttribute('role', 'button');
    n.tabIndex = -1;
    n.style.left = x + 'px'; n.style.width = Math.max(4, w) + 'px';
    const name = FM.spine.itemLabel(layer, R);
    n.setAttribute('aria-label', name); n.title = name;
    n.appendChild(el('span', 'sm-name', name));
    badge(n, u);
    const end0 = (+layer.start || 0) + (+layer.duration || 0), late = (R && R.trackEnd > 0 && !(R.isMain && R.isMain(layer.id)) && end0 > R.trackEnd + FM.spine.PAST);
    if (late) { const h = el('span', 'sm-past'); h.style.left = Math.max(0, (R.trackEnd - (+layer.start || 0)) * pps()) + 'px'; n.appendChild(h); }
    const isAgain = () => FM.scene.selectedId === layer.id && (!FM.selectionIds || FM.selectionIds().length === 1);
    const sayPast = () => setTimeout(() => { if (FM.simpleTimeline.explainPast) FM.simpleTimeline.explainPast(layer.id); }, 0);
    n.addEventListener('click', e => { e.stopPropagation(); const again = isAgain(); FM.selectLayer(layer.id); if (late && again && !holdRefused) sayPast(); });
    n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); const again = isAgain(); FM.selectLayer(layer.id); if (late && again) sayPast(); } });
    return n;
  }
  function buildRuler(X, p, dur, width) {
    rulerEl.textContent = '';
    const step = p > 90 ? 1 : p > 40 ? 2 : p > 16 ? 5 : p > 6 ? 10 : 30;
    for (let s = 0; s <= dur + 1e-6; s += step) {
      const tick = el('div', 'sm-tick', (Math.floor(s / 60) ? Math.floor(s / 60) + ':' : '') + String(Math.round(s % 60)).padStart(Math.floor(s / 60) ? 2 : 1, '0') + (Math.floor(s / 60) ? '' : 's'));
      tick.style.left = (X + s * p) + 'px';
      rulerEl.appendChild(tick);
    }
  }
  const WAIT_S = 3;
  const WAITS = {
    text: { type: 'text', icon: 'text', name: 'Text', words: 'A title or words', run: () => FM.simpleTools.openText() },
    clips: { type: 'video', icon: 'clips', name: 'Clips', words: 'Video or photo', run: () => FM.simpleTimeline.pickFiles() },
    sound: { type: 'audio', icon: 'music', name: 'Sound', words: 'Music or sound', run: () => FM.simpleTools.openSub('sound') }
  };
  const waiting = () => emOn() && !!FM.scene && !FM.scene.layers.length && !document.body.classList.contains('collab-ro');
  function waitRow(key, X, p) {
    const k = WAITS[key], svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
    const row = el('button', 'sm-wait'), head = el('span', 'sm-wait-head'), slot = el('span', 'sm-wait-slot'), plus = el('span', 'sm-wait-plus');
    row.type = 'button'; row.dataset.k = key; row.setAttribute('aria-label', k.name + ': ' + k.words);
    row.style.setProperty('--k', (FM._clipColorOf && FM._clipColorOf({ type: k.type })) || 'currentColor');
    head.innerHTML = svg(((FM.simpleTools && FM.simpleTools.ICON) || {})[k.icon] || ''); head.appendChild(el('span', '', k.name));
    plus.innerHTML = svg(EM_D.plus); slot.append(plus, el('span', 'sm-wait-words', k.words));
    head.style.width = Math.max(0, X - 12) + 'px'; head.hidden = X < 92;
    slot.style.left = (X + 2) + 'px'; slot.style.width = (WAIT_S * p) + 'px';
    row.append(head, slot);
    row.addEventListener('click', ev => { ev.stopPropagation(); if (FM.scene.layers.length) return; const no = FM.spine && FM.spine.roReason ? FM.spine.roReason() : ''; if (no) { FM.spine.explain(no); return; } k.run(); });
    row.addEventListener('keydown', ev => { if (ev.key !== 'Enter' && ev.key !== ' ') return; ev.stopPropagation(); if (ev.repeat) ev.preventDefault(); });
    return row;
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.metaKey || e.ctrlKey || e.altKey || !root || !document.body.classList.contains('ed-simple')) return;
    const first = root.querySelector('.sm-wait'), at = document.activeElement, none = !at || at === document.body;
    if (!first || (!none && !root.contains(at)) || root.closest('[inert]') || (FM.overlayOwnsScreen && FM.overlayOwnsScreen()) || (FM.fxSheetOpen && FM.fxSheetOpen())) return;
    const r = first.getBoundingClientRect(), over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.width > 0 && !(over && first.contains(over))) return;
    e.stopPropagation();
    if (none && !e.shiftKey) { e.preventDefault(); first.focus({ preventScroll: true }); }
  }, true);
  const HOLD_MS = 350, SLOP = 8, MOUSE_SLOP = 4, LIFT_PX = 24, LIFT_MS = 150, EDGE_MAX = 22, FRAME_MS = 1000 / 60, DT_MAX_MS = 50, SCROLL_FRAMES_MAX = 1200, GRIP_HIT = 24, GRIP_CAP = 13, SNAP_PX = 7, STALE_MS = 4000;
  let G = null, swallowUntil = 0, labelEl = null, pinch = null, holdRefused = false, spentPress = false;
  const touches = new Map();
  const gateOf = (id, look) => (FM.spine && FM.spine.canArrange) ? FM.spine.canArrange(id, look ? { look: true } : null) : null;
  const hardGate = r => !!r && r !== 'locked';
  const nowMs = () => performance.now();
  const clientToT = x => { const r = scroller.getBoundingClientRect(); return (x - r.left + scroller.scrollLeft - origin()) / pps(); };
  const mainNodes = () => Array.from(mainEl.querySelectorAll('.sm-clip'));
  const nodeOf = id => mainEl.querySelector('.sm-item[data-id="' + id + '"]');

  function setLabel(text, x, y) {
    if (!text) { if (labelEl) { labelEl.remove(); labelEl = null; } return; }
    if (!labelEl) { labelEl = el('div', 'sm-dragtip'); labelEl.setAttribute('role', 'status'); document.body.appendChild(labelEl); }
    labelEl.textContent = text;
    labelEl.style.left = Math.max(8, Math.min(window.innerWidth - 8, x)) + 'px'; labelEl.style.top = Math.max(8, y - 34) + 'px';
  }
  function clearPreview() {
    mainNodes().forEach(n => { n.style.transform = ''; n.classList.remove('sm-held', 'sm-ghost'); });
    root.querySelectorAll('.sm-held').forEach(n => { n.style.transform = ''; n.classList.remove('sm-held', 'sm-ghost'); });
    document.body.classList.remove('sm-dragging');
    setLabel(null);
  }
  function stopLoop() { if (G && G.raf) { cancelAnimationFrame(G.raf); G.raf = 0; } }
  function teardown() {
    if (!G) return;
    clearTimeout(G.timer); stopLoop();
    window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onCancel, true);
    try { if (G.capEl && G.capEl.releasePointerCapture) G.capEl.releasePointerCapture(G.pid); } catch (e) {}
    G = null;
  }
  function abort(sayKind, id) {
    if (!G) return false;
    const was = G.phase === 'drag', dirty = G.dirty;
    root.classList.add('sm-gliding'); setTimeout(() => root && root.classList.remove('sm-gliding'), 260);
    clearPreview(); teardown();
    if (was && dirty && FM.timeline) FM.timeline.rebuild();
    else if (was) refreshNodes();
    if (sayKind && FM.spine && FM.spine.explain) FM.spine.explain(sayKind, id);
    return was;
  }
  function refreshNodes() { if (FM.editor && FM.editor.isSimple() && FM.timeline) FM.timeline.rebuild(); }
  function onItemDown(e) {
    if (e.button > 0 || G || pinch || !R) return;
    swallowUntil = 0;
    holdRefused = false;
    const t = e.target && e.target.closest ? e.target.closest('.sm-item') : null;
    if (!t || !t.dataset.id || t.closest('.sm-grip, .sm-chip, .sm-add, .sm-mute, .sm-more')) return;
    if (t.classList.contains('sm-loading')) return;
    const id = t.dataset.id, L = FM.layerById(FM.scene, id); if (!L) return;
    const e0 = R.main.find(x => !x.slot && x.id === id);
    G = { kind: 'move', phase: 'wait', id: id, pid: e.pointerId, ptype: e.pointerType || 'mouse', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
          node: t, capEl: t, main: !!(R.isMain && R.isMain(id)), overlayish: !!(R.units[id] && (R.units[id].kind === 'overlay')), mode: (R.isMain && R.isMain(id)) ? 'reorder' : 'time', pend: null, pendAt: 0, j: -1, ns: null, scrollFrames: 0, edgeScrolled: false, raf: 0, timer: 0,
          start0: +L.start || 0, dur0: +L.duration || 0, entry: e0 || null, projDur0: (FM.scene.project && FM.scene.project.duration) || 0, touchAt: nowMs(), dirty: false, moved: false, t0: FM.time || 0 };
    window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true); window.addEventListener('pointercancel', onCancel, true);
    if (G.ptype !== 'mouse') G.timer = setTimeout(arm, HOLD_MS);
  }
  function arm() {
    if (!G || G.phase !== 'wait') return;
    clearTimeout(G.timer);
    const r = gateOf(G.id), id = G.id;
    if (hardGate(r)) { holdRefused = true; clearPreview(); teardown(); FM.spine.explain(r, id); return; }
    G.phase = 'drag'; G.touchAt = nowMs(); G.armedAt = nowMs();
    try { G.capEl.setPointerCapture(G.pid); } catch (e) {}
    G.node.classList.add('sm-held', 'sm-ghost'); document.body.classList.add('sm-dragging');
    if (G.ptype !== 'mouse' && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
    loop();
  }
  function onGripDown(e) {
    if (e.button > 0 || G || pinch || !R) return;
    const gp = e.currentTarget, id = gp.dataset.id, L = FM.layerById(FM.scene, id), me = R.main.find(x => !x.slot && x.id === id);
    if (!L) return;
    const e0 = me || { start: +L.start || 0, end: (+L.start || 0) + (+L.duration || 0) };
    e.stopPropagation(); e.preventDefault();
    const r = gateOf(id, !me); if (hardGate(r)) { FM.spine.explain(r, id); return; }
    G = { kind: 'trim', phase: 'drag', side: gp.dataset.side, id: id, main: !!me, pid: e.pointerId, ptype: e.pointerType || 'mouse', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, node: root.querySelector('.sm-item[data-id="' + id + '"]'), capEl: gp,
          out: gp.classList.contains('sm-grip-out'), atEnd: false, band: 0,
          scrollFrames: 0, edgeScrolled: false, raf: 0, timer: 0, start0: +L.start || 0, dur0: +L.duration || 0, entry: e0, projDur0: (FM.scene.project && FM.scene.project.duration) || 0, touchAt: nowMs(), dirty: false, moved: false, edge: null, t0: FM.time || 0 };
    try { gp.setPointerCapture(e.pointerId); } catch (er) {}
    window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true); window.addEventListener('pointercancel', onCancel, true);
    document.body.classList.add('sm-dragging');
    loop(); render();
  }
  function onMove(e) {
    if (!G || e.pointerId !== G.pid) return;
    G.x = e.clientX; G.y = e.clientY; G.touchAt = nowMs();
    if (G.phase === 'wait') {
      const dist = Math.hypot(G.x - G.x0, G.y - G.y0);
      if (G.ptype === 'mouse') { if (dist > MOUSE_SLOP) arm(); }
      else if (dist > SLOP) { clearPreview(); teardown(); return; }
      if (!G || G.phase !== 'drag') return;
    }
    if (e.cancelable) e.preventDefault();
    G.moved = true;
    render();
  }
  function render() {
    if (!G || G.phase !== 'drag' || !mainEl) return;
    const p = pps(), dx = G.x - G.x0, dy = G.y - G.y0, now = nowMs();
    if (G.kind === 'trim') return renderTrim(p, dx);
    const mainTop = mainEl.getBoundingClientRect().top;
    const want = G.main ? (G.y < mainTop - LIFT_PX ? 'lift' : 'reorder') : (G.overlayish && G.y > mainTop + 6 ? 'drop' : 'time');
    if (want !== G.mode) { if (G.pend !== want) { G.pend = want; G.pendAt = now; } else if (now - G.pendAt >= LIFT_MS) { G.mode = want; G.pend = null; } }
    else G.pend = null;
    G.node.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    const nodes = mainNodes(); nodes.forEach(n => { if (n !== G.node) n.style.transform = ''; });
    if (G.main && G.entry) {
      const i = R.main.findIndex(x => x.id === G.id), c = R.main[i], nx = R.main[i + 1];
      const len = (nx ? nx.start - c.start : c.end - c.start) * p;
      const slide = (from, to, by) => R.main.forEach((en, k) => { if (!en.slot && k >= from && k < to && en.id !== G.id) { const n = nodeOf(en.id); if (n) n.style.transform = 'translateX(' + by + 'px)'; } });
      if (G.mode === 'lift') { slide(i + 1, R.main.length, -len); G.j = -1; setLabel((W().tools || {}).liftLabel || 'Make overlay', G.x, G.y); }
      else {
        const tc = (c.start + c.end) / 2 + dx / p, j = FM.spine.moveTargetFor(R, G.id, tc); G.j = j;
        if (j > i + 1) slide(i + 1, j, -len); else if (j >= 0 && j < i) slide(j, i, len);
        const num = (j > i ? j : j) , count = R.main.filter(x => !x.slot).length;
        setLabel(j === i || j === i + 1 ? '' : ((W().lines || {}).moved ? W().lines.moved(FM.spine.itemWord(FM.layerById(FM.scene, G.id), R), R.main.slice(0, j > i ? j : j).filter(x => !x.slot && x.id !== G.id).length + 1, count) : ''), G.x, G.y);
      }
    } else if (G.mode === 'drop') { setLabel((W().tools || {}).dropLabel || 'Put in the clip row', G.x, G.y); }
    else {
      const raw = Math.max(0, G.start0 + dx / p), ns = snapStart(raw, G.dur0, p); G.ns = ns;
      setLabel(ns.toFixed(1) + ' s', G.x, G.y);
    }
  }
  function snapStart(raw, dur, p) {
    const marks = ((FM.scene.project && FM.scene.project.markers) || []).map(m => m.t);
    const pts = [0, FM.time || 0].concat(marks, R.main.filter(x => !x.slot).reduce((a, x) => a.concat([x.start, x.end]), []));
    FM.scene.layers.forEach(l => { if (l.id !== G.id && l.type !== 'camera') { pts.push(+l.start || 0, (+l.start || 0) + (+l.duration || 0)); } });
    let best = null, bd = SNAP_PX / p;
    pts.forEach(t => { [[t, raw], [t - dur, raw]].forEach(c => { const d = Math.abs(c[1] - c[0]); if (d < bd) { bd = d; best = c[0]; } }); });
    if (best == null && FM.beat) { const c = FM.beat.catches([raw, raw + dur], SNAP_PX / p, p, FM.layerById(FM.scene, G.id)); if (c) best = raw + c.by; }
    return best != null ? Math.max(0, best) : (FM.snapFrame ? FM.snapFrame(raw) : raw);
  }
  function along() {
    const o = Object.create(null); if (!G.main || !R) return o;
    R.main.slice(R.main.findIndex(x => x.id === G.id) + 1).forEach(x => (R.followers[x.id] || []).forEach(f => { o[f] = true; })); R.tail.forEach(f => { o[f] = true; });
    return o;
  }
  function renderTrim(p, dx) {
    const e0 = G.entry, ml = (FM.spine && FM.spine.minLen) ? FM.spine.minLen((FM.scene.project && FM.scene.project.fps) || 30) : 0.1, node = G.node; if (!node) return;
    const fr = t => (FM.snapFrame ? FM.snapFrame(t) : t);
    const at = (G.side === 'tail' ? e0.end : e0.start) + dx / p, L = FM.layerById(FM.scene, G.id);
    const beat = FM.beat && !(G.main && G.side === 'head') ? FM.beat.catches([at], SNAP_PX / p, p, L, G.along || (G.along = along())) : null, want = beat ? beat.t : fr(at);
    let a = e0.start, b = e0.end;
    if (G.side === 'tail') b = Math.max(a + ml, want); else a = Math.min(b - ml, want);
    let over = 0;
    if (L && FM.trimClipEdge && (G.side === 'tail' ? b > e0.end + 1e-9 : a < e0.start - 1e-9)) {
      const m = FM.media && FM.media.get ? FM.media.get(L.id) : null, sd = (m && m.duration > 0) ? m.duration : Infinity;
      const r = FM.trimClipEdge(L, G.side, G.side === 'tail' ? b - e0.end : a - e0.start, sd);
      if (G.side === 'tail') { if (e0.end + r.landed < b - 1e-9) { over = (b - (e0.end + r.landed)) * p; b = e0.end + r.landed; } }
      else if (e0.start + r.landed > a + 1e-9) { over = ((e0.start + r.landed) - a) * p; a = e0.start + r.landed; }
    }
    G.edge = G.side === 'tail' ? b : a;
    const atEnd = over > 0.5;
    if (atEnd && !G.atEnd && G.ptype !== 'mouse' && navigator.vibrate) { try { navigator.vibrate(6); } catch (e) {} }
    G.atEnd = atEnd; G.band = atEnd ? 8 * (1 - Math.exp(-over / 24)) : 0;
    const short = G.side === 'tail' ? want <= a + ml + 1e-6 : want >= b - ml - 1e-6;
    G.pin = G.side === 'tail' ? (short ? -1 : want > G.edge + 1e-6 ? 1 : 0) : (short ? 1 : want < G.edge - 1e-6 ? -1 : 0);
    const bandL = G.side === 'tail' ? 0 : G.band, bandR = G.side === 'tail' ? G.band : 0;
    node.style.left = (origin() + a * p - bandL) + 'px'; node.style.width = Math.max(4, (b - a) * p + G.band) + 'px';
    if (L && L.beat && FM.beat && FM.trimClipEdge) FM.beat.draw(node, Object.assign({}, L, { start: a, duration: b - a, trimStart: FM.trimClipEdge(L, G.side, G.side === 'tail' ? b - e0.end : a - e0.start, Infinity).trimStart }), p);
    const grip = G.capEl;
    if (grip && G.out) grip.style.left = (G.side === 'tail' ? node.offsetLeft + node.offsetWidth : node.offsetLeft - GRIP_HIT) + 'px';
    else if (grip) grip.style.left = (G.side === 'tail' ? origin() + b * p + bandR - (GRIP_HIT - GRIP_CAP) : origin() + a * p - bandL - GRIP_CAP) + 'px';
    setLabel(atEnd ? ((W().tools || {}).footageEndTip || 'End of the footage') : (b - a).toFixed(1) + ' s', G.x, G.y);
  }
  function loop() { if (G && !G.raf) G.raf = requestAnimationFrame(tick); }
  function tick(ts) {
    if (!G) return;
    if (G.raf) cancelAnimationFrame(G.raf);
    G.raf = 0;
    if (G.phase !== 'drag') return;
    const stamped = typeof ts === 'number' && isFinite(ts);
    const dt = (stamped && G.lastTs != null) ? Math.max(0, Math.min(DT_MAX_MS, ts - G.lastTs)) : FRAME_MS;
    G.lastTs = stamped ? ts : null;
    G.touchAt = nowMs();
    render();
    const rect = scroller.getBoundingClientRect(), zone = Math.min(46, Math.max(12, Math.round(rect.width * 0.06)));
    let v = 0;
    if (G.x > rect.right - zone) v = Math.min(EDGE_MAX, ((G.x - (rect.right - zone)) / zone) * EDGE_MAX);
    else if (G.x < rect.left + zone) v = -Math.min(EDGE_MAX, (((rect.left + zone) - G.x) / zone) * EDGE_MAX);
    if (v !== 0 && ++G.scrollFrames <= SCROLL_FRAMES_MAX) {
      const pinned = (v > 0 && ((G.kind === 'move' && G.main && G.mode === 'reorder' && G.j >= R.main.length) || (G.kind === 'trim' && G.pin > 0)))
        || (v < 0 && G.kind === 'trim' && G.pin < 0);
      if (!pinned) {
        const step = v * dt / FRAME_MS;
        if (step > 0) {
          const far = Math.max(G.projDur0, G.start0 + G.dur0, R.trackEnd + G.dur0), limit = origin() + far * pps() + scroller.clientWidth;
          const need = Math.min(limit, scroller.scrollLeft + scroller.clientWidth + step + 120);
          if ((parseFloat(inner.style.width) || 0) < need) inner.style.width = need + 'px';
        }
        const before = scroller.scrollLeft;
        scroller.scrollLeft = Math.max(0, before + step);
        const moved = scroller.scrollLeft - before;
        if (moved) { G.edgeScrolled = true; G.x0 -= moved; lastProg = scroller.scrollLeft; render(); }
      }
    }
    G.raf = requestAnimationFrame(tick);
  }
  function onUp(e) {
    if (!G || e.pointerId !== G.pid) return;
    const g = G;
    if (g.phase === 'wait') { clearPreview(); teardown(); return; }
    if (g.kind === 'trim' && !g.out && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) <= SLOP) {
      const bar = barOf(g.id), at = bar && e.clientY > bar.getBoundingClientRect().bottom - 20 ? keyNear(bar, e.clientX) : null;
      if (at != null) { clearPreview(); teardown(); swallowUntil = nowMs() + 250; keyGo(at); return; }
    }
    if (g.kind === 'trim' && g.side === 'tail' && !g.main && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) <= SLOP) {
      const L0 = FM.layerById(FM.scene, g.id);
      if (L0 && R && (+L0.start || 0) + (+L0.duration || 0) > R.trackEnd + FM.spine.PAST) { clearPreview(); teardown(); swallowUntil = nowMs() + 250; FM.simpleTimeline.explainPast(g.id); return; }
    }
    G.x = e.clientX; G.y = e.clientY; render();
    const id = g.id;
    swallowUntil = nowMs() + 250;
    const out = { mode: g.mode, j: g.j, ns: g.ns, edge: g.edge, kind: g.kind, side: g.side, id: id, edgeScrolled: g.edgeScrolled, main: g.main, start0: g.start0, dur0: g.dur0, entryI: R.main.findIndex(x => x.id === id), t0: g.t0 };
    clearPreview(); teardown();
    commit(out);
  }
  function onCancel(e) { if (G && e.pointerId === G.pid) abort(null); }
  function commit(o) {
    const id = o.id, L = FM.layerById(FM.scene, id);
    const r = gateOf(id);
    if (hardGate(r)) { refreshNodes(); FM.spine.explain(r, id); return; }
    const R2 = FM.spine.read(FM.scene);
    if (!L || (o.kind === 'move' && !!R2.isMain(id) !== !!o.main) || (o.kind === 'trim' && ((+L.start || 0) !== o.start0 || (+L.duration || 0) !== o.dur0))) {
      refreshNodes(); FM.spine.say(((W().lines || {}).changedWhileDragging) || 'Clips changed while you were dragging · try again'); return;
    }
    let ran;
    FM.spine.dragAt = o.t0;
    try {
      if (o.kind === 'trim') ran = !R2.isMain(id) ? FM.spine.cmd.trimItem(id, o.side, o.edge) : (o.side === 'tail' ? FM.spine.cmd.trimTail(id, o.edge) : FM.spine.cmd.trimHead(id, o.edge));
      else if (o.mode === 'lift') ran = FM.spine.cmd.lift(id);
      else if (o.mode === 'drop') ran = FM.spine.cmd.intoRow(id);
      else if (o.main) { const i = R2.main.findIndex(x => x.id === id); if (o.j < 0 || o.j === i || o.j === i + 1) { refreshNodes(); return; } ran = FM.spine.cmd.moveTo(id, o.j); }
      else if (o.ns != null && Math.abs(o.ns - o.start0) > 1e-6) ran = FM.spine.cmd.moveItem(id, o.ns);
      else { refreshNodes(); return; }
    } finally { FM.spine.dragAt = null; }
    if (o.edgeScrolled && FM.scrubTime) { const t = Math.max(0, scroller.scrollLeft / pps()); FM.scrubTime(FM.snapFrame ? FM.snapFrame(t) : t); }
    return ran;
  }
  function abortGestures(pred) {
    if (!G) return false;
    if (typeof pred === 'function' && !pred(G.id)) return false;
    const id = G.id; return abort('gone', id);
  }
  function pinchDist() { const a = Array.from(touches.values()); return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
  function onTouchPtr(e) {
    if (e.pointerType !== 'touch') return;
    if (e.type === 'pointerdown') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { if (G) abort(null); pinch = { last: pinchDist() }; if (FM.playing && FM.pause) FM.pause(); }
    } else if (e.type === 'pointermove' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size >= 2) { const d = pinchDist(); if (pinch.last > 0 && d > 0) { const f = d / pinch.last; if (Math.abs(f - 1) > 0.002 && FM.timeline && FM.timeline.zoomBy) FM.timeline.zoomBy(f); } pinch.last = d; if (e.cancelable) e.preventDefault(); }
    } else if (e.type === 'pointerup' || e.type === 'pointercancel') {
      touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
    }
  }
  function drawGrips(byId, sel, xOf, p) {
    root.querySelectorAll('.sm-grip').forEach(g => g.remove());
    if (sel.size !== 1) return;
    const id = Array.from(sel)[0], me = R.main.find(x => !x.slot && x.id === id), L = byId.get(id), u = R.units[id];
    if (!L || L.type === 'group') return;
    if (!me && (!u || ['text', 'overlay', 'audio', 'effect'].indexOf(u.kind) < 0 || (L.sm && L.sm.twin) || L.type === 'camera')) return;
    if (hardGate(gateOf(id, !me))) return;
    const nx = me ? R.main[R.main.indexOf(me) + 1] : null, nb = nx && !nx.slot && (nx.start - me.end) * p < GRIP_CAP ? mainEl.querySelector('.sm-clip[data-id="' + nx.id + '"]') : null; if (nb) nb.classList.add('sm-trl');
    const node = me ? null : root.querySelector('.sm-item[data-id="' + id + '"]');
    if (!me && !node) return;
    const start = me ? me.start : (+L.start || 0), end = me ? me.end : start + (+L.duration || 0);
    const bar = me ? mainEl.querySelector('.sm-item[data-id="' + id + '"]') : node;
    const out = (bar ? bar.offsetWidth : (end - start) * p) < GRIP_HIT;
    const barL = bar ? bar.offsetLeft : xOf(start), barR = bar ? bar.offsetLeft + bar.offsetWidth : xOf(end);
    const host = me ? mainEl : node.parentNode;
    const md = FM.media && FM.media.get ? FM.media.get(id) : null, sd = (md && md.duration > 0 && isFinite(md.duration)) ? md.duration : Infinity;
    const fps = (FM.scene.project && FM.scene.project.fps) || 30;
    const ends = side => {
      if (!(sd < Infinity) || !FM.trimClipEdge) return false;
      try { const r = FM.trimClipEdge(L, side, side === 'tail' ? 1 / fps : -1 / fps, sd); return !(Math.abs(+r.landed || 0) >= 0.5 / fps); } catch (e) { return false; }
    };
    const endWords = (W().tools || {}).footageEnds || 'the footage ends here';
    [['head', out ? barL - GRIP_HIT : xOf(start) - GRIP_CAP, (W().tools || {}).trimStart || 'Trim the start'], ['tail', out ? barR : xOf(end) - (GRIP_HIT - GRIP_CAP), (W().tools || {}).trimEnd || 'Trim the end']].forEach(a => {
      const g = el('div', 'sm-grip sm-grip-' + a[0] + (out ? ' sm-grip-out' : '')); g.dataset.id = id; g.dataset.side = a[0]; g.style.left = a[1] + 'px'; g.style.width = GRIP_HIT + 'px';
      if (!me) { g.classList.add('sm-grip-item'); g.style.top = node.offsetTop + 'px'; g.style.height = node.offsetHeight + 'px'; }
      if (ends(a[0])) { g.classList.add('sm-grip-end'); a[2] = a[2] + ' · ' + endWords; }
      g.setAttribute('aria-label', a[2]); g.title = a[2]; g.setAttribute('role', 'button');
      g.addEventListener('pointerdown', onGripDown);
      host.appendChild(g);
    });
  }
  const barOf = id => root && id ? mainEl.querySelector('.sm-item[data-id="' + id + '"]') || root.querySelector('.sm-item[data-id="' + id + '"]') : null;
  function drawKeys() {
    const T = FM.simpleTools, id = T && T.keyItem ? T.keyItem() : '', L = id ? FM.layerById(FM.scene, id) : null, H = L && T.keyHolder() ? FM.layerById(FM.scene, T.keyHolder()) : null, bar = H ? barOf(id) : null;
    if (!bar) return;
    const p = pps(), s = +L.start || 0, e = s + (+L.duration || 0), half = FM._halfFrame(), t0 = FM.time || 0, ts = FM.spine.keyTimes(H).filter(t => t >= s - half && t <= e + half), lit = ts.findIndex(t => Math.abs(t - t0) < half);
    const seen = [p, s, e, lit].concat(ts).join(); if (bar._keys === seen) return; bar._keys = seen;
    bar.querySelectorAll(':scope > .sm-key').forEach(n => n.remove());
    const w = bar.offsetWidth, edge = bar.clientLeft;
    ts.forEach((t, i) => { const k = el('i', 'sm-key' + (i === lit ? ' on' : '')); k.setAttribute('aria-hidden', 'true'); k.dataset.t = t; k.style.left = Math.max(6, Math.min(w - 6, (t - s) * p)) - edge + 'px'; bar.appendChild(k); });
  }
  function keyNear(bar, x) {
    let best = null, d = 12.5;
    if (bar) bar.querySelectorAll(':scope > .sm-key').forEach(k => { const r = k.getBoundingClientRect(), q = Math.abs(r.left + r.width / 2 - x); if (q < d) { d = q; best = +k.dataset.t; } });
    return best;
  }
  const keyGo = t => { if (FM.playing && FM.pause) FM.pause(); if (FM.scrubTime) FM.scrubTime(t); };

  FM.simpleTimeline = {
    spent() { spentPress = true; },
    rebuild() {
      if (!ensureDom() || !FM.spine || !FM.scene) return;
      if (G && G.phase === 'drag') { if (nowMs() - G.touchAt > STALE_MS) abort(null); else { G.dirty = true; return; } }
      const scene = FM.scene, layers = scene.layers, byId = new Map(layers.map(l => [l.id, l]));
      R = FM.spine.read(scene);
      const p = pps(), X = origin(), dur = Math.max(0, scene.project.duration || 0);
      sizeStrip();
      const wait = waiting();
      buildRuler(X, p, wait ? Math.max(dur, (stripW - X - 24) / p) : dur);
      const sel = new Set(FM.selectionIds ? FM.selectionIds() : []);
      const xOf = t => X + t * p;
      secEl.textContent = '';
      fitSec();
      requestAnimationFrame(queueRefit);
      const stack = el('div', 'sm-secstack');
      SECTIONS.forEach(sec => {
        const lanes = R.lanes[sec] || [];
        if (!lanes.length) return;
        const box = el('div', 'sm-sec sm-sec-' + sec);
        box.dataset.sec = sec;
        const glyph = emInto(el('div', 'sm-glyph', GLYPH[sec]), sec);
        glyph.setAttribute('aria-hidden', 'true');
        glyph.title = ((W().sections || {})[sec]) || sec;
        box.appendChild(glyph);
        lanes.forEach(ids => {
          const lane = el('div', 'sm-lane');
          ids.forEach(id => {
            const l = byId.get(id); if (!l) return;
            const n = itemNode(l, R.units[id], xOf(l.start), (l.duration || 0) * p, 'sm-k-' + R.units[id].kind);
            if (sel.has(id)) n.classList.add('sel');
            lane.appendChild(n);
          });
          box.appendChild(lane);
        });
        stack.appendChild(box);
      });
      if (wait) { const box = el('div', 'sm-sec sm-wait-sec'); box.appendChild(waitRow('text', X, p)); stack.appendChild(box); }
      secEl.appendChild(stack);
      mainEl.textContent = '';
      const clips = R.main.filter(e => !e.slot);
      clips.forEach((e, i) => {
        const l = byId.get(e.id); if (!l) return;
        const u = R.units[e.id];
        const w = (e.end - e.start) * p;
        const n = itemNode(l, u, xOf(e.start), w, 'sm-clip');
        const clipC = (FM._clipColorOf ? FM._clipColorOf(l) : l.clipColor) || '#3a5a8c';
        n.style.background = clipC;
        const m = FM.media && FM.media.get(l.id);
        if (m && (m.width > 0)) { const c = stripFor(l, m, w, MAIN_H - 4); if (c) { c.style.width = w + 'px'; n.insertBefore(c, n.firstChild); } }
        const follow = (R.followers[e.id] || []).length;
        const no = R.clipNo && R.clipNo.get(e.id), own = no != null && String(no) !== String(i + 1) ? FM.spine.itemWord(l, R) : null;
        const aria = (W().a11y && W().a11y.clip) ? W().a11y.clip(i + 1, clips.length, e.end - e.start, follow, own) : ('Clip ' + (i + 1));
        n.setAttribute('aria-label', aria);
        if (sel.has(e.id)) n.classList.add('sel');
        if ((R.followers[e.id] || []).some(f => FM.spine.isTwinOf && FM.spine.isTwinOf(byId.get(f), l, R.eps))) { const b = el('span', 'sm-twinband'); b.setAttribute('aria-hidden', 'true'); n.appendChild(b); }
        mainEl.appendChild(n);
      });
      if (clips.length && FM.spine.muteMode) {
        const off = FM.spine.muteMode(), mw = (W().tools || {});
        const mb = el('button', 'sm-mute' + (off ? ' on' : '')); mb.type = 'button';
        const ic = (FM.simpleTools && FM.simpleTools.ICON) || {};
        mb.innerHTML = '<svg viewBox="0 0 24 24" class="sm-ico" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (off ? ic.mute : ic.volume) + '</svg>';
        const nm = off ? (mw.muteOff || 'Clip sound is off, tap to turn it on') : (mw.muteOn || 'Mute clip sound');
        mb.setAttribute('aria-label', nm); mb.title = nm; mb.setAttribute('aria-pressed', off ? 'true' : 'false'); mb.dataset.tool = 'muteClips';
        mb.style.left = Math.max(2, xOf(0) - 46) + 'px';
        mb.addEventListener('click', ev => { ev.stopPropagation(); if (FM.spine.cmd) FM.spine.cmd.muteClips(!FM.spine.muteMode()); });
        mainEl.appendChild(mb);
      }
      R.main.filter(e => e.slot).forEach(e => {
        const s = el('div', 'sm-slot'); s.style.left = xOf(e.start) + 'px'; s.style.width = ((e.end - e.start) * p) + 'px'; mainEl.appendChild(s);
      });
      (R.undecidedIds || []).forEach(id => {
        const l = byId.get(id); if (!l) return;
        mainEl.appendChild(itemNode(l, R.units[id], xOf(l.start), (l.duration || 0) * p, 'sm-clip sm-loading'));
      });
      R.main.forEach((e, i) => {
        const s = e.seam;
        if (!s || (s.kind !== 'gap' && s.kind !== 'overlap') || s.covered) return;
        const prev = i > 0 ? R.main[i - 1] : null;
        const cutT = s.kind === 'gap' ? ((prev ? prev.end : 0) + e.start) / 2 : e.start + s.amt / 2;
        const chip = el('button', 'sm-chip sm-chip-' + s.kind, s.amt.toFixed(1) + 's');
        if (s.kind === 'overlap') chip.insertAdjacentHTML('afterbegin', '<svg class="sm-chip-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.27 4.4 3.1 17a2 2 0 0 0 1.73 3h14.34a2 2 0 0 0 1.73-3L13.73 4.4a2 2 0 0 0-3.46 0z"/><path d="M12 9.5v4"/><circle fill="currentColor" stroke="none" cx="12" cy="16.9" r="1.05"/></svg>');
        chip.type = 'button';
        chip.style.left = xOf(cutT) + 'px';
        const words = W().a11y || {};
        const name = s.kind === 'gap' ? (words.gap ? words.gap(s.amt) : 'Gap') : (words.overlap ? words.overlap(s.amt) : 'Overlap');
        chip.setAttribute('aria-label', name); chip.title = name;
        chip.addEventListener('click', ev => { ev.stopPropagation(); if (FM.spine.cmd) FM.spine.cmd.closeSeam(e.id); });
        mainEl.appendChild(chip);
      });
      {
        const aw = W().a11y || {}, extras = !!(FM.spine.trExtras && FM.spine.trExtras());
        const MARK = '<svg viewBox="0 0 24 24" class="sm-trglyph" aria-hidden="true"><path d="M4.5 6.5h7.5l-3 11H4.5z" fill="currentColor"/><path d="M14.5 6.5h5v11h-8z" fill="currentColor" fill-opacity=".45"/></svg>';
        R.main.forEach((e, i) => {
          const l = byId.get(e.id), s = e.seam, prev = i > 0 ? R.main[i - 1] : null;
          if (e.slot || i < 1 || !l || !s) return;
          if (sel.has(e.id) || (prev && sel.has(prev.id))) return;
          let chip = null;
          if (s.kind === 'blend') {
            if (!extras) return;
            chip = el('button', 'sm-chip-tr sm-chip-tr-blend');
            chip.dataset.trBlend = e.id;
            chip.style.left = xOf(e.start + s.amt / 2) + 'px';
            const nm = aw.transitionBlend || 'Crossfade: turn into a transition';
            chip.setAttribute('aria-label', nm); chip.title = nm;
            chip.addEventListener('click', ev => { ev.stopPropagation(); FM.selectLayer(e.id); });
          } else if (FM.spine.joinInto && FM.spine.joinInto(R, e.id, byId)) {
            const tr = l.trIn || null;
            chip = el('button', 'sm-chip-tr' + (tr ? ' sm-chip-tr-on' : ''));
            chip.dataset.tr = e.id;
            chip.style.left = xOf(e.start) + 'px';
            const nm = aw.transition ? aw.transition(tr && tr.type, tr && tr.d) : 'Transition';
            chip.setAttribute('aria-label', nm); chip.title = nm;
            chip.addEventListener('click', ev => { ev.stopPropagation(); FM.selectLayer(e.id); if (FM.simpleTools && FM.simpleTools.openRow) FM.simpleTools.openRow('transition', e.id); });
          }
          if (!chip) return;
          const room = Math.floor(Math.min(prev ? (prev.end - prev.start) * p : 0, (e.end - e.start) * p) / 2), pw = Math.min(44, room);
          if (!(pw >= 24)) return;
          chip.style.width = chip.style.minWidth = pw + 'px';
          chip.type = 'button';
          const after = mainEl.querySelector('.sm-clip[data-id="' + e.id + '"]'); if (after) after.classList.add('sm-trl');
          const face = el('span', 'sm-trmark'); face.innerHTML = MARK;
          chip.appendChild(face);
          mainEl.appendChild(chip);
        });
      }
      const add = emInto(el('button', 'sm-add', '+'), 'plus');
      add.type = 'button';
      add.setAttribute('aria-label', (W().a11y || {}).add || 'Add clips to the end'); add.title = add.getAttribute('aria-label');
      add.style.left = (xOf(R.trackEnd) + 8) + 'px';
      add.addEventListener('click', ev => { ev.stopPropagation(); FM.simpleTimeline.pickFiles(); });
      mainEl.appendChild(wait ? waitRow('clips', X, p) : add);
      inner.querySelectorAll(':scope > .sm-endline').forEach(x => x.remove());
      if (R.trackEnd > 0 && (scene.project.duration || 0) - R.trackEnd > FM.spine.PAST) {
        const line = el('div', 'sm-endline'); line.setAttribute('aria-hidden', 'true');
        line.style.left = xOf(R.trackEnd) + 'px';
        inner.appendChild(line);
      }
      soundEl.textContent = '';
      if (wait) soundEl.appendChild(waitRow('sound', X, p));
      const sl = R.lanes.audio || [];
      (sl[0] || []).forEach(id => {
        const l = byId.get(id); if (!l) return;
        const n = itemNode(l, R.units[id], xOf(l.start), (l.duration || 0) * p, 'sm-snd');
        if (sel.has(id)) n.classList.add('sel');
        soundEl.appendChild(n);
        if (l.beat && FM.beat) FM.beat.draw(n, l, p);
      });
      if (sl.length > 1) {
        const more = el('div', 'sm-more', '+' + (sl.length - 1));
        more.title = (sl.length - 1) + ' more';
        const hidden = R.trackEnd > 0 ? sl.slice(1).reduce((a, x) => a.concat(x), []).find(id => { const x = byId.get(id); return x && (+x.start || 0) + (+x.duration || 0) > R.trackEnd + FM.spine.PAST; }) : null;
        if (hidden) {
          const say = () => FM.simpleTimeline.explainPast(hidden);
          more.classList.add('sm-more-past'); more.setAttribute('role', 'button'); more.tabIndex = 0; more.title = (sl.length - 1) + ' more: tap to hear what runs past the end';
          more.addEventListener('click', e => { e.stopPropagation(); say(); });
          more.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); say(); } });
        }
        soundEl.appendChild(more);
      }
      drawGrips(byId, sel, xOf, p);
      const first = root.querySelector('.sm-item.sel') || mainEl.querySelector('.sm-item');
      if (first) first.tabIndex = 0;
      const s = root.querySelector('#sm-sections .sm-item.sel');
      if (s) { const r = s.getBoundingClientRect(), b = secEl.getBoundingClientRect(); if (r.top < b.top || r.bottom > b.bottom) secEl.scrollTop += (r.top - b.top) - 4; }
      else secEl.scrollTop = secEl.scrollHeight;
      this.updatePlayhead();
      if (FM.simpleTools && FM.simpleTools.sync) FM.simpleTools.sync();
    },
    explainPast(id) {
      const L = W().lines || {}, R0 = R || FM.spine.read(FM.scene), l = FM.layerById(FM.scene, id);
      if (!l) return;
      const late = (+l.start || 0) + (+l.duration || 0) - R0.trackEnd;
      if (!(late > FM.spine.PAST)) return;
      const o = FM.spine.overrun(R0), sound = o.sounds.indexOf(l) >= 0, card = o.ends.indexOf(l) >= 0;
      let text = (sound ? L.songRuns : L.runsPast)(FM.spine.itemWord(l, R0), late);
      text += ' · ' + (card ? L.keptEnd : L.cutOnExport);
      sayLine(text, { wrap: true, buttons: o.pictures.indexOf(l) >= 0 ? [{ label: L.endWith || 'End with the video', fn: () => FM.spine.cmd.cutAtEnd(id) }] : [] });
    },
    keys() { drawKeys(); },
    updatePlayhead() {
      if (!scroller) return;
      if (FM.simpleTools && FM.simpleTools.timeMoved) FM.simpleTools.timeMoved();
      drawKeys();
      const target = Math.max(0, (FM.time || 0) * pps());
      if (userScrollAt && performance.now() - userScrollAt < 150) return;
      if (Math.abs(scroller.scrollLeft - target) > 0.5) scroller.scrollLeft = target;
      lastProg = scroller.scrollLeft;
    },
    pickFiles(given) {
      if (given && given.length) return FM.spine.cmd.append(Array.from(given));
      const inp = el('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'video/*,image/*,audio/*';
      inp.addEventListener('change', () => { const files = Array.from(inp.files || []); if (files.length) FM.spine.cmd.append(files); });
      inp.click();
    },
    xOf(t) { return origin() + t * pps(); },
    lineX: () => lineX(),
    itemsOf(id) {
      if (!inner || !R) return [];
      const nodes = Array.from(inner.querySelectorAll('.sm-item')), at = x => (x && nodes.find(n => n.dataset.id === x)) || null, unit = x => (R.unitOf && R.unitOf(x)) || x, by = x => FM.layerById(FM.scene, x);
      const uid = unit(id), l = by(uid), hit = at(uid); if (hit) return [hit];
      if (!l) return [];
      if (l.type === 'group') return nodes.filter(n => { for (let x = by(n.dataset.id), i = 0; x && x.parent && i < 64; x = by(x.parent), i++) if (x.parent === uid) return true; return false; });
      const clip = FM.spine.isTwinOf ? R.main.find(e => !e.slot && FM.spine.isTwinOf(l, by(e.id), R.eps)) : null, more = (R.lanes.audio || []).slice(1).some(lane => lane.indexOf(uid) >= 0) ? soundEl.querySelector('.sm-more') : null;
      const e = clip ? at(clip.id) : (l.karaokeOf && at(unit(l.karaokeOf))) || more; return e ? [e] : [];
    },
    host() {
      if (!ensureDom()) return null;
      return { simple: true, inner: inner, scroller: scroller, rows: secEl, rowsFrom: 0, headW: 0, get rulerH() { return rulerEl.offsetHeight; }, timeToX: t => this.xOf(t || 0),
        els: id => this.itemsOf(id), items: () => Array.from(inner.querySelectorAll('.sm-item, .sm-more')) };
    },
    redraw() { this.rebuild(); if (FM.timeline && FM.timeline.fireRebuilt) FM.timeline.fireRebuilt(true); },
    previewSpeed(id, sp) {
      if (!mainEl) return;
      const nodes = Array.from(mainEl.children), m = FM.media && FM.media.get(id), L = FM.layerById(FM.scene, id);
      nodes.forEach(n => { if (n.dataset.l0 != null) { n.style.left = n.dataset.l0; n.style.width = n.dataset.w0; delete n.dataset.l0; delete n.dataset.w0; } });
      const rate = v => { if (m && m.el) { try { m.el.playbackRate = Math.min(16, Math.max(0.0625, v || 1)); } catch (e) {} } };
      if (sp == null || !L || !R) { if (L) rate(FM.speedAt(L, FM.time)); return; }
      const d0 = +L.duration || 0, k = d0 > 0 ? Math.max(0.1, FM.heldSpan(L) / sp) / d0 : 1, dx = d0 * (k - 1) * pps();
      const hit = mainEl.querySelector('.sm-item[data-id="' + id + '"]'); if (!hit) return;
      const x0 = parseFloat(hit.style.left);
      nodes.forEach(n => {
        const l = parseFloat(n.style.left); if (!isFinite(l)) return;
        if (n === hit) { n.dataset.l0 = n.style.left; n.dataset.w0 = n.style.width; n.style.width = Math.max(4, parseFloat(n.style.width) * k) + 'px'; }
        else if (l > x0 + 1e-6 && !n.classList.contains('sm-mute')) { n.dataset.l0 = n.style.left; n.dataset.w0 = n.style.width; n.style.left = (l + dx) + 'px'; }
      });
      rate(sp);
    },
    read: () => R,
    abortGestures: abortGestures,
    gesture() { return G && G.phase === 'drag' ? { k: G.kind === 'trim' ? 'trim' : 'move', ids: [G.id] } : null; },
    _tick: tick, _g() { return G; },
    clearSay: clearSay,
    _say: sayLine
  };
  if (FM.spine && FM.spine._setSink) FM.spine._setSink(sayLine);
})(window.FM);
