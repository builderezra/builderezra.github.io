window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const MODES = Object.assign(Object.create(null), {
    normal: ['Basic', 'sits on top'],
    'mask-include': ['Cutout', 'only inside the shape'],
    'mask-exclude': ['Cutout', 'cuts a hole'],
    screen: ['Brighten', 'a soft glow'],
    lighten: ['Brighten', 'lighter bits win'],
    'lighter-color': ['Brighten', 'lighter wins, no mixing'],
    'color-dodge': ['Brighten', 'hot, bright glow'],
    'linear-dodge': ['Brighten', 'adds light, brightest'],
    add: ['Brighten', 'adds light, brightest'],
    multiply: ['Deepen', 'like ink on paper'],
    darken: ['Deepen', 'darker bits win'],
    'darker-color': ['Deepen', 'darker wins, no mixing'],
    'color-burn': ['Deepen', 'deep, rich darks'],
    'linear-burn': ['Deepen', 'darkest of all'],
    overlay: ['Punch', 'punchy, picture first'],
    'soft-light': ['Punch', 'gentle contrast'],
    'hard-light': ['Punch', 'punchy, layer first'],
    'soft-overlay': ['Punch', 'gentle, picture first'],
    'vivid-light': ['Punch', 'intense contrast'],
    'linear-light': ['Punch', 'harsh contrast'],
    'pin-light': ['Punch', 'keeps the extremes'],
    hue: ['Tint', 'shifts the colours'],
    saturation: ['Tint', 'takes its richness'],
    color: ['Tint', 'paints its colour'],
    luminosity: ['Tint', 'takes its brightness'],
    difference: ['Invert', 'flips the colours'],
    exclusion: ['Invert', 'a softer flip'],
    subtract: ['Invert', 'takes away, darker'],
    divide: ['Invert', 'divides, brighter'],
  });
  const familyOf = mode => (MODES[mode] ? MODES[mode][0] : 'Basic');
  const RULES = Object.assign(Object.create(null), {
    Cutout: ['the layer’s shape is ', 'a window, or a hole'],
    Brighten: ['', 'black disappears, only the light is added'],
    Deepen: ['', 'white disappears, only the dark is added'],
    Punch: ['', 'grey disappears, light and dark add contrast'],
    Tint: ['', 'your picture takes the layer’s colour'],
    Invert: ['', 'flips, takes away or divides the colours under it'],
  });
  const UNDER = Object.assign(Object.create(null), {
    Basic: ['shore', [0.5, 0.5, 1], [0.5, 0.55, 1]],
    Cutout: ['shore', [0.5, 0.5, 1], [0.5, 0.55, 1]],
    Brighten: ['bay', [0.62, 0.5, 1], [0.5, 0.64, 1]],
    Deepen: ['dog', [0.415, 0.72, 1.42], [0.415, 0.43, 1.42]],
    Punch: ['towers', [0.62, 0.5, 1], [0.5, 0.41, 1]],
    Tint: ['city', [0.42, 0.5, 1], [0.5, 0.66, 1]],
    Invert: ['cat', [0.60, 0.40, 1.75], [0.60, 0.63, 1.75]],
  });
  const SIDE = 320;
  function cropOf(fam, w, h) { const z = UNDER[fam][w > h ? 2 : 1], cw = Math.min(SIDE, SIDE * w / h) / z[2], ch = cw * h / w; return { x: (SIDE - cw) * z[0], y: (SIDE - ch) * z[1], w: cw, h: ch, k: w / cw }; }
  const photoOf = fam => (FM.fxThumbs && FM.fxThumbs.photo ? FM.fxThumbs.photo(UNDER[fam][0]) : null);
  const waits = im => !!im && !im.complete;
  const unit = (w, h) => Math.min(w, h);
  function wash(g, x0, y0, x1, y1, stops) { const s = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(p => s.addColorStop(Math.min(1, Math.max(0, p[0])), p[1])); return s; }
  function fill(g, w, h, ink) { g.fillStyle = ink; g.fillRect(0, 0, w, h); }
  function disc(g, x, y, r, ink) { g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); }
  function poly(g, ink, pts) { g.fillStyle = ink; g.beginPath(); pts.forEach((p, i) => { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); }
  const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function glow(g, x, y, r, rgb, a) { const s = g.createRadialGradient(x, y, 0, x, y, r); for (let i = 0; i <= 8; i++) s.addColorStop(i / 8, 'rgba(' + rgb + ',' + (i < 8 ? a * Math.exp(-5.2 * i * i / 64) : 0).toFixed(4) + ')'); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  function soft(g, w, by, ink, draw) { g.save(); g.shadowColor = ink; g.shadowBlur = by; g.shadowOffsetX = 4 * w; g.translate(-4 * w, 0); draw(); g.restore(); }
  function ground(g, w, h) { const a = unit(w, h) / 16; fill(g, w, h, '#2a2a2a'); g.fillStyle = '#3c3c3c'; for (let y = 0; y * a < h; y++) for (let x = y % 2; x * a < w; x += 2) g.fillRect(x * a, y * a, a, a); }

  function star(g, w, h, ink, rim) {
    const u = unit(w, h), X = w * 0.5, Y = h * (w > h ? 0.53 : 0.47), R = u * 0.405; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 5 - 0.10, q = i % 2 ? R * 0.49 : R; if (i) g.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); else g.moveTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); }
    g.closePath(); if (rim) { g.strokeStyle = rim; g.lineWidth = u * 0.082; g.stroke(); }
    g.strokeStyle = g.fillStyle = ink; g.lineWidth = u * 0.036; g.stroke(); g.fill();
  }

  const DRAW = {
    view: function (g, w, h) {
      const u = unit(w, h), top = h * 0.56, hills = h * 0.44;
      fill(g, w, h, wash(g, 0, 0, 0, h, [[0, '#2c3c64'], [0.42, '#7a587a'], [0.72, '#e08a5f'], [1, '#f2b06a']]));
      disc(g, w * 0.47, h * 0.46 + u * 0.17, u * 0.17, '#fcd99c');
      poly(g, '#1b1522', [[0, 0.40], [0.30, 0.06], [0.58, 0.44], [0.82, 0.12], [1, 0.34], [1, 1], [0, 1]].map(p => [p[0] * w, top + p[1] * hills]));
    },
    Basic: function (g, w, h) { star(g, w, h, '#ffd21f', '#ffffff'); },
    Cutout: function (g, w, h) { star(g, w, h, '#ffffff'); },
    Brighten: function (g, w, h) {
      const u = unit(w, h), roll = dice(7); fill(g, w, h, '#000000'); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      [[0.60, 0.25, 0.47, '255,178,62', '255,241,201', 52], [0.21, 0.43, 0.27, '255,63,142', '255,208,230', 38], [0.84, 0.55, 0.20, '57,198,255', '216,245,255', 32]].forEach(b => {
        const X = b[0] * w, Y = b[1] * h, R = b[2] * u, n = b[5]; glow(g, X, Y, R * 1.15, b[3], 0.42);
        for (let i = 0; i < n; i++) {
          const th = 2 * Math.PI * (i + roll() * 0.7 - 0.35) / n, L = R * (0.70 + 0.30 * roll()) * (i % 3 ? 1 : 0.62), at = q => [X + Math.cos(th) * L * q, Y + Math.sin(th) * L * q + 0.16 * R * q * q];
          const ray = (from, wide, rgb, a) => { g.strokeStyle = 'rgba(' + rgb + ',' + a + ')'; g.lineWidth = u * wide; g.beginPath(); g.moveTo.apply(g, at(from)); for (let q = from + 0.2; q < 1; q += 0.2) g.lineTo.apply(g, at(q)); g.lineTo.apply(g, at(1)); g.stroke(); };
          ray(0.12, 0.0075, b[3], 0.42); ray(0.42, 0.0085, b[3], 0.42); ray(0.72, 0.0095, b[4], 0.55); ray(0.3, 0.032, b[3], 0.07);
          const t = at(1); glow(g, t[0], t[1], u * 0.034, b[4], 0.5); disc(g, t[0], t[1], u * 0.0075, 'rgb(' + b[4] + ')');
          const s = at(0.94 + 0.22 * roll()); disc(g, s[0] + u * 0.02 * (roll() - 0.5), s[1] + u * 0.02 * (roll() - 0.5), u * (0.002 + 0.0022 * roll()), 'rgba(' + b[4] + ',0.8)');
        }
        glow(g, X, Y, R * 0.42, b[3], 0.75); glow(g, X, Y, R * 0.26, b[4], 0.5);
      });
      g.globalCompositeOperation = 'source-over';
    },
    Deepen: function (g, w, h) {
      const c = cropOf('Deepen', w, h), roll = dice(3), M = (x, y) => [(58.0 + x * 180.3 - c.x) * c.k, (68.1 + y * 225.4 - c.y) * c.k], one = 180.3 / 480 * c.k;
      const L = 0.235, R = 0.735, T = 0.085, B = 0.295, mid = (L + R) / 2, cs = Math.cos(-0.13), sn = Math.sin(-0.13), lean = p => { const x = (p[0] - mid) * 480, y = (p[1] - B) * 600; return [mid + (x * cs - y * sn) / 480, B + (x * sn + y * cs) / 600]; };
      const line = (pts, ink, wide, wob, shut) => {
        const seq = (shut ? pts.concat([pts[0]]) : pts).map(p => M(p[0], p[1])); g.strokeStyle = ink; g.lineWidth = wide * one; g.beginPath(); g.moveTo(seq[0][0], seq[0][1]);
        for (let i = 1; i < seq.length; i++) { const a = seq[i - 1], b = seq[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (9 * one))); for (let k = 1; k <= n; k++) { const j = () => (k < n ? (roll() - 0.5) * 2 * wob * one : 0); g.lineTo(a[0] + (b[0] - a[0]) * k / n + j(), a[1] + (b[1] - a[1]) * k / n + j()); } }
        g.stroke();
      }, on = (pts, ink, wide, wob, shut) => line(pts.map(lean), ink, wide, wob, shut);
      fill(g, w, h, '#ffffff'); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'multiply';
      for (let k = 0; k < 15; k++) { const x = L + 0.045 + (R - L - 0.09) * k / 14, q = Math.abs((x - mid) / (R - mid)), top = T + 0.02 + 0.11 * (1 - Math.abs(2 * q - 1)); on([[x - 0.012, B - 0.015], [x + 0.008, top + 0.035]], '#ffd21f', 25, 1.2); }
      on([[L + 0.03, B], [L - 0.03, T + 0.055], [L + 0.135, T + 0.135], [mid, T - 0.02], [R - 0.135, T + 0.135], [R + 0.03, T + 0.055], [R - 0.03, B]], '#1b3fd0', 14, 1.8, true); on([[L + 0.02, B - 0.06], [R - 0.02, B - 0.06]], '#1b3fd0', 10, 1.6);
      [[L + 0.12, '#f0324b'], [mid, '#13b37d'], [R - 0.12, '#f0324b']].forEach(p => on([[p[0], B - 0.029], [p[0] + 0.004, B - 0.028]], p[1], 20, 0));
      [[L - 0.03, T + 0.055], [mid, T - 0.02], [R + 0.03, T + 0.055]].forEach(p => on([[p[0], p[1]], [p[0] + 0.003, p[1]]], '#f0324b', 27, 0));
      [[0.055, 0.075, 0.125, 0.125], [0.015, 0.20, 0.10, 0.215], [0.90, 0.075, 0.835, 0.125], [0.97, 0.20, 0.885, 0.215]].forEach(p => line([[p[0], p[1]], [p[2], p[3]]], '#f0324b', 13, 1.4));
      const mix = (a, k) => 'rgb(' + a.map(v => Math.round(255 - (255 - v) * k)).join(',') + ')', sky = [], foot = [];
      for (let i = 0; i <= 8; i++) { sky.push([i / 8, mix([134, 183, 230], Math.pow(1 - i / 8, 1.3))]); foot.push([i / 8, mix([178, 178, 178], Math.pow(i / 8, 1.4))]); }
      fill(g, w, h, wash(g, 0, 0, 0, h * 0.62, sky)); fill(g, w, h, wash(g, 0, h * 0.72, 0, h, foot)); g.globalCompositeOperation = 'source-over';
    },
    Punch: function (g, w, h) {
      const roll = dice(5), far = w > h ? (w + h) / 2 : w, dark = '#2b2f45', lit = '#ffe9c4', at = (x, y) => [(x + 0.34 * (0.5 - y)) * w, (y + 0.17 * (x - 0.5)) * h]; fill(g, w, h, dark);
      soft(g, w, far * 0.020, lit, () => { for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) { const x = 0.02 + c * 0.50, y = -0.02 + r * 0.345; poly(g, lit, [at(x, y), at(x + 0.455, y), at(x + 0.455, y + 0.312), at(x, y + 0.312)]); } });
      const frond = (x, y, a, L, bend) => {
        const n = 19, P = []; for (let i = 0; i <= n; i++) { const th = a + bend * i / n; P.push([x, y, th]); x += Math.cos(th) * L / n; y += Math.sin(th) * L / n; }
        g.strokeStyle = dark; g.lineWidth = far * 0.0146; g.lineJoin = 'round'; g.beginPath(); P.forEach((p, i) => { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke();
        for (let i = 1; i <= n; i++) { const p = P[i], t = i / n, l = L * 0.47 * Math.pow(Math.sin(Math.PI * (0.16 + 0.80 * t)), 0.8); [-1, 1].forEach(s => {
          const b = p[2] + s * (1.05 - 0.55 * t) + (roll() - 0.5) * 0.12, ex = p[0] + Math.cos(b) * l, ey = p[1] + Math.sin(b) * l + 0.05 * l, wd = far * 0.0117 * (1 - 0.35 * t), nx = -Math.sin(b) * wd, ny = Math.cos(b) * wd, mx = p[0] + Math.cos(b) * l * 0.45, my = p[1] + Math.sin(b) * l * 0.45;
          poly(g, dark, [[p[0], p[1]], [mx + nx, my + ny], [ex, ey], [mx - nx, my - ny]]); }); }
      };
      soft(g, w, far * 0.011, dark, () => { frond(w * 1.06, h * 0.30, Math.PI - 0.10, 1.02 * far, -0.62); frond(w * 1.05, h * 0.52, Math.PI + 0.62, 0.78 * far, -0.50); frond(w * -0.08, h * 1.04, -0.86, 0.80 * far, 0.50); });
    },
    Tint: function (g, w, h) { const cut = (q, ink) => poly(g, ink, [[(q + 0.17) * w, 0], [2 * w, 0], [2 * w, h], [(q - 0.17) * w, h]]); fill(g, w, h, '#ff1f5a'); cut(0.335, '#16c25a'); cut(0.665, '#1f6bff'); },
    Invert: function (g, w, h) { poly(g, '#f59a4a', [[0.68 * w, 0], [w, 0], [w, h], [0.38 * w, h]]); },
  };

  const pen = cv => cv.getContext('2d', { willReadFrequently: true });
  function sheet(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(pen(cv)); return cv; }
  const plate = (name, w, h) => sheet(w, h, g => DRAW[name](g, w, h));
  const under = (fam, w, h) => sheet(w, h, g => {
    const im = photoOf(fam); if (!im || !im.complete || !(im.naturalWidth > 0)) { DRAW.view(g, w, h); return; }
    const c = cropOf(fam, w, h), s = im.naturalWidth / SIDE; g.imageSmoothingQuality = 'high'; g.drawImage(im, c.x * s, c.y * s, c.w * s, c.h * s, 0, 0, w, h);
  });
  let kit = null;
  const photoIn = fam => fam + ' photo';
  function pixels(name) { return kit.px[name] || (kit.px[name] = pen(kit.cv[name]).getImageData(0, 0, kit.w, kit.h)); }

  function paintTile(g, mode) {
    const w = kit.w, h = kit.h, fam = familyOf(mode), own = FM.BLEND_MANUAL && FM.BLEND_MANUAL[mode];
    if (own) {
      const out = g.createImageData(w, h);
      out.data.set(pixels(photoIn(fam)).data);
      own(out.data, pixels(fam).data, w, h);
      g.putImageData(out, 0, 0);
      return;
    }
    g.drawImage(kit.cv[photoIn(fam)], 0, 0);
    g.globalCompositeOperation = FM.blendOp(mode) || 'source-over';
    g.drawImage(kit.cv[fam], 0, 0);
    if (fam === 'Cutout') { g.globalCompositeOperation = 'destination-over'; g.drawImage(sheet(w, h, q => ground(q, w, h)), 0, 0); }
    g.globalCompositeOperation = 'source-over';
  }
  const kept = Object.create(null);
  function keep(id, cls) {
    if (!kept[id]) {
      const cv = document.createElement('canvas');
      cv.className = cls; cv.setAttribute('aria-hidden', 'true'); cv.dataset.m = id;
      kept[id] = { id: id, cv: cv, w: 0, h: 0, to: null, off: 0 };
    }
    return kept[id].cv;
  }

  let strip = null, eye = null, frame = 0;
  const seam = {
    ms: 6,
    drawn: [],
    left: () => (strip && strip.isConnected ? due().length : -1),
    flush: () => run(true),
    forget: () => { Object.keys(kept).forEach(k => { kept[k].w = kept[k].h = 0; }); },
    plays: 0,
    playing: () => (act ? act.p.id : null),
    at: ms => { if (act) moment(act, ms); },
  };
  function sizeOf(cv) {
    const s = getComputedStyle(cv), r = Math.min(4, window.devicePixelRatio || 1), px = v => (/px$/.test(v) ? Math.round(parseFloat(v) * r) : 0);
    return { w: px(s.width), h: px(s.height) };
  }
  function due() {
    const here = Object.keys(kept).map(k => kept[k]).filter(p => strip.contains(p.cv)), at = here.find(p => p.cv.getClientRects().length > 0) || here[0];
    const s = at ? sizeOf(at.cv) : { w: 0, h: 0 };
    const list = here.filter(p => s.w > 0 && s.h > 0 && (p.w !== s.w || p.h !== s.h));
    if (!list.length) return list;
    const view = strip.getBoundingClientRect();
    list.forEach(p => { const r = p.cv.getBoundingClientRect(); p.to = s; p.off = r.width > 0 ? Math.max(0, r.left - view.right, view.left - r.right) : 1e6; });
    return list.sort((a, b) => a.off - b.off);
  }
  function step(p) {
    const w = p.to.w, h = p.to.h, fam = familyOf(p.id);
    if (!kit || kit.w !== w || kit.h !== h) kit = { w: w, h: h, cv: {}, px: {} };
    const photo = photoIn(fam);
    if (!kit.cv[photo]) { kit.cv[photo] = under(fam, w, h); return false; }
    if (!kit.cv[fam]) { kit.cv[fam] = plate(fam, w, h); return false; }
    if (act && act.p === p) act = null;
    p.cv.width = w; p.cv.height = h;
    paintTile(pen(p.cv), p.id);
    p.w = w; p.h = h; seam.drawn.push(p.id);
    return true;
  }
  const heard = new Set();
  function hear(im) { if (heard.has(im)) return; heard.add(im); ['load', 'error'].forEach(e => im.addEventListener(e, () => { heard.delete(im); if (strip) soon(); }, { once: true })); }
  function soon() { if (!frame) frame = requestAnimationFrame(() => run()); }
  function run(all) {
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    if (!strip || !strip.isConnected) { if (eye) eye.disconnect(); strip = null; kit = null; return; }
    const need = due(), late = need.filter(p => waits(photoOf(familyOf(p.id)))), list = need.filter(p => late.indexOf(p) < 0), t0 = performance.now();
    while (list.length && (all || performance.now() - t0 < seam.ms)) if (step(list[0])) list.shift();
    late.forEach(p => hear(photoOf(familyOf(p.id))));
    if (list.length) soon(); else if (!late.length) kit = null;
  }
  const LAND = 340, HOLD = 260, MIX = 560;
  let act = null;
  const part = v => Math.min(1, Math.max(0, v)), slow = v => v * v * (3 - 2 * v);
  function moment(a, ms) {
    const g = pen(a.p.cv), w = a.p.w, h = a.p.h, e = 1 - Math.pow(1 - part(ms / LAND), 3), m = slow(part((ms - LAND - HOLD) / MIX)), big = 1 + 0.35 * (1 - e);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(a.under, 0, 0);
    if (m < 1) { g.globalAlpha = part(1.8 * e); g.drawImage(a.over, w * (1 - big) / 2, h * (1 - big) / 2 - (1 - e) * h * 0.55, w * big, h * big); }
    if (m > 0) { g.globalAlpha = m; g.drawImage(a.end, 0, 0); }
    g.globalAlpha = 1;
  }
  function rest() { if (!act) return; const a = act; act = null; const g = pen(a.p.cv); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(a.end, 0, 0); g.globalCompositeOperation = 'source-over'; }
  function play(mode) {
    const p = kept[mode]; rest();
    if (!p || !p.w || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    const fam = familyOf(mode), a = act = { p: p, t0: 0, under: under(fam, p.w, p.h), over: plate(fam, p.w, p.h), end: sheet(p.w, p.h, g => g.drawImage(p.cv, 0, 0)) }; seam.plays++;
    const go = now => { if (act !== a) return; if (!a.t0) a.t0 = now; const ms = now - a.t0; if (ms >= LAND + HOLD + MIX || !p.cv.isConnected) { rest(); return; } moment(a, ms); requestAnimationFrame(go); };
    requestAnimationFrame(go); return true;
  }

  FM.blendPictures = {
    family: familyOf,
    words: mode => (MODES[mode] ? MODES[mode][1] : ''),
    rule: fam => RULES[fam] || null,
    tile: mode => keep(mode, 'blend-fp'),
    show: function (node) {
      strip = node;
      if (eye) eye.disconnect(); else if (window.ResizeObserver) eye = new ResizeObserver(soon);
      if (eye) eye.observe(node);
      run();
    },
    play: play,
    plate: plate, under: under, ground: ground,
    ready: () => Promise.all(Object.keys(UNDER).map(fam => { const im = photoOf(fam); return waits(im) ? new Promise(done => ['load', 'error'].forEach(e => im.addEventListener(e, done, { once: true }))) : null; })),
    _seam: seam,
  };
})(window.FM);
