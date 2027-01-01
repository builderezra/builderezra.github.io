window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const KEY = 'fm.settings';
  const DEFAULTS = {
    sort: 'date',
    theme: 'glass',
    demoMode: false,
    showTouches: false,
    systemFonts: true,
    layerDuration: 5,
    shapeColor: 'random',
    homeLight: true,
    playbackQuality: 'auto',
    layout: 'studio',
    collabLabs: true,
    collabCursors: true,
    collabSelections: true,
    collabCodesOnly: false,
    addMenuGrow: true,
    sharpTop: false,
    newLook: 'cutline',
    oldColours: false,
    settingsRev: 3,
    simpleTransitionExtras: true,
    oldShapes: false,
    quickAdd: null,
    recMuch: 100,
    recPace: 0,
  };
  const DURATIONS = [0.5, 1, 2, 3, 5, 10, 15];
  const REC_MUCH = [10, 25, 50, 75, 100, 150, 200, 300], REC_PACES = [0, 0.25, 0.5, 0.75, 1, 1.5, 2];
  let state = Object.assign({}, DEFAULTS);
  const listeners = [];

  function load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    state = Object.assign({}, DEFAULTS);
    if (FM.newLook && FM.newLook.chosen) state.newLook = FM.newLook.chosen(saved && typeof saved === 'object' ? saved : null);
    if (saved && typeof saved === 'object') {
      if (saved.sort === 'name' || saved.sort === 'date') state.sort = saved.sort;
      if (['auto', 'smooth', 'detail'].indexOf(saved.playbackQuality) >= 0) state.playbackQuality = saved.playbackQuality;
      ['demoMode', 'showTouches', 'systemFonts', 'homeLight', 'collabLabs', 'collabCursors', 'collabSelections', 'collabCodesOnly', 'addMenuGrow', 'oldShapes'].forEach(k => { if (typeof saved[k] === 'boolean') state[k] = saved[k]; });
      if (typeof saved.simpleTransitionExtras === 'boolean') state.simpleTransitionExtras = saved.simpleTransitionExtras;
      if (typeof saved.sharpTop === 'boolean') state.sharpTop = saved.sharpTop;
      if (saved.oldColours === true) state.oldColours = true;
      if (Array.isArray(saved.quickAdd) && saved.quickAdd.length === 4 && saved.quickAdd.every(k => typeof k === 'string' && k.length < 20)) state.quickAdd = saved.quickAdd.slice();
      if (+saved.recMuch >= 10 && +saved.recMuch <= 300) state.recMuch = Math.round(+saved.recMuch);
      if (REC_PACES.indexOf(saved.recPace) > 0) state.recPace = saved.recPace;
      const d = +saved.layerDuration;
      if (isFinite(d) && d > 0 && d <= 60) state.layerDuration = d;
      if (!(saved.settingsRev >= 2)) state.addMenuGrow = DEFAULTS.addMenuGrow;
      if (saved.shapeColor === 'random' || /^#[0-9a-f]{6}$/i.test(String(saved.shapeColor || ''))) {
        state.shapeColor = saved.shapeColor === 'random' ? 'random' : String(saved.shapeColor).toLowerCase();
      }
    }
    return state;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function apply() {
    document.documentElement.setAttribute('data-theme', 'glass');
    document.body.classList.toggle('demo-mode', !!state.demoMode);
    document.documentElement.setAttribute('data-home', state.homeLight ? 'light' : 'dark');
    touchRipples(state.showTouches);
    if (FM.sharpTop && FM.sharpTop.apply) { try { FM.sharpTop.apply(); } catch (e) {} }
    if (FM.newLook && FM.newLook.apply) { try { FM.newLook.apply(); } catch (e) {} }
    if (FM.collab && FM.collab.ui) { try { FM.collab.ui.syncLabs(); } catch (e) {} }
    listeners.forEach(fn => { try { fn(state); } catch (e) {} });
  }
  let rippleBound = false;
  function onPointerDown(e) {
    const r = document.createElement('div');
    r.className = 'touch-ripple';
    r.style.left = e.clientX + 'px';
    r.style.top = e.clientY + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 620);
  }
  function touchRipples(on) {
    if (on && !rippleBound) { document.addEventListener('pointerdown', onPointerDown, true); rippleBound = true; }
    else if (!on && rippleBound) { document.removeEventListener('pointerdown', onPointerDown, true); rippleBound = false; }
  }
  function el(tag, cls, text) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function group(...kids) { const g = el('div', 'set-group'); kids.forEach(k => k && g.appendChild(k)); return g; }
  function switchRow(label, hint, get, toggle) {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', label));
    if (hint) txt.appendChild(el('div', 'set-hint', hint));
    const sw = el('button', 'set-switch');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    const sync = () => { const on = !!get(); sw.classList.toggle('on', on); sw.setAttribute('aria-checked', on ? 'true' : 'false'); };
    row._fmSync = sync;
    sw.setAttribute('aria-label', label);
    sw.appendChild(el('span', 'set-knob'));
    sw.addEventListener('click', () => { const r = toggle(); sync(); if (r && typeof r.then === 'function') r.then(sync, sync); });
    sync();
    row.appendChild(txt); row.appendChild(sw);
    return row;
  }

  function toggleRow(label, hint, key) {
    return switchRow(label, hint, () => state[key], () => { state[key] = !state[key]; save(); apply(); });
  }

  function segmentRow(label, key, options, after) {
    const row = el('div', 'set-row');
    row.appendChild(el('div', 'set-label', label));
    const seg = el('div', 'set-seg');
    options.forEach(o => {
      const b = el('button', 'set-segbtn' + (state[key] === o.value ? ' on' : ''), o.label);
      b.type = 'button';
      b.setAttribute('aria-pressed', state[key] === o.value ? 'true' : 'false');
      b.addEventListener('click', () => {
        state[key] = o.value; save();
        seg.querySelectorAll('.set-segbtn').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        apply();
        if (after) after();
      });
      seg.appendChild(b);
    });
    row._fmSync = () => seg.querySelectorAll('.set-segbtn').forEach((x, i) => { const on = state[key] === options[i].value; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    row.appendChild(seg);
    return row;
  }
  FM.backupEverything = async function () {
    if (!FM.storage || !FM.storage.backupAll) return null;
    if (FM.toast) FM.toast('Packing up your projects…', 4000);
    let r = null;
    try {
      r = await FM.storage.backupAll(null);
    } catch (e) { r = { ok: false, reason: 'The backup could not be written.' }; }
    if (!r || !r.ok) { if (FM.toast) FM.toast((r && r.reason) || 'The backup could not be written.', 6000); return; }
    const miss = (r.notIncluded && r.notIncluded.media) || [];
    const missingFonts = (r.notIncluded && r.notIncluded.fonts) || [];
    const mb = Math.round((r.bytes || 0) / 1048576);
    const nd = r.drafts || 0, np = r.count - nd;
    let msg = 'Backed up ' + np + (np === 1 ? ' project' : ' projects') + (nd ? ' and ' + nd + (nd === 1 ? ' draft' : ' drafts') : '') + ' (' + (mb >= 1 ? mb + ' MB' : 'under 1 MB') + ').';
    const left = FM.storage._backupLeftOut(r);
    if (left) msg += ' ' + left;
    const big = miss.filter(m => !m.missing), gone = miss.filter(m => m.missing);
    if (big.length) {
      const names = big.slice(0, 3).map(m => m.file + ' (' + m.mb + ' MB)').join(', ');
      msg += ' ' + big.length + (big.length === 1 ? ' clip was' : ' clips were') + ' too big to include: ' + names + (big.length > 3 ? ' and more' : '') + '.';
    }
    if (gone.length) {
      const names = gone.slice(0, 3).map(m => m.file + ' in ' + m.project).join(', ');
      msg += ' ' + gone.length + (gone.length === 1 ? ' clip has' : ' clips have') + ' no footage stored on this device, so the file has none either: ' + names + (gone.length > 3 ? ' and more' : '') + '.';
    }
    if (missingFonts.length) {
      const names = missingFonts.slice(0, 3).map(f => f.name + ' in ' + f.project).join(', ');
      msg += ' ' + missingFonts.length + (missingFonts.length === 1 ? ' custom font is' : ' custom fonts are') + ' not in this backup: ' + names + (missingFonts.length > 3 ? ' and more' : '') + '. Text may use a fallback after restore.';
    }
    if (miss.length || missingFonts.length || left) msg += ' Everything else is in the file.';
    if (FM.toast) FM.toast(msg, miss.length || missingFonts.length || left ? 12000 : 6000);
    return r;
  };
  function stayRow(label, hint, btnLabel, fn, after) {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', label));
    const h = hint ? el('div', 'set-hint', hint) : null;
    if (h) txt.appendChild(h);
    const b = el('button', 'set-action', btnLabel);
    b.type = 'button';
    b.addEventListener('click', () => {
      const wasLive = !!(FM.collab && FM.collab.active);
      let seen = false;
      const mo = new MutationObserver(() => {
        const up = document.body.classList.contains('collab-card-open');
        if (up) { seen = true; return; }
        if (!seen) return;
        mo.disconnect();
        if (!wasLive && FM.collab && FM.collab.active) { FM.settings.close({ handBack: false }); return; }
        if (after) after(h);
      });
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      seen = document.body.classList.contains('collab-card-open');
      fn();
      if (document.body.classList.contains('collab-card-open')) seen = true;
    });
    row.appendChild(txt); row.appendChild(b);
    return row;
  }
  function actionRow(label, hint, btnLabel, fn, tone, keepOpen) {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', label));
    if (hint) txt.appendChild(el('div', 'set-hint', hint));
    const b = el('button', 'set-action' + (tone ? ' ' + tone : ''), btnLabel);
    b.type = 'button';
    b.addEventListener('click', () => { if (!keepOpen) FM.settings.close({ handBack: false }); fn(); });
    row.appendChild(txt); row.appendChild(b);
    return row;
  }
  function clearRow(label, describe, count, doClear) {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', label));
    const hint = el('div', 'set-hint');
    txt.appendChild(hint);
    const b = el('button', 'set-action danger', 'Clear');
    b.type = 'button';
    b.setAttribute('aria-label', 'Clear ' + label.toLowerCase());
    const sync = () => {
      const n = count();
      hint.textContent = describe(n);
      b.disabled = !n;
    };
    b.addEventListener('click', async () => {
      const n = count();
      if (!n || !await FM.ask({ title: 'Clear ' + label.toLowerCase(), message: describe(n) + '\n\nForget them? Projects already using a file keep it. This only clears the list.', ok: 'Clear', danger: true })) return;
      doClear();
      sync();
      row.dispatchEvent(new Event('change', { bubbles: true }));
    });
    sync();
    row.appendChild(txt); row.appendChild(b);
    return row;
  }

  function selectRow(label, hint, key, values, fmt) {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', label));
    if (hint) txt.appendChild(el('div', 'set-hint', hint));
    const sel = el('select', 'set-select');
    sel.setAttribute('aria-label', label);
    values.forEach(v => { const o = document.createElement('option'); o.value = String(v); o.textContent = fmt(v); if (v === state[key]) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', () => { state[key] = +sel.value; save(); apply(); });
    row.appendChild(txt); row.appendChild(sel);
    return row;
  }
  function recorded(key, label, values, fmt) {
    if (!FM.perform || (FM.fullEditor && !FM.fullEditor())) return null;
    const row = selectRow(label, '', key, values.indexOf(state[key]) >= 0 ? values : values.concat(state[key]).sort((a, b) => a - b), fmt);
    row.querySelector('select').addEventListener('change', () => FM.perform.shown()); return row;
  }
  function shapeColorRow() {
    const row = el('div', 'set-row');
    const txt = el('div', 'set-rowtext');
    txt.appendChild(el('div', 'set-label', 'Default shape colour'));

    const wrap = el('div', 'set-colorwrap');
    const input = el('input', 'set-color');
    input.type = 'color';
    input.setAttribute('aria-label', 'Default shape colour');
    const rnd = el('button', 'set-segbtn set-color-rnd', 'Random');
    rnd.type = 'button';

    const sync = () => {
      const isRnd = state.shapeColor === 'random';
      wrap.classList.toggle('is-random', isRnd);
      input.value = isRnd ? '#29d9bb' : state.shapeColor;
      rnd.classList.toggle('on', isRnd);
      rnd.setAttribute('aria-pressed', isRnd ? 'true' : 'false');
    };
    input.addEventListener('input', () => { state.shapeColor = String(input.value).toLowerCase(); save(); sync(); });
    rnd.addEventListener('click', () => { state.shapeColor = 'random'; save(); sync(); });
    sync();

    wrap.appendChild(input);
    row.appendChild(txt);
    const ctl = el('div', 'set-colorctl');
    ctl.appendChild(wrap); ctl.appendChild(rnd);
    row.appendChild(ctl);
    return row;
  }

  let panel = null, scrim = null, escBound = null;
  let _onClose = null;
  let cogBack = false;
  function build() {
    let footWords = () => {};
    scrim = el('div', 'set-scrim');
    panel = el('aside', 'set-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Settings');

    const head = el('div', 'set-head');
    head.appendChild(el('div', 'set-title', 'Settings'));
    if (FM.sheetPull) FM.sheetPull(panel, { can: () => panel.classList.contains('set-ix-on'), close: () => FM.settings.close() });
    const close = el('button', 'set-close', '✕');
    close.type = 'button'; close.setAttribute('aria-label', 'Close settings');
    if (FM.drawnX) FM.drawnX(close, 28);
    close.addEventListener('click', () => {
      if (!cogBack || panel.classList.contains('set-ix-page')) { FM.settings.close(); return; }
      cogBack = false;
      FM.settings.close({ handBack: false });
      setTimeout(() => { if (!FM.settings.isOpen() && FM.openCanvasDialog && !(FM.home && FM.home.isOpen && FM.home.isOpen())) FM.openCanvasDialog({ block: 'none' }); }, 200);
    });
    head.appendChild(close);

    const body = el('div', 'set-body');
    const inProject = !(FM.home && FM.home.isOpen && FM.home.isOpen());
    if (inProject) {
      const press = (id) => { const b = document.getElementById(id); if (b) b.click(); };
      body.appendChild(group(
        actionRow('Save a project file', '', 'Save…',
          () => press('btn-save-proj')),
      ));
      const jump = el('div', 'set-row set-jump');
      const jumpHead = el('div', 'set-rowtext');
      jumpHead.appendChild(el('div', 'set-label', 'Reports from this device'));
      const jumpBtn = el('button', 'set-action', 'Show'); jumpBtn.type = 'button';
      jumpBtn.addEventListener('click', () => {
        const r = document.getElementById('set-reports');
        if (r && r._open) r._open(true);
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (r && r.scrollIntoView) r.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      });
      jump.append(jumpHead, jumpBtn);
      body.appendChild(group(jump));
    }
    if (inProject && FM.editor && FM.editor.isSimple && FM.editor.isSimple()) {
      const sw = (FM.spineWords && FM.spineWords.settings) || {};
      const sg = group(toggleRow(sw.trExtras || 'More transition controls', '', 'simpleTransitionExtras'));
      sg.id = 'set-simple';
      sg.insertBefore(el('div', 'set-grouptitle', sw.group || 'Simple editor'), sg.firstChild);
      body.appendChild(sg);
    }
    if (FM.collab && FM.collab.ui) {
      const ui = FM.collab.ui;
      const me = ui.getProfile();
      const kids = el('div', 'set-labs' + (state.collabLabs ? '' : ' hidden'));
      kids.appendChild(stayRow('Your name and colour',
        me ? me.name : 'Not set yet',
        'Change…', () => ui.profile({ force: true }),
        (h) => { const p = ui.getProfile(); if (h && p && p.name) h.textContent = p.name; }));
      kids.appendChild(stayRow('Join a friend’s project', '', 'Join…', () => ui.join()));
      if (ui.testConnection) {
        const cw = el('div', 'set-row set-conn'); cw.id = 'set-conn';
        const ch = el('div', 'set-rowtext');
        ch.appendChild(el('div', 'set-label', 'Test connection'));
        const cb = el('div', 'set-perf-btns');
        const tb = el('button', 'set-action set-conn-go', 'Test'); tb.type = 'button';
        const cc = el('button', 'set-action', 'Copy'); cc.type = 'button';
        const lines = el('ul', 'set-conn-lines');
        const cout = el('pre', 'set-perf-out');
        let last = '';
        try { last = localStorage.getItem('fm.lastConnReport') || ''; } catch (e) {}
        cout.textContent = last || 'Not tested yet';
        cc.disabled = !last;
        tb.addEventListener('click', () => {
          tb.disabled = true; tb.textContent = 'Testing…';
          lines.textContent = '';
          const wait = el('li'); wait.appendChild(el('span', 'skip', '…')); wait.appendChild(el('span', null, 'Trying…'));
          lines.appendChild(wait);
          ui.testConnection().then(r => {
            lines.textContent = '';
            r.lines.forEach(x => {
              const li = el('li');
              li.appendChild(el('span', x.st, x.st === 'ok' ? '✓' : x.st === 'no' ? '✕' : '·'));
              li.appendChild(el('span', null, x.text));
              lines.appendChild(li);
            });
            cout.textContent = r.report; cc.disabled = false;
          }, e => { lines.textContent = ''; const li = el('li'); li.appendChild(el('span', 'no', '✕')); li.appendChild(el('span', null, 'The test itself failed: ' + ((e && e.message) || e))); lines.appendChild(li); })
            .then(() => { tb.disabled = false; tb.textContent = 'Test again'; });
        });
        let ccT = 0;
        const ccSay = (t) => { clearTimeout(ccT); cc.textContent = t; ccT = setTimeout(() => { cc.textContent = 'Copy'; }, 1800); };
        cc.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(cout.textContent); ccSay('Copied ✓'); }
          catch (e) {
            ccSay('Select it ↓');
            try { const rg = document.createRange(); rg.selectNodeContents(cout); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg); } catch (e2) {}
          }
        });
        cb.append(tb, cc);
        cw.append(ch, cb, lines, cout);
        kids.appendChild(cw);
      }
      kids.appendChild(toggleRow('Swap codes only', '', 'collabCodesOnly'));
      kids.appendChild(toggleRow('Show others’ pointers', '', 'collabCursors'));
      kids.appendChild(toggleRow('Show others’ selections', '', 'collabSelections'));
      const said = el('div', 'set-hint set-labs-said hidden');
      said.setAttribute('role', 'status');
      const labsRow = switchRow('Work with friends',
          '',
          () => !!state.collabLabs,
          () => {
            const flip = () => { state.collabLabs = !state.collabLabs; save(); apply(); kids.classList.toggle('hidden', !state.collabLabs); footWords(); };
            if (!state.collabLabs || !ui.confirmLabsOff) { said.classList.add('hidden'); flip(); return null; }
            return ui.confirmLabsOff().then(r => {
              if (!r || !r.ok || !state.collabLabs) return;
              flip();
              said.textContent = r.said || '';
              said.classList.toggle('hidden', !r.said);
            });
          });
      const lt = labsRow.querySelector('.set-rowtext');
      if (lt) lt.appendChild(said);
      let privRow = null;
      if (ui.privacyBlock) { privRow = el('div', 'set-row set-privrow'); privRow.appendChild(ui.privacyBlock('set-privacy')); }
      const fg = group(labsRow, privRow, kids);
      fg.id = 'set-friends';
      fg.insertBefore(el('div', 'set-grouptitle', 'Work with friends'), fg.firstChild);
      body.appendChild(fg);
    }
    if (inProject && FM.aiConnect && FM.aiConnect.available()) body.appendChild(connectGroup());
    const lookHalf = () => state.newLook === 'cutline' || state.newLook === 'light';
    let lookSeg = null;
    const darkRow = switchRow('Toggle dark mode', '', () => (lookHalf() ? state.newLook === 'cutline' : !state.homeLight), () => {
      if (lookHalf()) { state.newLook = state.newLook === 'cutline' ? 'light' : 'cutline'; state.homeLight = state.newLook === 'light'; }
      else state.homeLight = !state.homeLight;
      save(); apply();
      if (lookSeg && lookSeg._fmSync) lookSeg._fmSync();
    });
    lookSeg = segmentRow('New look', 'newLook', [{ label: 'Off', value: '' }, { label: 'Dark', value: 'cutline' }, { label: 'Light', value: 'light' }],
      () => { if (darkRow._fmSync) darkRow._fmSync(); oldSync(); });
    const oldRow = switchRow('Old colours', '', () => state.oldColours, () => { state.oldColours = !state.oldColours; save(); apply(); });
    const oldSync = () => { if (!lookHalf()) oldRow.remove(); else if (lookSeg.parentNode && lookSeg.nextElementSibling !== oldRow) lookSeg.after(oldRow); };
    body.appendChild(group(
      segmentRow('Project sorting', 'sort', [{ label: 'Date', value: 'date' }, { label: 'Name', value: 'name' }]),
      darkRow,
      (FM.sharpTop && FM.sharpTop.device && FM.sharpTop.device())
        ? toggleRow('Sharp top buttons', '', 'sharpTop')
        : null,
      lookSeg,
      lookHalf() ? oldRow : null,
    ));
    body.appendChild(group(
      toggleRow('Hide my photos in the Add menu', '', 'demoMode'),
      toggleRow('Show touches', '', 'showTouches'),
      (window.matchMedia && window.matchMedia('(max-width: 700px)').matches)
        ? toggleRow('Add menu grows from your tap', '', 'addMenuGrow')
        : null,
      (FM.quickAdd && FM.quickAdd.here()) ? actionRow('Add layer shortcuts', '', 'Choose', () => FM.quickAdd.open(0), '', true) : null,
      recorded('recMuch', 'Record sensitivity', REC_MUCH, v => v + '%'), recorded('recPace', 'Record speed', REC_PACES, v => (v ? v + '×' : 'Same as playback')),
      toggleRow('Show system fonts', '', 'systemFonts'), toggleRow('Old shapes', '', 'oldShapes'),
      selectRow('Default layer duration', '', 'layerDuration', DURATIONS, v => (v < 1 ? v + 's' : v + 's')),
      shapeColorRow(),
    ));
    if (FM.mediaLib && FM.mediaLib.counts) {
      const n = FM.mediaLib.counts();
      body.appendChild(group(
        clearRow('Songs',
          c => c ? c + (c === 1 ? ' song' : ' songs') + ' remembered from past imports' : 'No songs remembered',
          () => FM.mediaLib.counts().audio, () => FM.mediaLib.clear('audio')),
        clearRow('Photos & videos',
          c => c ? c + (c === 1 ? ' file' : ' files') + ' remembered from past imports' : 'No photos or videos remembered',
          () => FM.mediaLib.counts().visual, () => FM.mediaLib.clear('visual')),
      ));
    }
    body.appendChild(group(
      segmentRow('Playback quality', 'playbackQuality', [
        { label: 'Auto', value: 'auto' }, { label: 'Smooth', value: 'smooth' }, { label: 'Sharp', value: 'detail' },
      ]),
    ));
    if (FM.aiKey) {
      const ak = el('div', 'set-row set-aikey');
      ak.id = 'set-aikey';
      const txt = el('div', 'set-rowtext');
      txt.appendChild(el('div', 'set-label', 'AI: your Anthropic key'));
      const state = el('div', 'set-hint');
      const paint = () => { state.textContent = FM.aiKey.has() ? ('Connected: ' + FM.aiKey.masked() + (FM.aiKey.remembered() ? ' · remembered on this device' : ' · for this session only')) : 'No key yet. Ask & edit uses it. Used only on this device, sent only to api.anthropic.com, never logged or uploaded; spend is on your own account.'; };
      paint();
      txt.appendChild(state);
      ak.appendChild(txt);
      const form = el('div', 'set-aikey-form');
      const input = el('input', 'set-aikey-input');
      input.type = 'password'; input.placeholder = 'sk-ant-…'; input.autocomplete = 'off'; input.spellcheck = false;
      input.setAttribute('autocapitalize', 'off'); input.setAttribute('aria-label', 'Anthropic API key');
      ['data-1p-ignore', 'data-bwignore'].forEach(a => input.setAttribute(a, ''));
      input.setAttribute('data-lpignore', 'true'); input.setAttribute('data-form-type', 'other');
      const remRow = el('label', 'set-aikey-rem');
      const rem = el('input'); rem.type = 'checkbox'; rem.checked = FM.aiKey.remembered();
      remRow.appendChild(rem); remRow.appendChild(el('span', null, 'Remember on this device'));
      const save = el('button', 'set-action', 'Save key'); save.type = 'button';
      const forget = el('button', 'set-action danger', 'Forget key'); forget.type = 'button';
      const getKey = el('a', 'set-aikey-get', 'Get a key → console.anthropic.com');
      getKey.href = 'https://console.anthropic.com/settings/keys'; getKey.target = '_blank'; getKey.rel = 'noopener';
      const sync = () => { paint(); ak.classList.toggle('has-key', FM.aiKey.has()); forget.classList.toggle('hidden', !FM.aiKey.has()); if (FM.aiPanel && FM.aiPanel.refreshKey) FM.aiPanel.refreshKey(); };
      rem.addEventListener('change', () => { if (FM.aiKey.has()) { FM.aiKey.set(FM.aiKey.get(), rem.checked); sync(); } });
      save.addEventListener('click', () => {
        const v = input.value.trim();
        if (!FM.aiKey.looksValid(v)) { input.classList.add('bad'); input.value = ''; input.placeholder = 'That doesn\u2019t look like an sk-ant- key'; return; }
        FM.aiKey.set(v, rem.checked);
        input.value = ''; input.classList.remove('bad'); input.placeholder = 'sk-ant-…';
        sync();
        if (FM.toast) FM.toast('Key saved. Ask & edit will use it', 2200);
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
      forget.addEventListener('click', async () => {
        const running = !!(FM.ai && FM.ai.isRunning && FM.ai.isRunning());
        const ok = FM.ask ? await FM.ask({ title: 'Forget your key?', message: 'Ask & edit stops working until you add it again.' + (running ? ' The scene being built now is stopped.' : ''), ok: 'Forget', cancel: 'Keep it', danger: true }) : true;
        if (!ok) return;
        if (running && FM.ai.cancel) FM.ai.cancel();
        FM.aiKey.forget(); rem.checked = false; sync();
        if (FM.toast) FM.toast('Key forgotten on this device', 1800);
      });
      form.appendChild(input); form.appendChild(remRow);
      const btns = el('div', 'set-aikey-btns'); btns.appendChild(save); btns.appendChild(forget);
      form.appendChild(btns); form.appendChild(getKey);
      ak.appendChild(form);
      if (!lookOn() && FM.fullEditor && FM.fullEditor()) ak.appendChild(aiChoices());
      sync();
      body.appendChild(group(ak));
    }
    body.appendChild(group(
      actionRow('Import a project file', '', 'Import…',
        () => { if (FM.storage && FM.storage.importFile) FM.storage.importFile(() => { if (FM.home && FM.home.isOpen && FM.home.isOpen()) FM.home.close(); }); }),
      (FM.statusBar && FM.statusBar.staleInstall && FM.statusBar.staleInstall())
        ? actionRow('Remove the blur at the top of the screen', '', 'How…', () => FM.statusBar.explain(true))
        : null,
      actionRow('Back up every project', '', 'Back up…',
        () => FM.backupEverything()),
      actionRow('Restore from a backup', '', 'Restore…',
        () => {
          const input = document.createElement('input');
          input.type = 'file'; input.accept = '.json,application/json'; input.style.display = 'none';
          input.addEventListener('change', async () => {
            const file = input.files && input.files[0]; input.remove();
            if (!file) return;
            FM._importing = (FM._importing || 0) + 1;
            try {
            let obj = null;
            try { obj = await FM.storage.readImportFile(file); if (obj === FM.storage.IMPORT_CANCELLED) return; }
            catch (e) { if (FM.toast) FM.toast('That file is not readable. It may be truncated.', 5000); return; }
            if (FM.toast) FM.toast('Restoring…', 3000);
            const r = await FM.storage.restoreBackup(obj, null);
            if (!r.ok) { if (FM.toast) FM.toast(r.reason || 'Nothing in that file could be restored.', 6000); return; }
            if (FM.toast) FM.toast(restoreSaid(r), (r.bare && r.bare.length) || r.full ? 12000 : 8000);
            if (FM.home && FM.home.refresh) FM.home.refresh();
            } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
          });
          document.body.appendChild(input); input.click();
        }),
      actionRow('Keyboard shortcuts', '', 'Show',
        () => { if (FM.shortcuts) FM.shortcuts.toggle(); }, null, true),
    ));
    if (inProject) {
      const perfWrap = el('div', 'set-row set-perf');
      const perfOut = el('pre', 'set-perf-out');
      perfOut.textContent = 'Not measured yet';
      const perfBtn = el('button', 'set-action', 'Measure');
      perfBtn.type = 'button';
      const copyBtn = el('button', 'set-action', 'Copy'); copyBtn.type = 'button'; copyBtn.disabled = true;
      let last = '';
      perfBtn.addEventListener('click', () => {
        if (perfBtn.disabled) return;
        perfBtn.disabled = true; copyBtn.disabled = true;
        FM.settings.close({ handBack: false });
        if (FM.startPerfMeasure) FM.startPerfMeasure(10000);
      });
      copyBtn.addEventListener('click', async () => {
        const text = last || perfOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 2200); }
        catch (e) {
          try {
            const r = document.createRange(); r.selectNodeContents(perfOut);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000);
          } catch (e2) {}
        }
      });
      let stored = '';
      try { stored = localStorage.getItem('fm.lastPerfReport') || ''; } catch (e) {}
      if (stored) { perfOut.textContent = stored; last = stored; copyBtn.disabled = false; }
      const perfHead = el('div', 'set-rowtext');
      perfHead.appendChild(el('div', 'set-label', 'What\u2019s slow'));
      const perfBtns = el('div', 'set-perf-btns');
      perfBtns.append(perfBtn, copyBtn);
      perfWrap.append(perfHead, perfBtns, perfOut);
      body.appendChild(group(perfWrap));
    }
    const repFold = el('div', 'set-group set-reports'); repFold.id = 'set-reports';
    const repTog = el('button', 'set-row set-reports-toggle');
    repTog.type = 'button';
    const repTxt = el('span', 'set-rowtext');
    repTxt.appendChild(el('span', 'set-label', 'Reports'));
    repTog.append(repTxt, el('span', 'set-reports-chev'));
    const rep = el('div', 'set-reports-body');
    const repOpen = (on) => { rep.classList.toggle('hidden', !on); repTog.setAttribute('aria-expanded', on ? 'true' : 'false'); repFold.classList.toggle('open', on); };
    repTog.addEventListener('click', () => repOpen(rep.classList.contains('hidden')));
    repFold._open = repOpen;
    repOpen(false);
    rep.appendChild(actionRow('Top of the screen test', '', 'Open', () => topTest()));
    if (FM.fxSpeed) {
      const spWrap = el('div', 'set-row set-perf'), spOut = el('pre', 'set-perf-out'), spHead = el('div', 'set-rowtext'), spBtns = el('div', 'set-perf-btns'), spPic = document.createElement('canvas');
      spPic.className = 'set-speed-pic hidden'; spPic.setAttribute('aria-hidden', 'true');
      const kept = () => { try { return localStorage.getItem('fm.lastFxSpeed') || ''; } catch (e) { return ''; } };
      const show = text => {
        spOut.textContent = '';
        text.split('\n').forEach((l, i) => {
          const c = l.split('\t'); if (c.length < 2) { spOut.append((i && !(spOut.lastChild && spOut.lastChild.nodeType === 1) ? '\n' : '') + l); return; }
          const r = el('span', 'set-speed-row'); c.forEach(x => r.appendChild(el('span', '', x))); spOut.appendChild(r);
        });
      };
      show(kept() || 'Nothing yet.');
      spHead.appendChild(el('div', 'set-label', 'Effects speed test'));
      const spGo = el('button', 'set-action', 'Start'); spGo.type = 'button';
      const spCopy = el('button', 'set-action', 'Copy'); spCopy.type = 'button'; spCopy.disabled = !kept();
      spGo.addEventListener('click', async () => {
        if (FM.fxSpeed.running) { FM.fxSpeed.stop(); return; }
        spGo.textContent = 'Stop'; spCopy.disabled = true; spPic.classList.remove('hidden');
        const text = await FM.fxSpeed.run(spPic, t => { if (!spOut.isConnected) FM.fxSpeed.stop(); show(t); });
        spPic.classList.add('hidden'); spGo.textContent = 'Start';
        if (text) { try { localStorage.setItem('fm.lastFxSpeed', text); } catch (e) {} } else show(kept() || 'Stopped.');
        spCopy.disabled = !kept();
      });
      spCopy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(kept()); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) { try { const r = document.createRange(); r.selectNodeContents(spOut); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000); } catch (e2) {} }
      });
      spBtns.append(spGo, spCopy); spWrap.append(spHead, spBtns, spPic, spOut); rep.appendChild(spWrap);
    }
    {
      const expWrap = el('div', 'set-row set-perf');
      const expOut = el('pre', 'set-perf-out');
      let expText = '';
      try { expText = localStorage.getItem('fm.lastExportReport') || ''; } catch (e) {}
      expOut.textContent = expText || 'Nothing yet';
      const expCopy = el('button', 'set-action', 'Copy'); expCopy.type = 'button'; expCopy.disabled = !expText;
      expCopy.addEventListener('click', async () => {
        const text = expOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try {
            const r = document.createRange(); r.selectNodeContents(expOut);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000);
          } catch (e2) {}
        }
      });
      const expHead = el('div', 'set-rowtext');
      expHead.appendChild(el('div', 'set-label', 'Your last export'));
      const expBtns = el('div', 'set-perf-btns');
      expBtns.append(expCopy);
      expWrap.append(expHead, expBtns, expOut);
      rep.appendChild(expWrap);
      let errText = '';
      try { errText = localStorage.getItem('fm.lastError') || ''; } catch (e) {}
      if (errText) {
        const errWrap = el('div', 'set-row set-perf');
        const errOut = el('pre', 'set-perf-out');
        errOut.textContent = errText;
        const errCopy = el('button', 'set-action', 'Copy'); errCopy.type = 'button';
        errCopy.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(errOut.textContent); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
          catch (e) { try { const ta = document.createElement('textarea'); ta.value = errOut.textContent; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); } catch (e2) {} }
        });
        const errClear = el('button', 'set-action', 'Clear'); errClear.type = 'button';
        errClear.addEventListener('click', () => {
          try { localStorage.removeItem('fm.lastError'); } catch (e) {}
          errWrap.remove(); if (FM.toast) FM.toast('Cleared');
        });
        const errHead = el('div', 'set-rowtext');
        errHead.appendChild(el('div', 'set-label', 'Last error'));
        const errBtns = el('div', 'set-perf-btns');
        errBtns.append(errCopy, errClear);
        errWrap.append(errHead, errBtns, errOut);
        rep.appendChild(errWrap);
      }

      const audWrap = el('div', 'set-row set-perf');
      const audOut = el('pre', 'set-perf-out');
      let audText = '';
      try { audText = localStorage.getItem('fm.lastAudioReport') || ''; } catch (e) {}
      audOut.textContent = audText || 'Nothing yet';
      const audCopy = el('button', 'set-action', 'Copy'); audCopy.type = 'button'; audCopy.disabled = !audText;
      audCopy.addEventListener('click', async () => {
        const text = audOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try {
            const r = document.createRange(); r.selectNodeContents(audOut);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000);
          } catch (e2) {}
        }
      });
      const audHead = el('div', 'set-rowtext');
      audHead.appendChild(el('div', 'set-label', 'Your last playback'));
      const audBtns = el('div', 'set-perf-btns');
      audBtns.append(audCopy);
      audWrap.append(audHead, audBtns, audOut);
      rep.appendChild(audWrap);
      const opWrap = el('div', 'set-row set-perf');
      const opOut = el('pre', 'set-perf-out');
      let opText = '';
      try { opText = localStorage.getItem('fm.lastOpenReport') || ''; } catch (e) {}
      opOut.textContent = opText || 'Nothing yet';
      const opCopy = el('button', 'set-action', 'Copy'); opCopy.type = 'button'; opCopy.disabled = !opText;
      opCopy.addEventListener('click', async () => {
        const text = opOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try {
            const r = document.createRange(); r.selectNodeContents(opOut);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000);
          } catch (e2) {}
        }
      });
      const opHead = el('div', 'set-rowtext');
      opHead.appendChild(el('div', 'set-label', 'Your last project open'));
      const opBtns = el('div', 'set-perf-btns');
      opBtns.append(opCopy);
      opWrap.append(opHead, opBtns, opOut);
      rep.appendChild(opWrap);
      const scWrap = el('div', 'set-row set-perf');
      const scOut = el('pre', 'set-perf-out');
      let scText = '';
      try { scText = localStorage.getItem('fm.lastScrubReport') || ''; } catch (e) {}
      scOut.textContent = scText || 'Nothing yet';
      const scCopy = el('button', 'set-action', 'Copy'); scCopy.type = 'button'; scCopy.disabled = !scText;
      scCopy.addEventListener('click', async () => {
        const text = scOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try { const r = document.createRange(); r.selectNodeContents(scOut); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000); } catch (e2) {}
        }
      });
      const scHead = el('div', 'set-rowtext');
      scHead.appendChild(el('div', 'set-label', 'Your last scrub'));
      const scBtns = el('div', 'set-perf-btns');
      scBtns.append(scCopy);
      scWrap.append(scHead, scBtns, scOut);
      rep.appendChild(scWrap);
      const bkWrap = el('div', 'set-row set-perf');
      const bkOut = el('pre', 'set-perf-out');
      let bkText = '';
      try { bkText = localStorage.getItem('fm.lastBackReport') || ''; } catch (e) {}
      bkOut.textContent = bkText || 'Nothing yet';
      const bkCopy = el('button', 'set-action', 'Copy'); bkCopy.type = 'button'; bkCopy.disabled = !bkText;
      bkCopy.addEventListener('click', async () => {
        const text = bkOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try { const r = document.createRange(); r.selectNodeContents(bkOut); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); if (FM.toast) FM.toast('Selected. Use Copy', 3000); } catch (e2) {}
        }
      });
      const bkHead = el('div', 'set-rowtext');
      bkHead.appendChild(el('div', 'set-label', 'Your last Back from an effects category'));
      const bkBtns = el('div', 'set-perf-btns');
      bkBtns.append(bkCopy);
      bkWrap.append(bkHead, bkBtns, bkOut);
      rep.appendChild(bkWrap);
      const bcWrap = el('div', 'set-row set-perf');
      const bcOut = el('pre', 'set-perf-out');
      let bcText = '';
      try { bcText = localStorage.getItem('fm.lastBlankClip') || ''; } catch (e) {}
      bcOut.textContent = bcText || 'Nothing yet';
      const bcCopy = el('button', 'set-action', 'Copy'); bcCopy.type = 'button'; bcCopy.disabled = !bcText;
      bcCopy.addEventListener('click', async () => {
        const text = bcOut.textContent;
        try { await navigator.clipboard.writeText(text); if (FM.toast) FM.toast('Copied. Paste it to me', 3000); }
        catch (e) {
          try {
            const r = document.createRange(); r.selectNodeContents(bcOut);
            const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            if (FM.toast) FM.toast('Selected. Use Copy from the menu', 3000);
          } catch (e2) {}
        }
      });
      const bcHead = el('div', 'set-rowtext');
      bcHead.appendChild(el('div', 'set-label', 'A clip with no picture'));
      const bcBtns = el('div', 'set-perf-btns');
      bcBtns.append(bcCopy);
      bcWrap.append(bcHead, bcBtns, bcOut);
      rep.appendChild(bcWrap);
    }

    repFold.append(repTog, rep);
    body.appendChild(repFold);

    const foot = el('div', 'set-foot');
    const ver = document.querySelector('.ver');
    footWords = () => { foot.textContent = 'FreeMotion ' + (ver ? ver.textContent.trim() : '') + (state.collabLabs ? ' · projects only leave this device when you share live' : ' · everything stays on this device'); };
    footWords();
    body.appendChild(foot);
    if (ixOn()) ixBuild(panel, head, body, inProject);
    panel.appendChild(head); panel.appendChild(body);
    scrim.addEventListener('pointerdown', e => { if (e.target === scrim) FM.settings.close(); });
    scrim.appendChild(panel);
    document.body.appendChild(scrim);
  }
  let topCard = null;
  function topTest() {
    if (topCard) return topCard;
    const de = document.documentElement;
    const card = el('div', 'top-test'); card.id = 'top-test';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Top of the screen test');
    const ruler = document.createElement('canvas'); ruler.className = 'top-test-ruler';
    const safeLine = el('div', 'top-test-line top-test-safe', 'safe-area top');
    const sharpLine = el('div', 'top-test-line top-test-sharp', 'top bars start here');
    const big = el('div', 'top-test-big');
    const status = el('div', 'top-test-status', 'Purple on purpose. Take a screenshot, then one more for each button. Plain purple at the top: this card colours it. Red: the tab. Green: the page.');
    const btns = el('div', 'top-test-btns');
    card.append(ruler, safeLine, sharpLine, big, status, btns);
    const R = 160, STEP = 4;
    function readSafe() {
      const p = el('div'); p.style.cssText = 'position:fixed;visibility:hidden;top:0;left:0;height:0;padding-top:env(safe-area-inset-top, 0px)';
      card.appendChild(p); const v = parseFloat(getComputedStyle(p).paddingTop) || 0; p.remove(); return v;
    }
    function sharpNow() { return parseFloat(getComputedStyle(de).getPropertyValue('--fm-sharp-top')) || 0; }
    function draw() {
      const W = Math.max(1, window.innerWidth), dpr = window.devicePixelRatio || 1, H = R + 8;
      ruler.width = Math.round(W * dpr); ruler.height = Math.round(H * dpr);
      ruler.style.width = W + 'px'; ruler.style.height = H + 'px';
      const g = ruler.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ruler.width, ruler.height);
      g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
      const face = (de.getAttribute('data-ui') && getComputedStyle(de).getPropertyValue('--font-small').trim()) || 'system-ui, sans-serif';
      g.font = Math.round(9 * dpr) + 'px ' + face;
      if (FM.faceSoon) FM.faceSoon('600 ' + Math.round(12 * dpr) + 'px ' + face, '0123456789 pt AaBbGg', () => { if (topCard === card) draw(); });
      for (let y = STEP; y <= R; y += STEP) {
        const py = Math.round(y * dpr);
        const long = y % 20 === 0, len = (long ? 0.25 : 0.15) * W;
        g.fillRect(0, py, Math.round(len * dpr), Math.max(1, Math.round(dpr)));
        const col = (y / STEP) % 4;
        g.fillText(String(y), Math.round((0.27 * W + col * 0.055 * W) * dpr), py);
      }
      g.textBaseline = 'top'; g.font = '600 ' + Math.round(12 * dpr) + 'px ' + face;
      for (let y = 40; y <= 136; y += 16) g.fillText(y + ' pt  AaBbGg', Math.round(0.5 * W * dpr), Math.round(y * dpr));
      const s = readSafe(), x = sharpNow(), f = (FM.sharpTop && FM.sharpTop.facts) ? FM.sharpTop.facts() : null;
      big.textContent = '';
      big.append(el('div', 'top-test-fig', 'Safe-area top: ' + Math.round(s) + ' pt'),
        el('div', 'top-test-sub', 'Sharp top: ' + (x > 0 ? 'on, top bars start at ' + Math.round(s + x) + ' pt' : 'off') + ' · screen ' + W + ' pt wide'),
        el('div', 'top-test-sub', f ? ('iPhone ' + (f.iphone ? 'yes' : 'no') + ' · Home Screen app ' + (f.standalone ? 'yes' : 'no') + ' · iOS 26 ' + (f.webkit26 ? 'yes' : 'no') + ' · inset ' + Math.round(f.inset) + ' pt') : ''));
    }
    let run = null;
    function stop() {
      if (!run) return;
      clearInterval(run.tick); clearTimeout(run.end);
      try { run.undo(); } catch (e) {}
      run = null; status.textContent = 'Put back. Try another, or Close.'; card.classList.remove('top-test-running');
      draw();
    }
    function ten(words, doIt) {
      stop();
      const undo = doIt(), t0 = Date.now();
      run = { undo: undo };
      card.classList.add('top-test-running');
      const say = () => { status.textContent = words + ', ' + Math.max(0, Math.ceil(10 - (Date.now() - t0) / 1000)) + ' s'; };
      say(); draw();
      run.tick = setInterval(say, 250);
      run.end = setTimeout(stop, 10000);
    }
    const btn = (label, fn) => { const b = el('button', 'top-test-btn', label); b.type = 'button'; b.addEventListener('click', fn); btns.appendChild(b); return b; };
    btn('Tab red', () => ten('TOP-EDGE TAB IS PURE RED', () => {
      const t = document.createElement('i'); t.className = 'fm-edge top-test-red'; t.setAttribute('aria-hidden', 'true');
      document.body.appendChild(t);
      return () => t.remove();
    }));
    btn('Page green', () => ten('PAGE BACKGROUND IS PURE GREEN', () => {
      const v = de.style.getPropertyValue('background-color'), p = de.style.getPropertyPriority('background-color');
      de.style.setProperty('background-color', '#00ff00', 'important');
      return () => { if (v) de.style.setProperty('background-color', v, p); else de.style.removeProperty('background-color'); };
    }));
    btn('Sharp top on/off', () => ten('SHARP TOP IS ' + (de.classList.contains('fm-sharp') ? 'OFF' : 'ON'), () => {
      de.classList.toggle('fm-sharp');
      return () => { if (FM.sharpTop && FM.sharpTop.apply) FM.sharpTop.apply(); else de.classList.toggle('fm-sharp'); };
    }));
    const close = el('button', 'top-test-btn top-test-close', 'Close'); close.type = 'button';
    btns.appendChild(close);
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
    const onSize = () => draw();
    function shut() {
      stop();
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onSize);
      card.remove(); topCard = null;
    }
    close.addEventListener('click', shut);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onSize);
    card._close = shut; card._stop = stop;
    document.body.appendChild(card);
    draw();
    topCard = card;
    return card;
  }
  const lookOn = () => !!(FM.newLook && FM.newLook.on && FM.newLook.on());
  const homeUp = () => !!(FM.home && FM.home.isOpen && FM.home.isOpen());
  function ixOn() { return lookOn() && (homeUp() || !!(FM._fullLook && FM._fullLook())); }
  const IX_SVG = inner => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  const IX_ICON = {
    project: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3.5 9.7h4M3.5 14.3h4M16.5 9.7h4M16.5 14.3h4"/>',
    friends: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.8" cy="9.6" r="2.6"/><path d="M16 14.3c2.2.2 3.9 1.8 4.5 4.7"/>',
    look: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" opacity=".35"/><path d="M12 3.5v17"/>',
    recording: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/>',
    editing: '<path d="M12 4.2 3.8 8.4 12 12.6l8.2-4.2z"/><path d="m3.8 12.2 8.2 4.2 8.2-4.2"/><path d="m3.8 15.9 8.2 4.2 8.2-4.2"/>',
    playback: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10.2 9.3v5.4l4.5-2.7z"/>',
    imports: '<path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.3L4.6 8.9"/><path d="M4.6 4.6v4.3h4.3"/><path d="M12 8.2v4.1l2.8 1.8"/>',
    connect: '<path d="M9 3.8v4.4M15 3.8v4.4"/><path d="M6.2 8.2h11.6v3.2a5.8 5.8 0 0 1-11.6 0z"/><path d="M12 17.2v3.4"/>',
    ai: '<circle cx="8" cy="15.6" r="3.9"/><path d="M10.8 12.8 19.2 4.4M16.2 7.4l2.5 2.5M13.8 9.8l1.9 1.9"/>',
    files: '<path d="M4.5 9h15v9.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z"/><rect x="3" y="4.5" width="18" height="4.5" rx="1"/><path d="M10 12.8h4"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.2 9.8h.01M9.4 9.8h.01M12.6 9.8h.01M15.8 9.8h.01M18 9.8h.01M6.2 12.6h.01M18 12.6h.01M9 14.8h6"/>',
    reports: '<path d="M6.5 3.5h7.2l4.8 4.8v12.2h-12z"/><path d="M13.7 3.5v4.8h4.8"/><path d="M9.2 12.6h5.6M9.2 16h5.6"/>',
    more: '<circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>',
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    out: '<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5 11 13"/><path d="M17.5 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h4.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    device: '<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M11 17.6h2"/>',
    send: '<path d="M4.5 12h14M13.5 7l5 5-5 5"/>',
    nolog: '<path d="M12 4.5v9M8 9.5l4 4 4-4"/><path d="M5 17.5h14"/><path d="M4 4l16 16"/>',
    spend: '<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.4c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 1.9s1 1.7 2.6 2.1c1.6.4 2.7 1 2.7 2.1s-1.2 2-2.7 2c-1.2 0-2.2-.5-2.7-1.4M12 6.4v1.6M12 16.1v1.5"/>',
  };
  const ixSvg = (k, cls) => { const s = el('span', cls || 'set-ixic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = IX_SVG(IX_ICON[k]); return s; };
  const IX_PAGES = [['project', 'This project', 0], ['friends', 'Work with friends', 0], ['look', 'Home and look', 0], ['recording', 'Recording', 0],
    ['editing', 'Editing', 0], ['playback', 'Playback quality', 0], ['imports', 'Import history', 1], ['connect', 'Connect AI', 1], ['ai', 'AI, your Anthropic key', 1],
    ['files', 'Files and backup', 1], ['keys', 'Keyboard shortcuts', 1], ['reports', 'Reports', 1], ['more', 'More', 1]];
  const IX_BY_LABEL = {
    'Save a project file': 'project', 'Reports from this device': 'project', 'What’s slow': 'project',
    'New look': 'look',
    'Project sorting': 'look', 'Toggle dark mode': 'look', 'Sharp top buttons': 'look', 'New look (preview)': 'look', 'Old colours': 'look',
    'Hide my photos in the Add menu': 'recording', 'Show touches': 'recording',
    'Add menu grows from your tap': 'editing', 'Show system fonts': 'editing', 'Old shapes': 'editing', 'Default layer duration': 'editing', 'Default shape colour': 'editing',
    'Record sensitivity': 'editing', 'Record speed': 'editing', 'Add layer shortcuts': 'editing',
    'Songs': 'imports', 'Photos & videos': 'imports', 'Playback quality': 'playback',
    'Import a project file': 'files', 'Remove the blur at the top of the screen': 'files', 'Back up every project': 'files', 'Restore from a backup': 'files',
    'Keyboard shortcuts': 'keys',
  };
  delete IX_BY_LABEL['New look (preview)'];
  function ixValue(k) {
    if (k === 'friends') return state.collabLabs ? 'On' : 'Off';
    if (k === 'connect') return FM.aiConnect.isOn() ? 'On' : 'Off';
    if (k === 'look') return state.newLook === 'light' ? 'Light' : 'Dark';
    if (k === 'recording') return (state.demoMode || state.showTouches) ? 'On' : 'Off';
    if (k === 'editing') return state.layerDuration + 's';
    if (k === 'playback') return ({ auto: 'Auto', smooth: 'Smooth', detail: 'Sharp' })[state.playbackQuality] || '';
    if (k === 'imports') { try { return (FM.mediaLib && FM.mediaLib.counts) ? String(FM.mediaLib.counts().total || 0) : ''; } catch (e) { return ''; } }
    if (k === 'ai') return (FM.aiKey && FM.aiKey.has()) ? 'Key set' : 'No key yet';
    return '';
  }
  function ixBuild(panelEl, head, body, inProject) {
    const wide = !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches);
    const NAME = {}; IX_PAGES.forEach(p => { NAME[p[0]] = p[1]; });
    const pages = {};
    const pageOf = k => {
      if (!pages[k]) {
        const pg = el('section', 'set-ixpage'); pg.dataset.ix = k; pg.setAttribute('aria-label', NAME[k]);
        pg.appendChild(el('h2', 'set-ixptitle', NAME[k]));
        pages[k] = pg;
      }
      return pages[k];
    };
    const oldKey = body.querySelector('#set-aikey');
    if (oldKey && FM.aiKey) {
      const ks = keySection({ onChange: () => paintValues() });
      oldKey.textContent = '';
      oldKey.replaceWith(ks);
      ks.id = 'set-aikey';
    }
    const foot = body.querySelector(':scope > .set-foot');
    const hid = el('div', 'set-ixhid'); hid.hidden = true;
    Array.prototype.slice.call(body.children).forEach(g => {
      if (g === foot) return;
      const whole = g.id === 'set-friends' ? 'friends' : g.id === 'set-connect' ? 'connect' : g.id === 'set-reports' ? 'reports' : g.querySelector('#set-aikey') ? 'ai' : '';
      if (whole) { pageOf(whole).appendChild(g); return; }
      let card = null, curK = '';
      Array.prototype.slice.call(g.children).forEach(r => {
        const lab = r.querySelector(':scope > .set-label, :scope > .set-rowtext > .set-label');
        let k = lab ? (IX_BY_LABEL[lab.textContent] || 'more') : '';
        if (!k) {
          if (!r.querySelector('button, input, select, a')) { hid.appendChild(r); return; }
          k = curK || 'more';
        }
        if (k !== curK) { card = el('div', 'set-group'); pageOf(k).appendChild(card); curK = k; }
        card.appendChild(r);
      });
      g.remove();
    });
    Object.keys(pages).forEach(k => pages[k].querySelectorAll('.set-row').forEach(r => {
      const lab = r.querySelector('.set-label'), h = r.querySelector('.set-rowtext > .set-hint:not(.set-labs-said)');
      if (!lab || !h) return;
      if (lab.textContent === 'Songs' || lab.textContent === 'Photos & videos') h.classList.add('set-ix-keep');
      if (lab.textContent === 'Your name and colour') { h.classList.add('set-ix-keep'); if (/^Not set yet/.test(h.textContent)) h.textContent = 'Not set yet'; }
    }));
    const order = IX_PAGES.filter(p => pages[p[0]] && (p[0] !== 'project' || wide));
    const ix = el('nav', 'set-ix'); ix.setAttribute('aria-label', 'Settings sections');
    const cards = [el('div', 'set-ixcard'), el('div', 'set-ixcard')];
    const rows = {};
    order.forEach(p => {
      const k = p[0], b = el('button', 'set-ixrow'); b.type = 'button'; b.dataset.ix = k;
      b.append(ixSvg(k), el('span', 'set-ixname', p[1]), el('span', 'set-ixval'), ixSvg('chev', 'set-ixchev'));
      b.addEventListener('click', () => go(k));
      cards[p[2]].appendChild(b);
      rows[k] = b;
    });
    { const rf = pages.reports && pages.reports.querySelector('#set-reports'); if (rf && rf._open) rf._open(true); }
    if (pages.project) {
      const pj = pages.project, perf = pj.querySelector(':scope > .set-group > .set-perf'), jumpRow = pj.querySelector(':scope > .set-group > .set-jump');
      if (perf && jumpRow) pj.insertBefore(perf.parentNode, jumpRow.parentNode);
      let had = ''; try { had = localStorage.getItem('fm.lastPerfReport') || ''; } catch (e) {}
      const out = perf && perf.querySelector('.set-perf-out'), copy = perf && perf.querySelectorAll('.set-perf-btns > .set-action')[1];
      if (out && !had) out.hidden = true;
      if (copy && !had) copy.hidden = true;
    }
    if (!wide && pages.project) {
      const pc = pages.project; pc.classList.add('set-ixproj');
      const t = pc.querySelector('.set-ixptitle'), nm = (FM.scene && FM.scene.project && FM.scene.project.name) || '';
      t.textContent = '';
      if (nm) t.appendChild(el('span', 'set-ixpn', nm));
      t.appendChild(el('span', 'set-ixpm', 'This project'));
      ix.appendChild(pc);
    }
    cards.forEach(c => { if (c.children.length) ix.appendChild(c); });
    if (foot) ix.appendChild(foot);
    const box = el('div', 'set-ixpages');
    order.forEach(p => box.appendChild(pages[p[0]]));
    const wrap = el('div', 'set-ixwrap');
    wrap.append(ix, box);
    body.appendChild(wrap); body.appendChild(hid);
    ['click', 'change'].forEach(t => box.addEventListener(t, () => setTimeout(paintValues, 0)));
    const back = el('button', 'set-ixback'); back.type = 'button'; back.setAttribute('aria-label', 'Back to Settings');
    back.append(ixSvg('back', 'set-ixbackic'), el('span', null, 'Settings'));
    back.addEventListener('click', () => go(''));
    head.insertBefore(back, head.firstChild);
    function paintValues() { Object.keys(rows).forEach(k => { const v = rows[k].querySelector('.set-ixval'); if (v) v.textContent = ixValue(k); }); }
    function go(k) {
      if (k === 'keys') {
        const kb = pages.keys && pages.keys.querySelector('.set-action'); if (kb) kb.click(); return;
      }
      if (!k && wide) k = order.length ? order[0][0] : '';
      panelEl._ixAt = k;
      panelEl.classList.toggle('set-ix-page', !!k && !wide);
      const cogX = head.querySelector('.set-close.set-back');
      if (cogX) cogX.setAttribute('aria-label', (k && !wide) ? 'Close settings' : 'Back to the settings cog');
      Object.keys(pages).forEach(p => { if (p !== 'project' || wide) pages[p].hidden = p !== k; });
      Object.keys(rows).forEach(p => { const on = p === k; rows[p].classList.toggle('on', on); if (on) rows[p].setAttribute('aria-current', 'page'); else rows[p].removeAttribute('aria-current'); });
      paintValues();
      body.scrollTop = 0; box.scrollTop = 0;
      const pg = k && pages[k];
      if (pg && !wide && pg.animate && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        pg.animate([{ transform: 'translateX(28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.22,.8,.3,1)' });
      }
    }
    const jump = pages.project && pages.project.querySelector('.set-jump .set-action');
    if (jump) jump.addEventListener('click', () => go('reports'));
    panelEl._ixGo = target => { const pg = target && target.closest && target.closest('.set-ixpage'); if (pg && pg.dataset.ix !== 'project') go(pg.dataset.ix); };
    panelEl.classList.add('set-ix-on');
    panelEl.classList.toggle('set-ix-wide', wide);
    panelEl.classList.toggle('set-ix-home', homeUp());
    if (scrim) scrim.classList.add('set-ix-scrim');
    go(wide ? ((homeUp() || !pages.project) ? (pages.friends ? 'friends' : '') : 'project') : '');
  }
  function connectGroup() {
    const A = FM.aiConnect, sw = switchRow('Connect AI', '', A.isOn, () => (A.isOn() ? A.off() : A.on()));
    const said = el('div', 'set-hint set-ix-keep'); said.setAttribute('role', 'status'); sw.querySelector('.set-rowtext').appendChild(said);
    const link = el('div', 'set-row set-ai-link'), url = el('div', 'set-ai-url'), copy = el('button', 'set-action', 'Copy'), fresh = el('button', 'set-action', 'New link'); copy.type = fresh.type = 'button'; link.append(url, copy, fresh);
    const ask = el('div', 'set-row set-ai-ask'), who = el('div', 'set-rowtext'), yes = el('button', 'set-action set-ai-yes', 'Allow'), not = el('button', 'set-action', 'Not now'); yes.type = not.type = 'button'; ask.append(who, yes, not); ask.setAttribute('role', 'status');
    yes.addEventListener('click', () => A.say(true, yes)); not.addEventListener('click', () => A.say(false, not));
    fresh.addEventListener('click', async () => { const was = A.link(); if (await FM.ask({ title: 'Make a new link?', message: 'Your AI needs the new one.', ok: 'New link', cancel: 'Keep it' }) && A.isOn() && A.link() === was) A.newLink(); });
    const names = el('div', 'set-row set-ai-names');
    Object.keys(A.PAGES).forEach(n => { const a = el('a', 'set-action', n); a.href = A.PAGES[n]; a.target = '_blank'; a.rel = 'noopener noreferrer'; names.appendChild(a); });
    let t = 0;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url.textContent); clearTimeout(t); copy.textContent = 'Copied ✓'; t = setTimeout(() => { copy.textContent = 'Copy'; }, 1800); }
      catch (e) { try { const r = document.createRange(), s = window.getSelection(); r.selectNodeContents(url); s.removeAllRanges(); s.addRange(r); } catch (e2) {} }
    });
    const g = group(sw, ask, link, names); g.id = 'set-connect'; g.insertBefore(el('div', 'set-grouptitle', 'Connect AI'), g.firstChild);
    const paint = () => {
      const on = A.isOn(), at = A.link(), st = A.state(), from = A.asks();
      sw._fmSync(); said.textContent = st === 'elsewhere' ? 'Connected in another window' : !on || st === 'ready' ? '' : st === 'lost' ? 'No connection' : 'Connecting…'; said.hidden = !said.textContent;
      url.textContent = at; link.hidden = names.hidden = !at; ask.hidden = !from; who.textContent = from ? from + ' wants to edit' : '';
      const v = panel && panel.querySelector('.set-ixrow[data-ix="connect"] > .set-ixval'); if (v) v.textContent = ixValue('connect');
    };
    const hear = () => { if (g.isConnected) paint(); else window.removeEventListener('fm-ai-link', hear); };
    window.addEventListener('fm-ai-link', hear); paint();
    return g;
  }
  function aiChoices() {
    const A = FM.aiAgent, box = el('div', 'set-key-picks'); if (!A) return box;
    [['Model', A.MODELS.map(m => [m.name, m.id]), A.model, A.setModel], ['Most for one message', A.CAPS.map(c => [A.money(c), c]), A.cap, A.setCap]].forEach(r => {
      const line = el('div', 'set-key-pick'), seg = el('div', 'set-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', r[0]);
      const sync = () => [...seg.children].forEach((b, i) => { const on = r[1][i][1] === r[2](); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      r[1].forEach(o => { const b = el('button', 'set-segbtn', o[0]); b.type = 'button'; b.addEventListener('click', () => { r[3](o[1]); sync(); }); seg.appendChild(b); });
      sync(); line.append(el('div', 'set-label', r[0]), seg); box.appendChild(line);
    });
    return box;
  }
  function keySection(opts) {
    const o = opts || {};
    const box = el('div', 'set-row set-key');
    const stat = el('p', 'set-key-stat'); stat.setAttribute('role', 'status');
    const dot = el('i'); dot.setAttribute('aria-hidden', 'true');
    const statT = el('span');
    stat.append(dot, statT);
    const field = el('div', 'set-key-field');
    const input = el('input', 'set-key-input');
    input.type = 'password'; input.placeholder = 'sk-ant-…'; input.autocomplete = 'off'; input.spellcheck = false;
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('aria-label', 'Anthropic API key');
    ['data-1p-ignore', 'data-bwignore'].forEach(a => input.setAttribute(a, ''));
    input.setAttribute('data-lpignore', 'true'); input.setAttribute('data-form-type', 'other');
    const save = el('button', 'set-key-save', 'Save key'); save.type = 'button';
    field.append(input, save);
    const has = el('div', 'set-key-set');
    const repl = el('button', 'set-action set-key-replace', 'Replace'); repl.type = 'button';
    const del = el('button', 'set-action danger set-key-remove', 'Remove'); del.type = 'button';
    has.append(repl, del);
    const cancel = el('button', 'set-action set-key-cancel', 'Cancel'); cancel.type = 'button';
    const line = el('div', 'set-key-opts');
    const remL = el('label', 'set-key-rem');
    const rem = el('input'); rem.type = 'checkbox';
    remL.append(rem, el('span', null, 'Remember on this device'));
    const get = el('a', 'set-key-get'); get.href = 'https://console.anthropic.com/settings/keys'; get.target = '_blank'; get.rel = 'noopener noreferrer';
    get.append(el('span', null, 'Get a key'), ixSvg('out', 'set-key-getic'));
    line.append(remL, cancel, get);
    const facts = el('p', 'set-key-facts');
    facts.append(ixSvg('lock', 'set-key-lock'), el('span', null, 'Used only on this device, sent only to api.anthropic.com, never logged or uploaded; spend is on your own account.'));
    const facts4 = el('ul', 'set-key-facts4');
    [['device', 'Used only on this device'], ['send', 'Sent only to api.anthropic.com'], ['nolog', 'Never logged or uploaded'], ['spend', 'Spend is on your own account']].forEach(f => {
      const li = el('li'); li.append(ixSvg(f[0], 'set-key-fic'), el('span', null, f[1])); facts4.appendChild(li);
    });
    box.append(stat, field, has, line, facts, facts4);
    box.insertBefore(aiChoices(), facts);
    let replacing = false;
    const paint = () => {
      const on = !!(FM.aiKey && FM.aiKey.has());
      if (!on) replacing = false;
      statT.textContent = on ? (FM.aiKey.remembered() ? 'Key set, remembered on this device' : 'Key set for this session') : 'No key yet';
      box.classList.toggle('has-key', on);
      field.hidden = on && !replacing;
      has.hidden = !on || replacing;
      cancel.hidden = !replacing;
      if (on) rem.checked = FM.aiKey.remembered();
    };
    const changed = () => {
      paint();
      if (FM.aiPanel && FM.aiPanel.refreshKey) { try { FM.aiPanel.refreshKey(); } catch (e) {} }
      if (o.onChange) { try { o.onChange(); } catch (e) {} }
    };
    save.addEventListener('click', () => {
      const v = input.value.trim();
      input.value = '';
      if (!FM.aiKey.looksValid(v)) { input.classList.add('bad'); input.placeholder = 'That does not look like an sk-ant- key'; return; }
      FM.aiKey.set(v, rem.checked);
      input.classList.remove('bad'); input.placeholder = 'sk-ant-…';
      replacing = false;
      changed();
      if (FM.toast) FM.toast('Key saved', 2200);
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
    rem.addEventListener('change', () => { if (FM.aiKey.has()) { FM.aiKey.set(FM.aiKey.get(), rem.checked); changed(); } });
    repl.addEventListener('click', () => {
      replacing = true; input.value = ''; paint();
      try { input.focus({ preventScroll: true }); } catch (e) {}
    });
    cancel.addEventListener('click', () => { replacing = false; input.value = ''; input.classList.remove('bad'); input.placeholder = 'sk-ant-…'; paint(); });
    del.addEventListener('click', async () => {
      const running = !!(FM.ai && FM.ai.isRunning && FM.ai.isRunning());
      const ok = FM.ask ? await FM.ask({ title: 'Remove your key?', message: 'Ask & edit stops working until you add one again.' + (running ? ' The scene being built now is stopped.' : ''), ok: 'Remove', cancel: 'Keep it', danger: true }) : true;
      if (!ok) return;
      if (running && FM.ai.cancel) FM.ai.cancel();
      FM.aiKey.forget(); rem.checked = false; replacing = false;
      changed();
      if (FM.toast) FM.toast('Key removed from this device', 1800);
    });
    box._input = input;
    paint();
    return box;
  }
  let keySheetEl = null;
  function keySheetOn() { return lookOn() && !!(FM._fullLook && FM._fullLook()); }
  function keySheet(opts) {
    if (keySheetEl) return keySheetEl;
    const o = opts || {};
    const scrim = el('div', 'set-ksheet-scrim');
    const sh = el('section', 'set-ksheet');
    sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'Your Anthropic key');
    const top = el('div', 'set-ksheet-top');
    const bk = el('button', 'set-ksheet-back'); bk.type = 'button'; bk.setAttribute('aria-label', 'Back to Ask & edit');
    bk.append(ixSvg('back', 'set-ixbackic'), el('span', null, 'Ask & edit'));
    const x = el('button', 'set-ksheet-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    x.appendChild(ixSvg('x', 'set-ksheet-xic'));
    top.append(bk, x);
    const ks = keySection();
    sh.append(top, el('h2', 'set-ksheet-title', 'Your Anthropic key'), ks);
    scrim.appendChild(sh);
    const vv = window.visualViewport;
    if (FM.sheetPull) FM.sheetPull(sh, { close: () => shut(true) });
    const lift = () => { if (vv) sh.style.setProperty('--ks-kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px'); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); } };
    const wide = window.matchMedia ? window.matchMedia('(min-width: 701px)') : null;
    const beside = () => { if (FM._aiLeft) FM._aiLeft('n-key-left', !!keySheetEl && !!wide && wide.matches); };
    function shut(backTo) {
      if (!keySheetEl) return;
      keySheetEl = null; beside();
      if (wide && wide.removeEventListener) wide.removeEventListener('change', beside);
      document.removeEventListener('keydown', onKey, true);
      if (vv) { vv.removeEventListener('resize', lift); vv.removeEventListener('scroll', lift); }
      const a = document.activeElement; if (a && sh.contains(a) && a.blur) a.blur();
      scrim.remove();
      if (backTo && o.onClose) { try { o.onClose(); } catch (e) {} }
    }
    bk.addEventListener('click', () => shut(true));
    x.addEventListener('click', () => shut(false));
    let downOut = false;
    scrim.addEventListener('pointerdown', e => { downOut = e.target === scrim; });
    scrim.addEventListener('click', e => { const was = downOut; downOut = false; if (was && e.target === scrim) shut(true); });
    document.addEventListener('keydown', onKey, true);
    if (vv) { vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); }
    lift();
    document.body.appendChild(scrim);
    keySheetEl = scrim; scrim._close = shut; beside();
    if (wide && wide.addEventListener) wide.addEventListener('change', beside);
    if (!(FM.aiKey && FM.aiKey.has())) { try { ks._input.focus({ preventScroll: true }); } catch (e) {} }
    return scrim;
  }
  function restoreSaid(r) {
    const rd = r.drafts || 0, rp = r.restored - rd;
    const some = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ' and more' : ''), failed = r.failed || [], bare = r.bare || [];
    return 'Restored ' + rp + (rp === 1 ? ' project' : ' projects') + (rd ? ' and ' + rd + (rd === 1 ? ' draft' : ' drafts') : '') + '.'
      + (failed.length ? ' ' + failed.length + ' could not be restored: ' + some(failed) + '.' : '')
      + (bare.length ? ' Clips are missing in ' + some(bare) + '.' : '')
      + (r.full ? ' Storage is full: keep the file, delete a project you no longer need, then restore again.' : '');
  }

  FM.settings = {
    init() { load(); apply(); },
    _restoreSaid: restoreSaid,
    topTest: () => topTest(),
    get(k) { return k ? state[k] : Object.assign({}, state); },
    set(k, v) { state[k] = v; save(); apply(); },
    onChange(fn) { if (typeof fn === 'function') listeners.push(fn); },
    open(opts) {
      if (!scrim) build();
      scrim.remove(); scrim = null; panel = null; build();
      cogBack = !!(opts && opts.fromCog);
      if (cogBack) {
        scrim.classList.add('set-from-cog');
        const x = panel.querySelector('.set-close');
        if (x) { x.textContent = '‹'; x.classList.remove('fm-x'); x.classList.add('set-back'); x.setAttribute('aria-label', 'Back to the settings cog'); }
      }
      void panel.offsetWidth;
      requestAnimationFrame(() => { if (scrim) scrim.classList.add('open'); });
      document.body.classList.add('set-open');
      _onClose = null;
      if (escBound) document.removeEventListener('keydown', escBound);
      escBound = e => {
        if (e.key !== 'Escape' || !FM.settings.isOpen()) return;
        e.preventDefault();
        if (FM.shortcuts && FM.shortcuts.isOpen && FM.shortcuts.isOpen()) { FM.shortcuts.hide(); return; }
        FM.settings.close();
      };
      document.addEventListener('keydown', escBound);
    },
    close(opts) {
      if (!scrim) return;
      document.body.classList.remove('set-open');
      const back = (opts && opts.handBack === false) ? null : _onClose; _onClose = null;
      if (back) setTimeout(() => { if (FM.settings.isOpen()) return; try { back(); } catch (e) {} }, 280);
      cogBack = false;
      scrim.classList.remove('open', 'set-from-cog');
      if (escBound) { document.removeEventListener('keydown', escBound); escBound = null; }
      const s = scrim; scrim = null; panel = null;
      setTimeout(() => s.remove(), 260);
    },
    isOpen() { return !!scrim; },
    openAt(which, opts) {
      FM.settings.open();
      _onClose = (opts && typeof opts.onClose === 'function') ? opts.onClose : null;
      const id = which === 'aikey' ? 'set-aikey' : String(which || '');
      const target = id && document.getElementById(id);
      if (!target) return false;
      if (panel && panel._ixGo) panel._ixGo(target);
      requestAnimationFrame(() => {
        try { target.scrollIntoView({ block: 'start' }); } catch (e) {}
        target.classList.add('set-flash');
        setTimeout(() => target.classList.remove('set-flash'), 1400);
        const fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
        const f = target.querySelector('input[type=password]');
        if (fine && f) { try { f.focus({ preventScroll: true }); } catch (e) {} }
      });
      return true;
    },
    toggle() { if (FM.settings.isOpen()) FM.settings.close(); else FM.settings.open(); },
  };
  FM.settings.keySheet = keySheet;
  FM.settings.keySheetOn = keySheetOn;
  window.addEventListener('fm-look', () => { try { if (FM.refreshAll) FM.refreshAll(); if (FM.requestRender) FM.requestRender(); } catch (e) {} });
  window.addEventListener('fm-look', () => {
    if (!panel || !scrim || panel.classList.contains('set-ix-on') === ixOn()) return;
    again('look');
  });
  function again(at) {
    const back = _onClose, cog = cogBack;
    FM.settings.open(cog ? { fromCog: true } : undefined);
    _onClose = back;
    const pg = at && panel && panel.querySelector('.set-ixpage[data-ix="' + at + '"]');
    if (pg && panel._ixGo) panel._ixGo(pg);
  }
  const ixMq = window.matchMedia && window.matchMedia('(min-width: 701px)');
  if (ixMq && ixMq.addEventListener) ixMq.addEventListener('change', () => {
    if (!panel || !scrim || !panel.classList.contains('set-ix-on') || panel.classList.contains('set-ix-wide') === ixMq.matches) return;
    const at = panel._ixAt, f = document.activeElement;
    if (f && panel.contains(f) && f.blur) f.blur();
    if (panel) again(at);
  });

  load();
})(window.FM);
