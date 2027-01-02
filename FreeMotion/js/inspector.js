window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let root;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function padMark(pad, name) { pad.insertAdjacentHTML('beforeend', FM.PAD_MARK || ''); pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', name); return pad; }
  function round(v, dp) { const m = Math.pow(10, dp); return Math.round(v * m) / m; }
  function commitH() { if (FM.history) FM.history.commit(); }
  function frameLook() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()); }
  const FRAME_ICO = {
    back: '<svg class="cat-back-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
    linkOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-link="on"><path d="M10 14l4-4"/><path d="M8.6 11.4 6.8 13.2a3.4 3.4 0 0 0 4.8 4.8l1.8-1.8"/><path d="M15.4 12.6l1.8-1.8a3.4 3.4 0 0 0-4.8-4.8l-1.8 1.8"/></svg>',
    linkOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-link="off"><path d="M8.6 11.4 6.8 13.2a3.4 3.4 0 0 0 4.8 4.8l1.8-1.8"/><path d="M15.4 12.6l1.8-1.8a3.4 3.4 0 0 0-4.8-4.8l-1.8 1.8"/><path d="M8 3v2.5M3 8h2.5M16 21v-2.5M21 16h-2.5"/></svg>',
    blend: '<svg class="chk-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="4.5" width="12.5" height="11" rx="2"/><path d="M5.5 8.5H5A1.5 1.5 0 0 0 3.5 10v8A1.5 1.5 0 0 0 5 19.5h9a1.5 1.5 0 0 0 1.5-1.5v-.5"/></svg>',
    reverse: '<svg class="chk-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5.5 5.5 9 9 12.5"/><path d="M5.5 9H15a4.75 4.75 0 0 1 0 9.5h-4"/></svg>',
    corners: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-ico="corners"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/></svg>',
    filter: '<svg class="flt-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="9.5" r="5"/><circle cx="15" cy="9.5" r="5"/><circle cx="12" cy="14.5" r="5"/></svg>',
    chev: '<svg class="flt-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>'
  };
  function frameLinkIcon(on, offLook) { return frameLook() ? (on ? FRAME_ICO.linkOn : FRAME_ICO.linkOff) : offLook; }
  function frameTitle(root) {
    if (!root || !frameLook()) return;
    const back = root.querySelector(':scope > .cat-back, :scope > .cat-head-row > .cat-back');
    if (!back || back.querySelector(':scope > .cat-back-t')) return;
    const name = String(back.textContent || '').replace(/^\s*‹\s*/, '');
    back.textContent = '';
    back.insertAdjacentHTML('afterbegin', FRAME_ICO.back);
    const title = el('span', 'cat-back-t', name), cut = document.body.classList.contains('n-line') ? name.indexOf(' / ') : -1;
    if (cut > 0) { title.textContent = name.slice(0, cut); title.appendChild(el('span', 'cat-back-rest', name.slice(cut))); }
    back.appendChild(title);
    back.classList.add('cat-back-look');
    if (root.id === 'inspector' && back.parentNode === root && document.body.classList.contains('n-line') && !tallPage(FM.selectedLayer ? FM.selectedLayer(FM.scene) : null)) {
      const row = el('div', 'cat-head-row');
      root.insertBefore(row, back); row.appendChild(back);
    }
  }
  function lockPage(root, layer) {
    const body = root.querySelector(':scope > .cat-body'), back = root.querySelector(':scope > .cat-back, :scope > .cat-head-row > .cat-back');
    const on = !!(view !== 'home' && body && back && FM.heldByLock && FM.heldByLock(layer));
    root.classList.toggle('insp-held', on);
    if (!on) return;
    body.inert = true;
    let row = back.parentNode;
    if (row === root) { row = el('div', 'cat-head-row'); root.insertBefore(row, back); row.appendChild(back); }
    Array.from(row.children).forEach(c => { if (c !== back && !c.classList.contains('pts-tabs')) { c.inert = true; c.style.display = 'none'; } });
    const said = el('div', 'insp-lock');
    said.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.7 10.6V7.5a4.3 4.3 0 0 1 8.6 0v3.1" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><rect x="4.6" y="10.6" width="14.8" height="9.8" rx="2.6" stroke="currentColor" stroke-width="2.1"/></svg><span class="insp-lock-t">Locked</span>';
    const b = el('button', 'insp-lock-b', 'Unlock');
    b.type = 'button'; b.addEventListener('click', () => FM.setLocked(layer, false));
    said.appendChild(b); row.appendChild(said);
    if (!root._lockTap) {
      root._lockTap = true;
      root.addEventListener('click', e => {
        const b2 = root.classList.contains('insp-held') && e.target === root && root.querySelector(':scope > .cat-body'), r = b2 && b2.getBoundingClientRect();
        if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) FM.lockedNo(FM.selectedLayer(FM.scene));
      });
    }
  }
  const shadowOffsets = Object.create(null);
  function overNothing(layer, mode) { return mode === 'mask-include' && layer.blendMode !== 'mask-include' && !!FM.clipHasBelow && !FM.clipHasBelow(layer); }
  function stencilRefused(layer, mode) {
    if (!overNothing(layer, mode)) return false;
    if (FM.toast) FM.toast(FM.CLIP_NOTHING_BELOW);
    return true;
  }
  function blendStrip(layer, cats, cur, activeCat) {
    const pics = FM.blendPictures;
    const wrap = el('div', 'blend-film'), strip = el('div', 'blend-strip'), jump = el('div', 'blend-jump');
    strip.setAttribute('role', 'listbox'); strip.setAttribute('aria-label', 'Mixing modes');
    jump.setAttribute('role', 'group'); jump.setAttribute('aria-label', 'Jump to a family');
    let curBtn = null;
    const leftOf = fg => Math.max(0, strip.scrollLeft + fg.getBoundingClientRect().left - strip.getBoundingClientRect().left - 4);
    const litWhole = smooth => {
      const on = jump.querySelector(':scope > .on');
      if (!on || jump.scrollWidth <= jump.clientWidth + 1) return;
      const o = on.getBoundingClientRect(), r = jump.getBoundingClientRect(), PEEK = 24;
      const by = o.left < r.left + PEEK ? o.left - r.left - PEEK : (o.right > r.right - PEEK ? o.right - r.right + PEEK : 0);
      if (by) jump.scrollTo({ left: jump.scrollLeft + by, behavior: smooth ? 'smooth' : 'auto' });
    };
    cats.forEach(([name, modes]) => {
      const single = modes.length === 1;
      const fg = el('div', 'blend-fg' + (activeCat === name ? ' cur' : '')); fg.dataset.fam = name;
      const gl = el('span', 'blend-gl', single ? '' : name);
      if (!single) gl.dataset.n = modes.length + ' modes';
      fg.appendChild(gl);
      const count = modes.length + (single ? ' mode' : ' modes');
      if (single) { gl.textContent = name; gl.classList.add('blend-gl1'); gl.dataset.n = count; }
      gl.setAttribute('aria-hidden', 'true');
      const gh = el('div', 'blend-gh'); fg.insertBefore(gh, gl); gh.appendChild(gl);
      fg.setAttribute('role', 'group'); fg.setAttribute('aria-label', name + ', ' + count);
      const row = el('div', 'blend-fgr');
      modes.forEach(([mode, label]) => {
        const b = el('button', 'blend-ff' + (cur === mode ? ' on' : ''));
        b.type = 'button'; b.dataset.mode = mode;
        b.setAttribute('role', 'option'); b.setAttribute('aria-selected', cur === mode ? 'true' : 'false');
        b.setAttribute('aria-label', label);
        b.appendChild(pics.tile(mode));
        if (cur === mode) { const ck = el('span', 'blend-ck'); ck.setAttribute('aria-hidden', 'true'); ck.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.5l4 4L18.5 7.5"/></svg>'; b.appendChild(ck); }
        b.appendChild(el('span', 'blend-fn', label));
        b.addEventListener('click', () => {
          if (stencilRefused(layer, mode)) return;
          layer.blendMode = mode; FM.requestRender(); FM.inspector.refresh(); commitH(); pics.play(mode);
        });
        b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pics.play(mode); });
        if (cur === mode) curBtn = b;
        row.appendChild(b);
      });
      fg.appendChild(row);
      strip.appendChild(fg);
      const j = el('button', activeCat === name ? 'on' : '', single ? modes[0][1] : name);
      j.type = 'button';
      const inUse = !single && modes.filter(m => m[0] === cur)[0];
      if (inUse) j.dataset.cur = inUse[1];
      if (inUse) j.appendChild(el('span', 'blend-cur', inUse[1]));
      j.addEventListener('click', () => {
        if (single && cur !== modes[0][0]) { row.firstChild.click(); return; }
        [].forEach.call(jump.children, x => x.classList.toggle('on', x === j));
        [].forEach.call(strip.children, x => x.classList.toggle('cur', x === fg));
        strip.scrollTo({ left: leftOf(fg), behavior: 'smooth' });
        litWhole(true);
      });
      jump.appendChild(j);
    });
    wrap.append(strip, jump);
    requestAnimationFrame(() => {
      if (curBtn && strip.isConnected && strip.clientWidth) {
        const start = leftOf(curBtn.closest('.blend-fg') || curBtn), whole = strip.scrollLeft + curBtn.getBoundingClientRect().right - strip.getBoundingClientRect().right + 8;
        strip.scrollLeft = Math.max(start, whole);
      }
      litWhole(false);
      pics.show(strip);
    });
    return wrap;
  }
  const DIAL = { W: 350, H: 150, CX: 175, CY: 138, R: 94 };
  function dialPct(min, max, frac) { return Math.pow(10, Math.log10(min) + frac * (Math.log10(max) - Math.log10(min))); }
  function dialFrac(min, max, pct) { const v = Math.max(min, Math.min(max, pct)); return (Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min)); }
  function speedDial(get, set, done, min, max) {
    const NS = 'http://www.w3.org/2000/svg', D = DIAL;
    const pt = (a, r) => [D.CX + r * Math.cos(a), D.CY - r * Math.sin(a)];
    const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
    const mk = (tag, cls, attrs) => { const n = document.createElementNS(NS, tag); if (cls) n.setAttribute('class', cls); Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k])); return n; };
    const arc = (a) => { const s = pt(Math.PI, D.R), e = pt(a, D.R); return 'M' + f1(s[0]) + ' ' + f1(s[1]) + 'A' + D.R + ' ' + D.R + ' 0 0 1 ' + f1(e[0]) + ' ' + f1(e[1]); };
    const wrap = el('div', 'spd-dial');
    wrap.setAttribute('role', 'slider'); wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', 'Speed %'); wrap.setAttribute('aria-valuemin', String(min)); wrap.setAttribute('aria-valuemax', String(max));
    const svg = mk('svg', 'spd-dial-svg', { viewBox: '0 0 ' + D.W + ' ' + D.H, 'aria-hidden': 'true' });
    svg.appendChild(mk('path', 'spd-dial-track', { d: arc(0) }));
    const fill = mk('path', 'spd-dial-fill', {});
    svg.appendChild(fill);
    for (let i = 0; i <= 50; i++) {
      const a = Math.PI - i * Math.PI / 50, major = i % 10 === 0, p0 = pt(a, 101), p1 = pt(a, major ? 109 : 105);
      svg.appendChild(mk('path', major ? 'spd-dial-major' : 'spd-dial-minor', { d: 'M' + f1(p0[0]) + ' ' + f1(p0[1]) + 'L' + f1(p1[0]) + ' ' + f1(p1[1]) }));
    }
    const labels = [];
    const steps = Math.round(Math.log10(max) - Math.log10(min));
    for (let k = 0; k <= steps; k++) {
      const pct = min * Math.pow(10, k), a = Math.PI * (1 - k / steps), x = pct / 100;
      const word = (x >= 1 ? String(Math.round(x)) : String(+x.toFixed(2))) + '×';
      let p = pt(a, 120), anchor = 'middle';
      if (k === 0) { p = [D.CX - 120, D.CY + 4]; anchor = 'end'; } else if (k === steps) { p = [D.CX + 120, D.CY + 4]; anchor = 'start'; } else p = [p[0], p[1] + 4];
      const t = mk('text', 'spd-dial-label', { x: f1(p[0]), y: f1(p[1]), 'text-anchor': anchor });
      t.textContent = word; t._pct = pct;
      svg.appendChild(t); labels.push(t);
    }
    const needle = mk('path', 'spd-dial-needle', {}), hub = mk('circle', 'spd-dial-hub', { r: '3.5' });
    svg.append(needle, hub);
    wrap.appendChild(svg);
    const box = el('label', 'spd-dial-box');
    const input = el('input', 'spd-dial-val'); input.type = 'text'; input.inputMode = 'decimal'; input.setAttribute('aria-label', 'Type Speed %'); typeInBox(input, null);
    box.append(input, el('span', 'spd-dial-unit', '%'));
    wrap.appendChild(box);
    const round = pct => pct >= 100 ? Math.round(pct) : (pct >= 10 ? Math.round(pct * 10) / 10 : Math.round(pct * 100) / 100);
    const paint = pct => {
      const a = Math.PI * (1 - dialFrac(min, max, pct)), n0 = pt(a, 47), n1 = pt(a, 86);
      fill.setAttribute('d', arc(a));
      needle.setAttribute('d', 'M' + f1(n0[0]) + ' ' + f1(n0[1]) + 'L' + f1(n1[0]) + ' ' + f1(n1[1]));
      hub.setAttribute('cx', f1(n0[0])); hub.setAttribute('cy', f1(n0[1]));
      let near = labels[0]; labels.forEach(t => { if (Math.abs(Math.log10(t._pct / pct)) < Math.abs(Math.log10(near._pct / pct))) near = t; });
      labels.forEach(t => t.classList.toggle('on', t === near));
      wrap.setAttribute('aria-valuenow', String(round(pct))); wrap.setAttribute('aria-valuetext', round(pct) + '%');
      if (document.activeElement !== input) input.value = String(round(pct));
    };
    const apply = pct => { const v = round(Math.max(min, Math.min(max, pct))); set(v); paint(v); };
    const fin = () => { const had = document.activeElement === wrap; done(); if (had) { const n = document.querySelector('#inspector .spd-dial'); if (n && n !== wrap) n.focus(); } };
    const pctAt = e => {
      const r = svg.getBoundingClientRect(); if (!(r.width > 0)) return +get();
      const x = (e.clientX - r.left) * D.W / r.width, y = (e.clientY - r.top) * D.H / r.height;
      let a = Math.atan2(D.CY - y, x - D.CX); if (a < 0) a = x < D.CX ? Math.PI : 0;
      return dialPct(min, max, 1 - a / Math.PI);
    };
    let drag = null, wheelT = 0;
    svg.addEventListener('pointerdown', e => { drag = e.pointerId; try { svg.setPointerCapture(e.pointerId); } catch (_) {} apply(pctAt(e)); e.preventDefault(); });
    svg.addEventListener('pointermove', e => { if (drag === null || e.pointerId !== drag) return; apply(pctAt(e)); });
    const end = e => { if (drag === null || (e && e.pointerId !== drag)) return; drag = null; try { svg.releasePointerCapture(e.pointerId); } catch (_) {} done(); };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    const nudge = steps20 => apply(dialPct(min, max, dialFrac(min, max, +get()) + steps20 / (20 * steps)));
    wrap.addEventListener('wheel', e => { e.preventDefault(); nudge(e.deltaY > 0 ? -1 : 1); clearTimeout(wheelT); wheelT = setTimeout(done, 400); }, { passive: false });
    wrap.addEventListener('keydown', e => {
      if (e.target === input) return;
      const k = e.key, by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 20, PageDown: -20 }[k];
      if (by) { e.preventDefault(); nudge(by); fin(); }
      else if (k === 'Home' || k === 'End') { e.preventDefault(); apply(k === 'Home' ? min : max); fin(); }
    });
    const typed = () => { const v = parseFloat(String(input.value).replace(',', '.')); if (isFinite(v) && v > 0) { apply(v); done(); } else paint(+get()); };
    input.addEventListener('change', typed);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    paint(+get());
    wrap._sync = () => paint(+get());
    return wrap;
  }
  function volFader(get, set, done, min, max) {
    const LEAST = 196, TOP = .78, HOLD = 14, TENS = Math.log10(max / 100);
    let T = LEAST;
    const posOf = v => v <= 100 ? v / 100 * TOP : TOP + (1 - TOP) * Math.log10(v / 100) / TENS;
    const valOf = p => p <= TOP ? p / TOP * 100 : 100 * Math.pow(10, (p - TOP) / (1 - TOP) * TENS);
    const held = r => r <= TOP * T ? r : r <= TOP * T + HOLD ? TOP * T : r - HOLD, rawOf = v => { const r = posOf(v) * T; return r <= TOP * T ? r : r + HOLD; };
    const wrap = el('div', 'vol-fader');
    const box = el('label', 'vol-fval');
    const input = el('input', 'vol-fval-in'); input.type = 'text'; input.inputMode = 'numeric'; input.setAttribute('aria-label', 'Type Volume'); typeInBox(input, null);
    box.append(input, el('span', 'vol-fval-unit', '%'));
    const win = el('div', 'vol-vtp');
    win.setAttribute('role', 'slider'); win.tabIndex = 0; win.setAttribute('aria-orientation', 'vertical'); win.setAttribute('aria-label', 'Volume');
    win.setAttribute('aria-valuemin', String(min)); win.setAttribute('aria-valuemax', String(max));
    const rail = el('i', 'vol-rail'), cap = el('i', 'vol-cap'); rail.appendChild(el('i', 'vol-fill'));
    const marks = [min, 50, 100, max].map(n => { const m = el('b', 'vol-lm' + (n === 100 ? ' vol-lmh' : ''), String(n)); m.style.setProperty('--at', posOf(n).toFixed(4)); return m; }), mark = marks[2];
    win.append(rail, ...marks, cap);
    wrap.append(box, win);
    const clamp = v => Math.round(Math.max(min, Math.min(max, v)));
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let drag = null, raw = -1, ten = null, wheelT = 0, give = 0, giveV = 0, giveR = 0;
    const wide = () => { input.style.width = Math.max(1, input.value.length) + 'ch'; };
    const paint = (v, p) => {
      const n = clamp(v), s = n > 100 ? 11 : Math.floor(n / 10);
      win.style.setProperty('--vol', (p == null ? posOf(v) : p).toFixed(4));
      wrap.classList.toggle('hot', n > 100);
      win.setAttribute('aria-valuenow', String(n)); win.setAttribute('aria-valuetext', n + '%');
      if (document.activeElement !== input) { input.value = String(n); wide(); }
      if (s === ten) return;
      if (drag && ten !== null) {
        if (drag.kind !== 'mouse') FM.tick();
        if (s === 10 || (s > 10) !== (ten > 10)) { mark.classList.add('hit'); setTimeout(() => mark.classList.remove('hit'), 170); }
      }
      ten = s;
    };
    const apply = v => { const c = clamp(v); set(c); raw = rawOf(c); paint(c); };
    const here = () => { const t = Math.max(LEAST, rail.clientHeight || 0); if (t !== T || raw < 0 || clamp(valOf(held(raw) / T)) !== clamp(+get())) { T = t; raw = rawOf(clamp(+get())); } };
    const to = r => { raw = Math.max(0, Math.min(T + HOLD, r)); const p = held(raw) / T, c = clamp(valOf(p)); if (c !== clamp(+get())) { set(c); if (drag) drag.went = true; } paint(c, p); };
    const bend = () => { const a = Math.abs(give); win.style.transformOrigin = give > 0 ? '50% 100%' : '50% 0'; win.style.transform = a < .0005 ? '' : 'scale(' + (1 - a * .45).toFixed(4) + ', ' + (1 + a).toFixed(4) + ')'; };
    const back = () => {
      giveV += (-give * 340 - giveV * 19) / 60; give += giveV / 60;
      if (Math.abs(give) < .0006 && Math.abs(giveV) < .004) { give = giveV = giveR = 0; bend(); return; }
      bend(); giveR = requestAnimationFrame(back);
    };
    const typed = () => { if (document.activeElement === input) input.blur(); };
    win.addEventListener('pointerdown', e => {
      if (e.button > 0 || (drag && win.hasPointerCapture && win.hasPointerCapture(drag.id))) return;
      typed(); cancelAnimationFrame(giveR); giveR = 0; here(); drag = { id: e.pointerId, y: e.clientY, r: raw, kind: e.pointerType, went: false }; try { win.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault();
    });
    win.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (e.pointerType === 'mouse' && !e.buttons) { end(e); return; }
      const r = drag.r + drag.y - e.clientY, over = r > T + HOLD ? r - T - HOLD : r < 0 ? r : 0;
      to(r); if (!calm() && (over || give)) { give = Math.sign(over) * .05 * (1 - 1 / (1 + Math.abs(over) / 70)); bend(); }
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const went = drag.went; drag = null; try { win.releasePointerCapture(e.pointerId); } catch (_) {}
      if (give) { giveV = 0; back(); } if (went) done();
    };
    win.addEventListener('pointerup', end); win.addEventListener('pointercancel', end);
    win.addEventListener('wheel', e => { e.preventDefault(); typed(); here(); to(raw - e.deltaY * .2); clearTimeout(wheelT); wheelT = setTimeout(done, 400); }, { passive: false });
    win.addEventListener('keydown', e => {
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
      if (by) { e.preventDefault(); apply(+get() + by); done(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); apply(e.key === 'Home' ? min : max); done(); }
    });
    input.addEventListener('input', wide);
    input.addEventListener('change', () => { const v = parseFloat(String(input.value).replace(',', '.')); if (isFinite(v)) { apply(v); done(); } else paint(+get()); });
    input.addEventListener('blur', () => paint(+get()));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    paint(+get());
    wrap._sync = () => { if (!drag) paint(+get()); };
    return wrap;
  }
  const SHP_KINDS = [
    ['rect', 'Rectangle', '<rect x="4" y="6.5" width="16" height="11" rx="1.5"/>'], ['ellipse', 'Ellipse', '<ellipse cx="12" cy="12" rx="8.2" ry="6.4"/>'],
    ['line', 'Line', '<path d="M5 18.5 19 5.5"/>'], ['arc', 'Arc', '<path d="M4.5 16.5a8.5 8.5 0 0 1 15 0"/>'],
    ['polygon', 'Polygon', '<path d="M12 4 19.8 9.7 16.8 19H7.2L4.2 9.7z"/>'], ['star', 'Star', '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>'],
    ['pie', 'Pie', '<path d="M12 4a8 8 0 1 1-8 8h8z"/>'], ['semicircle', 'Semicircle', '<path d="M4 15.5a8 8 0 0 1 16 0z"/>'],
    ['ring', 'Ring', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.8"/>']];
  const SHP_MORE = '<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>';
  const SHP_THK = '<path d="M4 7h16" stroke-width="1.2"/><path d="M4 12h16" stroke-width="2"/><path d="M4 17.5h16" stroke-width="3"/>';
  const SHP_RAD = '<path d="M5 20v-9a6 6 0 0 1 6-6h9"/><path d="M5 5h.01" stroke-width="2.4"/>';
  const shpSvg = (inner, sw) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.6) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  const SHP_LINKED = ['ellipse', 'polygon', 'star', 'ring', 'pie', 'semicircle'];
  let _shpSel = 'w', _shpLock = false, _shpLockFor = '';
  function shapeLinked(layer) {
    const key = layer.id + '|' + layer.shape;
    if (_shpLockFor !== key) { _shpLockFor = key; _shpLock = SHP_LINKED.indexOf(layer.shape) >= 0 || !!(FM.SHAPE_POLYS && FM.SHAPE_POLYS[layer.shape]); }
    return _shpLock;
  }
  function shapeIA2rOn() { return !(FM.editor && FM.editor.isSimple && FM.editor.isSimple()) && !!(FM.newLook && FM.newLook.on && FM.newLook.on()); }
  const SHP_SHY = { Rectangle: 'Rect­angle', Ellipse: 'El­lipse', Polygon: 'Poly­gon', Semicircle: 'Semi­circle', Squircle: 'Squir­cle',
    Triangle: 'Tri­angle', Hexagon: 'Hexa­gon', Pentagon: 'Penta­gon', Diamond: 'Dia­mond' };
  const shpShy = w => (Object.prototype.hasOwnProperty.call(SHP_SHY, w) ? SHP_SHY[w] : w);
  function shapeIA2r(layer, body) {
    const P = FM.scene.project;
    const pick = k => { if (!k || layer.shape === k) return; layer.shape = k; FM.requestRender(); FM.inspector.refresh(); commitH(); };
    body.appendChild(el('div', 'shp-lbl', 'Shape'));
    const strip = el('div', 'shp-strip'); strip.setAttribute('role', 'radiogroup'); strip.setAttribute('aria-label', 'Shape');
    SHP_KINDS.forEach(s => {
      const on = layer.shape === s[0];
      const b = el('button', 'shp-tile' + (on ? ' on' : '')); b.type = 'button'; b.dataset.shape = s[0];
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.innerHTML = shpSvg(s[2]);
      b.appendChild(el('span', 'shp-tile-name', shpShy(s[1])));
      b.addEventListener('click', () => pick(s[0]));
      strip.appendChild(b);
    });
    const rest = Object.keys(FM.SHAPE_POLYS || {}).map(k => [k, FM.addMenu && FM.addMenu.shapeLabel ? FM.addMenu.shapeLabel(k) : k.charAt(0).toUpperCase() + k.slice(1)]);
    const mine = rest.filter(p => p[0] === layer.shape)[0];
    const more = el('label', 'shp-tile shp-more' + (mine ? ' on' : ''));
    more.innerHTML = shpSvg(SHP_MORE);
    more.appendChild(el('span', 'shp-tile-name', mine ? shpShy(mine[1]) : 'More'));
    const sel = document.createElement('select'); sel.setAttribute('aria-label', 'More shapes');
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'More'; sel.appendChild(o0);
    rest.forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === layer.shape) o.selected = true; sel.appendChild(o); });
    if (!mine) o0.selected = true;
    sel.addEventListener('change', () => pick(sel.value));
    more.appendChild(sel);
    strip.appendChild(more);
    body.appendChild(strip);
    requestAnimationFrame(() => {
      const on = strip.querySelector('.shp-tile.on');
      if (!on || !strip.isConnected || !(strip.scrollWidth > strip.clientWidth + 1)) return;
      const r = on.getBoundingClientRect(), s = strip.getBoundingClientRect();
      if (r.right > s.right) strip.scrollLeft += r.right - s.right + 12;
    });

    const open = isOpenStroke(layer);
    if (!layer.stroke) layer.stroke = { enabled: false, width: 8, color: '#ffffff' };
    const stk = layer.stroke, linked = shapeLinked(layer);
    const fourth = open ? 't' : layer.shape === 'rect' ? 'r' : '';
    const chosen = ((_shpSel === 't' || _shpSel === 'r') && _shpSel !== fourth) ? 'w' : _shpSel;
    const both = linked && (chosen === 'w' || chosen === 'h');
    const isOn = k => k === chosen || (both && (k === 'w' || k === 'h'));
    const ratio = (layer.shapeW > 0 && layer.shapeH > 0) ? layer.shapeH / layer.shapeW : 1;
    const vals = {};
    const radOf = () => layer.cornerRadius || 0;
    const tenth = v => String(+(+v || 0).toFixed(1));
    const syncBoxes = () => {
      if (vals.w) vals.w.firstChild.nodeValue = tenth(layer.shapeW);
      if (vals.h) vals.h.firstChild.nodeValue = tenth(layer.shapeH);
      if (vals.t) vals.t.firstChild.nodeValue = tenth(FM.evalProp(stk.width, FM.time));
      if (vals.r) vals.r.firstChild.nodeValue = tenth(radOf());
    };
    const setW = v => { layer.shapeW = Math.max(2, v); if (linked) layer.shapeH = Math.max(2, layer.shapeW * ratio); syncBoxes(); if (FM.canvasEdit) FM.canvasEdit.update(); };
    const setH = v => { layer.shapeH = Math.max(2, v); if (linked) layer.shapeW = Math.max(2, layer.shapeH / ratio); syncBoxes(); if (FM.canvasEdit) FM.canvasEdit.update(); };
    const setT = v => { FM.setProp(stk, 'width', Math.max(1, v), FM.time); syncBoxes(); };
    const setR = v => { layer.cornerRadius = Math.max(0, v); syncBoxes(); };
    const SPEC = {
      w: { name: 'Width', read: () => layer.shapeW, set: setW, min: 4, max: Math.max(200, P.width) },
      h: { name: 'Height', read: () => layer.shapeH, set: setH, min: 4, max: Math.max(200, P.height) },
      t: { name: 'Thickness', read: () => FM.evalProp(stk.width, FM.time), set: setT, min: 1, max: 60 },
      r: { name: 'Corner radius', read: radOf, set: setR, min: 0, max: Math.max(1, Math.round(Math.min(layer.shapeW, layer.shapeH) / 2)) },
    };
    const typeIn = (b, key, unit) => {
      const S = SPEC[key], lab = el('label', b.className + ' shp-typing');
      lab.dataset.k = key;
      lab.appendChild(b.firstChild);
      const inp = el('input', 'shp-box-in'); inp.type = 'text'; inp.setAttribute('aria-label', 'Type the ' + S.name.toLowerCase());
      typeInBox(inp, S.min);
      const was = inp.value = tenth(S.read());
      lab.appendChild(inp);
      if (unit) lab.appendChild(el('small', 'shp-box-unit', unit));
      b.replaceWith(lab);
      let done = false;
      const fin = ok => {
        if (done) return;
        done = true;
        const v = parseFloat(String(inp.value).replace(',', '.'));
        if (ok && inp.value !== was && isFinite(v)) { S.set(Math.max(S.min, Math.min(S.max, v))); FM.requestRender(); commitH(); }
        FM.inspector.refresh();
      };
      inp.addEventListener('change', () => fin(true));
      inp.addEventListener('blur', () => fin(false));
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fin(true); } else if (e.key === 'Escape') { e.preventDefault(); fin(false); } });
      inp.focus();
    };
    const pair = el('div', 'shp-pair' + (linked ? ' linked' : ''));
    const box = (key, letter, unit, icon) => {
      const S = SPEC[key], on = isOn(key);
      const b = el('button', 'shp-box' + (on ? ' on' : '')); b.type = 'button'; b.dataset.k = key;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? 'Type the ' + S.name.toLowerCase() : S.name + ' on the ruler';
      const tag = el('b', null, letter); if (icon) { tag.innerHTML = shpSvg(icon); b.setAttribute('aria-label', S.name); }
      b.appendChild(tag);
      const s = el('span', 'shp-box-val', tenth(S.read())); if (unit) s.appendChild(el('small', null, unit));
      vals[key] = s; b.appendChild(s);
      b.addEventListener('click', () => { if (on) typeIn(b, key, unit); else { _shpSel = key; FM.inspector.refresh(); } });
      return b;
    };
    pair.appendChild(box('w', 'W'));
    const lk = el('button', 'shp-link' + (linked ? ' on' : '')); lk.type = 'button'; lk.innerHTML = frameLinkIcon(linked, MT_ICONS.link);
    lk.setAttribute('aria-pressed', linked ? 'true' : 'false'); lk.setAttribute('aria-label', linked ? 'Width and height linked' : 'Link width and height');
    lk.addEventListener('click', () => { _shpLock = !linked; FM.inspector.refresh(); });
    pair.appendChild(lk);
    pair.appendChild(box('h', 'H'));
    if (fourth === 't') pair.appendChild(box('t', '', 'px', SHP_THK)).classList.add('shp-thk');
    else if (fourth === 'r') pair.appendChild(box('r', '', 'px', SHP_RAD)).classList.add('shp-rad');
    body.appendChild(el('div', 'shp-lbl', 'Size'));
    body.appendChild(pair);
    const R = SPEC[chosen] || SPEC.w;
    const ruler = el('div', 'shp-ruler'); ruler.dataset.k = both ? 'wh' : chosen;
    ruler.setAttribute('role', 'group'); ruler.setAttribute('aria-label', both ? 'Width and height together' : R.name);
    ruler.appendChild(tickStrip({ min: R.min, max: R.max, step: 1, unit: '', dflt: null, q: 0, read: () => +R.read() || 0,
      apply: v => { R.set(v); FM.requestRender(); }, release: () => { commitH(); } }));
    rulerV2Strip(ruler.lastChild, null, { label: both ? 'Width and height together' : R.name, unit: 'px', suffix: '',
      show: (v, words) => { const s = vals[chosen]; if (s && s.firstChild) s.firstChild.nodeValue = words; },
      type: () => { const b = pair.querySelector('.shp-box.on[data-k="' + chosen + '"]'); if (b) b.click(); } });
    body.appendChild(ruler);
    if (layer.shape === 'polygon' || layer.shape === 'star') body.appendChild(rangeRow(layer.shape === 'star' ? 'Points' : 'Sides', () => layer.sides || 5, v => { layer.sides = Math.max(3, Math.round(v)); }, 3, 12, 1));
  }
  let _shpBoxes = null;
  let _shpRows = null;
  const sidesNow = layer => { const p = FM.shapeParams ? FM.shapeParams(layer, FM.time) : {}; return p.sides || p.points || layer.sides || 5; };
  function shapeOwnRows(layer, body) {
    const K = FM.newShapes && FM.newShapes() && FM.fullEditor() && FM.shapeKindOf(layer); _shpRows = null; if (!K) return false;
    const box = el('div', 'shp-own'), bag = {}; body.appendChild(box); _shpRows = { id: layer.id, box: box };
    K.sets.forEach(s => {
      Object.defineProperty(bag, s.key, { enumerable: true, get: () => { const v = layer.shp && layer.shp[s.key]; return v != null ? v : FM.shapeStart(layer, s); }, set: v => { if (!layer.shp) layer.shp = {}; layer.shp[s.key] = v; } });
      const row = kfNumRow(bag, s.key, s.name, s.min, s.max, s.step || 1, s.def, s.unit || '', () => { if (FM.canvasEdit) FM.canvasEdit.update(); });
      if (s.step >= 1 && FM.isAnimated(bag[s.key])) row.querySelector('.fx-scrub-val').value = FM.shapeParams(layer, FM.time)[s.key] + (s.unit || '');
      box.appendChild(row);
    });
    if (FM.SHAPE_POLYS[layer.shape]) {
      const b = el('button', 'btn shp-topoints', 'Edit points'); b.type = 'button';
      b.addEventListener('click', () => { if (FM.lockedNo && FM.lockedNo(layer)) return; if (FM.pointEdit) FM.pointEdit.start(layer.id, { embedded: true }); FM.inspector.refresh(); commitH(); });
      box.appendChild(b);
    }
    return true;
  }
  function shapeKindPicked(layer, to) { const n = /^(star|polygon)$/.test(layer.shape) ? sidesNow(layer) : 0; layer.shape = to; if (n && /^(star|polygon)$/.test(to)) layer.sides = n; if (FM.freshShape) FM.freshShape(layer); }
  const sidesRow = layer => rangeRow(layer.shape === 'star' ? 'Points' : 'Sides', () => sidesNow(layer), v => { layer.sides = Math.max(3, Math.round(v)); if (layer.shp) { delete layer.shp.sides; delete layer.shp.points; } }, 3, 12, 1);
  function shapeIA2rNow(layer, body) {
    const old = /^(star|polygon)$/.test(layer.shape) ? body.lastChild : null, strip = body.querySelector('.shp-strip'); if (old) old.remove();
    if (!shapeOwnRows(layer, body) && old) body.appendChild(sidesRow(layer));
    const to = k => { if (!k || layer.shape === k) return; shapeKindPicked(layer, k); FM.requestRender(); FM.inspector.refresh(); commitH(); };
    strip.addEventListener('click', e => { const b = e.target.closest('.shp-tile[data-shape]'); if (b) to(b.dataset.shape); }, true);
    strip.addEventListener('change', e => to(e.target.value), true);
    const pair = body.querySelector('.shp-pair'), ruler = body.querySelector('.shp-ruler'), boxOf = k => pair.querySelector('.shp-box[data-k="' + k + '"]');
    const now = { w: () => layer.shapeW, h: () => layer.shapeH, t: () => FM.evalProp(layer.stroke.width, FM.time), r: () => layer.cornerRadius || 0 };
    _shpBoxes = { box: pair, sync: () => {
      pair.querySelectorAll('.shp-box').forEach(b => { const s = b.querySelector('.shp-box-val'); if (s) s.firstChild.nodeValue = String(+(+now[b.dataset.k]() || 0).toFixed(1)); });
      Array.from(ruler.children).forEach(c => { if (c._sync) c._sync(+now[boxOf(_shpSel) ? _shpSel : 'w']() || 0); });
    } };
    turnRows(layer, body);
  }
  let turnAt = null, turnSeen = null, _turnRows = null;
  const turnSvg = d => PTS_SVG + d + '</svg>';
  function softRow(layer) {
    const row = kfScaledRow(layer, 'soft', 'Round corners', 0, 100, 1, 0, '%', 100); _turnRows = Object.assign(_turnRows || {}, { id: layer.id, soft: row }); return row;
  }
  function turnRows(layer, body) {
    const T = FM.shapeTurn; _turnRows = null; if (!T || !FM.fullEditor || !FM.fullEditor()) return;
    const box = el('div', 'shp-turn'); if (T.softens(layer)) box.appendChild(softRow(layer));
    if (T.shut(layer)) turnInto(layer, box, T);
    if (box.firstChild) body.appendChild(box);
  }
  function turnInto(layer, box, T) {
    const S = T.list(layer), n = S.length, open = turnAt && turnAt.id === layer.id && turnAt.i <= n ? turnAt.i : -1, no = () => !!(FM.lockedNo && FM.lockedNo(layer));
    const head = el('div', 'turn-head'), row = el('div', 'turn-row'), del = el('button', 'turn-del', 'Delete'); del.type = 'button';
    if (open < 0 || open >= n) { del.disabled = true; del.classList.add('is-off'); }
    del.addEventListener('click', () => { if (no()) return; turnAt = null; T.drop(layer, open); FM.requestRender(); afterKf(); });
    head.append(el('span', 'turn-name', 'Turns into'), del); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Turns into');
    const go = i => {
      const t = T.whenIs(layer, i), still = n && !FM.isAnimated(layer.turns.at) && layer.turns.at !== i + 1; if (still && no()) return;
      turnAt = i < 0 || open === i ? null : { id: layer.id, i: i }; turnSeen = null;
      if (t != null) FM.setTime(t); else if (still) { layer.turns.at = i + 1; FM.requestRender(); commitH(); }
      FM.inspector.refresh();
    };
    const spot = (i, S1, name) => {
      const b = el('button', 'turn-at' + (i >= 0 && open === i ? ' is-open' : '')); b.type = 'button'; b.dataset.i = i; b.innerHTML = T.picture(S1); b.title = name; b.setAttribute('aria-label', name);
      if (i >= 0) b.setAttribute('aria-expanded', open === i ? 'true' : 'false'); b.addEventListener('click', () => go(i)); row.appendChild(b);
    };
    const arrow = () => { const a = el('span', 'turn-arrow'); a.innerHTML = turnSvg('<path d="M9.5 6.5 15 12l-5.5 5.5"/>'); a.setAttribute('aria-hidden', 'true'); row.appendChild(a); };
    const mine = T.self(layer); spot(-1, mine, mine.name || 'Its own shape'); S.forEach((x, i) => { arrow(); spot(i, x, x.name || 'Shape ' + (i + 1)); });
    if (n < T.MOST) {
      arrow(); const plus = el('button', 'turn-at turn-add' + (open === n ? ' is-open' : '')); plus.type = 'button'; plus.innerHTML = turnSvg('<path d="M12 5.5v13M5.5 12h13"/>'); plus.title = 'Add a shape'; plus.setAttribute('aria-label', 'Add a shape');
      plus.setAttribute('aria-expanded', open === n ? 'true' : 'false'); plus.addEventListener('click', () => { turnAt = open === n ? null : { id: layer.id, i: n }; turnSeen = null; FM.inspector.refresh(); }); row.appendChild(plus);
    }
    box.append(head, row); let grid = null;
    if (open >= 0) {
      const pick = x => {
        if (no() || (open < n && T.same(x, S[open]))) return; let t;
        if (open < n) { layer.turns.into[open] = x; t = T.whenIs(layer, open); } else { t = T.add(layer, x); if (t == null) return; }
        if (t != null) FM.setTime(t); FM.requestRender(); afterKf();
      };
      grid = el('div', 'turn-shapes'); grid.setAttribute('role', 'radiogroup'); grid.setAttribute('aria-label', 'Shapes');
      T.offers(layer).forEach(x => {
        const on = open < n && T.same(x, S[open]), b = el('button', 'turn-shape' + (on ? ' on' : '')); b.type = 'button'; b.innerHTML = T.picture(x); b.title = x.name; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', x.name);
        b.setAttribute('aria-checked', on ? 'true' : 'false'); b.addEventListener('click', () => pick(x)); grid.appendChild(b);
      });
      grid.addEventListener('scroll', () => { turnSeen = [grid.scrollLeft, grid.scrollTop]; }, { passive: true }); box.appendChild(grid);
    }
    const R = _turnRows = Object.assign(_turnRows || {}, { id: layer.id, row: row }); if (n) box.appendChild(R.at = kfScaledRow(layer.turns, 'at', 'How far', 0, n * 100, 1, 0, '%', 100));
    let lit = null; R.light = () => { const at = Math.round(T.at(layer, FM.time)) - 1; if (at === lit || !n) return; lit = at; row.querySelectorAll('.turn-at[data-i]').forEach(b => { const on = +b.dataset.i === at; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); };
    R.light();
    const inSight = (list, e) => { if (!e || !(list.scrollWidth > list.clientWidth + 1 || list.scrollHeight > list.clientHeight + 1)) return; const r = e.getBoundingClientRect(), s = list.getBoundingClientRect(); if (r.right > s.right - 8) list.scrollLeft += r.right - s.right + 70; if (r.left < s.left + 8) list.scrollLeft += r.left - s.left - 12; if (r.bottom > s.bottom) list.scrollTop += r.bottom - s.bottom + 8; };
    requestAnimationFrame(() => {
      if (!row.isConnected) return; inSight(row, row.querySelector('.is-open') || row.querySelector('.on'));
      if (grid && turnSeen) { grid.scrollLeft = turnSeen[0]; grid.scrollTop = turnSeen[1]; } else if (grid) inSight(grid, grid.querySelector('.on'));
    });
  }
  function syncTurn() {
    const R = _turnRows, any = R && (R.row || R.soft), l = any && any.isConnected ? FM.selectedLayer(FM.scene) : null; if (!l || l.id !== R.id) return;
    [[R.soft, l.soft], [R.at, l.turns && l.turns.at]].forEach(p => {
      if (!p[0] || !FM.isAnimated(p[1])) return; const v = FM.evalProp(p[1], FM.time) * 100, b = p[0].querySelector('.fx-scrub-val');
      if (document.activeElement !== b) b.value = v.toFixed(0) + '%'; Array.from(p[0].children).forEach(c => { if (c._sync) c._sync(v); });
    });
    if (R.light) R.light();
  }
  const ptsTwo = layer => !!layer && layer.type === 'shape' && layer.shape === 'path' && !!layer.closed && !!FM.shapeTurn && !!FM.fullEditor && FM.fullEditor();
  const ptsOnShape = layer => ptsTwo(layer) && ptsFor === layer.id && ptsTab === 'shape';
  function ptsWords(root, layer) {
    const body = view === 'element' && ptsTwo(layer) ? root.querySelector(':scope > .cat-body') : null; if (!body || !body.querySelector('.pep-panel')) return;
    const on = ptsOnShape(layer), back = root.querySelector(':scope > .pts-head > .cat-back'), box = el('div', back ? 'pts-tabs' : 'seg');
    box.setAttribute('role', 'tablist'); box.setAttribute('aria-label', 'Points or shape');
    [['points', 'Points'], ['shape', 'Shape']].forEach(k => {
      const lit = (k[0] === 'shape') === on, b = el('button', (back ? '' : 'seg-btn') + (lit ? ' on' : ''), k[1]); b.type = 'button'; b.dataset.tab = k[0]; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', lit ? 'true' : 'false');
      b.addEventListener('click', () => { if (ptsTab === k[0]) return; ptsTab = k[0]; FM.inspector.refresh(); if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); FM.requestRender(); const to = document.querySelector('#inspector [data-tab="' + k[0] + '"]'); if (to) to.focus({ preventScroll: true }); });
      box.appendChild(b);
    });
    if (!back) { const r = el('div', 'prop-row'); r.appendChild(box); if (on) { body.replaceChildren(r); turnRows(layer, body); } else body.insertBefore(r, body.firstChild); return; }
    const head = back.parentNode, title = back.querySelector('.cat-back-t'), count = back.querySelector('.pts-n'), kf = head.querySelector(':scope > .mt-kf');
    if (title) title.hidden = true; back.setAttribute('aria-label', 'Back'); back.classList.add('pts-back'); head.insertBefore(box, kf); if (count) head.insertBefore(count, kf);
    if (on) { if (count) count.remove(); if (kf) kf.remove(); body.replaceChildren(); turnRows(layer, body); }
  }
  function fxRecents(ids, labelOf, picOf, addOne) {
    const rec = el('div', 'fx-recents');
    rec.appendChild(el('div', 'fx-recents-head', 'Recents'));
    const row = el('div', 'fx-recents-row');
    ids.forEach(id => {
      const b = el('button', 'fx-recent'); b.type = 'button'; b.title = 'Add ' + labelOf(id); b.dataset.fx = id;
      const pic = picOf(id); if (pic) b.appendChild(pic);
      b.appendChild(el('span', 'fx-recent-name', labelOf(id)));
      b.addEventListener('click', () => addOne(id));
      row.appendChild(b);
    });
    rec.appendChild(row);
    return rec;
  }
  function setWords(e, s) {
    const n = e.firstChild;
    if (!n || n.nodeType !== 3 || n.nextSibling) e.textContent = s; else if (n.data !== s) n.data = s;
  }
  function keyframeName(button, label, read, half) {
    let was = null, said = false;
    button._fmKeyframeName = () => {
      const props = [].concat(read()), animated = props.some(p => FM.isAnimated(p)), at = p => FM.hasKeyframeAt(p, FM.time), some = props.some(at), here = half ? props.length > 0 && props.every(at) : some;
      const name = here ? 'Remove ' + label + ' keyframe' : animated ? 'Add ' + label + ' keyframe at playhead' : 'Animate ' + label, now = here ? 2 : some ? 1 : 0;
      if (button.getAttribute('aria-label') !== name) button.setAttribute('aria-label', name);
      const tip = now === 1 ? half() : name;
      if (was !== null && (now !== was || (!said && animated) || (now === 1 && button.title !== tip))) {
        const axis = button.classList.contains('mt-vbox-kf');
        button.classList.toggle(axis ? 'on' : 'here', here); button.classList.toggle(axis ? 'anim' : 'half', axis ? !here && animated : now === 1);
        button.title = tip;
      }
      said = was !== null; was = now;
    };
    button._fmKeyframeName();
  }

  function section(title) { const s = el('div', 'insp-section'); s.appendChild(el('h4', null, title)); return s; }
  function opaPct(v) { return Math.round(Math.max(0, Math.min(1, typeof v === 'number' && isFinite(v) ? v : 1)) * 1000) / 10; }
  function opaOf(pct) { return Math.max(0, Math.min(1, Math.round(pct * 10) / 1000)); }
  function transformRow(layer, key, label, opts) {
    opts = opts || {};
    const p = layer.transform[key];
    const wrap = el('div', 'prop-wrap');
    const row = el('div', 'prop-row');
    row.appendChild(el('label', null, label));
    const input = document.createElement('input'), words = () => { input.value = opaPct(FM.evalProp(layer.transform[key], FM.time)) + '%'; if (range) range.setAttribute('aria-valuetext', input.value); };
    let range = null;
    input.type = 'text'; input.setAttribute('aria-label', label); words(); typeInBox(input, 0);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      if (isNaN(v)) return;
      FM.setTransform(layer, key, opaOf(v), FM.time);
      if (range) range.value = opaOf(v);
      FM.requestRender();
      FM.timeline.updatePlayhead();
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    input.addEventListener('change', () => { words(); commitH(); if (FM.isAnimated(p)) { FM.timeline.rebuild(); FM.inspector.refresh(); } });
    row.appendChild(input);
    const animated = FM.isAnimated(p);
    const onHere = FM.hasKeyframeAt(p, FM.time);
    const kf = el('button', 'kf-btn' + (animated ? ' active' : '') + (onHere ? ' here' : ''), '◆');
    keyframeName(kf, label, () => layer.transform[key]);
    kf.title = animated ? kf.getAttribute('aria-label') : 'Animate this property: adds a keyframe at the playhead';
    kf.addEventListener('click', () => {
      FM.toggleKeyframe(layer, key, FM.time);
      if (FM.timeline) FM.timeline.rebuild();
      FM.inspector.refresh();
      FM.requestRender();
      commitH();
    });
    row.appendChild(kf);
    if (opts.ease && FM.buildEasingEditorFor) {
      const ready = FM.isAnimated(p);
      const eb = el('button', 'kf-btn kf-ease-btn' + (ready ? '' : ' mt-dim'));
      eb.innerHTML = (typeof MT_ICONS !== 'undefined' && MT_ICONS.ease) ? MT_ICONS.ease : '∿';
      eb.disabled = !ready;
      eb.title = ready ? (label + ' easing curve')
                       : (label + ' easing curve. Add a keyframe (◆) first, then this shapes how it moves between them');
      if (ready) eb.addEventListener('click', () => { FM._opaEasing = { key: key, label: label }; FM.inspector.refresh(); });
      row.appendChild(eb);
    }
    wrap.appendChild(row);
    if (opts.slider) {
      const sr = el('div', 'prop-slider');
      range = document.createElement('input');
      range.type = 'range';
      range.min = opts.slider.min; range.max = opts.slider.max; range.step = opts.slider.step || 0.01;
      range.value = FM.evalProp(p, FM.time);
      range.addEventListener('input', () => {
        const v = parseFloat(range.value);
        FM.setTransform(layer, key, opaOf(v * 100), FM.time);
        words();
        FM.requestRender();
      });
      words();
      range.addEventListener('change', () => { commitH(); if (FM.isAnimated(p)) { FM.timeline.rebuild(); FM.inspector.refresh(); } });
      sr.appendChild(range);
      wrap.appendChild(sr);
    }
    return wrap;
  }

  function textRow(label, value, onChange, type) {
    const row = el('div', 'prop-row');
    row.appendChild(el('label', null, label));
    const input = document.createElement('input');
    input.type = type || 'text';
    input.value = value;
    input.addEventListener('input', () => onChange(input.value));
    input.addEventListener('change', commitH);
    row.appendChild(input);
    return row;
  }

  function selectRow(label, value, options, onChange) {
    const row = el('div', 'prop-row');
    row.appendChild(el('label', null, label));
    const sel = document.createElement('select');
    options.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o; opt.textContent = o;
      if (o === value) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => { onChange(sel.value); commitH(); });
    row.appendChild(sel);
    return row;
  }
  const BS_ART = {
    outline:  '<svg viewBox="0 0 44 28" aria-hidden="true"><rect x="7.5" y="5.5" width="29" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
    trim:     '<svg viewBox="0 0 44 28" aria-hidden="true"><rect x="7.5" y="5.5" width="29" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="52 100" stroke-linecap="round"/></svg>',
    dashes:   '<svg viewBox="0 0 44 28" aria-hidden="true"><rect x="7.5" y="5.5" width="29" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="5 4.5" stroke-linecap="round"/></svg>',
    shadow:   '<svg viewBox="0 0 44 28" aria-hidden="true"><rect x="12" y="9" width="26" height="16" rx="4" fill="currentColor" opacity=".32"/><rect x="6.5" y="4.5" width="26" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    repeater: '<svg viewBox="0 0 44 28" aria-hidden="true"><rect x="24" y="4.5" width="15" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9" opacity=".34"/><rect x="15" y="8.5" width="15" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9" opacity=".62"/><rect x="6" y="12.5" width="15" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>'
  };
  function bsTile(kind, label, on, onOpen, wide) {
    const t = el('button', 'bs-tile' + (on ? ' on' : '') + (wide ? ' bs-wide' : ''));
    t.type = 'button';
    t.dataset.kind = kind;
    t.setAttribute('aria-label', label + (on ? ', on' : ', off'));
    const art = el('span', 'bs-art'); art.innerHTML = BS_ART[kind] || '';
    t.appendChild(art);
    t.appendChild(el('span', 'bs-name', label));
    t.appendChild(el('span', 'bs-dot'));
    t.addEventListener('click', () => onOpen());
    return t;
  }

  function checkRow(label, checked, onChange, ico) {
    const row = el('label', 'chk-row');
    const c = document.createElement('input');
    c.type = 'checkbox'; c.checked = checked;
    c.addEventListener('change', () => { onChange(c.checked); commitH(); });
    row.appendChild(c);
    if (frameLook()) {
      row.classList.add('chk-look');
      if (ico && FRAME_ICO[ico]) row.insertAdjacentHTML('afterbegin', FRAME_ICO[ico]);
      row.appendChild(el('span', 'chk-tx', label));
    } else row.appendChild(document.createTextNode(label));
    return row;
  }
  const CHK_LINE = function (d) { return '<svg class="chk-ic chk-ic-s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  FM.REPEAT_ICO = '<path d="M16.5 4l2.5 2.5L16.5 9"/><path d="M19 6.5H9A4.5 4.5 0 0 0 4.5 11v.5"/><path d="M7.5 20 5 17.5 7.5 15"/><path d="M5 17.5h10a4.5 4.5 0 0 0 4.5-4.5v-.5"/>';
  const CHK_ICO = {
    'Invert': CHK_LINE('<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5v15"/>'),
    'Gradient fill': CHK_LINE('<rect x="4.5" y="4.5" width="15" height="15" rx="2"/><path d="M4.5 15.5 15.5 4.5M8.5 19.5l11-11"/>'),
    'Keep voice': CHK_LINE('<rect x="9.5" y="4" width="5" height="10" rx="2.5"/><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3"/>'),
    'Caption background': CHK_LINE('<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><path d="M7 11h6M7 14h10"/>'),
    'Motion blur': CHK_LINE('<circle cx="15" cy="12" r="4.5"/><path d="M3.5 9h5M3.5 12h4M3.5 15h5"/>'),
    'Focus blur': CHK_LINE('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5" stroke-dasharray="2 2.6"/>'),
    'Fog': CHK_LINE('<path d="M4 9c2-1.5 4-1.5 6 0s4 1.5 6 0 3-1 4-.5M4 14c2-1.5 4-1.5 6 0s4 1.5 6 0 3-1 4-.5"/>'),
    'Stroke': CHK_LINE('<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="8.5" y="8.5" width="7" height="7" rx="1"/>'),
    'Loop': CHK_LINE(FM.REPEAT_ICO),
    'Loop playback': CHK_LINE(FM.REPEAT_ICO),
    _: CHK_LINE('<path d="M12 9.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8z" fill="currentColor"/>')
  };
  function frameToggles(root) {
    if (!root || !frameLook()) return;
    const rows = Array.from(root.querySelectorAll('.chk-row.chk-look'));
    rows.forEach(r => { const c = r.querySelector(':scope > input[type=checkbox]'); if (c && r.closest('#inspector')) c.setAttribute('role', 'switch'); });
    new Set(rows.map(r => r.parentElement)).forEach(list => {
      if (!list) return;
      const one = Array.from(list.children).filter(r => r.classList.contains('chk-row') && r.classList.contains('chk-look'));
      const drawn = one.filter(r => r.querySelector(':scope > .chk-ic')).length;
      if (!drawn || drawn === one.length) return;
      one.forEach(r => {
        if (r.querySelector(':scope > .chk-ic')) return;
        const tx = r.querySelector(':scope > .chk-tx'), k = tx ? String(tx.textContent || '') : '';
        r.insertAdjacentHTML('afterbegin', Object.prototype.hasOwnProperty.call(CHK_ICO, k) && k !== '_' ? CHK_ICO[k] : CHK_ICO._);
      });
    });
  }
  const FULL_MS = 320, FULL_EASE = 'cubic-bezier(.2,.8,.2,1)';
  let _fullOn = false, _fullWant = null, _fullPress = false, _fullAnims = [], _fullDeferred = false, _fullGhost = null, _fullGhostLive = null;
  const TALL = { effects: 1, presets: 1, blend: 1, border: 1, element: 1 };
  function headTools(rail, cls) {
    const back = rail && document.body.classList.contains('n-line') && root ? root.querySelector(':scope > .cat-back') : null;
    if (!back) return;
    const head = el('div', 'cat-head-row tf-head' + (cls ? ' ' + cls : ''));
    back.replaceWith(head);
    back.classList.add('cat-back-flex');
    rail.classList.add('tf-head-tools');
    head.append(back, rail);
  }
  const padUp = () => document.body.classList.contains('n-pad');
  function tallPage(layer) {
    if (padUp()) return true;
    if (!layer) return false;
    if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive()) return true;
    if (FM.fxB4r && FM.fxB4r.desk3 && FM.fxB4r.desk3.held()) return true;
    if (['n-tc2', 'n-tm2', 'n-tool-tall'].some(c => document.body.classList.contains(c))) return true;
    if (layer.id !== lastLayerId || (FM.selectionIds && FM.selectionIds().length >= 2) || !viewAllowed(layer, view)) return false;
    if (TALL[view]) return !(view === 'element' && layer.type === 'text');
    return (view === 'transform' && !!FM._mtEasing) || (view === 'volume' && !!FM._volEasing) || (view === 'speed' && !!FM._spdEasing) || !!FM._opaEasing;
  }
  function lineSync() {
    const on = fullWanted(), b = document.body;
    if (b.classList.contains('n-line') !== on) {
      b.classList.toggle('n-line', on);
      if (!on) { const c = document.querySelector('#inspector-panel > .panel-title > .insp-chip'); if (c) c.remove(); }
      if (on && b.classList.contains('am-floating') && FM.dropAddMenuFloat) FM.dropAddMenuFloat();
    }
    return on;
  }
  FM.pcLine = lineSync;
  function fullWanted() {
    if (!frameLook()) return false;
    if (FM.editor && FM.editor.isSimple && FM.editor.isSimple()) return false;
    if (window.matchMedia && !window.matchMedia('(min-width: 701px)').matches) return false;
    return !!document.getElementById('app');
  }
  function fullCalm() { return document.hidden || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function fullGhostDrop() { const g = _fullGhost; _fullGhost = null; if (g && g.parentNode) g.parentNode.removeChild(g); }
  function fullGhostLiveDrop() { const g = _fullGhostLive; _fullGhostLive = null; if (g && g.parentNode) g.parentNode.removeChild(g); }
  function fullGhostTake(panel) {
    if (_fullGhost || !panel || fullCalm()) return;
    const r = panel.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    const g = panel.cloneNode(true);
    g.classList.add('insp-full-ghost'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
    g.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;right:auto;bottom:auto;z-index:9;pointer-events:none;';
    const fi = panel.querySelectorAll('input, textarea'), fo = g.querySelectorAll('input, textarea');
    fo.forEach((d, i) => { if (fi[i]) d.value = fi[i].value; });
    const ci = panel.querySelectorAll('canvas'), co = g.querySelectorAll('canvas');
    co.forEach((d, i) => { const s = ci[i]; if (!s || !(s.width > 0 && s.height > 0)) return; try { const x = d.getContext('2d'); if (x) x.drawImage(s, 0, 0); } catch (e) {} });
    const si = panel.querySelector('#inspector'); g._fmScroll = si ? si.scrollTop : 0;
    _fullGhost = g;
  }
  function fullStop() { const a = _fullAnims; _fullAnims = []; a.forEach(x => { try { x.cancel(); } catch (e) {} }); fullGhostLiveDrop(); }
  function fullSlide(on, dw, top0, pic0) {
    const panel = document.getElementById('inspector-panel'), main = document.getElementById('main');
    if (!dw || fullCalm()) { fullGhostDrop(); return; }
    const o = { duration: FULL_MS, easing: FULL_EASE }, r = panel ? panel.getBoundingClientRect() : null, up = !!(r && r.width > 0 && r.height > 0);
    if (on && up && panel.animate && top0 > r.top + 0.5) { const a = panel.animate([{ top: top0 + 'px' }, { top: r.top + 'px' }], o); a.id = 'insp-full-panel'; _fullAnims.push(a); }
    if (!on && _fullGhost && _fullGhost.animate) {
      const g = _fullGhost; _fullGhost = null; _fullGhostLive = g; document.body.appendChild(g);
      const gi = g.querySelector('#inspector'); if (gi && g._fmScroll) gi.scrollTop = g._fmScroll;
      const s0 = { top: g.style.top, height: g.style.height }, s1 = up ? { top: r.top + 'px', height: r.height + 'px' } : s0;
      const a = g.animate([s0, s1], Object.assign({ fill: 'forwards' }, o)); a.id = 'insp-full-panel'; _fullAnims.push(a);
      const z = g.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: FULL_MS, easing: 'linear', fill: 'forwards' }); z.id = 'insp-full-out'; _fullAnims.push(z);
      a.finished.then(() => { if (_fullGhostLive === g) fullGhostLiveDrop(); }, () => {});
      if (panel && panel.animate) { const f = panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FULL_MS, easing: 'ease-out' }); f.id = 'insp-full-add'; _fullAnims.push(f); }
    } else fullGhostDrop();
    if (main && main.animate) { const b = main.animate([{ transform: 'translateX(' + (-dw / 2) + 'px)' }, { transform: 'none' }], o); b.id = 'insp-full-stage'; _fullAnims.push(b); }
    if (pic0 && FM.fxB4r && FM.fxB4r.picFrom) FM.fxB4r.picFrom(pic0, { d: FULL_MS, e: FULL_EASE }).forEach(a => { a.id = 'insp-full-pic'; _fullAnims.push(a); });
    _fullAnims.forEach(x => { x.finished.then(() => { _fullAnims = _fullAnims.filter(y => y !== x); }, () => {}); });
  }
  function fullHolds(layer) {
    return _fullPress && _fullOn && !!root && fullWanted() && !tallPage(layer);
  }
  function fullDefer(layer) {
    if (!fullHolds(layer)) return false;
    _fullDeferred = true; _fullWant = !!layer;
    return true;
  }
  function fullSet(want) {
    const on = (!!want || padUp()) && fullWanted() && tallPage(FM.selectedLayer(FM.scene));
    if (on === _fullOn) { _fullWant = null; fullGhostDrop(); return; }
    if (_fullPress) { _fullWant = on; return; }
    _fullWant = null;
    const line = document.getElementById('timeline-panel'), pr = document.getElementById('inspector-panel'), r0 = pr ? pr.getBoundingClientRect() : null;
    const top0 = r0 && r0.height > 0 ? r0.top : (line ? line.getBoundingClientRect().top : 0);
    const pic0 = FM.fxB4r && FM.fxB4r.picBox ? FM.fxB4r.picBox() : null;
    fullStop();
    if (on) fullGhostDrop();
    const app = document.getElementById('app'), vp = FM.viewport;
    const keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
    const w0 = app ? (parseFloat(getComputedStyle(app).marginLeft) || 0) : 0;
    _fullOn = on;
    document.body.classList.toggle('insp-full-open', on);
    try { if (FM.pcTransportRoom) FM.pcTransportRoom(); } catch (e) {}
    try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
    if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
    try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    try { if (FM.fitBarsTogether) FM.fitBarsTogether(); } catch (e) {}
    try { if (FM.refreshPreviewScale) FM.refreshPreviewScale(); } catch (e) {}
    const w1 = app ? (parseFloat(getComputedStyle(app).marginLeft) || 0) : 0;
    if (fullWanted()) fullSlide(on, w1 - w0, top0, pic0); else fullGhostDrop();
  }
  let _fullAsk = null, _fullQueued = false;
  function fullAsk(want) {
    _fullAsk = !!want;
    if (_fullQueued) return;
    _fullQueued = true;
    Promise.resolve().then(function () { _fullQueued = false; const w = _fullAsk; _fullAsk = null; if (w != null) fullSet(w); });
  }
  let _fullPid = null, _fullKind = '';
  document.addEventListener('pointerdown', function (e) {
    if (!fullWanted()) { _fullPress = false; return; }
    if (_fullPress && e.pointerId !== _fullPid && !(e.isPrimary && e.pointerType === _fullKind)) return;
    const main = document.getElementById('main');
    _fullPress = !!(main && e.target && e.target.nodeType === 1 && main.contains(e.target));
    _fullPid = e.pointerId; _fullKind = e.pointerType;
  }, true);
  const fullRelease = function (e) {
    if (!_fullPress) return;
    if (e && e.type !== 'blur' && e.pointerId !== _fullPid) return;
    _fullPress = false;
    if (_fullDeferred) {
      _fullDeferred = false; const w = _fullWant; _fullWant = null;
      setTimeout(function () {
        if (_fullPress) { _fullDeferred = true; _fullWant = w; return; }
        try { if (FM.syncSelectionChrome) FM.syncSelectionChrome(); if (FM.syncTopBar) FM.syncTopBar(); } catch (e) {}
        if (FM.inspector) FM.inspector.refresh();
      }, 0);
      return;
    }
    if (_fullWant != null) { const w = _fullWant; _fullWant = null; setTimeout(function () { if (!_fullPress) fullSet(w); else _fullWant = w; }, 0); }
  };
  window.addEventListener('pointerup', fullRelease, true);
  window.addEventListener('pointercancel', fullRelease, true);
  window.addEventListener('blur', fullRelease);
  let _fullGiven = false;
  window.addEventListener('resize', function () {
    lineSync();
    if (_fullOn && !fullWanted()) { _fullOn = false; _fullWant = null; fullStop(); fullGhostDrop(); document.body.classList.remove('insp-full-open'); _fullGiven = true; return; }
    if (_fullGiven && fullWanted()) { _fullGiven = false; if (!_fullOn && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); }
  });
  function typeInBox(box, min) {
    if (min != null && min >= 0) box.setAttribute('inputmode', 'decimal');
    let fresh = false;
    const all = () => { if (document.activeElement !== box) return; try { box.setSelectionRange(0, box.value.length); } catch (_) {} };
    box.addEventListener('focus', () => { fresh = true; all(); setTimeout(() => { if (fresh) all(); }, 0); });
    box.addEventListener('click', () => { if (fresh) all(); fresh = false; });
    box.addEventListener('keydown', () => { fresh = false; });
    box.addEventListener('blur', () => { fresh = false; });
    return box;
  }
  FM.typeInBox = typeInBox;
  function opacityDeskRow(layer) {
    const key = 'opacity', label = 'Opacity', p = () => layer.transform[key];
    const read = () => opaPct(FM.evalProp(p(), FM.time));
    const row = el('div', 'fx-scrub-row im2-opa');
    const animated = FM.isAnimated(p()), onHere = FM.hasKeyframeAt(p(), FM.time);
    const kf = el('button', 'fx-kf' + (animated ? ' active' : '') + (onHere ? ' here' : ''), '◆');
    keyframeName(kf, label, () => layer.transform[key]);
    kf.title = animated ? 'Keyframe at playhead (click to remove)' : 'Animate this property: adds a keyframe at the playhead';
    kf.addEventListener('click', () => { FM.toggleKeyframe(layer, key, FM.time); FM.inspector.refresh(); FM.requestRender(); commitH(); });
    row.appendChild(kf);
    row.appendChild(el('span', 'fx-scrub-label', label));
    const eb = el('button', 'fx-ease' + (animated ? '' : ' mt-dim'));
    eb.innerHTML = MT_ICONS.ease; eb.disabled = !animated;
    eb.title = animated ? 'Opacity easing curve' : 'Opacity easing curve. Add a keyframe (◆) first, then this shapes how it moves between them';
    if (animated) eb.addEventListener('click', () => { FM._opaEasing = { key: key, label: label }; FM.inspector.refresh(); });
    const valBox = el('input', 'fx-scrub-val'); valBox.type = 'text'; valBox.setAttribute('aria-label', label); valBox.value = read() + '%'; typeInBox(valBox, 0);
    const apply = (v, commit) => {
      FM.setTransform(layer, key, opaOf(v), FM.time); valBox.value = read() + '%'; FM.requestRender();
      if (commit) { commitH(); if (FM.isAnimated(p())) { FM.timeline.rebuild(); FM.inspector.refresh(); } }
    };
    const strip = tickStrip({ min: 0, max: 100, step: 1, unit: '%', dflt: 100, read: read, apply: v => apply(v, false),
      release: () => { commitH(); if (FM.isAnimated(p())) { FM.timeline.rebuild(); FM.inspector.refresh(); } } });
    rulerV2Strip(strip, valBox, { label: label, unit: '', suffix: '%' });
    valBox.addEventListener('change', () => { const v = parseFloat(valBox.value); if (!isNaN(v)) { apply(v, true); strip._sync(read()); } else valBox.value = read() + '%'; });
    valBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') valBox.blur(); });
    row.appendChild(eb); row.appendChild(strip); row.appendChild(valBox);
    return row;
  }
  function rangeRow(label, get, set, min, max, step, onCommit, qForce, top, bottom) {
    step = step || 1;
    const end = () => top ? Math.max(min, Math.min(max, top())) : max;
    const start = () => bottom ? Math.min(max, Math.max(min, bottom())) : min;
    const prec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
    const wrap = el('div', 'prop-wrap');
    const row = el('div', 'prop-row prop-row--scrub');
    row.appendChild(el('label', null, label));
    const val = el('input', 'fx-scrub-val'); val.type = 'text'; val.setAttribute('aria-label', label); val.value = (+get()).toFixed(prec); typeInBox(val, min);
    const strip = tickStrip({
      min: min, max: max, step: step, unit: '', dflt: null, q: qForce || 0, read: () => +get(),
      snap: bottom ? v => Math.max(start(), Math.min(v, end())) : (top ? v => Math.min(v, end()) : null),
      apply: (v) => { set(v); val.value = v.toFixed(prec); FM.requestRender(); },
      release: () => { commitH(); if (onCommit) onCommit(); },
    });
    if (top || bottom) rulerV2Strip(strip, val, { label: label, unit: rulerUnit(label), fine: (step > 1 && rulerUnit(label)) ? 1 : 0, suffix: '', top: top ? end : null, bottom: bottom ? start : null });
    rulerV2Strip(strip, val, { label: label, unit: rulerUnit(label), fine: (step > 1 && rulerUnit(label)) ? 1 : 0, suffix: '' });
    val.addEventListener('change', () => {
      const v = parseFloat(val.value);
      if (isNaN(v)) { val.value = rulerWords(strip, +get(), prec, ''); return; }
      const c = Math.max(start(), Math.min(end(), v));
      set(c); val.value = c.toFixed(prec); strip._sync(c);
      if (strip._v2) { strip._sync(+get()); strip._v2.again(); }
      FM.requestRender(); commitH(); if (onCommit) onCommit();
    });
    val.addEventListener('keydown', (e) => { if (e.key === 'Enter') val.blur(); });
    row.appendChild(strip); row.appendChild(val);
    wrap.appendChild(row);
    return wrap;
  }
  function normHex(c) { c = String(c == null ? '#000000' : c).trim().toLowerCase(); let h = c.replace('#', ''); if (/^[0-9a-f]{3}$/.test(h)) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return /^[0-9a-f]{6}$/.test(h) ? '#' + h : '#000000'; }
  function addRecentColor(c) {
    c = normHex(c);
    let stored = [];
    try { const s = JSON.parse(localStorage.getItem('fm.recentColors') || '[]'); if (Array.isArray(s)) stored = s.filter(x => typeof x === 'string' && /^#[0-9a-f]{6}$/.test(x)); } catch (e) {}
    FM.recentColors = Array.from(new Set([c].concat(stored, FM.recentColors || []))).slice(0, 12);
    try { localStorage.setItem('fm.recentColors', JSON.stringify(FM.recentColors)); } catch (e) {}
  }
  function keepOf(o, k) { const was = JSON.stringify(o[k]); return () => { if (was === undefined) delete o[k]; else o[k] = JSON.parse(was); }; }
  function colorField(getVal, setVal, o) {
    const cont = el('div', 'color-field-wrap'), keep = o && (o.keep || (o.of ? () => keepOf(o.of[0], o.of[1]) : null));
    const wrap = el('div', 'color-field');
    const sw = document.createElement('input'); sw.type = 'color'; sw.value = normHex(getVal());
    const hex = document.createElement('input'); hex.type = 'text'; hex.className = 'hex-input'; hex.spellcheck = false; hex.maxLength = 7; hex.value = normHex(getVal());
    typeInBox(hex, null);
    const apply = (v) => { const n = normHex(v); setVal(n); sw.value = n; FM.requestRender(); };
    const commitColor = () => { addRecentColor(getVal()); commitH(); if (o && o.after) o.after(); };
    const back = p => { p(); if (o.show) o.show(); sw.value = hex.value = normHex(getVal()); FM.requestRender(); };
    let put = null, worn = null;
    const wear = c => { if (worn === null && keep) put = keep(); worn = c; hex.value = c; apply(c); };
    FM.colourPick(sw, wear, c => { if (worn !== c) wear(c); worn = put = null; addRecentColor(c); commitH(); if (o && o.landed) o.landed(); }, () => {
      const p = put, any = worn !== null; worn = put = null;
      if (p) back(p); else if (any) { hex.value = sw.value; apply(sw.value); }
    });
    const asHex = t => (/^\s*#?([0-9a-f]{3}|[0-9a-f]{6})\s*$/i.test(t) ? normHex(t) : '');
    let typed = null;
    hex.addEventListener('input', () => { if (!typed) typed = { c: normHex(getVal()), put: keep ? keep() : null }; const v = asHex(hex.value); if (v) apply(v); });
    const settle = () => {
      const t = typed, v = asHex(hex.value); typed = null;
      if (t && v && v !== t.c) commitColor();
      else if (t) { if (t.put) back(t.put); else if (normHex(getVal()) !== t.c) apply(t.c); if (!v && FM.toast) FM.toast('Not a colour: try #FF4B54'); }
      hex.value = normHex(getVal());
    };
    hex.addEventListener('change', settle);
    hex.addEventListener('blur', settle);
    wrap.append(sw, hex);
    cont._resync = () => { const n = normHex(getVal()); sw.value = n; if (document.activeElement !== hex) hex.value = n; };
    if (FM.eyedropper) {
      const drop = el('button', 'eyedrop-btn');
      drop.type = 'button'; drop.title = 'Pick a colour from the video';
      drop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 3a2.1 2.1 0 0 1 0 3l-1.5 1.5 2 2L9 20l-5 1 1-5 10.5-10.5-1.5-1.5A2.1 2.1 0 0 1 16 2.5"/><path d="M14.5 6.5l3 3"/></svg>';
      drop.addEventListener('click', () => FM.eyedropper.pick(c => { apply(c); hex.value = normHex(c); commitColor(); FM.inspector.refresh(); }));
      wrap.appendChild(drop);
    }
    cont.appendChild(wrap);
    if (FM.recentColors && FM.recentColors.length) {
      const rec = el('div', 'color-recents');
      FM.recentColors.slice(0, 10).forEach(c => {
        const chip = document.createElement('button'); chip.className = 'swatch-chip'; chip.style.background = c; chip.title = c.toUpperCase();
        chip.addEventListener('click', () => { apply(c); hex.value = normHex(c); commitColor(); FM.inspector.refresh(); });
        rec.appendChild(chip);
      });
      cont.appendChild(rec);
    }
    return cont;
  }
  FM._colorField = colorField;
  function presetsChanged() {
    if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
  }
  let presetQuery = '', presetTag = '';

  FM.presetTags = {
    _key: 'fm.presettags',
    all() { try { const o = JSON.parse(localStorage.getItem(this._key) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } },
    _write(o, quiet) {
      try { localStorage.setItem(this._key, JSON.stringify(o)); }
      catch (e) { if (FM.toast) FM.toast('Storage full. Tag not saved'); return; }
      if (!quiet) presetsChanged();
    },
    get(key) { const t = this.all()[key]; return Array.isArray(t) ? t.filter(x => typeof x === 'string') : []; },
    set(key, tags, quiet) {
      const o = this.all(), seen = Object.create(null), out = [];
      (tags || []).forEach(t => {
        const v = String(t).trim(); if (!v) return;
        const k = v.toLowerCase(); if (seen[k]) return;
        seen[k] = 1; out.push(v);
      });
      if (out.length) o[key] = out; else delete o[key];
      this._write(o, quiet);
    },
    move(from, to) { const o = this.all(); if (!(from in o)) return; o[to] = o[from]; delete o[from]; this._write(o, true); },
    forget(key) { const o = this.all(); if (!(key in o)) return false; delete o[key]; this._write(o, true); return true; },
    list() {
      const o = this.all(), seen = Object.create(null), out = [];
      Object.keys(o).forEach(k => (o[k] || []).forEach(t => {
        const lk = String(t).toLowerCase(); if (seen[lk]) return; seen[lk] = 1; out.push(t);
      }));
      return out.sort((a, b) => a.localeCompare(b));
    }
  };
  const floored = new Map();
  const spanOf = layer => { const f = floored.get(layer.id); return f && f.sp === layer.speed && f.dur === layer.duration ? f.span : (+layer.duration || 0) * FM.speedAt(layer, +layer.start || 0); };
  const keepSpan = (layer, sp, span) => { if (span / sp < 0.1) floored.set(layer.id, { sp: sp, dur: layer.duration, span: span }); else floored.delete(layer.id); };
  FM.heldSpan = spanOf;
  FM.copyClipSpan = function (from, to) { if (floored.has(from)) floored.set(to, floored.get(from)); };
  FM.resetClipSpeed = function (layer) {
    const durBefore = layer.duration;
    const span = FM.isAnimated(layer.speed) ? FM.layerSourceAdvance(layer, layer.duration) : spanOf(layer);
    layer.speed = 1; layer.duration = Math.max(0.1, span); floored.delete(layer.id);
    const mm = FM.media.get(layer.id);
    const srcDur = (mm && mm.duration) ? mm.duration : Infinity;
    if (isFinite(srcDur)) layer.duration = Math.max(0.1, Math.min(layer.duration, srcDur - (layer.trimStart || 0)));
    if (FM.scaleLayerKeyframes && durBefore > 0) FM.scaleLayerKeyframes(layer, layer.duration / durBefore);
    if (FM.refitGroupsFor) FM.refitGroupsFor(layer);
    const end = layer.start + layer.duration;
    if (end > FM.scene.project.duration) FM.scene.project.duration = end;
    if (mm && mm.el) { try { mm.el.playbackRate = 1; } catch (e) {} }
  };
  FM.setClipSpeed = function (layer, sp) {
    const durBefore = layer.duration;
    const span = spanOf(layer);
    layer.speed = sp;
    layer.duration = Math.max(0.1, span / sp);
    const mm = FM.media.get(layer.id);
    const srcDur = (mm && mm.duration) ? mm.duration : Infinity;
    if (layer.type === 'video' && isFinite(srcDur)) {
      layer.duration = Math.max(0.1, Math.min(layer.duration, (srcDur - (layer.trimStart || 0)) / sp));
    }
    keepSpan(layer, sp, span);
    if (durBefore > 0 && FM.scaleLayerKeyframes) FM.scaleLayerKeyframes(layer, layer.duration / durBefore);
    if (FM.refitGroupsFor) FM.refitGroupsFor(layer);
    const end = layer.start + layer.duration;
    if (end > FM.scene.project.duration) FM.scene.project.duration = end;
  };
  const toLines = (layer, both) => {
    if (!FM.fullEditor()) return; const F = FM.frames, held = spanOf(layer), s0 = layer.start, e = s0 + layer.duration, end = F.on(e) ? e : F.time(F.first(e)), s = both && !F.on(s0) ? F.head(s0, end) : s0;
    if (end === e && s === s0) return; layer.start = s; layer.duration = end - s; floored.set(layer.id, { sp: layer.speed, dur: layer.duration, span: held });
  };
  ['setClipSpeed', 'resetClipSpeed'].forEach(k => {
    const was = FM[k];
    FM[k] = function (layer, sp) {
      was.call(FM, layer, sp); const d = layer.duration; toLines(layer); if (layer.duration === d) return;
      if (FM.scaleLayerKeyframes) FM.scaleLayerKeyframes(layer, layer.duration / d); if (FM.refitGroupsFor) FM.refitGroupsFor(layer);
      FM.scene.project.duration = Math.max(FM.scene.project.duration, layer.start + layer.duration);
    };
  });
  FM.overPreset = (store, name) => !store.list().some(p => p.name === name) || confirm('Replace your preset “' + name + '”?');
  FM.fxPresets = {
    _key: 'fm.fxpresets',
    builtins: [],
    saved() { return FM.storage.listFor(this._key); },
    list() { return this.builtins.concat(this.saved()); },
    _write(arr, what) { if (!FM.storage.saveList(this._key, arr, true)) { if (FM.toast) FM.toast('Storage full. Preset not ' + (what || 'saved')); return false; } presetsChanged(); return true; },
    save(name, effects) { if (!name) return false; const arr = this.saved().filter(p => p.name !== name); arr.push({ name: name, effects: FM.fxRegistry.hitLoose(JSON.parse(JSON.stringify(effects || [], FM.jsonReplacer))) }); return this._write(arr); },
    get(name) { return this.list().find(p => p.name === name); },
    rename(oldName, newName) {
      const to = String(newName || '').trim();
      if (!to || to === oldName) return false;
      const arr = this.saved(), p = arr.filter(x => x.name === oldName)[0];
      if (!p) return false;
      if (this.get(to)) { if (FM.toast) FM.toast('There is already a preset called “' + to + '”'); return false; }
      p.name = to;
      if (!this._write(arr)) return false;
      FM.presetTags.move('fp:' + oldName, 'fp:' + to);
      presetsChanged();
      return true;
    },
    remove(name) { if (this._write(this.saved().filter(p => p.name !== name), 'deleted') && FM.presetTags.forget('fp:' + name)) presetsChanged(); }
  };
  function sanitizeFxList(list) {
    const arr = (Array.isArray(list) ? list : []).filter(Boolean);
    if (!arr.length) return [];
    if (!(FM.storage && FM.storage._sanitizeEffects)) return [];
    const holder = { effects: arr };
    try { FM.storage._sanitizeEffects(holder); } catch (e) { return []; }
    return Array.isArray(holder.effects) ? FM.spine.hisFx(holder.effects) : [];
  }
  FM._twiceFx = (l, i) => l.splice(i + 1, 0, FM.spine.hisFx([JSON.parse(JSON.stringify(l[i], FM.jsonReplacer))])[0]);
  FM._sanitizeFxList = sanitizeFxList;
  const fxCount = list => list.reduce((n, f) => n + (FM.isFxContainer && FM.isFxContainer(f) ? (f.effects || []).length : 1), 0);
  const lookLeaves = (layer, list) => {
    const R = FM.fxRegistry, had = (Array.isArray(list) ? list : []).filter(knownFx), all = fxCount(had);
    const got = layer.type === 'null' ? fxCount(had.map(f => R.fitToLayer(f, layer)).filter(Boolean)) : R.takesEffects(layer) ? all : 0;
    return got === all ? '' : got ? ' without some of its effects' : ' without its effects';
  };
  const knownFx = fx => !!fx && typeof fx === 'object' && typeof fx.type === 'string' && !!FM.fxRegistry.get((FM.fxRegistry.migrate ? FM.fxRegistry.migrate(fx) : fx).type);

  FM.fxClipboard = {
    _key: 'fm.fxclip',
    copy(fxOrList, from) {
      const list = (Array.isArray(fxOrList) ? fxOrList : [fxOrList]).filter(Boolean);
      if (!list.length) return false;
      const box = Number.isFinite(from) ? { from: from, fx: list } : list;
      try { localStorage.setItem(this._key, JSON.stringify(box, FM.jsonReplacer)); return true; }
      catch (e) { return false; }
    },
    read(at) {
      try {
        let raw = JSON.parse(localStorage.getItem(this._key) || 'null');
        if (!raw) return [];
        const boxed = !Array.isArray(raw) && typeof raw === 'object' && Array.isArray(raw.fx) && !raw.type;
        const from = (boxed && Number.isFinite(raw.from)) ? raw.from : null;
        if (boxed) raw = raw.fx;
        const list = Array.isArray(raw) ? raw : [raw];
        const usable = sanitizeFxList(list.filter(knownFx));
        usable.forEach(fx => {
          if (FM.eachFxRef) FM.eachFxRef(fx, (k, v) => { if (!FM.layerById(FM.scene, v)) fx.params[k] = ''; });
          else if (fx && fx.params && fx.params.source && !FM.layerById(FM.scene, fx.params.source)) fx.params.source = '';
        });
        if (from !== null && Number.isFinite(at) && FM.shiftFxKeyframes) FM.shiftFxKeyframes(usable, at - from);
        FM.fxRegistry.hitLoose(usable);
        return usable;
      } catch (e) { return []; }
    },
    count() { return this.read().length; },
    label() {
      const list = this.read();
      if (!list.length) return null;
      if (list.length === 1) { const reg = FM.fxRegistry.get(list[0].type); return (reg && reg.label) || list[0].type; }
      return list.length + ' effects';
    }
  };
  let _fxReorderAt = 0;
  const _justReordered = () => (performance.now() - _fxReorderAt) < 400;
  function afterFx() { FM.inspector.refresh(); FM.timeline.rebuild(); FM.requestRender(); if (FM.history) FM.history.commit(); }
  function leaveFxBrowser() { if (FM.fxSheetOpen && FM.fxSheetOpen() && FM.fxSheetExit) FM.fxSheetExit(); }
  const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
  function xyDelta(prop) {
    if (!prop || typeof prop !== 'object' || !Array.isArray(prop.kf) || !prop.kf.length) return null;
    const c = clone(prop), v0 = c.kf[0].v || 0;
    c.kf.forEach(k => { k.v = (k.v || 0) - v0; });
    return c;
  }
  function xyRebase(delta, base) {
    const c = clone(delta);
    c.kf.forEach(k => { k.v = (k.v || 0) + base; });
    return c;
  }
  function shiftKf(prop, dt) {
    if (!prop || typeof prop !== 'object' || !Array.isArray(prop.kf)) return clone(prop);
    const c = clone(prop);
    c.kf.forEach(k => { k.t = Math.max(0, (k.t || 0) + dt); });
    return c;
  }
  function restScale(prop) {
    if (typeof prop === 'number' && isFinite(prop)) return prop;
    const k = FM.isAnimated(prop) ? prop.kf.find(q => typeof q.v === 'number' && Math.abs(q.v) > 1e-6) : null;
    return k ? k.v : 1;
  }
  function scaleRel(prop) {
    if (!FM.isAnimated(prop)) return null;
    const c = clone(prop), ref = restScale(prop);
    c.kf.forEach(k => { k.v = (typeof k.v === 'number' ? k.v : ref) / ref; });
    return c;
  }
  function scaleRebase(rel, base) {
    const c = clone(rel);
    c.kf.forEach(k => { k.v = (typeof k.v === 'number' ? k.v : 1) * base; });
    return c;
  }
  const animOnly = p => (FM.isAnimated(p) ? p : null);
  FM.layerPresets = {
    _key: 'fm.layerpresets',
    list() { return FM.storage.listFor(this._key); },
    _write(arr, what) { if (!FM.storage.saveList(this._key, arr, true)) { if (FM.toast) FM.toast('Storage full. Preset not ' + (what || 'saved')); return false; } presetsChanged(); return true; },
    save(name, layer) {
      if (!name || !layer) return;
      const tr = layer.transform || {};
      const data = {
        effects: FM.shiftFxKeyframes(clone(layer.effects || []), -(layer.start || 0)), effectsFromStart: true,
        fill: layer.fill, fillMode: layer.fillMode, fillOpacity: layer.fillOpacity, fillImage: layer.fillImage, fillImgX: clone(layer.fillImgX), fillImgY: clone(layer.fillImgY), fillGradient: clone(layer.fillGradient), stroke: clone(layer.stroke),
        shadow: clone(layer.shadow), blendMode: layer.blendMode, colorGrade: clone(layer.colorGrade),
        cornerRadius: layer.cornerRadius,
        transform: {
          rotation: animOnly(shiftKf(tr.rotation, -(layer.start || 0))), scaleRel: scaleRel(shiftKf(tr.scale, -(layer.start || 0))), opacity: animOnly(shiftKf(tr.opacity, -(layer.start || 0))),
          xDelta: xyDelta(shiftKf(tr.x, -(layer.start || 0))), yDelta: xyDelta(shiftKf(tr.y, -(layer.start || 0))),
        },
      };
      FM.fxRegistry.hitLoose(data.effects);
      const arr = this.list().filter(p => p.name !== name);
      arr.unshift({ name: name, data: data });
      return this._write(arr);
    },
    rename(oldName, newName) {
      const to = String(newName || '').trim();
      if (!to || to === oldName) return false;
      const arr = this.list(), p = arr.filter(x => x.name === oldName)[0];
      if (!p) return false;
      if (arr.some(x => x !== p && x.name === to)) { if (FM.toast) FM.toast('There is already a preset called “' + to + '”'); return false; }
      p.name = to;
      if (!this._write(arr)) return false;
      FM.presetTags.move('lp:' + oldName, 'lp:' + to);
      const from = ((FM.scene && FM.scene.layers) || []).filter(l => l && l.fromPreset === oldName);
      from.forEach(l => { l.fromPreset = to; });
      if (from.length && FM.storage && FM.storage.markDirty) { FM.storage.markDirty(); FM.storage.save(); }
      presetsChanged();
      return true;
    },
    apply(name, layer) {
      const p = this.list().find(x => x.name === name);
      if (!p || !layer) return;
      const no = this.applyTo(p.data, layer);
      layer.fromPreset = name;
      afterFx();
      if (FM.canvasEdit) FM.canvasEdit.update();
      return no;
    },
    update(name, layer) {
      if (!name || !layer) return false;
      if (!this.list().some(x => x.name === name)) return false;
      return this.save(name, layer);
    },
    applyTo(d, layer) {
      if (!d || !layer) return;
      let fxs = sanitizeFxList(clone(d.effects) || []); const some = fxs.length;
      if (layer.type === 'null') fxs = fxs.map(f => FM.fxRegistry.fitToLayer(f, layer)).filter(Boolean);
      if (FM.fxRegistry.takesEffects(layer) && (fxs.length || !some || layer.type !== 'null')) {
        layer.effects = fxs;
        if (d.effectsFromStart === true) FM.shiftFxKeyframes(layer.effects, layer.start || 0);
      }
      if (d.fill != null && layer.type === 'shape') layer.fill = d.fill;
      if (d.fillMode != null && (layer.type === 'shape' || layer.type === 'text')) layer.fillMode = d.fillMode;
      if (d.fillOpacity != null) layer.fillOpacity = d.fillOpacity;
      if (d.fillImage !== undefined && layer.type === 'shape') { if (d.fillImage) layer.fillImage = d.fillImage; else delete layer.fillImage; }
      if (d.fillImage !== undefined && layer.type === 'shape') ['fillImgX', 'fillImgY'].forEach(k => { if (d[k] !== undefined) layer[k] = clone(d[k]); });
      if (d.fillGradient !== undefined && (layer.type === 'shape' || layer.type === 'text')) layer.fillGradient = clone(d.fillGradient);
      if (d.stroke && (layer.type === 'shape' || layer.type === 'text')) layer.stroke = clone(d.stroke);
      if (d.shadow) layer.shadow = clone(d.shadow);
      const bare = overNothing(layer, d.blendMode); if (d.blendMode && !bare) layer.blendMode = d.blendMode;
      if (d.colorGrade !== undefined) layer.colorGrade = clone(d.colorGrade);
      if (d.cornerRadius != null && layer.type === 'shape') layer.cornerRadius = d.cornerRadius;
      const tr = layer.transform, dt = d.transform || {}, t0 = layer.start || 0;
      if (FM.isAnimated(dt.rotation)) tr.rotation = shiftKf(dt.rotation, t0);
      const sRel = dt.scaleRel || scaleRel(dt.scale);
      if (sRel) tr.scale = shiftKf(scaleRebase(sRel, restScale(tr.scale)), t0);
      if (FM.isAnimated(dt.opacity)) tr.opacity = shiftKf(dt.opacity, t0);
      if (dt.xDelta) tr.x = shiftKf(xyRebase(dt.xDelta, FM.evalProp(tr.x, FM.time)), t0);
      if (dt.yDelta) tr.y = shiftKf(xyRebase(dt.yDelta, FM.evalProp(tr.y, FM.time)), t0);
      if (FM.storage_sanitizeUnsafeValues) FM.storage_sanitizeUnsafeValues(layer);
      return bare ? FM.CLIP_NOTHING_BELOW : '';
    },
    remove(name) { if (this._write(this.list().filter(p => p.name !== name), 'deleted') && FM.presetTags.forget('lp:' + name)) presetsChanged(); },
  };
  const TICK = 7;
  const FINE_STOPS = [
    { from: 0,   rate: 1 },
    { from: 34,  rate: 0.4 },
    { from: 90,  rate: 0.15 },
  ];
  function scrubGrid(fine, step, q) {
    if (!fine) return q;
    const s = +step;
    return (isFinite(s) && s > 0) ? s : q;
  }
  FM._scrubGrid = scrubGrid;
  FM._tickQuantum = tickQuantum;
  FM._buildCategorySrc = function () { return String(buildCategory); };

  function fineRate(clientY, strip) {
    const r = strip.getBoundingClientRect();
    const away = clientY < r.top ? (r.top - clientY) : (clientY > r.bottom ? (clientY - r.bottom) : 0);
    let rate = 1;
    for (let i = 0; i < FINE_STOPS.length; i++) if (away >= FINE_STOPS[i].from) rate = FINE_STOPS[i].rate;
    return rate;
  }
  FM._fineRate = fineRate;
  const NOTCH_BUDGET = 400;
  function tickQuantum(min, max, step, unit) {
    const span = max - min;
    if (!(step > 0)) step = span > 0 ? span / NOTCH_BUDGET : 1;
    if (!(span > 0) || span / step <= NOTCH_BUDGET) return step;
    const legal = q => { const m = q / step; return m >= 1 - 1e-6 && Math.abs(m - Math.round(m)) < 1e-6; };
    const snap = q => Math.round(q / step) * step;
    if (unit === '°') { for (const q of [1, 5, 15, 45]) if (legal(q) && span / q <= NOTCH_BUDGET) return snap(q); }
    for (let k = -3; k <= 6; k++) for (const m of [1, 2, 5]) { const q = m * Math.pow(10, k); if (legal(q) && span / q <= NOTCH_BUDGET) return snap(q); }
    return Math.ceil(span / NOTCH_BUDGET / step) * step;
  }
  FM._tickQuantum = tickQuantum;
  const GLIDE_MIN_FLICK = 0.6;
  const GLIDE_MIN_FLICK_MOUSE = 0.25;
  const GLIDE_WINDOW = 100;
  const GLIDE_REST = 80;
  const GLIDE_MAX_V = 3.2;
  const GLIDE_FRICTION = 0.947;
  const GLIDE_STOP = 0.004;
  FM.glideTuning = { friction: GLIDE_FRICTION, maxV: GLIDE_MAX_V, minFlick: GLIDE_MIN_FLICK, minFlickMouse: GLIDE_MIN_FLICK_MOUSE,
    window: GLIDE_WINDOW, rest: GLIDE_REST, stopAt: GLIDE_STOP };
  FM.rulersWait = () => rulerWaits.size > 0;
  function attachGlide(node, applyDx, onSettle, axis) {
    let drag = null, raf = 0;
    const along = e => axis === 'y' ? e.clientY : e.clientX;
    const otherGlideFinger = e => !!(drag && drag.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && node.hasPointerCapture && node.hasPointerCapture(drag.pid));
    const owed = () => { if (raf) { stop(); settle(); } };
    const stop = () => { rulerWaits.delete(owed); if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    const settle = () => { rulerWaits.delete(owed); if (onSettle) onSettle(); };
    node.addEventListener('pointerdown', e => {
      if (e._fmHand) return;
      if (otherGlideFinger(e)) { e.preventDefault(); return; }
      stop();
      drag = { pid: e.pointerId, kind: e.pointerType, mouse: e.pointerType === 'mouse', trail: [{ x: along(e), t: e.timeStamp }] };
    });
    node.addEventListener('pointermove', e => {
      if (!drag || otherGlideFinger(e)) return;
      const tr = drag.trail; tr.push({ x: along(e), t: e.timeStamp });
      while (tr.length > 2 && tr[1].t <= e.timeStamp - GLIDE_WINDOW) tr.shift();
    });
    const releaseV = (e) => {
      const tr = drag.trail, last = tr[tr.length - 1];
      if (e.timeStamp - last.t > GLIDE_REST) return 0;
      let i = tr.length - 1;
      while (i > 0 && tr[i - 1].t >= last.t - GLIDE_WINDOW) i--;
      if (i === tr.length - 1 && i > 0) i--;
      const dt = last.t - tr[i].t;
      return dt >= 8 ? (last.x - tr[i].x) / dt : 0;
    };
    const release = (e) => {
      if (!drag || otherGlideFinger(e)) return;
      const min = drag.mouse ? GLIDE_MIN_FLICK_MOUSE : GLIDE_MIN_FLICK;
      const v0 = releaseV(e);
      let v = Math.max(-GLIDE_MAX_V, Math.min(GLIDE_MAX_V, isFinite(v0) ? v0 : 0));
      drag = null;
      if (Math.abs(v) < min) { settle(); return; }
      let last = null;
      const step = (now) => {
        if (!node.isConnected) { raf = 0; settle(); return; }
        const dt = last === null ? 1000 / 60 : Math.min(48, now - last); last = now;
        if (!(dt > 0)) { raf = requestAnimationFrame(step); return; }
        v *= Math.pow(GLIDE_FRICTION, dt / 16.67);
        const alive = applyDx(v * dt);
        if (alive && Math.abs(v) > GLIDE_STOP) raf = requestAnimationFrame(step);
        else { raf = 0; settle(); }
      };
      raf = requestAnimationFrame(step); rulerWaits.add(owed);
    };
    node.addEventListener('pointerup', release);
    node.addEventListener('pointercancel', e => { if (!drag || otherGlideFinger(e)) return; drag = null; settle(); });
    return { stop: stop, cancelDrag: () => { drag = null; if (raf) { stop(); settle(); } } };
  }
  FM._attachGlide = attachGlide;
  function mkClamp(min, max) {
    return v => { if (min != null) v = Math.max(min, v); if (max != null) v = Math.min(max, v); return v; };
  }
  function scrubGesture(getVal, setVal, clamp) {
    let g = null;
    return {
      begin: () => { g = { base: getVal(), acc: 0 }; },
      end: () => { g = null; },
      apply: (step) => {
        if (!g) g = { base: getVal(), acc: 0 };
        g.acc += step;
        const raw = g.base + g.acc, v = clamp ? clamp(raw) : raw;
        g.acc = v - g.base;
        setVal(v);
        return Math.abs(v - raw) < 1e-9;
      }
    };
  }
  FM._scrubGesture = scrubGesture;
  function offGapSnap(gap, v, from) {
    if (!(v > 0 && v < gap)) return v;
    return (from != null && from >= gap) ? 0 : gap;
  }
  FM._offGapSnap = offGapSnap;
  function tickStrip(o) {
    const strip = el('div', 'fx-scrub');
    const q = (o.q > 0) ? o.q : tickQuantum(o.min, o.max, o.step, o.unit);
    strip.dataset.q = String(q);
    strip.dataset.tick = String(TICK);
    const ruler = el('div', 'fx-scrub-ticks');
    const totalPx = ((o.max - o.min) / q) * TICK;
    const WIN = 4000;
    const virt = totalPx > WIN;
    ruler.style.width = (virt ? WIN : totalPx) + 'px';
    const marks = [];
    const mark = (v, isEnd) => {
      if (v == null || isNaN(v) || v < o.min - 1e-9 || v > o.max + 1e-9) return;
      for (let i = 0; i < marks.length; i++) if (Math.abs(marks[i].v - v) < q / 2) { if (isEnd) marks[i].end = true; return; }
      marks.push({ v: v, end: !!isEnd });
    };
    mark(o.min, true); mark(o.max, true);
    mark((o.min + o.max) / 2);
    if (o.min < 0 && o.max > 0) mark(0);
    mark(o.dflt);
    if (o.unit === '°') for (let a = Math.ceil(o.min / 45) * 45; a <= o.max + 1e-9; a += 45) mark(a);
    const markEls = marks.map(m => { const d = el('div', 'fx-scrub-mark' + (m.end ? ' end' : '')); d.__v = ((m.v - o.min) / q) * TICK; ruler.appendChild(d); return d; });
    strip.appendChild(ruler); strip.appendChild(el('div', 'fx-scrub-notch'));
    const place = () => { markEls.forEach(d => { d.style.left = (d.__v - base) + 'px'; }); };
    let base = 0;
    place();
    const sync = v => {
      const off = ((v - o.min) / q) * TICK;
      if (virt) {
        const want = Math.round(Math.max(0, Math.min(totalPx - WIN, off - WIN / 2)));
        if (want !== base) {
          base = want;
          ruler.style.backgroundPositionX = (-(base % 35)) + 'px, ' + (-(base % TICK)) + 'px';
          place();
        }
      }
      ruler.style.transform = 'translateX(' + (base - off) + 'px)';
    };
    sync(o.read());
    let drag = null, pend = null, cur = o.read(), lastApplied = null;
    const applyDx = (dx, fine) => {
      const before = cur;
      cur = Math.max(o.min, Math.min(o.max, cur - dx * q / TICK));
      const grid = scrubGrid(fine, o.step, q);
      let v = Math.max(o.min, Math.min(o.max, o.min + Math.round((cur - o.min) / grid) * grid));
      if (o.snap) { const s = o.snap(v, lastApplied != null ? lastApplied : o.read()); if (s !== v) { v = s; cur = s; } }
      if (v !== lastApplied) { lastApplied = v; o.apply(v); sync(v); }
      return Math.abs(cur - before) > 1e-9;
    };
    strip._drag = dxs => { cur = o.read(); lastApplied = null; dxs.forEach(dx => applyDx(dx, false)); };
    const glide = attachGlide(strip, applyDx, () => { o.release(); });
    const LOCK = 6;
    const fxOwner = () => drag ? { id: drag.pid, kind: drag.kind } : pend;
    const otherFxFinger = e => { const own = fxOwner(); return !!(own && own.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== own.id && strip.hasPointerCapture && strip.hasPointerCapture(own.id)); };
    strip.addEventListener('pointerdown', (e) => {
      if (e._fmHand) return;
      if (otherFxFinger(e)) { e.preventDefault(); return; }
      cur = o.read(); lastApplied = null;
      if (e.pointerType === 'mouse') {
        drag = { x: e.clientX, pid: e.pointerId, kind: e.pointerType };
        try { strip.setPointerCapture(e.pointerId); } catch (err) {} e.preventDefault();
        return;
      }
      pend = { x: e.clientX, y: e.clientY, id: e.pointerId, kind: e.pointerType };
    });
    const end = e => { if (e && otherFxFinger(e)) return; pend = null; if (drag) { drag = null; glide.cancelDrag(); o.release(); } };
    strip.addEventListener('pointermove', (e) => {
      if (otherFxFinger(e)) return;
      if (pend) {
        const px = e.clientX - pend.x, py = e.clientY - pend.y;
        if (Math.abs(px) < LOCK && Math.abs(py) < LOCK) return;
        if (Math.abs(py) > Math.abs(px)) { pend = null; glide.cancelDrag(); return; }
        drag = { x: pend.x, pid: pend.id, kind: pend.kind };
        try { strip.setPointerCapture(pend.id); } catch (err) {}
        pend = null;
      }
      if (!drag) return; if (e.pointerType === 'mouse' && e.buttons === 0) return end();
      const dx = e.clientX - drag.x; drag.x = e.clientX;
      const rate = fineRate(e.clientY, strip);
      drag.fine = rate < 1;
      if (dx) applyDx(dx * rate, rate < 1);
    });
    strip.addEventListener('pointerup', e => {
      if (otherFxFinger(e)) return;
      if (drag && drag.fine) glide.cancelDrag();
      pend = null; drag = null;
    });
    strip.addEventListener('pointercancel', end);
    strip.addEventListener('lostpointercapture', (e) => { if (e.target === strip) end(e); });
    strip._sync = sync;
    strip._o = o;
    return strip;
  }
  FM._tickStrip = tickStrip;
  function fxPathOf(layer, fx) {
    if (!layer || !fx) return null;
    const afx = (layer.audioFx || []).indexOf(fx);
    if (afx >= 0) return ['afx', afx];
    let at = null;
    if (FM.eachFx) FM.eachFx(layer, (f, path) => { if (!at && f === fx) at = ['fx'].concat(path); });
    if (at) return at;
    (Array.isArray(layer.captions) ? layer.captions : []).forEach((c, k) => {
      const j = (c && Array.isArray(c.effects)) ? c.effects.indexOf(fx) : -1;
      if (!at && j >= 0) at = ['cue', k, j];
    });
    return at;
  }
  function fxAtPath(layer, at) {
    if (!layer || !Array.isArray(at)) return null;
    if (at[0] === 'afx') return (layer.audioFx || [])[at[1]] || null;
    if (at[0] === 'cue') { const c = (layer.captions || [])[at[1]]; return (c && Array.isArray(c.effects) && c.effects[at[2]]) || null; }
    const top = (layer.effects || [])[at[1]];
    if (at.length < 3) return top || null;
    return (top && FM.isFxContainer(top) && top.effects[at[2]]) || null;
  }
  function fxEasingTarget(layer, info, audio) {
    if (!layer || !info) return null;
    if (!info.fx) return ((audio ? layer.audioFx : layer.effects) || [])[info.fxIdx] || null;
    let fx = fxPathOf(layer, info.fx) ? info.fx : null;
    if (!fx && info.at) { const f = fxAtPath(layer, info.at); if (f && f.type === info.fx.type) fx = f; }
    if (!fx) return null;
    const isAudio = (layer.audioFx || []).indexOf(fx) >= 0;
    return isAudio === !!audio ? fx : null;
  }
  function fxDecimals(step) { return step >= 1 ? 0 : (step >= 0.1 ? 1 : (step >= 0.01 ? 2 : 3)); }
  function fxScrubber(fx, p, layer, fxIdx) {
    const row = el('div', 'fx-scrub-row');
    const U = FM.fxUnitOf(p);
    const prec = fxDecimals(p.step * U.k);
    const fallback = p.legacy != null ? p.legacy : p.default;
    const followed = p.follows ? () => { const c = fx.params[p.follows]; const v = c == null ? NaN : FM.evalProp(c, FM.time); return isFinite(v) ? v * (p.followScale || 1) : fallback; } : null;
    const read = () => { const c = fx.params[p.key]; return FM.isAnimated(c) ? FM.evalProp(c, FM.time) : (typeof c === 'number' ? c : (followed ? followed() : fallback)); };
    if (p.keyframable) {
      const c = fx.params[p.key];
      const kfb = el('button', 'fx-kf' + (FM.isAnimated(c) ? ' active' : '') + (FM.hasKeyframeAt(c, FM.time) ? ' here' : ''), '◆');
      keyframeName(kfb, p.label || p.key, () => fx.params[p.key]);
      kfb.title = FM.isAnimated(c) ? kfb.getAttribute('aria-label') : 'Animate this parameter';
      kfb.addEventListener('click', () => { FM.toggleProp(fx.params, p.key, FM.time, followed ? followed() : fallback); afterFx(); });
      row.appendChild(kfb);
    } else { row.appendChild(el('span', 'fx-kf-spacer')); }
    if (p.keyframable && fxIdx != null) {
      const eb = el('button', 'fx-ease');
      eb.innerHTML = MT_ICONS.ease; eb.title = 'Easing curve: ' + p.label;
      eb.addEventListener('click', () => { FM._fxEasing = { fx: fx, at: fxPathOf(layer, fx), fxIdx: fxIdx, key: p.key, label: p.label }; FM.inspector.refresh(); });
      row.appendChild(eb);
    }
    const nameEl = paramName('fx-scrub-label', p.label, layer, 'fx:' + p.key);
    if (!nameEl.classList.contains('kf-selectable') && fx.params && fx.params[p.key] == null && layer && Object.keys(fx.params).some(k => kfInScope(layer, 'fx:' + k))) nameEl.classList.add('kf-inset');
    row.appendChild(nameEl);
    const gap = p.offUntil > 0 ? p.offUntil : 0;
    const shown = v => (gap && v === 0 ? 'Off' : (v * U.k).toFixed(prec) + U.unit);
    const valBox = el('input', 'fx-scrub-val'); valBox.type = 'text'; valBox.setAttribute('aria-label', p.label || p.key); valBox.value = shown(read()); typeInBox(valBox, p.min);
    function apply(v, commit, grid) {
      v = Math.max(p.min, Math.min(p.max, grid ? Math.round(Math.round(v / grid) * grid * 1e6) / 1e6 : Math.round(v / p.step) * p.step));
      if (gap) v = offGapSnap(gap, v, null);
      FM.setProp(fx.params, p.key, v, FM.time);
      valBox.value = shown(v);
      FM.requestRender();
      if (commit && FM.history) FM.history.commit();
      row.dispatchEvent(new CustomEvent('fx-range-set'));
    }
    const strip = tickStrip({
      min: p.min, max: p.max, step: p.step, unit: p.unit, dflt: p.default, read: read, q: p.q,
      apply: v => apply(v, false),
      snap: gap ? (v, from) => offGapSnap(gap, v, from) : null,
      release: () => { if (FM.isAnimated(fx.params[p.key])) afterFx(); else if (FM.history) FM.history.commit(); },
    });
    valBox.addEventListener('change', () => {
      const v = (gap && /^\s*off\s*$/i.test(valBox.value)) ? 0 : parseFloat(valBox.value);
      if (!isNaN(v)) { apply(v / U.k, true, Math.min(p.step, p.percent ? 1 / U.k : Math.pow(10, -prec))); strip._sync(read()); } else valBox.value = shown(read());
    });
    valBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') valBox.blur(); });
    row.appendChild(strip); row.appendChild(valBox);
    if (followed) row._resync = () => { if (fx.params[p.key] != null) return; strip._sync(read()); valBox.value = shown(read()); };
    return row;
  }
  const M6R = {
    curve: [[0, 0.25], [0.05, 0.25], [0.30, 1], [1.50, 4], [2.50, 4]],
    fineGain: 0.6, tau: 60, lock: 6, detentPx: 10, detentMaxSpeed: 1.0, latchMs: 300, burstMs: 400, tapMs: 350, tapPx: 24,
    glide: { minTouch: 0.6, minMouse: 0.25, win: 100, rest: 80, maxV: 3.2, fric: 0.947, stop: 0.004, maxGain: 3 }
  };
  function m6rGain(v) {
    const C = M6R.curve;
    if (v <= C[1][0]) return C[1][1];
    for (let i = 1; i < C.length - 1; i++) { const a = C[i], b = C[i + 1]; if (v <= b[0]) return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); }
    return C[C.length - 1][1];
  }
  function m6rFine(p) { const s = +p.step; return (s >= 1 && p.unit) ? s / 10 : (s > 0 ? s : 1); }
  let _m6rWheelAt = -1e9, _m6rLatched = false;
  function m6rLatch() {
    if (_m6rLatched) return;
    _m6rLatched = true;
    window.addEventListener('wheel', function (e) { const t = e.target; if (!(t && t.closest && t.closest('.fx-m6r-hit, .fx-v2-hit'))) _m6rWheelAt = performance.now(); }, { capture: true, passive: true });
  }
  function fxRulerV2(row, fx, p, layer) {
    if (!frameLook() || !row || !fx || !fx.params || !p) return row;
    const strip = row.querySelector(':scope > .fx-scrub'), box = row.querySelector(':scope > .fx-scrub-val');
    if (!strip || !box || typeof strip._sync !== 'function' || row.querySelector(':scope > .fx-m6r-hit')) return row;
    row.classList.add('fx-m6r');
    const fallback = p.legacy != null ? p.legacy : p.default;
    const followed = p.follows ? () => { const c = fx.params[p.follows]; const v = c == null ? NaN : FM.evalProp(c, FM.time); return isFinite(v) ? v * (p.followScale || 1) : fallback; } : null;
    const read = () => { const c = fx.params[p.key]; const v = FM.isAnimated(c) ? FM.evalProp(c, FM.time) : (typeof c === 'number' ? c : (followed ? followed() : fallback)); return (typeof v === 'number' && isFinite(v)) ? v : (p.min || 0); };
    const ez = row.querySelector(':scope > .fx-ease');
    if (ez && !FM.isAnimated(fx.params[p.key])) ez.classList.add('fx-m6r-ez-off');
    const U = FM.fxUnitOf(p);
    const hand = rulerV2({
      host: row, strip: strip, box: box, cls: 'fx-m6r-hit', lit: row, litCls: 'fx-m6r-on',
      label: p.label || p.key, min: p.min, max: p.max, step: p.step, unit: p.unit, fine: m6rFine(p), k: U.k, suffix: U.unit, dflt: p.default, gap: p.offUntil > 0 ? p.offUntil : 0,
      read: read,
      put: v => { FM.setProp(fx.params, p.key, v, FM.time); },
      after: () => { FM.requestRender(); row.dispatchEvent(new CustomEvent('fx-range-set')); },
      done: () => { if (FM.isAnimated(fx.params[p.key])) afterFx(); else commitH(); }
    });
    const ends = (Number.isFinite(p.min) && Number.isFinite(p.max)) ? [p.min, p.max, p.max - hand.fine, p.min + hand.fine].map(hand.shown) : [hand.shown(read())];
    hand.widest = ends.reduce((a, s) => (m6rFigures(s) > m6rFigures(a) ? s : a), '');
    box.addEventListener('change', hand.again);
    const resync = row._resync;
    if (resync) row._resync = () => { resync(); if (fx.params[p.key] == null) hand.again(); };
    row._m6r = hand;
    return row;
  }
  const rulerWaits = new Set();
  FM.settleRulers = function () { Array.from(rulerWaits).forEach(f => { try { f(); } catch (e) {} }); };
  const rulerPeers = label => Array.from(document.querySelectorAll('#inspector-panel [role="slider"]')).filter(h => h.getAttribute('aria-label') === label);
  function rulerV2(o) {
    m6rLatch();
    const strip = o.strip, box = o.box || null;
    const step = +o.step > 0 ? +o.step : 1, fine = +o.fine > 0 ? +o.fine : m6rFine({ step: o.step, unit: o.unit });
    const q = +strip.dataset.q > 0 ? +strip.dataset.q : step;
    const unitPx = q / TICK;
    const k = o.k > 0 ? o.k : 1, uStep = step * k;
    const prec = fxDecimals(uStep);
    const dec = Math.max(prec, fxDecimals(fine * k));
    const gap = o.gap > 0 ? o.gap : 0, suffix = o.suffix != null ? o.suffix : (o.unit || '');
    const read = o.read;
    const shown = v => {
      if (o.strip && o.strip._says) return o.strip._says(v);
      const r = +(v * k).toFixed(dec);
      if (gap && r === 0) return 'Off';
      const off = Math.abs(r / uStep - Math.round(r / uStep)) > 1e-6;
      return r.toFixed(off ? dec : prec) + suffix;
    };
    const top = () => (o.top ? Math.min(o.max, o.top()) : o.max);
    const bot = () => (o.bottom ? Math.max(o.min, o.bottom()) : o.min);
    const clampV = v => Math.max(bot(), Math.min(top(), v));
    const snapTo = (v, grid) => Math.round(clampV(o.min + Math.round((v - o.min) / grid) * grid) * 1e6) / 1e6;
    const hit = el('div', o.cls);
    hit.tabIndex = 0;
    hit.setAttribute('role', 'slider');
    hit.setAttribute('aria-label', o.label);
    hit.setAttribute('aria-valuemin', String(o.min)); hit.setAttribute('aria-valuemax', String(o.max));
    const num = v => String(Math.round(v * 1e6) / 1e6);
    const say = v => { if (o.top) hit.setAttribute('aria-valuemax', num(top())); if (o.bottom) hit.setAttribute('aria-valuemin', num(bot())); hit.setAttribute('aria-valuenow', num(v)); hit.setAttribute('aria-valuetext', shown(v)); };
    const show = v => { if (o.show) o.show(v, shown(v)); else if (box) box.value = shown(v); };
    let val = read(), cur = val, dirty = false, last = null;
    show(val); say(val);
    hit.addEventListener('focus', () => { if (o.top) hit.setAttribute('aria-valuemax', num(top())); if (o.bottom) hit.setAttribute('aria-valuemin', num(bot())); });
    const write = v => {
      if (off()) return;
      if (gap) { const g = offGapSnap(gap, v, last != null ? last : read()); if (g !== v) { v = g; cur = g; } }
      if (v === last) return;
      last = v; val = v; dirty = true;
      o.put(v);
      show(v); say(v);
      strip._sync(v);
      if (o.after) o.after(v);
    };
    const commitStep = () => {
      rulerWaits.delete(settleNow);
      last = null;
      if (!dirty) return;
      dirty = false;
      const at = document.activeElement === hit ? rulerPeers(o.label).indexOf(hit) : -1, ring = at >= 0 && hit.matches(':focus-visible');
      o.done();
      if (at >= 0 && !hit.isConnected) { const next = rulerPeers(o.label)[at]; if (next) { try { next.focus({ preventScroll: true, focusVisible: ring }); } catch (e) {} } }
    };
    const release = () => { rulerWaits.delete(settleNow); rulerStep(commitStep); };
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let drag = null, pend = null, raf = 0, gliding = false, glideGain = 1, hold = 0, holdDir = 0, grid0 = 0;
    let burst = 0, busy = false, wAcc = 0, lastType = '', tapAt = 0, tapX = 0, justDragged = false;
    const detents = [];
    [o.dflt, 0].forEach(d => { if (typeof d === 'number' && d > o.min && d < o.max && detents.indexOf(d) < 0) detents.push(d); });
    const lit = () => o.lit.classList.toggle(o.litCls, !!(drag || gliding || busy));
    const buzz = () => { if ((lastType === 'touch' || lastType === 'pen') && navigator.vibrate) { try { navigator.vibrate(6); } catch (e) {} } };
    const apply = (dpx, speed, rate, src) => {
      const g = src === 'glide' ? glideGain : (src === 'pad' ? 1 : m6rGain(speed) * rate);
      const isFine = src !== 'glide' && g < M6R.fineGain, grid = isFine ? fine : step;
      if (grid !== grid0) { if (grid0 && last != null) cur = last; grid0 = grid; }
      if (hold > 0 && src === 'drag') {
        if (dpx && Math.sign(dpx) !== holdDir) hold = 0;
        else { const use = Math.min(hold, Math.abs(dpx)); hold -= use; dpx -= Math.sign(dpx) * use; if (hold > 0 || !dpx) return true; }
      }
      const before = cur;
      let next = clampV(before + dpx * g * unitPx);
      if (src === 'drag' && speed < M6R.detentMaxSpeed) {
        for (let i = 0; i < detents.length; i++) {
          const d = detents[i];
          if ((before - d) * (next - d) < 0 || (next === d && before !== d)) { next = d; hold = M6R.detentPx; holdDir = Math.sign(dpx); buzz(); break; }
        }
      }
      if (next !== before && (next === bot() || next === top())) buzz();
      cur = next;
      let w = snapTo(next, grid);
      if (last != null && (w - last) * dpx < 0) w = last;
      write(w);
      return next !== before;
    };
    const settle = () => { cur = val; lit(); release(); };
    const settleNow = () => { clearTimeout(burst); busy = false; wAcc = 0; if (raf) { cancelAnimationFrame(raf); raf = 0; } gliding = false; settle(); };
    settleNow._hand = hit;
    const stopGlide = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } if (gliding) { gliding = false; settle(); } };
    const startGlide = (v0, mouse) => {
      const G = M6R.glide;
      if (calm()) return false;
      let v = Math.max(-G.maxV, Math.min(G.maxV, v0 || 0));
      if (Math.abs(v) < (mouse ? G.minMouse : G.minTouch)) return false;
      glideGain = Math.min(G.maxGain, m6rGain(Math.abs(v)));
      gliding = true; rulerWaits.add(settleNow);
      let t = performance.now();
      const frame = now => {
        if (!hit.isConnected) { raf = 0; gliding = false; release(); return; }
        const dt = Math.max(0, Math.min(48, now - t)); t = Math.max(t, now);
        if (!dt) { raf = requestAnimationFrame(frame); return; }
        v *= Math.pow(G.fric, dt / 16.67);
        const alive = apply(-v * dt, Math.abs(v), 1, 'glide');
        if (alive && Math.abs(v) > G.stop) raf = requestAnimationFrame(frame);
        else { raf = 0; gliding = false; settle(); }
      };
      raf = requestAnimationFrame(frame);
      return true;
    };
    const begin = (e, from) => {
      const x = from ? from.x : e.clientX, t0 = from ? from.t : e.timeStamp;
      othersFirst(hit);
      stopGlide(); clearTimeout(burst); busy = false; wAcc = 0;
      val = read(); cur = val; hold = 0; last = null;
      drag = { id: e.pointerId, type: e.pointerType, x: x, t: t0, v: 0, fine: false, trail: [{ x: x, t: t0 }], moved: 0 };
      try { hit.setPointerCapture(e.pointerId); } catch (err) {}
      lit();
    };
    const move = e => {
      const d = drag, G = M6R.glide;
      const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
      for (let i = 0; i < evs.length; i++) {
        const ce = evs[i], x = ce.clientX;
        const t = ce.timeStamp > d.t ? ce.timeStamp : d.t + 1;
        const dt = Math.max(1, Math.min(100, t - d.t)), dx = x - d.x;
        d.v += (Math.abs(dx) / dt - d.v) * (1 - Math.exp(-dt / M6R.tau));
        d.x = x; d.t = t;
        if (!dx) continue;
        d.moved += Math.abs(dx);
        d.trail.push({ x: x, t: t });
        while (d.trail.length > 2 && d.trail[1].t <= t - G.win) d.trail.shift();
        const rate = fineRate(ce.clientY, strip);
        d.fine = rate < 1;
        apply(-dx, d.v, rate, 'drag');
      }
    };
    const releaseV = e => {
      const G = M6R.glide, tr = drag.trail, lastS = tr[tr.length - 1];
      if (e.timeStamp - lastS.t > G.rest) return 0;
      let i = tr.length - 1;
      while (i > 0 && tr[i - 1].t >= lastS.t - G.win) i--;
      if (i === tr.length - 1 && i > 0) i--;
      const dt = lastS.t - tr[i].t;
      return dt >= 8 ? (lastS.x - tr[i].x) / dt : 0;
    };
    const end = (e, cancelled) => {
      const d = drag; if (!d) return;
      const v0 = cancelled ? 0 : releaseV(e);
      justDragged = d.moved >= 3;
      drag = null; rulerHands.delete(hit);
      try { hit.releasePointerCapture(d.id); } catch (err) {}
      if (!cancelled && !d.fine && startGlide(v0, d.type === 'mouse')) { lit(); return; }
      settle();
    };
    const off = () => !!hit.closest('.fx-overridden');
    const openType = () => {
      if (off()) return;
      const at = rulerPeers(o.label).indexOf(hit);
      if (busy || gliding) settleNow();
      if (!hit.isConnected) { const next = rulerPeers(o.label)[at]; if (next && next._type) next._type(); return; }
      if (o.type) { o.type(); return; }
      try { box.focus({ preventScroll: true }); box.select(); } catch (err) {}
    };
    hit._type = openType;
    const touchBurst = () => { if (drag || off()) return; busy = true; rulerWaits.add(settleNow); lit(); clearTimeout(burst); burst = setTimeout(() => { busy = false; wAcc = 0; settle(); }, M6R.burstMs); };
    hit.addEventListener('pointerdown', e => {
      e._fmHand = true;
      if (drag || pend) { if (e.pointerId !== (drag ? drag.id : pend.id)) e.preventDefault(); return; }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      justDragged = false; lastType = e.pointerType;
      rulerHands.add(hit); stopGlide();
      if (e.pointerType === 'mouse') { e.preventDefault(); quietly(() => { try { hit.focus({ preventScroll: true }); } catch (err) {} }); begin(e); return; }
      pend = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    });
    const lift = () => { pend = null; rulerHands.delete(hit); drawSoon(); };
    hit.addEventListener('pointermove', e => {
      if (pend && e.pointerId === pend.id) {
        const dx = e.clientX - pend.x, dy = e.clientY - pend.y;
        if (Math.abs(dx) < M6R.lock && Math.abs(dy) < M6R.lock) return;
        const pd = pend; pend = null;
        if (Math.abs(dy) > Math.abs(dx)) { lift(); return; }
        begin(e, pd);
      }
      if (!drag || e.pointerId !== drag.id) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(e); return; }
      move(e);
    });
    hit.addEventListener('pointerup', e => { if (pend && e.pointerId === pend.id) { lift(); return; } if (drag && e.pointerId === drag.id) end(e); });
    hit.addEventListener('pointercancel', e => { if (pend && e.pointerId === pend.id) lift(); if (drag && e.pointerId === drag.id) end(e, true); });
    hit.addEventListener('lostpointercapture', e => { if (e.target === hit && drag && e.pointerId === drag.id) end(e); });
    hit.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
    hit.addEventListener('dblclick', e => { e.preventDefault(); openType(); });
    hit.addEventListener('click', e => {
      if (lastType === 'mouse' || justDragged) { justDragged = false; return; }
      if (e.timeStamp - tapAt < M6R.tapMs && Math.abs(e.clientX - tapX) < M6R.tapPx) { tapAt = 0; openType(); }
      else { tapAt = e.timeStamp; tapX = e.clientX; }
    });
    hit.addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      if (box && document.activeElement === box) return;
      const now = performance.now();
      if (now - _m6rWheelAt < M6R.latchMs) { _m6rWheelAt = now; return; }
      e.preventDefault();
      othersFirst(hit); quietly(stopGlide);
      if (!busy) { val = read(); cur = val; last = null; }
      const k = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1);
      let dx = e.deltaX * k, dy = e.deltaY * k;
      if (e.shiftKey && Math.abs(dx) > Math.abs(dy)) { dy = dx; dx = 0; }
      if (Math.abs(dy) >= Math.abs(dx)) {
        let n;
        if (e.deltaMode === 1) n = Math.max(1, Math.round(Math.abs(dy) / 48));
        else if (Math.abs(dy) >= 50) n = Math.max(1, Math.round(Math.abs(dy) / 100));
        else { wAcc += Math.abs(dy) * Math.sign(-dy); const whole = Math.trunc(wAcc / 20); wAcc -= whole * 20; n = Math.abs(whole); if (!n) { touchBurst(); return; } dy = -whole; }
        const size = e.shiftKey ? step * 10 : (e.altKey ? fine : step);
        write(snapTo(val - Math.sign(dy) * n * size, fine));
        cur = val;
      } else apply(dx, 0.3, 1, 'pad');
      touchBurst();
    }, { passive: false });
    const halt = () => { if (gliding) { cancelAnimationFrame(raf); raf = 0; gliding = false; lit(); } };
    hit.addEventListener('keydown', e => {
      const s = e.shiftKey ? step * 10 : (e.altKey ? fine : step);
      if (!busy) { val = read(); cur = val; last = null; }
      let v = null;
      switch (e.key) {
        case 'ArrowRight': case 'ArrowUp': v = val + s; break;
        case 'ArrowLeft': case 'ArrowDown': v = val - s; break;
        case 'PageUp': v = val + step * 10; break;
        case 'PageDown': v = val - step * 10; break;
        case 'Home': v = o.min; break;
        case 'End': v = o.max; break;
        case 'Enter': case 'F2': e.preventDefault(); e.stopPropagation(); openType(); return;
        default: if ((busy || gliding) && !/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) settleNow(); return;
      }
      e.preventDefault(); e.stopPropagation();
      if (!off()) othersFirst(hit);
      halt(); write(snapTo(v, fine)); cur = val;
      touchBurst();
    });
    hit.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') o.lit.classList.add('fx-hot'); });
    hit.addEventListener('pointerleave', () => o.lit.classList.remove('fx-hot'));
    o.host.appendChild(hit);
    return {
      hit: hit, fine: fine, unitPx: unitPx, shown: shown,
      stroke: (dpx, speed, rate) => { if (!drag && !gliding && !busy) { val = read(); cur = val; last = null; hold = 0; } return apply(dpx, speed, rate || 1, 'drag'); },
      settle: () => settle(),
      again: () => { const v = read(); show(v); say(v); },
      say: v => { if (hit.getAttribute('aria-valuenow') !== String(v)) say(v); },
      glide: (v0, mouse) => { if (!drag && !gliding && !busy) { val = read(); cur = val; last = null; hold = 0; } const on = startGlide(v0, !!mouse); lit(); return on; },
      gliding: () => gliding
    };
  }
  const rulerHands = new Set();
  let drawHeld = false, drawOwed = false, pressed = false, pressT = 0;
  const quietly = f => { const was = drawHeld; drawHeld = true; try { f(); } finally { drawHeld = was; } };
  const waiting = own => Array.from(rulerWaits).filter(f => f._hand && f._hand !== own);
  const othersFirst = own => waiting(own).forEach(f => { try { quietly(f); } catch (e) {} });
  const typingIn = a => !!(a && a.closest && a.closest('#inspector-panel')) && (a.tagName === 'TEXTAREA' || a.isContentEditable || (a.tagName === 'INPUT' && !/^(range|color|checkbox|radio|file|button)$/.test(a.type)));
  const handsFull = () => {
    rulerHands.forEach(h => { if (!h.isConnected) rulerHands.delete(h); });
    return pressed || rulerHands.size > 0 || waiting(null).some(f => f._hand.isConnected) || typingIn(document.activeElement);
  };
  const rulerStep = done => {
    const a = document.activeElement, name = a && a._type ? a.getAttribute('aria-label') : null, at = name === null ? -1 : rulerPeers(name).indexOf(a), ring = at >= 0 && a.matches(':focus-visible');
    if (done) { if (handsFull()) quietly(done); else done(); }
    if (drawOwed && !handsFull()) FM.inspector.refresh();
    if (at >= 0 && !a.isConnected) { const next = rulerPeers(name)[at]; if (next) { try { next.focus({ preventScroll: true, focusVisible: ring }); } catch (e) {} } }
  };
  const drawSoon = () => { if (drawOwed) setTimeout(() => rulerStep(null), M6R.burstMs); };
  document.addEventListener('pointerdown', e => {
    const was = pressed, t = e.target, panel = document.getElementById('inspector-panel'); pressed = false; clearTimeout(pressT);
    if (!drawOwed && !waiting(null).length) return;
    const c = t && t.closest ? t.closest('button, input, select, textarea, label, a, canvas, [role="button"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])') : null;
    if (!c || c._type || !panel || c === panel || !panel.contains(c)) { if (was) drawSoon(); return; }
    pressed = true; othersFirst(null);
  }, true);
  const pressOver = () => { if (!pressed) return; clearTimeout(pressT); pressT = setTimeout(() => { pressed = false; rulerStep(null); }, M6R.burstMs); };
  document.addEventListener('pointerup', pressOver, true); document.addEventListener('pointercancel', pressOver, true);
  document.addEventListener('focusout', e => { if (drawOwed && typingIn(e.target)) drawSoon(); });
  const M6R_SIGN = { '.': .31, ',': .31, ':': .33, '-': .62, '\u2212': .87, '+': .85, '%': 1.47, '\u00b0': .54, '\u00d7': .81, '/': .44, ' ': .45, x: .85, s: .82, t: .59, p: .97, d: .97, B: .95, H: 1.04, z: .77, k: .84, m: 1.37, f: .57, r: .58, e: .92 };
  function m6rFigures(text) {
    let n = 0;
    for (const c of String(text)) n += c >= '0' && c <= '9' ? .972 : (M6R_SIGN[c] || 1);
    return Math.round(n * 1000) / 1000;
  }
  function m6rColumn(card, body) {
    if (!frameLook() || !card || !body) return;
    let n = 0;
    body.querySelectorAll(':scope > .fx-scrub-row.fx-m6r').forEach(r => { if (r._m6r) n = Math.max(n, m6rFigures(r._m6r.widest)); });
    if (n > 0) card.style.setProperty('--fx-m6r-ch', String(n));
  }
  FM._m6r = { gain: m6rGain, fine: m6rFine, M6R: M6R, figures: m6rFigures };
  const M6R3_FLOOR = 12, M6R3_SLACK = 20;
  const m6r3Cards = new Map();
  let m6r3New = null;
  function m6r3On() {
    return shapeIA2rOn() && !(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
  }
  function m6r3Drop(card) {
    const ro = m6r3Cards.get(card);
    if (!ro) return;
    ro.disconnect(); m6r3Cards.delete(card);
  }
  function m6r3Watch(card) {
    card.classList.add('fx-m6r3');
    if (m6r3New) { m6r3New.push(card); return; }
    m6r3New = [card];
    queueMicrotask(() => {
      const cards = m6r3New; m6r3New = null;
      m6r3Cards.forEach((ro, c) => { if (!c.isConnected) m6r3Drop(c); });
      cards.forEach(m6r3Observe);
    });
  }
  function m6r3Observe(card) {
    if (m6r3Cards.has(card)) return;
    let on = card.isConnected, frame = 0;
    if (on) m6r3Fit(card, false);
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => {
      if (!card.isConnected) { if (on) m6r3Drop(card); return; }
      on = true;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (card.isConnected) m6r3Fit(card, true); else m6r3Drop(card); });
    });
    m6r3Cards.set(card, ro);
    ro.observe(card);
  }
  function m6r3Fit(card, again) {
    if (!card.classList.contains('fx-m6r3')) return;
    const head = card.querySelector(':scope > .fx-swipe-wrap > .fx-head'), name = head && head.querySelector(':scope > .fx-name');
    const t = name && name.firstChild, words = (t && t.nodeType === 3 && t.data.match(/\S+/g)) || [];
    if (!words.length) return;
    const w = head.getBoundingClientRect().width;
    if (!(w > 0)) return;
    const hs = getComputedStyle(head), L = parseFloat(hs.getPropertyValue('--m6r3-l')), R = parseFloat(hs.getPropertyValue('--m6r3-r'));
    const one = L >= 0 && R >= 0, st = card._m6r3;
    const room = one ? w - parseFloat(hs.borderLeftWidth) - parseFloat(hs.borderRightWidth) - L - R : 0;
    if (again && st && st.one === one && w >= st.w - 0.5 && w <= st.w + M6R3_SLACK && room >= st.room - 0.5) return;
    card._m6r3 = { w: w, one: one, room: room };
    const rg = document.createRange(), ws0 = name.style.whiteSpace;
    name.style.fontSize = '';
    const from = Math.max(M6R3_FLOOR, Math.round(parseFloat(getComputedStyle(name).fontSize)) || 20);
    name.style.whiteSpace = 'nowrap';
    const widest = px => {
      name.style.fontSize = px + 'px';
      let most = 0, at = 0;
      words.forEach(wd => { const i = t.data.indexOf(wd, at); at = i + wd.length; rg.setStart(t, i); rg.setEnd(t, at); most = Math.max(most, rg.getBoundingClientRect().width); });
      return most;
    };
    const fit = room => { for (let px = from; px >= M6R3_FLOOR; px--) if (widest(px) + 0.1 <= room) return px; return 0; };
    let size = one ? fit(room) : 0;
    card.classList.toggle('fx-m6r3-own', one && !size);
    if (!size) { name.style.fontSize = from + 'px'; size = fit(name.getBoundingClientRect().width) || M6R3_FLOOR; }
    name.style.whiteSpace = ws0;
    name.style.fontSize = size + 'px';
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => m6r3Cards.forEach((ro, c) => { if (c.isConnected) m6r3Fit(c, false); }));
  function rulerV2Strip(strip, box, x) {
    if (!frameLook() || !strip || !strip._o || typeof strip._sync !== 'function' || strip.querySelector(':scope > .fx-v2-hit')) return strip;
    const o = strip._o; x = x || {};
    const step = +o.step > 0 ? +o.step : 1, inBox = !!(box && box.tagName === 'INPUT');
    strip.classList.add('fx-v2');
    strip._v2 = rulerV2({
      host: strip, strip: strip, box: box || null, cls: 'fx-v2-hit', lit: strip, litCls: 'fx-v2-on',
      label: x.label || (box && box.getAttribute && box.getAttribute('aria-label')) || 'Value',
      min: o.min, max: o.max, step: step, unit: x.unit != null ? x.unit : (o.unit || ''), fine: x.fine || 0, suffix: x.suffix != null ? x.suffix : (o.unit || ''), dflt: o.dflt, gap: 0,
      top: x.top || null, bottom: x.bottom || null,
      read: () => { const v = +o.read(); return isFinite(v) ? v : o.min; },
      put: x.put || (v => { o.apply(v); }),
      show: x.show || ((v, words) => { if (inBox && Math.abs(v / step - Math.round(v / step)) > 1e-6) box.value = words; }),
      done: () => { o.release(); },
      type: x.type || null
    });
    const tape = strip._sync;
    strip._sync = v => { tape(v); strip._v2.say(v); };
    return strip;
  }
  FM._rulerHand = rulerV2Strip;
  function rulerWords(strip, v, prec, unit) { return strip._v2 ? strip._v2.shown(v) : v.toFixed(prec) + unit; }
  function rulerUnit(label) { const m = /(?:\s(%)|\((%|s|dB|px|°)\))\s*$/.exec(String(label || '')); return m ? (m[1] || m[2]) : ''; }
  function fxTip(name, p) {
    const note = p && p.note ? (FM.noDash ? FM.noDash(p.note, ', ') : p.note) : '';
    if (!name || !note || name.title.indexOf(note) === 0) return;
    name.title = name.title ? note.replace(/[.\s]+$/, '') + '. ' + name.title : note;
  }
  function fxToggle(fx, p, after) {
    const on = !!(fx.params[p.key] == null ? (p.legacy != null ? p.legacy : p.default) : fx.params[p.key]);
    const row = el('div', 'fx-tog-row' + (on ? ' on' : ''));
    const btn = el('button', 'fx-tog');
    btn.setAttribute('role', 'switch');
    btn.setAttribute('aria-checked', String(on));
    btn.innerHTML = '<span class="fx-tog-box">' + (on ? '<span class="fx-tog-tick"></span>' : '') + '</span>' +
                    '<span class="fx-tog-label"></span>';
    btn.querySelector('.fx-tog-label').textContent = p.label;
    btn.addEventListener('click', () => {
      fx.params[p.key] = on ? 0 : 1;
      if (after) { after(); return; }
      FM.requestRender(); FM.inspector.refresh(); if (FM.history) FM.history.commit();
    });
    row.appendChild(btn);
    fxTip(btn.querySelector('.fx-tog-label'), p);
    return row;
  }
  function m6rStop(row, on) { const hand = row.querySelector(':scope > .fx-m6r-hit'); if (hand) hand.tabIndex = on ? 0 : -1; }
  function rowKeys(row, on) {
    row.querySelectorAll(':scope > .fx-scrub-label[role="button"]').forEach(e => { e.tabIndex = on ? 0 : -1; });
    row.querySelectorAll('button, input, select').forEach(e => { e.inert = !on; });
  }
  function markOverridden(row, fx, p, reg) {
    if (!p.overriddenBy) return;
    const ctrl = reg.params.find(q => q.key === p.overriddenBy);
    const raw = fx.params[p.overriddenBy];
    const cur = (raw == null) ? (ctrl && (ctrl.legacy != null ? ctrl.legacy : ctrl.default)) : raw;
    let active, why;
    const vals = FM.isAnimated(raw) ? (raw.kf.length ? raw.kf.map(k => k.v) : [0]) : [cur];
    const U = FM.fxUnitOf(ctrl), said = v => U.unit === '%' ? +(v * U.k).toFixed(2) + '%' : v;
    if (p.deadAt !== undefined) {
      active = vals.every(v => Number(v) === Number(p.deadAt));
      why = 'Not used when ' + ((ctrl && ctrl.label) || p.overriddenBy) + ' is ' + (p.deadAtText != null ? p.deadAtText : said(p.deadAt));
    } else if (p.liveAbove !== undefined) {
      active = vals.every(v => !(Number(v) > Number(p.liveAbove)));
      why = 'Only used when ' + ((ctrl && ctrl.label) || p.overriddenBy) + ' is above ' + said(p.liveAbove);
    } else if (p.liveWhen !== undefined) {
      const lives = Array.isArray(p.liveWhen) ? p.liveWhen : [p.liveWhen];
      active = vals.every(c => lives.every(v => Number(c) !== Number(v)));
      const opts = (ctrl && ctrl.options) || [];
      const lbl = lives.map(v => {
        for (let oi = 0; oi < opts.length; oi++) {
          const o = opts[oi], val = Array.isArray(o) ? o[0] : oi;
          if (Number(val) === Number(v)) return Array.isArray(o) ? o[1] : o;
        }
        return String(v);
      }).join(' or ');
      why = 'Only used when ' + ((ctrl && ctrl.label) || p.overriddenBy) + ' is ' + (p.liveWhenText != null ? p.liveWhenText : lbl);
      const deadOpts = opts.map((o, oi) => Array.isArray(o) ? o : [oi, o]).filter(o => lives.every(v => Number(o[0]) !== Number(v)));
      if (lives.length >= 3 && deadOpts.length === 1) why = 'Not used when ' + ((ctrl && ctrl.label) || p.overriddenBy) + ' is ' + deadOpts[0][1];
    } else {
      active = vals.every(v => !!v);
      why = 'Overridden by ' + ((ctrl && ctrl.label) || p.overriddenBy);
    }
    if (p.ovrText) why = p.ovrText;
    if (active && Array.isArray(p.liveAlso) && p.liveAlso.length) {
      const canLive = c => {
        const cp = reg.params.find(q => q.key === c.by), rv = fx.params[c.by];
        const cv = (rv == null) ? (cp && (cp.legacy != null ? cp.legacy : cp.default)) : rv;
        const vs = FM.isAnimated(rv) ? (rv.kf.length ? rv.kf.map(k => k.v) : [0]) : [cv];
        if (c.liveAbove !== undefined) return vs.some(v => Number(v) > Number(c.liveAbove));
        if (c.liveWhen !== undefined) { const lw = Array.isArray(c.liveWhen) ? c.liveWhen : [c.liveWhen]; return vs.some(v => lw.some(w => Number(v) === Number(w))); }
        return vs.some(v => !!v);
      };
      if (p.liveAlso.every(canLive)) active = false;
      else if (p.liveAlsoText) why = p.liveAlsoText;
    }
    if (!active && p.alsoGate && p.alsoGate.by) {
      const g = p.alsoGate, c2 = reg.params.find(q => q.key === g.by);
      markOverridden(row, fx, { overriddenBy: g.by, deadAt: g.deadAt, deadAtText: g.deadAt !== undefined && FM.fxUnitOf(c2).unit !== '%' ? g.deadAt + ((c2 && c2.unit) || '') : undefined, liveAbove: g.liveAbove, liveWhen: g.liveWhen }, reg);
      return;
    }
    if (active) {
      row.classList.add('fx-overridden');
      row.setAttribute('aria-disabled', 'true');
      m6rStop(row, false);
      rowKeys(row, false);
      const tag = el('span', 'fx-ovr-tag fm-sr-only');
      tag.textContent = why;
      row.appendChild(tag);
    }
  }
  function regate(row, fx, p, reg) {
    row.classList.remove('fx-overridden');
    row.removeAttribute('aria-disabled');
    m6rStop(row, true);
    rowKeys(row, true);
    const old = row.querySelector('.fx-ovr-tag');
    if (old) old.remove();
    markOverridden(row, fx, p, reg);
  }
  function markUnsupported(row, p, layer) {
    const why = FM.fxRegistry && FM.fxRegistry.deadRowWhy ? FM.fxRegistry.deadRowWhy(p, layer) : null;
    if (why) { row.title = why; return; }
    if (!p.needs || !FM.textSpacingOK) return;
    const ok = FM.textSpacingOK();
    if (!ok || ok[p.needs] !== false) return;
    row.title = "This browser's canvas cannot space " + (p.needs === 'word' ? 'words' : 'letters') + ', so this slider will move but the text will not.';
  }
  const segWidth = new WeakMap();
  function segDecide(seg) {
    if (!seg.isConnected) return;
    if (!seg.clientWidth || segWidth.get(seg) === seg.clientWidth) return;
    const row = seg.parentElement, stacks = !!(row && row.classList.contains('fx-seg-row'));
    const btns = seg.children, n = btns.length;
    seg.classList.remove('fx-seg-even', 'fx-seg-first');
    if (stacks) row.classList.remove('fx-seg-stack');
    const oneLine = () => n < 2 || btns[n - 1].offsetTop === btns[0].offsetTop;
    if (!oneLine() && stacks) row.classList.add('fx-seg-stack');
    if (!oneLine()) {
      seg.classList.add('fx-seg-natural');
      let widest = 0;
      for (let i = 0; i < n; i++) widest = Math.max(widest, Math.ceil(btns[i].getBoundingClientRect().width));
      seg.classList.remove('fx-seg-natural');
      const GAP = 3, room = seg.clientWidth - 2 * GAP;
      const lines = Math.ceil(n / Math.min(n, Math.max(1, Math.floor((room + GAP) / (widest + GAP)))));
      const cols = Math.ceil(n / lines);
      seg.style.setProperty('--seg-cols', cols);
      seg.classList.add('fx-seg-even');
      seg.classList.toggle('fx-seg-first', cols > 1 && n % cols === 1);
    }
    segWidth.set(seg, seg.clientWidth);
  }
  const segRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(list => list.forEach(en => {
    const seg = en.target;
    if (!seg.isConnected) { segRO.unobserve(seg); return; }
    if (segWidth.get(seg) !== seg.clientWidth) setTimeout(() => segDecide(seg), 0);
  })) : null;
  FM.evenSeg = function (seg) {
    if (segRO) segRO.observe(seg);
    Promise.resolve().then(() => segDecide(seg));
    return seg;
  };
  function fxSegment(fx, p, after) {
    const row = el('div', 'fx-seg-row');
    row.appendChild(el('span', 'fx-scrub-label', p.label));
    const seg = el('div', 'fx-seg');
    const cur = fx.params[p.key] != null ? fx.params[p.key]
      : (p.legacy != null ? p.legacy : (p.default != null ? p.default : 0));
    p.options.forEach(opt => {
      const b = el('button', 'fx-seg-btn' + (cur == opt[0] ? ' on' : ''), String(opt[1]));
      b.addEventListener('click', () => {
        const v = parseFloat(opt[0]);
        fx.params[p.key] = isNaN(v) ? opt[0] : v;
        if (p.sets && p.sets[fx.params[p.key]]) Object.assign(fx.params, p.sets[fx.params[p.key]]);
        if (after) { after(); return; }
        FM.requestRender(); FM.inspector.refresh(); if (FM.history) FM.history.commit();
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    FM.evenSeg(seg);
    return row;
  }
  function afterKf() { commitH(); if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); FM.inspector.refresh(); }
  function kfNumRow(container, key, label, min, max, step, dflt, unit, onWrite) {
    if (label === 'Line width') max = 500;
    unit = unit || '';
    const row = el('div', 'fx-scrub-row');
    const prec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
    const read = () => { const c = container[key]; return FM.isAnimated(c) ? FM.evalProp(c, FM.time) : (typeof c === 'number' ? c : dflt); };
    const wrote = () => { if (onWrite) { try { onWrite(); } catch (e) {} } };
    const c0 = container[key];
    const kfb = el('button', 'fx-kf' + (FM.isAnimated(c0) ? ' active' : '') + (FM.hasKeyframeAt(c0, FM.time) ? ' here' : ''), '◆');
    keyframeName(kfb, label, () => container[key]);
    kfb.title = FM.isAnimated(c0) ? kfb.getAttribute('aria-label') : 'Animate this';
    kfb.addEventListener('click', () => { FM.toggleProp(container, key, FM.time, dflt); afterKf(); });
    row.appendChild(kfb);
    row.appendChild(paramName('fx-scrub-label', label, container && container.type === 'camera' ? container : null, key));
    const valBox = el('input', 'fx-scrub-val'); valBox.type = 'text'; valBox.setAttribute('aria-label', label); valBox.value = read().toFixed(prec) + unit; typeInBox(valBox, min);
    function apply(v, commit) {
      v = Math.max(min, Math.min(max, Math.round(v / step) * step));
      FM.setProp(container, key, v, FM.time);
      valBox.value = v.toFixed(prec) + unit;
      FM.requestRender();
      wrote();
      if (commit && FM.history) FM.history.commit();
    }
    const strip = tickStrip({
      min: min, max: max, step: step, unit: unit, dflt: dflt, read: read,
      apply: v => apply(v, false),
      release: () => { wrote(); if (FM.isAnimated(container[key])) afterKf(); else if (FM.history) FM.history.commit(); },
    });
    rulerV2Strip(strip, valBox, { label: label, unit: unit, put: v => { FM.setProp(container, key, v, FM.time); valBox.value = v.toFixed(prec) + unit; FM.requestRender(); wrote(); } });
    valBox.addEventListener('change', () => { const v = parseFloat(valBox.value); if (!isNaN(v)) { apply(v, true); strip._sync(read()); } else valBox.value = rulerWords(strip, read(), prec, unit); });
    valBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') valBox.blur(); });
    row.appendChild(strip); row.appendChild(valBox);
    return row;
  }
  function kfScaledRow(container, key, label, min, max, step, dflt, unit, disp) {
    unit = unit || ''; disp = disp || 1;
    const row = el('div', 'fx-scrub-row');
    const prec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
    const read = () => { const c = container[key]; return (FM.isAnimated(c) ? FM.evalProp(c, FM.time) : (typeof c === 'number' ? c : dflt / disp)) * disp; };
    const c0 = container[key];
    const kfb = el('button', 'fx-kf' + (FM.isAnimated(c0) ? ' active' : '') + (FM.hasKeyframeAt(c0, FM.time) ? ' here' : ''), '◆');
    keyframeName(kfb, label, () => container[key]);
    kfb.title = FM.isAnimated(c0) ? kfb.getAttribute('aria-label') : 'Animate this';
    kfb.addEventListener('click', () => { FM.toggleProp(container, key, FM.time, dflt / disp); afterKf(); });
    row.appendChild(kfb);
    row.appendChild(el('span', 'fx-scrub-label', label));
    const valBox = el('input', 'fx-scrub-val'); valBox.type = 'text'; valBox.setAttribute('aria-label', label); valBox.value = read().toFixed(prec) + unit; typeInBox(valBox, min);
    function apply(v, commit) {
      v = Math.max(min, Math.min(max, Math.round(v / step) * step));
      FM.setProp(container, key, v / disp, FM.time);
      valBox.value = v.toFixed(prec) + unit;
      FM.requestRender();
      if (commit && FM.history) FM.history.commit();
    }
    const strip = tickStrip({
      min: min, max: max, step: step, unit: unit, dflt: dflt, read: read,
      apply: v => apply(v, false),
      release: () => { if (FM.isAnimated(container[key])) afterKf(); else if (FM.history) FM.history.commit(); },
    });
    rulerV2Strip(strip, valBox, { label: label, unit: unit, put: v => { FM.setProp(container, key, v / disp, FM.time); valBox.value = v.toFixed(prec) + unit; FM.requestRender(); } });
    valBox.addEventListener('change', () => { const v = parseFloat(valBox.value); if (!isNaN(v)) { apply(v, true); strip._sync(read()); } else valBox.value = rulerWords(strip, read(), prec, unit); });
    valBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') valBox.blur(); });
    row.appendChild(strip); row.appendChild(valBox);
    return row;
  }
  function kfColorRow(container, key, label, dflt) {
    const dv = typeof dflt === 'function' ? dflt : () => dflt;
    const row = el('div', 'prop-row kf-color-row');
    const c0 = container[key];
    const kfb = el('button', 'fx-kf' + (FM.isAnimated(c0) ? ' active' : '') + (FM.hasKeyframeAt(c0, FM.time) ? ' here' : ''), '◆');
    keyframeName(kfb, label, () => container[key]);
    kfb.title = FM.isAnimated(c0) ? kfb.getAttribute('aria-label') : 'Animate colour';
    kfb.addEventListener('click', () => { FM.toggleProp(container, key, FM.time, dv()); afterKf(); });
    row.appendChild(kfb);
    row.appendChild(el('label', null, label));
    const field = colorField(() => FM.evalProp(container[key], FM.time) || dv(), v => { FM.setProp(container, key, v, FM.time); }, { of: [container, key] });
    row.appendChild(field);
    row._resync = field._resync;
    return row;
  }
  function segRow(label, options, get, set) {
    const row = el('div', 'prop-row'); row.appendChild(el('label', null, label));
    const seg = el('div', 'seg');
    const btns = [];
    options.forEach(o => {
      const b = el('button', 'seg-btn' + (get() === o[0] ? ' on' : ''), o[1]);
      b.addEventListener('click', () => { set(o[0]); FM.requestRender(); FM.inspector.refresh(); commitH(); });
      seg.appendChild(b);
      btns.push([b, o[0]]);
    });
    row.appendChild(seg);
    row._repaint = () => { const v = get(); btns.forEach(p => p[0].classList.toggle('on', v === p[1])); };
    return row;
  }
  const whereIs = (list, f) => { const i = list.indexOf(f); return i < 0 && f.uid ? list.findIndex(x => x && x.uid === f.uid) : i; };
  function whileThere(layer, lines) { lines.forEach(i => { const act = i && i.action; if (act) i.action = () => { if (FM.layerById(FM.scene, layer.id) === layer) act(); }; }); return lines; }
  function fxMoreMenu(layer, fx, idx, btn, stack) {
    const cueThen = activeCue(layer), cuesThen = (layer.captions || []).length, cueAt = (layer.captions || []).indexOf(cueThen);
    const cueNow = () => {
      const C = layer.captions || []; if (!cueThen || C.indexOf(cueThen) >= 0) return cueThen || null;
      const same = C.filter(c => c && c.start === cueThen.start && c.end === cueThen.end), of = stack && stack.box ? stack.box : fx, has = c => !!(c && of.uid && (c.effects || []).some(x => x && x.uid === of.uid));
      return same.find(has) || C.find(has) || (same.length !== 1 && C.length === cuesThen ? C[cueAt] : same[0]) || null;
    };
    const place = whereIs;
    const listOf = (st, look) => {
      if (st && st.box) { const up = listOf(st.out, look), box = up[place(up, st.box)]; return (box && box.effects) || []; }
      const cue = st === CUE_STACK ? cueNow() : null; return (st === CUE_STACK ? cue && cue.effects : st ? ((look ? st.now : st.fresh) || st.list)(layer) : layer.effects) || [];
    };
    const listFor = () => listOf(stack), fxNow = () => { const l = listOf(stack, true); return l[place(l, fx)] || null; };
    const done = stack ? stack.after : afterFx;
    if (!FM.contextMenu) return;
    const r = btn.getBoundingClientRect();
    const reg = FM.fxRegistry.get(fx.type), step = !!(reg && reg.hidden && !(FM.isFxContainer && FM.isFxContainer(fx)));
    const clipLabel = FM.fxClipboard.label();
    const moveItems = [];
    if (cueThen && !(stack && stack.box)) {
      const onCue = stack === CUE_STACK;
      moveItems.push({
        label: onCue ? 'Apply to the whole track' : 'Apply to this cue only',
        action: () => {
          const from = listFor();
          const i = place(from, fx), cue = cueNow();
          if (i < 0 || !cue) return;
          const it = from.splice(i, 1)[0];
          const to = onCue ? (Array.isArray(layer.effects) ? layer.effects : (layer.effects = []))
                           : (Array.isArray(cue.effects) ? cue.effects : (cue.effects = []));
          to.push(it);
          done();
          if (FM.toast) FM.toast(onCue ? 'Moved to the whole track' : 'Moved to this cue', 1800);
        },
      });
    }
    const items = [
      { label: 'Reset', action: () => {
        const fx = fxNow(), cue = stack === CUE_STACK || (stack && stack.out === CUE_STACK) ? cueNow() : null; if (!fx) return;
        const inst = FM.fxRegistry.newInstance(fx.type, cue ? Object.assign({}, layer, { start: (+layer.start || 0) + (+cue.start || 0), duration: (+cue.end || 0) - (+cue.start || 0) }) : layer);
        if (inst) { fx.params = inst.params; afterFx(); }
      } },
      { label: 'Duplicate', action: () => { const l = listFor(), i = place(l, fx); if (i < 0) return; FM._twiceFx(l, i); done(); } },
      { label: 'Copy effect', action: () => {
        const ok = FM.fxClipboard.copy(fxNow() || fx, layer.start || 0);
        if (FM.toast) FM.toast(ok ? 'Copied ' + ((reg && reg.label) || fx.type) : 'Couldn’t copy this effect', 1600);
        if (ok) FM.inspector.refresh();
      } },
    ];
    const lookId = (FM.isFxContainer && FM.isFxContainer(fx) && FM.filters && FM.filters.idOfInstance) ? FM.filters.idOfInstance(fx) : null;
    if (lookId) items.splice(1, 0, { label: 'Reset to original look', action: () => {
      const fx = fxNow(); if (!fx) return;
      const fresh = FM.filters.makeInstance(lookId, layer.start || 0);
      const fitted = fresh ? FM.fxRegistry.fitToLayer(fresh, layer) : null;
      const nm = fx.name || (FM.filters.get(lookId) || {}).name || 'filter';
      if (!fitted || !Array.isArray(fitted.effects) || !fitted.effects.length) { if (FM.toast) FM.toast('Couldn’t reset “' + nm + '”. Its look does not suit this layer', 2200); return; }
      fx.effects = fitted.effects;
      const orig = fitted.params || fresh.params || {};
      if (!fx.params || typeof fx.params !== 'object') fx.params = {};
      FM.fxRegistry.paramsOf(fx.type).forEach(pd => {
        if (!pd || pd.key === 'strength') return;
        if (Object.prototype.hasOwnProperty.call(orig, pd.key) && orig[pd.key] != null) fx.params[pd.key] = JSON.parse(JSON.stringify(orig[pd.key]));
        else delete fx.params[pd.key];
      });
      afterFx();
      if (FM.toast) FM.toast('“' + nm + '” is back to its original look', 1800);
    } });
    if (FM.fxBrowser && FM.fxBrowser.toggleFav) {
      const isBox = !!(FM.isFxContainer && FM.isFxContainer(fx)), F = FM.filters;
      const fid = isBox && F && F.asItStands ? F.asItStands(fx, layer) : null;
      if (isBox ? fid || (F && F.keepOwn && fx.effects.length) : !step) {
        const faved = isBox ? !!fid && F.isFave(fid) : FM.fxBrowser.isFav(fx.type);
        const nm = isBox ? ((fid && (F.get(fid) || {}).name) || fx.name || 'Filter') : ((reg && reg.label) || fx.type);
        items.push({ label: faved ? 'Remove from favourites' : 'Favourite', action: () => {
          if (isBox && !fid) {
            const made = F.keepOwn(fxNow() || fx); if (!made) return;
            F.toggleFave(made.id); FM.fxBrowser.starred();
            if (FM.toast && !FM.effectPresets.lastNote()) FM.toast('★ ' + made.name + ' added to favourites', 1600);
            return;
          }
          const on = isBox ? F.toggleFave(fid) : FM.fxBrowser.toggleFav(fx.type); FM.fxBrowser.starred();
          if (FM.toast) FM.toast(on ? '★ ' + nm + ' added to favourites' : nm + ' removed from favourites', 1600);
        } });
      }
    }
    if (clipLabel) {
      items.push({ label: 'Paste ' + clipLabel, action: () => {
        const list = FM.fxClipboard.read(layer.start || 0);
        if (!list.length) { if (FM.toast) FM.toast('Nothing to paste', 1400); return; }
        const here = listFor(), at = place(here, fx); if (at < 0) return;
        list.forEach(fxIn => delete fxIn._expanded);
        if (!Array.isArray(layer.effects)) layer.effects = [];
        const box = stack && stack.box, boxes = box ? list.filter(f => FM.isFxContainer(f)) : [], up = boxes.length ? listOf(stack.out) : null;
        if (up) up.splice(place(up, box) + 1, 0, ...boxes);
        here.splice(at + 1, 0, ...list.filter(f => boxes.indexOf(f) < 0));
        if (up && stack.out) stack.out.after(); else done();
        if (FM.toast) FM.toast('Pasted ' + clipLabel, 1400);
      } });
    }
    FM.contextMenu.show(Math.max(8, r.right - 170), r.bottom + 4, whileThere(layer, items.concat(
      moveItems.length ? [{ sep: true }].concat(moveItems) : [], [
      ...(step ? [] : [{ label: 'Save this effect as preset…', action: () => {
        const name = prompt('Preset name:', (reg ? reg.label : fx.type) + ' preset'); if (!name || !name.trim()) return;
        const p = FM.effectPresets && FM.effectPresets.capture(fxNow() || fx, name.trim());
        if (!p) { if (FM.toast) FM.toast('Couldn’t save “' + (reg ? reg.label : fx.type) + '” as a preset. It has no settings to store', 2600); return; }
        if (!FM.effectPresets.save(p)) return;
        const note = FM.effectPresets.lastNote ? FM.effectPresets.lastNote() : '';
        const isFilter = !!(FM.isFxContainer && FM.isFxContainer(fx)); if (isFilter && FM.fxBrowser && FM.fxBrowser.starred) FM.fxBrowser.starred();
        if (!note && FM.toast) FM.toast(isFilter ? 'Saved to Your filters' : 'Preset saved', 2000);
      } }, { sep: true }]),
      { label: 'Delete', danger: true, action: () => { const l = listFor(), i = place(l, fx); if (i < 0) return; l.splice(i, 1); done(); } },
    ])), { from: r, opener: btn });
  }
  function attachFxGestures(row, head, layer, fx, idx, stack) {
    const listOf = () => (stack ? stack.list(layer) : layer.effects);
    const after = stack ? stack.after : afterFx;
    let sx = 0, sy = 0, mode = null, hold = null, rows = null, rects = null, slotH = 0, toIdx = idx, down = false;
    let swVx = 0, swLastX = 0, swLastT = 0, swDx = 0, wasArmed = false;
    row._g = { moved: false };
    const clearHold = () => { if (hold) { clearTimeout(hold); hold = null; } };
    function beginReorder() {
      const list = row.parentNode; if (!list) return;
      mode = 'reorder'; row._g.moved = true;
      FM._fxReordering = true;
      rows = Array.prototype.slice.call(list.children);
      rects = rows.map(r => r.getBoundingClientRect());
      slotH = (rects[idx] ? rects[idx].height : 44) + 7;
      row.classList.add('fx-dragging');
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (_) {} }
    }
    function moveReorder(e) {
      row.style.transform = 'translateY(' + (e.clientY - sy) + 'px)';
      let t = idx;
      for (let i = 0; i < rects.length; i++) {
        if (i === idx) continue;
        const mid = rects[i].top + rects[i].height / 2;
        if (i < idx && e.clientY < mid) t = Math.min(t, i);
        else if (i > idx && e.clientY > mid) t = Math.max(t, i);
      }
      toIdx = t;
      rows.forEach((r, i) => {
        if (i === idx) return;
        let ty = 0;
        if (idx < toIdx && i > idx && i <= toIdx) ty = -slotH;
        else if (idx > toIdx && i < idx && i >= toIdx) ty = slotH;
        r.style.transform = ty ? 'translateY(' + ty + 'px)' : '';
      });
    }
    function endReorder() {
      FM._fxReordering = false;
      _fxReorderAt = performance.now();
      if (rows) rows.forEach(r => { r.style.transform = ''; r.style.transition = ''; });
      row.classList.remove('fx-dragging'); row.style.transform = '';
      const list = listOf();
      const from = list ? whereIs(list, fx) : -1;
      if (from >= 0 && toIdx !== from) {
        const m = list.splice(from, 1)[0];
        list.splice(Math.max(0, Math.min(list.length, toIdx)), 0, m); after();
      } else { FM.inspector.refresh(); }
    }
    const rowW = () => row.getBoundingClientRect().width || 300;
    const armDist = () => 34;
    function moveSwipe(e) {
      const wrap = row._wrap || row;
      let dx = e.clientX - sx;
      if (dx > 0) dx = dx * 0.16;
      const soft = rowW() * 0.6;
      if (dx < -soft) dx = -soft - (Math.abs(dx) - soft) * 0.4;
      wrap.style.transform = 'translateX(' + dx + 'px)';
      const armed = dx < -armDist();
      if (armed !== wasArmed) { wasArmed = armed; if (armed && navigator.vibrate) { try { navigator.vibrate(9); } catch (_) {} } }
      row.classList.toggle('fx-swipe-armed', armed);
      const now = e.timeStamp || performance.now(), dt = now - swLastT;
      if (dt > 0) swVx = swVx * 0.4 + ((e.clientX - swLastX) / dt) * 0.6;
      swLastX = e.clientX; swLastT = now; swDx = dx;
    }
    function endSwipe() {
      const wrap = row._wrap || row, w = rowW();
      const commit = swDx < -Math.min(56, w * 0.18) || (swVx < -0.28 && swDx < -20);
      if (commit) {
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
        wrap.style.transition = 'transform .19s cubic-bezier(.4,0,.2,1)';
        wrap.style.transform = 'translateX(-' + (w + 12) + 'px)';
        row.style.height = row.offsetHeight + 'px'; row.style.overflow = 'hidden';
        void row.offsetHeight;
        row.style.transition = 'height .2s ease, opacity .2s ease, margin .2s ease';
        row.style.height = '0px'; row.style.opacity = '0'; row.style.marginTop = '0px'; row.style.marginBottom = '0px';
        FM.stepLater(() => { const list = listOf(); const i = list ? whereIs(list, fx) : -1; if (i >= 0) { list.splice(i, 1); after(); } else { FM.inspector.refresh(); } }, 210)();
      } else {
        wrap.style.transition = 'transform .3s cubic-bezier(.22,1,.36,1)';
        wrap.style.transform = 'translateX(0px)';
        row.classList.remove('fx-swipe-armed'); wasArmed = false;
        setTimeout(() => { wrap.style.transition = ''; row._g.moved = false; row.classList.remove('fx-swiping'); }, 300);
      }
    }
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY; mode = null; toIdx = idx; row._g.moved = false; down = true;
      swVx = 0; swDx = 0; wasArmed = false; swLastX = e.clientX; swLastT = e.timeStamp || performance.now();
      try { head.setPointerCapture(e.pointerId); } catch (_) {}
      if (e.target.closest('.fx-grip')) beginReorder();
      else hold = setTimeout(() => { if (mode === null) beginReorder(); }, 280);
    });
    head.addEventListener('pointermove', e => {
      if (down && e.pointerType === 'mouse' && e.buttons === 0) { finish(e); return; }
      if (!down) return;
      if (mode === null) {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) + 2) { mode = 'swipe'; row._g.moved = true; clearHold(); row.classList.add('fx-swiping'); }
        else if (Math.abs(dx) > 8 || Math.abs(dy) > 8) { clearHold(); return; }
        else return;
      }
      if (mode === 'swipe') { moveSwipe(e); e.preventDefault(); }
      else if (mode === 'reorder') { moveReorder(e); e.preventDefault(); }
    });
    const finish = (e, aborted) => {
      if (!down) return;
      down = false;
      clearHold();
      try { head.releasePointerCapture(e.pointerId); } catch (_) {}
      if (aborted) { swDx = 0; swVx = 0; }
      if (mode === 'swipe') endSwipe(e); else if (mode === 'reorder') endReorder();
      FM._fxReordering = false;
      mode = null;
    };
    head.addEventListener('pointerup', finish);
    head.addEventListener('pointercancel', e => finish(e, true));
    head.addEventListener('touchmove', e => { if (mode === 'reorder' && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  function fxRow(layer, fx, idx, stack) {
    const reg = FM.fxRegistry.get(fx.type) || { label: fx.type, params: [] };
    const listOf = () => (stack ? (stack.list(layer) || []) : (layer.effects || []));
    const after = stack ? stack.after : afterFx;
    const isBox = FM.isFxContainer(fx);
    const expanded = !!fx._expanded, off = fx.enabled === false;
    const row = el('div', 'fx-row' + (off ? ' fx-off' : '') + (expanded ? ' fx-open' : ''));
    row._fx = fx;
    const head = el('div', 'fx-head');
    const disc = el('button', 'fx-disc'); disc.innerHTML = FX_CHEVRON;
    disc.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    disc.title = expanded ? 'Close this effect' : 'Open this effect\u2019s controls';
    const name = el('span', 'fx-name', (isBox && typeof fx.name === 'string' && fx.name) ? fx.name : reg.label);
    const toggle = () => {
      if (_justReordered()) return;
      if (row._g && row._g.moved) { row._g.moved = false; return; }
      listOf().forEach(e => {
        if (e === fx) return; e._expanded = false;
        const m = e.type === 'penmask' && (layer.masks || []).find(x => x && x.id === e.maskId); if (m) m._expanded = false;
      });
      fx._expanded = !expanded;
      kfNavSync();
      heldRow(head, fx);
    };
    head.addEventListener('click', (e) => { if (e.target.closest('.fx-icon-btn')) return; toggle(); });
    if (listOf().length > 1) head.appendChild(emIco(el('span', 'fx-grip', '⠿'), 'grip'));
    head.appendChild(disc); head.appendChild(name);
    head.appendChild(el('span', 'fx-spacer'));
    if (expanded) {
      const more = emIco(el('button', 'fx-icon-btn', '⋯'), 'more'); more.title = 'More';
      more.addEventListener('click', (ev) => fxMoreMenu(layer, fx, idx, ev.currentTarget, stack));
      const del = el('button', 'fx-icon-btn fx-del'); del.title = 'Delete effect'; del.innerHTML = svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13');
      del.addEventListener('click', () => { const l = listOf(), i = whereIs(l, fx); if (i >= 0) l.splice(i, 1); after(); });
      head.appendChild(more); head.appendChild(del);
      if (frameLook()) { const eye = eyeButton(off, 'Effect'); eye.classList.add('fx-m6r-eye'); eye.addEventListener('click', () => { fx.enabled = !(fx.enabled !== false); afterFx(); }); head.insertBefore(eye, more); }
      if (shapeIA2rOn()) row.classList.add('fx-m6r-full');
      if (m6r3On()) m6r3Watch(row);
    } else {
      const eye = eyeButton(off, 'Effect');
      eye.addEventListener('click', () => { fx.enabled = !(fx.enabled !== false); afterFx(); });
      head.appendChild(eye);
    }
    const delBg = el('div', 'fx-del-bg');
    delBg.innerHTML = '<span class="fx-del-ico">' + svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6') + '</span>';
    const wrap = el('div', 'fx-swipe-wrap');
    wrap.appendChild(head);
    if (expanded) {
      const body = el('div', 'fx-ed-body');
      const colourRows = {};
      const rangeRows = {};
      const gatedRows = {};
      if (fx.type === 'levels' && FM._levelsMigrate) FM._levelsMigrate(fx);
      reg.params.forEach(p => {
        if (FM.fxRegistry.rowShown && !FM.fxRegistry.rowShown(fx, p)) return;
        if (p.type === 'range') {
          const row = fxScrubber(fx, p, layer, idx);
          fxRulerV2(row, fx, p, layer);
          rangeRows[p.key] = row; gatedRows[p.key] = row;
          const leadR = p.follows && rangeRows[p.follows];
          if (leadR && row._resync) leadR.addEventListener('fx-range-set', row._resync);
          markOverridden(row, fx, p, reg);
          markUnsupported(row, p, layer);
          body.appendChild(row);
          fxTip(row.querySelector('.fx-scrub-label'), p);
        }
        else if (p.type === 'toggle') body.appendChild(fxToggle(fx, p));
        else if (p.type === 'segment') { const srow = fxSegment(fx, p); gatedRows[p.key] = srow; markOverridden(srow, fx, p, reg); body.appendChild(srow); fxTip(srow.querySelector('.fx-scrub-label'), p); }
        else if (p.type === 'color') {
          const crow = kfColorRow(fx.params, p.key, p.label, p.follows ? () => FM.fxRegistry.followedColour(fx.type, p.key, fx.params, FM.time) : (p.legacy != null ? p.legacy : p.default));
          colourRows[p.key] = crow;
          const lead = p.follows && colourRows[p.follows];
          if (lead && crow._resync) { lead.addEventListener('input', crow._resync); lead.addEventListener('change', crow._resync); }
          gatedRows[p.key] = crow;
          markOverridden(crow, fx, p, reg);
          body.appendChild(crow);
        }
        else if (p.type === 'words') {
          const wr = el('div', 'prop-row'); wr.appendChild(el('label', null, p.label));
          const inp = document.createElement(p.faces ? 'select' : 'input'); inp.setAttribute('aria-label', p.label);
          const now = () => typeof fx.params[p.key] === 'string' ? fx.params[p.key] : p.default;
          if (p.faces) {
            const all = FONTS.map(css => [css, css.split(',')[0]]).concat(FM.fonts && FM.fonts.list ? FM.fonts.list().filter(f => f && f.css).map(f => [f.css, f.name]) : []); if (!all.some(f => f[0] === now())) all.push([now(), now().split(',')[0]]);
            all.forEach(f => { const op = document.createElement('option'); op.value = f[0]; op.textContent = f[1]; op.style.fontFamily = f[0]; inp.appendChild(op); });
          } else { inp.type = 'text'; inp.className = 'fx-line'; inp.maxLength = 240; inp.placeholder = p.default; inp.autocomplete = 'off'; inp.addEventListener('input', () => { fx.params[p.key] = inp.value; FM.requestRender(); }); }
          inp.value = now(); inp.addEventListener('change', () => { fx.params[p.key] = inp.value; FM.requestRender(); if (FM.history) FM.history.commit(); });
          wr.appendChild(inp); body.appendChild(wr);
        }
        else if (p.type === 'layer') {
          const cr = el('div', 'prop-row'); cr.appendChild(el('label', null, p.label || 'Source'));
          const sel = document.createElement('select');
          const o0 = document.createElement('option'); o0.value = ''; o0.textContent = p.selfLabel || 'This layer (self)'; sel.appendChild(o0);
          (FM.scene.layers || []).forEach(l => {
            if (l.id === layer.id || l.type === 'camera' || l.type === 'null') return;
            if (p.audio && l.type !== 'video') return;
            const op = document.createElement('option'); op.value = l.id; op.textContent = l.name || l.type; sel.appendChild(op);
          });
          sel.value = fx.params[p.key] || '';
          sel.addEventListener('change', () => { fx.params[p.key] = sel.value; FM.requestRender(); if (FM.history) FM.history.commit(); });
          cr.appendChild(sel); body.appendChild(cr);
        }
      });
      reg.params.forEach(p => {
        const gr = gatedRows[p.key]; if (!gr) return;
        [p.overriddenBy, p.alsoGate && p.alsoGate.by].concat((p.liveAlso || []).map(c => c && c.by)).forEach(k => { const lead = k && rangeRows[k]; if (lead) lead.addEventListener('fx-range-set', () => regate(gr, fx, p, reg)); });
      });
      if (fx.type === 'touchup' && FM.touchupTool) {
        const pick = el('button', 'fx-add-btn', 'Select area on canvas');
        pick.style.marginTop = '0';
        pick.addEventListener('click', () => { leaveFxBrowser(); FM.touchupTool.open(layer.id, fx); });
        body.appendChild(pick);
      }
      if (isBox) {
        if (rangeRows.strength) rangeRows.strength.appendChild(compareButton(layer));
        const kids = el('div', 'fx-kids');
        const kl = fx.effects || [];
        const boxNow = () => { const up = (stack ? (stack.now || stack.list)(layer) : layer.effects) || []; return up[whereIs(up, fx)] || fx; };
        const KID_STACK = { list: () => boxNow().effects || [], after: afterFx, box: fx, out: stack || null };
        kl.forEach((ch, ci) => kids.appendChild(fxRow(layer, ch, ci, KID_STACK)));
        const addK = el('button', 'fx-add-btn fx-add-kid', '+ Add effect to this filter');
        addK.addEventListener('click', () => { if (FM.fxBrowser) FM.fxBrowser.open(layer, { into: fx }); });
        kids.appendChild(addK);
        body.appendChild(kids);
      }
      if (!reg.params.length && !isBox) body.appendChild(el('div', 'insp-hint', 'No adjustable parameters.'));
      m6rColumn(row, body);
      wrap.appendChild(body);
    }
    row.appendChild(delBg);
    row.appendChild(wrap);
    row._wrap = wrap; row._delBg = delBg;
    attachFxGestures(row, head, layer, fx, idx, stack);
    return row;
  }
  const FLT_ONCLIP_KEY = 'fm.flt.onclip';
  FM.filtersOnClip = {
    get: function () { try { return localStorage.getItem(FLT_ONCLIP_KEY) === '1'; } catch (e) { return false; } },
    set: function (on) { try { localStorage.setItem(FLT_ONCLIP_KEY, on ? '1' : '0'); } catch (e) {} if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); },
  };
  function filtersSection(layer, host) {
    const at = () => host ? host.layer() : layer;
    const shownOn = () => host ? at() : (FM.selectedLayer ? FM.selectedLayer(FM.scene) : null);
    const s = section('Filters');
    const h4 = s.querySelector('h4'); if (h4) h4.remove();
    const mkEmpty = el('button', 'flt-row flt-empty');
    mkEmpty.appendChild(el('div', 'flt-name', '+  Empty filter'));
    mkEmpty.addEventListener('click', () => {
      const box = FM.fxRegistry.makeInstance(FM.FX_CONTAINER);
      if (!box) { if (FM.toast) FM.toast('Filters aren’t available'); return; }
      const L = at(); if (!L) return;
      box.effects = [];
      if (!L.effects) L.effects = [];
      foldRows(L);
      box._expanded = true;
      L.effects.push(box);
      fxTab = 'visual';
      afterFx();
      if (host) host.done();
    });
    const top = el('div', 'flt-top');
    const search = el('label', 'flt-search');
    search.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
    const qIn = el('input', 'flt-q'); qIn.type = 'search'; qIn.placeholder = 'Search filters'; qIn.setAttribute('aria-label', 'Search filters');
    qIn.autocomplete = 'off'; qIn.spellcheck = false; qIn.value = _fltQuery;
    const qx = el('button', 'flt-q-x', '✕'); qx.type = 'button'; qx.title = 'Clear the search'; qx.setAttribute('aria-label', 'Clear the search');
    if (FM.drawnX) FM.drawnX(qx, 18);
    qx.classList.toggle('hidden', !_fltQuery);
    search.appendChild(qIn); search.appendChild(qx);
    top.appendChild(search); top.appendChild(mkEmpty);
    s.appendChild(top);
    const results = el('div', 'flt-results hidden');
    s.appendChild(results);
    const browse = [];
    const keep = n => { browse.push(n); s.appendChild(n); return n; };
    function rowDots(grid) {
      const host = el('div', 'flt-dots');
      let count = -1;
      const pages = () => {
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        return Math.max(2, Math.ceil((grid.scrollWidth + gap) / Math.max(1, grid.clientWidth + gap) - 0.02));
      };
      const build = () => {
        const n = grid.scrollWidth > grid.clientWidth + 4 ? pages() : 0;
        if (n === count) return;
        count = n;
        host.textContent = '';
        host.classList.toggle('hidden', n === 0);
        for (let i = 0; i < n; i++) host.appendChild(el('span', 'addmenu-dot' + (i === 0 ? ' on' : '')));
      };
      const mark = () => {
        if (!count) return;
        const max = grid.scrollWidth - grid.clientWidth;
        const pageW = Math.max(1, grid.clientWidth + (parseFloat(getComputedStyle(grid).columnGap) || 0));
        const i = grid.scrollLeft >= max - 2 ? count - 1 : Math.min(count - 2, Math.round(grid.scrollLeft / pageW));
        [].forEach.call(host.children, (d, k) => d.classList.toggle('on', k === i));
      };
      grid.addEventListener('scroll', mark, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => { build(); mark(); });
        ro.observe(grid);
      }
      build();
      setTimeout(() => { build(); mark(); }, 0);
      return host;
    }
    function filterRail(grid) {
      const rail = el('div', 'flt-rail');
      rail.appendChild(grid);
      rail.appendChild(rowDots(grid));
      if (FM.railArrows) FM.railArrows(rail, grid, { item: '.flt-tile' });
      return rail;
    }

    const paintFilterPicks = () => {
      const within = host ? s : (document.querySelector('.insp-body') || document);
      within.querySelectorAll('.flt-tile[data-fltid]').forEach(t => {
        const n = _fltPicks.indexOf(t.dataset.fltid);
        let b = t.querySelector('.fxb-pick');
        if (n < 0) { if (b) b.remove(); t.classList.remove('is-picked'); return; }
        if (!b) { b = el('span', 'fxb-pick'); t.appendChild(b); }
        b.textContent = String(n + 1);
        t.classList.add('is-picked');
      });
      const bar = within.querySelector('.flt-commit');
      if (bar) {
        bar.classList.toggle('hidden', !_fltPicks.length);
        fitFilterBar(bar);
      }
    };
    function fitFilterBar(bar) {
      const n = _fltPicks.length, T = allTargets();
      const go = bar.querySelector('.fxb-commit-go'), clr = bar.querySelector('.fxb-commit-clear');
      const all = bar.querySelector('.flt-all'), lab = bar.querySelector('.flt-str-label');
      if (go) go.textContent = n === 1 ? 'Add 1 filter' : 'Add ' + n + ' filters';
      if (clr) { clr.textContent = 'Clear'; clr.classList.remove('flt-x', 'fm-x'); clr.title = 'Clear the picks'; clr.setAttribute('aria-label', 'Clear the picks'); }
      if (all) {
        all.classList.toggle('hidden', T.list.length < 2);
        all.textContent = T.picked ? 'Add to ' + T.list.length + ' selected' : 'Add to all ' + T.list.length + ' clips';
        all.title = T.picked ? 'Add to the ' + T.list.length + ' photo and video clips you have selected' : 'Add to every photo and video clip (' + T.list.length + ')';
      }
      if (lab) lab.classList.remove('hidden');
      if (!n) return;
      const parts = [].slice.call(bar.querySelectorAll('.flt-line, .flt-line > button'));
      const over = () => parts.some(p => p.offsetParent && p.scrollWidth > p.clientWidth + 1);
      const steps = [
        () => { if (clr) { clr.textContent = '✕'; clr.classList.add('flt-x'); if (FM.drawnX) FM.drawnX(clr, 20); } },
        () => { if (all && !T.picked) all.textContent = 'All ' + T.list.length + ' clips'; },
        () => { if (go) go.textContent = 'Add'; },
        () => { if (lab) lab.classList.add('hidden'); },
      ];
      for (let i = 0; i < steps.length && over(); i++) steps[i]();
    }
  function filterPreviewStack(layer) {
    const L = layer || (FM.selectedLayer ? FM.selectedLayer(FM.scene) : null);
    const out = [];
    if (!L || !FM.filters || !FM.filters.makeInstance) return out;
    _fltPicks.forEach(id => {
      const box = FM.filters.makeInstance(id, L.start || 0);
      const fitted = box ? FM.fxRegistry.fitToLayer(box, L) : null;
      if (fitted) out.push(atStrength(fitted));
    });
    return out;
  }
  const _fltOwnStrength = new WeakMap();
  function atStrength(box) {
    if (!box.params || typeof box.params !== 'object') box.params = {};
    if (!_fltOwnStrength.has(box)) _fltOwnStrength.set(box, box.params.strength);
    const own = _fltOwnStrength.get(box), k = Math.max(0, Math.min(1, _fltStrength));
    if (FM.isAnimated(own)) box.params.strength = k === 1 ? own : Object.assign({}, own, { kf: own.kf.map(f => (f && typeof f.v === 'number') ? Object.assign({}, f, { v: f.v * k }) : f) });
    else box.params.strength = k;
    return box;
  }
  function fltOwnStrength(id) {
    const def = FM.filters && FM.filters.get ? FM.filters.get(id) : null;
    const v = def && def.params ? def.params.strength : null;
    return (typeof v === 'number' && isFinite(v)) ? Math.max(0, Math.min(1, v)) : null;
  }
  let _fltBarSync = null;
  function restartFilterPreview() {
    const layer = shownOn();
    if (!layer) { FM._fxPreview = null; if (FM.requestRender) FM.requestRender(); return; }
    FM._fxPreview = _fltPicks.length ? { id: layer.id, list: filterPreviewStack(layer) } : null;
    if (!FM._fxPreview && FM._fxPicksBack) FM._fxPicksBack();
    if (FM.requestRender) FM.requestRender();
  }
  FM._filterPreviewStack = filterPreviewStack;
    const applyFilter = (id, onto) => {
      const mine = at(), L = onto || mine;
      const f = FM.filters.get(id);
      if (!f) return { ok: false, why: 'gone' };
      const box = FM.filters.makeInstance(id, L.start || 0);
      if (!box) return { ok: false, why: 'unavailable', name: (f && f.name) || id };
      const fitted = FM.fxRegistry.fitToLayer(box, L);
      if (!fitted) return { ok: false, why: 'unsuited', name: f.name };
      atStrength(fitted);
      if (!L.effects) L.effects = [];
      if (L === mine) foldRows(L);
      fitted._expanded = L === mine;
      L.effects.push(fitted);
      return { ok: true, name: f.name, dropped: box.effects.length - fitted.effects.length };
    };
    const allTargets = () => {
      const full = !FM.fullEditor || FM.fullEditor(), vis = l => !!(l && (l.type === 'image' || l.type === 'video') && !(full && isAudioOnly(l)) && !(FM.heldAround && FM.heldAround(l)));
      const sel = FM.selectionIds ? FM.selectionIds() : [];
      const pool = sel.length > 1 ? sel.map(id => FM.layerById(FM.scene, id)) : (FM.scene.layers || []);
      return { list: pool.filter(vis), picked: sel.length > 1 };
    };

    const mkTile = (f) => {
        const row = el('button', 'flt-tile');
        const th = el('div', 'flt-thumb');
        const cv = el('canvas', 'flt-thumb-cv');
        th.appendChild(cv);
        row.appendChild(th);
        if (FM.fxThumbs && FM.fxThumbs.mountFilter) FM.fxThumbs.mountFilter(cv, f.id, FM.filtersOnClip && FM.filtersOnClip.get() ? layer : null);
        row.appendChild(el('div', 'flt-name', f.name));
        const made = (f.effects || []).map(c => {
          const reg = FM.fxRegistry.get(c.type);
          return (reg && reg.label) || c.type;
        }).filter(Boolean);
        row.title = f.name + (f.desc ? ': ' + f.desc : '') + (made.length ? '\nMade of: ' + made.join(' · ') : '');
        row.dataset.fltid = f.id;
        row.addEventListener('click', () => {
          const i = _fltPicks.indexOf(f.id);
          if (i >= 0) _fltPicks.splice(i, 1); else _fltPicks.push(f.id);
          if (i < 0) {
            const own = fltOwnStrength(f.id);
            if (own != null) { _fltStrength = own; if (_fltBarSync) _fltBarSync(); }
          }
          paintFilterPicks();
          restartFilterPreview();
        });
      const star = el('button', 'flt-fave');
      const paintStar = () => {
        const on = FM.filters.isFave(f.id);
        star.classList.toggle('on', on);
        star.textContent = on ? '\u2605' : '\u2606';
        star.title = on ? 'Remove \u201c' + f.name + '\u201d from favourites' : 'Add \u201c' + f.name + '\u201d to favourites';
        star.setAttribute('aria-label', star.title);
      };
      paintStar();
      star.addEventListener('click', (ev) => {
        ev.stopPropagation(); ev.preventDefault();
        FM.filters.toggleFave(f.id);
        if (host) host.again(); else afterFx();
      });
      row.appendChild(star);
      if (f.custom) holdToDelete(row, f);
      return row;
    };
    function holdToDelete(row, f) {
      let lp = null, shown = false;
      const menu = (x, y) => {
        if (shown) return; shown = true;
        if (!FM.contextMenu) return;
        FM.contextMenu.show(Math.max(8, x - 80), y + 6, [{ label: 'Delete “' + f.name + '”…', danger: true, action: () => {
          if (!confirm('Delete your filter “' + f.name + '”? This can’t be undone.')) return;
          if (FM.effectPresets && FM.effectPresets.remove) FM.effectPresets.remove(f.id);
          const i = _fltPicks.indexOf(f.id); if (i >= 0) { _fltPicks.splice(i, 1); restartFilterPreview(); }
          if (FM.toast) FM.toast('Deleted “' + f.name + '”', 1600);
          if (host) host.again(); else FM.inspector.refresh();
        } }], { from: row.getBoundingClientRect(), opener: row });
      };
      const stop = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
      row.addEventListener('pointerdown', e => {
        shown = false;
        if (e.pointerType === 'mouse') return;
        stop();
        const x0 = e.clientX, y0 = e.clientY;
        lp = { x0: x0, y0: y0, t: setTimeout(() => { lp = null; menu(x0, y0); }, 550) };
      });
      row.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > 8) stop(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => row.addEventListener(n, stop));
      row.addEventListener('contextmenu', e => { e.preventDefault(); stop(); menu(e.clientX, e.clientY); });
      row.addEventListener('click', e => { if (shown) { shown = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    }
    const favs = (FM.filters.faves && FM.filters.faves()) || [];
    if (favs.length) {
      keep(el('div', 'insp-sub-label', 'Favourites'));
      const fwrap = el('div', 'flt-grid');
      favs.forEach(f => fwrap.appendChild(mkTile(f)));
      keep(filterRail(fwrap));
    }
    const yours = (FM.filters.custom && FM.filters.custom()) || [];
    if (yours.length) {
      keep(el('div', 'insp-sub-label flt-yours', 'Your filters'));
      const ywrap = el('div', 'flt-grid');
      yours.forEach(f => ywrap.appendChild(mkTile(f)));
      keep(filterRail(ywrap));
    }
    (FM.filters.sections() || []).forEach(sec => {
      const list = FM.filters.bySection(sec.key);
      if (!list.length) return;
      keep(el('div', 'insp-sub-label', sec.label));
      const wrap = el('div', 'flt-grid');
      list.forEach(f => wrap.appendChild(mkTile(f)));
      keep(filterRail(wrap));
    });
    const secName = {};
    (FM.filters.sections() || []).forEach(sec => { secName[sec.key] = sec.label; });
    const words = f => ({ name: f.name, also: (f.effects || []).map(c => { const r = FM.fxRegistry.get(c.type); return (r && r.label) || c.type; }), cat: secName[f.section], desc: f.desc });
    const paintSearch = () => {
      const text = _fltQuery.trim().toLowerCase();
      search.classList.toggle('typing', !!_fltQuery); top.classList.toggle('is-q', !!text);
      qx.classList.toggle('hidden', !_fltQuery);
      browse.forEach(n => n.classList.toggle('hidden', !!text));
      results.textContent = '';
      results.classList.toggle('hidden', !text);
      if (!text) return;
      const seen = {};
      const pool = yours.concat(FM.filters.all ? FM.filters.all() : []).filter(f => f && !seen[f.id] && (seen[f.id] = true));
      const hits = FM.searchRank(pool, text, words).map(f => f.item);
      const shown = _fltQuery.trim();
      if (!hits.length) { results.appendChild(el('div', 'insp-hint flt-none', 'No filters match “' + shown + '”')); return; }
      results.appendChild(el('div', 'insp-sub-label', (hits.length === 1 ? '1 filter matches' : hits.length + ' filters match') + ' “' + shown + '”'));
      const g = el('div', 'flt-grid');
      hits.forEach(f => g.appendChild(mkTile(f)));
      results.appendChild(filterRail(g));
      paintFilterPicks();
    };
    qIn.addEventListener('input', () => { _fltQuery = qIn.value; paintSearch(); });
    qIn.addEventListener('keydown', e => { if (e.key === 'Escape' && qIn.value) { e.preventDefault(); e.stopPropagation(); qIn.value = ''; _fltQuery = ''; paintSearch(); } else if (e.key === 'Enter') qIn.blur(); });
    qx.addEventListener('click', e => { e.preventDefault(); qIn.value = ''; _fltQuery = ''; paintSearch(); qIn.focus(); });
    const bar = el('div', 'fxb-commit flt-commit hidden');
    const clear = el('button', 'fxb-commit-clear', 'Clear');
    clear.type = 'button';
    clear.addEventListener('click', () => { _fltPicks = []; paintFilterPicks(); restartFilterPreview(); });
    const go = el('button', 'fxb-commit-go', 'Add 1 filter');
    go.type = 'button';
    go.addEventListener('click', () => {
      if (!_fltPicks.length || !at()) return;
      const picks = _fltPicks.slice();
      _fltPicks = [];
      FM._fxPreview = null; FM._fxCompare = null;
      let added = 0, dropped = 0; const failed = [];
      picks.forEach(id => {
        const r = applyFilter(id);
        if (r.ok) { added++; dropped += (r.dropped || 0); }
        else failed.push(r.name || id);
      });
      _fltStrength = 1;
      fxTab = 'visual';
      afterFx();
      if (host) host.done();
      if (FM.toast) {
        const what = added === 1 ? '1 filter' : added + ' filters';
        FM.toast(failed.length
          ? 'Added ' + what + '. ' + failed.length + ' did not suit this layer'
          : (dropped ? 'Added ' + what + '. ' + dropped + ' part(s) did not suit this layer' : 'Added ' + what));
      }
    });
    const all = el('button', 'flt-all', 'Add to all clips');
    all.type = 'button';
    all.addEventListener('click', () => {
      const T = allTargets().list;
      if (!_fltPicks.length || T.length < 2) return;
      const picks = _fltPicks.slice();
      _fltPicks = [];
      FM._fxPreview = null; FM._fxCompare = null;
      let landed = 0, missed = 0;
      T.forEach(L => {
        let any = false;
        picks.forEach(id => { const r = applyFilter(id, L); if (r.ok) any = true; });
        if (any) landed++; else missed++;
      });
      _fltStrength = 1;
      fxTab = 'visual';
      afterFx();
      if (host) host.done();
      if (FM.toast) {
        const what = picks.length === 1 ? 'the filter' : picks.length + ' filters';
        FM.toast('Added ' + what + ' to ' + landed + (landed === 1 ? ' clip' : ' clips') + (missed ? '. ' + missed + ' did not suit it' : ''), 2200);
      }
    });
    bar.classList.add('flt-two');
    const l1 = el('div', 'flt-line flt-str-line'), l2 = el('div', 'flt-line');
    const strLab = el('span', 'fx-scrub-label flt-str-label', 'Strength');
    const strVal = el('input', 'fx-scrub-val flt-str-val'); strVal.type = 'text'; strVal.setAttribute('aria-label', 'Strength of the picked filters');
    typeInBox(strVal, 0);
    const pct = () => Math.round(_fltStrength * 100);
    const setStrength = v => {
      _fltStrength = Math.max(0, Math.min(100, Math.round(v))) / 100;
      strVal.value = pct() + '%';
      const pv = FM._fxPreview && FM._fxPreview.list;
      if (pv) pv.forEach(atStrength);
      if (FM.requestRender) FM.requestRender();
    };
    const strip = tickStrip({ min: 0, max: 100, step: 1, unit: '%', dflt: 100, read: pct, apply: setStrength, release: () => {} });
    rulerV2Strip(strip, strVal, { label: 'Strength', unit: '' });
    strVal.value = pct() + '%';
    _fltBarSync = () => { strVal.value = pct() + '%'; strip._sync(pct()); };
    strVal.addEventListener('change', () => { const v = parseFloat(strVal.value); if (!isNaN(v)) { setStrength(v); strip._sync(pct()); } else strVal.value = pct() + '%'; });
    strVal.addEventListener('keydown', e => { if (e.key === 'Enter') strVal.blur(); });
    l1.appendChild(strLab); l1.appendChild(strip); l1.appendChild(strVal);
    l1.appendChild(compareButton(layer));
    l2.appendChild(clear); l2.appendChild(go); l2.appendChild(all);
    bar.appendChild(l1); bar.appendChild(l2);
    s.appendChild(bar);
    if (shapeIA2rOn()) fltMfl2(s, top, browse, favs.length > 0, { strength: atStrength, restart: restartFilterPreview, layer: shownOn });
    if (_fltQuery) paintSearch();
    setTimeout(paintFilterPicks, 0);
    return s;
  }
  FM.fxFilters = { section: filtersSection, picks: () => _fltPicks.length, clear: () => { fltHoverEnd(); clearFilterPreview(true); } };
  const MFL2_PLUS = '<svg class="flt-plus" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const MFL2_STAR = '<svg class="flt-chip-star" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.2l2.35 4.77 5.26.77-3.8 3.71.9 5.24L12 16.2l-4.71 2.48.9-5.24-3.8-3.7 5.26-.78z"/></svg>';
  function fltMfl2(s, top, browse, hasFavs, live) {
    s.classList.add('flt-mfl2');
    if (_fltHover) fltHoverEnd();
    const nm = top.querySelector('.flt-empty > .flt-name');
    if (nm) { nm.textContent = 'Empty filter'; nm.insertAdjacentHTML('afterbegin', MFL2_PLUS); }
    s.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      const t = e.target && e.target.closest ? e.target.closest('.flt-tile[data-fltid]') : null;
      if (!t || !s.contains(t) || (_fltHover && _fltHover.id === t.dataset.fltid)) return;
      const tn = t.querySelector('.flt-name');
      fltHoverStart(s, t.dataset.fltid, tn ? tn.textContent : '', live);
    });
    s.addEventListener('pointerout', e => {
      if (e.pointerType !== 'mouse' || !_fltHover) return;
      const t = e.target && e.target.closest ? e.target.closest('.flt-tile[data-fltid]') : null;
      const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.flt-tile[data-fltid]') : null;
      if (t && to !== t) fltHoverEnd();
    });
    s.addEventListener('click', e => { if (_fltHover && e.target.closest && e.target.closest('.flt-tile')) fltHoverEnd(); });
    const chips = el('div', 'flt-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Sections');
    const secs = [];
    [].slice.call(s.children).forEach(lab => {
      const rail = lab.nextElementSibling;
      if (!lab.classList.contains('insp-sub-label') || !rail || !rail.classList.contains('flt-rail')) return;
      const n = rail.querySelectorAll('.flt-tile').length;
      lab.dataset.n = String(n);
      const b = el('button', 'flt-chip');
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      if (hasFavs && !secs.length) { b.classList.add('fav'); b.insertAdjacentHTML('afterbegin', MFL2_STAR); }
      b.appendChild(document.createTextNode(lab.textContent));
      b.appendChild(el('span', 'flt-chip-n', String(n)));
      b.addEventListener('click', () => fltJump(lab, top));
      chips.appendChild(b);
      secs.push({ lab: lab, chip: b });
    });
    if (!secs.length) return;
    top.appendChild(chips);
    browse.push(chips);
    let sc = null;
    const spy = () => {
      if (!s.isConnected) return;
      const line = top.getBoundingClientRect().bottom + 8;
      let cur = secs[0];
      secs.forEach(x => { if (x.lab.getClientRects().length && x.lab.getBoundingClientRect().top <= line) cur = x; });
      const w = top._fltWant ? secs.filter(x => x.lab === top._fltWant)[0] : null;
      if (w && sc) { const r = w.lab.getBoundingClientRect(); if (r.top >= line - 12 && r.top < sc.getBoundingClientRect().bottom) cur = w; }
      secs.forEach(x => { const on = x === cur; x.chip.classList.toggle('on', on); x.chip.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const cr = cur.chip.getBoundingClientRect(), rr = chips.getBoundingClientRect();
      if (chips.scrollWidth > chips.clientWidth + 1 && rr.width > 0) {
        if (cr.left < rr.left) chips.scrollLeft -= rr.left - cr.left;
        else if (cr.right > rr.right) chips.scrollLeft += cr.right - rr.right;
      }
    };
    s._fltSpy = top._fltSpy = spy;
    setTimeout(() => {
      if (!s.isConnected) return;
      sc = fltScroller(s);
      if (sc && !_fltWired.has(sc)) {
        _fltWired.add(sc);
        sc.addEventListener('scroll', fltSpyIn, { passive: true });
        sc.addEventListener('wheel', fltDropIn, { passive: true });
        sc.addEventListener('touchstart', fltDropIn, { passive: true });
      }
      spy();
    }, 0);
  }
  const _fltWired = new WeakSet();
  function fltSpyIn() { const t = this.querySelector('.flt-mfl2 .flt-top'); if (t && t._fltSpy) t._fltSpy(); }
  function fltDropIn() { const t = this.querySelector('.flt-mfl2 .flt-top'); if (t) t._fltWant = null; }
  let _fltHover = null;
  function fltHoverEnd() {
    const h = _fltHover;
    _fltHover = null;
    if (!h) return;
    clearInterval(h.iv);
    if (h.tag) h.tag.remove();
    if (h.live) h.live.restart();
  }
  function fltHoverStart(sec, id, name, live) {
    const layer = live ? live.layer() : null;
    if (!layer || !FM.filters || !FM.filters.makeInstance || !FM.fxRegistry.fitToLayer) return;
    const box = FM.filters.makeInstance(id, layer.start || 0), fitted = box ? FM.fxRegistry.fitToLayer(box, layer) : null;
    if (!fitted) return;
    if (_fltHover) { clearInterval(_fltHover.iv); if (_fltHover.tag) _fltHover.tag.remove(); }
    _fltHover = { id: id, tag: null, live: live, iv: setInterval(() => { if (!sec.isConnected) fltHoverEnd(); }, 300) };
    FM._fxPreview = { id: layer.id, list: [live.strength(fitted)] };
    if (FM.requestRender) FM.requestRender();
    const st = document.getElementById('stage') || document.getElementById('preview');
    if (!st) return;
    const r = st.getBoundingClientRect(), tag = el('div', 'flt-pvw');
    tag.appendChild(el('span', 'flt-pvw-dot'));
    tag.appendChild(document.createTextNode('Previewing '));
    tag.appendChild(el('b', null, name));
    tag.style.left = Math.round(r.left + r.width / 2) + 'px';
    tag.style.top = Math.round(r.bottom - 8) + 'px';
    document.body.appendChild(tag);
    _fltHover.tag = tag;
  }
  FM._fltHover = function () { return _fltHover ? _fltHover.id : null; };
  function fltScroller(n) {
    for (let p = n.parentElement; p; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll') return p;
    }
    return document.scrollingElement || null;
  }
  function fltJump(lab, top) {
    const sc = fltScroller(lab);
    if (!sc) return;
    const st = parseFloat(getComputedStyle(top).top);
    const pin = sc.getBoundingClientRect().top + (isFinite(st) ? st : 0) + top.offsetHeight;
    const y = Math.max(0, sc.scrollTop + lab.getBoundingClientRect().top - pin - 6);
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    top._fltWant = lab;
    if (sc.scrollTo) sc.scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' }); else sc.scrollTop = y;
    if (top._fltSpy) top._fltSpy();
  }
  FM._fltJump = fltJump;
  function heldRow(head, of) {
    const sc = fltScroller(head), was = sc ? sc.clientHeight - headTop(sc, head) : 0;
    FM.inspector.refresh();
    if (!sc) return;
    const put = () => placeRow(sc, Array.from(root.querySelectorAll('.fx-row')).find(r => (r._of || r._fx) === of), () => sc.clientHeight - was);
    put(); Promise.resolve().then(put); requestAnimationFrame(put);
  }
  const headTop = (sc, h) => h.getBoundingClientRect().top - sc.getBoundingClientRect().top;
  function placeRow(sc, row, want) {
    const h = row && row.querySelector('.fx-head'); if (!h) return;
    const foot = sc.clientHeight - (parseFloat(getComputedStyle(root).paddingBottom) || 0), tall = row.classList.contains('fx-open') ? row.getBoundingClientRect().bottom - h.getBoundingClientRect().top : 0;
    const go = headTop(sc, h) - Math.max(0, Math.min(want(h), foot - tall));
    if (Math.abs(go) >= 1) sc.scrollTop += go;
  }
  function showOpen() {
    const put = () => { const rows = root.querySelectorAll('.fx-row.fx-open'), row = rows[rows.length - 1], sc = row && fltScroller(row); if (sc) placeRow(sc, row, h => headTop(sc, h)); };
    requestAnimationFrame(() => { put(); requestAnimationFrame(put); });
  }
  function compareButton(layer) {
    const b = el('button', 'flt-cmp');
    b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.8a8.2 8.2 0 0 0 0 16.4z" fill="currentColor"/></svg>';
    b.title = 'Hold to see it without filters';
    b.setAttribute('aria-label', 'Hold to see it without filters');
    let tag = null;
    const on = () => {
      if (b.classList.contains('held')) return;
      b.classList.add('held');
      FM._fxCompare = { id: layer.id };
      window.addEventListener('pointerup', off, { once: true, capture: true });
      window.addEventListener('pointercancel', off, { once: true, capture: true });
      const cv = document.getElementById('preview');
      if (cv) {
        const r = cv.getBoundingClientRect();
        tag = el('div', 'flt-cmp-tag', 'Original, no filters');
        tag.style.left = Math.round(r.left + 8) + 'px'; tag.style.top = Math.round(r.top + 8) + 'px';
        document.body.appendChild(tag);
      }
      if (FM.requestRender) FM.requestRender();
    };
    const off = () => {
      window.removeEventListener('pointerup', off, true); window.removeEventListener('pointercancel', off, true);
      if (!b.classList.contains('held')) return;
      b.classList.remove('held');
      if (FM._fxCompare && FM._fxCompare.id === layer.id) FM._fxCompare = null;
      if (tag) { tag.remove(); tag = null; }
      if (FM.requestRender) FM.requestRender();
    };
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} on(); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(n => b.addEventListener(n, off));
    b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); on(); } });
    b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); off(); } });
    b.addEventListener('click', e => e.preventDefault());
    b.addEventListener('contextmenu', e => e.preventDefault());
    b._release = off;
    return b;
  }
  let cueHeld = false;
  document.addEventListener('pointerdown', e => { cueHeld = !!(e.target && e.target.closest && e.target.closest('.fx-cue')); }, true);
  ['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, () => { if (cueHeld) { cueHeld = false; FM.inspector.syncPlayhead(); } }));
  function cueBlock(layer) {
    const cue = activeCue(layer), b = el('div', 'fx-cue'); b._cue = cue; b._of = layer.id;
    if (!cue) return b;
    const cueFx = cueFxList(layer, false) || [];
    const words = String(cue.text || '').trim();
    b.appendChild(el('div', 'fx-cue-head', 'This cue' + (words ? ': “' + (words.length > 22 ? words.slice(0, 21) + '…' : words) + '”' : '')));
    const clist = el('div', 'fx-list');
    cueFx.forEach((fx, idx) => clist.appendChild(fxRow(layer, fx, idx, CUE_STACK)));
    if (!cueFx.length) clist.appendChild(el('div', 'insp-hint', 'No effects on this cue'));
    b.appendChild(clist);
    return b;
  }

  function effectsSection(layer) {
    const s = section('Effects');
    const list = el('div', 'fx-list');
    _merged.delete(layer);
    const ST = mergedStack(layer), ML = mergedList(layer), canMask = maskableLayer(layer);
    (layer.effects || []).forEach((fx, idx) => {
      if (fx && fx.type === 'penmask') {
        const mk = (Array.isArray(layer.masks) ? layer.masks : []).filter(x => x && x.id === fx.maskId)[0];
        if (mk && canMask) maskRows(layer, [mk], ST, ML.length).forEach(r => list.appendChild(r));
        return;
      }
      list.appendChild(fxRow(layer, fx, idx, ST));
    });
    if (canMask && Array.isArray(layer.masks) && layer.masks.length) {
      const un = unmarkedMasksOf(layer);
      if (un.length) maskRows(layer, un, ST, ML.length).forEach(r => list.appendChild(r));
    }
    s.appendChild(list);
    if (Array.isArray(layer.captions)) s.appendChild(cueBlock(layer));
    const add = el('button', 'fx-add-btn', '+ Add Effect');
    add.addEventListener('click', () => { if (FM.fxBrowser) FM.fxBrowser.open(layer); });
    s.appendChild(add);
    if (FM.newLook && FM.newLook.on && FM.newLook.on() && !(layer.effects && layer.effects.length) && FM.fxBrowser && FM.fxBrowser.recents) {
      const ids = FM.fxBrowser.recents().filter(id => FM.fxRegistry.get(id) && (!FM.fxRegistry.supportsLayer || FM.fxRegistry.supportsLayer(id, layer))).slice(0, 4);
      if (ids.length) s.appendChild(fxRecents(ids, id => FM.fxRegistry.get(id).label, id => FM.fxBrowser.thumbFor(id), id => FM.fxBrowser.addTo(layer, id)));
    }
    const tools = el('div', 'fx-stack-tools');
    const clipN = FM.fxClipboard.count();
    const cp = el('button', 'fx-act', 'Copy'); cp.disabled = !realFx(layer).length;
    cp.addEventListener('click', () => {
      const own = realFx(layer), n = own.length;
      if (!FM.fxClipboard.copy(own, layer.start || 0)) { if (FM.toast) FM.toast('Couldn’t copy'); return; }
      if (FM.toast) FM.toast('Copied ' + n + (n === 1 ? ' effect' : ' effects'));
      FM.inspector.refresh();
    });
    const pa = el('button', 'fx-act', clipN > 1 ? 'Paste ' + clipN : 'Paste'); pa.disabled = !clipN;
    pa.addEventListener('click', () => {
      const list = FM.fxClipboard.read(layer.start || 0);
      if (!list.length) return;
      if (!layer.effects) layer.effects = [];
      const fitted = list.map(e => FM.fxRegistry.fitToLayer(e, layer)).filter(Boolean);
      const dropped = list.length - fitted.length;
      fitted.forEach(e => { delete e._expanded; layer.effects.push(e); });
      afterFx();
      if (FM.toast) {
        FM.toast('Pasted ' + fitted.length + (fitted.length === 1 ? ' effect' : ' effects') +
                 (dropped ? '. ' + dropped + ' didn\u2019t suit this layer' : ''));
      }
    });
    const sv = el('button', 'fx-act', 'Save effects only as preset'); sv.disabled = !realFx(layer).length;
    sv.title = 'Save every effect on this layer as one preset, without its animation';
    sv.addEventListener('click', () => { const name = prompt('Preset name:', 'My look'); if (!name || !name.trim() || !FM.overPreset(FM.fxPresets, name.trim())) return; if (FM.fxPresets.save(name.trim(), realFx(layer)) && FM.toast) FM.toast('Saved preset “' + name.trim() + '”'); });
    tools.appendChild(cp); tools.appendChild(pa); tools.appendChild(sv);
    s.appendChild(tools);
    return s;
  }
  function afterAudioFx() {
    FM.inspector.refresh();
    if (FM.reconcileAudio) FM.reconcileAudio();
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
  }
  const AFX_STACK = { list: l => l.audioFx, after: afterAudioFx };
  const CUE_STACK = { list: l => cueFxList(l, false), after: afterFx };
  function activeCue(layer) {
    if (!layer || !Array.isArray(layer.captions) || !layer.captions.length) return null;
    try { return (FM.captions && FM.captions.cueAt(layer, FM.time)) || null; } catch (e) { return null; }
  }
  function cueFxList(layer, create) {
    const cue = activeCue(layer);
    if (!cue) return null;
    if (!Array.isArray(cue.effects)) { if (!create) return null; cue.effects = []; }
    return cue.effects;
  }
  FM._cueFxList = cueFxList;
  function afxParam(p) {
    if (p.options) return { type: 'segment', key: p.key, label: p.label, options: p.options, default: p.def, legacy: p.legacy, keyframable: false,
      overriddenBy: p.overriddenBy || '', liveWhen: p.liveWhen, deadAt: p.deadAt, deadAtText: p.deadAtText, liveWhenText: p.liveWhenText, note: p.note || '', sets: p.sets };
    if (p.toggle) return { type: 'toggle', key: p.key, label: p.label, default: p.def, legacy: p.legacy, keyframable: false, note: p.note || '' };
    return { type: 'range', key: p.key, label: p.label, min: p.min, max: p.max, step: p.step, default: p.def, legacy: p.legacy, unit: p.unit, keyframable: p.keyframable,
      overriddenBy: p.overriddenBy || '', deadAt: p.deadAt, deadAtText: p.deadAtText, liveWhen: p.liveWhen, liveWhenText: p.liveWhenText, liveAbove: p.liveAbove, alsoGate: p.alsoGate, note: p.note || '',
      offUntil: p.offUntil,
      percent: p.percent };
  }
  function audioFxMoreMenu(layer, fx, idx, btn) {
    if (!FM.contextMenu) return;
    const r = btn.getBoundingClientRect();
    const areg = FM.audioFxRegistry.get(fx.type);
    const place = () => whereIs(layer.audioFx || [], fx);
    const items = [
      { label: 'Reset', action: () => { const i = place(), inst = i < 0 ? null : FM.audioFxRegistry.makeInstance(fx.type); if (inst) { layer.audioFx[i].params = inst.params; afterAudioFx(); } } },
      { label: 'Duplicate', action: () => { if (FM.audioFxRoom && !FM.audioFxRoom(layer, 1)) return; const i = place(); if (i < 0) return; const copy = JSON.parse(JSON.stringify(layer.audioFx[i], FM.jsonReplacer)); layer.audioFx.splice(i + 1, 0, copy); afterAudioFx(); } },
    ];
    if (FM.audioFxBrowser && FM.audioFxBrowser.toggleFav) {
      const faved = FM.audioFxBrowser.isFav(fx.type);
      const nm = (areg && areg.label) || fx.type;
      items.push({ label: faved ? 'Remove from favourites' : 'Favourite', action: () => {
        const on = FM.audioFxBrowser.toggleFav(fx.type);
        if (FM.toast) FM.toast(on ? '★ ' + nm + ' added to favourites' : nm + ' removed from favourites', 1600);
      } });
    }
    FM.contextMenu.show(Math.max(8, r.right - 170), r.bottom + 4, whileThere(layer, items.concat([
      { sep: true },
      { label: 'Delete', danger: true, action: () => { const i = place(); if (i < 0) return; layer.audioFx.splice(i, 1); afterAudioFx(); } },
    ])), { from: r, opener: btn });
  }
  const AFX_GR_RANGE = 24;
  function reductionMeter(layer, fx) {
    const row = el('div', 'afx-gr-row idle');
    row.title = 'How much the Compressor is turning the sound down right now. It moves while the clip plays or while you Hear it.';
    const label = el('span', 'fx-scrub-label afx-gr-label', 'Turning down');
    const track = el('div', 'afx-gr-track');
    const fill = el('div', 'afx-gr-fill');
    track.appendChild(fill);
    track.setAttribute('role', 'meter');
    track.setAttribute('aria-label', 'Compressor turning the sound down, in dB');
    track.setAttribute('aria-valuemin', '0'); track.setAttribute('aria-valuemax', String(AFX_GR_RANGE));
    const val = el('span', 'afx-gr-val', 'Off');
    row.appendChild(el('span', 'fx-kf-spacer')); row.appendChild(el('span', 'afx-gr-pad'));
    row.appendChild(label); row.appendChild(track); row.appendChild(val);
    let shown = undefined, seen = false, waits = 0;
    const tick = () => {
      if (!row.isConnected) { if (seen || ++waits > 8) return; }
      else seen = true;
      const live = FM.audioFxLive && ((FM.audioFxLive.auditioning && FM.audioFxLive.auditioning(layer)) || FM.playing);
      const db = (live && FM.audioFxLive.reductionOf) ? FM.audioFxLive.reductionOf(layer, fx) : null;
      const on = typeof db === 'number';
      const down = on ? Math.round(-db * 10) / 10 : null;
      if (down !== shown) {
        shown = down;
        row.classList.toggle('idle', !on);
        row.dataset.db = on ? String(-down) : '';
        fill.style.width = on ? (Math.min(1, down / AFX_GR_RANGE) * 100).toFixed(1) + '%' : '0%';
        val.textContent = on ? (down > 0 ? '-' + down.toFixed(1) : '0.0') + 'dB' : 'Off';
        track.setAttribute('aria-valuenow', on ? String(down) : '0');
      }
      if (on) requestAnimationFrame(tick); else setTimeout(tick, 250);
    };
    requestAnimationFrame(tick);
    return row;
  }

  function audioFxRow(layer, fx, idx) {
    const reg = (FM.audioFxRegistry && FM.audioFxRegistry.get(fx.type)) || { label: fx.type, params: [] };
    const expanded = !!fx._expanded, off = fx.enabled === false;
    const row = el('div', 'fx-row' + (off ? ' fx-off' : '') + (expanded ? ' fx-open' : ''));
    row._of = fx;
    const head = el('div', 'fx-head');
    const disc = el('button', 'fx-disc'); disc.innerHTML = FX_CHEVRON;
    disc.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    disc.title = expanded ? 'Close this effect' : 'Open this effect\u2019s controls';
    const name = el('span', 'fx-name', reg.label);
    const toggle = () => {
      if (_justReordered()) return;
      if (row._g && row._g.moved) { row._g.moved = false; return; }
      (layer.audioFx || []).forEach(e => { if (e !== fx) e._expanded = false; });
      fx._expanded = !expanded;
      kfNavSync();
      if (expanded && FM.audioFxLive && FM.audioFxLive.stopAudition) FM.audioFxLive.stopAudition();
      heldRow(head, fx);
    };
    head.addEventListener('click', (e) => { if (e.target.closest('.fx-icon-btn')) return; toggle(); });
    if ((layer.audioFx || []).length > 1) head.appendChild(emIco(el('span', 'fx-grip', '⠿'), 'grip'));
    head.appendChild(disc); head.appendChild(name); head.appendChild(el('span', 'fx-spacer'));
    const m6r3 = expanded && m6r3On();
    let hearRow = null;
    if (expanded) {
      const hear = el('button', 'fx-icon-btn fx-hear');
      const live = FM.audioFxLive && FM.audioFxLive.auditioning && FM.audioFxLive.auditioning(layer);
      hear.classList.toggle('on', !!live);
      hear.title = live ? 'Stop' : 'Hear this effect';
      hear.setAttribute('aria-label', hear.title);
      hear.innerHTML = live ? svgIcon('M7 6h3v12H7zM14 6h3v12h-3z') : svgIcon('M8 5.5v13l11-6.5z');
      hear.addEventListener('click', () => {
        if (!FM.audioFxLive) return;
        if (FM.audioFxLive.auditioning(layer)) { FM.audioFxLive.stopAudition(); FM.inspector.refresh(); return; }
        const r = FM.audioFxLive.audition(layer, { control: '#inspector-panel .fx-hear.on' });
        const why = { reversed: 'A reversed clip\u2019s sound is rebuilt on playback, so it cannot be auditioned here',
                      silent: 'This layer is hidden or muted. There is nothing to hear',
                      solo: 'Another layer is soloed, so this one is silent' }[r];
        if (why) { if (FM.toast) FM.toast(why, 3600); return; }
        if (r !== true) { if (FM.toast) FM.toast('Could not start playback for this clip', 3000); return; }
        FM.inspector.refresh();
      });
      if (m6r3) { hear.appendChild(el('span', 'fx-hear-w', live ? 'Stop' : 'Hear')); hearRow = el('div', 'fx-hear-row'); hearRow.appendChild(hear); }
      else head.appendChild(hear);
      const more = emIco(el('button', 'fx-icon-btn', '⋯'), 'more'); more.title = 'More';
      more.addEventListener('click', (ev) => audioFxMoreMenu(layer, fx, idx, ev.currentTarget));
      const del = el('button', 'fx-icon-btn fx-del'); del.title = 'Delete effect'; del.innerHTML = svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13');
      del.addEventListener('click', () => { const l = layer.audioFx || [], i = whereIs(l, fx); if (i >= 0) l.splice(i, 1); afterAudioFx(); });
      head.appendChild(more); head.appendChild(del);
      if (frameLook()) { const eye = eyeButton(off, 'Effect'); eye.classList.add('fx-m6r-eye'); eye.addEventListener('click', () => { fx.enabled = !(fx.enabled !== false); afterAudioFx(); }); head.insertBefore(eye, more); }
      if (shapeIA2rOn()) row.classList.add('fx-m6r-full');
      if (m6r3) m6r3Watch(row);
    } else {
      const eye = eyeButton(off, 'Effect');
      eye.addEventListener('click', () => { fx.enabled = !(fx.enabled !== false); afterAudioFx(); });
      head.appendChild(eye);
    }
    const delBg = el('div', 'fx-del-bg');
    delBg.innerHTML = '<span class="fx-del-ico">' + svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6') + '</span>';
    const wrap = el('div', 'fx-swipe-wrap');
    wrap.appendChild(head);
    if (expanded) {
      const body = el('div', 'fx-ed-body');
      if (hearRow) body.appendChild(hearRow);
      if (reg.meter === 'reduction') body.appendChild(reductionMeter(layer, fx));
      const areg = { params: reg.params.map(afxParam) }, rows = {}, readouts = {};
      reg.params.forEach(p => {
        const ap = afxParam(p);
        let row;
        if (ap.type === 'segment') row = fxSegment(fx, ap, afterAudioFx);
        else if (ap.type === 'toggle') row = fxToggle(fx, ap, afterAudioFx);
        else {
          row = fxScrubber(fx, ap, layer, idx);
          fxRulerV2(row, fx, ap, layer);
          if (p.rebuild) row.addEventListener('fx-range-set', () => { if (FM.reconcileAudio) FM.reconcileAudio(); });
          const kfb = p.rebuild && row.querySelector('.fx-kf');
          if (kfb) kfb.addEventListener('click', () => { if (FM.reconcileAudio) FM.reconcileAudio(); });
        }
        rows[p.key] = row;
        if (ap.type !== 'toggle') markOverridden(row, fx, ap, areg);
        body.appendChild(row);
        if (ap.type !== 'toggle') fxTip(row.querySelector('.fx-scrub-label'), ap);
        if (p.readout) {
          const rd = el('div', 'fx-tog-note fx-range-note afx-readout');
          const upd = () => { const t = p.readout(fx); rd.textContent = t; rd.style.display = t ? '' : 'none'; };
          upd(); body.appendChild(rd); readouts[p.key] = upd;
          if (p.readoutWatch) p.readoutWatch(fx, () => { if (!rd.isConnected) return false; upd(); return true; });
        }
      });
      reg.params.forEach(p => (p.readoutBy || []).forEach(k => { if (rows[k] && readouts[p.key]) rows[k].addEventListener('fx-range-set', readouts[p.key]); }));
      reg.params.forEach(p => {
        [p.overriddenBy, p.alsoGate && p.alsoGate.by].forEach(k => {
          const lead = k && rows[k];
          if (lead) lead.addEventListener('fx-range-set', () => regate(rows[p.key], fx, afxParam(p), areg));
        });
      });
      if (!reg.params.length) body.appendChild(el('div', 'insp-hint', 'No adjustable parameters.'));
      m6rColumn(row, body);
      wrap.appendChild(body);
    }
    row.appendChild(delBg);
    row.appendChild(wrap);
    row._wrap = wrap; row._delBg = delBg;
    attachFxGestures(row, head, layer, fx, idx, AFX_STACK);
    return row;
  }

  function audioFxSection(layer) {
    const s = section('Audio Effects');
    const list = el('div', 'fx-list');
    (layer.audioFx || []).forEach((fx, idx) => list.appendChild(audioFxRow(layer, fx, idx)));
    s.appendChild(list);
    const add = el('button', 'fx-add-btn', '+ Add Audio Effect');
    add.addEventListener('click', () => { leaveFxBrowser(); if (FM.audioFxBrowser) FM.audioFxBrowser.open(layer); });
    s.appendChild(add);
    if (FM.newLook && FM.newLook.on && FM.newLook.on() && !(layer.audioFx && layer.audioFx.length) && FM.audioFxBrowser && FM.audioFxBrowser.recents) {
      const ids = FM.audioFxBrowser.recents().filter(id => FM.audioFxRegistry.get(id) && FM.audioFxRegistry.supportsLayer(id, layer)).slice(0, 4);
      if (ids.length) s.appendChild(fxRecents(ids, id => FM.audioFxRegistry.get(id).label, id => FM.audioFxBrowser.thumbFor(id), id => FM.audioFxBrowser.addTo(layer, id)));
    }
    const tools = el('div', 'fx-stack-tools');
    const cp = el('button', 'fx-act', 'Copy'); cp.disabled = !(layer.audioFx && layer.audioFx.length);
    cp.addEventListener('click', () => { FM.audioFxClipboard = JSON.parse(JSON.stringify(layer.audioFx || [], FM.jsonReplacer)); if (FM.toast) FM.toast('Copied ' + FM.audioFxClipboard.length + ' audio effect(s)'); FM.inspector.refresh(); });
    const pa = el('button', 'fx-act', 'Paste'); pa.disabled = !(FM.audioFxClipboard && FM.audioFxClipboard.length);
    pa.addEventListener('click', () => {
      if (!FM.audioFxClipboard || !FM.audioFxClipboard.length) return;
      if (FM.audioFxRoom && !FM.audioFxRoom(layer, FM.audioFxClipboard.length)) return;
      if (!layer.audioFx) layer.audioFx = [];
      FM.audioFxClipboard.forEach(e => layer.audioFx.push(JSON.parse(JSON.stringify(e))));
      afterAudioFx();
    });
    tools.appendChild(cp); tools.appendChild(pa);
    s.appendChild(tools);
    return s;
  }
  let view = 'home';
  let lastLayerId = null;
  let fxTab = 'visual';
  let _fltPicks = [];
  const fltInMenu = () => !!(FM.fxBrowser && FM.fxBrowser.side && FM.fxBrowser.isOpen() && FM.fxBrowser.side() === 'filters');
  const clearFilterPreview = force => { if (force !== true && fltInMenu()) return; _fltPicks = []; _fltStrength = 1; _fltQuery = ''; FM._fxPreview = null; FM._fxCompare = null; if (FM.requestRender) FM.requestRender(); };
  let _pressBy = '';
  window.addEventListener('pointerdown', e => { _pressBy = e.pointerType || ''; }, { capture: true, passive: true });
  window.addEventListener('keydown', () => { _pressBy = 'key'; }, true);
  const fltBeside = () => {
    if (!fltInMenu()) return false;
    if (FM.toast) FM.toast('Filters are open beside this', 1800);
    if (FM.fxBrowser.fltTop) FM.fxBrowser.fltTop(_pressBy === 'mouse' || _pressBy === 'key');
    return true;
  };
  let _fltStrength = 1;
  let _fltQuery = '';
  const CATEGORIES = [
    { key: 'color', label: 'Colouring & Media', icon: 'M12 3a9 9 0 1 0 9 9c0-1.1-.9-2-2-2h-1.5a2 2 0 0 1 0-4H19a2 2 0 0 0 2-2c0-2-4-3-9-3z' },
    { key: 'border', label: 'Outline & Shadows', icon: 'M4 4h12v12H4zM9 20h11V9' },
    { key: 'followers', label: 'Followers', icon: 'M9.2 3.2h5.6v5.6H9.2zM12 8.8v3.4M5.4 15.4v-3.2h13.2v3.2M2.6 15.4h5.6V21H2.6zM15.8 15.4h5.6V21h-5.6z' },
    { key: 'blend', label: 'Mixing', icon: 'M9 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12' },
    { key: 'transform', label: 'Position / Scale', icon: 'M12 2v20M2 12h20M8 5l4-3 4 3M8 19l4 3 4-3M5 8l-3 4 3 4M19 8l3 4-3 4' },
    { key: 'speed', label: 'Speed', icon: 'M4.2 16.8a8 8 0 1 1 15.6 0M12 12l4-2.5' },
    { key: 'volume', label: 'Volume', icon: 'M11 5 6 9H3v6h3l5 4zM16 8.5a4 4 0 0 1 0 7M19.5 6a8 8 0 0 1 0 12' },
    { key: 'element', label: 'Element Properties', icon: 'M4 9h7v7H4zM15 6a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M16 14l4 6h-8z' },
    { key: 'editgroup', label: 'Edit Group', icon: 'M4 4h7v7H4zM13 13h7v7h-7zM13 7.5h3.5a1 1 0 0 1 1 1V12M11 16.5H7.5a1 1 0 0 1-1-1V12' },
    { key: 'captions', label: 'Captions', icon: 'M3 5h18v14H3zM6.5 10.5h4M13.5 10.5h4M6.5 14h7' },
    { key: 'presets', label: 'Presets', icon: 'M6.6 3.2h10.8a1.2 1.2 0 0 1 1.2 1.2v16.4a.6.6 0 0 1-.95.49L12 16.6l-5.65 4.69A.6.6 0 0 1 5.4 20.8V4.4a1.2 1.2 0 0 1 1.2-1.2z' },
    { key: 'effects', label: 'Effects', icon: 'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19' },
    { key: 'beat', label: 'Beat', icon: 'M8.4 3h7.2L19 21H5zM12 16.5L18.5 6M6.3 14h11.4' },
    { key: 'moves', label: 'Moves', icon: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h7A2.5 2.5 0 0 1 15 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 3 16.5zM15 10.6l6-3.4v9.6l-6-3.4' },
    { key: 'cameraopts', label: 'Lens', icon: 'M20.5 4.6 4 12l16.5 7.4M12.7 8.1a9.6 9.6 0 0 1 0 7.8' },
  ];
  function filterShortcut() {
    const fb = el('button', 'fx-add-btn insp-filter-shortcut', '✦ Filters →');
    if (frameLook()) { fb.classList.add('flt-look'); fb.innerHTML = FRAME_ICO.filter + '<span>Filters</span>' + FRAME_ICO.chev; }
    fb.title = 'Ready-made looks: Cinematic, Retro, Glow, Stylised';
    fb.addEventListener('click', () => FM.inspector.openCategory('filters'));
    return fb;
  }
  function elementLabel(layer) {
    if (layer.type === 'text' || layer.type === 'caption') return 'Customise Text';
    if (FM.isPointShape && FM.isPointShape(layer)) return 'Customise Points';
    return 'Customise Shape';
  }

  const FONTS = ['Inter, sans-serif', 'Helvetica, Arial, sans-serif', 'Georgia, serif', 'Times New Roman, serif', 'Courier New, monospace', 'Impact, sans-serif', 'Verdana, sans-serif', 'Trebuchet MS, sans-serif', 'Palatino, serif', 'Comic Sans MS, cursive'];
  FM.TEXT_FONTS = FONTS;
  const FX_CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  function icoMulti(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }
  function lg(id, x1, y1, x2, y2, stops) {
    return '<defs><linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" gradientUnits="userSpaceOnUse">' +
      stops.map(function (st) { return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '"/>'; }).join('') +
      '</linearGradient></defs>';
  }
  const ICO_SPEED = lg('fm-ci-spd', 3.6, 18.4, 20.4, 9, [
      ['0', '#5BE7B8'], ['.45', '#FFD166'], ['1', '#FF8A3D']]) +
    '<path d="M3.6 18.4a8.4 8.4 0 0 1 16.8 0" stroke="url(#fm-ci-spd)" stroke-width="2.6"/>' +
    '<path d="M15.9 9.6a8.4 8.4 0 0 1 4.5 8.8" stroke="#FF2D2D" stroke-width="2.6"/>' +
    '<path d="M6.6 12.6l1.3 1.2M12 9.9v1.8M17.4 12.6l-1.3 1.2" stroke="#cfe6f2" stroke-width="1.4" opacity=".75"/>' +
    '<path d="M12 18.4 17.1 13.3" stroke="#FF2D2D" stroke-width="2.4"/>' +
    '<circle cx="12" cy="18.4" r="2" fill="#FF2D2D"/>';
  const ICO_BLEND =
    '<circle cx="9.2" cy="12" r="5.6" fill="#3FA9FF" fill-opacity=".92"/>' +
    '<circle cx="14.8" cy="12" r="5.6" fill="#FF4FA3" fill-opacity=".92" style="mix-blend-mode:screen"/>';
  const ICO_EFFECTS = lg('fm-ci-fx', 3, 21, 21, 3, [
      ['0', '#FF4FA3'], ['.25', '#FF8A3D'], ['.5', '#FFE14D'], ['.75', '#49E39B'], ['1', '#4FC3FF']]) +
    '<path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19" ' +
      'stroke="url(#fm-ci-fx)" stroke-width="2.1"/>';
  const ICO_COLOR = lg('fm-ci-col', 6, 4, 19, 20, [
      ['0', '#9B5CFF'], ['.5', '#E255D8'], ['1', '#FF6FB5']]) +
    '<path d="M12 3.2c3.4 3.9 5.2 6.6 5.2 8.9a5.2 5.2 0 0 1-10.4 0c0-2.3 1.8-5 5.2-8.9z" fill="url(#fm-ci-col)"/>' +
    '<path d="M5 20.3h14" stroke="url(#fm-ci-col)" stroke-width="2.4"/>';

  const ICO_BORDER = lg('fm-ci-bor', 4, 4, 20, 20, [
      ['0', '#6FE3FF'], ['.55', '#4F9DFF'], ['1', '#7C6BFF']]) +
    '<rect x="8.4" y="8.4" width="11.4" height="11.4" rx="2.4" fill="#3a6b8f" fill-opacity=".55"/>' +
    '<rect x="4.6" y="4.6" width="11.4" height="11.4" rx="2.4" stroke="url(#fm-ci-bor)" stroke-width="2"/>';

  const ICO_TRANSFORM = lg('fm-ci-tr', 3, 21, 21, 3, [
      ['0', '#3FE0C8'], ['.5', '#4FA8FF'], ['1', '#A96BFF']]) +
    '<path d="M12 2.8v18.4M2.8 12h18.4M8.6 6.2 12 2.8l3.4 3.4M8.6 17.8 12 21.2l3.4-3.4' +
      'M6.2 8.6 2.8 12l3.4 3.4M17.8 8.6 21.2 12l-3.4 3.4" stroke="url(#fm-ci-tr)" stroke-width="2"/>';
  const VOL_GRAD = lg('fm-ci-vol', 4, 18, 21, 6, [
      ['0', '#49E39B'], ['.55', '#3FD8D8'], ['1', '#4FC3FF']]);
  const VOL_BODY = '<path d="M11 5 6 9H3v6h3l5 4z" fill="url(#fm-ci-vol)"/>';
  const ICO_VOLUME = VOL_GRAD + VOL_BODY +
    '<path d="M14.6 9.4a3.6 3.6 0 0 1 0 5.2M17.2 6.8a7.2 7.2 0 0 1 0 10.4" stroke="url(#fm-ci-vol)" stroke-width="2"/>';
  const ICO_VOLUME_OFF = VOL_GRAD + VOL_BODY +
    '<path d="M14.4 12h6" stroke="#6f8592" stroke-width="2.1"/>';
  const EL_GRAD = lg('fm-ci-el', 4, 20, 20, 4, [
      ['0', '#8CE86B'], ['.55', '#3FD8B0'], ['1', '#4FC3FF']]);
  const ICO_SHAPE = EL_GRAD +
    '<path d="M12 3.6 20.4 12 12 20.4 3.6 12z" stroke="url(#fm-ci-el)" stroke-width="2"/>';
  const ICO_POINTS = EL_GRAD +
    '<path d="M12 3.6 20.4 12 12 20.4 3.6 12z" stroke="url(#fm-ci-el)" stroke-width="1.7" opacity=".75"/>' +
    '<rect x="10" y="1.6" width="4" height="4" rx="1" fill="url(#fm-ci-el)"/>' +
    '<rect x="18.4" y="10" width="4" height="4" rx="1" fill="url(#fm-ci-el)"/>' +
    '<rect x="10" y="18.4" width="4" height="4" rx="1" fill="url(#fm-ci-el)"/>' +
    '<rect x="1.6" y="10" width="4" height="4" rx="1" fill="url(#fm-ci-el)"/>';
  const ICO_TEXT = EL_GRAD +
    '<path d="M4.4 7.2V5h15.2v2.2" stroke="url(#fm-ci-el)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    '<path d="M12 5v14" stroke="url(#fm-ci-el)" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M8.6 19h6.8" stroke="url(#fm-ci-el)" stroke-width="2" stroke-linecap="round"/>';

  const ICO_PRESETS = lg('fm-ci-pre', 4, 20, 20, 4, [
      ['0', '#FFB03A'], ['.55', '#FFD84D'], ['1', '#FFF0A6']]) +
    '<path d="M6.6 3.2h10.8a1.2 1.2 0 0 1 1.2 1.2v16.4a.6.6 0 0 1-.95.49L12 16.6l-5.65 4.69A.6.6 0 0 1 5.4 20.8V4.4a1.2 1.2 0 0 1 1.2-1.2z" fill="url(#fm-ci-pre)"/>';
  const ICO_BEAT = lg('fm-ci-beat', 2, 12, 22, 12, [['0', '#4FC3FF'], ['.5', '#A96BFF'], ['1', '#FF4FA3']]) +
    '<path d="M2.6 10.3v3.4M6.4 7.7v8.6M10.1 9.5v5M17.6 8.5v7M21.4 10.3v3.4" stroke="url(#fm-ci-beat)" stroke-width="2.2"/><path d="M13.9 2.7v18.6" stroke="#FF4B54" stroke-width="2.2"/>';
  const CAT_HUES = {
    color:     ['#9B5CFF', '#E255D8', '#FF6FB5'],
    border:    ['#6FE3FF', '#4F9DFF', '#7C6BFF'],
    blend:     ['#3FA9FF', '#A05FD0', '#FF4FA3'],
    transform: ['#3FE0C8', '#4FA8FF', '#A96BFF'],
    speed:     ['#5BE7B8', '#FF3B30', '#C2261F'],
    volume:    ['#49E39B', '#3FD8D8', '#4FC3FF'],
    element:   ['#8CE86B', '#3FD8B0', '#4FC3FF'],
    presets:   ['#FFB03A', '#FFD84D', '#FFF0A6'],
    effects:   ['#FF4FA3', '#FFE14D', '#4FC3FF'],
    captions:  ['#7CC6FF', '#4F9DFF', '#9B8CFF'],
    editgroup: ['#8CE86B', '#3FD8B0', '#4FC3FF'],
    cameraopts:['#6FE3FF', '#4F9DFF', '#7C6BFF'],
    moves:     ['#6FE3FF', '#4F9DFF', '#7C6BFF'],
    beat:      ['#4FC3FF', '#A96BFF', '#FF4FA3'],
  };
  Object.setPrototypeOf(CAT_HUES, null);

  function catIco(key, layer) {
    if (key === 'color') return ICO_COLOR;
    if (key === 'border') return ICO_BORDER;
    if (key === 'blend') return ICO_BLEND;
    if (key === 'transform') return ICO_TRANSFORM;
    if (key === 'speed') return ICO_SPEED;
    if (key === 'presets') return ICO_PRESETS;
    if (key === 'effects') return ICO_EFFECTS;
    if (key === 'beat') return ICO_BEAT;
    if (key === 'volume') {
      const canHaveAudio = !!layer && layer.type === 'video';
      const silent = !canHaveAudio || layer.muted === true ||
        (layer.volume != null && typeof layer.volume === 'number' && layer.volume <= 0);
      return silent ? ICO_VOLUME_OFF : ICO_VOLUME;
    }
    if (key === 'element') {
      if (layer && (layer.type === 'text' || layer.type === 'caption')) return ICO_TEXT;
      return (layer && FM.isPointShape && FM.isPointShape(layer)) ? ICO_POINTS : ICO_SHAPE;
    }
    if (key === 'text') return ICO_TEXT;
    return null;
  }
  FM._catIco = catIco;
  function eyeButton(off, what) {
    const eye = el('button', 'fx-icon-btn fx-eye' + (off ? ' off' : ''));
    eye.title = off ? (what + ' off, enable') : (what + ' on, disable');
    eye.innerHTML = off
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.16 3.19M6.6 6.6A18 18 0 0 0 1 12s4 8 11 8a9 9 0 0 0 5.4-1.6"/><line x1="2" y1="2" x2="22" y2="22"/></svg>'
      : svgIcon('M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6');
    return eye;
  }
  function svgIcon(path) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  }
  function maskableLayer(layer) { return ['shape', 'text', 'image', 'video', 'adjustment'].indexOf(layer.type) >= 0; }
  function clonePts(pts) { return (Array.isArray(pts) ? pts : []).map(p => Array.isArray(p) ? p.slice() : p); }
  function makeMaskFallback() {
    const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return { id: id, enabled: true, mode: 'add', feather: 0, opacity: 1, invert: false, closed: true, path: [] };
  }
  function toggleMaskPathKf(mask, t) {
    const p = mask.path;
    if (!FM.isAnimated(p)) {
      const pts = FM.evalMaskPath ? FM.evalMaskPath(mask, t) : (Array.isArray(p) ? p : []);
      mask.path = { kf: [{ t: t, v: clonePts(pts), e: 'linear' }] };
      return;
    }
    const hit = p.kf.find(k => Math.abs(k.t - t) < FM._halfFrame());
    if (hit) { p.kf = p.kf.filter(k => k !== hit); if (!p.kf.length) mask.path = clonePts(hit.v); return; }
    const pts = FM.evalMaskPath ? FM.evalMaskPath(mask, t) : clonePts(p.kf[0] && p.kf[0].v);
    p.kf.push({ t: t, v: clonePts(pts), e: 'linear' }); p.kf.sort((a, b) => a.t - b.t);
  }
  function afterMasks(layer) {
    if (FM.reconcileMaskMarkers) FM.reconcileMaskMarkers(layer);
    if (layer.masks && !layer.masks.length) delete layer.masks;
    commitH(); FM.requestRender(); FM.inspector.refresh(); if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
  }
  const MASK_STACK = { list: l => (Array.isArray(l.masks) ? l.masks : []), after: afterMasks };
  const _merged = new WeakMap();
  const isMaskObj = x => !!(x && (Array.isArray(x.path) || (x.path && Array.isArray(x.path.kf))));
  function markedIdsOf(layer) { const ids = new Set(); (layer.effects || []).forEach(e => { if (e && e.type === 'penmask' && typeof e.maskId === 'string') ids.add(e.maskId); }); return ids; }
  function unmarkedMasksOf(layer) { const ids = markedIdsOf(layer); return (Array.isArray(layer.masks) ? layer.masks : []).filter(x => x && !ids.has(x.id)); }
  function realFx(layer) { return ((layer && layer.effects) || []).filter(e => e && e.type !== 'penmask'); }
  function foldRows(layer) { [layer.effects, layer.masks].forEach(l => { if (Array.isArray(l)) l.forEach(e => { if (e) e._expanded = false; }); }); }
  FM.foldFxRows = foldRows;
  const _mergedWas = new WeakMap(), rowsNow = layer => (layer.effects || []).slice().concat(unmarkedMasksOf(layer));
  function mergedList(layer) {
    let m = _merged.get(layer);
    if (!m) { m = rowsNow(layer); _merged.set(layer, m); _mergedWas.set(layer, m.slice()); }
    return m;
  }
  function mergedNow(layer) {
    const m = mergedList(layer), was = _mergedWas.get(layer) || [], now = rowsNow(layer), key = x => (x && (x.uid || (isMaskObj(x) && x.id))) || null, same = (a, b) => a === b || (!!key(a) && key(a) === key(b));
    const out = m.map(x => (was.indexOf(x) < 0 || now.indexOf(x) >= 0 ? x : now.find(n => same(n, x)) || null)).filter(Boolean);
    now.forEach((n, i) => { if (was.some(w => same(w, n))) return; let at = 0; for (let k = i - 1; k >= 0 && !at; k--) at = out.indexOf(now[k]) + 1; out.splice(at, 0, n); });
    return out;
  }
  function reconcileMarkers(layer) {
    if (!Array.isArray(layer.effects)) return;
    const have = new Set((Array.isArray(layer.masks) ? layer.masks : []).filter(Boolean).map(x => x.id)), seen = new Set();
    layer.effects = layer.effects.filter(e => { if (!e || e.type !== 'penmask') return true; if (!have.has(e.maskId) || seen.has(e.maskId)) return false; seen.add(e.maskId); return true; });
  }
  FM.reconcileMaskMarkers = reconcileMarkers;
  function applyMerged(layer) {
    const m = mergedNow(layer); _merged.delete(layer);
    let lastFx = -1; m.forEach((x, i) => { if (!isMaskObj(x)) lastFx = i; });
    const effects = [];
    m.forEach((x, i) => {
      if (!isMaskObj(x)) effects.push(x);
      else if (i < lastFx && layer.type !== 'adjustment') effects.push({ type: 'penmask', maskId: x.id });
    });
    const keep = new Set(m.filter(isMaskObj).map(x => x.id).concat(effects.filter(e => e && e.type === 'penmask').map(e => e.maskId)));
    if (Array.isArray(layer.masks)) layer.masks = layer.masks.filter(x => x && keep.has(x.id));
    layer.effects = effects;
    reconcileMarkers(layer);
    if (layer.masks && !layer.masks.length) delete layer.masks;
    afterFx();
  }
  function mergedStack(layer) { return { list: () => mergedList(layer), after: () => applyMerged(layer), now: () => rowsNow(layer), fresh: () => { _merged.delete(layer); return mergedList(layer); } }; }
  function maskRows(layer, which, stack, rowCount) {
    const rows = [];
    const masks = Array.isArray(layer.masks) ? layer.masks : [];
    const show = Array.isArray(which) ? which : masks;
    const st = stack || MASK_STACK, merged = stack ? mergedList(layer) : null;
    show.forEach((mask) => {
      const idx = masks.indexOf(mask);
      const expanded = !!mask._expanded;
      const item = el('div', 'fx-row mask-item' + (mask.enabled === false ? ' fx-off mask-off' : '') + (expanded ? ' fx-open' : ''));
      item._of = mask;
      const head = el('div', 'fx-head mask-item-head');
      const disc = el('button', 'fx-disc'); disc.innerHTML = FX_CHEVRON;
      disc.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      disc.title = expanded ? 'Close this mask' : 'Open this mask\u2019s controls';
      const toggleMask = () => {
        if (_justReordered()) return;
        if (item._g && item._g.moved) { item._g.moved = false; return; }
        foldRows(layer);
        mask._expanded = !expanded;
        kfNavSync();
        heldRow(head, mask);
      };
      head.addEventListener('click', (e) => { if (e.target.closest('.fx-icon-btn')) return; toggleMask(); });
      if ((rowCount != null ? rowCount : masks.length) > 1) head.appendChild(emIco(el('span', 'fx-grip', '\u283f'), 'grip'));
      const eye = eyeButton(mask.enabled === false, 'Mask');
      eye.addEventListener('click', () => { mask.enabled = mask.enabled === false; afterMasks(layer); });
      head.appendChild(disc);
      head.appendChild(el('span', 'mask-name', 'Mask ' + (idx + 1)));
      head.appendChild(el('span', 'fx-spacer'));
      head.appendChild(eye);
      const anim = FM.isAnimated(mask.path);
      const here = anim && FM.hasKeyframeAt(mask.path, FM.time);
      const kf = el('button', 'kf-btn' + (anim ? ' active' : '') + (here ? ' here' : ''), '◆');
      keyframeName(kf, 'Mask path', () => mask.path);
      kf.title = anim ? kf.getAttribute('aria-label') : 'Animate the mask path: adds a keyframe at the playhead';
      kf.addEventListener('click', () => { toggleMaskPathKf(mask, FM.time); afterMasks(layer); });
      head.appendChild(kf);
      const del = el('button', 'fx-icon-btn fx-del'); del.title = 'Delete mask';
      del.innerHTML = svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13');
      del.addEventListener('click', () => { const l = Array.isArray(layer.masks) ? layer.masks : [], i = l.findIndex(x => x && (x === mask || (mask.id && x.id === mask.id))); if (i >= 0) l.splice(i, 1); afterMasks(layer); });
      head.appendChild(del);
      const delBg = el('div', 'fx-del-bg');
      delBg.innerHTML = '<span class="fx-del-ico">' + svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6') + '</span>';
      const wrap = el('div', 'fx-swipe-wrap');
      wrap.appendChild(head);
      item.appendChild(delBg);
      item.appendChild(wrap);
      item._wrap = wrap; item._delBg = delBg;
      if (expanded) {
        const bodyEl = el('div', 'mask-body');
        wrap.appendChild(bodyEl);
        bodyEl.appendChild(segRow('Mode', [['add', 'Add'], ['subtract', 'Subtract'], ['intersect', 'Intersect']], () => mask.mode || 'add', v => { mask.mode = v; }));
        bodyEl.appendChild(rangeRow('Feather', () => mask.feather || 0, v => { mask.feather = Math.max(0, v); }, 0, 200, 1));
        bodyEl.appendChild(rangeRow('Opacity', () => Math.round((mask.opacity != null ? mask.opacity : 1) * 100), v => { mask.opacity = Math.max(0, Math.min(1, v / 100)); }, 0, 100, 1));
        bodyEl.appendChild(checkRow('Invert', !!mask.invert, v => { mask.invert = v; FM.requestRender(); }));
        const edit = el('button', 'mask-edit-btn', 'Edit path');
        edit.addEventListener('click', () => { leaveFxBrowser(); if (FM.maskTool && FM.maskTool.open) FM.maskTool.open(layer.id, mask.id); else if (FM.toast) FM.toast('Mask editor unavailable'); });
        bodyEl.appendChild(edit);
      }
      const entry = merged ? (merged.indexOf(mask) >= 0 ? mask : (merged.find(e => e && e.type === 'penmask' && e.maskId === mask.id) || mask)) : mask;
      attachFxGestures(item, head, layer, entry, merged ? merged.indexOf(entry) : idx, st);
      rows.push(item);
    });
    return rows;
  }
  const STYLE_CATS = [
    { key: 'color',     label: 'Colouring & Media' },
    { key: 'border',    label: 'Outline & Shadows' },
    { key: 'blend',     label: 'Mixing' },
    { key: 'transform', label: 'Position / Scale' },
    { key: 'text',      label: 'Text', textOnly: true },
    { key: 'speed',     label: 'Speed' },
    { key: 'volume',    label: 'Volume' },
    { key: 'effects',   label: 'Effects' },
  ];
  FM.cropToCanvasRect = function (mw, mh, pw, ph) {
    const MW = (mw > 0) ? mw : 1, MH = (mh > 0) ? mh : 1;
    const ar = (pw > 0 && ph > 0) ? (pw / ph) : (MW / MH);
    let w = MW, h = MW / ar;
    if (h > MH) { h = MH; w = MH * ar; }
    w = Math.min(MW, Math.max(1, w));
    h = Math.min(MH, Math.max(1, h));
    return { x: (MW - w) / 2, y: (MH - h) / 2, w: w, h: h };
  };

  FM._styleCats = STYLE_CATS;
  const playsFootage = l => !!l && (l.type === 'video' || !!(FM.media.get(l.id) || {}).anim);
  const movesItself = l => FM.animatedProps(l).some(p => p !== l.speed) || !!FM.textHasAnim(l) || (Array.isArray(l.behaviors) && l.behaviors.some(b => b && b.enabled !== false));
  function retimeTo(layer, speed) {
    if (!layer || FM.isAnimated(speed)) return false;
    if (FM.editor && FM.editor.isSimple && FM.editor.isSimple()) return false;
    const sp = +speed;
    if (!(sp > 0) || !isFinite(sp)) return false;
    const film = layer.type === 'video', ramp = FM.isAnimated(layer.speed);
    if (!film && ramp) return false;
    if (!ramp && Math.abs(FM.speedAt(layer, layer.start) - sp) < 1e-9) return true;
    if (film) FM.resetClipSpeed(layer);
    if (!film || Math.abs(sp - 1) > 1e-9) FM.setClipSpeed(layer, sp);
    if (FM.seekVideosToTime) FM.seekVideosToTime();
    return true;
  }

  FM.retimeTo = retimeTo;
  function isItsFill(l) { return l.type === 'shape' || l.type === 'text'; }
  function noFillToGive(src, target) { return isItsFill(target) && !isItsFill(src) && FM.fillModeOf(src) === 'none'; }
  function asNew(fresh, live) {
    if (fresh.type === 'shape') {
      const P = FM.scene.project, d = Math.round(Math.min(P.width, P.height) / 3), tile = FM.addMenu && FM.addMenu.shapeTile ? FM.addMenu.shapeTile(live) : null, came = tile || {};
      const asp = came.aspect || (!tile && live.shape === 'rect' && live.shapeW === live.shapeH ? null : (FM.SHAPE_ASPECT || {})[live.shape]) || [1, 1];
      fresh.shapeW = Math.round(d * asp[0]); fresh.shapeH = Math.round(d * asp[1]);
      if (live.shape === 'polygon') fresh.sides = (came.extra && came.extra.sides) || (tile ? fresh.sides : live.sides);
      if (live.shp) fresh.shp = {};
    }
    if (fresh.type !== 'text') return fresh;
    const cap = Array.isArray(live.captions);
    fresh.fontSize = cap ? Math.round(((FM.scene.project || {}).height || 1920) / 22) : FM.defaultTextSize ? FM.defaultTextSize() : fresh.fontSize;
    if (cap) fresh.captionBg = true;
    return fresh;
  }
  function offWith(l, group) {
    if (group === 'transform') { if (l.flipH) l.flipH = false; if (l.flipV) l.flipV = false; delete l.behaviors; if (l.wiggle && l.wiggle.enabled) l.wiggle.enabled = false; }
    if (group === 'speed') { const back = l.reversed && FM.fullEditor(); if (back) l.reversed = false; if (FM.maybeClearCache) FM.maybeClearCache(l); if (back && FM.seekVideosToTime) FM.seekVideosToTime(); }
    if (group === 'effects') { if (l.audioFx && l.audioFx.length) l.audioFx = []; delete l.masks; reconcileMarkers(l); }
    if ((group === 'speed' || group === 'effects') && FM.reconcileAudio) FM.reconcileAudio();
  }
  FM.cardOff = offWith;
  function applyStyle(target, src, cats) {
    let no = '';
    const retimed = !!(cats.speed && 'speed' in src && retimeTo(target, src.speed));
    const dt = (typeof src.start === 'number' && typeof target.start === 'number') ? (target.start - src.start) : 0;
    const shiftKfs = (v) => { if (v && typeof v === 'object') { if (Array.isArray(v.kf)) v.kf.forEach(k => { k.t += dt; }); Object.keys(v).forEach(k => shiftKfs(v[k])); } return v; };
    const clone = v => (v == null ? v : (dt ? shiftKfs(JSON.parse(JSON.stringify(v))) : JSON.parse(JSON.stringify(v))));
    const take = k => { if (src[k] != null) target[k] = clone(src[k]); else delete target[k]; };
    if (cats.color) {
      if (src[fillColorKey(src)] != null) target[fillColorKey(target)] = clone(src[fillColorKey(src)]);
      const same = isItsFill(src) === isItsFill(target);
      ['fillMode', 'fillOpacity', 'fillImage', 'fillImgX', 'fillImgY', 'fillGradient', 'colorGrade'].forEach(k => { if (same || k in src) take(k); });
    }
    if (cats.border) { target.stroke = clone(src.stroke); target.shadow = clone(src.shadow); target.trimPath = clone(src.trimPath); target.repeater = clone(src.repeater); }
    if (cats.blend) {
      if (overNothing(target, src.blendMode)) no = FM.CLIP_NOTHING_BELOW; else target.blendMode = src.blendMode || 'normal';
      if (src.transform && 'opacity' in src.transform) target.transform.opacity = clone(src.transform.opacity);
    }
    if (cats.transform && src.transform) {
      const tr = target.transform, t = clone(src.transform);
      t.opacity = tr.opacity;
      target.transform = t;
    }
    if (cats.text && target.type === 'text' && src.type === 'text') {
      ['fontFamily', 'fontSize', 'bold', 'italic', 'underline', 'caps', 'align', 'letterSpacing', 'lineHeight', 'textCurve', 'curveLines', 'captionBg', 'box', 'textAnim'].forEach(take);
      if (src.color != null) target.color = clone(src.color);
    }
    if (cats.shape && target.type === 'shape' && src.type === 'shape') ['shapeW', 'shapeH', 'cornerRadius', 'sides', 'shp', 'soft', 'turns'].forEach(take);
    if (cats.shape && isOpenStroke(target) && target.stroke && src.stroke) target.stroke.width = clone(src.stroke.width);
    if (cats.speed) {
      if ('speed' in src && !retimed) target.speed = clone(src.speed);
      if ('frameBlend' in src) target.frameBlend = src.frameBlend;
    }
    if (cats.volume) {
      if ('volume' in src) target.volume = clone(src.volume);
      take('muted');
      if ('fadeIn' in src) { target.fadeIn = src.fadeIn; if ('fadeInLead' in src) target.fadeInLead = src.fadeInLead; else delete target.fadeInLead; }
      if ('fadeOut' in src) { target.fadeOut = src.fadeOut; if ('fadeOutTail' in src) target.fadeOutTail = src.fadeOutTail; else delete target.fadeOutTail; }
    }
    if (cats.effects) {
      const fx = clone(realFx(src)), marks = (target.effects || []).filter(e => e && e.type === 'penmask');
      FM.spine.hisFx(fx, target);
      fx.forEach(e => { delete e._expanded; });
      target.effects = (FM.fxRegistry && FM.fxRegistry.fitToLayer) ? fx.map(f => FM.fxRegistry.fitToLayer(f, target)).filter(Boolean) : fx;
      const cuts = marks.filter(e => (target.masks || []).some(m => m && m.id === e.maskId && m.own === 1)); if (marks.length) target.effects = cuts.concat(target.effects, marks.filter(e => cuts.indexOf(e) < 0));
    }
    return no;
  }
  FM.withoutLook = function (l) {
    const fresh = FM.makeLayer(l.type), shown = l.transform.opacity; Object.assign(fresh.transform, FM.newPlace(l));
    applyStyle(l, fresh, { color: true, border: true, blend: true, transform: true }); offWith(l, 'transform');
    l.transform.opacity = shown; l.effects = []; delete l.masks; delete l.crop;
  };
  const stands = l => !playsFootage(l) && !movesItself(l);
  function styleBlockedReason(cat, src, target) {
    const has = k => src && src[k] != null, card = l => catsForBase(l).some(c => c.key === cat.key);
    if (['color', 'border', 'blend', 'transform', 'effects'].indexOf(cat.key) >= 0) {
      const lacks = l => !l ? '' : (FM.soundOnly && FM.soundOnly(l)) || !card(l) ? 'has no picture' : '';
      const t = lacks(target), s = t ? '' : lacks(src);
      if (t || s) return (t ? 'This layer ' : 'The copied layer ') + (t || s);
    }
    switch (cat.key) {
      case 'text':
        if (src.type !== 'text') return 'The copied layer is not a text layer';
        if (target.type !== 'text') return 'This layer is not a text layer';
        return null;
      case 'color':
        if (!(has('color') || has('fill') || 'fillMode' in src || src.fillImage || src.fillGradient || src.colorGrade) || noFillToGive(src, target)) return 'The copied layer has no colouring';
        return null;
      case 'border':
        if (!(src.stroke || src.shadow || src.trimPath || src.repeater)) return 'The copied layer has no outline or shadow';
        return null;
      case 'blend': {
        const op = l => { const v = l.transform && l.transform.opacity; return JSON.stringify(v == null ? 1 : v); };
        return overNothing(target, src.blendMode) && op(src) === op(target) ? 'Nothing below this layer to clip' : null;
      }
      case 'transform':
        if (!src.transform) return 'The copied layer has no position or scale';
        return null;
      case 'speed':
        if (!('speed' in src || 'frameBlend' in src) || !card(src)) return 'The copied layer has no speed setting';
        if (!card(target)) return 'This layer has no speed setting';
        if (stands(target) && !(FM.newLook && FM.newLook.on && FM.newLook.on())) return 'Nothing here moves or plays';
        if (!playsFootage(target) && FM.isAnimated(src.speed)) return 'Only a clip or a GIF can take this speed';
        return null;
      case 'volume': {
        const aud = l => (FM.hasAudioTrack ? FM.hasAudioTrack(l) : (!!l && l.type === 'video'));
        if (aud(src) === false) return 'The copied layer has no sound';
        if (aud(target) === false) return 'This layer has no sound';
        return null;
      }
      case 'effects': {
        const fx = realFx(src);
        if (!fx.length) return 'The copied layer has no effects';
        if (FM.fxRegistry && FM.fxRegistry.fitToLayer && !fx.some(f => FM.fxRegistry.fitToLayer(f, target))) {
          return 'The copied effects do not fit this layer';
        }
        return null;
      }
      default: return null;
    }
  }
  FM._styleBlockedReason = styleBlockedReason;
  function pasteLookList(target, src) {
    const overlay = el('div', 'ps-overlay ps2-overlay');
    const card = el('div', 'ps2');
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Paste look');
    card.appendChild(el('div', 'ps2-grab'));
    if (FM.sheetPull) FM.sheetPull(card, { close: () => close() });
    const head = el('div', 'ps2-head'), words = el('div', 'ps2-words'), sub = el('div', 'ps2-sub');
    words.appendChild(el('div', 'ps2-title', 'Paste look'));
    sub.append('From ', el('b', null, src.name || 'the copied layer'), ' onto ', el('b', null, target.name || 'this layer'));
    words.appendChild(sub);
    const all = el('button', 'ps2-all', 'All'); all.type = 'button';
    head.append(words, all);
    card.appendChild(head);
    const list = el('div', 'ps2-list'), nope = el('div', 'ps2-list ps2-nope');
    const sel = {}, rows = [];
    STYLE_CATS.forEach(c => {
      const reason = styleBlockedReason(c, src, target);
      const ico = '<span class="ps2-ico">' + icoMulti(catIco(c.key, target) || '<circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2"/>') + '</span>';
      const wants = !(c.key === 'speed' && stands(target));
      sel[c.key] = !reason && wants;
      if (reason) {
        const r = el('div', 'ps2-row dis');
        r.setAttribute('role', 'checkbox'); r.setAttribute('aria-checked', 'false'); r.setAttribute('aria-disabled', 'true');
        r.innerHTML = ico;
        const lb = el('span', 'ps2-lb', c.label);
        lb.appendChild(el('span', 'ps2-why', reason));
        r.append(lb, el('span', 'ps2-dash'));
        nope.appendChild(r);
        return;
      }
      const r = el('button', 'ps2-row on'); r.type = 'button';
      r.setAttribute('role', 'checkbox'); r.setAttribute('aria-checked', 'true');
      r.innerHTML = ico;
      r.append(el('span', 'ps2-lb', c.label), el('span', 'ps2-cb'));
      r.addEventListener('click', () => { sel[c.key] = !sel[c.key]; tick(r, sel[c.key]); counted(); });
      if (!wants) tick(r, false);
      rows.push({ key: c.key, row: r });
      list.appendChild(r);
    });
    function tick(r, on) { r.classList.toggle('on', on); r.setAttribute('aria-checked', String(on)); }
    if (rows.length) card.appendChild(list);
    else card.appendChild(el('div', 'ps2-none', 'Nothing here to paste'));
    if (nope.children.length) {
      const sec = el('div', 'ps2-sec');
      sec.textContent = 'Can’t paste onto ' + (target.name || 'this layer');
      card.append(sec, nope);
    }
    const foot = el('div', 'ps2-foot');
    const cancel = el('button', 'ps2-cancel', 'Cancel'), paste = el('button', 'ps2-paste'), n = el('span', 'ps2-n');
    cancel.type = 'button'; paste.type = 'button';
    paste.append('Paste ', n);
    function counted() {
      const k = rows.filter(x => sel[x.key]).length;
      n.textContent = String(k);
      all.textContent = rows.length && k === rows.length ? 'None' : 'All';
    }
    all.addEventListener('click', () => { const on = !rows.every(x => sel[x.key]); rows.forEach(x => { sel[x.key] = on; tick(x.row, on); }); counted(); });
    if (!rows.length) all.disabled = true;
    counted();
    const close = () => overlay.remove();
    cancel.addEventListener('click', close);
    paste.addEventListener('click', () => {
      const lay = FM.layerById(FM.scene, target.id) || target;
      const chosen = Object.keys(sel).filter(k => sel[k]);
      if (!chosen.length) { close(); if (FM.toast) FM.toast('Nothing was ticked, so nothing was pasted'); return; }
      const no = applyStyle(lay, src, sel);
      close();
      FM.requestRender(); FM.inspector.refresh(); if (FM.timeline) FM.timeline.rebuild(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast(no || (chosen.length === 1 ? ('Pasted ' + (STYLE_CATS.find(c => c.key === chosen[0]) || {}).label) : ('Pasted ' + chosen.length + ' style settings')));
    });
    foot.append(cancel, paste);
    card.appendChild(foot);
    overlay.appendChild(card);
    overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
  }
  FM.openPasteStyle = function (target) {
    document.querySelectorAll('.ps-overlay').forEach(o => o.remove());
    target = target || FM.selectedLayer(FM.scene);
    const src = (FM.clipboard && FM.clipboard[0] && FM.clipboard[0].snapshot) || null;
    if (!target) { if (FM.toast) FM.toast('Select a layer to paste onto'); return; }
    if (FM.lockedNo && FM.lockedNo(target)) return;
    if (!src) { if (FM.toast) FM.toast('Copy a layer first, then Paste look'); return; }
    if (FM.newLook && FM.newLook.on && FM.newLook.on()) { pasteLookList(target, src); return; }
    const overlay = el('div', 'ps-overlay');
    const card = el('div', 'ps-card');
    card.appendChild(el('div', 'ps-title', 'Paste look'));
    const grid = el('div', 'ps-grid');
    const sel = {};
    let live = 0;
    STYLE_CATS.forEach(c => {
      const reason = styleBlockedReason(c, src, target);
      const disabled = !!reason;
      sel[c.key] = !disabled;
      if (!disabled) live++;
      const b = el('button', 'ps-cat' + (disabled ? ' dis' : ' on'));
      b.title = disabled ? (c.label + ': ' + reason) : c.label;
      b.disabled = disabled;
      b.innerHTML = icoMulti(catIco(c.key, target) || '<circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2"/>');
      const cap = el('span', 'ps-cat-cap');
      cap.textContent = c.label;
      b.appendChild(cap);
      if (!disabled) b.addEventListener('click', () => { sel[c.key] = !sel[c.key]; b.classList.toggle('on', sel[c.key]); });
      grid.appendChild(b);
    });
    card.appendChild(grid);
    if (!live) card.appendChild(el('div', 'ps-none', 'Nothing here to paste'));
    const foot = el('div', 'ps-foot');
    const cancel = el('button', 'ps-cancel', 'Cancel');
    const paste = el('button', 'ps-paste', 'Paste');
    const close = () => overlay.remove();
    cancel.addEventListener('click', close);
    paste.addEventListener('click', () => {
      const lay = FM.layerById(FM.scene, target.id) || target;
      const chosen = Object.keys(sel).filter(k => sel[k]);
      if (!chosen.length) { close(); if (FM.toast) FM.toast('Nothing was ticked, so nothing was pasted'); return; }
      const no = applyStyle(lay, src, sel);
      close();
      FM.requestRender(); FM.inspector.refresh(); if (FM.timeline) FM.timeline.rebuild(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast(no || (chosen.length === 1 ? ('Pasted ' + (STYLE_CATS.find(c => c.key === chosen[0]) || {}).label) : ('Pasted ' + chosen.length + ' style settings')));
    });
    foot.append(cancel, paste);
    card.appendChild(foot);
    overlay.appendChild(card);
    overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
  };
  let quickSideSig = null;
  let lastNavSig = null;
  let pageDrawn = '';
  let bandKept = null;
  let triedRests = false;
  let drawnFull = true;
  function pagesRest() {
    if (_fltPicks.length && FM._fxPreview && !triedRests) { triedRests = true; FM._fxPreview = null; if (FM.requestRender) FM.requestRender(); }
    if (FM.fillDrag && FM.fillDrag.isActive()) FM.fillDrag.stop();
  }
  let pendingReveal = null;
  function animateNav(root) {
    const rv = pendingReveal; pendingReveal = null;
    if (!rv) return;
    if (rv.sel) {
      const el0 = root.querySelector(rv.sel);
      if (el0) el0.classList.add('insp-drop-in');
    } else if (rv.sub) {
      const head = [].slice.call(root.querySelectorAll('.bs-sub')).filter(h => h.textContent === rv.sub)[0];
      for (let n = head; n && (n === head || !n.classList.contains('bs-sub')); n = n.nextElementSibling) n.classList.add('insp-drop-in');
    }
  }
  function pageSig(layer) {
    const open = [];
    const part = view === 'effects' ? fxTabFor(layer) + ':' + open.join() : view === 'cameraopts' ? (FM._camTab || '') + (FM._camHelp ? '?' : '') : view === 'border' ? (FM._bsPage || '') : view === 'element' ? ptsTab : '';
    return [layer.id, view, part, root.querySelector('.es-inline') ? 'curve' : ''].join('/');
  }
  function quickEdge() { return FM._fullLook && FM._fullLook() && FM.timeline && FM.timeline.onEdge ? FM.timeline.onEdge() : { move: false, extend: false }; }
  function homeRowSig() {
    const ids = FM.selectionIds ? FM.selectionIds() : [];
    if (ids.length >= 2) {
      const layers = ids.map(id => FM.layerById(FM.scene, id)).filter(Boolean);
      if (!layers.length) return 'multi:0';
      const onAny = layers.some(l => FM.time > l.start + 1e-4 && FM.time < l.start + l.duration - 1e-4);
      const first = Math.min.apply(null, layers.map(l => l.start));
      const e = quickEdge(); if (!onAny && (e.move || e.extend)) return 'multi:' + ids.length + ':edge' + (e.move ? 1 : 0) + (e.extend ? 1 : 0) + ':' + (FM.time >= first ? 'r' : 'l');
      return 'multi:' + ids.length + ':' + (onAny ? 1 : 0) + ':' + (FM.time >= first ? 'r' : 'l');
    }
    const l = FM.selectedLayer(FM.scene);
    if (l && FM.clipPlayheadSide && FM.clipPlayheadSide(l) && quickEdge().move) return l.id + ':' + FM.clipPlayheadSide(l) + ':edge';
    return l ? l.id + ':' + (FM.clipPlayheadSide ? FM.clipPlayheadSide(l) : 0) : null;
  }
  function quickRow(layer) {
    const row = el('div', 'quick-row');
    function qbtn(title, icon, opts, fn) {
      opts = opts || {};
      const b = el('button', 'qr-btn' + (opts.on ? ' on' : '') + (opts.disabled ? ' disabled' : '') + (opts.cls ? ' ' + opts.cls : ''));
      b.title = title;
      b.innerHTML = opts.html
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + opts.html + '</svg>'
        : svgIcon(icon);
      if (opts.disabled) b.disabled = true; else b.addEventListener('click', fn);
      return b;
    }
    const onClip = FM.time > layer.start + 1e-4 && FM.time < layer.start + layer.duration - 1e-4;
    const side = FM.clipPlayheadSide ? FM.clipPlayheadSide(layer) : 0;
    quickSideSig = homeRowSig();
    if (side) {
      const right = side > 0;
      const mv = qbtn(right ? 'Move clip right to the playhead' : 'Move clip left to the playhead', '',
        { html: right
          ? '<path d="M3.5 8.5h8.5v7H3.5z" fill="currentColor" stroke="none"/><path d="M14 10l2 2-2 2M17 10l2 2-2 2"/><path d="M21 4.5v15"/>'
          : '<path d="M12 8.5h8.5v7H12z" fill="currentColor" stroke="none"/><path d="M10 10l-2 2 2 2M7 10l-2 2 2 2"/><path d="M3 4.5v15"/>' },
        () => { toPlayhead('move'); });
      mv.classList.add('qr-nudge');
      const edge = quickEdge(); if (edge.move) mv.setAttribute('aria-disabled', 'true');
      row.appendChild(mv);
      const ex = qbtn(right ? 'Extend the end of the clip to the playhead' : 'Extend the start of the clip to the playhead', '',
        { html: right
          ? '<path d="M12 8.5H3.5v7H12"/><path d="M12.5 12h6" stroke-dasharray="2 2"/><path d="M17 10l2 2-2 2"/><path d="M21 4.5v15"/>'
          : '<path d="M12 8.5h8.5v7H12"/><path d="M11.5 12h-6" stroke-dasharray="2 2"/><path d="M7 10l-2 2 2 2"/><path d="M3 4.5v15"/>' },
        () => { toPlayhead('extend'); });
      ex.classList.add('qr-nudge');
      if (edge.extend) ex.setAttribute('aria-disabled', 'true');
      row.appendChild(ex);
    } else {
      row.appendChild(qbtn('Trim start to playhead', 'M6 4v16M6 4h4M6 20h4M14 4v16', { cls: 'qr-trim' }, () => { toPlayhead('trimStart'); }));
      const sp = qbtn('Split at playhead', 'M12 3v18M16 8l4 4-4 4M8 8l-4 4 4 4', { cls: 'qr-trim' }, () => { FM.timeline.clipOp('split'); }); if (!FM.canSplit(layer)) sp.setAttribute('aria-disabled', 'true'); row.appendChild(sp);
      row.appendChild(qbtn('Trim end to playhead', 'M18 4v16M18 4h-4M18 20h-4M10 4v16', { cls: 'qr-trim' }, () => { toPlayhead('trimEnd'); }));
    }
    if (!row.querySelector(':scope > :not(.qr-nudge, .qr-trim)')) row.dataset.qrPhone = '';
    return row;
  }
  function homeRow(layer) {
    const row = quickRow(layer); if (!shapeIA2rOn() || !FM.timeline.canAdd()) return row;
    const b = el('button', 'qr-btn qr-add'); b.title = 'Add a layer'; b.setAttribute('aria-label', 'Add a layer'); b.innerHTML = svgIcon('M12 5.6v12.8M5.6 12h12.8');
    b.addEventListener('click', () => FM.timeline.addNext()); row.insertBefore(b, row.firstChild); return row;
  }
  function toPlayhead(name) {
    const S = FM.spine, ids = FM.selectionIds ? FM.selectionIds() : [];
    if (!(FM.editor && FM.editor.isSimple && FM.editor.isSimple() && S && S.cmd && S.read && ids.length === 1)) return FM.timeline.clipOp(name);
    const R = S.read(FM.scene), id = ids[0];
    if (!R.isMain(id)) return FM.timeline.clipOp(name);
    if (name === 'trimEnd') return S.cmd.trimTail(id);
    if (name === 'trimStart') return S.cmd.trimHead(id);
    const L = FM.layerById(FM.scene, id), t = FM.time || 0, side = FM.clipPlayheadSide ? FM.clipPlayheadSide(L, t) : 0;
    if (!side || !L) { S.say('nothingChanged'); return false; }
    if (name === 'extend') return side > 0 ? S.cmd.trimTail(id, t) : S.cmd.trimHead(id, t);
    if (name === 'move' && S.cmd.moveTo && S.insertIndexAt) return S.cmd.moveTo(id, S.insertIndexAt(R, t));
    return FM.timeline.clipOp(name);
  }
  function alignRow() {
    const ids = FM.selectionIds();
    const n = ids.length;
    const layers = ids.map(id => FM.layerById(FM.scene, id)).filter(Boolean);
    const rowOrder = FM.scene.layers.filter(l => ids.indexOf(l.id) >= 0);
    const wrap = el('div', 'align-row');
    const done = () => { FM.requestRender(); if (FM.timeline) FM.timeline.rebuild(); FM.inspector.refresh(); if (FM.history) FM.history.commit(); };
    const movable = layers.filter(l => !l.locked), movableRows = rowOrder.filter(l => !l.locked);
    const sayAllLocked = () => { if (FM.toast) FM.toast('Those clips are locked', 1600); };
    const selSet = new Set(movable.map(l => l.id));
    const nearestSelected = (m) => {
      let p = m.parent;
      for (let i = 0; p && i < 64; i++) { if (selSet.has(p)) return p; const pl = FM.layerById(FM.scene, p); p = pl ? pl.parent : null; }
      return null;
    };
    const F = FM.frames;
    const setStart = (l, n) => {
      if (!l || l.locked) return;
      const by = n - F.first(l.start); if (!by && F.on(l.start)) return;
      F.slide(l, by);
      if (l.type === 'group' && FM.groupDescendants) FM.groupDescendants(l.id).forEach(m => {
        if (m && !FM.staysPut(m) && !selSet.has(m.id) && nearestSelected(m) === l.id) F.slide(m, by);
      });
    };
    const acts = el('div', 'align-clipacts');
    acts.appendChild(el('div', 'align-label', 'Edit ' + n + ' clips'));
    const bar = el('div', 'quick-row');
    function ab(title, icon, opts, fn) {
      const b = el('button', 'qr-btn' + (opts.danger ? ' qr-danger' : ''));
      b.title = title;
      b.innerHTML = opts.html
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + opts.html + '</svg>'
        : svgIcon(icon);
      if (opts.cap) b.appendChild(el('span', 'qr-cap', opts.cap));
      if (opts.disabled) b.disabled = true;
      b.addEventListener('click', fn);
      bar.appendChild(b);
    }
    const inside = l => FM.time > l.start + 1e-4 && FM.time < l.start + l.duration - 1e-4;
    const onAny = layers.some(inside);
    quickSideSig = homeRowSig();
    if (!onAny) {
      const groupShift = () => {
        const firstStart = Math.min.apply(null, layers.map(l => l.start));
        const lastEnd = Math.max.apply(null, layers.map(l => l.start + l.duration));
        return FM.time - (FM.time >= lastEnd ? lastEnd : firstStart);
      };
      const right = groupShift() > 0;
      ab(right ? 'Move all ' + n + ' clips right to the playhead' : 'Move all ' + n + ' clips left to the playhead',
        '', { cap: 'Move all', html: right
          ? '<path d="M3.5 8.5h8.5v7H3.5z" fill="currentColor" stroke="none"/><path d="M14 10l2 2-2 2M17 10l2 2-2 2"/><path d="M21 4.5v15"/>'
          : '<path d="M20.5 8.5H12v7h8.5z" fill="currentColor" stroke="none"/><path d="M10 10l-2 2 2 2M7 10l-2 2 2 2"/><path d="M3 4.5v15"/>' },
        () => { FM.timeline.clipOp('move'); });
      ab('Extend all ' + n + ' clips to the playhead', '', { cap: 'Extend all', html:
        '<path d="M12 8.5H3.5v7H12"/><path d="M12.5 12h6" stroke-dasharray="2 2"/><path d="M17 10l2 2-2 2"/><path d="M21 4.5v15"/>' },
        () => { FM.timeline.clipOp('extend'); });
      const e = quickEdge(); if (e.move) bar.children[0].setAttribute('aria-disabled', 'true'); if (e.extend) bar.children[1].setAttribute('aria-disabled', 'true');
    } else {
    ab('Trim starts to playhead', 'M6 4v16M6 4h4M6 20h4M14 4v16', { disabled: !onAny, cap: 'Trim starts' }, () => { FM.timeline.clipOp('trimStart'); });
    ab('Split all at playhead', 'M12 3v18M16 8l4 4-4 4M8 8l-4 4 4 4', { disabled: !onAny, cap: 'Split all' }, () => { FM.timeline.clipOp('split'); });
    if (!layers.some(l => inside(l) && FM.canSplit(l))) bar.lastChild.setAttribute('aria-disabled', 'true');
    ab('Trim ends to playhead', 'M18 4v16M18 4h-4M18 20h-4M10 4v16', { disabled: !onAny, cap: 'Trim ends' }, () => { FM.timeline.clipOp('trimEnd'); });
    }
    acts.appendChild(bar);
    wrap.appendChild(acts);
    const alg = el('div', 'align-big');
    alg.appendChild(el('div', 'align-label', 'Align on timeline'));
    const tbar = el('div', 'quick-row');
    function tb(title, cap, icon, fn, parent) {
      const b = el('button', 'qr-btn'); b.title = title;
      b.innerHTML = svgIcon(icon) + '<span class="qr-cap"></span>';
      b.querySelector('.qr-cap').textContent = cap;
      b.addEventListener('click', fn); (parent || tbar).appendChild(b);
    }
    tb('Start together: all clips begin at the same time', 'Start together', 'M5 4v16M9 7h10M9 12h7M9 17h11', () => {
      if (!movable.length) { sayAllLocked(); return; }
      const s0 = Math.min.apply(null, movable.map(l => F.first(l.start)));
      movable.forEach(l => setStart(l, s0));
      done();
    });
    const chain = el('div', 'align-chainpair');
    tb('One after another, down: the top clip starts first and each next one follows', 'Chain down', 'M3 6h6M9 12h6M15 18h6', () => {
      if (!movable.length) { sayAllLocked(); return; }
      let at = Math.min.apply(null, movable.map(l => F.first(l.start)));
      movableRows.forEach(l => { setStart(l, at); at += F.long(l.duration); });
      done();
    }, chain);
    tb('One after another, up: the bottom clip starts first and the chain climbs', 'Chain up', 'M3 18h6M9 12h6M15 6h6', () => {
      if (!movable.length) { sayAllLocked(); return; }
      let at = Math.min.apply(null, movable.map(l => F.first(l.start)));
      movableRows.slice().reverse().forEach(l => { setStart(l, at); at += F.long(l.duration); });
      done();
    }, chain);
    tbar.appendChild(chain);
    tb('End together: all clips finish at the same time', 'End together', 'M19 4v16M5 7h10M8 12h7M4 17h11', () => {
      if (!movable.length) { sayAllLocked(); return; }
      const e0 = Math.max.apply(null, movable.map(l => F.tail(l)));
      movable.forEach(l => setStart(l, e0 - F.long(l.duration)));
      done();
    });
    alg.appendChild(tbar);
    wrap.appendChild(alg);
    return wrap;
  }
  function isAudioOnly(layer) {
    if (!layer || layer.type !== 'video') return false;
    if (FM.takenSound && FM.takenSound(layer)) return true;
    const m = FM.media.get(layer.id);
    return !!m && (!m.width || !m.height);
  }
  function catsFor(layer) {
    const out = catsForBase(layer).filter(c => c.key !== 'followers' || layer.type === 'null');
    const at = out.findIndex(c => c.key === 'beat'), beat = CATEGORIES.find(c => c.key === 'beat'); if (at >= 0) out.splice(at, 1);
    if (FM.beat && FM.beat.on(layer)) out.push(beat);
    const isText = layer && (layer.type === 'text' || layer.type === 'caption');
    return out
      .filter(c => (c.key !== 'cameraopts' && c.key !== 'moves') || (layer && layer.type === 'camera'))
      .filter(c => c.key !== 'captions' || isText);
  }
  function catsForBase(layer) {
    if (layer.type === 'camera') return CATEGORIES.filter(c => c.key === 'transform' || c.key === 'cameraopts' || (c.key === 'moves' && FM.film && FM.fullEditor()));
    if (layer.type === 'group') return CATEGORIES.filter(c => ['color', 'border', 'blend', 'transform', 'editgroup', 'presets', 'effects'].indexOf(c.key) >= 0);
    if (layer.type === 'null' && FM.lead) return CATEGORIES.filter(c => ['followers', 'blend', 'transform', 'presets', 'effects'].indexOf(c.key) >= 0);
    if (layer.type === 'null' || layer.type === 'adjustment') return CATEGORIES.filter(c => ['blend', 'transform', 'presets'].indexOf(c.key) >= 0 || (c.key === 'effects' && FM.fxRegistry.takesEffects(layer)));
    if (layer.type === 'video') {
      const audioOnly = isAudioOnly(layer);
      if (audioOnly) return CATEGORIES.filter(c => ['speed', 'volume', 'effects'].indexOf(c.key) >= 0);
      return CATEGORIES.filter(c => c.key !== 'editgroup');
    }
    if (['shape', 'text', 'image'].indexOf(layer.type) >= 0) return CATEGORIES.filter(c => c.key !== 'editgroup' && c.key !== 'volume');
    return CATEGORIES.filter(c => c.key !== 'volume' && c.key !== 'editgroup');
  }
  function isOpenStroke(layer) { return !!layer && layer.type === 'shape' && (layer.shape === 'line' || layer.shape === 'arc' || layer.shape === 'spiral' || (layer.shape === 'path' && !layer.closed)); }
  FM.inspector_isOpenStroke = isOpenStroke;
  function layerHasAudio(layer) { return !!layer && layer.type === 'video' && (FM.hasAudioTrack ? FM.hasAudioTrack(layer) !== false : true); }
  function audioSideOk(layer) {
    const known = FM.hasAudioTrack ? FM.hasAudioTrack(layer) : (!!layer && layer.type === 'video');
    return known !== false;
  }
  function visualSideOk(layer) { return !isAudioOnly(layer); }
  function probeAudioSide(layer, onNo) {
    if (!layer || !FM.probeAudioTrack) return;
    if (!FM.hasAudioTrack || FM.hasAudioTrack(layer) !== null) return;
    const id = layer.id;
    FM.probeAudioTrack(layer).then(v => { if (v === false) onNo(id); });
  }
  function fxModeToggle(layer, current, onPick) {
    const wrap = el('div', 'fxmode');
    const okAudio = audioSideOk(layer), okVisual = visualSideOk(layer);
    const lead = !!layer && layer.type === 'null', okFilters = okVisual && !lead && !!(FM.filters && FM.filters.all().length);
    [['visual', 'Visual', okVisual], ['filters', 'Filters', okFilters], ['audio', 'Audio', okAudio]].forEach(([key, label, ok]) => {
      const b = el('button', 'fxmode-btn' + (current === key ? ' on' : '') + (ok ? '' : ' off'), label);
      b.title = ok ? (key === 'audio' ? 'Audio effects for this clip’s sound'
                    : key === 'filters' ? 'Ready-made looks: a group of effects that act as one'
                    : lead ? 'Effects that move what follows' : 'Effects for the picture')
        : (key === 'audio' ? 'This layer has no audio'
           : lead ? 'A Controller has no picture for a filter to change'
           : key === 'filters' ? 'This is an audio clip. A filter changes the picture'
           : 'This is an audio clip. It has no picture');
      b.addEventListener('click', () => {
        if (!ok) {
          if (FM.toast) FM.toast(key === 'audio'
            ? (layer && layer.type === 'video' ? 'This clip has no audio track. There’s nothing for an audio effect to work on' : 'This layer has no audio')
            : lead ? 'A Controller has no picture for a filter to change'
            : key === 'filters'
            ? 'This is an audio clip. A filter changes the picture, and there isn’t one'
            : 'This is an audio clip. There’s no picture for a visual effect to change', 1800);
          return;
        }
        if (key !== current) onPick(key);
      });
      wrap.appendChild(b);
    });
    return wrap;
  }
  FM.fxModeToggle = fxModeToggle;
  FM.fxAudioSideOk = audioSideOk;
  FM.fxProbeAudioSide = probeAudioSide;
  function fxTabFor(layer) {
    if (isAudioOnly(layer)) return 'audio';
    if (fxTab === 'audio' && audioSideOk(layer)) return 'audio';
    if (fxTab === 'filters' && FM.filters && FM.filters.all().length && layer.type !== 'null') return 'filters';
    return 'visual';
  }
  function viewAllowed(layer, v) {
    if (!layer || v === 'home') return true;
    if (v === 'speed') return true;
    if (v === 'tts') return layer.type === 'text';
    if (v === 'volume') return layer.type === 'video';
    if (v === 'cameraopts') return layer.type === 'camera';
    if (v === 'moves') return layer.type === 'camera' && !!FM.film && FM.fullEditor();
    if (v === 'effects') return FM.fxRegistry.takesEffects(layer);
    if (v === 'beat') return !!(FM.beat && FM.beat.on(layer));
    if (v === 'followers') return layer.type === 'null' && !!FM.lead;
    if (isAudioOnly(layer)) return false;
    if (v === 'element') return ['camera', 'group', 'null', 'adjustment'].indexOf(layer.type) < 0;
    if (v === 'masks') return false;
    if (v === 'editgroup') return false;
    return CATEGORIES.some(c => c.key === v);
  }
  const MEM_MAX = 6;
  const MEM_ICO = {
    image: 'M3 5h18v14H3zM3 16l5-4 4 3 3-2 6 4', video: 'M3 7h13v10H3zM16 10.5l5-3v9l-5-3z',
    audio: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
    group: 'M4 4h7v7H4zM13 13h7v7h-7z', other: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  };
  function fg2On(layer) { return !!(layer && layer.type === 'group' && FM.newLook && FM.newLook.on && FM.newLook.on()); }
  function groupMembers(layer) {
    const kids = FM.groupHolds(layer.id);
    const row = el('div', 'cat-mem');
    kids.slice(0, MEM_MAX).forEach(k => {
      const chip = el('span', 'cat-mem-chip');
      if (k.type === 'text' || k.type === 'caption') chip.textContent = 'T';
      else if (k.type === 'shape') {
        const dot = el('i', 'cat-mem-dot');
        if (typeof k.fill === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(k.fill.trim())) dot.style.backgroundColor = k.fill.trim();
        chip.appendChild(dot);
      } else chip.innerHTML = svgIcon(MEM_ICO[k.type] || MEM_ICO.other);
      chip.title = k.name || '';
      row.appendChild(chip);
    });
    row.appendChild(el('span', 'cat-mem-n', kids.length === 1 ? '1 layer inside' : kids.length + ' layers inside'));
    return row;
  }
  function groupEditRow(layer) {
    const cat = CATEGORIES.filter(c => c.key === 'editgroup')[0];
    const b = el('button', 'cat-egr'); b.type = 'button';
    const hue = CAT_HUES.editgroup || ['#8CE86B', '#3FD8B0', '#4FC3FF'];
    const stop = (o, c) => '<stop offset="' + o + '" style="stop-color: var(--n-ci-' + c.slice(1).toLowerCase() + ', ' + c + ')"/>';
    b.innerHTML = '<svg class="cat-egr-ico" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<defs><linearGradient id="cat-egr-g" x1="4" y1="20" x2="20" y2="4" gradientUnits="userSpaceOnUse">' + stop(0, hue[0]) + stop(0.55, hue[1]) + stop(1, hue[2]) + '</linearGradient></defs>' +
      '<path d="' + cat.icon + '" stroke="url(#cat-egr-g)"/></svg><span class="cat-egr-lb"></span>' +
      '<svg class="cat-egr-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg>';
    b.querySelector('.cat-egr-lb').textContent = cat.label;
    b.setAttribute('aria-label', cat.label);
    b.addEventListener('click', () => { if (FM.enterGroup) FM.enterGroup(layer.id); });
    return b;
  }
  window.addEventListener('fm-look', () => {
    const l = FM.selectedLayer && FM.scene ? FM.selectedLayer(FM.scene) : null;
    if (l && l.type === 'group' && FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
  });
  const sz2Caps = layer => !!(FM.captions && FM.captions.isTrack && FM.captions.isTrack(layer));
  function sz2On(layer) {
    return !!layer && layer.type === 'text' &&
      document.body.classList.contains('ed-simple') && !!(FM.newLook && FM.newLook.on && FM.newLook.on()) &&
      document.documentElement.hasAttribute('data-theme') && !!(FM.textEdit && FM.textEdit.styleParts);
  }
  const SZ2_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  function sz2Head(layer) {
    const top = el('div', 'sz2-top'), hd = el('div', 'sz2-hd');
    const back = el('button', 'sz2-back'); back.type = 'button';
    back.title = sz2Caps(layer) ? 'Back to the caption tools' : 'Back to the text tools'; back.setAttribute('aria-label', back.title);
    back.innerHTML = SZ2_SVG + ' stroke-width="2"><path d="m14.5 6-6 6 6 6"/></svg>';
    back.addEventListener('click', () => { if (FM.simpleTools && FM.simpleTools.back) FM.simpleTools.back(); });
    const trim = quickRow(layer); trim.classList.add('sz2-trim');
    hd.append(back, el('span', 'sz2-ttl', 'Style'), el('span', 'sz2-sp'), trim);
    const tabs = el('div', 'sz2-tabs');
    tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Style');
    const cur = view === 'home' ? 'element' : view;
    const cats = catsFor(layer).filter(cat => cat.key !== 'editgroup');
    cats.filter(cat => cat.key === 'element').concat(cats.filter(cat => cat.key !== 'element')).forEach(cat => {
      const label = cat.key === 'element' ? elementLabel(layer) : cat.label, on = cat.key === cur;
      const b = el('button', 'sz2-tab' + (on ? ' on' : '')); b.type = 'button'; b.dataset.cat = cat.key;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(on));
      const gico = catIco(cat.key, layer);
      b.innerHTML = '<span class="sz2-ico">' + (gico ? icoMulti(gico) : svgIcon(cat.icon)) + '</span>';
      b.appendChild(el('span', 'sz2-tl', label));
      holdToReset(b, layer, cat, label);
      b.addEventListener('click', ev => {
        if (b._heldReset) { b._heldReset = false; ev.preventDefault(); ev.stopPropagation(); return; }
        if (on) return; FM.inspector.openCategory(cat.key === 'element' ? 'home' : cat.key);
      });
      tabs.appendChild(b);
    });
    top.append(hd, tabs);
    requestAnimationFrame(() => { const o = tabs.querySelector('.sz2-tab.on'); if (o && tabs.scrollWidth > tabs.clientWidth + 1) tabs.scrollLeft = Math.max(0, o.offsetLeft - 14); });
    return top;
  }
  const SZ2_DESK = window.matchMedia ? window.matchMedia('(min-width: 1200px)') : null;
  function sz2Desk(root) {
    if (!SZ2_DESK || !SZ2_DESK.matches) return;
    const top = root.querySelector(':scope > .sz2-top'), tabs = top && top.querySelector(':scope > .sz2-tabs');
    if (!tabs) return;
    const cols = el('div', 'sz2-cols');
    cols.append(tabs, el('span', 'sz2-vl'), el('div', 'sz2-col'));
    root.appendChild(cols);
  }
  function sz2Host(root) {
    return root.querySelector(':scope > .sz2-cols > .sz2-col') || root;
  }
  function sz2Gather(root) {
    const cols = root.querySelector(':scope > .sz2-cols'), col = cols && cols.querySelector(':scope > .sz2-col');
    if (!col) return;
    for (let n = cols.nextSibling; n; ) { const nx = n.nextSibling; col.appendChild(n); n = nx; }
  }
  if (SZ2_DESK) {
    const redrawSz2 = () => { const I = document.getElementById('inspector'); if (I && I.classList.contains('insp-sz2') && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
    if (SZ2_DESK.addEventListener) SZ2_DESK.addEventListener('change', redrawSz2); else if (SZ2_DESK.addListener) SZ2_DESK.addListener(redrawSz2);
  }
  function sz2Fill(body, layer) {
    const rows = el('div', 'sz2-rows');
    body.appendChild(rows);
    const seg = FM.textEdit.styleParts(rows, layer.id);
    const row = el('div', 'sz2-row');
    if (seg) row.appendChild(seg);
    row.appendChild(el('span', 'sz2-sp'));
    const ew = el('button', 'sz2-pill'); ew.type = 'button';
    ew.innerHTML = SZ2_SVG + ' stroke-width="1.8"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>';
    const caps = sz2Caps(layer);
    ew.appendChild(el('span', '', caps ? 'Edit lines' : 'Edit words'));
    ew.addEventListener('click', () => { const T = FM.simpleTools; if (caps && T && T.openLines) T.openLines(layer.id); else if (T && T.typeTitle) T.typeTitle(layer.id); });
    row.appendChild(ew);
    body.appendChild(row);
  }
  const narrowMq = window.matchMedia ? window.matchMedia('(max-width: 700px)') : null;
  function numbered(layer) { const row = fg2On(layer) && narrowMq && window.matchMedia(narrowMq.media).matches; return catsFor(layer).filter(c => !(row && c.key === 'editgroup')); }
  const regroup = () => { const l = FM.selectedLayer && FM.scene ? FM.selectedLayer(FM.scene) : null; if (l && fg2On(l) && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  if (narrowMq) { if (narrowMq.addEventListener) narrowMq.addEventListener('change', regroup); else if (narrowMq.addListener) narrowMq.addListener(regroup); }
  function simpleSpeed(S, l) {
    const slow = Math.abs(FM.speedAt(l, l.start) - 1) > 1e-9, id = l.id;
    if (!l.reversed || !S.edit || !S.planReverse) { if (slow) S.cmd.speed(id, 1, true); return slow; }
    S.edit(slow ? 'Change speed' : 'Play forwards', R => {
      const back = S.planReverse(R, id), plan = !slow ? back : R.isMain(id) ? S.planSpeed(R, id, 1) : S.planSpeedItem(R, id, 1);
      if (!plan || !plan.writes || !back.writes) return plan;
      plan.writes.push(() => { const x = FM.layerById(FM.scene, id); if (x && x.frameBlend) x.frameBlend = false; });
      if (plan !== back) { const then = plan.after; back.writes.forEach(w => plan.writes.push(w)); back.touched.forEach(t => plan.touched.add(t)); plan.after = () => { if (then) then(); back.after(); }; }
      return plan;
    });
    return true;
  }
  function holdToReset(card, layer, cat, label) {
    const RESETTABLE = { color: 1, border: 1, blend: 1, transform: 1, text: 1, shape: 1, speed: 1, volume: 1, effects: 1 };
    const group = cat.key !== 'element' ? cat.key : layer.type === 'text' ? 'text' : layer.type === 'shape' && !(FM.isPointShape && FM.isPointShape(layer)) ? 'shape' : '';
    if (!RESETTABLE[group]) return;
    {
      let holdT = null;
      const clear = () => { if (holdT) { clearTimeout(holdT); holdT = null; } };
      card.addEventListener('pointerdown', () => {
        clear(); card._heldReset = false;
        holdT = setTimeout(() => {
          holdT = null;
          card._heldReset = true;
          if (FM.lockedNo && FM.lockedNo(FM.layerById(FM.scene, layer.id))) return;
          const r = card.getBoundingClientRect();
          const live = FM.layerById(FM.scene, layer.id) || layer;
          const doReset = () => {
            if (cat.key === 'speed' && !FM.fullEditor() && live.type === 'video' && !FM.isAnimated(live.speed) && FM.spine && FM.spine.cmd && FM.spine.cmd.speed && simpleSpeed(FM.spine, live)) return;
            const fresh = asNew(FM.makeLayer(live.type, live.shape ? { shape: live.shape } : {}), live);
            if (group === 'transform') Object.assign(fresh.transform, FM.newPlace(live));
            applyStyle(live, fresh, { [group]: true });
            offWith(live, group);
            FM.requestRender(); FM.inspector.refresh();
            if (FM.timeline) FM.timeline.rebuild();
            if (FM.canvasEdit) FM.canvasEdit.update();
            if (FM.history) FM.history.commit();
            if (FM.toast) FM.toast('Reset ' + label);
          };
          if (FM.contextMenu) FM.contextMenu.show(Math.max(8, Math.min(r.left, window.innerWidth - 220)), r.bottom + 6, [{ label: 'Reset ' + label, action: doReset }], { from: r, opener: card });
          else doReset();
        }, 480);
      });
      let swipeAt = null;
      card.addEventListener('pointerdown', ev => { swipeAt = { x: ev.clientX, y: ev.clientY }; });
      card.addEventListener('pointermove', ev => {
        if (!swipeAt) return;
        if (Math.hypot(ev.clientX - swipeAt.x, ev.clientY - swipeAt.y) > 10) clear();
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => card.addEventListener(ev, clear));
      let holdAt = null;
      card.addEventListener('pointerdown', ev => { holdAt = { x: ev.clientX, y: ev.clientY }; });
      card.addEventListener('pointermove', ev => {
        if (!holdAt || !(FM.editor && FM.editor.isSimple && FM.editor.isSimple())) return;
        if (Math.hypot(ev.clientX - holdAt.x, ev.clientY - holdAt.y) > 10) clear();
      });
    }
  }

  function categoryGrid(layer) {
    const cats = catsFor(layer);
    const wrap = el('div', 'cat-wrap');
    const fg2 = fg2On(layer), nums = numbered(layer);
    if (fg2) { wrap.appendChild(groupMembers(layer)); wrap.appendChild(groupEditRow(layer)); }
    const top = el('div', 'cat-grid cat-grid-top');
    const bot = el('div', 'cat-grid cat-grid-bot');
    cats.forEach((cat, i) => {
      const card = el('button', 'cat-card');
      if (fg2 && cat.key === 'editgroup') card.classList.add('cat-card--egr');
      const label = cat.key === 'element' ? elementLabel(layer) : cat.label;
      const volDisabled = cat.key === 'volume' && !layerHasAudio(layer);
      if (volDisabled) card.classList.add('cat-card-disabled');
      const hue = CAT_HUES[cat.key] || ['#2fd0b5', '#4FC3FF', '#9B5CFF'];
      card.style.setProperty('--c1', hue[0]);
      card.style.setProperty('--c2', hue[1]);
      card.style.setProperty('--c3', hue[2]);
      card.style.setProperty('--shine-dur', (7.4 + i * 1.37).toFixed(2) + 's');
      card.style.setProperty('--shine-delay', '-' + ((1 + i) * 2.9).toFixed(2) + 's');
      const gico = catIco(cat.key, layer);
      const no = nums.indexOf(cat) + 1;
      card.innerHTML = (no && no < 10 ? '<span class="cat-num">' + no + '</span>' : '') +
        '<span class="cat-ico">' + (gico ? icoMulti(gico) : svgIcon(cat.icon)) + '</span>' +
        '<span class="cat-label">' + label + '</span>';
      card.title = label;
      card.setAttribute('aria-label', label);
      if (cat.key === 'followers') { const n = FM.lead.count(layer); card.appendChild(el('span', 'cat-many', n)); card.setAttribute('aria-label', label + ', ' + n); }
      if (!volDisabled) holdToReset(card, layer, cat, label);
      if (cat.key === 'beat') FM.beat.hold(card, layer);
      card.addEventListener('click', (ev) => {
        if (card._heldReset) { card._heldReset = false; if (ev) { ev.preventDefault(); ev.stopPropagation(); } return; }
        if (volDisabled) { if (FM.toast) FM.toast('This layer has no audio', 1200); return; }
        if (cat.key === 'editgroup') { if (FM.enterGroup) FM.enterGroup(layer.id); return; }
        if (cat.key === 'element' && layer.type === 'text' && FM.textEdit) { FM.textEdit.start(layer.id); return; }
        if (cat.key === 'element' && FM.isPointShape && FM.isPointShape(layer)) leaveFxBrowser();
        if (cat.key === 'effects') fxTab = 'visual';
        view = cat.key; kfNavSync(); FM._mtAxis = 'xy'; FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM.inspector.refresh();
        if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      });
      (i < 3 ? top : bot).appendChild(card);
    });
    wrap.appendChild(top);
    if (bot.children.length) wrap.appendChild(bot);
    return wrap;
  }
  function lineChip(layer) {
    const t = document.querySelector('#inspector-panel > .panel-title');
    if (!t || !FM.renderThumb) return;
    let cv = t.querySelector(':scope > .insp-chip');
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'insp-chip'; cv.width = 52; cv.height = 44; cv.setAttribute('aria-hidden', 'true'); t.insertBefore(cv, t.firstChild); }
    try { FM.renderThumb(layer, cv); } catch (e) {}
  }
  function fitCards() {
    const wrap = root && root.querySelector(':scope > .cat-wrap');
    if (!wrap || !FM.tileFit) return;
    if (document.body.classList.contains('n-line')) { FM.tileFit.apply(wrap, null, null); return; }
    const pc = !window.matchMedia || window.matchMedia('(min-width: 701px)').matches;
    let plan = null, box = null;
    if (pc && root.clientHeight) {
      const sr = root.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      const top = wr.top - sr.top - root.clientTop + root.scrollTop;
      const padB = parseFloat(getComputedStyle(root).paddingBottom) || 0;
      box = { w: wrap.clientWidth, h: root.clientHeight - top - padB - 1 };
      const n = wrap.querySelectorAll('.cat-card').length;
      const labs = wrap.querySelectorAll('.cat-label');
      const word = FM.tileFit.wordPx(Array.from(labs, l => l.textContent), labs[0]);
      plan = (n && box.w > 40 && box.h > 20) ? FM.tileFit.plan(n, box.w, box.h, { fill: true, word }) : null;
      if (plan && plan.pages > 1) {
        plan = Object.assign({}, plan, { rows: Math.ceil(n / plan.cols), pages: 1 });
        box = { w: box.w, h: plan.rows * plan.h + (plan.rows - 1) * FM.tileFit.GAP };
      }
    }
    FM.tileFit.apply(wrap, plan, plan ? box : null);
  }

  function gradientControls(layer, body) {
    if (!layer.fillGradient) layer.fillGradient = { enabled: false, type: 'linear', angle: 90, c0: '#3a7bd5', c1: '#0a0c10' };
    const g = layer.fillGradient;
    body.appendChild(checkRow('Gradient fill', g.enabled, v => { g.enabled = v; FM.requestRender(); FM.inspector.refresh(); }));
    if (!g.enabled) return;
    const tr = el('div', 'prop-row'); tr.appendChild(el('label', null, 'Gradient'));
    const tsel = document.createElement('select');
    [['linear', 'Linear'], ['radial', 'Radial']].forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === g.type) o.selected = true; tsel.appendChild(o); });
    tsel.addEventListener('change', () => { g.type = tsel.value; FM.requestRender(); FM.inspector.refresh(); commitH(); });
    tr.appendChild(tsel); body.appendChild(tr);
    if (g.type === 'linear') body.appendChild(rangeRow('Angle', () => g.angle, v => { g.angle = v; }, 0, 360, 1));
    [['Colour 1', 'c0', '#3a7bd5'], ['Colour 2', 'c1', '#0a0c10']].forEach(pair => {
      const r = el('div', 'prop-row'); r.appendChild(el('label', null, pair[0]));
      r.appendChild(colorField(() => g[pair[1]] || pair[2], v => { g[pair[1]] = v; }));
      body.appendChild(r);
    });
  }
  const FILL_ICO = {
    none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M6.4 6.4l11.2 11.2"/></svg>',
    solid: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2c2.9 3.8 5.8 6.3 5.8 9.8a5.8 5.8 0 0 1-11.6 0c0-3.5 2.9-6 5.8-9.8z"/></svg>',
    gradient: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M20 6.5 6.5 20" fill="none"/><path d="M20 4v16H4z" fill="currentColor" stroke="none" opacity=".5"/></svg>',
    media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 9.1l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3L8.7 11.5l2.3-.3z" fill="currentColor" stroke="none"/></svg>',
    noneBig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>',
    gLinear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="7" width="16" height="10" rx="2"/><path d="M9 7v10M14 7v10" stroke-width="1" opacity=".75"/></svg>',
    gRadial: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="4"/></svg>',
    gAngular: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 12 20 4M12 12v-8" stroke-width="1"/></svg>',
  };
  function fillColorKey(layer) { return layer.type === 'text' ? 'color' : 'fill'; }
  function fillColorGet(layer) {
    const v = FM.evalProp(layer[fillColorKey(layer)], FM.time);
    if (v && (!FM.storage || !FM.storage._safePaint || FM.storage._safePaint(v))) return v;
    return layer.type === 'text' ? '#ffffff' : '#3a7bd5';
  }
  function fillColorSet(layer, v) { FM.setProp(layer, fillColorKey(layer), v, FM.time); }
  function gradientStart(layer) {
    const v = fillColorGet(layer);
    if (typeof v !== 'string' || /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.fillStyle = layer.type === 'text' ? '#ffffff' : '#3a7bd5';
    cx.fillStyle = v;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map(n => ('0' + n.toString(16)).slice(-2)).join('');
  }
  FM._fillGet = fillColorGet; FM._fillSet = fillColorSet; FM._fillKeep = l => keepOf(l, fillColorKey(l));
  const FILL_SWATCHES = ['#ffffff', '#000000', '#7c4dff', '#8a8f98', '#e53935', '#ff1744', '#ff4dd2', '#ff6e40', '#ffd740', '#00e5c0', '#18c8ff', '#2979ff', '#00c853', '#b0ff57', '#a1887f', '#5d4037'];
  function pickFillImage(layer) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => {
        const max = 1024, sc = Math.min(1, max / Math.max(img.width, img.height));
        const cw = Math.max(1, Math.round(img.width * sc)), ch = Math.max(1, Math.round(img.height * sc));
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
        try { layer.fillImage = cv.toDataURL('image/jpeg', 0.85); } catch (e) { if (FM.toast) FM.toast('Could not read image'); return; }
        layer.fillMode = 'media';
        try { URL.revokeObjectURL(img.src); } catch (e) {}
        FM.requestRender(); FM.inspector.refresh(); commitH();
      };
      img.onerror = () => { if (FM.toast) FM.toast('Could not load image'); };
      img.src = URL.createObjectURL(f);
    });
    inp.click();
  }
  function fillDragMode(layer) {
    if (!layer) return null;
    const m = FM.fillModeOf ? FM.fillModeOf(layer) : layer.fillMode;
    if (m === 'gradient' && layer.fillGradient) return 'gradient';
    if (m === 'media' && layer.fillImage) return 'media';
    return null;
  }
  FM._fillDragMode = fillDragMode;
  function fillPosRow(layer, mode) {
    const wrap = el('div', 'fill-pos');
    const head = el('div', 'prop-row');
    head.appendChild(el('label', null, 'Position'));
    const ref = FM.fillDrag.propRef(layer, mode);
    const kfBtn = el('button', 'fill-kf');
    const paintKf = () => {
      const anim = ref.keys.some(k => FM.isAnimated(ref.obj && ref.obj[k]));
      const at = anim && ref.keys.some(k => FM.hasKeyframeAt(ref.obj && ref.obj[k], FM.time));
      setWords(kfBtn, at ? '◆' : '◇');
      keyframeName(kfBtn, 'Position', () => ref.keys.map(k => ref.obj && ref.obj[k]));
      kfBtn.classList.toggle('on', !!anim);
      kfBtn.classList.toggle('here', !!at);
      kfBtn.title = anim ? ('Position keyframes. Tap to ' + (at ? 'remove the one here' : 'add one here'))
        : 'Animate the fill position: add a keyframe at the playhead';
      kfBtn._fmKeyframeName = paintKf;
    };
    paintKf();
    kfBtn.addEventListener('click', () => {
      if (!ref.obj) return;
      ref.keys.forEach(k => FM.toggleProp(ref.obj, k, FM.time, 0));
      paintKf(); FM.requestRender(); commitH(); if (FM.timeline) FM.timeline.rebuild();
    });
    head.appendChild(kfBtn);
    const rs = el('button', 'fill-pos-reset', 'Centre');
    rs.addEventListener('click', () => { FM.fillDrag.reset(); FM.inspector.refresh(); });
    head.appendChild(rs);
    wrap.appendChild(head);
    const posHint = mode === 'gradient'
      ? 'Drag on the canvas to move the gradient. The corner handles still scale the layer.'
      : 'Drag on the canvas to reposition the picture inside the shape.';
    head.title = posHint;
    return wrap;
  }

  function fillPanel(layer, body) {
    if (!layer.fillMode) layer.fillMode = FM.fillModeOf ? FM.fillModeOf(layer) : 'solid';
    if (layer.fillOpacity == null) layer.fillOpacity = 1;
    const isText = layer.type === 'text';
    const openStroke = isOpenStroke(layer);
    let modes;
    if (openStroke) modes = [['solid', 'Colour']];
    else if (isText) modes = [['solid', 'Solid'], ['gradient', 'Gradient']];
    else modes = [['none', 'None'], ['solid', 'Solid'], ['gradient', 'Gradient'], ['media', 'Media']];
    if (!modes.some(m => m[0] === layer.fillMode)) layer.fillMode = 'solid';

    const tabs = el('div', 'fill-tabs');
    modes.forEach(m => {
      const b = el('button', 'fill-tab' + (layer.fillMode === m[0] ? ' on' : ''));
      b.innerHTML = FILL_ICO[m[0]]; b.title = m[1];
      b.addEventListener('click', () => {
        layer.fillMode = m[0];
        if (m[0] === 'gradient') { if (!layer.fillGradient) layer.fillGradient = { enabled: true, type: 'linear', angle: 90, c0: gradientStart(layer), c1: '#0a0c10' }; layer.fillGradient.enabled = true; }
        else if (layer.fillGradient) layer.fillGradient.enabled = false;
        FM.requestRender(); FM.inspector.refresh(); commitH();
      });
      tabs.appendChild(b);
    });
    body.appendChild(tabs);
    const toBar = () => { if (FM.timeline) FM.timeline.rebuild(); };
    const opacityRow = () => rangeRow('Opacity', () => Math.round((layer.fillOpacity != null ? layer.fillOpacity : 1) * 100), v => { layer.fillOpacity = Math.max(0, Math.min(1, v / 100)); const s = body.querySelector('.fill-hex'); if (s) s.textContent = normHex(fillColorGet(layer)).toUpperCase() + '   ' + Math.round(layer.fillOpacity * 100) + '%'; }, 0, 100, 1);

    const boxToo = () => { const b = isText ? textBoxRows(layer) : null; if (b) body.appendChild(b); };
    const mode = layer.fillMode;
    if (mode === 'none') {
      const n = el('div', 'fill-none'); n.innerHTML = FILL_ICO.noneBig + '<span>No fill</span>';
      body.appendChild(n);
      return;
    }
    if (mode === 'solid') {
      const head = el('div', 'fill-readout');
      head.appendChild(el('span', 'fill-hex', normHex(fillColorGet(layer)).toUpperCase() + '   ' + Math.round((layer.fillOpacity != null ? layer.fillOpacity : 1) * 100) + '%'));
      const ckey = fillColorKey(layer);
      const kfBtn = el('button', 'fill-kf');
      const paintKf = () => {
        const p = layer[ckey], anim = FM.isAnimated(p);
        const at = anim && FM.hasKeyframeAt(p, FM.time);
        setWords(kfBtn, at ? '◆' : '◇');
        keyframeName(kfBtn, 'Colour', () => layer[ckey]);
        kfBtn.classList.toggle('on', !!anim);
        kfBtn.classList.toggle('here', !!at);
        kfBtn.title = anim ? (p.kf.length + ' colour keyframe' + (p.kf.length === 1 ? '' : 's') + '. Tap to ' + (at ? 'remove one here' : 'add one here')) : 'Animate colour: add a keyframe at the playhead';
        kfBtn._fmKeyframeName = paintKf;
      };
      paintKf();
      kfBtn.addEventListener('click', () => { FM.toggleProp(layer, ckey, FM.time, fillColorGet(layer)); paintKf(); FM.requestRender(); commitH(); if (FM.timeline) FM.timeline.rebuild(); });
      head.appendChild(kfBtn);
      body.appendChild(head);
      const grid = el('div', 'swatch-grid');
      FILL_SWATCHES.forEach(c => {
        const cell = el('button', 'swatch-cell' + (normHex(fillColorGet(layer)) === normHex(c) ? ' on' : ''));
        cell.style.background = c; cell.title = c.toUpperCase();
        cell.addEventListener('click', () => { fillColorSet(layer, normHex(c)); addRecentColor(c); FM.requestRender(); FM.inspector.refresh(); commitH(); toBar(); });
        grid.appendChild(cell);
      });
      body.appendChild(grid);
      const cr = el('div', 'prop-row'); cr.appendChild(el('label', null, 'Custom'));
      const readout = () => { const s = body.querySelector('.fill-hex'); if (s) s.textContent = normHex(fillColorGet(layer)).toUpperCase() + '   ' + Math.round((layer.fillOpacity != null ? layer.fillOpacity : 1) * 100) + '%'; };
      cr.appendChild(colorField(() => fillColorGet(layer), v => { fillColorSet(layer, v); readout(); }, { of: [layer, fillColorKey(layer)], show: readout, landed: toBar, after: toBar }));
      body.appendChild(cr);
      body.appendChild(opacityRow());
      boxToo();
      return;
    }
    if (mode === 'gradient') {
      if (!layer.fillGradient) layer.fillGradient = { enabled: true, type: 'linear', angle: 90, c0: gradientStart(layer), c1: '#0a0c10' };
      const g = layer.fillGradient; g.enabled = true;
      const prev = el('div', 'grad-preview');
      const paintPrev = () => {
        const plain = (v, d) => (typeof v === 'string' && (!FM.storage || !FM.storage._safeColor || FM.storage._safeColor(v)) ? v : d);
        const c0 = plain(g.c0, '#ffffff'), c1 = plain(g.c1, '#000000'), a = isFinite(+g.angle) ? +g.angle : 0;
        prev.style.background = g.type === 'radial' ? ('radial-gradient(circle at 50% 50%, ' + c0 + ', ' + c1 + ')')
          : g.type === 'angular' ? ('conic-gradient(from ' + a + 'deg at 50% 50%, ' + c0 + ', ' + c1 + ', ' + c0 + ')')
            : ('linear-gradient(' + (a + 90) + 'deg, ' + c0 + ', ' + c1 + ')');
      };
      paintPrev(); body.appendChild(prev);
      const types = el('div', 'grad-types');
      [['linear', 'Linear', FILL_ICO.gLinear], ['radial', 'Radial', FILL_ICO.gRadial], ['angular', 'Angular', FILL_ICO.gAngular]].forEach(tt => {
        const b = el('button', 'grad-type' + (g.type === tt[0] ? ' on' : '')); b.innerHTML = tt[2]; b.title = tt[1];
        b.addEventListener('click', () => { g.type = tt[0]; FM.requestRender(); FM.inspector.refresh(); commitH(); });
        types.appendChild(b);
      });
      body.appendChild(types);
      [['Colour 1', 'c0'], ['Colour 2', 'c1']].forEach(pair => {
        const r = el('div', 'prop-row'); r.appendChild(el('label', null, pair[0]));
        r.appendChild(colorField(() => g[pair[1]] || '#ffffff', v => { g[pair[1]] = v; paintPrev(); }, { of: [g, pair[1]], show: paintPrev, landed: toBar, after: toBar }));
        body.appendChild(r);
      });
      const angRow = g.type !== 'radial' ? rangeRow('Angle', () => g.angle || 0, v => { g.angle = v; paintPrev(); }, 0, 360, 1) : null;
      if (angRow && frameLook() && fullWanted()) {
        const pair = el('div', 'grad-rfs'), opRow = opacityRow();
        [[angRow, '°'], [opRow, '%']].forEach(f => { f[0].classList.add('grad-rf'); const r = f[0].querySelector('.prop-row'); if (r) r.appendChild(el('span', 'grad-rf-u', f[1])); });
        pair.append(angRow, opRow);
        body.appendChild(pair);
        if (FM.fillDrag && !layer.locked) { FM.fillDrag.start(layer.id, 'gradient'); body.appendChild(fillPosRow(layer, 'gradient')); }
        boxToo();
        return;
      }
      if (angRow) body.appendChild(angRow);
      if (FM.fillDrag && !layer.locked) { FM.fillDrag.start(layer.id, 'gradient'); body.appendChild(fillPosRow(layer, 'gradient')); }
      body.appendChild(opacityRow());
      boxToo();
      return;
    }
    if (mode === 'media') {
      if (FM.storage._safeFillImage && FM.storage._safeFillImage(layer.fillImage)) { const prev = el('div', 'fill-media-prev'); prev.style.backgroundImage = 'url("' + layer.fillImage + '")'; body.appendChild(prev); }
      const pick = el('button', 'btn fill-media-pick', layer.fillImage ? 'Replace image' : 'Select image');
      pick.addEventListener('click', () => pickFillImage(layer));
      body.appendChild(pick);
      if (layer.fillImage) {
        const rm = el('button', 'btn fill-media-rm', 'Remove image');
        rm.addEventListener('click', () => { delete layer.fillImage; layer.fillMode = 'solid'; FM.requestRender(); FM.inspector.refresh(); commitH(); });
        body.appendChild(rm);
        if (FM.fillDrag && !layer.locked) { FM.fillDrag.start(layer.id, 'media'); body.appendChild(fillPosRow(layer, 'media')); }
        body.appendChild(opacityRow());
      }
      return;
    }
  }
  FM._fillPanel = fillPanel;
  const SPD_MIN = FM.LIMITS.speed[0], SPD_MAX = FM.LIMITS.speed[1];

  const MT_ICONS = {
    track: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>',
    rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="7.5" width="9" height="9" rx="1.6"/><path d="M18.5 6.5a7 7 0 0 0-5-2.5"/><path d="M13.2 2.6 13.5 4l-1.4.4"/></svg>',
    scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6"/><path d="M9 15 15 9"/></svg>',
    skew: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5h12l-4 14H4z"/></svg>',
    ease: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19c5 0 5-14 16-14"/><circle cx="4" cy="19" r="1.4" fill="currentColor"/><circle cx="20" cy="5" r="1.4" fill="currentColor"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12h6"/><path d="M9 8H7a4 4 0 0 0 0 8h2"/><path d="M15 8h2a4 4 0 0 1 0 8h-2"/></svg>',
    path: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18c4-10 12-2 16-12"/><circle cx="4" cy="18" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="11.3" r="1.8" fill="currentColor" stroke="none"/><circle cx="20" cy="6" r="1.8" fill="currentColor" stroke="none"/></svg>',
  };
  const MT_MODES = ['move', 'rotate', 'scale', 'skew'];
  const ALL_MT_MODES = ['move', 'rotate', 'scale', 'skew', 'anchor'];
  const MT_TITLES = { move: 'Move', rotate: 'Rotate', scale: 'Scale', skew: 'Skew', anchor: 'Anchor point' };
  const MT_PROPS = { move: ['x', 'y', 'z'], rotate: ['rotation', 'rotationX', 'rotationY'], scale: ['scale', 'scaleX', 'scaleY'], skew: ['skewX', 'skewY'], anchor: [] };
  FM._mtProps = MT_PROPS;
  const MT_PRIMARY = { move: ['x', 'y'], rotate: ['rotation'], scale: ['scale'], skew: ['skewX', 'skewY'], anchor: [] };
  const MT_SWEEP_STATIC = { move: 1, scale: 1, skew: 1, rotate: 0, anchor: 0 };
  const MT_DEF = { x: 0, y: 0, z: 0, rotation: 0, rotationX: 0, rotationY: 0, scale: 1, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0, anchorX: 0.5, anchorY: 0.5 };
  function magnetOn() { return !(FM.perform && FM.perform.isRecording()) && (!(FM.timeline && FM.timeline.isSnapping) || FM.timeline.isSnapping()); }
  FM._magnetOn = magnetOn;
  function mtEval(layer, key) { const p = layer.transform[key]; return p == null ? MT_DEF[key] : FM.evalProp(p, FM.time); }
  function mtSet(layer, key, v) { FM.setTransform(layer, key, v, FM.time); FM.requestRender(); if (FM.timeline) FM.timeline.updatePlayhead(); }
  function mtSetXY(layer, key, v, typed) {
    if (typed) { mtSet(layer, key, v); return; }
    let target = null;
    if (FM.snapAxis && magnetOn()) { const s = FM.snapAxis(layer, key, v, 8); v = s.v; if (s.hit) target = s.target; }
    if (FM.showAlignGuide) FM.showAlignGuide(key === 'x' ? target : null, key === 'y' ? target : null);
    mtSet(layer, key, Math.round(v));
  }
  let _vboxFitGen = 0;
  window.addEventListener('resize', () => { _vboxFitGen++; });
  const _vboxRO = (typeof ResizeObserver === 'function') ? new ResizeObserver(entries => {
    entries.forEach(en => {
      const v = en.target;
      if (!v.isConnected) { _vboxRO.unobserve(v); v._fitWatched = false; v._fitFor = null; return; }
      if (v._refitIfResized) v._refitIfResized();
    });
  }) : null;
  function mtVBox(labelText, getVal, setVal, opts) {
    opts = opts || {}; const dp = opts.dp != null ? opts.dp : 1;
    const box = el('div', 'mt-vbox');
    const val = el('div', 'mt-vbox-val');
    val.tabIndex = 0;
    val.setAttribute('role', 'spinbutton');
    val.setAttribute('aria-label', labelText);
    if (Number.isFinite(opts.min)) val.setAttribute('aria-valuemin', String(opts.min));
    if (Number.isFinite(opts.max)) val.setAttribute('aria-valuemax', String(opts.max));
    const lab = el('div', 'mt-vbox-lab', labelText);
    const selKey = (opts.kfKey && opts.layer) ? ('tf:' + opts.kfKey) : null;
    const selectable = !!(selKey && kfInScope(opts.layer, selKey));
    if (opts.axis) {
      lab.classList.add('mt-vbox-axis');
      const axisOn = (FM._mtAxis || 'xy') === opts.axis;
      box.classList.add(axisOn ? 'mt-axis-on' : 'mt-axis-off');
      if (axisOn) lab.classList.add('on');
    }
    if (selectable) {
      const on = kfIsSel(opts.layer, selKey);
      lab.classList.add('kf-selectable');
      if (on) lab.classList.add('kf-sel');
      lab.setAttribute('role', 'button');
      lab.setAttribute('aria-pressed', String(on));
      lab.tabIndex = 0;
      lab.title = (on ? 'Editing ' + labelText + '. Tap to deselect' : 'Select ' + labelText)
        + (opts.axis ? (opts.axis === 'z' ? ' (and edit Z on the pad)' : ' (and edit X/Y on the pad)') : '')
        + '. Its keyframes become the ones you edit';
    } else if (opts.axis) {
      lab.title = opts.axis === 'z' ? 'Edit Z (depth) on the pad' : 'Edit X and Y on the pad';
    }
    if (opts.axis || selectable) {
      const onName = e => {
        e.stopPropagation();
        let axisChanged = false;
        if (opts.axis && (FM._mtAxis || 'xy') !== opts.axis) { FM._mtAxis = opts.axis; axisChanged = true; }
        if (selectable) kfSetSel(opts.layer, selKey, axisChanged ? 'on' : 'toggle');
        else FM.inspector.refresh();
      };
      lab.addEventListener('click', onName);
      if (selectable) lab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onName(e); } });
    }
    const fmtS = () => round(getVal(), dp).toFixed(dp) + (opts.unit || '');
    const fitKey = s => s.replace(/\d/g, '0') + '\u0000' + _vboxFitGen;
    const fitVal = () => {
      val._fitFor = null;
      val.style.fontSize = '';
      const room = val.clientWidth;
      if (!room) { if (!val._fitQueued) { val._fitQueued = true; requestAnimationFrame(() => { val._fitQueued = false; if (val.isConnected && val.clientWidth) fitVal(); }); } return; }
      const words = val.textContent;
      val._fitFor = fitKey(words);
      val._fitRoom = room;
      if (_vboxRO && !val._fitWatched) { val._fitWatched = true; _vboxRO.observe(val); }
      setWords(val, words.replace(/\d/g, '0'));
      if (val.scrollWidth > room) {
        const cs = getComputedStyle(val);
        const inner = room - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const rg = document.createRange(); rg.selectNodeContents(val);
        const textW = rg.getBoundingClientRect().width;
        if (textW > 0 && inner > 0) val.style.fontSize = Math.max(10, Math.floor(parseFloat(cs.fontSize) * inner / textW * 10) / 10) + 'px';
      }
      setWords(val, words);
    };
    val._refitIfResized = () => { const w = val.clientWidth; if (w && w !== val._fitRoom && !val.isContentEditable) fitVal(); };
    const refresh = () => {
      const s = fmtS(), typing = val.isContentEditable, fitted = !typing && val._fitFor === fitKey(s);
      if (fitted && val.textContent === s) return;
      val.setAttribute('aria-valuenow', String(round(getVal(), dp)));
      val.setAttribute('aria-valuetext', s);
      if (typing) return;
      setWords(val, s);
      if (!fitted) fitVal();
    };
    refresh(); box.appendChild(val); box.appendChild(lab);
    if (opts.kfKey && opts.layer) {
      const kL = opts.layer, kKey = opts.kfKey;
      const kf = el('button', 'mt-vbox-kf');
      kf.type = 'button';
      kf.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .8 9.2 5 5 9.2.8 5z"/></svg>';
      const on = FM.hasKeyframeAt(kL.transform[kKey], FM.time);
      if (on) kf.classList.add('on');
      else if (FM.isAnimated(kL.transform[kKey])) kf.classList.add('anim');
      kf.title = (on ? 'Remove the ' : 'Add a ') + labelText + ' keyframe at the playhead';
      keyframeName(kf, labelText, () => kL.transform[kKey]);
      kf.addEventListener('click', (e) => {
        e.stopPropagation();
        if (kL.transform[kKey] == null) kL.transform[kKey] = MT_DEF[kKey];
        FM.toggleKeyframe(kL, kKey, FM.time);
        FM.requestRender();
        if (FM.timeline) FM.timeline.rebuild();
        FM.inspector.refresh();
        commitH();
      });
      box.appendChild(kf);
    }
    const clamp = mkClamp(opts.min, opts.max);
    let drag = null;
    const gest = scrubGesture(getVal, setVal, clamp);
    const applyDx = (dx) => {
      const alive = gest.apply(dx * (opts.scrub || 1));
      refresh(); if (opts.onScrub) opts.onScrub();
      return alive;
    };
    const glide = attachGlide(val, applyDx, () => { gest.end(); commitH(); if (drag && !drag.moved) return; FM.inspector.refresh(); });
    const otherBoxFinger = e => !!(drag && drag.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && val.hasPointerCapture && val.hasPointerCapture(drag.pid));
    val.addEventListener('pointerdown', e => { if (otherBoxFinger(e)) { e.preventDefault(); return; } if (val.isContentEditable) { glide.cancelDrag(); return; } drag = { x: e.clientX, moved: false, pid: e.pointerId, kind: e.pointerType }; gest.begin(); try { val.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
    val.addEventListener('pointermove', e => {
      if (!drag || otherBoxFinger(e)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { const moved = drag.moved; drag = null; glide.cancelDrag(); if (moved) { commitH(); FM.inspector.refresh(); } return; }
      const dx = e.clientX - drag.x; drag.x = e.clientX;
      if (!drag.moved && Math.abs(dx) > 2) drag.moved = true;
      if (drag.moved && dx) applyDx(dx);
    });
    val.addEventListener('pointerup', e => {
      if (!drag || otherBoxFinger(e)) return;
      const moved = drag.moved;
      if (!moved) glide.cancelDrag();
      drag = null;
      try { val.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) return;
      if (opts.axis) FM._mtAxis = opts.axis;
      startEdit();
    });
    val.addEventListener('pointercancel', e => { if (!drag || otherBoxFinger(e)) return; const moved = drag.moved; drag = null; glide.cancelDrag(); try { val.releasePointerCapture(e.pointerId); } catch (_) {} if (moved) { commitH(); FM.inspector.refresh(); } });
    const typed = fn => (FM.perform && FM.perform.exactly ? FM.perform.exactly(fn) : fn());
    function startEdit() {
      val.contentEditable = 'true'; val.classList.add('editing'); val.textContent = String(round(getVal(), dp)); val.focus(); const was = val.textContent;
      const r = document.createRange(); r.selectNodeContents(val); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      const finish = commit => { val.removeEventListener('blur', onBlur); val.removeEventListener('keydown', onKey); val.contentEditable = 'false'; val.classList.remove('editing'); if (commit && val.textContent !== was) { const n = parseFloat(val.textContent); if (!isNaN(n)) { typed(() => setVal(clamp(n), true)); commitH(); } } refresh(); FM.inspector.refresh(); };
      const onBlur = () => finish(true);
      const onKey = e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } };
      val.addEventListener('blur', onBlur); val.addEventListener('keydown', onKey);
    }
    val.addEventListener('keydown', e => {
      if (val.isContentEditable) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation();
        if (opts.axis) FM._mtAxis = opts.axis;
        startEdit();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        const step = Math.pow(10, -dp) * (e.shiftKey ? 10 : 1);
        typed(() => setVal(clamp(getVal() + (e.key === 'ArrowUp' ? step : -step)), true));
        refresh();
        if (opts.onScrub) opts.onScrub();
        commitH();
      }
    });
    box._refresh = refresh; return box;
  }
  const MT_TAPE_TOP = 100000;
  function mtTape(getVal, setVal, onChange, lim, t) {
    const per = t.per || 1, now = () => { const v = Math.round(getVal() * per * 1e6) / 1e6; return isFinite(v) ? v : 0; };
    const strip = tickStrip({
      min: lim.min * per, max: Math.max(lim.max != null ? lim.max * per : MT_TAPE_TOP, now()), step: 1, unit: t.unit, dflt: t.dflt, q: t.q || 0,
      read: now, apply: v => { setVal(v / per); if (onChange) onChange(); }, release: () => { commitH(); if (onChange) onChange(); }
    });
    rulerV2Strip(strip, null, {
      label: t.label, fine: t.fine,
      type: () => { const b = t.box && t.box(), n = b && b.querySelector('.mt-vbox-val'); if (n) n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }
    });
    const put = strip._sync; strip._sync = v => put(FM.perform && FM.perform.shares && FM.perform.shares() ? now() : v);
    const host = el('div', 'mt-tape'); host.appendChild(strip);
    host._refresh = () => { const v = now(), V = strip._v2; if (V && V.hit.getAttribute('aria-valuenow') === String(v)) return; strip._sync(v); if (V) V.again(); };
    return host;
  }
  const mtTapeTenth = side => 1 / Math.max(1, Math.floor(side / 10));
  function mtScrub(getVal, setVal, scrub, onChange, lim, tape) {
    if (tape && frameLook()) return mtTape(getVal, setVal, onChange, lim, tape);
    const strip = el('div', 'mt-scrub'); strip.appendChild(el('div', 'mt-scrub-ticks')); strip.appendChild(el('div', 'mt-scrub-mid'));
    let drag = null, offset = 0;
    const paint = () => { strip.style.backgroundPositionX = offset + 'px, ' + offset + 'px'; };
    const gest = scrubGesture(getVal, setVal, lim ? mkClamp(lim.min, lim.max) : null);
    const applyDx = (dx) => {
      const alive = gest.apply(dx * scrub);
      if (alive) { offset += dx; paint(); }
      if (onChange) onChange();
      return alive;
    };
    const glide = attachGlide(strip, applyDx, () => { gest.end(); commitH(); if (onChange) onChange(); });
    const otherScrubFinger = e => !!(drag && drag.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== drag.pid && strip.hasPointerCapture && strip.hasPointerCapture(drag.pid));
    strip.addEventListener('pointerdown', e => {
      if (otherScrubFinger(e)) { e.preventDefault(); return; }
      drag = { x: e.clientX, pid: e.pointerId, kind: e.pointerType }; gest.begin();
      try { strip.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    strip.addEventListener('pointermove', e => {
      if (!drag || otherScrubFinger(e)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { drag = null; glide.cancelDrag(); commitH(); if (onChange) onChange(); return; }
      const dx = e.clientX - drag.x; drag.x = e.clientX;
      if (dx) applyDx(dx);
    });
    strip.addEventListener('pointerup', e => { if (!drag || otherScrubFinger(e)) return; drag = null; try { strip.releasePointerCapture(e.pointerId); } catch (_) {} });
    strip.addEventListener('pointercancel', e => { if (!drag || otherScrubFinger(e)) return; drag = null; glide.cancelDrag(); try { strip.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); if (onChange) onChange(); });
    return strip;
  }
  let _szLock = true, _szEdge = false;
  const ES_ICONS = {
    center: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="1.5"/><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/></svg>',
    edge:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="1.5"/><circle cx="6.6" cy="6.6" r="2" fill="currentColor" stroke="none"/><path d="M11 6.6h9M6.6 11v9"/></svg>',
    crop:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 2v13a2 2 0 0 0 2 2h13M2 7h13a2 2 0 0 1 2 2v13"/></svg>',
  };
  function canvasMark() {
    const P = (FM.scene && FM.scene.project) || {}, r = Math.max(.5, Math.min(2, (P.width || 9) / (P.height || 16)));
    const w = r > 1 ? 19 : 19 * r, h = r > 1 ? 19 / r : 19, x = 12 - w / 2, y = 12 - h / 2, p = (a, b) => (x + w * a).toFixed(2) + ' ' + (y + h * b).toFixed(2);
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="2"/>' +
      '<path d="M' + p(.04, .74) + 'L' + p(.36, .5) + 'L' + p(.6, .7) + 'L' + p(.76, .59) + 'L' + p(.96, .75) + '"/>' +
      '<circle cx="' + (x + w * .66).toFixed(2) + '" cy="' + (y + h * .27).toFixed(2) + '" r="1.3"/></svg>';
  }
  function cropMediaOf(layer) { const m = FM.media && FM.media.get(layer.id); return (m && m.width && m.height) ? m : null; }
  const DSRC_SEEK = new WeakMap();
  function ensureCrop(layer) { const m = cropMediaOf(layer); if (!m) return null; if (!layer.crop) layer.crop = { x: 0, y: 0, w: m.width, h: m.height }; return m; }
  function writeCropRect(layer, r) {
    if (!ensureCrop(layer)) { layer.crop = { x: r.x, y: r.y, w: r.w, h: r.h }; return; }
    ['x', 'y', 'w', 'h'].forEach(k => FM.setProp(layer.crop, k, r[k], FM.time));
  }
  function cropToggles(layer) {
    const top = el('div', 'es-toprow');
    const aspectBtn = el('button', 'es-toggle es-aspect' + (_szLock ? ' on' : ''));
    aspectBtn.innerHTML = frameLinkIcon(_szLock, MT_ICONS.link);
    aspectBtn.title = _szLock ? 'Aspect Ratio Locked: the crop keeps its ratio' : 'Resize Freely: crop each side on its own';
    aspectBtn.addEventListener('click', () => { _szLock = !_szLock; if (FM.toast) FM.toast(_szLock ? 'Aspect Ratio Locked' : 'Resize Freely'); FM.inspector.refresh(); });
    const originBtn = el('button', 'es-toggle' + (_szEdge ? '' : ' on'));
    originBtn.innerHTML = _szEdge ? ES_ICONS.edge : ES_ICONS.center;
    originBtn.title = _szEdge ? 'Size from edge: the crop grows from the top-left corner' : 'Size from centre: the crop grows around the middle';
    originBtn.addEventListener('click', () => { _szEdge = !_szEdge; if (FM.toast) FM.toast(_szEdge ? 'Size from edge' : 'Size from centre'); FM.inspector.refresh(); });
    top.appendChild(aspectBtn); top.appendChild(originBtn);
    return top;
  }
  FM._inspectorCropToggles = cropToggles;
  function mediaSizePanel(layer, body) {
    const m = cropMediaOf(layer);
    if (!m) { body.appendChild(el('div', 'insp-hint', 'No picture to crop')); return; }
    const MW = m.width, MH = m.height;
    const CK = ['w', 'h', 'x', 'y'];
    const def = k => (k === 'w' ? MW : k === 'h' ? MH : 0);

    const panel = el('div', 'mt-panel es-media');
    const row = el('div', 'es-body');
    const lookOn = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
    const lookPhone = lookOn && !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
    const left = el('div', 'mt-rail mt-rail-left');
    const anim = !!layer.crop && CK.some(k => FM.isAnimated(layer.crop[k]));
    const onHere = !!layer.crop && CK.some(k => FM.hasKeyframeAt(layer.crop[k], FM.time));
    const kfBtn = el('button', 'mt-kf' + (anim ? ' active' : '') + (onHere ? ' here' : ''), '◆');
    kfBtn.title = onHere ? 'Remove crop keyframe at playhead' : 'Keyframe the crop at the playhead';
    keyframeName(kfBtn, 'Crop', () => CK.map(k => layer.crop && layer.crop[k]));
    kfBtn.addEventListener('click', () => {
      ensureCrop(layer);
      CK.forEach(k => { if (layer.crop[k] == null) layer.crop[k] = def(k); });
      const has = CK.some(k => FM.hasKeyframeAt(layer.crop[k], FM.time));
      CK.forEach(k => { const kh = FM.hasKeyframeAt(layer.crop[k], FM.time); if ((!has && !kh) || (has && kh)) FM.toggleProp(layer.crop, k, FM.time, def(k)); });
      FM.requestRender(); if (FM.timeline) FM.timeline.rebuild(); FM.inspector.refresh(); commitH();
    });
    left.appendChild(kfBtn);
    const cropReady = !!layer.crop;
    const easeBtn = el('button', 'mt-ease' + (cropReady ? '' : ' mt-dim')); easeBtn.innerHTML = MT_ICONS.ease;
    easeBtn.title = cropReady ? 'Easing curve' : 'Keyframe the crop first (tap ◆), then shape its easing here';
    if (!cropReady) easeBtn.style.opacity = '0.38';
    easeBtn.addEventListener('click', () => {
      if (!layer.crop) { if (FM.toast) FM.toast('Keyframe the crop first (tap ◆), then shape its easing here', 2400); return; }
      FM._cropEasing = true; FM.inspector.refresh();
    });
    left.appendChild(easeBtn);
    row.appendChild(left);
    const headTools = (lookPhone || (lookOn && fullWanted())) && root ? root.querySelector(':scope > .cat-head-row > .es-toprow') : null;
    if (headTools) headTools.prepend(kfBtn, easeBtn);
    const cur = () => FM.cropOf(layer, FM.time);
    const getW = () => Math.round(cur().w), getH = () => Math.round(cur().h);
    let boxW, boxH, keptSync = null, tapeSync = null;
    const syncAll = () => { if (boxW) boxW._refresh(); if (boxH) boxH._refresh(); if (tapeSync) tapeSync(); if (keptSync) keptSync(); FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); };
    let lockR = null;
    function resizeCrop(axis, V) {
      ensureCrop(layer);
      const c = cur(); let nw = c.w, nh = c.h;
      if (lockR == null) lockR = (c.w > 0 && c.h > 0) ? (c.h / c.w) : (MW > 0 ? MH / MW : 1);
      if (axis === 'w') { nw = Math.max(1, Math.min(MW, Math.round(V))); if (_szLock) nh = Math.max(1, Math.min(MH, Math.round(nw * lockR))); }
      else { nh = Math.max(1, Math.min(MH, Math.round(V))); if (_szLock) nw = Math.max(1, Math.min(MW, Math.round(nh / lockR))); }
      let nx, ny;
      if (_szEdge) { nx = c.x; ny = c.y; }
      else { nx = Math.round(c.x + c.w / 2 - nw / 2); ny = Math.round(c.y + c.h / 2 - nh / 2); }
      nx = Math.max(0, Math.min(MW - nw, nx)); ny = Math.max(0, Math.min(MH - nh, ny));
      FM.setProp(layer.crop, 'w', nw, FM.time); FM.setProp(layer.crop, 'h', nh, FM.time);
      FM.setProp(layer.crop, 'x', nx, FM.time); FM.setProp(layer.crop, 'y', ny, FM.time);
    }
    boxW = mtVBox('Width', getW, v => resizeCrop('w', v), { dp: 0, min: 1, max: MW, onScrub: syncAll });
    boxH = mtVBox('Height', getH, v => resizeCrop('h', v), { dp: 0, min: 1, max: MH, onScrub: syncAll });
    const center = el('div', 'mt-center');
    const boxes = el('div', 'es-boxes'); boxes.appendChild(boxW);
    if (lookOn) {
      const lk = el('button', 'es-link' + (_szLock ? ' on' : ''));
      lk.type = 'button'; lk.innerHTML = frameLinkIcon(_szLock, MT_ICONS.link);
      lk.title = _szLock ? 'Width and height linked: the crop keeps its ratio' : 'Width and height apart: crop each side on its own';
      lk.setAttribute('aria-pressed', _szLock ? 'true' : 'false');
      lk.addEventListener('click', () => { _szLock = !_szLock; if (FM.toast) FM.toast(_szLock ? 'Aspect Ratio Locked' : 'Resize Freely'); FM.inspector.refresh(); });
      boxes.appendChild(lk);
    }
    boxes.appendChild(boxH);
    center.appendChild(boxes);
    const control = el('div', 'mt-control');
    const rateW = Math.max(0.25, MW / 1400), rateH = Math.max(0.25, MH / 1400);
    const tapeW = { label: _szLock ? 'Width and height together' : 'Width', unit: 'px', fine: 1, box: () => boxW }, tapeH = { label: 'Height', unit: 'px', fine: 1, box: () => boxH };
    if (_szLock) {
      control.appendChild(mtScrub(getW, v => resizeCrop('w', v), rateW, syncAll, { min: 1, max: MW }, tapeW));
    } else {
      control.classList.add('mt-control-dual');
      control.appendChild(mtScrub(getW, v => resizeCrop('w', v), rateW, syncAll, { min: 1, max: MW }, tapeW));
      control.appendChild(mtScrub(getH, v => resizeCrop('h', v), rateH, syncAll, { min: 1, max: MH }, tapeH));
    }
    tapeSync = () => control.querySelectorAll(':scope > .mt-tape').forEach(t => t._refresh());
    center.appendChild(control);
    const tools = el('div', 'es-crop-tools');
    const openFree = () => { leaveFxBrowser(); if (FM.cropTool) FM.cropTool.start(layer.id); };
    const freeBtn = el('button', 'btn es-freecrop'); freeBtn.innerHTML = ES_ICONS.crop + '<span>Free crop</span>';
    freeBtn.title = 'Drag a crop box directly on the video';
    freeBtn.addEventListener('click', openFree);
    tools.appendChild(freeBtn);
    const canvasBtn = el('button', 'btn es-cropcanvas');
    canvasBtn.innerHTML = canvasMark() + '<span>Crop to canvas</span>';
    canvasBtn.title = 'Crop to the project’s shape, centred, so the layer fills the canvas with no bars';
    canvasBtn.addEventListener('click', () => {
      const P = FM.scene && FM.scene.project;
      writeCropRect(layer, FM.cropToCanvasRect(MW, MH, P && P.width, P && P.height));
      FM.requestRender();
      if (FM.canvasEdit) FM.canvasEdit.update();
      FM.inspector.refresh();
      commitH();
    });
    tools.appendChild(canvasBtn);
    const cr0 = cur();
    if (!(cr0.w >= MW - 0.5 && cr0.h >= MH - 0.5)) {
      const resetBtn = el('button', 'btn es-cropreset', 'Reset');
      if (lookOn) resetBtn.innerHTML = FRAME_ICO.corners + '<span>Reset</span>';
      resetBtn.title = 'Show the whole frame again';
      resetBtn.addEventListener('click', () => { writeCropRect(layer, { x: 0, y: 0, w: MW, h: MH }); FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); FM.inspector.refresh(); commitH(); });
      tools.appendChild(resetBtn);
    }
    center.appendChild(tools);
    const follow = () => { if (layer._cropEditing) return; boxW._refresh(); boxH._refresh(); if (tapeSync) tapeSync(); if (keptSync) keptSync(); };
    FM.inspector.syncTransform = () => { if (document.contains(panel)) follow(); };
    if (lookOn && fullWanted()) {
      const box = el('div', 'es-dsrc'), src = el('div', 'es-src'), kept = el('b', 'es-kept');
      box.title = 'Free crop'; box.tabIndex = 0;
      box.setAttribute('role', 'button'); box.setAttribute('aria-label', 'Free crop. The whole clip, with the kept area');
      box.addEventListener('click', openFree);
      box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openFree(); } });
      src.style.aspectRatio = MW + ' / ' + MH;
      src.style.width = 'min(calc(100% - 24px), ' + (Math.round(274 * MW / MH * 100) / 100) + 'px)';
      const cv = document.createElement('canvas');
      cv.height = Math.max(1, Math.min(Math.round(MH), 548)); cv.width = Math.max(1, Math.round(cv.height * MW / MH));
      const paint = () => { try { const g2 = cv.getContext('2d'); if (g2 && m.el) { g2.clearRect(0, 0, cv.width, cv.height); g2.drawImage(m.el, 0, 0, cv.width, cv.height); } } catch (e) {} };
      paint();
      if (m.el && typeof m.el.addEventListener === 'function') {
        if (m.kind === 'video') {
          if (m.el.readyState < 2) m.el.addEventListener('loadeddata', paint, { once: true });
          const was1286 = DSRC_SEEK.get(m.el); if (was1286) m.el.removeEventListener('seeked', was1286);
          const onSeek = () => { if (!cv.isConnected) { m.el.removeEventListener('seeked', onSeek); if (DSRC_SEEK.get(m.el) === onSeek) DSRC_SEEK.delete(m.el); return; } paint(); follow(); };
          DSRC_SEEK.set(m.el, onSeek); m.el.addEventListener('seeked', onSeek);
        } else if (m.el.complete === false) m.el.addEventListener('load', paint, { once: true });
      }
      keptSync = () => {
        const c = cur(), pc = (v, of) => (Math.max(0, Math.min(1, v / of)) * 100) + '%';
        kept.style.left = pc(c.x, MW); kept.style.top = pc(c.y, MH); kept.style.width = pc(c.w, MW); kept.style.height = pc(c.h, MH);
      };
      keptSync();
      src.append(cv, kept); box.appendChild(src);
      center.prepend(box);
    }
    row.appendChild(center);
    panel.appendChild(row);
    body.appendChild(panel);
  }
  const PEP_ICONS = {
    curve: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 17c5-10 13-10 18 0"/><circle cx="12" cy="9.5" r="2.2" fill="currentColor" stroke="none"/></svg>',
    corner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18 12 7l8 11"/><rect x="9.8" y="4.8" width="4.4" height="4.4" fill="currentColor" stroke="none"/></svg>',
    del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/></svg>',
  };
  function cloneSubs(s) { return (Array.isArray(s) ? s : []).map(pl => (Array.isArray(pl) ? pl : []).map(p => Array.isArray(p) ? p.slice() : p)); }
  function toggleShapeSubsKf(layer, t) {
    const cur = cloneSubs(FM.evalShapeSubs ? FM.evalShapeSubs(layer, t) : []);
    const p = layer.subs;
    if (!p || Array.isArray(p)) {
      if (!cur.length) { if (FM.toast) FM.toast('This shape has no points to animate'); return; }
      layer.subs = { kf: [{ t: t, v: cur, e: 'linear' }] };
      layer.points = null;
      return;
    }
    if (!Array.isArray(p.kf)) return;
    const hit = p.kf.find(k => Math.abs(k.t - t) < FM._halfFrame());
    if (hit) { p.kf = p.kf.filter(k => k !== hit); if (!p.kf.length) layer.subs = cloneSubs(hit.v); return; }
    p.kf.push({ t: t, v: cur, e: 'linear' }); p.kf.sort((a, b) => a.t - b.t);
  }

  function editPointsTools(layer, body) {
    const pe = FM.pointEdit;
    const panel = el('div', 'mt-panel pep-panel');
    const left = el('div', 'mt-rail mt-rail-left');
    const subsAnim = !!(FM.isAnimated && FM.isAnimated(layer.subs));
    const subsHere = subsAnim && FM.hasKeyframeAt(layer.subs, FM.time);
    const kfBtn = el('button', 'mt-kf' + (subsAnim ? ' active' : '') + (subsHere ? ' here' : ''), '◆');
    keyframeName(kfBtn, 'Points', () => layer.subs);
    kfBtn.title = subsHere ? 'Remove the point keyframe at the playhead'
      : subsAnim ? 'Keyframe these points at the playhead'
      : 'Animate the points: adds a keyframe at the playhead';
    kfBtn.addEventListener('click', () => {
      toggleShapeSubsKf(layer, FM.time);
      commitH(); FM.requestRender(); FM.inspector.refresh();
      if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    });
    left.appendChild(kfBtn);
    const curveBtn = el('button', 'pep-btn'); curveBtn.innerHTML = PEP_ICONS.curve; curveBtn.title = 'Curve: the outline flows smoothly through this point';
    const cornerBtn = el('button', 'pep-btn'); cornerBtn.innerHTML = PEP_ICONS.corner; cornerBtn.title = 'Corner: the outline bends hard at this point';
    const delBtn = el('button', 'pep-btn pep-del'); delBtn.innerHTML = PEP_ICONS.del; delBtn.title = 'Delete this point (double-tapping it on the canvas works too)';
    curveBtn.addEventListener('click', () => { pe.setSelSmooth(true); });
    cornerBtn.addEventListener('click', () => { pe.setSelSmooth(false); });
    delBtn.addEventListener('click', () => { pe.delSel(); });
    left.append(curveBtn, cornerBtn, delBtn);
    panel.appendChild(left);
    const center = el('div', 'mt-center');
    const values = el('div', 'mt-values');
    const bx = mtVBox('X', () => { const s = pe.getSel(); return s ? s.x : 0; }, v => { const s = pe.getSel(); if (s) pe.setSelPos(v, s.y); }, { dp: 1, scrub: 1 });
    const by = mtVBox('Y', () => { const s = pe.getSel(); return s ? s.y : 0; }, v => { const s = pe.getSel(); if (s) pe.setSelPos(s.x, v); }, { dp: 1, scrub: 1 });
    values.append(bx, by); center.appendChild(values);
    const pad = padMark(el('div', 'mt-trackpad'), 'Swipe here to move the point');
    const sens = ((FM.scene.project.width || 1080) / 300);
    let pd = null;
    const otherPtFinger = e => !!(pd && pd.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== pd.pid && pad.hasPointerCapture && pad.hasPointerCapture(pd.pid));
    pad.addEventListener('pointerdown', e => { if (otherPtFinger(e)) { e.preventDefault(); return; } pd = { x: e.clientX, y: e.clientY, pid: e.pointerId, ptype: e.pointerType }; try { pad.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
    pad.addEventListener('pointermove', e => {
      if (!pd || otherPtFinger(e)) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { pd = null; pe.commit(); return; }
      pe.moveSel((e.clientX - pd.x) * sens, (e.clientY - pd.y) * sens);
      pd.x = e.clientX; pd.y = e.clientY;
    });
    pad.addEventListener('pointerup', e => { if (!pd || otherPtFinger(e)) return; pd = null; try { pad.releasePointerCapture(e.pointerId); } catch (_) {} pe.commit(); });
    pad.addEventListener('pointercancel', e => { if (!pd || otherPtFinger(e)) return; pd = null; try { pad.releasePointerCapture(e.pointerId); } catch (_) {} pe.commit(); });
    center.appendChild(pad);
    if (!layer.stroke) layer.stroke = { enabled: false, width: 8, color: '#ffffff' };
    const stk = layer.stroke;
    if (layer.shape === 'path' && !layer.closed) {
      center.appendChild(rangeRow('Line width', () => FM.evalProp(stk.width, FM.time),
        v => { FM.setProp(stk, 'width', Math.max(1, v), FM.time); }, 1, 500, 1));
    }
    panel.appendChild(center);
    body.appendChild(panel);
    const paint = () => {
      const s = pe.getSel();
      curveBtn.classList.toggle('on', !!(s && s.smooth));
      cornerBtn.classList.toggle('on', !!(s && !s.smooth));
      bx._refresh(); by._refresh();
    };
    paint();
    if (FM._peChangeFn && pe.offChange) pe.offChange(FM._peChangeFn);
    FM._peChangeFn = kind => { if (!document.body.contains(panel)) return; if (kind === 'move') { bx._refresh(); by._refresh(); } else paint(); };
    pe.onChange(FM._peChangeFn);
  }
  let ptsTab = 'points', ptsFor = '';
  const PTS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const PTS_ICO = {
    smooth: PTS_SVG + '<path d="M3.5 18.5C6 10 18 10 20.5 18.5"/><circle cx="12" cy="12.1" r="2.3"/></svg>',
    corner: PTS_SVG + '<path d="M3.5 19 12 8.2 20.5 19"/><rect x="9.7" y="5.9" width="4.6" height="4.6" rx=".7"/></svg>',
  };
  function ptsDress(root, layer) {
    const pep = view === 'element' && shapeIA2rOn() ? root.querySelector(':scope > .cat-body > .pep-panel') : null;
    const back = pep && root.querySelector(':scope > .cat-back, :scope > .cat-head-row > .cat-back');
    if (!back) return;
    const body = pep.parentNode, pe = FM.pointEdit, open = layer.shape === 'path' && !layer.closed;
    if (ptsFor !== layer.id) { ptsFor = layer.id; ptsTab = 'points'; }
    const line = open && ptsTab === 'line', kf = pep.querySelector('.mt-kf'), more = body.querySelector('.insp-dmore');
    let head = root.querySelector(':scope > .cat-head-row');
    if (!head) { head = el('div', 'cat-head-row'); root.insertBefore(head, back); head.appendChild(back); }
    head.classList.add('pts-head'); body.classList.add('pts-body');
    const title = back.querySelector('.cat-back-t'), count = el('span', 'pts-n');
    if (open) {
      if (title) title.hidden = true;
      back.setAttribute('aria-label', 'Back'); back.classList.add('pts-back');
      const tabs = el('div', 'pts-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Points or line');
      [['points', 'Points'], ['line', 'Line']].forEach(k => {
        const on = (k[0] === 'line') === line, b = el('button', on ? 'on' : null, k[1]); b.type = 'button'; b.dataset.tab = k[0];
        b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.addEventListener('click', () => { if (ptsTab === k[0]) return; ptsTab = k[0]; FM.inspector.refresh(); const to = document.querySelector('#inspector .pts-tabs > button.on'); if (to) to.focus({ preventScroll: true }); });
        tabs.appendChild(b);
      });
      head.appendChild(tabs);
    } else { if (title) title.textContent = 'Points'; back.appendChild(count); }

    if (line) {
      const rows = Array.from(body.children).filter(e => e.classList.contains('fx-scrub-row')), box = el('div', 'pts-line');
      box.appendChild(kfNumRow(layer.stroke, 'width', 'Line width', 1, 60, 1, 8, 'px')); rows.forEach(r => box.appendChild(r));
      body.replaceChildren(box);
      if (more) { more.style.cssText = ''; more.classList.add('pts-more'); head.appendChild(more); }
      return;
    }
    if (kf) head.appendChild(kf);
    const keys = pep.querySelectorAll('.pep-btn'), curve = keys[0], corner = keys[1], del = keys[2], pad = pep.querySelector('.mt-trackpad'), xy = pep.querySelector('.mt-values');
    const row = el('div', 'pts-row'), seg = el('div', 'pts-seg'), well = el('div', 'pts-well');
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Point type');
    [[curve, 'smooth', 'Smooth'], [corner, 'corner', 'Corner']].forEach(k => { k[0].type = 'button'; k[0].innerHTML = PTS_ICO[k[1]] + '<span>' + k[2] + '</span>'; k[0].removeAttribute('title'); k[0].setAttribute('role', 'radio'); seg.appendChild(k[0]); });
    del.type = 'button'; del.textContent = 'Delete'; del.removeAttribute('title');
    row.append(seg, del); xy.classList.add('pts-xy'); well.append(pad, xy);
    pep.classList.remove('mt-panel'); pep.classList.add('pts-panel'); pep.replaceChildren(row, well);
    body.replaceChildren(pep);
    const paint = () => {
      const s = pe.getSel(), subs = FM.evalShapeSubs ? FM.evalShapeSubs(layer, FM.time) || [] : [], n = subs.reduce((a, p) => a + (Array.isArray(p) ? p.length : 0), 0);
      [[curve, !!(s && s.smooth)], [corner, !!(s && !s.smooth)]].forEach(k => { k[0].setAttribute('aria-checked', k[1] ? 'true' : 'false'); k[0].disabled = !s; });
      del.disabled = !s; count.textContent = n + (n === 1 ? ' point' : ' points');
    };
    paint();
    if (FM._ptsChangeFn && pe.offChange) pe.offChange(FM._ptsChangeFn);
    FM._ptsChangeFn = kind => { if (kind !== 'move' && document.body.contains(pep)) paint(); };
    pe.onChange(FM._ptsChangeFn);
  }

  function moveTransformPanel(layer) {
    const mode = ALL_MT_MODES.indexOf(FM._mtMode) >= 0 ? FM._mtMode : 'move';
    const panel = el('div', 'mt-panel');
    const refreshables = [];
    const syncFns = [];
    const refreshAllBoxes = () => refreshables.forEach(b => b._refresh && b._refresh());
    const left = el('div', 'mt-rail mt-rail-left');
    const props = MT_PROPS[mode];
    const _selK = (kfSel && kfSel.layerId === layer.id && /^tf:/.test(kfSel.key || '')) ? kfSel.key.slice(3) : null;
    const scoped = (_selK && props.indexOf(_selK) >= 0) ? [_selK] : null;
    const stateProps = scoped || props;
    const anyAnim = stateProps.some(k => FM.isAnimated(layer.transform[k]));
    const litProps = (function () {
      const p = stateProps.filter(k => MT_PRIMARY[mode] && MT_PRIMARY[mode].indexOf(k) >= 0);
      return p.length ? p : stateProps;
    })();
    const hasKey = k => FM.hasKeyframeAt(layer.transform[k], FM.time), keyed = litProps.filter(hasKey);
    const onHere = litProps.length > 0 && keyed.length === litProps.length, half = !onHere && keyed.length > 0;
    const halfSays = () => 'Only ' + litProps.filter(hasKey).map(k => k.slice(-1).toUpperCase()).join(' and ') + ' has a keyframe here. Add the other one';
    const kfBtn = el('button', 'mt-kf' + (anyAnim ? ' active' : '') + (onHere ? ' here' : half ? ' half' : ''), '◆');
    keyframeName(kfBtn, { move: 'Position', rotate: 'Rotation', scale: 'Scale', skew: 'Skew' }[mode] || mode, () => litProps.map(k => layer.transform[k]), halfSays);
    kfBtn.title = onHere ? 'Remove keyframe at playhead' : half ? halfSays() : 'Add a keyframe at the playhead';
    kfBtn.addEventListener('click', () => {
      const selK = (kfSel && kfSel.layerId === layer.id && /^tf:/.test(kfSel.key || '')) ? kfSel.key.slice(3) : null;
      const only = (selK && props.indexOf(selK) >= 0) ? [selK] : null;
      const primary = props.filter(k => MT_PRIMARY[mode].indexOf(k) >= 0);
      const judge = only || (primary.length ? primary : props);
      const add = !judge.every(k => FM.hasKeyframeAt(layer.transform[k], FM.time));
      const usable = only ? only : (add
        ? props.filter(k => MT_PRIMARY[mode].indexOf(k) >= 0 || FM.isAnimated(layer.transform[k])
                            || (MT_SWEEP_STATIC[mode] && layer.transform[k] != null && layer.transform[k] !== MT_DEF[k]))
        : props);
      usable.forEach(k => {
        if (layer.transform[k] == null) layer.transform[k] = MT_DEF[k];
        const has = FM.hasKeyframeAt(layer.transform[k], FM.time);
        if (add && !has) FM.toggleKeyframe(layer, k, FM.time);
        else if (!add && has) FM.toggleKeyframe(layer, k, FM.time);
      });
      FM.requestRender(); if (FM.timeline) FM.timeline.rebuild(); FM.inspector.refresh(); commitH();
    });
    let recBtn = null;
    if (props.length) {
      left.appendChild(kfBtn);
      if (FM.perform && FM.fullEditor()) { recBtn = FM.perform.button(layer); left.appendChild(recBtn); }
      const easeBtn = el('button', 'mt-ease'); easeBtn.innerHTML = MT_ICONS.ease; easeBtn.title = 'Easing curve';
      easeBtn.addEventListener('click', () => { if (FM.openEasingCurve) FM.openEasingCurve(layer, mode); });
      left.appendChild(easeBtn);
    }
    if (layer.type === 'video' && mode === 'move' && !layer.parent && FM.tracker) {
      const trk = el('button', 'mt-ease mt-track'); trk.innerHTML = MT_ICONS.track; trk.title = 'Auto-track a head / point (writes position keyframes you can then edit)';
      trk.addEventListener('click', () => { leaveFxBrowser(); FM.tracker.pick(layer); });
      left.appendChild(trk);
    }
    if (mode === 'move' && FM.motionPath) {
      const ready = !layer.parent && (FM.isAnimated(layer.transform.x) || FM.isAnimated(layer.transform.y));
      const active = ready && FM.motionPath.isActive && FM.motionPath.isActive();
      const mp = el('button', 'mt-ease mt-path' + (active ? ' on' : '') + (ready ? '' : ' mt-dim')); mp.innerHTML = MT_ICONS.path;
      if (!ready) mp.style.opacity = '0.38';
      mp.title = !ready ? 'Motion path: keyframe X/Y first' : active ? 'Close the motion path editor' : 'Motion path: edit the trajectory on the canvas';
      mp.addEventListener('click', () => {
        if (!ready) {
          if (FM.toast) FM.toast(layer.parent ? 'Motion path works on unparented layers. Unlink Parent first' : 'Keyframe X or Y first (tap ◆), then edit the path here', 2600);
          return;
        }
        if (FM.motionPath.isActive && FM.motionPath.isActive()) FM.motionPath.stop();
        else { leaveFxBrowser(); FM.motionPath.open(layer.id); }
        FM.inspector.refresh();
      });
      left.appendChild(mp);
    }
    const center = el('div', 'mt-center');
    const values = el('div', 'mt-values');
    const control = el('div', 'mt-control');
    center.appendChild(values); center.appendChild(control);

    if (mode === 'move') {
      const bx = mtVBox('X', () => mtEval(layer, 'x'), (v, typed) => mtSetXY(layer, 'x', v, typed), { dp: 1, scrub: 1, kfKey: 'x', layer: layer, axis: 'xy' });
      const by = mtVBox('Y', () => mtEval(layer, 'y'), (v, typed) => mtSetXY(layer, 'y', v, typed), { dp: 1, scrub: 1, kfKey: 'y', layer: layer, axis: 'xy' });
      const bz = mtVBox('Z', () => mtEval(layer, 'z'), v => mtSet(layer, 'z', Math.round(v)), { dp: 1, scrub: 2, kfKey: 'z', layer: layer, axis: 'z' });
      refreshables.push(bx, by, bz); values.append(bx, by, bz);
      if ((FM._mtAxis || 'xy') === 'z') {
        const zpad = el('div', 'mt-trackpad mt-zpad');
        zpad.appendChild(el('i', 'mt-zpad-arrow up'));
        zpad.setAttribute('role', 'group'); zpad.setAttribute('aria-label', 'Swipe up or down to change the Z position');
        zpad.appendChild(el('i', 'mt-zpad-arrow down'));
        const zsens = ((FM.scene.project.width || 1080) / 640) * 2;
        let zd = null;
        const otherZFinger = e => !!(zd && zd.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== zd.pid && zpad.hasPointerCapture && zpad.hasPointerCapture(zd.pid));
        zpad.addEventListener('pointerdown', e => {
          if (otherZFinger(e)) { e.preventDefault(); return; }
          zd = { y: e.clientY, iz: mtEval(layer, 'z'), pid: e.pointerId, ptype: e.pointerType };
          try { zpad.setPointerCapture(e.pointerId); } catch (_) {}
          e.preventDefault();
        });
        zpad.addEventListener('pointermove', e => {
          if (!zd || otherZFinger(e)) return;
          if (e.pointerType === 'mouse' && e.buttons === 0) { zd = null; commitH(); return; }
          mtSet(layer, 'z', Math.round(zd.iz + (e.clientY - zd.y) * zsens));
          refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update();
        });
        const zEnd = e => { if (!zd || otherZFinger(e)) return; zd = null; try { zpad.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); };
        zpad.addEventListener('pointerup', zEnd);
        zpad.addEventListener('pointercancel', zEnd);
        control.appendChild(zpad);
      } else {
      const pad = el('div', 'mt-trackpad');
      const padVRule = el('i', 'mt-pad-rule v'), padHRule = el('i', 'mt-pad-rule h');
      pad.appendChild(padVRule); pad.appendChild(padHRule);
      padMark(pad, 'Swipe here to move the layer. It snaps to the centre, the edges and earlier keyframes');
      let padLockSig = '';
      const showPadSnap = (hx, hy) => {
        pad.classList.toggle('snap-x', hx != null);
        pad.classList.toggle('snap-y', hy != null);
        const sig = (hx == null ? '-' : hx) + ',' + (hy == null ? '-' : hy);
        if (sig !== padLockSig) {
          padLockSig = sig;
          if ((hx != null || hy != null) && navigator.vibrate) { try { navigator.vibrate(8); } catch (err) {} }
        }
      };
      const sens = ((FM.scene.project.width || 1080) / 640);
      const snapT = (v, targets, thr) => {
        if (!magnetOn()) return null;
        let best = null, bd = thr;
        for (let i = 0; i < targets.length; i++) { const d = Math.abs(v - targets[i]); if (d < bd) { bd = d; best = targets[i]; } }
        return best;
      };
      const padFrame = () => {
        const t = FM.time;
        let ax = 0, ay = 0, sx = 1, sy = 1;
        if (layer.parent) {
          const pt = FM.canvasEdit && FM.canvasEdit._parentXform ? FM.canvasEdit._parentXform(layer, t, true) : null;
          const k = pt ? 1e-6 * Math.max(Math.abs(pt.a), Math.abs(pt.d)) : 0;
          const turned = !pt || !(pt.a != null) || Math.abs(pt.b) > k || Math.abs(pt.c) > k || !(Math.abs(pt.a) > 1e-6) || !(Math.abs(pt.d) > 1e-6);
          if (turned) return null;
          ax = pt.x; ay = pt.y; sx = pt.a; sy = pt.d;
        }
        if (layer.type === 'group' && FM.groupBounds) {
          const gb = FM.groupBounds(layer, FM.scene, t);
          if (gb) { ax += sx * (gb.x - mtEval(layer, 'x')); ay += sy * (gb.y - mtEval(layer, 'y')); }
        }
        return { ax: ax, ay: ay, sx: sx, sy: sy };
      };
      const padTargets = (fr, axis) => {
        const P = FM.scene.project, out = axis === 'x' ? [P.width / 2, 0, P.width] : [P.height / 2, 0, P.height];
        const p = layer.transform && layer.transform[axis], a = axis === 'x' ? fr.ax : fr.ay, s = axis === 'x' ? fr.sx : fr.sy;
        if (p && p.kf) p.kf.forEach(k => { const w = a + s * k.v; if (out.indexOf(w) < 0) out.push(w); });
        return out;
      };
      let pd = null;
      const otherPadFinger = e => !!(pd && pd.kind === 'touch' && e.pointerType === 'touch' && e.pointerId !== pd.pid && pad.hasPointerCapture && pad.hasPointerCapture(pd.pid));
      pad.addEventListener('pointerdown', e => {
        if (otherPadFinger(e)) { e.preventDefault(); return; }
        const fr = padFrame();
        pd = { x: e.clientX, y: e.clientY, ix: mtEval(layer, 'x'), iy: mtEval(layer, 'y'),
               fr: fr || { ax: 0, ay: 0, sx: 1, sy: 1 },
               tx: fr ? padTargets(fr, 'x') : [], ty: fr ? padTargets(fr, 'y') : [], pid: e.pointerId, kind: e.pointerType };
        try { pad.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault();
      });
      pad.addEventListener('pointermove', e => {
        if (!pd || otherPadFinger(e)) return;
        if (e.pointerType === 'mouse' && e.buttons === 0) { pd = null; commitH(); return; }
        const fr = pd.fr, thrX = 9 * sens * Math.abs(fr.sx), thrY = 9 * sens * Math.abs(fr.sy);
        const rx = pd.ix + (e.clientX - pd.x) * sens, ry = pd.iy + (e.clientY - pd.y) * sens;
        const hx = snapT(fr.ax + fr.sx * rx, pd.tx, thrX), hy = snapT(fr.ay + fr.sy * ry, pd.ty, thrY);
        mtSet(layer, 'x', Math.round(hx == null ? rx : (hx - fr.ax) / fr.sx)); mtSet(layer, 'y', Math.round(hy == null ? ry : (hy - fr.ay) / fr.sy));
        showPadSnap(hx, hy);
        if (FM.showAlignGuide) FM.showAlignGuide(hx, hy);
        refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update();
      });
      const padEnd = e => { if (!pd || otherPadFinger(e)) return; pd = null; try { pad.releasePointerCapture(e.pointerId); } catch (_) {} showPadSnap(null, null); commitH(); };
      pad.addEventListener('pointerup', padEnd);
      pad.addEventListener('pointercancel', padEnd);
      control.appendChild(pad);
      }
    } else if (mode === 'rotate') {
      const brot = mtVBox('Rotation', () => mtEval(layer, 'rotation'), v => mtSet(layer, 'rotation', v), { dp: 0, unit: '°', scrub: 0.5, kfKey: 'rotation', layer: layer, onScrub: () => { if (frameLook()) place(); } });
      const snap0 = v => (Math.abs(v) < 0.01 ? 0 : v);
      const btx = mtVBox('X Tilt', () => mtEval(layer, 'rotationX'), v => mtSet(layer, 'rotationX', snap0(v)), { dp: 0, unit: '°', scrub: 0.5, min: -180, max: 180, kfKey: 'rotationX', layer: layer });
      const bty = mtVBox('Y Tilt', () => mtEval(layer, 'rotationY'), v => mtSet(layer, 'rotationY', snap0(v)), { dp: 0, unit: '°', scrub: 0.5, min: -180, max: 180, kfKey: 'rotationY', layer: layer });
      refreshables.push(brot, btx, bty); values.append(brot, btx, bty);
      const dial = el('div', 'mt-dial'); const ring = el('div', 'mt-dial-ring'); const knob = el('div', 'mt-dial-knob'); const read = el('div', 'mt-dial-read');
      ring.appendChild(knob); ring.appendChild(read); dial.appendChild(ring);
      const place = () => { const deg = mtEval(layer, 'rotation'); const rad = deg * Math.PI / 180; knob.style.left = (50 + Math.cos(rad) * 50) + '%'; knob.style.top = (50 + Math.sin(rad) * 50) + '%'; read.textContent = Math.round(deg) + '°'; };
      place(); syncFns.push(place);
      const ang = e => { const r = ring.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
      let rd = null;
      const otherRingFinger = e => !!(rd && rd.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== rd.pid && ring.hasPointerCapture && ring.hasPointerCapture(rd.pid));
      ring.addEventListener('pointerdown', e => { if (otherRingFinger(e)) { e.preventDefault(); return; } rd = { a: ang(e), v: mtEval(layer, 'rotation'), acc: 0, pid: e.pointerId, ptype: e.pointerType }; try { ring.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
      const SNAP_DEG = 45, snapTol = () => (magnetOn() ? 7 : 0);
      let lastNotch = null;
      ring.addEventListener('pointermove', e => {
        if (!rd || otherRingFinger(e)) return;
        if (e.pointerType === 'mouse' && e.buttons === 0) { rd = null; commitH(); return; }
        const a = ang(e); let d = a - rd.a; d -= 360 * Math.round(d / 360); rd.acc += d; rd.a = a;
        const raw = rd.v + rd.acc;
        const notch = Math.round(raw / SNAP_DEG) * SNAP_DEG;
        const tol = snapTol(), held = tol > 0 && Math.abs(raw - notch) <= tol;
        if (held && notch !== lastNotch) {
          lastNotch = notch;
          if (navigator.vibrate) { try { navigator.vibrate(9); } catch (_) {} }
        } else if (!held) lastNotch = null;
        ring.classList.toggle('snapped', held);
        mtSet(layer, 'rotation', held ? notch : Math.round(raw));
        place(); brot._refresh(); if (FM.canvasEdit) FM.canvasEdit.update();
      });
      ring.addEventListener('pointerup', e => { if (!rd || otherRingFinger(e)) return; rd = null; lastNotch = null; ring.classList.remove('snapped'); try { ring.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); });
      ring.addEventListener('pointercancel', e => { if (!rd || otherRingFinger(e)) return; rd = null; lastNotch = null; ring.classList.remove('snapped'); try { ring.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); });
      control.appendChild(dial);
    } else if (mode === 'scale') {
      const sz = layer.type === 'group' ? groupSize(layer) : layer.type === 'text' ? titleSize(layer) : FM.layerSize(layer);
      const effX = () => mtEval(layer, 'scale') * (layer.transform.scaleX != null ? mtEval(layer, 'scaleX') : 1);
      const effY = () => mtEval(layer, 'scale') * (layer.transform.scaleY != null ? mtEval(layer, 'scaleY') : 1);
      const link = FM._mtLink !== false;
      const setW = px => { if (!(sz.w > 0)) return; const f = px / Math.max(1, sz.w); if (link) { mtSet(layer, 'scale', f); if (layer.transform.scaleX != null) mtSet(layer, 'scaleX', 1); if (layer.transform.scaleY != null) mtSet(layer, 'scaleY', 1); } else mtSet(layer, 'scaleX', f / Math.max(1e-4, mtEval(layer, 'scale'))); };
      const setH = px => { if (!(sz.h > 0)) return; const f = px / Math.max(1, sz.h); if (link) { mtSet(layer, 'scale', f); if (layer.transform.scaleX != null) mtSet(layer, 'scaleX', 1); if (layer.transform.scaleY != null) mtSet(layer, 'scaleY', 1); } else mtSet(layer, 'scaleY', f / Math.max(1e-4, mtEval(layer, 'scale'))); };
      const along = () => { refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update(); };
      const bw = mtVBox('Width', () => sz.w * effX(), setW, { dp: 1, scrub: 0.35, min: 0, kfKey: link ? 'scale' : 'scaleX', layer: layer, onScrub: along });
      const bh = mtVBox('Height', () => sz.h * effY(), setH, { dp: 1, scrub: 0.35, min: 0, kfKey: link ? 'scale' : 'scaleY', layer: layer, onScrub: along });
      const linkBtn = el('button', 'mt-link' + (link ? ' on' : '')); linkBtn.innerHTML = frameLinkIcon(link, MT_ICONS.link); linkBtn.title = link ? 'Aspect ratio linked' : 'Aspect ratio unlinked';
      if (FM.newLook && FM.newLook.on && FM.newLook.on()) linkBtn.classList.add('mt-link-n');
      linkBtn.addEventListener('click', () => { FM._mtLink = !link; if (kfSel) kfNavSync(); FM.inspector.refresh(); });
      refreshables.push(bw, bh); values.append(bw, linkBtn, bh);
      if (link) {
        control.appendChild(mtScrub(() => mtEval(layer, 'scale'), v => mtSet(layer, 'scale', Math.max(0.01, v)), 0.004, () => { refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update(); }, { min: 0.01 },
          { label: 'Width and height together', per: 100, unit: '%', q: 1, dflt: 100, fine: mtTapeTenth(Math.max(sz.w, sz.h)), box: () => bw }));
      } else {
        control.classList.add('mt-control-dual');
        const base = () => Math.max(1e-4, mtEval(layer, 'scale'));
        control.appendChild(mtScrub(effX, v => mtSet(layer, 'scaleX', Math.max(0.01, v) / base()), 0.004,
          () => { bw._refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); }, { min: 0.01 }, { label: 'Width', per: 100, unit: '%', q: 1, dflt: 100, fine: mtTapeTenth(sz.w), box: () => bw }));
        control.appendChild(mtScrub(effY, v => mtSet(layer, 'scaleY', Math.max(0.01, v) / base()), 0.004,
          () => { bh._refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); }, { min: 0.01 }, { label: 'Height', per: 100, unit: '%', q: 1, dflt: 100, fine: mtTapeTenth(sz.h), box: () => bh }));
      }
    } else if (mode === 'anchor') {
      const asz = FM.anchorPivotBox(layer);
      const isGroupPivot = layer.type === 'group';
      const aEffX = () => mtEval(layer, 'scale') * (layer.transform.scaleX != null ? mtEval(layer, 'scaleX') : 1);
      const aEffY = () => mtEval(layer, 'scale') * (layer.transform.scaleY != null ? mtEval(layer, 'scaleY') : 1);
      const getA = k => { const v = layer.transform[k]; return typeof v === 'number' ? v : (FM.evalProp(v, FM.time) != null ? FM.evalProp(v, FM.time) : 0.5); };
      const setAnchor = (ax, ay) => {
        const oldX = getA('anchorX'), oldY = getA('anchorY');
        const nx = Math.max(-4, Math.min(5, ax)), ny = Math.max(-4, Math.min(5, ay));
        const gP0 = isGroupPivot ? FM.groupPivot(layer, FM.scene, FM.time) : null;
        layer.transform.anchorX = Math.round(nx * 1000) / 1000;
        layer.transform.anchorY = Math.round(ny * 1000) / 1000;
        const gP1 = isGroupPivot ? FM.groupPivotMeasured(layer, FM.scene, FM.time) : null;
        if (gP1) layer.pivot = { x: gP1.x, y: gP1.y };
        let dx = (nx - oldX) * asz.w * (isGroupPivot ? 1 : aEffX());
        let dy = (ny - oldY) * asz.h * (isGroupPivot ? 1 : aEffY());
        if (isGroupPivot) { dx = (gP0 && gP1) ? gP1.x - gP0.x : 0; dy = (gP0 && gP1) ? gP1.y - gP0.y : 0; }
        const rot = (mtEval(layer, 'rotation') || 0) * Math.PI / 180;
        if (isGroupPivot) {
          const sx = aEffX(), sy = aEffY();
          const c = Math.cos(rot), sn = Math.sin(rot);
          const rx = (dx * sx) * c - (dy * sy) * sn;
          const ry = (dx * sx) * sn + (dy * sy) * c;
          dx = rx - dx; dy = ry - dy;
        } else if (rot) { const c = Math.cos(rot), s = Math.sin(rot); const rx = dx * c - dy * s; dy = dx * s + dy * c; dx = rx; }
        FM.shiftTransform(layer, 'x', Math.round(mtEval(layer, 'x') + dx), FM.time);
        FM.shiftTransform(layer, 'y', Math.round(mtEval(layer, 'y') + dy), FM.time);
        FM.requestRender();
      };
      FM.inspector._setAnchor = setAnchor;
      const bax = mtVBox('Anchor X', () => getA('anchorX') * 100, v => setAnchor(v / 100, getA('anchorY')), { dp: 1, unit: '%', scrub: 0.3, min: -400, max: 500, onScrub: () => { if (FM.canvasEdit) FM.canvasEdit.update(); } });
      const bay = mtVBox('Anchor Y', () => getA('anchorY') * 100, v => setAnchor(getA('anchorX'), v / 100), { dp: 1, unit: '%', scrub: 0.3, min: -400, max: 500, onScrub: () => { if (FM.canvasEdit) FM.canvasEdit.update(); } });
      refreshables.push(bax, bay); values.append(bax, bay);
      const apad = padMark(el('div', 'mt-trackpad'), 'Swipe to place the anchor. It snaps to the quarter points');
      const SNAP = [0, 0.25, 0.5, 0.75, 1];
      const snapA = v => { if (!magnetOn()) return v; for (let i = 0; i < SNAP.length; i++) if (Math.abs(v - SNAP[i]) < 0.045) return SNAP[i]; return v; };
      let ad = null;
      const otherAnchorFinger = e => !!(ad && ad.ptype === 'touch' && e.pointerType === 'touch' && e.pointerId !== ad.pid && apad.hasPointerCapture && apad.hasPointerCapture(ad.pid));
      apad.addEventListener('pointerdown', e => { if (otherAnchorFinger(e)) { e.preventDefault(); return; } ad = { x: e.clientX, y: e.clientY, ax: getA('anchorX'), ay: getA('anchorY'), pid: e.pointerId, ptype: e.pointerType }; try { apad.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
      apad.addEventListener('pointermove', e => {
        if (!ad || otherAnchorFinger(e)) return;
        if (e.pointerType === 'mouse' && e.buttons === 0) { ad = null; commitH(); return; }
        setAnchor(snapA(ad.ax + (e.clientX - ad.x) / 260), snapA(ad.ay + (e.clientY - ad.y) / 260));
        refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update();
      });
      apad.addEventListener('pointerup', e => { if (!ad || otherAnchorFinger(e)) return; ad = null; try { apad.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); });
      apad.addEventListener('pointercancel', e => { if (!ad || otherAnchorFinger(e)) return; ad = null; try { apad.releasePointerCapture(e.pointerId); } catch (_) {} commitH(); });
      control.appendChild(apad);
      const reset = el('button', 'btn', 'Centre the anchor');
      reset.style.cssText = 'width:100%;justify-content:center;min-height:38px;';
      reset.addEventListener('click', () => { setAnchor(0.5, 0.5); refreshAllBoxes(); if (FM.canvasEdit) FM.canvasEdit.update(); commitH(); FM.inspector.refresh(); });
      control.appendChild(reset);
    } else if (mode === 'skew') {
      const bsx = mtVBox('X Skew', () => mtEval(layer, 'skewX'), v => mtSet(layer, 'skewX', v), { dp: 2, unit: '°', scrub: 0.2, min: -80, max: 80, kfKey: 'skewX', layer: layer, onScrub: refreshAllBoxes });
      const bsy = mtVBox('Y Skew', () => mtEval(layer, 'skewY'), v => mtSet(layer, 'skewY', v), { dp: 2, unit: '°', scrub: 0.2, min: -80, max: 80, kfKey: 'skewY', layer: layer, onScrub: refreshAllBoxes });
      refreshables.push(bsx, bsy); values.append(bsx, bsy);
      control.classList.add('mt-control-dual');
      control.appendChild(mtScrub(() => mtEval(layer, 'skewX'), v => mtSet(layer, 'skewX', Math.max(-80, Math.min(80, v))), 0.2, () => bsx._refresh(), { min: -80, max: 80 }, { label: 'X Skew', unit: '°', dflt: 0, fine: 0.01, box: () => bsx }));
      control.appendChild(mtScrub(() => mtEval(layer, 'skewY'), v => mtSet(layer, 'skewY', Math.max(-80, Math.min(80, v))), 0.2, () => bsy._refresh(), { min: -80, max: 80 }, { label: 'Y Skew', unit: '°', dflt: 0, fine: 0.01, box: () => bsy }));
    }

    control.querySelectorAll(':scope > .mt-tape').forEach(t => refreshables.push(t));
    const right = el('div', 'mt-rail mt-rail-right');
    MT_MODES.forEach(m => {
      const on = (m === mode) || (m === 'move' && mode === 'anchor');
      const b = el('button', 'mt-mode' + (on ? ' on' : '') + (m === 'move' && mode === 'anchor' ? ' mt-mode-alt' : ''));
      b.innerHTML = MT_ICONS[m];
      b.title = m === 'move' ? 'Move: press again for the anchor point' : MT_TITLES[m];
      b.dataset.name = MT_TITLES[m];
      b.addEventListener('click', () => {
        FM._mtMode = (m === 'move' && (mode === 'move' || mode === 'anchor')) ? (mode === 'move' ? 'anchor' : 'move') : m;
        kfNavSync();
        FM.inspector.refresh();
      });
      right.appendChild(b);
    });

    panel.append(left, center, right);
    if (frameLook()) left.querySelectorAll(':scope > button').forEach(b => { b.dataset.name = b.classList.contains('mt-kf') ? 'Keyframe' : b.classList.contains('mt-path') ? 'Path' : b.classList.contains('mt-track') ? 'Track' : 'Easing'; });
    if (recBtn) FM.perform.attach(panel, control, recBtn, layer);
    FM.inspector.syncTransform = () => { if (!document.contains(panel)) return; refreshAllBoxes(); syncFns.forEach(fn => { try { fn(); } catch (_) {} }); };
    return panel;
  }
  function parentControl(layer) {
    const wrap = el('div', 'parent-ctl');
    const candidates = FM.scene.layers.filter(l => l.id !== layer.id && (l.id === layer.parent || (l.type !== 'camera' && FM.maySteer(l))) && !FM.isAncestor(FM.scene, layer.id, l.id));
    const row = el('div', 'prop-row'); row.appendChild(el('label', null, 'Parent'));
    const sel = document.createElement('select');
    const none = document.createElement('option'); none.value = ''; none.textContent = 'None'; if (!layer.parent) none.selected = true; sel.appendChild(none);
    candidates.forEach(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; if (layer.parent === c.id) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', () => {
      const note = FM.relinkParent ? FM.relinkParent(layer, sel.value || null) : ((layer.parent = sel.value || null), '');
      FM.requestRender(); FM.inspector.refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); commitH();
      if (note && FM.toast) FM.toast(note, 5000);
    });
    row.appendChild(sel); wrap.appendChild(row);
    if (layer.parent) {
      if (!layer.parentMode) layer.parentMode = 'normal';
      const mr = el('div', 'prop-row'); mr.appendChild(el('label', null, 'Link rotation'));
      const msel = document.createElement('select');
      [['normal', 'Normal'], ['locked', 'Locked (upright)'], ['weighted', 'Weighted']].forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === layer.parentMode) o.selected = true; msel.appendChild(o); });
      msel.addEventListener('change', () => { layer.parentMode = msel.value; FM.requestRender(); FM.inspector.refresh(); commitH(); });
      mr.appendChild(msel); wrap.appendChild(mr);
      if (layer.parentMode === 'weighted') {
        if (layer.parentWeight == null) layer.parentWeight = 0.5;
        wrap.appendChild(rangeRow('Weight', () => layer.parentWeight, v => { layer.parentWeight = Math.max(0, Math.min(1, v)); }, 0, 1, 0.05));
      }
      const up = FM.layerById(FM.scene, layer.parent);
      if (up && up.type !== 'group') wrap.appendChild(checkRow('Move with its effects', layer.parentFx !== false, on => { if (on) delete layer.parentFx; else layer.parentFx = false; FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); }));
    }
    return wrap;
  }
  const BE_PROPS = ['x', 'y', 'scale', 'rotation', 'opacity'];
  const BE_PROP_LABEL = { x: 'X position', y: 'Y position', scale: 'Scale', rotation: 'Rotation', opacity: 'Opacity' };
  const BE_BANDS = [['overall', 'Overall'], ['bass', 'Bass'], ['mid', 'Mid'], ['treble', 'Treble']];
  const BE_SPECIAL = { targetId: 1, sourceId: 1, band: 1 };
  function beAllowedProps(def, layer) {
    const p = def && def.props;
    let out = (!p || !p.length || p.indexOf('*') >= 0) ? BE_PROPS.slice() : BE_PROPS.filter(k => p.indexOf(k) >= 0);
    if (layer && layer.type === 'camera') out = out.filter(k => k !== 'opacity');
    return out;
  }
  FM.stepWaits = rulerWaits;
  FM.stepLater = function (fn, ms) {
    let timer = 0; const now = () => { clearTimeout(timer); rulerWaits.delete(now); fn(); };
    return () => { clearTimeout(timer); timer = setTimeout(now, ms); rulerWaits.add(now); };
  };
  { const rested = FM.stepLater(commitH, 400); document.addEventListener('wheel', e => { if (e.target && e.target.closest && e.target.closest('#inspector .vol-vtp')) rested(); }, { passive: true }); }
  function groupSize(g) {
    let at = null, b = null;
    const now = () => { if (at !== FM.time) { at = FM.time; b = FM.groupBoundsLocal(g, FM.scene, at) || FM.groupRestBoundsLocal(g, FM.scene) || FM.layerSize(g); } return b; };
    return { get w() { return now().w; }, get h() { return now().h; } };
  }
  function titleSize(l) {
    const now = () => FM.shownSize(l, FM.time, FM.scene);
    return { get w() { return now().w; }, get h() { return now().h; } };
  }
  function afterBehavior() { FM.requestRender(); FM.inspector.refresh(); if (FM.history) FM.history.commit(); }
  function beLayerSelect(layer, beh, key, label, videoOnly) {
    const row = el('div', 'prop-row');
    row.appendChild(el('label', null, label));
    const sel = document.createElement('select');
    const none = document.createElement('option'); none.value = ''; none.textContent = videoOnly ? 'None: pick a video' : 'None'; sel.appendChild(none);
    (FM.scene.layers || []).forEach(l => {
      if (l.id === layer.id) return;
      if (videoOnly ? l.type !== 'video' : l.type === 'camera') return;
      const op = document.createElement('option'); op.value = l.id; op.textContent = l.name || l.type; sel.appendChild(op);
    });
    sel.value = beh.params[key] || '';
    if (sel.selectedIndex < 0) sel.value = '';
    sel.addEventListener('change', () => { beh.params[key] = sel.value; afterBehavior(); });
    row.appendChild(sel);
    return row;
  }
  function beBandSegment(beh) {
    const row = el('div', 'fx-seg-row');
    row.appendChild(el('span', 'fx-scrub-label', 'Band'));
    const seg = el('div', 'fx-seg');
    const cur = beh.params.band || 'overall';
    BE_BANDS.forEach(o => {
      const b = el('button', 'fx-seg-btn' + (cur === o[0] ? ' on' : ''), o[1]);
      b.addEventListener('click', () => { beh.params.band = o[0]; afterBehavior(); });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    FM.evenSeg(seg);
    return row;
  }

  function behaviorRow(layer, beh, idx) {
    const reg = FM.behaviorRegistry;
    const def = (reg.get && reg.get(beh.type)) || { type: beh.type, label: beh.type, params: [], props: ['*'] };
    const off = beh.enabled === false;
    const row = el('div', 'fx-row be-row' + (off ? ' fx-off' : ''));
    const head = el('div', 'fx-head be-head');
    const eye = eyeButton(off, 'Behaviour'); eye.classList.add('be-eye');
    eye.addEventListener('click', () => { beh.enabled = !(beh.enabled !== false); afterBehavior(); });
    head.appendChild(eye);
    head.appendChild(el('span', 'fx-name', def.label || beh.type));
    const allowed = beAllowedProps(def, layer);
    const psel = document.createElement('select'); psel.className = 'be-prop';
    allowed.forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = BE_PROP_LABEL[k] || k; if (k === beh.prop) o.selected = true; psel.appendChild(o); });
    if (allowed.indexOf(beh.prop) < 0) { const o = document.createElement('option'); o.value = beh.prop; o.textContent = BE_PROP_LABEL[beh.prop] || beh.prop; o.selected = true; psel.appendChild(o); }
    psel.addEventListener('change', () => { if (reg.retarget) reg.retarget(beh, psel.value); else beh.prop = psel.value; afterBehavior(); });
    head.appendChild(psel);
    head.appendChild(el('span', 'fx-spacer'));
    const del = el('button', 'fx-icon-btn fx-del be-del'); del.title = 'Delete behaviour';
    del.innerHTML = svgIcon('M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13');
    del.addEventListener('click', () => { (layer.behaviors || []).splice(idx, 1); if (layer.behaviors && !layer.behaviors.length) delete layer.behaviors; afterBehavior(); });
    head.appendChild(del);
    row.appendChild(head);

    const body = el('div', 'fx-ed-body');
    if (!beh.params) beh.params = {};
    if (beh.type === 'follow') body.appendChild(beLayerSelect(layer, beh, 'targetId', 'Follow layer', false));
    if (beh.type === 'audio') {
      body.appendChild(beLayerSelect(layer, beh, 'sourceId', 'Audio source', true));
      body.appendChild(beBandSegment(beh));
    }
    const params = (reg.paramsOf && reg.paramsOf(beh.type)) || def.params || [];
    params.forEach(p => {
      if (!p || BE_SPECIAL[p.key]) return;
      if (typeof p.def !== 'number' || p.min == null || p.max == null) return;
      const dflt = p.def;
      const unit = (reg.amountKeyOf && reg.amountKeyOf(beh.type) === p.key && reg.unitOf) ? reg.unitOf(beh.prop) : 1;
      const pr = unit !== 1 && reg.pctRangeOf ? reg.pctRangeOf(beh.type) : null;
      const dUnit = pr ? '%' : p.unit;
      body.appendChild(rangeRow((p.label || p.key) + (dUnit ? ' (' + dUnit + ')' : ''),
        () => { const v = beh.params[p.key]; return typeof v === 'number' ? round(v / unit, 3) : dflt; },
        v => { beh.params[p.key] = unit === 1 ? v : Math.round(v * unit * 1e6) / 1e6; },
        pr ? pr[0] : p.min, pr ? pr[1] : p.max, p.step || 1));
    });
    if (!body.childNodes.length) body.appendChild(el('div', 'insp-hint', 'No adjustable parameters.'));
    row.appendChild(body);
    return row;
  }

  function behaviorsBlock(layer) {
    const reg = FM.behaviorRegistry;
    if (!reg || !reg.all) return null;
    const s = section('Behaviours');
    const list = el('div', 'fx-list be-list');
    (layer.behaviors || []).forEach((beh, idx) => { if (beh && beh.type) list.appendChild(behaviorRow(layer, beh, idx)); });
    s.appendChild(list);
    return s;
  }
  const VOL_MIN = FM.LIMITS.volume[0], VOL_MAX = FM.LIMITS.volume[1];

  const heardAt = new WeakMap();
  function volumePanel(layer) {
    if (layer.volume == null) layer.volume = 1;
    const panel = el('div', 'mt-panel vol-panel');
    let heardBy = '', heardLast = 0;
    ['pointerdown', 'focusin', 'keydown', 'wheel'].forEach(k => panel.addEventListener(k, () => {
      const v = volPct(), now = performance.now(), run = k === heardBy && (k === 'keydown' || k === 'wheel') && now - heardLast < 700; heardBy = k; heardLast = now;
      if (v > 0 && !run) heardAt.set(layer, v);
    }, { capture: true, passive: true }));
    const volPct = () => Math.round((layer.volume == null ? 1 : FM.evalProp(layer.volume, FM.time)) * 100);
    const setPct = pct => {
      const f = Math.max(VOL_MIN, Math.min(VOL_MAX, pct / 100));
      const wasBoosted = FM.audioFxLive && FM.audioFxLive.needsBoost && FM.audioFxLive.needsBoost(layer);
      FM.setProp(layer, 'volume', f, FM.time);
      const m = FM.media.get(layer.id); if (m && m.el) m.el.volume = Math.min(1, f);
      if (FM.audioFxLive) {
        const nowBoosted = FM.audioFxLive.needsBoost && FM.audioFxLive.needsBoost(layer);
        if (nowBoosted !== wasBoosted) FM.audioFxLive.sync(layer);
        else if (FM.audioFxLive.setBoost) FM.audioFxLive.setBoost(layer, f);
      }
      FM.requestRender(); if (FM.reconcileAudio) FM.reconcileAudio();
    };
    const left = el('div', 'mt-rail mt-rail-left');
    const anim = FM.isAnimated(layer.volume), onHere = FM.hasKeyframeAt(layer.volume, FM.time);
    const kfBtn = el('button', 'mt-kf' + (anim ? ' active' : '') + (onHere ? ' here' : ''), '◆');
    kfBtn.title = onHere ? 'Remove volume keyframe at playhead' : 'Keyframe the volume at the playhead';
    keyframeName(kfBtn, 'Volume', () => layer.volume);
    kfBtn.addEventListener('click', () => { FM.toggleProp(layer, 'volume', FM.time, 1); FM.requestRender(); if (FM.timeline) FM.timeline.rebuild(); FM.inspector.refresh(); commitH(); });
    left.appendChild(kfBtn);
    const easeBtn = el('button', 'mt-ease'); easeBtn.innerHTML = MT_ICONS.ease; easeBtn.title = 'Volume easing curve';
    easeBtn.addEventListener('click', () => { FM._volEasing = true; FM.inspector.refresh(); });
    left.appendChild(easeBtn);
    const center = el('div', 'mt-center');
    const values = el('div', 'mt-values');
    const control = el('div', 'mt-control vol-control');
    center.append(values, control);
    const vbox = mtVBox('Volume', volPct, v => setPct(Math.round(v)), { dp: 0, unit: '%', scrub: 1, min: VOL_MIN * 100, max: VOL_MAX * 100, onScrub: () => { if (slider._v2) sync(); } });
    values.appendChild(vbox);

    const srow = el('div', 'vol-slider-row');
    const mute = el('button', 'vol-mute'); mute.type = 'button'; mute.setAttribute('aria-label', 'Mute');
    const muteIcon = () => { const m = !!layer.muted || volPct() <= 0; mute.classList.toggle('on', m); mute.setAttribute('aria-pressed', String(m)); mute.title = m ? 'Unmute' : 'Mute'; mute.innerHTML = svgIcon(m ? 'M11 5 6 9H3v6h3l5 4zM17 9l4 6M21 9l-4 6' : 'M11 5 6 9H3v6h3l5 4zM16 8.5a4 4 0 0 1 0 7'); };
    muteIcon();
    const slider = tickStrip({
      min: VOL_MIN * 100, max: VOL_MAX * 100, step: 1, unit: '%', dflt: 100, read: volPct,
      apply: v => { setPct(Math.round(v)); if (vbox._refresh) vbox._refresh(); muteIcon(); },
      release: () => commitH(),
    });
    slider.classList.add('vol-strip');
    rulerV2Strip(slider, vbox.querySelector('.mt-vbox-val'), { label: 'Volume', unit: '', type: () => { const n = vbox.querySelector('.mt-vbox-val'); if (n) n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); } });
    const sync = () => { if (slider._sync) slider._sync(volPct()); if (vbox._refresh) vbox._refresh(); muteIcon(); };
    mute.addEventListener('click', () => {
      if (volPct() <= 0 && !FM.isAnimated(layer.volume)) { layer.muted = false; setPct(heardAt.get(layer) || 100); sync(); if (fader) fader._sync(); commitH(); return; }
      layer.muted = !layer.muted; if (FM.reconcileAudio) FM.reconcileAudio(); FM.requestRender(); muteIcon(); commitH(); });
    srow.append(mute, slider);
    control.appendChild(srow);

    if (layer.fadeIn == null) layer.fadeIn = 0; if (layer.fadeOut == null) layer.fadeOut = 0;
    const fmax = Math.max(1, Math.min(10, round(layer.duration, 1)));
    const fadeTop = which => () => Math.floor(FM.fadeRoom(layer, which) * 10 + 1e-6) / 10;
    const fadeNow = which => () => Math.min(round(FM.fadeHeard(layer, which), 1), fadeTop(which)()), fadeSet = (which, key, span) => v => {
      if (Math.abs(v - fadeNow(which)()) < 0.05) return;
      FM.fadeSettle(layer); layer[key] = Math.max(0, v); delete layer[span]; if (FM.reconcileFades) FM.reconcileFades();
    };
    control.appendChild(rangeRow('Fade in (s)', fadeNow('in'), fadeSet('in', 'fadeIn', 'fadeInLead'), 0, fmax, 0.1, null, 0, fadeTop('in')));
    control.appendChild(rangeRow('Fade out (s)', fadeNow('out'), fadeSet('out', 'fadeOut', 'fadeOutTail'), 0, fmax, 0.1, null, 0, fadeTop('out')));
    const tools = el('div', 'vol-tools');
    const wavBtn = el('button', 'vol-tool-btn', 'Save audio as WAV…');
    wavBtn.addEventListener('click', () => { if (FM.downloadLayerAudio) FM.downloadLayerAudio(layer); });
    const kState = FM.karaokeState ? FM.karaokeState(layer) : 'off';
    const karBtn = el('button', 'vol-tool-btn' + (kState === 'off' ? '' : ' on'),
      kState === 'off' ? 'Remove vocals (karaoke)' : 'Restore vocals');
    karBtn.title = kState === 'twin' ? 'This is the karaoke track. Restore the original vocals'
      : kState === 'on' ? 'Vocals are removed. Press to restore' : 'Mute the vocals and add an instrumental track (stereo only)';
    karBtn.addEventListener('click', async () => {
      if (karBtn.disabled) return;
      karBtn.disabled = true;
      try { if (FM.toggleKaraoke) await FM.toggleKaraoke(layer); }
      finally { karBtn.disabled = false; if (FM.inspector) FM.inspector.refresh(); }
    });
    const NR = FM.noiseReduction;
    const nrParts = [];
    if (NR) {
      const nState = NR.state(layer), nOn = nState === 'on' || nState === 'twin';
      const nrBtn = el('button', 'vol-tool-btn' + (nOn ? ' on' : ''), nOn ? 'Restore original audio' : 'Reduce noise…');
      nrBtn.title = nState === 'twin' ? 'This is the cleaned copy. Press to go back to the original sound'
        : nState === 'on' ? 'Noise is reduced. Press to go back to the original sound'
        : nState === 'blocked' ? 'Turn Remove vocals off first. A clip can have one or the other'
        : 'Turn down steady hiss, hum or room noise under a voice';
      const nrBox = el('div', 'vol-noise');
      nrBox.hidden = nOn || nState === 'blocked' || !NR.isOpen(layer);
      if (!nOn) nrBtn.setAttribute('aria-expanded', String(!nrBox.hidden));
      nrBtn.addEventListener('click', () => {
        if (nrBtn.disabled) return;
        if (nOn) {
          nrBtn.disabled = true;
          try { NR.restore(layer); } finally { nrBtn.disabled = false; if (FM.inspector) FM.inspector.refresh(); }
          return;
        }
        if (nState === 'blocked') { if (FM.toast) FM.toast('Turn Remove vocals off first. A clip can have Remove vocals or Reduce noise, not both', 4000); return; }
        nrBox.hidden = !nrBox.hidden;
        NR.setOpen(layer, !nrBox.hidden);
        nrBtn.setAttribute('aria-expanded', String(!nrBox.hidden));
      });
      if (!nOn && nState !== 'blocked') {
        const s = NR.settingsFor(layer);
        nrBox.appendChild(rangeRow('Amount', () => s.amount, v => { s.amount = v; }, 0, 1, 0.05));
        nrBox.appendChild(rangeRow('Reduction (dB)', () => s.reduction, v => { s.reduction = v; }, 0, 30, 1));
        nrBox.appendChild(rangeRow('Sensitivity', () => s.sensitivity, v => { s.sensitivity = v; }, 0, 1, 0.05));
        nrBox.appendChild(checkRow('Keep voice', !!s.keepVoice, c => { s.keepVoice = c; }));
        const listenBtn = el('button', 'vol-tool-btn', 'Listen to removed noise');
        const applyBtn = el('button', 'vol-tool-btn vol-noise-apply', 'Apply');
        let seen = false, misses = 0;
        const paint = () => {
          if (applyBtn.isConnected) seen = true;
          else if (seen || ++misses > 50) return false;
          const j = NR.job(), mine = !!(j && j.layerId === layer.id);
          listenBtn.textContent = NR.previewing(layer) ? 'Stop listening' : 'Listen to removed noise';
          applyBtn.textContent = mine ? 'Stop (' + Math.floor((j.progress || 0) * 100) + '%)' : 'Apply';
          listenBtn.disabled = !!j;
          applyBtn.disabled = !!j && !mine;
          return true;
        };
        listenBtn.addEventListener('click', async () => {
          if (listenBtn.disabled) return;
          if (NR.previewing(layer)) { NR.stopPreview(); return; }
          try { await NR.preview(layer, s); }
          catch (e) { if (FM.toast) FM.toast('Could not play the removed noise: ' + (e && e.message || e), 4000); }
        });
        applyBtn.addEventListener('click', async () => {
          if (applyBtn.disabled) return;
          const j = NR.job();
          if (j && j.layerId === layer.id) { NR.cancel(); return; }
          await NR.apply(layer, s);
          if (FM.inspector) FM.inspector.refresh();
        });
        nrBox.append(listenBtn, applyBtn);
        paint();
        NR.listen(paint);
      }
      nrParts.push(nrBtn, nrBox);
    }
    const AD = FM.autoDuck;
    const adParts = [];
    if (AD) {
      const adOn = AD.hasDuck(layer);
      const adBtn = el('button', 'vol-tool-btn' + (adOn ? ' on' : ''), adOn ? 'Auto-duck (on)…' : 'Auto-duck music…');
      adBtn.title = 'Turn this clip down while someone talks in another clip';
      const adBox = el('div', 'vol-duck');
      adBox.hidden = !AD.isOpen(layer);
      adBtn.setAttribute('aria-expanded', String(!adBox.hidden));
      adBtn.addEventListener('click', () => {
        adBox.hidden = !adBox.hidden;
        AD.setOpen(layer, !adBox.hidden);
        adBtn.setAttribute('aria-expanded', String(!adBox.hidden));
      });
      const s = AD.settingsFor(layer);
      const keyRow = el('div', 'prop-row vol-duck-key');
      keyRow.appendChild(el('label', null, 'Duck under'));
      const keySel = document.createElement('select');
      keySel.setAttribute('aria-label', 'Duck under');
      const anyOpt = document.createElement('option'); anyOpt.value = 'any'; anyOpt.textContent = 'Any speech'; keySel.appendChild(anyOpt);
      AD.candidates(layer).forEach(c => {
        const o = document.createElement('option'); o.value = c.id; o.textContent = (c.name && String(c.name).trim()) || 'Audio clip';
        keySel.appendChild(o);
      });
      keySel.value = s.key;
      if (keySel.value !== s.key) { s.key = 'any'; keySel.value = 'any'; }
      keySel.addEventListener('change', () => { s.key = keySel.value; });
      keyRow.appendChild(keySel);
      adBox.appendChild(keyRow);
      adBox.appendChild(rangeRow('Amount (dB)', () => s.amount, v => { s.amount = v; }, 0, 30, 1));
      adBox.appendChild(rangeRow('Attack (s)', () => s.attack, v => { s.attack = v; }, 0.05, 1, 0.05));
      adBox.appendChild(rangeRow('Release (s)', () => s.release, v => { s.release = v; }, 0.1, 2, 0.05));
      adBox.appendChild(rangeRow('Padding (s)', () => s.padding, v => { s.padding = v; }, 0, 0.5, 0.05));
      const goBtn = el('button', 'vol-tool-btn vol-duck-go', adOn ? 'Update keyframes' : 'Generate keyframes');
      goBtn.addEventListener('click', async () => {
        if (goBtn.disabled) return;
        goBtn.disabled = true;
        goBtn.textContent = 'Finding the speech…';
        try { await AD.generate(layer, s); }
        finally { goBtn.disabled = false; goBtn.textContent = AD.hasDuck(layer) ? 'Update keyframes' : 'Generate keyframes'; if (FM.inspector) FM.inspector.refresh(); }
      });
      adBox.appendChild(goBtn);
      if (adOn) {
        const rmBtn = el('button', 'vol-tool-btn', 'Remove ducking');
        rmBtn.title = 'Take away the keyframes Auto-duck wrote. Your own stay';
        rmBtn.addEventListener('click', () => { AD.remove(layer); if (FM.inspector) FM.inspector.refresh(); });
        adBox.appendChild(rmBtn);
      }
      adParts.push(adBtn, adBox);
    }
    const afxBtn = el('button', 'vol-tool-btn' + (FM.layerHasAudioFx && FM.layerHasAudioFx(layer) ? ' on' : ''), 'Audio effects…');
    afxBtn.title = 'Reverb, EQ, delay and more for this clip';
    afxBtn.addEventListener('click', () => FM.inspector.openCategory('audiofx'));
    const arBtn = el('button', 'vol-tool-btn', 'Audio → keyframes…');
    arBtn.title = 'Drive scale, opacity, rotation or position from this clip’s loudness';
    arBtn.addEventListener('click', () => { leaveFxBrowser(); if (FM.audioReact) FM.audioReact.openSheet(layer); });
    tools.append(wavBtn, karBtn, ...nrParts, ...adParts, afxBtn, arBtn);
    control.appendChild(tools);
    let fader = null;
    if (!(FM.editor && FM.editor.isSimple && FM.editor.isSimple()) && FM.newLook && FM.newLook.on && FM.newLook.on()) {
      fader = volFader(volPct, v => { setPct(Math.round(v)); if (vbox._refresh) vbox._refresh(); muteIcon(); }, () => commitH(), VOL_MIN * 100, VOL_MAX * 100);
      const fad = el('div', 'vol-fad'), fcol = el('div', 'vol-fcol'), fr = el('div', 'vol-fr');
      mute.classList.add('vol-fmute');
      fcol.append(fader, mute);
      fr.appendChild(left);
      [].slice.call(control.children).filter(n => n.classList.contains('prop-wrap')).forEach(n => fr.appendChild(n));
      fad.append(fcol, fr);
      srow.remove(); values.remove();
      center.insertBefore(fad, control);
      panel.append(center);
    } else panel.append(left, center);
    FM.inspector.syncTransform = () => { if (!document.contains(panel)) return; sync(); if (fader && fader._sync) fader._sync(); };
    return panel;
  }
  const TEXT_MORE = [['blur', 'Blur in'], ['rise', 'Rise'], ['flip', 'Flip'], ['bounce', 'Bounce'], ['fly', 'Fly together'], ['split', 'Split'], ['swing', 'Swing'], ['flicker', 'Flicker']];
  const TEXT_OUT = [['none', 'None'], ['fade', 'Fade'], ['fade-up', 'Fade down'], ['typewriter', 'Typewriter'], ['pop', 'Pop'], ['slide', 'Slide'], ['drop', 'Lift'], ['spin', 'Spin'], ['zoom-out', 'Zoom out'], ['stretch', 'Stretch'],
    ['blur', 'Blur'], ['rise', 'Sink'], ['flip', 'Flip'], ['bounce', 'Bounce'], ['fly', 'Fly apart'], ['split', 'Split'], ['swing', 'Swing'], ['flicker', 'Flicker'], ['wave', 'Wave'], ['jitter', 'Jitter']];
  const textSideOut = layer => !!(FM._textSide && FM._textSide.id === layer.id && FM._textSide.out);
  function textSides(layer, rerender) {
    const r = el('div', 'prop-row tx-side'), s = el('div', 'seg'), now = textSideOut(layer);
    s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'In or out');
    [['In', false], ['Out', true]].forEach(([name, out]) => {
      const b = el('button', 'seg-btn' + (out === now ? ' on' : ''), name);
      b.setAttribute('aria-pressed', String(out === now));
      b.addEventListener('click', () => { if (out === textSideOut(layer)) return; FM._textSide = { id: layer.id, out: out }; rerender(); });
      s.appendChild(b);
    });
    r.appendChild(s);
    return r;
  }
  const textOutNow = layer => { const an = layer.textAnim || {}; return FM.textLeaves(layer) ? an.out : !an.out && an.durOut > 0 && an.preset !== 'none' ? { preset: 'fade', unit: 'line', stagger: 0.04 } : null; };
  function textOutRows(layer, an, body, rerender) {
    const now = textOutNow(layer), list = (name, all, v, set) => {
      const r = el('div', 'prop-row'), s = document.createElement('select');
      r.appendChild(el('label', null, name)); s.setAttribute('aria-label', name);
      all.forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; o.selected = p[0] === v; s.appendChild(o); });
      s.addEventListener('change', () => { set(s.value); FM.requestRender(); commitH(); rerender(); });
      r.appendChild(s); body.appendChild(r);
      return s;
    };
    const way = v => { an.out = Object.assign({ unit: an.unit || 'char', stagger: 0.04 }, textOutNow(layer), v); };
    list('Animate', TEXT_OUT, now ? now.preset : 'none', v => {
      if (v === 'none') { delete an.out; an.durOut = 0; return; }
      way({ preset: v });
      if (!(an.durOut > 0)) an.durOut = 0.6;
    }).dataset.side = 'out';
    if (!now) return;
    list('By', [['char', 'Character'], ['word', 'Word'], ['line', 'Whole']], now.unit || 'char', v => way({ unit: v }));
    body.appendChild(rangeRow('Duration out (s)', () => an.durOut, v => { an.durOut = Math.max(0.05, v); }, 0.05, 3, 0.05));
    if (now.unit !== 'line' && now.preset !== 'typewriter') body.appendChild(rangeRow('Stagger (s)', () => (now.stagger != null ? now.stagger : 0.04), v => { now.stagger = Math.max(0, v); }, 0, 0.3, 0.01));
  }
  function linesOf(layer) {
    const said = (layer.captions && layer.captions.length) ? layer.captions.map(c => c.text || '') : [layer.text || ''];
    return +layer.wrapWidth > 0 || said.some(s => s.indexOf('\n') >= 0);
  }
  function curveLinesRow(layer) {
    if (!linesOf(layer)) return null;
    const row = el('div', 'prop-row'), seg = el('div', 'seg');
    row.appendChild(el('label', null, 'Curved lines'));
    const keys = [[true, 'Apart'], [false, 'In one']].map(o => {
      const b = el('button', 'seg-btn', o[1]);
      b.addEventListener('click', () => { if ((layer.curveLines === true) === o[0]) return; layer.curveLines = o[0]; sync(); FM.requestRender(); commitH(); });
      seg.appendChild(b);
      return [o[0], b];
    });
    const sync = () => {
      const bent = Math.abs(layer.textCurve || 0) > 0.5 || (layer.effects || []).some(e => e && e.enabled !== false && e.type === 'textcurve');
      keys.forEach(k => { k[1].classList.toggle('on', (layer.curveLines === true) === k[0]); k[1].disabled = !bent; });
    };
    row.appendChild(seg); sync();
    return { row: row, sync: sync };
  }
  CHK_ICO.Box = CHK_LINE('<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><path d="M7 12h10"/>');
  function textBoxRows(layer, name) {
    if (!shapeIA2rOn()) return null;
    const set = el('div', 'tx-box');
    const now = () => FM.textBoxNow(layer), write = (k, v) => { if (!layer.box) layer.box = now(); layer.box[k] = v; };
    const sw = checkRow(name || 'Box', !!layer.captionBg, v => { layer.captionBg = v; FM.requestRender(); sync(); if (sw.closest('#inspector') && FM._dockSheet && window.matchMedia && window.matchMedia('(max-width: 700px)').matches) requestAnimationFrame(FM._dockSheet); });
    const colour = el('div', 'prop-row'), way = el('div', 'prop-row'), seg = el('div', 'seg');
    colour.appendChild(el('label', null, 'Box colour'));
    colour.appendChild(colorField(() => now().color, v => write('color', v), { keep: () => { const was = layer.box ? Object.assign({}, layer.box) : null; return () => { if (was) layer.box = was; else delete layer.box; }; } }));
    way.appendChild(el('label', null, 'Box around'));
    const keys = [[false, 'Lines'], [true, 'All']].map(o => {
      const b = el('button', 'seg-btn', o[1]);
      b.addEventListener('click', () => { if (now().all === o[0]) return; write('all', o[0]); sync(); FM.requestRender(); commitH(); });
      seg.appendChild(b);
      return [o[0], b];
    });
    way.appendChild(seg);
    const looks = [colour, ['Box opacity', 'opacity'], ['Corners', 'round'], ['Room', 'room'], way].map(r => (Array.isArray(r) ? rangeRow(r[0], () => Math.round(now()[r[1]]), v => write(r[1], v), 0, 100, 1) : r));
    const sync = () => {
      const c = sw.querySelector('input'); if (c.checked !== !!layer.captionBg) c.checked = !!layer.captionBg;
      looks.forEach(r => { r.style.display = layer.captionBg && (r !== way || linesOf(layer)) ? '' : 'none'; });
      keys.forEach(k => k[1].classList.toggle('on', now().all === k[0]));
    };
    set.append(sw, ...looks); set._sync = sync;
    sync();
    return set;
  }
  FM._textBoxRows = textBoxRows;
  function textKey(layer, key, face, name) {
    const b = el('button', 'seg-btn' + (layer[key] ? ' on' : ''), face);
    b.title = name; b.setAttribute('aria-label', name); b.dataset.textkey = key;
    if (key === 'underline') b.style.textDecoration = 'underline';
    b.addEventListener('click', () => { FM.textBox(layer, () => { if (layer[key]) delete layer[key]; else layer[key] = true; }); b.classList.toggle('on', !!layer[key]); FM.requestRender(); commitH(); });
    return b;
  }
  function wordRows(layer, at, changed) {
    if (!shapeIA2rOn()) return null;
    const put = (k, v) => FM.textBox(layer, () => FM.setLook(layer, at.a, at.b, k, v)), get = (k, whole) => FM.lookAt(layer, at.a, at.b, k, whole);
    const step = () => { FM.requestRender(); commitH(); changed(); };
    const style = el('div', 'prop-row'), seg = el('div', 'seg');
    style.appendChild(el('label', null, 'Style'));
    const keys = [['bold', 'B', 'Bold'], ['italic', 'I', 'Italic'], ['underline', 'U', 'Underline'], ['caps', 'AA', 'Capitals']].map(k => {
      const b = el('button', 'seg-btn', k[1]);
      b.title = k[2]; b.setAttribute('aria-label', k[2]); b.dataset.wordkey = k[0];
      if (k[0] === 'bold') b.style.fontWeight = '700'; else if (k[0] === 'italic') b.style.fontStyle = 'italic'; else if (k[0] === 'underline') b.style.textDecoration = 'underline';
      b.addEventListener('click', () => { const on = get(k[0], !!layer[k[0]]) !== true; put(k[0], on === !!layer[k[0]] ? null : on); step(); });
      seg.appendChild(b);
      return [k[0], b];
    });
    style.appendChild(seg);
    const size = rangeRow('Size %', () => get('size', 100) || 100, v => put('size', v === 100 ? null : v), 50, 300, 1, changed);
    const off = el('button', 'seg-btn tx-word-off', 'Like the rest');
    off.addEventListener('click', () => { put(null, null); step(); });
    const sync = () => {
      keys.forEach(k => { const on = get(k[0], !!layer[k[0]]) === true; k[1].classList.toggle('on', on); k[1].setAttribute('aria-pressed', String(on)); });
      off.disabled = !(FM.wordLooks(layer) || []).some(r => r.a < at.b && r.b > at.a);
    };
    sync();
    return { style: style, size: size, off: off, sync: sync, step: step, put: put };
  }
  FM._wordRows = wordRows;
  FM._rangeRow = rangeRow;
  FM._spokenRows = function (layer) {
    const C = FM.captions, set = el('div', 'cap-spoken'), colour = el('div', 'prop-row'), again = () => { FM.requestRender(); FM.captionsEditor.redraw(set, layer); };
    const key = fx => (Math.round(+FM.evalProp(fx.params.style, FM.time)) === 1 ? 'boxcolor' : 'color');
    const read = () => { const fx = C.lit(layer), v = fx && FM.evalProp(fx.params[key(fx)], FM.time); return typeof v === 'string' ? v : '#ffd23f'; };
    set.appendChild(checkRow('Light up the spoken word', !!C.lit(layer), on => {
      const all = C.lights(layer);
      if (!on) all.forEach(e => { e.enabled = false; });
      else if (all.length) all[all.length - 1].enabled = true;
      else (layer.effects = layer.effects || []).push(FM.fxRegistry.makeInstance('wordhighlight'));
      again();
    }));
    if (!C.lit(layer)) return set;
    const fx = C.lit(layer), k = key(fx);
    colour.appendChild(el('label', null, k === 'color' ? 'Its colour' : 'Its box'));
    colour.appendChild(colorField(read, v => { FM.setProp(fx.params, k, v, FM.time); }, { of: [fx.params, k], landed: again, after: again }));
    set.appendChild(colour);
    return set;
  };
  function buildTextExtras(layer, body, rerender) {
    rerender = rerender || function () { FM.inspector.refresh(); };
    const styr = el('div', 'prop-row'); styr.appendChild(el('label', null, 'Style'));
    const sseg = el('div', 'seg');
    const bB = el('button', 'seg-btn' + (layer.bold ? ' on' : ''), 'B'); bB.style.fontWeight = '700';
    bB.addEventListener('click', () => { FM.textBox(layer, () => { layer.bold = !layer.bold; }); bB.classList.toggle('on', layer.bold); FM.requestRender(); commitH(); });
    const iB = el('button', 'seg-btn' + (layer.italic ? ' on' : ''), 'I'); iB.style.fontStyle = 'italic';
    iB.addEventListener('click', () => { FM.textBox(layer, () => { layer.italic = !layer.italic; }); iB.classList.toggle('on', layer.italic); FM.requestRender(); commitH(); });
    sseg.append(bB, iB); styr.appendChild(sseg); body.appendChild(styr);
    if (shapeIA2rOn()) sseg.append(textKey(layer, 'underline', 'U', 'Underline'), textKey(layer, 'caps', 'AA', 'Capitals'));
    if (shapeIA2rOn() && FM.autoCapsOn) body.appendChild(checkRow('Auto capitals', FM.autoCapsOn(), v => { FM.autoCapsOn(v); }));
    if (layer.letterSpacing == null) layer.letterSpacing = 0;
    if (layer.lineHeight == null) layer.lineHeight = 1.15;
    const spRow = rangeRow('Spacing', () => layer.letterSpacing, v => { FM.textBox(layer, () => { layer.letterSpacing = v; }); }, -10, 60, 1);
    const spOK = FM.textSpacingOK ? FM.textSpacingOK() : null;
    if (spOK && !spOK.letter) {
      spRow.title = "This browser's canvas cannot space letters, so this slider will move but the text will not.";
    }
    body.appendChild(spRow);
    body.appendChild(rangeRow('Line height', () => layer.lineHeight, v => { layer.lineHeight = v; }, 0.8, 2.5, 0.05));
    const lined = shapeIA2rOn() ? curveLinesRow(layer) : null;
    body.appendChild(rangeRow('Curve', () => layer.textCurve || 0, v => { FM.setTextCurve(layer, v); if (lined) lined.sync(); }, -180, 180, 1));
    if (lined) body.appendChild(lined.row);
    if (!layer.textAnim) layer.textAnim = { preset: 'none', unit: 'char', durIn: 0.6, durOut: 0, stagger: 0.04 };
    const an = layer.textAnim;
    const both = shapeIA2rOn();
    if (both) body.appendChild(textSides(layer, rerender));
    const inFrom = body.childNodes.length;
    const ar2 = el('div', 'prop-row'); ar2.appendChild(el('label', null, 'Animate'));
    const asel = document.createElement('select');
    [['none', 'None'], ['fade', 'Fade in'], ['fade-up', 'Fade up'], ['typewriter', 'Typewriter'], ['pop', 'Pop'], ['slide', 'Slide in'],
     ['drop', 'Drop in'], ['spin', 'Spin in'], ['zoom-out', 'Zoom in from big'], ['stretch', 'Stretch'],
     ...TEXT_MORE.filter(p => both || p[0] === an.preset), ['wave', 'Wave (keeps moving)'], ['jitter', 'Jitter (keeps moving)']].forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === an.preset) o.selected = true; asel.appendChild(o); });
    if (both) asel.addEventListener('change', () => { const o = textOutNow(layer); if (o && !an.out) an.out = o; });
    asel.addEventListener('change', () => { an.preset = asel.value; FM.requestRender(); commitH(); rerender(); });
    ar2.appendChild(asel); body.appendChild(ar2);
    if (an.preset !== 'none') {
      const ur = el('div', 'prop-row'); ur.appendChild(el('label', null, 'By'));
      const usel = document.createElement('select');
      [['char', 'Character'], ['word', 'Word'], ['line', 'Line']].forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === an.unit) o.selected = true; usel.appendChild(o); });
      const typed = an.preset === 'typewriter';
      usel.addEventListener('change', () => { an.unit = usel.value; FM.requestRender(); commitH(); if (typed) rerender(); });
      ur.appendChild(usel); body.appendChild(ur);
      if (typed) {
        const cues = Array.isArray(layer.captions) ? layer.captions : [], most = cues.length ? 0.9 * Math.max.apply(null, cues.map(c => ((c && c.end) || 0) - ((c && c.start) || 0))) : (+layer.duration || 0), up = v => Math.ceil(v * 20 - 1e-6) / 20;
        body.appendChild(rangeRow('Duration in (s)', () => (cues.length ? Math.min(FM.typeTime(layer), up(most)) : FM.typeTime(layer)), v => { an.typeIn = Math.max(0, v); }, 0, cues.length ? Math.max(0.05, up(most)) : Math.max(3, up(most), up(FM.typeTime(layer))), 0.05));
      } else {
        body.appendChild(rangeRow('Duration in (s)', () => an.durIn, v => { an.durIn = Math.max(0, v); }, 0, 3, 0.05));
        body.appendChild(rangeRow('Stagger (s)', () => an.stagger, v => { an.stagger = Math.max(0, v); }, 0, 0.3, 0.01));
      }
      if (!both) body.appendChild(rangeRow('Fade out (s)', () => an.durOut, v => { an.durOut = Math.max(0, v); }, 0, 3, 0.05));
    }
    if (both && textSideOut(layer)) { while (body.childNodes.length > inFrom) body.lastChild.remove(); textOutRows(layer, an, body, rerender); }
    if (layer.captions && layer.captions.length) {
      body.appendChild(el('div', 'cap-title', 'Captions'));
      const capBox = el('div', 'cap-list'); body.appendChild(capBox);
      if (FM.captionsEditor) FM.captionsEditor.mount(capBox, layer);
      if (shapeIA2rOn()) body.appendChild(textBoxRows(layer, 'Caption background'));
      else body.appendChild(checkRow('Caption background', !!layer.captionBg, v => { layer.captionBg = v; FM.requestRender(); }));
    } else {
      const capBtn = el('button', 'btn cap-make', '+ Use as caption track');
      capBtn.addEventListener('click', () => {
        if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive() && FM.textEdit.layerId() === layer.id) FM.textEdit.stop();
        if (FM.captions) FM.captions.makeTrack(layer);
        else { layer.captions = [{ start: 0, end: 2, text: layer.text || 'Caption' }]; layer.text = ''; }
        FM.requestRender(); commitH();
        if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
        if (FM.inspector) FM.inspector.refresh();
      });
      body.appendChild(capBtn);
      if (FM.captionsEditor && FM.captionsEditor.detectRow) {
        body.appendChild(FM.captionsEditor.detectRow(layer, () => { if (FM.inspector) FM.inspector.refresh(); }));
      }
    }
  }
  function drawnFor(layer, draw) {
    const was = FM.history && FM.history.drew ? JSON.stringify(layer, FM.jsonReplacer) : null;
    draw();
    if (was != null) FM.history.drew(layer, was);
  }
  FM._textExtras = (layer, body, rerender) => drawnFor(layer, () => buildTextExtras(layer, body, rerender));
  FM._fullLook = shapeIA2rOn;
  function emIco(node, name) {
    if (!node || !shapeIA2rOn() || !FM.drawnIcon) return node;
    const d = FM.drawnIcon(name);
    if (!d) return node;
    node.textContent = '';
    node.appendChild(d);
    node.setAttribute('data-em', name);
    return node;
  }
  const CAM_TABS = [
    { key: 'view',  label: 'Angle', name: 'Angle', icon: 'M20.5 4.6 4 12l16.5 7.4M12.7 8.1a9.6 9.6 0 0 1 0 7.8' },
    { key: 'focus', label: 'Focus',  name: 'Focus', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9' },
    { key: 'fog',   label: 'Haze',         name: 'Haze', icon: 'M4 16h16M6 19h12M7 13h10a5 5 0 0 0-10 0' },
    { key: 'blur',  label: 'Motion Blur', name: 'Motion', icon: 'M4 8h16M4 12h11M4 16h16M18 12h2' },
  ];
  CHK_ICO.Haze = CHK_ICO.Fog;
  function camLegacyFov(P) { return +(2 * Math.atan((P.height || 1080) / 2 / Math.max(1, (P.height || 1080) * 2)) * 180 / Math.PI).toFixed(1); }
  const CAM_HELP = {
    view: 'Field of view is the lens: wide pushes layers at different depths apart, narrow flattens the scene. Distance moves the camera in and out. Both only matter when layers sit at different depths.',
    focus: 'Focus blur softens layers by their depth. Focus distance is the depth that stays sharp, and Depth of field is how far either side of it also stays sharp. It only works when layers sit at different depths.',
    fog: 'Haze washes far layers towards a colour. A layer at the Near distance is untouched, and at the Far distance it is the haze colour. It only works when layers sit at different depths.',
    blur: 'Motion blur smears the scene while the camera moves. Shutter is how long the shutter stays open (0.5 is what film uses). More Samples is smoother and slower.',
  };
  function camHelp(body) {
    const row = el('div', 'cs-backrow cam-helprow');
    const back = emIco(el('button', 'cs-backbtn', '‹'), 'back'); back.type = 'button';
    back.setAttribute('aria-label', 'Back');
    back.addEventListener('click', () => { FM._camHelp = false; FM.inspector.refresh(); });
    row.appendChild(back);
    row.appendChild(el('div', 'cam-help-title', 'How the camera works'));
    body.appendChild(row);
    const page = el('div', 'cs-helpbody cam-helpbody'), art = el('div', 'cs-lesson');
    const tab = CAM_HELP[FM._camTab] ? FM._camTab : 'view';
    art.appendChild(el('p', 'tut-intro cam-help-own', CAM_HELP[tab]));
    page.appendChild(art);
    body.appendChild(page);
    if (FM.tutorials && FM.tutorials.load && FM.tutorials.render) FM.tutorials.load('15-camera.md').then(src => { if (art.isConnected) FM.tutorials.render(src, art); }, () => {});
    try { back.focus({ preventScroll: true }); } catch (e) {}
  }
  const camRows = () => ({ rangeRow: rangeRow, kfNumRow: kfNumRow, segRow: segRow, keyName: keyframeName, paramName: paramName, after: afterKf });
  function camPanel(layer, body) {
    const P = FM.scene.project;
    if (FM._camHelp && FM._camHelpFor === layer.id) { camHelp(body); return; }
    FM._camHelp = false;
    const tab = CAM_TABS.some(c => c.key === FM._camTab) ? FM._camTab : 'view';
    const rail = el('div', 'cam-rail');
    CAM_TABS.forEach(c => {
      const b = el('button', 'cam-tab' + (c.key === tab ? ' on' : ''));
      b.innerHTML = svgIcon(c.icon); b.title = c.label; b.type = 'button';
      b.appendChild(el('span', 'cam-tab-nm', c.name)); b.setAttribute('aria-label', c.label); b.setAttribute('aria-pressed', String(c.key === tab));
      b.addEventListener('click', () => { FM._camTab = c.key; kfNavSync(); FM.inspector.refresh(); });
      rail.appendChild(b);
    });
    body.appendChild(rail);
    const head = el('div', 'cam-head');
    head.appendChild(el('div', 'insp-sub-label', (CAM_TABS.find(c => c.key === tab) || {}).label));
    const q = el('button', 'cs-help cam-help', '?'); q.type = 'button'; q.title = 'How the camera works';
    q.setAttribute('aria-label', 'How the camera works');
    q.addEventListener('click', () => { FM._camHelp = true; FM._camHelpFor = layer.id; FM.inspector.refresh(); });
    head.appendChild(q);
    body.appendChild(head);
    if (tab === 'blur') {
      if (!layer.motionBlur || typeof layer.motionBlur !== 'object') layer.motionBlur = { enabled: false, shutter: 0.5, samples: 8 };
      const mb = layer.motionBlur;
      body.appendChild(checkRow('Motion blur', !!mb.enabled, v => { mb.enabled = !!v; FM.requestRender(); FM.inspector.refresh(); commitH(); }));
      if (mb.enabled) {
        body.appendChild(rangeRow('Shutter', () => (mb.shutter != null ? mb.shutter : 0.5),
          v => { mb.shutter = Math.max(0, Math.min(12, v)); FM.requestRender(); }, 0, 12, 0.05));
        body.appendChild(rangeRow('Samples', () => Math.round(mb.samples || 8),
          v => { mb.samples = Math.max(2, Math.min(32, Math.round(v))); FM.requestRender(); }, 2, 32, 1));
      }
      return;
    }
    const flat = !((FM.scene && FM.scene.layers) || []).some(l => l && l !== layer && l.transform && l.transform.z != null && Math.abs(FM.evalProp(l.transform.z, FM.time) || 0) > 0.5) && !(FM.film && !FM.film.flat(layer, FM.time));
    const depthRow = r => { if (flat) { r.classList.add('bs-rows-off'); r.title = 'Needs layers at different depths (Z)'; const n = r.querySelector('label'); if (n && FM.film && FM.fullEditor()) n.appendChild(el('small', 'cam-why', 'Needs 3D')); } body.appendChild(r); };
    if (tab === 'view') {
      if (FM.film && FM.fullEditor()) body.appendChild(kfNumRow(layer, 'camDepth', 'Depth', 0, 100, 1, 0, ''));
      depthRow(rangeRow('Field of view', () => (layer.fov != null ? FM.evalProp(layer.fov, FM.time) : camLegacyFov(P)),
        v => { layer.fov = Math.max(5, Math.min(160, v)); FM.requestRender(); }, 5, 160, 0.5));
      depthRow(rangeRow('Distance', () => -(layer.transform.z != null ? FM.evalProp(layer.transform.z, FM.time) : 0),
        v => { FM.setTransform(layer, 'z', -Math.round(v), FM.time); FM.requestRender(); }, -2000, 4000, 5));
      return;
    }
    if (tab === 'focus') {
      if (!layer.focus) layer.focus = { enabled: false, distance: 0, dof: 200, blur: 0.5 };
      const f = layer.focus;
      if (FM.film && FM.fullEditor()) body.appendChild(FM.film.focusRow(layer, camRows()));
      body.appendChild(checkRow('Focus blur', !!f.enabled, v => { f.enabled = v; FM.requestRender(); FM.inspector.refresh(); commitH(); }));
      if (!f.enabled) return;
      depthRow(rangeRow('Focus distance', () => (f.on && FM.film ? Math.round(FM.film.sharp(layer, FM.time, P, FM.evalProp(f.distance, FM.time) || 0)) : FM.evalProp(f.distance, FM.time) || 0), v => { f.distance = Math.round(v); delete f.on; FM.requestRender(); }, -2000, 4000, 5, () => { if (FM.film) FM.inspector.refresh(); }));
      depthRow(rangeRow('Depth of field', () => FM.evalProp(f.dof, FM.time) || 200, v => { f.dof = Math.max(1, Math.round(v)); FM.requestRender(); }, 1, 3000, 5));
      depthRow(rangeRow('Blur strength', () => FM.evalProp(f.blur, FM.time) || 0, v => { f.blur = Math.max(0, Math.min(2, v)); FM.requestRender(); }, 0, 2, 0.05));
      return;
    }
    if (!layer.fog) layer.fog = { enabled: false, color: '#ffffff', near: 0, far: Math.round((P.height || 1080) * 2) };
    const g = layer.fog;
    body.appendChild(checkRow('Haze', !!g.enabled, v => { g.enabled = v; FM.requestRender(); FM.inspector.refresh(); commitH(); }));
    if (!g.enabled) return;
    const cr = el('div', 'prop-row'); cr.appendChild(el('label', null, 'Colour'));
    cr.appendChild(colorField(() => g.color || '#ffffff', v => { g.color = v; FM.requestRender(); }, { of: [g, 'color'] }));
    body.appendChild(cr);
    const fogNear = () => FM.evalProp(g.near, FM.time) || 0, fogFar = () => FM.evalProp(g.far, FM.time) || 0;
    body.appendChild(rangeRow('Near distance', fogNear, v => { g.near = Math.round(Math.min(v, fogFar())); FM.requestRender(); }, -2000, 4000, 5, null, 0, fogFar));
    body.appendChild(rangeRow('Far distance', fogFar, v => { g.far = Math.round(Math.max(v, fogNear())); FM.requestRender(); }, -2000, 8000, 5, null, 0, null, fogNear));
  }
  function buildCategory(key, layer, body) {
    if (key === 'cameraopts') { camPanel(layer, body); return; }
    if (key === 'moves') { FM.film.page(layer, body, camRows()); return; }
    if (key === 'followers') { FM.lead.page(layer, body, { rangeRow: rangeRow, commit: commitH }); return; }
    if (key === 'beat') { FM.beat.page(layer, body); return; }
    if (key === 'transform') {
      const tp = moveTransformPanel(layer);
      body.appendChild(tp);
      headTools(tp.querySelector(':scope > .mt-rail-left'));
      if (layer.type !== 'camera' || layer.parent) body.appendChild(parentControl(layer));
      if (layer.type !== 'group' && (layer.behaviors || []).some(b => b && b.type)) { const bb = behaviorsBlock(layer); if (bb) body.appendChild(bb); }
    } else if (key === 'volume') {
      if (isAudioOnly(layer) && FM.replaceMedia) {
        const rep = el('button', 'btn fill-media-pick insp-replace-media', 'Replace media…');
        rep.type = 'button';
        rep.addEventListener('click', () => FM.replaceMedia(layer.id));
        body.appendChild(rep);
      }
      const vp = volumePanel(layer);
      body.appendChild(vp);
      headTools(vp.querySelector('.vol-fr > .mt-rail-left'), 'vol-head');
    } else if (key === 'speed') {
      if (layer.speed == null) layer.speed = 1;
      const spRow = el('div', 'mt-panel spd-panel');
      const rail = el('div', 'mt-rail mt-rail-left');
      const spAnim = FM.isAnimated(layer.speed), spHere = FM.hasKeyframeAt(layer.speed, FM.time);
      const kfBtn = el('button', 'mt-kf' + (spAnim ? ' active' : '') + (spHere ? ' here' : ''), '◆');
      keyframeName(kfBtn, 'Speed', () => layer.speed);
      kfBtn.title = spHere ? 'Remove the speed keyframe at the playhead' : 'Keyframe the speed at the playhead (speed ramp)';
      kfBtn.addEventListener('click', () => { FM.toggleProp(layer, 'speed', FM.time, 1); FM.requestRender(); FM.seekVideosToTime(); if (FM.timeline) FM.timeline.rebuild(); FM.inspector.refresh(); commitH(); });
      rail.appendChild(kfBtn);
      const easeBtn = el('button', 'mt-ease'); easeBtn.innerHTML = MT_ICONS.ease; easeBtn.title = 'Speed easing curve';
      easeBtn.addEventListener('click', () => { FM._spdEasing = true; FM.inspector.refresh(); });
      rail.appendChild(easeBtn);
      spRow.appendChild(rail);
      const spCenter = el('div', 'mt-center spd-center');
      function spdSolve(toEnd) {
        if (FM.isAnimated(layer.speed)) {
          if (FM.toast) FM.toast('This clip has a speed ramp. Solving one speed would throw the ramp away', 2800);
          return;
        }
        const span = spanOf(layer);
        const end = layer.start + layer.duration;
        const want = toEnd ? (FM.time - layer.start) : (end - FM.time);
        if (!(want > 0.02)) {
          if (FM.toast) FM.toast(toEnd ? 'Put the playhead after the clip starts' : 'Put the playhead before the clip ends', 2400);
          return;
        }
        let sp = span / want;
        sp = Math.max(SPD_MIN, Math.min(SPD_MAX, sp));
        const durBefore = layer.duration;
        layer.speed = sp;
        layer.duration = Math.max(0.1, span / sp);
        const mm = FM.media.get(layer.id);
        const srcDur = (mm && mm.duration) ? mm.duration : Infinity;
        if (layer.type === 'video' && isFinite(srcDur)) {
          layer.duration = Math.max(0.1, Math.min(layer.duration, (srcDur - (layer.trimStart || 0)) / sp));
        }
        keepSpan(layer, sp, span);
        if (!toEnd) layer.start = end - layer.duration;
        toLines(layer, !toEnd);
        if (durBefore > 0 && FM.scaleLayerKeyframes) FM.scaleLayerKeyframes(layer, layer.duration / durBefore, toEnd ? layer.start : end);
        if (FM.refitGroupsFor) FM.refitGroupsFor(layer);
        const newEnd = layer.start + layer.duration;
        if (newEnd > FM.scene.project.duration) FM.scene.project.duration = newEnd;
        const m2 = FM.media.get(layer.id);
        if (m2 && m2.el) { try { m2.el.playbackRate = Math.min(16, Math.max(0.0625, sp)); } catch (e) {} }
        FM.seekVideosToTime(); FM.timeline.rebuild(); commitH(); FM.inspector.refresh();
        if (FM.toast) FM.toast('Speed ' + (Math.round(sp * 100) / 100) + '×', 1600);
      }
      {
        const sbar = el('div', 'spd-solve-row');
        const mk = (title, icon, toEnd) => {
          const b = el('button', 'qr-btn spd-solve');
          b.title = title; b.innerHTML = svgIcon(icon);
          b.setAttribute('aria-label', title);
          b.addEventListener('click', () => spdSolve(toEnd));
          sbar.appendChild(b);
        };
        mk('Speed so the clip STARTS at the playhead (the end stays put)', 'M6 4v16M6 4h4M6 20h4M14 4v16', false);
        mk('Speed so the clip ENDS at the playhead (the start stays put)', 'M18 4v16M18 4h-4M18 20h-4M10 4v16', true);
        if (sbar.children[0]) sbar.children[0].dataset.name = 'Start at playhead';
        if (sbar.children[1]) sbar.children[1].dataset.name = 'End at playhead';
        spCenter.appendChild(sbar);
      }
      const smSpeed = !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
      const spdPct = () => Math.round((FM.evalProp(layer.speed, FM.time) || 1) * 100);
      const setSpdPct = v => {
        const sp = Math.max(SPD_MIN, v / 100);
        if (FM.isAnimated(layer.speed)) {
          FM.setProp(layer, 'speed', sp, FM.time);
        } else {
          FM.setClipSpeed(layer, sp);
        }
        const m = FM.media.get(layer.id); if (m && m.el) { try { m.el.playbackRate = Math.min(16, Math.max(0.0625, FM.evalProp(layer.speed, FM.time) || 1)); } catch (e) {} }
        FM.seekVideosToTime();
        FM.timeline.rebuild();
      };
      const spdDial = !smSpeed && !!(FM.newLook && FM.newLook.on && FM.newLook.on());
      const spdBack = spdDial && root ? root.querySelector(':scope > .cat-back') : null;
      if (spdBack) {
        const head = el('div', 'cat-head-row spd-head'), tools = el('div', 'spd-head-tools');
        spdBack.replaceWith(head);
        spdBack.classList.add('cat-back-flex');
        tools.append(kfBtn, easeBtn);
        head.append(spdBack, tools);
        rail.remove();
      }
      if (spdDial) spCenter.appendChild(speedDial(() => (FM.evalProp(layer.speed, FM.time) || 1) * 100, setSpdPct, () => { commitH(); FM.inspector.refresh(); }, SPD_MIN * 100, SPD_MAX * 100));
      else spCenter.appendChild(rangeRow('Speed %', spdPct, setSpdPct, smSpeed ? 25 : SPD_MIN * 100, smSpeed ? 400 : SPD_MAX * 100, 5, () => FM.inspector.refresh(), 5));
      spRow.appendChild(spCenter);
      if (spdDial && FM.speedWheel) spCenter.querySelector(':scope > .spd-dial').replaceWith(FM.speedWheel(() => (FM.evalProp(layer.speed, FM.time) || 1) * 100, setSpdPct, () => { commitH(); FM.inspector.refresh(); }, SPD_MIN * 100, SPD_MAX * 100));
      body.appendChild(spRow);
      if (layer.type === 'video') {
        if (layer.frameBlend == null) layer.frameBlend = false;
        const short = (row, name) => {
          const c = row.querySelector('input');
          if (document.body.classList.contains('n-line') && c) { const all = row.textContent.trim(); row.dataset.short = name; row.title = all; c.setAttribute('aria-label', all); }
          return row;
        };
        body.appendChild(short(checkRow('Smooth slow-motion (frame blend)', layer.frameBlend, async v => {
          layer.frameBlend = v;
          if (v) await FM.ensureReverseCache(layer); else if (FM.maybeClearCache) FM.maybeClearCache(layer);
          FM.requestRender(); FM.seekVideosToTime();
        }, 'blend'), 'Smooth slow'));
        body.appendChild(short(checkRow('Reverse (video + audio)', layer.reversed, async v => {
          layer.reversed = v; FM.timeline.rebuild();
          if (v) await FM.ensureReverseCache(layer); else if (FM.maybeClearCache) FM.maybeClearCache(layer);
          FM.requestRender(); FM.seekVideosToTime();
          if (FM.reconcileAudio) FM.reconcileAudio();
        }, 'reverse'), 'Reverse'));
      }
    } else if (key === 'blend') {
      const before = body.children.length + 1;
      if (fullWanted()) body.appendChild(opacityDeskRow(layer));
      else body.appendChild(transformRow(layer, 'opacity', 'Opacity', { step: 0.01, dp: 2, ease: true, slider: { min: 0, max: 1, step: 0.01 } }));
      { const k = body.querySelector('.im2-opa .fx-kf'); if (k) k.addEventListener('click', () => { if (FM.timeline) FM.timeline.rebuild(); }); }
      const CATS = [
        ['Basic', [['normal', 'Normal']]],
        ['Cutout', [['mask-include', 'Stencil'], ['mask-exclude', 'Punch Out']]],
        ['Brighten', [['screen', 'Screen'], ['lighten', 'Lighten'], ['lighter-color', 'Brightest Colour'], ['color-dodge', 'Colour Dodge'], ['linear-dodge', 'Add']]],
        ['Deepen', [['multiply', 'Multiply'], ['darken', 'Darken'], ['darker-color', 'Deepest Colour'], ['color-burn', 'Colour Burn'], ['linear-burn', 'Linear Burn']]],
        ['Punch', [['overlay', 'Overlay'], ['soft-light', 'Soft Light'], ['hard-light', 'Hard Light'], ['soft-overlay', 'Gentle Overlay'], ['vivid-light', 'Vivid Light'], ['linear-light', 'Linear Light'], ['pin-light', 'Pin Light']]],
        ['Tint', [['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Colourise'], ['luminosity', 'Luminance']]],
        ['Invert', [['difference', 'Difference'], ['exclusion', 'Exclusion'], ['subtract', 'Minus'], ['divide', 'Ratio']]],
      ];
      const FAMILY = { add: 'Brighten' };
      const cur = layer.blendMode || 'normal';
      CATS.forEach(c => { const fam = FAMILY[cur]; if (fam === c[0] && !c[1].some(m => m[0] === cur)) c[1].push([cur, cur.charAt(0).toUpperCase() + cur.slice(1)]); });
      const catOf = m => { const hit = CATS.find(c => c[1].some(x => x[0] === m)); return hit ? hit[0] : CATS[0][0]; };
      const activeCat = catOf(cur);
      if (FM.newLook && FM.newLook.on && FM.newLook.on()) body.appendChild(blendStrip(layer, CATS, cur, activeCat));
      if (!FM._blendOpen) FM._blendOpen = {};
      CATS.forEach(([name, modes]) => {
        const single = modes.length === 1;
        const row = el('div', 'blend-cat' + (activeCat === name ? ' active' : '') + (single ? ' blend-cat-single' : ''));
        const head = el('button', 'blend-cat-head');
        const open = !single && !!FM._blendOpen[name];
        const curIn = modes.find(m => m[0] === cur);
        if (single) {
          head.innerHTML = '<span class="blend-cat-name">' + modes[0][1] + '</span>' + (curIn ? '<span class="blend-check">✓</span>' : '');
          head.addEventListener('click', () => { layer.blendMode = modes[0][0]; FM.requestRender(); FM.inspector.refresh(); commitH(); });
        } else {
        head.innerHTML = '<span class="blend-arrow">' + (open ? '▾' : '▸') + '</span><span class="blend-cat-name">' + name + '</span>' +
          (curIn ? '<span class="blend-cur">' + curIn[1] + '</span><span class="blend-check">✓</span>' : '');
        head.addEventListener('click', () => { const was = !!FM._blendOpen[name]; FM._blendOpen = {}; if (!was) { FM._blendOpen[name] = true; pendingReveal = { sel: '.blend-list' }; } FM.inspector.refresh(); });
        }
        row.appendChild(head);
        if (open) {
          const list = el('div', 'blend-list');
          modes.forEach(([mode, label]) => {
            const b = el('button', 'blend-mode' + (cur === mode ? ' on' : ''), label);
            b.addEventListener('click', () => {
              if (stencilRefused(layer, mode)) return;
              layer.blendMode = mode; FM.requestRender(); FM.inspector.refresh(); commitH();
            });
            list.appendChild(b);
          });
          row.appendChild(list);
        }
        body.appendChild(row);
      });
      if (layer.type === 'null' && FM.lead) FM.lead.dim(body, before);
    } else if (key === 'captions') {
      if (!FM.captionsEditor) {
        body.appendChild(el('div', 'insp-hint', 'The captions editor failed to load. Hard-refresh and try again.'));
      } else if (Array.isArray(layer.captions)) {
        const host = el('div', 'cap-host');
        FM.captionsEditor.mount(host, layer);
        body.appendChild(host);
      } else {
        const mk = el('button', 'btn cap-make', '+ Use as caption track');
        mk.addEventListener('click', () => {
          if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive() && FM.textEdit.layerId() === layer.id) FM.textEdit.stop();
          if (FM.captions) FM.captions.makeTrack(layer);
          FM.requestRender(); commitH();
          if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
          if (FM.inspector) FM.inspector.refresh();
        });
        body.appendChild(mk);
        if (FM.captionsEditor.detectRow) {
          body.appendChild(FM.captionsEditor.detectRow(layer, () => { if (FM.inspector) FM.inspector.refresh(); }));
        }
      }
    } else if (key === 'presets') {
      const pwrap = el('div', 'preset-wrap rows');
      const bar = el('div', 'preset-tools');
      const q = el('input', 'preset-search');
      q.type = 'search'; q.placeholder = 'Search presets'; q.value = presetQuery;
      q.setAttribute('aria-label', 'Search presets');
      q.addEventListener('input', () => {
        presetQuery = q.value;
        FM.inspector.refresh();
        const again = document.querySelector('#inspector .preset-search');
        if (again) { again.focus(); const n = again.value.length; try { again.setSelectionRange(n, n); } catch (e) {} }
      });
      bar.appendChild(q);
      const tags = FM.presetTags.list();
      if (presetTag && !tags.some(t => t.toLowerCase() === presetTag.toLowerCase())) presetTag = '';
      if (tags.length) {
        const chips = el('div', 'preset-chips');
        const chip = (label, val) => {
          const b = el('button', 'preset-chip' + (presetTag === val ? ' on' : ''), label);
          b.type = 'button';
          b.addEventListener('click', () => { presetTag = (presetTag === val) ? '' : val; FM.inspector.refresh(); });
          chips.appendChild(b);
        };
        chip('All', '');
        tags.forEach(t => chip(t, t));
        bar.appendChild(chips);
      }
      pwrap.appendChild(bar);
      const tagsOf = k => FM.presetTags.get(k);
      const passes = (name, key) => {
        const t = tagsOf(key);
        if (presetTag && t.map(x => x.toLowerCase()).indexOf(presetTag.toLowerCase()) < 0) return false;
        const needle = presetQuery.trim().toLowerCase();
        if (!needle) return true;
        return name.toLowerCase().indexOf(needle) >= 0 || t.some(x => x.toLowerCase().indexOf(needle) >= 0);
      };
      const byTag = list => list.filter(x => tagsOf(x._k).length).concat(list.filter(x => !tagsOf(x._k).length));
      const canThumb = !!(FM.fxThumbs && FM.fxThumbs.mountApplied);
      let noPreview = false;
      const stamp = o => { const t = JSON.stringify(o) || ''; let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return t.length + '_' + h.toString(36); };
      function presetHoldMenu(anchorEl, o) {
        const r = anchorEl.getBoundingClientRect();
        const store = o.storeKey.slice(0, 2) === 'lp' ? FM.layerPresets : FM.fxPresets;
        FM.contextMenu.show(r.left + 8, r.bottom + 4, [
          { label: 'Rename…', action: () => {
              const to = prompt('Rename preset:', o.name);
              if (to === null) return;
              if (store.rename(o.name, to) && FM.toast) FM.toast('Renamed to “' + String(to).trim() + '”');
            } },
          { label: 'Tags…', action: () => {
              const now = FM.presetTags.get(o.storeKey);
              const t = prompt('Tags for “' + o.name + '” (separate with commas):', now.join(', '));
              if (t === null) return;
              FM.presetTags.set(o.storeKey, String(t).split(','));
              if (FM.toast) FM.toast(String(t).trim() ? 'Tagged “' + o.name + '”' : 'Tags cleared');
            } }
        ], { from: r, opener: anchorEl });
      }

      function presetRow(o) {
        const row = el('div', 'fxp-row insp-preset-row' + (o.cls || ''));
        if (canThumb && o.applyTo) {
          const th = el('div', 'fxb-thumb fxp-thumb'); th.dataset.cat = o.cat || 'stylize';
          const cv = el('canvas', 'fxb-thumb-cv');
          th.appendChild(cv);
          if (FM.fxThumbs.mountApplied(cv, o.key, layer, o.applyTo)) row.appendChild(th);
          else noPreview = true;
        }
        const txt = el('div', 'fxp-txt');
        const nm = el('button', 'fxp-name insp-preset-name', o.name);
        nm.type = 'button'; nm.title = o.title;
        nm.addEventListener('click', () => { if (nm._held) { nm._held = false; return; } o.onTap(); });
        if (o.storeKey) {
          let ht = null, at = null;
          const stop = () => { if (ht) { clearTimeout(ht); ht = null; } };
          nm.addEventListener('pointerdown', e => {
            stop(); nm._held = false; if (e.button) return;
            at = { x: e.clientX, y: e.clientY };
            ht = setTimeout(() => { ht = null; nm._held = true; presetHoldMenu(nm, o); }, 550);
          });
          ['pointerup', 'pointercancel', 'pointerleave'].forEach(e => nm.addEventListener(e, stop));
          nm.addEventListener('pointermove', e => { if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) stop(); });
          nm.addEventListener('contextmenu', e => { e.preventDefault(); if (nm._held && FM.contextMenu.isOpen()) return; nm._held = !!ht; stop(); presetHoldMenu(nm, o); });
        }
        txt.appendChild(nm);
        if (o.sub) txt.appendChild(el('div', 'fxp-desc', o.sub));
        row.appendChild(txt);
        if (o.onDelete) {
          const d = el('button', 'fxp-del'); d.type = 'button'; d.title = 'Delete this preset';
          d.innerHTML = svgIcon('M6 6l12 12M18 6L6 18');
          d.addEventListener('click', e => { e.stopPropagation(); o.onDelete(); });
          row.appendChild(d);
        }
        return row;
      }
      const lps = byTag(FM.layerPresets.list().map(p => { p._k = 'lp:' + p.name; return p; }))
                    .filter(p => passes(p.name, p._k));
      const shelves = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
      const shelfOf = () => shelves ? el('div', 'preset-shelf') : pwrap;
      pwrap.appendChild(el('div', 'preset-sec', 'Look + animations'));
      const shL = shelfOf();
      const svL = el('button', 'fx-act', 'Save look + animations…');
      svL.addEventListener('click', () => FM.savePresetPrompt && FM.savePresetPrompt(layer));
      shL.appendChild(svL);
      const from = layer.fromPreset;
      if (from && FM.layerPresets.list().some(x => x.name === from)) {
        const up = el('button', 'fx-act insp-preset-update', 'Update “' + from + '”');
        up.title = 'Write this layer’s current look + animations back over the “' + from + '” preset';
        up.addEventListener('click', () => {
          if (FM.layerPresets.update(from, layer) && FM.toast) FM.toast('Updated “' + from + '”');
          FM.inspector.refresh();
        });
        pwrap.appendChild(up);
      }
      if (shL !== pwrap) pwrap.appendChild(shL);
      lps.forEach(p => {
        shL.appendChild(presetRow({
          name: p.name,
          key: 'lp:' + p.name + ':' + stamp(p.data),
          title: 'Apply “' + p.name + '”: look + animations',
          storeKey: p._k,
          sub: tagsOf(p._k).length ? tagsOf(p._k).map(t => '#' + t).join('  ') : 'Look + animations',
          applyTo: doc => FM.layerPresets.applyTo(p.data, doc),
          onTap: () => { const no = FM.layerPresets.apply(p.name, layer), less = lookLeaves(layer, (p.data || {}).effects); if (FM.toast) FM.toast(no || 'Applied “' + p.name + '”' + less); },
          onDelete: () => { FM.layerPresets.remove(p.name); }
        }));
      });
      const fxToo = FM.fxRegistry.takesEffects(layer), shF = fxToo ? shelfOf() : el('div');
      if (fxToo) pwrap.appendChild(el('div', 'preset-sec', 'Effects only'));
      if (fxToo && shF !== pwrap) pwrap.appendChild(shF);
    const sv = el('button', 'fx-act', 'Save effects only as preset'); sv.disabled = !realFx(layer).length;
    sv.title = 'Save every effect on this layer as one preset, without its animation';
      sv.addEventListener('click', () => { const name = prompt('Preset name:', 'My look'); if (!name || !name.trim() || !FM.overPreset(FM.fxPresets, name.trim())) return; if (FM.fxPresets.save(name.trim(), realFx(layer)) && FM.toast) FM.toast('Saved preset “' + name.trim() + '”'); });
      shF.appendChild(sv);
      const usableFx = p => sanitizeFxList((Array.isArray(p.effects) ? JSON.parse(JSON.stringify(p.effects)) : []).filter(knownFx));
      byTag((fxToo ? FM.fxPresets.list() : []).map(p => { p._k = 'fp:' + p.name; return p; }))
        .filter(p => passes(p.name, p._k))
        .filter(p => { if (layer.type !== 'null') return true; const R = FM.fxRegistry, fx = usableFx(p); return !!fx.length && fx.every(f => (FM.isFxContainer(f) ? R.supportsFilter(f, layer) : R.supportsLayer(f.type, layer))); })
        .forEach(p => {
        const raw = Array.isArray(p.effects) ? p.effects : [];
        const fx = usableFx(p);
        const skipped = raw.length - fx.length;
        if (!fx.length) {
          const why = raw.length
            ? ('its ' + raw.length + ' effect' + (raw.length === 1 ? ' is' : 's are') + ' not in this build')
            : 'it was saved empty, or in a format this panel doesn’t read';
          const t0 = '“' + p.name + '” can’t be applied: ' + why + '. Applying it would wipe this layer’s effects, so it does nothing. Remove it with ✕.';
          shF.appendChild(presetRow({
            name: p.name, cls: ' broken', title: t0, sub: why,
            onTap: () => { if (FM.toast) FM.toast('“' + p.name + '” has no effects to apply: ' + why + '. Your effect stack is untouched.', 3600); },
            onDelete: p.builtin ? null : (() => { FM.fxPresets.remove(p.name); })
          }));
          return;
        }
        const t1 = (p.builtin ? 'Built-in: apply “' : 'Apply “') + p.name + '” (' + fx.length + ' effect' + (fx.length === 1 ? '' : 's') +
          (skipped ? ', ' + skipped + ' skipped: not in this build' : '') + ')';
        shF.appendChild(presetRow({
          name: p.name,
          key: 'fp:' + p.name + ':' + stamp(fx),
          cls: p.builtin ? ' builtin' : '',
          cat: (FM.fxRegistry.get(fx[0].type) || {}).category || 'stylize',
          title: t1,
          storeKey: p.builtin ? '' : p._k,
          sub: (tagsOf(p._k).map(t => '#' + t).join('  ') + ' ' +
                fx.length + ' effect' + (fx.length === 1 ? '' : 's') + (skipped ? ' · ' + skipped + ' skipped' : '')).trim(),
          applyTo: doc => { doc.effects = usableFx(p).map(e => JSON.parse(JSON.stringify(e))); },
          onTap: () => {
            const use = usableFx(p);
            if (!use.length) { if (FM.toast) FM.toast('“' + p.name + '” has no effects to apply. Your effect stack is untouched.', 3600); return; }
            layer.effects = use.map(e => JSON.parse(JSON.stringify(e)));
            FM.inspector.refresh(); FM.timeline.rebuild(); FM.requestRender(); if (FM.history) FM.history.commit();
            if (FM.toast) FM.toast('Applied “' + p.name + '”' + (skipped ? ' (' + skipped + ' effect' + (skipped === 1 ? '' : 's') + ' skipped: not in this build)' : ''));
          },
          onDelete: p.builtin ? null : (() => { FM.fxPresets.remove(p.name); })
        }));
      });
      body.appendChild(pwrap);
    } else if (key === 'effects') {
      const tab = fxTabFor(layer);
      const TABS = ['visual', 'filters', 'audio'];
      body.appendChild(fxModeToggle(layer, tab, k => {
        if (k === 'filters' && fltBeside()) return;
        clearFilterPreview(); fxTab = k; FM._fxEasing = null; kfNavSync(); FM.inspector.refresh();
      }));
      probeAudioSide(layer, id => { const cur = FM.selectedLayer(FM.scene); if (cur && cur.id === id && view === 'effects') FM.inspector.refresh(); });
      if (tab === 'filters') {
        body.appendChild(filtersSection(layer));
      } else if (tab === 'audio') {
        const s = audioFxSection(layer);
        const h4 = s.querySelector('h4'); if (h4) h4.remove();
        body.appendChild(s);
      } else {
        const s = effectsSection(layer);
        const h4 = s.querySelector('h4'); if (h4) h4.remove();
        body.appendChild(s);
      }
    } else if (key === 'color') {
      if ((layer.type === 'video' || layer.type === 'image') && FM.replaceMedia) {
        const rep = el('button', 'btn fill-media-pick insp-replace-media', 'Replace media…');
        rep.type = 'button';
        rep.addEventListener('click', () => FM.replaceMedia(layer.id));
        body.appendChild(rep);
      }
      fillPanel(layer, body);
      if (layer.type !== 'shape' && layer.type !== 'text' && FM.fillModeOf(layer) === 'none') {
        body.appendChild(el('div', 'insp-sub-label', 'Colour Tune'));
        const cwBox = el('div', 'cw-box'); body.appendChild(cwBox);
        if (FM.colorWheel) FM.colorWheel.mount(cwBox, layer);
        if (!layer.colorGrade) layer.colorGrade = { hue: 0, sat: 1 };
        const cg = layer.colorGrade;
        if (cg.lift == null) cg.lift = 0; if (cg.gamma == null) cg.gamma = 1; if (cg.gain == null) cg.gain = 1;
        body.appendChild(el('div', 'insp-sub-label', 'Grade (lift / gamma / gain)'));
        body.appendChild(rangeRow('Lift', () => cg.lift, v => { cg.lift = v; }, -0.3, 0.3, 0.01));
        body.appendChild(rangeRow('Gamma', () => cg.gamma, v => { cg.gamma = v; }, 0.3, 3, 0.05));
        body.appendChild(rangeRow('Gain', () => cg.gain, v => { cg.gain = v; }, 0, 3, 0.02));
      }
    } else if (key === 'border') {
      if (FM._bsPageFor !== layer.id) FM._bsPage = null;
      FM._bsPageFor = layer.id;
      const bsPage = FM._bsPage || null;
      const bsKinds = [];
      const bsRows = el('div', 'bs-page-rows');
      const bsGrid = el('div', 'bs-tiles');
      const openKind = isOpenStroke(layer);
      const canBorder = layer.type === 'shape' || layer.type === 'text' || layer.type === 'group'
                        || layer.type === 'video' || layer.type === 'image';
      if (canBorder) {
        if (!layer.stroke) layer.stroke = { enabled: false, width: layer.type === 'text' ? 6 : 8, color: layer.type === 'text' ? '#000000' : '#ffffff' };
        const stk = layer.stroke;
        if (stk.position == null) stk.position = (layer.type === 'text' || layer.type === 'group') ? 'outside' : 'center';
        bsKinds.push({ kind: 'outline', label: 'Outline', on: !!stk.enabled, set: v => { stk.enabled = v; FM.requestRender(); FM.inspector.refresh(); } });
        if (bsPage === 'outline') {
          if (layer.type !== 'group' && !openKind) bsRows.appendChild(segRow('Position', [['inside', 'Inside'], ['center', 'Centre'], ['outside', 'Outside']], () => stk.position, v => { stk.position = v; }));
          bsRows.appendChild(kfColorRow(stk, 'color', 'Colour', stk.color || '#ffffff'));
          if (!openKind) bsRows.appendChild(kfNumRow(stk, 'width', 'Size', 0, 100, 1, 6, ''));
        }
      }
      if (layer.type === 'shape') {
        const outlineOn = () => { if (openKind) return; if (!layer.stroke) layer.stroke = { enabled: true, width: 8, color: '#ffffff' }; else layer.stroke.enabled = true; };
        const tp0 = layer.trimPath;
        bsKinds.push({ kind: 'trim', label: 'Trim path', on: !!(tp0 && tp0.enabled), set: v => {
          if (v) { if (!layer.trimPath) layer.trimPath = { enabled: true, start: 0, end: 1, offset: 0 }; else layer.trimPath.enabled = true; outlineOn(); }
          else if (layer.trimPath) layer.trimPath.enabled = false;
          FM.requestRender(); FM.inspector.refresh();
        } });
        if (bsPage === 'trim') {
          const tp = layer.trimPath || { enabled: false, start: 0, end: 1, offset: 0 };
          bsRows.appendChild(kfScaledRow(tp, 'start', 'Start', 0, 100, 1, 0, '%', 100));
          bsRows.appendChild(kfScaledRow(tp, 'end', 'End', 0, 100, 1, 100, '%', 100));
          bsRows.appendChild(kfScaledRow(tp, 'offset', 'Offset', 0, 100, 1, 0, '%', 100));
        }
        if (!layer.stroke) layer.stroke = { enabled: false, width: 8, color: '#ffffff' };
        const dstroke = layer.stroke;
        bsKinds.push({ kind: 'dashes', label: 'Dashes', on: !!(dstroke.dash && dstroke.dash.enabled), set: v => {
          if (v) { if (!dstroke.dash) dstroke.dash = { enabled: true, length: 12, gap: 8, offset: 0 }; else dstroke.dash.enabled = true; outlineOn(); }
          else if (dstroke.dash) dstroke.dash.enabled = false;
          FM.requestRender(); FM.inspector.refresh();
        } });
        if (bsPage === 'dashes') {
          const dh = dstroke.dash || { enabled: false, length: 12, gap: 8, offset: 0 };
          bsRows.appendChild(rangeRow('Length', () => dh.length, v => { dh.length = Math.max(0, v); }, 0, 100, 1));
          bsRows.appendChild(rangeRow('Gap', () => dh.gap, v => { dh.gap = Math.max(0, v); }, 0, 100, 1));
          bsRows.appendChild(kfNumRow(dh, 'offset', 'Offset', -200, 200, 1, 0, ''));
        }
      }
      if (!layer.shadow) layer.shadow = { enabled: false, blur: 16, dx: 0, dy: 0, color: '#000000', alpha: 100 };
      const sh = layer.shadow;
      if (sh.alpha == null) sh.alpha = 100;
      bsKinds.push({ kind: 'shadow', label: 'Shadow', on: !!sh.enabled, set: v => { sh.enabled = v; FM.requestRender(); FM.inspector.refresh(); } });
      if (bsPage === 'shadow') {
        const body = bsRows;
        const animated = p => p != null && typeof p === 'object';
        const keepOffsets = () => { if (!animated(sh.dx) && !animated(sh.dy) && (sh.dx || sh.dy)) shadowOffsets[layer.id] = { dx: sh.dx || 0, dy: sh.dy || 0 }; };
        let styleRow = null;
        if (!animated(sh.dx) && !animated(sh.dy)) {
          styleRow = segRow('Style', [['soft', 'Soft'], ['drop', 'Drop']],
            () => ((sh.dx || 0) === 0 && (sh.dy || 0) === 0) ? 'soft' : 'drop',
            v => {
              if (v === 'soft') { keepOffsets(); sh.dx = 0; sh.dy = 0; }
              else if (!(sh.dx || sh.dy)) { const o = shadowOffsets[layer.id]; sh.dx = o ? o.dx : 8; sh.dy = o ? o.dy : 8; }
            });
          body.appendChild(styleRow);
        }
        const offsetWrote = () => { keepOffsets(); if (styleRow && styleRow._repaint) styleRow._repaint(); };
        body.appendChild(kfColorRow(sh, 'color', 'Colour', sh.color || '#000000'));
        body.appendChild(kfNumRow(sh, 'blur', 'Size', 0, 100, 1, 16, ''));
        body.appendChild(kfNumRow(sh, 'alpha', 'Alpha', 0, 100, 1, 100, '%'));
        body.appendChild(kfNumRow(sh, 'dx', 'Position X', -200, 200, 1, 0, '', offsetWrote));
        body.appendChild(kfNumRow(sh, 'dy', 'Position Y', -200, 200, 1, 0, '', offsetWrote));
      }
      if (layer.type === 'shape') {
        const rp0 = layer.repeater;
        bsKinds.push({ kind: 'repeater', label: 'Repeater', on: !!(rp0 && rp0.enabled), wide: true, set: v => {
          if (v) { if (!layer.repeater) layer.repeater = { enabled: true, copies: 3, offsetX: 40, offsetY: 0, rotation: 0, scale: 1, opacity: 1, anchorX: 0.5, anchorY: 0.5 }; else layer.repeater.enabled = true; }
          else if (layer.repeater) layer.repeater.enabled = false;
          FM.requestRender(); FM.inspector.refresh();
        } });
        if (bsPage === 'repeater') {
          const rp = layer.repeater || { enabled: false, copies: 3, offsetX: 40, offsetY: 0, rotation: 0, scale: 1, opacity: 1, anchorX: 0.5, anchorY: 0.5 };
          bsRows.appendChild(kfNumRow(rp, 'copies', 'Copies', 1, 50, 1, 3, ''));
          bsRows.appendChild(kfNumRow(rp, 'offsetX', 'Offset X', -500, 500, 1, 40, ''));
          bsRows.appendChild(kfNumRow(rp, 'offsetY', 'Offset Y', -500, 500, 1, 0, ''));
          bsRows.appendChild(kfNumRow(rp, 'rotation', 'Rotation', -360, 360, 1, 0, '°'));
          bsRows.appendChild(kfNumRow(rp, 'scale', 'Scale', 0.1, 2, 0.01, 1, ''));
          bsRows.appendChild(kfScaledRow(rp, 'opacity', 'Opacity falloff', 0, 100, 1, 100, '%', 100));
        }
      }
      const bsCur = bsKinds.filter(k => k.kind === bsPage)[0] || null;
      if (!bsCur) {
        FM._bsPage = null;
        bsKinds.forEach(k => bsGrid.appendChild(bsTile(k.kind, k.label, k.on, () => { FM._bsPage = k.kind; FM.inspector.refresh(); }, k.wide)));
        body.appendChild(bsGrid);
      } else {
        const head = el('div', 'bs-head');
        const back = el('button', 'bs-back', '‹');
        back.type = 'button'; back.title = 'Back to Outline & Shadows'; back.setAttribute('aria-label', 'Back to Outline & Shadows');
        back.addEventListener('click', () => { FM._bsPage = null; FM.inspector.refresh(); });
        const name = el('div', 'bs-title', bsCur.label);
        const sw = el('button', 'bs-onoff' + (bsCur.on ? ' on' : ''));
        sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', bsCur.on ? 'true' : 'false');
        sw.setAttribute('aria-label', bsCur.label + (bsCur.on ? ' is on' : ' is off'));
        sw.appendChild(el('span', 'bs-knob'));
        sw.addEventListener('click', () => { bsCur.set(!bsCur.on); commitH(); });
        head.append(back, name, sw);
        body.appendChild(head);
        if (!bsCur.on) { bsRows.classList.add('bs-rows-off'); bsRows.setAttribute('inert', ''); bsRows.setAttribute('aria-disabled', 'true'); }
        body.appendChild(bsRows);
        const bar = el('div', 'bs-switch');
        bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Outline & Shadows');
        bsKinds.forEach(k => {
          const b = el('button', 'bs-sw' + (k === bsCur ? ' cur' : '') + (k.on ? ' lit' : ''));
          b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === bsCur ? 'true' : 'false');
          b.setAttribute('aria-label', k.label + (k.on ? ', on' : ', off'));
          const art = el('span', 'bs-art'); art.innerHTML = BS_ART[k.kind] || '';
          b.append(art, el('span', 'bs-sw-name', k.label));
          b.addEventListener('click', () => { if (k === bsCur) return; FM._bsPage = k.kind; FM.inspector.refresh(); });
          bar.appendChild(b);
        });
        body.appendChild(bar);
      }
    } else if (key === 'element') {
      if (false) (function () {
        const candidates = FM.scene.layers.filter(l => l.id !== layer.id && !FM.isAncestor(FM.scene, layer.id, l.id));
        const row = el('div', 'prop-row'); row.appendChild(el('label', null, 'Parent'));
        const sel = document.createElement('select');
        const none = document.createElement('option'); none.value = ''; none.textContent = 'None'; if (!layer.parent) none.selected = true; sel.appendChild(none);
        candidates.forEach(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; if (layer.parent === c.id) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', () => { layer.parent = sel.value || null; FM.requestRender(); FM.inspector.refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); commitH(); });
        row.appendChild(sel); body.appendChild(row);
        if (layer.parent) {
          if (!layer.parentMode) layer.parentMode = 'normal';
          const mr = el('div', 'prop-row'); mr.appendChild(el('label', null, 'Link rotation'));
          const msel = document.createElement('select');
          [['normal', 'Normal'], ['locked', 'Locked (upright)'], ['weighted', 'Weighted']].forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === layer.parentMode) o.selected = true; msel.appendChild(o); });
          msel.addEventListener('change', () => { layer.parentMode = msel.value; FM.requestRender(); FM.inspector.refresh(); commitH(); });
          mr.appendChild(msel); body.appendChild(mr);
          if (layer.parentMode === 'weighted') {
            if (layer.parentWeight == null) layer.parentWeight = 0.5;
            body.appendChild(rangeRow('Weight', () => layer.parentWeight, v => { layer.parentWeight = Math.max(0, Math.min(1, v)); }, 0, 1, 0.05));
          }
        }
      })();
      if (layer.type === 'text') {
        buildTextExtras(layer, body);
      }
      if (layer.type === 'shape' && FM.isPointShape && FM.isPointShape(layer)) {
        if (ptsFor !== layer.id) { ptsFor = layer.id; ptsTab = 'points'; }
        if (ptsOnShape(layer)) { if (FM.pointEdit && FM.pointEdit.isActive()) FM.pointEdit.stop(); }
        else if (FM.pointEdit && !layer.locked && (!FM.pointEdit.isActive() || FM.pointEdit.layerId() !== layer.id)) FM.pointEdit.start(layer.id, { embedded: true });
        editPointsTools(layer, body);
        if (layer.shape === 'path' && !layer.closed) {
          const pen = frameLook() && FM.drawnIcon ? FM.drawnIcon('pen', 'insp-pen') : null;
          const more = el('button', 'btn', pen ? 'Draw more' : '✎  Draw more');
          if (pen) { pen.setAttribute('width', '24'); pen.setAttribute('height', '24'); pen.setAttribute('data-em', 'pen'); more.insertBefore(pen, more.firstChild); more.classList.add('insp-dmore'); }
          more.style.cssText = 'width:100%;margin:2px 0 8px;';
          more.addEventListener('click', () => { if (FM.startDraw) FM.startDraw('freehand', { layerId: layer.id }); });
          body.appendChild(more);
          body.appendChild(el('div', 'insp-sub-label', 'Draw-on'));
          body.appendChild(kfNumRow(layer, 'trimStart', 'Draw from', 0, 100, 1, 0, '%'));
          body.appendChild(kfNumRow(layer, 'trimEnd', 'Draw to', 0, 100, 1, 100, '%'));
          _turnRows = null; if (FM.shapeTurn && FM.fullEditor() && FM.shapeTurn.softens(layer)) body.appendChild(softRow(layer));
        }
      } else if (layer.type === 'shape' && shapeIA2rOn()) {
        shapeIA2r(layer, body);
        shapeIA2rNow(layer, body);
      } else if (layer.type === 'shape') {
        const P = FM.scene.project;
        const kr = el('div', 'prop-row'); kr.appendChild(el('label', null, 'Shape'));
        const ksel = document.createElement('select');
        const baseKinds = [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['line', 'Line'], ['arc', 'Arc'], ['polygon', 'Polygon'], ['star', 'Star'], ['pie', 'Pie'], ['semicircle', 'Semicircle'], ['ring', 'Ring']]
          .concat(Object.keys(FM.SHAPE_POLYS || {}).map(k => [k, FM.addMenu && FM.addMenu.shapeLabel ? FM.addMenu.shapeLabel(k) : k.charAt(0).toUpperCase() + k.slice(1)]));
        baseKinds.forEach(p => { const o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; if (p[0] === layer.shape) o.selected = true; ksel.appendChild(o); });
        ksel.addEventListener('change', () => { shapeKindPicked(layer, ksel.value); FM.requestRender(); FM.inspector.refresh(); commitH(); });
        kr.appendChild(ksel); body.appendChild(kr);
        const openStroke = isOpenStroke(layer);
        body.appendChild(rangeRow('Width', () => layer.shapeW, v => { layer.shapeW = Math.max(2, v); if (FM.canvasEdit) FM.canvasEdit.update(); }, 4, Math.max(200, P.width), 1));
        body.appendChild(rangeRow('Height', () => layer.shapeH, v => { layer.shapeH = Math.max(2, v); if (FM.canvasEdit) FM.canvasEdit.update(); }, 4, Math.max(200, P.height), 1));
        if (layer.shape === 'rect') body.appendChild(rangeRow('Corner radius', () => layer.cornerRadius || 0, v => { layer.cornerRadius = Math.max(0, v); }, 0, Math.round(Math.min(layer.shapeW, layer.shapeH) / 2), 1));
        const sizeRows = Array.from(body.querySelectorAll('.prop-row--scrub')), sizeNow = [() => layer.shapeW, () => layer.shapeH, () => layer.cornerRadius || 0];
        _shpBoxes = { box: body, sync: () => sizeRows.forEach((r, i) => { const n = sizeNow[i](); Array.from(r.children).forEach(c => { if (c._sync) c._sync(n); }); r.querySelector('.fx-scrub-val').value = n.toFixed(0); }) };
        if (!shapeOwnRows(layer, body) && (layer.shape === 'polygon' || layer.shape === 'star')) body.appendChild(sidesRow(layer));
        turnRows(layer, body);
        if (!layer.stroke) layer.stroke = { enabled: false, width: 8, color: '#ffffff' };
        const stk = layer.stroke;
        if (openStroke) {
          body.appendChild(rangeRow('Line width', () => FM.evalProp(stk.width, FM.time),
            v => { FM.setProp(stk, 'width', Math.max(1, v), FM.time); }, 1, layer.shape === 'path' ? 500 : 60, 1));
        } else {
          body.appendChild(checkRow('Stroke', stk.enabled, v => { stk.enabled = v; FM.requestRender(); FM.inspector.refresh(); }));
          if (stk.enabled) {
            body.appendChild(rangeRow('Stroke width', () => FM.evalProp(stk.width, FM.time),
              v => { FM.setProp(stk, 'width', v, FM.time); }, 0, 60, 1));
            const sr = el('div', 'prop-row'); sr.appendChild(el('label', null, 'Stroke colour'));
            sr.appendChild(colorField(() => FM.evalProp(stk.color, FM.time) || '#ffffff',
              v => { FM.setProp(stk, 'color', v, FM.time); }, { of: [stk, 'color'] }));
            body.appendChild(sr);
          }
        }
      }
      if (layer.type === 'video' || layer.type === 'image') {
        mediaSizePanel(layer, body);
      }
    }
  }
  let kfSel = null;
  const MT_CURVE_OF = { rotation: 'Rotation', rotationX: 'X Tilt', rotationY: 'Y Tilt', scale: 'Scale', scaleX: 'Width', scaleY: 'Height', skewX: 'X Skew', skewY: 'Y Skew' };
  function kfScope(layer) {
    const out = [];
    if (!layer) return out;
    const MT = FM.maskTool, drawn = MT && MT.isActive() && MT.layerId() === layer.id ? (layer.masks || []).find(m => m && m.id === MT.maskId()) : null;
    if (drawn) return [{ key: 'mask:' + drawn.id, prop: drawn.path }];
    if (view === 'effects') {
      if (fxTabFor(layer) === 'audio') {
        const openAfx = (layer.audioFx || []).find(e => e && e._expanded) || null;
        if (openAfx && openAfx.params) Object.keys(openAfx.params).forEach(k => out.push({ key: 'afx:' + k, prop: openAfx.params[k] }));
        return out;
      }
      let openTop = null, openChild = null;
      if (FM.eachFx) FM.eachFx(layer, (fx, path, parent) => {
        if (!fx || !fx._expanded) return;
        if (parent) { if (!openChild && parent._expanded) openChild = fx; } else if (!openTop) openTop = fx;
      });
      const openFx = openChild || openTop || (layer.effects || []).find(e => e && e._expanded) || null;
      if (openFx && openFx.params) Object.keys(openFx.params).forEach(k => out.push({ key: 'fx:' + k, prop: openFx.params[k] }));
      (layer.masks || []).forEach(m => { if (m && m._expanded) out.push({ key: 'mask:' + m.id, prop: m.path }); });
      return out;
    }
    if (view === 'transform') {
      const mode = ALL_MT_MODES.indexOf(FM._mtMode) >= 0 ? FM._mtMode : 'move';
      (MT_PROPS[mode] || []).forEach(k => out.push({ key: 'tf:' + k, prop: layer.transform[k] }));
      return out;
    }
    if (view === 'blend') out.push({ key: 'tf:opacity', prop: layer.transform.opacity });
    else if (view === 'volume') out.push({ key: 'volume', prop: layer.volume });
    else if (view === 'speed') out.push({ key: 'speed', prop: layer.speed });
    else if (view === 'moves') { ['x', 'y', 'scale', 'rotation'].forEach(k => out.push({ key: 'tf:' + k, prop: layer.transform[k] })); ['camHand', 'camLook'].forEach(k => out.push({ key: k, prop: layer[k] })); }
    else if (view === 'cameraopts') {
      const tab = CAM_TABS.some(c => c.key === FM._camTab) ? FM._camTab : 'view';
      if (tab === 'view') out.push({ key: 'camDepth', prop: layer.camDepth }); else if (tab === 'focus') out.push({ key: 'focus.on', prop: layer.focus && layer.focus.on });
    }
    else if (view === 'color') {
      const ck = layer.type === 'text' ? 'color' : 'fill';
      out.push({ key: 'color:' + ck, prop: layer[ck] });
      if (layer.fillGradient) ['ox', 'oy'].forEach(k => out.push({ key: 'color:grad.' + k, prop: layer.fillGradient[k] }));
      ['fillImgX', 'fillImgY'].forEach(k => out.push({ key: 'color:' + k, prop: layer[k] }));
    } else if (view === 'border') {
      const stk = layer.stroke;
      if (stk) {
        out.push({ key: 'bd:stroke.color', prop: stk.color }, { key: 'bd:stroke.width', prop: stk.width });
        if (stk.dash) out.push({ key: 'bd:dash.offset', prop: stk.dash.offset });
      }
      if (layer.trimPath) ['start', 'end', 'offset'].forEach(k => out.push({ key: 'bd:trim.' + k, prop: layer.trimPath[k] }));
      if (layer.shadow) ['color', 'blur', 'alpha', 'dx', 'dy'].forEach(k => out.push({ key: 'bd:shadow.' + k, prop: layer.shadow[k] }));
      if (layer.repeater) ['copies', 'offsetX', 'offsetY', 'rotation', 'scale', 'opacity'].forEach(k => out.push({ key: 'bd:rep.' + k, prop: layer.repeater[k] }));
    } else if (view === 'element') {
      if (layer.crop) ['x', 'y', 'w', 'h'].forEach(k => out.push({ key: 'el:crop.' + k, prop: layer.crop[k] }));
      if (layer.type === 'shape') {
        out.push({ key: 'el:subs', prop: layer.subs });
        if (layer.shp) Object.keys(layer.shp).forEach(k => out.push({ key: 'el:shp.' + k, prop: layer.shp[k] }));
        out.push({ key: 'el:soft', prop: layer.soft }, { key: 'el:turns.at', prop: layer.turns && layer.turns.at });
        if (layer.shape === 'path' && !layer.closed) ['trimStart', 'trimEnd'].forEach(k => out.push({ key: 'el:' + k, prop: layer[k] }));
        if (layer.stroke) out.push({ key: 'el:stroke.width', prop: layer.stroke.width }, { key: 'el:stroke.color', prop: layer.stroke.color });
      }
    }
    return out;
  }
  function kfScopeHit(layer) {
    if (!kfSel || !layer || kfSel.layerId !== layer.id) return null;
    return kfScope(layer).filter(e => e.key === kfSel.key);
  }
  function kfInScope(layer, key) { return kfScope(layer).some(e => e.key === key); }
  function kfIsSel(layer, key) { return !!(kfSel && layer && kfSel.layerId === layer.id && kfSel.key === key && kfInScope(layer, key)); }
  function kfSetSel(layer, key, mode) {
    if (!layer) return;
    kfSel = (mode !== 'on' && kfIsSel(layer, key)) ? null : { layerId: layer.id, key: key };
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    FM.inspector.refresh();
  }
  function kfClearSel() { kfSel = null; }
  function kfNavSync() { kfClearSel(); if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild(); }
  function paramName(cls, text, layer, key) {
    const n = el('span', cls, text);
    if (!layer || !key || !kfInScope(layer, key)) return n;
    const on = kfIsSel(layer, key);
    n.classList.add('kf-selectable');
    if (on) n.classList.add('kf-sel');
    n.setAttribute('role', 'button');
    n.setAttribute('aria-pressed', String(on));
    n.tabIndex = 0;
    n.title = on ? 'Editing ' + text + '. Tap to deselect (its keyframes are the live ones)'
                 : 'Select ' + text + '. Its keyframes become the ones you edit';
    n.addEventListener('click', e => { e.stopPropagation(); kfSetSel(layer, key, 'toggle'); });
    n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); kfSetSel(layer, key, 'toggle'); } });
    return n;
  }
  FM.kfFocusProps = function (layer) {
    if (!layer) return null;
    const scope = kfScope(layer);
    if (!scope.length) return null;
    const hit = kfScopeHit(layer);
    const use = (hit && hit.length) ? hit : scope;
    const out = use.map(e => e.prop).filter(p => FM.isAnimated(p));
    if (hit && hit.length) return out;
    return out.length ? out : null;
  };
  FM._presetIcoSrc = function () { return ICO_PRESETS; };

  FM.inspector = {
    syncShape(dragged) {
      if (!dragged) syncTurn();
      if (dragged && _shpBoxes && _shpBoxes.box.isConnected) _shpBoxes.sync();
      const layer = _shpRows && (dragged || FM.selectedLayer(FM.scene));
      if (!layer || _shpRows.id !== layer.id || !_shpRows.box.isConnected || (!dragged && !(layer.shp && Object.keys(layer.shp).some(k => FM.isAnimated(layer.shp[k]))))) return;
      const K = FM.shapeKindOf(layer), p = FM.shapeParams(layer, FM.time); if (!K) return;
      _shpRows.box.querySelectorAll('.fx-scrub-row').forEach((row, i) => {
        const s = K.sets[i], v = row.querySelector('.fx-scrub-val'), st = s ? s.step || 1 : 1; if (!s || !v) return;
        if (document.activeElement !== v) v.value = p[s.key].toFixed(st >= 1 ? 0 : 1) + (s.unit || '');
        Array.from(row.children).forEach(c => { if (c._sync) c._sync(p[s.key]); });
      });
    },
    syncKeyframeNames() { if (!root || FM.playing) return; root.querySelectorAll('.kf-btn,.fx-kf,.mt-kf,.mt-vbox-kf,.fill-kf').forEach(b => { if (b._fmKeyframeName) b._fmKeyframeName(); }); },
    currentView() { return view; },
    page() { return pageDrawn; },
    showOpen: showOpen,
    _full: { ask: function () { if (fullWanted()) fullAsk(true); }, leave: function () { if (_fullOn && !_fullPress && fullWanted()) fullGhostTake(document.getElementById('inspector-panel')); }, tall: function (layer) { return tallPage(layer); }, on: function () { return _fullOn; }, held: function () { return _fullPress && _fullWant != null; }, holds: function (layer) { return fullHolds(layer); }, settle: function () { _fullAnims.slice().forEach(a => { try { a.finish(); } catch (e) {} }); fullGhostLiveDrop(); fullGhostDrop(); }, ghost: function () { return _fullGhostLive || _fullGhost; },
      down: function () { if (!_fullOn || tallPage(FM.selectedLayer(FM.scene))) return; fullStop(); fullGhostDrop(); _fullWant = null; _fullOn = false; document.body.classList.remove('insp-full-open'); } },
    _frameToggles: function (box) { frameToggles(box); },
    _mergedStack: mergedStack,
    openFxTab(key, o) {
      if (FM._fltOpen) FM._fltOpen(key === 'filters' && !!(o && o.tall));
      this.openCategory(key === 'audio' ? 'audiofx' : key === 'filters' ? 'filters' : 'effects');
    },
    filtersOpen() { return view === 'effects' && !!root && !!root.querySelector('.flt-top'); },
    fxListOpen() { const l = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; return view === 'effects' && !!l && fxTabFor(l) === 'visual' && !(root && root.querySelector('.es-inline')); },
    fxCardOpen() { const l = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; return view === 'effects' && !!l && !!root && !(FM.selectionIds && FM.selectionIds().length >= 2); },
    ownsCanvas() {
      if (view === 'transform') return 'transform';
      if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive()) return 'points';
      return null;
    },
    _catsFor(layer) { return catsFor(layer).slice(); },
    init() {
      root = document.getElementById('inspector');
      if (root && window.ResizeObserver) {
        let sig = '';
        new ResizeObserver(() => {
          const s = root.clientWidth + 'x' + root.clientHeight;
          if (s === sig) return;
          sig = s;
          fitCards();
        }).observe(root);
      }
      try { const rc = JSON.parse(localStorage.getItem('fm.recentColors') || '[]'); if (Array.isArray(rc)) FM.recentColors = rc; } catch (e) {}
    },
    openCategory(key) { if (key === 'filters' && fltBeside()) return; clearFilterPreview();
      if (key === 'audiofx') { fxTab = 'audio'; key = 'effects'; } else if (key === 'filters') { fxTab = 'filters'; key = 'effects'; } else if (key === 'effects') { fxTab = 'visual'; } const layer = FM.selectedLayer(FM.scene); view = viewAllowed(layer, key) ? key : 'home'; kfNavSync(); FM._mtAxis = 'xy'; FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; this.refresh();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
    },
    syncPlayhead() {
      const of = root && root.querySelector('.fx-cue');
      if (of && !cueHeld && !FM._fxEasing && !FM._fxReordering) { const l = FM.selectedLayer(FM.scene); if (l && l.id === of._of && of._cue !== activeCue(l)) of.replaceWith(cueBlock(l)); }
      if (view === 'beat' && FM.beat) FM.beat.tick();
      const inHead = root ? root.querySelector('.sz2-hd > .quick-row') : null;
      if ((view !== 'home' && !inHead) || !root || quickSideSig == null) return;
      const sig = homeRowSig();
      if (sig == null || sig === quickSideSig) return;
      const layer = FM.selectedLayer(FM.scene), mine = layer ? layer.id + ':' : null;
      const over = mine && sig.indexOf(mine) === 0 && quickSideSig.indexOf(mine) === 0 ? root.querySelector(':scope > .quick-row') : null; if (over) { over.replaceWith(homeRow(layer)); return; }
      const row = mine && sig.indexOf(mine) === 0 && quickSideSig.indexOf(mine) === 0 ? root.querySelector(':scope > .quick-row') || inHead : null;
      if (row) { const q = quickRow(layer); if (row === inHead) q.classList.add('sz2-trim'); row.replaceWith(q); return; }
      this.refresh();
    },
    openCategoryByIndex(i) {
      const layer = FM.selectedLayer(FM.scene); if (!layer) return false;
      const cat = numbered(layer)[i - 1]; if (!cat) return false;
      if (cat.key === 'editgroup') { if (FM.enterGroup) FM.enterGroup(layer.id); return true; }
      if (cat.key === 'effects') fxTab = 'visual';
      view = cat.key; kfNavSync(); FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; this.refresh();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
      return true;
    },
    back() {
      const layer = FM.selectedLayer(FM.scene);
      if (!layer) return false;
      clearFilterPreview();
      if (FM._mtEasing || FM._volEasing || FM._spdEasing || FM._opaEasing || FM._fxEasing || FM._cropEasing) {
        FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; this.refresh(); return true;
      }
      if (view !== 'home') { view = 'home'; kfNavSync(); this.refresh(); if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); return true; }
      FM.selectLayer(null); kfClearSel(); return true;
    },
    refresh() {
      if (drawHeld) { drawOwed = true; return; }
      drawOwed = false;
      lineSync();
      setTimeout(() => { try { if (FM.timeline && FM.timeline.syncKeyRail) FM.timeline.syncKeyRail(); } catch (e) {} }, 0);
      if (FM.graphEditor && FM.graphEditor.isActive()) setTimeout(FM.graphEditor.left, 0);
      if (FM.perform && FM.perform.keepsPage(FM.selectedLayer(FM.scene), view)) return;
      if (FM.scene) {
        if (FM.scene.selectedId && !FM.layerById(FM.scene, FM.scene.selectedId)) FM.scene.selectedId = null;
        if (Array.isArray(FM.scene.selectedIds) && FM.scene.selectedIds.length) {
          const live = FM.scene.selectedIds.filter(id => !!FM.layerById(FM.scene, id));
          if (live.length !== FM.scene.selectedIds.length) FM.scene.selectedIds = live;
          if (!FM.scene.selectedId && live.length) FM.scene.selectedId = live[live.length - 1];
        }
      }
      const layer = FM.selectedLayer(FM.scene);
      if (fullDefer(layer)) return;
      if (FM.syncAddMenuFloat) FM.syncAddMenuFloat();
      const title = document.querySelector('#inspector-panel .panel-title-label');
      const navSig = (layer ? layer.id : '-') + '/' + view;
      const navChanged = navSig !== lastNavSig; lastNavSig = navSig;
      pageDrawn = '';
      const band = !!(FM.simpleTools && FM.simpleTools.bandIdle && FM.simpleTools.bandIdle(layer));
      let kept = null;
      if (!band) { kept = bandKept; bandKept = null; }
      else if (layer && !navChanged && layer.id === lastLayerId && !root.querySelector(':scope > .sm-band-hint')) {
        const pe = document.getElementById('inspector-panel');
        bandKept = { sig: navSig, top: root.scrollTop, sheet: pe ? pe.scrollTop : 0 };
      }
      if (_fullOn && !_fullPress && fullWanted() && !tallPage(layer)) fullGhostTake(document.getElementById('inspector-panel'));
      if (FM._mo1rPre) FM._mo1rPre(layer, view, navChanged, !!layer && layer.id === lastLayerId);
      root.innerHTML = '';
      const panelEl = document.getElementById('inspector-panel');
      if (panelEl) panelEl.classList.remove('insp-ease');
      fullAsk(!!layer);
      if (navChanged && root.scrollTop) root.scrollTop = 0;
      if (band) {
        quickSideSig = null;
        if (!layer || layer.id !== lastLayerId) { lastLayerId = null; bandKept = null; }
        if (navChanged) bandKept = null;
        pagesRest();
        if (title) title.textContent = layer ? 'Layer' : 'Project';
        const hint = el('div', 'sm-band-hint', FM.simpleTools.bandWords(layer));
        if (layer) hint.dataset.sel = '1';
        root.appendChild(hint);
        return;
      }
      if (FM.simpleTools && FM.simpleTools.drawPanel && FM.simpleTools.drawPanel(root, layer, title)) {
        if (title && !title.textContent) title.textContent = layer ? 'Layer' : 'Project';
        quickSideSig = null; pagesRest();
        return;
      }
      if (!layer) {
        lastLayerId = null;
        view = 'home'; kfClearSel(); FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM._camTab = 'view'; fxTab = 'visual';
        if (_fltPicks.length) clearFilterPreview();
        pendingReveal = null;
        if (FM.pointEdit && FM.pointEdit.isActive() && FM.pointEdit.isEmbedded()) FM.pointEdit.stop();
        if (FM.fillDrag && FM.fillDrag.isActive()) FM.fillDrag.stop();
        if (title) title.textContent = 'Add';
        try { if (FM.timeline && FM.timeline.syncKeyRail) FM.timeline.syncKeyRail(); } catch (e) {}
        if (FM.addMenu) FM.addMenu.render(root, { variant: 'panel' });
        else root.appendChild(el('div', 'empty', 'Nothing selected'));
        return;
      }
      if (title) title.textContent = 'Layer';
      if (fullWanted()) lineChip(layer);
      if (drawnFull && !FM.fullEditor()) lastLayerId = null;
      drawnFull = FM.fullEditor();
      if (layer.id !== lastLayerId) { view = 'home'; clearFilterPreview(); lastLayerId = layer.id; kfClearSel(); FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM._camTab = 'view'; fxTab = 'visual'; }
      if (view !== 'home' && !viewAllowed(layer, view)) { view = 'home'; FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM._camTab = 'view'; }
      if (view !== 'home' && FM.selectionIds && FM.selectionIds().length >= 2) { view = 'home'; FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM._camTab = 'view'; }
      if (view !== 'cameraopts') FM._camHelp = false;
      if (FM._cropEasing && !(layer && layer.crop)) FM._cropEasing = false;
      const held = !!FM.heldByLock && FM.heldByLock(layer);
      if (held) { FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM._bsPage = null; }
      if (view === 'element' && layer.type === 'text' && FM.textEdit) {
        view = 'home';
        const tid = layer.id;
        if (!FM.textEdit.isActive() || FM.textEdit.layerId() !== tid) setTimeout(() => { if (FM.textEdit && (!FM.textEdit.isActive() || FM.textEdit.layerId() !== tid) && FM.scene.layers.some(l => l.id === tid)) FM.textEdit.start(tid); }, 0);
      }
      if (FM.pointEdit && FM.pointEdit.isActive() && FM.pointEdit.isEmbedded() && (view !== 'element' || FM.pointEdit.layerId() !== layer.id || !FM.isPointShape(layer))) FM.pointEdit.stop();
      if (FM.fillDrag && FM.fillDrag.isActive() &&
        (view !== 'color' || FM.fillDrag.layerId() !== layer.id || FM.fillDrag.mode() !== fillDragMode(layer))) FM.fillDrag.stop();
      if (_fltPicks.length && !(view === 'effects' && fxTabFor(layer) === 'filters')) clearFilterPreview();
      if (triedRests) { triedRests = false; if (_fltPicks.length && !FM._fxPreview && FM._filterPreviewStack) { FM._fxPreview = { id: layer.id, list: FM._filterPreviewStack(layer) }; if (FM.requestRender) FM.requestRender(); } }
      const sz2 = sz2On(layer) && !((FM.selectionIds && FM.selectionIds().length >= 2) || !!FM.selectMode);
      root.classList.toggle('insp-sz2', sz2);
      if (sz2) { root.appendChild(sz2Head(layer)); sz2Desk(root); }
      if (view === 'home') {
        const multi = (FM.selectionIds && FM.selectionIds().length >= 2) || !!FM.selectMode;
        if (!multi && sz2) { const b = el('div', 'sz2-body'); sz2Host(root).appendChild(b); sz2Fill(b, layer); }
        else if (!multi) {
          root.appendChild(homeRow(layer)); root.appendChild(categoryGrid(layer));
          fitCards();
        }
        else root.appendChild(alignRow());
      } else if (view === 'transform' && FM._mtEasing && FM.buildEasingEditor) {
        const own = kfSel && kfSel.layerId === layer.id && kfInScope(layer, kfSel.key) && MT_CURVE_OF[kfSel.key.slice(3)] ? kfSel.key.slice(3) : '';
        const back = el('button', 'cat-back', '‹  ' + (MT_CURVE_OF[own] || 'Position / Scale'));
        back.addEventListener('click', () => { FM._mtEasing = false; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(own ? FM.buildEasingEditorFor(layer, k => layer.transform[k], [own], FM._mtMode || 'move') : FM.buildEasingEditor(layer, FM._mtMode || 'move'));
        root.appendChild(bodyEl);
      } else if (FM._opaEasing && FM.buildEasingEditorFor) {
        const okey = FM._opaEasing.key || 'opacity';
        const back = el('button', 'cat-back', '‹  ' + (FM._opaEasing.label || 'Opacity'));
        back.addEventListener('click', () => { FM._opaEasing = null; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, () => layer.transform[okey], [okey], okey));
        root.appendChild(bodyEl);
      } else if (view === 'volume' && FM._volEasing && FM.buildEasingEditorFor) {
        const back = el('button', 'cat-back', '‹  Volume');
        back.addEventListener('click', () => { FM._volEasing = false; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, () => layer.volume, ['volume'], 'volume'));
        root.appendChild(bodyEl);
      } else if (view === 'speed' && FM._spdEasing && FM.buildEasingEditorFor) {
        const back = el('button', 'cat-back', '‹  Speed');
        back.addEventListener('click', () => { FM._spdEasing = false; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, () => layer.speed, ['speed'], 'speed'));
        root.appendChild(bodyEl);
      } else if (view === 'effects' && fxTabFor(layer) === 'audio' && FM._fxEasing && FM.buildEasingEditorFor && fxEasingTarget(layer, FM._fxEasing, true)) {
        const info = FM._fxEasing, fx = fxEasingTarget(layer, info, true);
        const back = el('button', 'cat-back', '‹  Audio Effects');
        back.addEventListener('click', () => { FM._fxEasing = null; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, k => fx.params[k], [info.key], info.label || info.key, info.at ? info.at.join('.') : info.fxIdx));
        root.appendChild(bodyEl);
      } else if (view === 'effects' && fxTabFor(layer) !== 'audio' && FM._fxEasing && FM.buildEasingEditorFor && fxEasingTarget(layer, FM._fxEasing, false)) {
        const info = FM._fxEasing, fx = fxEasingTarget(layer, info, false);
        const back = el('button', 'cat-back', '‹  Effects');
        back.addEventListener('click', () => { FM._fxEasing = null; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, k => fx.params[k], [info.key], info.label || info.key, info.at ? info.at.join('.') : info.fxIdx));
        root.appendChild(bodyEl);
      } else if (view === 'element' && FM._cropEasing && FM.buildEasingEditorFor && layer.crop) {
        const back = el('button', 'cat-back', '‹  ' + elementLabel(layer));
        back.addEventListener('click', () => { FM._cropEasing = false; FM.inspector.refresh(); });
        root.appendChild(back);
        const bodyEl = el('div', 'cat-body');
        bodyEl.appendChild(FM.buildEasingEditorFor(layer, k => layer.crop[k], ['w', 'h', 'x', 'y'], 'Crop'));
        root.appendChild(bodyEl);
      } else {
        const cat = CATEGORIES.find(c => c.key === view);
        const backLabel = (view === 'element') ? elementLabel(layer) : (cat ? cat.label : 'Back');
        const back = el('button', 'cat-back', '‹  ' + backLabel);
        back.addEventListener('click', () => { view = 'home'; clearFilterPreview(); FM._mtEasing = false; FM._volEasing = false; FM._spdEasing = false; FM._opaEasing = null; FM._fxEasing = null; FM._cropEasing = false; FM.inspector.refresh(); if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); });
        if (view === 'element' && (layer.type === 'video' || layer.type === 'image') && FM._inspectorCropToggles) {
          const head = el('div', 'cat-head-row');
          back.classList.add('cat-back-flex');
          head.appendChild(back);
          head.appendChild(FM._inspectorCropToggles(layer));
          root.appendChild(head);
        } else if (view === 'color' && FM.filters && FM.filters.all().length) {
          const head = el('div', 'cat-head-row');
          back.classList.add('cat-back-flex');
          head.appendChild(back);
          head.appendChild(filterShortcut());
          root.appendChild(head);
        } else {
          root.appendChild(back);
        }
        const bodyEl = el('div', 'cat-body');
        drawnFor(layer, () => buildCategory(view, layer, bodyEl));
        if (view === 'color' && FM.newLook && FM.newLook.on && FM.newLook.on()) Array.from(bodyEl.children).forEach(c => c.classList.add('cb-k'));
        root.appendChild(bodyEl);
      }
      frameTitle(root);
      frameToggles(root);
      sz2Gather(root);
      ptsDress(root, layer);
      if (navChanged && frameLook() && FM._dockSheet && window.matchMedia && window.matchMedia('(max-width: 700px)').matches) requestAnimationFrame(FM._dockSheet);
      ptsWords(root, layer);
      if (panelEl && root.querySelector('.es-inline')) panelEl.classList.add('insp-ease');
      if (kept && kept.sig === layer.id + '/' + view && !(FM.editor && FM.editor.isSimple && FM.editor.isSimple())) {
        root.scrollTop = kept.top;
        if (panelEl) panelEl.scrollTop = kept.sheet;
      }
      animateNav(root, layer);
      lockPage(root, layer);
      this.syncKeyframeNames();
      pageDrawn = pageSig(layer);
      if (view !== 'border') FM._bsPage = null;
      if (FM._fltSync) FM._fltSync();
    },
  };
})(window.FM);
