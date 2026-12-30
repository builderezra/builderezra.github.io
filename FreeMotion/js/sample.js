window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const MIME_CANDIDATES = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
  ];
  FM._sampleMimeCandidates = MIME_CANDIDATES.slice();
  FM._sampleMime = function (isSupported) {
    if (typeof isSupported !== 'function') return null;
    for (let i = 0; i < MIME_CANDIDATES.length; i++) {
      if (isSupported(MIME_CANDIDATES[i])) return MIME_CANDIDATES[i];
    }
    return null;
  };

  FM.addSampleClip = async function (seconds) {
    seconds = seconds || 4;
    const W = 720, H = 1280, FPS = 30;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const stream = cv.captureStream(FPS);
    let ac = null, osc = null, drawTimer = 0;
    const cleanup = () => {
      if (drawTimer) { clearInterval(drawTimer); drawTimer = 0; }
      try { if (osc) osc.stop(); } catch (e) {}
      try { if (ac && ac.state !== 'closed') ac.close(); } catch (e) {}
      try { stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); } catch (e) {}
    };
    FM._importing = (FM._importing || 0) + 1;
    try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();
    const dest = ac.createMediaStreamDestination();
    osc = ac.createOscillator();
    const gain = ac.createGain();
    gain.gain.value = 0.12;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, ac.currentTime);
    osc.frequency.linearRampToValueAtTime(880, ac.currentTime + seconds);
    osc.connect(gain).connect(dest);
    osc.start();
    dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));

    const mime = FM._sampleMime(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } });
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise(res => { rec.onstop = res; });

    function draw(t) {
      const p = Math.min(1, t / seconds);
      g.fillStyle = '#101522'; g.fillRect(0, 0, W, H);
      const bx = 90 + p * (W - 180), by = H * 0.32;
      g.fillStyle = '#5b8cff'; g.beginPath(); g.arc(bx, by, 64, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.textAlign = 'center';
      g.font = 'bold 60px sans-serif'; g.fillText('→', W / 2, H * 0.52);
      g.font = 'bold 200px sans-serif'; g.fillStyle = '#ffd34d';
      g.fillText(String(Math.floor(t * FPS)).padStart(3, '0'), W / 2, H * 0.74);
      g.font = '30px sans-serif'; g.fillStyle = '#9aa3b2';
      g.fillText('SAMPLE: forward', W / 2, H * 0.84);
    }
    const t0 = performance.now();
    draw(0);
    rec.start();
    drawTimer = setInterval(() => draw((performance.now() - t0) / 1000), Math.round(1000 / FPS));
    setTimeout(() => { clearInterval(drawTimer); if (rec.state !== 'inactive') rec.stop(); }, seconds * 1000);

    await stopped;
    cleanup();
    const outType = String(rec.mimeType || (mime || 'video/webm')).split(';')[0] || 'video/webm';
    const ext = outType.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: outType });
    const file = new File([blob], 'sample-clip.' + ext, { type: outType });
    const recObj = await FM.loadVideoFile(file);
    if (!isFinite(recObj.duration) || recObj.duration <= 0) recObj.duration = seconds;
    FM.addMediaLayer(recObj);
    return 'sample clip added (' + (recObj.duration || 0).toFixed(2) + 's)';

    } catch (e) {
      cleanup();
      if (FM.toast) FM.toast('Could not make a sample clip on this browser', 3200);
      try { console.warn('addSampleClip failed', e); } catch (_) {}
      return null;
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  };
})(window.FM);
