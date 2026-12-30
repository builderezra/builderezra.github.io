window.FM = window.FM || {};
(function (FM) {
  'use strict';
  var MIME_CANDIDATES = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  var EXT = [
    [/^audio\/webm/, '.webm'],
    [/^audio\/mp4/, '.m4a'],
    [/^audio\/ogg/, '.ogg'],
    [/^audio\/wav|^audio\/x-wav/, '.wav'],
  ];
  var MAX_SECONDS = 600;
  var WARN_AT = 30;
  var MIN_SECONDS = 0.25;
  var SILENT_RMS = 0.006;
  var SILENT_AFTER = 3;
  var MIC_GONE = 'The microphone stopped, so the take stopped there.';
  var state = 'closed';
  var root = null, ui = {};
  var stream = null, micTracks = [];
  var trackListeners = [], trackMuted = false;
  var recorder = null, chunks = [], mime = '';
  var ac = null, analyser = null, srcNode = null, levelBuf = null, rafId = 0;
  var startedAt = 0, seconds = 0, tickId = 0, watchId = 0, silentFor = 0, lastLevelAt = 0;
  var blob = null, blobUrl = null;
  var wasPlaying = false;
  var onVis = null, onKey = null, onHide = null;
  var landsAt = 0, landsFirst = false;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clock(s) {
    s = Math.max(0, s || 0);
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function clockFine(s) {
    s = Math.max(0, s || 0);
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  }
  function capWords() {
    return MAX_SECONDS >= 60 ? (Math.round(MAX_SECONDS / 60 * 10) / 10) + ' minute' + (MAX_SECONDS >= 120 ? 's' : '')
                             : (Math.round(MAX_SECONDS * 10) / 10) + ' seconds';
  }
  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + '-' + p(d.getMinutes()) + '-' + p(d.getSeconds());
  }
  function extFor(type) {
    var t = String(type || '').toLowerCase();
    for (var i = 0; i < EXT.length; i++) if (EXT[i][0].test(t)) return EXT[i][1];
    return '.webm';
  }
  function pickMime(isSupported, candidates) {
    var list = candidates || MIME_CANDIDATES;
    if (typeof isSupported !== 'function') return '';
    for (var i = 0; i < list.length; i++) {
      try { if (isSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }

  function haveRecorder() { return typeof window.MediaRecorder === 'function'; }
  var micPending = null;
  var arming = false, armGen = 0;
  function openMic() {
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) {
      var e = new Error('getUserMedia unavailable');
      e.name = window.isSecureContext === false ? 'SecurityError' : 'NotFoundError';
      micPending = Promise.reject(e);
      micPending.catch(function () {});
      return micPending;
    }
    micPending = md.getUserMedia({ audio: true });
    return micPending;
  }
  function micLive() {
    if (arming) return true;
    var tr = (stream && stream.getTracks) ? stream.getTracks() : [];
    for (var i = 0; i < tr.length; i++) if (tr[i] && tr[i].readyState === 'live') return true;
    for (var j = 0; j < micTracks.length; j++) if (micTracks[j] && micTracks[j].readyState === 'live') return true;
    return false;
  }
  function releaseMic() {
    unlistenTracks();
    if (rafId) { try { cancelAnimationFrame(rafId); } catch (e) {} rafId = 0; }
    if (srcNode) { try { srcNode.disconnect(); } catch (e) {} srcNode = null; }
    analyser = null; levelBuf = null;
    if (ac) { try { if (ac.close) ac.close(); } catch (e) {} ac = null; }
    var tr = (stream && stream.getTracks) ? stream.getTracks().slice() : [];
    stream = null;
    for (var i = 0; i < micTracks.length; i++) if (tr.indexOf(micTracks[i]) < 0) tr.push(micTracks[i]);
    for (var j = 0; j < tr.length; j++) { try { tr[j].stop(); } catch (e) {} }
    if (FM.playbackSession) FM.playbackSession();
  }
  function startMeter() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !stream) return;
    if (rafId) { try { cancelAnimationFrame(rafId); } catch (e) {} rafId = 0; }
    if (srcNode) { try { srcNode.disconnect(); } catch (e) {} srcNode = null; }
    if (ac) { try { if (ac.close) ac.close(); } catch (e) {} ac = null; }
    try {
      ac = new AC();
      if (ac.resume) { try { ac.resume(); } catch (e) {} }
      srcNode = ac.createMediaStreamSource(stream);
      analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.4;
      srcNode.connect(analyser);
      levelBuf = new Uint8Array(analyser.fftSize);
    } catch (e) { analyser = null; return; }
    lastLevelAt = Date.now();
    silentFor = 0;
    drawLevel();
  }

  function drawLevel() {
    rafId = requestAnimationFrame(drawLevel);
    if (!analyser || !levelBuf) return;
    analyser.getByteTimeDomainData(levelBuf);
    var sum = 0;
    for (var i = 0; i < levelBuf.length; i++) { var v = (levelBuf[i] - 128) / 128; sum += v * v; }
    var rms = Math.sqrt(sum / levelBuf.length);
    var shown = Math.max(0, Math.min(1, Math.pow(rms * 4.2, 0.62)));
    if (ui.level) ui.level.style.width = (shown * 100).toFixed(1) + '%';
    if (ui.card) ui.card.dataset.level = shown.toFixed(3);
    var now = Date.now(), dt = (now - lastLevelAt) / 1000; lastLevelAt = now;
    silentFor = rms < SILENT_RMS ? silentFor + dt : 0;
    if (ui.quiet) ui.quiet.classList.toggle('hidden', !(trackMuted || silentFor > SILENT_AFTER));
  }

  function unlistenTracks() {
    trackListeners.forEach(function (l) { l.track.removeEventListener(l.type, l.fn); });
    trackListeners = []; trackMuted = false;
  }
  function listenTracks() {
    unlistenTracks();
    var tracks = stream.getAudioTracks();
    function quiet() {
      trackMuted = tracks.some(function (t) { return t.muted; });
      silentFor = 0;
      if (ui.quiet) ui.quiet.classList.toggle('hidden', !trackMuted);
    }
    tracks.forEach(function (track) {
      function listen(type, fn) {
        track.addEventListener(type, fn);
        trackListeners.push({ track: track, type: type, fn: fn });
      }
      listen('ended', function () { stop(MIC_GONE); });
      listen('mute', quiet);
      listen('unmute', quiet);
    });
    quiet();
  }
  function build() {
    root = el('div', 'hidden');
    root.id = 'vr-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Record voice');

    var card = el('div', 'vr-card'); ui.card = card;
    FM.glintRing(card, 'vr-glint');

    var top = el('div', 'vr-top');
    top.appendChild(el('div', 'vr-title', 'Record voice'));
    var x = el('button', 'vr-close', '✕');
    x.type = 'button'; x.setAttribute('aria-label', 'Close');
    if (FM.drawnX) FM.drawnX(x, 22);
    x.addEventListener('click', function () { close(); });
    top.appendChild(x);
    card.appendChild(top);
    card.appendChild(el('div', 'vr-privacy', 'Stays on this device'));

    ui.msg = el('div', 'vr-msg hidden');
    card.appendChild(ui.msg);

    var meter = el('div', 'vr-meter');
    meter.setAttribute('aria-hidden', 'true');
    ui.level = el('div', 'vr-meter-fill');
    meter.appendChild(ui.level);
    card.appendChild(meter);
    ui.meter = meter;

    ui.quiet = el('div', 'vr-quiet hidden', 'No sound is reaching the mic. Check it isn’t muted or in use by another app.');
    card.appendChild(ui.quiet);

    var timeRow = el('div', 'vr-timerow');
    ui.time = el('div', 'vr-time', '0:00');
    ui.time.setAttribute('role', 'timer');
    timeRow.appendChild(ui.time);
    ui.cap = el('div', 'vr-cap', '/ ' + clock(MAX_SECONDS));
    timeRow.appendChild(ui.cap);
    card.appendChild(timeRow);

    ui.status = el('div', 'vr-status', '');
    card.appendChild(ui.status);

    ui.rec = el('button', 'vr-rec');
    ui.rec.type = 'button';
    ui.rec.appendChild(el('span', 'vr-rec-mark'));
    ui.rec.addEventListener('click', onRecTap);
    ui.recwrap = el('div', 'vr-recwrap');
    ui.recwrap.appendChild(ui.rec);
    card.appendChild(ui.recwrap);
    ui.audio = el('audio', 'vr-audio');
    ui.audio.preload = 'metadata';
    ui.audio.setAttribute('hidden', '');
    card.appendChild(ui.audio);

    ui.playrow = el('div', 'vr-playrow hidden');
    ui.playBtn = el('button', 'vr-playbtn');
    ui.playBtn.type = 'button';
    ui.playBtn.setAttribute('aria-label', 'Play the recording');
    ui.playBtn.innerHTML = PLAY_ICON;
    ui.playBtn.addEventListener('click', togglePlayback);
    ui.playrow.appendChild(ui.playBtn);
    ui.playBar = el('div', 'vr-playbar');
    ui.playFill = el('div', 'vr-playfill');
    ui.playBar.appendChild(ui.playFill);
    var scrub = function (ev) {
      var r = ui.playBar.getBoundingClientRect();
      var d = ui.audio.duration;
      if (!(d > 0) || !isFinite(d)) d = seconds;
      if (!(d > 0) || !r.width) return;
      ui.audio.currentTime = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * d;
      paintPlayback();
    };
    ui.playBar.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      try { ui.playBar.setPointerCapture(ev.pointerId); } catch (e) {}
      scrub(ev);
    });
    ui.playBar.addEventListener('pointermove', function (ev) {
      if (ui.playBar.hasPointerCapture && ui.playBar.hasPointerCapture(ev.pointerId)) scrub(ev);
    });
    ui.playrow.appendChild(ui.playBar);
    ui.playTime = el('div', 'vr-playtime', '0:00');
    ui.playrow.appendChild(ui.playTime);
    card.appendChild(ui.playrow);
    ['timeupdate', 'play', 'pause', 'ended', 'loadedmetadata'].forEach(function (k) {
      ui.audio.addEventListener(k, paintPlayback);
    });

    ui.lands = el('div', 'vr-lands hidden', '');
    card.appendChild(ui.lands);
    ui.add = el('button', 'vr-btn vr-btn--add', 'Add to timeline');
    ui.add.type = 'button';
    ui.add.addEventListener('click', commit);
    ui.addrow = el('div', 'vr-actions vr-actions--primary');
    ui.addrow.appendChild(ui.add);
    card.appendChild(ui.addrow);

    var acts = el('div', 'vr-actions');
    ui.retake = el('button', 'vr-btn', 'Retake');
    ui.retake.type = 'button';
    ui.retake.addEventListener('click', retake);
    ui.cancel = el('button', 'vr-btn', 'Cancel');
    ui.cancel.type = 'button';
    ui.cancel.addEventListener('click', function () { close(); });
    acts.appendChild(ui.cancel); acts.appendChild(ui.retake);
    ui.actions = acts;
    card.appendChild(acts);
    root.addEventListener('pointerdown', function (ev) { if (ev.target === root) close(); });
    root.appendChild(card);
    document.body.appendChild(root);
  }

  var PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>';
  var PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1"/><rect x="13.4" y="5" width="3.6" height="14" rx="1"/></svg>';
  function togglePlayback() {
    if (!ui.audio || !ui.audio.src) return;
    if (ui.audio.paused) { var pr = ui.audio.play(); if (pr && pr.catch) pr.catch(function () {}); }
    else ui.audio.pause();
  }
  function paintPlayback() {
    if (!ui.audio) return;
    var d = ui.audio.duration, t = ui.audio.currentTime || 0;
    if (!(d > 0) || !isFinite(d)) d = seconds || 0;
    ui.playFill.style.width = (d > 0 ? Math.max(0, Math.min(1, t / d)) * 100 : 0).toFixed(1) + '%';
    ui.playTime.textContent = clock(t) + ' / ' + clock(d);
    var playing = !ui.audio.paused && !ui.audio.ended;
    ui.playBtn.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
    ui.playBtn.setAttribute('aria-label', playing ? 'Pause the recording' : 'Play the recording');
  }

  function say(text, kind) {
    if (!ui.msg) return;
    ui.msg.textContent = text || '';
    ui.msg.classList.toggle('hidden', !text);
    ui.msg.classList.toggle('vr-msg--bad', kind === 'bad');
  }

  function paint() {
    if (!root) return;
    var rec = state === 'recording', rev = state === 'review', bad = state === 'error';
    var arming = state === 'idle' && !stream;
    root.dataset.state = state;
    ui.rec.classList.toggle('rec', rec);
    ui.rec.disabled = bad || rev || arming;
    ui.rec.setAttribute('aria-label', rec ? 'Stop recording' : 'Start recording');
    ui.rec.title = rec ? 'Stop recording' : 'Start recording';
    ui.meter.classList.toggle('hidden', rev || bad);
    ui.recwrap.classList.toggle('hidden', rev || bad);
    ui.playrow.classList.toggle('hidden', !rev);
    ui.lands.classList.toggle('hidden', !rev);
    ui.addrow.classList.toggle('hidden', !rev);
    ui.retake.classList.toggle('hidden', !(rev || bad));
    ui.cancel.textContent = rec ? 'Discard' : 'Cancel';
    ui.add.disabled = !rev;
    ui.time.classList.toggle('warn', rec && (MAX_SECONDS - seconds) <= WARN_AT);
    ui.cap.classList.toggle('hidden', rev || bad);
    ui.time.classList.toggle('hidden', rev || bad);
    if (!rec) ui.quiet.classList.add('hidden');
    ui.status.textContent =
      arming ? 'Asking for the microphone…'
      : state === 'idle' ? 'Mic is live'
      : rec ? 'Recording…'
      : rev ? 'Recorded ' + seconds.toFixed(1) + 's, mic released'
      : '';
  }
  function open() {
    if (state !== 'closed') return;
    if (!root) build();
    chunks = []; blob = null; seconds = 0; silentFor = 0;
    say('');
    root.classList.remove('hidden');
    state = 'idle';
    ui.time.textContent = '0:00';
    if (ui.level) ui.level.style.width = '0%';
    wasPlaying = !!FM.playing;
    if (wasPlaying && FM.pause) {
      try { FM.pause(); } catch (e) {}
      say('Playback paused so the take is clean.');
    }

    listen();
    paint();
    arm();
    vr2Begin();
  }
  function listen() {
    onVis = function () {
      if (document.hidden) bgStop();
      else if (state === 'idle' && !stream && !arming) arm(true);
    };
    document.addEventListener('visibilitychange', onVis);
    onHide = function () { releaseMic(); };
    window.addEventListener('pagehide', onHide);
    onKey = function (e) {
      if (!root || root.classList.contains('hidden')) return;
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
  }
  function arm(keepMsg) {
    if (!haveRecorder()) {
      fail('This browser can’t record audio (no MediaRecorder). Import an audio file instead.');
      return;
    }
    if (!keepMsg) say('');
    var gen = ++armGen;
    arming = true;
    try { if (navigator.audioSession && navigator.audioSession.type === 'playback') navigator.audioSession.type = 'auto'; } catch (e) {}
    var chain = Promise.resolve().then(FM.voiceRec._openMic).then(function (s) {
      if (gen === armGen) arming = false;
      if (state === 'closed' || stream) {
        try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return s;
      }
      stream = s;
      micTracks = s.getTracks ? s.getTracks() : [];
      state = 'idle';
      startMeter();
      paint();
      return s;
    });
    micPending = chain;
    chain.catch(function (err) {
      if (gen === armGen) arming = false;
      if (gen !== armGen || stream) return;
      var n = (err && err.name) || '';
      var m = n === 'NotAllowedError' || n === 'PermissionDeniedError' ? 'Microphone blocked. Allow mic access for this site, then tap ' + AGAIN + '.'
        : n === 'SecurityError' ? 'Recording needs a secure page (https, or localhost). Import an audio file instead.'
        : n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError' ? 'No microphone found. Connect one, then tap ' + AGAIN + '.'
        : n === 'NotReadableError' || n === 'TrackStartError' ? 'The microphone is busy: another app is using it. Close it, then tap ' + AGAIN + '.'
        : 'Could not open the microphone' + (n ? ' (' + n + ')' : '') + '.';
      fail(m);
    });
  }
  var AGAIN = 'Try again';
  function fail(msg) {
    releaseMic();
    state = 'error';
    say(msg, 'bad');
    ui.retake.textContent = AGAIN;
    paint();
  }

  function close() {
    if (state === 'closed') return;
    if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) {} }
    recorder = null;
    stopTick(); stopWatch();
    releaseMic();
    revoke();
    chunks = []; blob = null;
    state = 'closed';
    if (root) root.classList.add('hidden');
    if (onVis) { document.removeEventListener('visibilitychange', onVis); onVis = null; }
    if (onHide) { window.removeEventListener('pagehide', onHide); onHide = null; }
    if (onKey) { document.removeEventListener('keydown', onKey, true); onKey = null; }
    if (ui.retake) ui.retake.textContent = 'Retake';
  }

  function revoke() {
    if (ui.audio) { try { ui.audio.pause(); } catch (e) {} ui.audio.removeAttribute('src'); try { ui.audio.load(); } catch (e) {} }
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; }
  }
  function onRecTap() {
    if (state === 'recording') { stop(''); return; }
    if (state === 'idle') start();
  }
  function bgStop() {
    if (state === 'recording') stop('The app went to the background, so the take stopped there.');
  }

  function start() {
    if (state !== 'idle' || !stream) return;
    ui._note = '';
    if (FM.playing && FM.pause) { try { FM.pause(); } catch (e) {} }
    mime = pickMime(window.MediaRecorder && MediaRecorder.isTypeSupported
      ? MediaRecorder.isTypeSupported.bind(MediaRecorder) : null);
    chunks = [];
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch (e) {
      try { recorder = new MediaRecorder(stream); mime = ''; }
      catch (e2) { fail('This browser refused to start a recording (' + (e2.name || 'error') + ').'); return; }
    }
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onerror = function () { fail('The recording stopped with an error.'); };
    recorder.onstop = finish;
    try { recorder.start(250); } catch (e) { fail('This browser refused to start a recording.'); return; }
    startedAt = Date.now(); seconds = 0; silentFor = 0;
    state = 'recording';
    listenTracks();
    say('');
    paint();
    startTick();
  }

  function startTick() {
    stopTick();
    tickId = setInterval(function () {
      seconds = (Date.now() - startedAt) / 1000;
      ui.time.textContent = clock(seconds);
      var left = MAX_SECONDS - seconds;
      ui.time.classList.toggle('warn', left <= WARN_AT);
      if (left <= WARN_AT && left > 0) say(Math.ceil(left) + 's left. ' + capWords() + ' is the limit for one take.');
      if (seconds >= MAX_SECONDS) stop('Stopped at the ' + capWords() + ' limit. Everything up to here is kept.');
    }, 200);
  }
  function stopTick() { if (tickId) { clearInterval(tickId); tickId = 0; } }
  function stop(note) {
    if (state !== 'recording' || watchId) return;
    unlistenTracks();
    seconds = (Date.now() - startedAt) / 1000;
    stopTick();
    ui._note = note || '';
    if (recorder) {
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch (e) {}
      watchId = setTimeout(function () { watchId = 0; finish(); }, 900);
      return;
    }
    finish();
  }
  function stopWatch() { if (watchId) { clearTimeout(watchId); watchId = 0; } }

  function finish() {
    if (state !== 'recording') return;
    stopWatch();
    if (tickId) { seconds = (Date.now() - startedAt) / 1000; stopTick(); }
    if (!ui._note && micTracks.some(function (t) { return t && t.readyState === 'ended'; })) ui._note = MIC_GONE;
    recorder = null;
    releaseMic();
    blob = chunks.length ? new Blob(chunks, { type: mime || (chunks[0] && chunks[0].type) || '' }) : null;
    chunks = [];
    if (!blob || !blob.size || seconds < MIN_SECONDS) {
      blob = null;
      state = 'idle';
      say('Too short: nothing was recorded. Hold the take for at least a moment.', 'bad');
      ui.time.textContent = '0:00';
      paint();
      if (!document.hidden) arm(true);
      return;
    }

    blobUrl = URL.createObjectURL(blob);
    ui.audio.src = blobUrl;
    paintPlayback();
    paintLands();
    state = 'review';
    say(ui._note || '');
    ui._note = '';
    paint();
  }
  function paintLands() {
    landsFirst = !!(FM.scene && FM.scene.layers && FM.scene.layers.length === 0);
    landsAt = FM.time || 0;
    ui.lands.textContent = 'Lands at ' + clockFine(landsFirst ? 0 : landsAt);
  }
  function reviewAgain(b, secs) {
    if (state !== 'closed' || !root || !b || !b.size) return false;
    blob = b; seconds = secs || 0; chunks = [];
    root.classList.remove('hidden');
    listen();
    blobUrl = URL.createObjectURL(b);
    ui.audio.src = blobUrl;
    paintPlayback();
    if (FM.pause && FM.playing) { try { FM.pause(); } catch (e) {} }
    paintLands();
    state = 'review';
    say('It did not go in, so the take is still here. Tap Add to timeline to try again.', 'bad');
    paint();
    vr2Begin();
    return true;
  }

  function retake() {
    revoke();
    blob = null; chunks = []; seconds = 0;
    ui.time.textContent = '0:00';
    ui.retake.textContent = 'Retake';
    state = 'idle';
    say('');
    paint();
    arm();
  }
  function commit() {
    if (state !== 'review' || !blob) return;
    var b = blob, secs = seconds;
    ui.add.disabled = true;
    var name = 'Voice ' + stamp() + extFor(b.type || mime);
    var file;
    try {
      file = new File([b], name, { type: b.type || mime || 'audio/webm', lastModified: Date.now() });
    } catch (e) {
      file = b; try { file.name = name; } catch (e2) {}
    }
    close();
    FM.voiceRec.addFile(file, secs).catch(function (err) {
      var landed = false;
      try {
        landed = ((FM.scene && FM.scene.layers) || []).some(function (l) { var m = FM.media && FM.media.get(l.id); return !!(m && m.file === file); });
      } catch (e) {}
      if (!landed) { try { reviewAgain(b, secs); } catch (e) {} }
      if (FM.reportError) FM.reportError('adding a voice recording', err);
      if (FM.toast) FM.toast('Could not add the recording. The details are in Settings \u2192 Last error \u2192 Copy', 6000);
    });
  }
  async function addFile(file, measured) {
    FM._importing = (FM._importing || 0) + 1;
    try {
    var rec = await FM.loadVideoFile(file);
    if (!(rec.duration > 0) && measured > 0) rec.duration = measured;
    FM.addMediaLayer(rec);
    if (FM.toast) FM.toast('Recording added: ' + (rec.duration || measured || 0).toFixed(1) + 's');
    return rec;
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  }
  var vr2 = null;
  var MIC_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.8 11.2v.6a6.2 6.2 0 0 0 12.4 0v-.6M12 18v3M8.8 21h6.4"/></svg>';
  function vr2Build() {
    vr2 = { wrapped: false, raf: 0, peaks: [], pps: 0, t0: 0, was: 'closed', on: false, gutW: 0 };
    vr2.shield = el('div', 'vr2-shield');
    vr2.bar = el('div', 'vr2-bar');
    vr2.dot = el('i', 'vr2-dot');
    vr2.word = el('span', 'vr2-word', '');
    vr2.stat = el('span', 'vr2-stat', '');
    vr2.lane = el('div', 'vr2-lane');
    vr2.gut = el('div', 'vr2-gut');
    vr2.gut.innerHTML = '<span class="vr2-mic">' + MIC_ICO + '</span>';
    vr2.gut.appendChild(el('span', 'vr2-voice', 'Voice'));
    vr2.trk = el('div', 'vr2-trk');
    vr2.take = el('div', 'vr2-take');
    vr2.cv = el('canvas', 'vr2-cv');
    vr2.cv.setAttribute('aria-hidden', 'true');
    vr2.take.appendChild(vr2.cv);
    vr2.wedge = el('i', 'vr2-wedge');
    vr2.tn = el('span', 'vr2-tn', '');
    vr2.trk.append(vr2.take, vr2.wedge, vr2.tn);
    vr2.lane.append(vr2.gut, vr2.trk);
    vr2.onKey = function (e) {
      if (!vr2 || !vr2.on || state === 'closed') return;
      var tag = (e.target && e.target.tagName) || '';
      if ((e.key === ' ' || e.code === 'Space') && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(tag) && (state === 'recording' || state === 'idle')) {
        e.preventDefault(); e.stopPropagation();
        if (e.repeat) return;
        if (!ui.rec.disabled) onRecTap();
      }
    };
  }
  function vr2Wrap(on) {
    var card = ui.card;
    if (on && !vr2.wrapped) {
      var first = ui.msg, nodes = [];
      for (var n = first; n; n = n.nextSibling) nodes.push(n);
      nodes.forEach(function (x) { vr2.bar.appendChild(x); });
      ui.timerow = ui.time.parentNode;
      ui.timerow.insertBefore(vr2.dot, ui.time);
      ui.rec.appendChild(vr2.word);
      vr2.bar.appendChild(vr2.stat);
      card.append(vr2.bar, vr2.lane);
      root.insertBefore(vr2.shield, root.firstChild);
      vr2.wrapped = true;
    } else if (!on && vr2.wrapped) {
      [vr2.dot, vr2.word, vr2.stat, vr2.shield].forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); });
      while (vr2.bar.firstChild) card.insertBefore(vr2.bar.firstChild, vr2.bar);
      card.removeChild(vr2.bar); card.removeChild(vr2.lane);
      vr2.wrapped = false;
    }
  }
  function vr2Begin() {
    if (!root || !ui.card) return;
    var on = !!(FM._fullLook && FM._fullLook());
    if (!vr2) { if (!on) return; vr2Build(); }
    vr2Wrap(on);
    root.classList.toggle('vr2', on);
    vr2.on = on;
    if (!on) { vr2End(); return; }
    document.body.classList.add('vr2-open');
    window.removeEventListener('keydown', vr2.onKey, true);
    window.addEventListener('keydown', vr2.onKey, true);
    vr2.was = '';
    vr2.landsFirst = !!(FM.scene && FM.scene.layers && FM.scene.layers.length === 0);
    if (!vr2.raf) vr2.raf = requestAnimationFrame(vr2Frame);
    vr2Place(true);
  }
  function vr2End() {
    if (!vr2) return;
    if (vr2.raf) { cancelAnimationFrame(vr2.raf); vr2.raf = 0; }
    window.removeEventListener('keydown', vr2.onKey, true);
    document.body.classList.remove('vr2-open');
    document.body.style.removeProperty('--vr2-h');
  }
  function vr2Anchor() {
    var tl = document.getElementById('timeline'), tracks = document.getElementById('tl-tracks');
    if (!tl || !tracks) return null;
    var row = tracks.querySelector('.tl-addrow'), head = row && row.querySelector('.tl-addrow-head');
    var tr = tl.getBoundingClientRect(), rr = row ? row.getBoundingClientRect() : null;
    var hr = head ? head.getBoundingClientRect() : null;
    return { tl: tl, tr: tr, row: row, top: rr && rr.height > 0 ? rr.top : tracks.getBoundingClientRect().top, headRight: hr && hr.width > 0 ? hr.right : tr.left + (FM._tlHeadW ? FM._tlHeadW() : 72) };
  }
  function vr2Place(first) {
    var a = vr2Anchor(), card = ui.card;
    if (!a) return;
    var h = Math.ceil(card.getBoundingClientRect().height) || 0;
    if (h && document.body.style.getPropertyValue('--vr2-h') !== h + 'px') document.body.style.setProperty('--vr2-h', h + 'px');
    if (a.row) {
      var rr = a.row.getBoundingClientRect();
      if (rr.top < a.tr.top - 0.5) a.tl.scrollTop -= Math.ceil(a.tr.top - rr.top);
      else if (first && rr.bottom > a.tr.bottom + 0.5) a.tl.scrollTop += Math.ceil(Math.min(rr.bottom - a.tr.bottom, rr.top - a.tr.top));
      a = vr2Anchor();
    }
    var at = [Math.round(a.top), Math.round(a.tr.left), Math.round(a.tl.clientWidth || a.tr.width)].join(',');
    if (at !== vr2.at) {
      vr2.at = at;
      card.style.setProperty('--vr2-top', Math.round(a.top) + 'px');
      card.style.setProperty('--vr2-left', Math.round(a.tr.left) + 'px');
      card.style.setProperty('--vr2-width', Math.round(a.tl.clientWidth || a.tr.width) + 'px');
    }
    var lr = vr2.lane.getBoundingClientRect(), gw = Math.max(40, Math.round(a.headRight - lr.left));
    if (gw !== vr2.gutW) { vr2.gutW = gw; vr2.lane.style.setProperty('--vr2-gut', gw + 'px'); }
  }
  function vr2X(t) {
    var inner = document.getElementById('tl-inner');
    if (!inner || !FM.timeline || !FM.timeline.timeToX) return null;
    return inner.getBoundingClientRect().left + FM.timeline.timeToX(t) - vr2.trk.getBoundingClientRect().left;
  }
  function vr2Frame() {
    vr2.raf = requestAnimationFrame(vr2Frame);
    if (state === 'closed') { vr2End(); return; }
    if (!(FM._fullLook && FM._fullLook())) { vr2Begin(); return; }
    if (state !== vr2.was) {
      if (state === 'recording') { vr2.peaks = []; vr2.pps = FM.timeline && FM.timeline.pxPerSec ? FM.timeline.pxPerSec() : 40; vr2.t0 = vr2.landsFirst ? 0 : (FM.time || 0); }
      vr2.was = state;
    }
    var rec = state === 'recording', rev = state === 'review';
    vr2.word.textContent = rec ? 'Stop' : 'Record';
    vr2.stat.textContent = (state === 'idle' && !stream) ? 'Asking for the microphone…' : rec ? 'Recording' : '';
    vr2.stat.classList.toggle('hidden', !vr2.stat.textContent);
    vr2.secs = rec ? Math.max(0, (Date.now() - startedAt) / 1000) : seconds;
    if (rec) {
      var lv = parseFloat(ui.card.dataset.level) || 0, b = Math.floor(vr2.secs * vr2.pps / 3);
      if (b >= 0 && b < 20000) vr2.peaks[b] = Math.max(vr2.peaks[b] || 0, lv);
    }
    vr2Place(false);
    vr2Draw(rec, rev);
  }
  var VR2_FOLLOW = 24;
  function vr2Draw(rec, rev) {
    var show = (rec || rev) && vr2.pps > 0;
    vr2.take.classList.toggle('hidden', !show);
    vr2.take.classList.toggle('vr2-ghost', rev);
    vr2.wedge.classList.toggle('hidden', !rec);
    vr2.tn.classList.toggle('hidden', !rev);
    if (!show) return;
    var t0 = rev ? (landsFirst ? 0 : landsAt) : vr2.t0, x0 = vr2X(t0);
    if (x0 == null) { vr2.take.classList.add('hidden'); return; }
    var w = Math.max(2, vr2.secs * vr2.pps), tw = vr2.trk.clientWidth || 0;
    if (rec && tw > 0) { var over = x0 + w - (tw - VR2_FOLLOW); if (over > 0) x0 -= over; }
    vr2.take.style.left = x0.toFixed(1) + 'px';
    vr2.take.style.width = w.toFixed(1) + 'px';
    vr2.wedge.style.left = (x0 + w).toFixed(1) + 'px';
    if (rev) {
      vr2.tn.textContent = 'Lands at ' + clockFine(t0);
      vr2.tn.style.left = Math.max(8, Math.min(tw - (vr2.tn.offsetWidth || 0) - 8, x0 + 8)).toFixed(1) + 'px';
    }
    var from = Math.max(0, -x0), to = Math.min(w, tw - x0), vis = Math.max(0, Math.ceil(to - from));
    var cv = vr2.cv, H = Math.max(1, vr2.take.clientHeight), dpr = window.devicePixelRatio || 1;
    var ink = getComputedStyle(vr2.take).color;
    var sig = [rec, rev, x0.toFixed(1), w.toFixed(1), tw, H, dpr, ink, vr2.peaks.length, rec ? vr2.peaks[vr2.peaks.length - 1] : 0].join('|');
    if (sig === vr2.sig) return;
    vr2.sig = sig;
    cv.style.left = from.toFixed(1) + 'px'; cv.style.width = vis + 'px';
    if (cv.width !== Math.round(vis * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.max(1, Math.round(vis * dpr)); cv.height = Math.round(H * dpr); }
    var g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, vis, H);
    g.fillStyle = ink;
    for (var bi = Math.floor(from / 3); bi * 3 < to; bi++) {
      var v = vr2.peaks[bi] || 0, bh = Math.max(2, v * (H - 6));
      g.fillRect(bi * 3 - from, (H - bh) / 2, 2, bh);
    }
  }
  FM.voiceRec = {
    open: open,
    _micPending: function () { return micPending; },
    close: close,
    isOpen: function () { return state !== 'closed'; },
    addFile: addFile,
    _openMic: openMic,
    micLive: micLive,
    _pickMime: pickMime,
    _mimeCandidates: MIME_CANDIDATES.slice(),
    _extFor: extFor,
    _state: function () { return state; },
    _tracks: function () { return micTracks.slice(); },
    _stop: function (note) { stop(note); },
    _hidden: bgStop,
    MAX_SECONDS: MAX_SECONDS,
    MIN_SECONDS: MIN_SECONDS,
    _setMax: function (n) {
      var was = MAX_SECONDS;
      MAX_SECONDS = n;
      if (ui.cap) ui.cap.textContent = '/ ' + clock(MAX_SECONDS);
      return was;
    },
  };
})(window.FM);
