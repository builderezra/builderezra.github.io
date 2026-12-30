window.FM = window.FM || {};
(function (FM) {
  'use strict';

  var POLL_MS = 120;
  var GIVE_UP_MS = 25000;
  var timer = 0, el = null, since = Object.create(null);

  function pending() {
    var sc = FM.scene, out = [], now = Date.now(), live = Object.create(null);
    if (!sc || !sc.layers || !FM.media) { since = Object.create(null); return out; }
    sc.layers.forEach(function (l) {
      if (!l || (l.type !== 'video' && l.type !== 'image')) return;
      var m = FM.media.get(l.id);
      var waiting;
      if (!m) waiting = true;
      else if (!m.el) waiting = false;
      else waiting = (typeof m.el.readyState === 'number' && m.el.readyState < 2);
      if (!waiting) return;
      live[l.id] = 1;
      if (since[l.id] == null) since[l.id] = now;
      if (now - since[l.id] < GIVE_UP_MS) out.push(l);
    });
    Object.keys(since).forEach(function (k) { if (!live[k]) delete since[k]; });
    return out;
  }

  function node() {
    if (el && el.isConnected) return el;
    el = document.createElement('div');
    el.id = 'loading-dot';
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="ld-track" cx="12" cy="12" r="9"/>' +
      '<circle class="ld-arc" cx="12" cy="12" r="9"/></svg>' +
      '<span class="ld-label"></span>';
    document.body.appendChild(el);
    return el;
  }
  function place(n) {
    var st = document.getElementById('stage'), r = st && (window.innerWidth > 700 || (FM.fullEditor && !FM.fullEditor())) ? st.getBoundingClientRect() : null, on = !!r && r.width > 0 && r.height > 0;
    n.style.left = on ? Math.round(r.left + 12) + 'px' : ''; n.style.bottom = on ? Math.round(Math.max(0, window.innerHeight - r.bottom) + 12) + 'px' : ''; n.style.maxWidth = on ? Math.max(120, Math.round(r.width - 24)) + 'px' : '';
  }

  function paint(list) {
    var n = node();
    if (!list.length) { n.classList.remove('on'); return; }
    place(n); n.classList.add('on');
    var lbl = n.querySelector('.ld-label');
    if (lbl) lbl.textContent = list.length === 1 ? ('Loading ' + (list[0].name || 'clip')) : ('Loading ' + list.length + ' clips');
  }

  function tick() {
    var list = pending();
    paint(list);
    if (!list.length) { stop(); return; }
  }

  function start() {
    if (timer) return;
    tick();
    timer = setInterval(tick, POLL_MS);
  }
  function stop() { if (timer) { clearInterval(timer); timer = 0; } }

  FM.loadingDot = {
    check: function () {
      if (pending().length) start(); else { paint([]); stop(); }
    },
    pending: pending,
    _stop: stop,
  };
})(window.FM);
