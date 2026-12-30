window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const INDEX = 'fm.medialib';
  const THUMB = 'libthumb2:';
  const MAX = 300;
  const memThumb = new Map();
  const THUMB_PX = 200, THUMB_MAX = 400, THUMB_LONG = 870;
  const BIG = THUMB + 'big:';
  const memBig = new Map();
  function readIndex() { return FM.storage.listFor(INDEX); }
  function writeIndex(list) { FM.storage.saveList(INDEX, list.slice(0, MAX), true); }
  function newMid() { return 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function fingerprint(file) {
    if (!file) return '';
    return [file.name || '', file.size || 0, file.lastModified || 0].join('|');
  }
  function isLib(k) { return typeof k === 'string' && k.indexOf('lib:') === 0; }
  function entryOf(rec, key) {
    const fname = rec.file.name || '', ftype = rec.file.type || '';
    const saysAudio = /^audio\//i.test(ftype);
    const saysVideo = !saysAudio && (/^video\//i.test(ftype) || /\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(fname));
    const isAud = (rec.kind || 'image') !== 'image' && !(rec.width > 0 && rec.height > 0) && !saysVideo;
    return {
      mid: newMid(), key: key, fp: fingerprint(rec.file),
      name: rec.file.name || (isAud ? 'Audio' : rec.kind === 'video' ? 'Video' : 'Photo'),
      kind: rec.kind || 'image',
      type: ftype,
      audio: isAud,
      w: rec.width || 0, h: rec.height || 0,
      dur: rec.kind === 'video' ? (rec.duration || 0) : 0,
      size: rec.file.size || 0,
      added: Date.now(),
    };
  }
  function rekey(mid, from, to) {
    const list = readIndex(), me = list.find(x => x.mid === mid);
    if (!me || me.key !== from || !isLib(to)) return false;
    me.key = to;
    writeIndex(list);
    return true;
  }
  const inFlight = new Set();
  const landed = new Map();
  let clock = 0;
  const PREPARING = 'Preparing…';
  let preparingNow = 0;

  FM.mediaLib = {
    list() { return readIndex(); },
    entryFor(rec, key) { if (!rec || !rec.file) return null; const e = entryOf(rec, isLib(rec.ref) ? rec.ref : key); e.added = rec.file.lastModified || 0; return e; },
    add(rec, key) {
      if (!rec || !key || !rec.file) return null;
      const fp = fingerprint(rec.file);
      const list = readIndex();
      const shared = isLib(rec.ref) ? rec.ref : null;
      const hit = list.find(e => e.fp === fp) || (shared ? list.find(e => e.key === shared) : null);
      if (hit) {
        hit.added = Date.now();
        if (!hit.key) hit.key = shared || key;
        writeIndex([hit].concat(list.filter(e => e !== hit)));
        return hit.mid;
      }
      const entry = entryOf(rec, shared || key);
      writeIndex([entry].concat(list));
      return entry.mid;
    },
    isAudio(e) { return !!e && (e.audio === true || (e.audio === undefined && e.kind !== 'image' && !e.w && !e.h)); },
    keys() { return readIndex().map(e => e.key).filter(Boolean); },

    async getFile(mid) {
      const e = readIndex().find(x => x.mid === mid);
      if (!e) return null;
      const rec = await FM.storage.readMedia(e.key);
      return rec && rec.file ? rec.file : null;
    },
    async use(mid, opts) {
      const e = readIndex().find(x => x.mid === mid);
      if (!e) return false;
      const st = FM.storage;
      const openId = () => (st && st.openProjectId) ? st.openProjectId() : null;
      const tappedIn = openId();
      const flight = mid + '|' + tappedIn;
      if (inFlight.has(flight)) return false;
      const tappedAt = ++clock;
      const moved = () => openId() !== tappedIn;
      const gaveUp = () => {
        const here = mid + '|' + openId();
        if (!inFlight.has(here) && !((landed.get(here) || 0) > tappedAt) && FM.toast) FM.toast('Not added. You switched projects', 4000);
        return false;
      };
      const gone = () => {
        for (const f of inFlight) {
          if (f !== flight && f.indexOf(mid + '|') === 0) { if (FM.toast) FM.toast('Still copying that file. Tap it again in a moment'); return false; }
        }
        const me = readIndex().find(x => x.mid === mid);
        if (me && me.key === e.key) this.remove(mid);
        if (FM.toast) FM.toast('That file is no longer stored. Import it again');
        return false;
      };
      inFlight.add(flight);
      FM._importing = (FM._importing || 0) + 1;
      let preparing = false;
      const prepare = () => {
        if (preparing) return;
        preparing = true; preparingNow++;
        if (FM.toast) FM.toast(PREPARING, 0);
      };
      try {
        if (typeof e.key !== 'string' || !e.key) return gone();
        let rec = await st.readMedia(e.key, { strict: true });
        if (!isLib(e.key) && !(rec && rec.file && (!e.fp || fingerprint(rec.file) === e.fp)) && st.pendingSaves && st.pendingSaves() && st.settled) {
          prepare();
          await st.settled();
          rec = await st.readMedia(e.key, { strict: true });
        }
        if (!rec || !rec.file) return gone();
        let mine = !e.fp || fingerprint(rec.file) === e.fp;
        if (!mine && !isLib(e.key)) {
          const live = FM.media && FM.media.get ? FM.media.get(e.key) : null;
          if (live && live.file && fingerprint(live.file) === e.fp) { rec = { file: live.file, kind: live.kind || e.kind }; mine = true; }
          else if (e.size && rec.file.size !== e.size) return gone();
        }
        let file = rec.file, ref = null, fileKey = e.key;
        if (isLib(e.key)) ref = e.key;
        else if (mine) {
          if (isLib(rec.ref)) { ref = fileKey = rec.ref; rekey(mid, e.key, rec.ref); }
          else if (st.shareMedia) {
            prepare();
            const sh = await st.shareMedia(mid, rec);
            if (sh) { file = sh.file; ref = fileKey = sh.key; rekey(mid, e.key, sh.key); }
          }
        }
        if (moved()) return gaveUp();
        const loaded = e.kind === 'image' ? await FM.loadImageFile(file) : await FM.loadVideoFile(file);
        if (moved()) { try { if (loaded && loaded.url) URL.revokeObjectURL(loaded.url); } catch (x) {} return gaveUp(); }
        if (ref) loaded.ref = ref;
        loaded.fileKey = fileKey;
        if (opts && typeof opts.place === 'function') {
          if ((await opts.place(loaded)) === false) {
            try { if (FM.letGoMedia && FM._releaseMediaRecord) FM.letGoMedia(loaded); else if (loaded && loaded.url) URL.revokeObjectURL(loaded.url); } catch (x) {}
            return false;
          }
        } else FM.addMediaLayer(loaded);
        landed.set(flight, ++clock);
        return true;
      } catch (err) {
        if (FM.toast) FM.toast('Could not open that file');
        return false;
      } finally {
        inFlight.delete(flight);
        FM._importing = Math.max(0, (FM._importing || 1) - 1);
        if (preparing && --preparingNow <= 0) {
          preparingNow = 0;
          const t = document.getElementById('toast');
          if (t && t.textContent === PREPARING && FM.hideToast) FM.hideToast();
        }
      }
    },
    async getThumb(mid, opts) {
      const ask = opts && +opts.px > 0 ? Math.min(THUMB_MAX, Math.round(+opts.px)) : 0;
      if (ask && ask > todayShort(mid)) return bigThumb(this, mid, ask);
      if (memThumb.has(mid)) return memThumb.get(mid);
      const e = readIndex().find(x => x.mid === mid);
      if (!e) return null;
      if (this.isAudio(e)) return null;
      const cached = await FM.storage.readMedia(THUMB + mid);
      if (typeof cached === 'string' && cached) { memThumb.set(mid, cached); return cached; }
      const url = await drawThumb(this, mid, e, THUMB_PX);
      if (url) { memThumb.set(mid, url); FM.storage.writeMedia(THUMB + mid, url); }
      return url;
    },
    _learn(mid, width, height) {
      const list = readIndex();
      const e = list.find(x => x.mid === mid);
      if (!e || e.fp !== '' || (e.w && e.h)) return false;
      const isSong = !(width > 0 && height > 0);
      e.w = width || 0; e.h = height || 0; e.audio = isSong;
      writeIndex(list);
      return true;
    },

    remove(mid) {
      writeIndex(readIndex().filter(e => e.mid !== mid));
      memThumb.delete(mid); memBig.delete(mid);
      if (FM.storage && FM.storage.removeMedia) { FM.storage.removeMedia(THUMB + mid); FM.storage.removeMedia(BIG + mid); }
    },
    counts() {
      let audio = 0, visual = 0;
      readIndex().forEach(e => { if (FM.mediaLib.isAudio(e)) audio++; else visual++; });
      return { audio: audio, visual: visual, total: audio + visual };
    },
    clear(kind) {
      const list = readIndex();
      const goes = e => !kind || (FM.mediaLib.isAudio(e) ? 'audio' : 'visual') === kind;
      const gone = list.filter(goes);
      gone.forEach(e => {
        memThumb.delete(e.mid); memBig.delete(e.mid);
        if (FM.storage && FM.storage.removeMedia) { FM.storage.removeMedia(THUMB + e.mid); FM.storage.removeMedia(BIG + e.mid); }
      });
      writeIndex(list.filter(e => !goes(e)));
      return gone.length;
    },
    repairBackfilled() {
      try { if (localStorage.getItem('fm.medialibAudioFix')) return 0; } catch (e) { return 0; }
      const list = readIndex();
      let n = 0;
      list.forEach(e => {
        if (!e || e.fp !== '' || e.kind === 'image') return;
        if (e.audio !== undefined) return;
        e.audio = false; n++;
      });
      if (n) writeIndex(list);
      try { localStorage.setItem('fm.medialibAudioFix', '1'); } catch (e) {}
      return n;
    },
    repairMisfiledVideos() {
      try { if (localStorage.getItem('fm.medialibVidFix')) return 0; } catch (e) { return 0; }
      const list = readIndex();
      let n = 0;
      list.forEach(e => {
        if (!e || e.audio !== true) return;
        const nm = e.name || '', ty = e.type || '';
        if (/^audio\//i.test(ty)) return;
        if (!(/^video\//i.test(ty) || /\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(nm))) return;
        e.audio = false; n++;
      });
      if (n) writeIndex(list);
      try { localStorage.setItem('fm.medialibVidFix', '1'); } catch (e) {}
      return n;
    },

    backfill() {
      try { if (localStorage.getItem('fm.medialibFilled')) return; } catch (e) { return; }
      const list = readIndex();
      const known = new Set(list.map(e => e.key));
      const found = [];
      for (let i = 0; i < localStorage.length; i++) {
        const lk = localStorage.key(i);
        if (!lk || lk.indexOf('fm.proj.') !== 0) continue;
        let doc = null;
        try { doc = JSON.parse(localStorage.getItem(lk)); } catch (e) { continue; }
        if (!doc || !Array.isArray(doc.layers)) continue;
        doc.layers.forEach(l => {
          if (!l || (l.type !== 'video' && l.type !== 'image')) return;
          if (known.has(l.id)) return;
          known.add(l.id);
          found.push({
            mid: newMid(), key: l.id, fp: '',
            name: l.name || (l.type === 'video' ? 'Video' : 'Photo'),
            kind: l.type, audio: false, w: 0, h: 0, dur: l.duration || 0, size: 0,
            added: (l._added || 0) || Date.now() - 1,
          });
        });
      }
      if (found.length) writeIndex(found.concat(list));
      try { localStorage.setItem('fm.medialibFilled', '1'); } catch (e) {}
    },
  };
  function frameReady(el) {
    if (!el) return Promise.resolve(false);
    if (el.readyState >= 2) return Promise.resolve(true);
    return new Promise(res => {
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        clearTimeout(timer);
        el.removeEventListener('seeked', finish);
        el.removeEventListener('loadeddata', finish);
        res(el.readyState >= 2);
      };
      const timer = setTimeout(finish, 3000);
      el.addEventListener('seeked', finish, { once: true });
      el.addEventListener('loadeddata', finish, { once: true });
      try { el.currentTime = Math.min(0.1, (el.duration || 1) / 10); } catch (e) {}
    });
  }
  async function drawThumb(lib, mid, e, N, short) {
    const file = await lib.getFile(mid);
    if (!file) return null;
    try {
      const loaded = e.kind === 'image' ? await FM.loadImageFile(file, { still: true }) : await FM.loadVideoFile(file);
      const ok = e.kind === 'image' ? true : await frameReady(loaded.el);
      lib._learn(mid, loaded.width, loaded.height);
      const url = ok ? makeThumb(loaded, N, short) : null;
      if (loaded.url) URL.revokeObjectURL(loaded.url);
      return url;
    } catch (err) { return null; }
  }
  function todayShort(mid) {
    const e = readIndex().find(x => x.mid === mid);
    const w = e ? +e.w : 0, h = e ? +e.h : 0;
    if (!(w > 0 && h > 0)) return THUMB_PX;
    const lo = Math.min(w, h), hi = Math.max(w, h);
    return Math.floor(Math.min(lo, THUMB_PX * lo / hi));
  }
  async function bigThumb(lib, mid, px) {
    const m = memBig.get(mid);
    if (m && typeof m.s === 'number' && m.s >= px) return m.url;
    const e = readIndex().find(x => x.mid === mid);
    if (!e || lib.isAudio(e)) return null;
    const cached = await FM.storage.readMedia(BIG + mid);
    if (cached && typeof cached.url === 'string' && cached.url && typeof cached.s === 'number' && cached.s >= px) { memBig.set(mid, cached); return cached.url; }
    const url = await drawThumb(lib, mid, e, px, true);
    if (url) { const v = { s: px, url: url }; memBig.set(mid, v); FM.storage.writeMedia(BIG + mid, v); }
    return url;
  }
  function makeThumb(rec, n, short) {
    try {
      const src = rec.el;
      if (src && src.readyState !== undefined && src.readyState < 2) return null;
      const sw = rec.width || src.videoWidth || src.naturalWidth || 0;
      const sh = rec.height || src.videoHeight || src.naturalHeight || 0;
      if (!sw || !sh) return null;
      const N = n || THUMB_PX;
      const c = document.createElement('canvas');
      const scale = short ? Math.min(N / Math.min(sw, sh), THUMB_LONG / Math.max(sw, sh), 1) : Math.min(N / sw, N / sh, 1);
      c.width = Math.max(1, Math.round(sw * scale));
      c.height = Math.max(1, Math.round(sh * scale));
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.72);
    } catch (e) { return null; }
  }
})(window.FM);
