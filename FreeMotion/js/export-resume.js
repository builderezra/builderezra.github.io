window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const JOB_KEY = 'xr:job';
  const PART_PREFIX = 'xr:part:';
  const FORMAT = 1;
  const MAX_BYTES = 512 << 20;
  const BATCH_BYTES = 3 << 20;
  const BATCH_CHUNKS = 60;
  const MAX_AGE_MS = 3 * 24 * 3600 * 1000;
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h.toString(16);
  }
  function signature(o) {
    let doc = '';
    try { doc = JSON.stringify({ project: o.project, layers: o.layers }, FM.jsonReplacerLive || FM.jsonReplacer); }
    catch (e) { doc = String(Math.random()); }
    return [FORMAT, appVersion(), o.w, o.h, o.fps, o.bitrate, o.codec, round6(o.from), round6(o.to), o.frames,
            o.audio ? 1 : 0, hash(doc)].join('|');
  }
  function appVersion() {
    try {
      const el = document.querySelector('.brand .ver') || document.querySelector('.ver');
      const m = el && String(el.textContent || '').match(/v\d[\d.]*/);
      return m ? m[0] : '';
    } catch (e) { return ''; }
  }
  function round6(n) { return Math.round((+n || 0) * 1e6) / 1e6; }
  function chunkRecord(chunk) {
    const d = new Uint8Array(chunk.byteLength);
    chunk.copyTo(d);
    return { k: chunk.type, ts: chunk.timestamp || 0, du: chunk.duration || 0, d: d };
  }
  function configRecord(meta) {
    const dc = meta && meta.decoderConfig;
    if (!dc) return null;
    let desc = null;
    if (dc.description) {
      const v = dc.description;
      const u8 = (v instanceof ArrayBuffer) ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      desc = u8.slice();
    }
    return { codec: dc.codec, codedWidth: dc.codedWidth, codedHeight: dc.codedHeight, description: desc };
  }
  function nextFrameForTs(lastTs, frameDurUs) {
    if (!(frameDurUs > 0) || !(lastTs >= 0)) return 0;
    return Math.round(lastTs / frameDurUs) + 1;
  }
  const TEMPORAL_FX = ['motionflow', 'framestutter', 'temporaldenoise', 'timewarp', 'moshbloom', 'deflicker', 'autograde', 'quality'];
  function prerollFrames(scene, fps, seamTime) {
    if (!scene || !FM.eachFx) return 0;
    let frames = 0;
    const maxOf = (v) => (v && Array.isArray(v.kf)) ? v.kf.reduce((m, k) => Math.max(m, +k.v || 0), 0) : (v == null ? 1 : Math.max(0, +v || 0));
    const peakOf = (v) => {
      let m = maxOf(v);
      if (v && Array.isArray(v.kf)) for (let i = 1; i < v.kf.length; i++) for (let j = 1; j < 24; j++) m = Math.max(m, +FM.evalProp(v, v.kf[i - 1].t + (v.kf[i].t - v.kf[i - 1].t) * j / 24) || 0);
      return m;
    };
    for (const layer of (scene.layers || [])) {
      FM.eachFx(layer, fx => {
        if (!fx || fx.enabled === false || TEMPORAL_FX.indexOf(fx.type) < 0) return;
        let need = 25;
        if (fx.type === 'motionflow' && Math.round(maxOf(fx.params && fx.params.style) ) === 2) {
          const persist = Math.min(0.96, 0.35 + peakOf(fx.params && fx.params.amount) * 0.3);
          const each = fps > 0 && scene.project && scene.project.fps > 0 ? Math.max(1, fps / scene.project.fps) : 1;
          need = Math.max(25, Math.ceil(Math.log(0.05) / Math.log(Math.max(0.01, Math.min(0.999, persist))) * each));
        }
        if (fx.type === 'timewarp' && fps > 0 && seamTime != null) {
          const dur = Math.max(0.05, maxOf(fx.params && fx.params.duration) || 2.5);
          const loop = Math.round(maxOf(fx.params && fx.params.loop) || 0) === 1;
          const tl = Math.max(0, seamTime - (layer.start || 0));
          const back = loop ? (tl - Math.floor(tl / dur) * dur)
                            : tl;
          need = Math.max(need, Math.ceil(back * fps) + 1);
        }
        if (fx.type === 'moshbloom' && fps > 0 && seamTime != null) {
          const fp = fx.params || {};
          const least = (v, d) => (v && Array.isArray(v.kf)) ? v.kf.reduce((m, k) => Math.min(m, Math.max(0, +k.v || 0)), Infinity) : (v == null ? d : Math.max(0, +v || 0));
          const back = Math.max(0, seamTime - (layer.start || 0)) - least(fp.hold, 0);
          if (back > 0) {
            let take = Math.ceil(back * fps) + 1;
            const heal = Math.min(1, least(fp.decay, 0.1));
            const cleanReset = fp.cuts != null && Math.round(maxOf(fp.cuts)) === 1;
            if (heal > 0 && heal < Infinity && !cleanReset) take = Math.min(take, Math.ceil(Math.log(0.02) / Math.log(1 - 0.5 * heal) * fps / 30));
            need = Math.max(need, take);
          }
        }
        if (fx.type === 'deflicker') {
          const sm = fx.params && fx.params.smooth;
          const tau = Math.max(0.1, Math.min(2, sm == null ? 0.5 : (maxOf(sm) || 0.5)));
          need = Math.max(need, Math.ceil(6 * tau * (fps > 0 ? fps : 30)));
        }
        if (fx.type === 'quality' && fx.params && fx.params.light != null && maxOf(fx.params.light) > 0) need = Math.max(need, Math.ceil(3 * (fps > 0 ? fps : 30)));
        if (fx.type === 'autograde') {
          const sm = fx.params && fx.params.smooth;
          const tau = Math.max(0, Math.min(2, sm == null ? 0.5 : maxOf(sm)));
          need = tau > 0 ? Math.max(25, Math.ceil(5 * tau * (fps > 0 ? fps : 30))) : 0;
        }
        if (need > frames) frames = need;
      });
    }
    return frames;
  }
  async function replayInto(muxer, saved) {
    const st = FM.storage;
    let fed = 0, lastTs = -1, parts = 0, bytes = 0, first = true;
    for (let i = 0; i < (saved.parts || 0); i++) {
      let part = null;
      try { part = await st.readMedia(PART_PREFIX + i); } catch (e) { part = null; }
      if (!part || !part.chunks || !part.chunks.length) break;
      let built = [], n = 0, hi = -1;
      try {
        for (const r of part.chunks) {
          built.push(new EncodedVideoChunk({ type: r.k, timestamp: r.ts, duration: r.du || undefined, data: r.d }));
          n += (r.d && r.d.byteLength) || 0;
          if (r.ts > hi) hi = r.ts;
        }
      } catch (e) { break; }
      for (const c of built) {
        muxer.addVideoChunk(c, first && saved.config ? { decoderConfig: saved.config } : undefined);
        first = false; fed++;
      }
      built = null; part = null;
      parts = i + 1; bytes += n;
      if (hi > lastTs) lastTs = hi;
    }
    return { chunks: fed, lastTs: lastTs, parts: parts, bytes: bytes };
  }

  async function clear() {
    const st = FM.storage;
    if (!st || !st.removeMedia) return;
    try { await st.removeMedia(JOB_KEY); } catch (e) {}
    let keys = [];
    try { keys = st.listMediaKeys ? await st.listMediaKeys(PART_PREFIX) : []; } catch (e) { keys = []; }
    for (const k of keys) { try { await st.removeMedia(k); } catch (e) {} }
  }
  async function sweep() {
    if (FM._exporting) return;
    const st = FM.storage;
    if (!st || !st.readMedia) return;
    let job = null;
    try { job = await st.readMedia(JOB_KEY); } catch (e) { job = null; }
    const stale = !job || job.v !== FORMAT || !job.updatedAt ||
                  (Date.now() - job.updatedAt) > MAX_AGE_MS || !(job.parts > 0);
    if (stale) { await clear(); return; }
    let keys = [];
    try { keys = st.listMediaKeys ? await st.listMediaKeys(PART_PREFIX) : []; } catch (e) { keys = []; }
    for (const k of keys) {
      const i = parseInt(k.slice(PART_PREFIX.length), 10);
      if (!(i >= 0) || i >= job.parts) { try { await st.removeMedia(k); } catch (e) {} }
    }
  }

  async function load(sig) {
    const st = FM.storage;
    if (!st || !st.readMedia) return null;
    let job = null;
    try { job = await st.readMedia(JOB_KEY); } catch (e) { return null; }
    if (!job || job.v !== FORMAT || job.sig !== sig) return null;
    if (!(job.parts > 0)) return null;
    if (!job.updatedAt || (Date.now() - job.updatedAt) > MAX_AGE_MS) return null;
    let first = null;
    try { first = await st.readMedia(PART_PREFIX + '0'); } catch (e) { first = null; }
    if (!first || !first.chunks || !first.chunks.length) return null;
    if (first.chunks[0].k !== 'key') return null;
    return {
      parts: job.parts, config: job.config || null, bytes: job.bytes || 0,
      lastTs: (job.lastTs == null) ? -1 : job.lastTs,
    };
  }
  function createRecorder(sig, opts) {
    const st = FM.storage;
    const o = opts || {};
    const maxBytes = o.maxBytes || MAX_BYTES;
    const batchBytes = o.batchBytes || BATCH_BYTES;
    const batchChunks = o.batchChunks || BATCH_CHUNKS;
    let buf = [], bufBytes = 0;
    let nextIdx = o.parts || 0, written = o.parts || 0;
    let bytes = o.bytes || 0;
    let config = o.config || null;
    let lastTs = (o.lastTs == null) ? -1 : o.lastTs;
    let capped = false, dead = !st || !st.writeMedia;
    let chain = Promise.resolve();
    async function writeJob() {
      const ok = await st.writeMedia(JOB_KEY, {
        v: FORMAT, sig: sig, parts: written, bytes: bytes, config: config,
        lastTs: lastTs, capped: capped, updatedAt: Date.now(),
      });
      if (!ok) dead = true;
    }
    function handOff() {
      if (dead || !buf.length) return;
      const chunks = buf, n = bufBytes, idx = nextIdx;
      let hi = -1;
      for (const r of chunks) if (r.ts > hi) hi = r.ts;
      buf = []; bufBytes = 0; nextIdx++;
      chain = chain.then(async () => {
        if (dead) return;
        const ok = await st.writeMedia(PART_PREFIX + idx, { chunks: chunks });
        if (!ok) { dead = true; return; }
        written = idx + 1; bytes += n;
        if (hi > lastTs) lastTs = hi;
        if (bytes >= maxBytes) capped = true;
        await writeJob();
      }, () => {});
    }

    return {
      add(chunk, meta) {
        if (dead || capped) return;
        if (!config) { const c = configRecord(meta); if (c) { config = c; } }
        let rec;
        try { rec = chunkRecord(chunk); } catch (e) { dead = true; return; }
        buf.push(rec); bufBytes += rec.d.byteLength;
        if (buf.length >= batchChunks || bufBytes >= batchBytes) this.flush();
      },
      flush() { handOff(); return chain; },
      stop() { dead = true; buf = []; bufBytes = 0; return chain; },
      settle() { return this.flush(); },
      get parts() { return written; },
      get bytes() { return bytes; },
      get lastTs() { return lastTs; },
      get capped() { return capped; },
      get recording() { return !dead && !capped; },
    };
  }

  FM.exportResume = {
    JOB_KEY: JOB_KEY, PART_PREFIX: PART_PREFIX, FORMAT: FORMAT, MAX_BYTES: MAX_BYTES,
    signature: signature,
    chunkRecord: chunkRecord,
    configRecord: configRecord,
    nextFrameForTs: nextFrameForTs,
    replayInto: replayInto,
    prerollFrames: prerollFrames,
    TEMPORAL_FX: TEMPORAL_FX,
    createRecorder: createRecorder,
    load: load,
    clear: clear,
    sweep: sweep,
  };
})(window.FM);
