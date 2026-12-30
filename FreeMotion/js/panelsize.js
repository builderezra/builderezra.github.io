(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const STORE = 'fm.panelBigByProject';
  const KEEP = 40;
  const COMMIT = 36;
  const TAP = 6;
  const LEAN = 0.07;
  function pid() {
    try {
      let id = null;
      if (FM.storage && typeof FM.storage.openProjectId === 'function') id = FM.storage.openProjectId();
      else if (FM.projects && typeof FM.projects.currentId === 'function') id = FM.projects.currentId();
      return (typeof id === 'string' && id) ? id : '_none';
    } catch (e) { return '_none'; }
  }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function readStore() {
    try { const o = JSON.parse(localStorage.getItem(STORE) || '{}'); return isObj(o) ? o : {}; }
    catch (e) { return {}; }
  }
  function remembered(key) { const p = readStore()[pid()]; return isObj(p) && p[key] === true; }
  function remember(key, big) {
    try {
      const o = readStore(), id = pid();
      const p = isObj(o[id]) ? o[id] : {};
      if (big) p[key] = true; else delete p[key];
      delete o[id];
      if (Object.keys(p).length) o[id] = p;
      const ids = Object.keys(o);
      for (let i = 0; i < ids.length - KEEP; i++) delete o[ids[i]];
      localStorage.setItem(STORE, JSON.stringify(o));
    }
    catch (e) { }
  }
  function still() {
    if (FM.panelSize && FM.panelSize._reduce) return true;
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function laidOut(el) { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function box(el) {
    const op = el.offsetParent || document.body, r = op.getBoundingClientRect();
    return { left: r.left + el.offsetLeft, top: r.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
  }
  function resting(card) {
    const b = box(card);
    let x = 0, y = 0;
    if (card.classList.contains('pop-card') && !card.classList.contains('pb-big') && window.matchMedia('(min-width: 701px)').matches) {
      x = parseFloat(card.style.getPropertyValue('--pop-dx')) || 0;
      y = parseFloat(card.style.getPropertyValue('--pop-dy')) || 0;
    }
    return { left: b.left + x, top: b.top + y, width: b.width, height: b.height };
  }
  function mid(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function wide() { return window.matchMedia('(min-width: 701px)').matches; }
  function foldCard(card, o) {
    let finished = false, bump = null, lift = 0;
    const anims = [];
    function finish(natural) {
      if (finished) return;
      finished = true;
      try { o.done(); } catch (e) {}
      clearTimeout(lift);
      anims.forEach(a => { a.onfinish = null; try { a.cancel(); } catch (e) {} });
      if (bump && natural !== true) { try { bump.cancel(); } catch (e) {} }
      card.classList.remove('pb-morph');
      card.style.transformOrigin = '';
    }
    if (still() || !card.animate || !laidOut(card)) { finish(false); return null; }
    const R = card.getBoundingClientRect(), s = o.small();
    const b = box(card), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const rc = mid(R);
    const bx = rc.x - cx, by = rc.y - cy;
    const S1 = Math.max(0.2, Math.min(0.8, s.w / b.width, s.h / b.height));
    const btn = o.button;
    const br = laidOut(btn) ? btn.getBoundingClientRect() : null;
    const P1 = 200, P2 = 320, T = P1 + P2, k = P1 / T;
    card.classList.add('pb-morph');
    card.style.transformOrigin = '50% 50%';
    function tf(tx, ty, E, tip, S2, s1) {
      return 'translate(' + tx.toFixed(2) + 'px, ' + ty.toFixed(2) + 'px) translateY(' + E.toFixed(2) + 'px) perspective(700px) rotateX(' + tip + 'deg) scale(' + S2.toFixed(4) + ') translateY(' + (-E).toFixed(2) + 'px) scale(' + s1.toFixed(4) + ')';
    }
    let E = 0, end, S2 = 1;
    if (br) {
      const bc = mid(br);
      const below = bc.y > rc.y;
      E = (below ? 1 : -1) * S1 * b.height / 2;
      S2 = Math.max(0.03, Math.min(br.width / (S1 * b.width), br.height / (S1 * b.height)) * 1.3);
      end = tf(bc.x - cx, bc.y - cy - E, E, below ? 72 : -72, S2, S1);
    } else {
      end = tf(bx, by, 0, 0, 0.6, S1);
    }
    const kf = [
      { offset: 0, transform: tf(bx, by, E, 0, 1, 1), opacity: 1, easing: 'cubic-bezier(.4, 0, .2, 1)' },
      { offset: k, transform: tf(bx, by, E, 0, 1, S1), opacity: 1, easing: 'cubic-bezier(.5, 0, .3, 1)' },
      { offset: k + (1 - k) * 0.78, opacity: 1 },
      { offset: 1, transform: end, opacity: 0 }
    ];
    anims.push(card.animate(kf, { duration: T, fill: 'forwards' }));
    if (br && o.lift) lift = setTimeout(o.lift, P1);
    const host = card.parentElement;
    if (host) {
      const bg = getComputedStyle(host).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)') anims.push(host.animate([{ backgroundColor: bg }, { backgroundColor: 'rgba(0, 0, 0, 0)' }], { duration: T, easing: 'ease-in', fill: 'forwards' }));
    }
    if (br) bump = btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 300, delay: Math.round(P1 + P2 * 0.85), easing: 'ease-out' });
    anims[0].onfinish = function () { finish(true); };
    return { finish: function () { finish(false); } };
  }
  const MARKS =
    '<svg class="pb-mark pb-arc" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 21.5V10a7.5 7.5 0 0 1 7.5-7.5h11.5"/></svg>';
  function attach(card, opts) {
    opts = opts || {};
    const key = opts.key;
    let big = remembered(key);
    let corner = 'tr';
    let drag = null, ghost = null, running = [], closing = null;

    const grip = document.createElement('div');
    grip.className = 'pb-grip';
    grip.setAttribute('role', 'button');
    grip.tabIndex = 0;
    grip.innerHTML = MARKS;
    const handles = ['n', 'w', 'e', 's', 'nw', 'ne', 'sw', 'se'].map(function (z) {
      const d = document.createElement('div');
      d.className = 'pb-edge pb-z-' + z + (z === 'n' || z === 's' ? ' pb-edge-h' : z === 'w' || z === 'e' ? ' pb-edge-v' : ' pb-edge-c');
      d.setAttribute('data-zone', z);
      d.setAttribute('aria-hidden', 'true');
      return d;
    });
    card.classList.add('pb-card');
    card.append.apply(card, handles.concat([grip]));

    function parts() { try { return (opts.parts ? opts.parts() : []).filter(Boolean); } catch (e) { return []; } }

    function apply(b) {
      card.classList.toggle('pb-big', b);
      if (card.parentElement) card.parentElement.classList.toggle('pb-host-big', b);
      const name = opts.name || 'panel';
      grip.setAttribute('aria-label', (b ? 'Make ' + name + ' smaller' : 'Make ' + name + ' bigger'));
      grip.title = b ? 'Drag in to make it smaller' : 'Drag out to make it bigger';
      if (typeof card._popPlace === 'function') card._popPlace();
      if (opts.onChange) { try { opts.onChange(b); } catch (e) {} }
    }
    function refresh() {
      let c = 'tr';
      const btn = opts.button && opts.button();
      if (btn && card.classList.contains('pop-card') && wide()) {
        const r = btn.getBoundingClientRect();
        if (r.left + r.width / 2 > window.innerWidth / 2) c = 'tl';
      }
      corner = c;
      card.setAttribute('data-pb-corner', c);
    }
    const OUT = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0], nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };
    function outward(zone) {
      const v = OUT[zone], k = v[0] && v[1] ? Math.SQRT1_2 : 1;
      return { x: v[0] * k, y: v[1] * k };
    }
    function cursorOf(zone) {
      return zone === 'n' || zone === 's' ? 'ns' : zone === 'w' || zone === 'e' ? 'ew' : (zone === 'nw' || zone === 'se') ? 'nwse' : 'nesw';
    }
    function leanRoom(r, ox, oy) {
      const M = 4, W = window.innerWidth, H = window.innerHeight;
      function cap(edge, o, lo, hi) { const d = edge - o; if (d < -0.5) return (lo - o) / d; if (d > 0.5) return (hi - o) / d; return Infinity; }
      const s = Math.min(1 + LEAN, cap(r.left, ox, M, W - M), cap(r.left + r.width, ox, M, W - M), cap(r.top, oy, M, H - M), cap(r.top + r.height, oy, M, H - M));
      return Math.max(0, s - 1);
    }
    function otherBox() {
      card.classList.toggle('pb-big', !big);
      if (typeof card._popPlace === 'function') card._popPlace();
      const r = resting(card);
      card.classList.toggle('pb-big', big);
      if (typeof card._popPlace === 'function') card._popPlace();
      return r;
    }
    function showGhost(on) {
      if (!on) { if (ghost) ghost.classList.remove('on'); return; }
      if (!drag.other) drag.other = otherBox();
      const host = card.parentElement;
      if (!host) return;
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.className = 'pb-ghost';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.setAttribute('data-pb-key', key);
        ghost.classList.toggle('pb-ghost-over', big);
        if (big) host.appendChild(ghost); else host.insertBefore(ghost, host.firstChild);
        const r = drag.other;
        ghost.style.left = Math.round(r.left) + 'px'; ghost.style.top = Math.round(r.top) + 'px';
        ghost.style.width = Math.round(r.width) + 'px'; ghost.style.height = Math.round(r.height) + 'px';
        void ghost.offsetWidth;
      }
      ghost.classList.add('on');
    }
    function dropGhost() { if (ghost) { ghost.remove(); ghost = null; } }

    function down(e) {
      if (drag || closing) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.currentTarget;
      const zone = el === grip ? (corner === 'tl' ? 'nw' : 'ne') : el.getAttribute('data-zone');
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      halt();
      const now = resting(card), b = box(card);
      const v = OUT[zone];
      const Ox = v[0] < 0 ? now.left + now.width : v[0] > 0 ? now.left : now.left + now.width / 2;
      const Oy = v[1] < 0 ? now.top + now.height : v[1] > 0 ? now.top : now.top + now.height / 2;
      drag = { id: e.pointerId, el: el, zone: zone, x0: e.clientX, y0: e.clientY, u: outward(zone), d: 0, far: 0, other: null, room: leanRoom(now, Ox, Oy) };
      card.style.transformOrigin = Math.round(Ox - b.left) + 'px ' + Math.round(Oy - b.top) + 'px';
      card.classList.add('pb-dragging');
      document.documentElement.setAttribute('data-pb-cursor', cursorOf(zone));
    }
    function move(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      drag.far = Math.max(drag.far, Math.hypot(dx, dy));
      drag.d = dx * drag.u.x + dy * drag.u.y;
      if (!still()) { const t = Math.tanh(drag.d / 120); card.style.scale = String(1 + (t > 0 ? drag.room : LEAN) * t); }
      showGhost(big ? drag.d <= -COMMIT : drag.d >= COMMIT);
    }
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag, cancelled = e.type === 'pointercancel' || e.type === 'lostpointercapture';
      drag = null;
      try { d.el.releasePointerCapture(e.pointerId); } catch (err) {}
      card.classList.remove('pb-dragging');
      document.documentElement.removeAttribute('data-pb-cursor');
      dropGhost();
      const tap = !cancelled && d.el === grip && d.far < TAP;
      const commit = !cancelled && (tap || (big ? d.d <= -COMMIT : d.d >= COMMIT));
      if (commit) setBig(!big, true);
      else settle();
    }
    function settle() {
      const s = parseFloat(card.style.scale) || 1;
      card.style.scale = '';
      if (Math.abs(s - 1) > 0.001 && !still() && card.animate) {
        const a = card.animate([{ scale: String(s) }, { scale: '1' }], { duration: 240, easing: 'cubic-bezier(.3, 1.5, .5, 1)' });
        running.push(a);
        a.onfinish = a.oncancel = function () { if (!drag) card.style.transformOrigin = ''; };
      } else card.style.transformOrigin = '';
    }
    function halt() {
      const r = running; running = [];
      r.forEach(a => { a.onfinish = a.oncancel = null; try { a.cancel(); } catch (e) {} });
      card.classList.remove('pb-morph');
      if (card._popTail) card._popTail.style.visibility = '';
      if (card._pbHoldLift) { card._pbHoldLift = false; if (typeof card._popPlace === 'function') card._popPlace(); }
    }

    function setBig(b, animate) {
      if (b === big || closing) return;
      const from = card.getBoundingClientRect();
      halt();
      card.style.scale = '';
      card.style.transformOrigin = '';
      big = b;
      remember(key, b);
      const anim = animate && !still() && !!card.animate && laidOut(card) && from.width > 0;
      card._pbHoldLift = anim && !b;
      apply(b);
      if (anim) morph(from);
    }
    function morph(from) {
      const to = resting(card), b = box(card);
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const f = mid(from), t = mid(to);
      const dur = big ? 360 : 300;
      card.classList.add('pb-morph');
      const tail = card._popTail;
      if (tail) tail.style.visibility = 'hidden';
      const a = card.animate([
        { width: from.width + 'px', height: from.height + 'px', transform: 'translate(' + (f.x - cx) + 'px, ' + (f.y - cy) + 'px)' },
        { width: to.width + 'px', height: to.height + 'px', transform: 'translate(' + (t.x - cx) + 'px, ' + (t.y - cy) + 'px)' }
      ], { duration: dur, easing: big ? 'cubic-bezier(.2, .85, .25, 1.06)' : 'cubic-bezier(.35, .6, .2, 1)' });
      running.push(a);
      parts().forEach(p => running.push(p.animate([{ opacity: 1 }, { opacity: 0.42, offset: 0.3 }, { opacity: 0.42, offset: 0.62 }, { opacity: 1 }], { duration: dur })));
      a.onfinish = function () {
        running = running.filter(x => x !== a);
        card.classList.remove('pb-morph');
        if (tail) tail.style.visibility = '';
        card._pbHoldLift = false;
        if (typeof card._popPlace === 'function') card._popPlace();
      };
    }
    function fold(done) {
      if (drag) { drag = null; card.classList.remove('pb-dragging'); document.documentElement.removeAttribute('data-pb-cursor'); dropGhost(); }
      halt();
      card.style.scale = '';
      let ended = false;
      const btn = opts.button && opts.button();
      const f = foldCard(card, {
        button: btn,
        small: function () {
          card.classList.remove('pb-big');
          const s = { w: card.offsetWidth, h: card.offsetHeight };
          card.classList.add('pb-big');
          return s;
        },
        lift: card.classList.contains('pop-card') && wide() ? function () { if (card.isConnected && card._popPlace) btn.classList.add('pop-src'); } : null,
        done: function () { ended = true; closing = null; done(); }
      });
      if (!ended) closing = f;
      return closing;
    }

    function key_(e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      setBig(!big, true);
    }

    handles.concat([grip]).forEach(el => {
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', function (e) { if (drag && e.pointerId === drag.id) up(e); });
    });
    grip.addEventListener('keydown', key_);
    grip.addEventListener('click', function (e) { e.stopPropagation(); });
    window.addEventListener('resize', refresh);

    apply(big);
    refresh();

    const ctl = card._panelSize = {
      grip: grip,
      isBig: function () { return big; },
      setBig: function (b, animate) { setBig(!!b, animate !== false); },
      sync: function () { const r = remembered(key); if (r !== big) { halt(); big = r; apply(r); } refresh(); },
      refresh: refresh,
      fold: fold,
      isClosing: function () { return !!closing; },
      detach: function () { window.removeEventListener('resize', refresh); halt(); dropGhost(); }
    };
    return ctl;
  }

  FM.panelSize = {
    attach: attach,
    fold: function (card, o) { return foldCard(card, o); },
    isBig: remembered,
    remember: function (key, big) { remember(key, !!big); },
    _setBig: function (key, big) { remember(key, !!big); },
    STORE: STORE,
    KEEP: KEEP,
    COMMIT: COMMIT,
    _reduce: false
  };
})();
