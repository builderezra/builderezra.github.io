(function () {
  'use strict';
  const FM = window.FM = window.FM || {};

  const DESKTOP = '(min-width: 701px)';
  const GAP = 10;
  const EDGE = 12;
  const TAIL = 11;
  function isDesktop() { return window.matchMedia(DESKTOP).matches; }
  FM.popFrom = function (card, btn, opts) {
    opts = opts || {};
    if (!card || !btn || !isDesktop()) return function () {};
    if (!(btn.getBoundingClientRect().width > 0)) return function () {};
    let done = false;
    const tail = document.createElement('span');
    tail.className = 'pop-tail';
    tail.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tail);
    card._popTail = tail;
    card.classList.add('pop-card');
    if (opts.placed) card.classList.add('pop-tailed');
    if (opts.flavour) card.classList.add('pop-' + opts.flavour);
    btn.classList.add('pop-src');
    function paint() {
      const cs = getComputedStyle(card);
      const fill = cs.backgroundColor;
      const bw = parseFloat(cs.borderTopWidth) || 0;
      const line = bw > 0 ? cs.borderTopColor : fill;
      if (fill && fill !== 'rgba(0, 0, 0, 0)') tail.style.setProperty('--pop-tail-fill', fill);
      tail.style.setProperty('--pop-tail-line', line);
    }
    function place() {
      if (!opts.placed && !isDesktop()) { card.style.maxHeight = ''; card.style.overflowY = ''; return false; }
      const br = btn.getBoundingClientRect();
      if (!(br.width > 0)) return false;
      paint();
      const bcx = br.left + br.width / 2;
      if (!opts.placed && card.classList.contains('pb-big')) {
        card.style.maxHeight = ''; card.style.overflowY = '';
        card.style.setProperty('--pop-dx', '0px');
        card.style.setProperty('--pop-dy', '0px');
        tail.style.display = 'none';
        btn.classList.remove('pop-src');
        return true;
      }
      tail.style.display = '';
      if (!card._pbHoldLift) btn.classList.add('pop-src');

      if (opts.placed) {
        const op0 = card.offsetParent || document.body, opr0 = op0.getBoundingClientRect();
        const cr0 = { left: opr0.left + card.offsetLeft, top: opr0.top + card.offsetTop,
                      width: card.offsetWidth, height: card.offsetHeight };
        if (!(cr0.width > 0)) return false;
        const up0 = (cr0.top + cr0.height / 2) < br.top;
        card.classList.toggle('pop-up', up0);
        card.classList.toggle('pop-down', !up0);
        aimTail(cr0, up0, bcx);
        return true;
      }
      card.style.maxHeight = ''; card.style.overflowY = '';
      const natural = function () {
        const op = card.offsetParent || document.body;
        const opr = op.getBoundingClientRect();
        return { left: opr.left + card.offsetLeft, top: opr.top + card.offsetTop,
                 width: card.offsetWidth, height: card.offsetHeight };
      };
      let cr = natural();
      if (!(cr.width > 0)) return false;

      const roomAbove = br.top - EDGE - GAP;
      const roomBelow = window.innerHeight - br.bottom - EDGE - GAP;
      const up = (cr.height <= roomAbove) || (roomAbove >= roomBelow);
      const room = up ? roomAbove : roomBelow;
      if (cr.height > room) {
        card.style.maxHeight = Math.max(140, room) + 'px';
        card.style.overflowY = 'auto';
        cr = natural();
      }

      const cw = cr.width, ch = cr.height;
      const top = up ? (br.top - GAP - ch) : (br.bottom + GAP);
      let left = Math.round(bcx - cw / 2);
      if (left + cw > window.innerWidth - EDGE) left = window.innerWidth - EDGE - cw;
      if (left < EDGE) left = EDGE;

      card.style.setProperty('--pop-dx', Math.round(left - cr.left) + 'px');
      card.style.setProperty('--pop-dy', Math.round(top - cr.top) + 'px');
      card.classList.toggle('pop-up', up);
      card.classList.toggle('pop-down', !up);
      aimTail({ left: left, top: top, width: cw, height: ch }, up, bcx);
      return true;
    }
    function aimTail(rect, up, bcx) {
      const x = Math.min(Math.max(bcx, rect.left + TAIL + 6), rect.left + rect.width - TAIL - 6);
      tail.style.left = Math.round(x - TAIL) + 'px';
      tail.style.top = Math.round(up ? (rect.top + rect.height) : (rect.top - TAIL)) + 'px';
      tail.classList.toggle('pop-tail-up', up);
      tail.classList.toggle('pop-tail-down', !up);
    }
    card._popPlace = place;
    let tries = 0;
    (function attempt() {
      if (done) return;
      if (place() || ++tries > 12) return;
      setTimeout(attempt, 16);
    })();

    const ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(place) : null;
    if (ro) ro.observe(card);
    window.addEventListener('resize', place);
    let poll = 0;
    function visible() { return card.isConnected && card.getClientRects().length > 0; }
    function watch() {
      poll = 0;
      if (done) return;
      if (!visible()) { cleanup(); return; }
      poll = setTimeout(watch, 120);
    }
    poll = setTimeout(watch, 120);

    function cleanup() {
      if (done) return;
      done = true;
      if (poll) clearTimeout(poll);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', place);
      btn.classList.remove('pop-src');
      card.classList.remove('pop-card', 'pop-tailed', 'pop-up', 'pop-down');
      if (opts.flavour) card.classList.remove('pop-' + opts.flavour);
      if (!opts.placed) {
        card.style.removeProperty('--pop-dx'); card.style.removeProperty('--pop-dy');
        card.style.maxHeight = ''; card.style.overflowY = '';
      }
      delete card._popTail;
      if (card._popPlace === place) delete card._popPlace;
      if (tail.parentNode) tail.parentNode.removeChild(tail);
    }
    return cleanup;
  };
  FM._popGeom = function (card, btn) {
    const cr = card.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const tail = card._popTail || null;
    const tr = tail ? tail.getBoundingClientRect() : null;
    return {
      up: card.classList.contains('pop-up'),
      gap: card.classList.contains('pop-up') ? Math.round(br.top - cr.bottom) : Math.round(cr.top - br.bottom),
      cardCx: Math.round(cr.left + cr.width / 2),
      btnCx: Math.round(br.left + br.width / 2),
      tailCx: tr ? Math.round(tr.left + tr.width / 2) : null,
      hasTail: !!tail
    };
  };
})();
