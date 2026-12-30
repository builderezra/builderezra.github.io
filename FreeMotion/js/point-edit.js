window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  let overlay = null, bar = null, raf = 0;
  let drag = null;
  let snapU = null, snapV = null;
  let sel = null;
  let lastTap = { t: 0, si: -1, pi: -1 };
  const cbs = [];
  const preview = () => document.getElementById('preview');

  function layer() { return active ? FM.scene.layers.find(l => l.id === active.layerId) : null; }
  function notify(kind) { cbs.forEach(fn => { try { fn(kind); } catch (e) {} }); }
  function xform(l) {
    const t = FM.time, tr = l.transform;
    const sc = FM.evalProp(tr.scale, t) || 1e-6;
    return {
      x: FM.evalProp(tr.x, t), y: FM.evalProp(tr.y, t),
      sx: (sc * (tr.scaleX != null ? FM.evalProp(tr.scaleX, t) : 1)) || 1e-6,
      sy: (sc * (tr.scaleY != null ? FM.evalProp(tr.scaleY, t) : 1)) || 1e-6,
      rot: FM.evalProp(tr.rotation, t) * Math.PI / 180,
      tanX: Math.tan((tr.skewX != null ? FM.evalProp(tr.skewX, t) : 0) * Math.PI / 180),
      tanY: Math.tan((tr.skewY != null ? FM.evalProp(tr.skewY, t) : 0) * Math.PI / 180),
      ax: (typeof tr.anchorX === 'number') ? tr.anchorX : 0.5,
      ay: (typeof tr.anchorY === 'number') ? tr.anchorY : 0.5,
      fx: l.flipH ? -1 : 1,
      fy: l.flipV ? -1 : 1,
      w: l.shapeW || 400, h: l.shapeH || 300,
    };
  }
  function toCanvas(l, u, v) { return FM.layerUVToCanvas(l, u, v, l.shapeW || 400, l.shapeH || 300); }
  function toLocal(l, cx, cy) { return FM.layerCanvasToUV(l, cx, cy, l.shapeW || 400, l.shapeH || 300); }
  function dispScale() { return FM.previewDispScale ? FM.previewDispScale() : 1; }
  function evtToCanvas(e) {
    return FM.eventToProject(e);
  }
  function liveKfSubs(l) {
    const kf = l.subs.kf, t = FM.time || 0;
    for (let i = 0; i < kf.length; i++) if (Math.abs(kf[i].t - t) < FM._halfFrame() && Array.isArray(kf[i].v)) return kf[i].v;
    return null;
  }
  function subsOf(l) {
    if (l && l.subs && !Array.isArray(l.subs) && Array.isArray(l.subs.kf)) {
      return liveKfSubs(l) || (FM.evalShapeSubs ? FM.evalShapeSubs(l, FM.time || 0) : []);
    }
    return l.subs || (l.points ? [l.points] : []);
  }
  function ensureKfHere(l) {
    if (!l || !l.subs || Array.isArray(l.subs) || !Array.isArray(l.subs.kf) || !l.subs.kf.length) return;
    const t = FM.time || 0, kf = l.subs.kf;
    if (kf.some(k => Math.abs(k.t - t) < FM._halfFrame())) return;
    const v = (FM.evalShapeSubs(l, t) || []).map(pl => pl.map(p => p.slice()));
    kf.push({ t: t, v: v, e: 'linear' }); kf.sort((a, b) => a.t - b.t);
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
  }

  function draw() {
    const l = layer(), cv = preview();
    if (!l) { FM.pointEdit.stop(); return; }
    if (!overlay || !cv) return;
    const r = FM.placeOverlayOnCanvas(overlay, cv);
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const ds = dispScale();
    const ms = (FM._hugSeam && FM._hugSeam.markScale) ? FM._hugSeam.markScale() : 1, u = ms > 0 ? 1 / ms : 1;
    const map = p => { const q = toCanvas(l, p[0], p[1]); const o = FM.projectToOverlay(cv, q.x, q.y); return [o.x, o.y]; };
    const subs = subsOf(l);
    const lk = !!(FM._fullLook && FM._fullLook()), LOOK = lk ? FM.newLook.tone('--n-accent') : '', EDGE = lk ? '#ffffff' : 'rgba(41,217,187,.9)', EW = lk ? 1.5 : 1.25;
    g.lineWidth = EW; g.strokeStyle = EDGE; if (lk) { g.lineJoin = 'round'; g.lineCap = 'round'; }
    subs.forEach((pts, si) => {
      g.beginPath();
      FM.buildSubPath(g, pts, l.closed !== false, map);
      if (lk) { g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = EDGE; g.lineWidth = EW; }
      g.stroke();
      const n = pts.length, last = (l.closed !== false) ? n : n - 1;
      g.lineWidth = 1.25 * u;
      for (let i = 0; i < last; i++) {
        const mp = FM.subPathMidpoint(pts, i, l.closed !== false);
        const q = map(mp);
        g.beginPath(); g.arc(q[0], q[1], 3.5 * u, 0, 6.2832);
        g.fillStyle = lk ? 'rgba(10,9,8,.85)' : 'rgba(10,14,20,.85)'; g.fill(); g.stroke();
      }
      pts.forEach((p, pi) => {
        const q = map(p);
        const isSel = sel && sel.si === si && sel.pi === pi;
        const smooth = p[2] === 1;
        g.beginPath();
        if (smooth) g.arc(q[0], q[1], (isSel ? (lk ? 6.5 : 6) : 5) * u, 0, 6.2832);
        else g.rect(q[0] - (isSel ? 5.5 : 4.5) * u, q[1] - (isSel ? 5.5 : 4.5) * u, (isSel ? 11 : 9) * u, (isSel ? 11 : 9) * u);
        g.fillStyle = lk ? (isSel ? LOOK : '#ffffff') : isSel ? '#29d9bb' : '#c7d2e2';
        g.fill();
        g.strokeStyle = lk ? (isSel ? '#ffffff' : 'rgba(10,9,8,.9)') : '#06231d'; g.lineWidth = (lk && isSel ? 2 : 1.5) * u; g.stroke();
        g.strokeStyle = EDGE; g.lineWidth = EW;
      });
    });
    if (snapU != null || snapV != null) {
      g.save();
      g.setLineDash([5, 4]);
      g.strokeStyle = 'rgba(255, 205, 84, .95)';
      g.lineWidth = 1.2;
      const rule = (a, b) => { const A = map(a), B = map(b); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); };
      if (snapU != null) rule([snapU, -0.25], [snapU, 1.25]);
      if (snapV != null) rule([-0.25, snapV], [1.25, snapV]);
      g.restore();
      g.strokeStyle = EDGE; g.lineWidth = EW;
    }
    if (sel) {
      const ss = subs[sel.si], sp = ss && ss[sel.pi];
      if (sp && sp[2] === 1) {
        const cc = FM.pointCtrl(ss, sel.pi, l.closed !== false);
        const pP = map(sp), oP = map(cc.out), iP = map(cc.in);
        g.strokeStyle = lk ? LOOK : 'rgba(41,217,187,.75)'; g.lineWidth = lk ? 1.5 : 1.3;
        g.beginPath(); g.moveTo(iP[0], iP[1]); g.lineTo(pP[0], pP[1]); g.lineTo(oP[0], oP[1]); g.stroke();
        [oP, iP].forEach(hp => {
          g.beginPath(); g.arc(hp[0], hp[1], 5 * u, 0, 6.2832);
          g.fillStyle = lk ? '#0a0908' : '#0c1016'; g.fill();
          g.strokeStyle = lk ? LOOK : '#29d9bb'; g.lineWidth = (lk ? 2 : 1.6) * u; g.stroke();
        });
      }
    }
  }
  function nearestHandle(e) {
    if (!sel) return null;
    const l = layer(); if (!l) return null;
    const ss = subsOf(l)[sel.si], sp = ss && ss[sel.pi];
    if (!sp || sp[2] !== 1) return null;
    const pt = evtToCanvas(e), thr = (hitPx(e) - 1) / dispScale();
    const pc = toCanvas(l, sp[0], sp[1]);
    if (Math.hypot(pc.x - pt.x, pc.y - pt.y) < 10 / dispScale()) return null;
    const cc = FM.pointCtrl(ss, sel.pi, l.closed !== false);
    const oC = toCanvas(l, cc.out[0], cc.out[1]), iC = toCanvas(l, cc.in[0], cc.in[1]);
    const dO = Math.hypot(oC.x - pt.x, oC.y - pt.y), dI = Math.hypot(iC.x - pt.x, iC.y - pt.y);
    if (dO <= thr && dO <= dI) return 'out';
    if (dI <= thr) return 'in';
    return null;
  }
  function hitPx(e) { return (e && e.pointerType && e.pointerType !== 'mouse') ? 26 : 14; }

  function nearest(e) {
    const l = layer(); if (!l) return null;
    const pt = evtToCanvas(e);
    const thr = hitPx(e) / dispScale();
    const subs = subsOf(l);
    let best = null, bestD = thr;
    subs.forEach((pts, si) => pts.forEach((p, pi) => {
      const q = toCanvas(l, p[0], p[1]);
      const d = Math.hypot(q.x - pt.x, q.y - pt.y);
      if (d < bestD) { bestD = d; best = { si, pi, kind: 'pt' }; }
    }));
    if (best) return best;
    bestD = thr;
    subs.forEach((pts, si) => {
      const n = pts.length, last = (l.closed !== false) ? n : n - 1;
      for (let i = 0; i < last; i++) {
        const mp = FM.subPathMidpoint(pts, i, l.closed !== false);
        const q = toCanvas(l, mp[0], mp[1]);
        const d = Math.hypot(q.x - pt.x, q.y - pt.y);
        if (d < bestD) { bestD = d; best = { si, pi: i, kind: 'mid' }; }
      }
    });
    return best;
  }

  function delPoint(si, pi) {
    const l = layer(); if (!l) return false;
    ensureKfHere(l);
    const pts = subsOf(l)[si], min = (l.closed !== false) ? 3 : 2;
    if (!pts || pts.length <= min) { if (FM.toast) FM.toast('A shape needs at least ' + min + ' points'); return false; }
    pts.splice(pi, 1);
    if (sel && sel.si === si) { if (sel.pi === pi) sel.pi = Math.max(0, pi - 1); else if (sel.pi > pi) sel.pi--; }
    FM.requestRender(); draw(); if (FM.history) FM.history.commit();
    notify('points');
    return true;
  }
  const GRAB_SLOP = 6;
  function grab(e, l, si, pi) {
    const pts = subsOf(l)[si], p = pts && pts[pi], at = evtToCanvas(e), loc = toLocal(l, at.x, at.y);
    return { si: si, pi: pi, sx: e.clientX, sy: e.clientY, lu: loc.u, lv: loc.v,
             u0: p ? p[0] : loc.u, v0: p ? p[1] : loc.v, slop: e.pointerType === 'mouse' ? 0 : GRAB_SLOP };
  }
  function otherFinger(e) {
    return !!(e && drag && drag.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && overlay && overlay.hasPointerCapture && overlay.hasPointerCapture(drag.pid));
  }
  function own(e) { if (drag) { drag.pid = e.pointerId; drag.ptype = e.pointerType; } }
  function onDown(e) {
    const l = layer(); if (!l) return;
    if (otherFinger(e)) { e.preventDefault(); e.stopPropagation(); return; }
    const hnd = nearestHandle(e);
    if (hnd) {
      e.preventDefault(); e.stopPropagation();
      drag = { si: sel.si, pi: sel.pi, handle: hnd };
      try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
      own(e);
      return;
    }
    const hit = nearest(e);
    if (!hit) {
      e.preventDefault(); e.stopPropagation();
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (hit.kind === 'mid') ensureKfHere(l);
    const subs = subsOf(l);
    if (hit.kind === 'mid') {
      const pts = subs[hit.si];
      const mp = FM.subPathMidpoint(pts, hit.pi, l.closed !== false);
      const a = pts[hit.pi], b = pts[(hit.pi + 1) % pts.length];
      const np = (a[2] === 1 || b[2] === 1) ? [mp[0], mp[1], 1] : [mp[0], mp[1]];
      pts.splice(hit.pi + 1, 0, np);
      drag = grab(e, l, hit.si, hit.pi + 1);
      sel = { si: hit.si, pi: hit.pi + 1 };
      notify('points');
    } else {
      const now = performance.now();
      if (now - lastTap.t < 350 && lastTap.si === hit.si && lastTap.pi === hit.pi) {
        delPoint(hit.si, hit.pi);
        lastTap = { t: 0, si: -1, pi: -1 };
        return;
      }
      lastTap = { t: now, si: hit.si, pi: hit.pi };
      drag = grab(e, l, hit.si, hit.pi);
      sel = { si: hit.si, pi: hit.pi };
      notify('sel');
    }
    draw();
    try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
    own(e);
  }
  const SNAP_PX = 7;
  function otherPoints(l, si, pi) {
    const out = [];
    subsOf(l).forEach((pts, i) => pts.forEach((p, j) => { if (i !== si || j !== pi) out.push(p); }));
    return out;
  }
  function nearestVal(v, vals, thr) {
    let best = null, bd = thr;
    for (let i = 0; i < vals.length; i++) { const d = Math.abs(v - vals[i]); if (d < bd) { bd = d; best = vals[i]; } }
    return best;
  }
  function otherHandle(p, side, m) {
    if (p.length < 7) return {};
    const a = side === 'in' ? 5 : 3, b = 8 - a, ax = p[a] * m.w, ay = p[a + 1] * m.h, bx = p[b] * m.w, by = p[b + 1] * m.h, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    return { len: lb, line: la > 1e-6 && lb > 1e-6 && (ax * bx + ay * by) / (la * lb) < -0.9995 };
  }
  function pullHandle(p, side, hx, hy, other, m) {
    if (p.length < 7) { if (side === 'in') { hx = -hx; hy = -hy; } p[2] = 1; p[3] = hx; p[4] = hy; p.length = 5; return; }
    const a = side === 'in' ? 5 : 3, b = 8 - a; p[a] = hx; p[a + 1] = hy;
    const l = Math.hypot(hx * m.w, hy * m.h); if (other.line && l > 1e-6) { p[b] = -hx * other.len / l; p[b + 1] = -hy * other.len / l; }
  }
  function onMove(e) {
    if (!drag || otherFinger(e)) return;
    const l = layer(); if (!l) return;
    e.preventDefault();
    if (!drag.moved && drag.slop && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.slop) return;
    ensureKfHere(l);
    const pt = evtToCanvas(e);
    const loc = toLocal(l, pt.x, pt.y);
    const pts = subsOf(l)[drag.si], p = pts && pts[drag.pi];
    if (!p) return;
    if (drag.handle) {
      const box = xform(l); if (!drag.other) drag.other = otherHandle(p, drag.handle, box);
      pullHandle(p, drag.handle, loc.u - p[0], loc.v - p[1], drag.other, box);
      FM.requestRender(); notify('move'); return;
    }
    const tu = drag.lu == null ? loc.u : drag.u0 + (loc.u - drag.lu), tv = drag.lv == null ? loc.v : drag.v0 + (loc.v - drag.lv);
    const m = xform(l), k = dispScale() || 1;
    const thrU = SNAP_PX / k / Math.max(1e-6, Math.abs(m.w * m.sx));
    const thrV = SNAP_PX / k / Math.max(1e-6, Math.abs(m.h * m.sy));
    const others = otherPoints(l, drag.si, drag.pi);
    const mag = !FM._magnetOn || FM._magnetOn();
    const su = mag ? nearestVal(tu, others.map(q => q[0]), thrU) : null;
    const sv = mag ? nearestVal(tv, others.map(q => q[1]), thrV) : null;
    if ((su != null || sv != null) && (su !== snapU || sv !== snapV) && navigator.vibrate) {
      try { navigator.vibrate(6); } catch (_) {}
    }
    snapU = su; snapV = sv;
    p[0] = su == null ? tu : su;
    p[1] = sv == null ? tv : sv;
    drag.moved = true;
    FM.requestRender(); notify('move'); draw();
  }
  function onUp(e) {
    if (!drag || otherFinger(e)) return;
    if (drag.moved) lastTap = { t: 0, si: -1, pi: -1 };
    drag = null; snapU = snapV = null; draw();
    if (FM.history) FM.history.commit();
    notify('sel');
  }

  FM.pointEdit = {
    _toCanvas: toCanvas,
    _toLocal: toLocal,
    _pull(p, side, hx, hy, m) { pullHandle(p, side, hx, hy, otherHandle(p, side, m), m); return p; },
    isActive() { return !!active; },
    hitRadius(pointerType) { return hitPx({ pointerType: pointerType }); },
    isEmbedded() { return !!(active && active.embedded); },
    layerId() { return active ? active.layerId : null; },
    onChange(fn) { if (cbs.indexOf(fn) < 0) cbs.push(fn); },
    offChange(fn) { const i = cbs.indexOf(fn); if (i >= 0) cbs.splice(i, 1); },
    getSel() {
      const l = layer(); if (!l || !sel) return null;
      const pts = subsOf(l)[sel.si]; const p = pts && pts[sel.pi];
      if (!p) return null;
      const q = toCanvas(l, p[0], p[1]);
      return { si: sel.si, pi: sel.pi, x: q.x, y: q.y, smooth: p[2] === 1, count: pts.length };
    },
    setSelPos(px, py) {
      const l = layer(); if (!l || !sel) return;
      ensureKfHere(l);
      const pts = subsOf(l)[sel.si]; const p = pts && pts[sel.pi]; if (!p) return;
      const loc = toLocal(l, px, py);
      p[0] = loc.u; p[1] = loc.v;
      FM.requestRender(); draw(); notify('move');
    },
    moveSel(dx, dy) {
      const s = this.getSel(); if (!s) return;
      this.setSelPos(s.x + dx, s.y + dy);
    },
    setSelSmooth(smooth) {
      const l = layer(); if (!l || !sel) return;
      ensureKfHere(l);
      const pts = subsOf(l)[sel.si]; const p = pts && pts[sel.pi]; if (!p) return;
      if (smooth) { p[2] = 1; p.length = 3; } else p.length = 2;
      FM.requestRender(); draw(); if (FM.history) FM.history.commit(); notify('sel');
    },
    delSel() { if (sel) delPoint(sel.si, sel.pi); },
    commit() { if (FM.history) FM.history.commit(); },

    start(layerId, opts) {
      if (active && active.layerId === layerId) return;
      if (active) this.stop();
      const l = FM.scene.layers.find(x => x.id === layerId);
      if (!l || l.type !== 'shape') return;
      if (l.shape !== 'path') {
        const cv = FM.shapeToPoints(l);
        l.shape = 'path'; l.subs = cv.subs; delete l.points; delete l.shp; l.closed = cv.closed;
      } else if (l.points && !l.subs) { l.subs = [l.points]; delete l.points; }
      active = { layerId, embedded: !!(opts && opts.embedded) };
      sel = { si: 0, pi: 0 };
      const wrap = document.getElementById('canvas-wrap');
      overlay = document.createElement('canvas'); overlay.id = 'pe-overlay';
      wrap.appendChild(overlay);
      if (!active.embedded) {
        bar = document.createElement('div'); bar.id = 'pe-bar';
        bar.innerHTML = '<span>Edit points</span>';
        const done = document.createElement('button'); done.className = 'btn btn-accent'; done.textContent = 'Done';
        done.addEventListener('click', () => FM.pointEdit.stop());
        bar.appendChild(done);
        document.body.appendChild(bar);
      }
      overlay.addEventListener('pointerdown', onDown);
      overlay.addEventListener('pointermove', onMove);
      overlay.addEventListener('pointerup', onUp);
      overlay.addEventListener('pointercancel', onUp);
      const loop = () => { if (!active) return; draw(); raf = requestAnimationFrame(loop); };
      loop();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      FM.requestRender();
      if (!active.embedded && FM.inspector) FM.inspector.refresh();
    },
    stop() {
      if (!active) return;
      const wasEmbedded = active.embedded;
      active = null; drag = null; sel = null;
      cancelAnimationFrame(raf);
      if (overlay) { overlay.remove(); overlay = null; }
      if (bar) { bar.remove(); bar = null; }
      cbs.length = 0;
      if (FM.history) FM.history.commit();
      if (!wasEmbedded && FM.inspector) FM.inspector.refresh();
      FM.requestRender();
    },
  };
})(window.FM);
