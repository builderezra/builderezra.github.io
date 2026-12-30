window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function lookOn() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()); }
  function lineIcon(paths, cls) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(a => s.setAttribute(a[0], a[1]));
    if (cls) s.setAttribute('class', cls);
    [].concat(paths).forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }

  const RECENTS_KEY = 'fm.afx.recents', FAV_KEY = 'fm.afx.fav', RECENTS_CAP = 8, PAGE_SIZE = 8;
  function readList(key) { try { const a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a.filter(id => FM.audioFxRegistry.get(id)) : []; } catch (e) { return []; } }
  function writeList(key, arr) { try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {} }
  function pushRecent(id) { const a = readStored(RECENTS_KEY).filter(x => x !== id); a.unshift(id); writeList(RECENTS_KEY, a.slice(0, RECENTS_CAP)); }
  function isFav(id) { return readList(FAV_KEY).indexOf(id) >= 0; }
  function readStored(key) { try { const a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a.filter(id => typeof id === 'string') : []; } catch (e) { return []; } }
  function toggleFav(id) { const a = readStored(FAV_KEY); const on = a.indexOf(id) < 0; writeList(FAV_KEY, on ? a.concat([id]) : a.filter(x => x !== id)); return on; }
  function emStar(star, on) {
    if (!(FM._fullLook && FM._fullLook() && FM.drawnIcon)) return;
    const d = FM.drawnIcon(on ? 'star' : 'starOff');
    if (!d) return;
    star.textContent = '';
    star.appendChild(d);
    star.setAttribute('data-em', on ? 'star' : 'starOff');
  }
  function starFor(id, onStarChange) {
    const star = el('span', 'fxb-star' + (isFav(id) ? ' on' : '')); star.textContent = '★';
    star.title = 'Favourite';
    emStar(star, isFav(id));
    star.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = toggleFav(id);
      star.classList.toggle('on', on);
      emStar(star, on);
      if (onStarChange) onStarChange();
    });
    return star;
  }

  let root, scrollEl, searchInput, _layer, autoTimer = 0, autoPauseUntil = 0, _searchDebounce = 0;
  const GLYPHS = {
    bassTreble: '<path d="M2 16c3 0 3-8 6-8s3 8 6 8 3-8 6-8h2"/>',
    eq3: '<path d="M6 3v18M12 3v18M18 3v18"/><path d="M3 8h6M9 15h6M15 6h6"/>',
    lowpass: '<path d="M2 8h10c4 0 4 8 10 8"/>',
    highpass: '<path d="M2 16c6 0 6-8 10-8h10"/>',
    bandpass: '<path d="M2 17c5 0 5-10 10-10s5 10 10 10"/>',
    notch: '<path d="M2 7c5 0 5 10 10 10s5-10 10-10"/>',
    telephone: '<path d="M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
    reverb: '<path d="M6 12h.01"/><path d="M10 8a6 6 0 0 1 0 8"/><path d="M14 5a10 10 0 0 1 0 14"/><path d="M18 2a14 14 0 0 1 0 20"/>',
    delay: '<path d="M4 5v14M10 8v8M16 10v4M22 11v2"/>',
    pingpong: '<path d="M8 6H3v5"/><path d="M3 6a12 12 0 0 0 18 6"/><path d="M16 18h5v-5"/><path d="M21 18A12 12 0 0 0 3 12"/>',
    width: '<path d="M12 4v16"/><path d="M8 8 4 12l4 4"/><path d="m16 8 4 4-4 4"/>',
    pan: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="m12 17 5-5"/><circle cx="12" cy="17" r="1.4"/>',
    autopan: '<path d="M3 15a9 9 0 0 1 18 0"/><path d="M4 20c2.5 0 2.5-4 5-4s2.5 4 5 4 2.5-4 5-4"/>',
    gain: '<path d="M12 21V3"/><path d="m6 9 6-6 6 6"/><path d="M4 21h16"/>',
    compressor: '<path d="M3 21 12 12h9"/><path d="M3 21 21 3" stroke-dasharray="2 2.5"/>',
    limiter: '<path d="M3 7h18" stroke-dasharray="2 2.5"/><path d="M3 17c2 0 2-10 4-10s2 10 4 10 2-10 4-10 2 10 4 10h2"/>',
    tremolo: '<path d="M2 12c2.5 0 2.5-7 5-7s2.5 7 5 7 2.5-7 5-7 2.5 7 5 7"/>',
    distortion: '<path d="M2 17V7h5v10h5V7h5v10h5"/>',
    bitcrush: '<path d="M2 19h4v-4h4v-4h4V7h4V4h4"/>',
    lofi: '<path d="M3 12h2M7 8v8M11 10v4M15 6v12M19 11v2"/>',
    chorus: '<path d="M2 10c2.5 0 2.5-5 5-5s2.5 5 5 5 2.5-5 5-5 2.5 5 5 5"/><path d="M2 19c2.5 0 2.5-5 5-5s2.5 5 5 5 2.5-5 5-5 2.5 5 5 5" opacity=".55"/>',
    flanger: '<path d="M3 20V4M7 20V7M11 20v-9M15 20V7M19 20V4"/><path d="M3 12h18" stroke-dasharray="2 2.5"/>',
    phaser: '<path d="M2 8c4 0 4 8 8 8"/><path d="M8 8c4 0 4 8 8 8" opacity=".6"/><path d="M14 8c4 0 4 8 8 8" opacity=".35"/>',
    vibrato: '<path d="M2 12h3"/><path d="M5 12c1.2-4 2.8-4 4 0s2.8 4 4 0 2.8-4 4 0"/><path d="M19 12h3"/>',
    ringmod: '<path d="M2 12c1.5 0 1.5-4 3-4s1.5 4 3 4"/><path d="m10 9 4 6M14 9l-4 6"/><path d="M16 12c1.5 0 1.5-4 3-4s1.5 4 3 4"/>',
    vocalremove: '<path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M6 11a6 6 0 0 0 12 0"/><path d="M12 17v4"/><path d="m3 3 18 18"/>',
    pitch: '<path d="M2 15c2.5 0 2.5-6 5-6s2.5 6 5 6"/><path d="M18 20V4"/><path d="m14 8 4-4 4 4"/><path d="m14 16 4 4 4-4"/>',
  };
  const CAT_FALLBACK = { eq: 'bandpass', space: 'reverb', dyn: 'gain', char: 'distortion' };
  function thumb(reg, picId) {
    const t = el('div', 'fxb-thumb afxb-thumb'); t.dataset.cat = reg.category;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'afxb-glyph');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = GLYPHS[reg.type] || GLYPHS[CAT_FALLBACK[reg.category]] || GLYPHS.tremolo;
    t.appendChild(svg);
    const id = picId === false ? null : (picId || reg.type);
    if (id && FM.fxThumbs && FM.fxThumbs.mountAudio) {
      const cv = el('canvas', 'fxb-thumb-cv');
      t.appendChild(cv);
      FM.fxThumbs.mountAudio(cv, id);
    }
    return t;
  }
  FM.audioFxRoom = function (layer, need) {
    const max = (FM.audioVoices && FM.audioVoices.max) || 16;
    const have = (layer && Array.isArray(layer.audioFx)) ? layer.audioFx.length : 0;
    const n = Math.max(1, need | 0);
    if (have + n <= max) return true;
    if (FM.toast) FM.toast('A clip holds ' + max + ' audio effects. This one has ' + have + (n === 1 ? ' already' : ', and the paste needs ' + n + ' more'), 2600);
    return false;
  };
  function addEffect(id) {
    const layer = (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null;
    if (!layer) { FM.audioFxBrowser.close(); return; }
    const inst = FM.audioFxRegistry.makeInstance(id);
    if (!inst || !FM.audioFxRegistry.supportsLayer(id, layer)) {
      if (FM.toast) FM.toast('Audio effects only work on a clip with sound', 2000);
      return;
    }
    if (!FM.audioFxRoom(layer, 1)) return;
    if (!layer.audioFx) layer.audioFx = [];
    layer.audioFx.forEach(e => { e._expanded = false; });
    inst._expanded = true;
    layer.audioFx.push(inst);
    pushRecent(id);
    FM.audioFxBrowser.close();
    if (FM.reconcileAudio) FM.reconcileAudio();
    if (FM.audioFxLive && FM.audioFxLive.resume) FM.audioFxLive.resume();
    if (FM.inspector) {
      if (FM.inspector.openCategory) FM.inspector.openCategory('audiofx');
      else FM.inspector.refresh();
      requestAnimationFrame(() => {
        const open = document.querySelector('.fx-row.fx-open');
        if (open && open.scrollIntoView) open.scrollIntoView({ block: 'nearest' });
      });
    }
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Added ' + FM.audioFxRegistry.get(id).label, 1100);
  }
  const HOLD_MS = 380, HOLD_SLOP = 10, HOVER_MS = 420;
  let _press = null, _swallow = null, _pv = null, _holdWired = false, _hover = null, _mvPrev = null, _mvNow = null;
  function wakeAudio() { return wake(function (st) { return st !== 'running'; }); }
  function wakeAfterRelease() { return wake(function (st) { return st === 'suspended' || st === 'interrupted'; }); }
  function wake(when) {
    if (!lookOn()) return false;
    let ctx = null;
    try { ctx = FM.audioCtx ? FM.audioCtx() : null; } catch (e) { ctx = null; }
    if (!ctx || typeof ctx.resume !== 'function' || !when(ctx.state)) return false;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    return true;
  }
  function hearOnHold(tileEl, spec) {
    wireHold();
    tileEl.addEventListener('pointerdown', (e) => {
      if (!lookOn() || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target && e.target.closest && e.target.closest('.fxb-star, .afxb-voice-del')) return;
      endPress(); _swallow = null;
      try { if (FM.audioCtx) FM.audioCtx(); } catch (er) {}
      const p = { tile: tileEl, id: e.pointerId, x: e.clientX, y: e.clientY, held: false, timer: 0 };
      p.timer = setTimeout(() => {
        p.timer = 0;
        if (_press !== p || !tileEl.isConnected) return;
        p.held = true;
        startPreview(tileEl, spec(), 'hold');
      }, HOLD_MS);
      _press = p;
    });
    tileEl.addEventListener('contextmenu', (e) => { if (_press && _press.tile === tileEl) e.preventDefault(); });
    tileEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons || !lookOn()) return;
      const was = _mvPrev;
      if (!was || (Math.abs(e.clientX - was.x) < 1 && Math.abs(e.clientY - was.y) < 1)) return;
      if (_hover && _hover.tile !== tileEl) hoverOff(_hover.tile);
      if (!_hover) _hover = { tile: tileEl, timer: 0, on: false };
      const h = _hover;
      if (h.on) return;
      if (h.timer) clearTimeout(h.timer);
      h.timer = setTimeout(() => {
        h.timer = 0;
        if (_hover !== h || !tileEl.isConnected || _press) return;
        h.on = startPreview(tileEl, spec(), 'hover');
      }, HOVER_MS);
    });
    tileEl.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hoverOff(tileEl); });
  }
  function hoverOff(tileEl) {
    const h = _hover;
    if (!h || (tileEl && h.tile !== tileEl)) return;
    _hover = null;
    if (h.timer) clearTimeout(h.timer);
    if (_pv && _pv.tile === h.tile && _pv.by === 'hover') stopPreview();
  }
  function wireHold() {
    if (_holdWired) return;
    _holdWired = true;
    document.addEventListener('click', (e) => {
      const s = _swallow;
      if (!s || !(e.target && s.tile.contains(e.target))) return;
      _swallow = null;
      if (perfNow() < s.until) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    const inspectorTile = (e) => {
      const t = (e.target && e.target.closest) ? e.target.closest('#inspector .fx-recent') : null;
      if (!t || t._afxbHold || !t.dataset.fx || !t.querySelector(':scope > .afxb-thumb')) return;
      t._afxbHold = true;
      const id = t.dataset.fx;
      hearOnHold(t, () => effectSpec(id, (FM.scene && FM.layerById) ? (FM.layerById(FM.scene, FM.scene.selectedId) || null) : null));
    };
    document.addEventListener('pointerdown', (e) => {
      _swallow = null;
      inspectorTile(e);
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') { _mvPrev = _mvNow; _mvNow = { x: e.clientX, y: e.clientY }; inspectorTile(e); }
      const p = _press;
      if (p && !p.held && e.pointerId === p.id && (Math.abs(e.clientX - p.x) > HOLD_SLOP || Math.abs(e.clientY - p.y) > HOLD_SLOP)) endPress();
    }, true);
    const up = (e) => {
      if (!_press || e.pointerId !== _press.id) return;
      if (e.type === 'pointerup') wakeAfterRelease();
      endPress();
    };
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    window.addEventListener('blur', () => { endPress(); hoverOff(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { endPress(); hoverOff(); } });
  }
  function endPress() {
    const p = _press;
    _press = null;
    if (!p) return;
    if (p.timer) { clearTimeout(p.timer); p.timer = 0; }
    if (p.held) {
      _swallow = { tile: p.tile, until: perfNow() + 800 };
      stopPreview();
      if (_hover && _hover.tile === p.tile) hoverOff(p.tile);
    }
  }
  function startPreview(tileEl, sp, by) {
    if (_pv && _pv.tile === tileEl) { _pv.by = by || 'hold'; return true; }
    stopPreview();
    if (!sp || !sp.layer || !sp.extra || !sp.extra.length || !FM.audioFxLive || !FM.audioFxLive.audition) return false;
    tileEl.classList.add('afxb-held');
    const r = FM.audioFxLive.audition(sp.layer, { extra: sp.extra, control: '.afxb-held' });
    if (r !== true) {
      tileEl.classList.remove('afxb-held');
      const why = { reversed: 'A reversed clip’s sound is rebuilt on playback, so it cannot be auditioned here',
                    silent: 'This layer is hidden or muted. There is nothing to hear',
                    solo: 'Another layer is soloed, so this one is silent' }[r] || 'Could not start playback for this clip';
      if (FM.toast && by !== 'hover') FM.toast(why, 3000);
      return false;
    }
    const pic = tileEl.querySelector(':scope > .afxb-pic, :scope > .fxb-thumb'), bars = levelBars();
    if (pic) pic.appendChild(bars);
    _pv = { tile: tileEl, layer: sp.layer, name: sp.name, ids: sp.ids.slice(), bars: bars, pill: previewPill(sp.name), by: by || 'hold' };
    return true;
  }
  function stopPreview() {
    const p = _pv;
    _pv = null;
    if (!p) return;
    p.tile.classList.remove('afxb-held');
    if (p.bars) p.bars.remove();
    if (p.pill) p.pill.remove();
    try { if (FM.audioFxLive && FM.audioFxLive.auditioning && FM.audioFxLive.auditioning(p.layer)) FM.audioFxLive.stopAudition(); } catch (e) {}
  }
  function levelBars() { const b = el('span', 'afxb-bars'); b.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 4; i++) b.appendChild(el('i')); return b; }
  function previewPill(name) {
    const stage = document.getElementById('stage');
    if (!stage) return null;
    const p = el('div', 'afxb-pvw');
    p.setAttribute('role', 'status'); p.setAttribute('aria-live', 'polite');
    p.appendChild(levelBars());
    const t = el('span', 'afxb-pvw-t', 'Previewing ');
    t.appendChild(el('b', null, name));
    p.appendChild(t);
    stage.appendChild(p);
    return p;
  }
  function liveLayer() { return (FM.scene && _layer) ? (FM.scene.layers.find(l => l.id === _layer.id) || null) : null; }
  function effectSpec(id, layer) {
    const reg = FM.audioFxRegistry.get(id), L = layer === undefined ? liveLayer() : layer;
    if (!reg || !L || !FM.audioFxRegistry.supportsLayer(id, L)) return null;
    const inst = FM.audioFxRegistry.makeInstance(id);
    return inst ? { layer: L, name: reg.label, ids: [id], extra: [inst] } : null;
  }
  function voiceSpec(vid) {
    const v = FM.audioVoices ? FM.audioVoices.get(vid) : null, L = liveLayer();
    if (!v || !L || !v.stack.every(m => FM.audioFxRegistry.supportsLayer(m.type, L))) return null;
    const extra = FM.audioVoices.instances(vid);
    return (extra && extra.length) ? { layer: L, name: v.name, ids: extra.map(f => f.type), extra: extra } : null;
  }

  function tile(reg, onStarChange) {
    const wrap = el('button', 'fxb-tile'); wrap.title = reg.label;
    const star = starFor(reg.type, onStarChange);
    wrap.appendChild(thumb(reg));
    wrap.appendChild(el('span', 'fxb-tile-name', reg.label));
    wrap.appendChild(star);
    hearOnHold(wrap, () => effectSpec(reg.type));
    wrap._afxbFind = m => m.effect(reg);
    wrap.addEventListener('click', () => addEffect(reg.type));
    return wrap;
  }
  function voiceOrder() { return FM.audioVoices ? FM.audioVoices.mine().concat(FM.audioVoices.all()) : []; }
  const MY_VOICE_PIC = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><rect width="100" height="100" fill="#16130f"/><rect x="5" y="12" width="17" height="78" fill="#e7e2d5"/><line x1="5" y1="20.7" x2="22" y2="20.7" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="29.4" x2="22" y2="29.4" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="38.1" x2="22" y2="38.1" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="46.8" x2="22" y2="46.8" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="55.5" x2="22" y2="55.5" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="64.2" x2="22" y2="64.2" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="72.9" x2="22" y2="72.9" stroke="#16130f" stroke-width=".6"/><line x1="5" y1="81.6" x2="22" y2="81.6" stroke="#16130f" stroke-width=".6"/><rect x="5" y="18.4" width="10" height="4.6" fill="#16130f"/><rect x="5" y="27.1" width="10" height="4.6" fill="#16130f"/><rect x="5" y="44.5" width="10" height="4.6" fill="#16130f"/><rect x="5" y="53.2" width="10" height="4.6" fill="#16130f"/><rect x="5" y="61.9" width="10" height="4.6" fill="#16130f"/><polyline points="28.0,52.0 29.0,42.7 30.0,35.5 31.0,32.1 32.0,33.3 33.0,38.7 34.0,47.2 35.0,56.8 36.0,65.3 37.0,70.7 38.0,71.9 39.0,68.5 40.0,61.3 41.0,52.0 42.0,42.7 43.0,35.5 44.0,32.1 45.0,33.3 46.0,38.7 47.0,47.2 48.0,56.8 49.0,65.3 50.0,70.7 51.0,71.9 52.0,68.5 53.0,61.3 54.0,52.0 55.0,42.7 56.0,35.5 57.0,32.1 58.0,33.3 59.0,38.7 60.0,47.2 61.0,56.8 62.0,65.3 63.0,70.7 64.0,71.9 65.0,68.5 66.0,61.3 67.0,52.0 68.0,42.7 69.0,35.5 70.0,32.1 71.0,33.3 72.0,38.7 73.0,47.2 74.0,56.8 75.0,65.3 76.0,70.7 77.0,71.9 78.0,68.5 79.0,61.3 80.0,52.0 81.0,42.7 82.0,35.5 83.0,32.1 84.0,33.3 85.0,38.7 86.0,47.2 87.0,56.8 88.0,65.3 89.0,70.7 90.0,71.9 91.0,68.5 92.0,61.3 93.0,52.0 94.0,42.7 95.0,35.5" fill="none" stroke="#e7e2d5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function voicePic(v) {
    const pic = el('span', 'afxb-pic');
    pic.setAttribute('aria-hidden', 'true');
    pic.innerHTML = MY_VOICE_PIC;
    const svg = pic.firstElementChild, b = badgeOf(v);
    if (b && svg) {
      const NS = 'http://www.w3.org/2000/svg', r = document.createElementNS(NS, 'rect'), t = document.createElementNS(NS, 'text');
      [['x', '28'], ['y', '8'], ['width', String(Math.round((3.75 * b.length + 5) * 10) / 10)], ['height', '8'], ['fill', '#f6c544']].forEach(a => r.setAttribute(a[0], a[1]));
      [['x', '30.5'], ['y', '13.8'], ['font-family', 'Courier New,monospace'], ['font-weight', '700'], ['font-size', '6'], ['fill', '#16130f']].forEach(a => t.setAttribute(a[0], a[1]));
      t.textContent = b;
      svg.appendChild(r); svg.appendChild(t);
    }
    return pic;
  }
  function badgeOf(v) {
    const p = ((v && v.stack) || []).filter(m => m && m.type === 'pitch')[0];
    if (!p) return '';
    const pr = p.params || {}, st = (+pr.semitones || 0) + (+pr.cents || 0) / 100;
    if (!isFinite(st) || Math.abs(st) < 0.05) return '';
    const n = Math.round(st * 10) / 10;
    return (n > 0 ? '+' : '') + n + ' ST';
  }
  function voiceTile(v, onRemoved) {
    const wrap = el('button', 'fxb-tile afxb-voice-tile');
    wrap.title = v.desc ? v.name + ': ' + v.desc : v.name;
    wrap.dataset.voice = v.id;
    wrap.appendChild(v.mine ? voicePic(v) : thumb({ category: 'voice', type: v.stack[0] && v.stack[0].type }, v.id));
    wrap.appendChild(el('span', 'fxb-tile-name', v.name));
    if (v.mine && onRemoved) wrap.appendChild(removeX(v, wrap, onRemoved));
    hearOnHold(wrap, () => voiceSpec(v.id));
    wrap._afxbFind = m => m.voice(v);
    wrap.addEventListener('click', () => addVoice(v.id));
    return wrap;
  }
  function removeX(v, tileEl, onRemoved) {
    const x = el('span', 'afxb-voice-del', '✕');
    x.title = 'Delete this voice';
    if (FM.drawnX) FM.drawnX(x, 16);
    const nameEl = tileEl.querySelector('.fxb-tile-name');
    let armed = 0;
    const disarm = () => { armed = 0; x.classList.remove('armed'); if (nameEl) nameEl.textContent = v.name; };
    x.addEventListener('click', (e) => {
      e.stopPropagation(); e.preventDefault();
      if (!armed) {
        x.classList.add('armed');
        if (nameEl) nameEl.textContent = 'Tap ✕ to delete';
        armed = setTimeout(disarm, 4000);
        return;
      }
      clearTimeout(armed); armed = 0;
      FM.audioVoices.remove(v.id);
      if (FM.toast) FM.toast('Deleted “' + v.name + '”', 1400);
      onRemoved();
    });
    return x;
  }
  function addVoice(id, layerArg) {
    const want = layerArg || _layer;
    const layer = (FM.scene && want) ? FM.scene.layers.find(l => l.id === want.id) : null;
    if (!layer) { FM.audioFxBrowser.close(); return null; }
    const r = FM.audioVoices ? FM.audioVoices.addTo(layer, id) : { ok: false, why: 'unknown' };
    if (!r.ok) {
      const msg = r.why === 'full' ? 'A clip holds ' + FM.audioVoices.max + ' audio effects. This one has ' + r.have + ', and ' + r.name + ' needs ' + r.need + ' more'
        : r.why === 'nosound' ? 'Audio effects only work on a clip with sound' : 'That voice isn’t in this version of the app';
      if (FM.toast) FM.toast(msg, 2600);
      return null;
    }
    layer.audioFx.forEach(e => { if (e) e._expanded = false; });
    r.added[0]._expanded = true;
    FM.audioFxBrowser.close();
    if (FM.reconcileAudio) FM.reconcileAudio();
    if (FM.audioFxLive && FM.audioFxLive.resume) { try { FM.audioFxLive.resume(); } catch (e) {} }
    if (FM.inspector) {
      if (FM.inspector.openCategory) FM.inspector.openCategory('audiofx');
      else FM.inspector.refresh();
      requestAnimationFrame(() => {
        const open = document.querySelector('.fx-row.fx-open');
        if (open && open.scrollIntoView) open.scrollIntoView({ block: 'nearest' });
      });
    }
    if (FM.timeline) FM.timeline.rebuild();
    if (FM.history) FM.history.commit();
    if (FM.toast) FM.toast('Added ' + r.name + ': ' + r.added.map(f => (FM.audioFxRegistry.get(f.type) || {}).label || f.type).join(' + '), 1600);
    return r.added;
  }
  function saveRow(onSaved, drawn) {
    const wrap = el('div', 'afxb-voice-savewrap');
    const open = el('button', 'afxb-voice-save', drawn ? null : 'Save this stack as a voice');
    if (drawn) {
      const pic = el('span', 'afxb-pic afxb-save-pic');
      pic.appendChild(lineIcon(['M11 4 3.5 8l7.5 4 7.5-4z', 'M3.5 12l7.5 4 3-1.6', 'M3.5 16l7.5 4 2-1.1', 'M18.5 13.5v7M15 17h7']));
      open.appendChild(pic);
      open.appendChild(el('span', 'afxb-save-name', 'Save this stack as a voice'));
    }
    open.title = 'Keep the audio effects on this clip as a voice of your own';
    const row = el('div', 'afxb-voice-saverow hidden');
    const name = el('input', 'afxb-voice-name');
    name.type = 'text'; name.maxLength = 40; name.placeholder = 'Voice name'; name.autocomplete = 'off'; name.spellcheck = false;
    name.setAttribute('enterkeyhint', 'done');
    name.setAttribute('aria-label', 'Voice name');
    const ok = el('button', 'afxb-voice-ok', 'Save'), cancel = el('button', 'afxb-voice-cancel', 'Cancel');
    row.appendChild(name); row.appendChild(ok); row.appendChild(cancel);
    const clip = () => (FM.scene && _layer) ? FM.scene.layers.find(l => l.id === _layer.id) : null;
    const hide = () => { row.classList.add('hidden'); open.classList.remove('hidden'); };
    const nothingOn = () => { if (FM.toast) FM.toast('This clip has no audio effects on yet. Add some, then save them as a voice', 2600); };
    open.addEventListener('click', () => {
      if (!FM.audioVoices.stackOf(clip()).length) { nothingOn(); return; }
      name.value = 'My voice';
      open.classList.add('hidden'); row.classList.remove('hidden');
      name.focus(); try { name.select(); } catch (e) {} try { name.setSelectionRange(0, name.value.length); } catch (e) {}
    });
    const save = () => {
      const nm = (name.value || '').trim();
      if (!nm) { name.focus(); return; }
      const id = FM.audioVoices.save(clip(), nm);
      if (!id) { if (!FM.audioVoices.stackOf(clip()).length) nothingOn(); return; }
      hide();
      if (FM.toast) FM.toast('Saved “' + nm.slice(0, 40) + '”. It’s under Your voices', 1800);
      onSaved();
    };
    ok.addEventListener('click', save);
    cancel.addEventListener('click', hide);
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
    });
    wrap.appendChild(open); wrap.appendChild(row);
    return wrap;
  }
  function fillVoices(scroller) {
    scroller.innerHTML = '';
    const redraw = () => { if (scroller.isConnected) { fillVoices(scroller); if (scroller._afxbQuery) findIn(scroller, scroller._afxbQuery); } };
    const all = voiceOrder(), mine = all.filter(v => v.mine), shipped = all.filter(v => !v.mine);
    if (lookOn()) {
      scroller.appendChild(voiceHead('Your voices', mine.length, ' afxb-voice-yours'));
      scroller.appendChild(saveRow(redraw, true));
      if (mine.length) {
        const g = el('div', 'fxb-grid afxb-voice-grid afxb-voice-mine');
        mine.forEach(v => g.appendChild(voiceTile(v, redraw)));
        scroller.appendChild(g);
      }
      scroller.appendChild(voiceHead('Voices', shipped.length, ''));
      const lib = el('div', 'fxb-grid afxb-voice-grid');
      shipped.forEach(v => lib.appendChild(voiceTile(v, null)));
      scroller.appendChild(lib);
      return;
    }
    scroller.appendChild(saveRow(redraw));
    if (mine.length) {
      scroller.appendChild(el('div', 'fxb-sec-title afxb-voice-title', 'Your voices'));
      const g = el('div', 'fxb-grid afxb-voice-grid afxb-voice-mine');
      mine.forEach(v => g.appendChild(voiceTile(v, redraw)));
      scroller.appendChild(g);
      scroller.appendChild(el('div', 'fxb-sec-title afxb-voice-title', 'Voices'));
    }
    const grid = el('div', 'fxb-grid afxb-voice-grid');
    shipped.forEach(v => grid.appendChild(voiceTile(v, null)));
    scroller.appendChild(grid);
  }
  function voiceHead(words, n, cls) {
    const h = el('div', 'fxb-sec-title afxb-voice-title' + cls, words);
    if (n) h.appendChild(el('span', 'afxb-sec-count', String(n)));
    return h;
  }
  function buildFeatured() {
    const sec = el('div', 'fxb-section');
    sec.appendChild(el('div', 'fxb-sec-title', 'Featured'));
    const row = el('div', 'fxb-featured');
    (FM.AFX_FEATURED || []).map(id => FM.audioFxRegistry.get(id)).filter(Boolean).forEach(reg => {
      const card = el('button', 'fxb-card'); card.title = reg.label;
      card.appendChild(thumb(reg));
      card.appendChild(el('div', 'fxb-card-name', reg.label));
      card.appendChild(starFor(reg.type, rerenderPaged));
      hearOnHold(card, () => effectSpec(reg.type));
      card.addEventListener('click', () => addEffect(reg.type));
      row.appendChild(card);
    });
    if (FM.carouselPause) FM.carouselPause(row, () => autoPauseUntil, (t) => { autoPauseUntil = t; });
    else row.addEventListener('pointerdown', () => { autoPauseUntil = perfNow() + 3000; });
    sec.appendChild(row);
    if (FM.railArrows) FM.railArrows(sec, row, { item: '.fxb-card', onPage: () => { autoPauseUntil = Math.max(autoPauseUntil, perfNow() + (FM._carouselPauseMs || 8000)); } });
    return { sec: sec, row: row };
  }
  function buildPaged(rerender) {
    const sec = el('div', 'fxb-section');
    sec.appendChild(el('div', 'fxb-sec-title', 'Recents / faves'));
    const recents = readList(RECENTS_KEY).map(id => FM.audioFxRegistry.get(id)).filter(Boolean);
    const favs = readList(FAV_KEY).map(id => FM.audioFxRegistry.get(id)).filter(Boolean);
    const pages = [];
    pages.push({ label: 'Recents', items: recents });
    for (let i = 0; i < favs.length; i += PAGE_SIZE) pages.push({ label: 'Faves', items: favs.slice(i, i + PAGE_SIZE) });
    if (favs.length === 0) pages.push({ label: 'Faves', items: [] });

    const pager = el('div', 'fxb-pager');
    pages.forEach(pg => {
      const page = el('div', 'fxb-page');
      if (!pg.items.length) {
        page.appendChild(el('div', 'fxb-empty', pg.label === 'Recents' ? 'No recent audio effects yet' : 'No favourites yet'));
      } else {
        const grid = el('div', 'fxb-grid');
        pg.items.forEach(reg => grid.appendChild(tile(reg, rerender)));
        page.appendChild(grid);
      }
      pager.appendChild(page);
    });
    sec.appendChild(pager);

    const dots = el('div', 'fxb-dots');
    pages.forEach((_, i) => { const d = el('span', 'fxb-dot' + (i === 0 ? ' on' : '')); dots.appendChild(d); });
    pager.addEventListener('scroll', () => {
      const i = Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth));
      [].forEach.call(dots.children, (d, k) => d.classList.toggle('on', k === i));
    });
    sec.appendChild(dots);
    return sec;
  }
  const AUDIO_CAT_ICON = {
    eq: '<path d="M6.5 4.6v14.8M12 4.6v14.8M17.5 4.6v14.8"/><circle cx="6.5" cy="9.1" r="1.6"/><circle cx="12" cy="14.6" r="1.6"/><circle cx="17.5" cy="7.6" r="1.6"/>',
    space: '<circle cx="12" cy="12" r="1.7"/><path d="M8.2 8.9a4.9 4.9 0 0 0 0 6.2M15.8 8.9a4.9 4.9 0 0 1 0 6.2"/><path d="M5.2 6.2a9.2 9.2 0 0 0 0 11.6M18.8 6.2a9.2 9.2 0 0 1 0 11.6"/>',
    dyn: '<path d="M4 6.6h16M4 17.4h16"/><path d="M7.2 9.6v4.8M10.4 8.2v7.6M13.6 10.6v2.8M16.8 9.1v5.8"/>',
    char: '<path d="M3.6 15.4c1.7 0 2.1-6.8 4.2-6.8s2.5 6.8 4.2 6.8"/><path d="M12 15.4h1.5V9.2h4.1v6.2h1.4"/>',
    voice: '<path d="M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8.5l-3.8 3.2v-3.2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><path d="M6.6 10.5c1.2-2.6 2.4-2.6 3.6 0s2.4 2.6 3.6 0 2.4-2.6 3.6 0"/>',
  };
  const audioCatIcon = (key) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" '
    + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (AUDIO_CAT_ICON[key] || AUDIO_CAT_ICON.eq) + '</svg>';
  FM._audioCatIconKeys = () => Object.keys(AUDIO_CAT_ICON);
  function buildCategories() {
    const sec = el('div', 'fxb-section');
    sec.appendChild(el('div', 'fxb-sec-title', 'Categories'));
    const list = el('div', 'fxb-cats');
    FM.audioFxRegistry.categories().forEach(cat => {
      const b = el('button', 'fxb-banner afxb-banner'); b.dataset.cat = cat.key;
      const ico = el('span', 'fxb-banner-ico'); ico.innerHTML = audioCatIcon(cat.key);
      b.appendChild(ico);
      b.appendChild(el('span', 'fxb-banner-label', cat.label));
      b.appendChild(el('span', 'fxb-banner-count', String(cat.key === 'voice' ? voiceOrder().length : FM.audioFxRegistry.byCategory(cat.key).length)));
      b.addEventListener('click', () => openCategory(cat));
      list.appendChild(b);
    });
    sec.appendChild(list);
    return sec;
  }
  function openCategory(cat) {
    wakeAudio();
    _catDepth++; stopAuto();
    root.appendChild(categoryView(cat));
    if (lookOn() && root.classList.contains('fxb-b4r')) wide(true);
  }
  function switchTo(view, target) { hoverOff(); stopPreview(); view.remove(); _catDepth--; openCategory(target); }
  function wide(on) { if (FM.fxB4r && FM.fxB4r.wide) { try { FM.fxB4r.wide(!!on); } catch (e) {} } }
  function catCount(key) { return key === 'voice' ? (FM.audioVoices ? FM.audioVoices.all().length : 0) : FM.audioFxRegistry.byCategory(key).length; }
  function categoryView(cat) {
    const look = lookOn();
    const view = el('div', 'fxb-catview');
    view._afxbCat = cat; view.dataset.cat = cat.key;
    const closeView = () => { hoverOff(); stopPreview(); view.remove(); if (--_catDepth <= 0) { _catDepth = 0; wide(false); if (_featRow && _featRow.isConnected) startAuto(_featRow); } };
    const top = el('div', 'fxb-catview-top');
    const back = el('button', 'fxb-back', look ? null : '‹ Back');
    if (look) {
      back.appendChild(lineIcon('M14.5 5.5 8 12l6.5 6.5'));
      back.appendChild(el('span', 'afxb-back-word', 'Back'));
      back.setAttribute('aria-label', 'Back to the audio effects');
    }
    back.addEventListener('click', closeView);
    top.appendChild(back);
    const n = catCount(cat.key), title = el('div', 'fxb-catview-title', cat.label);
    title.dataset.count = String(n);
    title.dataset.unit = (cat.key === 'voice' ? 'voice' : 'effect') + (n === 1 ? '' : 's');
    top.appendChild(title);
    if (look) {
      const x = el('button', 'afxb-catclose');
      x.type = 'button'; x.title = 'Close'; x.setAttribute('aria-label', 'Close');
      x.appendChild(lineIcon('M6.5 6.5l11 11M17.5 6.5l-11 11'));
      x.addEventListener('click', () => FM.audioFxBrowser.close());
      top.appendChild(x);
    }
    view.appendChild(top);
    const scroller = el('div', 'fxb-catview-scroll');
    if (look) { view.appendChild(railFor(cat, view)); view.appendChild(catSearch(cat, n, scroller)); }
    if (cat.key === 'voice') fillVoices(scroller);
    else {
      const grid = el('div', 'fxb-grid');
      FM.audioFxRegistry.byCategory(cat.key).forEach(reg => grid.appendChild(tile(reg, null)));
      scroller.appendChild(grid);
    }
    view.appendChild(scroller);
    const cats = FM.audioFxRegistry.categories();
    const ci = Math.max(0, cats.findIndex(c => c.key === cat.key));
    const prev = cats[(ci - 1 + cats.length) % cats.length];
    const next = cats[(ci + 1) % cats.length];
    const nav = el('div', 'fxb-catnav afxb-catnav');
    const mkBtn = (label, target, ahead) => {
      const b = el('button', 'fxb-back afxb-catnav-btn', look ? null : (ahead ? label + ' ›' : '‹ ' + label));
      if (look) {
        const ch = FM.drawnIcon(ahead ? 'next' : 'back');
        if (!ahead) b.appendChild(ch);
        b.appendChild(el('span', null, label));
        if (ahead) b.appendChild(ch);
      }
      b.addEventListener('click', () => switchTo(view, target));
      return b;
    };
    nav.appendChild(mkBtn(prev.label, prev, false));
    nav.appendChild(el('span', 'fxb-catnav-pos afxb-catnav-pos', (ci + 1) + '/' + cats.length));
    nav.appendChild(mkBtn(next.label, next, true));
    view.appendChild(nav);
    return view;
  }
  function railFor(cur, view) {
    const nav = el('nav', 'afxb-rail');
    nav.setAttribute('aria-label', 'Audio categories');
    nav.appendChild(el('span', 'afxb-rail-lab', 'Audio'));
    FM.audioFxRegistry.categories().forEach(c => {
      const on = c.key === cur.key, b = el('button', 'afxb-rail-btn' + (on ? ' on' : ''));
      b.type = 'button'; b.dataset.cat = c.key;
      b.setAttribute('aria-current', on ? 'true' : 'false');
      const ico = el('span', 'afxb-rail-ico');
      ico.innerHTML = audioCatIcon(c.key);
      b.appendChild(ico);
      b.appendChild(el('span', 'afxb-rail-name', c.label));
      b.appendChild(el('span', 'afxb-rail-count', String(catCount(c.key))));
      b.addEventListener('click', () => { if (!on) switchTo(view, c); });
      nav.appendChild(b);
    });
    return nav;
  }
  function catSearch(cat, n, scroller) {
    const box = el('div', 'afxb-csearch');
    box.setAttribute('role', 'search');
    box.appendChild(lineIcon(['M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z', 'M16 16l4.5 4.5'], 'afxb-csearch-ico'));
    const input = el('input', 'afxb-csearch-input');
    input.type = 'search'; input.placeholder = 'Search ' + n + ' in ' + cat.label;
    input.setAttribute('aria-label', input.placeholder); input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('enterkeyhint', 'search');
    let t = 0;
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => findIn(scroller, input.value), 80); });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      if (input.value) { clearTimeout(t); input.value = ''; findIn(scroller, ''); }
      else FM.audioFxBrowser.close();
    });
    box.appendChild(input);
    return box;
  }
  function findIn(scroller, raw) {
    const q = String(raw || '').trim(), m = q ? matcher(q) : null;
    scroller._afxbQuery = q;
    let shown = 0;
    scroller.querySelectorAll('.fxb-tile').forEach(t => {
      const hit = !m || !t._afxbFind || !!t._afxbFind(m);
      t.classList.toggle('afxb-nomatch', !hit);
      if (hit) shown++;
    });
    const save = scroller.querySelector(':scope > .afxb-voice-savewrap');
    if (save) save.classList.toggle('afxb-nomatch', !!m);
    let none = scroller.querySelector(':scope > .afxb-none');
    if (m && !shown) {
      if (!none) { none = el('div', 'fxb-empty afxb-none'); scroller.appendChild(none); }
      none.textContent = 'Nothing in ' + ((scroller.parentNode && scroller.parentNode._afxbCat && scroller.parentNode._afxbCat.label) || 'this category') + ' matches “' + q + '”';
    } else if (none) none.remove();
  }
  window.addEventListener('fm-look', () => {
    endPress(); hoverOff(); stopPreview();
    if (!root || root.classList.contains('hidden')) return;
    root.querySelectorAll('.fxb-catview').forEach(v => { if (v._afxbCat) v.replaceWith(categoryView(v._afxbCat)); });
    if (!lookOn()) wide(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || !lookOn() || !root || root.classList.contains('hidden')) return;
    const tg = e.target, tag = tg && tg.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
    const views = root.querySelectorAll('.fxb-catview'), view = views.length ? views[views.length - 1] : null;
    const field = [view && view.querySelector('.afxb-csearch-input'), view ? null : searchInput].filter(f => f && f.getClientRects().length)[0];
    if (!field) return;
    e.preventDefault(); e.stopPropagation();
    field.focus();
  }, true);
  const words = s => ' ' + String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  function matcher(q) {
    const needle = String(q).toLowerCase(), qw = words(q), qTrim = qw.trim();
    const catLabel = {};
    (FM.audioFxRegistry.categories() || []).forEach(c => { catLabel[c.key] = (c.label || '').toLowerCase(); });
    const tagHit = tags => !!qTrim && (tags || []).some(tag => {
      const tw = words(tag);
      return tw.indexOf(' ' + qTrim) >= 0 || qw.indexOf(tw) >= 0;
    });
    return {
      effect: r => r.label.toLowerCase().indexOf(needle) >= 0 ||
        (r.type || '').toLowerCase().indexOf(needle) >= 0 ||
        (catLabel[r.category] || '').indexOf(needle) >= 0 ||
        tagHit(r.tags),
      voice: v => v.name.toLowerCase().indexOf(needle) >= 0 || (catLabel.voice || '').indexOf(needle) >= 0 || tagHit(v.tags),
    };
  }
  function voicesMatching(q) { const m = matcher(q); return voiceOrder().filter(m.voice); }

  function buildSearchResults(q) {
    const m = matcher(q), out = document.createDocumentFragment();
    const grid = el('div', 'fxb-grid fxb-search-grid');
    FM.audioFxRegistry.all().filter(m.effect).forEach(reg => grid.appendChild(tile(reg, null)));
    const vs = voicesMatching(q);
    if (vs.length) {
      out.appendChild(el('div', 'fxb-sec-title afxb-voice-title', 'Voices'));
      const vg = el('div', 'fxb-grid afxb-voice-grid afxb-voice-found');
      vs.forEach(v => vg.appendChild(voiceTile(v, null)));
      out.appendChild(vg);
      if (grid.children.length) out.appendChild(el('div', 'fxb-sec-title afxb-voice-title', 'Effects'));
    }
    if (!grid.children.length && !vs.length) grid.appendChild(el('div', 'fxb-empty', 'No audio effects match “' + q + '”'));
    if (grid.children.length) out.appendChild(grid);
    return out;
  }
  function modeToggle() {
    if (!FM.fxModeToggle || !_layer) return null;
    return FM.fxModeToggle(_layer, 'audio', (key) => {
      const layer = _layer;
      if (key === 'audio') return;
      FM.audioFxBrowser.close();
      if (key === 'visual') { if (FM.fxBrowser) FM.fxBrowser.open(layer); return; }
      if (key === 'filters' && FM.fxBrowser && FM.fxBrowser.hasFilters(layer)) { FM.fxBrowser.open(layer, { side: 'filters' }); return; }
      if (FM.inspector && FM.inspector.openFxTab) FM.inspector.openFxTab(key);
    });
  }

  let _featRow = null, _catDepth = 0;
  function rebuild() {
    FM._fxRow.empty(scrollEl); FM._fxRow.rides(root);
    const tg = modeToggle(), row = root.querySelector('.fxb-top'), old = row && row.querySelector('.fxmode'); if (old) old.remove();
    if (tg) row.insertBefore(tg, row.querySelector('.fxb-search-btn'));
    const q = (searchInput.value || '').trim();
    if (q) { scrollEl.appendChild(buildSearchResults(q)); stopAuto(); return; }
    const feat = buildFeatured();
    scrollEl.appendChild(feat.sec);
    scrollEl.appendChild(buildPaged(rerenderPaged));
    scrollEl.appendChild(buildCategories());
    _featRow = feat.row;
    if (!_catDepth) startAuto(feat.row);
  }
  function rerenderPaged() {
    const oldPager = scrollEl.querySelector('.fxb-pager');
    const oldSec = oldPager && oldPager.closest('.fxb-section');
    if (!oldSec) { rebuild(); return; }
    const pageIdx = Math.round(oldPager.scrollLeft / Math.max(1, oldPager.clientWidth));
    const fresh = buildPaged(rerenderPaged);
    oldSec.replaceWith(fresh);
    const np = fresh.querySelector('.fxb-pager');
    if (np && pageIdx > 0) np.scrollLeft = pageIdx * np.clientWidth;
  }

  function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = 0; } }
  function startAuto(row) {
    stopAuto();
    if (row) row._autoFrom = perfNow();
    autoTimer = setInterval(() => {
      if (!row || !row.isConnected) { stopAuto(); return; }
      if (row._autoWaits ? row._autoWaits() : perfNow() < autoPauseUntil) return;
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 2) return;
      if (row.scrollLeft >= max - 0.5) return;
      row.scrollLeft = Math.min(max, row.scrollLeft + 1.2);
      row._autoLeft = row.scrollLeft;
    }, 30);
  }

  FM.audioFxBrowser = {
    isFav: isFav, toggleFav: toggleFav,
    addVoice: addVoice,
    _voicesMatching: function (q) { return voicesMatching(String(q == null ? '' : q).trim()).map(v => v.id); },
    _voiceTiles: function () { return voiceOrder().map(v => ({ id: v.id, name: v.name, mine: v.mine })); },
    recents: function () { return readList(RECENTS_KEY); },
    thumbFor: function (id) { const reg = FM.audioFxRegistry.get(id); return reg ? thumb(reg) : null; },
    addTo: function (layer, id) { if (!layer || !id) return false; _layer = layer; return addEffect(id); },
    _previewing: function () { return _pv ? { name: _pv.name, ids: _pv.ids.slice(), layer: _pv.layer.id, by: _pv.by } : null; },
    _holdMs: HOLD_MS,
    _hoverMs: HOVER_MS,
    init: function () {
      root = document.getElementById('afx-browser'); if (!root) return;
      scrollEl = root.querySelector('.fxb-scroll');
      searchInput = root.querySelector('.fxb-search-input');
      root.querySelector('.fxb-close').addEventListener('click', () => FM.audioFxBrowser.close());
      root.addEventListener('pointerdown', (e) => { if (e.target === root) FM.audioFxBrowser.close(); });
      const searchBtn = root.querySelector('.fxb-search-btn');
      searchBtn.addEventListener('click', () => { searchInput.classList.toggle('hidden'); FM._fxRow.rides(root); if (!searchInput.classList.contains('hidden')) searchInput.focus(); else { searchInput.value = ''; rebuild(); } });
      searchInput.addEventListener('input', () => { clearTimeout(_searchDebounce); _searchDebounce = setTimeout(rebuild, 120); });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !lookOn()) return;
        e.preventDefault(); e.stopPropagation();
        if (searchInput.value) { clearTimeout(_searchDebounce); searchInput.value = ''; rebuild(); }
        else FM.audioFxBrowser.close();
      });
    },
    open: function (layer) {
      if (!root) FM.audioFxBrowser.init();
      if (!root) return;
      _layer = layer || (FM.scene && FM.layerById(FM.scene, FM.scene.selectedId));
      if (!_layer) { if (FM.toast) FM.toast('Select a clip first', 1400); return; }
      if (FM.fxAudioSideOk ? !FM.fxAudioSideOk(_layer) : _layer.type !== 'video') { if (FM.toast) FM.toast('Audio effects only work on a clip with sound', 2000); return; }
      searchInput.value = ''; searchInput.classList.add('hidden');
      FM.fxSheet(root);
      root._fxExit = () => FM.audioFxBrowser.close();
      root.classList.remove('hidden');
      if (lookOn()) { try { if (FM.audioCtx) FM.audioCtx(); } catch (e) {} }
      rebuild(); FM._fxRow.back(root);
    },
    isOpen: function () { return !!root && !root.classList.contains('hidden'); },
    layerId: function () { return _layer ? _layer.id : null; },
    close: function () { if (!root) return; endPress(); hoverOff(); stopPreview(); stopAuto(); root.classList.add('hidden'); FM.fxSheet(root, false); root.querySelectorAll('.fxb-catview').forEach(v => v.remove()); _catDepth = 0; },
  };
  wireHold();
})(window.FM);
