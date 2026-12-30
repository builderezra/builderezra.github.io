window.FM = window.FM || {};
(function (FM) {
  'use strict';
  function boostOf(layer) {
    if (!layer || layer.muted) return 1;
    const v = layer.volume;
    if (v == null) return 1;
    if (typeof v === 'number') return v > 1 ? v : 1;
    const kf = v && v.kf;
    if (!Array.isArray(kf)) return 1;
    let peak = 1;
    for (let i = 0; i < kf.length; i++) { const k = kf[i]; if (k && k.v > peak) peak = k.v; }
    return peak;
  }
  function needsBoost(layer) { return boostOf(layer) > 1.0001; }
  FM._audioNeedsBoost = needsBoost;
  function volumeLocked(m) {
    if (!m || !m.el) return false;
    if (m._volLocked != null) return m._volLocked;
    let locked = false;
    try {
      const el = m.el, was = el.volume;
      const probe = was > 0.5 ? 0.25 : 0.75;
      el.volume = probe;
      locked = Math.abs(el.volume - probe) > 0.01;
      el.volume = was;
    } catch (e) { locked = false; }
    m._volLocked = locked;
    return locked;
  }
  function needsLevel(layer, m) {
    if (!layer || layer.muted || !volumeLocked(m)) return false;
    const v = layer.volume;
    const flat = v == null || (typeof v === 'number' && Math.abs(v - 1) < 1e-4);
    const w = FM.fadeWindows ? FM.fadeWindows(layer, layer.duration) : { fi: layer.fadeIn || 0, fo: layer.fadeOut || 0 };
    return !flat || w.fi > 0 || w.fo > 0;
  }
  function signature(layer, m) {
    const fx = (layer && layer.audioFx) || [];
    if (m === undefined) m = layer && FM.media.get(layer.id);
    let s = needsBoost(layer) ? 'B|' : (needsLevel(layer, m) ? 'L|' : '');
    const R = FM.audioFxRegistry;
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i]; if (!f) continue;
      s += f.type + (f.enabled === false ? '0' : '1') + (R && R.rebuildKey ? R.rebuildKey(f) : '') + '|';
    }
    return s;
  }
  const BOOST_LIM_T = -1.5, BOOST_LIM_R = 20;
  function makeLimiter(ctx) {
    const lim = ctx.createDynamicsCompressor();
    try {
      lim.threshold.value = BOOST_LIM_T;
      lim.knee.value = 0;
      lim.ratio.value = BOOST_LIM_R;
      lim.attack.value = 0.003;
      lim.release.value = 0.12;
    } catch (e) {}
    const trim = ctx.createGain();
    trim.gain.value = FM._hardKneeMakeupCancel ? FM._hardKneeMakeupCancel(BOOST_LIM_T, BOOST_LIM_R) : 1;
    lim.connect(trim);
    return { input: lim, output: trim, comp: lim };
  }
  function makeBoostStage(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 1;
    const lim = makeLimiter(ctx);
    return { input: gain, output: lim.output, gain: gain, lim: lim };
  }
  function makeLevelStage(ctx) {
    const gain = ctx.createGain();
    gain.gain.value = 1;
    return { input: gain, output: gain, gain: gain, lim: null };
  }
  let _aud = null;
  function auditionSceneTime(layer, srcT) {
    const start = layer.start || 0, dur = layer.duration || 0;
    const adv = srcT - (layer.trimStart || 0);
    if (!(FM.isAnimated && FM.isAnimated(layer.speed))) return start + adv / (FM.speedAt ? FM.speedAt(layer, start) : 1);
    if (!(adv > 0)) return start;
    if (FM.layerSourceAdvance(layer, dur) <= adv) return start + dur;
    let lo = 0, hi = dur;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (FM.layerSourceAdvance(layer, mid) > adv) hi = mid; else lo = mid;
    }
    return start + (lo + hi) / 2;
  }

  function sourceFor(m) {
    if (m._mes) return m._mes;
    try { m._mes = FM.audioCtx().createMediaElementSource(m.el); } catch (e) { m._mes = null; }
    return m._mes;
  }
  function passthrough(m) {
    if (!m._mes) return;
    try { m._mes.disconnect(); } catch (e) {}
    if (m._afxChain) { try { m._afxChain.dispose(); } catch (e) {} m._afxChain = null; }
    dropBoost(m);
    try { m._mes.connect(FM.audioCtx().destination); } catch (e) {}
    m._afxSig = '';
    m._afxInsts = null;
  }

  function dropBoost(m) {
    if (!m || !m._boost) return;
    try { m._boost.input.disconnect(); } catch (e) {}
    try { m._boost.output.disconnect(); } catch (e) {}
    m._boost = null;
  }
  function chainIsCurrent(m, layer) {
    if (!m) return false;
    if (!m._afxChain) {
      if (!m._boost) return false;
      if (FM.layerHasAudioFx && FM.layerHasAudioFx(layer)) return false;
      return m._afxSig === signature(layer, m);
    }
    if (m._afxSig !== signature(layer, m)) return false;
    const list = (layer && layer.audioFx) || [];
    const cached = m._afxInsts;
    return !!cached && cached.length === list.length && cached.every((x, i) => x === list[i]);
  }

  FM.audioFxLive = {
    sync(layer) {
      if (!layer || layer.type !== 'video') return;
      const m = FM.media.get(layer.id);
      if (!m || !m.el) return;
      const has = (FM.layerHasAudioFx && FM.layerHasAudioFx(layer)) || needsBoost(layer) || needsLevel(layer, m);
      if (!has) {
        if (m._mes) passthrough(m);
        return;
      }
      if (layer.reversed && !m._mes) return;
      const ctx = FM.audioCtx();
      const mes = sourceFor(m);
      if (!mes) return;
      const sig = signature(layer, m);
      if (chainIsCurrent(m, layer)) return;
      try { mes.disconnect(); } catch (e) {}
      if (m._afxChain) { try { m._afxChain.dispose(); } catch (e) {} m._afxChain = null; }
      dropBoost(m);
      const chain = FM.buildAudioFxChain(ctx, layer);
      const boost = needsBoost(layer) ? makeBoostStage(ctx) : (needsLevel(layer, m) ? makeLevelStage(ctx) : null);
      m._boost = boost;
      const out = (boost && boost.lim) ? boost.lim.input : ctx.destination;
      if (boost && boost.lim) { try { boost.lim.output.connect(ctx.destination); } catch (e) {} }
      if (!chain) {
        try { mes.connect(boost ? boost.gain : ctx.destination); } catch (e) {}
        if (boost) { try { boost.gain.connect(out); } catch (e) {} }
        m._afxSig = boost ? sig : '';
        m._afxInsts = null;
        if (boost) this.setBoost(layer);
        return;
      }
      if (boost) { mes.connect(boost.gain); boost.gain.connect(chain.input); }
      else mes.connect(chain.input);
      chain.output.connect(out);
      m._afxChain = chain;
      m._afxSig = sig;
      m._afxInsts = ((layer.audioFx) || []).slice();
      chain.applyAt(FM.time || 0);
      if (boost) this.setBoost(layer);
    },
    setBoost(layer, vol) {
      const m = layer && FM.media.get(layer.id);
      if (!m || !m._boost) return false;
      const _t = FM.time || 0;
      const v = (typeof vol === 'number') ? vol
        : (FM.layerVolume
            ? FM.layerVolume(layer, _t) * (FM.fadeMul ? FM.fadeMul(layer, _t - (layer.start || 0), layer.duration) : 1)
            : 1);
      const g = Math.max(volumeLocked(m) ? 0 : 1, Math.min(FM.LIMITS.volume[1], isFinite(v) ? v : 1));
      try {
        const ctx = FM.audioCtx();
        m._boost.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.01);
      } catch (e) { try { m._boost.gain.gain.value = g; } catch (e2) {} }
      return true;
    },
    audition(layer, opts) {
      if (!layer || layer.type !== 'video') return false;
      if (layer.reversed) return 'reversed';
      if (layer.visible === false || layer.muted) return 'silent';
      if (FM.soloSilenced && FM.soloSilenced(layer)) return 'solo';
      const m = FM.media.get(layer.id);
      if (!m || !m.el) return false;
      this.stopAudition();
      const extra = (opts && Array.isArray(opts.extra)) ? opts.extra.filter(Boolean) : [];
      this.sync(extra.length ? Object.assign({}, layer, { audioFx: (Array.isArray(layer.audioFx) ? layer.audioFx : []).concat(extra) }) : layer);
      try { FM.audioCtx(); } catch (e) {}
      const seconds = (opts && opts.seconds) || 2.5;
      const ctl = (opts && opts.control) || null;
      let t0 = 0;
      try {
        const local = FM.layerLocalTime ? FM.layerLocalTime(layer, FM.time) : null;
        t0 = (local != null && local >= 0 && local <= (m.el.duration || Infinity)) ? local : (layer.trimStart || 0);
      } catch (e) { t0 = layer.trimStart || 0; }
      const wasMuted = m.el.muted, wasTime = m.el.currentTime, wasVol = m.el.volume, wasRate = m.el.playbackRate;
      const rateAt = function (srcT) {
        const sp = FM.speedAt ? FM.speedAt(layer, auditionSceneTime(layer, srcT)) : 1;
        return Math.min(16, Math.max(0.0625, sp || 1));
      };
      const self = this;
      const holdLevel = function (sc) {
        const v = FM.layerVolume ? FM.layerVolume(layer, sc) : 1;
        const f = FM.fadeMul ? FM.fadeMul(layer, sc - (layer.start || 0), layer.duration) : 1;
        const raw = (v == null ? 1 : v) * f;
        const lvl = isFinite(raw) ? Math.max(0, raw) : 1;
        try { m.el.volume = Math.min(1, lvl); } catch (e) {}
        self.setBoost(layer, lvl);
      };
      try {
        m.el.muted = false;
        holdLevel(auditionSceneTime(layer, t0));
        m.el.currentTime = t0;
        if (FM.pitchFollowsSpeed) FM.pitchFollowsSpeed(m.el);
        try { m.el.playbackRate = rateAt(t0); } catch (e) {}
        const pr = m.el.play();
        if (pr && pr.catch) pr.catch(() => {});
      } catch (e) { return false; }
      _aud = {
        layer: layer, m: m, t0: t0, wasMuted: wasMuted, wasTime: wasTime, wasVol: wasVol, wasRate: wasRate, raf: 0,
        extra: extra.length > 0,
      };
      const tick = function () {
        if (!_aud || _aud.m !== m) return;
        if (FM.playing) { self.stopAudition(); return; }
        if (FM._exporting) { self.stopAudition(); return; }
        const layers = (FM.scene && FM.scene.layers) || [];
        if (layers.indexOf(layer) < 0) { self.stopAudition(); return; }
        if (ctl) {
          const b = document.querySelector(ctl);
          const home = FM.home && FM.home.isOpen && FM.home.isOpen();
          if (!b || !b.getClientRects().length || home) {
            self.stopAudition();
            if (b && FM.inspector) FM.inspector.refresh();
            return;
          }
        }
        if (m.el.ended) { try { m.el.currentTime = _aud.t0; m.el.play(); } catch (e) {} }
        try {
          if (m.el.currentTime - _aud.t0 > seconds) m.el.currentTime = _aud.t0;
          const scene = auditionSceneTime(layer, m.el.currentTime);
          if (m._afxChain) m._afxChain.applyAt(scene);
          holdLevel(scene);
          if (FM.isAnimated && FM.isAnimated(layer.speed)) {
            const r = rateAt(m.el.currentTime);
            if (Math.abs((m.el.playbackRate || 1) - r) > 1e-3) m.el.playbackRate = r;
          }
        } catch (e) {}
        _aud.raf = requestAnimationFrame(tick);
      };
      _aud.raf = requestAnimationFrame(tick);
      return true;
    },

    stopAudition() {
      if (!_aud) return false;
      const a = _aud; _aud = null;
      if (a.raf) { try { cancelAnimationFrame(a.raf); } catch (e) {} }
      try {
        a.m.el.pause();
        a.m.el.muted = a.wasMuted;
        a.m.el.volume = a.wasVol;
        if (a.wasRate > 0) a.m.el.playbackRate = a.wasRate;
        if (!FM._exporting) a.m.el.currentTime = a.wasTime;
      } catch (e) {}
      if (a.extra) {
        try {
          if (((FM.scene && FM.scene.layers) || []).indexOf(a.layer) >= 0) FM.audioFxLive.sync(a.layer);
          else FM.audioFxLive.release(a.layer.id);
        } catch (e) {}
      }
      if (!FM.playing && !FM._exporting) { try { FM.audioFxLive.setBoost(a.layer); } catch (e) {} }
      if (FM.requestRender) FM.requestRender();
      return true;
    },

    auditioning(layer) { return !!_aud && (!layer || _aud.layer === layer); },
    reductionOf(layer, inst) {
      const m = layer && FM.media.get(layer.id);
      let mt = (m && m._afxChain && m._afxChain.meterOf) ? m._afxChain.meterOf(inst) : null;
      if (!mt && FM.audioPlay && FM.audioPlay.meterOf) mt = FM.audioPlay.meterOf(inst);
      const node = mt && mt.node;
      if (!node) return null;
      const r = node.reduction;
      const v = typeof r === 'number' ? r : (r && typeof r.value === 'number' ? r.value : NaN);
      if (!isFinite(v)) return null;
      const g = Math.pow(10, Math.min(0, v) / 20);
      const dry = mt.dry ? mt.dry.value : 0, wet = mt.wet ? mt.wet.value : 1;
      const heard = (isFinite(dry) ? dry : 0) + (isFinite(wet) ? wet : 1) * g;
      return heard > 0 ? Math.min(0, 20 * Math.log10(heard)) : Math.min(0, v);
    },
    needsBoost(layer) { return needsBoost(layer); },
    volumeLocked(m) { return volumeLocked(m); },
    needsLevel(layer) { return needsLevel(layer, layer && FM.media.get(layer.id)); },
    boostOf(layer) { return boostOf(layer); },
    makeLimiter(ctx) { return makeLimiter(ctx); },
    isChainCurrent(m, layer) { return chainIsCurrent(m, layer); },
    signatureOf(layer) { return signature(layer, null); },
    syncAll() {
      const layers = (FM.scene && FM.scene.layers) || [];
      for (let i = 0; i < layers.length; i++) if (layers[i].type === 'video') this.sync(layers[i]);
    },
    applyAt(sceneTime) {
      const layers = (FM.scene && FM.scene.layers) || [];
      for (let i = 0; i < layers.length; i++) {
        const l = layers[i];
        if (l.type !== 'video') continue;
        const m = FM.media.get(l.id);
        if (m && m._afxChain) m._afxChain.applyAt(sceneTime);
      }
      if (FM.audioPlay && FM.audioPlay.applyAt) FM.audioPlay.applyAt(sceneTime);
    },
    release(layerId) {
      const m = FM.media.get(layerId);
      if (m && m._mes) passthrough(m);
      else if (m) m._afxSig = '';
    },
    resume() {
      const layers = (FM.scene && FM.scene.layers) || [];
      let need = false;
      for (let i = 0; i < layers.length && !need; i++) {
        const l = layers[i];
        if (l.type !== 'video') continue;
        const m = FM.media.get(l.id);
        if ((m && m._mes) || (FM.layerHasAudioFx && FM.layerHasAudioFx(l))) need = true;
      }
      if (!need) return;
      try { FM.audioCtx(); } catch (e) {}
    },
  };
})(window.FM);
