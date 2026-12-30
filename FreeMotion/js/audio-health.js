(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const STALL_WINDOW_MS = 150;
  const ADVANCE_MIN_S = 1e-4;
  const RING_KEEP = 60;
  const TROUBLE = ['waiting', 'stalled', 'suspend', 'emptied', 'abort', 'error'];

  const S = {
    playMs: 0, soundingMs: 0,
    stalls: 0, stalledMs: 0, worstStallMs: 0, restarts: 0,
    events: Object.create(null),
    firstAt: null, lastAt: null,
    clips: Object.create(null),
    clockSrc: null,
    ring: [],
    gen: 0,
    engine: [], engineHz: 0,
  };
  FM._audioHealth = S;
  function engineNow() {
    try {
      const c = FM.audioCtxIfAny ? FM.audioCtxIfAny() : null, st = c ? c.state : 'none', L = S.engine;
      if (L[L.length - 1] !== st && L.length < 8) L.push(st);
      if (c) S.engineHz = c.sampleRate || 0;
    } catch (e) {}
  }

  function reset() {
    S.engine = []; S.engineHz = 0; engineNow();
    S.playMs = 0; S.soundingMs = 0; S.stalls = 0; S.stalledMs = 0; S.worstStallMs = 0; S.restarts = 0;
    S.events = Object.create(null); S.firstAt = null; S.lastAt = null; S.refused = 0;
    S.clips = Object.create(null); S.clockSrc = null;
    S.ring = []; S.gen++;
  }
  function ring(t, id, text) {
    try {
      S.ring.push({ t: +t || 0, id: id ? String(id).slice(-6) : '', text: String(text) });
      if (S.ring.length > RING_KEEP) S.ring.shift();
    } catch (e) {}
  }
  const RING_EVENTS = ['waiting', 'stalled', 'playing', 'pause', 'emptied', 'abort', 'error', 'ended'];
  function f3(v) { return (isFinite(v) ? +v : 0).toFixed(3); }

  function bump(name, id) {
    S.events[name] = (S.events[name] || 0) + 1;
    if (id) {
      const c = S.clips[id] || (S.clips[id] = { stalls: 0, stalledMs: 0, ev: Object.create(null) });
      c.ev[name] = (c.ev[name] || 0) + 1;
    }
  }
  function idOf(m) { return (m && (m._ahId || m.layerId || m.id)) || 'clip'; }
  function wire(m) {
    if (!m || !m.el || m._ahWired) return;
    m._ahWired = true;
    const id = idOf(m);
    TROUBLE.forEach(function (name) {
      try {
        m.el.addEventListener(name, function () { if (FM.playing) bump(name, id); }, false);
      } catch (e) {}
    });
    RING_EVENTS.forEach(function (name) {
      try {
        m.el.addEventListener(name, function () {
          if (!FM.playing) return;
          const el = m.el;
          ring(performance.now(), id, name + ' (readyState ' + el.readyState + ', at ' + f3(el.currentTime) + ')');
        }, false);
      } catch (e) {}
    });
  }
  let lastSaveAt = 0;
  const SAVE_EVERY_MS = 1000;
  function saveReport(force) {
    const t = Date.now();
    if (!force && t - lastSaveAt < SAVE_EVERY_MS) return false;
    lastSaveAt = t;
    try { localStorage.setItem('fm.lastAudioReport', FM.audioHealth.report()); } catch (_) {}
    return true;
  }
  function refused(m, e) {
    const id = idOf(m); engineNow();
    bump('play() refused: ' + ((e && e.name) || 'error'), id);
    S.refused = (S.refused || 0) + 1;
    if (!S.firstAt) S.firstAt = Date.now();
    saveReport(S.refused === 1);
  }
  FM._audioHealthSaveCount = () => lastSaveAt;
  FM.audioHealth = {
    refused: refused,
    note: function (m, now, sounding, layerId) {
      try {
        if (!m || !m.el) return;
        if (layerId && !m._ahId) m._ahId = layerId;
        wire(m); engineNow();
        if (S.clockSrc == null && FM.clockSource) { try { S.clockSrc = FM.clockSource(); } catch (_) {} }
        const el = m.el;
        if (S.firstAt == null) S.firstAt = now;
        S.lastAt = now;
        if (m._ahGen !== S.gen) {
          m._ahGen = S.gen; m._ahCt = null; m._ahAt = null; m._ahAdvAt = null; m._ahCut = null; m._ahRs = undefined;
        }
        const ct = el.currentTime || 0;
        const rs = el.readyState;
        if (rs !== m._ahRs) {
          if (m._ahRs !== undefined) ring(now, idOf(m), 'readyState ' + m._ahRs + ' -> ' + rs + ' (at ' + f3(ct) + ')');
          m._ahRs = rs;
        }
        const was = m._ahCt, at = m._ahAt;
        m._ahCt = ct; m._ahAt = now;
        if (sounding && !el.muted && el.volume > 0 && !el.paused) m._ahSoundAt = now;
        if (was == null || at == null) return;
        const dt = now - at;
        if (dt > 2000) { m._ahAdvAt = null; m._ahCut = null; return; }
        S.playMs += dt;
        if (!sounding || el.muted || !(el.volume > 0) || el.paused) {
          if (!m._ahCut) m._ahAdvAt = null;
          return;
        }
        S.soundingMs += dt;
        const rate = (el.playbackRate > 0 ? el.playbackRate : 1);
        const moved = ct - was;
        const advanced = el.seeking !== true && moved > ADVANCE_MIN_S && moved <= (dt / 1000) * rate * 4 + 0.25;
        const id = idOf(m);
        if (advanced) {
          if (m._ahCut) ring(now, id, 'sound back: advancing again after ' + Math.round(m._ahCut.ms) + 'ms (at ' + f3(ct) + ')');
          m._ahCut = null; m._ahStarting = false; m._ahAdvAt = now;
          return;
        }
        if (m._ahStarting) return;
        if (m._ahAdvAt == null) m._ahAdvAt = at;
        const bucket = () => S.clips[id] || (S.clips[id] = { stalls: 0, stalledMs: 0, ev: Object.create(null) });
        if (m._ahCut) {
          m._ahCut.ms += dt; S.stalledMs += dt; bucket().stalledMs += dt;
        } else {
          const silent = now - m._ahAdvAt;
          if (silent <= STALL_WINDOW_MS) return;
          const c = bucket();
          m._ahCut = { ms: silent };
          S.stalls++; S.stalledMs += silent;
          c.stalls++; c.stalledMs += silent;
          ring(now, id, 'CUT OUT: no progress for ' + Math.round(silent) + 'ms (at ' + f3(ct) + ', readyState ' + el.readyState + (el.seeking ? ', seeking' : '') + ')');
        }
        if (m._ahCut.ms > S.worstStallMs) S.worstStallMs = m._ahCut.ms;
      } catch (e) {}
    },
    log: function (m, now, text) {
      try { ring(now == null ? performance.now() : now, m ? idOf(m) : '', text); } catch (e) {}
    },
    noteRestart: function (m, now, local) {
      try {
        if (!m || !m.el) return;
        m._ahStarting = true; m._ahCut = null; m._ahAdvAt = null;
        const seen = m._ahSoundAt;
        if (seen == null || now - seen > 400) return;
        if (!(Math.abs((m.el.currentTime || 0) - local) < 0.25)) return;
        S.restarts++;
        const id = idOf(m);
        const c = S.clips[id] || (S.clips[id] = { stalls: 0, stalledMs: 0, ev: Object.create(null) });
        c.ev['restart'] = (c.ev['restart'] || 0) + 1;
      } catch (e) {}
    },

    reset: reset,
    report: function () {
      const p = FM.playbackStats || {};
      const errs = (p.errs || []).slice().sort(function (a, b) { return a - b; });
      const med = errs.length ? errs[errs.length >> 1] : null;
      const worstErr = errs.length ? errs[errs.length - 1] : null;
      const secs = function (ms) { return (ms / 1000).toFixed(1) + 's'; };
      const lines = [
        'FreeMotion audio report',
        'when       ' + new Date().toISOString(),
        'played     ' + secs(S.playMs) + '   with sound: ' + secs(S.soundingMs),
        'CUT OUT    ' + S.stalls + ' time(s), ' + secs(S.stalledMs) + ' total, worst ' + Math.round(S.worstStallMs) + 'ms',
        'RESTARTED  ' + S.restarts + ' time(s)   (the sound stopped on its own and the app started it again)',
      ];
      const ev = Object.keys(S.events);
      lines.push('events     ' + (ev.length ? ev.map(function (k) { return k + ' x' + S.events[k]; }).join(', ') : 'none'));
      const ids = Object.keys(S.clips);
      if (ids.length) {
        lines.push('per clip   ' + ids.map(function (id) {
          const c = S.clips[id];
          return String(id).slice(-6) + ': ' + c.stalls + ' cut(s)';
        }).join(', '));
      }
      lines.push('sync       ' + (p.syncs | 0) + ' ticks: seeks ' + (p.seeks | 0) + ', trims ' + (p.trims | 0) + ', rate writes ' + (p.rateWrites | 0) + ', resume seeks ' + (p.resumeSeeks | 0));
      lines.push(p.routedClips ? 'routed     ' + p.routedClips + ' clip' + (p.routedClips === 1 ? '' : 's') + ' through Web Audio · seeks ' + (p.routedSeeks | 0) + ' routed / ' + (p.plainSeeks | 0) + ' plain · ' + (p.adoptions | 0) + ' latency adopted · filmstrip stood down ' + (p.filmstripStandDowns | 0) + '× · ' + (p.seamPrimes | 0) + ' seam primed' : 'routed     no clips through Web Audio · filmstrip stood down ' + (p.filmstripStandDowns | 0) + '× · ' + (p.seamPrimes | 0) + ' seam primed');
      lines.push('timing     median |err| ' + (med == null ? '-' : Math.round(med * 1000) + 'ms') +
                 ', worst ' + (worstErr == null ? '-' : Math.round(worstErr * 1000) + 'ms'));
      lines.push('frames     drawn ' + (p.renders | 0) + ', dropped ' + (p.drops | 0));
      lines.push('clock      ' + (S.clockSrc || (FM.clockSource ? FM.clockSource() : '?')));
      lines.push('engine     ' + (S.engine.join(' > ') || 'none') + (S.engineHz ? ', ' + Math.round(S.engineHz) + ' Hz' : ''));
      lines.push('drawing    ' + (FM.glWarp && FM.glWarp.available && FM.glWarp.available() ? 'GPU' : 'CPU (no WebGL)') +
                 ', ' + (FM.fxHealth ? FM.fxHealth().line : 'canvas fx ?'));
      lines.push('device     ' + (navigator.userAgent || '').slice(0, 120));
      if (S.ring.length) {
        const t0 = S.ring[0].t;
        lines.push('log        the last ' + S.ring.length + ' things the transport and the clips did (seconds from the first):');
        S.ring.forEach(function (r) {
          lines.push('  ' + ('+' + ((r.t - t0) / 1000).toFixed(3)).padStart(8) + '  ' + (r.id || 'play').padEnd(6) + '  ' + r.text);
        });
      } else lines.push('log        nothing recorded');
      return lines.join('\n');
    },
    save: function () {
      try {
        if (!S.playMs && !S.refused) return;
        localStorage.setItem('fm.lastAudioReport', FM.audioHealth.report());
      } catch (e) {}
    }
  };
  try {
    const bail = function () { try { FM.audioHealth.save(); } catch (e) {} };
    window.addEventListener('pagehide', bail, false);
    document.addEventListener('visibilitychange', function () { if (document.hidden) bail(); }, false);
  } catch (e) {}
})();
