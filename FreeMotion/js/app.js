window.FM = window.FM || {};
(function (FM) {
  'use strict';

  FM.scene = FM.newScene();
  FM.time = 0;
  FM.playing = false;
  FM.loop = false;

  let canvas, ctx, readoutEl, dropHint;
  let renderQueued = false;
  let layerDragIdx = null;
  let rafId = null;
  let _playGen = 0;
  let _framesAwaited = 0;
  const _framesAsked = FM.framesAsked = [];
  let _lastDrawnFrame = -1;
  let ghostC = null;
  let _scrubHeld = false, _scrubLast = 0, _ghostsHeld = false;
  function drawOnionSkin(hold) {
    if (!hold) _ghostsHeld = false;
    const sel = FM.selectedLayer(FM.scene);
    if (!sel) return;
    const chain = []; const seen = new Set([sel.id]); let pid = sel.parent;
    while (pid && !seen.has(pid)) { seen.add(pid); const pl = FM.scene.layers.find(l => l.id === pid); if (!pl) break; chain.push(pl); pid = pl.parent; }
    const animated = l => Object.keys(l.transform).some(k => FM.isAnimated(l.transform[k]));
    if (!animated(sel) && !chain.some(animated)) return;
    if (hold) { _ghostsHeld = true; return; }
    const P = FM.scene.project;
    if (!ghostC) ghostC = document.createElement('canvas');
    const gps = Math.min(1, ctx.canvas.__fmRS || 1);
    const gw = Math.max(1, Math.round(P.width * gps)), gh = Math.max(1, Math.round(P.height * gps));
    if (ghostC.width !== gw || ghostC.height !== gh) { ghostC.width = gw; ghostC.height = gh; }
    const gctx = ghostC.getContext('2d');
    const mini = { of: FM.scene, project: Object.assign({}, P, { background: null }), layers: chain.map(pl => Object.assign({}, pl, { visible: false })).concat([sel]) };
    FM._mfGhost = 1;
    try {
    [-0.2, 0.2].forEach(dt => {
      const tt = FM.time + dt;
      if (tt < sel.start || tt > sel.start + sel.duration) return;
      gctx.clearRect(0, 0, P.width, P.height);
      FM.renderScene(gctx, mini, tt);
      gctx.save();
      gctx.globalCompositeOperation = 'source-atop';
      gctx.fillStyle = dt < 0 ? 'rgba(80,200,255,0.55)' : 'rgba(255,110,110,0.55)';
      gctx.fillRect(0, 0, P.width, P.height);
      gctx.restore();
      ctx.save(); if (FM.applyPreviewTransform) FM.applyPreviewTransform(ctx);
      ctx.globalAlpha = 0.4; ctx.drawImage(ghostC, 0, 0, P.width, P.height); ctx.restore();
    });
    } finally { FM._mfGhost = 0; }
  }
  FM._onionGhostSize = () => (ghostC ? [ghostC.width, ghostC.height] : null);
  function drawGuides() {
    const P = FM.scene.project, w = P.width, h = P.height, lw = Math.max(1, w / 960);
    ctx.save();
    if (FM.applyPreviewTransform) FM.applyPreviewTransform(ctx);
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,255,255,.22)';
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(w * i / 3, 0); ctx.lineTo(w * i / 3, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, h * i / 3); ctx.lineTo(w, h * i / 3); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(41,217,187,.65)'; ctx.lineWidth = lw * 1.5;
    const mx = w * 0.05, my = h * 0.05;
    ctx.strokeRect(mx, my, w - 2 * mx, h - 2 * my);
    ctx.restore();
  }
  let _frameSig = '';
  function render() {
    if (!ctx) return;
    if (_resizePending) { sizeCanvas(); syncDrawOverlay(); }
    FM._typingCue = (!FM.playing && FM.textEdit && FM.textEdit.typingCue) ? FM.textEdit.typingCue() : null;
    if (FM.adjNeedsFrame && FM.refreshPreviewScale) {
      const fr = FM.adjNeedsFrame(FM.scene), sig = fr ? 'f' + fr.maxScale : '';
      if (sig !== _frameSig) { _frameSig = sig; FM.refreshPreviewScale(); }
    }
    canvas.__fmDraft = draftBudget();
    try { FM.renderScene(ctx, FM.scene, FM._endInstantTime ? FM._endInstantTime(FM.scene, FM.time) : FM.time); }
    finally { FM._typingCue = null; }
    if (FM.onionSkin && !FM.playing) drawOnionSkin(_scrubHeld);
    if (FM.showGuides) drawGuides();
    if (FM.canvasEdit) {
      const pS = FM.playing ? FM._framePhaseSink : null, e0 = pS ? performance.now() : 0;
      FM.canvasEdit.update();
      if (pS) { pS.editMs += performance.now() - e0; pS.editN++; }
    }
    if (FM.collab && FM.collab.active && FM.collab.presence) FM.collab.presence.onRender();
  }
  FM.requestRender = function () {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      const _t0 = performance.now();
      _asked = true; try { render(); } finally { _asked = false; }
      const ms = performance.now() - _t0;
      _queuedMs += ms;
      noteMotion(ms);
    });
  };
  let _queuedMs = 0;
  FM._queuedRenderMs = () => _queuedMs;
  const MAX_PREVIEW_PX = 12e6;
  const PLAY_TIERS = [1, 0.8, 0.62, 0.48, 0.36, 0.28];
  let _playTier = 0, _renderAvg = 0, _tierCooldown = 0, _resizePending = false;
  let _coolMin = Infinity, _coolFrames = 0, _coolBudget = 0;
  const COOL_MIN_FRAMES = 3;
  FM._perfState = function () {
    return { tier: _playTier, tiers: PLAY_TIERS.length, factor: PLAY_TIERS[Math.min(PLAY_TIERS.length - 1, _playTier)],
             renderAvg: _renderAvg, gapAvg: _gapAvg, locked: !!_locked, lockAt: _lockAt, dropFrom: _dropFrom,
             climbFrom: _climbFrom, climbLockAt: _climbLockAt, bandHits: _bandHits,
             cooldown: _tierCooldown, ctx: _costCtx, inMotion: !!_inMotion || !!(canvas && canvas.__fmDraft),
             canvasPx: (typeof canvas !== 'undefined' && canvas) ? canvas.width * canvas.height : 0 };
  };
  FM._resetPlayQuality = function () {
    _playTier = 0; _renderAvg = 0; _gapAvg = 0; _tierCooldown = 0; _coolBudget = 0; _skipCost = 0; _costCtx = '';
    _dropFrom = 0; _locked = 0; _lockAt = 0; _noLowerPx = 0;
    _climbFrom = 0; _climbLockAt = 0; _bandHits = 0;
  };
  const DROP_PAYOFF = 0.85;
  const LOCK_ESCAPE = 1.35;
  const LATE_FACTOR = 2.5;
  let _dropFrom = 0, _dropPx = 0, _locked = 0, _lockAt = 0, _skipCost = 0, _costCtx = '';
  const CLIMB_SETTLE_PLAY = 120, CLIMB_SETTLE_DRAG = 40;
  let _climbFrom = 0, _climbPx = 0, _climbBack = 0, _climbLockAt = 0, _climbLockTier = 0, _bandHits = 0;
  let _gapAvg = 0;
  let _lastPlayPaint = 0;
  FM._resetPlayPaint = function () { _lastPlayPaint = 0; };
  let _noLowerPx = 0;
  const MOTION_FRAMES = 3, MOTION_GAP = 500, MOTION_IDLE = 700;
  let _inMotion = false, _mFrames = 0, _mLast = 0, _mIdle = null, _movingCls = false;
  let _pacedFrom = 0, _pacedUntil = 0;
  let _mSlow = false, _asked = false;
  function draftBudget() {
    const now = performance.now();
    if (!FM.playing && !_inMotion && !(_asked && _mSlow && _mFrames > 0 && now - _mLast < MOTION_GAP)) return 0;
    if (((FM.settings && FM.settings.get('playbackQuality')) || 'auto') === 'detail') return 0;
    return FM.playing ? costBudgetMs() / 2 : now - _pacedUntil < MOTION_GAP ? 40 : 12;
  }
  FM._pacedWait = function (ms) {
    const n = performance.now();
    if (!(n - _pacedUntil < 20)) _pacedFrom = n;
    _pacedUntil = n + Math.max(0, ms || 0);
  };
  function noteMotion(ms) {
    if (FM.playing) return;
    if (!_movingCls) { _movingCls = true; document.body.classList.add('fm-moving'); }
    const now = performance.now();
    const waited = _mLast ? Math.max(0, Math.min(now - ms, _pacedUntil) - Math.max(_mLast, _pacedFrom)) : 0;
    const gap = _mLast ? (now - _mLast - waited) : 0;
    if (now - ms - _mLast - waited > MOTION_GAP) { _mFrames = 0; _mSlow = false; }
    _mLast = now; if (ms > 40) _mSlow = true;
    _mFrames++;
    if (!_inMotion && _mFrames >= MOTION_FRAMES) { _inMotion = true; resizeCanvas(); }
    if (_inMotion) notePlaybackCost(ms, (gap > 0 && gap <= MOTION_GAP) ? gap : 0);
    clearTimeout(_mIdle);
    _mIdle = setTimeout(() => {
      _mFrames = 0;
      if (_movingCls) { _movingCls = false; document.body.classList.remove('fm-moving'); }
      _scrubHeld = false; _scrubLast = 0;
      if (_inMotion || (canvas.__fmDraft && !FM.playing)) { _inMotion = false; resizeCanvas(); }
      if (_ghostsHeld && !FM.playing) render();
    }, MOTION_IDLE);
  }

  function playQualityFactor() {
    if (!FM.playing && !_inMotion) return 1;
    const mode = (FM.settings && FM.settings.get('playbackQuality')) || 'auto';
    if (mode === 'detail') return 1;
    if (mode === 'smooth') return PLAY_TIERS[Math.max(2, _playTier)];
    return PLAY_TIERS[Math.min(PLAY_TIERS.length - 1, _playTier)];
  }
  function nextUsefulTier() {
    const px = canvas.width * canvas.height;
    if (_noLowerPx === px) return _playTier;
    const save = _playTier, cur = previewScale();
    let found = _playTier;
    try {
      for (let k = _playTier + 1; k < PLAY_TIERS.length; k++) {
        _playTier = k;
        if (previewScale() !== cur) { found = k; break; }
      }
    } finally { _playTier = save; }
    _noLowerPx = (found === _playTier) ? px : 0;
    return found;
  }
  function prevUsefulTier() {
    const save = _playTier, cur = previewScale();
    let found = _playTier;
    try {
      for (let k = _playTier - 1; k >= 0; k--) {
        _playTier = k;
        if (previewScale() !== cur) { found = k; break; }
      }
    } finally { _playTier = save; }
    return found;
  }
  function costBudgetMs() {
    const projFps = (FM.scene && FM.scene.project && FM.scene.project.fps) || 30;
    return FM.playing ? (1000 / Math.max(1, Math.min(120, projFps))) : (1000 / 60);
  }
  FM._costBudgetMs = costBudgetMs;
  FM._notePlaybackCost = notePlaybackCost;

  function notePlaybackCost(ms, gapMs) {
    if (_resizePending) resizeCanvas();
    if (!FM.playing && !_inMotion) return;
    const mode = (FM.settings && FM.settings.get('playbackQuality')) || 'auto';
    if (mode === 'detail') { _playTier = 0; _dropFrom = 0; _locked = 0; _climbFrom = 0; _bandHits = 0; return; }
    const ctx = FM.playing ? 'play' : 'drag';
    if (ctx !== _costCtx) { _costCtx = ctx; _renderAvg = 0; _gapAvg = 0; _dropFrom = 0; _locked = 0; _lockAt = 0; _noLowerPx = 0; _climbFrom = 0; _climbLockAt = 0; _bandHits = 0; }
    if (_skipCost) { _skipCost = 0; return; }
    _renderAvg = _renderAvg ? (_renderAvg * 0.8 + ms * 0.2) : ms;
    if (gapMs > 0) _gapAvg = _gapAvg ? (_gapAvg * 0.8 + gapMs * 0.2) : gapMs;
    if (_tierCooldown > 0) {
      _tierCooldown--;
      if (_coolBudget && (gapMs > 0 || !FM.playing)) {
        _coolMin = Math.min(_coolMin, Math.max(ms, gapMs > 0 ? gapMs : 0));
        if (++_coolFrames >= COOL_MIN_FRAMES && _coolMin * _coolFrames >= _coolBudget) _tierCooldown = 0;
      }
      return;
    }
    const budget = costBudgetMs();
    const before = _playTier;
    const late = _gapAvg > budget * LATE_FACTOR ? Math.max(0, _gapAvg - budget) : 0;
    const cost = Math.max(_renderAvg, late);
    if (_locked && cost > _lockAt * LOCK_ESCAPE) _locked = 0;
    if (_dropFrom && canvas.width * canvas.height === _dropPx) _dropFrom = 0;
    let climbMiss = false;
    if (_climbFrom) {
      climbMiss = canvas.width * canvas.height !== _climbPx && cost > budget * 0.72;
      if (climbMiss) { _climbLockAt = _climbFrom; _climbLockTier = _climbBack; }
      _climbFrom = 0;
    }
    if (_climbLockAt && _playTier === _climbLockTier && cost * LOCK_ESCAPE < _climbLockAt) _climbLockAt = 0;
    if (climbMiss) {
      _playTier = _climbBack; _dropFrom = 0;
    } else if (_dropFrom && cost > _dropFrom * DROP_PAYOFF) {
      _playTier--; _locked = 1; _lockAt = _dropFrom; _dropFrom = 0;
    } else if (cost > budget * 0.72 && _playTier < PLAY_TIERS.length - 1 && !_locked) {
      const nt = nextUsefulTier();
      if (nt > _playTier) { _dropFrom = cost; _dropPx = canvas.width * canvas.height; _playTier = nt; }
    } else if (cost < budget * 0.30 && _playTier > 0) {
      _dropFrom = 0; _playTier--;
    } else if (cost <= budget * 0.72) {
      _dropFrom = 0;
      if (_playTier > 0 && !(_climbLockAt && _playTier === _climbLockTier) && ++_bandHits >= (FM.playing ? CLIMB_SETTLE_PLAY : CLIMB_SETTLE_DRAG)) {
        _bandHits = 0;
        const up = prevUsefulTier();
        if (up < _playTier) { _climbFrom = cost; _climbPx = canvas.width * canvas.height; _climbBack = _playTier; _playTier = up; }
      }
    }
    if (_playTier !== before || cost > budget * 0.72) _bandHits = 0;
    if (_playTier !== before) {
      _tierCooldown = FM.playing ? 24 : 8; _renderAvg = 0; _gapAvg = 0; _skipCost = 1;
      _coolMin = Infinity; _coolFrames = 0; _coolBudget = _tierCooldown * budget;
      _resizePending = true;
    }
    maybeOfferPerfProbe(cost, budget, _playTier >= PLAY_TIERS.length - 1 || !!_locked);
  }
  const STRUGGLE_HITS = 120;
  let _struggleHits = 0, _perfOffered = 0;
  FM._perfOfferState = function () { return { hits: _struggleHits, offered: !!_perfOffered }; };
  FM._resetPerfOffer = function () { _struggleHits = 0; _perfOffered = 0; };

  function maybeOfferPerfProbe(cost, budget, spent) {
    if (_perfOffered) return;
    if (!FM.playing || FM._exporting) { _struggleHits = 0; return; }
    if (!FM.perfProbe || !FM.perfProbe.run || FM.perfProbe.running) return;
    if (!(spent && cost > budget)) { _struggleHits = 0; return; }
    if (++_struggleHits < STRUGGLE_HITS) return;
    _perfOffered = 1;
    FM.toast('Playback is struggling. Tap to measure what\u2019s slow', 7000, FM.startPerfMeasure);
  }
  FM._maybeOfferPerfProbe = maybeOfferPerfProbe;
  FM.startPerfMeasure = function (ms) {
    if (!FM.perfProbe || !FM.perfProbe.run || FM.perfProbe.running) return false;
    FM.toast('Measuring for ten seconds. Keep using the app', 3200);
    return FM.perfProbe.run(ms || 10000, (report) => {
      try { localStorage.setItem('fm.lastPerfReport', report); } catch (e) {}
      if (FM.toast) FM.toast('Measurement ready. Tap to copy it', 9000, () => {
        const say = (m) => { if (FM.toast) FM.toast(m, 4000); };
        try {
          navigator.clipboard.writeText(report).then(
            () => say('Copied. Paste it to me'),
            () => say('Could not copy here: Settings ▸ App settings ▸ What\u2019s slow ▸ Copy'));
        } catch (e) {
          say('Could not copy here: Settings ▸ App settings ▸ What\u2019s slow ▸ Copy');
        }
      });
    });
  };
  FM.playbackQualityInfo = function () {
    return { tier: _playTier, factor: PLAY_TIERS[_playTier], effective: playQualityFactor(),
      avgFrameMs: +_renderAvg.toFixed(2), avgGapMs: +_gapAvg.toFixed(2), inMotion: _inMotion, mode: (FM.settings && FM.settings.get('playbackQuality')) || 'auto',
      dropFrom: +_dropFrom.toFixed(2), locked: !!_locked, lockAt: +_lockAt.toFixed(2), costCtx: _costCtx };
  };
  const PREVIEW_SS = 1.25;
  const MIN_PREVIEW_SCALE = 0.34;
  function previewScale() {
    const P = FM.scene.project;
    const dpr = window.devicePixelRatio || 1;
    const zoom = (FM.viewport && FM.viewport.scale) || FM.canvasZoom || 1;
    const wrap = document.getElementById('canvas-wrap');
    const cssW = wrap ? wrap.clientWidth : 0;
    if (!cssW || !P.width) return 1;
    const detail = ((FM.settings && FM.settings.get('playbackQuality')) || 'auto') === 'detail';
    let s = (cssW * dpr * zoom) / P.width;
    if (!detail && s < 1) s = Math.min(1, s * PREVIEW_SS);
    const floor = detail ? 1 : MIN_PREVIEW_SCALE;
    s = Math.max(floor, Math.min(4, s));
    const budget = Math.sqrt(MAX_PREVIEW_PX / (P.width * P.height));
    if (s > budget) s = Math.max(floor, budget);
    const fr = FM.adjNeedsFrame ? FM.adjNeedsFrame(FM.scene) : null;
    if (fr && s > fr.maxScale) s = fr.maxScale;
    const q = playQualityFactor();
    if (q < 1) s = Math.max(0.25, s * q);
    return Math.round(s * 100) / 100;
  }
  const CROP_MARGIN = 0.18;
  function previewCrop() {
    const P = FM.scene.project;
    const wrap = document.getElementById('canvas-wrap');
    const stage = document.getElementById('stage');
    const zoom = (FM.viewport && FM.viewport.scale) || 1;
    if (!wrap || !stage || zoom < 1.35) return null;
    if (FM.adjNeedsFrame && FM.adjNeedsFrame(FM.scene)) return null;
    const wr = wrap.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (!(wr.width > 0 && wr.height > 0 && sr.width > 0 && sr.height > 0)) return null;
    let u0 = (Math.max(sr.left, wr.left) - wr.left) / wr.width;
    let u1 = (Math.min(sr.right, wr.right) - wr.left) / wr.width;
    let v0 = (Math.max(sr.top, wr.top) - wr.top) / wr.height;
    let v1 = (Math.min(sr.bottom, wr.bottom) - wr.top) / wr.height;
    if (!(u1 > u0 && v1 > v0)) return null;
    const mu = (u1 - u0) * CROP_MARGIN, mv = (v1 - v0) * CROP_MARGIN;
    u0 = Math.max(0, u0 - mu); u1 = Math.min(1, u1 + mu);
    v0 = Math.max(0, v0 - mv); v1 = Math.min(1, v1 + mv);
    if ((u1 - u0) > 0.92 && (v1 - v0) > 0.92) return null;
    return { x: u0 * P.width, y: v0 * P.height, w: (u1 - u0) * P.width, h: (v1 - v0) * P.height, u0: u0, v0: v0, u1: u1, v1: v1 };
  }

  function resizeCanvas() {
    sizeCanvas();
    render();
    syncDrawOverlay();
  }
  function syncDrawOverlay() { if (FM.drawTool && FM.drawTool.sync) FM.drawTool.sync(); }
  function sizeCanvas() {
    _resizePending = false;
    _noLowerPx = 0;
    const P = FM.scene.project;
    const wrapEl = document.getElementById('canvas-wrap');
    if (wrapEl && (canvas.style.position === 'absolute' || wrapEl.style.height)) {
      canvas.style.position = ''; canvas.style.left = ''; canvas.style.top = '';
      canvas.style.width = ''; canvas.style.height = '';
      wrapEl.style.width = ''; wrapEl.style.height = '';
      void wrapEl.offsetHeight;
    }
    document.documentElement.style.setProperty('--comp-ar', P.width + ' / ' + P.height);
    const crop = previewCrop();
    const dpr = window.devicePixelRatio || 1;
    const zoom = (FM.viewport && FM.viewport.scale) || 1;
    let w, h;
    if (crop) {
      let s = ((wrapEl.getBoundingClientRect().width / P.width) * dpr);
      s = Math.max(1, Math.min(6, s));
      const q = playQualityFactor();
      if (q < 1) s = Math.max(0.25, s * q);
      const px = crop.w * crop.h * s * s;
      if (px > MAX_PREVIEW_PX) s = Math.max(1, s * Math.sqrt(MAX_PREVIEW_PX / px));
      w = Math.max(1, Math.round(crop.w * s)); h = Math.max(1, Math.round(crop.h * s));
      canvas.__fmCrop = true; canvas.__fmRS = s; canvas.__fmOX = crop.x; canvas.__fmOY = crop.y;
      const kw = wrapEl.offsetWidth, kh = wrapEl.offsetHeight;
      if (kw > 0 && kh > 0) { wrapEl.style.width = kw + 'px'; wrapEl.style.height = kh + 'px'; }
      canvas.style.position = 'absolute';
      canvas.style.left = (crop.u0 * 100) + '%';
      canvas.style.top = (crop.v0 * 100) + '%';
      canvas.style.width = ((crop.u1 - crop.u0) * 100) + '%';
      canvas.style.height = ((crop.v1 - crop.v0) * 100) + '%';
    } else {
      const s = previewScale();
      w = Math.max(1, Math.round(P.width * s)); h = Math.max(1, Math.round(P.height * s));
      canvas.__fmCrop = false; canvas.__fmRS = s; canvas.__fmOX = 0; canvas.__fmOY = 0;
      canvas.style.position = ''; canvas.style.left = ''; canvas.style.top = '';
      canvas.style.width = ''; canvas.style.height = '';
    }
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  FM.previewSpan = function () { return (canvas.width / (canvas.__fmRS || 1)) || FM.scene.project.width || 1; };
  FM.previewDispScale = function () { const r = (FM._hugSeam && FM._hugSeam.canvasRect && FM._hugSeam.canvasRect()) || canvas.getBoundingClientRect(); return (r.width / FM.previewSpan()) || 1; };
  FM.eventToProject = function (e) {
    const r = canvas.getBoundingClientRect(), sc = canvas.__fmRS || 1;
    return {
      x: (canvas.__fmOX || 0) + ((e.clientX - r.left) / r.width) * (canvas.width / sc),
      y: (canvas.__fmOY || 0) + ((e.clientY - r.top) / r.height) * (canvas.height / sc),
    };
  };

  FM.previewCropInfo = function () { const c = previewCrop(); return c ? { crop: c, backing: canvas.width + '×' + canvas.height, scale: canvas.__fmRS } : null; };
  FM.resizeCanvas = resizeCanvas;
  FM.sizeCanvas = function () { sizeCanvas(); syncDrawOverlay(); };
  let _rsTimer = null, _lastKey = '';
  FM.refreshPreviewScale = function () {
    clearTimeout(_rsTimer);
    _rsTimer = setTimeout(() => {
      const c = previewCrop();
      const st = document.getElementById('stage');
      const sr = st ? st.getBoundingClientRect() : null;
      const stageKey = sr ? ('|' + Math.round(sr.width) + 'x' + Math.round(sr.height)) : '';
      const key = (c ? ('c' + c.u0.toFixed(3) + ',' + c.v0.toFixed(3) + ',' + c.u1.toFixed(3) + ',' + c.v1.toFixed(3)) : ('f' + previewScale().toFixed(2))) + stageKey;
      if (key === _lastKey) return;
      _lastKey = key;
      resizeCanvas();
      const w = document.getElementById('canvas-wrap');
      if (w) { try { w.dispatchEvent(new CustomEvent('fm-viewport', { detail: { crop: c } })); } catch (e) {} }
    }, 120);
  };

  function updateReadout() {
    const f = FM.scene.project.fps || 30;
    const tot = Math.round(FM.time * f), ff = tot % f, s = Math.floor(tot / f), m = Math.floor(s / 60), sec = s % 60;
    const p2 = n => (n < 10 ? '0' : '') + n;
    const smClock = FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.spineWords && FM.spineWords.clock;
    const rdTxt = smClock ? FM.spineWords.clock(FM.time, FM.scene.project.duration) : p2(m) + ':' + p2(sec) + ':' + p2(ff);
    const rdNode = readoutEl.firstChild;
    if (rdNode && rdNode.nodeType === 3 && !rdNode.nextSibling) { if (rdNode.data !== rdTxt) rdNode.data = rdTxt; }
    else readoutEl.textContent = rdTxt;
    const key = !!(FM._fullLook && FM._fullLook()), long = key && rdTxt.length > 8;
    if (key !== readoutEl.classList.contains('t-key')) { readoutEl.classList.toggle('t-key', key); readoutEl.classList.toggle('is-loop', key && !!FM.loop); }
    if (long !== readoutEl.classList.contains('is-long')) readoutEl.classList.toggle('is-long', long);
    const ds = Math.round(FM.scene.project.duration), mm = Math.floor(ds / 60), ss = ds % 60;
    readoutEl.title = FM.scene.layers.length + (FM.scene.layers.length === 1 ? ' layer · ' : ' layers · ') + 'total ' + mm + ':' + String(ss).padStart(2, '0')
      + '\nTap: play / pause · double-click: type a time · hold: loop playback on/off';
    { const _how = document.getElementById('time-readout-how'); if (_how && _how.textContent !== readoutEl.title) _how.textContent = readoutEl.title; }
    const mks = FM.scene.project.markers || [], halfF = 0.5 / f;
    const onMark = mks.some(mk => !mk.thumb && Math.abs(mk.t - FM.time) <= halfF);
    const onThumb = mks.some(mk => mk.thumb && Math.abs(mk.t - FM.time) <= halfF) && !onMark;
    readoutEl.classList.toggle('on-mark', onMark);
    readoutEl.classList.toggle('on-thumb', onThumb);
    const _cl = document.getElementById('tl-centerline');
    if (_cl) { _cl.classList.toggle('on-mark', onMark); _cl.classList.toggle('on-thumb', onThumb); }
    const _ht = document.getElementById('tl-headtap');
    if (_ht && !FM.playing) {
      const _cm = FM.collab && FM.collab.comments, _onCm = !!(_cm && _cm.installed && _cm.installed() && _cm.atHead && _cm.atHead());
      const _hn = (_onCm ? 'Open the comment at ' : onMark ? 'Remove the benchmark at ' : 'Add a benchmark at ') + m + ':' + p2(sec);
      if (_ht.getAttribute('aria-label') !== _hn) _ht.setAttribute('aria-label', _hn);
    }
    if (FM.collab && FM.collab.comments && FM.collab.comments.installed && FM.collab.comments.installed()) FM.collab.comments.syncHead();
    if (FM.inspector && FM.inspector.syncTransform) FM.inspector.syncTransform();
    if (FM.inspector && FM.inspector.syncKeyframeNames) FM.inspector.syncKeyframeNames();
    if (FM.inspector && FM.inspector.syncPlayhead) FM.inspector.syncPlayhead();
    if (FM.inspector && FM.inspector.syncShape) FM.inspector.syncShape();
    if (FM.refreshEasing) FM.refreshEasing();
  }
  FM.previewRate = 1;
  FM._rateWatchers = [];
  FM.onPreviewRate = function (fn) {
    if (typeof fn === 'function' && FM._rateWatchers.indexOf(fn) < 0) FM._rateWatchers.push(fn);
  };
  FM.setPreviewRate = function (r) {
    FM.previewRate = r || 1;
    if (FM.playing && FM.reanchorClock) FM.reanchorClock();
    FM.scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (m && m.el && !layer.reversed) {
        const r = Math.min(16, Math.max(0.0625, (FM.evalProp(layer.speed, FM.time) || 1) * FM.previewRate));
        if (FM.pitchFollowsSpeed) FM.pitchFollowsSpeed(m.el);
        if (FM.pitchForRate) FM.pitchForRate(m.el, r);
        try { m.el.playbackRate = r; } catch (e) {}
      }
    });
    const _prSel = document.getElementById('preview-rate');
    if (_prSel && _prSel.value !== String(FM.previewRate)) _prSel.value = String(FM.previewRate);
    for (let i = 0; i < FM._rateWatchers.length; i++) {
      try { FM._rateWatchers[i](FM.previewRate); } catch (e) { console.warn('rate watcher failed', e); }
    }
    if (FM.playing && FM.audioPlay && FM.scene.layers.some(l => l.type === 'video' && l.reversed && l.visible !== false)) FM.audioPlay.start();
  };

  function updateDropHint() {
    dropHint.classList.toggle('hidden', FM.scene.layers.length > 0);
    hintWords();
  }
  function hintWords() {
    const look = !!(FM.newLook && FM.newLook.on && FM.newLook.on()), pc = dropHint.querySelector('.dh-pc'), simple = !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
    if (pc) {
      if (!pc._or) (pc._or = Array.from(pc.childNodes).slice(1)).forEach(n => n.remove());
      pc.classList.toggle('hidden', !simple);
    }
    dropHint.classList.toggle('dh-on-light', look && lightGround(FM.scene.project.background));
  }
  function lightGround(c) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || ''); if (!m) return false;
    const l = m.slice(1).map(h => { const v = parseInt(h, 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] > 0.16;
  }
  const CLAP_TIMINGS = ['A', 'B', 'C'], CLAP_LINES = ['cyan', 'grey'];
  function clapReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function clapLines() {
    if (!FM.variant || clapReduced()) return;
    dropHint.classList.toggle('dh-grey', FM.variant('clapper.lines', CLAP_LINES) === 'grey');
  }
  function watchClapper() {
    if (!dropHint || dropHint._clapWatch || !window.MutationObserver) return;
    dropHint._clapWatch = true;
    let shown = false;
    const check = function () {
      const on = !dropHint.classList.contains('hidden') && !document.body.classList.contains('home-open');
      if (on && !shown && FM.variant && !clapReduced()) {
        const t = String(FM.variant('clapper.timing', CLAP_TIMINGS) || 'A').toLowerCase();
        dropHint.classList.remove('dh-t-a', 'dh-t-b', 'dh-t-c');
        dropHint.classList.add('dh-t-' + t);
        clapLines();
      }
      shown = on;
    };
    dropHint.addEventListener('animationiteration', function (e) { if (/^dh-clap/.test(e.animationName || '')) clapLines(); });
    const mo = new MutationObserver(check);
    mo.observe(dropHint, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    check();
  }
  FM.refitGroupsFor = function (layer) {
    if (!layer || !FM.scene || !FM.scene.layers) return;
    const L = FM.scene.layers;
    const byId = new Map(L.map(l => [l.id, l]));
    let pid = layer.parent, hops = 0;
    while (pid && hops++ < 64) {
      const g = byId.get(pid);
      if (!g) break;
      if (g.type === 'group') {
        const kids = FM.groupHolds(g.id);
        if (kids.length) {
          const end = Math.max.apply(null, kids.map(k => (k.start || 0) + (k.duration || 0)));
          const nd = Math.max(0.1, FM.fullEditor() && FM.frames.on(end) ? end - (g.start || 0) : Math.round((end - (g.start || 0)) * 1000) / 1000);
          if (Math.abs((g.duration || 0) - nd) > 1e-4) g.duration = nd;
        }
      }
      pid = g.parent;
    }
  };

  FM.autoFitDuration = function () {
    let end = 0;
    FM.scene.layers.forEach(l => { if (l.type === 'camera') return; const e = (l.start || 0) + (l.duration || 0); if (e > end) end = e; });
    end = FM.fullEditor() && FM.frames.on(end) ? FM.frames.near(end) : Math.max(0, Math.round(end * 1000) / 1000);
    const own = FM.film ? FM.film.follow(FM.scene.project.duration, end) : false;
    if (FM.scene.project.duration !== end) FM.scene.project.duration = end;
    if (!own) FM.scene.layers.forEach(l => { if (l.type === 'camera' && (l.start || 0) === 0 && l.duration !== end) l.duration = end; });
    if (FM.time > end) {
      FM.time = end;
      if (!FM.playing) {
        if (FM.seekVideosToTime) FM.seekVideosToTime();
        if (readoutEl) updateReadout();
      }
    }
    const P = FM.scene.project;
    if (P.loopOut != null && P.loopOut > end) P.loopOut = end;
    if (P.loopIn != null && P.loopIn >= end - 0.01) { P.loopIn = null; P.loopOut = null; }
  };

  function refreshAll() {
    if (FM.autoFitDuration) FM.autoFitDuration();
    if (FM.textEdit && FM.textEdit.syncToSelection) FM.textEdit.syncToSelection();
    FM.inspector.refresh();
    if (FM._dockSheet) requestAnimationFrame(FM._dockSheet);
    FM.timeline.rebuild();
    updateDropHint();
    updateReadout();
    render();
    syncTopBar();
    if (FM.notepad && FM.notepad.sync) FM.notepad.sync();
    FM.syncSelectionChrome();
    if (FM.pcTransportLayout) { FM.pcTransportLayout(); FM.pcTransportSync(); }
  }
  FM.refreshAll = refreshAll;
  const WHITE_CHROME = true;
  try { document.body.classList.toggle('white-chrome', WHITE_CHROME); } catch (e) {}
  FM._whiteChrome = WHITE_CHROME;
  FM.syncSelectionChrome = function () {
    const n = FM.selectionIds ? FM.selectionIds().length : 0;
    if (FM._syncViewRail) FM._syncViewRail();
    if (FM.exportCard && FM.exportCard.reselect) FM.exportCard.reselect();
    if (n === 0 && FM.selectMode) FM.selectMode = false;
    const selOwns = !!FM.selectMode || n >= 2;
    const phone = !window.matchMedia || window.matchMedia('(max-width: 700px)').matches;
    const simple = !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
    document.body.classList.toggle('sel-multi', !simple && n >= 2);
    document.body.classList.toggle('sel-mode', !simple && selOwns);
    document.body.classList.toggle('m-editing', !simple && phone && n === 1 && !selOwns);
    document.body.classList.toggle('sm-has-sel', simple && n >= 1);
    if (simple && FM.simpleTools && FM.simpleTools.sync) FM.simpleTools.sync();
    const mb = document.getElementById('m-back');
    if (mb) {
      mb.setAttribute('aria-label',
        selOwns ? 'Done selecting'
        : (phone && n === 1 && !simple) ? 'Close clip options'
        : 'Projects');
    }
    const cnt = document.getElementById('m-selcount');
    if (cnt) cnt.textContent = phone ? (n + ' selected') : (n + (n === 1 ? ' layer selected' : ' layers selected'));
  };
  FM.heldByLock = function (layer) { return !!(layer && layer.locked) && FM.fullEditor(); };
  FM.lockedNo = function (layer, more) {
    if (!FM.heldByLock(layer)) return false;
    if (FM.toast) FM.toast('Layer is locked' + (more || ''), 1600);
    return true;
  };
  FM.heldAround = function (layer) {
    const seen = new Set(); let held = null;
    for (let l = layer; l && !seen.has(l.id);) {
      if ((l === layer || l.type === 'group') && FM.heldByLock(l)) held = l;
      seen.add(l.id); l = l.parent ? FM.layerById(FM.scene, l.parent) : null;
    }
    return held;
  };
  FM.lockedInside = l => (l && l.type === 'group' ? FM.scene.layers.find(m => FM.heldByLock(m) && FM.isAncestor(FM.scene, l.id, m.id)) : null) || null;
  FM.staysPut = l => !!l && (!!l.locked || !!FM.heldAround(l));
  FM.maySteer = l => { const h = FM.heldAround(l); return !h || (h === l && l.type !== 'group'); };
  FM.setLocked = function (layer, on) {
    if (!layer || !!layer.locked === !!on) return;
    if (on) {
      if (FM.endLayerTools) FM.endLayerTools();
      if (!(FM.fxSheetExit && FM.fxSheetExit()) && FM.fxBrowser && FM.fxBrowser.close) FM.fxBrowser.close();
      if (FM.audioFxBrowser && FM.audioFxBrowser.close) FM.audioFxBrowser.close();
    }
    layer.locked = !!on;
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.inspector) FM.inspector.refresh();
    if (FM.canvasEdit) FM.canvasEdit.update();
    if (FM.history) FM.history.commit();
  };
  FM.yieldToLock = function () {
    const by = id => { const l = id ? FM.layerById(FM.scene, id) : null; return l ? FM.heldAround(l) : null; };
    const T = FM.textEdit; if (T && T.isActive && T.isActive() && by(T.layerId()) && T.resync) T.resync();
    FM.scene.layers.filter(l => by(l.id)).forEach(l => FM.cancelGesturesOn(l.id));
    if (FM.groupContext && by(FM.groupContext) && FM.exitGroup) FM.exitGroup(true);
    const ids = FM.selectionIds(), to = [];
    ids.forEach(id => { const h = by(id), x = h ? h.id : id; if (to.indexOf(x) < 0) to.push(x); });
    if (to.join() === ids.join()) return;
    const h = by(FM.scene.selectedId); if (h) FM.scene.selectedId = h.id;
    FM.scene.selectedIds = to;
  };
  FM.deleteRefused = function () {
    const ids = FM.selectionIds(), at = id => FM.layerById(FM.scene, id);
    const inside = FM.lockedInside, tail = l => (l && l.type !== 'group' ? FM.scene.layers.find(m => m.parent === l.id && FM.heldByLock(m)) : null) || null;
    const stay = ids.filter(id => FM.heldAround(at(id)) || inside(at(id)) || tail(at(id)));
    if (!stay.length) return false;
    const go = ids.filter(id => stay.indexOf(id) < 0), say = (m, ms) => { if (FM.toast) FM.toast(m, ms); };
    if (go.length) {
      FM.scene.selectedIds = go; FM.scene.selectedId = go[0];
      const t = stay.length === 1 && !FM.heldAround(at(stay[0])) && tail(at(stay[0]));
      say(t ? '“' + (at(stay[0]).name || 'A layer') + '” stayed: a locked layer follows it' : stay.length > 1 ? stay.length + ' locked layers stayed' : 'The locked layer stayed', 2200);
      return false;
    }
    const one = stay.length === 1 && at(stay[0]), m = one && !FM.heldByLock(one) && inside(one), f = one && !FM.heldAround(one) && tail(one);
    say(f ? '“' + (f.name || 'A layer') + '” follows this layer and is locked: unlock it first' : m ? 'A layer in this group is locked: unlock ' + (m.name || 'it') + ' first' : one ? 'Layer is locked: unlock it first' : 'These layers are locked: unlock them first', 2200);
    return true;
  };
  FM.deletePressed = function () {
    const on = T => !!(T && T.isActive && T.isActive());
    if (on(FM.pointEdit)) FM.pointEdit.delSel();
    else if (on(FM.maskTool)) FM.maskTool.delSel();
    else return on(FM.cropTool) || on(FM.motionPath) || !!(FM.touchupTool && FM.touchupTool.isOpen()) || !!(FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking());
    return true;
  };
  FM.stepPressed = function (dir) {
    if (FM.cropTool && FM.cropTool.isActive()) return FM.cropTool.step(dir);
    if (FM.touchupTool && FM.touchupTool.isOpen()) return FM.touchupTool.step(dir);
    if (FM.history) { if (dir < 0) FM.history.undo(); else FM.history.redo(); }
  };
  FM.fitLayer = function (layer, mode) {
    if (FM.lockedNo(layer)) return;
    const P = FM.scene.project;
    const t = FM.time, size = () => (FM.shownSize && FM.shownSize(layer, t, FM.scene)) || (FM.layerSize ? FM.layerSize(layer) : { w: 100, h: 100 });
    let sz = size();
    if (!sz.w || !sz.h) return;
    layer.transform.anchorX = 0.5; layer.transform.anchorY = 0.5;
    sz = size();
    const middle = (sx, sy) => {
      const dx = sz.ax == null ? 0 : (0.5 - sz.ax) * sz.w * sx * (layer.flipH ? -1 : 1), dy = sz.ay == null ? 0 : (0.5 - sz.ay) * sz.h * sy * (layer.flipV ? -1 : 1);
      const r = (FM.evalProp(layer.transform.rotation, t) || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      FM.setTransform(layer, 'x', Math.round(P.width / 2 - (dx * c - dy * s)), t);
      FM.setTransform(layer, 'y', Math.round(P.height / 2 - (dx * s + dy * c)), t);
    };
    if (mode === 'stretch') {
      FM.setTransform(layer, 'scale', 1, t);
      layer.transform.scaleX = Math.round(P.width / sz.w * 1000) / 1000;
      layer.transform.scaleY = Math.round(P.height / sz.h * 1000) / 1000;
      middle(layer.transform.scaleX, layer.transform.scaleY);
    } else {
      const s = (mode === 'fill' ? Math.max : Math.min)(P.width / sz.w, P.height / sz.h);
      FM.setTransform(layer, 'scale', Math.round(s * 1000) / 1000, t);
      layer.transform.scaleX = 1; layer.transform.scaleY = 1;
      middle(s, s);
    }
    FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.inspector) FM.inspector.refresh();
    if (FM.history) FM.history.commit();
  };
  FM.flipLayer = function (layer, axis) {
    if (FM.lockedNo(layer)) return;
    if (layer && layer.type === 'group' && FM.settleGroupPivot) FM.settleGroupPivot(layer, FM.scene, FM.time);
    if (axis === 'h') layer.flipH = !layer.flipH; else layer.flipV = !layer.flipV;
    FM.requestRender(); if (FM.history) FM.history.commit();
  };
  FM.takenSound = l => !!(l && l.audioOnly === true && l.transform && l.transform.opacity === 0 && !(l.behaviors || []).some(b => b && b.prop === 'opacity' && b.enabled !== false) && (!FM.fullEditor || FM.fullEditor()));
  FM.extractAudio = async function (layer) {
    const hist = FM.history;
    const mine = hist && hist.mute ? hist.mute() : 0;
    let dupId;
    try { dupId = await FM.duplicateLayer(layer.id, true); }
    finally { if (hist && hist.unmute) hist.unmute(mine); }
    const dup = dupId ? FM.layerById(FM.scene, dupId) : null;
    if (!dup) return;
    dup.name = (layer.name || 'Clip') + ' (audio)';
    dup.transform.opacity = 0;
    dup.audioOnly = true;
    if ((!FM.fullEditor || FM.fullEditor()) && FM.withoutLook) FM.withoutLook(dup);
    layer.muted = true;
    FM.refreshAll(); if (FM.history) FM.history.commit();
    const said = 'Audio extracted to its own layer — original muted';
    if (FM.toast) FM.toast(FM.noDash ? FM.noDash(said, ', ') : said);
  };
  FM.canvasSizeOf = function (layer) {
    const m = /^(image|video)$/.test(layer.type) && !(FM.soundOnly && FM.soundOnly(layer)) ? FM.media.get(layer.id) : null;
    if (!m || !(m.width > 0 && m.height > 0)) return null;
    const c = FM.cropOf(layer, FM.time), onSide = FM.quarterOf(layer, FM.time, FM.scene) % 2;
    return FM.fitProjectSize(onSide ? c.h : c.w, onSide ? c.w : c.h);
  };
  function fillFrame(l) {
    const P = FM.scene.project, T = l.transform, moves = k => FM.isAnimated(T[k]);
    ['scaleX', 'scaleY'].forEach(k => { if (!moves(k)) T[k] = 1; });
    const as = more => FM.maskSpace(Object.assign({}, l, { behaviors: null, wiggle: null, _calm: true, transform: Object.assign({}, T, more) }), FM.time, FM.scene);
    const S = as({ scale: 1 }), vals = moves('scale') ? T.scale.kf.map(k => k.v) : [T.scale], top = Math.max.apply(null, vals), rest = Math.min.apply(null, vals.filter(v => v >= top / 2));
    if (!S) { if (!moves('scale')) T.scale = FM.newPlace(l).scale; return; }
    const o = S.map([0, 0]), out = j => { const q = S.back([o[0] + P.width / 2, o[1] + j * P.height / 2]); return 2 * Math.max(Math.abs(q[0]) / S.w, Math.abs(q[1]) / S.h); }, full = Math.max(out(1), out(-1));
    if (!(full > 0 && rest > 0)) return;
    const grow = (k, mid) => { const f = v => mid + (v - mid) * full / rest; if (moves(k)) T[k].kf.forEach(q => { q.v = f(q.v); }); else T[k] = f(T[k]); };
    grow('scale', 0);
    if (!moves('scale')) T.scale = Math.round(T.scale * 1e9) / 1e9;
    if (moves('x') || moves('y')) { const c = FM.newPlace(l); grow('x', c.x); grow('y', c.y); return; }
    const mid = () => as({}).map([0, 0]), way = (k, p) => { T[k] += 1; const q = mid(); T[k] -= 1; return [q[0] - p[0], q[1] - p[1]]; };
    for (let i = 0; i < 8; i++) {
      const p = mid(), x = P.width / 2 - p[0], y = P.height / 2 - p[1], a = way('x', p), b = way('y', p), d = a[0] * b[1] - b[0] * a[1];
      if (Math.abs(d) < 1e-9 || Math.hypot(x, y) < 1e-6) break;
      T.x += (b[1] * x - b[0] * y) / d; T.y += (a[0] * y - a[1] * x) / d;
    }
    T.x = Math.round(T.x * 1e6) / 1e6; T.y = Math.round(T.y * 1e6) / 1e6;
  }
  function overFrame(q) {
    const T = q.transform, P = FM.scene.project;
    if (q.type !== 'shape' || q.shape !== 'rect' || q.parent || typeof q.shapeW !== 'number' || typeof q.shapeH !== 'number' || ['x', 'y', 'scale', 'scaleX', 'scaleY'].some(k => FM.isAnimated(T[k])) || ['z', 'rotation', 'rotationX', 'rotationY', 'skewX', 'skewY'].some(k => T[k])) return false;
    const S = FM.maskSpace(q, FM.time, FM.scene);
    return !!S && [[0, 0], [P.width, 0], [0, P.height], [P.width, P.height]].every(p => { const b = S.back(p); return Math.max(Math.abs(b[0]) / S.w, Math.abs(b[1]) / S.h) <= 0.501; });
  }
  function canvasTo(id, to) {
    const l = FM.layerById(FM.scene, id), P = FM.scene.project, L = FM.scene.layers;
    if (!l) return;
    const near = (v, n, by) => typeof v === 'number' && Math.abs(v - n) <= by;
    const asNew = L.filter(q => { if (q === l || q.parent || !/^(image|video)$/.test(q.type)) return false; const n = FM.newPlace(q), t = q.transform; return near(t.x, n.x, 0.5) && near(t.y, n.y, 0.5) && near(t.scale, n.scale, n.scale * 0.002); });
    const kx = to.w / P.width, ky = to.h / P.height, over = L.filter(overFrame).map(q => ({ q: q, w: q.shapeW * kx, h: q.shapeH * ky, at: { x: q.transform.x * kx, y: q.transform.y * ky, scale: q.transform.scale } }));
    FM.rescaleProjectContents(L, P.width, P.height, to.w, to.h);
    P.width = to.w; P.height = to.h; P.sizePicked = true;
    over.forEach(o => { o.q.shapeW = o.w; o.q.shapeH = o.h; Object.assign(o.q.transform, o.at); });
    asNew.forEach(q => { Object.assign(q.transform, FM.newPlace(q)); });
    fillFrame(l);
    FM.resizeCanvas(); FM.refreshAll(); if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Canvas set to ' + to.w + ' × ' + to.h);
  }
  FM.canvasToLayer = function (layer) {
    const to = FM.canvasSizeOf(layer), CL = FM.collab, id = layer.id;
    if (!to || FM.lockedNo(layer) || (CL && CL.active && CL.readOnly && CL.readOnly())) return;
    if (!(CL && CL.othersHere && CL.othersHere() && FM.ask)) { canvasTo(id, to); return; }
    FM.ask({ title: 'Change the canvas for everyone?', ok: 'Change it',
      message: 'This changes the canvas to ' + to.w + ' × ' + to.h + ' for everyone in this project, not only for you.' })
      .then(yes => { if (yes) canvasTo(id, to); });
  };
  FM.convertToOutline = function (layer) {
    if (layer.type !== 'shape') return;
    const cv = FM.shapeToPoints(layer);
    layer.shape = 'path'; layer.subs = cv.subs; delete layer.points; delete layer.shp; layer.closed = cv.closed;
    layer.fillMode = 'none';
    if (!layer.stroke) layer.stroke = { enabled: true, width: 6, color: '#ffffff' };
    layer.stroke.enabled = true; if (!layer.stroke.width) layer.stroke.width = 6;
    FM.requestRender(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Converted to outline. Customise Points to reshape it');
  };
  const CLIP_NO_PIXELS = { null: 1, camera: 1, adjustment: 1, group: 1, audio: 1 }, cutsOnly = l => l.blendMode === 'mask-include' || l.blendMode === 'mask-exclude';
  FM.CLIP_NOTHING_BELOW = 'Nothing below this layer to clip. Add a layer under it first.';
  FM.clipHasBelow = function (layer, scene) {
    const ls = ((scene || FM.scene) || {}).layers || [];
    let i = ls.indexOf(layer);
    if (i < 0 && layer && layer.id != null) i = ls.findIndex(l => l && l.id === layer.id);
    if (!layer || i < 0) return true;
    const span = l => { const s0 = Number(l.start) || 0, d = Number(l.duration); return [s0, d > 0 ? s0 + d : Infinity]; };
    const over = l => { const o = []; for (let p = l; p && p.parent && o.length < 64;) { p = ls.find(q => q && q.id === p.parent); if (p) o.push(p); } return o; };
    const inn = l => over(l).filter(p => p.type === 'group');
    const sheet = inn(layer).find(p => FM.groupSheet && FM.groupSheet(p, FM.time || 0));
    const inMask = sheet && sheet.maskGroup && FM.groupMaskOf ? FM.groupMaskOf(sheet, scene || FM.scene, FM.time || 0) : null;
    const unseen = l => !l || CLIP_NO_PIXELS[l.type] === 1 || l.visible === false || cutsOnly(l) || !!(FM.soundOnly && FM.soundOnly(l)) || over(l).some(p => p.id !== layer.id && p.type === 'group' && p.visible === false) || inn(l).some(p => p.id !== layer.id && cutsOnly(p));
    const own = layer.type === 'group' ? ls.filter(l => !unseen(l) && inn(l).some(p => p.id === layer.id)).map(span) : [], on = layer.type !== 'group' ? [span(layer)] : own.length ? own : [[-Infinity, Infinity]];
    for (let k = i + 1; k < ls.length; k++) {
      const l = ls[k];
      if (!l || CLIP_NO_PIXELS[l.type] === 1 || l.visible === false || cutsOnly(l)) continue;
      const up = inn(l); if ((FM.soundOnly && FM.soundOnly(l)) || over(l).some(p => p.type === 'group' && p.visible === false) || up.some(p => p.id === layer.id || cutsOnly(p)) || (sheet && up.indexOf(sheet) < 0)) continue;
      if (inMask && inMask(l) !== inMask(layer)) continue;
      const b = span(l);
      if (on.some(a => b[0] < a[1] && a[0] < b[1])) return true;
    }
    return false;
  };
  FM.toggleClippingMask = function (layer) {
    if (FM.lockedNo(layer)) return;
    const on = layer.blendMode !== 'mask-include';
    if (on && !FM.clipHasBelow(layer)) { if (FM.toast) FM.toast(FM.CLIP_NOTHING_BELOW); return; }
    layer.blendMode = on ? 'mask-include' : 'normal';
    FM.requestRender(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast(layer.blendMode === 'mask-include' ? 'Clipping mask on' : 'Clipping mask off');
  };
  FM.setLayerLabel = function (layer, hex) {
    if (hex == null) delete layer.labelColor; else layer.labelColor = hex;
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
  };
  FM.openParentPicker = function (layer, x, y, at) {
    if (FM.lockedNo(FM.heldAround(layer))) return;
    const mkThumb = (L) => FM.thumbOf(L, 'ctx-thumb');
    const mkGlyph = (g, name) => { const s = document.createElement('span'); s.className = 'ctx-thumb ctx-thumb-glyph'; const d = name && FM.drawnIcon ? FM.drawnIcon(name) : null; if (d) { s.appendChild(d); s.setAttribute('data-em', name); } else s.textContent = g; return s; };
    const cands = FM.scene.layers.filter(l => l.id !== layer.id && l.type !== 'camera' && FM.maySteer(l) && !(FM.isAncestor && FM.isAncestor(FM.scene, layer.id, l.id)));
    const link = (id, said, ms) => { const note = FM.relinkParent(layer, id); FM.refreshAll(); if (FM.history) FM.history.commit(); if (FM.toast) FM.toast(note ? said + '. ' + note : said, note ? 5000 : ms); };
    const items = [{ label: 'None', checked: !layer.parent, iconEl: mkGlyph('⊘', 'none'), action: () => link(null, 'Parent removed', 1200) }, { sep: true }];
    if (!cands.length) items.push({ label: 'No other layers to attach to', disabled: true });
    cands.forEach(c => items.push({ label: (c.name || c.type), checked: layer.parent === c.id, iconEl: mkThumb(c), action: () => link(c.id, 'Parented to ' + (c.name || c.type), 1300) }));
    if (FM.contextMenu) FM.contextMenu.show(Math.max(8, x), y, items, at);
  };
  function canParent() {
    const s = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
    return !!s && (!!s.parent || FM.scene.layers.some(l => l.id !== s.id && l.type !== 'camera' && FM.maySteer(l) && !(FM.isAncestor && FM.isAncestor(FM.scene, s.id, l.id))));
  }
  FM.canParent = canParent;
  FM.openGroup = function () {
    if (!FM.groupContext || !FM.newLook || !FM.newLook.on || !FM.newLook.on()) return null;
    const id = FM._liveGroupCtx ? FM._liveGroupCtx() : FM.groupContext;
    return (id && FM.layerById(FM.scene, id)) || null;
  };
  FM.placeName = function () { const g = FM.openGroup(); return g ? (g.name || '').trim() || 'Group' : (FM.scene.project.name || '').trim() || 'Untitled'; };
  FM.placeWord = function () { return FM.openGroup() ? 'Group name' : 'Project name'; };
  const markOf = f => { const p = f && f.previousElementSibling; return p && p.classList.contains('grp-mark') ? p : null; };
  FM.placeMark = function (field, on) {
    let m = markOf(field);
    if (!on) { if (m) m.remove(); return null; }
    if (m) return m;
    const NS = 'http://www.w3.org/2000/svg';
    m = document.createElementNS(NS, 'svg');
    m.setAttribute('class', 'grp-mark'); m.setAttribute('viewBox', '0 0 24 24'); m.setAttribute('aria-hidden', 'true');
    FM.MARK.group.forEach(p => { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', p[0]); e.setAttribute('fill', 'currentColor'); m.appendChild(e); });
    field.parentNode.insertBefore(m, field);
    return m;
  };
  function syncTopBar() {
    const sel = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
    const pn = document.getElementById('proj-name');
    if (pn && document.activeElement !== pn) { pn.value = sel ? (sel.name || '') : FM.placeName(); pn.title = sel ? 'Layer name' : FM.placeWord(); }
    if (pn) pn.classList.toggle('is-dupe', !sel);
    const held = !!(FM.inspector && FM.inspector._full && FM.inspector._full.holds && FM.inspector._full.holds(sel));
    const pns = document.getElementById('proj-name-s');
    if (pns && !held && document.activeElement !== pns) {
      const many = sel && FM.selectionIds && document.body.classList.contains('n-line') ? FM.selectionIds().length : 0;
      pns.value = many > 1 ? many + ' layers' : sel ? (sel.name || '') : FM.placeName();
      pns.title = many > 1 ? 'Layers chosen' : sel ? 'Layer name' : FM.placeWord();
      pns.readOnly = many > 1; pns.classList.toggle('is-many', many > 1);
      pns.setAttribute('aria-label', pns.title); FM.placeMark(pns, !sel && !!FM.openGroup());
    }
    const pnsLbl = sel || !FM.fullEditor || !FM.fullEditor() ? document.querySelector('#inspector-panel .panel-title-label') : null;
    if (pnsLbl && !held) pnsLbl.textContent = sel ? 'Layer' : FM.fullEditor && !FM.fullEditor() ? 'Project' : 'Inspector';
    const pnt = document.getElementById('proj-name-t'), pname = FM.placeName(), grp = !!FM.openGroup();
    if (pnt && (!!markOf(pnt) !== grp || (document.activeElement !== pnt && pnt.value !== pname))) { if (document.activeElement !== pnt) pnt.value = pname; if (FM.pcTransportName) FM.pcTransportName(document.getElementById('transport')); }
    const pnm = document.getElementById('proj-name-m');
    if (pnm) { if (document.activeElement !== pnm && pnm.value !== pname) pnm.value = pname; pnm.setAttribute('aria-label', FM.placeWord()); FM.placeMark(pnm, grp); }
    const pcOwns = !!document.getElementById('t-sel');
    const delBtn = document.getElementById('btn-del-layer');
    if (delBtn && !pcOwns) delBtn.style.display = sel ? '' : 'none';
    const parBtn = document.getElementById('btn-parent');
    const mPar = document.getElementById('m-dup'), up = sel && sel.parent ? FM.layerById(FM.scene, sel.parent) : null;
    if (parBtn && !pcOwns) parBtn.style.display = canParent() ? '' : 'none';
    if (mPar) mPar.style.display = !sel || canParent() ? '' : 'none';
    [parBtn, mPar].forEach(b => {
      if (!b) return;
      b.classList.toggle('active', !!up); b.setAttribute('aria-pressed', up ? 'true' : 'false');
      b.title = up ? 'Parent: this layer follows ' + (up.name || up.type) : 'Parent: link this layer to another layer';
      if (b === mPar) b.setAttribute('aria-label', up ? 'Parent: this layer follows ' + (up.name || up.type) : 'Parent this layer to another');
    });
    const grpBtn = document.getElementById('btn-group');
    const nSel = (FM.selectionIds ? FM.selectionIds().length : 0);
    if (grpBtn) grpBtn.style.display = nSel >= 2 ? '' : 'none';
    const mgBtn = document.getElementById('btn-maskgroup');
    if (mgBtn) mgBtn.style.display = nSel >= 2 ? '' : 'none';
    if (FM.pcTransportLayout) FM.pcTransportLayout();
    if (FM.pcTransportSync) FM.pcTransportSync();
  }
  FM.syncTopBar = syncTopBar;
  function dropAudioGraph(m) {
    if (!m || !FM.audioFxLive) return;
    if (m._afxChain) { try { m._afxChain.dispose(); } catch (e) {} m._afxChain = null; }
    if (m._mes) { try { m._mes.disconnect(); } catch (e) {} m._mes = null; }
    m._afxSig = '';
  }
  FM.dropAudioGraph = dropAudioGraph;
  FM.canvasZoom = 1;
  const CZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
  FM.setCanvasZoom = function (z) {
    z = Math.max(0.25, Math.min(8, z));
    if (FM.viewport) { FM.viewport.scale = z; FM.viewport.apply(); }
    else FM.canvasZoom = z;
  };
  FM.zoomCanvasStep = function (dir) {
    let i = CZOOMS.findIndex(v => v >= FM.canvasZoom - 1e-3);
    if (i < 0) i = CZOOMS.length - 1;
    if (dir > 0 && CZOOMS[i] > FM.canvasZoom + 1e-3) i--;
    const z = CZOOMS[Math.max(0, Math.min(CZOOMS.length - 1, i + dir))];
    if (dir < 0 && z > FM.canvasZoom) return;
    FM.setCanvasZoom(z);
  };
  function limitDim(b, off) {
    if (!b) return;
    b.classList.toggle('dim', !!off);
    if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }
  FM.sourceEnd = function (m) {
    const elEnd = (m && m.el && isFinite(m.el.duration) && m.el.duration > 0) ? m.el.duration : 0;
    const decEnd = (m && isFinite(m.duration) && m.duration > 0) ? m.duration : 0;
    return Math.max(elEnd, decEnd) || Infinity;
  };
  FM.pastSourceEnd = function (m, local) { return local != null && local >= FM.sourceEnd(m); };
  const PRIME_AFTER_MS = 700;
  function seekTargetFor(m, local) {
    return FM.frameSeekTarget ? FM.frameSeekTarget(local, m.duration)
                              : Math.min(Math.max(local, 0), Math.max(0, (m.duration || 0) - 0.001));
  }
  function gridFrame(t) { const fps = (FM.scene.project && FM.scene.project.fps) || 30, k = Math.floor(t * fps + Math.min(1e-3, fps * 5e-5)) / fps; return Math.abs(t - k) < 1e-6 ? t : k; }
  function restingFrame(t) { const at = FM._endInstantTime ? FM._endInstantTime(FM.scene, t) : t; return at < t ? gridFrame(at) : t; }
  FM.playheadSeekTarget = function (m) {
    if (!m || !FM.scene || !FM.media || !FM.layerLocalTime) return null;
    const layers = FM.scene.layers || [];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (!l || l.type !== 'video' || FM.media.get(l.id) !== m) continue;
      const local = FM.layerLocalTime(l, FM.playing ? FM.time : restingFrame(FM.time));
      if (local != null) return seekTargetFor(m, local);
    }
    return null;
  };
  function heardNow(m) {
    const A = FM.audioFxLive;
    if (!A || typeof A.auditioning !== 'function' || !FM.scene) return false;
    return (FM.scene.layers || []).some(function (l) { return !!l && FM.media.get(l.id) === m && A.auditioning(l); });
  }

  function primeIfStillCold(m) {
    const el = m.el;
    if (!el || el._fmPrimed || el._fmPrimeT || typeof el.play !== 'function') return;
    el._fmPrimeT = setTimeout(function () {
      el._fmPrimeT = 0;
      const waited = !!el._fmPrimeWaited;
      el._fmPrimeWaited = false;
      if (m.el !== el || el._fmPrimed) return;
      if (FM.playing || FM._exporting || (FM.seekBusy && FM.seekBusy(m))) return;
      if (!el.paused || heardNow(m)) return;
      if (!FM.scene || !(FM.scene.layers || []).some(function (l) { return FM.media.get(l.id) === m; })) return;
      if (!(el.readyState < 2)) return;
      if (el.seeking && !waited) { el._fmPrimeWaited = true; primeIfStillCold(m); return; }
      el._fmPrimed = true;
      try { el.addEventListener('emptied', function () { el._fmPrimed = false; }, { once: true }); } catch (e) {}
      const wasMuted = el.muted, wasVol = el.volume;
      try { el.muted = true; } catch (e) {}
      const back = function () {
        if (FM.playing || heardNow(m)) return;
        try { el.pause(); } catch (e) {}
        try { el.muted = wasMuted; } catch (e) {}
        try { el.volume = wasVol; } catch (e) {}
        if (FM._exporting || (FM.seekBusy && FM.seekBusy(m))) return;
        const t = FM.playheadSeekTarget(m);
        if (t != null) { try { el.currentTime = t; } catch (e) {} }
      };
      let p = null;
      try { p = el.play(); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') p.then(back, back); else back();
    }, PRIME_AFTER_MS);
  }
  FM._primeAfterMs = PRIME_AFTER_MS;
  FM.seekVideosToTime = function (opts) {
    if (FM._exporting) return;
    const exact = !!(opts && opts.exact), at = FM.playing ? FM.time : restingFrame(FM.time);
    FM.scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (!m || !m.el) return;
      if (FM.seekBusy && FM.seekBusy(m)) return;
      const local = FM.layerLocalTime(layer, at);
      if (local == null) return;
      if (layer.reversed && FM.frameCacheHas(m.frameCache, local)) return;
      const target = seekTargetFor(m, local);
      const cur = m.el.currentTime || 0;
      const noFrame = m.el.readyState < 2 && !m.el.seeking;
      if (!noFrame && Math.abs(cur - target) < (exact ? 0.001 : (0.5 / (FM.scene.project.fps || 30)))) return;
      try { m.el.currentTime = target; } catch (e) {}
      if (noFrame) primeIfStillCold(m);
    });
    if (FM.transitionSeeks) FM.transitionSeeks(FM.scene, FM.time).forEach(s => {
      const m = FM.media.get(s.layer.id);
      if (!m || !m.el || (FM.seekBusy && FM.seekBusy(m))) return;
      const target = FM.frameSeekTarget ? FM.frameSeekTarget(s.local, m.duration) : Math.min(Math.max(s.local, 0), Math.max(0, (m.duration || 0) - 0.001));
      if (Math.abs((m.el.currentTime || 0) - target) < (exact ? 0.001 : (0.5 / (FM.scene.project.fps || 30)))) return;
      try { m.el.pause(); m.el.muted = true; m.el.currentTime = target; } catch (e) {}
    });
  };
  let toastSeq = 0;
  FM.staleShellNotice = function (ver, net) {
    if (!ver) return null;
    const which = (/^v\d/.test(ver)) ? ver : 'an older build';
    if (net && net.latest === null) {
      return 'No signal. FreeMotion opened from its offline copy' + (/^v\d/.test(ver) ? ' (' + ver + ')' : '') +
             '. Everything still saves on this phone.';
    }
    if (net && !(/^v\d/.test(net.latest || '') && net.latest !== ver)) return null;
    return 'Your connection dropped on refresh, so FreeMotion loaded ' + which +
           ' from its offline copy. That is why it looks old. Close it and open it again to get the latest, or tap the version chip.';
  };
  FM.latestBuild = function () {
    if (navigator.onLine === false) return Promise.resolve(null);
    const url = location.href.split('?')[0].split('#')[0];
    return new Promise(res => {
      const ctl = window.AbortController ? new AbortController() : null;
      const t = setTimeout(() => { try { if (ctl) ctl.abort(); } catch (_) {} res(null); }, 8000);
      const done = v => { clearTimeout(t); res(v); };
      try {
        fetch(url, ctl ? { cache: 'no-store', signal: ctl.signal } : { cache: 'no-store' })
          .then(r => (r && r.ok ? r.text().then(html => { const m = html.match(/>\s*(v\d+\.\d+)\s*<\/span>/); done(m ? m[1] : ''); }) : done('')))
          .catch(() => done(null));
      } catch (_) { done(null); }
    });
  };
  FM.checkStaleShell = function () {
    if (!window.caches || !navigator.serviceWorker) return Promise.resolve(null);
    return caches.open('freemotion-v1')
      .then(c => c.match('served-stale-shell').then(r => r ? r.text().then(t => ({ c: c, v: t })) : null))
      .then(hit => {
        if (!hit) return null;
        try { hit.c.delete('served-stale-shell'); } catch (_) {}
        return FM.latestBuild().then(latest => {
          const msg = FM.staleShellNotice(hit.v, { latest: latest });
          if (msg && FM.toast) FM.toast(msg, 9000);
          return msg;
        });
      })
      .catch(() => null);
  };
  FM.boxSays = function (box, says) {
    if (!box) return;
    const put = () => { const s = String(says()); if (box.value !== s) box.value = s; };
    box.addEventListener('change', put);
    box.addEventListener('blur', put);
    box.addEventListener('keydown', e => { if (e.key === 'Enter') put(); });
  };
  let modalSession = null;
  FM.modalFocus = function (dialog, opener) {
    if (opener === null) {
      if (modalSession && modalSession.dialog === dialog) modalSession.close();
      return;
    }
    if (modalSession && modalSession.dialog === dialog && !dialog.classList.contains('hidden')) return;
    if (modalSession) modalSession.close();
    const back = opener || document.activeElement, saved = [];
    let lifted = [];
    const isolate = () => {
      const live = new Set();
      lifted = Array.from(document.querySelectorAll('.pop-src'));
      [dialog].concat(lifted).forEach(n => {
        for (; n && n !== document.body; n = n.parentElement) live.add(n);
      });
      live.forEach(branch => {
        Array.from(branch.parentElement.children).forEach(n => {
          if (live.has(n) || ['toast', 'fm-ask', 'ctx-menu'].indexOf(n.id) >= 0 || n.matches('[role=status],[role=alert],[aria-live]:not([aria-live=off])') || saved.some(s => s[0] === n)) return;
          if (n.classList.contains('fm-edge')) return;
          saved.push([n, n.getAttribute('inert')]);
          n.inert = true;
        });
      });
    };
    const restore = () => {
      saved.forEach(([n, value]) => { if (n.inert) { if (value === null) n.removeAttribute('inert'); else n.setAttribute('inert', value); } });
      saved.length = 0;
    };
    isolate();
    const lifts = new MutationObserver(() => {
      const now = Array.from(document.querySelectorAll('.pop-src'));
      if (now.length === lifted.length && now.every((n, i) => n === lifted[i])) return;
      restore(); isolate();
    });
    const shown = id => { const n = document.getElementById(id); return n && !n.classList.contains('hidden') ? n : null; };
    const controls = () => [dialog, shown('ctx-menu')].filter(Boolean).reduce((all, scope) => all.concat(Array.from(scope.querySelectorAll('button, input, select, textarea, a[href], [tabindex]'))), []).filter(n =>
      !n.disabled && n.tabIndex >= 0 && !n.closest('[inert]') && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden');
    const focusFirst = () => {
      if (!dialog.hasAttribute('tabindex')) dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
    };
    const trap = e => {
      if (e.key !== 'Tab' || shown('fm-ask')) return;
      const active = document.activeElement, menu = shown('ctx-menu');
      if (active !== document.body && !dialog.contains(active) && !(menu && menu.contains(active))) return;
      const list = controls(), at = list.indexOf(document.activeElement);
      if (!list.length) { e.preventDefault(); return; }
      if (at < 0 || (e.shiftKey ? at === 0 : at === list.length - 1)) {
        e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus({ preventScroll: true });
      }
    };
    const watch = new MutationObserver(() => { if (dialog.classList.contains('hidden')) close(); });
    function close() {
      watch.disconnect(); lifts.disconnect();
      document.removeEventListener('keydown', trap, true);
      restore();
      modalSession = null;
      if (back && back.isConnected && back.getClientRects().length && !back.closest('[inert]')) back.focus({ preventScroll: true });
    }
    modalSession = { dialog, close, back };
    watch.observe(dialog, { attributes: true, attributeFilter: ['class'] });
    lifts.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('keydown', trap, true);
    focusFirst();
  };
  FM.modalFocus.held = () => modalSession && { dialog: modalSession.dialog, back: modalSession.back };
  let toastFrame = 0, toastSpoken = '', toastSpokenAt = 0;
  const TOAST_STAY = 2200, TOAST_SHORT = 2800, TOAST_SEE = 1800, TOAST_LETTER = 55, TOAST_NEW = 450;
  let toastLine = '', toastPress = null, toastShut = null, toastSoon = 0;
  const wordsOnly = s => String(s).replace(/[\d\s%.,:]+/g, ''), toastPut = new Set();
  FM.saveAlarm = function (on) {
    const was = document.getElementById('save-alarm'), stage = document.getElementById('stage');
    if (!on) { if (was) was.remove(); return; }
    if (was || !stage) return;
    const b = document.createElement('button');
    b.id = 'save-alarm'; b.type = 'button'; b.textContent = 'Not being saved. Tap to save a file';
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => { e.stopPropagation(); if (FM.storage && FM.storage.exportProjectFile) FM.storage.exportProjectFile(null); });
    stage.appendChild(b);
  };
  FM.toast = function (msg, ms, onTap) {
    const t = document.getElementById('toast'); if (!t) return;
    const wasHidden = t.classList.contains('hidden'), now = performance.now(), offers = typeof onTap === 'function', text = FM.lineWords ? FM.lineWords(String(msg)) : String(msg);
    if (toastShut && ms === 0 && !offers && /\d/.test(text) && wordsOnly(text) === wordsOnly(toastShut.line) && now - toastShut.at < 10000) { toastShut.at = now; return; }
    toastShut = null;
    if (FM.lineInto) FM.lineInto(t, msg); else t.textContent = msg;
    const sr = document.getElementById('toast-sr');
    const relabel = text.replace(/\d+/g, '') === toastSpoken.replace(/\d+/g, '');
    if (sr && (wasHidden || !relabel || (text !== toastSpoken && now - toastSpokenAt >= 1000))) {
      toastSpoken = text; toastSpokenAt = now;
      cancelAnimationFrame(toastFrame); sr.textContent = '';
      toastFrame = requestAnimationFrame(() => { sr.textContent = FM.lineWords ? FM.lineWords(msg) : msg; });
    }
    t.onclick = null; t.onkeydown = null; t.classList.remove('toast-tap'); t.removeAttribute('role'); t.removeAttribute('tabindex');
    if (typeof onTap === 'function') {
      t.classList.add('toast-tap');
      t.setAttribute('role', 'button'); t.setAttribute('tabindex', '0');
      const fire = function () { FM.hideToast(); try { onTap(); } catch (e) {} };
      t.onclick = fire;
      t.onkeydown = function (e) {
        const k = e.key;
        if (k === 'Enter' || k === ' ' || k === 'Spacebar') { e.preventDefault(); fire(); }
        else if (k === 'Escape' || k === 'Esc') { e.preventDefault(); FM.hideToast(); }
      };
    }
    if (ms === undefined) ms = TOAST_STAY;
    if (!offers && ms > TOAST_STAY) ms = Math.max(TOAST_STAY, Math.min(ms, TOAST_SEE + TOAST_LETTER * text.length));
    t.classList.toggle('toast-x', offers || !ms || ms > TOAST_SHORT);
    if (wasHidden || wordsOnly(text) !== wordsOnly(toastLine)) { clearTimeout(toastSoon); t.classList.add('toast-new'); toastSoon = setTimeout(() => t.classList.remove('toast-new'), TOAST_NEW); }
    toastLine = text;
    if (t.classList.contains('hidden')) {
      if (!t._fmToastIn) {
        t._fmToastIn = true;
        const landed = function (e) { if (e.target === t) t.classList.remove('toast-in'); };
        t.addEventListener('animationend', landed);
        t.addEventListener('animationcancel', landed);
      }
      t.classList.add('toast-in');
    }
    t.classList.remove('hidden');
    const my = ++toastSeq;
    if (ms) {
      const expire = function () {
        if (my !== toastSeq) return;
        if (t.getAttribute('role') === 'button' && document.activeElement === t) { setTimeout(expire, 1000); return; }
        FM.hideToast();
      };
      setTimeout(expire, ms);
    }
  };
  FM.reportError = function (where, err, human, slot) {
    try {
      const e = err || {};
      const rep = [
        'FreeMotion error report',
        'when       ' + new Date().toISOString(),
        'while      ' + where,
        'message    ' + (e.message || String(e)),
        'name       ' + (e.name || '-'),
        'device     ' + (navigator.userAgent || '').slice(0, 140),
        'app        ' + ((document.querySelector('#ver, .ver, #ver-m') || {}).textContent || '').trim(),
        '',
        (e.stack || '(no stack)'),
      ].join('\n');
      localStorage.setItem(slot || 'fm.lastError', rep);
    } catch (_) {}
    try { console.error(where, err); } catch (_) {}
    if (human) alert(human + '\n\nIf this keeps happening: Settings \u2192 “Last error” \u2192 Copy, and send it to me.');
  };
  (function () {
    let last = 0;
    function save(where, err) {
      const now = Date.now(); if (now - last < 2000) return; last = now;
      try { FM.reportError(where, err || new Error('(no error object)')); } catch (_) {}
    }
    window.addEventListener('error', function (e) {
      if (e && e.target && e.target !== window && !(e.error)) return;
      if (e && !e.error && /^ResizeObserver loop /.test(e.message || '')) return;
      save('an uncaught error at ' + ((e && e.filename) || '?').replace(/^.*\//, '') + ':' + ((e && e.lineno) || '?'), (e && e.error) || new Error((e && e.message) || 'unknown'));
    });
    window.addEventListener('unhandledrejection', function (e) {
      const r = e && e.reason;
      save('an unhandled promise rejection', (r instanceof Error) ? r : new Error(String(r)));
    });
  })();
  let _jobWatch = 0;
  const _jobOpen = [];
  FM.JOB_WATCHDOG_MS = 20000;
  function jobRearm() {
    if (_jobWatch) { clearTimeout(_jobWatch); _jobWatch = 0; }
    if (_jobOpen.length) _jobWatch = setTimeout(jobWatchdogFired, FM.JOB_WATCHDOG_MS);
  }
  function jobWatchdogFired() {
    _jobWatch = 0;
    const now = performance.now(), stuck = [];
    for (let i = _jobOpen.length - 1; i >= 0; i--) {
      if (now - _jobOpen[i].at >= FM.JOB_WATCHDOG_MS) stuck.unshift(_jobOpen.splice(i, 1)[0]);
    }
    jobRearm();
    if (!stuck.length) return;
    try {
      FM.reportError('a background job did not finish within ' + FM.JOB_WATCHDOG_MS + 'ms and was force-cleared: ' +
        stuck.map(function (j) { return j.label + ' (' + Math.round(now - j.at) + 'ms)'; }).join(', '),
        new Error('job watchdog'), null, 'fm.lastJobWarning');
    } catch (e) {}
  }
  FM.jobBegin = function (label) {
    const job = { label: label || 'job', at: performance.now() };
    _jobOpen.push(job);
    jobRearm();
    return job;
  };
  FM.jobEnd = function (job) {
    const i = job ? _jobOpen.lastIndexOf(job) : _jobOpen.length - 1;
    if (i < 0) return _jobOpen.length;
    _jobOpen.splice(i, 1);
    jobRearm();
    return _jobOpen.length;
  };
  FM.jobDepth = function () { return _jobOpen.length; };
  FM.jobWrapped = function (label, fn) {
    return function () {
      const job = FM.jobBegin(label);
      let r;
      try { r = fn.apply(this, arguments); }
      catch (e) { FM.jobEnd(job); throw e; }
      if (r && typeof r.then === 'function') return r.then(v => { FM.jobEnd(job); return v; }, e => { FM.jobEnd(job); throw e; });
      FM.jobEnd(job);
      return r;
    };
  };

  FM.hideToast = function () {
    cancelAnimationFrame(toastFrame); toastFrame = 0;
    const sr = document.getElementById('toast-sr');
    if (sr) sr.textContent = '';
    const t = document.getElementById('toast');
    if (t) { t.classList.add('hidden'); t.onclick = null; t.onkeydown = null; t.classList.remove('toast-tap', 'toast-in', 'toast-x', 'toast-new'); }
    toastShut = null;
  };
  function putToastAway(words) {
    const t = document.getElementById('toast'), line = toastLine;
    if (!t || t.classList.contains('hidden') || wordsOnly(line) !== words) return;
    FM.hideToast(); toastPut.add(line); toastShut = { line: line, at: performance.now() };
  }
  FM.toastPutAway = line => toastPut.has(line);
  FM.toastTakes = function (e) {
    const t = document.getElementById('toast'), up = !!t && !t.classList.contains('hidden'), p = toastPress, on = up && !!e.target && !!e.target.nodeType && t.contains(e.target);
    const offer = up && t.classList.contains('toast-tap'), far = p ? Math.hypot(e.clientX - p.x, e.clientY - p.y) : 0;
    if (e.type === 'pointerdown') {
      if (p && !p.up && e.pointerId !== p.id && !e.isPrimary) return false;
      toastPress = null;
      if (!up) return false;
      const r = t.getBoundingClientRect();
      if (!on) {
        if (!t.classList.contains('toast-x') && !t.classList.contains('toast-new') && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) FM.hideToast();
        return false;
      }
      if (offer && e.clientX < r.right - 44) return false;
      toastPress = { id: e.pointerId, x: e.clientX, y: e.clientY, words: wordsOnly(toastLine), up: false };
      return true;
    }
    if (e.type === 'contextmenu') { if (!p && !on) return false; e.preventDefault(); return true; }
    if (e.type === 'click') {
      if (!p) { if (!on || offer) return false; putToastAway(wordsOnly(toastLine)); return true; }
      if (far > 40 && !on) return false;
      toastPress = null; putToastAway(p.words); return true;
    }
    if (!p) return false;
    if (e.type === 'mousedown') { e.preventDefault(); return true; }
    if (e.type === 'mouseup') return true;
    if (e.pointerId !== p.id) return false;
    if (e.type === 'pointercancel') { toastPress = null; return true; }
    p.up = true;
    const slid = e.button > 0 || far > 10; if (slid) putToastAway(p.words);
    setTimeout(() => { if (toastPress !== p) return; toastPress = null; if (!slid) putToastAway(p.words); }, 350);
    return true;
  };
  FM.updateReadout = () => updateReadout();
  FM.toggleMarkerAtPlayhead = function (at) {
    const P = FM.scene.project; if (!P.markers) P.markers = [];
    const t = (typeof at === 'number' && isFinite(at)) ? at : FM.time;
    const near = P.markers.find(m => !m.thumb && Math.abs(m.t - t) < 0.5 / (P.fps || 30));
    if (near) { P.markers = P.markers.filter(m => m !== near); if (FM.toast) FM.toast('Benchmark removed', 1000); }
    else { P.markers.push({ t: FM.snapFrame(t), label: 'Benchmark' }); if (FM.toast) FM.toast('Benchmark added', 1000); }
    if (FM.timeline) FM.timeline.rebuild();
    updateReadout();
    if (FM.history) FM.history.commit();
  };
  FM.setThumbnailFrame = function () {
    if (FM.playing) FM.pause();
    if (!FM.projects || !FM.projects.pinThumbnail) { if (FM.toast) FM.toast('Thumbnail not available here'); return; }
    const P = FM.scene.project; if (!P.markers) P.markers = [];
    const t = FM.snapFrame(FM.time);
    const existing = P.markers.find(m => m.thumb);
    if (existing && Math.abs(existing.t - t) < 0.5 / (P.fps || 30)) {
      P.markers = P.markers.filter(m => !m.thumb);
      P.thumbPinned = false;
      if (FM.projects.touchCurrent) FM.projects.touchCurrent(true);
      if (FM.timeline) FM.timeline.rebuild();
      if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast('Thumbnail unpinned, back to automatic', 1500);
      return;
    }
    if (!FM.projects.pinThumbnail()) { if (FM.toast) FM.toast('Could not capture this frame'); return; }
    P.markers = P.markers.filter(m => !m.thumb);
    P.markers.push({ t: t, label: 'Thumbnail', thumb: true });
    updateReadout();
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
    if (FM.toast) FM.toast('★ This frame is now the project thumbnail', 1600);
  };
  FM.timelineSnapPoints = function () {
    const P = FM.scene.project;
    const pts = [0, P.duration];
    (P.markers || []).forEach(m => { if (!m.thumb && m.t >= 0 && m.t <= P.duration) pts.push(m.t); });
    const sel = FM.scene.selectedId ? FM.layerById(FM.scene, FM.scene.selectedId) : null;
    if (sel) {
      pts.push(Math.max(0, sel.start)); pts.push(Math.min(P.duration, sel.start + sel.duration));
      if (FM.time >= sel.start - 1e-6 && FM.time <= sel.start + sel.duration + 1e-6 && FM.animatedProps) {
        const focus = FM.kfFocusProps ? FM.kfFocusProps(sel) : null;
        if (focus && focus.length) {
          FM.animatedProps(sel).forEach(pr => {
            if (focus.indexOf(pr) < 0) return;
            pr.kf.forEach(k => { if (k.t >= 0 && k.t <= P.duration) pts.push(k.t); });
          });
        }
      }
    }
    return pts.sort((a, b) => a - b);
  };
  FM.frameCacheLimits = function () {
    const gb = navigator.deviceMemory;
    const fine = !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let mb = gb ? Math.max(64, Math.min(384, Math.round(gb * 48))) : (fine ? 384 : 128);
    if (!fine) mb = Math.min(mb, 160);
    const maxDim = (!fine || mb <= 160) ? 640 : 960;
    return { maxDim: maxDim, maxBytes: mb * 1024 * 1024 };
  };
  FM.ensureReverseCache = async function (layer, how) {
    if (!layer || layer.type !== 'video' || FM.noPicture(layer)) return;
    const m = FM.media.get(layer.id);
    if (!m || m.undecodable) return;
    how = how || {};
    const has = () => !!m.frameCache && (!m.frameCache.account || (!how.finer && FM.frameCacheServes(layer)));
    if (has()) return;
    const fps = FM.previewFrameFps(), read = FM.framesRead(m), unread = () => read && !FM.framesRead(m);
    const say = words => { if (!how.quiet || _framesAsked.indexOf(m) >= 0) FM.toast(words, 0); };
    say('Preparing frames…');
    if (!how.quiet) _framesAsked.push(m);
    try {
      await FM.frameTurn(async () => {
        try {
          const stop = () => unread() || !!(how.stop && how.stop());
          if (has() || m._released || FM.media.get(layer.id) !== m || stop()) return;
          const lim = FM.frameCacheLimits();
          const opts = Object.assign({ maxDim: lim.maxDim, maxBytes: FM.previewFrameShare(m, lim, how.finer), account: true, spare: 1, fresh: !!how.finer, shouldAbort: stop }, FM.previewFramePart(m, layer));
          const plan = FM.frameCachePlan(m, fps, opts), need = plan.per * Math.min(900, plan.full);
          if (plan.count < 2 && plan.full > 1) return;
          if (m.frameCache && !(how.finer && m.frameCache.w === plan.w)) FM.clearFrameCache(m);
          m._fcAsk = need > 0 ? Math.min(opts.maxBytes, need) : opts.maxBytes;
          await FM.buildFrameCache(m, fps, p => say('Preparing frames… ' + Math.round(p * 100) + '%'), opts);
        } finally { m._fcAsk = 0; if (!how.quiet) _framesAsked.splice(_framesAsked.indexOf(m), 1); }
      });
    } finally { if (!how.quiet) FM.hideToast(); }
    if (m.frameCache) m._fcDrawnAt = performance.now();
    if (unread()) FM.makeFramesSoon();
    render();
  };
  FM.wantFrameCache = function (layerId) {
    const L = FM.layerById ? FM.layerById(FM.scene, layerId) : null;
    if (L && L.type === 'video' && FM.ensureReverseCache) FM.ensureReverseCache(L).catch(function () {});
  };
  FM.snapFrame = function (t) { const f = FM.scene.project.fps || 30; return Math.round(t * f) / f; };
  FM.frames = (function () {
    const HAIR = 1e-6, rate = () => FM.scene.project.fps || 30;
    const F = {
      at: t => Math.round(t * rate()),
      time: n => (n + 0) / rate(),
      on: t => Math.abs(t * rate() - Math.round(t * rate())) < HAIR,
      near: t => F.on(t) ? F.time(F.at(t)) : t,
      first: t => Math.ceil(t * rate() - HAIR),
      last: t => Math.floor(t * rate() + HAIR),
      long: d => Math.max(1, Math.ceil(d * rate() - HAIR)),
      off: l => F.first(l.start + l.duration),
      tail: l => F.first(l.start) + F.long(l.duration),
      end(l) {
        const e = l.start + l.duration; if (!isFinite(e) || F.on(e)) return; const d = F.time(F.first(e)) - l.start;
        if (l.type === 'video' && l.reversed) l.trimStart = Math.max(0, (l.trimStart || 0) - FM.speedAdvanceOver(l, l.duration, d));
        l.duration = d;
      },
      head(t, end) { let n = F.first(t); if (end - F.time(n) < 0.1 - HAIR) n = F.last(end - 0.1); return F.time(n); },
      keys(l, from, to) {
        const far = to - from, by = (F.at(to) - F.first(from)) / rate(); if (!far) return;
        FM.animatedProps(l).forEach(p => { const d = p !== l.speed && p.kf.some(k => F.on(k.t)) ? by : far; p.kf.forEach(k => { k.t = F.near(k.t + d); }); });
      },
      here() { const full = FM.fullEditor(), n = full ? F.first(FM.time) : F.at(FM.time); if (full && !FM.playing && !F.on(FM.time)) FM.time = F.time(n); return n; },
      slide(l, by) { const from = l.start || 0, to = F.time(F.first(from) + by); if (to === l.start) return false; l.start = to; F.keys(l, from, to); return true; },
    };
    return F;
  })();
  function finiteTime(t) {
    const n = typeof t === 'number' || (typeof t === 'string' && t.trim()) ? +t : NaN;
    return isNaN(n) ? (isFinite(FM.time) ? FM.time : 0) : n;
  }
  FM.setTime = function (t, noSnap) {
    t = finiteTime(t);
    if (!FM.playing && !noSnap) t = FM.snapFrame(t);
    FM.time = Math.max(0, Math.min(FM.scene.project.duration, t));
    if (!FM.playing) FM.seekVideosToTime();
    else clockAnchor(FM.time);
    _scrubHeld = false; _scrubLast = 0;
    const _t0 = performance.now();
    render();
    noteMotion(performance.now() - _t0);
    FM.timeline.updatePlayhead();
    updateReadout();
  };
  let videoSeekQueued = false;
  FM.scrubTime = function (t, noSnap) {
    t = finiteTime(t);
    if (!FM.playing && !noSnap) t = FM.snapFrame(t);
    FM.time = Math.max(0, Math.min(FM.scene.project.duration, t));
    if (!FM.playing) { const now = performance.now(); if (_scrubLast && now - _scrubLast <= MOTION_GAP) _scrubHeld = true; _scrubLast = now; }
    if (!FM.playing && !videoSeekQueued) {
      videoSeekQueued = true;
      requestAnimationFrame(() => { videoSeekQueued = false; if (!FM.playing) FM.seekVideosToTime(); });
    }
    if (FM.playing) clockAnchor(FM.time);
    FM.requestRender();
    FM.timeline.updatePlayhead();
    updateReadout();
  };
  const CLK = { on: false, src: 'raf', t0: 0, a0: 0, w0: 0, rate: 1, wdA: 0, wdW: 0, bad: false };
  const CLK_WD_WIN = 0.35;
  function wallNow() { return performance.now() / 1000; }
  function runningCtx() {
    const c = FM.audioCtxIfAny ? FM.audioCtxIfAny() : null;
    return (c && c.state === 'running' && typeof c.currentTime === 'number') ? c : null;
  }
  function clockAnchor(t) {
    CLK.on = true;
    CLK.t0 = t;
    CLK.w0 = wallNow();
    CLK.rate = FM.previewRate || 1;
    const c = runningCtx();
    CLK.src = c ? 'audio' : 'raf';
    CLK.a0 = c ? c.currentTime : 0;
    CLK.wdA = 0; CLK.wdW = 0; CLK.bad = false;
    _lastDrawnFrame = -1;
  }
  function clockDemote(elapsed, asleep) {
    CLK.t0 = CLK.t0 + elapsed * CLK.rate;
    CLK.w0 = wallNow();
    CLK.src = 'raf';
    CLK.bad = !asleep;
  }
  function clockAdopt() {
    if (!CLK.on || CLK.src === 'audio' || CLK.bad) return;
    const c = runningCtx(); if (!c) return;
    CLK.t0 = FM.clockNow(); CLK.a0 = c.currentTime; CLK.w0 = wallNow(); CLK.wdA = 0; CLK.wdW = 0; CLK.src = 'audio';
    if (FM.audioPlay && FM.audioPlay.slept && FM.audioPlay.slept()) { FM.time = CLK.t0; FM.audioPlay.start(); }
  }
  FM.clockNow = function () {
    if (!CLK.on) return FM.time;
    const wall = wallNow() - CLK.w0;
    if (CLK.src === 'audio') {
      const c = runningCtx();
      if (c) {
        const a = c.currentTime - CLK.a0;
        if (wall - CLK.wdW > CLK_WD_WIN) {
          if (a - CLK.wdA < (wall - CLK.wdW) * 0.25) clockDemote(a);
          else { CLK.wdA = a; CLK.wdW = wall; return CLK.t0 + a * CLK.rate; }
        } else {
          return CLK.t0 + a * CLK.rate;
        }
      } else {
        clockDemote(wall, true); if (FM.audioPlay && FM.audioPlay.dozed) FM.audioPlay.dozed();
      }
    }
    return CLK.t0 + (wallNow() - CLK.w0) * CLK.rate;
  };
  FM.clockSource = function () { return CLK.on ? CLK.src : 'stopped'; };
  FM.reanchorClock = function () { if (CLK.on) clockAnchor(FM.clockNow()); };
  const SYNC_DEAD = 0.045, SYNC_TAU = 1.0, SYNC_TRIM = 0.10, SYNC_HARD = 0.35, SEEK_MIN_GAP = 400;
  const SYNC_WARMUP = 0.25;
  const ERR_BIAS_ALPHA = 0.01, RATE_WRITE_GAP = 250;
  FM.syncTuning = { dead: SYNC_DEAD, tau: SYNC_TAU, trim: SYNC_TRIM, hard: SYNC_HARD, seekGapMs: SEEK_MIN_GAP, biasAlpha: ERR_BIAS_ALPHA, rateWriteGapMs: RATE_WRITE_GAP };
  FM.mediaSyncPlan = function (err, base, sinceSeek) {
    const a = Math.abs(err);
    if (a > SYNC_HARD && !(sinceSeek < SEEK_MIN_GAP)) return { action: 'seek', rate: base };
    if (a > SYNC_DEAD) {
      const trim = Math.max(-SYNC_TRIM, Math.min(SYNC_TRIM, err / SYNC_TAU));
      return { action: 'trim', rate: Math.min(16, Math.max(0.0625, base * (1 + trim))) };
    }
    return { action: 'hold', rate: base };
  };
  const DECLICK_S = 0.045;
  function soundingAt(l, t, ls) {
    if (l.visible === false || (FM.groupHidden && FM.groupHidden(l))) return false;
    if (!l.solo && ls.some(x => x.solo)) return false;
    const into = Math.min(Math.max(0, t - (l.start || 0)), l.duration || 0);
    return (FM.layerVolume ? FM.layerVolume(l, t) : 1) * (FM.fadeMul ? FM.fadeMul(l, into, l.duration) : 1) > 0;
  }
  function seamAt(layer, edgeT, layers) {
    const ls = layers || (FM.scene && FM.scene.layers);
    if (!layer.splitOf || !ls) return false;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (l === layer || l.splitOf !== layer.splitOf) continue;
      const touches = Math.abs((l.start || 0) - edgeT) < 1e-3
                   || Math.abs((l.start || 0) + (l.duration || 0) - edgeT) < 1e-3;
      if (touches && soundingAt(l, edgeT, ls) && simpleCutContinuous(layer, l)) return true;
    }
    return false;
  }
  function simpleCutContinuous(a, b) {
    const first = (a.start || 0) <= (b.start || 0) ? a : b, later = first === a ? b : a;
    if (!(later.sm && later.sm.cut === true)) return true;
    return !!(FM.spine && FM.spine.continuous && FM.spine.continuous(first, later));
  }
  function declickGain(layer, t, m, now) {
    let k = 1;
    const into = t - layer.start;
    const left = (layer.start + layer.duration) - t;
    if (into < DECLICK_S && !seamAt(layer, layer.start)) k = Math.min(k, Math.max(0, into) / DECLICK_S);
    if (left < DECLICK_S && !seamAt(layer, layer.start + layer.duration)) k = Math.min(k, Math.max(0, left) / DECLICK_S);
    if (m && m._resumedAt) {
      const since = (now - m._resumedAt) / 1000;
      if (since < DECLICK_S) k = Math.min(k, Math.max(0, since) / DECLICK_S);
      else m._resumedAt = 0;
    }
    return Math.max(0, Math.min(1, k));
  }
  FM._declickGain = declickGain;
  FM.DECLICK_S = DECLICK_S;
  FM.declickSeamAt = seamAt;
  const PREROLL_S = 0.4;
  const SEAM_CROSS_S = 0.25;
  let _syncPrevT = null;
  function seamCold(m) {
    const el = m.el;
    if (!el || el._fmSeamWarm || m.undecodable || FM._exporting) return false;
    if (el._fmSeamPriming) return true;
    return el.readyState < 3 || el.seeking === true;
  }
  function prerollAtSeam(layer, m, now) {
    if (!FM.playing || !layer.splitOf || layer.reversed) return false;
    const lead = (layer.start || 0) - FM.time;
    const el = m.el;
    if (el._fmSeamPriming && el._fmSeamRan && !el.paused && (el.currentTime || 0) > (el._fmSeamFrom || 0) + 0.008) {
      el._fmSeamPriming = false; el._fmSeamWarm = true;
      try { el.addEventListener('emptied', function () { el._fmSeamWarm = false; }, { once: true }); } catch (e) {}
    }
    const longOk = seamCold(m) && (el.paused || el._fmSeamPriming) && lead > PREROLL_S && lead <= START_WAIT_COLD_MS / 1000
      && FM.scene.layers.some(l => l !== layer && l.splitOf === layer.splitOf && Math.abs((l.start || 0) + (l.duration || 0) - (layer.start || 0)) < 1e-3 && FM.time >= (l.start || 0));
    if (!(lead > 0 && lead <= (longOk ? START_WAIT_COLD_MS / 1000 : PREROLL_S))) return false;
    if (!seamAt(layer, layer.start)) return false;
    const first = FM.layerLocalTime(layer, layer.start);
    if (first == null) return false;
    const rate = Math.min(16, Math.max(0.0625, (FM.evalProp(layer.speed, layer.start) || 1) * (FM.previewRate || 1)));
    const from = first - lead * rate;
    if (!(from >= 0)) return false;
    try {
      m.el.muted = true;
      if (m._boost && FM.audioFxLive && FM.audioFxLive.volumeLocked && FM.audioFxLive.volumeLocked(m)) FM.audioFxLive.setBoost(layer, 0);
      if (m.el.paused) {
        if (m._playRefusedAt && now - m._playRefusedAt < 500) return true;
        if (FM.pitchFollowsSpeed) FM.pitchFollowsSpeed(m.el);
        if (FM.pitchForRate) FM.pitchForRate(m.el, rate);
        m.el.playbackRate = rate;
        m.el.currentTime = from; m._syncAt = now;
        const early = lead > PREROLL_S;
        if (early) { if (!el._fmSeamPriming) FM.playbackStats.seamPrimes++; el._fmSeamPriming = true; el._fmSeamRan = false; el._fmSeamFrom = from; }
        m._errBias = null; m._rateAt = 0; m._baseRate = null; m._warmCt = null; m._resumedAt = 0;
        m.el.play().then(() => { m._playRefusedAt = 0; if (early) el._fmSeamRan = true; }, e => { m._playRefusedAt = now; try { if (FM.audioHealth) FM.audioHealth.refused(m, e); } catch (_) {} });
      }
    } catch (e) {}
    return true;
  }
  const routedRecords = new Set();
  FM.playbackStats = { syncs: 0, renders: 0, drops: 0, seeks: 0, trims: 0, rateWrites: 0, routedClips: 0, routedSeeks: 0, plainSeeks: 0, adoptions: 0, filmstripStandDowns: 0, seamPrimes: 0, resumeSeeks: 0, errs: [], errT: [] };
  let routedStats = FM.playbackStats;
  const ERR_KEEP = 600;
  FM._noteSyncSeek = function (m) {
    if (!m) return;
    m._errBias = null;
    m._warmCt = null;
  };
  FM._syncShouldLearn = function (m, ct) {
    if (!m) return false;
    if (m._warmCt == null) return false;
    return (ct - m._warmCt) >= SYNC_WARMUP;
  };
  FM._SYNC_WARMUP = SYNC_WARMUP;
  FM._syncBiasStep = function (m, rawErr, learn) {
    const fresh = (m._errBias == null || !isFinite(m._errBias));
    if (fresh) m._errBias = rawErr;
    else if (learn !== false) m._errBias += (rawErr - m._errBias) * ERR_BIAS_ALPHA;
    return { deBiased: rawErr - m._errBias, fresh: fresh };
  };
  FM._syncMayLearn = function (m, rawErr) {
    if (!m || m._errBias == null || !isFinite(m._errBias)) return true;
    return Math.abs(rawErr - m._errBias) <= SYNC_DEAD;
  };
  FM._syncMaySeed = function (rawErr) { return Math.abs(rawErr) <= SYNC_HARD; };
  const LOAD_HOLD_MS = 2000;
  const PLAY_PENDING_RETRY_MS = 4000;
  FM._syncLoadHold = function (m, now) {
    const el = m && m.el;
    if (!el) return false;
    const loading = !m.undecodable && (el.readyState < 3 || el.seeking === true);
    if (!loading) {
      if (m._loadHoldAt) { m._loadHoldAt = 0; if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(m, now, 'can play (readyState ' + el.readyState + '): the sync plan resumes'); }
      return false;
    }
    if (!m._loadHoldAt) { m._loadHoldAt = now; if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(m, now, 'loading (readyState ' + el.readyState + (el.seeking === true ? ', seeking' : '') + '): sync holds'); }
    return now - m._loadHoldAt <= LOAD_HOLD_MS;
  };
  const MES_REPEAT_MS = 5000;
  const MES_RAMP_SLOPE = 0.6, MES_RAMP_SPAN = 0.05;
  FM._mesRampNote = function (m, rawErr, local, fresh) {
    if (!m) return;
    if (fresh) m._mesJump = false;
    const dl = local - m._mesRampAt;
    if (fresh || m._mesRampAt == null || !(dl >= 0) || !isFinite(rawErr) || !isFinite(m._mesRampErr)) { m._mesRampAt = local; m._mesRampErr = rawErr; return; }
    if (Math.abs(rawErr - m._mesRampErr) > Math.min(SYNC_DEAD, MES_RAMP_SLOPE * Math.max(dl, MES_RAMP_SPAN))) m._mesJump = true;
    if (dl >= MES_RAMP_SPAN) { m._mesRampAt = local; m._mesRampErr = rawErr; }
  };
  FM._mesRepeatIsLatency = function (m, err, now) {
    if (!m || !m._mesSeekAt || m._syncAt !== m._mesSeekAt || !(now - m._mesSeekAt < MES_REPEAT_MS)) return false;
    if (m._mesJump) return false;
    const was = m._mesSeekErr;
    if (!(isFinite(was) && isFinite(err) && err * was > 0)) return false;
    if (Math.abs(err) > Math.abs(was) + SYNC_DEAD) return false;
    return Math.abs((m._mesAdopted || 0) + err) <= SYNC_HARD;
  };
  FM._noteSyncError = function (v, now) {
    const p = FM.playbackStats; if (!p) return;
    const es = p.errs || (p.errs = []), et = p.errT || (p.errT = []);
    es.push(v); et.push(now);
    if (es.length > ERR_KEEP) { es.shift(); et.shift(); }
  };
  function wrapTo(t) {
    FM.time = t;
    const now = performance.now();
    if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(null, now, 'transport: loop wrap to ' + (+t || 0).toFixed(3));
    FM.scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id); if (!m) return;
      const local = FM.layerLocalTime(layer, t);
      if (!layer.reversed && local != null && !(FM.seekBusy && FM.seekBusy(m))) {
        try {
          if (FM.refreshHold) FM.refreshHold(m);
          m.el.currentTime = local; m._syncAt = now;
          m._resumedAt = now;
          m._warmCt = null; m._errBias = null; m._rateAt = 0; m._baseRate = null;
          m.el.volume = 0;
        } catch (e) {}
      }
    });
    _syncPrevT = null;
    clockAnchor(t);
    if (FM.audioPlay) FM.audioPlay.start();
    clockAdopt();
    render(); FM.timeline.updatePlayhead(); updateReadout();
  }
  FM.hasLoopRegion = function () { const P = FM.scene.project; return P.loopIn != null && P.loopOut != null && P.loopOut > P.loopIn + 0.01; };
  FM._syncMediaToClock = function () { return syncMediaToClock(); };
  FM._wrapTo = function (t) { return wrapTo(t); };
  function syncMediaToClock() {
    if (routedStats !== FM.playbackStats) { routedRecords.clear(); routedStats = FM.playbackStats; }
    FM.playbackStats.syncs++;
    const now = performance.now();
    FM.scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (!m || !m.el) return;
      if (m._mes) { routedRecords.add(layer.id); FM.playbackStats.routedClips = routedRecords.size; }
      if (FM.seekBusy && FM.seekBusy(m)) { try { if (!m.el.paused) m.el.pause(); m.el.muted = true; } catch (e) {} return; }
      if (layer.reversed) {
        try { if (!m.el.paused) m.el.pause(); m.el.muted = true; } catch (e) {}
        const local = FM.layerLocalTime(layer, FM.time);
        if (local != null && !FM.frameCacheHas(m.frameCache, local)) { try { m.el.currentTime = local; } catch (e) {} }
      } else {
        const local = FM.layerLocalTime(layer, FM.time);
        const hiddenHere = layer.visible === false
          || (FM.groupHidden && FM.groupHidden(layer))
          || (FM.soloSilenced && FM.soloSilenced(layer));
        if (local == null || hiddenHere) {
          if (local == null && !hiddenHere && prerollAtSeam(layer, m, now)) return;
          if (local == null && !hiddenHere && FM.transitionSeeks) {
            const sk = FM.transitionSeeks(FM.scene, FM.time).find(x => x.layer === layer);
            if (sk && !(FM.seekBusy && FM.seekBusy(m))) {
              try { if (!m.el.paused) m.el.pause(); m.el.muted = true; } catch (e) {}
              const tg = FM.frameSeekTarget ? FM.frameSeekTarget(sk.local, m.duration) : Math.min(Math.max(sk.local, 0), Math.max(0, (m.duration || 0) - 0.001));
              if (Math.abs((m.el.currentTime || 0) - tg) >= 0.5 / (FM.scene.project.fps || 30)) { try { m.el.currentTime = tg; } catch (e) {} }
              return;
            }
          }
          try { if (!m.el.paused) m.el.pause(); m.el.muted = true; } catch (e) {} return;
        }
        try {
          if (m.el.paused) {
            if (m._playRefusedAt && now - m._playRefusedAt < 500) return;
            if (m._playPendingAt && now - m._playPendingAt < PLAY_PENDING_RETRY_MS) return;
            if (FM.pastSourceEnd(m, local)) { try { m.el.muted = true; } catch (e) {} return; }
            const crossedSeam = _syncPrevT != null && _syncPrevT < layer.start && FM.time - layer.start < SEAM_CROSS_S && seamAt(layer, layer.start);
            if (crossedSeam) m._resumedAt = 0;
            else {
              try { m.el.volume = 0; } catch (e) {}
              m._resumedAt = now;
            }
            if (FM.audioHealth) FM.audioHealth.noteRestart(m, now, local);
            if (FM.refreshHold) FM.refreshHold(m);
            const fromCt = m.el.currentTime || 0;
            m.el.currentTime = local; m._syncAt = now;
            FM.playbackStats.resumeSeeks = (FM.playbackStats.resumeSeeks || 0) + 1;
            const pend = now; m._playPendingAt = pend;
            const aLog = FM.audioHealth && FM.audioHealth.log;
            if (aLog) FM.audioHealth.log(m, now, 'play() from ' + local.toFixed(3) + ' (seek from ' + fromCt.toFixed(3) + ', readyState ' + m.el.readyState + ')');
            m.el.play().then(() => {
              if (m._playPendingAt === pend) m._playPendingAt = 0;
              m._playRefusedAt = 0;
              const waited = performance.now() - pend;
              if (aLog) FM.audioHealth.log(m, null, 'play() started after ' + Math.round(waited) + 'ms');
              if (waited > 100 && m._resumedAt) m._resumedAt = performance.now();
            }, e => {
              if (m._playPendingAt === pend) m._playPendingAt = 0;
              m._playRefusedAt = now;
              if (aLog) FM.audioHealth.log(m, null, 'play() refused: ' + ((e && e.name) || 'error'));
              try { if (FM.audioHealth) FM.audioHealth.refused(m, e); } catch (_) {}
            });
          }
          else {
            const base = Math.min(16, Math.max(0.0625, (FM.evalProp(layer.speed, FM.time) || 1) * (FM.previewRate || 1)));
            if (FM.pitchForRate) FM.pitchForRate(m.el, base);
            const rawErr = local - (m.el.currentTime || 0);
            const ct = m.el.currentTime || 0;
            const loadHeld = FM._syncLoadHold(m, now);
            if (!loadHeld && m._warmCt == null) m._warmCt = ct;
            if (loadHeld) {
            } else if (!FM._syncShouldLearn(m, ct)) {
              m._baseRate = base;
            } else {
            const seedRefused = (m._errBias == null || !isFinite(m._errBias)) && !FM._syncMaySeed(rawErr);
            const step = seedRefused ? { deBiased: rawErr, fresh: false }
              : FM._syncBiasStep(m, rawErr, FM._syncMayLearn(m, rawErr));
            if (m._mes) FM._mesRampNote(m, rawErr, local, step.fresh);
            let plan = FM.mediaSyncPlan(step.deBiased, base, m._syncAt == null ? Infinity : now - m._syncAt);
            let mesRule = false;
            if (m._mes && plan.action === 'trim') {
              if (!m._mesOutAt) m._mesOutAt = now;
              if ((Math.abs(step.deBiased) > 0.1 || now - m._mesOutAt >= 1000) && !(m._syncAt != null && now - m._syncAt < SEEK_MIN_GAP)) { plan = { action: 'seek', rate: base }; mesRule = true; }
              if (mesRule && FM._mesRepeatIsLatency(m, step.deBiased, now)) {
                m._errBias += step.deBiased; m._mesAdopted = (m._mesAdopted || 0) + step.deBiased; m._mesAdopts = (m._mesAdopts || 0) + 1;
                FM.playbackStats.adoptions++;
                m._mesOutAt = 0; plan = { action: 'hold', rate: base }; mesRule = false;
              }
            } else if (m._mesOutAt) m._mesOutAt = 0;
            if (plan.action === 'seek') {
              if (FM.refreshHold) FM.refreshHold(m);
              FM._noteSyncSeek(m);
              if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(m, now, 'seek ' + (m.el.currentTime || 0).toFixed(3) + ' -> ' + local.toFixed(3) + ' (error ' + Math.round(step.deBiased * 1000) + 'ms' + (seedRefused ? ', not a latency' : '') + ')');
              m.el.currentTime = local; m._syncAt = now; FM.playbackStats.seeks++;
              if (m._mes) FM.playbackStats.routedSeeks++; else FM.playbackStats.plainSeeks++;
              if (mesRule) { m._mesSeekAt = now; m._mesSeekErr = step.deBiased; m._mesAdopted = 0; } else m._mesSeekAt = 0;
              m._resumedAt = now; m._mesOutAt = 0; try { m.el.volume = 0; } catch (e) {}
            } else if (plan.action === 'trim' && !m._mes) FM.playbackStats.trims++;
            const want = m._mes ? base : plan.rate;
            const baseMoved = Math.abs((m._baseRate == null ? base : m._baseRate) - base) > 1e-4;
            m._baseRate = base;
            if (Math.abs((m.el.playbackRate || 1) - want) > 1e-4 &&
                (baseMoved || plan.action === 'seek' || now - (m._rateAt || 0) >= RATE_WRITE_GAP)) {
              m.el.playbackRate = want; m._rateAt = now; FM.playbackStats.rateWrites++;
              if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(m, now, 'rate ' + want.toFixed(3) + ' (error ' + Math.round(step.deBiased * 1000) + 'ms)');
            }
            if (!step.fresh) FM._noteSyncError(Math.abs(step.deBiased), now);
            }
          }
          const lvl = FM.layerVolume(layer, FM.time) * FM.fadeMul(layer, FM.time - layer.start, layer.duration);
          const vol = lvl * declickGain(layer, FM.time, m, now);
          if (FM.soloSilenced(layer) || !(lvl > 0)) {
            m.el.muted = true;
            if (m._boost && FM.audioFxLive && FM.audioFxLive.setBoost) FM.audioFxLive.setBoost(layer, 0);
          }
          else {
            m.el.muted = false;
            m.el.volume = Math.max(0, Math.min(1, vol));
            if (m._boost && FM.audioFxLive && FM.audioFxLive.setBoost) FM.audioFxLive.setBoost(layer, vol);
          }
          if (FM.audioHealth) FM.audioHealth.note(m, now, !m.el.muted && vol > 0, layer.id);
        } catch (e) {}
      }
    });
    _syncPrevT = FM.time;
  }
  const START_WAIT_MS = 400;
  const START_WAIT_COLD_MS = 2000;
  let _startWait = null;
  FM._startWaitHeld = function () { return !!_startWait; };
  function tick() {
    if (!FM.playing) return;
    const P = FM.scene.project;
    clockAdopt();
    if (_startWait) {
      const W = _startWait, nowW = performance.now();
      const started = W.els.some(w => (w.el.currentTime || 0) > w.from + 0.008);
      const holding = W.els.some(w => !(W.refused && W.refused.has(w.el)) && nowW <= w.until);
      if (started || !holding) {
        _startWait = null;
        if (FM.audioPlay && FM.scene.layers.some(l => l.type === 'video' && l.reversed)) {
          FM.time = FM.clockNow(); clockAnchor(FM.time); FM.audioPlay.start(); clockAdopt();
        }
      } else {
        clockAnchor(FM.time);
        render(); FM.timeline.updatePlayhead(); updateReadout();
        rafId = requestAnimationFrame(tick);
        return;
      }
    }
    let nt = FM.clockNow();
    if (FM.perform && (nt = FM.perform.onTick(nt)) === false) return;
    const loops = FM.loop && !(FM.perform && FM.perform.goesOnce());
    if (loops && FM.hasLoopRegion() && nt >= P.loopOut && P.loopIn < P.duration) {
      wrapTo(P.loopIn); rafId = requestAnimationFrame(tick); return;
    }
    if (nt >= P.duration) {
      if (loops && P.duration > 0) {
        wrapTo(FM.hasLoopRegion() ? P.loopIn : 0);
        rafId = requestAnimationFrame(tick);
        return;
      }
      FM.time = P.duration;
      render(); FM.timeline.updatePlayhead(); updateReadout();
      FM.pause();
      return;
    }
    FM.time = nt;
    const pS = FM._framePhaseSink, s0 = pS ? performance.now() : 0;
    if (performance.now() - _framesLook > 500) { _framesLook = performance.now(); FM.makeFrames(); }
    syncMediaToClock();
    if (FM.audioFxLive) FM.audioFxLive.applyAt(FM.time);
    if (pS) pS.syncMs += performance.now() - s0;
    const fno = Math.floor(FM.time * (P.fps || 30) + 1e-6);
    if (fno !== _lastDrawnFrame) {
      if (_lastDrawnFrame >= 0 && fno > _lastDrawnFrame + 1) FM.playbackStats.drops += fno - _lastDrawnFrame - 1;
      _lastDrawnFrame = fno;
      FM.playbackStats.renders++;
      const _t0 = performance.now();
      render();
      const _now = performance.now();
      if (pS) { pS.renderMs += _now - _t0; pS.renders++; }
      const _gap = (_lastPlayPaint && _now - _lastPlayPaint < 2000) ? (_now - _lastPlayPaint) : 0;
      _lastPlayPaint = _now;
      notePlaybackCost(_now - _t0, _gap);
    }
    if (pS) {
      const a = performance.now();
      FM.timeline.updatePlayhead();
      const b = performance.now();
      updateReadout();
      pS.playheadMs += b - a; pS.readoutMs += performance.now() - b; pS.ticks++;
      if (b - a > pS.playheadWorst) pS.playheadWorst = b - a;
    } else {
      FM.timeline.updatePlayhead();
      updateReadout();
    }
    rafId = requestAnimationFrame(tick);
  }

  FM.play = function () {
    if (FM.playing) return;
    if (FM.perform && FM.perform.onTransport('play')) return;
    if (FM._panelGlowOff) FM._panelGlowOff();
    if (FM.timeline && FM.timeline.stopMomentum) FM.timeline.stopMomentum();
    if (FM.time >= FM.scene.project.duration - 1e-3) FM.time = 0;
    FM.playing = true;
    if (FM._placesSoon) FM._placesSoon(FM.scene.layers);
    _struggleHits = 0;
    _framesLook = performance.now() + 500;
    _syncPrevT = null;
  routedRecords.clear();
  FM.playbackStats = { syncs: 0, renders: 0, drops: 0, seeks: 0, trims: 0, rateWrites: 0, routedClips: 0, routedSeeks: 0, plainSeeks: 0, adoptions: 0, filmstripStandDowns: 0, seamPrimes: 0, resumeSeeks: 0, errs: [], errT: [] };
    if (FM.audioHealth && FM.audioHealth.reset) FM.audioHealth.reset();
    if (FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(null, performance.now(), 'transport: play at ' + (+FM.time || 0).toFixed(3));
    _renderAvg = 0; _tierCooldown = 8; _dropFrom = 0; _climbFrom = 0; _bandHits = 0;
    _coolMin = Infinity; _coolFrames = 0; _coolBudget = _tierCooldown * costBudgetMs();
    resizeCanvas();
    if (FM.audioFxLive) { FM.audioFxLive.resume(); FM.audioFxLive.syncAll(); }
    const coldEls = new Set(), refusedEls = new Set();
    FM.scene.layers.forEach(layer => {
      if (layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (!m) return;
      if (m.el) { m.el._fmSeamWarm = false; m.el._fmSeamPriming = false; }
      m._playPendingAt = 0; m._loadHoldAt = 0;
      const local = FM.layerLocalTime(layer, FM.time);
      if (local == null) { try { m.el.pause(); } catch (e) {} return; }
      if (!layer.reversed) {
        if (FM.pastSourceEnd(m, local)) { try { m.el.pause(); m.el.muted = true; } catch (e) {} return; }
        try {
          if (!m.undecodable && (m.el.readyState < 3 || m.el.seeking === true)) coldEls.add(m.el);
          const target = seekTargetFor(m, local);
          const noFrame = m.el.readyState < 2 && !m.el.seeking;
          if (noFrame || !(Math.abs((m.el.currentTime || 0) - target) < 0.001)) m.el.currentTime = target;
          m._syncAt = performance.now();
        } catch (e) {}
        m._errBias = null; m._rateAt = 0; m._baseRate = null; m._warmCt = null;
        const base0 = Math.min(16, Math.max(0.0625, (FM.evalProp(layer.speed, FM.time) || 1) * (FM.previewRate || 1)));
        if (FM.pitchFollowsSpeed) FM.pitchFollowsSpeed(m.el);
        if (FM.pitchForRate) FM.pitchForRate(m.el, base0);
        try { m.el.playbackRate = base0; } catch (e) {}
        m.el.muted = FM.soloSilenced(layer) || !(FM.layerVolume(layer, FM.time) > 0);
        m._resumedAt = performance.now();
        m.el.volume = 0;
        if (m._boost && FM.audioFxLive && FM.audioFxLive.volumeLocked && FM.audioFxLive.volumeLocked(m)) FM.audioFxLive.setBoost(layer, 0);
        const played = m.el;
        m.el.play().catch(e => {
          refusedEls.add(played);
          try { if (FM.audioHealth) FM.audioHealth.refused(m, e); } catch (_) {}
        });
      }
    });
    _startWait = null;
    try {
      const waiters = [];
      FM.scene.layers.forEach(l => {
        const m = FM.media.get(l.id);
        if (!m || !m.el || m.el.muted) return;
        if (typeof m.el.currentTime !== 'number' || !('play' in m.el)) return;
        if (m.kind && m.kind !== 'video' && m.kind !== 'audio') return;
        if (!FM.isLayerVisibleAt(l, FM.time)) return;
        if (!(FM.layerVolume(l, FM.time) > 0)) return;
        waiters.push({ el: m.el, from: m.el.currentTime || 0, until: performance.now() + (coldEls.has(m.el) ? START_WAIT_COLD_MS : START_WAIT_MS) });
      });
      if (waiters.length) _startWait = { els: waiters, refused: refusedEls };
    } catch (e) { _startWait = null; }
    clockAnchor(FM.time);
    if (_startWait) { if (FM.audioPlay && FM.audioPlay.prime) FM.audioPlay.prime(); }
    else if (FM.audioPlay) FM.audioPlay.start();
    clockAdopt();
    document.getElementById('btn-play').innerHTML = '<svg viewBox="0 0 24 24" class="tco" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
    document.body.classList.add('fm-playing');
    rafId = requestAnimationFrame(tick);
  };
  const framesMissing = f => f.room && f.rec._fcMissed !== _playGen && !(f.rec.frameCache && !f.rec.frameCache.account) && !FM.frameCacheServes(f.layer);
  const framesTake = f => (f.frames || 1) * FM.frameMakeMs() / 1000 * (FM.previewRate || 1);
  const soundMissing = f => f.own && f.layer.reversed && f.rec.audioBuffer === undefined && !!f.rec.file;
  function framesToAwait(t) {
    const missing = FM.framesInTurn(t).filter(framesMissing);
    let work = 0;
    return missing.some(f => { work += framesTake(f) * 1.5; return work > f.wait; }) ? missing[0] : null;
  }
  const SOUND_AHEAD = 10;
  async function readSound(f) { await FM.wholeSound(f.rec); }
  FM.freeClips = function (ev) {
    const act = navigator.userActivation;
    if (act ? !act.isActive : !(ev && ev.isTrusted)) return;
    (FM.scene && FM.scene.layers || []).forEach(layer => {
      const m = layer.type === 'video' ? FM.media.get(layer.id) : null, el = m && m.el;
      if (!el || el._fmFree || el.paused !== true) return;
      try { const was = el.muted; el.muted = !was; el.muted = was; el._fmFree = true; } catch (e) {}
    });
  };
  window.addEventListener('click', FM.freeClips, true);
  FM.requestPlay = async function (ev) {
    if (FM.perform && FM.perform.onTransport('press')) return;
    const gen = ++_playGen;
    FM.freeClips(ev);
    if (FM.audioCtx && FM.framesInTurn(FM.time).some(soundMissing)) { try { FM.audioCtx(); } catch (e) {} }
    _framesAwaited++;
    try {
      for (let f; (f = framesToAwait(FM.time));) {
        await FM.ensureReverseCache(f.layer);
        if (gen !== _playGen) return;
        if (!FM.frameCacheServes(f.layer)) f.rec._fcMissed = gen;
      }
      for (const f of FM.framesInTurn(FM.time)) {
        if (f.wait >= SOUND_AHEAD || !soundMissing(f)) continue;
        await readSound(f);
        if (gen !== _playGen) return;
      }
    } finally { _framesAwaited--; if (gen !== _playGen) FM.makeFramesSoon(); }
    if (gen !== _playGen) return;
    FM.play();
  };

  let _makingFrames = null, _framesOpening = false, _framesLook = 0, _framesSoon = 0;
  function frameJob(finerDone) {
    if (_framesAwaited || FM._exporting || !FM.scene) return null;
    const turns = FM.framesInTurn(FM.time);
    for (const f of turns) {
      if (FM.playing && soundMissing(f)) return { f: f, sound: true };
      if (!framesMissing(f) || f.rec._building) continue;
      if (FM.playing ? f.wait > framesTake(f) : f.wait > 0 || _framesOpening) return { f: f };
    }
    if (FM.playing) return null;
    for (const f of turns) {
      const fc = f.rec.frameCache;
      if (!f.plan || !f.room || !fc || !fc.account || f.rec._building || finerDone.has(f.rec)) continue;
      if (f.wait === 0 && !(f.layer.reversed && fc.w === f.plan.w)) continue;
      const could = FM.previewFrameShare(f.rec, FM.frameCacheLimits(), 'look');
      if (Math.min(could, f.need) >= f.has * 1.5) { finerDone.add(f.rec); return { f: f, finer: could }; }
    }
    return null;
  }
  FM.makeFrames = function (opening) {
    if (opening) _framesOpening = true;
    if (_makingFrames) return _makingFrames;
    const finerDone = new Set();
    let job = frameJob(finerDone);
    if (!job) { _framesOpening = false; return Promise.resolve(); }
    return _makingFrames = (async function () {
      try {
        for (; job; job = frameJob(finerDone)) {
          const f = job.f, m = f.rec;
          if (job.sound) { await readSound(f); if (FM.playing && !_startWait && FM.audioPlay && FM.audioPlay.join) FM.audioPlay.join(); continue; }
          const was = m.frameCache, onScreen = () => { let on = false; FM.seenLayers(FM.scene).forEach((s, l) => { if (FM.media.get(l.id) === m && s.at.some(w => FM.time > w.from - 0.2 && FM.time < w.to)) on = true; }); return on; };
          const still = f.wait === 0; let after = false;
          const stop = () => (after = _framesAsked.some(x => x !== m)) || !!FM._exporting || ((FM.playing || !(still || m.frameCache)) && _framesAsked.indexOf(m) < 0 && onScreen());
          try { await FM.ensureReverseCache(f.layer, { quiet: true, finer: job.finer, stop: stop }); } catch (e) {}
          if (after) finerDone.delete(m);
          else if (job.finer ? m.frameCache !== was : FM.frameCacheServes(f.layer)) continue;
          else m._fcMissed = _playGen;
          if (!FM.playing && !FM._exporting && FM.seekVideosToTime) FM.seekVideosToTime();
        }
      } finally { _makingFrames = null; _framesOpening = false; }
    })();
  };
  FM.makeFramesSoon = function () {
    const scene = FM.scene, clips = () => FM.scene.layers.filter(FM.playsFromFrames).map(l => l.id).join(), was = clips();
    clearTimeout(_framesSoon);
    if (was) _framesSoon = setTimeout(() => { if (FM.scene === scene && clips() === was && !FM.playing && !(FM.home && FM.home.isOpen && FM.home.isOpen())) FM.makeFrames(); }, 1500);
  };

  FM.pause = function (o) {
    if (FM.perform && FM.perform.onTransport('pause')) return;
    const wasPlaying = FM.playing;
    _lastPlayPaint = 0;
    _startWait = null;
    FM.playing = false;
    _playGen++;
    CLK.on = false;
    if (rafId) cancelAnimationFrame(rafId);
    FM.time = FM.snapFrame ? Math.min(FM.snapFrame(FM.time), Math.max(FM.time, FM.scene.project.duration || 0)) : FM.time;
    if (FM.inspector && FM.inspector.syncKeyframeNames) FM.inspector.syncKeyframeNames();
    if (FM.audioPlay) FM.audioPlay.stop();
    if (wasPlaying) FM.makeFramesSoon();
    FM.scene.layers.forEach(layer => {
      const m = FM.media.get(layer.id);
      if (m && m.el && m.el.pause) { try { m.el.pause(); m.el.muted = true; } catch (e) {} }
    });
    if (wasPlaying && FM.audioHealth && FM.audioHealth.log) FM.audioHealth.log(null, performance.now(), 'transport: stop at ' + (+FM.time || 0).toFixed(3));
    if (FM.audioHealth) FM.audioHealth.save();
    document.getElementById('btn-play').innerHTML = '<svg viewBox="0 0 24 24" class="tco" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>';
    document.body.classList.remove('fm-playing');
    if (wasPlaying || !(o && o.unseen)) resizeCanvas();
    if (FM._reviewing) {
      FM._reviewing = false;
      const back = FM._reviewFrom; FM._reviewFrom = null;
      if (back != null && FM.setTime) FM.setTime(back);
    }
    if (wasPlaying && !FM._exporting && FM.seekVideosToTime) FM.seekVideosToTime({ exact: true });
    if (wasPlaying) updateReadout();
    if (FM.syncReviewButton) FM.syncReviewButton();
  };

  FM.togglePlay = function (ev) { FM.playing ? FM.pause() : FM.requestPlay(ev); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && (FM.playing || _framesAwaited)) FM.pause(); });
  window.addEventListener('pagehide', () => { if (FM.playing || _framesAwaited) FM.pause(); });
  (function () {
    const fx = document.getElementById('pause-fx');
    FM.flashPause = function () {
      if (!fx) return;
      fx.classList.remove('on');
      void fx.offsetWidth;
      fx.classList.add('on');
    };
    const fxMenuOpen = () => {
      if (FM.fxSheetOpen && FM.fxSheetOpen()) return true;
      const root = document.getElementById('fx-browser');
      if (!root) return false;
      if (root.classList.contains('hidden')) return false;
      return getComputedStyle(root).display !== 'none';
    };
    FM._fxMenuOpen = fxMenuOpen;
    FM.fxTapPause = function (t) {
      if (!t || !t.closest || !t.closest('#canvas-wrap') || !fxMenuOpen()) return false;
      const ran = FM.playing; if (ran) FM.pause();
      if (!(FM.fxBrowser && FM.fxBrowser.pauseLoop && FM.fxBrowser.pauseLoop()) && !ran) return false;
      FM.flashPause();
      return true;
    };
  })();
  FM.reviewPlay = function () {
    if (FM.playing) { FM.pause(); return; }
    FM._reviewFrom = FM.snapFrame ? FM.snapFrame(FM.time) : FM.time;
    FM._reviewing = true;
    Promise.resolve(FM.requestPlay()).catch(() => { FM._reviewing = false; FM._reviewFrom = null; });
  };
  FM.reconcileAudio = function () {
    if (FM.audioFxLive) FM.audioFxLive.syncAll();
    if (!FM.playing || !FM.audioPlay) return;
    if (!FM.scene.layers.some(l => l.type === 'video' && l.reversed)) { FM.audioPlay.stop(); return; }
    FM.audioPlay.start();
  };
  FM.reconcileFades = function () {
    if (FM.audioFxLive) FM.audioFxLive.syncAll();
    if (FM.playing && FM.audioPlay && FM.audioPlay.retune) FM.audioPlay.retune();
  };
  FM.defaultLayerDuration = function () {
    const v = FM.settings ? +FM.settings.get('layerDuration') : 5;
    return (isFinite(v) && v > 0) ? Math.min(60, v) : 5;
  };
  FM.addAt = 0;
  function moveAddMarker(to) {
    if (FM.groupContext) return;
    if (FM.timeline && FM.timeline.addRowHeld && FM.timeline.addRowHeld()) return;
    FM.addAt = to;
    FM.clampAddAt();
    if (FM.syncAddSwitch) FM.syncAddSwitch();
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    else if (FM.refreshAll) FM.refreshAll();
    const el = document.querySelector('.tl-addrow');
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
  }
  FM.moveAddMarker = moveAddMarker;
  function addSwitchProportion() {
    const n = (FM.scene && FM.scene.layers) ? FM.scene.layers.length : 0;
    if (!n) return 0;
    if (FM.dragLayerId && typeof FM.dragLayerAt === 'number' && FM.dragLayerAt >= 0) {
      const slots = n - Math.max(1, FM.dragLayerSpan | 0);
      return slots > 0 ? Math.max(0, Math.min(1, FM.dragLayerAt / slots)) : 0;
    }
    const live = (typeof FM.dragAddAt === 'number') ? FM.dragAddAt
               : (FM.clampAddAt ? FM.clampAddAt() : FM.addAt);
    return Math.max(0, Math.min(1, live / n));
  }
  FM._addSwitchProportion = addSwitchProportion;
  function syncAddSwitch() {
    const b = document.getElementById('btn-addside');
    if (!b) return;
    const p = addSwitchProportion();
    b.style.setProperty('--sw', String(p));
    const dragId = FM.dragLayerId;
    const dragged = dragId && FM.layerById ? FM.layerById(FM.scene, dragId) : null;
    if (dragged && FM._clipColorOf) {
      b.classList.add('sw-dragging');
      b.style.setProperty('--sw-colour', FM._clipColorOf(dragged));
    } else {
      b.classList.remove('sw-dragging');
      b.style.removeProperty('--sw-colour');
    }
    const sel = FM.selectedLayer && FM.scene ? FM.selectedLayer(FM.scene) : null;
    if (sel && FM._clipColorOf && FM.newLook && FM.newLook.on && FM.newLook.on()) {
      b.classList.add('sw-sel');
      b.style.setProperty('--sw-sel', FM._clipColorOf(sel));
    } else {
      b.classList.remove('sw-sel');
      b.style.removeProperty('--sw-sel');
    }
    b.title = dragged ? (p <= 0.001 ? 'The layer you are holding is at the TOP. Tap to throw it to the bottom'
                         : p >= 0.999 ? 'The layer you are holding is at the BOTTOM. Tap to throw it to the top'
                         : 'The layer you are holding is ' + Math.round(p * 100) + '% down. Tap to throw it to the far end')
            : p <= 0.001 ? 'Add row is at the TOP. Tap to send it to the bottom'
            : p >= 0.999 ? 'Add row is at the BOTTOM. Tap to send it to the top'
            : 'Add row is ' + Math.round(p * 100) + '% down. Tap to send it to the far end';
  }
  FM.syncAddSwitch = syncAddSwitch;
  FM.toggleAddSide = function () {
    if (FM.timeline && FM.timeline.addRowHeld && FM.timeline.addRowHeld()) return false;
    const n = (FM.scene && FM.scene.layers) ? FM.scene.layers.length : 0;
    const dragId = FM.dragLayerId;
    const layers = (FM.scene && FM.scene.layers) || [];
    const i = dragId ? layers.findIndex(l => l.id === dragId) : -1;
    if (i >= 0) {
      const ids = (FM.dragLayerIds && FM.dragLayerIds.length) ? FM.dragLayerIds.slice() : [dragId];
      const set = {}; ids.forEach(id => { set[id] = 1; });
      const rest = layers.filter(l => !set[l.id]);
      if (!rest.length) return;
      const p = (typeof FM.dragLayerAt === 'number') ? addSwitchProportion() : i / Math.max(1, n - 1);
      const toTop = p >= 0.5;
      if (FM.timeline && FM.timeline.abandonReorder) FM.timeline.abandonReorder();
      if (FM.moveLayers) FM.moveLayers(ids, toTop ? rest[0].id : null);
      if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
      if (FM.history) FM.history.commit();
      syncAddSwitch();
      return;
    }
    const p = addSwitchProportion();
    moveAddMarker(p < 0.5 ? n : 0);
    syncAddSwitch();
  };

  FM.clampAddAt = function () {
    const n = (FM.scene && FM.scene.layers) ? FM.scene.layers.length : 0;
    FM.addAt = Math.max(0, Math.min(typeof FM.addAt === 'number' ? FM.addAt : 0, n));
    return FM.addAt;
  };
  const addSide = new Map(); let addSeen = 0, addOf = '';
  const ADD_KEEP = 'fm.addrow'; let addIn = '', addKept = '', addNew = false;
  const addList = () => { try { const o = JSON.parse(localStorage.getItem(ADD_KEEP) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const addWrite = o => { try { localStorage.setItem(ADD_KEEP, JSON.stringify(o)); return true; } catch (e) { return false; } };
  const addOwn = (o, id) => id && Object.prototype.hasOwnProperty.call(o, id) && Array.isArray(o[id]) ? o[id] : null;
  const addPlace = k => { const L = FM.scene.layers || [], of = id => id ? L.findIndex(q => q.id === id) : -1, up = k ? of(k[1]) : -1, down = k ? of(k[2]) : -1; return !k ? 0 : up >= 0 ? up + 1 : down >= 0 ? down : Number.isInteger(k[0]) && k[0] > 0 ? k[0] : 0; };
  const addKeep = () => {
    if (addNew || !addIn || !FM.storage || !FM.storage.openProjectId || FM.storage.openProjectId() !== addIn) return;
    const L = FM.scene.layers, i = FM.addAt, now = i ? [i, L[i - 1].id, i < L.length ? L[i].id : ''] : null, s = JSON.stringify(now); if (s === addKept) return;
    const all = addList(); addKept = s; if (JSON.stringify(addOwn(all, addIn)) === s) return;
    if (now) all[addIn] = now; else delete all[addIn];
    if (!addWrite(all)) addKept = '';
  };
  FM.addAtOpened = function (id) {
    const all = addList(), there = FM.projects && FM.projects.list ? FM.projects.list().map(p => p.id) : [], gone = there.length ? Object.keys(all).filter(q => q !== id && there.indexOf(q) < 0) : [];
    addIn = id || ''; addKept = ''; addNew = true; addSide.clear(); addOf = '';
    FM.addAt = addPlace(addOwn(all, id)); addSeen = FM.clampAddAt(); syncAddSwitch();
    if (gone.length) { gone.forEach(q => { delete all[q]; }); addWrite(all); }
  };
  FM.addAtCopied = function (id, to, map) { const all = addList(), k = addOwn(all, id); if (k) { all[to] = [k[0], (map || {})[k[1]] || '', (map || {})[k[2]] || '']; addWrite(all); } };
  FM.addAtFollows = function () {
    if (!FM.fullEditor()) return;
    const L = FM.scene.layers || [], of = L.map(l => l.id).sort().join(' '), moved = FM.addAt !== addSeen && FM.addAt !== Math.min(addSeen, L.length);
    if (addNew && L.length) { addNew = false; if (!moved && addIn) { const was = FM.addAt; FM.addAt = addPlace(addOwn(addList(), addIn)); if (FM.addAt !== was) { FM.clampAddAt(); syncAddSwitch(); } } }
    if (moved) addSide.clear();
    if (of !== addOf && L.some(l => addSide.has(l.id))) {
      let cost = 0, least = 0, to = 0;
      L.forEach((l, i) => { cost -= addSide.get(l.id) || 0; if (cost < least) { least = cost; to = i + 1; } });
      let over = to; for (let l = L[to], n = 0; l && l.parent && n < 64; n++) { const i = L.findIndex(q => q.id === l.parent); if (i >= 0 && i < over && !addSide.has(l.parent)) over = i; l = L[i]; }
      to = over;
      if (to !== FM.addAt) { FM.addAt = to; syncAddSwitch(); }
    }
    addSeen = FM.clampAddAt(); addOf = of; L.forEach((l, i) => { addSide.set(l.id, i < addSeen ? 1 : -1); });
    addKeep();
  };
  FM.insertLayer = function (layer) {
    if (FM.fullEditor()) { if (!FM.frames.on(layer.start)) { if (layer.start === FM.time) FM.frames.here(); FM.frames.slide(layer, 0); } FM.frames.end(layer); }
    if (FM.groupContext && !layer.parent) layer.parent = FM.groupContext;
    if (addNew && !FM.scene.layers.length) addNew = false;
    const at = FM.groupContext ? 0 : FM.clampAddAt();
    FM.scene.layers.splice(at, 0, layer);
    return layer;
  };
  const MAX_AUTO_SHORT = 2160;
  const MAX_AUTO_LONG = 7680;
  let _oversizeTold = '';
  FM.projectIsOversize = function (P) {
    P = P || (FM.scene && FM.scene.project);
    if (!P || !P.width || !P.height) return false;
    return Math.min(P.width, P.height) > MAX_AUTO_SHORT || Math.max(P.width, P.height) > MAX_AUTO_LONG;
  };
  FM.warnOversizeProject = function () {
    const P = FM.scene && FM.scene.project;
    if (FM.collab && FM.collab.isGuest && FM.collab.isGuest()) return false;
    if (!P || FM._exporting || !FM.projectIsOversize(P)) return false;
    const key = (P.name || '') + ':' + P.width + 'x' + P.height;
    if (_oversizeTold === key) return false;
    _oversizeTold = key;
    const mp = (P.width * P.height / 1e6).toFixed(1);
    if (FM.toast) FM.toast('This project is ' + mp + ' megapixels. Tap to fix the lag', 9000, () => {
      if (FM.openCanvasDialog) { FM.openCanvasDialog(); return; }
      const cv = document.getElementById('btn-canvas');
      if (cv) cv.click();
    });
    return true;
  };
  FM._resetOversizeWarning = function () { _oversizeTold = ''; };
  FM._warnOversizeAfterLanding = function (restored) {
    const onHome = !!(FM.home && FM.home.isOpen && FM.home.isOpen());
    if (!restored || onHome) return false;
    return !!(FM.warnOversizeProject && FM.warnOversizeProject());
  };
  const evenDim = v => Math.max(2, Math.round(v / 2) * 2);
  FM.fitProjectSize = function (w, h) {
    w = Math.max(2, Math.round(w || 0)); h = Math.max(2, Math.round(h || 0));
    const short = Math.min(w, h), long = Math.max(w, h);
    const k = Math.min(1, MAX_AUTO_SHORT / short, MAX_AUTO_LONG / long);
    if (k >= 1) return { w: evenDim(w), h: evenDim(h), capped: false };
    return { w: evenDim(w * k), h: evenDim(h * k), capped: true };
  };

  FM.addMediaLayer = function (rec, opts) {
    setTimeout(function () { if (FM.loadingDot) FM.loadingDot.check(); }, 0);
    const scene = FM.scene, P = scene.project;
    const first = scene.layers.length === 0;
    if (rec.width && rec.height && !P.sizePicked && !(opts && opts.sound) && !scene.layers.some(l => !(FM.soundOnly && FM.soundOnly(l)))) {
      const fit = FM.fitProjectSize(rec.width, rec.height);
      P.width = fit.w; P.height = fit.h;
      if (fit.capped && FM.toast) FM.toast('Canvas set to ' + fit.w + ' × ' + fit.h);
      resizeCanvas();
    }
    const dur = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : FM.defaultLayerDuration();
    const at = (opts && typeof opts.at === 'number' && isFinite(opts.at)) ? Math.max(0, opts.at) : null;
    const start = at != null ? at : (first ? 0 : Math.min(FM.time, P.duration || 0));
    const layer = FM.makeLayer(rec.kind, {
      name: rec.file ? rec.file.name.replace(/\.[^.]+$/, '') : rec.kind,
      x: P.width / 2, y: P.height / 2, start: start, duration: dur,
    });
    const fit = Math.min(P.width / rec.width, P.height / rec.height);
    layer.transform.scale = (isFinite(fit) && fit > 0) ? fit : 1;
    if (rec.width > 0 && rec.height > 0 && rec.width <= 16384 && rec.height <= 16384) { layer.srcW = rec.width; layer.srcH = rec.height; layer.srcRev = layer.mediaRev || 0; }
    if (opts && opts.pick && typeof opts.pick.b === 'string') layer.pick = { b: opts.pick.b.slice(0, 32), i: Math.max(0, Math.min(9999, opts.pick.i | 0)) };
    FM.media.set(layer.id, rec);
    if (rec.kind === 'video') {
      rec.el.addEventListener('seeked', () => { if (FM._exporting || FM.playing) return; FM.requestRender(); });
      FM.wireVideoRepaint(rec);
    }
    if (start !== FM.time) FM.time = start;
    FM.insertLayer(layer);
    scene.selectedId = layer.id;
    scene.selectedIds = [layer.id];
    if (first) P.duration = layer.start + layer.duration;
    else P.duration = Math.max(P.duration, layer.start + layer.duration);
    refreshAll();
    FM.seekVideosToTime();
    if (FM.history) FM.history.commit();
    if (FM.storage && FM.storage.save && !(opts && opts.noSave)) FM.storage.save();
    if (FM.mediaLib && rec.file && !rec.sticker) FM.mediaLib.add(rec, layer.id);
    if (rec.kind === 'video' && (!rec.width || !rec.height) && rec.file && FM.mediaKind && FM.mediaKind(rec.file) === 'video') {
      const nm = String(rec.file.name || 'that clip');
      const shortNm = nm.length > 16 ? nm.slice(0, 15) + '…' : nm;
      if (FM.toast) FM.toast('No picture in “' + shortNm + '”: audio only', 6000);
      try { console.warn('FreeMotion: “' + nm + '” reported 0×0: this browser can read the file but not decode its video track, so the layer has sound and no picture.'); } catch (e) {}
    }
    return layer;
  }

  FM.addTextLayer = function () {
    const P = FM.scene.project;
    const layer = FM.makeLayer('text', { name: 'Text', x: P.width / 2, y: P.height / 2, fontSize: FM.defaultTextSize(), start: FM.time, duration: FM.defaultLayerDuration() });
    layer._newSize = layer.fontSize;
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
    if (FM.textEdit) FM.textEdit.start(layer.id, { selectAll: true });
  };
  FM.addNullLayer = function () {
    const P = FM.scene.project;
    const layer = FM.makeLayer('null', { name: 'Controller', x: P.width / 2, y: P.height / 2, duration: P.duration || 5 });
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
  };
  FM.newPlace = function (layer) {
    if (layer.type === 'group') return { x: 0, y: 0, scale: 1 };
    const P = FM.scene.project, M = layer.parent && FM.parentChainMatrix ? FM.parentChainMatrix(layer, FM.time, FM.scene, true) : null, det = M ? M.a * M.d - M.b * M.c : 0;
    const pic = /^(image|video)$/.test(layer.type) ? FM.media.get(layer.id) : null, fit = pic && pic.width > 0 && pic.height > 0 ? Math.min(P.width / pic.width, P.height / pic.height) : 1;
    let x = P.width / 2, y = Array.isArray(layer.captions) ? Math.round(P.height * 0.82) : P.height / 2;
    if (Math.abs(det) > 1e-12) { const dx = x - M.e, dy = y - M.f; x = (M.d * dx - M.c * dy) / det; y = (M.a * dy - M.b * dx) / det; }
    return { x: x, y: y, scale: fit };
  };
  const SHAPE_ASPECT = FM.SHAPE_ASPECT = {
    rect: [1.5, 1], line: [1.6, 0.4], arrow: [1.6, 0.8], semicircle: [1.3, 0.65],
    trapezoid: [1.4, 0.9], parallelogram: [1.5, 0.9],
    banner: [1.6, 0.7], ribbon: [1.6, 0.7], cloud: [1.4, 0.95], boat: [1.1, 1.1],
    check: [1.11, 0.9], thumbsup: [1.04, 0.96], pointhand: [0.94, 1.07],
    envelope: [1.33, 0.75], key: [0.7, 1.44],
    car: [1, 1],
    carfront: [1, 1],
    squircle: [1, 1], crown: [1.3, 0.85], eye: [1.5, 0.9], pin: [0.82, 1.1],
    lock: [0.88, 1], note: [0.9, 1],
  };
  FM.shapeStartSize = function (kind, aspect) { const P = FM.scene.project, d = Math.round(Math.min(P.width, P.height) / 3), a = aspect || SHAPE_ASPECT[kind] || [1, 1]; return { w: Math.round(d * a[0]), h: Math.round(d * a[1]) }; };
  FM.addShapeLayer = function (shape, opts) {
    opts = opts || {};
    const P = FM.scene.project;
    const size = FM.shapeStartSize(shape || 'rect', opts.aspect);
    const layer = FM.makeLayer('shape', {
      name: opts.name || (shape ? FM.addMenu.shapeLabel(shape) : 'Shape'),
      shape: shape || 'rect', x: P.width / 2, y: P.height / 2,
      shapeW: size.w, shapeH: size.h,
      start: FM.time, duration: FM.defaultLayerDuration(),
      extra: opts.extra,
    });
    FM.freshShape(layer);
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
  };
  const anchorOf = v => ((typeof v === 'number' && isFinite(v)) ? v : 0.5);
  FM.pathLayerSpace = function (layer) {
    const t = FM.time || 0, tr = layer.transform || {};
    const w = layer.shapeW || 1, h = layer.shapeH || 1;
    const xv = FM.evalProp(tr.x, t) || 0, yv = FM.evalProp(tr.y, t) || 0;
    const plainO = { x: xv - w / 2, y: yv - h / 2 };
    const at = (u, v) => (FM.layerUVToCanvas ? FM.layerUVToCanvas(layer, u, v, w, h) : { x: plainO.x + u * w, y: plainO.y + v * h });
    const o = at(0, 0), ex = at(1, 0), ey = at(0, 1);
    const A = { a: (ex.x - o.x) / w, b: (ex.y - o.y) / w, c: (ey.x - o.x) / h, d: (ey.y - o.y) / h };
    const det = A.a * A.d - A.b * A.c;
    const plain = !(Math.abs(det) > 1e-12) || (Math.abs(A.a - 1) < 1e-9 && Math.abs(A.b) < 1e-9 && Math.abs(A.c) < 1e-9 && Math.abs(A.d - 1) < 1e-9
      && Math.abs(o.x - plainO.x) < 1e-6 && Math.abs(o.y - plainO.y) < 1e-6);
    if (plain) return { plain: true, unit: 1, w: w, h: h,
      toBox: P => [P[0] - plainO.x, P[1] - plainO.y], toFrame: B => [plainO.x + B[0], plainO.y + B[1]] };
    return { plain: false, unit: Math.sqrt(Math.abs(det)), w: w, h: h,
      toBox: P => { const dx = P[0] - o.x, dy = P[1] - o.y; return [(A.d * dx - A.c * dy) / det, (-A.b * dx + A.a * dy) / det]; },
      toFrame: B => [o.x + A.a * B[0] + A.c * B[1], o.y + A.b * B[0] + A.d * B[1]],
      posFor: Q => {
        const ax = anchorOf(tr.anchorX), ay = anchorOf(tr.anchorY);
        const F = at(ax, ay);
        const moved = (dx, dy) => { const L2 = Object.assign({}, layer, { transform: Object.assign({}, tr, { x: xv + dx, y: yv + dy }) }); return FM.layerUVToCanvas(L2, ax, ay, w, h); };
        const Fx = moved(1, 0), Fy = moved(0, 1);
        const j = { a: Fx.x - F.x, b: Fx.y - F.y, c: Fy.x - F.x, d: Fy.y - F.y }, jd = j.a * j.d - j.b * j.c;
        if (!(Math.abs(jd) > 1e-12)) return null;
        const dx = Q[0] - F.x, dy = Q[1] - F.y;
        return [xv + (j.d * dx - j.c * dy) / jd, yv + (-j.b * dx + j.a * dy) / jd];
      } };
  };
  FM.refitPathLayer = function (layer, projSubs, styles) {
    if (!layer || !projSubs || !projSubs.length) return layer;
    if (styles !== undefined) {
      if (Array.isArray(styles) && styles.some(Boolean)) layer.subStyles = styles.map(s => (s ? { c: s.c, w: s.w } : null));
      else delete layer.subStyles;
    }
    const sp = FM.pathLayerSpace ? FM.pathLayerSpace(layer) : { plain: true };
    if (!sp.plain) return refitPlaced(layer, projSubs, sp);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    projSubs.forEach(sub => sub.forEach(p => {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    }));
    if (!isFinite(minX)) return layer;
    const w = Math.max(4, maxX - minX), h = Math.max(4, maxY - minY);
    const flat = projSubs.map(sub => sub.map(p => (p.length > 2
      ? [(p[0] - minX) / w, (p[1] - minY) / h, p[2]]
      : [(p[0] - minX) / w, (p[1] - minY) / h])));
    const o0 = (sp && sp.toBox) ? sp.toBox([minX, minY]) : null;
    writePathSubs(layer, flat, o0 ? { oldW: sp.w, oldH: sp.h, minX: o0[0], minY: o0[1], w: w, h: h, W: Math.round(w), H: Math.round(h) } : null);
    layer.points = null;
    layer.shapeW = Math.round(w); layer.shapeH = Math.round(h);
    const nx = minX + w / 2, ny = minY + h / 2;
    if (FM.shiftTransform) { FM.shiftTransform(layer, 'x', nx, FM.time, true); FM.shiftTransform(layer, 'y', ny, FM.time, true); }
    else { layer.transform.x = nx; layer.transform.y = ny; }
    return layer;
  };
  function refitPlaced(layer, projSubs, sp) {
    const boxSubs = projSubs.map(sub => sub.map(p => { const b = sp.toBox(p); return p.length > 2 ? [b[0], b[1], p[2]] : b; }));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    boxSubs.forEach(sub => sub.forEach(p => {
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    }));
    if (!isFinite(minX)) return layer;
    const w = Math.max(4, maxX - minX), h = Math.max(4, maxY - minY);
    const W = Math.round(w), H = Math.round(h);
    const Q = sp.toFrame([minX + w / 2, minY + h / 2]);
    const tr = layer.transform || {};
    const ax = anchorOf(tr.anchorX), ay = anchorOf(tr.anchorY);
    const mid = sp.toFrame([W / 2, H / 2]), anc = sp.toFrame([ax * W, ay * H]);
    const pos = sp.posFor ? sp.posFor([Q[0] + anc[0] - mid[0], Q[1] + anc[1] - mid[1]]) : null;
    if (!pos) return layer;
    const flat = boxSubs.map(sub => sub.map(p => (p.length > 2
      ? [(p[0] - minX) / w, (p[1] - minY) / h, p[2]]
      : [(p[0] - minX) / w, (p[1] - minY) / h])));
    writePathSubs(layer, flat, { oldW: sp.w, oldH: sp.h, minX: minX, minY: minY, w: w, h: h, W: W, H: H });
    layer.points = null;
    layer.shapeW = W; layer.shapeH = H;
    if (FM.shiftTransform) { FM.shiftTransform(layer, 'x', pos[0], FM.time, true); FM.shiftTransform(layer, 'y', pos[1], FM.time, true); }
    else { layer.transform.x = pos[0]; layer.transform.y = pos[1]; }
    return layer;
  }
  function reboxKeySubs(v, box) {
    const ox = box.minX + (box.w - box.W) / 2, oy = box.minY + (box.h - box.H) / 2;
    const sx = box.oldW / box.W, sy = box.oldH / box.H;
    const pt = p => {
      if (!Array.isArray(p)) return p;
      const q = p.slice();
      q[0] = (p[0] * box.oldW - ox) / box.W;
      q[1] = (p[1] * box.oldH - oy) / box.H;
      if (q.length >= 5 && typeof p[3] === 'number' && typeof p[4] === 'number') { q[3] = p[3] * sx; q[4] = p[4] * sy; }
      if (q.length >= 7) { q[5] = p[5] * sx; q[6] = p[6] * sy; }
      return q;
    };
    return v.map(sub => (Array.isArray(sub) ? sub.map(pt) : sub));
  }
  function writePathSubs(layer, flat, box) {
    if (layer.subs && !Array.isArray(layer.subs) && Array.isArray(layer.subs.kf) && layer.subs.kf.length) {
      const t = FM.time || 0;
      let hit = null, best = Infinity;
      layer.subs.kf.forEach(k => { const d = Math.abs((+k.t || 0) - t); if (d < best) { best = d; hit = k; } });
      const okBox = !!(box && box.W > 0 && box.H > 0 && [box.oldW, box.oldH, box.minX, box.minY, box.w, box.h, box.W, box.H].every(n => typeof n === 'number' && isFinite(n)));
      const own = (hit && best < FM._halfFrame()) ? hit : null;
      if (okBox) layer.subs.kf.forEach(k => { if (k && k !== own && Array.isArray(k.v)) k.v = reboxKeySubs(k.v, box); });
      if (own) own.v = flat;
      else { layer.subs.kf.push({ t: t, v: flat, e: 'linear' }); layer.subs.kf.sort((a, b) => (+a.t) - (+b.t)); }
    } else {
      layer.subs = flat;
    }
  }

  FM.addPathLayer = function (projPts, opt) {
    opt = opt || {};
    if (!projPts || projPts.length < 2) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    projPts.forEach(p => { if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]; if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; });
    const w = Math.max(4, maxX - minX), h = Math.max(4, maxY - minY);
    const pts = projPts.map(p => (p.length > 2 ? [(p[0] - minX) / w, (p[1] - minY) / h, p[2]]
                                              : [(p[0] - minX) / w, (p[1] - minY) / h]));
    const P = FM.scene.project;
    const layer = FM.makeLayer('shape', {
      name: opt.name || 'Custom shape', shape: 'path',
      x: minX + w / 2, y: minY + h / 2,
      shapeW: Math.round(w), shapeH: Math.round(h),
      start: FM.time, duration: FM.defaultLayerDuration(),
      extra: { points: pts, closed: !!opt.closed },
    });
    if (opt.closed) {
      layer.fill = opt.fill || '#3a7bd5';
      layer.stroke = { enabled: false, width: 8, color: '#ffffff' };
    } else {
      layer.fill = opt.color || '#ffffff';
      layer.stroke = { enabled: false, width: opt.stroke || 6, color: opt.color || '#ffffff' };
    }
    FM.insertLayer(layer);
    const sp = FM.pathLayerSpace ? FM.pathLayerSpace(layer) : { plain: true };
    if (!sp.plain) {
      refitPlaced(layer, [projPts], sp);
      if (!opt.closed && sp.unit > 0) layer.stroke.width = (opt.stroke || 6) / sp.unit;
    }
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
    return layer;
  };
  function alignTargets() {
    const ids = FM.selectionIds ? FM.selectionIds() : (FM.scene.selectedId ? [FM.scene.selectedId] : []);
    return FM.scene.layers.filter(l => ids.includes(l.id) && !l.locked);
  }
  function setAxis(layer, axis, val) {
    if (typeof layer.transform[axis] === 'number') layer.transform[axis] = val;
    else FM.setTransform(layer, axis, val, FM.time);
  }
  FM.alignLayers = function (mode) {
    const P = FM.scene.project, layers = alignTargets();
    if (!layers.length) { FM.lockedNo(FM.selectedLayer(FM.scene)); return; }
    layers.forEach(layer => {
      const sz = FM.layerSize(layer), sc = FM.evalProp(layer.transform.scale, FM.time) || 1;
      const hw = sz.w * sc / 2, hh = sz.h * sc / 2;
      if (mode === 'left') setAxis(layer, 'x', Math.round(hw));
      else if (mode === 'hcenter') setAxis(layer, 'x', Math.round(P.width / 2));
      else if (mode === 'right') setAxis(layer, 'x', Math.round(P.width - hw));
      else if (mode === 'top') setAxis(layer, 'y', Math.round(hh));
      else if (mode === 'vcenter') setAxis(layer, 'y', Math.round(P.height / 2));
      else if (mode === 'bottom') setAxis(layer, 'y', Math.round(P.height - hh));
    });
    refreshAll(); FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.history) FM.history.commit();
  };
  FM.distributeLayers = function (axis) {
    const key = axis === 'h' ? 'x' : 'y', layers = alignTargets();
    if (layers.length < 3) { FM.selectionIds().some(id => FM.lockedNo(FM.layerById(FM.scene, id))); return; }
    const items = layers.map(l => ({ l, p: FM.evalProp(l.transform[key], FM.time) })).sort((a, b) => a.p - b.p);
    const first = items[0].p, last = items[items.length - 1].p, step = (last - first) / (items.length - 1);
    items.forEach((it, i) => { if (i === 0 || i === items.length - 1) return; setAxis(it.l, key, Math.round(first + step * i)); });
    refreshAll(); FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.history) FM.history.commit();
  };
  FM.addCameraLayer = function () {
    const P = FM.scene.project;
    if (FM.film && FM.fullEditor() && FM.film.all().length) { FM.film.another(); refreshAll(); if (FM.history) FM.history.commit(); if (FM.setSideBar && FM._fullLook && FM._fullLook() && matchMedia('(max-width: 700px)').matches) FM.setSideBar(document.getElementById('view-bar'), document.getElementById('btn-amfit'), false); return; }
    if (FM.scene.layers.some(l => l.type === 'camera')) { if (FM.toast) FM.toast('Scene already has a camera'); return; }
    const layer = FM.makeLayer('camera', { name: 'Camera', x: P.width / 2, y: P.height / 2, duration: P.duration || 5 });
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
    if (FM.setSideBar && FM._fullLook && FM._fullLook() && matchMedia('(max-width: 700px)').matches) FM.setSideBar(document.getElementById('view-bar'), document.getElementById('btn-amfit'), false);
  };
  FM.addAdjustmentLayer = function () {
    const P = FM.scene.project;
    const layer = FM.makeLayer('adjustment', { name: 'Adjustment', x: P.width / 2, y: P.height / 2, duration: P.duration || 5 });
    layer.effects = [{ type: 'brightness', enabled: true, params: { amount: 1.15 } }, { type: 'saturate', enabled: true, params: { amount: 1.35 } }];
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
  };

  FM.addCaptionLayer = function () {
    const P = FM.scene.project;
    const dur = P.duration || 5;
    const layer = FM.makeLayer('text', { name: 'Captions', x: P.width / 2, y: Math.round(P.height * 0.82), fontSize: Math.round(P.height / 22), duration: dur });
    const seg = Math.max(0.5, Math.min(2.5, dur / 2));
    layer.captions = [{ start: 0, end: Math.min(seg, dur), text: 'First caption' }];
    if (dur > seg + 0.3) layer.captions.push({ start: seg, end: Math.min(dur, seg * 2), text: 'Second caption' });
    layer.text = '';
    layer.captionBg = true;
    if (FM.captions && FM.captions.giveWrap) FM.captions.giveWrap(layer);
    FM.insertLayer(layer);
    FM.scene.selectedId = layer.id;
    FM.scene.selectedIds = [layer.id];
    refreshAll();
    if (FM.history) FM.history.commit();
    const c0 = layer.captions[0];
    if (c0 && FM.scrubTime) FM.scrubTime((layer.start || 0) + c0.start + Math.min(0.05, (c0.end - c0.start) / 2));
    if (FM.textEdit) FM.textEdit.start(layer.id, { selectAll: true });
  };
  FM.fullEditor = function () { return !(FM.editor && FM.editor.isSimple && FM.editor.isSimple()); };
  FM.selectionIds = function () {
    const ids = FM.scene.selectedIds;
    if (ids && ids.length) return ids.filter(id => FM.layerById(FM.scene, id));
    return FM.scene.selectedId ? [FM.scene.selectedId] : [];
  };

  FM.selectLayer = function (id) {
    if (FM.perform && FM.perform.onSelect(id)) return;
    const kept = id ? FM.heldAround(FM.layerById(FM.scene, id)) : null;
    if (kept) id = kept.id;
    FM.selectMode = false;
    if (FM.cropTool && FM.cropTool.isActive() && FM.cropTool.layerId && FM.cropTool.layerId() !== id) FM.cropTool.stop();
    if (FM.isolate && FM.isolate.id !== id && FM.setIsolate) FM.setIsolate(0);
    if (FM.textEdit && FM.textEdit.syncToSelection) FM.textEdit.syncToSelection(id);
    if (id) { const r = FM._recentSel || (FM._recentSel = []); const at = r.indexOf(id); if (at >= 0) r.splice(at, 1); r.unshift(id); if (r.length > 8) r.length = 8; }
    FM.scene.selectedId = id;
    FM.scene.selectedIds = id ? [id] : [];
    FM.syncSelectionChrome();
    FM.inspector.refresh();
    FM.timeline.rebuild();
    if (FM.syncTopBar) FM.syncTopBar();
    if (FM.canvasEdit) FM.canvasEdit.update();
  };
  FM.selectAll = function () {
    const pool = FM.groupContext ? FM.groupDescendants(FM.groupContext) : FM.scene.layers;
    const ids = pool.filter(l => { const h = FM.heldAround(l); return !h || h === l; }).map(l => l.id);
    FM.scene.selectedIds = ids;
    FM.scene.selectedId = ids.length ? ids[0] : null;
    FM.refreshAll();
  };
  FM.toggleSelect = function (id, silent) {
    let ids = FM.selectionIds().slice();
    const kept = FM.heldAround(FM.layerById(FM.scene, id)); if (kept) id = kept.id;
    if (ids.includes(id)) { ids = ids.filter(x => x !== id); FM.scene.selectedId = ids.length ? ids[ids.length - 1] : null; }
    else { ids.push(id); FM.scene.selectedId = id; }
    FM.scene.selectedIds = ids;
    if (silent) return;
    FM.refreshAll();
  };
  FM.selectMore = function (id) {
    if (FM.selectionIds().indexOf(id) < 0) FM.selectLayer(id);
    FM.selectMode = true; FM.syncSelectionChrome(); FM.refreshAll();
  };
  function exitDeadGroupContext() {
    if (!FM.groupContext) return;
    if (FM.scene.layers.some(l => l.id === FM.groupContext)) return;
    if (FM.exitGroup) FM.exitGroup(true); else FM.groupContext = null;
  }
  function rehomeOrphans(gone) {
    const t = FM.time;
    const covers = l => t >= (l.start || 0) - 1e-9 && t <= (l.start || 0) + (l.duration || 0) + 1e-9;
    const lift = pid => {
      const seen = new Set();
      while (pid && gone.has(pid) && !seen.has(pid)) { seen.add(pid); const pl = FM.layerById(FM.scene, pid); pid = pl ? pl.parent : null; }
      return (pid && FM.layerById(FM.scene, pid)) ? pid : null;
    };
    const todo = [];
    FM.scene.layers.forEach(l => {
      if (gone.has(l.id) || !l.parent || !gone.has(l.parent)) return;
      const p = FM.layerById(FM.scene, l.parent);
      const half = (p && p.splitOf) ? FM.scene.layers.find(s => s !== p && !gone.has(s.id) && s.splitOf === p.splitOf && covers(s)) : null;
      const to = half ? half.id : lift(l.parent);
      todo.push({ l: l, to: to, half: !!half, plan: planParentBake(l, to, t) });
    });
    const moved = [], unbaked = [];
    todo.forEach(o => {
      if (o.plan) { o.plan.apply(); if (o.plan.moving && !o.half) moved.push(o.l); }
      else if (o.l.transform) unbaked.push(o.l);
      o.l.parent = o.to;
    });
    const names = ls => '“' + (ls[0].name || 'Layer') + '”' + (ls.length > 1 ? ' and ' + (ls.length - 1) + ' more' : '');
    const notes = [];
    if (moved.length) notes.push(names(moved) + ' followed a layer that moves. Kept where ' + (moved.length > 1 ? 'they are' : 'it is') + ' now, without that motion');
    if (unbaked.length) notes.push(names(unbaked) + ' could not keep ' + (unbaked.length > 1 ? 'their' : 'its') + ' place. A keyframed path cannot be turned onto the layer above without changing it');
    return notes.join('. ');
  }
  FM.teardownLayerPlayback = function (id) {
    const m = FM.media.get(id);
    if (!m) return false;
    if (m.el) { try { m.el.pause(); m.el.muted = true; } catch (e) {} }
    if (m.frameCache) setTimeout(FM.makeFramesSoon, 0);
    FM.clearFrameCache(m);
    if (FM.clearClipStrip) FM.clearClipStrip(m);
    if (FM.audioFxLive) FM.audioFxLive.release(id);
    return true;
  };
  FM.restartAudioIfPlaying = function () {
    if (FM.playing && FM.audioPlay) { FM.audioPlay.stop(); FM.audioPlay.start(); return true; }
    return false;
  };
  FM.fxSheetsOff = function (on) {
    let hit = false;
    [FM.fxBrowser, FM.audioFxBrowser].forEach(B => { try { if (B && B.isOpen() && on(B.layerId())) { B.close(); hit = true; } } catch (e) {} });
    return hit;
  };
  FM.cancelGesturesOn = function (layerId) {
    if (!layerId) return false;
    let hit = false;
    const stopIf = (tool, live, idOf, stop) => {
      if (!tool || !live()) return;
      let id = null;
      try { id = idOf(); } catch (e) { id = null; }
      if (id !== layerId) return;
      try { stop(); hit = true; } catch (e) {}
    };
    const T = FM;
    stopIf(T.textEdit, () => T.textEdit.isActive(), () => T.textEdit.layerId(), () => T.textEdit.stop());
    stopIf(T.maskTool, () => T.maskTool.isActive(), () => T.maskTool.layerId(), () => T.maskTool.stop());
    stopIf(T.pointEdit, () => T.pointEdit.isActive(), () => T.pointEdit.layerId(), () => T.pointEdit.stop());
    stopIf(T.cropTool, () => T.cropTool.isActive(), () => T.cropTool.layerId(), () => T.cropTool.stop());
    stopIf(T.fillDrag, () => T.fillDrag.isActive(), () => T.fillDrag.layerId(), () => T.fillDrag.stop());
    stopIf(T.motionPath, () => T.motionPath.isActive(), () => T.motionPath.layerId(), () => T.motionPath.stop());
    stopIf(T.touchupTool, () => T.touchupTool.isOpen(), () => T.touchupTool.layerId(), () => T.touchupTool.close());
    stopIf(T.tracker, () => T.tracker.isPicking(), () => T.tracker.layerId(), () => T.tracker.cancel());
    stopIf(T.drawTools, () => !!(T.drawTool && T.drawTool.active), () => T.drawTools.layerId(), () => T.drawTools.stop());
    stopIf(T.graphEditor, () => T.graphEditor.isActive(), () => T.graphEditor.layerId(), () => T.graphEditor.stop());
    if (FM.fxSheetsOff(id => id === layerId)) hit = true;
    const same = id => id === layerId;
    if (FM.canvasEdit && FM.canvasEdit.cancelDrag && FM.canvasEdit.cancelDrag(same)) hit = true;
    if (FM.shapeDots && FM.shapeDots.cancel(same)) hit = true;
    if (FM.simpleMarks && FM.simpleMarks.cancel(same)) hit = true;
    if (FM.timeline && FM.timeline.abortGestures && FM.timeline.abortGestures(same)) hit = true;
    if (FM.simpleTimeline && FM.simpleTimeline.abortGestures && FM.simpleTimeline.abortGestures(same)) hit = true;
    if (FM.scene && FM.scene.selectedId === layerId && !FM.layerById(FM.scene, layerId)) {
      FM.scene.selectedId = null;
      FM.scene.selectedIds = (FM.scene.selectedIds || []).filter(sid => FM.layerById(FM.scene, sid));
    }
    return hit;
  };

  FM.deleteSelected = function () {
    const sel = FM.selectionIds(); if (!sel.length) return;
    if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive()) FM.cropTool.stop();
    if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive()) FM.pointEdit.stop();
    if (FM.fillDrag && FM.fillDrag.isActive && FM.fillDrag.isActive()) FM.fillDrag.stop();
    if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive()) FM.textEdit.stop();
    if (FM.touchupTool && FM.touchupTool.isOpen && FM.touchupTool.isOpen()) FM.touchupTool.close();
    if (FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking()) FM.tracker.cancel();
    [FM.maskTool, FM.motionPath, FM.graphEditor].forEach(T => { if (T && T.isActive && T.isActive() && T.layerId && sel.indexOf(T.layerId()) >= 0) T.stop(); });
    FM.fxSheetsOff(id => sel.indexOf(id) >= 0);
    const set = new Set(sel);
    sel.forEach(id => { const l = FM.layerById(FM.scene, id); if (l && l.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(m => set.add(m.id)); });
    set.forEach(id => FM.teardownLayerPlayback(id));
    const rehomed = rehomeOrphans(set);
    FM.scene.layers = FM.scene.layers.filter(l => !set.has(l.id));
    exitDeadGroupContext();
    FM.scene.selectedId = null;
    FM.scene.selectedIds = [];
    FM.restartAudioIfPlaying();
    FM.refreshAll();
    if (FM.history) FM.history.commit();
    if (rehomed && FM.toast) FM.toast('Deleted. ' + rehomed, 5000);
  };

  FM.deleteLayer = function (id, _nested) {
    if (FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking()) FM.tracker.cancel();
    if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive()) FM.pointEdit.stop();
    if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive()) FM.cropTool.stop();
    if (FM.fillDrag && FM.fillDrag.isActive && FM.fillDrag.isActive()) FM.fillDrag.stop();
    if (FM.graphEditor && FM.graphEditor.isActive && FM.graphEditor.isActive() && FM.graphEditor.layerId() === id) FM.graphEditor.stop();
    if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive() && FM.textEdit.layerId() === id) FM.textEdit.stop();
    FM.fxSheetsOff(was => was === id);
    if (FM.groupContext === id && FM.exitGroup) FM.exitGroup(true);
    const target = FM.scene.layers.find(l => l.id === id);
    let rehomed = '';
    if (!_nested) {
      const gone = new Set([id]);
      if (target && target.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(d => gone.add(d.id));
      rehomed = rehomeOrphans(gone);
    }
    const seen = _nested || new Set();
    seen.add(id);
    if (target && (target.type === 'group' || _nested)) {
      FM.scene.layers.filter(l => l.parent === id && !seen.has(l.id)).forEach(child => FM.deleteLayer(child.id, seen));
    }
    FM.teardownLayerPlayback(id);
    FM.scene.layers = FM.scene.layers.filter(l => l.id !== id);
    if (_nested) return;
    FM.restartAudioIfPlaying();
    if (!FM.layerById(FM.scene, FM.scene.selectedId)) FM.scene.selectedId = null;
    FM.scene.selectedIds = (FM.scene.selectedIds || []).filter(sid => FM.layerById(FM.scene, sid));
    if (!FM.scene.selectedIds.length && FM.scene.selectedId) FM.scene.selectedIds = [FM.scene.selectedId];
    FM.refreshAll();
    if (FM.history) FM.history.commit();
    if (rehomed && FM.toast) FM.toast('Deleted. ' + rehomed, 5000);
  };
  FM.addEmptyGroup = function () {
    const P = FM.scene.project;
    const g = FM.makeLayer('group', { name: 'Group', x: 0, y: 0, start: 0, duration: P.duration || 5 });
    g.collapsed = true;
    if (FM.textEdit && FM.textEdit.syncToSelection) FM.textEdit.syncToSelection(g.id);
    FM.insertLayer(g);
    FM.selectLayer(g.id);
    if (FM.toast) FM.toast('New group', 1600);
    if (FM.history) FM.history.commit();
    return g;
  };
  function frameAt(pid, t, kid) {
    if (!FM._layerCTM) return null;
    return FM._layerCTM({ id: '__frame_probe', lateAs: kid.id, parent: pid || null, parentFx: kid.parentFx, _calm: true, transform: { x: 0, y: 0, rotation: 0, scale: 1 } }, t, FM.scene);
  }
  function chainTurn(pid, t, kid) {
    let deg = 0; const seen = new Set(), turns = [];
    while (pid && !seen.has(pid)) {
      seen.add(pid);
      let pl = FM.clipAt(FM.scene, pid, t); if (!pl) break;
      if (pl.type === 'null' && FM.lead && (pl.late || pl.held)) { const d = FM.lead.late(pl, kid, FM.scene); if (d) { t -= d; if (pl.splitOf) pl = FM.clipAt(FM.scene, pid, t) || pl; } pl = FM.lead.seen(pl); }
      const v = FM.evalProp((pl.transform || {}).rotation, t);
      const r = ((FM.behaviorValue ? FM.behaviorValue(pl, 'rotation', v, t) : v) || 0) + (kid.parentFx === false || !FM.linkTurn ? 0 : FM.linkTurn(pl, t));
      deg += r; kid = pl;
      turns.push({ r: r, keep: pl.parent ? linkKeeps(pl) : 1 });
      pid = pl.parent;
    }
    if (turns.every(o => o.keep === 1)) return deg;
    let net = 0;
    for (let i = turns.length - 1; i >= 0; i--) net = net * turns[i].keep + turns[i].r;
    return net;
  }
  function linkKeeps(pl) {
    const mode = pl.parentMode || 'normal';
    if (mode === 'normal') return 1;
    if (mode !== 'weighted') return 0;
    const w = pl.parentWeight != null ? pl.parentWeight : 0.5;
    return w < 0 ? 0 : w > 1 ? 1 : w;
  }
  function chainMoves(fromId, toId, kid) {
    const moving = pl => ['x', 'y', 'rotation', 'scale', 'scaleX', 'scaleY', 'skewX', 'skewY', 'z'].some(k => FM.isAnimated((pl.transform || {})[k]))
      || !!pl.splitOf || (Array.isArray(pl.behaviors) && pl.behaviors.some(b => b && b.enabled !== false && ['x', 'y', 'rotation', 'scale'].indexOf(b.prop) >= 0));
    const walk = (pid, stop) => {
      const seen = new Set(); let on = kid;
      while (pid && pid !== stop && !seen.has(pid)) {
        seen.add(pid);
        const pl = FM.layerById(FM.scene, pid); if (!pl) break;
        if (moving(pl) || (on.parentFx !== false && FM.movesByFx && FM.movesByFx(pl))) return { moves: true, reached: false };
        on = pl;
        pid = pl.parent;
      }
      return { moves: false, reached: pid === stop };
    };
    const up = walk(fromId, toId || null);
    return up.moves || (!up.reached && !!toId && walk(toId, null).moves);
  }
  function sameKeying(p, q) {
    if (p.kf.length !== q.kf.length || (p.loopMode || 'none') !== (q.loopMode || 'none')) return false;
    return p.kf.every((a, i) => {
      const b = q.kf[i];
      return Math.abs(a.t - b.t) < 1e-9 && (a.e || '') === (b.e || '')
        && JSON.stringify(a.bez || null) === JSON.stringify(b.bez || null) && JSON.stringify(a.ez || null) === JSON.stringify(b.ez || null)
        && (a.to == null) === (b.to == null) && (a.ti == null) === (b.ti == null);
    });
  }
  function planParentBake(l, toId, t) {
    const tr = l && l.transform;
    if (!tr) return null;
    const Mo = frameAt(l.parent, t, l), Mn = frameAt(toId, t, l);
    if (!Mo || !Mn) return null;
    const R = Mn.inverse().multiply(Mo);
    const s = Math.hypot(R.a, R.b);
    if (!(s > 0) || !isFinite(s) || ![R.c, R.d, R.e, R.f].every(isFinite)) return null;
    const turned = Math.abs(R.b) > 1e-9 * s || R.a < 0;
    const anim = FM.isAnimated, ax = anim(tr.x), ay = anim(tr.y);
    const x0 = ax ? 0 : (FM.evalProp(tr.x, t) || 0), y0 = ay ? 0 : (FM.evalProp(tr.y, t) || 0);
    const rekey = (src, val, tan) => {
      const out = JSON.parse(JSON.stringify(src));
      out.kf.forEach((k, i) => {
        k.v = val(i);
        if (k.to != null) k.to = tan(i, 'to');
        if (k.ti != null) k.ti = tan(i, 'ti');
      });
      return out;
    };
    const num = v => (typeof v === 'number' && isFinite(v)) ? v : 0;
    let nx, ny;
    if (!ax && !ay) { nx = R.e + R.a * x0 + R.c * y0; ny = R.f + R.b * x0 + R.d * y0; }
    else if (!turned) {
      nx = ax ? rekey(tr.x, i => R.e + R.a * num(tr.x.kf[i].v), (i, k) => R.a * num(tr.x.kf[i][k])) : R.e + R.a * x0;
      ny = ay ? rekey(tr.y, i => R.f + R.d * num(tr.y.kf[i].v), (i, k) => R.d * num(tr.y.kf[i][k])) : R.f + R.d * y0;
    } else if (ax && !ay) {
      nx = rekey(tr.x, i => R.e + R.a * num(tr.x.kf[i].v) + R.c * y0, (i, k) => R.a * num(tr.x.kf[i][k]));
      ny = rekey(tr.x, i => R.f + R.b * num(tr.x.kf[i].v) + R.d * y0, (i, k) => R.b * num(tr.x.kf[i][k]));
    } else if (!ax && ay) {
      nx = rekey(tr.y, i => R.e + R.a * x0 + R.c * num(tr.y.kf[i].v), (i, k) => R.c * num(tr.y.kf[i][k]));
      ny = rekey(tr.y, i => R.f + R.b * x0 + R.d * num(tr.y.kf[i].v), (i, k) => R.d * num(tr.y.kf[i][k]));
    } else if (sameKeying(tr.x, tr.y)) {
      const X = tr.x.kf, Y = tr.y.kf;
      nx = rekey(tr.x, i => R.e + R.a * num(X[i].v) + R.c * num(Y[i].v), (i, k) => R.a * num(X[i][k]) + R.c * num(Y[i][k]));
      ny = rekey(tr.x, i => R.f + R.b * num(X[i].v) + R.d * num(Y[i].v), (i, k) => R.b * num(X[i][k]) + R.d * num(Y[i][k]));
    } else return null;
    const mode = l.parentMode || 'normal';
    const w = mode === 'locked' ? 0 : mode === 'weighted' ? Math.max(0, Math.min(1, l.parentWeight != null ? +l.parentWeight || 0 : 0.5)) : 1;
    const turn = (chainTurn(l.parent, t, l) - chainTurn(toId, t, l)) * w;
    return {
      moving: chainMoves(l.parent, toId, l),
      apply() {
        tr.x = nx; tr.y = ny;
        if (turn) {
          if (anim(tr.rotation)) tr.rotation.kf.forEach(k => { k.v = num(k.v) + turn; });
          else tr.rotation = num(FM.evalProp(tr.rotation, t)) + turn;
        }
        if (Math.abs(s - 1) > 1e-12 && tr.scale != null) {
          if (anim(tr.scale)) tr.scale.kf.forEach(k => { k.v = num(k.v) * s; if (k.to != null) k.to = num(k.to) * s; if (k.ti != null) k.ti = num(k.ti) * s; });
          else tr.scale = num(FM.evalProp(tr.scale, t)) * s;
        }
      },
    };
  }
  FM._planParentBake = planParentBake;
  function relinkParent(layer, toId) {
    toId = toId || null;
    const from = layer.parent || null;
    if (from === toId) return '';
    if (FM.settleGroupPivotsAbove) { FM.settleGroupPivotsAbove(from); FM.settleGroupPivotsAbove(toId); }
    const plan = planParentBake(layer, toId, FM.time);
    if (plan) plan.apply();
    layer.parent = toId;
    if (toId && !layer.parentMode) layer.parentMode = 'normal';
    return (plan || !layer.transform) ? '' : '“' + (layer.name || 'Layer') + '” could not keep its place. A keyframed path cannot be turned into its new parent without changing it';
  }
  FM.relinkParent = relinkParent;
  FM.groupSelection = function (opts) {
    opts = opts || {};
    const ids = FM.selectionIds();
    const ancestors = new Set();
    for (let a = FM.groupContext, hops = 0; a && hops < 64; hops++) {
      ancestors.add(a);
      const up = FM.scene.layers.find(l => l.id === a);
      a = up && up.parent;
    }
    let members = FM.scene.layers.filter(l => ids.includes(l.id) && l.type !== 'camera' && !ancestors.has(l.id));
    const frameId = FM.groupContext || null;
    const plans = new Map(), leftOut = [];
    for (;;) {
      const inSet = new Set(members.map(l => l.id)), out = [];
      plans.clear();
      members.forEach(l => {
        if (l.parent && inSet.has(l.parent)) return;
        if ((l.parent || null) === frameId) return;
        const plan = planParentBake(l, frameId, FM.time);
        if (plan) plans.set(l.id, plan); else out.push(l);
      });
      if (!out.length) break;
      members = members.filter(l => out.indexOf(l) < 0);
      out.forEach(l => leftOut.push(l));
    }
    const nameList = ls => '“' + (ls[0].name || 'Layer') + '”' + (ls.length > 1 ? ' and ' + (ls.length - 1) + ' more' : '');
    const leftMsg = leftOut.length ? nameList(leftOut) + ' stayed outside: ' + (leftOut.length > 1 ? 'their' : 'its') + ' keyframed path follows another layer and cannot be turned into the group without changing it' : '';
    if (members.length < 2) { if (leftMsg && FM.toast) FM.toast(leftMsg, 5000); return; }
    const start = Math.min.apply(null, members.map(l => l.start));
    const end = Math.max.apply(null, members.map(l => l.start + l.duration));
    const g = FM.makeLayer('group', { name: opts.mask ? 'Mask Group' : 'Group', x: 0, y: 0, start: start, duration: end - start });
    g.collapsed = true;
    if (opts.mask) g.maskGroup = true;
    if (FM.groupContext) g.parent = FM.groupContext;
    const memberIds = new Set(members.map(l => l.id));
    const movingIds = new Set();
    FM.scene.layers.forEach(l => {
      if (memberIds.has(l.id)) { movingIds.add(l.id); return; }
      for (let i = 0; i < members.length; i++) {
        if (members[i].type === 'group' && FM.isAncestor(FM.scene, members[i].id, l.id)) { movingIds.add(l.id); return; }
      }
    });
    const moving = FM.scene.layers.filter(l => movingIds.has(l.id));
    members.forEach(l => {
      if (l.parent && memberIds.has(l.parent)) return;
      const plan = plans.get(l.id);
      if (plan) plan.apply();
      l.parent = g.id;
    });
    const topIdx = FM.scene.layers.findIndex(l => movingIds.has(l.id));
    FM.scene.layers = FM.scene.layers.filter(l => !movingIds.has(l.id));
    FM.scene.layers.splice(Math.max(0, Math.min(topIdx, FM.scene.layers.length)), 0, g);
    Array.prototype.splice.apply(FM.scene.layers, [FM.scene.layers.indexOf(g) + 1, 0].concat(moving));
    { const held = FM.groupHolds(g.id), from = Math.min.apply(null, held.map(l => l.start || 0)), to = Math.max.apply(null, held.map(l => (l.start || 0) + (l.duration || 0))); if (held.length && to > from) { g.start = from; g.duration = to - from; } }
    FM.selectMode = false;
    FM.selectLayer(g.id);
    const followed = members.filter(l => plans.has(l.id) && plans.get(l.id).moving);
    const notes = [];
    if (followed.length) notes.push(nameList(followed) + ' followed a layer that moves. Kept where ' + (followed.length > 1 ? 'they are' : 'it is') + ' now, without that motion');
    if (leftMsg) notes.push(leftMsg);
    if (FM.toast) FM.toast((opts.mask ? 'Masking group: its top layer clips the rest' : 'Grouped ' + members.length + ' layers') + (notes.length ? '. ' + notes.join('. ') : ''), notes.length ? 5000 : undefined);
    if (FM.history) FM.history.commit();
  };
  const keysMove = v => !!(FM.isAnimated && FM.isAnimated(v)) && v.kf.some(k => k.v !== v.kf[0].v || k.to || k.ti);
  function bakeGroupTransform(g) {
    const gt = g.transform || {};
    const anim = ['x', 'y', 'rotation', 'scale', 'z'].some(k => keysMove(gt[k]));
    const gx = FM.evalProp(gt.x, 0) || 0, gy = FM.evalProp(gt.y, 0) || 0;
    const grot = FM.evalProp(gt.rotation, 0) || 0, gsc = FM.evalProp(gt.scale, 0);
    const sc = (typeof gsc === 'number' && isFinite(gsc) && gsc !== 0) ? gsc : 1;
    const gz = gt.z != null ? (FM.evalProp(gt.z, 0) || 0) : 0;
    const linked = !!g.parent && (g.parentMode || 'normal') !== 'normal';
    const identity = !gx && !gy && !grot && sc === 1 && !gz && !linked;
    if (anim) return { baked: 0, skipped: -1 };
    if (identity) return { baked: 0, skipped: 0 };
    const to = g.parent || null;
    if (FM.settleGroupPivotsAbove) { FM.settleGroupPivotsAbove(g.id); }
    const plans = [], unbaked = [];
    FM.scene.layers.forEach(l => {
      if (l.parent !== g.id || !l.transform) return;
      const plan = planParentBake(l, to, FM.time);
      if (plan) plans.push(plan); else unbaked.push(l);
    });
    plans.forEach(p => p.apply());
    return { baked: plans.length, skipped: 0, unbaked: unbaked };
  }
  function bakeGroupLook(g) {
    const gt = g.transform || {};
    const animOp = keysMove(gt.opacity);
    let gop = 1;
    if (!animOp) { const v = FM.evalProp(gt.opacity, 0); gop = (typeof v === 'number' && isFinite(v)) ? v : 1; }
    const hidden = g.visible === false;
    const lost = [];
    if (animOp) lost.push('its fading');
    if (Array.isArray(g.effects) && g.effects.some(e => e && e.enabled !== false)) lost.push('its effects');
    if (g.blendMode && g.blendMode !== 'normal') lost.push('its blend mode');
    FM.groupHolds(g.id).forEach(l => {
      if (hidden) l.visible = false;
      const t = l.transform; if (!t) return;
      if (gop !== 1 && FM.isAnimated && FM.isAnimated(t.opacity)) t.opacity.kf.forEach(k => { if (typeof k.v === 'number') k.v *= gop; });
      if (gop !== 1 && !(FM.isAnimated && FM.isAnimated(t.opacity))) {
        const lo = FM.evalProp(t.opacity, 0);
        t.opacity = ((typeof lo === 'number' && isFinite(lo)) ? lo : 1) * gop;
      }
    });
    return lost;
  }
  function dropUnfoldable(g) {
    const gt = g.transform || {}, lost = [];
    const off = (k, d) => gt[k] != null && (!!(FM.isAnimated && FM.isAnimated(gt[k])) || FM.evalProp(gt[k], 0) !== d);
    if (g.flipH || g.flipV) { lost.push('its flip'); g.flipH = false; g.flipV = false; }
    if (off('scaleX', 1) || off('scaleY', 1)) { lost.push('its stretch'); gt.scaleX = 1; gt.scaleY = 1; }
    if (off('skewX', 0) || off('skewY', 0)) { lost.push('its skew'); gt.skewX = 0; gt.skewY = 0; }
    if (off('rotationX', 0) || off('rotationY', 0)) lost.push('its tilt');
    return lost;
  }

  FM.ungroup = function (id) {
    const g = FM.scene.layers.find(l => l.id === id);
    if (!g || g.type !== 'group' || FM.lockedNo(FM.heldAround(g))) return;
    const kept = FM.lockedInside(g);
    if (kept) { if (FM.toast) FM.toast('A layer in this group is locked: unlock ' + (kept.name || 'it') + ' first', 2200); return; }
    if (FM.groupContext === id) FM.exitGroup(true);
    const dropped = dropUnfoldable(g);
    const bake = bakeGroupTransform(g);
    const lost = dropped.concat(bakeGroupLook(g));
    const animMsg = 'This group’s position is animated. Ungrouping cannot carry that onto the layers, so they go back to their own positions';
    const lostMsg = lost.length ? 'Ungrouped, but ' + lost.join(' and ') + ' belonged to the group itself and cannot be carried onto the layers individually' : '';
    const ub = bake.unbaked || [];
    const ubMsg = ub.length ? '“' + (ub[0].name || 'Layer') + '”' + (ub.length > 1 ? ' and ' + (ub.length - 1) + ' more' : '') + ' could not keep ' + (ub.length > 1 ? 'their' : 'its') + ' place. A keyframed path cannot be turned out of the group without changing it' : '';
    const msgs = [bake.skipped === -1 ? animMsg : '', lostMsg, ubMsg].filter(Boolean);
    if (FM.toast && msgs.length) FM.toast(msgs.join('. '), msgs.length > 1 ? 7000 : 6000);
    FM.scene.layers.forEach(l => { if (l.parent === id) l.parent = g.parent || null; });
    FM.scene.layers = FM.scene.layers.filter(l => l !== g);
    FM.selectLayer(null);
    FM.refreshAll();
    if (FM.history) FM.history.commit();
  };
  FM.groupContext = null;
  function updateGroupCrumb() {
    document.body.classList.toggle('group-editing', !!FM.groupContext);
    const say = FM.groupContext ? 'Leave group' : 'Back to projects';
    const bb = document.getElementById('btn-back');
    if (bb) { bb.title = say; bb.setAttribute('aria-label', say); }
    const cb = document.getElementById('btn-back-corner');
    if (cb) cb.setAttribute('aria-label', say);
  }
  FM.groupCrumb = updateGroupCrumb;
  FM.enterGroup = function (id) {
    const g = FM.scene.layers.find(l => l.id === id && l.type === 'group');
    if (!g || FM.lockedNo(FM.heldAround(g))) return;
    FM.selectMode = false;
    FM.groupContext = id;
    FM.selectLayer(null);
    updateGroupCrumb();
    FM.refreshAll();
  };
  FM.exitGroup = function (silent) {
    const id = FM.groupContext, up = l => (l && l.parent ? FM.layerById(FM.scene, l.parent) : null);
    let o = silent ? null : up(id && FM.layerById(FM.scene, id));
    for (let hops = 0; o && o.type !== 'group'; o = up(o)) if (++hops > 64) { o = null; break; }
    FM.groupContext = o ? o.id : null;
    updateGroupCrumb();
    if (!silent && id && FM.scene.layers.some(l => l.id === id)) FM.selectLayer(id);
    else FM.refreshAll();
  };
  FM.groupDescendants = function (id) {
    const out = [], seen = new Set(), on = new Map(), all = !FM.fullEditor || FM.fullEditor();
    FM.scene.layers.forEach(l => { if (l.parent) { if (on.has(l.parent)) on.get(l.parent).push(l); else on.set(l.parent, [l]); } });
    const walk = gid => {
      if (seen.has(gid)) return;
      seen.add(gid);
      (on.get(gid) || []).forEach(l => { if (seen.has(l.id)) return; out.push(l); if (all || l.type === 'group') walk(l.id); });
    };
    walk(id);
    return out;
  };
  FM.groupHolds = function (id) {
    const layers = FM.scene.layers, byId = new Map(layers.map(l => [l.id, l])); if (FM.fullEditor && !FM.fullEditor()) return layers.filter(l => l.parent === id);
    return layers.filter(l => {
      let p = l, n = 0;
      while (p && p.parent !== id && n++ < 64) { p = p.parent ? byId.get(p.parent) : null; if (p && p.type === 'group') return false; }
      return !!p && p.parent === id && l.id !== id;
    });
  };
  FM.frameExportTime = function (t) {
    const P = FM.scene.project, fps = P.fps || 30;
    if (!(t >= P.duration)) {
      const r = restingFrame(t), e = t + 1e-4;
      return r < t || !(FM._endInstantTime && FM._endInstantTime(FM.scene, e) < e) ? r : restingFrame(e);
    }
    return Math.max(0, P.duration - 1 / fps);
  };
  FM.snapshotPNG = function (opts) {
    if (exportTurnedOff()) return sayExportTurnedOff();
    const back = (FM.exporter && FM.exporter.mediaBack) ? FM.exporter.mediaBack(FM.scene, s => { if (FM.toast) FM.toast(s, 2500); }) : null;
    return snapshotNow(opts, back);
  };
  let stillRun = null;
  function snapshotNow(opts, wait) {
    const o = opts || {};
    const pid = stillProject(), t = FM.frameExportTime((typeof o.at === 'number' && isFinite(o.at)) ? o.at : FM.time);
    const before = (stillRun && wait) ? Promise.all([stillRun.then(null, () => {}), wait]) : (stillRun || wait);
    if (before) return stillTrack(before.then(() => stillGo(o, pid, t), () => stillGo(o, pid, t)));
    const r = stillGo(o, pid, t);
    return (r && typeof r.then === 'function') ? stillTrack(r) : r;
  }
  function stillProject() { return (FM.projects && typeof FM.projects.currentId === 'function') ? FM.projects.currentId() : null; }
  function stillGone() { if (FM.toast) FM.toast('The frame was not saved: another project was opened while it waited', 3500); }
  function stillTrack(p) {
    stillRun = p;
    const done = () => { if (stillRun === p) stillRun = null; };
    p.then(done, done);
    return p;
  }
  function stillGo(o, pid, t) {
    if (stillProject() !== pid) return stillGone();
    const X = FM.exporter || {};
    let gifIds = null, clips = [];
    const what = () => {
      gifIds = typeof X.stillGifCopies === 'function' ? stillGifLayers(t, o.soloId) : null;
      clips = typeof X.stillClipFrames === 'function' ? stillClipLayers(t, o.soloId) : [];
    };
    what();
    if (!gifIds && !clips.length) return drawStill(o, t, null, null);
    return (async function () {
      let prep = null, taken = null;
      const letGo = () => { if (prep) FM.exporter.closeGifCopies(prep.copies); if (taken) taken.close(); prep = taken = null; };
      const asItIs = () => JSON.stringify(FM.scene.layers.filter(l => l && (l.type === 'image' || l.type === 'video')), FM.jsonReplacer);
      try {
        for (let more = true; ; more = false) {
          const was = asItIs();
          if (gifIds) prep = await FM.exporter.stillGifCopies(FM.scene, l => gifIds.has(l.id), s => { if (FM.toast) FM.toast(s, 2500); }, t);
          if (clips.length) {
            const say = setTimeout(() => { if (FM.toast) FM.toast('Taking the frame at full size…', 2500); }, 600);
            try { taken = await FM.exporter.stillClipFrames(FM.scene, clips, t); } finally { clearTimeout(say); }
          }
          if (stillProject() !== pid) return stillGone();
          if (!more || asItIs() === was) break;
          letGo(); what();
        }
        if (prep) FM.exporter.stillGifMoved(FM.scene, prep.copies, t).forEach(c => c.recs.forEach(r => { if (r.anim) prep.thinned.push({ name: (r.file && r.file.name) || 'GIF', gif: true, w: r.anim.width, h: r.anim.height }); }));
        drawStill(o, t, prep, taken);
      } finally { letGo(); }
    })();
  }
  function stillSees(t) {
    const seen = FM.seenLayers(FM.scene);
    return l => { const s = l && seen.get(l); return !!s && s.at.some(w => t >= w.from && t < w.to); };
  }
  function stillGifLayers(t, soloId) {
    const soloTarget = soloId ? FM.layerById(FM.scene, soloId) : null;
    const soloRestore = soloTarget ? exportSoloPrep(soloTarget) : null;
    try {
      const sees = stillSees(t);
      const ids = new Set();
      let small = false;
      FM.scene.layers.forEach(l => {
        if (!sees(l)) return;
        const q = FM.drawnLayer(FM.scene, l, t);
        if (!(q.start <= t && t < q.start + q.duration)) return;
        const m = FM.media.get(l.id);
        if (!m || m._released || !m.anim || !m.anim.frames || m.anim.frames.length < 2) return;
        ids.add(l.id);
        if ((m.width > 0 && m.anim.width < m.width) || (m.height > 0 && m.anim.height < m.height)) small = true;
      });
      return small ? ids : null;
    } finally { exportSoloRestore(soloRestore); }
  }
  function stillClipLayers(t, soloId) {
    const soloTarget = soloId ? FM.layerById(FM.scene, soloId) : null;
    const soloRestore = soloTarget ? exportSoloPrep(soloTarget) : null;
    try {
      const sees = stillSees(t), fps = FM.scene.project.fps || 30;
      return FM.scene.layers.filter(l => {
        if (!l || l.type !== 'video' || !sees(l)) return false;
        const q = FM.drawnLayer(FM.scene, l, t);
        if (!(q.start <= t && t < q.start + q.duration)) return false;
        if (!l.reversed && !(l.frameBlend && (FM.speedAt ? FM.speedAt(q, t) : (l.speed || 1)) < 1)) return false;
        const m = FM.media.get(l.id), fc = m && m.frameCache;
        return !!(m && m.kind === 'video' && m.el && !m._released) && !(fc && fc.count && !fc.scaled && fc.fps === fps && FM.frameCacheHas(fc, FM.layerLocalTime(q, t)));
      });
    } finally { exportSoloRestore(soloRestore); }
  }
  function drawStill(o, t, prep, taken) {
    const P = FM.scene.project;
    let sc = (typeof o.scale === 'number' && isFinite(o.scale) && o.scale > 0) ? o.scale : 1;
    const MAXPX = 64e6;
    if (P.width * P.height * sc * sc > MAXPX) sc = Math.sqrt(MAXPX / (P.width * P.height));
    const full = document.createElement('canvas'); full.width = P.width; full.height = P.height;
    const soloTarget = o.soloId ? FM.layerById(FM.scene, o.soloId) : null;
    const soloRestore = soloTarget ? exportSoloPrep(soloTarget) : null;
    const isoWas = FM.isolate; FM.isolate = null;
    const cropHeld = FM.scene.layers.filter(l => l && l._cropEditing);
    cropHeld.forEach(l => { l._cropEditing = false; });
    const pvWas = FM._fxPreview, cmpWas = FM._fxCompare;
    FM._fxPreview = null; FM._fxCompare = null;
    const stillCopies = (prep && prep.copies) || [];
    const animWas = [];
    try {
      stillCopies.forEach(c => { if (c.anim.kept) c.anim.rest = (c.recs.find(r => r && !r._released && r.anim && !r.anim.gone) || {}).anim || null; });
      stillCopies.forEach(c => c.recs.forEach(r => {
        if (!r || r._released || !r.anim) return;
        animWas.push({ r: r, had: Object.prototype.hasOwnProperty.call(r, '_exportAnim'), a: r._exportAnim });
        r._exportAnim = c.anim;
      }));
      if (taken) taken.recs.forEach((sc, r) => { r._stillCache = sc; });
      if (stillCopies.length || taken) FM._drawingStill = true;
      FM.renderScene(full.getContext('2d'), FM.scene, t);
    }
    finally {
      FM._drawingStill = false;
      if (taken) taken.recs.forEach((sc, r) => { delete r._stillCache; });
      for (let i = animWas.length - 1; i >= 0; i--) { const w = animWas[i]; if (w.had) w.r._exportAnim = w.a; else delete w.r._exportAnim; }
      FM.isolate = isoWas; cropHeld.forEach(l => { l._cropEditing = true; });
      FM._fxPreview = pvWas; FM._fxCompare = cmpWas;
      exportSoloRestore(soloRestore);
    }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(P.width * sc));
    c.height = Math.max(1, Math.round(P.height * sc));
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(full, 0, 0, c.width, c.height);
    const base = FM.storage._safeFileName(P.name, 'frame');
    c.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = base + '-' + t.toFixed(2) + 's.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const lost = memoryLossWords(prep && prep.thinned);
      if (lost) sayStillLoss(lost);
    }, 'image/png');
  }
  function sayStillLoss(lost, waited) {
    const up = id => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
    if (['export-dialog', 'export-overlay', 'export-ready'].some(up) || (waited && up('toast'))) { setTimeout(() => sayStillLoss(lost, true), 400); return; }
    if (FM.toast) FM.toast((waited ? 'The frame you saved' : 'Frame saved') + lost, 8000);
  }
  FM.fitToContent = function () {
    if (!FM.scene.layers.length) return;
    const end = Math.max(0.5, ...FM.scene.layers.map(l => l.start + l.duration));
    FM.scene.project.duration = Math.round(end * 1000) / 1000;
    if (FM.time > FM.scene.project.duration) FM.setTime(FM.scene.project.duration);
    refreshAll();
    if (FM.history) FM.history.commit();
  };
  FM.maybeClearCache = function (layer) {
    const m = FM.media.get(layer.id);
    if (!m || FM.playsFromFrames(layer)) return;
    if (m.frameCache && m.frameCache.scaled && !m.frameCache.account) return;
    if (m.frameCache) FM.makeFramesSoon();
    FM.clearFrameCache(m);
  };
  function carryStoredFile(from, to) {
    if (!from || !to) return to;
    if (typeof from.ref === 'string' && from.ref.indexOf('lib:') === 0) to.ref = from.ref;
    if (typeof from.fileKey === 'string' && from.fileKey) to.fileKey = from.fileKey;
    return to;
  }
  FM._carryStoredFile = carryStoredFile;
  async function reloadMediaTo(srcId, dstId) {
    const rec = FM.media.get(srcId);
    if (!rec || !rec.file || (rec.kind !== 'video' && rec.kind !== 'image')) return;
    let nrec = null;
    FM._importing = (FM._importing || 0) + 1; FM._mediaBusy = (FM._mediaBusy || 0) + 1;
    try { nrec = rec.kind === 'video' ? await FM.loadVideoFile(rec.file) : await FM.loadImageFile(rec.file); } catch (e) { nrec = null; } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1); }
    if (nrec && nrec !== rec) {
      carryStoredFile(rec, nrec);
      FM.media.set(dstId, nrec);
      if (nrec.kind === 'video') nrec.el.addEventListener('seeked', () => { if (FM._exporting || FM.playing) return; FM.requestRender(); });
    }
  }

  FM.reloadMediaTo = reloadMediaTo;
  FM.remapLayerRefs = function (layer, idMap) {
    if (!layer || !idMap) return;
    if (layer.parent && idMap[layer.parent]) layer.parent = idMap[layer.parent];
    if (Array.isArray(layer.behaviors)) layer.behaviors.forEach(bh => {
      if (!bh || !bh.params) return;
      ['targetId', 'sourceId'].forEach(k => { if (bh.params[k] && idMap[bh.params[k]]) bh.params[k] = idMap[bh.params[k]]; });
    });
    if (FM.eachRefFx) FM.eachRefFx(layer, fx => {
      FM.eachFxRef(fx, (k, v) => { if (idMap[v]) fx.params[k] = idMap[v]; });
    });
    if (layer.karaokeOf && idMap[layer.karaokeOf]) layer.karaokeOf = idMap[layer.karaokeOf];
    if (FM.film) FM.film.renamed(layer, id => idMap[id] || id);
  };
  FM.relinkSplitCopies = function (pairs) {
    const by = new Map();
    (pairs || []).forEach(p => {
      if (!p || !p.src || !p.src.splitOf || !p.copy) return;
      if (!by.has(p.src.splitOf)) by.set(p.src.splitOf, []);
      by.get(p.src.splitOf).push(p.copy);
    });
    by.forEach(cs => { if (cs.length > 1) cs.forEach(c => { c.splitOf = cs[0].id; }); });
  };

  FM.duplicateLayer = FM.jobWrapped('duplicateLayer', async function (id, inPlace, opts) {
    FM._lastDupMap = null;
    const src = FM.layerById(FM.scene, id);
    if (!src) return;
    if (src.type === 'camera' && !(FM.film && FM.fullEditor() && FM.selectionIds().length < 2)) { if (FM.toast) FM.toast('Scene already has a camera'); return; }
    const copy = FM.cloneLayer(src, !!inPlace);
    await reloadMediaTo(id, copy.id);
    let inserts = [copy];
    const dupMap = Object.create(null); dupMap[id] = copy.id;
    FM._lastDupMap = dupMap;
    const inner = new Set(src.type === 'group' && FM.groupDescendants ? FM.groupDescendants(id) : []);
    if (src.type === 'group' && FM.groupDescendants) {
      const idMap = dupMap, pairs = []; inserts = [];
      for (const d of FM.scene.layers.filter(l => l === src || inner.has(l))) {
        if (d === src) { inserts.push(copy); continue; }
        const dc = FM.cloneLayer(d, true);
        idMap[d.id] = dc.id;
        await reloadMediaTo(d.id, dc.id);
        inserts.push(dc);
        pairs.push({ src: d, copy: dc });
      }
      FM.relinkSplitCopies(pairs);
      inserts.forEach(l => {
        if (l.parent && idMap[l.parent]) l.parent = idMap[l.parent];
        if (Array.isArray(l.behaviors)) l.behaviors.forEach(bh => {
          if (!bh || !bh.params) return;
          ['targetId', 'sourceId'].forEach(k => { if (bh.params[k] && idMap[bh.params[k]]) bh.params[k] = idMap[bh.params[k]]; });
        });
        FM.eachRefFx(l, fx => {
          FM.eachFxRef(fx, (k, v) => { if (idMap[v]) fx.params[k] = idMap[v]; });
        });
        if (l.karaokeOf && idMap[l.karaokeOf]) l.karaokeOf = idMap[l.karaokeOf];
        if (FM.film) FM.film.renamed(l, id => idMap[id] || id);
      });
    }
    if (FM.layerById(FM.scene, id) !== src) {
      inserts.forEach(c => { if (FM.media.get(c.id)) FM.media.remove(c.id); });
      FM._lastDupMap = null;
      return;
    }
    if (FM.spine && FM.spine.onCopy) FM.spine.onCopy(inserts, 'duplicate');
    const twin = new Map([[id, copy]]), out = []; inner.forEach(d => { const c = inserts.find(l => l.id === dupMap[d.id]); if (c) twin.set(d.id, c); }); let run = [];
    const lay = () => { out.push(...run.map(l => twin.get(l.id)), ...run); run.forEach(l => twin.delete(l.id)); run = []; };
    FM.scene.layers.forEach(l => { if (twin.has(l.id)) run.push(l); else { lay(); out.push(l); } }); lay();
    out.splice(Math.max(0, out.indexOf(copy)), 0, ...twin.values());
    FM.scene.layers.splice(0, FM.scene.layers.length, ...out);
    FM.scene.selectedId = copy.id;
    FM.scene.selectedIds = [copy.id];
    FM.refreshAll();
    FM.seekVideosToTime();
    if (FM.history) FM.history.commit();
    if (FM.storage && FM.storage.save && !(opts && opts.noSave)) FM.storage.save();
    return copy.id;
  });
  FM.duplicateSelection = FM.jobWrapped('duplicateSelection', async function (inPlace) {
    const ids = FM.selectionIds ? FM.selectionIds() : (FM.scene.selectedId ? [FM.scene.selectedId] : []);
    if (!ids.length) return;
    if (ids.length === 1) { await FM.duplicateLayer(ids[0], inPlace); return; }
    const inside = {};
    ids.forEach(id => {
      const l = FM.layerById(FM.scene, id);
      if (l && l.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(d => { inside[d.id] = 1; });
    });
    const todo = ids.filter(id => !inside[id]);
    const made = [], batch = Object.create(null);
    const hist = FM.history;
    const steps = () => (hist && hist._steps) ? hist._steps() : null;
    const at = steps();
    const moved = () => { const s = steps(); return !!(at && s && (s.index !== at.index || s.len !== at.len)); };
    const mine = hist && hist.mute ? hist.mute() : 0;
    try {
      for (const id of todo) {
        if (moved()) break;
        const made1 = await FM.duplicateLayer(id, inPlace);
        if (!made1) continue;
        Object.assign(batch, FM._lastDupMap || {});
        made.push(made1);
      }
    } finally { if (hist && hist.unmute) hist.unmute(mine); }
    if (moved()) {
      Object.keys(batch).forEach(k => { const c = batch[k]; if (!FM.layerById(FM.scene, c) && FM.media.get(c)) FM.media.remove(c); });
      return;
    }
    const copyIds = new Set(Object.keys(batch).map(k => batch[k]));
    FM.scene.layers.forEach(l => { if (copyIds.has(l.id)) FM.remapLayerRefs(l, batch); });
    FM.relinkSplitCopies(Object.keys(batch).map(k => ({ src: FM.layerById(FM.scene, k), copy: FM.layerById(FM.scene, batch[k]) })));
    if (made.length) { FM.scene.selectedIds = made; FM.scene.selectedId = made[made.length - 1]; }
    FM.refreshAll();
    if (FM.history) FM.history.commit();
    if (FM.toast && made.length) FM.toast('Duplicated ' + made.length + (made.length === 1 ? ' layer' : ' layers'), 1600);
  });
  FM.clipboard = [];
  FM.copySelection = function (opts) {
    const ids = FM.selectionIds ? FM.selectionIds() : (FM.scene.selectedId ? [FM.scene.selectedId] : []);
    if (!ids.length) return 0;
    if (exportTurnedOff()) { sayExportTurnedOff(); return 0; }
    const want = new Set(ids), inside = new Set();
    ids.forEach(id => {
      const l = FM.layerById(FM.scene, id);
      if (l && l.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(d => { if (!want.has(d.id)) { want.add(d.id); inside.add(d.id); } });
    });
    const ordered = FM.scene.layers.filter(l => want.has(l.id));
    FM.clipboard = ordered.map(layer => {
      const rec = FM.media.get(layer.id);
      const entry = { snapshot: JSON.parse(JSON.stringify(layer, FM.jsonReplacer)), file: (rec && rec.file) ? rec.file : null, kind: rec ? rec.kind : null };
      if (rec && rec.file) { carryStoredFile(rec, entry); entry.stored = layer.id; }
      if (inside.has(layer.id)) entry.inside = true;
      return entry;
    });
    if (FM.quickAdd) FM.quickAdd.paint();
    if (FM.storage && FM.storage.keepClip) FM.storage.keepClip(FM.collab && FM.collab.isGuest && FM.collab.isGuest() ? null : FM.clipboard);
    const n = FM.clipboard.filter(e => !e.inside).length || FM.clipboard.length;
    const clips = (opts && opts.clips) || !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
    const noun = clips ? (n === 1 ? ' clip' : ' clips') : (n === 1 ? ' layer' : ' layers');
    if (FM.toast) FM.toast('Copied ' + n + noun);
    return FM.clipboard.length;
  };
  let copyFromTimeline = false;
  document.addEventListener('pointerdown', e => { const t = e.target; copyFromTimeline = !!(t && t.closest && t.closest('#timeline-panel')); }, true);
  FM.pasteClipboard = FM.jobWrapped('pasteClipboard', async function (insertIndex) {
    if (!FM.clipboard || !FM.clipboard.length) return;
    const idMap = Object.create(null);
    const copies = FM.clipboard.map(entry => {
      const copy = FM.cloneLayer(entry.snapshot);
      idMap[entry.snapshot.id] = copy.id;
      return { copy, entry };
    });
    FM.relinkSplitCopies(copies.map(c => ({ src: c.entry.snapshot, copy: c.copy })));
    if (FM.spine && FM.spine.onCopy) FM.spine.onCopy(copies.map(c => c.copy), 'paste');
    const F = FM.frames, here = F.here();
    const minStart = FM.clipboard.reduce((m, e) => Math.min(m, e.snapshot.start || 0), Infinity);
    const anchor = isFinite(minStart) ? F.first(minStart) : 0;
    copies.forEach(({ copy, entry }) => {
      copy.start = entry.snapshot.start || 0;
      F.slide(copy, here - anchor);
    });
    const _dflt = FM.groupContext ? 0 : (FM.clampAddAt ? FM.clampAddAt() : 0);
    let insertAt = (typeof insertIndex === 'number' && insertIndex >= 0) ? Math.min(insertIndex, FM.scene.layers.length) : _dflt;
    if (addNew && !FM.scene.layers.length) addNew = false;
    const batchIds = new Set(copies.map(c => c.copy.id));
    let gone = 0;
    const scene0 = FM.scene, project0 = FM.scene.project;
    for (const { copy, entry } of copies) {
      if (copy.parent) {
        if (idMap[copy.parent]) copy.parent = idMap[copy.parent];
        else if (!FM.layerById(FM.scene, copy.parent)) copy.parent = null;
      }
      const gctx = FM.groupContext;
      if (gctx && !(copy.parent && batchIds.has(copy.parent)) && copy.parent !== gctx && !(copy.parent && FM.isAncestor(FM.scene, gctx, copy.parent))) {
        const plan = copy.parent ? planParentBake(copy, gctx, FM.time) : null;
        if (plan) plan.apply();
        if (plan || !copy.parent) copy.parent = gctx;
      }
      if (Array.isArray(copy.behaviors)) copy.behaviors.forEach(bh => {
        if (!bh || !bh.params) return;
        ['targetId', 'sourceId'].forEach(k => {
          const id0 = bh.params[k];
          if (!id0) return;
          if (idMap[id0]) bh.params[k] = idMap[id0];
          else if (!FM.layerById(FM.scene, id0)) bh.params[k] = '';
        });
      });
      FM.eachRefFx(copy, fx => {
        FM.eachFxRef(fx, (k, v) => {
          if (idMap[v]) fx.params[k] = idMap[v];
          else if (!FM.layerById(FM.scene, v)) fx.params[k] = '';
        });
      });
      if (copy.karaokeOf) {
        if (idMap[copy.karaokeOf]) copy.karaokeOf = idMap[copy.karaokeOf];
        else if (!FM.layerById(FM.scene, copy.karaokeOf)) copy.karaokeOf = null;
      }
      if (FM.film) FM.film.renamed(copy, id => idMap[id] || (FM.layerById(FM.scene, id) ? id : ''));
      if ((entry.file || entry.stored) && entry.kind && entry.kind !== 'text') {
        let nrec = null;
        FM._importing = (FM._importing || 0) + 1;
        try {
          if (!entry.file) { const had = await FM.storage.clipFile(entry); if (had) { entry.file = had.file; entry.fileKey = had.key; } else gone++; }
          if (!entry.file) nrec = null;
          else if (entry.kind === 'video') nrec = await FM.loadVideoFile(entry.file);
          else if (entry.kind === 'image') nrec = await FM.loadImageFile(entry.file);
        } catch (e) { nrec = null; } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
        if (nrec) {
          carryStoredFile(entry, nrec);
          FM.media.set(copy.id, nrec);
          if (nrec.kind === 'video') nrec.el.addEventListener('seeked', () => { if (FM._exporting || FM.playing) return; FM.requestRender(); });
        }
      }
      if (FM.scene !== scene0 || FM.scene.project !== project0) {
        copies.forEach(c => { if (!FM.layerById(FM.scene, c.copy.id) && FM.media.get(c.copy.id)) FM.media.remove(c.copy.id); });
        return;
      }
      if (copy.type === 'camera' && !(FM.film && FM.fullEditor() && copies.length === 1) && FM.scene.layers.some(l => l.type === 'camera')) {
        if (FM.toast) FM.toast('Scene already has a camera');
        continue;
      }
      FM.scene.layers.splice(insertAt++, 0, copy);
    }
    const newIds = copies.filter(c => !c.entry.inside).map(c => c.copy.id);
    FM.scene.selectedIds = newIds;
    FM.scene.selectedId = newIds[newIds.length - 1] || null;
    refreshAll();
    FM.seekVideosToTime();
    if (FM.history) FM.history.commit();
    if (FM.storage && FM.storage.save) FM.storage.save();
    if (gone && FM.toast) FM.toast(gone === 1 ? 'The file of one clip is gone' : 'The files of ' + gone + ' clips are gone');
  });
  let _restoreRun = Promise.resolve(0);
  FM.restoreReplacedMedia = function () {
    const run = _restoreRun.then(restoreReplacedOnce, restoreReplacedOnce);
    _restoreRun = run.catch(() => 0);
    return run;
  };
  async function restoreReplacedOnce() {
    if (!FM.storage || !FM.storage.takePrevMedia) return 0;
    const carries = l => !!l && l.type !== 'text' && l.type !== 'shape' && l.type !== 'null';
    let back = 0;
    for (const id of (FM.scene.layers || []).filter(carries).map(l => l.id)) {
      const layer = FM.layerById(FM.scene, id);
      if (!carries(layer)) continue;
      const want = layer.mediaRev || 0;
      const live = FM.media.get(id);
      if (!live || (live.rev || 0) === want) continue;
      if (FM.storage.hasPrevMedia && !FM.storage.hasPrevMedia(id, want)) continue;
      const unchanged = () => { const L = FM.layerById(FM.scene, id); return !!L && (L.mediaRev || 0) === want && FM.media.get(id) === live; };
      FM._importing = (FM._importing || 0) + 1;
      try {
      const prev = await FM.storage.takePrevMedia(id, want);
      if (!prev || !prev.file || (prev.rev || 0) !== want) continue;
      let rec = null;
      try { rec = /^video/.test(prev.kind || '') ? await FM.loadVideoFile(prev.file) : await FM.loadImageFile(prev.file, { gifSkip: live }); } catch (e) { rec = null; }
      if (!rec) continue;
      if (unchanged() && live.file && FM.storage.stashPrevMedia) { try { await FM.storage.stashPrevMedia(id, live, live.rev || 0); } catch (e) {} }
      if (!unchanged()) { try { if (rec.url) URL.revokeObjectURL(rec.url); } catch (e) {} continue; }
      rec.rev = want;
      FM.replaceMediaWith(id, rec);
      back++;
      } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
    }
    if (back) { FM.refreshAll(); FM.requestRender(); if (FM.storage) { FM.storage.markDirty(); if (FM.storage.save) FM.storage.save(); } }
    return back;
  }

  FM.replaceMediaWith = FM.jobWrapped('replaceMediaWith', function (id, nrec) {
    const layer = FM.layerById(FM.scene, id);
    if (!layer || !nrec) return false;
    const old = FM.media.get(id);
    if (old && FM.clearFrameCache) FM.clearFrameCache(old);
    if (old && FM.clearClipStrip) FM.clearClipStrip(old);
    dropAudioGraph(old);
    FM.media.set(id, nrec);
    layer.type = nrec.kind;
    if (nrec.kind === 'video' && nrec.el) { nrec.el.addEventListener('seeked', () => { if (FM._exporting || FM.playing) return; FM.requestRender(); }); FM.wireVideoRepaint(nrec); }
    if (nrec.kind === 'video' && nrec.duration) {
      layer.trimStart = Math.max(0, Math.min(layer.trimStart || 0, nrec.duration - 0.05));
      const avail = FM.maxDurForSource ? FM.maxDurForSource(layer, nrec.duration - layer.trimStart) : (nrec.duration - layer.trimStart) / (layer.speed || 1);
      const long = layer.duration; layer.duration = Math.max(0.1, Math.min(long, avail));
      if (layer.duration !== long && FM.fullEditor()) FM.frames.end(layer);
    }
    return true;
  });
  function mulProp(obj, key, f) {
    const p = obj && obj[key];
    if (FM.isAnimated(p)) p.kf.forEach(k => {
      if (typeof k.v === 'number' && isFinite(k.v)) k.v *= f;
      if (Number.isFinite(k.to)) k.to *= f;
      if (Number.isFinite(k.ti)) k.ti *= f;
    });
    else if (typeof p === 'number' && isFinite(p)) obj[key] = p * f;
  }
  const STORED_SIZE_MS = 8000;
  function storedSize(file, kind) {
    return new Promise(res => {
      let url = null, el = null, done = false, timer = 0;
      const end = wh => {
        if (done) return;
        done = true; clearTimeout(timer);
        if (el) { el.onload = el.onerror = el.onloadedmetadata = null; if (kind === 'video') { try { el.removeAttribute('src'); el.load(); } catch (e) {} } }
        if (url) { try { URL.revokeObjectURL(url); } catch (e) {} }
        res(wh);
      };
      timer = setTimeout(() => end(null), FM._storedSizeMs || STORED_SIZE_MS);
      try {
        if (kind !== 'video' && kind !== 'image') { end(null); return; }
        url = URL.createObjectURL(file);
        if (kind === 'video') {
          el = document.createElement('video'); el.preload = 'metadata'; el.muted = true;
          el.onloadedmetadata = () => end(el.videoWidth > 0 && el.videoHeight > 0 ? { width: el.videoWidth, height: el.videoHeight } : null);
        } else {
          el = new Image();
          el.onload = () => end(el.naturalWidth > 0 && el.naturalHeight > 0 ? { width: el.naturalWidth, height: el.naturalHeight } : null);
        }
        el.onerror = () => end(null);
        el.src = url;
      } catch (e) { end(null); }
    });
  }
  FM._storedSize = storedSize;
  function fitReplacedMedia(layer, old, nrec) {
    const ow = old && old.width, oh = old && old.height, nw = nrec && nrec.width, nh = nrec && nrec.height;
    if (!layer || !layer.transform || !(ow > 0 && oh > 0 && nw > 0 && nh > 0)) return;
    if (layer.crop) {
      const kx = nw / ow, ky = nh / oh;
      mulProp(layer.crop, 'x', kx); mulProp(layer.crop, 'w', kx);
      mulProp(layer.crop, 'y', ky); mulProp(layer.crop, 'h', ky);
    }
    const k = Math.min(ow / nw, oh / nh);
    if (isFinite(k) && k > 0 && Math.abs(k - 1) > 1e-9) mulProp(layer.transform, 'scale', k);
  }
  FM._fitReplacedMedia = fitReplacedMedia;
  FM.pickReplacement = function (id) {
    const layer = FM.layerById(FM.scene, id);
    if (!layer || layer.type === 'text' || layer.type === 'shape' || layer.type === 'null') return Promise.resolve(null);
    const projectId = FM.projects && FM.projects.currentId ? FM.projects.currentId() : null;
    const stillCurrent = () => (!FM.projects || FM.projects.currentId() === projectId) && FM.layerById(FM.scene, id) === layer;
    const cur = FM.media.get(id);
    const isSong = layer.type === 'video' && ((!!cur && !(cur.width > 0 && cur.height > 0)) || FM.takenSound(layer));
    let settle = null;
    const picked = new Promise(res => { settle = res; });
    const input = document.createElement('input');
    input.type = 'file'; input.accept = (isSong && FM._audioAccept) ? FM._audioAccept() : 'video/*,image/*'; input.style.display = 'none';
    const load = async () => {
      const file = input.files && input.files[0]; input.remove();
      if (!file) return null;
      if (!stillCurrent()) { if (FM.toast) FM.toast('Media was not replaced: the project changed while the picker was open'); return null; }
      const kind = mediaKind(file);
      let nrec = null;
      FM._importing = (FM._importing || 0) + 1;
      try {
        if (isSong && kind === 'video') {
          const wav = await audioFromVideo(file);
          if (!wav) { if (FM.toast) FM.toast('No sound could be read from “' + (file.name || 'that clip') + '”. The song is unchanged', 4200); return null; }
          nrec = await FM.loadVideoFile(wav);
        } else if (kind === 'video' || kind === 'audio') nrec = await FM.loadVideoFile(file);
        else if (FM.takenSound(layer)) { if (FM.toast) FM.toast('No sound could be read from “' + (file.name || 'that file') + '”. The song is unchanged', 4200); return null; }
        else nrec = await FM.loadImageFile(file, { gifSkip: cur });
      } catch (e) { nrec = null; } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
      if (!nrec) { if (FM.toast) FM.toast('Could not load that file'); return null; }
      if (!stillCurrent()) { if (FM._releaseMediaRecord) FM._releaseMediaRecord(nrec); if (FM.toast) FM.toast('Media was not replaced: the project changed while it was opening'); return null; }
      return nrec;
    };
    input.addEventListener('cancel', () => { input.remove(); settle(null); });
    input.addEventListener('change', () => { load().then(settle, e => { settle(null); throw e; }); });
    document.body.appendChild(input);
    input.click();
    return picked;
  };
  FM.swapInMedia = async function (id, nrec, o) {
    o = o || {};
    const layer = FM.layerById(FM.scene, id);
    if (!layer || !nrec) return false;
    const projectId = FM.projects && FM.projects.currentId ? FM.projects.currentId() : null;
    const stillCurrent = () => (!FM.projects || FM.projects.currentId() === projectId) && FM.layerById(FM.scene, id) === layer;
    const stale = () => { if (FM._releaseMediaRecord) FM._releaseMediaRecord(nrec); if (FM.toast) FM.toast('Media was not replaced: the project changed while it was opening'); return false; };
    {
      const outgoing = FM.media.get(id);
      let keep = (outgoing && outgoing.file) ? outgoing : null, kept = true;
      const asksFirst = !o.simple && !!FM.ask;
      if (FM.storage && FM.storage.stashPrevMedia) {
        FM._importing = (FM._importing || 0) + 1;
        try {
          if (!keep && FM.storage.readMedia) {
            const stored = await FM.storage.readMedia(id);
            if (stored && stored.file && (stored.rev || 0) === (layer.mediaRev || 0)) keep = stored;
          }
          if (keep) kept = (await FM.storage.stashPrevMedia(id, keep, layer.mediaRev || 0, { quiet: asksFirst })) !== false;
        } catch (e) { kept = false; } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
      }
      if (!stillCurrent()) return stale();
      if (!kept && asksFirst) {
        const what = layer.name ? '“' + layer.name + '”' : 'the original';
        const go = await FM.ask({ title: 'Not enough storage to keep the original', message: 'If you replace it now, Undo cannot bring ' + what + ' back.', ok: 'Replace anyway', cancel: 'Keep it', danger: true });
        if (!go) { if (FM._releaseMediaRecord) FM._releaseMediaRecord(nrec); return false; }
        if (!stillCurrent()) return stale();
      }
      let fitSource = outgoing || FM.media.get(id);
      if (!fitSource && keep && keep.file && nrec && nrec.width > 0 && nrec.height > 0) {
        let wh = null;
        FM._importing = (FM._importing || 0) + 1;
        try { wh = await (FM._storedSize || storedSize)(keep.file, keep.kind === 'video' ? 'video' : (keep.kind === 'audio' ? 'audio' : 'image')); } catch (e) { wh = null; } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
        if (wh) fitSource = wh;
        if (!stillCurrent()) return stale();
      }
      if (!FM.replaceMediaWith(id, nrec)) return stale();
      fitReplacedMedia(FM.layerById(FM.scene, id), fitSource, nrec);
      layer.mediaRev = (layer.mediaRev || 0) + 1;
      { const r = FM.media.get(id); if (r) r.rev = layer.mediaRev; }
      if (o.simple && FM.spine && FM.spine.setFlag) {
        const soundOnly = nrec.kind !== 'image' && !(nrec.width > 0 && nrec.height > 0);
        if (soundOnly) FM.spine.setFlag(layer, 'snd', true); else if (layer.sm && layer.sm.snd) FM.spine.setFlag(layer, 'snd', false);
        if (nrec.width > 0 && nrec.height > 0 && nrec.width <= 16384 && nrec.height <= 16384) { layer.srcW = nrec.width; layer.srcH = nrec.height; layer.srcRev = layer.mediaRev; }
      }
      refreshAll(); FM.seekVideosToTime();
      if (FM.history) FM.history.commit();
      if (!o.noSave && FM.storage && FM.storage.save) FM.storage.save();
      if (FM.mediaLib && !o.noLib) {
        FM.mediaLib.list().filter(e => e.key === id).forEach(e => FM.mediaLib.remove(e.mid));
        FM.mediaLib.add(nrec, id);
      }
      if (layer.reversed && FM.ensureReverseCache && stillCurrent()) { try { await FM.ensureReverseCache(layer); } catch (e) {} }
      return true;
    }
  };
  FM.replaceMedia = function (id) {
    return FM.pickReplacement(id).then(nrec => nrec ? FM.swapInMedia(id, nrec) : false);
  };
  FM.clipPlayheadSide = function (layer, t) {
    if (!layer) return 0;
    if (t == null) t = FM.time;
    if (t <= layer.start + 1e-4) return -1;
    if (t >= layer.start + layer.duration - 1e-4) return 1;
    return 0;
  };
  FM.moveClipTo = function (layer, t) {
    if (!layer) return false;
    if (t == null) t = FM.time;
    const F = FM.frames, by = FM.clipPlayheadSide(layer, t) > 0 ? F.first(t) - F.tail(layer) : F.last(t) - F.first(layer.start);
    if (!by && F.on(layer.start)) return false;
    const movers = [layer];
    if (layer.type === 'group' && FM.groupDescendants) FM.groupDescendants(layer.id).forEach(m => { if (m && !FM.staysPut(m)) movers.push(m); });
    movers.forEach(l => F.slide(l, by));
    return true;
  };
  FM.extendClipTo = function (layer, t) {
    if (!layer) return false;
    if (t == null) t = FM.time;
    const side = FM.clipPlayheadSide(layer, t);
    if (!side) return false;
    const m = layer.type === 'video' && FM.media.get ? FM.media.get(layer.id) : null;
    const srcDur = (m && m.duration) ? m.duration : Infinity;
    const ramped = FM.isAnimated(layer.speed), sp = ramped ? 1 : FM.speedAt(layer, layer.start);
    const s0 = layer.start, d0 = layer.duration, tr0 = layer.trimStart;
    const rev = layer.type === 'video' && !!layer.reversed;
    if (side > 0) {
      let nd = Math.max(0.1, t - layer.start);
      if (rev) {
        if (FM.speedAdvanceSolve) nd = Math.max(0.1, FM.speedAdvanceSolve(layer, d0, nd, tr0 || 0));
        let extra = FM.speedAdvanceOver ? FM.speedAdvanceOver(layer, d0, nd) : (nd - d0) * sp;
        let nt = (tr0 || 0) - extra;
        if (nt < 0) { nt = 0; }
        layer.trimStart = nt;
        layer.duration = nd;
      } else {
        if (layer.type === 'video' && isFinite(srcDur)) nd = Math.min(nd, FM.maxDurForSource(layer, srcDur - (layer.trimStart || 0), nd));
        layer.duration = nd;
      }
      if (FM.fullEditor()) FM.frames.end(layer);
    } else {
      let delta = t - layer.start;
      if (layer.start + delta < 0) delta = -layer.start;
      if (layer.duration - delta < 0.1) delta = layer.duration - 0.1;
      if (rev) {
        if (isFinite(srcDur) && FM.revHeadGrowLimit) delta = FM.revHeadGrowLimit(layer, delta, srcDur, tr0);
        if (FM.fullEditor()) delta = FM.frames.head(layer.start + delta) - layer.start;
        layer.start = layer.start + delta;
        layer.duration = layer.duration - delta;
      } else {
        const spL = ramped ? FM.speedAt(layer, layer.start + delta) : sp;
        let srcD = FM.headSourceDelta ? FM.headSourceDelta(layer, delta) : delta * spL;
        if (layer.type === 'video' && (layer.trimStart || 0) + srcD < 0) {
          const tr = layer.trimStart || 0;
          if (!ramped || !FM.speedAdvanceOver) delta = -tr / spL;
          else {
            let lo = delta, hi = 0;
            for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (FM.speedAdvanceOver(layer, mid, 0) > tr) lo = mid; else hi = mid; }
            delta = hi;
          }
          if (FM.fullEditor()) delta = FM.frames.head(layer.start + delta) - layer.start;
          srcD = FM.headSourceDelta ? FM.headSourceDelta(layer, delta) : delta * spL;
        }
        layer.start = layer.start + delta;
        layer.duration = layer.duration - delta;
        if (layer.type === 'video') layer.trimStart = Math.max(0, (layer.trimStart || 0) + srcD);
      }
    }
    if (!isFinite(layer.duration) || layer.duration < 0.1) layer.duration = d0;
    if (!isFinite(layer.start)) layer.start = s0;
    if (layer.trimStart != null && !isFinite(layer.trimStart)) layer.trimStart = tr0;
    const applied = layer.start - s0;
    if (applied && FM.shiftLayerCues) FM.shiftLayerCues(layer, applied);
    if (applied && FM.shiftLayerFxClock) FM.shiftLayerFxClock(layer, applied);
    return layer.start !== s0 || layer.duration !== d0;
  };
  FM.canSplit = l => !!l && ['video', 'image', 'text', 'shape'].indexOf(l.type) >= 0;
  FM.NO_SPLIT = 'Only video/image/text/shape clips can be split';
  FM.splitLayer = FM.jobWrapped('splitLayer', async function (id, stay) {
    const opts = arguments[2];
    if (FM.perform && FM.perform.isActive()) FM.perform.stop({ noReplay: true });
    const layer = FM.layerById(FM.scene, id);
    if (!layer) return;
    if (!FM.canSplit(layer)) { if (FM.toast) FM.toast(FM.NO_SPLIT, 1600); return; }
    const t = FM.time, end = layer.start + layer.duration;
    const edge = FM._halfFrame ? FM._halfFrame() : 0.02;
    if (t <= layer.start + edge || t >= end - edge) {
      const inside = t > layer.start && t < end;
      if (FM.toast) FM.toast(inside ? 'Move the playhead at least a frame from the clip’s edge to split it' : 'Park the playhead inside the clip to split it', 1800);
      return;
    }
    const into = t - layer.start;
    const origTrim = layer.trimStart, origDur = layer.duration;
    const advInto = FM.layerSourceAdvance ? FM.layerSourceAdvance(layer, into) : into * (layer.speed || 1);
    const advTotal = FM.layerSourceAdvance ? FM.layerSourceAdvance(layer, origDur) : origDur * (layer.speed || 1);
    const B = FM.cloneLayer(layer, true);
    B.start = t;
    B.duration = end - t;
    if (layer.type === 'shape') {
    } else if (layer.reversed) {
      B.trimStart = origTrim;
      layer.trimStart = origTrim + (advTotal - advInto);
    } else {
      B.trimStart = origTrim + advInto;
    }
    layer.duration = into;
    B.fadeIn = 0; layer.fadeOut = 0;
    {
      const fw = FM.fadeWindows ? FM.fadeWindows(Object.assign({}, layer, { fadeOut: B.fadeOut }), origDur) : null;
      const fLead = fw ? (fw.lead || 0) : 0, fTail = fw ? (fw.tail || 0) : 0;
      const vCut = into + fLead, vEnd = origDur + fLead + fTail;
      const inFadeIn = !!fw && fw.fi > 0 && vCut < fw.fi - 1e-9;
      const inFadeOut = !!fw && fw.fo > 0 && vCut > vEnd - fw.fo + 1e-9;
      if (inFadeIn || inFadeOut) {
        layer.fadeIn = fw.fi; layer.fadeOut = inFadeOut ? fw.fo : 0;
        layer.fadeOutTail = fTail + (origDur - into);
        B.fadeIn = inFadeIn ? fw.fi : 0; B.fadeOut = fw.fo;
        B.fadeInLead = fLead + into;
      } else {
        delete B.fadeInLead; delete layer.fadeOutTail;
      }
    }
    B.fxTimeOffset = (parseFloat(layer.fxTimeOffset) || 0) + into;
    { const lineage = layer.splitOf || layer.id; layer.splitOf = lineage; B.splitOf = lineage; }
    if (FM.spine && FM.spine.onSplit) FM.spine.onSplit(layer, B);
    const capTrack = Array.isArray(layer.captions) && layer.captions.length > 0;
    if (!capTrack) {
      if (layer.textAnim) layer.textAnim.durOut = 0;
      if (B.textAnim) { B.textAnim.durIn = 0; B.textAnim.stagger = 0; delete B.textAnim.typeIn; }
    }
    if (Array.isArray(layer.captions)) {
      const orig = layer.captions;
      const own = c => JSON.parse(JSON.stringify(c, FM.jsonReplacer));
      const span = orig.map(c => (FM.captions && FM.captions.animSpan) ? FM.captions.animSpan(c, origDur) : { from: Math.max(0, c.start), to: Math.min(origDur, c.end) });
      const mark = (o, sp, shift, D) => {
        delete o.animFrom; delete o.animTo;
        const f = sp.from - shift, e = sp.to - shift;
        if (Math.abs(f - Math.max(0, o.start)) > 1e-3) o.animFrom = f;
        if (Math.abs(e - Math.min(D, o.end)) > 1e-3) o.animTo = e;
        return o;
      };
      B.captions = orig.map((c, i) => ({ c: { ...own(c), start: c.start - into, end: c.end - into }, i: i })).filter(o => o.c.end > 0.01)
        .map(o => mark({ ...o.c, start: orig[o.i].start < 0 ? o.c.start : Math.max(0, o.c.start) }, span[o.i], into, B.duration));
      layer.captions = orig.map((c, i) => ({ c: c, i: i })).filter(o => o.c.start < into - 0.01)
        .map(o => mark({ ...own(o.c), end: o.c.end > origDur ? o.c.end : Math.min(o.c.end, into) }, span[o.i], 0, into));
    }
    if (FM.shiftHits) FM.shiftHits(FM.hitDelays(B), into);
    const EASE_AS_BEZ = { easeIn: [1 / 3, 0, 2 / 3, 1 / 3], easeOut: [1 / 3, 2 / 3, 2 / 3, 1] };
    const easeBezOf = (b) => {
      if (b.ez && FM.easeApply && FM.easeApply(b.ez, 0.5) != null) return null;
      if (Array.isArray(b.bez) && b.bez.length === 4 && b.bez.every(Number.isFinite)) return b.bez;
      if (b.e && Object.prototype.hasOwnProperty.call(FM.EASES, b.e)) return EASE_AS_BEZ[b.e] || null;
      if (b.e && Object.prototype.hasOwnProperty.call(FM.EASE_PRESETS, b.e)) return FM.EASE_PRESETS[b.e];
      return null;
    };
    const splitBez = (z, u) => {
      const bx = s => { const m = 1 - s; return 3 * m * m * s * z[0] + 3 * m * s * s * z[2] + s * s * s; };
      let lo = 0, hi = 1, s = u;
      for (let i = 0; i < 60; i++) { s = (lo + hi) / 2; if (bx(s) < u) lo = s; else hi = s; }
      const L = (p, q) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
      const P0 = [0, 0], P1 = [z[0], z[1]], P2 = [z[2], z[3]], P3 = [1, 1];
      const A = L(P0, P1), Bm = L(P1, P2), C = L(P2, P3), D = L(A, Bm), E = L(Bm, C), M = L(D, E);
      const ok = n => Math.abs(n) > 1e-6;
      const head = (ok(M[0]) && ok(M[1])) ? [A[0] / M[0], A[1] / M[1], D[0] / M[0], D[1] / M[1]] : null;
      const tx = x => (x - M[0]) / (1 - M[0]), ty = y => (y - M[1]) / (1 - M[1]);
      const tail = (ok(1 - M[0]) && ok(1 - M[1])) ? [tx(E[0]), ty(E[1]), tx(C[0]), ty(C[1])] : null;
      const fin = q => q && q.every(Number.isFinite) ? q.map(n => Math.round(n * 1e9) / 1e9) : null;
      return { head: fin(head), tail: fin(tail), my: M[1] };
    };
    const runs = FM.runningProps(B);
    const splitAnimated = (lyr, keepLeft) => {
      FM.animatedProps(lyr).forEach(p => {
        if (!keepLeft && runs.has(p)) return;
        if (p.loopMode && p.loopMode !== 'none' && p.kf.length >= 2) return;
        const arrKf = p.kf.some(k => Array.isArray(k.v));
        const before = arrKf ? [...p.kf].reverse().find(k => k.t <= t + 1e-9) : null;
        const mk = (arrKf && FM.evalMaskPath && Array.isArray(lyr.masks)) ? lyr.masks.find(m => m && m.path === p) : null;
        const v = (p === lyr.subs && FM.evalShapeSubs)
          ? JSON.parse(JSON.stringify(FM.evalShapeSubs(lyr, t)))
          : mk
          ? JSON.parse(JSON.stringify(FM.evalMaskPath(mk, t)))
          : arrKf
          ? JSON.parse(JSON.stringify((before || p.kf[0]).v))
          : FM.evalProp(p, t);
        const b = p.kf.find(k => k.t >= t - 1e-9);
        const a = [...p.kf].reverse().find(k => k.t < t - 1e-9);
        const plain = x => typeof x === 'number' || typeof x === 'string';
        const z = (a && b && !arrKf && p !== lyr.subs && plain(a.v) && plain(b.v) && b.t - a.t > 1e-9
                   && !Number.isFinite(a.to) && !Number.isFinite(b.ti)) ? easeBezOf(b) : null;
        let cut = z ? splitBez(z, (t - a.t) / (b.t - a.t)) : null;
        if (cut && typeof a.v === 'string' && !(cut.my >= -1e-9 && cut.my <= 1 + 1e-9)) cut = null;
        p.kf = p.kf.filter(k => keepLeft ? k.t <= t + 1e-4 : k.t >= t - 1e-4);
        if (!p.kf.some(k => Math.abs(k.t - t) < (p === lyr.speed ? 1.01e-4 : 1e-3))) {
          const nk = { t: t, v: v, e: (b && b.e) || 'linear', split: 1 };
          if (b && b.bez) nk.bez = b.bez.slice();
          if (b && b.ez) nk.ez = JSON.parse(JSON.stringify(b.ez));
          const mine = cut && (keepLeft ? cut.head : cut.tail);
          if (mine) {
            nk.bez = mine.slice();
            if (!keepLeft) b.bez = mine.slice();
          }
          p.kf.push(nk);
        }
        p.kf.sort((k1, k2) => k1.t - k2.t);
      });
    };
    splitAnimated(layer, true); splitAnimated(B, false);
    if (layer.type !== 'text') await reloadMediaTo(id, B.id);
    if (FM.layerById(FM.scene, id) !== layer) {
      if (FM.media.get(B.id)) FM.media.remove(B.id);
      return;
    }
    const idx = FM.scene.layers.findIndex(l => l.id === id);
    if (idx < 0) return;
    FM.scene.layers.splice(idx + 1, 0, B);
    if (!stay) { FM.scene.selectedId = B.id; FM.scene.selectedIds = [B.id]; }
    FM.refreshAll();
    FM.seekVideosToTime();
    if (FM.storage && FM.storage.save && !(opts && opts.noSave)) FM.storage.save();
    if (FM.history) FM.history.commit();
  });
  FM.moveLayerToPlayhead = function (id) {
    const layer = FM.layerById(FM.scene, id);
    if (!layer) return;
    if (layer.locked) { if (!FM.lockedNo(layer) && FM.toast) FM.toast('Clip is locked', 1400); return; }
    const t = FM.time || 0;
    const selIds = FM.selectionIds ? FM.selectionIds() : [];
    const primaries = (selIds.length > 1 && selIds.indexOf(layer.id) >= 0)
      ? selIds.map(lid => FM.layerById(FM.scene, lid)).filter(Boolean)
      : [layer];
    const set = new Map();
    const addWithMembers = (l) => {
      if (set.has(l.id)) return;
      set.set(l.id, l);
      if (l.type === 'group' && FM.groupDescendants) FM.groupDescendants(l.id).forEach(addWithMembers);
    };
    primaries.forEach(addWithMembers);
    const F = FM.frames, by = F.last(t) - F.first(layer.start); let moved = false;
    set.forEach(l => { if (!l.locked && F.slide(l, Math.max(by, F.first(-(l.duration - 0.1)) - F.first(l.start)))) moved = true; });
    if (!moved) { if (FM.toast) FM.toast('Clip already starts at the playhead', 1400); return; }
    if (FM.autoFitDuration) FM.autoFitDuration();
    FM.refreshAll();
    FM.seekVideosToTime();
    if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast(set.size > 1 ? 'Moved ' + set.size + ' clips to the playhead' : 'Moved to playhead', 1300);
  };
  FM.improveQuality = function (layer) {
    if (!layer || (layer.type !== 'video' && layer.type !== 'image')) return null;
    const m = FM.media.get(layer.id);
    const P = (FM.scene && FM.scene.project) || { width: 1080, height: 1920 };
    const sw = (m && m.width) || 0, sh = (m && m.height) || 0;
    if (!sw || !sh) {
      if (FM.toast) FM.toast('That clip has not reported its size yet. Try again once it has loaded', 3000);
      return null;
    }
    const stretch = Math.max(P.width / sw, P.height / sh);
    layer.effects = layer.effects || [];
    const already = layer.effects.find(e => e && e.type === 'unsharpmask' && e.iq === 1);
    if (already) {
      layer.effects.splice(layer.effects.indexOf(already), 1);
      if (FM.timeline) FM.timeline.rebuild();
      if (FM.inspector) FM.inspector.refresh();
      FM.requestRender(); if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast('Sharpening removed', 2000);
      return { applied: false, stretch: stretch };
    }
    const inst = FM.fxRegistry.makeInstance('unsharpmask');
    if (!inst) return null;
    const k = Math.max(1, Math.min(4, stretch));
    inst.params = { amount: +(0.5 + 0.35 * (k - 1)).toFixed(2), radius: Math.max(1, Math.min(6, Math.round(k * 1.5))) };
    inst.iq = 1;
    layer.effects.push(inst);
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.inspector) FM.inspector.refresh();
    FM.requestRender(); if (FM.history) FM.history.commit();
    if (FM.toast) {
      const msg = stretch > 1.05
        ? 'Sharpened for a ' + (Math.round(stretch * 10) / 10) + '× stretch (' + sw + '×' + sh + ' into ' + P.width + '×' + P.height + '). This sharpens the detail that is there. It cannot add detail the file never had.'
        : 'This clip is already at or above the canvas resolution (' + sw + '×' + sh + '), so there is nothing to recover. Light sharpening added anyway. Undo if it looks worse.';
      FM.toast(msg, 5200);
    }
    return { applied: true, stretch: stretch, params: inst.params };
  };

  FM.layerMenuItems = function (layer) {
    const selCount = FM.selectionIds ? FM.selectionIds().length : 0;
    const items = [], lk = !!layer.locked;
    if (FM.kfClipboard && FM.kfClipboard.length && FM.pasteKfAtPlayhead) items.push({ label: 'Paste Keyframes at Playhead', disabled: lk, action: () => FM.pasteKfAtPlayhead() });
    items.push(...[
      { label: layer.locked ? 'Unlock' : 'Lock', action: () => FM.setLocked(layer, !layer.locked) },
      { label: 'Reset Transform', pic: true, disabled: lk, action: () => {
        if (FM.lockedNo(layer)) return;
        const tr = Object.assign(layer.transform, FM.newPlace(layer)); tr.rotation = 0;
        if (tr.scaleX != null) tr.scaleX = 1;
        if (tr.scaleY != null) tr.scaleY = 1;
        for (const [k, v] of [['z', 0], ['rotationX', 0], ['rotationY', 0], ['skewX', 0], ['skewY', 0], ['anchorX', 0.5], ['anchorY', 0.5]]) if (tr[k] != null) tr[k] = v;
        if (layer.flipH) layer.flipH = false;
        if (layer.flipV) layer.flipV = false;
        FM.requestRender(); if (FM.inspector) FM.inspector.refresh(); if (FM.canvasEdit) FM.canvasEdit.update(); if (FM.history) FM.history.commit(); } },
    ].filter(it => !it.pic || !(FM.soundOnly && FM.soundOnly(layer))));
    if (layer.type === 'video') {
      items.push({ label: layer.reversed ? 'Un-reverse' : 'Reverse', disabled: lk, action: async () => {
        layer.reversed = !layer.reversed;
        if (FM.history) FM.history.commit();
        if (layer.reversed) { if (FM.ensureReverseCache) await FM.ensureReverseCache(layer); } else if (FM.maybeClearCache) FM.maybeClearCache(layer);
        if (FM.layerById(FM.scene, layer.id) !== layer) return;
        FM.timeline.rebuild(); FM.requestRender(); FM.seekVideosToTime();
        if (FM.reconcileAudio) FM.reconcileAudio();
      } });
      if (FM.isAnimated(layer.speed) || Math.abs((layer.speed || 1) - 1) > 1e-3) {
        items.push({ label: 'Reset Speed (1×)', disabled: lk, action: () => {
          FM.resetClipSpeed(layer);
          FM.cardOff(layer, 'speed');
          FM.seekVideosToTime(); FM.timeline.rebuild(); FM.requestRender(); if (FM.inspector) FM.inspector.refresh();
          if (FM.history) FM.history.commit();
        } });
      }
    }
    items.push({ sep: true });
    if (selCount < 2 && FM.scene.layers.length > 1 && FM.fullEditor()) items.push({ label: 'Select More Layers', action: () => FM.selectMore(layer.id) });
    if (layer.type === 'group') {
      items.push({ label: 'Edit Group', disabled: lk, action: () => FM.enterGroup(layer.id) });
      items.push({ label: layer.maskGroup ? 'Masking: ON. Make Normal Group' : 'Use as Masking Group', disabled: lk, action: () => { layer.maskGroup = !layer.maskGroup; FM.requestRender(); if (FM.inspector) FM.inspector.refresh(); if (FM.history) FM.history.commit(); } });
      items.push({ label: 'Ungroup', disabled: lk, action: () => FM.ungroup(layer.id) });
    }
    if (selCount >= 2) {
      items.push({ label: 'Group Selection', action: () => FM.groupSelection() });
      items.push({ label: 'Masking Group', action: () => FM.groupSelection({ mask: true }) });
      const onBeat = FM.beat && FM.beat.menuItem(); if (onBeat) items.push(onBeat);
    }
    if (layer.type === 'shape' && layer.shape === 'path' && !layer.closed && FM.startDraw) {
      const pen = (FM.newLook && FM.newLook.on && FM.newLook.on() && FM.drawnIcon) ? FM.drawnIcon('pen', 'ctx-ic ctx-pen') : null;
      if (pen) { pen.setAttribute('width', '18'); pen.setAttribute('height', '18'); pen.setAttribute('data-em', 'pen'); }
      const go = () => FM.startDraw('freehand', { layerId: layer.id });
      items.push(pen ? { label: 'Draw More', iconEl: pen, disabled: lk, action: go } : { label: '✎  Draw More', disabled: lk, action: go });
    }
    items.push({ label: 'Save Selection as Element…', action: () => FM.saveElementPrompt && FM.saveElementPrompt() });
    if (FM.layerMoreItems) { items.push({ sep: true }); FM.layerMoreItems(layer).forEach(it => items.push(it)); }
    return items;
  };
  FM.savePresetPrompt = function (layer) {
    layer = layer || FM.selectedLayer(FM.scene);
    if (!layer) { if (FM.toast) FM.toast('Select a layer first'); return; }
    const name = prompt('Preset name:', layer.name + ' look');
    if (!name || !name.trim() || !FM.overPreset(FM.layerPresets, name.trim())) return;
    if (FM.layerPresets.save(name.trim(), layer) && FM.toast) FM.toast('Preset saved');
  };
  FM.saveElementPrompt = async function (whole) {
    if (exportTurnedOff()) return sayExportTurnedOff();
    const ids = whole === true ? FM.scene.layers.map(l => l.id) : FM.selectionIds(), chosen = FM.scene.layers.filter(l => ids.includes(l.id));
    if (!chosen.length) { if (FM.toast) FM.toast('Select the layers to save first'); return; }
    const want = new Set(ids); chosen.forEach(l => { if (l.type === 'group') FM.groupDescendants(l.id).forEach(m => want.add(m.id)); });
    const layers = FM.scene.layers.filter(l => want.has(l.id));
    const name = prompt('Element name:', whole === true && chosen.length > 1 && (FM.scene.project.name || '').trim() || (chosen.length === 1 ? chosen[0].name : chosen.length + ' layers'));
    if (!name || !name.trim()) return;
    const ok = await FM.elements.save(name.trim(), layers);
    if (FM.toast) FM.toast(ok ? 'Element saved' : 'Could not save element');
  };
  FM.layersPanel = { refresh() { if (FM.timeline) FM.timeline.rebuild(); } };
  FM.alignTargets = function (layer, axis) {
    const P = FM.scene.project;
    const out = axis === 'x' ? [P.width / 2, 0, P.width] : [P.height / 2, 0, P.height];
    const p = layer && layer.transform && layer.transform[axis];
    if (p && p.kf) p.kf.forEach(k => { if (out.indexOf(k.v) < 0) out.push(k.v); });
    return out;
  };
  FM.snapAxis = function (layer, axis, v, thr) {
    const targets = FM.alignTargets(layer, axis);
    let best = null, bd = (thr == null ? 8 : thr);
    for (let i = 0; i < targets.length; i++) { const d = Math.abs(v - targets[i]); if (d <= bd) { bd = d; best = targets[i]; } }
    return best == null ? { v: v, hit: false } : { v: best, hit: true, target: best };
  };
  FM.moveLayers = function (ids, beforeId) {
    const arr = FM.scene.layers;
    if (!Array.isArray(ids) || !ids.length) return;
    const set = {}; ids.forEach(id => { set[id] = 1; });
    const moving = arr.filter(l => set[l.id]);
    if (!moving.length) return;
    let rest = arr.filter(l => !set[l.id]);
    let at = rest.length;
    if (beforeId && !set[beforeId]) { const i = rest.findIndex(l => l.id === beforeId); if (i >= 0) at = i; }
    else if (beforeId && set[beforeId]) {
      const origIdx = arr.findIndex(l => l.id === beforeId);
      for (let j = origIdx; j < arr.length; j++) { if (!set[arr[j].id]) { const i = rest.findIndex(l => l.id === arr[j].id); if (i >= 0) { at = i; } break; } }
    }
    const result = rest.slice(0, at).concat(moving, rest.slice(at));
    if (result.length !== arr.length) return;
    if (result.every((l, i) => l === arr[i])) return;
    arr.length = 0; Array.prototype.push.apply(arr, result);
    refreshAll();
    if (FM.history) FM.history.commit();
  };
  const RE_VIDEO = /\.(mp4|m4v|mov|webm|mkv|avi|3gp|ogv)$/i;
  const RE_AUDIO = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|aif|aiff|caf|wma|amr|mp4a)$/i;
  const RE_IMAGE = /\.(png|jpe?g|gif|webp|bmp|heic|heif|avif|svg|tiff?)$/i;
  function mediaKind(file) {
    const t = (file.type || '').toLowerCase(), n = file.name || '';
    if (t.startsWith('video')) return 'video';
    if (t.startsWith('image')) return 'image';
    if (t.startsWith('audio')) return 'audio';
    if (RE_VIDEO.test(n)) return 'video';
    if (RE_AUDIO.test(n)) return 'audio';
    if (RE_IMAGE.test(n)) return 'image';
    return '';
  }
  FM.mediaKind = mediaKind;
  const AUDIO_IMPORT_MAX = (FM.media && FM.media.WAVE_MAX_BYTES) || 300 * 1024 * 1024;
  async function audioFromVideo(file) {
    if (file && file.size > AUDIO_IMPORT_MAX && (!FM.soundTooBig || await FM.soundTooBig(file))) {
      if (FM.toast) FM.toast('That video is too big to pull the sound out of on this device. Add it as a clip and mute the picture instead', 3200);
      return null;
    }
    let buf = null;
    try { buf = await FM.decodeAudio(file); }
    catch (e) { console.warn('[import] could not decode the audio of ' + file.name, e); buf = null; }
    if (!buf || !buf.length) return null;
    const base = String(file.name || 'clip').replace(/\.[^.]+$/, '');
    return new File([FM.audioBufferToWav(buf)], base + ' (audio).wav', { type: 'audio/wav' });
  }
  FM._handleFiles = function (files, opts) { return handleFiles(files, opts); };
  FM.importFiles = function (files, opts) { return handleFiles(files, opts); };
  FM._audioFromVideo = function (file) { return audioFromVideo(file); };
  FM.stillIn = function (pid) { return !(FM.storage && FM.storage.openProjectId) || FM.storage.openProjectId() === pid; };
  FM.startedIn = function () { return FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null; };
  FM.letGoMedia = function (rec) { if (rec && FM._releaseMediaRecord) { try { FM._releaseMediaRecord(rec); } catch (e) {} } };

  async function handleFiles(files, opts) {
    const wantAudio = !!FM._wantAudioOnly; FM._wantAudioOnly = false;
    FM._importing = (FM._importing || 0) + 1;
    try {
    if (FM.mobile && FM.mobile.filesOpen) FM.mobile.filesOpen(true);
    const pickedIn = FM.startedIn(), notAdded = [];
    let later = files.length > 1 ? [] : null;
    const slow = (later && FM.toast) ? setTimeout(function () { FM.toast('Opening ' + files.length + ' files…', 2400); }, 600) : 0;
    const pickB = 'pk' + Date.now().toString(36).slice(-6) + Math.floor(Math.random() * 1296).toString(36);
    let pickI = 0, at = (opts && typeof opts.at === 'number' && isFinite(opts.at)) ? Math.max(0, opts.at) : null;
    const add = function (rec, file, said) {
      if (later) { later.push([rec, file, said]); return false; }
      if (at == null && rec.kind === 'video' && !(rec.width > 0 && rec.height > 0) && FM.scene.layers.length && FM.time >= (FM.scene.project.duration || 0) - 0.5 / (FM.scene.project.fps || 30)) FM.time = 0;
      if (!FM.stillIn(pickedIn)) { FM.letGoMedia(rec); notAdded.push(file); return false; }
      if (FM.mobile && FM.mobile.filesIn) FM.mobile.filesIn();
      const got = FM.addMediaLayer(rec, { at: at, pick: files.length > 1 ? { b: pickB, i: pickI++ } : null });
      if (at != null && got) at = got.start + got.duration;
      if (said) said();
      return true;
    };
    for (const file of files) {
      if (!FM.stillIn(pickedIn)) { notAdded.push(file); continue; }
      try {
        const kind = mediaKind(file);
        if (wantAudio && kind === 'video') {
          if (FM.loadingDot) FM.loadingDot.check();
          if (FM.toast) FM.toast('Taking the audio out of “' + (file.name || 'that clip') + '”…', 2200);
          const wav = await audioFromVideo(file);
          if (!FM.stillIn(pickedIn)) { notAdded.push(file); continue; }
          if (wav) {
            add(await FM.loadVideoFile(wav), file, function () { if (FM.toast) FM.toast('Added the audio from “' + (file.name || 'that clip') + '”'); });
          } else {
            if (FM.toast) FM.toast('No sound could be read from “' + (file.name || 'that clip') + '”. Added it as a video instead', 5200);
            add(await FM.loadVideoFile(file), file);
          }
          continue;
        }
        if (kind === 'video') add(await FM.loadVideoFile(file), file);
        else if (kind === 'image') add(await FM.loadImageFile(file), file);
        else if (kind === 'audio') add(await FM.loadVideoFile(file), file);
        else alert('Can’t use “' + file.name + '”. FreeMotion takes video, images and audio.');
      } catch (e) { FM.reportError('importing “' + (file && file.name || 'a file') + '”', e, 'FreeMotion could not open “' + (file && file.name || 'that file') + '”.\n\nIf it plays elsewhere on this device it is usually the format. Try exporting it as MP4 (video) or WAV/M4A (audio) and importing that.'); }
    }
    if (later) {
      clearTimeout(slow);
      const batch = later, H = FM.history;
      let landed = false;
      later = null;
      if (FM.flushPendingCommit) FM.flushPendingCommit();
      if (FM.textEdit && FM.textEdit.flush) FM.textEdit.flush();
      if (H && H.mute) H.mute();
      try {
        for (const job of batch) {
          try {
            if (add(job[0], job[1], job[2])) {
              landed = true;
              const el = job[0] && job[0].el;
              if (el && el.error && el.dispatchEvent) el.dispatchEvent(new Event('error'));
            }
          } catch (e) { FM.reportError('importing “' + (job[1] && job[1].name || 'a file') + '”', e, 'FreeMotion could not open “' + (job[1] && job[1].name || 'that file') + '”.\n\nIf it plays elsewhere on this device it is usually the format. Try exporting it as MP4 (video) or WAV/M4A (audio) and importing that.'); }
        }
      } finally { if (H && H.unmute) H.unmute(); }
      if (landed && H && H.commit) H.commit();
    }
    if (notAdded.length && FM.toast) {
      FM.toast(notAdded.length === 1
        ? 'Not added. You switched projects while “' + (notAdded[0] && notAdded[0].name || 'that file') + '” was opening'
        : 'Not added. You switched projects while ' + notAdded.length + ' files were opening', 5000);
    }
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); if (FM.mobile && FM.mobile.filesOpen) FM.mobile.filesOpen(FM._importing > 0); }
  }
  const EXP_PREFS = 'fm.exportPrefs';
  const EXP_PREFS_V = 2;
  function expPrefsRead() {
    let p; try { p = JSON.parse(localStorage.getItem(EXP_PREFS)) || {}; } catch (e) { return {}; }
    if (p.v !== EXP_PREFS_V) delete p.quality;
    return p;
  }
  function expPrefsSave() {
    const g = id => document.getElementById(id);
    try {
      localStorage.setItem(EXP_PREFS, JSON.stringify({
        v: EXP_PREFS_V,
        format: (g('exp-format') || {}).value || 'mp4',
        quality: (g('exp-quality') || {}).value || '',
      }));
    } catch (e) {}
  }
  FM._expPrefsSave = expPrefsSave;
  function expPrefsApply() {
    const p = expPrefsRead(), g = id => document.getElementById(id);
    const set = (id, v) => { const el = g(id); if (el && v != null && v !== '' && [].some.call(el.options, o => o.value === String(v))) el.value = String(v); };
    set('exp-format', p.format); set('exp-quality', p.quality);
  }
  function exportTurnedOff() {
    const C = FM.collab;
    if (!C) return false;
    if (C.active && C.canExport && !C.canExport()) return true;
    const pid = (FM.storage && FM.storage.openProjectId) ? FM.storage.openProjectId() : null;
    return !!(C.watchOnly && C.watchOnly(pid));
  }
  function sayExportTurnedOff() {
    if (!FM.ask) return Promise.resolve();
    return FM.ask({ title: 'Exporting is turned off', ok: 'OK', single: true,
      message: 'The owner of this project has turned off exporting for viewers and commenters. You can still watch it here. Ask them if you need a copy.' });
  }
  FM.exportTurnedOff = exportTurnedOff;
  FM.sayExportTurnedOff = sayExportTurnedOff;
  async function showExportDialog(sx) {
    const opener = (sx && sx.opener) || document.activeElement;
    exportOpener = opener;
    if (FM.playing) FM.pause();
    if (exportTurnedOff()) { await sayExportTurnedOff(); return; }
    if (sx && sx.gated) return runExport(sx);
    if (!sx && FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.simpleTools && FM.simpleTools.openExport) { FM.simpleTools.openExport(); return; }
    if (FM.notepad && FM.notepad.aside) FM.notepad.aside();
    if (FM.notepad && FM.notepad.confirmExport) {
      const go = await FM.notepad.confirmExport();
      if (!go) return;
    }
    if (FM.collab && FM.collab.active && FM.collab.media) {
      const ok = await FM.collab.media.exportGate();
      if (!ok) return;
    }
    if (sx && sx.screen) return sx.screen();
    if (sx && sx.fmSimple) return runExport(sx);
    return showExportDialogNow(opener);
  }
  function showExportDialogNow(opener) {
    if (document.body.classList.contains('n-aic-left') && FM.aiChat) FM.aiChat.hide();
    const left = document.body.classList.contains('fxb-b4r-open') ? [FM.elementsBrowser, FM.fxBrowser, FM.audioFxBrowser] : [];
    left.concat(FM.sfx).forEach(b => { if (b && b.close && (!b.isOpen || b.isOpen())) b.close(); });
    const P = FM.scene.project, W = P.width, H = P.height, shortSide = Math.min(W, H);
    const fpsSel = document.getElementById('exp-fps');
    if (fpsSel) {
      const pf = Math.round((P.fps || 30) * 100) / 100;
      const same = fpsSel.querySelector('option[value="project"]');
      if (same) same.textContent = 'Same as project: ' + pf + ' fps';
      fpsSel.value = 'project';
      const fpsCf = document.getElementById('exp-custom-fps');
      const fpsNum = document.getElementById('exp-fps-num');
      if (fpsNum) fpsNum.value = pf;
      const syncCustomFps = () => {
        const on = fpsSel.value === 'custom';
        if (fpsCf) fpsCf.classList.toggle('hidden', !on);
        if (on && fpsNum && !fpsNum.value) fpsNum.value = pf;
      };
      fpsSel._syncCustomFps = syncCustomFps;
      if (!fpsSel._customWired) { fpsSel._customWired = 1; fpsSel.addEventListener('change', () => fpsSel._syncCustomFps()); }
      syncCustomFps();
    }
    const sel = document.getElementById('exp-res');
    if (sel) {
      sel.innerHTML = '';
      const add = (val, label) => { const o = document.createElement('option'); o.value = val; o.textContent = label; sel.appendChild(o); };
      add(1, 'Same as project: ' + W + '×' + H);
      [2160, 1440, 1080, 720, 480, 360].forEach(t => {
        if (t < shortSide - 1) { const s = t / shortSide; add(s, t + 'p: ' + Math.round(W * s) + '×' + Math.round(H * s)); }
      });
      add('custom', 'Custom size…');
      const cf = document.getElementById('exp-custom-field');
      const cw = document.getElementById('exp-cw'), ch = document.getElementById('exp-ch');
      if (cw) cw.value = W;
      if (ch) ch.value = H;
      const syncCustom = () => {
        const on = sel.value === 'custom';
        if (cf) cf.classList.toggle('hidden', !on);
        if (on && cw && !cw.value) cw.value = W;
        if (on && ch && !ch.value) ch.value = H;
      };
      sel._syncCustom = syncCustom;
      if (!sel._customWired) { sel._customWired = 1; sel.addEventListener('change', () => sel._syncCustom()); }
      syncCustom();
    }
    const selLayer = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
    const rangeSel = document.getElementById('exp-range');
    if (rangeSel) {
      const clipOpt = [].find.call(rangeSel.options, o => o.value === 'clip');
      if (clipOpt) clipOpt.disabled = !selLayer;
      if (!selLayer && rangeSel.value === 'clip') rangeSel.value = 'whole';
    }
    expSoloId = null;
    bindSoloBtn();
    syncSoloBtn();
    expPrefsApply();
    syncExportFormat();
    document.getElementById('export-dialog').classList.remove('hidden');
    if (FM.popFrom) {
      if (FM._expPop) { FM._expPop(); FM._expPop = null; }
      const card = document.querySelector('#export-dialog .export-card');
      FM._expPop = FM.popFrom(card, document.getElementById('btn-export'));
    }
    checkExportAudioSupport();
    if (FM.exportCard) FM.exportCard.opened();
    FM.modalFocus(document.getElementById('export-dialog'), opener);
  }
  let _aacOK = null;
  FM.canEncodeAAC = async function () {
    if (_aacOK !== null) return _aacOK;
    if (typeof AudioEncoder === 'undefined') { _aacOK = false; return false; }
    try {
      const s = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 });
      _aacOK = !!(s && s.supported);
    } catch (e) { _aacOK = false; }
    return _aacOK;
  };
  FM._resetAacProbe = function () { _aacOK = null; };
  FM.projectHasAudio = function () {
    const ls = (FM.scene && FM.scene.layers) || [];
    return ls.some(l => {
      if (l.type !== 'video' || l.muted) return false;
      const m = FM.media && FM.media.get && FM.media.get(l.id);
      return !!m;
    });
  };
  const AAC_FORMATS = { mp4: 1, audiom4a: 1 };
  let _audioWarnSeq = 0;
  async function checkExportAudioSupport() {
    const seq = ++_audioWarnSeq;
    const box = document.getElementById('exp-noaudio-warn');
    if (!box) return false;
    box.classList.add('hidden'); box.textContent = '';
    if (!FM.projectHasAudio()) return false;
    const fmt = (document.getElementById('exp-format') || {}).value || 'mp4';
    if (!AAC_FORMATS[fmt]) return false;
    if (await FM.canEncodeAAC()) return false;
    if (seq !== _audioWarnSeq) return false;
    box.textContent = '';
    const b = document.createElement('b');
    b.textContent = 'This export will have no sound. ';
    box.appendChild(b);
    box.appendChild(document.createTextNode(
      'This browser cannot encode AAC audio. The picture will be fine. To keep the sound, open FreeMotion in Safari and export there.'));
    box.classList.remove('hidden');
    return true;
  }
  FM._checkExportAudioSupport = checkExportAudioSupport;
  let expSoloId = null, exportOpener = null;
  FM._exportSoloId = () => expSoloId;
  FM._setExportSoloId = (id) => { expSoloId = id || null; if (typeof syncSoloBtn === 'function') { try { syncSoloBtn(); } catch (e) {} } };
  FM._runExport = () => runExport();
  function syncSoloBtn() {
    const btn = document.getElementById('exp-solo-btn');
    const L = expSoloId ? FM.layerById(FM.scene, expSoloId) : null;
    if (!L) expSoloId = null;
    if (!btn) return;
    btn.textContent = L ? (L.name || L.type || 'Layer') : 'All layers';
    btn.classList.toggle('btn-accent', !!L);
    btn.title = L ? 'Exporting only "' + (L.name || L.type) + '". Press to change' : 'Export every layer. Press to isolate one';
    if (FM.exportCard) FM.exportCard.sync();
  }
  function bindSoloBtn() {
    const btn = document.getElementById('exp-solo-btn');
    if (!btn || btn._bound) return;
    btn._bound = 1;
    btn.addEventListener('click', () => {
      if (!FM.contextMenu) return;
      const r = btn.getBoundingClientRect();
      const items = [{ label: 'All layers', action: () => { expSoloId = null; syncSoloBtn(); } }, { sep: true }];
      FM.scene.layers.slice().reverse().forEach(l => {
        items.push({ label: (l.name || l.type || 'Layer'), action: () => { expSoloId = l.id; syncSoloBtn(); } });
      });
      if (items.length <= 2) { if (FM.toast) FM.toast('This project has no layers to isolate', 1800); return; }
      FM.contextMenu.show(Math.max(8, r.right - 230), r.bottom + 6, items, { from: r, opener: btn });
    });
  }
  FM._exportFps = function () {
    const sel = document.getElementById('exp-fps');
    const raw = sel ? sel.value : 'project';
    const proj = (FM.scene && FM.scene.project && FM.scene.project.fps) || 30;
    if (raw === 'project') return proj;
    if (raw === 'custom') {
      const el = document.getElementById('exp-fps-num');
      const typed = Math.round(parseFloat(el && el.value));
      return Math.max(1, Math.min(120, typed || proj));
    }
    return parseFloat(raw) || 30;
  };

  function hideExportDialog() {
    if (FM._expPop) { FM._expPop(); FM._expPop = null; }
    document.getElementById('export-dialog').classList.add('hidden');
    FM.modalFocus(document.getElementById('export-dialog'), null);
    FM._exportHome();
    if (FM.exportCard) FM.exportCard.closed();
  }
  FM._exportHome = function () {
    if (['export-dialog', 'export-overlay', 'export-ready'].some(id => { const n = document.getElementById(id); return n && !n.classList.contains('hidden'); })) return;
    if (FM.overlayOwnsScreen && FM.overlayOwnsScreen()) return;
    const a = document.activeElement;
    if (a && a !== document.body && a.getClientRects().length) return;
    const b = ['btn-export', 'm-export'].map(id => document.getElementById(id)).filter(n => n && n.getClientRects().length && !n.closest('[inert]'))[0];
    if (b) b.focus({ preventScroll: true });
  };
  function syncExportFormat() {
    const fmt = (document.getElementById('exp-format') || {}).value || 'mp4';
    const alphaOk = fmt === 'gif' || fmt === 'frames';
    const tField = document.getElementById('exp-transparent-field');
    const tCb = document.getElementById('exp-transparent');
    if (tField) tField.classList.toggle('hidden', !alphaOk);
    if (tCb) { tCb.disabled = !alphaOk; if (!alphaOk) tCb.checked = false; }
    const note = document.getElementById('exp-gif-note');
    if (note) note.classList.toggle('hidden', fmt !== 'gif');
    const qEl = document.getElementById('exp-quality');
    const qField = qEl && (qEl.closest('.field') || qEl.parentElement);
    if (qField) qField.classList.toggle('hidden', fmt !== 'mp4');
    const audioOnly = fmt === 'audio' || fmt === 'audiom4a';
    ['exp-res', 'exp-fps', 'exp-custom-field', 'exp-custom-fps', 'exp-transparent-field'].forEach(function (id) {
      const n = document.getElementById(id);
      const f = n && (n.classList.contains('field') ? n : (n.closest('.field') || n.parentElement));
      if (!f) return;
      if (audioOnly) { f.dataset.audioHid = '1'; f.classList.add('hidden'); }
      else if (f.dataset.audioHid) { delete f.dataset.audioHid; if (id !== 'exp-custom-field' && id !== 'exp-custom-fps' && id !== 'exp-transparent-field') f.classList.remove('hidden'); }
    });
    const go = document.getElementById('exp-go');
    if (go) go.textContent = fmt === 'gif' ? 'Export GIF' : (fmt === 'frames' ? 'Export frames'
      : (audioOnly ? 'Export audio' : (fmt === 'frame' ? 'Save frame' : 'Export MP4')));
    if (FM.exportCard) FM.exportCard.sync();
    checkExportAudioSupport();
  }
  FM._syncExportFormat = syncExportFormat;
  function exportRange() {
    const rangeEl = document.getElementById('exp-range');
    return exportSpan(rangeEl ? rangeEl.value : 'whole', true);
  }
  function exportSpan(v, speak) {
    const P = FM.scene.project;
    const say = (m, ms) => { if (speak && FM.toast) FM.toast(m, ms); };
    const selLayer = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
    if (v === 'clip' && !selLayer) say('Nothing selected: exporting the whole project', 2600);
    else if (v === 'clip') {
      const f = Math.max(0, selLayer.start), t = Math.min(P.duration, selLayer.start + selLayer.duration);
      if (!(t > f)) { say('That clip sits outside the project. Nothing to export', 2200); return { stop: true }; }
      return { from: f, to: t };
    }
    if (v === 'loop') {
      if (FM.hasLoopRegion && FM.hasLoopRegion()) {
        const lf = Math.max(0, Math.min(P.duration, +P.loopIn));
        const lt = Math.max(0, Math.min(P.duration, +P.loopOut));
        if (isFinite(lf) && isFinite(lt) && lt > lf) return { from: lf, to: lt };
      }
      say('No region marked: exporting the whole project', 2600);
    }
    return { from: null, to: null };
  }
  FM.exportRange = exportRange;
  FM.exportSpan = function (v) { return exportSpan(v, false); };
  async function runAudioOnlyExport(opts) {
    FM._exportingAudio = (FM._exportingAudio || 0) + 1;
    try { return await runAudioOnlyExportNow(opts); }
    finally { FM._exportingAudio = Math.max(0, (FM._exportingAudio || 1) - 1); }
  }
  async function runAudioOnlyExportNow(opts) {
    const wantM4A = opts && opts.m4a !== undefined
      ? !!opts.m4a
      : ((document.getElementById('exp-format') || {}).value) === 'audiom4a';
    const P = FM.scene.project;
    const range = (opts && opts.range) ? opts.range : exportRange();
    if (range.stop) return;
    const from = range.from == null ? 0 : range.from;
    const to = range.to == null ? (P.duration || 0) : range.to;
    if (!(to > from)) { if (FM.toast) FM.toast('Nothing to export: the range is empty'); return; }
    if (FM.toast) FM.toast('Mixing audio…', 1500);
    let mix = null;
    const sayWait = s => { if (FM.toast) FM.toast(s, 2500); };
    try { mix = await FM.exporter.buildAudioMix(FM.scene, from, to, sayWait); }
    catch (e) {
      console.warn('audio-only mix failed', e);
      if (FM.toast) FM.toast('The soundtrack could not be built, so no sound file was made. Try a shorter range', 6000);
      return;
    }
    if (!mix) {
      if (FM.toast) FM.toast('No audio to export: nothing in this range makes a sound', 3500);
      return;
    }
    const abuf = mix.audioBuffer || mix;
    let blob = null, ext = 'wav', fellBack = '';
    if (wantM4A && FM.exporter && FM.exporter.encodeM4A) {
      let r = null;
      try { r = await FM.exporter.encodeM4A(mix); }
      catch (e) { console.warn('m4a export failed', e); r = null; }
      if (r && r.blob) { blob = r.blob; ext = 'm4a'; }
      else fellBack = (r && r.reason) || 'failed';
    }
    if (!blob) {
      try { blob = FM.sfx && FM.sfx.encodeWav ? FM.sfx.encodeWav(abuf) : null; }
      catch (e) { console.warn('wav encode failed', e); blob = null; }
      ext = 'wav';
    }
    if (!blob) { if (FM.toast) FM.toast('Could not write the audio file'); return; }
    FM._lastAudioExport = { ext: ext, fellBack: fellBack, bytes: blob.size };
    const name = FM.storage._safeFileName(P.name, 'project');
    const fileName = name + '.' + ext;
    const card = { blob: blob, name: fileName, poster: null, width: 0, height: 0, fps: 0, seconds: to - from,
      audioOnly: ext === 'm4a' ? 'M4A' : 'WAV', fellBack: fellBack, hasAudio: true, audioMissing: (FM._lastAudioDrops || []).slice(),
      save: () => FM.exporter.deliver(blob, fileName) };
    const ready = (opts && typeof opts.onReady === 'function') ? opts.onReady : FM._showExportReady;
    if (ready) await ready(card);
    else await card.save();
  }
  FM._runAudioOnlyExport = runAudioOnlyExport;
  function exportSoloPrep(target) {
    const restore = FM.scene.layers.map(l => [l, l.solo]);
    const held = FM._exportSoloHeld || (FM._exportSoloHeld = new Map());
    restore.forEach(([l, v]) => { const h = held.get(l); if (h) h.n++; else held.set(l, { solo: v, n: 1 }); });
    FM.scene.layers.forEach(l => { l.solo = false; });
    target.solo = true;
    if (target.type === 'group' && FM.groupDescendants) FM.groupDescendants(target.id).forEach(l => { l.solo = true; });
    return restore;
  }
  FM._exportSoloPrep = exportSoloPrep;
  function exportSoloRestore(restore) {
    if (!restore || restore.back) return;
    restore.back = true;
    const held = FM._exportSoloHeld;
    restore.forEach(([l, v]) => {
      l.solo = v;
      const h = held && held.get(l);
      if (h && --h.n <= 0) held.delete(l);
    });
    if (held && !held.size && FM._exportSoloHeld === held) FM._exportSoloHeld = null;
  }
  let expWake = null;
  let expWakeFor = 0;
  function expWakeTake() {
    if (!expWakeFor || expWake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    let p;
    try { p = navigator.wakeLock.request('screen'); } catch (e) { return; }
    const mark = { pending: true };
    expWake = mark;
    Promise.resolve(p).then(function (l) {
      if (expWake !== mark || !expWakeFor) { if (expWake === mark) expWake = null; try { l.release(); } catch (e) {} return; }
      expWake = l;
      try { l.addEventListener('release', function () { if (expWake === l) expWake = null; }); } catch (e) {}
    }, function () { if (expWake === mark) expWake = null; });
  }
  function expWakeHold() {
    let mine = true;
    expWakeFor++; expWakeTake();
    return function () {
      if (!mine) return;
      mine = false;
      if (--expWakeFor > 0) return;
      const l = expWake;
      expWake = null;
      if (l && typeof l.release === 'function') { try { l.release(); } catch (e) {} }
    };
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') expWakeTake(); });
  async function runExport(sx) {
    sx = (sx && sx.fmSimple === true) ? sx : null;
    if (!sx) expPrefsSave();
    const opener = exportOpener || document.activeElement;
    let wakeOff = () => {};
    let alone = null;
    const readyCard = out => { wakeOff(); if (alone) { exportSoloRestore(alone); FM.requestRender(); } return FM._showExportReady(out, opener); };
    hideExportDialog();
    if (FM.audioFxLive && FM.audioFxLive.stopAudition) { try { FM.audioFxLive.stopAudition(); } catch (e) {} }
    if (!FM.scene.layers.length) { alert('Add some media first.'); return; }
    if (sx && sx.fmt === 'frame') {
      if (FM.snapshotPNG) FM.snapshotPNG({ scale: sx.scale, at: sx.at });
      else if (FM.toast) FM.toast('Frame capture unavailable');
      return;
    }
    if (!sx && ((document.getElementById('exp-format') || {}).value) === 'frame') {
      const _rv = (document.getElementById('exp-res') || {}).value;
      const _sc = (_rv && _rv !== 'custom') ? (parseFloat(_rv) || 1) : 1;
      if (FM.snapshotPNG) FM.snapshotPNG({ scale: _sc, soloId: expSoloId });
      else if (FM.toast) FM.toast('Frame capture unavailable');
      return;
    }
    const _fmt = sx ? (sx.fmt === 'audio' ? 'audio' : 'mp4') : ((document.getElementById('exp-format') || {}).value);
    if (_fmt === 'audio' || _fmt === 'audiom4a') {
      const _soloT = (!sx && expSoloId) ? FM.layerById(FM.scene, expSoloId) : null;
      const _soloR = _soloT ? exportSoloPrep(_soloT) : null;
      alone = _soloR;
      wakeOff = expWakeHold();
      const _aud = sx ? { m4a: !!sx.m4a, range: { from: sx.from, to: sx.to } } : {};
      try { await runAudioOnlyExport(Object.assign(_aud, { onReady: readyCard })); }
      finally { wakeOff(); if (_soloR) { exportSoloRestore(_soloR); FM.requestRender(); } }
      return;
    }
    const resVal = sx ? String(sx.scale) : document.getElementById('exp-res').value;
    const isCustom = resVal === 'custom';
    const scale = isCustom ? 1 : (parseFloat(resVal) || 1);
    const cwEl = document.getElementById('exp-cw'), chEl = document.getElementById('exp-ch');
    const clampDim = (v, fallback) => {
      const n = Math.round(parseFloat(v));
      return (isFinite(n) && n >= 16) ? Math.min(7680, n) : fallback;
    };
    const outW = isCustom ? clampDim(cwEl && cwEl.value, FM.scene.project.width) : 0;
    const outH = isCustom ? clampDim(chEl && chEl.value, FM.scene.project.height) : 0;
    const fps = sx ? sx.fps : FM._exportFps();
    const qEl = document.getElementById('exp-quality');
    const qf = sx ? (+sx.quality || 0.1) : ((qEl && parseFloat(qEl.value)) || 0.1);
    const P = FM.scene.project;
    const bpW = outW || (P.width * scale), bpH = outH || (P.height * scale);
    const bitrate = Math.min(80e6, Math.round(bpW * bpH * fps * qf));
    const rr = sx ? { from: sx.from, to: sx.to } : exportRange();
    if (rr.stop) { showExportDialog(); return; }
    let from = rr.from, to = rr.to;
    const overlay = document.getElementById('export-overlay');
    const bar = document.getElementById('export-bar');
    const status = document.getElementById('export-status-visual');
    const spoken = document.getElementById('export-status');
    let milestone = -1, lastStage = '', lastSpoken = 0;
    const exportStatus = (text, p, stage) => {
      status.textContent = text;
      const pct = Math.max(0, Math.min(100, Math.round((p || 0) * 100)));
      bar.setAttribute('aria-valuenow', String(pct));
      const step = Math.floor(pct / 10), now = performance.now();
      if (stage === undefined || pct === 100 || ((step !== milestone || stage !== lastStage) && now - lastSpoken >= 1000)) {
        if (spoken.textContent !== text) spoken.textContent = text;
        milestone = step; lastStage = stage; lastSpoken = now;
      }
    };
    exportStatus('Preparing…', 0);
    overlay.classList.remove('hidden');
    const waits = document.getElementById('export-ready');
    if (!waits || waits.classList.contains('hidden')) FM.modalFocus(overlay, opener);
    const away = () => { overlay.classList.add('hidden'); FM.modalFocus(overlay, null); FM._exportHome(); };
    wakeOff = expWakeHold();
    if (FM.playing) FM.pause();
    if (stillRun) {
      FM._exportCancel = false;
      bar.style.width = '0%'; exportStatus('Saving the frame first…', 0);
      while (stillRun && !FM._exportCancel) await Promise.race([stillRun.then(null, () => {}), new Promise(r => setTimeout(r, 100))]);
      if (FM._exportCancel) { away(); wakeOff(); return; }
    }
    const soloTarget = (!sx && expSoloId) ? FM.layerById(FM.scene, expSoloId) : null;
    let soloRestore = soloTarget ? exportSoloPrep(soloTarget) : null;
    alone = soloRestore;
    const fmt = sx ? (sx.fmt === 'gif' ? 'gif' : 'mp4') : ((document.getElementById('exp-format') || {}).value || 'mp4');
    const tCb = document.getElementById('exp-transparent');
    const transparent = !sx && !!(tCb && tCb.checked && (fmt === 'gif' || fmt === 'frames'));
    let tooBig = null;
    try {
      const expName = FM.storage._safeFileName(FM.scene.project.name, 'freemotion-export');
      const onProgress = (p, what, verbatim) => {
        bar.style.width = Math.round(p * 100) + '%';
        exportStatus(verbatim ? what : 'Encoding ' + what + '… ' + Math.round(p * 100) + '%', p, verbatim ? 'preparing' : what);
      };
      const noteEl = document.getElementById('export-note');
      if (noteEl) { noteEl.textContent = ''; noteEl.classList.add('hidden'); }
      const onNote = (text) => { if (FM._exportInfo) FM._exportInfo(text); };
      if (fmt === 'gif') {
        await FM.exporter.runGif({ scale, fps, from, to, name: expName, transparent, dither: true, outW, outH, onProgress, onReady: readyCard });
      } else if (fmt === 'frames') {
        await FM.exporter.runFrames({ scale, fps, from, to, name: expName, transparent, format: 'png', outW, outH, onProgress, onReady: readyCard });
      } else {
        await FM.exporter.runToEnd({ scale, fps, bitrate, name: expName, from, to, outW, outH, onProgress, onNote,
                                onReady: readyCard });
      }
      away();
    } catch (e) {
      away();
      if (e.message === 'NO_WEBCODECS') alert('Export needs the WebCodecs video encoder. Please open FreeMotion in Google Chrome.');
      else if (e.message === 'NO_VIDEO_CODEC') alert('This browser\u2019s video encoder does not support any of the H.264 settings FreeMotion can write, so an MP4 cannot be made here.\n\nChrome, Edge and Safari all work. If you are on Firefox or an older Android browser, try one of those, or export a GIF or a PNG sequence instead, which do not need the video encoder.');
      else if (e.message === 'VIDEO_TOO_BIG' && e.fmSize) tooBig = e.fmSize;
      else if (e.message === 'ENCODER_STALLED' && e.fmSize && e.fmSize.fitW > 0) tooBig = e.fmSize;
      else if (e.message === 'ENCODER_STALLED') alert('The video encoder on this device stopped answering during the export, so the file was not made.\n\nTry a smaller size, or close other tabs and export again.');
      else if (e.message === 'CANCELLED') { }
      else if (e.message === 'FRAMES_TOO_BIG' && e.fmOver === 'frames') alert('That PNG sequence would be ' + e.fmFrames + ' frames, and a PNG sequence holds at most ' + e.fmMax + '. Shorten the range or lower the frame rate and try again.');
      else if (e.message === 'FRAMES_TOO_BIG') alert('That PNG sequence is too large to build in memory. Shorten the range, lower the frame rate, or drop the resolution and try again.');
      else if (e.message === 'NO_ZIP_WRITER') alert('The frame-sequence exporter failed to load. Please hard-refresh and try again.');
      else if (e.fmKept >= e.fmOf / 100) FM.reportError('exporting a video', e, 'The export stopped at ' + Math.floor(e.fmKept / e.fmOf * 100) + '%, so the file is not made yet.\n\nThat part is saved. Press Export again with the same settings and it carries on from there.');
      else FM.reportError('exporting a video', e, 'The export stopped before it finished, and the file was not made.\n\nWorth trying: a shorter range, a lower resolution, or closing other tabs. Most export failures are the browser running out of memory.');
    } finally {
      wakeOff();
      if (soloRestore) { exportSoloRestore(soloRestore); FM.requestRender(); }
      bar.style.width = '0%';
      FM.seekVideosToTime();
    }
    if (tooBig) await offerSmallerMp4(tooBig, sx);
  }
  async function offerSmallerMp4(t, sx) {
    const was = t.w + '×' + t.h, fits = t.fitW + '×' + t.fitH;
    const say = t.stalled
      ? 'The video encoder on this device stopped answering during the ' + was + ' export, so the file was not made. The next size down is ' + fits + ' (same shape).'
      : was + ' is too big for an MP4 on this device. The largest it can make is ' + fits + ' (same shape).';
    if (sx || !FM.ask) { alert(say + '\n\nPick a smaller size and export again.'); return; }
    const go = await FM.ask({ title: t.stalled ? 'The export stopped' : 'Too big for an MP4', message: say + ' Export at that size?', ok: 'Export at ' + fits, cancel: 'Not now' });
    if (go !== true) return;
    const P = FM.scene.project, sel = document.getElementById('exp-res');
    const cw = document.getElementById('exp-cw'), ch = document.getElementById('exp-ch');
    const sized = v => Math.max(2, Math.round(v / 2) * 2);
    const rung = (sel && !t.custom) ? [].find.call(sel.options, o => {
      const s = parseFloat(o.value);
      return o.value !== 'custom' && s > 0 && sized(P.width * s) === t.fitW && sized(P.height * s) === t.fitH;
    }) : null;
    if (rung) sel.value = rung.value;
    else if (sel && cw && ch && [].some.call(sel.options, o => o.value === 'custom')) { sel.value = 'custom'; cw.value = t.fitW; ch.value = t.fitH; }
    else { alert(say + '\n\nPick a smaller size and export again.'); return; }
    if (FM.exportCard) { FM.exportCard.sync(); if (FM.exportCard.retry) FM.exportCard.retry(); await null; }
    return runExport();
  }
  function memoryLossWords(thinned) {
    const list = (thinned || []).filter(Boolean);
    const clips = list.filter(t => !t.gif), gifs = list.filter(t => t.gif);
    let s = '';
    if (clips.length) s += ' · fewer frames to fit memory: ' + clips.map(t => t.name + ' ' + t.effFps + ' fps').join(', ');
    if (gifs.length) s += ' · smaller to fit memory: ' + gifs.map(t => t.name + ' ' + t.w + '×' + t.h).join(', ');
    return s;
  }
  const readyNext = [];
  let readyUnder = null;
  function showExportReady(out, opener) {
    return new Promise(function (resolve) {
      const overlay = document.getElementById('export-ready');
      const prog = document.getElementById('export-overlay');
      if (!overlay) { out.save().then(resolve, resolve); return; }
      if (!overlay.classList.contains('hidden')) {
        readyNext.push(function () { showExportReady(out, opener).then(resolve); });
        const said = document.getElementById('export-status-visual');
        if (said && !out.audioOnly) said.textContent = 'Ready';
        return;
      }
      if (prog && !out.audioOnly) prog.classList.add('hidden');
      const poster = document.getElementById('xr-poster');
      if (poster && out.poster) {
        poster.width = out.poster.width; poster.height = out.poster.height;
        poster.getContext('2d').drawImage(out.poster, 0, 0);
        poster.classList.remove('hidden');
      } else if (poster) { poster.classList.add('hidden'); }
      const pv = poster && poster.parentElement;
      if (pv && pv.classList.contains('xr-preview')) pv.classList.toggle('hidden', !!out.audioOnly);

      document.getElementById('xr-name').textContent = out.name;
      const mb = (out.blob.size / 1e6);
      const secs = Math.round(out.seconds || 0);
      const mmss = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
      const AUDIO_WHY = {
        'all-suppressed': 'every audio layer is hidden or muted by solo',
        'mix-silent': 'every audio clip is muted or at zero volume',
        'mix-failed': 'the soundtrack could not be built',
        'aac-unavailable': 'this browser cannot encode AAC',
        'encode-failed': 'the audio encoder failed',
        'encode-empty': 'the audio encoder produced no sound at all',
        'all-unreadable': 'none of the audio clips could be read',
        'track-undecodable': 'the audio track in the file cannot be played',
      };
      const missing = out.audioMissing ? out.audioMissing.length : 0;
      const sound = out.audioDropped ? ('NO SOUND: ' + (AUDIO_WHY[out.audioDropped] || out.audioDropped))
                  : (out.hasAudio && missing) ? ('Sound: ' + missing + ' clip' + (missing === 1 ? '' : 's') + ' missing')
                  : out.hasAudio ? 'Sound ✓'
                  : 'no soundtrack';
      const shape = out.audioOnly
        ? out.audioOnly + (out.fellBack ? (out.fellBack === 'aac-unavailable' || out.fellBack === 'no-muxer' ? ', as this browser cannot encode M4A' : ', as the M4A encode failed') : '')
        : out.width + '×' + out.height + ' · ' + Math.round(out.fps) + ' fps';
      document.getElementById('xr-meta').textContent =
        (mb < 0.1 ? (Math.round(out.blob.size / 1000) + ' KB') : (mb.toFixed(1) + ' MB')) +
        ' · ' + mmss + ' · ' + shape +
        ' · ' + sound;
      const xrm = document.getElementById('xr-meta');
      if (xrm) xrm.classList.toggle('xr-nosound', !!out.audioDropped || (!!out.hasAudio && missing > 0));
      if (xrm) xrm.textContent += memoryLossWords(out.thinned);
      if (xrm && out.resumedPct > 0) {
        xrm.textContent += ' · picked up from ' + out.resumedPct + '%';
      }
      if (xrm && FM._fullLook && FM._fullLook() && FM.drawSignIn) FM.drawSignIn(xrm, '✓', 'check', 'fm-ic-sign xr-tick');

      const saveBtn = document.getElementById('xr-save');
      const discardBtn = document.getElementById('xr-discard');
      let done = false;
      function finish() {
        if (done) return; done = true;
        saveBtn.removeEventListener('click', onSave);
        discardBtn.removeEventListener('click', onDiscard);
        overlay.classList.add('hidden');
        FM.modalFocus(overlay, null);
        const was = readyUnder, there = was && was.dialog.isConnected && !was.dialog.classList.contains('hidden') && was.dialog.getClientRects().length ? was.dialog : null;
        const under = ['export-overlay', 'export-dialog'].map(id => document.getElementById(id)).filter(n => n && !n.classList.contains('hidden'))[0] || there;
        if (!readyNext.length) {
          readyUnder = null;
          if (under) FM.modalFocus(under, (under === there ? was.back : opener) || undefined);
          else FM._exportHome();
        }
        resolve();
        const next = readyNext.shift();
        if (next) Promise.resolve().then(next);
      }
      function onSave() {
        saveBtn.disabled = true;
        out.save().then(function (how) {
          if (how === 'cancelled') { saveBtn.disabled = false; return; }
          finish();
        }, function () { saveBtn.disabled = false; });
      }
      function onDiscard() { finish(); }
      saveBtn.disabled = false;
      saveBtn.addEventListener('click', onSave);
      discardBtn.addEventListener('click', onDiscard);
      const held = FM.modalFocus.held ? FM.modalFocus.held() : null;
      if (held && !readyUnder && !held.dialog.classList.contains('hidden')) readyUnder = held;
      const on = out.audioOnly && FM.overlayOwnsScreen && FM.overlayOwnsScreen() ? document.activeElement : null;
      overlay.classList.remove('hidden');
      FM.modalFocus(overlay, on || opener || document.activeElement);
      saveBtn.focus();
    });
  }
  FM._showExportReady = showExportReady;
  function setupTimelineResizer() {
    const rez = document.getElementById('tl-resizer');
    if (!rez) return;
    const root = document.documentElement;
    const isPhone = () => window.matchMedia('(max-width: 700px)').matches;
    const stageResized = () => {
      if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized();
      if (FM.refreshPreviewScale) FM.refreshPreviewScale();
    };

    const clampH = (h) => {
      const vh = window.innerHeight;
      if (FM.pcLine && FM.pcLine()) {
        const lo = Math.max(152, Math.min(window.innerWidth >= 1264 ? 220 : 260, Math.round(vh * 0.46)));
        return Math.max(lo, Math.min(Math.max(lo, vh - 240), h));
      }
      const ceil = vh >= 504 ? Math.round(vh * 0.72) : Math.max(150, Math.round(vh * 0.46));
      return Math.max(150, Math.min(ceil, h));
    };
    FM.clampTimelineH = clampH;
    const bandH = () => {
      const inline = parseInt(root.style.getPropertyValue('--tl-h'), 10);
      if (inline) return inline;
      const tp = document.getElementById('timeline-panel');
      const h = tp ? Math.round(tp.getBoundingClientRect().height) : 0;
      return h || 232;
    };
    FM._bandH = bandH;
    let saved = 0;
    try { saved = parseInt(localStorage.getItem('fm_tl_h') || '', 10) || 0; } catch (_) {}
    if (saved && !isPhone()) root.style.setProperty('--tl-h', clampH(saved) + 'px');
    const STICK244 = 9;
    let snapFlashed = false;
    const flashDivider = () => {
      if (snapFlashed) return;
      snapFlashed = true;
      const p = document.getElementById('inspector-panel');
      if (!p) return;
      p.classList.remove('am-snap'); void p.offsetWidth; p.classList.add('am-snap');
      setTimeout(() => p.classList.remove('am-snap'), 420);
    };
    const amHeightNow = () => parseInt(getComputedStyle(root).getPropertyValue('--am-h'), 10) || 0;
    const bandMoved = () => {
      try { if (FM.fxSheetReplace) FM.fxSheetReplace(); } catch (_) {}
      try { if (FM.fitBarsTogether) FM.fitBarsTogether(); } catch (_) {}
      try { if (FM.canvasPairFollow) FM.canvasPairFollow(); } catch (_) {}
      document.querySelectorAll('.pop-card').forEach(c => { try { if (c._popPlace && c.getClientRects().length) c._popPlace(); } catch (_) {} });
    };
    const amSheetFollow = bandMoved;
    FM.tlBandResized = () => {
      try { if (document.body.classList.contains('am-floating') && FM.clampAddMenuH) { const h = amHeightNow(), c = FM.clampAddMenuH(h); if (c !== h) root.style.setProperty('--am-h', c + 'px'); } } catch (_) {}
      try { stageResized(); } catch (_) {}
      bandMoved();
    };

    let dragging = false, startY = 0, startH = 0;
    rez.addEventListener('pointerdown', (e) => {
      if (isPhone()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true; startY = e.clientY; snapFlashed = false;
      const panel = document.getElementById('timeline-panel');
      startH = panel ? panel.getBoundingClientRect().height : 232;
      document.body.classList.add('tl-resizing');
      try { rez.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    rez.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(); return; }
      const want = clampH(startH + (startY - e.clientY));
      const amH = document.body.classList.contains('am-floating') ? amHeightNow() : 0;
      if (amH && want >= amH) {
        flashDivider();
        if (want <= amH + STICK244) { root.style.setProperty('--tl-h', amH + 'px'); return; }
        if (FM.dropAddMenuFloat) FM.dropAddMenuFloat();
      }
      root.style.setProperty('--tl-h', want + 'px');
      stageResized();
      amSheetFollow();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; document.body.classList.remove('tl-resizing');
      const cur = parseInt(root.style.getPropertyValue('--tl-h'), 10);
      try { if (cur) localStorage.setItem('fm_tl_h', cur); } catch (_) {}
      amSheetFollow();
    };
    rez.addEventListener('pointerup', end);
    rez.addEventListener('pointercancel', end);
    const amRez = document.getElementById('am-resizer');
    if (amRez) {
      const STICK = STICK244;
      const amFloor = () => bandH();
      const amClamp = (h) => {
        const vh = window.innerHeight;
        const below = parseInt(root.style.getPropertyValue('--am-bottom'), 10) || 0;
        const ceil = Math.max(200, vh - below - (amRez.offsetHeight || 9));
        return Math.max(amFloor(), Math.min(ceil, h));
      };
      FM.clampAddMenuH = amClamp;
      let amDrag = false, amStartY = 0, amStartH = 0, amStuck = 0;
      const amPinSlot = () => {
        const p = document.getElementById('inspector-panel');
        if (!p) return;
        const r = p.getBoundingClientRect();
        if (!r.width || !r.height) return;
        root.style.setProperty('--am-left', Math.round(r.left) + 'px');
        root.style.setProperty('--am-width', Math.round(r.width) + 'px');
        root.style.setProperty('--am-bottom', Math.round(window.innerHeight - r.bottom) + 'px');
      };
      const amRepin = () => {
        if (!document.body.classList.contains('am-floating')) return;
        const p = document.getElementById('inspector-panel');
        if (!p) return;
        document.body.classList.remove('am-floating');
        amPinSlot();
        document.body.classList.add('am-floating');
      };
      FM._amRepin = amRepin;
      window.addEventListener('resize', amRepin);

      amRez.addEventListener('pointerdown', (e) => {
        if (isPhone()) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        amDrag = true; amStartY = e.clientY; amStuck = 0; snapFlashed = false;
        const p = document.getElementById('inspector-panel');
        amStartH = p ? p.getBoundingClientRect().height : amFloor();
        amPinSlot();
        document.body.classList.add('am-resizing');
        try { amRez.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      amRez.addEventListener('pointermove', (e) => {
        if (!amDrag) return;
        if (e.pointerType === 'mouse' && e.buttons === 0) { amEnd(); return; }
        const want = amStartH + (amStartY - e.clientY);
        const floor = amFloor();
        if (want >= floor) {
          amStuck = 0;
          root.style.setProperty('--am-h', amClamp(want) + 'px');
          document.body.classList.add('am-floating');
          stageResized();
          amSheetFollow();
        } else {
          amStuck = floor - want;
          root.style.setProperty('--am-h', floor + 'px');
          flashDivider();
          if (amStuck > STICK) {
            document.body.classList.remove('am-floating');
            root.style.setProperty('--tl-h', clampH(floor - (amStuck - STICK)) + 'px');
            stageResized();
          }
          amSheetFollow();
        }
      });
      const amEnd = () => {
        if (!amDrag) return;
        amDrag = false;
        document.body.classList.remove('am-resizing');
        try { const tl = parseInt(root.style.getPropertyValue('--tl-h'), 10); if (tl) localStorage.setItem('fm_tl_h', tl); } catch (_) {}
      };
      amRez.addEventListener('pointerup', amEnd);
      amRez.addEventListener('pointercancel', amEnd);
      FM.dropAddMenuFloat = function () {
        document.body.classList.remove('am-floating');
        root.style.removeProperty('--am-h');
        ['--am-left', '--am-width', '--am-bottom'].forEach(v => root.style.removeProperty(v));
        amSheetFollow();
      };
      window.addEventListener('resize', () => {
        if (isPhone()) { FM.dropAddMenuFloat(); return; }
        if (!document.body.classList.contains('am-floating')) return;
        const h = amHeightNow(), c = amClamp(h);
        if (c !== h) root.style.setProperty('--am-h', c + 'px');
        amSheetFollow();
      });
      FM.syncAddMenuFloat = function () {
        if (!document.body.classList.contains('am-floating')) return;
        if (!isPhone()) return;
        FM.dropAddMenuFloat();
        stageResized();
      };
    }
    window.addEventListener('resize', () => { stageResized(); });
    window.addEventListener('resize', () => {
      if (isPhone()) return;
      const cur = bandH();
      if (cur) { const c = clampH(cur); if (c !== cur) root.style.setProperty('--tl-h', c + 'px'); }
    });
  }

  function init() {
    if (FM.settings) FM.settings.init();
    canvas = document.getElementById('preview');
    canvas.__fmKeep = true;
    ctx = canvas.getContext('2d');
    readoutEl = document.getElementById('time-readout');
    dropHint = document.getElementById('drop-hint');
    watchClapper();
    if (FM.editor && FM.editor.onChange) FM.editor.onChange(hintWords);
    setupTimelineResizer();
    readoutEl.style.cursor = 'pointer';
    readoutEl.title = 'Tap: play / pause · double-click: type a time · hold: loop playback on/off';
    if (!document.getElementById('time-readout-how')) {
      const how = document.createElement('span');
      how.id = 'time-readout-how'; how.hidden = true;
      how.textContent = 'Tap: play / pause · double-click: type a time · hold: loop playback on/off';
      document.body.appendChild(how);
    }
    readoutEl.setAttribute('aria-describedby', 'time-readout-how');
    let tcTapTimer = null;
    let tcLp = null, tcLpFired = false, tcDown = null;
    readoutEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      tcDown = { x: e.clientX, y: e.clientY }; tcLpFired = false;
      clearTimeout(tcLp);
      tcLp = setTimeout(() => {
        tcLp = null; tcLpFired = true;
        if (tcTapTimer) { clearTimeout(tcTapTimer); tcTapTimer = null; }
        FM.loop = !FM.loop;
        if (typeof syncLoopUI === 'function') syncLoopUI();
        if (FM.toast) FM.toast(FM.loop ? 'Looped playback ON' : 'Looped playback off', 1400);
      }, 550);
    });
    readoutEl.addEventListener('pointermove', (e) => { if (tcDown && Math.hypot(e.clientX - tcDown.x, e.clientY - tcDown.y) > 8) { clearTimeout(tcLp); tcLp = null; } });
    const tcLpEnd = () => { clearTimeout(tcLp); tcLp = null; tcDown = null; };
    readoutEl.addEventListener('pointerup', tcLpEnd);
    readoutEl.addEventListener('pointercancel', tcLpEnd);
    readoutEl.addEventListener('click', () => {
      if (tcLpFired) { tcLpFired = false; return; }
      if (tcTapTimer) return;
      if (FM.playing) {
        FM.pause();
        tcTapTimer = setTimeout(() => { tcTapTimer = null; }, 240);
        return;
      }
      tcTapTimer = setTimeout(() => { tcTapTimer = null; if (FM.togglePlay) FM.togglePlay(); }, 240);
    });
    const headTap = document.getElementById('tl-headtap');
    if (headTap) {
      let hLp = null, hFired = false, hDown = null, hPressT = null;
      const hEnd = () => { clearTimeout(hLp); hLp = null; hDown = null; };
      headTap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        hPressT = null;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        hDown = { x: e.clientX, y: e.clientY }; hFired = false;
        hPressT = FM.playing ? FM.time : null;
        clearTimeout(hLp);
        hLp = setTimeout(() => { hLp = null; hFired = true; if (FM.setThumbnailFrame) FM.setThumbnailFrame(); }, 550);
      });
      headTap.addEventListener('pointermove', (e) => { if (hDown && Math.hypot(e.clientX - hDown.x, e.clientY - hDown.y) > 8) { clearTimeout(hLp); hLp = null; } });
      headTap.addEventListener('pointerup', hEnd);
      headTap.addEventListener('pointercancel', hEnd);
      headTap.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const pressT = hPressT; hPressT = null;
        if (hFired) { hFired = false; return; }
        const CMx = FM.collab && FM.collab.comments;
        const cmAt = CMx && CMx.installed && CMx.installed() && CMx.atHead ? CMx.atHead() : null;
        if (cmAt) { CMx.open({ at: cmAt }); return; }
        if (FM.toggleMarkerAtPlayhead) FM.toggleMarkerAtPlayhead(pressT);
      });
      headTap.title = 'Tap: add or remove a benchmark here · hold: set this frame as the project thumbnail';
    }
    readoutEl.addEventListener('dblclick', () => {
      if (tcTapTimer) { clearTimeout(tcTapTimer); tcTapTimer = null; }
      const input = document.createElement('input');
      input.className = 'time-edit'; input.type = 'text'; input.value = FM.time.toFixed(2);
      readoutEl.style.display = 'none'; readoutEl.parentNode.insertBefore(input, readoutEl);
      const done = () => { if (!input.parentNode) return; const v = parseFloat(input.value); if (!isNaN(v)) { FM.pause(); FM.setTime(Math.max(0, Math.min(FM.scene.project.duration, v))); } input.remove(); readoutEl.style.display = ''; updateReadout(); };
      input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') done(); else if (ev.key === 'Escape') { input.remove(); readoutEl.style.display = ''; } });
      input.addEventListener('blur', done);
      input.focus(); input.select();
    });

    resizeCanvas();
    FM.timeline.init();
    FM.inspector.init();
    FM.canvasEdit.init();
    if (FM.drawTools) FM.drawTools.init();
    refreshAll();
    if (FM.history) FM.history.reset();
    if (FM.storage && FM.storage.clipBack) FM.storage.clipBack();
    if (FM.storage) FM.storage.load().then(restored => {
      if (restored && FM.history) FM.history.reset();
      if (FM.home) {
        FM.home.init();
        let lastView = null; try { lastView = localStorage.getItem('fm.view'); } catch (e) {}
        const firstLoad = window.FM_FIRST_LOAD !== false;
        if (firstLoad || !(restored && lastView === 'editor')) FM.home.open();
        const wanted = FM.storage.wanted ? FM.storage.wanted() : null;
        if (wanted && !firstLoad && !restored && lastView === 'editor') FM.home._openProject(wanted);
        if (FM.storage.sayLost) FM.storage.sayLost();
      }
      window.FM_LANDED = true;
      FM._warnOversizeAfterLanding(restored);
      if (FM.collab && FM.collab.ui && FM.collab.ui.afterBoot) { try { FM.collab.ui.afterBoot(); } catch (e) {} }
      if (FM.mediaLib) { FM.mediaLib.backfill(); FM.mediaLib.repairBackfilled(); FM.mediaLib.repairMisfiledVideos(); }
      if (FM.projects) FM.projects.pruneOrphans();
    }).catch(err => {
      try { console.error('FreeMotion: project load failed', err); } catch (e) {}
      if (FM.home) { try { FM.home.init(); FM.home.open(); } catch (e) {} }
      window.FM_LANDED = true;
      if (FM.collab && FM.collab.ui && FM.collab.ui.markBooted) { try { FM.collab.ui.markBooted(); } catch (e) {} }
      if (FM.toast) setTimeout(() => {
        const hs = document.getElementById('home-screen');
        const up = !!hs && !hs.classList.contains('hidden') && getComputedStyle(hs).display !== 'none';
        FM.toast(up ? 'That project could not be opened. You are back at your projects'
                    : 'That project could not be opened. Reload the app to get back to your projects.', 6000);
      }, 600);
      if (FM.mediaLib) { try { FM.mediaLib.backfill(); FM.mediaLib.repairBackfilled(); FM.mediaLib.repairMisfiledVideos(); } catch (e) {} }
    });
    else window.FM_LANDED = true;
    const brandEl = document.querySelector('#topbar .brand');
    if (brandEl) brandEl.addEventListener('click', (e) => { if (e.target.classList.contains('ver')) return; if (FM.home) FM.home.open(); });
    const backBtn = document.getElementById('btn-back');
    if (backBtn) backBtn.addEventListener('click', () => {
      if (FM.groupContext && FM.exitGroup) { FM.exitGroup(); return; }
      if (FM.home) FM.home.open();
    });
    const cornerBtn = document.getElementById('btn-back-corner'), stageEl = document.getElementById('stage');
    if (cornerBtn && stageEl && backBtn) {
      const CORNER_OFF_BODY = ['home-open', 'set-open', 'add-open', 'cc-open', 'collab-card-open', 'text-editing', 'drawing'];
      const CORNER_OFF_IDS = ['export-dialog', 'export-overlay', 'canvas-dialog', 'fx-browser', 'afx-browser', 'el-browser'];
      const cornerOff = () => {
        const b = document.body.classList;
        if (CORNER_OFF_BODY.some(c => b.contains(c))) return true;
        if (CORNER_OFF_IDS.some(id => { const d = document.getElementById(id); return !!d && !d.classList.contains('hidden'); })) return true;
        if (document.fullscreenElement) return true;
        if (getComputedStyle(cornerBtn).display === 'none') return true;
        if (FM.fxSheetOpen && FM.fxSheetOpen()) return true;
        if (FM.toolOwnsCanvas && FM.toolOwnsCanvas()) return true;
        return !!(FM.overlayOwnsScreen && FM.overlayOwnsScreen());
      };
      cornerBtn.addEventListener('click', () => { if (!cornerOff()) backBtn.click(); });
      const fine = window.matchMedia('(min-width: 701px) and (hover: hover) and (pointer: fine)');
      let lit = false;
      const light = (v) => {
        if (v === lit) return;
        lit = v; cornerBtn.classList.toggle('is-on', v);
        if (v) stageEl.style.setProperty('--cb-right', (cornerBtn.offsetLeft + cornerBtn.offsetWidth) + 'px');
        stageEl.classList.toggle('cb-lit', v);
      };
      stageEl.addEventListener('mousemove', (e) => {
        if (!fine.matches || (e.buttons && !lit)) { light(false); return; }
        const r = stageEl.getBoundingClientRect();
        const inCorner = e.clientX - r.left < 180 && e.clientY - r.top < 120;
        light(inCorner && !cornerOff());
      }, { passive: true });
      stageEl.addEventListener('mouseleave', () => light(false));
      FM._cornerBack = { lit: () => lit, off: cornerOff };
    }
    const fileInput = document.getElementById('file-input');
    document.getElementById('btn-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => { handleFiles(Array.from(fileInput.files)); fileInput.value = ''; });
    fileInput.addEventListener('cancel', () => { FM._wantAudioOnly = false; });
    const txtBtn = document.getElementById('btn-add-text');
    if (txtBtn) txtBtn.addEventListener('click', () => FM.addTextLayer());
    const addBtn = document.getElementById('btn-add-layer');
    if (addBtn) addBtn.addEventListener('click', () => {
      const r = addBtn.getBoundingClientRect();
      const items = [
        { label: 'Rectangle', action: () => FM.addShapeLayer && FM.addShapeLayer('rect') },
        { label: 'Ellipse', action: () => FM.addShapeLayer && FM.addShapeLayer('ellipse') },
        { label: 'Camera', action: () => FM.addCameraLayer && FM.addCameraLayer() },
        { label: 'Adjustment layer', action: () => FM.addAdjustmentLayer && FM.addAdjustmentLayer() },
        { label: 'Controller (rig control)', action: () => FM.addNullLayer && FM.addNullLayer() },
      ];
      if (FM.contextMenu) FM.contextMenu.show(r.left, r.bottom + 4, items);
    });
    const capBtn = document.getElementById('btn-captions');
    if (capBtn) capBtn.addEventListener('click', () => FM.addCaptionLayer());
    document.getElementById('btn-export').addEventListener('click', () => {
      const dlg = document.getElementById('export-dialog');
      if (dlg && !dlg.classList.contains('hidden')) { hideExportDialog(); return; }
      showExportDialog();
    });
    ['btn-notes', 'm-notes'].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', () => { if (FM.notepad) (FM.notepad.toggle || FM.notepad.open)(); });
    });
    FM.showExportDialog = showExportDialog;
    FM.hideExport = function () { const d = document.getElementById('export-dialog'); if (d && !d.classList.contains('hidden')) hideExportDialog(); };
    FM.exportSimple = function (o) { return showExportDialog(Object.assign({}, o, { fmSimple: true })); };
    document.querySelectorAll('#btn-help, #m-help').forEach((b) => {
      b.addEventListener('click', () => { if (FM.shortcuts) FM.shortcuts.toggle(); });
    });
    const fitBtn = document.getElementById('btn-fit');
    if (fitBtn) fitBtn.addEventListener('click', () => FM.fitToContent());
    const onionBtn = document.getElementById('btn-onion');
    if (onionBtn) onionBtn.addEventListener('click', () => {
      FM.onionSkin = !FM.onionSkin; onionBtn.classList.toggle('active', FM.onionSkin); render();
      if (FM.toast) FM.toast(FM.onionSkin ? 'Onion skin on' : 'Onion skin off', 1500);
    });
    const snapBtn = document.getElementById('btn-snapshot');
    if (snapBtn) snapBtn.addEventListener('click', () => FM.snapshotPNG());
    const saveProjBtn = document.getElementById('btn-save-proj');
    if (saveProjBtn) saveProjBtn.addEventListener('click', () => { if (FM.storage && FM.storage.exportFile) FM.storage.exportFile(); });
    const openProjBtn = document.getElementById('btn-open-proj');
    if (openProjBtn) openProjBtn.addEventListener('click', () => { if (FM.storage && FM.storage.importFile) FM.storage.importFile(); });
    const parentBtn = document.getElementById('btn-parent');
    if (parentBtn) parentBtn.addEventListener('click', () => {
      const sel = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; if (!sel) return;
      const r = parentBtn.getBoundingClientRect();
      FM.openParentPicker(sel, Math.max(8, r.right - 220), r.bottom + 4, { from: r, opener: parentBtn });
    });
    const markRegionIn = () => { const P = FM.scene.project; if (FM.time >= (P.duration || 0) - 0.01) { if (FM.toast) FM.toast('Move the playhead back from the end first.'); return; } P.loopIn = FM.time; if (P.loopOut != null && P.loopOut <= P.loopIn) P.loopOut = null; FM.timeline.rebuild(); if (FM.history) FM.history.commit(); };
    const markRegionOut = () => { const P = FM.scene.project; if (FM.time <= 0.01) { if (FM.toast) FM.toast('Move the playhead past the start first.'); return; } P.loopOut = FM.time; if (P.loopIn != null && P.loopIn >= P.loopOut) P.loopIn = null; FM.timeline.rebuild(); if (FM.history) FM.history.commit(); };
    const clearRegion = () => { const P = FM.scene.project; if (P.loopIn == null && P.loopOut == null) return; P.loopIn = null; P.loopOut = null; FM.timeline.rebuild(); if (FM.history) FM.history.commit(); };
    FM.layerMoreItems = function (sel) {
      const items = [];
      items.push({ label: 'Ask & Edit…', action: () => FM.aiChat && FM.aiChat.askAbout(sel.id) });
      items.push({ sep: true });
      const snd = !!(FM.soundOnly && FM.soundOnly(sel));
      const lk = !!sel.locked;
      if (!snd) {
        items.push({ label: 'Flip Horizontally', checked: !!sel.flipH, disabled: lk, action: () => FM.flipLayer(sel, 'h') });
        items.push({ label: 'Flip Vertically', checked: !!sel.flipV, disabled: lk, action: () => FM.flipLayer(sel, 'v') });
        if (sel.type !== 'group' && sel.type !== 'null') {
          items.push({ label: 'Fit Composition Area', disabled: lk, action: () => FM.fitLayer(sel, 'fit') });
          items.push({ label: 'Fill Composition Area', disabled: lk, action: () => FM.fitLayer(sel, 'fill') });
          items.push({ label: 'Stretch to Composition Area', disabled: lk, action: () => FM.fitLayer(sel, 'stretch') });
        }
      }
      if (!snd || sel.blendMode === 'mask-include') items.push({ label: 'Create Clipping Mask', checked: sel.blendMode === 'mask-include', disabled: lk, action: () => FM.toggleClippingMask(sel) });
      if (sel.type === 'shape' && sel.shape !== 'path') {
        items.push({ label: 'Flatten to One Outline: Coming Soon', action: () => {
          if (FM.toast) FM.toast('Coming soon', 1600);
        } });
      }
      if (sel.type === 'video' && !snd) items.push({ label: 'Extract Audio', disabled: lk, action: () => FM.extractAudio(sel) });
      const cs = FM.canvasSizeOf(sel), CL = FM.collab;
      if (cs) items.push({ label: 'Set Canvas to ' + cs.w + ' × ' + cs.h, disabled: lk || (cs.w === FM.scene.project.width && cs.h === FM.scene.project.height) || !!(CL && CL.active && CL.readOnly && CL.readOnly()), action: () => FM.canvasToLayer(sel) });
      if (FM.media && FM.media.get && FM.media.get(sel.id)) items.push({ label: 'Media Info', action: () => FM.mediaInfo.show(sel) });
      items.push({ swatchLabel: 'Layer Colour Tag', swatches: ['#ff2d1e', '#e0245e', '#ff8b3d', '#ffd93d', '#2bd9c7', '#3d7bff', '#9b5cff'], current: sel.labelColor || null, onPick: (hex) => FM.setLayerLabel(FM.layerById(FM.scene, sel.id) || sel, hex) });
      return items;
    };
    FM.cogTurn = function (btn) {
      const ic = btn && btn.querySelector('svg');
      if (!ic) return;
      if (ic.getAnimations) { ic.getAnimations().forEach(a => { try { a.cancel(); } catch (e) {} }); }
      ic.classList.remove('cog-turn');
      void btn.offsetWidth;
      ic.classList.add('cog-turn');
      const tok = ic._cogTok = (ic._cogTok || 0) + 1;
      const off = function () { if (ic._cogTok === tok) ic.classList.remove('cog-turn'); };
      const mine = ic.getAnimations ? ic.getAnimations().filter(a => a.animationName === 'cog-turn') : [];
      if (!mine.length) { off(); return; }
      mine.forEach(a => a.finished.then(off, off));
    };
    const setBtn = document.getElementById('btn-settings');
    if (setBtn) setBtn.addEventListener('click', () => {
      FM.cogTurn(setBtn);
      if (FM.settings && FM.settings.isOpen && FM.settings.isOpen()) { FM.settings.close(); return; }
      {
        const dlgUp = document.getElementById('canvas-dialog');
        if (dlgUp && !dlgUp.classList.contains('hidden')) { const c = document.getElementById('cv-cancel'); if (c) c.click(); else dlgUp.classList.add('hidden'); return; }
      }
      const inProject = !(FM.home && FM.home.isOpen && FM.home.isOpen());
      const cv = document.getElementById('btn-canvas');
      if (inProject && cv) {
        FM.settings = FM.settings || {};
        FM.settings.lastCanvasOpener = setBtn;
        cv.click();
        return;
      }
      if (FM.settings && FM.settings.open) FM.settings.open();
      else if (FM.toast) FM.toast('Settings unavailable');
    });
    const appBar = document.getElementById('cv-app-bar');
    if (appBar) appBar.addEventListener('click', () => {
      const dlg = document.getElementById('canvas-dialog');
      if (FM.settings && FM.settings.open) FM.settings.open({ fromCog: true });
      if (FM._cvLeave) FM._cvLeave(); else if (FM.closeCanvasDialog) FM.closeCanvasDialog(); else if (dlg) dlg.classList.add('hidden');
    });
    const prateEl = document.getElementById('preview-rate');
    if (prateEl) prateEl.addEventListener('change', () => FM.setPreviewRate(parseFloat(prateEl.value) || 1));
    const guidesBtn = document.getElementById('btn-guides');
    if (guidesBtn) guidesBtn.addEventListener('click', () => { FM.showGuides = !FM.showGuides; guidesBtn.classList.toggle('active', FM.showGuides); render(); });
    const groupBtn = document.getElementById('btn-group');
    if (groupBtn) groupBtn.addEventListener('click', () => { if (FM.groupSelection) FM.groupSelection(); });
    const maskGrpBtn = document.getElementById('btn-maskgroup');
    if (maskGrpBtn) maskGrpBtn.addEventListener('click', () => { if (FM.groupSelection) FM.groupSelection({ mask: true }); });
    const undoBtn = document.getElementById('btn-undo'), redoBtn = document.getElementById('btn-redo');
    if (undoBtn) undoBtn.addEventListener('click', () => FM.stepPressed(-1));
    if (redoBtn) redoBtn.addEventListener('click', () => FM.stepPressed(1));
    const moreLayerBtn = document.getElementById('btn-more-layer');
    if (moreLayerBtn) moreLayerBtn.addEventListener('click', () => {
      const L = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
      if (!L || !FM.contextMenu || !FM.layerMenuItems) return;
      const r = moreLayerBtn.getBoundingClientRect();
      FM.contextMenu.show(Math.max(8, r.right - 230), r.bottom + 6, FM.layerMenuItems(L), { from: r, opener: moreLayerBtn });
    });
    const layerMenuBtn = document.getElementById('btn-layermenu');
    if (layerMenuBtn) layerMenuBtn.addEventListener('click', () => {
      if (!FM.contextMenu) return;
      const r = layerMenuBtn.getBoundingClientRect();
      const hasSel = !!FM.scene.selectedId;
      const hasClip = !!(FM.clipboard && FM.clipboard.length);
      const hasStyle = !!(FM.clipboard && FM.clipboard[0] && FM.clipboard[0].snapshot);
      const selN = FM.selectionIds ? FM.selectionIds().length : 0;
      const openPastePos = () => {
        const mkThumb = (L) => FM.thumbOf(L, 'ctx-thumb');
        const mkGlyph = (g, name) => { const s = document.createElement('span'); s.className = 'ctx-thumb ctx-thumb-glyph'; const d = name && FM.drawnIcon ? FM.drawnIcon(name) : null; if (d) { s.appendChild(d); s.setAttribute('data-em', name); } else s.textContent = g; return s; };
        const items = [{ label: 'On top', iconEl: mkGlyph('⤒', 'top'), action: () => FM.pasteClipboard(0) }];
        FM.scene.layers.forEach((L, i) => items.push({ label: 'Above: ' + (L.name || L.type || 'layer'), iconEl: mkThumb(L), action: () => FM.pasteClipboard(i) }));
        items.push({ label: 'At the bottom', iconEl: mkGlyph('⤓', 'bottom'), action: () => FM.pasteClipboard(FM.scene.layers.length) });
        FM.contextMenu.show(Math.max(8, r.right - 240), r.bottom + 4, items, { right: r.right, above: r.top, from: r, opener: layerMenuBtn });
      };
      FM.contextMenu.show(Math.max(8, r.right - 200), r.bottom + 4, [
        { label: 'Select all layers', action: () => { if (FM.selectAll) FM.selectAll(); } },
        { sep: true },
        { label: 'Copy selected', disabled: !hasSel, action: () => { if (FM.copySelection) FM.copySelection(); } },
        { label: (selN > 1 ? 'Duplicate ' + selN + ' layers' : 'Duplicate selected'), disabled: !hasSel, action: () => FM.duplicateSelection() },
        { label: 'Paste on timeline', disabled: !hasClip, action: () => { if (FM.pasteClipboard) FM.pasteClipboard(); }, arrow: hasClip, arrowTitle: 'Choose where to paste', arrowAction: openPastePos },
        { label: 'Paste look…', disabled: !(hasSel && hasStyle), action: () => { if (FM.openPasteStyle) FM.openPasteStyle(); } },
        { sep: true },
        { label: 'Save as element…', disabled: !hasSel, action: () => FM.saveElementPrompt() },
      ], { right: r.right, above: r.top, from: r, opener: layerMenuBtn, up: window.innerWidth > 700 });
    });
    const amFitBtn = document.getElementById('btn-amfit');
    const viewBar = document.getElementById('view-bar');
    if (amFitBtn && viewBar) {
      const AMFIT_VIEW_SVG = amFitBtn.innerHTML;
      const AMFIT_STOP_SVG = '<svg viewBox="0 0 24 24" class="tco" fill="currentColor"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/></svg>';
      const setReviewIcon = (active) => {
        if (amFitBtn.classList.contains('reviewing') === !!active) return;
        amFitBtn.classList.toggle('reviewing', !!active);
        amFitBtn.innerHTML = active ? AMFIT_STOP_SVG : AMFIT_VIEW_SVG;
        amFitBtn.title = active ? 'Stop review play' : 'View options (grid · camera · zoom) · hold to review-play';
      };
      FM.syncReviewButton = () => setReviewIcon(!!FM._reviewing);
      let vbLp = null, vbLpFired = false, vbDown = null;
      amFitBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        vbDown = { x: e.clientX, y: e.clientY }; vbLpFired = false;
        clearTimeout(vbLp);
        vbLp = setTimeout(() => {
          vbLp = null; vbLpFired = true;
          if (navigator.vibrate) { try { navigator.vibrate(12); } catch (er) {} }
          const wasReviewing = FM._reviewing;
          FM.reviewPlay();
          FM.syncReviewButton();
          if (FM.toast && (FM._reviewing || wasReviewing)) FM.toast(FM._reviewing ? 'Review play' : 'Review stopped', 1400);
        }, 550);
      });
      amFitBtn.addEventListener('pointermove', (e) => { if (vbDown && Math.hypot(e.clientX - vbDown.x, e.clientY - vbDown.y) > 8) { clearTimeout(vbLp); vbLp = null; } });
      const vbLpEnd = () => { clearTimeout(vbLp); vbLp = null; vbDown = null; };
      amFitBtn.addEventListener('pointerup', vbLpEnd);
      amFitBtn.addEventListener('pointercancel', vbLpEnd);
      amFitBtn.addEventListener('click', () => {
        if (vbLpFired) { vbLpFired = false; return; }
        if (FM._reviewing) { FM.pause(); return; }
        const open = !FM.sideBarOpen(viewBar);
        FM.setSideBar(viewBar, amFitBtn, open);
        if (open && FM.syncViewBar) FM.syncViewBar();
      });
    }
    const optBtn = document.getElementById('btn-opts');
    const optBar = document.getElementById('opt-bar');
    const SB_OUT_MS = 150;
    FM.setSideBar = function (el, btn, open) {
      if (!el) return;
      if (el._sbT) { clearTimeout(el._sbT); el._sbT = 0; }
      const mid = open || !el.getAnimations ? [] : [el].concat([].slice.call(el.children)).filter(k => k.getAnimations().some(a => a.playState === 'running'))
        .map(k => { const cs = getComputedStyle(k); return { k: k, at: { opacity: cs.opacity, transform: cs.transform, clipPath: cs.clipPath } }; });
      el.classList.remove('sb-in', 'sb-out');
      if (open) {
        el.classList.remove('hidden');
        void el.offsetWidth;
        el.classList.add('sb-in');
        if (btn) btn.classList.add('active');
        if (el.id === 'view-bar') document.body.classList.add('fm-rail-open');
      } else {
        if (el.classList.contains('hidden')) { if (btn) btn.classList.remove('active'); return; }
        el.classList.add('sb-out');
        mid.forEach(m => {
          try {
            const x = m.k.getAnimations().find(a => a.animationName), kf = x.effect.getKeyframes(), last = kf[kf.length - 1], from = { offset: 0, easing: kf[0].easing }, to = { offset: 1 };
            for (const p in m.at) if (p in last) { from[p] = m.at[p]; to[p] = last[p]; }
            x.effect.setKeyframes([from, to]);
          } catch (e) {}
        });
        if (btn) btn.classList.remove('active');
        const done = () => {
          if (el._sbEnd) { el.removeEventListener('animationend', el._sbEnd); el._sbEnd = null; }
          if (!el.classList.contains('sb-out')) return;
          el.classList.add('hidden'); el.classList.remove('sb-out');
          if (el.id === 'view-bar') document.body.classList.remove('fm-rail-open');
          if (FM.fitBarsTogether) FM.fitBarsTogether();
        };
        if (!el.getAnimations || !el.getAnimations().length) { done(); return; }
        el._sbT = setTimeout(done, SB_OUT_MS);
        el._sbEnd = function (ev) {
          if (ev.target !== el) return;
          if (el._sbT) { clearTimeout(el._sbT); el._sbT = 0; }
          done();
        };
        el.addEventListener('animationend', el._sbEnd);
      }
      if (FM.fitBarsTogether) FM.fitBarsTogether();
    };
    FM.sideBarOpen = (el) => !!(el && !el.classList.contains('hidden') && !el.classList.contains('sb-out'));
    const markScroll = (el) => {
      if (!el) return;
      requestAnimationFrame(() => { try { el.classList.toggle('sb-scrolls', el.scrollHeight > el.clientHeight + 1); } catch (e) {} });
    };
    FM.fitBarsTogether = function () {
      const rail = document.getElementById('view-bar'), bar = document.getElementById('opt-bar');
      if (!bar && !rail) return;
      markScroll(rail);
      const wide = window.innerWidth > 700;
      const railThere = !!(rail && !rail.classList.contains('hidden'));
      if (rail) document.body.classList.toggle('fm-rail-open', railThere);
      const rw = (wide && railThere && rail) ? Math.round(rail.getBoundingClientRect().width) : 0;
      document.documentElement.style.setProperty('--fm-rail-w', rw + 'px');
      if (!bar) return;
      bar.style.paddingRight = (wide && rw) ? '0px' : '';

      bar.style.maxHeight = ''; bar.style.bottom = '';
      if (bar.classList.contains('hidden')) return;
      const b = bar.getBoundingClientRect();
      const head = document.getElementById(wide ? 'topbar' : 'topbar-m');
      const stage = document.getElementById('stage');
      let ceiling = 8;
      if (head) { const hr = head.getBoundingClientRect(); if (hr.height > 0) ceiling = Math.max(ceiling, hr.bottom + 8); }
      if (wide && stage) { const sr = stage.getBoundingClientRect(); if (sr.height > 0) ceiling = Math.max(ceiling, sr.top + 8); }
      const room = Math.max(96, Math.round(b.bottom - ceiling));
      bar.style.maxHeight = room + 'px';
      markScroll(bar);
      const host = bar.offsetParent;
      const sr = stage ? stage.getBoundingClientRect() : null;
      if (host && sr && sr.height > 40) {
        const hr = host.getBoundingClientRect();
        const tr = document.getElementById('transport');
        const floor = tr ? tr.getBoundingClientRect().top - 4 : hr.bottom - 4;
        const band = Math.max(96, floor - ceiling);
        const h = Math.min(bar.getBoundingClientRect().height, band, room);
        let wantBottom = sr.top + sr.height / 2 + h / 2;
        wantBottom = Math.min(wantBottom, floor);
        wantBottom = Math.max(wantBottom, ceiling + h);
        bar.style.bottom = Math.round(hr.bottom - wantBottom) + 'px';
        bar.style.maxHeight = Math.round(h) + 'px';
        markScroll(bar);
      }
    };
    const closeOptBar = () => { if (FM.sideBarOpen(optBar)) FM.setSideBar(optBar, optBtn, false); };
    FM.closeOptBar = closeOptBar;
    if (optBtn && optBar) {
      window.addEventListener('resize', () => { try { FM.fitBarsTogether(); } catch (e) {} });
      optBtn.addEventListener('click', () => {
        const open = !FM.sideBarOpen(optBar);
        FM.setSideBar(optBar, optBtn, open);
        if (open && FM.syncViewBar) FM.syncViewBar();
      });
    }
    const vbFit = document.getElementById('vb-fit');
    if (vbFit) vbFit.addEventListener('click', () => { if (FM.viewport) FM.viewport.reset(); else FM.setCanvasZoom(1); });
    const vbLayers = document.getElementById('vb-layers');
    FM.isolate = null;
    FM.setIsolate = function (mode) {
      const sel = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
      if (!sel || !mode) { FM.isolate = null; }
      else FM.isolate = { id: sel.id, mode: mode };
      if (vbLayers) {
        vbLayers.classList.toggle('on', !!FM.isolate);
        vbLayers.title = !FM.isolate ? 'Isolate this layer'
          : FM.isolate.mode === 1 ? 'Isolating. Tap again to bring it to the front'
          : 'On top. Tap again to return to normal';
      }
      FM.requestRender();
    };
    FM._syncViewRail = function () {
      if (FM.isolate && !FM.layerById(FM.scene, FM.isolate.id)) FM.setIsolate(0);
      if (vbLayers) {
        const one = (FM.selectionIds ? FM.selectionIds() : []).length === 1;
        vbLayers.classList.toggle('vb-na', !one);
        vbLayers.setAttribute('aria-disabled', one ? 'false' : 'true');
      }
      if (FM._syncCameraBtn) FM._syncCameraBtn();
    };
    if (vbLayers) vbLayers.addEventListener('click', () => {
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if (ids.length !== 1) { if (FM.toast) FM.toast(ids.length ? 'Select a single clip to isolate it' : 'Select a clip first', 1600); return; }
      const cur = (FM.isolate && FM.isolate.id === ids[0]) ? FM.isolate.mode : 0;
      FM.setIsolate(cur === 0 ? 1 : cur === 1 ? 2 : 0);
      if (FM.toast) FM.toast(cur === 0 ? 'Only this layer' : cur === 1 ? 'This layer on top' : 'Back to normal', 1200);
    });
    const addSide = document.getElementById('btn-addside');
    if (addSide) {
      addSide.addEventListener('click', () => {
        if (FM.toggleAddSide() === false) return;
        addSide.classList.remove('sw-moved');
        void addSide.offsetWidth;
        addSide.classList.add('sw-moved');
        clearTimeout(addSide._swFlash);
        addSide._swFlash = setTimeout(() => addSide.classList.remove('sw-moved'), 900);
      });
      syncAddSwitch();
    }
    const vbCam = document.getElementById('vb-camera');
    if (vbCam) {
      const cam = () => FM.film ? FM.film.filming() : FM.scene.layers.filter(l => l.type === 'camera')[0] || null;
      const syncCam = () => {
        const c = cam();
        vbCam.classList.toggle('on', !!c && c.visible !== false);
        vbCam.classList.toggle('cam-off', !!c && c.visible === false);
        vbCam.title = !c ? 'Add a camera' : (c.visible === false ? 'Camera hidden. Tap to show · hold for its settings' : 'Camera on. Tap to hide · hold for its settings');
      };
      FM._syncCameraBtn = syncCam;
      syncCam();
      let camLp = null, camLpFired = 0, camDown = null;
      vbCam.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        camDown = { x: e.clientX, y: e.clientY }; camLpFired = 0;
        clearTimeout(camLp);
        camLp = setTimeout(() => {
          camLp = null; camLpFired = (typeof performance !== 'undefined' ? performance.now() : Date.now());
          const c = cam();
          if (!c) { if (FM.toast) FM.toast('No camera yet. Tap to add one'); return; }
          FM.selectLayer(c.id);
          if (FM.inspector && FM.inspector.openCategory) FM.inspector.openCategory('cameraopts');
          else if (FM.inspector) FM.inspector.refresh();
          if (FM.setSideBar && FM._fullLook && FM._fullLook() && matchMedia('(max-width: 700px)').matches) FM.setSideBar(document.getElementById('view-bar'), document.getElementById('btn-amfit'), false);
        }, 550);
      });
      vbCam.addEventListener('pointermove', (e) => { if (camDown && Math.hypot(e.clientX - camDown.x, e.clientY - camDown.y) > 8) { clearTimeout(camLp); camLp = null; } });
      const camEnd = () => { clearTimeout(camLp); camLp = null; camDown = null; };
      vbCam.addEventListener('pointerup', camEnd);
      vbCam.addEventListener('pointercancel', camEnd);
      vbCam.addEventListener('click', () => {
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        if (camLpFired && now - camLpFired < 1000) { camLpFired = 0; return; }
        camLpFired = 0;
        const c = cam();
        if (!c) { if (FM.addCameraLayer) FM.addCameraLayer(); }
        else {
          c.visible = c.visible === false;
          if (FM.film) FM.film.all().forEach(l => { l.visible = c.visible; });
          if (FM.toast) FM.toast(c.visible === false ? 'Camera hidden' : 'Camera shown', 1100);
          if (FM.timeline) FM.timeline.rebuild();
          if (FM.requestRender) FM.requestRender();
          if (FM.history) FM.history.commit();
        }
        syncCam();
      });
    }
    const vbRateLbl = document.getElementById('vb-ratelabel');
    const syncViewBar = () => {
      if (vbRateLbl) vbRateLbl.textContent = (FM.previewRate || 1) + '×';
      const lb = document.getElementById('vb-loop'); if (lb) lb.classList.toggle('on', !!FM.loop);
      const sb = document.getElementById('vb-snap');
      if (sb) sb.classList.toggle('on', !!(FM.timeline && FM.timeline.isSnapping && FM.timeline.isSnapping()));
      const gb = document.getElementById('vb-guides'); if (gb) gb.classList.toggle('on', !!FM.showGuides);
      const ob = document.getElementById('vb-onion'); if (ob) ob.classList.toggle('on', !!FM.onionSkin);
      const P = FM.scene && FM.scene.project;
      const marked = !!(P && (P.loopIn != null || P.loopOut != null));
      const mc = document.getElementById('vb-markclear'); if (mc) mc.classList.toggle('dim', !marked);
      const zi = document.getElementById('vb-tlin'), zo = document.getElementById('vb-tlout');
      const z = FM.timeline && FM.timeline.getZoom ? FM.timeline.getZoom() : null;
      const zMax = FM.timeline && FM.timeline.maxZoom ? FM.timeline.maxZoom() : 12;
      if (z != null) { if (zi) zi.classList.toggle('dim', z >= zMax - 0.01); if (zo) zo.classList.toggle('dim', z <= 0.0201); }
      const r = FM.previewRate || 1;
      limitDim(document.getElementById('vb-slower'), r <= 0.1 + 1e-6);
      limitDim(document.getElementById('vb-faster'), r >= 8 - 1e-6);
    };
  function pcTransportLayout() {
    const t = document.getElementById('transport');
    if (!t) return;
    const pc = !window.matchMedia || window.matchMedia('(min-width: 701px)').matches;
    if (!pc) { if (t._pcBuilt) pcTransportTeardown(t); return; }
    if (t._pcBuilt) return;
    const right = t.querySelector('.t-right');
    const menu = document.getElementById('btn-layermenu');
    const homes = (t._pcHomes = []);
    const grab = id => {
      const el = document.getElementById(id);
      if (el && el.parentNode) homes.push({ el: el, parent: el.parentNode, next: el.nextSibling });
      return el;
    };
    if (!right || !menu) return;
    const home = document.createElement('div'); home.id = 't-home';
    const back = grab('btn-back'); if (back) home.appendChild(back);
    if (home.childNodes.length) t.appendChild(home);
    const sel = document.createElement('span'); sel.id = 't-sel';
    ['btn-parent', 'btn-del-layer', 'btn-group', 'btn-maskgroup', 'btn-more-layer'].forEach(id => { const b = grab(id); if (b) sel.appendChild(b); });
    if (sel.childNodes.length) right.appendChild(sel);
    const far = document.createElement('div'); far.id = 't-far';
    const ver = document.querySelector('.brand .ver');
    if (ver && ver.parentNode) { homes.push({ el: ver, parent: ver.parentNode, next: ver.nextSibling }); far.appendChild(ver); }
      ['btn-help', 'btn-notes', 'btn-settings', 'btn-export', 'btn-opts', 'btn-amfit'].forEach(id => { const b = grab(id); if (b) far.appendChild(b); });
    if (far.childNodes.length) t.appendChild(far);

    t._pcBuilt = true;
    pcTransportSync();
    pcTransportWatchRoom(t);
  }
  function pcTransportSync() {
    if (!document.getElementById('t-sel')) return;
    const n = FM.selectionIds ? FM.selectionIds().length : ((FM.scene && FM.scene.selectedId) ? 1 : 0);
    const total = (FM.scene && FM.scene.layers) ? FM.scene.layers.length : 0;
    const show = (id, on) => { const b = document.getElementById(id); if (b) b.style.display = on ? '' : 'none'; };
    show('btn-del-layer', n >= 1);
    show('btn-parent', n >= 1 && total >= 2 && (!FM.canParent || FM.canParent()));
    show('btn-more-layer', n >= 1);
    const selWrap = document.getElementById('t-sel');
    if (selWrap) selWrap.classList.toggle('has-sel', n >= 1);
    const lm = document.getElementById('btn-layermenu');
    if (lm) {
      lm.classList.remove('is-off');
      lm.setAttribute('aria-disabled', 'false');
    }
  }
  function pcTransportRoom() {
    if (FM.pcLine) FM.pcLine();
    const t = document.getElementById('transport');
    if (!t) return;
    const pc = !window.matchMedia || window.matchMedia('(min-width: 701px)').matches;
    if (!t._pcBuilt || !pc) { t.classList.remove('t-snug', 't-small', 't-fold', 't-band', 't-name'); pcTransportName(null); return; }
    if (FM.timeline && FM.timeline.panelEdge) FM.timeline.panelEdge();
    const tr = t.getBoundingClientRect();
    if (tr.width < 2) return;
    const right = t.querySelector('.t-right'), sel = document.getElementById('t-sel');
    if (!right) return;
    const kids = sel ? Array.prototype.slice.call(sel.children) : [];
    const was = kids.map(k => k.style.display), had = !!(sel && sel.classList.contains('has-sel'));
    const reach = () => {
      let r = -Infinity;
      Array.prototype.forEach.call(right.children, c => { const b = c.getBoundingClientRect(); if (b.width > 0 && b.height > 0) r = Math.max(r, b.right); });
      return r;
    };
    let band = false;
    try {
      kids.forEach(k => { k.style.display = ''; });
      if (sel) sel.classList.add('has-sel');
      const limit = tr.right - 14;
      t.classList.remove('t-snug', 't-small', 't-fold');
      for (const step of ['t-snug', 't-small', 't-fold']) {
        if (reach() <= limit) break;
        t.classList.add(step);
      }
      const far = document.getElementById('t-far'), fr = far ? far.getBoundingClientRect() : null;
      band = !!(fr && fr.width > 0 && fr.height > 0 && reach() + 8 > fr.left);
      t.classList.remove('t-name');
      if (!band && document.body.classList.contains('n-line') && !(window.matchMedia && window.matchMedia('(max-width: 1226px)').matches)) {
        const short = () => { const s = pcNameSpan(t); return s[1] - s[0] < 120; };
        if (short()) { t.classList.add('t-name'); if (short()) { t.classList.remove('t-name'); band = true; } }
      }
    } finally {
      kids.forEach((k, i) => { k.style.display = was[i]; });
      if (sel && !had) sel.classList.remove('has-sel');
    }
    const wasBand = t.classList.contains('t-band');
    t.classList.toggle('t-band', band);
    pcTransportName(t);
    if (wasBand !== band && FM.tlBandResized) { try { FM.tlBandResized(); } catch (e) {} }
  }
  let nameInk = null;
  function pcNameSpan(t) {
    const tr = t.getBoundingClientRect(), h = document.getElementById('t-home'), hr = h ? h.getBoundingClientRect() : null;
    let to = tr.width - 14;
    t.querySelectorAll('.t-left > *').forEach(b => { const r = b.getBoundingClientRect(); if (r.width > 0 && r.height > 0) to = Math.min(to, r.left - tr.left - 8); });
    return [hr && hr.width > 0 && hr.height > 0 ? hr.right - tr.left + 6 : 14, to];
  }
  function pcTransportName(t) {
    let n = document.getElementById('proj-name-t');
    if (!t || !t._pcBuilt || !document.body.classList.contains('n-line')) { if (n) { FM.placeMark(n, false); n.remove(); } return; }
    if (!n) {
      n = document.createElement('input');
      n.id = 'proj-name-t'; n.className = 'proj-name-t'; n.type = 'text'; n.spellcheck = false; n.title = 'Project name'; n.setAttribute('aria-label', 'Project name');
      n.value = FM.scene && FM.scene.project ? FM.placeName() : 'Untitled';
      const wide = () => pcTransportName(document.getElementById('transport'));
      nameField(n, () => projectNamer(n), wide);
      t.appendChild(n);
    }
    const tr = t.getBoundingClientRect(), box = id => { const e = document.getElementById(id), r = e ? e.getBoundingClientRect() : null; return r && r.width > 0 && r.height > 0 ? r : null; };
    const far = box('t-far'), band = !!(far && far.top > tr.top + tr.height / 2);
    let x0 = 14, x1 = tr.width - 14;
    if (band) {
      const head = box('tl-headtap') || box('time-readout');
      x1 = Math.min(far.left - tr.left - 8, head ? (head.left + head.right) / 2 - tr.left - 24 : x1);
    } else {
      [x0, x1] = pcNameSpan(t);
    }
    const mk = FM.placeMark(n, !!FM.openGroup());
    if (mk) { mk.style.left = Math.round(x0 + 6) + 'px'; mk.classList.toggle('in-band', band); x0 += 22; }
    const cs = getComputedStyle(n);
    if (!nameInk) nameInk = document.createElement('canvas').getContext('2d');
    nameInk.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    if (FM.faceSoon) FM.faceSoon(nameInk.font, n.value || 'Untitled', pcTransportRoomSoon);
    const words = (n.value || 'Untitled').replace(/\d/g, '0');
    const room = Math.floor(x1 - x0), want = Math.ceil(nameInk.measureText(words).width) + 18;
    n.classList.toggle('in-band', band);
    n.style.left = Math.round(x0) + 'px';
    n.style.width = Math.max(44, Math.min(room, want)) + 'px';
    n.style.visibility = room < 44 ? 'hidden' : ''; if (mk) mk.style.visibility = n.style.visibility;
    n.title = want > room && n.value ? n.value : FM.placeWord(); n.setAttribute('aria-label', FM.placeWord());
  }
  function nameField(field, who, after) {
    let own = null, was = '';
    const start = () => { own = who(); was = own ? String(own.get() || '') : ''; };
    const show = () => { if (after) after(); };
    const settle = () => {
      if (!own) return;
      const now = own.get();
      if (now === null) { own = null; return; }
      if (!field.value.trim() && was.trim() && now !== was) own.set(was);
      field.value = String(own.get() || '') || own.none; was = String(own.get() || '');
      show();
    };
    field.addEventListener('focus', start);
    field.addEventListener('input', () => {
      if (!own || document.activeElement !== field) start();
      const v = field.value.trim();
      if (own && v && own.get() !== null && own.get() !== v) own.set(v);
      show();
    });
    field.addEventListener('change', () => { settle(); if (document.activeElement !== field) own = null; if (FM.history) FM.history.commit(); });
    field.addEventListener('blur', () => {
      settle(); own = null;
      const now = field.readOnly ? null : who();
      if (now) field.value = String(now.get() || '') || now.none;
      if (FM.syncTopBar) FM.syncTopBar();
    });
  }
  function layerNamer(L, after) {
    if (!L) return null;
    const id = L.id, find = () => FM.layerById(FM.scene, id);
    return { none: '', get: () => { const l = find(); return l ? l.name || '' : null; }, set: v => { const l = find(); if (!l) return; l.name = v; if (after) after(); if (FM.timeline) FM.timeline.rebuild(); } };
  }
  function projectNamer(field) {
      const g = FM.openGroup(); if (g) return layerNamer(g, () => projectNameSay(field));
    const open = () => (FM.projects && FM.projects.currentId ? FM.projects.currentId() : null), id = open();
    return { none: 'Untitled', get: () => open() === id ? FM.scene.project.name || '' : null, set: v => { if (open() !== id) return; FM.scene.project.name = v; projectNameSay(field); } };
  }
  FM.nameField = nameField; FM.layerNamer = layerNamer; FM.projectNamer = projectNamer;
  function projectNameSay(from) {
    const v = FM.openGroup() ? FM.openGroup().name : FM.scene.project.name, sel = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null;
    ['proj-name-m', 'proj-name-t'].concat(sel ? [] : ['proj-name', 'proj-name-s']).forEach(id => {
      const e = document.getElementById(id);
      if (e && e !== from && document.activeElement !== e) e.value = v;
    });
    if (!from || from.id !== 'proj-name-t') pcTransportName(document.getElementById('transport'));
  }
  let pcRoomQueued = 0, pcRoomResizeHooked = false;
  function pcTransportRoomSoon() {
    if (pcRoomQueued) return;
    pcRoomQueued = requestAnimationFrame(() => { pcRoomQueued = 0; pcTransportRoom(); });
  }
  function pcTransportWatchRoom(t) {
    if (t._roomRO) { try { t._roomRO.disconnect(); } catch (e) {} t._roomRO = null; }
    if (t._roomEdge) { try { t._roomEdge.disconnect(); } catch (e) {} t._roomEdge = null; }
    if (typeof ResizeObserver !== 'undefined') {
      const ro = (t._roomRO = new ResizeObserver(pcTransportRoomSoon));
      [t, document.getElementById('time-readout'), document.getElementById('t-sel'), document.getElementById('t-far')].forEach(el => { if (el) ro.observe(el); });
      const edge = (t._roomEdge = new ResizeObserver(pcTransportRoomSoon));
      edge.observe(t, { box: 'border-box' });
    }
    if (!pcRoomResizeHooked) { pcRoomResizeHooked = true; window.addEventListener('resize', pcTransportRoomSoon); }
    pcTransportRoom();
  }
  function pcTransportTeardown(t) {
    t = t || document.getElementById('transport');
    if (!t || !t._pcBuilt) return;
    const homes = t._pcHomes || [];
    for (let i = homes.length - 1; i >= 0; i--) {
      const h = homes[i];
      if (!h || !h.el || !h.parent || h.el.isConnected === false) continue;
      try { h.parent.insertBefore(h.el, h.next && h.next.parentNode === h.parent ? h.next : null); } catch (e) {}
    }
    { const n = document.getElementById('proj-name-t'); if (n) FM.placeMark(n, false); }
    ['t-home', 't-sel', 't-far', 'proj-name-t'].forEach(id => { const w = document.getElementById(id); if (w && !w.childNodes.length) w.remove(); else if (w) w.remove(); });
    t._pcHomes = null; t._pcBuilt = false;
    if (t._roomRO) { try { t._roomRO.disconnect(); } catch (e) {} t._roomRO = null; }
    if (t._roomEdge) { try { t._roomEdge.disconnect(); } catch (e) {} t._roomEdge = null; }
    t.classList.remove('t-snug', 't-small', 't-fold', 't-band', 't-name');
  }
  FM.pcTransportTeardown = pcTransportTeardown;
  FM.pcTransportLayout = pcTransportLayout;
  FM.pcTransportSync = pcTransportSync;
  FM.pcTransportRoom = pcTransportRoom;
  FM.pcTransportName = pcTransportName;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pcTransportLayout);
  else pcTransportLayout();
  const pcRowMq = window.matchMedia ? window.matchMedia('(min-width: 701px)') : null;
  const pcRowCross = () => {
    pcTransportLayout();
    if (FM.tlBandResized) { try { FM.tlBandResized(); } catch (e) {} }
    try { if (FM.selectionIds && FM.selectionIds().length && FM.timeline && FM.timeline.seen && FM.timeline.seen()) FM.refreshAll(); } catch (e) {}
  };
  if (pcRowMq) { if (pcRowMq.addEventListener) pcRowMq.addEventListener('change', pcRowCross); else if (pcRowMq.addListener) pcRowMq.addListener(pcRowCross); }
  function detectClassicScrollbars() {
    let gutter = 0;
    try {
      const probe = document.createElement('div'), inner = document.createElement('div');
      probe.style.cssText = 'position:absolute;left:-200px;top:0;width:100px;height:50px;overflow-y:scroll;visibility:hidden;';
      inner.style.height = '200px';
      probe.appendChild(inner);
      document.body.appendChild(probe);
      gutter = probe.offsetWidth - probe.clientWidth;
      probe.remove();
    } catch (e) { gutter = 0; }
    document.documentElement.classList.toggle('fm-classic-sb', gutter > 0.5);
    return gutter;
  }
  FM.detectClassicScrollbars = detectClassicScrollbars;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', detectClassicScrollbars);
  else detectClassicScrollbars();
  function setupPanelGlow() {
    trackGlow(document.getElementById('inspector-panel'), true);
    trackGlow(document.querySelector('#home-screen .hm-scroll'), false);
  }
  function trackGlow(panel, guardPlayback) {
    if (!panel) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let on = false, last = -1e9;
    panel.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!matchMedia('(min-width: 701px)').matches) return;
      if (guardPlayback && FM.playing) return;
      const now = (window.performance && performance.now) ? performance.now() : Date.now();
      if (now - last < 16) return;
      last = now;
      if (!on) { on = true; panel.classList.add('glow-on'); }
      panel.style.setProperty('--glow-x', Math.round(e.clientX) + 'px');
      panel.style.setProperty('--glow-y', Math.round(e.clientY) + 'px');
    });
    const off = () => { on = false; panel.classList.remove('glow-on'); };
    panel.addEventListener('pointerleave', off);
    if (guardPlayback) FM._panelGlowOff = off;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupPanelGlow);
  else setupPanelGlow();

  FM.syncViewBar = syncViewBar;
    const bindVb = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => { fn(); syncViewBar(); }); return b; };
    FM.onPreviewRate(syncViewBar);
    bindVb('vb-slower', () => stepViewRate(-1));
    bindVb('vb-faster', () => stepViewRate(1));
    bindVb('vb-loop', () => { FM.loop = !FM.loop; if (typeof syncLoopUI === 'function') syncLoopUI(); });
    const pressHidden = (id) => { const b = document.getElementById(id); if (b) b.click(); };
    bindVb('vb-onion', () => pressHidden('btn-onion'));
    bindVb('vb-snap', () => pressHidden('btn-snap'));
    bindVb('vb-guides', () => pressHidden('btn-guides'));
    bindVb('vb-markin', markRegionIn);
    bindVb('vb-markout', markRegionOut);
    bindVb('vb-markclear', clearRegion);
    function stepViewRate(dir) {
      const R = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8], cur = FM.previewRate || 1;
      let i = 0, best = Infinity;
      R.forEach((v, k) => { const d = Math.abs(v - cur); if (d < best) { best = d; i = k; } });
      if (Math.abs(R[i] - cur) < 1e-6) i += dir; else if (dir > 0 && R[i] < cur) i += 1; else if (dir < 0 && R[i] > cur) i -= 1;
      i = Math.max(0, Math.min(R.length - 1, i));
      FM.setPreviewRate(R[i]);
      const pr = document.getElementById('preview-rate'); if (pr) pr.value = String(R[i]);
      const chip = document.getElementById('rate-chip');
      if (chip) { chip.textContent = R[i] + '×'; chip.classList.toggle('hidden', Math.abs(R[i] - 1) < 1e-6 && !chip.classList.contains('armed')); }
    }
    (function viewRailHints() {
      const rail = document.getElementById('view-bar');
      const optb = document.getElementById('opt-bar');
      if (!rail && !optb) return;
      const OWNS_HOLD = { 'vb-tlin': 1, 'vb-tlout': 1, 'vb-camera': 1 };
      let chip = null, timer = 0, shown = false;
      const hide = () => { if (chip) { chip.remove(); chip = null; } if (timer) { clearTimeout(timer); timer = 0; } };
      const onDown = (e) => {
        const b = e.target.closest ? e.target.closest('.vb-btn, .vb-z') : null;
        if (!b || OWNS_HOLD[b.id]) return;
        const label = b.getAttribute('title') || b.getAttribute('aria-label');
        if (!label) return;
        shown = false;
        timer = setTimeout(() => {
          timer = 0; shown = true;
          hideChipOnly();
          chip = document.createElement('div');
          chip.className = 'vb-hint';
          chip.textContent = label.split(/: |\. | · /)[0].split(' · ')[0];
          document.body.appendChild(chip);
          const r = b.getBoundingClientRect(), c = chip.getBoundingClientRect();
          const onLeftEdge = r.left < window.innerWidth / 2;
          chip.style.top = Math.round(Math.max(6, Math.min(window.innerHeight - c.height - 6, r.top + r.height / 2 - c.height / 2))) + 'px';
          chip.style.left = Math.round(onLeftEdge ? Math.min(window.innerWidth - c.width - 6, r.right + 10)
                                                  : Math.max(6, r.left - c.width - 10)) + 'px';
          if (navigator.vibrate) { try { navigator.vibrate(6); } catch (_) {} }
        }, 380);
      };
      if (rail) rail.addEventListener('pointerdown', onDown);
      if (optb) optb.addEventListener('pointerdown', onDown);
      function hideChipOnly() { if (chip) { chip.remove(); chip = null; } }
      const swallow = (e) => {
        if (!shown) return;
        shown = false;
        e.stopPropagation(); e.preventDefault();
      };
      [rail, optb].forEach((host) => {
        if (!host) return;
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
          host.addEventListener(ev, () => { if (timer) { clearTimeout(timer); timer = 0; } setTimeout(hideChipOnly, 900); }));
        host.addEventListener('click', swallow, true);
      });
    })();

    [['vb-tlin', 1], ['vb-tlout', -1]].forEach(([id, dir]) => {
      const b = document.getElementById(id);
      if (!b) return;
      let lp = null, fired = false;
      b.addEventListener('pointerdown', () => {
        fired = false;
        lp = setTimeout(() => {
          lp = null; fired = true;
          if (FM.timeline && FM.timeline.setZoom) FM.timeline.setZoom(dir > 0 ? 12 : 0.02, FM.time);
          if (FM.toast) FM.toast(dir > 0 ? 'Timeline zoomed all the way in' : 'Timeline zoomed all the way out', 1200);
          syncViewBar();
        }, 480);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { if (lp) { clearTimeout(lp); lp = null; } }));
      b.addEventListener('click', () => {
        if (fired) { fired = false; return; }
        if (FM.timeline && FM.timeline.zoomBy) FM.timeline.zoomBy(dir > 0 ? 1.35 : 1 / 1.35, FM.time);
        syncViewBar();
      });
    });
    const vbZin = document.getElementById('vb-zoomin');
    if (vbZin) vbZin.addEventListener('click', () => FM.zoomCanvasStep(1));
    const vbZout = document.getElementById('vb-zoomout');
    if (vbZout) vbZout.addEventListener('click', () => FM.zoomCanvasStep(-1));
    const playBtn = document.getElementById('btn-play');
    const syncLoopUI = () => {
      const lb = document.getElementById('btn-loop'); if (lb) lb.classList.toggle('active', !!FM.loop);
      if (playBtn) playBtn.classList.toggle('loop-on', !!FM.loop);
      if (readoutEl) readoutEl.classList.toggle('is-loop', !!FM.loop && readoutEl.classList.contains('t-key'));
      if (FM.syncViewBar) FM.syncViewBar();
    };
    playBtn.addEventListener('click', () => FM.togglePlay());
    const toStart = document.getElementById('btn-tostart');
    const toEnd = document.getElementById('btn-toend');
    const frameOf = () => 1 / ((FM.scene.project && FM.scene.project.fps) || 30);
    const somethingAt = (t) => FM.pictureAt(FM.scene, t);
    const notBlank = (t) => {
      if (!(t > 0) || somethingAt(t)) return t;
      const back = Math.max(0, t - frameOf());
      return somethingAt(back) ? back : t;
    };
    const jumpBack = () => {
      const t = FM.time, eps = 1e-3;
      const before = FM.timelineSnapPoints().filter(p => p < t - eps);
      FM.pause(); FM.setTime(notBlank(before.length ? before[before.length - 1] : 0));
    };
    const jumpFwd = () => {
      const t = FM.time, eps = 1e-3;
      const next = FM.timelineSnapPoints().find(p => notBlank(p) > t + eps);
      FM.pause(); FM.setTime(notBlank(next != null ? next : FM.scene.project.duration));
    };
    FM._jumpNotBlank = notBlank;
    const RATES = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
    let speedMode = false;
    const rateChip = document.getElementById('rate-chip');
    const ICON_BACK = toStart ? (toStart.querySelector('svg') || {}).innerHTML || '' : '';
    const ICON_FWD  = toEnd ? (toEnd.querySelector('svg') || {}).innerHTML || '' : '';
    const ICON_MINUS = '<path d="M5 12h14"/>';
    const ICON_PLUS  = '<path d="M12 5v14M5 12h14"/>';
    function syncRateUI() {
      const r = FM.previewRate || 1;
      if (rateChip) {
        rateChip.textContent = (Number.isInteger(r) ? r : r) + '×';
        rateChip.classList.toggle('hidden', !speedMode && Math.abs(r - 1) < 1e-6);
        rateChip.classList.toggle('armed', speedMode);
      }
      [toStart, toEnd].forEach(b => { if (b) b.classList.toggle('speed-mode', speedMode); });
      limitDim(toStart, speedMode && r <= 0.1 + 1e-6);
      limitDim(toEnd, speedMode && r >= 8 - 1e-6);
      const paint = (b, d) => { if (b) { const sv = b.querySelector('svg'); if (sv) sv.innerHTML = d; } };
      paint(toStart, speedMode ? ICON_MINUS : ICON_BACK);
      paint(toEnd, speedMode ? ICON_PLUS : ICON_FWD);
      if (toStart) toStart.title = speedMode ? 'Slower. Tap to step down. Hold to go back to skip.' : 'Skip to previous benchmark / clip edge · hold for playback speed';
      if (toEnd) toEnd.title = speedMode ? 'Faster. Tap to step up. Hold to go back to skip.' : 'Skip to next benchmark / clip edge · hold for playback speed';
    }
    function stepRate(dir) {
      const cur = FM.previewRate || 1;
      let i = 0, best = Infinity;
      RATES.forEach((v, k) => { const d = Math.abs(v - cur); if (d < best) { best = d; i = k; } });
      if (Math.abs(RATES[i] - cur) < 1e-6) i += dir; else if (dir > 0 && RATES[i] < cur) i += 1; else if (dir < 0 && RATES[i] > cur) i -= 1;
      i = Math.max(0, Math.min(RATES.length - 1, i));
      FM.setPreviewRate(RATES[i]);
      const pr = document.getElementById('preview-rate'); if (pr) pr.value = String(RATES[i]);
      syncRateUI();
    }
    FM.toggleSpeedMode = function (on) { speedMode = on == null ? !speedMode : !!on; syncRateUI(); };
    FM.onPreviewRate(syncRateUI);
    [toStart, toEnd].forEach(b => {
      if (!b) return;
      let lp = null, fired = false;
      b._lpFired = () => fired;
      b.addEventListener('pointerdown', () => {
        fired = false;
        lp = setTimeout(() => { lp = null; fired = true; FM.toggleSpeedMode(); }, 480);
      });
      const end = () => { if (lp) { clearTimeout(lp); lp = null; } };
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, end));
      b.addEventListener('click', () => {
        if (fired) { fired = false; return; }
        if (speedMode) stepRate(b === toEnd ? 1 : -1);
        else (b === toEnd ? jumpFwd : jumpBack)();
      });
    });
    syncRateUI();
    const loopBtn = document.getElementById('btn-loop');
    if (loopBtn) loopBtn.addEventListener('click', () => { FM.loop = !FM.loop; syncLoopUI(); });
    const splitBtn = document.getElementById('btn-split');
    if (splitBtn) splitBtn.addEventListener('click', () => { if (FM.scene.selectedId) FM.splitLayer(FM.scene.selectedId); });
    const pn = document.getElementById('proj-name');
    if (pn) {
      pn.value = FM.scene.project.name || 'Untitled';
      nameField(pn, () => layerNamer(FM.selectedLayer(FM.scene)) || projectNamer(pn));
    }
    const pns = document.getElementById('proj-name-s');
    if (pns) {
      pns.value = FM.scene.project.name || 'Untitled';
      nameField(pns, () => layerNamer(FM.selectedLayer(FM.scene)) || projectNamer(pns));
    }
    const btnDelLayer = document.getElementById('btn-del-layer');
    if (btnDelLayer) btnDelLayer.addEventListener('click', () => {
      if (FM.deleteRefused()) return;
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if (ids.length > 1 && FM.deleteSelected) FM.deleteSelected();
      else if (FM.scene.selectedId) FM.deleteLayer(FM.scene.selectedId);
    });
    const PLAT_SVG = {
      tiktok: '<path d="M13 3.5v11a3.6 3.6 0 1 1-3.6-3.6"/><path d="M13 3.5c.5 2.6 2.4 4.3 5.2 4.5"/>',
      instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.1" cy="6.9" r=".9" fill="currentColor" stroke="none"/>',
      youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.2 9.3v5.4l4.6-2.7z" fill="currentColor" stroke="none"/>',
      facebook: '<circle cx="12" cy="12" r="9"/><path d="M15 7.6h-1.6a2.4 2.4 0 0 0-2.4 2.4V21M8.8 12.6h5.6"/>',
      tablet: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><path d="M11 16.2h2"/>'
    };
    const PLAT_NAME = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', tablet: 'iPad and older TVs' };
    FM.ASPECT_USES = { '9:16': ['tiktok', 'instagram', 'youtube'], '16:9': ['youtube'], '4:5': ['instagram', 'facebook'], '1:1': ['instagram', 'facebook'], '4:3': ['tablet'], custom: [] };
    FM.paintAspectUses = (root) => {
      (root || document).querySelectorAll('.aspect-chip[data-aspect], .hm-aspect[data-aspect]').forEach(chip => {
        if (chip.querySelector('.ac-uses')) return;
        const uses = FM.ASPECT_USES[chip.dataset.aspect] || [];
        const row = document.createElement('span'); row.className = 'ac-uses';
        if (uses.length) { row.setAttribute('role', 'img'); row.setAttribute('aria-label', 'For ' + uses.map(k => PLAT_NAME[k]).join(', ')); }
        else row.setAttribute('aria-hidden', 'true');
        uses.forEach(k => {
          const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
          s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
          s.setAttribute('aria-hidden', 'true'); s.dataset.plat = k;
          s.innerHTML = PLAT_SVG[k];
          row.appendChild(s);
        });
        chip.appendChild(row);
      });
    };
    FM.paintAspectUses(document);
    let cvAspect = '9:16';
    const cvDialog = document.getElementById('canvas-dialog');
    const cvClampDim = v => Math.max(16, Math.min(7680, Math.round((parseInt(v, 10) || 16) / 2) * 2));
    const cvClampFps = v => Math.max(1, Math.min(120, parseInt(v, 10) || 30));
    function cvCompute() {
      if (cvAspect === 'custom') return { w: cvClampDim(document.getElementById('cv-cw').value), h: cvClampDim(document.getElementById('cv-ch').value) };
      const base = parseInt(document.getElementById('cv-res').value, 10) || 1080;
      const pr = cvAspect.split(':').map(Number), a = pr[0], b = pr[1];
      let w, h;
      if (a >= b) { h = base; w = base * a / b; } else { w = base; h = base * b / a; }
      return { w: Math.round(w / 2) * 2, h: Math.round(h / 2) * 2 };
    }
    let cvBg = '#000000';
    function cvBgSync() {
      const inp = document.getElementById('cv-bg');
      if (inp && /^#[0-9a-f]{6}$/i.test(cvBg)) inp.value = cvBg;
      document.querySelectorAll('#canvas-dialog .cv-bg-sw').forEach(b => {
        const on = b.dataset.bg === cvBg;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function cvUpdate() {
      const custom = cvAspect === 'custom';
      const ovr = document.getElementById('cv-oversize');
      if (ovr) {
        const P0 = FM.scene && FM.scene.project;
        const tooBig = !!(P0 && FM.projectIsOversize && FM.projectIsOversize(P0));
        ovr.classList.toggle('hidden', !tooBig);
        if (tooBig) ovr.textContent = 'Very large: it may lag';
      }
      const scaleRow = document.getElementById('cv-scale-row');
      if (scaleRow) scaleRow.classList.toggle('hidden', !(FM.scene && FM.scene.layers && FM.scene.layers.length));
      const resRow = document.getElementById('cv-res-row'); if (resRow) resRow.classList.toggle('hidden', custom);
      const csRow = document.getElementById('cv-custom-size'); if (csRow) csRow.classList.toggle('hidden', !custom);
      const s = cvCompute();
      document.getElementById('cv-size').textContent = s.w + ' × ' + s.h;
      document.querySelectorAll('.aspect-chip').forEach(c => c.classList.toggle('on', c.dataset.aspect === cvAspect));
    }
    function cvDetect() {
      const W = FM.scene.project.width, H = FM.scene.project.height;
      const resSel = document.getElementById('cv-res');
      const aspects = ['16:9', '9:16', '4:5', '1:1', '4:3'];
      for (const asp of aspects) {
        const pr = asp.split(':').map(Number), a = pr[0], b = pr[1];
        for (const base of [720, 1080, 1440, 2160]) {
          let w, h;
          if (a >= b) { h = base; w = base * a / b; } else { w = base; h = base * b / a; }
          if (Math.round(w / 2) * 2 === W && Math.round(h / 2) * 2 === H) { cvAspect = asp; if (resSel) resSel.value = String(base); return; }
        }
      }
      cvAspect = 'custom';
    }
    const canvasBtn = document.getElementById('btn-canvas');
    if (canvasBtn && cvDialog) {
      const fpsSel = document.getElementById('cv-fps');
      const fpsNum = document.getElementById('cv-fps-num');
      const fpsCustomRow = document.getElementById('cv-custom-fps');
      const fpsHasRow = (v) => {
        if (!fpsSel) return false;
        for (let i = 0; i < fpsSel.options.length; i++) if (fpsSel.options[i].value === v) return true;
        return false;
      };
      const cvCard = cvDialog.querySelector('.export-card');
      const cvFr = document.getElementById('cv-friends');
      const cvFrBody = document.getElementById('cv-fr-body');
      const cvMini = document.getElementById('cv-mini');
      const cvFrBar = document.getElementById('cv-fr-bar');
      const cvApp = document.getElementById('cv-app');
      let cvEd = null, cvEdBar = null, cvEdBody = null;
      const cvEdOn = () => !!(FM.editor && FM.editor.enabled && FM.editor.enabled());
      const ED_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M8 14h5M8 10v9"/></svg>';
      const ED_PIC = { simple: '<svg viewBox="0 0 64 34" aria-hidden="true"><rect x="1" y="13" width="19" height="11" rx="2" fill="currentColor" opacity=".9"/><rect x="22" y="13" width="14" height="11" rx="2" fill="currentColor" opacity=".9"/><rect x="38" y="13" width="25" height="11" rx="2" fill="currentColor" opacity=".9"/><rect x="5" y="4" width="22" height="6" rx="3" fill="currentColor" opacity=".45"/><rect x="1" y="27" width="62" height="5" rx="2.5" fill="currentColor" opacity=".3"/></svg>',
                       full: '<svg viewBox="0 0 64 34" aria-hidden="true"><rect x="16" y="1" width="30" height="6" rx="2" fill="currentColor" opacity=".55"/><rect x="4" y="9" width="24" height="6" rx="2" fill="currentColor" opacity=".9"/><rect x="26" y="17" width="34" height="6" rx="2" fill="currentColor" opacity=".9"/><rect x="10" y="25" width="40" height="6" rx="2" fill="currentColor" opacity=".7"/></svg>' };
      const CV_EXP_D = 'M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5', CV_COL_D = 'M4 14h6v6M20 10h-6V4M14 10l6.5-6.5M10 14l-6.5 6.5';
      const CV_EXP_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + CV_EXP_D + '"/></svg>';
      const edEl = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
      const edW = () => (FM.spineWords && FM.spineWords.editor) || {};
      const ED_SW_ICON = {
        simple: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7.5" width="6" height="9" rx="1.6"/><rect x="9" y="7.5" width="6" height="9" rx="1.6"/><rect x="16" y="7.5" width="6" height="9" rx="1.6"/></svg>',
        full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="10" height="4" rx="1.3"/><rect x="8" y="10" width="13" height="4" rx="1.3"/><rect x="5" y="16" width="9" height="4" rx="1.3"/></svg>' };
      const ED_SWAP = '<svg class="ed-x-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15"/><path d="M15.5 4.5 19 8l-3.5 3.5"/><path d="M20 16H5"/><path d="M8.5 12.5 5 16l3.5 3.5"/></svg>';
      const edSwapMark = x => {
        if (!x) return;
        const on = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
        if (on && !x.querySelector('svg')) { x.textContent = ''; x.insertAdjacentHTML('beforeend', ED_SWAP); }
        else if (!on && x.textContent !== '⇄') x.textContent = '⇄';
      };
      window.addEventListener('fm-look', () => document.querySelectorAll('.ed-sw.big > .ed-x').forEach(edSwapMark));
      const edSwitch = big => {
        const w = edW(), b = edEl('button', 'ed-sw' + (big ? ' big' : ''));
        b.type = 'button';
        if (big) {
          b.append(edEl('span', 'ed-k'), edEl('span', 'ed-l ed-l-s', w.simple || 'Simple'), edEl('span', 'ed-x', '⇄'), edEl('span', 'ed-l ed-l-f', w.full || 'Full'));
          b.querySelector('.ed-x').setAttribute('aria-hidden', 'true');
          edSwapMark(b.querySelector('.ed-x'));
        } else {
          const s = edEl('span', 'ed-l ed-l-s'), f = edEl('span', 'ed-l ed-l-f');
          s.innerHTML = ED_SW_ICON.simple; f.innerHTML = ED_SW_ICON.full;
          b.append(edEl('span', 'ed-k'), s, f);
        }
        b.querySelector('.ed-k').setAttribute('aria-hidden', 'true');
        b.addEventListener('click', async e => {
          e.stopPropagation();
          const to = FM.editor.mode() === 'simple' ? 'full' : 'simple';
          if (!(await FM.editor.request(to, { from: 'cog' }))) return;
          cvEdPaint();
          cvPeek();
          if (FM.editor && FM.editor.afterCogClose) { try { FM.editor.afterCogClose(); } catch (e) {} }
        });
        return b;
      };
      let cvPeekT = 0;
      const cvPeek = () => {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        clearTimeout(cvPeekT);
        cvDialog.classList.remove('cv-peek-back'); cvDialog.classList.add('cv-peek');
        cvPeekT = setTimeout(() => {
          cvDialog.classList.add('cv-peek-back'); cvDialog.classList.remove('cv-peek');
          cvPeekT = setTimeout(() => cvDialog.classList.remove('cv-peek-back'), 220);
        }, 440);
      };
      const edSwap = sw => {
        const wrap = edEl('span', 'ed-swap'), lab = edEl('span', 'ed-swap-l', edW().swap || 'Swap editor');
        lab.setAttribute('aria-hidden', 'true');
        lab.addEventListener('click', e => { e.stopPropagation(); sw.click(); });
        wrap.append(lab, sw);
        return wrap;
      };
      const cvEdBuild = () => {
        if (cvEd) return;
        const w = edW();
        cvEd = edEl('div'); cvEd.id = 'cv-editor'; cvEd.setAttribute('role', 'group'); cvEd.setAttribute('aria-label', w.title || 'Editor');
        cvEdBar = edEl('div', 'cv-mini'); cvEdBar.id = 'cv-ed-bar';
        const ico = edEl('span', 'cv-mini-ico'); ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = ED_ICON;
        { const h = edEl('span', 'ed-head'); h.append(ico, edEl('span', 'cv-mini-t', w.title || 'Editor')); cvEdBar.append(h); }
        const what = edEl('button', 'ed-what cv-mini-exp'); what.type = 'button'; what.id = 'cv-ed-what'; what.setAttribute('aria-expanded', 'false');
        what.setAttribute('aria-label', 'Open ' + (w.title || 'Editor')); what.title = w.what || 'What should you use?';
        what.innerHTML = CV_EXP_SVG;
        const why = edEl('div', 'ed-why'); why.id = 'cv-ed-why'; why.setAttribute('role', 'status'); why.setAttribute('aria-live', 'polite');
        cvEdBar.append(edSwap(edSwitch(false)), edEl('span', 'ed-gap'), what);
        cvEdBody = edEl('div'); cvEdBody.id = 'cv-ed-body';
        const now = edEl('div', 'ed-now'); now.append(edSwap(edSwitch(true)));
        cvEdBody.append(edEl('div', 'export-title', w.what || 'What should you use?'), now, why);
        ['simple', 'full'].forEach(k => {
          const o = edEl('div', 'ed-opt'); o.dataset.k = k;
          const pic = edEl('span'); pic.innerHTML = ED_PIC[k];
          const t = edEl('div'); t.append(edEl('b', '', k === 'simple' ? (w.simple || 'Simple') : (w.full || 'Full')), edEl('p', '', k === 'simple' ? w.simpleText : w.fullText));
          o.append(pic.firstChild, t); cvEdBody.append(o);
        });
        cvEd.append(cvEdBar, cvEdBody);
        cvDialog.insertBefore(cvEd, cvApp || null);
        cvEdBar.addEventListener('click', () => cvPairSwap('editor'));
        cvEdPaint();
      };
      const cvEdDrop = () => { if (cvEd) { cvEd.remove(); cvEd = cvEdBar = cvEdBody = null; } cvDialog.classList.remove('cv-ed-on', 'cv-ed-big'); };
      const cvEdSync = () => { if (cvEdOn()) { cvEdBuild(); cvDialog.classList.add('cv-ed-on'); } else cvEdDrop(); };
      const cvEdPaint = () => {
        if (!cvEd) return;
        const w = edW(), m = FM.editor.mode(), to = m === 'full' ? (w.toSimple || 'Switch to Simple editor') : (w.toFull || 'Switch to Full editor');
        cvEd.querySelectorAll('.ed-sw').forEach(b => { b.dataset.mode = m; b.setAttribute('aria-label', to); b.title = to; });
        cvEd.querySelectorAll('.ed-opt').forEach(o => { o.classList.toggle('here', o.dataset.k === m); });
      };
      if (FM.editor && FM.editor.onChange) FM.editor.onChange(cvEdPaint);
      window.addEventListener('fm-editor-refuse', e => {
        if (!cvEd || cvDialog.classList.contains('hidden')) return;
        const why = document.getElementById('cv-ed-why'); if (why) why.textContent = (e.detail && e.detail.text) || '';
        cvEd.querySelectorAll('.ed-sw').forEach(b => {
          b.classList.remove('ed-shake'); void b.offsetWidth; b.classList.add('ed-shake');
          clearTimeout(b._edShakeT); const off = () => { clearTimeout(b._edShakeT); b.classList.remove('ed-shake'); b.removeEventListener('animationend', off); };
          b.addEventListener('animationend', off); b._edShakeT = setTimeout(off, 600);
        });
      });
      const cvPhoneMq = window.matchMedia ? window.matchMedia('(max-width: 700px)') : null;
      let cvFlight = [];
      let cvTailHid = null;
      const CV_ED_COL = 159 + 10 + 216 + 10 + 56;
      const CV_BARS_COL = 66 + 10 + 66 + 10 + 66 + 10 + 56;
      const CV_SIDE_NEED = 546 + 16;
      let cvSrc = null;
      const cvAnchorBlock = () => {
        const big = cvPairBig();
        if (cvDialog.classList.contains('cv-side')) return (cvApp && (big === 'friends' || big === 'editor') && document.body.classList.contains('cv-up')) ? cvApp : cvCard;
        return ({ canvas: cvCard, friends: cvFr, editor: cvEd }[big] || cvCard);
      };
      const cvAim = () => {
        if (FM._cvPop) { FM._cvPop(); FM._cvPop = null; }
        if (!document.body.classList.contains('cv-anchored') || !cvSrc || !FM.popFrom) return;
        const b = cvAnchorBlock();
        if (b) FM._cvPop = FM.popFrom(b, cvSrc, { placed: true });
      };
      const cvUi = () => (FM.collab && FM.collab.ui) || null;
      const cvPairBig = () => (cvDialog.classList.contains('cv-none') ? 'none' : cvDialog.classList.contains('cv-ed-big') ? 'editor' : cvDialog.classList.contains('cv-fr-big') ? 'friends' : 'canvas');
      const cvSummary = () => {
        const sz = cvCompute();
        const raw = (fpsSel && fpsSel.value === 'custom') ? (fpsNum ? fpsNum.value : 30) : (fpsSel ? fpsSel.value : 30);
        return (cvAspect === 'custom' ? 'Custom' : cvAspect) + ' · ' + sz.w + ' × ' + sz.h + ' · ' + cvClampFps(raw) + ' fps';
      };
      let cvOpenFp = '';
      const cvPendingFp = () => {
        const sz = cvCompute();
        const raw = (fpsSel && fpsSel.value === 'custom') ? (fpsNum ? fpsNum.value : '') : (fpsSel ? fpsSel.value : '');
        const cw = document.getElementById('cv-cw'), ch = document.getElementById('cv-ch');
        return [sz.w, sz.h, raw, cvBg, cvAspect, cw ? cw.value : '', ch ? ch.value : ''].join('|');
      };
      const friendsUnmount = () => { const U = cvUi(); if (U && U.friendsClosed) U.friendsClosed(); else if (cvFrBody) cvFrBody.textContent = ''; };
      const cvPairApply = (big) => {
        cvDialog.classList.toggle('cv-none', big === 'none');
        cvDialog.classList.toggle('cv-fr-big', big === 'friends');
        cvDialog.classList.toggle('cv-ed-big', big === 'editor');
        cvEdPaint();
        const sub = document.getElementById('cv-mini-sub'); if (sub) sub.textContent = cvSummary();
        [['canvas', 'cv-mini-exp', 'Canvas settings'], ['friends', 'cv-fr-exp', 'Friends'], ['editor', 'cv-ed-what', (edW().title || 'Editor')]].forEach(([k, id, name]) => {
          const b = document.getElementById(id); if (!b) return;
          const open = big === k;
          b.setAttribute('aria-expanded', open ? 'true' : 'false'); b.classList.toggle('is-open', open && !!(FM.newLook && FM.newLook.on && FM.newLook.on()));
          b.setAttribute('aria-label', (open ? 'Close ' : 'Open ') + name);
          const p = b.querySelector('path'); if (p) p.setAttribute('d', open ? CV_COL_D : CV_EXP_D);
          if (k === 'editor') b.title = open ? 'Close ' + name : (edW().what || 'What should you use?');
        });
        cvPendingDot();
        if (cvSrc && document.body.classList.contains('cv-anchored')) cvEdFit(cvSrc.getBoundingClientRect(), document.body.classList.contains('cv-up'));
        const U = cvUi();
        if (U && U.friendsBar) { try { U.friendsBar(); } catch (e) {} }
        if (big === 'friends') {
          if (U && U.renderFriends) U.renderFriends(cvFrBody);
          else if (cvFrBody) cvFrBody.textContent = 'Live sharing is not available here';
        }
      };
      const cvPendingDot = () => {
        const closed = cvPairBig() !== 'canvas', on = !!cvOpenFp && closed && cvPendingFp() !== cvOpenFp;
        if (cvMini) cvMini.classList.toggle('cv-pending', on);
        if (closed) { const x = document.getElementById('cv-mini-exp'); if (x) x.setAttribute('aria-label', on ? 'Open Canvas settings, unapplied changes' : 'Open Canvas settings'); }
      };
      const cvPairSettle = () => {
        const f = cvFlight; cvFlight = [];
        f.forEach(a => { try { a.cancel(); } catch (e) {} });
        [cvCard, cvFr, cvEd, cvApp].filter(Boolean).forEach(b => { ['position', 'left', 'top', 'width', 'height', 'margin', 'zIndex'].forEach(k => { b.style[k] = ''; }); b.classList.remove('cv-xfade'); });
        if (cvTailHid) { cvTailHid.style.visibility = ''; cvTailHid = null; }
        if (cvMini) cvMini.style.top = '';
        if (cvEdBar) cvEdBar.style.top = '';
        cvDialog.classList.remove('cv-flying');
        if (!cvDialog.classList.contains('cv-fr-big')) friendsUnmount();
      };
      const cvPairSwap = (to) => {
        if (cvDialog.classList.contains('hidden') || !cvDialog.classList.contains('cv-pair')) return;
        if (cvPairBig() === to) to = 'none';
        if (to === 'editor' && !cvEd) return;
        cvPairSettle();
        try {
          cvDialog.getAnimations({ subtree: true }).forEach(a => {
            const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
            if (t && isFinite(t.endTime)) a.finish();
          });
        } catch (e) {}
        const from = cvPairBig();
        const ae = document.activeElement;
        const hadExp = !!(ae && cvDialog.contains(ae) && ((ae.classList && ae.classList.contains('cv-mini-exp')) || ae.id === 'cv-ed-what'));
        if (ae && cvDialog.contains(ae) && ae.blur) ae.blur();
        const EXP = { canvas: 'cv-mini-exp', friends: 'cv-fr-exp', editor: 'cv-ed-what' };
        const refocus = () => {
          if (!hadExp) return;
          const b = document.getElementById(EXP[from === 'none' ? to : from]);
          if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) {} }
        };
        const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (!reduce && FM._fc3Turn && cvDialog.classList.contains('fc3')) { FM._fc3Turn(to === 'none', () => { cvPairApply(to); cvPairSettle(); cvAim(); refocus(); }); return; }
        if (reduce || !cvCard || !cvFr || !cvCard.animate) { cvPairApply(to); cvPairSettle(); cvAim(); refocus(); return; }
        const KEY = new Map([[cvCard, 'canvas'], [cvFr, 'friends']]); if (cvEd) KEY.set(cvEd, 'editor'); if (cvApp) KEY.set(cvApp, 'app');
        const blocks = [cvCard, cvFr, cvEd, cvApp].filter(Boolean);
        const cardShrinks = from === 'canvas';
        const st = cardShrinks ? cvCard.scrollTop : 0;
        const first = blocks.map(b => b.getBoundingClientRect());
        cvPairApply(to);
        blocks.forEach(b => { try { b.getAnimations().forEach(a => a.finish()); } catch (e) {} });
        const last = blocks.map(b => b.getBoundingClientRect());
        blocks.forEach((b, i) => {
          b.style.position = 'fixed'; b.style.margin = '0';
          b.style.left = last[i].left + 'px'; b.style.width = last[i].width + 'px';
          b.style.top = last[i].top + 'px'; b.style.height = last[i].height + 'px';
          b.style.zIndex = KEY.get(b) === to ? '3' : KEY.get(b) === from ? '2' : '1';
          if (KEY.get(b) === to || KEY.get(b) === from) b.classList.add('cv-xfade');
        });
        const tailOn = blocks.find(b => b._popTail && b._popTail.isConnected);
        if (tailOn && tailOn !== cvAnchorBlock()) { cvTailHid = tailOn._popTail; cvTailHid.style.visibility = 'hidden'; }
        cvDialog.classList.add('cv-flying');
        if (cardShrinks && st) { cvCard.scrollTop = st; if (cvMini) cvMini.style.top = st + 'px'; }
        const DUR = 460, EASE = 'cubic-bezier(.2,.85,.25,1.06)';
        const anim = (node, frames, o) => { if (node && node.animate) cvFlight.push(node.animate(frames, Object.assign({ duration: DUR, fill: 'both' }, o || {}))); };
        const CONTENT = b => b === cvCard ? Array.prototype.filter.call(cvCard.children, k => k !== cvMini) : b === cvFr ? [cvFrBody] : [cvEdBody];
        blocks.forEach((b, i) => {
          anim(b, [{ left: first[i].left + 'px', width: first[i].width + 'px', top: first[i].top + 'px', height: first[i].height + 'px' },
                   { left: last[i].left + 'px', width: last[i].width + 'px', top: last[i].top + 'px', height: last[i].height + 'px' }], { easing: EASE });
          const k = KEY.get(b);
          if (k !== to && k !== from) return;
          const growing = k === to;
          CONTENT(b).forEach(c => anim(c, growing ? [{ opacity: 0 }, { opacity: 0, offset: .15 }, { opacity: 1, offset: .6 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: .25 }, { opacity: 0 }]));
        });
        const mine = cvFlight.slice();
        Promise.all(mine.map(a => a.finished)).then(() => { if (cvFlight.length && cvFlight[0] === mine[0]) { cvPairSettle(); cvAim(); } }, () => {});
        refocus();
      };
      if (cvFrBar) cvFrBar.addEventListener('click', () => cvPairSwap('friends'));
      if (cvMini) cvMini.addEventListener('click', () => cvPairSwap('canvas'));
      const cvEdFit = (sr, up) => {
        const room = sr ? (up ? sr.top - 24 : window.innerHeight - sr.bottom - 24) : Infinity;
        const on = !!(sr && cvDialog.classList.contains('cv-ed-on') && cvDialog.classList.contains('cv-side')
          && !cvDialog.classList.contains('cv-none')
          && room < CV_ED_COL);
        cvDialog.classList.toggle('cv-ed-short', on);
        cvDialog.classList.toggle('cv-tight', !!sr && cvDialog.classList.contains('cv-side') && room < CV_BARS_COL);
        if (on) {
          cvDialog.style.setProperty('--cv-cog-mid', Math.round((sr.top + sr.bottom) / 2) + 'px');
          cvDialog.style.setProperty('--cv-cog-left', Math.round(window.innerWidth - sr.left) + 'px');
        } else { cvDialog.style.removeProperty('--cv-cog-mid'); cvDialog.style.removeProperty('--cv-cog-left'); }
      };
      const cvPlace = (src) => {
        if (src && !(src.getBoundingClientRect().width > 0) && window.matchMedia('(min-width: 701px)').matches) src = document.getElementById('btn-settings') || src;
        cvSrc = src || null;
        const sr = src && src.getBoundingClientRect();
        if (sr && sr.width > 0 && window.matchMedia('(min-width: 701px)').matches) {
          cvDialog.style.setProperty('--cv-anchor-right', Math.max(8, Math.round(window.innerWidth - sr.right)) + 'px');
          const roomAbove = sr.top - 16, roomBelow = window.innerHeight - sr.bottom - 16;
          const up = roomAbove >= roomBelow;
          document.body.classList.toggle('cv-up', up);
          cvDialog.style.setProperty('--cv-anchor-top', Math.round(sr.bottom + 8) + 'px');
          cvDialog.style.setProperty('--cv-anchor-bottom', Math.max(8, Math.round(window.innerHeight - sr.top + 8)) + 'px');
          document.body.classList.add('cv-anchored');
          cvDialog.classList.toggle('cv-side', sr.right >= CV_SIDE_NEED);
          cvEdFit(sr, up);
        } else {
          cvDialog.style.removeProperty('--cv-anchor-right');
          cvDialog.style.removeProperty('--cv-anchor-top');
          cvDialog.style.removeProperty('--cv-anchor-bottom');
          document.body.classList.remove('cv-anchored', 'cv-up');
          cvDialog.classList.remove('cv-side');
          cvEdFit(null);
        }
        cvAim();
      };
      const cvOnWidth = () => {
        if (cvDialog.classList.contains('hidden')) return;
        cvPairSettle();
        setTimeout(() => {
          if (cvDialog.classList.contains('hidden')) return;
          cvPlace(cvSrc);
        }, 0);
      };
      let cvWidthOn = false;
      const cvWatchWidth = (on) => {
        if (!cvPhoneMq || on === cvWidthOn) return;
        cvWidthOn = on;
        try {
          if (on) { if (cvPhoneMq.addEventListener) cvPhoneMq.addEventListener('change', cvOnWidth); else if (cvPhoneMq.addListener) cvPhoneMq.addListener(cvOnWidth); }
          else { if (cvPhoneMq.removeEventListener) cvPhoneMq.removeEventListener('change', cvOnWidth); else if (cvPhoneMq.removeListener) cvPhoneMq.removeListener(cvOnWidth); }
        } catch (e) {}
      };
      const openCanvasDialog = (opts) => {
        const o = opts || {};
        if (FM.notepad && FM.notepad.aside) FM.notepad.aside();
        cvOpenFp = '';
        cvPicked = false;
        cvPairSettle();
        cvDetect();
        const cw = document.getElementById('cv-cw'), ch = document.getElementById('cv-ch');
        if (cw) cw.value = FM.scene.project.width; if (ch) ch.value = FM.scene.project.height;
        const cur = String(FM.scene.project.fps || 30);
        if (fpsSel) {
          if (fpsHasRow(cur)) { fpsSel.value = cur; if (fpsNum) fpsNum.value = cur; if (fpsCustomRow) fpsCustomRow.classList.add('hidden'); }
          else { fpsSel.value = 'custom'; if (fpsNum) fpsNum.value = cur; if (fpsCustomRow) fpsCustomRow.classList.remove('hidden'); }
        }
        const pb = FM.scene.project.background;
        cvBg = /^#[0-9a-f]{6}$/i.test(String(pb || '')) ? pb : 'none';
        cvBgSync();
        cvUpdate();
        cvDialog.classList.add('cv-pair', 'cv-bars');
        cvEdSync();
        cvPairApply(o.block === 'friends' ? 'friends' : o.block === 'none' ? 'none' : 'canvas');
        if (!cvDialog.classList.contains('cv-fr-big')) friendsUnmount();
        cvPlace(o.from || (FM.settings && FM.settings.lastCanvasOpener) || document.getElementById('btn-settings'));
        cvWatchWidth(true);
        cvRoleNote();
        if (FM._fc3Here) FM._fc3Here();
        cvDialog.classList.remove('cv-leaving');
        cvDialog.classList.remove('hidden');
        cvStagger();
        const cvBack = FM.settings && FM.settings.lastCanvasOpener;
        FM.modalFocus(cvDialog, o.from || (cvBack && cvBack.isConnected && cvBack.getClientRects().length ? cvBack : null) || document.activeElement);
        cvOpenFp = cvPendingFp();
        cvPendingDot();
      };
      const cvClose = () => {
        cvPairSettle();
        clearTimeout(cvPeekT); cvDialog.classList.remove('cv-peek', 'cv-peek-back');
        friendsUnmount();
        cvWatchWidth(false);
        cvSrc = null; cvDialog.classList.remove('cv-side');
        cvEdFit(null);
        (FM._cvPop && (FM._cvPop(), FM._cvPop = null), document.body.classList.remove('cv-anchored', 'cv-up'));
        cvDialog.classList.add('hidden');
        FM.modalFocus(cvDialog, null);
      };
      FM.closeCanvasDialog = cvClose;
      const cvAway = () => { if (FM._fc3Leave) FM._fc3Leave(cvClose); else cvClose(); };
      let cvStaggerN = 0;
      const cvStagger = (leaving) => {
        const up = document.body.classList.contains('cv-anchored') && document.body.classList.contains('cv-up');
        [cvEd, cvFr, cvCard, cvApp].filter(b => b && b.getClientRects().length)
          .map(b => ({ b: b, t: b.offsetTop, e: b.offsetTop + b.offsetHeight }))
          .sort((x, y) => up ? y.e - x.e : x.t - y.t)
          .forEach((x, i) => x.b.style.setProperty('--cv-i', String(i)));
        const n = ++cvStaggerN;
        if (leaving) return;
        const kids = Array.from(cvDialog.children);
        const clear = () => { if (n === cvStaggerN && !cvDialog.classList.contains('cv-leaving')) kids.forEach(b => b.style.removeProperty('--cv-i')); };
        Promise.all(kids.reduce((all, b) => all.concat(b.getAnimations ? b.getAnimations() : []), []).map(a => a.finished)).then(clear, clear);
      };
      FM._cvLeave = () => {
        if (cvDialog.classList.contains('hidden')) return;
        const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        cvPairSettle();
        if (reduce || !cvDialog.getAnimations) { cvClose(); return; }
        try { cvDialog.getAnimations({ subtree: true }).forEach(a => { const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null; if (t && isFinite(t.endTime)) a.finish(); }); } catch (e) {}
        cvStagger(true);
        cvDialog.classList.add('cv-leaving');
        const mine = cvDialog.getAnimations({ subtree: true }).filter(a => a.animationName === 'cv-leave' || a.animationName === 'cv-leave-app');
        let done = false;
        const fin = () => { if (done) return; done = true; if (cvDialog.classList.contains('cv-leaving') && !cvDialog.classList.contains('hidden')) cvClose(); cvDialog.classList.remove('cv-leaving'); };
        if (!mine.length) { fin(); return; }
        Promise.all(mine.map(a => a.finished)).then(fin, fin);
        setTimeout(fin, 400);
      };
      if (FM.settings && FM.settings.onChange) FM.settings.onChange(() => {
        if (cvDialog.classList.contains('hidden')) return;
        const onScreen = !!(cvSrc && cvSrc.isConnected && cvSrc.getBoundingClientRect().width > 0);
        cvPlace(onScreen ? cvSrc : document.getElementById('btn-settings'));
      });
      FM.canvasPairFollow = () => {
        if (cvDialog.classList.contains('hidden') || !cvSrc) return;
        cvPlace(cvSrc);
      };
      const cvRoleNote = () => {
        const CL = FM.collab;
        const ro = !!(CL && CL.active && CL.readOnly && CL.readOnly());
        const card = cvDialog.querySelector('.export-card');
        let n = document.getElementById('cv-ro');
        if (ro && !n && card) {
          n = document.createElement('div');
          n.id = 'cv-ro'; n.className = 'cv-oversize cv-ro'; n.setAttribute('role', 'note');
          const t = card.querySelector('.export-title');
          card.insertBefore(n, t ? t.nextSibling : card.firstChild);
        }
        if (n) {
          n.classList.toggle('hidden', !ro);
          n.textContent = ro ? ((CL.myRole && CL.myRole() === 'commenter' ? 'You can comment on this project, not change its canvas' : 'View only')
            + '. The canvas belongs to everyone in it, so only an editor can change it.') : '';
        }
        const go = document.getElementById('cv-go');
        if (go) { go.disabled = ro; go.setAttribute('aria-disabled', ro ? 'true' : 'false'); cvDialog.classList.toggle('cv-noedit', ro); }
      };
      FM.openCanvasDialog = openCanvasDialog;
      canvasBtn.addEventListener('click', () => {
        if (!cvDialog.classList.contains('hidden')) { const c = document.getElementById('cv-cancel'); if (c) c.click(); else cvDialog.classList.add('hidden'); return; }
        openCanvasDialog({ block: 'none' });
      });
      document.querySelectorAll('#canvas-dialog .cv-bg-sw').forEach(b => b.addEventListener('click', () => { cvBg = b.dataset.bg; cvBgSync(); }));
      { const bgInp = document.getElementById('cv-bg'); if (bgInp) bgInp.addEventListener('input', () => { cvBg = bgInp.value; cvBgSync(); }); }
      document.querySelectorAll('.aspect-chip').forEach(chip => chip.addEventListener('click', () => { cvAspect = chip.dataset.aspect; cvUpdate(); }));
      document.getElementById('cv-res').addEventListener('change', cvUpdate);
      ['cv-cw', 'cv-ch'].forEach(id => { const inp = document.getElementById(id); if (inp) { inp.addEventListener('input', cvUpdate); FM.boxSays(inp, () => cvClampDim(inp.value)); } });
      FM.boxSays(fpsNum, () => cvClampFps(fpsNum.value));
      if (fpsSel) fpsSel.addEventListener('change', () => { if (fpsCustomRow) fpsCustomRow.classList.toggle('hidden', fpsSel.value !== 'custom'); });
      if (cvCard) ['click', 'input', 'change'].forEach(t => cvCard.addEventListener(t, () => { const s = document.getElementById('cv-mini-sub'); if (s) s.textContent = cvSummary(); }));
      let cvDownOnScrim = false;
      cvDialog.addEventListener('pointerdown', (e) => { cvDownOnScrim = e.target === cvDialog; });
      cvDialog.addEventListener('click', (e) => {
        const began = cvDownOnScrim; cvDownOnScrim = false;
        if (e.target !== cvDialog || !began) return;
        cvAway();
      });
      document.getElementById('cv-cancel').addEventListener('click', () => cvClose());
      let cvPicked = false;
      cvDialog.addEventListener('click', e => { if (e.target.closest && e.target.closest('.aspect-chip[data-aspect]')) cvPicked = true; });
      ['input', 'change'].forEach(ev => cvDialog.addEventListener(ev, e => { if (e.target && /^cv-(res|cw|ch)$/.test(e.target.id)) cvPicked = true; }));
      const cvApply = (s) => {
        const P0w = FM.scene.project.width, P0h = FM.scene.project.height;
        const whole = FM.spine && FM.spine.framed ? FM.spine.framed() : [];
        const kept = FM.spine && FM.spine.followKeep ? FM.spine.followKeep() : null;
        const scaleBox = document.getElementById('cv-scale');
        const wantScale = !scaleBox || scaleBox.checked;
        if (wantScale && FM.scene.layers.length && (s.w !== P0w || s.h !== P0h)) {
          const r = FM.rescaleProjectContents(FM.scene.layers, P0w, P0h, s.w, s.h);
          if (r && FM.toast && Math.abs(r.k - 1) > 1e-6) {
            FM.toast('Canvas ' + s.w + '\u00d7' + s.h + ': ' + r.layers + ' layer' + (r.layers === 1 ? '' : 's') + ' scaled to match. Undo puts it back.', 3600);
          }
        }
        FM.scene.project.width = s.w; FM.scene.project.height = s.h;
        if (s.w !== P0w || s.h !== P0h || s.picked) FM.scene.project.sizePicked = true;
        FM.scene.project.fps = s.fps;
        FM.scene.project.background = cvBg === 'none' ? null : cvBg;
        if (whole.length && (s.w !== P0w || s.h !== P0h)) FM.spine.coverFrames(whole);
        if ((s.w !== P0w || s.h !== P0h) && FM.editor && FM.editor.isSimple && FM.editor.isSimple()) FM.spine.coverBackground();
        if (kept && (s.w !== P0w || s.h !== P0h)) kept();
        resizeCanvas(); refreshAll();
        if (FM.history) FM.history.commit();
        cvAway();
      };
      document.getElementById('cv-go').addEventListener('click', () => {
        const s = cvCompute(); s.picked = cvPicked;
        const rawFps = (fpsSel && fpsSel.value === 'custom') ? (fpsNum ? fpsNum.value : 30) : (fpsSel ? fpsSel.value : 30);
        s.fps = cvClampFps(rawFps);
        const CL = FM.collab;
        if (CL && CL.active && CL.readOnly && CL.readOnly()) { cvRoleNote(); return; }
        const P0 = FM.scene.project;
        if (CL && CL.othersHere && CL.othersHere() && FM.ask && (s.w !== P0.width || s.h !== P0.height || s.fps !== (P0.fps || 30))) {
          FM.ask({ title: 'Change the canvas for everyone?', ok: 'Change it',
            message: 'This changes the canvas to ' + s.w + ' × ' + s.h + ' at ' + s.fps + ' fps for everyone in this project, not only for you.' })
            .then(yes => { if (yes) cvApply(s); });
          return;
        }
        cvApply(s);
      });
    }
    if (cvDialog) {
      const fc3Mq = window.matchMedia ? window.matchMedia('(max-width: 700px)') : null;
      const fc3On = () => !!(fc3Mq && fc3Mq.matches && FM._fullLook && FM._fullLook());
      const fc3Cog = () => ['m-settings', 'btn-settings'].map(id => document.getElementById(id)).find(b => b && b.getClientRects().length) || null;
      const fc3Done = document.createElement('button');
      fc3Done.type = 'button'; fc3Done.id = 'fc3-done'; fc3Done.className = 'btn btn-accent'; fc3Done.textContent = 'Done';
      fc3Done.addEventListener('click', () => { if (FM.closeCanvasDialog) fc3Down(FM.closeCanvasDialog); });
      const fc3Pv = document.createElement('div'); fc3Pv.id = 'fc3-pv'; fc3Pv.setAttribute('aria-hidden', 'true'); fc3Pv.hidden = true;
      const fc3CanvasUp = () => { const b = document.getElementById('cv-mini-exp'); return !cvDialog.classList.contains('cv-none') && !!(b && b.getAttribute('aria-expanded') === 'true'); };
      const fc3Pend = () => { const m = /(\d+)\s*\D\s*(\d+)/.exec((document.getElementById('cv-size') || {}).textContent || ''); return m ? { w: +m[1], h: +m[2] } : null; };
      const fc3Place = () => {
        const cog = fc3Cog(), r = cog ? cog.getBoundingClientRect() : null, vh = window.innerHeight;
        const top = r ? Math.round(r.bottom + 16) : 116;
        cvDialog.style.setProperty('--fc3-top', top + 'px');
        cvDialog.style.setProperty('--fc3-ptr', Math.round(r ? r.left + r.width / 2 : window.innerWidth - 60) + 'px');
        const st = document.getElementById('stage'), sr = st ? st.getBoundingClientRect() : null, hasSt = !!(sr && sr.height > 0);
        let pt = hasSt ? sr.bottom : vh * .45;
        pt = Math.min(pt, vh - 360);
        if (hasSt) pt = Math.max(pt, sr.top + 160);
        pt = Math.max(top - 16, Math.round(pt));
        cvDialog.style.setProperty('--fc3-page', pt + 'px');
        let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
        Array.prototype.forEach.call(cvDialog.classList.contains('cv-flying') ? [] : cvDialog.children, k => {
          if (k === fc3Done || !k.getClientRects().length) return;
          L = Math.min(L, k.offsetLeft); T = Math.min(T, k.offsetTop); R = Math.max(R, k.offsetLeft + k.offsetWidth); B = Math.max(B, k.offsetTop + k.offsetHeight);
        });
        if (R > L) {
          cvDialog.style.setProperty('--fc3-cl', (L - 7) + 'px'); cvDialog.style.setProperty('--fc3-ct', (T - 7) + 'px');
          cvDialog.style.setProperty('--fc3-cw', (R - L + 14) + 'px'); cvDialog.style.setProperty('--fc3-ch', (B - T + 14) + 'px');
        }
        const p = fc3Pend(), P = FM.scene && FM.scene.project;
        const show = !!(p && P && hasSt && fc3CanvasUp() && (p.w !== P.width || p.h !== P.height));
        fc3Pv.hidden = !show;
        if (show) {
          const aw = Math.max(20, sr.width - 24), ah = Math.max(20, pt - sr.top - 24), k = Math.min(aw / p.w, ah / p.h);
          const w = Math.round(p.w * k), h = Math.round(p.h * k);
          fc3Pv.style.left = Math.round(sr.left + 12 + (aw - w) / 2) + 'px'; fc3Pv.style.top = Math.round(sr.top + 12 + (ah - h) / 2) + 'px';
          fc3Pv.style.width = w + 'px'; fc3Pv.style.height = h + 'px';
        }
      };
      const fc3Go = document.getElementById('cv-go');
      const fc3Chips = [];
      const fc3ChipPaint = () => fc3Chips.forEach(c => c.row.querySelectorAll('.fc3-chip').forEach(b => { const on = b.dataset.v === c.sel.value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }));
      const fc3ChipRow = (sel, label) => {
        const row = document.createElement('div'); row.className = 'fc3-chips'; row.dataset.n = String(sel.options.length);
        row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
        Array.prototype.forEach.call(sel.options, o => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'fc3-chip'; b.dataset.v = o.value;
          const t = String(o.textContent).replace(/ fps$/, ''), m = /^(\d+p) \((\w+)\)$/.exec(t);
          if (m) { b.appendChild(document.createTextNode(m[1])); const s = document.createElement('small'); s.textContent = m[2]; b.appendChild(s); } else b.textContent = t;
          b.addEventListener('click', () => { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); fc3ChipPaint(); });
          row.appendChild(b);
        });
        return row;
      };
      const fc3ChipsOn = on => {
        if (on && !fc3Chips.length) {
          [['cv-res', 'Resolution'], ['cv-fps', 'Frame rate']].forEach(p => {
            const sel = document.getElementById(p[0]), field = sel && sel.closest('.field');
            if (!sel || !field || !field.parentNode) return;
            const row = fc3ChipRow(sel, p[1]);
            field.parentNode.insertBefore(row, field.nextSibling);
            fc3Chips.push({ sel: sel, row: row });
          });
        } else if (!on && fc3Chips.length) fc3Chips.splice(0).forEach(c => c.row.remove());
        if (on) fc3ChipPaint();
      };
      let fc3Was = '';
      const fc3Rise = () => {
        const now = !cvDialog.classList.contains('hidden') && cvDialog.classList.contains('fc3') ? (cvDialog.classList.contains('cv-none') ? 'menu' : 'page') : '';
        if (now === 'page' && fc3Was !== 'page' && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
          const up = window.innerHeight - (parseFloat(cvDialog.style.getPropertyValue('--fc3-page')) || window.innerHeight * .45);
          if (cvDialog.animate) cvDialog.animate([{ transform: 'translateY(' + Math.max(0, Math.round(up)) + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
        }
        fc3Was = now;
      };
      let fc3Stop = null;
      const fc3Calm = () => !cvDialog.animate || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const fc3Play = (frames, ms, then) => {
        const a = cvDialog.animate(frames, { duration: ms, easing: 'ease-in', fill: 'forwards' }); let done = false;
        const end = go => { if (done) return; done = true; fc3Stop = null; if (go && !cvDialog.classList.contains('hidden')) then(); a.cancel(); };
        fc3Stop = () => end(false); a.finished.then(() => end(true), () => end(true)); setTimeout(() => end(true), ms + 120);
      };
      const fc3Down = then => {
        if (fc3Stop) return;
        if (fc3Calm() || cvDialog.classList.contains('hidden') || !cvDialog.classList.contains('fc3') || cvDialog.classList.contains('cv-none')) { then(); return; }
        const down = window.innerHeight - (parseFloat(cvDialog.style.getPropertyValue('--fc3-page')) || window.innerHeight * .45);
        fc3Play([{ transform: 'none' }, { transform: 'translateY(' + Math.max(0, Math.round(down)) + 'px)' }], 190, then);
      };
      const fc3In = ms => { if (!fc3Calm()) cvDialog.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-out' }); };
      FM._fc3Turn = (menu, change) => { if (!menu) { if (!fc3Stop) change(); return; } fc3Down(() => { change(); fc3In(140); }); };
      FM._fc3Leave = close => fc3Down(close);
      FM._fc3Here = () => { if (fc3Stop) fc3Stop(); };
      const rowsLeave = FM._cvLeave;
      FM._cvLeave = () => {
        if (fc3Stop || fc3Calm() || !cvDialog.classList.contains('fc3') || cvDialog.classList.contains('hidden')) { if (rowsLeave) rowsLeave(); return; }
        cvDialog.classList.add('cv-leaving');
        fc3Play([{ opacity: 1 }, { opacity: 0 }], 140, () => { cvDialog.classList.remove('cv-leaving'); FM.closeCanvasDialog(); });
      };
      const fitRow = document.getElementById('cv-scale-row'), fitBox = document.getElementById('cv-scale'), fitSw = document.createElement('span');
      fitSw.className = 'set-switch'; fitSw.setAttribute('aria-hidden', 'true'); fitSw.appendChild(document.createElement('span')).className = 'set-knob';
      const fitSync = () => {
        if (!fitRow || !fitBox) return;
        const sw = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
        fitSw.classList.toggle('on', fitBox.checked);
        if (sw === fitRow.classList.contains('cv-sw')) return;
        fitRow.classList.toggle('cv-sw', sw);
        if (sw) { fitBox.setAttribute('role', 'switch'); fitRow.appendChild(fitSw); } else { fitBox.removeAttribute('role'); fitSw.remove(); }
      };
      if (fitBox) fitBox.addEventListener('change', fitSync);
      const fc3Order = on => {
        const fr = document.getElementById('cv-friends'), app = document.getElementById('cv-app'), at = document.activeElement;
        const ed = Array.prototype.find.call(cvDialog.children, k => k.getAttribute('role') === 'group' && k !== fr && k !== app), next = on ? fr : app;
        if (!ed || !next || ed.nextElementSibling === next) return;
        cvDialog.insertBefore(ed, next);
        if (at && at !== document.activeElement && ed.contains(at)) { try { at.focus({ preventScroll: true }); } catch (e) {} }
      };
      const fc3Sync = () => {
        const open = !cvDialog.classList.contains('hidden'), on = fc3On(), lk = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
        ['cv-mini-exp', 'cv-fr-exp', 'cv-ed-what'].forEach(id => { const b = document.getElementById(id); if (b) b.classList.toggle('is-open', lk && b.getAttribute('aria-expanded') === 'true'); });
        fitSync(); fc3Order(on);
        if (open && cvDialog.classList.contains('fc3') !== on) fc3In(200);
        cvDialog.classList.toggle('fc3', on);
        document.body.classList.toggle('fc3-up', on && open);
        fc3ChipsOn(on && open);
        if (on && open) {
          if (fc3Done.parentNode !== cvDialog) cvDialog.appendChild(fc3Done);
          if (fc3Pv.parentNode !== document.body) document.body.appendChild(fc3Pv);
          if (fc3Go && !fc3Go.dataset.fc3Was) { fc3Go.dataset.fc3Was = fc3Go.textContent; fc3Go.textContent = 'Done'; }
          fc3Place();
          fc3Rise();
        } else {
          fc3Was = '';
          if (fc3Done.parentNode) fc3Done.remove();
          fc3Pv.hidden = true; if (fc3Pv.parentNode) fc3Pv.remove();
          if (fc3Go && fc3Go.dataset.fc3Was) { fc3Go.textContent = fc3Go.dataset.fc3Was; delete fc3Go.dataset.fc3Was; }
        }
      };
      new MutationObserver(fc3Sync).observe(cvDialog, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(fc3Sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      window.addEventListener('fm-look', fc3Sync);
      if (fc3Mq) { if (fc3Mq.addEventListener) fc3Mq.addEventListener('change', fc3Sync); else if (fc3Mq.addListener) fc3Mq.addListener(fc3Sync); }
      window.addEventListener('resize', () => { if (cvDialog.classList.contains('fc3') && !cvDialog.classList.contains('hidden')) fc3Place(); });
      ['cv-mini-exp', 'cv-fr-exp'].forEach(id => { const b = document.getElementById(id); if (b) new MutationObserver(fc3Sync).observe(b, { attributes: true, attributeFilter: ['aria-expanded'] }); });
      if (FM.sheetPull) FM.sheetPull(cvDialog, {
        sheet: () => { const b = cvDialog.querySelector('.cv-mini-exp.is-open'); let n = b; while (n && n.parentElement !== cvDialog) n = n.parentElement; return n; },
        move: () => cvDialog,
        can: () => cvDialog.classList.contains('fc3') && !cvDialog.classList.contains('hidden') && !cvDialog.classList.contains('cv-none'),
        close: () => FM.closeCanvasDialog(),
      });
      { const sz = document.getElementById('cv-size'); if (sz) new MutationObserver(() => { if (cvDialog.classList.contains('fc3') && !cvDialog.classList.contains('hidden')) fc3Place(); }).observe(sz, { childList: true, characterData: true, subtree: true }); }
      fc3Sync();
    }
    document.getElementById('exp-cancel').addEventListener('click', hideExportDialog);
    { const c = document.querySelector('#export-dialog .export-card'); if (c && FM.sheetPull) FM.sheetPull(c, { can: () => !!c.closest('[data-n-full]') && !FM._exporting, close: () => document.getElementById('exp-cancel').click() }); }
    document.getElementById('exp-go').addEventListener('click', runExport);
    { const ef = document.getElementById('exp-format'); if (ef) ef.addEventListener('change', syncExportFormat); }
    document.getElementById('export-cancel').addEventListener('click', () => { FM._exportCancel = true; });
    const stage = document.getElementById('stage');
    ['dragenter', 'dragover'].forEach(ev => stage.addEventListener(ev, e => { e.preventDefault(); stage.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach(ev => stage.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || e.target === stage) stage.classList.remove('dragover'); }));
    const carriesFiles = e => { const t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; };
    window.addEventListener('dragover', e => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = FM.overlayOwnsScreen() ? 'none' : 'copy';
    });
    window.addEventListener('drop', e => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      stage.classList.remove('dragover');
      if (FM.overlayOwnsScreen()) return;
      if (e.dataTransfer.files.length) handleFiles(Array.from(e.dataTransfer.files));
    });
    const OVERLAY_COVERS = 0.9;
    FM.overlayOwnsScreen = function () {
      if (FM.home && FM.home.isOpen && FM.home.isOpen()) return true;
      if (FM.settings && FM.settings.isOpen && FM.settings.isOpen()) return true;
      const vw = window.innerWidth, vh = window.innerHeight;
      if (!vw || !vh || !document.elementsFromPoint) return false;
      const stack = document.elementsFromPoint(vw / 2, vh / 2) || [];
      for (let i = 0; i < stack.length; i++) {
        const el = stack[i];
        if (el === document.body || el === document.documentElement) break;
        if (getComputedStyle(el).position !== 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.width >= vw * OVERLAY_COVERS && r.height >= vh * OVERLAY_COVERS) return true;
      }
      return false;
    };
    let _nudged = false;
    const otherScriptLetter = e => {
      const k = String(e.key || ''), c = String(e.code || '');
      return (/^[\p{L}\p{M}]$/u.test(k) && !/\p{Script=Latin}/u.test(k) && /^Key[A-Z]$/.test(c)) ? c.slice(3).toLowerCase() : '';
    };
    FM._otherScriptLetter = otherScriptLetter;
    const typingText = t => !!(t && (t.tagName === 'TEXTAREA' || t.isContentEditable ||
      (t.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button|submit)$/i.test(t.type || ''))));
    window.addEventListener('keydown', e => {
      const mod = e.metaKey || e.ctrlKey;
      const tgt = e.target;
      const inEdit = !!(tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable));
      const isEscape = e.code === 'Escape' || e.key === 'Escape';
      if (e.key === '?' && !inEdit && !e.metaKey && !e.ctrlKey && FM.shortcuts && FM.shortcuts.isOpen()) { e.preventDefault(); FM.shortcuts.hide(); return; }
      if (!isEscape && FM.overlayOwnsScreen()) return;
      const boxed = inEdit && !(isEscape && !typingText(tgt) && document.body.classList.contains('fxb-desk3'));
      if (!boxed && FM.fxSheetOpen && FM.fxSheetOpen() && !FM.overlayOwnsScreen()) {
        const beside = document.body.classList.contains('fxb-desk3');
        const picking = beside && isEscape && FM.eyedropper && FM.eyedropper.isActive && FM.eyedropper.isActive();
        const steps = beside && mod && (/^[zy]$/i.test(String(e.key || '')) || /^[zy]$/.test(otherScriptLetter(e)));
        if (isEscape && !picking) { e.preventDefault(); if (FM.fxSheetExit) FM.fxSheetExit(); }
        if (!mod && !e.altKey && /^Key[ASD]$/.test(e.code || '') && FM.fxSheetClipKey && FM.fullEditor()) { e.preventDefault(); if (!e.repeat) FM.fxSheetClipKey(e.code.charAt(3).toLowerCase()); return; }
        if (!picking && !steps) return;
      }
      const undoes = mod && !(tgt && tgt.closest && tgt.closest('.fx-v2-hit')) && (/^[zy]$/i.test(String(e.key || '')) || /^[zy]$/.test(otherScriptLetter(e)));
      if (!isEscape && !inEdit && !undoes && ((FM.fxB4r && FM.fxB4r.isOpen() && !FM.fxSheetOpen()) || document.querySelector('#ar-sheet, #msx-sheet, .np-fn4p'))) return;
      if (!isEscape && FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive()) return;
      if (!inEdit && FM.drawTool && FM.drawTool.active) {
        if (mod ? /^[dDaA]$/.test(e.key) : /^(Space|Tab|Backspace|Delete|Home|End|Arrow)/.test(e.code || '')) e.preventDefault();
        return;
      }
      if (!inEdit && FM.editor && FM.editor.onKey && FM.editor.onKey(e)) return;
      const staleRepeat = e.repeat && (performance.now() - e.timeStamp) > 100;
      if (mod && (e.key === 'z' || e.key === 'Z' || otherScriptLetter(e) === 'z')) {
        if (inEdit && typingText(tgt)) return;
        e.preventDefault();
        if (staleRepeat) return;
        FM.stepPressed(e.shiftKey ? 1 : -1);
        return;
      }
      if (mod && (e.key === 'y' || e.key === 'Y' || otherScriptLetter(e) === 'y')) { if (inEdit && typingText(tgt)) return; e.preventDefault(); if (staleRepeat) return; FM.stepPressed(1); return; }
      if (mod && (e.key === 'd' || e.key === 'D')) {
        if (inEdit) return;
        e.preventDefault();
        if (FM.scene.selectedId) FM.duplicateSelection();
        return;
      }
      if (mod && (e.key === 'c' || e.key === 'C' || otherScriptLetter(e) === 'c')) {
        if (inEdit) return;
        const sel = window.getSelection && window.getSelection();
        if (sel && String(sel).length) return;
        e.preventDefault();
        if (FM.copySelection) FM.copySelection({ clips: copyFromTimeline });
        return;
      }
      if (mod && (e.key === 'v' || e.key === 'V' || otherScriptLetter(e) === 'v')) {
        if (inEdit) return;
        e.preventDefault();
        if (FM.pasteClipboard) FM.pasteClipboard();
        return;
      }
      if (mod && (e.key === 'a' || e.key === 'A' || otherScriptLetter(e) === 'a')) {
        if (inEdit) return;
        e.preventDefault();
        if (FM.selectAll) FM.selectAll();
        return;
      }
      if (mod) return;
      if (inEdit && isEscape && tgt.closest && tgt.closest('.np-scrim') && FM.notepad && FM.notepad.escape) {
        if (!e.defaultPrevented && FM.notepad.escape()) e.preventDefault();
        return;
      }
      if (inEdit && !(/^Key[ASDM]$/.test(e.code) && !mod && !e.altKey && tgt.tagName !== 'SELECT' && !typingText(tgt))) return;
      if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; FM.togglePlay(e); }
      else if (e.key === '?') { e.preventDefault(); if (FM.shortcuts) FM.shortcuts.toggle(); }
      else if (e.code.indexOf('Arrow') === 0) {
        const selForNudge = (FM.selectionIds ? FM.selectionIds() : (FM.scene.selectedId ? [FM.scene.selectedId] : []));
        const insideSel = {};
        selForNudge.forEach(id => {
          const l = FM.layerById(FM.scene, id);
          if (l && l.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(d => { insideSel[d.id] = 1; });
        });
        const nudgeable = selForNudge.filter(id => !insideSel[id])
          .map(id => FM.layerById(FM.scene, id)).filter(l => l && !l.locked);
        if (nudgeable.length) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          let dx = 0, dy = 0;
          if (e.code === 'ArrowLeft') dx = -step; else if (e.code === 'ArrowRight') dx = step;
          else if (e.code === 'ArrowUp') dy = -step; else if (e.code === 'ArrowDown') dy = step;
          nudgeable.forEach(layer => {
            if (FM.spine && FM.spine.followStep && FM.spine.followStep(layer, dx, dy)) return;
            const tr = layer.transform;
            const m = layer.parent && FM.parentChainMatrix ? FM.parentChainMatrix(layer, FM.time, FM.scene, true) : null, det = m ? m.a * m.d - m.b * m.c : 0;
            if (Math.abs(det) > 1e-9 && Math.hypot(m.a - 1, m.b, m.c, m.d - 1) > 1e-6) {
              if (FM.settleGroupPivotsAbove) FM.settleGroupPivotsAbove(layer.parent);
              const fine = v => Math.round(v * 1000) / 1000, lx = (m.d * dx - m.c * dy) / det, ly = (m.a * dy - m.b * dx) / det;
              if (Math.abs(lx) > 1e-9) FM.setTransform(layer, 'x', fine(FM.evalProp(tr.x, FM.time) + lx), FM.time);
              if (Math.abs(ly) > 1e-9) FM.setTransform(layer, 'y', fine(FM.evalProp(tr.y, FM.time) + ly), FM.time);
              return;
            }
            if (dx) FM.setTransform(layer, 'x', Math.round(FM.evalProp(tr.x, FM.time) + dx), FM.time);
            if (dy) FM.setTransform(layer, 'y', Math.round(FM.evalProp(tr.y, FM.time) + dy), FM.time);
          });
          FM.requestRender(); if (FM.inspector) FM.inspector.refresh(); if (FM.canvasEdit) FM.canvasEdit.update();
          _nudged = true; if (FM.stepWaits) FM.stepWaits.add(nudgeDone);
        } else if (e.code === 'ArrowRight') { e.preventDefault(); FM.pause(); FM.setTime(FM.time + 1 / (FM.scene.project.fps || 30)); }
        else if (e.code === 'ArrowLeft') { e.preventDefault(); FM.pause(); FM.setTime(FM.time - 1 / (FM.scene.project.fps || 30)); }
        else FM.lockedNo(FM.selectedLayer(FM.scene));
      }
      else if (e.code === 'Comma') { e.preventDefault(); FM.pause(); FM.setTime(FM.time - 1 / (FM.scene.project.fps || 30)); }
      else if (e.code === 'Period') { e.preventDefault(); FM.pause(); FM.setTime(FM.time + 1 / (FM.scene.project.fps || 30)); }
      else if (e.code === 'Home' && e.shiftKey) { e.preventDefault(); moveAddMarker(0); }
      else if (e.code === 'End' && e.shiftKey) { e.preventDefault(); moveAddMarker(FM.scene.layers.length); }
      else if (e.code === 'Home') { e.preventDefault(); FM.pause(); FM.setTime(0); }
      else if (e.code === 'End') { e.preventDefault(); FM.pause(); FM.setTime(FM.scene.project.duration); }
      else if (e.code === 'BracketLeft') { e.preventDefault(); markRegionIn(); }
      else if (e.code === 'BracketRight') { e.preventDefault(); markRegionOut(); }
      else if (e.code === 'Backslash') { e.preventDefault(); clearRegion(); }
      else if (e.code === 'KeyM') { e.preventDefault(); if (e.repeat) return; if (FM.toggleMarkerAtPlayhead) FM.toggleMarkerAtPlayhead(); }
      else if (e.code === 'Tab') {
        const active = document.activeElement;
        const rowsTl = document.getElementById('timeline');
        if (rowsTl && getComputedStyle(rowsTl).visibility !== 'hidden' && active && active !== document.body && !rowsTl.contains(active)) return;
        const smTl = document.getElementById('sm-timeline');
        if (smTl && document.body.classList.contains('ed-simple') && active && active !== document.body && !smTl.contains(active)) return;
        e.preventDefault();
        const gctx = FM._liveGroupCtx ? FM._liveGroupCtx() : FM.groupContext;
        const inGroup = gctx ? new Set(FM.groupDescendants(gctx).map(l => l.id)) : null;
        const folded = l => {
          let pid = l.parent, hops = 0;
          while (pid && pid !== gctx && hops++ < 64) { const p = FM.layerById(FM.scene, pid); if (!p) return false; if (p.type === 'group' && p.collapsed) return true; pid = p.parent; }
          return false;
        };
        const held = l => { const h = FM.heldAround(l); return !!h && h !== l; };
        const ls = FM.scene.layers.filter(l => !held(l) && !(inGroup && !inGroup.has(l.id)) && !folded(l));
        if (ls.length) { const i = ls.findIndex(l => l.id === FM.scene.selectedId); const n = ((i < 0 ? 0 : i + (e.shiftKey ? -1 : 1)) + ls.length) % ls.length; FM.selectLayer(ls[n].id); }
      }
      else if ((e.code === 'Equal' || e.code === 'NumpadAdd') && FM.timeline.zoomBy) { e.preventDefault(); FM.timeline.zoomBy(1.5); }
      else if ((e.code === 'Minus' || e.code === 'NumpadSubtract') && FM.timeline.zoomBy) { e.preventDefault(); FM.timeline.zoomBy(1 / 1.5); }
      else if (/^Digit[1-9]$/.test(e.code) && !mod) {
        const n = parseInt(e.code.slice(5), 10);
        if (e.shiftKey) { if (n <= 4 && FM.addMenu && FM.addMenu.instant) { e.preventDefault(); FM.addMenu.instant(n - 1); } }
        else if (FM.scene.selectedId && FM.inspector && FM.inspector.openCategoryByIndex) {
          if (FM.inspector.openCategoryByIndex(n)) e.preventDefault();
        }
        else if (n <= 5 && FM.addMenu && FM.addMenu.openTab) { e.preventDefault(); FM.addMenu.openTab(FM.addMenu.TAB_KEYS[n - 1]); }
      }
      else if (e.code === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen()) { FM.contextMenu.hide(); return; }
        if (FM.notepad && FM.notepad.escape && FM.notepad.escape()) return;
        { const xr = document.getElementById('export-ready'); if (xr && !xr.classList.contains('hidden')) return; }
        { const xd = document.getElementById('export-dialog'); if (xd && !xd.classList.contains('hidden')) { hideExportDialog(); return; } }
        { const cd = document.getElementById('canvas-dialog'); if (cd && !cd.classList.contains('hidden')) { const c = document.getElementById('cv-cancel'); if (c) c.click(); else cd.classList.add('hidden'); return; } }
        if (FM.shortcuts && FM.shortcuts.isOpen()) { FM.shortcuts.hide(); return; }
        if (FM.eyedropper && FM.eyedropper.isActive && FM.eyedropper.isActive()) { FM.eyedropper.stop(); return; }
        if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive()) { FM.cropTool.stop(); return; }
        if (FM.touchupTool && FM.touchupTool.isOpen && FM.touchupTool.isOpen()) { FM.touchupTool.close(); return; }
        if (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive()) { FM.textEdit.stop(); return; }
        if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive() && !FM.pointEdit.isEmbedded()) { FM.pointEdit.stop(); return; }
        if (FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking()) { FM.tracker.cancel(); return; }
        if (FM.maskTool && FM.maskTool.isActive && FM.maskTool.isActive()) { FM.maskTool.stop(); return; }
        if (FM.motionPath && FM.motionPath.isActive && FM.motionPath.isActive() && FM.motionPath.stop) { FM.motionPath.stop(); return; }
        if (FM.simpleTools && FM.simpleTools.escape && FM.simpleTools.escape()) return;
        if (!FM.fullEditor() && !(FM.simpleTools.mode() === 'panel' && FM.simpleTools.panelKind() === 'more')) {
          if (FM.simpleTools.mode() === 'panel') FM.simpleTools.back(); else if (FM.scene.selectedId) FM.selectLayer(null);
          return;
        }
        if (FM.inspector && FM.inspector.back) FM.inspector.back();
      }
      else if (e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
        e.preventDefault(); if (e.repeat) return;
        if (FM.timeline && FM.timeline.clipKey) FM.timeline.clipKey(e.code === 'KeyA' ? 'a' : e.code === 'KeyS' ? 's' : 'd');
      }
      else if ((e.code === 'Backspace' || e.code === 'Delete') && FM.deletePressed()) e.preventDefault();
      else if (e.code === 'Backspace' || e.code === 'Delete') { e.preventDefault(); if (!FM.deleteRefused()) FM.deleteSelected(); }
    });
    const nudgeUp = e => {
      if (_nudged && e.code.indexOf('Arrow') === 0) { _nudged = false; if (FM.spine && FM.spine.followHand && FM.selectionIds) FM.selectionIds().forEach(id => FM.spine.followHand(FM.layerById(FM.scene, id))); if (FM.history) FM.history.commit(); }
    };
    const nudgeDone = () => { if (FM.stepWaits) FM.stepWaits.delete(nudgeDone); nudgeUp({ code: 'Arrow' }); };
    window.addEventListener('keyup', e => { if (_nudged && e.code.indexOf('Arrow') === 0) nudgeDone(); });
    window.addEventListener('blur', nudgeDone);
    FM.toolOwnsCanvas = function () {
      const on = (o, m) => !!(o && typeof o[m] === 'function' && o[m]());
      return on(FM.eyedropper, 'isActive') || on(FM.cropTool, 'isActive') ||
             on(FM.touchupTool, 'isOpen') || on(FM.textEdit, 'isActive') ||
             on(FM.pointEdit, 'isActive') || on(FM.tracker, 'isPicking') ||
             on(FM.fillDrag, 'isActive') || on(FM.maskTool, 'isActive') ||
             on(FM.motionPath, 'isActive');
    };
    const run = f => { try { f(); } catch (e) {} };
    FM.endLayerTools = function () {
      const on = (o, m) => !!(o && typeof o[m] === 'function' && o[m]());
      if (FM.perform) run(() => FM.perform.stop({ noReplay: true }));
      const done = bar => { const b = document.querySelector(bar); if (b) b.click(); };
      if (on(FM.cropTool, 'isActive')) run(() => (FM.cropTool.changed() ? done('#crop-bar .cb-done') : FM.cropTool.stop()));
      if (on(FM.touchupTool, 'isOpen')) run(() => (FM.touchupTool.changed() ? done('#touchup-bar .cb-done') : FM.touchupTool.close()));
      [[FM.textEdit, 'isActive', 'stop'], [FM.maskTool, 'isActive', 'stop'], [FM.pointEdit, 'isActive', 'stop'], [FM.motionPath, 'isActive', 'stop'],
        [FM.tracker, 'isPicking', 'cancel'], [FM.eyedropper, 'isActive', 'stop'], [FM.fillDrag, 'isActive', 'stop'], [FM.graphEditor, 'isActive', 'stop']].forEach(t => { if (on(t[0], t[1])) run(() => t[0][t[2]]()); });
      if (FM.drawTool && FM.drawTool.active && FM.drawTools) run(() => (FM.drawTool.mode === 'vector' && FM.drawTool.points.length >= 3 ? done('#draw-bar .db-done') : FM.drawTools.stop()));
      run(() => FM.closeAudioReactSheet());
    };
    FM.settleTools = function () {
      FM.endLayerTools();
      run(() => FM.sfx.close());
      run(() => FM.notepad.aside());
    };

    (function deselectOnEmptyTap() {
      const KEEP = '#preview, #select-box, #timeline, #transport, #inspector-panel, #ai-panel, #ai-chat,' +
        ' #ctx-menu, #shortcuts-overlay, #export-overlay, #export-dialog, #canvas-dialog, #add-sheet,' +
        ' #splash,' +
        ' #ar-sheet, #msx-sheet,' +
        ' #fx-browser, #afx-browser, #el-browser,' +
        ' .np-fn4p,' +
        ' #card-resizer,' +
        ' #ai-strip,' +
        ' #draw-overlay,' +
        ' #topbar, #topbar-m, .sb-handle, button, input, select, textarea, label, a, option, [contenteditable],' +
        ' #ed-overlay, #ed-bar, #crop-overlay, #crop-bar, #touchup-overlay, #touchup-bar, #fd-overlay,' +
        ' .media-info,' +
        ' #shape-dots,' +
        ' #sm-marks,' +
        ' #pe-overlay, #pe-bar,' +
        ' #sm-timeline, #sm-bar, .sm-menu';
      let dx = 0, dy = 0, keepAtDown = false, armed = false;
      document.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) { armed = false; return; }
        if (FM.toolOwnsCanvas && FM.toolOwnsCanvas()) { armed = false; return; }
        if (e.target && e.target.closest && e.target.closest('#am-resizer, #tl-resizer')) { armed = false; keepAtDown = true; return; }
        if (document.body.classList.contains('fxb-desk3') && e.target && e.target.closest) {
          const t = e.target, up = FM.fxSheetOpen ? FM.fxSheetOpen() : null;
          if (!(up && up.contains(t)) && (t.closest('#inspector-panel, #btn-undo, #btn-redo') || !t.closest('#app'))) { armed = false; keepAtDown = true; return; }
        }
        const fxbOpen = FM.fxSheetOpen ? FM.fxSheetOpen() : null;
        if (fxbOpen && !(e.target && fxbOpen.contains(e.target))) {
          if (e.isPrimary === false || FM.fxTapPause(e.target)) { armed = false; keepAtDown = true; e.stopPropagation(); return; }
          if (FM.fxSheetExit) FM.fxSheetExit();
          else if (FM.fxBrowser && FM.fxBrowser.close) FM.fxBrowser.close();
          armed = false; keepAtDown = true;
          e.stopPropagation(); if (FM.simpleTimeline && FM.simpleTimeline.spent) FM.simpleTimeline.spent();
          return;
        }
        dx = e.clientX; dy = e.clientY; armed = true;
        keepAtDown = !!(e.target && e.target.closest && e.target.closest(KEEP));
      }, true);
      document.addEventListener('pointerup', (e) => {
        if (!armed) return; armed = false;
        const moved = Math.abs(e.clientX - dx) > 6 || Math.abs(e.clientY - dy) > 6;
        const sheet = document.getElementById('add-sheet');
        if (!moved && sheet && sheet.classList.contains('open') &&
            !(e.target && e.target.closest && e.target.closest('#add-sheet, #add-fab'))) {
          if (FM.mobile && FM.mobile.closeAddNow) FM.mobile.closeAddNow();
          if (FM.selectLayer) FM.selectLayer(null);
          return;
        }
        if (keepAtDown) return;
        if (moved) return;
        if (FM.overlayOwnsScreen && FM.overlayOwnsScreen()) return;
        if (!FM.scene || (!FM.scene.selectedId && !(FM.scene.selectedIds && FM.scene.selectedIds.length))) return;
        FM.selectLayer(null);
      }, true);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.FM);
