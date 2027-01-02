(function () {
  'use strict';
  const FM = window.FM = window.FM || {}, TX = FM.TEXT_FX, K = FM._letterKit;
  if (!TX || !K || !FM.EFFECTS) return;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, soft = x => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); }, INK = /\S/;
  const hash = (a, b, c) => { let n = Math.imul((a | 0) + 1009, 0x9E3779B1) ^ Math.imul((b | 0) + 509, 0x85EBCA77) ^ Math.imul((c | 0) + 7, 0xC2B2AE3D); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const wavy = (x, a, b) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return 2 * mix(hash(i, a, b), hash(i + 1, a, b), k) - 1; };
  const num = (p, k, d, t, lo, hi) => { let v = p[k] == null ? d : +FM.evalProp(p[k], t); if (!isFinite(v)) v = d; return cl(v, lo, hi); };
  const pick = (p, k, d, t, most) => { const v = p[k] == null ? d : Math.round(+FM.evalProp(p[k], t)); return isFinite(v) ? cl(v, 0, most) : d; };
  const tint = (p, k, d, t) => { const v = p[k] == null ? d : FM.evalProp(p[k], t); return typeof v === 'string' && v.length <= 64 && /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9.,%\s/]+\))$/i.test(v.trim()) ? v.trim() : d; };
  const flag = (p, k, d) => (p[k] == null ? d : !!p[k] && p[k] !== '0');
  const add = (st, list, f) => { st[list] = (st[list] || []).concat([f]); };
  const lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), out = v => Math.round(255 * cl(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1)).toString(16).padStart(2, '0');
  const lab = c => {
    const q = FM._hexToRGB(c).map(lin), l = Math.cbrt(0.4122214708 * q[0] + 0.5363325363 * q[1] + 0.0514459929 * q[2]), m = Math.cbrt(0.2119034982 * q[0] + 0.6806995451 * q[1] + 0.1073969566 * q[2]), s = Math.cbrt(0.0883024619 * q[0] + 0.2817188376 * q[1] + 0.6299787005 * q[2]);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const unlab = q => {
    const l = Math.pow(q[0] + 0.3963377774 * q[1] + 0.2158037573 * q[2], 3), m = Math.pow(q[0] - 0.1055613458 * q[1] - 0.0638541728 * q[2], 3), s = Math.pow(q[0] - 0.0894841775 * q[1] - 1.291485548 * q[2], 3);
    return '#' + out(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) + out(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) + out(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  };
  const there = c => {
    let m = /^#(?:[0-9a-f]{3}([0-9a-f])|[0-9a-f]{6}([0-9a-f]{2}))$/i.exec(c); if (m) return parseInt(m[1] ? m[1] + m[1] : m[2], 16) / 255;
    m = /^(?:rgb|hsl)a?\((.*)\)$/i.exec(c); m = m && m[1].match(/[\d.]+%?/g);
    return m && m.length > 3 ? cl(parseFloat(m[3]) / (/%$/.test(m[3]) ? 100 : 1), 0, 1) : 1;
  };
  const _between = new Map();
  function between(a, b, k) {
    k = Math.round(cl(k, 0, 1) * 64) / 64;
    if (k <= 0 || a === b) return a;
    if (k >= 1) return b;
    const key = a + '|' + b + '|' + k; let v = _between.get(key);
    if (!v) { const p = lab(a), q = lab(b); const o = mix(there(a), there(b), k); v = unlab(p.map((x, i) => mix(x, q[i], k))) + (o < 0.998 ? Math.round(255 * o).toString(16).padStart(2, '0') : ''); if (_between.size > 4000) _between.clear(); _between.set(key, v); }
    return v;
  }

  const apart = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.22; };
  const FINER = { line: 0, word: 1, char: 2 }, BY = ['char', 'word', 'line'];
  const C = ['#ff4b54', '#ffd23f', '#2fc6b3', '#4ea8ff'];
  TX.textcolors = function (st, p, t, info) {
    const k = num(p, 'amount', 1, t, 0, 1), n = pick(p, 'count', 3, t, 4) || 3;
    if (k > 0) add(st, 'touch', { is: 'colours', by: BY[pick(p, 'by', 0, t, 2)], k: k, of: C.slice(0, Math.max(2, n)).map((c, i) => tint(p, 'c' + (i + 1), c, t)), len: num(p, 'length', 1, t, 0.2, 60), blend: num(p, 'blend', 0, t, 0, 1),
      at: K.run(p.speed == null ? 5 : p.speed, t, info.localT) + num(p, 'phase', 0, t, -1e5, 1e5), on: pick(p, 'where', 0, t, 2) });
  };
  TX.textswell = function (st, p, t) {
    const a = num(p, 'amount', 60, t, -95, 600) / 100, lift = num(p, 'lift', 12, t, -600, 600) / 100, k = num(p, 'tint', 1, t, 0, 1);
    if (!a && !lift && !k) return;
    add(st, 'touch', { is: 'swell', by: 'char', a: a, lift: lift, k: k, col: tint(p, 'color', '#ffd23f', t), wide: num(p, 'width', 5, t, 0.5, 100), from: pick(p, 'from', 0, t, 2), room: flag(p, 'room', true), apart: pick(p, 'lines', 0, t, 1) === 1,
      place: pick(p, 'timing', 0, t, 1) === 1 ? num(p, 'position', 0.5, t, 0, 1) : null, every: num(p, 'every', 1.6, t, 0.05, 120), rest: num(p, 'rest', 0.4, t, 0, 120) });
  };
  TX.textflip = function (st, p, t) {
    const own = pick(p, 'timing', 0, t, 1) === 1, at = own ? num(p, 'turned', 0.4, t, 0, 1) : null;
    if (own && !at) return;
    add(st, 'touch', { is: 'flip', by: BY[pick(p, 'by', 0, t, 1)], over: pick(p, 'axis', 0, t, 1) === 1, secs: num(p, 'secs', 0.7, t, 0.05, 60), gap: num(p, 'delay', 0.07, t, 0, 10), rest: num(p, 'rest', 1, t, 0, 120), place: at,
      back: pick(p, 'back', 1, t, 1) === 1 ? tint(p, 'color', '#ff4b54', t) : null, shade: num(p, 'shade', 0.4, t, 0, 1) });
  };
  const turns = (v, t, tl) => { const n = v == null ? 0 : FM.isAnimated(v) ? FM.integrateProp(v, t - (isFinite(tl) ? tl : t), t, u => Math.max(0, +FM.evalProp(v, u) || 0)) : K.run(v, t, tl); return n > 0 && isFinite(n) ? n + 1e-9 : 0; };
  TX.textransom = function (st, p, t, info) {
    if (st.touch) st.touch = st.touch.filter(f => f.is !== 'papers');
    add(st, 'touch', { is: 'papers', by: 'char', set: pick(p, 'papers', 0, t, 2), a: tint(p, 'paper', '#f4efe2', t), b: tint(p, 'ink', '#17150f', t), twist: num(p, 'twist', 7, t, 0, 90) * Math.PI / 180, size: num(p, 'size', 0.3, t, 0, 1), room: num(p, 'space', 0.04, t, -0.3, 3),
      torn: pick(p, 'edge', 0, t, 1) === 1, faces: pick(p, 'faces', 0, t, 1) === 0, cases: pick(p, 'cases', 0, t, 1) === 0, turn: turns(p.rate, t, info.localT), seed: num(p, 'seed', 8, t, 0, 9999) | 0 });
  };
  function plan(touch, units, env) {
    const acts = units.map(u => (INK.test(u.s) ? { sc: 1, scx: 1, scy: 1, dx: 0, dy: 0, rot: 0, along: 0, alpha: 1, ink: null, line: null, over: null, paper: null } : null));
    const own = new Map();
    let was = null, word = null;
    units.forEach((u, i) => {
      let G = own.get(u.ck);
      if (!G) own.set(u.ck, G = { ck: u.ck, all: [], ink: [], words: [], lines: new Map() });
      if (!G.lines.has(u.li)) G.lines.set(u.li, []);
      const line = G.lines.get(u.li), fresh = !was || was.li !== u.li || was.ck !== u.ck;
      G.all.push(i); line.push(i);
      if (!acts[i]) word = null;
      else {
        if (fresh || !word) G.words.push(word = []);
        word.push(i);
        u.n = G.ink.length; u.wd = G.words.length - 1; u.ln = G.lines.size - 1; u.word = word;
        G.ink.push(i);
      }
      was = u;
    });
    touch.forEach(f => own.forEach(G => { if (G.ink.length) DO[f.is](f, G, units, acts, env); }));
    return acts;
  }
  const inked = (A, u, c, k) => {
    if (!(k > 0)) return;
    const own = A.ink || (A.over ? null : u.ink);
    if (k >= 1) { A.ink = c; A.over = null; } else if (own) A.ink = between(own, c, k); else A.over = (A.over || []).concat([[c, k]]);
  };
  function shove(idx, more, units, acts, al) {
    const E = more.reduce((a, b) => a + b, 0) * (al === 'left' ? 0 : al === 'right' ? 1 : 0.5); let s = 0;
    idx.map((i, k) => [units[i].m, i, more[k]]).sort((a, b) => a[0] - b[0]).forEach(q => { if (acts[q[1]]) acts[q[1]].along += s + q[2] / 2 - E; s += q[2]; });
  }
  const DO = {
    colours(f, G, units, acts, env) {
      const n = f.of.length;
      G.ink.forEach(i => {
        const u = units[i], v = (f.by === 'char' ? u.n : f.by === 'word' ? u.wd : u.ln) / f.len - f.at, at = Math.floor(v), h = v - at, i0 = ((at % n) + n) % n, c = between(f.of[i0], f.of[(i0 + 1) % n], f.blend > 0 ? soft((h - 1 + f.blend) / f.blend) : 0);
        if (f.on !== 1) inked(acts[i], u, c, f.k);
        if (f.on !== 0) acts[i].line = between(acts[i].line || env.edge || c, c, f.k);
      });
    },
    swell(f, G, units, acts, env) {
      const lines = Array.from(G.lines.values()), pos = [], W = idx => { let s = 0; idx.forEach(i => { pos[i] = s + units[i].w / 2; s += units[i].w; }); return s; };
      const long = f.apart ? Math.max.apply(null, lines.map(W)) : W(G.all), half = Math.max(0.5, f.wide / 2) * 1.3 * long / Math.max(1, f.apart ? G.all.length / lines.length : G.all.length);
      let at = f.place;
      if (at == null) { const s = env.since(G.ck) + 0.3 * f.every, c = s - Math.floor(s / (f.every + f.rest)) * (f.every + f.rest); if (c > f.every) return; at = c / f.every; }
      const c = mix(-half, long + half, at), more = [];
      G.all.forEach(i => {
        const d = Math.abs(pos[i] - c) / half, g = d < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * d) : 0, A = acts[i], z = Math.max(0.05, 1 + f.a * g);
        more[i] = A && f.room ? units[i].w * (z - 1) : 0;
        if (!A || !g) return;
        A.sc *= z; A.dy -= env.fs * (f.lift * g + (f.from === 0 ? 0.36 : f.from === 2 ? -0.36 : 0) * (z - 1));
        inked(A, units[i], f.col, f.k * soft(1.5 * g));
      });
      if (f.room) lines.forEach(idx => shove(idx, idx.map(i => more[i]), units, acts, env.al));
    },
    flip(f, G, units, acts, env) {
      const each = f.by === 'word' ? G.words : G.ink.map(i => [i]), wave = f.secs + (each.length - 1) * f.gap;
      let s, r = 0;
      if (f.place != null) s = f.place * wave;
      else { const T = Math.max(0, env.since(G.ck)) + 0.4 * f.secs, all = wave + f.rest; r = Math.floor(T / all); s = T - r * all; }
      each.forEach((idx, k) => {
        const u = cl((s - k * f.gap) / f.secs, 0, 1), a = Math.PI * (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2), c = Math.cos(a) * (r % 2 ? -1 : 1), z = Math.max(0.012, Math.abs(c));
        if (z > 0.99999 && c > 0) return;
        const on = i => units[i].m + acts[i].along, mid = idx.length > 1 ? (Math.min.apply(null, idx.map(i => on(i) - units[i].w / 2)) + Math.max.apply(null, idx.map(i => on(i) + units[i].w / 2))) / 2 : on(idx[0]);
        idx.forEach(i => {
          const A = acts[i];
          if (f.over) A.scy *= z; else { A.scx *= z; A.along += (on(i) - mid) * (z - 1); }
          if (c < 0 && f.back) inked(A, units[i], f.back, 1);
          if (f.shade > 0 && z < 0.999) inked(A, units[i], '#000000', f.shade * Math.sqrt(1 - z * z));
        });
      });
    },
    papers(f, G, units, acts, env) {
      const set = f.set === 1 ? PAPERS.filter(q => q[3]) : f.set === 2 ? [[f.a, f.b, 3], [f.b, f.a, 1]] : [[f.a, f.b, 5]].concat(PAPERS.slice(1)), all = set.reduce((n, q) => n + q[2], 0), fs = env.fs, size = [], wide = [];
      let last = -1, all1 = 1;
      env.ctx.save();
      G.ink.forEach(i => {
        const u = units[i], A = acts[i], step = Math.floor(f.turn + hash(f.seed, u.n, 91)), h = k => hash(f.seed * 131 + step, u.n, k);
        let v = h(1) * all, no = 0;
        while (no < set.length - 1 && (v -= set[no][2]) >= 0) no++;
        if (no === last && set.length > 1) no = (no + 1 + Math.floor(h(2) * (set.length - 1))) % set.length;
        last = no;
        size[i] = 0.9 * (1 + f.size * (h(3) - 0.42));
        A.rot += f.twist * (2 * h(4) - 1);
        A.dy += fs * 0.07 * (2 * h(5) - 1);
        A.paper = { col: set[no][0], ink: set[no][1], torn: f.torn, seed: Math.floor(h(6) * 1e6), print: Math.floor(h(7) * 8), face: f.faces ? FACES[Math.floor(h(8) * FACES.length)] : null, big: f.cases ? h(9) < 0.62 : null, small: f.cases };
        A.ink = set[no][1]; A.over = null;
        const font = env.ctx.font, q = sheet(env.ctx, A.paper, u.s, fs); env.ctx.font = font;
        wide[i] = (q.x1 - q.x0) * size[i];
      });
      env.ctx.restore();
      G.lines.forEach(idx => { const l = idx.filter(i => acts[i]); if (l.length) all1 = Math.min(all1, (l.reduce((n, i) => n + units[i].w - env.sp, 0) + fs * (OVER - l.length * Math.min(f.room, ROOM))) / l.reduce((n, i) => n + wide[i], 0)); });
      all1 = Math.max(0.35, all1);
      G.ink.forEach(i => { acts[i].sc *= size[i] * all1; });
      G.lines.forEach(idx => shove(idx, idx.map(i => (acts[i] ? wide[i] * all1 + fs * f.room + env.sp - units[i].w : 0)), units, acts, env.al));
    }
  };
  const laid = (A, B) => (B ? Object.assign({}, A, { sc: A.sc * B.sc, scx: A.scx * B.scx, scy: A.scy * B.scy, rot: A.rot + B.rot, dx: A.dx + B.dx, dy: A.dy + B.dy, alpha: A.alpha * B.alpha, along: B.along, own: B }) : A);
  function ink(ctx, B, s, x, fa, on, w, pos, col, lit) {
    const P = B.paper, was = ctx.fillStyle, l0 = K.lit();
    if (P) { s = cut(ctx, P, s); x = 0; }
    if (B.ink && !lit) { ctx.fillStyle = B.ink; K.lit(ctx.fillStyle); }
    K.text(ctx, s, x, 0, fa, on, w, pos, B.line || col);
    if (B.over && !lit && !K.how() && (K.round() === 0 || K.round() === 3)) {
      const a = ctx.globalAlpha;
      ctx.shadowColor = 'transparent'; ctx.filter = 'none';
      B.over.forEach(o => { ctx.fillStyle = o[0]; K.lit(ctx.fillStyle); ctx.globalAlpha = a * o[1]; K.fill(ctx, s, x, 0, fa); });
      ctx.globalAlpha = a;
    }
    K.lit(l0); ctx.fillStyle = was;
  }
  const OVER = 0.12, ROOM = 0.04;
  const PAPERS = [['#f4efe2', '#17150f', 5, 1], ['#ffffff', '#17150f', 4, 1], ['#17150f', '#f6f1e6', 3, 1], ['#e8dfca', '#b3202a', 2], ['#e23b3f', '#fff6ea', 2], ['#f5c93d', '#17150f', 2], ['#234a86', '#f6f1e6', 1], ['#c9c4b8', '#17150f', 2, 1]];
  const FACES = ['700 1px Georgia, "Times New Roman", serif', '400 1px Impact, "Arial Black", "Avenir Next Condensed", sans-serif', '700 1px "Courier New", Courier, monospace', '700 1px Helvetica, Arial, sans-serif', 'italic 700 1px "Times New Roman", Times, serif',
    '900 1px "Arial Black", "Avenir Next", "Helvetica Neue", Arial, sans-serif', '400 1px Didot, "Bodoni 72", "Bodoni MT", Georgia, serif', '700 1px "American Typewriter", Rockwell, "Courier New", serif'];
  function sheet(ctx, P, s, fs) {
    s = cut(ctx, P, s);
    const m = ctx.measureText(s), or = (v, d) => (isFinite(v) ? v : d), l = or(m.actualBoundingBoxLeft, m.width / 2), r = or(m.actualBoundingBoxRight, m.width / 2), pad = fs * 0.07, mid = (r - l) / 2, half = Math.max(fs * 0.1, (l + r) / 2) + pad * 1.15;
    return { s: s, x0: mid - half, x1: mid + half, y0: -Math.max(fs * 0.24, or(m.actualBoundingBoxAscent, fs * 0.36)) - pad, y1: Math.max(fs * 0.24, or(m.actualBoundingBoxDescent, fs * 0.36)) + pad, pad: pad };
  }
  function cut(ctx, P, s) {
    if (P.face) ctx.font = P.face.replace('1px', (K.px(ctx.font)) + 'px');
    ctx.textAlign = 'center'; if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; if ('wordSpacing' in ctx) ctx.wordSpacing = '0px';
    if (P.small && !K.coded(s)) { const v = P.big ? s.toUpperCase() : s.toLowerCase(); if (v.length === s.length) s = v; }
    return s;
  }
  function paper(ctx, B, s, fs) {
    const P = B.paper;
    if (!P || K.how() || !INK.test(s)) return;
    ctx.save();
    const { x0, x1, y0, y1, pad } = sheet(ctx, P, s, fs);
    const h = k => 2 * hash(P.seed, 5, k) - 1, j = fs * 0.045, c = [[x0 + j * h(1), y0 + j * h(2)], [x1 + j * h(3), y0 + j * h(4)], [x1 + j * h(5), y1 + j * h(6)], [x0 + j * h(7), y1 + j * h(8)]], pts = [];
    c.forEach((a, i) => {
      const b = c[(i + 1) % 4], far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = P.torn ? Math.max(4, Math.min(28, Math.round(far / fs * 22))) : h(20 + i) > 0.35 ? 2 : 1;
      for (let k = 0; k < n; k++) { const u = k / n, e = k ? (P.torn ? fs * 0.02 * (wavy(k * 0.9, P.seed, i) + 0.6 * (2 * hash(P.seed, k, 40 + i) - 1)) : j * 0.5 * h(30 + i)) : 0; pts.push([mix(a[0], b[0], u) + (b[1] - a[1]) / far * e, mix(a[1], b[1], u) - (b[0] - a[0]) / far * e]); }
    });
    const trace = (dx, dy) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0] + dx, q[1] + dy) : ctx.moveTo(q[0] + dx, q[1] + dy))); ctx.closePath(); }, a = ctx.globalAlpha;
    ctx.fillStyle = '#000000'; ctx.globalAlpha = a * 0.13; trace(fs * 0.012, fs * 0.022); ctx.fill(); trace(fs * 0.02, fs * 0.04); ctx.fill();
    ctx.globalAlpha = a; ctx.fillStyle = P.col; trace(0, 0); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.filter = 'none';
    if (P.print < 3) {
      ctx.clip(); ctx.fillStyle = ctx.strokeStyle = P.ink; const thin = Math.max(0.5, fs * 0.012);
      if (P.print === 0) { ctx.globalAlpha = a * 0.8; ctx.lineWidth = thin * 1.4; const q = pad * 0.42; ctx.strokeRect(x0 + q, y0 + q, x1 - x0 - 2 * q, y1 - y0 - 2 * q); }
      else if (P.print === 1) { ctx.globalAlpha = a * 0.5; [y0 + pad * 0.45, y1 - pad * 0.45].forEach(y => ctx.fillRect(x0 - pad, y - thin / 2, x1 - x0 + 2 * pad, thin)); }
      else { ctx.globalAlpha = a * 0.16; const g = fs * 0.075; ctx.beginPath(); for (let y = y0, r = 0; y < y1 + g; y += g * 0.87, r++) for (let x = x0 - (r % 2) * g / 2; x < x1 + g; x += g) { ctx.moveTo(x + g * 0.26, y); ctx.arc(x, y, g * 0.26, 0, 7); } ctx.fill(); }
    }
    ctx.restore();
    ctx.shadowColor = 'transparent'; ctx.filter = 'none';
  }
  const when = (p, t, info) => ({ place: pick(p, 'timing', 0, t, 2) === 2 ? num(p, 'drawn', 1, t, 0, 1) : null, again: pick(p, 'timing', 0, t, 2) === 1, secs: num(p, 'secs', 0.8, t, 0.02, 60), wait: num(p, 'wait', 0, t, 0, 600), some: pick(p, 'part', 0, t, 1) === 1, from: Math.round(num(p, 'from', 1, t, 1, 9999)), to: Math.round(num(p, 'to', 1, t, 1, 9999)) });
  TX.textmarker = function (st, p, t, info) {
    const f = Object.assign(when(p, t, info), { is: 'marker', col: tint(p, 'color', '#ffe04a', t), tall: num(p, 'height', 100, t, 2, 300) / 100, at: num(p, 'place', 0, t, -3, 3), rough: num(p, 'rough', 0.35, t, 0, 1), lean: num(p, 'slant', -1, t, -45, 45), solid: num(p, 'opacity', 1, t, 0, 1), ink: pick(p, 'words', 1, t, 1) === 1 ? tint(p, 'wordcolor', '#17150f', t) : null });
    if (f.place !== 0 && f.solid > 0) add(st, 'marks', f);
  };
  TX.textpen = function (st, p, t, info) {
    const f = Object.assign(when(p, t, info), { is: 'pen', kind: pick(p, 'style', 4, t, 6), col: tint(p, 'color', '#ff4b54', t), thick: num(p, 'thick', 0.08, t, 0.004, 1), gap: num(p, 'gap', 0.08, t, -3, 3), rough: num(p, 'rough', 0.4, t, 0, 1), turn: turns(p.boil, t, info.localT) });
    if (f.place !== 0) { f.over = f.kind > 4; add(st, 'marks', f); }
  };
  function stands(f, s) {
    if (f.place != null) return [0, f.place];
    s = s - f.wait + 0.1 * f.secs;
    if (s <= 0) return [0, 0];
    if (!f.again) return [0, Math.min(1, s / f.secs)];
    const v = s % (2 * f.secs + 1.7);
    return v < f.secs ? [0, v / f.secs] : v < f.secs + 1.3 ? [0, 1] : [Math.min(1, (v - f.secs - 1.3) / f.secs), 1];
  }
  function stretches(ctx, f, rows, env) {
    const own = new Map(), all = [];
    rows.forEach(r => {
      let G = own.get(r.ck);
      if (!G) { const q = stands(f, env.since(r.ck)); own.set(r.ck, G = { words: 0, long: 0, q0: q[0], q1: q[1], of: [] }); }
      if (r.blank) return;
      const sp = parseFloat(K.spacing(ctx)) || 0, P = K.places(ctx, r.line, 'word', sp), back = K.rtl(r.line), base = r.a, xs = P.xs ? P.xs.map(v => base + v) : K.bidi(r.line, P.units, P.widths, base), k = P.W > 0 ? (r.b - r.a) / Math.max(1, P.W - sp) : 1;
      let a = Infinity, b = -Infinity, x = base;
      P.units.forEach((s, i) => { const l = xs ? xs[i] : x; x += P.widths[i]; if (!INK.test(s)) return; const no = ++G.words; if (f.some && (no < f.from || no > Math.max(f.to, f.from))) return; a = Math.min(a, l); b = Math.max(b, l + P.widths[i] - sp); });
      if (!(b > a)) return;
      const q = { r: r, a: base + (a - base) * k, b: base + (b - base) * k, back: back, no: all.length }; q.long = q.b - q.a + env.fs * 0.4; q.at = G.long; G.long += q.long; G.of.push(q); all.push(q);
    });
    own.forEach(G => G.of.forEach(q => {
      q.p0 = soft((G.q0 * G.long - q.at) / q.long); q.p1 = soft((G.q1 * G.long - q.at) / q.long);
      const r = q.r, cutAt = q.back ? r.b - r.x0 : r.x1 - r.a, there = q.back ? (cutAt - (r.b - q.b)) / (q.b - q.a) : (cutAt - (q.a - r.a)) / (q.b - q.a);
      q.p1 = Math.min(q.p1, r.x1 - r.x0 < r.b - r.a - 0.01 ? cl(there, 0, 1) : 1); q.p0 = Math.min(q.p0, q.p1);
    }));
    return all.filter(q => q.p1 > q.p0 && q.r.alpha > 0 && q.r.q > 0);
  }
  function placer(arc, y) { if (!arc) return (u, d) => [u, d]; const on = Math.max(1, arc.R - arc.sign * y); return (u, d) => { const a = u / on, R = Math.max(1, arc.R - arc.sign * d); return [R * Math.sin(a), arc.R * arc.sign - arc.sign * R * Math.cos(a)]; }; }
  function markerPath(ctx, f, q, fs, arc) {
    const h = fs * f.tall, over = fs * 0.14, A = q.a - over, long = q.b - q.a + 2 * over, u0 = A + long * (q.back ? 1 - q.p1 : q.p0), u1 = A + long * (q.back ? 1 - q.p0 : q.p1), at = placer(arc, q.r.y);
    const rise = cl(Math.tan(f.lean * Math.PI / 180) * long, -fs * 1.2, fs * 1.2) / long, y = u => q.r.y + fs * f.at + (u - A - long / 2) * rise, n = Math.max(2, Math.min(160, Math.ceil((u1 - u0) / fs * 7))), r = f.rough, nib = Math.min(h * 0.17, (u1 - u0) / 2), pts = [];
    const edge = (u, k) => fs * r * (0.05 * wavy(u / fs * 1.1, q.no, k) + 0.018 * wavy(u / fs * 4.3, q.no, k + 9)), end = (v, k) => nib * (0.5 - v) + r * h * 0.1 * wavy(v * 3.7, q.no, k);
    for (let i = 0; i <= n; i++) { const u = mix(u0, u1, i / n); pts.push([u + nib / 2 * (i === n ? 1 : i === 0 ? 1 : 0), y(u) - h / 2 + edge(u, 1)]); }
    for (let i = 1; i < 7; i++) pts.push([u1 + end(i / 7, 3), y(u1) + h * (i / 7 - 0.5)]);
    for (let i = n; i >= 0; i--) { const u = mix(u0, u1, i / n); pts.push([u - nib / 2 * (i === n ? 1 : i === 0 ? 1 : 0), y(u) + h / 2 + edge(u, 2)]); }
    for (let i = 6; i > 0; i--) pts.push([u0 + end(i / 7, 4), y(u0) + h * (i / 7 - 0.5)]);
    pts.forEach((p, i) => { const v = at(p[0], p[1]); if (i) ctx.lineTo(v[0], v[1]); else ctx.moveTo(v[0], v[1]); });
    ctx.closePath();
  }
  function penLine(f, q, fs, seed) {
    const w = fs * f.thick, r = f.rough, foot = q.r.y + fs * (0.36 + f.gap) + w / 2, a = q.a, b = q.b, L = b - a, out = [], N = Math.max(24, Math.min(420, Math.ceil(L / fs * 26))), run = (n, fn) => { const l = []; for (let i = 0; i <= n; i++) l.push(fn(i / n)); out.push(l); }, no = q.no + seed * 17, taper = (s, x) => Math.min(1, 0.35 + 6 * s, 0.25 + x * (1 - s));
    if (f.kind === 0) run(1, s => [a + L * s, foot, 1]);
    else if (f.kind === 1) { run(1, s => [a + L * s, foot, 1]); run(1, s => [a + L * s, foot + w * 2.1, 1]); }
    else if (f.kind === 2) { const m = Math.max(1, Math.round(L / (fs * 0.4))), h = fs * 0.045 + w * 0.55; run(Math.max(N, m * 16), s => [a + L * s, foot + h - h * Math.cos(s * m * 2 * Math.PI), 1]); }
    else if (f.kind === 3) { const m = Math.max(1, Math.round(L / (fs * 0.3))), h = fs * 0.06 + w * 0.6; run(m * 2, s => [a + L * s, foot + (Math.round(s * m * 2) % 2 ? 2 * h : 0), 1]); }
    else if (f.kind === 5) {
      const cx = (a + b) / 2, rx = L / 2 + fs * (0.26 + f.gap), ry = fs * (0.62 + f.gap * 0.8), from = -2.2 + 0.3 * wavy(1.5, no, 3), turn = 2 * Math.PI * 1.13;
      run(Math.max(90, N), s => { const v = from - turn * s, k = 1 + 0.09 * (s - 0.4) + r * 0.05 * wavy(s * 5, no, 1); return [cx + rx * k * Math.cos(v) * (1 + 0.02 * r * wavy(s * 7, no, 2)), q.r.y + ry * k * Math.sin(v), taper(s, 7) * (0.86 + 0.22 * wavy(s * 6, no, 4))]; });
    } else {
      const y = f.kind === 6 ? q.r.y + fs * 0.02 : foot + fs * 0.02, o = fs * (f.kind === 6 ? 0.12 : 0.05);
      run(N, s => [a - o + (L + 2 * o) * s, y - fs * 0.035 * Math.sin(Math.PI * s) * (f.kind === 6 ? 0.3 : 1) - fs * 0.05 * (s - 0.5) + r * fs * (0.035 * wavy(s * L / fs * 0.55 + 3, no, 1) + 0.012 * wavy(s * L / fs * 2.6, no, 2)), taper(s, 9) * (0.88 + 0.22 * wavy(s * L / fs * 0.8, no, 4))]);
    }
    return out;
  }
  function penStroke(ctx, f, q, fs, arc, seed) {
    const lines = penLine(f, q, fs, seed), at = placer(arc, q.r.y), w = fs * f.thick, m = q.a + q.b, long = lines.map(l => l.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)), all = long.reduce((a, b) => a + b, 0), hand = f.kind > 3;
    let gone = 0;
    lines.forEach((l, no) => {
      const s0 = all * q.p0 - gone, s1 = all * q.p1 - gone; gone += long[no];
      if (s1 <= 0 || s0 >= long[no]) return;
      const pts = []; let s = 0;
      l.forEach((p, i) => {
        if (!i) { if (s0 <= 0) pts.push(p); return; }
        const o = l[i - 1], d = Math.hypot(p[0] - o[0], p[1] - o[1]), cutTo = v => { const k = d > 0 ? cl((v - s) / d, 0, 1) : 1; return o.map((x, j) => mix(x, p[j], k)); };
        if (s < s0 && s + d > s0) pts.push(cutTo(s0));
        if (s + d <= s1) { if (s + d > s0) pts.push(p); } else if (s < s1) pts.push(cutTo(s1));
        s += d;
      });
      if (pts.length < 2) return;
      const P = [];
      pts.forEach((p, i) => {
        const u = q.back ? m - p[0] : p[0], put = (x, y, k) => { const v = at(x, y); P.push([v[0], v[1], k]); };
        if (arc && i && pts.length < 60) { const o = pts[i - 1], uo = q.back ? m - o[0] : o[0], n = Math.min(60, Math.ceil(Math.abs(u - uo) / fs * 5)); for (let j = 1; j < n; j++) put(mix(uo, u, j / n), mix(o[1], p[1], j / n), mix(o[2], p[2], j / n)); }
        put(u, p[1], p[2]);
      });
      if (!hand) {
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = w; ctx.strokeStyle = f.col;
        ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
        return;
      }
      const side = [[], []], n = P.length, dir = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }, h = i => w * P[i][2] / 2, round = (i, way) => { const v = dir(i), r = h(i), l = []; for (let k = 1; k < 6; k++) { const a = Math.PI * (k / 6 - 0.5), c = Math.cos(a) * way, s = Math.sin(a) * way; l.push([P[i][0] + r * (v[0] * c - v[1] * s), P[i][1] + r * (v[1] * c + v[0] * s)]); } return l; };
      P.forEach((p, i) => { const v = dir(i), r = h(i); side[0].push([p[0] + v[1] * r, p[1] - v[0] * r]); side[1].push([p[0] - v[1] * r, p[1] + v[0] * r]); });
      ctx.fillStyle = f.col; ctx.beginPath();
      side[0].concat(round(n - 1, 1), side[1].reverse(), round(0, -1)).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath(); ctx.fill();
    });
  }
  function follow(ctx, r) {
    const a = r.alpha * (r.fade == null ? 1 : r.fade);
    r.ways.forEach(w => { const A = w.A; ctx.translate(w.x, w.y); if (w.a) ctx.rotate(w.a); ctx.translate(A.dx, A.dy); if (A.rot) ctx.rotate(A.rot); if (A.sc !== 1 || A.scx !== 1 || A.scy !== 1) ctx.scale(A.sc * A.scx, A.sc * A.scy); if (w.a) ctx.rotate(-w.a); ctx.translate(-w.x, -w.y); });
    return a;
  }
  function mark(ctx, f, rows, arc, env, words, lit) {
    const all = stretches(ctx, f, rows, env), fs = env.fs, was = ctx.globalAlpha;
    if (!all.length) return;
    const seed = f.turn > 0 ? Math.floor(f.turn) % 997 : 0;
    if (words) {
      if (f.is !== 'marker' || !f.ink) return;
      ctx.save(); ctx.beginPath();
      all.forEach(q => { ctx.save(); follow(ctx, q.r); markerPath(ctx, f, q, fs, arc); ctx.restore(); });
      ctx.clip();
      ctx.filter = 'none'; ctx.shadowColor = 'transparent';
      const l0 = K.lit(); if (lit && !apart(lit, f.col)) lit = null;
      const how = (c, s, x, y, fa, on, w, pos, col) => {
        const a = c.globalAlpha; if (!lit || c.fillStyle !== lit) { c.fillStyle = f.ink; K.lit(c.fillStyle); }
        c.globalAlpha = a * f.solid; K.how(null);
        try { K.text(c, s, x, y, fa, on && pos === 'inside', w, pos, col); } finally { K.how(how); c.globalAlpha = a; }
      };
      K.how(how);
      try { words(ctx); } finally { K.how(null); K.lit(l0); }
      ctx.restore();
      return;
    }
    ctx.save();
    if (f.is === 'marker') { ctx.filter = 'none'; ctx.shadowColor = 'transparent'; }
    all.forEach(q => {
      ctx.save();
      ctx.globalAlpha = was * follow(ctx, q.r) * (f.solid == null ? 1 : f.solid);
      if (f.is === 'marker') { ctx.fillStyle = f.col; ctx.beginPath(); markerPath(ctx, f, q, fs, arc); ctx.fill(); } else penStroke(ctx, f, q, fs, arc, seed);
      ctx.restore();
    });
    ctx.restore();
  }
  TX.textstack = function (st, p, t, info) {
    const n = Math.round(num(p, 'copies', 2, t, 0, 12)), run = K.run(p.scroll == null ? 0 : p.scroll, t, info.localT) + num(p, 'phase', 0, t, -1e5, 1e5);
    if (n > 0) st.stack = { more: st.stack || null, n: n, side: pick(p, 'sides', 0, t, 2), gap: num(p, 'gap', 95, t, 10, 600) / 100, w: num(p, 'line', 2, t, 0.1, 60), fade: num(p, 'fade', 0.55, t, 0, 1), dx: num(p, 'shift', 0, t, -4000, 4000), at: run - Math.floor(run), moves: !!run || FM.isAnimated(p.scroll) || (p.scroll != null && +FM.evalProp(p.scroll, t) !== 0), col: pick(p, 'tint', 2, t, 2) ? tint(p, 'color', '#ff4b54', t) : null, runs: pick(p, 'tint', 2, t, 2) === 2 };
  };
  function copies(ctx, letters, S, high) {
    if (S.more) copies(ctx, letters, S.more, high);
    const a = ctx.globalAlpha, step = high * S.gap, lo = S.side === 1 ? 0 : -S.n, hi = S.side === 0 || S.side === 1 ? S.n : 0;
    let share = 1;
    K.how((c, s, x, y) => {
      const own = c.fillStyle, one = typeof own === 'string';
      c.save(); c.lineJoin = 'round'; c.miterLimit = 2; c.lineWidth = S.w; c.strokeStyle = !S.col ? own : share >= 1 ? S.col : one ? between(own, S.col, share) : own; c.strokeText(s, x, y);
      if (S.col && share > 0 && share < 1 && !one) { c.globalAlpha *= share; c.strokeStyle = S.col; c.strokeText(s, x, y); }
      c.restore();
    });
    try {
      for (let j = lo; j <= hi + (S.moves ? 1 : 0); j++) {
        const at = j - S.at, far = Math.abs(at);
        if (!S.moves && !j) continue;
        const edge = !S.moves ? 1 : cl(at < 0 ? (lo ? at - lo + 1 : 1 + 2 * at) : hi ? hi + 1 - at : 1 - 2 * at, 0, 1) * soft(4 * far), k = (1 - S.fade * Math.max(0, far - 1) / Math.max(1, S.n)) * (1 - S.fade * 0.35) * edge;
        if (!(k > 0.004)) continue;
        share = S.runs ? cl(far / Math.max(1, S.n), 0, 1) : 1;
        ctx.save(); ctx.globalAlpha = a * cl(k, 0, 1); ctx.translate(S.dx * at, step * at); letters(ctx, true); ctx.restore();
      }
    } finally { K.how(null); }
  }
  function middle(ctx, paint, S, high, tall) {
    while (S && !S.moves) S = S.more;
    if (!S) { paint(ctx); return; }
    const step = high * S.gap, window = tall && tall[1] - tall[0] <= step, c = S.side === 1 ? 0.5 : S.side === 2 ? 1.5 : 1, y0 = !window ? 0 : c < 1 ? tall[0] : c > 1 ? tall[1] - step : (tall[0] + tall[1] - step) / 2;
    for (let j = 0; j < 2; j++) {
      const at = j - S.at, k = window ? 1 : soft(j ? 2 * S.at - c + 0.5 : c + 0.5 - 2 * S.at);
      if (Math.abs(at) >= 1 || !(k > 0)) continue;
      ctx.save();
      if (window) { ctx.beginPath(); ctx.rect(-1e5, y0, 2e5, step); ctx.clip(); }
      ctx.translate(S.dx * at, step * at); K.faded(ctx, k, paint); ctx.restore();
    }
  }
  function tall(ctx, layer, lines, lh, total, t) {
    const fs = layer.fontSize || 96, s = layer.stroke, rim = s && s.enabled && s.position !== 'inside' ? Math.max(0, FM.evalProp(s.width, t) || 0) / (s.position === 'center' ? 2 : 1) : 0, or = v => (isFinite(v) ? v : fs / 2);
    return lines.reduce((r, l, i) => {
      if (!INK.test(l)) return r;
      const m = ctx.measureText(l), y = i * lh - total / 2;
      return [Math.min(r[0], y - or(m.actualBoundingBoxAscent) - rim), Math.max(r[1], y + Math.max(or(m.actualBoundingBoxDescent), layer.underline ? fs * 0.465 : 0) + rim)];
    }, [0, 0]);
  }
  function reach(te, layer, lines) {
    let x = 0, y = 0; const fs = layer.fontSize || 96, on = v => { x = Math.max(x, v[0]); y = Math.max(y, v[1]); };
    (te.touch || []).forEach(f => on(f.is === 'swell' ? [Math.max(0, f.a) * Math.max(1, f.wide) * 0.4, Math.max(0, f.a) + Math.abs(f.lift)] : f.is === 'papers' ? [0.25 + Math.max(0, f.room), 0.45] : [0, 0]));
    (te.marks || []).forEach(f => on(f.is === 'marker' ? [0.3, Math.max(0, f.tall / 2 - 0.5) + Math.abs(f.at) + 1.2 * Math.abs(Math.sin(f.lean * Math.PI / 180))] : [0.5 + Math.max(0, f.gap), 0.35 + Math.max(0, f.gap) + f.thick * 3]));
    for (let S = te.stack; S; S = S.more) on([Math.abs(S.dx) * (S.n + 1) / fs, lines * (te.lineHeight || 1.15) * S.gap * (S.n + 1)]);
    return x || y ? { x: x * fs, y: y * fs } : null;
  }
  const wider = (te, line, fs) => (te.touch || []).reduce((n, f) => (f.is !== 'papers' ? n : n + fs * (OVER + K.letters(line).filter(c => INK.test(c)).length * Math.max(0, f.room - ROOM))), 0);

  FM.letters = { types: { textcolors: 1, textswell: 1, textflip: 1, textransom: 1, textmarker: 1, textpen: 1, textstack: 1 }, moves: { textswell: 1, textflip: 1, textransom: 1 } , unit: touch => touch.reduce((u, f) => (FINER[f.by] > FINER[u] ? f.by : u), 'line'), plan: plan, laid: laid, ink: ink, paper: paper, mark: mark, copies: copies, middle: middle, tall: tall, reach: reach, wider: wider,
    _parts: { hash: hash, between: between, stands: stands, stretches: stretches, FACES: FACES, PAPERS: PAPERS } };
  Object.setPrototypeOf(FM.letters.types, null); Object.setPrototypeOf(FM.letters.moves, null);
  const past = (key, label, def, min, max) => ({ key: key, label: label, min: min, max: max, step: 1, def: def, unit: '%' });
  const pc = (key, label, def, min, max, more) => Object.assign({ key: key, label: label, min: min, max: max, step: 0.01, def: def, percent: true }, more), se = (key, label, def, max, more) => Object.assign({ key: key, label: label, min: 0, max: max, step: 0.05, def: def, unit: 's' }, more);
  const colour = (key, label, def, more) => Object.assign({ key: key, label: label, swatch: true, def: def }, more), ways = (key, label, def, names, more) => Object.assign({ key: key, label: label, def: def, options: names.map((n, i) => [i, n]) }, more);
  const NOT2 = { showWhen: { key: 'timing', is: [0, 1] } }, IS2 = { showWhen: { key: 'timing', is: [2] } };
  const DRAWS = secs => [ways('timing', 'Draws itself', 0, ['Once', 'Again and again', 'By Drawn']), se('secs', 'Takes', secs, 5, Object.assign({ min: 0.1 }, NOT2)), se('wait', 'Starts after', 0, 10, NOT2), pc('drawn', 'Drawn', 1, 0, 1, IS2)];
  const SOME = { showWhen: { key: 'part', is: [1] } }, WORDS = [ways('part', 'Goes along', 0, ['All words', 'Some words']), Object.assign({ key: 'from', label: 'First word', min: 1, max: 40, step: 1, def: 1 }, SOME), Object.assign({ key: 'to', label: 'Last word', min: 1, max: 40, step: 1, def: 1 }, SOME)];
  [
    { type: 'textcolors', label: 'Letter Colours', desc: 'Colours that run through the letters, the words or the lines.', params: [
      { key: 'count', label: 'Colours', def: 3, options: [[2, '2'], [3, '3'], [4, '4']] },
      colour('c1', 'First', C[0]), colour('c2', 'Second', C[1]), colour('c3', 'Third', C[2], { showWhen: { key: 'count', is: [3, 4] } }), colour('c4', 'Fourth', C[3], { showWhen: { key: 'count', is: [4] } }),
      ways('by', 'Each', 0, ['Letter', 'Word', 'Line']), { key: 'speed', label: 'Steps a second', min: -20, max: 20, step: 0.1, def: 5 }, { key: 'length', label: 'As many as', min: 1, max: 20, step: 0.5, def: 1 }, pc('blend', 'Blend', 0, 0, 1),
      ways('where', 'Colours the', 0, ['Letters', 'Outline', 'Both']), pc('amount', 'Strength', 1, 0, 1), { key: 'phase', label: 'Shift', min: 0, max: 40, step: 0.1, def: 0 }
    ] },
    { type: 'textswell', label: 'Letter Swell', desc: 'A swell runs along the words: each letter grows, lifts and lights up as it passes.', params: [
      past('amount', 'Size', 60, -90, 300), past('lift', 'Lift', 12, -150, 150), { key: 'width', label: 'Letters at once', min: 1, max: 20, step: 0.5, def: 5 }, colour('color', 'Colour', '#ffd23f'), pc('tint', 'Colour strength', 1, 0, 1),
      ways('timing', 'Passes', 0, ['By itself', 'By Position']), se('every', 'Takes', 1.6, 10, { min: 0.2, showWhen: { key: 'timing', is: [0] } }), se('rest', 'Rests for', 0.4, 10, { showWhen: { key: 'timing', is: [0] } }), pc('position', 'Position', 0.5, 0, 1, { showWhen: { key: 'timing', is: [1] } }),
      ways('from', 'Grows from', 0, ['Foot', 'Middle', 'Top']), ways('lines', 'Lines', 0, ['One by one', 'Together']), { key: 'room', label: 'Make room', toggle: true, def: true }
    ] },
    { type: 'textflip', label: 'Letter Flip', desc: 'The letters turn over one after another, and the back has a colour of its own.', params: [
      ways('by', 'Turns each', 0, ['Letter', 'Word']), ways('axis', 'Turns', 0, ['Sideways', 'Over']), ways('back', 'Back', 1, ['Same colour', 'Own colour']), colour('color', 'Back colour', '#ff4b54', { overriddenBy: 'back', liveWhen: 1 }),
      ways('timing', 'Timing', 0, ['By itself', 'By Turned']), se('secs', 'One turn takes', 0.7, 5, { min: 0.1 }), { key: 'delay', label: 'Next one after', min: 0, max: 1, step: 0.01, def: 0.07, unit: 's' }, se('rest', 'Rests for', 1, 10, { showWhen: { key: 'timing', is: [0] } }), pc('turned', 'Turned', 0.4, 0, 1, { showWhen: { key: 'timing', is: [1] } }), pc('shade', 'Shading', 0.4, 0, 1)
    ] },
    { type: 'textmarker', label: 'Marker', desc: 'A highlighter that draws itself behind the words, and the words change colour where it lies.', params: [
      colour('color', 'Marker', '#ffe04a'), ways('words', 'Words on it', 1, ['Keep their colour', 'Change colour']), colour('wordcolor', 'Their colour', '#17150f', { overriddenBy: 'words', liveWhen: 1 })
    ].concat(DRAWS(0.8), [past('height', 'Height', 100, 5, 160), pc('place', 'Place', 0, -0.6, 0.8), pc('rough', 'Rough edge', 0.35, 0, 1), { key: 'slant', label: 'Slant', min: -15, max: 15, step: 0.1, def: -1, unit: '°' }, pc('opacity', 'Opacity', 1, 0, 1)], WORDS) },
    { type: 'textpen', label: 'Pen Line', desc: 'A line that draws itself under the words, round them or through them.', params: [
      ways('style', 'Style', 4, ['Straight', 'Double', 'Wavy', 'Zigzag', 'By hand', 'Ring', 'Crossed out']), colour('color', 'Colour', '#ff4b54'), pc('thick', 'Thickness', 0.08, 0.01, 0.4)
    ].concat(DRAWS(0.8), [pc('gap', 'Distance', 0.08, -0.6, 1, { overriddenBy: 'style', liveWhen: [0, 1, 2, 3, 4, 5] }), pc('rough', 'Unsteady', 0.4, 0, 1, { overriddenBy: 'style', liveWhen: [4, 5, 6] }), { key: 'boil', label: 'Redrawn a second', min: 0, max: 24, step: 1, def: 0, overriddenBy: 'style', liveWhen: [4, 5, 6] }], WORDS) },
    { type: 'textstack', label: 'Stacked Outlines', desc: 'Hollow copies of the words above and below them. With Lines a second they climb, and the one in the middle fills.', params: [
      { key: 'copies', label: 'Copies', min: 0, max: 8, step: 1, def: 2 }, ways('sides', 'Where', 0, ['Both', 'Below', 'Above']), past('gap', 'Line distance', 95, 40, 250), { key: 'line', label: 'Line', min: 0.5, max: 12, step: 0.5, def: 2, unit: 'px' },
      ways('tint', 'Their colour', 2, ['The words’', 'Own colour', 'Running to it']), colour('color', 'Colour', '#ff4b54', { overriddenBy: 'tint', liveWhen: [1, 2] }), pc('fade', 'Fade out', 0.55, 0, 1), { key: 'scroll', label: 'Lines a second', min: -4, max: 4, step: 0.05, def: 0 }, { key: 'shift', label: 'Shift sideways', min: -300, max: 300, step: 1, def: 0, unit: 'px' }, { key: 'phase', label: 'Place', min: 0, max: 10, step: 0.01, def: 0 }
    ] },
    { type: 'textransom', label: 'Ransom Note', desc: 'Every letter cut out of a paper of its own.', params: [
      ways('papers', 'Papers', 0, ['Mixed', 'Black and white', 'Own colours']), colour('paper', 'Paper', '#f4efe2', { overriddenBy: 'papers', liveWhen: [0, 2] }), colour('ink', 'Letters', '#17150f', { overriddenBy: 'papers', liveWhen: [0, 2] }), ways('faces', 'Fonts', 0, ['Mixed', 'The text’s own']), ways('cases', 'Capitals', 0, ['Mixed', 'As typed']), ways('edge', 'Edges', 0, ['Cut', 'Torn']),
      { key: 'twist', label: 'Twist', min: 0, max: 45, step: 0.5, def: 7, unit: '°' }, pc('size', 'Size mix', 0.3, 0, 1), pc('space', 'Space between', 0.04, -0.2, 1), { key: 'rate', label: 'New ones a second', min: 0, max: 12, step: 0.5, def: 0 }, { key: 'seed', label: 'Seed', min: 0, max: 99, step: 1, def: 8 }
    ] }
  ].forEach(r => FM.EFFECTS.push(r));
  const dress = id => ({ id: id, tab: 'style', shelf: 'Lettering effects', below: 'Outline effects' });
  FM.tfxTiles = (FM.tfxTiles || []).concat([{ id: 'textcolors', tab: 'colour', shelf: 'Colour effects', first: true, word: 'Colour' }, { id: 'textcolors', tab: 'animate' }, { id: 'textswell', tab: 'animate', word: 'Swell' },
    { id: 'textflip', tab: 'animate', word: 'Flip' }, dress('textmarker'), dress('textpen'), dress('textstack'), dress('textransom')]);
})();
