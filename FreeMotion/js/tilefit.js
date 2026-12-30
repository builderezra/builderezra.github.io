(function () {
  'use strict';
  const FM = window.FM = window.FM || {};

  const GAP = 8;
  const FS_MIN = 9.6;
  const CFG = {
    stack: { minW: 44, maxW: 118, minH: 40, maxH: 118, padV: 7, padH: 4, padVMin: 2, padHMin: 2, aspect: 1.45, icoGap: 5, icoMin: 19, icoMax: 46, lines: 2 },
    ico: { minW: 46, maxW: 110, minH: 44, maxH: 110, padV: 8, padH: 6, padVMin: 0, padHMin: 0, aspect: 1.25, icoGap: 0, icoMin: 40, icoMax: 58, lines: 0 },
    row: { minW: 84, maxW: 190, minH: 30, maxH: 48, padV: 3.5, padH: 5, icoGap: 5, icoMin: 16, icoMax: 22, fsMin: 10, fsMax: 11.5, lines: 2,
           word: 51, edge: 2 },
    icon: { minW: 32, maxW: 72, minH: 28, maxH: 72, pad: 6, aspect: 1.1, icoMin: 18, icoMax: 34, lines: 0 },
  };
  CFG.stack.band = CFG.stack.icoGap + Math.ceil(FS_MIN * 1.2 * CFG.stack.lines) + 2;
  CFG.ico.band = 0;
  const LADDER = ['stack', 'row', 'icon'];
  const GATE = { stack: 22 };
  const TAB_WORDS_GO = true;
  const ORDER = { stack: 0, ico: 0, row: 1, icon: 2 };

  const r1 = (x) => Math.round(x * 10) / 10;
  const clamp = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
  function artStack(c, w, h) {
    const availH = h - c.band;
    let ico = Math.min(c.icoMax, availH - c.padV * 2, w - c.padH * 2);
    let padV = c.padV, padH = c.padH;
    if (ico < c.icoMin) {
      ico = Math.min(c.icoMax, c.icoMin, availH - c.padVMin * 2, w - c.padHMin * 2);
      padV = c.padVMin; padH = c.padHMin;
    }
    ico = Math.max(0, ico);
    padV = Math.max(c.padVMin, Math.min(padV, (availH - ico) / 2));
    padH = Math.max(c.padHMin, Math.min(padH, (w - ico) / 2));
    const slack = c.lines ? Math.max(c.band - c.icoGap, h - padV * 2 - ico - c.icoGap) : 0;
    let fs = 0, lblH = 0;
    if (c.lines) {
      const t = clamp(0, (w - c.minW) / Math.max(1, c.maxW - c.minW), 1);
      fs = Math.round((FS_MIN + t * 2.4) * 10) / 10;
      fs = Math.max(FS_MIN, Math.min(fs, (slack - 2) / (1.2 * c.lines)));
      fs = Math.round(fs * 10) / 10;
      lblH = Math.max(Math.ceil(fs * 1.2 * c.lines) + 2, slack);
    }
    return { ico, padV, padH, fs, lh: r1(fs * 1.2), lines: c.lines, lblH };
  }
  function artRow(c, w, h, word) {
    const fsW = clamp(c.fsMin, c.fsMin + (w - c.minW) * 0.03, c.fsMax);
    const room = w - 2 * c.padH - c.icoGap - c.edge - (word || c.word) * fsW / c.fsMin - 1;
    const ico = Math.min(clamp(c.icoMin, h - 2 * c.padV - 6, c.icoMax), room);
    const fs = r1(clamp(c.fsMin, Math.min(fsW, ico / 1.5), c.fsMax));
    const lh = r1(fs * 1.15);
    const lines = c.lines;
    return { ico, padV: c.padV, padH: c.padH, fs, lh, lines, lblH: lines * lh };
  }
  function artIcon(c, w, h) {
    const ico = clamp(c.icoMin, Math.min(w, h) - 2 * c.pad, c.icoMax);
    return { ico, padV: Math.max(0, (h - ico) / 2), padH: Math.max(0, (w - ico) / 2), fs: 0, lh: 0, lines: 0, lblH: 0 };
  }
  const ART = { stack: artStack, ico: artStack, row: artRow, icon: artIcon };
  function planRung(kind, count, W, H, fill, word) {
    const c = CFG[kind], g = GAP;
    if (!c || !(count > 0) || !(W > 0) || !(H > 0)) return null;
    const hMin = kind === 'stack' || kind === 'ico' ? Math.max(c.minH, c.padVMin * 2 + c.icoMin + c.band) : c.minH;
    const rowsMax = Math.floor((H + g) / (hMin + g));
    if (rowsMax < 1) return null;
    const cMax = Math.max(1, Math.min(count, Math.floor((W + g) / (c.minW + g))));
    let best = null;
    for (let cols = 1; cols <= cMax; cols++) {
      const w = Math.min(c.maxW, (W - g * (cols - 1)) / cols);
      if (w < c.minW - 0.5) continue;
      const hMax = kind === 'row' ? c.maxH : Math.max(hMin, Math.min(c.maxH, w * c.aspect));
      const rTop = Math.min(rowsMax, Math.max(1, Math.ceil(count / cols)));
      for (let rows = 1; rows <= rTop; rows++) {
        const h = Math.min(hMax, (H - g * (rows - 1)) / rows);
        if (h < hMin - 0.5) continue;
        const art = ART[kind](c, w, h, word);
        if (kind === 'row' && art.ico < c.icoMin - 1e-6) continue;
        const pages = Math.max(1, Math.ceil(count / (rows * cols)));
        let better = !best || pages < best.pages;
        if (!better && pages === best.pages) {
          if (art.ico > best.ico + 1e-6) better = true;
          else if (art.ico > best.ico - 1e-6) {
            const used = cols * w + g * (cols - 1), bUsed = best.cols * best.w + g * (best.cols - 1);
            if (fill && used > bUsed + 1) better = true;
            else if ((!fill || used > bUsed - 1) && w * h > best.w * best.h + 1e-6) better = true;
          }
        }
        if (better) best = Object.assign({ kind, cols, rows, w, h, perPage: rows * cols, pages, icoGap: c.icoGap || 0 }, art);
      }
    }
    return best;
  }
  function plan(count, W, H, o) {
    o = o || {};
    const gate = o.gate || GATE;
    let fallback = null;
    for (const kind of (o.ladder || LADDER)) {
      const p = planRung(kind, count, W, H, !!o.fill, o.word);
      if (!p) continue;
      p.comfy = p.ico >= (gate[kind] || 0) - 1e-6;
      if (p.pages === 1 && p.comfy) return p;
      if (!fallback || p.pages < fallback.pages || (p.pages === fallback.pages && p.comfy && !fallback.comfy)) fallback = p;
    }
    return fallback;
  }
  function better(a, b) {
    if (!a) return false;
    if (!b) return true;
    if (a.pages !== b.pages) return a.pages < b.pages;
    if (!!a.comfy !== !!b.comfy) return !!a.comfy;
    if (ORDER[a.kind] !== ORDER[b.kind]) return ORDER[a.kind] < ORDER[b.kind];
    return a.ico > b.ico + 0.5;
  }
  function settled(p) { return !!p && p.pages === 1 && (p.kind === 'stack' || p.kind === 'ico') && p.comfy; }
  const _wordCache = new Map();
  const faceIn = (font, w) => { try { return !document.fonts || !document.fonts.check || document.fonts.check(font, w); } catch (e) { return true; } };
  let _ctx = null;
  function wordPx(names, ref) {
    const c = CFG.row;
    let cs = null;
    try { cs = ref && getComputedStyle(ref); } catch (e) {}
    if (!cs || !cs.fontFamily) return c.word;
    const font = (cs.fontStyle || 'normal') + ' ' + (cs.fontWeight || '400') + ' ' + c.fsMin + 'px ' + cs.fontFamily;
    try { if (!_ctx) _ctx = document.createElement('canvas').getContext('2d'); } catch (e) {}
    if (!_ctx) return c.word;
    let widest = 0;
    for (const name of names || []) for (const w of String(name || '').split(/\s+/)) {
      if (!w) continue;
      const k = font + '|' + w;
      let px = _wordCache.get(k);
      if (px == null) { _ctx.font = font; px = _ctx.measureText(w).width; if (faceIn(font, w)) _wordCache.set(k, px); }
      if (px > widest) widest = px;
    }
    return widest || c.word;
  }

  const VARS = ['--tf-cols', '--tf-cw', '--tf-row', '--tf-gap', '--tf-ico', '--tf-fs', '--tf-lh', '--tf-lines', '--tf-lblh', '--tf-pad', '--tf-icogap', '--tf-box'];
  function apply(el, p, box) {
    if (!el) return;
    if (!p) { VARS.forEach(v => el.style.removeProperty(v)); delete el.dataset.rung; delete el.dataset.tf; return; }
    const s = el.style;
    el.dataset.rung = p.kind;
    el.dataset.tf = (box ? Math.round(box.w) + 'x' + Math.round(box.h) + ' ' : '') + p.kind + ' ' + p.cols + 'c' + p.rows + 'r';
    s.setProperty('--tf-cols', String(p.cols));
    s.setProperty('--tf-cw', p.w.toFixed(2) + 'px');
    s.setProperty('--tf-row', p.h.toFixed(2) + 'px');
    s.setProperty('--tf-gap', GAP + 'px');
    s.setProperty('--tf-ico', p.ico.toFixed(2) + 'px');
    s.setProperty('--tf-fs', (p.fs || 10.5) + 'px');
    s.setProperty('--tf-lh', (p.lh || 12) + 'px');
    s.setProperty('--tf-lines', String(p.lines || 1));
    s.setProperty('--tf-lblh', (p.lblH || 0).toFixed(2) + 'px');
    s.setProperty('--tf-pad', p.padV.toFixed(2) + 'px ' + p.padH.toFixed(2) + 'px');
    s.setProperty('--tf-icogap', (p.kind === 'row' ? CFG.row.icoGap : p.icoGap) + 'px');
    s.setProperty('--tf-box', (box ? box.h : p.rows * p.h + (p.rows - 1) * GAP).toFixed(2) + 'px');
  }

  FM.tileFit = { CFG, LADDER, GATE, TAB_WORDS_GO, GAP, ORDER, plan, planRung, better, settled, apply, wordPx };
})();
