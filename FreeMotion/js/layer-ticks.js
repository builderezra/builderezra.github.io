(function () {
  'use strict';
  window.FM = window.FM || {};
  const TICK = '<svg class="lt-tick" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5.2 12.6l4.4 4.3L18.8 7.6"/></svg>';
  FM.layerTicks = function (host, o) {
    const list = document.createElement('div'), rows = new Map(); let none = null, bare = null;
    list.className = 'lt-list'; list.setAttribute('role', o.one ? 'radiogroup' : 'group'); if (o.name) list.setAttribute('aria-label', o.name);
    const put = (n, k, v) => { if (n[k] !== v) n[k] = v; };
    const make = function (L) {
      const b = document.createElement('button'), pic = document.createElement('span'), name = document.createElement('span'), says = document.createElement('small');
      b.type = 'button'; b.className = 'lt-row'; b.setAttribute('role', o.one ? 'radio' : 'checkbox'); pic.className = 'lt-pic'; name.className = 'lt-name'; says.className = 'lt-says';
      if (L && FM.thumbOf) pic.appendChild(FM.thumbOf(L, 'lt-thumb'));
      b.append(pic, name, says); b.insertAdjacentHTML('beforeend', TICK);
      b.addEventListener('click', function () { if (b.getAttribute('aria-disabled') === 'true') return; const now = L && FM.layerById ? FM.layerById(FM.scene, L.id) : L; if (L && !now) { sync(); return; } o.tap(now, o.one ? now : b.getAttribute('aria-checked') !== 'true'); sync(); });
      return { b: b, name: name, says: says };
    };
    const paint = function (r, L, on, why, says) {
      put(r.name, 'textContent', L ? (L.name || L.type) : 'None'); put(r.says, 'textContent', why || says || '');
      r.b.setAttribute('aria-checked', on ? 'true' : 'false'); if (why) r.b.setAttribute('aria-disabled', 'true'); else r.b.removeAttribute('aria-disabled');
    };
    function sync() {
      const want = o.layers() || [], keep = new Set(want.map(function (L) { return L.id; })), order = []; let any = false;
      rows.forEach(function (r, id) { if (!keep.has(id)) { r.b.remove(); rows.delete(id); } });
      want.forEach(function (L) {
        let r = rows.get(L.id); if (!r) { r = make(L); rows.set(L.id, r); }
        const on = !!o.on(L); any = any || on; paint(r, L, on, o.why ? o.why(L) : '', o.says ? o.says(L) : ''); order.push(r.b);
      });
      if (o.one) { if (!none) none = make(null); paint(none, null, !any, '', ''); order.unshift(none.b); }
      if (!want.length && o.empty) { if (!bare) { bare = document.createElement('p'); bare.className = 'lt-empty'; bare.textContent = o.empty; } order.push(bare); } else if (bare) bare.remove();
      order.forEach(function (n, i) { if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null); });
    }
    list.addEventListener('keydown', function (e) {
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
      const all = Array.from(list.querySelectorAll('.lt-row')), i = all.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault(); e.stopPropagation(); const n = all[Math.max(0, Math.min(all.length - 1, i + d))]; if (n) n.focus();
    });
    sync(); if (host) host.appendChild(list);
    return { el: list, sync: sync };
  };
})();
