window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  let overlay = null, raf = 0;
  let drag = null;
  const GRAD_LIMIT = 1.5;
  const preview = () => document.getElementById('preview');
  function layer() { return active ? FM.scene.layers.find(l => l.id === active.layerId) : null; }
  function cl(v, m) { return v > m ? m : (v < -m ? -m : v); }
  function fillBox(l) { const b = FM.fillBoxOf(l, FM.time), w = b.w || 1, h = b.h || 1; return { w: w, h: h, world: !!b.world, du: (b.dx || 0) / w, dv: (b.dy || 0) / h }; }
  function toCanvas(l, u, v) {
    const b = fillBox(l);
    if (b.world) return { x: u * b.w, y: v * b.h };
    return FM.layerUVToCanvas(l, u + b.du, v + b.dv, b.w, b.h);
  }
  function toLocal(l, cx, cy) {
    const b = fillBox(l);
    if (b.world) return { u: cx / b.w, v: cy / b.h };
    const q = FM.layerCanvasToUV(l, cx, cy, b.w, b.h);
    return { u: q.u - b.du, v: q.v - b.dv };
  }
  function localScale() {
    const k = FM.previewDispScale ? FM.previewDispScale() : 1;
    return k / ((FM.viewport && FM.viewport.scale) || 1);
  }
  function toDisp(l, u, v) { const q = toCanvas(l, u, v), k = localScale(); return { x: q.x * k, y: q.y * k }; }
  function offGet(l) {
    const t = FM.time;
    if (active.mode === 'gradient') { const g = l.fillGradient || {}; return { x: FM.evalProp(g.ox, t) || 0, y: FM.evalProp(g.oy, t) || 0 }; }
    return { x: FM.evalProp(l.fillImgX, t) || 0, y: FM.evalProp(l.fillImgY, t) || 0 };
  }
  function offSet(l, x, y) {
    const t = FM.time;
    if (active.mode === 'gradient') { const g = l.fillGradient; if (!g) return; FM.setProp(g, 'ox', x, t); FM.setProp(g, 'oy', y, t); }
    else { FM.setProp(l, 'fillImgX', x, t); FM.setProp(l, 'fillImgY', y, t); }
  }
  function clampOff(l, x, y) {
    if (active.mode === 'gradient') return { x: cl(x, GRAD_LIMIT), y: cl(y, GRAD_LIMIT) };
    const lim = FM.fillPanLimit ? FM.fillPanLimit(l, FM.time) : null;
    return lim ? { x: cl(x, lim.x), y: cl(y, lim.y) } : { x: x, y: y };
  }
  function draw() {
    const l = layer(), cv = preview();
    if (!l || !cv || !overlay) { FM.fillDrag.stop(); return; }
    if (FM.fillModeOf(l) !== active.mode) { FM.fillDrag.stop(); return; }
    const wrap = overlay.parentElement;
    const cwd = Math.max(1, wrap.clientWidth), chd = Math.max(1, wrap.clientHeight);
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(cwd * dpr)), H = Math.max(1, Math.round(chd * dpr));
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cwd, chd);
    const o = offGet(l);
    const home = toDisp(l, 0.5, 0.5);
    const now = toDisp(l, 0.5 + o.x, 0.5 + o.y);
    const UI = document.documentElement.getAttribute('data-ui'), LT = UI === 'light', CT = UI === 'cutline';
    if (Math.abs(o.x) > 1e-4 || Math.abs(o.y) > 1e-4) {
      g.save(); g.setLineDash([4, 4]); g.strokeStyle = LT || CT ? FM.newLook.tone('--n-focus', .6) : 'rgba(41,217,187,.55)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(home.x, home.y); g.lineTo(now.x, now.y); g.stroke(); g.restore();
    }
    g.lineWidth = 1.8; g.strokeStyle = '#0b1016';
    g.beginPath(); g.arc(now.x, now.y, 11, 0, 6.2832);
    g.fillStyle = 'rgba(10,16,24,.42)'; g.fill(); g.stroke();
    g.strokeStyle = LT || CT ? FM.newLook.tone('--n-focus') : '#29d9bb'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(now.x, now.y, 11, 0, 6.2832); g.stroke();
    g.beginPath();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => {
      g.moveTo(now.x + d[0] * 3.5, now.y + d[1] * 3.5);
      g.lineTo(now.x + d[0] * 7.5, now.y + d[1] * 7.5);
    });
    g.stroke();
  }
  function loop() { if (!active) return; draw(); if (active) raf = requestAnimationFrame(loop); }
  function otherFinger(e) {
    return !!(e && drag && drag.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && overlay && overlay.hasPointerCapture && overlay.hasPointerCapture(drag.pid));
  }
  function onDown(e) {
    const l = layer(); if (!l) { FM.fillDrag.stop(); return; }
    e.preventDefault(); e.stopPropagation();
    if (l.locked || otherFinger(e)) return;
    const p = FM.eventToProject(e), loc = toLocal(l, p.x, p.y), o = offGet(l);
    drag = { u: loc.u, v: loc.v, ox: o.x, oy: o.y, moved: false, pid: e.pointerId, ptype: e.pointerType };
    try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function onMove(e) {
    if (!drag || otherFinger(e)) return;
    const l = layer(); if (!l) { drag = null; return; }
    e.preventDefault();
    const p = FM.eventToProject(e), loc = toLocal(l, p.x, p.y);
    const n = clampOff(l, drag.ox + (loc.u - drag.u), drag.oy + (loc.v - drag.v));
    offSet(l, n.x, n.y);
    drag.moved = true;
    FM.requestRender();
  }
  function onUp(e) {
    if (!drag || otherFinger(e)) return;
    const moved = drag.moved; drag = null;
    if (overlay) { try { overlay.releasePointerCapture(e.pointerId); } catch (_) {} }
    if (moved) { if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit(); }
  }

  FM.fillDrag = {
    isActive() { return !!active; },
    layerId() { return active ? active.layerId : null; },
    mode() { return active ? active.mode : null; },
    _at(u, v) { const l = layer(); return l ? toCanvas(l, u, v) : null; },
    _from(x, y) { const l = layer(); return l ? toLocal(l, x, y) : null; },

    start(layerId, mode) {
      if (active && active.layerId === layerId && active.mode === mode) return;
      if (active) this.stop();
      const l = FM.scene.layers.find(x => x.id === layerId);
      if (!l || (mode !== 'gradient' && mode !== 'media')) return;
      const wrap = document.getElementById('canvas-wrap');
      if (!wrap) return;
      active = { layerId: layerId, mode: mode };
      overlay = document.createElement('canvas'); overlay.id = 'fd-overlay';
      overlay.title = mode === 'gradient' ? 'Drag to move the gradient' : 'Drag to reposition the picture';
      overlay.style.position = 'absolute'; overlay.style.inset = '0';
      overlay.style.width = '100%'; overlay.style.height = '100%';
      overlay.style.zIndex = '2';
      overlay.style.touchAction = 'none'; overlay.style.cursor = 'move';
      wrap.appendChild(overlay);
      overlay.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      loop();
    },
    stop() {
      if (!active) return;
      active = null; drag = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      if (overlay && overlay.parentElement) overlay.parentElement.removeChild(overlay);
      overlay = null;
      FM.requestRender();
    },
    reset() {
      const l = layer(); if (!l) return;
      const o = clampOff(l, 0, 0);
      offSet(l, o.x, o.y);
      FM.requestRender();
      if (FM.history) FM.history.commit();
    },
    propRef(l, mode) {
      if (mode === 'gradient') return { obj: l.fillGradient, keys: ['ox', 'oy'] };
      return { obj: l, keys: ['fillImgX', 'fillImgY'] };
    },
  };
})(window.FM);
