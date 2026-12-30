window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  let root, cv, ctx, scrub, slotsEl, btnReplace, textWrap, textIn, colorWrap, colorIn, sel = null, raf = 0;
  let stageEl, lanesEl, rulerEl, phEl, sideEl, subEl;
  let dockEl, colorRow, hexIn, swapIc;
  function mtf2On() { const r = document.documentElement; return /^(cutline|light)$/.test(r.getAttribute('data-ui') || '') && r.hasAttribute('data-theme'); }
  function mtf2Desk() { return !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches); }
  function slotName(l) {
    const k = kindOf(l), t = k === 'text' ? String(l.text == null ? '' : l.text).split('\n')[0].trim() : '';
    return t || l.name || (l.type === 'video' ? (isSong(l) ? 'Sound' : 'Video') : l.type === 'image' ? 'Image' : k === 'text' ? 'Text' : 'Shape');
  }
  function isSong(l) { const r = l && l.type === 'video' && FM.media && FM.media.get ? FM.media.get(l.id) : null; return !!r && !(r.width > 0 && r.height > 0); }
  function kindWord(l) { return isSong(l) ? 'Sound' : l.type === 'video' ? 'Video' : l.type === 'image' ? 'Image' : l.type === 'text' ? 'Words' : 'Colour'; }
  function secs(t) { return (Math.round((+t || 0) * 10) / 10).toFixed(1); }
  function tplName() {
    const P = FM.scene.project || {}, L0 = P.fromTemplate && FM.templates && FM.templates.list ? FM.templates.list() : null;
    const L = Array.isArray(L0) ? L0 : [];
    const t = L.find(x => x && x.id === P.fromTemplate);
    return String((t && t.name) || P.name || '');
  }
  function aspect(P) {
    const w = +P.width || 0, h = +P.height || 0;
    if (!w || !h) return '';
    const k = [[16, 9], [9, 16], [1, 1], [4, 5], [5, 4], [4, 3], [3, 4], [21, 9]].filter(a => Math.abs(w / h - a[0] / a[1]) < 0.01)[0];
    return k ? k[0] + ':' + k[1] : w + ' × ' + h;
  }
  function drawRuler() {
    rulerEl.querySelectorAll('.tfill-tk').forEach(n => n.remove());
    const T = total();
    let step, lab;
    const desk = mtf2Desk(), cs = getComputedStyle(root), W = Math.max(60, (rulerEl.clientWidth || innerWidth) - (parseFloat(cs.getPropertyValue('--ax0')) || (desk ? 260 : 74)) - (parseFloat(cs.getPropertyValue('--ax1')) || (desk ? 38 : 19)));
    if (desk) { step = [1, 2, 5, 10, 15, 30, 60, 120, 300].filter(s => T / s <= 16 && W * s / T >= 36)[0] || 600; lab = step; }
    else {
      lab = [2, 5, 10, 15, 30, 60, 120, 300, 600].filter(s => W * s / T >= 36)[0] || 1200;
      step = lab % 2 ? lab / 5 : lab / 2;
    }
    for (let t = 0; t <= T + 1e-6; t += step) {
      const k = el('span', 'tfill-tk' + (Math.abs(t / lab - Math.round(t / lab)) < 1e-6 ? ' is-lab' : ''));
      k.style.setProperty('--x', String(t / T));
      if (k.classList.contains('is-lab')) k.dataset.t = (t >= 60 ? Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0') : Math.round(t) + 's');
      rulerEl.insertBefore(k, scrub);
    }
  }
  function drawSide(layer, list) {
    if (!sideEl) return;
    sideEl.textContent = '';
    if (!layer) return;
    const i = list.findIndex(l => l.id === layer.id);
    sideEl.setAttribute('aria-label', 'Slot ' + (i + 1) + ' of ' + list.length);
    const lb = el('span', 'tfill-side-lbl', 'Slot ' + (i + 1) + ' of ' + list.length);
    const big = document.createElement('canvas'); big.className = 'tfill-side-big'; big.width = 432; big.height = 243;
    drawThumb(big, layer);
    const wrap = el('div', 'tfill-side-pic'); wrap.appendChild(big); wrap.appendChild(el('span', 'tfill-side-badge', secs(layer.duration) + 's'));
    sideEl.appendChild(lb); sideEl.appendChild(wrap);
    sideEl.appendChild(el('span', 'tfill-side-nm', slotName(layer)));
    sideEl.appendChild(el('span', 'tfill-side-mt', kindWord(layer) + ' · ' + secs(layer.start) + ' to ' + secs((+layer.start || 0) + (+layer.duration || 0)) + 's'));
  }
  function ctlHost() { return (root && root.classList.contains('tfill--mtf2') && sideEl && dockEl) ? (mtf2Desk() ? sideEl : dockEl) : root; }
  function svgIc(paths, cls) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', cls);
    paths.forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }
  function laneTile(l) {
    const t = el('span', 'tfill-thumb tfill-tile');
    if (kindOf(l) === 'text') t.appendChild(svgIc(['M6 5.5h12M12 5.5v13M9.5 18.5h5'], 'tfill-ic'));
    else { const d = el('i', 'tfill-dot'); d.style.backgroundColor = typeof l.fill === 'string' ? l.fill : ''; t.appendChild(d); }
    return t;
  }
  let chipPlate = null;
  function kindOf(l) {
    if (!l) return null;
    if (l.type === 'video' || l.type === 'image') return 'media';
    if (l.type === 'text') return 'text';
    if (l.type === 'shape') return 'shape';
    return null;
  }
  function slots() {
    return (FM.scene.layers || [])
      .filter(l => l && kindOf(l) && l.visible !== false)
      .slice()
      .sort((a, b) => (a.start || 0) - (b.start || 0));
  }

  function dur(l) {
    const s = Math.max(0, +l.duration || 0);
    const m = Math.floor(s / 60), r = s - m * 60;
    return m ? m + ':' + (r < 10 ? '0' : '') + r.toFixed(0) : r.toFixed(1) + 's';
  }

  function paint(t) {
    if (!ctx || !root || root.classList.contains('hidden')) return;
    const P = FM.scene.project || { width: 1080, height: 1920 };
    const box = cv.parentElement.getBoundingClientRect();
    let bw = box.width, bh = box.height;
    if (root.classList.contains('tfill--mtf2')) {
      const ps = getComputedStyle(cv.parentElement);
      bw -= (parseFloat(ps.paddingLeft) || 0) + (parseFloat(ps.paddingRight) || 0); bh -= (parseFloat(ps.paddingTop) || 0) + (parseFloat(ps.paddingBottom) || 0);
    }
    const s = Math.min(bw / P.width, bh / P.height) || 0.1;
    const w = Math.max(1, Math.round(P.width * s)), h = Math.max(1, Math.round(P.height * s));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    try { FM.renderScene(ctx, { project: P, layers: FM.scene.layers }, t); } catch (e) {}
  }

  function total() {
    return Math.max(0.1, +(FM.scene.project && FM.scene.project.duration) || 0.1);
  }

  function seek(t) {
    if (scrub) scrub.value = String(Math.max(0, Math.min(total(), t)));
    if (lanesEl) lanesEl.style.setProperty('--t', String((+scrub.value || 0) / total()));
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; paint(+scrub.value || 0); });
  }

  function drawThumb(c, layer) {
    const g = c.getContext('2d');
    g.fillStyle = '#0a0f16'; g.fillRect(0, 0, c.width, c.height);
    if (kindOf(layer) !== 'media') {
      const P = FM.scene.project || { width: 1080, height: 1920 };
      const s2 = Math.min(c.width / P.width, c.height / P.height) || 0.1;
      const w = Math.max(1, Math.round(P.width * s2)), h = Math.max(1, Math.round(P.height * s2));
      if (!chipPlate) chipPlate = document.createElement('canvas');
      if (chipPlate.width !== w || chipPlate.height !== h) { chipPlate.width = w; chipPlate.height = h; }
      const pg = chipPlate.getContext('2d');
      pg.setTransform(1, 0, 0, 1, 0, 0);
      pg.clearRect(0, 0, w, h);
      try {
        FM.renderScene(pg, { project: Object.assign({}, P, { background: null }), layers: [layer] }, (layer.start || 0) + 0.01);
        g.drawImage(chipPlate, Math.round((c.width - w) / 2), Math.round((c.height - h) / 2));
      } catch (e) {}
      return;
    }
    const rec = FM.media && FM.media.get ? FM.media.get(layer.id) : null;
    const src = rec && rec.el;
    if (!src) return;
    const sw = rec.width || src.videoWidth || src.naturalWidth || 0;
    const sh = rec.height || src.videoHeight || src.naturalHeight || 0;
    if (!sw || !sh) return;
    const s = Math.max(c.width / sw, c.height / sh);
    const dw = sw * s, dh = sh * s;
    try { g.drawImage(src, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh); } catch (e) {}
  }
  function showControlFor(layer) {
    putControl(layer);
    if (root && dockEl) root.classList.toggle('tfill-docked', dockEl.parentNode === root && !!dockEl.firstChild);
  }
  function putControl(layer) {
    const kind = kindOf(layer);
    [btnReplace, textWrap, colorWrap].forEach(n => { if (n && n.parentNode) n.parentNode.removeChild(n); });
    const host = ctlHost();
    if (!layer) { if (btnReplace) { btnReplace.disabled = true; host.appendChild(btnReplace); } return; }
    if (kind === 'media') { btnReplace.disabled = false; host.appendChild(btnReplace); return; }
    if (kind === 'text') {
      textIn.value = layer.text == null ? '' : String(layer.text);
      host.appendChild(textWrap);
      return;
    }
    if (kind === 'shape') {
      const f = layer.fill;
      colorIn.value = (typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f)) ? f : '#ffffff';
      if (root.classList.contains('tfill--mtf2')) { colorRow.appendChild(colorIn); colorRow.appendChild(hexIn); colorWrap.appendChild(colorRow); hexIn.value = colorIn.value.toUpperCase(); }
      else { colorRow.remove(); colorWrap.appendChild(colorIn); }
      host.appendChild(colorWrap);
    }
  }

  function select(layer) {
    sel = layer ? layer.id : null;
    [].forEach.call(slotsEl.querySelectorAll('.tfill-slot'), b => { b.classList.toggle('is-sel', b.dataset.id === sel); if (root.classList.contains('tfill--mtf2')) b.setAttribute('aria-pressed', String(b.dataset.id === sel)); });
    if (root.classList.contains('tfill--mtf2') && mtf2Desk()) drawSide(layer, slots());
    showControlFor(layer);
    if (layer) seek(layer.start || 0);
  }
  function refreshChip(id) {
    const b = slotsEl && slotsEl.querySelector('.tfill-slot[data-id="' + id + '"]');
    const c = b && b.querySelector('canvas');
    const l = FM.layerById ? FM.layerById(FM.scene, id) : null;
    if (c && l) drawThumb(c, l);
    const dot = b && l && b.querySelector('.tfill-dot');
    if (dot) dot.style.backgroundColor = typeof l.fill === 'string' ? l.fill : '';
    if (b && l && root.classList.contains('tfill--mtf2')) {
      const n = slotName(l), i = [].indexOf.call(slotsEl.children, b) + 1;
      b.querySelectorAll('.tfill-bar-nm, .tfill-lane-name').forEach(x => { x.textContent = n; });
      b.setAttribute('aria-label', 'Slot ' + i + ', ' + n);
      if (mtf2Desk() && sel === id) { const s = sideEl.querySelector('.tfill-side-nm'), big = sideEl.querySelector('canvas'); if (s) s.textContent = n; if (big) drawThumb(big, l); }
    }
  }
  function arrange(on) {
    root.classList.toggle('tfill--mtf2', on);
    if (on) {
      if (rulerEl.lastChild !== scrub) rulerEl.appendChild(scrub);
      if (lanesEl.firstChild !== rulerEl || rulerEl.nextSibling !== slotsEl || slotsEl.nextSibling !== phEl || phEl.nextSibling) lanesEl.append(rulerEl, slotsEl, phEl);
      if (mtf2Desk()) {
        if (stageEl.nextSibling !== sideEl) stageEl.after(sideEl);
        if (sideEl.nextSibling !== lanesEl) sideEl.after(lanesEl);
        dockEl.remove();
      } else {
        sideEl.remove();
        if (stageEl.nextSibling !== lanesEl) stageEl.after(lanesEl);
        if (root.lastChild !== dockEl) root.appendChild(dockEl);
      }
      if (btnReplace && btnReplace.firstChild !== swapIc) btnReplace.insertBefore(swapIc, btnReplace.firstChild);
    } else {
      if (stageEl.nextSibling !== scrub) stageEl.after(scrub);
      if (scrub.nextSibling !== slotsEl) scrub.after(slotsEl);
      lanesEl.remove(); sideEl.remove(); dockEl.remove(); swapIc.remove();
    }
  }
  function drawSlots() {
    slotsEl.textContent = '';
    const list = slots(), on = mtf2On();
    arrange(on);
    if (on) {
      drawRuler();
      const T = total();
      subEl.textContent = [tplName(), aspect(FM.scene.project || {}), secs(T) + 's'].filter(Boolean).join(' · ');
      lanesEl.style.setProperty('--t', String((+scrub.value || 0) / T));
    }
    list.forEach((l, i) => {
      const b = el('button', 'tfill-slot'); b.type = 'button'; b.dataset.id = l.id;
      if (on && kindOf(l) !== 'media') b.appendChild(laneTile(l));
      else {
        const c = document.createElement('canvas'); c.className = 'tfill-thumb'; c.width = 108; c.height = 108;
        drawThumb(c, l);
        b.appendChild(c);
      }
      b.appendChild(el('span', 'tfill-slot-n', String(i + 1)));
      if (on) {
        const T = total(), s = Math.max(0, Math.min(1, (+l.start || 0) / T)), d = Math.max(0, Math.min(1 - s, (+l.duration || 0) / T));
        b.setAttribute('aria-label', 'Slot ' + (i + 1) + ', ' + slotName(l));
        const nm = el('span', 'tfill-lane-nm'); nm.appendChild(el('span', 'tfill-lane-name', slotName(l))); nm.appendChild(el('span', 'tfill-lane-kind', kindWord(l)));
        b.appendChild(nm);
        const bar = el('span', 'tfill-bar'); bar.dataset.kind = l.type === 'video' ? 'video' : l.type;
        bar.style.setProperty('--s', String(s)); bar.style.setProperty('--d', String(d));
        bar.appendChild(el('span', 'tfill-bar-nm', slotName(l)));
        if (kindOf(l) !== 'text') bar.appendChild(el('span', 'tfill-slot-d', secs(l.duration) + 's'));
        b.appendChild(bar);
      } else b.appendChild(el('span', 'tfill-slot-d', dur(l)));
      b.addEventListener('click', () => select(l));
      slotsEl.appendChild(b);
    });
    if (!list.length) slotsEl.appendChild(el('div', 'tfill-none', 'This template has nothing to fill in.'));
    return list;
  }

  function build() {
    root = el('div', 'tfill hidden'); root.id = 'tpl-fill';

    const top = el('div', 'tfill-top');
    top.appendChild(el('div', 'tfill-title', 'Insert your Media'));
    subEl = el('span', 'tfill-sub');
    top.appendChild(subEl);
    const done = el('button', 'tfill-done', 'Done'); done.type = 'button';
    done.addEventListener('click', close);
    top.appendChild(done);
    root.appendChild(top);
    lanesEl = el('section', 'tfill-lanes'); lanesEl.setAttribute('aria-label', 'Slots');
    rulerEl = el('div', 'tfill-ruler');
    rulerEl.addEventListener('pointerdown', e => {
      if (!root.classList.contains('tfill--mtf2') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const to = ev => {
        const r = rulerEl.getBoundingClientRect(), cs = getComputedStyle(root);
        const a0 = parseFloat(cs.getPropertyValue('--ax0')) || 0, W = r.width - a0 - (parseFloat(cs.getPropertyValue('--ax1')) || 0);
        if (W > 0) seek(Math.max(0, Math.min(1, (ev.clientX - r.left - a0) / W)) * total());
      };
      to(e);
      try { rulerEl.setPointerCapture(e.pointerId); } catch (x) {}
      const move = ev => { if (ev.pointerId === e.pointerId) to(ev); };
      const end = ev => {
        if (ev.pointerId !== e.pointerId) return;
        rulerEl.removeEventListener('pointermove', move); rulerEl.removeEventListener('pointerup', end); rulerEl.removeEventListener('pointercancel', end); rulerEl.removeEventListener('lostpointercapture', end);
      };
      rulerEl.addEventListener('pointermove', move); rulerEl.addEventListener('pointerup', end); rulerEl.addEventListener('pointercancel', end); rulerEl.addEventListener('lostpointercapture', end);
    });
    phEl = el('span', 'tfill-ph'); phEl.setAttribute('aria-hidden', 'true');
    sideEl = el('aside', 'tfill-side');
    dockEl = el('div', 'tfill-dock');
    swapIc = svgIc(['M4.5 8.5h13l-3.5-3.5', 'M19.5 15.5h-13l3.5 3.5'], 'tfill-ic');

    const stage = el('div', 'tfill-stage'); stageEl = stage;
    cv = document.createElement('canvas'); cv.className = 'tfill-cv';
    ctx = cv.getContext('2d');
    stage.appendChild(cv);
    root.appendChild(stage);

    scrub = document.createElement('input');
    scrub.type = 'range'; scrub.className = 'tfill-scrub';
    scrub.min = '0'; scrub.step = '0.02'; scrub.value = '0';
    scrub.setAttribute('aria-label', 'Scrub the template');
    scrub.addEventListener('input', () => seek(+scrub.value || 0));
    root.appendChild(scrub);
    slotsEl = el('div', 'tfill-slots');
    root.appendChild(slotsEl);
    textWrap = el('div', 'tfill-edit');
    textWrap.appendChild(el('label', 'tfill-edit-lab', 'Your words'));
    textIn = document.createElement('input');
    textIn.type = 'text'; textIn.className = 'tfill-edit-in';
    textIn.setAttribute('aria-label', 'Replace this template\u2019s text');
    textIn.addEventListener('input', () => {
      const l = sel && FM.layerById ? FM.layerById(FM.scene, sel) : null;
      if (!l) return;
      l.text = textIn.value;
      if (FM.storage) FM.storage.markDirty();
      paint(+scrub.value || 0);
      refreshChip(l.id);
    });
    textIn.addEventListener('change', () => {
      if (FM.history && FM.history.commit) FM.history.commit(); if (FM.storage) FM.storage.save(); });
    textWrap.appendChild(textIn);

    colorWrap = el('div', 'tfill-edit');
    colorWrap.appendChild(el('label', 'tfill-edit-lab', 'Your colour'));
    colorIn = document.createElement('input');
    colorIn.type = 'color'; colorIn.className = 'tfill-edit-col';
    colorIn.setAttribute('aria-label', 'Replace this shape\u2019s colour');
    let fillWas = null;
    const wearFill = (l, v) => {
      l.fill = v;
      if (hexIn) hexIn.value = colorIn.value.toUpperCase();
      if (FM.storage) FM.storage.markDirty();
      paint(+scrub.value || 0);
      refreshChip(l.id);
    };
    FM.colourPick(colorIn, v => {
      const l = sel && FM.layerById ? FM.layerById(FM.scene, sel) : null;
      if (!l) return;
      if (!fillWas || fillWas.id !== l.id) fillWas = { id: l.id, fill: l.fill };
      wearFill(l, v);
    }, () => {
      fillWas = null;
      if (FM.history && FM.history.commit) FM.history.commit(); if (FM.storage) FM.storage.save();
    }, () => {
      const w = fillWas, l = w && FM.layerById ? FM.layerById(FM.scene, w.id) : null;
      fillWas = null;
      if (l) wearFill(l, w.fill);
    });
    colorWrap.appendChild(colorIn);
    colorRow = el('div', 'tfill-swr');
    hexIn = document.createElement('input');
    hexIn.type = 'text'; hexIn.className = 'tfill-edit-hex'; hexIn.maxLength = 7; hexIn.spellcheck = false;
    hexIn.setAttribute('autocomplete', 'off'); hexIn.setAttribute('autocapitalize', 'characters');
    hexIn.setAttribute('aria-label', 'This shape’s colour as a hex code');
    let hexWas = null;
    hexIn.addEventListener('focus', () => { hexWas = colorIn.value; });
    hexIn.addEventListener('input', () => {
      const m = /^#?([0-9a-f]{6})$/i.exec(hexIn.value.trim());
      const l = sel && FM.layerById ? FM.layerById(FM.scene, sel) : null;
      if (!m || !l) return;
      l.fill = '#' + m[1].toLowerCase(); colorIn.value = l.fill;
      if (FM.storage) FM.storage.markDirty();
      paint(+scrub.value || 0);
      refreshChip(l.id);
    });
    hexIn.addEventListener('change', () => {
      hexIn.value = colorIn.value.toUpperCase();
      if (hexWas !== null && hexWas !== colorIn.value) { if (FM.history && FM.history.commit) FM.history.commit(); if (FM.storage) FM.storage.save(); }
      hexWas = colorIn.value;
    });

    btnReplace = el('button', 'tfill-replace', 'Replace Media'); btnReplace.type = 'button'; btnReplace.disabled = true;
    btnReplace.addEventListener('click', () => {
      if (!sel || !FM.replaceMedia) return;
      const id = sel;
      const again = () => { if (root && !root.classList.contains('hidden')) { drawSlots(); select(FM.layerById(FM.scene, id)); } };
      const viaSimple = !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.spine && FM.spine.cmd && FM.spine.cmd.fillReplace);
      const landed = viaSimple ? FM.spine.cmd.fillReplace(id) : FM.replaceMedia(id);
      if (landed && landed.then) landed.then(again, again);
    });
    root.appendChild(btnReplace);

    document.body.appendChild(root);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !root || root.classList.contains('hidden') || !root.classList.contains('tfill--mtf2') || !mtf2Desk()) return;
      e.preventDefault(); e.stopPropagation(); close();
    }, true);
    const mq = window.matchMedia ? window.matchMedia('(min-width: 701px)') : null;
    const again = () => { if (root && !root.classList.contains('hidden') && root.classList.contains('tfill--mtf2')) FM.templateFill.refresh(); };
    if (mq && mq.addEventListener) mq.addEventListener('change', again); else if (mq && mq.addListener) mq.addListener(again);
  }

  function close() {
    if (!root) return;
    const f = document.activeElement;
    if (f && root.contains(f) && f.blur) f.blur();
    root.classList.add('hidden');
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    sel = null;
    if (FM.requestRender) FM.requestRender();
  }

  FM.templateFill = {
    open(firstId) {
      if (!root) build();
      const list = drawSlots();
      if (!list.length) { close(); return false; }
      scrub.max = String(total());
      scrub.value = '0';
      root.classList.remove('hidden');
      if (mtf2On() && rulerEl) drawRuler();
      select((firstId != null && list.filter(l => l.id === firstId)[0]) || list[0]);
      requestAnimationFrame(() => paint(+scrub.value || 0));
      return true;
    },
    close: close,
    isOpen() { return !!root && !root.classList.contains('hidden'); },
    refresh() { if (!root || root.classList.contains('hidden')) return; const id = sel; drawSlots(); select(id && FM.layerById ? FM.layerById(FM.scene, id) : null); },
    _slots: slots,
  };
})(window.FM);
