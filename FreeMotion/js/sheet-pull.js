window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const SET_OUT = 9, PART = 1 / 3, LEAST = 90, FLICK = .5, REST = 80, OUT_MS = 200, BACK_MS = 220, WAIT_MS = 700;
  const still = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const phone = () => (FM.mobile && FM.mobile.isPhone ? !!FM.mobile.isPhone() : !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches));
  const FIELD = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"])';
  const HOLD = { passive: false }, early = () => {};
  function taken(t, sheet) {
    for (let n = t; n && n.nodeType === 1; n = n.parentElement) {
      if (n.matches(FIELD)) return true;
      const cs = getComputedStyle(n), a = cs.touchAction || '';
      if (n !== sheet && (a === 'none' || a === 'pan-x')) return true;
      if (n.scrollTop > 0 && /auto|scroll/.test(cs.overflowY)) return true;
      if (n === sheet) break;
    }
    return false;
  }
  function calm(t, sheet) {
    for (let n = t; n && n.nodeType === 1; n = n === sheet ? null : n.parentElement) {
      if (n.scrollHeight - n.clientHeight > 1 && !n.matches(FIELD) && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.style.overscrollBehaviorY = 'none';
    }
  }

  FM.sheetPull = function (host, o) {
    let p = null;
    const at = (list, id) => Array.prototype.find.call(list || [], k => k.identifier === id);
    const ears = (t, f) => { t[f]('touchmove', moved, HOLD); t[f]('touchend', lifted); t[f]('touchcancel', lifted); };
    const drop = () => { const q = p; p = null; if (q) ears(q.t, 'removeEventListener'); return q; };
    const clear = m => { m.style.translate = ''; m.style.transition = ''; m.style.willChange = ''; m.style.pointerEvents = ''; };

    function down(e) {
      if (p) { const q = drop(); if (q.on) back(q); return; }
      if (!e.touches || e.touches.length !== 1 || !phone() || (o.can && !o.can())) return;
      const sheet = o.sheet ? o.sheet() : host, k = e.touches[0];
      if (!sheet || !sheet.contains(e.target)) return;
      calm(e.target, sheet); if (taken(e.target, sheet)) return;
      p = { t: e.target, id: k.identifier, x: k.clientX, y: k.clientY, last: k.clientY, at: e.timeStamp, born: e.timeStamp, v: 0, on: false, dy: 0, sheet: sheet, move: (o.move && o.move()) || sheet };
      ears(p.t, 'addEventListener');
    }
    function moved(e) {
      const k = p && at(e.touches, p.id); if (!k) return;
      const dx = k.clientX - p.x, dy = k.clientY - p.y;
      if (!p.on) {
        if (Math.abs(dx) > SET_OUT && Math.abs(dx) >= Math.abs(dy) || dy < -SET_OUT / 2) { drop(); return; }
        if (dy <= SET_OUT || dy <= Math.abs(dx)) return;
        if (o.free && !o.free(p.t, e.timeStamp - p.born)) { drop(); return; }
        p.on = true; p.y += SET_OUT; p.high = p.sheet.getBoundingClientRect().height;
        p.move.style.transition = 'none'; p.move.style.willChange = 'translate'; if (o.begin) o.begin();
      }
      if (e.cancelable) e.preventDefault();
      const dt = e.timeStamp - p.at;
      if (dt > 0) { p.v = (k.clientY - p.last) / dt; p.last = k.clientY; p.at = e.timeStamp; }
      p.dy = Math.max(0, k.clientY - p.y);
      p.move.style.translate = '0 ' + p.dy.toFixed(1) + 'px';
    }
    function lifted(e) {
      const q = p; if (!q || (e.type === 'touchend' && at(e.touches, q.id))) return;
      drop(); if (!q.on) return;
      const quick = e.timeStamp - q.at < REST && q.v > FLICK;
      if (e.type === 'touchend' && (quick || q.dy > Math.max(LEAST, q.high * PART))) out(q); else back(q);
    }
    function back(q) {
      const m = q.move;
      if (still() || !q.dy) { clear(m); return; }
      m.style.transition = 'translate ' + BACK_MS + 'ms cubic-bezier(.2, .8, .2, 1)'; m.style.translate = '0 0px';
      setTimeout(() => { if (!p || p.move !== m) clear(m); }, BACK_MS + 30);
    }
    function out(q) {
      const m = q.move, left = Math.max(0, q.high - q.dy) + 24, ms = still() ? 0 : Math.max(90, Math.round(OUT_MS * Math.min(1, left / Math.max(1, q.high))));
      m.style.transition = 'translate ' + ms + 'ms ease-in'; m.style.translate = '0 ' + (q.dy + left).toFixed(0) + 'px'; m.style.pointerEvents = 'none';
      setTimeout(() => {
        const shut = () => (o.open ? !o.open() : !m.isConnected || !m.getClientRects().length), until = performance.now() + WAIT_MS; let was = false;
        o.close();
        (function look() {
          const now = shut(), late = performance.now() > until;
          if (now) was = true;
          if (was && !now) { clear(m); return; }
          if (now && (!o.open || late)) { clear(m); return; }
          if (late) { back({ move: m, dy: 1 }); return; }
          requestAnimationFrame(look);
        })();
      }, ms);
    }
    if (host._pull) host._pull();
    const keep = on => host[on ? 'addEventListener' : 'removeEventListener']('touchmove', early, HOLD), tops = () => { const l = o.list && o.list(); keep(!l || !(l.scrollTop > 0)); };
    host.addEventListener('touchstart', down, { passive: true }); tops();
    let pages = null; if (o.list) { host.addEventListener('scroll', tops, { capture: true, passive: true }); pages = new MutationObserver(tops); pages.observe(host, { childList: true }); }
    host.setAttribute('data-pull', '');
    return (host._pull = () => { const q = drop(); if (q) clear(q.move); host.removeEventListener('touchstart', down); keep(false); if (pages) { pages.disconnect(); host.removeEventListener('scroll', tops, true); } host.removeAttribute('data-pull'); });
  };
})(window.FM);
