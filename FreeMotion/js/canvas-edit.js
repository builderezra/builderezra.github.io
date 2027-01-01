window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let canvas, wrap, box;
  let drag = null;
  let guideV = null, guideH = null, anchorDot = null;
  let rotKnob = null;
  function snapTo(v, targets, thr) {
    let best = null, bd = thr;
    for (const t of targets) { const d = Math.abs(v - t); if (d <= bd) { bd = d; best = t; } }
    return best == null ? { v: v, hit: false } : { v: best, hit: true, target: best };
  }
  function showGuides(gx, gy) {
    if (!guideV || !guideH) return;
    clearTimeout(_alignHide);
    const ds = localScale();
    if (gx == null) { guideV.style.display = 'none'; } else { guideV.style.display = 'block'; guideV.style.left = (gx * ds) + 'px'; }
    if (gy == null) { guideH.style.display = 'none'; } else { guideH.style.display = 'block'; guideH.style.top = (gy * ds) + 'px'; }
  }
  function projSpan() { return (canvas.width / (canvas.__fmRS || 1)) || FM.scene.project.width || 1; }
  let _cvRect = null;
  function dispScale() {
    const r = (FM._hugSeam && FM._hugSeam.canvasRect && FM._hugSeam.canvasRect()) || canvas.getBoundingClientRect();
    _cvRect = r;
    return r.width / projSpan() || 1;
  }
  function localScale() {
    return dispScale() / ((FM.viewport && FM.viewport.scale) || 1);
  }
  FM.viewport = {
    x: 0, y: 0, scale: 1,
    apply() {
      const w = wrap || document.getElementById('canvas-wrap');
      if (!w) return;
      w.style.transformOrigin = 'center center';
      w.style.transform = this.isDefault() ? '' : 'translate(' + this.x + 'px,' + this.y + 'px) scale(' + this.scale + ')';
      w.style.setProperty('--vz', String(1 / (this.scale || 1)));
      FM.canvasZoom = this.scale;
      if (FM.refreshPreviewScale) FM.refreshPreviewScale();
      const pct = Math.round(this.scale * 100);
      const lbl = document.getElementById('vb-zlabel'); if (lbl) lbl.textContent = pct === 100 ? 'Full' : pct + '%';
      [['vb-zoomin', this.scale >= 8 - 1e-3], ['vb-zoomout', this.scale <= 0.25 + 1e-3]].forEach(function (z) {
        const b = document.getElementById(z[0]);
        if (!b) return;
        b.classList.toggle('dim', z[1]);
        if (z[1]) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      });
      update();
    },
    reset() { this.x = 0; this.y = 0; this.scale = 1; this.apply(); },
    isDefault() { return !this.x && !this.y && Math.abs(this.scale - 1) < 1e-3; },
  };
  FM.placeOverlayOnCanvas = function (overlay, cv) {
    const lay = cv && cv.id === 'preview' && FM._hugSeam && FM._hugSeam.canvasRect ? FM._hugSeam.canvasRect() : null;
    const r = lay || cv.getBoundingClientRect();
    const w = overlay.parentElement;
    if (!w) return r;
    const wr = w.getBoundingClientRect();
    let k = (w.offsetWidth && wr.width) ? (wr.width / w.offsetWidth) : 1;
    if (!(k > 0) || !isFinite(k)) k = 1;
    overlay.style.left = ((r.left - wr.left) / k) + 'px';
    overlay.style.top = ((r.top - wr.top) / k) + 'px';
    overlay.style.width = (r.width / k) + 'px';
    overlay.style.height = (r.height / k) + 'px';
    return r;
  };
  FM.projectToOverlay = function (cv, x, y) {
    const c = cv || canvas;
    const ds = FM.previewDispScale ? FM.previewDispScale() : 1;
    return { x: (x - (c.__fmOX || 0)) * ds, y: (y - (c.__fmOY || 0)) * ds };
  };
  function eventToFrame(e) {
    const r = canvas.getBoundingClientRect();
    const sc = canvas.__fmRS || 1;
    return {
      x: (canvas.__fmOX || 0) + ((e.clientX - r.left) / r.width) * (canvas.width / sc),
      y: (canvas.__fmOY || 0) + ((e.clientY - r.top) / r.height) * (canvas.height / sc),
    };
  }
  function frameToScene(p, l) {
    const v = FM.cameraView ? FM.cameraView(FM.scene, FM.time, l) : null;
    return v ? FM.frameToScene(p.x, p.y, v) : p;
  }
  function eventToProject(e) { return frameToScene(eventToFrame(e)); }
  const inLook = () => !!(FM._fullLook && FM._fullLook());
  function layerSize(layer) {
    if (layer.type === 'null' && inLook()) { const k = 64 / (localScale() || 1); return { w: k, h: k }; }
    if (FM.layerSize) return FM.layerSize(layer);
    const m = FM.media.get(layer.id);
    return { w: m ? m.width : 100, h: m ? m.height : 100 };
  }
  function alignShift(layer, w) {
    return FM.textAlignShift(layer, w);
  }
  function curvedBox(layer, t) {
    const was = FM._typingCue;
    if (!was && !FM.playing && FM.textEdit && FM.textEdit.typingCue) FM._typingCue = FM.textEdit.typingCue();
    try {
      const c = (FM.curvedTextBox && FM.curvedTextBox(layer, t, FM.scene)) || (FM.shownTextBox && FM.shownTextBox(layer, t, FM.scene));
      return c && { w: c.w, h: c.h, ax: layer.flipH ? 1 - c.ax : c.ax, ay: layer.flipV ? 1 - c.ay : c.ay, straight: !!c.straight };
    } finally { FM._typingCue = was; }
  }
  function parentXform(layer, t, calm) {
    const out = { x: 0, y: 0, rot: 0, s: 1, a: 1, b: 0, c: 0, d: 1, det: 1, sim: true };
    if (!layer.parent) return out;
    const M = FM.parentChainMatrix ? FM.parentChainMatrix(layer, t, FM.scene, calm) : null;
    if (!M) return out;
    const a = M.a, b = M.b, c = M.c, d = M.d, det = a * d - b * c;
    const sx = Math.hypot(a, b), eps = 1e-9 * Math.max(1, sx, Math.hypot(c, d));
    const sim = det > 0 && Math.abs(a - d) <= eps && Math.abs(b + c) <= eps;
    let rot = M.rot;
    const dr = Math.atan2(b, a) - rot, wr = dr - 2 * Math.PI * Math.round(dr / (2 * Math.PI));
    if (Math.abs(wr) > 1e-9) rot += wr;
    return { x: M.e, y: M.f, rot: rot, s: sim ? sx : Math.sqrt(Math.abs(det)), a: a, b: b, c: c, d: d, det: det, sim: sim };
  }
  function parentApply(pt, x, y) { return { x: pt.x + pt.a * x + pt.c * y, y: pt.y + pt.b * x + pt.d * y }; }
  function parentUnapply(pt, dx, dy) {
    if (!(Math.abs(pt.det) > 1e-12)) return null;
    return { x: (pt.d * dx - pt.c * dy) / pt.det, y: (-pt.b * dx + pt.a * dy) / pt.det };
  }
  function handleArm(pw, p, cx, cy) {
    const dx = p.x - cx, dy = p.y - cy;
    return (pw && parentUnapply(pw, dx, dy)) || { x: dx, y: dy };
  }
  function along(a, rad, sc) { return (a.x * Math.cos(rad) + a.y * Math.sin(rad)) / (Math.abs(sc) || 1); }
  function worldToParentLocal(pt, px, py) {
    return parentUnapply(pt, px - pt.x, py - pt.y) || { x: NaN, y: NaN };
  }

  function hitTest(layer, px, py, t) {
    const tr = layer.transform;
    if (layer.parent) { const q = worldToParentLocal(parentXform(layer, t), px, py); px = q.x; py = q.y; }
    const cx = FM.evalProp(tr.x, t), cy = FM.evalProp(tr.y, t);
    const sc = FM.evalProp(tr.scale, t) || 1e-6;
    const scX = (sc * (tr.scaleX != null ? FM.evalProp(tr.scaleX, t) : 1)) || 1e-6;
    const scY = (sc * (tr.scaleY != null ? FM.evalProp(tr.scaleY, t) : 1)) || 1e-6;
    const tanX = Math.tan((tr.skewX != null ? FM.evalProp(tr.skewX, t) : 0) * Math.PI / 180);
    const tanY = Math.tan((tr.skewY != null ? FM.evalProp(tr.skewY, t) : 0) * Math.PI / 180);
    const rot = -FM.evalProp(tr.rotation, t) * Math.PI / 180;
    const dx = px - cx, dy = py - cy;
    const sx = (dx * Math.cos(rot) - dy * Math.sin(rot)) / scX;
    const sy = (dx * Math.sin(rot) + dy * Math.cos(rot)) / scY;
    const det = (1 - tanX * tanY) || 1e-6;
    const rx = (sx - tanX * sy) / det;
    const ry = (sy - tanY * sx) / det;
    const cb = curvedBox(layer, t);
    const s = cb || layerSize(layer);
    const ax = cb ? cb.ax : (typeof tr.anchorX === 'number') ? tr.anchorX : 0.5;
    const ay = cb ? cb.ay : (typeof tr.anchorY === 'number') ? tr.anchorY : 0.5;
    const shx = cb ? 0 : alignShift(layer, s.w);
    const fx = !cb && layer.flipH ? -rx : rx, fy = !cb && layer.flipV ? -ry : ry;
    const o = FM.lineHalf ? FM.lineHalf(layer, t) : 0;
    return fx >= -s.w * ax + shx - o && fx <= s.w * (1 - ax) + shx + o && fy >= -s.h * ay - o && fy <= s.h * (1 - ay) + o;
  }
  function lies() {
    const v = FM.cameraView ? FM.cameraView(FM.scene, FM.time) : null, own = v && FM.film ? FM.film.views(v, FM.time, FM.scene) : null; if (!own) return null;
    return (l, x, y) => { const w = own(l), f = w === v ? null : FM.sceneToFrame(x, y, v); return f ? FM.frameToScene(f.x, f.y, w) : { x: x, y: y }; };
  }
  function topHit(px, py) {
    const t = FM.time, lie = lies(), X = px, Y = py;
    for (let i = 0; i < FM.scene.layers.length; i++) {
      const l = FM.scene.layers[i];
      if (lie) { const q = lie(l, X, Y); px = q.x; py = q.y; }
      if (arguments[2] && l.type === 'null') continue;
      if (l.type === 'camera' || l.type === 'adjustment') continue;
      if (l.sm && (l.sm.look === true || (FM.spine && FM.spine.isFxl && FM.spine.isFxl(l)))) continue;
      if (l.type === 'group') {
        if (FM.groupContext === l.id) continue;
        if (l.visible && !l.locked && FM.groupBounds) {
          const gb = FM.groupBounds(l, FM.scene, t);
          if (gb && px >= gb.x - gb.w / 2 && px <= gb.x + gb.w / 2 && py >= gb.y - gb.h / 2 && py <= gb.y + gb.h / 2) return l;
        }
        continue;
      }
      if (l.visible && !l.locked && FM.isLayerVisibleAt(l, t) && hitTest(l, px, py, t)) return l;
    }
    return null;
  }
  function hitSelected(l, px, py) {
    const t = FM.time, lie = lies(); if (lie) { const q = lie(l, px, py); px = q.x; py = q.y; }
    if (l.type === 'group') {
      if (!FM.groupBounds) return false;
      const gb = FM.groupBounds(l, FM.scene, t);
      return !!gb && px >= gb.x - gb.w / 2 && px <= gb.x + gb.w / 2 && py >= gb.y - gb.h / 2 && py <= gb.y + gb.h / 2;
    }
    if (!l.visible || !FM.isLayerVisibleAt(l, t)) return false;
    return hitTest(l, px, py, t);
  }
  const vpPtrs = new Map();
  FM._vpPointerCount = () => vpPtrs.size;
  FM._resetVpPointers = function () { vpPtrs.clear(); vpPinch = null; drag = null; };
  let vpPinch = null;
  FM.canvasGestureLive = function () { return !!(drag || vpPinch); };
  FM.canvasGestureLive = (own => function () { return own() || !!(FM.shapeDots && FM.shapeDots.isHeld()); })(FM.canvasGestureLive);
  FM.canvasGestureLive = (own => function () { return own() || !!(FM.simpleMarks && FM.simpleMarks.isHeld()); })(FM.canvasGestureLive);
  const byHand = (l, moved) => { if (l && FM.spine && FM.spine.followHand) FM.spine.followHand(l, moved); };
  function finishDrag() {
    if (FM.shapeDots) FM.shapeDots.finish();
    if (!drag) return;
    const d = drag; drag = null;
    showGuides(null, null);
    if (!d.moved || d.mode === 'viewpan') return;
    byHand(d.layer, d.mode === 'move');
    if (FM.inspector) FM.inspector.refresh();
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
  }
  function vpOriginScreen() {
    const w = wrap || document.getElementById('canvas-wrap');
    const r = w.getBoundingClientRect();
    return { x: r.left + r.width / 2 - FM.viewport.x, y: r.top + r.height / 2 - FM.viewport.y };
  }

  function startPinch() {
    const q = [...vpPtrs.values()];
    vpPinch = {
      dist: Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) || 1,
      midX: (q[0].x + q[1].x) / 2, midY: (q[0].y + q[1].y) / 2,
      scale: FM.viewport.scale, x: FM.viewport.x, y: FM.viewport.y,
      u: vpOriginScreen(),
      ang0: Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x),
      angLast: Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x), turn: 0,
      twisting: false,
    };
    const sel = FM.selectedLayer(FM.scene);
    if (sel && sel.type !== 'camera' && !sel.locked && !(FM.collab && FM.collab.readOnly && FM.collab.readOnly())) {
      const s0 = FM.evalProp(sel.transform.scale, FM.time);
      if (!(s0 > 0.005)) {
        vpPinch = null;
        if (FM.toast) FM.toast('This layer is scaled to nothing at the playhead. Move to a frame where you can see it, or set Scale in Position / Scale');
        return;
      }
      vpPinch.layer = sel;
      vpPinch.startScale = s0;
      vpPinch.startRot = FM.evalProp(sel.transform.rotation, FM.time) || 0;
      vpPinch.twistSign = (sel.parent && parentXform(sel, FM.time).det < 0) ? -1 : 1;
      if (sel.type === 'group' && FM.groupBounds) {
        const b = FM.groupBounds(sel, FM.scene, FM.time);
        if (b) vpPinch.pivot = { cx: b.x, cy: b.y,
                                 sandwich: !!(FM.groupPivot && FM.groupPivot(sel, FM.scene, FM.time)),
                                 g0x: FM.evalProp(sel.transform.x, FM.time), g0y: FM.evalProp(sel.transform.y, FM.time) };
      }
    }
  }
  function releaseTypingFocus(e) {
    if (!e || e.pointerType !== 'mouse') return;
    const a = document.activeElement;
    if (!a || a === document.body || typeof a.blur !== 'function') return;
    const typing = a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable;
    if (!typing && !a.matches('button, [tabindex], a[href]')) return;
    if (a.closest && a.closest('.te-panel, .te-pop')) return;
    a.blur();
  }

  function startMove(e) {
    if (e.button !== 0) return;
    releaseTypingFocus(e);
    if (e.pointerType === 'touch') {
      if (vpPtrs.size >= 2 && !vpPtrs.has(e.pointerId)) return;
      vpPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (vpPtrs.size === 2) {
        e.preventDefault();
        finishDrag();
        startPinch();
        return;
      }
    }
    if (drag) return;
    if (FM.playing) FM.pause();
    const pf = eventToFrame(e), p = frameToScene(pf);
    const sel = FM.selectedLayer(FM.scene);
    if (sel && sel.type === 'camera') {
      e.preventDefault();
      drag = { mode: 'campan', pointerId: e.pointerId, layer: sel, startP: pf, startF: pf, zoom: FM.evalProp(sel.transform.scale, FM.time) || 1, rot: (FM.evalProp(sel.transform.rotation, FM.time) || 0) * Math.PI / 180, startX: FM.evalProp(sel.transform.x, FM.time), startY: FM.evalProp(sel.transform.y, FM.time) };
      return;
    }
    if (sel) {
      e.preventDefault();
      drag = { mode: 'move', pointerId: e.pointerId, layer: sel, startP: p, startL: frameToScene(pf, sel), startF: pf, startX: FM.evalProp(sel.transform.x, FM.time), startY: FM.evalProp(sel.transform.y, FM.time), fromSelected: true,
               tx: FM.alignTargets ? FM.alignTargets(sel, 'x') : [FM.scene.project.width / 2, 0, FM.scene.project.width],
               ty: FM.alignTargets ? FM.alignTargets(sel, 'y') : [FM.scene.project.height / 2, 0, FM.scene.project.height] };
      if (sel.parent) { drag.pxf = parentXform(sel, FM.time); drag.tx = []; drag.ty = []; }
      if (sel.type === 'group' && FM.groupBounds) {
        const gb = FM.groupBounds(sel, FM.scene, FM.time);
        if (gb) {
          drag.boundsOffX = gb.x - drag.startX; drag.boundsOffY = gb.y - drag.startY;
          const P2 = FM.scene.project;
          const kx = (sel.transform.x && sel.transform.x.kf) ? sel.transform.x.kf.map(k => k.v + drag.boundsOffX) : [];
          const ky = (sel.transform.y && sel.transform.y.kf) ? sel.transform.y.kf.map(k => k.v + drag.boundsOffY) : [];
          drag.tx = [P2.width / 2, 0, P2.width].concat(kx);
          drag.ty = [P2.height / 2, 0, P2.height].concat(ky);
        }
      }
      return;
    }
    e.preventDefault();
    drag = { mode: 'viewpan', pointerId: e.pointerId, startP: p, startF: pf, sx: e.clientX, sy: e.clientY, vx: FM.viewport.x, vy: FM.viewport.y };
  }

  function startHandle(role) {
    return function (e) {
      e.preventDefault(); e.stopPropagation();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      releaseTypingFocus(e);
      if (e.pointerType === 'touch') {
        if (vpPtrs.size >= 2 && !vpPtrs.has(e.pointerId)) return;
        vpPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (vpPtrs.size === 2) { finishDrag(); startPinch(); return; }
      }
      const layer = FM.selectedLayer(FM.scene);
      if (!layer || layer.locked) return;
      if (FM.collab && FM.collab.readOnly && FM.collab.readOnly()) return;
      if (drag) return;
      if (FM.playing) FM.pause();
      const p = frameToScene(eventToFrame(e), layer);
      let cx = FM.evalProp(layer.transform.x, FM.time), cy = FM.evalProp(layer.transform.y, FM.time);
      let pivot = null;
      const pw = layer.parent ? parentXform(layer, FM.time) : null;
      if (pw) { const q = parentApply(pw, cx, cy); cx = q.x; cy = q.y; }
      if (layer.type === 'group' && FM.groupBounds) {
        const gb = FM.groupBounds(layer, FM.scene, FM.time);
        if (gb) {
          pivot = { cx: gb.x, cy: gb.y,
                    sandwich: !!(FM.groupPivot && FM.groupPivot(layer, FM.scene, FM.time)),
                    g0x: FM.evalProp(layer.transform.x, FM.time) || 0,
                    g0y: FM.evalProp(layer.transform.y, FM.time) || 0 };
          cx = gb.x; cy = gb.y;
        }
      }
      if (role === 'wrap') {
        const rad = (FM.evalProp(layer.transform.rotation, FM.time) || 0) * Math.PI / 180;
        const sc0 = ((FM.evalProp(layer.transform.scale, FM.time) || 1) *
                    (layer.transform.scaleX != null ? FM.evalProp(layer.transform.scaleX, FM.time) : 1)) || 1;
        const east = !!(e.currentTarget && e.currentTarget.classList && e.currentTarget.classList.contains('sb-e')) !== !!(pw && pw.det < 0);
        const ax = (typeof layer.transform.anchorX === 'number') ? layer.transform.anchorX : 0.5;
        const sgn = layer.align === 'left' ? 0.5 : layer.align === 'right' ? -0.5 : 0;
        let kE = 1 - ax + sgn, kW = -ax + sgn;
        if (!!layer.flipH !== (sc0 < 0)) { const a = kE; kE = -kW; kW = -a; }
        const k = east ? kE : kW;
        const cur = Number(layer.wrapWidth);
        drag = {
          mode: 'wrap', pointerId: e.pointerId, layer: layer, cx: cx, cy: cy, rad: rad, sc: sc0, k: k, pw: pw
        };
        const cb = curvedBox(layer, FM.time), w0 = (cb || layerSize(layer)).w, kOpp = east ? kW : kE, opp = cb ? ((east ? 0 : 1) - (sc0 < 0 ? 1 - cb.ax : cb.ax)) * w0 : kOpp * w0;
        if ((east ? k : -k) < 0.08 || Math.abs(opp - kOpp * w0) > 0.5) Object.assign(drag, { east: east, w0: w0, opp: opp, kOpp: kOpp, p0: along(handleArm(pw, p, cx, cy), rad, sc0),
          x0: FM.evalProp(layer.transform.x, FM.time), y0: FM.evalProp(layer.transform.y, FM.time) });
        void cur;
      } else if (role === 'scale') {
        const s0 = FM.evalProp(layer.transform.scale, FM.time);
        if (!(s0 > 0.005)) {
          if (FM.toast) FM.toast('This layer is scaled to nothing at the playhead. Move to a frame where you can see it, or set Scale in Position / Scale');
          return;
        }
        const arm = handleArm(pw, p, cx, cy);
        drag = { mode: 'scale', pointerId: e.pointerId, layer: layer, cx: cx, cy: cy, pivot: pivot, pw: pw, startScale: s0, startDist: Math.hypot(arm.x, arm.y) || 1 };
      } else {
        const arm = handleArm(pw, p, cx, cy);
        drag = { mode: 'rotate', pointerId: e.pointerId, layer: layer, cx: cx, cy: cy, pivot: pivot, pw: pw, startRot: FM.evalProp(layer.transform.rotation, FM.time), startAngle: Math.atan2(arm.y, arm.x), angleDelta: 0 };
      }
    };
  }
  function onMove(e) {
    if (e.pointerType === 'mouse' && e.buttons === 0 && drag && drag.pointerId === e.pointerId) { finishDrag(); return; }
    if (e.pointerType === 'touch' && vpPtrs.has(e.pointerId)) {
      vpPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (vpPinch && vpPtrs.size === 2) {
        if (e.cancelable) e.preventDefault();
        const q = [...vpPtrs.values()];
        const d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
        const s1 = Math.max(0.2, Math.min(8, vpPinch.scale * (d / vpPinch.dist)));
        if (vpPinch.layer) {
          const L = vpPinch.layer;
          const ratio = d / vpPinch.dist;
          const sc = Math.max(0.02, Math.round(vpPinch.startScale * ratio * 1000) / 1000);
          if (vpPinch.pivot && !vpPinch.pivot.sandwich) {
            const k = sc / vpPinch.startScale, P = vpPinch.pivot;
            FM.shiftTransform(L, 'x', Math.round(P.cx + (P.g0x - P.cx) * k), FM.time);
            FM.shiftTransform(L, 'y', Math.round(P.cy + (P.g0y - P.cy) * k), FM.time);
          }
          FM.shiftTransform(L, 'scale', sc, FM.time);
          const ang = Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x);
          const step = ((((ang - vpPinch.angLast) * 180 / Math.PI) + 180) % 360 + 360) % 360 - 180;
          if (isFinite(step)) { vpPinch.turn += step; vpPinch.angLast = ang; }
          let dDeg = vpPinch.turn;
          const DEAD = 7;
          if (!vpPinch.twisting && Math.abs(dDeg) > DEAD) vpPinch.twisting = true;
          if (vpPinch.twisting) {
            const eff = (dDeg - Math.sign(dDeg) * DEAD) * (vpPinch.twistSign || 1);
            FM.shiftTransform(L, 'rotation', Math.round((vpPinch.startRot + eff) * 10) / 10, FM.time);
          }
          vpPinch.moved = true;
          FM.requestRender();
          if (FM.canvasEdit) FM.canvasEdit.update();
          return;
        }
        const midX = (q[0].x + q[1].x) / 2, midY = (q[0].y + q[1].y) / 2, u = vpPinch.u;
        FM.viewport.scale = s1;
        FM.viewport.x = midX - u.x - (s1 / vpPinch.scale) * (vpPinch.midX - u.x - vpPinch.x);
        FM.viewport.y = midY - u.y - (s1 / vpPinch.scale) * (vpPinch.midY - u.y - vpPinch.y);
        FM.viewport.apply();
        return;
      }
    }
    if (!drag) return;
    if (drag.pointerId != null && e.pointerId != null && e.pointerId !== drag.pointerId) return;
    if (drag.mode === 'viewpan') {
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved) { if (Math.hypot(dx, dy) < 4) return; drag.moved = true; }
      FM.viewport.x = drag.vx + dx; FM.viewport.y = drag.vy + dy;
      FM.viewport.apply();
      return;
    }
    if ((drag.mode === 'move' || drag.mode === 'campan') && drag.layer.locked) {
      if (!drag.told) {
        const q = eventToFrame(e), ds = dispScale();
        if (Math.hypot((q.x - drag.startF.x) * ds, (q.y - drag.startF.y) * ds) >= 4 && FM.lockedNo) drag.told = FM.lockedNo(drag.layer);
      }
      return;
    }
    if (drag.mode !== 'viewpan' && FM.collab && FM.collab.readOnly && FM.collab.readOnly()) return;
    const pf = eventToFrame(e), p = frameToScene(pf, drag.layer);
    const L = drag.layer;
    if (!drag.moved) {
      if (drag.startF) {
        const ds = dispScale(), dpx = Math.hypot((pf.x - drag.startF.x) * ds, (pf.y - drag.startF.y) * ds);
        if (dpx < 4) return;
      }
      drag.moved = true;
    }
    if (drag.mode === 'campan') {
      const p = pf;
      let fx = (p.x - drag.startP.x) / drag.zoom, fy = (p.y - drag.startP.y) / drag.zoom;
      if (drag.rot) {
        const c = Math.cos(-drag.rot), si = Math.sin(-drag.rot);
        const rx = fx * c - fy * si, ry = fx * si + fy * c;
        fx = rx; fy = ry;
      }
      const nx = drag.startX - fx;
      const ny = drag.startY - fy;
      FM.shiftTransform(L, 'x', Math.round(nx), FM.time);
      FM.shiftTransform(L, 'y', Math.round(ny), FM.time);
      FM.requestRender(); update(); return;
    }
    if (drag.mode === 'move') {
      let ddx = p.x - drag.startL.x, ddy = p.y - drag.startL.y;
      if (drag.pxf) {
        const q = parentUnapply(drag.pxf, ddx, ddy);
        if (q) { ddx = q.x; ddy = q.y; }
      }
      let nx = drag.startX + ddx;
      let ny = drag.startY + ddy;
      const thr = 14 / dispScale();
      showGuides(null, null);
      FM.shiftTransform(L, 'x', Math.round(nx), FM.time);
      FM.shiftTransform(L, 'y', Math.round(ny), FM.time);
    } else if (drag.mode === 'wrap') {
      const arm = handleArm(drag.pw, p, drag.cx, drag.cy);
      const local = along(arm, drag.rad, drag.sc);
      if (drag.w0) {
        L.wrapWidth = Math.max(20, Math.round(drag.w0 + (local - drag.p0) * (drag.east ? 1 : -1)));
        const by = (drag.opp - drag.kOpp * L.wrapWidth) * Math.abs(drag.sc);
        FM.shiftTransform(L, 'x', Math.round((drag.x0 + by * Math.cos(drag.rad)) * 10) / 10, FM.time, true);
        FM.shiftTransform(L, 'y', Math.round((drag.y0 + by * Math.sin(drag.rad)) * 10) / 10, FM.time, true);
      } else L.wrapWidth = Math.max(20, Math.round(local / drag.k));
    } else if (drag.mode === 'scale') {
      const arm = handleArm(drag.pw, p, drag.cx, drag.cy);
      const s = Math.max(0.02, Math.round(drag.startScale * (Math.hypot(arm.x, arm.y) / drag.startDist) * 1000) / 1000);
      if (drag.pivot && !drag.pivot.sandwich) {
        const k = s / drag.startScale, pv = drag.pivot;
        FM.shiftTransform(L, 'x', Math.round(pv.cx + k * (pv.g0x - pv.cx)), FM.time);
        FM.shiftTransform(L, 'y', Math.round(pv.cy + k * (pv.g0y - pv.cy)), FM.time);
      }
      FM.shiftTransform(L, 'scale', s, FM.time);
    } else if (drag.mode === 'rotate') {
      const arm = handleArm(drag.pw, p, drag.cx, drag.cy);
      const angle = Math.atan2(arm.y, arm.x);
      let step = (angle - drag.startAngle) * 180 / Math.PI;
      while (step > 180) step -= 360;
      while (step <= -180) step += 360;
      if (isFinite(step)) { drag.angleDelta += step; drag.startAngle = angle; }
      const deg = drag.startRot + drag.angleDelta;
      if (drag.pivot && !drag.pivot.sandwich) {
        const d = (deg - drag.startRot) * Math.PI / 180, pv = drag.pivot;
        const c = Math.cos(d), si = Math.sin(d), vx = pv.g0x - pv.cx, vy = pv.g0y - pv.cy;
        FM.shiftTransform(L, 'x', Math.round(pv.cx + c * vx - si * vy), FM.time);
        FM.shiftTransform(L, 'y', Math.round(pv.cy + si * vx + c * vy), FM.time);
      }
      FM.shiftTransform(L, 'rotation', Math.round(deg * 10) / 10, FM.time);
    }
    FM.requestRender();
    update();
    if (FM.inspector && FM.inspector.syncTransform) FM.inspector.syncTransform();
  }

  function onUp(e) {
    if (e && vpPtrs.has(e.pointerId)) {
      vpPtrs.delete(e.pointerId);
      if (vpPtrs.size < 2) {
        if (vpPinch && vpPinch.layer && vpPinch.moved) {
          byHand(vpPinch.layer, false);
          if (FM.inspector) FM.inspector.refresh();
          if (FM.timeline) FM.timeline.rebuild();
          if (FM.history) FM.history.commit();
        }
        vpPinch = null;
      }
    }
    if (!drag) return;
    if (drag.pointerId != null && e && e.pointerId != null && e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    showGuides(null, null);
    if (d.told) return;
    if (!d.moved) {
      if (d.mode === 'viewpan') {
      } else if (d.mode === 'move' && d.fromSelected) {
        if (hitSelected(d.layer, d.startP.x, d.startP.y)) {
          if (FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone() && FM.mobile.open) FM.mobile.open();
        } else FM.selectLayer(null);
      }
      return;
    }
    if (d.mode === 'viewpan') return;
    byHand(d.layer, d.mode === 'move');
    if (FM.inspector) FM.inspector.refresh();
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
  }
  let wheelCommit = null;
  FM.flushPendingCommit = function () {
    if (FM.settleRulers) FM.settleRulers();
    if (wheelCommit) { clearTimeout(wheelCommit); wheelCommit = null; if (FM.history) FM.history.commit(); }
  };
  FM.hasPendingCommit = function () { return !!wheelCommit || !!(FM.rulersWait && FM.rulersWait()); };
  function onWheel(e) {
    const sel = FM.selectedLayer(FM.scene);
    const wf = function (step) { return FM.wheelZoomFactor ? FM.wheelZoomFactor(e, step) : (e.deltaY < 0 ? step : e.deltaY > 0 ? 1 / step : 1); };
    if (!sel) {
      e.preventDefault();
      const v = FM.viewport;
      const s0 = v.scale, s1 = Math.max(0.2, Math.min(8, s0 * wf(1.08)));
      if (s1 !== s0) {
        const u = vpOriginScreen();
        v.x = e.clientX - u.x - (s1 / s0) * (e.clientX - u.x - v.x);
        v.y = e.clientY - u.y - (s1 / s0) * (e.clientY - u.y - v.y);
        v.scale = s1;
        v.apply();
      }
      return;
    }
    if (sel.type !== 'camera' || sel.locked) return;
    e.preventDefault();
    const P = FM.scene.project, cx = P.width / 2, cy = P.height / 2, pc = eventToFrame(e);
    const zoom = FM.evalProp(sel.transform.scale, FM.time) || 1;
    const nz = Math.round(Math.max(0.1, Math.min(8, zoom * wf(1.1))) * 1000) / 1000;
    if (nz === zoom) return;
    const camX = FM.evalProp(sel.transform.x, FM.time), camY = FM.evalProp(sel.transform.y, FM.time), k = 1 / zoom - 1 / nz;
    FM.setTransform(sel, 'x', Math.round(camX + (pc.x - cx) * k), FM.time);
    FM.setTransform(sel, 'y', Math.round(camY + (pc.y - cy) * k), FM.time);
    FM.setTransform(sel, 'scale', nz, FM.time);
    FM.requestRender(); update();
    if (FM.inspector) FM.inspector.refresh();
    if (wheelCommit) clearTimeout(wheelCommit);
    wheelCommit = setTimeout(() => { if (FM.history) FM.history.commit(); wheelCommit = null; }, 400);
  }
  function soundOnly(layer) {
    if (!layer || layer.type !== 'video') return false;
    if (layer.audioOnly === true || (layer.sm && layer.sm.snd === true)) return true;
    const m = FM.media && FM.media.get ? FM.media.get(layer.id) : null;
    return !!(m && !(m.width > 0 && m.height > 0));
  }
  const seenAgain = layer => { if (!(layer.audioOnly === true && FM.takenSound && (!FM.fullEditor || FM.fullEditor()) && !FM.takenSound(layer))) return false; const r = FM.media && FM.media.get ? FM.media.get(layer.id) : null; return !!(r && r.width > 0 && r.height > 0); };
  { const asked = soundOnly; soundOnly = layer => asked(layer) && !seenAgain(layer); }
  FM.soundOnly = soundOnly;
  function boxFor(layer, t) {
    if (!layer || layer.type === 'camera' || soundOnly(layer) || !FM.isLayerVisibleAt(layer, t)) return null;
    const tr = layer.transform;
    let sc = FM.evalProp(tr.scale, t);
    let cx = FM.evalProp(tr.x, t), cy = FM.evalProp(tr.y, t);
    let rot = FM.evalProp(tr.rotation, t);
    const gOut = layer.type === 'group' ? {} : null;
    const gbox = (gOut && FM.groupBounds) ? FM.groupBounds(layer, FM.scene, t, gOut) : null;
    const gpiv = (layer.type === 'group' && FM.groupPivot) ? (gbox ? gOut.pivot : FM.groupPivot(layer, FM.scene, t)) : null;
    let apx = cx + (gpiv ? gpiv.x : 0), apy = cy + (gpiv ? gpiv.y : 0);
    let general = null;
    if (layer.parent) {
      const w = parentXform(layer, t);
      const q = parentApply(w, cx, cy), qa = parentApply(w, apx, apy);
      cx = q.x; cy = q.y; apx = qa.x; apy = qa.y;
      if (w.sim || layer.type === 'group') { rot += w.rot * 180 / Math.PI; sc *= w.s; }
      else general = w;
    }
    const cb = curvedBox(layer, t);
    const s = cb || layerSize(layer), ds = localScale();
    let scX = sc * (tr.scaleX != null ? FM.evalProp(tr.scaleX, t) : 1);
    let scY = sc * (tr.scaleY != null ? FM.evalProp(tr.scaleY, t) : 1);
    let skX = tr.skewX != null ? FM.evalProp(tr.skewX, t) : 0;
    let skY = tr.skewY != null ? FM.evalProp(tr.skewY, t) : 0;
    let ax = cb ? cb.ax : (typeof tr.anchorX === 'number') ? tr.anchorX : 0.5;
    let ay = cb ? cb.ay : (typeof tr.anchorY === 'number') ? tr.anchorY : 0.5;
    const flip = !cb && !!layer.flipH;
    if (flip) ax = 1 - ax;
    if (!cb && layer.flipV) ay = 1 - ay;
    let mirrored = false;
    if (general) {
      const g = general, r = rot * Math.PI / 180, cr = Math.cos(r), sr = Math.sin(r);
      const tX = Math.tan(skX * Math.PI / 180), tY = Math.tan(skY * Math.PI / 180);
      const o11 = cr * scX - sr * scY * tY, o12 = cr * scX * tX - sr * scY;
      const o21 = sr * scX + cr * scY * tY, o22 = sr * scX * tX + cr * scY;
      let m11 = g.a * o11 + g.c * o21, m21 = g.b * o11 + g.d * o21;
      const m12 = g.a * o12 + g.c * o22, m22 = g.b * o12 + g.d * o22;
      if (m11 * m22 - m12 * m21 < 0) { mirrored = true; m11 = -m11; m21 = -m21; ax = 1 - ax; }
      const ux = Math.hypot(m11, m21);
      if (ux > 1e-9) {
        rot = Math.atan2(m21, m11) * 180 / Math.PI;
        scX = ux; scY = (m11 * m22 - m12 * m21) / ux;
        skX = Math.atan((m11 * m12 + m21 * m22) / (ux * ux)) * 180 / Math.PI; skY = 0;
      } else {
        if (mirrored) { mirrored = false; ax = 1 - ax; }
        rot += g.rot * 180 / Math.PI; scX *= g.s; scY *= g.s;
      }
    }
    let bw = s.w * scX * ds, bh = s.h * scY * ds, bcx = cx, bcy = cy;
    if (layer.type === 'group' && FM.groupBounds) {
      const gb = gbox;
      if (gb) { bw = gb.w * ds; bh = gb.h * ds; bcx = gb.x; bcy = gb.y; ax = 0.5; ay = 0.5; }
    }
    const cam = FM.cameraView ? FM.cameraView(FM.scene, t, layer) : null;
    if (cam) {
      const c = FM.sceneToFrame(bcx, bcy, cam), a = FM.sceneToFrame(apx, apy, cam);
      bcx = c.x; bcy = c.y; apx = a.x; apy = a.y;
      bw *= cam.zoom; bh *= cam.zoom;
      rot += cam.rot * 180 / Math.PI;
    }
    return {
      wrapLocal: true,
      cx: bcx * ds, cy: bcy * ds, w: bw, h: bh, ax: ax, ay: ay,
      rot: rot, skewX: skX, skewY: skY, scaleX: scX, scaleY: scY,
      shift: cb ? 0 : (mirrored === flip ? 1 : -1) * alignShift(layer, bw),
      curved: !!cb && !cb.straight,
      anchorX: apx * ds, anchorY: apy * ds, hasPivot: !!gpiv,
    };
  }

  function update() {
    if (!box) return;
    const layer = FM.selectedLayer(FM.scene);
    const t = FM.time;
    const cur = (!layer || layer.type === 'camera') ? 'grab' : 'default';
    if (canvas && canvas.style.cursor !== cur) canvas.style.cursor = cur;
    const g = boxFor(layer, t);
    if (!g) { box.style.display = 'none'; if (anchorDot) anchorDot.style.display = 'none'; if (FM.shapeDots) FM.shapeDots.update(); return; }
    box.style.display = 'block';
    box.classList.toggle('sb-has-wrap', layer.type === 'text' && !g.curved);
    box.classList.toggle('sb-null', layer.type === 'null' && inLook());
    if (layer.type === 'text' && box._wraps !== (+layer.wrapWidth > 0)) {
      box._wraps = +layer.wrapWidth > 0;
      box.querySelectorAll('.sb-wrap').forEach(h => { h.title = 'Drag to set where the text wraps' + (box._wraps ? '. Double-click to turn wrapping off' : ''); });
    }
    box.classList.toggle('sb-locked', !!layer.locked);
    box.classList.toggle('sb-small', g.w < 56 || g.h < 56);
    box.style.width = g.w + 'px';
    box.style.height = g.h + 'px';
    box.style.left = (g.cx - g.w * g.ax) + 'px';
    box.style.top = (g.cy - g.h * g.ay) + 'px';
    box.style.transformOrigin = (g.w * g.ax) + 'px ' + (g.h * g.ay) + 'px';
    let tf = 'rotate(' + g.rot + 'deg)';
    if (g.skewX || g.skewY) {
      const tanX = Math.tan(g.skewX * Math.PI / 180), tanY = Math.tan(g.skewY * Math.PI / 180);
      const sX = g.scaleX || 1e-6, sY = g.scaleY || 1e-6;
      tf += ' matrix(1,' + (sY * tanY / sX) + ',' + (sX * tanX / sY) + ',1,0,0)';
    }
    if (g.shift) tf += ' translate(' + g.shift + 'px,0)';
    box.style.transform = tf;
    const owns = (FM.inspector && FM.inspector.ownsCanvas) ? FM.inspector.ownsCanvas() : null;
    if (owns) box.style.display = 'none';
    if (anchorDot) {
      const showA = owns === 'transform' && (layer.type !== 'group' || g.hasPivot);
      anchorDot.style.display = showA ? 'block' : 'none';
      if (showA) { anchorDot.style.left = g.anchorX + 'px'; anchorDot.style.top = g.anchorY + 'px'; }
    }
    placeRotKnob(g);
    if (FM.shapeDots) FM.shapeDots.update(_cvRect ? _cvRect.width / projSpan() : 0);
  }
  let _knobKey = '';
  function relayOverlays() {
    if (!(FM.newLook && FM.newLook.on && FM.newLook.on())) return;
    if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive() && FM.cropTool.redraw) FM.cropTool.redraw();
    if (FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking()) {
      requestAnimationFrame(function () { const w = wrap || document.getElementById('canvas-wrap'); if (w) { try { w.dispatchEvent(new CustomEvent('fm-viewport', { detail: { stage: true } })); } catch (e) {} } });
    }
  }
  function stageResized() { _knobKey = ''; update(); relayOverlays(); }
  function placeRotKnob(g) {
    if (!rotKnob || !box || box.style.display === 'none') { _knobKey = ''; return; }
    if (drag && drag.mode === 'rotate') { _knobKey = ''; return; }
    const stage = document.getElementById('stage');
    if (!stage) return;
    const vp = FM.viewport || {}, cr = _cvRect;
    const key = (g && cr) ? [g.cx, g.cy, g.w, g.h, g.ax, g.ay, g.rot, g.skewX, g.skewY, g.scaleX, g.scaleY, g.shift,
      vp.x, vp.y, vp.scale, cr.left, cr.top, cr.width, cr.height, window.innerWidth, window.innerHeight, box.className, document.body.classList.contains('text-editing')].join(',') : '';
    if (key && key === _knobKey) return;
    _knobKey = '';
    rotKnob.classList.remove('sb-rot-below', 'sb-rot-in');
    const wraps = box.querySelectorAll('.sb-wrap'); wraps.forEach(h => { h.style.left = h.style.right = h.style.top = ''; });
    const sr = stage.getBoundingClientRect(), kr = rotKnob.getBoundingClientRect(), br = box.getBoundingClientRect();
    if (!(sr.width > 0) || !(kr.width > 0)) return;
    _knobKey = key;
    const M = 8;
    const seen = (x, y) => x >= sr.left + M && x <= sr.right - M && y >= sr.top + M && y <= sr.bottom - M;
    if (wraps.length === 2) placeWraps(wraps, br, seen);
    const kx = kr.left + kr.width / 2, ky = kr.top + kr.height / 2;
    if (seen(kx, ky)) return;
    const cx = br.left + br.width / 2, cy = br.top + br.height / 2;
    rotKnob.classList.add(seen(2 * cx - kx, 2 * cy - ky) ? 'sb-rot-below' : 'sb-rot-in');
  }
  function placeWraps(hs, br, seen) {
    const mid = r => [r.left + r.width / 2, r.top + r.height / 2], a = hs[0].getBoundingClientRect(), b = hs[1].getBoundingClientRect();
    if (!(a.width > 0 && b.width > 0)) return;
    const A = mid(a), B = mid(b), C = mid(br);
    if (seen(A[0], A[1]) && seen(B[0], B[1])) return;
    const N = 400, from = [A[0], A[1]], step = [(B[0] - A[0]) / N, (B[1] - A[1]) / N];
    const ends = o => { let lo = -1, hi = -1; for (let i = 0; i <= N; i++) if (seen(o[0] + i * step[0], o[1] + i * step[1])) { if (lo < 0) lo = i; hi = i; } return lo < 0 || hi - lo < 2 ? null : [lo / N, hi / N]; };
    let line = ends(from), down = false;
    if (!line) { line = ends([from[0] + C[0] - (A[0] + B[0]) / 2, from[1] + C[1] - (A[1] + B[1]) / 2]); down = true; }
    if (!line) return;
    const x0 = hs[0].offsetLeft, x1 = hs[1].offsetLeft;
    hs.forEach((h, i) => {
      if (i ? line[1] < 1 : line[0] > 0) { h.style.left = (x0 + line[i] * (x1 - x0)).toFixed(2) + 'px'; h.style.right = 'auto'; }
      if (down) h.style.top = (box.offsetHeight / 2 - h.offsetHeight / 2).toFixed(2) + 'px';
    });
  }
  let _alignHide = 0;
  FM.showAlignGuide = function (gx, gy) {
    showGuides(gx, gy);
    clearTimeout(_alignHide);
    if (gx != null || gy != null) _alignHide = setTimeout(() => showGuides(null, null), 650);
  };

  FM.canvasEdit = {
    _parentXform: parentXform,
    boxFor: boxFor,
    under: e => { const p = eventToProject(e); return topHit(p.x, p.y, true); },
    _topHit: topHit,
    _hitTest: hitTest,
    dotDown(e) {
      if (e.pointerType !== 'touch') return '';
      if (vpPtrs.size >= 2 && !vpPtrs.has(e.pointerId)) return 'no';
      vpPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (vpPtrs.size === 2) { finishDrag(); startPinch(); return 'pinch'; }
      return '';
    },
    pinching() { return !!vpPinch; },
    cancelDrag: function (pred) {
      const held = [];
      if (drag) held.push({ id: (drag.layer && drag.layer.id) || null, stop: function () { drag = null; showGuides(null, null); } });
      if (vpPinch && vpPinch.layer) held.push({ id: vpPinch.layer.id, stop: function () { vpPinch = null; } });
      const mine = held.filter(function (h) { return typeof pred !== 'function' || pred(h.id); });
      if (!mine.length) return false;
      mine.forEach(function (h) { h.stop(); });
      return true;
    },
    init() {
      canvas = document.getElementById('preview');
      wrap = document.getElementById('canvas-wrap');
      box = document.createElement('div');
      box.id = 'select-box';
      box.style.display = 'none';
      ['nw', 'ne', 'se', 'sw'].forEach(pos => {
        const h = document.createElement('div');
        h.className = 'sb-handle sb-' + pos;
        h.addEventListener('pointerdown', startHandle('scale'));
        box.appendChild(h);
      });
      ['w', 'e'].forEach(pos => {
        const h = document.createElement('div');
        h.className = 'sb-handle sb-wrap sb-' + pos;
        h.title = 'Drag to set where the text wraps';
        h.addEventListener('pointerdown', startHandle('wrap'));
        h.addEventListener('dblclick', ev => {
          ev.preventDefault(); ev.stopPropagation();
          const L = FM.selectedLayer(FM.scene);
          if (!L || L.type !== 'text' || L.locked) return;
          L.wrapWidth = 0; delete L.boxHeld;
          FM.requestRender();
          if (FM.inspector) FM.inspector.refresh();
          if (FM.history) FM.history.commit();
        });
        box.appendChild(h);
      });
      const rotH = document.createElement('div');
      rotH.className = 'sb-handle sb-rot';
      rotH.addEventListener('pointerdown', startHandle('rotate'));
      box.appendChild(rotH);
      rotKnob = rotH;
      const lockMark = document.createElement('div');
      lockMark.className = 'sb-lock';
      lockMark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.7 10.6V7.5a4.3 4.3 0 0 1 8.6 0v3.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="4.4" y="10.6" width="15.2" height="10" rx="2.6" fill="currentColor"/></svg>';
      box.appendChild(lockMark);
      wrap.appendChild(box);
      guideV = document.createElement('div'); guideV.className = 'snap-guide v'; guideV.style.display = 'none';
      guideH = document.createElement('div'); guideH.className = 'snap-guide h'; guideH.style.display = 'none';
      anchorDot = document.createElement('div'); anchorDot.className = 'anchor-dot'; anchorDot.style.display = 'none';
      wrap.appendChild(guideV); wrap.appendChild(guideH); wrap.appendChild(anchorDot);
      canvas.addEventListener('pointerdown', startMove);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      window.addEventListener('resize', update);
      if (window.ResizeObserver) {
        const ro = new ResizeObserver(() => FM.canvasEdit.stageResized());
        ro.observe(canvas);
        if (wrap) ro.observe(wrap);
        const stageEl = document.getElementById('stage');
        if (stageEl) ro.observe(stageEl);
      }
    },
    update: update,
    stageResized: stageResized,
  };
})(window.FM);
