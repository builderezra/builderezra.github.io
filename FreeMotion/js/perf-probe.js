window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function pct(sorted, p) {
    if (!sorted.length) return 0;
    const i = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))));
    return sorted[i];
  }

  function device() {
    const n = navigator || {};
    const bits = [];
    bits.push('screen ' + window.innerWidth + '×' + window.innerHeight + ' @dpr' + (window.devicePixelRatio || 1));
    if (n.hardwareConcurrency) bits.push(n.hardwareConcurrency + ' cores');
    if (n.deviceMemory) bits.push(n.deviceMemory + 'GB');
    const ua = String(n.userAgent || '');
    const eng = /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'unknown';
    bits.push(eng);
    if (/iPhone|iPad|iPod/.test(ua)) bits.push('iOS');
    else if (/Android/.test(ua)) bits.push('Android');
    else if (/Mac/.test(ua)) bits.push('macOS');
    else if (/Win/.test(ua)) bits.push('Windows');
    bits.push(FM.fxHealth ? FM.fxHealth().line : 'canvas filter ?');
    bits.push('webgl warp ' + (FM.glWarp && FM.glWarp.available && FM.glWarp.available() ? 'OK' : 'MISSING'));
    bits.push('webgl colour ' + (FM.glColor && FM.glColor.available && FM.glColor.available() ? 'OK' : 'MISSING'));
    bits.push('webgl effects ' + (FM.glFx && FM.glFx.available && FM.glFx.available() ? (FM.glFx.stats().soft ? 'OK, but drawn by the processor' : 'OK') + (FM.glFx.stats().full ? '' : ', no 32-bit fractions (Oil Paint and Cartoon keep their loops)') : 'MISSING'));
    return bits.join(' · ');
  }

  function scene() {
    const s = FM.scene;
    if (!s || !s.layers) return 'no project open';
    const L = s.layers;
    const kinds = {};
    L.forEach(l => { kinds[l.type] = (kinds[l.type] || 0) + 1; });
    let fx = 0;
    L.forEach(l => { fx += ((l.effects || []).length); });
    const P = s.project || {};
    return P.width + '×' + P.height + ' @' + P.fps + 'fps · ' +
      L.length + ' layer' + (L.length === 1 ? '' : 's') +
      ' (' + (Object.keys(kinds).map(k => kinds[k] + ' ' + k).join(', ') || 'none') + ') · ' +
      fx + ' effect' + (fx === 1 ? '' : 's');
  }
  function soundOnly(l) { return l.audioOnly === true; }
  function videoCount() {
    const L = (FM.scene && FM.scene.layers) || [];
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      if (!l || l.type !== 'video' || soundOnly(l)) continue;
      const m = FM.media && FM.media.get ? FM.media.get(l.id) : null;
      if (m && m.kind === 'video' && !(m.width > 0 && m.height > 0)) continue;
      n++;
    }
    return n;
  }
  function stepText(c) {
    const s = c.steps.slice().sort((a, b) => a - b), n = s.length + c.still;
    if (!s.length) return 'did not move at all in ' + n + ' frames';
    return 'smallest step ' + (s[0] * 1000).toFixed(1) + 'ms · usual step ' + (pct(s, 50) * 1000).toFixed(1) + 'ms · stood still on ' +
           c.still + ' of ' + n + ' frames';
  }
  function videoLines(lines, v) {
    const c = v.clock, h = v.head, d = v.draw;
    if (!v.videos && !c.clips.size) { lines.push('VIDEO    no video in this project.'); return lines; }
    const rev = c.rev ? ' (a reversed clip beside it plays from saved frames, with no clock of its own: left out)' : '';
    if (c.steps.length + c.still) {
      lines.push('VIDEO    the video’s own clock: ' + stepText(c) + (c.clips.size > 1 ? ' (' + c.clips.size + ' clips together)' : '') + rev);
    } else if (c.rev) {
      lines.push('VIDEO    the video plays reversed, from saved frames or a seek per frame, so it has no running clock of its own to measure.');
    } else {
      lines.push('VIDEO    the video did not play during this sample, so its clock was not measured.');
    }
    const held = h.held ? 'Play held the start for ' + h.held + ' frame' + (h.held === 1 ? '' : 's') + ' while a clip warmed up (left out)' : '';
    if (h.steps.length + h.still) {
      const on = h.srcs.audio && h.srcs.raf ? ' · on the sound clock and the wall clock'
        : h.srcs.audio ? ' · on the sound clock' : h.srcs.raf ? ' · on the wall clock' : '';
      lines.push('         the playhead: ' + stepText(h) + on + (held ? ' · ' + held : ''));
    } else if (held) {
      lines.push('         the playhead: ' + held + ', and did not run otherwise.');
    }
    if (d.draws) {
      lines.push('         drawing the video: ' + (d.ms / d.draws).toFixed(2) + 'ms each time, worst ' + d.worst.toFixed(2) + 'ms · drawn ' +
                 d.draws + ' time' + (d.draws === 1 ? '' : 's') + ', ' + d.fresh + ' of them at a new point in the clip');
    } else {
      lines.push('         drawing the video: it was not drawn straight from the clip during this sample.');
    }
    if (d.holdDraws) {
      lines.push('         copying it into the held frame (the first draw of each new frame): ' + (d.holdMs / d.holdDraws).toFixed(2) +
                 'ms each time · ' + d.holdDraws + ' time' + (d.holdDraws === 1 ? '' : 's'));
    }
    return lines;
  }
  function frameLines(lines, f) {
    const editor = FM.editor && FM.editor.isSimple && FM.editor.isSimple() ? 'Simple' : 'Full';
    if (!f.ticks) { lines.push('FRAME    (' + editor + ' editor) nothing played during this sample, so where a playing frame’s time goes was not measured.'); return lines; }
    const per = (ms, n) => (ms / Math.max(1, n)).toFixed(2) + 'ms';
    lines.push('FRAME    (' + editor + ' editor) for each picture drawn: the picture ' + per(f.renderMs, f.renders) + ', of which the selection box ' + per(f.editMs, f.editN) + ' · ' + f.renders + ' drawn');
    lines.push('         on every screen frame: timeline playhead ' + per(f.playheadMs, f.ticks) + ' (worst ' + f.playheadWorst.toFixed(2) + 'ms) · time readout ' + per(f.readoutMs, f.ticks) + ' · sound sync ' + per(f.syncMs, f.ticks) + ' · ' + f.ticks + ' screen frames');
    return lines;
  }
  function verdictLines(lines, m) {
    const dead = m.dead || (FM.cssFxUnavailable ? FM.cssFxUnavailable() : []);
    const ctxOK = m.ctxFilterOK != null ? m.ctxFilterOK : !!(FM.ctxFilterOK && FM.ctxFilterOK());
    if (dead.length) {
      lines.push('THIS DEVICE CANNOT RUN CANVAS FILTERS, AND HAS NO WEBGL TO STAND IN. Brightness,');
      lines.push('Saturation, Contrast, Greyscale, Sepia, Invert, Hue Shift, Blur and Glow will do');
      lines.push('NOTHING here, and they fail silently, which is why they work on the PC and not on');
      lines.push('this device. Send this line.');
      lines.push('');
    } else if (!ctxOK) {
      lines.push('ⓘ This device has no canvas filters, but Brightness, Saturation, Contrast,');
      lines.push('Greyscale, Sepia, Invert, Hue Shift, Blur and Glow DO work here, because the app');
      lines.push('runs them on the graphics chip instead. That is what v14.02 was for, and this line');
      lines.push('is the proof it reached your phone. Nothing is broken.');
      lines.push('');
    }
    const latePct = m.total ? (m.late / m.total) * 100 : 0;
    const hitching = m.late > 0 && (latePct >= 1 || m.worst > 250);
    if (hitching) {
      lines.push('READ: the average is fine but this STUTTERS: ' + m.late + ' of ' + m.total +
                 ' frames were late and the worst took ' + Math.round(m.worst) + 'ms.');
      lines.push('A median cannot see a freeze; that is what "laggy" actually feels like.');
      if (m.appMs < m.budget * 0.5) {
        lines.push('Our own drawing averaged ' + m.appMs + 'ms, so the hitches are GPU work, video');
        lines.push('decode or garbage collection, not the render loop.');
      }
    } else if (m.med > m.budget * 1.5 && m.appMs < m.budget * 0.5) {
      lines.push('READ: frames are slow but our own drawing is fast, so the cost is GPU effects or');
      lines.push('video decode, NOT the render loop. That is the case every earlier pass missed.');
    } else if (m.med > m.budget * 1.5) {
      lines.push('READ: our own drawing is genuinely slow. The render loop is the cost.');
    } else if (m.effective != null && m.effective < 0.75) {
      lines.push('READ: the frames are steady, but they are BOUGHT. This is drawing at ' +
                 Math.round(m.effective * 100) + '% scale, not full size.');
      lines.push('So "smooth" here also means "softer while playing". If it looked blurry during');
      lines.push('playback, that is this, and it is the app choosing smooth over sharp on purpose.');
      lines.push('It sharpens the moment you stop. If you would rather have sharp and accept the');
      lines.push('stutter, say so: Settings → Playback quality is the switch.');
    } else {
      lines.push('READ: this sample looks healthy, steady frames and no hitching. If it felt slow');
      lines.push('WHILE measuring, say so; that means the slowness is somewhere this cannot see.');
    }
    const P = FM.scene && FM.scene.project;
    const mp = P ? (P.width * P.height) / 1e6 : 0;
    if (mp >= 8) {
      lines.push('');
      lines.push('NOTE: this project is ' + P.width + '×' + P.height + ' (' + mp.toFixed(1) + ' megapixels).');
      lines.push('That is photo-sized, and every frame composites all of it. Almost certainly the');
      lines.push('biggest single cost here, and the easiest to fix: see ' + ((FM.newLook && FM.newLook.on && FM.newLook.on() && FM.lineWords && FM.IC) ? FM.lineWords(FM.IC.cog) : (FM.cogMark ? FM.cogMark() : 'Settings')) + ' → Canvas.');
    }
    return lines;
  }

  FM.perfProbe = {
    _verdict: function (m) { return verdictLines([], m).join('\n'); },

    running: false,
    run(ms, done) {
      if (this.running) return false;
      this.running = true;
      const dur = Math.max(1000, Math.min(60000, ms || 10000));
      const gaps = [];
      const t0 = performance.now();
      const ps0 = (function () {
        const p = FM.playbackStats || {};
        return { rateWrites: p.rateWrites | 0, seeks: p.seeks | 0, syncs: p.syncs | 0, at: performance.now() };
      })();
      const gl0 = (function () {
        const w = (FM.glWarp && FM.glWarp.stats) ? FM.glWarp.stats() : null;
        const c = (FM.glColor && FM.glColor.stats) ? FM.glColor.stats() : null;
        return {
          warpGpu: w ? (w.gpu | 0) : 0, warpCpu: w ? (w.cpu | 0) : 0,
          chains: w ? (w.chains | 0) : 0, chained: w ? (w.chained | 0) : 0,
          colGpu: c ? (c.gpu | 0) : 0, colCpu: c ? (c.cpu | 0) : 0,
          fxGpu: FM.glFx ? FM.glFx.stats().gpu : 0, fxCpu: FM.glFx ? FM.glFx.stats().cpu : 0,
        };
      })();
      const vSink = { draws: 0, ms: 0, worst: 0, fresh: 0, seen: new Map(), holdDraws: 0, holdMs: 0 };
      FM._videoDrawSink = vSink;
      const fSink = { ticks: 0, renders: 0, syncMs: 0, renderMs: 0, editMs: 0, editN: 0, playheadMs: 0, readoutMs: 0, playheadWorst: 0 };
      FM._framePhaseSink = fSink;
      const vClock = { steps: [], still: 0, last: new Map(), clips: new Set() };
      const pClock = { steps: [], still: 0, last: null, srcs: {} };
      const vSeen = new Set();
      const noteStep = function (c, d) {
        if (d === 0) c.still++;
        else if (d > 0 && d < 1) c.steps.push(d);
      };
      const sampleClocks = function () {
        const t = FM.time;
        if (typeof t === 'number' && isFinite(t)) {
          if (pClock.last != null) noteStep(pClock, t - pClock.last);
          pClock.last = t;
        }
        try { const s = FM.clockSource ? FM.clockSource() : ''; if (s === 'audio' || s === 'raf') pClock.srcs[s] = 1; } catch (e) {}
        const L = (FM.scene && FM.scene.layers) || [];
        vSeen.clear();
        for (let i = 0; i < L.length; i++) {
          const l = L[i];
          if (!l || l.type !== 'video' || soundOnly(l)) continue;
          const m = FM.media && FM.media.get ? FM.media.get(l.id) : null;
          const el = (m && m.kind === 'video' && m.width > 0 && m.height > 0) ? m.el : null;
          if (!el || vSeen.has(el)) continue;
          vSeen.add(el);
          if (l.reversed && FM.layerLocalTime && FM.layerLocalTime(l, FM.time) != null) { vClock.rev = (vClock.rev || 0) + 1; vClock.last.delete(el); continue; }
          if (el.paused !== false) { vClock.last.delete(el); continue; }
          const ct = el.currentTime;
          if (typeof ct !== 'number' || !isFinite(ct)) continue;
          vClock.clips.add(el);
          if (vClock.last.has(el)) noteStep(vClock, ct - vClock.last.get(el));
          vClock.last.set(el, ct);
        }
      };
      let last = t0, frames = 0;
      const gapsPlay = [], gapsDrag = [];
      let tierLow = 99, tierHigh = -1;
      let wasHidden = document.hidden;
      let everEligible = false;
      const self = this;
      const onHide = () => { if (document.hidden) wasHidden = true; };
      document.addEventListener('visibilitychange', onHide);
      let deadline = setTimeout(() => {
        if (!self.running) return;
        self.running = false;
        finish(performance.now() - t0);
      }, dur + 500);

      const tick = (now) => {
        if (!self.running) return;
        const gap = now - last; last = now;
        const playing = !!FM.playing;
        let held = false;
        try { held = playing && !!(FM._startWaitHeld && FM._startWaitHeld()); } catch (e) {}
        if (playing && !held) { try { sampleClocks(); } catch (e) {} }
        else { vClock.last.clear(); pClock.last = null; if (held) pClock.held = (pClock.held || 0) + 1; }
        let moving = false;
        try { moving = !!(FM.playbackQualityInfo && FM.playbackQualityInfo().inMotion); } catch (e) {}
        if (gap > 0 && gap < 2000) {
          gaps.push(gap);
          if (playing) gapsPlay.push(gap);
          else if (moving) gapsDrag.push(gap);
        }
        frames++;
        if (playing || moving) everEligible = true;
        try {
          const st = FM._perfState ? FM._perfState() : null;
          if (st) { if (st.tier < tierLow) tierLow = st.tier; if (st.tier > tierHigh) tierHigh = st.tier; }
        } catch (e) {}
        if (now - t0 >= dur) { self.running = false; clearTimeout(deadline); deadline = null; finish(now - t0); return; }
        requestAnimationFrame(tick);
      };

      function finish(elapsed) {
        if (FM._videoDrawSink === vSink) FM._videoDrawSink = null;
        if (FM._framePhaseSink === fSink) FM._framePhaseSink = null;
        if (deadline) { clearTimeout(deadline); deadline = null; }
        document.removeEventListener('visibilitychange', onHide);
        const sorted = gaps.slice().sort((a, b) => a - b);
        const med = pct(sorted, 50), p95 = pct(sorted, 95), worst = sorted.length ? sorted[sorted.length - 1] : 0;
        const fps = elapsed > 0 ? (frames / (elapsed / 1000)) : 0;
        const budget = 1000 / 60;
        const late = sorted.filter(g => g > budget * 2.5).length;
        let st = null, qi = null;
        try { st = FM._perfState ? FM._perfState() : null; } catch (e) {}
        try { qi = FM.playbackQualityInfo ? FM.playbackQualityInfo() : null; } catch (e) {}

        const lines = [];
        lines.push('FreeMotion "what’s slow", ' + Math.round(elapsed / 100) / 10 + 's sample');
        lines.push('');
        const unusable = wasHidden || sorted.length < 5;
        if (unusable) {
          lines.push('! THIS SAMPLE IS NOT USABLE: the app was in the background or hidden for some');
          lines.push('  of it, so the browser stopped drawing. Run it again and keep the app on screen.');
          lines.push('');
        }
        lines.push('FRAMES   ' + fps.toFixed(1) + ' fps average');
        lines.push('         median gap ' + med.toFixed(1) + 'ms · p95 ' + p95.toFixed(1) + 'ms · worst ' + worst.toFixed(1) + 'ms');
        lines.push('         ' + late + ' of ' + sorted.length + ' frames were late (over ' + (budget * 2.5).toFixed(0) + 'ms)');
        if (qi) {
          lines.push('QUALITY  tier ' + qi.tier + ' of ' + (st ? st.tiers : '?') + ' · mode ' + qi.mode +
                     (qi.effective != null ? ' · rendering at ' + Math.round(qi.effective * 100) + '% scale' : ''));
          lines.push('         app-measured render ' + qi.avgFrameMs + 'ms · app-measured gap ' + qi.avgGapMs + 'ms');
          if (!everEligible) {
            lines.push('         ! the quality ladder never ran during this sample: it only adapts while');
            lines.push('           PLAYING or dragging, and neither happened here. The tier above means');
            lines.push('           "untouched", not "decided to stay".');
          }
        }
        if (st) {
          lines.push('CANVAS   ' + (st.canvasPx ? Math.round(st.canvasPx / 1000) + 'k pixels' : 'unknown') +
                     (st.locked ? ' · ladder LOCKED (probing stopped)' : ''));
        }
        (function () {
          const wS = (FM.glWarp && FM.glWarp.stats) ? FM.glWarp.stats() : null;
          const cS = (FM.glColor && FM.glColor.stats) ? FM.glColor.stats() : null;
          if (!wS && !cS) return;
          const wGpu = (wS ? (wS.gpu | 0) : 0) - gl0.warpGpu, wCpu = (wS ? (wS.cpu | 0) : 0) - gl0.warpCpu;
          const cGpu = (cS ? (cS.gpu | 0) : 0) - gl0.colGpu, cCpu = (cS ? (cS.cpu | 0) : 0) - gl0.colCpu;
          const chains = (wS ? (wS.chains | 0) : 0) - gl0.chains;
          const chained = (wS ? (wS.chained | 0) : 0) - gl0.chained;
          const warpUp = !!(FM.glWarp && FM.glWarp.available && FM.glWarp.available());
          const colUp = !!(FM.glColor && FM.glColor.available && FM.glColor.available());
          lines.push('GPU      ' + (warpUp ? 'warps ON the graphics chip' : 'warps CANNOT use the graphics chip') +
                     ' · ' + (colUp ? 'colour ON it too' : 'colour CANNOT use it'));
          if (wGpu || wCpu) {
            lines.push('         warps this sample: ' + wGpu + ' on the chip, ' + wCpu + ' as JavaScript loops' +
                       (chains > 0 ? ' · ' + chains + ' chain' + (chains === 1 ? '' : 's') +
                                     ', ' + (chained / chains).toFixed(1) + ' effects deep' : ''));
          }
          if (cGpu || cCpu) lines.push('         colour this sample: ' + cGpu + ' on the chip, ' + cCpu + ' as JavaScript loops');
          const xS = FM.glFx ? FM.glFx.stats() : null, xGpu = xS ? xS.gpu - gl0.fxGpu : 0, xCpu = xS ? xS.cpu - gl0.fxCpu : 0;
          if (xGpu || xCpu) lines.push('         other effects this sample: ' + xGpu + ' on the chip, ' + xCpu + ' as JavaScript loops' + (xCpu && xS.reason ? ' (' + xS.reason + ')' : ''));
          if (!wGpu && !wCpu && !cGpu && !cCpu && !xGpu && !xCpu) lines.push('         nothing drew a warp or a colour effect during this sample.');
          const why = (wS && wS.reason) || (cS && cS.reason) || '';
          if (why && (wCpu || cCpu || !warpUp || !colUp)) lines.push('         fell back because: ' + why);
          if (!warpUp && !colUp) {
            lines.push('         ! NO WEBGL ON THIS DEVICE. Every warp and every colour effect is a');
            lines.push('           per-pixel JavaScript loop here. On a stacked layer that IS the lag,');
            lines.push('           and it is the one thing the last three releases were meant to fix.');
          }
        })();
        const MIN_BUCKET = 20;
        const pMed = gapsPlay.length >= MIN_BUCKET ? pct(gapsPlay.slice().sort((a, b) => a - b), 50) : null;
        const dMed = gapsDrag.length >= MIN_BUCKET ? pct(gapsDrag.slice().sort((a, b) => a - b), 50) : null;
        if (pMed != null || dMed != null) {
          lines.push('SPLIT    ' +
            (pMed != null ? 'playing ' + pMed.toFixed(1) + 'ms (' + gapsPlay.length + ' frames)' : 'playing: not sampled') + ' · ' +
            (dMed != null ? 'scrubbing ' + dMed.toFixed(1) + 'ms (' + gapsDrag.length + ' frames)' : 'scrubbing: not sampled'));
          if (pMed != null && dMed != null) {
            const ratio = pMed / dMed;
            if (ratio >= 1.5) {
              lines.push('         ! PLAYING IS ' + ratio.toFixed(1) + '× SLOWER THAN SCRUBBING. Both draw the same');
              lines.push('           frames through the same compositor, so this is NOT rendering cost, ');
              lines.push('           it is something only playback does (the media clock, the sync loop).');
            } else if (ratio <= 0.67) {
              lines.push('         scrubbing is the slower of the two here, which is the opposite of the');
              lines.push('           report this split was built for, worth saying plainly.');
            } else {
              lines.push('         playing and scrubbing cost about the same, so the asymmetry is not');
              lines.push('           happening in this sample.');
            }
          } else {
            lines.push('         (both are needed for the comparison: press play AND drag the playhead');
            lines.push('           during the ten seconds.)');
          }
        }
        try { videoLines(lines, { videos: videoCount(), clock: vClock, head: pClock, draw: vSink }); } catch (e) {}
        try { frameLines(lines, fSink); } catch (e) {}
        const ps = FM.playbackStats;
        const dRate = ps ? Math.max(0, (ps.rateWrites | 0) - ps0.rateWrites) : 0;
        const dSeeks = ps ? Math.max(0, (ps.seeks | 0) - ps0.seeks) : 0;
        const dSyncs = ps ? Math.max(0, (ps.syncs | 0) - ps0.syncs) : 0;
        if (ps && (ps.syncs || ps.rateWrites)) {
          const secs = Math.max(0.001, elapsed / 1000);
          const allErrs = ps.errs || [], errTimes = ps.errT || [];
          const windowed = errTimes.length === allErrs.length
            ? allErrs.filter((v, i) => errTimes[i] >= ps0.at)
            : null;
          const sampleOnly = windowed !== null;
          const errs = (sampleOnly ? windowed : allErrs).slice().sort((a, b) => a - b);
          const emed = errs.length ? errs[Math.floor(errs.length / 2)] : null;
          const eworst = errs.length ? errs[errs.length - 1] : null;
          lines.push('AUDIO    ' + (dRate / secs).toFixed(1) + ' rate writes/s · ' + dSeeks + ' seeks · ' + dSyncs + ' sync ticks');
          if (emed != null) {
            lines.push('         sync error ' + Math.round(emed * 1000) + 'ms median · ' + Math.round(eworst * 1000) + 'ms worst' +
                       ' (dead band ' + Math.round((FM.syncTuning ? FM.syncTuning.dead : 0.045) * 1000) + 'ms)' +
                       (sampleOnly ? '' : ', since play, not this sample'));
          }
          if (dRate / secs > 4) {
            lines.push('         ! the rate is being rewritten often. preservesPitch turns that into a');
            lines.push('           PITCH change, which is heard as a scratchy warble. This is ours.');
          } else if (dSyncs > 20) {
            lines.push('         the sync controller is quiet, so scratchiness heard here is NOT our');
            lines.push('           rate correction. The decoder under load is the next suspect.');
          }
        }
        lines.push('PROJECT  ' + scene());
        lines.push('DEVICE   ' + device());
        lines.push('');
        const appMs = qi ? qi.avgFrameMs : 0;
        if (unusable) {
          lines.push('READ: nothing can be concluded from this run. Measure again with the app on');
          lines.push('screen the whole time.');
        } else {
          verdictLines(lines, { med: med, worst: worst, late: late, total: sorted.length, appMs: appMs, budget: budget,
                                effective: qi ? qi.effective : null, tier: qi ? qi.tier : null });
        }
        if (typeof done === 'function') done(lines.join('\n'));
      }

      requestAnimationFrame(tick);
      return true;
    },

    stop() { this.running = false; FM._videoDrawSink = null; FM._framePhaseSink = null; },
    _hasDeadline() { return this.running; },
  };
  const SPEED_W = 648, SPEED_H = 1152, SPEED_STILL = 1100, SPEED_MOVE = 1700;
  const SPEED = [['Nothing on it', []], ['Soften Skin', ['softskin']], ['Oil Paint', ['oilpaint']], ['Both of them', ['softskin', 'oilpaint']], ['Gaussian Blur', ['blur']], ['Filter at 60 %', null]];
  async function speedPhoto() {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 1080, 1920);
    sky.addColorStop(0, '#e8b89a'); sky.addColorStop(0.5, '#a8775c'); sky.addColorStop(1, '#2a3a58'); g.fillStyle = sky; g.fillRect(0, 0, 1080, 1920);
    for (let i = 0; i < 700; i++) { g.fillStyle = 'hsl(' + (i * 37 % 60) + ' 45% ' + (35 + i % 45) + '%)'; g.beginPath(); g.arc(i * 131 % 1080, i * 211 % 1920, 5 + i % 38, 0, 7); g.fill(); }
    const img = new Image(); img.src = c.toDataURL('image/jpeg', 0.92); await img.decode(); c.width = c.height = 0; return img;
  }
  FM.fxSpeed = {
    running: false, W: SPEED_W, H: SPEED_H, cases: SPEED.map(s => s[0]),
    async run(canvas, say, o) {
      if (this.running || !FM.renderScene || !FM.makeLayer) return '';
      this.running = true; if (FM.pause && FM.playing) FM.pause();
      const ver = document.querySelector('.ver'), row = (...c) => c.join('\t'),
            lines = ['EFFECTS  ' + (ver ? ver.textContent.trim() : ''), 'DEVICE   ' + device(), '', row('', 'still', 'move', 'size', 'whole')], tell = more => { try { say(lines.concat(more || []).join('\n')); } catch (e) {} };
      const L = FM.makeLayer('image', { name: 'Speed test', x: 540, y: 960, start: 0, duration: 60 }), project = { name: 'Speed test', width: 1080, height: 1920, fps: 30, duration: 60, background: '#000000' };
      const inst = (type, params) => { const e = FM.fxRegistry.makeInstance(type); e.id = 'speed_' + type; Object.assign(e.params, params || {}); return e; };
      const filter = () => { const e = inst(FM.FX_CONTAINER, { strength: 0.6 }); e.effects = [inst('contrast', { amount: 1.2 }), inst('highlightsshadows'), inst('temperature'), inst('vignette')]; return e; };
      let out = '';
      try {
        tell('Drawing the photo…'); const el = await speedPhoto(); FM.media.set(L.id, { kind: 'image', el: el, width: 1080, height: 1920 });
        canvas.width = SPEED_W; canvas.height = SPEED_H; canvas.__fmKeep = true; const g = canvas.getContext('2d');
        const stretch = async (ms, moves) => {
          const took = []; let t0 = performance.now(), last = t0, t = 0, small = 1; if (FM._draft) FM._draft.last = 1;
          while (this.running && (performance.now() - t0 < ms || took.length < 4)) {
            t += 1 / 30; canvas.__fmDraft = moves ? 1000 / 60 : 0; const a = performance.now(); FM.renderScene(g, { project: project, layers: [L], selectedId: null, selectedIds: [] }, t); took.push(performance.now() - a);
            if (moves && FM._draft && FM._draft.stage.ms) small = FM._draft.last || 1;
            await new Promise(r => requestAnimationFrame(r)); last = performance.now(); if (took.length === 1) t0 = last;
          }
          const s = took.slice(1).sort((x, y) => x - y); return { fps: Math.round((took.length - 1) / Math.max(1, last - t0) * 1000), ms: pct(s, 50), first: took[0], small: small };
        };
        const num = v => v < 10 ? v.toFixed(1) : String(Math.round(v));
        await stretch(o ? 60 : 500, false);
        for (const c of SPEED) {
          tell(c[0] + '…'); L.effects = c[1] ? c[1].map(k => inst(k)) : [filter()]; if (FM._still) FM._still.none();
          L.transform.x = 540; const a = await stretch((o && o.still) || SPEED_STILL, false); L.transform.x = { kf: [{ t: 0, v: 540, e: 'linear' }, { t: 60, v: 740, e: 'linear' }] }; const b = await stretch((o && o.move) || SPEED_MOVE, true);
          if (!this.running) break;
          lines.push(row(c[0], a.fps, b.fps, Math.round(b.small * 100) + '%', num(a.first))); tell();
        }
        if (this.running) out = lines.join('\n');
      } catch (e) { lines.push('It stopped: ' + (e && e.message ? e.message : e)); tell(); }
      finally { try { FM.media.remove(L.id); } catch (e) {} canvas.width = canvas.height = 0; if (FM.releaseScratchSoon) FM.releaseScratchSoon(); this.running = false; }
      return out;
    },
    stop() { this.running = false; },
  };
})(window.FM);
