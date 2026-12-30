window.FM = window.FM || {};
(function (FM) {
  'use strict';

  var overlay = null, octx = null, bar = null, drawing = false, erasing = false;
  var erasedLayer = null, erasedAt = null;
  var eraseDirty = false;
  var picked = null;
  function defaultCol() { try { return String(FM.settings && FM.settings.get ? FM.settings.get('shapeColor') : ''); } catch (e) { return ''; } }
  FM.drawTool = { active: false, mode: null, points: [], stroke: 8, color: '#ffffff', cursor: null, snapX: null, snapY: null };

  function preview() { return document.getElementById('preview'); }
  function wrap() { return document.getElementById('canvas-wrap'); }
  function projSpan() { var c = preview(); return (c.width / (c.__fmRS || 1)) || (FM.scene.project.width || 1); }
  function toProject(cx, cy) {
    var c = preview(), r = c.getBoundingClientRect(), sc = c.__fmRS || 1;
    return [
      (c.__fmOX || 0) + ((cx - r.left) / r.width) * (c.width / sc),
      (c.__fmOY || 0) + ((cy - r.top) / r.height) * (c.height / sc),
    ];
  }
  function dispScale() { var c = preview(), r = c.getBoundingClientRect(); return (r.width / projSpan()) || 1; }
  function ox() { var c = preview(); return c.__fmOX || 0; }
  function oy() { var c = preview(); return c.__fmOY || 0; }

  function syncOverlay() {
    var c = preview(), w = wrap();
    if (!c || !w || !overlay) return;
    var cr = c.getBoundingClientRect(), wr = w.getBoundingClientRect();
    var k = (w.offsetWidth && wr.width) ? (wr.width / w.offsetWidth) : 1;
    if (!(k > 0) || !isFinite(k)) k = 1;
    overlay.style.left = ((cr.left - wr.left) / k) + 'px';
    overlay.style.top = ((cr.top - wr.top) / k) + 'px';
    overlay.style.width = (cr.width / k) + 'px';
    overlay.style.height = (cr.height / k) + 'px';
    var dpr = window.devicePixelRatio || 1;
    overlay.width = Math.max(1, Math.round(cr.width * dpr));
    overlay.height = Math.max(1, Math.round(cr.height * dpr));
    octx = overlay.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { document.documentElement.style.setProperty('--fm-canvas-bottom', Math.round(cr.bottom) + 'px'); } catch (e) {}
  }

  let sizeHeld = false, sizeTill = 0, sizeOut = 0;
  function showSize(held) {
    clearTimeout(sizeOut); sizeHeld = !!held; sizeTill = held ? Infinity : performance.now() + 700;
    if (!held) sizeOut = setTimeout(redraw, 720);
  }
  function drawSize(s) {
    if (!octx || !(performance.now() < sizeTill) || !td3On() || FM.drawTool.points.length) return;
    const r = Math.max(0.75, FM.drawTool.stroke * s / 2), x = parseFloat(overlay.style.width) / 2, y = parseFloat(overlay.style.height) / 2; if (!isFinite(x) || !isFinite(y)) return;
    octx.save(); octx.setLineDash([]); octx.beginPath(); octx.arc(x, y, r, 0, 6.2832);
    if (!FM.drawTool.erasing) { octx.fillStyle = FM.drawTool.color; octx.fill(); }
    octx.lineWidth = 3; octx.strokeStyle = 'rgba(0,0,0,.45)'; octx.stroke(); octx.lineWidth = 1.5; octx.strokeStyle = '#ffffff'; octx.stroke(); octx.restore();
  }

  function redraw() {
    if (!octx) return;
    var s = dispScale(), OX = ox(), OY = oy();
    octx.clearRect(0, 0, overlay.width, overlay.height);
    var pts = FM.drawTool.points;
    if (!pts.length) { drawSize(s); drawCursor(s); return; }
    octx.lineJoin = 'round'; octx.lineCap = 'round';
    octx.strokeStyle = FM.drawTool.color;
    octx.lineWidth = Math.max(1.5, FM.drawTool.stroke * s);
    octx.beginPath();
    pts.forEach(function (p, i) { var x = (p[0] - OX) * s, y = (p[1] - OY) * s; if (i === 0) octx.moveTo(x, y); else octx.lineTo(x, y); });
    if (FM.drawTool.mode === 'vector' && pts.length > 2) { octx.save(); octx.setLineDash([6, 5]); octx.lineWidth = 2; octx.strokeStyle = 'rgba(255,255,255,.55)'; octx.lineTo((pts[0][0] - OX) * s, (pts[0][1] - OY) * s); octx.stroke(); octx.restore(); octx.beginPath(); pts.forEach(function (p, i) { var x = (p[0] - OX) * s, y = (p[1] - OY) * s; if (i === 0) octx.moveTo(x, y); else octx.lineTo(x, y); }); }
    octx.stroke();
    if (FM.drawTool.mode === 'vector') {
      octx.fillStyle = FM.drawTool.color;
      pts.forEach(function (p, i) { octx.beginPath(); octx.arc((p[0] - OX) * s, (p[1] - OY) * s, i === 0 ? 6 : 4.5, 0, 6.2832); octx.fill(); if (i === 0) { octx.strokeStyle = '#fff'; octx.lineWidth = 2; octx.stroke(); } });
    }
    drawCursor(s);
  }
  function drawCursor(s) {
    var t = FM.drawTool;
    if (t.mode !== 'vector' || !t.cursor || !octx) return;
    var OX = ox(), OY = oy();
    var cx = (t.cursor[0] - OX) * s, cy = (t.cursor[1] - OY) * s, W = overlay.width, H = overlay.height;
    octx.save();
    if (t.snapX != null || t.snapY != null) {
      octx.strokeStyle = 'rgba(41,217,187,.85)'; octx.lineWidth = 1; octx.setLineDash([5, 4]);
      if (t.snapX != null) { octx.beginPath(); octx.moveTo(cx, 0); octx.lineTo(cx, H); octx.stroke(); }
      if (t.snapY != null) { octx.beginPath(); octx.moveTo(0, cy); octx.lineTo(W, cy); octx.stroke(); }
      octx.setLineDash([]);
    }
    var pts = t.points;
    if (pts.length) {
      octx.strokeStyle = 'rgba(255,255,255,.5)'; octx.lineWidth = 1.5; octx.setLineDash([4, 4]);
      octx.beginPath(); octx.moveTo((pts[pts.length - 1][0] - OX) * s, (pts[pts.length - 1][1] - OY) * s); octx.lineTo(cx, cy); octx.stroke();
      octx.setLineDash([]);
    }
    var locked = t.snapX != null || t.snapY != null;
    octx.strokeStyle = locked ? '#29d9bb' : '#ffffff'; octx.lineWidth = 2;
    octx.beginPath(); octx.arc(cx, cy, 9, 0, 6.2832); octx.stroke();
    octx.beginPath(); octx.moveTo(cx - 14, cy); octx.lineTo(cx - 4, cy); octx.moveTo(cx + 4, cy); octx.lineTo(cx + 14, cy);
    octx.moveTo(cx, cy - 14); octx.lineTo(cx, cy - 4); octx.moveTo(cx, cy + 4); octx.lineTo(cx, cy + 14); octx.stroke();
    octx.restore();
  }
  function snapCursor() {
    var t = FM.drawTool, c = t.cursor;
    t.snapX = t.snapY = null;
    if (!c || !t.points.length) return;
    if (FM._magnetOn && !FM._magnetOn()) return;
    var thr = 9 / Math.max(1e-6, dispScale());
    var bx = thr, by = thr;
    t.points.forEach(function (p) {
      var dx = Math.abs(c[0] - p[0]); if (dx < bx) { bx = dx; t.snapX = p[0]; }
      var dy = Math.abs(c[1] - p[1]); if (dy < by) { by = dy; t.snapY = p[1]; }
    });
    if (t.snapX != null) c[0] = t.snapX;
    if (t.snapY != null) c[1] = t.snapY;
  }

  function setCursor(x, y) {
    var P = FM.scene.project;
    FM.drawTool.cursor = [Math.max(0, Math.min(P.width, x)), Math.max(0, Math.min(P.height, y))];
    snapCursor();
  }
  function keepCanvasOnScreen(c) {
    var KEEP = 90, r = c.getBoundingClientRect(), fx = 0, fy = 0;
    if (r.right < KEEP) fx = KEEP - r.right;
    else if (r.left > window.innerWidth - KEEP) fx = (window.innerWidth - KEEP) - r.left;
    if (r.bottom < KEEP) fy = KEEP - r.bottom;
    else if (r.top > window.innerHeight - KEEP) fy = (window.innerHeight - KEEP) - r.top;
    if (fx || fy) { FM.viewport.x += fx; FM.viewport.y += fy; FM.viewport.apply(); }
  }
  var dPtrs = new Map(), dPinch = null;
  function drawOriginScreen() {
    var w = wrap() || document.getElementById('canvas-wrap');
    var r = w.getBoundingClientRect();
    return { x: r.left + r.width / 2 - FM.viewport.x, y: r.top + r.height / 2 - FM.viewport.y };
  }
  function beginDrawPinch() {
    var q = [];
    dPtrs.forEach(function (v) { q.push(v); });
    if (q.length < 2) return;
    drawing = false; erasing = false;
    FM.drawTool.points = [];
    redraw();
    dPinch = {
      dist: Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) || 1,
      midX: (q[0].x + q[1].x) / 2, midY: (q[0].y + q[1].y) / 2,
      scale: FM.viewport.scale, x: FM.viewport.x, y: FM.viewport.y,
      u: drawOriginScreen(),
    };
  }
  function moveDrawPinch() {
    if (!dPinch) return;
    var q = [];
    dPtrs.forEach(function (v) { q.push(v); });
    if (q.length < 2) return;
    var d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
    var mx = (q[0].x + q[1].x) / 2, my = (q[0].y + q[1].y) / 2;
    var s1 = Math.max(0.2, Math.min(8, dPinch.scale * (d / dPinch.dist)));
    var k = s1 / dPinch.scale;
    FM.viewport.scale = s1;
    FM.viewport.x = mx - dPinch.u.x - k * (dPinch.midX - dPinch.u.x - dPinch.x);
    FM.viewport.y = my - dPinch.u.y - k * (dPinch.midY - dPinch.u.y - dPinch.y);
    FM.viewport.apply();
    var c = preview();
    if (c) keepCanvasOnScreen(c);
    syncOverlay(); redraw();
  }

  function onDown(e) {
    if (!FM.drawTool.active) return;
    if (e.target !== overlay && e.target !== preview()) return;
    e.preventDefault(); e.stopPropagation();
    if (e.pointerType === 'touch') {
      if (dPtrs.size >= 2 && !dPtrs.has(e.pointerId)) return;
      dPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dPtrs.size === 2) { beginDrawPinch(); return; }
    }
    var p = toProject(e.clientX, e.clientY);
    if (FM.drawTool.mode === 'freehand') {
      if (FM.drawTool.erasing) {
        erasing = true; eraseDirty = false; eraseAt(p);
        try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
      drawing = true; FM.drawTool.points = [p]; redraw();
      try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
    } else {
      var pts = FM.drawTool.points, s = dispScale();
      if (pts.length > 2) {
        var d = Math.hypot((p[0] - pts[0][0]) * s, (p[1] - pts[0][1]) * s);
        if (d < 14) { finish(); return; }
      }
      setCursor(p[0], p[1]);
      pts.push(FM.drawTool.cursor.slice()); redraw(); updateBar();
    }
  }
  function onMove(e) {
    if (e.pointerType === 'touch' && dPtrs.has(e.pointerId)) {
      dPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dPinch) { moveDrawPinch(); return; }
    }
    if (FM.drawTool.active && erasing && FM.drawTool.mode === 'freehand') { eraseAt(toProject(e.clientX, e.clientY)); return; }
    if (!FM.drawTool.active || !drawing || FM.drawTool.mode !== 'freehand') return;
    var p = toProject(e.clientX, e.clientY), pts = FM.drawTool.points, last = pts[pts.length - 1], s = dispScale();
    if (Math.hypot((p[0] - last[0]) * s, (p[1] - last[1]) * s) < 2.5) return;
    pts.push(p); redraw();
  }
  function onUp(e) {
    if (e && e.pointerType === 'touch' && dPtrs.has(e.pointerId)) {
      dPtrs.delete(e.pointerId);
      if (dPinch && dPtrs.size < 2) { dPinch = null; drawing = false; FM.drawTool.points = []; redraw(); return; }
    }
    if (erasing) {
      erasing = false;
      if (eraseDirty) { eraseDirty = false; applySubs(false); }
      return;
    }
    if (!FM.drawTool.active || FM.drawTool.mode !== 'freehand' || !drawing) return;
    drawing = false;
    commitStroke();
  }
  function commitStroke() {
    var t = FM.drawTool;
    if (t.mode !== 'freehand' || t.points.length < 2) { redraw(); return false; }
    var sub = smoothFreehand(t.points);
    pushHistory();
    sessionSubs = sessionSubs.concat([sub]);
    var layer = sessionLayerId ? FM.layerById(FM.scene, sessionLayerId) : null;
    if (!layer) {
      if (erasedLayer) {
        layer = erasedLayer; erasedLayer = null;
        var backAt = (erasedAt != null && erasedAt <= FM.scene.layers.length) ? erasedAt : FM.scene.layers.length;
        FM.scene.layers.splice(backAt, 0, layer);
        erasedAt = null;
        sessionLayerId = layer.id; strokes.push(layer.id);
        var backBrush = brushEntry(layer); if (backBrush) brushOf.set(sub, backBrush);
        if (FM.refitPathLayer) FM.refitPathLayer(layer, sessionSubs, sessionStyles());
        if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
        if (FM.refreshAll) FM.refreshAll();
        if (FM.requestRender) FM.requestRender();
        if (FM.history) FM.history.commit();
      } else {
        layer = FM.addPathLayer(sub, { closed: false, name: 'Sketch', color: t.color, stroke: t.stroke });
        if (layer) { sessionLayerId = layer.id; strokes.push(layer.id); }
      }
    } else if (FM.refitPathLayer) {
      var nb = brushEntry(layer); if (nb) brushOf.set(sub, nb);
      FM.refitPathLayer(layer, sessionSubs, sessionStyles());
      if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
      if (FM.requestRender) FM.requestRender();
      if (FM.history) FM.history.commit();
    }
    t.points = [];
    if (FM.selectLayer) FM.selectLayer(null);
    if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
    redraw(); updateBar();
    return true;
  }
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    var first = 0, last = pts.length - 1, keep = new Array(pts.length).fill(false);
    keep[first] = keep[last] = true;
    var stack = [[first, last]];
    while (stack.length) {
      var seg = stack.pop(), a = seg[0], b = seg[1];
      var ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
      var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      var far = -1, fi = -1;
      for (var i = a + 1; i < b; i++) {
        var d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
        if (d > far) { far = d; fi = i; }
      }
      if (far > eps && fi > 0) { keep[fi] = true; stack.push([a, fi], [fi, b]); }
    }
    return pts.filter(function (_, i) { return keep[i]; });
  }
  function lowpass(pts, passes) {
    var out = pts;
    for (var n = 0; n < passes; n++) {
      if (out.length < 5) return out;
      var next = [out[0]];
      for (var i = 1; i < out.length - 1; i++) {
        var a = out[Math.max(0, i - 2)], b = out[i - 1], c = out[i],
            e = out[i + 1], g = out[Math.min(out.length - 1, i + 2)];
        next.push([(a[0] + 2 * b[0] + 3 * c[0] + 2 * e[0] + g[0]) / 9,
                   (a[1] + 2 * b[1] + 3 * c[1] + 2 * e[1] + g[1]) / 9]);
      }
      next.push(out[out.length - 1]);
      out = next;
    }
    return out;
  }
  function smoothFreehand(src) {
    if (src.length < 3) return src.slice();
    return src.map(function (p, i) {
      return (i === 0 || i === src.length - 1) ? [p[0], p[1]] : [p[0], p[1], 1];
    });
  }

  var strokes = [];
  var sessionLayerId = null, sessionSubs = [];
  var brushOf = new WeakMap();
  function brushEntry(layer) {
    var t = FM.drawTool, time = FM.time || 0, ev = function (v) { return FM.evalProp ? FM.evalProp(v, time) : v; };
    var sp = FM.pathLayerSpace ? FM.pathLayerSpace(layer) : null;
    var w = t.stroke / ((sp && sp.unit) || 1);
    var own = ev(layer.fill), stk = layer.stroke;
    var ownW = (stk && stk.width != null) ? (ev(stk.width) || 8) : 8;
    var sameC = typeof own === 'string' && own.toLowerCase() === String(t.color).toLowerCase();
    var sameW = Math.abs(ownW - w) <= 1e-6 * Math.max(1, Math.abs(ownW));
    return (sameC && sameW) ? null : { c: t.color, w: w };
  }
  function sessionStyles() { return sessionSubs.map(function (s) { return brushOf.get(s) || null; }); }
  var histPast = [], histFuture = [];
  function snap() { return sessionSubs.map(function (s) { return s; }); }
  function pushHistory() { histPast.push(snap()); histFuture.length = 0; }
  function applySubs(live) {
    var layer = sessionLayerId ? FM.layerById(FM.scene, sessionLayerId) : null;
    if (!sessionSubs.length) {
      if (layer) {
        var i = FM.scene.layers.indexOf(layer);
        if (i >= 0) { erasedLayer = layer; erasedAt = i; FM.scene.layers.splice(i, 1); }
      }
      sessionLayerId = null;
      strokes.length = 0;
    } else if (!layer) {
      if (erasedLayer) {
        layer = erasedLayer; erasedLayer = null;
        var at = (erasedAt != null && erasedAt <= FM.scene.layers.length) ? erasedAt : FM.scene.layers.length;
        FM.scene.layers.splice(at, 0, layer);
        erasedAt = null;
        sessionLayerId = layer.id; strokes.length = 0; strokes.push(layer.id);
        if (FM.refitPathLayer) FM.refitPathLayer(layer, sessionSubs, sessionStyles());
      } else {
        layer = FM.addPathLayer(sessionSubs[0], { closed: false, name: 'Sketch', color: FM.drawTool.color, stroke: FM.drawTool.stroke });
        if (layer) {
          sessionLayerId = layer.id; strokes.length = 0; strokes.push(layer.id);
          if ((sessionSubs.length > 1 || brushOf.has(sessionSubs[0])) && FM.refitPathLayer) FM.refitPathLayer(layer, sessionSubs, sessionStyles());
        }
      }
    } else if (FM.refitPathLayer) {
      FM.refitPathLayer(layer, sessionSubs, sessionStyles());
    }
    if (!live) {
      if (FM.selectLayer) FM.selectLayer(null);
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.commit();
    }
    if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
    redraw(); updateBar(); FM.requestRender && FM.requestRender();
  }
  function stepMain(dir) {
    var before = sessionLayerId ? FM.layerById(FM.scene, sessionLayerId) : null;
    var beforeAt = before ? FM.scene.layers.indexOf(before) : -1;
    var id = sessionLayerId || (erasedLayer && erasedLayer.id) || null;
    var runnerBusy = !!(FM.spine && FM.spine.running);
    var ran = FM.history && !runnerBusy ? (dir < 0 ? FM.history.undo() : FM.history.redo()) : false;
    if (ran !== true) { applySubs(); return; }
    var L = id ? FM.layerById(FM.scene, id) : null;
    if (L) {
      sessionLayerId = L.id; strokes.length = 0; strokes.push(L.id);
      erasedLayer = null; erasedAt = null;
    } else {
      sessionLayerId = null; strokes.length = 0;
      if (before) { erasedLayer = before; erasedAt = beforeAt; }
    }
    if (FM.selectLayer) FM.selectLayer(null);
    if (FM.refreshAll) FM.refreshAll();
    if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
    redraw(); updateBar(); FM.requestRender && FM.requestRender();
  }
  function undoStep() {
    var t = FM.drawTool;
    if (t.mode !== 'freehand') { t.points.pop(); redraw(); updateBar(); return; }
    if (t.points.length) { t.points = []; if (octx) octx.clearRect(0, 0, overlay.width, overlay.height); redraw(); updateBar(); return; }
    if (!histPast.length) return;
    histFuture.push(snap());
    sessionSubs = histPast.pop();
    stepMain(-1);
  }
  function redoStep() {
    var t = FM.drawTool;
    if (t.mode !== 'freehand' || !histFuture.length) return;
    histPast.push(snap());
    sessionSubs = histFuture.pop();
    stepMain(1);
  }
  FM.drawTool._undo = undoStep;
  FM.drawTool._redo = redoStep;
  FM.drawTool._counts = function () { return { subs: sessionSubs.length, redo: histFuture.length, undo: histPast.length }; };
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    var t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function halfOf(sub) {
    var L = sessionLayerId ? FM.layerById(FM.scene, sessionLayerId) : null, own = brushOf.get(sub), sp = L && FM.pathLayerSpace ? FM.pathLayerSpace(L) : null;
    var w = own ? own.w : L && L.stroke ? FM.evalProp(L.stroke.width, FM.time || 0) : FM.drawTool.stroke;
    return w > 0 && isFinite(w) ? w * ((sp && sp.unit) || 1) / 2 : 0;
  }
  function reachOf(half) { return FM.drawTool.stroke / 2 + Math.max(14 / Math.max(1e-6, dispScale()), half); }
  function strokeIndexAt(p) {
    var best = -1, bestD = Infinity;
    for (var i = sessionSubs.length - 1; i >= 0; i--) {
      var sub = sessionSubs[i], half = halfOf(sub), reach = reachOf(half), near = Infinity;
      for (var j = 1; j < sub.length; j++) {
        near = Math.min(near, segDist(p[0], p[1], sub[j - 1][0], sub[j - 1][1], sub[j][0], sub[j][1]));
      }
      if (sub.length === 1) near = Math.hypot(p[0] - sub[0][0], p[1] - sub[0][1]);
      var off = Math.max(0, near - Math.max(0, half - 20));
      if (near < reach && off < bestD) { bestD = off; best = i; }
    }
    return best;
  }
  function eraseAt(p) {
    var i = strokeIndexAt(p);
    if (i < 0) return false;
    var sub = sessionSubs[i], runs = [], run = [], j, hit = false, reach = reachOf(halfOf(sub));
    for (j = 0; j < sub.length; j++) {
      var pt = sub[j];
      if (Math.hypot(pt[0] - p[0], pt[1] - p[1]) <= reach) {
        hit = true;
        if (run.length >= 2) runs.push(run);
        run = [];
      } else run.push(pt);
    }
    if (run.length >= 2) runs.push(run);
    if (!hit) {
      var bestJ = -1, bestD = Infinity;
      for (j = 1; j < sub.length; j++) {
        var d = segDist(p[0], p[1], sub[j - 1][0], sub[j - 1][1], sub[j][0], sub[j][1]);
        if (d < bestD) { bestD = d; bestJ = j; }
      }
      if (bestJ < 0) return false;
      runs = [];
      if (bestJ >= 2) runs.push(sub.slice(0, bestJ));
      if (sub.length - bestJ >= 2) runs.push(sub.slice(bestJ));
    }
    var cut = brushOf.get(sub);
    if (cut) runs.forEach(function (r) { brushOf.set(r, cut); });
    var live = erasing || !!FM.drawTool.erasing;
    if (!live || !eraseDirty) pushHistory();
    eraseDirty = true;
    sessionSubs = sessionSubs.slice(0, i).concat(runs, sessionSubs.slice(i + 1));
    applySubs(live);
    return true;
  }
  FM.drawTool._eraseAt = eraseAt;
  FM._smoothFreehand = function (pts) { return smoothFreehand(pts); };

  function finish() {
    var t = FM.drawTool;
    if (t.mode === 'freehand') {
      commitStroke();
      var last = strokes.length ? strokes[strokes.length - 1] : null;
      stop();
      if (last && FM.selectLayer) FM.selectLayer(last);
      return;
    }
    if (t.mode === 'vector' && t.points.length >= 3) {
      var pts = t.points.slice(), fill = t.color;
      stop();
      FM.addPathLayer(pts, { closed: true, name: 'Custom shape', fill: fill });
      return;
    }
    if (t.mode === 'vector') {
      if (FM.toast) FM.toast('Tap at least 3 points, then Done');
      return;
    }
    stop();
  }

  function stop() {
    var endHook = FM.drawTool.onEnd, endId = sessionLayerId;
    FM.drawTool.onEnd = null;
    strokes = [];
    sessionLayerId = null; sessionSubs = []; histPast = []; histFuture = [];
    erasedLayer = null; erasedAt = null; eraseDirty = false;
    var was = FM.drawTool.active || document.body.classList.contains('drawing');
    FM.drawTool.active = false; FM.drawTool.mode = null; FM.drawTool.points = []; drawing = false; erasing = false; FM.drawTool.erasing = false;
    FM.drawTool.cursor = null; FM.drawTool.snapX = FM.drawTool.snapY = null;
    if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
    if (overlay) overlay.style.display = 'none';
    if (bar) bar.classList.add('hidden');
    document.body.classList.remove('drawing');
    document.body.classList.remove('draw-vector');
    document.body.classList.remove('n-td3', 'n-td3-side'); document.body.style.removeProperty('--n-td-h');
    if (was && FM.resizeCanvas) FM.resizeCanvas();
    if (typeof endHook === 'function') { try { endHook(endId && FM.layerById(FM.scene, endId) ? endId : null); } catch (e) {} }
  }


  function updateBar() {
    if (!bar) return;
    var vec = FM.drawTool.mode === 'vector';
    ['.db-pad', '.db-add'].forEach(function (sel) {
      var elx = bar.querySelector(sel); if (elx) elx.style.display = vec ? '' : 'none';
    });
    ['.db-undo', '.db-done'].forEach(function (sel) {
      var elx = bar.querySelector(sel); if (elx) elx.style.display = '';
    });
    var rd = bar.querySelector('.db-redo');
    if (rd) {
      rd.style.display = vec ? 'none' : '';
      rd.classList.toggle('db-dim', !histFuture.length);
    }
    var ud = bar.querySelector('.db-undo');
    if (ud) ud.classList.toggle('db-dim', vec ? !FM.drawTool.points.length : !(FM.drawTool.points.length || histPast.length));
    var er = bar.querySelector('.db-erase');
    if (er) {
      er.style.display = vec ? 'none' : '';
      er.classList.toggle('db-on', !!FM.drawTool.erasing);
      er.setAttribute('aria-pressed', FM.drawTool.erasing ? 'true' : 'false');
    }
    bar.classList.toggle('db-vector', vec);
    var cx = bar.querySelector('.db-cancel');
    if (cx) {
      cx.textContent = vec ? 'Cancel' : 'Close';
      cx.setAttribute('aria-label', vec ? 'Cancel this shape' : 'Close sketching');
      cx.title = vec ? 'Cancel: throw away the points of this shape' : 'Close: your strokes are already on the canvas (↶ takes one back)';
    }
    var n = FM.drawTool.points.length;
    var hint = bar.querySelector('.db-hint');
    var ns = sessionSubs.length;
    if (hint) hint.textContent = FM.drawTool.mode === 'freehand'
      ? (ns ? (ns + ' stroke' + (ns === 1 ? '' : 's')) : '')
      : (n ? (n + ' point' + (n === 1 ? '' : 's')) : '');
    td3Sync();
  }

  function buildBar() {
    bar = document.createElement('div');
    bar.id = 'draw-bar'; bar.className = 'hidden';
    bar.innerHTML =
      '<div class="db-pad" role="group" aria-label="Swipe here to move the point. It snaps to the others">' + FM.PAD_MARK + '</div>' +
      '<button class="db-add" type="button">+ Add point</button>' +
      '<span class="db-hint"></span>' +
      '<label class="db-color" title="Colour"><input type="color" value="#ffffff"></label>' +
      '<label class="db-width" title="Brush width"><input type="range" min="1" max="110" value="8" aria-label="Brush width"></label>' +
      '<button class="db-erase" type="button" title="Erase strokes" aria-label="Erase strokes" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 20.5H20"/><path d="M15.4 4.6 4.6 15.4a2 2 0 0 0 0 2.8l2.2 2.2a2 2 0 0 0 2.8 0L20.4 9.6a2 2 0 0 0 0-2.8l-2.2-2.2a2 2 0 0 0-2.8 0z"/><path d="m10 10 4.5 4.5"/></svg></button>' +
      '<button class="db-undo" type="button" title="Undo" aria-label="Undo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.64 7.97 A7 7 0 1 0 17.36 7.97"/><path d="M14.47 4.53 L19.66 6.05 L15.06 9.90 Z" fill="currentColor" stroke="none"/></svg></button>' +
      '<button class="db-redo" type="button" title="Redo" aria-label="Redo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.36 7.97 A7 7 0 1 1 6.64 7.97"/><path d="M9.53 4.53 L4.34 6.05 L8.94 9.90 Z" fill="currentColor" stroke="none"/></svg></button>' +
      '<button class="db-done" type="button">Done</button>' +
      '<button class="db-cancel" type="button" aria-label="Close sketching">Close</button>';
    document.body.appendChild(bar);
    bar.querySelector('.db-color input').addEventListener('input', function (e) {
      FM.drawTool.color = e.target.value;
      picked = { c: FM.drawTool.color, under: defaultCol() };
      redraw();
    });
    bar.querySelector('.db-width input').addEventListener('input', function (e) { FM.drawTool.stroke = widthAt(+e.target.value); barWidth(FM.drawTool.stroke); redraw(); });
    bar.querySelector('.db-undo').addEventListener('click', undoStep);
    bar.querySelector('.db-redo').addEventListener('click', redoStep);
    bar.querySelector('.db-erase').addEventListener('click', function () {
      FM.drawTool.erasing = !FM.drawTool.erasing;
      FM.drawTool.points = [];
      if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
      redraw(); updateBar();
    });
    bar.querySelector('.db-done').addEventListener('click', finish);
    bar.querySelector('.db-cancel').addEventListener('click', stop);
    bar.querySelector('.db-add').addEventListener('click', function () {
      var t = FM.drawTool;
      if (!t.cursor) return;
      if (t.points.length > 2 && Math.hypot(t.cursor[0] - t.points[0][0], t.cursor[1] - t.points[0][1]) * dispScale() < 14) { finish(); return; }
      t.points.push(t.cursor.slice());
      snapCursor();
      redraw(); updateBar();
    });
    FM.nudgePad(bar.querySelector('.db-pad'), {
      enabled: function () { return FM.drawTool.mode === 'vector'; },
      get: function () {
        var t = FM.drawTool;
        if (!t.cursor) setCursor(FM.scene.project.width / 2, FM.scene.project.height / 2);
        return t.cursor;
      },
      set: function (x, y) { setCursor(x, y); redraw(); updateBar(); },
    });
  }
  const TD3_COLOURS = ['#ffffff', '#000000', '#ff4b54', '#f2c14e', '#86b8dc', '#e2509a', '#93cc9b', '#c6a6f0', '#e9a07a', '#2f6e9e', '#bdb4a8', '#5b2333'];
  const TD3_W = { min: 1, max: 500, steps: 110, notch: 7, get tick() { const w = FM.drawTool.stroke; return this.notch / (w < 40 ? 1 : w < 100 ? 2 : 10); } };
  const widthAt = function (p) { return p <= 40 ? p : p <= 70 ? 40 + 2 * (p - 40) : 100 + 10 * (p - 70); };
  const stepOf = function (w) { return w <= 40 ? w : w <= 100 ? 40 + (w - 40) / 2 : 70 + (w - 100) / 10; };
  const tdStep = function (p) { return Math.max(1, Math.min(TD3_W.steps, p)); };
  const TD3_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const TD3_ICO = {
    brush: TD3_SVG + '<path d="M4.5 19.5 5.6 15 15.8 4.8a2.1 2.1 0 0 1 3 3L8.6 18z"/><path d="M13.8 6.8l3 3"/></svg>',
    erase: TD3_SVG + '<path d="M8.5 20.5H20"/><path d="M15.4 4.6 4.6 15.4a2 2 0 0 0 0 2.8l2.2 2.2a2 2 0 0 0 2.8 0L20.4 9.6a2 2 0 0 0 0-2.8l-2.2-2.2a2 2 0 0 0-2.8 0z"/><path d="m10 10 4.5 4.5"/></svg>',
    plus: TD3_SVG + '<path d="M12 5.5v13M5.5 12h13"/></svg>',
  };
  let td3 = null;
  function td3On() { return document.body.classList.contains('n-td3'); }
  function td3Arm(mode) {
    const on = mode === 'freehand' && !!(FM._fullLook && FM._fullLook());
    document.body.classList.toggle('n-td3', on);
    document.body.classList.remove('n-td3-side');
    if (on) td3Build();
    if (mode === 'freehand' && document.documentElement.getAttribute('data-ui')) td3Watch();
    if (on) requestAnimationFrame(function () { requestAnimationFrame(function () { if (FM.drawTool.active && td3On()) td3Place(); }); });
  }
  let td3Obs = null;
  function td3Watch() {
    if (td3Obs || typeof MutationObserver !== 'function') return;
    td3Obs = new MutationObserver(function () { if (FM.drawTool.active && FM.drawTool.mode === 'freehand') td3Place(); });
    td3Obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    td3Obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
  }
  function td3Build() {
    if (td3 || !bar) return;
    const mk = function (tag, cls, html) { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; e.hidden = true; bar.appendChild(e); return e; };
    td3 = {};
    td3.title = mk('div', 'n-td-t', '<b>Sketching</b><span class="n-td-n"></span>');
    td3.b1 = mk('i', 'n-td-b1');
    td3.tool = mk('span', 'n-td-l n-td-tool', 'Tool');
    td3.seg = mk('div', 'n-td-seg', '<button type="button" class="n-td-brush" role="radio">' + TD3_ICO.brush + '<span>Brush</span></button>' +
      '<button type="button" class="n-td-erase" role="radio">' + TD3_ICO.erase + '<span>Erase</span></button>');
    td3.seg.setAttribute('role', 'radiogroup'); td3.seg.setAttribute('aria-label', 'Brush or eraser');
    td3.b2 = mk('i', 'n-td-b2');
    td3.wh = mk('div', 'n-td-wh', '<span class="n-td-l">Width</span><span class="n-td-dot" aria-hidden="true"><i></i></span>' +
      '<label class="n-td-vv"><input class="n-td-in" type="text" inputmode="numeric" maxlength="3" aria-label="Type Width"><span class="n-td-u">px</span></label>');
    td3.vr = mk('div', 'n-td-vr', '<div class="n-td-tape"></div><i class="n-td-ndl"></i>');
    td3.vr.setAttribute('role', 'slider'); td3.vr.tabIndex = 0; td3.vr.setAttribute('aria-label', 'Width');
    td3.vr.setAttribute('aria-valuemin', String(TD3_W.min)); td3.vr.setAttribute('aria-valuemax', String(TD3_W.max));
    td3.cl = mk('span', 'n-td-l n-td-cl', 'Colour');
    td3.sw = mk('div', 'n-td-sws', '<label class="n-td-any" aria-label="Pick any colour"><input type="color" value="#ffffff">' + TD3_ICO.plus + '</label>' +
      TD3_COLOURS.map(function (c) { return '<button type="button" class="n-td-sw" data-c="' + c + '" style="background:' + c + '" aria-label="Colour ' + c.toUpperCase() + '"></button>'; }).join(''));
    td3.b3 = mk('i', 'n-td-b3');
    td3.seg.addEventListener('click', function (e) {
      const b = e.target.closest('button'); if (!b) return;
      const want = b.classList.contains('n-td-erase');
      if (!!FM.drawTool.erasing !== want) { const er = bar.querySelector('.db-erase'); if (er) er.click(); }
    });
    let rd = null, tape = 0;
    const roll = function (dx) {
      const was = tape; if (!FM.drawTool.active) return false;
      tape = Math.max(TD3_W.min, Math.min(TD3_W.max, tape - dx / TD3_W.tick)); td3Width(tape); return tape !== was;
    };
    const glide = FM._attachGlide(td3.vr, roll, null);
    const calm = function () { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); };
    td3.vr.addEventListener('pointerdown', function (e) {
      if (rd && td3.vr.hasPointerCapture && td3.vr.hasPointerCapture(rd.pid)) return;
      rd = { x: e.clientX, v: FM.drawTool.stroke, pid: e.pointerId }; tape = rd.v;
      rd.from = rd.x; rd.s = rd.at = stepOf(rd.v); showSize(true);
      try { td3.vr.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault(); e.stopPropagation();
    });
    td3.vr.addEventListener('pointermove', function (e) {
      if (!rd || e.pointerId !== rd.pid) return;
      const at = tdStep(rd.s - (e.clientX - rd.from) / TD3_W.notch); if (at !== rd.at) { rd.at = at; rd.v = widthAt(Math.round(at)); }
      rd.x = e.clientX; if (e.pointerType === 'mouse' && e.buttons === 0) showSize();
      if (e.pointerType === 'mouse' && e.buttons === 0) { rd = null; glide.cancelDrag(); return; }
      tape = Math.max(TD3_W.min, Math.min(TD3_W.max, rd.v - (e.clientX - rd.x) / TD3_W.tick)); td3Width(tape);
    });
    const rEnd = function (e) { if (rd && e.pointerId === rd.pid) { rd = null; try { td3.vr.releasePointerCapture(e.pointerId); } catch (_) {} if (calm()) glide.cancelDrag(); } };
    td3.vr.addEventListener('pointerup', rEnd); td3.vr.addEventListener('pointercancel', rEnd);
    ['pointerup', 'pointercancel'].forEach(function (k) { td3.vr.addEventListener(k, function () { if (!rd) showSize(); }); });
    td3.vr.addEventListener('wheel', function (e) {
      const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      e.preventDefault(); e.stopPropagation(); glide.stop();
      if (d) td3Width(widthAt(tdStep(Math.round(stepOf(FM.drawTool.stroke)) - Math.sign(d))));
    }, { passive: false });
    td3.vr.addEventListener('keydown', function (e) {
      const k = e.key, v = Math.round(stepOf(FM.drawTool.stroke));
      const go = (k === 'ArrowRight' || k === 'ArrowUp') ? v + 1 : (k === 'ArrowLeft' || k === 'ArrowDown') ? v - 1 : k === 'PageUp' ? v + 5 : k === 'PageDown' ? v - 5 : k === 'Home' ? 1 : k === 'End' ? TD3_W.steps : null;
      if (go == null) return; const to = widthAt(tdStep(go));
      e.preventDefault(); e.stopPropagation(); glide.stop(); td3Width(to);
    });
    const inp = td3.wh.querySelector('.n-td-in');
    if (FM.typeInBox) FM.typeInBox(inp, null);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); inp.value = String(Math.round(FM.drawTool.stroke)); inp.blur(); }
    });
    inp.addEventListener('change', function () { const n = parseInt(inp.value, 10); if (isFinite(n)) { glide.stop(); td3Width(n); } else td3Sync(); });
    td3.sw.addEventListener('click', function (e) { const b = e.target.closest('.n-td-sw'); if (b) td3Colour(b.getAttribute('data-c')); });
    const any = td3.sw.querySelector('.n-td-any input');
    any.addEventListener('input', function () { td3Colour(any.value); });
    window.addEventListener('resize', function () { if (FM.drawTool.active && td3On()) td3Place(); });
  }
  function td3Width(v) {
    if (v % 1) v = widthAt(Math.round(stepOf(v)));
    v = Math.max(TD3_W.min, Math.min(TD3_W.max, Math.round(v)));
    if (!isFinite(v)) return;
    FM.drawTool.stroke = v;
    barWidth(v);
    if (!sizeHeld) showSize();
    redraw(); td3Sync();
  }
  function barWidth(w) { const i = bar && bar.querySelector('.db-width input'); if (i) { i.value = String(Math.round(stepOf(w))); i.setAttribute('aria-valuetext', Math.round(w) + ' px'); } }
  function td3Colour(c) {
    if (!/^#[0-9a-f]{6}$/i.test(String(c))) return;
    FM.drawTool.color = String(c).toLowerCase();
    picked = { c: FM.drawTool.color, under: defaultCol() };
    const well = bar && bar.querySelector('.db-color input'); if (well) well.value = FM.drawTool.color;
    redraw(); td3Sync();
  }
  function td3Typing(e) { return !!(e && e.target && e.target.classList && e.target.classList.contains('n-td-in')); }
  function td3Sync() {
    if (!td3 || !bar || !td3On()) return;
    const hint = bar.querySelector('.db-hint');
    td3.title.querySelector('.n-td-n').textContent = hint ? hint.textContent : '';
    const cx = bar.querySelector('.db-cancel'); if (cx) cx.removeAttribute('title');
    const er = !!FM.drawTool.erasing;
    [['.n-td-brush', !er], ['.n-td-erase', er]].forEach(function (p) {
      const b = td3.seg.querySelector(p[0]); b.classList.toggle('on', p[1]); b.setAttribute('aria-checked', p[1] ? 'true' : 'false');
    });
    const v = Math.max(TD3_W.min, Math.min(TD3_W.max, Math.round(FM.drawTool.stroke || TD3_W.min)));
    const inp = td3.wh.querySelector('.n-td-in');
    if (document.activeElement !== inp) inp.value = String(v);
    const dot = td3.wh.querySelector('.n-td-dot > i'), ds = Math.min(16, Math.max(2, v)) + 'px';
    dot.style.width = ds; dot.style.height = ds;
    td3.vr.style.setProperty('--n-v', String(Math.round((stepOf(v) - 1) * 100) / 100));
    td3.vr.setAttribute('aria-valuenow', String(v));
    const c = String(FM.drawTool.color || '').toLowerCase(), known = TD3_COLOURS.indexOf(c) >= 0;
    td3.sw.querySelectorAll('.n-td-sw').forEach(function (b) {
      const on = b.getAttribute('data-c') === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const any = td3.sw.querySelector('.n-td-any'), custom = !known && /^#[0-9a-f]{6}$/.test(c);
    any.classList.toggle('on', custom);
    any.style.background = custom ? c : '';
    any.style.color = custom ? (td3Light(c) ? '#14110d' : '#ffffff') : '';
    if (custom) any.querySelector('input').value = c;
    td3Place();
  }
  function td3Light(c) { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150; }
  function td3Place() {
    if (!bar || !FM.drawTool.active || FM.drawTool.mode !== 'freehand') return;
    if (!(FM._fullLook && FM._fullLook())) {
      if (td3On() || document.body.classList.contains('n-td3-side') || document.body.style.getPropertyValue('--n-td-h')) {
        document.body.classList.remove('n-td3', 'n-td3-side');
        document.body.style.removeProperty('--n-td-h');
        if (FM.resizeCanvas) FM.resizeCanvas();
      }
      return;
    }
    if (!td3On()) {
      document.body.classList.add('n-td3');
      td3Build();
      if (FM.resizeCanvas) FM.resizeCanvas();
      updateBar();
      return;
    }
    if (bar.classList.contains('hidden')) return;
    const desk = !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches);
    if (!desk) {
      const h = bar.offsetHeight;
      if (h && document.body.style.getPropertyValue('--n-td-h') !== h + 'px') {
        document.body.style.setProperty('--n-td-h', h + 'px');
        if (FM.resizeCanvas) FM.resizeCanvas();
        syncOverlay(); redraw();
      }
      return;
    }
    if (document.body.classList.contains('n-td3-side')) return;
    const cv = preview(), cardW = bar.offsetWidth, cardRight = bar.offsetLeft + cardW;
    if (!cv || !cardW) return;
    if (cv.getBoundingClientRect().left < cardRight + 8) {
      document.body.classList.add('n-td3-side');
      if (FM.resizeCanvas) FM.resizeCanvas();
      syncOverlay(); redraw();
    }
  }
  FM.drawTool._td3 = function () { return td3; };
  FM.PAD_MARK = '<svg class="pad-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/><path d="M9.5 6.5 12 4l2.5 2.5"/><path d="M9.5 17.5 12 20l2.5-2.5"/><path d="M6.5 9.5 4 12l2.5 2.5"/><path d="M17.5 9.5 20 12l-2.5 2.5"/></svg>';
  FM.nudgePad = function (el, opts) {
    if (!el || !opts) return;
    var pd = null;
    function otherNudgeFinger(e) {
      return !!(pd && pd.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== pd.pid && el.hasPointerCapture && el.hasPointerCapture(pd.pid));
    }
    el.addEventListener('pointerdown', function (e) {
      if (otherNudgeFinger(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if (opts.enabled && !opts.enabled()) return;
      var at = opts.get(); if (!at) return;
      pd = { x: e.clientX, y: e.clientY, cx: at[0], cy: at[1], pid: e.pointerId, ptype: e.pointerType };
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault(); e.stopPropagation();
    });
    el.addEventListener('pointermove', function (e) {
      if (!pd || otherNudgeFinger(e)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { pd = null; return; }
      var sens = (FM.scene.project.width || 1080) / 640;
      opts.set(pd.cx + (e.clientX - pd.x) * sens, pd.cy + (e.clientY - pd.y) * sens);
      e.preventDefault();
    });
    function end(e) { if (!pd || otherNudgeFinger(e)) return; pd = null; try { el.releasePointerCapture(e.pointerId); } catch (_) {} if (opts.end) opts.end(); }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  FM.drawTool.finish = finish;
  FM.drawTool._commit = commitStroke;
  FM.drawTool._stop = stop;
  FM._drawCommitStroke = commitStroke;
  FM.startDraw = function (mode, opts) {
    if (!overlay) FM.drawTools && FM.drawTools.init();
    if (!overlay) return;
    if (document.body.classList.contains('n-aic-left') && FM.aiChat) FM.aiChat.hide();
    if (FM.fxSheetOpen && FM.fxSheetOpen() && FM.fxSheetExit) FM.fxSheetExit();
    FM.drawTool.active = true; FM.drawTool.mode = mode; FM.drawTool.points = []; drawing = false; erasing = false; FM.drawTool.erasing = false;
    FM.drawTool.snapX = FM.drawTool.snapY = null;
    var prefCol = defaultCol(); if (picked && picked.under !== prefCol) picked = null;
    FM.drawTool.color = picked ? picked.c : /^#[0-9a-f]{6}$/i.test(prefCol) ? prefCol.toLowerCase() : '#ffffff';
    if (bar) { var swEl = bar.querySelector('.db-color input'); if (swEl) swEl.value = FM.drawTool.color; }
    sessionLayerId = null; sessionSubs = []; histPast = []; histFuture = [];
    if (opts && opts.layerId) {
      var adopt = FM.layerById(FM.scene, opts.layerId);
      if (adopt && adopt.type === 'shape' && adopt.shape === 'path' && !adopt.closed) {
        var norm = FM.evalShapeSubs ? FM.evalShapeSubs(adopt, FM.time || 0) : (adopt.subs || (adopt.points ? [adopt.points] : []));
        var evAt = function (v) { return FM.evalProp ? FM.evalProp(v, FM.time || 0) : v; };
        var bw = adopt.shapeW || 1, bh = adopt.shapeH || 1;
        var sp = FM.pathLayerSpace ? FM.pathLayerSpace(adopt) : null;
        var ev = function (v) { return evAt(v) || 0; };
        var ox = ev(adopt.transform && adopt.transform.x) - bw / 2;
        var oy = ev(adopt.transform && adopt.transform.y) - bh / 2;
        var toF = sp ? sp.toFrame : function (B) { return [ox + B[0], oy + B[1]]; };
        sessionSubs = norm.map(function (sub) {
          return sub.map(function (q) {
            var f = toF([q[0] * bw, q[1] * bh]);
            return q.length > 2 ? [f[0], f[1], q[2]] : [f[0], f[1]];
          });
        });
        var ownBrushes = Array.isArray(adopt.subStyles) ? adopt.subStyles : null;
        if (ownBrushes) sessionSubs.forEach(function (sub, i) { var b = ownBrushes[i]; if (b && typeof b === 'object') brushOf.set(sub, { c: b.c, w: b.w }); });
        if (sessionSubs.length) {
          sessionLayerId = adopt.id;
          strokes.length = 0; strokes.push(adopt.id);
          var ownCol = evAt(adopt.fill);
          if (typeof ownCol === 'string' && ownCol) FM.drawTool.color = ownCol;
          var ownW = adopt.stroke ? evAt(adopt.stroke.width) : null;
          if (ownW) FM.drawTool.stroke = ownW * ((sp && sp.unit) || 1);
          if (bar) {
            var swIn = bar.querySelector('.db-color input');
            if (swIn && /^#[0-9a-f]{6}$/i.test(String(FM.drawTool.color))) swIn.value = String(FM.drawTool.color).toLowerCase();
            barWidth(FM.drawTool.stroke);
          }
        }
      }
    }
    FM.drawTool.cursor = mode === 'vector' ? [FM.scene.project.width / 2, FM.scene.project.height / 2] : null;
    if (FM.selectLayer) FM.selectLayer(null);
    td3Arm(mode);
    document.body.classList.add('drawing');
    document.body.classList.toggle('draw-vector', mode === 'vector');
    if (FM.resizeCanvas) FM.resizeCanvas();
    syncOverlay();
    overlay.style.display = 'block';
    redraw();
    bar.classList.remove('hidden');
    bar.querySelector('.db-width').style.display = mode === 'freehand' ? '' : 'none';
    updateBar();
    if (FM.toast && !(FM._fullLook && FM._fullLook())) FM.toast(mode === 'freehand' ? 'Sketching: draw on the canvas' : 'Custom shape: tap the canvas, or nudge with the pad and + Add point', 2800);
  };

  FM.drawTools = {
    layerId: function () { return sessionLayerId; },
    stop: function () { stop(); },
    init: function () {
      if (overlay) return;
      var w = wrap(); if (!w) return;
      overlay = document.createElement('canvas');
      overlay.id = 'draw-overlay'; overlay.style.display = 'none';
      w.appendChild(overlay);
      buildBar();
      var c = preview();
      c.addEventListener('pointerdown', onDown, true);
      overlay.addEventListener('pointerdown', onDown, true);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('wheel', function (e) {
        if (!FM.drawTool.active || !FM.viewport) return;
        if (!overlay || overlay.style.display === 'none') return;
        if (td3On() && e.target && e.target.closest && e.target.closest('#draw-bar')) return;
        e.preventDefault();
        var c2 = preview();
        if (!c2) return;
        var v = FM.viewport;
        if (e.ctrlKey || e.metaKey) {
          var u = drawOriginScreen(), s0 = v.scale, s1 = Math.max(0.2, Math.min(8, s0 * FM.wheelZoomFactor(e, 1.08)));
          v.x = e.clientX - u.x - (s1 / s0) * (e.clientX - u.x - v.x);
          v.y = e.clientY - u.y - (s1 / s0) * (e.clientY - u.y - v.y);
          v.scale = s1;
        } else {
          v.x += e.shiftKey ? -e.deltaY : -e.deltaX;
          v.y += e.shiftKey ? 0 : -e.deltaY;
        }
        v.apply();
        keepCanvasOnScreen(c2);
        syncOverlay(); redraw();
      }, { passive: false });
      window.addEventListener('resize', function () { if (FM.drawTool.active) syncOverlay(), redraw(); });
      FM.drawTool.sync = function () { if (FM.drawTool.active) { syncOverlay(); redraw(); } };
      window.addEventListener('keydown', function (e) {
        if (!FM.drawTool.active) return;
        if (td3Typing(e)) return;
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); }
        else if ((e.metaKey || e.ctrlKey) && !e.altKey && (/^[zZyY]$/.test(e.key) ||
            (FM._otherScriptLetter && (FM._otherScriptLetter(e) === 'z' || FM._otherScriptLetter(e) === 'y')))) {
          var t = e.target;
          var typing = t && (t.tagName === 'TEXTAREA' || t.isContentEditable ||
            (t.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button|submit)$/i.test(t.type || '')));
          if (typing) return;
          e.preventDefault(); e.stopPropagation();
          if (e.key === 'y' || e.key === 'Y' || (FM._otherScriptLetter && FM._otherScriptLetter(e) === 'y') || e.shiftKey) redoStep(); else undoStep();
        }
      }, true);
    },
  };
})(window.FM);
