window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = null;
  let overlay = null, bar = null, raf = 0;
  let box = null;
  let box0 = null;
  let drag = null;
  let lastSig = '';
  const KEYS = ['x', 'y', 'w', 'h'];
  const MIN = 2;
  const preview = () => document.getElementById('preview');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cp = v => (v && typeof v === 'object') ? JSON.parse(JSON.stringify(v)) : v;
  function layer() { return active ? FM.scene.layers.find(l => l.id === active.layerId) : null; }
  const OWN = KEYS.concat('shape', 'angle');
  let past = [], next = [], last = null;
  let boxAt = -1;
  function here() {
    const p = active.fx.params, o = {};
    OWN.forEach(k => { if (k in p) o[k] = cp(p[k]); });
    return { p: o };
  }
  function tell() { if (FM.history && FM.history.refreshButtons) FM.history.refreshButtons(); }
  function settle() {
    if (!active || !last) return;
    const now = here(); if (JSON.stringify(now.p) === JSON.stringify(last.p)) return;
    past.push(last); last = now; next = []; tell();
  }
  function follow() {
    if (drag || boxAt === FM.time || !KEYS.some(k => FM.isAnimated(active.fx.params[k]))) return;
    const same = KEYS.every(k => Math.abs(box[k] - box0[k]) <= 1e-6);
    box = readBox(); boxAt = FM.time; if (same) box0 = Object.assign({}, box);
  }
  function injectCSS() {
    if (document.getElementById('touchup-tool-css')) return;
    const st = document.createElement('style'); st.id = 'touchup-tool-css';
    st.textContent =
      '#touchup-overlay { position: absolute; z-index: 44; touch-action: none; cursor: crosshair; }' +
      '#touchup-bar { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(18px, env(safe-area-inset-bottom)); z-index: 60; display: flex; align-items: center; gap: 8px; background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 8px 10px; box-shadow: 0 6px 24px rgba(0,0,0,.5); max-width: 94vw; }' +
      '#touchup-bar button { border: 1px solid var(--line); background: var(--panel-2); color: var(--text); border-radius: 999px; padding: 6px 14px; font-size: 12.5px; cursor: pointer; white-space: nowrap; }' +
      '#touchup-bar .cb-done { background: var(--accent); border-color: var(--accent); color: #06231d; font-weight: 700; }' +
      '#touchup-bar .cb-cancel { color: var(--text-dim); }';
    document.head.appendChild(st);
  }

  function readBox() {
    const p = active.fx.params, t = FM.time;
    return { x: FM.evalProp(p.x, t) || 0, y: FM.evalProp(p.y, t) || 0, w: FM.evalProp(p.w, t) || 0, h: FM.evalProp(p.h, t) || 0 };
  }
  function writeBox() {
    const p = active.fx.params;
    KEYS.forEach(k => {
      const v = Math.round(box[k] * 10) / 10;
      if (FM.isAnimated(p[k])) FM.setProp(p, k, v, FM.time);
      else p[k] = v;
    });
    FM.requestRender();
  }
  function onScreen() {
    const cv = preview(), P = FM.scene.project, a = FM.projectToOverlay(cv, box.x / 100 * P.width, box.y / 100 * P.height), z = FM.projectToOverlay(cv, (box.x + box.w) / 100 * P.width, (box.y + box.h) / 100 * P.height);
    return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y };
  }
  function evtPct(e) {
    const cv = preview(), r = cv.getBoundingClientRect(), P = FM.scene.project, sc = cv.__fmRS || 1;
    const x = (cv.__fmOX || 0) + (e.clientX - r.left) / (r.width || 1) * cv.width / sc, y = (cv.__fmOY || 0) + (e.clientY - r.top) / (r.height || 1) * cv.height / sc;
    return { x: clamp(x / P.width * 100, 0, 100), y: clamp(y / P.height * 100, 0, 100) };
  }

  const HANDLES = [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]];

  function draw() {
    const l = layer(), cv = preview();
    if (!active || !l || !cv || !overlay || (l.effects || []).indexOf(active.fx) < 0) { FM.touchupTool.close(); return; }
    follow();
    let r;
    if (FM.placeOverlayOnCanvas) r = FM.placeOverlayOnCanvas(overlay, cv);
    else {
      r = (FM._hugSeam && FM._hugSeam.canvasRect && FM._hugSeam.canvasRect()) || cv.getBoundingClientRect();
      const wr = overlay.parentElement.getBoundingClientRect();
      overlay.style.left = (r.left - wr.left) + 'px'; overlay.style.top = (r.top - wr.top) + 'px';
      overlay.style.width = r.width + 'px'; overlay.style.height = r.height + 'px';
    }
    const fp = active.fx.params, ov = (fp.shape == null ? 0 : (Math.round(FM.evalProp(fp.shape, FM.time)) | 0)) === 1;
    let an = fp.angle == null ? 0 : +FM.evalProp(fp.angle, FM.time); if (!isFinite(an)) an = 0;
    const b = onScreen(), sig = [b.x, b.y, b.w, b.h, r.width, r.height, ov, an].join(',');
    if (sig === lastSig) return;
    lastSig = sig;
    const dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const bx = b.x, by = b.y, bw = b.w, bh = b.h;
    if (tuLook(g, r, bx, by, bw, bh, ov, an)) return;
    g.fillStyle = 'rgba(6,9,14,.62)'; g.fillRect(0, 0, r.width, r.height);
    const turned = ov || an !== 0;
    const region = () => { g.beginPath(); g.save(); g.translate(bx + bw / 2, by + bh / 2); g.rotate(an * Math.PI / 180); if (ov) g.ellipse(0, 0, bw / 2, bh / 2, 0, 0, 2 * Math.PI); else g.rect(-bw / 2, -bh / 2, bw, bh); g.restore(); };
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    if (turned) { region(); g.fill(); } else g.fillRect(bx, by, bw, bh);
    g.restore();
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    if (turned) { region(); g.stroke(); } else g.strokeRect(bx, by, bw, bh);
    g.fillStyle = '#fff';
    HANDLES.forEach(h => { const rr = (h[0].length === 2) ? 6 : 5; g.beginPath(); g.arc(bx + h[1] * bw, by + h[2] * bh, rr, 0, 6.2832); g.fill(); });
  }
  function tick() { if (!active) return; draw(); if (active) raf = requestAnimationFrame(tick); }
  function hitHandle(e) {
    const cv = preview(), r = cv.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const b = onScreen(), bx = b.x, by = b.y, bw = b.w, bh = b.h;
    let best = null, bd = 18;
    HANDLES.forEach(h => { const d = Math.hypot(bx + h[1] * bw - px, by + h[2] * bh - py); if (d < bd) { bd = d; best = h[0]; } });
    return best;
  }
  function insideBox(p) { return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h; }
  function otherFinger(e) {
    return !!(e && drag && drag.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && overlay && overlay.hasPointerCapture && overlay.hasPointerCapture(drag.pid));
  }
  function onDown(e) {
    if (!active) return;
    e.preventDefault(); e.stopPropagation();
    if (otherFinger(e)) return;
    const id = hitHandle(e), p = evtPct(e);
    if (id) drag = { mode: id };
    else if (insideBox(p)) drag = { mode: 'move', startPt: p, startBox: Object.assign({}, box) };
    else drag = { mode: 'new', startPt: p };
    drag.pid = e.pointerId; drag.ptype = e.pointerType;
    try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
  }
  function onMove(e) {
    if (!active || !drag) return;
    if (otherFinger(e)) return;
    e.preventDefault();
    const p = evtPct(e);
    if (drag.mode === 'move') {
      box.x = clamp(drag.startBox.x + (p.x - drag.startPt.x), 0, 100 - box.w);
      box.y = clamp(drag.startBox.y + (p.y - drag.startPt.y), 0, 100 - box.h);
    } else if (drag.mode === 'new') {
      const s = drag.startPt;
      box.x = Math.min(s.x, p.x); box.y = Math.min(s.y, p.y);
      box.w = Math.max(MIN, Math.abs(p.x - s.x)); box.h = Math.max(MIN, Math.abs(p.y - s.y));
    } else {
      let lft = box.x, top = box.y, rgt = box.x + box.w, bot = box.y + box.h;
      if (drag.mode.indexOf('w') >= 0) lft = Math.min(p.x, rgt - MIN);
      if (drag.mode.indexOf('e') >= 0) rgt = Math.max(p.x, lft + MIN);
      if (drag.mode.indexOf('n') >= 0) top = Math.min(p.y, bot - MIN);
      if (drag.mode.indexOf('s') >= 0) bot = Math.max(p.y, top + MIN);
      box.x = lft; box.y = top; box.w = rgt - lft; box.h = bot - top;
    }
    writeBox();
  }
  function onUp(e) { if (drag && !otherFinger(e)) { drag = null; settle(); try { overlay.releasePointerCapture(e.pointerId); } catch (_) {} } }

  function done() {
    teardown();
    if (FM.history) FM.history.commit();
    if (FM.inspector) FM.inspector.refresh();
  }
  function cancel() {
    const a = active; teardown();
    if (a) { KEYS.forEach(k => { a.fx.params[k] = a.snap[k]; }); }
    if (a && a.nSnap) tuRestore(a);
    FM.requestRender();
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    if (FM.inspector) FM.inspector.refresh();
  }
  function teardown() {
    active = null; drag = null; lastSig = ''; past = []; next = []; last = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onUp, true);
    if (overlay && overlay.parentElement) overlay.parentElement.removeChild(overlay); overlay = null;
    if (bar && bar.parentElement) bar.parentElement.removeChild(bar); bar = null;
    if (FM.toolRow) FM.toolRow.close('touchup');
    tell();
  }

  FM.touchupTool = {
    isOpen() { return !!active; },
    changed() { return !!(active && box && box0) && ['x', 'y', 'w', 'h'].some(k => Math.abs(box[k] - box0[k]) > 1e-6); },
    layerId() { return active ? active.layerId : null; },
    open(layerId, fxRef) {
      if (active) FM.touchupTool.close();
      const l = FM.scene.layers.find(x => x.id === layerId);
      if (!l || !fxRef || !fxRef.params) return;
      injectCSS();
      if (FM.selectLayer) FM.selectLayer(l.id);
      active = { layerId: layerId, fx: fxRef, snap: { x: cp(fxRef.params.x), y: cp(fxRef.params.y), w: cp(fxRef.params.w), h: cp(fxRef.params.h) } };
      box = readBox();
      const seeded = box.w < MIN || box.h < MIN;
      if (seeded) box = { x: 35, y: 35, w: 30, h: 30 };
      box0 = { x: box.x, y: box.y, w: box.w, h: box.h };
      const wrap = document.getElementById('canvas-wrap');
      overlay = document.createElement('canvas'); overlay.id = 'touchup-overlay';
      wrap.appendChild(overlay);
      overlay.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
      bar = document.createElement('div'); bar.id = 'touchup-bar';
      bar.innerHTML = '<button class="cb-cancel" type="button">Cancel</button><button class="cb-done" type="button">Done</button>';
      document.body.appendChild(bar);
      bar.querySelector('.cb-cancel').addEventListener('click', cancel);
      bar.querySelector('.cb-done').addEventListener('click', done);
      if (seeded) writeBox();
      tick();
      if (active) tuRow(l);
      if (active) { boxAt = FM.time; last = here(); tell(); }
    },
    close() { if (active) cancel(); },
    canStep(dir) { return !!active && (dir < 0 ? past : next).length > 0; },
    step(dir) {
      if (!active || drag) return;
      if (FM.settleRulers) FM.settleRulers();
      settle();
      const from = dir < 0 ? past : next, to = dir < 0 ? next : past; if (!from.length) return;
      const b = from.pop(), p = active.fx.params; to.push(last);
      OWN.forEach(k => { if (k in b.p) p[k] = b.p[k]; else delete p[k]; });
      box = readBox(); boxAt = FM.time; if (!past.length) box0 = Object.assign({}, box); last = here();
      FM.requestRender(); draw(); tuSync(); tell();
      if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    },
  };
  const TU = { seg: null, vals: null, ang: null };
  function tuRR(g, x, y, w, h, rad) {
    g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath();
  }
  function tuLook(g, r, bx, by, bw, bh, ov, an) {
    if (!(FM.toolRow && FM.toolRow.on())) return false;
    const T = FM.toolRow;
    const region = () => { g.beginPath(); g.save(); g.translate(bx + bw / 2, by + bh / 2); g.rotate(an * Math.PI / 180); if (ov) g.ellipse(0, 0, bw / 2, bh / 2, 0, 0, 2 * Math.PI); else g.rect(-bw / 2, -bh / 2, bw, bh); g.restore(); };
    g.fillStyle = 'rgba(8,7,6,.56)'; g.fillRect(0, 0, r.width, r.height);
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; region(); g.fill(); g.restore();
    g.lineJoin = 'miter';
    region(); g.strokeStyle = T.halo; g.lineWidth = 3.5; g.stroke();
    region(); g.strokeStyle = T.paper; g.lineWidth = 1.5; g.stroke();
    HANDLES.forEach(h => {
      const x = bx + h[1] * bw, y = by + h[2] * bh, corner = h[0].length === 2, across = h[0] === 'n' || h[0] === 's';
      const w = corner ? 10 : across ? 16 : 5, hh = corner ? 10 : across ? 5 : 16;
      g.beginPath(); tuRR(g, x - w / 2, y - hh / 2, w, hh, 2.5);
      g.fillStyle = T.paper; g.fill(); g.strokeStyle = T.halo; g.lineWidth = 1; g.stroke();
    });
    return true;
  }
  function tuShape() { const p = active && active.fx.params; return p && p.shape != null ? (Math.round(FM.evalProp(p.shape, FM.time)) | 0) : 0; }
  function tuAngle() { const p = active && active.fx.params; let a = p && p.angle != null ? +FM.evalProp(p.angle, FM.time) : 0; if (!isFinite(a)) a = 0; return a; }
  function tuSetParam(k, v) {
    if (!active) return;
    const p = active.fx.params;
    if (FM.isAnimated(p[k])) FM.setProp(p, k, v, FM.time); else p[k] = v;
    FM.requestRender();
  }
  function tuRestore(a) {
    const p = a.fx.params, s = a.nSnap;
    ['shape', 'angle'].forEach(k => { if (s.had[k]) p[k] = s[k]; else delete p[k]; });
  }
  function tuPut(k, v) {
    if (!active || !box) return;
    box[k] = clamp(v, k === 'x' || k === 'y' ? 0 : MIN, tuTop(k));
    writeBox();
  }
  function tuTop(k) { return box ? 100 - box[{ x: 'w', y: 'h', w: 'x', h: 'y' }[k]] : 100; }
  function tuPress(sel) { return () => { const b = bar && bar.querySelector(sel); if (b) b.click(); }; }
  function tuSeg() {
    const seg = document.createElement('div');
    seg.className = 'n-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Shape');
    [[0, 'Box', 'box'], [1, 'Oval', 'oval']].forEach(o => {
      const b = FM.toolRow.btn('tb', o[1], o[2], () => { tuSetParam('shape', o[0]); tuSync(); settle(); });
      b.className = 'n-sg'; b.dataset.v = String(o[0]);
      seg.appendChild(b);
    });
    return seg;
  }
  function tuHand(strip, box, label, top) {
    if (FM._rulerHand) FM._rulerHand(strip, box, { label: label, unit: '', top: top });
    if (!strip._v2) { strip.setAttribute('role', 'slider'); strip.setAttribute('aria-label', label); }
  }
  function tuSay(strip, words) { if (strip._v2) strip._v2.again(); else strip.setAttribute('aria-valuetext', words); }
  function tuRow(l) {
    TU.seg = null; TU.vals = null; TU.ang = null;
    if (!(FM.toolRow && FM.toolRow.on()) || !active) return;
    const T = FM.toolRow, p = active.fx.params;
    active.nSnap = { shape: cp(p.shape), angle: cp(p.angle), had: { shape: 'shape' in p, angle: 'angle' in p } };
    T.open('touchup', {
      build: (host, phone) => {
        TU.seg = tuSeg(); TU.vals = null; TU.ang = null;
        const cancelB = T.btn('q', 'Cancel', null, tuPress('.cb-cancel')), doneB = T.btn('dn', 'Done', 'done', tuPress('.cb-done'));
        if (phone) {
          const sp = document.createElement('span'); sp.className = 'n-sp';
          host.append(TU.seg, sp, cancelB, doneB);
          tuSync();
          return;
        }
        T.head(host, l ? (l.name || '') : '', [cancelB, doneB]);
        const fr = document.createElement('div'), lb = document.createElement('span');
        fr.className = 'n-frow'; lb.className = 'n-lb'; lb.textContent = 'Shape';
        fr.append(lb, TU.seg); host.appendChild(fr);
        if (FM._tickStrip) {
          const four = document.createElement('div'); four.className = 'n-xy4';
          TU.vals = [['x', 'X', 0], ['y', 'Y', 0], ['w', 'Width', MIN], ['h', 'Height', MIN]].map(d => {
            const c = document.createElement('div'), cl = document.createElement('span'), num = document.createElement('span');
            c.className = 'n-xyc'; cl.className = 'n-lb'; cl.textContent = d[1]; num.className = 'n-num';
            const strip = FM._tickStrip({ min: d[2], max: 100, step: 0.5, unit: '%', dflt: null, read: () => box[d[0]], apply: v => tuPut(d[0], v), release: settle });
            tuHand(strip, null, d[1], () => tuTop(d[0]));
            strip.appendChild(num);
            c.append(cl, strip); four.appendChild(c);
            return { k: d[0], strip: strip, num: num, shown: '' };
          });
          host.appendChild(four);
          const vr = document.createElement('div'), hd = document.createElement('div'), al = document.createElement('span'), vv = document.createElement('input');
          vr.className = 'n-vrow'; hd.className = 'n-vhd'; al.className = 'n-lb'; al.textContent = 'Angle';
          vv.className = 'n-vv'; vv.type = 'text'; vv.inputMode = 'decimal'; vv.setAttribute('aria-label', 'Angle'); vv.spellcheck = false;
          const strip = FM._tickStrip({ min: -180, max: 180, step: 1, unit: '°', dflt: 0, read: tuAngle, apply: v => tuSetParam('angle', Math.round(v)), release: settle });
          tuHand(strip, vv, 'Angle');
          vv.addEventListener('focus', () => { try { vv.select(); } catch (e) {} });
          vv.addEventListener('change', () => {
            const n = parseFloat(String(vv.value).replace(',', '.'));
            if (isFinite(n)) { tuSetParam('angle', Math.round(clamp(n, -180, 180))); if (strip._sync) strip._sync(tuAngle()); }
            TU.ang.shown = ''; tuSync(); settle();
          });
          vv.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); vv.blur(); } });
          hd.append(al, vv); vr.append(hd, strip); host.appendChild(vr);
          TU.ang = { strip: strip, input: vv, shown: '' };
        }
        tuSync();
      },
      leave: () => done(),
      tick: () => tuSync(),
    });
  }
  function tuSync() {
    if (!active) return;
    const sh = tuShape();
    if (TU.seg) [].forEach.call(TU.seg.children, b => { const on = +b.dataset.v === sh; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (TU.vals && box) TU.vals.forEach(v => {
      const s = (Math.round(box[v.k] * 10) / 10) + '%', at = s + ' of ' + tuTop(v.k);
      if (at === v.shown) return;
      v.shown = at; v.num.textContent = s; tuSay(v.strip, s);
      if (v.strip._sync) v.strip._sync(box[v.k]);
    });
    if (TU.ang) {
      const a = Math.round(tuAngle()), s = a + '°';
      if (s !== TU.ang.shown && document.activeElement !== TU.ang.input) {
        TU.ang.shown = s; TU.ang.input.value = s; tuSay(TU.ang.strip, s);
        if (TU.ang.strip._sync) TU.ang.strip._sync(a);
      }
    }
  }
  const tuChanged0 = FM.touchupTool.changed;
  FM.touchupTool.changed = function () {
    if (tuChanged0.call(this)) return true;
    if (active && past.length) return true;
    const s = active && active.nSnap;
    if (!s) return false;
    const p = active.fx.params;
    return JSON.stringify(p.shape) !== JSON.stringify(s.shape) || JSON.stringify(p.angle) !== JSON.stringify(s.angle);
  };
  FM._tuLook = { seg: () => TU.seg, vals: () => TU.vals, angle: () => TU.ang };
})(window.FM);
