window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const NONE = [], EVERY = [1, 2, 4, 8], SLOW = 30, FAST = 400, MOST = 6000, LONG = 1200;
  const num = v => typeof v === 'number' && isFinite(v), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n;
  const fps = () => (FM.scene && FM.scene.project && FM.scene.project.fps) || 30, layerOf = id => (FM.scene ? FM.layerById(FM.scene, id) : null), ends = l => l.start + l.duration;
  const SR = 11025, N = 512, HOP = 64, RATE = SR / HOP, BANDS = 24, HUE = 60, LATE = (N / 2 + HOP) / SR, SURE = 0.12;
  const atOnce = gen => { let r; do r = gen.next(); while (!r.done); return r.value; };
  const slowly = (gen, stop) => new Promise((done, no) => {
    const go = () => {
      try {
        if (stop && stop()) return done();
        const till = performance.now() + (FM.playing ? 4 : 10); let r;
        do r = gen.next(); while (!r.done && performance.now() < till);
        if (r.done) done(r.value); else setTimeout(go, FM.playing ? 8 : 0);
      } catch (e) { no(e); }
    };
    go();
  });
  function* listen(ch, sr) {
    const k = sr / SR, L = ch[0].length, n = Math.floor(L / k), x = new Float32Array(n); let top = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, Math.floor((i - 0.5) * k)), b = Math.min(L, Math.max(a + 1, Math.floor((i + 0.5) * k))); let v = 0;
      for (let c = 0; c < ch.length; c++) for (let j = a; j < b; j++) v += ch[c][j];
      x[i] = v / ((b - a) * ch.length); top = Math.max(top, Math.abs(x[i])); if (!(i & 8191)) yield;
    }
    ch.length = 0;
    if (n < SR * 2 || !(top > 1e-3)) return null;
    const F = Math.floor((n - N) / HOP) + 1, all = new Float32Array(F), low = new Float32Array(F), pow = new Float32Array(F), hue = new Float32Array(Math.ceil(F / 4) * HUE);
    const re = new Float64Array(N), im = new Float64Array(N), win = new Float64Array(N), cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), rev = new Uint16Array(N);
    for (let i = 0; i < N; i++) { win[i] = (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)) / top; let r = 0; for (let b = 0, v = i; b < 9; b++, v >>= 1) r = (r << 1) | (v & 1); rev[i] = r; }
    for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
    const mel = f => 1127 * Math.log(1 + f / 700), bot = mel(30), step = (mel(5200) - bot) / BANDS, edge = [];
    for (let b = 0; b <= BANDS; b++) edge.push(Math.max(b + 1, Math.round(700 * (Math.exp((bot + step * b) / 1127) - 1) * N / SR)));
    const BACK = 3, keep = []; for (let i = 0; i <= BACK; i++) keep.push(new Float64Array(BANDS));
    for (let f = 0; f < F; f++) {
      if (!(f & 31)) yield;
      const a = f * HOP; let e = 0;
      for (let i = 0; i < HOP; i++) e += x[a + i] * x[a + i];
      pow[f] = e / (top * top);
      for (let i = 0; i < N; i++) { re[i] = x[a + rev[i]] * win[rev[i]]; im[i] = 0; }
      for (let s = 2; s <= N; s <<= 1) {
        const h = s >> 1, st = N / s;
        for (let i = 0; i < N; i += s) for (let j = 0, q = 0; j < h; j++, q += st) { const p = i + j, r = p + h, u = re[r] * cos[q] + im[r] * sin[q], v = im[r] * cos[q] - re[r] * sin[q]; re[r] = re[p] - u; im[r] = im[p] - v; re[p] += u; im[p] += v; }
      }
      const here = keep[f % (BACK + 1)], was = keep[(f + 1) % (BACK + 1)]; let s = 0, l = 0;
      for (let b = 0; b < BANDS; b++) { const z = Math.max(edge[b] + 1, edge[b + 1]); let q = 0; for (let i = edge[b]; i < z; i++) q += re[i] * re[i] + im[i] * im[i]; here[b] = Math.log(1 + 40 * Math.sqrt(q / (z - edge[b]))); }
      if (!(f & 3)) for (let i = 0; i < HUE; i++) hue[(f >> 2) * HUE + i] = Math.sqrt(re[i + 5] * re[i + 5] + im[i + 5] * im[i + 5]);
      if (f >= BACK) for (let b = 0; b < BANDS; b++) { const d = here[b] - Math.max(was[b], b ? was[b - 1] : 0, b < BANDS - 1 ? was[b + 1] : 0); if (d > 0) { s += d; if (b < 3) l += Math.exp(here[b]) - Math.exp(was[b]); } }
      all[f] = s; low[f] = l;
    }
    const o = flat(all);
    return { secs: L / sr, F, o, blur: soft(o, RATE * 0.012), low, hue, pow, sure: 0 };
  }
  function flat(o) {
    const n = o.length, w = Math.round(RATE * 0.5), sum = new Float64Array(n + 1), r = new Float32Array(n); let v = 0;
    for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + o[i];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w + 1); r[i] = Math.max(0, o[i] - (sum[b] - sum[a]) / (b - a)); v += r[i] * r[i]; }
    v = Math.sqrt(v / n) || 1; for (let i = 0; i < n; i++) r[i] /= v;
    return r;
  }
  function soft(o, s) {
    const h = Math.ceil(s * 3), k = [], r = new Float32Array(o.length); let t = 0;
    for (let i = -h; i <= h; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); t += v; }
    for (let i = 0; i < o.length; i++) { let v = 0; for (let j = Math.max(-h, -i), e = Math.min(h, o.length - 1 - i); j <= e; j++) v += o[i + j] * k[j + h]; r[i] = v / t; }
    return r;
  }
  function* pace(o) {
    const lo = Math.floor(RATE * 60 / 210), hi = Math.ceil(RATE * 60 / 50), n = o.length, ac = new Float64Array(hi * 4 + 2); let zero = 0, sum = 0, best = 0, at = 0;
    for (let i = 0; i < n; i++) { zero += o[i] * o[i]; sum += o[i]; }
    zero = zero || 1;
    for (let l = lo >> 1; l < ac.length && l < n; l++) { let s = 0; for (let i = l; i < n; i++) s += o[i] * o[i - l]; ac[l] = s / zero * n / Math.max(n * 0.25, n - l); yield; }
    const score = l => { let s = 0, w = 0; for (const [m, g] of [[1, 1], [2, 0.7], [3, 0.3], [4, 0.6]]) { const p = Math.round(l * m); if (p + 1 < ac.length && p < n) { s += g * Math.max(ac[p - 1], ac[p], ac[p + 1]); w += g; } } const h = Math.log2(l / (RATE * 60 / 122)); return s / w * Math.exp(-0.5 * h * h / 0.72); };
    for (let l = lo; l <= hi; l += 0.25) { const v = score(l); if (v > best) { best = v; at = l; } }
    let period = Math.round(at);
    for (let m = 4; m >= 1; m--) { const c = Math.round(at * m); if (c + 4 < ac.length && c < n * 0.7) { let q = c; for (let i = c - 3; i <= c + 3; i++) if (ac[i] > ac[q]) q = i; const a = ac[q - 1], b = ac[q], d = ac[q + 1], u = a - 2 * b + d; period = (q + (u ? 0.5 * (a - d) / u : 0)) / m; break; } }
    const chance = sum * sum / n / zero;
    return { period, sure: Math.max(0, ((ac[Math.round(period)] || 0) - chance) / (1 - chance || 1)) };
  }
  function* follow(o, p) {
    const n = o.length, sc = new Float64Array(n), from = new Int32Array(n).fill(-1), a = Math.max(1, Math.round(p * 0.5)), b = Math.round(p * 2), pen = new Float64Array(b + 1), r = [];
    for (let d = a; d <= b; d++) { const q = Math.log(d / p); pen[d] = -110 * q * q; }
    for (let i = 0; i < n; i++) { let m = 0, k = -1; for (let d = a; d <= b && d <= i; d++) { const v = sc[i - d] + pen[d]; if (v > m) { m = v; k = i - d; } } sc[i] = o[i] + m; from[i] = k; if (!(i & 511)) yield; }
    let e = n - 1, top = -1; for (let i = Math.max(0, n - b); i < n; i++) if (sc[i] > top) { top = sc[i]; e = i; }
    for (let i = e; i >= 0; i = from[i]) r.push(i);
    return r.reverse();
  }
  function even(t, w, at) {
    let S = 0, X = 0, Y = 0, XX = 0, XY = 0;
    t.forEach((v, j) => { const g = w ? w[j] : 1, i = at ? at[j] : j; S += g; X += g * i; Y += g * v; XX += g * i * i; XY += g * i * v; });
    const D = S * XX - X * X; if (!(Math.abs(D) > 1e-9)) return null;
    const b = (S * XY - X * Y) / D; return { a: (Y - b * X) / S, b };
  }
  function* beatsOf(S, hint) {
    const o = S.blur; let period = hint && hint.gap * RATE;
    if (!hint) { const P = yield* pace(o); S.sure = P.sure; if (!(P.sure > SURE)) return null; period = P.period; }
    let row = yield* follow(o, period);
    if (!hint && row.length > 4) {
      const bass = R => R.reduce((s, i) => { let l = 0; for (let j = Math.max(0, i - 5); j <= Math.min(S.F - 1, i + 5); j++) l = Math.max(l, S.low[j]); return s + l; }, 0) / R.length, mid = row.slice(1).map((v, i) => (v + row[i]) >> 1), one = 2 * row[0] - mid[0];
      if (bass(mid) > bass(row) * 1.6) row = (one >= 0 ? [one] : []).concat(mid);
    }
    const hard = row.map(i => o[i]), mean = hard.reduce((a, b) => a + b, 0) / (hard.length || 1) || 1; let a = 0, z = row.length - 1;
    while (a < z && hard[a] < mean * 0.25) a++;
    while (z > a && hard[z] < mean * 0.25) z--;
    row = row.slice(a, z + 1); if (row.length < 4) return null;
    const peak = i => { const w = Math.round(RATE * 0.035); let q = i; for (let j = Math.max(1, i - w); j <= Math.min(o.length - 2, i + w); j++) if (o[j] > o[q]) q = j; const l = o[q - 1] || 0, m = o[q], r = o[q + 1] || 0, u = l - 2 * m + r; return q + (u ? clamp(0.5 * (l - r) / u, -0.5, 0.5) : 0); };
    const at = row.map(i => (o[i] > mean * 0.5 ? peak(i) : i) / RATE + LATE), g = row.map(i => Math.min(2, o[i] / mean)); let f = even(at, g), list = at, gap = (at[at.length - 1] - at[0]) / (at.length - 1);
    if (f) {
      const off = at.map((t, i) => Math.abs(t - f.a - f.b * i)), good = off.filter((v, i) => g[i] > 0.5).sort((p, q) => p - q);
      if (good.length > 3 && good[Math.floor(good.length * 0.9)] < 0.028) {
        f = even(at, at.map((t, i) => (off[i] < 0.02 ? g[i] : 0))) || f; gap = f.b; list = at.map((t, i) => f.a + f.b * i);
        const loud = t => { const p = Math.max(0, Math.round(t * RATE)), q = Math.min(S.F, Math.round((t + gap) * RATE)); let m = 0; for (let i = p; i < q; i++) m += S.pow[i]; return q - p > RATE * 0.05 && Math.sqrt(m / ((q - p) * HOP)) > 0.02; };
        while (list[0] - gap > -0.03 && loud(list[0] - gap)) list.unshift(list[0] - gap);
        while (list.length < MOST && loud(list[list.length - 1] + gap)) list.push(list[list.length - 1] + gap);
      }
    }
    list = list.filter(t => t > -0.03 && t < S.secs).map(t => Math.max(0, t)); if (list.length < 4 || !(gap > 0)) return null;
    const bpm = 60 / gap;
    if (hint) {
      const near = t => list.reduce((b, v, i) => (Math.abs(v - t) < Math.abs(list[b] - t) ? i : b), 0); let x = 0, y = 0;
      hint.taps.forEach(t => { const a = 2 * Math.PI * (t - list[near(t)]) / gap; x += Math.cos(a); y += Math.sin(a); });
      if (Math.abs(gap / hint.gap - 1) > 0.08 || Math.hypot(x, y) < hint.taps.length * 0.6) return null;
      const d = Math.atan2(y, x) / (2 * Math.PI), by = [-1 / 2, -1 / 3, -1 / 4, 0, 1 / 4, 1 / 3, 1 / 2].reduce((b, v) => (Math.abs(v - d) < Math.abs(b - d) ? v : b), 0);
      if (by) list = list.map(t => t + by * gap).filter(t => t >= 0 && t < S.secs);
      return { bpm, at: list, first: near(hint.taps[0]) % 8 };
    }
    const sum = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], cnt = [0, 0, 0, 0]; let was = null;
    for (let i = 0; i < list.length; i++) {
      const c = Math.round((list[i] - LATE) * RATE), e = Math.round(((i + 1 < list.length ? list[i + 1] : list[i] + 0.4) - LATE) * RATE) - 4, v = new Float64Array(HUE); let l = 0, m = 0, q = 0;
      for (let j = Math.max(0, c - 5); j <= Math.min(S.F - 1, c + 5); j++) { l = Math.max(l, S.low[j]); m = Math.max(m, S.o[j]); }
      for (let r = Math.max(0, Math.ceil((c + 6) / 4)), y = Math.min(S.F - 1, e) >> 2; r <= y; r++) for (let j = 0; j < HUE; j++) v[j] += S.hue[r * HUE + j];
      for (let j = 0; j < HUE; j++) q += v[j] * v[j];
      q = Math.sqrt(q) || 1; for (let j = 0; j < HUE; j++) v[j] /= q;
      if (was) { let s = 0; for (let j = 0; j < HUE; j++) s += v[j] * was[j]; sum[2][i % 4] += 1 - s; }
      sum[0][i % 4] += l; sum[1][i % 4] += m; cnt[i % 4]++; was = v; if (!(i & 15)) yield;
    }
    const part = sum.map(s => { const q = s.map((v, i) => v / (cnt[i] || 1)), t = Math.max(...q) || 1; return q.map(v => v / t); }), mark = i => part[2][i] + 0.4 * part[0][i] + 0.15 * part[1][i]; let one = 0;
    for (let i = 1; i < 4; i++) if (mark(i) > mark(one) + 0.03) one = i;
    return { bpm, at: list, first: one };
  }
  function* whole(ch, sr) { const S = yield* listen(ch, sr), found = S ? yield* beatsOf(S) : null; if (S) S.hue = null; return { S, found }; }
  const heard = new WeakMap(), NOTHING = { S: null, found: null };
  const stale = l => { const m = FM.media.get(l.id); return !!m && m.rev != null && m.rev !== (l.mediaRev || 0); };
  function hear(l) {
    const m = FM.media.get(l.id); if (!m || !(m.file || m.audioBuffer) || stale(l)) return Promise.resolve(NOTHING);
    let h = heard.get(m);
    if (!h) {
      h = (async () => {
        if (m.duration > LONG || (!m.audioBuffer && await FM.soundTooBig(m.file, SR))) return NOTHING;
        const ab = m.audioBuffer || await FM.decodeAudio(m.file, { rate: SR }), ch = []; if (!ab || !ab.length) return null;
        for (let c = 0; c < ab.numberOfChannels; c++) ch.push(ab.getChannelData(c));
        return slowly(whole(ch, ab.sampleRate), () => m._released);
      })().then(r => { if (r) heard.set(m, r); else heard.delete(m); return r || NOTHING; }, () => { heard.delete(m); return NOTHING; });
      heard.set(m, h);
    }
    return Promise.resolve(h);
  }
  const own = l => { const b = l && l.beat; return b && Array.isArray(b.at) && b.rev === (l.mediaRev || 0) ? b : null; };
  const may = l => !(FM.collab && FM.collab.readOnly && FM.collab.readOnly()) && !(FM.heldAround && FM.heldAround(l));
  const loose = l => may(l) && !(l.locked === true && !FM.fullEditor());
  function clean(l) {
    const b = l.beat; if (b === undefined) return;
    const list = v => (Array.isArray(v) ? v.slice(0, MOST) : NONE), int = (v, z) => (num(v) ? clamp(Math.round(v), 0, z) : 0);
    const at = b && typeof b === 'object' && l.type === 'video' ? list(b.at).filter(t => num(t) && t >= 0 && t <= 1e5).map(t => Math.round(t * 1e4) / 1e4).sort((p, q) => p - q).filter((t, i, a) => !i || t > a[i - 1]) : NONE;
    if (at.length < 2) { delete l.beat; return; }
    const bpm = num(b.bpm) ? b.bpm : 60 * (at.length - 1) / (at[at.length - 1] - at[0]);
    l.beat = { bpm: clamp(Math.round(bpm * 100) / 100, SLOW, FAST), at, first: int(b.first, 7), every: EVERY.includes(b.every) ? b.every : 4,
      off: Array.from(new Set(list(b.off).filter(i => Number.isInteger(i) && i >= 0 && i < at.length))).sort((p, q) => p - q), rev: int(b.rev, 1e9) };
  }
  function put(l, b) { l.beat = Object.assign({}, b, { rev: l.mediaRev || 0 }); clean(l); }
  const flipped = (b, i) => Object.assign({}, b, { off: b.off.includes(i) ? b.off.filter(j => j !== i) : b.off.concat(i) });
  function scaled(b, k) {
    const bpm = b.bpm * k, odd = b.first % 2; if (bpm < SLOW || bpm > FAST || (k < 1 ? b.at.length < 4 : b.at.length * 2 > MOST)) return null;
    return Object.assign({}, b, k < 1 ? { bpm, at: b.at.filter((t, i) => i % 2 === odd), first: b.first >> 1, off: b.off.filter(i => i % 2 === odd).map(i => (i - odd) / 2) }
      : { bpm, at: b.at.flatMap((t, i) => (i ? [(b.at[i - 1] + t) / 2, t] : [t])), first: b.first * 2 % 8, off: b.off.map(i => i * 2) });
  }
  const memo = new WeakMap();
  function marks(l) {
    const b = own(l); if (!b || !(l.duration > 0)) return NONE;
    const ramp = FM.isAnimated(l.speed), key = [l.start, l.duration, l.trimStart, !!l.reversed, ramp ? JSON.stringify(l.speed) : FM.speedAt(l, l.start), fps(), b.first, b.every, b.off].join(), was = memo.get(b);
    if (was && was.key === key && was.at.length === b.at.length && was.at.every((t, i) => t === b.at[i])) return was.list;
    const all = FM.layerSourceAdvance(l, l.duration), out = new Set(b.off), list = [];
    const into = s => { if (!ramp) return s / FM.speedAt(l, l.start); let lo = 0, hi = l.duration; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (FM.layerSourceAdvance(l, m) < s) lo = m; else hi = m; } return (lo + hi) / 2; };
    b.at.forEach((t, i) => {
      let s = t - (l.trimStart || 0); if (l.reversed) s = all - s;
      if (s >= -1e-4 && s <= all + 1e-4) list.push({ t: FM.snapFrame(l.start + clamp(into(s), 0, l.duration)), i, off: out.has(i), cut: !out.has(i) && !mod(i - b.first, b.every) });
    });
    if (l.reversed) list.reverse();
    memo.set(b, { key, at: b.at.slice(), list }); return list;
  }
  const NEAR = 5, SVG = 'http://www.w3.org/2000/svg', hidden = l => l.visible === false || !!(FM.groupHidden && FM.groupHidden(l));
  function seen(l, pps) {
    if (hidden(l)) return NONE;
    const wide = M => M.length < 2 || (M[M.length - 1].t - M[0].t) / (M.length - 1) * pps >= NEAR, M = marks(l).filter(k => !k.off); if (wide(M)) return M;
    const W = M.filter(k => k.cut); return wide(W) ? W : NONE;
  }
  function draw(bar, l, pps) {
    const M = seen(l, pps); let g = bar.querySelector(':scope > .clip-beats');
    if (!M.length) { if (g) g.remove(); return; }
    if (!g) { g = document.createElementNS(SVG, 'svg'); g.setAttribute('class', 'clip-beats'); g.setAttribute('aria-hidden', 'true'); ['beat-a', 'beat-one'].forEach(c => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('class', c); g.appendChild(p); }); if (FM.fullEditor()) bar.appendChild(g); else bar.prepend(g); }
    const line = (cut, len) => M.filter(k => k.cut === cut).map(k => { const x = (k.t - l.start) * pps; return 'M' + (cut ? Math.max(1, Math.round(x)) : Math.max(0, Math.round(x - 0.5)) + 0.5) + ' 0v' + len; }).join('');
    g.children[0].setAttribute('d', line(false, 7)); g.children[1].setAttribute('d', line(true, 100));
  }
  function paint(id) { const l = layerOf(id), bar = l && document.querySelector((FM.fullEditor() ? '#tl-tracks .clip' : '#sm-sound .sm-snd') + '[data-id="' + id + '"]'); if (bar) draw(bar, l, FM.timeline.pxPerSec()); }
  const times = (layer, riding, pps) => FM.scene.layers.flatMap(l => (l !== layer && l.beat && !(riding && riding[l.id]) ? seen(l, pps || FM.timeline.pxPerSec()).map(k => k.t) : NONE));
  function catches(edges, reach, pps, layer, riding, not) {
    let best = null;
    times(layer, riding, pps).forEach(t => edges.forEach(e => { const d = Math.abs(t - e); if (d < (best ? Math.abs(best.by) : reach) && !(not && not(t))) best = { t, by: t - e }; }));
    return best;
  }
  const has = (l, kinds) => kinds.includes(l.type) || (l.type === 'video' && !FM.soundOnly(l));
  const groupOf = l => { for (let p = l.parent && layerOf(l.parent), n = 0; p && n < 64; p = p.parent && layerOf(p.parent), n++) if (p.type === 'group') return p.id; return null; };
  function clips(song, ids) {
    const L = FM.scene.layers, up = new Map(L.map((l, i) => [l, -i])), at = t => Math.round(t * fps()), free = l => l.visible !== false && !FM.heldAround(l), order = (a, b) => at(a.start) - at(b.start) || up.get(a) - up.get(b);
    if (ids) { const along = l => { for (let g = groupOf(l), n = 0; g && n < 64; g = groupOf(layerOf(g)), n++) if (ids.includes(g)) return true; return false; }; return L.filter(l => ids.includes(l.id) && has(l, ['image', 'text', 'shape', 'group']) && !(l.captions && l.captions.length) && free(l) && !along(l)).sort(order); }
    const home = groupOf(song), all = L.filter(l => has(l, ['image']) && free(l) && groupOf(l) === home && at(l.start) < at(ends(song)) && at(ends(l)) > at(song.start));
    const big = l => { const m = FM.media.get(l.id), P = FM.scene.project, fit = m && m.width && m.height ? Math.min(P.width / m.width, P.height / m.height) : 0; return (l.blendMode || 'normal') === 'normal' && !(Math.abs(FM.evalProp(l.transform.scale, l.start)) < fit * 0.9); };
    const over = l => {
      const full = big(l), under = all.filter(u => up.get(u) < up.get(l) && at(u.start) < at(ends(l)) && at(ends(u)) > at(l.start)).sort((a, b) => a.start - b.start); let sum = 0, to = l.start;
      under.forEach(u => { const a = Math.max(full ? to : l.start, u.start), b = Math.min(ends(l), ends(u)); if (b > a) { sum += b - a; to = b; } });
      return sum > l.duration / 2 && !(full && under.every(u => at(u.start) === at(l.start)));
    };
    return all.filter(l => !over(l)).sort(order);
  }
  const LEAST = 0.1 - 1e-6;
  function markAfter(W, t, least) {
    const half = 0.5 / fps(), k = W.findIndex(w => w > t + Math.max(half, LEAST, least || 0)); if (k < 0) return null;
    const gap = k ? W[k] - W[k - 1] : k + 1 < W.length ? W[k + 1] - W[k] : 0; return k + 1 < W.length && W[k] - t < gap * 0.6 ? W[k + 1] : W[k];
  }
  function lasting(W, B, t, own, can, least) {
    const half = 0.5 / fps(), to = markAfter(W, t, least), want = to == null ? own : to - t, d = can(want); if (d >= want - half) return want;
    const w = B.filter(k => k > t + Math.max(LEAST, least || 0) && k <= t + d + half).pop();
    return w != null ? w - t : Math.max(Math.min(d, Math.max(0.1, least || 0)), Math.floor((t + d) * fps() + 1e-6) / fps() - t);
  }
  function reach(l, want) {
    if (l.type === 'group') return Math.min(want, l.duration);
    if (l.type !== 'video' || want <= l.duration) return want;
    if (l.reversed) return FM.speedAdvanceSolve(l, l.duration, want, l.trimStart || 0);
    const m = FM.media.get(l.id); return m && m.duration > 0 ? clamp(FM.maxDurForSource(l, m.duration - (l.trimStart || 0), want), l.duration, want) : l.duration;
  }
  function lasts(l, d) {
    if (l.type === 'video' && l.reversed) l.trimStart = Math.max(0, (l.trimStart || 0) + (d > l.duration ? -FM.speedAdvanceOver(l, l.duration, d) : FM.speedAdvanceOver(l, d, l.duration)));
    l.duration = d;
  }
  const cuts = song => marks(song).filter(k => k.cut).map(k => k.t);
  const canCut = song => cuts(song).length > 0 && clips(song).length > 1;
  function cut(song, ids) {
    settle(); const C = clips(song, ids), W = cuts(song), B = marks(song).filter(k => !k.off).map(k => k.t); if (C.length < 2 || !W.length) return false;
    if (FM.playing) FM.pause();
    const F = FM.frames, was = places(), from = F.time(F.first(C[0].start)); let t = from;
    C.forEach(l => {
      const by = F.first(t) - F.first(l.start); [l].concat(l.type === 'group' ? FM.groupDescendants(l.id).filter(m => !FM.staysPut(m)) : NONE).forEach(m => F.slide(m, by)); t = l.start;
      lasts(l, lasting(W, B, t, l.duration, want => reach(l, want))); t = ends(l);
    });
    C.forEach(l => FM.refitGroupsFor(l));
    FM.autoFitDuration();
    if (FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone()) FM.selectLayer(null);
    FM.refreshAll(); FM.setTime(from); FM.history.commit(); slide(was); FM.requestPlay();
    return true;
  }
  const bars = () => Array.from(document.querySelectorAll(FM.fullEditor() ? '#tl-tracks .clip[data-id]' : '#sm-timeline .sm-item[data-id]'));
  function places() { const o = Object.create(null); bars().forEach(c => { o[c.dataset.id] = { left: c.style.left, width: c.style.width }; }); return o; }
  function slide(was) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    bars().forEach(c => { const a = was[c.dataset.id], b = { left: c.style.left, width: c.style.width }; if (a && c.animate && (a.left !== b.left || a.width !== b.width)) c.animate([a, b], { duration: 380, easing: 'cubic-bezier(.22,.8,.3,1)' }); });
  }
  function menuItem() {
    const ids = FM.selectionIds(); if (!FM.fullEditor() || ids.length < 2) return null;
    const C = clips(null, ids); if (C.length < 2) return null;
    const t = C[0].start, S = FM.scene.layers.filter(l => l.beat && !hidden(l) && cuts(l).some(w => w > t + 0.1)), song = S.find(l => l.start <= t + 1e-6 && ends(l) > t && !l.muted) || S.find(l => l.start <= t + 1e-6 && ends(l) > t) || S.sort((a, b) => a.start - b.start)[0];
    return song ? { label: 'Cut the Clips to the Beat', action: () => cut(song, ids) } : null;
  }
  const REST = 2;
  let run = null;
  const shared = () => { const C = FM.collab; return !!C && (!!C.active || !!(C.undoActive && C.undoActive())); };
  function settle() { const r = run; run = null; if (FM.stepWaits) FM.stepWaits.delete(settle); if (r) { clearTimeout(r.timer); if (r.laid && (layerOf(r.id) || shared())) FM.history.commit(); if (r.row && layerOf(r.id)) r.step(r.row); } }
  const tapping = e => { const t = e.target; return !!(t && t.closest) && (t.closest('.beat-tap') ? e.type !== 'keydown' || (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) : e.type === 'click' && !!t.querySelector('.beat-tap')); };
  ['pointerdown', 'keydown', 'click', 'input', 'drop'].forEach(k => window.addEventListener(k, e => { if (run && !tapping(e)) settle(); }, true));
  function through(f) { const on = FM.stepWaits && FM.stepWaits.delete(settle); try { f(); } finally { if (on && run) FM.stepWaits.add(settle); } }
  function tapped(l, taps) {
    const T = taps.slice().sort((a, b) => a - b), D = T.slice(1).map((t, i) => t - T[i]).sort((a, b) => a - b), mid = D[D.length >> 1]; let k = 0;
    const f = mid > 0 ? even(T, null, T.map((t, i) => (i ? (k += Math.max(1, Math.round((t - T[i - 1]) / mid))) : 0))) : null, bpm = f && f.b > 0 ? 60 / f.b : 0; if (bpm < SLOW || bpm > FAST) return null;
    const m = FM.media.get(l.id), secs = (m && m.duration) || (l.trimStart || 0) + FM.layerSourceAdvance(l, l.duration), at = []; for (let t = mod(f.a, f.b); t < secs && at.length < MOST; t += f.b) at.push(t);
    return at.length < 2 ? null : { bpm, at, first: mod(Math.round((taps[0] - at[0]) / f.b), 8), gap: f.b };
  }
  const strikes = l => { const m = FM.media.get(l.id), h = m && heard.get(m); return h && h.S && h.S.sure > SURE ? h.S : null; };
  function tapAt(l, step) {
    const t = FM.clockNow(), s = FM.layerLocalTime(l, t), rev = l.mediaRev || 0; if (s == null || stale(l)) return;
    const last = run && run.id === l.id && run.rev === rev ? run.taps[run.taps.length - 1] : null;
    if (!last || t < last.t || t - last.t > REST) { settle(); run = { id: l.id, rev, step, taps: [], no: 0, laid: 0, timer: 0 }; hear(l); } else if (t - last.t < 0.1) return;
    const mine = run, no = ++mine.no, m = FM.media.get(l.id); mine.taps.push({ t, s }); if (mine.taps.length > 32) mine.taps.shift();
    const T = mine.taps.map(q => q.s), free = T.length > 3 ? tapped(l, T) : null; if (!free) return;
    const rests = () => { clearTimeout(mine.timer); mine.timer = setTimeout(settle, REST * 1000); }; rests(); if (FM.stepWaits) FM.stepWaits.add(settle);
    const lay = r => { const L = layerOf(mine.id), b = L && own(L); if (!L || !may(L) || FM.media.get(L.id) !== m || (L.mediaRev || 0) !== rev) return; Object.assign(r, { every: b ? b.every : wish.get(L.id) || 4 }); if (!loose(L)) { mine.row = r; rests(); return; } put(L, r); mine.laid = no; rests(); if (keys) keys(); paint(L.id); };
    const S = strikes(l), over = () => run !== mine || mine.no !== no; if (!S) return lay(free);
    slowly(beatsOf(S, { gap: free.gap, taps: T }), over).then(r => { if (!over()) lay(r || free); });
  }
  const PPS = 110, STEP = 0.04, wish = new Map();
  const el = (tag, cls, words) => { const n = document.createElement(tag); if (cls) n.className = cls; if (words != null) n.textContent = words; return n; };
  let tick = null, keys = null;
  function page(layer, body, o) {
    const id = layer.id, me = () => layerOf(id), key = (cls, words, name) => { const b = el('button', cls, words); b.type = 'button'; if (name) b.setAttribute('aria-label', name); return b; };
    const wrap = el('div', 'beat-page'), wv = el('div', 'beat-wv'), cv = el('canvas', 'beat-cv'), row = el('div', 'beat-row'), box = el('div', 'beat-bpm'), out = el('output'), half = key('beat-key', '½', 'Half'), twice = key('beat-key', '2×', 'Double'), tap = key('beat-key beat-tap', 'Tap');
    const many = el('span'), plural = el('span', '', 's'), often = el('div', 'beat-every'), seg = el('div', 'beat-seg'), each = EVERY.map(n => { const b = key('beat-n', String(n)); b.dataset.n = n; seg.appendChild(b); return b; }), go = key('beat-cut', 'Cut the clips');
    wv.setAttribute('role', 'img'); wv.setAttribute('aria-label', 'The beats of the song'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Every');
    go.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="6" r="2.5"/><circle cx="7" cy="18" r="2.5"/><path d="M9 7.5L20 16M9 16.5L20 8"/></svg>');
    box.append(out, el('small', '', 'BPM')); wv.appendChild(cv); row.append(box, half, twice, tap); often.append(el('span', '', 'Every'), seg, many); many.append('beat', plural); wrap.append(wv, row, often, go); body.appendChild(wrap);

    let W = 0, H = 0, ink = null, asked = false, ear = false;
    const here = l => clamp(FM.time, l.start, ends(l));
    const said = (l, t) => {
      const b = own(l), m = FM.media.get(id), h = m && heard.get(m), w = b ? (b.bpm * FM.speedAt(l, t)).toFixed(1) : wrap.classList.contains('beat-hears') ? 'Listening' : ear && h && !h.found ? 'No beat found' : '';
      if (out.textContent !== w) out.textContent = w; box.classList.toggle('beat-says', !b && !!w);
    };
    const drawn = () => {
      const l = me(); if (!l) return; said(l, here(l)); if (!(W > 0 && H > 0)) return;
      const d = Math.min(3, window.devicePixelRatio || 1), w = Math.round(W * d), h = Math.round(H * d), x = cv.getContext('2d'); if (!x) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
      const t = here(l), o = W / 2 - t * PPS, m = FM.media.get(id), pk = m && m.waveform, mid = H * 0.55;
      if (pk && pk.length && m.duration > 0) {
        x.fillStyle = ink.wave;
        for (let k = Math.ceil(Math.max(l.start, -o / PPS - STEP) / STEP), e = Math.min(ends(l), (W - o) / PPS) / STEP; k <= e; k++) { const s = FM.layerLocalTime(l, k * STEP); if (s != null) { const q = Math.max(1, pk[clamp(Math.floor(s / m.duration * pk.length), 0, pk.length - 1)] * H * 0.36); x.fillRect(o + k * STEP * PPS, mid - q, 3.2, q * 2); } }
      } else if (m && m.file && !pk && !asked) { asked = true; const wait = () => FM.getWaveform(m).then(p => { if (!wrap.isConnected) return; if (p) drawn(); else setTimeout(wait, 250); }); wait(); }
      marks(l).forEach(k => {
        const q = o + k.t * PPS; if (q < -12 || q > W + 12) return;
        const hot = FM.playing && !k.off && t >= k.t ? clamp(1 - (t - k.t) / 0.18, 0, 1) : 0, u = (k.cut ? 2 : 1.2) + hot * 3, y = k.off ? H - 9 : k.cut ? 0 : Math.round(H * 0.15);
        x.globalAlpha = k.off || k.cut ? 1 : 0.72; x.fillStyle = k.off ? ink.off : k.cut ? ink.cut : ink.head; x.fillRect(q - u / 2, y, u, H - y);
        if (k.cut) { x.beginPath(); x.moveTo(q - 6, 0); x.lineTo(q + 6, 0); x.lineTo(q, 8.5); x.fill(); }
      });
      x.globalAlpha = 1; x.fillStyle = ink.head; x.fillRect(W / 2 - 1, 0, 2, H);
    };
    const size = () => { W = wv.clientWidth; H = wv.clientHeight; const s = getComputedStyle(wrap), c = (n, d) => (s.getPropertyValue(n) || '').trim() || d; ink = { wave: c('--beat-wave', '#ec88a4'), cut: c('--beat-cut', '#ff4b54'), off: c('--beat-off', '#66625d'), head: c('--beat-head', '#ffffff') }; drawn(); };
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (wrap.isConnected) size(); else ro.disconnect(); }); ro.observe(wv); } else requestAnimationFrame(size);
    tick = () => { if (!wrap.isConnected) { tick = null; return; } drawn(); listenTo(); };

    const show = () => {
      const l = me(), b = own(l), n = b ? b.every : wish.get(id) || 4; half.disabled = !b || !scaled(b, 0.5); twice.disabled = !b || !scaled(b, 2);
      plural.style.visibility = n === 1 ? 'hidden' : '';
      each.forEach(k => k.setAttribute('aria-pressed', String(+k.dataset.n === n))); go.disabled = !b || !(o ? o.can(l) : canCut(l)); if (o) o.shown(!!b); drawn();
    };
    keys = () => { if (wrap.isConnected && me()) show(); };
    const change = make => { settle(); const l = me(), b = own(l), r = b && make(b); if (!r) return; if (o) { o.step(r); return; } put(l, r); show(); paint(id); FM.history.commit(); };
    half.addEventListener('click', () => change(b => scaled(b, 0.5))); twice.addEventListener('click', () => change(b => scaled(b, 2)));
    each.forEach(k => k.addEventListener('click', () => { const n = +k.dataset.n; wish.set(id, n); if (!own(me())) show(); else change(b => Object.assign({}, b, { every: n })); }));
    go.addEventListener('click', () => { const l = me(); if (l) (o ? o.cut : cut)(l); });
    const beat = () => { const l = me(); if (!l) return; if (o && !may(l)) o.no(l); else tapAt(l, o && o.step); };
    tap.addEventListener('pointerdown', e => { if (FM.playing && !(e.pointerType === 'mouse' && e.button)) beat(); });
    tap.addEventListener('click', e => { const l = me(); if (!l) return; if (FM.playing) { if (!e.detail) beat(); return; } settle(); hear(l); if (FM.time < l.start || FM.time > ends(l) - 0.05) FM.setTime(l.start); FM.requestPlay(); });
    let hold = null;
    wv.addEventListener('pointerdown', e => {
      const l = me(); if (hold || !l || (e.pointerType === 'mouse' && e.button)) return;
      hold = { id: e.pointerId, x: e.clientX, t: 0, on: false, went: false, at: here(l) + (e.clientX - wv.getBoundingClientRect().left - 1 - W / 2) / PPS }; try { wv.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wv.addEventListener('pointermove', e => {
      const l = me(); if (!hold || e.pointerId !== hold.id || !l) return;
      if (!hold.went) { if (Math.abs(e.clientX - hold.x) < 5) return; hold.went = true; hold.on = FM.playing; hold.t = here(l); hold.x = e.clientX; if (hold.on) FM.pause(); return; }
      FM.scrubTime(clamp(hold.t - (e.clientX - hold.x) / PPS, l.start, ends(l)), true);
    });
    const letGo = e => {
      if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; try { wv.releasePointerCapture(e.pointerId); } catch (_) {}
      if (h.went) { if (h.on) FM.requestPlay(); else FM.setTime(FM.time); return; }
      if (e.type !== 'pointerup') return;
      let best = null, d = 20 / PPS; marks(me()).forEach(k => { const q = Math.abs(k.t - h.at); if (q < d) { d = q; best = k; } });
      if (best) change(b => (best.cut || best.off ? flipped(b, best.i) : Object.assign({}, b, { first: mod(best.i, b.every) })));
    };
    wv.addEventListener('pointerup', letGo); wv.addEventListener('pointercancel', letGo);

    show();
    let of = null;
    function listenTo() {
      const a = me(), m = a && FM.media.get(id), rev = a && a.mediaRev || 0; if (!m || m === of || !loose(a)) return; of = m; if (own(a)) return;
      wrap.classList.add('beat-hears'); ear = true; said(a, here(a));
      hear(a).then(h => {
        if (!wrap.isConnected) return; wrap.classList.remove('beat-hears'); const l = me(); if (l && !loose(l) && of === m) of = null; if (!l || own(l) || !h.found || FM.media.get(id) !== m || (l.mediaRev || 0) !== rev || !loose(l)) return show();
        const was = JSON.stringify(l, FM.jsonReplacer); put(l, Object.assign({}, h.found, { every: wish.get(id) || 4 })); FM.history.drew(l, was); show(); paint(id);
      });
    }
    listenTo();
  }
  function reset(l) { settle(); delete l.beat; wish.delete(l.id); }
  function hold(card, layer) {
    let timer = 0, from = null; const end = () => { clearTimeout(timer); timer = 0; };
    card.addEventListener('pointerdown', e => {
      end(); card._heldReset = false; from = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        timer = 0; if (!card.isConnected || !layerOf(layer.id)) return;
        card._heldReset = true; if (FM.lockedNo(layerOf(layer.id))) return; const r = card.getBoundingClientRect();
        FM.contextMenu.show(Math.max(8, Math.min(r.left, innerWidth - 220)), r.bottom + 6, [{ label: 'Reset Beat', action: () => {
          const l = layerOf(layer.id); if (!l) return;
          reset(l); FM.requestRender(); FM.inspector.refresh(); FM.timeline.rebuild(); FM.canvasEdit.update(); FM.history.commit(); FM.toast('Reset Beat');
        } }], { from: r, opener: card });
      }, 480);
    });
    card.addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 10) end(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => card.addEventListener(k, end));
  }

  FM.beat = { clean, marks, draw, times, catches, cut, menuItem, page, reset, hold, through, cuts, lasting, put, places, slide, on: l => FM.fullEditor() && FM.soundOnly(l), tick: () => { if (tick) tick(); },
    _find: (ch, sr) => atOnce(whole(ch, sr)).found, _hear: hear, _clips: clips, _put: put, _tapped: tapped, _run: () => run, _strikes: strikes, _slowly: slowly, _whole: whole };
})(window.FM);
