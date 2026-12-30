window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  let overlay = null, bar = null, raf = 0;
  let rect = null;
  let rect0 = null;
  let MW = 0, MH = 0;
  let drag = null;
  const preview = () => document.getElementById('preview');
  function layer() { return active ? FM.scene.layers.find(l => l.id === active.layerId) : null; }
  function media() { const l = layer(); return l && FM.media ? FM.media.get(l.id) : null; }
  function toCanvas(l, u, v) { return FM.layerUVToCanvas(l, u, v, MW || 1, MH || 1); }
  function toLocal(l, cx, cy) { return FM.layerCanvasToUV(l, cx, cy, MW || 1, MH || 1); }
  function dispScale() { return FM.previewDispScale ? FM.previewDispScale() : 1; }
  function evtToCanvas(e) { return FM.eventToProject(e); }
  function srcDisp(sx, sy) { const l = layer(); const q = toCanvas(l, sx / MW, sy / MH); return FM.projectToOverlay(preview(), q.x, q.y); }
  function evtSrc(e) { const l = layer(), p = evtToCanvas(e), loc = toLocal(l, p.x, p.y); return { x: loc.u * MW, y: loc.v * MH }; }

  const HANDLES = [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]];
  function handleSrc(id) { const h = HANDLES.find(x => x[0] === id); return { x: rect.x + h[1] * rect.w, y: rect.y + h[2] * rect.h }; }

  function draw() {
    const l = layer(), cv = preview();
    if (!l || !overlay || !cv) { FM.cropTool.stop(); return; }
    const r = FM.placeOverlayOnCanvas(overlay, cv);
    const dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const c = {
      nw: srcDisp(rect.x, rect.y), ne: srcDisp(rect.x + rect.w, rect.y),
      se: srcDisp(rect.x + rect.w, rect.y + rect.h), sw: srcDisp(rect.x, rect.y + rect.h),
    };
    if (tc2 && tc2Marks(g, r, c)) { tc2Size(); return; }
    g.fillStyle = 'rgba(6,9,14,.62)'; g.fillRect(0, 0, r.width, r.height);
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    g.beginPath(); g.moveTo(c.nw.x, c.nw.y); g.lineTo(c.ne.x, c.ne.y); g.lineTo(c.se.x, c.se.y); g.lineTo(c.sw.x, c.sw.y); g.closePath(); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const a = srcDisp(rect.x + rect.w * i / 3, rect.y), b = srcDisp(rect.x + rect.w * i / 3, rect.y + rect.h);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      const d = srcDisp(rect.x, rect.y + rect.h * i / 3), e = srcDisp(rect.x + rect.w, rect.y + rect.h * i / 3);
      g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(e.x, e.y); g.stroke();
    }
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(c.nw.x, c.nw.y); g.lineTo(c.ne.x, c.ne.y); g.lineTo(c.se.x, c.se.y); g.lineTo(c.sw.x, c.sw.y); g.closePath(); g.stroke();
    g.fillStyle = '#fff';
    HANDLES.forEach(h => { const p = srcDisp(rect.x + h[1] * rect.w, rect.y + h[2] * rect.h); const rr = (h[0].length === 2) ? 6 : 5; g.beginPath(); g.arc(p.x, p.y, rr, 0, 6.2832); g.fill(); });
    tc2Size();
  }
  function redraw() { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

  function hitHandle(e) {
    const p = evtToCanvas(e), k = dispScale(), thr = 16;
    let best = null, bd = thr;
    HANDLES.forEach(h => { const s = handleSrc(h[0]), q = toCanvas(layer(), s.x / MW, s.y / MH); const d = Math.hypot(q.x * k - p.x * k, q.y * k - p.y * k); if (d < bd) { bd = d; best = h[0]; } });
    return best;
  }
  function insideRect(sp) { return sp.x >= rect.x && sp.x <= rect.x + rect.w && sp.y >= rect.y && sp.y <= rect.y + rect.h; }
  function isFull() { return rect.w >= MW - 1 && rect.h >= MH - 1; }
  const GRAB_SLOP = 6;
  function otherFinger(e) {
    return !!(drag && drag.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && overlay && overlay.hasPointerCapture && overlay.hasPointerCapture(drag.pid));
  }
  function onDown(e) {
    if (!active) return;
    e.preventDefault(); e.stopPropagation();
    if (otherFinger(e)) return;
    const id = hitHandle(e), sp = evtSrc(e);
    const grab = { sx: e.clientX, sy: e.clientY, slop: e.pointerType === 'mouse' ? 0 : GRAB_SLOP, moved: false,
                   startSp: sp, startRect: Object.assign({}, rect), pid: e.pointerId, kind: e.pointerType };
    if (id) drag = Object.assign(grab, { mode: id });
    else if (!isFull() && insideRect(sp)) drag = Object.assign(grab, { mode: 'move' });
    else drag = Object.assign(grab, { mode: 'new', startSp: { x: clamp(sp.x, 0, MW), y: clamp(sp.y, 0, MH) } });
    try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function onMove(e) {
    if (!active || !drag) return;
    if (otherFinger(e)) return;
    e.preventDefault();
    if (!drag.moved && drag.slop && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < drag.slop) return;
    drag.moved = true;
    const raw = evtSrc(e), sp = { x: clamp(raw.x, 0, MW), y: clamp(raw.y, 0, MH) };
    const MIN = 16;
    if (drag.mode === 'move') {
      let nx = drag.startRect.x + (sp.x - drag.startSp.x), ny = drag.startRect.y + (sp.y - drag.startSp.y);
      rect.x = clamp(nx, 0, MW - rect.w); rect.y = clamp(ny, 0, MH - rect.h);
    } else if (drag.mode === 'new') {
      const s = drag.startSp;
      rect.w = Math.max(MIN, Math.abs(sp.x - s.x)); rect.h = Math.max(MIN, Math.abs(sp.y - s.y));
      rect.x = clamp(Math.min(s.x, sp.x), 0, MW - rect.w); rect.y = clamp(Math.min(s.y, sp.y), 0, MH - rect.h);
    } else {
      const R = drag.startRect, dx = raw.x - drag.startSp.x, dy = raw.y - drag.startSp.y;
      let l = R.x, t = R.y, rgt = R.x + R.w, bot = R.y + R.h;
      if (drag.mode.indexOf('w') >= 0) l = clamp(R.x + dx, 0, rgt - MIN);
      if (drag.mode.indexOf('e') >= 0) rgt = clamp(R.x + R.w + dx, l + MIN, MW);
      if (drag.mode.indexOf('n') >= 0) t = clamp(R.y + dy, 0, bot - MIN);
      if (drag.mode.indexOf('s') >= 0) bot = clamp(R.y + R.h + dy, t + MIN, MH);
      rect.x = l; rect.y = t; rect.w = rgt - l; rect.h = bot - t;
    }
    if (shape !== 'free') tc2Keep();
    redraw();
  }
  function onUp(e) { if (drag && !otherFinger(e)) { const was = { r: drag.startRect, s: shape }; drag = null; mark(was); try { overlay.releasePointerCapture(e.pointerId); } catch (_) {} } }
  let past = [], next = [];
  const here = () => ({ r: Object.assign({}, rect), s: shape });
  function tell() { if (FM.history && FM.history.refreshButtons) FM.history.refreshButtons(); }
  function mark(was) {
    if (was.s === shape && ['x', 'y', 'w', 'h'].every(k => Math.abs(was.r[k] - rect[k]) < 1e-6)) return;
    past.push(was); next = []; tell();
  }

  function commit() {
    const l = layer(); if (!l) return;
    l._cropEditing = false;
    const kept = FM.spine && FM.spine.followKeep ? FM.spine.followKeep() : null;
    if (!l.crop) l.crop = { x: 0, y: 0, w: MW, h: MH };
    const at = FM.time;
    [['x', clamp(rect.x, 0, MW)], ['y', clamp(rect.y, 0, MH)],
     ['w', clamp(rect.w, 1, MW)], ['h', clamp(rect.h, 1, MH)]]
      .forEach(pair => FM.setProp(l.crop, pair[0], Math.round(pair[1]), at));
    teardown(); if (kept) kept();
    FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Cropped');
  }
  function cancel() { const l = layer(); if (l) l._cropEditing = false; teardown(); FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.inspector) FM.inspector.refresh(); }
  function teardown() {
    active = null; drag = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    if (overlay && overlay.parentElement) overlay.parentElement.removeChild(overlay); overlay = null;
    if (bar && bar.parentElement) bar.parentElement.removeChild(bar); bar = null;
    document.body.classList.remove('cropping');
    document.body.classList.remove('n-tc2'); tc2 = null; shape = 'free';
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
    window.removeEventListener('resize', onResize);
    const wrap = document.getElementById('canvas-wrap'); if (wrap) wrap.removeEventListener('fm-viewport', onResize);
    tell();
  }
  function onResize() { if (active) redraw(); }
  const TC2_SHAPES = [['free', 'Free', 0, 18, 18], ['orig', 'Original', -1, 20, 16], ['1:1', '1:1', 1, 18, 18], ['4:5', '4:5', 4 / 5, 16, 20], ['9:16', '9:16', 9 / 16, 13, 22], ['16:9', '16:9', 16 / 9, 24, 14]];
  let shape = 'free';
  let tc2 = null;
  function tc2Ico(s) {
    const w = s[3], h = s[4], x = (26 - w) / 2, y = (24 - h) / 2;
    return '<svg viewBox="0 0 26 24" width="26" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2"' + (s[0] === 'free' ? ' stroke-dasharray="3 2.4"' : '') + '/>' +
      (s[0] === 'orig' ? '<circle cx="8.8" cy="9.2" r="1.7" fill="currentColor" stroke="none"/><path d="M3.6 17l5-4.4 3.6 3 4.4-4.6 5.8 5.4"/>' : '') + '</svg>';
  }
  function tc2Arm(l) {
    shape = 'free'; tc2 = null;
    const on = !!(FM._fullLook && FM._fullLook());
    document.body.classList.toggle('n-tc2', on);
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
    if (!on || !bar) return;
    const mk = function (tag, cls, html) { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; e.hidden = true; bar.appendChild(e); return e; };
    tc2 = {};
    tc2.title = mk('div', 'n-tc-t', '<b>Crop</b><span class="n-tc-n"></span>');
    tc2.title.querySelector('.n-tc-n').textContent = (l && l.name) || '';
    tc2.b1 = mk('i', 'n-tc-b1');
    tc2.l1 = mk('span', 'n-tc-l n-tc-l1', 'Shape');
    tc2.sh = mk('div', 'n-tc-sh', TC2_SHAPES.map(function (s) {
      return '<button type="button" role="radio" data-s="' + s[0] + '" aria-label="' + s[1] + '">' + tc2Ico(s) + '<span>' + s[1] + '</span></button>';
    }).join(''));
    tc2.sh.setAttribute('role', 'radiogroup'); tc2.sh.setAttribute('aria-label', 'Shape of the crop');
    tc2.b2 = mk('i', 'n-tc-b2');
    tc2.l2 = mk('span', 'n-tc-l n-tc-l2', 'Size');
    tc2.sz = mk('div', 'n-tc-sz', '<span class="n-tc-szp"></span><span class="n-tc-f"><b>W</b><span class="n-tc-w"></span></span><span class="n-tc-f"><b>H</b><span class="n-tc-h"></span></span>');
    tc2.b3 = mk('i', 'n-tc-b3');
    tc2.sh.addEventListener('click', function (e) { const b = e.target.closest('button[data-s]'); if (!b) return; const was = here(); shape = b.getAttribute('data-s'); tc2Fit(); mark(was); });
    bar.querySelector('.cb-reset').addEventListener('click', function () { shape = 'free'; tc2Sync(); });
    tc2Sync(); tc2Size(); tc2Place();
    if (!tc2Placed) { tc2Placed = true; window.addEventListener('resize', function () { if (active && tc2) tc2Place(); }); }
  }
  let tc2Placed = false;
  function tc2Place() {
    if (!tc2 || !bar) return;
    const st = document.getElementById('stage'), desk = !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches);
    if (desk || !st) { bar.style.removeProperty('--n-tc-max'); return; }
    bar.style.setProperty('--n-tc-max', Math.max(120, Math.round(window.innerHeight - st.getBoundingClientRect().bottom)) + 'px');
  }
  function tc2Ratio() {
    const s = TC2_SHAPES.filter(function (x) { return x[0] === shape; })[0];
    if (!s || !s[2]) return 0;
    if (s[2] < 0) return (MW || 1) / (MH || 1);
    const l = layer(); if (!l) return s[2];
    const o = toCanvas(l, 0, 0), ax = toCanvas(l, 1, 0), ay = toCanvas(l, 0, 1);
    const kx = Math.hypot(ax.x - o.x, ax.y - o.y) / (MW || 1), ky = Math.hypot(ay.x - o.x, ay.y - o.y) / (MH || 1);
    return (kx > 0 && ky > 0 && isFinite(kx / ky)) ? s[2] * ky / kx : s[2];
  }
  function tc2Fit() {
    const r = tc2Ratio();
    if (r) {
      const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      let w = MW, h = MW / r;
      if (h > MH) { h = MH; w = MH * r; }
      rect = { x: clamp(cx - w / 2, 0, MW - w), y: clamp(cy - h / 2, 0, MH - h), w: w, h: h };
    }
    redraw(); tc2Sync();
  }
  function tc2Keep() {
    const r = tc2Ratio();
    if (!r || !drag || drag.mode === 'move') return;
    const MIN = 16;
    if (drag.mode === 'new') {
      const s = drag.startSp, left = rect.x < s.x - 1e-6, up = rect.y < s.y - 1e-6;
      let w = Math.max(MIN, rect.w), h = Math.max(MIN, rect.h);
      if (w / h > r) w = h * r; else h = w / r;
      const mw = left ? s.x : MW - s.x, mh = up ? s.y : MH - s.y;
      if (w > mw) { w = mw; h = w / r; }
      if (h > mh) { h = mh; w = h * r; }
      const least = Math.min(MIN * Math.max(1, r), MW, MH * r);
      if (w < least) { w = least; h = w / r; }
      rect = { x: clamp(left ? s.x - w : s.x, 0, MW - w), y: clamp(up ? s.y - h : s.y, 0, MH - h), w: w, h: h };
      return;
    }
    const R = drag.startRect, m = drag.mode;
    const sx = m.indexOf('w') >= 0 ? -1 : (m.indexOf('e') >= 0 ? 1 : 0), sy = m.indexOf('n') >= 0 ? -1 : (m.indexOf('s') >= 0 ? 1 : 0);
    let w = rect.w, h = rect.h;
    if (sx && sy) { if (w / h > r) w = h * r; else h = w / r; }
    else if (sx) h = w / r;
    else w = h * r;
    const ax = sx < 0 ? R.x + R.w : (sx > 0 ? R.x : R.x + R.w / 2), ay = sy < 0 ? R.y + R.h : (sy > 0 ? R.y : R.y + R.h / 2);
    const room = function (a, side, max) { return side < 0 ? a : (side > 0 ? max - a : 2 * Math.min(a, max - a)); };
    const mw = room(ax, sx, MW), mh = room(ay, sy, MH);
    if (w > mw) { w = mw; h = w / r; }
    if (h > mh) { h = mh; w = h * r; }
    rect = { x: sx < 0 ? ax - w : (sx > 0 ? ax : ax - w / 2), y: sy < 0 ? ay - h : (sy > 0 ? ay : ay - h / 2), w: w, h: h };
  }
  function tc2Sync() {
    if (!tc2) return;
    tc2.sh.querySelectorAll('button[data-s]').forEach(function (b) {
      const on = b.getAttribute('data-s') === shape; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  function tc2Marks(g, r, c) {
    const light = document.documentElement.getAttribute('data-ui') === 'light';
    const quad = function () { g.beginPath(); g.moveTo(c.nw.x, c.nw.y); g.lineTo(c.ne.x, c.ne.y); g.lineTo(c.se.x, c.se.y); g.lineTo(c.sw.x, c.sw.y); g.closePath(); };
    g.save();
    g.fillStyle = light ? 'rgba(8,7,6,.58)' : 'rgba(8,7,6,.62)'; g.fillRect(0, 0, r.width, r.height);
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; quad(); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const a = srcDisp(rect.x + rect.w * i / 3, rect.y), b = srcDisp(rect.x + rect.w * i / 3, rect.y + rect.h);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      const d = srcDisp(rect.x, rect.y + rect.h * i / 3), e = srcDisp(rect.x + rect.w, rect.y + rect.h * i / 3);
      g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(e.x, e.y); g.stroke();
    }
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; quad(); g.stroke();
    const along = function (a, b, d) { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, k = Math.min(d, L / 2) / L; return { x: a.x + dx * k, y: a.y + dy * k }; };
    g.lineWidth = 3; g.lineCap = 'butt'; g.lineJoin = 'miter';
    [['nw', 'ne', 'sw'], ['ne', 'nw', 'se'], ['se', 'ne', 'sw'], ['sw', 'nw', 'se']].forEach(function (t) {
      const o = c[t[0]], a = along(o, c[t[1]], 18), b = along(o, c[t[2]], 18);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(o.x, o.y); g.lineTo(b.x, b.y); g.stroke();
    });
    [['nw', 'ne'], ['ne', 'se'], ['se', 'sw'], ['sw', 'nw']].forEach(function (t) {
      const a = c[t[0]], b = c[t[1]], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, u = along(m, b, 10), v = along(m, a, 10);
      g.beginPath(); g.moveTo(v.x, v.y); g.lineTo(u.x, u.y); g.stroke();
    });
    g.restore();
    return true;
  }
  function tc2Size() {
    if (!tc2 || !rect) return;
    const w = String(Math.round(rect.w)), h = String(Math.round(rect.h));
    tc2.sz.querySelector('.n-tc-szp').textContent = w + ' × ' + h + ' px';
    tc2.sz.querySelector('.n-tc-w').textContent = w;
    tc2.sz.querySelector('.n-tc-h').textContent = h;
  }

  FM.cropTool = {
    isActive() { return !!active; },
    changed() { return !!(active && rect && rect0) && ['x', 'y', 'w', 'h'].some(k => Math.abs(rect[k] - rect0[k]) > 1e-6); },
    layerId() { return active ? active.layerId : null; },
    start(layerId) {
      if (active) this.stop();
      const l = FM.scene.layers.find(x => x.id === layerId);
      const m = l && FM.media ? FM.media.get(l.id) : null;
      if (!l || !m || !m.width || !m.height) { if (FM.toast) FM.toast('Nothing to crop'); return; }
      if (FM.selectLayer) FM.selectLayer(l.id);
      MW = m.width; MH = m.height;
      const cur = FM.cropOf ? FM.cropOf(l, FM.time) : null;
      rect = (cur && !cur.full) ? { x: cur.x, y: cur.y, w: cur.w, h: cur.h } : { x: 0, y: 0, w: MW, h: MH };
      rect0 = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
      active = { layerId }; past = []; next = [];
      l._cropEditing = true; FM.requestRender();
      const wrap = document.getElementById('canvas-wrap');
      overlay = document.createElement('canvas'); overlay.id = 'crop-overlay';
      wrap.appendChild(overlay);
      overlay.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      window.addEventListener('resize', onResize);
      wrap.addEventListener('fm-viewport', onResize);
      bar = document.createElement('div'); bar.id = 'crop-bar';
      bar.innerHTML = '<button class="cb-reset" type="button">Reset</button><button class="cb-cancel" type="button">Cancel</button><button class="cb-done" type="button">Done</button>';
      document.body.appendChild(bar);
      bar.querySelector('.cb-reset').addEventListener('click', () => { const was = here(); rect = { x: 0, y: 0, w: MW, h: MH }; shape = 'free'; redraw(); mark(was); });
      bar.querySelector('.cb-cancel').addEventListener('click', cancel);
      bar.querySelector('.cb-done').addEventListener('click', commit);
      tc2Arm(l);
      document.body.classList.add('cropping');
      draw(); tell();
    },
    stop() { if (active) cancel(); },
    canStep(dir) { return !!active && (dir < 0 ? past : next).length > 0; },
    step(dir) {
      const from = dir < 0 ? past : next, to = dir < 0 ? next : past;
      if (!active || drag || !from.length) return;
      to.push(here()); const b = from.pop(); rect = b.r; shape = b.s;
      redraw(); tc2Sync(); tell();
    },
    redraw() { if (active) redraw(); },
  };
  FM.cropTool._rect = function () { return rect && active ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h } : null; };
  FM.cropTool._tc2 = function () { return tc2; };
})(window.FM);
