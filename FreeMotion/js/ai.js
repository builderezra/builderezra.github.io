window.FM = window.FM || {};
(function (FM) {
  'use strict';

  var MODELS = { intent: 'claude-haiku-4-5', plan: 'claude-opus-4-8', build: 'claude-haiku-4-5', esc: 'claude-sonnet-4-6', critic: 'claude-opus-4-8' };
  var ENDPOINT = 'https://api.anthropic.com/v1/messages';

  var state = { running: false, abort: false, dry: false };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function panel() { return FM.aiPanel || { reset: function () {}, row: function () {}, done: function () {}, error: function () {}, note: function () {} }; }
  async function call(model, system, messages, tool, opts) {
    FM._aiCalls = (FM._aiCalls || 0) + 1;
    try { return await callNow(model, system, messages, tool, opts); }
    finally { FM._aiCalls = Math.max(0, (FM._aiCalls || 1) - 1); }
  }
  var inflight = [];
  function stopReq(ctl, why) {
    if (ctl.why) return;
    ctl.why = why;
    if (ctl.ac) { try { ctl.ac.abort(); } catch (e) {} }
    if (ctl.wake) ctl.wake();
  }
  function stoppedErr(ctl) {
    var e = new Error(ctl.why === 'timeout' ? 'Claude did not answer within ' + Math.round(ctl.ms / 1000) + ' s, so the request was stopped' : 'Cancelled');
    if (ctl.why !== 'timeout') e.cancelled = true;
    return e;
  }
  function waitFor(ms, ctl) {
    if (!ctl) return sleep(ms);
    return new Promise(function (res, rej) {
      if (ctl.why) { rej(stoppedErr(ctl)); return; }
      var id = setTimeout(function () { ctl.wake = null; res(); }, ms);
      ctl.wake = function () { clearTimeout(id); ctl.wake = null; rej(stoppedErr(ctl)); };
    });
  }
  async function callNow(model, system, messages, tool, opts) {
    opts = opts || {};
    if (opts._ctl) return requestNow(model, system, messages, tool, opts, opts._ctl);
    var ctl = { ac: typeof AbortController === 'function' ? new AbortController() : null, why: '', wake: null, ms: 180000, timer: 0 };
    if (typeof FM.ai.TIMEOUT_MS === 'number' && FM.ai.TIMEOUT_MS > 0) ctl.ms = FM.ai.TIMEOUT_MS;
    ctl.timer = setTimeout(function () { stopReq(ctl, 'timeout'); }, ctl.ms);
    inflight.push(ctl);
    try { return await requestNow(model, system, messages, tool, Object.assign({}, opts, { _ctl: ctl }), ctl); }
    catch (e) { if (ctl.why) throw stoppedErr(ctl); throw e; }
    finally {
      clearTimeout(ctl.timer);
      var k = inflight.indexOf(ctl);
      if (k >= 0) inflight.splice(k, 1);
    }
  }
  async function requestNow(model, system, messages, tool, opts, ctl) {
    var tools = Array.isArray(tool) ? tool : [tool];
    if (FM.ai.DRY_RUN || state.dry) {
      await waitFor(opts.dryDelay || 240, ctl);
      var mk = FM.aiMock.respond(tools[0].name, opts.mock || {});
      return { out: mk, stop: 'mock', content: [{ type: 'tool_use', id: 'mock_' + tools[0].name, name: tools[0].name, input: mk }] };
    }
    var key = FM.aiKey.get();
    if (!key) throw new Error('No API key');
    var attempt = opts.attempt || 0;
    var res;
    try {
      res = await fetch(ENDPOINT, {
        signal: ctl && ctl.ac ? ctl.ac.signal : undefined,
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: model,
          max_tokens: opts.maxTokens || 2048,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          tools: tools,
          tool_choice: opts.toolChoice || { type: 'tool', name: tools[0].name },
          messages: messages,
        }),
      });
    } catch (e) {
      if (ctl && ctl.why) throw stoppedErr(ctl);
      if (attempt < 4 && !state.abort) { await waitFor((2 ** attempt) * 800 + Math.random() * 300, ctl); return call(model, system, messages, tool, Object.assign({}, opts, { attempt: attempt + 1 })); }
      throw new Error('Network error reaching Claude');
    }
    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && attempt < 5 && !state.abort) {
        var ra = Math.min(30, Number(res.headers.get('retry-after')) || (2 ** attempt));
        await waitFor(ra * 1000 + Math.random() * 400, ctl);
        var m = res.status === 529 ? MODELS.build : model;
        return call(m, system, messages, tool, Object.assign({}, opts, { attempt: attempt + 1 }));
      }
      var info = {}; try { info = await res.json(); } catch (e) {}
      var msg = (info && info.error && info.error.message) || res.statusText;
      if (res.status === 401) msg = 'Check your API key. It was rejected (401).';
      else if (res.status === 403) msg = 'Your key lacks access to that model (403).';
      throw new Error(msg);
    }
    var data = await res.json();
    if (FM.aiBudget) FM.aiBudget.add(data.usage, model);
    var block = (data.content || []).find(function (b) { return b.type === 'tool_use'; });
    if (data.stop_reason === 'max_tokens') throw new Error('Output truncated (max_tokens)');
    return { out: block ? block.input : null, stop: data.stop_reason, content: data.content || [] };
  }
  function renderToBase64(scene, t, maxEdge) {
    maxEdge = maxEdge || 512;
    var P = scene.project;
    var full = document.createElement('canvas'); full.width = P.width; full.height = P.height;
    try { FM.renderScene(full.getContext('2d'), scene, t); } catch (e) {}
    var k = Math.min(1, maxEdge / Math.max(P.width, P.height));
    var small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(P.width * k)); small.height = Math.max(1, Math.round(P.height * k));
    var sctx = small.getContext('2d'); sctx.drawImage(full, 0, 0, small.width, small.height);
    return small.toDataURL('image/png').split(',')[1];
  }

  function deriveIntent(chips) {
    chips = chips || {};
    return {
      subject: chips.subject || 'Your Big Idea', style: chips.style || 'clean promo',
      palette: chips.palette || ['#0e1320', '#29d9bb', '#ffce4a', '#ffffff'],
      pacing: chips.pacing || 'medium', durationSec: parseFloat(chips.duration) || 6,
      aspect: chips.aspect || '9:16', captions: chips.captions !== false, mood: chips.mood || 'confident',
    };
  }

  function summariseMedia(scene) {
    return scene.layers.filter(function (l) { return l.type === 'video' || l.type === 'image'; })
      .map(function (l) { return { id: l.id, type: l.type, name: l.name, duration: l.duration }; });
  }
  function layerSummary(scene) {
    return scene.layers.map(function (l) { return { id: l.id, type: l.type, name: l.name, x: l.transform && Math.round(FM.evalProp(l.transform.x, FM.time)), y: l.transform && Math.round(FM.evalProp(l.transform.y, FM.time)) }; });
  }

  function um(text) { return { role: 'user', content: text }; }

  function taskTail(t, intent) {
    return 'INTENT:\n' + JSON.stringify(intent) + '\n\nYOUR TASK: ' + (t.goal || t.label) +
      '\nYou OWN these refs (create/modify only these): ' + JSON.stringify(t.refs || []) +
      (t.z != null ? '\nBase z-index: ' + t.z : '') +
      (t.existingMediaIds && t.existingMediaIds.length ? '\nExisting media you may retime/grade: ' + JSON.stringify(t.existingMediaIds) : '') +
      (t._errs ? '\nYour previous attempt had these problems, fix them: ' + JSON.stringify(t._errs) : '');
  }
  function openId() { return FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null; }
  function leftSince(pid) { return pid != null && openId() !== pid; }
  function builtDoc() {
    try {
      return JSON.stringify([FM.scene.layers, FM.scene.project], function (k, v) { return (k === 'aiIntent' || (k && k.charAt(0) === '_')) ? undefined : v; });
    } catch (e) { return 'unreadable ' + Date.now() + Math.random(); }
  }
  function sizeKept(ops, keep) {
    if (!keep || !Array.isArray(ops)) return ops;
    return ops.map(function (o) {
      if (!o || o.op !== 'setProject' || (o.width == null && o.height == null)) return o;
      var c = Object.assign({}, o); delete c.width; delete c.height; return c;
    });
  }
  async function generateScene(prompt, chips, opts) {
    opts = opts || {};
    if (state.running) return;
    var dry = !!(FM.ai.DRY_RUN || opts.dryRun);
    if (!dry && !FM.aiKey.has()) { return FM.aiTemplates.build(chips); }
    state.running = true; state.abort = false; state.dry = dry;
    var P = opts.sink || panel();
    if (FM.aiBudget) FM.aiBudget.reset();
    P.reset();
    var refMap = {};
    var beforeLen = FM.scene.layers.length;
    var docWas = builtDoc();
    var mctx = { prompt: prompt, chips: chips };
    var home = openId(), homeName = (FM.scene.project && FM.scene.project.name) || 'Untitled';
    var P0 = FM.scene.project, W0 = P0.width, H0 = P0.height;
    var autoAspect = !(chips && chips.aspect), keepCanvas = autoAspect && FM.scene.layers.length > 0;
    var shape0 = (FM.aiTemplates && FM.aiTemplates.aspectOf) ? FM.aiTemplates.aspectOf(W0, H0) : (W0 + ':' + H0);
    var canvasNote = !autoAspect ? '' : keepCanvas
      ? '\n\nCANVAS: ' + W0 + 'x' + H0 + ' (' + shape0 + '). The project already holds the user\'s own content, so this size is FIXED: build for it.'
      : '\n\nCANVAS: the project is ' + W0 + 'x' + H0 + ' (' + shape0 + '). Keep that shape unless the request asks for another.';

    function left() { return leftSince(home); }
    function aborted() { return state.abort || left(); }

    try {
      var M = FM.aiManifest;
      P.row('intent', 'Reading your brief', 'active', null, 'Interpreter · Haiku');
      var intent;
      try {
        var ir = await call(MODELS.intent, M.systemPrompts.intent, [um((prompt || (chips && chips.subject) || 'a short title card') + canvasNote)], M.tools.intent, { maxTokens: 1024, mock: mctx });
        intent = ir.out || deriveIntent(chips);
      } catch (e) { intent = deriveIntent(chips); }
      if (left()) throw { cancelled: true };
      if (chips) { ['subject', 'style', 'pacing', 'aspect'].forEach(function (k) { if (chips[k]) intent[k] = chips[k]; }); if (chips.duration) intent.durationSec = parseFloat(chips.duration) || intent.durationSec; }
      if (keepCanvas) { intent.aspect = shape0; intent.canvas = W0 + 'x' + H0 + ', fixed: the project already has the user\'s content'; }
      FM.scene.project.aiIntent = intent;
      P.row('intent', 'Read your brief', 'done', null, 'Interpreter · Haiku');
      if (aborted()) throw { cancelled: true };
      P.row('plan', 'Planning the scene', 'active', null, 'Director · Opus');
      var plan = (await call(MODELS.plan, M.systemPrompts.plan,
        [um('INTENT:\n' + JSON.stringify(intent) + '\n\nEXISTING MEDIA (reference only, do not recreate):\n' + JSON.stringify(summariseMedia(FM.scene)))],
        M.tools.plan, { maxTokens: 4096, mock: mctx })).out;
      if (left()) throw { cancelled: true };
      if (!plan || !Array.isArray(plan.scaffoldOps)) throw new Error('Planner returned nothing usable');
      P.row('plan', 'Planned the scene', 'done', null, 'Director · Opus');
      FM.aiOps.applyOps(sizeKept(plan.scaffoldOps, keepCanvas), refMap);
      FM.refreshAll();
      var tasks = Array.isArray(plan.tasks) ? plan.tasks.slice(0, 6) : [];
      tasks.forEach(function (t) { P.row(t.id, t.label || t.goal || 'Build', 'queued', null, 'Builder · Haiku'); });
      if (aborted()) throw { cancelled: true };
      async function runBuilder(i, model) {
        if (aborted()) return;
        var t = tasks[i];
        if (FM.aiBudget && FM.aiBudget.spentCents() >= FM.aiBudget.capCents) { P.row(t.id, t.label, 'skipped', null, 'budget cap'); return; }
        P.row(t.id, t.label, 'streaming', null, 'Builder · ' + (model === MODELS.esc ? 'Sonnet' : 'Haiku'));
        try {
          var r = await call(model, M.systemPrompts.build, [um(taskTail(t, intent))], M.tools.ops, { maxTokens: 2048, mock: { taskId: t.id }, dryDelay: 300 + i * 220 });
          if (left()) return;
          var log = FM.aiOps.applyOps(sizeKept((r.out && r.out.ops) || [], keepCanvas), refMap);
          FM.refreshAll();
          if (log.dropped.length && model === MODELS.build && !t._retried && (r.out && r.out.ops && r.out.ops.length)) {
            t._retried = true; t._errs = log.dropped.map(function (d) { return d.op + ': ' + d.reason; });
            return runBuilder(i, MODELS.esc);
          }
          P.row(t.id, t.label, 'done', log.appliedCount, 'Builder · ' + (model === MODELS.esc ? 'Sonnet' : 'Haiku'), true);
        } catch (err) {
          if (!t._escalated && model === MODELS.build && !FM.ai.DRY_RUN) { t._escalated = true; try { return await runBuilder(i, MODELS.esc); } catch (e) {} }
          P.row(t.id, t.label, 'skipped', null, 'used scaffold');
        }
      }
      if (tasks.length) { await runBuilder(0, MODELS.build); }
      if (!aborted()) await Promise.all(tasks.slice(1).map(function (_, k) { return runBuilder(k + 1, MODELS.build); }));
      if (aborted()) throw { cancelled: true };
      var maxPasses = opts.deepPolish ? 2 : 1;
      var beat = Math.max(0.01, Math.min((FM.scene.project.duration || 6) * 0.45, (FM.scene.project.duration || 6) - 0.01));
      if (!opts.skipCritic) {
        for (var pass = 0; pass < maxPasses; pass++) {
          if (aborted()) break;
          if (FM.aiBudget && FM.aiBudget.spentCents() >= FM.aiBudget.capCents) { P.note && P.note('Budget cap reached. Stopping before the critic.'); break; }
          P.row('critic', 'Reviewing the look', 'active', null, 'Critic · Opus');
          var png = renderToBase64(FM.scene, beat);
          var crit;
          try {
            crit = (await call(MODELS.critic, M.systemPrompts.critic, [{
              role: 'user', content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } },
                { type: 'text', text: 'Rendered frame at t=' + beat.toFixed(1) + 's of a ' + (FM.scene.project.duration || 6) + 's scene.\nINTENT: ' + JSON.stringify(intent) + '\nLAYERS: ' + JSON.stringify(layerSummary(FM.scene)) + '\nCritique it and call emit_critique with up to 6 fix ops, or empty ops if good.' },
              ],
            }], M.tools.critique, { maxTokens: 1500, mock: { pass: pass } })).out;
          } catch (e) { P.row('critic', 'Reviewing the look', 'skipped', null, 'scene already stands'); break; }
          if (left()) break;
          var fixOps = (crit && Array.isArray(crit.ops)) ? crit.ops.slice(0, 6) : [];
          if (!fixOps.length) { P.row('critic', 'Looks good', 'done', 0, 'Critic · Opus'); break; }
          var fl = FM.aiOps.applyOps(sizeKept(fixOps, keepCanvas), refMap, { at: beat }); FM.refreshAll();
          P.row('critic', 'Polished the look', 'done', fl.appliedCount, 'Critic · Opus');
          if (P.criticThumbs) { try { P.criticThumbs(png, renderToBase64(FM.scene, beat)); } catch (e) {} }
        }
      }

      if (left()) throw { cancelled: true };
      if (plan.heroRef && refMap[plan.heroRef]) { FM.scene.selectedId = refMap[plan.heroRef]; FM.scene.selectedIds = [FM.scene.selectedId]; }
      FM.ai._lastBuild = { intent: intent, tasks: tasks, refMap: refMap, dry: dry, keepCanvas: keepCanvas };
      FM.refreshAll();
      if (FM.history) FM.history.commit();
      P.done({ layersAdded: FM.scene.layers.length - beforeLen });
      return { refMap: refMap, intent: intent };
    } catch (err) {
      if (left()) {
        P.done({ cancelled: true, left: homeName, layersAdded: 0 });
        if (FM.toast) FM.toast('The scene build stopped. You opened another project. What it had built is kept in “' + homeName + '”.', 5200);
        return { error: err, left: true };
      }
      if (FM.scene.layers.length !== beforeLen || builtDoc() !== docWas) { FM.refreshAll(); if (FM.history) FM.history.commit(); }
      if (err && err.cancelled) { P.done({ cancelled: true, layersAdded: FM.scene.layers.length - beforeLen }); }
      else { P.error((err && err.message) || 'Something went wrong'); }
      return { error: err };
    } finally {
      state.running = false; state.dry = false; state.abort = false;
    }
  }

  var rerollNonce = 1;
  async function rerollTask(taskId) {
    var lb = FM.ai._lastBuild;
    if (!lb || state.running) return;
    var task = (lb.tasks || []).filter(Boolean).find(function (t) { return t.id === taskId; });
    if (!task) return;
    if (FM.aiBudget && FM.aiBudget.spentCents() >= FM.aiBudget.capCents) { if (FM.toast) FM.toast('Budget cap reached'); return; }
    state.running = true; state.dry = !!FM.ai.DRY_RUN || !FM.aiKey.has(); state.abort = false;
    var P = panel(), M = FM.aiManifest;
    var home = openId(), prevLayers = null, prevRefMap = null;
    try {
      delete task._retried; delete task._escalated; delete task._errs;
      P.row(task.id, task.label, 'streaming', null, 'Re-rolling · Haiku', true);
      var r = await call(MODELS.build, M.systemPrompts.build, [um(taskTail(task, lb.intent))], M.tools.ops,
        { maxTokens: 2048, mock: { taskId: task.id, nonce: rerollNonce++ }, dryDelay: 260 });
      if (leftSince(home)) throw { left: true };
      prevLayers = FM.scene.layers.slice(); prevRefMap = Object.assign({}, lb.refMap);
      var ids = (task.refs || []).map(function (r) { return lb.refMap[r]; }).filter(Boolean);
      FM.scene.layers = FM.scene.layers.filter(function (l) { return ids.indexOf(l.id) < 0; });
      (task.refs || []).forEach(function (r) { delete lb.refMap[r]; });
      var log = FM.aiOps.applyOps(sizeKept((r.out && r.out.ops) || [], lb.keepCanvas), lb.refMap);
      if (!log.appliedCount) throw new Error('empty');
      FM.refreshAll();
      if (FM.history) FM.history.commit();
      P.row(task.id, task.label, 'done', log.appliedCount, 'Builder · Haiku', true);
    } catch (e) {
      if (e && e.left) { P.row(task.id, task.label, 'done', null, 'stopped: you opened another project', true); return; }
      if (prevLayers) { FM.scene.layers = prevLayers; lb.refMap = prevRefMap; }
      FM.refreshAll();
      P.row(task.id, task.label, 'done', null, 're-roll failed, kept', true);
    } finally {
      state.running = false; state.dry = false; state.abort = false;
    }
  }
  async function refine(instruction) {
    if (state.running || !instruction || !instruction.trim()) return;
    var lb = FM.ai._lastBuild;
    if (FM.aiBudget && FM.aiBudget.spentCents() >= FM.aiBudget.capCents) { if (FM.toast) FM.toast('Budget cap reached'); return; }
    var dry = !!FM.ai.DRY_RUN || !FM.aiKey.has();
    var P = panel();
    if (!dry && !FM.aiKey.has()) { if (FM.toast) FM.toast('Add an API key to refine a scene'); return; }
    if (!FM.scene.layers.length) return;
    state.running = true; state.dry = dry; state.abort = false;
    var M = FM.aiManifest, home = openId();
    var refMap = (lb && lb.refMap) || {};
    var intent = (lb && lb.intent) || {};
    try {
      P.row('refine', 'Refining: ' + instruction.trim().slice(0, 36), 'active', null, 'Critic · Opus');
      var beat = Math.max(0.01, Math.min((FM.scene.project.duration || 6) * 0.45, (FM.scene.project.duration || 6) - 0.01));
      var png = renderToBase64(FM.scene, beat);
      var sys = M.systemPrompts.critic + '\n\nThe user has asked for a SPECIFIC change. Prioritise their request over your own taste; return fix-ops that achieve it. You may target existing layers by their id (shown in LAYERS) as the op ref.';
      var crit = (await call(MODELS.critic, sys, [{
        role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } },
          { type: 'text', text: 'USER REQUEST: "' + instruction.trim() + '"\nINTENT: ' + JSON.stringify(intent) + '\nLAYERS (id, type, name): ' + JSON.stringify(layerSummary(FM.scene)) + '\nApply the user request via emit_critique fix-ops (target a layer by its id as the ref).' },
        ],
      }], M.tools.critique, { maxTokens: 1500, mock: { refine: true, instruction: instruction.trim() } })).out;
      if (leftSince(home)) { P.row('refine', 'Refine stopped: you opened another project', 'done', null, 'nothing changed'); return; }
      var ops = (crit && Array.isArray(crit.ops)) ? crit.ops.slice(0, 8) : [];
      var log = FM.aiOps.applyOps(ops, refMap, { at: beat });
      FM.refreshAll(); if (FM.history) FM.history.commit();
      P.row('refine', log.appliedCount ? 'Refined your scene' : 'No change needed', 'done', log.appliedCount, 'Critic · Opus');
    } catch (e) {
      FM.refreshAll();
      P.row('refine', 'Refine failed. Scene unchanged', 'done', null, (e && e.message) || 'error');
    } finally {
      state.running = false; state.dry = false; state.abort = false;
    }
  }

  FM.ai = {
    DRY_RUN: false,
    MODELS: MODELS,
    call: call,
    generateScene: generateScene,
    rerollTask: rerollTask,
    refine: refine,
    cancel: function () { if (state.running) state.abort = true; inflight.slice().forEach(function (c) { stopReq(c, 'cancel'); }); },
    TIMEOUT_MS: 180000,
    isRunning: function () { return state.running; },
    _lastBuild: null,
    _renderToBase64: renderToBase64,
  };
})(window.FM);
