window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  const rowOf = root => root.querySelector('.fxb-top');
  function rowRides(root) {
    const row = rowOf(root), list = root.querySelector(':scope > .fxb-scroll'), find = root.querySelector(':scope > .fxb-search-input');
    if (!row || !list) return;
    const on = root.classList.contains('fxb-sheet') && !root.classList.contains('fxb-in-inspector') && !(find && !find.classList.contains('hidden'));
    root.classList.toggle('fxb-rides', on);
    if (on !== (row.parentElement === list)) (on ? list : root).prepend(row);
  }
  function emptyList(list) { Array.from(list.childNodes).forEach(n => { if (!(n.classList && n.classList.contains('fxb-top'))) n.remove(); }); }
  function rowBack(root) { if (root.classList.contains('fxb-rides')) root.querySelector(':scope > .fxb-scroll').scrollTop = 0; }
  FM._fxRow = { rides: rowRides, empty: emptyList, back: rowBack };
  function placeSheet(root) {
    if (!root) return;
    placeSheetAt(root); rowRides(root);
  }
  function placeSheetAt(root) {
      if (b4rWanted() && root.classList.contains('fxb-sheet') && !root.classList.contains('fxb-b4r') && !root.classList.contains('hidden')) {
        b4r(root, true);
        if (root.id === 'afx-browser' && root.querySelector(':scope > .fxb-catview')) b4rWide(true);
      }
      if (root.classList.contains('fxb-b4r')) {
        if (b4rWanted()) {
          root.classList.add('fxb-in-inspector');
          root.style.setProperty('--fxb-top', '0px'); root.style.setProperty('--fxb-bottom', '0px');
          ['--fxb-left', '--fxb-right'].forEach(k => root.style.removeProperty(k));
          return;
        }
        b4r(root, false);
      }
      const wide = !window.matchMedia || window.matchMedia('(min-width: 701px)').matches;
      const insp = wide ? document.getElementById('inspector-panel') : null;
      const ir = insp ? insp.getBoundingClientRect() : null;
      if (ir && ir.width > 200 && ir.height > 120) {
        root.style.setProperty('--fxb-top', Math.round(ir.top) + 'px');
        root.style.setProperty('--fxb-left', Math.round(ir.left) + 'px');
        root.style.setProperty('--fxb-right', Math.round(window.innerWidth - ir.right) + 'px');
        root.style.setProperty('--fxb-bottom', Math.round(window.innerHeight - ir.bottom) + 'px');
        root.classList.add('fxb-in-inspector');
      } else {
        root.classList.remove('fxb-in-inspector');
        ['--fxb-left', '--fxb-right'].forEach(k => root.style.removeProperty(k));
        root.style.setProperty('--fxb-bottom', (FM.kbInset ? FM.kbInset() : 0) + 'px');
        const line = FM.mobile && FM.mobile.sheetLine ? FM.mobile.sheetLine() : 0;
        const cv = document.getElementById('preview');
        const top = line > 0 ? line : (cv ? Math.floor(cv.getBoundingClientRect().bottom) : 0);
        root.style.setProperty('--fxb-top', Math.max(0, top) + 'px');
        if (FM._mo1rSeam && FM._mo1rSeam.up()) root.style.setProperty('--fxb-top', FM._mo1rSeam.line() + 'px');
      }
  }
  const b4rRoots = new Set();
  let _b4rSnap = null;
  const B4R_SAME = {
    zoom: function (a, b) { return a == null || b == null || Math.abs(a - b) <= 1e-6; },
    top: function (a, b) { return Math.abs(a - b) <= 0.5; },
    vp: function (a, b) { return !a || !b || (a.x === b.x && a.y === b.y && a.scale === b.scale); },
  };
  function b4rAdoptHis(s) {
    if (!s || !s.open || !s.close) return;
    Object.keys(B4R_SAME).forEach(k => { if (!B4R_SAME[k](s.open[k], s.close[k])) s[k] = s.close[k]; });
    s.open = s.close = null;
  }
  function b4rWanted() {
    const look = (FM.newLook && FM.newLook.on) ? FM.newLook.on() : (document.documentElement.getAttribute('data-ui') || '');
    if (look !== 'cutline' && look !== 'light') return false;
    if (window.matchMedia && !window.matchMedia('(min-width: 701px)').matches) return false;
    return !!(document.getElementById('app') && document.getElementById('preview'));
  }
  function b4rTake() {
    const tl = document.getElementById('timeline'), vp = FM.viewport;
    return {
      zoom: (FM.timeline && FM.timeline.getZoom) ? FM.timeline.getZoom() : null,
      top: tl ? tl.scrollTop : 0,
      vp: vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null,
    };
  }
  function b4rRefit() {
    const tp = document.getElementById('timeline-panel');
    if (tp) document.documentElement.style.setProperty('--tl-panel-left', tp.getBoundingClientRect().left + 'px');
    try { if (FM.pcTransportRoom) FM.pcTransportRoom(); } catch (e) {}
    try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
    try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    try { if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); } catch (e) {}
    try { if (FM.fitBarsTogether) FM.fitBarsTogether(); } catch (e) {}
    try { if (FM.refreshPreviewScale) FM.refreshPreviewScale(); } catch (e) {}
  }
  function b4rPutBack() {
    if (document.body.classList.contains('fxb-b4r-open')) return;
    const s = _b4rSnap; _b4rSnap = null;
    if (!s) return;
    b4rAdoptHis(s);
    const now = b4rTake(), tl = document.getElementById('timeline'), vp = FM.viewport;
    try { if (!B4R_SAME.zoom(now.zoom, s.zoom) && FM.timeline && FM.timeline.setZoom) FM.timeline.setZoom(s.zoom); } catch (e) {}
    if (tl && !B4R_SAME.top(now.top, s.top)) tl.scrollTop = s.top;
    if (vp && s.vp && !B4R_SAME.vp(now.vp, s.vp)) { vp.x = s.vp.x; vp.y = s.vp.y; vp.scale = s.vp.scale; try { vp.apply(); } catch (e) {} }
  }
  const B4R_SLIDE_MS = 320, B4R_EASE = 'cubic-bezier(.2,.8,.2,1)';
  let _b4rSlides = [], _b4rShutAt = -1e9;
  const b4rNow = () => (window.performance && performance.now) ? performance.now() : Date.now();
  const B4R_BACK = { d: 260, e: 'cubic-bezier(.4,0,.2,1)' }, B4R_FADE = 140;
  function b4rCalm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function b4rWhole() {
    const pv = document.getElementById('preview'), r = pv ? pv.getBoundingClientRect() : null;
    if (!r || !(r.width > 0 && r.height > 0)) return null;
    const f = (v, d) => (typeof v === 'string' && /%$/.test(v)) ? parseFloat(v) / 100 : d;
    const u0 = f(pv.style.left, 0), v0 = f(pv.style.top, 0), uw = f(pv.style.width, 1), vh = f(pv.style.height, 1);
    if (!(uw > 0 && vh > 0)) return null;
    const w = r.width / uw, h = r.height / vh;
    return { left: r.left - u0 * w, top: r.top - v0 * h, width: w, height: h };
  }
  function b4rKeep(a, id) { a.id = id; _b4rSlides.push(a); a.finished.then(() => { _b4rSlides = _b4rSlides.filter(y => y !== a); }, () => {}); }
  function b4rPicMove(A, c) {
    const B = b4rWhole(), pv = document.getElementById('preview'), P = pv ? pv.getBoundingClientRect() : null, vp = FM.viewport;
    if (!A || !B || !P || !FM._hugSeam || !FM._hugSeam.picMove) return [];
    const s = A.width / B.width, vs = (vp && vp.isDefault && !vp.isDefault()) ? (vp.scale || 1) : 1;
    const k = { tx: (A.left + s * (P.left - B.left) - P.left) / vs, ty: (A.top + s * (P.top - B.top) - P.top) / vs, s: s };
    if (Math.abs(k.s - 1) < 0.002 && Math.abs(k.tx) < 0.5 && Math.abs(k.ty) < 0.5) return [];
    return FM._hugSeam.picMove(k, c);
  }
  function b4rPic(A, c) { b4rPicMove(A, c).forEach(a => b4rKeep(a, 'fxb-mo1-pic')); }
  function b4rOpenDraw(root, A) {
    if (document.hidden || b4rNow() - _b4rShutAt < 60) return;
    if (b4rCalm()) { if (root && root.animate) b4rKeep(root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: B4R_FADE, easing: 'ease-out' }), 'fxb-mo1-fade'); return; }
    b4rPic(A, { d: B4R_SLIDE_MS, e: B4R_EASE });
  }
  function b4rBack(A, m0, d3) {
    if (document.body.classList.contains('fxb-b4r-open') || document.hidden || b4rCalm() || !b4rWanted()) return;
    const rides = !!(d3 && d3.on), c = rides ? { d: B4R_SLIDE_MS, e: B4R_EASE } : B4R_BACK;
    const app = document.getElementById('app'), main = document.getElementById('main');
    if (!rides && app && main && main.animate) {
      const w = m0 - (parseFloat(getComputedStyle(app).marginLeft) || 0);
      if (w >= 0.5) b4rKeep(main.animate([{ transform: 'translateX(' + (w / 2) + 'px)' }, { transform: 'none' }], { duration: c.d, easing: c.e }), 'fxb-mo1-back');
    }
    b4rPic(A, c);
  }
  function b4rSlideStop() { const s = _b4rSlides; _b4rSlides = []; s.forEach(a => { try { a.cancel(); } catch (e) {} }); }
  function b4rSlide(root, w0) {
    b4rSlideStop();
    if (!root || !root.animate || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    if (b4rNow() - _b4rShutAt < 60) return;
    const app = document.getElementById('app'), main = document.getElementById('main');
    const w = app ? (parseFloat(getComputedStyle(app).marginLeft) || 0) - (w0 || 0) : 0;
    if (!(w > 0)) return;
    const o = { duration: B4R_SLIDE_MS, easing: B4R_EASE };
    const a = root.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], o);
    a.id = 'fxb-mo1-panel'; _b4rSlides.push(a);
    if (main && main.animate) { const b = main.animate([{ transform: 'translateX(' + (-w / 2) + 'px)' }, { transform: 'none' }], o); b.id = 'fxb-mo1-stage'; _b4rSlides.push(b); }
    _b4rSlides.forEach(x => { x.finished.then(() => { _b4rSlides = _b4rSlides.filter(y => y !== x); }, () => {}); });
  }
  function b4rSlideSame(root, w0) {
    const app = document.getElementById('app'), main = document.getElementById('main');
    const m1 = app ? parseFloat(getComputedStyle(app).marginLeft) || 0 : 0, w = app ? m1 - (w0 || 0) : 0;
    if (_b4rSlides.length || !root || !root.animate || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    if (b4rNow() - _b4rShutAt < 60) return;
    if (!(w0 > 0) || Math.abs(w) > 0.5) return;
    const o = { duration: B4R_SLIDE_MS, easing: B4R_EASE };
    const a = root.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], o);
    a.id = 'fxb-mo1-panel'; _b4rSlides.push(a);
    if (main && main.animate) { const b = main.animate([{ transform: 'translateX(0px)' }, { transform: 'none' }], o); b.id = 'fxb-mo1-stage'; _b4rSlides.push(b); }
    _b4rSlides.forEach(x => { x.finished.then(() => { _b4rSlides = _b4rSlides.filter(y => y !== x); }, () => {}); });
  }
  function b4r(root, on, shut) {
    const had = b4rRoots.size > 0;
    if (on) { b4rRoots.add(root); root.classList.add('fxb-b4r'); }
    else { b4rRoots.delete(root); root.classList.remove('fxb-b4r'); }
    const now = b4rRoots.size > 0;
    if (now === had) return;
    if (now) {
      const A = b4rWhole();
      if (!_b4rSnap) _b4rSnap = b4rTake();
      else b4rAdoptHis(_b4rSnap);
      const app = document.getElementById('app'), w0 = app ? (parseFloat(getComputedStyle(app).marginLeft) || 0) : 0;
      const vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
      const d3 = desk3From();
      document.body.classList.add('fxb-b4r-open');
      desk3Class(desk3Wanted());
      b4rRefit();
      if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
      _b4rSnap.open = b4rTake();
      b4rSlide(root, w0);
      b4rSlideSame(root, w0);
      desk3Ride(d3, false, null);
      b4rOpenDraw(root, A);
      desk3Watch(true);
    } else {
      const A = b4rWhole(), app0 = document.getElementById('app');
      const m0 = app0 ? (parseFloat(getComputedStyle(app0).marginLeft) || 0) : 0;
      b4rSlideStop();
      _b4rShutAt = b4rNow();
      if (_b4rSnap) _b4rSnap.close = b4rTake();
      const d3 = desk3From();
      document.body.classList.remove('fxb-b4r-open');
      document.body.classList.remove('fxb-b4r-wide');
      desk3Class(false); desk3Watch(false);
      if (shut) { _desk3Narrow = false; if (FM.inspector && FM.inspector._full) FM.inspector._full.down(); }
      b4rRefit();
      desk3Ride(d3, true, null);
      Promise.resolve().then(() => { b4rPutBack(); b4rBack(A, m0, d3); });
    }
  }
  function b4rWide(on) {
    const want = !!on && b4rRoots.size > 0, body = document.body;
    if (body.classList.contains('fxb-b4r-wide') === want) return;
    const root = b4rRoots.size ? Array.from(b4rRoots)[0] : null, w0 = root ? root.getBoundingClientRect().width : 0;
    if (_b4rSnap) { _b4rSnap.close = b4rTake(); b4rAdoptHis(_b4rSnap); }
    body.classList.toggle('fxb-b4r-wide', want);
    b4rRefit();
    if (_b4rSnap) _b4rSnap.open = b4rTake();
    if (root) b4rWideSlide(root, root.getBoundingClientRect().width - w0);
  }
  function b4rWideSlide(root, dw) {
    b4rSlideStop();
    if (!root || !root.animate || !(Math.abs(dw) >= 0.5) || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const main = document.getElementById('main'), o = { duration: B4R_SLIDE_MS, easing: B4R_EASE };
    const from = { transform: 'translateX(' + (-dw) + 'px)' }, to = { transform: 'none' };
    if (dw < 0) { const bg = getComputedStyle(root).backgroundColor; from.boxShadow = dw + 'px 0px 0px 0px ' + bg; to.boxShadow = '0px 0px 0px 0px ' + bg; }
    const a = root.animate([from, to], o);
    a.id = 'fxb-wide-panel'; _b4rSlides.push(a);
    if (main && main.animate) { const b = main.animate([{ transform: 'translateX(' + (-dw / 2) + 'px)' }, { transform: 'none' }], o); b.id = 'fxb-wide-stage'; _b4rSlides.push(b); }
    _b4rSlides.forEach(x => { x.finished.then(() => { _b4rSlides = _b4rSlides.filter(y => y !== x); }, () => {}); });
  }
  FM.fxB4r = {
    wanted: b4rWanted,
    isOpen: function () { return b4rRoots.size > 0; },
    wide: b4rWide,
    on: function (root) { if (root && b4rWanted()) { b4r(root, true); return true; } return false; },
    off: function (root) { if (root && b4rRoots.has(root)) b4r(root, false, true); },
    picBox: b4rWhole, picFrom: b4rPicMove,
    settle: function () { _b4rSlides.slice().forEach(a => { try { a.finish(); } catch (e) {} }); },
    _snap: function () { return _b4rSnap; },
  };
  const DESK3_MIN = 1180;
  let _desk3Obs = null;
  let _desk3Narrow = false;
  function desk3Root() { let r = null; b4rRoots.forEach(x => { if (x.id === 'fx-browser') r = x; }); return r; }
  function desk3Fits() { return !window.matchMedia || window.matchMedia('(min-width: ' + DESK3_MIN + 'px)').matches; }
  function desk3Wanted() {
    if (!b4rWanted() || !desk3Fits()) return false;
    const b = document.body, insp = document.getElementById('inspector');
    if (!b.classList.contains('fxb-b4r-open') || !b.classList.contains('insp-full-open') || b.classList.contains('fxb-b4r-wide') || !desk3Root()) return false;
    if (insp && insp.querySelector('.fx-row.fx-open.fx-m6r-full:not(.mask-item)')) return true;
    return (b.classList.contains('fxb-desk3') || _desk3Narrow) && !!(FM.inspector && FM.inspector.fxListOpen && !FM.inspector.fxListOpen());
  }
  function desk3From() {
    const p = document.getElementById('inspector-panel'), app = document.getElementById('app'), r = p ? p.getBoundingClientRect() : null, root = desk3Root();
    return { on: document.body.classList.contains('fxb-desk3'), card: (r && r.width > 0 && r.height > 0) ? r : null,
      m: app ? (parseFloat(getComputedStyle(app).marginLeft) || 0) : 0, root: root, rw: root ? root.getBoundingClientRect().width : 0 };
  }
  function desk3Class(on) { document.body.classList.toggle('fxb-desk3', !!on); if (on) _desk3Narrow = false; }
  function desk3Ride(d, stage, root) {
    const on = document.body.classList.contains('fxb-desk3');
    if (!d || (!on && !d.on) || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    if (on && b4rNow() - _b4rShutAt < 60) return;
    const o = { duration: B4R_SLIDE_MS, easing: B4R_EASE }, p = document.getElementById('inspector-panel'), r1 = p ? p.getBoundingClientRect() : null;
    const add = (a, id) => { a.id = id; _b4rSlides.push(a); a.finished.then(() => { _b4rSlides = _b4rSlides.filter(y => y !== a); }, () => {}); };
    if (p && p.animate && r1 && r1.width > 0 && r1.height > 0) {
      if (d.card) {
        const dx = d.card.left - r1.left, dy = d.card.top - r1.top;
        if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) add(p.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }], o), 'fxb-desk3-card');
      } else add(p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: B4R_SLIDE_MS, easing: 'ease-out' }), 'fxb-desk3-card');
    }
    if (root && root.animate && d.rw > 0) {
      const dw = root.getBoundingClientRect().width - d.rw;
      if (Math.abs(dw) >= 0.5) {
        const from = { transform: 'translateX(' + (-dw) + 'px)' }, to = { transform: 'none' };
        if (dw < 0) { const bg = getComputedStyle(root).backgroundColor; from.boxShadow = dw + 'px 0px 0px 0px ' + bg; to.boxShadow = '0px 0px 0px 0px ' + bg; }
        add(root.animate([from, to], o), 'fxb-desk3-browser');
      }
    }
    const app = document.getElementById('app'), main = document.getElementById('main');
    if (stage && app && main && main.animate) {
      const w = (parseFloat(getComputedStyle(app).marginLeft) || 0) - d.m;
      if (Math.abs(w) >= 0.5) add(main.animate([{ transform: 'translateX(' + (-w / 2) + 'px)' }, { transform: 'none' }], o), 'fxb-desk3-stage');
    }
  }
  function desk3Sync() {
    if (!b4rRoots.size) return;
    const want = desk3Wanted();
    if (want === document.body.classList.contains('fxb-desk3')) return;
    if (!want) _desk3Narrow = !desk3Fits();
    const d = desk3From(), vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
    b4rSlideStop();
    if (_b4rSnap) { _b4rSnap.close = b4rTake(); b4rAdoptHis(_b4rSnap); }
    desk3Class(want);
    b4rRefit();
    if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
    if (_b4rSnap) _b4rSnap.open = b4rTake();
    desk3Ride(d, true, d.root);
  }
  const DESK3_HOLD = ['pointerdown', 'keydown', 'wheel'];
  function desk3Hold(e) {
    if (!document.body.classList.contains('fxb-desk3')) return;
    if (e.type === 'wheel' && !(e.target && e.target.closest && e.target.closest('[role="slider"], input'))) return;
    holdLoop();
  }
  function desk3Preview() {
    if (FM._fxPreview || !_picked.length || !document.body.classList.contains('fxb-desk3')) return;
    const layer = liveLayer();
    if (!layer) return;
    FM._fxPreview = { id: layer.id, list: previewStack() };
    if (FM.requestRender) FM.requestRender();
  }
  function desk3Left() {
    const id = FM.scene && FM.scene.selectedId;
    return !!(_layer && id && id !== _layer.id && FM.layerById(FM.scene, _layer.id) && document.body.classList.contains('fxb-desk3') && FM.fxSheetExit && FM.fxSheetExit());
  }
  FM._fxPicksBack = desk3Preview;
  function desk3Watch(on) {
    if (_desk3Obs) { _desk3Obs.disconnect(); _desk3Obs = null; }
    const insp = document.getElementById('inspector'), card = document.getElementById('inspector-panel'), app = document.getElementById('app');
    if (card) DESK3_HOLD.forEach(t => { card.removeEventListener(t, desk3Hold, true); if (on) card.addEventListener(t, desk3Hold, { capture: true, passive: true }); });
    if (app) { app.removeEventListener('pointerdown', desk3Hold, true); if (on) app.addEventListener('pointerdown', desk3Hold, { capture: true, passive: true }); }
    if (!on || !insp || !window.MutationObserver) return;
    _desk3Obs = new MutationObserver(() => { if (desk3Left()) return; desk3Sync(); desk3Preview(); });
    _desk3Obs.observe(insp, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    _desk3Obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', desk3Sync);
  FM.fxB4r.desk3 = { wanted: desk3Wanted, held: function () { return document.body.classList.contains('fxb-desk3') || _desk3Narrow; }, on: function () { return document.body.classList.contains('fxb-desk3'); }, sync: desk3Sync, min: DESK3_MIN };
  function watchSheet(root) {
    unwatchSheet(root);
    const again = () => { if (root.classList.contains('fxb-sheet')) placeSheet(root); };
    const cv = document.getElementById('preview');
    if (cv && window.ResizeObserver) {
      const ro = new ResizeObserver(again);
      ro.observe(cv);
      ['stage', 'timeline-panel'].forEach(id => { const n = document.getElementById(id); if (n) ro.observe(n); });
      root._fxbRO = ro;
    }
    if (FM.screen && FM.screen.watch) root._fxbUnwatch = FM.screen.watch(again);
  }
  function unwatchSheet(root) {
    if (root._fxbRO) { try { root._fxbRO.disconnect(); } catch (e) {} root._fxbRO = null; }
    if (root._fxbUnwatch) { try { root._fxbUnwatch(); } catch (e) {} root._fxbUnwatch = null; }
  }
  FM.kbInset = function () {
    const vv = window.visualViewport;
    if (!vv || !isFinite(vv.height)) return 0;
    return Math.max(0, Math.round(window.innerHeight - (vv.height + (vv.offsetTop || 0))));
  };
  const sheetRoots = new Set();
  FM.fxSheetReplace = function () { sheetRoots.forEach(r => { if (r.classList.contains('fxb-sheet')) placeSheet(r); }); };
  FM.fxSheetOpen = function () {
    let found = null;
    sheetRoots.forEach(r => { if (!r.classList.contains('hidden')) found = r; });
    return found;
  };
  FM.fxSheetExit = function () {
    const r = FM.fxSheetOpen();
    if (!r) return false;
    if (typeof r._fxExit === 'function') r._fxExit();
    else { r.classList.add('hidden'); FM.fxSheet(r, false); }
    return true;
  };
  let _cutting = false;
  FM.fxSheetClipKey = async function (k) {
    const r = FM.fxSheetOpen();
    if (_cutting || !r || !FM.timeline || !FM.timeline.clipKey) return;
    const on = r._fxHold ? r._fxHold() : null;
    _cutting = true;
    try { await FM.timeline.clipKey(k, true); }
    finally { _cutting = false; if (on) on(); }
  };
  const RESTED = 340;
  function pulls(root) {
    if (FM.sheetPull) FM.sheetPull(root, {
      open: () => !root.classList.contains('hidden'),
      list: () => Array.from(root.querySelectorAll('.fxb-catview-scroll')).pop() || root.querySelector('.fxb-scroll'),
      free: (t, ms) => ms < RESTED || !t.closest('.fxb-tile, .fxb-card'),
      begin: () => { const page = document.getElementById('inspector'); if (page && page.getAnimations) page.getAnimations().forEach(a => { if (a.id === 'mo1r-list') a.cancel(); }); },
      close: () => { if (root.classList.contains('hidden')) return; root.classList.remove('fxb-mo1r'); if (root._fxExit) root._fxExit(); },
    });
  }
  FM.fxSheet = function (root, on) {
    if (!root) return false;
    const sheet = on !== false;
    root.classList.toggle('fxb-sheet', sheet);
    if (FM._mo1rSeam) FM._mo1rSeam.browser(root, sheet);
    if (sheet) { sheetRoots.add(root); pulls(root); if (b4rWanted()) b4r(root, true); placeSheet(root); watchSheet(root); }
    else {
      sheetRoots.delete(root);
      unwatchSheet(root);
      root.classList.remove('fxb-in-inspector');
      ['--fxb-top', '--fxb-left', '--fxb-right', '--fxb-bottom'].forEach(k => root.style.removeProperty(k));
      if (b4rRoots.has(root)) b4r(root, false, true);
      _desk3Narrow = false;
    }
    return sheet;
  };
  FM._fxSheetPlace = placeSheet;
  const RECENTS_KEY = 'fm.fx.recents', FAV_KEY = 'fm.fx.fav', RECENTS_CAP = 8;
  let _into = null;
  let _intoNth = -1;
  function intoNow(layer) {
    if (!layer || !FM.isFxContainer(_into)) return null;
    const same = (layer.effects || []).filter(e => FM.isFxContainer(e) && e.fid === _into.fid && e.name === _into.name), at = same.indexOf(_into);
    if (at >= 0) { _intoNth = at; return _into; }
    if (same[_intoNth]) _into = same[_intoNth];
    return same[_intoNth] || null;
  }
  const PSEUDO = { _mask: 'Mask' };
  Object.setPrototypeOf(PSEUDO, null);
  function knownId(id) { const r = FM.fxRegistry.get(id); return !!(PSEUDO[id] || (r && !r.hidden)); }
  const ID_ALIAS = { _objblur: 'objectblur' };
  Object.setPrototypeOf(ID_ALIAS, null);
  function readList(key) { try { const a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a.map(id => ID_ALIAS[id] || id).filter(knownId) : []; } catch (e) { return []; } }
  function writeList(key, arr) { try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {} }
  function pushRecent(id) { const a = readStored(RECENTS_KEY).filter(x => x !== id); a.unshift(id); writeList(RECENTS_KEY, a.slice(0, RECENTS_CAP)); }
  function isFav(id) { return readList(FAV_KEY).indexOf(id) >= 0; }
  function readStored(key) { try { const a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a.filter(id => typeof id === 'string').map(id => ID_ALIAS[id] || id) : []; } catch (e) { return []; } }
  function toggleFav(id) { const a = readStored(FAV_KEY); const on = a.indexOf(id) < 0; writeList(FAV_KEY, on ? a.concat([id]) : a.filter(x => x !== id)); return on; }
  function emStar(star, on) {
    if (!(FM._fullLook && FM._fullLook() && FM.drawnIcon)) return;
    const d = FM.drawnIcon(on ? 'star' : 'starOff');
    if (!d) return;
    star.textContent = '';
    star.appendChild(d);
    star.setAttribute('data-em', on ? 'star' : 'starOff');
  }
  function emFaves(grab) {
    if (!(FM._fullLook && FM._fullLook() && FM.drawnIcon && FM.ICON)) return;
    const chev = grab.querySelector('.fxb-favmore-chev'), star = grab.querySelector('.fxb-favmore-star'), d = FM.drawnIcon('caret');
    if (chev && d) { chev.textContent = ''; chev.appendChild(d); chev.setAttribute('data-em', 'caret'); }
    if (star && FM.ICON.star) {
      star.innerHTML = FM.ICON.star;
      star.setAttribute('stroke', 'currentColor'); star.setAttribute('stroke-width', '1.6'); star.setAttribute('stroke-linejoin', 'round');
      star.setAttribute('data-em', 'star');
    }
  }
  function emArrows(btn) {
    if (!btn || !(FM._fullLook && FM._fullLook() && FM.drawSignIn)) return btn;
    FM.drawSignIn(btn, '‹', 'back', 'fm-ic-sign fxb-chev');
    FM.drawSignIn(btn, '›', 'next', 'fm-ic-sign fxb-chev');
    return btn;
  }
  function emSort(span, inv) {
    if (!span || !(FM._fullLook && FM._fullLook() && FM.drawnIcon)) return;
    const name = inv ? 'sortUp' : 'sortDown', d = FM.drawnIcon(name);
    if (!d) return;
    span.textContent = '';
    span.appendChild(d);
    span.setAttribute('data-em', name);
  }
  function starFor(id, onStarChange) {
    const star = el('span', 'fxb-star' + (isFav(id) ? ' on' : '')); star.textContent = '★';
    star.title = 'Favourite';
    emStar(star, isFav(id));
    star.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = toggleFav(id);
      star.classList.toggle('on', on);
      emStar(star, on);
      if (FM.fxBrowser.isOpen()) FM.fxBrowser.starred(); else if (onStarChange) onStarChange();
    });
    return star;
  }

  let root, scrollEl, searchInput, _layer, autoTimer = 0, autoPauseUntil = 0, _searchDebounce = 0;
  function thumb(reg) {
    const t = el('div', 'fxb-thumb'); t.dataset.cat = reg.category;
    t.appendChild(el('span', 'fxb-thumb-glyph', (reg.label || '?').slice(0, 1).toUpperCase()));
    const cv = el('canvas', 'fxb-thumb-cv');
    t.appendChild(cv);
    const tap = tapFor(reg.type);
    if (tap && FM.fxThumbs && FM.fxThumbs.mountPreset) FM.fxThumbs.mountPreset(cv, tap, null);
    else if (FM.fxThumbs) FM.fxThumbs.mount(cv, reg.type);
    return t;
  }
  function tapFor(type) { const P = FM.effectPresets; return P && P.tapOf && (!FM.fullEditor || FM.fullEditor()) ? P.tapOf(type) : null; }
  FM._fxTapFor = tapFor;
  const tileSays = reg => { const tap = tapFor(reg.type); return reg.label + (tap ? ': ' + tap.name : ''); };
  function repaintTiles(reg) {
    if (root) root.querySelectorAll('[data-fxid="' + reg.id + '"]').forEach(e => { const th = e.querySelector(':scope > .fxb-thumb'); if (th) { th.replaceWith(thumb(reg)); e.title = tileSays(reg); } });
    document.querySelectorAll('#inspector [data-tile="' + reg.id + '"]').forEach(th => th.replaceWith(FM.fxBrowser.thumbFor(reg.id)));
    if (_picked.indexOf(reg.id) >= 0) restartPreview();
  }
  function addEffect(id, preset, quiet, seed) {
    const layer = (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null;
    if (!layer) { FM.fxBrowser.close(); return; }
    let inst;
    if (preset && FM.effectPresets) {
      const st = layer.start || 0, du = layer.duration || 0;
      const ph = (!_held && typeof _anchorTime === 'number') ? _anchorTime : ((typeof FM.time === 'number') ? FM.time : st);
      const anchor = (ph >= st && ph < st + du - 0.01) ? ph : st;
      inst = FM.effectPresets.makeInstance(preset, anchor, st);
    } else if (seed) {
      inst = JSON.parse(JSON.stringify(seed));
    } else {
      inst = FM.fxRegistry.newInstance(id, layer);
    }
    FM.fxRegistry.hitHere(inst, layer, (!_held && typeof _anchorTime === 'number') ? _anchorTime : (FM.time || 0));
    if (!inst || !FM.fxRegistry.supportsLayer(id, layer)) {
      const reg = FM.fxRegistry.get(id);
      let msg;
      if (layer.type === 'adjustment') msg = 'Adjustment layers only do colour, blur & pixel grades. Add this to the layer itself';
      else if (layer.type === 'camera') msg = 'A camera has no picture. Effects can’t apply to it';
      else if (layer.type === 'null') msg = 'A Controller has no picture. It takes the effects that move a layer';
      else msg = 'That effect needs ' + (reg && reg.appliesTo === 'text' ? 'a text layer' : 'a video or image layer');
      if (FM.toast) FM.toast(msg, 2000);
      return;
    }
    if (!layer.effects) layer.effects = [];
    const box = intoNow(layer);
    if (box && FM.isFxContainer(inst)) { if (FM.toast) FM.toast('A filter can’t hold another filter', 1800); return; }
    const dest = box ? box.effects : layer.effects;
    if (box) dest.forEach(e => { e._expanded = false; }); else FM.foldFxRows(layer);
    inst._expanded = true;
    dest.push(inst);
    pushRecent(id);
    if (quiet) return true;
    FM.fxBrowser.close();
    if (FM.inspector) {
      if (FM.inspector.openCategory) FM.inspector.openCategory('effects');
      else FM.inspector.refresh();
      FM.inspector.showOpen();
    }
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.requestRender) FM.requestRender();
    if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Added ' + (FM.fxRegistry.get(id).label) + (preset ? ': ' + preset.name : ''), 1100);
  }
  const TAP_SLOP = 10, TAP_MS = 700;
  function tapOutToClose(view, closeView) {
    let x0 = 0, y0 = 0, t0 = 0, armed = false;
    view.addEventListener('pointerdown', (e) => {
      armed = !(e.target.closest && e.target.closest('button, a, input, textarea, select, label, canvas'));
      x0 = e.clientX; y0 = e.clientY; t0 = perfNow();
    });
    view.addEventListener('pointercancel', () => { armed = false; });
    view.addEventListener('pointerup', (e) => {
      if (!armed) return;
      armed = false;
      if (Math.abs(e.clientX - x0) > TAP_SLOP || Math.abs(e.clientY - y0) > TAP_SLOP) return;
      if (perfNow() - t0 > TAP_MS) return;
      closeView();
    });
  }
  const LP_MS = 420, LP_SLOP = 10;
  const evTime = (e) => (e && e.timeStamp > 0 ? e.timeStamp : perfNow());
  function attachLongPress(elm, reg) {
    let timer = 0, x0 = 0, y0 = 0, t0 = 0, down = false;
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const end = () => { clear(); down = false; };
    const fire = () => {
      end(); elm._lpFired = true;
      if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
      openPresets(reg, elm);
    };
    elm.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('.fxb-star')) return;
      x0 = e.clientX; y0 = e.clientY; t0 = evTime(e); down = true; elm._lpFired = false;
      clear();
      timer = setTimeout(() => { timer = setTimeout(() => { timer = 0; if (down) fire(); }, 0); }, LP_MS);
    });
    elm.addEventListener('pointermove', (e) => { if (down && (Math.abs(e.clientX - x0) > LP_SLOP || Math.abs(e.clientY - y0) > LP_SLOP)) end(); });
    elm.addEventListener('pointerup', (e) => { const held = down && evTime(e) - t0 >= LP_MS; end(); if (held) fire(); });
    elm.addEventListener('pointercancel', end);
    elm.addEventListener('pointerleave', end);
    elm.addEventListener('contextmenu', (e) => { e.preventDefault(); end(); if (!elm._lpFired) { elm._lpFired = true; openPresets(reg, elm); } });
  }
  const M5_HOLD_MS = 360, M5_HOVER_MS = 250, M5_SLOP = 10;
  const M5_PLUS = 'M12 5v14M5 12h14';
  let _m5 = null;
  function m5Look() { const look = (FM.newLook && FM.newLook.on) ? FM.newLook.on() : ''; return look === 'cutline' || look === 'light'; }
  function m5Desk() { return !!(root && root.classList.contains('fxb-b4r')); }
  function m5Up() { return !!(root && root.isConnected && !root.classList.contains('hidden') && !root.style.translate); }
  function m5Stage(reg, kind) {
    const box = el('div', 'fxb-m5-stage'); box.setAttribute('aria-hidden', 'true');
    const live = el('span', 'fxb-m5-live'); live.appendChild(el('i', null)); live.appendChild(document.createTextNode('Trying ' + reg.label));
    box.appendChild(live);
    box.dataset.kind = kind;
    const m = document.getElementById('main') || document.getElementById('preview');
    const r = m ? m.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, bottom: window.innerHeight };
    let bottom = r.bottom;
    if (!m5Desk() && root) { const t = root.getBoundingClientRect().top; if (t > r.top && t < bottom) bottom = t; }
    box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = Math.max(0, bottom - r.top) + 'px';
    document.body.appendChild(box);
    return box;
  }
  function m5Plus() {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('class', 'fxb-m5-plus'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    p.setAttribute('d', M5_PLUS); s.appendChild(p);
    return s;
  }
  function m5Card(elm, reg) {
    const scrim = el('div', 'fxb-m5-scrim'); scrim.setAttribute('aria-hidden', 'true');
    const card = el('div', 'fxb-m5-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', reg.label);
    const big = el('div', 'fxb-m5-big'), src = elm.querySelector('.fxb-thumb-cv'), well = src ? null : elm.querySelector('.tfx-well'), cv = el('canvas', 'fxb-m5-cv');
    big.appendChild(well ? well.cloneNode(true) : cv); card.appendChild(big);
    const at = FM.fxRegistry.byCategory(reg.category).findIndex(r => r && r.id === reg.id);
    if (at >= 0) { const no = el('span', 'fxb-m5-no', String(at + 1).padStart(2, '0')); no.setAttribute('aria-hidden', 'true'); big.appendChild(no); }
    const fav = isFav(reg.id), st = el('button', 'fxb-m5-star' + (fav ? ' on' : ''), '★'); st.type = 'button'; st.dataset.m5 = 'star';
    emStar(st, fav);
    st.setAttribute('aria-label', fav ? 'Remove ' + reg.label + ' from favourites' : 'Favourite ' + reg.label);
    big.appendChild(st);
    const bd = el('div', 'fxb-m5-bd');
    bd.appendChild(el('span', 'fxb-m5-nm', reg.label));
    const acts = el('div', 'fxb-m5-acts');
    if (FM.effectPresets) { const ps = el('button', 'fxb-m5-ps', 'Presets'); ps.type = 'button'; ps.dataset.m5 = 'presets'; acts.appendChild(ps); }
    const ad = el('button', 'fxb-m5-ad'); ad.type = 'button'; ad.dataset.m5 = 'add';
    ad.appendChild(m5Plus()); ad.appendChild(el('span', 'fxb-m5-adw', 'Add ' + reg.label));
    acts.appendChild(ad); bd.appendChild(acts); card.appendChild(bd);
    root.appendChild(scrim); root.appendChild(card);
    return { card: card, scrim: scrim, cv: cv, src: src };
  }
  function m5Tick() {
    const h = _m5; if (!h) return;
    if (!m5Up()) { m5Drop(); return; }
    if (!h.elm.isConnected) { m5End('cancel'); return; }
    if (h.cv && h.src && h.src.width > 0 && h.src.height > 0) {
      try {
        const dpr = window.devicePixelRatio || 1, w = Math.max(1, Math.round(h.cv.clientWidth * dpr)), hh = Math.max(1, Math.round(h.cv.clientHeight * dpr));
        if (h.cv.width !== w) h.cv.width = w;
        if (h.cv.height !== hh) h.cv.height = hh;
        const sw = h.src.width, sh = h.src.height, k = Math.max(w / sw, hh / sh), cw = w / k, ch = hh / k;
        h.cv.getContext('2d').drawImage(h.src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, hh);
      } catch (e) { }
    }
    h.raf = requestAnimationFrame(m5Tick);
  }
  function m5Visuals(h) {
    if (h.raf) cancelAnimationFrame(h.raf);
    [h.card, h.scrim, h.stage].forEach(n => { if (n && n.parentNode) n.parentNode.removeChild(n); });
    (h.frozen || []).forEach(f => { f[0].style.overflow = f[1]; });
    if (h.elm) h.elm.classList.remove('fxb-m5-src');
  }
  function m5Drop() { const h = _m5; _m5 = null; if (h) m5Visuals(h); }
  function m5Leave() { const h = _m5; if (!h) return; m5Drop(); _picked = h.was; }
  function m5Show(kind) {
    const L = kind === 'hover' && (_paused || _held) ? liveLayer() : null; if (!L) { restartPreview(); return; }
    FM._fxPreview = { id: L.id, list: previewStack(L) }; if (FM.requestRender) FM.requestRender();
  }
  function m5Begin(kind, elm, reg) {
    if (_m5) m5End('cancel');
    if (!m5Up() || !reg || !FM.fxRegistry.get(reg.id)) return;
    const h = { kind: kind, id: reg.id, reg: reg, elm: elm, was: _picked.slice(), card: null, scrim: null, stage: null, cv: null, src: null, raf: 0 };
    _m5 = h;
    if (_picked.indexOf(reg.id) < 0) _picked.push(reg.id);
    try { m5Show(kind); } catch (e) {}
    elm.classList.add('fxb-m5-src');
    h.stage = m5Stage(reg, kind);
    if (kind === 'hold') {
      Object.assign(h, m5Card(elm, reg));
      h.frozen = [];
      for (let n = elm.parentElement; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowX + ' ' + cs.overflowY)) { h.frozen.push([n, n.style.overflow]); n.style.overflow = 'hidden'; }
        if (n === root) break;
      }
    }
    h.raf = requestAnimationFrame(m5Tick);
  }
  function m5End(how) {
    const h = _m5; if (!h) return;
    _m5 = null;
    m5Visuals(h);
    _picked = h.was;
    paintPicks();
    if (how === 'add') { commitPicks(h.was.indexOf(h.id) >= 0 ? undefined : { id: h.id, preset: tapFor(h.id) }); return; }
    try { m5Show(h.kind); } catch (e) {}
    if (how === 'presets') openPresets(h.reg);
    if (how === 'star') { toggleFav(h.id); FM.fxBrowser.starred(); }
  }
  function m5Where(x, y) {
    const h = _m5; if (!h) return 'cancel';
    const at = document.elementFromPoint(x, y);
    const b = (at && at.closest) ? at.closest('[data-m5]') : null;
    if (b && h.card && h.card.contains(b)) return b.dataset.m5;
    if (at && ((h.card && h.card.contains(at)) || h.elm.contains(at))) return 'add';
    return 'cancel';
  }
  function m5Track(x, y) {
    const h = _m5; if (!h || !h.card) return;
    const w = m5Where(x, y);
    h.card.querySelectorAll('[data-m5]').forEach(b => b.classList.toggle('hot', b.dataset.m5 === w));
    h.card.classList.toggle('off', w === 'cancel');
  }
  function m5Settle() { if (_m5 && _m5.kind === 'hover') m5End('cancel'); }
  function m5Attach(elm, reg) {
    if (!elm || !reg || PSEUDO[reg.id]) return;
    let timer = 0, x0 = 0, y0 = 0, pid = null, hov = 0;
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const mine = kind => !!(_m5 && _m5.elm === elm && _m5.kind === kind);
    elm.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || (e.button && e.button !== 0) || !m5Look() || m5Desk() || !sheetMode()) return;
      if (e.target && e.target.closest && e.target.closest('.fxb-star')) return;
      elm._lpFired = false;
      x0 = e.clientX; y0 = e.clientY; pid = e.pointerId; clear();
      timer = setTimeout(() => { timer = 0; if (pid != null && elm.isConnected) m5Begin('hold', elm, reg); }, M5_HOLD_MS);
    });
    elm.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (timer && (Math.abs(e.clientX - x0) > M5_SLOP || Math.abs(e.clientY - y0) > M5_SLOP)) { clear(); pid = null; return; }
      if (mine('hold')) m5Track(e.clientX, e.clientY);
    });
    elm.addEventListener('pointerup', e => {
      if (e.pointerId !== pid) return;
      clear(); pid = null;
      if (!mine('hold')) return;
      elm._lpFired = true;
      m5End(m5Where(e.clientX, e.clientY));
    });
    elm.addEventListener('pointercancel', e => { if (e.pointerId !== pid) return; clear(); pid = null; if (mine('hold')) _m5.touch = true; });
    elm.addEventListener('touchmove', e => { const t = e.touches && e.touches[0]; if (t && mine('hold') && _m5.touch) m5Track(t.clientX, t.clientY); }, { passive: true });
    elm.addEventListener('touchend', e => { const t = e.changedTouches && e.changedTouches[0]; if (!t || !mine('hold') || !_m5.touch) return; elm._lpFired = true; m5End(m5Where(t.clientX, t.clientY)); }, { passive: true });
    elm.addEventListener('touchcancel', () => { if (mine('hold')) m5End('cancel'); }, { passive: true });
    elm.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || !m5Look() || !m5Desk()) return;
      clearTimeout(hov);
      hov = setTimeout(() => { hov = 0; if (elm.isConnected && m5Up() && !mine('hover')) m5Begin('hover', elm, reg); }, M5_HOVER_MS);
    });
    elm.addEventListener('pointerleave', () => { clearTimeout(hov); hov = 0; if (mine('hover')) m5End('cancel'); });
  }
  FM._fxM5 = { state: function () { return _m5 ? { kind: _m5.kind, id: _m5.id } : null; }, begin: function (kind, elm, id) { const reg = FM.fxRegistry.get(id); if (reg) m5Begin(kind, elm, reg); }, end: function (how) { m5End(how); }, where: function (x, y) { return m5Where(x, y); } };
  FM._fxM5.drop = function () { m5Drop(); };
  FM._fxM5.commit = function (tail) { commitPicks(tail); };
  let _picked = [];
  const sheetMode = () => !!(root && root.classList.contains('fxb-sheet'));
  function pickIndex(id) { return _picked.indexOf(id); }
  function paintPick(elm) {
    const n = (_m5 ? _m5.was : _picked).indexOf(elm.dataset.fxid);
    let b = elm.querySelector('.fxb-pick');
    if (n < 0) { if (b) b.remove(); elm.classList.remove('is-picked'); return; }
    if (!b) { b = el('span', 'fxb-pick'); elm.appendChild(b); }
    b.textContent = String(n + 1);
    elm.classList.add('is-picked');
  }
  function paintPicks() {
    if (!root) return;
    root.querySelectorAll('[data-fxid]').forEach(paintPick);
    const bar = root.querySelector(':scope > .fxb-commit');
    if (bar) {
      bar.classList.toggle('hidden', !_picked.length);
      const btn = bar.querySelector('.fxb-commit-go');
      if (btn) btn.textContent = _picked.length === 1 ? 'Add 1 effect' : 'Add ' + _picked.length + ' effects';
    }
  }
  let _loopTimer = 0, _isoWas = null, _isoHeld = false, _loopFrom = 0, _loopGen = 0;
  let _anchorTime = null, _anchorScene = null;
  let _held = false;
  let _paused = false;
  function holdLoop() {
    if (_held || (!_loopTimer && !_paused)) return;
    _held = true; _paused = false;
    _loopGen++; clearTimeout(_loopTimer); _loopTimer = 0;
    if (FM._pacedWait) FM._pacedWait(0);
    settleFades(FM._fxPreview && FM._fxPreview.list);
    if (typeof _anchorTime === 'number' && _anchorScene === FM.scene && FM.setTime) { try { FM.setTime(_anchorTime); } catch (e) { } }
  }
  function rePark() {
    if (!_held) return;
    _held = false;
    if (_anchorScene && _anchorScene === FM.scene && typeof FM.time === 'number') _anchorTime = FM.time;
  }
  function stopPreview(backTo) {
    rePark(); _paused = false;
    _loopGen++;
    if (_loopTimer) { clearTimeout(_loopTimer); _loopTimer = 0; }
    if (FM._pacedWait) FM._pacedWait(0);
    FM._fxPreview = null;
    if (_isoHeld) { FM.isolate = _isoWas; _isoWas = null; _isoHeld = false; }
    try {
      if (typeof backTo === 'number' && FM.setTime) FM.setTime(backTo);
      else if (FM.refreshCanvas) FM.refreshCanvas();
      else if (FM.setTime) FM.setTime(FM.time);
    } catch (e) { }
  }
  function previewStack(layer) {
    const L = layer || liveLayer();
    const one = id => { const tap = L ? tapFor(id) : null; return tap ? FM.effectPresets.makeInstance(tap, L.start || 0, L.start || 0) : FM.fxRegistry.newInstance(id, L); };
    return _picked.map(id => (PSEUDO[id] ? null : one(id))).filter(Boolean);
  }
  const PREVIEW_FADE = { gradientoverlay: { key: 'amount', lo: 0.2, hi: 1, period: 3 } };
  const _fadeRest = new WeakMap();
  function fadeAt(f, ms) {
    const ph = ((ms / 1000) % f.period) / f.period;
    return Math.round((f.lo + (f.hi - f.lo) * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI))) * 1000) / 1000;
  }
  const fadeOf = inst => inst && inst.params && !tapFor(inst.type) ? PREVIEW_FADE[inst.type] : null;
  function fadePreview(ms) {
    const list = FM._fxPreview && FM._fxPreview.list;
    if (!list || reducedMotion()) return;
    list.forEach(inst => {
      const f = fadeOf(inst);
      if (!f) return;
      if (!_fadeRest.has(inst)) _fadeRest.set(inst, inst.params[f.key]);
      inst.params[f.key] = fadeAt(f, ms);
    });
  }
  function settleFades(list) {
    (list || []).forEach(inst => {
      const f = inst && PREVIEW_FADE[inst.type];
      if (f && inst.params && _fadeRest.has(inst)) inst.params[f.key] = _fadeRest.get(inst);
    });
  }
  FM._fxPreviewFade = PREVIEW_FADE;
  FM._fxWave = fadePreview;
  const STILL_KERNELS = { softskin: 1, oilpaint: 1 };
  FM._fxRestOff = false;
  let _loopRest = false, _loopDrawn = 0;
  function stillKernels(list, kind) { return (list || []).every(f => !!f && (STILL_KERNELS[f.type] === 1 || (!!kind && noClock(f, kind)))); }
  function noClock(f, kind) {
    const K = FM._still, p = f.params || {}; if (f.enabled === false || f.type === 'penmask') return true;
    if (Array.isArray(f.effects)) return p.strength === 0 || (!p.grain && stillKernels(f.effects, kind));
    return !!((FM.CSS_FX && FM.CSS_FX[f.type]) || (K && ((K.fx && K.fx[f.type]) || (K.under && K.under[f.type]) || (K.loops && K.loops[f.type]))));
  }
  function unkeyed(o, kind) {
    const seen = new Set();
    const walk = v => {
      if (!v || typeof v !== 'object' || ArrayBuffer.isView(v) || seen.has(v)) return true;
      seen.add(v);
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (!walk(v[i])) return false; return true; }
      const pr = Object.getPrototypeOf(v);
      if (pr !== Object.prototype && pr !== null) return true;
      if (Array.isArray(v.kf)) return false;
      if (kind && v.enabled === false) return true;
      for (const k in v) if (k.charCodeAt(0) !== 95 && !walk(v[k])) return false;
      return true;
    };
    try { return walk(o); } catch (err) { return false; }
  }
  function plainTitle(L) {
    if (typeof FM.textHasAnim !== 'function' || FM.textHasAnim(L)) return false;
    try {
      if (!document.fonts || typeof document.fonts.check !== 'function') return false;
      const font = (L.italic ? 'italic ' : '') + (L.bold ? '700 ' : '') + (L.fontSize || 96) + 'px ' + (L.fontFamily || 'sans-serif');
      return document.fonts.check(font, String(L.text || '') || ' ');
    } catch (err) { return false; }
  }
  function stillOnStage(L, lo, hi, kind) {
    if (!L) return true;
    const s = +L.start, e = s + (+L.duration), tr = L.trIn, td = tr ? +tr.d : 0;
    if (td > 0 && s - td / 2 < hi && s + td / 2 > lo) return false;
    if (kind && (!L.visible || FM.groupHidden(L))) return true;
    if (s >= hi || e <= lo) return true;
    if (L.type === 'video' && !(L.effects || []).length && !(L.behaviors && L.behaviors.length) && FM.noPicture && FM.noPicture(L)) return true;
    if (L.type !== 'image' && L.type !== 'shape' && L.type !== 'text') return false;
    if (!(s <= lo && e >= hi) || L.parent || tr || (L.behaviors || []).some(b => !kind || !b || b.enabled !== false) || (L.wiggle && L.wiggle.enabled)) return false;
    if (L.captions && L.captions.length) return false;
    if (L.type === 'image') {
      if (L.stroke && L.stroke.enabled) return false;
      const m = FM.media && FM.media.get ? FM.media.get(L.id) : null, f = m && m.file;
      if (!m || m.anim || m._gifBack || (f && (f.type === 'image/gif' || /\.gif$/i.test(f.name || '')))) return false;
    }
    if (L.type === 'text' && !plainTitle(L)) return false;
    return stillKernels(L.effects, kind) && unkeyed(L, kind);
  }
  function heavyHere(lo, hi) {
    const has = list => (list || []).some(f => !!f && STILL_KERNELS[f.type] === 1);
    if (FM._fxPreview && has(FM._fxPreview.list)) return true;
    return FM.scene.layers.some(L => !!L && +L.start < hi && +L.start + (+L.duration) > lo && has(L.effects));
  }
  function previewStill(lo, hi) {
    if (FM._fxRestOff || FM.playing || FM.onionSkin || !FM.scene || !Array.isArray(FM.scene.layers)) return false;
    if (FM._fxPreview && !(stillKernels(FM._fxPreview.list) && unkeyed(FM._fxPreview.list))) return false;
    return heavyHere(lo, hi) && FM.scene.layers.every(L => stillOnStage(L, lo, hi));
  }
  FM._fxPreviewStill = previewStill;
  function nothingMoves(lo, hi) {
    const P = (FM._fxPreview && FM._fxPreview.list) || [];
    if (FM.onionSkin || !FM.scene || !Array.isArray(FM.scene.layers) || P.some(f => fadeOf(f) && !reducedMotion())) return false;
    try { return stillKernels(P, true) && unkeyed(P) && FM.scene.layers.every(L => stillOnStage(L, lo, hi, true)); } catch (e) { return false; }
  }
  function restartPreview() {
    if (!sheetMode()) return;
    const layer = (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null;
    if (!layer) return;
    rePark(); _paused = false;
    FM._fxPreview = { id: layer.id, list: previewStack(layer) };
    if (!_isoHeld) { _isoWas = FM.isolate || null; _isoHeld = true; }
    FM.isolate = null;
    if (FM.playing && FM.pause) FM.pause();
    const st = layer.start || 0, du = Math.max(0.25, layer.duration || 0);
    _loopFrom = Date.now();
    if (_loopTimer) { clearTimeout(_loopTimer); _loopTimer = 0; }
    const gen = ++_loopGen;
    let spent = 0, frameEnd = 0, busyAt = 0, extended = false, threw = null, drawnAt = NaN, calm = false;
    _loopRest = false;
    const cannotMove = () => { try { return !!sheetMode() && previewStill(st, st + du); } catch (e) { return false; } };
    const t00 = performance.now();
    calm = cannotMove();
    try { if (FM.setTime) FM.setTime(st); }
    catch (e) { threw = e; }
    drawnAt = threw ? NaN : FM.time;
    spent = performance.now() - t00; frameEnd = performance.now();
    fadePreview(0);
    const FRAME = 1000 / 24, PACE_CAP = 400;
    const queued = () => (FM._queuedRenderMs ? FM._queuedRenderMs() : 0);
    const book = ms => {
      if (FM._pacedWait) FM._pacedWait(ms);
      _loopTimer = setTimeout(frame, ms);
    };
    const arm = () => { busyAt = queued(); book(Math.min(PACE_CAP, Math.max(FRAME - spent, spent))); };
    const frame = () => {
      if (gen !== _loopGen) return;
      _loopTimer = 0;
      const now = cannotMove();
      if (now && calm && FM.time === drawnAt && drawnAt >= st && drawnAt < st + (+layer.duration || 0)) {
        if (!_loopRest) { _loopRest = true; if (FM._pacedWait) FM._pacedWait(0); }
        busyAt = queued();
        _loopTimer = setTimeout(frame, FRAME);
        return;
      }
      _loopRest = false;
      const extra = queued() - busyAt;
      const owed = Math.min(PACE_CAP, spent + extra) - ((performance.now() - frameEnd) - extra);
      if (!extended && extra > 1 && owed > 4) { extended = true; busyAt = queued(); book(owed); return; }
      extended = false; calm = now;
      const t0 = performance.now();
      let drew = false;
      try {
        if (sheetMode() && FM.setTime) {
          _loopDrawn++;
          fadePreview(Date.now() - _loopFrom);
          FM.setTime(st + (((Date.now() - _loopFrom) / 1000) % du));
        }
        drew = true;
      } finally {
        drawnAt = drew ? FM.time : NaN;
        spent = performance.now() - t0; frameEnd = performance.now();
        if (gen === _loopGen) arm();
      }
    };
    arm();
    if (threw) throw threw;
  }
  FM._fxPreviewLoop = () => ({ booked: !!_loopTimer, gen: _loopGen, held: _held, paused: _paused });
  FM._fxPreviewRest = () => ({ rest: _loopRest && !!_loopTimer, drawn: _loopDrawn });
  function togglePick(id) {
    const i = pickIndex(id);
    if (i >= 0) _picked.splice(i, 1); else _picked.push(id);
    paintPicks();
    restartPreview();
  }
  const KEEP_KEY = 'fm.fx.keepPreviewValues';
  function keepValues() { try { return localStorage.getItem(KEEP_KEY) === '1'; } catch (e) { return false; } }
  function setKeepValues(on) { try { localStorage.setItem(KEEP_KEY, on ? '1' : '0'); } catch (e) {} }
  FM._fxKeepValues = keepValues;
  function commitPicks(last, stay) {
    m5Leave();
    const list = _picked.slice();
    const tail = (last && typeof last.id === 'string') ? last : null;
    const shown = (FM._fxPreview && FM._fxPreview.list) ? FM._fxPreview.list.slice() : [];
    settleFades(shown);
    const keep = keepValues();
    _picked = [];
    stopPreview();
    if (!list.length && !tail) { FM.fxBrowser.close(); return; }
    let added = 0, mask = ''; const on = _layer && _layer.id;
    if (FM.history && FM.history.mute) FM.history.mute();
    try {
    list.forEach((id, i) => {
      if (PSEUDO[id]) { const made = PSEUDO_ACTION[id] && PSEUDO_ACTION[id](true); if (made) { added++; mask = made; } return; }
      const own = tail && tail.id === id;
      const seed = keep && !own ? (shown.find(sh => sh && (sh.type === id || sh.id === id)) || null) : null;
      if (addEffect(id, own ? tail.preset || null : tapFor(id), true, seed)) added++;
    });
    if (tail && list.indexOf(tail.id) < 0 && addEffect(tail.id, tail.preset || null, true)) added++;
    } finally { if (FM.history && FM.history.unmute) FM.history.unmute(); }
    if (!stay) {
    FM.fxBrowser.close();
    if (FM.inspector) { if (FM.inspector.openCategory) FM.inspector.openCategory('effects'); else FM.inspector.refresh(); }
    }
    if (FM.refreshAll) FM.refreshAll();
    if (added && !stay && FM.inspector) FM.inspector.showOpen();
    if (FM.history && FM.history.commit) FM.history.commit();
    if (mask && !stay && !tail && list.length === 1 && FM.maskTool && FM.maskTool.open) { FM.maskTool.open(on, mask); return; }
    if (FM.toast && added) FM.toast(added === 1 ? 'Added 1 effect' : 'Added ' + added + ' effects', 1500);
  }
  FM._fxPicks = () => _picked.slice();
  function guardedAdd(elm, id) {
    elm.dataset.fxid = id;
    paintPick(elm);
    return () => {
      if (elm._lpFired) { elm._lpFired = false; return; }
      m5Settle();
      if (sheetMode()) { togglePick(id); return; }
      addEffect(id, tapFor(id));
    };
  }
  function addMaskFromBrowser(quiet) {
    const layer = (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null;
    if (!layer) { if (!quiet) FM.fxBrowser.close(); return; }
    if (['shape', 'text', 'image', 'video', 'adjustment'].indexOf(layer.type) < 0) {
      if (FM.toast) FM.toast('Masks need a layer with pixels. Camera/controller/group can’t be masked', 1900);
      return;
    }
    if (!Array.isArray(layer.masks)) layer.masks = [];
    const m = (FM.masks && FM.masks.make) ? FM.masks.make('add')
      : { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), enabled: true, mode: 'add', feather: 0, opacity: 1, invert: false, closed: true, path: [] };
    layer.masks.push(m);
    if (layer.type !== 'adjustment') { if (!Array.isArray(layer.effects)) layer.effects = []; layer.effects.push({ type: 'penmask', maskId: m.id }); }
    if (!quiet) FM.fxBrowser.close();
    if (FM.inspector) FM.inspector.refresh();
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
    if (!quiet && FM.maskTool && FM.maskTool.open) FM.maskTool.open(layer.id, m.id);
    return m.id;
  }
  function maskTile(onStarChange) {
    const wrap = el('button', 'fxb-tile'); wrap.title = 'Mask: draw a shape that reveals part of this layer';
    const t = el('div', 'fxb-thumb'); t.dataset.cat = 'matte';
    const cv = el('canvas', 'fxb-thumb-cv'); cv.width = 192; cv.height = 192;
    const g = cv.getContext('2d'); g.scale(2, 2);
    g.fillStyle = '#1c2536'; g.fillRect(0, 0, 96, 96);
    g.fillStyle = '#2fd0b5';
    g.beginPath(); g.rect(12, 20, 72, 56); g.arc(48, 48, 20, 0, Math.PI * 2, true); g.fill('evenodd');
    g.setLineDash([4, 3]); g.strokeStyle = '#e8ecf4'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(48, 48, 20, 0, Math.PI * 2); g.stroke();
    cv.classList.add('ready');
    t.appendChild(cv);
    wrap.appendChild(t);
    wrap.appendChild(el('span', 'fxb-tile-name', 'Mask'));
    wrap.appendChild(starFor('_mask', onStarChange));
    wrap.dataset.fxid = '_mask';
    paintPick(wrap);
    wrap.addEventListener('click', () => { m5Settle(); if (sheetMode()) togglePick('_mask'); else addMaskFromBrowser(); });
    return wrap;
  }
  const PSEUDO_TILES = { _mask: maskTile };
  const PSEUDO_ACTION = { _mask: addMaskFromBrowser };
  Object.setPrototypeOf(PSEUDO_ACTION, null);
  Object.setPrototypeOf(PSEUDO_TILES, null);
  function tileForId(id, onStarChange) {
    if (PSEUDO_TILES[id]) return PSEUDO_TILES[id](onStarChange);
    const reg = FM.fxRegistry.get(id);
    return reg ? tile(reg, onStarChange) : null;
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { if (FM.toast) FM.toast('Copy failed. Export from a saved preset later', 1800); }
    ta.remove();
  }
  function liveLayer() { return (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null; }
  function addFromSheet(id, preset) {
    if (_picked.length) { commitPicks({ id: id, preset: preset || null }); return; }
    addEffect(id, preset);
  }
  FM._fxOpenPresets = function (reg) { return openPresets(reg); };
  function openPresets(reg, tile) {
    if (_m5) { if (_m5.kind === 'hold') return; m5End('cancel'); }
    if (!FM.effectPresets) return;
    const view = el('div', 'fxb-catview');
    _catDepth++; stopAuto();
    const closeView = () => {
      if (tile) tile._lpFired = false;
      const _t0 = performance.now(), _q0 = (FM.fxThumbs && FM.fxThumbs.queueState) ? FM.fxThumbs.queueState().queued : 0;
      view.remove(); if (--_catDepth <= 0) { _catDepth = 0; if (_featRow && _featRow.isConnected) startAuto(_featRow); }
      backReport((typeof cat !== 'undefined' && cat && cat.label) ? cat.label : (typeof reg !== 'undefined' && reg && reg.label) ? reg.label + ' presets' : 'Favourites', _t0, _q0);
    };
    tapOutToClose(view, closeView);
    view.appendChild(subTop(reg.label, closeView));
    const scroller = el('div', 'fxb-catview-scroll');
    const list = el('div', 'fxp-list');
    const target = liveLayer();
    const onLayer = !!(target && FM.fxThumbs && FM.fxThumbs.canPreviewLayer && FM.fxThumbs.canPreviewLayer(target, reg.type));
    const pools = FM.effectPresets.for(reg.type), choice = !!(FM.effectPresets.tapOf && (!FM.fullEditor || FM.fullEditor()) && (pools.mine.length || pools.shipped.length)), rings = [];
    const ringsSay = () => { const tap = tapFor(reg.type), id = tap ? tap.id : ''; rings.forEach(r => { r.row.classList.toggle('is-tap', r.id === id); r.ring.setAttribute('aria-pressed', r.id === id ? 'true' : 'false'); }); };
    function tapRing(row, name, id) {
      if (!choice) return;
      const ring = el('button', 'fxp-tap'); ring.type = 'button'; ring.title = 'A tap puts this one on'; ring.setAttribute('aria-label', 'A tap on ' + reg.label + ' puts on ' + name);
      ring.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16 9.6"/></svg>';
      const choose = e => {
        e.preventDefault(); e.stopPropagation(); if (ring.getAttribute('aria-pressed') === 'true') return;
        FM.effectPresets.setTap(reg.type, id); ringsSay(); if (FM.tick) FM.tick(); repaintTiles(reg);
      };
      ring.addEventListener('click', choose);
      row.insertBefore(ring, row.firstChild); row.querySelector('.fxp-name').appendChild(el('span', 'fxp-tap-w', 'On tap')); rings.push({ row, ring, id });
    }
    const noneLeft = () => {
      const left = FM.effectPresets.for(reg.type), mineHead = list.querySelector('.fxp-export'); if (left.mine.length) return;
      if (mineHead) mineHead.parentNode.remove(); if (left.shipped.length) return;
      rings.splice(0).forEach(r => { r.ring.remove(); r.row.classList.remove('is-tap'); }); list.querySelectorAll('.fxp-tap-w').forEach(w => w.remove());
      list.appendChild(el('div', 'fxb-empty', 'No presets yet'));
    };
    const nameOf = text => { const b = el('button', 'fxp-name', text); b.type = 'button'; return b; };
    function presetRow(preset, mine) {
      const row = el('div', 'fxp-row fxp-pick');
      const th = el('div', 'fxb-thumb fxp-thumb'); th.dataset.cat = reg.category;
      const cv = el('canvas', 'fxb-thumb-cv');
      th.appendChild(cv);
      if (FM.fxThumbs && FM.fxThumbs.mountPreset) FM.fxThumbs.mountPreset(cv, preset, onLayer ? target : null);
      row.appendChild(th);
      const txt = el('div', 'fxp-txt');
      const nameLine = nameOf(preset.name);
      nameLine.appendChild(el('span', 'fxp-dur', preset.dur > 0 ? (+preset.dur.toFixed(2)) + 's' : 'constant'));
      txt.appendChild(nameLine);
      if (preset.desc) row.title = preset.desc;
      row.appendChild(txt);
      if (mine) {
        const del = el('button', 'fxp-del', '✕'); del.type = 'button'; del.title = 'Delete this preset'; del.setAttribute('aria-label', 'Delete ' + preset.name);
        if (FM.drawnX) FM.drawnX(del, 16);
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          const names = row.contains(document.activeElement) ? Array.from(list.querySelectorAll('.fxp-pick .fxp-name')) : [], at = names.indexOf(nameLine), next = names[at + 1] || names[at - 1];
          FM.effectPresets.remove(preset.id);
          row.remove(); ringsSay(); repaintTiles(reg); noneLeft();
          if (next) next.focus({ preventScroll: true });
          if (FM.toast) FM.toast('Preset deleted', 1100);
        });
        row.appendChild(del);
      }
      row.addEventListener('click', () => addFromSheet(reg.id, preset));
      tapRing(row, preset.name, preset.id);
      return row;
    }
    const plain = el('div', 'fxp-row fxp-pick');
    const pth = el('div', 'fxb-thumb fxp-thumb'); pth.dataset.cat = reg.category;
    const pcv = el('canvas', 'fxb-thumb-cv'); pth.appendChild(pcv);
    if (FM.fxThumbs) {
      if (onLayer && FM.fxThumbs.mountLayerFx) FM.fxThumbs.mountLayerFx(pcv, reg.type, target);
      else FM.fxThumbs.mount(pcv, reg.type);
    }
    plain.appendChild(pth);
    const ptxt = el('div', 'fxp-txt');
    ptxt.appendChild(nameOf('Default'));
    plain.appendChild(ptxt);
    plain.addEventListener('click', () => addFromSheet(reg.id, null));
    tapRing(plain, 'Default', '');
    list.appendChild(plain);

    if (pools.mine.length) {
      const sec = el('div', 'fxb-sec-title fxp-sec', 'Your presets');
      const exp = el('button', 'fxp-export', 'Export all');
      exp.title = 'Copy all your presets as code';
      exp.addEventListener('click', (e) => {
        e.stopPropagation();
        const code = FM.effectPresets.exportCode();
        const done = () => { const n = FM.effectPresets.custom().length; if (FM.toast) FM.toast(n === 1 ? 'Preset copied' : n + ' presets copied', 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => fallbackCopy(code, done));
        else fallbackCopy(code, done);
      });
      sec.appendChild(exp);
      list.appendChild(sec);
      pools.mine.forEach(p => list.appendChild(presetRow(p, true)));
    }
    if (pools.shipped.length) {
      list.appendChild(el('div', 'fxb-sec-title fxp-sec', 'Presets'));
      pools.shipped.forEach(p => list.appendChild(presetRow(p, false)));
    }
    if (!pools.mine.length && !pools.shipped.length) {
      list.appendChild(el('div', 'fxb-empty', 'No presets yet'));
    }
    ringsSay();
    scroller.appendChild(list);
    view.appendChild(scroller);
    root.appendChild(view);
  }
  function needsSourceLayer(id) {
    let ps = null;
    try { ps = FM.fxRegistry.paramsOf(id); } catch (e) { return false; }
    if (!Array.isArray(ps)) return false;
    const src = ps.filter(function (p) { return p && p.type === 'layer'; });
    if (!src.length) return false;
    const _def = (FM.EFFECTS || []).find(function (d) { return d && d.type === id; });
    if (_def && _def.layerOptional) return false;
    let inst = null;
    try { inst = FM.fxRegistry.makeInstance(id); } catch (e) { return false; }
    if (!inst || !inst.params) return false;
    return src.every(function (p) { const v = inst.params[p.key]; return v === '' || v == null; });
  }
  FM._fxNeedsSource = needsSourceLayer;
  function tile(reg, onStarChange) {
    const wrap = el('button', 'fxb-tile'); wrap.title = tileSays(reg);
    wrap.appendChild(thumb(reg));
    wrap.appendChild(el('span', 'fxb-tile-name', reg.label));
    wrap.appendChild(starFor(reg.id, onStarChange));
    wrap.addEventListener('click', guardedAdd(wrap, reg.id));
    attachLongPress(wrap, reg);
    m5Attach(wrap, reg);
    return wrap;
  }
  const onLead = () => !!_layer && _layer.type === 'null', fitsHere = reg => !onLead() || FM.fxRegistry.supportsLayer(reg.id, _layer);
  function buildLead() {
    const sec = el('div', 'fxb-section'), grid = el('div', 'fxb-grid');
    sec.appendChild(el('div', 'fxb-sec-title', favCatLabel('move')));
    FM.fxRegistry.all().filter(fitsHere).forEach(reg => grid.appendChild(tile(reg, null)));
    sec.appendChild(grid); return sec;
  }
  function buildFeatured() {
    const sec = el('div', 'fxb-section');
    sec.appendChild(el('div', 'fxb-sec-title', 'New'));
    const row = el('div', 'fxb-featured');
    (FM.FX_FEATURED || []).map(id => FM.fxRegistry.get(id)).filter(Boolean)
      .filter(reg => !(FM.filters && FM.filters.get && FM.filters.get(reg.id)))
      .forEach(reg => {
      const card = el('button', 'fxb-card'); card.title = tileSays(reg);
      card.appendChild(thumb(reg));
      card.appendChild(el('div', 'fxb-card-name', reg.label));
      card.appendChild(starFor(reg.id, rerenderPaged));
      card.addEventListener('click', guardedAdd(card, reg.id));
      attachLongPress(card, reg);
      m5Attach(card, reg);
      row.appendChild(card);
    });
    FM.carouselPause(row, () => autoPauseUntil, (t) => { autoPauseUntil = t; });
    sec.appendChild(row);
    if (FM.railArrows) FM.railArrows(sec, row, { item: '.fxb-card', onPage: () => { autoPauseUntil = Math.max(autoPauseUntil, perfNow() + CAROUSEL_PAUSE_MS); } });
    return { sec: sec, row: row };
  }
  function buildPaged(rerender) {
    const sec = el('div', 'fxb-section fxb-recents');
    sec.appendChild(el('div', 'fxb-sec-title', 'Recents'));
    const recents = readList(RECENTS_KEY);
    const favs = readList(FAV_KEY);
    const hint = el('div', 'fxb-pullhint');
    hint.innerHTML = '<span class="fxb-pullhint-ico">★</span><span class="fxb-pullhint-txt">Faves</span>';
    sec.appendChild(hint);

    const body = el('div', 'fxb-recents-body');
    if (!recents.length) body.appendChild(el('div', 'fxb-empty', 'No recent effects yet'));
    else {
      const grid = el('div', 'fxb-grid');
      recents.forEach(id => { const t = tileForId(id, rerender); if (t) grid.appendChild(t); });
      body.appendChild(grid);
    }

    const grab = el('button', 'fxb-favmore');
    grab.type = 'button';
    grab.innerHTML = '<span class="fxb-favmore-bar"></span>'
      + '<span class="fxb-favmore-face">'
      +   '<svg class="fxb-favmore-star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'
      +     '<path d="M12 3.6l2.6 5.3 5.8.85-4.2 4.1 1 5.75L12 16.9l-5.2 2.7 1-5.75-4.2-4.1 5.8-.85z"/>'
      +   '</svg>'
      +   '<span class="fxb-favmore-txt">Faves' + (favs.length ? ' \u00b7 ' + favs.length : '') + '</span>'
      +   '<span class="fxb-favmore-chev">\u25be</span>'
      + '</span>';
    grab.title = 'Pull up (or tap) for your faves, with sorting';
    emFaves(grab);
    grab.addEventListener('click', () => openFavourites());
    body.appendChild(grab);
    sec.appendChild(body);

    attachFavPull(sec, body, hint, grab);
    return sec;
  }
  let _unbindPull = null;
  const PULL_MAX = 88, PULL_COMMIT = 34;
  const FLICK_VY = 0.5, FLICK_MIN = PULL_COMMIT * 0.45;
  const REVERSE_BY = 12, REVERSE_FROM = PULL_COMMIT * 0.5;
  function atEnd(sc) { return sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1; }
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function attachFavPull(sec, body, hint, grab) {
    if (reducedMotion()) return;
    let sy = 0, sx = 0, lastY = 0, lastT = 0, vy = 0, id = null, live = false, claimed = false, px = 0;
    let peak = 0, dead = false, bar = false, roll = null;
    const scroller = () => sec.closest('.fxb-scroll');
    if (grab) grab.style.touchAction = 'none';
    const txt = hint.querySelector('.fxb-pullhint-txt'), ico = hint.querySelector('.fxb-pullhint-ico');
    let shown = '';
    const say = state => {
      if (state === shown) return;
      shown = state;
      hint.classList.toggle('armed', state === 'armed');
      hint.classList.toggle('cancelled', state === 'cancelled');
      if (ico) ico.textContent = state === 'cancelled' ? '↓' : '★';
      if (txt) txt.textContent = state === 'armed' ? 'Release to open' : state === 'cancelled' ? 'Cancelled' : 'Faves';
    };
    const set = (v, ease) => {
      body.style.transition = ease || '';
      body.style.transform = v ? 'translate3d(0,' + (-v).toFixed(1) + 'px,0)' : '';
      hint.style.opacity = v ? Math.min(1, v / (PULL_COMMIT * 0.75)).toFixed(2) : '';
      if (!dead) say(v >= PULL_COMMIT ? 'armed' : 'pulling');
    };
    let eating = null;
    const disarmEat = () => { if (eating) { sec.removeEventListener('click', eating, true); eating = null; } };
    const armEat = () => {
      disarmEat();
      eating = ev => { ev.stopPropagation(); ev.preventDefault(); disarmEat(); };
      sec.addEventListener('click', eating, true);
    };
    const down = e => {
      disarmEat();
      if (live || e.pointerType === 'mouse' && e.button !== 0) return;
      const sc = scroller();
      const onBar = !!grab && grab.contains(e.target);
      if (!sc || !(onBar || atEnd(sc))) return;
      if (e.target.closest('input, textarea, select')) return;
      bar = onBar; roll = null; live = true; claimed = false; px = 0; peak = 0; dead = false; id = e.pointerId;
      say('pulling');
      sy = lastY = e.clientY; sx = e.clientX; lastT = e.timeStamp; vy = 0;
    };
    const move = e => {
      if (!live || e.pointerId !== id) return;
      const dy = e.clientY - sy, dx = e.clientX - sx;
      if (!claimed && roll === null && bar && e.pointerType !== 'mouse' && dy > 4 && dy > Math.abs(dx) && scroller()) roll = scroller().scrollTop + dy;
      if (roll !== null) {
        const s = scroller(), t = e.timeStamp - lastT;
        if (t > 0) vy = (e.clientY - lastY) / t;
        lastY = e.clientY; lastT = e.timeStamp;
        if (s) s.scrollTop = roll - dy;
        return;
      }
      if (!claimed) {
        if (dy > 4) { live = false; if (_unbindPull) _unbindPull(); return; }
        if (dy < -6 && -dy > Math.abs(dx)) { claimed = true; try { body.setPointerCapture(id); } catch (_) {} }
        else return;
      }
      const sc = scroller();
      if (!sc || !(bar || atEnd(sc))) { set(0); live = false; if (_unbindPull) _unbindPull(); return; }
      if (e.cancelable) e.preventDefault();
      const now = e.timeStamp, dt = now - lastT;
      if (dt > 0) vy = (e.clientY - lastY) / dt;
      lastY = e.clientY; lastT = now;
      if (dead) return;
      px = Math.min(PULL_MAX, Math.pow(Math.max(0, -dy), 0.78));
      if (px > peak) peak = px;
      if (peak >= REVERSE_FROM && peak - px >= REVERSE_BY) {
        dead = true; px = 0;
        say('cancelled');
        set(0, 'transform 200ms cubic-bezier(.22,.8,.3,1)');
        hint.style.opacity = '1';
        setTimeout(() => { if (hint) hint.style.opacity = ''; }, 320);
        return;
      }
      set(px);
    };
    const settle = (e, aborted) => {
      if (!live || (e && e.pointerId !== id)) return;
      const was = claimed, amt = dead ? 0 : px, killed = dead, rolled = roll !== null;
      live = false; claimed = false; px = 0; peak = 0; dead = false; roll = null;
      if (_unbindPull) _unbindPull();
      try { body.releasePointerCapture(id); } catch (_) {}
      if (rolled) {
        if (!aborted) armEat();
        const s = scroller();
        if (!aborted && s && s.scrollBy && vy > 0.3 && e && e.timeStamp - lastT < 80) s.scrollBy({ top: -vy * 240, behavior: 'smooth' });
        return;
      }
      if (!was) return;
      armEat();
      if (!aborted && !killed && (amt >= PULL_COMMIT || (-vy > FLICK_VY && amt > FLICK_MIN))) {
        if (navigator.vibrate) { try { navigator.vibrate(9); } catch (_) {} }
        set(0, 'transform 190ms cubic-bezier(0,0,.2,1)');
        openFavourites(true);
      } else {
        set(0, 'transform 220ms cubic-bezier(.22,.8,.3,1)');
      }
      setTimeout(() => { if (body) body.style.transition = ''; }, 260);
    };
    const bind = on => {
      const f = on ? window.addEventListener : window.removeEventListener;
      f.call(window, 'pointermove', move, { passive: false });
      f.call(window, 'pointerup', settle);
      f.call(window, 'pointercancel', cancel);
      f.call(window, 'lostpointercapture', cancel);
    };
    const cancel = e => { if (e.type === 'lostpointercapture' && e.target !== body && body.contains(e.target)) return; settle(e, true); };
    body.addEventListener('pointerdown', e => { down(e); if (live) bind(true); });
    _unbindPull = () => bind(false);
  }
  const FAVSORT_KEY = 'fm.fx.favSort';
  const FAV_SORTS = [
    { key: 'recent', label: 'Recent' },
    { key: 'type',   label: 'Type' },
    { key: 'az',     label: 'A to Z' },
  ];
  function favSortRead() {
    try { const o = JSON.parse(localStorage.getItem(FAVSORT_KEY) || '{}');
      return { key: FAV_SORTS.some(s => s.key === o.key) ? o.key : 'recent', inv: !!o.inv }; }
    catch (e) { return { key: 'recent', inv: false }; }
  }
  function favSortWrite(o) { try { localStorage.setItem(FAVSORT_KEY, JSON.stringify(o)); } catch (e) {} }
  function favLabel(id) { const r = FM.fxRegistry.get(id); return PSEUDO[id] || (r && r.label) || id; }
  function favCatKey(id) {
    if (id === '_mask') return 'matte';
    const r = FM.fxRegistry.get(id); return (r && r.category) || '';
  }
  function favCatLabel(key) {
    const c = (FM.fxRegistry.categories() || []).find(x => x.key === key);
    return c ? c.label : 'Other';
  }
  function favSorted(ids, sort) {
    const out = ids.slice();
    if (sort.key === 'recent') out.reverse();
    else if (sort.key === 'az') out.sort((a, b) => favLabel(a).localeCompare(favLabel(b)));
    else if (sort.key === 'type') out.sort((a, b) => {
      const ca = favCatLabel(favCatKey(a)), cb = favCatLabel(favCatKey(b));
      return ca === cb ? favLabel(a).localeCompare(favLabel(b)) : ca.localeCompare(cb);
    });
    if (sort.inv) out.reverse();
    return out;
  }
  function openFavourites(fromPull) {
    const view = el('div', 'fxb-catview fxb-favview' + (reducedMotion() ? ' fxb-favview-fade' : (fromPull ? ' fxb-favview-pull' : ' fxb-favview-in')));
    _catDepth++; stopAuto();
    const closeView = () => {
      const _t0 = performance.now(), _q0 = (FM.fxThumbs && FM.fxThumbs.queueState) ? FM.fxThumbs.queueState().queued : 0;
      view.remove(); if (--_catDepth <= 0) { _catDepth = 0; if (_featRow && _featRow.isConnected) startAuto(_featRow); }
      backReport((typeof cat !== 'undefined' && cat && cat.label) ? cat.label : (typeof reg !== 'undefined' && reg && reg.label) ? reg.label + ' presets' : 'Favourites', _t0, _q0);
    };
    tapOutToClose(view, closeView);
    const favTop = subTop('Faves', closeView);
    const title = favTop.querySelector('.fxb-catview-title');
    view.appendChild(favTop);

    const bar = el('div', 'fxb-favsort');
    const scroller = el('div', 'fxb-catview-scroll');
    view.appendChild(bar);
    view.appendChild(scroller);

    function paint() {
      const sort = favSortRead();
      const ids = readList(FAV_KEY);
      title.textContent = 'Faves' + (ids.length ? ' · ' + ids.length : '');
      bar.innerHTML = '';
      FAV_SORTS.forEach(s => {
        const b = el('button', 'fxb-sortbtn' + (s.key === sort.key ? ' on' : ''), s.label);
        b.type = 'button';
        b.title = 'Sort by ' + s.label.toLowerCase();
        b.addEventListener('click', () => {
          const cur = favSortRead();
          favSortWrite(s.key === cur.key ? { key: cur.key, inv: !cur.inv } : { key: s.key, inv: false });
          paint();
        });
        if (s.key === sort.key) b.appendChild(el('span', 'fxb-sortdir', sort.inv ? ' ↑' : ' ↓'));
        if (s.key === sort.key) emSort(b.querySelector(':scope > .fxb-sortdir'), sort.inv);
        bar.appendChild(b);
      });

      scroller.innerHTML = '';
      if (!ids.length) {
        scroller.appendChild(el('div', 'fxb-empty', 'No favourites yet'));
        return;
      }
      const sorted = favSorted(ids, sort);
      if (sort.key === 'type') {
        let cur = null, grid = null;
        sorted.forEach(id => {
          const ck = favCatLabel(favCatKey(id));
          if (ck !== cur) {
            cur = ck;
            scroller.appendChild(el('div', 'fxb-sec-title', ck));
            grid = el('div', 'fxb-grid'); scroller.appendChild(grid);
          }
          const t = tileForId(id, paint); if (t && grid) grid.appendChild(t);
        });
      } else {
        const grid = el('div', 'fxb-grid');
        sorted.forEach(id => { const t = tileForId(id, paint); if (t) grid.appendChild(t); });
        scroller.appendChild(grid);
      }
    }
    paint(); view._again = () => { const y = scroller.scrollTop; paint(); scroller.scrollTop = y; };
    root.appendChild(view);
    return view;
  }
  FM._fxOpenFavourites = openFavourites;
  function buildCategories() {
    const sec = el('div', 'fxb-section');
    sec.appendChild(el('div', 'fxb-sec-title', 'Categories'));
  const CAT_ICON = {
    color: '<path d="M12 3.4c-4.9 0-8.9 3.5-8.9 7.9 0 3.1 2.3 4.7 4.5 4.7h1.5a1.8 1.8 0 0 1 1.4 3c-.5.7-.2 1.7.9 1.7 4.9 0 8.9-3.9 8.9-8.7s-4-8.6-8.3-8.6z"/><circle cx="8.1" cy="9.1" r=".95"/><circle cx="12" cy="7.4" r=".95"/><circle cx="15.9" cy="9.6" r=".95"/>',
    blur: '<circle cx="9.3" cy="12" r="4.1"/><circle cx="15.6" cy="12" r="5.3" stroke-dasharray="2.1 2.5"/>',
    distort: '<path d="M3.4 8.6c2.9-2.4 5.7 2.4 8.6 0s5.7 2.4 8.6 0M3.4 15.4c2.9-2.4 5.7 2.4 8.6 0s5.7 2.4 8.6 0"/>',
    proc: '<path d="M12 3.5l1.1 2.7 2.7 1.1-2.7 1.1L12 11.1l-1.1-2.7-2.7-1.1 2.7-1.1z"/><circle cx="6.2" cy="15.2" r="1.5"/><circle cx="11.9" cy="17.7" r="1.1"/><circle cx="17.4" cy="13.8" r="1.8"/>',
    stylize: '<path d="M12 3.6l4.7 4.1-4.7 12.2-4.7-12.2z"/><path d="M7.5 7.7h9"/>',
    drawing: '<path d="M5.9 18.4l1.6-4.9 8.6-8.6a1.9 1.9 0 0 1 2.7 2.7l-8.6 8.6z"/><path d="M14.6 6.4l3.1 3.1"/>',
    move: '<rect x="9.1" y="7.4" width="5.8" height="9.2" rx="1.4"/><path d="M5.9 9.6v4.8M3.2 11.1v1.8M18.1 9.6v4.8M20.8 11.1v1.8"/>',
    repeat: '<rect x="3.9" y="3.9" width="6.8" height="6.8" rx="1.4"/><rect x="13.3" y="3.9" width="6.8" height="6.8" rx="1.4"/><rect x="3.9" y="13.3" width="6.8" height="6.8" rx="1.4"/><rect x="13.3" y="13.3" width="6.8" height="6.8" rx="1.4"/>',
    matte: '<rect x="3.4" y="4.4" width="17.2" height="15.2" rx="2"/><circle cx="12" cy="10.3" r="2.2"/><path d="M8.9 16.4a3.9 3.9 0 0 1 6.2 0"/>',
    opacity: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16"/><path d="M14.6 7.6h2.8M14.6 11.2h2.8M14.6 14.8h2.8"/>',
    text: '<path d="M6.4 18.6L12 5.2l5.6 13.4"/><path d="M8.5 14.2h7"/>',
    threed: '<path d="M3.4 14.7l8.6-4.2 8.6 4.2-8.6 4.2z"/><path d="M12 10.5V4.4"/><path d="M9.5 6.8L12 4.3l2.5 2.5"/>',
    other: '<circle cx="12" cy="12" r="7.6"/><path d="M12 8.2v4.4l3 1.8"/>',
  };
  const catIcon = (key) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" '
    + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (CAT_ICON[key] || CAT_ICON.other) + '</svg>';

    const list = el('div', 'fxb-cats');
    FM.fxRegistry.categories().forEach(cat => {
      const b = el('button', 'fxb-banner'); b.dataset.cat = cat.key;
      const ico = el('span', 'fxb-banner-ico'); ico.innerHTML = catIcon(cat.key);
      b.appendChild(ico);
      b.appendChild(el('span', 'fxb-banner-label', cat.label));
      b.appendChild(el('span', 'fxb-banner-count', String(FM.fxRegistry.byCategory(cat.key).length)));
      b.addEventListener('click', () => openCategory(cat));
      list.appendChild(b);
    });
    sec.appendChild(list);
    return sec;
  }
  function deviceFilterBanner() {
    const gone = (FM.cssFxUnavailable && FM.cssFxUnavailable()) || [];
    if (!gone.length) return null;
    const b = el('div', 'fxb-devwarn',
      'This device can’t run canvas filters: Brightness, Contrast, Saturation, Hue Shift, ' +
      'Greyscale, Sepia, Invert, Blur and Glow will do nothing here. It is the device, not the effect.');
    b.title = 'Tap for more';
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (FM.toast) FM.toast('These effects are drawn with a browser feature this device does not support. ' +
                             'They work on your PC. Nothing is wrong with your project.', 7000);
    });
    return b;
  }
  FM._fxDeviceFilterBanner = deviceFilterBanner;
  function backReport(label, t0, q0) {
    try {
      let yieldMs = null;
      setTimeout(function () { yieldMs = performance.now() - t0; }, 0);
      const started = performance.now();
      (function poll() {
        const q = (FM.fxThumbs && FM.fxThumbs.queueState) ? FM.fxThumbs.queueState() : { queued: 0, rafArmed: false };
        const drained = performance.now() - t0;
        if ((q.queued === 0 || !q.rafArmed) && yieldMs != null || performance.now() - started > 10000) {
          const ver = (document.querySelector('.brand .ver') || document.querySelector('.ver') || {}).textContent || '';
          const y = yieldMs == null ? 10000 : yieldMs;
          const lines = [
            'FreeMotion back report ' + new Date().toISOString().replace('T', ' ').slice(0, 19) + (ver ? ' ' + ver.trim() : ''),
            'device      ' + innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1) + 'x  ' + (navigator.userAgent || '').replace(/Mozilla\/5\.0 /, '').slice(0, 90),
            'category    ' + label,
            'tiles       ' + q0 + ' queued at Back' + (q.queued ? ', ' + q.queued + ' still waiting off-screen (deferred)' : ''),
            'first yield ' + Math.round(y) + 'ms until the app could take a tap again',
            'drained     ' + Math.round(drained) + 'ms until nothing on screen was still building',
            'verdict     ' + (y <= 100 ? 'instant here' : y <= 500 ? 'a short stall (' + Math.round(y) + 'ms)' : 'stalled: ' + Math.round(y) + 'ms before the app could breathe'),
          ];
          try { localStorage.setItem('fm.lastBackReport', lines.join('\n')); } catch (e) {}
          return;
        }
        requestAnimationFrame(poll);
      })();
    } catch (e) {}
  }
  function subTop(titleText, closeView) {
    const top = el('div', 'fxb-catview-top');
    const back = el('button', 'fxb-back', '‹ Back');
    emArrows(back);
    back.addEventListener('click', closeView);
    top.appendChild(back);
    top.appendChild(el('div', 'fxb-catview-title', titleText));
    const done = el('button', 'fxb-back fxb-subdone', 'Done');
    done.type = 'button';
    done.title = 'Add the effects you picked and close';
    done.addEventListener('click', () => { if (_picked.length) commitPicks(); else FM.fxBrowser.close(); });
    top.appendChild(done);
    const warn = deviceFilterBanner();
    if (!warn) return top;
    const frag = document.createDocumentFragment();
    frag.appendChild(top); frag.appendChild(warn);
    return frag;
    }

  function openCategory(cat) {
    const view = el('div', 'fxb-catview');
    _catDepth++; stopAuto();
    const closeView = () => {
      const _t0 = performance.now(), _q0 = (FM.fxThumbs && FM.fxThumbs.queueState) ? FM.fxThumbs.queueState().queued : 0;
      view.remove(); if (--_catDepth <= 0) { _catDepth = 0; if (_featRow && _featRow.isConnected) startAuto(_featRow); }
      backReport((typeof cat !== 'undefined' && cat && cat.label) ? cat.label : (typeof reg !== 'undefined' && reg && reg.label) ? reg.label + ' presets' : 'Favourites', _t0, _q0);
    };
    tapOutToClose(view, closeView);
    view.appendChild(subTop(cat.label, closeView));
    const grid = el('div', 'fxb-grid');
    if (cat.key === 'matte') grid.appendChild(maskTile());
    FM.fxRegistry.byCategory(cat.key).forEach(reg => grid.appendChild(tile(reg, null)));
    const scroller = el('div', 'fxb-catview-scroll'); scroller.appendChild(grid);
    view.appendChild(scroller);
    const cats = FM.fxRegistry.categories();
    const ci = Math.max(0, cats.findIndex(c => c.key === cat.key));
    const prev = cats[(ci - 1 + cats.length) % cats.length];
    const next = cats[(ci + 1) % cats.length];
    const nav = el('div', 'fxb-catnav');
    nav.style.cssText = 'display:flex;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid var(--line);background:var(--panel-2, rgba(16,20,28,.96));';
    const go = (target) => { view.remove(); _catDepth--; openCategory(target); };
    const mkBtn = (label, target) => {
      const b = el('button', 'fxb-back', label);
      emArrows(b);
      b.style.cssText = 'flex:1;min-height:40px;padding:0 10px;text-align:center;white-space:normal;overflow-wrap:normal;';
      b.addEventListener('click', () => go(target));
      return b;
    };
    nav.appendChild(mkBtn('‹ ' + prev.label, prev));
    nav.appendChild(el('span', 'fxb-catnav-pos', (ci + 1) + '/' + cats.length)).style.cssText = 'color:var(--text-dim);font-size:11px;flex:none;';
    nav.appendChild(mkBtn(next.label + ' ›', next));
    view.appendChild(nav);
    root.appendChild(view);
  }
  function searchFinds(q) {
    const cat = {};
    (FM.fxRegistry.categories() || []).forEach(c => { cat[c.key] = c.label + ' ' + c.was; });
    return FM.searchRank(FM.fxRegistry.all().filter(fitsHere), q, r => ({ name: r.label, also: r.also, cat: cat[r.category], desc: r.desc }));
  }
  function maskFind(q) { if (onLead()) return 0; const f = FM.searchRank(['Mask'], q, n => ({ name: n }))[0]; return f ? f.rank : /(^|\W)mask/i.test(q) ? 3 : 0; }
  FM._fxSearchMatch = function (q) { return searchFinds(q).map(f => f.item.type); };
  function buildSearchResults(q) {
    if (mes2On()) return mes2Results(q);
    const grid = el('div', 'fxb-grid fxb-search-grid');
    if (maskFind(q)) grid.appendChild(maskTile());
    searchFinds(q).forEach(f => grid.appendChild(tile(f.item, null)));
    if (!grid.children.length) grid.appendChild(el('div', 'fxb-empty', 'No effects match “' + q + '”'));
    return grid;
  }
  let _mes2Cat = null;
  function mes2On() { return !!(FM._fullLook && FM._fullLook()); }
  const MES2_ICO = '<svg class="fxb-sover-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const MES2_X = '<span class="fxb-sover-disc"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></span>';
  function mes2Field(q) {
    if (!root || !searchInput) return;
    const on = mes2On();
    root.classList.toggle('fxb-mes2', on);
    root.classList.toggle('fxb-mes2-q', on && !!q);
    if (!q) _mes2Cat = null;
    let over = root.querySelector(':scope > .fxb-sover');
    if (!on) { if (over) over.remove(); return; }
    if (!over) {
      over = el('div', 'fxb-sover');
      over.hidden = true;
      over.insertAdjacentHTML('afterbegin', MES2_ICO);
      over.appendChild(el('span', 'fxb-sover-n'));
      const x = el('button', 'fxb-sover-x');
      x.type = 'button';
      x.title = 'Clear the search';
      x.setAttribute('aria-label', 'Clear the search');
      x.insertAdjacentHTML('afterbegin', MES2_X);
      x.addEventListener('click', () => { searchInput.value = ''; rebuild(); searchInput.focus(); });
      over.appendChild(x);
    }
    if (searchInput.nextElementSibling !== over) searchInput.insertAdjacentElement('afterend', over);
    if (!q) over.querySelector('.fxb-sover-n').textContent = '';
  }
  function mes2Results(q) {
    const box = el('div', 'fxb-search-grid fxb-sgrouped');
    const finds = searchFinds(q), regs = finds.map(f => f.item);
    const mask = maskFind(q);
    const count = {}, best = {}, near = (k, rank) => { best[k] = Math.min(best[k] || 9, rank); };
    finds.forEach(f => { const k = f.item.category; count[k] = (count[k] || 0) + 1; near(k, f.rank); });
    if (mask) { count.matte = (count.matte || 0) + 1; near('matte', mask); }
    ['label', 'was'].forEach(k => FM.searchRank((FM.fxRegistry.categories() || []).filter(c => c[k]), q, c => ({ name: c[k] })).forEach(f => near(f.item.key, f.rank)));
    const total = regs.length + (mask ? 1 : 0);
    const said = root && root.querySelector(':scope > .fxb-sover > .fxb-sover-n');
    if (said) said.textContent = total === 1 ? '1 effect' : total + ' effects';
    if (!total) { box.appendChild(el('div', 'fxb-empty', 'No effects match “' + q + '”')); return box; }
    const cats = (FM.fxRegistry.categories() || []).filter(c => count[c.key]);
    Object.keys(count).forEach(k => { if (!cats.some(c => c.key === k)) cats.push({ key: k, label: k }); });
    cats.sort((a, b) => best[a.key] - best[b.key] || count[b.key] - count[a.key]);
    if (_mes2Cat && !count[_mes2Cat]) _mes2Cat = null;
    const chips = el('div', 'fxb-schips'), row = el('div', 'fxb-schips-row');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Narrow to a category');
    const chip = (key, label, n) => {
      const on = key === _mes2Cat;
      const b = el('button', 'fxb-schip' + (on ? ' on' : ''), label);
      b.type = 'button';
      b.dataset.cat = key || '';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.appendChild(el('span', 'fxb-schip-n', String(n)));
      b.addEventListener('click', () => { if (_mes2Cat === key) return; _mes2Cat = key; rebuild(); if (scrollEl) scrollEl.scrollTop = 0; });
      row.appendChild(b);
    };
    chip(null, 'All', total);
    cats.forEach(c => chip(c.key, c.label, count[c.key]));
    chips.appendChild(row);
    box.appendChild(chips);
    cats.forEach(c => {
      if (_mes2Cat && c.key !== _mes2Cat) return;
      const g = el('div', 'fxb-sgroup');
      g.dataset.cat = c.key;
      const h = el('div', 'fxb-sec-title fxb-sgroup-h', c.label);
      h.appendChild(el('span', 'fxb-sgroup-n', String(count[c.key])));
      g.appendChild(h);
      const grid = el('div', 'fxb-grid');
      if (c.key === 'matte' && mask) grid.appendChild(maskTile());
      regs.forEach(r => { if (r.category === c.key) grid.appendChild(tile(r, null)); });
      g.appendChild(grid);
      box.appendChild(g);
    });
    return box;
  }
  FM._fxMes2Cat = function (key) { if (key !== undefined) { _mes2Cat = key || null; rebuild(); } return _mes2Cat; };
  let _side = 'visual', _sideOnly = false;
  function fltHere() { return !!(mes2On() && sheetMode() && !_into && FM.fxFilters && FM.filters && FM.filters.all().length && liveLayer()); }
  const fltHost = {
    layer: liveLayer,
    again: function () { if (_side === 'filters') rebuild(); },
    done: function () { if (_sideOnly) return; FM.fxBrowser.close(); if (FM.inspector && FM.inspector.openCategory) FM.inspector.openCategory('effects'); },
  };
  function fltAdd() {
    const go = FM.fxFilters && FM.fxFilters.picks() && liveLayer() ? scrollEl.querySelector('.flt-commit .fxb-commit-go') : null;
    if (go) go.click();
    return !!go;
  }
  function oneList(side) { if (side === 'filters' && FM.inspector && FM.inspector.filtersOpen && FM.inspector.filtersOpen()) FM.inspector.openFxTab('visual'); }
  function setSide(side) {
    if (side === _side) return;
    _sideOnly = true; m5Leave();
    try { if (_side === 'filters') fltAdd(); else if (_picked.length) commitPicks(null, true); } finally { _sideOnly = false; }
    root.querySelectorAll('.fxb-catview').forEach(v => v.remove()); _catDepth = 0;
    clearTimeout(_searchDebounce); searchInput.value = ''; searchInput.classList.add('hidden'); mes2Field('');
    oneList(side);
    if (side === 'filters') { stopAuto(); stopPreview(parkedTime()); _anchorTime = null; _anchorScene = null; }
    else { FM.fxFilters.clear(); _anchorTime = (typeof FM.time === 'number') ? FM.time : null; _anchorScene = FM.scene; }
    sideIs(side);
    scrollEl.scrollTop = 0;
    rebuild(); paintPicks();
    if (side === 'visual') restartPreview();
  }
  function fltBeside(layer, opts) {
    const to = layer || (FM.scene && FM.layerById(FM.scene, FM.scene.selectedId));
    if (!_layer || !to || to.id !== _layer.id || !document.body.classList.contains('fxb-desk3') || root.classList.contains('hidden')) return false;
    if (opts && opts.side === 'filters') { setSide('filters'); return true; }
    if (_side === 'filters') setSide('visual');
    return false;
  }
  function sideIs(side) {
    _side = side; root.classList.toggle('fxb-flt', side === 'filters');
    const b = root.querySelector('.fxb-top > .fxb-search-btn'); if (b) b.setAttribute('aria-label', side === 'filters' ? 'Search filters' : 'Search effects');
  }
  function fltSide(y) {
    scrollEl.appendChild(FM.fxFilters.section(liveLayer(), fltHost));
    scrollEl.scrollTop = y;
  }
  function parkedTime() { rePark(); return (typeof _anchorTime === 'number' && _anchorScene && _anchorScene === FM.scene) ? _anchorTime : null; }
  function modeToggle() {
    if (!FM.fxModeToggle || !_layer) return null;
    const tg = FM.fxModeToggle(_layer, _side, (key) => {
      const layer = _layer;
      if (key === _side) return;
      if (key === 'visual' || (key === 'filters' && fltHere())) { setSide(key); return; }
      if (_side === 'filters' && FM.fxFilters.picks()) { _sideOnly = true; try { fltAdd(); } finally { _sideOnly = false; } }
      if (_picked.length) commitPicks(); else FM.fxBrowser.close();
      if (key === 'audio') { if (FM.audioFxBrowser) FM.audioFxBrowser.open(layer); return; }
      if (FM.inspector && FM.inspector.openFxTab) FM.inspector.openFxTab(key, { tall: true });
    });
    if (FM.fxProbeAudioSide) FM.fxProbeAudioSide(_layer, id => { if (_layer && _layer.id === id && root && !root.classList.contains('hidden')) rebuild(); });
    return tg;
  }

  let _featRow = null, _catDepth = 0;
  let _tfxTab = 'style';
  const TFX_SWATCHES = [['White', '#ffffff'], ['Black', '#000000'], ['Yellow', '#f3d34a'], ['Orange', '#ff8a3d'], ['Red', '#ff3b3b', 1], ['Pink', '#ff6fae'], ['Violet', '#9b7bff'], ['Blue', '#4ea8ff'], ['Teal', '#2fc6b3'], ['Green', '#4fcf6a', 1]];
  const TFX_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/></svg>';
  const TFX_TABS = [['colour', 'Colour'], ['style', 'Style'], ['effects', 'Effects'], ['animate', 'Animate']];
  const TFX_SHELVES = {
    colour: [['Colour effects', ['gradientoverlay', 'iridescence', 'huecycle', 'duotone', 'gradientmap', 'fourcolor', 'colorize']]],
    style: [['Outline effects', ['_stroke', 'edgeglow', 'smoothedges', 'edge', 'roughenedges']], ['Shadow effects', ['dropshadow', 'longshadow', 'radialshadow', 'darkglow']],
            ['Glow effects', ['glow', 'softglow', 'lightglow', 'innerglow', 'starglow']], ['Edge effects', ['smoothbevel', 'emboss']]],
    effects: [['Looks effects', ['glitch', 'chromaticaberration', 'vhstape', 'scanlines', 'pixelate', 'glowscan', 'electricedges', 'linstreaks', 'zoomstreaks', 'particles']],
              ['Echo effects', ['linearrepeat', 'timeecho', 'circlearray', 'scatterarray']]],
  };
  const TFX_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function tfx2On() { return !!(m5Look() && _layer && _layer.type === 'text' && _side !== 'filters'); }
  function tfxLive() { return (_layer && FM.layerById) ? (FM.layerById(FM.scene, _layer.id) || _layer) : _layer; }
  function tfxHex(c) { const s = String(c || '').trim().toLowerCase(); return /^#[0-9a-f]{6}$/.test(s) ? s : /^#[0-9a-f]{3}$/.test(s) ? '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : '#ffffff'; }
  function tfxHas(L, id) { return !!(L && (L.effects || []).some(e => e && e.type === id)); }
  function tfxSave(commit) {
    if (FM.storage && FM.storage.markDirty) FM.storage.markDirty();
    if (commit && FM.history && FM.history.commit) FM.history.commit();
    if (commit && FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
    if (FM.requestRender) FM.requestRender();
  }
  function tfxAt() { return !_held && typeof _anchorTime === 'number' && _anchorScene === FM.scene ? _anchorTime : (FM.time || 0); }
  function tfxNow(L) { return L ? (FM.evalProp ? FM.evalProp(L.color, tfxAt()) : L.color) : null; }
  function tfxWash(L) { return ((L && L.effects) || []).filter(e => e && e.type === 'gradientoverlay' && e.enabled !== false)[0] || null; }
  function tfxGrad(L) { return !!(L && FM.fillModeOf && FM.fillModeOf(L) === 'gradient'); }
  function tfxPlain(L) { tfxRest(L); if (_picked.indexOf('gradientoverlay') >= 0) togglePick('gradientoverlay'); }
  function tfxRest(L, off) {
    const g = tfxGrad(L), mode = L.fillMode, on = L.fillGradient ? L.fillGradient.enabled : undefined;
    const list = L.effects, all = (list || []).filter(e => e && e.type === 'gradientoverlay'), ws = all.filter(e => e.enabled !== false), had = ws.map(e => e.enabled);
    if (g) { L.fillMode = 'solid'; if (L.fillGradient) L.fillGradient.enabled = false; }
    if (ws.length && off) L.effects = list.filter(e => ws.indexOf(e) < 0);
    else if (ws.length) { all.forEach(e => { delete e._rested; }); ws.forEach(e => { e.enabled = false; e._rested = true; }); }
    return () => {
      if (g) { if (mode === undefined) delete L.fillMode; else L.fillMode = mode; if (L.fillGradient) L.fillGradient.enabled = on; }
      if (ws.length && off) { L.effects = list; return; }
      ws.forEach((e, i) => { delete e._rested; if (had[i] === undefined) delete e.enabled; else e.enabled = had[i]; });
    };
  }
  function tfxResting(L) {
    const all = ((L && L.effects) || []).filter(e => e && e.type === 'gradientoverlay');
    if (!all.length || all.some(e => e.enabled !== false)) return [];
    const mine = all.filter(e => e._rested);
    return mine.length ? mine : all.slice(0, 1);
  }
  let _tfxWas = null;
  function tfxTry(hex) {
    const L = tfxLive(); if (!L) return;
    if (!_tfxWas || _tfxWas.L !== L) _tfxWas = { L: L, color: JSON.stringify(L.color), picks: _picked.slice(), back: tfxRest(L) };
    tfxColour(hex, false);
  }
  function tfxUntry() {
    const w = _tfxWas; _tfxWas = null;
    if (!w || tfxLive() !== w.L) return;
    try { w.L.color = JSON.parse(w.color); } catch (e) {}
    w.back();
    if (w.picks.indexOf('gradientoverlay') >= 0 && _picked.indexOf('gradientoverlay') < 0) { _picked = w.picks; paintPicks(); restartPreview(); }
    tfxSave(false); tfxPaintSwatches();
  }
  function tfxColour(hex, commit) {
    const L = tfxLive(); if (!L) return;
    if (FM.setProp) FM.setProp(L, 'color', hex, tfxAt()); else L.color = hex;
    tfxPlain(L);
    tfxSave(commit); tfxPaintSwatches();
  }
  function tfxPaintSwatches() {
    const L = tfxLive(), c = tfxHex(tfxNow(L)), wash = _picked.indexOf('gradientoverlay') >= 0 || !!tfxWash(L), grad = tfxGrad(L);
    const pin = root.querySelector('.tfx-pick-in');
    if (pin && document.activeElement !== pin) pin.value = c;
    root.querySelectorAll('.tfx-sws .tfx-sw[role="radio"]').forEach(b => {
      const on = b.classList.contains('grad') ? wash : (!wash && !grad && b.dataset.hex === c);
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });
  }
  function tfxHead() {
    const head = el('div', 'tfx-head'), srow = el('div', 'tfx-srow');
    const sws = el('div', 'tfx-sws'); sws.setAttribute('role', 'radiogroup'); sws.setAttribute('aria-label', 'Text colour');
    const pick = el('label', 'tfx-sw pick'); pick.setAttribute('aria-label', 'Pick any colour for the text');
    const ps = el('span'); ps.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    const pin = document.createElement('input'); pin.type = 'color'; pin.className = 'tfx-pick-in'; pin.value = tfxHex(tfxNow(tfxLive()));
    pin.setAttribute('aria-label', 'Pick any colour for the text');
    const own = (tfxLive() || {}).id;
    FM.colourPick(pin, tfxTry, v => { _tfxWas = null; if ((tfxLive() || {}).id === own) tfxColour(v, true); else if (FM.layerById(FM.scene, own)) tfxSave(true); }, tfxUntry);
    pick.appendChild(ps); pick.appendChild(pin); sws.appendChild(pick);
    TFX_SWATCHES.forEach(s => {
      const b = el('button', 'tfx-sw' + (s[2] ? ' tfx-dk' : '')); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', s[0] + ' text'); b.dataset.hex = s[1];
      const sp = el('span'); sp.style.setProperty('--c', s[1]); b.appendChild(sp);
      b.addEventListener('click', () => tfxColour(s[1], true));
      sws.appendChild(b);
    });
    if (FM.fxRegistry.get('gradientoverlay')) {
      const g = el('button', 'tfx-sw grad'); g.type = 'button'; g.setAttribute('role', 'radio'); g.setAttribute('aria-label', 'Gradient text (Colour Wash)'); g.appendChild(el('span'));
      g.addEventListener('click', () => {
        const l = tfxLive(), off = _picked.indexOf('gradientoverlay') < 0 ? tfxResting(l) : [];
        if (off.length) { off.forEach(e => { e.enabled = true; delete e._rested; }); tfxSave(true); }
        else if (sheetMode()) togglePick('gradientoverlay'); else addEffect('gradientoverlay', tapFor('gradientoverlay'));
        tfxPaintSwatches();
      });
      sws.appendChild(g);
    }
    srow.appendChild(sws); head.appendChild(srow);
    const tabs = el('div', 'tfx-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Text effects');
    TFX_TABS.concat([['all', 'All effects']]).forEach(t => {
      const on = _tfxTab === t[0], b = el('button', 'tfx-tab' + (t[0] === 'all' ? ' all' : '') + (on ? ' on' : ''), t[1]);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(on)); b.dataset.tab = t[0];
      b.addEventListener('click', () => { if (_tfxTab === t[0]) return; const y = scrollEl.scrollTop; _tfxTab = t[0]; rebuild(); paintPicks(); tfxFrom(y); });
      if (t[0] === 'all') { const d = el('i', 'tfx-tdiv'); d.setAttribute('aria-hidden', 'true'); tabs.appendChild(d); b.innerHTML = TFX_GRID; b.appendChild(document.createTextNode(t[1])); }
      tabs.appendChild(b);
    });
    head.appendChild(tabs);
    return head;
  }
  function tfxFrom(y) {
    scrollEl.scrollTop = 0; const h = y > 0 && scrollEl.querySelector(':scope > .tfx-head'), b = scrollEl.querySelector(':scope > .tfx-body'); if (!h) return;
    const at = Math.min(y, Math.round(h.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top - scrollEl.clientTop)), short = at - (scrollEl.scrollHeight - scrollEl.clientHeight);
    if (short > 0 && b) b.style.minHeight = Math.ceil(b.offsetHeight + short) + 'px';
    scrollEl.scrollTop = at;
  }
  function tfxShelves(tab) {
    if (tab !== 'animate') return TFX_SHELVES[tab] || [];
    const placed = id => TFX_MOVES.some(m => m[0] === id) || Object.keys(TFX_SHELVES).some(k => TFX_SHELVES[k].some(s => s[1].indexOf(id) >= 0));
    const words = TFX_LEAD.concat(FM.fxRegistry.all().filter(r => r && r.appliesTo === 'text' && TFX_LEAD.indexOf(r.id) < 0 && !placed(r.id)).map(r => r.id));
    const moves = ['Move effects', ['hit', 'shake', 'wiggle', 'swing', 'spin', 'pulse', 'drift', 'orbit']];
    TFX_MOVES.forEach(([id, after]) => { const l = moves[1], at = l.indexOf(after); if (l.indexOf(id) < 0) l.splice(at < 0 ? l.length : at + 1, 0, id); });
    return [['Text effects', words], moves];
  }
  function tfxWell(id) { const w = el('span', 'tfx-well fx-' + id.replace(/^_/, '')); w.setAttribute('aria-hidden', 'true'); w.appendChild(el('span', 'tfx-aa', 'Aa')); return w; }
  const tfxReel = (lines, secs, how) => '<span class="tfx-reel' + (how ? ' ' + how : '') + '" style="--n:' + (how === 'c' ? lines.length : lines.length - 1) + ';--d:' + secs + 's"><b>' + lines.join('\n') + '</b></span>';
  const tfxLetters = word => Array.from(word).map((c, i, a) => '<i style="--k:' + (i - (a.length - 1) / 2) + '">' + c + '</i>').join('');
  const TFX_GO = {
    counter: tfxReel(['0', '8', '21', '37', '52', '66', '78', '88', '95', '99', '100'], 2.8),
    textprogress: tfxReel(['', 'T', 'Ty', 'Typ', 'Type'].map(s => s + '<u>|</u>').concat(['Type', 'Type<u>|</u>', 'Type', 'Type<u>|</u>']), 3.2, 'l'),
    textrandomizer: tfxReel(['Xqke', 'Bmuw', 'Tzpo', 'Thbv', 'Tezn', 'Tefi', 'Texj', 'Texw', 'Text'], 2.6),
    texttransform: tfxReel(['text', 'TEXT', 'Text'], 3),
    textpad: tfxReel(['7', '<s>0</s>7', '<s>00</s>7'], 3),
    timecode: '00:0' + tfxReel(['1', '2', '3', '4'], 4, 'c') + ':' + tfxReel(['00', '02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22'], 1, 'c'),
    odometer: '0' + tfxReel(['0', '1'], 1, 't') + tfxReel(['9', '0'], 1, 't') + tfxReel(['7', '8', '9', '0'], 1, 'u'),
    textspacing: tfxLetters('Text'), textcurve: tfxLetters('Curve'), textreverse: tfxLetters('Text'),
    textrepeat: '<i>Aa</i> <i>Aa</i> <i>Aa</i>', wordhighlight: '<i>La</i> <i>la</i> <i>la</i>',
    hit: 'Aa', shake: 'Aa', wiggle: 'Aa', swing: 'Aa', spin: 'Aa', pulse: 'Aa', drift: 'Aa', orbit: 'Aa',
  };
  const tfxMore = html => (w => w.insertAdjacentHTML('beforeend', html));
  const tfxIn = html => ((w, a) => a.insertAdjacentHTML('beforeend', html));
  const TFX_PARTS = {
    glitch: (w, a) => { a.dataset.t = 'Aa'; },
    radialshadow: tfxIn('<b class="cs" data-t="Aa"></b>'),
    zoomstreaks: tfxIn('<b class="z1" data-t="Aa"></b><b class="z2" data-t="Aa"></b>'),
    starglow: tfxMore('<b class="tfx-st s1"></b><b class="tfx-st s2"></b><b class="tfx-st s3"></b>'),
    particles: tfxMore('<b class="tfx-pt p1"></b><b class="tfx-pt p2"></b><b class="tfx-pt p3"></b><b class="tfx-pt p4"></b>'),
    vhstape: tfxMore('<b class="tfx-band"></b>'),
    scatterarray: tfxMore([[14, 9, -14, .55, 11], [52, 6, 12, .5, 10], [8, 33, 9, .45, 9], [58, 32, -10, .55, 12]]
      .map(s => '<b class="sc" data-t="Aa" style="left:' + s[0] + '%;top:' + s[1] + 'px;transform:rotate(' + s[2] + 'deg);opacity:' + s[3] + ';font-size:' + s[4] + 'px"></b>').join('')),
    circlearray: (w, a) => { a.remove(); tfxMore('<svg class="tfx-ring" viewBox="0 0 80 54">' + [0, 45, 90, 135, 180, 225, 270, 315].map(d => '<text x="40" y="12.5" transform="rotate(' + d + ' 40 27)">Aa</text>').join('') + '</svg>')(w); },
    roughenedges: (w, a) => { tfxMore('<svg width="0" height="0" style="position:absolute"><filter id="fxTorn"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.4"/></filter></svg>')(w); a.style.filter = 'url(#fxTorn)'; },
    pixelate: (w, a) => {
      const d = [' ### ', '#   # ### ', '#   #    #', '##### ####', '#   ##   #', '#   ##   #', '#   # ####'];
      a.remove();
      tfxMore('<svg class="tfx-px" viewBox="0 0 11 7">' + d.map((r, y) => Array.from(r).map((c, x) => c === '#' ? '<path d="M' + (x > 4 ? x + 1 : x) + ' ' + y + 'h1.04v1.04h-1.04z"/>' : '').join('')).join('') + '</svg>')(w);
    },
  };
  const TFX_LEAD = [], TFX_MOVES = [];
  function tfxBring(o) {
    if (o.word) TFX_GO[o.id] = tfxLetters(o.word);
    if (o.part !== undefined) TFX_PARTS[o.id] = o.part;
    if (o.tab === 'animate' && o.shelf === 'Move effects') { TFX_MOVES.push([o.id, o.after]); return; }
    if (o.tab === 'animate') { if (TFX_LEAD.indexOf(o.id) < 0) TFX_LEAD.push(o.id); return; }
    const all = TFX_SHELVES[o.tab]; let on = all.find(s => s[0] === o.shelf);
    if (!on) { on = [o.shelf, []]; all.splice(all.findIndex(s => s[0] === o.below) + 1 || all.length, 0, on); }
    if (on[1].indexOf(o.id) < 0) on[1][o.first ? 'unshift' : 'push'](o.id);
  }
  (FM.tfxTiles || []).forEach(tfxBring);
  function tfxPlay(w) {
    const id = (/(?:^|\s)fx-([a-z0-9]+)/.exec(w.className) || [])[1], a = w.querySelector('.tfx-aa');
    if (!id || !a) return;
    if (TFX_GO[id]) { const g = el('span', 'tfx-go'); g.innerHTML = TFX_GO[id]; a.replaceWith(g); }
    else if (TFX_PARTS[id]) TFX_PARTS[id](w, a);
  }
  function tfxTile(id, L) {
    const reg = FM.fxRegistry.get(id), has = tfxHas(L, id);
    const t = el('button', 'tfx-tile'); t.type = 'button';
    t.setAttribute('aria-label', reg.label + (has ? ', on this text' : ''));
    if (has) { const b = el('span', 'tfx-onb'); b.setAttribute('aria-hidden', 'true'); b.innerHTML = TFX_TICK; t.appendChild(b); }
    t.appendChild(tfxWell(id)); t.appendChild(el('span', 'tfx-nm', reg.label));
    t.addEventListener('click', guardedAdd(t, id));
    m5Attach(t, reg);
    return t;
  }
  function tfxStrokeTile(L) {
    const on = !!(L && L.stroke && L.stroke.enabled);
    const t = el('button', 'tfx-tile' + (on ? ' tfx-pk' : '')); t.type = 'button'; t.setAttribute('aria-pressed', String(on));
    t.setAttribute('aria-label', 'Outline' + (on ? ', on this text' : ''));
    if (on) { const b = el('span', 'tfx-onb'); b.setAttribute('aria-hidden', 'true'); b.innerHTML = TFX_TICK; t.appendChild(b); }
    t.appendChild(tfxWell('_stroke')); t.appendChild(el('span', 'tfx-nm', 'Outline'));
    t.addEventListener('click', () => {
      const l = tfxLive(); if (!l) return;
      l.stroke = Object.assign({ enabled: false, width: 6, color: '#000000' }, l.stroke || {});
      l.stroke.enabled = !l.stroke.enabled;
      tfxSave(true); rebuild(); paintPicks();
    });
    return t;
  }
  function tfxLabel(name) { return String(name || '').replace(/ effects$/, ''); }
  function tfxBody(tab) {
    const body = el('div', 'tfx-body'); body.setAttribute('role', 'tabpanel');
    const L = tfxLive();
    tfxShelves(tab).forEach(sh => {
      const ids = sh[1].filter((id, i, a) => a.indexOf(id) === i && (id === '_stroke' || (FM.fxRegistry.get(id) && FM.fxRegistry.supportsLayer(id, L))));
      if (!ids.length) return;
      const lab = el('div', 'tfx-sh', tfxLabel(sh[0])); lab.setAttribute('aria-hidden', 'true'); body.appendChild(lab);
      const shelf = el('div', 'tfx-shelf'); shelf.setAttribute('role', 'group'); shelf.setAttribute('aria-label', sh[0]);
      ids.forEach(id => shelf.appendChild(id === '_stroke' ? tfxStrokeTile(L) : tfxTile(id, L)));
      body.appendChild(shelf);
    });
    if (!body.children.length) body.appendChild(el('div', 'tfx-none', 'No effects here for this text.'));
    body.querySelectorAll('.tfx-well').forEach(tfxPlay);
    return body;
  }
  FM._pickerStaysOpen = 'GestureEvent' in window || !!(window.CSS && CSS.supports && CSS.supports('-webkit-touch-callout', 'none'));
  let _trying = null;
  FM.colourTrying = () => !!(_trying && _trying.isConnected);
  FM.colourPick = function (inp, show, land, back) {
    const v = () => String(inp.value).toLowerCase();
    let from = v(), due = false, watch = 0;
    const seen = c => { if (c === from) { if (_trying === inp) _trying = null; back(); } else { _trying = inp; show(c); } };
    const end = c => { if (_trying === inp) _trying = null; if (c === from) back(); else { from = c; land(c); } };
    const done = () => { window.removeEventListener('pointerdown', done, true); clearInterval(watch); if (due) { due = false; end(v()); } };
    inp.addEventListener('click', () => { if (!due) from = v(); });
    inp.addEventListener('input', () => seen(v()));
    inp.addEventListener('change', () => {
      if (!FM._pickerStaysOpen) { end(v()); return; }
      if (!due) { window.addEventListener('pointerdown', done, true); watch = setInterval(() => { if (!inp.isConnected) done(); }, 250); }
      due = true; seen(v());
    });
    inp.addEventListener('blur', done);
  };
  FM.tfx2 = { SWATCHES: TFX_SWATCHES, TABS: TFX_TABS, TICK: TFX_TICK, shelves: tfxShelves, well: tfxWell, hex: tfxHex, label: tfxLabel, rest: tfxRest, resting: tfxResting, bring: tfxBring, lead: TFX_LEAD, moves: TFX_MOVES };

  function rebuild() {
    if (_side === 'filters' && !fltHere()) { if (FM.fxFilters) FM.fxFilters.clear(); sideIs('visual'); }
    const fltY = _side === 'filters' ? scrollEl.scrollTop : 0;
    emptyList(scrollEl); rowRides(root);
    { const kp = root.querySelector('.fxb-commit-keep'); if (kp && kp._paint) kp._paint(); }
    const tg = modeToggle();
    const topRow = root.querySelector('.fxb-top');
    const stale = topRow && topRow.querySelector('.fxmode'); if (stale) stale.remove();
    if (tg) {
      if (topRow) {
        topRow.insertBefore(tg, topRow.querySelector('.fxb-search-btn'));
      } else {
        scrollEl.appendChild(tg);
      }
    }
    if (_side === 'filters') { fltSide(fltY); return; }
    const q = (searchInput.value || '').trim();
    mes2Field(q);
    const tfx = tfx2On();
    root.classList.toggle('fxb-tfx2', tfx);
    if (tfx && !q) {
      scrollEl.appendChild(tfxHead());
      if (_tfxTab !== 'all') { scrollEl.appendChild(tfxBody(_tfxTab)); tfxPaintSwatches(); stopAuto(); return; }
      tfxPaintSwatches();
    }
    if (q) { scrollEl.appendChild(buildSearchResults(q)); stopAuto(); return; }
    if (onLead()) { scrollEl.appendChild(buildLead()); stopAuto(); return; }
    const feat = buildFeatured();
    scrollEl.appendChild(feat.sec);
    scrollEl.appendChild(buildPaged(rerenderPaged));
    scrollEl.appendChild(buildCategories());
    _featRow = feat.row;
    if (!_catDepth) startAuto(feat.row);
  }
  function rerenderPaged() {
    const oldSec = scrollEl.querySelector('.fxb-recents');
    if (!oldSec) { rebuild(); return; }
    oldSec.replaceWith(buildPaged(rerenderPaged));
  }
  function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  const CAROUSEL_PAUSE_MS = 8000;
  let _mouse = null;
  const sawPointer = (e) => { _mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; };
  ['pointermove', 'pointerdown', 'pointerover'].forEach(t => document.addEventListener(t, sawPointer, { capture: true, passive: true }));
  document.documentElement.addEventListener('pointerleave', () => { _mouse = null; });
  function mouseOn(row) {
    if (!_mouse) return false;
    const r = row.getBoundingClientRect();
    if (_mouse.x < r.left || _mouse.x >= r.right || _mouse.y < r.top || _mouse.y >= r.bottom) return false;
    const at = document.elementFromPoint(_mouse.x, _mouse.y);
    return !!(at && row.parentElement && row.parentElement.contains(at));
  }
  const CAROUSEL_OPEN_MS = 3000;
  FM.carouselPause = function (row, get, set) {
    const push = (ms) => { const t = perfNow() + ms; if (t > get()) set(t); };
    let under = false;
    row._autoWaits = () => {
      if (mouseOn(row)) { under = true; return true; }
      if (under) { under = false; push(CAROUSEL_PAUSE_MS); }
      if (perfNow() - row._autoFrom < CAROUSEL_OPEN_MS && row.scrollLeft < 2) return true;
      return perfNow() < get();
    };
    let held = false, lastInput = -1e9;
    const touched = () => { lastInput = perfNow(); };
    row.addEventListener('pointerdown', () => { held = true; touched(); push(60000); });
    const release = () => { if (!held) return; held = false; touched(); set(perfNow() + CAROUSEL_PAUSE_MS); };
    row.addEventListener('pointerup', release);
    row.addEventListener('pointercancel', release);
    row.addEventListener('wheel', () => { touched(); push(CAROUSEL_PAUSE_MS); }, { passive: true });
    row.addEventListener('keydown', () => { touched(); push(CAROUSEL_PAUSE_MS); });
    row.addEventListener('scroll', () => {
      if (Math.abs(row.scrollLeft - (typeof row._autoLeft === 'number' ? row._autoLeft : -99)) <= 1) return;
      if (!held && perfNow() - lastInput > 2500) return;
      touched();
      push(held ? 60000 : CAROUSEL_PAUSE_MS);
    }, { passive: true });
  };
  FM._carouselPauseMs = CAROUSEL_PAUSE_MS;
  FM._carouselOpenMs = CAROUSEL_OPEN_MS;
  FM._fxAutoPausedFor = function () { return Math.max(0, autoPauseUntil - perfNow()); };
  function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = 0; } }
  function startAuto(row) {
    stopAuto();
    if (row) row._autoFrom = perfNow();
    autoTimer = setInterval(() => {
      if (!row || !row.isConnected) { stopAuto(); return; }
      if (row._autoWaits()) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 2) return;
      if (row.scrollLeft >= max - 0.5) return;
      row.scrollLeft = Math.min(max, row.scrollLeft + 1.2);
      row._autoLeft = row.scrollLeft;
    }, 30);
  }
  FM._buildFeaturedSrc = function () { return String(buildFeatured); };


  FM.fxBrowser = {
    isFav: isFav, toggleFav: toggleFav,
    starred: function () {
      if (!root || !this.isOpen()) return;
      if (_side === 'filters') { rebuild(); return; }
      root.querySelectorAll('.fxb-star').forEach(s => { const t = s.closest('[data-fxid]'); if (!t) return; const on = isFav(t.dataset.fxid); s.classList.toggle('on', on); emStar(s, on); });
      if (scrollEl.querySelector('.fxb-recents')) rerenderPaged();
      root.querySelectorAll('.fxb-favview').forEach(v => { if (v._again) v._again(); });
    },
    isOpen: function () { return !!(root && !root.classList.contains('hidden')); },
    pauseLoop: function () {
      const L = _loopTimer && !_held ? liveLayer() : null, st = L ? +L.start || 0 : 0;
      if (!L || nothingMoves(st, st + Math.max(0.25, +L.duration || 0))) return false;
      _paused = true; _loopGen++; clearTimeout(_loopTimer); _loopTimer = 0;
      if (FM._pacedWait) FM._pacedWait(0);
      return true;
    },
    side: function () { return _side; },
    fltTop: function (typing) {
      if (!root || root.classList.contains('hidden') || _side !== 'filters') return false;
      scrollEl.scrollTop = 0;
      const q = typing ? scrollEl.querySelector('.flt-q') : null;
      if (q) q.focus({ preventScroll: true });
      return true;
    },
    hasFilters: function (layer) { return !!(layer && mes2On() && FM.fxFilters && FM.filters && FM.filters.all().length); },
    layerId: function () { return _layer ? _layer.id : null; },
    _addEffect: function (id, preset) { return addEffect(id, preset); },
    recents: function () { return readList(RECENTS_KEY); },
    thumbFor: function (id) { const reg = FM.fxRegistry.get(id); if (!reg) return null; const th = thumb(reg); th.dataset.tile = reg.id; return th; },
    addTo: function (layer, id) { if (!layer || !id) return false; _layer = layer; _into = null; return addEffect(id, tapFor(id)); },
    _openCategory: function (cat) {
      const c = (cat && typeof cat === 'object') ? cat : (FM.fxRegistry.categories() || []).filter(x => x.key === cat)[0];
      if (!c) throw new Error('no such effect category: ' + cat);
      return openCategory(c);
    },
    init: function () {
      root = document.getElementById('fx-browser'); if (!root) return;
      scrollEl = root.querySelector('.fxb-scroll');
      searchInput = root.querySelector('.fxb-search-input');
      const exitBrowser = () => { if (_side === 'filters') { if (!fltAdd()) FM.fxBrowser.close(); return; } if (_picked.length) commitPicks(); else FM.fxBrowser.close(); };
      FM._fxExitBrowser = exitBrowser;
      root._fxExit = exitBrowser;
      root._fxHold = () => {
        const ran = !!_loopTimer, seen = !!FM._fxPreview;
        if (_paused && _anchorScene === FM.scene) _anchorTime = FM.time;
        holdLoop();
        return () => {
          if (root.classList.contains('hidden')) return;
          const l = !ran && seen && _picked.length ? liveLayer() : null;
          if (ran) restartPreview(); else if (l) { FM._fxPreview = { id: l.id, list: previewStack(l) }; if (FM.requestRender) FM.requestRender(); }
        };
      };
      root.querySelector('.fxb-close').addEventListener('click', exitBrowser);
      root.addEventListener('pointerdown', (e) => { if (e.target === root) exitBrowser(); });
      if (!root.querySelector('.fxb-commit')) {
        const bar = el('div', 'fxb-commit hidden');
        const clear = el('button', 'fxb-commit-clear', 'Clear');
        const go = el('button', 'fxb-commit-go', 'Add');
        const keep = el('button', 'fxb-commit-keep');
        const paintKeep = () => {
          const on = keepValues();
          keep.classList.toggle('on', on);
          if (m5Look()) { keep.innerHTML = TFX_TICK; keep.appendChild(document.createTextNode('Keep preview values')); keep.setAttribute('aria-pressed', String(on)); }
          else { keep.textContent = on ? 'Keep preview values' : 'Add naked'; keep.removeAttribute('aria-pressed'); }
          keep.title = on
            ? 'Effects land with the values the preview was drawn with'
            : 'Effects land fresh, with their default values';
        };
        keep.addEventListener('click', () => { setKeepValues(!keepValues()); paintKeep(); });
        keep._paint = paintKeep;
        paintKeep();
        clear.addEventListener('click', () => { m5Leave(); _picked = []; paintPicks(); restartPreview(); });
        go.addEventListener('click', () => commitPicks());
        bar.appendChild(clear); bar.appendChild(keep); bar.appendChild(go);
        root.appendChild(bar);
      }
      const searchBtn = root.querySelector('.fxb-search-btn');
      searchBtn.addEventListener('click', e => { if (_side !== 'filters') return; e.stopImmediatePropagation(); const f = scrollEl.querySelector('.flt-q'); if (f) f.focus(); });
      scrollEl.addEventListener('keydown', e => {
        if ((e.key !== 'Escape' && e.code !== 'Escape') || _side !== 'filters' || !e.target.classList || !e.target.classList.contains('flt-q') || e.target.value) return;
        e.preventDefault(); e.stopPropagation(); exitBrowser();
      });
      searchBtn.addEventListener('click', () => { searchInput.classList.toggle('hidden'); rowRides(root); if (!searchInput.classList.contains('hidden')) searchInput.focus(); else { searchInput.value = ''; rebuild(); } });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' && e.code !== 'Escape') return;
        e.preventDefault(); e.stopPropagation();
        if ((searchInput.value || '').trim()) { searchInput.value = ''; rebuild(); return; }
        searchInput.classList.add('hidden');
        if (FM._fxExitBrowser) FM._fxExitBrowser();
      });
      searchInput.addEventListener('input', () => { clearTimeout(_searchDebounce); _searchDebounce = setTimeout(rebuild, 120); });
    },
    open: function (layer, opts) {
      if (!root) FM.fxBrowser.init();
      if (!root) return;
      if (fltBeside(layer, opts)) return;
      const to = layer || (FM.scene && FM.layerById(FM.scene, FM.scene.selectedId));
      const here = !!(_layer && to && to.id === _layer.id && document.body.classList.contains('fxb-desk3') && !root.classList.contains('hidden'));
      const up = here && _anchorScene === FM.scene;
      const into = (opts && opts.into) || null;
      if (up && into === intoNow(to)) { _into = into; return; }
      _layer = to;
      _into = into; _intoNth = -1; intoNow(to);
      if (!_layer) { if (FM.toast) FM.toast('Select a layer first', 1400); return; }
      searchInput.value = ''; searchInput.classList.add('hidden');
      if (!up) {
        _picked = []; _held = false; _paused = false;
        _tfxTab = 'style';
        _anchorTime = (typeof FM.time === 'number') ? FM.time : null;
        _anchorScene = FM.scene;
      }
      oneList(opts && opts.side);
      const sheet = FM.fxSheet(root);
      if (_side === 'filters' && FM.fxFilters) FM.fxFilters.clear();
      sideIs(opts && opts.side === 'filters' && fltHere() ? 'filters' : 'visual');
      if (_side === 'filters') { _anchorTime = null; _anchorScene = null; scrollEl.scrollTop = 0; }
      root.classList.remove('hidden');
      rebuild(); rowBack(root);
      paintPicks();
      if (_side === 'filters') return;
      if (sheet) restartPreview();
    },
    close: function () {
      _into = null; if (!root) return;
      root.classList.add('hidden');
      rePark();
      const parked = parkedTime();
      if (_side === 'filters') { sideIs('visual'); if (FM.fxFilters) FM.fxFilters.clear(); emptyList(scrollEl); }
      m5Drop(); _picked = []; _anchorTime = null; _anchorScene = null; FM.fxSheet(root, false);
      stopPreview(parked); stopAuto();
      if (FM.fxThumbs) FM.fxThumbs.stopAll(root);
      root.querySelectorAll('.fxb-catview').forEach(v => v.remove());
      _catDepth = 0;
      if (FM.releaseScratchSoon) FM.releaseScratchSoon();
    },
  };
})(window.FM);
