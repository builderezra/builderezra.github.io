window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const MS = 320;
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const OLD_MS = 150;
  const NEW_AT = 140, NEW_MS = 180;
  const XF_AT = 50, XF_MS = 200;
  const EDGE_MS = 120;
  const GONE_MS = 200;
  const RISE_AT = 120, RISE_MS = 200;
  const FRESH_MS = 1500;
  const MAX_FLY = 120;
  const PAD_X = 16, PAD_Y = 6;
  const GUARD_MS = MS + 400;
  let snap = null;
  let live = null;
  let gen = 0, hooked = false;

  const $ = id => document.getElementById(id);
  const now = () => (window.performance && performance.now) ? performance.now() : Date.now();
  const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canPlay = () => !!(window.Element && Element.prototype.animate) && !reduced() && !document.hidden && !FM.playing;
  const box = (l, t, r, b) => ({ left: l, top: t, right: r, bottom: b, width: Math.max(0, r - l), height: Math.max(0, b - t) });
  const rectOf = el => { const r = el.getBoundingClientRect(); return box(r.left, r.top, r.right, r.bottom); };
  const isect = (a, b) => box(Math.max(a.left, b.left), Math.max(a.top, b.top), Math.min(a.right, b.right), Math.min(a.bottom, b.bottom));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist = (r, mid) => Math.max(0, r.left - mid, mid - r.right);
  function region(ed) {
    if (ed === 'full') {
      const sc = $('timeline'), root = $('tl-tracks');
      if (!sc || !root) return null;
      const v = rectOf(sc), hs = document.querySelector('#tl-rulerrow .tl-headspace'), ru = $('tl-rulerrow');
      const l = hs ? Math.max(v.left, hs.getBoundingClientRect().right) : v.left;
      const t = ru ? Math.max(v.top, ru.getBoundingClientRect().bottom) : v.top;
      return { root: root, sel: '.clip[data-id]', clip: box(l, t, v.right, v.bottom), view: v, sec: null };
    }
    const sc = $('sm-scroll'), root = $('sm-timeline');
    if (!sc || !root) return null;
    const v = rectOf(sc);
    return { root: root, sel: '.sm-item[data-id]', clip: v, view: v, sec: $('sm-sections') };
  }
  function insets(r, c) {
    return { t: clamp(c.top - r.top, 0, r.height), b: clamp(r.bottom - c.bottom, 0, r.height),
             l: clamp(c.left - r.left, 0, r.width), r: clamp(r.right - c.right, 0, r.width) };
  }
  function boxesOf(ed) {
    const g = region(ed);
    if (!g) return null;
    const secR = g.sec ? rectOf(g.sec) : null, v = g.view, items = new Map();
    g.root.querySelectorAll(g.sel).forEach(el => {
      const id = el.dataset.id;
      if (!id || items.has(id)) return;
      const r = rectOf(el), shown = r.width > 0 && r.height > 0;
      if (shown && (r.right < v.left - v.width || r.left > v.right + v.width)) return;
      const cl = (secR && g.sec.contains(el)) ? isect(g.clip, secR) : g.clip;
      const ins = shown ? insets(r, cl) : null;
      const vis = !!ins && r.width - ins.l - ins.r > 0.5 && r.height - ins.t - ins.b > 0.5;
      items.set(id, { el: el, r: r, shown: shown, vis: vis, ins: ins, cl: cl });
    });
    return { items: items };
  }
  const STRIP = ['id', 'data-id', 'tabindex', 'role', 'aria-label', 'title'];
  function cloneBox(n) {
    const c = n.cloneNode(true);
    [c].concat(Array.prototype.slice.call(c.querySelectorAll('[id],[data-id],[tabindex],[role],[aria-label],[title]')))
      .forEach(e => STRIP.forEach(k => e.removeAttribute(k)));
    c.classList.add('edm-clone');
    const src = n.querySelectorAll('canvas'), dst = c.querySelectorAll('canvas');
    Array.prototype.forEach.call(src, (cv, i) => {
      const d = dst[i];
      if (!d || !cv.width || !cv.height) return;
      try { d.width = cv.width; d.height = cv.height; d.getContext('2d').drawImage(cv, 0, 0); } catch (e) {}
    });
    return c;
  }
  function capture(from, to) {
    stop();
    snap = null;
    if (!canPlay()) return false;
    let B = null;
    try { B = boxesOf(from); } catch (e) { B = null; }
    if (!B) return false;
    const mid = window.innerWidth / 2;
    Array.from(B.items.values()).filter(it => it.vis)
      .sort((a, b) => dist(a.r, mid) - dist(b.r, mid)).slice(0, MAX_FLY * 2)
      .forEach(it => { try { it.clone = cloneBox(it.el); } catch (e) {} });
    const panel = $('timeline-panel'), sc = $('sm-scroll'), sec = $('sm-sections');
    snap = { from: from, to: to, at: now(), items: B.items, panelTop: panel ? panel.getBoundingClientRect().top : 0,
             scroll: from === 'simple' ? { x: sc ? sc.scrollLeft : 0, y: sec ? sec.scrollTop : 0 } : null };
    return true;
  }
  function play() {
    const s = snap;
    snap = null;
    if (!s || !canPlay() || now() - s.at > FRESH_MS) return false;
    const on = document.body.classList.contains('ed-simple') ? 'simple' : 'full';
    if (on !== s.to) return false;
    stop();
    hook();
    const L = live = { gen: ++gen, from: s.from, to: s.to, anims: [], flights: [], layer: null, ghost: null, timer: 0, held: false };
    try { build(s, L); } catch (e) { try { console.warn('[editor-morph] landed early:', e); } catch (_) {} stop(); return false; }
    if (live !== L || !L.flights.length) { stop(); return false; }
    L.timer = setTimeout(() => { if (live === L && !L.held) stop(); }, GUARD_MS);
    Promise.all(L.anims.map(a => a.finished.catch(() => null))).then(() => { if (live === L && !L.held) stop(); });
    return true;
  }

  function build(s, L) {
    const B = boxesOf(s.to);
    if (!B) throw new Error('no timeline to land in');
    const anim = (el, kf, o, tag) => {
      if (!el || !el.animate || !el.isConnected) return null;
      const a = el.animate(kf, o);
      a.id = 'edm-' + tag;
      L.anims.push(a);
      return a;
    };
    const panel = $('timeline-panel');
    if (panel) {
      const dy = s.panelTop - panel.getBoundingClientRect().top;
      if (Math.abs(dy) >= 1) {
        anim(panel, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: MS, easing: EASE }, 'panel');
        const band = $('inspector-panel');
        if (band && !(window.matchMedia && window.matchMedia('(max-width: 700px)').matches)) anim(band, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: MS, easing: EASE }, 'band');
      }
    }
    const full = $('timeline'), simple = $('sm-timeline');
    if (s.from === 'full') {
      anim(full, [{ visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: 0 }], { duration: OLD_MS, easing: 'ease-in' }, 'old');
      anim(simple, [{ opacity: 0 }, { opacity: 1 }], { duration: NEW_MS, delay: NEW_AT, easing: 'ease-out', fill: 'backwards' }, 'new');
      anim(['sm-tools', 'sm-tray'].map($).filter(e => e && e.getClientRects().length)[0] || null, [{ transform: 'translateY(100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: RISE_MS, delay: RISE_AT, easing: EASE, fill: 'backwards' }, 'rise');
    } else {
      ghost(s, L, anim);
      anim(full, [{ opacity: 0 }, { opacity: 1 }], { duration: NEW_MS, delay: NEW_AT, easing: 'ease-out', fill: 'backwards' }, 'new');
    }
    const layer = L.layer = document.createElement('div');
    layer.id = 'ed-morph';
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    document.body.appendChild(layer);
    const mid = window.innerWidth / 2, plans = [];
    new Set(Array.from(s.items.keys()).concat(Array.from(B.items.keys()))).forEach(id => {
      const a = s.items.get(id), b = B.items.get(id);
      const av = !!(a && a.vis && a.clone), bv = !!(b && b.vis);
      if (!av && !bv) return;
      if (av && bv) plans.push({ id: id, k: 'fly', a: a, b: b, d: dist(b.r, mid) });
      else if (av) plans.push({ id: id, k: (b && b.shown) ? 'out' : 'gone', a: a, b: b, d: dist(a.r, mid) });
      else if (a && a.shown) plans.push({ id: id, k: 'in', a: a, b: b, d: dist(b.r, mid) });
    });
    plans.sort((p, q) => p.d - q.d).slice(0, MAX_FLY).forEach(p => fly(p, L, anim));
  }
  function ghost(s, L, anim) {
    const g = $('sm-timeline');
    if (!g) return;
    L.ghost = g;
    L.ghostAria = g.getAttribute('aria-hidden');
    L.ghostCls = g.hasAttribute('class');
    g.classList.add('edm-out');
    g.setAttribute('aria-hidden', 'true');
    const sc = $('sm-scroll'), inner = $('sm-inner'), sec = $('sm-sections'), stack = sec && sec.querySelector('.sm-secstack');
    if (s.scroll && sc && inner) {
      const dx = s.scroll.x - sc.scrollLeft;
      if (Math.abs(dx) >= 0.5) anim(inner, [{ transform: 'translateX(' + (-dx) + 'px)' }, { transform: 'translateX(' + (-dx) + 'px)' }], { duration: MS, fill: 'both' }, 'ghostx');
    }
    if (s.scroll && sec && stack) {
      const dy = s.scroll.y - sec.scrollTop;
      if (Math.abs(dy) >= 0.5) anim(stack, [{ transform: 'translateY(' + (-dy) + 'px)' }, { transform: 'translateY(' + (-dy) + 'px)' }], { duration: MS, fill: 'both' }, 'ghosty');
    }
    anim(g, [{ opacity: 1 }, { opacity: 0 }], { duration: OLD_MS, easing: 'ease-in', fill: 'forwards' }, 'old');
  }

  const px = v => (Math.round(v * 100) / 100) + 'px';
  const geo = r => ({ left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height) });
  const side = (v, pad) => v > 0.25 ? px(v) : px(-pad);
  const clipOf = ins => 'inset(' + side(ins.t, PAD_Y) + ' ' + side(ins.r, PAD_X) + ' ' + side(ins.b, PAD_Y) + ' ' + side(ins.l, PAD_X) + ')';
  function edge(r, cl) {
    const top = (r.top + r.height / 2 < (cl.top + cl.bottom) / 2) ? cl.top : cl.bottom - r.height;
    return box(r.left, top, r.right, top + r.height);
  }
  const sideIns = ins => ({ t: 0, b: 0, l: ins ? ins.l : 0, r: ins ? ins.r : 0 });
  function fly(p, L, anim) {
    const a = p.a, b = p.b, k = p.k;
    let from, fi, to, ti;
    if (k === 'fly') { from = a.r; fi = a.ins; to = b.r; ti = b.ins; }
    else if (k === 'out') { from = a.r; fi = a.ins; to = edge(b.r, b.cl); ti = sideIns(a.ins); }
    else if (k === 'gone') { from = a.r; fi = a.ins; to = a.r; ti = a.ins; }
    else { from = edge(a.r, a.cl); fi = sideIns(b.ins); to = b.r; ti = b.ins; }
    const w = document.createElement('div');
    w.className = 'edm-fly';
    w.dataset.edmId = p.id;
    w.dataset.edmK = k;
    Object.assign(w.style, geo(to));
    w.style.clipPath = clipOf(ti);
    const oc = k !== 'in' ? a.clone : null;
    let nc = null;
    if (k === 'fly' || k === 'in') { try { nc = cloneBox(b.el); } catch (e) { nc = null; } }
    if (oc) w.appendChild(oc);
    if (nc) w.appendChild(nc);
    if (oc && nc) oc.style.opacity = '0';
    if (k === 'out' || k === 'gone') w.style.opacity = '0';
    L.layer.appendChild(w);
    if (k !== 'gone') {
      anim(w, [Object.assign(geo(from), { clipPath: clipOf(fi) }), Object.assign(geo(to), { clipPath: clipOf(ti) })], { duration: MS, easing: EASE }, 'fly');
    }
    if (oc && nc) {
      anim(oc, [{ opacity: 1 }, { opacity: 0 }], { duration: XF_MS, delay: XF_AT, fill: 'backwards' }, 'xf');
      anim(nc, [{ opacity: 0 }, { opacity: 1 }], { duration: XF_MS, delay: XF_AT, fill: 'backwards' }, 'xf');
    }
    if (k === 'in') anim(w, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: EDGE_MS / MS }, { opacity: 1, offset: 1 }], { duration: MS }, 'edge');
    if (k === 'out') anim(w, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 1 - EDGE_MS / MS }, { opacity: 0, offset: 1 }], { duration: MS }, 'edge');
    if (k === 'gone') anim(w, [{ opacity: 1 }, { opacity: 0 }], { duration: GONE_MS, easing: 'ease-in' }, 'gone');
    if (a && a.el) anim(a.el, [{ opacity: 0 }, { opacity: 0 }], { duration: MS }, 'hide');
    if ((k === 'fly' || k === 'in') && b && b.el) anim(b.el, [{ opacity: 0 }, { opacity: 0 }], { duration: MS }, 'hide');
    L.flights.push({ id: p.id, k: k, from: { x: from.left, y: from.top, w: from.width, h: from.height }, to: { x: to.left, y: to.top, w: to.width, h: to.height } });
  }
  function stop() {
    const L = live;
    if (!L) return;
    live = null;
    clearTimeout(L.timer);
    L.anims.forEach(a => { try { a.cancel(); } catch (e) {} });
    if (L.layer && L.layer.parentNode) L.layer.parentNode.removeChild(L.layer);
    const g = L.ghost;
    if (g) {
      g.classList.remove('edm-out');
      if (!L.ghostCls && !g.className) g.removeAttribute('class');
      if (L.ghostAria == null) g.removeAttribute('aria-hidden'); else g.setAttribute('aria-hidden', L.ghostAria);
    }
  }
  function forget() { snap = null; stop(); }
  function hook() {
    if (hooked) return;
    hooked = true;
    const land = () => { if (live) stop(); };
    window.addEventListener('resize', land);
    window.addEventListener('pagehide', land);
    document.addEventListener('visibilitychange', () => { if (document.hidden) land(); });
    document.addEventListener('pointerdown', land, true);
    document.addEventListener('keydown', land, true);
    if (FM.timeline && FM.timeline.onRebuilt) FM.timeline.onRebuilt(own => { if (own !== true) land(); });
  }

  FM.editorMorph = {
    MS: MS,
    capture: capture,
    play: play,
    stop: stop,
    forget: forget,
    live: () => !!live,
    _state: () => live ? { gen: live.gen, from: live.from, to: live.to, flights: live.flights.slice(), anims: live.anims.length } : null,
    _hold() { if (!live) return null; clearTimeout(live.timer); live.held = true; live.anims.forEach(a => { try { a.pause(); } catch (e) {} }); return live.anims.slice(); }
  };
})(window.FM);
