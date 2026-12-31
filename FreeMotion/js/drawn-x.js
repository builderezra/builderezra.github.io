window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  FM.drawnX = function (btn, size) {
    if (!btn) return btn;
    const px = String(size || 22);
    btn.textContent = '';
    btn.classList.add('fm-x');
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 22 22');
    svg.setAttribute('width', px);
    svg.setAttribute('height', px);
    svg.setAttribute('aria-hidden', 'true');
    const disc = document.createElementNS(NS, 'circle');
    disc.setAttribute('class', 'fm-x-disc');
    disc.setAttribute('cx', '11'); disc.setAttribute('cy', '11'); disc.setAttribute('r', '11');
    const cross = document.createElementNS(NS, 'path');
    cross.setAttribute('class', 'fm-x-cross');
    cross.setAttribute('d', 'M7.6 7.6l6.8 6.8M14.4 7.6l-6.8 6.8');
    svg.appendChild(disc);
    svg.appendChild(cross);
    btn.appendChild(svg);
    if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', btn.title || 'Close');
    return btn;
  };
  FM.ICON = {
    play: '<path d="M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l9.9-6.2a.8.8 0 0 0 0-1.4L9.7 5.1a.8.8 0 0 0-1.2.7z"/>',
    tutorial: '<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m10 8 6 4-6 4z"/>',
    template: '<path d="M7.5 7.5V5a2 2 0 0 1 2-2H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-1.5"/><rect x="3" y="7.5" width="14.5" height="13.5" rx="2.5"/><path d="M8.6 11.5v5.5l4.5-2.75z"/>',
    element: '<path d="M7 3 3 10h8z"/><rect x="3" y="15" width="8" height="6" rx="1.2"/><circle cx="17.5" cy="17.5" r="3.5"/><path d="M15 3h6v6h-6z"/>',
    move: '<path d="M4 12h16"/><path d="M7.5 8.5 4 12l3.5 3.5"/><path d="M16.5 8.5 20 12l-3.5 3.5"/>',
    cog: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  };
  FM.iconHTML = function (name, cls) {
    const d = Object.prototype.hasOwnProperty.call(FM.ICON, name) ? FM.ICON[name] : '';
    if (!d) return '';
    return '<svg class="fm-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  };
  FM.drawnIcon = function (name, cls) {
    const html = FM.iconHTML(name, cls);
    if (!html) return null;
    const t = document.createElement('template');
    t.innerHTML = html;
    return t.content.firstChild;
  };
  Object.assign(FM.ICON, {
    star: '<path fill="currentColor" d="M12 3.5l2.63 5.32 5.87.86-4.25 4.14 1 5.85L12 16.9l-5.25 2.77 1-5.85L3.5 9.68l5.87-.86z"/>',
    starOff: '<path d="M12 3.5l2.63 5.32 5.87.86-4.25 4.14 1 5.85L12 16.9l-5.25 2.77 1-5.85L3.5 9.68l5.87-.86z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    swap: '<path d="M4 8h15"/><path d="M15.5 4.5 19 8l-3.5 3.5"/><path d="M20 16H5"/><path d="M8.5 12.5 5 16l3.5 3.5"/>',
    grip: '<circle fill="currentColor" stroke="none" cx="9" cy="6" r="1.5"/><circle fill="currentColor" stroke="none" cx="15" cy="6" r="1.5"/><circle fill="currentColor" stroke="none" cx="9" cy="12" r="1.5"/><circle fill="currentColor" stroke="none" cx="15" cy="12" r="1.5"/><circle fill="currentColor" stroke="none" cx="9" cy="18" r="1.5"/><circle fill="currentColor" stroke="none" cx="15" cy="18" r="1.5"/>',
    more: '<circle fill="currentColor" stroke="none" cx="5.5" cy="12" r="1.6"/><circle fill="currentColor" stroke="none" cx="12" cy="12" r="1.6"/><circle fill="currentColor" stroke="none" cx="18.5" cy="12" r="1.6"/>',
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    caret: '<path d="M6.5 9.5 12 15l5.5-5.5"/>',
    caretRight: '<path d="M9.5 6.5 15 12l-5.5 5.5"/>',
    top: '<path d="M5 4.5h14"/><path d="M12 20V9"/><path d="M7.5 13.5 12 9l4.5 4.5"/>',
    bottom: '<path d="M5 19.5h14"/><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/>',
    none: '<circle cx="12" cy="12" r="8"/><path d="M6.4 17.6 17.6 6.4"/>',
    sortDown: '<path d="M12 4.5v15"/><path d="M8.5 16 12 19.5l3.5-3.5"/>',
    sortUp: '<path d="M12 19.5v-15"/><path d="M8.5 8 12 4.5 15.5 8"/>',
    nofill: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M5.2 18.8 18.8 5.2"/>',
  });
  FM.ICON.pen = '<path d="M6.88 12.6L15.65 3.83A1.6 1.6 0 0 1 17.91 3.83L20.17 6.09A1.6 1.6 0 0 1 20.17 8.35L11.4 17.12L3.2 20.8Z"/><path d="M6.88 12.6Q8.01 15.99 11.4 17.12"/><path fill="currentColor" d="M4.08 18.85L3.2 20.8L5.15 19.92Z"/><path fill="currentColor" stroke="none" d="M12.53 6.94L14.37 5.1L18.9 9.63L17.06 11.47Z"/>';
  const CARDS_ON = '<rect class="tp-f tp-bk" x="8.3" y="3.8" width="12" height="12" rx="1.6"/><g class="tp-fr"><rect class="tp-g" x=".4" y="4.9" width="19.7" height="18.7" rx="5"/><rect class="tp-f" x="3.4" y="7.9" width="13.7" height="12.7" rx="2"/><path class="tp-g" d="M8 10.7v7.2l6.1-3.6z"/></g>';
  FM.TAB_ON = {
    projects: '<path class="tp-f" d="M3.5 10 12 3l8.5 7v10h-17z"/><path class="tp-g" d="M9 21.4v-8h6v8z"/><path class="tp-lit" d="M9.9 20.8v-6.4h4.3v6.4z"/><path class="tp-p tp-leaf" d="M9.9 20.8v-6.4h4.3v6.4z"/>',
    templates: CARDS_ON,
    elements: '<g class="tp-turn"><path class="tp-f tp-t1" d="M7 3 3 10h8z"/><rect class="tp-f tp-t2" x="3" y="15" width="8" height="6" rx="1.2"/><circle class="tp-f tp-t3" cx="17.5" cy="17.5" r="3.5"/><path class="tp-f tp-t4" d="M15 3h6v6h-6z"/></g>',
    tutorials: '<rect class="tp-f" x="2.5" y="4.5" width="19" height="15" rx="2"/><path class="tp-g tp-play" d="M9.6 7.7v8.6L16.9 12z"/><path class="tp-track" d="M6 16.5h12"/><path class="tp-run" d="M6 16.5h7"/>',
    object: '<path class="tp-f tp-thin" d="M3.8 11.1L11.1 15.2V22L3.8 17.9Z"/><path class="tp-f tp-thin" d="M20.2 11.1L12.9 15.2V22L20.2 17.9Z"/><path class="tp-f tp-thin tp-lid" d="M12 1.9L20.6 6.6L12 11.4L3.4 6.6Z"/>',
    shape: '<g class="tp-swap"><rect class="tp-p tp-sq" x="3" y="3" width="10.8" height="10.8" rx="2.4"/><circle class="tp-g" cx="16" cy="16" r="7.4"/><circle class="tp-p tp-ci" cx="16" cy="16" r="5.9"/></g>',
    media: '<rect class="tp-p tp-sky" x="2" y="3" width="20" height="18"/><circle class="tp-p tp-sun" cx="9.2" cy="8.6" r="3"/><path class="tp-g" d="M1 17.6L8.4 12.4L12.2 15.4L15.6 12.8L23 17.6V24H1z"/><path class="tp-p tp-hill" d="M1 19.6L8.4 14.2L12.2 17.2L15.6 14.6L23 19.4V24H1z"/>',
    audio: '<g class="tp-notes"><path class="tp-p" d="M7.9 6.5L20.3 3.3V8L7.9 11.2Z"/><path class="tp-p" d="M7.9 6.5H9.9V18H7.9Z"/><path class="tp-p" d="M18.3 3.9H20.3V15.6H18.3Z"/><ellipse class="tp-p" cx="6.5" cy="18.1" rx="3.6" ry="2.8" transform="rotate(-18 6.5 18.1)"/><ellipse class="tp-p" cx="16.9" cy="15.7" rx="3.6" ry="2.8" transform="rotate(-18 16.9 15.7)"/></g>',
    template: CARDS_ON,
  };
  FM.tabOnHTML = function (key) {
    return Object.prototype.hasOwnProperty.call(FM.TAB_ON, key) ? '<svg class="tabpic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + FM.TAB_ON[key] + '</svg>' : '';
  };
  let tickSwitch = null;
  FM.tick = function () {
    if (navigator.vibrate) { try { navigator.vibrate(4); } catch (e) {} return; }
    if (tickSwitch === null) {
      const box = document.createElement('input'); tickSwitch = false;
      if ('switch' in box) {
        tickSwitch = document.createElement('label'); box.type = 'checkbox'; box.setAttribute('switch', ''); tickSwitch.setAttribute('aria-hidden', 'true');
        tickSwitch.style.display = 'none'; tickSwitch.appendChild(box); document.head.appendChild(tickSwitch);
      }
    }
    if (tickSwitch) { try { tickSwitch.click(); } catch (e) {} }
  };
  ['click', 'input', 'change'].forEach(function (k) { window.addEventListener(k, function (e) { if (tickSwitch && tickSwitch.contains(e.target)) e.stopImmediatePropagation(); }, true); });
  FM.tabSlide = function (bar, o) {
    if (!bar || bar._tabSlide) return;
    const tabs = () => Array.from(bar.querySelectorAll(o.tab)).filter(t => t.offsetWidth > 0), chosen = () => bar.querySelector(o.tab + '.active'), mid = t => t.offsetLeft + t.offsetWidth / 2;
    const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let patch = null, raf = 0, last = 0, x = 0, v = 0, to = 0, w = 0, wide = 0;
    let d = null, soon = 0, hop = 0, mine = false, from = null;
    const paint = function () {
      const s = Math.min(.16, Math.abs(v) / 5200), up = d && d.go ? 1.05 : 1;
      patch.style.width = w.toFixed(1) + 'px';
      patch.style.transform = 'translateX(' + (x - w / 2).toFixed(2) + 'px) scale(' + (up + s).toFixed(4) + ', ' + (up - s * .6).toFixed(4) + ')';
    };
    const rest = function () { cancelAnimationFrame(raf); raf = 0; if (patch) patch.remove(); patch = null; bar.classList.remove('tabpatching'); };
    const run = function (now) {
      if (!bar.isConnected) { clearTimeout(soon); d = null; rest(); return; }
      const dt = Math.min(.032, Math.max(0, now - last) / 1000 || .016), held = !!(d && d.go), k = held ? 1500 : 430, c = held ? 74 : 31; last = now;
      for (let n = 4, h = dt / 4; n--;) { v += (-k * (x - to) - c * v) * h; x += v * h; }
      w += (wide - w) * (1 - Math.exp(-dt * 20));
      if (!held && Math.abs(x - to) < .25 && Math.abs(v) < 5) { rest(); return; }
      paint(); raf = requestAnimationFrame(run);
    };
    const aim = function (px, t) { to = px; wide = t.offsetWidth; };
    const lift = function (t) {
      if (patch || calm()) return;
      patch = document.createElement('i'); patch.className = 'tabpatch'; patch.setAttribute('aria-hidden', 'true');
      patch.style.top = t.offsetTop + 'px'; patch.style.height = t.offsetHeight + 'px'; patch.style.borderRadius = getComputedStyle(t).borderTopLeftRadius;
      x = mid(t); v = 0; w = t.offsetWidth; aim(x, t); paint();
      bar.appendChild(patch); bar.classList.add('tabpatching'); last = performance.now(); raf = requestAnimationFrame(run);
    };
    const went = function () { bar.classList.add('tab-went'); clearTimeout(hop); hop = setTimeout(function () { bar.classList.remove('tab-went'); }, 700); };
    const open = function () { clearTimeout(soon); if (!d || d.at === d.open || !bar.isConnected) return; d.open = d.at; mine = true; try { d.at.click(); } finally { mine = false; } };
    const show = function (t, kind) {
      if (t === d.at) return;
      tabs().forEach(function (n) { const on = n === t; n.classList.toggle('active', on); if (n.hasAttribute('aria-pressed')) n.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      d.at = t; went(); if (kind !== 'mouse') FM.tick();
      clearTimeout(soon); soon = setTimeout(open, 160);
    };
    const off = function (taken) {
      if (d && d.go) { if (taken) show(d.open, 'mouse'); open(); aim(mid(d.at), d.at); }
      clearTimeout(soon); d = null;
    };
    bar.addEventListener('pointerdown', function (e) {
      if (d && e.pointerId !== d.id && !e.isPrimary) return;
      off();
      const t = e.target.closest ? e.target.closest(o.tab) : null, at = chosen();
      if (e.button > 0 || !t || !at || !o.when()) return;
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, go: false, at: at, open: at };
    });
    bar.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id) return;
      if (e.pointerType === 'mouse' && !e.buttons) { off(); return; }
      const all = tabs(); if (!all.length) return;
      if (!d.go) {
        const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
        if (dy > 9 && dy > dx) { d = null; return; }
        if (dx < 7 || dx <= dy) return;
        if (all.length < 2 || !all.includes(d.at)) { d = null; return; }
        d.go = true; try { bar.setPointerCapture(d.id); } catch (_) {}
        lift(d.at);
      }
      e.stopPropagation();
      const px = Math.max(mid(all[0]), Math.min(mid(all[all.length - 1]), e.clientX - bar.getBoundingClientRect().left - bar.clientLeft));
      const t = all.reduce(function (a, b) { return Math.abs(mid(b) - px) < Math.abs(mid(a) - px) ? b : a; });
      aim(px, t); show(t, e.pointerType);
    });
    ['pointerup', 'pointercancel'].forEach(function (k) { bar.addEventListener(k, function (e) { if (d && e.pointerId === d.id) off(k === 'pointercancel'); }); });
    bar.addEventListener('click', function () { if (!mine) from = chosen(); }, true);
    bar.addEventListener('click', function () {
      const f = from, t = chosen(); from = null;
      if (mine || !f || !t || t === f || !f.offsetWidth || !o.when()) return;
      went(); lift(f); aim(mid(t), t);
    });
    bar._tabSlide = true;
  };
  FM.drawSignIn = function (el, ch, name, cls) {
    if (!el || !ch || !FM.drawnIcon) return 0;
    let n = 0;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), hits = [];
    for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.nodeValue.indexOf(ch) >= 0 && !(t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('fm-sr-only'))) hits.push(t);
    hits.forEach(function (t) {
      const parts = t.nodeValue.split(ch), frag = document.createDocumentFragment();
      parts.forEach(function (p, i) {
        if (p) frag.appendChild(document.createTextNode(p));
        if (i === parts.length - 1) return;
        const mark = FM.drawnIcon(name, cls || 'fm-ic-sign');
        if (mark) { mark.setAttribute('data-em', name); frag.appendChild(mark); }
        const say = document.createElement('span');
        say.className = 'fm-sr-only';
        say.textContent = ch;
        frag.appendChild(say);
        n++;
      });
      t.parentNode.replaceChild(frag, t);
    });
    return n;
  };
  const LINE_IC = { '\uE1C0': ['cog', 'Settings'] };
  const LINE_RE = /([\uE1C0])/;
  FM.IC = { cog: '\uE1C0' };
  FM.cogMark = function () { return (FM.newLook && FM.newLook.on && FM.newLook.on()) ? FM.IC.cog : '\u2699'; };
  FM.lineWords = function (text) {
    return String(text == null ? '' : text).replace(/[\uE1C0]/g, function (ch) { return LINE_IC[ch][1]; });
  };
  FM.noDash = function (text, by) {
    return (FM.newLook && FM.newLook.on && FM.newLook.on()) ? String(text == null ? '' : text).replace(/ [\u2014\u2013] /g, by || ': ') : text;
  };
  FM.noDash = function (text, by) { return String(text == null ? '' : text).replace(/ [\u2014\u2013] /g, by || ': '); };
  FM.lineInto = function (el, text) {
    text = String(text == null ? '' : text);
    if (!LINE_RE.test(text)) { el.textContent = text; return el; }
    el.textContent = '';
    const line = document.createElement('span');
    text.split(LINE_RE).forEach(function (part) {
      if (!part) return;
      const ic = LINE_IC[part];
      if (!ic) { line.appendChild(document.createTextNode(part)); return; }
      const mark = FM.drawnIcon(ic[0], 'fm-ic-inline');
      if (mark) line.appendChild(mark);
      const word = document.createElement('span');
      word.className = 'fm-sr-only';
      word.textContent = ic[1];
      line.appendChild(word);
    });
    el.appendChild(line);
    return el;
  };
  FM.MARK = {
    media: [['M4.6 4.5H16.2L21.8 10.1V17.4A2.1 2.1 0 0 1 19.7 19.5H4.6A2.1 2.1 0 0 1 2.5 17.4V6.6A2.1 2.1 0 0 1 4.6 4.5ZM5.1 16.7H19.2L14.6 11.7L12.3 14.2L9.2 10.7ZM12.4 8.5A1.5 1.5 0 1 0 15.4 8.5A1.5 1.5 0 1 0 12.4 8.5Z', 'evenodd']],
    audio: [['M7.9 6.5L20.3 3.3V8L7.9 11.2ZM7.9 6.5H9.9V18H7.9ZM18.3 3.9H20.3V15.6H18.3ZM3.08 19.21A3.6 2.8 -18 0 1 9.92 16.99A3.6 2.8 -18 0 1 3.08 19.21ZM13.48 16.81A3.6 2.8 -18 0 1 20.32 14.59A3.6 2.8 -18 0 1 13.48 16.81Z', 'nonzero']],
    captions: [['M4.6 4.7H16.4L21.8 10.1V17.2A2.1 2.1 0 0 1 19.7 19.3H4.6A2.1 2.1 0 0 1 2.5 17.2V6.8A2.1 2.1 0 0 1 4.6 4.7ZM5.8 11V13H11.2V11ZM12.9 11V13H18.4V11ZM5.8 14.6V16.6H8.8V14.6ZM10.5 14.6V16.6H18.4V14.6Z', 'evenodd']],
    camera: [['M4.4 5.9H12.8L16.8 9.9V16.1A2 2 0 0 1 14.8 18.1H4.4A2 2 0 0 1 2.4 16.1V7.9A2 2 0 0 1 4.4 5.9ZM5.3 10A1.5 1.5 0 1 0 8.3 10A1.5 1.5 0 1 0 5.3 10Z', 'evenodd'], ['M18.3 11.1L21.8 8.4V15.6L18.3 12.9Z', 'nonzero', 0.8]],
    control: [['M3.4 8.3V5.4A2 2 0 0 1 5.4 3.4H8.3M15.7 3.4H18.6A2 2 0 0 1 20.6 5.4V8.3M20.6 15.7V18.6A2 2 0 0 1 18.6 20.6H15.7M8.3 20.6H5.4A2 2 0 0 1 3.4 18.6V15.7', '', 2.3], ['M12 8.4V15.6M8.4 12H15.6', '', 2.6]],
    adjust: [['M3.6 12A8.4 8.4 0 1 1 20.4 12A8.4 8.4 0 1 1 3.6 12Z', '', 2.2], ['M3.6 12A8.4 8.4 0 0 0 20.4 12Z', 'nonzero']],
    group: [['M4.5 4.4H8.7L11.2 7.1H17.4L21.5 11.2V17.6A2 2 0 0 1 19.5 19.6H4.5A2 2 0 0 1 2.5 17.6V6.4A2 2 0 0 1 4.5 4.4Z', 'nonzero']],
  };
  FM.drawMark = function (ctx, name, cx, cy, px, ink) {
    const M = Object.prototype.hasOwnProperty.call(FM.MARK, name) ? FM.MARK[name] : null; if (!M) return false;
    ctx.save(); ctx.translate(cx - px / 2, cy - px / 2); ctx.scale(px / 24, px / 24);
    ctx.fillStyle = ctx.strokeStyle = ink; ctx.lineCap = ctx.lineJoin = 'round';
    M.forEach(function (p) { const P = new Path2D(p[0]); if (p[1]) ctx.fill(P, p[1]); if (p[2]) { ctx.lineWidth = p[2]; ctx.stroke(P); } });
    ctx.restore(); return true;
  };
  ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'contextmenu'].forEach(function (k) { window.addEventListener(k, function (e) { if (FM.toastTakes && FM.toastTakes(e)) e.stopImmediatePropagation(); }, true); });
})(window.FM);
