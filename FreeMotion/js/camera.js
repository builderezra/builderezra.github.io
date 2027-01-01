window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const GO = 0.5, SHIFT = 0.04, TURN = 2.5, FAR = 1.2, RAD = Math.PI / 180, EPS = 1e-6;
  const num = v => typeof v === 'number' && isFinite(v), hold = (v, a, b) => Math.max(a, Math.min(b, v)), soft = k => k * k * (3 - 2 * k);
  const all = scene => ((scene || FM.scene || {}).layers || []).filter(Boolean);
  const read = (p, t, or) => { const v = p == null ? or : FM.evalProp(p, t); return num(v) ? v : or; };
  const here = () => (FM._sceneDrawn && FM._sceneDrawn()) || FM.scene;
  const root = l => l.splitOf || l.id;
  const WAVES = { x: [[0.2297, 0.6, 0.3], [0.4111, 0.3, 2.1], [0.8317, 0.1, 4.4]], y: [[0.1933, 0.6, 1.7], [0.3671, 0.3, 0.4], [0.7559, 0.1, 3.3]], turn: [[0.1621, 0.6, 5.1], [0.3307, 0.3, 2.9], [0.6793, 0.1, 0.8]] };
  const wave = (k, t) => WAVES[k].reduce((s, w) => s + w[1] * Math.sin(2 * Math.PI * w[0] * t + w[2]), 0);
  function cover(P, turn, dx, dy) {
    const W = P.width || 1, H = P.height || 1, c = Math.cos(turn), s = Math.abs(Math.sin(turn));
    return Math.max((c + H / W * s) / Math.max(0.1, 1 - 2 * Math.abs(dx)), (c + W / H * s) / Math.max(0.1, 1 - 2 * Math.abs(dy)));
  }
  function sway(cam, t, P) {
    const a = hold(read(cam.camHand, t, 0) / 100, 0, 1); if (!a) return null;
    const by = Math.min(P.width || 1, P.height || 1) * SHIFT * a, turn = TURN * a * RAD;
    return { x: by * wave('x', t), y: by * wave('y', t), rot: turn * wave('turn', t), still: cover(P, turn, by / (P.width || 1), by / (P.height || 1)) };
  }
  const NOPIC = { camera: 1, adjustment: 1, 'null': 1, group: 1, audio: 1 };
  function rows(scene) {
    const L = all(scene), by = new Map(L.map(l => [l.id, l])), at = new Map(), out = new Map();
    const top = l => { const been = new Set(); let k = l; while (k.parent && by.has(k.parent) && !been.has(k.id)) { been.add(k.id); k = by.get(k.parent); } return k; };
    const tops = L.map(top);
    L.forEach((l, i) => { const r = tops[i], id = root(r); if (!NOPIC[l.type] && r.type !== 'camera' && !at.has(id)) at.set(id, at.size); });
    L.forEach((l, i) => { const n = at.get(root(tops[i])); if (n != null) out.set(l.id, { n: n, top: tops[i] }); });
    out.many = at.size; return out;
  }
  function deep(cam, t, P, scene) {
    const v = hold(read(cam.camDepth, t, 0), 0, 100); if (!v) return null;
    const R = rows(scene); if (R.many < 2) return null;
    const step = FAR * (P.height || 1080) * v / 100 / (R.many - 1), of = l => { const r = l && R.get(l.id); return r ? r.n * step : 0; };
    of.top = l => { const r = l && R.get(l.id); return r ? r.top : l; }; return of;
  }
  const zOf = (l, t) => read(l && l.transform && l.transform.z, t, 0);
  const share = (F, z, d, cz) => (z ? F / Math.max(F * 0.05, F + z + d - cz) : d ? Math.max(F * 0.05, F - cz) / Math.max(F * 0.05, F + d - cz) : 1);
  function spread(cam, t, P, lens, k, scene) {
    const d0 = cam && cam.camDepth != null ? deep(cam, t, P, scene) : null; if (!d0) return null;
    const F = lens.F, Z = Math.max(1e-3, k.zoom / (k.still || 1)), D = F * (1 - 1 / Z), cz = zOf(cam, t), X = P.width / 2, Y = P.height / 2, px = num(k.x) ? k.x - X : 0, py = num(k.y) ? k.y - Y : 0;
    const lie = (l, tt, lag) => {
      const d = d0(l); if (!d) return null;
      const z = zOf(d0.top(l), tt), g = (F + d) / (F + d - D) / Z, s = 1 - g * (share(F, z, d, cz) + (lag ? 1 - share(F, z, 0, cz) : 0)), x = X * (1 - g) + px * s, y = Y * (1 - g) + py * s;
      return !isFinite(g) || (g === 1 && !x && !y) ? null : { g: g, x: x, y: y };
    };
    const far = (ctx, l, tt) => { const m = lie(l, tt, true); if (m) ctx.transform(m.g, 0, 0, m.g, m.x, m.y); };
    far.of = (l, tt) => lie(l, tt, true); far.flat = (l, tt) => lie(l, tt, false); far.deep = d0; return far;
  }
  function views(v, t, scene) {
    const S = scene || FM.scene, P = S && S.project, cam = v && P ? filming(S, t, true) : null; if (!cam || cam.camDepth == null) return null;
    const h = sway(cam, t, P), far = spread(cam, t, P, FM.cameraLens(cam, t, P), { zoom: v.zoom, x: v.x, y: v.y, still: h ? h.still : 1 }, S); if (!far) return null;
    return l => { const m = far.flat(l, t); return m ? { zoom: v.zoom * m.g, x: (v.x - m.x) / m.g, y: (v.y - m.y) / m.g, rot: v.rot, cx: v.cx, cy: v.cy } : v; };
  }
  function over(v, t, at) {
    const kf = v && typeof v === 'object' && Array.isArray(v.kf) ? v.kf : null;
    if (!kf) return at(typeof v === 'string' ? v : '');
    if (!kf.length) return at('');
    let n = 0; while (n + 1 < kf.length && kf[n + 1].t <= t + EPS) n++;
    const now = i => { const to = at(kf[i].v), k = i ? (t - kf[i].t) / GO : 1; if (k >= 1) return to; const from = now(i - 1), e = soft(hold(k, 0, 1)); return to.map((b, j) => from[j] + (b - from[j]) * e); };
    return now(n);
  }
  const seen = (v, t) => { const kf = v && v.kf; if (!kf) return typeof v === 'string' ? v : ''; let n = 0; while (n + 1 < kf.length && kf[n + 1].t <= t + EPS) n++; return kf[n] ? kf[n].v || '' : ''; };
  function middle(scene, id, t, lens, P) {
    const l = id ? FM.clipAt(scene, id, t) : null; if (!l || !l.transform || l.type === 'camera') return null;
    const at = hold(t, l.start || 0, (l.start || 0) + Math.max(0, l.duration || 0)), tr = l.transform;
    return FM.unseen(lens, () => {
      if (l.type === 'group') {
        const b = FM.groupBounds(l, scene, at), M = b && l.parent ? FM.parentChainMatrix(l, at, scene) : null, z = l.parent ? 0 : zOf(l, at), k = z ? lens.F / Math.max(lens.F * 0.05, lens.F + z) : 1; if (!b) return null;
        return M ? [M.a * b.x + M.c * b.y + M.e, M.b * b.x + M.d * b.y + M.f, l] : [P.width / 2 + (b.x - P.width / 2) * k, P.height / 2 + (b.y - P.height / 2) * k, l];
      }
      const M = FM._layerCTM(l, at, scene), cr = l.type === 'video' || l.type === 'image' ? FM.cropOf(l, at) : null, s = cr && cr.w > 0 && cr.h > 0 ? cr : FM.layerSize(l) || {}; if (!M) return null;
      const x = (0.5 - (num(tr.anchorX) ? tr.anchorX : 0.5)) * (s.w || 0) + FM.textAlignShift(l, s.w || 0), y = (0.5 - (num(tr.anchorY) ? tr.anchorY : 0.5)) * (s.h || 0);
      return [M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f, l];
    });
  }
  function look(cam, t, scene, P, own) {
    const lens = FM.cameraLens(cam, t, P), d = deep(cam, t, P, scene), cz = zOf(cam, t), X = P.width / 2, Y = P.height / 2;
    return over(cam.camLook, t, id => {
      const q = middle(scene, id, t, lens, P); if (!q) return [own.x, own.y];
      let top = q[2]; const by = new Map(all(scene).map(l => [l.id, l])), been = new Set(); while (top.parent && by.has(top.parent) && !been.has(top.id)) { been.add(top.id); top = by.get(top.parent); }
      const k = share(lens.F, zOf(top, t), d ? d(q[2]) : 0, cz);
      return [own.x + (q[0] - X) / k, own.y + (q[1] - Y) / k];
    });
  }
  function pose(cam, t, scene, own) {
    if (cam.camHand == null && cam.camLook == null) return own;
    const S = scene || FM.scene, P = S && S.project; if (!P || ![own.x, own.y, own.zoom, own.rot].every(isFinite)) return own;
    const at = cam.camLook ? look(cam, t, S, P, own) : [own.x, own.y], h = sway(cam, t, P);
    if (!h) return at[0] === own.x && at[1] === own.y ? own : { zoom: own.zoom, x: at[0], y: at[1], rot: own.rot };
    const c = Math.cos(own.rot), s = Math.sin(own.rot);
    return { zoom: own.zoom * h.still, x: at[0] + (h.x * c + h.y * s) / own.zoom, y: at[1] + (h.y * c - h.x * s) / own.zoom, rot: own.rot + h.rot, still: h.still };
  }
  function sharp(cam, t, P, typed) {
    const v = cam.focus && cam.focus.on; if (!v) return typed;
    const S = here(), d = deep(cam, t, P, S), by = rows(S);
    return over(v, t, id => { const l = id ? FM.clipAt(S, id, t) : null, one = l && l.type === 'group' ? all(S).find(k => k.parent === l.id && by.has(k.id)) : l; return [one && by.has(l.id) ? zOf(one, t) + (d ? d(l) : 0) : typed]; })[0];
  }
  const flat = (cam, t) => !(read(cam.camDepth, t, 0) > 0 && rows(FM.scene).many > 1);
  const cams = scene => all(scene).filter(l => l.type === 'camera');
  const over_ = (l, t) => t >= (l.start || 0) - EPS && t < (l.start || 0) + (l.duration || 0) - EPS;
  function filming(scene, t, on) { const C = cams(scene).filter(l => !on || l.visible !== false), at = t == null ? FM.time : t; return C.find(l => (on ? FM.isLayerVisibleAt(l, at) : over_(l, at))) || (on ? null : C[0] || null); }
  function another() {
    const S = FM.scene, P = S.project, L = S.layers, names = new Set(cams().map(l => l.name)), end = P.duration || 5; let from = FM.snapFrame(Math.max(0, FM.time || 0)), n = cams().length + 1;
    if (from > end - 1.5 / (P.fps || 30)) from = 0;
    while (names.has('Camera ' + n)) n++;
    const l = FM.makeLayer('camera', { name: 'Camera ' + n, x: P.width / 2, y: P.height / 2, start: from, duration: end - from });
    L.splice(L.findIndex(c => c && c.type === 'camera'), 0, l); S.selectedId = l.id; S.selectedIds = [l.id]; return l;
  }
  function follow(was, end) { const C = cams(); if (C.length < 2) return false; C.forEach(l => { const e = (l.start || 0) + (l.duration || 0); if (Math.abs(e - was) < 0.02 && end > (l.start || 0) + 0.02 && e !== end) l.duration = end - (l.start || 0); }); return true; }
  const ids = (v, to) => (typeof v === 'string' ? to(v) : v && Array.isArray(v.kf) ? { kf: v.kf.map(k => Object.assign({}, k, { v: k.v ? to(k.v) : '' })) } : v);
  function renamed(l, to) { if (!l || l.type !== 'camera') return; const f = v => (v ? to(v) || '' : ''); if (l.camLook) l.camLook = ids(l.camLook, f); if (l.focus && l.focus.on) l.focus.on = ids(l.focus.on, f); }
  function safe(v) {
    const id = s => (typeof s === 'string' && s.length <= 80 ? s : '');
    if (typeof v === 'string') return id(v) || undefined; if (!v || !Array.isArray(v.kf)) return undefined;
    const kf = v.kf.slice(0, 20000).filter(k => k && num(k.t) && Math.abs(k.t) < 1e6).map(k => ({ t: k.t, v: id(k.v), e: 'hold' })).sort((a, b) => a.t - b.t); return kf.length ? { kf: kf } : undefined;
  }
  function clean(l, prop) {
    if (!l) return; const cam = l.type === 'camera', put = (k, v) => { if (v == null) delete l[k]; else l[k] = v; };
    ['camHand', 'camDepth'].forEach(k => { if (l[k] == null) return; const v = !cam ? null : typeof l[k] === 'object' ? prop(l[k], 0, 100) : num(+l[k]) ? hold(+l[k], 0, 100) : null; put(k, v); });
    if (l.camLook != null) put('camLook', cam ? safe(l.camLook) : null);
  }
  const KEYS = ['x', 'y', 'scale', 'rotation'], MOVES = {
    push: { name: 'Push in', end: (v, k) => ({ scale: v.scale * (1 + 0.5 * k) }) },
    pull: { name: 'Pull out', from: (v, k, to, P, low) => ({ scale: low ? v.scale : v.scale * (1 + 0.5 * k) }), end: (v, k, to, P, low) => ({ scale: low ? Math.max(low, v.scale / (1 + 0.5 * k)) : v.scale }) },
    pan: { name: 'Pan', ways: ['Right', 'Left'], end: (v, k, to, P) => ({ x: v.x + 0.16 * k * to * P.width }) },
    swing: { name: 'Swing round', ways: ['Right', 'Left'], end: (v, k, to, P) => ({ x: v.x + 0.05 * k * to * P.width, rotation: v.rotation + 12 * k * to }) },
    tilt: { name: 'Tilt', ways: ['Up', 'Down'], end: (v, k, to, P) => ({ y: v.y - 0.16 * k * to * P.height }) }
  };
  const S0 = { strong: 50, long: 2, to: 1 }; let last = null;
  const frame = () => 1 / ((FM.scene.project || {}).fps || 30), said = cam => JSON.stringify(KEYS.map(k => cam.transform[k]));
  function close(cam, t, P, v) {
    const dx = (v.x - P.width / 2) / P.width, dy = (v.y - P.height / 2) / P.height, r = Math.abs(v.rotation * RAD), A = Math.max(P.width / P.height, P.height / P.width); let q = r || dx || dy ? Math.max(1 + A * r, cover(P, v.rotation * RAD, 0, 0)) / Math.max(0.1, 1 - 2 * Math.max(Math.abs(dx), Math.abs(dy))) : 1;
    const d = r ? deep(cam, t, P, FM.scene) : null, F = FM.cameraLens(cam, t, P).F, back = d ? Math.max.apply(null, all().map(d)) : 0;
    if (back) q = F / Math.max(F * 0.1, F - (F + back) * (1 - 1 / q));
    return q;
  }
  const lit = cam => (last && last.id === cam.id && last.t === FM.time && last.after === said(cam) ? last.kind : '');
  function put(cam, kind) {
    const M = MOVES[kind], P = FM.scene.project, f = frame(), start = cam.start || 0, stop = start + (cam.duration || 0) - f; if (!M) return false;
    if (lit(cam)) KEYS.forEach(k => { const w = last.before[k]; if (w === undefined) delete cam.transform[k]; else cam.transform[k] = JSON.parse(w); });
    const before = {}; KEYS.forEach(k => { const v = cam.transform[k]; before[k] = v === undefined ? undefined : JSON.stringify(v); });
    const t0 = FM.snapFrame(hold(FM.time, start, Math.max(start, stop - 2 * f))), t1 = FM.snapFrame(Math.min(t0 + S0.long, stop)), v = {}, k = S0.strong / 100; if (!(t1 > t0 + f / 2)) return false;
    KEYS.forEach(p => { v[p] = read(cam.transform[p], t0, p === 'scale' ? 1 : p === 'rotation' ? 0 : p === 'x' ? P.width / 2 : P.height / 2); });
    const then = t => { const o = {}; KEYS.forEach(p => { o[p] = read(cam.transform[p], t, v[p]); }); return o; };
    const least = Math.max(close(cam, t0, P, v), close(cam, t1, P, then(t1))), low = FM.isAnimated(cam.transform.scale) && v.scale > least * 1.02 ? least : 0;
    const goes = M.end(v, k, S0.to, P, low), from = M.from ? Object.assign({}, v, M.from(v, k, S0.to, P, low)) : v, end = Object.assign({}, v, goes); let short = false;
    if (!('scale' in goes)) {
      const way = { kf: [{ t: t0, v: 0, e: 'linear' }, { t: t1, v: 1, e: 'easeInOut' }] };
      for (let t = t0; t < t1 + f / 2; t += f) { const at = then(t), e = FM.evalProp(way, t); Object.keys(goes).forEach(p => { at[p] = v[p] + (goes[p] - v[p]) * e; }); if (at.scale < close(cam, t, P, at) - 1e-6) short = true; }
      end.scale = Math.max(v.scale, close(cam, t1, P, end));
    }
    KEYS.filter(p => (p === 'scale' && !(p in goes) ? short : Math.abs(end[p] - from[p]) > 1e-9 || Math.abs(from[p] - v[p]) > 1e-9)).forEach(p => {
      const tr = cam.transform, own = FM.isAnimated(tr[p]), only = !(p in goes), kf = own ? tr[p].kf.filter(q => q.t < t0 + f / 2 || q.t > t1 - f / 2 || (only && q.v >= end[p])) : [];
      const at = t => kf.findIndex(q => Math.abs(q.t - t) < f / 2), lay = (t, val, e) => { const i = at(t), q = { t: i < 0 ? t : kf[i].t, v: val, e: e }; if (i < 0) kf.push(q); else kf[i] = q; };
      const was = at(t0), now = at(t1), b = FM.snapFrame(t0 - f);
      if (from[p] !== v[p] && t0 > start + f / 2 && at(b) < 0) kf.push(was < 0 ? { t: b, v: v[p], e: 'linear' } : Object.assign(JSON.parse(JSON.stringify(kf[was])), { t: b }));
      if (was < 0 || from[p] !== v[p]) lay(t0, from[p], 'linear');
      if (now < 0 || !only || kf[now].v < end[p]) lay(t1, end[p], 'easeInOut');
      kf.sort((x, y) => x.t - y.t); if (own) tr[p].kf = kf; else tr[p] = { kf: kf };
    });
    last = { id: cam.id, t: FM.time, kind: kind, before: before, after: said(cam) }; return true;
  }
  let ask = null;
  function stop() { if (!ask) return; document.removeEventListener('pointerdown', ask.on, true); ask = null; document.body.classList.remove('cam-aim'); }
  function tap(done) {
    const cv = document.getElementById('preview'); if (ask) { stop(); return false; } if (!cv) return false;
    const on = e => {
      if (!document.querySelector('.cam-tap')) { stop(); return; }
      const r = cv.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      e.preventDefault(); e.stopPropagation(); const l = FM.canvasEdit.under(e); stop(); done(l);
    };
    ask = { on: on }; document.addEventListener('pointerdown', on, true); document.body.classList.add('cam-aim'); return true;
  }
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const drawn = () => { FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); };
  let open = '';
  const things = () => { const been = new Set(); return all().filter(l => { if (l.type === 'camera' || l.type === 'adjustment' || l.type === 'audio' || been.has(root(l))) return false; been.add(root(l)); return true; }); };
  function inSight(id) {
    const w = document.querySelector('#inspector .cam-who-wrap[data-who="' + id + '"]'); let s = w; while (s && !(s.scrollHeight > s.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (!s) return;
    const a = w.getBoundingClientRect(), b = s.getBoundingClientRect(), foot = b.top + s.clientTop + s.clientHeight, head = Array.from(s.children).filter(c => getComputedStyle(c).position === 'sticky').reduce((y, c) => Math.max(y, c.getBoundingClientRect().bottom), b.top + s.clientTop);
    const by = Math.min(a.bottom + 8 - foot, a.top - head); if (by > 0) s.scrollTop += by;
  }
  function who(o, h) {
    const v = () => o.at()[o.key], row = mk('div', 'fx-scrub-row cam-who'), dia = mk('button', 'fx-kf' + (FM.isAnimated(v()) ? ' active' : '') + (FM.hasKeyframeAt(v(), FM.time) ? ' here' : ''), '\u25C6'), b = mk('button', 'cam-who-btn'), id = seen(v(), FM.time);
    const tidy = () => { const x = v(); if (x && x.kf) x.kf.forEach(k => { k.e = 'hold'; }); else if (!x) delete o.at()[o.key]; };
    const set = to => { FM.setProp(o.at(), o.key, to ? to.id : '', FM.time); tidy(); if (o.put) o.put(to); open = ''; drawn(); h.after(); };
    dia.type = b.type = 'button'; h.keyName(dia, o.label, v); dia.title = dia.getAttribute('aria-label') || '';
    const whose = () => { const w = FM.layerById(FM.scene, seen(v(), FM.time)), n = w ? w.name || w.type : 'None'; b.firstChild.textContent = n; b.setAttribute('aria-label', o.label + ': ' + n); };
    const kf = dia._fmKeyframeName; dia._fmKeyframeName = () => { if (kf) kf(); whose(); };
    dia.addEventListener('click', () => { FM.toggleProp(o.at(), o.key, FM.time, ''); tidy(); h.after(); });
    b.append(mk('span', 'cam-who-name')); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>');
    whose(); b.setAttribute('aria-expanded', String(open === o.id));
    b.addEventListener('click', () => { open = open === o.id ? '' : o.id; FM.inspector.refresh(); if (open) inSight(open); });
    row.append(dia, h.paramName('fx-scrub-label', o.label, o.cam, o.name), b);
    if (o.tap) {
      const k = mk('button', 'cam-tap'); k.type = 'button'; k.setAttribute('aria-label', 'Tap it in the picture'); k.title = 'Tap it in the picture'; k.setAttribute('aria-pressed', String(!!ask));
      k.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="2.6"/></svg>';
      k.addEventListener('click', () => { const now = tap(hit => { if (hit) set(hit); else FM.inspector.refresh(); }); k.setAttribute('aria-pressed', String(now)); }); row.appendChild(k);
    }
    const wrap = mk('div', 'cam-who-wrap'); wrap.dataset.who = o.id; wrap.appendChild(row);
    if (open === o.id) FM.layerTicks(wrap, { one: true, name: o.label, empty: 'No other layer here', layers: things, on: L => { const w = id && FM.layerById(FM.scene, id); return !!w && root(w) === root(L); }, tap: set });
    return wrap;
  }
  const FILM = '<span class="cam-film" aria-hidden="true"><span><i></i><i></i><i></i></span></span>';
  function page(cam, body, h) {
    const wrap = mk('div', 'cam-moves'), tiles = mk('div', 'cam-tiles'), live = () => FM.layerById(FM.scene, cam.id) || cam, now = lit(live()), end = () => { drawn(); h.after(); };
    const again = () => { const k = lit(live()); if (k) { put(live(), k); drawn(); } }, laid = () => { if (FM.timeline) FM.timeline.rebuild(); };
    tiles.setAttribute('role', 'group'); tiles.setAttribute('aria-label', 'Moves');
    Object.keys(MOVES).forEach(k => {
      const b = mk('button', 'cam-tile'); b.type = 'button'; b.dataset.move = k; b.innerHTML = FILM; b.appendChild(mk('span', 'cam-tile-name', MOVES[k].name)); b.setAttribute('aria-pressed', String(now === k));
      b.addEventListener('click', () => { if (put(live(), k)) end(); else if (FM.toast) FM.toast('The camera is too short here'); }); tiles.appendChild(b);
    });
    wrap.append(tiles, h.rangeRow('How strong', () => S0.strong, v => { S0.strong = Math.round(v); again(); }, 5, 100, 1, laid), h.rangeRow('How long (seconds)', () => S0.long, v => { S0.long = Math.round(v * 10) / 10; again(); }, 0.2, 10, 0.1, laid));
    const ways = (MOVES[now] || MOVES.pan).ways, goes = h.segRow('Goes', (ways || MOVES.pan.ways).map((w, i) => [i ? -1 : 1, w]), () => S0.to, v => { S0.to = v; again(); laid(); });
    if (!ways) { goes.classList.add('bs-rows-off'); goes.inert = true; } wrap.appendChild(goes);
    wrap.append(h.kfNumRow(cam, 'camHand', 'Handheld', 0, 100, 1, 0, ''), who({ id: 'look', label: 'Look at', at: live, key: 'camLook', cam: cam, name: 'camLook' }, h)); body.appendChild(wrap);
  }
  const focusRow = (cam, h) => who({ id: 'focus', label: 'Focus on', cam: cam, name: 'focus.on', at: () => { const c = FM.layerById(FM.scene, cam.id) || cam; return c.focus || (c.focus = { enabled: false, distance: 0, dof: 200, blur: 0.5 }); }, key: 'on', tap: true, put: to => { if (to) (FM.layerById(FM.scene, cam.id) || cam).focus.enabled = true; } }, h);

  FM.film = { pose: pose, spread: spread, views: views, deep: deep, rows: rows, sway: sway, cover: cover, middle: middle, sharp: sharp, seen: seen, flat: flat, all: cams, filming: filming, another: another, follow: follow, renamed: renamed, safe: safe, clean: clean,
    MOVES: MOVES, set: S0, put: put, lit: lit, tap: tap, stop: stop, asking: () => !!ask, page: page, focusRow: focusRow };
})(window.FM);
