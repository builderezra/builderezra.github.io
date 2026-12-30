window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const HIT = 24, NEAR = 14, EDGE = 16, SLOP = 4;
  let on = null, kind = '', cv = null, raf = 0, drag = null, seen = '';
  const fingers = new Map(), pic = () => document.getElementById('preview');
  const KINDS = {}, what = () => KINDS[kind], lay = () => (on && FM.scene ? FM.layerById(FM.scene, on) : null);
  const now = () => { const l = lay(); return l && !FM.playing && FM.time >= l.start - 1e-6 && FM.time <= l.start + l.duration + 1e-6 ? what().now(l) : null; };
  const made = l => (l.masks || []).filter(m => m && m.own === 1)[0];
  const at = p => { const q = FM.maskToFrame(lay(), p), o = FM.projectToOverlay(pic(), q[0], q[1]); return [o.x, o.y]; };
  const own = e => { const q = FM.eventToProject(e); return FM.frameToMask(lay(), [q.x, q.y]); };
  function grip(s) {
    const p = at(FM.masks.shapeGrip(Object.assign({ a: made(lay()).shape.a }, s))), c = at([s.x, s.y]), b = cv.getBoundingClientRect(), W = b.width || 1, H = b.height || 1, lim = (v, n) => Math.max(EDGE, Math.min(n - EDGE, v));
    let t = 1;
    [[p[0], c[0], W], [p[1], c[1], H]].forEach(x => { const d = x[0] - x[1], to = lim(x[0], x[2]); if (to !== x[0] && Math.abs(d) > 1e-6) t = Math.min(t, Math.max(0, (to - x[1]) / d)); });
    return [lim(c[0] + (p[0] - c[0]) * t, W), lim(c[1] + (p[1] - c[1]) * t, H)];
  }
  const ink = () => { const c = getComputedStyle(document.documentElement); return (c.getPropertyValue('--n-accent') || c.getPropertyValue('--accent') || '').trim() || '#29d9bb'; };
  const line = m => (Array.isArray(m.path) ? m.path : FM.evalMaskPath(m, FM.time)) || [];
  function trace(g) { const m = made(lay()), p = line(m); g.beginPath(); if (p.length > 1) FM.buildSubPath(g, p, m.closed !== false, at); }
  function drawMask(g, s) {
    g.lineJoin = 'round'; trace(g); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke();
    if (!s.k) return;
    const h = grip(s), dot = (rad, fill) => { g.beginPath(); g.arc(h[0], h[1], rad, 0, 6.2832); g.fillStyle = fill; g.fill(); };
    dot(10.5, 'rgba(0,0,0,.4)'); dot(9.5, '#ffffff'); dot(4, ink());
  }
  function draw() {
    const P = pic(); if (!cv || !P) return;
    const r = FM.placeOverlayOnCanvas(cv, P), dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr)), s = now();
    const key = s ? [W, H, what().text(s), at([0, 0]).join(), at([1, 0]).join(), at([0, 1]).join(), !!drag].join('|') : W + '|' + H; if (key === seen) return; seen = key;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    cv.style.pointerEvents = s && what().live(s) ? 'auto' : 'none';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height); if (s) what().draw(g, s);
  }
  const spot = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function part(p, s) {
    const h = grip(s), c = at([s.x, s.y]), P = made(lay()).path.map(at);
    if (Math.hypot(p[0] - h[0], p[1] - h[1]) <= HIT) return 'size';
    let hit = Math.hypot(p[0] - c[0], p[1] - c[1]) <= HIT, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const u = P[j], v = P[i], dx = v[0] - u[0], dy = v[1] - u[1], t = Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(p[0] - u[0] - dx * t, p[1] - u[1] - dy * t) <= NEAR) hit = true;
      if ((u[1] > p[1]) !== (v[1] > p[1]) && p[0] < dx * (p[1] - u[1]) / dy + u[0]) inside = !inside;
    }
    return hit || inside ? 'move' : '';
  }
  const list = () => Array.from(fingers.values()), mid = a => [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], gap = a => Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]), turn = a => Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]) * 180 / Math.PI;
  const span = d => ((d + 180) % 360 + 360) % 360 - 180;
  const base = how => { drag.s = now() || drag.s; drag.part = how; drag.from = list().map(p => p.slice()); drag.turns = false; };
  function down(e) {
    const s = now(); if (!s || !what().live(s) || (e.button || 0) > 0) return;
    e.preventDefault(); e.stopPropagation(); if (fingers.size > 1) return;
    if (!drag) { const S = FM.spine, ro = S.roReason && S.roReason(); if (ro) { S.explain(ro, on); return; } drag = { id: on, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', moved: false, last: null }; }
    const how = fingers.size ? 'both' : what().part(spot(e), s); fingers.set(e.pointerId, own(e)); base(how);
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function move(e) {
    if (!drag || !fingers.has(e.pointerId)) { if (cv && !drag && e.target === cv && e.pointerType === 'mouse') { const s = now(), w = s && what().live(s) ? what().part(spot(e), s) : ''; cv.style.cursor = s && what().cursor ? what().cursor(w, s) : w === 'size' ? 'nwse-resize' : w ? 'move' : ''; } return; }
    e.preventDefault(); fingers.set(e.pointerId, own(e));
    if (!drag.moved && fingers.size < 2 && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < SLOP) return;
    drag.moved = true; const l = lay(), sp = l && FM.maskSpace(l, FM.time), to = sp ? what().to(drag.s, drag.part, drag.from, list(), sp) : null; if (!to) return;
    drag.last = to; FM.simpleTools.marksTry(on, drag.last, kind);
  }
  KINDS.mask = { now: l => FM.spine.maskOf(l), live: s => !!s.k, text: () => JSON.stringify(line(made(lay()))), draw: drawMask, part: part, to(s, how, a, p, sp) {
    const to = { x: s.x, y: s.y, z: s.z, r: s.r };
    if (how === 'both' && p.length > 1) {
      const m0 = mid(a), m1 = mid(p); to.x += m1[0] - m0[0]; to.y += m1[1] - m0[1];
      if (gap(a) > 1e-4) to.z *= gap(p) / gap(a);
      const d = span(turn(p) - turn(a)); if (drag.turns || Math.abs(d) > 4) { drag.turns = true; to.r += d; }
    } else if (how === 'move') { to.x += p[0][0] - a[0][0]; to.y += p[0][1] - a[0][1]; }
    else if (how === 'size') {
      const c = [s.x, s.y], d0 = gap([c, a[0]]), d = span(turn([c, p[0]]) - turn([c, a[0]]));
      if (s.k !== 'split' && d0 > 1e-4) to.z *= gap([c, p[0]]) / d0;
      if (s.k === 'split' || (drag.mouse && s.k !== 'circle' && (drag.turns || Math.abs(d) > 8))) { drag.turns = true; to.r += d; }
    } else return null;
    if (drag.turns) { const q = Math.round(to.r / 45) * 45; if (Math.abs(to.r - q) < 2.5) to.r = q; }
    to.x = Math.max(-sp.w / 2, Math.min(sp.w / 2, to.x)); to.y = Math.max(-sp.h / 2, Math.min(sp.h / 2, to.y));
    const c = FM.masks.cleanShape(Object.assign({ k: s.k }, to)); return { x: c.x, y: c.y, z: c.z, r: c.r };
  } };
  function up(e) {
    if (!drag || !fingers.has(e.pointerId)) return; fingers.delete(e.pointerId);
    if (fingers.size) { base('move'); return; }
    const d = drag, l = lay(), sp = !d.moved && !d.part && what().tap && l ? FM.maskSpace(l, FM.time) : null, to = sp ? what().tap(d.from[0], d.s, sp) : d.last; drag = null; seen = ''; if (to && d.id === on) FM.simpleTools.marksLand(on, to, kind);
  }
  function tick() {
    raf = 0; if (!on) return;
    if (!lay() || !FM.simpleTools || FM.simpleTools.marksFor(kind) !== on) { FM.simpleMarks.hide(); return; }
    if (drag && !now()) FM.simpleMarks.cancel();
    draw(); raf = requestAnimationFrame(tick);
  }
  const RING = 23.5, GRAB = 34;
  const lampAt = s => {
    const sp = FM.maskSpace(lay(), FM.time), p = at(sp ? [(s.x / 100 - 0.5) * sp.w, (s.y / 100 - 0.5) * sp.h] : [0, 0]), b = cv.getBoundingClientRect(), lim = (v, n) => Math.max(EDGE, Math.min((n || 1) - EDGE, v));
    return [lim(p[0], b.width), lim(p[1], b.height)];
  };
  KINDS.light = {
    now: l => FM.spine.lightOf(l), live: () => true, text: s => s.x + ',' + s.y, middle: lampAt,
    draw(g, s) {
      const p = lampAt(s), round = (r, stroke, width, fill) => { g.beginPath(); g.arc(p[0], p[1], r, 0, 6.2832); if (fill) { g.fillStyle = fill; g.fill(); } else { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); } };
      round(RING, 'rgba(0,0,0,.4)', 3.5); round(RING, '#ffffff', 1.5); round(8.5, '', 0, 'rgba(0,0,0,.4)'); round(7.5, '', 0, '#ffffff'); round(3.5, '', 0, ink());
    },
    part: (p, s) => { const c = lampAt(s); return Math.hypot(p[0] - c[0], p[1] - c[1]) <= GRAB ? 'move' : ''; },
    to(s, how, a, p, sp) {
      const two = how === 'both' && p.length > 1; if (!two && how !== 'move') return null;
      const m0 = two ? mid(a) : a[0], m1 = two ? mid(p) : p[0], go = (v, d, n) => Math.round(Math.max(0, Math.min(100, v + d / n * 100)) * 10) / 10, to = { x: go(s.x, m1[0] - m0[0], sp.w), y: go(s.y, m1[1] - m0[1], sp.h), size: s.size };
      if (two && gap(a) > 1e-4) { const f = FM.lightReach, z = f(s.size) * gap(p) / gap(a); to.size = Math.round(Math.max(0, Math.min(100, (z - f(0)) / (f(100) - f(0)) * 100))); }
      return to;
    }
  };
  const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]], LEAST = 0.02, corner = (b, i) => at([b.x + CORNERS[i][0] * b.w, b.y + CORNERS[i][1] * b.h]);
  const boxed = (b, sp) => { const w = Math.max(LEAST, Math.min(sp.w / 2, b.w)), h = Math.max(LEAST, Math.min(sp.h / 2, b.h)); return { box: { x: Math.max(w - sp.w / 2, Math.min(sp.w / 2 - w, b.x)), y: Math.max(h - sp.h / 2, Math.min(sp.h / 2 - h, b.y)), w: w, h: h } }; };
  KINDS.follow = {
    now: l => FM.simpleTools.followNow(l), live: () => true, text: s => JSON.stringify(s), middle: s => at([s.box.x, s.box.y]), points: s => CORNERS.map((c, i) => corner(s.box, i)),
    draw(g, s) {
      const q = this.points(s), r = s.run ? Math.min(11, Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 3, Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / 3) : 0;
      g.beginPath(); g.moveTo((q[3][0] + q[0][0]) / 2, (q[3][1] + q[0][1]) / 2); q.forEach((p, i) => { const n = q[(i + 1) % 4]; g.arcTo(p[0], p[1], n[0], n[1], r); }); g.closePath();
      g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.stroke(); if (s.run) return;
      q.forEach(p => { [[11.5, 'rgba(0,0,0,.35)'], [10.5, '#ffffff'], [7.5, ink()]].forEach(d => { g.beginPath(); g.arc(p[0], p[1], d[0], 0, 6.2832); g.fillStyle = d[1]; g.fill(); }); });
    },
    part(p, s) {
      if (s.run) return '';
      const q = this.points(s), far = c => Math.hypot(p[0] - c[0], p[1] - c[1]), i = [0, 1, 2, 3].sort((a, b) => far(q[a]) - far(q[b]))[0]; if (far(q[i]) <= HIT && far(q[i]) < far(at([s.box.x, s.box.y]))) return 'corner' + i;
      const turn = k => { const a = q[k], b = q[(k + 1) % 4]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }, v = [0, 1, 2, 3].map(turn); return v.every(n => n >= 0) || v.every(n => n <= 0) ? 'move' : '';
    },
    cursor(w, s) { if (w.indexOf('corner')) return w ? 'move' : s.run ? '' : 'crosshair'; const c = corner(s.box, +w[6]), m = at([s.box.x, s.box.y]); return (c[0] - m[0]) * (c[1] - m[1]) > 0 ? 'nwse-resize' : 'nesw-resize'; },
    to(s, how, a, p, sp) {
      const b = s.box; if (s.run) return null;
      if (how === 'both' && p.length > 1) { const m0 = mid(a), m1 = mid(p), z = gap(a) > 1e-4 ? gap(p) / gap(a) : 1; return boxed({ x: b.x + m1[0] - m0[0], y: b.y + m1[1] - m0[1], w: b.w * z, h: b.h * z }, sp); }
      const dx = p[0][0] - a[0][0], dy = p[0][1] - a[0][1]; if (how === 'move') return boxed({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }, sp);
      if (how.indexOf('corner')) return null;
      const c = CORNERS[+how[6]], side = (m, half, k, d, n) => { const fix = m - k * half, w = Math.max(LEAST, Math.min(n / 2 - k * fix, 2 * half + k * d) / 2); return [fix + k * w, w]; }, x = side(b.x, b.w, c[0], dx, sp.w), y = side(b.y, b.h, c[1], dy, sp.h);
      return boxed({ x: x[0], y: y[0], w: x[1], h: y[1] }, sp);
    },
    tap: (p, s, sp) => (s.run ? null : boxed({ x: p[0], y: p[1], w: s.box.w, h: s.box.h }, sp))
  };
  FM.simpleMarks = {
    id: () => on, isHeld: () => !!drag,
    cancel(pred) { if (!drag || (typeof pred === 'function' && !pred(drag.id))) return false; drag = null; fingers.clear(); seen = ''; if (FM.simpleTools) FM.simpleTools.marksTry(null, null, kind); return true; },
    show(id, k) {
      if (id === on && k === kind && cv && cv.isConnected) { if (drag && !drag.last) base(drag.part); seen = ''; draw(); return; }
      this.hide(); const wrap = document.getElementById('canvas-wrap'); if (!id || !KINDS[k] || !wrap || !pic()) return;
      on = id; kind = k; cv = document.createElement('canvas'); cv.id = 'sm-marks'; cv.setAttribute('aria-hidden', 'true'); wrap.appendChild(cv);
      cv.addEventListener('pointerdown', down); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      draw(); raf = requestAnimationFrame(tick);
    },
    hide() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      this.cancel(); fingers.clear(); on = null; seen = '';
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true);
      if (cv) cv.remove(); cv = null;
    },
    _at() { const s = now(); if (!cv || !s) return null; draw(); const b = cv.getBoundingClientRect(), out = p => ({ x: b.left + p[0], y: b.top + p[1] }); const w = what(); return { middle: out(w.middle ? w.middle(s) : at([s.x, s.y])), grip: w.middle || !s.k ? null : out(grip(s)), points: w.points ? w.points(s).map(out) : null, el: cv }; }
  };
})(window.FM);
