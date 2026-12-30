window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let active = [];
  let chains = [];
  let voices = [];
  let limiters = [];
  let asleep = false;
  function ctx() { return FM.audioCtx ? FM.audioCtx() : null; }
  function audible(layer) {
    if (layer.type !== 'video' || !layer.reversed || layer.visible === false) return false;
    if (FM.groupHidden && FM.groupHidden(layer)) return false;
    if (FM.soloSilenced(layer)) return false;
    const m = FM.media.get(layer.id);
    if (!m || !m.audioBuffer) return false;
    return FM.time < layer.start + layer.duration;
  }
  function reversedKey(ab, layer) {
    const sp = layer.speed;
    const spSig = (FM.isAnimated && FM.isAnimated(sp)) ? JSON.stringify(sp.kf || sp) : String(sp == null ? 1 : sp);
    return [ab.sampleRate, ab.length, layer.trimStart || 0, layer.duration || 0, spSig, !!layer.reversed].join('|');
  }
  function reversedBuffer(audioCtx, ab, layer) {
    const m = FM.media.get(layer.id);
    const key = reversedKey(ab, layer);
    if (m && m._revBuf && m._revKey === key) return m._revBuf;
    const out = buildReversedBuffer(audioCtx, ab, layer);
    if (m) { m._revKey = key; m._revBuf = out; }
    return out;
  }
  FM._reversedKey = reversedKey;
  function buildReversedBuffer(audioCtx, ab, layer) {
    const sr = ab.sampleRate;
    const startSample = Math.floor(layer.trimStart * sr);
    const availSec = Math.max(0, ab.duration - layer.trimStart);
    const ramped = FM.isAnimated && FM.isAnimated(layer.speed);
    if (ramped) {
      const totalAdv = FM.layerSourceAdvance(layer, layer.duration);
      const lenSamples = Math.max(1, Math.floor(layer.duration * sr));
      const out = audioCtx.createBuffer(ab.numberOfChannels, lenSamples, sr);
      for (let ch = 0; ch < ab.numberOfChannels; ch++) {
        const src = ab.getChannelData(ch), dst = out.getChannelData(ch);
        for (let i = 0; i < lenSamples; i++) {
          const adv = FM.layerSourceAdvance(layer, i / sr);
          const posSec = totalAdv - adv;
          if (posSec < 0 || posSec > availSec) continue;
          const pos = startSample + posSec * sr;
          const i0 = Math.floor(pos), frac = pos - i0;
          const a = src[i0] || 0, b = src[i0 + 1] || 0;
          dst[i] = a + (b - a) * frac;
        }
      }
      return out;
    }
    const sp = FM.speedAt(layer, layer.start);
    const lenSamples = Math.max(1, Math.floor(layer.duration * sr));
    const out = audioCtx.createBuffer(ab.numberOfChannels, lenSamples, sr);
    for (let ch = 0; ch < ab.numberOfChannels; ch++) {
      const src = ab.getChannelData(ch), dst = out.getChannelData(ch);
      for (let i = 0; i < lenSamples; i++) {
        const pos = startSample + (lenSamples - 1 - i) * sp;
        const i0 = Math.floor(pos), frac = pos - i0;
        const a = src[i0] || 0, b = src[i0 + 1] || 0;
        dst[i] = a + (b - a) * frac;
      }
    }
    return out;
  }
  function scheduleGain(gain, layer, buf, when, into) {
    const vol = FM.layerVolume(layer, FM.time);
    const clipDur = layer.duration;
    const win = FM.fadeWindows(layer, clipDur), fi = win.fi, fo = win.fo;
    const fLead = win.lead || 0, fTail = win.tail || 0;
    const animVol = FM.isAnimated(layer.volume);
    if (animVol) {
      const pr = FM.previewRate || 1;
      const base = when - into / pr;
      const audibleDur = Math.min(clipDur, buf.duration);
      const startB = Math.max(0, into);
      if (audibleDur <= startB + 1e-3) {
        gain.gain.value = Math.max(0, FM.layerVolume(layer, layer.start + startB) * FM.fadeMul(layer, startB, clipDur));
      } else {
        const steps = Math.max(2, Math.ceil((audibleDur - startB) * 30));
        for (let i = 0; i <= steps; i++) {
          const b = startB + (audibleDur - startB) * (i / steps);
          const g = Math.max(0, FM.layerVolume(layer, layer.start + b) * FM.fadeMul(layer, b, clipDur));
          const rt = Math.max(when, base + b / pr);
          if (i === 0) gain.gain.setValueAtTime(g, rt); else gain.gain.linearRampToValueAtTime(g, rt);
        }
      }
    } else if (fi > 0 || fo > 0) {
      const pr = FM.previewRate || 1;
      const base = when - into / pr;
      const audibleDur = Math.min(clipDur, buf.duration);
      gain.gain.setValueAtTime(FM.fadeMul(layer, Math.max(0, into), clipDur) * vol, when);
      const fadeT0 = Math.max(when, base);
      if (fadeT0 > when) gain.gain.setValueAtTime(FM.fadeMul(layer, 0, clipDur) * vol, fadeT0);
      if (fi > 0 && base + (fi - fLead) / pr > fadeT0) gain.gain.linearRampToValueAtTime(vol, base + (fi - fLead) / pr);
      if (fo > 0) { const fs = base + (audibleDur + fTail - fo) / pr; if (fs > when) gain.gain.setValueAtTime(vol, fs); gain.gain.linearRampToValueAtTime(0, base + (audibleDur + fTail) / pr); }
    } else {
      gain.gain.value = vol;
    }
  }
  function begin(audioCtx, due, at) {
      const when = audioCtx.currentTime;
      if (audioCtx.state !== 'running') asleep = true;
      due.forEach(layer => {
        const m = FM.media.get(layer.id);
        const into = (at == null ? FM.time : at) - layer.start;
        const buf = reversedBuffer(audioCtx, m.audioBuffer, layer);
        const node = audioCtx.createBufferSource();
        node.buffer = buf;
        const pr = FM.previewRate || 1;
        node.playbackRate.value = pr;
        const gain = audioCtx.createGain();
        scheduleGain(gain, layer, buf, when, into);
        const chain = FM.buildAudioFxChain ? FM.buildAudioFxChain(audioCtx, layer) : null;
        const boosted = FM.audioFxLive && FM.audioFxLive.needsBoost && FM.audioFxLive.needsBoost(layer);
        let lim = null;
        if (boosted && FM.audioFxLive.makeLimiter) {
          try { lim = FM.audioFxLive.makeLimiter(audioCtx); lim.output.connect(audioCtx.destination); limiters.push(lim); }
          catch (e) { lim = null; }
        }
        const sink = lim ? lim.input : audioCtx.destination;
        node.connect(gain);
        if (chain) {
          gain.connect(chain.input);
          chain.output.connect(sink);
          chain.applyAt(FM.time);
          chains.push(chain);
        } else {
          gain.connect(sink);
        }
        if (into <= 0) { node.start(when - into / pr, 0); active.push(node); voices.push({ layer, gain, buf }); }
        else if (into < buf.duration) { node.start(when, into); active.push(node); voices.push({ layer, gain, buf }); }
        else {
          try { node.disconnect(); } catch (e) {}
          if (chain) { const i = chains.indexOf(chain); if (i >= 0) chains.splice(i, 1); try { chain.dispose(); } catch (e) {} }
        }
      });
  }

  FM.audioPlay = {
    start() {
      this.stop();
      const due = FM.scene.layers.filter(audible);
      if (!due.length) return;
      const audioCtx = ctx();
      if (!audioCtx) return;
      begin(audioCtx, due);
    },
    join() {
      const due = FM.scene.layers.filter(l => audible(l) && !voices.some(v => v.layer === l));
      const audioCtx = due.length ? ctx() : null;
      if (audioCtx) begin(audioCtx, due, FM.clockNow ? FM.clockNow() : FM.time);
    },
    prime() {
      const due = FM.scene.layers.filter(audible);
      if (!due.length) return false;
      const audioCtx = ctx();
      if (!audioCtx) return false;
      due.forEach(layer => { try { reversedBuffer(audioCtx, FM.media.get(layer.id).audioBuffer, layer); } catch (e) {} });
      return true;
    },
    slept() { return asleep && voices.length > 0; },
    dozed() { if (voices.length) asleep = true; },
    stop() {
      asleep = false;
      active.forEach(n => { try { n.stop(); n.disconnect(); } catch (e) {} });
      active = [];
      voices = [];
      chains.forEach(c => { try { c.dispose(); } catch (e) {} });
      chains = [];
      limiters.forEach(l => { try { l.output.disconnect(); } catch (e) {} try { l.input.disconnect(); } catch (e) {} });
      limiters = [];
    },
    retune() {
      if (!voices.length) return false;
      const audioCtx = ctx();
      if (!audioCtx) return false;
      const now = audioCtx.currentTime;
      voices.forEach(v => {
        try {
          const p = v.gain.gain;
          if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else p.cancelScheduledValues(now);
          scheduleGain(v.gain, v.layer, v.buf, now, FM.time - v.layer.start);
        } catch (e) {}
      });
      return true;
    },
    applyAt(sceneTime) {
      for (let i = 0; i < chains.length; i++) chains[i].applyAt(sceneTime);
    },
    meterOf(inst) {
      for (let i = 0; i < chains.length; i++) { const n = chains[i].meterOf ? chains[i].meterOf(inst) : null; if (n) return n; }
      return null;
    },
  };
})(window.FM);
