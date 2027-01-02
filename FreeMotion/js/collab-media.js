window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const P = C.path;
  const M = {};
  const LIM = Object.freeze({
    CHUNK: 64 * 1024,
    PART: 4 * 1024 * 1024,
    WINDOW: 8 * 1024 * 1024,
    IN_FLIGHT: 2,
    BUFFER_HIGH: 4 * 1024 * 1024,
    ASK_ABOVE: 100 * 1024 * 1024,
    GUEST_WARN: 200 * 1024 * 1024,
    GUEST_CAP: 1024 * 1024 * 1024,
    FONT_MAX: 4 * 1024 * 1024,
    FILE_MAX: 8 * 1024 * 1024 * 1024,
    PART_TTL: 7 * 24 * 3600 * 1000,
    SWEEP: 1500,
    NAME_MAX: 200,
    IMAGE_PX: 50e6,
    TRIES: 2,
    FONTS_SESSION: 12,
    FONT_SESSION_BYTES: 24 * 1024 * 1024,
    STALL: 60000
  });
  M.LIMITS = LIM;

  const MEDIA_SKIP = { text: 1, shape: 1, null: 1, group: 1, camera: 1 };
  function carriesMedia(l) { return !!(l && typeof l.type === 'string' && !MEDIA_SKIP[l.type]); }
  const HDR = 12;
  const T_START = 1, T_DATA = 2;
  const enc = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;
  const dec = (typeof TextDecoder !== 'undefined') ? new TextDecoder() : null;

  function frame(type, xid, seq, bytes) {
    const n = bytes ? bytes.length : 0;
    const out = new Uint8Array(HDR + n);
    const dv = new DataView(out.buffer);
    dv.setUint8(0, type); dv.setUint8(1, 0); dv.setUint16(2, 0);
    dv.setUint32(4, xid >>> 0); dv.setUint32(8, seq >>> 0);
    if (n) out.set(bytes, HDR);
    return out.buffer;
  }
  function unframe(buf) {
    if (!buf) return null;
    const b = (buf instanceof ArrayBuffer) ? new Uint8Array(buf) : (ArrayBuffer.isView(buf) ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) : null);
    if (!b || b.length < HDR) return null;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { type: dv.getUint8(0), xid: dv.getUint32(4), seq: dv.getUint32(8), body: b.subarray(HDR) };
  }

  function fpOf(file) {
    if (!file) return null;
    return String(file.name || 'media') + '|' + (file.size | 0) + '|' + (file.lastModified || 0);
  }
  function fidOf(fp) { return 'f' + (P.cyrb53(String(fp)) >>> 0).toString(36) + (P.cyrb53(String(fp), 7) >>> 0).toString(36); }
  function hashOf(fp) { return (P.cyrb53(String(fp)) >>> 0).toString(36); }

  function clean(s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, max || LIM.NAME_MAX);
  }
  function mb(n) { const v = n / 1048576; return (v >= 1024 ? (v / 1024).toFixed(1) + ' GB' : (v < 10 ? v.toFixed(1) : Math.round(v)) + ' MB'); }
  function ctlOf(S) { return S && S._media ? S._media : null; }
  function foreignIds(S, own) {
    const out = Object.create(null);
    const pid = S && S.pid ? String(S.pid) : null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('fm.proj.') !== 0 || (pid && k === 'fm.proj.' + pid)) continue;
        let d = null;
        try { d = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { d = null; }
        const ls = d && Array.isArray(d.layers) ? d.layers : [];
        for (let j = 0; j < ls.length; j++) if (ls[j] && typeof ls[j].id === 'string') out[ls[j].id] = 1;
      }
    } catch (e) {}
    try {
      if (FM.mediaLib && FM.mediaLib.keys) (FM.mediaLib.keys() || []).forEach(function (k) { if (typeof k === 'string' && !own[k]) out[k] = 1; });
    } catch (e) {}
    return out;
  }
  function ownIds(S) {
    const own = Object.create(null);
    try {
      const v = S && S.adapter && S.adapter.view ? S.adapter.view() : null;
      ((v && v.layers) || []).forEach(function (l) { if (l && typeof l.id === 'string') own[l.id] = 1; });
    } catch (e) {}
    return own;
  }
  function foreignSpares(ctl) {
    if (ctl.foreignSpare) return ctl.foreignSpare;
    const ask = FM.storage && FM.storage.spareDocs;
    return ctl.foreignSpare = (ask ? ask(ctl.S.pid ? String(ctl.S.pid) : null) : Promise.resolve({ docs: [], all: true })).then(function (r) {
      r.docs.forEach(function (d) { (Array.isArray(d.doc.layers) ? d.doc.layers : []).forEach(function (l) { if (l && typeof l.id === 'string') ctl.foreign[l.id] = 1; }); });
      if (r.all) ctl.foreignAll = ctl.dirty = true;
    }).catch(function () {}).then(function () { ctl.foreignSpare = null; });
  }
  function isForeign(ctl, lid) { return !!(ctl && ctl.foreign && typeof lid === 'string' && (ctl.foreign[lid] || !(ctl.foreignAll || ctl.began[lid]))); }

  M.install = function (S, opts) {
    if (!S) return null;
    if (S._media) return S._media;
    const o = opts || {};
    const ctl = {
      S: S,
      sid: o.sid || S.sid || S.gpid || S.pid || 'room',
      mine: Object.create(null),
      peer: Object.create(null),
      told: Object.create(null),
      out: Object.create(null),
      inb: Object.create(null),
      queue: [],
      wanted: Object.create(null),
      have: Object.create(null),
      held: [],
      nextXid: 1,
      bytesWant: 0, bytesGot: 0,
      files: 0, filesDone: 0,
      failed: 0,
      skip: false,
      cap: 0,
      asked: false,
      busy: false,
      dirty: true,
      revs: Object.create(null),
      tries: Object.create(null),
      bad: Object.create(null),
      capped: false,
      deferred: Object.create(null),
      skipWhy: null,
      fontN: 0, fontBytes: 0,
      fontsIn: Object.create(null),
      foreign: null,
      foreignAll: false, foreignSpare: null, foreignAsked: false,
      began: ownIds(S),
      stats: { sentBytes: 0, gotBytes: 0, localCopies: 0, resumed: 0, wants: 0, writes: 0 }
    };
    S._media = ctl;
    ctl.foreign = foreignIds(S, ctl.began);
    foreignSpares(ctl);
    try {
      if (FM.timeline && FM.timeline.onRebuilt) ctl._offRebuilt = FM.timeline.onRebuilt(function () { M.paint(S); });
    } catch (e) {}
    return ctl;
  };

  M.detach = function (S) {
    const ctl = ctlOf(S);
    if (!ctl) return false;
    Object.keys(ctl.out).forEach(function (x) { ctl.out[x].stop = true; });
    ctl.queue.length = 0;
    if (ctl._offRebuilt) { try { ctl._offRebuilt(); } catch (e) {} ctl._offRebuilt = null; }
    try { M._gc = M.gcParts({ sid: ctl.sid, ctl: ctl }).catch(function () { return 0; }); } catch (e) {}
    try { M._gcFonts = gcFonts(ctl.fontsIn).catch(function () { return 0; }); } catch (e) {}
    S._media = null;
    M.ui.hide();
    return true;
  };
  async function gcFonts(fontsIn) {
    const ids = Object.keys(fontsIn || {});
    if (!ids.length || !FM.fonts || !FM.fonts.remove) return 0;
    const used = Object.create(null);
    const see = function (ls) { (ls || []).forEach(function (l) { if (l && l.type === 'text' && typeof l.fontFamily === 'string') used[l.fontFamily] = 1; }); if (FM.fxFaces) FM.fxFaces(ls).forEach(function (f) { used[f] = 1; }); };
    try { see(FM.scene && FM.scene.layers); } catch (e) {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('fm.proj.') !== 0) continue;
        let d = null;
        try { d = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { d = null; }
        see(d && d.layers);
      }
      if (FM.storage && FM.storage.spareDocs) {
        const r = await FM.storage.spareDocs();
        if (!r.all) return 0;
        r.docs.forEach(function (d) { see(d.doc.layers); });
      }
    } catch (e) { return 0; }
    let n = 0;
    for (let i = 0; i < ids.length; i++) {
      if (used[fontsIn[ids[i]]]) continue;
      try { await FM.fonts.remove(ids[i]); n++; } catch (e) {}
    }
    return n;
  }

  M.state = function (S) {
    const ctl = ctlOf(S || C.session);
    if (!ctl) return null;
    return {
      sid: ctl.sid, files: ctl.files, done: ctl.filesDone, failed: ctl.failed,
      bytesWant: ctl.bytesWant, bytesGot: ctl.bytesGot, skip: ctl.skip,
      pct: ctl.bytesWant ? Math.min(100, Math.round(ctl.bytesGot / ctl.bytesWant * 100)) : 100,
      queued: ctl.queue.length, inFlight: Object.keys(ctl.inb).length,
      mine: Object.keys(ctl.mine).length, peer: Object.keys(ctl.peer).length,
      stats: ctl.stats
    };
  };
  M.pending = function (S) {
    const ctl = ctlOf(S || C.session);
    if (!ctl) return { n: 0, pct: 100, bytes: 0 };
    const n = ctl.queue.length + Object.keys(ctl.inb).length + ctl.held.length;
    return { n: n, skipped: deferredN(ctl), bytes: Math.max(0, ctl.bytesWant - ctl.bytesGot), pct: ctl.bytesWant ? Math.min(100, Math.round(ctl.bytesGot / ctl.bytesWant * 100)) : 100 };
  };
  function deferredN(ctl) {
    let n = 0;
    Object.keys(ctl.deferred).forEach(function (fid) { if (!ctl.have[fid] && !ctl.wanted[fid] && !ctl.bad[fid]) n++; });
    return n;
  }
  M.missingLayers = function (S) {
    const ctl = ctlOf(S || C.session);
    const out = Object.create(null);
    if (!ctl) return out;
    Object.keys(ctl.peer).forEach(function (fid) {
      if (ctl.have[fid] || (!ctl.wanted[fid] && !ctl.deferred[fid])) return;
      const e = ctl.peer[fid];
      const inb = ctl.inb[fid];
      const pct = inb && e.size ? Math.min(99, Math.round(inb.got / e.size * 100)) : 0;
      (e.layers || []).forEach(function (pair) { out[pair[0]] = pct; });
    });
    return out;
  };
  async function scanLocal(ctl) {
    const v = ctl.S.adapter.view();
    const layers = (v && v.layers) || [];
    const mine = Object.create(null);
    const byFp = Object.create(null);
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      if (!carriesMedia(L)) continue;
      if (isForeign(ctl, L.id)) continue;
      const rev = L.mediaRev || 0;
      let rec = FM.media.get(L.id);
      if (!rec || !rec.file || (rec.rev || 0) !== rev) {
        const disk = await FM.storage.readMedia(L.id);
        if (disk && disk.file && (disk.rev || 0) === rev) rec = disk;
        else if (!(rec && rec.file)) rec = null;
      }
      if (!rec || !rec.file) continue;
      const fp = fpOf(rec.file), fid = fidOf(fp);
      if (!byFp[fp]) byFp[fp] = { file: rec.file, kind: rec.kind || (L.type === 'image' ? 'image' : 'video') };
      const e = mine[fid] || (mine[fid] = {
        fid: fid, fp: fp, size: rec.file.size, mime: rec.file.type || '',
        kind: rec.kind || (L.type === 'image' ? 'image' : 'video'),
        name: clean(rec.file.name || 'media'), lm: rec.file.lastModified || 0, layers: []
      });
      e.layers.push([L.id, rec.rev != null ? rec.rev : rev]);
      e._file = rec.file;
    }
    ctl.byFp = byFp;
    const fonts = [];
    try {
      if (FM.fonts && FM.fonts.list) {
        const used = Object.create(null);
        layers.forEach(function (l) { if (l && l.type === 'text' && l.fontFamily) used[l.fontFamily] = 1; });
        if (FM.fxFaces) FM.fxFaces(layers).forEach(function (f) { used[f] = 1; });
        const list = FM.fonts.list() || [];
        for (let i = 0; i < list.length; i++) {
          const f = list[i];
          if (!f || !used[f.css]) continue;
          const file = await FM.fonts.getFile(f.id);
          if (!file || file.size > LIM.FONT_MAX) continue;
          const fid = 'font:' + f.id;
          fonts.push({ fid: fid, family: f.family, name: clean(f.name || 'Font'), css: f.css, size: file.size, mime: file.type || '' });
          mine[fid] = { fid: fid, fp: fid, size: file.size, mime: file.type || '', kind: 'font', name: clean(f.name || 'Font'), lm: 0, family: f.family, css: f.css, layers: [], _file: file };
        }
      }
    } catch (e) {}
    ctl.mine = mine;
    ctl.fonts = fonts;
    return mine;
  }
  function wireEntry(e) {
    const o = { fid: e.fid, fp: e.fp, size: e.size, mime: e.mime, kind: e.kind, name: e.name, lm: e.lm, layers: e.layers };
    if (e.family) { o.family = e.family; o.css = e.css; }
    if (e.miss) o.miss = 1;
    return o;
  }
  function takeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const fid = typeof raw.fid === 'string' ? raw.fid.slice(0, 64) : '';
    const fp = typeof raw.fp === 'string' ? raw.fp.slice(0, 400) : '';
    const size = +raw.size;
    if (!fid || !fp) return null;
    if (!(size >= 0 && size <= LIM.FILE_MAX)) return null;
    const kind = (raw.kind === 'image' || raw.kind === 'video' || raw.kind === 'font') ? raw.kind : 'video';
    const layers = [];
    if (Array.isArray(raw.layers)) {
      for (let i = 0; i < raw.layers.length && layers.length < 2000; i++) {
        const p = raw.layers[i];
        if (Array.isArray(p) && typeof p[0] === 'string' && p[0].length <= 64) layers.push([p[0], (+p[1] || 0)]);
      }
    }
    const e = {
      fid: fid, fp: fp, size: size, mime: MIME_RE.test(raw.mime || '') ? String(raw.mime) : '', kind: kind,
      name: clean(raw.name || 'media'), lm: (+raw.lm || 0), layers: layers, miss: raw.miss ? 1 : 0
    };
    if (kind === 'font') {
      if (!FAMILY_RE.test(raw.family || '')) return null;
      if (!(size <= LIM.FONT_MAX)) return null;
      e.family = String(raw.family);
      e.css = e.family + ', sans-serif';
    }
    return e;
  }
  const MIME_RE = /^[a-z0-9][a-z0-9.+\-]{0,40}\/[a-z0-9][a-z0-9.+\-]{0,60}$/i;
  const FAMILY_RE = /^FMF[A-Za-z0-9]{1,60}$/;
  function advertise(ctl) {
    const S = ctl.S;
    const all = Object.keys(ctl.mine);
    const targets = S.isOwner ? S.peerIds() : ['h'];
    const here = Object.create(null);
    for (let i = 0; i < targets.length; i++) here[targets[i]] = 1;
    Object.keys(ctl.told).forEach(function (m) { if (!here[m]) delete ctl.told[m]; });
    for (let t = 0; t < targets.length; t++) {
      const to = targets[t];
      const seen = ctl.told[to] || (ctl.told[to] = Object.create(null));
      const files = [], fonts = [];
      for (let i = 0; i < all.length; i++) {
        const fid = all[i], e = ctl.mine[fid];
        const stamp = e.size + ':' + e.layers.map(function (p) { return p[0] + '@' + p[1]; }).join(',');
        if (seen[fid] === stamp) continue;
        seen[fid] = stamp;
        if (e.kind === 'font') fonts.push(wireEntry(e)); else files.push(wireEntry(e));
      }
      if (!files.length && !fonts.length) continue;
      S.sendMsg(to, { t: S.isOwner ? 'mf' : 'ann', files: files, fonts: fonts });
    }
  }
  const PEER_MAX = 4000, LAYERS_PER_ENTRY = 2000;
  function onManifest(ctl, fromMid, msg) {
    const lists = [msg.files, msg.fonts];
    let n = 0;
    let room = PEER_MAX - Object.keys(ctl.peer).length;
    for (let k = 0; k < lists.length; k++) {
      const arr = lists[k];
      if (!Array.isArray(arr)) continue;
      for (let i = 0; i < arr.length && i < 4000; i++) {
        const e = takeEntry(arr[i]);
        if (!e) continue;
        e.from = fromMid || null;
        const prev = ctl.peer[e.fid];
        if (prev) {
          const seen = Object.create(null);
          prev.layers.forEach(function (p) { seen[p[0] + '@' + p[1]] = 1; });
          e.layers.forEach(function (p) { if (!seen[p[0] + '@' + p[1]] && prev.layers.length < LAYERS_PER_ENTRY) { seen[p[0] + '@' + p[1]] = 1; prev.layers.push(p); } });
          if (e.miss) {
            if (prev.from == null || prev.from === e.from) { prev.miss = 1; prev.from = null; }
          } else {
            prev.miss = 0;
            prev.from = e.from;
          }
          if (prev.miss && ctl.inb[e.fid]) abort(ctl, e.fid, 'miss');
        } else {
          if (room <= 0) continue;
          room--;
          ctl.peer[e.fid] = e;
        }
        n++;
      }
    }
    if (n) ctl.dirty = true;
    return n;
  }
  async function reconcile(ctl) {
    if (ctl.busy) return;
    ctl.busy = true;
    ctl.dirty = false;
    try {
      if (!ctl.foreignAll) {
        const asked = foreignSpares(ctl);
        if (!ctl.foreignAsked) { await Promise.race([asked, new Promise(function (r) { setTimeout(r, LIM.SWEEP * 4); })]); ctl.foreignAsked = true; }
      }
      await applyHeld(ctl);
      await scanLocal(ctl);
      advertise(ctl);
      await replaceWatch(ctl);
      await planWants(ctl);
      pump(ctl);
      M.ui.sync(ctl);
      if (FM.timeline && FM.timeline.rebuild && ctl._paintSoon) { ctl._paintSoon = false; M.paint(ctl.S); }
    } catch (e) { C.lastError = e; }
    ctl.busy = false;
  }
  async function replaceWatch(ctl) {
    const v = ctl.S.adapter.view();
    const layers = (v && v.layers) || [];
    let undone = 0;
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      if (!carriesMedia(L)) continue;
      if (isForeign(ctl, L.id)) continue;
      const rev = L.mediaRev || 0;
      const was = ctl.revs[L.id];
      if (was === rev) continue;
      ctl.revs[L.id] = rev;
      if (was === undefined) continue;
      if (rev > was) {
        const cur = FM.media.get(L.id) || await FM.storage.readMedia(L.id);
        if (cur && cur.file && (cur.rev || 0) !== rev && FM.storage.stashPrevMedia) {
          try { await FM.storage.stashPrevMedia(L.id, cur, was); } catch (e) {}
        }
      } else {
        undone++;
      }
    }
    if (undone && FM.restoreReplacedMedia) { try { await FM.restoreReplacedMedia(); } catch (e) {} }
  }
  M.numberFile = function (S, id, gone) {
    const L = gone || (id ? FM.layerById(FM.scene, id) : null), r = L && FM.media.get(id), ctl = L && ctlOf(S);
    if (r && r.rev == null) r.rev = L.mediaRev || 0;
    if (ctl && ctl.revs[id] === undefined && carriesMedia(L) && !(ctl.foreign && ctl.foreign[id])) ctl.revs[id] = L.mediaRev || 0;
  };
  async function satisfied(lid, rev) {
    const m = FM.media.get(lid);
    if (m && m.file && (m.rev || 0) === rev) return true;
    const r = await FM.storage.readMedia(lid);
    return !!(r && r.file && (r.rev || 0) === rev);
  }
  function orderKey(ctl, e) {
    const v = ctl.S.adapter.view();
    const layers = (v && v.layers) || [];
    const sel = (ctl.S.adapter.selectedIds ? ctl.S.adapter.selectedIds() : []) || [];
    const t = (typeof FM.time === 'number') ? FM.time : 0;
    let best = 9, start = 1e9;
    for (let i = 0; i < e.layers.length; i++) {
      const lid = e.layers[i][0];
      const L = layers.filter(function (x) { return x.id === lid; })[0];
      if (!L) continue;
      start = Math.min(start, +L.start || 0);
      const visible = (+L.start || 0) <= t && t < (+L.start || 0) + (+L.duration || 0);
      let rank = 4;
      if (visible) rank = 0;
      else if (sel.indexOf(lid) >= 0) rank = 1;
      else if (L.type === 'image') rank = 2;
      else if (L.type === 'video') rank = 3;
      best = Math.min(best, rank);
    }
    if (e.kind === 'font') best = Math.min(best, 1);
    return best * 1e9 + Math.max(0, Math.min(1e8, start * 1000));
  }
  async function planWants(ctl) {
    const v = ctl.S.adapter.view();
    const layers = (v && v.layers) || [];
    const byId = Object.create(null);
    const usedFonts = Object.create(null);
    layers.forEach(function (l) {
      if (!l || !l.id) return;
      byId[l.id] = l;
      if (l.type === 'text' && typeof l.fontFamily === 'string') usedFonts[l.fontFamily] = 1;
    });
    if (FM.fxFaces) FM.fxFaces(layers).forEach(function (f) { usedFonts[f] = 1; });
    const fids = Object.keys(ctl.peer);
    const fresh = [];
    let want = 0;
    for (let i = 0; i < fids.length; i++) {
      const fid = fids[i], e = ctl.peer[fid];
      if (e.miss) continue;
      if (ctl.bad[fid]) continue;
      if (ctl.inb[fid]) { want += e.size; continue; }
      if (e.kind === 'font') {
        if (e.size > LIM.FONT_MAX) { ctl.bad[fid] = 1; continue; }
        if (ctl.have[fid] || fontHere(e)) { ctl.have[fid] = 1; continue; }
        if (!usedFonts[e.css]) continue;
        if (!ctl.wanted[fid]) fresh.push({ fid: fid, e: e, key: orderKey(ctl, e) });
        want += e.size;
        continue;
      }
      const missing = [];
      let unknown = false;
      for (let j = 0; j < e.layers.length; j++) {
        const lid = e.layers[j][0], rev = e.layers[j][1];
        const L = byId[lid];
        if (!L) continue;
        if (!carriesMedia(L)) continue;
        if (isForeign(ctl, lid)) { if (!ctl.foreign[lid]) unknown = true; continue; }
        if ((L.mediaRev || 0) > (rev || 0)) continue;
        if ((rev || 0) !== (L.mediaRev || 0)) continue;
        if (await satisfied(lid, rev)) continue;
        missing.push([lid, rev]);
      }
      if (!missing.length) { if (!unknown) ctl.have[fid] = 1; continue; }
      const local = ctl.byFp && ctl.byFp[e.fp];
      if (local && local.file) {
        for (let j = 0; j < missing.length; j++) await writeRecord(ctl, missing[j][0], missing[j][1], local.file, local.kind || e.kind);
        ctl.stats.localCopies += missing.length;
        ctl.have[fid] = 1;
        ctl.dirty = true;
        continue;
      }
      if (!ctl.wanted[fid]) fresh.push({ fid: fid, e: e, key: orderKey(ctl, e) });
      want += e.size;
    }
    if (ctl.skip) {
      if (!ctl.full) fresh.forEach(function (f) { ctl.deferred[f.fid] = 1; });
      ctl.bytesWant = ctl.bytesGot + want; return;
    }
    if (!fresh.length) { ctl.bytesWant = ctl.bytesGot + want; return; }

    fresh.sort(function (a, b) { return a.key - b.key; });
    if (!ctl.asked) {
      ctl.asked = true;
      const total = fresh.reduce(function (a, x) { return a + x.e.size; }, 0);
      const biggest = fresh.reduce(function (a, x) { return Math.max(a, x.e.size); }, 0);
      const ok = await roomCheck(ctl, total, biggest);
      if (!ok) { if (ctl.skip && !ctl.full) fresh.forEach(function (f) { ctl.deferred[f.fid] = 1; }); M.ui.sync(ctl); return; }
    }
    for (let i = 0; i < fresh.length; i++) {
      const f = fresh[i];
      if (ctl.capped) {
        if (f.e.size > ctl.cap) { ctl.bad[f.fid] = 1; ctl.failed++; continue; }
        ctl.cap -= f.e.size;
      }
      if (f.e.kind === 'font') {
        if (ctl.fontN >= LIM.FONTS_SESSION || ctl.fontBytes + f.e.size > LIM.FONT_SESSION_BYTES) { ctl.bad[f.fid] = 1; continue; }
        ctl.fontN++; ctl.fontBytes += f.e.size;
      }
      ctl.wanted[f.fid] = 1;
      delete ctl.deferred[f.fid];
      ctl.queue.push(f.fid);
      ctl.files++;
      ctl.bytesWant += f.e.size;
    }
  }

  function fontHere(e) {
    try {
      const list = (FM.fonts && FM.fonts.list) ? (FM.fonts.list() || []) : [];
      for (let i = 0; i < list.length; i++) if (list[i] && list[i].family === e.family) return true;
    } catch (x) {}
    return false;
  }
  async function roomCheck(ctl, total, biggest) {
    let free = null;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const q = await navigator.storage.estimate();
        if (q && typeof q.quota === 'number') free = Math.max(0, q.quota - (q.usage || 0));
      }
    } catch (e) { free = null; }
    if (M._freeOverride != null) free = M._freeOverride;
    const need = total + biggest;
    if (free != null && need > free) {
      const yes = await ask({
        title: 'Not enough space for the shared media',
        message: 'This project needs about ' + mb(need) + ' and this device has ' + mb(free) + ' free. '
          + 'Taking what fits keeps the rest of the project working. The clips that do not fit stay on the other device.',
        ok: 'Get what fits', cancel: 'Skip media'
      });
      if (!yes) { ctl.skip = true; ctl.skipWhy = 'space'; M.ui.sync(ctl); return false; }
      ctl.capped = true;
      ctl.cap = Math.max(0, free - biggest);
      M.ui.sync(ctl);
      return true;
    }
    if (total > LIM.ASK_ABOVE) {
      const yes = await ask({
        title: 'Download ' + mb(total) + ' of media?',
        message: 'The shared project has ' + mb(total) + ' of clips. They will download in the background. You can start editing now either way.',
        ok: 'Download', cancel: 'Not now'
      });
      if (!yes) { ctl.skip = true; ctl.skipWhy = 'big'; M.ui.sync(ctl); return false; }
    }
    return true;
  }

  function ask(opts) {
    if (M._answer != null) { const a = M._answer; M._answer = null; return Promise.resolve(a); }
    if (!FM.ask) return Promise.resolve(true);
    return FM.ask(opts).then(function (v) { return !!v; }, function () { return false; });
  }
  M.resume = function (S) {
    const ctl = ctlOf(S || C.session);
    if (!ctl || !ctl.skip || ctl.full) return false;
    ctl.skip = false;
    ctl.asked = ctl.skipWhy !== 'space';
    ctl.skipWhy = null;
    ctl.deferred = Object.create(null);
    ctl.cardHidden = null;
    kick(ctl);
    return true;
  };
  function pump(ctl) {
    if (ctl.skip) return;
    let i = 0;
    while (i < ctl.queue.length && Object.keys(ctl.inb).length < LIM.IN_FLIGHT) {
      const fid = ctl.queue[i];
      const e = ctl.peer[fid];
      if (!e || ctl.have[fid]) { ctl.queue.splice(i, 1); delete ctl.wanted[fid]; continue; }
      if (!reachable(ctl, e)) { i++; continue; }
      ctl.queue.splice(i, 1);
      startWant(ctl, e);
    }
  }
  function reachable(ctl, e) {
    const S = ctl.S;
    const to = S.isOwner ? e.from : 'h';
    if (to == null || !S.endpoint) return false;
    const ep = S.endpoint(to);
    if (!ep || ep.open === false) return false;
    if (!S.isOwner && ctl._relinkEp != null && ep !== ctl._relinkEp) return false;
    return true;
  }

  async function startWant(ctl, e) {
    const S = ctl.S;
    const to = S.isOwner ? e.from : 'h';
    const inb = { fid: e.fid, e: e, from: 0, got: 0, buf: [], bufLen: 0, part: 0, xid: null, upto: 0, to: to, at: Date.now(), asked: false };
    ctl.inb[e.fid] = inb;
    let from = 0, haveParts = 0;
    try {
      const keys = await FM.storage.collabKeys(partPrefix(ctl, e.fp));
      haveParts = countParts(keys);
      for (let i = 0; i < haveParts; i++) {
        const rec = await FM.storage.collabGet(partPrefix(ctl, e.fp) + i);
        const n = rec && rec.blob ? rec.blob.size : 0;
        if (!n) { haveParts = i; break; }
        from += n;
      }
      if (from > e.size) { from = 0; haveParts = 0; }
    } catch (x) { from = 0; haveParts = 0; }
    if (ctl.inb[e.fid] !== inb) return;
    if (from > 0) ctl.stats.resumed++;
    inb.from = from; inb.got = from; inb.part = haveParts; inb.upto = from;
    ctl.stats.wants++;
    inb.at = Date.now();
    inb.asked = true;
    if (!S.sendMsg(to, { t: 'want', fid: e.fid, from: from })) { requeue(ctl, e.fid, 'unsent', true); return; }
    M.ui.sync(ctl);
  }

  function partPrefix(ctl, fp) { return 'collab:part:' + ctl.sid + ':' + hashOf(fp) + ':'; }
  function countParts(keys) {
    const have = Object.create(null);
    (keys || []).forEach(function (k) { const n = +String(k).split(':').pop(); if (n >= 0) have[n] = 1; });
    let n = 0;
    while (have[n]) n++;
    return n;
  }
  async function serve(ctl, toMid, fid, from) {
    const S = ctl.S;
    const e = ctl.mine[fid];
    if (!e || !e._file) { S.sendMsg(toMid, { t: 'mf', files: [{ fid: fid, fp: fid, size: 0, kind: 'video', name: '', lm: 0, layers: [], miss: 1 }], fonts: [] }); return; }
    const file = e._file;
    const start = (from >= 0 && from < file.size) ? from : 0;
    const xids = Object.keys(ctl.out);
    let live = 0;
    for (let i = 0; i < xids.length; i++) {
      const j = ctl.out[xids[i]];
      if (!j || j.to !== toMid || j.stop) continue;
      if (j.fid === fid) { j.stop = true; continue; }
      live++;
    }
    while (live >= LIM.IN_FLIGHT) {
      let old = null;
      for (let i = 0; i < xids.length; i++) {
        const j = ctl.out[xids[i]];
        if (!j || j.to !== toMid || j.stop) continue;
        if (!old || (j.at || 0) < (old.at || 0)) old = j;
      }
      if (!old) break;
      old.stop = true;
      live--;
    }
    const xid = ctl.nextXid++;
    const job = { xid: xid, to: toMid, fid: fid, from: start, off: start, size: file.size, upto: start, stop: false, at: Date.now() };
    ctl.out[xid] = job;
    const ep = S.endpoint(toMid);
    const head = enc ? enc.encode(JSON.stringify({ fid: fid, from: start, size: file.size, kind: e.kind === 'font' ? 'font' : 'media' })) : null;
    if (!S.sendBulk(toMid, frame(T_START, xid, 0, head))) { delete ctl.out[xid]; return; }
    let seq = 1, turn = Date.now();
    while (job.off < file.size && !job.stop) {
      if (S.endpoint(toMid) !== ep || (ep && ep.open === false)) break;
      const t = Date.now();
      if (t - turn > pausedGap()) job.at = t;
      turn = t;
      if (t - job.at > sendStallMs()) break;
      if (ep && ep.bufferedAmount && ep.bufferedAmount('bulk') > LIM.BUFFER_HIGH) { await sleep(25); continue; }
      if (job.off - job.upto > LIM.WINDOW) { await sleep(25); continue; }
      const end = Math.min(job.off + LIM.CHUNK, file.size);
      let bytes;
      try { bytes = new Uint8Array(await file.slice(job.off, end).arrayBuffer()); }
      catch (x) { break; }
      if (job.stop) break;
      if (!S.sendBulk(toMid, frame(T_DATA, xid, seq++, bytes))) break;
      job.off = end;
      job.at = Date.now();
      ctl.stats.sentBytes += bytes.length;
    }
    delete ctl.out[xid];
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function onBulkFrame(ctl, fromMid, buf) {
    const f = unframe(buf);
    if (!f) return;
    if (f.type === T_START) {
      let h = null;
      try { h = JSON.parse(dec ? dec.decode(f.body) : ''); } catch (x) { return; }
      if (!h || typeof h.fid !== 'string') return;
      const inb = ctl.inb[h.fid];
      if (!inb) return;
      if (inb.asked === false) return;
      const src = ctl.S.isOwner ? (inb.e.from || null) : 'h';
      if (src && fromMid && fromMid !== src) return;
      const sentFrom = (+h.from >= 0) ? +h.from : 0;
      if (sentFrom !== inb.from) {
        if (sentFrom !== 0) { abort(ctl, h.fid, 'offset'); dropParts(ctl, h.fid); tried(ctl, h.fid); ctl.dirty = true; return; }
        inb.chain = (inb.chain || Promise.resolve()).then(function () { return dropParts(ctl, h.fid); }).catch(function () {});
        inb.part = 0;
      }
      const key = xkeyOf(fromMid, f.xid);
      ctl.byXid = ctl.byXid || Object.create(null);
      if (inb.xkey && inb.xkey !== key) delete ctl.byXid[inb.xkey];
      inb.xid = f.xid;
      inb.xkey = key;
      inb.from = sentFrom;
      inb.got = inb.from;
      inb.upto = inb.from;
      inb.buf = []; inb.bufLen = 0;
      inb.at = Date.now();
      ctl.byXid[key] = h.fid;
      return;
    }
    if (f.type !== T_DATA) return;
    const fid = ctl.byXid && ctl.byXid[xkeyOf(fromMid, f.xid)];
    const inb = fid && ctl.inb[fid];
    if (!inb) return;
    if (inb.got + f.body.length > inb.e.size) { abort(ctl, fid, 'oversize'); tried(ctl, fid); ctl.dirty = true; return; }
    inb.buf.push(f.body.slice());
    inb.at = Date.now();
    inb.bufLen += f.body.length;
    inb.got += f.body.length;
    ctl.bytesGot += f.body.length;
    ctl.stats.gotBytes += f.body.length;
    if (inb.bufLen >= LIM.PART || inb.got >= inb.e.size) await flushPart(ctl, inb, inb.got >= inb.e.size);
    ctl._paintSoon = true;
    const now = Date.now();
    if (now - (ctl._uiAt || 0) >= 100) { ctl._uiAt = now; M.ui.sync(ctl); }
  }
  function xkeyOf(mid, xid) { return (mid == null ? '?' : String(mid)) + '\u0000' + (xid >>> 0); }
  function flushPart(ctl, inb, last) {
    const n = inb.part++;
    const blob = new Blob(inb.buf, inb.e.mime ? { type: inb.e.mime } : undefined);
    inb.buf = []; inb.bufLen = 0;
    const upto = inb.got;
    inb.writing = (inb.writing || 0) + 1;
    const job = (inb.chain || Promise.resolve()).then(async function () {
      if (inb.dead) return;
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      let ok = false;
      try {
        ok = await FM.storage.collabPut(partPrefix(ctl, inb.e.fp) + n, { v: 1, sid: ctl.sid, fp: inb.e.fp, n: n, at: Date.now(), blob: blob });
      } catch (e) { ok = false; }
      FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
      if (!ok) { outOfRoom(ctl, inb.fid); return; }
      inb.upto = Math.max(inb.upto, upto);
      ctl.S.sendMsg(ctl.S.isOwner ? inb.e.from : 'h', { t: 'ok', xid: inb.xid, upto: inb.upto });
      if (last) await complete(ctl, inb);
    });
    inb.chain = job.catch(function (e) { C.lastError = e; }).then(function () { inb.writing = Math.max(0, (inb.writing || 1) - 1); inb.at = Date.now(); });
    return inb.chain;
  }
  function outOfRoom(ctl, fid) {
    ctl.failed++;
    ctl.full = true;
    ctl.skip = true;
    abort(ctl, fid, 'full');
    const q = ctl.queue.splice(0, ctl.queue.length);
    q.forEach(function (f) { delete ctl.wanted[f]; ctl.failed++; });
    dropParts(ctl, fid);
    M.ui.sync(ctl);
  }
  function abort(ctl, fid, why) {
    const inb = ctl.inb[fid];
    delete ctl.wanted[fid];
    if (inb) {
      inb.dead = true;
      delete ctl.inb[fid];
      if (ctl.byXid && inb.xkey) delete ctl.byXid[inb.xkey];
    }
    ctl.lastAbort = why || 'abort';
  }
  function requeue(ctl, fid, why, quiet) {
    const inb = ctl.inb[fid];
    if (!inb) return false;
    inb.dead = true;
    delete ctl.inb[fid];
    if (ctl.byXid && inb.xkey) delete ctl.byXid[inb.xkey];
    ctl.bytesGot = Math.max(0, ctl.bytesGot - Math.max(0, (inb.got || 0) - (inb.upto || 0)));
    ctl.lastAbort = why || 'requeue';
    if (ctl.wanted[fid] && ctl.queue.indexOf(fid) < 0) ctl.queue.unshift(fid);
    if (!quiet) ctl.dirty = true;
    return true;
  }
  function stallMs() { return (M._stallOverride != null) ? M._stallOverride : LIM.STALL; }
  function sendStallMs() {
    const g = (C.link && typeof C.link.grace === 'function') ? C.link.grace() : ((C.LIMITS && C.LIMITS.LINK_GRACE) || 120000);
    return Math.max(stallMs(), +g || 0);
  }
  function pausedGap() { return 2 * ((C.LIMITS && C.LIMITS.PING) || 2000); }
  function stallCheck(ctl, t) {
    const gap = ctl._stallAt ? t - ctl._stallAt : 0;
    ctl._stallAt = t;
    const paused = gap > pausedGap();
    const win = stallMs();
    Object.keys(ctl.inb).forEach(function (fid) {
      const inb = ctl.inb[fid];
      if (paused || inb.writing > 0 || !inb.asked || !inb.at) { inb.at = t; return; }
      if (t - inb.at > win) { ctl.stats.stalls = (ctl.stats.stalls || 0) + 1; requeue(ctl, fid, 'stall'); }
    });
  }
  function tried(ctl, fid) {
    const t = (ctl.tries[fid] || 0) + 1;
    ctl.tries[fid] = t;
    if (t >= LIM.TRIES) { ctl.bad[fid] = 1; ctl.failed++; M.ui.sync(ctl); }
    return t;
  }

  function dropParts(ctl, fid) {
    const e = ctl.peer[fid];
    if (!e) return Promise.resolve();
    return FM.storage.collabKeys(partPrefix(ctl, e.fp)).then(function (keys) {
      return Promise.all((keys || []).map(function (k) { return FM.storage.collabDel(k); }));
    }).catch(function () {});
  }
  async function complete(ctl, inb) {
    FM._importing = (FM._importing || 0) + 1;
    try {
    const e = inb.e;
    delete ctl.inb[e.fid];
    if (ctl.byXid && inb.xkey) delete ctl.byXid[inb.xkey];
    let parts = [];
    try {
      const n = inb.part;
      for (let i = 0; i < n; i++) {
        const rec = await FM.storage.collabGet(partPrefix(ctl, e.fp) + i);
        if (!rec || !rec.blob) { abort(ctl, e.fid, 'gap'); tried(ctl, e.fid); ctl.dirty = true; return; }
        parts.push(rec.blob);
      }
    } catch (x) { abort(ctl, e.fid, 'read'); tried(ctl, e.fid); ctl.dirty = true; return; }
    const file = new File(parts, e.name || 'media', { type: e.mime || '', lastModified: e.lm || 0 });
    if (file.size !== e.size) { await dropParts(ctl, e.fid); delete ctl.wanted[e.fid]; tried(ctl, e.fid); ctl.dirty = true; return; }
    ctl.held.push({ e: e, file: file });
    ctl.dirty = true;
    await applyHeld(ctl);
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  }

  async function applyHeld(ctl) {
    if (!ctl.held.length) return;
    const A = ctl.S.adapter;
    if ((A.frozen && A.frozen()) || (A.busy && A.busy())) return;
    const jobs = ctl.held.splice(0, ctl.held.length);
    FM._importing = (FM._importing || 0) + 1;
    try {
      for (let i = 0; i < jobs.length; i++) await applyFile(ctl, jobs[i].e, jobs[i].file);
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  }

  async function applyFile(ctl, e, file) {
    if (e.kind === 'font') {
      let ok = false;
      try {
        if (FM.fonts && FM.fonts.applyEmbedded) {
          const durl = await new Promise(function (res) { const r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { res(null); }; r.readAsDataURL(file); });
          if (durl) {
            const had = fontHere(e);
            await FM.fonts.applyEmbedded({ x: { name: e.name, family: e.family, css: e.css, dataURL: durl } });
            ok = true;
            if (!had) {
              const got = (FM.fonts.list() || []).filter(function (x) { return x && x.family === e.family; })[0];
              if (got && got.id) ctl.fontsIn[got.id] = got.css || e.css;
            }
          }
        }
      } catch (x) { ok = false; }
      ctl.have[e.fid] = 1;
      delete ctl.wanted[e.fid];
      ctl.filesDone++;
      await dropParts(ctl, e.fid);
      ctl.S.sendMsg(ctl.S.isOwner ? e.from : 'h', { t: 'have', fid: e.fid });
      if (ok && FM.requestRender) FM.requestRender();
      M.ui.sync(ctl);
      return ok;
    }
    if (e.kind === 'image') {
      const big = await overPixels(file);
      if (big) { refuseHuge(ctl, e, big); return false; }
    }
    const v = ctl.S.adapter.view();
    const byId = Object.create(null);
    ((v && v.layers) || []).forEach(function (l) { if (l && l.id) byId[l.id] = l; });
    let wrote = 0;
    for (let i = 0; i < e.layers.length; i++) {
      const lid = e.layers[i][0], rev = e.layers[i][1];
      if (!byId[lid]) continue;
      if (!carriesMedia(byId[lid])) continue;
      if (isForeign(ctl, lid)) continue;
      if ((byId[lid].mediaRev || 0) > (rev || 0)) continue;
      if ((rev || 0) !== (byId[lid].mediaRev || 0)) continue;
      const ok = await writeRecord(ctl, lid, rev, file, e.kind);
      if (!ok) { outOfRoom(ctl, e.fid); return false; }
      wrote++;
    }
    ctl.have[e.fid] = 1;
    delete ctl.wanted[e.fid];
    ctl.filesDone++;
    await dropParts(ctl, e.fid);
    ctl.S.sendMsg(ctl.S.isOwner ? e.from : 'h', { t: 'have', fid: e.fid });
    if (ctl.S.isOwner && FM.storage && FM.storage.save) { try { FM.storage.save(); } catch (x) {} }
    ctl.dirty = true;
    if (wrote) {
      if (FM.requestRender) FM.requestRender();
      if (FM.timeline && FM.timeline.rebuild) { try { FM.timeline.rebuild(); } catch (x) {} }
      M.paint(ctl.S);
    }
    M.ui.sync(ctl);
    return true;
  }
  async function pictureSize(file) {
    let b = null;
    try { b = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()); } catch (x) { return null; }
    const n = b.length;
    const be16 = function (o) { return (b[o] << 8) | b[o + 1]; };
    const be32 = function (o) { return (b[o] * 16777216) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]); };
    const le16 = function (o) { return b[o] | (b[o + 1] << 8); };
    const le24 = function (o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16); };
    const le32 = function (o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + (b[o + 3] * 16777216); };
    const tag = function (o) { return o + 4 <= n ? String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]) : ''; };
    if (n >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && tag(12) === 'IHDR') return { w: be32(16), h: be32(20) };
    if (n >= 10 && tag(0) === 'GIF8') return { w: le16(6), h: le16(8) };
    if (n >= 26 && b[0] === 0x42 && b[1] === 0x4d) {
      if (le32(14) === 12) return { w: le16(18), h: le16(20) };
      const bw = le32(18), bh = le32(22);
      return { w: bw > 2147483647 ? 4294967296 - bw : bw, h: bh > 2147483647 ? 4294967296 - bh : bh };
    }
    if (n >= 30 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
      const t = tag(12);
      if (t === 'VP8X') return { w: 1 + le24(24), h: 1 + le24(27) };
      if (t === 'VP8L' && b[20] === 0x2f) { const v = le32(21); return { w: (v % 16384) + 1, h: (Math.floor(v / 16384) % 16384) + 1 }; }
      if (t === 'VP8 ') return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
      return null;
    }
    if (n >= 4 && b[0] === 0xff && b[1] === 0xd8) {
      let o = 2;
      while (o + 4 <= n) {
        if (b[o] !== 0xff) return null;
        const m = b[o + 1];
        if (m === 0xff) { o++; continue; }
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { o += 2; continue; }
        if (m === 0xd9 || m === 0xda) return null;
        const len = be16(o + 2);
        if (len < 2) return null;
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return o + 9 <= n ? { w: be16(o + 7), h: be16(o + 5) } : null;
        o += 2 + len;
      }
      return null;
    }
    if (n >= 12 && tag(4) === 'ftyp') {
      let best = null;
      for (let o = 4; o + 16 <= n; o++) {
        if (b[o] !== 0x69 || tag(o) !== 'ispe') continue;
        const w = be32(o + 8), h = be32(o + 12);
        if (!best || w * h > best.w * best.h) best = { w: w, h: h };
      }
      return best;
    }
    return null;
  }
  async function overPixels(file) {
    let d = await pictureSize(file);
    if (!d || !(d.w > 0 && d.h > 0)) {
      d = null;
      try {
        const r = await FM.loadImageFile(file, { still: true });
        if (r && r.width > 0 && r.height > 0) d = { w: r.width, h: r.height };
        if (r && r.url) { try { URL.revokeObjectURL(r.url); } catch (x) {} }
      } catch (x) { d = null; }
    }
    return (d && d.w * d.h > LIM.IMAGE_PX) ? d : null;
  }
  function refuseHuge(ctl, e, d) {
    ctl.bad[e.fid] = 1;
    delete ctl.wanted[e.fid];
    ctl.failed++;
    ctl.dirty = true;
    dropParts(ctl, e.fid);
    if (FM.toast) {
      try { FM.toast('A friend’s picture “' + clean(e.name || 'image', 60) + '” is ' + d.w + ' × ' + d.h + ': too big to open on this device, so it was not saved here', 5200); } catch (x) {}
    }
    M.ui.sync(ctl);
  }
  async function writeRecord(ctl, lid, rev, file, kind) {
    if (isForeign(ctl, lid)) return true;
    FM._mediaBusy = (FM._mediaBusy || 0) + 1;
    let ok = false;
    try { ok = await FM.storage.writeMedia(lid, { file: file, kind: kind, rev: rev || 0 }); }
    catch (x) { ok = false; }
    FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
    if (!ok) return false;
    ctl.stats.writes++;
    let rec = null;
    try { rec = (kind === 'image') ? await FM.loadImageFile(file) : await FM.loadVideoFile(file); }
    catch (x) { rec = null; }
    if (rec) {
      rec.rev = rev || 0;
      rec.file = rec.file || file;
      FM.media.set(lid, rec);
      if (rec.kind === 'video' && rec.el && FM.wireVideoRepaint) { try { FM.wireVideoRepaint(rec); } catch (x) {} }
    }
    return true;
  }
  M.onCtl = function (S, fromMid, msg) {
    const ctl = ctlOf(S);
    if (!ctl || !msg) return false;
    switch (msg.t) {
      case 'mf':
      case 'ann':
        onManifest(ctl, fromMid || (S.isOwner ? null : 'h'), msg);
        kick(ctl);
        return true;
      case 'want': {
        if (typeof msg.fid !== 'string') return true;
        serve(ctl, fromMid || 'h', msg.fid.slice(0, 64), Math.max(0, +msg.from || 0));
        return true;
      }
      case 'ok': {
        const job = ctl.out[+msg.xid];
        const src = fromMid || (S.isOwner ? null : 'h');
        const n = +msg.upto;
        if (job && job.to === src && n >= 0) {
          const was = job.upto;
          job.upto = Math.max(job.upto, Math.min(n, job.off));
          if (job.upto > was) job.at = Date.now();
        }
        return true;
      }
      case 'have':
        return true;
      default:
        return false;
    }
  };
  M.forget = function (S, mid) {
    const ctl = ctlOf(S);
    if (!ctl || mid == null) return false;
    delete ctl.told[mid];
    Object.keys(ctl.out).forEach(function (x) { const j = ctl.out[x]; if (j && j.to === mid) j.stop = true; });
    let n = 0;
    Object.keys(ctl.inb).forEach(function (fid) { const inb = ctl.inb[fid]; if (inb && inb.to === mid && requeue(ctl, fid, 'gone')) n++; });
    if (n) kick(ctl);
    return true;
  };
  M.relink = function (S) {
    const ctl = ctlOf(S);
    if (!ctl || S.isOwner) return 0;
    const ep = S.endpoint ? S.endpoint('h') : null;
    if (ep === ctl._relinkEp) return 0;
    ctl._relinkEp = ep;
    Object.keys(ctl.out).forEach(function (x) { ctl.out[x].stop = true; });
    let n = 0;
    Object.keys(ctl.inb).forEach(function (fid) { if (requeue(ctl, fid, 'relink')) n++; });
    if (n || ctl.queue.length) kick(ctl);
    return n;
  };

  M.onBulk = function (S, fromMid, buf) {
    const ctl = ctlOf(S);
    if (!ctl) return false;
    onBulkFrame(ctl, fromMid, buf);
    return true;
  };

  let kickTimer = null;
  function kick(ctl) {
    ctl.dirty = true;
    if (kickTimer) return;
    kickTimer = setTimeout(function () { kickTimer = null; if (ctl.S && ctl.S.active) reconcile(ctl); }, 0);
  }
  M.tick = function (S) {
    const ctl = ctlOf(S);
    if (!ctl) return 0;
    if (ctl.held.length) applyHeld(ctl);
    const t = Date.now();
    if (!S.isOwner && ctl._relinkEp === undefined && S.online && S.endpoint) ctl._relinkEp = S.endpoint('h') || undefined;
    stallCheck(ctl, t);
    if (!ctl.dirty && (t - (ctl.lastSweep || 0)) < LIM.SWEEP) return 0;
    ctl.lastSweep = t;
    reconcile(ctl);
    return 1;
  };
  M.exportGate = function () {
    const S = C.session;
    if (!S || !C.active) return Promise.resolve(true);
    const room = (S.settings || {});
    if (!S.isOwner && (S.role === 'viewer' || S.role === 'commenter') && room.roExport === false) {
      return ask({ title: 'Exporting is off for viewers', message: 'The owner has turned off exporting for viewers and commenters in this project.', ok: 'OK', cancel: 'Close' })
        .then(function () { return false; });
    }
    const p = M.pending(S);
    if (!p.n && p.skipped) {
      return ask({
        title: p.skipped === 1 ? '1 clip was not downloaded' : p.skipped + ' clips were not downloaded',
        message: 'You chose not to download the shared media, so exporting now leaves ' + (p.skipped === 1 ? 'that clip' : 'those clips') + ' out of the video. Tap the media card to download ' + (p.skipped === 1 ? 'it' : 'them') + ' first.',
        ok: 'Export anyway', cancel: 'Cancel'
      });
    }
    if (!p.n) return Promise.resolve(true);
    return ask({
      title: p.n === 1 ? '1 clip is still arriving (' + p.pct + '%)' : p.n + ' clips are still arriving (' + p.pct + '%)',
      message: 'Exporting now leaves those clips out of the video. They are still downloading in the background.',
      ok: 'Export anyway', cancel: 'Wait'
    });
  };
  M.paint = function (S) {
    const ctl = ctlOf(S || C.session);
    const at = FM.timeline && FM.timeline.host ? FM.timeline.host() : null;
    if (!at) return 0;
    const missing = ctl ? M.missingLayers(S || C.session) : Object.create(null);
    let n = 0;
    const clips = at.items(), least = at.simple ? new Map() : null;
    if (least) Object.keys(missing).forEach(function (id) { const e = at.els(id)[0]; if (e && !(least.get(e) <= missing[id])) least.set(e, missing[id]); });
    for (let i = 0; i < clips.length; i++) {
      const el = clips[i];
      const id = el.getAttribute('data-id');
      const pct = least ? (least.has(el) ? least.get(el) : null) : (id && missing[id] !== undefined) ? missing[id] : null;
      let bar = el.querySelector('.cm-prog');
      if (pct === null) {
        el.classList.remove('cm-missing');
        if (bar) bar.remove();
        continue;
      }
      el.classList.add('cm-missing');
      if (!bar && id) { bar = document.createElement('div'); bar.className = 'cm-prog'; el.appendChild(bar); }
      if (bar) bar.style.width = Math.max(2, pct) + '%';
      n++;
    }
    return n;
  };
  const UI = {};
  let cardEl = null, barEl = null, textEl = null, subEl = null;

  UI.el = function () { return cardEl; };
  UI.hide = function () {
    if (cardEl && cardEl.parentNode) cardEl.parentNode.removeChild(cardEl);
    cardEl = null; barEl = null; textEl = null; subEl = null;
  };
  function sigOf(ctl) { return ctl.failed ? ('f' + ctl.failed + (ctl.full ? '!' : '')) : (deferredN(ctl) ? 'd' + deferredN(ctl) : 'ok'); }
  UI.sync = function (ctl) {
    if (!ctl) return UI.hide();
    UI._ctl = ctl;
    const pend = ctl.queue.length + Object.keys(ctl.inb).length + ctl.held.length;
    const failed = ctl.failed;
    const later = deferredN(ctl);
    if (C.ui && C.ui.syncWake) { try { C.ui.syncWake(); } catch (e) {} }
    if (!pend && !failed && !later) { ctl.cardHidden = null; return UI.hide(); }
    if (ctl.cardHidden === sigOf(ctl)) return UI.hide();
    ctl.cardHidden = null;
    if (!cardEl) {
      cardEl = document.createElement('div');
      cardEl.id = 'collab-media';
      cardEl.className = 'collab-media';
      cardEl.setAttribute('role', 'status');
      textEl = document.createElement('div'); textEl.className = 'cm-title';
      subEl = document.createElement('div'); subEl.className = 'cm-sub';
      const track = document.createElement('div'); track.className = 'cm-track';
      barEl = document.createElement('div'); barEl.className = 'cm-bar';
      track.appendChild(barEl);
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'cm-close'; x.textContent = '×';
      x.setAttribute('aria-label', 'Hide');
      if (FM.drawnX) FM.drawnX(x, 18);
      x.addEventListener('click', function () { const c = UI._ctl; if (c) c.cardHidden = sigOf(c); UI.hide(); });
      cardEl.appendChild(textEl); cardEl.appendChild(subEl); cardEl.appendChild(track); cardEl.appendChild(x);
      (document.getElementById('stage') || document.body).appendChild(cardEl);
    }
    const pct = ctl.bytesWant ? Math.min(100, Math.round(ctl.bytesGot / ctl.bytesWant * 100)) : 0;
    let more = cardEl.querySelector('.cm-now');
    if (later && !pend && !failed) {
      cardEl.classList.add('warn');
      textEl.textContent = 'Media not downloaded';
      subEl.textContent = later === 1 ? '1 clip is blank on this device.' : later + ' clips are blank on this device.';
      barEl.style.width = '0%';
      if (!more) {
        more = document.createElement('button');
        more.type = 'button'; more.className = 'cm-now'; more.textContent = 'Download now';
        more.addEventListener('click', function () { const c = UI._ctl; if (c) M.resume(c.S); });
        cardEl.insertBefore(more, cardEl.querySelector('.cm-close'));
      }
      return cardEl;
    }
    if (more) more.remove();
    if (failed && !pend) {
      cardEl.classList.add('warn');
      textEl.textContent = ctl.full ? 'This device is full' : 'Some media was skipped';
      subEl.textContent = failed === 1 ? '1 clip could not be saved here. It stays on the other device.'
        : failed + ' clips could not be saved here. They stay on the other device.';
      barEl.style.width = '100%';
      return cardEl;
    }
    cardEl.classList.toggle('warn', !!failed);
    textEl.textContent = 'Receiving media';
    subEl.textContent = (ctl.filesDone + ' of ' + ctl.files + ' · ' + pct + '%')
      + (failed ? ' · ' + failed + ' skipped' : '')
      + ((FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone()) ? ' · keep this screen on until it finishes' : '');
    barEl.style.width = Math.max(2, pct) + '%';
    return cardEl;
  };
  M.ui = UI;
  M.gcParts = async function (opts) {
    const o = opts || {};
    const now = o.now || Date.now();
    const live = Object.create(null);
    const ctl = o.ctl || ctlOf(C.session);
    if (ctl) Object.keys(ctl.inb).forEach(function (fid) { live[partPrefix(ctl, ctl.inb[fid].e.fp)] = 1; });
    let keys = [];
    try { keys = await FM.storage.collabKeys('collab:part:'); } catch (e) { return 0; }
    let n = 0;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const pre = k.slice(0, k.lastIndexOf(':') + 1);
      if (live[pre]) continue;
      const rec = await FM.storage.collabGet(k);
      const at = (rec && rec.at) || 0;
      const mine = o.sid ? (rec && rec.sid === o.sid) : false;
      if (!mine && at && (now - at) < LIM.PART_TTL) continue;
      if (mine && (now - at) < LIM.PART_TTL && !o.force) continue;
      await FM.storage.collabDel(k);
      n++;
    }
    return n;
  };
  M._ctl = ctlOf;
  M._reconcile = function (S) { const c = ctlOf(S); return c ? reconcile(c) : Promise.resolve(); };
  M._scanLocal = function (S) { const c = ctlOf(S); return c ? scanLocal(c) : Promise.resolve(null); };
  M._partPrefix = function (S, fp) { const c = ctlOf(S); return c ? partPrefix(c, fp) : null; };
  M._fid = fidOf;
  M._fp = fpOf;
  M._frame = frame;
  M._unframe = unframe;

  C.media = M;

})(window.FM);
