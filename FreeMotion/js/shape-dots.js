(function () {
  const FM = window.FM, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
  let host = null, nodes = [], held = null;
  const canvas = () => document.getElementById('preview');
  const W = l => l.shapeW || 400, H = l => l.shapeH || 300;
  const on = (l, u, v) => FM.layerUVToCanvas(l, u, v, W(l), H(l));
  const magnet = () => !(FM.timeline && FM.timeline.isSnapping) || FM.timeline.isSnapping();
  const turnOf = r => { r = r % (2 * Math.PI); return r > Math.PI ? r - 2 * Math.PI : r < -Math.PI ? r + 2 * Math.PI : r; };
  function pin(l, u, v, q) {
    const T = l.transform, now = k => +FM.evalProp(T[k], FM.time) || 0, c = on(l, u, v), dx = q.x - c.x, dy = q.y - c.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.01) return;
    const step = k => { const keep = T[k]; T[k] = now(k) + 100; const p = on(l, u, v); T[k] = keep; return { x: (p.x - c.x) / 100, y: (p.y - c.y) / 100 }; };
    const ex = step('x'), ey = step('y'), det = ex.x * ey.y - ey.x * ex.y; if (Math.abs(det) < 1e-9) return;
    const x = now('x') + (dx * ey.y - dy * ey.x) / det, y = now('y') + (dy * ex.x - dx * ex.y) / det;
    FM.shiftTransform(l, 'x', Math.round(x * 100) / 100, FM.time); FM.shiftTransform(l, 'y', Math.round(y * 100) / 100, FM.time);
  }
  const RECT = { keys: ['cornerRadius'],
    at: l => { const m = Math.min(W(l), H(l)) / 2, q = 0.36 * m + 0.64 * clamp(+l.cornerRadius || 0, 0, m); return [q / W(l), q / H(l)]; },
    move: (l, p) => { const q = FM.layerCanvasToUV(l, p.x, p.y, W(l), H(l)); if (!q || !isFinite(q.u) || !isFinite(q.v)) return;
      const m = Math.min(W(l), H(l)) / 2; l.cornerRadius = Math.round(clamp(((q.u * W(l) + q.v * H(l)) / 2 - 0.36 * m) / 0.64, 0, m)); } };
  function end(u) {
    return { keys: ['end' + u], end: true, at: () => [u, 0.5], move: (l, p, was) => {
      const fix = was.fix, T = l.transform, now = () => +FM.evalProp(T.rotation, FM.time) || 0, dir = () => { const a = on(l, 1 - u, 0.5), b = on(l, u, 0.5); return Math.atan2(b.y - a.y, b.x - a.x); };
      const far = Math.hypot(p.x - fix.x, p.y - fix.y); if (!(far > 1)) return;
      let want = Math.atan2(p.y - fix.y, p.x - fix.x); const near = Math.round(want / (Math.PI / 4)) * Math.PI / 4; if (magnet() && Math.abs(want - near) < 2.5 * RAD) want = near;
      for (let n = 0; n < 6; n++) {
        const a = on(l, 1 - u, 0.5), b = on(l, u, 0.5), len = Math.hypot(b.x - a.x, b.y - a.y); if (!(len > 1e-3)) break;
        const off = turnOf(want - dir()); if (n && Math.abs(off) < 1e-4 && Math.abs(far - len) < 0.05) break;
        const keep = T.rotation, r0 = now(), d0 = dir(); T.rotation = r0 + 1; let g = turnOf(dir() - d0) / RAD; T.rotation = keep; if (!(Math.abs(g) > 1e-3)) g = 1;
        FM.shiftTransform(l, 'rotation', Math.round((r0 + off / RAD / g) * 100) / 100, FM.time);
        const c = on(l, 1 - u, 0.5), d = on(l, u, 0.5), got = Math.hypot(d.x - c.x, d.y - c.y); l.shapeW = Math.round(clamp(W(l) * far / (got || 1), 4, 20000) * 10) / 10;
      }
      if (l.shape === 'arrow' && !FM.isAnimated(l.shp && l.shp.head)) FM.shapeSet(l, 'head', Math.round(clamp(was.head * was.w / W(l), 4, 85) * 100) / 100, FM.time);
      pin(l, 1 - u, 0.5, fix);
    } };
  }
  const ENDS = [end(0), end(1)];
  const BEND = { keys: ['bend'], at: l => [0.5, 0.5 - FM.shapeParams(l, FM.time).bend / 100],
    move: (l, p, was) => { const q = FM.layerCanvasToUV(l, p.x, p.y, W(l), H(l)); if (!q || !isFinite(q.v)) return;
      let px = (0.5 - q.v) * H(l); if (magnet() && Math.abs(px) < 0.02 * W(l)) px = 0;
      if (!FM.isAnimated(l.shp && l.shp.bend)) l.shapeH = Math.round(Math.max(Math.min(was.h, W(l) / 4), Math.abs(px) / 0.45) * 10) / 10;
      FM.shapeSet(l, 'bend', Math.round(clamp(px / H(l) * 100, -45, 45) * 10) / 10, FM.time); pin(l, 0, 0.5, was.left); } };

  function dotsOf(l) {
    if (l.shape === 'rect') return [RECT];
    const K = FM.shapeKindOf(l); if (!K) return [];
    return l.shape === 'line' ? ENDS.concat(BEND) : l.shape === 'arrow' ? ENDS.concat(K.dots) : K.dots;
  }
  const place = (l, d) => (d.move ? d.at(l) : d.at(FM.shapeParams(l, FM.time), { w: W(l), h: H(l) }));
  function write(l, d, u, v) {
    const K = FM.shapeKindOf(l), got = d.drag(FM.shapeParams(l, FM.time), u, v, { w: W(l), h: H(l) }) || {}, soft = magnet();
    Object.keys(got).forEach(k => {
      const s = K.sets.find(x => x.key === k); if (!s || !isFinite(got[k])) return;
      let val = clamp(got[k], s.min, s.max);
      if (soft && s.unit === '°') { const q = Math.round(val / 45) * 45; if (Math.abs(val - q) < 3 && q >= s.min && q <= s.max) val = q; }
      if (soft && s.min < 0 && s.max > 0 && Math.abs(val) < 0.03 * (s.max - s.min)) val = 0;
      FM.shapeSet(l, k, s.step >= 1 ? Math.round(val) : Math.round(val * 10) / 10, FM.time);
    });
  }

  const busy = () => { const F = FM, live = (T, f) => { try { return !!(T && T[f] && T[f]()); } catch (e) { return false; } };
    return live(F.pointEdit, 'isActive') || live(F.maskTool, 'isActive') || live(F.cropTool, 'isActive') || live(F.motionPath, 'isActive') || live(F.fillDrag, 'isActive') || live(F.touchupTool, 'isOpen')
      || live(F.tracker, 'isPicking') || !!(F.drawTool && F.drawTool.active); };
  function shown() {
    const l = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null, box = document.getElementById('select-box');
    if (!l || l.type !== 'shape' || l.locked || FM.playing || !FM.newShapes || !FM.newShapes() || !FM.fullEditor || !FM.fullEditor()) return null;
    if ((FM.scene.selectedIds || []).length > 1 || !box || box.style.display === 'none' || busy()) return null;
    if (FM.collab && FM.collab.readOnly && FM.collab.readOnly()) return null;
    if (l.turns && FM.shapeTurn && FM.shapeTurn.at(l)) return null;
    return dotsOf(l).length ? l : null;
  }
  function update(ds) {
    const l = shown(), cv = canvas();
    if (held && held.layer !== l) drop(held.moved && (FM.scene.layers || []).indexOf(held.layer) >= 0);
    if (!l || !cv) { if (host) host.style.display = 'none'; if (held) drop(held.moved); return; }
    const D = dotsOf(l);
    if (!host) { host = document.createElement('div'); host.id = 'shape-dots'; (document.getElementById('canvas-wrap') || document.body).appendChild(host); }
    host.style.display = ''; const k = (FM.viewport && FM.viewport.scale) || 1, s = (ds > 0 ? ds : FM.previewDispScale()) / k;
    const spot = (u, v) => { const c = on(l, u, v); return { x: c.x * s, y: c.y * s }; }, far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * k;
    const C = [spot(0, 0), spot(1, 0), spot(1, 1), spot(0, 1)], at = D.map(d => { const uv = place(l, d); return spot(uv[0], uv[1]); });
    if (!held && Math.max(far(C[0], C[1]), far(C[1], C[2])) < 40) { host.style.display = 'none'; return; }
    const top = { x: (C[0].x + C[1].x) / 2, y: (C[0].y + C[1].y) / 2 }, low = { x: (C[2].x + C[3].x) / 2, y: (C[2].y + C[3].y) / 2 }, up = Math.hypot(top.x - low.x, top.y - low.y) || 1;
    const knob = { x: top.x + (top.x - low.x) / up * 28 / k, y: top.y + (top.y - low.y) / up * 28 / k };
    while (nodes.length < D.length) { const n = document.createElement('div'); n.className = 'shape-dot'; n.addEventListener('pointerdown', down); host.appendChild(n); nodes.push(n); }
    nodes.forEach((n, i) => {
      const p = at[i]; n.style.display = p ? '' : 'none'; if (!p) return;
      const room = Math.min.apply(null, C.concat([knob], at.filter((q, j) => j !== i)).map(q => far(p, q)));
      n._dot = D[i]; n.style.left = p.x.toFixed(1) + 'px'; n.style.top = p.y.toFixed(1) + 'px'; n.style.setProperty('--pad', (clamp(room / 2, 10, 22) - 7).toFixed(1) + 'px');
    });
  }

  function down(e) {
    e.preventDefault(); e.stopPropagation();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur();
    const CE = FM.canvasEdit; if (CE && CE.dotDown && CE.dotDown(e)) return;
    const l = shown(), d = e.currentTarget._dot; if (held || !l || !d || (FM.canvasGestureLive && FM.canvasGestureLive())) return;
    const uv = place(l, d), c = on(l, uv[0], uv[1]), p = FM.eventToProject(e);
    held = { id: e.pointerId, layer: l, dot: d, node: e.currentTarget, x: e.clientX, y: e.clientY, off: { x: c.x - p.x, y: c.y - p.y }, moved: false };
    Object.assign(held, grip(l, d));
    try { held.node.setPointerCapture(e.pointerId); } catch (x) {}
    held.node.classList.add('is-held');
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  function grip(l, d) { return { w: W(l), h: H(l), left: on(l, 0, 0.5), fix: d.end ? on(l, 1 - d.at(l)[0], 0.5) : null, head: l.shape === 'arrow' ? FM.shapeParams(l, FM.time).head : 0 }; }
  function move(e) {
    if (!held || e.pointerId !== held.id) return;
    const l = held.layer;
    if (FM.selectedLayer(FM.scene) !== l || l.locked || (FM.canvasEdit && FM.canvasEdit.pinching && FM.canvasEdit.pinching())) { drop(held.moved); return; }
    if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 3) return;
    const q = FM.eventToProject(e), p = { x: q.x + held.off.x, y: q.y + held.off.y }; if (!isFinite(p.x) || !isFinite(p.y)) return;
    apply(l, held.dot, p, held); held.moved = true;
    FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); else update();
    if (FM.inspector && FM.inspector.syncShape) FM.inspector.syncShape(l);
  }
  function apply(l, d, p, was) {
    if (d.move) return d.move(l, p, was);
    const q = FM.layerCanvasToUV(l, p.x, p.y, W(l), H(l)); if (q && isFinite(q.u) && isFinite(q.v)) write(l, d, q.u, q.v);
  }
  function up(e) { if (held && (!e || e.pointerId === held.id)) drop(held.moved); }
  function drop(commit) {
    const h = held; held = null; if (!h) return;
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    h.node.classList.remove('is-held');
    if (commit) { if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit(); }
  }
  let was = !!(FM.newShapes && FM.newShapes());
  if (FM.settings && FM.settings.onChange) FM.settings.onChange(() => {
    const now = !!(FM.newShapes && FM.newShapes()); if (now === was) return; was = now; if (held) drop(held.moved);
    if (!FM.scene) return; if (FM.inspector) FM.inspector.refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.requestRender) FM.requestRender();
  });
  FM.shapeDots = {
    update: update, isHeld: () => !!held,
    finish() { if (held) drop(held.moved); },
    cancel(pred) { if (!held || (typeof pred === 'function' && !pred(held.layer.id))) return false; drop(false); return true; },
    _nodes: () => (host && host.style.display !== 'none' ? nodes.filter(n => n.style.display !== 'none') : []), _of: dotsOf, _place: place,
    _drag(l, i, p) { const d = dotsOf(l)[i]; apply(l, d, p, grip(l, d)); },
  };
})();
