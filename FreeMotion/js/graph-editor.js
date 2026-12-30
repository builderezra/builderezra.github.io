var __glM = {"#0c1016": "--n-bg", "rgba(255,255,255,.06)": "rgba(43,33,22,.08)", "rgba(255,255,255,.18)": "rgba(43,33,22,.24)", "rgba(41,217,187,.4)": "--n-accent .32", "#29d9bb": "--n-accent", "#fff": "#1e1a15", "#7d8ca5": "#8c8073", "#c2cee0": "#6c6256", "rgba(255,205,84,.55)": "rgba(176,125,0,.55)", "rgba(255,205,84,.75)": "rgba(176,125,0,.8)", "#ffcd54": "#b07d00", "rgba(10,14,20,.8)": "rgba(255,255,255,.95)"};
var __glMC = {"#0c1016": "--n-bg", "rgba(255,255,255,.06)": "rgba(245,240,232,.06)", "rgba(255,255,255,.18)": "rgba(245,240,232,.18)", "rgba(41,217,187,.4)": "--n-accent .4", "#29d9bb": "--n-accent", "#fff": "#f5f0e8", "#7d8ca5": "#9a9084", "#c2cee0": "#bdb4a8", "rgba(255,205,84,.55)": "rgba(242,193,78,.55)", "rgba(255,205,84,.75)": "rgba(242,193,78,.75)", "#ffcd54": "#f2c14e", "rgba(10,14,20,.8)": "rgba(10,9,8,.8)"};
function __glC(c) {
  var u = document.documentElement.getAttribute('data-ui'), to = u === 'light' ? __glM[c] : u === 'cutline' ? __glMC[c] : '', n = /^(--[\w-]+)(?: ([.\d]+))?$/.exec(to || '');
  return n ? FM.newLook.tone(n[1], n[2]) : to || c;
}
window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const MODE_PROPS = {
    move: ['x', 'y', 'z'],
    rotate: ['rotation', 'rotationX', 'rotationY'],
    scale: ['scale', 'scaleX', 'scaleY'], skew: ['skewX', 'skewY'],
    anchor: [],
    all: ['x', 'y', 'z', 'rotation', 'scale', 'scaleX', 'scaleY', 'skewX', 'skewY', 'opacity'],
  };
  const PRESETS = [
    { key: 'linear', label: 'Linear' },
    { key: 'easeIn', label: 'Ease In' },
    { key: 'easeOut', label: 'Ease Out' },
    { key: 'easeInOut', label: 'Ease In-Out' },
    { key: 'overshoot', label: 'Overshoot' },
    { key: 'anticipate', label: 'Anticipate' },
  ];
  const LEGACY_LABELS = { hold: 'Hold (step)', bounce: 'Bounce', elastic: 'Elastic' };
  const CURVE_EASES = ['bounce', 'elastic'];
  let canvas = null, presetWrap = null, hint = null, loopBtn = null, carLabel = null, famWrap = null, overBtn = null, wrapEl = null;
  let copyBtn = null, pasteBtn = null;
  let cur = { layer: null, mode: 'all', keys: [], kfs: [] };
  function bezOf(kf) { if (kf.bez) return kf.bez.slice(); const p = FM.EASE_PRESETS[kf.e] || FM.EASE_PRESETS.easeInOut; return p.slice(); }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r3 = v => Math.round(v * 1000) / 1000;
  const look = () => !!(FM.newLook && FM.newLook.on && FM.newLook.on());
  const calm = () => { try { return document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
  let pts = [];
  let view = { lo: 0, hi: 1 };
  let drag = null;
  let hot = -1;
  let caught = null;
  let glide = null;
  let shown = null;
  let pictures = 0;
  let inkOf = null;
  let laid = false;
  function tint(hex, a) { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return m ? 'rgba(' + [1, 2, 3].map(i => parseInt(m[i], 16)).join(',') + ',' + a + ')' : hex; }
  function readInk() {
    laid = false; if (!look()) { inkOf = null; return; }
    const own = canvas ? getComputedStyle(canvas) : null; laid = !!own && String(own.getPropertyValue('--es-laid')).trim() === '1';
    const cs = getComputedStyle(document.documentElement), light = document.documentElement.getAttribute('data-ui') === 'light', v = (n, d) => { const s = String(cs.getPropertyValue(n) || '').trim(); return /^#[0-9a-f]{6}$/i.test(s) ? s : d; };
    const t1 = v('--n-t1', light ? '#1e1a15' : '#f5f0e8'), s1 = v('--n-s1', light ? '#ffffff' : '#0e0e0d'), acc = v('--n-accent', '#ff4b54');
    inkOf = { ground: null, band: tint(t1, .05), grid: tint(t1, .09), rule: tint(t1, .24), caught: tint(t1, .75), stalk: tint(t1, .5), curve: acc, hold: acc, knob: t1, end: v('--n-key', light ? '#b07d00' : '#f2c14e'), rail: tint(t1, .4), lead: tint(t1, .5),
      ez: t1, ezHeld: t1, ezEdge: null, ring: tint(t1, .4), tag: s1, tagLine: v('--n-line-strong', light ? '#857965' : '#66625d'), tagInk: t1, face: String(cs.getPropertyValue('--font-small')).trim() || 'system-ui, sans-serif' };
  }
  const TODAY = () => ({ ground: __glC('#0c1016'), band: 'rgba(0,0,0,0)', grid: __glC('rgba(255,255,255,.06)'), rule: __glC('rgba(255,255,255,.18)'), caught: __glC('#7d8ca5'), stalk: __glC('rgba(41,217,187,.4)'), curve: __glC('#29d9bb'), hold: __glC('#7d8ca5'),
    knob: __glC('#fff'), end: __glC('#29d9bb'), rail: __glC('rgba(255,205,84,.55)'), lead: __glC('rgba(255,205,84,.75)'), ez: __glC('#ffcd54'), ezHeld: __glC('#fff'), ezEdge: __glC('rgba(10,14,20,.8)') });
  function sizes() {
    const neu = look(), d = neu ? clamp(window.devicePixelRatio || 1, 1, 4) : 1, w = canvas.clientWidth > 8 ? canvas.clientWidth : 320, h = canvas.clientHeight > 8 ? canvas.clientHeight : 320;
    const W = Math.round((laid ? w : 320) * d), H = Math.round((laid ? h : 320) * d), k = neu ? W / w : 1;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    if (neu && !inkOf) readInk();
    return neu ? { neu: neu, W: W, H: H, k: k, pad: Math.round((w < 230 ? 16 : w < 300 ? 20 : 29) * k), r: 6.25 * k, end: 5.75 * k, line: 2.25 * k, stalk: 1.4 * k, hair: Math.max(1, Math.round(k)), c: inkOf }
      : { neu: neu, W: W, H: H, k: 1, pad: 26, r: 9, end: 4, line: 3, stalk: 1.5, hair: 1, c: TODAY() };
  }
  function frame(ctx, M, lo, hi) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo < 1e-6) { lo = 0; hi = 1; }
    const W = M.W, H = M.H, p = M.pad, c = M.c, past = lo < -0.02 || hi > 1.02;
    const gx = x => p + x * (W - 2 * p), gy = y => (H - p) - ((y - lo) / (hi - lo)) * (H - 2 * p), at = v => Math.round(v) + (M.hair % 2 ? .5 : 0);
    const hair = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(at(x0), at(y0)); ctx.lineTo(at(x1), at(y1)); ctx.stroke(); };
    view = { lo: lo, hi: hi }; pts = []; pictures++;
    ctx.clearRect(0, 0, W, H);
    if (c.ground) { ctx.fillStyle = c.ground; ctx.fillRect(0, 0, W, H); }
    if (past) { ctx.fillStyle = c.band; ctx.fillRect(gx(0), gy(1), gx(1) - gx(0), gy(0) - gy(1)); }
    ctx.lineWidth = M.hair; ctx.strokeStyle = c.grid;
    for (let i = 1; i <= 4; i++) { hair(gx(i / 4), gy(lo), gx(i / 4), gy(hi)); if (i < 4) hair(gx(0), gy(i / 4), gx(1), gy(i / 4)); }
    ctx.strokeStyle = c.rule; hair(gx(0), gy(lo), gx(0), gy(hi));
    [0, 1].forEach(v => { ctx.strokeStyle = caught === v ? c.caught : past || !v ? c.rule : c.grid; hair(gx(0), gy(v), gx(1), gy(v)); });
    return { gx: gx, gy: gy, lo: lo, hi: hi };
  }
  function trace(ctx, M, g, fn, n, color) {
    let on = false; ctx.strokeStyle = color; ctx.lineWidth = M.line; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const y = fn(i / n); if (!Number.isFinite(y)) continue; const px = g.gx(i / n), py = g.gy(y); if (on) ctx.lineTo(px, py); else { ctx.moveTo(px, py); on = true; } }
    ctx.stroke();
  }
  function ends(ctx, M, g, color) {
    ctx.fillStyle = color;
    [[0, 0], [1, 1]].forEach(p => {
      const x = g.gx(p[0]), y = g.gy(p[1]), d = M.end; ctx.beginPath();
      if (M.neu) { ctx.moveTo(x, y - d); ctx.lineTo(x + d, y); ctx.lineTo(x, y + d); ctx.lineTo(x - d, y); ctx.closePath(); } else ctx.arc(x, y, d, 0, 7);
      ctx.fill();
    });
  }
  function leg(ctx, x0, y0, x1, y1, color, w, dash) { ctx.save(); if (dash) ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore(); }
  function knob(ctx, M, i, x, y, fill, edge) {
    if (M.neu) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(x, y, M.r + 2.25 * M.k, 0, 7); ctx.fill(); ctx.restore(); }
    ctx.beginPath(); ctx.arc(x, y, M.r, 0, 7); ctx.fillStyle = fill; ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke(); }
    if (M.neu && (drag ? drag.i === i : hot === i)) { ctx.beginPath(); ctx.arc(x, y, M.r + 4 * M.k, 0, 7); ctx.strokeStyle = M.c.ring; ctx.lineWidth = 1.5 * M.k; ctx.stroke(); }
    pts[i] = { x: x, y: y };
  }
  function tag(ctx, M, x, y, words) {
    const k = M.k, c = M.c; ctx.font = '600 ' + 12 * k + 'px ' + c.face;
    if (FM.faceSoon) FM.faceSoon(ctx.font, words, queueDraw);
    const w = ctx.measureText(words).width + 14 * k, h = 22 * k, m = ctx.measureText('0'), up = (m.actualBoundingBoxAscent || 8 * k) - (m.actualBoundingBoxDescent || 0);
    const l = clamp(x - w - 8 * k, 5 * k, M.W - w - 5 * k), t = y + 12 * k + h > M.H - 5 * k ? y - 12 * k - h : y + 12 * k;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(l, t, w, h, 6 * k); else ctx.rect(l, t, w, h);
    ctx.fillStyle = c.tag; ctx.fill(); ctx.strokeStyle = c.tagLine; ctx.lineWidth = M.hair; ctx.stroke();
    ctx.fillStyle = c.tagInk; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(words, l + 7 * k, t + (h + up) / 2);
  }
  function drawBez(ctx, M, b, v) {
    const g = frame(ctx, M, v.lo, v.hi), gx = g.gx, gy = g.gy, c = M.c;
    leg(ctx, gx(0), gy(0), gx(b[0]), gy(b[1]), c.stalk, M.stalk); leg(ctx, gx(1), gy(1), gx(b[2]), gy(b[3]), c.stalk, M.stalk);
    ctx.strokeStyle = c.curve; ctx.lineWidth = M.line; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(gx(0), gy(0)); ctx.bezierCurveTo(gx(b[0]), gy(b[1]), gx(b[2]), gy(b[3]), gx(1), gy(1)); ctx.stroke();
    ends(ctx, M, g, c.end);
    knob(ctx, M, 0, gx(b[0]), gy(b[1]), c.knob); knob(ctx, M, 1, gx(b[2]), gy(b[3]), c.knob);
    const i = drag ? (drag.mouse ? drag.i : -1) : hot;
    if (M.neu && i >= 0) tag(ctx, M, pts[i].x, pts[i].y, b[i * 2].toFixed(2) + ', ' + b[i * 2 + 1].toFixed(2));
  }
  function drawHold(ctx, M) {
    const g = frame(ctx, M, 0, 1), gx = g.gx, gy = g.gy;
    ctx.strokeStyle = M.c.hold; ctx.lineWidth = M.line; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(gx(0), gy(0)); ctx.lineTo(gx(1), gy(0)); ctx.lineTo(gx(1), gy(1)); ctx.stroke();
    ends(ctx, M, g, M.neu ? M.c.end : M.c.knob);
  }
  function fitOf(fn, ys) {
    let lo = 0, hi = 1; const take = y => { if (Number.isFinite(y)) { if (y < lo) lo = y; if (y > hi) hi = y; } };
    for (let i = 0; i <= 160; i++) take(fn(i / 160));
    (ys || []).forEach(take);
    if (lo >= -1e-6 && hi <= 1 + 1e-6) return { lo: 0, hi: 1 };
    const pad = (hi - lo) * 0.08; return { lo: lo - pad, hi: hi + pad };
  }
  function drawNamed(ctx, M, fn) {
    const v = fitOf(fn), g = frame(ctx, M, v.lo, v.hi); trace(ctx, M, g, fn, 200, M.c.curve); ends(ctx, M, g, M.c.end);
  }
  function drawEz(ctx, M, P, prm) {
    const at = (P.points || []).map(pt => pt.at(prm)), fn = x => P.fn(x, prm), fit = fitOf(fn, at.map(a => a.y));
    let v = fit;
    if (drag && at[drag.i]) v = opened(at[drag.i].y, at[drag.i].y);
    else if (glide) { const f = part(); v = { lo: mix(glide.from.lo, fit.lo, f), hi: mix(glide.from.hi, fit.hi, f) }; if (f >= 1) glide = null; }
    const g = frame(ctx, M, v.lo, v.hi), gx = g.gx, gy = g.gy, c = M.c;
    trace(ctx, M, g, fn, Math.max(160, Math.round(M.W / M.k * 1.5)), c.curve);
    ends(ctx, M, g, c.end);
    (P.points || []).forEach((pt, i) => {
      const a = at[i], px = gx(clamp(a.x, 0, 1)), py = gy(a.y);
      if (pt.rail === 'h') leg(ctx, gx(0), py, gx(1), py, c.rail, 1.2 * M.k, [4 * M.k, 4 * M.k]);
      else if (pt.rail) leg(ctx, px, gy(Math.max(v.lo, 0)), px, gy(Math.min(v.hi, 1.3)), c.rail, 1.2 * M.k, [4 * M.k, 4 * M.k]);
      else if (pt.stalk) leg(ctx, px, py, px, gy(P.fn(clamp(a.x, 0, 1), prm)), c.lead, 1.6 * M.k);
      knob(ctx, M, i, px, py, drag && drag.i === i ? c.ezHeld : c.ez, c.ezEdge);
    });
    shown = { bez: null, lo: v.lo, hi: v.hi };
  }
  function opened(lo, hi) { const w = drag.view; return (drag.view = { lo: Math.min(w.lo, lo), hi: Math.max(w.hi, hi) }); }
  const mix = (a, b, f) => a + (b - a) * f;
  function part() { const t = clamp((performance.now() - glide.t0) / 170, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function glideFrom(was) {
    glide = null; if (!was || !canvas || !canvas.isConnected || !look() || calm() || typeof requestAnimationFrame !== 'function') return;
    glide = { t0: performance.now(), from: was }; const step = () => { if (!glide) return; draw(); if (glide) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
  function draw() {
    if (!canvas || !cur.kfs.length) return;
    const M = sizes(), ctx = canvas.getContext('2d'), P = curPresetDef(), prm = curParams();
    if (P && prm) { drawEz(ctx, M, P, prm); return; }
    if (curIsHold()) { glide = null; shown = null; drawHold(ctx, M); return; }
    if (curIsCurve()) { glide = null; shown = null; drawNamed(ctx, M, FM.EASES[cur.kfs[0].e]); return; }
    let b = bezOf(cur.kfs[0]), v = bezView(b);
    if (drag) v = opened(v.lo, v.hi);
    else if (glide) {
      const f = part(), w = glide.from; v = { lo: mix(w.lo, v.lo, f), hi: mix(w.hi, v.hi, f) };
      if (w.bez) b = b.map((n, i) => mix(w.bez[i], n, f));
      if (f >= 1) glide = null;
    }
    drawBez(ctx, M, b, v); shown = { bez: b, lo: v.lo, hi: v.hi };
  }
  let queued = 0;
  function queueDraw() { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); }
  const OVER = { lo: -0.6, hi: 1.6, min: -1.5, max: 2.5 };
  let overOn = false, overAt = '', overMem = null, overLent = '';
  function overKept() { try { return localStorage.getItem('fm.easeOver') === '1'; } catch (e) { return false; } }
  function goesOver(kf) { if (!kf || kf.ez || kf.e === 'hold' || (!kf.bez && CURVE_EASES.indexOf(kf.e) >= 0)) return false; const b = bezOf(kf); return b[1] < -1e-6 || b[1] > 1 + 1e-6 || b[3] < -1e-6 || b[3] > 1 + 1e-6; }
  function anyOver() { return (cur._propKeys || []).some(k => { let p = null; try { p = cur.get(k); } catch (er) {} return !!(p && p.kf && p.kf.some(goesOver)); }); }
  function canOver() { return !!cur.kfs.length && !curPresetDef() && !curIsHold() && !curIsCurve(); }
  function bezView(b) { return overOn ? { lo: Math.min(OVER.lo, b[1], b[3]), hi: Math.max(OVER.hi, b[1], b[3]) } : { lo: 0, hi: 1 }; }
  function setOver(on) {
    if (noKeys() || !canOver()) return;
    done(); const was = shown; let changed = false;
    if (!on) {
      overMem = cur.kfs.filter(goesOver).map(kf => ({ kf: kf, e: kf.e, bez: kf.bez ? kf.bez.slice() : null, now: null }));
      overMem.forEach(m => { const b = bezOf(m.kf); b[1] = clamp(b[1], 0, 1); b[3] = clamp(b[3], 0, 1); m.kf.bez = b; m.kf.e = 'custom'; m.now = b.join(); changed = true; });
    } else if (overMem && overMem.length && overMem.every(m => cur.kfs.indexOf(m.kf) >= 0 && m.kf.e === 'custom' && m.kf.bez && m.kf.bez.join() === m.now && !m.kf.ez)) {
      overMem.forEach(m => { m.kf.e = m.e; if (m.bez) m.kf.bez = m.bez; else delete m.kf.bez; changed = true; }); overMem = null;
    }
    overOn = on; overLent = ''; try { localStorage.setItem('fm.easeOver', on ? '1' : '0'); } catch (e) {}
    if (changed) FM.requestRender();
    redraw(); glideFrom(was);
    if (changed && FM.history) FM.history.commit();
  }
  function glyphBox(cv, ink) {
    const neu = look(), s = neu ? Math.min(4, Math.max(2, Math.ceil(window.devicePixelRatio || 1))) : 1, ctx = cv.getContext('2d');
    if (cv.width !== 30 * s) { cv.width = 30 * s; cv.height = 22 * s; }
    const W = cv.width, H = cv.height, p = 4 * s, gx = x => p + x * (W - 2 * p), gy = y => (H - p) - y * (H - 2 * p);
    ctx.clearRect(0, 0, W, H); ctx.strokeStyle = ink || __glC('#c2cee0'); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (neu) { ctx.save(); ctx.globalAlpha = .28; ctx.lineWidth = s; [0, 1].forEach(v => { ctx.beginPath(); ctx.moveTo(gx(0) - s, gy(v)); ctx.lineTo(gx(1) + s, gy(v)); ctx.stroke(); }); ctx.restore(); }
    ctx.lineWidth = 2 * s; return { ctx: ctx, gx: gx, gy: gy };
  }
  function drawEzGlyph(cv, P, ink) {
    const g = glyphBox(cv, ink), ctx = g.ctx; ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const x = i / 60, y = clamp(P.fn(x, P.defaults), -0.25, 1.25), px = g.gx(x), py = g.gy(y); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke();
  }
  function drawGlyph(cv, key, ink) {
    const g = glyphBox(cv, ink), ctx = g.ctx, gx = g.gx, gy = g.gy; ctx.beginPath();
    if (key === 'hold') { ctx.moveTo(gx(0), gy(0)); ctx.lineTo(gx(1), gy(0)); ctx.lineTo(gx(1), gy(1)); }
    else {
      const b = FM.EASE_PRESETS[key], fn = CURVE_EASES.indexOf(key) >= 0 && FM.EASES && FM.EASES[key] ? FM.EASES[key] : x => FM.bezierAt(b[0], b[1], b[2], b[3], x);
      for (let i = 0; i <= 40; i++) { const x = i / 40, px = gx(x), py = gy(clamp(fn(x), -0.2, 1.2)); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    }
    ctx.stroke();
  }
  function pickKfs(getProp, propKeys) {
    const props = propKeys.filter(k => { const p = getProp(k); return FM.isAnimated(p) && p.kf.length >= 2; });
    const t = FM.time, picked = [];
    const eps = FM._halfFrame ? FM._halfFrame() : 1e-3;
    props.forEach(k => {
      const kf = getProp(k).kf;
      let idx = kf.findIndex(x => x.t >= t - eps);
      const ended = idx < 0;
      const notStarted = !ended && t < kf[0].t - eps;
      if (idx < 1) idx = (t <= kf[0].t + eps) ? 1 : kf.length - 1;
      if (idx > kf.length - 1) idx = kf.length - 1;
      picked.push({ k: k, kf: kf[idx], ended: ended, notStarted: notStarted });
    });
    const live = picked.filter(p => !p.ended && !p.notStarted);
    const ahead = picked.filter(p => p.notStarted);
    const use = live.length ? live : ahead.length ? ahead : picked;
    return { keys: use.map(p => p.k), kfs: use.map(p => p.kf) };
  }
  FM._easeModeProps = MODE_PROPS;
  FM._pickEaseKfs = pickKfs;
  function curEz() { return cur.kfs.length ? cur.kfs[0].ez : null; }
  function curFamKey() {
    const z = curEz();
    const F = z && FM.easeFamily ? FM.easeFamily(z.fam) : null;
    if (F && !F.bez) return z.fam;
    return curIsHold() ? 'steps' : 'bezier';
  }
  function curPresetDef() { const z = curEz(); return z && FM.easePreset ? FM.easePreset(z.fam, z.preset) : null; }
  function curParams() { const z = curEz(), P = curPresetDef(); return P ? Object.assign({}, P.defaults, z.p || {}) : null; }

  function applyEzPreset(famKey, presetKey) {
    if (noKeys()) return;
    const P = FM.easePreset(famKey, presetKey); if (!P) return;
    done(); overMem = null;
    cur.kfs.forEach(kf => {
      kf.ez = { fam: famKey, preset: presetKey, p: Object.assign({}, P.defaults) };
      delete kf.bez;
      kf.e = 'easeInOut';
    });
    glide = null; FM.requestRender(); redraw(); if (FM.history) FM.history.commit();
  }
  function applyFamily(famKey) {
    if (noKeys()) return;
    const F = FM.easeFamily(famKey); if (!F) return;
    done();
    if (F.bez) { cur.kfs.forEach(kf => { delete kf.ez; }); applyPreset('easeInOut'); return; }
    applyEzPreset(famKey, F.presets[0].key);
  }
  function setEzParams(np) { cur.kfs.forEach(kf => { if (kf.ez) kf.ez.p = Object.assign({}, np); }); }
  let _railFam = null;
  function buildPresetRail(famKey) {
    if (!presetWrap || _railFam === famKey) return;
    _railFam = famKey;
    presetWrap.innerHTML = '';
    const F = FM.easeFamily(famKey);
    if (!F || F.bez) {
      PRESETS.forEach(pr => {
        const b = document.createElement('button'); b.className = 'es-preset'; b._key = pr.key; b.title = pr.label;
        const cv = document.createElement('canvas'); cv.width = 30; cv.height = 22; b.appendChild(cv); drawGlyph(cv, pr.key); b._glyph = ink => drawGlyph(cv, pr.key, ink);
        b.addEventListener('click', () => applyPreset(pr.key));
        presetWrap.appendChild(b);
      });
      return;
    }
    F.presets.forEach(P => {
      const b = document.createElement('button'); b.className = 'es-preset'; b._key = P.key; b.title = P.label;
      const cv = document.createElement('canvas'); cv.width = 30; cv.height = 22; b.appendChild(cv); drawEzGlyph(cv, P); b._glyph = ink => drawEzGlyph(cv, P, ink);
      b.addEventListener('click', () => applyEzPreset(famKey, P.key));
      presetWrap.appendChild(b);
    });
    if (famKey === 'steps') {
      const b = document.createElement('button'); b.className = 'es-preset'; b._key = 'hold'; b.title = LEGACY_LABELS.hold;
      const cv = document.createElement('canvas'); cv.width = 30; cv.height = 22; b.appendChild(cv); drawGlyph(cv, 'hold'); b._glyph = ink => drawGlyph(cv, 'hold', ink);
      b.addEventListener('click', () => applyPreset('hold'));
      presetWrap.appendChild(b);
    }
  }
  let _clip = null;
  FM.graphClip = {
    read(kf) {
      if (!kf) return null;
      const g = { e: kf.e || null, bez: kf.bez ? kf.bez.slice() : null, ez: null };
      if (kf.ez) g.ez = { fam: kf.ez.fam, preset: kf.ez.preset, p: Object.assign({}, kf.ez.p || {}) };
      return g;
    },
    set(g) { _clip = g || null; },
    get() {
      if (!_clip) return null;
      return this.read({ e: _clip.e, bez: _clip.bez, ez: _clip.ez });
    },
    has() { return !!_clip; },
    clear() { _clip = null; },
    applyTo(kf, g) {
      if (!kf || !g) return false;
      if (g.ez) {
        kf.ez = { fam: g.ez.fam, preset: g.ez.preset, p: Object.assign({}, g.ez.p || {}) };
        delete kf.bez;
        kf.e = g.e && g.e !== 'custom' ? g.e : 'easeInOut';
        return true;
      }
      delete kf.ez;
      if (g.bez) { kf.bez = g.bez.slice(); kf.e = 'custom'; return true; }
      delete kf.bez;
      kf.e = g.e || 'easeInOut';
      return true;
    },
  };

  function syncClipUI() {
    if (pasteBtn) pasteBtn.classList.toggle('is-armed', FM.graphClip.has());
  }
  function applyBez(bez) { cur.kfs.forEach(kf => { kf.bez = bez.slice(); kf.e = 'custom'; delete kf.ez; }); }
  function applyPreset(key) {
    if (noKeys()) return;
    done(); overMem = null; const was = shown;
    cur.kfs.forEach(kf => { kf.e = key; delete kf.bez; delete kf.ez; });
    FM.requestRender(); redraw(); glideFrom(was); if (FM.history) FM.history.commit();
  }
  function curIsHold() { return cur.kfs.length && cur.kfs[0].e === 'hold'; }
  function curIsCurve() { return cur.kfs.length && !cur.kfs[0].bez && CURVE_EASES.indexOf(cur.kfs[0].e) >= 0; }
  let _inkWait = 0;
  function inkFams() {
    if (!famWrap || !(FM.newLook && FM.newLook.on && FM.newLook.on())) return;
    if (!famWrap.isConnected) {
      if (!_inkWait) _inkWait = requestAnimationFrame(() => { _inkWait = 0; if (famWrap && famWrap.isConnected) inkFams(); });
      return;
    }
    [].concat([].slice.call(famWrap.children), presetWrap ? [].slice.call(presetWrap.children) : []).forEach(b => {
      if (!b._glyph) return;
      const ink = getComputedStyle(b.querySelector('.es-fam-lbl') || b).color;
      if (ink && ink !== b._ink) { b._ink = ink; b._glyph(ink); }
    });
  }
  function dimRails(off) {
    [famWrap, loopBtn, copyBtn, pasteBtn].forEach(b => { if (b) b.style.opacity = off ? '.4' : ''; });
    [famWrap, presetWrap].forEach(w => { if (w) [].forEach.call(w.children, b => dimOne(b, off)); });
    [loopBtn, copyBtn, pasteBtn, overBtn].forEach(b => dimOne(b, off));
    if (overBtn) overBtn.style.opacity = off && overBtn.parentNode === famWrap ? '1' : '';
  }
  function dimOne(b, off) { if (!b) return; b.classList.toggle('dim', off); if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }
  function howTo() {
    const one = !!cur.get && (cur._propKeys || []).some(k => FM.isAnimated(cur.get(k)));
    return one ? 'Needs a second keyframe' : 'Needs two keyframes';
  }
  function noKeys() {
    if (cur.kfs.length) return false;
    if (FM.toast) FM.toast(howTo());
    return true;
  }
  function namedKey(kf) {
    if (!kf || kf.ez) return null;
    if (!kf.bez) return kf.e || 'linear';
    const p = PRESETS.filter(q => FM.EASE_PRESETS[q.key].every((v, i) => Math.abs(v - kf.bez[i]) < 0.005))[0]; return p ? p.key : null;
  }
  const LOOPS = { none: 'Loop: off', cycle: 'Loop: cycle', pingpong: 'Loop: ping-pong' };
  function drawn(inner) { return '<svg class="es-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; }
  function loopFace(m) { return m === 'pingpong' ? (look() ? drawn('<path d="M4.5 9h15M16 5.5L19.5 9M19.5 15h-15M8 18.500L4.5 15"/>') : '&#8644;') : (look() && FM.REPEAT_ICO ? drawn(FM.REPEAT_ICO) : '&#8635;'); }
  function redraw() { sync(); draw(); }
  let said = '';
  const markOf = () => cur.kfs.map(kf => [kf.e, kf.bez ? kf.bez.join() : '', kf.ez ? JSON.stringify(kf.ez) : ''].join('|')).join('/') + '#' + (cur.get && cur.keys.length ? (cur.get(cur.keys[0]) || {}).loopMode || 'none' : '');
  function sync() {
    if (!canvas) return;
    readInk(); said = markOf();
    if (!cur.kfs.length) { hint.textContent = howTo(); hint.style.display = ''; canvas.style.display = 'none'; presetWrap.style.opacity = '.4'; dimRails(true); if (carLabel) carLabel.textContent = ''; if (overBtn) { overBtn.classList.remove('on'); overBtn.setAttribute('aria-checked', 'false'); } overRoom(false); return; }
    hint.style.display = 'none'; canvas.style.display = ''; presetWrap.style.opacity = '1'; dimRails(false);
    const pair = cur.kfs.map(kf => kf.t).join() || '-';
    if (cur.kfs.some(goesOver)) { if (!overOn || overLent) { overOn = true; overLent = pair; } } else if (overLent && (overLent === pair || !anyOver())) { overLent = ''; overOn = false; }
    const Pdef = curPresetDef();
    const famKey = curFamKey();
    if (famWrap) [].forEach.call(famWrap.children, b => { if (b._key) b.classList.toggle('on', b._key === famKey); });
    buildPresetRail(famKey);
    const activeKey = Pdef ? Pdef.key : (curIsHold() ? 'hold' : namedKey(cur.kfs[0]));
    [].forEach.call(presetWrap.children, b => b.classList.toggle('on', b._key === activeKey));
    inkFams();
    if (carLabel) carLabel.textContent = Pdef ? Pdef.label : LEGACY_LABELS[activeKey] || (PRESETS.find(p => p.key === activeKey) || {}).label || 'Custom';
    if (carLabel && canvas && canvas.parentNode && canvas.parentNode.dataset) canvas.parentNode.dataset.name = carLabel.textContent;
    if (loopBtn) {
      const fp = cur.get && cur.keys.length ? cur.get(cur.keys[0]) : null, lm = (fp && fp.loopMode) || 'none', t = LOOPS[lm] || LOOPS.none;
      loopBtn.classList.toggle('on', lm !== 'none'); loopBtn.title = t; loopBtn.setAttribute('aria-label', t);
      if (loopBtn._face !== lm) { loopBtn._face = lm; loopBtn.innerHTML = loopFace(lm); }
    }
    if (overBtn) { const can = canOver(); dimOne(overBtn, !can); overBtn.classList.toggle('on', can && overOn); overBtn.setAttribute('aria-checked', can && overOn ? 'true' : 'false'); }
    overRoom(canOver() && overOn);
  }
  function overRoom(on) {
    if (!wrapEl || wrapEl.classList.contains('es-over-on') === on) return;
    wrapEl.classList.toggle('es-over-on', on);
    if (wrapEl.isConnected && FM._hugSeam && FM._hugSeam.redock) FM._hugSeam.redock();
  }
  function perPx() { const w = canvas.clientWidth, h = canvas.clientHeight; return { x: w > 0 ? canvas.width / w : 1, y: h > 0 ? canvas.height / h : 1 }; }
  function nearest(e, reach) {
    const r = canvas.getBoundingClientRect(), s = perPx(), mx = (e.clientX - r.left - (canvas.clientLeft || 0)) * s.x, my = (e.clientY - r.top - (canvas.clientTop || 0)) * s.y;
    let best = -1, bd = reach * Math.max(s.x, s.y);
    pts.forEach((q, i) => { const d = Math.hypot(q.x - mx, q.y - my); if (d <= bd) { bd = d; best = i; } });
    return best;
  }
  function take(e) {
    if (!cur.kfs.length || e.button > 0) return;
    if (drag && drag.cv === canvas && (!e.isPrimary || (e.pointerId !== drag.id && gripped()))) { e.preventDefault(); return; }
    if (drag) letGo();
    glide = null; draw();
    const i = nearest(e, 1e6); if (i < 0) return;
    e.preventDefault();
    const M = sizes(), s = perPx(), P = curPresetDef(), b = P ? null : bezOf(cur.kfs[0]), a = P ? P.points[i].at(curParams()) : null;
    drag = { id: e.pointerId, i: i, mouse: e.pointerType === 'mouse', x0: e.clientX, y0: e.clientY, at: P ? { x: a.x, y: a.y } : { x: b[i * 2], y: b[i * 2 + 1] }, view: { lo: view.lo, hi: view.hi },
      sx: s.x / (M.W - 2 * M.pad), sy: (view.hi - view.lo) * s.y / (M.H - 2 * M.pad), on: false, cv: canvas, lent: overLent, mem: overMem,
      kept: cur.kfs.map(kf => ({ kf: kf, e: kf.e, bez: kf.bez ? kf.bez.slice() : null, ez: kf.ez ? JSON.parse(JSON.stringify(kf.ez)) : null })) };
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    canvas.style.cursor = 'grabbing'; draw();
  }
  function gripped() { try { return canvas.hasPointerCapture(drag.id); } catch (er) { return false; } }
  function live(kf) { return (cur._propKeys || []).some(k => { let p = null; try { p = cur.get(k); } catch (er) {} return !!(p && p.kf && p.kf.indexOf(kf) >= 0); }); }
  function holds() { return drag.cv === canvas && canvas.isConnected && drag.kept.every(m => cur.kfs.indexOf(m.kf) >= 0 && live(m.kf)); }
  function done() { if (drag) letGo(); }
  function cancelDrag() {
    if (!drag) return;
    const was = drag; drag = null; caught = null; hot = -1; glide = null; if (canvas) canvas.style.cursor = '';
    if (was.on) {
      overLent = was.lent; overMem = was.mem;
      was.kept.forEach(m => { const kf = m.kf; if (m.e === undefined) delete kf.e; else kf.e = m.e; if (m.bez) kf.bez = m.bez; else delete kf.bez; if (m.ez) kf.ez = m.ez; else delete kf.ez; });
      FM.requestRender();
    }
    if (was.late) pickNow();
    if (canvas && canvas.isConnected) redraw();
  }
  function moveTo(e) {
    if (!drag) { if (canvas && e.target === canvas && e.pointerType === 'mouse' && cur.kfs.length) { const i = nearest(e, 16); if (i !== hot) { hot = i; canvas.style.cursor = i < 0 ? '' : 'grab'; draw(); } } return; }
    if (e.pointerId !== drag.id) return;
    if (!holds()) { cancelDrag(); return; }
    if (drag.mouse && e.buttons === 0) { letGo(); return; }
    let dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.on) {
      const d = Math.hypot(dx, dy), slop = drag.mouse ? 1.5 : 4; if (d < slop) return;
      drag.on = true; overMem = null; overLent = ''; drag.x0 += dx / d * slop; drag.y0 += dy / d * slop; dx = e.clientX - drag.x0; dy = e.clientY - drag.y0;
    }
    const x = clamp(drag.at.x + dx * drag.sx, 0, 1); let y = drag.at.y - dy * drag.sy;
    const P = curPresetDef(), prm = curParams();
    if (P && prm) { if (!P.points[drag.i]) { cancelDrag(); return; } setEzParams(Object.assign({}, prm, P.points[drag.i].drag(prm, x, y))); }
    else {
      if (!cur.kfs.length) return;
      y = overOn ? clamp(y, OVER.min, OVER.max) : clamp(y, 0, 1); caught = null;
      if (overOn && (!FM._magnetOn || FM._magnetOn())) [0, 1].forEach(l => { if (Math.abs(y - l) < 5 * drag.sy) { y = l; caught = l; } });
      const b = bezOf(cur.kfs[0]); b[drag.i * 2] = r3(x); b[drag.i * 2 + 1] = r3(y); applyBez(b);
    }
    FM.requestRender(); queueDraw();
    const kf = cur.kfs[0]; if (drag.name !== (drag.name = String(namedKey(kf)))) sync();
  }
  function letGo(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (!holds()) { cancelDrag(); return; }
    const was = drag; drag = null; caught = null; if (!was.mouse) hot = -1; if (canvas) canvas.style.cursor = hot < 0 ? '' : 'grab';
    if (was.on && FM.history) FM.history.commit();
    const from = shown; if (was.late) pickNow();
    redraw(); if (was.on && from && shown && (Math.abs(from.lo - shown.lo) > 1e-6 || Math.abs(from.hi - shown.hi) > 1e-6)) glideFrom(from);
  }
  window.addEventListener('pointermove', moveTo);
  window.addEventListener('pointerup', letGo);
  window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) cancelDrag(); });
  FM.graphEditor = {
    isActive: function () { return drag !== null; },
    left: function () { if (drag && !(canvas && canvas.isConnected)) cancelDrag(); },
    layerId: function () { return (cur && cur.layer && cur.layer.id) || null; },
    stop: function () { if (drag) { cancelDrag(); return; } caught = null; hot = -1; glide = null; if (canvas) canvas.style.cursor = ''; redraw(); },
    _state: function () { return { drag: drag && { i: drag.i, on: drag.on }, over: overOn, view: { lo: view.lo, hi: view.hi }, pts: pts.map(p => ({ x: p.x, y: p.y })), hot: hot, caught: caught, gliding: !!glide, pictures: pictures }; },
  };

  let ro = null;
  function seatOver() {
    if (!overBtn || !famWrap || !famWrap.parentNode) return;
    const beside = look() && (window.innerWidth <= 700 || FM.fullEditor()), inRow = overBtn.parentNode === famWrap;
    if (beside && (inRow || !overBtn.parentNode)) famWrap.after(overBtn); else if (!beside && !inRow) famWrap.appendChild(overBtn);
  }
  window.addEventListener('resize', () => { if (wrapEl && wrapEl.isConnected) seatOver(); });

  function buildEditorDom() {
    if (drag) {
      if (drag.kept.every(m => live(m.kf))) { const mine = drag.kept.map(m => m.kf); if (mine.length !== cur.kfs.length || mine.some((kf, i) => kf !== cur.kfs[i])) { cur.kfs = mine; drag.late = true; } }
      else cancelDrag();
    }
    const wrap = wrapEl = document.createElement('div'); wrap.className = 'es-inline';

    const main = document.createElement('div'); main.className = 'es-main';
    const gwrap = document.createElement('div'); gwrap.className = 'es-graph';
    canvas = document.createElement('canvas'); canvas.className = 'es-canvas'; canvas.width = 320; canvas.height = 320; if (drag) { drag.cv = canvas; canvas.style.cursor = 'grabbing'; }
    hint = document.createElement('div'); hint.className = 'es-hint'; hint.style.display = 'none';
    canvas.addEventListener('pointerdown', take);
    canvas.addEventListener('pointerleave', () => { if (!drag && hot >= 0) { hot = -1; canvas.style.cursor = ''; draw(); } });
    hot = -1; glide = null; shown = null;
    if (ro) ro.disconnect(); ro = null;
    if (look() && typeof ResizeObserver === 'function') { const cv = canvas; ro = new ResizeObserver(() => { if (cv === canvas && cv.isConnected) { readInk(); draw(); } }); ro.observe(cv); }
    gwrap.append(canvas, hint);

    presetWrap = document.createElement('div'); presetWrap.className = 'es-presets';
    _railFam = null;
    famWrap = document.createElement('div'); famWrap.className = 'es-fams';
    (FM.EASE_FAMILIES || []).forEach(F => {
      const b = document.createElement('button'); b.className = 'es-fam'; b._key = F.key; b.title = F.label;
      const cv = document.createElement('canvas'); cv.width = 30; cv.height = 22; b.appendChild(cv);
      b._glyph = ink => { if (F.bez) drawGlyph(cv, 'easeInOut', ink); else drawEzGlyph(cv, F.presets[0], ink); };
      b._glyph();
      b.appendChild(Object.assign(document.createElement('span'), { className: 'es-fam-lbl', textContent: F.label }));
      b.addEventListener('click', () => { if (!cur.kfs.length || curFamKey() !== F.key) applyFamily(F.key); });
      famWrap.appendChild(b);
    });
    overBtn = document.createElement('button'); overBtn.className = 'es-over'; overBtn.textContent = 'Overshoot'; overBtn.title = 'Overshoot'; overBtn.setAttribute('role', 'switch');
    overBtn.addEventListener('click', () => setOver(!overOn));
    const side = document.createElement('div'); side.className = 'es-side';
    carLabel = document.createElement('div'); carLabel.className = 'es-car-label';
    const neuLook = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
    loopBtn = document.createElement('button'); loopBtn.className = 'es-loop'; loopBtn._face = 'none'; loopBtn.innerHTML = loopFace('none'); loopBtn.title = LOOPS.none;
    loopBtn.addEventListener('click', () => {
      if (noKeys()) return;
      done();
      const order = ['none', 'cycle', 'pingpong'];
      const first = cur.get(cur.keys[0]);
      const next = order[(order.indexOf((first && first.loopMode) || 'none') + 1) % order.length];
      cur.keys.forEach(k => { const p = cur.get(k); if (FM.isAnimated(p)) p.loopMode = next; });
      FM.requestRender(); redraw(); if (FM.history) FM.history.commit();
    });
    copyBtn = document.createElement('button'); copyBtn.className = 'es-loop es-clip';
    if (neuLook) copyBtn.innerHTML = drawn('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>');
    else copyBtn.textContent = '⧉';
    copyBtn.title = 'Copy this graph';
    copyBtn.addEventListener('click', () => {
      const g = FM.graphClip.read(cur.kfs[0]);
      if (!g) { if (FM.toast) FM.toast('Nothing to copy from this graph'); return; }
      FM.graphClip.set(g);
      if (FM.toast) FM.toast('Graph copied');
      syncClipUI();
    });
    pasteBtn = document.createElement('button'); pasteBtn.className = 'es-loop es-clip';
    if (neuLook) pasteBtn.innerHTML = drawn('<path d="M9 4.5H7A1.5 1.5 0 0 0 5.5 6v13A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-2"/><rect x="9" y="3" width="6" height="3" rx="1"/><path d="M8.5 16.5c3.5 0 3.5-6 7-6"/>');
    else pasteBtn.textContent = '⇥';
    pasteBtn.title = 'Paste the copied graph';
    pasteBtn.addEventListener('click', () => {
      const g = FM.graphClip.get();
      if (!g) { if (FM.toast) FM.toast('No graph copied yet'); return; }
      if (!cur.kfs.length) { if (FM.toast) FM.toast('This property has no keyframes to paste onto'); return; }
      done(); overMem = null; const was = shown;
      cur.kfs.forEach(kf => FM.graphClip.applyTo(kf, g));
      _railFam = null;
      FM.requestRender(); redraw(); glideFrom(was);
      if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast('Graph pasted');
    });
    const sideBtns = document.createElement('div'); sideBtns.className = 'es-side-btns';
    sideBtns.append(loopBtn, copyBtn, pasteBtn);
    syncClipUI();
    side.append(carLabel, sideBtns);
    main.append(gwrap, side);
    wrap.append(main, famWrap, presetWrap); seatOver();
    return wrap;
  }

  function pickNow() { const p = pickKfs(cur.get, cur._propKeys); cur.keys = p.keys; cur.kfs = p.kfs; }
  function overFor() { const k = ((FM.storage && FM.storage.openProjectId && FM.storage.openProjectId()) || '') + '|' + ((cur.layer && cur.layer.id) || '') + '|' + cur.mode + '|' + (cur._propKeys || []).join() + '|' + cur.at; if (k !== overAt) { overAt = k; overOn = overKept(); overMem = null; overLent = ''; } }
  FM.buildEasingEditor = function (layer, mode) {
    cur.layer = layer; cur.mode = mode || 'all'; cur.at = '';
    cur.get = k => layer.transform[k];
    cur._propKeys = MODE_PROPS[cur.mode] || MODE_PROPS.all;
    pickNow(); overFor();
    const dom = buildEditorDom();
    redraw();
    return dom;
  };
  FM.refreshEasing = function () {
    if (!canvas || !cur.get || !cur._propKeys || !document.contains(canvas)) return;
    if (drag) { drag.late = true; return; }
    const was = cur.kfs; pickNow();
    if (was.length === cur.kfs.length && was.every((kf, i) => kf === cur.kfs[i]) && markOf() === said) return;
    glide = null; redraw();
  };
  FM.buildEasingEditorFor = function (layer, getProp, propKeys, label, at) {
    cur.layer = layer; cur.mode = label || 'prop'; cur.at = at == null ? '' : String(at);
    cur.get = getProp;
    cur._propKeys = propKeys;
    pickNow(); overFor();
    const dom = buildEditorDom();
    redraw();
    return dom;
  };
  FM.openEasingCurve = function (layer, mode) { FM._mtEasing = true; if (mode) FM._mtMode = mode; if (FM.inspector) FM.inspector.refresh(); };
  FM.closeEasingCurve = function () { FM._mtEasing = false; if (FM.inspector) FM.inspector.refresh(); };
})(window.FM);
