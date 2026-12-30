window.FM = window.FM || {};
(function (FM) {
  'use strict';
  var gen = 0;
  var DRAW_END = 1270;
  var dropping = null;
  function progressOf(svg) {
    var rec = svg && svg._fm989;
    if (!rec) return null;
    if (!rec.anims || !rec.anims.length) return Infinity;
    if (rec.anims.every(function (an) { return an.playState === 'finished'; })) return Infinity;
    var t = 0;
    rec.anims.forEach(function (an) { var c = an.currentTime; if (typeof c === 'number' && isFinite(c) && c > t) t = c; });
    return t;
  }
  function settling(el) {
    if (!el.getAnimations) return [];
    return el.getAnimations().filter(function (an) {
      var ct = an.effect && an.effect.getComputedTiming ? an.effect.getComputedTiming() : null;
      return !!ct && isFinite(ct.endTime) && an.playState !== 'finished' && an.playState !== 'idle';
    });
  }
  function draw(opts) {
    var NS = 'http://www.w3.org/2000/svg', ID = 'hm-arrow936';
    var old = document.getElementById(ID);
    var home = document.getElementById('home-screen'), plus = document.getElementById('hm-new');
    var title = document.querySelector('#home-screen .hm-grid .hm-empty-title');
    var drop = function () {
      if (!old) return;
      if (old._fm989 && old._fm989.anims) old._fm989.anims.forEach(function (an) { try { an.cancel(); } catch (e) {} });
      old.remove(); if (dropping === old) dropping = null;
    };
    if (!home || !plus || !title) { drop(); return null; }
    var moving = opts && opts.landed ? [] : settling(plus);
    if (moving.length) {
      if (dropping === old) dropping = null;
      var mine = ++gen, left = 0;
      moving.forEach(function (an) { left = Math.max(left, an.effect.getComputedTiming().endTime - (an.currentTime || 0)); });
      var go = function () { if (mine !== gen) return; gen++; draw({ still: !!(opts && opts.still), landed: true }); };
      Promise.all(moving.map(function (an) { return an.finished.catch(function () {}); })).then(go);
      setTimeout(go, Math.min(3000, left + 150));
      return null;
    }
    var t = title.getBoundingClientRect(), p = plus.getBoundingClientRect();
    if (!t.width || !p.width || getComputedStyle(plus).visibility === 'hidden') { drop(); return null; }
    var light = document.documentElement.getAttribute('data-home') === 'light';
    var still = (opts && opts.still) || matchMedia('(prefers-reduced-motion: reduce)').matches;
    var vw = document.documentElement.clientWidth, pr = p.width / 2, pcx = p.left + pr, pcy = p.top + pr;
    var S = [t.left + t.width / 2 + Math.min(34, t.width * 0.13), t.bottom + 12];
    var H = p.top - 12 - S[1]; if (H < 110) { drop(); return null; }
    var k = Math.max(0.75, Math.min(1.2, H / 250));
    var a = -60 * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
    var E = [pcx + u[0] * (pr + 13.5), pcy + u[1] * (pr + 13.5)];
    var rho = 15 * k, M = [Math.min(vw - 32 - 1.7 * rho, S[0] + H * 0.4), S[1] + H * 0.42];
    function swoop() {
      var dx1 = M[0] - S[0], dy1 = M[1] - S[1], c2 = Math.hypot(E[0] - M[0], E[1] - M[1]);
      var segs = [[S, [S[0] + dx1 * 0.6, S[1] + dy1 * 0.1], [M[0], M[1] - dy1 * 0.55], M],
                  [M, [M[0], M[1] + c2 * 0.4], [E[0] + u[0] * c2 * 0.45, E[1] + u[1] * c2 * 0.45], E]];
      var bez = function (q) { var C = segs[q < 0.5 ? 0 : 1]; q = q < 0.5 ? q * 2 : q * 2 - 1; var m = 1 - q;
        return [0, 1].map(function (i) {
        return m * m * m * C[0][i] + 3 * m * m * q * C[1][i] + 3 * m * q * q * C[2][i] + q * q * q * C[3][i]; }); };
      var tab = [], L = 0, prev = bez(0), out = [];
      for (var i = 0; i <= 400; i++) { var b = bez(i / 400); L += Math.hypot(b[0] - prev[0], b[1] - prev[1]); tab.push([L, b]); prev = b; }
      var j = 1, s0 = L * 0.5, span = 40 * k;
      for (var s = 0; s <= L; s += 1.5) {
        while (j < tab.length - 1 && tab[j][0] < s) j++;
        var A = tab[j - 1], B = tab[j], fr = (s - A[0]) / ((B[0] - A[0]) || 1), dx = B[1][0] - A[1][0], dy = B[1][1] - A[1][1];
        var dl = Math.hypot(dx, dy) || 1, T = [dx / dl, dy / dl], N = [T[1], -T[0]];
        var q = (s - (s0 - span / 2)) / span, ph = q <= 0 || q >= 1 ? 0 : 2 * Math.PI * q * q * (3 - 2 * q);
        var sx = 1.25 * rho * Math.sin(ph), sy = 0.8 * rho * (1 - Math.cos(ph));
        out.push([A[1][0] + dx * fr + T[0] * sx + N[0] * sy, A[1][1] + dy * fr + T[1] * sx + N[1] * sy]);
      }
      out.push(E); return out;
    }
    var pts = swoop();
    function ss(e0, e1, x) { x = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return x * x * (3 - 2 * x); }
    function f(v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }
    function ribbon(P, wf) {
      var A = [], B = [], n = P.length;
      for (var i = 0; i < n; i++) {
        var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1];
        var l = Math.hypot(dx, dy) || 1, h = wf(i / (n - 1)) / 2;
        A.push([P[i][0] - dy / l * h, P[i][1] + dx / l * h]); B.push([P[i][0] + dy / l * h, P[i][1] - dx / l * h]);
      }
      var r1 = (wf(1) / 2).toFixed(2), r0 = (wf(0) / 2).toFixed(2);
      return 'M' + A.map(f).join('L') + 'A' + r1 + ' ' + r1 + ' 0 0 0 ' + f(B[n - 1]) + 'L' + B.reverse().map(f).join('L') +
             'A' + r0 + ' ' + r0 + ' 0 0 0 ' + f(A[0]) + 'Z';
    }
    function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag);
      for (var key in attrs) e.setAttribute(key, attrs[key]); if (parent) parent.appendChild(e); return e; }
    var svg = el('svg', { id: ID, 'aria-hidden': 'true', width: vw, height: innerHeight });
    svg.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;overflow:visible;z-index:auto;' +
      (light || document.documentElement.getAttribute('data-ui') === 'cutline' ? '' : 'filter:drop-shadow(0 0 5px rgba(150,125,255,.45));');
    var defs = el('defs', {}, svg);
    var g = el('linearGradient', { id: ID + '-g', gradientUnits: 'userSpaceOnUse', x1: S[0], y1: S[1], x2: E[0], y2: E[1] }, defs);
    var lightUi = document.documentElement.getAttribute('data-ui') === 'light';
    var cutUi = document.documentElement.getAttribute('data-ui') === 'cutline';
    var inkUi = lightUi ? '#2b241d' : '#d6cec3', accUi = lightUi || cutUi ? FM.newLook.tone('--n-accent') : inkUi;
    var half = '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round((parseInt(inkUi.slice(i, i + 2), 16) + parseInt(accUi.slice(i, i + 2), 16)) / 2).toString(16)).slice(-2); }).join('');
    (lightUi || cutUi ? [inkUi, half, accUi] : light ? ['#1590D4', '#0E9C7E', '#8A3BE6'] : ['#7FD4FF', '#6BF0C8', '#C86BFF']).forEach(function (c, i) {
      el('stop', { offset: [0, 0.5, 1][i], 'stop-color': c }, g); });
    var mask = el('mask', { id: ID + '-m', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: vw, height: innerHeight }, defs);
    var ink = el('g', { fill: 'url(#' + ID + '-g)', mask: 'url(#' + ID + '-m)' }, svg);
    var wMain = function (x) { return (1 + 3.6 * ss(0, 0.16, x)) * (1 - 0.22 * ss(0.72, 1, x)) * Math.min(1.15, k); };
    var d = [(E[0] - pts[pts.length - 6][0]), (E[1] - pts[pts.length - 6][1])], dl2 = Math.hypot(d[0], d[1]);
    var back = Math.atan2(-d[1] / dl2, -d[0] / dl2), strokes = [[pts, wMain]];
    [[0.52, 19], [-0.46, 16]].forEach(function (bb) {
      var th = back + bb[0], len = bb[1] * Math.min(1.15, k), end = [E[0] + Math.cos(th) * len, E[1] + Math.sin(th) * len];
      var bow = [(E[0] + end[0]) / 2 - Math.sin(th) * 1.6, (E[1] + end[1]) / 2 + Math.cos(th) * 1.6], Q = [];
      for (var i = 0; i <= 12; i++) { var q = i / 12, m = 1 - q;
        Q.push([m * m * E[0] + 2 * m * q * bow[0] + q * q * end[0], m * m * E[1] + 2 * m * q * bow[1] + q * q * end[1]]); }
      strokes.push([Q, function (x) { return (3.3 - 2.1 * x) * Math.min(1.15, k); }]);
    });
    var times = [[0, 1000], [960, 190], [1080, 190]];
    var from = old ? progressOf(old) : null;
    drop();
    if (from != null && from >= DRAW_END) still = true;
    var anims = [];
    strokes.forEach(function (st, i) {
      el('path', { d: ribbon(st[0], st[1]) }, ink);
      var len = 0; for (var j = 1; j < st[0].length; j++) len += Math.hypot(st[0][j][0] - st[0][j - 1][0], st[0][j][1] - st[0][j - 1][1]);
      var mp = el('path', { d: 'M' + st[0].map(f).join('L'), fill: 'none', stroke: '#fff', 'stroke-width': 9,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, mask);
      if (still || !mp.animate) return;
      mp.style.strokeDasharray = (len + 2) + ' ' + (len + 2);
      var an = mp.animate([{ strokeDashoffset: len + 2 }, { strokeDashoffset: 0 }], { duration: times[i][1], delay: times[i][0],
        easing: i ? 'ease-out' : 'cubic-bezier(.5,.05,.3,1)', fill: 'both' });
      if (from) an.currentTime = from;
      anims.push(an);
    });
    svg._fm989 = { anims: anims };
    home.insertBefore(svg, plus.parentNode === home ? plus : null);
    if (!window.__hmArrow936On) {
      window.__hmArrow936On = 1; var raf = 0;
      var again = function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () {
        if (document.getElementById(ID)) draw(); }); };
      addEventListener('resize', again);
      new MutationObserver(again).observe(document.documentElement, { attributes: true, attributeFilter: ['data-home'] });
    }
    return svg;
  }
  function remove(o) {
    if (!o) return;
    if (o._fm989 && o._fm989.anims) o._fm989.anims.forEach(function (an) { try { an.cancel(); } catch (e) {} });
    o.remove();
  }
  function clear(opts) {
    gen++;
    var o = document.getElementById('hm-arrow936');
    if (!o) { dropping = null; return; }
    if (!(opts && opts.soft)) { dropping = null; remove(o); return; }
    dropping = o;
    Promise.resolve().then(function () { if (dropping === o) { dropping = null; remove(o); } });
  }
  function hold() { dropping = null; }
  FM.homeArrow = { draw: draw, clear: clear, hold: hold, progress: function () { return progressOf(document.getElementById('hm-arrow936')); } };
  var RW_ID = 'hm-runway', rwT0 = 0, rwDrop = null, rwNod = null, rwGen = 0, rwWatch = false, rwShown = false;
  var RW_SPEC = {
    phone: { gap: 12, r: 1.7, in0: 700, inStep: 30, run0: 1800, runStep: 55, period: 2400, lead: 16, tipGap: 16, clear: 15 },
    desk: { gap: 14, r: 1.8, in0: 900, inStep: 12, run0: 2400, runStep: 22, period: 3200, lead: 6, tipGap: 20, clear: 19.7, corner: 22 }
  };
  function rwGeometry(desk, words, plus) {
    var S = desk ? RW_SPEC.desk : RW_SPEC.phone, dots = [], head, i, px = plus.left + plus.width / 2;
    if (!desk) {
      var y0 = words.bottom + S.lead, tip = plus.top - S.tipGap, n = Math.floor((tip - S.clear - y0) / S.gap + 1e-6) + 1;
      if (!(n >= 4)) return null;
      for (i = 0; i < n; i++) dots.push([px, y0 + S.gap * i]);
      head = [[px - 6, tip - 6], [px, tip], [px + 6, tip - 6]];
    } else {
      var R = S.corner, sx = words.right + S.lead, sy = (words.top + words.bottom) / 2, tipD = plus.bottom + S.tipGap;
      var h = px - R - sx, a = Math.PI * R / 2, v = (sy - R) - (tipD + S.clear);
      if (!(h >= S.gap * 2) || !(v >= S.gap * 2)) return null;
      var m = Math.floor((h + a + v) / S.gap + 1e-6) + 1;
      for (i = 0; i < m; i++) {
        var s = i * S.gap, th = (s - h) / R;
        if (s <= h) dots.push([sx + s, sy]);
        else if (s <= h + a) dots.push([px - R + R * Math.sin(th), sy - R + R * Math.cos(th)]);
        else dots.push([px, sy - R - (s - h - a)]);
      }
      head = [[px - 6.5, tipD + 6.5], [px, tipD], [px + 6.5, tipD + 6.5]];
    }
    return { desk: desk, spec: S, dots: dots, head: head };
  }
  function rwNodOn(plus, want) {
    if (rwNod && (!want || rwNod._fmPlus !== plus || rwNod._fmPeriod !== want.period)) { try { rwNod.cancel(); } catch (e) {} rwNod = null; }
    if (!want || rwNod || !plus.animate || !window.KeyframeEffect || !('composite' in KeyframeEffect.prototype)) return;
    try {
      rwNod = plus.animate([{ transform: 'scale(1)', offset: 0, easing: 'ease-in-out' }, { transform: 'scale(1.07)', offset: 0.05, easing: 'ease-in-out' },
        { transform: 'scale(1)', offset: 0.12 }, { transform: 'scale(1)', offset: 1 }], { duration: want.period, iterations: Infinity, delay: want.delay, composite: 'add' });
      rwNod._fmPlus = plus; rwNod._fmPeriod = want.period;
    } catch (e) { rwNod = null; }
  }
  function rwOff() {
    rwDrop = null;
    var o = document.getElementById(RW_ID);
    if (o) o.remove();
    if (rwNod) { try { rwNod.cancel(); } catch (e) {} rwNod = null; }
    rwT0 = 0;
  }
  function rwHard() { rwOff(); rwShown = false; }
  function rwClear(opts) {
    rwGen++;
    if (!(opts && opts.soft)) { rwHard(); return; }
    var mark = {};
    rwDrop = mark;
    Promise.resolve().then(function () { if (rwDrop === mark) rwHard(); });
  }
  function rwHold() { rwDrop = null; }
  function rwEnter() { var fresh = !rwShown; rwShown = true; return fresh; }
  function rwDraw(opts) {
    var NS = 'http://www.w3.org/2000/svg';
    var home = document.getElementById('home-screen'), plus = document.getElementById('hm-new');
    var words = document.querySelector('#home-screen .hm-grid .hm-first-or');
    if (!home || !plus || !words) { rwOff(); return null; }
    var moving = opts && opts.landed ? [] : settling(plus).concat(settling(words));
    if (moving.length) {
      var mine = ++rwGen, left = 0, up = document.getElementById(RW_ID);
      if (up && opts && opts.resized) up.style.visibility = 'hidden';
      moving.forEach(function (an) { left = Math.max(left, an.effect.getComputedTiming().endTime - (an.currentTime || 0)); });
      var go = function () { if (mine !== rwGen) return; rwGen++; rwDraw({ landed: true }); };
      Promise.all(moving.map(function (an) { return an.finished.catch(function () {}); })).then(go);
      setTimeout(go, Math.min(3000, left + 150));
      return null;
    }
    if (rwNod) { try { rwNod.cancel(); } catch (e) {} rwNod = null; }
    var w = words.getBoundingClientRect(), p = plus.getBoundingClientRect();
    if (!w.width || !p.width || getComputedStyle(plus).visibility === 'hidden') { rwOff(); return null; }
    var desk = matchMedia('(min-width: 701px)').matches, g = rwGeometry(desk, w, p);
    if (!g) { rwOff(); return null; }
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches, S = g.spec;
    if (!rwT0) rwT0 = performance.now();
    var el = performance.now() - rwT0, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var delay = function (i) { return Math.round(S.in0 + S.inStep * i - el) + 'ms, ' + Math.round(S.run0 + S.runStep * i - el) + 'ms'; };
    var svg = document.createElementNS(NS, 'svg');
    [['id', RW_ID], ['class', 'hm-runway' + (desk ? ' hm-rw-desk' : '')], ['aria-hidden', 'true'], ['focusable', 'false'],
      ['width', vw], ['height', vh], ['viewBox', '0 0 ' + vw + ' ' + vh]].forEach(function (a) { svg.setAttribute(a[0], a[1]); });
    svg.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;overflow:visible;z-index:auto;';
    g.dots.forEach(function (d, i) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', d[0].toFixed(1)); c.setAttribute('cy', d[1].toFixed(1)); c.setAttribute('r', S.r);
      c.style.animationDelay = delay(i);
      svg.appendChild(c);
    });
    var hd = document.createElementNS(NS, 'path');
    hd.setAttribute('class', 'hm-rw-head');
    hd.setAttribute('d', 'M' + g.head.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' '));
    hd.style.animationDelay = delay(g.dots.length);
    svg.appendChild(hd);
    svg._fmRunway = { t0: rwT0, n: g.dots.length, desk: desk };
    var old = document.getElementById(RW_ID);
    if (old) old.remove();
    rwDrop = null;
    home.insertBefore(svg, plus.parentNode === home ? plus : null);
    rwNodOn(plus, still ? null : { period: S.period, delay: S.run0 + S.runStep * (g.dots.length + 1) - el });
    if (!rwWatch) {
      rwWatch = true;
      var raf = 0;
      addEventListener('resize', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { if (document.getElementById(RW_ID)) rwDraw({ resized: true }); }); });
    }
    return svg;
  }
  FM.homeRunway = { draw: rwDraw, clear: rwClear, hold: rwHold, enter: rwEnter, geometry: rwGeometry, SPEC: RW_SPEC,
    state: function () { var s = document.getElementById(RW_ID); return s && s._fmRunway ? { t0: s._fmRunway.t0, n: s._fmRunway.n, desk: s._fmRunway.desk, nod: !!rwNod } : null; } };
})(window.FM);
