(function (FM) {
  'use strict';
  const EVEN = 128, TAU = Math.PI * 2, HARD = Math.cos(10 * Math.PI / 180), MOST = 12;
  const lerp = (a, b, f) => a + (b - a) * f, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mod = v => v - Math.floor(v), last = l => l[l.length - 1];
  const straight = (x, y, u, v) => { const s = [x, y, lerp(x, u, 1 / 3), lerp(y, v, 1 / 3), lerp(x, u, 2 / 3), lerp(y, v, 2 / 3), u, v]; s.line = true; return s; };
  let asking = false;
  function pieces(layer, x, y, w, h, t) {
    const parts = []; let part = null, cx = 0, cy = 0, sx = 0, sy = 0;
    const add = s => { if (!part) pen.moveTo(cx, cy); if ([2, 4, 6].some(i => Math.hypot(s[i] - s[0], s[i + 1] - s[1]) > 1e-6)) part.push(s); cx = s[6]; cy = s[7]; };
    const pen = {
      beginPath() {},
      moveTo(a, b) { part = []; parts.push(part); cx = sx = a; cy = sy = b; },
      lineTo(a, b) { add(straight(cx, cy, a, b)); },
      bezierCurveTo(a, b, c, d, e, f) { add([cx, cy, a, b, c, d, e, f]); },
      closePath() { if (part) add(straight(cx, cy, sx, sy)); part = null; },
      ellipse(ex, ey, rx, ry, turn, from, to, back) {
        let span = to - from; if (back) { if (span > 0) span -= TAU; if (!span && to !== from) span = -TAU; } else if (span < 0) span += TAU;
        const at = a => [ex + rx * Math.cos(a), ey + ry * Math.sin(a)], p = at(from), n = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-9)), st = span / n, k = 4 / 3 * Math.tan(st / 4);
        if (part) add(straight(cx, cy, p[0], p[1])); else pen.moveTo(p[0], p[1]);
        for (let i = 0; i < n; i++) { const a = from + st * i, b = a + st, q = at(b); add([cx, cy, cx - rx * Math.sin(a) * k, cy + ry * Math.cos(a) * k, q[0] + rx * Math.sin(b) * k, q[1] - ry * Math.cos(b) * k, q[0], q[1]]); }
      },
      rect(a, b, rw, rh) { pen.moveTo(a, b); pen.lineTo(a + rw, b); pen.lineTo(a + rw, b + rh); pen.lineTo(a, b + rh); pen.closePath(); },
      roundRect(a, b, rw, rh, r) {
        const q = Math.PI / 2; r = clamp(+r || 0, 0, Math.min(rw, rh) / 2); pen.moveTo(a + r, b); pen.lineTo(a + rw - r, b); pen.ellipse(a + rw - r, b + r, r, r, 0, -q, 0); pen.lineTo(a + rw, b + rh - r);
        pen.ellipse(a + rw - r, b + rh - r, r, r, 0, 0, q); pen.lineTo(a + r, b + rh); pen.ellipse(a + r, b + rh - r, r, r, 0, q, 2 * q); pen.lineTo(a, b + r); pen.ellipse(a + r, b + r, r, r, 0, 2 * q, 3 * q); pen.closePath();
      },
    };
    let mode = 'fill'; asking = true;
    try { mode = FM.traceShapePath(pen, layer, x, y, w, h, t); } finally { asking = false; }
    const out = parts.filter(p => p.length); out.open = mode === 'stroke';
    if (!out.open) out.forEach(p => { const a = p[0], z = last(p); if (Math.hypot(a[0] - z[6], a[1] - z[7]) > 1e-6) p.push(straight(z[6], z[7], a[0], a[1])); });
    return out;
  }
  const on = (s, u, i) => { const m = 1 - u; return m * m * m * s[i] + 3 * m * m * u * s[i + 2] + 3 * m * u * u * s[i + 4] + u * u * u * s[i + 6]; };
  const arm = (s, u, i) => { const m = 1 - u; return m * m * (s[i + 2] - s[i]) + 2 * m * u * (s[i + 4] - s[i + 2]) + u * u * (s[i + 6] - s[i + 4]); };
  const unit = (x, y) => { const l = Math.hypot(x, y); return l > 1e-9 ? [x / l, y / l] : null; };
  const outOf = s => unit(s[2] - s[0], s[3] - s[1]) || unit(s[4] - s[0], s[5] - s[1]) || unit(s[6] - s[0], s[7] - s[1]);
  const into = s => unit(s[6] - s[4], s[7] - s[5]) || unit(s[6] - s[2], s[7] - s[3]) || unit(s[6] - s[0], s[7] - s[1]);
  function lens(s) {
    if (s.cum) return s.cum;
    const n = s.line ? 1 : 16, c = [0]; let x = s[0], y = s[1];
    for (let i = 1; i <= n; i++) { const a = on(s, i / n, 0), b = on(s, i / n, 1); c.push(c[i - 1] + Math.hypot(a - x, b - y)); x = a; y = b; }
    return (s.cum = c);
  }
  const long = s => last(lens(s)), all = part => part.reduce((a, s) => a + long(s), 0);
  function share(s, d) {
    const c = lens(s), n = c.length - 1; if (d <= 0) return 0; if (d >= c[n]) return 1;
    let i = 1; while (i < n && c[i] < d) i++;
    return (i - 1 + (d - c[i - 1]) / Math.max(1e-12, c[i] - c[i - 1])) / n;
  }
  function between(s, u, v) {
    if (u <= 0 && v >= 1) return s;
    const k = v - u, X = [on(s, u, 0), on(s, v, 0)], Y = [on(s, u, 1), on(s, v, 1)];
    const o = [X[0], Y[0], X[0] + arm(s, u, 0) * k, Y[0] + arm(s, u, 1) * k, X[1] - arm(s, v, 0) * k, Y[1] - arm(s, v, 1) * k, X[1], Y[1]]; if (s.line) o.line = true; return o;
  }
  function stretch(part, from, to) {
    const out = []; let d = 0; part.forEach(s => { const l = long(s), u = share(s, from - d), v = share(s, to - d); if (from < d + l && to > d && v - u > 1e-7) out.push(between(s, u, v)); d += l; });
    out.cut = (from > 1e-6 ? 1 : 0) | (to < d - 1e-6 ? 2 : 0); return out;
  }
  function spot(part, d) {
    let p = last(part), u = 1; for (const s of part) { const l = long(s); if (d <= l) { p = s; u = share(s, d); break; } d -= l; }
    return { x: on(p, u, 0), y: on(p, u, 1), to: unit(arm(p, u, 0), arm(p, u, 1)) || (u < 0.5 ? outOf(p) : into(p)) };
  }
  const bends = (a, b) => { const p = into(a), q = outOf(b); return !!p && !!q && p[0] * q[0] + p[1] * q[1] < HARD; };
  function room(a, La, b, most) {
    if ([a, b].every(s => s.length === 1 && s[0].line)) return most;
    const angle = (p, q) => Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]); let p = into(last(a)), q = outOf(b[0]), T = angle(p, q), ok = most / 48, way = Math.sign(T) || 1; const least = Math.min(0.25, Math.abs(T) * 0.3);
    for (let k = 1; k <= 24; k++) {
      const d = most * k / 24, u = spot(a, La - d).to, v = spot(b, d).to; T += angle(u, p) + angle(q, v); p = u; q = v;
      if (k === 1 && T * way > Math.PI) { T -= way * TAU; way = -way; }
      if (T * way < least || T * way > Math.PI) return ok; ok = d;
    }
    return most;
  }
  function softened(part, by, open) {
    const n = part.length, ends = []; for (let i = open ? 1 : 0; i < n; i++) if (bends(part[(i + n - 1) % n], part[i])) ends.push(i);
    if (!ends.length) return part;
    const sides = open ? [0].concat(ends).map((e, i) => part.slice(e, i < ends.length ? ends[i] : n)) : ends.map((e, i) => { const z = ends[(i + 1) % ends.length], s = []; let k = e; do { s.push(part[k]); k = (k + 1) % n; } while (k !== z); return s; });
    const L = sides.map(all), N = sides.length, prev = i => (i + N - 1) % N, out = [];
    const cuts = sides.map((s, i) => (open && !i ? 0 : by * room(sides[prev(i)], L[prev(i)], s, Math.min(L[prev(i)], L[i]) / 2))), cut = i => cuts[i];
    sides.forEach((s, i) => {
      if (!open || i) {
        const a = spot(sides[prev(i)], L[prev(i)] - cut(i)), b = spot(s, cut(i)), turn = Math.acos(clamp(a.to[0] * b.to[0] + a.to[1] * b.to[1], -1, 1)), h = Math.hypot(b.x - a.x, b.y - a.y) * 2 / 3 * Math.tan(turn / 4) / Math.max(1e-6, Math.sin(turn / 2));
        out.push([a.x, a.y, a.x + a.to[0] * h, a.y + a.to[1] * h, b.x - b.to[0] * h, b.y - b.to[1] * h, b.x, b.y]);
      }
      stretch(s, open && !i ? 0 : cut(i), L[i] - (open && i === N - 1 ? 0 : cut((i + 1) % N))).forEach(p => out.push(p));
    });
    return out;
  }
  function measured(part) {
    const c = [0], hard = []; let area = 0, mx = 0, my = 0, m = 0;
    part.forEach((s, i) => {
      if (bends(part[(i + part.length - 1) % part.length], s)) hard.push(c[i]);
      const k = s.line ? 1 : 8; let x = s[0], y = s[1];
      for (let j = 1; j <= k; j++) { const a = on(s, j / k, 0), b = on(s, j / k, 1), d = Math.hypot(a - x, b - y); area += x * b - a * y; mx += (x + a) / 2 * d; my += (y + b) / 2 * d; m += d; x = a; y = b; }
      c.push(c[i] + long(s));
    });
    const L = last(c) || 1; return { part: part, c: c, L: L, area: area / 2, mid: [mx / (m || 1), my / (m || 1)], hard: hard.map(d => d / L) };
  }
  function read(M, u) {
    const d = mod(u) * M.L; let i = 0; while (i < M.part.length - 1 && M.c[i + 1] <= d) i++;
    const s = M.part[i], v = share(s, d - M.c[i]); return [on(s, v, 0), on(s, v, 1)];
  }
  const other = part => part.slice().reverse().map(s => { const o = [s[6], s[7], s[4], s[5], s[2], s[3], s[0], s[1]]; if (s.line) o.line = true; return o; });
  function sorted(parts) {
    const M = parts.map(measured), way = Math.sign(M.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a)).area) || 1, of = m => Math.sign(m.area) || way;
    const get = hole => M.filter(m => (of(m) !== way) === hole).map(m => (of(m) === (hole ? -1 : 1) ? m : measured(other(m.part)))).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
    return [get(false), get(true)];
  }
  const far = (a, b) => Math.hypot(a.mid[0] - b.mid[0], a.mid[1] - b.mid[1]);
  function couples(A, B) {
    const a = new Set(A), b = new Set(B), out = [], big = l => l.filter(m => Math.abs(m.area) > 0.8 * Math.abs(l[0].area));
    const wed = (P, Q, most) => {
      const all = []; P.forEach(x => Q.forEach(y => all.push([far(x, y), x, y]))); all.sort((p, q) => p[0] - q[0]);
      for (const c of all) { if (!most) return; if (a.has(c[1]) && b.has(c[2])) { out.push([c[1], c[2]]); a.delete(c[1]); b.delete(c[2]); most--; } }
    };
    if (A.length && B.length) { wed(big(A), big(B), 1); wed(A, B, Infinity); }
    a.forEach(x => out.push([x, null])); b.forEach(y => out.push([null, y])); return out;
  }
  function pair(A, B) {
    const even = Array.from({ length: EVEN }, (x, i) => i / EVEN), order = l => l.sort((p, q) => p - q).filter((v, i, s) => !i || v - s[i - 1] > 1e-7);
    if (!A || !B) { const M = A || B, at = order(even.concat(M.hard)).map(u => read(M, u)), dot = at.map(() => M.mid); return A ? [at, dot] : [dot, at]; }
    const n = 64, a = [], b = []; for (let i = 0; i < n; i++) { a.push(read(A, i / n)); b.push(read(B, i / n)); }
    let off = 0, best = Infinity;
    for (let k = 0; k < n; k++) { let s = 0; for (let i = 0; i < n && s < best; i++) { const q = b[(i + k) % n]; s += (a[i][0] - q[0]) * (a[i][0] - q[0]) + (a[i][1] - q[1]) * (a[i][1] - q[1]); } if (s < best) { best = s; off = k / n; } }
    const u = order(even.concat(A.hard, B.hard.map(h => mod(h - off)))); return [u.map(v => read(A, v)), u.map(v => read(B, v + off))];
  }
  function ways(P, Q) { const a = sorted(P), b = sorted(Q); return couples(a[0], b[0]).concat(couples(a[1], b[1])).map(c => pair(c[0], c[1])); }
  const list = layer => (layer.turns && Array.isArray(layer.turns.into) ? layer.turns.into : []);
  const num = (v, t) => { const n = FM.isAnimated(v) ? FM.evalProp(v, t) : +v; return isFinite(n) ? n : 0; };
  const when = t => (t == null ? FM.time || 0 : t), softly = (layer, t) => clamp(num(layer.soft || 0, t), 0, 1);
  function stands(layer, t) { const n = list(layer).length; if (!n) return 0; const at = clamp(num(layer.turns.at, t), -0.5, n + 0.5), k = Math.round(at); return Math.abs(at - k) < 1e-4 ? k : at; }
  function guest(S, w, h, t) {
    const a = Array.isArray(S.asp) ? S.asp : [1, 1], k = Math.min(w / a[0], h / a[1]), gw = a[0] * k, gh = a[1] * k;
    return pieces(Object.assign({ closed: true }, S, { type: 'shape', shapeW: gw, shapeH: gh, cornerRadius: (+S.cornerRadius || 0) * k }), (w - gw) / 2, (h - gh) / 2, gw, gh, t);
  }
  const held = layer => { const e = FM.pointEdit; return !!(e && e.isActive && e.isActive() && e.layerId() === layer.id) && !FM.playing && !FM._exporting; };
  const kept = new Map();
  function keep(key, make) { let v = kept.get(key); if (v === undefined) { if (kept.size > 63) kept.delete(kept.keys().next().value); kept.set(key, v = make()); } return v; }
  function points(P, w, h) {
    if (P.said) return P.said;
    return (P.said = P.map(p => {
      const n = p.length, o = [], bent = q => !!q && !q.line;
      for (let i = 0; i < n + (P.open ? 1 : 0); i++) {
        const s = p[i], b = i ? p[i - 1] : P.open ? null : p[n - 1], x = s ? s[0] : b[6], y = s ? s[1] : b[7];
        o.push(bent(s) || bent(b) ? [x / w, y / h, 1, bent(s) ? (s[2] - x) / w : 0, bent(s) ? (s[3] - y) / h : 0, bent(b) ? (b[4] - x) / w : 0, bent(b) ? (b[5] - y) / h : 0] : [x / w, y / h]);
      }
      if (P.open) o.cut = p.cut || 0; return o;
    }));
  }
  function own(layer, soft, w, h, t) {
    if (!soft) return pieces(layer, 0, 0, w, h, t);
    const P = pieces(Object.assign({}, layer, { trimStart: null, trimEnd: null }), 0, 0, w, h, t), S = P.map(p => softened(p, soft, P.open)); S.open = P.open; if (!P.open) return S;
    const pc = (v, d) => clamp(v == null ? d : num(v, t), 0, 100) / 100, a = pc(layer.trimStart, 0), b = pc(layer.trimEnd, 100), T = S.reduce((q, p) => q + all(p), 0), from = Math.min(a, b) * T, to = Math.max(a, b) * T, out = []; let d = 0;
    S.forEach(p => { const l = all(p), q = stretch(p, from - d, to - d); if (q.length) out.push(q); d += l; }); out.open = true; return out;
  }
  FM.shapeNow = function (layer, w, h, t) {
    if (asking || !(layer.soft || layer.turns) || !(w > 0 && h > 0)) return null;
    const T = when(t), soft = layer.shape === 'rect' ? 0 : softly(layer, T), S = list(layer);
    const mine = () => [layer.shape, layer.sides, layer.cornerRadius, layer.closed, soft, JSON.stringify(FM.shapeParams(layer, T))].join('|') + (layer.shape === 'path' ? JSON.stringify(FM.evalShapeSubs(layer, T)) + (layer.closed ? '' : num(layer.trimStart || 0, T) + ' ' + num(layer.trimEnd == null ? 100 : layer.trimEnd, T)) : '');
    const say = i => (i ? JSON.stringify(S[i - 1]) : mine()) + '|' + w + '|' + h, whole = i => keep(say(i), () => (i ? guest(S[i - 1], w, h, T) : own(layer, soft, w, h, T)));
    let at = S.length && !held(layer) ? stands(layer, T) : 0; if (at && whole(0).open) at = 0;
    if (!at && !soft) return null;
    const from = clamp(Math.floor(at), 0, Math.max(0, S.length - 1)), f = at - from;
    if (f === 0 || f === 1) { const P = whole(from + f); return P.length || !at ? { parts: points(P, w, h), open: P.open } : null; }
    if (!whole(from).length || !whole(from + 1).length) return null;
    const W = keep('way|' + say(from) + '|' + say(from + 1), () => ways(whole(from), whole(from + 1)));
    return { parts: W.map(c => c[0].map((p, i) => [lerp(p[0], c[1][i][0], f) / w, lerp(p[1], c[1][i][1], f) / h])), open: false };
  };
  const boxed = layer => pieces(layer, 0, 0, layer.shapeW || 1, layer.shapeH || 1, when());
  const shut = layer => !!layer && layer.type === 'shape' && !boxed(layer).open;
  function softens(layer) {
    if (!layer || layer.type !== 'shape' || layer.shape === 'rect') return false; if (layer.soft) return true;
    const K = FM.shapeKindOf(layer); if ((K && K.sets.some(s => s.key === 'round')) || (FM.pathBrushRuns && FM.pathBrushRuns(layer, when()))) return false;
    const P = boxed(layer); return P.some(p => p.some((s, i) => (i || !P.open) && bends(p[(i + p.length - 1) % p.length], s)));
  }
  const LATER = 1;
  const snap = t => (FM.snapFrame ? FM.snapFrame(t) : t);
  function add(layer, S) {
    const T = layer.turns || (layer.turns = { into: [], at: 0 }), n = T.into.length; if (n >= MOST) return null;
    const frame = 1 / (FM.scene.project.fps || 30), a = layer.start || 0, z = Math.max(a, snap(a + (layer.duration || 0)) - frame), now = clamp(when(), a, z);
    const key = (t, v) => ({ t: snap(t), v: v, e: 'easeInOut', bez: FM.EASE_PRESETS.easeInOut.slice() });
    let to; T.into.push(S);
    if (!FM.isAnimated(T.at)) { const from = Math.max(a, Math.min(now, z - LATER)); to = Math.min(z, from + LATER); T.at = { kf: [key(from, num(T.at)), key(to, n + 1)] }; }
    else {
      const kf = T.at.kf, end = kf.reduce((m, k) => Math.max(m, k.t), a), first = kf.reduce((m, k) => Math.min(m, k.t), z); to = now > end + 0.05 ? now : end + LATER;
      if (to > z) {
        to = z; const ways = kf.length - 1;
        if (z - end < 0.2 && ways > 0 && end > first) {
          const t0 = Math.max(a, Math.min(first, z - (ways + 1) * 2 * frame)), k = (z - t0) * ways / (ways + 1) / (end - first); kf.forEach(q => { q.t = snap(t0 + (q.t - first) * k); });
        }
      }
      kf.push(key(to, n + 1)); kf.sort((p, q) => p.t - q.t);
    }
    return snap(to);
  }
  function drop(layer, i) {
    const T = layer.turns; if (!T || !T.into[i]) return; T.into.splice(i, 1); if (!T.into.length) { delete layer.turns; return; }
    const v = x => (x > i + 1 ? x - 1 : x > i ? i : x);
    if (!FM.isAnimated(T.at)) { T.at = v(num(T.at)); return; }
    const left = T.at.kf.filter(k => k.v !== i + 1); if (!left.length) { T.at = 0; return; } left.forEach(k => { k.v = v(k.v); }); T.at.kf = left;
  }
  const whenIs = (layer, i) => { const at = layer.turns && layer.turns.at, k = FM.isAnimated(at) ? at.kf.find(q => Math.abs(q.v - i - 1) < 1e-6) : null; return k ? k.t : null; };
  const copy = v => JSON.parse(JSON.stringify(v));
  function offers(layer) {
    const tab = FM.addMenu._tabs().find(x => x.key === 'shape'), out = [];
    FM.scene.layers.forEach(L => {
      if (L.id === layer.id || L.type !== 'shape' || L.shape !== 'path' || !L.closed) return; const subs = FM.evalShapeSubs(L, when()); if (!subs.length) return;
      out.push({ shape: 'path', name: String(L.name || 'Custom shape').slice(0, 40), asp: [L.shapeW || 1, L.shapeH || 1], subs: copy(subs) });
    });
    ((tab && tab.options) || []).forEach(o => {
      const k = o.add && o.add.shape, x = (o.add && o.add.shapeOpts) || {}; if (!k) return;
      const S = { shape: k, name: o.label, asp: (x.aspect || (FM.SHAPE_ASPECT && FM.SHAPE_ASPECT[k]) || [1, 1]).slice(0, 2) };
      if (x.extra && x.extra.sides) S.sides = x.extra.sides; if (FM.shapeKinds && FM.shapeKinds[k]) S.shp = {};
      if (shut(Object.assign({ type: 'shape' }, S))) out.push(S);
    });
    return out;
  }
  const self = layer => ({ shape: layer.shape, name: String(layer.name || ''), asp: [layer.shapeW || 1, layer.shapeH || 1], sides: layer.sides, cornerRadius: layer.cornerRadius, shp: layer.shp, subs: layer.shape === 'path' ? FM.evalShapeSubs(layer, when()) : undefined });
  const pics = new Map();
  function picture(S) {
    const key = JSON.stringify(S); let d = pics.get(key);
    if (d === undefined) { const q = v => v.toFixed(1); d = guest(S, 24, 24, when()).map(p => 'M' + q(p[0][0]) + ' ' + q(p[0][1]) + p.map(s => (s.line ? 'L' + q(s[6]) + ' ' + q(s[7]) : 'C' + s.slice(2).map(q).join(' '))).join('') + 'Z').join(''); if (pics.size > 199) pics.clear(); pics.set(key, d); }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg>';
  }
  const same = (a, b) => a.shape === b.shape && a.name === b.name && JSON.stringify(a.subs) === JSON.stringify(b.subs);
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), known = k => typeof k === 'string' && (k === 'path' || k === 'rect' || k === 'ellipse' || has(FM.SHAPE_POLYS, k) || has(FM.shapeKinds, k));
  const real = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : null);
  function clean(S) {
    if (!S || typeof S !== 'object' || !known(S.shape)) return null;
    const a = Array.isArray(S.asp) ? S.asp.slice(0, 2).map(v => real(v, 1e-3, 1e5)) : [], o = { shape: S.shape, name: typeof S.name === 'string' ? S.name.slice(0, 40) : '', asp: a[0] && a[1] ? a : [1, 1] };
    const n = real(S.sides, 3, 60), K = has(FM.shapeKinds, S.shape) ? FM.shapeKinds[S.shape] : null; if (n) o.sides = Math.round(n);
    if (K && S.shp && typeof S.shp === 'object') { o.shp = {}; K.sets.forEach(s => { const v = has(S.shp, s.key) ? real(S.shp[s.key], s.min, s.max) : null; if (v != null) o.shp[s.key] = v; }); }
    if (S.shape === 'path') {
      o.subs = (Array.isArray(S.subs) ? S.subs : []).slice(0, 200).map(p => (Array.isArray(p) ? p : []).slice(0, 5000).map(q => (Array.isArray(q) ? q.slice(0, 7).map(v => real(v, -100, 100)) : [])).filter(q => q.length > 1 && !q.includes(null))).filter(p => p.length > 1);
      if (!o.subs.length) return null;
    }
    return shut(Object.assign({ type: 'shape', closed: true }, o)) ? o : null;
  }

  FM.shapeTurn = {
    list: list, add: add, drop: drop, offers: offers, self: self, picture: picture, same: same, shut: shut, softens: softens, whenIs: whenIs, clean: clean, MOST: MOST,
    at: (layer, t) => stands(layer, when(t)), _pieces: pieces, _soft: softened, _ways: ways, _long: all,
  };
})(window.FM);
