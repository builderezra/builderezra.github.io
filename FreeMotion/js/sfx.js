window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const SR = 44100;
  const BED_LENGTHS = [2.5, 10, 30, 60], BED_EDGE = 0.3, LOOP_XFADE = 0.5;
  const PREVIEW_MAX = 8;

  const SFX = [];
  const packSemis = st => Math.pow(2, st / 12);
  const CH_PITCH = { min: -12, max: 12, step: 1, def: 0, unit: 'st', say: v => (v > 0 ? '+' : '') + v + ' st' };
  const CH_REVERSE = { values: [false, true], def: false, say: () => 'reversed' };
  function cleanPicks(ch, opts) {
    if (!ch || !opts || typeof opts !== 'object') return null;
    const o = {};
    Object.keys(ch).forEach(k => {
      const c = ch[k], v = opts[k];
      if (c.values) { if (c.values.indexOf(v) >= 0 && v !== c.def) o[k] = v; return; }
      if (typeof v !== 'number' || !isFinite(v)) return;
      const q = Math.round(Math.round(Math.max(c.min, Math.min(c.max, v)) / c.step) * c.step * 1000) / 1000;
      if (q !== c.def) o[k] = q;
    });
    return Object.keys(o).length ? o : null;
  }
  const sayPicks = (ch, o) => Object.keys(ch).filter(k => k in o).map(k => ch[k].say(o[k])).join(', ');
  const SFX_CAT_ICON = {
    Whooshes: '<path d="M3 8h9M3 12h13M3 16h9"/><path d="M15 6.5l5.5 5.5-5.5 5.5"/>',
    Hits: '<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.8 2.8M15.2 15.2 18 18M18 6l-2.8 2.8M8.8 15.2 6 18"/>',
    Explosions: '<path d="M8.6 12.6a3.9 3.9 0 0 1-.7-7.3 4.4 4.4 0 0 1 8.2 0 3.9 3.9 0 0 1-.7 7.3z"/><path d="M10.4 12.6c.3 2.7-.3 4.7-2 6.9M13.6 12.6c-.3 2.7.3 4.7 2 6.9M4.5 19.5h15"/>',
    Bass: '<rect x="5.5" y="3" width="13" height="18" rx="2.4"/><circle cx="12" cy="14.2" r="3.7"/><circle cx="12" cy="7" r="1.3"/>',
    Risers: '<path d="M5 19.5v-3M10 19.5v-7M15 19.5v-10.5M20 19.5v-15"/>',
    Glitch: '<path d="M8 11.2V4.5h12v6.7zM4 19.5v-5.1h12v5.1z"/><path d="M3 11.2h2.4M18.6 14.4H21"/>',
    Clicks: '<rect x="3.5" y="6.5" width="17" height="11" rx="5.5"/><circle cx="15" cy="12" r="2.6"/>',
    Drums: '<ellipse cx="12" cy="11" rx="7.5" ry="2.6"/><path d="M4.5 11v6c0 1.44 3.36 2.6 7.5 2.6s7.5-1.16 7.5-2.6v-6M10.2 9.4 6.4 3.4M13.8 9.4l3.8-6"/>',
    'Real life': '<path d="M5 19c0-8 5-14 15-15 0 10-5 15-12 15-1.2 0-2.2-.2-3-.6"/><path d="M5 19c2.5-4.5 5.5-7.5 9.5-10"/>',
    Stings: '<path d="M9 17.6V5.4l11-2.2v12.2"/><circle cx="6.4" cy="17.6" r="2.6"/><circle cx="17.4" cy="15.4" r="2.6"/>',
    Game: '<rect x="3.2" y="7.6" width="17.6" height="9.6" rx="4.8"/><path d="M8 10.4v4.4M5.8 12.6h4.4"/><circle cx="15.4" cy="11.4" r=".9"/><circle cx="17.6" cy="13.8" r=".9"/>',
    Fun: '<circle cx="12" cy="4.6" r="2"/><path d="M7.5 9.2h9l-9 3h9l-9 3h9l-9 3h9M8 20.6h8"/>',
  };
  function catIcon(cat) {
    const p = Object.prototype.hasOwnProperty.call(SFX_CAT_ICON, cat) ? SFX_CAT_ICON[cat] : null;
    return p ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>' : null;
  }
  function offlineCtx(secs, channels) {
    const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC) return null;
    return new AC(channels || 1, Math.max(1, Math.ceil(secs * SR)), SR);
  }
  function channelsOf(buf) { const a = []; for (let c = 0; c < (buf.numberOfChannels || 1); c++) a.push(buf.getChannelData(c)); return a; }
  const TARGET_PEAK = 0.89;

  function normalise(buf, level) {
    const chans = channelsOf(buf);
    let peak = 0;
    chans.forEach(d => { for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; } });
    if (peak < 1e-5) return buf;
    const k = (TARGET_PEAK * (level == null ? 1 : level)) / peak;
    chans.forEach(d => { for (let i = 0; i < d.length; i++) d[i] *= k; });
    return buf;
  }
  const TICK_ZONE = 0.1, TICK_TO_SOUND = 0.1;
  const FILES_MAX = 6, _files = new Map();
  function soundUrl(t) { return 'sounds/' + t.f + '.m4a?v=' + t.v; }
  const SLOW_MS = 30000;
  function fetchSound(t, how) {
    const ctl = new AbortController(), late = setTimeout(() => ctl.abort(), (FM.sfx && FM.sfx._slowMs) || SLOW_MS);
    const gone = new Promise((done, no) => { ctl.signal.addEventListener('abort', () => no(new Error('no answer'))); });
    const what = 'sounds/' + t.f + '.m4a', here = fetch(soundUrl(t), Object.assign({ signal: ctl.signal }, how))
      .then(r => { if (!r.ok) throw Object.assign(new Error(what + ' answers ' + r.status), { said: true }); return r.arrayBuffer(); });
    return Promise.race([here, gone]).catch(e => { throw e && e.said ? e : Object.assign(new Error(what + ' cannot be fetched: ' + (e && e.message)), { away: true }); }).finally(() => clearTimeout(late));
  }
  async function rightBytes(t, bytes) {
    if (!/^[0-9a-f]{10}$/.test(t.v) || !(window.crypto && crypto.subtle)) return bytes;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes), 0, 5);
    if (Array.from(h, b => b.toString(16).padStart(2, '0')).join('') !== t.v) throw Object.assign(new Error('sounds/' + t.f + '.m4a is not the file this version asks for'), { wrong: true });
    return bytes;
  }
  async function askAnew(t) {
    try { if (window.caches) for (const k of await window.caches.keys()) await (await window.caches.open(k)).delete(soundUrl(t)); } catch (e) {}
    return rightBytes(t, await fetchSound(t, { cache: 'reload' }));
  }
  function soundFile(t) {
    let p = _files.get(t.f);
    if (p) { _files.delete(t.f); _files.set(t.f, p); return p; }
    p = fetchSound(t).then(bytes => rightBytes(t, bytes)).catch(e => (e && e.wrong ? askAnew(t) : Promise.reject(e)))
      .then(bytes => new Promise((done, no) => { const c = offlineCtx(0.01, 2); if (!c) { no(new Error('no OfflineAudioContext')); return; } const q = c.decodeAudioData(bytes, done, no); if (q && q.then) q.then(done, no); }))
      .then(buf => cutToSound(buf, t));
    _files.set(t.f, p);
    p.catch(() => { if (_files.get(t.f) === p) _files.delete(t.f); _warmed.delete(t.f); });
    while (_files.size > FILES_MAX) _files.delete(_files.keys().next().value);
    return p;
  }
  function cutToSound(buf, t) {
    const src = channelsOf(buf), sr = buf.sampleRate, n = Math.round(t.s * sr), zone = Math.min(buf.length, Math.round(TICK_ZONE * sr)), out = offlineCtx(0.01, 2).createBuffer(2, n, sr);
    let at = -1, top = 0.2;
    for (let i = 0; i < zone; i++) { const a = Math.abs(src[0][i]); if (a > top) { top = a; at = i; } }
    const from = at < 0 ? 0 : at + Math.round(TICK_TO_SOUND * sr);
    for (let c = 0; c < 2; c++) out.getChannelData(c).set((src[c] || src[0]).subarray(from, from + n));
    return out;
  }
  function heldFor(buf, secs, ready) {
    const N = Math.round(secs * buf.sampleRate), X = ready && N % buf.length ? Math.round(LOOP_XFADE * buf.sampleRate) : 0, E = ready ? 0 : Math.min(N >> 1, Math.round(BED_EDGE * buf.sampleRate)), out = offlineCtx(0.01, 2).createBuffer(2, N, buf.sampleRate);
    channelsOf(buf).forEach((s, c) => {
      const d = out.getChannelData(c), n = s.length;
      for (let i = 0; i < N; i++) d[i] = s[i % n];
      for (let i = 0; i < X; i++) { const w = (i / X) * Math.PI / 2; d[i] = d[i] * Math.sin(w) + s[(N + i) % n] * Math.cos(w); }
      for (let i = 0; i < E; i++) { d[i] *= i / E; d[N - 1 - i] *= i / E; }
    });
    return out;
  }
  function fileBuffer(def) {
    const o = def.options || {}, t = o.length && !def.loops ? def.lengths.find(x => x.s === o.length) : def.takes[(o.variation || 1) - 1];
    return soundFile(t).then(src => {
      let b;
      if (def.loops) b = heldFor(src, o.length || t.s, !!o.loop);
      else { b = offlineCtx(0.01, 2).createBuffer(2, src.length, src.sampleRate); for (let c = 0; c < 2; c++) b.getChannelData(c).set(src.getChannelData(c)); }
      const L = b.getChannelData(0), R = b.getChannelData(1), over = def.moves && (o.direction === 'rl') !== !!o.reverse;
      if (o.direction === 'centre') for (let i = 0; i < L.length; i++) L[i] = R[i] = (L[i] + R[i]) / 2;
      else if (over) for (let i = 0; i < L.length; i++) { const l = L[i]; L[i] = R[i]; R[i] = l; }
      normalise(b, def.level);
      return o.pitch || o.reverse ? bent(b, o, def.level) : b;
    });
  }
  async function bent(b, o, level) {
    if (o.pitch) {
      const rate = packSemis(o.pitch), ctx = offlineCtx(b.duration / rate, b.numberOfChannels), src = ctx.createBufferSource();
      src.buffer = b; src.loop = !!o.loop; src.playbackRate.value = rate; src.connect(ctx.destination); src.start(0);
      b = normalise(await ctx.startRendering(), level);
    }
    if (o.reverse) channelsOf(b).forEach(d => d.reverse());
    return b;
  }
  function fileChoices(def) {
    if (!def || !def.takes || def.variantOf) return null;
    const c = { pitch: CH_PITCH }, secs = v => v + ' s';
    if (def.takes.length > 1 && !def.lengths) c.variation = { min: 1, max: def.takes.length, step: 1, def: 1, say: v => 'variation ' + v };
    if (def.loops) { c.length = { values: [null].concat(BED_LENGTHS.filter(s => s >= def.dur * 1.5)), def: null, say: secs, label: v => secs(v == null ? def.dur : v) }; c.loop = { values: [false, true], def: false, say: () => 'loop-ready' }; }
    else if (def.lengths) { const tenth = v => secs(Math.round(v * 10) / 10); c.length = { values: def.lengths.map(t => t.s), def: def.takes[0].s, say: tenth, label: tenth }; }
    if (def.moves) c.direction = { values: ['lr', 'centre', 'rl'], def: 'lr', say: v => (v === 'centre' ? 'centred' : 'right to left'), label: v => (v === 'lr' ? 'L → R' : v === 'rl' ? 'R → L' : 'Centre') };
    c.reverse = CH_REVERSE;
    return c;
  }
  function picked(def, opts) {
    const ch = fileChoices(def), o = cleanPicks(ch, opts);
    if (!o) return def;
    const secs = o.length || def.takes[(o.variation || 1) - 1].s, dur = Math.round(secs / packSemis(o.pitch || 0) * 1000) / 1000;
    const said = o.length && o.pitch ? Object.assign({}, o, { length: Math.round(dur * 10) / 10 }) : o;
    return Object.assign({}, def, { id: def.id + '|' + JSON.stringify(o), name: def.name + ' (' + sayPicks(ch, said) + ')', variantOf: def.id, options: o, dur: dur });
  }
  function soundRow(e) {
    return { id: e.id, name: e.name, cat: e.cat, tags: e.tags, level: e.level, takes: e.takes, lengths: e.lengths, loops: !!e.loops, moves: !!e.moves, hearAll: !e.loops, dur: e.takes[0].s, bars: Array.from(e.takes[0].b, x => parseInt(x, 16) / 15) };
  }
  function takeSounds(list) { SFX.splice(0, SFX.length, ...(list || []).map(soundRow)); }
  takeSounds(FM.soundList);
  const _warmed = new Set(); let _warm = null;
  function warm(def) {
    const t = def.takes[0];
    if (_warmed.has(t.f) || navigator.onLine === false) return;
    _warmed.add(t.f);
    if (_warm) _warm.push(t); else warmAll(_warm = [t]);
  }
  async function warmAll(mine) {
    while (mine.length) {
      const t = mine.shift(); if (_files.has(t.f)) continue;
      try { await rightBytes(t, await fetchSound(t, { priority: 'low' })); } catch (e) { _warmed.delete(t.f); }
    }
    if (_warm === mine) _warm = null;
  }
  function warmStop() { if (_warm) _warm.splice(0).forEach(t => _warmed.delete(t.f)); _warm = null; }
  const awaySays = def => def.name + ' needs a connection the first time';
  function encodeWav(buf) {
    const n = buf.length;
    const nch = Math.max(1, buf.numberOfChannels || 1);
    const chans = [];
    for (let c = 0; c < nch; c++) chans.push(buf.getChannelData(c));
    const blockAlign = nch * 2;
    const bytes = 44 + n * blockAlign;
    const dv = new DataView(new ArrayBuffer(bytes));
    const str = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); str(8, 'WAVE');
    str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, nch, true);
    dv.setUint32(24, buf.sampleRate, true); dv.setUint32(28, buf.sampleRate * blockAlign, true);
    dv.setUint16(32, blockAlign, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, n * blockAlign, true);
    let off = 44;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < nch; c++) {
        const v = Math.max(-1, Math.min(1, chans[c][i]));
        dv.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
        off += 2;
      }
    }
    return new Blob([dv.buffer], { type: 'audio/wav' });
  }

  function byId(id) { return SFX.find(s => s.id === id) || null; }
  let liveCtx = null, _heeded = null;
  const _rendered = new Map();
  const RENDER_CACHE_MAX = 8;
  const LONG_KEEP = 2, LONG_BYTES = 24e6;
  const _longKeys = new Map();
  const _coming = new Map();
  function rendered(def) {
    const key = def.id;
    let p = _rendered.get(key);
    if (p) { _rendered.delete(key); _rendered.set(key, p); return p; }
    p = fileBuffer(def);
    _rendered.set(key, p);
    p.catch(() => { if (_rendered.get(key) === p) _rendered.delete(key); });
    const came = () => { if (_coming.get(key) === p) _coming.delete(key); };
    _coming.set(key, p); p.then(came, came);
    while (_rendered.size > RENDER_CACHE_MAX) _rendered.delete(_rendered.keys().next().value);
    if (def.dur > 10) _longKeys.set(key, def.dur * SR * 8);
    const longs = [..._rendered.keys()].filter(k => _longKeys.has(k)), heavy = () => longs.reduce((n, k) => n + _longKeys.get(k), 0) > LONG_BYTES;
    while (longs.length > LONG_KEEP || (longs.length > 1 && heavy())) _rendered.delete(longs.shift());
    return p;
  }
  function letGoLong() { [_longKeys, _coming].forEach(m => { m.forEach((n, k) => _rendered.delete(k)); m.clear(); }); _files.clear(); }
  let _cur = null;
  const PLAY_GLYPH = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const STOP_GLYPH = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>';
  function paintRow(row, on, def) {
    row.classList.toggle('playing', !!on);
    const play = row.querySelector('.sfx-play');
    if (play) {
      const say = (on ? 'Stop ' : 'Hear ') + def.name;
      play.title = say; play.setAttribute('aria-label', say);
      const g = on ? 'stop' : 'play';
      if (play.dataset.glyph !== g) { play.dataset.glyph = g; play.innerHTML = on ? STOP_GLYPH : PLAY_GLYPH; }
    }
  }
  function markRow(def, on) {
    document.querySelectorAll('.sfx-row .sfx-star[data-sfxid]').forEach(star => {
      const row = star.dataset.sfxid === (def.variantOf || def.id) && star.closest('.sfx-row');
      if (row) paintRow(row, on, def);
    });
  }
  function preview(def) {
    stopPreview();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { if (FM.toast) FM.toast('This browser cannot play sound effects'); return Promise.resolve(false); }
    try {
      liveCtx = FM.audioCtx ? FM.audioCtx() : (liveCtx && liveCtx.state !== 'closed' ? liveCtx : new AC());
    } catch (e) {
      if (FM.reportError) FM.reportError('starting audio for a sound effect', e);
      if (FM.toast) FM.toast('Could not start audio. The details are in Settings \u2192 Last error \u2192 Copy', 6000);
      return Promise.resolve(false);
    }
    const me = { def: def, src: null };
    _cur = me;
    markRow(def, true);
    const ctx = liveCtx;
    if (ctx !== _heeded && ctx.addEventListener) { _heeded = ctx; ctx.addEventListener('statechange', () => { if (ctx.state !== 'running' && _cur && _cur.src) stopPreview(); }); }
    const fail = (e) => {
      if (_cur !== me) return false;
      _cur = null; markRow(def, false);
      if (e && e.away) { if (FM.toast) FM.toast(awaySays(def)); return false; }
      if (FM.reportError) FM.reportError('playing the sound effect ' + def.name, e);
      if (FM.toast) FM.toast('Could not play ' + def.name + '. The details are in Settings \u2192 Last error \u2192 Copy', 6000);
      return false;
    };
    const go = (buf) => {
      if (_cur !== me) return false;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => { if (_cur === me) { _cur = null; markRow(def, false); } try { src.disconnect(); } catch (e) {} };
        if (buf.duration > PREVIEW_MAX && !def.hearAll) src.start(ctx.currentTime + 0.01, 0, PREVIEW_MAX); else src.start(ctx.currentTime + 0.01);
        me.src = src;
        return true;
      } catch (e) { return fail(e); }
    };
    return rendered(def).then(buf => {
      if (_cur !== me) return false;
      const asleep = () => { if (_cur === me) stopPreview(); return false; };
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') return new Promise(done => { ctx.resume().then(done, done); setTimeout(done, (FM.sfx && FM.sfx._wakeMs) || 2000); }).then(() => (ctx.state === 'running' ? go(buf) : asleep()));
      return go(buf);
    }, fail);
  }
  function stopPreview() {
    const me = _cur;
    if (!me) return;
    _cur = null;
    if (me.src) { try { me.src.stop(); } catch (e) {} try { me.src.disconnect(); } catch (e) {} }
    markRow(me.def, false);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopPreview(); });
  window.addEventListener('pagehide', stopPreview);
  function previewing() { return _cur ? _cur.def.id : null; }
  const _landed = new Map(); let _asks = 0;
  const _adding = new Set(); let _addTold = null;
  function addingKey(def) { return (def.variantOf || def.id) + '|' + (FM.startedIn ? FM.startedIn() : ''); }
  function isAdding(def) { return _adding.has(addingKey(def)); }
  async function addFrom(def, s, sheet) {
    const key = addingKey(def), from = FM.startedIn ? FM.startedIn() : null, here = () => !FM.stillIn || FM.stillIn(from), told = () => { if (_addTold) _addTold(def); };
    if (_adding.has(key)) return;
    _adding.add(key); told();
    let ok = false;
    try { ok = await add(s); }
    catch (e) {
      if (!(e && e.away) && FM.reportError) FM.reportError('adding the sound effect ' + s.name, e);
      if (here() && FM.toast) { if (e && e.away) FM.toast(awaySays(def)); else FM.toast('Could not add ' + def.name + '. The details are in Settings \u2192 Last error \u2192 Copy', 6000); }
    }
    finally { _adding.delete(key); }
    if (ok && sheet.isConnected) close(); else told();
  }
  async function add(def) {
    const pickedIn = FM.startedIn ? FM.startedIn() : null, left = () => !!FM.stillIn && !FM.stillIn(pickedIn), at = ++_asks, since = () => (_landed.get(addingKey(def)) || 0) > at;
    const lost = rec => { if (rec && FM.letGoMedia) FM.letGoMedia(rec); if (!isAdding(def) && !since() && FM.toast) FM.toast('Not added. You switched projects while “' + def.name + '” was opening', 5000); return false; };
    FM._importing = (FM._importing || 0) + 1;
    try {
    const buf = await rendered(def);
    if (left()) return lost();
    const blob = encodeWav(buf);
    const name = def.name + '.wav';
    let file;
    try { file = new File([blob], name, { type: 'audio/wav' }); }
    catch (e) { file = blob; file.name = name; }
    const rec = await FM.loadVideoFile(file);
    if (left()) return lost(rec);
    FM.addMediaLayer(rec); _landed.set(addingKey(def), ++_asks);
    if (FM.toast) FM.toast('Added ' + def.name);
    return true;
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  }
  const OPT_LABELS = { pitch: 'Pitch', variation: 'Variation', length: 'Length', direction: 'Direction', reverse: 'Reverse', loop: 'Loop-ready' };
  function drawerFor(def) {
    const ch = fileChoices(def);
    return ch ? Object.keys(ch).map(k => ({ key: k, label: OPT_LABELS[k], c: ch[k] })) : [];
  }
  function searchSounds(text) {
    return FM.searchRank(SFX, text, s => ({ name: s.name, also: s.tags, cat: s.cat })).map(f => f.item);
  }
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function close() { stopPreview(); msxShut(); _addTold = null; letGoLong(); document.querySelectorAll('.sfx-scrim').forEach(n => { if (n._sfxUnwatch) n._sfxUnwatch(); n.remove(); }); }
  const FAV_KEY = 'fm.sfx.fav';
  function readFavs() {
    try {
      const a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(a) ? a.filter(id => !!byId(id)) : [];
    } catch (e) { return []; }
  }
  function writeFavs(a) { try { localStorage.setItem(FAV_KEY, JSON.stringify(a)); } catch (e) {} }
  function readStoredFavs() {
    try {
      const a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(a) ? a.filter(id => typeof id === 'string') : [];
    } catch (e) { return []; }
  }
  function isFav(id) { return readFavs().indexOf(id) >= 0; }
  function toggleFav(id) {
    if (!byId(id)) return false;
    const a = readStoredFavs(), i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.push(id);
    writeFavs(a);
    return i < 0;
  }

  function open() {
    close();
    if (FM._fullLook && FM._fullLook()) { openPads(); return; }
    const scrim = el('div', 'sfx-scrim');
    const card = el('div', 'sfx-card');
    FM.glintRing(card, 'sfx-glint');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Sound effects');
    const head = el('div', 'sfx-head');
    head.appendChild(el('div', 'sfx-title', 'Sound effects'));
    card.appendChild(head);
    const search = el('input', 'sfx-q');
    search.type = 'search'; search.placeholder = 'Search sounds'; search.setAttribute('aria-label', 'Search sounds'); search.autocomplete = 'off'; search.enterKeyHint = 'search';
    search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search.blur(); } });
    card.appendChild(search);
    const chips = el('div', 'sfx-chips');
    card.appendChild(chips);
    let query = '', openKey = null;
    const picks = new Map();
    const body = el('div', 'sfx-list');
    const soundOf = def => picked(def, picks.get(def.id));
    const secsOf = def => soundOf(def).dur.toFixed(2).replace(/0$/, '') + 's';
    const rowsOf = id => [...body.querySelectorAll('.sfx-star')].filter(n => n.dataset.sfxid === id).map(n => n.closest('.sfx-row'));
    const paintAdd = (b, def) => { b.disabled = isAdding(def); b.textContent = b.disabled ? '…' : 'Add'; };
    _addTold = def => rowsOf(def.id).forEach(r => paintAdd(r.querySelector('.sfx-add'), def));
    function setPick(def, key, v, c, drawer) {
      const p = Object.assign({}, picks.get(def.id));
      if (v === c.def) delete p[key]; else p[key] = v;
      if (Object.keys(p).length) picks.set(def.id, p); else picks.delete(def.id);
      if (_cur && (_cur.def.variantOf || _cur.def.id) === def.id) stopPreview();
      rowsOf(def.id).forEach(r => {
        r.querySelector('.sfx-dur').textContent = secsOf(def);
        r.querySelector('.sfx-more').classList.toggle('changed', picks.has(def.id));
        paintRow(r, false, soundOf(def));
      });
      if (drawer) drawer.querySelector('.sfx-reset').hidden = !picks.has(def.id);
    }
    function drawerOf(def) {
      const box = el('div', 'sfx-drawer'), cur = picks.get(def.id) || {};
      drawerFor(def).forEach(r => {
        const c = r.c, line = el('div', 'sfx-opt'), now = r.key in cur ? cur[r.key] : c.def;
        line.appendChild(el('span', 'sfx-opt-label', r.label));
        if (c.values) {
          const seg = el('div', 'fx-seg');
          c.values.forEach(v => {
            const text = c.label ? c.label(v) : typeof v === 'boolean' ? (v ? 'On' : 'Off') : String(c.say ? c.say(v) : v);
            const b = el('button', 'fx-seg-btn' + (v === now ? ' on' : ''), text.charAt(0).toUpperCase() + text.slice(1));
            b.type = 'button';
            b.addEventListener('click', () => {
              seg.querySelectorAll('.fx-seg-btn').forEach(n => n.classList.toggle('on', n === b));
              setPick(def, r.key, v, c, box);
            });
            seg.appendChild(b);
          });
          line.appendChild(seg);
          if (FM.evenSeg) FM.evenSeg(seg);
        } else {
          const say = v => (c.unit && v > 0 ? '+' : '') + v + (c.unit ? ' ' + c.unit : '');
          const range = el('input', 'sfx-range'), val = el('span', 'sfx-opt-val', say(now));
          range.type = 'range'; range.min = c.min; range.max = c.max; range.step = c.step; range.value = now;
          range.setAttribute('aria-label', r.label);
          range.addEventListener('input', () => {
            const v = parseFloat(range.value);
            val.textContent = say(v);
            setPick(def, r.key, v, c, box);
          });
          let before = null;
          range.addEventListener('pointerdown', e => { before = e.pointerType === 'touch' ? range.value : null; });
          range.addEventListener('pointercancel', () => {
            if (before === null) return;
            const was = before; before = null;
            if (range.value !== was) { range.value = was; range.dispatchEvent(new Event('input')); }
          });
          line.append(range, val);
        }
        box.appendChild(line);
      });
      const reset = el('button', 'sfx-reset', 'Reset');
      reset.type = 'button'; reset.hidden = !picks.has(def.id);
      reset.addEventListener('click', () => {
        if (_cur && (_cur.def.variantOf || _cur.def.id) === def.id) stopPreview();
        picks.delete(def.id);
        const top = body.scrollTop; fillList(); body.scrollTop = top;
      });
      box.appendChild(reset);
      return box;
    }
    function put(def, section) {
      const key = section + ':' + def.id, row = rowFor(def, key);
      body.appendChild(row);
      if (openKey === key) body.appendChild(drawerOf(def));
    }
    function rowFor(def, key) {
      const row = el('div', 'sfx-row');
      row.dataset.key = key;
      const play = el('button', 'sfx-play'), hearName = 'Hear ' + soundOf(def).name;
      play.type = 'button';
      play.title = hearName;
      play.setAttribute('aria-label', hearName);
      play.innerHTML = PLAY_GLYPH; play.dataset.glyph = 'play';
      const name = el('button', 'sfx-name', def.name);
      name.type = 'button';
      const secs = el('span', 'sfx-dur', secsOf(def));
      const hear = () => {
        if (_cur && (_cur.def.variantOf || _cur.def.id) === def.id) { stopPreview(); return; }
        preview(soundOf(def));
      };
      play.addEventListener('click', hear);
      name.addEventListener('click', hear);
      const star = el('button', 'sfx-star' + (isFav(def.id) ? ' on' : ''), '★');
      star.type = 'button';
      star.dataset.sfxid = def.id;
      star.title = isFav(def.id) ? 'Remove from favourites' : 'Favourite: starred sounds sit at the top';
      star.setAttribute('aria-pressed', isFav(def.id) ? 'true' : 'false');
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFav(def.id);
        const top = body.scrollTop;
        fillList();
        body.scrollTop = top;
      });
      const addBtn = el('button', 'btn sfx-add');
      addBtn.type = 'button';
      paintAdd(addBtn, def);
      addBtn.addEventListener('click', () => addFrom(def, soundOf(def), scrim));
      const more = el('button', 'sfx-more' + (openKey === key ? ' on' : '') + (picks.has(def.id) ? ' changed' : ''), '⋯');
      more.type = 'button';
      more.title = 'Options for ' + def.name;
      more.setAttribute('aria-label', 'Options for ' + def.name);
      more.setAttribute('aria-expanded', openKey === key ? 'true' : 'false');
      more.addEventListener('click', () => {
        const y = row.getBoundingClientRect().top, top = body.scrollTop;
        openKey = openKey === key ? null : key;
        fillList();
        body.scrollTop = top;
        const now = [...body.querySelectorAll('.sfx-row')].find(n => n.dataset.key === key);
        if (!now) return;
        body.scrollTop += now.getBoundingClientRect().top - y;
        if (openKey === key) {
          const box = body.getBoundingClientRect(), over = now.nextElementSibling.getBoundingClientRect().bottom - box.bottom + 6;
          if (over > 0) body.scrollTop += Math.min(over, now.getBoundingClientRect().top - box.top);
        }
      });
      row.append(play, name, secs, star, more, addBtn);
      if (_cur && (_cur.def.variantOf || _cur.def.id) === def.id) paintRow(row, true, _cur.def);
      return row;
    }
    function fillChips() {
      const left = chips.scrollLeft;
      chips.innerHTML = '';
      chips.hidden = !!query;
      const heads = [...(readFavs().length ? ['★ Favourites'] : []), ...categoriesOf()];
      heads.forEach(cat => {
        const c = el('button', 'sfx-chip', cat), icon = catIcon(cat);
        c.type = 'button';
        if (icon) c.insertAdjacentHTML('afterbegin', icon);
        c.addEventListener('click', () => {
          const h = [...body.querySelectorAll('.sfx-cat')].find(n => n.textContent === cat);
          if (h) body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top;
        });
        chips.appendChild(c);
      });
      chips.scrollLeft = left;
    }
    function fillList() {
      body.innerHTML = '';
      fillChips();
      if (query) {
        const hits = searchSounds(query);
        if (!hits.length) body.appendChild(el('div', 'sfx-empty', 'No sound matches “' + query + '”.'));
        else {
          body.appendChild(el('div', 'sfx-cat', hits.length + (hits.length === 1 ? ' sound' : ' sounds')));
          hits.forEach(def => put(def, 'found'));
        }
        return;
      }
      const favs = readFavs().map(byId).filter(Boolean);
      if (favs.length) {
        body.appendChild(el('div', 'sfx-cat', '★ Favourites'));
        favs.forEach(def => put(def, 'fav'));
      }
      categoriesOf().forEach(cat => {
        body.appendChild(el('div', 'sfx-cat', cat));
        SFX.filter(s => s.cat === cat).forEach(def => put(def, cat));
      });
    }
    search.addEventListener('input', () => { query = search.value.trim(); fillList(); body.scrollTop = 0; });
    fillList();
    card.appendChild(body);

    const actions = el('div', 'sfx-actions');
    const done = el('button', 'btn sfx-done', 'Close');
    done.addEventListener('click', close);
    actions.appendChild(done);
    card.appendChild(actions);

    scrim.appendChild(card);
    document.body.appendChild(scrim);
    let pressed = false;
    scrim.addEventListener('pointerdown', e => { pressed = e.target === scrim; });
    scrim.addEventListener('click', e => { const mine = pressed && e.target === scrim; pressed = false; if (mine) close(); });
    const onKey = e => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      const t = e.target;
      if (t && t.tagName === 'INPUT' && t.type !== 'range' && scrim.contains(t) && t.value) { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); return; }
      close();
    };
    document.addEventListener('keydown', onKey, true);
    const fit = () => {
      const m = FM.screen.metrics(), up = m.fixedBottom > 40 && m.scale < 1.01;
      scrim.style.alignItems = up ? 'flex-start' : '';
      scrim.style.paddingTop = up ? (18 + m.fixedTop) + 'px' : '';
      card.style.height = up ? Math.max(180, m.bottom - m.top - 36) + 'px' : '';
    };
    const unwatch = FM.screen && FM.screen.watch ? FM.screen.watch(fit) : null; if (unwatch) fit();
    scrim._sfxUnwatch = () => { document.removeEventListener('keydown', onKey, true); if (unwatch) unwatch(); };
  }
  const MSX_N = 16;
  const MSX_ICO = {
    glass: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.5 15.5 20 20"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    star: '<path d="M12 3.9l2.45 5 5.5.8-3.98 3.88.94 5.48L12 16.5l-4.91 2.56.94-5.48L4.05 9.7l5.5-.8z"/>',
    opts: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5L4.5 8.8"/><path d="M4.5 4.3v4.5H9"/>',
  };
  function msxSvg(k, cls) { return '<svg class="msx-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + MSX_ICO[k] + '</svg>'; }
  function msxBars(svg, shape) {
    const rs = svg.querySelectorAll('rect');
    for (let i = 0; i < rs.length; i++) {
      const h = Math.max(2.1, Math.round(shape[i] * 220) / 10);
      rs[i].setAttribute('y', ((26 - h) / 2).toFixed(2)); rs[i].setAttribute('height', String(h));
    }
  }
  function msxWave(shape) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'msx-wv'); svg.setAttribute('viewBox', '0 0 60 26'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < MSX_N; i++) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', (0.8 + i * 3.75).toFixed(2)); r.setAttribute('width', '2.1'); r.setAttribute('rx', '1.05');
      svg.appendChild(r);
    }
    msxBars(svg, shape);
    return svg;
  }
  let _msx = null;
  function msxShut() { const m = _msx; _msx = null; warmStop(); if (m) m.shut(); }
  function msxDesk() { return !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches && FM.fxB4r && FM.fxB4r.wanted && FM.fxB4r.wanted()); }

  function openPads() {
    const picks = new Map();
    let query = '', curDef = null, curKey = null, asked = null, litKey = null, optsOpen = false, desk = null, raf = 0, lastId = null, lastPlayed = -1, heardSrc = null, heardAt = 0, io = null, unwatch = null, onScrollRaf = 0;
    const root = el('div', 'msx-sheet');
    root.id = 'msx-sheet';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Sound effects');
    const head = el('div', 'msx-head');
    head.appendChild(el('i', 'msx-grab'));
    const title = el('span', 'msx-title', 'Sound effects');
    const count = el('small', 'msx-count', String(SFX.length));
    title.appendChild(count);
    const find = el('label', 'msx-find');
    find.innerHTML = msxSvg('glass');
    const q = el('input', 'msx-q');
    q.type = 'search'; q.placeholder = 'Search sounds'; q.setAttribute('aria-label', 'Search sounds'); q.autocomplete = 'off'; q.enterKeyHint = 'search';
    find.appendChild(q);
    const qBtn = el('button', 'msx-ib msx-qbtn'); qBtn.type = 'button'; qBtn.setAttribute('aria-label', 'Search sounds'); qBtn.setAttribute('aria-expanded', 'false'); qBtn.innerHTML = msxSvg('glass');
    const xBtn = el('button', 'msx-ib msx-x'); xBtn.type = 'button'; xBtn.setAttribute('aria-label', 'Close'); xBtn.innerHTML = msxSvg('x');
    head.append(title, find, qBtn, xBtn);
    root.appendChild(head);
    const chips = el('div', 'msx-chips');
    root.appendChild(chips);
    const body = el('div', 'msx-body');
    const rail = el('nav', 'msx-rail'); rail.setAttribute('aria-label', 'Categories');
    const list = el('div', 'msx-list');
    body.append(rail, list);
    root.appendChild(body);
    const dock = el('div', 'msx-dock'); dock.hidden = true;
    const opts = el('div', 'msx-opts');
    const dtop = el('div', 'msx-dtop');
    const dPlay = el('button', 'msx-pl'); dPlay.type = 'button';
    const who = el('span', 'msx-who'), whoName = el('b', null, ''), whoSub = el('span', null, '');
    who.append(whoName, whoSub);
    const dStar = el('button', 'msx-ib msx-star'); dStar.type = 'button'; dStar.innerHTML = msxSvg('star');
    const dOpts = el('button', 'msx-ib msx-more'); dOpts.type = 'button'; dOpts.innerHTML = msxSvg('opts');
    const dReset = el('button', 'msx-reset'); dReset.type = 'button'; dReset.innerHTML = msxSvg('reset'); dReset.appendChild(document.createTextNode('Reset'));
    const dAdd = el('button', 'msx-add', 'Add'); dAdd.type = 'button';
    dtop.append(dPlay, who, dStar, dOpts, dReset, dAdd);
    dock.append(opts, dtop);
    root.appendChild(dock);

    const soundOf = def => picked(def, picks.get(def.id));
    const secsOf = def => soundOf(def).dur.toFixed(2).replace(/0$/, '') + 's';
    const heardId = () => (_cur ? (_cur.def.variantOf || _cur.def.id) : null);
    const pads = () => Array.from(list.querySelectorAll('.msx-pad'));
    function groups() {
      const g = [], favs = readFavs().map(byId).filter(Boolean);
      if (favs.length) g.push({ key: '★', name: 'Favourites', defs: favs, ico: msxSvg('star') });
      categoriesOf().forEach(cat => g.push({ key: cat, name: cat, defs: SFX.filter(s => s.cat === cat), ico: catIcon(cat) }));
      return g;
    }
    function paint(played) {
      const id = heardId();
      pads().filter(p => p.dataset.sfxid === id || p.classList.contains('on')).forEach(p => {
        const on = p.dataset.sfxid === id;
        p.classList.toggle('on', on); p.setAttribute('aria-pressed', on ? 'true' : 'false');
        const rs = p.querySelectorAll('.msx-wv rect');
        for (let i = 0; i < rs.length; i++) rs[i].classList.toggle('p', on && i < (played || 0));
      });
      if (curDef) {
        const on = id === curDef.id, g = on ? 'stop' : 'play';
        if (dPlay.dataset.glyph !== g) { dPlay.dataset.glyph = g; dPlay.innerHTML = on ? STOP_GLYPH : PLAY_GLYPH; }
        dPlay.setAttribute('aria-label', (on ? 'Stop ' : 'Hear ') + curDef.name);
      }
    }
    function hear(def) {
      if (heardId() === def.id) stopPreview();
      else preview(soundOf(def));
      lastId = null; paint(0);
    }
    function paintAdd() { dAdd.disabled = !!curDef && isAdding(curDef); dAdd.textContent = dAdd.disabled ? '…' : 'Add'; }
    _addTold = paintAdd;
    function dockFill(live) {
      dock.hidden = !curDef;
      if (!curDef) return;
      const def = curDef, fav = isFav(def.id), changed = picks.has(def.id);
      whoName.textContent = def.name;
      whoSub.textContent = secsOf(def) + ' · ' + def.cat;
      dStar.classList.toggle('on', fav); dStar.setAttribute('aria-pressed', fav ? 'true' : 'false');
      dStar.setAttribute('aria-label', 'Favourite ' + def.name);
      dOpts.classList.toggle('changed', changed); dOpts.setAttribute('aria-label', 'Options for ' + def.name); dOpts.setAttribute('aria-expanded', optsOpen ? 'true' : 'false');
      dReset.disabled = !changed; dReset.setAttribute('aria-disabled', changed ? 'false' : 'true');
      paintAdd();
      dock.classList.toggle('msx-opts-open', optsOpen);
      if (!live) { segsAcross(); keepRoom(); }
      lastId = null; paint(0);
    }
    function segsAcross() {
      const rows = Array.from(opts.querySelectorAll('.msx-opt-seg')), g = document.createRange();
      rows.forEach(r => r.classList.remove('msx-opt-across'));
      if (!rows.length || !opts.offsetWidth) return;
      const over = b => { const cs = getComputedStyle(b); g.selectNodeContents(b); return g.getBoundingClientRect().width > b.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 0.5; };
      rows.filter(r => Array.from(r.querySelectorAll('.msx-seg > button')).some(over)).forEach(r => r.classList.add('msx-opt-across'));
    }
    function keepRoom() {
      if (desk || !optsOpen) return;
      const sec = list.querySelector('.msx-sec'), k = Math.ceil((sec ? sec.offsetHeight : 0) + pads().reduce((m, p) => Math.max(m, p.offsetHeight), 0)) + 'px';
      if (root.style.getPropertyValue('--msx-keep') !== k) root.style.setProperty('--msx-keep', k);
      padInSight();
    }
    function padInSight() {
      const all = curDef ? pads() : [], p = all.find(x => x.dataset.key === curKey) || all.find(x => x.dataset.sfxid === curDef.id);
      if (!p) return;
      const held1 = !!asked && Math.abs(list.scrollTop - asked.at) <= 1;
      const sec = list.querySelector('.msx-sec'), held = sec && getComputedStyle(sec).position === 'sticky' ? sec.offsetHeight : 0;
      const lr = list.getBoundingClientRect(), pr = p.getBoundingClientRect();
      const foot = !desk && optsOpen ? 0 : Math.max(0, Math.min(parseFloat(getComputedStyle(list).paddingBottom) || 0, lr.height - held - pr.height)), end = lr.bottom - foot;
      if (pr.bottom > end) list.scrollTop += Math.ceil(pr.bottom - end);
      else if (pr.top < lr.top + held) list.scrollTop -= Math.ceil(lr.top + held - pr.top);
      if (held1) asked.at = list.scrollTop;
    }
    function litInSight() {
      const b = desk ? rail.querySelector('.msx-rl.on') : null;
      if (!b) return;
      const r = b.getBoundingClientRect(), o = rail.getBoundingClientRect(), end = o.bottom - (parseFloat(getComputedStyle(rail).paddingBottom) || 0);
      if (r.bottom > end) rail.scrollTop += Math.ceil(r.bottom - end);
      else if (r.top < o.top) rail.scrollTop -= Math.ceil(o.top - r.top);
    }
    function setPick(def, key, v, c, live) {
      const p = Object.assign({}, picks.get(def.id));
      if (v === c.def) delete p[key]; else p[key] = v;
      if (Object.keys(p).length) picks.set(def.id, p); else picks.delete(def.id);
      if (heardId() === def.id) stopPreview();
      pads().forEach(pd => { if (pd.dataset.sfxid === def.id) pd.querySelector('.msx-du').textContent = secsOf(def); });
      dockFill(live);
      if (!live) fillOpts();
    }
    function fillOpts() {
      opts.textContent = '';
      if (!curDef) return;
      const def = curDef, cur = picks.get(def.id) || {};
      drawerFor(def).forEach(r => {
        const c = r.c, now = r.key in cur ? cur[r.key] : c.def;
        if (c.values) {
          const row = el('div', 'msx-opt msx-opt-seg' + (c.values.length > 3 ? ' msx-opt-w4' : ''));
          row.appendChild(el('span', 'msx-olb', r.label));
          const seg = el('div', 'msx-seg');
          c.values.forEach(v => {
            const text = c.label ? c.label(v) : typeof v === 'boolean' ? (v ? 'On' : 'Off') : String(c.say ? c.say(v) : v);
            const b = el('button', v === now ? 'on' : '', text.charAt(0).toUpperCase() + text.slice(1));
            b.type = 'button'; b.setAttribute('aria-pressed', v === now ? 'true' : 'false');
            b.addEventListener('click', () => setPick(def, r.key, v, c, false));
            seg.appendChild(b);
          });
          row.appendChild(seg);
          opts.appendChild(row);
          return;
        }
        const row = el('div', 'msx-opt fx-scrub-row');
        const say = v => (c.unit && v > 0 ? '+' : '') + v + (c.unit ? ' ' + c.unit : '');
        const read = () => { const p = picks.get(def.id); return p && r.key in p ? p[r.key] : c.def; };
        const val = el('input', 'fx-scrub-val msx-oval'); val.type = 'text'; val.setAttribute('aria-label', r.label); val.value = say(now);
        row.append(el('span', 'fx-scrub-label msx-olb', r.label), val);
        const snap = v => Math.round(Math.round(Math.max(c.min, Math.min(c.max, v)) / c.step) * c.step * 1000) / 1000;
        const wide = FM._m6r && FM._m6r.figures ? FM._m6r.figures : (t => t.length); let chars = 0;
        for (let i = Math.round((c.max - c.min) / c.step); i >= 0; i--) chars = Math.max(chars, wide(say(snap(c.min + i * c.step))));
        val.style.setProperty('--msx-ch', chars);
        let strip = null;
        if (FM._tickStrip) {
          strip = FM._tickStrip({ min: c.min, max: c.max, step: c.step, unit: c.unit || '', dflt: c.def, q: 0, read: read,
            apply: v => { v = snap(v); val.value = say(v); setPick(def, r.key, v, c, true); }, release: () => {} });
          strip._says = v => say(snap(v));
          if (FM._rulerHand) FM._rulerHand(strip, val, { label: r.label, unit: '', show: v => { val.value = say(snap(v)); } });
        } else {
          strip = el('input', 'sfx-range'); strip.type = 'range'; strip.min = c.min; strip.max = c.max; strip.step = c.step; strip.value = now;
          strip.setAttribute('aria-label', r.label);
          strip.addEventListener('input', () => { const v = snap(parseFloat(strip.value)); val.value = say(v); setPick(def, r.key, v, c, true); });
        }
        val.addEventListener('change', () => {
          let v = parseFloat(String(val.value).replace(/[^0-9.+-]/g, ''));
          v = isFinite(v) ? snap(v) : read();
          setPick(def, r.key, v, c, true); val.value = say(v);
          if (strip._sync) strip._sync(v); else strip.value = v;
        });
        val.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); val.blur(); } });
        row.appendChild(strip);
        opts.appendChild(row);
      });
      if (!desk) opts.appendChild(dReset);
      segsAcross();
    }
    function choose(def, key) {
      curKey = key;
      if (!curDef || curDef.id !== def.id) { curDef = def; fillOpts(); }
      dockFill();
      padInSight(); litInSight();
    }
    function padFor(def, key) {
      const b = el('button', 'msx-pad');
      b.type = 'button'; b.dataset.sfxid = def.id; b.dataset.key = key;
      b.setAttribute('aria-label', 'Hear ' + def.name); b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', 'msx-pn', def.name));
      if (isFav(def.id)) { const fs = el('span', 'msx-fs'); fs.innerHTML = msxSvg('star'); b.appendChild(fs); }
      const pb = el('span', 'msx-pb');
      pb.append(msxWave(def.bars), el('span', 'msx-du', secsOf(def)));
      b.appendChild(pb);
      b.addEventListener('click', () => { choose(def, key); hear(def); });
      return b;
    }
    function secHead(name, n, key) {
      const s = el('div', 'msx-sec', name);
      s.dataset.key = key;
      if (n !== '') s.appendChild(el('b', null, String(n)));
      return s;
    }
    function jump(key) {
      if (query) { query = ''; q.value = ''; fill(); }
      const h = Array.from(list.querySelectorAll('.msx-sec')).find(n => n.dataset.key === key);
      const g = h && h.nextElementSibling;
      if (h) list.scrollTop += (g ? g.getBoundingClientRect().top - h.offsetHeight : h.getBoundingClientRect().top) - list.getBoundingClientRect().top;
      asked = { key: key, at: list.scrollTop };
      mark(key);
    }
    function mark(key) {
      const moved = key !== litKey; litKey = key;
      Array.from(chips.children).concat(Array.from(rail.children)).forEach(b => {
        const on = b.dataset.key === key;
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      if (moved) litInSight();
    }
    function inView() {
      onScrollRaf = 0;
      if (asked) asked.at = Math.min(asked.at, list.scrollHeight - list.clientHeight);
      if (asked && Math.abs(list.scrollTop - asked.at) > 1) asked = null;
      const top = list.getBoundingClientRect().top + 8;
      let key = asked ? asked.key : null;
      if (!asked) list.querySelectorAll('.msx-sec').forEach(h => { if (key == null || h.getBoundingClientRect().top <= top) key = h.dataset.key; });
      if (key != null && !query) mark(key);
    }
    function fill() {
      const left = chips.scrollLeft;
      asked = null;
      list.textContent = ''; chips.textContent = ''; rail.textContent = '';
      if (io) io.disconnect();
      const gs = groups();
      gs.forEach(g => {
        const c = el('button', 'msx-chip'), r = el('button', 'msx-rl');
        c.type = r.type = 'button'; c.dataset.key = r.dataset.key = g.key;
        if (g.ico) { c.insertAdjacentHTML('afterbegin', g.ico); r.insertAdjacentHTML('afterbegin', g.ico); }
        c.appendChild(document.createTextNode(g.name));
        r.append(el('span', 'msx-rln', g.name), el('small', null, String(g.defs.length)));
        c.addEventListener('click', () => jump(g.key)); r.addEventListener('click', () => jump(g.key));
        chips.appendChild(c); rail.appendChild(r);
      });
      chips.scrollLeft = left;
      if (query) {
        const hits = searchSounds(query);
        if (!hits.length) list.appendChild(el('div', 'msx-none', 'No sound matches “' + query + '”.'));
        else {
          list.appendChild(secHead('Sounds', hits.length, 'found'));
          const grid = el('div', 'msx-pads');
          hits.forEach(def => grid.appendChild(padFor(def, 'found:' + def.id)));
          list.appendChild(grid);
        }
      } else {
        gs.forEach(g => {
          list.appendChild(secHead(g.name, g.defs.length, g.key));
          const grid = el('div', 'msx-pads');
          g.defs.forEach(def => grid.appendChild(padFor(def, g.key + ':' + def.id)));
          list.appendChild(grid);
        });
      }
      if (window.IntersectionObserver) {
        io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const def = byId(e.target.dataset.sfxid); if (def) warm(def); } }), { root: list, rootMargin: '160px 0px' });
        pads().forEach(p => io.observe(p));
      }
      lastId = null; paint(0);
      if (!query) requestAnimationFrame(inView);
    }
    function place() {
      const d = msxDesk();
      if (d !== desk) {
        desk = d;
        root.classList.toggle('msx-desk', d);
        if (d) { dtop.insertBefore(dReset, dAdd); document.body.classList.add('msx-open'); FM.fxB4r.on(root); }
        else { if (FM.fxB4r && FM.fxB4r.off) FM.fxB4r.off(root); document.body.classList.remove('msx-open'); fillOpts(); }
      }
      if (d) return;
      const m = FM.screen && FM.screen.metrics ? FM.screen.metrics() : null, up = !!(m && m.fixedBottom > 40 && m.scale < 1.01);
      const line = FM.mobile && FM.mobile.sheetLine ? FM.mobile.sheetLine() : 0, cv = document.getElementById('preview');
      const top = up ? m.top + 8 : (line > 0 ? line : (cv ? Math.floor(cv.getBoundingClientRect().bottom) : 0));
      const t = Math.max(0, Math.round(top)) + 'px', b = (up ? Math.round(m.fixedBottom) : 0) + 'px';
      if (root.style.getPropertyValue('--msx-top') !== t) root.style.setProperty('--msx-top', t);
      if (root.style.getPropertyValue('--msx-bottom') !== b) root.style.setProperty('--msx-bottom', b);
      const bar = ['topbar-m', 'topbar'].map(id => document.getElementById(id)).find(n => n && n.getClientRects().length);
      const c = Math.min(Math.max(0, Math.round(top)), Math.max(up ? Math.round(m.top + 8) : 0, bar ? Math.round(bar.getBoundingClientRect().bottom) : 0)) + 'px';
      if (root.style.getPropertyValue('--msx-cap') !== c) root.style.setProperty('--msx-cap', c);
    }
    let placeTick = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      if (!(FM._fullLook && FM._fullLook())) { close(); return; }
      if (++placeTick >= 15) { placeTick = 0; place(); }
      const id = heardId(), src = _cur && _cur.src;
      if (src !== heardSrc) { heardSrc = src; heardAt = performance.now(); }
      let k = 0;
      if (id && src && src.buffer) {
        const len = src.buffer.duration > PREVIEW_MAX && !_cur.def.hearAll ? PREVIEW_MAX : src.buffer.duration;
        k = Math.min(1, (performance.now() - heardAt) / 1000 / Math.max(0.05, len));
      }
      const played = Math.round(k * MSX_N);
      if (id !== lastId || played !== lastPlayed) { lastId = id; lastPlayed = played; paint(played); }
    }
    const onKey = e => {
      if (!_msx || _msx.root !== root) return;
      const tag = (e.target && e.target.tagName) || '';
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (e.target === q && q.value) { q.value = ''; query = ''; fill(); return; }
        close(); return;
      }
      const pad = tag === 'BUTTON' && e.target.closest ? e.target.closest('.msx-pad') : null;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (tag === 'BUTTON' && !(pad && curDef && pad.dataset.sfxid === curDef.id))) return;
      const hand = !!(e.target && e.target.closest && e.target.closest('.fx-v2-hit'));
      if (e.key === 'Enter' && !hand && curDef && !dAdd.disabled) { e.preventDefault(); e.stopPropagation(); dAdd.click(); }
      else if (e.key === '/' && desk) { e.preventDefault(); e.stopPropagation(); q.focus(); }
    };
    const onResize = () => { place(); segsAcross(); keepRoom(); };

    xBtn.addEventListener('click', () => close());
    let pull = null;
    head.addEventListener('pointerdown', e => { if (desk || e.target.closest('button, input')) return; pull = { id: e.pointerId, y: e.clientY }; try { head.setPointerCapture(e.pointerId); } catch (err) {} });
    head.addEventListener('pointermove', e => { if (pull && e.pointerId === pull.id) root.style.transform = 'translateY(' + Math.max(0, e.clientY - pull.y) + 'px)'; });
    const letGo = e => { if (!pull || e.pointerId !== pull.id) return; const dy = e.clientY - pull.y; pull = null; root.style.transform = ''; if (e.type === 'pointerup' && dy > 80) close(); };
    head.addEventListener('pointerup', letGo); head.addEventListener('pointercancel', letGo);
    qBtn.addEventListener('click', () => {
      const on = !root.classList.contains('msx-finding');
      root.classList.toggle('msx-finding', on); qBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (on) q.focus(); else if (q.value) { q.value = ''; query = ''; fill(); }
    });
    q.addEventListener('input', () => { query = q.value.trim(); fill(); list.scrollTop = 0; });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!desk) q.blur(); } });
    list.addEventListener('scroll', () => { if (!onScrollRaf) onScrollRaf = requestAnimationFrame(inView); }, { passive: true });
    dPlay.addEventListener('click', () => { if (curDef) hear(curDef); });
    dStar.addEventListener('click', () => { if (!curDef) return; toggleFav(curDef.id); const top = list.scrollTop; fill(); list.scrollTop = top; dockFill(); });
    dOpts.addEventListener('click', () => { optsOpen = !optsOpen; dockFill(); });
    dReset.addEventListener('click', () => {
      if (!curDef) return;
      if (heardId() === curDef.id) stopPreview();
      picks.delete(curDef.id);
      pads().forEach(pd => { if (pd.dataset.sfxid === curDef.id) pd.querySelector('.msx-du').textContent = secsOf(curDef); });
      fillOpts(); dockFill();
    });
    dAdd.addEventListener('click', () => { if (curDef) addFrom(curDef, soundOf(curDef), root); });

    _msx = {
      root: root,
      shut: function () {
        if (raf) cancelAnimationFrame(raf); raf = 0;
        if (onScrollRaf) cancelAnimationFrame(onScrollRaf); onScrollRaf = 0;
        if (io) io.disconnect();
        if (unwatch) { try { unwatch(); } catch (e) {} }
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('resize', onResize);
        if (desk && FM.fxB4r && FM.fxB4r.off) FM.fxB4r.off(root);
        document.body.classList.remove('msx-open');
        root.remove();
      },
    };
    document.body.appendChild(root);
    fill();
    place();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    if (FM.screen && FM.screen.watch) unwatch = FM.screen.watch(place);
    raf = requestAnimationFrame(frame);
  }
  FM._msxShape = id => { const d = byId(id); return d ? d.bars.slice() : null; };
  function categoriesOf() { return SFX.reduce((a, s) => (a.indexOf(s.cat) < 0 ? a.concat(s.cat) : a), []); }

  FM.sfx = {
    open: open,
    close: close,
    list: () => SFX.slice(),
    isFav: isFav, toggleFav: toggleFav, favs: readFavs,
    categories: categoriesOf,
    catIcon: catIcon,
    byId: byId,
    search: searchSounds,
    drawerFor: drawerFor,
    picked: picked,
    renderBuffer: fileBuffer,
    PREVIEW_MAX: PREVIEW_MAX,
    encodeWav: encodeWav,
    preview: preview,
    stopPreview: stopPreview,
    previewing: previewing,
    add: add,
    _soundUrl: soundUrl, _files: () => [..._files.keys()], _forget: () => { [_files, _rendered, _longKeys, _coming, _warmed].forEach(m => m.clear()); },
    longKept: () => [..._rendered.keys()].filter(k => _longKeys.has(k)).length,
  };
})(window.FM);
