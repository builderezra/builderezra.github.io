window.FM = window.FM || {};
(function (FM) {
  'use strict';
  FM.glintRing = function (host, cls) {
    if (!host) return null;
    const g = document.createElement('span');
    g.className = cls;
    g.setAttribute('aria-hidden', 'true');
    g.appendChild(document.createElement('i'));
    host.appendChild(g);
    const spin = g.firstChild; let up = false;
    const fit = () => {
      const d = Math.ceil(Math.max(host.offsetWidth, host.offsetHeight) * 1.5);
      if (d > 0) g.style.setProperty('--glint-d', d + 'px');
      if (d > 0 && !up) phase();
      up = d > 0;
    };
    function phase() {
      const dur = parseFloat(getComputedStyle(spin).animationDuration) || 0;
      if (dur > 0) spin.style.animationDelay = (-(Math.random() * dur)).toFixed(3) + 's';
    }
    fit();
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(fit);
      ro.observe(host);
      g._fmGlintRO = ro;
    }
    return g;
  };

  let root = null, grid = null, tab = 'projects';
  let selectMode = false;
  const selected = new Set();
  let query = '';
  const PUSH_MS = 380;
  const OPEN_TAIL_MS = 400;
  const openProbe = (function () {
    let t = [], raf = 0, live = false, tailUntil = 0, meta = null;
    function tick(now) {
      t.push(now);
      if (live || now < tailUntil) raf = requestAnimationFrame(tick);
      else { raf = 0; finish(); }
    }
    function begin(info) {
      if (raf) cancelAnimationFrame(raf);
      t = []; live = true; tailUntil = 0; meta = info || {};
      raf = requestAnimationFrame(tick);
    }
    function settle() { if (!live) return; live = false; tailUntil = performance.now() + OPEN_TAIL_MS; }
    function cancel() { if (raf) cancelAnimationFrame(raf); raf = 0; live = false; t = []; }
    function finish() {
      if (t.length < 2) return;
      const gaps = []; for (let i = 1; i < t.length; i++) gaps.push(t[i] - t[i - 1]);
      const sorted = gaps.slice().sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      const worst = sorted[sorted.length - 1];
      const long = []; gaps.forEach((g, i) => { if (g > 33) long.push(Math.round(t[i] - t[0]) + 'ms:' + Math.round(g)); });
      const ver = (document.querySelector('.brand .ver') || {}).textContent || '';
      const lines = [
        'FreeMotion open-project report ' + new Date().toISOString().replace('T', ' ').slice(0, 19) + (ver ? ' ' + ver.trim() : ''),
        'device      ' + innerWidth + 'x' + innerHeight + ' @' + (devicePixelRatio || 1) + 'x  hidden=' + document.hidden + '  ' + (navigator.userAgent || '').replace(/Mozilla\/5\.0 /, '').slice(0, 90),
        'scene       cards on screen ' + (meta.cards == null ? '?' : meta.cards) + ', layers in the project ' + (meta.layers == null ? '?' : meta.layers),
        'frames      ' + t.length + ' over ' + Math.round(t[t.length - 1] - t[0]) + 'ms (push ' + (meta.pushMs || '?') + 'ms + ' + OPEN_TAIL_MS + 'ms tail)',
        'frame gap   median ' + med.toFixed(1) + 'ms, worst ' + worst.toFixed(1) + 'ms',
        'long frames ' + long.length + ' over 33ms' + (long.length ? '  at ' + long.slice(0, 12).join(' ') + (long.length > 12 ? ' …' : '') : ''),
        'verdict     ' + (worst <= 34 ? 'smooth here' : long.length <= 1 ? 'one hitch' : 'janky: ' + long.length + ' long frames'),
      ];
      try { localStorage.setItem('fm.lastOpenReport', lines.join('\n')); } catch (e) {}
    }
    return { begin: begin, settle: settle, cancel: cancel, last: function () { try { return localStorage.getItem('fm.lastOpenReport') || ''; } catch (e) { return ''; } } };
  })();
  FM._openProbe = openProbe;
  const PUSH_IN_MS = 520;
  let pushOutAt = 0;
  const WAIT = { release: 600, stuck: 8000 };
  let strandedTimer = 0;
  const STRANDED_MS = 9000;
  let pushTimer = 0, pushLead = null, pressEl = null, pressTimer = 0, closing = false;
  let waitTimer = 0;
  let thumbTimer = 0, thumbIdle = 0;
  let splitRun = false;
  let afterPush = null;
  let pressHeld = false, pressPainted = false;
  let _opening = false, _openingAt = 0;
  function openAbandoned() { return _opening && (Date.now() - _openingAt) > WAIT.stuck; }
  function clearPress(ease) {
    clearTimeout(pressTimer); pressTimer = 0;
    pressHeld = false; pressPainted = false;
    const card = pressEl; pressEl = null;
    if (!card) return;
    card.classList.remove('fm-card-press');
    if (!ease) { card.classList.remove('fm-card-unpress'); return; }
    card.classList.add('fm-card-unpress');
    setTimeout(() => card.classList.remove('fm-card-unpress'), 260);
  }
  function cutIntro(card) {
    if (!card.classList.contains('hm-in') && !card.classList.contains('hm-in-fab')) return;
    card.style.setProperty('--cut-from', getComputedStyle(card).opacity);
    unstampIntro(card);
    card.classList.add('fm-intro-cut');
    setTimeout(() => { card.classList.remove('fm-intro-cut'); card.style.removeProperty('--cut-from'); }, 200);
  }
  function setPress(card) {
    if (pressHeld || (_opening && !openAbandoned())) return;
    if (pressEl === card) return;
    clearPress();
    pressEl = card; pressPainted = false;
    card.classList.remove('fm-card-unpress');
    cutIntro(card);
    card.classList.add('fm-card-press');
    requestAnimationFrame(() => { if (pressEl === card) pressPainted = true; });
  }
  function releasePress(card) {
    if (pressHeld || pressEl !== card) return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => clearPress(true), WAIT.release);
  }
  function cancelPress(card) {
    if (pressHeld) return;
    if (card && pressEl !== card) return;
    clearPress(true);
  }
  function holdPress() {
    clearTimeout(pressTimer);
    pressHeld = !!pressEl;
    pressTimer = pressEl ? setTimeout(() => clearPress(true), WAIT.stuck) : 0;
  }
  function unstampIntro(n) {
    n.classList.remove('hm-in', 'hm-in-fab');
    n.style.animation = '';
    n._fmNoIntro = 1;
  }
  function endPush(hide) {
    const then = hide ? afterPush : null; afterPush = null;
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = 0; }
    if (waitTimer) { clearTimeout(waitTimer); waitTimer = 0; }
    if (strandedTimer) { clearTimeout(strandedTimer); strandedTimer = 0; }
    splitRun = false;
    endPop();
    const app = document.getElementById('app');
    if (root) { root.classList.remove('fm-push-out'); if (hide) root.classList.add('hidden'); }
    if (hide) openProbe.settle(); else openProbe.cancel();
    if (app) { app.classList.remove('fm-push-in', 'fm-push-wait'); app.removeEventListener('animationend', onAppPushEnd); }
    document.body.classList.remove('fm-pushing');
    if (pushLead) {
      pushLead.classList.remove('fm-card-lead', 'fm-lead-cold');
      pushLead.style.removeProperty('--lead-from');
      pushLead = null;
    }
    clearPress();
    closing = false;
    if (then) setTimeout(then, 0);
  }
  let popTimer = 0, hasOpened = false;
  function endPop() {
    if (popTimer) { clearTimeout(popTimer); popTimer = 0; }
    const app = document.getElementById('app');
    if (app) app.removeEventListener('animationend', onPopEnd);
    if (app) app.classList.remove('fm-pop-out');
    if (root) root.classList.remove('fm-pop-in');
    document.body.classList.remove('fm-popping');
  }
  function captureThumbSoon() {
    if (thumbTimer) { clearTimeout(thumbTimer); thumbTimer = 0; }
    if (thumbIdle && window.cancelIdleCallback) { try { cancelIdleCallback(thumbIdle); } catch (e) {} }
    thumbIdle = 0;
    const grab = function () {
      thumbTimer = 0; thumbIdle = 0;
      if (!root || root.classList.contains('hidden')) return;
      try { FM.projects.touchCurrent(true); } catch (e) {}
      render();
      if (FM.storage && FM.storage.releaseSceneMedia) FM.storage.releaseSceneMedia();
      if (FM.releaseScratchSoon) FM.releaseScratchSoon();
    };
    thumbTimer = setTimeout(function () {
      thumbTimer = 0;
      if (window.requestIdleCallback) thumbIdle = requestIdleCallback(grab, { timeout: 1500 });
      else grab();
    }, PUSH_MS + 80);
  }
  function onPopEnd(e) {
    if (e.target !== e.currentTarget || e.pseudoElement) return;
    if (e.animationName !== 'fm-pop-out') return;
    endPop();
  }

  function startPop() {
    const app = document.getElementById('app');
    if (!app || !root) return;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    if (!pushAllowed()) return;
    endPop();
    void app.offsetWidth;
    app.classList.add('fm-pop-out');
    root.classList.add('fm-pop-in');
    document.body.classList.add('fm-popping');
    app.addEventListener('animationend', onPopEnd);
    const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fm-push-ms')) || 380;
    popTimer = setTimeout(endPop, ms + 140);
  }

  function onPushEnd(e) {
    if (e.target !== root || e.pseudoElement) return;
    if (e.animationName !== 'fm-push-out' && e.animationName !== 'fm-push-fade') return;
    if (splitRun) return;
    endPush(true);
  }
  let pushAllowed = function () {
    return !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
  };

  try { document.documentElement.style.setProperty('--fm-push-ms', PUSH_MS + 'ms'); } catch (e) {}
  try { document.documentElement.style.setProperty('--fm-push-in-ms', PUSH_IN_MS + 'ms'); } catch (e) {}
  function onAppPushEnd(e) {
    if (e.pseudoElement || e.animationName !== 'fm-push-in') return;
    const app = document.getElementById('app');
    if (e.target !== app) return;
    endPush(true);
  }

  function armPushIn() {
    const app = document.getElementById('app');
    if (!app || !app.classList.contains('fm-push-wait')) return false;
    if (waitTimer) { clearTimeout(waitTimer); waitTimer = 0; }
    const since = pushOutAt ? (Date.now() - pushOutAt) : PUSH_MS;
    if (since < PUSH_MS) {
      if (waitTimer) clearTimeout(waitTimer);
      waitTimer = setTimeout(() => { waitTimer = 0; armPushIn(); }, PUSH_MS - since);
      return true;
    }
    app.classList.remove('fm-push-wait');
    app.classList.add('fm-push-in');
    app.addEventListener('animationend', onAppPushEnd);
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = 0; endPush(true); }, PUSH_IN_MS + 140);
    return true;
  }
  function abortPush() {
    const app = document.getElementById('app');
    if (app) app.classList.remove('fm-push-wait');
    endPush(false);
  }
  function mediaBack() {
    if (!FM.storage || !FM.storage.hydrateSceneMedia) return;
    FM.storage.hydrateSceneMedia({ onlyMissing: true }).then(function (n) {
      if (!n) return;
      if (FM.loadingDot) FM.loadingDot.check();
      if (FM.seekVideosToTime) FM.seekVideosToTime();
      FM.storage.warmReverseCaches();
      if (FM.requestRender) FM.requestRender();
    });
  }
  function finishIfStranded(why) {
    const app = document.getElementById('app');
    const mid = document.body.classList.contains('fm-pushing') ||
      !!(app && (app.classList.contains('fm-push-wait') || app.classList.contains('fm-push-in')));
    if (!mid) return false;
    try { console.warn('[home] a push was still in flight on ' + why + ': finishing it'); } catch (e) {}
    endPush(true); mediaBack();
    return true;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) finishIfStranded('visibilitychange'); });
  window.addEventListener('pageshow', () => { finishIfStranded('pageshow'); });
  FM._finishIfStranded = finishIfStranded;
  function startPush(lead, wait) {
    const app = document.getElementById('app');
    if (!root || !app) { if (root) root.classList.add('hidden'); return false; }
    if (!pushAllowed()) {
      root.classList.add('hidden');
      return false;
    }
    if (pushTimer || waitTimer || splitRun) { endPush(false); void root.offsetWidth; }
    pushOutAt = Date.now();
    openProbe.begin({ cards: root ? root.querySelectorAll('.hm-card').length : null, layers: FM.scene && FM.scene.layers ? FM.scene.layers.length : null, pushMs: PUSH_MS + PUSH_IN_MS });
    if (strandedTimer) clearTimeout(strandedTimer);
    strandedTimer = setTimeout(() => {
      strandedTimer = 0;
      const a = document.getElementById('app');
      if (!a || !(a.classList.contains('fm-push-wait') || a.classList.contains('fm-push-in'))) return;
      try { console.warn('[home] the push never finished: finishing it'); } catch (e) {}
      endPush(true); mediaBack();
    }, STRANDED_MS);
    endPop();
    const warm = !!(lead && lead === pressEl && pressPainted);
    if (lead && lead.isConnected) {
      pushLead = lead;
      lead.style.setProperty('--lead-from', getComputedStyle(lead).opacity);
      unstampIntro(lead);
      lead.classList.add('fm-card-lead');
      if (!warm) lead.classList.add('fm-lead-cold');
    }
    clearPress();
    document.body.classList.add('fm-pushing');
    root.classList.add('fm-push-out');
    const two = !wait && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    app.classList.add(wait || two ? 'fm-push-wait' : 'fm-push-in');
    root.addEventListener('animationend', onPushEnd);
    if (!wait && !two) pushTimer = setTimeout(() => { pushTimer = 0; endPush(true); }, PUSH_MS + 140);
    if (wait) waitTimer = setTimeout(() => { waitTimer = 0; abortPush(); }, WAIT.stuck);
    splitRun = !!wait || two;
    if (two) armPushIn();
    return true;
  }
  const STATIC_TILES = 2;
  const STATIC_PX = 256;
  let staticURL = null;
  function ensureStaticTile() {
    if (staticURL) return staticURL;
    try {
      const N = STATIC_PX;
      for (let k = 0; k < STATIC_TILES; k++) {
        const c = document.createElement('canvas');
        c.width = c.height = N;
        const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const v = (Math.random() * 255) | 0;
          d[i] = d[i + 1] = d[i + 2] = 255;
          d[i + 3] = v;
        }
        g.putImageData(img, 0, 0);
        const url = 'url("' + c.toDataURL('image/png') + '")';
        document.documentElement.style.setProperty('--hm-static-' + k, url);
        if (k === 0) { staticURL = url; document.documentElement.style.setProperty('--hm-static', url); }
      }
    } catch (e) { staticURL = null; }
    return staticURL;
  }
  const PULL_SOFT = 150, PULL_MIN = 64, CANCEL_UP = 12;
  function damp(dy) {
    if (dy <= 0) return 0;
    const raw = Math.pow(dy, 0.78);
    return raw <= PULL_SOFT ? raw : PULL_SOFT + (raw - PULL_SOFT) * 0.28;
  }
  let pull = null;
  function setPull(px, ease) {
    if (!grid) return;
    grid.style.transition = ease || '';
    grid.style.transform = px ? 'translate3d(0,' + px.toFixed(1) + 'px,0)' : '';
  }
  function slam() {
    if (!grid || !root) return;
    setPull(0, 'transform 190ms cubic-bezier(.7,0,.2,1)');
    root.classList.remove('hm-slam');
    void root.offsetWidth;
    root.classList.add('hm-slam');
    if (navigator.vibrate) { try { navigator.vibrate([14, 26, 9]); } catch (e) {} }
    setTimeout(() => { if (root) root.classList.remove('hm-slam'); if (grid) grid.style.transition = ''; }, 460);
  }
  function initOverpull() {
    const sc = root && root.querySelector('.hm-scroll');
    if (!sc || sc._overpull) return;
    sc._overpull = 1;
    const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sc.addEventListener('pointerdown', (e) => {
      if (selectMode || reduced()) return;
      if (sc.scrollTop > 0) return;
      pull = { y: e.clientY, id: e.pointerId, px: 0 };
    });
    sc.addEventListener('pointermove', (e) => {
      if (!pull || e.pointerId !== pull.id) return;
      const dy = e.clientY - pull.y;
      if (sc.scrollTop > 0) { if (pull.px) setPull(0); pull = null; return; }
      if (dy <= -CANCEL_UP) { if (pull.px) setPull(0); pull = null; return; }
      pull.px = damp(dy);
      setPull(pull.px);
    });
    const release = () => {
      if (!pull) return;
      const px = pull.px; pull = null;
      if (px >= PULL_MIN) slam();
      else if (px) setPull(0, 'transform 220ms cubic-bezier(.22,.8,.3,1)');
    };
    sc.addEventListener('pointerup', release);
    sc.addEventListener('pointercancel', release);
    sc.addEventListener('pointerleave', release);
    sc.addEventListener('touchmove', (e) => {
      if (pull && pull.px > 0 && e.cancelable) e.preventDefault();
    }, { passive: false });
    const WHEEL_IDLE = 420, WHEEL_REARM = 520;
    let wheelAcc = 0, wheelTimer = 0, wheelSpent = 0, spentTimer = 0;
    sc.addEventListener('wheel', (e) => {
      if (selectMode || reduced()) return;
      if (sc.scrollTop > 0 || e.deltaY >= 0) {
        if (wheelAcc) { wheelAcc = 0; setPull(0, 'transform 200ms cubic-bezier(.22,.8,.3,1)'); }
        clearTimeout(wheelTimer); wheelTimer = 0;
        return;
      }
      e.preventDefault();
      wheelAcc += -e.deltaY;
      const px = damp(wheelAcc);
      if (px >= PULL_MIN && !wheelSpent) {
        clearTimeout(wheelTimer); wheelTimer = 0;
        clearTimeout(spentTimer);
        wheelAcc = 0; wheelSpent = 1;
        spentTimer = setTimeout(() => { spentTimer = 0; wheelSpent = 0; }, WHEEL_REARM);
        slam();
        return;
      }
      if (wheelSpent) {
        wheelAcc = 0;
        clearTimeout(spentTimer);
        spentTimer = setTimeout(() => { spentTimer = 0; wheelSpent = 0; }, WHEEL_REARM);
        return;
      }
      setPull(px);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        wheelTimer = 0;
        const rest = damp(wheelAcc);
        wheelAcc = 0;
        if (rest) setPull(0, 'transform 220ms cubic-bezier(.22,.8,.3,1)');
      }, WHEEL_IDLE);
    }, { passive: false });
  }
  function nameSaid(x, none) { const s = x && x.name != null ? String(x.name) : ''; return s.trim() ? s : none || 'Untitled'; }
  function el(tag, cls, text) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function drawnMark(tag, cls, name) {
    const d = el(tag, cls), ic = FM.drawnIcon && FM.drawnIcon(name);
    if (ic) d.appendChild(ic);
    return d;
  }
  function moreBtn() {
    const b = el('button', 'hm-card-more');
    b.setAttribute('aria-label', 'More');
    b.appendChild(el('span', 'hm-dot'));
    b.appendChild(el('span', 'hm-dot'));
    b.appendChild(el('span', 'hm-dot'));
    var popT = null;
    b.addEventListener('pointerdown', function () {
      b.classList.remove('hm-more-pop');
      void b.offsetWidth;
      b.classList.add('hm-more-pop');
      if (popT) clearTimeout(popT);
      popT = setTimeout(function () { popT = null; b.classList.remove('hm-more-pop'); }, 700);
    });
    b.addEventListener('animationend', function (ev) {
      if (ev.target === b.lastElementChild) { if (popT) { clearTimeout(popT); popT = null; } b.classList.remove('hm-more-pop'); }
    });
    return b;
  }
  const PIN_KEY = 'fm.home.pins';
  let pinState = null;
  function pinsAll() {
    if (pinState) return pinState;
    pinState = { projects: [], templates: [], elements: [] };
    try {
      const raw = JSON.parse(localStorage.getItem(PIN_KEY) || '{}');
      Object.keys(pinState).forEach(k => {
        if (Array.isArray(raw[k])) pinState[k] = raw[k].filter(v => typeof v === 'string');
      });
    } catch (e) {}
    return pinState;
  }
  function pinsFor(t) { const a = pinsAll(); if (!Array.isArray(a[t])) a[t] = []; return a[t]; }
  function isPinned(t, id) { return pinsFor(t).indexOf(id) !== -1; }
  function togglePin(t, id) {
    const a = pinsFor(t), i = a.indexOf(id);
    if (i === -1) a.push(id); else a.splice(i, 1);
    try { localStorage.setItem(PIN_KEY, JSON.stringify(pinsAll())); } catch (e) {}
    return i === -1;
  }
  function pinSort(t, list, idOf) {
    const p = pinsFor(t);
    if (!p.length) return list;
    const hit = [], rest = [];
    list.forEach(x => (p.indexOf(idOf(x)) !== -1 ? hit : rest).push(x));
    return hit.concat(rest);
  }
  function pinBadge() {
    const b = el('span', 'hm-pin');
    b.setAttribute('aria-label', 'Pinned');
    b.title = 'Pinned to top';
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
      + '<path d="M9.6 1.4l5 5-1.9 1.9-1.2-.4-2.7 2.7.5 2.5-1.3 1.3-3.1-3.1-3.3 3.3-.8-.8 3.3-3.3-3.1-3.1 1.3-1.3 2.5.5 2.7-2.7-.4-1.2z"/>'
      + '</svg>';
    return b;
  }
  function pinMenuItem(t, id) {
    const on = isPinned(t, id);
    return { label: on ? 'Unpin' : 'Pin to top', action: () => {
      const nowOn = togglePin(t, id);
      render();
      if (FM.toast) FM.toast(nowOn ? 'Pinned to top' : 'Unpinned', 1200);
    } };
  }
  function keyActivate(elm) {
    elm.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (e.repeat) return;
      setPress(elm);
      elm.click();
    });
    elm.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') releasePress(elm); });
    elm.addEventListener('blur', () => cancelPress(elm));
  }
  function ago(ts) {
    if (!ts) return '';
    const s = Math.max(1, (Date.now() - ts) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  function fmtDur(s) {
    s = Math.max(0, Math.round(s || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function aspectLabel(w, h) {
    if (!w || !h) return '';
    const r = w / h;
    if (Math.abs(r - 9 / 16) < 0.02) return '9:16';
    if (Math.abs(r - 16 / 9) < 0.02) return '16:9';
    if (Math.abs(r - 1) < 0.02) return '1:1';
    if (Math.abs(r - 4 / 5) < 0.02) return '4:5';
    if (Math.abs(r - 4 / 3) < 0.02) return '4:3';
    return w + '×' + h;
  }
  function resLabel(w, h) { return (w && h) ? Math.min(w, h) + 'p' : ''; }
  function fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear();
  }
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const DAY_MS = 86400000;
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s_\-]+/g, ' ').trim(); }
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = new Array(n + 1), cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      }
      const t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  function subseq(s, q) {
    let i = 0, first = -1, last = -1;
    for (let j = 0; j < s.length && i < q.length; j++) {
      if (s.charAt(j) === q.charAt(i)) { if (first < 0) first = j; last = j; i++; }
    }
    if (i < q.length) return 0;
    return Math.max(0.35, q.length / (last - first + 1));
  }
  function initialsScore(s, q) {
    if (q.indexOf(' ') >= 0 || q.length < 2) return 0;
    const words = s.split(' ').filter(Boolean);
    if (words.length < 2 || q.length > words.length) return 0;
    for (let st = 0; st + q.length <= words.length; st++) {
      let ok = true;
      for (let i = 0; i < q.length; i++) if (words[st + i].charAt(0) !== q.charAt(i)) { ok = false; break; }
      if (ok) return st === 0 ? 0.84 : 0.78;
    }
    return 0;
  }
  function nameScore(name, q) {
    const s = norm(name), t = norm(q);
    if (!s || !t) return 0;
    if (s === t) return 1;
    const at = s.indexOf(t);
    if (at === 0) return 0.96;
    if (at > 0) return 0.9 - Math.min(0.12, at / 200);
    const words = s.split(' ').filter(Boolean);
    if (words.some(w => w.indexOf(t) === 0)) return 0.88;
    const ini = initialsScore(s, t);
    if (ini) return ini;
    let best = 0;
    for (const c of [s].concat(words)) {
      if (!c) continue;
      const sc = 1 - lev(c, t) / Math.max(c.length, t.length);
      if (sc > best) best = sc;
    }
    return Math.max(best * 0.86, subseq(s, t) * 0.7);
  }

  function dayStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dayEnd(ts) { const d = new Date(ts); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function daysInMonth(y, mo) { return new Date(y, mo + 1, 0).getDate(); }
  function weekStart(ts, back) { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * (back || 0)); return d.getTime(); }
  function monthIndex(w) {
    if (!w || w.length < 3) return -1;
    if (w === 'sept') return 8;
    for (let i = 0; i < 12; i++) if (MONTHS[i].indexOf(w) === 0) return i;
    return -1;
  }
  function monthRange(y, mo) { return { a: new Date(y, mo, 1).getTime(), b: new Date(y, mo + 1, 1).getTime() - 1 }; }
  function dayRange(y, mo, d) {
    if (d < 1 || d > daysInMonth(y, mo)) return null;
    const t = new Date(y, mo, d).getTime();
    return { a: dayStart(t), b: dayEnd(t) };
  }
  function fullYear(y) { y = +y; return y >= 100 ? y : (y <= 79 ? 2000 + y : 1900 + y); }
  function parseDateQuery(raw) {
    const t = String(raw == null ? '' : raw).toLowerCase().replace(/\s+/g, ' ').trim();
    if (!t) return null;
    const now = Date.now(), D = new Date(now);
    let m;
    if (t === 'today') return { a: dayStart(now), b: dayEnd(now) };
    if (t === 'yesterday') return { a: dayStart(now - DAY_MS), b: dayEnd(now - DAY_MS) };
    if (t === 'this week' || t === 'week') return { a: weekStart(now), b: dayEnd(now) };
    if (t === 'last week') return { a: weekStart(now, 1), b: weekStart(now) - 1 };
    if (t === 'this month' || t === 'month') return monthRange(D.getFullYear(), D.getMonth());
    if (t === 'last month') return monthRange(D.getFullYear(), D.getMonth() - 1);
    if (t === 'this year' || t === 'year') return { a: new Date(D.getFullYear(), 0, 1).getTime(), b: new Date(D.getFullYear() + 1, 0, 1).getTime() - 1 };
    if (t === 'last year') return { a: new Date(D.getFullYear() - 1, 0, 1).getTime(), b: new Date(D.getFullYear(), 0, 1).getTime() - 1 };
    m = t.match(/^(\d{1,3}) *(d|day|days|w|week|weeks|mo|month|months|y|year|years) *ago$/);
    if (m) {
      const n = +m[1], u = m[2];
      if (u[0] === 'd') { const ts = now - n * DAY_MS; return { a: dayStart(ts), b: dayEnd(ts) }; }
      if (u[0] === 'w') { const ts = now - n * 7 * DAY_MS; return { a: dayStart(ts - 3 * DAY_MS), b: dayEnd(ts + 3 * DAY_MS) }; }
      if (u[0] === 'm') return monthRange(D.getFullYear(), D.getMonth() - n);
      return { a: new Date(D.getFullYear() - n, 0, 1).getTime(), b: new Date(D.getFullYear() - n + 1, 0, 1).getTime() - 1 };
    }
    m = t.match(/^(\d{4})[-\/](\d{1,2})(?:[-\/](\d{1,2}))?$/);
    if (m) { const y = +m[1], mo = +m[2] - 1; if (mo >= 0 && mo < 12) return m[3] ? dayRange(y, mo, +m[3]) : monthRange(y, mo); }
    m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2}|\d{4}))?$/);
    if (m) {
      const d = +m[1], mo = +m[2] - 1, y = m[3] ? fullYear(m[3]) : D.getFullYear();
      if (d >= 1 && d <= 31 && mo >= 0 && mo < 12) return dayRange(y, mo, d);
    }
    const w = t.split(' ').filter(Boolean);
    if (w.length && w.length <= 3) {
      let mo = -1, day = 0, year = 0, ok = true;
      for (const part of w) {
        const mi = monthIndex(part);
        if (mi >= 0 && mo < 0) { mo = mi; continue; }
        if (/^\d{1,2}(st|nd|rd|th)?$/.test(part) && !day) { day = parseInt(part, 10); continue; }
        if (/^\d{4}$/.test(part) && !year) { year = +part; continue; }
        ok = false; break;
      }
      if (ok && mo >= 0) {
        const y = year || D.getFullYear();
        if (day >= 1) { const r = dayRange(y, mo, day); if (r) return r; }
        return monthRange(y, mo);
      }
    }
    m = t.match(/^(\d{4})$/);
    if (m && +m[1] >= 1990 && +m[1] <= 2100) return { a: new Date(+m[1], 0, 1).getTime(), b: new Date(+m[1] + 1, 0, 1).getTime() - 1 };
    return null;
  }
  function dateScore(ts, range) {
    if (!ts || !range) return 0;
    if (ts >= range.a && ts <= range.b) return 1;
    const outDays = (ts < range.a ? range.a - ts : ts - range.b) / DAY_MS;
    return Math.max(0, 0.85 - outDays * 0.02);
  }
  function scoreProject(p, q, range) {
    const n = nameScore(p.name, q);
    let d = 0, inRange = false, why = '';
    if (range) {
      const cts = p.created || 0, ets = p.modified;
      const cs = dateScore(cts, range), es = dateScore(ets, range);
      d = Math.max(cs, es);
      inRange = d >= 1;
      if (d > 0) why = (cts && cs >= es) ? ('created ' + fmtDate(cts)) : ('edited ' + fmtDate(ets));
    }
    return { score: Math.max(n, d), exact: n >= 0.45 || inRange, why: d > n ? why : '' };
  }
  function collabOf(p) {
    const C = FM.collab;
    if (!C || !C.ui || !C.ui.labsOn || !C.ui.labsOn()) return null;
    const s = C.session;
    if (s && s.isOwner && C.active && s.pid === p.id) return { kind: 'live', n: s.peerIds ? s.peerIds().length : 0 };
    if (p.collab && typeof p.collab === 'object') {
      const now = s && !s.isOwner && C.active && s.gpid === p.id && !s.ended && s.online !== false;
      return { kind: 'shared', host: (C.ui.cleanName && C.ui.cleanName(p.collab.hostName)) || 'the owner',
        color: (C.ui.cleanColor && C.ui.cleanColor(p.collab.hostColor)) || null, now: !!now, seen: +p.collab.seen || 0, ended: !!p.collab.ended };
    }
    if (C.ui.isSharing && C.ui.isSharing(p.id)) return awayPids.has(p.id) ? { kind: 'away' } : { kind: 'paused' };
    return null;
  }
  let awayPids = new Set();
  function readAwayPids() {
    const U = FM.collab && FM.collab.ui;
    if (!U || !U.sharedAway || !U.labsOn || !U.labsOn()) { awayPids = new Set(); return; }
    U.sharedAway().then(function (set) {
      const was = awayPids;
      awayPids = set;
      const moved = [...set].filter(function (x) { return !was.has(x); }).concat([...was].filter(function (x) { return !set.has(x); }));
      moved.forEach(function (pid) {
        const card = grid && grid.querySelector('.hm-card[data-pid="' + (window.CSS && CSS.escape ? CSS.escape(pid) : pid) + '"]');
        const th = card && card.querySelector('.hm-thumb');
        const p = th && (FM.projects.list() || []).find(function (x) { return x.id === pid; });
        if (!p) return;
        const old = th.querySelector('.hm-live'), cx = collabOf(p);
        if (old) old.remove();
        if (cx) th.appendChild(liveBadge(cx));
      });
    });
  }
  function liveBadge(cx) {
    const dim = cx.kind === 'shared' && !cx.now;
    const b = el('span', 'hm-live' + (cx.kind === 'shared' ? ' hm-shared' : '') + (cx.kind === 'paused' ? ' hm-paused' : '') + (cx.kind === 'away' ? ' hm-away' : '') + (dim ? ' hm-dim' : ''));
    if (cx.kind === 'shared' && cx.color) { const d = el('span', 'hm-live-dot'); d.style.background = cx.color; b.appendChild(d); }
    if (cx.kind === 'paused' || cx.kind === 'away') {
      b.appendChild(el('span', null, cx.kind === 'away' ? 'LIVE' : 'SHARED')); b.appendChild(el('span', 'hm-live-sep', ' · '));
      b.appendChild(el('span', 'hm-live-q', cx.kind === 'away' ? 'other tab' : 'paused'));
    }
    else b.appendChild(document.createTextNode(cx.kind === 'live' ? (cx.n ? 'LIVE · ' + cx.n : 'LIVE') : 'SHARED'));
    return b;
  }
  function sharedOf(ids) {
    const U = FM.collab && FM.collab.ui;
    const out = { ids: [], who: [], live: null };
    if (!U || !U.isSharing || !U.labsOn || !U.labsOn()) return out;
    ids.forEach(function (id) {
      if (!U.isSharing(id)) return;
      out.ids.push(id);
      const here = U.peopleIn ? U.peopleIn(id) : [];
      if (here.length) { out.live = id; here.forEach(function (n) { out.who.push(n); }); }
    });
    return out;
  }
  function namesOf(list) { return list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
  function endSharedFor(id) {
    const U = FM.collab && FM.collab.ui;
    if (U && U.endForDelete) { try { U.endForDelete(id); } catch (e) {} }
  }
  async function deleteUnreadable(p, shared) {
    const said = 'This project can’t be opened. Deleting it removes it for good.';
    let answer = await FM.ask({ title: 'Delete project', message: said, cancel: 'Save a copy', cancelValue: 'copy', ok: 'Delete', danger: true });
    if (answer === 'copy') {
      if (!FM.storage.saveUnreadableCopy(p.id)) {
        if (FM.toast) FM.toast('There was nothing left to save. That project is no longer on this device', 3200);
        render(); return;
      }
      answer = await FM.ask({ title: 'Delete project', message: said, ok: 'Delete', danger: true });
    }
    if (answer !== true) return;
    await FM.projects.remove(p.id, shared && (() => endSharedFor(p.id))); render();
  }
  const HX_MQ = '(max-width: 700px)';
  let hxNow = null;
  function hxPhone() { return !!(window.matchMedia && matchMedia(HX_MQ).matches); }
  function hxSvg(ds, cls) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
    ds.forEach(d => { const q = document.createElementNS(NS, 'path'); q.setAttribute('d', d); s.appendChild(q); });
    return s;
  }
  function hxThumb(p, parent) {
    const t = el('span', 'hx-th'); parent.appendChild(t);
    t.setAttribute('aria-hidden', 'true');
    if (FM.projects.getThumb) FM.projects.getThumb(p.id).then(url => { if (url) { const img = document.createElement('img'); img.src = url; img.alt = ''; t.appendChild(img); } }).catch(() => {});
    return t;
  }
  function hxProject(p, parent) {
    const row = el('div', 'hx-proj'); parent.appendChild(row);
    hxThumb(p, row);
    const vs = el('div', 'hx-vs'); row.appendChild(vs);
    vs.appendChild(el('div', 'hx-nm', nameSaid(p)));
    const bits = [fmtDur(p.duration)];
    if (p.layers != null) bits.push(p.layers + (p.layers === 1 ? ' layer' : ' layers'));
    if (p.modified) bits.push(ago(p.modified));
    vs.appendChild(el('div', 'hx-ln', bits.join(' · ')));
  }
  function hxItem(it, parent) {
    const row = el('div', 'hx-proj'); parent.appendChild(row);
    if (it.pid) hxThumb({ id: it.pid }, row);
    else {
      const t = el('span', 'hx-th'); row.appendChild(t); t.setAttribute('aria-hidden', 'true');
      if (it.thumb) { const img = document.createElement('img'); img.src = it.thumb; img.alt = ''; t.appendChild(img); }
    }
    const vs = el('div', 'hx-vs'); row.appendChild(vs);
    vs.appendChild(el('div', 'hx-nm', it.name));
    if (it.line) vs.appendChild(el('div', 'hx-ln', it.line));
  }
  function hxMany(ids, noun) {
    const lib = noun === 'template' ? FM.templates : noun === 'element' ? FM.elements : null;
    const find = id => (lib ? (lib.list() || []).find(x => x.id === id) : null) || (FM.projects.list() || []).find(x => x.id === id) || null;
    const first = lib ? (lib.list() || []).find(x => x.id === ids[0]) : null;
    const names = ids.map(id => nameSaid(find(id)));
    return { thumb: first ? first.thumb : null, pid: first ? null : ids[0], name: ids.length + ' ' + noun + (ids.length === 1 ? '' : 's'),
      line: names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '') };
  }
  function hxShown(b) { if (!b || !b.isConnected) return null; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; }
  function hxHang(box, from) {
    const r = hxShown(from), w = box.offsetWidth, h = box.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    if (!r) { box.style.left = Math.max(12, Math.round((vw - w) / 2)) + 'px'; box.style.top = Math.max(12, Math.round((vh - h) / 2)) + 'px'; box.classList.add('hx-mid'); return; }
    const left = Math.round(Math.min(Math.max(12, r.right - w), vw - w - 12));
    const up = r.bottom + 9 + h > vh - 12 && r.top - 9 - h >= 12;
    box.style.left = left + 'px';
    box.style.top = Math.round(up ? r.top - 9 - h : r.bottom + 9) + 'px';
    box.style.setProperty('--hx-ox', Math.round(Math.min(Math.max(18, r.left + r.width / 2 - left), w - 18)) + 'px');
    if (up) box.classList.add('hx-up');
  }
  function hxClose(answer) { if (hxNow) hxNow.end(answer); }
  function hxOpen(kind, p, opts) {
    hxClose(kind === 'delete' ? false : null);
    return new Promise(resolve => {
      const host = document.getElementById('home-screen') || document.body, phone = hxPhone(), del = kind === 'delete';
      const row = !del && !phone ? hxShown(document.querySelector('#home-screen .hm-grid > .hm-card[data-pid="' + cssId(p.id) + '"]')) : null;
      const shape = phone ? 'hx-sheet' : row ? 'hx-inrow' : 'hx-pnl';
      const scrim = el('div', 'hx-scrim hx-arrive' + (phone ? '' : ' hx-clear'));
      scrim.setAttribute('aria-hidden', 'true');
      const box = el('div', 'hx-box hx-on ' + shape + ' hx-' + kind + ' hx-arrive');
      box.setAttribute('role', del ? 'alertdialog' : 'dialog'); box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', del ? (opts.title || 'Delete project') : 'Rename project');
      if (phone) box.appendChild(el('span', 'hx-grab')).setAttribute('aria-hidden', 'true');
      if (phone && FM.sheetPull) FM.sheetPull(box, { close: () => cancelB.click() });
      let field = null;
      const cancelB = el('button', 'hx-btn hx-cancel', 'Cancel'); cancelB.type = 'button';
      if (shape === 'hx-pnl') { const t = hxSvg([], 'hx-ptr'); t.removeAttribute('viewBox'); t.setAttribute('viewBox', '0 0 12 9'); const NS = 'http://www.w3.org/2000/svg'; [['hx-pf', 'M0 9L6 0l6 9z'], ['hx-ps', 'M0 9L6 0l6 9']].forEach(a => { const q = document.createElementNS(NS, 'path'); q.setAttribute('class', a[0]); q.setAttribute('d', a[1]); t.appendChild(q); }); box.appendChild(t); }
      if (del) {
        const bd = el('div', 'hx-bd'); box.appendChild(bd);
        bd.appendChild(el('h2', 'hx-title', opts.title || 'Delete project'));
        if (opts.item) hxItem(opts.item, bd); else hxProject(p, bd);
        bd.appendChild(el('p', 'hx-msg', opts.message));
        const go = el('button', 'hx-btn hx-del'); go.type = 'button';
        go.appendChild(hxSvg(['M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7', 'M10 11v6M14 11v6'], 'hx-ic'));
        go.appendChild(document.createTextNode('Delete'));
        go.addEventListener('click', () => end(true));
        const ft = el('div', 'hx-ft'); box.appendChild(ft);
        if (phone) { ft.appendChild(go); ft.appendChild(cancelB); } else { ft.appendChild(cancelB); ft.appendChild(go); }
      } else {
        field = document.createElement('input');
        field.type = 'text'; field.className = 'hx-field'; field.value = p.name || '';
        field.setAttribute('aria-label', 'Rename project'); field.setAttribute('enterkeyhint', 'done'); field.autocomplete = 'off'; field.spellcheck = false;
        const save = el('button', 'hx-btn hx-save', 'Rename'); save.type = 'button';
        save.addEventListener('click', () => end(field.value));
        field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); end(field.value); } });
        if (phone) {
          const hd = el('div', 'hx-shd'); box.appendChild(hd);
          cancelB.classList.add('hx-txt'); hd.appendChild(cancelB);
          hd.appendChild(el('h2', 'hx-title', 'Rename project'));
          hd.appendChild(el('span', 'hx-gap'));
        }
        const line = el('div', 'hx-row'); box.appendChild(line);
        hxThumb(p, line);
        line.appendChild(field);
        if (!phone) line.appendChild(cancelB);
        line.appendChild(save);
      }
      cancelB.addEventListener('click', () => end(del ? false : null));
      scrim.addEventListener('click', () => end(del ? false : null));
      const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(del ? false : null); } };
      window.addEventListener('keydown', onKey, true);
      const vv = window.visualViewport;
      const lift = () => { if (vv) box.style.setProperty('--hx-kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px'); };
      if (phone && !del && vv) { vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); lift(); }
      let done = false;
      function end(answer) {
        if (done) return; done = true;
        if (hxNow && hxNow.box === box) hxNow = null;
        window.removeEventListener('keydown', onKey, true);
        if (phone && !del && vv) { vv.removeEventListener('resize', lift); vv.removeEventListener('scroll', lift); }
        box.classList.remove('hx-on', 'hx-arrive'); scrim.classList.remove('hx-arrive');
        box.inert = true;
        if (phone) {
          box.classList.add('hx-leave'); scrim.classList.add('hx-leave');
          let gone = false;
          const off = () => { if (gone) return; gone = true; box.remove(); scrim.remove(); };
          box.addEventListener('animationend', e => { if (e.target === box) off(); });
          setTimeout(off, 400);
        } else { box.remove(); scrim.remove(); }
        resolve(answer);
      }
      hxNow = { box: box, scrim: scrim, end: end };
      host.appendChild(scrim); host.appendChild(box);
      if (shape === 'hx-inrow') {
        box.style.left = Math.round(row.left) + 'px'; box.style.top = Math.round(row.top) + 'px';
        box.style.width = Math.round(row.width) + 'px'; box.style.height = Math.round(row.height) + 'px';
      } else if (shape === 'hx-pnl') hxHang(box, opts.from);
      if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } field.select(); }
      else { try { cancelB.focus({ preventScroll: true }); } catch (e) {} }
    });
  }
  let ckptPids = null;
  function readVersionPids() {
    const U = FM.collab && FM.collab.ui;
    if (!U || !U.versionPids || !U.labsOn || !U.labsOn()) return;
    U.versionPids().then(function (set) { ckptPids = set; });
  }
  async function leaveOk() {
    const U = FM.collab && FM.collab.ui;
    return !(U && U.confirmSwitch) || !!(await U.confirmSwitch());
  }
  function newEditor() {
    try { return (FM.editor && FM.editor.forNew) ? FM.editor.forNew() : 'full'; } catch (e) { return 'full'; }
  }
  function switchAsked() {
    const U = FM.collab && FM.collab.ui;
    return !!(U && U.switchAsk && U.switchAsk());
  }
  function lookOn() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()); }
  const ROW_PIN = '<path d="M12 17v4.5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2v.8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
  function rowPin() {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="hm-name-pin" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Pinned" focusable="false">' + ROW_PIN + '</svg>';
    return t.content.firstChild;
  }
  function rowLine(words, open) {
    const ln = el('div', 'hm-line');
    if (open) { const d = el('span', 'hm-line-dot'); d.setAttribute('aria-hidden', 'true'); ln.appendChild(d); }
    words.filter(Boolean).forEach((w, i) => {
      if (i) { const s = el('span', 'hm-line-sep', '·'); s.setAttribute('aria-hidden', 'true'); ln.appendChild(s); }
      ln.appendChild(el('span', 'hm-line-b', w));
    });
    return ln;
  }
  function lookShape(card, w, h) { if (w > 0 && h > 0) card.style.setProperty('--hm-ar', String(Math.round(w / h * 10000) / 10000)); }
  function lookPinBadge() {
    const t = document.createElement('template');
    t.innerHTML = '<span class="hm-pin hm-pin-n" role="img" aria-label="Pinned"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ROW_PIN + '</svg></span>';
    return t.content.firstChild;
  }
  function libLine(words, tag) {
    const ln = rowLine(words, false);
    if (tag) ln.insertBefore(el('span', 'hm-line-tag', tag), ln.firstChild);
    return ln;
  }
  const SIDE_MQ = '(min-width: 1100px)';
  const sideIds = { templates: null, elements: null };
  let sideKey = '';
  const cssId = (id) => (window.CSS && CSS.escape ? CSS.escape(String(id)) : String(id).replace(/["\\]/g, '\\$&'));
  function sideRoom() { return !!(window.matchMedia && matchMedia(SIDE_MQ).matches); }
  function sideList(kind) { return kind === 'templates' ? pinSort('templates', FM.templates.list() || [], t => t.id) : pinSort('elements', FM.elements.list() || [], e => e.id); }
  function sideChosenId(kind) {
    const list = sideList(kind), hit = list.find(x => x.id === sideIds[kind]);
    return hit ? hit.id : (list[0] ? list[0].id : null);
  }
  function sideChoose(kind, id, card) {
    if (!lookOn() || !root || !root.classList.contains('hm-side-on') || !sideRoom() || sideChosenId(kind) === id) return false;
    sideIds[kind] = id;
    cancelPress(card);
    if (grid) grid.querySelectorAll('.hm-card.hm-chosen').forEach(c => c.classList.remove('hm-chosen'));
    card.classList.add('hm-chosen');
    renderSide();
    return true;
  }
  const SIDE_IC = {
    go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    dup: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
    exp: '<path d="M12 14.5V3.5M7.5 8l4.5-4.5L16.5 8"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    del: '<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 11.6A2 2 0 0 0 9.3 20.5h5.4a2 2 0 0 0 2-1.9L17.5 7"/>',
  };
  function sideIcon(k) {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="hm-side-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + SIDE_IC[k] + '</svg>';
    return t.content.firstChild;
  }
  function sideBtn(cls, words, ic, act, after) {
    const b = el('button', cls);
    b.type = 'button'; b.title = words;
    if (ic && !after) b.appendChild(sideIcon(ic));
    b.appendChild(el('span', 'hm-side-w', words));
    if (ic && after) b.appendChild(sideIcon(ic));
    b.addEventListener('click', act);
    return b;
  }
  function sideMore(name, menu) {
    const b = moreBtn();
    b.classList.add('hm-side-more');
    b.setAttribute('aria-label', 'More actions for ' + name);
    b.addEventListener('click', ev => { ev.stopPropagation(); menu(b); });
    return b;
  }
  function sidePic(w, h, src, check) {
    const stage = el('div', 'hm-side-stage' + (check ? ' hm-side-ck' : ''));
    if (w > 0 && h > 0) stage.style.setProperty('--hm-ar', String(Math.round(w / h * 10000) / 10000));
    const pic = document.createElement(src ? 'img' : 'span');
    pic.className = 'hm-side-pic';
    if (src) { pic.alt = ''; if (typeof src === 'string') pic.src = src; else src.then(u => { if (u) pic.src = u; else pic.removeAttribute('src'); }).catch(() => {}); }
    stage.appendChild(pic);
    return stage;
  }
  function named(full) { const n = el('div', 'hm-name', full); n.title = full; return n; }
  function sideHead(side, status, name, sub) {
    const hd = el('div', 'hm-side-head');
    if (status) { const st = el('div', 'hm-side-st'); if (status.dot) { const d = el('span', 'hm-side-dot'); d.setAttribute('aria-hidden', 'true'); st.appendChild(d); } st.appendChild(document.createTextNode(status.words)); hd.appendChild(st); }
    const nm = el('h2', 'hm-side-name', name);
    hd.appendChild(nm);
    if (sub) hd.appendChild(el('div', 'hm-side-sub', sub));
    side.appendChild(hd);
  }
  function sideFacts(side, facts) {
    const dl = el('dl', 'hm-side-dl');
    facts.filter(f => f[1]).forEach(f => { const d = el('div'); d.appendChild(el('dt', null, f[0])); d.appendChild(el('dd', null, String(f[1]))); dl.appendChild(d); });
    side.appendChild(dl);
  }
  function sideCard(sel, make) {
    const c = grid && grid.querySelector(sel);
    return (c && c._fmSide) ? c : make();
  }
  function sideProject() {
    const list = projectsInGridOrder();
    if (!list.length) return null;
    const openId = FM.storage.openProjectId(), p = list.find(x => x.id === openId) || list[0], open = p.id === openId;
    return {
      key: ['p', p.id, p.name, p.width, p.height, p.fps, p.layers, p.duration, p.modified, open ? 1 : 0].join('|'),
      label: open ? 'Open project' : 'Last edited project',
      refresh: side => {
        const pic = side.querySelector('.hm-side-stage > img.hm-side-pic');
        if (pic) FM.projects.getThumb(p.id).then(u => { if (u && pic.isConnected && pic.getAttribute('src') !== u) pic.src = u; }).catch(() => {});
      },
      build: side => {
        const card = sideCard('.hm-card[data-pid="' + cssId(p.id) + '"]', () => projectCard(p)), S = card._fmSide;
        side.appendChild(sidePic(p.width, p.height, FM.projects.getThumb(p.id), false));
        sideHead(side, open ? { dot: true, words: 'Open in the editor' } : null, nameSaid(p));
        sideFacts(side, [['Aspect', aspectLabel(p.width, p.height)], ['Resolution', p.width && p.height ? p.width + ' × ' + p.height : ''], ['Frame rate', p.fps ? p.fps + ' fps' : ''],
          ['Layers', p.layers != null ? String(p.layers) : ''], ['Length', fmtDur(p.duration)], ['Edited', ago(p.modified)]]);
        const acts = el('div', 'hm-side-acts'), has = S ? S.items().filter(Boolean).map(x => x.label) : [];
        const run = w => () => { const it = S && S.items().find(x => x && x.label === w); if (it && it.action) it.action(); };
        if (S) acts.appendChild(sideBtn('hm-side-go', 'Continue editing', 'go', () => S.go(), true));
        if (has.indexOf('Duplicate') >= 0) acts.appendChild(sideBtn('hm-side-b', 'Duplicate', 'dup', run('Duplicate')));
        if (has.indexOf('Export video…') >= 0) acts.appendChild(sideBtn('hm-side-b', 'Export', 'exp', run('Export video…')));
        if (S) acts.appendChild(sideMore(nameSaid(p), S.menu));
        side.appendChild(acts);
      },
    };
  }
  function sideItem(kind) {
    const id = sideChosenId(kind), x = id && sideList(kind).find(y => y.id === id);
    if (!x) return null;
    const tpl = kind === 'templates', n = x.count || 0;
    return {
      key: [kind, x.id, x.name, x.width, x.height, x.duration, n, x.thumb ? x.thumb.length : 0].join('|'),
      label: tpl ? 'Chosen template' : 'Chosen element',
      build: side => {
        const card = sideCard('.hm-card[data-pid="' + cssId(x.id) + '"]', () => (tpl ? templateCard(x) : elementCard(x))), S = card._fmSide;
        side.appendChild(sidePic(tpl ? x.width : 1, tpl ? x.height : 1, x.thumb || null, !tpl));
        sideHead(side, { words: tpl ? 'Template' : 'Element' }, nameSaid(x, tpl ? 'Template' : 'Element'));
        sideFacts(side, tpl ? [['Aspect', aspectLabel(x.width, x.height)], ['Size', x.width && x.height ? x.width + ' × ' + x.height : ''], ['Length', fmtDur(x.duration)]]
          : [['Layers', String(n)], ['Size', x.width && x.height ? x.width + ' × ' + x.height : ''], ['Length', x.duration ? fmtDur(x.duration) : '']]);
        const acts = el('div', 'hm-side-acts');
        if (S && tpl) { acts.appendChild(sideBtn('hm-side-go', 'New project from template', 'go', () => S.go(), true)); acts.appendChild(sideBtn('hm-side-b', 'Edit template', 'edit', () => S.edit())); }
        if (S && !tpl) { acts.appendChild(sideBtn('hm-side-go', 'Edit element', 'go', () => S.go(), true)); acts.appendChild(sideBtn('hm-side-b', 'Add to the open project', 'add', () => S.use())); }
        if (S) acts.appendChild(sideMore(nameSaid(x, tpl ? 'Template' : 'Element'), S.menu));
        side.appendChild(acts);
      },
    };
  }
  function sideSelection() {
    const K = selKind(), ids = [...selected], all = K.noun === 'project' ? (FM.projects.list() || []) : sideList(tab);
    const picked = ids.map(id => all.find(x => x.id === id) || (FM.projects.list() || []).find(x => x.id === id)).filter(Boolean);
    const n = ids.length, noun = K.noun + (n === 1 ? '' : 's');
    return {
      key: ['sel', tab, ids.join(',')].join('|'),
      label: 'Selection',
      build: side => {
        const stage = el('div', 'hm-side-stage');
        if (picked.length) {
          const fan = el('div', 'hm-side-fan');
          picked.slice(0, 2).forEach(x => {
            const one = sidePic(x.width || 1, x.height || 1, K.noun === 'project' ? FM.projects.getThumb(x.id) : (x.thumb || null), false).firstChild;
            if (x.width > 0 && x.height > 0) one.style.setProperty('--hm-ar', String(Math.round(x.width / x.height * 10000) / 10000));
            fan.appendChild(one);
          });
          stage.appendChild(fan);
        }
        side.appendChild(stage);
        const len = picked.reduce((s, x) => s + (x.duration || 0), 0), lay = picked.reduce((s, x) => s + (x.layers || x.count || 0), 0);
        const names = picked.slice(0, 3).map(x => nameSaid(x)).join(', ') + (picked.length > 3 ? ' and ' + (picked.length - 3) + ' more' : '');
        sideHead(side, { words: 'Selected' }, n + ' ' + noun, n ? [names, K.noun === 'project' ? fmtDur(len) : '', lay ? lay + (lay === 1 ? ' layer' : ' layers') : ''].filter(Boolean).join(' · ') : '');
        const acts = el('div', 'hm-side-acts');
        const fwd = sel => () => { const b = document.querySelector('#hm-selbar ' + sel); if (b && !b.disabled) b.click(); };
        if (K.canDuplicate) { const d = sideBtn('hm-side-b hm-side-wide', 'Duplicate', 'dup', fwd('.hm-selbtn:not(.danger):not(.hm-selall):not(.hm-selcancel)')); d.disabled = !n; acts.appendChild(d); }
        const x = sideBtn('hm-side-b hm-side-wide danger', 'Delete', 'del', fwd('.hm-selbtn.danger')); x.disabled = !n; acts.appendChild(x);
        side.appendChild(acts);
      },
    };
  }
  function renderSide() {
    if (!root) return;
    let side = document.getElementById('hm-side');
    const what = (lookOn() && tab !== 'tutorials' && sideRoom()) ? (selectMode ? sideSelection() : tab === 'projects' ? sideProject() : sideItem(tab)) : null;
    if (!what) {
      if (side) side.remove();
      if (root.classList.contains('hm-side-on')) root.classList.remove('hm-side-on');
      sideKey = '';
      return;
    }
    root.classList.add('hm-side-on');
    if (side && side.parentNode === root && sideKey === what.key) { if (what.refresh) what.refresh(side); return; }
    if (!side) { side = el('aside', 'hm-side'); side.id = 'hm-side'; }
    if (side.parentNode !== root) root.insertBefore(side, root.querySelector('.hm-scroll'));
    sideKey = what.key;
    side.textContent = '';
    side.setAttribute('aria-label', what.label);
    what.build(side);
  }

  function projectCard(p, subOverride) {
    const isOpen = p.id === FM.storage.openProjectId();
    const card = el('div', 'hm-card' + (isOpen ? ' hm-open' : '') + (selectMode && selected.has(p.id) ? ' hm-sel' : ''));
    card.setAttribute('role', 'button'); card.tabIndex = 0; card.dataset.pid = p.id;
    card.setAttribute('aria-label', nameSaid(p) + ', open project');
    const th = el('div', 'hm-thumb');
    const ph = drawnMark('span', 'hm-thumb-empty', 'play'); th.appendChild(ph);
    FM.projects.getThumb(p.id).then(url => { if (url) { const img = document.createElement('img'); img.src = url; img.alt = ''; img.addEventListener('load', () => { if (ph.parentNode) ph.remove(); }); th.insertBefore(img, ph); } });
    th.appendChild(el('span', 'hm-dur', fmtDur(p.duration)));
    if (isOpen) th.appendChild(el('span', 'hm-open-badge', 'OPEN'));
    if (isPinned('projects', p.id)) { th.appendChild(pinBadge()); card.classList.add('is-pinned'); }
    const cx = collabOf(p);
    if (cx) th.appendChild(liveBadge(cx));
    const name = named(nameSaid(p));
    const meta = el('div', 'hm-meta');
    const mi = txt => { if (txt) meta.appendChild(el('span', 'hm-mi', txt)); };
    mi(aspectLabel(p.width, p.height));
    mi(resLabel(p.width, p.height));
    mi(p.fps ? p.fps + 'fps' : '');
    mi(p.layers != null ? p.layers + (p.layers === 1 ? ' layer' : ' layers') : '');
    const sub = el('div', 'hm-sub', subOverride || (cx && cx.kind === 'shared'
      ? 'Shared by ' + cx.host + (cx.ended ? ' · ended' : cx.now ? ' · live now' : ' · not connected')
      : 'edited ' + ago(p.modified)));
    let rowLn = null;
    if (lookOn()) {
      card.classList.add('hm-row');
      if (p.width > 0 && p.height > 0) card.style.setProperty('--hm-ar', String(Math.round(p.width / p.height * 10000) / 10000));
      const nameT = el('span', 'hm-name-t', name.textContent);
      name.textContent = ''; name.appendChild(nameT);
      if (isPinned('projects', p.id)) name.appendChild(rowPin());
      const since = subOverride || (cx && cx.kind === 'shared' ? sub.textContent : ago(p.modified));
      rowLn = isOpen ? rowLine(['Open', fmtDur(p.duration), subOverride], true) : rowLine([fmtDur(p.duration), since], false);
    }
    const more = moreBtn();
    more.setAttribute('aria-label', 'Project actions');
    let menuFrom = null;
    const menu = (btn) => {
      menuFrom = btn;
      const r = btn.getBoundingClientRect();
      FM.contextMenu.show(Math.min(r.left, window.innerWidth - 210), r.bottom + 4, items(), { right: r.right, above: r.top, from: r, opener: btn });
    };
    const items = () => [
        { label: 'Open', action: () => openProject(p.id) },
        pinMenuItem('projects', p.id),
        { label: 'Rename…', action: async () => { const n = await (lookOn() ? hxOpen('rename', p, { from: menuFrom }) : FM.ask({ title: 'Rename project', input: { value: p.name || '' }, ok: 'Rename' })); if (n && n.trim()) { await FM.projects.rename(p.id, n.trim()); render(); revealCard(p.id); } } },
        ...(cx && cx.kind === 'shared' ? [
          ...((FM.collab && FM.collab.watchOnly && FM.collab.watchOnly(p.id)) ? [] : [{ label: 'Keep as my own copy', action: async () => {
            if (!await FM.ask({ title: 'Keep this as your own project?', message: 'It stops being a copy of ' + cx.host + '’s project and becomes yours. Their changes stop arriving.', ok: 'Keep as mine' })) return;
            const s = FM.collab.session;
            if (s && !s.isOwner && s.gpid === p.id) { await FM.collab.leave({ keep: true }); }
            else {
              try { FM.projects.patchCollab(p.id, { ended: 'left' }); } catch (e) {}
              const nid = await FM.projects.detachLinked(p.id);
              if (!nid && FM.toast) FM.toast('Could not make it your own. The device may be full');
            }
            render();
          } }]),
          { label: 'Leave & delete', danger: true, action: async () => {
            if (!await FM.ask({ title: 'Leave and delete this copy?', message: 'Your copy of ' + cx.host + '’s project is removed from this device. Their project is not touched.', ok: 'Leave & delete', danger: true })) return;
            const s = FM.collab.session;
            if (s && !s.isOwner && s.gpid === p.id) await FM.collab.leave({ keep: false });
            else await FM.projects.remove(p.id);
            render();
          } }
        ] : [
          { label: 'Duplicate', action: async () => {
            if (FM.toast) FM.toast('Duplicating…', 1200);
            const had = new Set(FM.projects.list().map(x => x.id));
            const ok = await FM.projects.duplicate(p.id);
            render();
            if (!ok) {
              const full = FM.projects.lastDuplicateWhy && FM.projects.lastDuplicateWhy() === 'space';
              if (FM.toast) FM.toast(full ? 'Could not make the copy. Storage is full' : 'Could not make the copy');
              return;
            }
            const made = FM.projects.list().find(x => !had.has(x.id));
            if (made) revealCard(made.id);
          } },
          ...((FM.collab && FM.collab.ui && FM.collab.ui.labsOn && FM.collab.ui.labsOn() && FM.collab.ui.share)
            ? [(FM.collab.ui.isSharing && FM.collab.ui.isSharing(p.id))
              ? { label: 'Stop sharing', danger: true, action: async () => {
                if (await FM.collab.ui.stopSharing(p.id)) render();
              } }
              : { label: 'Share live…', action: async () => {
                const ok = await openProject(p.id);
                if (!ok) { if (ok === false && FM.toast) FM.toast('Busy opening a project. Try again'); return; }
                if (lookOn() && FM.collab.ui.shareHome) { setTimeout(() => { try { FM.collab.ui.shareHome(); } catch (e) {} }, 260); return; }
                setTimeout(() => { try { (FM.collab.ui.openPeople || FM.collab.ui.share)(); } catch (e) {} }, 260);
              } }] : [])
        ]),
        ...((FM.collab && FM.collab.ui && FM.collab.ui.labsOn && FM.collab.ui.labsOn() && FM.collab.ui.versions && !p.collab && ckptPids && ckptPids.has(p.id))
          ? [{ label: 'Earlier versions…', action: () => { FM.collab.ui.versions(p.id, nameSaid(p)); } }] : []),
        ...(function () {
          const src = p.fromTemplate && (FM.templates.list() || []).find(t => t.id === p.fromTemplate);
          if (!src) return [];
          return [{ label: 'Update template “' + src.name + '”', action: async () => {
            if (!await FM.ask({ title: 'Update template', message: 'Replace the “' + src.name + '” template with this project as it is now?', ok: 'Update' })) return;
            if (FM.toast) FM.toast('Updating template…', 1200);
            const ok = await FM.templates.updateFrom(src.id, p.id);
            if (FM.toast) FM.toast(ok ? 'Updated “' + src.name + '”' : 'Could not update the template');
            render();
          } }];
        })(),
        ...(cx && cx.kind === 'shared' ? [] : [
        { label: 'Save as template…', action: async () => {
          const n = await FM.ask({ title: 'Save as template', message: 'Template name', input: { value: p.name || 'My template' }, ok: 'Save' }); if (!n || !n.trim()) return;
          const ok = await FM.templates.save(n.trim(), p.id);
          if (FM.toast) FM.toast(ok ? 'Template saved' : 'Could not save template');
        } },
        { label: 'Save as element…', action: async () => {
          const n = await FM.ask({ title: 'Save as element', message: 'Element name', input: { value: p.name || 'My element' }, ok: 'Save' }); if (!n || !n.trim()) return;
          const ok = await FM.elements.saveFromProject(p.id, n.trim());
          if (FM.toast) FM.toast(ok ? 'Element saved' : 'Could not save element');
          render();
        } }]),
        { label: 'Select…', action: () => { enterSelect(p.id); } },
        { label: 'Export video…', action: async () => {
          const ok = await openProject(p.id);
          if (!ok) { if (ok === false && FM.toast) FM.toast('Busy opening a project. Try again'); return; }
          setTimeout(() => { if (FM.showExportDialog) FM.showExportDialog(); }, 260);
        } },
        { label: 'Save project file…', action: async () => {
          if (p.id !== FM.storage.openProjectId()) {
            if (!(await FM.storage.exportProjectFile(p.id)) && FM.toast) FM.toast('That project is no longer on this device', 3200);
            return;
          }
          const ok = await openProject(p.id, true);
          if (!ok) { if (ok === false && FM.toast) FM.toast('Busy opening a project. Try again'); return; }
          await FM.storage.exportFile();
        } },
        ...(cx && cx.kind === 'shared' ? [] : [
        { sep: true },
        { label: 'Delete…', danger: true, action: async () => {
          const sh = sharedOf([p.id]), who = sh.who, shared = sh.ids.length > 0;
          if (FM.projects.isUnreadable && FM.projects.isUnreadable(p.id)) { await deleteUnreadable(p, shared); return; }
          const message = who.length ? namesOf(who) + (who.length === 1 ? ' is' : ' are') + ' working in this now. Deleting ends it for everyone. This cannot be undone.'
            : shared ? 'Delete "' + nameSaid(p) + '"? It is shared, so deleting it stops sharing, and the link and short code stop working. This cannot be undone.'
            : 'Delete "' + nameSaid(p) + '"? This cannot be undone.';
          if (!await (lookOn() ? hxOpen('delete', p, { message: message, from: menuFrom }) : FM.ask({ title: 'Delete project', message: message, ok: 'Delete', danger: true }))) return;
          await FM.projects.remove(p.id, shared && (() => endSharedFor(p.id))); render();
        } }]),
      ];
    more.addEventListener('click', (ev) => { ev.stopPropagation(); menu(more); });
    if (lookOn()) card._fmSide = { go: () => openProject(p.id, false, card.isConnected ? card : undefined), menu: menu, items: items };
    const body = el('div', 'hm-body');
    body.appendChild(name); body.appendChild(meta); body.appendChild(sub);
    if (rowLn) body.appendChild(rowLn);
    card.appendChild(th); card.appendChild(body);
    if (!selectMode) card.appendChild(more);
    if (isOpen) FM.glintRing(card, 'hm-glint');
    selectify(card, th, p.id, () => openProject(p.id, false, card));
    keyActivate(card);
    return card;
  }
  function revealCard(id) {
    const sc = root && root.querySelector('.hm-scroll');
    const find = () => id && grid && grid.querySelector('.hm-card[data-pid="' + id + '"]');
    const c = find();
    if (!sc || !c) return false;
    const flash = () => {
      const k = find(); if (!k) return;
      k.classList.remove('hm-found'); void k.offsetWidth; k.classList.add('hm-found');
      setTimeout(() => k.classList.remove('hm-found'), 1700);
    };
    const r = c.getBoundingClientRect(), s = sc.getBoundingClientRect();
    if (r.top >= s.top + 8 && r.bottom <= s.bottom - 8) { flash(); return true; }
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    const to = Math.max(0, Math.min(max, sc.scrollTop + (r.top - s.top) - (sc.clientHeight - r.height) / 2));
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { sc.scrollTo({ top: to, behavior: reduced ? 'auto' : 'smooth' }); } catch (e) { sc.scrollTop = to; }
    const t0 = performance.now(); let last = -1, still = 0;
    const settle = () => {
      const y = sc.scrollTop;
      still = Math.abs(y - last) < 0.5 ? still + 1 : 0; last = y;
      if (Math.abs(y - to) < 2 || still >= 6 || performance.now() - t0 > 1600) flash(); else requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
    return true;
  }
  let paint = null;
  function cardEls() { return grid ? [].slice.call(grid.querySelectorAll('.hm-card[data-pid]')) : []; }
  function paintClasses() {
    cardEls().forEach(el => {
      const on = selected.has(el.dataset.pid);
      el.classList.toggle('hm-sel', on);
      const chk = el.querySelector('.hm-check');
      if (chk) { chk.classList.toggle('on', on); chk.textContent = on ? '✓' : ''; }
    });
  }
  function beginPaint(id, y) {
    const ids = cardEls().map(el => el.dataset.pid);
    const anchor = ids.indexOf(id);
    if (anchor < 0) return;
    paint = { ids: ids, anchor: anchor, pre: new Set(selected), last: anchor, moved: false, y: y, raf: 0 };
    paint.onUp = function () { endPaint(); };
    window.addEventListener('pointerup', paint.onUp);
    window.addEventListener('pointercancel', paint.onUp);
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  }
  function paintTo(clientY) {
    if (!paint) return;
    const els = cardEls();
    let idx = paint.last;
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) { idx = i; break; }
      if (i === 0 && clientY < r.top) idx = 0;
      if (i === els.length - 1 && clientY > r.bottom) idx = els.length - 1;
    }
    paint.last = idx;
    const lo = Math.min(paint.anchor, idx), hi = Math.max(paint.anchor, idx);
    selected.clear();
    paint.pre.forEach(v => selected.add(v));
    for (let i = lo; i <= hi; i++) selected.add(paint.ids[i]);
    paintClasses();
    renderSelBar();
  }
  function paintAutoScroll() {
    if (!paint) return;
    const sc = root && root.querySelector('.hm-scroll');
    if (sc) {
      const r = sc.getBoundingClientRect(), EDGE = 56;
      let d = 0;
      if (paint.y < r.top + EDGE) d = -(EDGE - (paint.y - r.top));
      else if (paint.y > r.bottom - EDGE) d = EDGE - (r.bottom - paint.y);
      if (d) { sc.scrollTop += d * 0.35; paintTo(paint.y); }
    }
    paint.raf = requestAnimationFrame(paintAutoScroll);
  }
  function endPaint() {
    if (!paint) return;
    if (paint.raf) cancelAnimationFrame(paint.raf);
    if (paint.onUp) { window.removeEventListener('pointerup', paint.onUp); window.removeEventListener('pointercancel', paint.onUp); }
    const did = paint.moved;
    paint = null;
    setTimeout(function () { cardEls().forEach(function (el) { el._paintedAway = false; }); }, 0);
    renderSelBar();
    return did;
  }

  function toggleSel(id) {
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    const card = grid && grid.querySelector('.hm-card[data-pid="' + id + '"]');
    if (card) {
      const on = selected.has(id);
      card.classList.toggle('hm-sel', on);
      const chk = card.querySelector('.hm-check');
      if (chk) { chk.classList.toggle('on', on); chk.textContent = on ? '✓' : ''; }
    }
    renderSelBar();
  }
  function enterSelect(preId) {
    selectMode = true; selected.clear(); if (preId) selected.add(preId);
    render();
    const cancel = [].slice.call(document.querySelectorAll('#hm-selhead .hm-selcancel, #hm-selbar .hm-selcancel')).filter(b => b.getClientRects().length)[0];
    if (cancel) cancel.focus({ preventScroll: true });
  }
  function dupPlan(ids) {
    const draftIds = new Set((FM.projects.list() || []).filter(x => x.elementDraft || x.templateDraft).map(x => x.id));
    const doable = ids.filter(id => !draftIds.has(id));
    return { doable: doable, drafts: ids.length - doable.length };
  }
  FM._dupPlan = dupPlan;
  function exitSelect() { selectMode = false; selected.clear(); const b = document.getElementById('hm-selbar'); if (b) b.remove(); render(); }
  function selKind() {
    if (tab === 'tutorials') return null;
    if (tab === 'templates') return { noun: 'template', store: FM.templates, canDuplicate: true };
    if (tab === 'elements') return { noun: 'element', store: FM.elements, canDuplicate: true };
    return { noun: 'project', store: FM.projects, canDuplicate: true };
  }
  function emptyState(mark, title, line) {
    const box = el('div', 'hm-empty');
    box.appendChild(drawnMark('div', 'hm-empty-mark', mark));
    box.appendChild(el('div', 'hm-empty-title', title));
    if (line) {
      const p = document.createElement('p');
      p.textContent = line;
      box.appendChild(p);
    }
    return box;
  }
  function arrowSoon(api) {
    api = api || FM.homeArrow;
    if (!api || !root) return;
    if (api.hold) api.hold();
    const draw = () => {
      let done = false;
      const go = () => { if (done) return; done = true; if (root && !root.classList.contains('hidden') && tab === 'projects') api.draw(); };
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(go, 150);
    };
    if (!root.classList.contains('hm-preintro')) { draw(); return; }
    const mo = new MutationObserver(() => { if (!root.classList.contains('hm-preintro')) { mo.disconnect(); setTimeout(draw, 260); } });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  function firstRunOn() { return lookOn() && !!FM.homeRunway; }
  function firstRun() {
    const box = el('div', 'hm-first' + (!FM.homeRunway.enter || FM.homeRunway.enter() ? ' hm-first-in' : ''));
    box.appendChild(el('h2', 'hm-first-title', 'Let’s get started'));
    const card = el('button', 'hm-first-card');
    card.type = 'button';
    card.appendChild(el('span', 'hm-first-nt', '1'));
    const tx = el('span', 'hm-first-tx'), tt = el('span', 'hm-first-tt', 'Make your first video'), g = el('span', 'hm-first-g');
    const sep = el('span', 'hm-first-sep', '·'), of = el('span', 'hm-first-of', '1 of 5');
    sep.setAttribute('aria-hidden', 'true');
    g.append(el('span', 'hm-first-kind', 'Tutorial'), sep, of);
    tx.append(tt, g);
    card.appendChild(tx);
    const NS = 'http://www.w3.org/2000/svg', cv = document.createElementNS(NS, 'svg'), cp = document.createElementNS(NS, 'path');
    [['class', 'hm-first-cv'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false']].forEach(a => cv.setAttribute(a[0], a[1]));
    cp.setAttribute('d', 'M9.5 6l6 6-6 6');
    cv.appendChild(cp);
    card.appendChild(cv);
    card.addEventListener('click', () => { if (FM.tutorials && FM.tutorials.startFirst) FM.tutorials.startFirst().catch(() => {}); });
    box.appendChild(card);
    const or = el('button', 'hm-first-or', 'or get straight into it');
    or.type = 'button';
    or.addEventListener('click', () => { const plus = document.getElementById('hm-new'); if (plus) plus.click(); });
    box.appendChild(or);
    if (FM.tutorials && FM.tutorials.list) FM.tutorials.list().then(all => {
      const items = all.filter(e => (e.mode || 'full') === 'full'), f = items[0];
      if (!f || !box.isConnected) return;
      tt.textContent = f.title;
      of.textContent = '1 of ' + items.filter(e => e.group === f.group).length;
    }).catch(() => {});
    return box;
  }
  const SEL_DUP = '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M14.25 11.6v5.3M11.6 14.25h5.3"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>';
  const SEL_DEL = '<path d="M4.5 7h15M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7"/><path d="m6.5 7 .8 11.6a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7"/><path d="M10.2 11v5.5M13.8 11v5.5"/>';
  function selIcon(d) {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="hm-selbtn-ic" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
    return t.content.firstChild;
  }
  function renderSelBar() {
    renderSide();
    let bar = document.getElementById('hm-selbar');
    if (!selectMode) { if (bar) bar.remove(); const h = document.getElementById('hm-selhead'); if (h) h.remove(); return; }
    if (!bar) { bar = el('div', 'hm-selbar'); bar.id = 'hm-selbar'; root.appendChild(bar); }
    bar.innerHTML = '';
    const K = selKind();
    const n = selected.size;
    const count = el('span', 'hm-selcount', n + ' selected');
    const allOn = shownIds.length > 0 && shownIds.every(id => selected.has(id)), allWord = allOn ? 'Deselect all' : 'Select all';
    const all = el('button', 'hm-selbtn hm-selall', allWord);
    const selectAll = () => { if (allOn) selected.clear(); else shownIds.forEach(id => selected.add(id)); renderSelBar(); render(); };
    all.addEventListener('click', selectAll);
    const dup = el('button', 'hm-selbtn', 'Duplicate');
    dup.disabled = !n;
    dup.addEventListener('click', async () => {
      if (!n) return;
      const ids = [...selected];
      const plan = dupPlan(ids), doable = plan.doable, drafts = plan.drafts;
      const noun = K.noun === 'template' ? 'a template' : 'an element';
      if (!doable.length) {
        if (FM.toast) FM.toast(drafts === 1 ? 'That is a draft, not ' + noun + '. Open it and save it first, then it can be duplicated'
                                            : 'Those are drafts, not ' + noun.replace(/^an? /, '') + 's. Open one and save it first, then it can be duplicated');
        return;
      }
      if (FM.toast) FM.toast('Duplicating ' + doable.length + '…');
      let done = 0;
      for (const id of doable) { try { if (await K.store.duplicate(id) !== false) done++; } catch (e) {} }
      if (FM.toast) {
        const skipped = drafts ? ' · ' + drafts + ' draft' + (drafts === 1 ? '' : 's') + ' skipped' : '';
        FM.toast(done === doable.length ? 'Duplicated ' + done + skipped
                                        : done + ' of ' + doable.length + ' duplicated. The rest could not be copied' + skipped);
      }
      exitSelect();
    });
    const del = el('button', 'hm-selbtn danger', 'Delete');
    del.disabled = !n;
    del.addEventListener('click', async () => {
      if (!n) return; let ids = [...selected];
      const sh = K.noun === 'project' ? sharedOf(ids) : { ids: [], who: [], live: null };
      const liveName = sh.live ? nameSaid((FM.projects.list() || []).find(x => x.id === sh.live)) : '';
      const onlyName = sh.ids.length === 1 ? nameSaid((FM.projects.list() || []).find(x => x.id === sh.ids[0])) : '';
      const shareNote = sh.who.length ? ' ' + namesOf(sh.who) + (sh.who.length === 1 ? ' is' : ' are') + ' working in “' + liveName + '” now. Deleting ends it for everyone.'
        : sh.ids.length ? ' ' + (sh.ids.length === 1 ? '“' + onlyName + '” is shared' : sh.ids.length + ' of them are shared') + ', so deleting stops sharing, and the link and short code stop working.'
        : '';
      const bt = 'Delete ' + ids.length + ' ' + K.noun + (ids.length === 1 ? '' : 's'), bq = bt + '?' + shareNote + ' This cannot be undone.';
      if (!await (lookOn() ? hxOpen('delete', null, { title: bt, message: bq, from: del, item: hxMany(ids, K.noun) }) : FM.ask({ title: bt, message: bq, ok: 'Delete', danger: true }))) return;
      if (FM.toast) FM.toast('Deleting ' + ids.length + '…');
      if (K.noun === 'project') {
        const cur = FM.storage.openProjectId();
        ids = ids.sort((a, b) => (a === cur ? 1 : 0) - (b === cur ? 1 : 0));
      }
      const draftIds = new Set((FM.projects.list() || []).filter(x => x.elementDraft || x.templateDraft).map(x => x.id));
      for (const id of ids) {
        if (draftIds.has(id)) await FM.projects.discardDraftAnyway(id);
        else await K.store.remove(id, sh.ids.indexOf(id) >= 0 && (() => endSharedFor(id)));
      }
      exitSelect();
    });
    const cancel = el('button', 'hm-selbtn hm-selcancel', 'Cancel');
    cancel.addEventListener('click', exitSelect);
    bar.appendChild(count); bar.appendChild(el('span', 'hm-selspacer')); bar.appendChild(all);
    if (K.canDuplicate) bar.appendChild(dup);
    bar.appendChild(del); bar.appendChild(cancel); bar.appendChild(el('span', 'hm-selbreak'));
    const head0 = document.getElementById('hm-selhead'), top = lookOn() && root.querySelector('.hm-top');
    if (!top) { if (head0) head0.remove(); return; }
    const head = head0 || el('div', 'hm-selhead');
    if (!head0) { head.id = 'hm-selhead'; head.setAttribute('role', 'toolbar'); head.setAttribute('aria-label', 'Selection'); top.appendChild(head); }
    head.innerHTML = '';
    const hc = el('button', 'hm-selbtn hm-selcancel', 'Cancel');
    hc.addEventListener('click', exitSelect);
    const ha = el('button', 'hm-selbtn hm-selall', allWord);
    ha.addEventListener('click', selectAll);
    head.appendChild(hc); head.appendChild(el('span', 'hm-selcount', n + ' selected')); head.appendChild(ha);
    [[dup, SEL_DUP], [del, SEL_DEL]].forEach(x => { const w = x[0].textContent; x[0].textContent = ''; x[0].appendChild(selIcon(x[1])); x[0].appendChild(el('span', 'hm-selbtn-t', w)); });
  }
  function selectify(card, th, id, defaultAction) {
    card.dataset.pid = id;
    if (selectMode) {
      if (selected.has(id)) card.classList.add('hm-sel');
      th.appendChild(el('span', 'hm-check' + (selected.has(id) ? ' on' : ''), selected.has(id) ? '✓' : ''));
    }
    card.addEventListener('click', () => {
      if (card._paintedAway) { card._paintedAway = false; cancelPress(card); return; }
      if (card._tapHandled) { card._tapHandled = false; return; }
      if (selectMode) { cancelPress(card); toggleSel(id); } else defaultAction();
    });
    let holdTimer = null, downY = 0, downX = 0;
    card.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (ev.target.closest && ev.target.closest('.hm-card-more')) return;
      downX = ev.clientX; downY = ev.clientY;
      if (selectMode && ev.pointerType === 'mouse') { beginPaint(id, ev.clientY); return; }
      if (!selectMode) setPress(card);
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (!card.isConnected) return;
        if (!selectMode) {
          cancelPress(card);
          const sc = root && root.querySelector('.hm-scroll');
          const top0 = card.getBoundingClientRect().top;
          selectMode = true; selected.clear(); selected.add(id);
          document.body.classList.add('hm-selecting');
          render();
          const now = grid && grid.querySelector('.hm-card[data-pid="' + id + '"]');
          if (sc && now) { const d = now.getBoundingClientRect().top - top0; if (Math.abs(d) >= 1) sc.scrollTop += d; }
        }
        selected.add(id);
        beginPaint(id, downY);
        if (paint) {
          paint.moved = true;
          paint.y = downY;
          const live = grid && grid.querySelector('.hm-card[data-pid="' + id + '"]');
          if (live) live._paintedAway = true;
          card._paintedAway = true;
          paint.raf = requestAnimationFrame(paintAutoScroll);
          paintClasses(); renderSelBar();
        }
      }, 380);
    });
    card.addEventListener('pointermove', (ev) => {
      if (holdTimer && Math.hypot(ev.clientX - downX, ev.clientY - downY) > 10) { clearTimeout(holdTimer); holdTimer = null; }
      if (pressEl === card && Math.hypot(ev.clientX - downX, ev.clientY - downY) > 10) cancelPress(card);
      if (!paint) return;
      if (!paint.moved && Math.hypot(ev.clientX - downX, ev.clientY - downY) < 8) return;
      if (!paint.moved) { paint.moved = true; card._paintedAway = true; paint.raf = requestAnimationFrame(paintAutoScroll); }
      ev.preventDefault();
      paint.y = ev.clientY;
      paintTo(ev.clientY);
    });
    const finish = () => { clearTimeout(holdTimer); holdTimer = null; return endPaint(); };
    card.addEventListener('pointerup', (ev) => {
      const dragged = finish();
      releasePress(card);
      if (selectMode && !dragged && !card._paintedAway) {
        card._tapHandled = true;
        setTimeout(function () { card._tapHandled = false; }, 0);
        cancelPress(card);
        toggleSel(id);
      }
    });
    card.addEventListener('pointercancel', () => { finish(); cancelPress(card); });
    card.addEventListener('dragstart', (ev) => { ev.preventDefault(); });
    card.addEventListener('touchmove', (ev) => { if (paint && paint.moved && ev.cancelable) ev.preventDefault(); }, { passive: false });
    return !selectMode;
  }
  function templateFileMessage(result, noun) {
    const N = noun === 'Element' ? 'Element' : 'Template';
    if (!result) return { text: 'Could not save that ' + N.toLowerCase() + ' file' };
    const missing = result.omitted || [], fonts = result.omittedFonts || [];
    const fontNote = fonts.length ? 'WITHOUT ' + FM.storage.omittedFontSummary(fonts) + '. Text may use a fallback on another device.' : '';
    if (missing.length) {
      const absent = missing.filter(m => m.missing);
      const names = absent.concat(missing.filter(m => !m.missing)).slice(0, 2).map(m =>
        m.missing ? m.layer + ' (not stored)' : m.file + ' (' + m.mb + ' MB, too big)').join(', ');
      return { text: N + ' file saved WITHOUT ' + missing.length +
        (missing.length === 1 ? ' media file: ' : ' media files: ') + names +
        (missing.length > 2 ? ' and more' : '') + '. ' +
        (absent.length ? 'Re-import or replace missing source media. ' : '') +
        (missing.length > absent.length ? 'Use a smaller clip for files that are too big.' : '') + (fontNote ? ' Also ' + fontNote : ''), ms: 12000 };
    }
    return fonts.length ? { text: N + ' file saved ' + fontNote, ms: 12000 } : { text: N + ' file saved. Send it to anyone' };
  }

  function templateCard(t) {
    const card = el('div', 'hm-card');
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    const look = lookOn();
    const th = el('div', 'hm-thumb');
    if (t.thumb) { const img = document.createElement('img'); img.src = t.thumb; img.alt = ''; th.appendChild(img); }
    else th.appendChild(drawnMark('span', 'hm-thumb-empty', 'template'));
    th.appendChild(el('span', 'hm-dur', fmtDur(t.duration)));
    if (isPinned('templates', t.id)) { th.appendChild(look ? lookPinBadge() : pinBadge()); card.classList.add('is-pinned'); }
    card.appendChild(th);
    const body = el('div', 'hm-body');
    body.appendChild(named(t.name || 'Template'));
    body.appendChild(el('div', 'hm-meta', aspectLabel(t.width, t.height)));
    if (look) { card.classList.add('hm-poster'); lookShape(card, t.width, t.height); body.appendChild(libLine([aspectLabel(t.width, t.height), fmtDur(t.duration)])); }
    card.appendChild(body);
    const more = moreBtn();
    const menu = (btn) => {
      const r = btn.getBoundingClientRect();
      FM.contextMenu.show(Math.min(r.left, window.innerWidth - 210), r.bottom + 4, [
        { label: 'New project from template', action: use },
        { label: 'Duplicate template', action: async () => { if (FM.toast) FM.toast('Duplicating…', 1200); const ok = await FM.templates.duplicate(t.id); render(); if (!ok && FM.toast) FM.toast('Could not duplicate. Storage is full'); } },
        { label: 'Save template file…', action: async () => {
          if (FM.toast) FM.toast('Packing…', 1200);
          const result = await FM.templates.exportFile(t.id);
          if (FM.toast) { const m = templateFileMessage(result); FM.toast(m.text, m.ms); }
        } },
        pinMenuItem('templates', t.id),
        { label: 'Select…', action: () => enterSelect(t.id) },
        { sep: true },
        { label: 'Delete template…', danger: true, action: async () => { const q = 'Delete template "' + t.name + '"?'; if (!await (lookOn() ? hxOpen('delete', t, { title: 'Delete template', message: q, from: btn, item: { thumb: t.thumb, name: t.name || 'Template', line: aspectLabel(t.width, t.height) + ' · ' + fmtDur(t.duration) } }) : FM.ask({ title: 'Delete template', message: q, ok: 'Delete', danger: true }))) return; await FM.templates.remove(t.id); render(); } },
      ], { right: r.right, above: r.top, from: r, opener: btn });
    };
    more.addEventListener('click', (ev) => { ev.stopPropagation(); menu(more); });
    more.setAttribute('aria-label', 'Template actions');
    let editing = false;
    async function edit() {
      if (editing) return;
      editing = true;
      holdPress();
      try {
        if (!(await leaveOk())) return;
        const pid = await FM.templates.openForEdit(t.id);
        if (pid === false) return;
        if (!pid) { if (FM.toast) FM.toast('That template’s data is missing. Save it again'); return; }
        FM.home.close({ push: true, lead: card });
        if (FM.toast) FM.toast('Editing “' + (t.name || 'template') + '”', 2400);
      } finally { clearPress(true); editing = false; }
    }
    async function use() {
      if (!(await leaveOk())) { cancelPress(card); return; }
      holdPress();
      if (FM.toast) FM.toast('Creating project…');
      try {
        const ok = await FM.templates.useAsNew(t.id, { editor: newEditor() });
        if (ok) {
          FM.home.close({ push: true, lead: card });
          const ask = () => {
            if (!FM.templateFill) return;
            if (FM.templateFill.open()) return;
            if (FM.toast) FM.toast('That template has nothing to fill in (no clips, text or shapes), so it opened as a project.', 4600);
          };
          if (closing) afterPush = ask; else setTimeout(ask, 420);
        } else if (FM.toast) FM.toast('Could not load that template');
      } finally { clearPress(true); }
    }
    if (look) {
      card._fmSide = { go: use, edit: edit, menu: menu };
      if (sideChosenId('templates') === t.id) card.classList.add('hm-chosen');
    }
    if (selectify(card, th, t.id, () => { if (!sideChoose('templates', t.id, card)) edit(); })) card.appendChild(more);
    keyActivate(card);
    return card;
  }
  function elementCard(e) {
    const card = el('div', 'hm-card');
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    const look = lookOn();
    const th = el('div', 'hm-thumb');
    if (e.thumb) { const img = document.createElement('img'); img.src = e.thumb; img.alt = ''; th.appendChild(img); }
    else th.appendChild(drawnMark('span', 'hm-thumb-empty', 'element'));
    if (isPinned('elements', e.id)) { th.appendChild(look ? lookPinBadge() : pinBadge()); card.classList.add('is-pinned'); }
    card.appendChild(th);
    const body = el('div', 'hm-body');
    body.appendChild(named(e.name || 'Element'));
    const n = e.count || 0;
    body.appendChild(el('div', 'hm-meta', n + (n === 1 ? ' layer' : ' layers')));
    if (look) { card.classList.add('hm-tile'); body.appendChild(libLine([n + (n === 1 ? ' layer' : ' layers')])); }
    card.appendChild(body);
    const more = moreBtn();
    const menu = (btn) => {
      const r = btn.getBoundingClientRect();
      FM.contextMenu.show(Math.min(r.left, window.innerWidth - 210), r.bottom + 4, [
        { label: 'Add to the open project', action: use },
        { label: 'Duplicate element', action: async () => { if (FM.toast) FM.toast('Duplicating…', 1200); const ok = await FM.elements.duplicate(e.id); render(); if (!ok && FM.toast) FM.toast('Could not duplicate. Storage is full'); } },
        { label: 'Save element file…', action: async () => {
          if (FM.toast) FM.toast('Packing…', 1200);
          const result = await FM.elements.exportFile(e.id);
          if (FM.toast) { const m = templateFileMessage(result, 'Element'); FM.toast(m.text, m.ms); }
        } },
        pinMenuItem('elements', e.id),
        { label: 'Select…', action: () => enterSelect(e.id) },
        { sep: true },
        { label: 'Delete element…', danger: true, action: async () => { const q = 'Delete element "' + e.name + '"?'; if (!await (lookOn() ? hxOpen('delete', e, { title: 'Delete element', message: q, from: btn, item: { thumb: e.thumb, name: e.name || 'Element', line: n + (n === 1 ? ' layer' : ' layers') } }) : FM.ask({ title: 'Delete element', message: q, ok: 'Delete', danger: true }))) return; await FM.elements.remove(e.id); render(); } },
      ], { right: r.right, above: r.top, from: r, opener: btn });
    };
    more.addEventListener('click', (ev) => { ev.stopPropagation(); menu(more); });
    more.setAttribute('aria-label', 'Element actions');
    async function edit() {
      holdPress();
      try {
        if (!(await leaveOk())) return;
        const pid = await FM.elements.openForEdit(e.id);
        if (pid === false) return;
        if (!pid) { if (FM.toast) FM.toast('That element’s data is missing. Save it again'); return; }
        FM.home.close({ push: true, lead: card });
        if (FM.toast) FM.toast('Editing “' + (e.name || 'element') + '”', 2400);
      } finally { clearPress(true); }
    }
    async function use() {
      if (!FM.storage.openProjectId()) {
        cancelPress(card);
        if (FM.toast) FM.toast('Open a project first, then add the element', 2200);
        return;
      }
      holdPress();
      try {
        const ok = await FM.elements.insert(e.id);
        if (ok) { FM.home.close({ push: true, lead: card }); if (FM.toast) FM.toast('Added “' + e.name + '”'); }
        else if (FM.toast) FM.toast('That element’s data is missing. Save it again');
      } finally { clearPress(true); }
    }
    if (look) {
      card._fmSide = { go: edit, use: use, menu: menu };
      if (sideChosenId('elements') === e.id) card.classList.add('hm-chosen');
    }
    if (selectify(card, th, e.id, () => { if (!sideChoose('elements', e.id, card)) edit(); })) card.appendChild(more);
    keyActivate(card);
    return card;
  }
  function elementDraftCard(p) {
    const card = el('div', 'hm-card hm-card-draft');
    card.setAttribute('role', 'button'); card.tabIndex = 0;
    const dthumb = el('div', 'hm-thumb hm-thumb-draft');
    const dph = drawnMark('span', 'hm-thumb-empty', 'element');
    dthumb.appendChild(dph);
    if (FM.projects.getThumb) {
      FM.projects.getThumb(p.id).then(function (url) {
        if (!url) return;
        const img = document.createElement('img');
        img.src = url; img.alt = '';
        img.addEventListener('load', function () { if (dph.parentNode) dph.remove(); });
        dthumb.insertBefore(img, dph);
      }).catch(function () {});
    }
    card.appendChild(dthumb);
    const body = el('div', 'hm-meta');
    body.appendChild(named(nameSaid(p)));
    const ofName = p.ofElement && ((FM.elements && FM.elements.list ? FM.elements.list() : []).find(e => e.id === p.ofElement) || {}).name;
    const tplEntry = p.ofTemplate ? (FM.templates && FM.templates.list ? FM.templates.list() : []).find(t => t.id === p.ofTemplate) : null;
    const ofTpl = tplEntry && tplEntry.name;
    const orphanT = !!(p.ofTemplate && !tplEntry), orphanE = !!(p.ofElement && !ofName);
    const looseT = !!(p.templateDraft && !p.ofTemplate);
    body.appendChild(el('div', 'hm-sub', p.ofTemplate
      ? (orphanT ? 'Its template was deleted' : ('Editing ' + (ofTpl ? '“' + ofTpl + '”' : 'a template')))
      : p.ofElement
      ? (orphanE ? 'Its element was deleted' : ('Editing ' + (ofName ? '“' + ofName + '”' : 'an element')))
      : (p.libNew === 'element' || p.libNew === 'template') ? 'Not saved yet'
      : 'Draft'));
    if (lookOn()) {
      card.classList.add(p.templateDraft ? 'hm-poster' : 'hm-tile');
      if (p.templateDraft) lookShape(card, p.width, p.height);
      body.appendChild(libLine([p.ofTemplate ? (orphanT ? 'Its template was deleted' : 'Editing ' + (ofTpl ? '“' + ofTpl + '”' : 'a template'))
        : p.ofElement ? (orphanE ? 'Its element was deleted' : 'Editing ' + (ofName ? '“' + ofName + '”' : 'an element'))
        : 'Not saved yet'], 'Draft'));
    }
    card.appendChild(body);
    const more = moreBtn();
    more.setAttribute('aria-label', 'Draft actions');
    more.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const r = more.getBoundingClientRect();
      FM.contextMenu.show(Math.min(r.left, window.innerWidth - 210), r.bottom + 4, [
        { label: 'Open and keep building', action: () => card.click() },
        p.ofTemplate ? null : looseT ? { label: 'Save as template…', action: async () => {
          const n = await FM.ask({ title: 'Save as template', message: 'Template name', input: { value: p.name || 'My template' }, ok: 'Save' });
          if (!n || !n.trim()) return;
          const ok = await FM.templates.save(n.trim(), p.id);
          if (ok) libNewFiled(p.id);
          if (FM.toast) FM.toast(ok ? 'Template saved' : 'Could not save template');
          render();
        } } : { label: 'Save as element…', action: async () => {
          const n = await FM.ask({ title: 'Save as element', message: 'Element name', input: { value: p.name || 'My element' }, ok: 'Save' });
          if (!n || !n.trim()) return;
          const ok = await FM.elements.saveFromProject(p.id, n.trim());
          if (ok) libNewFiled(p.id);
          if (ok) { try { await FM.projects.discardDraftAnyway(p.id); } catch (e) {} }
          if (FM.toast) FM.toast(ok ? 'Element saved' : 'Could not save element');
          render();
        } },
        { label: 'Select…', action: () => enterSelect(p.id) },
        { sep: true },
        { label: 'Delete draft…', danger: true, action: async () => {
          const q = 'Delete the draft “' + nameSaid(p) + '”? ' + (p.ofTemplate ? 'Anything in it that you have not saved back to its template will be lost.' : p.ofElement ? 'Anything in it that you have not saved back to its element will be lost.' : looseT ? 'It was never saved as a template, so everything in it will be lost.' : 'It was never saved as an element, so everything in it will be lost.');
          if (!await (lookOn() ? hxOpen('delete', p, { title: 'Delete draft', message: q, from: more }) : FM.ask({ title: 'Delete draft', message: q, ok: 'Delete', danger: true }))) return;
          const res = await FM.projects.discardDraftAnyway(p.id);
          if (!res.ok && FM.toast) {
            FM.toast('That draft could not be deleted.', 4200);
          }
          render();
        } },
      ].filter(Boolean), { right: r.right, above: r.top, from: r, opener: more });
    });
    if (!selectMode) card.appendChild(more);
    selectify(card, dthumb, p.id, async () => {
      if (p.id !== FM.storage.openProjectId() && !(await leaveOk())) { cancelPress(card); return; }
      if ((await FM.projects.open(p.id)) === false) return;
      FM.home.close({ push: true, lead: card });
    });
    keyActivate(card);
    return card;
  }
  function projectsInGridOrder() {
    const byName = FM.settings && FM.settings.get('sort') === 'name';
    return pinSort('projects', (FM.projects.list() || []).filter(p => !p.elementDraft && !p.templateDraft).slice().sort(byName
      ? (a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' })
      : (a, b) => (b.modified || 0) - (a.modified || 0)), p => p.id);
  }
  FM._projectsInGridOrder = projectsInGridOrder;
  const LN_SHAPES = [['1:1', 1080, 1080], ['9:16', 1080, 1920], ['16:9', 1920, 1080], ['4:5', 1080, 1350]];
  const LN_WORDS = {
    elements: { kind: 'element', title: 'New element', blankT: 'Blank', fromT: 'From a project' },
    templates: { kind: 'template', title: 'New template', blankT: 'Blank', fromT: 'From a project' },
  };
  const LN_FRAME = { w: 44, h: 50 };
  let lnBusy = false, lnBack = null;
  function lnIsOpen() { const d = document.getElementById('hm-libnew'); return !!d && !d.classList.contains('hidden'); }
  function lnRoot() {
    let d = document.getElementById('hm-libnew');
    if (d) return d;
    d = el('div', 'hidden');
    d.id = 'hm-libnew';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'hm-libnew-title');
    let downOnScrim = false;
    d.addEventListener('pointerdown', e => { downOnScrim = e.target === d; });
    d.addEventListener('click', e => { const began = downOnScrim; downOnScrim = false; if (began && e.target === d) lnClose(); });
    (root || document.body).appendChild(d);
    return d;
  }
  function lnClose(leaving) {
    const d = document.getElementById('hm-libnew');
    if (!d || d.classList.contains('hidden')) return;
    d.classList.add('hidden');
    d.textContent = '';
    const back = lnBack; lnBack = null;
    if (!leaving && back && back.isConnected && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function lnShapeTile(which, s) {
    const W = LN_WORDS[which];
    const b = el('button', 'hm-ln-shape');
    b.type = 'button';
    b.dataset.shape = s[0];
    b.setAttribute('aria-label', 'Blank ' + W.kind + ', ' + s[0]);
    const box = el('span', 'hm-ln-box');
    box.setAttribute('aria-hidden', 'true');
    const fit = Math.min(LN_FRAME.w / s[1], LN_FRAME.h / s[2]);
    const fr = el('span', 'hm-ln-frame');
    fr.style.width = (s[1] * fit).toFixed(2) + 'px';
    fr.style.height = (s[2] * fit).toFixed(2) + 'px';
    box.appendChild(fr);
    b.appendChild(box);
    b.appendChild(el('span', 'hm-ln-sl', s[0]));
    b.addEventListener('click', () => lnBuild(which, s[0]));
    return b;
  }
  function lnWheel(e) {
    const sc = e.currentTarget;
    if (!e.deltaY || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const max = sc.scrollWidth - sc.clientWidth;
    if (max <= 0) return;
    const to = Math.max(0, Math.min(max, sc.scrollLeft + e.deltaY));
    if (to === sc.scrollLeft) return;
    e.preventDefault();
    sc.scrollLeft = to;
  }
  function lnProjectTile(p, which) {
    const b = el('button', 'hm-ln-pc');
    b.type = 'button';
    b.dataset.pid = p.id;
    b.setAttribute('aria-label', nameSaid(p) + (which === 'templates' ? ', save it as a template' : ', save it as an element'));
    const th = el('span', 'hm-ln-th');
    const ph = drawnMark('span', 'hm-thumb-empty', 'play');
    th.appendChild(ph);
    if (FM.projects.getThumb) FM.projects.getThumb(p.id).then(url => {
      if (!url) return;
      const img = document.createElement('img');
      img.src = url; img.alt = ''; img.draggable = false;
      img.addEventListener('load', () => { if (ph.parentNode) ph.remove(); });
      th.insertBefore(img, ph);
    }).catch(() => {});
    b.appendChild(th);
    b.appendChild(el('span', 'hm-ln-nm', nameSaid(p)));
    b.appendChild(el('span', 'hm-ln-mt', [aspectLabel(p.width, p.height), fmtDur(p.duration)].filter(Boolean).join(' · ')));
    b.addEventListener('click', () => lnFromProject(which, p));
    return b;
  }
  function openLibNew(which) {
    const W = LN_WORDS[which];
    if (!W) return;
    const d = lnRoot();
    d.textContent = '';
    lnBack = document.activeElement;
    const card = el('div', 'hm-dlg-card hm-ln-card');
    card.dataset.kind = W.kind;
    const title = el('div', 'hm-dlg-title', W.title);
    title.id = 'hm-libnew-title';
    card.appendChild(title);
    const body = el('div', 'hm-dlg-scroll hm-ln-body');
    body.appendChild(el('div', 'hm-fld-label hm-ln-lbl', W.blankT));
    const shapes = el('div', 'hm-ln-shapes');
    shapes.setAttribute('role', 'group');
    shapes.setAttribute('aria-label', W.blankT);
    LN_SHAPES.forEach(s => shapes.appendChild(lnShapeTile(which, s)));
    body.appendChild(shapes);
    body.appendChild(el('div', 'hm-fld-label hm-ln-lbl', W.fromT));
    const list = projectsInGridOrder();
    if (!list.length) body.appendChild(el('div', 'hm-ln-none', 'No projects yet'));
    else {
      const strip = el('div', 'hm-ln-strip');
      list.forEach(p => strip.appendChild(lnProjectTile(p, which)));
      strip.addEventListener('wheel', lnWheel, { passive: false });
      body.appendChild(strip);
    }
    card.appendChild(body);
    const act = el('div', 'hm-dlg-actions');
    const cancel = el('button', 'hm-ln-cancel', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => lnClose());
    act.appendChild(cancel);
    card.appendChild(act);
    d.appendChild(card);
    d.classList.remove('hidden');
    const first = shapes.firstChild;
    const hasKeyboard = !window.matchMedia || matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (hasKeyboard) setTimeout(() => { if (first && first.isConnected) { try { first.focus({ preventScroll: true }); } catch (e) {} } }, 30);
  }
  function lnFreeName(which) {
    const noun = which === 'templates' ? 'Template' : 'Element';
    const lib = which === 'templates' ? FM.templates.list() : FM.elements.list();
    const drafts = (FM.projects.list() || []).filter(p => (which === 'templates' ? p.templateDraft : p.elementDraft));
    const taken = new Set(lib.concat(drafts).map(x => String(x.name || '').trim().toLowerCase()));
    let n = 1;
    while (taken.has((noun + ' ' + n).toLowerCase())) n++;
    return noun + ' ' + n;
  }
  async function lnBuild(which, shape) {
    if (lnBusy) return;
    const s = LN_SHAPES.filter(x => x[0] === shape)[0] || LN_SHAPES[0];
    lnBusy = true;
    try {
      lnClose(true);
      if (!(await leaveOk())) return;
      const store = which === 'templates' ? FM.templates : FM.elements;
      const pid = await store.startNew(lnFreeName(which), { width: s[1], height: s[2] });
      if (!pid) { if (pid !== false && FM.toast) FM.toast('Could not start that. The device may be full', 4200); return; }
      FM.home.close({ push: true });
    } finally { lnBusy = false; }
  }
  function libNewKind() {
    const P = FM.scene && FM.scene.project;
    if (!P || P.ofElement || P.ofTemplate) return null;
    const pid = FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null;
    const rec = pid ? (FM.projects.list() || []).find(p => p.id === pid) : null;
    return rec && (rec.libNew === 'element' || rec.libNew === 'template') ? rec.libNew : null;
  }
  function libNewFiled(pid) {
    try {
      const idx = FM.projects.list() || [];
      const r = idx.find(p => p.id === pid);
      if (r && r.libNew) { delete r.libNew; FM.projects.saveIndex(idx); }
    } catch (e) {}
  }
  function libEditState() {
    const P = FM.scene && FM.scene.project;
    const pid = FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null;
    if (!P || !pid) return null;
    const rec = (FM.projects.list() || []).find(p => p.id === pid);
    if (!rec || !(rec.elementDraft || rec.templateDraft)) return null;
    if (P.ofElement) return { kind: 'element', what: 'Editing element:', saves: true };
    if (P.ofTemplate) return { kind: 'template', what: 'Editing template:', saves: true };
    const kind = rec.elementDraft ? 'element' : 'template';
    if (rec.libNew) return { kind: kind, what: kind === 'element' ? 'New element:' : 'New template:', saves: true };
    if (rec.ofElement || rec.ofTemplate) return { kind: kind, what: kind === 'element' ? 'Editing element:' : 'Editing template:', saves: true };
    return { kind: kind, what: kind === 'element' ? 'Element draft:' : 'Template draft:', saves: false };
  }
  function libBar() {
    let b = document.getElementById('lib-bar');
    if (b) return b;
    const stage = document.getElementById('stage');
    if (!stage) return null;
    b = el('div');
    b.id = 'lib-bar';
    b.appendChild(el('span', 'lb-what'));
    b.appendChild(el('span', 'lb-name'));
    const dot = el('span', 'lb-dot', '·');
    dot.setAttribute('aria-hidden', 'true');
    b.appendChild(dot);
    const done = el('button', 'lb-done', 'Done');
    done.type = 'button';
    done.addEventListener('click', () => {
      if (FM.groupContext && FM.exitGroup) FM.exitGroup(true);
      if (FM.home) FM.home.open();
    });
    b.appendChild(done);
    stage.appendChild(b);
    return b;
  }
  function libBarName(v) {
    const n = document.querySelector('#lib-bar .lb-name');
    if (n) n.textContent = String(v || '').trim() || 'Untitled';
  }
  function libEditSync() {
    let s = null;
    try { s = libEditState(); } catch (e) { s = null; }
    document.body.classList.toggle('lib-edit', !!s);
    if (!s) return;
    const b = libBar();
    if (!b) return;
    b.dataset.kind = s.kind;
    b.querySelector('.lb-what').textContent = s.what;
    libBarName(FM.scene.project.name);
    b.querySelector('.lb-done').setAttribute('aria-label', s.saves ? 'Done: back to Home, where this ' + s.kind + ' is saved' : 'Done: back to Home');
  }
  FM.libEditSync = libEditSync;
  async function lnFromProject(which, p) {
    if (lnBusy) return;
    lnBusy = true;
    const name = nameSaid(p).trim();
    try {
      lnClose();
      if (FM.toast) FM.toast('Saving…', 1200);
      if (which === 'templates') {
        const ok = await FM.templates.save(name, p.id);
        if (FM.toast) FM.toast(ok ? 'Saved “' + name + '” as a template' : 'Could not save that template. The device may be full', ok ? 3200 : 4600);
      } else {
        const ok = await FM.elements.saveFromProject(p.id, name);
        if (FM.toast) FM.toast(ok ? 'Saved “' + name + '” as an element' : p.layers === 0 ? 'That project is empty. There is nothing in it to make an element from' : 'Could not save that element. The device may be full', ok ? 3200 : 4600);
      }
      tab = which;
      render();
    } finally { lnBusy = false; }
  }
  function newFromTab() {
    if (tab === 'templates' || tab === 'elements') { openLibNew(tab); return; }
    newProjectDialog();
  }
  async function openProject(id, keepOpen, lead) {
    if (_opening && !openAbandoned()) return false;
    if (id !== FM.storage.openProjectId() && switchAsked()) {
      if (!(await leaveOk())) { cancelPress(lead || null); return null; }
      if (_opening && !openAbandoned()) return false;
    }
    if (FM.drawTool && FM.drawTool._stop) FM.drawTool._stop();
    let confirmed = false;
    const st = FM.storage;
    if (id !== st.openProjectId() && ((st.lastWriteRefused && st.lastWriteRefused()) || (st.unlandedFiles && st.unlandedFiles().length))) {
      const from = st.openProjectId();
      if (!(await FM.projects.confirmLeave())) return null;
      if (!FM.home.isOpen() || st.openProjectId() !== from) { cancelPress(lead || null); return null; }
      confirmed = true;
      if (_opening && !openAbandoned()) return false;
    }
    _opening = true; _openingAt = Date.now();
    holdPress();
    const needsLoad = id !== FM.storage.openProjectId();
    const split = !keepOpen && needsLoad && FM.home.pushWillRun && FM.home.pushWillRun();
    let phase1 = false;
    if (split) {
      FM.home.close({ push: true, lead: lead, wait: true });
      const _a = document.getElementById('app');
      phase1 = !!(_a && _a.classList.contains('fm-push-wait'));
    }
    try {
      if (needsLoad) {
        const asking = () => { if (phase1) { phase1 = false; try { FM.home.abortPush(); } catch (e2) {} } };
        if ((await FM.projects.open(id, { confirmed: confirmed, asking: asking })) === false) {
          if (phase1) { try { FM.home.abortPush(); } catch (e2) {} }
          return null;
        }
      }
      else if (FM.storage && FM.storage.hydrateSceneMedia) {
        const back = FM.storage.hydrateSceneMedia({ onlyMissing: true }).then(function (n) {
          if (!n) return;
          if (FM.seekVideosToTime) FM.seekVideosToTime();
          FM.storage.warmReverseCaches();
          if (FM.requestRender) FM.requestRender();
        });
        if (keepOpen) await back;
      }
      if (FM.loadingDot) FM.loadingDot.check();
      if (!keepOpen && !(phase1 && FM.home.armPushIn())) FM.home.close({ push: true, lead: lead });
      return true;
    } catch (e) {
      if (phase1) { try { FM.home.abortPush(); } catch (e2) {} }
      throw e;
    } finally {
      _opening = false;
      clearPress(true);
    }
  }
  let shownIds = [];
  let introShown = false, introPending = false, introTimer = 0;
  function pruneSelection() {
    if (!selectMode || !selected.size) return;
    const live = new Set(shownIds);
    [...selected].forEach(id => { if (!live.has(id)) selected.delete(id); });
  }
  function selectionState() { return { selectMode: selectMode, selected: [...selected], shown: shownIds.slice() }; }
  function setSelectionForTest(ids) { selectMode = true; selected.clear(); (ids || []).forEach(id => selected.add(id)); }
  function render() {
    if (!grid) return;
    readVersionPids();
    readAwayPids();
    ensureStaticTile();
    const gEl = document.getElementById('hm-grain');
    if (gEl && !gEl._tiled && staticURL) {
      gEl._tiled = 1;
      gEl.style.setProperty('--hm-grain-a', 'var(--hm-static-0)');
      gEl.style.setProperty('--hm-grain-b', 'var(--hm-static-1)');
    }
    document.body.classList.toggle('hm-selecting', selectMode);
    grid.innerHTML = '';
    shownIds = [];
    if (FM.homeArrow) FM.homeArrow.clear({ soft: !root.classList.contains('hidden') });
    if (FM.homeRunway) FM.homeRunway.clear({ soft: !root.classList.contains('hidden') });
    root.querySelectorAll('.hm-tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    const sBtn = document.getElementById('hm-search-btn'), sName = lookOn() && tab !== 'projects' ? 'Search ' + tab : 'Search projects';
    if (sBtn && sBtn.getAttribute('aria-label') !== sName) sBtn.setAttribute('aria-label', sName);
    if (sBtn) sBtn.title = lookOn() && tab !== 'projects' ? sName : 'Search by name or date';
    searchWords();
    if (tab !== 'tutorials' && FM.tutorials) FM.tutorials.close();
    const selBtn = document.getElementById('hm-select-btn');
    if (selBtn) { selBtn.textContent = selectMode ? 'Done' : 'Select'; selBtn.classList.toggle('on', selectMode); }
    const newBtn = document.getElementById('hm-new');
    if (newBtn) { newBtn.style.display = ''; newBtn.setAttribute('aria-label', tab === 'templates' ? 'New template' : tab === 'elements' ? 'New element' : 'New project'); }
    if (tab === 'projects') {
      const list = projectsInGridOrder();
      if (query) {
        if (!list.length) { if (firstRunOn()) { grid.appendChild(firstRun()); arrowSoon(FM.homeRunway); } else { grid.appendChild(emptyState('play', 'Let’s see what you’re made of')); arrowSoon(); } renderSelBar(); return; }
        const range = parseDateQuery(query);
        const scored = list.map(p => { const r = scoreProject(p, query, range); return { p: p, score: r.score, exact: r.exact, why: r.why }; })
          .sort((a, b) => (b.score - a.score) || ((b.p.modified || 0) - (a.p.modified || 0)));
        const strong = scored.filter(x => x.exact);
        const shown = strong.length ? strong : scored.slice(0, 5);
        grid.appendChild(el('div', 'hm-note', strong.length
          ? (strong.length + (strong.length === 1 ? ' match' : ' matches') + (range ? ' for that date' : '') + ', best first')
          : 'Nothing matched “' + query + '” exactly. Closest projects:'));
        shown.forEach(x => { shownIds.push(x.p.id); grid.appendChild(projectCard(x.p, x.why || undefined)); });
        pruneSelection();
        renderSelBar();
        return;
      }
      if (!list.length) {
        if (firstRunOn()) { grid.appendChild(firstRun()); arrowSoon(FM.homeRunway); }
        else { grid.appendChild(emptyState('play', 'Let’s see what you’re made of')); arrowSoon(); }
      }
      const h = FM.projects.health && FM.projects.health();
      if (h && h.level !== 'ok') {
        grid.appendChild(el('div', 'hm-note', h.count + ' projects'));
      }
      list.forEach(p => { shownIds.push(p.id); grid.appendChild(projectCard(p)); });
      pruneSelection();
    } else if (tab === 'tutorials') {
      if (FM.tutorials) FM.tutorials.fill(grid, query, { emptyState: emptyState, still: () => tab === 'tutorials', landed: () => { if (tutsDue) { tutsDue = false; stampCards('restage'); } } });
      else grid.appendChild(emptyState('tutorial', 'Tutorials are coming'));
    } else if (tab === 'templates') {
      let list = pinSort('templates', FM.templates.list(), t => t.id);
      if (query && list.length) {
        const scored = list.map(t => ({ t: t, score: nameScore(t.name, query) })).sort((a, b) => b.score - a.score);
        const strong = scored.filter(x => x.score >= 0.45);
        const shown = strong.length ? strong : scored.slice(0, 5);
        grid.appendChild(el('div', 'hm-note', strong.length ? (strong.length + (strong.length === 1 ? ' match' : ' matches') + ', best first') : 'Nothing matched “' + query + '” exactly. Closest templates:'));
        shown.forEach(x => { shownIds.push(x.t.id); grid.appendChild(templateCard(x.t)); });
        pruneSelection();
        renderSelBar();
        return;
      }
      if (!list.length) grid.appendChild(emptyState('template', 'No templates yet'));
      list.forEach(t => { shownIds.push(t.id); grid.appendChild(templateCard(t)); });
      (FM.projects.list() || []).filter(p => p.templateDraft).forEach(p => { shownIds.push(p.id); grid.appendChild(elementDraftCard(p)); });
      pruneSelection();
    } else {
      let list = pinSort('elements', FM.elements.list(), e => e.id);
      if (query && list.length) {
        const scored = list.map(e => ({ e: e, score: nameScore(e.name, query) })).sort((a, b) => b.score - a.score);
        const strong = scored.filter(x => x.score >= 0.45);
        const shown = strong.length ? strong : scored.slice(0, 5);
        grid.appendChild(el('div', 'hm-note', strong.length ? (strong.length + (strong.length === 1 ? ' match' : ' matches') + ', best first') : 'Nothing matched “' + query + '” exactly. Closest elements:'));
        shown.forEach(x => { shownIds.push(x.e.id); grid.appendChild(elementCard(x.e)); });
        pruneSelection();
        renderSelBar();
        return;
      }
      const drafts = (FM.projects.list() || []).filter(p => p.elementDraft);
      if (!list.length && !drafts.length) grid.appendChild(emptyState('element', 'No elements yet'));
      drafts.forEach(p => { shownIds.push(p.id); grid.appendChild(elementDraftCard(p)); });
      list.forEach(e => { shownIds.push(e.id); grid.appendChild(elementCard(e)); });
      pruneSelection();
    }
    renderSelBar();
    if (introPending) { introPending = false; stampIntro(); }
  }
  function splashIsUp() {
    const sp = document.getElementById('splash');
    return !!sp && !sp.classList.contains('hidden') && !sp.classList.contains('splash-out');
  }

  function armIntro() {
    if (!root) return;
    if (!splashIsUp()) { introPending = true; return; }
    root.classList.add('hm-preintro');
    let ran = false;
    const go = () => {
      if (ran || !root) return;
      ran = true;
      root.classList.remove('hm-preintro');
      root.classList.add('hm-intro');
      stampIntro();
    };
    document.addEventListener('fm:splash-dismiss', () => setTimeout(go, 20), { once: true });
    setTimeout(go, 6000);
  }

  function stampIntro() {
    if (!root) return;
    const seq = [];
    root.querySelectorAll('.hm-top > *').forEach(n => seq.push(n));
    root.querySelectorAll('.hm-tabs > *').forEach(n => seq.push(n));
    if (grid) Array.prototype.forEach.call(grid.children, n => seq.push(n));
    const step = 0.055, cap = 14;
    seq.forEach((n, i) => {
      if (n._fmNoIntro) return;
      n.classList.add('hm-in');
      n.style.animationDelay = (0.05 + Math.min(i, cap) * step).toFixed(3) + 's';
    });
    const fab = document.getElementById('hm-new');
    if (fab) {
      fab.classList.add('hm-in-fab');
      fab.style.animationDelay = '0.05s';
    }
    clearTimeout(introTimer);
    introTimer = setTimeout(stripIntro, 2000);
  }
  function stripIntro() {
    if (!root) return;
    root.classList.remove('hm-intro', 'hm-restage');
    root.querySelectorAll('.hm-in, .hm-in-fab').forEach(n => {
      n.classList.remove('hm-in', 'hm-in-fab');
      n.style.animationDelay = '';
    });
  }
  let tutsDue = false;
  function stampCards(mode) {
    if (!root || !grid) return;
    const restage = mode === 'restage';
    const box = grid.querySelector(':scope > .tut-hu3'), cards = box ? (box.querySelector(':scope > .tut-col') || box).children : grid.children;
    root.classList.add(restage ? 'hm-restage' : 'hm-intro');
    const step = restage ? 0.018 : 0.04, cap = restage ? 6 : 10;
    Array.prototype.forEach.call(cards, (n, i) => {
      if (n._fmNoIntro) return;
      n.classList.remove('hm-in');
      n.classList.add('hm-in');
      n.style.animationDelay = (Math.min(i, cap) * step).toFixed(3) + 's';
    });
    clearTimeout(introTimer);
    introTimer = setTimeout(stripIntro, restage ? 500 : 1200);
  }
  FM._hmStampCards = stampCards;
  let searchKb = null;
  function searchChips(bar, inp) {
    const have = bar.querySelector(':scope > .hm-search-chips'), want = tab === 'projects';
    if (have && !want) have.remove();
    if (have || !want) return;
    const row = el('div', 'hm-search-chips'); row.hidden = true;
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Search by date');
    const last = new Date(); last.setDate(1); last.setMonth(last.getMonth() - 1);
    [['Yesterday', 'Yesterday'], ['This week', 'This week'], ['Last week', 'Last week'], ['This month', 'This month'],
      [last.toLocaleString('en', { month: 'long' }), last.toLocaleString('en', { month: 'long' }) + ' ' + last.getFullYear()]].forEach(w => {
      const c = el('button', 'hm-search-chip', w[0]); c.type = 'button';
      c.addEventListener('click', () => { inp.value = w[1]; query = w[1]; render(); });
      row.appendChild(c);
    });
    bar.insertBefore(row, bar.firstChild);
  }
  function searchWords() {
    const inp = document.getElementById('hm-search-input'), bar = document.getElementById('hm-searchbar');
    if (!inp) return;
    if (inp.dataset.fmPh == null) { inp.dataset.fmPh = inp.getAttribute('placeholder') || ''; inp.dataset.fmAl = inp.getAttribute('aria-label') || ''; }
    const lib = lookOn() && tab !== 'projects', words = lib ? 'Search ' + tab : null;
    const ph = words || inp.dataset.fmPh, al = words || inp.dataset.fmAl;
    if ((inp.getAttribute('placeholder') || '') !== ph) inp.setAttribute('placeholder', ph);
    if (al) { if (inp.getAttribute('aria-label') !== al) inp.setAttribute('aria-label', al); } else if (inp.hasAttribute('aria-label')) inp.removeAttribute('aria-label');
    if (bar && lookOn() && !bar.classList.contains('hidden')) searchChips(bar, inp);
  }
  function searchLook(bar, inp, on) {
    if (searchKb) { searchKb(); searchKb = null; }
    if (root) root.style.removeProperty('--hm-kb');
    if (!on || !lookOn()) return;
    searchChips(bar, inp);
    if (!bar.querySelector(':scope > .hm-search-cancel')) {
      const cancel = el('button', 'hm-search-cancel', 'Cancel'); cancel.type = 'button'; cancel.hidden = true;
      cancel.addEventListener('click', () => toggleSearch(false));
      bar.appendChild(cancel);
    }
    if (FM.screen && root) {
      const kb = () => { if (root) root.style.setProperty('--hm-kb', Math.round(FM.screen.metrics().fixedBottom) + 'px'); };
      kb(); searchKb = FM.screen.watch(kb);
    }
  }
  function toggleSearch(force) {
    const bar = document.getElementById('hm-searchbar'), btn = document.getElementById('hm-search-btn'), inp = document.getElementById('hm-search-input');
    if (!bar || !inp) return;
    const on = force != null ? force : bar.classList.contains('hidden');
    bar.classList.toggle('hidden', !on);
    searchLook(bar, inp, on);
    if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
    if (on) { inp.focus(); }
    else {
      inp.value = '';
      if (query) { query = ''; render(); }
    }
  }

  function refreshHomeProfile() {
    const b = document.getElementById('hm-profile-btn');
    if (!b) return;
    const ui = FM.collab && FM.collab.ui;
    const p = ui && ui.getProfile ? ui.getProfile() : null;
    const parts = p ? p.name.trim().split(/\s+/) : [];
    const initials = parts.length ? (Array.from(parts[0])[0] || '') + (parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] || '') : '') : '';
    b.classList.toggle('has-profile', !!p);
    b.querySelector('.hm-profile-initials').textContent = initials.toLocaleUpperCase();
    if (p) b.style.setProperty('--hm-profile-color', p.color);
    else b.style.removeProperty('--hm-profile-color');
    b.setAttribute('aria-label', p ? p.name + ': local profile and friends' : 'Set up local profile and join friends');
  }
  const HOME_PHOTO_DB = 'fm-home-profile-photo';
  const HOME_PHOTO_KEYS = ['avatar', 'avatar-src', 'avatar-frame'];
  let homePhotoURL = null, homePhotoInput = null, homePhotoReadVersion = 0, homePhotoActionVersion = 0;
  let homePhotoWrite = Promise.resolve();
  function homePhotoStore(mode, value) {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('Local photo storage is unavailable')); return; }
      const open = indexedDB.open(HOME_PHOTO_DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('photos');
      open.onerror = () => reject(open.error || new Error('Could not open local photo storage'));
      open.onsuccess = () => {
        const db = open.result;
        let result = null;
        try {
          const read = mode === 'get' || mode === 'getAll';
          const tx = db.transaction('photos', read ? 'readonly' : 'readwrite');
          const os = tx.objectStore('photos');
          let req = null;
          if (mode === 'get') req = os.get('avatar');
          else if (mode === 'getAll') {
            result = {};
            HOME_PHOTO_KEYS.forEach(k => { const r = os.get(k); r.onsuccess = () => { result[k] = r.result; }; });
          } else if (mode === 'put') {
            const v = value instanceof Blob ? { avatar: value } : (value || {});
            os.put(v.avatar, 'avatar');
            if (v.src instanceof Blob) os.put(v.src, 'avatar-src'); else os.delete('avatar-src');
            if (v.frame) os.put({ cx: v.frame.cx, cy: v.frame.cy, s: v.frame.s }, 'avatar-frame'); else os.delete('avatar-frame');
          } else HOME_PHOTO_KEYS.forEach(k => os.delete(k));
          if (req) req.onsuccess = () => { result = req.result; };
          tx.oncomplete = () => { db.close(); resolve(result); };
          tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not save local photo')); };
          tx.onabort = () => { db.close(); reject(tx.error || new Error('Could not save local photo')); };
        } catch (e) { db.close(); reject(e); }
      };
    });
  }
  function queueHomePhotoWrite(mode, value, version) {
    const write = homePhotoWrite.catch(() => {}).then(async () => {
      if (version !== homePhotoActionVersion) return false;
      await homePhotoStore(mode, value);
      return version === homePhotoActionVersion;
    });
    homePhotoWrite = write;
    return write;
  }
  function showHomePhoto(blob) {
    const b = document.getElementById('hm-profile-btn'), img = b && b.querySelector('.hm-profile-photo');
    if (!img) return;
    if (homePhotoURL) URL.revokeObjectURL(homePhotoURL);
    homePhotoURL = blob instanceof Blob ? URL.createObjectURL(blob) : null;
    if (homePhotoURL) img.src = homePhotoURL;
    else img.removeAttribute('src');
    b.classList.toggle('has-photo', !!homePhotoURL);
  }
  function loadHomePhoto() {
    const version = ++homePhotoReadVersion;
    const actionVersion = homePhotoActionVersion;
    return homePhotoStore('get').then(blob => { if (version === homePhotoReadVersion && actionVersion === homePhotoActionVersion) showHomePhoto(blob); }).catch(() => {});
  }
  const RF_MAX = 5, RF_OUT = 256, RF_SRC_MAX = 1600, RF_KEY_STEP = 10;
  let rf = null, rfPick = 0, rfResize = null;
  function rfIsOpen() { return !!rf; }
  function rfShrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo')); };
      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const W = img.naturalWidth, H = img.naturalHeight;
          if (!W || !H) throw new Error('That photo has no pixels');
          const f = Math.min(1, RF_SRC_MAX / Math.max(W, H));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(W * f)); c.height = Math.max(1, Math.round(H * f));
          const g = c.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(b => b ? resolve(b) : reject(new Error('Could not prepare that photo')), 'image/jpeg', .9);
        } catch (e) { reject(e); }
      };
      img.src = url;
    });
  }
  function rfDecode(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => (img.naturalWidth && img.naturalHeight) ? resolve({ img: img, url: url }) : (URL.revokeObjectURL(url), reject(new Error('That photo has no pixels')));
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo')); };
      img.src = url;
    });
  }
  function rfClamp(f, W, H) {
    const s = Math.max(1, Math.min(RF_MAX, isFinite(f.s) ? f.s : 1));
    const side = Math.min(W, H) / s;
    const hx = side / 2 / W, hy = side / 2 / H;
    const cx = Math.max(hx, Math.min(1 - hx, isFinite(f.cx) ? f.cx : 0.5));
    const cy = Math.max(hy, Math.min(1 - hy, isFinite(f.cy) ? f.cy : 0.5));
    return { cx: cx, cy: cy, s: s };
  }
  function rfCrop(img, frame) {
    const W = img.naturalWidth, H = img.naturalHeight, side = Math.min(W, H) / frame.s;
    const sx = frame.cx * W - side / 2, sy = frame.cy * H - side / 2;
    const c = document.createElement('canvas');
    c.width = c.height = RF_OUT;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, side, side, 0, 0, RF_OUT, RF_OUT);
    return c;
  }
  function rfGeom() {
    const st = rf;
    return { D: st.ring.offsetWidth || 1, sw: st.stage.clientWidth, sh: st.stage.clientHeight };
  }
  function rfK(s) {
    return rfGeom().D / Math.min(rf.W, rf.H) * s;
  }
  function rfDraw() {
    const st = rf;
    if (!st) return;
    const g = rfGeom(), k = rfK(st.f.s);
    st.img.style.width = (st.W * k).toFixed(2) + 'px';
    st.img.style.height = (st.H * k).toFixed(2) + 'px';
    st.img.style.transform = 'translate(' + (g.sw / 2 - st.f.cx * st.W * k).toFixed(2) + 'px, ' + (g.sh / 2 - st.f.cy * st.H * k).toFixed(2) + 'px)';
    st.slider.value = String(st.f.s);
  }
  function rfPan(dx, dy) {
    const st = rf, k = rfK(st.f.s);
    st.f = rfClamp({ cx: st.f.cx - dx / (k * st.W), cy: st.f.cy - dy / (k * st.H), s: st.f.s }, st.W, st.H);
    rfDraw();
  }
  function rfZoomAt(px, py, s2) {
    const st = rf, k = rfK(st.f.s);
    const z = Math.max(1, Math.min(RF_MAX, s2)), k2 = rfK(z);
    const X = st.f.cx * st.W + px / k, Y = st.f.cy * st.H + py / k;
    st.f = rfClamp({ cx: (X - px / k2) / st.W, cy: (Y - py / k2) / st.H, s: z }, st.W, st.H);
    rfDraw();
  }
  function rfFromCentre(e) {
    const s = rf.stage.getBoundingClientRect();
    return { x: e.clientX - s.left - s.width / 2, y: e.clientY - s.top - s.height / 2 };
  }
  function rfClose() {
    const st = rf;
    if (!st) return;
    rf = null;
    if (rfResize) { window.removeEventListener('resize', rfResize); rfResize = null; }
    st.sheet.classList.add('hidden');
    try { FM.modalFocus(st.sheet, null); } catch (e) {}
    st.sheet.textContent = '';
    URL.revokeObjectURL(st.url);
    if (st.back && st.back.isConnected && st.back.focus) { try { st.back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function rfUse() {
    const st = rf;
    if (!st) return;
    homePhotoReadVersion++;
    const version = ++homePhotoActionVersion;
    const frame = { cx: st.f.cx, cy: st.f.cy, s: st.f.s }, src = st.src;
    let canvas = null;
    try { canvas = rfCrop(st.img, frame); } catch (e) { canvas = null; }
    rfClose();
    if (!canvas) { if (FM.toast) FM.toast('Could not prepare that photo', 3500); return; }
    canvas.toBlob(async blob => {
      try {
        if (!blob) throw new Error('Could not prepare that photo');
        if (version !== homePhotoActionVersion) return;
        if (await queueHomePhotoWrite('put', { avatar: blob, src: src, frame: frame }, version)) showHomePhoto(blob);
      } catch (e) { if (version === homePhotoActionVersion && FM.toast) FM.toast(e.message || 'Could not save that photo', 3500); }
    }, 'image/jpeg', .85);
  }
  function rfSheet() {
    let d = document.getElementById('hm-reframe');
    if (d) return d;
    d = el('div', 'hidden');
    d.id = 'hm-reframe';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'hm-reframe-title');
    (root || document.body).appendChild(d);
    return d;
  }
  async function openReframe(src, frame) {
    const got = await rfDecode(src);
    if (!FM.home || !FM.home.isOpen()) { URL.revokeObjectURL(got.url); return; }
    if (rf) rfClose();
    const sheet = rfSheet();
    sheet.textContent = '';
    const st = { sheet: sheet, src: src, url: got.url, img: got.img, W: got.img.naturalWidth, H: got.img.naturalHeight, back: document.activeElement, ptr: new Map() };
    st.f = rfClamp(frame || { cx: 0.5, cy: 0.5, s: 1 }, st.W, st.H);
    const card = el('div', 'hm-dlg-card hm-rf-card');
    const title = el('div', 'hm-dlg-title', 'Move and scale');
    title.id = 'hm-reframe-title';
    card.appendChild(title);
    const stage = el('div', 'hm-rf-stage');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', 'Photo position');
    st.img.className = 'hm-rf-img';
    st.img.alt = '';
    st.img.draggable = false;
    stage.appendChild(st.img);
    const ring = el('div', 'hm-rf-ring');
    ring.setAttribute('aria-hidden', 'true');
    stage.appendChild(ring);
    card.appendChild(stage);
    const zoom = el('div', 'hm-rf-zoom');
    const less = el('button', 'hm-rf-less');
    less.type = 'button'; less.setAttribute('aria-label', 'Zoom out');
    const more = el('button', 'hm-rf-more');
    more.type = 'button'; more.setAttribute('aria-label', 'Zoom in');
    const slider = document.createElement('input');
    slider.type = 'range'; slider.className = 'hm-rf-slider';
    slider.min = '1'; slider.max = String(RF_MAX); slider.step = '0.01';
    slider.setAttribute('aria-label', 'Zoom');
    zoom.appendChild(less); zoom.appendChild(slider); zoom.appendChild(more);
    card.appendChild(zoom);
    const act = el('div', 'hm-dlg-actions');
    const cancel = el('button', 'hm-rf-cancel', 'Cancel');
    cancel.type = 'button';
    const use = el('button', 'accent hm-rf-use', 'Use photo');
    use.type = 'button';
    act.appendChild(cancel); act.appendChild(use);
    card.appendChild(act);
    sheet.appendChild(card);
    Object.assign(st, { stage: stage, ring: ring, slider: slider });
    rf = st;
    cancel.addEventListener('click', () => rfClose());
    use.addEventListener('click', () => rfUse());
    slider.addEventListener('input', () => { if (rf === st) rfZoomAt(0, 0, parseFloat(slider.value) || 1); });
    less.addEventListener('click', () => { if (rf === st) rfZoomAt(0, 0, st.f.s / 1.25); });
    more.addEventListener('click', () => { if (rf === st) rfZoomAt(0, 0, st.f.s * 1.25); });
    stage.addEventListener('pointerdown', e => {
      if (rf !== st) return;
      e.preventDefault();
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      st.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    stage.addEventListener('pointermove', e => {
      if (rf !== st || !st.ptr.has(e.pointerId)) return;
      const prev = st.ptr.get(e.pointerId);
      if (st.ptr.size === 1) {
        st.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
        rfPan(e.clientX - prev.x, e.clientY - prev.y);
        return;
      }
      const pts = Array.from(st.ptr.values());
      const other = pts.filter(p => p !== prev)[0];
      st.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (d0 > 4 && d1 > 0) {
        const mid = rfFromCentre({ clientX: (other.x + e.clientX) / 2, clientY: (other.y + e.clientY) / 2 });
        rfZoomAt(mid.x, mid.y, st.f.s * d1 / d0);
        rfPan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2);
      }
    });
    const lift = e => { st.ptr.delete(e.pointerId); };
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);
    stage.addEventListener('lostpointercapture', lift);
    stage.addEventListener('wheel', e => {
      if (rf !== st || !e.deltaY) return;
      e.preventDefault();
      const p = rfFromCentre(e);
      rfZoomAt(p.x, p.y, st.f.s * Math.exp(-e.deltaY * 0.002));
    }, { passive: false });
    stage.addEventListener('keydown', e => {
      if (rf !== st) return;
      const step = e.shiftKey ? RF_KEY_STEP * 4 : RF_KEY_STEP;
      const k = e.key;
      if (k === 'ArrowLeft') rfPan(-step, 0);
      else if (k === 'ArrowRight') rfPan(step, 0);
      else if (k === 'ArrowUp') rfPan(0, -step);
      else if (k === 'ArrowDown') rfPan(0, step);
      else if (k === '+' || k === '=') rfZoomAt(0, 0, st.f.s * 1.1);
      else if (k === '-' || k === '_') rfZoomAt(0, 0, st.f.s / 1.1);
      else if (k === 'Enter') { if (!e.repeat) rfUse(); }
      else return;
      e.preventDefault();
    });
    sheet.classList.remove('hidden');
    rfDraw();
    rfResize = () => { if (rf === st) rfDraw(); };
    window.addEventListener('resize', rfResize);
    try { FM.modalFocus(sheet, st.back); } catch (e) {}
    const hasKeyboard = !window.matchMedia || matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (hasKeyboard) { try { stage.focus({ preventScroll: true }); } catch (e) {} }
  }
  async function reframeHomePhoto() {
    try {
      const all = await homePhotoStore('getAll');
      const src = (all && all['avatar-src'] instanceof Blob) ? all['avatar-src'] : (all && all.avatar instanceof Blob ? all.avatar : null);
      if (!src) throw new Error('There is no photo to reframe');
      const f = all['avatar-src'] instanceof Blob ? all['avatar-frame'] : null;
      await openReframe(src, f && typeof f === 'object' ? { cx: +f.cx, cy: +f.cy, s: +f.s } : null);
    } catch (e) { if (FM.toast) FM.toast(e.message || 'Could not open that photo', 3500); }
  }
  function chooseHomePhoto() {
    if (!homePhotoInput) return;
    homePhotoInput.value = '';
    homePhotoInput.click();
  }
  function initHomePhoto() {
    if (homePhotoInput) return;
    homePhotoInput = document.createElement('input');
    homePhotoInput.type = 'file'; homePhotoInput.accept = 'image/*'; homePhotoInput.hidden = true;
    homePhotoInput.setAttribute('aria-label', 'Choose local profile photo');
    document.body.appendChild(homePhotoInput);
    homePhotoInput.addEventListener('change', async () => {
      const file = homePhotoInput.files && homePhotoInput.files[0];
      if (!file) return;
      const pick = ++rfPick;
      try {
        if (file.size > 15 * 1024 * 1024 ||
            (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)))
          throw new Error('Choose a JPEG, PNG, WebP or HEIC photo under 15 MB');
        const src = await rfShrink(file);
        if (pick !== rfPick) return;
        await openReframe(src, null);
      } catch (e) { if (pick === rfPick && FM.toast) FM.toast(e.message || 'Could not open that photo', 3500); }
    });
    document.addEventListener('keydown', e => { if ((e.key === 'Escape' || e.key === 'Esc') && rfIsOpen()) { e.preventDefault(); rfClose(); } });
    loadHomePhoto();
    window.addEventListener('pagehide', () => showHomePhoto(null));
    window.addEventListener('pageshow', e => { if (e.persisted) loadHomePhoto(); });
  }
  const PROF_IC = {
    edit: '<circle cx="10" cy="8" r="3.3"/><path d="M3.8 19.5c.5-3.3 2.9-5 6.2-5 1.1 0 2.1.2 2.9.5"/><path d="m14.6 20 .4-2.4 4.6-4.6 2 2-4.6 4.6z"/>',
    photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m20.5 16-4.6-4.6L7 19"/>',
    reframe: '<path d="M7 3.5v13.5h13.5"/><path d="M3.5 7h13.5v13.5"/>',
    remove: SEL_DEL,
    join: '<circle cx="9" cy="8.6" r="2.9"/><path d="M3.6 18.8c.4-3 2.5-4.6 5.4-4.6s5 1.6 5.4 4.6"/><circle cx="16.6" cy="9.6" r="2.3"/><path d="M16.2 14.3c2.4 0 4 1.4 4.3 4"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  };
  function profIcon(d) {
    const t = document.createElement('template');
    t.innerHTML = '<svg class="ctx-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
    return t.content.firstChild;
  }
  function profileHead(p, b) {
    const h = el('div', 'ctx-head'), av = el('span', 'ctx-head-av'), photo = b.querySelector('.hm-profile-photo');
    if (b.classList.contains('has-photo') && photo && photo.getAttribute('src')) { const im = document.createElement('img'); im.src = photo.getAttribute('src'); im.alt = ''; av.appendChild(im); }
    else av.textContent = (b.querySelector('.hm-profile-initials') || {}).textContent || '';
    const who = el('span', 'ctx-head-who'), sub = el('span', 'ctx-head-sub'), dot = el('i', 'ctx-head-dot');
    dot.setAttribute('aria-hidden', 'true');
    if (p.color) dot.style.background = p.color;
    sub.appendChild(dot); sub.appendChild(document.createTextNode('Local profile'));
    who.appendChild(el('b', 'ctx-head-name', nameSaid(p))); who.appendChild(sub);
    h.appendChild(av); h.appendChild(who);
    return h;
  }
  function openHomeProfileMenu() {
    const b = document.getElementById('hm-profile-btn');
    const ui = FM.collab && FM.collab.ui;
    if (!b || !ui || !FM.contextMenu) return;
    const p = ui.getProfile();
    const r = b.getBoundingClientRect();
    const look = lookOn(), ic = (it, k) => { if (look) it.iconEl = profIcon(PROF_IC[k]); return it; };
    FM.contextMenu.show(r.left, r.bottom + 4, [
      ...(look && p ? [{ headEl: profileHead(p, b) }, { sep: true }] : []),
      ic({ label: p ? 'Edit local profile…' : 'Set up local profile…', action: () => ui.profile({ force: true }).then(refreshHomeProfile) }, 'edit'),
      ic({ label: 'Choose profile photo…', action: chooseHomePhoto }, 'photo'),
      ...(b.classList.contains('has-photo') ? [ic({ label: 'Reframe photo…', action: reframeHomePhoto }, 'reframe')] : []),
      ...(b.classList.contains('has-photo') ? [ic({ label: 'Remove profile photo', action: () => {
        homePhotoReadVersion++;
        const version = ++homePhotoActionVersion;
        queueHomePhotoWrite('delete', null, version).then(removed => { if (removed) showHomePhoto(null); }).catch(() => { if (version === homePhotoActionVersion && FM.toast) FM.toast('Could not remove that photo', 3500); });
      } }, 'remove')] : []),
      ...(look ? [{ sep: true }] : []),
      ic({ label: 'Join a friend’s project…', action: () => ui.joinDoor() }, 'join'),
      ...(look ? [{ sep: true }] : []),
      ic({ label: 'Settings', action: () => { if (FM.settings) (FM.settings.open || FM.settings.toggle)(); } }, 'settings'),
    ], { right: r.right, above: r.top, from: r, opener: b });
  }
  const NEWP_KEY = 'fm.newproj';
  const NP_FPS = 60;
  const NP_FPS60_KEY = 'fm.newproj.fps60';
  let npAspect = 'custom', npBg = '#000000', dlgEsc = null;
  const npEl = id => document.getElementById(id);
  const npClampDim = v => Math.max(16, Math.min(7680, Math.round((parseInt(v, 10) || 16) / 2) * 2));
  function npCompute() {
    if (npAspect === 'custom') return { w: npClampDim(npEl('hm-new-w').value), h: npClampDim(npEl('hm-new-h').value) };
    const base = parseInt(npEl('hm-new-res').value, 10) || 1080;
    const pr = npAspect.split(':').map(Number), a = pr[0], b = pr[1];
    let w, h;
    if (a >= b) { h = base; w = base * a / b; } else { w = base; h = base * b / a; }
    return { w: Math.round(w / 2) * 2, h: Math.round(h / 2) * 2 };
  }
  function npFps() {
    const sel = npEl('hm-new-fps');
    const raw = (sel && sel.value === 'custom') ? (npEl('hm-new-fps-num') || {}).value : (sel ? sel.value : NP_FPS);
    return npClampFps(raw);
  }
  const npClampFps = v => Math.max(1, Math.min(120, parseInt(v, 10) || NP_FPS));
  function npFps60Once(saved) {
    let fresh = false;
    try {
      if (localStorage.getItem(NP_FPS60_KEY)) return;
      localStorage.setItem(NP_FPS60_KEY, '1');
      fresh = localStorage.getItem(NP_FPS60_KEY) === '1';
    } catch (e) { return; }
    if (!fresh || !saved || Number(saved.fps) !== 30) return;
    saved.fps = NP_FPS;
    try { localStorage.setItem(NEWP_KEY, JSON.stringify(saved)); } catch (e) {}
  }
  function npUpdate() {
    const custom = npAspect === 'custom';
    npEl('hm-new-res-row').classList.toggle('hidden', custom);
    npEl('hm-new-custom-size').classList.toggle('hidden', !custom);
    npEl('hm-new-custom-fps').classList.toggle('hidden', npEl('hm-new-fps').value !== 'custom');
    const dlg = npEl('hm-dialog');
    dlg.querySelectorAll('.hm-aspect').forEach(b => { const on = b.dataset.aspect === npAspect; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    dlg.querySelectorAll('.hm-bg-sw').forEach(b => { const on = b.dataset.bg === npBg; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    const s = npCompute();
    npEl('hm-new-size').textContent = s.w + ' × ' + s.h + '  ·  ' + npFps() + ' fps';
    npK3Sync();
  }
  const NP_FX_MS = 640;
  let npFx = null;
  function npFxReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function npFxClear() {
    const f = npFx;
    npFx = null;
    if (!f) return;
    clearTimeout(f.timer);
    f.anims.concat(f.orbAnims).forEach(a => { try { a.cancel(); } catch (e) {} });
    f.nodes.forEach(n => { if (n.parentNode) n.parentNode.removeChild(n); });
    const dlg = document.getElementById('hm-dialog'), card = dlg && dlg.querySelector('.hm-dlg-card');
    if (dlg) { dlg.style.animation = ''; npDlgPaint(dlg, true); }
    if (card) card.style.animation = '';
  }
  function npDlgPaint(dlg, on) {
    dlg.style.background = on ? '' : 'transparent';
    dlg.style.backdropFilter = on ? '' : 'none';
    dlg.style.webkitBackdropFilter = on ? '' : 'none';
  }
  function npFxLand() {
    const f = npFx;
    if (!f) return;
    f.anims.forEach(a => { try { a.cancel(); } catch (e) {} });
    f.anims = [];
    f.nodes.forEach(n => { if (n.parentNode) n.parentNode.removeChild(n); });
    f.nodes = [];
    const dlg = document.getElementById('hm-dialog');
    if (dlg) npDlgPaint(dlg, true);
  }
  function npFxStagger(f, card, from) {
    const kids = Array.prototype.slice.call(card.querySelectorAll('.hm-dlg-title, .hm-dlg-scroll > *, .hm-dlg-actions'));
    kids.slice(0, 14).forEach((k, i) => {
      const s = Math.min(.82, from + i * .035), e = Math.min(1, s + .22);
      f.anims.push(npKf(k, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 0, transform: 'translateY(12px)', offset: s }, { opacity: 1, transform: 'none', offset: e }, { opacity: 1, transform: 'none' }], 'fields'));
    });
  }
  function npKf(el, frames, part, opts) {
    const a = el.animate(frames, Object.assign({ duration: NP_FX_MS, fill: 'both' }, opts || {}));
    a.id = 'np947-C-' + part;
    return a;
  }
  const npBox = (l, t, w, h, r) => ({ left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px', borderRadius: r });
  function npOrbTurns(orb) { return getComputedStyle(orb).position === 'fixed'; }
  function npFxC(f, dlg, card) {
    const O = f.O;
    const ox = O.left + O.width / 2, oy = O.top + O.height / 2;
    const far = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy));
    const circ = rad => 'circle(' + rad + 'px at ' + ox + 'px ' + oy + 'px)';
    const scrim = document.createElement('div');
    scrim.className = 'np-fx np-fx-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    const dcs = getComputedStyle(dlg), blur = dcs.backdropFilter || dcs.webkitBackdropFilter || 'none';
    scrim.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none;';
    scrim.style.backgroundColor = dcs.backgroundColor;
    scrim.style.backgroundImage = dcs.backgroundImage;
    scrim.style.backdropFilter = blur; scrim.style.webkitBackdropFilter = blur;
    dlg.insertBefore(scrim, dlg.firstChild);
    npDlgPaint(dlg, false);
    f.nodes.push(scrim);
    f.anims.push(npKf(scrim, [{ clipPath: circ(0) }, { clipPath: circ(far), offset: .55 }, { clipPath: circ(far) }], 'reveal', { easing: 'cubic-bezier(.3,0,.2,1)' }));
    const ring = document.createElement('div');
    ring.className = 'np-fx np-fx-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.cssText = 'position:fixed;pointer-events:none;border-radius:50%;z-index:211;padding:3px;box-sizing:border-box;background:' + f.orbPaint +
      ';-webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;filter:drop-shadow(0 0 10px rgba(127,212,255,.7));';
    if (lookOn()) { ring.style.background = getComputedStyle(f.orb).backgroundColor; ring.style.filter = 'none'; }
    document.body.appendChild(ring);
    f.nodes.push(ring);
    const R = rad => npBox(ox - rad, oy - rad, rad * 2, rad * 2, '50%');
    f.anims.push(npKf(ring, [Object.assign(R(29), { opacity: 1 }), Object.assign(R(far * .62), { opacity: .9, offset: .45 }), Object.assign(R(far), { opacity: 0, offset: .62 }), Object.assign(R(far), { opacity: 0 })], 'ring', { easing: 'cubic-bezier(.3,0,.2,1)' }));
    f.anims.push(npKf(card, [{ opacity: 0, transform: 'translateY(90px) scale(.92)' }, { opacity: 0, transform: 'translateY(90px) scale(.92)', offset: .22 }, { opacity: 1, transform: 'translateY(-8px) scale(1.01)', offset: .7 }, { opacity: 1, transform: 'none' }], 'card', { easing: 'cubic-bezier(.3,0,.3,1)' }));
    f.orbAnims = npOrbTurns(f.orb) ? [npKf(f.orb, [{ transform: 'translateX(-50%) rotate(0deg)' }, { transform: 'translateX(-50%) rotate(135deg)', offset: .5 }, { transform: 'translateX(-50%) rotate(135deg)' }], 'button', { easing: 'cubic-bezier(.3,0,.2,1)' })] : [];
    npFxStagger(f, card, .45);
  }
  function npEntrance(dlg, orb, O) {
    npFxClear();
    if (npFxReduced() || !orb || !(O && O.width > 0) || !dlg.animate) return;
    const card = dlg.querySelector('.hm-dlg-card');
    if (!card) return;
    dlg.style.animation = 'none'; card.style.animation = 'none';
    const f = npFx = { anims: [], orbAnims: [], nodes: [], O: O, orb: orb, orbPaint: getComputedStyle(orb).backgroundImage };
    npFxC(f, dlg, card);
    f.timer = setTimeout(npFxLand, NP_FX_MS + 40);
  }
  function npDismiss() {
    const dlg = document.getElementById('hm-dialog');
    if (dlg && !dlg.classList.contains('hidden')) dlg.classList.add('hidden');
    if (dlg) FM.modalFocus(dlg, null);
  }
  let np3 = null;
  function np3Build() {
    const card = document.querySelector('#hm-dialog > .hm-dlg-card'), scroll = card && card.querySelector(':scope > .hm-dlg-scroll');
    const acts = card && card.querySelector(':scope > .hm-dlg-actions'), cancel = npEl('hm-cancel'), res = npEl('hm-new-res'), fsel = npEl('hm-new-fps');
    const rows = scroll ? Array.prototype.slice.call(scroll.querySelectorAll(':scope > .hm-aspects')) : [];
    const resRow = npEl('hm-new-res-row'), fRow = fsel && fsel.closest('.hm-fld');
    if (!card || !scroll || !acts || !cancel || !res || !fsel || !rows.length || !resRow || !fRow || fRow.parentNode !== scroll) return;
    const o = np3 = { card: card, rows: rows, nodes: [], open: false };
    const add = (n, parent, before) => { parent.insertBefore(n, before || null); o.nodes.push(n); return n; };
    const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };
    card.classList.add('np3');
    add(hide(el('span', 'np3-grab')), card, card.firstChild);
    if (FM.sheetPull) FM.sheetPull(card, { can: () => card.classList.contains('np3'), close: () => cancel.click() });
    const x = el('button', 'np3-x'); x.type = 'button'; x.setAttribute('aria-label', 'Cancel');
    x.appendChild(hxSvg(['M7 7l10 10M17 7 7 17'], 'np3-ic'));
    x.addEventListener('click', npDismiss);
    add(x, card, scroll);
    const esc = hide(el('span', 'np3-esc')); esc.appendChild(el('kbd', null, 'Esc'));
    add(esc, acts, cancel);
    const pv = hide(el('span', 'np3-pv')); o.pvIn = pv.appendChild(el('i'));
    add(pv, scroll, scroll.firstChild);
    const chips = o.chips = el('div', 'np3-chips');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Aspect ratio');
    add(chips, scroll, rows[0]);
    rows.forEach(r => chips.appendChild(r));
    const sum = o.sum = el('button', 'np3-sum'); sum.type = 'button'; sum.setAttribute('aria-expanded', 'false');
    const tx = el('span', 'np3-tx'); tx.appendChild(el('span', 'np3-k', 'Size, rate, background')); o.sumV = tx.appendChild(el('span', 'np3-v'));
    const ch = el('span', 'np3-ch'); o.sumCh = ch.appendChild(el('span', null, 'Change')); ch.appendChild(hxSvg(['M7 10l5 5 5-5'], 'np3-ic'));
    sum.append(tx, ch);
    sum.addEventListener('click', () => np3Fold(!o.open));
    add(sum, scroll, resRow);
    const pick = (sel, v) => { sel.value = v; sel.dispatchEvent(new Event('change')); };
    const segOf = (label, cls) => { const s = el('div', cls); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label); return s; };
    o.res = el('div', 'np3-row np3-res');
    o.res.appendChild(el('div', 'np3-fl', 'Resolution'));
    const rs = o.res.appendChild(segOf('Resolution', 'np3-seg'));
    Array.prototype.forEach.call(res.options, op => {
      const b = el('button'); b.type = 'button'; b.dataset.v = op.value;
      b.setAttribute('aria-label', op.textContent);
      b.appendChild(np3ResName(op.textContent));
      b.addEventListener('click', () => pick(res, op.value));
      rs.appendChild(b);
    });
    add(o.res, scroll, resRow);
    o.fps = el('div', 'np3-row np3-fps');
    const fl = o.fps.appendChild(el('div', 'np3-fl')); fl.appendChild(el('span', null, 'Frame rate')); o.fpsB = fl.appendChild(el('b'));
    const fr = o.fps.appendChild(el('div', 'np3-fpsrow')), fs = fr.appendChild(segOf('Frame rate', 'np3-seg'));
    Array.prototype.forEach.call(fsel.options, op => {
      const b = el('button', op.value === 'custom' ? 'np3-cus' : null, op.value === 'custom' ? op.textContent : op.value); b.type = 'button'; b.dataset.v = op.value;
      if (op.value !== 'custom') b.setAttribute('aria-label', op.textContent);
      b.addEventListener('click', () => pick(fsel, op.value));
      (op.value === 'custom' ? fr : fs).appendChild(b);
    });
    add(o.fps, scroll, fRow);
  }
  function np3ResName(t) {
    const m = /^(\S+)\s+\((.+)\)$/.exec(t), n = el('span', 'np3-rn');
    if (!m) { n.textContent = t; return n; }
    const tier = el('span', 'np3-rt');
    tier.append(el('span', 'np3-rp', '('), m[2], el('span', 'np3-rp', ')'));
    n.append(el('span', 'np3-rz', m[1]), ' ', tier);
    return n;
  }
  function np3Fold(open) {
    const o = np3;
    if (!o) return;
    o.open = !!open;
    o.card.classList.toggle('np3-open', o.open);
    o.sum.setAttribute('aria-expanded', o.open ? 'true' : 'false');
    o.sumCh.textContent = o.open ? 'Less' : 'Change';
  }
  function np3Off() {
    const o = np3;
    if (!o) return;
    np3 = null;
    const scroll = o.chips.parentNode;
    if (scroll) o.rows.forEach(r => scroll.insertBefore(r, o.chips));
    o.nodes.forEach(n => { if (n.parentNode) n.parentNode.removeChild(n); });
    o.card.classList.remove('np3', 'np3-open');
  }
  function np3BgName() {
    const sw = Array.prototype.find.call(document.querySelectorAll('#hm-dialog .hm-bg-sw'), b => b.dataset.bg === npBg);
    return sw ? (sw.getAttribute('title') || '') : String(npBg).toUpperCase();
  }
  function npK3Sync() {
    const o = np3;
    if (!o) return;
    const s = npCompute(), res = npEl('hm-new-res'), fsel = npEl('hm-new-fps'), custom = npAspect === 'custom';
    const k = Math.min(56 / s.w, 78 / s.h);
    o.pvIn.style.width = Math.max(2, Math.round(s.w * k)) + 'px';
    o.pvIn.style.height = Math.max(2, Math.round(s.h * k)) + 'px';
    o.pvIn.style.background = /^#[0-9a-f]{6}$/i.test(npBg) ? npBg : '';
    o.pvIn.classList.toggle('np3-none', npBg === 'none');
    const shown = sel => { const op = sel.options[sel.selectedIndex]; return op ? op.textContent : ''; };
    const rate = fsel.value === 'custom' ? npFps() + ' fps' : (shown(fsel) || npFps() + ' fps');
    o.sumV.textContent = [custom ? s.w + ' × ' + s.h : shown(res), rate, np3BgName()].join(' · ');
    o.fpsB.textContent = rate;
    o.res.classList.toggle('np3-hide', custom);
    o.res.querySelectorAll('button[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === res.value ? 'true' : 'false'));
    o.fps.querySelectorAll('button[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === fsel.value ? 'true' : 'false'));
  }
  function np3Reveal() {
    const o = np3, c = o && o.chips, a = c && c.querySelector('.hm-aspect.active');
    if (!a || c.scrollWidth <= c.clientWidth + 1) return;
    const room = c.clientWidth - 36;
    if (a.offsetLeft + a.offsetWidth > c.scrollLeft + room) c.scrollLeft = a.offsetLeft + a.offsetWidth - room;
    else if (a.offsetLeft < c.scrollLeft) c.scrollLeft = a.offsetLeft;
  }
  function npK3Open(fsel, fnum) {
    np3Off();
    if (!lookOn()) return;
    fsel.value = String(NP_FPS); fnum.value = NP_FPS;
    np3Build();
    np3Fold(false);
  }
  function npK3Wire() {
    const d = npEl('hm-dialog');
    if (!d) return;
    if (window.MutationObserver) new MutationObserver(() => {
      if (!np3) return;
      if (d.classList.contains('hidden')) np3Off(); else np3Reveal();
    }).observe(d, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('fm-look', () => { if (np3 && !lookOn()) np3Off(); });
  }
  let npDefaultName = '', npAutoFocus = false;
  function newProjectDialog() {
    const dlg = document.getElementById('hm-dialog');
    const orb = document.getElementById('hm-new');
    const orbRect = orb ? orb.getBoundingClientRect() : null;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(NEWP_KEY)) || {}; } catch (e) {}
    npAspect = 'custom';
    npBg = (saved.bg === 'none' || /^#[0-9a-f]{6}$/i.test(saved.bg || '')) ? saved.bg : '#000000';
    npEl('hm-new-res').value = String(saved.res || 1080);
    npEl('hm-new-w').value = saved.w || 1080;
    npEl('hm-new-h').value = saved.h || 1920;
    const fsel = npEl('hm-new-fps'), fnum = npEl('hm-new-fps-num');
    npFps60Once(saved);
    const wantFps = String(saved.fps || NP_FPS);
    let has = false;
    for (let i = 0; i < fsel.options.length; i++) if (fsel.options[i].value === wantFps) has = true;
    if (has) { fsel.value = wantFps; fnum.value = wantFps; }
    else { fsel.value = 'custom'; fnum.value = wantFps; }
    if (/^#[0-9a-f]{6}$/i.test(npBg)) npEl('hm-new-bg').value = npBg;
    const input = npEl('hm-new-name');
    const mine = projectsInGridOrder();
    const taken = new Set(mine.map(p => String(p.name || '').trim().toLowerCase()));
    let nth = mine.length + 1;
    while (taken.has('project ' + nth)) nth++;
    input.value = 'Project ' + nth;
    npDefaultName = input.value;
    input.placeholder = npDefaultName;
    npK3Open(fsel, fnum);
    npUpdate();
    dlg.classList.remove('hidden');
    npEntrance(dlg, orb, orbRect);
    npAutoFocus = true;
    try { FM.modalFocus(dlg, orb); } finally { npAutoFocus = false; }
    const hasKeyboard = !window.matchMedia || matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (hasKeyboard) setTimeout(() => { npAutoFocus = true; try { input.focus(); input.select(); } finally { npAutoFocus = false; } }, 30);
  }
  async function createFromDialog() {
    const dlg = npEl('hm-dialog');
    const name = (npEl('hm-new-name').value || '').trim() || npDefaultName || 'Untitled';
    const s = npCompute(), fps = npFps();
    try { localStorage.setItem(NEWP_KEY, JSON.stringify({ res: npEl('hm-new-res').value, fps: fps, bg: npBg, w: s.w, h: s.h })); } catch (e) {}
    dlg.classList.add('hidden');
    FM.modalFocus(dlg, null);
    if (!(await leaveOk())) return;
    const pid = await FM.projects.create({ name: name, width: s.w, height: s.h, fps: fps, background: npBg === 'none' ? null : npBg, sizePicked: npAspect !== 'custom', editor: newEditor() });
    if (!pid) return;
    FM.home.close({ push: true });
  }

  FM.home = {
    _draftCard: elementDraftCard,
    _emptyState: emptyState,
    init() {
      root = document.getElementById('home-screen');
      if (!root) return;
      grid = root.querySelector('.hm-grid');
      initOverpull();
      const sc = root.querySelector('.hm-scroll');
      if (sc) {
        let lastFade = -1;
        const syncFade = () => {
          const fade = Math.max(0, Math.min(32, Math.round(sc.scrollTop)));
          if (fade !== lastFade) { lastFade = fade; sc.style.setProperty('--hm-scroll-fade', fade + 'px'); }
        };
        sc.addEventListener('scroll', syncFade, { passive: true });
        syncFade();
      }
      root.querySelectorAll('.hm-tab').forEach(b => b.addEventListener('click', () => {
        const changed = tab !== b.dataset.tab;
        if (changed) selected.clear();
        tab = b.dataset.tab; tutsDue = changed && tab === 'tutorials'; render();
        if (b.getAnimations) b.getAnimations().forEach(a => { try { a.cancel(); } catch (e) {} });
        b.classList.remove('hm-tab-pop');
        void b.offsetWidth;
        b.classList.add('hm-tab-pop');
        if (changed) stampCards('restage');
      }));
      root.querySelectorAll('.hm-tab').forEach(b => { const ico = b.querySelector('.hm-tab-ico'); if (ico) ico.insertAdjacentHTML('afterend', FM.tabOnHTML(b.dataset.tab)); });
      FM.tabSlide(root.querySelector('.hm-tabs'), { tab: '.hm-tab', when: () => lookOn() && innerWidth <= 700 });
      document.getElementById('hm-new').addEventListener('click', newFromTab);
      const top = root.querySelector('.hm-top');
      if (top && !document.getElementById('hm-select-btn')) {
        const sb = el('button', 'hm-select-btn', 'Select'); sb.id = 'hm-select-btn';
        sb.addEventListener('click', () => { if (selectMode) exitSelect(); else enterSelect(); });
        top.querySelector('.hm-top-actions').appendChild(sb);
      }
      if (top && !document.getElementById('hm-settings-btn')) {
        const cg = el('button', 'hm-search-btn', ''); cg.id = 'hm-settings-btn';
        cg.setAttribute('aria-label', 'Settings'); cg.title = 'Settings';
        cg.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
        cg.addEventListener('click', () => { if (FM.cogTurn) FM.cogTurn(cg); if (FM.settings) (FM.settings.toggle || FM.settings.open)(); });
        top.prepend(cg);
      }
      const profileBtn = document.getElementById('hm-profile-btn');
      if (profileBtn) profileBtn.addEventListener('click', openHomeProfileMenu);
      initHomePhoto();
      window.addEventListener('fm:profile-change', refreshHomeProfile);
      window.addEventListener('storage', e => { if (e.key === 'fm.profile') refreshHomeProfile(); });
      refreshHomeProfile();
      if (FM.settings) FM.settings.onChange(() => { if (FM.home.isOpen()) render(); });
      window.addEventListener('fm-look', () => { if (FM.home.isOpen()) render(); });
      if (window.matchMedia) {
        const sideMq = matchMedia(SIDE_MQ), sideFit = () => { if (FM.home.isOpen()) renderSide(); };
        if (sideMq.addEventListener) sideMq.addEventListener('change', sideFit); else if (sideMq.addListener) sideMq.addListener(sideFit);
      }
      const sBtn = document.getElementById('hm-search-btn'), sInp = document.getElementById('hm-search-input');
      if (sBtn && sInp) {
        sBtn.addEventListener('click', () => toggleSearch());
        let sTimer = null;
        sInp.addEventListener('input', () => {
          clearTimeout(sTimer);
          sTimer = setTimeout(() => { query = sInp.value.trim(); render(); }, 110);
        });
        sInp.addEventListener('keydown', e => {
          if (e.key === 'Escape') { e.preventDefault(); toggleSearch(false); }
          else if (e.key === 'Enter') { e.preventDefault(); sInp.blur(); }
        });
        const pcSearch = () => lookOn() && FM.home.isOpen() && !!(window.matchMedia && matchMedia('(min-width: 701px)').matches);
        document.addEventListener('keydown', e => {
          if ((e.key !== '/' && e.key !== 'Escape') || e.ctrlKey || e.metaKey || e.altKey || !pcSearch()) return;
          const t = e.target, tag = t && t.tagName, bar = document.getElementById('hm-searchbar');
          if (!bar || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
          if (document.querySelector('#hm-dialog:not(.hidden), #hm-libnew:not(.hidden), #hm-reframe:not(.hidden), .tut-reader') || (FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen()) || (FM.settings && FM.settings.isOpen && FM.settings.isOpen())) return;
          const open = !bar.classList.contains('hidden');
          if (e.key === '/' && !open) { e.preventDefault(); toggleSearch(true); }
          else if (e.key === 'Escape' && open && !selectMode) { e.preventDefault(); toggleSearch(false); }
        });
        sInp.addEventListener('blur', () => setTimeout(() => {
          const bar = document.getElementById('hm-searchbar');
          if (pcSearch() && bar && !bar.classList.contains('hidden') && document.activeElement !== sInp && !sInp.value.trim()) toggleSearch(false);
        }, 160));
        const clr = document.getElementById('hm-search-clear');
        if (clr) clr.addEventListener('click', () => {
          sInp.value = ''; query = '';
          render(); sInp.focus();
        });
      }
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented || !selectMode || !FM.home.isOpen()) return;
        const t = e.target, tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
        if (hxNow || document.querySelector('#hm-dialog:not(.hidden), #hm-libnew:not(.hidden), #hm-reframe:not(.hidden), .tut-reader') || (FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen()) || (FM.settings && FM.settings.isOpen && FM.settings.isOpen())) return;
        e.preventDefault();
        exitSelect();
      });
      dlgEsc = e => { const d = document.getElementById('hm-dialog'); if (e.key === 'Escape' && d && !d.classList.contains('hidden')) { e.preventDefault(); npDismiss(); } };
      document.addEventListener('keydown', dlgEsc);
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && lnIsOpen()) { e.preventDefault(); lnClose(); } });
      let npDownOnScrim = false;
      document.getElementById('hm-dialog').addEventListener('pointerdown', e => { npDownOnScrim = !!(e.target && e.target.id === 'hm-dialog'); });
      document.getElementById('hm-dialog').addEventListener('click', e => {
        const began = npDownOnScrim; npDownOnScrim = false;
        if (began && e.target && e.target.id === 'hm-dialog') npDismiss();
      });
      if (window.MutationObserver) new MutationObserver(() => {
        const d = document.getElementById('hm-dialog');
        if (npFx && d && d.classList.contains('hidden')) npFxClear();
      }).observe(document.getElementById('hm-dialog'), { attributes: true, attributeFilter: ['class'] });
      npK3Wire();
      const dlg = document.getElementById('hm-dialog');
      dlg.querySelectorAll('.hm-aspect').forEach(b => b.addEventListener('click', () => { npAspect = b.dataset.aspect; npUpdate(); }));
      dlg.querySelectorAll('.hm-bg-sw').forEach(b => b.addEventListener('click', () => {
        npBg = b.dataset.bg;
        if (/^#[0-9a-f]{6}$/i.test(npBg)) npEl('hm-new-bg').value = npBg;
        npUpdate();
      }));
      npEl('hm-new-bg').addEventListener('input', () => { npBg = npEl('hm-new-bg').value; npUpdate(); });
      npEl('hm-new-res').addEventListener('change', npUpdate);
      npEl('hm-new-fps').addEventListener('change', npUpdate);
      ['hm-new-w', 'hm-new-h', 'hm-new-fps-num'].forEach(id => { const inp = npEl(id); if (inp) inp.addEventListener('input', npUpdate); });
      if (FM.boxSays) {
        ['hm-new-w', 'hm-new-h'].forEach(id => FM.boxSays(npEl(id), () => npClampDim(npEl(id).value)));
        FM.boxSays(npEl('hm-new-fps-num'), () => npClampFps(npEl('hm-new-fps-num').value));
      }
      npEl('hm-new-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); createFromDialog(); } });
      npEl('hm-new-name').addEventListener('focus', () => { const f = npEl('hm-new-name'); if (!npAutoFocus && npDefaultName && f.value === npDefaultName) f.value = ''; });
      npEl('hm-new-name').addEventListener('blur', () => { const f = npEl('hm-new-name'); if (npDefaultName && !f.value.trim()) f.value = npDefaultName; });
      npEl('hm-new-name').addEventListener('pointerdown', () => { const f = npEl('hm-new-name'); if (npDefaultName && f.value === npDefaultName) f.value = ''; });
      dlg.querySelector('#hm-create').addEventListener('click', createFromDialog);
      dlg.querySelector('#hm-cancel').addEventListener('click', npDismiss);
      document.addEventListener('input', e => {
        const t = e.target;
        if (t && (t.id === 'proj-name' || t.id === 'proj-name-m' || t.id === 'proj-name-s' || t.id === 'proj-name-t') && document.body.classList.contains('lib-edit')) {
          setTimeout(() => { if (FM.scene && FM.scene.project) libBarName(FM.scene.project.name); }, 0);
        }
      }, true);
      libEditSync();
    },
    open() {
      if (!root) return;
      refreshHomeProfile();
      endPush(false);
      if (FM.pause) FM.pause(); else FM.playing = false;
      if (FM.groupContext && FM.exitGroup) FM.exitGroup(true);
      if (FM.viewport) FM.viewport.reset();
      if (FM.textEdit) FM.textEdit.stop();
      if (FM.drawTool && FM.drawTool._stop) FM.drawTool._stop();
      if (FM.notepad && FM.notepad.isOpen && FM.notepad.isOpen()) FM.notepad.close({ now: true });
      if (FM.sfx && FM.sfx.close) FM.sfx.close();
      FM.projects.touchCurrent(false, true);
      const draftingElement = !!(FM.scene && FM.scene.project && FM.scene.project.ofElement);
      const draftingTemplate = !!(FM.scene && FM.scene.project && FM.scene.project.ofTemplate);
      const startedNew = libNewKind();
      const startedName = startedNew ? (String(FM.scene.project.name || '').trim() || 'it') : '';
      if (selectMode) { selectMode = false; selected.clear(); }
      const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!introShown && !reduce) { introShown = true; armIntro(); }
      tab = 'projects';
      toggleSearch(false);
      if (FM.projects.migrateThumbs) FM.projects.migrateThumbs().then(() => { if (root && !root.classList.contains('hidden')) render(); });
      if (draftingElement && FM.elements && FM.elements.commitDraft) {
        FM.elements.commitDraft().then((ok) => {
          tab = 'elements';
          if (!ok && FM.toast) FM.toast('Could not save that edit back to the element. Your work is kept as a draft under Elements', 4600);
          if (root && !root.classList.contains('hidden')) render();
        }).catch(() => {});
      }
      if (draftingTemplate && FM.templates && FM.templates.commitDraft) {
        FM.templates.commitDraft().then((ok) => {
          tab = 'templates';
          if (!ok && FM.toast) FM.toast('Could not save that edit back to the template. Your work is kept as a draft under Templates', 4600);
          if (root && !root.classList.contains('hidden')) render();
        }).catch(() => {});
      }
      if (startedNew) {
        const store = startedNew === 'element' ? FM.elements : FM.templates;
        const a = startedNew === 'element' ? 'an element' : 'a template', tabName = startedNew === 'element' ? 'Elements' : 'Templates';
        store.commitNew().then((res) => {
          if (!res) return;
          tab = startedNew === 'element' ? 'elements' : 'templates';
          if (FM.toast) {
            if (res === 'saved') FM.toast('Saved “' + startedName + '” as ' + a, 3200);
            else if (res === 'empty') FM.toast('Nothing was added, so no ' + startedNew + ' was made', 3200);
            else FM.toast('Could not save that as ' + a + '. Your work is kept as a draft under ' + tabName, 4600);
          }
          if (root && !root.classList.contains('hidden')) render();
        }).catch(() => {});
      }
      render();
      root.classList.remove('hidden');
      if (hasOpened) startPop();
      hasOpened = true;
      captureThumbSoon();
      document.body.classList.add('home-open');
      try { localStorage.setItem('fm.view', 'home'); } catch (e) {}
    },
    close(opts) {
      if (!root) return;
      if (FM.contextMenu && FM.contextMenu.hide) FM.contextMenu.hide();
      const push = !!(opts && opts.push) && !root.classList.contains('hidden');
      document.getElementById('hm-dialog').classList.add('hidden');
      FM.modalFocus(document.getElementById('hm-dialog'), null);
      lnClose(true);
      rfClose();
      document.body.classList.remove('home-open');
      if (push) {
        closing = startPush(opts.lead, !!(opts && opts.wait));
      } else {
        endPush(false);
        root.classList.add('hidden');
      }
      const onward = push && closing && !!(opts && opts.wait);
      if (!onward) mediaBack();
      if (!onward && FM.requestRender) FM.requestRender();
      libEditSync();
      try { localStorage.setItem('fm.view', 'editor'); } catch (e) {}
      if (FM.collab && FM.collab.ui && FM.collab.ui.afterHomeClose) { try { FM.collab.ui.afterHomeClose(); } catch (e) {} }
      if (FM.storage && FM.storage.sayLost && !(opts && opts.wait)) FM.storage.sayLost();
    },
    armPushIn() { return armPushIn(); },
    abortPush() { abortPush(); },
    pushWillRun() { return pushAllowed(); },
    isOpen() { return !!root && !root.classList.contains('hidden') && !closing; },
    refresh() { if (root && !root.classList.contains('hidden')) render(); },
    _splashIsUp: splashIsUp,
    _armIntro: armIntro,
    _openProject: openProject,
    _named: named,
    _waits: WAIT,
    get _pushAllowed() { return pushAllowed; },
    set _pushAllowed(fn) { pushAllowed = fn; },
    _grain: { tile: STATIC_PX, tiles: STATIC_TILES },
  };
  FM.home._render = function (which) { if (which) tab = which; render(); };
  FM.home.showTab = function (which) {
    if (which !== 'projects' && which !== 'templates' && which !== 'elements' && which !== 'tutorials') return;
    if (!root || root.classList.contains('hidden')) return;
    if (tab !== which) selected.clear();
    tab = which;
    render();
  };
  FM.home.refreshProfilePhoto = loadHomePhoto;
  FM.home._reframe = function () { return rf ? { cx: rf.f.cx, cy: rf.f.cy, s: rf.f.s, D: rfGeom().D, W: rf.W, H: rf.H } : null; };
  FM.home.templateFileMessage = templateFileMessage;
  FM.home._selectionState = selectionState;
  FM.home._setSelection = setSelectionForTest;
  FM.home._projectCard = projectCard;
  FM.home._pin = function (id, on, t) { t = t || 'projects'; if (isPinned(t, id) !== !!on) togglePin(t, id); return isPinned(t, id); };
  FM.home._templateCard = templateCard;
  FM.home._elementCard = elementCard;
  FM.home._draftCard = elementDraftCard;

})(window.FM);
