window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let overlay = null, bar = null, seedBox = null, picking = null;

  const preview = () => document.getElementById('preview');
  function geom(layer, t) {
    const tr = layer.transform, sc = FM.evalProp(tr.scale, t) || 1e-6;
    const sz = FM.layerSize(layer);
    return {
      x: FM.evalProp(tr.x, t), y: FM.evalProp(tr.y, t),
      scX: ((sc * (tr.scaleX != null ? FM.evalProp(tr.scaleX, t) : 1)) || 1e-6) * (layer.flipH ? -1 : 1),
      scY: ((sc * (tr.scaleY != null ? FM.evalProp(tr.scaleY, t) : 1)) || 1e-6) * (layer.flipV ? -1 : 1),
      rot: (FM.evalProp(tr.rotation, t) || 0) * Math.PI / 180,
      ax: (typeof tr.anchorX === 'number') ? tr.anchorX : 0.5,
      ay: (typeof tr.anchorY === 'number') ? tr.anchorY : 0.5,
      w: sz.w, h: sz.h,
    };
  }
  function projToContent(layer, t, px, py) {
    const g = geom(layer, t), dx = px - g.x, dy = py - g.y, c = Math.cos(-g.rot), s = Math.sin(-g.rot);
    const rx = (dx * c - dy * s) / g.scX, ry = (dx * s + dy * c) / g.scY;
    return { x: rx + g.w * g.ax, y: ry + g.h * g.ay };
  }
  function contentToProj(layer, t, cx, cy) {
    const g = geom(layer, t), lx = g.scX * (cx - g.w * g.ax), ly = g.scY * (cy - g.h * g.ay);
    const c = Math.cos(g.rot), s = Math.sin(g.rot);
    return { x: g.x + lx * c - ly * s, y: g.y + lx * s + ly * c };
  }
  function evtToProject(e) {
    return FM.eventToProject(e);
  }
  function grayFrom(bmp, gw, gh, scratch) {
    const c = scratch.getContext('2d', { willReadFrequently: true });
    c.clearRect(0, 0, gw, gh);
    try { c.drawImage(bmp, 0, 0, gw, gh); } catch (e) { return null; }
    let d; try { d = c.getImageData(0, 0, gw, gh).data; } catch (e) { return null; }
    const g = new Float32Array(gw * gh);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return g;
  }
  function sad(tpl, tw, th, gray, gw, gh, ox, oy, best) {
    let s = 0;
    for (let y = 0; y < th; y++) {
      const gy = oy + y; if (gy < 0 || gy >= gh) { s += tw * 60; if (s >= best) return s; continue; }
      const gRow = gy * gw, tRow = y * tw;
      for (let x = 0; x < tw; x++) {
        const gx = ox + x;
        s += (gx < 0 || gx >= gw) ? 60 : Math.abs(tpl[tRow + x] - gray[gRow + gx]);
      }
      if (s >= best) return s;
    }
    return s;
  }
  function matchAt(tpl, tw, th, gray, gw, gh, cx, cy) {
    const half = tw / 2, halfV = th / 2;
    let bx = Math.round(cx - half), by = Math.round(cy - halfV);
    let best = Infinity, second = Infinity, bestX = bx, bestY = by;
    const scan = (x0, y0, R, step) => {
      for (let dy = -R; dy <= R; dy += step) for (let dx = -R; dx <= R; dx += step) {
        const s = sad(tpl, tw, th, gray, gw, gh, x0 + dx, y0 + dy, best === Infinity ? Infinity : best * 1.4);
        if (s < best) { second = best; best = s; bestX = x0 + dx; bestY = y0 + dy; }
        else if (s < second) second = s;
      }
    };
    scan(bx, by, 24, 3);
    scan(bestX, bestY, 2, 1);
    const sC = sad(tpl, tw, th, gray, gw, gh, bestX, bestY, Infinity);
    const sL = sad(tpl, tw, th, gray, gw, gh, bestX - 1, bestY, Infinity);
    const sR = sad(tpl, tw, th, gray, gw, gh, bestX + 1, bestY, Infinity);
    const sU = sad(tpl, tw, th, gray, gw, gh, bestX, bestY - 1, Infinity);
    const sD = sad(tpl, tw, th, gray, gw, gh, bestX, bestY + 1, Infinity);
    const denomX = (sL - 2 * sC + sR), denomY = (sU - 2 * sC + sD);
    const ddx = denomX > 1e-3 ? 0.5 * (sL - sR) / denomX : 0;
    const ddy = denomY > 1e-3 ? 0.5 * (sU - sD) / denomY : 0;
    const conf = second > 0 ? Math.max(0, (second - best) / second) : 0;
    return { x: bestX + half + Math.max(-1, Math.min(1, ddx)), y: bestY + halfV + Math.max(-1, Math.min(1, ddy)), sad: best, conf: conf, area: tw * th };
  }
  function rdpKeep(times, vals, keep, lo, hi, tol) {
    const stack = [[lo, hi]];
    while (stack.length) {
      const seg = stack.pop(), a = seg[0], b = seg[1];
      if (b <= a + 1) continue;
      const t0 = times[a], v0 = vals[a], t1 = times[b], v1 = vals[b], dt = (t1 - t0) || 1e-6;
      let worst = -1, wd = tol;
      for (let i = a + 1; i < b; i++) {
        const pred = v0 + (v1 - v0) * (times[i] - t0) / dt;
        const d = Math.abs(vals[i] - pred);
        if (d > wd) { wd = d; worst = i; }
      }
      if (worst >= 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
    }
  }
  function trkBudget(clipFrames) {
    const lim = FM.frameCacheLimits ? FM.frameCacheLimits() : null;
    const cap = (lim && lim.maxBytes) ? lim.maxBytes : 96 * 1024 * 1024;
    return Math.min(cap, Math.max(48 * 1024 * 1024, clipFrames * 400 * 225 * 4));
  }
  FM._trkBudget = trkBudget;

  function trkMap(cr, rx, ry) {
    const ox = (cr && cr.x) || 0, oy = (cr && cr.y) || 0;
    return {
      toCache: function (p) { return { x: (ox + p.x) * rx, y: (oy + p.y) * ry }; },
      toContent: function (p) { return { x: p.x / rx - ox, y: p.y / ry - oy }; },
    };
  }
  FM._trkMap = trkMap;
  const _tickCh = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  let _tickQ = [];
  if (_tickCh) _tickCh.port1.onmessage = () => { const q = _tickQ; _tickQ = []; q.forEach(r => r()); };
  function nextTick() {
    if (!_tickCh) return new Promise(r => setTimeout(r, 0));
    return new Promise(r => { _tickQ.push(r); _tickCh.port2.postMessage(0); });
  }

  let tracking = null;
  FM.tracker = {
    isPicking() { return !!picking; },
    layerId() { return picking && picking.layer ? picking.layer.id : null; },
    pick(layer) {
      if (!layer || layer.type !== 'video') { if (FM.toast) FM.toast('Motion tracking works on a video/clip layer'); return; }
      if (layer.parent && FM.toolRow && FM.toolRow.on()) { if (FM.toast) FM.toast('Unlink its parent first: tracking cannot follow a parent’s motion', 3500); return; }
      if (layer.parent) { if (FM.toast) FM.toast('Un-parent this layer first. Tracking can’t account for a parent’s motion', 3500); return; }
      const m = FM.media.get(layer.id);
      if (!m || !m.el || !m.width) { if (FM.toast) FM.toast('This layer has no trackable footage'); return; }
      this.cancel();
      picking = { layer: layer, seed: null };
      const wrap = document.getElementById('canvas-wrap');
      overlay = document.createElement('canvas'); overlay.id = 'trk-overlay';
      wrap.appendChild(overlay);
      const paint = () => {
        const cv = preview();
        const r = FM.placeOverlayOnCanvas(overlay, cv);
        const dpr = window.devicePixelRatio || 1;
        overlay.width = Math.round(r.width * dpr); overlay.height = Math.round(r.height * dpr);
        const g = overlay.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
        if (picking && picking.seed) {
          const k = FM.previewDispScale ? FM.previewDispScale() : (r.width / cv.width);
          const sp = contentToProj(layer, FM.time, picking.seed.x, picking.seed.y);
          const o = FM.projectToOverlay(cv, sp.x, sp.y);
          const bx = o.x, by = o.y, hw = (picking.boxPx || 60) * k / 2;
          if (trkLook(g, bx, by, hw, sp)) return;
          const ac = document.documentElement.getAttribute('data-ui') ? FM.newLook.tone('--n-focus') : '#29d9bb';
          g.strokeStyle = ac; g.lineWidth = 2; g.strokeRect(bx - hw, by - hw, hw * 2, hw * 2);
          g.fillStyle = ac; g.beginPath(); g.arc(bx, by, 3, 0, 6.2832); g.fill();
        }
      };
      picking._paint = paint; paint();
      FM._trackerPaint = paint;
      overlay.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const pj = evtToProject(e);
        picking.seed = projToContent(layer, FM.time, pj.x, pj.y);
        picking.seedT = FM.time;
        picking.boxPx = Math.round(Math.max(40, Math.min(m.width, m.height) * 0.16));
        paint(); showBar();
      });
      showBar();
      trkRow(layer);
      window.addEventListener('resize', paint);
      picking._onResize = paint;
      wrap.addEventListener('fm-viewport', paint);
      picking._onViewport = paint;
    },

    cancel() {
      if (overlay) { overlay.remove(); overlay = null; }
      if (bar) { bar.remove(); bar = null; }
      if (FM.toolRow) FM.toolRow.close('track');
      if (picking && picking._onResize) window.removeEventListener('resize', picking._onResize);
      if (picking && picking._onViewport) { const w = document.getElementById('canvas-wrap'); if (w) w.removeEventListener('fm-viewport', picking._onViewport); }
      picking = null;
    },
    async track(layer, seed, seedT, boxContentPx, onProgress) {
      const before = tracking; let over = null;
      const mine = tracking = new Promise(r => { over = r; });
      if (before) await before;
      const m0 = layer ? FM.media.get(layer.id) : null;
      try { return await FM.tracker._trackBody(layer, seed, seedT, boxContentPx, onProgress); }
      finally {
        const fc = m0 && m0.frameCache; if (fc && (fc._trackTook || (fc.scaled && !fc.account))) { fc.account = true; delete fc._trackTook; }
        if (tracking === mine) tracking = null;
        over();
        if (FM.makeFramesSoon) FM.makeFramesSoon();
      }
    },
    async _trackBody(layer, seed, seedT, boxContentPx, onProgress) {
      const m = FM.media.get(layer.id);
      if (!m || !m.el) return false;
      const P = FM.scene.project, fps = P.fps || 30;
      const trkFps = Math.min(fps, 30);
      const clipFrames = Math.ceil(layer.duration * trkFps);
      const budget = trkBudget(clipFrames), part = FM.clipSpan(m, [layer]);
      const waits = {}, gone = () => m._released || FM.layerById(FM.scene, layer.id) !== layer;
      FM.framesAsked.push(waits);
      const fc = await FM.frameTurn(async () => {
        try {
          if (gone()) return null;
          const had = m.frameCache, opts = Object.assign({ maxDim: 440, shouldAbort: gone }, part);
          if (!(had && had.fps === trkFps && had.scaled && FM.frameCacheCovers(had, part))) {
            if (had && had.account) FM.clearFrameCache(m);
            opts.maxBytes = FM.previewFrameShare(m, FM.frameCacheLimits(), budget);
            if (FM.frameCachePlan(m, trkFps, opts).count < 2) return null;
          }
          await FM.buildFrameCache(m, trkFps, null, opts);
          if (m.frameCache && m.frameCache.account) { m.frameCache.account = false; m.frameCache._trackTook = true; }
          return m.frameCache;
        } finally { FM.framesAsked.splice(FM.framesAsked.indexOf(waits), 1); }
      });
      if (!fc || !fc.count) return false;
      const cw = fc.w || (m.width), ch = fc.h || (m.height);
      const rx = cw / m.width, ry = ch / m.height;
      const cr = (FM.cropOf ? FM.cropOf(layer, seedT) : null) || { x: 0, y: 0 };
      const { toCache, toContent } = trkMap(cr, rx, ry);
      const scratch = document.createElement('canvas'); scratch.width = cw; scratch.height = ch;
      let _gIdx = -1, _gVal = null;
      const grayAt = (idx) => {
        if (idx === _gIdx) return _gVal;
        const bmp = fc.frames[idx]; if (!bmp) return null;
        _gIdx = idx; _gVal = grayFrom(bmp, cw, ch, scratch);
        return _gVal;
      };
      const idxForTime = (t) => {
        const local = FM.layerLocalTime(layer, t); if (local == null) return -1;
        const i = Math.round(FM.frameCacheAt(fc, local)); return i < 0 ? 0 : i >= fc.count ? fc.count - 1 : i;
      };
      const t0 = layer.start, t1 = layer.start + layer.duration - 1e-6, frames = [];
      const MAXTRK = 2400;
      const stepFr = Math.max(1, Math.ceil((layer.duration * fps) / MAXTRK));
      for (let t = t0; t <= t1; t += stepFr / fps) frames.push(FM.snapFrame(t));
      const sT = FM.snapFrame(seedT);
      let seedIdxInList = 0, seedBest = Infinity;
      for (let i = 0; i < frames.length; i++) { const d = Math.abs(frames[i] - sT); if (d < seedBest) { seedBest = d; seedIdxInList = i; } }
      const tw = Math.max(16, Math.round(boxContentPx * rx) | 1), th = tw;
      const seedGray = grayAt(idxForTime(frames[seedIdxInList]));
      if (!seedGray) return false;
      let template = new Float32Array(tw * th);
      const _sc = toCache(seed); const scx = _sc.x, scy = _sc.y;
      (function seedTpl() {
        const ox = Math.round(scx - tw / 2), oy = Math.round(scy - th / 2);
        for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
          const gx = ox + x, gy = oy + y;
          template[y * tw + x] = (gx >= 0 && gx < cw && gy >= 0 && gy < ch) ? seedGray[gy * cw + gx] : 0;
        }
      })();
      const seedTemplate = template.slice();
      const pos = new Array(frames.length);
      pos[seedIdxInList] = { cx: seed.x, cy: seed.y };
      const walk = async (dir) => {
        let last = { x: scx, y: scy }, vel = { x: 0, y: 0 }, tpl = seedTemplate.slice();
        for (let k = seedIdxInList + dir; k >= 0 && k < frames.length; k += dir) {
          const gray = grayAt(idxForTime(frames[k]));
          if (!gray) { pos[k] = pos[k - dir] || pos[seedIdxInList]; continue; }
          const guess = { x: last.x + vel.x, y: last.y + vel.y };
          const r = matchAt(tpl, tw, th, gray, cw, ch, guess.x, guess.y);
          const good = r.conf > 0.06 && r.sad / r.area < 46;
          const nx = good ? r.x : guess.x, ny = good ? r.y : guess.y;
          vel = { x: (nx - last.x) * 0.6 + vel.x * 0.4, y: (ny - last.y) * 0.6 + vel.y * 0.4 };
          last = { x: nx, y: ny };
          const _pc = toContent({ x: nx, y: ny });
          pos[k] = { cx: _pc.x, cy: _pc.y };
          if (good) {
            const ox = Math.round(nx - tw / 2), oy = Math.round(ny - th / 2), a = 0.12;
            for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
              const gx = ox + x, gy = oy + y;
              if (gx >= 0 && gx < cw && gy >= 0 && gy < ch) { const i = y * tw + x; tpl[i] = tpl[i] * (1 - a) + gray[gy * cw + gx] * a; }
            }
          }
          if (onProgress) onProgress();
          if (((k - seedIdxInList) & 7) === 0) {
            await nextTick();
            if (!FM.layerById || FM.layerById(FM.scene, layer.id) !== layer) return false;
          }
        }
        return true;
      };
      if (!(await walk(1)) || !(await walk(-1))) return false;
      for (let k = 0; k < frames.length; k++) if (!pos[k]) pos[k] = pos[seedIdxInList];
      const target = contentToProj(layer, seedT, seed.x, seed.y);
      const times = [], xs = [], ys = [];
      for (let k = 0; k < frames.length; k++) {
        const t = frames[k], g = geom(layer, t), p = pos[k];
        const lx = g.scX * (p.cx - g.w * g.ax), ly = g.scY * (p.cy - g.h * g.ay);
        const c = Math.cos(g.rot), s = Math.sin(g.rot);
        times.push(t); xs.push(Math.round(target.x - (lx * c - ly * s))); ys.push(Math.round(target.y - (lx * s + ly * c)));
      }
      const keep = new Array(frames.length).fill(0);
      keep[0] = keep[frames.length - 1] = 1;
      rdpKeep(times, xs, keep, 0, frames.length - 1, 1.6);
      rdpKeep(times, ys, keep, 0, frames.length - 1, 1.6);
      const kfX = [], kfY = [];
      for (let k = 0; k < frames.length; k++) if (keep[k]) {
        kfX.push({ t: times[k], v: xs[k], e: 'linear' });
        kfY.push({ t: times[k], v: ys[k], e: 'linear' });
      }
      if (kfX.length < 2) return false;
      if (!FM.layerById || FM.layerById(FM.scene, layer.id) !== layer) return false;
      layer.transform.x = { kf: kfX };
      layer.transform.y = { kf: kfY };
      if (!layer.reversed && !layer.frameBlend && FM.clearFrameCache) {
        try { FM.clearFrameCache(m); } catch (e) {}
      }
      if (FM.history) FM.history.commit();
      FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.timeline) FM.timeline.rebuild(); if (FM.inspector) FM.inspector.refresh();
      return kfX.length;
    },
  };

  function showBar() {
    if (bar) bar.remove();
    bar = document.createElement('div'); bar.id = 'trk-bar';
    const msg = document.createElement('span');
    msg.textContent = picking && picking.seed ? 'Point set' : 'No point yet';
    bar.appendChild(msg);
    if (picking && picking.seed) {
      const go = document.createElement('button'); go.className = 'btn btn-accent'; go.textContent = 'Track';
      go.addEventListener('click', async () => {
        const L = picking.layer, seed = picking.seed, seedT = picking.seedT, box = picking.boxPx;
        FM.tracker.cancel();
        if (FM.toast) FM.toast('Tracking…', 0);
        let done = 0; const total = Math.max(1, Math.round((L.duration) * (FM.scene.project.fps || 30)));
        try {
          const n = await FM.tracker.track(L, seed, seedT, box, () => { done++; if (done % 8 === 0 && FM.toast) FM.toast('Tracking… ' + Math.min(99, Math.round(done / total * 100)) + '%', 0); });
          if (FM.hideToast) FM.hideToast();
          if (FM.toolRow && FM.toolRow.on()) { if (FM.toast) FM.toast(n ? (n + ' keyframes added') : 'Could not track this point', 3500); return; }
          if (FM.toast) FM.toast(n ? ('Tracked: ' + n + ' keyframes added, drag them to touch up') : 'Could not track. Try a more distinct point', 3500);
        } catch (e) { if (FM.hideToast) FM.hideToast(); if (FM.toast) FM.toast('Tracking failed', 2500); }
      });
      bar.appendChild(go);
    }
    const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => FM.tracker.cancel());
    bar.appendChild(cancel);
    document.body.appendChild(bar);
    trkSync();
  }
  const TRK = { lp: null, go: null, mag: 2.4, t: null, n: 0 };
  function trkPress(sel) { return () => { const b = bar && bar.querySelector(sel); if (b) b.click(); }; }
  function trkTick() {
    if (!picking || !picking._paint) return;
    if (TRK.t !== FM.time) { TRK.t = FM.time; TRK.n = 3; }
    if (TRK.n > 0) { TRK.n--; picking._paint(); }
  }
  function trkSeedProj() {
    if (!picking || !picking.seed || !picking.layer) return null;
    return contentToProj(picking.layer, FM.time, picking.seed.x, picking.seed.y);
  }
  function trkRow(layer) {
    TRK.lp = null; TRK.go = null; TRK.t = FM.time; TRK.n = 0;
    if (!(FM.toolRow && FM.toolRow.on())) return;
    const T = FM.toolRow;
    T.open('track', {
      build: (host, phone) => {
        TRK.mag = phone ? 2.4 : 4;
        const lp = document.createElement('span'), cnv = document.createElement('canvas'), xh = document.createElement('span'), cd = document.createElement('span');
        lp.className = 'n-lp'; xh.className = 'n-xh'; cd.className = 'n-cd';
        lp.setAttribute('role', 'img');
        lp.append(cnv, xh, cd);
        const cancel = T.btn('q', 'Cancel', null, trkPress('button.btn:not(.btn-accent)'));
        const go = T.btn('dn', 'Track', 'track', trkPress('.btn-accent'));
        TRK.lp = lp; TRK.go = go;
        if (phone) {
          const sp = document.createElement('span'); sp.className = 'n-sp';
          host.append(lp, sp, cancel, go);
        } else {
          T.head(host, layer ? (layer.name || '') : '', []);
          const row = document.createElement('div'), col = document.createElement('div');
          row.className = 'n-trkd'; col.className = 'n-col';
          col.append(go, cancel);
          row.append(lp, col);
          host.appendChild(row);
        }
        trkSync();
        requestAnimationFrame(() => trkSync());
      },
      leave: () => FM.tracker.cancel(),
      tick: () => trkTick(),
    });
    trkSync();
  }
  function trkSync() {
    const has = !!(picking && picking.seed);
    if (TRK.go) { TRK.go.disabled = !has; TRK.go.setAttribute('aria-disabled', has ? 'false' : 'true'); }
    if (TRK.lp) { TRK.lp.setAttribute('aria-label', has ? 'Point set' : 'No point yet'); trkLoupe(has ? trkSeedProj() : null); }
  }
  function trkLoupe(sp) {
    const lp = TRK.lp, cv = preview();
    if (!lp || !lp.isConnected || !cv) return;
    const cnv = lp.querySelector('canvas'); if (!cnv) return;
    const L = lp.clientWidth || 40, dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(L * dpr));
    if (cnv.width !== W || cnv.height !== W) { cnv.width = W; cnv.height = W; }
    const g = cnv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    lp.classList.toggle('n-lp-on', !!sp);
    if (!sp) return;
    const RS = cv.__fmRS || 1, ds = (FM.previewDispScale ? FM.previewDispScale() : 1) || 1;
    const sx = (sp.x - (cv.__fmOX || 0)) * RS, sy = (sp.y - (cv.__fmOY || 0)) * RS, sw = L / TRK.mag * RS / ds;
    try { g.drawImage(cv, sx - sw / 2, sy - sw / 2, sw, sw, 0, 0, W, W); } catch (e) {}
  }
  function trkLook(g, bx, by, hw, sp) {
    if (!(FM.toolRow && FM.toolRow.on())) return false;
    const T = FM.toolRow, leg = hw * 0.45, C = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    const corners = () => { g.beginPath(); C.forEach(c => { const x = bx + c[0] * hw, y = by + c[1] * hw; g.moveTo(x - c[0] * leg, y); g.lineTo(x, y); g.lineTo(x, y - c[1] * leg); }); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    corners(); g.strokeStyle = T.halo; g.lineWidth = 4.4; g.stroke();
    corners(); g.strokeStyle = T.paper; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.arc(bx, by, 4.2, 0, 6.2832); g.fillStyle = T.accent(); g.fill(); g.strokeStyle = T.paper; g.lineWidth = 1.6; g.stroke();
    trkLoupe(sp);
    return true;
  }
  FM._trkLook = { loupe: () => TRK.lp, track: () => TRK.go };
})(window.FM);
