(function (FM) {
  'use strict';

  const line = (d, w) => '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + (w || 2.2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  const fill = d => '<path fill-rule="evenodd" d="' + d + '"/>';
  const soft = d => '<path d="' + d + '" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';
  const THINGS = [
    { key: 'media', name: 'Media' }, { key: 'text', name: 'Text' }, { key: 'shape', name: 'Shape' }, { key: 'sound', name: 'Audio' },
    { key: 'captions', name: 'Captions', said: 'Add captions', tab: 'object', tile: 'Captions',
      svg: fill('M4.6 4.7H16.4L21.8 10.1V17.2A2.1 2.1 0 0 1 19.7 19.3H4.6A2.1 2.1 0 0 1 2.5 17.2V6.8A2.1 2.1 0 0 1 4.6 4.7ZM5.8 11V13H11.2V11ZM12.9 11V13H18.4V11ZM5.8 14.6V16.6H8.8V14.6ZM10.5 14.6V16.6H18.4V14.6Z') },
    { key: 'sketch', name: 'Sketching', said: 'Draw a sketch', tab: 'object', tile: 'Sketching',
      svg: '<path d="M15.9 2.7A2 2 0 0 1 18.7 2.7L20.4 4.4A2 2 0 0 1 20.4 7.2L19 8.6L14.5 4.1Z"/><path d="M13.3 5.3L17.8 9.8L8.9 18.7L3.4 19.7L4.4 14.2Z"/>' + line('M12.4 20.5C14 17.9 15.4 22.2 17.1 20.1C18.1 18.9 19.3 19.2 20.8 19.6', 1.9) },
    { key: 'pen', name: 'Custom shape', said: 'Draw a custom shape', tab: 'object', tile: 'Custom shape',
      svg: '<rect x="2.3" y="15.2" width="6.5" height="6.5" rx="1.3"/><rect x="15.2" y="2.3" width="6.5" height="6.5" rx="1.3"/><circle cx="18.45" cy="17.6" r="2.1"/>' + line('M5.55 13.6C5.55 8.3 8.4 5.55 13.6 5.55') + line('M18.45 10.2V14.4', 1.8) },
    { key: 'camera', name: 'Camera', said: 'Add a camera', tab: 'object', tile: 'Camera',
      svg: fill('M4.4 5.9H12.8L16.8 9.9V16.1A2 2 0 0 1 14.8 18.1H4.4A2 2 0 0 1 2.4 16.1V7.9A2 2 0 0 1 4.4 5.9ZM5.3 10A1.5 1.5 0 1 0 8.3 10A1.5 1.5 0 1 0 5.3 10Z') + '<path d="M18.3 11.1L21.8 8.4V15.6L18.3 12.9Z" stroke="currentColor" stroke-width=".8" stroke-linejoin="round"/>' },
    { key: 'control', name: 'Controller', said: 'Add a controller', tab: 'object', tile: 'Controller',
      svg: line('M3.4 8.3V5.4A2 2 0 0 1 5.4 3.4H8.3M15.7 3.4H18.6A2 2 0 0 1 20.6 5.4V8.3M20.6 15.7V18.6A2 2 0 0 1 18.6 20.6H15.7M8.3 20.6H5.4A2 2 0 0 1 3.4 18.6V15.7', 2.3) + line('M12 8.4V15.6M8.4 12H15.6', 2.6) },
    { key: 'adjust', name: 'Adjustment', said: 'Add an adjustment', tab: 'object', tile: 'Adjustment',
      svg: '<circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3.6 12A8.4 8.4 0 0 0 20.4 12Z"/>' },
    { key: 'group', name: 'New group', said: 'Add a new group', tab: 'object', tile: 'New group',
      svg: fill('M4.5 4.4H8.7L11.2 7.1H17.4L21.5 11.2V17.6A2 2 0 0 1 19.5 19.6H4.5A2 2 0 0 1 2.5 17.6V6.4A2 2 0 0 1 4.5 4.4ZM11 10.2V12.4H8.8V14.4H11V16.6H13V14.4H15.2V12.4H13V10.2Z') },
    { key: 'element', name: 'Elements', said: 'Custom elements', tab: 'object', tile: 'Custom elements',
      svg: '<rect x="2.8" y="2.8" width="7.9" height="7.9" rx="1.8"/><rect x="13.3" y="2.8" width="7.9" height="7.9" rx="1.8"/><rect x="2.8" y="13.3" width="7.9" height="7.9" rx="1.8"/>' + line('M17.25 14.2V20.3M14.2 17.25H20.3', 2.5) },
    { key: 'template', name: 'Template', said: 'Templates', tab: 'template',
      svg: '<path d="M4.9 3H16.6L21 7.4V11H3V4.9A1.9 1.9 0 0 1 4.9 3ZM3 13H10.7V21H4.9A1.9 1.9 0 0 1 3 19.1ZM12.7 13H21V19.1A1.9 1.9 0 0 1 19.1 21H12.7Z"/>' },
    { key: 'sfx', name: 'Sound effects', said: 'Sound effects', tab: 'audio', tile: 'Sound effects',
      svg: '<path d="M3.9 8.7H7.2L12.5 4.2V19.8L7.2 15.3H3.9A1.5 1.5 0 0 1 2.4 13.8V10.2A1.5 1.5 0 0 1 3.9 8.7Z"/>' + line('M15.5 9A4.4 4.4 0 0 1 15.5 15M18.3 6A8.7 8.7 0 0 1 18.3 18', 2.1) },
    { key: 'voice', name: 'Voice', said: 'Record your voice', tab: 'audio', tile: 'Record voice…',
      svg: '<rect x="8.1" y="2.2" width="7.8" height="12" rx="3.9"/>' + line('M4.9 11.3A7.1 7.1 0 0 0 19.1 11.3M12 18.6V21.4M8.6 21.6H15.4', 2.1) },
    { key: 'ask', name: 'Ask & edit', said: 'Ask & edit', tab: 'media', tile: 'Ask & edit',
      svg: fill('M12 3.7C6.6 3.7 2.3 7.1 2.3 11.5C2.3 13.6 3.3 15.5 4.9 16.8L4 20.8L8.3 18.9C9.5 19.2 10.7 19.3 12 19.3C17.4 19.3 21.7 15.9 21.7 11.5C21.7 7.1 17.4 3.7 12 3.7ZM6.5 11.5A1.35 1.35 0 1 0 9.2 11.5A1.35 1.35 0 1 0 6.5 11.5ZM10.65 11.5A1.35 1.35 0 1 0 13.35 11.5A1.35 1.35 0 1 0 10.65 11.5ZM14.8 11.5A1.35 1.35 0 1 0 17.5 11.5A1.35 1.35 0 1 0 14.8 11.5Z') },
    { key: 'paste', name: 'Paste', said: 'Paste', run: paste, off: () => !(FM.clipboard && FM.clipboard.length),
      svg: fill('M5.6 4.1H6.9V6.4A2 2 0 0 0 8.9 8.4H15.1A2 2 0 0 0 17.1 6.4V4.1H18.4A2 2 0 0 1 20.4 6.1V19.7A2 2 0 0 1 18.4 21.7H5.6A2 2 0 0 1 3.6 19.7V6.1A2 2 0 0 1 5.6 4.1ZM7.3 11.6V13.6H16.7V11.6ZM7.3 15.5V17.5H13.3V15.5Z') + '<path d="M9.7 2H14.3A1.3 1.3 0 0 1 15.6 3.3V5.6A1.3 1.3 0 0 1 14.3 6.9H9.7A1.3 1.3 0 0 1 8.4 5.6V3.3A1.3 1.3 0 0 1 9.7 2Z"/>' },
    { key: 'square', name: 'Square', said: 'Add a square', tab: 'shape', tile: 'Square', svg: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="2.6"/>' },
    { key: 'circle', name: 'Circle', said: 'Add a circle', tab: 'shape', tile: 'Ellipse', svg: '<circle cx="12" cy="12" r="9.2"/>' },
    { key: 'star', name: 'Star', said: 'Add a star', tab: 'shape', tile: 'Star', svg: soft('M12 3L14.7 8.9L21.1 9.7L16.4 14.1L17.6 20.4L12 17.3L6.4 20.4L7.6 14.1L2.9 9.7L9.3 8.9Z') },
    { key: 'arrow', name: 'Arrow', said: 'Add an arrow', tab: 'shape', tile: 'Arrow', svg: soft('M3.3 9.4H12.3V4.9L20.7 12L12.3 19.1V14.6H3.3Z') },
    { key: 'triangle', name: 'Triangle', said: 'Add a triangle', tab: 'shape', tile: 'Triangle', svg: soft('M12 4L20.8 19.4H3.2Z') },
    { key: 'heart', name: 'Heart', said: 'Add a heart', tab: 'shape', tile: 'Heart', svg: soft('M12 20.1C7.4 16.8 3.5 13.5 3.5 9.3C3.5 6.5 5.6 4.6 8 4.6C9.7 4.6 11.2 5.5 12 7.1C12.8 5.5 14.3 4.6 16 4.6C18.4 4.6 20.5 6.5 20.5 9.3C20.5 13.5 16.6 16.8 12 20.1Z') },
    { key: 'line', name: 'Line', said: 'Add a line', tab: 'shape', tile: 'Line', svg: line('M4.4 19.6L19.6 4.4', 3) },
    { key: 'import', name: 'Import audio', said: 'Import audio', tab: 'audio', tile: 'Import audio', svg: line('M12 3.2V13.6M7.5 9.3L12 13.8L16.5 9.3', 2.4) + line('M3.5 14.6V18.3A2.3 2.3 0 0 0 5.8 20.6H18.2A2.3 2.3 0 0 0 20.5 18.3V14.6', 2.4) },
  ];
  const START = ['media', 'text', 'shape', 'sound'], SLOTS = START.length;
  function thing(key) {
    const t = THINGS.find(x => x.key === key), own = (FM._addMarks || []).find(m => m.key === key);
    return !t || (!own && !t.svg) ? null : own ? Object.assign({}, t, own, { svg: '<path ' + own.art + '/>' }) : t;
  }
  function keys() {
    const got = FM.settings && FM.settings.get ? FM.settings.get('quickAdd') : null, out = [];
    for (let i = 0; i < SLOTS; i++) {
      const k = Array.isArray(got) ? got[i] : START[i];
      out.push(thing(k) && out.indexOf(k) < 0 ? k : null);
    }
    return out.map((k, i) => k || [START[i]].concat(START).find(s => out.indexOf(s) < 0 && (out[i] = s)));
  }
  const four = () => keys().map(thing).filter(Boolean);
  const isStart = () => keys().join() === START.join();

  function keep(list) {
    if (FM.settings && FM.settings.set) FM.settings.set('quickAdd', list && list.join() !== START.join() ? list.slice() : null);
    if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
  }
  function put(place, key) {
    const now = keys(), was = now.indexOf(key);
    if (!thing(key) || !(place >= 0 && place < SLOTS) || was === place) return false;
    if (was >= 0) now[was] = now[place];
    now[place] = key;
    keep(now);
    return true;
  }
  function reset() { if (isStart()) return false; keep(null); return true; }

  function paste() {
    if (!(FM.clipboard && FM.clipboard.length)) { if (FM.toast) FM.toast('Nothing to paste', 1400); return; }
    if (FM.pasteClipboard) FM.pasteClipboard();
  }
  function paint() {
    document.querySelectorAll('.tl-add-mark[data-k="paste"]').forEach(b => dim(b, thing('paste')));
  }
  function dim(b, t) { if (t && t.off && t.off()) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }
  const phone = () => !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
  const here = () => phone() && !!(FM._fullLook && FM._fullLook());
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const art = inner => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.6v12.8M5.6 12h12.8"/></svg>';
  let sheet = null;
  function draw(popped) {
    const now = keys(), at = sheet.at;
    sheet.places.forEach((b, i) => {
      const t = thing(now[i]), on = i === at;
      if (b.dataset.k !== t.key) { b.innerHTML = art(t.svg); b.dataset.k = t.key; }
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
      b.setAttribute('aria-label', 'Place ' + (i + 1) + ': ' + t.name);
      b.classList.remove('pop');
      if (popped && popped.indexOf(i) >= 0) { void b.offsetWidth; b.classList.add('pop'); }
    });
    sheet.tiles.forEach(b => {
      const i = now.indexOf(b.dataset.k), c = (i < 0 ? at : i) + 1;
      b.className = 'qa-it qa-c' + c + (i === at ? ' on' : ''); b.setAttribute('aria-pressed', String(i >= 0));
    });
    sheet.reset.classList.toggle('qa-gone', isStart()); sheet.reset.disabled = isStart();
  }
  const pick = i => { sheet.at = i; draw(); };

  function open(at) {
    if (sheet && sheet.over.isConnected) { pick(at >= 0 && at < SLOTS ? at : sheet.at); return; }
    close();
    document.querySelectorAll('.ps-overlay').forEach(o => o.remove());
    const over = el('div', 'ps-overlay ps2-overlay qa-over'), card = el('div', 'qa open');
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Shortcuts');
    const grab = el('div', 'qa-grab'); grab.setAttribute('aria-hidden', 'true');
    const row = el('div', 'qa-row'), plus = el('span', 'qa-plus'), places = el('div', 'qa-places'), grid = el('div', 'qa-grid'), foot = el('div', 'qa-foot'), back = el('button', 'qa-reset', 'Reset');
    plus.innerHTML = PLUS; back.type = 'button';
    places.setAttribute('role', 'radiogroup'); places.setAttribute('aria-label', 'Places');
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Icons');
    for (let i = 0; i < SLOTS; i++) {
      const b = el('button', 'qa-place qa-c' + (i + 1)); b.type = 'button'; b.setAttribute('role', 'radio');
      b.addEventListener('click', () => pick(i));
      places.appendChild(b);
    }
    THINGS.forEach(x => {
      const t = thing(x.key); if (!t) return;
      const b = el('button', 'qa-it'); b.type = 'button'; b.dataset.k = t.key;
      b.innerHTML = art(t.svg); b.appendChild(el('span', 'qa-name', t.name));
      b.addEventListener('click', () => {
        const was = keys().indexOf(t.key);
        if (put(sheet.at, t.key)) draw(was < 0 ? [sheet.at] : [sheet.at, was]);
      });
      grid.appendChild(b);
    });
    back.addEventListener('click', () => { if (reset()) draw([0, 1, 2, 3]); });
    row.append(plus, places); foot.appendChild(back); card.append(grab, row, grid, foot); over.appendChild(card);
    over.addEventListener('pointerdown', e => { if (e.target === over) close(); });
    sheet = { over: over, card: card, places: Array.from(places.children), tiles: Array.from(grid.children), reset: back, at: at >= 0 && at < SLOTS ? at : 0, back: document.activeElement };
    draw();
    document.body.appendChild(over);
    if (FM.mobile && FM.mobile.swipeDown) FM.mobile.swipeDown(card, grab, away, () => card);
    window.addEventListener('keydown', onKey, true); window.addEventListener('resize', onSize);
    sheet.places[sheet.at].focus({ preventScroll: true });
  }
  function close() {
    if (!sheet) return;
    const s = sheet; sheet = null;
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', onSize);
    s.over.remove();
    if (s.back && s.back.isConnected && s.back !== document.body && s.back.focus) s.back.focus({ preventScroll: true });
  }
  function away() {
    if (!sheet) return;
    const s = sheet, still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { close(); return; }
    s.over.style.pointerEvents = 'none'; s.over.classList.add('qa-out');
    setTimeout(() => { if (sheet === s) close(); }, 190);
  }
  const onSize = () => { if (!phone()) close(); };
  function onKey(e) {
    if (!sheet.over.isConnected) { close(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    const i = sheet.places.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (i >= 0 && step) { e.preventDefault(); e.stopPropagation(); pick((i + step + SLOTS) % SLOTS); sheet.places[sheet.at].focus({ preventScroll: true }); return; }
    if (e.key === 'Tab') {
      const all = [sheet.places[sheet.at]].concat(sheet.tiles, sheet.reset.disabled ? [] : [sheet.reset]), n = all.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation(); all[(n + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      return;
    }
    e.stopPropagation();
  }
  function door(done) {
    const b = el('button', 'am-quick'), marks = el('span', 'am-quick-marks'); b.type = 'button';
    marks.setAttribute('aria-hidden', 'true');
    four().forEach((t, i) => { const m = el('span', 'qa-c' + (i + 1)); m.innerHTML = art(t.svg); marks.appendChild(m); });
    b.append(el('span', 'am-quick-name', 'Shortcuts'), marks);
    b.addEventListener('click', () => { if (done) done(); open(0); });
    return b;
  }

  FM.quickAdd = {
    four: four, keys: keys, put: put, reset: reset, isStart: isStart, things: () => THINGS.map(t => thing(t.key)).filter(Boolean), dim: dim, paint: paint,
    here: here, open: open, close: close, isOpen: () => !!sheet && sheet.over.isConnected, door: door, SLOTS: SLOTS,
  };
})(window.FM);
