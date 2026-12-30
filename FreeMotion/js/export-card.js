(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const $ = function (id) { return document.getElementById(id); };
  const val = function (id) { const e = $(id); return e ? e.value : ''; };

  const NAME = { video: 'Video', gif: 'GIF', picture: 'Picture', sound: 'Sound', frames: 'Frames' };
  const FMT = { video: 'mp4', gif: 'gif', picture: 'frame', frames: 'frames' };
  function kindOf(fmt) {
    return fmt === 'gif' ? 'gif' : fmt === 'frame' ? 'picture' : fmt === 'frames' ? 'frames'
      : (fmt === 'audio' || fmt === 'audiom4a') ? 'sound' : 'video';
  }
  const ROWS = {
    video: { size: 1, fps: 1, quality: 1, part: 1 },
    gif: { size: 1, fps: 1, alpha: 1, part: 1 },
    picture: { size: 1 },
    sound: { sound: 1, part: 1 },
    frames: { size: 1, fps: 1, alpha: 1, part: 1 }
  };
  const LISTS = ['size', 'fps', 'quality', 'sound', 'part'];
  const QNAME = { '0.18': 'Best', '0.1': 'Balanced', '0.05': 'Smallest' };
  const PART = { whole: 'Whole video', loop: 'Between your marks', clip: 'Selected clip' };
  const NO_MARKS = 'No marks set';
  const ui = { list: null, more: false, sound: 'wav', why: false };
  function clampDim(v, fallback) { const n = Math.round(parseFloat(v)); return (isFinite(n) && n >= 16) ? Math.min(7680, n) : fallback; }
  function spanLen(range) {
    const P = FM.scene.project;
    const s = FM.exportSpan ? FM.exportSpan(range) : { from: null, to: null };
    if (!s || s.stop) return 0;
    const a = s.from == null ? 0 : s.from, b = s.to == null ? (P.duration || 0) : s.to;
    return Math.max(0, b - a);
  }
  function facts() {
    const P = FM.scene.project;
    const fmt = val('exp-format') || 'mp4', res = val('exp-res') || '1', custom = res === 'custom';
    const f = {
      P: P, fmt: fmt, kind: kindOf(fmt), res: res, custom: custom,
      scale: custom ? 1 : (parseFloat(res) || 1),
      outW: custom ? clampDim(val('exp-cw'), P.width) : 0,
      outH: custom ? clampDim(val('exp-ch'), P.height) : 0,
      fpsSel: val('exp-fps') || 'project',
      fps: FM._exportFps ? FM._exportFps() : (P.fps || 30),
      q: parseFloat(val('exp-quality')) || 0.1,
      range: val('exp-range') || 'whole'
    };
    f.len = spanLen(f.range);
    return f;
  }
  function dimsFor(f, kind, scale, outW, outH) {
    const P = f.P;
    if (kind === 'picture') {
      let sc = scale;
      if (P.width * P.height * sc * sc > 64e6) sc = Math.sqrt(64e6 / (P.width * P.height));
      return [Math.max(1, Math.round(P.width * sc)), Math.max(1, Math.round(P.height * sc))];
    }
    const own = outW > 0 && outH > 0;
    const bw = own ? outW : P.width * scale, bh = own ? outH : P.height * scale;
    if (kind === 'video') return [Math.max(2, Math.round(bw / 2) * 2), Math.max(2, Math.round(bh / 2) * 2)];
    let w = Math.max(1, Math.round(bw)), h = Math.max(1, Math.round(bh));
    if (kind === 'gif') {
      const L = Math.max(w, h);
      if (L > 640) { const k = 640 / L; w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); }
    }
    return [w, h];
  }
  function dims(f) { return dimsFor(f, f.kind, f.scale, f.outW, f.outH); }
  const GIF_FPS = 50;
  function rateOf(f) { return f.kind === 'gif' ? Math.min(GIF_FPS, f.fps) : f.fps; }
  function sizeSteps(f) {
    const sel = $('exp-res'), out = [];
    if (!sel) return out;
    [].forEach.call(sel.options, function (o) {
      if (o.value === 'custom') return;
      const s = parseFloat(o.value) || 1, d = dimsFor(f, f.kind, s, 0, 0), p = /^(\d+)p\b/.exec(o.textContent || '');
      const on = f.res === o.value || (f.kind === 'picture' && f.custom && s === 1);
      const same = f.kind === 'gif' ? out.filter(function (t) { return t.w === d[0] && t.h === d[1]; })[0] : null;
      if (same) { if (on) same.on = same.keep = true; return; }
      const less = f.kind === 'gif' && (d[0] < Math.round(f.P.width * s) || d[1] < Math.round(f.P.height * s));
      out.push({ value: o.value, scale: s, own: s === 1, p: p ? p[1] : '', label: less ? d[0] + '×' + d[1] : p ? p[1] + 'p' : o.textContent,
        w: d[0], h: d[1], less: less, on: on, about: f.kind === 'video' ? 'about ' + mb(mp4Bytes(f, s, 0, 0, f.fps, f.q, f.len)) : '' });
    });
    return out;
  }
  function fpsSteps(f) {
    const sel = $('exp-fps'), pf = f.P.fps || 30, gif = f.kind === 'gif', out = [];
    if (!sel) return out;
    [].forEach.call(sel.options, function (o) {
      if (o.value === 'custom') return;
      const own = o.value === 'project', n = own ? pf : (parseFloat(o.value) || 30), makes = gif ? Math.min(GIF_FPS, n) : n, on = f.fpsSel === o.value;
      const same = gif && !own ? out.filter(function (t) { return !t.own && t.n === makes; })[0] : null;
      if (same) { if (on) same.on = same.keep = true; return; }
      out.push({ value: o.value, own: own, n: makes, less: makes < n, on: on, about: f.kind === 'video' ? 'about ' + mb(mp4Bytes(f, f.scale, f.outW, f.outH, makes, f.q, f.len)) : '' });
    });
    return out;
  }
  function mp4Bytes(f, scale, outW, outH, fps, q, len) {
    const P = f.P;
    const bpW = outW || (P.width * scale), bpH = outH || (P.height * scale);
    const br = Math.min(80e6, Math.round(bpW * bpH * fps * q));
    const snd = (FM.projectHasAudio && FM.projectHasAudio() && !silence()) ? 160e3 : 0;
    return (br + snd) * len / 8;
  }
  function soundBytes(m4a, len) { return m4a ? 160e3 * len / 8 : 44 + 48000 * 2 * 2 * len; }
  function mb(bytes) {
    const n = bytes / 1e6;
    if (!(n > 0)) return '0 KB';
    if (n < 1) return Math.max(1, Math.round(n * 1000)) + ' KB';
    return (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + ' MB';
  }
  function clock(s) {
    if (!(s > 0)) return '0:00';
    if (s < 1) return (Math.round(s * 10) / 10) + ' s';
    s = Math.round(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function fpsTxt(n) { return String(Math.round(n * 100) / 100); }
  function framesMax() { return (FM.exporter && FM.exporter.FRAMES_MAX) || 900; }
  function frameCount(f) { return Math.max(1, Math.round(f.len * f.fps)); }
  function framesOver(f) { return f.kind === 'frames' && frameCount(f) > framesMax(); }
  function hasMarks() { return !!(FM.hasLoopRegion && FM.hasLoopRegion()); }
  function picked() { return !!(FM.selectedLayer && FM.selectedLayer(FM.scene)); }
  function soloLayer() {
    const id = FM._exportSoloId ? FM._exportSoloId() : null;
    return id && FM.layerById ? FM.layerById(FM.scene, id) : null;
  }
  function sounds() {
    const all = (FM.scene && FM.scene.layers) || [], one = soloLayer(), group = !!one && one.type === 'group', solo = !one && all.some(function (l) { return l.solo; });
    const span = FM.exportSpan ? FM.exportSpan(val('exp-range')) : {}, part = !span.stop && span.to != null;
    const can = (group ? FM.groupDescendants(one.id) : one ? [one] : all).filter(function (l) { return l && l.type === 'video' && !(FM.hasAudioTrack && FM.hasAudioTrack(l) === false); });
    const here = can.filter(function (l) { return !part || Math.min(l.start + l.duration, span.to) > Math.max(l.start, span.from); });
    const on = here.filter(function (l) { return l.visible !== false && !(FM.groupHidden && FM.groupHidden(l)) && (!solo || l.solo); });
    return { one: !!one && !group, group: group, can: can, here: here, on: on, heard: on.filter(function (l) { return !l.muted && (FM.isAnimated(l.volume) || FM.layerVolume(l, l.start) > 0); }) };
  }
  function silence() {
    const s = sounds(), down = s.on.length === s.here.length && s.on.every(function (l) { return !l.muted; });
    if (s.heard.length) return '';
    if (!s.can.length) return 'No sound in this ' + (s.group ? 'group' : s.one ? 'layer' : 'project');
    if (!s.here.length) return 'No sound in this part';
    if (s.one) return !s.on.length ? 'This layer is hidden' : down ? 'This layer’s volume is 0%' : 'This layer’s sound is muted';
    return down ? 'Every sound here is at 0% volume' : 'Every sound here is muted or hidden';
  }
  let asking = false, seen = [], fresh = false;
  function askSound() {
    const d = $('export-dialog');
    if (asking || !d || d.classList.contains('hidden') || !FM.probeAudioTrack || !FM.hasAudioTrack) return;
    const ls = sounds().heard;
    if (!ls.length || ls.some(function (l) { return FM.hasAudioTrack(l) === true || seen.indexOf(l.id) >= 0; })) return;
    asking = true;
    const next = function () { const l = ls.shift(); if (!l) return null; seen.push(l.id); return Promise.resolve(FM.probeAudioTrack(l)).then(function (v) { return v === false ? next() : null; }); };
    Promise.resolve().then(next).catch(function () {}).then(function () {
      asking = false;
      if (d.classList.contains('hidden')) return;
      if (fresh) notSound();
      later();
    });
  }
  function notSound() { if (kindOf(val('exp-format')) === 'sound' && silence()) setModel('exp-format', 'mp4'); }
  function span(cls, text) { const e = document.createElement('span'); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function txt(node, parts) {
    node.textContent = '';
    parts.forEach(function (p) {
      if (p == null || p === '') return;
      if (Array.isArray(p)) { const b = document.createElement('b'); b.textContent = p[0]; node.appendChild(b); }
      else if (typeof p === 'string') node.appendChild(document.createTextNode(p));
      else node.appendChild(p);
    });
  }
  function nw(parts) { const e = span('xa-nw'); txt(e, [].concat(parts)); return e; }
  function nwb(s) { const e = document.createElement('b'); e.className = 'xa-nw'; e.textContent = s; return e; }
  function star() {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'm12 3.2 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z');
    s.appendChild(p);
    return s;
  }
  function card() { return document.querySelector('#export-dialog .xa-card'); }
  function grp(k) { return $('xa-g-' + k); }
  function rowBtn(k) { const g = grp(k); return g && g.querySelector('.xa-row'); }
  function rowV(k) { const b = rowBtn(k); return b && b.querySelector('.v'); }
  function listEl(k) { const g = grp(k); return g && g.querySelector('.xa-list'); }
  function setModel(id, v) {
    const e = $(id);
    if (!e) return;
    ui.list = null;
    e.value = v;
    e.dispatchEvent(new Event('change', { bubbles: true }));
    settle();
    sync();
  }
  let asked = { size: null, fps: null }, inSize = false;
  function putBox(e, n) { const s = String(n); if (e.value !== s) e.value = s; }
  function settleSize(whole) {
    const f = facts(), w = $('exp-cw'), h = $('exp-ch'), a = asked.size;
    if (!w || !h || !f.custom || !ROWS[f.kind].size || f.kind === 'picture') return;
    const still = !!a && w.value === a.sw && h.value === a.sh;
    const aw = still ? a.w : f.outW, ah = still ? a.h : f.outH, kind = f.kind === 'gif' && !whole ? 'frames' : f.kind;
    let d = dimsFor(f, kind, 1, aw, ah);
    const back = dimsFor(f, kind, 1, clampDim(d[0], f.P.width), clampDim(d[1], f.P.height));
    if (back[0] !== d[0] || back[1] !== d[1]) d = [aw, ah];
    putBox(w, d[0]); putBox(h, d[1]);
    asked.size = { w: aw, h: ah, sw: w.value, sh: h.value };
  }
  function settleFps() {
    const f = facts(), e = $('exp-fps-num'), a = asked.fps;
    if (!e || f.fpsSel !== 'custom' || !ROWS[f.kind].fps) return;
    const n = a && e.value === a.s ? a.n : f.fps;
    putBox(e, fpsTxt(f.kind === 'gif' ? Math.min(GIF_FPS, n) : n));
    asked.fps = { n: n, s: e.value };
  }
  function settle() {
    if (!FM.scene || !FM.scene.project || !$('exp-format')) return;
    settleSize(true); settleFps();
  }
  function focusBox(id) {
    const e = $(id);
    if (!e || !e.getClientRects().length) return;
    try { e.focus({ preventScroll: true }); } catch (x) { e.focus(); }
    try { e.select(); } catch (x) {}
    try { e.scrollIntoView({ block: 'nearest' }); } catch (x) {}
  }
  function pickKind(k) {
    const fmt = k === 'sound' ? (ui.sound === 'm4a' ? 'audiom4a' : 'audio') : FMT[k];
    if (!fmt) return;
    ui.why = k === 'sound' && !!silence();
    if (ui.why) { sync(); return; }
    setModel('exp-format', fmt);
  }
  function toggleAlpha() {
    const t = $('exp-transparent');
    if (!t || t.disabled) return;
    t.checked = !t.checked;
    t.dispatchEvent(new Event('change', { bubbles: true }));
    sync();
  }
  function pickExactSize() {
    if (val('exp-res') !== 'custom') setModel('exp-res', 'custom');
    else { ui.list = null; sync(); }
    focusBox('exp-cw');
  }
  function pickExactFps() {
    if (val('exp-fps') !== 'custom') setModel('exp-fps', 'custom');
    else { ui.list = null; sync(); }
    focusBox('exp-fps-num');
  }
  function pickStep(id, st) { if (st.keep) { ui.list = null; sync(); } else setModel(id, st.value); }
  function sizeItems(f) {
    if (!$('exp-res')) return [];
    const out = sizeSteps(f).map(function (st) {
      return {
        value: st.value,
        title: st.own ? (st.less ? 'Biggest a GIF allows' : 'Same as project') : st.label,
        hint: st.w + '×' + st.h,
        rec: st.own,
        on: st.on,
        right: st.about,
        pick: function () { pickStep('exp-res', st); }
      };
    });
    if (f.kind !== 'picture') {
      out.push({ value: 'custom', title: 'Exact size…', hint: '', on: f.custom,
        right: f.custom ? dims(f).join('×') : '', pick: pickExactSize });
    }
    return out;
  }
  function fpsItems(f) {
    if (!$('exp-fps')) return [];
    const out = fpsSteps(f).map(function (st) {
      return {
        value: st.value,
        title: st.own ? (st.less ? 'The most a GIF plays' : 'Same as project') : fpsTxt(st.n) + ' fps',
        hint: st.own ? fpsTxt(st.n) + ' fps' : '',
        rec: st.own,
        on: st.on,
        right: st.about,
        pick: function () { pickStep('exp-fps', st); }
      };
    });
    out.push({ value: 'custom', title: 'Exact fps…', hint: '', on: f.fpsSel === 'custom',
      right: f.fpsSel === 'custom' ? fpsTxt(rateOf(f)) + ' fps' : '', pick: pickExactFps });
    return out;
  }
  function qualityItems(f) {
    const out = [], sel = $('exp-quality');
    if (!sel) return out;
    [].forEach.call(sel.options, function (o) {
      out.push({ value: o.value, title: QNAME[o.value] || o.textContent, hint: '', rec: o.value === '0.18',
        on: val('exp-quality') === o.value,
        right: 'about ' + mb(mp4Bytes(f, f.scale, f.outW, f.outH, f.fps, parseFloat(o.value) || 0.1, f.len)),
        pick: function () { setModel('exp-quality', o.value); } });
    });
    return out;
  }
  function soundItems(f) {
    return [
      { value: 'audio', title: 'WAV', hint: '', rec: true, on: f.fmt === 'audio', right: 'about ' + mb(soundBytes(false, f.len)),
        pick: function () { ui.sound = 'wav'; setModel('exp-format', 'audio'); } },
      { value: 'audiom4a', title: 'M4A', hint: '', on: f.fmt === 'audiom4a',
        right: 'about ' + mb(soundBytes(true, f.len)), pick: function () { ui.sound = 'm4a'; setModel('exp-format', 'audiom4a'); } }
    ];
  }
  function partItems(f) {
    const out = [], sel = $('exp-range');
    if (!sel) return out;
    [].forEach.call(sel.options, function (o) {
      const v = o.value;
      let dis = !!o.disabled, hint = '';
      if (v === 'loop' && !hasMarks()) { dis = true; hint = NO_MARKS; }
      if (v === 'clip') { dis = !picked(); if (dis) hint = 'Nothing selected'; }
      out.push({ value: v, title: PART[v] || o.textContent, hint: hint, rec: v === 'whole', dis: dis, on: f.range === v,
        right: dis ? '' : clock(spanLen(v)), pick: function () { setModel('exp-range', v); } });
    });
    return out;
  }
  const ITEMS = { size: sizeItems, fps: fpsItems, quality: qualityItems, sound: soundItems, part: partItems };
  function optNode(it, k) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'xa-opt' + (it.on ? ' on' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', it.on ? 'true' : 'false');
    b.dataset.value = it.value;
    if (it.dis) b.disabled = true;
    const t = span('t'), t1 = span('t1'), t2 = span('t2');
    t1.appendChild(span('nm', it.title));
    if (it.right) t1.appendChild(span('n', it.right));
    t.appendChild(t1);
    if (it.rec) { const r = span('xa-rec'); r.appendChild(star()); r.appendChild(document.createTextNode('Recommended')); t2.appendChild(r); }
    if (it.hint) t2.appendChild(span('h', it.hint));
    if (t2.childNodes.length) t.appendChild(t2);
    b.appendChild(span('xa-rad'));
    b.appendChild(t);
    b.addEventListener('click', function () {
      if (b.disabled) return;
      const had = document.activeElement === b;
      it.pick();
      const a = document.activeElement, r = rowBtn(k);
      if (had && r && (!a || a === document.body || !a.isConnected)) {
        try { r.focus({ preventScroll: true }); } catch (x) { r.focus(); }
      }
    });
    return b;
  }
  function fillList(k, f) {
    const L = listEl(k);
    if (!L) return;
    L.textContent = '';
    ITEMS[k](f).forEach(function (it) { L.appendChild(optNode(it, k)); });
  }
  function sizeWords(f) {
    const d = dims(f), wh = d[0] + '×' + d[1];
    if (f.kind === 'gif') {
      const raw = dimsFor(f, 'frames', f.scale, f.outW, f.outH);
      if (raw[0] !== d[0] || raw[1] !== d[1]) return ['Biggest a GIF allows', wh];
    }
    if (f.custom && f.kind !== 'picture') return ['Exact size', wh];
    if (f.scale === 1) return ['Same as project', wh];
    const o = [].find.call(($('exp-res') || { options: [] }).options, function (x) { return x.value === f.res; });
    const p = o && /^(\d+p)\b/.exec(o.textContent || '');
    return [p ? p[1] : 'Smaller', wh];
  }
  function fpsWords(f) {
    const n = rateOf(f), tail = n < f.fps ? 'the most a GIF plays' : f.fpsSel === 'project' ? 'same as project' : f.fpsSel === 'custom' ? 'exact' : '';
    return [fpsTxt(n) + ' fps', tail];
  }
  function summary(f) {
    const d = dims(f), wh = d[0] + '×' + d[1], m4a = f.fmt === 'audiom4a';
    $('xa-big').textContent = NAME[f.kind] + ' · ' + (f.kind === 'picture' ? 'at ' + clock(FM.time || 0) : clock(f.len));
    const small = $('xa-small');
    if (f.kind === 'video') txt(small, [nwb(wh), ' · ', nw(fpsTxt(f.fps) + ' fps'), ' · ', nw(['about ', [mb(mp4Bytes(f, f.scale, f.outW, f.outH, f.fps, f.q, f.len))]])]);
    else if (f.kind === 'gif') txt(small, [nwb(wh), ' · ', nw(fpsTxt(rateOf(f)) + ' fps'), ' · loops']);
    else if (f.kind === 'picture') txt(small, [nwb(wh), ' · PNG']);
    else if (f.kind === 'sound') txt(small, [nwb(m4a ? 'M4A' : 'WAV'), ' · ', nw(m4a ? 'AAC 160 kb/s' : '48 kHz stereo'), ' · ', nw(['about ', [mb(soundBytes(m4a, f.len))]])]);
    else txt(small, [nwb(wh), ' · ', nw(fpsTxt(f.fps) + ' fps'), ' · ', framesOver(f) ? nw(frameCount(f) + ' frames, over the ' + framesMax() + '-frame limit') : nw(frameCount(f) + ' PNGs in a ZIP')]);
    const L = soloLayer();
    $('xa-only').classList.toggle('hidden', !L);
    $('xa-only-t').textContent = L ? 'Only the “' + (L.name || L.type || 'Layer') + '” layer' : '';
    const q = f.kind === 'video' || f.kind === 'sound' || ui.why ? silence() : '';
    $('xa-mute').classList.toggle('hidden', !q);
    $('xa-mute-t').textContent = q;
    $('xa-thumb').classList.toggle('snd', f.kind === 'sound');
  }
  function note(f) {
    const n = $('xa-note');
    const t = f.kind === 'frames' && framesOver(f) ? 'A ZIP of PNGs holds at most ' + framesMax() + ' frames, and this is ' + frameCount(f) + '. Shorten the Part or lower the Smoothness to export it.' : '';
    n.textContent = t;
    n.classList.toggle('hidden', !t);
  }
  function rows(f) {
    const show = ROWS[f.kind];
    ['size', 'fps', 'quality', 'alpha', 'sound', 'part'].forEach(function (k) { const g = grp(k); if (g) g.classList.toggle('hidden', !show[k]); });
    if (ui.list && !show[ui.list]) ui.list = null;
    const sz = sizeWords(f);
    txt(rowV('size'), [[sz[0]], ' · ', nw(sz[1])]);
    const fw = fpsWords(f);
    txt(rowV('fps'), [nwb(fw[0]), fw[1] ? ' · ' : '', fw[1] ? nw(fw[1]) : '']);
    const qv = val('exp-quality');
    txt(rowV('quality'), [[QNAME[qv] || 'Custom'], ' · ', nw('about ' + mb(mp4Bytes(f, f.scale, f.outW, f.outH, f.fps, f.q, f.len)))]);
    const t = $('exp-transparent'), alphaOn = !!(t && t.checked);
    const ar = $('xa-alpha-row');
    if (ar) { ar.setAttribute('aria-checked', alphaOn ? 'true' : 'false'); txt(ar.querySelector('.v'), [[alphaOn ? 'On' : 'Off']]); }
    const m4a = f.fmt === 'audiom4a';
    txt(rowV('sound'), [[m4a ? 'M4A' : 'WAV'], ' · ', nw('about ' + mb(soundBytes(m4a, f.len)))]);
    if (f.range === 'loop' && !hasMarks()) txt(rowV('part'), [['Between your marks'], ' · ', nw('not set, so the whole video · ' + clock(f.len))]);
    else if (f.range === 'clip' && !picked()) txt(rowV('part'), [['Selected clip'], ' · ', nw('none, so the whole video · ' + clock(f.len))]);
    else if (f.range === 'clip' && !(f.len > 0)) txt(rowV('part'), [['Selected clip'], ' · ', nw('outside the video')]);
    else txt(rowV('part'), [[PART[f.range] || 'Whole video'], ' · ', nw(clock(f.len))]);
    const cf = $('exp-custom-field'), cfps = $('exp-custom-fps');
    if (cf) cf.classList.toggle('hidden', !(f.custom && show.size && f.kind !== 'picture'));
    if (cfps) cfps.classList.toggle('hidden', !(f.fpsSel === 'custom' && show.fps));
    LISTS.forEach(function (k) {
      const b = rowBtn(k), L = listEl(k), open = ui.list === k;
      if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!L) return;
      L.classList.toggle('hidden', !open);
      if (open) fillList(k, f); else L.textContent = '';
    });
  }
  function more(f) {
    const btn = $('xa-more'), body = $('xa-morebody');
    btn.setAttribute('aria-expanded', ui.more ? 'true' : 'false');
    body.classList.toggle('hidden', !ui.more);
    const show = ROWS[f.kind];
    const sizeOk = !!show.size && f.kind !== 'picture', fpsOk = !!show.fps;
    const alphaOk = f.fmt === 'gif' || f.fmt === 'frames';
    const t = $('exp-transparent'), alphaOn = !!(t && t.checked && alphaOk);
    $('xa-m-alpha').classList.toggle('hidden', f.kind === 'sound' || !!show.alpha);
    const sw = $('xa-alpha-sw');
    sw.disabled = !alphaOk;
    sw.setAttribute('aria-checked', alphaOn ? 'true' : 'false');
    $('xa-m-alpha-s').textContent = alphaOk ? '' : 'Only for GIF and Frames';
    $('xa-m-size').classList.toggle('hidden', !sizeOk);
    $('xa-m-fps').classList.toggle('hidden', !fpsOk);
    const sb = $('xa-m-size-b'), fb = $('xa-m-fps-b');
    sb.textContent = f.custom && sizeOk ? dims(f).join(' × ') : 'Set…';
    sb.classList.toggle('on', f.custom && sizeOk);
    fb.textContent = f.fpsSel === 'custom' && fpsOk ? fpsTxt(rateOf(f)) + ' fps' : 'Set…';
    fb.classList.toggle('on', f.fpsSel === 'custom' && fpsOk);
    const n = (soloLayer() ? 1 : 0) + (f.custom && sizeOk ? 1 : 0) + (f.fpsSel === 'custom' && fpsOk ? 1 : 0);
    const on1 = $('xa-on1');
    on1.textContent = n ? n + ' on' : '';
    on1.classList.toggle('hidden', !n);
    tech(f);
  }
  function fileBase(fallback) { return FM.storage._safeFileName(FM.scene.project.name, fallback); }
  function tech(f) {
    const m4a = f.fmt === 'audiom4a';
    let what, file;
    if (f.kind === 'video') { what = 'H.264 video and AAC sound at 160 kb/s 48 kHz, a key frame every 2 s, an even width and height, at most 80 Mb/s'; file = fileBase('freemotion-export') + '.mp4'; }
    else if (f.kind === 'gif') { what = '256 colours a frame, at most 640 px on the longest side and 50 fps, plays on a loop'; file = fileBase('freemotion-export') + '.gif'; }
    else if (f.kind === 'picture') {
      const t = FM.frameExportTime ? FM.frameExportTime(FM.time || 0) : (FM.time || 0);
      what = 'a PNG of the frame under the playhead'; file = fileBase('frame') + '-' + (+t || 0).toFixed(2) + 's.png';
    }
    else if (f.kind === 'sound') { what = m4a ? 'AAC at 160 kb/s 48 kHz in an .m4a. If this browser cannot make AAC you get the WAV' : '16-bit WAV, 48 kHz stereo'; file = fileBase('project') + (m4a ? '.m4a' : '.wav'); }
    else { what = 'one PNG for every frame, in a ZIP, at most 900 frames'; file = fileBase('freemotion-export') + '_frames.zip'; }
    txt($('xa-tech'), [['Technical details'], ': ' + what + ', file named “' + file + '”.']);
  }
  function goLabel(f) {
    const go = $('exp-go');
    if (!go) return;
    const m4a = f.fmt === 'audiom4a';
    let k = 'Export video', s = '';
    if (f.kind === 'video') s = 'about ' + mb(mp4Bytes(f, f.scale, f.outW, f.outH, f.fps, f.q, f.len));
    else if (f.kind === 'gif') k = 'Export GIF';
    else if (f.kind === 'picture') k = 'Save picture';
    else if (f.kind === 'sound') { k = 'Export sound'; s = 'about ' + mb(soundBytes(m4a, f.len)); }
    else k = 'Export frames';
    go.disabled = framesOver(f) || (f.kind === 'sound' && !!silence());
    const sheet = go.closest('#export-dialog'); if (sheet) sheet.classList.toggle('xa-no', go.disabled && !!(FM.newLook && FM.newLook.on && FM.newLook.on()));
    go.textContent = '';
    go.appendChild(span('xa-go-k', k));
    if (s) go.appendChild(span('xa-go-s', ' · ' + s));
  }

  function sync() {
    const c = card();
    if (!c || !FM.scene || !FM.scene.project || !$('exp-format')) return;
    const f = facts();
    if (f.fmt === 'audiom4a') ui.sound = 'm4a'; else if (f.fmt === 'audio') ui.sound = 'wav';
    const none = silence();
    c.querySelectorAll('.xa-kind').forEach(function (b) {
      const on = b.dataset.kind === f.kind;
      if (b.dataset.kind === 'sound') {
        if (none) { b.setAttribute('aria-disabled', 'true'); b.title = none; } else { b.removeAttribute('aria-disabled'); b.removeAttribute('title'); }
      }
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    summary(f); note(f); rows(f); more(f); goLabel(f);
    askSound();
  }
  let queued = false, queuedPick = false;
  function later(pick) {
    queuedPick = queuedPick || pick === true;
    if (queued) return;
    queued = true;
    Promise.resolve().then(function () { const s = queuedPick; queued = queuedPick = false; if (s) settle(); sync(); });
  }
  function drawThumb() { paint($('xa-pic'), 300, 444); }
  function paint(c, bw, bh, at) {
    const src = $('preview'), P = FM.scene && FM.scene.project;
    if (!c || !P || !(P.width > 0) || !(P.height > 0) || !(bw > 0) || !(bh > 0)) return;
    const k = Math.min(bw / P.width, bh / P.height);
    c.width = Math.max(1, Math.round(P.width * k));
    c.height = Math.max(1, Math.round(P.height * k));
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    if (FM.renderScene) {
      const isoWas = FM.isolate;
      const held = (FM.scene.layers || []).filter(function (l) { return l && l._cropEditing; });
      const pvWas = FM._fxPreview, cmpWas = FM._fxCompare;
      FM.isolate = null;
      FM._fxPreview = null; FM._fxCompare = null;
      held.forEach(function (l) { l._cropEditing = false; });
      try {
        const t = at != null ? at : FM._endInstantTime ? FM._endInstantTime(FM.scene, FM.time || 0) : (FM.time || 0);
        FM.renderScene(g, FM.scene, t);
        return;
      } catch (e) {
        try { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); } catch (x) {}
      } finally {
        FM.isolate = isoWas;
        FM._fxPreview = pvWas; FM._fxCompare = cmpWas;
        held.forEach(function (l) { l._cropEditing = true; });
      }
    }
    try { if (src && src.width > 0 && src.height > 0 && !src.__fmCrop) g.drawImage(src, 0, 0, c.width, c.height); } catch (e) {}
  }

  function opened() {
    ui.list = null; ui.more = false;
    asked = { size: null, fps: null };
    ui.why = false;
    seen = []; fresh = true;
    notSound();
    drawThumb();
    sync();
    const c = card();
    if (c) c.scrollTop = 0;
    if (FM._px1 && FM._px1.opening) FM._px1.opening();
  }
  function closed() {
    ui.list = null; ui.more = false; ui.why = false;
    LISTS.forEach(function (k) { const L = listEl(k); if (L) { L.textContent = ''; L.classList.add('hidden'); } });
    const body = $('xa-morebody'); if (body) body.classList.add('hidden');
  }

  let wired = false;
  function wire() {
    const c = card();
    if (!c || wired) return;
    wired = true;
    c.querySelectorAll('.xa-kind').forEach(function (b) { b.addEventListener('click', function () { pickKind(b.dataset.kind); }); });
    c.querySelectorAll('.xa-row[data-list]').forEach(function (b) {
      b.addEventListener('click', function () { ui.list = ui.list === b.dataset.list ? null : b.dataset.list; sync(); });
    });
    $('xa-alpha-row').addEventListener('click', toggleAlpha);
    $('xa-alpha-sw').addEventListener('click', toggleAlpha);
    $('xa-more').addEventListener('click', function () { ui.more = !ui.more; sync(); });
    $('xa-m-size-b').addEventListener('click', pickExactSize);
    $('xa-m-fps-b').addEventListener('click', pickExactFps);
    ['exp-format', 'exp-res', 'exp-fps', 'exp-quality', 'exp-range', 'exp-transparent'].forEach(function (id) { const e = $(id); if (e) e.addEventListener('change', function () { later(true); }); });
    ['exp-cw', 'exp-ch', 'exp-fps-num'].forEach(function (id) { const e = $(id); if (e) e.addEventListener('input', function () { later(); }); });
    [['exp-cw', 'exp-ch'], ['exp-ch', 'exp-cw']].forEach(function (ids) {
      const e = $(ids[0]), other = $(ids[1]);
      if (!e || !other) return;
      e.addEventListener('focus', function () { inSize = true; });
      e.addEventListener('change', function () { settleSize(!inSize); });
      e.addEventListener('blur', function (ev) { inSize = ev.relatedTarget === other; settleSize(!inSize); });
      e.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') settleSize(true); });
    });
    const rate = $('exp-fps-num');
    if (rate) {
      rate.addEventListener('change', settleFps);
      rate.addEventListener('blur', settleFps);
      rate.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') settleFps(); });
    }
    const dlg = $('export-dialog');
    ['pointerdown', 'keydown', 'click'].forEach(function (t) { dlg.addEventListener(t, function () { fresh = false; }, true); });
    let downOut = false;
    dlg.addEventListener('pointerdown', function (e) {
      const a = document.activeElement;
      const listOpen = !!(FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen());
      const typing = !!(a && a.tagName === 'INPUT' && dlg.contains(a) && a.getClientRects().length > 0);
      downOut = e.target === dlg && !listOpen && !typing;
    });
    dlg.addEventListener('pointerup', function (e) { if (e.target !== dlg) downOut = false; });
    dlg.addEventListener('click', function (e) {
      const go = e.target === dlg && downOut;
      downOut = false;
      if (go) { const x = $('exp-cancel'); if (x) x.click(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  FM.exportCard = { sync: sync, opened: opened, closed: closed, paint: paint,
    sizes: function () { return sizeSteps(facts()); }, rates: function () { return fpsSteps(facts()); } };
  FM.exportCard.items = function (k) { return ITEMS[k] ? ITEMS[k](facts()) : []; };
  FM.exportCard.star = star;
  FM.exportCard.reselect = function () { const d = $('export-dialog'); if (d && !d.classList.contains('hidden')) FM.exportCard.sync(); };
  FM.exportCard.silence = silence;
})();
(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const $ = function (id) { return document.getElementById(id); };
  const NS = 'http://www.w3.org/2000/svg';
  function guest() { return !!(FM._px1 && FM._px1.guest && FM._px1.guest()); }
  function fullLook() { return guest() || !!(FM._fullLook && FM._fullLook()); }
  function shown(el) { return !!el && !el.classList.contains('hidden'); }
  function marked(el) { return !!el && el.hasAttribute('data-n-full'); }
  function tag(el, name, on) { if (el) { el.toggleAttribute('data-' + name, on); el.classList.toggle(name, on); } }
  function mark(el) { const on = fullLook(); tag(el, 'n-full', on); return on; }
  function card() { return document.querySelector('#export-dialog .xa-card'); }
  function kindNow() { const k = document.querySelector('#export-dialog .xa-kind.on'); return (k && k.dataset.kind) || 'video'; }
  function made(tag, cls) { const e = document.createElement(tag); e.className = cls; e.hidden = true; return e; }
  const DESK = window.matchMedia ? window.matchMedia('(min-width: 701px)') : null;
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function framesWords(run) { const m = /^(\d+) PNGs in a ZIP$/.exec(run || ''); return m ? m[1] + ' frames as PNGs in one ZIP' : (run || ''); }
  function resultLine() {
    const c = card(), x = $('exp-cancel');
    if (!c || !x || x.parentNode !== c) return;
    let res = c.querySelector(':scope > .xa-res');
    if (!res) {
      const ttl = made('div', 'xa-ttl');
      ttl.textContent = 'Export';
      ttl.setAttribute('aria-hidden', 'true');
      res = made('div', 'xa-res');
      c.insertBefore(res, x.nextSibling);
      c.insertBefore(ttl, res);
    }
    const big = $('xa-big'), small = $('xa-small'), k = kindNow();
    const at = big ? big.textContent.split(' · ').slice(1).join(' · ') : '';
    const runs = small ? Array.prototype.map.call(small.children, function (e) { return e.textContent; }) : [];
    const last = runs.length ? runs[runs.length - 1] : '';
    let parts;
    if (k === 'gif') parts = [[at], runs[0], runs[1]];
    else if (k === 'picture') parts = [[runs[0]], 'PNG', at];
    else if (k === 'sound') parts = ['Sound only', runs[0], [at]];
    else if (k === 'frames') parts = [[at], framesWords(last)];
    else parts = [[at], last];
    res.textContent = '';
    const line = document.createElement('span');
    parts.filter(function (p) { return Array.isArray(p) ? !!p[0] : !!p; }).forEach(function (p, i) {
      if (i) line.appendChild(document.createTextNode(' · '));
      if (Array.isArray(p)) { const b = document.createElement('b'); b.textContent = p[0]; line.appendChild(b); }
      else line.appendChild(document.createTextNode(p));
    });
    res.appendChild(line);
    headTall();
  }
  function headTall() { const c = card(), res = c && c.querySelector(':scope > .xa-res'); if (res && res.offsetHeight) c.style.setProperty('--xa-rh', res.offsetHeight + 'px'); }
  function gifLetters() {
    const svg = document.querySelector('#export-dialog .xa-kind[data-kind="gif"] > svg');
    if (!svg || svg.querySelector('.xa-gif-stroke')) return;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', 'xa-gif-word xa-gif-stroke');
    p.setAttribute('d', 'M10 9.3H8a1.8 1.8 0 0 0-1.8 1.8v1.8A1.8 1.8 0 0 0 8 14.7h.3a1.7 1.7 0 0 0 1.7-1.7v-.9H8.4M12.6 9.3v5.4M15.3 14.7V9.3h3.1M15.3 12h2.5');
    p.setAttribute('fill', 'none');
    p.setAttribute('display', 'none');
    svg.appendChild(p);
  }
  const MAKES = [/^\d+×\d+$/, /^\d+(?:\.\d+)? fps$/];
  const SAID = ['Nothing selected', 'No marks set'];
  function hints() {
    document.querySelectorAll('#export-dialog .xa-list .xa-opt .t2 > .h').forEach(function (h) {
      const was = (h.textContent || '').trim();
      if (SAID.indexOf(was) >= 0) return;
      const keep = was.split(' · ').map(function (r) { return r.trim(); }).filter(function (r) { return MAKES.some(function (rx) { return rx.test(r); }); });
      if (keep.length) h.textContent = keep.join(' · ');
      else h.remove();
    });
  }
  const ALPHA_OFF = 'Only for GIF and Frames';
  function moreWords() {
    const s = $('xa-m-alpha-s'), sw = $('xa-alpha-sw');
    if (s && sw && sw.disabled && s.textContent !== ALPHA_OFF) s.textContent = ALPHA_OFF;
  }
  const NO_MARKS = /^not set, so the whole video · /, NO_CLIP = /^none, so the whole video · /;
  const TILE = { 'Between your marks': 'Your marks' };
  function partTile() {
    const v = document.querySelector('#xa-g-part > .xa-row .v');
    const b = v && v.querySelector(':scope > b');
    if (!b) return;
    const s = v.querySelector(':scope > span.xa-nw');
    let name = b.textContent, len = s ? s.textContent : '';
    if (name === 'Selected clip' && NO_CLIP.test(len)) { name = 'Nothing selected'; len = len.replace(NO_CLIP, ''); }
    else if (name === 'Between your marks' && NO_MARKS.test(len)) { name = 'No marks set'; len = len.replace(NO_MARKS, ''); }
    else if (TILE[name]) name = TILE[name];
    v.textContent = '';
    const nb = document.createElement('b');
    nb.textContent = name;
    v.appendChild(nb);
    if (!len) return;
    const sep = document.createElement('span');
    sep.className = 'xa-sep';
    sep.textContent = ' · ';
    v.appendChild(sep);
    const ns = document.createElement('span');
    ns.className = 'xa-nw';
    ns.textContent = len;
    v.appendChild(ns);
  }
  function placeholder(on) {
    const b = $('exp-fps-num');
    if (!b) return;
    if (on) { if (!b.hasAttribute('placeholder') || b.dataset.xaPh) { b.setAttribute('placeholder', kindNow() === 'gif' ? '1 to 50' : '1 to 120'); b.dataset.xaPh = '1'; } }
    else if (b.dataset.xaPh) { b.removeAttribute('placeholder'); delete b.dataset.xaPh; }
  }
  const FELL = [[', as this browser cannot encode M4A', 'Saved as WAV: this browser can’t make M4A'], [', as the M4A encode failed', 'Saved as WAV: the M4A could not be made']];
  const WHOLE = 32;
  function wholeFacts(t) {
    return t.split(' · ').map(function (f) { return f.length <= WHOLE ? f.replace(/ /g, ' ') : f; }).join(' · ');
  }
  function readyWords() {
    const meta = $('xr-meta');
    if (!meta || !meta.parentNode) return;
    let t = meta.textContent || '', saved = '';
    FELL.forEach(function (f) { if (t.indexOf(f[0]) >= 0) { t = t.replace(f[0], ''); saved = f[1]; } });
    t = t.replace(/\s+[—–]\s+/g, ': ');
    t = wholeFacts(t);
    if (t !== meta.textContent) {
      meta.textContent = t;
      if (fullLook() && FM.drawSignIn) FM.drawSignIn(meta, '✓', 'check', 'fm-ic-sign xr-tick');
    }
    let res = meta.parentNode.querySelector(':scope > .xr-res');
    if (!res) { res = made('div', 'xr-res'); meta.parentNode.insertBefore(res, meta.nextSibling); }
    res.textContent = saved;
  }
  const SEG = { fps: 1, quality: 1 };
  function rate(n) { return String(Math.round(n * 100) / 100); }
  function options(id) { const s = $(id); return s ? Array.prototype.slice.call(s.options) : []; }
  function valueOf(id) { const s = $(id); return s ? s.value : ''; }
  function write(id, v) {
    const e = $(id);
    if (!e || e.value === v) return;
    e.value = v;
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function focusSoon(id) {
    Promise.resolve().then(function () {
      const e = $(id);
      if (!e || !e.getClientRects().length) return;
      try { e.focus({ preventScroll: true }); } catch (x) { e.focus(); }
      try { e.select(); } catch (x) {}
    });
  }
  function choices(k) {
    const P = FM.scene && FM.scene.project, kind = kindNow(), out = [];
    if (!P) return out;
    if (k === 'size') {
      const cur = valueOf('exp-res');
      FM.exportCard.sizes().forEach(function (s) {
        out.push({ t: s.own ? s.w + '×' + s.h : s.label, on: s.on, rec: s.own, about: s.about, go: function () { if (!s.keep) write('exp-res', s.value); } });
      });
      if (kind !== 'picture') out.push({ t: 'Exact size…', on: cur === 'custom', go: function () { write('exp-res', 'custom'); focusSoon('exp-cw'); } });
    } else if (k === 'fps') {
      const cur = valueOf('exp-fps'), steps = FM.exportCard.rates();
      const proj = steps.filter(function (s) { return s.own; })[0], rungs = steps.filter(function (s) { return !s.own; });
      const own = proj && rungs.filter(function (s) { return Math.abs(s.n - proj.n) < 0.005; })[0];
      if (proj && !own) rungs.push(proj);
      rungs.sort(function (a, b) { return a.n - b.n; });
      rungs.forEach(function (s) {
        const mine = s === proj || s === own;
        out.push({ t: rate(s.n), on: s.on || (mine && proj.on), rec: mine, about: s.about, go: function () { if (!s.keep) write('exp-fps', mine ? 'project' : s.value); } });
      });
      out.push({ t: 'Exact…', on: cur === 'custom', go: function () { write('exp-fps', 'custom'); focusSoon('exp-fps-num'); } });
    } else if (k === 'quality') {
      own(k, out, 'exp-quality');
    } else if (k === 'sound') own(k, out, 'exp-format');
    else if (k === 'part') own(k, out, 'exp-range');
    return out;
  }
  const CHIP = { 'No marks set': 'no marks set', 'Nothing selected': 'nothing is selected' };
  function own(k, out, id) {
    FM.exportCard.items(k).forEach(function (o) {
      out.push({ t: o.title, on: o.on, rec: o.rec, about: k === 'part' ? '' : o.right, dis: o.dis, why: !o.dis ? '' : o.title + ': ' + (CHIP[o.hint] || o.hint), go: function () { write(id, o.value); } });
    });
  }
  function dress(b, it) {
    if (it.rec) { b.insertBefore(FM.exportCard.star(), b.firstChild); b.setAttribute('aria-label', it.t + ', recommended'); }
    const say = [it.rec ? 'Recommended' : '', it.about || ''].filter(Boolean).join(', ');
    if (say) b.title = say.charAt(0).toUpperCase() + say.slice(1);
  }
  function reasons(g, box, its) {
    let w = g.querySelector(':scope > .xa-why');
    if (!w) { w = made('div', 'xa-why'); g.insertBefore(w, box.nextSibling); }
    w.textContent = '';
    its.forEach(function (it) { if (it.why) { const s = document.createElement('span'); s.textContent = it.why; w.appendChild(s); } });
  }
  function inline() {
    ['size', 'fps', 'quality', 'sound', 'part'].forEach(function (k) {
      const g = $('xa-g-' + k), row = g && g.querySelector(':scope > .xa-row');
      if (!row) return;
      let box = g.querySelector(':scope > .xa-inl');
      if (!box) {
        box = made('div', 'xa-inl ' + (SEG[k] ? 'xa-seg' : 'xa-chips'));
        box.setAttribute('role', 'radiogroup');
        const name = row.querySelector('.k');
        box.setAttribute('aria-label', name ? name.textContent : k);
        g.insertBefore(box, row.nextSibling);
      }
      const a = document.activeElement, at = (a && a.parentNode === box) ? Array.prototype.indexOf.call(box.children, a) : -1;
      box.textContent = '';
      const its = choices(k);
      its.forEach(function (it) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'xa-ch' + (it.on ? ' on' : '');
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', it.on ? 'true' : 'false');
        b.textContent = it.t;
        if (it.dis) b.disabled = true;
        dress(b, it);
        b.addEventListener('click', function () { if (!b.disabled) it.go(); });
        box.appendChild(b);
      });
      reasons(g, box, its);
      if (at >= 0 && box.children[at]) { try { box.children[at].focus({ preventScroll: true }); } catch (x) {} }
    });
  }
  function rowsTab() {
    const inert = fullLook() && marked($('export-dialog')) && !!(DESK && DESK.matches);
    document.querySelectorAll('#export-dialog .xa-row[data-list]').forEach(function (b) {
      if (inert) { if (!b.hasAttribute('tabindex')) { b.setAttribute('tabindex', '-1'); b.dataset.xaTab = '1'; } }
      else if (b.dataset.xaTab) { b.removeAttribute('tabindex'); delete b.dataset.xaTab; }
    });
  }
  function onCard() {
    const dlg = $('export-dialog');
    if (!shown(dlg) || !marked(dlg) || !fullLook() || guest()) return;
    resultLine();
    gifLetters();
    inline();
    hints();
    moreWords();
    partTile();
    placeholder(true);
    rowsTab();
  }
  const EASE = 'cubic-bezier(.22, .8, .3, 1)';
  function moveMs() { return DESK && DESK.matches ? 240 : 280; }
  function picBox() { return FM.fxB4r.picBox(); }
  function refit() {
    rideStop();
    const vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
    try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
    if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
    try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
  }
  let rides = [], rideBox = null;
  function rideStop() { const a = rides; rides = []; rideBox = null; a.forEach(function (x) { try { x.cancel(); } catch (e) {} }); }
  FM._rideBox = function () { return rides.length ? rideBox : null; };
  function rideOver() { rideBox = null; try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {} }
  function ride(r0) {
    rideStop();
    const cw = $('canvas-wrap'), pv = $('preview');
    if (!cw || !pv) return null;
    const r1 = picBox(), P = pv.getBoundingClientRect();
    if (!r0 || !r1 || !pv.animate || document.hidden || calm()) return r1;
    const s = r0.width / r1.width, vs = (FM.viewport && FM.viewport.scale) || 1;
    const tx = (r0.left + s * (P.left - r1.left) - P.left) / vs, ty = (r0.top + s * (P.top - r1.top) - P.top) / vs;
    if (Math.abs(s - 1) < 0.002 && Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) return r1;
    const px = pv.offsetLeft, py = pv.offsetTop, ms = moveMs();
    Array.prototype.forEach.call(cw.children, function (ch) {
      if (!ch.animate || getComputedStyle(ch).transform !== 'none') return;
      const o = (px - ch.offsetLeft) + 'px ' + (py - ch.offsetTop) + 'px';
      const a = ch.animate([{ transformOrigin: o, transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')' }, { transformOrigin: o, transform: 'none' }], { duration: ms, easing: EASE });
      a.id = 'xs-ride';
      rides.push(a);
      a.finished.then(function () { const had = rides.length; rides = rides.filter(function (y) { return y !== a; }); if (had && !rides.length) rideOver(); }, function () {});
    });
    if (rides.length) { rideBox = P; try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {} }
    return r1;
  }
  let falling = 0, letGo = false, fell = false, openBox = null;
  function closing(dlg) { return shown(dlg) && marked(dlg) && fullLook() && !calm(); }
  function fall() {
    const dlg = $('export-dialog'), x = $('exp-cancel');
    if (!dlg || !x || falling) return;
    const r0 = picBox();
    tag(dlg, 'n-fall', true);
    refit();
    ride(r0);
    falling = setTimeout(function () {
      falling = 0;
      if (shown(dlg)) { fell = true; letGo = true; try { x.click(); } finally { letGo = false; } }
      tag(dlg, 'n-fall', false);
    }, moveMs());
  }
  let lastClose = 0, lastProj = null, lastKind = '';
  FM.exportCard.retry = function () { if (FM.scene && FM.scene.project === lastProj && lastKind !== 'sound') lastClose = Date.now(); };
  function prog() {
    const ov = $('export-overlay'), c = ov && ov.querySelector('.export-card'), bar = $('export-bar'), st = $('export-status-visual');
    if (!c || !bar || !st) return null;
    let pic = c.querySelector(':scope > .xp-pic');
    if (!pic) {
      pic = made('div', 'xp-pic');
      pic.setAttribute('aria-hidden', 'true');
      pic.appendChild(document.createElement('canvas'));
      c.insertBefore(pic, c.firstChild);
      const pct = made('div', 'xp-pct'), stat = made('div', 'xp-stat'), esc = made('span', 'xp-esc');
      pct.setAttribute('aria-hidden', 'true');
      stat.setAttribute('aria-hidden', 'true');
      esc.setAttribute('aria-hidden', 'true');
      esc.textContent = 'Esc';
      const title = c.querySelector(':scope > .export-title'), track = c.querySelector(':scope > .progress');
      c.insertBefore(pct, title ? title.nextSibling : null);
      c.insertBefore(stat, track ? track.nextSibling : null);
      c.appendChild(esc);
    }
    return { pic: pic, pct: c.querySelector(':scope > .xp-pct'), stat: c.querySelector(':scope > .xp-stat'), bar: bar, st: st };
  }
  function progOn() { const ov = $('export-overlay'); return marked(ov) && fullLook(); }
  function percent() {
    const p = progOn() && prog();
    if (!p) return;
    const v = parseInt(p.bar.getAttribute('aria-valuenow'), 10);
    const n = String(isFinite(v) ? Math.max(0, Math.min(100, v)) : 0);
    let pc = p.pct.querySelector(':scope > .xp-pc');
    if (!pc || p.pct.firstChild === pc) { p.pct.textContent = ''; p.pct.appendChild(document.createTextNode('')); pc = document.createElement('span'); pc.className = 'xp-pc'; pc.textContent = '%'; p.pct.appendChild(pc); }
    if (p.pct.firstChild.nodeValue !== n) p.pct.firstChild.nodeValue = n;
  }
  function stage() {
    const p = progOn() && prog();
    if (!p) return;
    p.stat.textContent = (p.st.textContent || '').replace(/\s*\d+\s*%\s*$/, '').trim();
    p.stat.classList.toggle('xp-warn', p.st.classList.contains('export-status-warn'));
    const cnt = p.stat.textContent === 'Ready' && p.stat.parentNode.querySelector(':scope > .xp-cnt');
    if (cnt) cnt.classList.add('xp-none');
  }
  function picture() {
    const p = progOn() && prog();
    if (!p) return;
    const src = $('xa-pic'), cv = p.pic.firstChild;
    const fresh = !!(src && src.width > 2 && src.height > 2 && lastKind !== 'sound' && FM.scene && FM.scene.project === lastProj && Date.now() - lastClose < 30000);
    p.pic.classList.toggle('on', fresh);
    if (!fresh || !cv) return;
    cv.width = src.width; cv.height = src.height;
    const g = cv.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, cv.width, cv.height);
    try { g.drawImage(src, 0, 0); } catch (e) { p.pic.classList.remove('on'); }
  }
  function mss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function counts() {
    const p = progOn() && prog();
    if (!p) return;
    const c = p.stat.parentNode;
    let row = c.querySelector(':scope > .xp-cnt');
    if (!row) {
      row = made('div', 'xp-cnt');
      row.setAttribute('aria-hidden', 'true');
      row.appendChild(document.createElement('span'));
      row.appendChild(document.createElement('span'));
      c.insertBefore(row, p.stat);
    }
    let n = null;
    try { n = FM.exporter && FM.exporter.progress ? FM.exporter.progress() : null; } catch (e) { n = null; }
    const fr = n && n.frames > 0 ? 'Frame ' + n.frame + ' of ' + n.frames : '';
    const tm = n && n.length > 0 ? mss(n.time) + ' of ' + mss(n.length) : '';
    if (row.children[0].textContent !== fr) row.children[0].textContent = fr;
    if (row.children[1].textContent !== tm) row.children[1].textContent = tm;
    row.classList.toggle('xp-none', !fr && !tm);
  }
  function sayPieces() {
    const n = $('export-note');
    if (!n || n.firstElementChild || !/\S/.test(n.textContent) || !progOn()) return;
    const text = n.textContent;
    n.textContent = '';
    text.split('\n').forEach(function (l, i) {
      if (i) n.appendChild(document.createTextNode('\n'));
      if (!l) return;
      const line = document.createElement('span'), at = l.indexOf(': ');
      line.className = 'xp-say';
      if (at > 0) {
        const head = document.createElement('span'), why = document.createElement('span');
        head.className = 'xp-say-head'; why.className = 'xp-say-why';
        head.textContent = l.slice(0, at + 1); why.textContent = l.slice(at + 2);
        line.appendChild(head); line.appendChild(document.createTextNode(' ')); line.appendChild(why);
      } else line.textContent = l;
      n.appendChild(line);
    });
  }

  function init() {
    if (!window.MutationObserver) return;
    const small = $('xa-small'), dlg = $('export-dialog'), ov = $('export-overlay'), rd = $('export-ready'), bar = $('export-bar'), st = $('export-status-visual');
    if (dlg) {
      let was = shown(dlg);
      new MutationObserver(function () {
        const now = shown(dlg);
        if (now && !was) {
          const r0 = picBox();
          if (mark(dlg)) { refit(); openBox = ride(r0) || picBox(); onCard(); }
          else placeholder(false);
        } else if (was && !now) {
          if (falling) { clearTimeout(falling); falling = 0; }
          tag(dlg, 'n-fall', false);
          const after = fell; fell = false;
          if (marked(dlg)) {
            lastClose = Date.now(); lastProj = FM.scene && FM.scene.project; lastKind = kindNow();
            if (!after && !shown(ov) && openBox) { const r0 = openBox; requestAnimationFrame(function () { if (!shown(dlg)) { refit(); ride(r0); } }); }
          }
          openBox = null;
          tag(dlg, 'n-full', false);
        }
        was = now;
      }).observe(dlg, { attributes: true, attributeFilter: ['class'] });
    }
    if (small) new MutationObserver(onCard).observe(small, { childList: true, subtree: true, characterData: true });
    if (ov) {
      let up = shown(ov);
      new MutationObserver(function () {
        const now = shown(ov);
        if (now && !up && mark(ov)) { picture(); percent(); stage(); }
        if (!now && up && marked(ov)) requestAnimationFrame(refit);
        up = now;
      }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    }
    if (rd) {
      let up = shown(rd);
      new MutationObserver(function () { const now = shown(rd); if (now && !up && mark(rd)) readyWords(); up = now; }).observe(rd, { attributes: true, attributeFilter: ['class'] });
    }
    if (bar) new MutationObserver(percent).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
    if (bar) new MutationObserver(counts).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
    if (ov) new MutationObserver(function () { if (shown(ov)) counts(); }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    if (st) new MutationObserver(stage).observe(st, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    const note = $('export-note');
    if (note) new MutationObserver(sayPieces).observe(note, { childList: true, subtree: true, characterData: true });
    new MutationObserver(function () { if (shown(dlg)) mark(dlg); rowsTab(); if (!fullLook()) placeholder(false); onCard(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
    if (DESK) { const again = function () { rowsTab(); }; if (DESK.addEventListener) DESK.addEventListener('change', again); else if (DESK.addListener) DESK.addListener(again); }
    window.addEventListener('resize', function () { if (shown(dlg) && marked(dlg)) headTall(); });
    window.addEventListener('resize', function () { if (openBox) requestAnimationFrame(function () { if (openBox && shown(dlg)) openBox = picBox(); }); });
    document.addEventListener('click', function (e) {
      if (letGo) return;
      const t = e.target;
      if (!t || !t.closest || !t.closest('#exp-cancel') || !closing($('export-dialog'))) return;
      e.preventDefault();
      e.stopPropagation();
      fall();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const o = $('export-overlay');
      if (shown($('export-ready')) && (shown(o) || shown($('export-dialog')))) { if (fullLook()) { e.preventDefault(); e.stopPropagation(); } return; }
      if (shown(o)) {
        const x = $('export-cancel');
        if (progOn() && x) { e.preventDefault(); e.stopPropagation(); x.click(); }
        return;
      }
      const d = $('export-dialog');
      if (!closing(d)) return;
      if (FM.contextMenu && FM.contextMenu.isOpen && FM.contextMenu.isOpen()) return;
      if (document.querySelector('.np-scrim:not(.np-closing)')) return;
      e.preventDefault();
      fall();
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
(function () {
  'use strict';
  const FM = window.FM = window.FM || {};
  const $ = function (id) { return document.getElementById(id); };
  const NS = 'http://www.w3.org/2000/svg';
  const DESK = window.matchMedia ? window.matchMedia('(min-width: 701px)') : null;
  const EASE = 'cubic-bezier(.22, .8, .3, 1)', MOVE = 240, FADE = 200;
  const VARS = ['--px1-rw', '--px1-fx', '--px1-fy', '--px1-fw', '--px1-fh', '--px1-ux', '--px1-uy', '--px1-uw', '--px1-uh', '--px1-fr', '--px1-fb', '--px1-gw', '--px1-aw', '--px1-lift'];
  let host = null;
  function fullLook() { return host ? host.on() : !!(FM._fullLook && FM._fullLook()); }
  function goKey() { return host ? host.go() : $('exp-go'); }
  function sizeBox() { return host ? host.size() : parts.size; }
  function desk() { return !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches); }
  function shown(el) { return !!el && !el.classList.contains('hidden'); }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function full(el, on) { if (el) { el.toggleAttribute('data-n-full', on); el.classList.toggle('n-full', on); } }
  function kindNow() { const k = document.querySelector('#export-dialog .xa-kind.on'); return (k && k.dataset.kind) || 'video'; }
  function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }

  let state = '';
  let opener = null;
  let parts = null;
  let geo = null;
  let moves = [], fell = false, outT = 0, painted = { w: 0, h: 0 }, repaintT = 0, raf = 0, runU = 0, fresh = false;
  let kept = false;
  function build() {
    const dlg = $('export-dialog'), c = dlg && dlg.querySelector('.xa-card');
    if (!c) return null;
    if (parts && parts.head.parentNode === dlg) return parts;
    const ground = el('div', 'px1-ground'); ground.hidden = true; ground.setAttribute('aria-hidden', 'true');
    const head = el('div', 'px1-head'); head.hidden = true;
    const back = el('button', 'px1-back');
    back.type = 'button'; back.id = 'px1-back';
    back.setAttribute('aria-label', 'Back to the editor');
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    const chev = document.createElementNS(NS, 'path'); chev.setAttribute('d', 'M14.5 6 8.5 12l6 6');
    svg.appendChild(chev);
    const bw = el('span'); bw.textContent = 'Back';
    back.appendChild(svg); back.appendChild(bw);
    const sep = el('span', 'px1-sep'); sep.setAttribute('aria-hidden', 'true');
    const ttl = el('span', 'px1-ttl'); ttl.textContent = 'Export'; ttl.setAttribute('aria-hidden', 'true');
    const name = el('span', 'px1-name');
    head.appendChild(back); head.appendChild(sep); head.appendChild(ttl); head.appendChild(name);
    const left = el('div', 'px1-left'); left.hidden = true;
    const frame = el('div', 'px1-frame');
    const cv = el('canvas'); cv.width = 2; cv.height = 2; cv.setAttribute('aria-hidden', 'true');
    frame.appendChild(cv); frame.appendChild(el('div', 'px1-veil')); frame.appendChild(el('div', 'px1-fill'));
    const row = el('div', 'px1-row'), res = el('div', 'px1-res');
    row.appendChild(res);
    left.appendChild(frame); left.appendChild(row);
    dlg.insertBefore(ground, c); dlg.insertBefore(head, c); dlg.insertBefore(left, c);
    const foot = c.querySelector(':scope > .xa-foot'), go = $('exp-go');
    const size = el('div', 'px1-size'); size.hidden = true;
    if (foot) foot.insertBefore(size, go && go.parentNode === foot ? go : null);
    back.addEventListener('click', function () {
      if (state !== 'set' || back.getAttribute('aria-disabled') === 'true') return;
      const x = $('exp-cancel');
      if (x) x.click();
    });
    parts = { ground: ground, head: head, back: back, name: name, left: left, frame: frame, cv: cv, row: row, res: res, size: size };
    return parts;
  }
  function framesWords(run) { const m = /^(\d+) PNGs in a ZIP$/.exec(run || ''); return m ? m[1] + ' frames as PNGs in one ZIP' : (run || ''); }
  function runs() { const s = $('xa-small'); return s ? Array.prototype.map.call(s.children, function (e) { return e.textContent; }) : []; }
  function line() {
    if (!parts) return;
    const big = $('xa-big'), r = runs(), k = kindNow();
    const at = big ? big.textContent.split(' · ').slice(1).join(' · ') : '';
    const wh = function (s) { return (s || '').replace(/×/g, ' × '); };
    let ps;
    if (host) ps = host.facts();
    else if (k === 'picture') ps = [[wh(r[0])], 'PNG', at];
    else if (k === 'sound') ps = ['Sound only', r[0], [at]];
    else if (k === 'frames') ps = [[at], wh(r[0]), r[1], framesWords(r[r.length - 1])];
    else ps = [[at], wh(r[0]), r[1]];
    ps = ps.filter(function (p) { return Array.isArray(p) ? !!p[0] : !!p; });
    const one = el('span', 'px1-r1'), dot = el('span', 'px1-dot'), two = el('span', 'px1-r2');
    ps.forEach(function (p, i) {
      const into = i ? two : one;
      if (i > 1) into.appendChild(document.createTextNode(' · '));
      if (Array.isArray(p)) { const b = el('b'); b.textContent = p[0]; into.appendChild(b); }
      else into.appendChild(document.createTextNode(p));
    });
    dot.textContent = ' · ';
    parts.res.textContent = '';
    parts.res.appendChild(one);
    if (ps.length > 1) { parts.res.appendChild(dot); parts.res.appendChild(two); }
  }
  function size() {
    if (!parts || host) return;
    const r = runs(), k = kindNow(), s = parts.size;
    const m = (k === 'video' || k === 'sound') ? /^about\s+(.+)$/.exec(r[r.length - 1] || '') : null;
    s.textContent = '';
    s.classList.toggle('px1-none', !m);
    if (!m) return;
    s.appendChild(document.createTextNode('About '));
    const b = el('b'); b.textContent = m[1]; s.appendChild(b);
  }
  function words() {
    if (!parts) return;
    const P = FM.scene && FM.scene.project;
    parts.name.textContent = (P && P.name) || '';
    line(); size();
  }
  const LIFT = 28;
  function fit(mw, mh, ar) { mw = Math.max(0, mw); mh = Math.max(0, mh); let w = mw, h = w / ar; if (h > mh) { h = mh; w = h * ar; } return { w: w, h: h }; }
  function hanging() {
    const c = document.querySelector((state === 'run' ? '#export-overlay' : '#export-ready') + ' .export-card');
    return c && c.getClientRects().length ? c.offsetHeight : 0;
  }
  function px(n) { return (Math.round(n * 100) / 100) + 'px'; }
  function insets() {
    const cs = getComputedStyle(document.body), at = function (k) { return parseFloat(cs.getPropertyValue('--px1-i' + k)) || 0; };
    return { l: at('l'), r: at('r'), t: at('t'), b: at('b') };
  }
  function place() {
    const b = document.body, P = FM.scene && FM.scene.project;
    if (!state || !P || !parts) return;
    const W = document.documentElement.clientWidth || window.innerWidth, H = document.documentElement.clientHeight || window.innerHeight;
    const ar = (P.width > 0 && P.height > 0) ? P.width / P.height : 16 / 9;
    const col = W <= 959 && H > W, I = insets(), room = W - I.l - I.r, s = b.style;
    b.toggleAttribute('data-n-px1-col', col);
    const busy = state === 'run' || state === 'ready';
    let U = 0;
    if (state === 'run') { U = Math.max(100, hanging()); runU = Math.max(runU, U); }
    else if (state === 'ready') U = Math.max(100, runU, hanging());
    let g;
    if (col) {
      const cw = Math.min(560, W), cx = (W - cw) / 2, f = fit(200, 180, ar);
      const fy = I.t + 64 + 20;
      s.setProperty('--px1-fw', px(f.w)); s.setProperty('--px1-fh', px(f.h));
      g = { mode: 'col', W: W, H: H, rw: cw, m: 20, lift: 0, fx: cx + 32, fy: fy, fw: f.w, fh: f.h, ux: cx + 32, uy: fy + Math.max(f.h, parts.row.offsetHeight) + 20, uw: cw - 64, uh: U };
    } else {
      const rw = W >= 1100 ? 520 : Math.min(460, room * 0.46);
      const cw = room - rw, bodyH = H - I.t - I.b - 64;
      let f = fit(cw - 96, bodyH - 152, ar);
      const m = Math.max(0, (bodyH - (f.h + 20 + 44)) / 2), top = I.t + 64 + m;
      const lift = busy ? LIFT : 0;
      if (U > 100) {
        const left = H - I.b - 16 - U - 20 - (top - lift);
        if (f.h > left) f = fit(cw - 96, left, ar);
      }
      const uw = Math.min(520, cw - 48);
      g = { mode: 'two', W: W, H: H, rw: rw + I.r, m: m, lift: lift, fx: I.l + (cw - f.w) / 2, fy: top, fw: f.w, fh: f.h, ux: I.l + (cw - uw) / 2, uy: top - lift + f.h + 20, uw: uw, uh: U };
    }
    geo = g;
    s.setProperty('--px1-rw', px(g.rw)); s.setProperty('--px1-fx', px(g.fx)); s.setProperty('--px1-fy', px(g.fy));
    s.setProperty('--px1-fw', px(g.fw)); s.setProperty('--px1-fh', px(g.fh)); s.setProperty('--px1-ux', px(g.ux));
    s.setProperty('--px1-uy', px(g.uy)); s.setProperty('--px1-uw', px(g.uw)); s.setProperty('--px1-uh', px(g.uh));
    s.setProperty('--px1-lift', px(g.lift));
    const go = goKey();
    if (go && go.getClientRects().length) {
      const r = go.getBoundingClientRect();
      g.fr = W - r.right; g.fb = H - r.bottom; g.gw = r.width;
      s.setProperty('--px1-fr', px(g.fr)); s.setProperty('--px1-fb', px(g.fb)); s.setProperty('--px1-gw', px(g.gw));
      const sz = sizeBox(), z = sz && sz.getClientRects().length ? sz.getBoundingClientRect() : null;
      if (z) { g.aw = r.right - z.left; s.setProperty('--px1-aw', px(g.aw)); }
    }
  }
  function paintFrame() {
    const P = FM.scene && FM.scene.project;
    if (!parts || !geo || !P || !FM.exportCard || !FM.exportCard.paint) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.max(1, Math.min(P.width, Math.round(geo.fw * d))), bh = Math.max(1, Math.min(P.height, Math.round(geo.fh * d)));
    FM.exportCard.paint(parts.cv, bw, bh, host ? host.at() : null);
    painted = { w: bw, h: bh };
  }
  function resized() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      if (!state) return;
      place();
      clearTimeout(repaintT);
      repaintT = setTimeout(function () {
        const d = Math.min(2, window.devicePixelRatio || 1);
        if (state === 'set' && geo && geo.fw * d > painted.w * 1.1) paintFrame();
        if (state === 'run' || state === 'ready') place();
      }, MOVE + 20);
    });
  }
  function stopMoves() { const a = moves; moves = []; a.forEach(function (x) { try { x.cancel(); } catch (e) {} }); }
  function editorBox() { return FM.fxB4r.picBox(); }
  function stageCut(r) {
    const st = $('stage'), s = st && st.getBoundingClientRect();
    if (!s || !(r.width > 0 && r.height > 0)) return '';
    const cut = [(s.top - r.top) / r.height, (r.left + r.width - s.right) / r.width, (r.top + r.height - s.bottom) / r.height, (s.left - r.left) / r.width].map(function (v) { return Math.max(0, Math.min(1, v)) * 100; });
    return cut.some(function (v) { return v > 0.1; }) ? 'inset(' + cut.map(function (v) { return v.toFixed(3) + '%'; }).join(' ') + ')' : '';
  }
  function flip(r0, r1) {
    return 'translate(' + (r0.left - r1.left) + 'px, ' + (r0.top - r1.top) + 'px) scale(' + (r0.width / r1.width) + ', ' + (r0.height / r1.height) + ')';
  }
  function move(out) {
    stopMoves();
    const dlg = $('export-dialog');
    if (!dlg || !parts || !dlg.animate || calm() || document.hidden) return false;
    const r0 = editorBox(), r1 = parts.frame.getBoundingClientRect();
    const o = { duration: FADE, easing: out ? 'ease-in' : 'ease-out' };
    if (out) o.fill = 'forwards';
    moves.push(dlg.animate(out ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], o));
    if (r0 && r1.width > 0 && r1.height > 0) {
      const at = { transformOrigin: '0 0', transform: flip(r0, r1) }, home = { transformOrigin: '0 0', transform: 'none' }, cut = stageCut(r0);
      if (cut) { at.clipPath = cut; home.clipPath = 'inset(-60px)'; }
      const m = { duration: MOVE, easing: EASE };
      if (out) m.fill = 'forwards';
      moves.push(parts.frame.animate(out ? [home, at] : [at, home], m));
    }
    return true;
  }
  function to(s) {
    const dlg = $('export-dialog');
    clearTimeout(outT); outT = 0;
    state = s;
    if (s === 'set') runU = 0;
    document.body.setAttribute('data-n-px1', s);
    if (dlg && (s === 'run' || s === 'ready') && !dlg.hasAttribute('data-n-full')) full(dlg, true);
    if (parts) {
      if (s === 'set') parts.back.removeAttribute('aria-disabled');
      else parts.back.setAttribute('aria-disabled', 'true');
    }
    if (s === 'run') percent();
    place();
  }
  function blank() { kept = false; if (parts) { parts.cv.width = 2; parts.cv.height = 2; } painted = { w: 0, h: 0 }; }
  function end(keep) {
    if (!state) return;
    state = '';
    clearTimeout(outT); outT = 0; clearTimeout(repaintT); repaintT = 0;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    stopMoves();
    fell = false; fresh = false; runU = 0;
    const b = document.body, dlg = $('export-dialog');
    b.removeAttribute('data-n-px1'); b.removeAttribute('data-n-px1-col');
    VARS.forEach(function (k) { b.style.removeProperty(k); });
    if (dlg && !shown(dlg)) full(dlg, false);
    if (parts) { parts.back.removeAttribute('aria-disabled'); parts.frame.style.removeProperty('--px1-pct'); }
    if (keep && !host) kept = true; else blank();
    geo = null;
    const h = host, was = shown(dlg), closing = was && dlg.hasAttribute('data-n-fall');
    host = null;
    if (h) {
      b.removeAttribute('data-n-px1-sm');
      if (was) { dlg.classList.add('hidden'); if (FM.modalFocus) FM.modalFocus(dlg, null); }
      const rd = $('export-ready');
      [dlg, $('export-overlay'), shown(rd) ? null : rd].forEach(function (n) { full(n, false); });
      h.box.remove();
    }
    const a = document.activeElement, lost = !a || a === document.body || !a.getClientRects().length;
    if (lost && shown(dlg)) { try { dlg.focus({ preventScroll: true }); } catch (e) {} }
    else if (lost && opener && opener.isConnected && opener.getClientRects().length && !opener.closest('[inert]')) {
      try { opener.focus({ preventScroll: true }); } catch (e) {}
    } else if (lost && FM._exportHome) FM._exportHome();
    opener = null;
    if (h && h.gone) h.gone(was && !closing);
  }
  function leave() {
    if (!state) return;
    if (fell || state !== 'set' || calm() || document.hidden) { end(); return; }
    state = 'out';
    document.body.setAttribute('data-n-px1', 'out');
    const dlg = $('export-dialog'); full(dlg, true);
    if (!move(true)) { end(); return; }
    outT = setTimeout(end, MOVE);
    fresh = true;
    requestAnimationFrame(function () { fresh = false; });
  }
  function again() {
    const dlg = $('export-dialog');
    if (!dlg) { end(); return; }
    const ask = $('fm-ask'), asking = shown(ask) && !ask.hidden, had = document.activeElement;
    to('set');
    dlg.classList.remove('hidden');
    if (FM.exportCard && !host) FM.exportCard.sync();
    if (FM.modalFocus) FM.modalFocus(dlg, (opener && opener.isConnected) ? opener : ($('btn-export') || undefined));
    const go = goKey(), back = asking ? (had && had.isConnected && ask.contains(had) ? had : null) : go;
    if (back && !back.disabled && back.getClientRects().length) { try { back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function surfaces() {
    if (!state || state === 'out') return;
    const dlg = $('export-dialog'), ov = $('export-overlay'), rd = $('export-ready');
    if (shown(rd) && !shown(ov) && !shown(dlg)) { if (state !== 'ready') to('ready'); else place(); return; }
    if (shown(ov)) { if (state !== 'run') to('run'); return; }
    if (shown(dlg)) { if (state !== 'set') to('set'); return; }
    if (state === 'run') { again(); return; }
    leave();
  }
  function percent() {
    if (state !== 'run' || !parts) return;
    const bar = $('export-bar'), v = bar ? parseInt(bar.getAttribute('aria-valuenow'), 10) : 0;
    parts.frame.style.setProperty('--px1-pct', String(isFinite(v) ? Math.max(0, Math.min(100, v)) : 0));
  }
  function opening(still) {
    const dlg = $('export-dialog');
    if (!dlg || !shown(dlg) || !desk() || !fullLook()) { if (state) end(); return; }
    if (FM._expPop) { FM._expPop(); FM._expPop = null; }
    if (state === 'run' || state === 'ready') return;
    if (!build()) return;
    kept = false;
    const back = state === 'out' && fresh;
    const first = !state || (state === 'out' && !back);
    if (state === 'out') { stopMoves(); fell = false; }
    if (first) {
      const a = document.activeElement;
      opener = (a && a !== document.body && !dlg.contains(a)) ? a : null;
    }
    full(dlg, true);
    to('set');
    words();
    paintFrame();
    if (first) {
      const body = host ? host.box : dlg.querySelector('.xa-card .xa-body'), a = document.activeElement;
      if (!still) { if (body) body.scrollTop = 0; move(false); }
      else if (body && a && body.contains(a) && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
    }
  }
  function simple(h, still) {
    const dlg = $('export-dialog');
    if (!dlg || state || !h || !h.box || !desk() || shown(dlg) || shown($('export-overlay')) || !build()) return false;
    host = h;
    if (!fullLook()) { host = null; return false; }
    document.body.setAttribute('data-n-px1-sm', '');
    dlg.appendChild(h.box);
    dlg.classList.remove('hidden');
    const from = h.opener ? h.opener() : null;
    if (FM.modalFocus) FM.modalFocus(dlg, from || undefined);
    opening(!!still);
    if (state === 'set') opener = from || opener;
    return state === 'set';
  }
  function changed(pic) { if (!host || state !== 'set') return; words(); place(); if (pic) paintFrame(); }
  let friendT = 0;
  function friend() {
    if (friendT || state !== 'set') return;
    friendT = setTimeout(function () { friendT = 0; if (state !== 'set') return; if (host && host.sync) host.sync(); words(); place(); paintFrame(); }, 500);
  }
  function crossed() {
    const dlg = $('export-dialog'), ov = $('export-overlay'), rd = $('export-ready');
    if (!desk()) { if (state) end(state === 'run' || state === 'ready'); return; }
    if (state) { resized(); return; }
    if (!fullLook()) return;
    if (shown(dlg)) { if (!dlg.hasAttribute('data-n-fall')) opening(true); return; }
    const up = shown(ov) ? 'run' : shown(rd) && !rd.querySelector('.xr-preview.hidden') ? 'ready' : '';
    if (!up || !build() || !(kept || borrow())) return;
    kept = false;
    to(up);
    words();
  }
  function borrow() {
    const from = document.querySelector('#export-overlay .xp-pic.on > canvas'), g = from && from.width > 2 ? parts.cv.getContext('2d') : null;
    if (!g) return false;
    parts.cv.width = from.width; parts.cv.height = from.height;
    g.drawImage(from, 0, 0);
    painted = { w: from.width, h: from.height };
    return true;
  }

  function init() {
    if (!window.MutationObserver) return;
    const dlg = $('export-dialog'), ov = $('export-overlay'), rd = $('export-ready'), bar = $('export-bar'), small = $('xa-small'), note = $('export-note');
    const watch = new MutationObserver(function (recs) {
      if (!state) {
        if (shown(ov) && !shown(rd)) crossed();
        else if (kept && !shown(ov) && !shown(rd)) blank();
        return;
      }
      if (state === 'set' && dlg && dlg.hasAttribute('data-n-fall') && recs.some(function (r) { return r.attributeName === 'data-n-fall'; })) fell = move(true);
      surfaces();
    });
    [dlg, ov, rd].forEach(function (n) { if (n) watch.observe(n, { attributes: true, attributeFilter: ['class', 'data-n-fall'] }); });
    if (small) new MutationObserver(function () { if (state) { line(); size(); } }).observe(small, { childList: true, subtree: true, characterData: true });
    if (bar) new MutationObserver(percent).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
    if (note) new MutationObserver(function () { if (state === 'run') place(); }).observe(note, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    const said = rd && rd.querySelector('.export-card');
    if (said) new MutationObserver(function () { if (state === 'ready') place(); }).observe(said, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    new MutationObserver(function () { if (state && !fullLook()) end(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
    window.addEventListener('resize', crossed, true);
    if (DESK) { if (DESK.addEventListener) DESK.addEventListener('change', crossed); else if (DESK.addListener) DESK.addListener(crossed); }
    document.addEventListener('keydown', function (e) {
      if (state !== 'ready' || e.defaultPrevented || (e.key !== 'Escape' && e.code !== 'Escape') || !shown(rd)) return;
      e.preventDefault();
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  FM._px1 = { opening: function () { opening(); }, simple: simple, changed: changed, friend: friend, guest: function () { return !!host && state !== 'out' && host.on(); } };
  function box(n) {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  FM._px1State = function () {
    const dlg = $('export-dialog'), c = dlg && dlg.querySelector('.xa-card');
    return {
      state: state, mode: geo ? geo.mode : '', geo: geo ? Object.assign({}, geo) : null, calm: calm(),
      head: box(parts && parts.head), back: box(parts && parts.back), backDisabled: !!(parts && parts.back.getAttribute('aria-disabled') === 'true'),
      frame: box(parts && parts.frame), row: box(parts && parts.row), res: box(parts && parts.res), column: box(c), body: box(c && c.querySelector('.xa-body')),
      foot: box(c && c.querySelector(':scope > .xa-foot')), go: box(goKey()), size: box(parts && sizeBox()), simple: !!host,
      progress: box(document.querySelector('#export-overlay .export-card')), cancel: box($('export-cancel')),
      ready: box(document.querySelector('#export-ready .export-card')), save: box($('xr-save')), discard: box($('xr-discard')),
      result: parts ? parts.res.textContent : '', sizeText: parts ? parts.size.textContent : '', name: parts ? parts.name.textContent : '',
      play: !!(dlg && dlg.querySelector('.px1-play')),
      opener: opener ? (opener.id || opener.tagName) : ''
    };
  };
})();
