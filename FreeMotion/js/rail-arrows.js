(function () {
  'use strict';
  const FM = window.FM = window.FM || {};

  const CHEV = {
    '-1': '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '1': '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function geometry(sc, item) {
    const cs = getComputedStyle(sc);
    const gap = parseFloat(cs.columnGap) || 0;
    const inner = sc.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const first = sc.querySelector(item);
    const stride = first ? first.getBoundingClientRect().width + gap : inner;
    const per = Math.max(1, Math.floor((inner + gap + 1) / Math.max(1, stride)));
    return { stride: stride, per: per, max: Math.max(0, sc.scrollWidth - sc.clientWidth) };
  }

  function pageTo(sc, dir, item) {
    const g = geometry(sc, item);
    const now = (window.performance && performance.now) ? performance.now() : Date.now();
    const from = (typeof sc._railTo === 'number' && now - sc._railAt < 600) ? sc._railTo : sc.scrollLeft;
    const at = Math.round(from / Math.max(1, g.stride));
    const to = Math.max(0, Math.min(g.max, (at + dir * g.per) * g.stride));
    const still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    sc._railTo = to; sc._railAt = now;
    sc.scrollTo({ left: to, behavior: still ? 'auto' : 'smooth' });
    return to;
  }
  FM.railArrows = function (rail, sc, opts) {
    if (rail._fmRailArrows) return rail._fmRailArrows;
    opts = opts || {};
    const item = opts.item || ':scope > *';
    rail.classList.add('fm-rail');
    rail.addEventListener('focusin', (e) => rail.toggleAttribute('data-kb', !!(e.target.matches && e.target.matches(':focus-visible'))));
    rail.addEventListener('focusout', () => rail.removeAttribute('data-kb'));
    sc.classList.add('fm-rail-sc');
    const hold = (dir) => rail.classList.add(dir < 0 ? 'hold-l' : 'hold-r');
    rail.addEventListener('pointerleave', () => rail.classList.remove('hold-l', 'hold-r'));
    [-1, 1].forEach((dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fm-rail-arrow fm-rail-arrow--' + (dir < 0 ? 'prev' : 'next');
      b.tabIndex = -1;
      b.setAttribute('aria-hidden', 'true');
      b.title = dir < 0 ? 'Back' : 'More';
      b.innerHTML = CHEV[dir];
      b.addEventListener('pointerdown', () => hold(dir));
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hold(dir);
        if (!rail.classList.contains(dir < 0 ? 'can-l' : 'can-r')) return;
        if (opts.onPage) opts.onPage(dir);
        pageTo(sc, dir, item);
      });
      rail.appendChild(b);
    });
    const place = () => { const t = sc.offsetTop + 'px'; if (rail.style.getPropertyValue('--rail-sc-top') !== t) rail.style.setProperty('--rail-sc-top', t); };
    const sync = () => {
      const max = sc.scrollWidth - sc.clientWidth;
      rail.classList.toggle('can-l', max > 4 && sc.scrollLeft > 2);
      rail.classList.toggle('can-r', max > 4 && sc.scrollLeft < max - 2);
    };
    sc.addEventListener('scroll', sync, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => { if (!sc.isConnected) { ro.disconnect(); return; } place(); sync(); });
      ro.observe(sc);
    }
    setTimeout(() => { place(); sync(); }, 0);
    rail._fmRailArrows = { sync: sync, page: (dir) => pageTo(sc, dir, item) };
    return rail._fmRailArrows;
  };
  FM._railGeometry = geometry;
})();
