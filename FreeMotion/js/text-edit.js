window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  const MIN_PREVIEW = 120;
  let bar = null, dock = null, panel = null, input = null, pop = null, popKind = '', popBtn = null, popBuild = null;
  let unwatch = null;
  let stageRO = null;
  let cueNav = null;
  let capsBox = null, capsList = null;
  let tx2 = false, sc3 = false, drawer = null, tx2Tab = 'font', tx2Body = null, tx2Col = false, kbSeen = 0;
  let smTitle = false, tabSimple = false, tabKept = 'looks', smBox = null;
  let one = null, keysAt = null, oneOut = null, oneParts = [], oneHold = null;
  let inPlace = null, inPlaceFocus = false;
  const DESKTOP_MQ = '(min-width: 701px)';
  function isDesktop() { return window.matchMedia(DESKTOP_MQ).matches; }
  const CARD_MIN = 320, CARD_MAX = 560, CARD_GAP = 12;
  let styleTarget = null, styleHost = null, sizing = false, sized = false, styleT = 0;
  function layer() {
    const id = active ? active.layerId : (styleHost && styleHost.isConnected ? styleTarget : null);
    return id ? FM.scene.layers.find(l => l.id === id) : null;
  }
  function isCapTrack(l) { return !!(FM.captions && FM.captions.isTrack(l)); }
  function cueList(l) { return (l && Array.isArray(l.captions)) ? l.captions : []; }
  function bindTo(cues, i) {
    active.cue = cues[i]; active.cueArr = cues; active.cueIndex = i; active.cueText = active.cue.text || ''; active.cueGone = false;
    return active.cue;
  }
  function nearestCopy(cues, same) {
    let best = -1;
    cues.forEach((c, i) => { if (same(c) && (best < 0 || Math.abs(i - active.cueIndex) < Math.abs(best - active.cueIndex))) best = i; });
    return best;
  }
  function activeCue() {
    if (!active || !active.cue || active.cueGone) return null;
    const cues = cueList(layer());
    const k = cues.indexOf(active.cue);
    if (k >= 0) { active.cueIndex = k; active.cueArr = cues; return active.cue; }
    const copy = cues === active.cueArr ? -1 : nearestCopy(cues, c => (c.text || '') === active.cueText);
    if (copy >= 0) return bindTo(cues, copy);
    active.cueGone = true;
    return null;
  }
  function writeField(l) {
    if (!active.cap || !isCapTrack(l)) { l.text = input.value; return; }
    const c = activeCue();
    if (c) { c.text = input.value; active.cueText = c.text; }
  }
  function bindCue(l, want) {
    if (!isCapTrack(l)) return;
    active.cap = true;
    let i = want ? cueList(l).indexOf(want) : -1;
    if (i < 0) i = FM.captions.indexAt(l, FM.time);
    if (i < 0) {
      i = FM.captions.addCue(l, Math.max(0, FM.captions.localTime(l, FM.time)), null, true);
      if (i >= 0) active.createdCue = true;
      else i = FM.captions.nearestIndex(l, FM.time);
    }
    bindTo(cueList(l), i);
  }
  function gotoCue(i) {
    const l = layer(); if (!l) return;
    const cues = cueList(l);
    if (!cues.length) return;
    const target = cues[Math.max(0, Math.min(cues.length - 1, i))];
    const n0 = cues.length;
    dropEmptyCreated();
    const cues2 = cueList(l);
    const dropped = cues2.length !== n0;
    if (!cues2.length) { updateCueNav(); return; }
    let k = cues2.indexOf(target);
    if (k < 0) k = Math.max(0, Math.min(cues2.length - 1, i));
    const c = bindTo(cues2, k);
    FM.timeline.seekCue(l, c);
    if (input) { input.value = c.text || ''; try { input.focus(); if (inPlace) { const e = input.value.length; input.setSelectionRange(e, e); } else input.select(); } catch (_) {} }
    if (dropped) cueListChanged(); else updateCueNav();
    if (one) oneWords();
    FM.requestRender();
  }
  function stepCue(d) {
    const here = activeCue() ? active.cueIndex : (active.cueIndex || 0) - (d > 0 ? 1 : 0);
    gotoCue(here + d);
  }
  function dropEmptyCreated() {
    if (!active || !active.createdCue) return;
    const l = layer(), c = activeCue();
    if (l && c && !(c.text || '').trim()) {
      const cues = cueList(l), k = cues.indexOf(c);
      if (k >= 0) { cues.splice(k, 1); active.cueGone = true; }
    }
    active.createdCue = false;
  }
  function cueListChanged() {
    updateCueNav();
    const l = layer(), box = (pop && popKind === 'extras') ? pop.querySelector('.cap-list') : null;
    if (box && l && FM.captionsEditor) FM.captionsEditor.mount(box, l);
    const box2 = tx2Body ? tx2Body.querySelector('.cap-list') : null;
    if (box2 && l && FM.captionsEditor) FM.captionsEditor.mount(box2, l);
    refreshCaps();
  }
  function mountCaps() {
    if (!active || !capsList || !panel || !panel.classList.contains('te-capdock')) return;
    const l = layer();
    if (l && FM.captionsEditor) FM.captionsEditor.mount(capsList, l);
  }
  function capsStale(l) {
    const cues = cueList(l), rows = capsList.querySelectorAll('.cap-row'), drawn = capsList._capDrawn;
    if (!drawn || drawn.layer !== l || rows.length !== cues.length || drawn.cues.length !== cues.length) return true;
    for (let i = 0; i < cues.length; i++) {
      if (drawn.cues[i] !== cues[i]) return true;
      const t = rows[i].querySelectorAll('.cap-time'), tx = rows[i].querySelector('.cap-text');
      if (t.length < 2 || +t[0].value !== +cues[i].start || +t[1].value !== +cues[i].end) return true;
      if (!tx || tx.textContent !== ((cues[i].text || '').trim() || 'Empty')) return true;
    }
    return false;
  }
  function refreshCaps() {
    if (!active || !capsList || !panel || !panel.classList.contains('te-capdock')) return;
    const l = layer();
    if (!l || capsList.contains(document.activeElement) || !capsStale(l)) return;
    mountCaps();
  }
  function syncCapRow() {
    if (!capsList || !active || !active.cap) return;
    const c = activeCue(), l = layer();
    if (!c || !l) return;
    const k = cueList(l).indexOf(c);
    const row = capsList.querySelectorAll('.cap-row')[k];
    const t = row && row.querySelector('.cap-text');
    if (!t) return;
    const s = (c.text || '').trim();
    t.textContent = s || 'Empty';
    t.classList.toggle('cap-empty', !s);
  }
  function updateCueNav() {
    if (inPlace) inPlace.redraw();
    if (!cueNav) return;
    const l = layer(), cues = cueList(l);
    const lbl = cueNav.querySelector('.te-cue-lbl');
    if (sc3) { sc3Sync(l, cues); return; }
    if (lbl) lbl.textContent = cues.length && activeCue() ? 'Cue ' + (active.cueIndex + 1) + ' / ' + cues.length : 'No cue';
    if (lbl && tx2 && cues.length && activeCue()) { const n = lbl.firstChild.splitText(4), w = elc('span', 'te-cue-w'); w.appendChild(lbl.firstChild); lbl.insertBefore(w, n); }
  }
  const FONTS = ['Inter, sans-serif', 'Helvetica, Arial, sans-serif', 'Georgia, serif', 'Times New Roman, serif', 'Courier New, monospace', 'Impact, sans-serif', 'Verdana, sans-serif', 'Trebuchet MS, sans-serif', 'Palatino, serif', 'Comic Sans MS, cursive'];
  function fontLabel(css) {
    const mine = (FM.fonts ? FM.fonts.list() : []).find(f => f.css === css);
    if (mine) return mine.name;
    return String(css || 'Inter').split(',')[0].trim();
  }

  const ALIGN_ICON = {
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h13"/></svg>',
    center: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M6 18h12"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M10 12h10M7 18h13"/></svg>',
  };

  function elc(tag, cls, html) { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function updateBarLabels() {
    if (!active && styleTarget) { styleChanged(); return; }
    const l = layer(); if (!l || !bar) return;
    const a = l.align || 'left';
    bar.querySelector('.te-align').innerHTML = ALIGN_ICON[a] || ALIGN_ICON.left;
    const fb = bar.querySelector('.te-font-lbl'); if (fb) fb.textContent = fontLabel(l.fontFamily);
    const sb = bar.querySelector('.te-size-lbl'); if (sb) sb.textContent = Math.round(l.fontSize || 96);
    const sw = bar.querySelector('.te-swatch'); if (sw && FM._fillGet) sw.style.background = FM._fillGet(l);
    if (tx2 || sc3) tx2Sync();
  }

  function cycleAlign() {
    const l = layer(); if (!l) return;
    const order = ['left', 'center', 'right'];
    l.align = order[(order.indexOf(l.align || 'left') + 1) % 3];
    FM.requestRender(); updateBarLabels();
  }
  function closePop() {
    const wasExtras = popKind === 'extras';
    if (pop && pop.parentElement) pop.parentElement.removeChild(pop); pop = null; popKind = ''; popBtn = null; popBuild = null; if (bar) bar.querySelectorAll('.te-btn.on').forEach(b => b.classList.remove('on')); reflowForPop();
    if (wasExtras) refreshCaps();
  }
  function reflowForPop() { if (active && bar && FM.screen && FM.screen.metrics) onViewport(); }
  function positionPop() {
    if (!pop) return;
    pop.style.height = '';
    if (isDesktop()) {
      if (!panel) return;
      const capDock = panel.classList.contains('te-capdock') && !!bar;
      pop.classList.toggle('te-pop-capdock', capDock);
      pop.style.overflowY = '';
      if (!capDock && popKind !== 'extras' && popKind !== 'font') pop.style.maxHeight = '';
      if (capDock) {
        const pr = panel.getBoundingClientRect(), top = Math.round(bar.getBoundingClientRect().bottom);
        const h = Math.max(60, Math.round(pr.bottom) - top);
        pop.style.bottom = 'auto';
        pop.style.left = Math.round(pr.left) + 'px';
        pop.style.width = Math.round(pr.width) + 'px';
        pop.style.top = top + 'px';
        pop.style.height = h + 'px';
        pop.style.maxHeight = h + 'px';
        pop.style.overflowY = 'auto';
        return;
      }
      const col = document.getElementById('inspector-panel');
      const cr = col && col.getBoundingClientRect();
      if (cr && cr.width >= 200 && cr.height >= 240) {
        const cardBottom = panel.classList.contains('te-docked')
          ? Math.round(panel.getBoundingClientRect().bottom + 8) : Math.round(cr.top + 8);
        pop.style.bottom = 'auto';
        pop.style.left = Math.round(cr.left + 8) + 'px';
        pop.style.width = Math.round(cr.width - 16) + 'px';
        pop.style.top = cardBottom + 'px';
        if (popKind === 'extras' || popKind === 'font') pop.style.maxHeight = Math.max(140, Math.round(cr.bottom - cardBottom - 8)) + 'px';
        return;
      }
      const r = panel.getBoundingClientRect();
      pop.style.left = Math.round(r.left) + 'px';
      pop.style.width = Math.round(r.width) + 'px';
      const cvEl = document.getElementById('preview');
      const cvr = cvEl && cvEl.getBoundingClientRect();
      const MIN_POP = 180;
      const clearAbove = Math.round((cvr && cvr.bottom > 0 ? Math.max(0, r.top - cvr.bottom) : r.top) - 2 * CARD_GAP);
      const roomBelow = Math.round(window.innerHeight - r.bottom - 2 * CARD_GAP);
      if (clearAbove < MIN_POP && roomBelow > clearAbove) {
        pop.style.bottom = 'auto';
        pop.style.top = Math.round(r.bottom + CARD_GAP) + 'px';
        if (popKind === 'extras' || popKind === 'font') pop.style.maxHeight = Math.max(140, roomBelow) + 'px';
        return;
      }
      pop.style.top = 'auto';
      pop.style.bottom = Math.round(window.innerHeight - r.top + 8) + 'px';
      if (popKind === 'extras' || popKind === 'font') pop.style.maxHeight = Math.max(140, clearAbove) + 'px';
      return;
    }
    if (!bar) return;
    const r = bar.getBoundingClientRect();
    let below = r.bottom;
    const dockEl = document.querySelector('.te-dock');
    if (dockEl) {
      const dr = dockEl.getBoundingClientRect();
      if (dr.height > 0 && dr.bottom > below) below = dr.bottom;
    }
    pop.style.top = (below + 6) + 'px';
    if (popKind === 'extras' || popKind === 'font') {
      const st = document.getElementById('stage');
      const sr = st && st.getBoundingClientRect();
      if (sr && sr.height > 0) {
        const top = below + 6;
        const m = (FM.screen && FM.screen.metrics) ? FM.screen.metrics() : null;
        const floor = Math.min(sr.bottom, m ? m.bottom : sr.bottom);
        const room = Math.round(floor - MIN_PREVIEW - top - 26);
        pop.style.maxHeight = Math.max(160, room) + 'px';
      }
    }
  }
  function popLift() {
    if (!pop || (popKind !== 'extras' && popKind !== 'font')) return 0;
    const ph = pop.offsetHeight;
    return ph > 0 ? Math.round(ph + 6) : 0;
  }
  function openPop(kind, build, btn) {
    if (popKind === kind) { closePop(); return; }
    closePop();
    pop = elc('div', 'te-pop te-pop-' + kind);
    build(pop);
    pop.addEventListener('pointerdown', e => {
      const t = e.target;
      if (t && t.closest && t.closest('input, select, textarea')) return;
      e.preventDefault();
    });
    document.body.appendChild(pop);
    popKind = kind; popBtn = btn || null; popBuild = build;
    if (btn) btn.classList.add('on');
    positionPop();
    reflowForPop();
    if (btn) {
      const br = btn.getBoundingClientRect(), pl = pop.getBoundingClientRect().left;
      if (br.width > 0) pop.style.setProperty('--te-pop-ox', Math.round(br.left + br.width / 2 - pl) + 'px');
    }
    pop.classList.toggle('te-pop-up', pop.style.top === 'auto');
    pop.classList.add('te-pop-in');
  }
  function rebuildPop() {
    if (!pop || !popBuild) return;
    if (pop.parentElement) pop.parentElement.removeChild(pop);
    pop = elc('div', 'te-pop te-pop-' + popKind);
    popBuild(pop);
    document.body.appendChild(pop);
    positionPop();
  }

  function buildFontRail(host) {
    const l = layer(); if (!l) return;
    const rail = elc('div', 'te-font-rail');
    const addCard = (css, name) => {
      const card = elc('button', 'te-font-card' + (css === l.fontFamily ? ' on' : ''));
      card.type = 'button';
      const abc = elc('span', 'te-font-abc'); abc.textContent = 'Abc'; abc.style.fontFamily = css;
      const nm = elc('span', 'te-font-name'); nm.textContent = name;
      card.append(abc, nm);
      card.addEventListener('click', () => { const ly = layer(); if (!ly) return; FM.textBox(ly, () => { ly.fontFamily = css; }); FM.requestRender(); updateBarLabels(); rail.querySelectorAll('.te-font-card.on').forEach(c => c.classList.remove('on')); card.classList.add('on'); });
      rail.appendChild(card);
    };
    const showSystem = !FM.settings || FM.settings.get('systemFonts') !== false;
    if (showSystem) FONTS.forEach(css => addCard(css, css.split(',')[0].trim()));
    (FM.fonts ? FM.fonts.list() : []).forEach(f => addCard(f.css, f.name));
    const imp = elc('button', 'te-font-card te-font-import', '<span class="te-font-abc">＋</span><span class="te-font-name">Import</span>');
    imp.type = 'button';
    imp.addEventListener('click', () => { if (!FM.fonts) return; FM.fonts.pick(rec => { const ly = layer(); if (!ly || !rec) return; FM.textBox(ly, () => { ly.fontFamily = rec.css; }); FM.requestRender(); updateBarLabels(); if (popKind === 'font') openPop('font', buildFontRail); }); });
    rail.appendChild(imp);
    host.appendChild(rail);
    requestAnimationFrame(() => { const on = rail.querySelector('.te-font-card.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); });
  }
  const SIZE_MIN = 8, SIZE_PX_PT = 4, SIZE_SLOP = 3;
  let sizeMost = 0;
  function sizeOf(l) { return Math.round(l.fontSize || 96); }
  function sizeShort() { const P = FM.scene && FM.scene.project, s = P ? Math.round(Math.min(P.width, P.height)) : 0; return s > 0 ? s : 1080; }
  function sizeEnds(l) { const v = sizeOf(l); sizeMost = Math.max(sizeMost, v); return [Math.min(SIZE_MIN, v), Math.max(SIZE_MIN, sizeShort(), sizeMost)]; }
  function sizePxPt() { return SIZE_PX_PT * 1080 / sizeShort(); }
  let boxWas = null;
  const boxPx = w => Math.ceil(w * 100) / 100;
  const boxFree = l => l.type === 'text' && !isCapTrack(l) && FM.fullEditor() && !(FM.curvedTextBox && FM.curvedTextBox(l, FM.time, FM.scene));
  const boxOurs = l => !(Number(l.wrapWidth) > 0) || l.wrapWidth === l.boxHeld;
  const boxNeeds = l => [l.text, String(l.text || '').split(/\s+/).join('\n')].map(s => FM.layerSize(Object.assign({}, l, { id: null, wrapWidth: 0, text: s })).w);
  function sizeHold(ly) {
    boxWas = null; if (!ly || !boxFree(ly)) return;
    if (boxOurs(ly) && !(ly.boxHeld > 0)) ly.boxHeld = boxPx(boxNeeds(ly)[0]);
    boxWas = { id: ly.id, h: FM.layerSize(ly).h };
  }
  function sizeKeep(ly) {
    const was = boxWas; boxWas = null; if (!was || !ly || ly.id !== was.id) return;
    if (boxOurs(ly)) ly.wrapWidth = boxNeeds(ly)[0] > ly.boxHeld ? ly.boxHeld : 0;
    const tr = ly.transform || {}, by = (FM.layerSize(ly).h - was.h) * (isFinite(+tr.anchorY) ? +tr.anchorY : 0.5); if (!by || !isFinite(by)) return;
    const M = FM._layerCTM(Object.assign({}, ly, { parent: null }), FM.time, { project: FM.scene.project, layers: [] });
    FM.shiftTransform(ly, 'x', FM.evalProp(tr.x, FM.time) + by * M.c, FM.time); FM.shiftTransform(ly, 'y', FM.evalProp(tr.y, FM.time) + by * M.d, FM.time);
  }
  FM.textBox = function (l, change, typed) {
    const held = l && l.boxHeld > 0 && boxFree(l) && boxOurs(l) ? l.boxHeld : 0, was = held ? boxNeeds(l) : null;
    change(); if (!was) return;
    const now = boxNeeds(l), sc = l.transform && l.transform.scale != null ? Math.abs(+FM.evalProp(l.transform.scale, FM.time)) || 1 : 1, room = FM.scene.project.width * 0.9 / sc;
    if (!(l.wrapWidth > 0)) l.boxHeld = boxPx(held * now[0] / was[0]);
    else if (typed && now[0] <= held) { l.wrapWidth = 0; l.boxHeld = boxPx(now[0]); }
    else if (typed || was[1] <= held) l.wrapWidth = l.boxHeld = boxPx(Math.max(held, Math.min(now[1], room)));
  };
  function sizeWrite(v) {
    const ly = layer(), n = Math.round(v);
    if (!ly || n === sizeOf(ly)) return;
    sizeHold(ly);
    ly.fontSize = n; sized = true; FM.requestRender(); updateBarLabels();
    sizeKeep(ly);
  }
  function sizeHand(el, o) {
    const M = FM._m6r.M6R;
    let d = null, ends = [SIZE_MIN, SIZE_MIN], far = 1;
    const gest = FM._scrubGesture(() => { const ly = layer(); return ly ? sizeOf(ly) : SIZE_MIN; }, v => { sizeWrite(v); if (o.wrote) o.wrote(); }, v => Math.max(ends[0], Math.min(ends[1], v)));
    const rest = () => { d = null; gest.end(); el.classList.remove('on'); const was = sizing && sized; sizing = false; sized = false; if (was && !active && styleTarget) styleChanged(); };
    const push = dx => !!layer() && gest.apply(o.dir * dx / o.px());
    const glide = o.flick ? FM._attachGlide(el, dx => push(dx * far), rest) : null;
    const stop = () => { if (glide) glide.cancelDrag(); rest(); };
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const other = e => !!(d && d.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== d.id && el.hasPointerCapture && el.hasPointerCapture(d.id));
    el.addEventListener('pointerdown', e => {
      if (other(e)) return;
      const ly = layer();
      if (!ly || (e.pointerType === 'mouse' && e.button !== 0)) { stop(); return; }
      ends = sizeEnds(ly);
      d = { id: e.pointerId, kind: e.pointerType, x: e.clientX, t: 0, v: 0, go: false };
      sizing = true; sized = false;
      gest.begin();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('on');
    });
    el.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { stop(); return; }
      const dx = e.clientX - d.x;
      if (!d.go && Math.abs(dx) < SIZE_SLOP) return;
      if (d.go) { const dt = Math.max(1, Math.min(100, e.timeStamp - d.t)); d.v += (Math.abs(dx) / dt - d.v) * (1 - Math.exp(-dt / M.tau)); }
      d.go = true; d.x = e.clientX; d.t = e.timeStamp;
      if (dx) push(dx * o.gain(d.v));
    });
    el.addEventListener('pointerup', e => {
      if (!d || e.pointerId !== d.id) return;
      if (!glide || !d.v || calm()) { stop(); return; }
      far = Math.min(M.glide.maxGain, o.gain(d.v)); d = null;
    });
    el.addEventListener('pointercancel', e => { if (d && e.pointerId === d.id) stop(); });
    return { stop: stop };
  }
  function buildSizePop(host) {
    if (!layer()) return;
    const row = elc('div', 'te-size-row'), grab = elc('div', 'te-size-grab');
    const slider = document.createElement('input');
    slider.type = 'range'; slider.step = '1';
    slider.className = 'te-size-slider';
    const val = elc('span', 'te-size-val');
    const show = () => {
      const ly = layer(); if (!ly) return;
      const r = sizeEnds(ly), v = String(sizeOf(ly));
      slider.min = String(r[0]); slider.max = String(r[1]); slider.value = v;
      val.textContent = v;
    };
    show();
    slider.addEventListener('input', () => sizeHold(layer()));
    slider.addEventListener('input', () => { const ly = layer(); if (!ly) return; ly.fontSize = parseInt(slider.value, 10) || 1; val.textContent = slider.value; FM.requestRender(); updateBarLabels(); });
    slider.addEventListener('input', () => sizeKeep(layer()));
    grab.addEventListener('pointerdown', e => { show(); if (e.pointerType === 'mouse') { try { slider.focus({ preventScroll: true }); } catch (_) {} } });
    sizeHand(grab, { dir: 1, px: () => Math.max(1, slider.clientWidth - 14) / Math.max(1, slider.max - slider.min), gain: v => Math.min(1, FM._m6r.gain(v)), wrote: show });
    grab.appendChild(slider);
    row.append(grab, val); host.appendChild(row);
  }

  function buildColorPop(host) {
    const l = layer(); if (!l) return;
    const wrap = elc('div', 'te-color-wrap');
    if (FM._colorField && FM._fillGet && FM._fillSet) {
      wrap.appendChild(FM._colorField(() => { const c = layer(); return c ? FM._fillGet(c) : '#ffffff'; }, v => { const c = layer(); if (c) FM._fillSet(c, v); }, { keep: () => { const c = layer(); return c ? FM._fillKeep(c) : null; }, show: updateBarLabels }));
      wrap.addEventListener('input', updateBarLabels);
      wrap.addEventListener('click', () => setTimeout(updateBarLabels, 0));
    }
    host.appendChild(wrap);
  }
  function buildExtrasPop(host) {
    const l = layer(); if (!l) return;
    if (!FM._textExtras) { host.appendChild(elc('div', 'te-extras-empty', 'No extra options')); return; }
    const inner = elc('div', 'te-extras-inner');
    FM._textExtras(l, inner, rebuildPop);
    host.appendChild(inner);
  }
  function dockRect() {
    const col = document.getElementById('inspector-panel');
    const cr = col && col.getBoundingClientRect();
    if (cr && cr.width >= 240 && cr.height >= 300) return cr;
    return null;
  }
  const CAPDOCK_MIN_W = 240, CAPDOCK_MIN_H = 120;
  function capDockRect(m) {
    const col = document.getElementById('inspector-panel');
    if (!active || !active.cap || !col) { document.body.classList.remove('te-cap-dock'); return null; }
    document.body.classList.add('te-cap-dock');
    const cr = tx2 ? tx2CardRest(col, col.getBoundingClientRect()) : col.getBoundingClientRect();
    if (cr.width >= CAPDOCK_MIN_W && cr.height >= CAPDOCK_MIN_H && cr.bottom <= m.bottom + 1 && cr.top >= m.top - 1) return cr;
    document.body.classList.remove('te-cap-dock');
    return null;
  }
  function leaveCapDock() {
    document.body.classList.remove('te-cap-dock');
    if (panel && panel.classList.contains('te-capdock')) {
      panel.classList.remove('te-capdock');
      panel.style.height = '';
    }
  }
  function becameTrack(l) {
    const typed = input ? input.value : '', cues = cueList(l);
    let c = typed.trim() ? cues.find(x => (x.text || '') === typed) : null;
    if (!c && FM.captions.indexAt(l, FM.time) < 0) c = cues[0];
    if (c) FM.timeline.seekCue(l, c);
    const aa = popKind === 'extras';
    const dr = tx2 && !!drawer;
    FM.textEdit.start(l.id);
    if (aa && active && active.cap && panel && bar && !panel.classList.contains('te-capdock')) {
      const b = bar.querySelector('.te-extras');
      if (b) openPop('extras', buildExtrasPop, b);
    }
    if (dr && tx2 && active && active.cap && !isDesktop()) tx2DrawerOpen('captions');
  }

  function layoutDesktop(m) {
    const stage = document.getElementById('stage');
    if (!panel || !stage) return;
    if (bar) bar.style.top = '';
    if (dock) { dock.style.bottom = ''; dock.style.top = ''; }
    if (drawer) tx2DropDrawer();
    if (inPlace) {
      leaveCapDock(); panel.classList.remove('te-docked');
      stage.style.paddingTop = ''; stage.style.paddingBottom = '';
      return;
    }
    if (tx2 && tx2LayoutCol()) return;
    const cd = capDockRect(m);
    if (cd) {
      const fresh = !panel.classList.contains('te-capdock');
      panel.classList.remove('te-docked');
      panel.classList.add('te-capdock');
      panel.style.left = Math.round(cd.left) + 'px';
      panel.style.top = Math.round(cd.top) + 'px';
      panel.style.width = Math.round(cd.width) + 'px';
      panel.style.height = Math.round(cd.height) + 'px';
      panel.style.bottom = 'auto';
      stage.style.paddingTop = '';
      stage.style.paddingBottom = '';
      if (fresh || (capsList && !capsList.firstChild)) mountCaps();
      return;
    }
    leaveCapDock();
    const dr = dockRect();
    panel.classList.toggle('te-docked', !!dr);
    if (dr) {
      panel.style.bottom = 'auto';
      panel.style.left = Math.round(dr.left + 8) + 'px';
      panel.style.width = Math.round(dr.width - 16) + 'px';
      panel.style.top = Math.round(dr.top + 8) + 'px';
      stage.style.paddingTop = '';
      stage.style.paddingBottom = '';
      return;
    }
    panel.style.top = '';
    const s = stage.getBoundingClientRect();
    const w = Math.round(Math.min(CARD_MAX, Math.max(CARD_MIN, s.width - 2 * CARD_GAP)));
    panel.style.width = w + 'px';
    panel.style.left = Math.round(s.left + (s.width - w) / 2) + 'px';
    const h = Math.round(panel.getBoundingClientRect().height);
    const roomy = s.height >= h + 2 * CARD_GAP + MIN_PREVIEW;
    const floor = roomy ? Math.min(s.bottom, m.bottom) : m.bottom;
    const bottom = Math.max(CARD_GAP, Math.round(m.layoutH - floor + CARD_GAP));
    panel.style.bottom = bottom + 'px';
    const cardTop = m.layoutH - bottom - h;
    const want = Math.max(0, Math.round(s.bottom - cardTop + CARD_GAP));
    stage.style.paddingTop = '';
    stage.style.paddingBottom = Math.min(want, Math.max(0, s.height - MIN_PREVIEW)) + 'px';
  }
  function onViewport() {
    const m = FM.screen.metrics();
    if (sc3 && isDesktop()) { commit(); return; }
    if (inPlace && !isDesktop()) { commit(); return; }
    if (one && !oneWanted(m)) oneOff();
    if (isDesktop()) {
      layoutDesktop(m);
      positionPop();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      return;
    }
    leaveCapDock();
    if (oneWanted(m)) {
      if (!one) oneBegin(null);
      oneLayout();
      clearTimeout(one.restT); one.restT = setTimeout(oneRest, 160);
      return;
    }
    if (tx2 || sc3) {
      tx2LayoutPhone(m);
      positionPop();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      return;
    }
    if (bar) bar.style.top = m.fixedTop + 'px';
    const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 0;
    if (dock) { dock.style.top = (m.fixedTop + barH) + 'px'; dock.style.bottom = 'auto'; }
    FM.screen.unscroll();
    const stage = document.getElementById('stage');
    const dockH = dock ? Math.round(dock.getBoundingClientRect().height) : 0;
    if (stage) {
      const r = stage.getBoundingClientRect();
      const topPad = Math.min(FM.screen.padTop(r, barH + dockH + popLift() + 12, m), Math.max(0, r.height - MIN_PREVIEW));
      const room = Math.max(0, r.height - topPad - MIN_PREVIEW);
      stage.style.paddingTop = topPad + 'px';
      stage.style.paddingBottom = Math.min(FM.screen.padBottom(r, 12, m), room) + 'px';
    }
    positionPop();
    if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
  }
  const CAP_SHORT = /^(?:etc|vs|approx|eg|ie|cf|nr|mr|mrs|ms|dr|st|jr|sr|prof|inc|ltd|dept|est|fig|tel|ave|rd)$/i;
  function sentenceStarts(s) {
    s = s.replace(/["'\u201c\u2018(\[\u00bf\u00a1]+$/, '');
    if (/^\s*$/.test(s) || /\n[^\S\n]*$/.test(s)) return true;
    const m = /(\S+)\s+$/.exec(s), w = m && m[1].replace(/["'\u201d\u2019)\]]+$/, '');
    if (!w) return false;
    if (/[!?]$/.test(w)) return true;
    if (!/[^.]\.$/.test(w)) return false;
    const said = w.slice(0, -1).replace(/^["'\u201c\u2018(\[]+/, '');
    if (/\d$/.test(said) || /^(?:[a-z]\.)+[a-z]$/i.test(said) || CAP_SHORT.test(said)) return false;
    return said.length > 1 || /^i$/i.test(said);
  }
  const WEB = /^(?:https?:|www\.|[^\s@]+@[^\s@]|[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|co|au|uk|nz|us|de|fr|tv|app|dev|info|edu|gov)(?![\w-]))/i;
  function speaksEnglish() { const n = typeof navigator !== 'undefined' && navigator.language; return !n || /^en\b/i.test(n); }
  FM.autoCapital = function (S, was, now, caret, how, before) {
    if (S.last !== was) { S.ours = []; S.kept = []; S.again = S.fresh = -1; }
    S.last = now;
    let a = 0, b = was.length, c = now.length;
    const d = c - b, at = caret == null ? -1 : d > 0 ? caret - d : caret;
    if (d && at >= 0 && was.slice(0, at) === now.slice(0, at) && was.slice(at + Math.max(0, -d)) === now.slice(at + Math.max(0, d))) { a = at; b = at + Math.max(0, -d); c = at + Math.max(0, d); }
    else {
      while (a < b && a < c && was[a] === now[a]) a++;
      while (b > a && c > a && was[b - 1] === now[c - 1]) { b--; c--; }
    }
    const by = c - b, shift = p => (p < a ? p : p >= b ? p + by : -1), lone = b - a === 1 && c - a === 1;
    const small = (p) => p < now.length && now[p] !== now[p].toUpperCase();
    if (lone && S.ours.indexOf(a) >= 0 && small(a)) { S.kept.push(a); S.ours = S.ours.filter(p => p !== a); return []; }
    const again = c === a && b - a === 1 && (S.fresh === a || S.kept.indexOf(a) >= 0) ? a : -1;
    const back = S.again === a && c - a === 1 && small(a);
    if (c > a) S.fresh = -1;
    S.ours = S.ours.map(shift).filter(p => p >= 0); S.kept = S.kept.map(shift).filter(p => p >= 0);
    S.again = again;
    if (back) { S.kept.push(a); return []; }
    const out = [], put = (p, ch) => { out.push([p, ch]); };
    if ((how === 'insertText' || how === 'insertLineBreak') && c - a === 1) {
      const ch = now[a], up = ch.toUpperCase();
      if (/\S/.test(ch)) {
        if (up !== ch && up.length === 1 && ch.toLowerCase() === ch && S.kept.indexOf(a) < 0 && sentenceStarts((before && !/[.!?]["'\u201d\u2019)]*\s*$/.test(before) && /\S/.test(before) ? 'x ' : '') + now.slice(0, a))) put(a, up);
      }
      const m = /[\s,!?;:'\u2019]/.test(ch) && speaksEnglish() && /(?:^|[\s"'\u201c\u2018(\[])(i)(\.?)$/.exec(now.slice(0, a));
      if (m && !(m[2] && /\S/.test(ch))) { const p = a - m[2].length - 1; if (S.kept.indexOf(p) < 0) put(p, 'I'); }
    }
    S.ours.slice().forEach(p => { if (WEB.test(/^\S*/.exec(now.slice(p))[0])) { out.push([p, now[p].toLowerCase()]); S.kept.push(p); S.ours = S.ours.filter(q => q !== p); } });
    out.forEach(o => { if (o[1] !== o[1].toLowerCase()) { S.ours.push(o[0]); S.fresh = o[0]; } S.last = S.last.slice(0, o[0]) + o[1] + S.last.slice(o[0] + 1); });
    return out;
  };
  FM.autoCapsOn = function (on) {
    if (on != null) { try { if (on) localStorage.removeItem('fm.autoCaps'); else localStorage.setItem('fm.autoCaps', 'off'); } catch (e) {} }
    try { return localStorage.getItem('fm.autoCaps') !== 'off'; } catch (e) { return true; }
  };
  let capS = { last: null, ours: [], kept: [], again: -1, fresh: -1 }, capWas = null, capBusy = false;
  function capBefore() { if (!capBusy && input) capWas = input.value; }
  function capTyped(e) {
    if (capBusy || !input || !e || e.isComposing || !(FM.fullEditor && FM.fullEditor())) return;
    const was = capWas == null ? (capS.last == null ? '' : capS.last) : capWas;
    capWas = null;
    if (!FM.autoCapsOn()) { capS.last = null; return; }
    const c = activeCue(), cues = c ? cueList(layer()) : [], i = c ? cues.indexOf(c) : -1;
    const todo = FM.autoCapital(capS, was, input.value, input.selectionStart, e.inputType, i > 0 ? cues[i - 1].text : '');
    if (!todo.length) return;
    capBusy = true;
    try {
      const s = input.selectionStart, n = input.selectionEnd;
      todo.forEach(o => {
        const want = input.value.slice(0, o[0]) + o[1] + input.value.slice(o[0] + 1);
        input.setSelectionRange(o[0], o[0] + 1);
        let done = false;
        try { done = document.execCommand('insertText', false, o[1]) && input.value === want; } catch (err) {}
        if (!done) input.value = want;
      });
      input.setSelectionRange(s, n);
    } finally { capBusy = false; }
  }

  function onInput(e) {
    if (capBusy) return;
    capTyped(e);
    const l = layer(); if (!l) return;
    FM.textBox(l, () => writeField(l), true);
    writeField(l); refit(l);
    if (one) oneWords();
    FM.keepLooks(l); wordTyped(l);
    syncCapRow();
    FM.requestRender();
  }
  function fitNewTitle(l) {
    const P = FM.scene && FM.scene.project;
    if (!P || !(P.width > 0) || !FM.layerSize || l.type !== 'text' || Array.isArray(l.captions)) return;
    const sc = (l.transform && typeof l.transform.scale === 'number' && l.transform.scale > 0) ? l.transform.scale : 1;
    const avail = P.width * 0.88;
    for (let i = 0; i < 4; i++) {
      const w = FM.layerSize(l).w * sc;
      if (!(w > avail)) return;
      l.fontSize = Math.max(12, Math.floor((l.fontSize || 96) * avail / w));
    }
  }
  function simpleFit(l) {
    const P = FM.scene.project, words = String(l.text || ''), full = FM.defaultTextSize(), col = Math.round(P.width * 0.9), tall = P.height * 0.9;
    const at = (size, wrap, text) => FM.layerSize(Object.assign({}, l, { id: null, text: text, fontSize: size, wrapWidth: wrap }));
    const fit = (text, room, size) => { for (let i = 0; i < 6; i++) { const w = at(size, 0, text).w; if (!(w > room)) break; size = Math.max(12, Math.floor(size * room / w)); } return size; };
    const row = fit(words, P.width * 0.88, full);
    if (row >= full * 0.6) return { size: row, wrap: 0 };
    let size = fit(words.split(/\s+/).join('\n'), col, Math.round(full * 0.6));
    for (let i = 0; i < 12 && size > 12; i++) { const h = at(size, col, words).h; if (!(h > tall)) break; size = Math.max(12, Math.min(size - 1, Math.floor(size * Math.sqrt(tall / h)))); }
    return { size: size, wrap: col };
  }
  const given = (l, f) => !!f && l.fontSize === f.size && (l.wrapWidth || 0) === f.wrap && !!l.transform && l.transform.scale === 1;
  function simplesFit(l) {
    const P = FM.scene && FM.scene.project;
    if (!(FM.editor && FM.editor.isSimple && FM.editor.isSimple()) || !P || !(P.width > 0) || !(P.height > 0) || !FM.layerSize || l.type !== 'text' || Array.isArray(l.captions)) return null;
    return simpleFit(l);
  }
  function refit(l) {
    if (!active || !active.fit) return;
    if (!given(l, active.fit)) { active.fit = null; return; }
    const f = active.fit = simpleFit(l);
    if (l.fontSize === f.size && (l.wrapWidth || 0) === f.wrap) return;
    l.fontSize = f.size; l.wrapWidth = f.wrap; updateBarLabels();
  }

  function commit() {
    const l = layer();
    if (l && input) writeField(l);
    dropEmptyCreated();
    if (l) refit(l);
    if (l && l._newSize) { const his = l.fontSize !== l._newSize || l.transform.scale !== 1; delete l._newSize; if (!his) fitNewTitle(l); }
    if (l && FM.captions && Array.isArray(l.captions)) FM.captions.normalize(l);
    if (FM.timeline && FM.timeline.rebuild && l && Array.isArray(l.captions)) FM.timeline.rebuild();
    else if (FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    teardown();
    FM.requestRender();
    if (FM.inspector) FM.inspector.refresh();
    if (FM.history) FM.history.commit();
  }

  function onDocDown(e) {
    if (!active) return;
    if (FM.eyedropper && FM.eyedropper.isActive && FM.eyedropper.isActive()) return;
    const t = e.target;
    if ((panel && panel.contains(t)) || (pop && pop.contains(t))) return;
    if (isDesktop()) {
      if (pop) closePop();
      setTimeout(() => { if (active && FM.scene.selectedId !== active.layerId) commit(); }, 0);
      return;
    }
    const wrap = document.getElementById('canvas-wrap');
    if (wrap && t && wrap.contains(t)) {
      if (pop) closePop();
      if (one) oneHand();
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (pop) { closePop(); return; }
    commit();
  }

  function teardown(again) {
    const o = again === true ? null : one, row = panel, field = input, was = o ? oneBox() : null;
    if (o) one = null;
    active = null;
    closePop();
    leaveCapDock();
    if (panel && panel.parentElement && !o) panel.parentElement.removeChild(panel);
    if (inPlace) {
      if (input && input.parentElement) input.parentElement.removeChild(input);
      inPlace = null; inPlaceFocus = false;
      document.body.classList.remove('te-inplace');
      document.removeEventListener('focusin', inPlaceFocusIn, true);
    }
    panel = null; bar = null; dock = null;
    input = null; cueNav = null; capsBox = null; capsList = null;
    tx2 = false; sc3 = false; drawer = null; tx2Body = null; tx2Col = false;
    if (smTitle) document.body.classList.remove('te-inplace');
    smTitle = false; smBox = null;
    document.body.classList.remove('te-txcol-open');
    if (stageRO) { stageRO.disconnect(); stageRO = null; }
    const stage = document.getElementById('stage');
    if (stage && !one) { stage.style.paddingTop = ''; stage.style.paddingBottom = ''; }
    document.body.classList.remove('text-editing');
    if (o) oneLeave(o, row, field, was);
    if (unwatch) { unwatch(); unwatch = null; }
    document.removeEventListener('pointerdown', onDocDown, true);
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
  }
  function tx2Mode(l) { return !!(FM._fullLook && FM._fullLook()) || (!!l && smMode(l)); }
  window.addEventListener('fm-look', () => { if (active && (tx2Mode(layer()) !== tx2 || sc3Mode(layer()) !== sc3)) commit(); });
  function sc3Mode(l) {
    return !tx2Mode() && !isDesktop() && isCapTrack(l) && smLookOn();
  }
  const sc3Time = t => { t = Math.round(Math.max(0, +t || 0) * 10) / 10; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  function sc3Sync(l, cues) {
    const c = activeCue(), at = c && l ? sc3Time((+l.start || 0) + (+c.start || 0)) : '';
    const lbl = cueNav && cueNav.querySelector('.te-cue-lbl'), rm = cueNav && cueNav.querySelector('.te-sc3-rm');
    if (lbl) lbl.textContent = at;
    if (rm) { rm.setAttribute('aria-label', 'Remove this line' + (at ? ', ' + at : '')); rm.disabled = !c || cues.length < 2; }
    if (input) {
      const last = !c || cues.indexOf(c) >= cues.length - 1;
      input.enterKeyHint = last ? 'done' : 'next';
      input.setAttribute('aria-label', at ? 'Line at ' + at : 'Line');
    }
  }
  function sc3Bar(extrasBtn, doneBtn) {
    bar.prepend(elc('span', 'te-sc3-sp'));
    extrasBtn.setAttribute('aria-label', 'Caption style');
    doneBtn.innerHTML = '<span class="te-done-in">' + TX2_ICO.check + '</span>';
    doneBtn.setAttribute('aria-label', 'Done');
  }
  function sc3Remove() {
    const l = layer(), c = activeCue();
    if (!l || !c) return;
    const cues = cueList(l), k = cues.indexOf(c);
    if (k < 0 || cues.length < 2) return;
    cues.splice(k, 1);
    active.createdCue = false;
    if (FM.history) FM.history.commit();
    gotoCue(Math.min(k, cues.length - 1));
    cueListChanged();
    FM.requestRender();
  }
  function sc3Dock() {
    if (!dock || !input || !cueNav) return;
    const fld = elc('div', 'te-fld');
    const lbl = cueNav.querySelector('.te-cue-lbl') || elc('span', 'te-cue-lbl');
    const add = cueNav.querySelector('.te-cue-add');
    lbl.classList.add('te-sc3-tm');
    fld.append(lbl, input);
    const rm = elc('button', 'te-cue-btn te-sc3-rm', TX2_ICO.x);
    rm.type = 'button'; rm.title = 'Remove this line';
    rm.addEventListener('click', sc3Remove);
    dock.textContent = '';
    dock.append(fld, rm);
    if (add) { add.innerHTML = TX2_ICO.add; add.title = 'Add a line here'; add.setAttribute('aria-label', 'Add a line here'); dock.appendChild(add); }
    cueNav = dock;
    const keep = e => {
      if (e.target === input) return;
      e.preventDefault();
      if (fld.contains(e.target)) { try { input.focus(); } catch (_) {} }
    };
    dock.addEventListener('pointerdown', keep);
    dock.addEventListener('mousedown', keep);
    oneField();
    input.rows = 1;
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      e.preventDefault();
      const l = layer(), cues = cueList(l), c = activeCue(), i = c ? cues.indexOf(c) : -1;
      if (i >= 0 && i < cues.length - 1) stepCue(1); else commit();
    });
    updateCueNav();
  }
  function inPlaceFocusIn(e) { if (inPlace) inPlaceFocus = e.target === input; }
  function inPlaceKey(e) {
    if (!inPlace || e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    e.preventDefault();
    const l = layer(), cues = cueList(l), c = activeCue(), i = c ? cues.indexOf(c) : -1;
    if (i >= 0 && i < cues.length - 1) stepCue(1); else commit();
  }
  function addLine() {
    const ly = layer(), cur = activeCue(); if (!ly) return;
    const i = cur ? FM.captions.addAfter(ly, cur) : FM.captions.addCue(ly, Math.max(0, FM.captions.localTime(ly, FM.time)), null, true);
    if (i < 0) { if (FM.toast) FM.toast(cur ? 'No room after this caption. Make it longer first.' : 'No room for a new caption at the playhead', 2600); return; }
    active.createdCue = false;
    gotoCue(i);
    cueListChanged();
  }
  const TX2_SW = ['#ffffff', '#000000', '#f2c14e', '#ff4b54', '#e2509a', '#5aa9ff', '#48c78e'];
  const TX2_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const TX2_ICO = {
    chev: TX2_SVG + ' class="te-chev" stroke-width="2"><path d="m7 10 5 5 5-5"/></svg>',
    check: TX2_SVG + ' stroke-width="2.2"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></svg>',
    prev: TX2_SVG + ' stroke-width="1.9"><path d="m14 6.5-5.5 5.5 5.5 5.5"/></svg>',
    next: TX2_SVG + ' stroke-width="1.9"><path d="m10 6.5 5.5 5.5-5.5 5.5"/></svg>',
    add: TX2_SVG + ' stroke-width="1.9"><path d="M12 5.5v13M5.5 12h13"/></svg>',
    x: TX2_SVG + ' stroke-width="1.9"><path d="M7 7l10 10M17 7 7 17"/></svg>'
  };
  function tx2Dress(colorBtn, alignBtn, fontBtn, sizeBtn, extrasBtn, doneBtn) {
    fontBtn.innerHTML = '<span class="te-font-lbl"></span>' + TX2_ICO.chev;
    sizeBtn.innerHTML = '<span class="te-size-lbl"></span><span class="te-size-unit">pt</span>' + TX2_ICO.chev;
    doneBtn.innerHTML = '<span class="te-done-in">' + TX2_ICO.check + '</span>';
    colorBtn.setAttribute('aria-label', 'Colour');
    alignBtn.setAttribute('aria-label', 'Alignment');
    extrasBtn.setAttribute('aria-label', 'Text options (style, spacing, animation)');
    doneBtn.setAttribute('aria-label', 'Done');
  }
  function tx2Head(l) {
    if (smTitle) return smHead();
    const h = elc('div', 'te-tx2-head');
    const n = elc('span', 'te-tx2-n');
    n.textContent = (l && l.name) || 'Text';
    const d = elc('button', 'te-tx2-done', '<span>' + TX2_ICO.check + 'Done</span>');
    d.type = 'button'; d.setAttribute('aria-label', 'Done');
    d.addEventListener('click', commit);
    h.append(elc('span', 'te-tx2-k', 'Text'), n, d);
    return h;
  }
  function tx2Dock() {
    if (!dock || !input) return;
    const fld = elc('div', 'te-fld');
    const lbl = cueNav ? cueNav.querySelector('.te-cue-lbl') : null;
    const b = cueNav ? cueNav.querySelectorAll('.te-cue-btn') : [];
    fld.appendChild(input);
    if (lbl) fld.appendChild(lbl);
    dock.textContent = '';
    if (b.length === 3) {
      [[b[0], TX2_ICO.prev, 'Previous cue'], [b[1], TX2_ICO.next, 'Next cue'], [b[2], TX2_ICO.add, 'New cue after this one']].forEach(x => { x[0].innerHTML = x[1]; x[0].setAttribute('aria-label', x[2]); });
      dock.append(b[0], fld, b[1], b[2]);
      cueNav = dock;
    } else dock.appendChild(fld);
    const keep = e => {
      if (e.target === input) return;
      e.preventDefault();
      if (fld.contains(e.target)) { try { input.focus(); } catch (_) {} }
    };
    dock.addEventListener('pointerdown', keep);
    dock.addEventListener('mousedown', keep);
    oneField();
  }
  function oneField() {
    input.addEventListener('focus', () => { oneExpect(); if (drawer) { tx2DropDrawer(); onViewport(); } else if (one) onViewport(); });
    input.addEventListener('blur', oneBlur);
  }
  function tx2DropDrawer() {
    if (!drawer) return;
    if (drawer.parentElement) drawer.parentElement.removeChild(drawer);
    drawer = null;
    if (!tx2Col) tx2Body = null;
    if (panel) panel.classList.remove('te-tx2-open');
    const aa = bar && bar.querySelector('.te-extras');
    if (aa) { aa.classList.remove('on'); aa.setAttribute('aria-expanded', 'false'); }
  }
  function tx2DrawerOpen(tab) {
    if (!(tx2 || sc3) || !panel || isDesktop()) return;
    if (tab) tx2Tab = tab;
    if (!drawer) {
      drawer = elc('div', 'te-tx2-drawer');
      drawer.setAttribute('role', 'group'); drawer.setAttribute('aria-label', 'Text options');
      drawer.addEventListener('pointerdown', e => {
        const t = e.target;
        if (t && t.closest && t.closest('input, select, textarea')) return;
        e.preventDefault();
      });
      panel.appendChild(drawer);
      drawer.addEventListener('focusin', oneDrawerField); drawer.addEventListener('focusout', oneDrawerField);
      tx2Body = drawer;
      word = wordField();
      tx2Build(drawer);
    }
    drawer.dataset.tab = tx2Tab;
    panel.classList.add('te-tx2-open');
    if (input && document.activeElement === input) input.blur();
    tx2Sync();
    onViewport();
    if (one) oneSeen();
  }
  function tx2DrawerClose() {
    tx2DropDrawer();
    if (input) { try { input.focus(); } catch (_) {} }
    onViewport();
  }
  function tx2Tap(kind) {
    if (!(tx2 || sc3) || !panel || isDesktop()) return false;
    if (pop) closePop();
    if (kind === 'extras') { if (drawer) tx2DrawerClose(); else tx2DrawerOpen(null); return true; }
    if (drawer && tx2Tab === 'font') { tx2DrawerClose(); return true; }
    tx2DrawerOpen('font');
    return true;
  }
  function tx2Show(tab) {
    tx2Tab = tab;
    if (!drawer) return;
    if (word && tab !== 'font') { word = null; tx2Rebuild(); }
    drawer.dataset.tab = tab;
    drawer.scrollTop = 0;
    tx2Sync();
    if (one) oneSeen();
  }
  function tx2Tabs() {
    const row = elc('div', 'te-tx2-tabs');
    row.setAttribute('role', 'tablist'); row.setAttribute('aria-label', 'Text options');
    (smTitle || sc3 ? [['looks', 'Looks']] : []).concat([['font', 'Font'], ['style', 'Style'], ['animate', 'Animate']], smTitle ? [] : [['captions', 'Captions']]).forEach(t => {
      const b = elc('button', 'te-tx2-tab', t[1]);
      b.type = 'button'; b.dataset.tab = t[0]; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => tx2Show(t[0]));
      row.appendChild(b);
    });
    return row;
  }
  function tx2Sec(tab, name) {
    const s = elc('div', 'te-tx2-sec');
    s.dataset.tx2Tab = tab;
    s.appendChild(elc('span', 'te-tx2-lbl', name));
    return s;
  }
  function tx2Build(host) {
    const l = layer(); if (!l || !host) return;
    const top = host.scrollTop, looks = smTitle || sc3, kept = looks ? host.querySelector(':scope > .te-sm-looks') : null;
    Array.from(host.childNodes).forEach(c => { if (c !== kept) c.remove(); });
    if (host === drawer) host.insertBefore(tx2Tabs(), kept);
    if (looks && !kept) host.appendChild(smLooks(l));
    const words = wordOn(l) ? wordRow(l) : null, tabs = host === drawer ? host.firstChild : null;
    if (words) host.insertBefore(words, tabs ? tabs.nextSibling : host.firstChild); else word = null;
    const box = FM._textBoxRows && !looks && !isCapTrack(l) ? FM._textBoxRows(l) : null; if (box) tx2Cards(box);
    if (box && tabs) {
      const b = elc('button', 'te-tx2-tab te-tx2-box', 'Box');
      b.type = 'button'; b.dataset.tab = 'box'; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => tx2Show('box'));
      tabs.insertBefore(b, tabs.querySelector('[data-tab="animate"]'));
    } else if (tx2Tab === 'box') tx2Tab = 'font';
    if (words && word) { if (tabs) tx2Tab = host.dataset.tab = 'font'; Array.from(host.childNodes).forEach(c => { if (c !== words && c !== tabs) c.remove(); }); host.appendChild(wordSec(l)); wordShow(words); host.scrollTop = top; tx2Sync(); return; }
    const font = tx2Sec('font', 'Font');
    tx2Faces(font);
    tx2SizeRow(font);
    tx2Colours(font);
    if (box) (tabs ? host.appendChild(tx2Sec('box', 'Box')) : font).appendChild(box);
    host.appendChild(font);
    if (FM._textExtras) {
      const tmp = document.createElement('div');
      FM._textExtras(l, tmp, tx2Rebuild);
      const sec = { style: tx2Sec('style', 'Style'), animate: tx2Sec('animate', 'Animate'), captions: tx2Sec('captions', 'Captions') };
      let tab = 'style';
      Array.from(tmp.children).forEach(ch => {
        if (tab === 'style' && ch.classList && ch.classList.contains('tx-side')) tab = 'animate';
        if (tab === 'style' && ch.querySelector && ch.querySelector('select option[value="fade-up"]')) tab = 'animate';
        if (/(^|\s)cap-/.test(String(ch.className || ''))) tab = 'captions';
        sec[tab].appendChild(ch);
      });
      tx2By(sec.animate);
      if (!smTitle) tx2Cards(sec.animate, true);
      if ((one && host === drawer) || smTitle) oneTiles(sec.animate);
      tx2Cards(sec.style); tx2Cards(sec.animate, !!one && host === drawer);
      host.append(sec.style, sec.animate); if (!smTitle) host.appendChild(sec.captions);
    }
    if (host === drawer) host.dataset.tab = tx2Tab;
    host.scrollTop = top;
    tx2Sync();
  }
  let word = null, wordT = 0;
  const WORD_LEAD = /^["'“”‘’«»‹›([{¿¡]+/, WORD_TAIL = /[.,;:!?…"'“”‘’«»‹›)\]}]+$/;
  const wordOn = l => !!(l && active && tx2 && !smTitle && !sc3 && !isCapTrack(l) && FM._wordRows && FM.fullEditor && FM.fullEditor());
  const wordKeyOf = w => (w ? w.a + ' ' + w.b : '');
  function wordList(s) {
    const out = [];
    for (const m of s.matchAll(/\S+/g)) {
      const w = m[0], lead = (WORD_LEAD.exec(w) || [''])[0].length, core = w.slice(lead).replace(WORD_TAIL, '');
      out.push(core ? { a: m.index + lead, b: m.index + lead + core.length } : { a: m.index, b: m.index + w.length });
    }
    return out;
  }
  function wordField() {
    if (!input || !active) return null;
    const s = input.value;
    let a = input.selectionStart, b = input.selectionEnd;
    while (a < b && /\s/.test(s[a])) a++;
    while (b > a && /\s/.test(s[b - 1])) b--;
    return b > a && s.slice(a, b) !== s.trim() ? { a: a, b: b, of: active } : null;
  }
  function wordRow(l) {
    const s = String(l.text || ''), list = wordList(s);
    if (word && (word.of !== active || word.b > s.length)) word = null;
    if (!s.trim() || (list.length < 2 && !word && !FM.wordLooks(l))) return null;
    const row = elc('div', 'te-words'), key = wordKeyOf(word);
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Which words');
    if (word && !list.some(w => wordKeyOf(w) === key)) list.unshift(word);
    [null].concat(list).forEach(w => {
      const b = elc('button', 'te-word'), on = wordKeyOf(w) === key, has = (k, whole) => FM.lookAt(l, w.a, w.b, k, whole);
      b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
      const t = elc('span', 'te-word-t'); t.textContent = w ? s.slice(w.a, w.b) : 'Whole text'; b.appendChild(t);
      if (w) {
        b.dataset.at = w.a + ' ' + w.b;
        if (has('bold', false) === true) t.style.fontWeight = '800';
        if (has('italic', false) === true) t.style.fontStyle = 'italic';
        if (has('underline', false) === true) t.style.textDecoration = 'underline';
        if (has('caps', false) === true) t.style.textTransform = 'uppercase';
        const c = has('color', null);
        if (c) { const dot = elc('i', 'te-word-dot'); dot.style.background = c; b.appendChild(dot); }
      }
      b.addEventListener('click', e => wordPick(w, e.detail > 0));
      row.appendChild(b);
    });
    return row;
  }
  function wordPick(w, hand) {
    clearTimeout(wordT);
    const old = tx2Body && tx2Body.querySelector(':scope > .te-words'), x = old ? old.scrollLeft : 0, held = !!old && old.contains(document.activeElement);
    word = w ? { a: w.a, b: w.b, of: active } : null;
    tx2Rebuild();
    const row = tx2Body && tx2Body.querySelector(':scope > .te-words');
    if (row) { row.scrollLeft = x; wordShow(row); if (held && !hand) { const on = row.querySelector('.te-word.on'); if (on) on.focus({ preventScroll: true }); } }
    if ((hand || document.activeElement === input) && input && isDesktop() && !drawer) { try { input.focus({ preventScroll: true }); const n = input.value.length; input.setSelectionRange(w ? w.a : n, w ? w.b : n); } catch (_) {} }
  }
  function wordShow(row) {
    requestAnimationFrame(() => {
      const on = row.querySelector('.te-word.on');
      if (!on || row.scrollWidth <= row.clientWidth + 1) return;
      const l = on.offsetLeft - row.offsetLeft, r = l + on.offsetWidth;
      if (l < row.scrollLeft) row.scrollLeft = Math.max(0, l - 24); else if (r > row.scrollLeft + row.clientWidth) row.scrollLeft = r - row.clientWidth + 24;
    });
  }
  function wordDraw() {
    const l = layer(), old = tx2Body && tx2Body.querySelector(':scope > .te-words');
    if (!l || !tx2Body) return;
    const row = wordOn(l) ? wordRow(l) : null;
    if (!row || !old) { if (row || old) tx2Rebuild(); return; }
    const x = old.scrollLeft;
    old.replaceWith(row); row.scrollLeft = x;
  }
  function wordTyped(l) {
    if (!tx2Body || !wordOn(l)) return;
    clearTimeout(wordT);
    wordT = setTimeout(wordFollow, 140, true);
  }
  function wordFollow(typed) {
    const l = layer(), was = wordKeyOf(word);
    if (!input || !tx2Body || !wordOn(l) || (document.activeElement !== input && !typed)) return;
    const w = wordField();
    if (wordKeyOf(w) !== was) { word = w; tx2Rebuild(); } else if (typed) wordDraw();
  }
  document.addEventListener('selectionchange', () => {
    if (!active || !input || drawer || !tx2Body || document.activeElement !== input) return;
    clearTimeout(wordT);
    wordT = setTimeout(wordFollow, 140, true);
  });
  function wordSec(l) {
    const at = word, sec = elc('div', 'te-word-sec tx-word'), R = FM._wordRows(l, at, () => { wordDraw(); sec._sync(); });
    sec._sync = () => {};
    if (!R) return sec;
    const get = () => FM.lookAt(l, at.a, at.b, 'color', null) || FM._fillGet(l) || '#ffffff', put = v => { R.put('color', v); FM.requestRender(); };
    const row = elc('div', 'te-tx2-sw'), swt = TX2_SW.map(c => {
      const b = elc('button', 'te-tx2-swt');
      b.type = 'button'; b.dataset.c = c; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Colour ' + c.toUpperCase());
      b.addEventListener('click', () => { put(c); R.step(); });
      row.appendChild(b);
      return b;
    });
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Colour');
    const hex = elc('button', 'te-tx2-hex');
    hex.type = 'button'; hex.setAttribute('aria-label', 'Colour value'); hex.setAttribute('aria-expanded', 'false');
    hex.addEventListener('click', () => {
      const open = sec.querySelector(':scope > .te-tx2-more');
      if (open) { open.remove(); hex.setAttribute('aria-expanded', 'false'); return; }
      const wrap = elc('div', 'te-tx2-more'), show = () => { sec._sync(); wordDraw(); };
      wrap.appendChild(FM._colorField(get, put, { keep: () => { const was = l.looks; return () => { if (was) l.looks = was; else delete l.looks; }; }, landed: show, show: show }));
      wrap.addEventListener('input', sec._sync);
      wrap.addEventListener('click', () => setTimeout(show, 0));
      row.after(wrap);
      hex.setAttribute('aria-expanded', 'true');
      if (wrap.scrollIntoView) wrap.scrollIntoView({ block: 'nearest' });
    });
    row.appendChild(hex);
    sec.append(R.style, R.size, elc('span', 'te-tx2-lbl', 'Colour'), row, R.off);
    sec._sync = () => {
      const c = String(get()).toLowerCase(), own = !!FM.lookAt(l, at.a, at.b, 'color', null);
      R.sync();
      swt.forEach(b => { const on = own && b.dataset.c === c; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
      hex.textContent = c.toUpperCase();
    };
    sec._sync();
    return sec;
  }
  function tx2Rebuild() { if (tx2Body && tx2Body.isConnected) tx2Build(tx2Body); else if (!active && styleHost && styleHost.isConnected) styleBuild(); }
  function styleBuild() {
    const host = styleHost, l = layer();
    if (!host || !l) return null;
    if (sizing && !active) { const was = sized; sizing = false; sized = false; if (was && FM.history) FM.history.commit(); }
    host.textContent = '';
    tx2Faces(host); tx2SizeRow(host); tx2Colours(host); if (isCapTrack(l)) tx2CapBg(host);
    host.querySelectorAll('.te-tx2-face[data-css] > .te-tx2-nm').forEach(n => { n.style.fontFamily = n.parentElement.dataset.css; });
    tx2Marks(host, l);
    return host.querySelector('.te-tx2-seg');
  }
  function styleChanged() {
    const l = layer();
    if (!l) return;
    tx2Marks(styleHost, l);
    if (sizing || (FM.colourTrying && FM.colourTrying())) return;
    clearTimeout(styleT);
    styleT = setTimeout(() => { styleT = 0; if (FM.history) FM.history.commit(); if (FM.simpleTools && FM.simpleTools.sync) FM.simpleTools.sync(); }, 300);
  }
  function tx2Cards(sec, two) {
    const rows = Array.from(sec.children).filter(ch => ch.classList && ch.classList.contains('prop-wrap') && ch.querySelector(':scope > .prop-row--scrub > .fx-scrub'));
    const lay = more => { const c = elc('div', 'te-tx2-dv3' + more); sec.insertBefore(c, rows[0]); rows.forEach(r => { r.classList.add('te-tx2-card'); c.appendChild(r); }); };
    if (two && (rows.length === 1 || rows.length > 3)) { lay(rows.length < 3 ? ' te-two' : ''); return; }
    if (rows.length !== 3 && !(two && rows.length === 2)) return;
    const g = elc('div', 'te-tx2-dv3' + (rows.length === 2 ? ' te-two' : ''));
    sec.insertBefore(g, rows[0]);
    rows.forEach(r => { r.classList.add('te-tx2-card'); g.appendChild(r); });
  }
  function tx2By(sec) {
    const opt = sec.querySelector('select option[value="word"]'), sel = opt && opt.parentNode;
    if (!sel || sel.tagName !== 'SELECT' || !sel.parentNode) return;
    const seg = elc('div', 'te-tx2-by');
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'By');
    Array.from(sel.options).forEach(o => {
      const b = elc('button', 'te-tx2-byb');
      b.type = 'button'; b.dataset.v = o.value; b.textContent = o.textContent; b.setAttribute('role', 'radio');
      b.addEventListener('click', () => {
        if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        tx2Sync();
      });
      seg.appendChild(b);
    });
    sel.classList.add('te-tx2-gone'); sel.setAttribute('aria-hidden', 'true'); sel.tabIndex = -1;
    sel.parentNode.classList.add('te-tx2-byrow');
    sel.parentNode.appendChild(seg);
    sel.parentNode._sync = () => {
      const l = layer(), side = FM._textSide, an = (l && l.textAnim) || {}; if (!l || !side || !side.out || side.id !== l.id) return;
      const now = FM.textLeaves(l) ? an.out.unit || 'char' : 'line'; Array.from(seg.children).forEach((b, i) => { b.dataset.v = sel.options[i].value === now ? an.unit || 'char' : ''; });
    };
  }
  function tx2CapBg(box) {
    const b = elc('button', 'te-tx2-cbg', '<span class="te-tx2-cbg-t">Caption background</span><span class="te-tx2-tg" aria-hidden="true"></span>');
    b.type = 'button'; b.setAttribute('role', 'switch');
    b.addEventListener('click', () => {
      const ly = layer(); if (!ly) return;
      ly.captionBg = !ly.captionBg;
      FM.requestRender();
      if (!active) { updateBarLabels(); return; }
      if (FM.history) FM.history.commit();
      tx2Sync();
    });
    box.appendChild(b);
  }
  function tx2Faces(sec) {
    const strip = elc('div', 'te-tx2-fonts');
    strip.setAttribute('role', 'radiogroup'); strip.setAttribute('aria-label', 'Font');
    const add = (css, name) => {
      const b = elc('button', 'te-tx2-face');
      b.type = 'button'; b.dataset.css = css; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name);
      const ab = elc('span', 'te-tx2-abc'); ab.textContent = 'Abc'; ab.style.fontFamily = css;
      const nm = elc('span', 'te-tx2-nm'); nm.textContent = name;
      b.append(ab, nm);
      b.addEventListener('click', () => { const ly = layer(); if (!ly) return; FM.textBox(ly, () => { ly.fontFamily = css; }); FM.requestRender(); updateBarLabels(); });
      strip.appendChild(b);
    };
    const showSystem = !FM.settings || FM.settings.get('systemFonts') !== false;
    if (showSystem) FONTS.forEach(css => add(css, css.split(',')[0].trim()));
    (FM.fonts ? FM.fonts.list() : []).forEach(f => add(f.css, f.name));
    const imp = elc('button', 'te-tx2-face te-tx2-imp', TX2_ICO.add + '<span class="te-tx2-nm">Import</span>');
    imp.type = 'button'; imp.setAttribute('aria-label', 'Import a font');
    imp.addEventListener('click', () => { if (!FM.fonts) return; FM.fonts.pick(rec => { const ly = layer(); if (!ly || !rec) return; FM.textBox(ly, () => { ly.fontFamily = rec.css; }); FM.requestRender(); updateBarLabels(); tx2Rebuild(); }); });
    strip.appendChild(imp);
    sec.appendChild(strip);
    requestAnimationFrame(() => {
      const on = strip.querySelector('.te-tx2-face.on');
      if (on && strip.scrollWidth > strip.clientWidth + 1) strip.scrollLeft = Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2);
    });
  }
  function tx2SizeRow(sec) {
    const row = elc('div', 'te-tx2-r2');
    const dv = elc('div', 'te-tx2-dv', '<span class="te-tx2-dl">Size</span><span class="te-tx2-dn"><b></b><small>pt</small></span><span class="te-tx2-rl"></span><i class="te-tx2-dm"></i>');
    dv.tabIndex = 0;
    dv.setAttribute('role', 'slider'); dv.setAttribute('aria-label', 'Size');
    const hand = sizeHand(dv, { dir: -1, px: sizePxPt, gain: v => Math.max(1, FM._m6r.gain(v)), flick: true });
    const num = dv.querySelector('.te-tx2-dn > b'), dn = dv.querySelector('.te-tx2-dn');
    let typedFrom = null, downX = 0, downKind = '';
    const typeEnd = keep => {
      if (typedFrom == null || !num) return;
      const was = typedFrom, raw = num.textContent;
      typedFrom = null;
      num.contentEditable = 'false'; num.removeAttribute('role'); num.removeAttribute('aria-label'); num.removeAttribute('inputmode');
      const ly = layer();
      if (ly) {
        const n = parseFloat(String(raw).replace(',', '.')), r = sizeEnds(ly);
        sizeWrite(keep && isFinite(n) ? Math.max(r[0], Math.min(r[1], n)) : was);
      }
      num.textContent = String(ly ? sizeOf(ly) : was);
      const ae = document.activeElement;
      if (!ae || ae === document.body || ae === num) { try { dv.focus({ preventScroll: true }); } catch (_) {} }
    };
    const typeStart = () => {
      const ly = layer(); if (!ly || !num || typedFrom != null) return;
      hand.stop();
      typedFrom = sizeOf(ly);
      num.textContent = String(typedFrom);
      num.contentEditable = 'true'; num.setAttribute('role', 'textbox'); num.setAttribute('aria-label', 'Size in points'); num.setAttribute('inputmode', 'decimal');
      num.focus();
      const rg = document.createRange(); rg.selectNodeContents(num); const s = window.getSelection(); s.removeAllRanges(); s.addRange(rg);
    };
    if (num) {
      num.addEventListener('pointerdown', e => { if (typedFrom != null) e.stopPropagation(); });
      num.addEventListener('blur', () => typeEnd(true));
      num.addEventListener('keydown', e => {
        if (typedFrom == null) return;
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); typeEnd(true); }
        else if (e.key === 'Escape') { e.preventDefault(); typeEnd(false); }
      });
    }
    dv.addEventListener('pointerdown', e => { downX = e.clientX; downKind = e.pointerType; });
    dv.addEventListener('click', e => {
      if (typedFrom != null || !dn || downKind === 'touch' || Math.abs(e.clientX - downX) >= SIZE_SLOP) return;
      const r = dn.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) typeStart();
    });
    dv.addEventListener('keydown', e => {
      const ly = layer(); if (!ly) return;
      if (e.key === 'Enter' && e.target === dv) { e.preventDefault(); e.stopPropagation(); typeStart(); return; }
      const d = (e.key === 'ArrowRight' || e.key === 'ArrowUp') ? 1 : (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ? -1 : 0;
      const pg = e.key === 'PageUp' ? 10 : e.key === 'PageDown' ? -10 : 0, end = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : -1;
      if (!d && !pg && end < 0) return;
      e.preventDefault(); e.stopPropagation();
      hand.stop();
      const r = sizeEnds(ly);
      sizeWrite(end >= 0 ? r[end] : Math.max(r[0], Math.min(r[1], sizeOf(ly) + (pg || d * (e.shiftKey ? 10 : 1)))));
    });
    const seg = elc('div', 'te-tx2-seg');
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Alignment');
    [['left', 'Align left'], ['center', 'Align centre'], ['right', 'Align right']].forEach(a => {
      const b = elc('button', '', ALIGN_ICON[a[0]]);
      b.type = 'button'; b.dataset.align = a[0]; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', a[1]);
      b.addEventListener('click', () => {
        const ly = layer(); if (!ly) return; ly.align = a[0];
        seg.querySelectorAll(':scope > button').forEach(x => { const on = x.dataset.align === a[0]; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        FM.requestRender(); updateBarLabels();
      });
      seg.appendChild(b);
    });
    row.append(dv, seg);
    sec.appendChild(row);
  }
  const tx2Grad = l => (!!FM.fillModeOf && FM.fillModeOf(l) === 'gradient') || (l.effects || []).some(e => e && e.type === 'gradientoverlay' && e.enabled !== false);
  const tx2Bare = l => FM.tfx2.rest(l, !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple()));
  function tx2Set(l, c) { FM._fillSet(l, c); tx2Bare(l); }
  function tx2Keep() {
    const l = layer(); if (!l) return null;
    const was = JSON.stringify(l.color), back = tx2Bare(l);
    return () => { if (layer() !== l) return; if (was === undefined) delete l.color; else l.color = JSON.parse(was); back(); };
  }
  function tx2Colours(sec) {
    sec.appendChild(elc('span', 'te-tx2-lbl', 'Colour'));
    const row = elc('div', 'te-tx2-sw');
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Colour');
    TX2_SW.forEach(c => {
      const b = elc('button', 'te-tx2-swt');
      b.type = 'button'; b.dataset.c = c; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Colour ' + c.toUpperCase());
      b.addEventListener('click', () => { const ly = layer(); if (!ly || !FM._fillSet) return; tx2Set(ly, c); FM.requestRender(); updateBarLabels(); });
      row.appendChild(b);
    });
    const hex = elc('button', 'te-tx2-hex');
    hex.type = 'button'; hex.setAttribute('aria-label', 'Colour value'); hex.setAttribute('aria-expanded', 'false');
    hex.addEventListener('click', () => {
      const open = sec.querySelector(':scope > .te-tx2-more');
      if (open) { open.remove(); hex.setAttribute('aria-expanded', 'false'); return; }
      if (!FM._colorField || !FM._fillGet || !FM._fillSet) return;
      const wrap = elc('div', 'te-tx2-more');
      wrap.appendChild(FM._colorField(() => { const c = layer(); return c ? FM._fillGet(c) : '#ffffff'; }, v => { const c = layer(); if (c) tx2Set(c, v); }, { keep: tx2Keep, landed: updateBarLabels, show: updateBarLabels }));
      wrap.addEventListener('input', updateBarLabels);
      wrap.addEventListener('click', () => setTimeout(updateBarLabels, 0));
      sec.appendChild(wrap);
      hex.setAttribute('aria-expanded', 'true');
      if (wrap.scrollIntoView) wrap.scrollIntoView({ block: 'nearest' });
    });
    row.appendChild(hex);
    sec.appendChild(row);
  }
  function tx2Sync() {
    const l = layer(); if (!l) return;
    if (bar) {
      const fb = bar.querySelector('.te-font'), sb = bar.querySelector('.te-size'), aa = bar.querySelector('.te-extras');
      if (fb) fb.setAttribute('aria-label', 'Font: ' + fontLabel(l.fontFamily));
      if (sb) sb.setAttribute('aria-label', 'Size: ' + Math.round(l.fontSize || 96) + ' pt');
      if (aa) { aa.classList.toggle('on', !!drawer); aa.setAttribute('aria-expanded', String(!!drawer)); }
    }
    const cb = panel && panel.querySelector('.te-tx2-cbg');
    if (cb) cb.setAttribute('aria-checked', String(!!l.captionBg));
    const host = tx2Body; if (!host) return;
    host.querySelectorAll('.tx-box, .te-word-sec, .te-tx2-byrow').forEach(r => r._sync());
    tx2Marks(host, l);
  }
  function tx2Marks(host, l) {
    const unit = (l.textAnim && l.textAnim.unit) || 'char';
    host.querySelectorAll('.te-tx2-byb').forEach(b => { const on = b.dataset.v === unit; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const fam = l.fontFamily || FONTS[0];
    host.querySelectorAll('.te-tx2-face[data-css]').forEach(b => { const on = b.dataset.css === fam; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const v = sizeOf(l), r = sizeEnds(l), dv = host.querySelector('.te-tx2-dv');
    if (dv) {
      const n = dv.querySelector('.te-tx2-dn > b'); if (n && n.contentEditable !== 'true') n.textContent = String(v);
      dv.setAttribute('aria-valuemin', String(r[0])); dv.setAttribute('aria-valuemax', String(r[1]));
      dv.setAttribute('aria-valuenow', String(v)); dv.setAttribute('aria-valuetext', v + ' pt');
      dv.style.setProperty('--ro', ((((-v * sizePxPt()) % 35) + 35) % 35) + 'px');
    }
    const a = l.align || 'left';
    host.querySelectorAll('.te-tx2-seg > button').forEach(b => { const on = b.dataset.align === a; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const cbg = host.querySelector('.te-tx2-cbg'); if (cbg) cbg.setAttribute('aria-checked', String(!!l.captionBg));
    let f = FM._fillGet && !tx2Grad(l) ? String(FM._fillGet(l) || '').trim().toLowerCase() : '';
    if (/^#[0-9a-f]{3}$/.test(f)) f = '#' + f[1] + f[1] + f[2] + f[2] + f[3] + f[3];
    const hx = /^#[0-9a-f]{6}$/.test(f) ? f : '';
    host.querySelectorAll('.te-tx2-swt').forEach(b => { const on = !!hx && b.dataset.c === hx; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const hb = host.querySelector('.te-tx2-hex'); if (hb) hb.textContent = hx ? hx.toUpperCase() : '#';
    host.querySelectorAll('.te-tx2-tab').forEach(b => { const on = b.dataset.tab === tx2Tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    const looks = host.querySelectorAll('.te-sm-looks [data-look]'), worn = looks.length ? smWorn(l) : '';
    looks.forEach(b => { const on = b.dataset.look === worn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  function tx2LayoutPhone(m) {
    if (!panel) return;
    if (tx2Col) tx2ColSet(false);
    const onKeys = FM.textEdit.tx2DockOnKeys !== false && m.has;
    panel.classList.toggle('te-tx2-top', !onKeys);
    if (!drawer && m.fixedBottom > 150) kbSeen = Math.round(m.fixedBottom);
    const dh = drawer ? Math.round(kbSeen > 150 ? kbSeen : Math.min(291, Math.max(220, m.layoutH * 0.345))) : 0;
    if (drawer) drawer.style.height = dh + 'px';
    const inDrawer = !!drawer && drawer.contains(document.activeElement);
    const foot = (drawer && !inDrawer) ? m.layoutH : m.bottom;
    panel.classList.toggle('te-tx2-foot', onKeys && !drawer && m.fixedBottom < 40);
    panel.style.left = ''; panel.style.width = ''; panel.style.height = ''; panel.style.bottom = 'auto';
    let above = 0, below = 0;
    if (onKeys) {
      below = Math.round(panel.getBoundingClientRect().height);
      panel.style.top = Math.round(foot - below) + 'px';
    } else {
      panel.style.top = Math.round(m.top) + 'px';
      if (drawer) { drawer.style.top = Math.round(foot - dh) + 'px'; below = dh; }
      above = Math.round(panel.getBoundingClientRect().height);
    }
    FM.screen.unscroll();
    const stage = document.getElementById('stage');
    if (stage) {
      const r = stage.getBoundingClientRect();
      const topPad = Math.min(FM.screen.padTop(r, above + 12, m), Math.max(0, r.height - MIN_PREVIEW));
      const room = Math.max(0, r.height - topPad - MIN_PREVIEW);
      stage.style.paddingTop = topPad + 'px';
      stage.style.paddingBottom = Math.min(Math.max(0, Math.round(r.bottom - (foot - below - 12))), room) + 'px';
    }
  }
  function tx2CardUp() { return !!(FM.inspector && FM.inspector._full && FM.inspector._full.on && FM.inspector._full.on()); }
  function tx2CardRest(col, r) {
    const a = col.getAnimations ? col.getAnimations().find(x => x.id === 'insp-full-panel' && x.playState !== 'finished' && x.playState !== 'idle') : null;
    let top = NaN;
    try { if (a) top = parseFloat(a.effect.getKeyframes().slice(-1)[0].top); } catch (e) {}
    return top >= 0 ? { left: r.left, right: r.right, top: top, bottom: r.bottom, width: r.width, height: r.bottom - top } : r;
  }
  function tx2ColWanted() {
    if (smTitle) return !!(smBox = active && isDesktop() ? smPage() : null);
    return !!(tx2 && active && !active.cap && isDesktop() && tx2CardUp() && !document.body.classList.contains('n-aic-left'));
  }
  function tx2LayoutCol() {
    const want = tx2ColWanted();
    if (smTitle && tx2Col && !want) { commit(); return true; }
    if (want !== tx2Col) tx2ColSet(want);
    if (!want) return false;
    leaveCapDock();
    panel.classList.remove('te-docked');
    panel.style.left = ''; panel.style.top = ''; panel.style.width = ''; panel.style.height = ''; panel.style.bottom = '';
    const stage = document.getElementById('stage');
    if (stage) { stage.style.paddingTop = ''; stage.style.paddingBottom = ''; }
    if (smBox) smPlace();
    return true;
  }
  function tx2ColSet(on) {
    tx2Col = on;
    if (!panel) return;
    panel.classList.toggle('te-txcol', on); panel.classList.toggle('te-smcol', on && smTitle);
    document.body.classList.toggle('te-txcol-open', on);
    if (!on && smTitle) document.body.classList.remove('te-inplace');
    const old = panel.querySelector(':scope > .te-tx2-col');
    if (old) old.remove();
    if (on) {
      tx2DropDrawer();
      const col = elc('div', 'te-tx2-col');
      col.setAttribute('role', 'group'); col.setAttribute('aria-label', 'Text options');
      panel.appendChild(col);
      tx2Body = col;
      tx2Build(col);
      if (smTitle) ['click', 'change', 'keyup', 'pointerup'].forEach(k => col.addEventListener(k, () => setTimeout(tx2Sync, 0)));
    } else if (!drawer) tx2Body = null;
  }
  const ONE_H = 61, ONE_GAP = 4, ONE_LOW = 132, ONE_MS = 250, ONE_EASE = 'cubic-bezier(.38, .7, .125, 1)';
  const takesKeys = n => !!n && (!!n.isContentEditable || n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && !/^(range|color|checkbox|radio|file|button|submit|reset|image)$/.test(n.type)));
  const oneCalm = () => document.hidden || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const oneBox = () => FM.fxB4r.picBox();
  function oneWanted(m) { return !!(active && (tx2 || sc3) && panel && m.has && FM.textEdit.tx2DockOnKeys !== false && !isDesktop()); }
  function oneBegin(from) {
    const o = one = { w: 0, full: 0, keys: 0, up: false, foot: 0, kb: 0, wait: 0, waitT: 0, restT: 0, noKeys: false, P: 0, fresh: true, line: null, top: 0, rise: null, slide: null, hand: false, touch: -1e5 };
    document.body.classList.add('te-over');
    if (tx2Col) tx2ColSet(false);
    if (pop) { pop.remove(); pop = popBtn = popBuild = null; popKind = ''; bar.querySelectorAll('.te-btn.on').forEach(b => b.classList.remove('on')); }
    panel.classList.remove('te-tx2-top');
    panel.style.left = panel.style.width = panel.style.height = panel.style.bottom = '';
    oneRead();
    requestAnimationFrame(() => {
      if (one !== o) return;
      o.fresh = false;
      if (FM._hugSeam && FM._hugSeam.settle) FM._hugSeam.settle();
      oneLayout(from);
    });
  }
  function oneRead(rested) {
    const o = one, vv = window.visualViewport, W = window.innerWidth, most = Math.max(window.innerHeight, document.documentElement.clientHeight);
    const h = Math.min(most, (+vv.height || 0) * (+vv.scale || 1)) || most;
    if (o.w !== W) { o.w = W; o.full = o.kb = 0; o.line = null; oneCame(); }
    o.full = Math.max(o.full, most);
    o.keys = o.full - h; o.up = o.keys > 150;
    o.foot = Math.max(0, Math.min(+vv.offsetTop || 0, o.keys)) + h;
    if (o.wait && o.up && (rested || o.keys > o.wait - 40)) oneCame();
  }
  function oneCame() { clearTimeout(one.waitT); one.wait = 0; }
  function oneKeysWill() { return one.kb || (keysAt && keysAt.w === one.w ? keysAt.h : /iPhone/.test(navigator.userAgent) && one.full > one.w ? Math.round(one.full * .434) : 0); }
  function oneExpect() {
    const o = one; if (!o || o.up || o.wait || o.noKeys) return;
    const h = oneKeysWill(); if (!(h > 150)) return;
    o.wait = h;
    o.waitT = setTimeout(() => { if (one !== o || !o.wait) return; o.wait = 0; o.noKeys = true; oneLayout(); }, 1500);
  }
  function oneRest() {
    const o = one; if (!o) return;
    oneRead(true);
    if (o.up) {
      o.kb = o.keys; o.noKeys = false;
      if (typeof VisualViewport === 'function' && window.visualViewport instanceof VisualViewport && document.documentElement.clientHeight - (o.full - o.keys) > 150) keysAt = { w: o.w, h: o.keys };
    } else if (!o.wait && !takesKeys(document.activeElement)) { o.full = 0; oneRead(true); }
    oneLayout();
  }
  function oneLayout(from) {
    const o = one; if (!o || !panel || !input) return;
    oneRead();
    const at = document.activeElement, low = !!drawer && drawer.contains(at) && takesKeys(at) && (o.up || !!o.wait), keys = o.wait || (o.up ? o.keys : 0);
    panel.classList.add('te-one'); input.classList.add('te-in');
    oneGrow();
    const row = panel.offsetHeight - (drawer ? drawer.offsetHeight : 0), tall = Math.round(Math.min(oneKeysWill() || Math.min(291, Math.max(220, o.full * .345)), o.full - row));
    const keysTop = o.wait ? o.full - o.wait : o.foot;
    if (drawer) {
      drawer.style.height = (low ? Math.min(ONE_LOW, tall, Math.max(44, keysTop - row)) : tall) + 'px';
      drawer.classList.toggle('te-low', low); drawer.classList.toggle('te-tall', tall >= 360);
      oneFaces(tall);
    }
    const foot = drawer && !low ? o.full : keysTop;
    panel.classList.toggle('te-tx2-foot', !drawer && o.full - foot < 40);
    const top = Math.max(0, Math.round(foot - panel.offsetHeight)), line = top + input.offsetHeight;
    panel.style.top = top + 'px';
    if (o.line !== null && line !== o.line && !o.fresh) oneSlide(o.line - line);
    o.line = line; o.top = top;
    FM.screen.unscroll();
    onePicture(from || null, drawer ? tall : keys);
    if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
  }
  function onePicture(from, under) {
    const o = one, st = document.getElementById('stage'), cw = document.getElementById('canvas-wrap'), hug = FM._hugSeam;
    if (!st || !cw || o.hand) return;
    let was = from || oneBox(), move = !!from;
    if (!o.fresh && hug && hug.run && hug.run()) { hug.settle(); move = true; }
    const s = st.getBoundingClientRect(), most = o.full - under - ONE_H - ONE_GAP, kw = cw.style.width, kh = cw.style.height;
    let P = 0;
    st.style.paddingTop = st.style.paddingBottom = '';
    cw.style.width = cw.style.height = '';
    if (under && s.top + cw.offsetTop + cw.offsetHeight > most) P = Math.max(0, Math.min(Math.round(s.bottom - most), Math.round(s.height) - MIN_PREVIEW));
    cw.style.width = kw; cw.style.height = kh;
    if (P) st.style.paddingBottom = P + 'px';
    if (P !== o.P) { onePicStop(); o.P = P; oneRefit(); move = true; }
    if (move && !o.fresh) onePicMove(was);
  }
  function oneRefit() { if (FM._hugSeam && FM._hugSeam.refit) FM._hugSeam.refit(); else if (FM.resizeCanvas) FM.resizeCanvas(); }
  function onePicStop() { const a = oneParts; oneParts = []; a.forEach(x => { try { x.cancel(); } catch (_) {} }); }
  function onePicMove(was) {
    onePicStop();
    if (!oneCalm() && was) oneParts = FM.fxB4r.picFrom(was, { d: ONE_MS, e: ONE_EASE });
  }
  function oneHand() {
    const o = one; o.hand = true; o.touch = performance.now();
    const up = () => { window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); o.hand = false; o.touch = performance.now(); if (one === o) onViewport(); };
    window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  }
  function oneRise() {
    const o = one, d = o.full - o.top;
    if (!panel.animate || document.hidden) return;
    if (oneCalm()) panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    else if (d > 1) o.rise = panel.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: ONE_MS, easing: ONE_EASE });
  }
  function oneSlide(d) {
    const o = one; if (oneCalm() || !panel.animate) return;
    const y = parseFloat(String(getComputedStyle(panel).translate || '').split(' ')[1]) || 0;
    if (o.slide) o.slide.cancel();
    o.slide = panel.animate([{ translate: '0 ' + (d + y) + 'px' }, { translate: '0 0' }], { duration: 180, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
  function oneLeave(o, row, field, was) {
    clearTimeout(o.restT); clearTimeout(o.waitT);
    document.body.classList.remove('te-over');
    if (o.P) oneRefit();
    onePicMove(was);
    const h = oneHold = { w: o.w, full: o.full, missed: false };
    setTimeout(() => { if (oneHold !== h) return; oneHold = null; if (h.missed && FM._dockSheet) FM._dockSheet(); }, 1500);
    if (!row) return;
    const y = row.getBoundingClientRect().top;
    if (field) { field.blur(); field.removeAttribute('id'); }
    row.classList.remove('te-panel', 'te-tx2', 'te-tx2-open'); row.classList.add('te-out');
    row.inert = true; row.setAttribute('aria-hidden', 'true');
    [o.rise, o.slide].forEach(a => { if (a) { try { a.cancel(); } catch (_) {} } });
    if (oneCalm() || !row.animate) { oneGone(row); return; }
    oneOut = row;
    row.animate([{ transform: 'translateY(' + (y - o.top) + 'px)' }, { transform: 'translateY(' + (o.full - o.top) + 'px)' }], { duration: ONE_MS, easing: ONE_EASE, fill: 'forwards' });
    setTimeout(() => oneGone(row), ONE_MS + 30);
  }
  function oneGone(row) { if (row && row.parentElement) row.parentElement.removeChild(row); if (oneOut === row) oneOut = null; }
  function oneOff() {
    const o = one, st = document.getElementById('stage'); one = null;
    clearTimeout(o.restT); clearTimeout(o.waitT); onePicStop();
    [o.rise, o.slide].forEach(a => { if (a) { try { a.cancel(); } catch (_) {} } });
    document.body.classList.remove('te-over');
    if (st) st.style.paddingBottom = '';
    if (panel) { panel.classList.remove('te-one', 'te-tx2-foot'); panel.style.top = ''; }
    if (input) { input.classList.remove('te-in'); input.style.height = input.style.overflowY = ''; }
  }
  function oneBlur() {
    const o = one, s = active; if (!o) return;
    if (o.wait) { oneCame(); setTimeout(() => { if (one === o) onViewport(); }, 0); }
    if (!o.up) return;
    setTimeout(() => {
      const a = document.activeElement;
      if (one !== o || active !== s || drawer || o.hand || performance.now() - o.touch < 1000 || document.hidden || !document.hasFocus()) return;
      if (a && a !== document.body && (takesKeys(a) || (panel && panel.contains(a)))) return;
      commit();
    }, 60);
  }
  function oneDrawerField(e) {
    const o = one, n = e.target; if (!o || !takesKeys(n)) return;
    if (e.type === 'focusin') oneExpect();
    setTimeout(() => {
      if (one !== o || !drawer) return;
      onViewport();
      if (document.activeElement !== n) return;
      const a = n.getBoundingClientRect(), b = drawer.getBoundingClientRect();
      if (a.bottom > b.bottom - 12) drawer.scrollTop += Math.ceil(a.bottom - b.bottom + 12); else if (a.top < b.top + 12) drawer.scrollTop -= Math.ceil(b.top + 12 - a.top);
    }, 0);
  }
  function oneGrow() {
    input.style.height = '';
    const h = input.scrollHeight;
    input.style.height = h > 43 ? Math.min(86, h) + 'px' : ''; input.style.overflowY = h > 87 ? 'auto' : 'hidden';
  }
  function oneWords() { const h = input.offsetHeight; oneGrow(); if (input.offsetHeight !== h) oneLayout(); }
  function oneFaces(tall) {
    const foot = parseFloat(getComputedStyle(drawer).paddingBottom) || 12, F = tall - 187 - foot, n = Math.max(1, Math.min(4, Math.floor((F + 8) / 56)));
    const sides = drawer.querySelector('.tx-side') ? 44 : 0, tiles = drawer.querySelectorAll('.te-one-an').length || 12;
    const A = tall - 177 - foot - sides, r = A >= 141 ? 3 : A >= 92 ? 2 : 1, put = (k, v) => drawer.style.setProperty(k, v);
    put('--te-rows', String(n)); put('--te-face', Math.round(Math.max(48, Math.min(n > 1 ? 64 : 58, (F - 8 * (n - 1)) / n))) + 'px');
    smFill(tall, foot, put);
    put('--te-an-cols', String(Math.ceil(tiles / r))); put('--te-an-w', tiles / r > 4 ? '84px' : '0px'); put('--te-an', Math.floor(Math.max(43, Math.min(56, (A - 6 * (r - 1)) / r))) + 'px');
  }
  function oneSeen() {
    const on = drawer && drawer.querySelector('.te-one-an.on'), g = on && on.parentNode;
    if (g && g.scrollWidth > g.clientWidth + 1) g.scrollLeft = Math.max(0, on.offsetLeft - (g.clientWidth - on.offsetWidth) / 2);
  }
  const ONE_AN = { 'zoom-out': 'Zoom in', wave: 'Wave', jitter: 'Jitter' };
  function oneTiles(sec) {
    const opt = sec.querySelector('select option[value="fade-up"]'), sel = opt && opt.parentNode;
    if (!sel || !sel.parentNode) return;
    const out = sel.dataset.side === 'out', g = elc('div', 'te-one-ans' + (out ? ' out' : ''));
    g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Animate');
    Array.from(sel.options).forEach(o => {
      const b = elc('button', 'te-one-an' + (o.value === sel.value ? ' on' : '')), w = elc('span', 'te-one-w'), n = elc('span', 'te-one-nm');
      b.type = 'button'; b.dataset.v = o.value; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(o.value === sel.value)); b.setAttribute('aria-label', o.textContent);
      Array.from('Abc').forEach((c, k) => { const i = elc('i'); i.textContent = c; i.style.setProperty('--k', String(k)); w.appendChild(i); });
      n.textContent = !out && ONE_AN[o.value] || o.textContent;
      b.append(w, n);
      b.addEventListener('click', () => {
        if (sel.value === o.value) return;
        const x = g.scrollLeft; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
        const now = drawer && drawer.querySelector('.te-one-ans'); if (now) now.scrollLeft = x;
      });
      g.appendChild(b);
    });
    sel.classList.add('te-tx2-gone'); sel.setAttribute('aria-hidden', 'true'); sel.tabIndex = -1;
    sel.parentNode.appendChild(g);
  }
  const smLookOn = () => document.body.classList.contains('ed-simple') && !!(FM.newLook && FM.newLook.on && FM.newLook.on()) && document.documentElement.hasAttribute('data-theme');
  const smMode = l => !isCapTrack(l) && smLookOn();
  function smTab() {
    const mine = smTitle || sc3;
    if (mine !== tabSimple) { const k = tx2Tab; tx2Tab = tabKept; tabKept = k; tabSimple = mine; }
    if (smTitle && tx2Tab === 'captions') tx2Tab = 'looks';
  }
  function smLooks(l) {
    const s = tx2Sec('looks', 'Looks'); s.classList.add('te-sm-looks');
    if (FM.simpleTools && FM.simpleTools.looksGrid) s.appendChild(FM.simpleTools.looksGrid(isCapTrack(l) ? 'captions' : 'title', smLook));
    return s;
  }
  const smWorn = l => !FM.spine ? '' : isCapTrack(l) ? FM.spine.captionLookOf(l) : FM.spine.titleLookOf(l);
  function smLook(key) {
    const l = layer(), S = FM.spine; if (!l || !S || smWorn(l) === key) return;
    if (isCapTrack(l)) { S.cmd.captionLook(l.id, key); return; }
    const look = S.TITLE_LOOKS.find(k => k.key === key); if (!look) return;
    if (input) writeField(l);
    if (FM.history) FM.history.commit();
    S.dressTitle(l, look); refit(l);
    FM.requestRender(); updateBarLabels(); tx2Rebuild();
    if (FM.history) FM.history.commit();
  }
  function smFill(tall, foot, put) {
    const n = drawer.querySelectorAll('.te-sm-looks [data-look]').length; if (!n) return;
    const A = tall - 59 - foot, cols = n < 7 ? 3 : A >= 250 ? 2 : 4, rows = Math.ceil(n / cols), P = Math.max(36, Math.min(cols === 4 ? 84 : 124, Math.floor((A - 10 * (rows - 1)) / rows) - 20));
    put('--te-look-n', String(cols)); put('--te-look', P + 'px'); put('--te-look-f', (cols === 4 ? Math.min(13, Math.floor((innerWidth - 54) / 12.2) / 2) : Math.round(Math.max(14, Math.min(26, P * (cols === 3 ? .22 : .38))))) + 'px');
  }
  function smHead() {
    const h = elc('div', 'te-tx2-head te-sm-head'), key = (cls, ico, says) => { const b = elc('button', cls, ico); b.type = 'button'; b.title = says; b.setAttribute('aria-label', says); b.addEventListener('click', smDone); return b; };
    h.append(key('te-sm-back', TX2_ICO.prev, 'Back'), elc('span', 'te-sm-t', 'Text'), key('te-sm-done', TX2_ICO.check, 'Done'));
    return h;
  }
  function smDone(e) {
    const keys = !e.detail; commit();
    const b = keys && Array.from(document.querySelectorAll('#sm-tray [data-tool="editwords"], #inspector .sz2-pill')).find(n => n.getClientRects().length);
    if (b) b.focus({ preventScroll: true });
  }
  function smPage() {
    const b = document.body.classList; b.add('te-inplace');
    const r = FM.simpleTools && FM.simpleTools.titlePage ? FM.simpleTools.titlePage(active.layerId) : null;
    if (!r) b.remove('te-inplace');
    return r;
  }
  function smPlace() {
    const foot = Math.min(smBox.top + smBox.height, FM.screen.metrics().bottom);
    panel.style.left = smBox.left + 'px'; panel.style.top = smBox.top + 'px'; panel.style.width = smBox.width + 'px'; panel.style.height = Math.max(120, foot - smBox.top) + 'px';
  }

  FM.textEdit = {
    isActive() { return !!active; },
    layerId() { return active ? active.layerId : null; },
    tx2DockOnKeys: true,
    styleParts(host, layerId) {
      if (active || !host || !layerId) return null;
      styleTarget = layerId; styleHost = host; sizeMost = 0;
      return styleBuild();
    },
    start(layerId, opts) {
      opts = opts || {};
      const l = FM.scene.layers.find(x => x.id === layerId);
      if (!l || l.type !== 'text') { if (FM.toast) FM.toast('Select a text layer'); return; }
      if (FM.lockedNo && FM.lockedNo(l)) return;
      if (FM.fullEditor && !FM.fullEditor() && FM.spine && FM.spine.explain && !(active && active.layerId === layerId)) {
        const no = FM.spine.roReason ? FM.spine.roReason() : ''; if (no) { FM.spine.explain(no, layerId); return; }
        if (l.locked && !opts.anyway) { FM.spine.explain('locked', layerId, () => FM.textEdit.start(layerId, Object.assign({}, opts, { anyway: true }))); return; }
      }
      const from = !isDesktop() && (tx2Mode(l) || sc3Mode(l)) ? oneBox() : null;
      if (active) teardown(true);
      const again = !!one;
      if (oneOut) oneGone(oneOut);
      if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive()) FM.pointEdit.stop();
      if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive()) FM.cropTool.stop();
      if (FM.fillDrag && FM.fillDrag.isActive && FM.fillDrag.isActive()) FM.fillDrag.stop();
      if (FM.home && FM.home.isOpen && FM.home.isOpen()) FM.home.close();
      if (!(FM.fxSheetExit && FM.fxSheetExit()) && FM.fxBrowser && FM.fxBrowser.close) FM.fxBrowser.close();
      if (FM.selectLayer) FM.selectLayer(l.id);
      active = { layerId: layerId, prevText: l.text, cap: false, cue: null, cueArr: null, cueIndex: 0, cueText: '', cueGone: false, createdCue: false, fit: simplesFit(l) };
      sizeMost = 0;
      bindCue(l, opts.cue);
      inPlace = isDesktop() && active.cap && FM.simpleTools && FM.simpleTools.inPlaceFor ? (FM.simpleTools.inPlaceFor(l) || null) : null;
      panel = elc('div', 'te-panel');
      document.body.appendChild(panel);
      tx2 = tx2Mode(l);
      smTitle = tx2 && smMode(l);
      if (tx2) panel.classList.add('te-tx2');
      sc3 = !tx2 && sc3Mode(l);
      if (sc3) panel.classList.add('te-tx2', 'te-sc3');
      smTab();
      if (tx2 || sc3) inPlace = null;
      if (inPlace) { panel.classList.add('te-inplace'); document.body.classList.add('te-inplace'); inPlaceFocus = true; }
      bar = elc('div', 'te-bar');
      const alignBtn = elc('button', 'te-btn te-align'); alignBtn.type = 'button'; alignBtn.title = 'Alignment';
      const fontBtn = elc('button', 'te-btn te-font', '<span class="te-font-lbl"></span><span class="te-caret">▾</span>'); fontBtn.type = 'button';
      const sizeBtn = elc('button', 'te-btn te-size', '<span class="te-size-lbl"></span><span class="te-size-unit">pt</span><span class="te-caret">▾</span>'); sizeBtn.type = 'button';
      const colorBtn = elc('button', 'te-btn te-color', '<span class="te-swatch"></span>'); colorBtn.type = 'button'; colorBtn.title = 'Colour';
      const extrasBtn = elc('button', 'te-btn te-extras', 'Aa'); extrasBtn.type = 'button'; extrasBtn.title = 'Text options (style, spacing, animation…)';
      const doneBtn = elc('button', 'te-btn te-done', '✓'); doneBtn.type = 'button'; doneBtn.title = 'Done';
      bar.append(colorBtn, alignBtn, fontBtn, sizeBtn, extrasBtn, doneBtn);
      if (tx2) { tx2Dress(colorBtn, alignBtn, fontBtn, sizeBtn, extrasBtn, doneBtn); panel.appendChild(tx2Head(l)); }
      if (sc3) sc3Bar(extrasBtn, doneBtn);
      panel.appendChild(bar);
      alignBtn.addEventListener('click', () => { closePop(); cycleAlign(); });
      fontBtn.addEventListener('click', () => { if (!tx2Tap('font')) openPop('font', buildFontRail, fontBtn); });
      sizeBtn.addEventListener('click', () => { if (!tx2Tap('size')) openPop('size', buildSizePop, sizeBtn); });
      colorBtn.addEventListener('click', () => { if (!tx2Tap('color')) openPop('color', buildColorPop, colorBtn); });
      extrasBtn.addEventListener('click', () => { if (!tx2Tap('extras')) openPop('extras', buildExtrasPop, extrasBtn); });
      const keepFocus = e => { if (e.target !== input) e.preventDefault(); };
      bar.addEventListener('pointerdown', keepFocus);
      bar.addEventListener('mousedown', keepFocus);
      doneBtn.addEventListener('click', commit);
      dock = elc('div', 'te-dock');
      if (isCapTrack(l)) {
        cueNav = elc('div', 'te-cue-nav');
        const prev = elc('button', 'te-cue-btn', '‹'); prev.type = 'button'; prev.title = 'Previous cue';
        const lbl = elc('span', 'te-cue-lbl', '');
        const next = elc('button', 'te-cue-btn', '›'); next.type = 'button'; next.title = 'Next cue';
        const addB = elc('button', 'te-cue-btn te-cue-add', '+'); addB.type = 'button'; addB.title = 'New cue after this one';
        prev.addEventListener('click', () => stepCue(-1));
        next.addEventListener('click', () => stepCue(1));
        addB.addEventListener('click', () => addLine());
        cueNav.append(prev, lbl, next, addB);
        const keep = e => { if (e.target !== input) e.preventDefault(); };
        cueNav.addEventListener('pointerdown', keep);
        cueNav.addEventListener('mousedown', keep);
        dock.appendChild(cueNav);
      }
      input = document.createElement('textarea');
      const boundCue = activeCue();
      input.id = 'te-input'; input.rows = 2; input.value = boundCue ? (boundCue.text || '') : (l.text || ''); input.spellcheck = false;
      input.setAttribute('placeholder', boundCue ? 'Type this caption…' : 'Type your text…');
      dock.appendChild(input);
      panel.appendChild(dock);
      if (cueNav) {
        capsBox = elc('div', 'te-caps');
        capsBox.appendChild(elc('div', 'cap-title', 'Captions'));
        capsList = elc('div', 'cap-list');
        capsBox.appendChild(capsList);
        panel.appendChild(capsBox);
        panel.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') refreshCaps(); });
      }
      if (tx2) tx2Dock();
      if (sc3) sc3Dock();
      if (tx2 && capsBox) tx2CapBg(capsBox);
      input.addEventListener('beforeinput', capBefore);
      input.addEventListener('input', onInput);
      input.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); commit(); }
        else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); commit(); }
      });
      if (inPlace) {
        input.rows = 1;
        input.addEventListener('keydown', inPlaceKey);
        document.addEventListener('focusin', inPlaceFocusIn, true);
      }

      document.body.classList.add('text-editing');
      if (unwatch) unwatch();
      unwatch = FM.screen.watch(onViewport);
      if (window.ResizeObserver) {
        const st = document.getElementById('stage');
        if (st) {
          stageRO = new ResizeObserver(() => { if (active && (isDesktop() || one)) onViewport(); });
          try { stageRO.observe(st, { box: 'border-box' }); } catch (_) { stageRO.observe(st); }
        }
      }
      document.addEventListener('pointerdown', onDocDown, true);

      if (oneWanted(FM.screen.metrics())) { if (!one) oneBegin(from); oneExpect(); }
      updateBarLabels();
      updateCueNav();
      onViewport();
      if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
      if (tx2) Promise.resolve().then(() => { if (active && tx2 && isDesktop() && tx2ColWanted() !== tx2Col) onViewport(); });
      input.focus(one ? { preventScroll: true } : undefined);
      if (one && !again) oneRise();
      if (opts.selectAll) input.select();
      else { const n = input.value.length; try { input.setSelectionRange(n, n); } catch (_) {} }
    },
    stop() { if (active) commit(); },
    flush() {
      if (styleT) { clearTimeout(styleT); styleT = 0; if (FM.history) FM.history.commit(); }
      if (!active) return;
      const l = layer();
      if (l && input) writeField(l);
      dropEmptyCreated();
      if (FM.history) FM.history.commit();
    },
    resync() {
      if (!active) return;
      const l = layer(); if (!l) return;
      if (!active.cap) active.fit = simplesFit(l);
      if (isCapTrack(l) !== !!active.cap) { FM.textEdit.start(l.id); return; }
      if (active.cap) {
        const cues = cueList(l), old = active.cue;
        let k = old && !active.cueGone ? cues.indexOf(old) : -1;
        if (k < 0 && old && cues !== active.cueArr) {
          k = nearestCopy(cues, c => (c.text || '') === active.cueText);
          if (k < 0) k = nearestCopy(cues, c => Math.abs(c.start - old.start) < 1e-6 && Math.abs(c.end - old.end) < 1e-6);
        }
        if (k >= 0) bindTo(cues, k);
        else { active.createdCue = false; bindCue(l); }
      }
      const c = activeCue(), v = active.cap ? (c ? c.text || '' : '') : (l.text || '');
      if (input && input.value !== v) { input.value = v; const n = v.length; try { input.setSelectionRange(n, n); } catch (_) {} }
      if (one) oneWords();
      updateBarLabels();
      updateCueNav();
      refreshCaps();
      const sheet = pop && popKind === 'extras' ? pop.querySelector('.cap-list') : null;
      if (sheet && FM.captionsEditor && !sheet.contains(document.activeElement)) FM.captionsEditor.mount(sheet, l);
      if (tx2 || sc3) tx2Rebuild();
    },
    cuesChanged() {
      if (!active) return;
      const l = layer();
      if (l && !active.cap && isCapTrack(l)) { becameTrack(l); return; }
      updateCueNav(); refreshCaps();
    },
    pageAsk() { if (active && smTitle && tx2Col) onViewport(); },
    holdsDock() {
      const h = one || oneHold;
      if (!h || window.innerWidth !== h.w || window.innerHeight > h.full - 100 || (!one && takesKeys(document.activeElement))) { if (h) h.missed = false; return false; }
      return (h.missed = true);
    },
    keysKnown(h) { keysAt = h > 0 ? { w: window.innerWidth, h: h } : null; },
    oneRow() { return one ? { full: one.full, keys: one.keys, up: one.up, wait: one.wait, top: one.top, P: one.P, noKeys: one.noKeys } : null; },
    typingCue() {
      if (!active) return null;
      if (active.cap) return (active.cue && !active.cueGone) ? active.cue : null;
      return FM.scene.layers.find(l => l.id === active.layerId) || null;
    },
    syncToSelection(nextId) {
      if (!active) return false;
      const sel = arguments.length ? nextId : FM.scene.selectedId;
      if (sel === active.layerId && !(inPlace && !inPlace.live())) return false;
      commit();
      return true;
    },
    inPlaceField(layerId) { return active && inPlace && input && active.layerId === layerId ? { input: input, cue: activeCue(), focus: inPlaceFocus } : null; },
    inPlaceGo(layerId, cue) {
      if (!active || !inPlace || active.layerId !== layerId) return false;
      const k = cueList(layer()).indexOf(cue);
      if (k < 0) return false;
      inPlaceFocus = true;
      gotoCue(k);
      return true;
    },
    inPlaceRemove(layerId) {
      if (!active || !inPlace || active.layerId !== layerId || !activeCue() || cueList(layer()).length < 2) return false;
      inPlaceFocus = true;
      sc3Remove();
      return true;
    },
    inPlaceAdd(layerId) {
      if (!active || !inPlace || active.layerId !== layerId) return false;
      inPlaceFocus = true;
      addLine();
      return true;
    },
  };
})(window.FM);
