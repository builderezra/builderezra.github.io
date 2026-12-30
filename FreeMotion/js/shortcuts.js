window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const ADD_TABS_ROW = ['1 to 5', 'Nothing selected: Add menu → Elements · Shape · Media · Audio · Template'];
  const ADD_INSTANT_ROW = ['⇧ 1 / 2 / 3 / 4', 'Add Text · Captions · Sketching · Custom shape'];
  function addMenuRow(row) {
    if (row === ADD_TABS_ROW) {
      const labels = (FM._tabLabels ? FM._tabLabels() : []).slice(0, 5);
      return labels.length ? ['1 to ' + labels.length, 'Nothing selected: Add menu → ' + labels.join(' · ')] : row;
    }
    if (row === ADD_INSTANT_ROW) {
      const labels = (FM._instantLabels ? FM._instantLabels() : []).slice(0, 4);
      return labels.length ? ['⇧ ' + labels.map((l, i) => i + 1).join(' / '), 'Add ' + labels.join(' · ')] : row;
    }
    return row;
  }
  const SHORTCUTS = [
    ['Space', 'Play / pause'],
    ADD_TABS_ROW,
    ADD_INSTANT_ROW,
    ['1 to 9', 'Layer selected: open that panel card'],
    ['← / →', 'Nudge selected layer  (Shift = 10px)'],
    ['↑ / ↓', 'Nudge selected layer vertically'],
    [', / .', 'Step one frame back / forward'],
    ['Home / End', 'Jump to start / end'],
    ['⇧ + Home / End', 'Send the add marker to the top / bottom'],
    ['[ / ]', 'Set loop region in / out  (\\ clears)'],
    ['M', 'Add or remove a benchmark at the playhead'],
    ['+ / −', 'Zoom timeline in / out'],
    ['A', 'Cut away the left of the clip at the playhead · off the clip: bring it left to the playhead'],
    ['S', 'Split clip at playhead · off the clip: extend it to the playhead'],
    ['D', 'Cut away the right of the clip at the playhead · off the clip: bring it right to the playhead'],
    ['Delete / Backspace', 'Delete selected layer'],
    ['⌘/Ctrl + D', 'Duplicate selected layer'],
    ['⌘/Ctrl + C / V', 'Copy / paste layer(s)'],
    ['⌘/Ctrl + A', 'Select all layers'],
    ['⌘/Ctrl + Z', 'Undo'],
    ['⌘/Ctrl + ⇧ + Z', 'Redo'],
    ['⌘/Ctrl + Y', 'Redo'],
    ['Tab / ⇧Tab', 'Select next / previous layer'],
    ['Esc', 'Go back a page (sub-menu → grid → deselect)'],
    ['?', 'Show / hide this help'],
  ];
  const TIPS = [
    ['Right-click timeline', 'Add camera, adjustment layer, controller, or sample'],
    ['Select camera, drag', 'Pan the whole scene'],
    ['Select camera, scroll', 'Zoom around the cursor'],
    ['Drag layer / handles', 'Move, or scale & rotate from the corners'],
    ['Effects panel', 'Add · animate ◆ · toggle · reorder · swipe-left to delete'],
    ['Click off the panel (PC)', 'Step back / close the open menu'],
    ['Double-click clip', 'Open it in the inspector'],
  ];
  let overlay;
  function section(card, title, pairs, keyClass) {
    const lbl = document.createElement('div'); lbl.className = 'shortcuts-sub'; lbl.textContent = title; card.appendChild(lbl);
    const list = document.createElement('div'); list.className = 'shortcuts-list';
    pairs.forEach(pair => {
      const row = document.createElement('div'); row.className = 'shortcut-row';
      const key = document.createElement('span'); key.className = keyClass; key.textContent = pair[0];
      const desc = document.createElement('span'); desc.className = 'shortcut-desc'; desc.textContent = pair[1];
      row.append(key, desc); list.appendChild(row);
    });
    card.appendChild(list);
  }
  function build() {
    overlay = document.createElement('div'); overlay.id = 'shortcuts-overlay'; overlay.className = 'hidden';
    const card = document.createElement('div'); card.className = 'shortcuts-card';
    const h = document.createElement('div'); h.className = 'shortcuts-title'; h.textContent = 'Shortcuts / tips';
    card.appendChild(h);
    const scroll = document.createElement('div'); scroll.className = 'shortcuts-scroll';
    const cols = document.createElement('div'); cols.className = 'shortcuts-cols';
    section(cols, 'Keyboard', SHORTCUTS.map(addMenuRow), 'shortcut-key');
    section(cols, 'Mouse / stage', TIPS, 'shortcut-key wide');
    scroll.appendChild(cols);
    card.appendChild(scroll);
    const row = document.createElement('div'); row.className = 'shortcuts-foot';
    const tut = document.createElement('button'); tut.className = 'btn shortcuts-tut'; tut.type = 'button';
    tut.textContent = 'Tutorials';
    tut.addEventListener('click', () => {
      FM.shortcuts.hide({ now: true });
      if (FM.settings && FM.settings.isOpen && FM.settings.isOpen()) FM.settings.close({ handBack: false });
      if (FM.home && FM.home.open) FM.home.open();
      setTimeout(() => {
        const b = document.querySelector('#home-screen .hm-tab[data-tab="tutorials"]');
        if (b) b.click();
      }, 0);
    });
    const close = document.createElement('button'); close.className = 'btn'; close.textContent = 'Close';
    close.addEventListener('click', () => FM.shortcuts.hide());
    row.append(tut, close);
    card.appendChild(row);
    overlay.appendChild(card);
    let downOnOverlay = false;
    overlay.addEventListener('pointerdown', (e) => { downOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', (e) => { if (e.target === overlay && downOnOverlay) FM.shortcuts.hide(); downOnOverlay = false; });
    document.body.appendChild(overlay);
    if (FM.panelSize) sizer = FM.panelSize.attach(card, { key: 'shortcuts', name: 'Shortcuts', button: helpButton, parts: () => [scroll, row] });
  }
  let sizer = null, folding = null;
  function overPanel() {
    return !!((FM.home && FM.home.isOpen && FM.home.isOpen()) || (FM.settings && FM.settings.isOpen && FM.settings.isOpen()));
  }
  function helpButton() {
    if (overPanel()) return null;
    const phone = window.matchMedia('(max-width: 700px)').matches;
    for (const id of (phone ? ['m-help', 'btn-help'] : ['btn-help', 'm-help'])) {
      const b = document.getElementById(id);
      if (b && b.getBoundingClientRect().width > 0) return b;
    }
    return null;
  }
  let popCleanup = null;
  function popOpen() {
    if (popCleanup) { popCleanup(); popCleanup = null; }
    if (overPanel()) return;
    const card = overlay && overlay.querySelector('.shortcuts-card');
    const btn = document.getElementById('btn-help');
    const onHome = overPanel();
    if (card && btn && FM.popFrom && !onHome) popCleanup = FM.popFrom(card, btn);
  }
  let backTo = null;
  function takeFocus() {
    const at = document.activeElement, card = overlay.querySelector('.shortcuts-card');
    if (at && at !== document.body && !overlay.contains(at)) backTo = at;
    card.tabIndex = -1; card.style.outline = 'none'; card.focus({ preventScroll: true });
  }
  function popShut() {
    if (popCleanup) { popCleanup(); popCleanup = null; }
    const at = document.activeElement, to = backTo; backTo = null;
    if (to && to.isConnected && (!at || at === document.body || overlay.contains(at))) to.focus({ preventScroll: true });
  }
  const WIDE_COLS = [
    ['Play and move around', [0, 6, 7, 9, 10, 11, 23, 24]],
    ['Layers and clips', [3, 4, 5, 12, 13, 14, 15, 22]],
    ['Add, copy and undo', [1, 2, 8, 16, 17, 18, 19, 20, 21]],
  ];
  const WIDE_JOIN = { '/': true, '+': true, to: true };
  function wideCaps(keys) {
    const t = String(keys || '').trim().split(/\s+/).filter(Boolean);
    const out = [];
    t.forEach((s, i) => {
      const prev = out[out.length - 1];
      if (WIDE_JOIN[s] && prev && prev.cap && i < t.length - 1) out.push({ join: s });
      else out.push({ cap: s });
    });
    return out;
  }
  function wideEl(tag, cls, text) {
    const e = document.createElement(tag);
    e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function wideRow(pair) {
    const row = wideEl('div', 'sc-row');
    const keys = wideEl('span', 'sc-keys');
    const parts = wideCaps(pair[0]);
    parts.forEach(p => keys.appendChild(p.cap ? wideEl('kbd', 'sc-cap', p.cap) : wideEl('span', 'sc-join', p.join)));
    if (parts.length > 3 && parts.slice(1).every((p, i) => (i % 2 ? p.join === '/' : /^\d$/.test(p.cap || '')))) keys.classList.add('sc-keys-list');
    row.append(keys, wideEl('span', 'sc-desc', pair[1]));
    return row;
  }
  function wideGrid() {
    const g = wideEl('div', 'sc-grid');
    g.hidden = true;
    const pairs = [wideEl('div', 'sc-pair sc-pair-0'), wideEl('div', 'sc-pair sc-pair-1')];
    g.append(wideEl('div', 'sc-over sc-over-keys', 'Keyboard'), pairs[0], pairs[1]);
    const rows = SHORTCUTS.map(addMenuRow), placed = {};
    WIDE_COLS.forEach(c => c[1].forEach(i => { placed[i] = true; }));
    const spare = rows.map((r, i) => i).filter(i => !placed[i]);
    WIDE_COLS.forEach((c, n) => {
      const col = wideEl('div', 'sc-col sc-col-' + n);
      col.appendChild(wideEl('div', 'sc-head', c[0]));
      c[1].concat(n === WIDE_COLS.length - 1 ? spare : []).forEach(i => { if (rows[i]) col.appendChild(wideRow(rows[i])); });
      pairs[n < 2 ? 0 : 1].appendChild(col);
    });
    const tips = wideEl('div', 'sc-tips');
    const blank = wideEl('div', 'sc-head');
    blank.setAttribute('aria-hidden', 'true');
    tips.appendChild(blank);
    TIPS.forEach(t => {
      const tip = wideEl('div', 'sc-tip');
      tip.append(wideEl('span', 'sc-tip-k', t[0]), wideEl('span', 'sc-tip-d', t[1]));
      tips.appendChild(tip);
    });
    pairs[1].append(wideEl('div', 'sc-over sc-over-tips', 'Mouse / stage'), tips);
    return g;
  }
  function wideSync() {
    const card = overlay && overlay.querySelector('.shortcuts-card');
    const scroll = card && card.querySelector('.shortcuts-scroll');
    if (!card || !scroll) return;
    const onHome = !!(FM.home && FM.home.isOpen && FM.home.isOpen());
    const want = !onHome && !!(FM._fullLook && FM._fullLook()) && window.matchMedia('(min-width: 701px)').matches;
    scroll.querySelectorAll(':scope > .sc-grid').forEach(g => g.remove());
    card.classList.toggle('sc-wide', want);
    if (want) scroll.appendChild(wideGrid());
  }
  const WIDE_TAIL = '<svg viewBox="0 0 12 9" display="none" aria-hidden="true" focusable="false"><path class="sc-tail-fill" d="M0 9V7.5L4.6 2.1Q6 .4 7.4 2.1L12 7.5V9z"/><path class="sc-tail-line" d="M0 7.5 4.6 2.1Q6 .4 7.4 2.1L12 7.5"/></svg>';
  function wideTail() {
    const card = overlay && overlay.querySelector('.shortcuts-card');
    const tail = card && card.classList.contains('sc-wide') ? card._popTail : null;
    if (!tail || tail.classList.contains('sc-tail')) return;
    tail.classList.add('sc-tail');
    tail.innerHTML = WIDE_TAIL;
  }
  function shut(now) {
    if (!overlay) return;
    if (folding) { if (now) folding.finish(); return; }
    if (!now && sizer && sizer.isBig() && !overlay.classList.contains('hidden')) {
      overlay.classList.add('pb-closing');
      folding = sizer.fold(() => {
        folding = null;
        overlay.classList.remove('pb-closing');
        overlay.classList.add('hidden');
        popShut();
      });
      return;
    }
    overlay.classList.add('hidden');
    popShut();
  }
  function open() {
    if (FM.notepad && FM.notepad.aside) FM.notepad.aside();
    if (!overlay) build();
    if (folding) folding.finish();
    wideSync();
    overlay.classList.remove('hidden');
    if (sizer) sizer.sync();
    popOpen();
    wideTail();
    if (sizer) sizer.refresh();
    takeFocus();
  }

  FM.shortcuts = {
    isOpen() { return !!overlay && !overlay.classList.contains('hidden') && !overlay.classList.contains('pb-closing'); },
    toggle() { if (FM.shortcuts.isOpen()) shut(false); else open(); },
    show() { open(); },
    hide(o) { shut(!!(o && o.now)); },
  };
})(window.FM);
