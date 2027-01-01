(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const PI = Math.PI, TAU = PI * 2;
  const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const span = (p, a, b) => clamp((p - a) / (b - a));
  const mix = (a, b, q) => a + (b - a) * q;
  const io = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
  const io5 = p => p < 0.5 ? 16 * Math.pow(p, 5) : 1 - Math.pow(2 - 2 * p, 5) / 2;
  const inn = p => p * p * p, out = p => 1 - Math.pow(1 - p, 3), soft = p => p * p * (3 - 2 * p);
  const hump = p => Math.sin(PI * clamp(p));
  const back = p => { const q = p - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; };
  const rnd = n => { let h = Math.imul((n | 0) ^ 0x9E3779B9, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  const unitOf = c => { const m = c.getTransform ? c.getTransform() : null; return m ? Math.min(1, Math.hypot(m.a, m.b) || 1) : 1; };
  const pool = {}; let apart = '';
  function scratch(name, w, h) {
    name = apart + name; let cv = pool[name]; w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    if (!cv) cv = pool[name] = document.createElement('canvas');
    cv._at = Date.now();
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const x = cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true; x.clearRect(0, 0, w, h);
    return x;
  }
  function sheet(c, w, h) { const u = unitOf(c), x = scratch('fa', w * u, h * u); x.scale(x.canvas.width / w, x.canvas.height / h); return x; }
  function shot(c, img, w, h, o) {
    o = o || {}; const a = o.a == null ? 1 : o.a;
    if (!img || !(a > 0)) return;
    c.save(); c.globalAlpha *= Math.min(1, a);
    if (o.op || o.tile) c.globalCompositeOperation = o.op || 'lighter';
    c.translate(w / 2 + (o.x || 0), h / 2 + (o.y || 0));
    if (o.r) c.rotate(o.r);
    const s = o.s == null ? 1 : o.s; c.scale(o.sx == null ? s : o.sx, o.sy == null ? s : o.sy);
    const M = o.tile && c.getTransform ? c.getTransform() : null, W = c.canvas.width, H = c.canvas.height, ex = M ? (Math.abs(M.a) * w + Math.abs(M.c) * h) / 2 + 1 : 0, ey = M ? (Math.abs(M.b) * w + Math.abs(M.d) * h) / 2 + 1 : 0;
    const past = (x, y) => { const X = M.a * x + M.c * y + M.e, Y = M.b * x + M.d * y + M.f; return X + ex < 0 || X - ex > W || Y + ey < 0 || Y - ey > H; };
    const N = o.wide ? 2 : 1; if (o.tile) for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      if (!i && !j || o.tile !== true && Math.hypot(i * w, j * h) / 2 >= o.tile || M && past(i * w, j * h)) continue;
      c.save(); c.translate(i * w, j * h); c.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1); c.drawImage(img, -w / 2, -h / 2, w, h); c.restore();
    }
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.restore();
  }
  function piece(c, img, w, h, o) {
    if (!img) return;
    const W = img.width, H = img.height, g = Math.ceil(0.1 * RUM.much * Math.max(W, H)) + 2, X = W + 2 * g, Y = H + 2 * g; if (X * Y > 16777216) { shot(c, img, w, h, o); return; }
    const x = scratch('tr', X, Y);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { x.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, g + (i + 0.5) * W, g + (j + 0.5) * H); x.drawImage(img, -W / 2, -H / 2); }
    c.save(); c.translate(w / 2 + o.x, h / 2 + o.y); c.rotate(o.r); c.drawImage(x.canvas, -(0.5 + g / W) * w, -(0.5 + g / H) * h, (1 + 2 * g / W) * w, (1 + 2 * g / H) * h); c.restore();
  }
  function fade(c, A, B, w, h, b, oa, ob) { shot(c, A, w, h, Object.assign({}, oa, { a: 1 - b, op: 'lighter' })); shot(c, B, w, h, Object.assign({}, ob, { a: b, op: 'lighter' })); }
  function cut(c, x, y, w, h, a) { c.save(); c.globalAlpha *= a == null ? 1 : a; c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(x, y, w, h); c.restore(); }
  function reveal(c, A, B, w, h, e, path) {
    if (e <= 0) { shot(c, A, w, h); return; }
    if (e >= 1) { shot(c, B, w, h); return; }
    const x = B && sheet(c, w, h); if (x) { x.fillStyle = '#000'; x.beginPath(); path(x, e); x.fill(); shot(x, B, w, h, { op: 'source-in' }); }
    shot(c, A, w, h); c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); path(c, e); c.fill(); c.restore(); if (x) shot(c, x.canvas, w, h, { op: 'lighter' });
  }
  function small(name, img, W, H) {
    let sw = img.width, sh = img.height, src = img, n = 0; W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
    while (sw > 2 * W || sh > 2 * H) {
      sw = Math.max(W, Math.ceil(sw / 2)); sh = Math.max(H, Math.ceil(sh / 2));
      const x = scratch(name + 'h' + n++, sw, sh); x.drawImage(src, 0, 0, sw, sh); src = x.canvas;
    }
    if (sw === W && sh === H) return src;
    const x = scratch(name + 'h' + n, W, H); x.drawImage(src, 0, 0, W, H); return x.canvas;
  }
  function moving(c, w, h, reach, way, paint, round) {
    const u = unitOf(c), far = reach * u;
    if (!(far > 1.2)) { paint(c); return; }
    const W = round ? Math.hypot(w, h) : w, H = round ? W : h; let d = 1;
    while (far / d > 14 && Math.max(W, H) * u / d > 1100) d *= 2;
    const k = u / d, x = scratch('mv', W * k, H * k), cw = x.canvas.width, ch = x.canvas.height;
    x.save(); x.scale(cw / W, ch / H); x.translate((W - w) / 2, (H - h) / 2); paint(x); x.restore();
    let src = x.canvas; const n = Math.min(5, Math.ceil(Math.log2(far / d)) || 1);
    for (let i = 1; i <= n; i++) {
      const y = scratch(i % 2 ? 'mva' : 'mv', cw, ch); y.globalCompositeOperation = 'lighter'; y.globalAlpha = 0.5; y.drawImage(src, 0, 0);
      y.translate(cw / 2, ch / 2); y.scale(cw / W, ch / H); way(y, Math.pow(2, -i)); y.drawImage(src, -W / 2, -H / 2, W, H);
      src = y.canvas;
    }
    c.drawImage(src, (w - W) / 2, (h - H) / 2, W, H);
  }
  const grow = z => (x, f) => { const k = Math.exp(z * f); x.scale(k, k); };
  function blurred(name, img, w, h, r, unit) {
    const px = r * unit, q = Math.min(1, 5 / Math.max(5, px)), sw = Math.max(8, Math.round(w * unit * q)), sh = Math.max(8, Math.round(h * unit * q)), m = 8, W = sw + 2 * m, H = sh + 2 * m, d = 0.29 * px * q;
    const a = small(name, img, sw, sh), b = scratch(name + '1', W, H); let src = b.canvas; b.translate(m, m); shot(b, a, sw, sh, { tile: true });
    for (let k = 0; k < 6; k++) { const y = scratch(name + (k % 2 ? '1' : '2'), W, H), t = k * PI / 6, X = Math.cos(t) * d, Y = Math.sin(t) * d; y.globalCompositeOperation = 'lighter'; y.globalAlpha = 0.5; y.drawImage(src, X, Y); y.drawImage(src, -X, -Y); src = y.canvas; }
    const z = scratch(name + '3', sw, sh); z.drawImage(src, -m, -m); return z.canvas;
  }
  function coloured(c, X, w, h, parts, base, a) {
    if (!X || !(a > 0)) return;
    const u = unitOf(c), z = Math.min(1, 1280 / Math.max(w * u, h * u)), on = (name, fill) => { const x = scratch(name, w * u * z, h * u * z); if (fill) { x.fillStyle = fill; x.fillRect(0, 0, x.canvas.width, x.canvas.height); } x.scale(x.canvas.width / w, x.canvas.height / h); return x; };
    let x = on('q'); for (let i = 0; i < 4; i++) shot(x, X, w, h);
    const y = on('k'); shot(y, x.canvas, w, h); shot(y, x.canvas, w, h); const solid = y.canvas, sum = on('t', '#000');
    parts.forEach(q => { x = on('q', '#000'); shot(x, solid, w, h); x.globalCompositeOperation = 'multiply'; x.fillStyle = q[0]; x.fillRect(0, 0, w, h); shot(sum, x.canvas, w, h, Object.assign({ op: 'lighter' }, q[1])); });
    const m = on('m'), at = parts[base][1]; parts.forEach((q, i) => { if (i !== base) shot(m, X, w, h, Object.assign({ op: 'lighter' }, q[1])); });
    if (at.tile) { x = on('q'); shot(x, solid, w, h, Object.assign({ op: 'lighter' }, at)); }
    shot(m, at.tile ? x.canvas : solid, w, h, Object.assign({ op: 'destination-out' }, at.tile ? null : at)); shot(m, X, w, h, Object.assign({ op: 'lighter' }, at)); shot(sum, m.canvas, w, h, { op: 'destination-in' });
    shot(c, sum.canvas, w, h, { a: a, op: 'lighter' });
  }
  function face(c, img, w, h, at, shade, op) {
    if (!img) return;
    const x = sheet(c, w, h), N = Math.max(24, Math.min(320, Math.round(Math.abs(at(1).x - at(0).x) * unitOf(c) / 3))), iw = img.width, ih = img.height;
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < N; i++) {
      const a = at(i / N), b = at((i + 1) / N), dx = b.x - a.x; if (!(dx > 0.01)) continue;
      const k = (a.k + b.k) / 2; x.drawImage(img, i * iw / N, 0, iw / N, ih, a.x, h / 2 - k * h / 2, dx + (i === N - 1 ? 0.7 : 0), k * h);
    }
    if (shade > 0) { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = Math.min(1, shade); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); }
    c.save(); if (op) c.globalCompositeOperation = op; c.drawImage(x.canvas, 0, 0, w, h); c.restore();
  }
  function wash(c, w, h, colour, a, op) { if (!(a > 0)) return; c.save(); c.globalAlpha *= Math.min(1, a); if (op) c.globalCompositeOperation = op; c.fillStyle = colour; c.fillRect(0, 0, w, h); c.restore(); }
  function glow(c, x, y, r, a, stops, op) {
    if (!(a > 0) || !(r > 0)) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(s => g.addColorStop(s[0], s[1]));
    c.save(); c.globalAlpha *= Math.min(1, a); c.globalCompositeOperation = op || 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore();
  }

  const K = {};
  K.none = (c, p, A, B, w, h) => shot(c, p < 0.5 ? A : B, w, h);
  K.crossfade = (c, p, A, B, w, h) => fade(c, A, B, w, h, p);
  const dip = colour => (c, p, A, B, w, h) => { shot(c, p < 0.5 ? A : B, w, h); wash(c, w, h, colour, 1 - Math.abs(2 * p - 1)); };
  K.dipblack = dip('#000000'); K.dipwhite = dip('#ffffff');
  K.dissolve = (c, p, A, B, w, h) => reveal(c, A, B, w, h, p, (x, e) => {
    const g = Math.max(w, h) / 16, nx = Math.ceil(w / g), ny = Math.ceil(h / g); let i = 0;
    for (let yy = 0; yy <= ny; yy++) for (let xx = 0; xx <= nx; xx++) {
      const t = rnd(++i) * 0.45, r = g * 0.78 * soft(span(e, t, t + 0.55)); if (r <= 0) continue;
      const X = (xx + (yy % 2) / 2) * g, Y = yy * g; x.moveTo(X + r, Y); x.arc(X, Y, r, 0, TAU);
    }
  });
  K.bright = (c, p, A, B, w, h) => {
    const up = Math.pow(span(p, 0, 0.5), 2), down = 1 - out(span(p, 0.5, 1)), b = soft(span(p, 0.34, 0.62)), l = p < 0.5 ? up : down;
    fade(c, A, B, w, h, b); shot(c, A, w, h, { op: 'lighter', a: 0.95 * l * (1 - b) }); shot(c, B, w, h, { op: 'lighter', a: 0.95 * l * b });
    wash(c, w, h, '#fff', 0.3 * l);
  };
  K.blur = (c, p, A, B, w, h) => {
    const l = hump(p), b = soft(span(p, 0.32, 0.68)), r = 0.05 * Math.max(w, h) * l, u = unitOf(c), s = 1 + 0.08 * l;
    if (l < 0.004) { shot(c, p < 0.5 ? A : B, w, h); return; }
    fade(c, A && b < 1 ? blurred('ba', A, w, h, r, u) : null, B && b > 0 ? blurred('bb', B, w, h, r, u) : null, w, h, b, { s: s }, { s: s });
  };
  const slide = (dx, dy) => (c, p, A, B, w, h) => {
    const e = io(p), x = dx * (1 - e) * w, y = dy * (1 - e) * h;
    shot(c, A, w, h); cut(c, x, y, w, h);
    const n = 0.09 * (dx ? w : h), a = 0.42 * hump(p);
    if (a > 0) {
      const g = dx ? c.createLinearGradient(dx > 0 ? x : x + w, 0, dx > 0 ? x - n : x + w + n, 0) : c.createLinearGradient(0, dy > 0 ? y : y + h, 0, dy > 0 ? y - n : y + h + n);
      g.addColorStop(0, 'rgba(0,0,0,' + a.toFixed(4) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g;
      if (dx) c.fillRect(dx > 0 ? x - n : x + w, 0, n, h); else c.fillRect(0, dy > 0 ? y - n : y + h, w, n);
      c.restore();
    }
    shot(c, B, w, h, { x: x, y: y, op: 'lighter' });
  };
  K.slideleft = slide(1, 0); K.slideright = slide(-1, 0); K.slideup = slide(0, 1); K.slidedown = slide(0, -1);
  const push = (dx, dy) => (c, p, A, B, w, h) => { const e = io(p); shot(c, A, w, h, { x: -dx * e * w, y: -dy * e * h, op: 'lighter' }); shot(c, B, w, h, { x: dx * (1 - e) * w, y: dy * (1 - e) * h, op: 'lighter' }); };
  K.pushleft = push(1, 0); K.pushright = push(-1, 0); K.pushup = push(0, 1);
  K.whip = (c, p, A, B, w, h) => {
    const l = hump(p), e0 = io5(clamp(p - 0.07 * l)), n = io5(clamp(p + 0.07 * l)) - e0, W = w * (1 + Math.ceil(n * 4) / 4);
    moving(c, W, h, n * w, (x, f) => x.translate(-n * w * f, 0), x => { shot(x, A, w, h, { x: -e0 * w, op: 'lighter' }); shot(x, B, w, h, { x: (1 - e0) * w, op: 'lighter' }); });
  };
  const zoom = dir => (c, p, A, B, w, h) => {
    const Z = 1.3, l = hump(p), q0 = io5(clamp(p - 0.04 * l)), q1 = io5(clamp(p + 0.04 * l)), q = dir > 0 ? q0 : q1, z = Z * (q1 - q0), b = soft(span(p, 0.45, 0.55));
    moving(c, w, h, z * Math.max(w, h) / 2, grow(z), x => fade(x, A, B, w, h, b, { s: Math.exp(dir * Z * q), tile: dir < 0 }, { s: Math.exp(dir * Z * (q - 1)), tile: dir > 0 }));
  };
  K.zoomin = zoom(1); K.zoomout = zoom(-1);
  K.zoomblur = (c, p, A, B, w, h) => {
    const l = hump(p), s = p < 0.5 ? 1 + 0.6 * inn(2 * p) : 1 + 0.6 * (1 - out(2 * p - 1)), b = soft(span(p, 0.42, 0.58)), z = 0.42 * l * l;
    moving(c, w, h, z * Math.max(w, h) / 2, grow(z), x => fade(x, A, B, w, h, b, { s: s }, { s: s }));
  };
  K.spin = (c, p, A, B, w, h) => {
    const R = 2.2, l = hump(p), b = soft(span(p, 0.42, 0.58)), s = 1 + 0.3 * l, q0 = io5(clamp(p - 0.045 * l)), q1 = io5(clamp(p + 0.045 * l)), t = R * (q1 - q0);
    moving(c, w, h, t * Math.max(w, h) / 2, (x, f) => x.rotate(t * f), x => fade(x, A, B, w, h, b, { r: R * q0, s: s, tile: true }, { r: R * (q0 - 1), s: s, tile: true }), true);
  };
  const SWIRL = 'vec2 d = xy + 0.5 - res * 0.5; float t = pow(max(1.0 - length(d) / u_m, 0.0), 1.6), c = cos(u_turn * t), n = sin(u_turn * t); return vec2(d.x * c + d.y * n, d.y * c - d.x * n) / (1.0 + u_grow * t) + res * 0.5 - 0.5;';
  const swirl = (X, turn, grow) => FM.glWarp && X.width > 1 ? FM.glWarp.run(X, X.width, X.height, SWIRL, { m: Math.hypot(X.width, X.height) / 2, turn: turn, grow: grow }, { edges: 3, smooth: 1 }) : null;
  K.wormhole = (c, p, A, B, w, h) => {
    const l = p < 0.5 ? inn(2 * p) : 1 - out(2 * p - 1), dir = p < 0.5 ? 1 : -1, b = soft(span(p, 0.42, 0.58)), M = Math.hypot(w, h) / 2, N = M < 300 ? 22 : Math.min(72, 22 + Math.round(140 * l)); let X = b < 1 ? A : B;
    if (l <= 0) { shot(c, p < 0.5 ? A : B, w, h); return; }
    if (b > 0 && b < 1) { const x = sheet(c, w, h); fade(x, A, B, w, h, b); X = x.canvas; }
    const one = M < 300 ? null : swirl(X, dir * 4.6 * l, 0.9 * l);
    if (one) shot(c, one, w, h); else for (let i = N; i >= 1; i--) {
      const r = M * i / N, q = M * (i - 1) / N, t = Math.pow(1 - (i - 1) / N, 1.6), s = 1 + 0.9 * l * t;
      c.save(); c.beginPath(); c.arc(w / 2, h / 2, r, 0, TAU); if (q > 0) { c.moveTo(w / 2 + q, h / 2); c.arc(w / 2, h / 2, q, 0, TAU); } c.clip('evenodd');
      shot(c, X, w, h, { r: dir * 4.6 * l * t, s: s, tile: r / s, op: 'lighter' }); c.restore();
    }
    glow(c, w / 2, h / 2, M * 0.5 * l, 0.5 * l, [[0, '#ffffff'], [0.25, 'rgba(190,220,255,.6)'], [1, 'rgba(120,160,255,0)']]);
  };
  K.pop = (c, p, A, B, w, h) => {
    const s = Math.max(0, mix(0.12, 1, back(span(p, 0.06, 1)))), a = span(p, 0.04, 0.2);
    shot(c, A, w, h, { s: 1 - 0.06 * hump(p), tile: true }); cut(c, w / 2 * (1 - s), h / 2 * (1 - s), w * s, h * s, a); shot(c, B, w, h, { s: s, a: a, op: 'lighter' });
  };
  K.punch = (c, p, A, B, w, h) => {
    const l = p < 0.42 ? inn(span(p, 0, 0.42)) : 1 - back(span(p, 0.42, 1)), s = 1 + 0.55 * Math.max(-0.05, l), z = 0.16 * Math.max(0, l);
    moving(c, w, h, z * Math.max(w, h) / 2, grow(z), x => shot(x, p < 0.42 ? A : B, w, h, { s: s, tile: s < 1 }));
  };
  K.squeeze = (c, p, A, B, w, h) => { const e = io(p); if (e < 1) shot(c, A, w, h, { sx: 1 - e, x: -w / 2 * e, op: 'lighter' }); if (e > 0) shot(c, B, w, h, { sx: e, x: w / 2 * (1 - e), op: 'lighter' }); };
  const shape = (path, ease) => (c, p, A, B, w, h) => reveal(c, A, B, w, h, (ease || io)(p), (x, e) => path(x, e, w, h));
  K.wiperight = shape((x, e, w, h) => x.rect(0, 0, w * e, h));
  K.wipeup = shape((x, e, w, h) => x.rect(0, h * (1 - e), w, h * e));
  K.split = shape((x, e, w, h) => x.rect(w / 2 * (1 - e), 0, w * e, h));
  K.clock = shape((x, e, w, h) => { const r = Math.hypot(w, h); x.moveTo(w / 2, h / 2); x.arc(w / 2, h / 2, r, -PI / 2, -PI / 2 + TAU * Math.min(e, 0.9999)); x.closePath(); });
  K.iris = shape((x, e, w, h) => { const r = Math.hypot(w, h) / 2 * e; x.moveTo(w / 2 + r, h / 2); x.arc(w / 2, h / 2, r, 0, TAU); });
  K.box = shape((x, e, w, h) => x.rect(w / 2 * (1 - e), h / 2 * (1 - e), w * e, h * e));
  const poly = (x, pts) => { pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); };
  K.diamond = shape((x, e, w, h) => poly(x, [[w / 2, h / 2 - h * e], [w / 2 + w * e, h / 2], [w / 2, h / 2 + h * e], [w / 2 - w * e, h / 2]]));
  const HEART = Array.from({ length: 61 }, (_, i) => { const t = i / 60, u = 1 - t; return [3 * u * t * (0.52 * u + 0.75 * t), -0.24 * u * u * u - 1.68 * u * u * t + 0.06 * u * t * t + 0.5 * t * t * t]; });
  function heartFor(w, h) {
    const wide = y => { let m = 0; for (let i = 1; i < 61; i++) { const a = HEART[i - 1], b = HEART[i]; if ((a[1] - y) * (b[1] - y) <= 0) m = Math.max(m, Math.min(a[0], b[0])); } return m; };
    let s = h / 0.42; for (let n = 0; n < 60 && !(wide(h / 2 / s - 0.03) >= w / 2 / s && wide(-h / 2 / s - 0.03) >= w / 2 / s); n++) s *= 1.03;
    return s * 1.02;
  }
  K.heart = shape((x, e, w, h) => {
    const s = heartFor(w, h) * Math.pow(e, 1.7), X = w / 2, Y = h / 2 + s * 0.03;
    x.moveTo(X, Y + s * 0.5); x.bezierCurveTo(X - s * 0.75, Y + s * 0.02, X - s * 0.52, Y - s * 0.56, X, Y - s * 0.24); x.bezierCurveTo(X + s * 0.52, Y - s * 0.56, X + s * 0.75, Y + s * 0.02, X, Y + s * 0.5); x.closePath();
  }, p => p);
  K.star = shape((x, e, w, h) => {
    const R = Math.hypot(w, h) * 1.22 * Math.pow(e, 1.6), pts = [];
    for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.42 : R, t = -PI / 2 + i * PI / 5 + 0.5 * (1 - e); pts.push([w / 2 + r * Math.cos(t), h / 2 + r * Math.sin(t)]); }
    poly(x, pts);
  }, p => p);
  K.blinds = (c, p, A, B, w, h) => reveal(c, A, B, w, h, p, (x, e) => { const n = Math.max(6, Math.round(10 * h / Math.max(w, h))), s = h / n; for (let i = 0; i < n; i++) { const q = io(span(e, i / n * 0.3, 0.7 + i / n * 0.3)); if (q > 0) x.rect(0, i * s, w, s * q + (q >= 1 ? 0.5 : 0)); } });
  K.softwipe = (c, p, A, B, w, h) => {
    const f = 0.42 * w, x0 = -f + (w + f) * io(p), slope = (x, op) => { const g = x.createLinearGradient(x0, 0, x0 + f, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalCompositeOperation = op; x.fillStyle = g; x.fillRect(0, 0, w, h); };
    shot(c, A, w, h); c.save(); slope(c, 'destination-out'); c.restore();
    const x = sheet(c, w, h); shot(x, B, w, h); slope(x, 'destination-in'); shot(c, x.canvas, w, h, { op: 'lighter' });
  };
  K.blocks = (c, p, A, B, w, h) => reveal(c, A, B, w, h, p, (x, e) => {
    const g = Math.min(w, h) / 6, nx = Math.ceil(w / g), ny = Math.ceil(h / g), sx = w / nx, sy = h / ny;
    for (let i = 0; i < nx * ny; i++) { const t = rnd(i + 77) * 0.6, q = out(span(e, t, t + 0.4)); if (q <= 0) continue; const X = (i % nx + 0.5) * sx, Y = (Math.floor(i / nx) + 0.5) * sy, m = q >= 1 ? 0.5 : 0; x.rect(X - sx / 2 * q, Y - sy / 2 * q, sx * q + m, sy * q + m); }
  });
  const turned = (w, ang, axis, deep) => u => {
    const s = Math.sin(ang), q = Math.cos(ang), d = 2.4 * w, o = u * w - w / 2, X = o * q + deep * s, z = deep * q - o * s - deep, k = d / (d - z); return { x: axis + X * k, k: k };
  };
  function around(c, p, A, B, w, h) {
    if (!A || !B) return;
    const u = unitOf(c), r = 0.08 * Math.max(w, h), a = span(p, 0, 0.12) * span(1 - p, 0, 0.12), b = soft(p), o = { s: 1.2, op: 'lighter' };
    shot(c, blurred('ba', A, w, h, r, u), w, h, Object.assign({ a: a * (1 - b) }, o)); shot(c, blurred('bb', B, w, h, r, u), w, h, Object.assign({ a: a * b }, o)); wash(c, w, h, '#000', 0.42, 'source-atop');
  }
  K.cube = (c, p, A, B, w, h) => {
    const t = io(p) * PI / 2; if (p <= 0 || t <= 0) { shot(c, A, w, h); return; } if (t >= PI / 2 - 1e-6) { shot(c, B, w, h); return; }
    const a = () => face(c, A, w, h, turned(w, -t, w / 2, w / 2), 0.5 * (1 - Math.cos(t))), b = () => face(c, B, w, h, turned(w, PI / 2 - t, w / 2, w / 2), 0.5 * (1 - Math.sin(t)));
    around(c, p, A, B, w, h); if (t < PI / 4) { b(); a(); } else { a(); b(); }
  };
  K.flip = (c, p, A, B, w, h) => {
    const t = io(p) * PI; if (t <= 1e-6) { shot(c, A, w, h); return; } if (t >= PI - 1e-6) { shot(c, B, w, h); return; }
    around(c, p, A, B, w, h); if (t < PI / 2) face(c, A, w, h, turned(w, t, w / 2, 0), 0.4 * Math.sin(t)); else face(c, B, w, h, turned(w, t - PI, w / 2, 0), 0.4 * Math.sin(t));
  };
  K.swing = (c, p, A, B, w, h) => {
    const t = (1 - io(p)) * PI / 2; if (t >= PI / 2 - 1e-6) { shot(c, A, w, h); return; } if (t <= 1e-6) { shot(c, B, w, h); return; }
    const s = Math.sin(t), q = Math.cos(t), d = 2.4 * w, at = u => { const k = d / (d - u * w * s * 0.55); return { x: u * w * q * k, k: k }; };
    shot(c, A, w, h); cut(c, 0, 0, at(1).x, h); face(c, B, w, h, at, 0.45 * s, 'destination-over');
  };
  K.curl = (c, p, A, B, w, h) => {
    const e = io(p); if (e <= 0) { shot(c, A, w, h); return; } if (e >= 1) { shot(c, B, w, h); return; }
    const th = 0.32 * (1 - e * 0.6), nx = Math.cos(th), ny = Math.sin(th), far = w * nx + h * ny, f = far * (1 - e * 1.02), L = 2 * (w + h), px = nx * f, py = ny * f, tx = -ny, ty = nx;
    const half = (x, side, k) => poly(x, [[px + nx * k + tx * L, py + ny * k + ty * L], [px + nx * k - tx * L, py + ny * k - ty * L], [px - tx * L + nx * side * L, py - ty * L + ny * side * L], [px + tx * L + nx * side * L, py + ty * L + ny * side * L]]);
    c.save(); c.beginPath(); half(c, 1, -0.5); c.clip(); shot(c, B, w, h);
    if (!A) { c.restore(); return; }
    const n = 0.16 * w, g = c.createLinearGradient(px, py, px + nx * n, py + ny * n); g.addColorStop(0, 'rgba(0,0,0,' + (0.5 * hump(e)).toFixed(4) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, w, h); c.restore();
    const x = sheet(c, w, h), m = 0.2 * w, s = x.createLinearGradient(px, py, px + nx * m, py + ny * m); shot(x, A, w, h); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(247,243,234,.72)'; x.fillRect(0, 0, w, h);
    s.addColorStop(0, 'rgba(0,0,0,.34)'); s.addColorStop(0.35, 'rgba(255,255,255,.25)'); s.addColorStop(1, 'rgba(0,0,0,.1)'); x.fillStyle = s; x.fillRect(0, 0, w, h);
    c.save(); c.beginPath(); half(c, -1, 0); c.clip(); shot(c, A, w, h);
    c.translate(px, py); c.rotate(th); c.scale(-1, 1); c.rotate(-th); c.translate(-px, -py);
    c.drawImage(x.canvas, 0, 0, w, h); c.restore();
  };
  function bands(c, img, w, h, n, off, a) {
    if (!img || !(a > 0)) return; const ih = img.height; c.save(); c.globalAlpha *= a; c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { const o = off(i), y = i * h / n, s = i * ih / n; for (let k = -1; k < 2; k++) if (!k || (o > 0 ? k < 0 : o < 0 ? k > 0 : false)) c.drawImage(img, 0, s, img.width, ih / n, o + k * w, y, w, h / n); }
    c.restore();
  }
  K.glitch = (c, p, A, B, w, h) => {
    const l = hump(p), T = Math.floor(p * 18); if (l < 0.02) { shot(c, p < 0.5 ? A : B, w, h); return; }
    const X = rnd(T + 5) < span(p, 0.25, 0.75) ? B : A, N = 14; if (!X) return;
    bands(c, X, w, h, N, i => rnd(T * 41 + i) < 0.35 + 0.4 * l ? (rnd(T * 97 + i) - 0.5) * 0.42 * w * l : 0, 1);
    for (let i = 0; i < 7; i++) { const q = rnd(T * 13 + i); if (q > 0.75 * l + 0.1) continue; wash2(c, rnd(T * 7 + i) * w, rnd(T * 11 + i * 3) * h, w * (0.1 + 0.35 * rnd(T * 3 + i)), h * (0.008 + 0.03 * rnd(T + i * 9)), ['#19f0e2', '#ff2bd0', '#ffffff'][i % 3], 0.6 * l); }
  };
  function wash2(c, x, y, ww, hh, colour, a) { c.save(); c.globalAlpha *= a; c.globalCompositeOperation = 'screen'; c.fillStyle = colour; c.fillRect(x - ww / 2, y, ww, hh); c.restore(); }
  K.rgbsplit = (c, p, A, B, w, h) => {
    const l = Math.pow(hump(p), 0.8), X = p < 0.5 ? A : B; if (!X || l < 0.01) { shot(c, X, w, h); return; }
    const o = 0.07 * w * l, y = 0.012 * h * l * Math.sin(p * 40), z = 1 + 0.17 * l, q = Math.min(1, l / 0.2);
    coloured(c, X, w, h, [['#f00', { x: -o, y: y, s: z }], ['#0f0', { s: z }], ['#00f', { x: o, y: -y, s: z }]], 1, q);
    shot(c, X, w, h, { s: z, a: 1 - q, op: 'lighter' });
  };
  K.pixelate = (c, p, A, B, w, h) => {
    const l = hump(p), b = soft(span(p, 0.42, 0.58)), n = Math.round(Math.exp(mix(Math.log(Math.max(w, h) * unitOf(c)), Math.log(11), Math.pow(l, 0.55)))), u = n / Math.max(w, h);
    if (l < 0.02) { shot(c, p < 0.5 ? A : B, w, h); return; }
    const small = (nm, img) => { if (!img) return null; const x = scratch(nm, w * u, h * u); x.drawImage(img, 0, 0, x.canvas.width, x.canvas.height); return x.canvas; };
    c.save(); c.imageSmoothingEnabled = false; fade(c, b < 1 ? small('pa', A) : null, b > 0 ? small('pb', B) : null, w, h, b); c.restore();
  };
  K.datamosh = (c, p, A, B, w, h) => {
    const g = Math.max(w, h) / 16, nx = Math.ceil(w / g), ny = Math.ceil(h / g);
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = j * nx + i, R = Math.floor(j / 2) * 31 + Math.floor((i + rnd(Math.floor(j / 2) + 71) * 3) / 3), t = 0.3 + 0.3 * rnd(R + 301) + 0.12 * rnd(n + 7), old = p < t, X = old ? A : B; if (!X) continue;
      const q = old ? inn(clamp(p / t)) * 0.9 + 0.1 * soft(clamp(p / t)) : Math.pow(1 - span(p, t, Math.min(1, t + 0.42)), 3), fx = (0.12 + 0.3 * rnd(R)) * (rnd(R + 11) < 0.8 ? 1 : -1) * q, fy = (rnd(R + 23) - 0.5) * 0.24 * q;
      const x = i * g, y = j * g, ww = Math.min(g, w - x), hh = Math.min(g, h - y), kx = X.width / w, ky = X.height / h, sw = ww * (1 - 0.8 * q), sh = hh * (1 - 0.35 * q);
      const sx = Math.max(0, Math.min(w - sw, x - fx * w)), sy = Math.max(0, Math.min(h - sh, y - fy * h));
      c.drawImage(X, sx * kx, sy * ky, sw * kx, sh * ky, x, y, ww, hh);
    }
    c.restore();
  };
  K.vhs = (c, p, A, B, w, h) => {
    const l = hump(p), T = Math.floor(p * 24), b = soft(span(p, 0.4, 0.6)); if (l < 0.02) { shot(c, p < 0.5 ? A : B, w, h); return; }
    const off = i => w * l * (0.02 * Math.sin(i * 0.9 + T) + (Math.abs(i / 40 - (p * 1.6 % 1)) < 0.07 ? 0.16 * (rnd(T * 5 + i) - 0.3) : 0));
    bands(c, A, w, h, 40, off, 1 - b); bands(c, B, w, h, 40, off, b);
    for (let i = 0; i < 46; i++) { const y = ((p * 1.6 % 1) + (rnd(T * 17 + i) - 0.5) * 0.14) * h; wash2(c, rnd(T * 19 + i) * w, y, w * (0.02 + 0.12 * rnd(T * 23 + i)), Math.max(1, h * 0.0035), '#fff', 0.8 * l); }
    for (let y = 0; y < h; y += Math.max(3, h / 160)) wash3(c, w, y, Math.max(1, h / 420), 0.12 * l);
  };
  function wash3(c, w, y, hh, a) { c.save(); c.globalAlpha *= a; c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#000'; c.fillRect(0, y, w, hh); c.restore(); }
  K.shake = (c, p, A, B, w, h) => {
    const l = hump(p), m = Math.min(w, h), g = 0.14 * m, at = q => ({ x: 0.09 * m * l * Math.sin(q * 61) + shiver[0] * m / 100, y: 0.075 * m * l * Math.sin(q * 47 + 1.3) + shiver[1] * m / 100, r: 0.05 * l * Math.sin(q * 39 + 0.4) + shiver[2] * PI / 180, s: 1 + 0.2 * l, tile: true });
    const a = at(p - 0.014), b = at(p + 0.014), dx = b.x - a.x, dy = b.y - a.y;
    c.save(); c.translate(-g, -g);
    moving(c, w + 2 * g, h + 2 * g, Math.hypot(dx, dy), (x, f) => x.translate(dx * f, dy * f), x => { x.save(); x.translate(g, g); shot(x, p < 0.5 ? A : B, w, h, a); x.restore(); });
    c.restore();
  };
  let snow = null;
  K.static = (c, p, A, B, w, h) => {
    const l = 1.25 * Math.pow(hump(p), 2.6), T = Math.floor(p * 26); shot(c, p < 0.5 ? A : B, w, h); if (l < 0.004) return;
    if (!snow) { snow = document.createElement('canvas'); snow.width = snow.height = 128; const x = snow.getContext('2d'); for (let i = 0; i < 128 * 64; i++) { const v = Math.round(255 * rnd(i + 4001)); x.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; x.fillRect((i % 64) * 2, Math.floor(i / 64), 2, 1); } }
    const s = Math.max(w, h) / 2.2; c.save(); c.globalAlpha *= Math.min(1, l); c.imageSmoothingEnabled = false;
    for (let y = -rnd(T) * s; y < h; y += s) for (let x = -rnd(T + 50) * s; x < w; x += s) c.drawImage(snow, x, y, s, s);
    c.restore();
  };
  K.stutter = (c, p, A, B, w, h) => {
    const at = [0.16, 0.24, 0.36, 0.42, 0.52, 0.57, 0.65, 0.69, 0.76]; let n = 0; while (n < at.length && p >= at[n]) n++;
    const t0 = n ? at[n - 1] : 0, z = n ? Math.max(0, 1 - (p - t0) / 0.07) : 0; shot(c, n % 2 ? B : A, w, h, { s: 1 + 0.07 * z });
  };
  K.flash = (c, p, A, B, w, h) => {
    const l = p < 0.3 ? Math.pow(p / 0.3, 2.2) : Math.pow(1 - span(p, 0.3, 1), 2.4), X = p < 0.3 ? A : B;
    shot(c, X, w, h); shot(c, X, w, h, { op: 'lighter', a: l }); wash(c, w, h, '#fff', Math.pow(l, 1.4));
  };
  K.lightleak = (c, p, A, B, w, h) => {
    const l = hump(p), M = Math.max(w, h), b = soft(span(p, 0.36, 0.64)), q = io(p); fade(c, A, B, w, h, b);
    [[-0.45, 0.2, 0.62, '#ff5a1f', 0.95], [-0.2, 0.75, 0.5, '#ff2466', 0.8], [-0.62, 0.55, 0.42, '#ffb347', 0.95], [0.02, 0.4, 0.26, '#ffe6a8', 0.75]].forEach((g, i) => glow(c, (g[0] + 1.35 * q + 0.05 * Math.sin(p * 9 + i * 2)) * w, (g[1] + 0.09 * Math.sin(p * 6 + i)) * h, g[2] * M, g[4] * Math.pow(l, 0.8), [[0, g[3]], [0.4, g[3] + '88'], [1, g[3] + '00']]));
    wash(c, w, h, '#ffd9a0', 0.22 * l * l, 'lighter');
  };
  K.burst = (c, p, A, B, w, h) => {
    const l = hump(p), M = Math.hypot(w, h), b = soft(span(p, 0.44, 0.56)); fade(c, A, B, w, h, b, { s: 1 + 0.12 * l }, { s: 1 + 0.12 * l }); if (l < 0.01) return;
    c.save(); c.globalCompositeOperation = 'lighter'; c.translate(w / 2, h / 2); c.rotate(p * 0.9);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, M * 0.62); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(1, 'rgba(255,196,92,0)'); c.fillStyle = g; c.globalAlpha *= 0.85 * l;
    for (let i = 0; i < 18; i++) { const t = i * TAU / 18, a = 0.05 + 0.1 * rnd(i + 21); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(t - a) * M, Math.sin(t - a) * M); c.lineTo(Math.cos(t + a) * M, Math.sin(t + a) * M); c.closePath(); c.fill(); }
    c.restore(); glow(c, w / 2, h / 2, M * 0.7 * l, l, [[0, '#ffffff'], [0.3, 'rgba(255,244,214,.9)'], [1, 'rgba(255,214,140,0)']]);
  };
  K.filmburn = (c, p, A, B, w, h) => {
    const M = Math.hypot(w, h), e = Math.pow(p, 1.5), holes = [[0.36, 0.58, 0, 1.15, 5], [0.78, 0.22, 0.16, 1.0, 17], [0.7, 0.86, 0.3, 0.9, 29]];
    const blob = (x, q, more) => {
      const z = span(e, q[2], 1); if (z <= 0) return; const R = M * q[3] * Math.pow(z, 0.85) + more * Math.min(1, z * 9), N = 44;
      for (let i = 0; i <= N; i++) { const t = i / N * TAU, r = Math.max(0, R * (0.82 + 0.1 * Math.sin(t * 3 + q[4]) + 0.06 * Math.sin(t * 7 + q[4] * 2 + p * 3) + 0.035 * Math.sin(t * 13 + q[4] * 3 - p * 5))), X = q[0] * w + r * Math.cos(t), Y = q[1] * h + r * Math.sin(t); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); }
      x.closePath();
    };
    const all = more => { c.beginPath(); holes.forEach(q => blob(c, q, more)); }, u = Math.max(w, h) * hump(Math.min(1, p * 1.05) * 0.96 + 0.02);
    shot(c, A, w, h); glow(c, holes[0][0] * w, holes[0][1] * h, M * 0.9, 0.55 * span(p, 0, 0.25), [[0, '#ff9a3c'], [0.5, 'rgba(255,90,20,.5)'], [1, 'rgba(120,20,0,0)']], 'lighter');
    [[0.05, 'rgba(60,18,4,.35)'], [0.038, 'rgba(48,12,2,.6)'], [0.026, '#7a2206'], [0.018, '#e8560f'], [0.011, '#ffab2e'], [0.005, '#fff2b8']].forEach(r => { c.fillStyle = r[1]; all(r[0] * u); c.fill(); });
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; all(0); c.fill(); c.restore();
    c.save(); all(0.002 * u); c.clip(); wash(c, w, h, '#fffaf0', 1 - soft(span(p, 0.18, 0.72)), 'destination-over'); shot(c, B, w, h, { op: 'destination-over' }); c.restore();
  };
  K.lensflare = (c, p, A, B, w, h) => {
    const l = hump(p), x = mix(-0.15, 1.15, io(p)) * w, y = mix(0.3, 0.42, p) * h, M = Math.max(w, h), f = 0.3 * w; reveal(c, A, B, w, h, clamp(io(p)), (z, e) => z.rect(0, 0, (e * 1.3 - 0.15) * w > 0 ? Math.min(w, (e * 1.3 - 0.15) * w) : 0, h));
    glow(c, x, y, f + M * 0.32, l, [[0, '#ffffff'], [0.12, 'rgba(255,250,232,.95)'], [0.4, 'rgba(255,196,110,.45)'], [1, 'rgba(255,150,60,0)']]);
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= 0.8 * l; const g = c.createLinearGradient(x - M * 0.7, 0, x + M * 0.7, 0); g.addColorStop(0, 'rgba(120,180,255,0)'); g.addColorStop(0.5, 'rgba(214,234,255,1)'); g.addColorStop(1, 'rgba(120,180,255,0)'); c.fillStyle = g; c.fillRect(x - M * 0.7, y - h * 0.004, M * 1.4, h * 0.008); c.restore();
    [[-0.35, 0.05, '#7fd4ff'], [-0.7, 0.08, '#ff9d5c'], [-1.15, 0.035, '#b7ff9c'], [-1.5, 0.11, '#8f9bff']].forEach(q => glow(c, x + (w / 2 - x) * -q[0] * 1.2, y + (h / 2 - y) * -q[0] * 1.6, q[1] * M, 0.4 * l, [[0, q[2] + '55'], [0.8, q[2] + '99'], [1, q[2] + '00']]));
  };

  K.bloom = (c, p, A, B, w, h) => {
    const l = soft(hump(p)), b = soft(span(p, 0.34, 0.66)), u = unitOf(c), r = 0.055 * Math.max(w, h); fade(c, A, B, w, h, b); if (l < 0.01) return;
    const a = A && b < 1 ? blurred('ba', A, w, h, r, u) : null, z = B && b > 0 ? blurred('bb', B, w, h, r, u) : null;
    [0.85, 0.55].forEach(k => { shot(c, a, w, h, { op: 'lighter', a: k * l * (1 - b), s: 1.04 }); shot(c, z, w, h, { op: 'lighter', a: k * l * b, s: 1.04 }); });
  };
  K.bokeh = (c, p, A, B, w, h) => {
    const l = hump(p), M = Math.max(w, h); fade(c, A, B, w, h, soft(span(p, 0.36, 0.64)));
    for (let i = 0; i < 34; i++) {
      const t = rnd(i + 811) * 0.5, z = hump(span(p, t, t + 0.5)), r = M * (0.05 + 0.11 * rnd(i + 91)) * (0.8 + 0.4 * p), col = ['#ffd08a', '#ff8f5a', '#fff0d2', '#ff6f91', '#8fc7ff'][i % 5];
      glow(c, (rnd(i + 401) * 1.2 - 0.1 + 0.16 * (p - 0.5)) * w, (rnd(i + 601) * 1.2 - 0.1 - 0.12 * (p - 0.5)) * h, r, 0.62 * z, [[0, col + '66'], [0.8, col + '88'], [0.92, col + 'cc'], [1, col + '00']]);
    }
    wash(c, w, h, '#ffe2b0', 0.3 * l * l, 'lighter');
  };
  K.prism = (c, p, A, B, w, h) => {
    const l = Math.pow(hump(p), 0.9), b = soft(span(p, 0.4, 0.6)), q = Math.min(1, l / 0.2); if (l < 0.01) { shot(c, p < 0.5 ? A : B, w, h); return; }
    const parts = ['#800000', '#592600', '#265900', '#00661a', '#001a7f', '#000066'].map((k, i) => [k, { s: 1 + l * (0.17 + 0.07 * i), r: (i - 2.5) * 0.022 * l, x: (i - 2.5) * 0.016 * w * l }]);
    coloured(c, A, w, h, parts, 5, q * (1 - b)); coloured(c, B, w, h, parts, 5, q * b); shot(c, p < 0.5 ? A : B, w, h, { a: 1 - q, op: 'lighter' });
  };
  const pose = (keys, q) => {
    let i = 1; while (i < keys.length - 1 && q > keys[i][0]) i++;
    const a = keys[i - 1], b = keys[i], e = (b[5] || soft)(clamp((q - a[0]) / (b[0] - a[0]))); return [1, 2, 3, 4].map(k => mix(a[k], b[k], e));
  };
  const stand = (P, w, h) => { const m = Math.min(w, h) / 100; return { x: (P[0] + shiver[0]) * m, y: (P[1] + shiver[1]) * m, r: (P[2] + shiver[2]) * PI / 180, s: 1 + P[3] / 100, tile: true, wide: true }; };
  const RUM = { much: 0.4, fast: 8 }, CALM = [0, 0, 0], SWINGS = [[0.79, 1.34], [0.89, 1.49], [0.66, 1.14]], ALONG = { shakesides: [1.4, 0, 0], shakeupdown: [0, 1.4, 0], shaketwist: [0.4, 0.4, 2], shakespin: [0.5, 0.5, 2] }; let shiver = CALM;
  const tremble = (id, p, real) => {
    if (!real || !(real.after > 0) || !(p > 0.5) || p >= 2) return CALM;
    const s = p <= 1 ? (p - 0.5) * real.d : real.d / 2 + (p - 1) * real.after, e = RUM.much * soft(clamp(2 * p - 1)) * Math.pow(p <= 1 ? 1 : 2 - p, 1.5), k = 31 * (1 + FM.trIds.indexOf(id));
    return SWINGS.map((f, i) => e * (ALONG[id] || [1, 1, 1])[i] * (i < 2 ? 7 : 1.6) * f.reduce((v, b, j) => v + (j ? 0.38 : 0.62) * Math.sin(TAU * (b * RUM.fast * s + rnd(k + 7 * i + j))), 0));
  };
  function thrown(c, X, w, h, P, Q) {
    if (!X) return;
    const o = stand(P, w, h), n = stand(Q, w, h), k = Math.log(n.s / o.s), r = n.r - o.r, C = Math.exp(k) * Math.cos(r), N = Math.exp(k) * Math.sin(r), bx = n.x - C * o.x + N * o.y, by = n.y - N * o.x - C * o.y;
    const D = (1 - C) * (1 - C) + N * N, one = D > 1e-7, zx = one ? ((1 - C) * bx - N * by) / D : 0, zy = one ? (N * bx + (1 - C) * by) / D : 0, half = Math.hypot(w, h) / 2;
    const way = (x, f) => { if (!one) { x.translate(bx * f, by * f); return; } const z = Math.exp(k * f); x.translate(zx, zy); x.rotate(r * f); x.scale(z, z); x.translate(-zx, -zy); };
    const goes = Math.hypot(n.x - o.x, n.y - o.y), reach = goes + half * (Math.abs(k) + Math.abs(r));
    const fast = Math.abs(r) > 0.2;
    let out = 0; const m = Math.min(w, h), u = unitOf(c);
    for (let i = 1; i <= 8; i++) for (let j = 0; j < 4; j++) {
      const f = i / 8, z = Math.exp(-k * f), cs = z * Math.cos(r * f), sn = z * Math.sin(r * f), X0 = (j & 1 ? w : -w) / 2 - (one ? zx : bx * f), Y0 = (j & 2 ? h : -h) / 2 - (one ? zy : by * f), X1 = one ? zx + cs * X0 + sn * Y0 : X0, Y1 = one ? zy + cs * Y0 - sn * X0 : Y0;
      out = Math.max(out, fast ? Math.hypot(X1, Y1) - half : Math.max(Math.abs(X1) - w / 2, Math.abs(Y1) - h / 2));
    }
    const g = m * ([0.02, 0.1, 0.25, 0.7, 1.6].find(z => z * m >= out + 2 / u && (z > 0.2 || m * u > 200)) || 4);
    c.save(); c.translate(-g, -g); moving(c, w + 2 * g, h + 2 * g, reach, way, x => { x.save(); x.translate(g, g); shot(x, X, w, h, o); x.restore(); }, fast); c.restore();
  }
  const blow = (a, b, over, open) => (c, p, A, B, w, h) => {
    const on = p < 0.5, X = on ? A : B, keys = on ? a : b, q = on ? 2 * p : 2 * p - 1, v = Math.min(open == null ? 0.055 : open, on ? q : 1 - q);
    const z = typeof keys === 'function' ? keys(q) : [pose(keys, clamp(q - v)), pose(keys, clamp(q + v))]; thrown(c, X, w, h, z[0], z[1]); if (over && X) over(c, on, q, w, h, X, keys);
  };
  const REST = [0, 0, 0, 0, 0], DONE = [1, 0, 0, 0, 0], late = p => 1 - Math.pow(1 - p, 4), five = p => Math.pow(p, 5);
  const jolts = (n, x, y, r, s, seed, up) => {
    const o = []; for (let i = 0; i < n; i++) { const e = up ? Math.pow((i + 1) / n, 1.7) : Math.pow(1 - i / n, 1.5), k = i % 2 ? -1 : 1, z = j => 0.55 + 0.45 * rnd(seed + 4 * i + j); o.push([up ? (i + 1) / n : i / n, k * x * e * z(0), (i % 4 < 2 ? 1 : -1) * y * e * z(1), (i % 3 ? k : -k) * r * e * z(2), s * e]); }
    return up ? [REST].concat(o) : o.concat([DONE]);
  };
  const HIT = [[0, 9, -7, -3.2, 40], [0.14, -8, 6, 2.6, 25], [0.28, 6, 5, -1.9, 15], [0.43, -4, -3.5, 1.2, 9], [0.6, 2.4, -2, -0.7, 4.5], [0.79, -1, 0.9, 0.3, 1.5], DONE];
  const WIND = [REST, [0.44, 0, 0, 0, 0], [0.74, -2.6, 2, 1.1, -5], [1, 8, -6, -2.8, 36, inn]];
  const strike = (way, far, turn, small, n) => q => {
    const d = Math.cos(PI * (n + 0.5) * q) * Math.pow(0.62, (n + 0.5) * q) * (1 - q * q * q * q), a = way * PI / 180, l = far * clamp((0.64 - q) / 0.5) / 2;
    return [-l, l].map(z => [(far * d + z) * Math.cos(a), (far * d + z) * Math.sin(a), turn * d, -small * (1 - q)]);
  };
  K.shakehit = blow(WIND, strike(-35, 48, -8, 15, 2));
  K.shakeslam = blow([REST, [0.4, 0, 0, 0, 0], [0.62, 0, -3, 0, 2], [1, 0, 58, 0, 4, inn]], [[0, 0, -72, 0, 9], [0.2, 0, 7, 0, 9, p => p * p], [0.34, 0.6, -5, 0.7, 7], [0.48, -0.5, 3.4, -0.5, 5], [0.63, 0.3, -2, 0.3, 3], [0.8, 0, 0.8, 0, 1.1], DONE]);
  K.shakerecoil = blow([REST, [0.3, 0, 0, 0, 5], [1, 0, 0, 0, -42, inn]], [[0, 0, 0, 0, 78], [0.24, 1.4, -1, -1, -9, late], [0.42, -1, 0.8, 0.8, 7], [0.59, 0.6, -0.4, -0.4, -3.2], [0.78, -0.2, 0.2, 0.1, 1.1], DONE]);
  K.shakecrash = blow([REST, [0.15, 0, 0, 0, -3], [0.86, 1.4, -1, -1, 74, inn], [1, -2.5, 2, 1.6, 100]], [[0, 2, -1.6, 1.4, -34], [0.15, -5.5, 4.4, -2.2, 16, out], [0.3, 4.2, -3.2, 1.5, 9.5], [0.45, -2.8, 2.2, -0.9, 5.4], [0.62, 1.5, -1.2, 0.4, 2.6], [0.81, -0.5, 0.4, -0.1, 0.8], DONE]);
  K.shakewhip = blow([REST, [0.34, 4, 0, 0.8, 2], [1, -96, 0, -2.4, 7, inn]], [[0, 88, 0, 3, 9], [0.24, -11, 1.2, -1.9, 8, out], [0.4, 7, -0.9, 1.3, 5.4], [0.56, -4, 0.6, -0.8, 3.2], [0.73, 1.9, -0.3, 0.3, 1.5], [0.88, -0.6, 0, -0.1, 0.4], DONE]);
  K.shakekick = blow([REST, [0.38, -3, 3, -0.8, 2], [1, 52, -52, 5, 16, inn]], [[0, -48, 48, -6, 20], [0.2, 8, -8, 2.6, 13, out], [0.36, -5.6, 5.6, -1.7, 8.6], [0.52, 3.4, -3.4, 1, 5.2], [0.69, -1.7, 1.7, -0.4, 2.5], [0.86, 0.5, -0.5, 0.1, 0.7], DONE]);
  K.shakedouble = blow([REST, [0.44, 0, 0, 0, 0], [0.74, 2.4, 2, -1.1, 4], [1, -9, -6, 3, 30, inn]],
    [[0, -11, -7, 3.4, 44], [0.1, 7, 5, -2.2, 24], [0.2, -3.6, -2.6, 1, 11], [0.3, 1, 0.8, -0.2, 3], [0.38, 11, -8, -3.8, 42, late], [0.5, -7.6, 5.4, 2.4, 25], [0.62, 4.8, -3.4, -1.3, 13], [0.75, -2.4, 1.7, 0.6, 6], [0.88, 0.8, -0.6, -0.2, 1.8], DONE]);
  K.shakequake = blow([REST, [0.15, 1.2, -0.8, 0.4, 3], [0.3, -2.8, 1.8, -0.9, 6], [0.44, 4.2, 3, 1.5, 9], [0.58, -6, -4, -2.1, 12], [0.72, 7.8, -6, 2.8, 15], [0.86, -9.4, 6.8, -3.4, 18], [1, 11, 7.6, 4, 20]],
    [[0, -11, -7.6, -4, 20], [0.14, 9.8, 6.6, 3.5, 18], [0.28, -8, 5.8, -2.8, 15], [0.42, 6.4, -4.4, 2.2, 12], [0.56, -4.6, -3.2, -1.5, 9], [0.7, 3, 2, 1, 6], [0.85, -1.3, 0.9, -0.4, 2.6], DONE]);
  K.shakerumble = blow(jolts(13, 7, 6.2, 2.2, 15, 7, true), jolts(13, 7.6, 6.8, 2.4, 16, 71, false), null, 0.03);
  K.shaketwist = blow([REST, [0.28, 0, 0, 0, 2], [0.56, 0, 0, -6, 12], [1, 0, 0, 20, 30, inn]], [[0, 0, 0, -19, 34], [0.17, 0, 0, 11, 23], [0.33, 0, 0, -7, 15], [0.49, 0, 0, 4.4, 9.6], [0.66, 0, 0, -2.2, 5], [0.84, 0, 0, 0.7, 1.5], DONE]);
  K.shakesides = blow([REST, [0.32, 0, 0, 0, 0], [0.58, -8, 0, 0, 7], [0.8, 13, 0, 0, 11], [1, -20, 0, 0, 15]], [[0, 20, 0, 0, 15], [0.15, -15, 0, 0, 12], [0.3, 11, 0, 0, 9], [0.45, -7.4, 0, 0, 6.4], [0.6, 4.6, 0, 0, 4.2], [0.75, -2.4, 0, 0, 2.2], [0.88, 0.8, 0, 0, 0.7], DONE]);
  K.shakeupdown = blow([REST, [0.4, 0, 0, 0, 0], [0.66, 0, -8, 0, 8], [0.84, 0, 13, 0, 12], [1, 0, -20, 0, 16]], [[0, 0, 20, 0, 16], [0.14, 0, -15, 0, 13], [0.28, 0, 11, 0, 10], [0.42, 0, -7.6, 0, 7], [0.57, 0, 4.8, 0, 4.6], [0.72, 0, -2.7, 0, 2.6], [0.87, 0, 0.9, 0, 0.9], DONE]);
  K.shakebass = blow([REST, [0.16, 0, 0, 0, 0], [0.26, 1, -0.8, 0.4, 20, late], [0.5, 0, 0, 0, 1], [0.6, -1.3, 1, -0.5, 26, late], [0.84, 0, 0, 0, 2], [1, 0, 0, 0, 34, inn]], [[0, 1.8, -1.4, 0.7, 54], [0.28, 0, 0, 0, 4], [0.38, -1.5, 1.2, -0.6, 32, late], [0.62, 0, 0, 0, 2], [0.71, 0.8, -0.6, 0.3, 13, late], DONE],
    (c, on, q, w, h, X, keys) => { const P = pose(keys, q), l = clamp(P[3] / 26); if (l < 0.04) return; const x = sheet(c, w, h); shot(x, X, w, h, stand([P[0], P[1], P[2], P[3] * 1.9 + 6], w, h)); c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha *= 0.34 * l; c.drawImage(x.canvas, 0, 0, w, h); c.restore(); });
  K.shakedrift = blow([REST, [0.45, 7, 0, -3.2, 8], [1, -78, 4, 11, 26, inn]], [[0, 70, -4, -13, 30], [0.32, -12, 1.8, 6, 18, out], [0.54, 7, -1, -3.4, 10], [0.74, -3, 0.5, 1.5, 4.4], [0.89, 0.8, 0, -0.4, 1.1], DONE]);
  K.shakespin = blow([REST, [0.25, 0, 0, -5, 4], [1, 0, 0, 170, 34, inn]], [[0, 0, 0, -170, 40], [0.36, 0, 0, 9, 18, out], [0.52, 0, 0, -5.6, 11], [0.68, 0, 0, 3.2, 6.4], [0.84, 0, 0, -1.1, 2], DONE]);
  K.shakeboom = blow([REST, [0.6, 0, 0, 0, -5], [1, 1, -1, -0.5, 34, five]], [[0, 0, 0, 0, 150], [0.12, 5, -4, -2, 46, late], [0.2, -5, 4, 1.8, 34], [0.28, 4.4, 3.4, -1.6, 27], [0.37, -3.8, -3, 1.3, 21], [0.47, 3, -2.4, -1, 15], [0.58, -2.2, 1.8, 0.7, 10], [0.7, 1.5, 1.1, -0.4, 6], [0.84, -0.7, -0.5, 0.2, 2.4], DONE],
    (c, on, q, w, h) => wash(c, w, h, '#fff7ea', on ? 0.5 * five(q) : 0.92 * Math.pow(clamp(1 - q / 0.42), 2), 'source-atop'));
  K.shakeghost = (c, p, A, B, w, h) => {
    const on = p < 0.5, X = on ? A : B, keys = on ? GHOST[0] : GHOST[1], q = on ? 2 * p : 2 * p - 1, l = hump(p), n = [1 - 0.58 * l, 0.27 * l, 0.19 * l, 0.12 * l];
    n.forEach((a, i) => shot(c, X, w, h, Object.assign(stand(pose(keys, clamp(q - 0.085 * i)), w, h), { a: a, op: 'lighter' })));
  };
  const GHOST = [[REST, [0.3, 3, -2, 0.8, 5], [0.55, -6, 4, -1.8, 12], [0.78, 9, 6, 2.6, 19], [1, -13, -8, -3.6, 28]], [[0, 13, 8, 3.6, 28], [0.2, -11, 7, -3, 22], [0.38, 8.4, -5.6, 2.2, 15], [0.55, -5.6, -3.8, -1.4, 9.4], [0.72, 3, 2, 0.7, 4.8], [0.87, -1, 0.7, -0.2, 1.5], DONE]];
  K.shakecolour = (c, p, A, B, w, h) => {
    const on = p < 0.5, X = on ? A : B, keys = on ? WIND : HIT, q = on ? 2 * p : 2 * p - 1, l = clamp(on ? span(q, 0.5, 0.75) : span(1 - q, 0, 0.25));
    if (l < 1) shot(c, X, w, h, Object.assign(stand(pose(keys, q), w, h), { a: 1 - l, op: 'lighter' }));
    const k = (z, d) => [z, stand(pose(keys, clamp(q + d)).map((v, i) => i === 3 ? v + 5 * d * 20 : v * 1.25), w, h)]; coloured(c, X, w, h, [k('#ff0000', -0.075), k('#00ff00', 0), k('#0000ff', 0.075)], 1, l);
  };
  K.shakeflash = blow(WIND, strike(-35, 48, -8, 15, 2), (c, on, q, w, h) => wash(c, w, h, '#ffffff', on ? 0.85 * five(q) : Math.pow(clamp(1 - q / 0.5), 1.6), 'source-atop'));
  K.shakeblack = blow([REST, [0.42, 0, 0, 0, 0], [0.6, -6, 4, 2, 16], [0.8, 5, -4, -1.5, 11], [1, -8, -6, 2.8, 24, inn]], strike(-35, 56, -10, 15, 2), (c, on, q, w, h) => wash(c, w, h, '#000000', on ? (q >= 0.82 ? 1 : 0) : q >= 0.13 && q < 0.29 ? 1 : 0, 'source-atop'));
  const even = x => x;
  K.shakepin = blow([REST, [0.36, 0, 0, 0, 0], [0.58, 17, -11, 1.8, 13, even], [0.79, -15, -17, -2.2, 17, even], [1, -5, 20, 2.4, 22, even]], [[0, 11, -20, -2.8, 26], [0.19, -18, 2, 2.2, 19, even], [0.37, 8, 14, -1.5, 13, even], [0.54, 11, -7, 1.1, 8.4, even], [0.71, -6.4, -3, -0.5, 4.6, even], [0.87, 1.6, 3, 0.2, 1.6, even], [1, 0, 0, 0, 0, even]]);
  K.shakeslice = (c, p, A, B, w, h) => {
    const on = p < 0.5, X = on ? A : B, q = on ? 2 * p : 2 * p - 1, u = unitOf(c), n = 6, m = Math.min(w, h), y = i => Math.round(h * i / n * u) / u;
    const far = (i, t) => { const e = on ? Math.pow(t, 3.2) : Math.pow(1 - t, 2.1), k = i % 2 ? 1 : -1; return 0.42 * m * k * e * (0.5 + 0.5 * rnd(i + 31)) * (on ? 1 : Math.cos(t * (9 + 2 * rnd(i + 61)))); };
    for (let i = 0; i < n; i++) {
      c.save(); c.beginPath(); c.rect(0, y(i), w, y(i + 1) - y(i)); c.clip();
      for (let j = 0; j < 4; j++) {
        const x = far(i, clamp(q + (j - 1.5) * 0.028)), z = 1 + 0.12 * (on ? Math.pow(q, 3) : Math.pow(1 - q, 2));
        if (shiver !== CALM) { shot(c, X, w, h, { x: x + shiver[0] * m / 100, y: shiver[1] * m / 100, r: shiver[2] * PI / 180, s: z, a: 0.25, op: 'lighter', tile: true }); continue; }
        shot(c, X, w, h, { x: x, s: z, a: 0.25, op: 'lighter' }); if (Math.abs(x) > (z - 1) * w / 2) shot(c, X, w, h, { x: x - Math.sign(x) * z * w, sx: -z, sy: z, a: 0.25, op: 'lighter' });
      }
      c.restore();
    }
  };
  K.shakesteps = blow([REST, [0.36, 0, 0, 0, 0], [0.44, 0, 0, 0, 15, late], [0.6, 0, 0, 0, 14], [0.68, 1.4, -1, 0.7, 32, late], [0.86, 0, 0, 0, 30], [1, -1.6, 1.2, -0.9, 56, late]],
    [[0, 1.8, -1.4, 1.2, 64], [0.1, 0, 0, 0, 38, late], [0.28, 0, 0, 0, 37], [0.37, -1.2, 0.9, -0.7, 21, late], [0.54, 0, 0, 0, 20], [0.63, 0.7, -0.5, 0.4, 8, late], [0.8, 0, 0, 0, 7.4], [0.9, 0, 0, 0, 0, late], DONE]);
  K.shakeorbit = (c, p, A, B, w, h) => {
    const on = p < 0.5, q = on ? 2 * p : 2 * p - 1, v = Math.min(0.04, on ? q : 1 - q), at = t => { const R = on ? 17 * Math.pow(t, 2.2) : 17 * Math.pow(1 - t, 1.7), a = TAU * (on ? 1.6 * t : 1.85 + 2.2 * t); return [R * Math.cos(a), R * Math.sin(a), 0.16 * R * Math.sin(a), 1.35 * R]; };
    thrown(c, on ? A : B, w, h, at(clamp(q - v)), at(clamp(q + v)));
  };
  const NEG = blow([REST, [0.45, 0, 0, 0, 0], [0.66, 5, -4, -1.6, 12], [0.84, -7, 5, 2.2, 18], [1, 9, 6, -3, 30, inn]], strike(-145, 52, 9, 15, 2));
  K.shakenegative = (c, p, A, B, w, h) => {
    const on = p < 0.5, q = on ? 2 * p : 2 * p - 1; if (!(on ? q >= 0.74 : q >= 0.16 && q < 0.34)) { NEG(c, p, A, B, w, h); return; }
    const x = sheet(c, w, h).canvas; NEG(x.getContext('2d'), p, A, B, w, h); const z = scratch('nh', x.width, x.height), y = scratch('ng', x.width, x.height);
    for (let i = 0; i < 4; i++) z.drawImage(x, 0, 0); for (let i = 0; i < 4; i++) y.drawImage(z.canvas, 0, 0);
    y.globalCompositeOperation = 'difference'; y.fillStyle = '#fff'; y.fillRect(0, 0, x.width, x.height); y.globalCompositeOperation = 'destination-in'; y.drawImage(x, 0, 0); shot(c, y.canvas, w, h, { op: 'lighter' });
  };
  const CHOP = [[[0, 0, 0, 0], [0, 0, 0, 0], [-4, 3, 1.4, 9], [6, -4, -2.2, 15], [-9, -5, 3, 23]], [[12, 8, -4, 36], [-11, 5, 3.4, 27], [8, -7, -2.4, 19], [-5.4, -4, 1.7, 12], [3, 2.6, -0.9, 6.4], [-1.2, 1, 0.4, 2.4], [0, 0, 0, 0]]];
  K.shakechop = (c, p, A, B, w, h) => { const on = p < 0.5, k = CHOP[on ? 0 : 1], q = on ? 2 * p : 2 * p - 1; shot(c, on ? A : B, w, h, stand(k[Math.min(k.length - 1, Math.floor(q * k.length))], w, h)); };

  FM.trIds = Object.keys(K);
  FM.trPaint = function (c, id, p, A, B, w, h, small, real) {
    const f = Object.prototype.hasOwnProperty.call(K, id) ? K[id] : K.none, was = apart; p = real && real.after > 0 ? Math.max(0, Math.min(2, +p || 0)) : clamp(+p || 0); apart = small ? 's:' : ''; shiver = tremble(id, p, real);
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    try { if (p <= 0) shot(c, A, w, h); else if (p >= 1 && shiver === CALM) shot(c, B, w, h); else if (p >= 1) piece(c, B, w, h, stand(REST, w, h)); else f(c, p, A, B, w, h); } finally { c.restore(); apart = was; shiver = CALM; }
  };
  let plates = [], usedAt = 0, timer = 0;
  const drop = cv => { cv.width = cv.height = 0; };
  function tidy(old, all) { const t = Date.now(); Object.keys(pool).forEach(k => { if (all || t - pool[k]._at > old && k.slice(0, 2) !== 's:') { drop(pool[k]); delete pool[k]; } }); }
  FM.trRest = function () { clearTimeout(timer); timer = 0; plates.forEach(q => q.forEach(drop)); plates = []; tidy(0, true); };
  function rest() { timer = 0; const left = usedAt + 4000 - Date.now(); if (left > 0) timer = setTimeout(rest, left + 50); else FM.trRest(); }
  FM.trPlates = function (w, h, scale, depth) {
    const q = plates[depth || 0] || (plates[depth || 0] = [0, 1, 2].map(() => document.createElement('canvas')));
    const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale)); usedAt = Date.now(); if (!timer) timer = setTimeout(rest, 4000); tidy(1500);
    q.forEach(cv => { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } cv.__fmRS = scale; cv.__fmOX = 0; cv.__fmOY = 0; const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, W, H); });
    return q;
  };
  const shots = {};
  FM.trShots = function (w, h) {
    const key = w + 'x' + h; if (shots[key]) return shots[key];
    const make = draw => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')); return cv; };
    const sky = (x, st) => { const g = x.createLinearGradient(0, 0, 0, h); st.forEach(s => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    const a = make(x => {
      sky(x, [[0, '#ffbf69'], [0.34, '#ff8a55'], [0.64, '#e4555f'], [1, '#7c2a55']]); glow(x, w * 0.5, h * 0.6, h * 0.34, 1, [[0, 'rgba(255,214,140,.75)'], [1, 'rgba(255,190,110,0)']], 'source-over');
      x.fillStyle = '#fff4d2'; x.beginPath(); x.arc(w * 0.5, h * 0.6, Math.min(w, h) * 0.14, 0, TAU); x.fill();
      x.fillStyle = '#3d1636'; poly2(x, [[0, h * 0.68], [w, h * 0.98], [w, h], [0, h]]); x.fillStyle = '#2b0f29'; poly2(x, [[w, h * 0.7], [0, h * 0.99], [0, h], [w, h]]);
    });
    const b = make(x => {
      sky(x, [[0, '#163463'], [0.52, '#2d6d9b'], [1, '#78bfc8']]); x.fillStyle = '#f6f8ff'; x.beginPath(); x.arc(w * 0.28, h * 0.28, Math.min(w, h) * 0.095, 0, TAU); x.fill();
      x.fillStyle = '#e9f1fb'; poly2(x, [[w * 0.64, h * 0.42], [w * 0.64 + h * 0.42, h * 0.84], [w * 0.64 - h * 0.42, h * 0.84]]); x.fillStyle = '#0d2140'; x.fillRect(0, h * 0.78, w, h * 0.22);
    });
    return (shots[key] = [a, b]);
  };
  function poly2(x, pts) { x.beginPath(); poly(x, pts); x.fill(); }
})();
