(function () {
  'use strict';
  const RAD = Math.PI / 180, K = {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), num = v => +v.toFixed(5);
  function arc(cx, cy, rx, ry, a, b) {
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / 90 - 1e-9)), st = (b - a) / n * RAD, k = 4 / 3 * Math.tan(st / 4), o = [];
    for (let i = 0; i <= n; i++) {
      const t = a * RAD + i * st, s = Math.sin(t), c = Math.cos(t), hx = rx * c * k, hy = ry * s * k;
      o.push([cx + rx * s, cy - ry * c, 1, i < n ? hx : 0, i < n ? hy : 0, i ? -hx : 0, i ? -hy : 0]);
    }
    return o;
  }
  function oval(cx, cy, rx, ry) { const o = arc(cx, cy, rx, ry, 0, 360); o.pop(); o[0][5] = -o[0][3]; o[0][6] = -o[0][4]; return o; }
  function hole(pts) { return pts.slice().reverse().map(p => p[2] !== 1 ? p.slice() : p.length >= 7 ? [p[0], p[1], 1, p[5], p[6], p[3], p[4]] : [p[0], p[1], 1, -p[3], -p[4]]); }
  function round(pts, r, b) {
    const n = pts.length, o = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + n - 1) % n], s = pts[(i + 1) % n], R = Array.isArray(r) ? r[i] : r;
      const ax = (q[0] - p[0]) * b.w, ay = (q[1] - p[1]) * b.h, cx = (s[0] - p[0]) * b.w, cy = (s[1] - p[1]) * b.h, la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
      if (!(R > 0.01) || !la || !lc) { o.push([p[0], p[1]]); continue; }
      const cos = clamp((ax * cx + ay * cy) / (la * lc), -1, 1), half = Math.acos(cos) / 2;
      const d = Math.min(R / Math.tan(half), la / 2, lc / 2), rr = d * Math.tan(half), h = 4 / 3 * Math.tan((Math.PI / 2 - half) / 2) * rr;
      if (!(d > 0.001)) { o.push([p[0], p[1]]); continue; }
      const A = [p[0] + ax / la * d / b.w, p[1] + ay / la * d / b.h], C = [p[0] + cx / lc * d / b.w, p[1] + cy / lc * d / b.h];
      o.push([A[0], A[1], 1, -ax / la * h / b.w, -ay / la * h / b.h, 0, 0], [C[0], C[1], 1, 0, 0, -cx / lc * h / b.w, -cy / lc * h / b.h]);
    }
    return o;
  }
  function flip(pts, cx) { return hole(pts.map(p => { const q = p.slice(); q[0] = 2 * cx - p[0]; if (p[2] === 1) { q[3] = -p[3]; if (p.length >= 7) q[5] = -p[5]; } return q; })); }
  function turn(pts, deg, cx, cy, b) {
    const s = Math.sin(deg * RAD), c = Math.cos(deg * RAD), v = (x, y) => [(x * b.w * c - y * b.h * s) / b.w, (x * b.w * s + y * b.h * c) / b.h];
    return pts.map(p => { const a = v(p[0] - cx, p[1] - cy), q = [cx + a[0], cy + a[1]]; if (p[2] === 1) { const h = v(p[3], p[4]); q.push(1, h[0], h[1]); if (p.length >= 7) { const i = v(p[5], p[6]); q.push(i[0], i[1]); } } return q; });
  }
  function auto(pts, open) {
    const n = pts.length, get = i => open ? (i < 0 ? [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]] : i > n - 1 ? [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]] : pts[i]) : pts[(i + n) % n];
    return pts.map((p, i) => p[2] !== 1 || p.length >= 5 ? p.slice() : [p[0], p[1], 1, (get(i + 1)[0] - get(i - 1)[0]) / 6, (get(i + 1)[1] - get(i - 1)[1]) / 6]);
  }
  const angle = (u, v, cx, cy, rx, ry) => { const a = Math.atan2((u - cx) / rx, -(v - cy) / ry) / RAD; return a < 0 ? a + 360 : a; };
  const at = (cx, cy, rx, ry, deg) => [cx + rx * Math.sin(deg * RAD), cy - ry * Math.cos(deg * RAD)];
  const T = { arc, oval, hole, round, flip, turn, auto, angle, at, clamp, RAD };
  K.star = {
    sets: [{ key: 'points', name: 'Points', min: 3, max: 16, def: 5, step: 1 }, { key: 'inner', name: 'Inner size', min: 0.12, max: 0.9, def: 0.45, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => { const o = []; for (let i = 0; i < p.points * 2; i++) o.push(at(0.5, 0.5, i % 2 ? 0.5 * p.inner : 0.5, i % 2 ? 0.5 * p.inner : 0.5, i * 180 / p.points)); return [round(o, p.round * 0.25 * Math.min(b.w, b.h), b)]; },
    dots: [
      { keys: ['inner'], at: p => at(0.5, 0.5, 0.5 * p.inner, 0.5 * p.inner, 180 / p.points), drag: (p, u, v) => { const s = Math.sin(Math.PI / p.points), c = -Math.cos(Math.PI / p.points); return { inner: clamp(2 * ((u - 0.5) * s + (v - 0.5) * c), 0.12, 0.9) }; } },
      { keys: ['round'], at: p => at(0.5, 0.5, 0.42 - 0.16 * p.round, 0.42 - 0.16 * p.round, 360 / p.points), drag: (p, u, v) => { const s = Math.sin(2 * Math.PI / p.points), c = -Math.cos(2 * Math.PI / p.points); return { round: clamp((0.42 - ((u - 0.5) * s + (v - 0.5) * c)) / 0.16, 0, 1) }; } },
    ],
  };
  K.pie = {
    sets: [{ key: 'start', name: 'Start', min: 0, max: 360, def: 0, unit: '°' }, { key: 'end', name: 'End', min: 0, max: 360, def: 270, unit: '°' }, { key: 'thick', name: 'Thickness', min: 0.05, max: 1, def: 1, unit: '%' }],
    polys: p => {
      let sweep = (p.end - p.start) % 360; if (sweep <= 0) sweep += 360; const a = p.start, z = a + sweep, r = 0.5 * (1 - p.thick);
      if (sweep > 359.9) return r > 0.001 ? [oval(0.5, 0.5, 0.5, 0.5), hole(oval(0.5, 0.5, r, r))] : [oval(0.5, 0.5, 0.5, 0.5)];
      return [arc(0.5, 0.5, 0.5, 0.5, a, z).concat(r > 0.001 ? arc(0.5, 0.5, r, r, z, a) : [[0.5, 0.5]])];
    },
    dots: [
      { keys: ['start'], at: p => at(0.5, 0.5, 0.5, 0.5, p.start), drag: (p, u, v) => ({ start: angle(u, v, 0.5, 0.5, 0.5, 0.5) }) },
      { keys: ['end'], at: p => at(0.5, 0.5, 0.5, 0.5, p.end), drag: (p, u, v) => ({ end: angle(u, v, 0.5, 0.5, 0.5, 0.5) }) },
      { keys: ['thick'], at: p => { let s = (p.end - p.start) % 360; if (s <= 0) s += 360; return at(0.5, 0.5, 0.5 * (1 - p.thick), 0.5 * (1 - p.thick), p.start + s / 2); }, drag: (p, u, v) => { let s = (p.end - p.start) % 360; if (s <= 0) s += 360; const m = (p.start + s / 2) * RAD; return { thick: clamp(1 - 2 * ((u - 0.5) * Math.sin(m) - (v - 0.5) * Math.cos(m)), 0.05, 1) }; } },
    ],
  };
  K.arrow = {
    sets: [{ key: 'head', name: 'Head length', min: 0.04, max: 0.85, def: 0.45, unit: '%' }, { key: 'thick', name: 'Thickness', min: 0.1, max: 0.9, def: 0.4, unit: '%' }],
    polys: p => { const x = 1 - p.head, y = p.thick / 2; return [[[0, 0.5 - y], [x, 0.5 - y], [x, 0], [1, 0.5], [x, 1], [x, 0.5 + y], [0, 0.5 + y]]]; },
    dots: [{ keys: ['head', 'thick'], at: p => [1 - p.head, 0.5 - p.thick / 2], drag: (p, u, v) => ({ head: clamp(1 - u, 0.04, 0.85), thick: clamp((0.5 - v) * 2, 0.1, 0.9) }) }],
  };
  K.polygon = {
    sets: [{ key: 'sides', name: 'Sides', min: 3, max: 16, def: 5, step: 1 }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => { const o = []; for (let i = 0; i < p.sides; i++) o.push(at(0.5, 0.5, 0.5, 0.5, i * 360 / p.sides)); return [round(o, p.round * 0.2 * Math.min(b.w, b.h), b)]; },
    dots: [{ keys: ['round'], at: p => at(0.5, 0.5, 0.42 - 0.16 * p.round, 0.42 - 0.16 * p.round, 360 / p.sides), drag: (p, u, v) => { const a = 2 * Math.PI / p.sides; return { round: clamp((0.42 - ((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a))) / 0.16, 0, 1) }; } }],
  };
  K.semicircle = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.05, max: 1, def: 1, unit: '%' }],
    polys: p => { const f = 1 - p.thick, o = arc(0.5, 0.98, 0.5, 0.96, -90, 90); return [f > 0.001 ? o.concat(arc(0.5, 0.98, 0.5 * f, 0.96 * f, 90, -90)) : o]; },
    dots: [{ keys: ['thick'], at: p => [0.5, 0.98 - 0.96 * (1 - p.thick)], drag: (p, u, v) => ({ thick: clamp(1 - (0.98 - v) / 0.96, 0.05, 1) }) }],
  };
  K.arc = {
    open: true,
    sets: [{ key: 'start', name: 'Start', min: 0, max: 360, def: 30, unit: '°' }, { key: 'end', name: 'End', min: 0, max: 360, def: 330, unit: '°' }],
    polys: p => { let s = (p.end - p.start) % 360; if (s <= 0) s += 360; return [arc(0.5, 0.5, 0.5, 0.5, p.start, p.start + s)]; },
    dots: [
      { keys: ['start'], at: p => at(0.5, 0.5, 0.5, 0.5, p.start), drag: (p, u, v) => ({ start: angle(u, v, 0.5, 0.5, 0.5, 0.5) }) },
      { keys: ['end'], at: p => at(0.5, 0.5, 0.5, 0.5, p.end), drag: (p, u, v) => ({ end: angle(u, v, 0.5, 0.5, 0.5, 0.5) }) },
    ],
  };
  K.ring = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.05, max: 0.95, def: 0.45, unit: '%' }],
    polys: p => { const r = 0.5 * (1 - p.thick); return [oval(0.5, 0.5, 0.5, 0.5), hole(oval(0.5, 0.5, r, r))]; },
    dots: [{ keys: ['thick'], at: p => [1 - 0.5 * p.thick, 0.5], drag: (p, u) => ({ thick: clamp((1 - u) * 2, 0.05, 0.95) }) }],
  };
  K.line = {
    open: true,
    sets: [{ key: 'bend', name: 'Bend', min: -0.45, max: 0.45, def: 0, unit: '%' }],
    polys: p => { const s = -2 / 3 * p.bend; return [[[0, 0.5, 1, 1 / 6, s, 0, 0], [0.5, 0.5 - p.bend, 1, 1 / 6, 0], [1, 0.5, 1, 0, 0, -1 / 6, s]]]; },
    dots: [{ keys: ['bend'], at: p => [0.5, 0.5 - p.bend], drag: (p, u, v) => ({ bend: clamp(0.5 - v, -0.45, 0.45) }) }],
  };
  K.triangle = {
    sets: [{ key: 'tip', name: 'Tip', min: 0, max: 1, def: 0.5, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => [round([[p.tip, 0], [1, 1], [0, 1]], p.round * 0.18 * Math.min(b.w, b.h), b)],
    dots: [
      { keys: ['tip'], at: p => [p.tip, 0], drag: (p, u) => ({ tip: clamp(u, 0, 1) }) },
      { keys: ['round'], at: p => [0.07 + 0.18 * p.round, 0.95 - 0.12 * p.round], drag: (p, u, v) => ({ round: clamp(((u - 0.07) * 0.18 - (v - 0.95) * 0.12) / 0.0468, 0, 1) }) },
    ],
  };
  K.heart = {
    sets: [{ key: 'cleft', name: 'Cleft', min: 0.06, max: 0.45, def: 0.18, unit: '%' }, { key: 'full', name: 'Fullness', min: 0.2, max: 0.48, def: 0.345, unit: '%' }],
    polys: p => {
      const f = p.full, L = Math.hypot(f, 0.34), h = Math.min(0.09, (0.5 - f) * L / f), hx = -h * f / L, hy = -h * 0.34 / L;
      return [[[0.5, 1], [0.5 - f, 0.66, 1, hx, hy], [0, 0.297, 1, 0, -0.18], [0.297, 0, 1, 0.165, 0], [0.5, p.cleft], [0.703, 0, 1, 0.165, 0], [1, 0.297, 1, 0, 0.18], [0.5 + f, 0.66, 1, hx, -hy]]];
    },
    dots: [
      { keys: ['cleft'], at: p => [0.5, p.cleft], drag: (p, u, v) => ({ cleft: clamp(v, 0.06, 0.45) }) },
      { keys: ['full'], at: p => [0.5 + p.full, 0.66], drag: (p, u) => ({ full: clamp(u - 0.5, 0.2, 0.48) }) },
    ],
  };
  K.plus = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.08, max: 0.7, def: 0.34, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => {
      const a = 0.5 - p.thick / 2, z = 0.5 + p.thick / 2, R = p.round * 0.16 * Math.min(b.w, b.h);
      const o = [[a, 0], [z, 0], [z, a], [1, a], [1, z], [z, z], [z, 1], [a, 1], [a, z], [0, z], [0, a], [a, a]];
      return [round(o, o.map((_, i) => i % 3 === 2 ? 0 : R), b)];
    },
    dots: [
      { keys: ['thick'], at: p => [0.5 + p.thick / 2, 0.5 - p.thick / 2], drag: (p, u, v) => ({ thick: clamp(u - v, 0.08, 0.7) }) },
      { keys: ['round'], at: p => [0.5 - p.thick * 0.35 * (1 - p.round), 0.06 + 0.12 * p.round], drag: (p, u, v) => { const dx = p.thick * 0.35, dy = 0.12; return { round: clamp(((u - (0.5 - dx)) * dx + (v - 0.06) * dy) / (dx * dx + dy * dy), 0, 1) }; } },
    ],
  };
  K.chevron = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.1, max: 0.85, def: 0.55, unit: '%' }],
    polys: p => [[[0, 0], [p.thick, 0], [1, 0.5], [p.thick, 1], [0, 1], [1 - p.thick, 0.5]]],
    dots: [{ keys: ['thick'], at: p => [1 - p.thick, 0.5], drag: (p, u) => ({ thick: clamp(1 - u, 0.1, 0.85) }) }],
  };
  K.trapezoid = {
    sets: [{ key: 'inset', name: 'Inset', min: 0, max: 0.48, def: 0.22, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => [round([[p.inset, 0], [1 - p.inset, 0], [1, 1], [0, 1]], p.round * 0.22 * Math.min(b.w, b.h), b)],
    dots: [
      { keys: ['inset'], at: p => [p.inset, 0], drag: (p, u) => ({ inset: clamp(u, 0, 0.48) }) },
      { keys: ['round'], at: p => [0.935 - 0.16 * p.round, 0.945 - 0.16 * p.round], drag: (p, u, v) => ({ round: clamp((0.935 - u + 0.945 - v) / 0.32, 0, 1) }) },
    ],
  };
  K.parallelogram = {
    sets: [{ key: 'slant', name: 'Slant', min: 0, max: 0.65, def: 0.28, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => [round([[p.slant, 0], [1, 0], [1 - p.slant, 1], [0, 1]], p.round * 0.22 * Math.min(b.w, b.h), b)],
    dots: [
      { keys: ['slant'], at: p => [p.slant, 0], drag: (p, u) => ({ slant: clamp(u, 0, 0.65) }) },
      { keys: ['round'], at: p => [0.935 - 0.16 * p.round, 0.055 + 0.16 * p.round], drag: (p, u, v) => ({ round: clamp((0.935 - u + v - 0.055) / 0.32, 0, 1) }) },
    ],
  };
  K.moon = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.08, max: 1, def: 0.2744, unit: '%' }, { key: 'horn', name: 'Horn angle', min: 60, max: 155, def: 110.25, unit: '°' }],
    polys: p => {
      const cx = 0.495, cy = 0.5, ha = p.horn * RAD, hx = cx + 0.4477 * Math.cos(ha), dy = 0.4477 * Math.sin(ha), d = 0.935 - 0.87 * p.thick - hx;
      const out = [[1, 0.4477], [0.6186, 0.4577], [0.3216, 0.4481], [0, 0.44], [-0.3216, 0.4481], [-0.6186, 0.4577], [-1, 0.4477]]
        .map(([f, r], i) => { const a = f * ha, pt = [cx + r * Math.cos(a), cy - r * Math.sin(a)]; if (i && i < 6) pt.push(1); return pt; });
      const inn = [[hx + 0.5895 * d, cy + 0.7857 * dy, 1], [hx + 0.9544 * d, cy + 0.2857 * dy, 1], [hx + 0.9544 * d, cy - 0.2857 * dy, 1], [hx + 0.5895 * d, cy - 0.7857 * dy, 1]];
      return [auto(out.concat(inn))];
    },
    dots: [
      { keys: ['thick'], at: p => [0.935 - 0.87 * p.thick, 0.5], drag: (p, u) => ({ thick: clamp((0.935 - u) / 0.87, 0.08, 1) }) },
      { keys: ['horn'], at: p => [0.495 + 0.4477 * Math.cos(p.horn * RAD), 0.5 - 0.4477 * Math.sin(p.horn * RAD)], drag: (p, u, v) => ({ horn: clamp(Math.atan2(0.5 - v, u - 0.495) / RAD, 60, 155) }) },
    ],
  };
  const twigRoom = p => { const a = 0.445 * p.place, R = 0.5 - 0.436 * p.thick; return (Math.sqrt(2 * R * R - a * a) - a) / 2; };
  K.snowflake = {
    sets: [{ key: 'arms', name: 'Arms', min: 4, max: 12, def: 6, step: 1 }, { key: 'thick', name: 'Thickness', min: 0.02, max: 0.1, def: 0.055, unit: '%' }, { key: 'twig', name: 'Twig length', min: 0.2, max: 1, def: 0.7457, unit: '%' }, { key: 'place', name: 'Twig place', min: 0.25, max: 0.75, def: 0.5393, unit: '%' }],
    polys: p => {
      const bar = (x0, y0, x1, y1, w) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L * w / 2, ny = dx / L * w / 2; return [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]]; };
      const by = 0.5 - 0.445 * p.place, dt = p.twig * twigRoom(p), tw = p.thick * 0.8727;
      const arm = [bar(0.5, 0.5, 0.5, 0.055, p.thick), bar(0.5, by, 0.5 - dt, by - dt, tw), bar(0.5, by, 0.5 + dt, by - dt, tw)], out = [];
      for (let k = 0; k < p.arms; k++) {
        const a = k * Math.PI * 2 / p.arms, c = Math.cos(a), s = Math.sin(a);
        arm.forEach(q => out.push(q.map(([x, y]) => [0.5 + (x - 0.5) * c - (y - 0.5) * s, 0.5 + (x - 0.5) * s + (y - 0.5) * c])));
      }
      return out;
    },
    dots: [{ keys: ['twig', 'place'], at: p => { const d = p.twig * twigRoom(p); return [0.5 + d, 0.5 - 0.445 * p.place - d]; }, drag: (p, u, v) => { const place = clamp((1 - v - u) / 0.445, 0.25, 0.75); return { twig: clamp((u - 0.5) / twigRoom({ place, thick: p.thick }), 0.2, 1), place }; } }],
  };
  K.shield = {
    sets: [{ key: 'peak', name: 'Peak', min: 0, max: 0.22, def: 0.12, unit: '%' }, { key: 'waist', name: 'Waist', min: 0.25, max: 0.46, def: 0.385, unit: '%' }],
    polys: p => [[[0.5, 0.03], [0.93, 0.03 + p.peak], [0.5 + p.waist, 0.475, 1, -0.045, 0.15], [0.5, 0.97], [0.5 - p.waist, 0.475, 1, -0.045, -0.15], [0.07, 0.03 + p.peak]]],
    dots: [
      { keys: ['peak'], at: p => [0.93, 0.03 + p.peak], drag: (p, u, v) => ({ peak: clamp(v - 0.03, 0, 0.22) }) },
      { keys: ['waist'], at: p => [0.5 + p.waist, 0.475], drag: (p, u) => ({ waist: clamp(u - 0.5, 0.25, 0.46) }) },
    ],
  };
  K.droplet = {
    sets: [{ key: 'full', name: 'Fullness', min: 0.16, max: 0.48, def: 0.32, unit: '%' }, { key: 'belly', name: 'Belly', min: 0.42, max: 0.72, def: 0.62, unit: '%' }],
    polys: p => {
      const ry = Math.min(0.96 - p.belly, (p.belly - 0.02) * 0.72), o = [[0.5, 0.02]];
      for (let i = 0; i <= 6; i++) { const a = -Math.PI * 0.3 + i * Math.PI * 1.6 / 6; o.push([0.5 + p.full * Math.cos(a), p.belly + ry * Math.sin(a), 1]); }
      return [auto(o)];
    },
    dots: [{ keys: ['full', 'belly'], at: p => [0.5 + p.full, p.belly], drag: (p, u, v) => ({ full: clamp(u - 0.5, 0.16, 0.48), belly: clamp(v, 0.42, 0.72) }) }],
  };
  K.play = {
    sets: [{ key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => [round([[0.12, 0.06], [0.94, 0.5], [0.12, 0.94]], p.round * 0.16 * Math.min(b.w, b.h), b)],
    dots: [{ keys: ['round'], at: p => [0.17 + 0.18 * p.round, 0.13 + 0.17 * p.round], drag: (p, u, v) => ({ round: clamp(((u - 0.17) * 0.18 + (v - 0.13) * 0.17) / 0.0613, 0, 1) }) }],
  };
  K.spiral = {
    open: true,
    sets: [{ key: 'turns', name: 'Turns', min: 0.5, max: 6, def: 2.6 }, { key: 'inner', name: 'Inner size', min: 0, max: 0.7, def: 0.0833, unit: '%' }],
    polys: p => {
      const n = Math.max(8, Math.round(p.turns * 10)), r0 = 0.48 * p.inner, o = [];
      for (let i = 0; i <= n; i++) { const f = i / n, a = f * p.turns * Math.PI * 2, r = r0 + f * (0.48 - r0); o.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a), 1]); }
      return [auto(o, true)];
    },
    dots: [
      { keys: ['turns'], at: p => [0.5 + 0.48 * Math.cos(p.turns * Math.PI * 2), 0.5 + 0.48 * Math.sin(p.turns * Math.PI * 2)], drag: (p, u, v) => { let f = Math.atan2(v - 0.5, u - 0.5) / (Math.PI * 2); if (f < 0) f += 1; return { turns: clamp(Math.round(p.turns - f) + f, 0.5, 6) }; } },
      { keys: ['inner'], at: p => [0.5 + 0.48 * p.inner, 0.5], drag: (p, u) => ({ inner: clamp((u - 0.5) / 0.48, 0, 0.7) }) },
    ],
  };
  K.sparkle = {
    sets: [{ key: 'points', name: 'Points', min: 3, max: 12, def: 4, step: 1 }, { key: 'inner', name: 'Inner size', min: 0.05, max: 0.7, def: 0.2708, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: p => {
      const n = p.points, R = 0.48, ri = R * p.inner, th = Math.PI / n, dT = Math.max(0, R - ri / Math.cos(th));
      const hT = p.round * 2 / 3 * dT, hV = dT > 0 ? p.round * 2 / 3 * ri * Math.tan(th) : 0, o = [];
      for (let i = 0; i < n * 2; i++) {
        const a = i * th, s = Math.sin(a), c = Math.cos(a);
        if (i % 2 === 0) { const x = 0.5 + R * s, y = 0.5 - R * c; o.push(hT > 1e-5 ? [x, y, 1, -s * hT, c * hT, -s * hT, c * hT] : [x, y]); }
        else { const x = 0.5 + ri * s, y = 0.5 - ri * c; o.push(hV > 1e-5 ? [x, y, 1, c * hV, s * hV] : [x, y]); }
      }
      return [o];
    },
    dots: [
      { keys: ['inner'], at: p => at(0.5, 0.5, 0.48 * p.inner, 0.48 * p.inner, 180 / p.points), drag: (p, u, v) => { const a = Math.PI / p.points; return { inner: clamp(((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a)) / 0.48, 0.05, 0.7) }; } },
      { keys: ['round'], at: p => [0.5, 0.1 + 0.14 * p.round], drag: (p, u, v) => ({ round: clamp((v - 0.1) / 0.14, 0, 1) }) },
    ],
  };
  K.bolt = {
    sets: [{ key: 'jogX', name: 'Jog across', min: 0.15, max: 0.65, def: 0.44, unit: '%' }, { key: 'jogY', name: 'Jog down', min: 0.35, max: 0.75, def: 0.56, unit: '%' }, { key: 'wide', name: 'Width', min: 0.1, max: 0.45, def: 0.3, unit: '%' }],
    polys: p => {
      const x = p.jogX, y = p.jogY, lx = Math.min(0.5 - p.wide, x - 0.04), rx = Math.max(0.5 + p.wide, x + 0.15);
      return [[[0.62, 0.02], [x + 0.11, y - 0.14], [rx, y - 0.14], [0.36, 0.98], [x, y], [lx, y]]];
    },
    dots: [
      { keys: ['jogX', 'jogY'], at: p => [p.jogX, p.jogY], drag: (p, u, v) => ({ jogX: clamp(u, 0.15, 0.65), jogY: clamp(v, 0.35, 0.75) }) },
      { keys: ['wide'], at: p => [0.5 - p.wide, p.jogY], drag: (p, u) => ({ wide: clamp(0.5 - u, 0.1, 0.45) }) },
    ],
  };
  K.house = {
    sets: [{ key: 'roof', name: 'Roof', min: 0.25, max: 0.62, def: 0.44, unit: '%' }, { key: 'doorW', name: 'Door width', min: 0, max: 0.56, def: 0.2, unit: '%' }, { key: 'doorH', name: 'Door height', min: 0, max: 0.44, def: 0.3, unit: '%' }],
    polys: p => {
      const r = p.roof, dw = p.doorW / 2, dy = Math.max(r + 0.02, 0.96 - p.doorH);
      const door = dw > 0.001 && p.doorH > 0.001 ? [[0.5 + dw, 0.96], [0.5 + dw, dy], [0.5 - dw, dy], [0.5 - dw, 0.96]] : [];
      return [[[0.5, 0.04], [0.96, r], [0.86, r], [0.86, 0.96], ...door, [0.14, 0.96], [0.14, r], [0.04, r]]];
    },
    dots: [
      { keys: ['roof'], at: p => [0.86, p.roof], drag: (p, u, v) => ({ roof: clamp(v, 0.25, 0.62) }) },
      { keys: ['doorW', 'doorH'], at: p => [0.5 + p.doorW / 2, 0.96 - Math.min(p.doorH, 0.94 - p.roof)], drag: (p, u, v) => ({ doorW: clamp((u - 0.5) * 2, 0, 0.56), doorH: clamp(0.96 - v, 0, Math.min(0.44, 0.94 - p.roof)) }) },
    ],
  };
  K.bookmark = {
    sets: [{ key: 'notch', name: 'Notch', min: 0, max: 0.6, def: 0.24, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => { const R = p.round * 0.22 * Math.min(b.w, b.h); return [round([[0.22, 0.02], [0.78, 0.02], [0.78, 0.96], [0.5, 0.96 - p.notch], [0.22, 0.96]], [R, R, 0, 0, 0], b)]; },
    dots: [
      { keys: ['notch'], at: p => [0.5, 0.96 - p.notch], drag: (p, u, v) => ({ notch: clamp(0.96 - v, 0, 0.6) }) },
      { keys: ['round'], at: p => [0.28 + 0.22 * p.round, 0.08 + 0.22 * p.round], drag: (p, u, v) => ({ round: clamp((u - 0.28 + v - 0.08) / 0.44, 0, 1) }) },
    ],
  };
  K.banner = {
    sets: [{ key: 'notch', name: 'Notch', min: 0, max: 0.35, def: 0.12, unit: '%' }, { key: 'wave', name: 'Wave', min: -0.2, max: 0.2, def: 0, unit: '%' }],
    polys: p => {
      const w = p.wave, n = p.notch, s = -2 / 3 * w, yc = 0.5 - w * (1 - Math.pow((0.48 - n) / 0.48, 2));
      return [[[0.02, 0.24, 1, 0.16, s, 0, 0], [0.5, 0.24 - w, 1, 0.16, 0], [0.98, 0.24, 1, 0, 0, -0.16, s], [0.98 - n, yc], [0.98, 0.76, 1, -0.16, s, 0, 0], [0.5, 0.76 - w, 1, -0.16, 0], [0.02, 0.76, 1, 0, 0, 0.16, s], [0.02 + n, yc]]];
    },
    dots: [
      { keys: ['notch'], at: p => [0.98 - p.notch, 0.5 - p.wave * (1 - Math.pow((0.48 - p.notch) / 0.48, 2))], drag: (p, u) => ({ notch: clamp(0.98 - u, 0, 0.35) }) },
      { keys: ['wave'], at: p => [0.5, 0.24 - p.wave], drag: (p, u, v) => ({ wave: clamp(0.24 - v, -0.2, 0.2) }) },
    ],
  };
  K.diamond = {
    sets: [{ key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => [round([[0.5, 0.02], [0.92, 0.5], [0.5, 0.98], [0.08, 0.5]], p.round * 0.16 * Math.min(b.w, b.h), b)],
    dots: [{ keys: ['round'], at: p => [0.84 - 0.2 * p.round, 0.5], drag: (p, u) => ({ round: clamp((0.84 - u) / 0.2, 0, 1) }) }],
  };
  K.sun = {
    sets: [{ key: 'rays', name: 'Rays', min: 4, max: 24, def: 8, step: 1 }, { key: 'inner', name: 'Inner size', min: 0.15, max: 0.6, def: 0.5, unit: '%' }, { key: 'ray', name: 'Ray length', min: 0.1, max: 0.6, def: 0.3333, unit: '%' }],
    polys: p => {
      const rd = 0.48 * p.inner, rb = Math.max(rd + 0.025, 0.48 * (1 - p.ray)), hw = Math.min(0.06, rb * Math.sin(Math.PI / p.rays) * 0.72), disc = [];
      for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4; disc.push([0.5 + rd * Math.cos(a), 0.5 + rd * Math.sin(a), 1]); }
      const out = [auto(disc)], tri = [[0.5, 0.02], [0.5 + hw, 0.5 - rb], [0.5 - hw, 0.5 - rb]];
      for (let i = 0; i < p.rays; i++) {
        const a = i * Math.PI * 2 / p.rays, c = Math.cos(a), s = Math.sin(a);
        out.push(tri.map(([x, y]) => [0.5 + (x - 0.5) * c - (y - 0.5) * s, 0.5 + (x - 0.5) * s + (y - 0.5) * c]));
      }
      return out;
    },
    dots: [
      { keys: ['inner'], at: p => [0.5 + 0.48 * p.inner, 0.5], drag: (p, u) => ({ inner: clamp((u - 0.5) / 0.48, 0.15, 0.6) }) },
      { keys: ['ray'], at: p => at(0.5, 0.5, 0.48 * (1 - p.ray), 0.48 * (1 - p.ray), 360 / p.rays), drag: (p, u, v) => { const a = 2 * Math.PI / p.rays; return { ray: clamp(1 - ((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a)) / 0.48, 0.1, 0.6) }; } },
    ],
  };
  K.rocket = {
    sets: [{ key: 'flame', name: 'Flame', min: 0, max: 0.26, def: 0.2, unit: '%' }],
    polys: p => {
      const o = [auto([[0.5, 0.02, 1], [0.635, 0.22, 1], [0.645, 0.45, 1], [0.62, 0.7], [0.38, 0.7], [0.355, 0.45, 1], [0.365, 0.22, 1]]), [[0.38, 0.6], [0.38, 0.82], [0.2, 0.94], [0.3, 0.66]], [[0.62, 0.6], [0.7, 0.66], [0.8, 0.94], [0.62, 0.82]]];
      if (p.flame > 0.001) o.push([[0.46, 0.74], [0.54, 0.74], [0.5, 0.74 + p.flame]]);
      return o;
    },
    dots: [{ keys: ['flame'], at: p => [0.5, 0.74 + p.flame], drag: (p, u, v) => ({ flame: clamp(v - 0.74, 0, 0.26) }) }],
  };
  K.squircle = {
    sets: [{ key: 'round', name: 'Roundness', min: 0, max: 1, def: 0.5, unit: '%' }],
    polys: p => {
      const e = p.round; if (e < 0.001) return [[[0, 0], [1, 0], [1, 1], [0, 1]]];
      const n = 44, q = [];
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / n; let c = Math.cos(a), s = Math.sin(a);
        if (Math.abs(c) < 1e-12) c = 0; if (Math.abs(s) < 1e-12) s = 0;
        q.push([0.5 + 0.5 * Math.sign(c) * Math.pow(Math.abs(c), e), 0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), e)]);
      }
      return [q.map((pt, i) => {
        const pr = q[(i + n - 1) % n], nx = q[(i + 1) % n], tx = nx[0] - pr[0], ty = nx[1] - pr[1], L = Math.hypot(tx, ty) || 1;
        const ho = Math.min(L / 6, Math.hypot(nx[0] - pt[0], nx[1] - pt[1]) / 3) / L, hi = Math.min(L / 6, Math.hypot(pt[0] - pr[0], pt[1] - pr[1]) / 3) / L;
        return [pt[0], pt[1], 1, tx * ho, ty * ho, -tx * hi, -ty * hi];
      })];
    },
    dots: [{ keys: ['round'], at: p => { const d = 0.5 * (1 - Math.pow(0.5, p.round / 2)); return [d, d]; }, drag: (p, u, v) => ({ round: clamp(2 * Math.log(clamp(1 - (u + v), 1e-6, 1)) / Math.log(0.5), 0, 1) }) }],
  };
  K.cross = {
    sets: [{ key: 'thick', name: 'Thickness', min: 0.06, max: 0.4, def: 0.2, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => {
      const a = p.thick / 2, e = 0.44, k = Math.SQRT1_2, R = p.round * 0.095 * Math.min(b.w, b.h);
      const o = [[-a, -e], [a, -e], [a, -a], [e, -a], [e, a], [a, a], [a, e], [-a, e], [-a, a], [-e, a], [-e, -a], [-a, -a]].map(([x, y]) => [0.5 + (x - y) * k, 0.5 + (x + y) * k]);
      return [round(o, o.map((_, i) => i % 3 === 2 ? 0 : R), b)];
    },
    dots: [
      { keys: ['thick'], at: p => [0.5, 0.5 - p.thick * Math.SQRT1_2], drag: (p, u, v) => ({ thick: clamp((0.5 - v) * Math.SQRT2, 0.06, 0.4) }) },
      { keys: ['round'], at: p => { const r = (0.37 - 0.14 * p.round) * Math.SQRT1_2; return [0.5 + r, 0.5 - r]; }, drag: (p, u, v) => ({ round: clamp((0.37 - (u - v) * Math.SQRT1_2) / 0.14, 0, 1) }) },
    ],
  };
  K.gear = {
    sets: [{ key: 'teeth', name: 'Teeth', min: 4, max: 24, def: 8, step: 1 }, { key: 'inner', name: 'Inner size', min: 0.5, max: 0.92, def: 0.775, unit: '%' }, { key: 'hole', name: 'Hole', min: 0, max: 0.65, def: 0.3229, unit: '%' }],
    polys: p => {
      const n = p.teeth, ro = 0.48, ri = ro * p.inner, rh = Math.min(ro * p.hole, ri - 0.03), o = [];
      for (let i = 0; i < n; i++) {
        const a0 = i * Math.PI * 2 / n, w = Math.PI * 2 / n;
        [[ri, 0], [ro, 0.17], [ro, 0.43], [ri, 0.6]].forEach(([r, f]) => { const a = a0 + w * f; o.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]); });
      }
      return rh > 0.001 ? [o, hole(oval(0.5, 0.5, rh, rh))] : [o];
    },
    dots: [
      { keys: ['inner'], at: p => { const a = -2 * Math.PI / p.teeth; return [0.5 + 0.48 * p.inner * Math.cos(a), 0.5 + 0.48 * p.inner * Math.sin(a)]; }, drag: (p, u, v) => { const a = -2 * Math.PI / p.teeth; return { inner: clamp(((u - 0.5) * Math.cos(a) + (v - 0.5) * Math.sin(a)) / 0.48, 0.5, 0.92) }; } },
      { keys: ['hole'], at: p => [0.5 + 0.48 * p.hole, 0.5], drag: (p, u) => ({ hole: clamp((u - 0.5) / 0.48, 0, 0.65) }) },
    ],
  };
  K.eye = {
    sets: [{ key: 'open', name: 'Openness', min: 0, max: 1, def: 1, unit: '%' }, { key: 'lookX', name: 'Look across', min: -0.22, max: 0.22, def: 0, unit: '%' }, { key: 'lookY', name: 'Look down', min: -0.16, max: 0.16, def: 0, unit: '%' }, { key: 'pupil', name: 'Pupil', min: 0.04, max: 0.26, def: 0.188, unit: '%' }],
    polys: p => {
      const H = 0.015 + 0.455 * p.open, cx = 0.5 + p.lookX, cy = 0.5 + p.lookY;
      const lids = [[0.0864, 0.5], [0.5, 0.5 - H, 1, 0.3102, 0], [0.9136, 0.5], [0.5, 0.5 + H, 1, -0.3102, 0]];
      const lid = x => {
        const u = Math.abs(x - 0.5) / 0.4136; if (u >= 1) return 0;
        let lo = 0, hi = 1;
        for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (m * (2.25 - m * (1.5 - 0.25 * m)) < u) lo = m; else hi = m; }
        const t = (lo + hi) / 2; return H * (1 - t * t * (3 - 2 * t));
      };
      const clip = (rx, ry, mg) => {
        let fit = cx - rx >= 0.0964 && cx + rx <= 0.9036;
        for (let i = 0; fit && i < 24; i++) { const a = i * Math.PI / 12; if (Math.abs(cy + ry * Math.sin(a) - 0.5) > lid(cx + rx * Math.cos(a)) - mg - 0.002) fit = false; }
        if (fit) return oval(cx, cy, rx, ry);
        const span = x => {
          const lh = lid(x) - mg, q = (x - cx) / rx; if (lh <= 0 || Math.abs(q) >= 1) return null;
          const hy = ry * Math.sqrt(1 - q * q), t = Math.max(cy - hy, 0.5 - lh), b = Math.min(cy + hy, 0.5 + lh);
          return b > t ? [t, b] : null;
        };
        const a0 = Math.max(0.087, cx - rx), a1 = Math.min(0.913, cx + rx);
        let bx = (a0 + a1) / 2, bg = 0;
        for (let i = 1; i < 32; i++) { const x = a0 + (a1 - a0) * i / 32, s = span(x); if (s && s[1] - s[0] > bg) { bg = s[1] - s[0]; bx = x; } }
        if (bg < 0.008) return null;
        let l0 = a0, l1 = bx, r0 = bx, r1 = a1;
        for (let i = 0; i < 14; i++) { const ml = (l0 + l1) / 2, mr = (r0 + r1) / 2; if (span(ml)) l1 = ml; else l0 = ml; if (span(mr)) r0 = mr; else r1 = mr; }
        if (r0 - l1 < 0.008) return null;
        const m = 14, top = [], bot = [];
        for (let i = 0; i <= m; i++) {
          const x = i === 0 ? l1 : i === m ? r0 : (l1 + r0) / 2 - (r0 - l1) / 2 * Math.cos(i * Math.PI / m), s = span(x);
          if (!s) continue;
          if (i === 0 || i === m) top.push([x, (s[0] + s[1]) / 2]); else { top.push([x, s[0]]); bot.push([x, s[1]]); }
        }
        const res = top.concat(bot.reverse()); return res.length >= 3 ? res : null;
      };
      const out = [lids], iris = clip(0.188, 0.3133, 0.015), pup = iris && clip(0.6 * p.pupil, p.pupil, 0.023);
      if (iris) out.push(hole(iris));
      if (pup) out.push(pup);
      return out;
    },
    dots: [
      { keys: ['open'], at: p => [0.823125, 0.4925 - 0.2275 * p.open], drag: (p, u, v) => ({ open: clamp((0.4925 - v) / 0.2275, 0, 1) }) },
      { keys: ['lookX', 'lookY'], free: true, at: p => [0.5 + p.lookX, 0.5 + p.lookY], drag: (p, u, v) => ({ lookX: clamp(u - 0.5, -0.22, 0.22), lookY: clamp(v - 0.5, -0.16, 0.16) }) },
    ],
  };
  K.starburst = {
    sets: [{ key: 'points', name: 'Points', min: 5, max: 36, def: 12, step: 1 }, { key: 'inner', name: 'Inner size', min: 0.15, max: 0.9, def: 0.5521, unit: '%' }, { key: 'round', name: 'Roundness', min: 0, max: 1, def: 0, unit: '%' }],
    polys: (p, b) => { const o = []; for (let i = 0; i < p.points * 2; i++) { const r = i % 2 ? 0.48 * p.inner : 0.48; o.push(at(0.5, 0.5, r, r, i * 180 / p.points)); } return [round(o, p.round * 0.08 * Math.min(b.w, b.h), b)]; },
    dots: [
      { keys: ['inner'], at: p => at(0.5, 0.5, 0.48 * p.inner, 0.48 * p.inner, 180 / p.points), drag: (p, u, v) => { const a = Math.PI / p.points; return { inner: clamp(((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a)) / 0.48, 0.15, 0.9) }; } },
      { keys: ['round'], at: p => at(0.5, 0.5, 0.41 - 0.14 * p.round, 0.41 - 0.14 * p.round, 360 / p.points), drag: (p, u, v) => { const a = 2 * Math.PI / p.points; return { round: clamp((0.41 - ((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a))) / 0.14, 0, 1) }; } },
    ],
  };
  const ONE = { w: 1, h: 1 }, outOf = p => p[2] !== 1 ? [0, 0] : [p[3], p[4]], into = p => p[2] !== 1 ? [0, 0] : p.length >= 7 ? [p[5], p[6]] : [-p[3], -p[4]], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
  const fit = (parts, A) => parts.map(q => q.map(p => { const o = p.slice(); o[0] /= A; if (p[2] === 1) { o[3] /= A; if (p.length >= 7) o[5] /= A; } return o; }));
  function chain() {
    const o = []; for (const q of arguments) for (const p of q) { const z = o[o.length - 1]; if (z && same(z, p)) { const a = outOf(p), b = into(z); o[o.length - 1] = [p[0], p[1], 1, a[0], a[1], b[0], b[1]]; } else o.push(p.slice()); }
    const a = o[0], z = o[o.length - 1]; if (o.length > 2 && same(a, z)) { const h = outOf(a), i = into(z); o[0] = [a[0], a[1], 1, h[0], h[1], i[0], i[1]]; o.pop(); } return o;
  }
  const curve = (x0, y0, x1, y1, x2, y2, x3, y3) => [[x0, y0, 1, x1 - x0, y1 - y0, 0, 0], [x3, y3, 1, 0, 0, x2 - x3, y2 - y3]];
  const move = (pts, dx, dy, k) => pts.map(p => { const s = k == null ? 1 : k, q = p.slice(); q[0] = p[0] * s + dx; q[1] = p[1] * s + dy; if (p[2] === 1) for (let i = 3; i < p.length; i++) q[i] = p[i] * s; return q; });
  const upside = pts => pts.map(p => { const q = p.slice(); q[1] = -p[1]; if (p[2] === 1) for (let i = 4; i < p.length; i += 2) q[i] = -p[i]; return q; });
  const twin = (pts, cx) => chain(pts, flip(pts, cx));
  const box = (x, y, w, h, r) => round([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r, ONE);
  const onCurve = (c, t) => { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, d = 3 * s * t * t, e = t * t * t; return [a * c[0] + b * c[2] + d * c[4] + e * c[6], a * c[1] + b * c[3] + d * c[5] + e * c[7]]; };
  const cutCurve = (c, t) => { const m = (a, b) => a + (b - a) * t, x = [c[0], c[2], c[4], c[6]], y = [c[1], c[3], c[5], c[7]], f = v => { const a = m(v[0], v[1]), b = m(v[1], v[2]), d = m(v[2], v[3]), e = m(a, b), g = m(b, d); return [v[0], a, e, m(e, g)]; }, X = f(x), Y = f(y); return [X[0], Y[0], X[1], Y[1], X[2], Y[2], X[3], Y[3]]; };
  function seek(p, key, lo, hi, place, u, v, b) {
    const far = q => { const a = place(Object.assign({}, p, { [key]: q }), b); return Math.hypot((a[0] - u) * b.w, (a[1] - v) * b.h); }; let best = lo, d = Infinity, s = (hi - lo) / 40;
    for (let i = 0; i <= 40; i++) { const q = lo + s * i, e = far(q); if (e < d) { d = e; best = q; } } for (let k = 0; k < 16; k++) { s /= 2; for (const q of [best - s, best + s]) if (q >= lo && q <= hi) { const e = far(q); if (e < d) { d = e; best = q; } } } return best;
  }
  const dot = (key, lo, hi, place, more) => Object.assign({ keys: [key], at: place, drag: (p, u, v, b) => ({ [key]: seek(p, key, lo, hi, place, u, v, b) }) }, more || {});
  const pct = (key, name, min, max, def) => ({ key, name, min, max, def, unit: '%' }), deg = (key, name, min, max, def) => ({ key, name, min, max, def, unit: '°' }), many = (key, name, min, max, def) => ({ key, name, min, max, def, step: 1 });
  function drop(px, py, cx, cy, r, hollow) {
    const D = Math.hypot(cx - px, cy - py), a = Math.asin(Math.min(0.995, r / D)) * (1 - hollow), l = Math.sqrt(Math.max(1e-6, D * D - r * r)) * 0.55, x = Math.sin(a) * l, side = curve(0, 0, x, Math.cos(a) * l, r, D - Math.sqrt(Math.max(0, 2 * r * (r - x) / 3)), r, D);
    return move(turn(chain(side, arc(0, D, r, r, 90, 270), flip(side, 0)), Math.atan2(-(cx - px), cy - py) / RAD, 0, 0, ONE), px, py);
  }
  function hands(cx, cy, a, la, z, lz, w) {
    let th = ((z - a) % 360 + 360) % 360; if (th > 180) { let q = a; a = z; z = q; q = la; la = lz; lz = q; th = 360 - th; }
    const A = at(cx, cy, la, la, a), B = at(cx, cy, lz, lz, z), e = th < 0.5 ? 99 : w / Math.sin(th / 2 * RAD), bar = (q, d) => chain(arc(q[0], q[1], w, w, d - 90, d + 90), arc(cx, cy, w, w, d + 90, d + 270)); if (e > Math.min(la, lz) - w * 0.1) return [bar(A, a), bar(B, z)];
    return [chain(arc(A[0], A[1], w, w, a - 90, a + 90), [at(cx, cy, e, e, a + th / 2)], arc(B[0], B[1], w, w, a + th - 90, a + th + 90), th < 179.5 ? arc(cx, cy, w, w, a + th + 90, a + 270) : [])];
  }
  function meet(ax, ay, ar, bx, by, br) { const d = Math.hypot(bx - ax, by - ay), k = (d * d + ar * ar - br * br) / (2 * d), h = Math.sqrt(Math.max(0, ar * ar - k * k)), ux = (bx - ax) / d, uy = (by - ay) / d, p = [ax + ux * k + uy * h, ay + uy * k - ux * h], q = [ax + ux * k - uy * h, ay + uy * k + ux * h], t = p[1] < q[1] ? p : q; return { p: t, a: angle(t[0], t[1], ax, ay, 1, 1), b: angle(t[0], t[1], bx, by, 1, 1) }; }
  const leaf = (x, y, way, len) => move(turn([[0, 0, 1, -len * 0.3, -len * 0.3, len * 0.3, -len * 0.3], [0, -len, 1, len * 0.22, len * 0.42, -len * 0.22, len * 0.42]], way, 0, 0, ONE), x, y);

  K.moon = { fresh: true, sets: [pct('thick', 'Thickness', 0.08, 0.95, 0.34), deg('horn', 'Tips', 60, 160, 124)],
    polys: p => {
      const R = 0.48, m = R - 2 * R * p.thick, tx = R * Math.cos(p.horn * RAD), ty = R * Math.sin(p.horn * RAD), out = arc(0.5, 0.5, R, R, 90 - p.horn, 90 + p.horn), k = tx - m; if (Math.abs(k) < 2e-3) return [out];
      const c = (R * R - m * m) / (2 * k), r = Math.abs(m - c), a = angle(tx, ty, c, 0, 1, 1); return [chain(out, arc(0.5 + c, 0.5, r, r, a, c < m ? 180 - a : 540 - a))];
    },
    dots: [{ keys: ['thick'], at: p => [0.5 + 0.48 - 0.96 * p.thick, 0.5], drag: (p, u) => ({ thick: clamp((0.98 - u) / 0.96, 0.08, 0.95) }) }, dot('horn', 60, 160, p => at(0.5, 0.5, 0.48, 0.48, 90 - p.horn))] };
  K.droplet = { fresh: true, sets: [pct('wide', 'Width', 0.16, 0.46, 0.32), pct('tip', 'Tip', -0.4, 0.4, 0), pct('hollow', 'Curve', 0, 1, 0.35)],
    polys: p => [drop(0.5 + p.tip, 0.02, 0.5, 0.98 - p.wide, p.wide, p.hollow)], dots: [dot('wide', 0.16, 0.46, p => [0.5 + p.wide, 0.98 - p.wide]), { keys: ['tip'], at: p => [0.5 + p.tip, 0.02], drag: (p, u) => ({ tip: clamp(u - 0.5, -0.4, 0.4) }) }] };
  { const flank = p => [0.98, 0.31, 0.98, 0.44 + 0.2 * p.full, 0.6 + 0.16 * p.full, 0.87 - 0.13 * p.full, 0.5, 0.975];
    K.heart = { fresh: true, sets: [pct('cleft', 'Cleft', 0.07, 0.45, 0.2), pct('full', 'Fullness', 0, 1, 0.5)],
      polys: p => { const c = p.cleft; return [twin(chain(curve(0.5, c, 0.525, c - (c - 0.035) * 0.62, 0.6, 0.035, 0.735, 0.035), curve(0.735, 0.035, 0.87, 0.035, 0.98, 0.158, 0.98, 0.31), curve.apply(null, flank(p))), 0.5)]; },
      dots: [{ keys: ['cleft'], at: p => [0.5, p.cleft], drag: (p, u, v) => ({ cleft: clamp(v, 0.07, 0.45) }) }] }; }
  { const flank = p => [0.93, 0.03 + p.peak, 0.93, 0.19 + p.peak + 0.42 * p.belly, 0.6 + 0.25 * p.belly, 0.86 - 0.02 * p.belly, 0.5, 0.98];
    K.shield = { fresh: true, sets: [pct('peak', 'Top', 0, 0.25, 0.1), pct('belly', 'Fullness', 0, 1, 0.5)],
      polys: p => [twin(chain([[0.5, 0.03]], curve.apply(null, flank(p))), 0.5)], dots: [{ keys: ['peak'], at: p => [0.93, 0.03 + p.peak], drag: (p, u, v) => ({ peak: clamp(v - 0.03, 0, 0.25) }) }, dot('belly', 0, 1, p => onCurve(flank(p), 0.6))] }; }
  { const base = p => 0.5 - p.ray * (0.46 - p.inner);
    K.sun = { fresh: true, sets: [many('rays', 'Rays', 4, 24, 8), pct('inner', 'Middle', 0.08, 0.32, 0.23), pct('ray', 'Ray length', 0.2, 1, 0.78)],
      polys: p => { const o = [oval(0.5, 0.5, p.inner, p.inner)], rb = base(p), w = Math.min(0.075, Math.PI * rb / p.rays * 0.66); for (let i = 0; i < p.rays; i++) o.push(turn(round([[0.5, 0], [0.5 + w, 0.5 - rb], [0.5 - w, 0.5 - rb]], [0.012, 0.012, 0.012], ONE), 360 / p.rays * i, 0.5, 0.5, ONE)); return o; },
      dots: [{ keys: ['inner'], at: p => [0.5 + p.inner, 0.5], drag: (p, u) => ({ inner: clamp(u - 0.5, 0.08, 0.32) }) }, dot('ray', 0.2, 1, p => at(0.5, 0.5, base(p), base(p), 360 / p.rays), { free: true })] }; }
  K.gear = { fresh: true, sets: [many('teeth', 'Teeth', 5, 24, 8), pct('inner', 'Tooth depth', 0.5, 0.92, 0.75), pct('hole', 'Hole', 0, 0.62, 0.36)],
    polys: p => { const n = p.teeth, st = 360 / n, r = 0.5 * p.inner, q = []; for (let i = 0; i < n; i++) q.push(arc(0.5, 0.5, 0.5, 0.5, (i - 0.2) * st, (i + 0.2) * st), arc(0.5, 0.5, r, r, (i + 0.33) * st, (i + 0.67) * st)); const o = [chain.apply(null, q)], h = Math.min(0.5 * p.hole, r - 0.03); if (h > 0.01) o.push(hole(oval(0.5, 0.5, h, h))); return o; },
    dots: [{ keys: ['inner'], at: p => at(0.5, 0.5, 0.5 * p.inner, 0.5 * p.inner, 180 / p.teeth), drag: (p, u, v) => { const a = Math.PI / p.teeth; return { inner: clamp(2 * ((u - 0.5) * Math.sin(a) - (v - 0.5) * Math.cos(a)), 0.5, 0.92) }; } }, { keys: ['hole'], at: p => [0.5 + 0.5 * Math.min(p.hole, p.inner - 0.06), 0.5], drag: (p, u) => ({ hole: clamp(2 * (u - 0.5), 0, Math.min(0.62, p.inner - 0.06)) }) }] };
  K.rocket = { fresh: true, sets: [pct('flame', 'Flame', 0, 0.16, 0.12), pct('win', 'Window', 0, 0.1, 0.062)],
    polys: p => {
      const low = [0.665, 0.4, 0.665, 0.54, 0.645, 0.68, 0.61, 0.79], a = cutCurve(low, 0.34), o = [twin(chain(curve(0.5, 0.02, 0.6, 0.1, 0.665, 0.25, 0.665, 0.4), curve.apply(null, a), curve(a[6], a[7], 0.74, 0.61, 0.815, 0.7, 0.815, 0.83), [[0.815, 0.945]], curve(0.815, 0.945, 0.765, 0.86, 0.7, 0.805, 0.61, 0.79)), 0.5)];
      if (p.win > 0.005) o.push(hole(oval(0.5, 0.35, p.win, p.win))); if (p.flame > 0.01) o.push(chain(curve(0.565, 0.825, 0.565, 0.825 + p.flame * 0.45, 0.525, 0.825 + p.flame * 0.7, 0.5, 0.825 + p.flame), curve(0.5, 0.825 + p.flame, 0.475, 0.825 + p.flame * 0.7, 0.435, 0.825 + p.flame * 0.45, 0.435, 0.825))); return o;
    }, dots: [{ keys: ['flame'], at: p => [0.5, 0.825 + p.flame], drag: (p, u, v) => ({ flame: clamp(v - 0.825, 0, 0.16) }), free: true }] };
  { const A0 = 120, end = p => A0 + 360 * p.turns;
    K.spiral = { fresh: true, open: true, sets: [{ key: 'turns', name: 'Turns', min: 0.5, max: 7, def: 2.5, step: 0.1 }, pct('inner', 'Middle', 0, 0.7, 0.06)],
      polys: p => { const r0 = 0.48 * p.inner, T = 360 * p.turns, n = Math.max(3, Math.ceil(T / 40)), g = (0.48 - r0) / (T * RAD), o = []; for (let i = 0; i <= n; i++) { const a = (A0 + T * i / n) * RAD, r = r0 + (0.48 - r0) * i / n, s = Math.sin(a), c = Math.cos(a), k = T / n * RAD / 3; o.push([0.5 + r * s, 0.5 - r * c, 1, (g * s + r * c) * k, (r * s - g * c) * k]); } return [o]; },
      dots: [{ keys: ['turns'], at: p => at(0.5, 0.5, 0.48, 0.48, end(p)), drag: (p, u, v) => { const d = ((angle(u, v, 0.5, 0.5, 1, 1) - end(p)) % 360 + 540) % 360 - 180; return { turns: clamp(p.turns + d / 360, 0.5, 7) }; } }, dot('inner', 0, 0.7, p => at(0.5, 0.5, 0.48 * p.inner, 0.48 * p.inner, A0))] }; }
  const foot = (p, b) => { const r = Math.min(p.round * 0.5 * Math.min(b.w, 0.76 * b.h), 0.42 * b.w), rx = Math.max(1e-4, r / b.w), w = Math.min(0.085, 0.5 - rx); return { rx, ry: Math.max(1e-4, r / b.h), w, lo: rx + w, c: rx + w + p.root * (1 - 2 * (rx + w)) }; };
  K.speech = { fresh: true, sets: [pct('tipX', 'Tail tip', 0, 1, 0.16), pct('tipY', 'Tail length', 0.76, 1, 1), pct('root', 'Tail place', 0, 1, 0.13), pct('round', 'Roundness', 0, 1, 0.45)],
    polys: (p, b) => {
      const yb = 0.76, { rx, ry, w, c } = foot(p, b), tail = p.tipY < yb + 0.015 ? [] : round([[c + w, yb], [p.tipX, p.tipY], [c - w, yb]], [0, Math.min(b.w, b.h) * 0.004, 0], b);
      return [chain(arc(rx, ry, rx, ry, 270, 360), arc(1 - rx, ry, rx, ry, 0, 90), arc(1 - rx, yb - ry, rx, ry, 90, 180), tail, arc(rx, yb - ry, rx, ry, 180, 270))];
    },
    dots: [{ keys: ['tipX', 'tipY'], at: p => [p.tipX, p.tipY], drag: (p, u, v) => ({ tipX: clamp(u, 0, 1), tipY: clamp(v, 0.76, 1) }), free: true }, { keys: ['root'], at: (p, b) => [foot(p, b).c, 0.7], drag: (p, u, v, b) => { const lo = foot(p, b).lo; return { root: lo < 0.49 ? clamp((u - lo) / (1 - 2 * lo), 0, 1) : p.root }; }, free: true }, { keys: ['round'], at: p => [0.9 - 0.18 * p.round, 0.1 + 0.15 * p.round], drag: (p, u) => ({ round: clamp((0.9 - u) / 0.18, 0, 1) }), free: true }] };
  { const D = 0.17, m = D + 0.01, k = 0.81, r = 0.1 * k, c = 0.11 * k, f = 0.035 * k, xf = Math.sqrt((r + f) * (r + f) - (c - f) * (c - f)), ae = Math.atan2(xf, c - f) / RAD, one = chain(arc(-xf, -f, f, f, 180, ae), arc(0, -c, r, r, 180 + ae, 540 - ae), arc(xf, -f, f, f, 360 - ae, 180));
    const side = (s, x, y, d) => Math.abs(s) < 0.06 ? [] : move(turn(move(s > 0 ? one : upside(one), 0, 0, Math.abs(s)), d, 0, 0, ONE), x, y), q = 0.03, tab = (key, name, def) => ({ key, name, min: -1, max: 1, def });
    K.puzzle = { fresh: true, sets: [tab('top', 'Top', 1), tab('right', 'Right', -1), tab('bottom', 'Bottom', 1), tab('left', 'Left', -1)],
      polys: p => [chain(arc(m + q, m + q, q, q, 270, 360), side(p.top, 0.5, m, 0), arc(1 - m - q, m + q, q, q, 0, 90), side(p.right, 1 - m, 0.5, 90), arc(1 - m - q, 1 - m - q, q, q, 90, 180), side(p.bottom, 0.5, 1 - m, 180), arc(m + q, 1 - m - q, q, q, 180, 270), side(p.left, m, 0.5, 270))],
      dots: [{ keys: ['top'], at: p => [0.5, m - D * p.top], drag: (p, u, v) => ({ top: clamp((m - v) / D, -1, 1) }) }, { keys: ['right'], at: p => [1 - m + D * p.right, 0.5], drag: (p, u) => ({ right: clamp((u - 1 + m) / D, -1, 1) }) }, { keys: ['bottom'], at: p => [0.5, 1 - m + D * p.bottom], drag: (p, u, v) => ({ bottom: clamp((v - 1 + m) / D, -1, 1) }) }, { keys: ['left'], at: p => [m - D * p.left, 0.5], drag: (p, u) => ({ left: clamp((m - u) / D, -1, 1) }) }] }; }
  K.pushpin = { fresh: true, sets: [pct('head', 'Head', 0.13, 0.28, 0.2), pct('needle', 'Needle', 0.08, 0.38, 0.38)],
    polys: p => { const h = 0.5 + p.head; return [twin(chain([[0.5, 0.02]], round([[0.5, 0.02], [h, 0.02], [h, 0.125], [0.612, 0.125]], [0, 0.04, h > 0.65 ? 0.04 : 0.008, 0], ONE).slice(1, -1), curve(0.612, 0.125, 0.578, 0.21, 0.578, 0.34, 0.632, 0.43), curve(0.632, 0.43, 0.69, 0.47, 0.78, 0.49, 0.78, 0.565), arc(0.745, 0.565, 0.035, 0.035, 90, 180), [[0.526, 0.6], [0.5, 0.6 + p.needle]]), 0.5)]; },
    dots: [{ keys: ['head'], at: p => [0.5 + p.head, 0.0725], drag: (p, u) => ({ head: clamp(u - 0.5, 0.13, 0.28) }) }, { keys: ['needle'], at: p => [0.5, 0.6 + p.needle], drag: (p, u, v) => ({ needle: clamp(v - 0.6, 0.08, 0.38) }) }] };
  { const X = 0.95, H = 0.47, Y = 0.09, x0 = 0.14, top = p => { const a = p.wave * 0.26; return [x0, Y, x0 + 0.3, Y - a, X - 0.3, Y + a, X, Y]; };
    K.flag = { fresh: true, sets: [pct('wave', 'Wave', -1, 1, 0.6), pct('notch', 'Notch', 0, 0.4, 0.17)],
      polys: p => { const t = top(p), w = 0.034; return [chain(arc(x0 - w, 0.02 + w, w, w, 270, 450), [[x0, Y]], curve.apply(null, t), p.notch > 0.004 ? [[X - p.notch, Y + H / 2]] : [], curve(X, Y + H, t[4], t[5] + H, t[2], t[3] + H, x0, Y + H), arc(x0 - w, 0.98 - w, w, w, 90, 270))]; },
      dots: [dot('wave', -1, 1, p => onCurve(top(p), 0.24)), { keys: ['notch'], at: p => [X - p.notch, Y + H / 2], drag: (p, u) => ({ notch: clamp(X - u, 0, 0.4) }) }] }; }
  { const L = [[0.33, 0.575], [0.025, 0.44]], R = [[0.4, 0.61], [0.6, 0.95]], to = (q, w) => [q[0][0] + (q[1][0] - q[0][0]) * w, q[0][1] + (q[1][1] - q[0][1]) * w];
    K.paperplane = { fresh: true, sets: [pct('wings', 'Wings', 0.3, 1, 1)],
      polys: p => [round([[0.975, 0.03], L[0], to(L, p.wings)], [0.004, 0.012, 0.018], ONE), round([[0.975, 0.03], to(R, p.wings), R[0]], [0.004, 0.018, 0.012], ONE), round([[0.335, 0.655], [0.45, 0.775], [0.34, 0.9]], [0.012, 0.012, 0.018], ONE)],
      dots: [dot('wings', 0.3, 1, p => to(L, p.wings - 0.08))] }; }
  { const geo = p => { const F = (4 + 136 * p.bend) * RAD, R = 0.42 / Math.sin(F / 2), s = R * (1 - Math.cos(F / 2)); return { F: F / RAD, R, s, x: 0.5 - s / 2 }; };
    K.laurel = { fresh: true, sets: [many('leaves', 'Leaves', 3, 9, 6), pct('bend', 'Bend', 0, 1, 0.45), pct('size', 'Leaf size', 0.6, 1.2, 1)],
      polys: p => { const g = geo(p), cx = g.x + g.R, cy = 0.56, w = 0.011, a0 = 270 - g.F / 2, a1 = 270 + g.F / 2, o = [chain(arc(cx, cy, g.R + w, g.R + w, a0, a1), arc(cx, cy, g.R - w, g.R - w, a1, a0))], n = p.leaves; const top = Math.min(0.115, 0.84 / n * 1.2 * p.size); for (let i = 0; i < n; i++) { const f = (i + 0.5) / (n + 0.2), a = a0 + (a1 - a0) * f, L = Math.min(0.24, 0.84 / n * 1.55) * (1 - 0.3 * f) * p.size; for (const k of [-1, 1]) { const q = at(cx, cy, g.R - k * 0.006, g.R - k * 0.006, a); o.push(leaf(q[0], q[1], a + 90 + k * 36, L)); } } const z = at(cx, cy, g.R, g.R, a1 - 0.6); o.push(leaf(z[0], z[1], a1 + 90, top)); return o; },
      dots: [dot('bend', 0, 1, p => [geo(p).x, 0.56])] }; }
  const wreathR = p => 0.385 - 0.16 * Math.max(0, p.size - 1);
  K.wreath = { fresh: true, sets: [deg('gap', 'Opening', 6, 110, 26), many('leaves', 'Leaves', 4, 14, 8), pct('size', 'Leaf size', 0.6, 1.15, 1)],
    polys: p => { const R = wreathR(p), o = [], n = p.leaves, span = 172 - p.gap - 8, L = Math.min(0.19, span / n * RAD * R * 1.55) * p.size, one = []; for (let i = 0; i < n; i++) { const a = 172 - span * i / n, k = 1 - 0.2 * i / n; for (const s of [-1, 1]) { const q = at(0.5, 0.5, R + s * 0.006, R + s * 0.006, a); one.push(leaf(q[0], q[1], a - 90 + s * 30, L * k)); } } const e = at(0.5, 0.5, R, R, p.gap + 8); one.push(leaf(e[0], e[1], p.gap + 8 - 90, Math.min(L * 0.8, 0.12))); one.forEach(q => { o.push(q, flip(q, 0.5)); }); return o; },
    dots: [dot('gap', 6, 110, p => at(0.5, 0.5, wreathR(p), wreathR(p), p.gap), { free: true })] };
  { const h = 0.44, y = (p, x) => 0.5 - p.wave * 0.27 * Math.sin(2 * Math.PI * x), line = (p, dy, back) => { const o = []; for (let i = 0; i <= 8; i++) { const x = i / 8, s = -p.wave * 0.27 * 2 * Math.PI * Math.cos(2 * Math.PI * x) / 24; o.push([x, y(p, x) + dy, 1, i < 8 ? 1 / 24 : 0, i < 8 ? s : 0, i ? -1 / 24 : 0, i ? -s : 0]); } return back ? hole(o) : o; };
    K.ribbon = { fresh: true, sets: [pct('wave', 'Wave', -1, 1, 0.5), pct('notch', 'Notch', 0, 0.3, 0.1)], polys: p => [chain(line(p, -h / 2), p.notch > 0.004 ? [[1 - p.notch, y(p, 1 - p.notch)]] : [], line(p, h / 2, true), p.notch > 0.004 ? [[p.notch, y(p, p.notch)]] : [])],
      dots: [{ keys: ['wave'], at: p => [0.25, y(p, 0.25) - h / 2], drag: (p, u, v) => ({ wave: clamp((0.5 - h / 2 - v) / 0.27, -1, 1) }) }, dot('notch', 0, 0.3, p => [1 - p.notch, y(p, 1 - p.notch)])] }; }
  K.umbrella = { fresh: true, sets: [{ key: 'panels', name: 'Panels', min: 2, max: 8, def: 4, step: 2 }, pct('handle', 'Handle', 0.14, 0.36, 0.36)],
    polys: q => { const f = 0.016, a = Math.asin(f / 0.48) / RAD, t = 0.025, y = 0.5 + q.handle, n = q.panels / 2, h = 0.062 * Math.min(1, 5 / q.panels), s = (x, z) => arc((x + z) / 2, 0.5, (x - z) / 2, h, 90, -90), side = k => { const o = []; for (let i = 0; i < n; i++) { const j = k > 0 ? i : n - 1 - i, x = 0.98 - 0.48 / n * j, z = j === n - 1 ? 0.5 + t : 0.98 - 0.48 / n * (j + 1); o.push(k > 0 ? s(x, z) : s(1 - z, 1 - x)); } return o; };
      return [chain.apply(null, [arc(0.5, 0.5, 0.48, 0.42, 270, 360 - a), arc(0.5, 0.036, f, f, 270, 450), arc(0.5, 0.5, 0.48, 0.42, a, 90)].concat(side(1), [arc(0.415, y, 0.11, 0.11, 90, 270), arc(0.33, y, t, t, 270, 450), arc(0.415, y, 0.06, 0.06, 270, 90)], side(-1)))]; },
    dots: [{ keys: ['handle'], at: p => [0.415, 0.61 + p.handle], drag: (p, u, v) => ({ handle: clamp(v - 0.61, 0.14, 0.36) }) }] };
  { const R = 0.335, Q = 0.145, C = [0.36, 0.64], neck = R + 0.065, tip = p => at(Q, -neck, Q, Q, 270 + p.fuse), spun = pts => move(turn(pts, 45, 0, 0, ONE), C[0], C[1]), put = q => [C[0] + (q[0] - q[1]) * Math.SQRT1_2, C[1] + (q[0] + q[1]) * Math.SQRT1_2];
    K.bomb = { fresh: true, sets: [deg('fuse', 'Fuse', 0, 150, 70)],
      polys: p => { const w = 0.08, a = Math.asin(w / R) / RAD, t = 0.02, end = 270 + p.fuse, e = tip(p), h = (end + 90) * RAD, s = [e[0] + Math.sin(h) * 0.08, e[1] - Math.cos(h) * 0.08], star = []; for (let i = 0; i < 16; i++) star.push(at(s[0], s[1], i % 2 ? 0.038 : 0.08, i % 2 ? 0.038 : 0.08, i * 22.5)); return [spun(chain(arc(0, 0, R, R, a, 360 - a), round([[-w, -0.2], [-w, -neck], [0, -neck]], [0, 0.015, 0], ONE).slice(1, -1), p.fuse > 1 ? arc(Q, -neck, Q + t, Q + t, 270, end) : [], p.fuse > 1 ? arc(Q, -neck, Q - t, Q - t, end, 270) : [], round([[0, -neck], [w, -neck], [w, -0.2]], [0, 0.015, 0], ONE).slice(1, -1))), spun(star)]; },
      dots: [dot('fuse', 0, 150, p => put(tip(p)))] }; }
  K.boat = { fresh: true, sets: [pct('sail', 'Sail', 0.25, 0.685, 0.685), pct('hull', 'Hull', 0.08, 0.24, 0.24)],
    polys: p => { const k = p.sail / 0.685, y = v => 0.67 - (0.67 - v) * k, h = v => 0.72 + (v - 0.72) * p.hull / 0.24, m = 0.72 - p.sail;
      return [chain([[0.02, 0.72], [0.47, 0.72], [0.47, m]], arc(0.4865, m, 0.0165, 0.0165, 270, 450), [[0.503, 0.72], [0.98, 0.72]], curve(0.98, 0.72, 0.95, h(0.86), 0.88, h(0.96), 0.76, h(0.96)), curve(0.24, h(0.96), 0.12, h(0.96), 0.05, h(0.86), 0.02, 0.72)),
        chain(curve(0.54, y(0.06), 0.74, y(0.2), 0.88, y(0.4), 0.9, 0.67), [[0.54, 0.67]]), chain([[0.433, y(0.17)], [0.433, 0.67], [0.1, 0.67]], curve(0.1, 0.67, 0.2, y(0.46), 0.3, y(0.3), 0.433, y(0.17)))]; },
    dots: [{ keys: ['sail'], at: p => [0.4865, 0.7035 - p.sail], drag: (p, u, v) => ({ sail: clamp(0.7035 - v, 0.25, 0.685) }) }, { keys: ['hull'], at: p => [0.5, 0.72 + p.hull], drag: (p, u, v) => ({ hull: clamp(v - 0.72, 0.08, 0.24) }) }] };
  { const R = 0.35, C = 0.37, w = 0.052, far = p => R + p.grip;
    K.magnifier = { fresh: true, sets: [pct('rim', 'Rim', 0.03, 0.3, 0.085), pct('grip', 'Handle', 0.1, 0.5, 0.45)],
      polys: p => { const a = Math.asin(w / R) / RAD, d = far(p); return [move(turn(chain(arc(0, 0, R, R, a, 360 - a), arc(0, -d + w, w, w, 270, 450)), 135, 0, 0, ONE), C, C), hole(oval(C, C, R - p.rim, R - p.rim))]; },
      dots: [{ keys: ['rim'], at: p => [C - R + p.rim, C], drag: (p, u) => ({ rim: clamp(u - C + R, 0.03, 0.3) }) }, dot('grip', 0.1, 0.5, p => at(C, C, far(p), far(p), 135))] }; }
  K.stamp = { fresh: true, sets: [many('bites', 'Teeth', 4, 18, 9), pct('depth', 'Tooth size', 0.15, 0.46, 0.31)],
    dots: [{ keys: ['bites'], at: (p, b) => { const n = Math.round(p.bites), px = b.w * 0.96 / (n + 1), ny = clamp(Math.round(b.h * 0.96 / px) - 1, 2, 40); return [0.02 + 1.92 / (n + 1), 0.02 + p.depth * Math.min(px, b.h * 0.96 / (ny + 1)) / b.h]; }, drag: (p, u) => ({ bites: clamp(1.92 / Math.max(0.01, u - 0.02) - 1, 4, 18) }) }],
    polys: (p, b) => { const S = 0.96, nx = p.bites, px = b.w * S / (nx + 1), ny = clamp(Math.round(b.h * S / px) - 1, 2, 40), py = b.h * S / (ny + 1),
       r = p.depth * Math.min(px, py), rx = r / b.w, ry = r / b.h, q = [[[0.02, 0.02]]], X = i => 0.02 + S * i / (nx + 1), Y = i => 0.02 + S * i / (ny + 1);
      for (let i = 1; i <= nx; i++) q.push(arc(X(i), 0.02, rx, ry, 270, 90)); q.push([[0.98, 0.02]]); for (let i = 1; i <= ny; i++) q.push(arc(0.98, Y(i), rx, ry, 360, 180)); q.push([[0.98, 0.98]]); for (let i = nx; i >= 1; i--) q.push(arc(X(i), 0.98, rx, ry, 90, -90)); q.push([[0.02, 0.98]]); for (let i = ny; i >= 1; i--) q.push(arc(0.02, Y(i), rx, ry, 180, 0)); return [chain.apply(null, q)]; } };
  { const A = 1.04 / 0.96, up = (y, k) => y < 0.38 ? 0.38 - (0.38 - y) * k : y, top = k => [0.465, up(0.11, k), 0.465, up(0.02, k), 0.6, up(0, k), 0.64, up(0.11, k)];
    K.thumbsup = { fresh: true, sets: [pct('thumb', 'Thumb', 0.55, 1, 1)],
      polys: p => { const k = p.thumb, fin = (x, y, h, z) => curve(x, y, z, y, z, y + h, x, y + h); return fit([box(0.02, 0.44, 0.2, 0.53, 0.045), chain(arc(0.335, 0.915, 0.055, 0.055, 180, 270), [[0.28, 0.53]], curve(0.28, 0.53, 0.28, 0.47, 0.33, 0.45, 0.38, 0.38), curve(0.38, 0.38, 0.45, up(0.28, k), 0.465, up(0.2, k), 0.465, up(0.11, k)), curve.apply(null, top(k)), curve(0.64, up(0.11, k), 0.67, up(0.2, k), 0.65, up(0.3, k), 0.615, 0.385), fin(0.95, 0.385, 0.145, 1.07), fin(0.945, 0.53, 0.145, 1.06), fin(0.92, 0.675, 0.145, 1.03), fin(0.88, 0.82, 0.15, 0.985))], A); },
      dots: [dot('thumb', 0.55, 1, p => { const q = onCurve(top(p.thumb), 0.5); return [q[0] / A, q[1]]; })] }; }
  { const A = 0.94 / 1.07;
    K.pointhand = { fresh: true, sets: [pct('finger', 'Finger', 0.13, 0.31, 0.31)], polys: p => fit([chain(arc(0.4, 0.41 - p.finger, 0.08, 0.08, 270, 450), [[0.48, 0.41]], curve(0.48, 0.41, 0.5, 0.345, 0.61, 0.35, 0.615, 0.435), curve(0.615, 0.435, 0.64, 0.375, 0.745, 0.385, 0.745, 0.475), curve(0.745, 0.475, 0.77, 0.42, 0.86, 0.43, 0.86, 0.52), curve(0.86, 0.52, 0.86, 0.6, 0.86, 0.66, 0.84, 0.74), curve(0.84, 0.74, 0.81, 0.89, 0.7, 0.98, 0.56, 0.98), curve(0.56, 0.98, 0.4, 0.98, 0.33, 0.9, 0.27, 0.8), curve(0.27, 0.8, 0.2, 0.68, 0.14, 0.62, 0.06, 0.56), curve(0.06, 0.56, -0.01, 0.5, 0.05, 0.41, 0.14, 0.44), curve(0.14, 0.44, 0.21, 0.465, 0.27, 0.52, 0.32, 0.58))], A),
      dots: [{ keys: ['finger'], at: p => [0.4 / A, 0.33 - p.finger], drag: (p, u, v) => ({ finger: clamp(0.33 - v, 0.13, 0.31) }) }] }; }
  { const A = 1.11 / 0.9, bend = [0.42, 0.83], a = Math.atan2(0.13 - bend[0], bend[1] - 0.5) / RAD, z = Math.atan2(1.09 - bend[0], bend[1] - 0.13) / RAD, inner = p => { const w = p.thick / 2, e = w / Math.sin((z - a) / 2 * RAD), q = at(bend[0], bend[1], e, e, (a + z) / 2); return [q[0] / A, q[1]]; };
    K.check = { fresh: true, sets: [pct('thick', 'Thickness', 0.05, 0.26, 0.17)], polys: p => fit(hands(bend[0], bend[1], a, Math.hypot(0.13 - bend[0], bend[1] - 0.5), z, Math.hypot(1.09 - bend[0], bend[1] - 0.13), p.thick / 2), A), dots: [dot('thick', 0.05, 0.26, inner)] }; }
  { const A = 1.33 / 0.75, d = 0.07, g = 0.055;
    K.envelope = { fresh: true, sets: [pct('flap', 'Flap', 0.2, 0.85, 0.56)], polys: p => { const m = p.flap / (A / 2 - d), k = g * Math.sqrt(1 + m * m), h = Math.max(0.01, k - m * d); return fit([round([[d, 0], [A - d, 0], [A / 2, p.flap]], [0.02, 0.02, 0.05], ONE), round([[0, h], [A / 2, p.flap + k], [A, h], [A, 1], [0, 1]], [0.012, 0.07, 0.012, 0.08, 0.08], ONE)], A); }, dots: [{ keys: ['flap'], at: p => [0.5, p.flap], drag: (p, u, v) => ({ flap: clamp(v, 0.2, 0.85) }), free: true }] }; }
  { const A = 0.7 / 1.44, c = A / 2, R = 0.22, w = 0.047, a = Math.asin(w / R) / RAD, y0 = 0.5;
    K.key = { fresh: true, sets: [many('teeth', 'Teeth', 1, 4, 2), pct('bite', 'Tooth size', 0.08, 0.2, 0.13), pct('hole', 'Hole', 0.03, 0.12, 0.07)],
      polys: p => { const n = p.teeth, P = 0.31 / n, h = 0.08 * Math.min(1, 2.4 / n), q = [[c + w, y0]], r = [0]; for (let i = n - 1; i >= 0; i--) { const y = 0.835 - P * i, x = c + p.bite - (i % 2 ? 0 : 0.025); q.push([c + w, y - h], [x, y - h], [x, y], [c + w, y]); r.push(0.006, 0.014, 0.014, 0.006); } q.push([c + w, 0.935], [c, 0.985], [c - w, 0.935], [c - w, y0]); r.push(0.012, 0.012, 0.012, 0);
        return fit([chain(arc(c, 0.235, R, R, 180 + a, 540 - a), round(q, r, ONE).slice(1, -1)), hole(oval(c, 0.16, p.hole, p.hole))], A); },
      dots: [{ keys: ['bite'], at: p => { const n = Math.round(p.teeth), i = n > 1 ? 1 : 0, h = 0.08 * Math.min(1, 2.4 / n); return [(c + p.bite - (i ? 0 : 0.025)) / A, 0.835 - 0.31 / n * i - h / 2]; }, drag: (p, u) => ({ bite: clamp(u * A - c + (Math.round(p.teeth) > 1 ? 0 : 0.025), 0.08, 0.2) }) }] }; }
  { const A = 0.82 / 1.1, c = A / 2;
    K.pin = { fresh: true, sets: [pct('head', 'Head', 0.2, 0.37, 0.36), pct('hole', 'Hole', 0, 0.28, 0.14)], polys: p => { const y = p.head + 0.01, h = Math.min(p.hole, p.head - 0.03), o = [drop(c, 0.99, c, y, p.head, 0.3)]; if (h > 0.01) o.push(hole(oval(c, y, h, h))); return fit(o, A); },
      dots: [dot('head', 0.2, 0.37, p => [(c + p.head * Math.SQRT1_2) / A, 0.01 + p.head * (1 - Math.SQRT1_2)]), { keys: ['hole'], at: p => [(c - Math.min(p.hole, p.head - 0.03)) / A, p.head + 0.01], drag: (p, u) => ({ hole: clamp(c - u * A, 0, Math.min(0.28, p.head - 0.03)) }) }] }; }
  { const A = 0.88, c = A / 2, R = 0.285, r = 0.175, y = 0.3, T = 0.45, low = p => T - p.open * 0.14;
    K.lock = { fresh: true, sets: [pct('open', 'Open', 0, 1, 0), pct('round', 'Roundness', 0, 1, 0.4)],
      polys: p => {
        const q = 0.005 + p.round * 0.145, k = 0.064, be = Math.asin(0.03 / k) / RAD, key = hole(chain(arc(c, 0.665, k, k, 180 + be, 540 - be), [[c + 0.044, 0.85], [c - 0.044, 0.85]])), tl = arc(q, T + q, q, q, 270, 360), rest = chain(arc(A - q, T + q, q, q, 0, 90), arc(A - q, 1 - q, q, q, 90, 180), arc(q, 1 - q, q, q, 180, 270)), over = arc(c, y, R, R, 270, 450), e = low(p);
        if (p.open < 0.03) return fit([chain(tl, [[c - R, T]], over, [[c + R, T]], rest), chain([[c + r, T]], arc(c, y, r, r, 90, -90), [[c - r, T]]), key], A);
        return fit([chain(tl, [[c - R, T]], over, round([[c + R, y], [c + R, e], [c + r, e], [c + r, y]], [0, 0.02, 0.02, 0], ONE).slice(1, -1), arc(c, y, r, r, 90, -90), [[c - r, T]], rest), key], A);
      }, dots: [{ keys: ['open'], at: p => [(c + (R + r) / 2) / A, low(p)], drag: (p, u, v) => ({ open: clamp((T - v) / 0.14, 0, 1) }), free: true }, { keys: ['round'], at: p => [0.9 - 0.14 * p.round, 0.92 - 0.12 * p.round], drag: (p, u) => ({ round: clamp((0.9 - u) / 0.14, 0, 1) }), free: true }] }; }
  { const A = 1.3 / 0.85, V = 0.31;
    K.crown = { fresh: true, sets: [pct('mid', 'Middle', 0.02, 0.5, 0.03), pct('side', 'Sides', 0.1, 0.55, 0.2), pct('dip', 'Dips', 0.25, 0.7, 0.5)],
      polys: p => fit([round([[A / 2, p.mid], [A * (1 - V), p.dip], [A - 0.02, p.side], [A - 0.13, 0.79], [0.13, 0.79], [0.02, p.side], [A * V, p.dip]], [0.014, 0.02, 0.014, 0.02, 0.02, 0.014, 0.02], ONE), box(0.13, 0.835, A - 0.26, 0.145, 0.03)], A),
      dots: [{ keys: ['mid'], at: p => [0.5, p.mid], drag: (p, u, v) => ({ mid: clamp(v, 0.02, 0.5) }), free: true }, { keys: ['side'], at: p => [1 - 0.02 / A, p.side], drag: (p, u, v) => ({ side: clamp(v, 0.1, 0.55) }), free: true }, { keys: ['dip'], at: p => [1 - V, p.dip], drag: (p, u, v) => ({ dip: clamp(v, 0.25, 0.7) }) }] }; }
  { const A = 0.9, cx = 0.225, cy = 0.835, rx = 0.2, ry = 0.142, t = -20, P = a => turn([at(cx, cy, rx, ry, a)], t, cx, cy, ONE)[0]; let lo = 60, hi = 140; for (let i = 0; i < 50; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (P(a)[0] > P(b)[0]) hi = b; else lo = a; }
    const ext = (lo + hi) / 2, X = P(ext)[0], x = X - 0.062; lo = -30; hi = ext; for (let i = 0; i < 50; i++) { const a = (lo + hi) / 2; if (P(a)[0] < x) lo = a; else hi = a; }
    const rest = lo + 360, f = (k, a, b) => [X + a * k, 0.02 + (b - 0.02) * k];
    K.note = { fresh: true, sets: [pct('flag', 'Flag', 0, 1, 1)],
      polys: p => { const k = p.flag, c = v => curve.apply(null, [].concat.apply([], v.map(q => f(k, q[0], q[1])))), head = turn(arc(cx, cy, rx, ry, ext, rest), t, cx, cy, ONE);
        return fit([k > 0.03 ? chain(head, [[x, 0.02]], c([[0, 0.02], [0.03, 0.19], [0.46, 0.26], [0.31, 0.62]]), c([[0.31, 0.62], [0.36, 0.44], [0.2, 0.33], [0, 0.3]])) : chain(head, [[x, 0.02], [X, 0.02]])], A); },
      dots: [{ keys: ['flag'], at: p => { const q = f(p.flag, 0.31, 0.62); return [q[0] / A, q[1]]; }, drag: (p, u, v) => ({ flag: clamp(((u * A - X) * 0.31 + (v - 0.02) * 0.6) / (0.31 * 0.31 + 0.36), 0, 1) }) }] }; }
  K.clock = { fresh: true, sets: [deg('hour', 'Hour hand', 0, 360, 90), deg('min', 'Minute hand', 0, 360, 0), pct('rim', 'Rim', 0.02, 0.2, 0.08)],
    polys: p => { const n = 0.5 - p.rim; return [oval(0.5, 0.5, 0.5, 0.5), hole(oval(0.5, 0.5, n, n))].concat(hands(0.5, 0.5, p.hour, n * 0.45, p.min, n * 0.67, 0.034)); },
    dots: [{ keys: ['hour'], at: p => at(0.5, 0.5, (0.5 - p.rim) * 0.45, (0.5 - p.rim) * 0.45, p.hour), drag: (p, u, v) => ({ hour: angle(u, v, 0.5, 0.5, 1, 1) }), free: true }, { keys: ['min'], at: p => at(0.5, 0.5, (0.5 - p.rim) * 0.74, (0.5 - p.rim) * 0.74, p.min), drag: (p, u, v) => ({ min: angle(u, v, 0.5, 0.5, 1, 1) }), free: true }, { keys: ['rim'], at: p => at(0.5, 0.5, 0.5 - p.rim, 0.5 - p.rim, 225), drag: (p, u, v) => ({ rim: clamp(0.5 - ((0.5 - u) + (v - 0.5)) * Math.SQRT1_2, 0.02, 0.2) }) }] };
  { const A = 1.4 / 0.95, Y = 0.95, L = [0.27, Y - 0.25, 0.25], G = [A - 0.31, Y - 0.29, 0.29], M = p => [0.65, 0.45 + (0.4 - p.puff) * 0.9, p.puff];
    K.cloud = { fresh: true, sets: [pct('puff', 'Puff', 0.27, 0.43, 0.4)], polys: p => { const m = M(p), a = meet(L[0], L[1], L[2], m[0], m[1], m[2]), z = meet(m[0], m[1], m[2], G[0], G[1], G[2]), n = v => v > 180 ? v : v + 360; return fit([chain(arc(L[0], L[1], L[2], L[2], 180, n(a.a)), arc(m[0], m[1], m[2], m[2], n(a.b) - 360, z.a > 180 ? z.a - 360 : z.a), arc(G[0], G[1], G[2], G[2], z.b > 180 ? z.b - 360 : z.b, 180))], A); }, dots: [dot('puff', 0.27, 0.43, p => { const m = M(p); return [m[0] / A, m[1] - m[2]]; })] }; }
  K.flame = { fresh: true, sets: [pct('tip', 'Tip', -0.3, 0.3, 0.04), pct('heart', 'Middle', 0, 1, 0.6)],
    polys: p => { const x = 0.5 + p.tip, o = [chain(curve(x, 0.02, x + 0.03, 0.2, 0.87, 0.36, 0.87, 0.63), curve(0.87, 0.63, 0.87, 0.85, 0.7, 0.98, 0.5, 0.98), curve(0.5, 0.98, 0.3, 0.98, 0.13, 0.85, 0.13, 0.63), curve(0.13, 0.63, 0.13, 0.5, 0.19, 0.4, 0.24, 0.31), curve(0.24, 0.31, 0.26, 0.38, 0.3, 0.42, 0.35, 0.44), curve(0.35, 0.44, 0.34, 0.26, x - 0.07, 0.17, x, 0.02))]; if (p.heart > 0.03) { const s = p.heart; o.push(hole(drop(0.52, 0.935 - 0.42 * s, 0.5, 0.935 - 0.15 * s, 0.15 * s, 0.6))); } return o; },
    dots: [{ keys: ['tip'], at: p => [0.5 + p.tip, 0.02], drag: (p, u) => ({ tip: clamp(u - 0.5, -0.3, 0.3) }) }, dot('heart', 0, 1, p => [0.52, 0.935 - 0.42 * p.heart], { free: true })] };
  { const X = 0.565, lead = p => 0.36 + (0.5 + p.span - X) * Math.tan(p.sweep * RAD);
    K.plane = { fresh: true, sets: [pct('span', 'Wings', 0.2, 0.475, 0.475), deg('sweep', 'Sweep', 0, 45, 31)],
      polys: p => { const x = 0.5 + p.span, y = lead(p); return [twin(chain(curve(0.5, 0.02, 0.54, 0.02, X, 0.11, X, 0.2), round([[X, 0.2], [X, 0.36], [x, y], [x, y + 0.105], [X, 0.595], [0.548, 0.8], [0.7, 0.905], [0.7, 0.97], [0.5, 0.92]], [0, 0.03, 0.035, 0.03, 0.02, 0.02, 0.02, 0.02, 0], ONE).slice(1)), 0.5)]; },
      dots: [{ keys: ['span', 'sweep'], at: p => [0.5 + p.span, lead(p) + 0.0525], drag: (p, u, v) => { const span = clamp(u - 0.5, 0.2, 0.475); return { span, sweep: clamp(Math.atan2(v - 0.0525 - 0.36, 0.5 + span - X) / RAD, 0, 45) }; } }] }; }
  K.bolt = { sets: [pct('jogX', 'Jog across', 0.32, 0.56, 0.44), pct('jogY', 'Jog down', 0.36, 0.74, 0.56), pct('wide', 'Width', 0.2, 0.42, 0.3)],
    polys: p => { const x = p.jogX, y = p.jogY, m = 0.5 + (x - 0.44) / 2, lx = m - p.wide, rx = m + p.wide; return [[[0.62, 0.02], [x + 0.11, y - 0.14], [rx, y - 0.14], [0.36, 0.98], [x, y], [lx, y]]]; },
    dots: [{ keys: ['jogX', 'jogY'], at: p => [p.jogX, p.jogY], drag: (p, u, v) => ({ jogX: clamp(u, 0.32, 0.56), jogY: clamp(v, 0.36, 0.74) }) }, { keys: ['wide'], at: p => [0.5 + (p.jogX - 0.44) / 2 - p.wide, p.jogY], drag: (p, u) => ({ wide: clamp(0.5 + (p.jogX - 0.44) / 2 - u, 0.2, 0.42) }) }] };
  K.ring.fresh = K.eye.fresh = true;
  Object.keys(K).forEach(name => {
    const k = K[name], S = k.sets.filter(s => (!s.unit || s.unit === '%') && !(s.step >= 1) && Math.abs(s.max) <= 1.5 && Math.abs(s.min) <= 1.5), keys = S.map(s => s.key); if (!keys.length) return;
    S.forEach(s => { s.min = +(s.min * 100).toFixed(4); s.max = +(s.max * 100).toFixed(4); s.def = +(s.def * 100).toFixed(4); s.unit = '%'; if (s.step) s.step = +(s.step * 100).toFixed(4); });
    const share = p => { const q = Object.assign({}, p); keys.forEach(x => { if (q[x] != null) q[x] = q[x] / 100; }); return q; }, cent = g => { const q = Object.assign({}, g); keys.forEach(x => { if (q[x] != null) q[x] = q[x] * 100; }); return q; };
    const polys = k.polys; k.polys = (p, b) => polys(share(p), b);
    k.dots.forEach(d => { const at0 = d.at, drag0 = d.drag; d.at = (p, b) => at0(share(p), b); d.drag = (p, u, v, b) => cent(drag0(share(p), u, v, b)); });
  });
  K.ring.same = true;
  if (typeof window !== 'undefined' && window.FM) window.FM.shapeKinds = Object.assign(Object.create(null), K); else if (typeof module !== 'undefined') module.exports = { K, T };
})();
