window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function model() { return (FM.ai && FM.ai.MODELS && FM.ai.MODELS.esc) || 'claude-sonnet-4-6'; }

  var MAX_TURNS = 24;
  var panelEl, listEl, inputEl, sendBtn, statusEl;
  var messages = [];
  var pendingResults = [];
  var busy = false;

  var PERSONA =
    'You are the editing assistant inside FreeMotion, a mobile-first motion-graphics editor. The user ' +
    'talks to you about the project they already have open and you make the edit for them.\n\n' +
    'HOW TO ANSWER:\n' +
    '· To CHANGE the project, call emit_ops with the operations that do it. Say in one short sentence ' +
    'what you did, in plain words — "Made the title bigger and gave it a soft glow." Never list op names ' +
    'or ids back at the user; they are looking at the screen, not at JSON.\n' +
    '· To ANSWER A QUESTION, or when you need to know which layer they mean, just reply in words and ' +
    'call nothing. Asking "which one — the title or the subtitle?" is better than guessing on a project ' +
    'you cannot undo for them.\n' +
    '· If something is genuinely outside what the operations can do (importing a video or a song, ' +
    'splitting a clip, grouping, audio effects), SAY SO plainly and name the manual route. Do not ' +
    'pretend with a near-miss edit.\n\n' +
    'WHICH LAYER THEY MEAN: "this", "it", "that" mean the SELECTED layer when there is one — its id is ' +
    'in selectedId. Otherwise match on name or on the text it shows. Pass the layer\'s real id as `ref`.\n\n' +
    'TASTE: keep text inside safe margins and legible against what is behind it. Prefer one confident ' +
    'change over five timid ones. When they ask for a feeling ("make it pop", "calmer") pick concrete ' +
    'values and tell them what you picked, so they can ask for more or less.\n\n' +
    'Times are seconds. Colours are #rrggbb. z is the stacking index and 0 is the FRONT. A layer\'s `animated` lists its ' +
    'keyframed transform channels and what each reads at the playhead.\n\n' +
    'A WHOLE NEW VIDEO OR SCENE ("make me a 6 second product reel", "an intro for my channel") → call build_scene with their brief ' +
    '(and aspect, duration, pacing or style only when they said one). It plans, builds and reviews the whole scene in this project. ' +
    'Use emit_ops for changes to what is already there.';
  var BUILD_SCENE = {
    name: 'build_scene',
    description: 'Build a whole new animated scene into the open project from a plain-language brief (FreeMotion\'s scene builder: it plans, builds every part and reviews the look). Use only when the user asks for a new video or scene, not for a change to what is there.',
    input_schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'the brief in the user\'s own words, with anything they said about it' },
        aspect: { type: 'string', enum: ['9:16', '16:9', '1:1', '4:5'], description: 'only if they asked for a shape' },
        duration: { type: 'number', description: 'seconds, only if they said a length' },
        pacing: { type: 'string', enum: ['slow', 'medium', 'fast'] },
        style: { type: 'string', description: 'a few words: punchy, elegant, retro…' },
      },
      required: ['prompt'],
    },
  };
  var SHAPE_WORDS = /9\s*:\s*16|16\s*:\s*9|\b1\s*:\s*1\b|4\s*:\s*5|portrait|landscape|vertical|horizontal|square|widescreen/i;
  var STARTS_NEW = /^\s*(an?|new)\b.*\b(video|scene|reel|intro|outro|promo|advert|animation|title|card)\b/i;
  var ASK_VERB = /^(make|build|create|generate)$/;
  var KIND = /^(video|scene|reel|intro|outro|promo|advert|animation)$/;
  var END_KIND = /^(video|reel|intro|outro|promo|advert|ad|commercial|trailer|teaser|animation)$/;
  var OWNED = /^(the|this|that|my|our|your|its)$/;
  function wantsScene(text) {
    var s = String(text || '');
    if (STARTS_NEW.test(s)) return true;
    var w = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    var free = function (j) { return !(j > 0 && OWNED.test(w[j - 1])); };
    var v = -1;
    for (var i = 0; i < w.length; i++) { if (ASK_VERB.test(w[i])) { v = i; break; } }
    if (v >= 0) { for (var j = v + 1; j < w.length; j++) if (KIND.test(w[j]) && free(j)) return true; }
    var last = w.length - 1;
    return last >= 0 && END_KIND.test(w[last]) && !w.some(function (x) { return OWNED.test(x); });
  }
  var LENGTH = /\b(?![7-9]0s\b)(\d{1,3}(?:\.\d+)?)\s*-?\s*(seconds?|secs?|s(?!\s*-?\s*(?:style|retro|vibes?|look|aesthetic|theme|music)\b)|minutes?|mins?)\b/i;
  function lengthFrom(text) {
    var m = LENGTH.exec(String(text || ''));
    if (!m) return null;
    var n = parseFloat(m[1]) * (/^m/i.test(m[2]) ? 60 : 1);
    return isFinite(n) && n > 0 ? Math.max(2, Math.min(60, Math.round(n))) : null;
  }
  function titleFrom(subject) {
    var s = String(subject || '')
      .replace(/^\s*(please\s+)?((can|could|would|will)\s+you\s+)?(make|build|create|generate)\s+(me\s+|us\s+)?((an?|some)\s+)?/i, ' ')
      .replace(new RegExp(LENGTH.source + '(\\s+long)?', 'gi'), ' ')
      .replace(/\b(videos?|scenes?)\b/gi, ' ')
      .replace(/\s+/g, ' ').trim()
      .replace(/^((an?|the|for|about|of|on|with)\s+)+/i, '').trim();
    return s.split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
  }
  function chipsFrom(input, prompt, said) {
    var c = {}, i = input || {};
    if (['9:16', '16:9', '1:1', '4:5'].indexOf(i.aspect) >= 0 && (SHAPE_WORDS.test(String(said || '')) || !FM.scene.layers.length)) c.aspect = i.aspect;
    var d = Number(i.duration);
    if (isFinite(d) && d >= 2 && d <= 60) c.duration = String(Math.round(d));
    if (['slow', 'medium', 'fast'].indexOf(i.pacing) >= 0) c.pacing = i.pacing;
    if (typeof i.style === 'string' && i.style.trim()) c.style = i.style.trim().slice(0, 60);
    var subj = String(prompt || '').split(/[.,\n]/)[0].trim().slice(0, 60);
    if (subj) c.subject = subj;
    return c;
  }
  function sceneBlock() {
    var s = FM.scene, P = s.project;
    var layers = s.layers.map(function (l, i) {
      var o = { id: l.id, z: i, type: l.type, name: l.name, start: r2(l.start), duration: r2(l.duration) };
      if (l.type === 'text' && l.text) o.text = String(l.text).slice(0, 120);
      if (l.parent) o.parent = l.parent;
      var fx = (l.effects || []).map(function (e) { return e.type; });
      if (fx.length) o.effects = fx;
      var tr = l.transform || {}, anim = null;
      Object.keys(tr).forEach(function (k) { if (FM.isAnimated && FM.isAnimated(tr[k])) { anim = anim || {}; anim[k] = r2(FM.evalProp(tr[k], FM.time)); } });
      if (anim) o.animated = anim;
      if (l.visible === false) o.hidden = true;
      if (l.locked) o.locked = true;
      if (l.id === s.selectedId) o.selected = true;
      return o;
    });
    return 'CURRENT PROJECT — live, this is what is on their screen this second:\n' +
      JSON.stringify({
        project: { width: P.width, height: P.height, fps: P.fps, duration: r2(P.duration), background: P.background },
        playhead: r2(FM.time),
        selectedId: s.selectedId || null,
        layers: layers,
      });
  }
  function bubble(who, text) {
    if (who === 'ai') mac2Think(false);
    var b = el('div', 'aic-msg aic-' + who);
    b.appendChild(el('div', 'aic-bubble', text));
    listEl.appendChild(b);
    listEl.scrollTop = listEl.scrollHeight;
    return b;
  }
  function note(text, cls) {
    var n = el('div', 'aic-note' + (cls ? ' ' + cls : ''), text);
    listEl.appendChild(n);
    listEl.scrollTop = listEl.scrollHeight;
    return n;
  }
  var MARK = { queued: '·', active: '…', streaming: '…', done: '✓', skipped: '' };
  function rowMeta(state, count, tag) {
    if (state === 'skipped') return tag === 'budget cap' ? 'stopped at your spending cap' : 'skipped';
    return state === 'done' && count ? count + (count === 1 ? ' change' : ' changes') : '';
  }
  function chatSink() {
    var rows = {}, stop = null;
    var sink = {
      outcome: '',
      reset: function () {
        rows = {};
        if (stop) stop.remove();
        stop = el('button', 'aic-linkbtn aic-stop', 'Stop and keep what’s built');
        stop.type = 'button';
        stop.addEventListener('click', function () { if (FM.ai && FM.ai.cancel) FM.ai.cancel(); stop.disabled = true; stop.textContent = 'Finishing…'; });
        listEl.appendChild(stop);
        listEl.scrollTop = listEl.scrollHeight;
      },
      row: function (id, label, state, count, tag) {
        var r = rows[id];
        if (!r) { r = el('div', 'aic-note aic-row'); rows[id] = r; listEl.insertBefore(r, stop && stop.isConnected ? stop : null); }
        r.className = 'aic-note aic-row aic-row-' + (state || 'queued');
        var meta = rowMeta(state, count, tag);
        var mark = Object.prototype.hasOwnProperty.call(MARK, state) ? MARK[state] : '·';
        r.textContent = (mark ? mark + ' ' : '') + (label || '') + (meta ? ' · ' + meta : '');
        mac2Row(r, state, (label || '') + (meta ? ' · ' + meta : ''));
        listEl.scrollTop = listEl.scrollHeight;
      },
      note: function (msg) { note(msg); },
      done: function (info) {
        if (stop) { stop.remove(); stop = null; }
        info = info || {};
        var n = info.layersAdded || 0;
        var msg = info.left ? 'Stopped: you opened another project. What was built is kept in “' + info.left + '”.'
          : info.cancelled ? 'Stopped. I kept what was built.'
          : 'Built it: ' + n + (n === 1 ? ' layer' : ' layers') + ', all editable. One Undo takes the whole build back.';
        sink.outcome = info.left ? 'stopped: the user opened another project' : info.cancelled ? 'stopped by the user, kept what was built' : 'built the scene: ' + n + ' layers added';
        var said = bubble('ai', msg);
        sink.builtEl = info.left || info.cancelled ? null : said.firstChild;
      },
      error: function (msg) {
        if (stop) { stop.remove(); stop = null; }
        sink.outcome = 'the build failed: ' + (msg || 'error');
        note(msg || 'The scene build went wrong.', 'aic-err');
      },
    };
    return sink;
  }
  async function runBuild(prompt, chips, extra, undoneText) {
    prompt = String(prompt || '').trim().slice(0, 600);
    if (!prompt) return 'not run: no brief was given';
    if (FM.ai.isRunning && FM.ai.isRunning()) { note('A scene is already being built. Ask again when it finishes.', 'aic-warn'); return 'not run: another build is still running'; }
    var sink = chatSink(), before = undoneText ? layerIds() : null;
    var res = await FM.ai.generateScene(prompt, chips || {}, Object.assign({ sink: sink }, extra || {}));
    if (undoneText && sink.builtEl) followUndo(sink.builtEl, undoneText, addedSince(before));
    return sink.outcome || (res && res.error ? 'the build failed' : 'built');
  }
  var followed = [];
  function openPid() { return FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null; }
  function layerIds() { return ((FM.scene && FM.scene.layers) || []).map(function (l) { return l.id; }); }
  function addedSince(before) { return layerIds().filter(function (id) { return (before || []).indexOf(id) < 0; }); }
  function followUndo(node, undoneText, ids) {
    if (!node || !ids || !ids.length) return;
    followed.push({ node: node, built: node.textContent, undone: undoneText, ids: ids, pid: openPid() });
  }
  function onHistory() {
    if (!followed.length || !FM.scene) return;
    if (FM.collab && FM.collab.undoActive && FM.collab.undoActive()) return;
    var pid = openPid(), have = Object.create(null);
    FM.scene.layers.forEach(function (l) { have[l.id] = 1; });
    followed = followed.filter(function (f) { return f.node.isConnected; });
    followed.forEach(function (f) {
      if (f.pid !== pid) return;
      f.node.textContent = f.ids.some(function (id) { return have[id] === 1; }) ? f.built : f.undone;
    });
  }
  window.addEventListener('fm-history', onHistory);

  function setBusy(on) {
    busy = on;
    if (sendBtn) sendBtn.disabled = on;
    if (inputEl) inputEl.disabled = on && !mac2();
    if (statusEl) statusEl.textContent = on ? 'Thinking…' : '';
    mac2Think(on);
    if (!on) mac2Ctx();
  }
  function applyTurn(ops) {
    if (!ops || !ops.length) return null;
    var res; if (FM.perform) FM.perform.stop({ noReplay: true });
    FM.history.mute();
    var job = FM.jobBegin ? FM.jobBegin('ai applyTurn') : null;
    try {
      res = FM.aiOps.applyOps(ops, {});
    } finally {
      if (FM.jobEnd) FM.jobEnd(job);
      FM.history.unmute();
    }
    FM.refreshAll();
    FM.history.commit();
    var n = res.appliedCount, d = res.dropped.length;
    if (!n && !d) return null;
    var line = n + (n === 1 ? ' change' : ' changes') + ' applied';
    if (d) {
      var why = res.dropped.slice(0, 3).map(function (x) { return (x.op || 'op') + ': ' + x.reason; }).join('; ');
      line += ' · ' + d + ' skipped (' + why + (d > 3 ? '; …' : '') + ')';
    }
    return line;
  }

  async function send() {
    var text = (inputEl.value || '').trim();
    if (!text || busy) return;
    if (KEYLIKE.test(text)) {
      inputEl.value = ''; autosize();
      note('That looks like your API key. It goes in Settings → AI key, never in the chat. Nothing was sent.', 'aic-warn');
      var kb = el('button', 'aic-linkbtn', 'Open Settings → AI key');
      kb.type = 'button'; kb.addEventListener('click', openKeySettings);
      listEl.appendChild(kb); listEl.scrollTop = listEl.scrollHeight;
      return;
    }
    inputEl.value = '';
    autosize();
    bubble('me', text);

    if (!FM.ai.DRY_RUN && !FM.aiKey.has()) {
      var scene = wantsScene(text);
      note(scene ? 'Connect your Anthropic key first. It goes in Settings → AI key. Without one I can still build a starter scene from what you wrote, or show you a demo.'
        : 'Connect your Anthropic key first. It goes in Settings → AI key. Changes need it; without one I can only build a starter scene, if you ask for a whole new video.', 'aic-warn');
      var row = el('div', 'aic-btnrow');
      var b = el('button', 'aic-linkbtn', 'Add your key in Settings');
      b.type = 'button';
      b.addEventListener('click', openKeySettings);
      row.appendChild(b);
      if (scene) {
        var tb = el('button', 'aic-linkbtn aic-tmpl', 'Build a scene without a key');
        var db = el('button', 'aic-linkbtn aic-demo', 'Watch a demo');
        tb.type = 'button'; db.type = 'button';
        tb.addEventListener('click', function () {
          if (tb.disabled || (FM.ai.isRunning && FM.ai.isRunning())) return;
          tb.disabled = true; db.disabled = true;
          var chips = chipsFrom({}, text), len = lengthFrom(text), ttl = titleFrom(chips.subject);
          if (len) chips.duration = String(len);
          if (ttl) chips.subject = ttl; else delete chips.subject;
          var before = layerIds();
          var r = FM.aiTemplates.build(chips);
          followUndo(note('Built a starter scene: ' + r.applied + ' changes, all editable. One Undo takes it back.', 'aic-applied'), 'Undone. The starter scene was taken back.', addedSince(before));
        });
        db.addEventListener('click', async function () {
          if (busy || db.disabled || (FM.ai.isRunning && FM.ai.isRunning())) return;
          tb.disabled = true; db.disabled = true;
          setBusy(true);
          try { await runBuild((FM.aiPanel && FM.aiPanel.demoPrompt) || text, {}, { dryRun: true }, 'Undone. The demo scene was taken back.'); }
          finally { setBusy(false); }
        });
        row.appendChild(tb); row.appendChild(db);
      }
      listEl.appendChild(row);
      listEl.scrollTop = listEl.scrollHeight;
      return;
    }

    if (FM.aiAgent && FM.aiAgent.can()) { await work(text); return; }
    setBusy(true);
    var owed = pendingResults;
    var content = owed.slice();
    pendingResults = [];
    content.push({ type: 'text', text: sceneBlock() + '\n\nTHEY SAID: ' + text });
    var turn = { role: 'user', content: content };
    messages.push(turn);
    var home = FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null;
    try {
      var r;
      if (FM.ai.DRY_RUN) {
        r = FM.aiMock.chat(text, FM.scene);
      } else {
        r = await FM.ai.call(model(), FM.aiManifest.digest + '\n\n' + PERSONA, messages,
          [FM.aiManifest.tools.ops, BUILD_SCENE], { toolChoice: { type: 'auto' }, maxTokens: 1600 });
      }

      var blocks = r.content || [];
      var said = blocks.filter(function (b) { return b.type === 'text'; })
                       .map(function (b) { return b.text; }).join('\n').trim();
      var uses = blocks.filter(function (b) { return b.type === 'tool_use'; });

      messages.push({ role: 'assistant', content: blocks });
      mac2Think(false);
      var ops = [], builds = [];
      uses.forEach(function (u) {
        if (u.name === 'build_scene') builds.push(u);
        else if (u.input && Array.isArray(u.input.ops)) ops = ops.concat(u.input.ops);
      });
      var moved = home != null && FM.storage.openProjectId() !== home;
      var summary = moved ? null : applyTurn(ops);

      if (said) bubble('ai', said);
      else if (!summary && !moved && !builds.length) bubble('ai', 'Done.');
      if (moved && (ops.length || builds.length)) note('Not applied: you opened another project while I was answering. Ask again here if you want it in this one.', 'aic-warn');
      if (summary) note(summary, 'aic-applied');
      if (summary) mac2Applied(listEl.lastElementChild);
      if (!summary && !moved && !builds.length && !ops.length && said && mac2()) note('No changes', 'aic-none');
      var built = {};
      if (!moved && builds.length) {
        built[builds[0].id] = await runBuild(builds[0].input && builds[0].input.prompt, chipsFrom(builds[0].input, builds[0].input && builds[0].input.prompt, text));
        builds.slice(1).forEach(function (u) { built[u.id] = 'not run: one scene at a time'; });
      }
      uses.forEach(function (u) {
        pendingResults.push({ type: 'tool_result', tool_use_id: u.id, content: moved ? 'not applied: the user opened a different project before this arrived' : (built[u.id] || summary || 'applied') });
      });

      trim();
    } catch (e) {
      var at = messages.indexOf(turn);
      if (at >= 0) messages.length = at;
      pendingResults = owed;
      note((e && e.message) || 'Something went wrong reaching Claude.', 'aic-err');
    } finally {
      setBusy(false);
      if (canTakeFocus()) inputEl.focus({ preventScroll: true });
    }
  }
  var haltBtn = null, lastWords = '';
  var stage = {
    scene: BUILD_SCENE,
    bubble: function (t) { lastWords = t; bubble('ai', t); },
    line: function (t, cls) { lastWords = t; note(t, cls); },
    add: function (node) { listEl.appendChild(node); listEl.scrollTop = listEl.scrollHeight; },
    think: function (on) { mac2Think(on); },
    sign: function (t) { if (statusEl) statusEl.textContent = t; },
    settings: openKeySettings,
    again: function (t, on) { if (busy) return; bubble('me', t); work(t, on); },
    build: function (input, text) { return runBuild(input.prompt, chipsFrom(input, input.prompt, text), null, null); },
    done: function () { if (!isOpen() && lastWords && FM.toast) FM.toast(lastWords, 4200, show); },
  };
  async function work(text, on) {
    lastWords = '';
    if (!haltBtn) {
      haltBtn = el('button', 'aic-halt'); haltBtn.type = 'button'; haltBtn.title = 'Stop'; haltBtn.setAttribute('aria-label', 'Stop');
      haltBtn.addEventListener('click', function () { haltBtn.disabled = true; FM.aiAgent.stop(); });
      sendBtn.parentNode.appendChild(haltBtn);
    }
    setBusy(true); panelEl.classList.add('aic-working'); haltBtn.disabled = false;
    if (phone()) inputEl.blur();
    try { await FM.aiAgent.run(text, stage, on); }
    finally {
      setBusy(false); panelEl.classList.remove('aic-working');
      if (!phone() && canTakeFocus()) inputEl.focus({ preventScroll: true });
    }
  }
  function trim() {
    while (messages.length > MAX_TURNS) {
      messages.shift();
      while (messages.length && messages[0].role !== 'user') messages.shift();
      var first = messages[0];
      if (first && Array.isArray(first.content) && first.content.length && first.content[0].type === 'tool_result') {
        first.content = first.content.filter(function (b) { return b.type !== 'tool_result'; });
        if (!first.content.length) messages.shift();
      }
    }
  }
  function autosize() {
    if (!inputEl) return;
    inputEl.style.height = 'auto';
    var cap = 120;
    if (panelEl && panelEl.classList.contains('aic-typing')) {
      var head = panelEl.querySelector('.aic-head'), comp = inputEl.parentNode, cs = getComputedStyle(comp);
      var room = panelEl.clientHeight - (head ? head.offsetHeight : 0) - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) - 10;
      cap = Math.max(38, Math.min(72, room));
    }
    inputEl.style.height = Math.min(cap, inputEl.scrollHeight) + 'px';
  }
  var unwatch = null, stageRO = null;
  function phone() { return !!(FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone()); }
  function place() {
    if (!panelEl) return;
    mac2Sync();
    var kb = FM.kbInset ? FM.kbInset() : 0;
    var kbWas = panelEl.style.getPropertyValue('--aic-kb');
    panelEl.style.setProperty('--aic-kb', kb + 'px');
    var vv = window.visualViewport, off = vv && vv.offsetTop > 0 ? Math.round(vv.offsetTop) : 0;
    var typing = phone() && (kb > 0 || (off > 0 && !!inputEl && document.activeElement === inputEl));
    var typingWas = panelEl.classList.contains('aic-typing');
    panelEl.classList.toggle('aic-typing', typing);
    if (!phone()) { panelEl.style.removeProperty('--aic-top'); return; }
    var line = FM.mobile.sheetLine ? FM.mobile.sheetLine() : 0;
    if (line > 0 && !typing && mac2()) line = mac2Line(line);
    if (line > 0) panelEl.style.setProperty('--aic-top', (line + off) + 'px');
    else panelEl.style.removeProperty('--aic-top');
    if (kbWas !== kb + 'px' || typingWas !== typing) { autosize(); if (listEl) listEl.scrollTop = listEl.scrollHeight; }
  }
  function watchPlace() {
    unwatchPlace();
    if (FM.screen && FM.screen.watch) unwatch = FM.screen.watch(place);
    var st = document.getElementById('stage');
    if (st && window.ResizeObserver) { stageRO = new ResizeObserver(function () { place(); }); stageRO.observe(st); }
  }
  function unwatchPlace() {
    if (unwatch) { try { unwatch(); } catch (e) {} unwatch = null; }
    if (stageRO) { try { stageRO.disconnect(); } catch (e) {} stageRO = null; }
  }
  var ctxEl = null, thinkEl = null, mac2Obs = null;
  function mac2On() { return !!(FM._fullLook && FM._fullLook()); }
  function mac2() { return !!(panelEl && panelEl.classList.contains('aic-mac2')); }
  function mac2Layer() {
    var s = FM.scene, id = s && s.selectedId;
    if (!id) return null;
    for (var i = 0; i < s.layers.length; i++) if (s.layers[i].id === id) return s.layers[i];
    return null;
  }
  function mac2Ctx() {
    var L = mac2() ? mac2Layer() : null;
    if (!L || !inputEl || !inputEl.parentNode) { if (ctxEl && ctxEl.parentNode) ctxEl.parentNode.removeChild(ctxEl); return; }
    if (!ctxEl) { ctxEl = el('span', 'aic-ctx'); ctxEl.appendChild(el('span', 'aic-ctx-k')); ctxEl.appendChild(el('span', 'aic-ctx-n')); }
    if (ctxEl.parentNode !== inputEl.parentNode || ctxEl.nextSibling !== inputEl) inputEl.parentNode.insertBefore(ctxEl, inputEl);
    var kind = String(L.type || ''), k = kind === 'text' ? 'T' : '', name = String(L.name || L.type || '');
    if (ctxEl.getAttribute('data-kind') !== kind) ctxEl.setAttribute('data-kind', kind);
    if (ctxEl.firstChild.textContent !== k) ctxEl.firstChild.textContent = k;
    if (ctxEl.lastChild.textContent !== name) ctxEl.lastChild.textContent = name;
  }
  function mac2Think(on) {
    if (on && mac2() && listEl) {
      if (!thinkEl) { thinkEl = el('div', 'aic-think'); thinkEl.setAttribute('role', 'status'); thinkEl.setAttribute('aria-label', 'Thinking'); for (var i = 0; i < 3; i++) thinkEl.appendChild(el('i')); }
      listEl.appendChild(thinkEl);
      listEl.scrollTop = listEl.scrollHeight;
    } else if (thinkEl && thinkEl.parentNode) thinkEl.parentNode.removeChild(thinkEl);
  }
  function mac2Applied(n) {
    if (!n || !mac2()) return;
    var t = n.textContent, at = t.indexOf(' · ');
    if (at < 0) return;
    n.textContent = t.slice(0, at);
    n.appendChild(el('span', 'aic-sep', ' · '));
    n.appendChild(el('span', 'aic-skp', t.slice(at + 3)));
  }
  function mac2Row(r, state, words) {
    if (!mac2()) { r.removeAttribute('data-state'); return; }
    r.textContent = words;
    r.setAttribute('data-state', ['queued', 'active', 'streaming', 'done', 'skipped'].indexOf(state) >= 0 ? state : 'queued');
  }
  function mac2Line(line) {
    var tr = document.getElementById('transport'), r = tr ? tr.getBoundingClientRect() : null;
    if (!r || !(r.height > 0) || r.top < line - 1 || r.bottom > line + 120 || window.innerHeight - r.bottom < 200) return line;
    return Math.round(r.bottom);
  }
  function mac2Sync() {
    if (!panelEl) return;
    var on = mac2On(), open = isOpen();
    if (on !== mac2()) {
      if (!open) panelEl.style.transition = 'none';
      panelEl.classList.toggle('aic-mac2', on);
      if (!open) { void panelEl.offsetWidth; panelEl.style.transition = ''; }
      if (!on) mac2Think(false);
    }
    mac2Ctx();
    if (FM._aiLeft) FM._aiLeft('n-aic-left', on && open && !phone());
  }
  function mac2Watch(on) {
    if (mac2Obs) { mac2Obs.disconnect(); mac2Obs = null; }
    if (!on || !window.MutationObserver) return;
    mac2Obs = new MutationObserver(function () { if (panelEl && mac2On() !== mac2()) place(); });
    mac2Obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  function build() {
    panelEl = el('div'); panelEl.id = 'ai-chat';
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', 'Ask & edit');
    var grab = el('button', 'aic-grab'); grab.type = 'button'; grab.setAttribute('aria-label', 'Close Ask & edit');
    grab.appendChild(el('span', 'grab-bar'));
    grab.addEventListener('click', hide);
    panelEl.appendChild(grab);
    if (FM.sheetPull) FM.sheetPull(panelEl, { can: phone, open: isOpen, close: hide });
    var head = el('div', 'aic-head');
    var title = el('div', 'aic-title');
    title.appendChild(el('span', 'aic-spark', '✦'));
    title.appendChild(el('span', null, 'Ask & edit'));
    head.appendChild(title);
    statusEl = el('span', 'aic-status', '');
    head.appendChild(statusEl);
    var spentHere = 0, meterWas = FM.aiBudget ? FM.aiBudget.spentCents() : 0;
    var spendLabel = function (c) { return c < 1 ? c.toFixed(2) + '¢' : c.toFixed(1) + '¢'; };
    var spend = el('span', 'aic-spend', spendLabel(0));
    spend.title = 'Estimated spend on your key since the app opened'; spend.setAttribute('aria-label', 'Estimated spend on your key since the app opened');
    if (FM.aiBudget && FM.aiBudget.onChange) FM.aiBudget.onChange(function () {
      var now = FM.aiBudget.spentCents();
      if (now < meterWas) meterWas = 0;
      spentHere += now - meterWas; meterWas = now;
      spend.textContent = spendLabel(spentHere);
    });
    head.appendChild(spend);
    var keyBtn = el('button', 'aic-keybtn', 'API key');
    keyBtn.type = 'button'; keyBtn.title = 'Your Anthropic key, in Settings'; keyBtn.setAttribute('aria-label', 'API key settings');
    keyBtn.addEventListener('click', openKeySettings);
    head.appendChild(keyBtn);
    var close = el('button', 'aic-close', '✕');
    close.type = 'button'; close.title = 'Close'; close.setAttribute('aria-label', 'Close Ask & edit');
    if (FM.drawnX) FM.drawnX(close, 22);
    close.addEventListener('click', hide);
    head.appendChild(close);
    panelEl.appendChild(head);

    listEl = el('div', 'aic-list');
    panelEl.appendChild(listEl);

    var comp = el('div', 'aic-compose');
    inputEl = document.createElement('textarea');
    inputEl.className = 'aic-input';
    inputEl.rows = 1;
    inputEl.placeholder = 'Ask for a change or a new video…';
    inputEl.setAttribute('aria-label', 'Tell Ask & edit what to change or make');
    inputEl.addEventListener('input', autosize);
    inputEl.addEventListener('focus', function () { if (isOpen()) place(); });
    inputEl.addEventListener('blur', function () { if (isOpen()) place(); });
    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    comp.appendChild(inputEl);
    sendBtn = el('button', 'aic-send');
    sendBtn.type = 'button'; sendBtn.title = 'Send'; sendBtn.setAttribute('aria-label', 'Send');
    sendBtn.textContent = '↑';
    sendBtn.addEventListener('click', send);
    comp.appendChild(sendBtn);
    panelEl.appendChild(comp);

    document.body.appendChild(panelEl);
    panelEl.inert = true;
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !panelEl.classList.contains('open') || panelEl.inert) return;
      e.stopPropagation();
      hide();
    });
    window.addEventListener('fm-look', function () { if (isOpen()) place(); else mac2Sync(); });
    var ctxSoon = function () { if (isOpen() && mac2()) setTimeout(mac2Ctx, 0); };
    document.addEventListener('pointerup', ctxSoon, true);
    document.addEventListener('keyup', ctxSoon, true);

    greet();
  }

  function greet() {
    note('Tell me what to change and I will do it: "make the title bigger", "give it a soft glow", ' +
         '"start it half a second later". Or ask for a whole new video: "make a 6 second product reel".');
    if (listEl.lastElementChild) listEl.lastElementChild.classList.add('aic-greet');
  }
  function canTakeFocus() {
    if (!inputEl || !isOpen()) return false;
    if (FM.settings && FM.settings.isOpen && FM.settings.isOpen()) return false;
    var a = document.activeElement;
    return !a || a === document.body || a === document.documentElement || panelEl.contains(a);
  }
  var KEYLIKE = /\bsk-ant-[A-Za-z0-9_\-]{16,}/;
  function openKeySettings() {
    hide();
    if (FM.settings && FM.settings.keySheetOn && FM.settings.keySheetOn()) { FM.settings.keySheet({ onClose: show }); return; }
    if (FM.settings && FM.settings.openAt) FM.settings.openAt('aikey', { onClose: show });
  }
  function show() {
    if (!panelEl) build();
    if (mac2On() && FM.settleTools) FM.settleTools();
    if (FM.aiPanel && FM.aiPanel.isOpen && FM.aiPanel.isOpen()) FM.aiPanel.hide();
    if (FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone() && FM.mobile.close) FM.mobile.close();
    place();
    panelEl.classList.add('open');
    panelEl.inert = false;
    document.body.classList.add('aic-open');
    mac2Sync();
    mac2Watch(true);
    watchPlace();
    requestAnimationFrame(place);
    setTimeout(function () { if (canTakeFocus()) inputEl.focus({ preventScroll: true }); }, 120);
  }
  function hide() {
    if (!panelEl) return;
    var wasUp = document.body.classList.contains('aic-open');
    panelEl.classList.remove('open');
    panelEl.inert = true;
    document.body.classList.remove('aic-open');
    if (inputEl) inputEl.blur();
    unwatchPlace();
    mac2Watch(false); mac2Sync();
    if (wasUp && FM._hugSeam && FM._hugSeam.redock) FM._hugSeam.redock();
  }
  function toggle() { (panelEl && panelEl.classList.contains('open')) ? hide() : show(); }
  function isOpen() { return !!(panelEl && panelEl.classList.contains('open')); }
  function askAbout(id) {
    if (id && FM.selectLayer) FM.selectLayer(id);
    show();
  }

  function reset() {
    messages = []; pendingResults = [];
    if (FM.aiAgent) FM.aiAgent.reset();
    if (listEl) { listEl.textContent = ''; greet(); }
  }

  FM.aiChat = {
    show: show, hide: hide, toggle: toggle, isOpen: isOpen, askAbout: askAbout, reset: reset,
    send: send, _messages: function () { return messages; }, _scene: sceneBlock, _apply: applyTurn,
    wantsScene: wantsScene,
  };
  FM.aiChat._sink = chatSink;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})(window.FM);
