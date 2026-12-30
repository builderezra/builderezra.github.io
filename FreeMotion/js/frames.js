window.FM = window.FM || {};
(function (FM) {
  'use strict';
  function seekLock(rec, fn) {
    const prev = rec._seekLock || Promise.resolve();
    const p = prev.then(fn, fn);
    rec._seekLock = p.catch(() => {});
    return p;
  }
  FM.holdSeekLock = function (rec) {
    let give = null, released = false, onReady = null;
    const ready = new Promise(function (r) { onReady = r; });
    seekLock(rec, function () {
      return new Promise(function (done) {
        if (released) { done(); onReady(); return; }
        give = done; onReady();
      });
    });
    return { ready: ready, release: function () { released = true; if (give) { const g = give; give = null; g(); } } };
  };
  const INSIDE_FRAME = 0.0005;
  FM.frameSeekTarget = function (time, dur) {
    return Math.min(Math.max(time || 0, 0) + INSIDE_FRAME, Math.max(0, (dur || 0) - 0.001));
  };
  const LATE_MS = 400, LOST_MS = 1000, shownLast = new WeakMap();
  function shownNow(el, s) {
    if (s.mute || typeof VideoFrame !== 'function') return null;
    let f = null;
    try {
      f = new VideoFrame(el);
      if (f.duration > 0) return { at: f.timestamp, lasts: f.duration };
      s.mute = true;
    } catch (e) {} finally { if (f) { try { f.close(); } catch (e) {} } }
    return null;
  }
  function isLate(p, us, last) {
    const off = us < p.at ? p.at - us : us - p.at - p.lasts;
    return off >= 0 && (last == null || p.at === last || off > p.lasts);
  }
  FM.whenShown = function (el, t, go, stop) {
    const us = t * 1e6, began = performance.now();
    let s = shownLast.get(el);
    if (!s || began - s.used > 5000) shownLast.set(el, s = { at: null, used: began, lost: 0, mute: false });
    const look = function () {
      const p = shownNow(el, s), now = performance.now(), late = !!p && !(stop && stop()) && isLate(p, us, s.at);
      s.used = now;
      if (late && now - began < Math.min(LATE_MS, LOST_MS - s.lost)) { setTimeout(look, 4); return; }
      if (late) s.lost += now - began;
      s.at = p ? p.at : null;
      go();
    };
    look();
  };
  function seekAndPaint(el, t, stop) {
    return new Promise(res => {
      let tries = 0, emptied = false;
      const attempt = () => {
        let done = false;
        const fin = () => {
          if (done) return;
          done = true;
          el.removeEventListener('seeked', fin);
          el.removeEventListener('emptied', onEmptied);
          if (!emptied && !(stop && stop()) && Math.abs((el.currentTime || 0) - t) > 0.2 && tries < 2) { tries++; attempt(); return; }
          if (emptied) { res(); return; }
          FM.whenShown(el, t, res, stop);
        };
        const onEmptied = () => { emptied = true; fin(); };
        el.addEventListener('seeked', fin);
        el.addEventListener('emptied', onEmptied);
        try { el.currentTime = t; } catch (e) { fin(); }
        setTimeout(fin, 500);
      };
      attempt();
    });
  }
  function waitDecodable(el) {
    return new Promise(r => {
      let t = 0;
      const on = () => { el.removeEventListener('loadeddata', on); el.removeEventListener('emptied', on); clearTimeout(t); r(); };
      el.addEventListener('loadeddata', on);
      el.addEventListener('emptied', on);
      t = setTimeout(on, 3000);
    });
  }
  const TINY = 1e-6;
  FM.clipSpan = function (rec, layers) {
    const dur = (rec && rec.duration) || 0;
    let from = Infinity, to = -Infinity;
    const take = v => { if (v != null && isFinite(v)) { from = Math.min(from, v); to = Math.max(to, v); } };
    (layers || []).forEach(l => {
      const start = Number(l.trimStart) || 0, n = FM.layerSourceAdvance(l, l.duration);
      if (!(n > 0)) return;
      take(start); take(start + n);
      const past = (at, side, by) => {
        const tr = FM.transitionAt ? FM.transitionAt(FM.scene, at) : null;
        if (tr && tr[side] === l) { const t = tr.cut + by * tr.d; take(FM.layerLocalTime(FM.transitionProxy(l, tr, t), t)); }
      };
      past(l.start, 'inc', -0.5); past(l.start + l.duration, 'out', 0.5);
    });
    if (!(dur > 0) || !(to > from)) return null;
    return { from: Math.max(0, Math.min(from, dur)), to: Math.min(to, dur) };
  };
  FM.drawnWindow = function (scene, l) {
    const past = (at, side) => { const tr = FM.transitionAt ? FM.transitionAt(scene, at) : null; return tr && tr[side] === l ? tr : null; };
    const end = l.start + l.duration, a = past(l.start, 'inc'), b = past(end, 'out');
    return { from: a ? Math.min(l.start, a.cut - a.d / 2) : l.start, to: b ? Math.max(end, b.cut + b.d / 2) : end };
  };
  FM.drawnLayer = function (scene, l, t) {
    const tr = FM.transitionAt ? FM.transitionAt(scene, t) : null;
    return tr && (tr.out === l || tr.inc === l) ? FM.transitionProxy(l, tr, t) : l;
  };
  FM.seenLayers = function (scene) {
    const ls = ((scene && scene.layers) || []).filter(Boolean), solo = ls.some(l => l.solo), seen = new Map();
    const off = l => !!(FM.groupHidden && FM.groupHidden(l));
    const show = (l, w, by) => {
      let s = seen.get(l);
      if (!s) seen.set(l, s = { at: [], by: [], own: false });
      if (!by) s.own = true; else if (s.by.indexOf(by) < 0) s.by.push(by);
      if (s.at.some(o => o.from <= w.from && o.to >= w.to)) return;
      s.at.push(w);
      FM.eachRefFx(l, (fx, path, box) => {
        if (fx.enabled === false || (box && box.enabled === false)) return;
        FM.eachFxRef(fx, (key, id) => {
          const how = drawsPicked(fx, key), head = how && FM.layerById(scene, id);
          if (head) ls.forEach(q => {
            if (q === l || !(q === head || (head.splitOf && q.splitOf === head.splitOf))) return;
            if (off(q) || (q.visible === false && how < 2)) return;
            const a = Math.max(w.from, q.start), b = Math.min(w.to, q.start + q.duration);
            if (b > a) show(q, { from: a, to: b }, l);
          });
        });
      });
    };
    ls.forEach(l => {
      if (l.visible !== false && !(solo && !l.solo) && !off(l)) show(l, l.type === 'group' ? { from: -Infinity, to: Infinity } : FM.drawnWindow(scene, l));
    });
    return seen;
  };
  function drawsPicked(fx, key) {
    if (fx.type === 'cube3d') return 2;
    if (fx.type === 'fliplayer') { const b = fx.params.back; return (b && typeof b === 'object') || Math.round(Number(b)) === 3 ? 2 : 0; }
    const ps = FM.fxRegistry && FM.fxRegistry.paramsOf ? FM.fxRegistry.paramsOf(fx.type) : [];
    return fx.type === 'squish' || ps.some(p => p.key === key && p.audio) ? 0 : 1;
  }
  FM.frameCacheAt = function (fc, local) { return local * (fc.effFps || fc.fps) - (fc.first || 0); };
  FM.frameCacheHas = function (fc, local) { return !!fc && !(fc.t0 > 0 && local < fc.t0 - TINY) && !(fc.t1 < Infinity && local > fc.t1 + TINY); };
  FM.frameCacheCovers = function (fc, part) {
    if (!part) return !!fc && !(fc.t0 > 0) && !(fc.t1 < Infinity);
    return FM.frameCacheHas(fc, part.from) && FM.frameCacheHas(fc, part.to);
  };
  FM.frameCacheServes = function (layer) {
    const m = layer && FM.media && FM.media.get(layer.id), fc = m && m.frameCache;
    return !!(fc && fc.count) && FM.frameCacheCovers(fc, FM.clipSpan(m, [layer]));
  };
  FM.frameCachePlan = function (rec, fps, opts) {
    opts = opts || {};
    const el = rec.el, dur = rec.duration || 0;
    const sw = (el && (el.videoWidth || el.naturalWidth)) || 0, sh = (el && (el.videoHeight || el.naturalHeight)) || 0;
    const k = opts.maxDim > 0 && sw > 0 && sh > 0 ? Math.min(1, opts.maxDim / Math.max(sw, sh)) : 1;
    const w = k < 1 ? Math.max(1, Math.round(sw * k)) : sw, h = k < 1 ? Math.max(1, Math.round(sh * k)) : sh, per = w * h * 4;
    const most = Math.min(900, opts.maxBytes > 0 && per > 0 ? Math.max(1, Math.floor(opts.maxBytes / per)) : 900);
    const all = Math.max(1, Math.round(dur * fps)), step = dur / all;
    let a = 0, b = all;
    if (opts.from != null && opts.to != null && step > 0) {
      a = Math.max(0, Math.min(all, Math.floor(opts.from / step)) - 1);
      b = Math.min(all, Math.ceil(opts.to / step) + 1);
      const more = opts.spare > 0 ? Math.min(Math.round(opts.spare / step), Math.floor((most - (b - a)) / 2)) : 0;
      if (more > 0) { a = Math.max(0, a - more); b = Math.min(all, b + more); }
    }
    const full = b - a, count = Math.min(most, full), span = full === all ? dur : full * step, t0 = a > 0 ? a * step : 0;
    const effFps = count === full ? all / Math.max(1e-6, dur) : count / Math.max(1e-6, span);
    return { w: w, h: h, per: per, resize: k < 1, count: count, full: full, t0: t0, t1: b === all ? Infinity : b * step, span: span, effFps: effFps, first: count === full ? a : t0 * effFps };
  };
  let lastTurn = null;
  FM.frameTurn = async function (make) {
    const before = lastTurn; let done = null;
    const mine = lastTurn = new Promise(r => { done = r; });
    if (before) await before;
    try { return await make(); } finally { if (lastTurn === mine) lastTurn = null; done(); }
  };
  function framesKept(fc, plan) {
    const out = { at: new Array(plan.count), left: 0 }, step = plan.span / plan.count;
    fc.frames.forEach(b => {
      const i = b ? Math.round((b._at - plan.t0) / step) : -1;
      if (i >= 0 && i < plan.count && !out.at[i]) out.at[i] = b; else if (b) out.left++;
    });
    return out;
  }
  const closeFrame = b => { if (b && b.close) { try { b.close(); } catch (e) {} } };
  let makeMs = 0;
  FM.frameMakeMs = function () { return makeMs || 60; };
  FM.buildFrameCache = function (rec, fps, onProgress, opts) {
    opts = opts || {};
    var scaled = opts.maxDim > 0;
    var part = opts.from != null && opts.to != null ? { from: opts.from, to: opts.to } : null;
    if (!opts.fresh && rec.frameCache && rec.frameCache.fps === fps && !!rec.frameCache.scaled === scaled && FM.frameCacheCovers(rec.frameCache, part)) return Promise.resolve(rec.frameCache);
    var key = fps + '|' + scaled;
    if (rec._building) {
      const its = rec._buildPart;
      if (rec._buildKey === key && (!its || (part && its.from <= part.from + TINY && its.to >= part.to - TINY))) return rec._building;
      return rec._building.catch(function () {}).then(function () { return FM.buildFrameCache(rec, fps, onProgress, opts); });
    }
    rec._buildKey = key; rec._buildPart = part;
    rec._building = seekLock(rec, async function () {
      try {
      const el = rec.el, dur = rec.duration || 0;
      if (el && el.readyState < 2 && !rec._released) await waitDecodable(el);
      let plan = FM.frameCachePlan(rec, fps, opts), kept = null;
      const had = opts.fresh && rec.frameCache && rec.frameCache.w === plan.w && rec.frameCache.h === plan.h ? rec.frameCache : null;
      if (had) {
        if (part) cutFrameCache(had, part);
        for (let room = opts.maxBytes; ; room -= plan.per) {
          plan = FM.frameCachePlan(rec, fps, Object.assign({}, opts, { maxBytes: Math.max(1, room) }));
          kept = framesKept(had, plan);
          if (plan.count < 2 || (plan.count + kept.left) * plan.per <= opts.maxBytes) break;
        }
        if (!(plan.effFps > had.effFps)) return had;
      }
      const count = plan.count, at = i => plan.t0 + (i * plan.span) / count, momentOf = i => FM.frameSeekTarget(at(i), dur);
      const frames = kept ? kept.at : new Array(count), old = new Set(frames.filter(Boolean));
      const wasMuted = el.muted, wasTime = el.currentTime, began = performance.now();
      el.muted = true; try { el.pause(); } catch (e) {}
      let ok = 0;
      const shouldAbort = (opts && typeof opts.shouldAbort === 'function') ? opts.shouldAbort : null;
      const giveUp = () => {
        frames.forEach(b => { if (!old.has(b)) closeFrame(b); });
        el.muted = wasMuted;
        try { el.currentTime = wasTime; } catch (e) {}
        return null;
      };
      for (let i = 0; i < count; i++) {
        if (frames[i]) { ok++; continue; }
        if ((shouldAbort && shouldAbort()) || rec._released) return giveUp();
        await seekAndPaint(el, momentOf(i));
        try {
          frames[i] = plan.resize
            ? await createImageBitmap(el, { resizeWidth: plan.w, resizeHeight: plan.h, resizeQuality: 'medium' })
            : await createImageBitmap(el);
          ok++;
          if (frames[i]) frames[i]._at = at(i);
        } catch (e) { frames[i] = null; }
        if (typeof FM._frameCacheTrace === 'function') { try { FM._frameCacheTrace(i, momentOf(i), el); } catch (e) {} }
        if (onProgress) onProgress((i + 1) / count);
        if (had && rec.frameCache !== had) return giveUp();
      }
      el.muted = wasMuted;
      try { el.currentTime = wasTime; } catch (e) {}
      const made = count - old.size;
      if (scaled && made > 3) { const ms = (performance.now() - began) / made; makeMs = makeMs ? (makeMs + ms) / 2 : ms; }
      if (had) had.frames = had.frames.filter(b => !old.has(b));
      FM.clearFrameCache(rec);
      rec.frameCache = { fps, effFps: plan.effFps, frames, count, decoded: ok, duration: dur, scaled: scaled, w: plan.w, h: plan.h, account: !!opts.account, ask: opts.maxBytes || 0,
        t0: plan.t0, t1: plan.t1, span: plan.span, first: plan.first, full: plan.full };
      return rec.frameCache;
      } finally { rec._building = null; }
    });
    return rec._building;
  };
  FM.seekBusy = function (rec) { return !!(rec && (rec._building || rec._stripBuilding || rec._stillSeek)); };
  FM.captureFramesAt = function (rec, times, exact) {
    return seekLock(rec, async function () {
      const el = rec.el, dur = rec.duration || 0, out = [];
      if (!el || rec._released) return null;
      if (el.readyState < 2) await waitDecodable(el);
      const wasMuted = el.muted, wasTime = el.currentTime;
      rec._stillSeek = true;
      try {
        el.muted = true; try { el.pause(); } catch (e) {}
        for (const t of times) {
          if (rec._released) break;
          const at = FM.frameSeekTarget(t, dur);
          await seekAndPaint(el, at);
          if (exact && (el.seeking || el.readyState < 2 || Math.abs((el.currentTime || 0) - at) > 0.05)) { out.push(null); continue; }
          try { out.push(await createImageBitmap(el)); } catch (e) { out.push(null); }
        }
      } finally {
        el.muted = wasMuted;
        try { el.currentTime = wasTime; } catch (e) {}
        rec._stillSeek = false;
      }
      if (!rec._released) return out;
      out.forEach(b => { if (b && b.close) { try { b.close(); } catch (e) {} } });
      return null;
    });
  };
  FM.eachFrameOf = function (rec, times, each, stop) {
    return seekLock(rec, async function () {
      const el = rec.el, dur = rec.duration || 0, over = () => !!rec._released || !!(stop && stop()); let i = 0;
      if (!el || over()) return false;
      if (el.readyState < 2) await waitDecodable(el);
      const wasMuted = el.muted, wasTime = el.currentTime;
      rec._stillSeek = true;
      try {
        el.muted = true; try { el.pause(); } catch (e) {}
        while (i < times.length && !over()) {
          const at = FM.frameSeekTarget(times[i], dur);
          await seekAndPaint(el, at, over); if (over()) return false;
          const go = await each(el, i, !(el.seeking || el.readyState < 2 || Math.abs((el.currentTime || 0) - at) > 0.05));
          if (go === false) return false;
          i = typeof go === 'number' ? go : i + 1;
        }
      } finally {
        el.muted = wasMuted;
        if (!rec._released) { try { el.currentTime = stripRestoreTarget(rec, wasTime); } catch (e) {} }
        rec._stillSeek = false;
      }
      return i >= times.length;
    });
  };

  FM.clearFrameCache = function (rec) {
    if (rec && rec.frameCache) {
      rec.frameCache.frames.forEach(f => { if (f && f.close) try { f.close(); } catch (e) {} });
      rec.frameCache = null;
    }
  };
  const STALE_MS = 5000, NEAR = 0.98, LEAST = 1 / 3;
  function fcBytes(fc) { return (fc && fc.w > 0 && fc.h > 0 && fc.count > 0) ? fc.w * fc.h * 4 * fc.count : 0; }
  FM.noPicture = function (l) {
    if (l.audioOnly === true && l.transform && l.transform.opacity === 0) return true;
    const m = FM.media.get(l.id), el = m && m.el;
    return !!m && !(m.width > 0) && !(el && el.videoWidth > 0);
  };
  function needsFrameCache(l) {
    if (!l || l.type !== 'video' || FM.noPicture(l)) return false;
    if (l.reversed) return true;
    if (!l.frameBlend) return false;
    const ramped = (typeof FM.isAnimated === 'function') ? FM.isAnimated(l.speed) : !!(l.speed && typeof l.speed === 'object');
    return ramped || (l.speed || 1) < 1;
  }
  FM.playsFromFrames = needsFrameCache;
  FM.previewFrameFps = function () { return Math.min((FM.scene && FM.scene.project && FM.scene.project.fps) || 30, 24); };
  FM.framesInTurn = function (t, limits) {
    const out = [], P = (FM.scene && FM.scene.project) || {}, end = P.duration || 0;
    const layers = ((FM.scene && FM.scene.layers) || []).filter(l => l && l.type === 'video' && (l.reversed || needsFrameCache(l)));
    if (!layers.length) return out;
    const seen = FM.seenLayers(FM.scene);
    const loop = !!(FM.loop && FM.hasLoopRegion && FM.hasLoopRegion() && t < P.loopOut), a = loop ? P.loopIn : 0, b = loop ? P.loopOut : end;
    const until = w => t >= w.from && t < w.to ? 0 : w.from > t && w.from < b ? w.from - t
      : w.to > a && w.from < b ? Math.max(0, b - t) + Math.max(0, w.from - a) : 2 * end + Math.abs(w.from - t);
    layers.forEach(l => {
      const s = seen.get(l), rec = s && FM.media.get(l.id);
      if (!rec || rec._released) return;
      out.push({ layer: l, rec: rec, wait: Math.min.apply(null, s.at.map(until)), own: s.own, need: 0, room: true, sound: !needsFrameCache(l) || !!rec.undecodable });
    });
    out.sort((x, y) => x.wait - y.wait);
    const lim = limits || FM.frameCacheLimits(), per = lim.maxBytes || 0, total = FM.previewFrameTotal(lim), first = new Map();
    let sum = 0;
    out.forEach(f => {
      if (f.sound) { f.room = false; return; }
      const was = first.get(f.rec);
      if (was) { f.need = was.need; f.has = was.has; f.room = was.room; return; }
      const plan = f.plan = FM.frameCachePlan(f.rec, FM.previewFrameFps(), Object.assign({ maxDim: lim.maxDim }, FM.previewFramePart(f.rec, f.layer)));
      f.need = plan.per > 0 ? plan.per * Math.min(900, plan.full) : Infinity;
      f.has = f.rec.frameCache ? f.rec.frameCache.effFps * plan.span * plan.per : 0;
      sum += Math.min(f.need, per) * LEAST;
      f.room = !(per > 0) || sum <= total + 1;
      first.set(f.rec, f);
    });
    const part = evenSplit(total, Array.from(first.values()).filter(f => f.room).map(f => f.need));
    first.forEach(f => { f.frames = Math.min(900, f.plan.full, per > 0 && f.plan.per > 0 ? Math.max(1, Math.floor(Math.min(per, part(f.need)) / f.plan.per)) : 900); });
    return out;
  };
  function evenSplit(room, needs) {
    const s = needs.slice().sort((x, y) => x - y);
    let left = room;
    for (let i = 0; i < s.length; i++) { const each = left / (s.length - i); if (s[i] > each) return n => Math.min(n, each); left -= s[i]; }
    return n => n + left / Math.max(1, s.length);
  }
  function frameUsers(rec, mg) { return ((FM.scene && FM.scene.layers) || []).filter(l => l && l.type === 'video' && FM.media.get(l.id) === rec && (needsFrameCache(l) || !!(mg && mg[l.id]))); }
  function frameReaders() { try { return FM.matchGradeFrameLayers ? FM.matchGradeFrameLayers(FM.scene) : null; } catch (e) { return null; } }
  FM.framesRead = function (rec) { return frameUsers(rec, frameReaders()).length > 0; };
  FM.previewFramePart = function (rec, layer) {
    const users = frameUsers(rec, frameReaders());
    return FM.clipSpan(rec, users.indexOf(layer) < 0 ? users.concat(layer) : users);
  };
  function cutFrameCache(fc, part) {
    const n = fc.count, fps = fc.effFps || fc.fps, first = fc.first || 0;
    const a = Math.max(0, Math.min(n - 1, Math.floor(FM.frameCacheAt(fc, part.from)) - 1)), b = Math.max(a + 1, Math.min(n, Math.ceil(FM.frameCacheAt(fc, part.to)) + 1));
    if (b - a >= n) return;
    (fc.frames || []).forEach((f, i) => { if ((i < a || i >= b) && f && f.close) { try { f.close(); } catch (e) {} } });
    fc.frames = (fc.frames || []).slice(a, b);
    fc.decoded = fc.frames.filter(Boolean).length;
    if (a > 0) fc.t0 = (first + a) / fps;
    if (b < n) fc.t1 = (first + b) / fps;
    fc.first = first + a; fc.span = (b - a) / fps; fc.full = Math.round((fc.full || n) * (b - a) / n); fc.count = b - a;
  }
  function thinFrameCache(fc, maxBytes, part) {
    const per = fc.w * fc.h * 4;
    if (!(per > 0) || !(fc.count > 1)) return;
    if (part) cutFrameCache(fc, part);
    const n = fc.count, keep = Math.max(1, Math.floor(maxBytes / per));
    if (keep >= n) return;
    const old = fc.frames || [], next = new Array(keep), kept = new Uint8Array(n);
    let ok = 0;
    for (let j = 0; j < keep; j++) {
      const i = Math.min(n - 1, Math.round(j * n / keep));
      next[j] = old[i] || null;
      kept[i] = 1;
      if (next[j]) ok++;
    }
    for (let i = 0; i < n; i++) { const b = old[i]; if (!kept[i] && b && b.close) { try { b.close(); } catch (e) {} } }
    fc.frames = next;
    fc.count = keep;
    fc.decoded = ok;
    fc.effFps = keep / Math.max(1e-6, fc.span || fc.duration || 0);
    fc.first = (fc.t0 || 0) * fc.effFps;
    fc.thinned = true;
  }
  FM._thinFrameCache = thinFrameCache;
  FM.previewFrameTotal = function (limits) {
    const per = (limits && limits.maxBytes) || 0;
    const fine = !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    return (fine && per >= 384 * 1024 * 1024) ? per * 4 : per;
  };
  FM.previewFrameShare = function (rec, limits, most) {
    const per = (limits && limits.maxBytes) || 0;
    const total = FM.previewFrameTotal(limits);
    if (!(per > 0) || !FM.media || typeof FM.media.all !== 'function') return per;
    const store = FM.media.all() || {};
    const now = performance.now();
    const layers = (FM.scene && FM.scene.layers) || [], t = FM.time;
    const mg = frameReaders();
    const needed = new Set([rec]), atHead = new Set(), needs = new Map(), later = new Map();
    const turns = FM.framesInTurn(t, limits).filter(f => !f.sound), look = most === 'look';
    turns.forEach(f => {
      needs.set(f.rec, f.need);
      if (!(f.wait > 0)) atHead.add(f.rec);
      if (f.room) needed.add(f.rec);
      else if (f.wait > 0 && !later.has(f.rec)) later.set(f.rec, f.wait);
    });
    for (const l of layers) {
      if (!l || l.type !== 'video') continue;
      const m = FM.media.get(l.id);
      if (!m || m._released) continue;
      if (mg && mg[l.id]) { needed.add(m); needs.delete(m); }
    }
    const holders = new Set();
    for (const k in store) {
      const m = store[k];
      if (!m || m === rec || m._released) continue;
      if ((m.frameCache && m.frameCache.scaled) || (!m.frameCache && m._fcAsk > 0)) holders.add(m);
    }
    const bytesOf = m => Math.max(fcBytes(m.frameCache), m._fcAsk || 0);
    const spareOk = m => m.frameCache && m.frameCache.account && !needed.has(m) && !atHead.has(m) && !m._building && (later.has(m) || now - (m._fcDrawnAt || 0) >= STALE_MS);
    const live = new Set(needed);
    holders.forEach(m => { if (!spareOk(m)) live.add(m); });
    let held = 0;
    holders.forEach(m => { if (!(look && spareOk(m))) held += bytesOf(m); });
    const needOf = m => (needed.has(m) && needs.get(m)) || Infinity;
    const split = evenSplit(total, Array.from(live, needOf)), partFor = m => Math.min(per, Math.floor(split(needOf(m)))), fair = partFor(rec);
    const aim = most > 0 ? Math.min(fair, most) : fair, short = () => total - held < aim * NEAR;
    const mayThin = m => m.frameCache && m.frameCache.scaled && m.frameCache.account && !m._building;
    if (look) {
      const me = turns.find(f => f.rec === rec);
      if (me && me.has * 2 < fair) holders.forEach(m => { if (mayThin(m) && !spareOk(m)) held -= Math.max(0, fcBytes(m.frameCache) - partFor(m)); });
      return Math.max(0, Math.min(fair, total - held));
    }
    if (short()) {
      const spare = Array.from(holders).filter(spareOk).sort((a, b) => (later.has(a) - later.has(b)) || (later.has(a) ? later.get(b) - later.get(a) : (a._fcDrawnAt || 0) - (b._fcDrawnAt || 0)));
      for (const m of spare) {
        if (!short()) break;
        held -= bytesOf(m);
        FM.clearFrameCache(m);
        holders.delete(m);
      }
    }
    if (short()) {
      holders.forEach(m => {
        const fc = m.frameCache, its = partFor(m);
        if (!mayThin(m) || fcBytes(fc) * NEAR <= its) return;
        held -= fcBytes(fc);
        thinFrameCache(fc, its, FM.clipSpan(m, frameUsers(m, mg)));
        held += fcBytes(fc);
      });
    }
    const pending = [];
    needed.forEach(m => { if (m === rec || (!m.frameCache && !m._building && !(m._fcAsk > 0))) pending.push(needOf(m)); });
    const room = total - held;
    const share = Math.min(per, Math.max(fair, Math.floor(evenSplit(Math.max(0, room), pending)(needOf(rec)))));
    return Math.max(1, Math.min(most > 0 ? most : share, share, room));
  };
  let _stripQueue = Promise.resolve();
  const STRIP_ABORTED = {};
  const STRIP_PLAY_POLL_MS = 250;
  function stripMustWait(m) { return m.kind !== 'image' && !!FM.playing && !m._released; }
  function stripWaitsForPause(m, counted) {
    if (!stripMustWait(m)) return null;
    if (FM.playbackStats && !counted) FM.playbackStats.filmstripStandDowns++;
    return new Promise(function (go) {
      (function poll() { if (!stripMustWait(m)) go(); else setTimeout(poll, STRIP_PLAY_POLL_MS); })();
    });
  }
  function stripRun(m, count, counted) {
    return Promise.resolve(stripWaitsForPause(m, counted))
      .then(function () { return seekLock(m, function () { return _extractStrip(m, count); }); })
      .then(function (r) {
        if (r !== STRIP_ABORTED) return r;
        if (FM.playbackStats) FM.playbackStats.filmstripStandDowns++;
        return new Promise(function (go) { setTimeout(go, STRIP_PLAY_POLL_MS); }).then(function () { return stripRun(m, count, true); });
      });
  }
  FM.buildClipStrip = function (m, count) {
    if (!m || !m.el || m._stripBuilding || m.stripFrames !== undefined) return Promise.resolve(m && m.stripFrames);
    const p = _stripQueue.then(function () { return stripRun(m, count); });
    _stripQueue = p.catch(function () {});
    return p;
  };
  const STRIP_H = 64;
  function stripSize(el, m) {
    const w = el.videoWidth || el.naturalWidth || m.width || 0;
    const h = el.videoHeight || el.naturalHeight || m.height || 0;
    if (!w || !h || h <= STRIP_H) return null;
    return { resizeHeight: STRIP_H, resizeWidth: Math.max(1, Math.round(w * STRIP_H / h)), resizeQuality: 'medium' };
  }
  function stripRestoreTarget(m, wasTime) {
    if (FM.playing || typeof FM.playheadSeekTarget !== 'function') return wasTime;
    const t = FM.playheadSeekTarget(m);
    return t == null ? wasTime : t;
  }

  async function _extractStrip(m, count) {
    if (!m || !m.el || m._stripBuilding || m.stripFrames !== undefined) return m && m.stripFrames;
    if (m._released) return undefined;
    count = count || 8;
    if (m.kind === 'image') m._stripBuilding = true;
    try {
      if (m.kind === 'image') {
        const opt = stripSize(m.el, m);
        try { m.stripFrames = [opt ? await createImageBitmap(m.el, opt) : await createImageBitmap(m.el)]; } catch (e) { m.stripFrames = []; }
      } else {
        const el = m.el;
        if (stripMustWait(m)) return STRIP_ABORTED;
        if (el.readyState < 2) await waitDecodable(el);
        if (stripMustWait(m)) return STRIP_ABORTED;
        m._stripBuilding = true;
        const frames = [];
        let played = false;
        if (el.readyState >= 2 && !m._released) {
          const dur = (isFinite(m.duration) && m.duration > 0) ? m.duration : (el.duration || 1);
          const wasTime = el.currentTime, wasMuted = el.muted; el.muted = true;
          const opt = stripSize(el, m);
          for (let i = 0; i < count; i++) {
            if (m._released) break;
            if (stripMustWait(m)) { played = true; break; }
            await seekAndPaint(el, Math.min((i + 0.5) * dur / count, Math.max(0, dur - 0.001)), () => stripMustWait(m));
            if (stripMustWait(m)) { played = true; break; }
            try { frames.push(opt ? await createImageBitmap(el, opt) : await createImageBitmap(el)); } catch (e) {}
          }
          if (!m._released && !FM.playing) { try { el.currentTime = stripRestoreTarget(m, wasTime); } catch (e) {} }
          el.muted = wasMuted;
        }
        if (m._released || played) {
          frames.forEach(f => { if (f && f.close) try { f.close(); } catch (e) {} });
          return m._released ? undefined : STRIP_ABORTED;
        }
        m.stripFrames = frames;
      }
    } finally { m._stripBuilding = false; }
    return m.stripFrames;
  };

  FM.clearClipStrip = function (m) {
    if (!m || !m.stripFrames) return;
    m.stripFrames.forEach(f => { if (f && f.close) try { f.close(); } catch (e) {} });
    delete m.stripFrames;
  };
})(window.FM);
