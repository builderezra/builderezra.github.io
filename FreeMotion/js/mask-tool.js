window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  let overlay = null, bar = null, raf = 0;
  let pts = null;
  let closed = false;
  let drag = null;
  let sel = -1;
  let seedOf = null;
  let seedT = 0;
  let seedK = null;
  let dirty = false;
  let lastTap = { t: 0, pi: -1 };

  const preview = () => document.getElementById('preview');
  function layer() { return active ? FM.scene.layers.find(l => l.id === active.layerId) : null; }
  function mask() { const l = layer(); return l && l.masks ? l.masks.find(m => m && m.id === active.maskId) : null; }
  function proj() { return (FM.scene && FM.scene.project) || { width: 1920, height: 1080 }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clonePts(a) { return a.map(p => p.slice()); }
  function dispScale() { return FM.previewDispScale ? FM.previewDispScale() : 1; }
  function evtToProj(e) {
    return FM.eventToProject(e);
  }

  function isAnim() { const m = mask(); return !!(m && FM.isAnimated && FM.isAnimated(m.path)); }
  function seedPts(m) {
    if (!m) return [];
    if (m.own === 1 && FM.evalMaskPath) {
      const sp = FM.maskSpace ? FM.maskSpace(layer(), FM.time) : null, p = FM.evalMaskPath(m, FM.time);
      return sp && Array.isArray(p) ? p.map(q => { const at = sp.map(q); return q[2] === 1 ? [at[0], at[1], 1] : at; }) : [];
    }
    if (FM.evalMaskPath) { const p = FM.evalMaskPath(m, FM.time); return Array.isArray(p) ? clonePts(p) : []; }
    if (Array.isArray(m.path)) return m.path;
    if (m.path && Array.isArray(m.path.kf) && m.path.kf.length) {
      const kf = m.path.kf, t = FM.time;
      let v = kf[0].v;
      for (let i = 0; i < kf.length; i++) { if (kf[i].t <= t + 1e-6) v = kf[i].v; }
      return Array.isArray(v) ? clonePts(v) : [];
    }
    return [];
  }
  function reseed(m) {
    drag = null;
    lastTap = { t: 0, pi: -1 };
    dirty = false;
    pts = seedPts(m); seedT = FM.time;
    closed = pts.length >= 3 && m.closed !== false;
    if (!isAnim() && !Array.isArray(m.path)) m.path = pts;
    sel = -1; seedOf = m; seedK = keysOf(m);
    updateBar();
  }
  function keysOf(m) { const p = m.path, out = []; if (p && Array.isArray(p.kf)) p.kf.forEach(k => { out.push(k.t, k.v); }); else out.push(p);
    if (m.own === 1 && FM.maskSpace) { const sp = FM.maskSpace(layer(), FM.time); if (sp) [[0, 0], [1, 0], [0, 1]].forEach(q => { const at = sp.map(q); out.push(at[0], at[1]); }); }
    return out;
  }
  function followPlayhead(m) {
    if (drag || !m) return;
    const keys = keysOf(m), same = !!seedK && keys.length === seedK.length && keys.every((x, i) => x === seedK[i]);
    if (same && (!isAnim() || Math.abs((FM.time || 0) - seedT) < 1e-6)) return;
    const smoothWas = sel >= 0 && pts[sel] ? pts[sel][2] === 1 : null;
    const n0 = pts.length;
    pts = seedPts(m); seedT = FM.time; seedK = keys;
    dirty = false;
    if (pts.length !== n0) lastTap = { t: 0, pi: -1 };
    if (sel >= pts.length) sel = -1;
    const smoothNow = sel >= 0 && pts[sel] ? pts[sel][2] === 1 : null;
    if (smoothNow !== smoothWas) updateBar();
  }
  function flush() {
    const m = mask(); if (!m) return;
    m.closed = closed;
    let kept = null;
    if (m.own === 1) {
      const sp = FM.maskSpace ? FM.maskSpace(layer(), FM.time) : null; if (!sp) return;
      kept = pts.map(q => { const at = sp.back(q); return q[2] === 1 ? [at[0], at[1], 1] : at; }); delete m.shape;
    }
    if (isAnim()) {
      const t = FM.time, p = m.path, v = kept || clonePts(pts);
      const hit = p.kf.find(k => Math.abs(k.t - t) < FM._halfFrame());
      if (hit) hit.v = v;
      else { p.kf.push({ t: t, v: v, e: 'linear' }); p.kf.sort((a, b) => a.t - b.t); if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); }
    } else {
      m.path = kept || pts;
    }
    seedK = keysOf(m);
  }
  function commit() { dirty = true; flush(); if (FM.history) FM.history.commit(); FM.requestRender(); }
  function draw() {
    const l = layer(), m = mask(), cv = preview();
    if (!l || !m || !cv || !overlay) { FM.maskTool.stop(); return; }
    if (m !== seedOf) reseed(m);
    else followPlayhead(m);
    const r = FM.placeOverlayOnCanvas(overlay, cv);
    const dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const k = dispScale();
    const map = p => { const o = FM.projectToOverlay(cv, p[0], p[1]); return [o.x, o.y]; };
    tm2Read();
    if (!pts.length) return;
    if (tm2On() && tm2Marks(g, map)) return;
    const LT = document.documentElement.getAttribute('data-ui') === 'light';
    const CT = document.documentElement.getAttribute('data-ui') === 'cutline';
    const NL = LT || CT, AC = NL ? FM.newLook.tone('--n-focus') : '#29d9bb', ACR = NL ? FM.newLook.tone('--n-focus', 'rgb') : '41,217,187', RIM = NL ? '#1f0707' : '#06231d';
    g.beginPath();
    FM.buildSubPath(g, pts, closed, map);
    g.fillStyle = 'rgba(' + ACR + ',.14)';
    if (closed) g.fill();
    g.strokeStyle = 'rgba(' + ACR + ',.95)'; g.lineWidth = 1.5; g.stroke();
    if (closed) {
      g.lineWidth = 1.25;
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const mp = FM.subPathMidpoint(pts, i, true), q = map(mp);
        g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 6.2832);
        g.fillStyle = 'rgba(10,14,20,.85)'; g.fill(); g.stroke();
      }
    }
    pts.forEach((p, pi) => {
      const q = map(p), isSel = pi === sel, smooth = p[2] === 1;
      const closeTarget = !closed && pi === 0 && pts.length >= 3;
      g.beginPath();
      if (closeTarget) { g.arc(q[0], q[1], 8, 0, 6.2832); g.fillStyle = 'rgba(10,14,20,.6)'; g.fill(); g.lineWidth = 2; g.strokeStyle = AC; g.stroke(); return; }
      if (smooth) g.arc(q[0], q[1], isSel ? 6 : 5, 0, 6.2832);
      else g.rect(q[0] - (isSel ? 5.5 : 4.5), q[1] - (isSel ? 5.5 : 4.5), isSel ? 11 : 9, isSel ? 11 : 9);
      g.fillStyle = isSel ? AC : (LT ? '#ffffff' : '#c7d2e2'); g.fill();
      g.strokeStyle = RIM; g.lineWidth = 1.5; g.stroke();
    });
  }
  function loop() { if (!active) return; draw(); raf = requestAnimationFrame(loop); }
  function nearestPoint(pp) {
    const thr = 16 / dispScale(); let best = -1, bd = thr;
    pts.forEach((p, pi) => { const d = Math.hypot(p[0] - pp.x, p[1] - pp.y); if (d < bd) { bd = d; best = pi; } });
    return best;
  }
  function nearestMid(pp) {
    if (!closed) return -1;
    const thr = 16 / dispScale(); let best = -1, bd = thr, n = pts.length;
    for (let i = 0; i < n; i++) {
      const mp = FM.subPathMidpoint(pts, i, true), d = Math.hypot(mp[0] - pp.x, mp[1] - pp.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function delPoint(pi) {
    const min = closed ? 3 : 1;
    if (pts.length <= min) { if (FM.toast) FM.toast(closed ? 'A mask needs at least 3 points' : 'Tap the canvas to start drawing'); return; }
    pts.splice(pi, 1);
    if (sel === pi) sel = Math.max(0, pi - 1); else if (sel > pi) sel--;
    commit(); updateBar();
  }
  function toggleSmooth(pi) {
    const p = pts[pi]; if (!p) return;
    if (p[2] === 1) p.length = 2; else { p[2] = 1; p.length = 3; }
    commit();
  }
  function closePath() {
    if (pts.length < 3) { if (FM.toast) FM.toast('Add at least 3 points first'); return; }
    closed = true; sel = -1; commit(); updateBar();
    if (FM.toast && !tm2On()) FM.toast('Mask closed. Drag points to reshape');
  }
  const GRAB_SLOP = 6;
  function grab(e, pi, pp) {
    const p = pts[pi];
    return { pi: pi, sx: e.clientX, sy: e.clientY, px: pp.x, py: pp.y, ox: p ? p[0] : pp.x, oy: p ? p[1] : pp.y,
             slop: e.pointerType === 'mouse' ? 0 : GRAB_SLOP, moved: false };
  }
  function otherFinger(e) {
    return !!(drag && drag.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && overlay && overlay.hasPointerCapture && overlay.hasPointerCapture(drag.pid));
  }
  function own(e) { if (drag) { drag.pid = e.pointerId; drag.kind = e.pointerType; } }
  function onDown(e) {
    if (!active) return;
    e.preventDefault(); e.stopPropagation();
    if (otherFinger(e)) return;
    { const m0 = mask(); if (m0 && m0 === seedOf) followPlayhead(m0); }
    const pp = evtToProj(e);
    const P = proj(), cp = { x: clamp(pp.x, 0, P.width), y: clamp(pp.y, 0, P.height) };
    if (!closed) {
      if (pts.length >= 3) { const q = pts[0], d = Math.hypot(q[0] - pp.x, q[1] - pp.y); if (d <= 16 / dispScale()) { closePath(); return; } }
      const hit = nearestPoint(pp);
      if (hit >= 0) { drag = grab(e, hit, pp); sel = hit; }
      else { pts.push([cp.x, cp.y]); sel = pts.length - 1; drag = { pi: sel, follow: true }; dirty = true; flush(); FM.requestRender(); updateBar(); }
      draw();
      try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
      own(e);
      return;
    }
    const hp = nearestPoint(pp);
    if (hp >= 0) {
      const now = performance.now();
      if (now - lastTap.t < 350 && lastTap.pi === hp) { lastTap = { t: 0, pi: -1 }; delPoint(hp); return; }
      lastTap = { t: now, pi: hp };
      sel = hp; drag = grab(e, hp, pp); updateBar(); draw();
      try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
      own(e);
      return;
    }
    const hm = nearestMid(pp);
    if (hm >= 0) {
      const a = pts[hm], b = pts[(hm + 1) % pts.length];
      const mp = FM.subPathMidpoint(pts, hm, true);
      const np = (a[2] === 1 || b[2] === 1) ? [mp[0], mp[1], 1] : [mp[0], mp[1]];
      pts.splice(hm + 1, 0, np); sel = hm + 1; drag = grab(e, sel, pp);
      dirty = true; flush(); FM.requestRender(); updateBar(); draw();
      try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
      own(e);
      return;
    }
    sel = -1; updateBar(); draw();
  }
  function onMove(e) {
    if (!active || !drag) return;
    if (otherFinger(e)) return;
    e.preventDefault();
    const P = proj(), pp = evtToProj(e), p = pts[drag.pi];
    if (!p) return;
    if (drag.follow) { p[0] = clamp(pp.x, 0, P.width); p[1] = clamp(pp.y, 0, P.height); }
    else {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.slop) return;
      drag.moved = true;
      p[0] = clamp(drag.ox + (pp.x - drag.px), 0, P.width); p[1] = clamp(drag.oy + (pp.y - drag.py), 0, P.height);
    }
    dirty = true; flush(); FM.requestRender();
  }
  function onUp(e) {
    if (drag && !otherFinger(e)) { drag = null; if (FM.history) FM.history.commit(); try { overlay.releasePointerCapture(e.pointerId); } catch (_) {} }
  }
  function onResize() { if (active) draw(); }
  function mkBtn(label, cls) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label;
    b.style.cssText = 'min-height:40px;min-width:40px;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 16px;font-size:13px;cursor:pointer;';
    return b;
  }
  function updateBar() {
    if (!bar) return;
    bar.innerHTML = '';
    if (!closed) {
      if (sel >= 0 && pts.length) { const del = mkBtn('Delete', 'mk-del'); del.addEventListener('click', () => delPoint(sel)); bar.appendChild(del); }
      const close = mkBtn('Close path', 'mk-close');
      if (pts.length < 3) close.disabled = true, close.style.opacity = '.45';
      close.addEventListener('click', closePath); bar.appendChild(close);
    } else {
      if (sel >= 0) {
        const sm = mkBtn(pts[sel] && pts[sel][2] === 1 ? 'Corner' : 'Smooth', 'mk-smooth');
        sm.addEventListener('click', () => { toggleSmooth(sel); updateBar(); });
        const del = mkBtn('Delete', 'mk-del');
        del.addEventListener('click', () => delPoint(sel));
        bar.appendChild(sm); bar.appendChild(del);
      }
    }
    if (sel >= 0 && pts && pts[sel]) {
      const pad = document.createElement('div');
      pad.className = 'mk-pad';
      pad.title = 'Swipe here to move the selected point precisely';
      pad.style.cssText = 'flex:1 1 90px;min-width:70px;max-width:180px;min-height:40px;border:1px dashed var(--line);border-radius:12px;background:var(--panel-2);display:flex;align-items:center;justify-content:center;text-align:center;touch-action:none;cursor:grab;';
      pad.insertAdjacentHTML('beforeend', FM.PAD_MARK || '');
      pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Swipe here to move the selected point precisely');
      bar.appendChild(pad);
      FM.nudgePad(pad, {
        get: () => (pts[sel] ? [pts[sel][0], pts[sel][1]] : null),
        set: (x, y) => {
          const P = FM.scene.project;
          const p2 = pts[sel]; if (!p2) return;
          p2[0] = Math.max(0, Math.min(P.width, x));
          p2[1] = Math.max(0, Math.min(P.height, y));
          dirty = true; flush(); FM.requestRender(); draw();
        },
        end: () => { if (FM.history) FM.history.commit(); },
      });
    }

    const done = mkBtn('Done', 'mk-done');
    done.style.cssText += 'background:var(--accent);border-color:var(--accent);color:#06231d;font-weight:700;';
    done.addEventListener('click', () => FM.maskTool.stop());
    bar.appendChild(done);
    tm2Dress();
  }
  const TM2_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const TM2_ICO = {
    smooth: TM2_SVG + '<path d="M3.5 18.5C6 10 18 10 20.5 18.5"/><circle cx="12" cy="12.1" r="2.3"/></svg>',
    corner: TM2_SVG + '<path d="M3.5 19 12 8.2 20.5 19"/><rect x="9.7" y="5.9" width="4.6" height="4.6" rx=".7"/></svg>',
  };
  let tm2 = null, tm2Placed = false;
  function tm2On() { return document.body.classList.contains('n-tm2'); }
  function tm2Arm() {
    tm2 = null;
    document.body.classList.toggle('n-tm2', !!(FM._fullLook && FM._fullLook()));
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
    tm2Place();
    if (!tm2Placed) { tm2Placed = true; window.addEventListener('resize', function () { if (active && tm2On()) tm2Place(); }); }
  }
  function tm2Place() {
    if (!bar) return;
    const st = document.getElementById('stage'), desk = !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches);
    if (!tm2On() || desk || !st) { bar.style.removeProperty('--n-tm-max'); return; }
    bar.style.setProperty('--n-tm-max', Math.max(120, Math.round(window.innerHeight - st.getBoundingClientRect().bottom)) + 'px');
  }
  function tm2Dress() {
    if (!bar || !tm2On()) { tm2 = null; return; }
    const mk = function (tag, cls, html) { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; e.hidden = true; bar.appendChild(e); return e; };
    const n = pts ? pts.length : 0, p = (sel >= 0 && pts && pts[sel]) ? pts[sel] : null;
    tm2 = { x: null, y: null };
    tm2.title = mk('div', 'n-tm-t', '<b>Mask</b><span class="n-tm-n"></span>');
    tm2.title.querySelector('.n-tm-n').textContent = n ? n + ' point' + (n === 1 ? '' : 's') : '';
    mk('i', 'n-tm-b1');
    mk('span', 'n-tm-l n-tm-l1', 'Point');
    if (closed) {
      const seg = mk('div', 'n-tm-seg', '<button type="button" class="n-tm-smooth" role="radio">' + TM2_ICO.smooth + '<span>Smooth</span></button>' +
        '<button type="button" class="n-tm-corner" role="radio">' + TM2_ICO.corner + '<span>Corner</span></button>');
      seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Point type');
      const smooth = !!(p && p[2] === 1);
      [['.n-tm-smooth', !!p && smooth], ['.n-tm-corner', !!p && !smooth]].forEach(function (q) {
        const b = seg.querySelector(q[0]); b.classList.toggle('on', q[1]); b.setAttribute('aria-checked', q[1] ? 'true' : 'false'); b.disabled = !p;
      });
      seg.addEventListener('click', function (e) {
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        const want = b.classList.contains('n-tm-smooth'), now = !!(pts && pts[sel] && pts[sel][2] === 1);
        if (want !== now) { const t = bar.querySelector('.mk-smooth'); if (t) t.click(); }
      });
    }
    if (!bar.querySelector('.mk-del')) { const d0 = mk('button', 'n-tm-del0', 'Delete'); d0.type = 'button'; d0.disabled = true; }
    mk('i', 'n-tm-b2');
    mk('span', 'n-tm-l n-tm-l2', 'Nudge');
    const pad = bar.querySelector('.mk-pad');
    if (pad) {
      pad.removeAttribute('title');
      const rd = document.createElement('span'); rd.className = 'n-tm-rd'; rd.hidden = true;
      rd.innerHTML = '<b>X</b><span class="n-tm-x"></span> <b>Y</b><span class="n-tm-y"></span>';
      pad.appendChild(rd);
    } else mk('div', 'n-tm-pad0', FM.PAD_MARK || '');
    mk('div', 'n-tm-xy', '<span class="n-tm-f"><b>X</b><span class="n-tm-x"></span></span><span class="n-tm-f"><b>Y</b><span class="n-tm-y"></span></span>');
    mk('i', 'n-tm-b3');
    tm2Read();
  }
  function tm2Read() {
    if (!tm2 || !bar) return;
    const p = (sel >= 0 && pts && pts[sel]) ? pts[sel] : null;
    const x = p ? String(Math.round(p[0])) : '', y = p ? String(Math.round(p[1])) : '';
    if (x === tm2.x && y === tm2.y) return;
    tm2.x = x; tm2.y = y;
    bar.querySelectorAll('.n-tm-x').forEach(function (e) { e.textContent = x; });
    bar.querySelectorAll('.n-tm-y').forEach(function (e) { e.textContent = y; });
  }
  function tm2Marks(g, map) {
    const acc = FM.newLook.tone('--n-accent');
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); FM.buildSubPath(g, pts, closed, map);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3.5; g.stroke();
    if (closed) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fill(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke();
    if (closed) {
      for (let i = 0; i < pts.length; i++) {
        const q = map(FM.subPathMidpoint(pts, i, true));
        g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 6.2832);
        g.fillStyle = 'rgba(10,9,8,.85)'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.25; g.stroke();
      }
    }
    pts.forEach(function (p, pi) {
      const q = map(p), isSel = pi === sel, smooth = p[2] === 1;
      g.beginPath();
      if (!closed && pi === 0 && pts.length >= 3) { g.arc(q[0], q[1], 8, 0, 6.2832); g.fillStyle = 'rgba(10,9,8,.6)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke(); return; }
      const half = isSel ? 5.5 : 4.5;
      if (smooth) g.arc(q[0], q[1], isSel ? 6.5 : 5, 0, 6.2832);
      else g.rect(q[0] - half, q[1] - half, half * 2, half * 2);
      g.fillStyle = isSel ? acc : '#ffffff'; g.fill();
      g.strokeStyle = isSel ? '#ffffff' : 'rgba(10,9,8,.9)'; g.lineWidth = isSel ? 2 : 1.5; g.stroke();
    });
    g.restore();
    return true;
  }

  function teardown() {
    active = null; drag = null; pts = null; sel = -1; seedOf = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    window.removeEventListener('resize', onResize);
    if (overlay && overlay.parentElement) overlay.parentElement.removeChild(overlay); overlay = null;
    if (bar && bar.parentElement) bar.parentElement.removeChild(bar); bar = null;
    document.body.classList.remove('n-tm2'); tm2 = null;
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
    const fab = document.getElementById('add-fab');
    if (fab && fab._mkDisp !== undefined) { fab.style.display = fab._mkDisp; delete fab._mkDisp; }
  }

  FM.maskTool = {
    _select(i) { sel = (i == null ? -1 : i); updateBar(); draw(); },
    _points() { return pts ? pts.map(p => p.slice()) : []; },
    isActive() { return !!active; },
    layerId() { return active ? active.layerId : null; },
    maskId() { return active ? active.maskId : null; },
    delSel() { if (active && pts && pts[sel]) delPoint(sel); },
    open(layerId, maskId) {
      if (active) this.stop();
      const l = FM.scene.layers.find(x => x.id === layerId);
      const m = l && l.masks ? l.masks.find(mm => mm && mm.id === maskId) : null;
      if (!l || !m) { if (FM.toast) FM.toast('Mask not found'); return; }
      if (FM.playing && FM.pause) FM.pause();
      if (FM.selectLayer) FM.selectLayer(l.id);
      active = { layerId, maskId };
      dirty = false;
      pts = seedPts(m); seedT = FM.time;
      closed = pts.length >= 3 && m.closed !== false;
      if (!isAnim() && !Array.isArray(m.path)) m.path = pts;
      sel = -1; seedOf = m; seedK = keysOf(m);
      if (isAnim() && FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
      lastTap = { t: 0, pi: -1 };
      const wrap = document.getElementById('canvas-wrap');
      overlay = document.createElement('canvas'); overlay.id = 'mask-overlay';
      overlay.style.cssText = 'position:absolute;z-index:44;touch-action:none;cursor:crosshair;';
      wrap.appendChild(overlay);
      overlay.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('resize', onResize);
      bar = document.createElement('div'); bar.id = 'mask-bar';
      bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(18px,env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;gap:8px;background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:8px 10px;box-shadow:0 6px 24px rgba(0,0,0,.5);max-width:94vw;';
      document.body.appendChild(bar);
      tm2Arm();
      const fab = document.getElementById('add-fab');
      if (fab) { fab._mkDisp = fab.style.display; fab.style.display = 'none'; }
      updateBar();
      loop();
      FM.requestRender();
      if (FM.toast && !tm2On()) FM.toast(closed ? 'Editing mask path' : 'Tap on the canvas to draw a mask', 2200);
    },
    stop() {
      if (!active) return;
      if (dirty) { flush(); if (FM.history) FM.history.commit(); }
      const keyed = isAnim();
      teardown();
      if (keyed && FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
      FM.requestRender();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
    },
    redraw() { if (active) draw(); },
    resync() {
      if (!active) return false;
      const m = mask();
      if (!m) { FM.maskTool.stop(); return true; }
      if (m === seedOf) return false;
      reseed(m); if (overlay) draw();
      return true;
    },
  };
})(window.FM);
