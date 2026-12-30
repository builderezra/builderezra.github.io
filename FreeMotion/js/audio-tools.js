window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
  }
  function safeName(s) { return String(s || 'audio').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'audio'; }
  async function layerAudioBuffer(layer) {
    const m = layer && FM.media && FM.media.get(layer.id);
    if (!m || !m.file || !FM.decodeAudio) return null;
    if (m.audioBuffer !== undefined) return m.audioBuffer || null;
    return (await FM.decodeAudio(m.file)) || null;
  }
  FM.layerAudioBuffer = layerAudioBuffer;
  FM.audioBufferToWav = function (ab) {
    const numCh = Math.max(1, ab.numberOfChannels), sr = ab.sampleRate, len = ab.length;
    const blockAlign = numCh * 2, dataSize = len * blockAlign;
    const buf = new ArrayBuffer(44 + dataSize), view = new DataView(buf);
    let o = 0;
    const str = s => { for (let i = 0; i < s.length; i++) view.setUint8(o++, s.charCodeAt(i)); };
    const u32 = v => { view.setUint32(o, v, true); o += 4; };
    const u16 = v => { view.setUint16(o, v, true); o += 2; };
    str('RIFF'); u32(36 + dataSize); str('WAVE');
    str('fmt '); u32(16); u16(1); u16(numCh); u32(sr); u32(sr * blockAlign); u16(blockAlign); u16(16);
    str('data'); u32(dataSize);
    const chans = [];
    for (let c = 0; c < numCh; c++) chans.push(ab.getChannelData(c));
    for (let i = 0; i < len; i++) {
      for (let c = 0; c < numCh; c++) {
        let s = Math.max(-1, Math.min(1, chans[c][i]));
        view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
      }
    }
    return new Blob([buf], { type: 'audio/wav' });
  };
  FM.downloadLayerAudio = async function (layer) {
    if (!layer) return;
    if (FM.exportTurnedOff && FM.exportTurnedOff()) { if (FM.sayExportTurnedOff) await FM.sayExportTurnedOff(); return; }
    rendering(1);
    try {
      if (FM.toast) FM.toast('Extracting audio…', 1500);
      const ab = await layerAudioBuffer(layer);
      if (!ab) { if (FM.toast) FM.toast('This clip has no audio to extract'); return; }
      const name = safeName(layer.name) + '.wav';
      saveBlob(FM.audioBufferToWav(ab), name);
      if (FM.toast) FM.toast('Saved ' + name);
    } finally { rendering(-1); }
  };
  function rendering(d) { FM._rendering = Math.max(0, (FM._rendering || 0) + d); }
  async function vocalRemovedBuffer(ab) {
    if (!ab || ab.numberOfChannels < 2) return null;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return null;
    const octx = new OAC(2, ab.length, ab.sampleRate);
    const src = octx.createBufferSource(); src.buffer = ab;
    const split = octx.createChannelSplitter(2);
    src.connect(split);
    const invR = octx.createGain(); invR.gain.value = -1;
    const side = octx.createGain(); side.gain.value = 1;
    split.connect(side, 0);
    split.connect(invR, 1);
    invR.connect(side);
    const monoSum = octx.createGain(); monoSum.gain.value = 0.5;
    split.connect(monoSum, 0);
    split.connect(monoSum, 1);
    const lp = octx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 0.5;
    monoSum.connect(lp);
    const out = octx.createGain(); out.gain.value = 1;
    side.connect(out); lp.connect(out);
    out.connect(octx.destination);
    src.start(0);
    return await octx.startRendering();
  }
  const isVocalTwin = l => !!(l && l.karaokeOf && l.twinKind !== 'denoise');
  FM.karaokeTwinOf = function (layer) {
    if (!layer || !FM.scene) return null;
    return FM.scene.layers.find(l => isVocalTwin(l) && l.karaokeOf === layer.id) || null;
  };
  FM.karaokeState = function (layer) {
    if (!layer) return 'off';
    if (layer.karaokeOf) return isVocalTwin(layer) ? 'twin' : 'off';
    return FM.karaokeTwinOf(layer) ? 'on' : 'off';
  };
  function karaokeClock(layer) {
    return [layer.start || 0, layer.duration || 0, layer.trimStart || 0,
      !!layer.reversed, JSON.stringify(layer.speed == null ? 1 : layer.speed)];
  }
  function sameClock(a, b) { return a.every((v, i) => v === b[i]); }
  FM.syncKaraokeTimingFrom = function (previousLayers) {
    if (!FM.scene || !Array.isArray(previousLayers) || !Array.isArray(FM.scene.layers)) return 0;
    const before = new Map(previousLayers.filter(l => l && l.id).map(l => [l.id, l]));
    const current = new Map(FM.scene.layers.filter(l => l && l.id).map(l => [l.id, l]));
    let changed = 0;
    FM.scene.layers.forEach(twin => {
      if (!twin || !twin.karaokeOf) return;
      const source = current.get(twin.karaokeOf), oldSource = before.get(twin.karaokeOf), oldTwin = before.get(twin.id);
      if (!source || source.type !== 'video' || twin.type !== 'video' || !oldSource || !oldTwin ||
          !Number.isFinite(source.start) || !Number.isFinite(source.duration) || !(source.duration > 0)) return;
      const oldClock = karaokeClock(oldSource);
      if (sameClock(karaokeClock(source), oldClock) || !sameClock(karaokeClock(oldTwin), oldClock) ||
          !sameClock(karaokeClock(twin), karaokeClock(oldTwin))) return;
      if (source.splitOf && FM.scene.layers.some(l => l && l !== source && l.splitOf === source.splitOf && !before.has(l.id))) return;
      const oldStart = twin.start || 0, oldDur = twin.duration || 0;
      const newStart = source.start || 0;
      const speedChanged = oldClock[3] !== !!source.reversed || oldClock[4] !== JSON.stringify(source.speed == null ? 1 : source.speed);
      const moved = !speedChanged && newStart !== oldStart && (source.duration || 0) === oldDur && (source.trimStart || 0) === (oldTwin.trimStart || 0);
      const ratio = speedChanged ? (oldDur > 0 ? source.duration / oldDur : 1) : 1;
      if ((speedChanged || moved) && FM.animatedProps && Number.isFinite(ratio) && ratio > 0) {
        FM.animatedProps(twin).forEach(prop => {
          if (prop === twin.speed) return;
          prop.kf.forEach(k => { k.t = newStart + (k.t - oldStart) * ratio; });
        });
      }
      twin.start = source.start;
      twin.duration = source.duration;
      twin.trimStart = source.trimStart || 0;
      twin.reversed = !!source.reversed;
      twin.speed = JSON.parse(JSON.stringify(source.speed == null ? 1 : source.speed));
      changed++;
    });
    return changed;
  };
  FM.toggleKaraoke = async function (layer) {
    if (!layer) return;
    if (layer.twinKind === 'denoise' || (FM.noiseReduction && FM.noiseReduction.twinOf(layer))) {
      if (FM.toast) FM.toast('Turn Reduce noise off first. A clip can have Remove vocals or Reduce noise, not both', 4000);
      return;
    }
    const restore = (srcId, twinId) => {
      const src = srcId ? FM.layerById(FM.scene, srcId) : null;
      if (src) src.muted = false;
      const twinIds = FM.scene.layers.filter(l => isVocalTwin(l) && l.karaokeOf === srcId).map(l => l.id);
      if (twinId && twinIds.indexOf(twinId) < 0) twinIds.push(twinId);
      if (FM.history && FM.history.mute) FM.history.mute();
      try { twinIds.forEach(tid => { if (FM.deleteLayer) FM.deleteLayer(tid); }); }
      finally { if (FM.history && FM.history.unmute) FM.history.unmute(); }
      if (src) { FM.scene.selectedId = src.id; FM.scene.selectedIds = [src.id]; }
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.commit();
      if (FM.toast) FM.toast('Vocals restored');
    };
    if (layer.karaokeOf) return restore(layer.karaokeOf, layer.id);
    const existing = FM.karaokeTwinOf(layer);
    if (existing) return restore(layer.id, existing.id);
    const km = FM.media && FM.media.get(layer.id);
    if (km && km._karaokeBusy) { if (FM.toast) FM.toast('Still removing the vocals…', 1800); return; }
    if (km) km._karaokeBusy = 1;
    const pressedIn = FM.startedIn ? FM.startedIn() : null;
    const left = () => !!FM.stillIn && !FM.stillIn(pressedIn);
    rendering(1);
    try {
    if (FM.toast) FM.toast('Removing vocals…', 0);
    const ab = await layerAudioBuffer(layer);
    if (!ab) { if (FM.hideToast) FM.hideToast(); if (FM.toast) FM.toast('This clip has no audio'); return; }
    if (ab.numberOfChannels < 2) { if (FM.hideToast) FM.hideToast(); if (FM.toast) FM.toast('Vocal removal needs a STEREO track. This one is mono'); return; }
    let processed = null;
    try { processed = await vocalRemovedBuffer(ab); } catch (e) { processed = null; }
    if (!processed) { if (FM.hideToast) FM.hideToast(); if (FM.toast) FM.toast('Could not process this audio'); return; }
    const file = new File([FM.audioBufferToWav(processed)], safeName(layer.name) + ' (no vocals).wav', { type: 'audio/wav' });
    let rec = null;
    try { rec = await FM.loadVideoFile(file); } catch (e) { rec = null; }
    if (!rec) { if (FM.hideToast) FM.hideToast(); if (FM.toast) FM.toast('Could not add the karaoke track'); return; }
    if (left()) {
      if (FM.letGoMedia) FM.letGoMedia(rec);
      if (FM.hideToast) FM.hideToast();
      if (FM.toast) FM.toast('Not added. You switched projects while the vocals were being removed', 4000);
      return;
    }
    const src = FM.layerById ? FM.layerById(FM.scene, layer.id) : layer;
    const drop = msg => {
      if (FM.letGoMedia) FM.letGoMedia(rec);
      if (FM.hideToast) FM.hideToast();
      if (FM.toast) FM.toast(msg, 4000);
    };
    if (!src) return drop('Not added. The clip was deleted while its vocals were being removed');
    if (FM.karaokeTwinOf(src) || (FM.noiseReduction && FM.noiseReduction.twinOf(src))) return drop('Not added. The clip changed while its vocals were being removed');
    if (FM.history && FM.history.mute) FM.history.mute();
    let nl = null;
    try { FM.addMediaLayer(rec); nl = FM.selectedLayer ? FM.selectedLayer(FM.scene) : null; }
    finally { if (FM.history && FM.history.unmute) FM.history.unmute(); }
    if (nl && nl !== src) {
      nl.name = (src.name || 'Audio') + ' (no vocals)';
      nl.karaokeOf = src.id;
      nl.start = src.start;
      nl.duration = src.duration;
      nl.trimStart = src.trimStart || 0;
      nl.reversed = !!src.reversed;
      nl.speed = FM.isAnimated(src.speed) ? JSON.parse(JSON.stringify(src.speed)) : src.speed;
      nl.volume = FM.isAnimated(src.volume) ? JSON.parse(JSON.stringify(src.volume)) : (src.volume == null ? 1 : src.volume);
      if (FM.spine && FM.spine.keysToo) FM.spine.keysToo(src, nl);
      nl.fadeIn = src.fadeIn || 0;
      nl.fadeOut = src.fadeOut || 0;
      if (src.fadeInLead != null) nl.fadeInLead = src.fadeInLead;
      if (src.fadeOutTail != null) nl.fadeOutTail = src.fadeOutTail;
      if (Array.isArray(src.audioFx) && src.audioFx.length) nl.audioFx = JSON.parse(JSON.stringify(src.audioFx, FM.jsonReplacer));
      if (nl.transform) nl.transform.opacity = 0;
    }
    src.muted = true;
    if (FM.refreshAll) FM.refreshAll();
    if (FM.history) FM.history.commit();
    if (FM.hideToast) FM.hideToast();
    if (FM.toast) FM.toast('Vocals removed. Press again to restore');
    } finally { if (km) km._karaokeBusy = 0; rendering(-1); }
  };
  FM.removeVocals = FM.toggleKaraoke;
})(window.FM);
