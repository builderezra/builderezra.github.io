(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const NS = 'http://www.w3.org/2000/svg', STEP = 420, REST = 14, HIGH = 118, WIDE = 186, ROUND = 150;
  const MARKS = [], NAMED = [1, 1.5, 2, 3, 4, 5, 7.5];
  for (let i = 20; i < 40; i++) MARKS.push([i / 20, i % 5 === 0]);
  for (let i = 20; i < 50; i++) MARKS.push([i / 10, i % 5 === 0]);
  for (let i = 20; i < 40; i++) MARKS.push([i / 4, i % 4 === 0]);
  const unit = v => v >= 10000 ? 100 : v >= 1000 ? 10 : v >= 20 ? 1 : v >= 2 ? .1 : .01;
  const tidy = v => +v.toFixed(2);
  const whole = v => { const u = unit(v); return tidy(Math.round(v / u) * u); };
  const typedAs = v => v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : tidy(v);
  const next = (v, by) => { const u = unit(by < 0 ? v - 1e-6 : v), n = v / u; return tidy((by > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1) * u); };
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  FM.speedWheel = function (get, set, done, min, max) {
    const LO = Math.log10(min / 100), HI = Math.log10(max / 100), place = v => Math.log10(v / 100), worth = d => 100 * Math.pow(10, d);
    const held = v => Math.max(min, Math.min(max, v));
    let d = 0, now = 100, rest = 0, dirty = false, glide = 0, later = 0, W = WIDE;
    const make = (tag, cls, attrs) => { const n = document.createElementNS(NS, tag); if (cls) n.setAttribute('class', cls); Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k])); return n; };
    const box = (tag, cls, words) => { const n = document.createElement(tag); if (cls) n.className = cls; if (words != null) n.textContent = words; return n; };
    const wrap = box('div', 'spd-dial spd-wheel');
    wrap.setAttribute('role', 'slider'); wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', 'Speed %'); wrap.setAttribute('aria-valuemin', String(min)); wrap.setAttribute('aria-valuemax', String(max));
    const svg = make('svg', 'spd-wheel-svg', { 'aria-hidden': 'true' }), disc = make('circle', 'spd-wheel-disc', {}), marks = make('g', 'spd-wheel-marks', {});
    const hand = make('path', 'spd-wheel-hand', {}), pin = make('circle', 'spd-wheel-pin', { r: '3.6', cy: '5' });
    svg.append(disc, marks, hand, pin);
    const row = box('div', 'spd-wheel-num'), slow = box('button', 'spd-wheel-key', '−'), fast = box('button', 'spd-wheel-key', '+'), field = box('label', 'spd-wheel-box');
    const input = box('input', 'spd-dial-val'); input.type = 'text'; input.inputMode = 'decimal'; input.setAttribute('aria-label', 'Type Speed %');
    if (FM.typeInBox) FM.typeInBox(input, null);
    field.append(input, box('span', 'spd-dial-unit', '%'));
    [[slow, -1, 'Slower'], [fast, 1, 'Faster']].forEach(([k, by, says]) => { k.type = 'button'; k.dataset.by = String(by); k.title = says; k.setAttribute('aria-label', says); });
    row.append(slow, field, fast); wrap.append(svg, row);
    function draw() {
      const R = ROUND * W / WIDE, cx = W / 2, cy = 12 + R, per = STEP / R, see = Math.asin(Math.min(1, cx / R)) / per, f = n => n.toFixed(1);
      const near = (x, half) => Math.max(0, Math.min(1, (cx - Math.abs(x - cx) - half - 1) / (W * .15)));
      svg.setAttribute('viewBox', '0 0 ' + f(W) + ' ' + HIGH);
      disc.setAttribute('cx', f(cx)); disc.setAttribute('cy', f(cy)); disc.setAttribute('r', f(R));
      hand.setAttribute('d', 'M' + f(cx) + ' 5V31'); pin.setAttribute('cx', f(cx));
      let h = '';
      for (let j = Math.floor(d - see); j <= Math.floor(d + see); j++) for (const [m, long] of MARKS) {
        const at = j + Math.log10(m); if (at < LO - 1e-9 || at > HI + 1e-9 || Math.abs(at - d) > see) continue;
        const a = (at - d) * per, s = Math.sin(a), c = Math.cos(a), named = NAMED.indexOf(m) >= 0, r1 = R - 5, r2 = R - (named ? 17 : long ? 13 : 10), seen = near(cx + r1 * s, 0);
        if (seen > 0) h += '<path class="spd-wheel-mark' + (named ? ' is-named' : '') + '" opacity="' + seen.toFixed(2) + '" d="M' + f(cx + r1 * s) + ' ' + f(cy - r1 * c) + 'L' + f(cx + r2 * s) + ' ' + f(cy - r2 * c) + '"/>';
        if (!named) continue;
        const v = tidy(m * Math.pow(10, j + 2)), words = v >= 10000 ? v / 1000 + 'k' : String(v), x = cx + (R - 28) * s, y = cy - (R - 28) * c, clear = near(x, words.length * (W > 220 ? 4.2 : 3.6) + 1);
        if (clear > 0) h += '<text class="spd-wheel-word' + (Math.abs(at - d) < .012 ? ' on' : '') + '" opacity="' + clear.toFixed(2) + '" x="' + f(x) + '" y="' + f(y) + '" text-anchor="middle" dominant-baseline="central" transform="rotate(' + (a * 180 / Math.PI).toFixed(1) + ' ' + f(x) + ' ' + f(y) + ')">' + words + '</text>';
      }
      marks.innerHTML = h;
    }
    function say(over) {
      const v = typedAs(now);
      wrap.setAttribute('aria-valuenow', String(v)); wrap.setAttribute('aria-valuetext', v + '%');
      if (over || document.activeElement !== input) { input.value = String(v); digits(); }
    }
    function digits() { input.style.setProperty('--digits', String(Math.max(1, Math.min(6, input.value.length)))); }
    const show = () => { draw(); say(); };
    const read = () => { now = +get() || 100; d = place(held(now)); show(); };
    const put = v => { if (v === now) return; now = v; dirty = true; set(v); };
    const paid = () => { clearTimeout(later); later = 0; if (FM.stepWaits) FM.stepWaits.delete(owed); };
    const finish = () => { paid(); if (!dirty) return; dirty = false; done(); };
    const stop = () => { cancelAnimationFrame(glide); glide = 0; paid(); };
    const owed = () => { stop(); ends(); }, owe = () => { if (FM.stepWaits) FM.stepWaits.add(owed); };
    function move(px) {
      if (rest > 0) { rest -= Math.abs(px); return; }
      let n = Math.max(LO, Math.min(HI, d + px / STEP));
      if (Math.abs(d) > 1e-9 && (d > 0) !== (n > 0)) { n = 0; rest = REST; }
      d = n; put(held(whole(worth(d)))); show();
    }
    const step = by => { const v = held(next(typedAs(now), by)); d = place(v); put(v); show(); };
    const ends = () => {
      const a = document.activeElement, by = a === slow || a === fast ? a.dataset.by : a === wrap ? '' : null; finish();
      if (by === null || wrap.isConnected) return;
      const n = document.querySelector('#inspector .spd-wheel' + (by ? ' .spd-wheel-key[data-by="' + by + '"]' : '')); if (n) n.focus({ preventScroll: true });
    };
    let busy = false;
    const take = () => { const v = parseFloat(String(input.value).replace(',', '.')); if (isFinite(v) && v > 0) { put(held(typedAs(v))); d = place(now); } draw(); say(true); };
    const leave = () => { if (document.activeElement !== input) return; busy = true; take(); input.blur(); busy = false; };

    let id = null, last = 0, runs = [];
    svg.addEventListener('pointerdown', e => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      stop(); leave(); rest = 0; id = e.pointerId; last = e.clientX; runs = []; wrap.classList.add('is-held');
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    const up = e => {
      if (e.pointerId !== id) return;
      id = null; rest = 0; wrap.classList.remove('is-held');
      const t = e.timeStamp, v = runs.filter(r => t - r[0] < 70).reduce((a, r) => a + r[1], 0) / 70;
      if (e.type !== 'pointerup' || calm() || Math.abs(v) < .8) { ends(); return; }
      let speed = v, was = performance.now();
      const on = at => {
        const dt = Math.max(0, Math.min(40, at - was)); was = at; move(speed * dt); speed *= Math.exp(-dt / 70);
        if (rest > 0 || Math.abs(speed) < .02 || !wrap.isConnected) { glide = 0; rest = 0; ends(); return; }
        glide = requestAnimationFrame(on);
      };
      glide = requestAnimationFrame(on); owe();
    };
    svg.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { up(e); return; }
      const px = last - e.clientX; last = e.clientX; runs.push([e.timeStamp, px]); if (runs.length > 40) runs.shift();
      if (px) move(px);
    });
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', e => {
      e.preventDefault(); if (id !== null) return;
      stop(); leave();
      const x = e.deltaX, y = e.deltaY;
      if (e.deltaMode === 1 || (!x && Math.abs(y) >= 90)) step(y < 0 ? 1 : -1); else move((Math.abs(x) > Math.abs(y) ? x : -y) * .25);
      later = setTimeout(ends, 400); owe();
    }, { passive: false });
    wrap.addEventListener('keydown', e => {
      if (e.target !== wrap) return;
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key], end = e.key === 'Home' ? min : e.key === 'End' ? max : 0;
      if (!by && !end) return;
      e.preventDefault(); stop();
      if (end) { d = place(end); put(end); show(); } else for (let i = Math.abs(by); i > 0; i--) step(Math.sign(by));
      ends();
    });
    [slow, fast].forEach(k => {
      const by = +k.dataset.by; let t = 0;
      const off = () => { if (!t) return; clearTimeout(t); t = 0; ends(); };
      k.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        stop(); leave(); let wait = 340;
        const go = () => { step(by); t = setTimeout(go, wait); wait = wait === 340 ? 90 : Math.max(32, wait * .94); };
        go(); try { k.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => k.addEventListener(n, off));
      k.addEventListener('contextmenu', e => e.preventDefault());
      k.addEventListener('click', e => { if (e.detail) return; stop(); step(by); ends(); });
    });
    input.addEventListener('change', () => { stop(); take(); if (!busy) finish(); });
    input.addEventListener('input', digits);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });

    if (window.ResizeObserver) new ResizeObserver(es => {
      const w = es[es.length - 1].contentRect.width; if (!(w > 0) || Math.abs(w - W) < .5) return;
      W = w; draw();
    }).observe(svg);
    read();
    wrap._sync = () => { if (id === null && !glide) read(); };
    return wrap;
  };
})();
