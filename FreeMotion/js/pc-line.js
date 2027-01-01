(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const KEY = 'fm_card_h', CATCH = 9, TOP = 12, FOOT = 12;
  const root = document.documentElement, body = document.body;
  const line = () => body.classList.contains('n-line');
  const own = () => line() && body.classList.contains('n-own');
  const $ = id => document.getElementById(id);
  const band = () => { const r = $('timeline-panel') ? $('timeline-panel').getBoundingClientRect().height : 0; return Math.round(r || (FM._bandH ? FM._bandH() : 232)); };
  const given = () => own() ? hold(parseInt(root.style.getPropertyValue('--card-h'), 10) || band()) : band();
  const card = () => Math.max(given(), band());
  const low = () => FM.clampTimelineH ? FM.clampTimelineH(0) : 220;
  function hold(h) { return Math.max(low(), Math.min(window.innerHeight - TOP, Math.round(h))); }
  function set(h) {
    if (h == null) { body.classList.remove('n-own'); root.style.removeProperty('--card-h'); }
    else { root.style.setProperty('--card-h', hold(h) + 'px'); body.classList.add('n-own'); }
  }
  function keep() {
    try { if (own()) localStorage.setItem(KEY, String(given())); else localStorage.removeItem(KEY); } catch (_) {}
  }
  const tall = h => root.style.setProperty('--tl-h', h + 'px');
  const keepTall = () => { const h = parseInt(root.style.getPropertyValue('--tl-h'), 10); try { if (h) localStorage.setItem('fm_tl_h', String(h)); } catch (_) {} };
  const moved = () => { try { if (FM.tlBandResized) FM.tlBandResized(); } catch (_) {} };
  const past = (other, way) => {
    let armed = false;
    return h => {
      const d = (h - other) * way; if (d < 0 || d >= 3 * CATCH) armed = true;
      return !armed || d <= 0 || d >= 3 * CATCH ? h : other + way * Math.max(0, Math.round((d - CATCH) * 1.5));
    };
  };
  let lit = false, out = 0;
  function flash() { body.classList.remove('n-met'); void body.offsetWidth; body.classList.add('n-met'); clearTimeout(out); out = setTimeout(() => body.classList.remove('n-met'), 480); }
  function level(on) { if (on && !lit) flash(); lit = on; body.classList.toggle('n-catch', on); }
  const dark = () => { lit = false; body.classList.remove('n-catch'); };

  function cardHandle() {
    const app = $('app'); if (!app || $('card-resizer')) return;
    const rez = document.createElement('div');
    rez.id = 'card-resizer'; rez.title = 'Drag to resize the panel'; rez.hidden = true;
    rez.setAttribute('role', 'separator'); rez.setAttribute('aria-orientation', 'horizontal'); rez.setAttribute('aria-label', 'Resize the panel');
    app.appendChild(rez);
    let from = null;
    rez.addEventListener('pointerdown', e => {
      if (!line() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const h = card(), t = band();
      from = { y: e.clientY, h: h, t: t, now: t, went: false, to: past(t, -1) }; lit = h <= t;
      body.classList.add('card-resizing');
      try { rez.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    rez.addEventListener('pointermove', e => {
      if (!from) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(); return; }
      if (!from.went && e.clientY === from.y) return;
      from.went = true;
      const h = hold(from.to(from.h + from.y - e.clientY)), t = Math.min(from.t, h);
      set(h);
      if (t !== from.now) { from.now = t; tall(t); moved(); }
      level(h <= from.t);
    });
    const end = () => {
      if (!from) return;
      const went = from.went, t = from.now, low = t !== from.t;
      from = null; body.classList.remove('card-resizing'); dark();
      if (!went) return;
      const d = card() - t;
      if (d <= CATCH) { if (d > 0) flash(); set(null); }
      if (low) keepTall();
      keep(); moved();
    };
    rez.addEventListener('pointerup', end); rez.addEventListener('pointercancel', end);
  }
  function timelineHandle() {
    const tl = $('timeline-panel'); if (!tl) return;
    let from = null;
    const mine = e => line() && e.target && e.target.id === 'tl-resizer', small = () => { const r = $('card-resizer'); return !!r && r.getClientRects().length > 0; };
    tl.addEventListener('pointerdown', e => {
      if (!mine(e) || !body.classList.contains('tl-resizing') || !small()) return;
      const h = given(), t = band(); from = { h: h, to: past(h, 1) }; lit = t >= h;
    });
    tl.addEventListener('pointermove', e => {
      if (!from || !mine(e)) return;
      if (!body.classList.contains('tl-resizing')) { end(); return; }
      const h = parseInt(root.style.getPropertyValue('--tl-h'), 10); if (!h) return;
      const at = from.to(h);
      set(from.h);
      if (at !== h) { tall(at); moved(); }
      level(at >= from.h);
    });
    const end = () => {
      if (!from) return;
      const h = from.h, d = band() - h;
      from = null; dark();
      if (own() && Math.abs(d) <= CATCH) { if (d < 0) { flash(); tall(h); keepTall(); } set(null); }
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
  FM.cardLine = { card: card, given: given, band: band, own: own, kept: kept, set: h => { set(h); keep(); moved(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
