window.FM = window.FM || {};
(function (FM) {
  'use strict';
  function carried(dv, m0, m1, L) { if (Math.abs(dv) < 1e-9) return [0, 0]; const c = y => Math.min(2.5, Math.max(-1.5, y)); return [3 * dv * c(m0 * L / (3 * dv)) / L, 3 * dv * (1 - c(1 - m1 * L / (3 * dv))) / L]; }
  const RAMP = 0.034, PAUSE = 0.12;
  const between = (a, b, t, k) => { k = k || 1; const from = b.t - a.t > PAUSE * k ? b.t - RAMP * k : a.t; return b.t > from ? Math.min(1, Math.max(0, (t - from) / (b.t - from))) : 1; };
  function fitTake(samples, tol, opt) {
    opt = opt || {}; const pace = opt.pace || 1, SM = (opt.smooth == null ? 0.04 : opt.smooth) * pace, GAP = (opt.gap || 0.045) * pace, S = samples.filter(s => isFinite(s.t) && s.v.every(isFinite)).sort((a, b) => a.t - b.t);
    if (!S.length) return [];
    const D = S[0].v.length, F = opt.fps || 0, T0 = F ? opt.from : S[0].t, T1 = F ? opt.to : S[S.length - 1].t, HZ = 120, on = F ? Math.max(1, Math.round(HZ / F)) : 1, n = F ? on * Math.max(1, Math.round((T1 - T0) * F)) : Math.max(1, Math.round((T1 - T0) * HZ)), h = (T1 - T0) / n || 1 / HZ;
    const x = [], rest = []; let k = 0;
    for (let i = 0; i <= n; i++) {
      const t = T0 + i * h; while (k < S.length - 2 && S[k + 1].t <= t) k++;
      const a = S[k], b = S[Math.min(k + 1, S.length - 1)], u = between(a, b, t, pace); rest.push(b.t - a.t > 0.25 * pace && !u);
      x.push(!i ? S[0].v.slice() : i === n ? S[S.length - 1].v.slice() : a.v.map((q, d) => q + (b.v[d] - q) * u));
    }
    const free = new Array(rest.length).fill(Infinity); for (let i = 0, c = Infinity; i < free.length; i++) free[i] = c = rest[i] ? 0 : c + 1; for (let i = free.length - 1, c = Infinity; i >= 0; i--) free[i] = Math.min(free[i], c = rest[i] ? 0 : c + 1);
    const w = Math.max(2, Math.round(SM * 2.4 / h)), v1 = [], y = x.map((_, i) => {
      const r = Math.min(w, i, x.length - 1 - i, free[i]), A = new Array(D).fill(0), B = A.slice(), C = A.slice(); let S0 = 0, S2 = 0, S4 = 0;
      if (r < 2) { v1.push(null); return x[i].slice(); }
      for (let j = -r; j <= r; j++) { const s = j * h, g = Math.exp(-0.5 * Math.pow(s / SM, 2)), s2 = s * s; S0 += g; S2 += g * s2; S4 += g * s2 * s2; for (let d = 0; d < D; d++) { const q = x[i + j][d]; A[d] += q * g; B[d] += q * g * s; C[d] += q * g * s2; } }
      v1.push(B.map(q => q / S2)); return A.map((q, d) => (S4 * q - S2 * C[d]) / (S0 * S4 - S2 * S2));
    });
    const N = y.length, dist = (a, b) => { let s = 0; for (let d = 0; d < D; d++) s += (a[d] - b[d]) * (a[d] - b[d]); return Math.sqrt(s); };
    const step = Math.max(1, Math.round(0.03 * pace / h)), slope = i => { if (v1[i]) return v1[i]; const a = Math.max(0, i - step), b = Math.min(N - 1, i + step); return b > a ? y[a].map((q, d) => (y[b][d] - q) / ((b - a) * h)) : y[i].map(() => 0); };
    const still = i => { const m = slope(i); return Math.sqrt(m.reduce((s, q) => s + q * q, 0)) < tol * 1.6; };
    const M = i => (i === 0 || i === N - 1 || rest[i] || still(i)) ? y[i].map(() => 0) : slope(i);
    const at = (i, j, a, b, q) => { const L = (j - i) * h, u = (q - i) / (j - i), u2 = u * u, u3 = u2 * u; return y[i].map((p, d) => p * (2 * u3 - 3 * u2 + 1) + a[d] * L * (u3 - 2 * u2 + u) + y[j][d] * (3 * u2 - 2 * u3) + b[d] * L * (u3 - u2)); };
    const worst = (i, j) => { const a = M(i).slice(), b = M(j).slice(); for (let d = 0; d < D; d++) [a[d], b[d]] = carried(y[j][d] - y[i][d], a[d], b[d], (j - i) * h); let e = 0, w = i; for (let q = i + 1; q < j; q++) { const d = dist(at(i, j, a, b, q), y[q]); if (d > e) { e = d; w = q; } } return { e, w }; };
    const gap = F ? on * Math.max(1, Math.round(GAP * F)) : Math.max(2, Math.round(GAP / h)), keys = [0, N - 1], work = N > 1 ? [[0, N - 1]] : [];
    while (work.length) { const [i, j] = work.pop(), r = worst(i, j); if (r.e <= tol || j - i < 2 * gap) continue; const m = Math.min(j - gap, Math.max(i + gap, on * Math.round(r.w / on))); keys.push(m); work.push([i, m], [m, j]); }
    keys.sort((a, b) => a - b);
    const cost = q => q > 0 && q < keys.length - 1 ? worst(keys[q - 1], keys[q + 1]).e : Infinity, C = keys.map((_, q) => cost(q));
    for (;;) { let b = 0; for (let q = 1; q < C.length - 1; q++) if (C[q] <= tol && (!b || C[q] < C[b])) b = q; if (!b) break; keys.splice(b, 1); C.splice(b, 1); C[b - 1] = cost(b - 1); C[b] = cost(b); }
    return keys.filter((q, i) => !i || q !== keys[i - 1]).map(i => ({ t: T0 + i * h, v: y[i].slice(), m: M(i) }));
  }
  function takeAt(K, t) {
    if (!K.length) return null; if (t <= K[0].t) return K[0].v.slice(); const z = K[K.length - 1]; if (t >= z.t) return z.v.slice();
    let i = 0; while (K[i + 1].t < t) i++; const a = K[i], b = K[i + 1], L = b.t - a.t, u = (t - a.t) / L, u2 = u * u, u3 = u2 * u;
    return a.v.map((p, d) => { const [m0, m1] = carried(b.v[d] - p, a.m[d], b.m[d], L); return p * (2 * u3 - 3 * u2 + 1) + m0 * L * (u3 - 2 * u2 + u) + b.v[d] * (3 * u2 - 2 * u3) + m1 * L * (u3 - u2); });
  }
  function easeOf(a, b, d) { const dv = b.v[d] - a.v[d], L = b.t - a.t; if (Math.abs(dv) < 1e-9) return null; const [m0, m1] = carried(dv, a.m[d], b.m[d], L); return [1 / 3, m0 * L / (3 * dv), 2 / 3, 1 - m1 * L / (3 * dv)]; }
  const GROUPS = [
    { keys: ['x', 'y', 'z'], tol: P => 7 * Math.min(P.width || 1080, P.height || 1080) / 1080 },
    { keys: ['rotation', 'rotationX', 'rotationY'], tol: () => 1.1 },
    { keys: ['scale', 'scaleX', 'scaleY'], tol: () => 0.012 },
    { keys: ['skewX', 'skewY'], tol: () => 0.7 },
  ];
  const DEF = { x: 0, y: 0, z: 0, rotation: 0, rotationX: 0, rotationY: 0, scale: 1, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 };
  const KEYS = Object.keys(DEF), bySize = k => k.indexOf('scale') === 0;

  let state = 'idle';
  let rec = null;
  let replay = null;
  let timer = 0, num = 0, muted = false, own = false, overlay = null;
  let host = { panel: null, btn: null, ct: null, page: '', layer: null };
  const pageNow = () => [FM._mtMode || 'move', FM._mtAxis || 'xy', FM._mtLink !== false].join();

  const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const r4 = v => Math.round(v * 10000) / 10000;
  const lookOn = () => !!(FM.newLook && FM.newLook.on && FM.newLook.on());
  const project = () => (FM.scene && FM.scene.project) || {};
  const active = () => state === 'count' || state === 'rec', layerOf = id => FM.layerById(FM.scene, id);
  function seam() { const c = FM.perform._count; return typeof c === 'number' ? { ms: c, speed: 1 } : Object.assign({ ms: 560, speed: 1 }, c || {}); }
  function clock(t0, wall0, phase, t) {
    const c = seam(), said = typeof c.clock === 'function' ? c.clock(t0, phase) : null;
    if (typeof said === 'number' && isFinite(said)) return said;
    return c.speed !== 1 ? t0 + (performance.now() - wall0) / 1000 * c.speed : t;
  }
  const origVal = (r, k, t) => (r.orig[k] == null ? DEF[k] : FM.evalProp(r.orig[k], t));
  function snapTime(t) { const s = FM.snapKfTime(t), D = project().duration; return Math.max(0, D > 0 ? Math.min(D, s) : s); }

  function to(s) { state = s; }
  const goesOnce = () => state === 'rec' || state === 'replay';
  function mute(on) { if (on === muted || !FM.history) return; muted = on; if (on) FM.history.mute(); else { FM.history.unmute(); FM.history.commit(); } }
  function transport(fn) { const was = own; own = true; try { fn(); } finally { own = was; } }
  const go = () => transport(() => FM.play());
  const halt = () => { if (FM.playing || FM._reviewing) transport(() => FM.pause()); };
  const hands = new Set(); let at = null, spent = null;
  const onTimeline = e => !!(e.target && e.target.closest && e.target.closest('#timeline'));
  function hand(e) {
    at = e; setTimeout(() => { if (at === e) at = null; }, 0);
    if (e.type !== 'pointerdown') { hands.delete(e.pointerId); return; }
    if (active() && !onPage()) {
      const L = layerOf(rec.layerId), shut = !!L && !free(L) && !!(e.target && e.target.closest && e.target.closest('#inspector')); stop({ noReplay: true });
      if (shut) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if (state === 'count' && onTimeline(e)) cancel();
    const first = e.isPrimary || !hands.size; stepped = false;
    if (first) { hands.clear(); spent = null; }
    hands.add(e.pointerId); if (rec) { rec.early = false; rec.off = {}; if (first) { rec.org = {}; rec.anew = {}; } else Object.keys(rec.org).forEach(k => { rec.anew[k] = true; }); }
  }
  ['pointerdown', 'pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, hand, true));
  window.addEventListener('wheel', e => { if (state === 'count' && !e.ctrlKey && !e.metaKey && onTimeline(e)) cancel(); }, { capture: true, passive: true });
  ['wheel', 'keydown'].forEach(n => window.addEventListener(n, () => { if (!hands.size) stepped = true; }, { capture: true, passive: true }));
  const onPicture = type => !!(at && at.type === type && at.target && at.target.closest && at.target.closest('#canvas-wrap'));
  function letGo(r) { const now = performance.now(); spent = hands.size || now - r.lastCap < 120 ? { id: r.layerId, last: now } : null; }
  const set = k => { const v = FM.settings && FM.settings.get ? +FM.settings.get(k) : 0; return k === 'recMuch' ? v || 100 : v || 0; };
  let exact = 0, stepped = false;
  function exactly(fn) { exact++; try { return fn(); } finally { exact--; } }
  function share(key, value, from) {
    if (rec.much === 1) return value;
    const last = rec.came[key]; rec.came[key] = value;
    if (exact || stepped) { delete rec.org[key]; return value; }
    if (rec.anew[key]) { delete rec.anew[key]; if (Math.abs(value - last) >= Math.abs(value - from)) delete rec.org[key]; }
    if (!(key in rec.org)) rec.org[key] = from;
    const o = rec.org[key], most = key === 'skewX' || key === 'skewY' ? 80 : key === 'rotationX' || key === 'rotationY' ? 180 : Infinity;
    if (bySize(key)) return o > 1e-3 ? (value > 0 ? o * Math.pow(value / o, rec.much) : 0) : Math.max(0, o + (value - o) * rec.much);
    return Math.max(-most, Math.min(most, o + (value - o) * rec.much));
  }
  function paceBack(r) { if (r.set && FM.previewRate === r.set && r.set !== r.was) FM.setPreviewRate(r.was); r.set = 0; }

  function takeTime() { return Math.max(rec.lastT, Math.min(rec.end, clock(rec.t0, rec.wall0, 'rec', FM.playing ? FM.clockNow() : FM.time) || 0)); }
  function dropTrail() { if (overlay) overlay.remove(); overlay = null; }
  function trailTo(t) {
    if (rec.layer.type === 'camera') return;
    let x = rec.touched.x ? rec.live.x : origVal(rec, 'x', t), y = rec.touched.y ? rec.live.y : origVal(rec, 'y', t);
    if (rec.groupOff) { x += rec.groupOff.x; y += rec.groupOff.y; }
    const M = rec.layer.parent && FM.parentChainMatrix ? FM.parentChainMatrix(rec.layer, t, FM.scene, true) : null, p = M ? { x: M.a * x + M.c * y + M.e, y: M.b * x + M.d * y + M.f } : { x: x, y: y };
    const T = rec.trail, z = T[T.length - 1]; if (z && Math.hypot(p.x - z.x, p.y - z.y) < 0.5) return;
    T.push(p); if (T.length > 1600) rec.trail = T.filter((_, i) => i % 2 === 0 || i > 1200);
  }
  function drawTrail() {
    const cv = document.getElementById('preview'), T = rec.trail; if (T.length < 2 || !cv || !cv.parentElement) return;
    if (!overlay) { overlay = document.createElement('canvas'); overlay.id = 'pf-overlay'; overlay.setAttribute('aria-hidden', 'true'); }
    if (overlay.parentElement !== cv.parentElement) cv.parentElement.appendChild(overlay);
    const r = FM.placeOverlayOnCanvas(overlay, cv), dpr = window.devicePixelRatio || 1; if (!(r.width > 0 && r.height > 0)) return;
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr)); if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const v = FM.cameraView ? FM.cameraView(FM.scene, FM.time) : null, P = (x, y) => { const q = v ? FM.sceneToFrame(x, y, v) : { x: x, y: y }; return FM.projectToOverlay(cv, q.x, q.y); };
    const o = P(0, 0), a = P(1000, 0), b = P(0, 1000), g = overlay.getContext('2d');
    const X = p => o.x + (a.x - o.x) * p.x / 1000 + (b.x - o.x) * p.y / 1000, Y = p => o.y + (a.y - o.y) * p.x / 1000 + (b.y - o.y) * p.y / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height); g.lineCap = g.lineJoin = 'round'; g.beginPath(); T.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))));
    g.strokeStyle = 'rgba(12, 11, 10, .55)'; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = rec.ink; g.lineWidth = 2; g.stroke();
    const z = T[T.length - 1]; g.beginPath(); g.arc(X(z), Y(z), 4.5, 0, Math.PI * 2); g.fillStyle = rec.ink; g.fill(); g.strokeStyle = 'rgba(12, 11, 10, .72)'; g.lineWidth = 1.5; g.stroke();
  }
  function ring() {
    const q = host.btn && host.btn.querySelector('.mt-rec-q'); if (!q) return;
    const L = rec && rec.layer, full = state === 'rec' ? Math.max(0, Math.min(100, 100 * (rec.lastT - (L.start || 0)) / Math.max(1e-6, rec.end - (L.start || 0)))) : 0;
    q.style.strokeDasharray = full.toFixed(1) + ' 100';
  }
  function sync(pop) {
    const b = host.btn, p = host.panel, ct = host.ct, name = active() ? 'Stop' : 'Record', pick = set('recPace'), much = set('recMuch'), full = active() ? name : name + (pick ? ', speed ' + pick + '×' : '') + (much !== 100 ? ', sensitivity ' + much + '%' : '');
    if (b) {
      b.title = full; b.setAttribute('aria-label', full); b.setAttribute('aria-pressed', String(active())); if (lookOn()) b.dataset.name = name;
      const say = pick ? pick + '×' : much !== 100 ? much + '%' : ''; let bd = b.querySelector('.mt-rec-bd');
      if (!say) { if (bd) bd.remove(); } else { if (!bd) { bd = document.createElement('span'); bd.className = 'mt-rec-bd'; bd.setAttribute('aria-hidden', 'true'); b.appendChild(bd); } if (bd.textContent !== say) bd.textContent = say; }
      b.classList.toggle('is-cnt', state === 'count'); b.classList.toggle('is-rec', state === 'rec'); ring();
    }
    if (p) p.classList.toggle('pf-live', state === 'rec');
    const page = document.getElementById('inspector'); if (page) { if (state === 'rec') page.setAttribute('data-take', ''); else page.removeAttribute('data-take'); }
    if (ct) {
      const say = state === 'count' && num ? String(num) : ''; if (ct.textContent !== say) ct.textContent = say;
      if (pop) { ct.classList.remove('is-on'); void ct.offsetWidth; }
      ct.classList.toggle('is-on', !!say);
    }
    if (state !== 'rec') dropTrail();
  }
  function sampleAt(S, t, k) {
    if (t <= S[0].t) return S[0].v; const z = S[S.length - 1]; if (t >= z.t) return z.v;
    let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].t <= t) lo = m; else hi = m; }
    return S[lo].v + (S[hi].v - S[lo].v) * between(S[lo], S[hi], t, k);
  }
  const AS_GRAPH = { easeIn: [1 / 3, 0, 2 / 3, 1 / 3], easeOut: [1 / 3, 2 / 3, 2 / 3, 1] };
  function headOf(a, b, t) {
    if (!a || !b || a.to != null || b.ti != null || (b.ez && FM.easeApply && FM.easeApply(b.ez, 0.5) != null)) return null;
    const z = Array.isArray(b.bez) && b.bez.length === 4 && b.bez.every(Number.isFinite) ? b.bez : FM.EASES && b.e in FM.EASES ? AS_GRAPH[b.e] : (FM.EASE_PRESETS || {})[b.e], u = (t - a.t) / (b.t - a.t);
    if (!z || !(u > 1e-6 && u < 1 - 1e-6)) return null;
    let lo = 0, hi = 1, s = u; for (let n = 0; n < 50; n++) { s = (lo + hi) / 2; const m = 1 - s; if (3 * m * m * s * z[0] + 3 * m * s * s * z[2] + s * s * s < u) lo = s; else hi = s; }
    const L = (p, q) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s], P1 = [z[0], z[1]], P2 = [z[2], z[3]], A = L([0, 0], P1), B = L(P1, P2), D = L(A, B), M = L(D, L(B, L(P2, [1, 1])));
    const out = Math.abs(M[0]) > 1e-6 && Math.abs(M[1]) > 1e-6 ? [A[0] / M[0], A[1] / M[1], D[0] / M[0], D[1] / M[1]] : null; return out && out.every(Number.isFinite) ? out : null;
  }
  function wayTo(before, b, t) {
    const a = before[before.length - 1]; if (!a || !b || b.e !== 'easeInOut' || b.ez || Array.isArray(b.bez) || a.to != null || b.ti != null) return headOf(a, b, t);
    const m = { t: (a.t + b.t) / 2, v: (a.v + b.v) / 2, e: 'easeIn' }; if (Math.abs(m.t - t) <= FM._halfFrame()) return AS_GRAPH.easeIn; if (t < m.t) return headOf(a, m, t);
    before.push(m); return headOf(m, Object.assign({}, b, { e: 'easeOut' }), t);
  }
  const graphOf = b => (b.ez && FM.easeApply && FM.easeApply(b.ez, 0.5) != null ? null : Array.isArray(b.bez) && b.bez.length === 4 && b.bez.every(Number.isFinite) ? b.bez : FM.EASES && b.e in FM.EASES ? AS_GRAPH[b.e] : (FM.EASE_PRESETS || {})[b.e]) || null;
  function turned(b) {
    const z = graphOf(b); if (z) return { e: 'custom', bez: [1 - z[2], 1 - z[3], 1 - z[0], 1 - z[1]].map(r4) };
    return !b.ez && (!b.e || b.e === 'linear' || b.e === 'easeInOut') ? { e: b.e || 'linear' } : null;
  }
  function rounds(p, from, touch) {
    const kf = copy(p.kf), z = kf.length - 1, lo = kf[0].t, span = kf[z].t - lo, back = p.loopMode === 'pingpong', out = kf.slice(), until = Math.max(from, kf[z].t + 0.001), r6 = v => Math.round(v * 1e6) / 1e6;
    if (!p.loopMode || p.loopMode === 'none' || !(span > 0) || touch <= kf[z].t + 1e-6 || (until - lo) / span * z > 600) return kf;
    for (let i = z - 1; i > 0 && kf[z].t - kf[i].t < 0.001; i--) kf[i].t = r6(kf[z].t - 0.001);
    const other = back ? kf.map(turned) : null; if (back && kf.some((k, i) => k.to != null || k.ti != null || (i && !other[i]))) return kf;
    const put = (k, t, by) => { const q = Object.assign(copy(k), by, { t: r6(t) }); if (q.t <= until) out.push(q); else if (!out.next) out.next = q; };
    for (let c = 1; !out.next; c++) {
      const s = lo + c * span;
      if (back && c % 2) { for (let i = z - 1; i >= 0; i--) { const q = { t: 0, v: kf[i].v }; put(q, s + kf[z].t - kf[i].t - (i && kf[i].t - lo < 0.001 ? 0.001 : 0), other[i + 1]); } continue; }
      if (!back && Math.abs(kf[z].v - kf[0].v) > 1e-9) {
        const q = copy(kf[0]), end = r6(s - 0.001); delete q.bez; delete q.ez;
        if (c > 1) for (let i = out.length - 1; i > 0 && out[i].t > end; i--) out[i].t = end;
        put(q, c > 1 ? s : s + Math.min(0.001, (kf[1].t - lo) / 2), { e: 'hold' });
      } else { const e = out[out.length - 1]; if (kf[0].to != null) e.to = kf[0].to; else delete e.to; }
      for (let i = 1; i <= z; i++) put(kf[i], s + kf[i].t - lo);
    }
    return out;
  }
  function putBack(r) {
    const T = {}, now = r.layer.transform; Object.keys(now).forEach(k => { if (!r.touched[k]) T[k] = now[k]; else if (k in r.orig) T[k] = copy(r.orig[k]); });
    r.layer.transform = T;
  }
  function applyTake(r, t1) {
    const P = project(), half = FM._halfFrame(), fps = P.fps || 30; let moved = false; putBack(r);
    GROUPS.forEach(g => {
      const tol = g.tol(P), sets = []; g.keys.filter(k => r.touched[k] && r.far[k] > tol * 1.5).sort((a, b) => r.first[a] - r.first[b]).forEach(k => { const s = sets[sets.length - 1]; if (s && r.first[k] - r.first[s[0]] < 1.5 / fps) s.push(k); else sets.push([k]); });
      sets.forEach(keys => {
      const touch = Math.min.apply(null, keys.map(k => r.first[k])), from = Math.max(r.t0, Math.floor((touch - 1 / fps) * fps + 1e-6) / fps), old = keys.map(k => (FM.isAnimated(r.orig[k]) && r.orig[k].kf.length ? rounds(r.orig[k], from, touch) : [])), at0 = snapTime(from), hi0 = snapTime(t1);
      const own = old.map(l => l.reduce((b, o, i) => (Math.abs(o.t - at0) <= half && o.t < touch ? i : b), -1)), S = keys.map((k, d) => {
        const o = old[d][own[d]], head = [{ t: from, v: o ? o.v : origVal(r, k, from) }], f = r.first[k];
        if (FM.isAnimated(r.orig[k])) for (let t = Math.max(from, o ? o.t : from) + 1 / 60; t < f - 1e-4; t += 1 / 60) head.push({ t: t, v: origVal(r, k, t) });
        const all = head.concat(r.raw[k]), z = all[all.length - 1]; if (t1 - z.t > 1e-5) all.push({ t: t1, v: r.live[k] }); return all;
      });
      const times = []; [].concat.apply([from, t1], S.map(l => l.map(s => s.t))).sort((a, b) => a - b).forEach(t => { if (!times.length || t - times[times.length - 1] > 1e-5) times.push(t); });
      if (hi0 - at0 < half) return;
      const K = fitTake(times.map(t => ({ t: t, v: S.map(l => sampleAt(l, t, r.pace)) })), tol, { fps: fps, from: at0, to: hi0, pace: r.pace }); K.forEach(k => { k.t = snapTime(k.t); });
      const lo = K[0].t, hi = K[K.length - 1].t, loops = keys.some(k => r.orig[k] && r.orig[k].loopMode && r.orig[k].loopMode !== 'none'); moved = true;
      while (K.length > 2 && !loops && old.every(l => !l.some(o => o.t > hi + half)) && K[K.length - 1].v.every((v, d) => Math.abs(v - K[K.length - 2].v[d]) < tol * 0.05)) K.pop();
      keys.forEach((k, d) => {
        const was = r.orig[k], on = old[d][own[d]], before = on ? old[d].slice(0, own[d]) : old[d].filter(o => o.t < lo - half), after = old[d].filter(o => o.t > hi + half), cut = on ? null : wayTo(before, old[d][before.length] || old[d].next, lo);
        const kf = K.map((c, i) => { const b = i ? easeOf(K[i - 1], c, d) : cut, key = { t: c.t, v: r4(c.v[d]), e: b ? 'custom' : 'linear' }; if (b) key.bez = b.map(r4); return key; });
        if (on) { kf[0] = on; delete on.to; } else if (before.length) delete before[before.length - 1].to;
        if (after.length) delete after[0].ti;
        const prop = { kf: before.concat(kf, after) };
        if (!old[d].next) { if (was && was.loopMode) prop.loopMode = was.loopMode; }
        else if (r.layer.loopMode && r.layer.loopMode !== 'none') prop.loopMode = 'none';
        r.layer.transform[k] = prop;
      });
      });
    });
    return moved;
  }
  const free = L => !underLock(L) && !(FM.collab && FM.collab.readOnly && FM.collab.readOnly());
  function underLock(L) { for (let l = L, n = 0; l && n++ < 64; l = l.parent ? layerOf(l.parent) : null) if (l.locked && (l === L || l.type === 'group')) return true; return false; }
  const alone = () => !FM.selectMode && !(FM.selectionIds && FM.selectionIds().length > 1);
  function stopReplay() { if (state !== 'replay') return; replay = null; to('idle'); halt(); }
  function wake() {
    try { if (FM.audioFxLive) FM.audioFxLive.resume(); if (FM.audioPlay && FM.audioPlay.prime) FM.audioPlay.prime(); } catch (e) {}
    FM.scene.layers.forEach(l => {
      const m = l.type === 'video' && !l.reversed && FM.layerLocalTime(l, FM.time) != null ? FM.media.get(l.id) : null, el = m && m.el; if (!el || !el.play || !el.paused || el.ended) return;
      try { const p = el.play(); if (p && p.catch) p.catch(() => {}); el.pause(); } catch (e) {}
    });
  }

  function start(layer) {
    if (!layer || !layer.transform || active() || (FM.fullEditor && !FM.fullEditor())) return false;
    if (FM.collab && FM.collab.readOnly && FM.collab.readOnly()) return false;
    if (FM.lockedNo && FM.lockedNo(FM.heldAround ? FM.heldAround(layer) : layer)) return false;
    const again = state === 'replay' && replay.layerId === layer.id ? replay.t0 : null;
    stopReplay(); halt(); spent = null;
    if (FM.motionPath && FM.motionPath.isActive && FM.motionPath.isActive()) FM.motionPath.stop();
    if (FM.flushPendingCommit) FM.flushPendingCommit();
    const D = project().duration, s = Math.max(0, layer.start || 0), last = (layer.start || 0) + Math.max(0, layer.duration || 0), end = D > 0 ? Math.min(last, D) : last;
    let t0 = again != null ? again : FM.time || 0; if (t0 < s - 1e-4 || end - t0 < 0.5 - 1e-6) t0 = s;
    FM.setTime(t0, true); t0 = FM.time;
    const r = rec = { layer: layer, layerId: layer.id, t0: t0, end: Math.max(t0, end), lastT: t0, wall0: 0, lastCap: -1e9, eye: 0, waits: false, early: false, off: {}, much: set('recMuch') / 100, org: {}, came: {}, anew: {}, was: FM.previewRate || 1, pace: 1, set: 0, orig: null, groupOff: null, ink: '#ff4b54', trail: [], raw: {}, touched: {}, first: {}, far: {}, v0: {}, live: {} };
    if (lookOn()) r.ink = getComputedStyle(document.documentElement).getPropertyValue('--n-accent').trim() || r.ink;
    to('count');
    const pick = set('recPace'); r.pace = pick || r.was; if (pick && pick !== r.was && FM.setPreviewRate) { FM.setPreviewRate(pick); r.set = pick; }
    let asked; transport(() => { asked = FM.requestPlay(); });
    if (FM.playing) halt();
    else { wake(); r.waits = true; Promise.resolve(asked).then(() => { if (rec === r && r.waits) cancel(); }, () => { if (rec === r) { r.waits = false; if (!num) roll(); } }); }
    count(3); return true;
  }
  function count(n) {
    num = n; sync(true);
    timer = setTimeout(() => { timer = 0; if (state !== 'count') return; if (!onPage()) cancel(); else if (n > 1) count(n - 1); else { num = 0; if (rec.waits) { sync(); look(); } else roll(); } }, Math.max(0, seam().ms));
  }
  function look() { timer = setTimeout(() => { timer = 0; if (state !== 'count') return; if (onPage()) look(); else cancel(); }, 250); }
  const onPage = () => { const L = FM.selectedLayer(FM.scene); return !!L && L.id === rec.layerId && free(L) && alone() && !!host.btn && host.btn.isConnected && !(FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen()) && !(FM.overlayOwnsScreen && FM.overlayOwnsScreen()); };
  function roll() {
    clearTimeout(timer); timer = 0; if (!onPage()) { cancel(); return; }
    const r = rec, L = r.layer = layerOf(r.layerId); num = 0; FM.setTime(r.t0, true); r.orig = copy(L.transform); r.pivot = copy(L.pivot); mute(true); to('rec'); r.wall0 = performance.now();
    KEYS.forEach(k => { r.v0[k] = r.live[k] = origVal(r, k, r.t0); r.raw[k] = []; r.far[k] = 0; });
    r.early = hands.size > 0 || r.wall0 - r.lastCap < 120;
    if (L.type === 'group' && FM.groupBounds) { const g = FM.groupBounds(L, FM.scene, r.t0); if (g) r.groupOff = { x: g.x - r.v0.x, y: g.y - r.v0.y }; }
    trailTo(r.t0); sync(); go();
  }
  function finish(o) {
    o = o || {}; const r = rec, t1 = o.endAt != null ? o.endAt : takeTime(), was = JSON.stringify(r.pivot), pivot = JSON.stringify(r.layer.pivot) !== was ? r.layer.pivot : null; letGo(r); rec = null; to('idle'); halt(); paceBack(r);
    undone(r); mute(false); const L = r.layer = layerOf(r.layerId); let moved = false;
    if (L && free(L)) { r.orig = copy(L.transform); moved = applyTake(r, t1); if (moved) { if (pivot && JSON.stringify(L.pivot) === was) L.pivot = pivot; FM.history.commit(); } }
    else if (L && FM.lockedNo) FM.lockedNo(FM.heldAround(L));
    shown(o, moved);
    if (moved && !o.noReplay && t1 > r.t0 + 1e-4) { replay = { layerId: r.layerId, t0: r.t0, t1: t1, wall0: performance.now() }; to('replay'); FM.setTime(r.t0, true); go(); }
    return moved;
  }
  function undone(r) { putBack(r); if (r.pivot) r.layer.pivot = r.pivot; else delete r.layer.pivot; }
  function cancel(o) {
    o = o || {}; if (!active()) { stopReplay(); return; }
    const r = rec, ran = state === 'rec'; clearTimeout(timer); timer = num = 0; letGo(r); rec = null; to('idle');
    if (r.waits) transport(() => FM.pause()); else halt(); paceBack(r);
    if (ran) { undone(r); mute(false); shown(o, false); return; }
    sync(); const L = layerOf(r.layerId); if (L && free(L)) return;
    if (L && FM.lockedNo) FM.lockedNo(FM.heldAround(L)); if (!o.noRefresh && FM.inspector) FM.inspector.refresh();
  }
  function shown(o, moved) {
    sync(); if (moved && FM.timeline) FM.timeline.rebuild(); FM.requestRender(); if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
    if (!o.noRefresh && FM.inspector) FM.inspector.refresh();
  }
  function stop(o) { if (state === 'rec') return finish(o); cancel(o); return false; }
  const leave = () => stop({ noReplay: true, noRefresh: true });
  function capture(layer, key, value) {
    if ((!rec && !spent) || !layer || !(key in DEF)) return false;
    const now = performance.now();
    if (spent && spent.id === layer.id) { if (now - spent.last < 1500) { spent.last = now; return true; } spent = null; }
    if (!rec || layer.id !== rec.layerId) return false;
    rec.lastCap = now; if (state !== 'rec' || typeof value !== 'number' || !isFinite(value)) return true;
    const t = rec.lastT = takeTime(), S = rec.raw[key], z = S[S.length - 1], from = rec.touched[key] ? rec.live[key] : origVal(rec, key, t), size = bySize(key);
    const waits = t - rec.t0 < 0.02 * rec.pace; if (waits || (rec.early && !(key in rec.off))) rec.off[key] = size && value && Math.abs(from) > 1e-3 ? { by: from / value } : { on: from - value };
    if (waits) return true;
    const off = rec.off[key]; if (off) value = off.by != null ? value * off.by : size ? Math.max(0, value + off.on) : value + off.on;
    value = share(key, value, from);
    if (layer.type === 'group' && key !== 'x' && key !== 'y' && FM.settleGroupPivot) FM.settleGroupPivot(rec.layer, FM.scene, t);
    if (!rec.touched[key]) { rec.touched[key] = true; rec.first[key] = t; }
    rec.layer.transform[key] = rec.live[key] = value; if (z && t - z.t < 1e-5) z.v = value; else S.push({ t: t, v: value });
    rec.far[key] = Math.max(rec.far[key], Math.abs(value - origVal(rec, key, t)));
    if ((key === 'x' || key === 'y') && !rec.due) { const r = rec; r.due = true; queueMicrotask(() => { r.due = false; if (rec === r) trailTo(r.lastT); }); }
    return true;
  }
  function onTick(t) {
    if (state === 'rec') {
      const now = performance.now(); if (now - rec.eye > 200) { rec.eye = now; if (!onPage()) { finish({ noReplay: true }); return false; } }
      t = Math.max(rec.lastT, clock(rec.t0, rec.wall0, 'rec', t));
      if (t >= rec.end - 1e-4) { FM.time = rec.lastT = rec.end; finish({ endAt: rec.end }); return false; }
      rec.lastT = t; if (rec.touched.x || rec.touched.y) { trailTo(t); drawTrail(); } ring();
    } else if (state === 'replay') {
      t = clock(replay.t0, replay.wall0, 'replay', t);
      if (t >= replay.t1 - 1e-4) { FM.time = replay.t1; stopReplay(); return false; }
    }
    return t;
  }
  function onTransport(kind) {
    if (own) return false;
    if (state === 'count') {
      if (kind === 'play') { if (rec.waits) { rec.waits = false; if (!num) roll(); } return true; }
      cancel(); return kind === 'press';
    }
    if (kind !== 'pause') return false;
    if (state === 'rec') { if (onPicture('pointerdown')) return true; finish({ noReplay: true }); }
    else if (state === 'replay') { replay = null; to('idle'); }
    return false;
  }
  function onSelect(id) {
    if (!active() || id === rec.layerId) return false;
    if (state === 'rec' && !id && onPicture('pointerup')) return true;
    leave(); return false;
  }
  function onStep(kind) { if (active()) { if (kind === 'undo') cancel(); return true; } stopReplay(); return false; }
  function held(layer, k) { return state === 'rec' && layer && layer.id === rec.layerId ? { v: k === 'pivot' ? rec.pivot : rec.orig } : null; }
  function asSaved(ls) {
    const i = state === 'rec' && Array.isArray(ls) ? ls.findIndex(l => l && l.id === rec.layerId) : -1; if (i < 0) return ls;
    const out = ls.slice(), c = out[i] = Object.assign({}, ls[i], { transform: rec.orig, pivot: rec.pivot }); if (rec.pivot === undefined) delete c.pivot; return out;
  }
  function keepsPage(layer, view) {
    const here = !!layer && view === 'transform' && !FM._mtEasing && FM._mtMode !== 'anchor' && (!FM.fullEditor || FM.fullEditor()) && free(layer) && alone();
    if (state === 'replay' && !(here && layer.id === replay.layerId)) stopReplay();
    if (!active()) return false;
    if (!here || layer.id !== rec.layerId) { leave(); return false; }
    if (host.page !== pageNow() || host.layer !== layer || !host.btn || !host.btn.isConnected) return false;
    if (FM.inspector.syncTransform) FM.inspector.syncTransform();
    return true;
  }
  function button(layer) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-rec';
    b.innerHTML = '<span class="mt-rec-ico" aria-hidden="true"><svg class="mt-rec-svg" viewBox="0 0 32 32"><circle class="mt-rec-o" cx="16" cy="16" r="14"/><circle class="mt-rec-q" cx="16" cy="16" r="14" pathLength="100"/></svg><i class="mt-rec-dot"></i></span>';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (held) return; if (active()) stop(); else start(layer); });
    let held = false, tm = 0, end = 0, px = 0, py = 0;
    const off = () => { clearTimeout(tm); tm = 0; }, open = () => { held = true; stopReplay(); card(b); };
    b.addEventListener('pointerdown', e => {
      off(); clearTimeout(end); held = false; if (active() || e.button) return;
      px = e.clientX; py = e.clientY; tm = setTimeout(() => { tm = 0; if (!active() && b.isConnected) open(); }, 350);
    });
    b.addEventListener('pointermove', e => { if (tm && Math.hypot(e.clientX - px, e.clientY - py) > 8) off(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, () => { off(); clearTimeout(end); if (held) end = setTimeout(() => { held = false; }, 400); }));
    b.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); off(); if (!active() && !held) open(); });
    b.addEventListener('touchend', e => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
    b.addEventListener('keydown', () => { held = false; });
    b.addEventListener('keydown', e => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); });
    return b;
  }
  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2];
  function card(b) {
    if (!FM.contextMenu || !FM._tickStrip || !FM.settings) return;
    const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text != null) n.textContent = text; return n; };
    const box = el('div', 'pf-set'), hd = el('div', 'pf-hd'), num = el('span', 'pf-num'); let much = set('recMuch');
    const say = () => { num.textContent = much + '%'; }, keep = (k, v) => { FM.settings.set(k, v); sync(); };
    const strip = FM._tickStrip({ min: 10, max: 300, step: 5, unit: '%', dflt: 100, read: () => much, apply: v => { much = Math.max(10, Math.min(300, Math.round(v))); say(); }, release: () => { if (much !== set('recMuch')) keep('recMuch', much); } });
    if (FM._rulerHand) FM._rulerHand(strip, null, { label: 'Sensitivity', unit: '' });
    hd.appendChild(el('span', 'pf-lb', 'Sensitivity')); hd.appendChild(num); say(); box.appendChild(hd); box.appendChild(strip);
    const row = el('div', 'pf-seg'), rate = () => FM.previewRate || 1; row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Speed');
    const paint = () => { const on = set('recPace') || rate(), here = SPEEDS.indexOf(on); keys.forEach((k, i) => { k.classList.toggle('on', i === here); k.setAttribute('aria-checked', String(i === here)); k.tabIndex = i === Math.max(0, here) ? 0 : -1; }); };
    const choose = v => { keep('recPace', v === rate() ? 0 : v); paint(); };
    const keys = SPEEDS.map(v => { const k = el('button', 'pf-sg'); k.textContent = v + '×'; k.type = 'button'; k.setAttribute('role', 'radio'); k.addEventListener('click', e => { e.stopPropagation(); choose(v); }); row.appendChild(k); return k; });
    row.addEventListener('keydown', e => {
      const i = keys.indexOf(e.target), by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (i < 0) return;
      if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); return; }
      if (!by) return; e.preventDefault(); e.stopPropagation(); const n = (i + by + keys.length) % keys.length; choose(SPEEDS[n]); keys[n].focus({ preventScroll: true });
    });
    box.appendChild(el('div', 'pf-lb pf-hd', 'Speed')); box.appendChild(row); paint();
    const r = b.getBoundingClientRect(); FM.contextMenu.show(r.left, r.bottom + 6, [{ headEl: box }], { from: r, opener: b, up: true });
  }
  function attach(panel, control, btn, layer) {
    const ct = document.createElement('strong'); ct.className = 'mt-rec-ct'; ct.setAttribute('aria-live', 'assertive'); ct.setAttribute('aria-atomic', 'true'); control.appendChild(ct);
    host = { panel: panel, btn: btn, ct: ct, page: pageNow(), layer: layer }; sync();
  }
  window.addEventListener('click', e => {
    const b = active() && e.target && e.target.closest ? e.target.closest('.mt-kf, .mt-vbox-kf, .mt-track, .mt-path') : null; if (!b) return;
    const tool = b.classList.contains('mt-track') ? '.mt-track' : b.classList.contains('mt-path') ? '.mt-path' : ''; if (!tool && state !== 'rec') return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!tool) return;
    const id = rec.layerId; stop({ noReplay: true }); const now = document.querySelector('#inspector ' + tool), L = FM.selectedLayer(FM.scene); if (now && L && L.id === id && free(L)) now.click();
  }, true);
  window.addEventListener('contextmenu', e => { if (active() && e.target && e.target.closest && e.target.closest('#canvas-wrap')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  const his = e => { const t = e.target; return state === 'rec' && !!(t && t.closest && t.closest('#inspector')) && (!!t.isContentEditable || (!!t.closest('.fx-v2-hit') && /^(Home|End)$/.test(e.key))); };
  const does = e => { const k = String(e.key || ''); return e.ctrlKey || e.metaKey ? /^[acdv]$/i.test(k) || /^[acv]$/.test(FM._otherScriptLetter ? FM._otherScriptLetter(e) : '') : (k.length === 1 && k !== ' ') || /^(Backspace|Delete|Home|End)$/.test(k); };
  window.addEventListener('keydown', e => {
    spent = null; if (!active()) return;
    if (e.key === 'Escape' || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop({ noReplay: true }); return; }
    if (does(e) && !his(e)) stop({ noReplay: true });
  }, true);
  const away = () => { if (active()) leave(); else stopReplay(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  window.addEventListener('pagehide', away);

  FM.perform = {
    _count: null, _fitTake: fitTake, _easeOf: easeOf, _takeAt: takeAt, _state: () => state,
    isActive: active, isRecording: () => state === 'rec', isReplaying: () => state === 'replay', goesOnce: goesOnce,
    start: start, stop: stop, cancel: cancel, leave: leave, stopReplay: stopReplay, exactly: exactly, shares: () => state === 'rec' && rec.much !== 1, settings: card, shown: () => sync(),
    capture: capture, onTick: onTick, onTransport: onTransport, onSelect: onSelect, onStep: onStep, held: held, asSaved: asSaved, keepsPage: keepsPage, button: button, attach: attach,
  };
})(window.FM);
