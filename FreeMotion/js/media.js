window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const store = {};
  const pinned = new Set();
  function sharedElsewhere(rec, exceptId) {
    if (!rec) return false;
    for (const k in store) { if (k !== exceptId && store[k] === rec) return true; }
    return false;
  }
  function release(rec, id) {
    if (!rec || sharedElsewhere(rec, id)) return false;
    rec._released = true;
    if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) {} }
    if (rec.el) {
      try { rec.el.pause(); } catch (e) {}
      try { rec.el.removeAttribute('src'); rec.el.load(); } catch (e) {}
    }
    if (rec.frameCache && FM.clearFrameCache) { try { FM.clearFrameCache(rec); } catch (e) {} }
    closeAnim(rec);
    rec.audioBuffer = null;
    rec._mixAudio = null;
    return true;
  }
  FM._releaseMediaRecord = release;
  FM.media = {
    set(id, rec) {
      const prev = store[id];
      if (prev && prev !== rec) release(prev, id);
      store[id] = rec;
    },
    get(id) { return store[id]; },
    pin(id) { pinned.add(id); },
    isPinned(id) { return pinned.has(id); },
    remove(id) {
      release(store[id], id);
      delete store[id];
      pinned.delete(id);
    },
    all() { return store; },
  };
  FM.pitchFollowsSpeed = function (el) {
    if (!el) return el;
    try { el.preservesPitch = false; } catch (e) {}
    try { el.webkitPreservesPitch = false; } catch (e) {}
    try { el.mozPreservesPitch = false; } catch (e) {}
    return el;
  };
  FM.pitchForRate = function (el, base) {
    if (!el) return el;
    const keep = Math.abs((base || 1) - 1) < 1e-4;
    const now = el.preservesPitch !== undefined ? el.preservesPitch : el.webkitPreservesPitch;
    if (now === keep) return el;
    try { el.preservesPitch = keep; } catch (e) {}
    try { el.webkitPreservesPitch = keep; } catch (e) {}
    try { el.mozPreservesPitch = keep; } catch (e) {}
    return el;
  };
  FM.loadVideoFile = function (file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const el = document.createElement('video');
      FM.pitchFollowsSpeed(el);
      el.src = url;
      el.muted = true;
      el.playsInline = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      let settled = false;
      const metaTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { URL.revokeObjectURL(url); } catch (e) {}
        reject(new Error('Could not read “' + file.name + '”. The browser never reported its size or length.'));
      }, 20000);
      const finish = (override, trustOverride) => {
        if (settled) return;
        settled = true;
        clearTimeout(metaTimer);
        const own = (isFinite(el.duration) && el.duration > 0) ? el.duration : 0;
        const dec = (isFinite(override) && override > 0) ? override : 0;
        resolve({
          kind: 'video', el, url, file,
          width: el.videoWidth, height: el.videoHeight,
          duration: (trustOverride && dec) ? dec : Math.max(own, dec),
        });
      };
      el.addEventListener('loadedmetadata', async () => {
        const meta = el.duration;
        const bogus = !isFinite(meta) || isNaN(meta) || meta === 0;
        if (bogus) {
          finish(await FM._bogusDuration(el, file));
        } else if (!el.videoWidth) {
          finish(await FM._audioDurationFromDecode(file), true);
        } else {
          finish();
        }
      }, { once: true });
      el.addEventListener('error', () => { if (settled) return; settled = true; clearTimeout(metaTimer); try { FM.saveBlankClipReport({ file: file, el: el }, FM.blankClipFacts({ file: file, el: el }), 'refused at load: the browser raised an error before metadata'); } catch (e3) {} try { URL.revokeObjectURL(url); } catch (e2) {} reject(new Error('Could not load video: ' + file.name)); }, { once: true });
    });
  };
  FM._bogusDuration = function (el, file) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (settled) return; settled = true; resolve((isFinite(v) && v > 0) ? v : 0); };
      const seekTrick = () => {
        let best = 0;
        const cleanup = () => {
          el.removeEventListener('durationchange', onResolve);
          el.removeEventListener('timeupdate', onResolve);
          el.removeEventListener('seeked', onResolve);
        };
        function onResolve() {
          if (isFinite(el.duration) && el.duration > best) best = el.duration;
          if (isFinite(el.duration) && el.duration > 0) { cleanup(); try { el.currentTime = 0; } catch (e) {} done(best); }
        }
        el.addEventListener('durationchange', onResolve);
        el.addEventListener('timeupdate', onResolve);
        el.addEventListener('seeked', onResolve);
        try { el.currentTime = 1e7; } catch (e) {}
        setTimeout(() => { cleanup(); try { el.currentTime = 0; } catch (e) {} done(best); }, 1500);
      };
      if (!el.videoWidth) {
        FM._audioDurationFromDecode(file).then((d) => { if (d > 0) done(d); else seekTrick(); });
        return;
      }
      seekTrick();
    });
  };

  FM._audioDurationFromDecode = async function (file) {
    if (!file || await FM.soundTooBig(file, WAVE_RATE)) return 0;
    try {
      const ab = await FM.decodeAudio(file, { rate: WAVE_RATE });
      if (ab && isFinite(ab.duration) && ab.duration > 0) return ab.duration;
    } catch (e) {}
    return 0;
  };
  FM.decodeWait = 15000;
  let _hevcOK = null;
  FM._hevcFromProbe = function (canPlayType) {
    const PROBES = [
      'video/mp4; codecs="hvc1"',
      'video/mp4; codecs="hev1"',
      'video/mp4; codecs="hvc1.1.6.L93.B0"',
      'video/mp4; codecs="hev1.1.6.L93.B0"',
      'video/mp4; codecs="hvc1.2.4.L120.B0"',
      'video/mp4; codecs="hev1.2.4.L120.B0"'
    ];
    return PROBES.some(c => !!canPlayType(c));
  };

  FM.canDecodeHEVC = function () {
    if (_hevcOK !== null) return _hevcOK;
    let ok = false;
    try {
      const v = document.createElement('video');
      ok = FM._hevcFromProbe(c => v.canPlayType(c));
    } catch (e) { ok = false; }
    _hevcOK = ok;
    return ok;
  };
  const SNIFF_BYTES = 256 * 1024;
  FM.sniffHevc = async function (file) {
    if (!file || !file.slice || !file.size) return false;
    const look = async (blob) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      for (let i = 0; i + 3 < buf.length; i++) {
        if (buf[i] !== 0x68) continue;
        if (buf[i+1] === 0x76 && buf[i+2] === 0x63 && buf[i+3] === 0x31) return true;
        if (buf[i+1] === 0x65 && buf[i+2] === 0x76 && buf[i+3] === 0x31) return true;
      }
      return false;
    };
    try {
      if (await look(file.slice(0, Math.min(SNIFF_BYTES, file.size)))) return true;
      if (file.size > SNIFF_BYTES) return await look(file.slice(Math.max(0, file.size - SNIFF_BYTES)));
      return false;
    } catch (e) { return false; }
  };
  const MEDIA_ERR = { 1: 'ABORTED', 2: 'NETWORK', 3: 'DECODE', 4: 'SRC_NOT_SUPPORTED' };
  FM.blankClipFacts = function (rec) {
    const f = rec && rec.file;
    const name = String((f && f.name) || 'that clip');
    const type = (f && f.type) || 'unknown';
    let can = 'unknown';
    try {
      const v = document.createElement('video');
      can = (type && type !== 'unknown') ? (v.canPlayType(type) || 'no') : 'unknown';
    } catch (e) {}
    const ext = (name.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
    let err = null, errText = 'none raised';
    try {
      err = (rec && rec.el && rec.el.error) || null;
      if (err) errText = (MEDIA_ERR[err.code] || ('code ' + err.code)) + (err.message ? ': ' + err.message : '');
    } catch (e) { errText = 'unreadable'; }
    return { name: name, ext: ext, type: type, canPlay: can,
             errCode: err ? err.code : 0, err: errText,
             line: name + ': type "' + type + '", extension .' + (ext || '?') +
                   ', browser says canPlayType: "' + can + '", element error: ' + errText + '.' };
  };
  FM.codecSupport = function () {
    const rows = [
      ['H.265 hvc1 Main', 'video/mp4; codecs="hvc1.1.6.L93.B0"'],
      ['H.265 hev1 Main', 'video/mp4; codecs="hev1.1.6.L93.B0"'],
      ['H.265 hvc1 Main10', 'video/mp4; codecs="hvc1.2.4.L120.B0"'],
      ['H.264 avc1', 'video/mp4; codecs="avc1.42E01E"'],
      ['mp4 generic', 'video/mp4'],
      ['quicktime (.mov, bare: "" here is not a refusal)', 'video/quicktime'],
    ];
    const v = document.createElement('video');
    let any = '?';
    try { any = FM._hevcFromProbe ? (FM._hevcFromProbe(function (c) { return v.canPlayType(c); }) ? 'yes' : 'NO') : '?'; } catch (e) {}
    return ['H.265 (any profile): ' + any].concat(rows.map(function (r) {
      let can = '?', mse = '?';
      try { can = v.canPlayType(r[1]) || 'NO'; } catch (e) {}
      try { mse = (window.MediaSource && MediaSource.isTypeSupported) ? String(MediaSource.isTypeSupported(r[1])) : 'n/a'; } catch (e) { mse = 'n/a'; }
      return r[0] + ': "' + can + '" (MSE ' + mse + ')';
    })).join('  ·  ');
  };
  FM.saveBlankClipReport = function (rec, facts, extra) {
    try {
      const rep = [
        'FreeMotion blank-clip report',
        'when       ' + new Date().toISOString(),
        'file       ' + facts.name + '   extension .' + (facts.ext || '?') + '   type "' + facts.type + '"',
        'browser    canPlayType "' + facts.canPlay + '"   element error: ' + facts.err,
        'extra      ' + (extra || 'none'),
        'codecs     ' + FM.codecSupport(),
        'device     ' + (navigator.userAgent || '').slice(0, 120),
      ].join('\n');
      localStorage.setItem('fm.lastBlankClip', rep);
    } catch (e) {}
  };
  FM.hevcAdvice = function () {
    return 'This looks like an iPhone screen recording (H.265). This browser cannot play H.265: ' +
           're-export it as H.264, or open FreeMotion in Safari, which can.';
  };

  FM.wireVideoRepaint = function (rec) {
    if (!rec || rec.kind !== 'video' || !rec.el || rec._repaintWired) return;
    rec._repaintWired = true;
    const repaint = () => { if (FM.requestRender && !FM.playing) FM.requestRender(); };
    rec.el.addEventListener('loadeddata', repaint);
    rec.el.addEventListener('canplay', repaint);
    rec.el.addEventListener('error', () => {
      if (rec._blankSaid) return;
      if (rec._released) return;
      rec._blankSaid = true;
      clearTimeout(rec._decodeTimer); rec._decodeTimer = 0;
      rec.undecodable = true;
      const facts = FM.blankClipFacts(rec);
      const nm = String((rec.file && rec.file.name) || 'that clip');
      const shortNm = nm.length > 16 ? nm.slice(0, 15) + '…' : nm;
      if (FM.toast) FM.toast('No picture from “' + shortNm + '”. Tap to see why', 8000,
                             () => { if (FM.toast) FM.toast('FreeMotion could not get a picture out of this file. ' + facts.line, 14000); });
      console.warn('FreeMotion BLANK CLIP FACTS (error event): ' + facts.line);
      FM.saveBlankClipReport(rec, facts, 'decoder raised an error before any frame arrived');
      if (FM.requestRender) FM.requestRender();
    });
    if (rec.el.readyState >= 2) return;
    let settled = false;
    const arrived = () => {
      const wasMarked = rec.undecodable === true;
      settled = true; clearTimeout(rec._decodeTimer); rec._decodeTimer = 0;
      rec.undecodable = false;
      if (wasMarked && FM.requestRender) FM.requestRender();
    };
    rec.el.addEventListener('loadeddata', arrived, { once: true });
    rec.el.addEventListener('canplay', arrived, { once: true });
    if (!FM.canDecodeHEVC() && rec.file) {
      FM.sniffHevc(rec.file).then(isHevc => {
        if (!isHevc || settled || !rec.el || rec.el.readyState >= 2) return;
        if (rec._released) return;
        settled = true;
        clearTimeout(rec._decodeTimer); rec._decodeTimer = 0;
        rec.undecodable = true;
        rec.undecodableReason = 'hevc';
        rec._blankSaid = true;
        FM.saveBlankClipReport(rec, FM.blankClipFacts(rec), 'H.265, which this browser says it cannot play');
        const nm = String((rec.file && rec.file.name) || 'that clip');
        const shortNm = nm.length > 14 ? nm.slice(0, 13) + '…' : nm;
        if (FM.toast) FM.toast('“' + shortNm + '” is H.265. Tap to see the fix', 8000,
                               () => { if (FM.toast) FM.toast(FM.hevcAdvice(), 12000); });
        console.warn('FreeMotion: "' + nm + '": ' + FM.hevcAdvice());
        if (FM.requestRender) FM.requestRender();
      });
    }

    rec._decodeTimer = setTimeout(async () => {
      rec._decodeTimer = 0;
      if (settled || !rec.el || rec.el.readyState >= 2 || rec._blankSaid) return;
      if (rec._released) return;
      settled = true;
      rec._blankSaid = true;
      rec.undecodable = true;
      let hevcFact = '';
      try {
        if (FM.sniffHevc && rec.file) hevcFact = (await FM.sniffHevc(rec.file)) ? ' Bytes carry the H.265 tag.' : ' Bytes do NOT carry the H.265 tag.';
      } catch (e) { hevcFact = ''; }
      const nm = String((rec.file && rec.file.name) || 'that clip');
      const shortNm = nm.length > 16 ? nm.slice(0, 15) + '…' : nm;
      const facts = FM.blankClipFacts(rec);
      facts.line += hevcFact;
      if (FM.toast) FM.toast('No picture from “' + shortNm + '”. Tap to see why', 8000,
                             () => { if (FM.toast) FM.toast(
                               'FreeMotion could not get a picture out of this file. ' + facts.line +
                               ' If it came from a screen recording, re-exporting it as H.264 usually fixes it.',
                               14000); });
      console.warn('FreeMotion BLANK CLIP FACTS: ' + facts.line);
      FM.saveBlankClipReport(rec, facts, 'no frame after ' + Math.round(FM.decodeWait / 1000) + 's' + hevcFact);
      console.warn('FreeMotion: "' + nm + '" gave no video frame after ' + Math.round(FM.decodeWait / 1000) +
                   's (readyState ' + rec.el.readyState + ', ' + rec.width + 'x' + rec.height + '). The container ' +
                   'parsed, so this is a codec the decoder will not take. Screen recordings are usually H.265/HEVC. ' +
                   'Re-exporting as H.264, or opening the project in Safari, is the usual fix.');
      if (FM.requestRender) FM.requestRender();
    }, FM.decodeWait);
  };
  const GIF_MAX_FRAMES = 1000;
  const MB = 1024 * 1024;
  function gifBudget() {
    const lim = (FM.frameCacheLimits && FM.frameCacheLimits().maxBytes) || 128 * MB;
    return Math.max(32 * MB, Math.min(160 * MB, lim / 2));
  }
  FM._gifBudget = gifBudget;
  const gifAsks = new Set();
  function animBytes(a) { return (a && a.frames && a.width > 0 && a.height > 0) ? a.width * a.height * 4 * a.frames.length : 0; }
  FM.gifFrameTotal = function () {
    const per = gifBudget();
    const lim = FM.frameCacheLimits ? FM.frameCacheLimits() : null;
    if (!lim || !(lim.maxBytes > 0) || typeof FM.previewFrameTotal !== 'function') return per;
    return per * Math.max(1, Math.round(FM.previewFrameTotal(lim) / lim.maxBytes));
  };
  const gifDigests = new WeakMap();
  async function gifDigest(file, bytes) {
    if (!file || typeof file !== 'object') return null;
    if (gifDigests.has(file)) return gifDigests.get(file);
    let hex = null;
    try {
      if (window.crypto && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        hex = Array.prototype.map.call(d, x => (x < 16 ? '0' : '') + x.toString(16)).join('');
      }
    } catch (e) { hex = null; }
    if (!hex) { let h = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); } hex = 'fnv' + (h >>> 0).toString(16) + ':' + bytes.length; }
    gifDigests.set(file, hex);
    return hex;
  }
  FM._gifDigest = gifDigest;
  function sameGifFile(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    const da = gifDigests.get(a), db = gifDigests.get(b);
    return !!(da && db && da === db);
  }
  function gifTwin(file, skip) {
    const layers = (FM.scene && FM.scene.layers) || [];
    for (const l of layers) {
      const m = (l && FM.media) ? FM.media.get(l.id) : null;
      if (m && m !== skip && !m._released && m.anim && !m.anim.gone && m.anim.width > 0 && sameGifFile(m.file, file)) return m;
    }
    return null;
  }
  FM._gifTwin = gifTwin;
  function gifsHeld(skip) {
    const here = new Set(), rest = new Set(), store = FM.media ? FM.media.all() : {};
    const ok = m => !!m && m !== skip && !m._released && !!m.anim && m.anim.frames.length > 0;
    ((FM.scene && FM.scene.layers) || []).forEach(l => { const m = l && FM.media ? FM.media.get(l.id) : null; if (ok(m)) here.add(m); });
    for (const id in store) { if (ok(store[id]) && !here.has(store[id]) && !FM.media.isPinned(id)) rest.add(store[id]); }
    const gone = new Set(Array.from(rest).filter(m => !(FM._mediaBusy && !m._gifDrawnAt)));
    let bytes = 0;
    here.forEach(m => { bytes += animBytes(m.anim); }); rest.forEach(m => { bytes += animBytes(m.anim); });
    gifAsks.forEach(a => { bytes += a.bytes; });
    return { here: here, gone: gone, bytes: bytes };
  }
  FM.gifFrameShare = function (skip) {
    const per = gifBudget(), total = FM.gifFrameTotal(), g = gifsHeld(skip);
    const fair = Math.min(per, Math.floor(total / (g.here.size + gifAsks.size + 1)));
    return Math.max(1, Math.floor(fair / 4), Math.min(per, total - g.bytes));
  };
  function gifMakeRoom(bytes, skip) {
    const g = gifsHeld(skip);
    let over = g.bytes + bytes - FM.gifFrameTotal();
    Array.from(g.gone).filter(m => m.file).sort((a, b) => (a._gifDrawnAt || 0) - (b._gifDrawnAt || 0)).forEach(m => {
      if (over <= 0) return;
      const a = m.anim;
      over -= animBytes(a);
      closeAnim(m);
      m.anim = { frames: [], starts: a.starts, total: a.total, width: a.width, height: a.height, gone: true };
    });
  }
  FM.gifBack = function (rec) {
    if (!rec || !rec.anim || !rec.anim.gone || rec._released) return null;
    if (rec._gifBack) return rec._gifBack;
    if (!((FM.scene && FM.scene.layers) || []).some(l => l && FM.media.get(l.id) === rec)) return null;
    return (rec._gifBack = decodeGifAnimation(rec.file).catch(e => { gifUnread(rec.file, e); return null; }).then(a => {
      rec._gifBack = null; rec.anim = a;
      if (rec._released) closeAnim(rec);
      else if (FM.requestRender) FM.requestRender();
    }));
  };
  FM.gifsBack = function (scene) {
    const asks = new Set(((scene && scene.layers) || []).map(l => FM.gifBack(l && FM.media.get(l.id))).filter(Boolean));
    return asks.size ? Promise.all(Array.from(asks)) : null;
  };
  async function looksLikeGif(file) {
    if (!file) return false;
    const t = String(file.type || '').toLowerCase();
    if (t === 'image/gif' || /\.gif$/i.test(String(file.name || ''))) return true;
    if (t && t !== 'application/octet-stream' && t !== 'image/webp') return false;
    try { const h = new Uint8Array(await file.slice(0, 30).arrayBuffer()); return (h[0] === 0x47 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x38) || webpMoves(h); } catch (e) { return false; }
  }
  function parseGif(b) {
    if (b.length < 13 || b[0] !== 0x47 || b[1] !== 0x49 || b[2] !== 0x46 || b[3] !== 0x38) return null;
    const W = b[6] | (b[7] << 8), H = b[8] | (b[9] << 8), pk = b[10];
    let p = 13, gct = null, gce = null;
    if (pk & 0x80) { const n = 3 << ((pk & 7) + 1); gct = b.subarray(p, p + n); p += n; }
    const frames = [];
    const skipBlocks = () => { while (p < b.length) { const n = b[p++]; if (!n) break; p += n; } };
    while (p < b.length && frames.length < GIF_MAX_FRAMES) {
      const tag = b[p++];
      if (tag === 0x3B) break;
      if (tag === 0x21) {
        const label = b[p++];
        if (label === 0xF9 && b[p] >= 4 && p + 4 < b.length) {
          const q = p + 1;
          gce = { disposal: (b[q] >> 2) & 7, transparent: (b[q] & 1) ? b[q + 3] : -1, delay: b[q + 1] | (b[q + 2] << 8) };
        }
        skipBlocks();
        continue;
      }
      if (tag !== 0x2C || p + 10 > b.length) break;
      const x = b[p] | (b[p + 1] << 8), y = b[p + 2] | (b[p + 3] << 8), w = b[p + 4] | (b[p + 5] << 8), h = b[p + 6] | (b[p + 7] << 8), ipk = b[p + 8];
      p += 9;
      let pal = gct;
      if (ipk & 0x80) { const n = 3 << ((ipk & 7) + 1); pal = b.subarray(p, p + n); p += n; }
      const minCode = b[p++], from = p;
      skipBlocks();
      frames.push({ x: x, y: y, w: w, h: h, interlaced: !!(ipk & 0x40), pal: pal, minCode: minCode, from: from, to: p,
                    disposal: gce ? gce.disposal : 0, transparent: gce ? gce.transparent : -1, delay: gce ? gce.delay : 0 });
      gce = null;
    }
    return { width: W, height: H, frames: frames };
  }
  const four = (b, p) => String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]), u24 = (b, p) => b[p] | (b[p + 1] << 8) | (b[p + 2] << 16);
  function webpMoves(b) { return b.length >= 30 && four(b, 0) === 'RIFF' && four(b, 8) === 'WEBP' && four(b, 12) === 'VP8X' && (b[20] & 2) === 2; }
  function parseWebp(b) {
    if (!webpMoves(b)) return null;
    const frames = [];
    for (let p = 12; p + 8 <= b.length && frames.length < GIF_MAX_FRAMES;) {
      const len = u24(b, p + 4) + b[p + 7] * 16777216, q = p + 8;
      if (q + len > b.length) break;
      if (four(b, p) === 'ANMF' && len > 24) {
        frames.push({ x: u24(b, q) * 2, y: u24(b, q + 3) * 2, w: u24(b, q + 6) + 1, h: u24(b, q + 9) + 1, delay: u24(b, q + 12) / 10,
                      over: !(b[q + 15] & 2), disposal: b[q + 15] & 1 ? 2 : 0, from: q + 16, to: q + len });
      }
      p = q + len + (len & 1);
    }
    return { width: u24(b, 24) + 1, height: u24(b, 27) + 1, frames: frames, webp: true };
  }
  function webpFile(b, f) {
    const beside = four(b, f.from) === 'ALPH', data = b.subarray(f.from, f.to), head = new Uint8Array(beside ? 30 : 12);
    const word = (p, s) => { for (let i = 0; i < 4; i++) head[p + i] = s.charCodeAt(i); }, num = (p, v, k) => { for (let i = 0; i < k; i++) head[p + i] = (v >>> (8 * i)) & 255; };
    word(0, 'RIFF'); num(4, head.length - 8 + data.length, 4); word(8, 'WEBP');
    if (beside) { word(12, 'VP8X'); num(16, 10, 4); head[20] = 16; num(24, f.w - 1, 3); num(27, f.h - 1, 3); }
    return new Blob([head, data], { type: 'image/webp' });
  }
  function webpPicture(blob) {
    if (window.createImageBitmap) return createImageBitmap(blob);
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(blob), im = new Image(), end = f => { URL.revokeObjectURL(url); f(); };
      im.onload = () => end(() => ok(im)); im.onerror = () => end(() => no(new Error('a picture of the WebP could not be read'))); im.src = url;
    });
  }
  async function webpOnto(ctx, b, f, before) {
    const pic = await webpPicture(webpFile(b, f));
    if (before && before.disposal === 2) ctx.clearRect(before.x, before.y, before.w, before.h);
    if (!f.over) ctx.clearRect(f.x, f.y, f.w, f.h);
    ctx.drawImage(pic, f.x, f.y);
    if (pic.close) pic.close();
  }
  function gifIndices(b, f) {
    const npix = f.w * f.h, out = new Uint8Array(npix);
    let len = 0;
    for (let q = f.from; q < f.to;) { const n = b[q++]; if (!n) break; len += n; q += n; }
    const data = new Uint8Array(len);
    for (let q = f.from, o = 0; q < f.to;) { const n = b[q++]; if (!n) break; data.set(b.subarray(q, Math.min(q + n, b.length)), o); o += n; q += n; }
    const minCode = Math.max(2, Math.min(11, f.minCode)), clear = 1 << minCode, eoi = clear + 1;
    const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), lens = new Uint16Array(4096);
    for (let i = 0; i < clear; i++) { suffix[i] = i; first[i] = i; lens[i] = 1; }
    let size = minCode + 1, next = eoi + 1, prev = -1, acc = 0, bits = 0, di = 0, op = 0;
    const emit = code => {
      const L = lens[code];
      for (let k = L - 1, c = code; k >= 0; k--) { if (op + k < npix) out[op + k] = suffix[c]; c = prefix[c]; }
      op += L;
    };
    while (op < npix) {
      while (bits < size && di < data.length) { acc |= data[di++] << bits; bits += 8; }
      if (bits < size) break;
      const code = acc & ((1 << size) - 1); acc >>>= size; bits -= size;
      if (code === clear) { size = minCode + 1; next = eoi + 1; prev = -1; continue; }
      if (code === eoi) break;
      if (prev < 0) { if (code >= clear) break; emit(code); prev = code; continue; }
      if (code < next) {
        emit(code);
        if (next < 4096) { prefix[next] = prev; suffix[next] = first[code]; first[next] = first[prev]; lens[next] = lens[prev] + 1; next++; }
      } else if (code === next && next < 4096) {
        prefix[next] = prev; suffix[next] = first[prev]; first[next] = first[prev]; lens[next] = lens[prev] + 1; next++;
        emit(code);
      } else break;
      prev = code;
      if (next === (1 << size) && size < 12) size++;
    }
    return out;
  }
  async function decodeGifAnimation(file, opts) {
    const b = new Uint8Array(await file.arrayBuffer());
    const g = parseGif(b) || parseWebp(b);
    if (!g || g.frames.length < 2 || !(g.width > 0 && g.height > 0)) return null;
    await gifDigest(file, b);
    const W = g.width, H = g.height, n = g.frames.length;
    if (W * H > 64e6 || g.frames.some(f => f.w * f.h > 64e6)) throw new Error('a GIF of ' + W + 'x' + H + ' is too big to animate');
    const skip = (opts && opts.gifSkip) || null;
    const twin = gifTwin(file, skip), need = W * H * 4 * n;
    gifMakeRoom(twin ? animBytes(twin.anim) : Math.min(need, gifBudget()), skip);
    if (twin) return await composeGifFrames(b, g, Math.min(1, twin.anim.width / W));
    const budget = Math.max(1, Math.floor(FM.gifFrameShare ? FM.gifFrameShare(skip) : gifBudget()));
    const ask = { bytes: Math.min(need, budget) };
    gifAsks.add(ask);
    try { return await composeGifFrames(b, g, Math.min(1, Math.sqrt(budget / need))); } finally { gifAsks.delete(ask); }
  }
  function gifTiming(g) {
    const starts = [];
    let t = 0;
    for (let i = 0; i < g.frames.length; i++) {
      starts.push(t);
      const d = g.frames[i].delay;
      t += (d <= 1 ? 10 : d) / 100;
    }
    return { starts: starts, total: t };
  }
  async function composeGifFrames(b, g, k, keep) {
    const W = g.width, H = g.height, n = g.frames.length;
    let only = null;
    if (Array.isArray(keep) && keep.length) {
      only = new Set(keep.filter(i => i >= 0 && i < n && i === Math.floor(i)));
      if (!only.size) only.add(0);
    }
    const last = only ? Math.max.apply(null, Array.from(only)) : n - 1;
    const ow = Math.max(1, Math.round(W * k)), oh = Math.max(1, Math.round(H * k));
    const screen = g.webp ? null : new Uint8ClampedArray(W * H * 4);
    const work = document.createElement('canvas'); work.width = W; work.height = H;
    const wctx = work.getContext('2d');
    const small = (ow !== W || oh !== H) ? document.createElement('canvas') : null;
    if (small) { small.width = ow; small.height = oh; }
    const frames = only ? new Array(n) : [], timing = gifTiming(g);
    let saved = null, before = null;
    for (let i = 0; i <= last; i++) {
      const f = g.frames[i];
      if (g.webp) await webpOnto(wctx, b, f, before);
      else if (before) {
        if (before.disposal === 2) {
          for (let yy = Math.max(0, before.y); yy < Math.min(H, before.y + before.h); yy++) {
            screen.fill(0, (yy * W + Math.max(0, before.x)) * 4, (yy * W + Math.min(W, before.x + before.w)) * 4);
          }
        } else if (before.disposal === 3 && saved) screen.set(saved);
      }
      saved = f.disposal === 3 ? screen.slice() : null;
      const idx = g.webp ? null : gifIndices(b, f), pal = f.pal;
      if (pal) {
        const rows = new Int32Array(f.h);
        if (f.interlaced) { let r = 0; [[0, 8], [4, 8], [2, 4], [1, 2]].forEach(ps => { for (let yy = ps[0]; yy < f.h; yy += ps[1]) rows[r++] = yy; }); }
        else for (let yy = 0; yy < f.h; yy++) rows[yy] = yy;
        for (let r = 0; r < f.h; r++) {
          const sy = f.y + rows[r];
          if (sy < 0 || sy >= H) continue;
          for (let xx = 0; xx < f.w; xx++) {
            const sx = f.x + xx;
            if (sx >= W) break;
            const ci = idx[r * f.w + xx];
            if (ci === f.transparent) continue;
            const pi = ci * 3;
            if (pi + 2 >= pal.length) continue;
            const o = (sy * W + sx) * 4;
            screen[o] = pal[pi]; screen[o + 1] = pal[pi + 1]; screen[o + 2] = pal[pi + 2]; screen[o + 3] = 255;
          }
        }
      }
      before = f;
      if (!only || only.has(i)) {
        if (screen) wctx.putImageData(new ImageData(screen, W, H), 0, 0);
        let src = work;
        if (small) { const sc = small.getContext('2d'); sc.clearRect(0, 0, ow, oh); sc.drawImage(work, 0, 0, ow, oh); src = small; }
        let bm = null;
        if (window.createImageBitmap) { try { bm = await createImageBitmap(src); } catch (e) { bm = null; } }
        if (!bm) { bm = document.createElement('canvas'); bm.width = ow; bm.height = oh; bm.getContext('2d').drawImage(src, 0, 0); }
        frames[i] = bm;
      }
      if (i % 8 === 7) await new Promise(r => setTimeout(r, 0));
    }
    const out = { frames: frames, starts: timing.starts, total: timing.total, width: ow, height: oh };
    if (only) out.kept = Array.from(only).sort((x, y) => x - y);
    return out;
  }
  FM._decodeGifAnimation = decodeGifAnimation;
  async function gifFullBytes(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    const g = parseGif(b) || parseWebp(b);
    if (!g || g.frames.length < 2 || !(g.width > 0 && g.height > 0)) return null;
    if (g.width * g.height > 64e6 || g.frames.some(f => f.w * f.h > 64e6)) return null;
    await gifDigest(file, b);
    return { b: b, g: g };
  }
  FM.gifFullSize = async function (file) {
    const r = await gifFullBytes(file);
    if (!r) return null;
    const tm = gifTiming(r.g);
    return { width: r.g.width, height: r.g.height, frames: r.g.frames.length, need: r.g.width * r.g.height * 4 * r.g.frames.length, starts: tm.starts, total: tm.total };
  };
  FM.decodeGifFullSize = async function (file, k, opts) {
    const r = await gifFullBytes(file);
    return r ? await composeGifFrames(r.b, r.g, (k > 0 && k < 1) ? k : 1, (opts && opts.keep) || null) : null;
  };
  FM.sameGifFile = sameGifFile;
  function animFrameIndex(anim, local) {
    const s = anim && anim.starts;
    if (!s || !s.length) return 0;
    const total = anim.total > 0 ? anim.total : 0;
    let pos = total > 0 ? (+local || 0) % total : 0;
    if (pos < 0) pos += total;
    let lo = 0, hi = s.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (s[mid] <= pos + 1e-9) lo = mid; else hi = mid - 1; }
    return lo;
  }
  FM.animFrameIndexAt = animFrameIndex;
  function animFrameAt(anim, local) {
    if (!anim || !anim.frames || !anim.frames.length) return null;
    const f = anim.frames[animFrameIndex(anim, local)];
    if (f) return f;
    if (anim.kept) return (anim.rest && anim.rest !== anim) ? animFrameAt(anim.rest, local) : null;
    return anim.frames[0];
  }
  FM.animFrameAt = animFrameAt;
  function closeAnim(rec) {
    if (!rec || !rec.anim) return;
    const a = rec.anim; rec.anim = null;
    (a.frames || []).forEach(f => { if (f && f.close) { try { f.close(); } catch (e) {} } });
  }

  function gifUnread(file, e) {
    console.warn('[media] the frames of ' + (file.name || 'a GIF') + ' could not be read: it will show as a still', e);
    if (FM.toast) FM.toast('“' + (file.name || 'That GIF') + '” will play as a still. Its frames could not be read', 4200);
  }
  FM.loadImageFile = function (file, opts) {
    const still = new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const el = new Image();
      el.onload = () => resolve({ kind: 'image', el, url, file, width: el.naturalWidth, height: el.naturalHeight });
      el.onerror = () => { try { URL.revokeObjectURL(url); } catch (e2) {} reject(new Error('Could not load image: ' + file.name)); };
      el.src = url;
    });
    if (opts && opts.still) return still;
    return still.then(async rec => {
      if (!(await looksLikeGif(file))) return rec;
      try {
        const anim = await decodeGifAnimation(file, opts);
        if (anim) rec.anim = anim;
      } catch (e) { gifUnread(file, e); }
      return rec;
    });
  };
  FM.decodeAudio = async function (file, opts) {
    opts = opts || {};
    let ctx = null;
    try {
      const alone = file.size >= SOUND_ALONE_FROM ? await FM.soundAlone(file) : null;
      if (!alone && file.size >= SOUND_ALONE_FROM && await FM.soundTrackInFile(file) === false) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      ctx = (opts.rate && OAC) ? new OAC(1, Math.ceil(opts.rate), opts.rate) : new AC();
      const read = async f => { try { return await ctx.decodeAudioData(await f.arrayBuffer()); } catch (e) { return null; } };
      let got = await read(alone || file);
      if (got) return got;
      const own = alone || await soundOf(file), m4a = own && own.m4a;
      if (m4a || (own && !alone)) got = await read(m4a || own);
      if (!got && alone && (opts.whole || file.size <= WAVE_MAX_BYTES)) got = await read(file);
      if (!got && m4a) got = await packetsDecoded(m4a, ctx.sampleRate);
      if (!got) _why.set(file, await kindOf(file));
      return got;
    } catch (e) {
      return null;
    } finally {
      if (ctx && ctx.close) { try { ctx.close(); } catch (e2) {} }
    }
  };
  const _why = new WeakMap();
  FM.soundWhy = function (file) { return (file && typeof file === 'object' && _why.get(file)) || ''; };
  async function kindOf(file) {
    const M = await moovOf(file), top = M && M.kids(0, M.b.length), down = (k, path) => path.reduce((x, n) => x && (M.kids(x.at, x.end) || []).find(c => c.type === n), k);
    return [file.type || 'no type', (file.size / 1e6).toFixed(1) + ' MB'].concat(!top ? 'no list of tracks' : top.some(k => k.type === 'mvex') ? 'in pieces' : [], (top || []).filter(k => k.type === 'trak').map(k => {
      const s = down(k, ['mdia', 'minf', 'stbl', 'stsd']), h = down(k, ['tkhd']);
      return handlerOf(M, k) + (s ? ' ' + tag(M.b, s.at + 12) + ' ' + M.b[s.at + 25] : '') + (h && M.b[h.at + 3] & 1 ? '' : ' off');
    })).join(', ');
  }
  const soundReads = new Map();
  FM.wholeSound = async function (rec) {
    if (!rec || rec.audioBuffer !== undefined || !rec.file) return (rec && rec.audioBuffer) || null;
    const ofFile = r => r !== rec && !r._released && !!r.file && (r.file === rec.file || (!!rec.fileKey && r.fileKey === rec.fileKey && r.file.size === rec.file.size));
    for (const id in store) if (store[id] && ofFile(store[id]) && store[id].audioBuffer !== undefined) return (rec.audioBuffer = store[id].audioBuffer);
    const key = rec.fileKey || rec.file;
    let read = soundReads.get(key);
    if (!read) { read = Promise.resolve(FM.decodeAudio(rec.file)); soundReads.set(key, read); const over = () => { if (soundReads.get(key) === read) soundReads.delete(key); }; read.then(over, over); }
    const buf = await read;
    if (rec.audioBuffer === undefined) rec.audioBuffer = buf || null;
    return rec.audioBuffer;
  };
  FM.deviceAudioRate = function () {
    let ctx = null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      return ctx.sampleRate || 0;
    } catch (e) {
      return 0;
    } finally {
      if (ctx && ctx.close) { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e2) {} }
    }
  };
  const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const tag = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  async function moovOf(file) {
    if (!file || typeof file.slice !== 'function' || !(file.size >= 16)) return null;
    const isTag = s => /^[\x20-\x7e]{4}$/.test(s);
    let pos = 0, moov = null, ftyp = null, n = 0;
    while (pos + 8 <= file.size && n++ < 64) {
      const h = new Uint8Array(await file.slice(pos, pos + 16).arrayBuffer());
      let size = u32(h, 0), head = 8;
      const type = tag(h, 4);
      if (!isTag(type)) return null;
      if (size === 1) { if (h.length < 16) return null; size = u32(h, 8) * 4294967296 + u32(h, 12); head = 16; }
      else if (size === 0) size = file.size - pos;
      if (size < head || pos + size > file.size) return null;
      if (type === 'ftyp') ftyp = { at: pos, end: pos + size };
      if (type === 'moov') { moov = { at: pos + head, len: size - head }; break; }
      pos += size;
    }
    if (!moov || moov.len > (64 << 20)) return null;
    const b = new Uint8Array(await file.slice(moov.at, moov.at + moov.len).arrayBuffer());
    const kids = (s, e) => {
      const out = [];
      for (let p = s; p + 8 <= e;) {
        const sz = u32(b, p), ty = tag(b, p + 4);
        if (sz < 8 || p + sz > e) return null;
        out.push({ type: ty, at: p + 8, end: p + sz });
        p += sz;
      }
      return out;
    };
    return { b: b, kids: kids, ftyp: ftyp };
  }
  const handlerOf = (M, trak) => {
    const mdia = (M.kids(trak.at, trak.end) || []).find(k => k.type === 'mdia');
    const hdlr = mdia && (M.kids(mdia.at, mdia.end) || []).find(k => k.type === 'hdlr');
    return hdlr && hdlr.end - hdlr.at >= 12 ? tag(M.b, hdlr.at + 8) : null;
  };
  FM.soundTrackInFile = async function (file) {
    try {
      const M = await moovOf(file), top = M && M.kids(0, M.b.length);
      if (!top) return null;
      const traks = top.filter(k => k.type === 'trak');
      if (!traks.length) return null;
      const what = traks.map(t => handlerOf(M, t));
      if (what.includes(null)) return null;
      return what.includes('soun');
    } catch (e) {
      return null;
    }
  };
  const SOUND_ALONE_FROM = 16e6;
  const PLAIN_SOUND = ['lpcm', 'sowt', 'twos', 'in24', 'in32', 'fl32', 'raw '];
  const _alone = new WeakMap();
  function soundOf(file) {
    if (!file || typeof file !== 'object') return Promise.resolve(null);
    if (!_alone.has(file)) _alone.set(file, soundAloneOf(file).catch(() => null));
    return _alone.get(file);
  }
  FM.soundAlone = function (file) { return soundOf(file).then(a => a && !a.most ? a : null); };
  async function soundAloneOf(file) {
    const M = await moovOf(file), top = M && M.kids(0, M.b.length);
    if (!top || top.some(k => k.type === 'mvex')) return null;
    const b = M.b, one = (list, type) => (list || []).find(k => k.type === type), kidsOf = k => k ? M.kids(k.at, k.end) : null;
    const on = t => { const h = one(kidsOf(t), 'tkhd'); return !!h && !!(b[h.at + 3] & 1); };
    const codecOf = t => { const s = ['mdia', 'minf', 'stbl', 'stsd'].reduce((k, n) => one(kidsOf(k), n), t); return s ? tag(b, s.at + 12) : ''; };
    const sounds = top.filter(k => k.type === 'trak' && handlerOf(M, k) === 'soun' && on(k)), trak = sounds.find(k => codecOf(k) === 'mp4a') || sounds[0];
    const inTrak = kidsOf(trak), mdia = one(inTrak, 'mdia'), inMdia = kidsOf(mdia), minf = one(inMdia, 'minf');
    const inMinf = kidsOf(minf), stbl = one(inMinf, 'stbl'), T = kidsOf(stbl);
    const stsd = one(T, 'stsd'), stsc = one(T, 'stsc'), stsz = one(T, 'stsz'), stco = one(T, 'stco') || one(T, 'co64'), mdhd = one(inMdia, 'mdhd');
    if (!stsd || !stsc || !stsz || !stco || !mdhd || one(T, 'saio')) return null;
    const d = stsd.at + 8, codec = tag(b, d + 4), ver = (b[d + 16] << 8) | b[d + 17];
    let each = u32(b, stsz.at + 4);
    if (PLAIN_SOUND.includes(codec)) each = ver === 2 ? u32(b, d + 64) : ver === 1 ? u32(b, d + 44) : ((b[d + 24] << 8) | b[d + 25]) * ((b[d + 26] << 8) | b[d + 27]) / 8;
    const packets = u32(b, stsz.at + 8), runs = u32(b, stsc.at + 4), chunks = u32(b, stco.at + 4), wide = stco.type === 'co64';
    if (!packets || !runs || !chunks || (PLAIN_SOUND.includes(codec) && !(each >= 1))) return null;
    if (stsc.at + 8 + runs * 12 > stsc.end || stco.at + 8 + chunks * (wide ? 8 : 4) > stco.end || (!each && stsz.at + 12 + packets * 4 > stsz.end)) return null;
    const pieces = [], starts = [];
    let packet = 0, run = 0, total = 0;
    for (let c = 0; c < chunks; c++) {
      while (run + 1 < runs && u32(b, stsc.at + 8 + (run + 1) * 12) <= c + 1) run++;
      const n = u32(b, stsc.at + 8 + run * 12 + 4), o = stco.at + 8 + c * (wide ? 8 : 4), at = wide ? u32(b, o) * 4294967296 + u32(b, o + 4) : u32(b, o);
      let len = 0;
      if (packet + n > packets) return null;
      if (each) len = n * each; else for (let i = 0; i < n; i++) len += u32(b, stsz.at + 12 + (packet + i) * 4);
      packet += n;
      if (!(len >= 0) || at + len > file.size) return null;
      const last = pieces[pieces.length - 1];
      if (last && last.end === at) last.end = at + len; else pieces.push({ at: at, end: at + len });
      starts.push(total); total += len;
    }
    if (packet !== packets || total > 0xf0000000) return null;
    const be = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], code = s => [0, 1, 2, 3].map(i => s.charCodeAt(i));
    const join = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out; };
    const box = (type, parts) => { const body = join(parts); return join([be(body.length + 8), code(type), body]); };
    const asIs = k => b.subarray(k.at - 8, k.end), swap = (list, type, made) => list.map(k => k.type === type ? made : asIs(k));
    const ftyp = M.ftyp ? new Uint8Array(await file.slice(M.ftyp.at, M.ftyp.end).arrayBuffer()) : box('ftyp', [code('qt  '), be(0), code('qt  ')]);
    const two = n => [n >>> 8 & 255, n & 255], none = n => new Uint8Array(n), said = [];
    const edts = one(inTrak, 'edts'), stts = one(T, 'stts'), mvhd = one(top, 'mvhd'), smhd = one(inMinf, 'smhd');
    let words = null, rate = 0, ch = 0;
    for (let e = d, i = u32(b, stsd.at + 4); codec === 'mp4a' && i > 0 && e + 44 <= stsd.end; i--) {
      const end = Math.min(stsd.end, e + u32(b, e)), v = (b[e + 16] << 8) | b[e + 17]; let w = e + 36;
      while (w + 8 < end && tag(b, w + 4) !== 'esds') w++;
      if (tag(b, e + 4) !== 'mp4a' || w + 8 >= end) { said.length = 0; break; }
      const esds = b.subarray(w, w + u32(b, w)), hz = v === 2 ? new DataView(b.buffer, e + 40).getFloat64(0) : (b[e + 32] << 8) | b[e + 33], n = v === 2 ? u32(b, e + 48) : (b[e + 24] << 8) | b[e + 25];
      if (!words) { words = esds; rate = hz; ch = n; }
      said.push(box('mp4a', [none(6), two(1), none(8), two(n), two(16), none(4), two(hz > 65535 ? 0 : hz), none(2), esds]));
      e = end;
    }
    const m4aOf = table => box('moov', [asIs(mvhd), box('trak', [asIs(one(inTrak, 'tkhd')), edts ? asIs(edts) : [], box('mdia', [asIs(mdhd),
      box('hdlr', [none(8), code('soun'), none(13)]), box('minf', [smhd ? asIs(smhd) : box('smhd', [none(8)]), box('dinf', [box('dref', [be(0), be(1), box('url ', [be(1)])])]),
        box('stbl', [box('stsd', [be(0), be(said.length)].concat(said)), asIs(stts), asIs(stsc), asIs(stsz), table])])])])]);
    const moovAt = (from, plain) => {
      const places = new Uint8Array(chunks * 4);
      starts.forEach((s, c) => places.set(be(s + from), c * 4));
      const table = box('stco', [be(0), be(chunks), places]);
      if (plain) return m4aOf(table);
      const track = box('trak', swap(inTrak.filter(k => k.type !== 'tref'), 'mdia', box('mdia', swap(inMdia, 'minf', box('minf', swap(inMinf, 'stbl', box('stbl', swap(T, stco.type, table))))))));
      return box('moov', top.filter(k => k.type !== 'trak' || k === trak).map(k => k === trak ? track : asIs(k)));
    };
    const moov = moovAt(ftyp.length + moovAt(0).length + 8);
    const out = new Blob([ftyp, moov, new Uint8Array(be(total + 8).concat(code('mdat')))].concat(pieces.map(p => file.slice(p.at, p.end))), { type: 'audio/mp4' });
    const v1 = b[mdhd.at] === 1, scale = u32(b, mdhd.at + (v1 ? 20 : 12)), span = v1 ? u32(b, mdhd.at + 24) * 4294967296 + u32(b, mdhd.at + 28) : u32(b, mdhd.at + 16);
    out.secs = scale ? span / scale : 0;
    out.most = total * 2 > file.size;
    if (said.length && stts && mvhd) {
      const head = box('ftyp', [code('M4A '), be(0), code('M4A '), code('mp42'), code('isom')]), plain = moovAt(head.length + moovAt(0, true).length + 8, true);
      out.m4a = new Blob([head, plain, out.slice(ftyp.length + moov.length)], { type: 'audio/mp4' });
      const asc = FM._dsiOfEsDescriptor && FM._dsiOfEsDescriptor(words, 12, words.length), elst = one(kidsOf(edts), 'elst');
      let lead = 0;
      if (elst) for (let i = u32(b, elst.at + 4), long = b[elst.at], o = elst.at + 8; i > 0; i--, o += long ? 20 : 12) { const m = o + (long ? 8 : 4); if (!(b[m] & 128)) { lead = long ? u32(b, m) * 4294967296 + u32(b, m + 4) : u32(b, m); break; } }
      if (asc && scale) out.m4a.aac = { asc: asc, rate: rate || scale, ch: ch, secs: out.secs, lead: lead / scale, from: head.length + plain.length + 8, n: packets, size: i => each || u32(b, stsz.at + 12 + i * 4) };
    }
    return out;
  }
  async function packetsDecoded(m4a, wanted) {
    const a = m4a.aac, D = window.AudioDecoder, OAC = window.OfflineAudioContext;
    if (!a || !D || !OAC || a.secs * a.rate * a.ch * 4 > 250e6) return null;
    let dec = null, buf = null, bad = null, seen = 0, lead = 0;
    try {
      const kind = a.asc[0] >> 3, how = { codec: 'mp4a.40.' + (kind === 31 ? 32 + ((a.asc[0] & 7) << 3 | a.asc[1] >> 5) : kind), sampleRate: a.rate, numberOfChannels: a.ch, description: a.asc };
      if (!(await D.isConfigSupported(how)).supported) return null;
      const bytes = new Uint8Array(await m4a.slice(a.from).arrayBuffer());
      dec = new D({ error: e => { bad = e; }, output: x => {
        try {
          const n = x.numberOfFrames, hz = x.sampleRate;
          if (!buf) { lead = Math.round(a.lead * hz); buf = new AudioBuffer({ numberOfChannels: x.numberOfChannels, length: Math.max(1, Math.round(a.secs * hz) - lead), sampleRate: hz }); }
          const skip = Math.min(n, Math.max(0, lead - seen)), to = seen + skip - lead, some = Math.min(n - skip, buf.length - to);
          for (let c = 0; c < buf.numberOfChannels && some > 0; c++) x.copyTo(buf.getChannelData(c).subarray(to, to + some), { planeIndex: c, frameOffset: skip, frameCount: some, format: 'f32-planar' });
          seen += n;
        } catch (e) { bad = e; }
        x.close();
      } });
      dec.configure(how);
      for (let i = 0, at = 0; i < a.n; i++) { const l = a.size(i); dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(i * 1024e6 / a.rate), data: bytes.subarray(at, at + l) })); at += l; }
      await dec.flush();
      if (bad || !buf || seen <= lead) return null;
      if (buf.sampleRate === wanted) return buf;
      const out = new OAC(buf.numberOfChannels, Math.ceil(buf.duration * wanted), wanted), src = out.createBufferSource();
      src.buffer = buf; src.connect(out.destination); src.start();
      return await out.startRendering();
    } catch (e) { return null; } finally { if (dec && dec.state !== 'closed') dec.close(); }
  }
  FM.soundTooBig = async function (file, rate) {
    if (!file || !(file.size > WAVE_MAX_BYTES)) return false;
    const alone = await FM.soundAlone(file);
    return !alone || alone.size > WAVE_MAX_BYTES || alone.secs * (rate || 48000) * 8 > 500e6;
  };
  const WAVE_MAX_BYTES = 300 * 1024 * 1024;
  FM.media.WAVE_MAX_BYTES = WAVE_MAX_BYTES;
  const WAVE_RATE = 8000;
  const PROBE_RATE = 8000;
  FM.hasAudioTrack = function (layer) {
    if (!layer || layer.type !== 'video') return false;
    const rec = store[layer.id];
    if (!rec) return null;
    if (typeof rec.hasAudioTrack === 'boolean') return rec.hasAudioTrack;
    if (rec.audioBuffer) return true;
    if (rec._mixAudio && rec._mixAudio.buf) return true;
    if (rec.audioBuffer === null) return false;
    if (Array.isArray(rec.waveform) && rec.waveform.length) return true;
    return null;
  };
  FM.probeAudioTrack = async function (layer) {
    const known = FM.hasAudioTrack(layer);
    const rec = layer ? store[layer.id] : null;
    if (known !== null) {
      if (rec && typeof rec.hasAudioTrack !== 'boolean') rec.hasAudioTrack = known;
      return known;
    }
    if (!rec || !rec.file) return null;
    if (rec._audioProbe) return rec._audioProbe;
    rec._audioProbe = (async () => {
      const listed = FM.soundTrackInFile ? await FM.soundTrackInFile(rec.file) : null;
      if (listed === true || listed === false) { rec.hasAudioTrack = listed; return listed; }
      if (await FM.soundTooBig(rec.file, PROBE_RATE)) return null;
      const ab = await FM.decodeAudio(rec.file, { rate: PROBE_RATE });
      rec.hasAudioTrack = !!(ab && ab.length && ab.numberOfChannels);
      return rec.hasAudioTrack;
    })();
    return rec._audioProbe;
  };
  const WAVE_PEAKS_PER_SEC = 25;
  const WAVE_MIN_PEAKS = 600;
  const WAVE_MAX_PEAKS = 8192;
  FM.getWaveform = async function (rec) {
    if (rec.waveform) return rec.waveform;
    if (rec._wfPending) return null;
    rec._wfPending = true;
    try {
      if (rec.file && await FM.soundTooBig(rec.file, WAVE_RATE)) { rec.waveform = []; rec._wfPending = false; return rec.waveform; }
      const ab = rec.audioBuffer !== undefined && rec.audioBuffer !== null
        ? rec.audioBuffer
        : await FM.decodeAudio(rec.file, { rate: WAVE_RATE });
      if (!ab) { rec.waveform = []; rec._wfPending = false; return rec.waveform; }
      const chans = [];
      for (let c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
      const ch = chans[0];
      const len = ch.length;
      const dur = ab.duration || (len / (ab.sampleRate || WAVE_RATE));
      const N = Math.max(1, Math.min(len || 1, Math.max(WAVE_MIN_PEAKS,
        Math.min(WAVE_MAX_PEAKS, Math.round(dur * WAVE_PEAKS_PER_SEC)))));
      const peaks = new Array(N);
      for (let i = 0; i < N; i++) {
        const s = Math.floor(i * len / N);
        const e = (i === N - 1) ? len : Math.max(s + 1, Math.floor((i + 1) * len / N));
        let max = 0;
        for (let c = 0; c < chans.length; c++) {
          const d = chans[c];
          for (let j = s; j < e; j++) { const v = d[j] < 0 ? -d[j] : d[j]; if (v > max) max = v; }
        }
        peaks[i] = max;
      }
      rec.waveform = peaks;
      rec.waveformV = (rec.waveformV || 0) + 1;
    } catch (e) { rec.waveform = []; rec.waveformV = (rec.waveformV || 0) + 1; }
    rec._wfPending = false;
    return rec.waveform;
  };
})(window.FM);
