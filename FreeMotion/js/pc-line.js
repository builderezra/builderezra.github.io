(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const KEY = 'fm_card_h', CATCH = 9, TOP = 12, FOOT = 12;
  const root = document.documentElement, body = document.body;
  const line = () => body.classList.contains('n-line');
  const own = () => line() && body.classList.contains('n-own');
  const $ = id => document.getElementById(id);
  const band = () => { const r = $('timeline-panel') ? $('timeline-panel').getBoundingClientRect().height : 0; return Math.round(r || (FM._bandH ? FM._bandH() : 232)); };
  const card = () => own() ? hold(parseInt(root.style.getPropertyValue('--card-h'), 10) || band()) : band();
  const low = () => FM.clampTimelineH ? FM.clampTimelineH(0) : 220;
  function hold(h) { return Math.max(low(), Math.min(window.innerHeight - TOP, Math.round(h))); }
  function set(h) {
    if (h == null) { body.classList.remove('n-own'); root.style.removeProperty('--card-h'); }
    else { root.style.setProperty('--card-h', hold(h) + 'px'); body.classList.add('n-own'); }
  }
  function keep() {
    try { if (own()) localStorage.setItem(KEY, String(card())); else localStorage.removeItem(KEY); } catch (_) {}
  }
  const moved = () => { try { if (FM.tlBandResized) FM.tlBandResized(); } catch (_) {} };
  const catcher = other => {
    let far = false;
    return h => { const d = Math.abs(h - other); if (d > CATCH) far = true; const on = far && d <= CATCH; body.classList.toggle('n-catch', on); return on ? other : h; };
  };

  function cardHandle() {
    const app = $('app'); if (!app || $('card-resizer')) return;
    const rez = document.createElement('div');
    rez.id = 'card-resizer'; rez.title = 'Drag to resize the panel'; rez.hidden = true;
    rez.setAttribute('role', 'separator'); rez.setAttribute('aria-orientation', 'horizontal'); rez.setAttribute('aria-label', 'Resize the panel');
    app.appendChild(rez);
    let from = null;
    rez.addEventListener('pointerdown', e => {
      if (!line() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      from = { y: e.clientY, h: card(), to: catcher(band()) };
      body.classList.add('card-resizing');
      try { rez.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    rez.addEventListener('pointermove', e => {
      if (!from) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(); return; }
      set(from.to(hold(from.h + from.y - e.clientY)));
    });
    const end = () => {
      if (!from) return;
      from = null; body.classList.remove('card-resizing', 'n-catch');
      if (Math.abs(card() - band()) <= CATCH) set(null);
      keep(); moved();
    };
    rez.addEventListener('pointerup', end); rez.addEventListener('pointercancel', end);
  }
  function timelineHandle() {
    const tl = $('timeline-panel'); if (!tl) return;
    let from = null;
    const mine = e => line() && e.target && e.target.id === 'tl-resizer';
    tl.addEventListener('pointerdown', e => {
      if (!mine(e) || !body.classList.contains('tl-resizing')) return;
      from = { h: card(), to: catcher(card()) };
    });
    tl.addEventListener('pointermove', e => {
      if (!from || !mine(e)) return;
      if (!body.classList.contains('tl-resizing')) { end(); return; }
      const h = parseInt(root.style.getPropertyValue('--tl-h'), 10); if (!h) return;
      const at = from.to(h);
      if (at !== h) root.style.setProperty('--tl-h', at + 'px');
      set(from.h);
      if (at !== h) moved();
    });
    const end = () => {
      if (!from) return;
      const h = from.h, t = parseInt(root.style.getPropertyValue('--tl-h'), 10) || band();
      from = null; body.classList.remove('n-catch');
      if (Math.abs(t - h) <= CATCH) {
        if (t !== h) { root.style.setProperty('--tl-h', h + 'px'); try { localStorage.setItem('fm_tl_h', h); } catch (_) {} }
        set(null);
      }
      keep(); moved();
    };
    tl.addEventListener('pointerup', e => { if (mine(e)) end(); }); tl.addEventListener('pointercancel', e => { if (mine(e)) end(); });
  }
  function toolFits() {
    const T = FM.toolRow; if (!T || !T.open || T.open._own) return;
    const open = T.open;
    T.open = function () {
      const el = open.apply(T, arguments), inner = el && own() ? el.querySelector('.n-tool-in') : null;
      if (inner && el.parentNode === $('inspector-panel')) {
        const tall = inner.offsetHeight > card() - FOOT - 2;
        if (body.classList.contains('n-tool-tall') !== tall) { body.classList.toggle('n-tool-tall', tall); const f = FM.inspector && FM.inspector._full; if (f && f.ask) f.ask(); }
      }
      return el;
    };
    T.open._own = true;
  }
  function kept() {
    let was = 0; try { was = parseInt(localStorage.getItem(KEY) || '', 10) || 0; } catch (_) {}
    if (was) { root.style.setProperty('--card-h', was + 'px'); body.classList.add('n-own'); }
  }
  function start() { kept(); cardHandle(); timelineHandle(); toolFits(); }
  FM.cardLine = { card: card, band: band, own: own, kept: kept, set: h => { set(h); keep(); moved(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
