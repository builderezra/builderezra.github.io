window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function isPhone() { return window.matchMedia('(max-width: 700px)').matches; }

  function init() {
    var insp = document.getElementById('inspector-panel');
    var btn = document.getElementById('insp-toggle');
    if (!insp || !btn) return;
    function penMark() {
      var d = (FM.newLook && FM.newLook.on && FM.newLook.on() && FM.drawnIcon) ? FM.drawnIcon('pen', 'insp-pen') : null;
      if (d) { d.setAttribute('width', '24'); d.setAttribute('height', '24'); d.setAttribute('data-em', 'pen'); btn.textContent = ''; btn.appendChild(d); btn.setAttribute('aria-label', 'Inspector'); }
      else if (btn.querySelector('svg[data-em="pen"]')) { btn.textContent = '✎'; btn.removeAttribute('aria-label'); }
    }
    penMark();
    window.addEventListener('fm-look', penMark);
    var grab = document.createElement('button');
    grab.id = 'insp-grab';
    grab.type = 'button';
    grab.setAttribute('aria-label', 'Close inspector');
    grab.innerHTML = '<span class="grab-bar"></span>';
    insp.insertBefore(grab, insp.firstChild);

    function open() { insp.classList.add('open'); btn.classList.add('on'); document.body.classList.add('insp-open'); }
    function close() { insp.classList.remove('open', 'sm-sheet'); btn.classList.remove('on'); document.body.classList.remove('insp-open'); if (document.body.classList.contains('n-hug')) hugOff(); }
    function toggle() { insp.classList.contains('open') ? dismiss() : open(); }
    var lastSyncKey = null;
    var userClosed = false;
    function dismiss() { userClosed = true; close(); }
    function syncEditingClass() {
      if (FM.syncSelectionChrome) FM.syncSelectionChrome();
    }
    function syncSheet() {
      if (!isPhone()) return;
      syncEditingClass();
      var id = (FM.scene && FM.scene.selectedId) || null;
      var ids = (FM.selectionIds ? FM.selectionIds() : []) || [];
      var multi = ids.length > 1 || !!FM.selectMode;
      var has = !!id || ids.length > 0;
      var key = multi ? 'multi:' + ids.length : id;
      if (key !== lastSyncKey) { userClosed = false; lastSyncKey = key; }
      if (!has && FM.simpleTools && FM.simpleTools.projectPanel && FM.simpleTools.projectPanel()) {
        if (userClosed) return;
        if (!insp.classList.contains('open')) { if (FM.mobile && FM.mobile.closeAdd) FM.mobile.closeAdd(); open(); }
        dockSheet();
        return;
      }
      if (!has) { fltDrop(); insp.style.top = ''; insp.style.maxHeight = ''; close(); userClosed = false; return; }
      if (FM.simpleTools && FM.simpleTools.sheetHeld && FM.simpleTools.sheetHeld(id)) { insp.style.top = ''; insp.style.maxHeight = ''; close(); return; }
      if (FM.selectMode && ids.length === 1) { insp.style.top = ''; insp.style.maxHeight = ''; close(); return; }
      if (FM._sheetSuppressFor) {
        if (!multi && FM._sheetSuppressFor === id) return;
        FM._sheetSuppressFor = null;
      }
      if (userClosed) return;
      if (!insp.classList.contains('open')) { if (FM.mobile && FM.mobile.closeAdd) FM.mobile.closeAdd(); open(); }
      if (multi) { insp.style.top = ''; insp.style.maxHeight = ''; }
      else { syncClipName(); dockSheet(); }
    }
    function makeSwipeDown(panel, grabEl, dismiss, getScrollEl, keepsPull) {
      var startY = 0, startX = 0, lastY = 0, lastT = 0, vy = 0, active = false, claimed = false, pid = null, h = 0, hadAnim = false;
      var grabbed = false, led = false, ledT = 0, downEl = null;
      var slip = keepsPull ? 9 : 6;
      function atTop() { if (!getScrollEl) return true; var s = getScrollEl(); return !s || s.scrollTop <= (keepsPull ? 1 : 0); }
      function onDown(e) {
        if (led || (active && e.isPrimary)) settle(null, true);
        if (active) return;
        if (!isPhone() || !panel.classList.contains('open')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        var onGrab = grabEl && (e.target === grabEl || grabEl.contains(e.target));
        if (!onGrab && !atTop()) return;
        if (!onGrab && e.target.closest && e.target.closest('.fx-m6r-hit')) return;
        for (var own = onGrab ? null : e.target; own && own !== panel && own.nodeType === 1; own = own.parentElement) if (getComputedStyle(own).touchAction === 'none') return;
        if (!onGrab && e.target.closest && e.target.closest('.mt-trackpad, .mt-dial-ring, .mt-scrub, .mt-vbox-val, .fx-scrub, .fx-grip, .es-canvas, .ge-canvas, .cw-canvas, input, textarea, select')) return;
        active = true; claimed = false; pid = e.pointerId; grabbed = !!onGrab; downEl = e.target;
        startY = lastY = e.clientY; startX = e.clientX; lastT = e.timeStamp; vy = 0;
        h = panel.getBoundingClientRect().height || 1; panel._swiped = false;
      }
      function onMove(e) {
        if (!active || e.pointerId !== pid || closedUnder()) return;
        if (!claimed && FM._fxReordering) { active = false; return; }
        var dy = e.clientY - startY, dx = e.clientX - startX;
        if (!claimed) {
          if (dy < -4) { active = false; return; }
          if (dy > slip && dy > Math.abs(dx)) claim();
          else return;
        }
        if (e.cancelable) e.preventDefault();
        follow(e.clientY, e.timeStamp);
      }
      function closedUnder() {
        if (!keepsPull || panel.classList.contains('open')) return false;
        active = claimed = led = hadAnim = false; clearTimeout(ledT);
        try { panel.releasePointerCapture(pid); } catch (_) {}
        return true;
      }
      function claim() {
        claimed = true; panel.style.transition = 'none';
        hadAnim = panel.style.animationName === 'none' || (getComputedStyle(panel).animationName || 'none') !== 'none';
        panel.style.animation = 'none';
        try { panel.setPointerCapture(pid); } catch (_) {}
      }
      function follow(y, now) {
        var ddt = now - lastT; if (ddt > 0) vy = (y - lastY) / ddt; lastY = y; lastT = now;
        panel.style.transform = 'translateY(calc(var(--insp-drop, 0px) + ' + Math.max(0, y - startY) + 'px))';
      }
      function settle(e, aborted, at) {
        if (!active || (e && e.pointerId !== pid) || closedUnder()) return;
        if ((e ? e.timeStamp : at) - lastT > 80) vy = 0;
        var wasClaimed = claimed; active = false; claimed = false; led = false; clearTimeout(ledT);
        try { panel.releasePointerCapture(pid); } catch (_) {}
        panel.style.transition = '';
        panel.style.transform = '';
        if (wasClaimed && !hadAnim) panel.style.animation = '';
        hadAnim = false;
        if (!wasClaimed || aborted) return;
        panel._swiped = true;
        if ((lastY - startY) > 0.33 * h || vy > 0.5) dismiss(Math.max(0, lastY - startY));
      }
      function onTouchMove(e) {
        if (led) { lead(e); return; }
        if (!active || !e.cancelable || !getScrollEl()) return;
        if (!claimed) {
          var f = e.touches.length === 1 ? e.touches[0] : null, dy = f ? f.clientY - startY : 0;
          if (!(dy > slip && dy > Math.abs(f.clientX - startX))) return;
        }
        e.preventDefault();
      }
      function onCancel(e) {
        if (!keepsPull || !active || led || e.pointerId !== pid || e.pointerType === 'mouse' || !getScrollEl() || !(grabbed || atTop())) { settle(e, true); return; }
        led = true; ledSoon();
      }
      function ledSoon() {
        clearTimeout(ledT);
        ledT = setTimeout(function () { if (!led || closedUnder()) return; if (downEl && downEl.isConnected) ledSoon(); else settle(null, true); }, 1000);
      }
      function lead(e) {
        if (closedUnder()) return;
        var f = e.touches.length === 1 ? e.touches[0] : null, dy = f ? f.clientY - startY : 0;
        if (!f || !(claimed || (dy > 6 && dy > Math.abs(f.clientX - startX)))) { settle(null, true); return; }
        if (!claimed) claim();
        follow(f.clientY, e.timeStamp); ledSoon();
      }
      panel.addEventListener('pointerdown', onDown);
      if (keepsPull) panel.addEventListener('touchmove', onTouchMove, { passive: false });
      if (keepsPull) ['touchend', 'touchcancel'].forEach(function (t) { panel.addEventListener(t, function (ev) { if (led) settle(null, t === 'touchcancel', ev.timeStamp); }, { passive: true }); });
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', settle);
      window.addEventListener('pointercancel', onCancel);
    }

    btn.addEventListener('click', toggle);
    grab.addEventListener('click', function () { if (insp._swiped) { insp._swiped = false; return; } dismiss(); });
    makeSwipeDown(insp, grab, function () { if (isPhone() && document.body.classList.contains('m-editing')) FM.selectLayer(null); else dismiss(); },
      function () { return (insp.classList.contains('sm-sheet') && document.getElementById('inspector')) || insp; });
    if (FM.inspector && typeof FM.inspector.refresh === 'function') {
      var origInspRefresh = FM.inspector.refresh;
      FM.inspector.refresh = function () {
        var at = isPhone() && insp.classList.contains('open') ? insp.scrollTop : 0, was = at ? FM.inspector.page() : '';
        var r = origInspRefresh.apply(this, arguments);
        pageNew = at > 0 && FM.inspector.page() !== was;
        var keep = at > 0 && !pageNew;
        if (keep && insp.scrollTop !== at) insp.scrollTop = at;
        syncSheet();
        pageNew = false;
        var got = keep ? insp.scrollTop : 0;
        if (keep && got < at) Promise.resolve().then(function () { if (insp.scrollTop === got) insp.scrollTop = at; });
        return r;
      };
    }
    if (typeof FM.selectLayer === 'function') {
      var orig = FM.selectLayer;
      FM.selectLayer = function (id) {
        var r = orig.apply(this, arguments);
        if (isPhone() && id) requestAnimationFrame(dockSheet);
        return r;
      };
    }
    var clipNameM = document.getElementById('clip-name-m');
    var mDup = document.getElementById('m-dup');
    var mDel = document.getElementById('m-del');
    function curLayer() { return FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; }
    function syncClipName() { var L = curLayer(); if (clipNameM && L && document.activeElement !== clipNameM) clipNameM.value = L.name || ''; }
    if (clipNameM) {
      FM.nameField(clipNameM, function () { return FM.layerNamer(curLayer(), function () { if (FM.layersPanel) FM.layersPanel.refresh(); }); });
    }
    if (mDup) mDup.addEventListener('click', function () {
      var L = curLayer(); if (!L) return;
      var r = mDup.getBoundingClientRect();
      if (FM.openParentPicker) FM.openParentPicker(L, Math.min(r.left - 60, window.innerWidth - 250), r.bottom + 6, { from: r, opener: mDup });
    });
    var mMore = document.getElementById('m-more');
    if (mMore) mMore.addEventListener('click', function () {
      var L = curLayer(); if (!L || !FM.contextMenu || !FM.layerMenuItems) return;
      var r = mMore.getBoundingClientRect();
      FM.contextMenu.show(Math.max(8, r.right - 230), r.bottom + 6, FM.layerMenuItems(L), { from: r, opener: mMore });
    });
    if (mDel) mDel.addEventListener('click', function () {
      if (FM.deleteRefused && FM.deleteRefused()) return;
      var ids = FM.selectionIds ? FM.selectionIds() : [];
      if (ids.length > 1 && FM.deleteSelected) { FM.deleteSelected(); return; }
      var L = curLayer(); if (L && FM.deleteLayer) FM.deleteLayer(L.id);
    });
    var mGroup = document.getElementById('m-group');
    if (mGroup) mGroup.addEventListener('click', function () { if (FM.groupSelection) FM.groupSelection(); });
    var mMask = document.getElementById('m-maskgroup');
    if (mMask) mMask.addEventListener('click', function () { if (FM.groupSelection) FM.groupSelection({ mask: true }); });
    function sheetLine() {
      if (!isPhone()) return 0;
      if (document.body.classList.contains('n-hug') && typeof hugOff === 'function') hugOff();
      var st = document.getElementById('stage'); return st ? Math.max(0, Math.round(st.getBoundingClientRect().bottom)) : 0;
    }
    var HUG_390 = 844 * 0.40, HUG_MS = 320, HUG_EASE = 'cubic-bezier(.2,.8,.2,1)', hugAnim = null;
    function hugLook() {
      var look = (FM.newLook && FM.newLook.on) ? FM.newLook.on() : '';
      return !!look && isPhone() && !(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
    }
    function hugLeast(H, room) {
      var F = insp.querySelector('.vol-fmute'), least = insp.querySelector('.mt-rail-right > .mt-mode, .beat-cut') ? 198 : HUG_390;
      if (F) least = Math.max(198, Math.floor(room - (F.getBoundingClientRect().bottom - insp.getBoundingClientRect().top) - (parseFloat(getComputedStyle(F).scrollMarginBottom) || 0)));
      return Math.min(HUG_390, H * 0.40, least);
    }
    function hugRefit() {
      var vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
      try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
      if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
      try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    }
    function hugOff() {
      if (mo) { if (moWanted()) return false; moDrop(!insp.classList.contains('open')); }
      hugRun = null; hugStopAll();
      if (!document.body.classList.contains('n-hug')) return false;
      lentEnd();
      document.body.classList.remove('n-hug');
      var app = document.getElementById('app'); if (app) app.style.removeProperty('--n-stage-h');
      hugRefit();
      return true;
    }
    function hugMove(from, to) {
      if (hugAnim) { try { hugAnim.cancel(); } catch (e) {} hugAnim = null; }
      insp.style.top = to + 'px';
      if (!insp.animate || document.hidden || !insp.classList.contains('open') || !(from > 0) || from >= window.innerHeight - 1 || Math.abs(from - to) <= 1) return;
      var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (calm) hugAnim = insp.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      else {
        var hi = Math.min(from, to);
        insp.style.top = hi + 'px';
        hugAnim = insp.animate([{ transform: 'translateY(' + (from - hi) + 'px)' }, { transform: 'translateY(' + (to - hi) + 'px)' }], { duration: HUG_MS, easing: HUG_EASE, fill: 'forwards' });
      }
      hugAnim.id = 'insp-hug-move';
    }
    var hugPics = [];
    function hugPicStop() { var a = hugPics; hugPics = []; a.forEach(function (x) { try { x.cancel(); } catch (e) {} }); }
    function hugPicAnim(k0, k1, fill) {
      hugPicStop();
      var cw = document.getElementById('canvas-wrap'), pv = document.getElementById('preview');
      if (!cw || !pv || !pv.animate) return;
      var px = pv.offsetLeft, py = pv.offsetTop, I = { tx: 0, ty: 0, s: 1 };
      var plain = function (k) { return k ? 'translate(' + k.tx + 'px,' + k.ty + 'px) scale(' + k.s + ')' : 'none'; };
      Array.prototype.forEach.call(cw.children, function (ch) {
        if (!ch.animate) return;
        var cs = getComputedStyle(ch), own = cs.transform, oX = px - ch.offsetLeft, oY = py - ch.offsetTop, f0, f1;
        if (!own || own === 'none') {
          var o = oX + 'px ' + oY + 'px';
          f0 = { transformOrigin: o, transform: plain(k0) }; f1 = { transformOrigin: o, transform: plain(k1) };
        } else {
          if (!/^matrix\(/.test(own)) return;
          var O = String(cs.transformOrigin || '').split(' '), ox = parseFloat(O[0]) || 0, oy = parseFloat(O[1]) || 0;
          var full = function (k) {
            k = k || I;
            return 'translate(' + oX + 'px,' + oY + 'px) translate(' + k.tx + 'px,' + k.ty + 'px) scale(' + k.s + ') translate(' + (-oX) + 'px,' + (-oY) + 'px) ' +
              'translate(' + ox + 'px,' + oy + 'px) ' + own + ' translate(' + (-ox) + 'px,' + (-oy) + 'px)';
          };
          f0 = { transformOrigin: '0px 0px', transform: full(k0) }; f1 = { transformOrigin: '0px 0px', transform: full(k1) };
        }
        var dot = (!own || own === 'none') && ch.classList && ch.classList.contains('anchor-dot');
        var a = dot ? hugKeepDot(ch, k0, k1, fill, oX, oY) : ch.animate([f0, f1], { duration: HUG_MS, easing: HUG_EASE, fill: fill || 'none' });
        a.id = 'insp-hug-pic'; hugPics.push(a);
        if (ch.id === 'select-box') hugKeepHandles(ch, k0, k1, fill);
      });
    }
    function hugKeepDot(ch, k0, k1, fill, oX, oY) {
      var A = k0 || { tx: 0, ty: 0, s: 1 }, B = k1 || { tx: 0, ty: 0, s: 1 }, dx = ch.offsetWidth / 2 - oX, dy = ch.offsetHeight / 2 - oY, fr = [];
      for (var i = 0; i <= 8; i++) {
        var p = i / 8, s = A.s + (B.s - A.s) * p, tx = A.tx + (B.tx - A.tx) * p, ty = A.ty + (B.ty - A.ty) * p;
        fr.push({ offset: p, transformOrigin: oX + 'px ' + oY + 'px', transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ') translate(' + dx + 'px,' + dy + 'px) scale(' + (1 / s) + ') translate(' + (-dx) + 'px,' + (-dy) + 'px)' });
      }
      return ch.animate(fr, { duration: HUG_MS, easing: HUG_EASE, fill: fill || 'none' });
    }
    function hugKeepHandles(box, k0, k1, fill) {
      var s0 = k0 ? k0.s : 1, s1 = k1 ? k1.s : 1;
      if (!(s0 > 0 && s1 > 0) || (Math.abs(s0 - 1) < 0.002 && Math.abs(s1 - 1) < 0.002)) return;
      Array.prototype.forEach.call(box.querySelectorAll(':scope > .sb-handle'), function (h) {
        if (!h.animate) return;
        var vz = parseFloat(getComputedStyle(h).scale);
        if (!(vz > 0)) vz = 1;
        var fr = [];
        for (var i = 0; i <= 8; i++) { var p = i / 8; fr.push({ offset: p, scale: String(vz / (s0 + (s1 - s0) * p)) }); }
        var a = h.animate(fr, { duration: HUG_MS, easing: HUG_EASE, fill: fill || 'none' });
        a.id = 'insp-hug-pic'; hugPics.push(a);
      });
    }
    var pcPic = null;
    function pcPicRect() {
      var cw = pcPic && document.getElementById('canvas-wrap');
      if (!cw) return null;
      var W = cw.getBoundingClientRect();
      return new DOMRect(W.left + pcPic.dx, W.top + pcPic.dy, pcPic.w, pcPic.h);
    }
    function lentEnd() { var p = pcPic; pcPic = null; if (p) p.parts.forEach(function (a) { try { a.cancel(); } catch (e) {} }); return !!p; }
    function hugMarkScale() {
      var r = hugRun && hugCvRect ? hugCvRect : pcPicRect();
      if (!r || !(r.width > 0)) return 1;
      var pv = document.getElementById('preview');
      var w = pv ? pv.getBoundingClientRect().width : 0;
      return w > 0 ? w / r.width : 1;
    }
    function hugWhole() { return FM.fxB4r.picBox(); }
    function hugK(X, L, P) {
      var vs = (FM.viewport && FM.viewport.scale) || 1, s = X.width / L.width, tx = (X.left + s * (P.left - L.left) - P.left) / vs, ty = (X.top + s * (P.top - L.top) - P.top) / vs;
      return (Math.abs(s - 1) < 0.002 && Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) ? null : { tx: tx, ty: ty, s: s };
    }
    function hugPic(r0) {
      hugPicStop();
      var pv = document.getElementById('preview');
      if (!pv || !r0 || document.hidden) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var P = pv.getBoundingClientRect(), L = hugWhole(), k = L && hugK(r0, L, P);
      if (!k) return;
      hugPicAnim(k, null, 'none');
      if (hugPics.length) hugCvRect = P;
    }
    function hugBelow(top0, mr) {
      var tracks = document.getElementById('tl-tracks');
      var rows = tracks ? tracks.querySelectorAll('.track-row') : [];
      if (!rows.length) return Math.max(0, top0 - mr.bottom);
      var own = null;
      for (var i = 0; i < rows.length && !own; i++) if (rows[i].querySelector(':scope > .track-head.primary')) own = rows[i];
      var tr = tracks.getBoundingClientRect(), cs = getComputedStyle(tracks);
      var tlp = document.getElementById('timeline-panel'), tf = tlp ? getComputedStyle(tlp).transform : 'none', ty = 0;
      if (tf && tf !== 'none' && typeof DOMMatrixReadOnly === 'function') { try { ty = new DOMMatrixReadOnly(tf).m42 || 0; } catch (e) { ty = 0; } }
      var sc = document.getElementById('timeline'), sy = sc ? sc.scrollTop : 0;
      var listTop = tr.top - ty + sy + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.paddingTop) || 0);
      var h = (own || rows[0]).getBoundingClientRect().height;
      return Math.max(0, Math.round(listTop + h + 6 - mr.bottom));
    }
    function lineSheetOpen() {
      if (document.body.classList.contains('aic-open')) return true;
      return ['fx-browser', 'afx-browser', 'el-browser'].some(function (id) { var e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; });
    }
    var hugRun = null, hugTl = null;
    var hugCvRect = null;
    function hugStopAll() {
      if (hugAnim) { try { hugAnim.cancel(); } catch (e) {} hugAnim = null; }
      if (hugTl) { try { hugTl.cancel(); } catch (e) {} hugTl = null; }
      hugPicStop();
      hugCvRect = null;
    }
    function hugCommit(run) {
      if (!run || hugRun !== run) return;
      hugRun = null;
      hugStopAll();
      if (run.shrink) {
        var app = document.getElementById('app');
        if (app) app.style.setProperty('--n-stage-h', run.S + 'px');
        hugRefit();
      }
      insp.style.top = run.top + 'px';
    }
    function hugWhenDone(run, parts) {
      hugRun = run;
      if (!parts.length) { hugCommit(run); return; }
      Promise.all(parts.map(function (a) { return a.finished.catch(function () {}); })).then(function () { hugCommit(run); });
    }
    function hugTlAnim(k0, k1, fill) {
      var tl = document.getElementById('timeline-panel');
      if (!tl || !tl.animate || Math.abs(k0 - k1) <= 0.5) return null;
      var a = tl.animate([{ transform: 'translateY(' + k0 + 'px)' }, { transform: 'translateY(' + k1 + 'px)' }], { duration: HUG_MS, easing: HUG_EASE, fill: fill || 'none' });
      a.id = 'insp-hug-tl';
      return a;
    }
    function hugPicTo(rL, P, rA, rB) {
      hugPicStop();
      if (!rL || !P || !rA || !rB) return;
      var k0 = hugK(rA, rL, P), k1 = hugK(rB, rL, P);
      if (!k0 && !k1) return;
      hugPicAnim(k0, k1, 'forwards');
    }
    function hugDock(top0, cur) {
      if (!hugLook() || lineSheetOpen()) { hugOff(); return false; }
      var app = document.getElementById('app'), main = document.getElementById('main');
      if (!app || !main) return false;
      var keepTop = insp.style.top, tlp = document.getElementById('timeline-panel');
      var pv0 = document.getElementById('preview'), r0 = cur ? cur.r0 : hugWhole();
      var H = window.innerHeight, from = cur ? cur.from : (insp.classList.contains('open') ? insp.getBoundingClientRect().top : -1);
      var tlV = cur ? cur.tl : (tlp ? tlp.getBoundingClientRect().top : 0);
      var mr = main.getBoundingClientRect(), below = hugBelow(top0, mr);
      insp.style.top = 'auto'; insp.style.maxHeight = 'none';
      var need = Math.ceil(insp.getBoundingClientRect().height);
      var S = Math.max(hugLeast(H, H - mr.top - below), Math.floor(H - mr.top - below - need));
      if (!(S > 0)) { insp.style.top = top0 + 'px'; return true; }
      if (hugRun) {
        if (Math.abs(S - hugRun.S) <= 2) { insp.style.top = keepTop; insp.style.maxHeight = 'none'; return true; }
        var ended = hugRun; insp.style.top = keepTop; hugCommit(ended);
        return hugDock(top0, { r0: r0, from: from, tl: tlV });
      }
      var was = mr.height, tlL = tlp ? tlp.getBoundingClientRect().top : 0;
      var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || document.hidden || !insp.animate
        || !insp.classList.contains('open') || !(from > 0) || from >= H - 1;
      var tiny = Math.abs(S - was) <= 2;
      var cut = !tiny && lentEnd();
      document.body.classList.add('n-hug');
      if (S < was - 0.5 && !calm && !tiny) {
        app.style.setProperty('--n-stage-h', S + 'px'); hugRefit();
        var r1 = hugWhole(), tl1 = tlp ? tlp.getBoundingClientRect().top : 0;
        var top1 = Math.round(main.getBoundingClientRect().bottom + below);
        app.style.setProperty('--n-stage-h', was + 'px'); hugRefit();
        var rL = hugWhole(), P = pv0 ? pv0.getBoundingClientRect() : null;
        insp.style.maxHeight = 'none';
        hugStopAll();
        hugMove(from, top1);
        hugTl = hugTlAnim(tlV - tlL, tl1 - tlL, 'forwards');
        hugPicTo(rL, P, cur || cut ? r0 : rL, r1);
        if (hugPics.length) hugCvRect = P;
        hugWhenDone({ S: S, top: top1, shrink: true }, [hugAnim, hugTl].concat(hugPics).filter(Boolean));
        return true;
      }
      app.style.setProperty('--n-stage-h', S + 'px');
      var moved = Math.abs(main.getBoundingClientRect().height - was) > 0.5;
      if (moved) hugRefit();
      var top = Math.round(main.getBoundingClientRect().bottom + below);
      insp.style.maxHeight = 'none';
      hugStopAll();
      if (moved && !calm && !tiny) {
        hugPic(r0);
        var tlNow = tlp ? tlp.getBoundingClientRect().top : 0;
        hugTl = hugTlAnim(tlV - tlNow, 0);
      }
      hugMove(from, top);
      var parts = [hugAnim, hugTl].concat(hugPics).filter(Boolean);
      if (!calm && parts.length) hugWhenDone({ S: S, top: top, shrink: false }, parts);
      return true;
    }
    FM._hugSeam = { on: function () { return document.body.classList.contains('n-hug'); }, min: HUG_390,
      run: function () { return hugRun ? { S: hugRun.S, top: hugRun.top, shrink: hugRun.shrink } : null; },
      canvasRect: function () { return hugRun && hugCvRect ? hugCvRect : (FM._rideBox && FM._rideBox()) || pcPicRect(); },
      settle: function () {
        if (hugRun) { hugCommit(hugRun); return; }
        if (hugAnim) { try { hugAnim.finish(); } catch (e) {} }
        if (hugTl) { try { hugTl.finish(); } catch (e) {} }
        hugPics.slice().forEach(function (a) { try { a.finish(); } catch (e) {} });
      } };
    FM._hugSeam.redock = function () { if (hugLook() && insp.classList.contains('open')) { try { dockSheet(); } catch (e) {} } };
    FM._hugSeam.markScale = hugMarkScale;
    FM._hugSeam.refit = hugRefit;
    FM._hugSeam.picMove = function (k0, c) {
      var cw = document.getElementById('canvas-wrap'), pv = document.getElementById('preview');
      if (!cw || !pv || !k0) return [];
      var W = cw.getBoundingClientRect(), r = pv.getBoundingClientRect();
      moClock(c, function () { hugPicAnim(k0, null, 'none'); });
      var parts = hugPics; hugPics = [];
      if (!parts.length) return parts;
      var run = pcPic = { dx: r.left - W.left, dy: r.top - W.top, w: r.width, h: r.height, parts: parts };
      Promise.all(parts.map(function (a) { return a.finished.catch(function () {}); })).then(function () { if (pcPic === run) pcPic = null; });
      return parts;
    };
    var MO_OPEN = { d: 320, e: 'cubic-bezier(.22,1,.36,1)' }, MO_BACK = { d: 260, e: 'cubic-bezier(.4,0,.2,1)' }, MO_FADE = 140;
    var mo = null, moIn = null, moOut = null, moSwap = [], moList = null;
    function moTop() { var H = window.innerHeight; return H - Math.round(H * 528 / 844); }
    function moCalm() { return document.hidden || !insp.animate || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    function moWanted() {
      if (!hugLook() || !insp.classList.contains('open') || !document.body.classList.contains('m-editing')) return false;
      return !!(FM.inspector && FM.inspector.fxCardOpen && FM.inspector.fxCardOpen());
    }
    function moClock(c, fn) { var d = HUG_MS, e = HUG_EASE; HUG_MS = c.d; HUG_EASE = c.e; try { fn(); } finally { HUG_MS = d; HUG_EASE = e; } }
    function moLikeness(el, r) {
      r = r || el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return null;
      var g = el.cloneNode(true);
      g.classList.remove('hidden');
      g.classList.add('mo1r-ghost'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
      g.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;right:auto;bottom:auto;max-height:none;margin:0;pointer-events:none;transition:none;animation:none;';
      var fi = el.querySelectorAll('input, textarea'), fo = g.querySelectorAll('input, textarea');
      Array.prototype.forEach.call(fo, function (d, i) { if (fi[i]) d.value = fi[i].value; });
      var ci = el.querySelectorAll('canvas'), co = g.querySelectorAll('canvas');
      Array.prototype.forEach.call(co, function (d, i) { var s = ci[i]; if (!s || !(s.width > 0 && s.height > 0)) return; try { var x = d.getContext('2d'); if (x) x.drawImage(s, 0, 0); } catch (e) {} });
      var all = el.querySelectorAll('*'), cp = g.querySelectorAll('*'), sc = [];
      if (el.scrollTop || el._moSY) sc.push([g, el.scrollTop || el._moSY]);
      for (var i = 0; i < all.length; i++) { var t = all[i].scrollTop || all[i]._moSY || 0; if (t && cp[i]) sc.push([cp[i], t]); }
      g._moScroll = sc;
      return g;
    }
    function moShow(g, z) {
      g.style.zIndex = String(z);
      document.body.appendChild(g);
      (g._moScroll || []).forEach(function (p) { try { p[0].scrollTop = p[1]; } catch (e) {} });
      return g;
    }
    function moGone(g) { if (g && g.parentNode) g.parentNode.removeChild(g); }
    function moWrap() {
      var cw = document.getElementById('canvas-wrap'), vp = FM.viewport;
      if (!cw || !vp) return null;
      var W = cw.getBoundingClientRect(), d = vp.isDefault(), s = d ? 1 : (vp.scale || 1), x = d ? 0 : vp.x, y = d ? 0 : vp.y;
      if (!(W.width > 0 && W.height > 0)) return null;
      return { W: W, cx: W.left + W.width / 2 - x, cy: W.top + W.height / 2 - y, w: W.width / s, h: W.height / s };
    }
    function moPic(A, clock) {
      var cw = document.getElementById('canvas-wrap'), pv = document.getElementById('preview');
      if (!cw || !pv || !A || moCalm()) return;
      var B = cw.getBoundingClientRect(), P = pv.getBoundingClientRect();
      if (!(A.width > 0 && B.width > 0 && P.width > 0)) return;
      var s = A.width / B.width, vs = (FM.viewport && !FM.viewport.isDefault()) ? (FM.viewport.scale || 1) : 1;
      var tx = (A.left + s * (P.left - B.left) - P.left) / vs, ty = (A.top + s * (P.top - B.top) - P.top) / vs;
      if (Math.abs(s - 1) < 0.002 && Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) return;
      moClock(clock, function () { hugPicAnim({ tx: tx, ty: ty, s: s }, null, 'none'); });
      if (hugPics.length) hugCvRect = P;
    }
    function moVpBack(r) {
      var vp = FM.viewport; if (!vp || !r) return;
      var v = r.vp1;
      if (vp.x === v.x && vp.y === v.y && vp.scale === v.scale) { vp.x = r.vp0.x; vp.y = r.vp0.y; vp.scale = r.vp0.scale; }
      else if (vp.isDefault()) { }
      else if (r.small && r.big) {
        var d = vp.isDefault(), s = d ? 1 : vp.scale, x = d ? 0 : vp.x, y = d ? 0 : vp.y;
        var bx = r.vc[0] + (r.small.cx + x - r.cc[0]) / r.k, by = r.vc[1] + (r.small.cy + y - r.cc[1]) / r.k;
        vp.scale = s * r.small.w / r.k / r.big.w; vp.x = bx - r.big.cx; vp.y = by - r.big.cy;
      }
      try { vp.apply(); } catch (e) {}
    }
    function moRefit() {
      try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
      try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    }
    function moOpen(quiet) {
      var app = document.getElementById('app'), main = document.getElementById('main'), st = document.getElementById('stage'), vp = FM.viewport;
      if (!app || !main || !st || !vp) return false;
      if (hugRun) hugCommit(hugRun);
      var lent = pcPic ? hugWhole() : null; lentEnd();
      hugStopAll();
      var T = moTop(), R = Math.round(T - main.getBoundingClientRect().top);
      var w0 = moWrap();
      if (!(R > 60) || !w0) return false;
      var S0 = st.getBoundingClientRect(), A = w0.W;
      var V = { l: Math.max(A.left, S0.left), t: Math.max(A.top, S0.top), r: Math.min(A.right, S0.right), b: Math.min(A.bottom, S0.bottom) };
      if (!(V.r > V.l && V.b > V.t)) V = { l: S0.left, t: S0.top, r: S0.right, b: S0.bottom };
      var tlp = document.getElementById('timeline-panel'), tl0 = tlp ? tlp.getBoundingClientRect().top : 0;
      var was = { on: document.body.classList.contains('n-hug'), h: app.style.getPropertyValue('--n-stage-h') };
      var vp0 = { x: vp.x, y: vp.y, scale: vp.scale };
      document.body.classList.add('n-hug'); app.style.setProperty('--n-stage-h', R + 'px');
      try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
      var S1 = st.getBoundingClientRect(), w1 = moWrap();
      if (!w1 || !(S1.width > 0 && S1.height > 0)) { if (was.on && was.h) app.style.setProperty('--n-stage-h', was.h); else { document.body.classList.remove('n-hug'); app.style.removeProperty('--n-stage-h'); } moRefit(); return false; }
      var vcx = S0.left + S0.width / 2, vcy = S0.top + S0.height / 2, ccx = S1.left + S1.width / 2, ccy = S1.top + S1.height / 2;
      var k = Math.min(1, (S1.width / 2) / Math.max(vcx - V.l, V.r - vcx), (S1.height / 2) / Math.max(vcy - V.t, V.b - vcy));
      vp.scale = k * A.width / w1.w;
      vp.x = ccx + k * (A.left + A.width / 2 - vcx) - w1.cx;
      vp.y = ccy + k * (A.top + A.height / 2 - vcy) - w1.cy;
      try { vp.apply(); } catch (e) {}
      moRefit();
      mo = { T: T, R: R, was: was, vp0: vp0, vp1: { x: vp.x, y: vp.y, scale: vp.scale }, k: k, vc: [vcx, vcy], cc: [ccx, ccy], big: w0, small: moWrap() };
      insp.classList.add('mo1r');
      insp.style.top = T + 'px'; insp.style.maxHeight = 'none';
      var g = moIn; moIn = null;
      if (quiet || !insp.animate) return true;
      var rm = moCalm(), H = window.innerHeight;
      if (g) moShow(g, 54);
      var a = rm ? insp.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MO_FADE, easing: 'ease-out' })
        : insp.animate([{ transform: 'translateY(' + (H - T + 30) + 'px)' }, { transform: 'translateY(0px)' }], { duration: MO_OPEN.d, easing: MO_OPEN.e });
      a.id = 'mo1r-panel'; hugAnim = a;
      a.finished.then(function () { moGone(g); }, function () { moGone(g); });
      if (tlp && tlp.animate) {
        var dy = tl0 - tlp.getBoundingClientRect().top;
        if (Math.abs(dy) > 0.5) { hugTl = tlp.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(' + dy + 'px)' }], { duration: rm ? MO_FADE : MO_OPEN.d }); hugTl.id = 'mo1r-tl'; }
      }
      if (!rm) moPic(lent || A, MO_OPEN);
      hugWhenDone({ S: R, top: T, shrink: false, mo: 1 }, [hugAnim, hugTl].concat(hugPics).filter(Boolean));
      return true;
    }
    function moDrop(flip, relay) {
      var r = mo; if (!r) return;
      var app = document.getElementById('app'), cw = document.getElementById('canvas-wrap'), A1 = flip && cw ? cw.getBoundingClientRect() : null;
      mo = null; moIn = null; moOut = null;
      if (hugRun && hugRun.mo) hugRun = null;
      hugStopAll();
      if (!relay) { moSwapStop(); moBrowsersBack(); }
      insp.classList.remove('mo1r');
      if (app) { if (r.was.on && r.was.h) app.style.setProperty('--n-stage-h', r.was.h); else { document.body.classList.remove('n-hug'); app.style.removeProperty('--n-stage-h'); } }
      moVpBack(r);
      moRefit();
      if (A1 && !moCalm()) Promise.resolve().then(function () { if (!mo && !hugRun) moPic(A1, MO_BACK); });
    }
    function moClose(top0) {
      var r = mo, cw = document.getElementById('canvas-wrap'), A1 = cw ? cw.getBoundingClientRect() : null;
      var g = moOut; moOut = null; moIn = null; mo = null;
      hugRun = null; hugStopAll(); moSwapStop(); moBrowsersBack();
      insp.classList.remove('mo1r');
      moVpBack(r);
      if (!hugDock(top0, { r0: null, from: -1, tl: 0 })) { insp.style.top = top0 + 'px'; insp.style.maxHeight = 'none'; }
      var rm = moCalm(), H = window.innerHeight, parts = [];
      if (g && g.animate) {
        moShow(g, 56);
        var a = rm ? g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MO_FADE, easing: 'ease-out', fill: 'forwards' })
          : g.animate([{ transform: 'translateY(0px)' }, { transform: 'translateY(' + (H - r.T + 30) + 'px)' }], { duration: MO_BACK.d, easing: MO_BACK.e, fill: 'forwards' });
        a.id = 'mo1r-panel'; hugAnim = a; parts.push(a);
        a.finished.then(function () { moGone(g); }, function () { moGone(g); });
      } else moGone(g);
      if (!rm) moPic(A1, MO_BACK);
      parts = parts.concat(hugPics);
      var app = document.getElementById('app'), S = app ? parseFloat(app.style.getPropertyValue('--n-stage-h')) || 0 : 0;
      if (parts.length) hugWhenDone({ S: S, top: parseFloat(insp.style.top) || top0, shrink: false, mo: 2 }, parts);
      return true;
    }
    function moDock(top0) {
      if (moWanted()) {
        moOut = null;
        if (!mo) return moOpen(false);
        if (!hugRun && Math.abs(moTop() - mo.T) > 1) {
          moDrop(false, true);
          var up = moOpen(true);
          Array.prototype.forEach.call(document.querySelectorAll('.fxb-mo1r:not(.mo1r-ghost)'), function (b) { if (up) b.style.setProperty('--fxb-top', moLine() + 'px'); });
          if (!up) { moSwapStop(); moBrowsersBack(); }
          return up;
        }
        if (!hugRun) { insp.style.top = mo.T + 'px'; insp.style.maxHeight = 'none'; }
        moSwapSync();
        return true;
      }
      moIn = null;
      if (!mo) return false;
      if (!hugLook()) { moDrop(false); return false; }
      return moClose(top0);
    }
    function moLine() { return mo ? mo.T : 0; }
    function moSwapStop() {
      var a = moSwap; moSwap = [];
      a.forEach(function (x) { try { x.cancel(); } catch (e) {} });
      if (moList) { try { moList.cancel(); } catch (e) {} moList = null; }
    }
    function moBrowsersBack() {
      Array.prototype.forEach.call(document.querySelectorAll('.fxb-mo1r:not(.mo1r-ghost)'), function (b) {
        b.classList.remove('fxb-mo1r');
        if (!b.classList.contains('hidden') && FM._fxSheetPlace) { try { FM._fxSheetPlace(b); } catch (e) {} }
      });
    }
    function moSwapIn(root) {
      var list = document.getElementById('inspector');
      moSwapStop();
      if (!root._moWatch) { root._moWatch = true; root.addEventListener('scroll', function (e) { var t = e.target; if (t && t.nodeType === 1) t._moSY = t.scrollTop; }, true); }
      if (!list || !list.animate || !root.animate) return;
      var rm = moCalm();
      moList = list.animate(rm ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }],
        { duration: rm ? MO_FADE : 200, easing: rm ? 'ease-out' : MO_OPEN.e, fill: 'forwards' });
      moList.id = 'mo1r-list';
      var a = root.animate(rm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(36px)' }, { opacity: 1, transform: 'none' }],
        { duration: rm ? MO_FADE : MO_OPEN.d, delay: rm ? 0 : 40, easing: rm ? 'ease-out' : MO_OPEN.e, fill: 'backwards' });
      a.id = 'mo1r-swap'; moSwap.push(a);
    }
    function moSwapOut(root) {
      var list = document.getElementById('inspector'), T = moLine(), kb = FM.kbInset ? FM.kbInset() : 0;
      var g = moLikeness(root, { left: 0, top: T, width: window.innerWidth, height: Math.max(0, window.innerHeight - T - kb) });
      moSwapStop();
      var rm = moCalm();
      if (g && g.animate) {
        moShow(g, 160);
        var a = g.animate(rm ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(36px)' }],
          { duration: rm ? MO_FADE : 200, easing: rm ? 'ease-out' : MO_OPEN.e, fill: 'forwards' });
        a.id = 'mo1r-swap'; moSwap.push(a);
        a.finished.then(function () { moGone(g); }, function () { moGone(g); });
      } else moGone(g);
      if (list && list.animate) {
        var b = list.animate(rm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }],
          { duration: rm ? MO_FADE : MO_OPEN.d, delay: rm ? 0 : 40, easing: rm ? 'ease-out' : MO_OPEN.e, fill: 'backwards' });
        b.id = 'mo1r-swap'; moSwap.push(b);
      }
    }
    function moSwapSync() {
      if (moList && !document.querySelector('.fxb-mo1r:not(.hidden):not(.mo1r-ghost)')) { try { moList.cancel(); } catch (e) {} moList = null; }
    }
    FM._mo1rPre = function (layer, view, navChanged, same) {
      if (!navChanged || document.hidden || !hugLook() || !insp.classList.contains('open') || !document.body.classList.contains('m-editing')) return;
      var into = !!layer && !!same && view === 'effects' && !(FM.selectionIds && FM.selectionIds().length >= 2);
      if (!mo && into) moIn = moLikeness(insp);
      else if (mo && !into) moOut = moLikeness(insp);
    };
    FM._mo1rSeam = {
      up: function () { return !!mo; },
      line: moLine,
      top: function () { return mo ? mo.T : 0; },
      state: function () { return mo ? { T: mo.T, R: mo.R, k: mo.k, vp0: Object.assign({}, mo.vp0), vp1: Object.assign({}, mo.vp1) } : null; },
      browser: function (root, on) {
        if (!root) return;
        if (on) { if (!mo) return; root.classList.add('fxb-mo1r'); root.style.setProperty('--fxb-top', moLine() + 'px'); moSwapIn(root); return; }
        var had = root.classList.contains('fxb-mo1r');
        if (had && mo) moSwapOut(root); else if (had) moSwapStop();
        root.classList.remove('fxb-mo1r');
      },
      settle: function () {
        moSwap.slice().forEach(function (a) { try { a.finish(); } catch (e) {} });
        if (FM._hugSeam && FM._hugSeam.settle) FM._hugSeam.settle();
      },
    };
    var pageNew = false;
    function dockSheet() {
      if (FM.textEdit && FM.textEdit.holdsDock && FM.textEdit.holdsDock()) return;
      var fresh = pageNew, at = fresh ? 0 : insp.scrollTop;
      dockNow();
      if ((at || fresh) && insp.scrollTop !== at) insp.scrollTop = at;
    }
    function dockNow() {
      const smProject = !!(FM.simpleTools && FM.simpleTools.projectPanel && FM.simpleTools.projectPanel());
      const smDock = !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTimeline && (smProject || (document.body.classList.contains('sm-has-sel') && (FM.selectionIds ? FM.selectionIds().length === 1 : true))));
      insp.classList.toggle('sm-sheet', isPhone() && smDock);
      if (isPhone() && smDock) {
        hugOff();
        const b = sheetLine();
        if (b > 0) { insp.style.top = Math.min(b, window.innerHeight - 120) + 'px'; insp.style.maxHeight = 'none'; return; }
      }
      if (!isPhone() || !document.body.classList.contains('m-editing')) { fltOff(); hugOff(); insp.style.top = ''; insp.style.maxHeight = ''; return; }
      if (FM.inspector && FM.inspector.filtersOpen && FM.inspector.filtersOpen()) hugOff();
      const stale = document.getElementById('insp-done');
      if (stale) stale.remove();
      var tracks = document.getElementById('tl-tracks');
      var bottom = 0;
      if (tracks) {
        var rows = tracks.querySelectorAll('.track-row, .tl-addrow');
        for (var i = 0; i < rows.length; i++) bottom = Math.max(bottom, rows[i].getBoundingClientRect().bottom);
        if (!bottom) bottom = tracks.getBoundingClientRect().bottom;
      }
      var top = Math.min(Math.round(bottom + 6), Math.round(window.innerHeight * 0.66));
      if (moDock(top)) return;
      if (fltApply(top)) return;
      if (hugDock(top)) return;
      insp.style.top = top + 'px';
      insp.style.maxHeight = 'none';
    }
    var flt = { pend: null, grown: false, past: false, drop: 0, idle: 0 };
    function fltSet(drop) { insp.style.setProperty('--insp-drop', Math.max(0, Math.round(drop)) + 'px'); }
    function fltStill(fn) {
      insp.style.transition = 'none';
      fn();
      void insp.offsetHeight;
      requestAnimationFrame(function () { insp.style.transition = ''; });
    }
    function fltOff() {
      if (!flt || !insp) return;
      clearTimeout(flt.idle);
      flt.pend = null;
      if (!insp.classList.contains('insp-flt')) return;
      fltStill(fltClear);
    }
    function fltClear() { insp.classList.remove('insp-flt'); insp.style.removeProperty('--insp-drop'); insp.style.removeProperty('--insp-drop-max'); }
    function fltDrop() {
      if (!flt || !insp) return;
      clearTimeout(flt.idle);
      flt.pend = null;
      fltClear();
    }
    function fltApply(dockTop) {
      if (!flt || !insp) return false;
      var tabs =FM.inspector && FM.inspector.filtersOpen && FM.inspector.filtersOpen();
      if (!tabs) { fltOff(); return false; }
      var line = sheetLine();
      if (!(line > 0) || line >= dockTop) { fltOff(); return false; }
      var entering = !insp.classList.contains('insp-flt');
      if (entering || flt.pend) { flt.grown = flt.pend === 'tall'; flt.past = false; flt.pend = null; }
      flt.drop = dockTop - line;
      var bar = insp.querySelector('#inspector .fxmode');
      if (bar) insp.style.setProperty('--flt-tabs-h', Math.round(bar.getBoundingClientRect().height) + 'px');
      var put = function () {
        insp.classList.add('insp-flt');
        insp.style.top = line + 'px';
        insp.style.maxHeight = 'none';
        insp.style.setProperty('--insp-drop-max', Math.max(0, Math.round(flt.drop)) + 'px');
        fltSet(flt.grown ? 0 : flt.drop);
      };
      if (entering) fltStill(put); else put();
      return true;
    }
    if (insp) insp.addEventListener('scroll', function () {
      if (!insp.classList.contains('insp-flt')) return;
      var y = insp.scrollTop;
      clearTimeout(flt.idle);
      if (y > 24) { flt.past = true; if (!flt.grown) { flt.grown = true; fltSet(0); } return; }
      if (y <= 0 && flt.past && flt.grown) flt.idle = setTimeout(function () {
        if (insp.scrollTop > 0 || !insp.classList.contains('insp-flt')) return;
        flt.grown = false; flt.past = false; fltSet(flt.drop);
      }, 80);
    }, { passive: true });
    FM._fltOpen = function (tall) { flt.pend = tall ? 'tall' : 'small'; };
    FM._fltSync = function () {
      if (!isPhone()) return;
      var want = !!(FM.inspector && FM.inspector.filtersOpen && FM.inspector.filtersOpen());
      var on = insp.classList.contains('insp-flt');
      if (on && !want) fltOff();
      if (want !== on || (want && flt.pend)) { try { dockSheet(); } catch (e) {} }
    };
    FM._dockSheet = function () { try { dockSheet(); } catch (e) {} };
    window.addEventListener('resize', function () { if (isPhone() && document.body.classList.contains('m-editing')) { syncClipName(); requestAnimationFrame(dockSheet); } });
    function clickHidden(id) { var b = document.getElementById(id); if (b) b.click(); }
    var verM = document.getElementById('ver-m');
    var verSrc = document.querySelector('.ver');
    if (verM && verSrc) { var vm = verSrc.textContent.match(/v[\d.]+/); verM.textContent = vm ? vm[0] : ''; }
    var pnM = document.getElementById('proj-name-m');
    function syncProjName() { if (pnM && document.activeElement !== pnM) pnM.value = (FM.scene.project.name || 'Untitled'); }
    if (pnM) {
      syncProjName();
      FM.nameField(pnM, function () { return FM.projectNamer(pnM); });
    }
    if (typeof FM.refreshAll === 'function') {
      var origRefresh = FM.refreshAll;
      FM.refreshAll = function () {
        syncEditingClass();
        var r = origRefresh.apply(this, arguments);
        syncProjName();
        if (isPhone() && document.body.classList.contains('m-editing')) requestAnimationFrame(dockSheet);
        return r;
      };
    }

    var mBack = document.getElementById('m-back');
    if (mBack) mBack.addEventListener('click', function () {
      if (isPhone() && document.body.classList.contains('sel-mode')) { FM.selectLayer(null); return; }
      if (isPhone() && document.body.classList.contains('m-editing')) { FM.selectLayer(null); return; }
      if (FM.groupContext && FM.exitGroup) { FM.exitGroup(); return; }
      if (FM.home) { FM.home.open(); return; }
      var r = mBack.getBoundingClientRect();
      if (FM.contextMenu) FM.contextMenu.show(r.left, r.bottom + 4, [
        { label: 'Open project…', action: function () { if (FM.storage && FM.storage.importFile) FM.storage.importFile(); } },
        { label: 'Save project', action: function () { if (FM.storage && FM.storage.exportFile) FM.storage.exportFile(); } },
        { sep: true },
        { label: 'Shortcuts', action: function () { if (FM.shortcuts) FM.shortcuts.toggle(); } },
      ]);
    });
    var mSettings = document.getElementById('m-settings');
    if (mSettings) mSettings.addEventListener('click', function () { if (FM.cogTurn) FM.cogTurn(mSettings); clickHidden('btn-canvas'); });
    var mExport = document.getElementById('m-export');
    if (mExport) mExport.addEventListener('click', function () { clickHidden('btn-export'); });
    var addFab = document.getElementById('add-fab');
    var addSheet = document.getElementById('add-sheet');
    var addGrab = document.getElementById('add-grab');
    var addGrid = document.getElementById('add-grid');
    var addOpts = { variant: 'sheet', onAfterAdd: function () { closeAddNow(); }, onClose: closeAdd };
    var addPicking = false, addRing = 0;
    addOpts.onPick = function () { addPicking = true; };
    function filesIn() { if (addPicking && addSheet && addSheet.classList.contains('open')) closeAddNow(); addPicking = false; }
    function filesOpen(on) {
      clearTimeout(addRing); addRing = 0;
      if (!addSheet) return;
      if (on && addPicking) addRing = setTimeout(function () { addSheet.classList.add('add-opening'); }, 250); else addSheet.classList.remove('add-opening');
    }
    function redrawAdd() { if (addGrid && FM.addMenu) FM.addMenu.render(addGrid, addOpts); }
    function syncAddSheetTop() {
      var stage = document.getElementById('stage');
      if (!addSheet) return;
      if (!stage || !isPhone()) { addSheet.style.removeProperty('--add-sheet-top'); return; }
      var b = stage.getBoundingClientRect().bottom;
      addSheet.style.setProperty('--add-sheet-top', Math.max(0, Math.round(b)) + 'px');
    }
    var GROW_MS = 260;
    var GROW_EASE = 'cubic-bezier(.3,.55,.3,1)';
    var SHRINK_EASE = 'cubic-bezier(.5,0,.85,.35)';
    var GROW_TOP_PAD = 40;
    function growOn() {
      if (!isPhone()) return false;
      try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false; } catch (e) {}
      return !!(FM.settings && FM.settings.get && FM.settings.get('addMenuGrow') === true);
    }
    function growRadius(ox, oy, W, H) {
      var t = -GROW_TOP_PAD;
      return Math.ceil(Math.max(Math.hypot(ox, oy - t), Math.hypot(W - ox, oy - t), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)));
    }
    function growCircle(r, ox, oy) { return 'circle(' + (+r).toFixed(1) + 'px at ' + (+ox).toFixed(1) + 'px ' + (+oy).toFixed(1) + 'px)'; }
    function growKids() { return [].slice.call(addSheet.children); }
    function growBox(o) {
      var r = addSheet.getBoundingClientRect();
      var ox = Math.max(0, Math.min(r.width, (+o.x) - r.left)), oy = Math.max(0, Math.min(r.height, (+o.y) - r.top));
      return { r: r, ox: ox, oy: oy, R: growRadius(ox, oy, r.width, r.height) };
    }
    function endGrow() {
      (addSheet._growAnims || []).forEach(function (a) { try { a.cancel(); } catch (e) {} });
      addSheet._growAnims = null;
      if (addSheet._growRing && addSheet._growRing.parentNode) addSheet._growRing.parentNode.removeChild(addSheet._growRing);
      addSheet._growRing = null;
      addSheet._grow = null;
      addSheet.classList.remove('add-grow');
    }
    function growAdd(o) {
      if (!o || !isFinite(+o.x) || !isFinite(+o.y)) {
        var b0 = addSheet.getBoundingClientRect();
        o = { x: b0.left + b0.width / 2, y: b0.bottom };
      }
      var g = growBox(o);
      if (!(g.r.width > 0) || !(g.r.height > 0)) { endGrow(); return; }
      var anims = [];
      var clip = addSheet.animate([{ clipPath: growCircle(0, g.ox, g.oy) }, { clipPath: growCircle(g.R, g.ox, g.oy) }], { duration: GROW_MS, easing: GROW_EASE });
      clip.id = 'fm-add-grow';
      anims.push(clip);
      growKids().forEach(function (k) { anims.push(k.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: GROW_MS, easing: 'ease-out' })); });
      var host = document.createElement('div');
      host.className = 'add-grow-ring';
      host.setAttribute('aria-hidden', 'true');
      var scs = getComputedStyle(addSheet);
      host.style.left = scs.left; host.style.top = scs.top;
      host.style.width = g.r.width + 'px'; host.style.height = g.r.height + 'px';
      ['is-lead', 'is-trail'].forEach(function (cls) {
        var d = document.createElement('i');
        d.className = cls;
        d.style.width = d.style.height = (2 * g.R) + 'px';
        d.style.left = (g.ox - g.R) + 'px'; d.style.top = (g.oy - g.R) + 'px';
        host.appendChild(d);
      });
      addSheet.parentNode.insertBefore(host, addSheet.nextSibling);
      var TRAIL_MS = Math.round(GROW_MS * 1.18);
      anims.push(host.children[0].animate([{ transform: 'scale(0)', opacity: 0.95 }, { opacity: 0.75, offset: 0.6 }, { transform: 'scale(1)', opacity: 0 }], { duration: GROW_MS, easing: GROW_EASE, fill: 'forwards' }));
      anims.push(host.children[1].animate([{ transform: 'scale(0)', opacity: 0 }, { opacity: 0.5, offset: 0.15 }, { transform: 'scale(1)', opacity: 0 }], { duration: TRAIL_MS, easing: GROW_EASE, fill: 'forwards' }));
      addSheet._growRing = host;
      setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); if (addSheet._growRing === host) addSheet._growRing = null; }, TRAIL_MS + 120);
      addSheet._grow = { x: +o.x, y: +o.y };
      addSheet._growAnims = anims;
    }
    function shrinkAdd() {
      var g = growBox(addSheet._grow);
      var m = /^circle\(\s*([-+\d.eE]+)px/.exec(getComputedStyle(addSheet).clipPath || '');
      var r0 = m ? Math.min(g.R, Math.max(0, +m[1])) : g.R;
      var kids = growKids(), op = kids.map(function (k) { return +getComputedStyle(k).opacity; });
      (addSheet._growAnims || []).forEach(function (a) { try { a.cancel(); } catch (e) {} });
      if (addSheet._growRing && addSheet._growRing.parentNode) addSheet._growRing.parentNode.removeChild(addSheet._growRing);
      addSheet._growRing = null;
      addSheet.classList.add('closing');
      addSheet.style.transition = 'none';
      addSheet.style.transform = 'translateY(0)';
      addSheet.classList.remove('open');
      document.body.classList.remove('add-open');
      var D = Math.max(60, Math.round(GROW_MS * 0.8 * (g.R > 0 ? r0 / g.R : 1)));
      var anims = [];
      var clip = addSheet.animate([{ clipPath: growCircle(r0, g.ox, g.oy) }, { clipPath: growCircle(0, g.ox, g.oy) }], { duration: D, easing: SHRINK_EASE, fill: 'forwards' });
      clip.id = 'fm-add-shrink';
      anims.push(clip);
      kids.forEach(function (k, i) { anims.push(k.animate([{ opacity: isFinite(op[i]) ? op[i] : 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }], { duration: D, easing: 'ease-in', fill: 'forwards' })); });
      addSheet._growAnims = anims;
      if (addSheet._closeTimer) clearTimeout(addSheet._closeTimer);
      addSheet._closeTimer = setTimeout(function () {
        addSheet._closeTimer = 0;
        if (addSheet.classList.contains('open')) return;
        addSheet.style.transform = '';
        void addSheet.offsetHeight;
        endGrow();
        addSheet.style.transition = '';
        addSheet.classList.remove('closing');
      }, D + 30);
    }
    var STRETCH_MS = 300;
    var STRETCH_SETTLE_MS = 120;
    var STRETCH_DIM = 'rgba(2, 6, 10, .55)';
    var STRETCH_LIT = 'rgba(150, 232, 255, .8)';
    var STRETCH_GLOW = '0 0 14px 0px rgba(150, 232, 255, .5)';
    function stretchLight() {
      var c = getComputedStyle(document.documentElement).getPropertyValue('--n-accent').trim();
      return c ? { lit: c, press: 'none', glow: 'none' } : { lit: STRETCH_LIT, press: STRETCH_PRESS_GLOW, glow: STRETCH_GLOW };
    }
    function stretchPx(n) { return (+n).toFixed(1) + 'px'; }
    function stretchRGBA(c) {
      c = String(c || '').trim();
      var m = /^rgba?\(([^)]*)\)$/i.exec(c);
      if (m) {
        var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
        if (p.length < 3 || !isFinite(p[0]) || !isFinite(p[1]) || !isFinite(p[2])) return null;
        return [p[0], p[1], p[2], p.length > 3 && isFinite(p[3]) ? p[3] : 1];
      }
      m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
      if (!m) return null;
      var h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    function stretchSolid(c) { return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')'; }
    function stretchOver(tint, ground) {
      var a = Math.max(0, Math.min(1, tint[3]));
      return [tint[0] * a + ground[0] * (1 - a), tint[1] * a + ground[1] * (1 - a), tint[2] * a + ground[2] * (1 - a), 1];
    }
    function stretchGround(el) {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        var c = stretchRGBA(getComputedStyle(n).backgroundColor);
        if (c && c[3] > 0.5) return c;
      }
      return stretchRGBA(getComputedStyle(document.documentElement).getPropertyValue('--bg')) || [14, 19, 32, 1];
    }
    function stretchBox(row, sr) {
      if (!row || !row.isConnected || !row.getBoundingClientRect) return null;
      var rr = row.getBoundingClientRect();
      if (!(rr.width > 0) || !(rr.height > 0) || !(sr.width > 0) || !(sr.height > 0)) return null;
      var t = Math.max(0, Math.min(sr.height, rr.top - sr.top));
      var l = Math.max(0, Math.min(sr.width, rr.left - sr.left));
      var b = Math.max(0, Math.min(sr.height - t, sr.bottom - rr.bottom));
      var r = Math.max(0, Math.min(sr.width - l, sr.right - rr.right));
      return { t: t, r: r, b: b, l: l, rad: parseFloat(getComputedStyle(row).borderTopLeftRadius) || 10 };
    }
    function stretchGeom(st) {
      var sr = addSheet.getBoundingClientRect(), scs = getComputedStyle(addSheet);
      st.sheet = { x: parseFloat(scs.left) || 0, y: parseFloat(scs.top) || 0, w: sr.width, h: sr.height };
      st.cb = { x: sr.left - st.sheet.x, y: sr.top - st.sheet.y };
      return sr;
    }
    var STRETCH_WIDE = 0.3;
    var STRETCH_SKIN_HOLD = 0.2;
    var STRETCH_SKIN_GONE = 0.5;
    var STRETCH_REVEAL_AT = 0.15;
    var STRETCH_PRESS_GLOW = '0 0 14px 0px rgba(90, 199, 237, .3)';
    function stretchInsetAt(a, f) {
      return { t: a.t + (-GROW_TOP_PAD - a.t) * f, b: a.b + (0 - a.b) * f };
    }
    function stretchSheetKeys(st) {
      var a = st.box, m = stretchInsetAt(a, STRETCH_WIDE);
      var from = 'inset(' + [a.t, a.r, a.b, a.l].map(stretchPx).join(' ') + ' round ' + stretchPx(a.rad) + ')';
      var wide = 'inset(' + [m.t, 0, m.b, 0].map(stretchPx).join(' ') + ' round ' + stretchPx(a.rad) + ')';
      return [
        { offset: 0, clipPath: from, backgroundColor: st.from, backdropFilter: 'none' },
        { offset: STRETCH_WIDE, clipPath: wide },
        { offset: 0.6, backgroundColor: st.panel },
        { offset: 1, clipPath: st.to, backgroundColor: st.panel, backdropFilter: 'none' }
      ];
    }
    function stretchEdgeKeys(st) {
      var s = st.sheet, a = st.box, m = stretchInsetAt(a, STRETCH_WIDE), rim = stretchLight().glow === 'none', t = rim ? Math.max(0, m.t) : m.t, pad = rim ? 0 : GROW_TOP_PAD;
      var keys = [
        { offset: 0, left: stretchPx(s.x + a.l), top: stretchPx(s.y + a.t), width: stretchPx(s.w - a.l - a.r), height: stretchPx(s.h - a.t - a.b), borderRadius: stretchPx(a.rad) },
        { offset: STRETCH_WIDE, left: stretchPx(s.x), top: stretchPx(s.y + t), width: stretchPx(s.w), height: stretchPx(s.h - t - m.b) },
        { offset: 1, left: stretchPx(s.x), top: stretchPx(s.y - pad), width: stretchPx(s.w), height: stretchPx(s.h + pad), borderRadius: st.R + ' ' + st.R + ' 0px 0px' }
      ];
      if (rim && t > 0) {
        var f = t / (t + GROW_TOP_PAD);
        keys.splice(2, 0, { offset: STRETCH_WIDE + (1 - STRETCH_WIDE) * f, left: stretchPx(s.x), top: stretchPx(s.y), width: stretchPx(s.w), height: stretchPx(s.h - m.b * (1 - f)) });
      }
      return keys;
    }
    function stretchBarBox(row, sr) {
      var b = stretchBox(row, sr);
      if (!b) return null;
      var cs = getComputedStyle(row), px = function (k) { var v = String(cs.getPropertyValue(k) || '').trim(); return /px$/.test(v) ? parseFloat(v) : NaN; };
      var x0 = px('--ar-x0'), x1 = px('--ar-x1'), bl = px('--ar-bl');
      if (!isFinite(x0) || !isFinite(x1) || !(x1 > x0)) return b;
      var rr = row.getBoundingClientRect(), left = rr.left + row.clientLeft + x0 - (isFinite(bl) ? bl : 0);
      b.l = Math.max(0, Math.min(sr.width, left - sr.left));
      b.r = Math.max(0, Math.min(sr.width - b.l, sr.right - (left + (x1 - x0))));
      var rad = parseFloat(getComputedStyle(row, '::before').borderTopLeftRadius);
      b.rad = isFinite(rad) ? rad : 10;
      return b;
    }
    function stretchHideRow(st, hide) {
      var rows = [st.row].concat([].slice.call(document.querySelectorAll('.tl-addrow')));
      rows.forEach(function (r) { if (r && r.style) r.style.visibility = hide ? 'hidden' : ''; });
    }
    var MASK_POS = (document.documentElement.style.maskPosition !== undefined) ? 'maskPosition' : 'webkitMaskPosition';
    function stretchMask(k, on) {
      ['mask-image', '-webkit-mask-image'].forEach(function (p) { if (on) k.style.setProperty(p, 'linear-gradient(#000 0 33.4%, transparent 50%)'); else k.style.removeProperty(p); });
      ['mask-size', '-webkit-mask-size'].forEach(function (p) { if (on) k.style.setProperty(p, '100% 300%'); else k.style.removeProperty(p); });
      ['mask-repeat', '-webkit-mask-repeat'].forEach(function (p) { if (on) k.style.setProperty(p, 'no-repeat'); else k.style.removeProperty(p); });
    }
    function stretchMaskKeys() {
      var k0 = {}, k1 = {}, k2 = {};
      k0.offset = 0; k0[MASK_POS] = '0% 75%';
      k1.offset = STRETCH_REVEAL_AT; k1[MASK_POS] = '0% 75%';
      k2.offset = 1; k2[MASK_POS] = '0% 0%';
      return [k0, k1, k2];
    }
    function stretchSnap(row) {
      var copy = row.cloneNode(true);
      var src = [row].concat([].slice.call(row.querySelectorAll('*')));
      var dst = [copy].concat([].slice.call(copy.querySelectorAll('*')));
      for (var i = 0; i < src.length && i < dst.length; i++) {
        var cs = getComputedStyle(src[i]), css = '';
        for (var j = 0; j < cs.length; j++) css += cs[j] + ':' + cs.getPropertyValue(cs[j]) + ';';
        dst[i].style.cssText = css + 'animation:none;transition:none;pointer-events:none;';
      }
      [].slice.call(copy.querySelectorAll('.tl-addrow-pulse, .tl-addrow-hint')).forEach(function (n) { n.parentNode.removeChild(n); });
      dst.forEach(function (n) { ['id', 'class', 'role', 'tabindex', 'aria-label'].forEach(function (k) { n.removeAttribute(k); }); });
      copy.className = 'add-stretch-skin';
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      return copy;
    }
    function stretchPlaceSkin(st) {
      if (!st.skin || !st.row || !st.row.isConnected) return;
      var rr = st.row.getBoundingClientRect();
      st.skin.style.cssText = st.skinCss + 'position:fixed;margin:0;right:auto;bottom:auto;transform:none;z-index:64;box-sizing:border-box;' +
        'left:' + stretchPx(rr.left - st.cb.x) + ';top:' + stretchPx(rr.top - st.cb.y) + ';width:' + stretchPx(rr.width) + ';height:' + stretchPx(rr.height) + ';';
    }
    function endStretch(fadeDim) {
      var st = addSheet._stretch;
      addSheet._stretch = null;
      document.documentElement.classList.remove('fm-add-dim');
      if (st) {
        var dim = fadeDim && st.dim && st.dim.parentNode ? st.dim : null;
        var dimAt = dim ? +getComputedStyle(dim).opacity : 0;
        st.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
        st.bits.forEach(function (n) { if (n !== dim && n.parentNode) n.parentNode.removeChild(n); });
        stretchHideRow(st, false);
        growKids().forEach(function (k) { stretchMask(k, false); });
        if (dim) {
          dim.style.opacity = String(isFinite(dimAt) ? dimAt : 0);
          dim.animate([{ opacity: dim.style.opacity }, { opacity: 0 }], { duration: 220, easing: 'ease', fill: 'forwards' });
          setTimeout(function () { if (dim.parentNode) dim.parentNode.removeChild(dim); }, 260);
        }
      }
      addSheet.classList.remove('add-grow');
    }
    function stretchAdd(row) {
      var st = { row: row, anims: [], bits: [] };
      var sr = stretchGeom(st);
      st.box = stretchBarBox(row, sr);
      if (!st.box) { endStretch(false); return; }
      var scs = getComputedStyle(addSheet), pre = getComputedStyle(row, '::before');
      var rest = stretchRGBA(scs.backgroundColor);
      if (!rest || !(rest[3] > 0)) rest = [12, 28, 37, 1];
      var tint = stretchRGBA((/rgba?\([^)]*\)/i.exec(pre.backgroundImage || '') || [''])[0]) || [0, 0, 0, 0];
      st.R = stretchPx(parseFloat(scs.borderTopLeftRadius) || 16);
      st.to = 'inset(' + stretchPx(-GROW_TOP_PAD) + ' 0px 0px 0px round ' + st.R + ' ' + st.R + ' 0px 0px)';
      st.from = stretchSolid(stretchOver(tint, stretchGround(row)));
      st.panel = stretchSolid(rest);
      st.rest = scs.backgroundColor;
      st.restBlur = scs.backdropFilter || 'none';
      st.dash = pre.borderTopColor || 'rgba(120, 214, 240, .26)';
      var parent = addSheet.parentNode, after = addSheet.nextSibling;
      if (STRETCH_DIM) {
        st.dim = document.createElement('div');
        st.dim.className = 'add-stretch-dim';
        st.dim.setAttribute('aria-hidden', 'true');
        st.dim.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;margin:0;z-index:62;pointer-events:none;opacity:0;background:' + STRETCH_DIM + ';';
        parent.insertBefore(st.dim, addSheet);
        st.bits.push(st.dim);
        document.documentElement.classList.add('fm-add-dim');
      }
      st.skin = stretchSnap(row);
      st.skinCss = st.skin.style.cssText;
      stretchPlaceSkin(st);
      parent.insertBefore(st.skin, after);
      var light = stretchLight();
      st.edge = document.createElement('div');
      st.edge.className = 'add-stretch-edge';
      st.edge.setAttribute('aria-hidden', 'true');
      st.edge.style.cssText = 'position:fixed;margin:0;z-index:64;pointer-events:none;box-sizing:border-box;border:1.5px solid ' + light.lit + ';';
      parent.insertBefore(st.edge, st.skin.nextSibling);
      st.bits.push(st.skin, st.edge);
      var T = { duration: STRETCH_MS, easing: GROW_EASE, fill: 'both' };
      var L = { duration: STRETCH_MS, easing: 'linear', fill: 'both' };
      st.clip = addSheet.animate(stretchSheetKeys(st), T);
      st.clip.id = 'fm-add-stretch';
      var settle = addSheet.animate([{ backgroundColor: st.panel, backdropFilter: 'none' }, { backgroundColor: st.rest, backdropFilter: st.restBlur }], { duration: STRETCH_SETTLE_MS, delay: STRETCH_MS, easing: 'ease-out', fill: 'forwards' });
      settle.id = 'fm-add-settle';
      st.anims.push(st.clip, settle);
      growKids().forEach(function (k) { stretchMask(k, true); var mk = k.animate(stretchMaskKeys(), T); mk.id = 'fm-add-reveal'; st.anims.push(mk); });
      st.edgeAt = st.edge.animate(stretchEdgeKeys(st), T);
      st.anims.push(st.edgeAt);
      st.anims.push(st.edge.animate([
        { offset: 0, opacity: 1, borderColor: light.lit, boxShadow: light.press },
        { offset: 0.15, borderColor: light.lit, boxShadow: light.glow },
        { offset: 0.25, opacity: 1 },
        { offset: 1, opacity: 0, borderColor: light.lit, boxShadow: light.glow }
      ], L));
      var rrow = row.getBoundingClientRect(), tabs = addSheet.querySelector('.addmenu--a2r') ? null : addSheet.querySelector('.addmenu-tabs');
      var tb = tabs ? tabs.getBoundingClientRect() : null;
      var toY = tb && tb.height > 0 ? tb.top + tb.height / 2 : sr.top + 28;
      st.skinDy = toY - (rrow.top + rrow.height / 2);
      st.anims.push(st.skin.animate([
        { offset: 0, opacity: 1, transform: 'translateY(0px)' },
        { offset: STRETCH_SKIN_HOLD, opacity: 1 },
        { offset: STRETCH_SKIN_GONE, opacity: 0 },
        { offset: 1, opacity: 0, transform: 'translateY(' + stretchPx(st.skinDy) + ')' }
      ], T));
      if (tabs) st.anims.push(tabs.animate([{ offset: 0, opacity: 0 }, { offset: STRETCH_SKIN_HOLD, opacity: 0 }, { offset: STRETCH_SKIN_GONE, opacity: 1 }, { offset: 1, opacity: 1 }], T));
      stretchHideRow(st, true);
      var landed = function () { if (addSheet._stretch === st && addSheet.classList.contains('open')) { stretchHideRow(st, false); growKids().forEach(function (k) { stretchMask(k, false); }); } };
      st.clip.addEventListener('finish', landed);
      setTimeout(landed, STRETCH_MS + 40);
      if (st.dim) st.anims.push(st.dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: STRETCH_MS, easing: 'ease-out', fill: 'both' }));
      addSheet._stretch = st;
    }
    function unstretchAdd() {
      var st = addSheet._stretch;
      var live = st.row && st.row.isConnected ? st.row : document.querySelector('.tl-addrow');
      var box = stretchBarBox(live, stretchGeom(st));
      if (box) {
        st.row = live;
        st.box = box;
        try { st.clip.effect.setKeyframes(stretchSheetKeys(st)); st.edgeAt.effect.setKeyframes(stretchEdgeKeys(st)); } catch (e) {}
        stretchPlaceSkin(st);
      }
      stretchHideRow(st, true);
      growKids().forEach(function (k) { stretchMask(k, true); });
      addSheet.classList.add('closing');
      addSheet.style.transition = 'none';
      addSheet.style.transform = 'translateY(0)';
      addSheet.classList.remove('open');
      document.body.classList.remove('add-open');
      st.anims.forEach(function (a) { try { a.reverse(); } catch (e) {} });
      if (addSheet._closeTimer) clearTimeout(addSheet._closeTimer);
      addSheet._closeTimer = setTimeout(function () {
        addSheet._closeTimer = 0;
        if (addSheet.classList.contains('open')) return;
        addSheet.style.transform = '';
        void addSheet.offsetHeight;
        endStretch(false);
        addSheet.style.transition = '';
        addSheet.classList.remove('closing');
      }, STRETCH_MS + 30);
    }
    function openAdd(opts) {
      if (FM.collab && FM.collab.active && FM.collab.readOnly && FM.collab.readOnly()) return;
      var wasUp = !!(addSheet && addSheet.classList.contains('open'));
      var grow = !!(addSheet && !wasUp && opts && opts.grow && growOn());
      if (addSheet && !wasUp && (addSheet._grow || addSheet._growAnims || addSheet.classList.contains('add-grow'))) endGrow();
      if (addSheet && !wasUp && addSheet._stretch) endStretch(false);
      close(); redrawAdd(); syncAddSheetTop();
      addPicking = false;
      if (addSheet._closeTimer) { clearTimeout(addSheet._closeTimer); addSheet._closeTimer = 0; }
      addSheet.classList.remove('closing'); addSheet.style.transition = ''; addSheet.style.transform = '';
      if (!addSheet.classList.contains('open')) addSheet.style.animation = '';
      addSheet._swiped = false;
      if (grow) addSheet.classList.add('add-grow');
      addSheet.classList.add('open'); document.body.classList.add('add-open');
      if (grow && opts.from === 'row') stretchAdd(opts.row); else if (grow) growAdd(opts.origin);
    }
    function closeAdd(fromY) {
      if (!addSheet.classList.contains('open')) { document.body.classList.remove('add-open'); return; }
      if (addSheet._grow) {
        if (!(+fromY > 0) && growOn()) { shrinkAdd(); return; }
        endGrow();
      }
      if (addSheet._stretch) {
        if (!(+fromY > 0) && growOn()) { unstretchAdd(); return; }
        endStretch(true);
      }
      var y = Math.max(0, +fromY || 0);
      addSheet.classList.add('closing');
      addSheet.style.transition = 'none';
      addSheet.style.transform = 'translateY(' + y + 'px)';
      addSheet.classList.remove('open');
      void addSheet.offsetHeight;
      document.body.classList.remove('add-open');
      requestAnimationFrame(function () {
        if (addSheet.classList.contains('open')) return;
        addSheet.style.transition = ''; addSheet.style.transform = '';
        var done = function () { addSheet.classList.remove('closing'); addSheet.removeEventListener('transitionend', done); addSheet._closeTimer = 0; };
        addSheet.addEventListener('transitionend', done);
        addSheet._closeTimer = setTimeout(done, 400);
      });
    }
    function closeAddNow() {
      if (!addSheet) return;
      if (addSheet._closeTimer) { clearTimeout(addSheet._closeTimer); addSheet._closeTimer = 0; }
      if (addSheet._grow || addSheet._growAnims || addSheet.classList.contains('add-grow')) endGrow();
      if (addSheet._stretch) endStretch(false);
      addSheet.style.transition = 'none';
      addSheet.classList.remove('open', 'closing');
      addSheet.style.transform = '';
      document.body.classList.remove('add-open');
      void addSheet.offsetHeight;
      requestAnimationFrame(function () {
        if (addSheet.classList.contains('open')) return;
        addSheet.style.transition = '';
      });
    }
    FM._addSheetClose = closeAdd;
    if (addFab) addFab.addEventListener('click', function () { addSheet.classList.contains('open') ? closeAddNow() : openAdd(); });
    if (addGrab) addGrab.addEventListener('click', function () { if (addSheet._swiped) { addSheet._swiped = false; return; } closeAddNow(); });
    if (addSheet) makeSwipeDown(addSheet, addGrab, closeAdd, function () { return addSheet.querySelector('.addmenu--a2r .addmenu-body'); }, true);
    if (addGrid && FM.addMenu) {
      addGrid.classList.remove('add-grid');
      addGrid.classList.add('addmenu-host');
      redrawAdd();
    }
    window.addEventListener('resize', function () { if (!isPhone()) { if (FM.simpleTools && FM.simpleTools.turning) FM.simpleTools.turning(); close(); closeAdd(); document.body.classList.remove('m-editing'); insp.style.top = ''; insp.style.maxHeight = ''; } else { syncAddSheetTop(); } });

    FM.mobile = { open: open, close: close, toggle: toggle, isPhone: isPhone, openAdd: openAdd, closeAdd: closeAdd, syncAddSheetTop: syncAddSheetTop,
      sheetLine: sheetLine,
      unlatch: function () { userClosed = false; } };
    FM.mobile.closeAddNow = closeAddNow;
    FM.mobile.addPicks = addOpts.onPick; FM.mobile.filesIn = filesIn; FM.mobile.filesOpen = filesOpen;
    FM.mobile.dismissed = function () { return userClosed; };
    FM.mobile.swipeDown = makeSwipeDown;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  function topColour() {
    var de = document.documentElement, tabs = document.querySelectorAll('.fm-edge'), phone = window.matchMedia('(max-width: 700px)'), up = new Set();
    if (!tabs.length || !window.ResizeObserver) return;
    function wear() {
      var tab = up.values().next().value, c = tab && phone.matches && de.hasAttribute('data-ui') ? getComputedStyle(tab).backgroundColor : '';
      if (de.style.backgroundColor !== c) de.style.backgroundColor = c;
    }
    var ro = new ResizeObserver(function (es) { es.forEach(function (e) { if (e.contentRect.height) up.add(e.target); else up.delete(e.target); }); wear(); });
    tabs.forEach(function (t) { ro.observe(t); });
    window.addEventListener('fm-look', wear);
    if (phone.addEventListener) phone.addEventListener('change', wear);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', topColour);
  else topColour();
})(window.FM);
