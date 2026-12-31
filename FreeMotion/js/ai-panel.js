window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function isPhone() { return window.matchMedia('(max-width: 700px)').matches; }
  function lookKeyless() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()); }
  window.addEventListener('fm-look', function () { if (panelEl && mode === 'compose') setMode('compose'); });

  var EXAMPLES = [
    '30s product reel: three fast cuts, punch-in on the name, upbeat captions',
    'Elegant event intro: the date slides in, the venue pops, a gold seal spins on',
    'Bold quote card: big kinetic text on a gradient, slow zoom, energetic',
    'Calm wellness opener: soft palette, gentle float, fade-up title',
    'Retro VHS title: neon colours, glitchy slide-in, scanline vibe',
    'Sale announcement: “50% OFF” pops huge, accent shapes orbit, fast pacing',
  ];

  var panelEl, bodyEl, keyForm, compose, progress, promptInput, ringFill, ringText, rowsWrap, doneBar, fields = {};
  var rows = {};
  var mode = 'compose';

  function init() {
    if (document.getElementById('ai-panel')) return;
    buildEntry();
    buildPanel();
    if (FM.aiBudget) FM.aiBudget.onChange(updateRing);
    window.addEventListener('resize', function () { if (!isPhone()) {} });
    window.addEventListener('fm-look', mad2Sync);
    window.addEventListener('resize', mad2Sync);
    mad2Sync();
  }
  function buildEntry() {}

  function buildPanel() {
    panelEl = el('div'); panelEl.id = 'ai-panel';

    var grab = el('button', 'ai-grab'); grab.id = 'ai-grab'; grab.type = 'button'; grab.setAttribute('aria-label', 'Close');
    grab.appendChild(el('span', 'grab-bar'));
    grab.addEventListener('click', hide);
    panelEl.appendChild(grab);
    if (FM.sheetPull) FM.sheetPull(panelEl, { open: function () { return panelEl.classList.contains('open'); }, close: hide });
    var head = el('div', 'ai-head');
    var titleWrap = el('div', 'ai-title');
    { const sp = el('span', 'ai-spark'); sp.innerHTML = '<svg class="ai-spark-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 5.5c.7 4.3 2.7 6.3 7 7-4.3.7-6.3 2.7-7 7-.7-4.3-2.7-6.3-7-7 4.3-.7 6.3-2.7 7-7z"/><path d="M18.5 2.8c.25 1.4.9 2.05 2.3 2.3-1.4.25-2.05.9-2.3 2.3-.25-1.4-.9-2.05-2.3-2.3 1.4-.25 2.05-.9 2.3-2.3z"/></svg>'; titleWrap.appendChild(sp); }
    titleWrap.appendChild(el('span', null, 'Director'));
    head.appendChild(titleWrap);
    var ring = el('div', 'ai-ring'); ring.title = 'Estimated spend on your key';
    ring.innerHTML = '<svg viewBox="0 0 36 36"><circle class="ring-bg" cx="18" cy="18" r="15.5"/><circle class="ring-fill" cx="18" cy="18" r="15.5"/></svg>';
    ringText = el('span', 'ring-text', '0¢'); ring.appendChild(ringText);
    ringFill = ring.querySelector('.ring-fill');
    head.appendChild(ring);
    var close = el('button', 'ai-close', '✕'); close.title = 'Close'; close.addEventListener('click', hide);
    if (FM.drawnX) FM.drawnX(close, 20);
    head.appendChild(close);
    panelEl.appendChild(head);

    bodyEl = el('div', 'ai-body');
    keyForm = el('div', 'ai-keyform');
    keyForm.appendChild(el('div', 'ai-kf-title', 'Connect your Anthropic key'));
    var saveBtn = el('button', 'ai-btn ai-btn-accent ai-keysettings', 'Add your key in Settings');
    saveBtn.addEventListener('click', openKeySettings);
    keyForm.appendChild(saveBtn);
    var orRow = el('div', 'ai-or');
    var demoLink = el('button', 'ai-link');
    (function () { var m = FM.drawnIcon && FM.drawnIcon('play'); if (m) demoLink.appendChild(m); demoLink.appendChild(document.createTextNode('Watch a demo run')); })();
    demoLink.addEventListener('click', function () { runDemo(); });
    var tmplLink = el('button', 'ai-link', 'Build a scene without a key');
    tmplLink.addEventListener('click', function () { buildTemplate(); });
    orRow.appendChild(demoLink); orRow.appendChild(tmplLink);
    keyForm.appendChild(orRow);
    var keyLink = el('a', 'ai-getkey', 'Get a key → console.anthropic.com'); keyLink.href = 'https://console.anthropic.com/settings/keys'; keyLink.target = '_blank'; keyLink.rel = 'noopener';
    keyForm.appendChild(keyLink);
    bodyEl.appendChild(keyForm);
    compose = el('div', 'ai-compose');
    promptInput = el('textarea', 'ai-prompt'); promptInput.placeholder = 'Describe the video you want…'; promptInput.rows = 3;
    compose.appendChild(promptInput);
    var exWrap = el('div', 'ai-examples');
    EXAMPLES.forEach(function (ex) { var c = el('button', 'ai-chip', ex.split(': ')[0]); c.title = ex; c.addEventListener('click', function () { promptInput.value = ex; promptInput.focus(); }); exWrap.appendChild(c); });
    compose.appendChild(exWrap);

    var grid = el('div', 'ai-fields');
    fields.style = addField(grid, 'Style', 'text', null, 'punchy, elegant, retro…');
    fields.pacing = addField(grid, 'Pacing', 'select', ['', 'slow', 'medium', 'fast']);
    fields.duration = addField(grid, 'Duration', 'select', ['', '4', '6', '10', '15']);
    fields.aspect = addField(grid, 'Aspect', 'select', ['', '9:16', '16:9', '1:1', '4:5']);
    compose.appendChild(grid);

    var polishRow = el('label', 'ai-polish');
    fields.deep = el('input'); fields.deep.type = 'checkbox';
    polishRow.appendChild(fields.deep); polishRow.appendChild(el('span', null, 'Deep polish'));
    compose.appendChild(polishRow);

    var genBtn = el('button', 'ai-btn ai-btn-accent ai-generate');
    genBtn.innerHTML = '<svg class="ai-spark-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 5.5c.7 4.3 2.7 6.3 7 7-4.3.7-6.3 2.7-7 7-.7-4.3-2.7-6.3-7-7 4.3-.7 6.3-2.7 7-7z"/><path d="M18.5 2.8c.25 1.4.9 2.05 2.3 2.3-1.4.25-2.05.9-2.3 2.3-.25-1.4-.9-2.05-2.3-2.3 1.4-.25 2.05-.9 2.3-2.3z"/></svg>'; genBtn.appendChild(document.createTextNode('Generate scene'));
    genBtn.addEventListener('click', function () { startRun({}); });
    compose.appendChild(genBtn);
    var keyNote = el('button', 'ai-keynote', '');
    keyNote.addEventListener('click', openKeySettings);
    compose.appendChild(keyNote);
    compose._keyNote = keyNote;
    bodyEl.appendChild(compose);
    progress = el('div', 'ai-progress');
    rowsWrap = el('div', 'ai-rows');
    progress.appendChild(rowsWrap);
    doneBar = el('div', 'ai-donebar');
    progress.appendChild(doneBar);
    bodyEl.appendChild(progress);

    panelEl.appendChild(bodyEl);
    document.body.appendChild(panelEl);
    panelEl.inert = true;
    setMode(FM.aiKey.has() ? 'compose' : 'key');
  }

  function addField(grid, label, type, options, ph) {
    var wrap = el('div', 'ai-field'); if (type === 'select') wrap.dataset.sel = '';
    wrap.appendChild(el('label', null, label));
    var input;
    if (type === 'select') {
      input = el('select');
      options.forEach(function (o) { var op = el('option', null, o === '' ? 'auto' : o); op.value = o; input.appendChild(op); });
    } else { input = el('input'); input.type = 'text'; if (ph) input.placeholder = ph; }
    wrap.appendChild(input); grid.appendChild(wrap);
    return input;
  }

  function setMode(m) {
    mode = m;
    keyForm.classList.toggle('on', m === 'key');
    compose.classList.toggle('on', m === 'compose');
    progress.classList.toggle('on', m === 'running' || m === 'done');
    var mine = m === 'compose' && compose._keyNote && !panelEl.classList.contains('aid-mad2');
    if (mine && lookKeyless()) compose._keyNote.textContent = FM.aiKey.has() ? 'Key set · change in Settings' : 'No key yet · add one in Settings';
    else if (mine) {
      compose._keyNote.textContent = FM.aiKey.has() ? ('Key: ' + FM.aiKey.masked() + ' · change in Settings') : 'No key: using demo/templates · add one in Settings';
    }
    if (m === 'compose') mad2Key();
    var gen = compose.querySelector('.ai-generate');
    if (gen) gen.disabled = m === 'running' && panelEl.classList.contains('aid-mad2');
  }

  function gatherChips() {
    var c = {};
    if (fields.style.value.trim()) c.style = fields.style.value.trim();
    if (fields.pacing.value) c.pacing = fields.pacing.value;
    if (fields.duration.value) c.duration = fields.duration.value;
    if (fields.aspect.value) c.aspect = fields.aspect.value;
    var p = promptInput.value.trim();
    if (p) c.subject = p.split(/[.,\n]/)[0].slice(0, 60);
    return c;
  }

  function startRun(opts) {
    opts = opts || {};
    var prompt = promptInput.value.trim();
    if (!prompt && !fields.style.value.trim()) { promptInput.classList.add('bad'); promptInput.placeholder = 'Tell me what to make first…'; promptInput.focus(); return; }
    if (!opts.dryRun && FM.aiKey && !FM.aiKey.has()) { buildTemplate(); return; }
    setMode('running');
    var chips = gatherChips();
    FM.ai.generateScene(prompt, chips, { deepPolish: fields.deep.checked, dryRun: !!opts.dryRun });
  }
  function runDemo() { promptInput.value = promptInput.value || EXAMPLES[0]; setMode('running'); FM.ai.generateScene(promptInput.value.trim(), gatherChips(), { dryRun: true }); }

  function buildTemplate() {
    setMode('running');
    reset();
    row('tmpl', 'Building a template scene', 'active', null, 'No key');
    setTimeout(function () {
      var r = FM.aiTemplates.build(gatherChips());
      row('tmpl', 'Built a template scene', 'done', r.applied, 'No key');
      done({ layersAdded: r.applied, template: true });
    }, 150);
  }
  function reset() {
    rows = {}; rowsWrap.textContent = ''; doneBar.textContent = ''; setMode('running'); updateRing();
    var cancel = el('button', 'ai-btn ai-cancel', 'Cancel and keep what\'s built');
    cancel.addEventListener('click', function () { FM.ai.cancel(); cancel.disabled = true; cancel.textContent = 'Finishing…'; });
    doneBar.appendChild(cancel);
  }

  function row(id, label, state, count, tag, rerollable) {
    var r = rows[id];
    if (!r) {
      r = el('div', 'ai-row');
      r._dot = el('span', 'ai-dot');
      r._label = el('span', 'ai-rowlabel');
      r._meta = el('span', 'ai-rowmeta');
      r._reroll = el('button', 'ai-reroll', '↻'); r._reroll.title = 'Re-roll this part'; r._reroll.style.display = 'none';
      r._reroll.addEventListener('click', function (e) { e.stopPropagation(); if (FM.ai && FM.ai.rerollTask) FM.ai.rerollTask(id); });
      r.appendChild(r._dot); r.appendChild(r._label); r.appendChild(r._meta); r.appendChild(r._reroll);
      rows[id] = r; rowsWrap.appendChild(r);
    }
    r.className = 'ai-row ' + (state || 'queued');
    r._label.textContent = label || '';
    var meta = tag || '';
    if (count != null) meta = (count + ' op' + (count === 1 ? '' : 's')) + (tag ? ' · ' + tag : '');
    if (state === 'skipped') meta = tag || 'used scaffold';
    r._meta.textContent = meta;
    if (r._reroll) r._reroll.style.display = (rerollable && state === 'done') ? '' : 'none';
  }

  function note(msg) { var n = el('div', 'ai-note', msg); rowsWrap.appendChild(n); }
  function criticThumbs(beforeB64, afterB64) {
    var prev = rowsWrap.querySelector('.ai-thumbs'); if (prev) prev.remove();
    var wrap = el('div', 'ai-thumbs');
    [['Before', beforeB64], ['After', afterB64]].forEach(function (pair) {
      var col = el('div', 'ai-thumb');
      var img = document.createElement('img'); img.alt = pair[0]; img.src = 'data:image/png;base64,' + pair[1];
      col.appendChild(img); col.appendChild(el('span', null, pair[0]));
      wrap.appendChild(col);
    });
    var critic = rows['critic'];
    if (critic && critic.nextSibling) rowsWrap.insertBefore(wrap, critic.nextSibling);
    else rowsWrap.appendChild(wrap);
  }

  function done(info) {
    mode = 'done';
    { const gen = compose.querySelector('.ai-generate'); if (gen) gen.disabled = false; }
    doneBar.textContent = '';
    var msg = info && info.left ? 'Stopped. You opened another project. What was built is kept in “' + info.left + '”.'
      : info && info.cancelled ? 'Stopped. Kept what was built.' : (info && info.template ? 'Template ready. Edit anything.' : 'Done! ' + ((info && info.layersAdded) || 0) + ' layers. All editable.');
    var summary = el('div', 'ai-summary', msg);
    if (!(info && (info.left || info.cancelled))) summary.classList.add('aid-ok');
    doneBar.appendChild(summary);
    var refineWrap = el('div', 'ai-refine');
    var ri = el('input', 'ai-input ai-refine-input'); ri.type = 'text'; ri.placeholder = 'Refine: e.g. “make the title gold”'; ri.spellcheck = false;
    var rb = el('button', 'ai-btn', 'Refine');
    var go = function () {
      var v = ri.value.trim(); if (!v) return;
      rb.disabled = true; rb.textContent = '…';
      Promise.resolve(FM.ai.refine(v)).then(function () { rb.disabled = false; rb.textContent = 'Refine'; ri.value = ''; });
    };
    rb.addEventListener('click', go);
    ri.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    refineWrap.appendChild(ri); refineWrap.appendChild(rb);
    doneBar.appendChild(refineWrap);

    var actions = el('div', 'ai-doneactions');
    var newBtn = el('button', 'ai-btn'); newBtn.innerHTML = '<svg class="ai-spark-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 5.5c.7 4.3 2.7 6.3 7 7-4.3.7-6.3 2.7-7 7-.7-4.3-2.7-6.3-7-7 4.3-.7 6.3-2.7 7-7z"/><path d="M18.5 2.8c.25 1.4.9 2.05 2.3 2.3-1.4.25-2.05.9-2.3 2.3-.25-1.4-.9-2.05-2.3-2.3 1.4-.25 2.05-.9 2.3-2.3z"/></svg>'; newBtn.appendChild(document.createTextNode('New scene')); newBtn.addEventListener('click', function () { setMode('compose'); });
    var editBtn = el('button', 'ai-btn ai-btn-accent', 'Edit it'); editBtn.addEventListener('click', hide);
    actions.appendChild(newBtn); actions.appendChild(editBtn);
    doneBar.appendChild(actions);
    if (FM.ai && FM.ai.isRunning && !FM.ai.isRunning()) {}
  }

  function error(msg) {
    var e = el('div', 'ai-error', msg);
    rowsWrap.appendChild(e);
    doneBar.textContent = '';
    var retry = el('button', 'ai-btn', 'Back'); retry.addEventListener('click', function () { setMode(FM.aiKey.has() ? 'compose' : 'key'); });
    doneBar.appendChild(retry);
  }

  function updateRing() {
    if (!ringFill) return;
    var frac = FM.aiBudget ? FM.aiBudget.fraction() : 0;
    var circ = 2 * Math.PI * 15.5;
    ringFill.style.strokeDasharray = circ.toFixed(1);
    ringFill.style.strokeDashoffset = (circ * (1 - frac)).toFixed(1);
    ringFill.classList.toggle('over', frac >= 1);
    if (ringText) ringText.textContent = FM.aiBudget ? FM.aiBudget.spentLabel() : '0¢';
  }
  var AID_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 10l4.5 4.5 4.5-4.5"/></svg>';
  var AID_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var aidBox = null, aidPills = null, aidPill = {}, aidPolish = null;
  function mad2On() { return !!(FM._fullLook && FM._fullLook()); }
  function aidMark(cls, markup) { var s = el('span', cls); s.innerHTML = markup; return s; }
  function mad2Build() {
    if (aidBox) return;
    aidBox = el('div', 'aid-box');
    aidPills = el('div', 'aid-pills');
    aidPills.setAttribute('role', 'group'); aidPills.setAttribute('aria-label', 'Brief');
    var sw = el('label', 'aid-pill aid-pill-style');
    var si = el('input', 'aid-style'); si.type = 'text'; si.placeholder = 'Style'; si.size = 5; si.spellcheck = false; si.autocomplete = 'off';
    si.setAttribute('aria-label', 'Style');
    si.addEventListener('input', function () { fields.style.value = si.value; promptInput.classList.remove('bad'); mad2Pills(); });
    sw.appendChild(si); aidPills.appendChild(sw); aidPill.style = si;
    [['pacing', 'Pacing'], ['duration', 'Duration'], ['aspect', 'Aspect']].forEach(function (p) {
      var b = el('button', 'aid-pill'); b.type = 'button'; b.setAttribute('data-field', p[0]); b.setAttribute('aria-haspopup', 'menu');
      b.appendChild(el('span', 'aid-pill-l', p[1])); b.appendChild(el('span', 'aid-pill-v'));
      b.appendChild(aidMark('aid-chev', AID_CHEV));
      b.addEventListener('click', function () { mad2Menu(p[0], b); });
      aidPills.appendChild(b); aidPill[p[0]] = b;
    });
    var dp = el('button', 'aid-pill aid-pill-deep', 'Deep polish'); dp.type = 'button';
    dp.addEventListener('click', function () { fields.deep.checked = !fields.deep.checked; mad2Pills(); });
    aidPills.appendChild(dp); aidPill.deep = dp;
    aidBox.appendChild(aidPills);
    [].forEach.call(compose.querySelectorAll('.ai-examples > .ai-chip'), function (c) {
      var at = String(c.title || '').indexOf(': ');
      if (at > 0 && !c.querySelector('.aid-ex-d')) c.appendChild(el('span', 'aid-ex-d', c.title.slice(at + 2)));
    });
    promptInput.addEventListener('input', function () { if (aidBox && panelEl.classList.contains('aid-mad2')) mad2Pills(); });
    [].forEach.call(compose.querySelectorAll('.ai-examples > .ai-chip'), function (c) { c.addEventListener('click', function () { if (panelEl.classList.contains('aid-mad2')) mad2Pills(); }); });
    var pr = compose.querySelector('.ai-polish');
    if (pr) { aidPolish = el('span', 'aid-polish-l', 'Deep polish'); pr.appendChild(aidPolish); }
  }
  function mad2Pills() {
    if (!aidPills) return;
    var si = aidPill.style;
    if (document.activeElement !== si) si.value = fields.style.value;
    si.size = Math.max(5, si.value.length + 1);
    si.parentNode.classList.toggle('on', !!fields.style.value.trim());
    ['pacing', 'duration', 'aspect'].forEach(function (k) {
      var sel = fields[k], b = aidPill[k], o = sel.options[sel.selectedIndex], v = o ? o.textContent : 'auto';
      b.querySelector('.aid-pill-v').textContent = v;
      b.classList.toggle('on', !!sel.value);
      b.setAttribute('aria-label', b.firstChild.textContent + ': ' + v);
    });
    aidPill.deep.classList.toggle('on', !!fields.deep.checked);
    aidPill.deep.setAttribute('aria-pressed', fields.deep.checked ? 'true' : 'false');
    var p = promptInput.value;
    [].forEach.call(compose.querySelectorAll('.ai-examples > .ai-chip'), function (c) {
      var on = !!p && c.title === p;
      c.classList.toggle('aid-on', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function mad2Menu(key, b) {
    var sel = fields[key];
    if (!sel || !FM.contextMenu) return;
    var r = b.getBoundingClientRect();
    var items = [].map.call(sel.options, function (o) {
      var on = o.value === sel.value;
      return { label: o.textContent, iconEl: on ? aidMark('ctx-ic aid-tick', AID_TICK) : el('span', 'ctx-ic'),
        action: function () { sel.value = o.value; mad2Pills(); if (b.isConnected) b.focus({ preventScroll: true }); } };
    });
    FM.contextMenu.show(r.left, r.bottom + 4, items, { from: r, opener: b, up: true });
  }
  function mad2Key() {
    var n = compose && compose._keyNote;
    if (!n || !panelEl.classList.contains('aid-mad2')) return;
    var s = (FM.aiKey && FM.aiKey.has()) ? 'Key in use' : 'No key';
    if (!n.firstElementChild || !n.firstElementChild.classList.contains('aid-key-s')) {
      n.textContent = '';
      n.appendChild(el('span', 'aid-key-s'));
      n.appendChild(el('span', 'aid-key-d', ' · '));
      n.appendChild(el('span', 'aid-key-go', 'Settings'));
    }
    if (n.firstElementChild.textContent !== s) n.firstElementChild.textContent = s;
    n.setAttribute('aria-label', s + ', Settings');
  }
  function mad2Place(on) {
    if (!on) { panelEl.style.removeProperty('--aid-top'); return; }
    var line = FM.mobile && FM.mobile.sheetLine ? FM.mobile.sheetLine() : 0;
    var tr = document.getElementById('transport'), r = tr ? tr.getBoundingClientRect() : null;
    if (line > 0 && r && r.height > 0 && r.top >= line - 1 && r.bottom <= line + 120 && window.innerHeight - r.bottom >= 200) line = Math.round(r.bottom);
    if (line > 0) panelEl.style.setProperty('--aid-top', line + 'px'); else panelEl.style.removeProperty('--aid-top');
  }
  function mad2Sync() {
    if (!panelEl) return;
    var on = mad2On(), had = panelEl.classList.contains('aid-mad2'), open = panelEl.classList.contains('open');
    if (on) mad2Build();
    if (on !== had) {
      if (!open) panelEl.style.transition = 'none';
      panelEl.classList.toggle('aid-mad2', on);
      if (!open) { void panelEl.offsetWidth; panelEl.style.transition = ''; }
      if (on) { compose.insertBefore(aidBox, compose.firstChild); aidBox.insertBefore(promptInput, aidPills); }
      else {
        compose.insertBefore(promptInput, aidBox);
        if (aidBox.parentNode) aidBox.parentNode.removeChild(aidBox);
        if (compose._keyNote) compose._keyNote.removeAttribute('aria-label');
        if (mode === 'compose') setMode(mode);
      }
    }
    if (on && (on !== had || open)) { mad2Pills(); mad2Key(); }
    if (FM._aiLeft) FM._aiLeft('n-aid-left', on && open && !isPhone());
    mad2Place(on && open && isPhone());
  }
  FM._aiLeft = function (cls, on) {
    var b = document.body;
    if (!b || b.classList.contains(cls) === !!on) return;
    var vp = FM.viewport, keep = vp ? { x: vp.x, y: vp.y, scale: vp.scale } : null;
    b.classList.toggle(cls, !!on);
    try { if (FM.pcTransportRoom) FM.pcTransportRoom(); } catch (e) {}
    try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
    if (vp && keep && (vp.x !== keep.x || vp.y !== keep.y || vp.scale !== keep.scale)) { vp.x = keep.x; vp.y = keep.y; vp.scale = keep.scale; try { vp.apply(); } catch (e) {} }
    try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
    try { if (FM.fitBarsTogether) FM.fitBarsTogether(); } catch (e) {}
    try { if (FM.refreshPreviewScale) FM.refreshPreviewScale(); } catch (e) {}
  };
  function openKeySettings() {
    hide();
    if (FM.settings && FM.settings.openAt) FM.settings.openAt('aikey', { onClose: show });
  }
  function refreshKey() {
    if (!panelEl || mode === 'running' || mode === 'done') return;
    setMode(FM.aiKey.has() ? 'compose' : 'key');
  }
  function show() {
    if (FM.aiChat && FM.aiChat.isOpen && FM.aiChat.isOpen()) FM.aiChat.hide();
    if (FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone() && FM.mobile.close) FM.mobile.close();
    mad2Sync();
    panelEl.classList.add('open'); panelEl.inert = false;
    document.body.classList.add('ai-open');
    mad2Sync();
    if (mode === 'running') {} else setMode(FM.aiKey.has() ? 'compose' : 'key');
  }
  function hide() { panelEl.classList.remove('open'); panelEl.inert = true; document.body.classList.remove('ai-open'); mad2Sync(); }
  function toggle() { panelEl.classList.contains('open') ? hide() : show(); }

  FM.aiPanel = { show: show, hide: hide, toggle: toggle, refreshKey: refreshKey, isOpen: function () { return !!(panelEl && panelEl.classList.contains('open')); }, reset: reset, row: row, note: note, criticThumbs: criticThumbs, done: done, error: error,
    demoPrompt: EXAMPLES[0] };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.FM);
