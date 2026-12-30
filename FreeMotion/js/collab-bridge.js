window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const P = C.path;
  function openPid() { return (FM.storage && FM.storage.openProjectId) ? FM.storage.openProjectId() : null; }
  let lastLocalChangeAt = 0;
  let pointers = 0;
  let keyHeld = false;
  let installed = false;
  let lastRebuildAt = 0, lastInspectorAt = 0;
  let rebuildPending = false, inspectorPending = false;
  const TOOLS = ['textEdit', 'maskTool', 'cropTool', 'motionPath', 'pointEdit'];

  function toolActive() {
    for (let i = 0; i < TOOLS.length; i++) {
      const t = FM[TOOLS[i]];
      if (t && typeof t.isActive === 'function') {
        try {
          if (!t.isActive()) continue;
          if (TOOLS[i] === 'pointEdit' && t.isEmbedded && t.isEmbedded()) continue;
          return true;
        } catch (e) {}
      }
    }
    if (FM.drawTool && FM.drawTool.active) return true;
    if (FM.touchupTool && FM.touchupTool.isOpen) { try { if (FM.touchupTool.isOpen()) return true; } catch (e) {} }
    if (FM.tracker && FM.tracker.isPicking) { try { if (FM.tracker.isPicking()) return true; } catch (e) {} }
    return false;
  }
  const TEXT_TYPES = ['text', 'search', 'number', 'email', 'url', 'tel', 'password'];
  function editableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'textarea') return true;
    if (tag === 'input') return TEXT_TYPES.indexOf((el.type || 'text').toLowerCase()) >= 0;
    return !!el.isContentEditable;
  }
  function adjustable(el) {
    if (!el || el.nodeType !== 1 || (el.tagName || '').toLowerCase() !== 'input') return false;
    const t = (el.type || '').toLowerCase();
    return t === 'range' || t === 'color';
  }

  let pointerInInspector = false;
  const onPointerDown = function (e) {
    pointers++;
    lastLocalChangeAt = Date.now();
    const panel = document.getElementById('inspector-panel');
    if (panel && e && e.target && e.target.nodeType === 1 && panel.contains(e.target)) pointerInInspector = true;
  };
  const onPointerUp = function () {
    pointers = Math.max(0, pointers - 1);
    if (!pointers) pointerInInspector = false;
    lastLocalChangeAt = Date.now();
  };
  const onKeyDown = function (e) { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key && e.key.length === 1) keyHeld = true; lastLocalChangeAt = Date.now(); };
  const onKeyUp = function () { keyHeld = false; lastLocalChangeAt = Date.now(); };
  const onInput = function (e) { if (e && adjustable(e.target)) lastLocalChangeAt = Date.now(); };
  function savedSoloLayers(ls) {
    const held = FM._exportSoloHeld;
    if (!held || !held.size || !Array.isArray(ls)) return ls;
    let out = null;
    for (let i = 0; i < ls.length; i++) {
      const h = ls[i] && held.get(ls[i]);
      if (!h || ls[i].solo === h.solo) continue;
      if (!out) out = ls.slice();
      const c = Object.assign({}, ls[i]);
      if (h.solo === undefined) delete c.solo; else c.solo = h.solo;
      out[i] = c;
    }
    return out || ls;
  }
  function keepsNoVersion() { return !!(C.watchOnly && C.watchOnly((C.session && C.session.gpid) || null)); }

  const bridge = {
    doc: function () { return FM.scene; },
    view: function () { return { project: C._viewOfProject(FM.scene.project), layers: (FM.perform ? FM.perform.asSaved : ls => ls)(savedSoloLayers(FM.scene.layers)) }; },
    selected: function () { return FM.scene.selectedId; },
    selectedIds: function () {
      const out = [];
      if (FM.scene.selectedId) out.push(FM.scene.selectedId);
      const ids = FM.scene.selectedIds;
      if (Array.isArray(ids)) for (let i = 0; i < ids.length; i++) if (out.indexOf(ids[i]) < 0) out.push(ids[i]);
      return out;
    },
    normalizeDerived: function () {
      if (FM.autoFitDuration) FM.autoFitDuration();
      if (FM.timeline && FM.timeline.inheritLoopModes) FM.timeline.inheritLoopModes();
      if (FM.eachRefFx && FM._fillFxParams) {
        const ls = FM.scene.layers || [];
        for (let i = 0; i < ls.length; i++) FM.eachRefFx(ls[i], FM._fillFxParams);
      }
      P.stampIds(FM.scene);
    },
    invariants: function () {
      return {
        layer: function (c) { FM.storage._sanitizeLayers([c]); },
        project: function (p) {
          FM.storage._clampProjectDims(p);
          if (p && p.sm && typeof p.sm.v === 'number' && FM.SM_V && p.sm.v > FM.SM_V) p.sm.v = FM.SM_V;
        },
        layers: function (arr) { FM.repairParentCycles(arr); return FM.normalizeGroupOrder(arr); }
      };
    },
    interacting: function () {
      if (pointers > 0 || keyHeld) return true;
      if (editableTarget(document.activeElement)) return true;
      if (toolActive()) return true;
      return (Date.now() - lastLocalChangeAt) < C.LIMITS.QUIET;
    },
    interactingInInspector: function () {
      const panel = document.getElementById('inspector-panel');
      if (!panel) return false;
      const a = document.activeElement;
      if (a && panel.contains(a) && editableTarget(a)) return true;
      if (a && panel.contains(a) && adjustable(a) && (Date.now() - lastLocalChangeAt) < C.LIMITS.QUIET) return true;
      return pointers > 0 && pointerInInspector;
    },
    frozen: function () { return !!FM._exporting; },
    busy: function () { return (FM.jobDepth ? FM.jobDepth() > 0 : false) || !!(FM.history && FM.history.isMuted && FM.history.isMuted()); },
    teardown: function (id) { if (FM.teardownLayerPlayback) FM.teardownLayerPlayback(id); },
    cancelGesturesOn: function (id) { if (FM.cancelGesturesOn) FM.cancelGesturesOn(id); },
    flushPendingCommit: function () { if (!FM.flushPendingCommit) return; if (FM.beat) FM.beat.through(FM.flushPendingCommit); else FM.flushPendingCommit(); },
    autosave: function () { if (FM.storage && FM.storage.autosave) FM.storage.autosave(); },
    syncUndoButtons: function () { if (FM.history && FM.history.syncButtons) FM.history.syncButtons(); },
    toast: function (m, ms) { if (FM.toast) FM.toast(m, ms); },
    onOffline: function () { if (C.ui && C.ui.onOffline) { try { C.ui.onOffline(); } catch (e) {} } syncCollabBanner(); },
    onOnline: function () { if (C.ui && C.ui.onOnline) { try { C.ui.onOnline(); } catch (e) {} } syncCollabBanner(); },
    onWelcome: function () { if (C.ui && C.ui.onWelcome) { try { C.ui.onWelcome(); } catch (e) {} } syncCollabBanner(); },
    onDeny: function (why) { if (C.ui && C.ui.onDeny) { try { C.ui.onDeny(why); } catch (e) {} } syncCollabBanner(); },
    onRole: function () { if (C.ui && C.ui.onRole) { try { C.ui.onRole(); } catch (e) {} } syncCollabBanner(); },
    onSettings: function () { if (C.ui && C.ui.onSettings) { try { C.ui.onSettings(); } catch (e) {} } },
    toastAction: function (m, fn, ms) { if (FM.toast) FM.toast(m, ms || 5200, fn); },
    saveVersion: function (D) {
      if (!D || !FM.projects || !FM.projects.duplicateFrom) return Promise.resolve(null);
      if (keepsNoVersion()) {
        if (FM.sayExportTurnedOff) FM.sayExportTurnedOff();
        else if (FM.toast) FM.toast('Not saved. It was shared with you to watch only, so no copy is kept', 3200);
        return Promise.resolve(null);
      }
      const nm = ((FM.scene && FM.scene.project && FM.scene.project.name) || 'Shared project') + ' (my version)';
      return FM.projects.duplicateFrom(D, { name: nm }).then(function (nid) {
        if (FM.toast) FM.toast(nid ? 'Saved your version on Home as “' + nm + '”' : 'Could not save your version. The device may be full', 3200);
        if (nid && FM.home && FM.home.refresh) { try { FM.home.refresh(); } catch (e) {} }
        return nid;
      }, function () { if (FM.toast) FM.toast('Could not save your version. The device may be full', 3200); return null; });
    },
    watchOnly: function () { return keepsNoVersion(); },
    onOutboxFull: function () { syncCollabBanner(); },
    onPeerLeft: function (mid, why) { if (C.ui && C.ui.onPeerLeft) { try { C.ui.onPeerLeft(mid, why); } catch (e) {} } },
    onAsk: function (mid, info) { return !!(C.ui && C.ui.onAsk) && C.ui.onAsk(mid, info) !== false; },
    onAskCancel: function (mid) { if (C.ui && C.ui.onAskCancel) { try { C.ui.onAskCancel(mid); } catch (e) {} } },
    onAskAnswer: function (how) { if (C.ui && C.ui.onAskAnswer) { try { C.ui.onAskAnswer(how); } catch (e) {} } syncCollabBanner(); },
    deleteLayer: function (id) { if (FM.deleteLayer && FM.layerById && FM.layerById(FM.scene, id)) FM.deleteLayer(id); },
    onEnd: function (why) {
      if (FM.collab && FM.collab.presence) { try { FM.collab.presence.detach(); } catch (e) {} }
      if (C.ui && C.ui.onEnded) { try { C.ui.onEnded(why); } catch (e) {} }
      const owner = (C.session && typeof C.session.hostName === 'string' && C.session.hostName) || 'The owner';
      const watched = !!(C.watchOnly && C.watchOnly(C.session && C.session.gpid));
      if (FM.toast) FM.toast(watched
        ? (why === 'removed' ? 'You were removed from the project' : why === 'switched' ? owner + ' opened another project' : owner + ' stopped sharing') + '. It was shared with you to watch only, so no copy is kept'
        : why === 'removed'
        ? 'You were removed from the project. Your copy stays on this device'
        : why === 'switched' ? owner + ' opened another project. Ask them for a new swap code to join again. Your copy stays on this device'
        : owner + ' stopped sharing. Your copy stays on this device', 4200);
      syncCollabBanner();
    },
    afterApply: function (sum) {
      if (!sum) return;
      if (FM.history && FM.history._afterExternalChange) {
        try { FM.history._afterExternalChange(sum.wasSelected, { pause: false }); } catch (e) {}
      }
      if (sum.structural && typeof FM.addAt === 'number') {
        if (FM.addAtFollows) FM.addAtFollows();
        FM.addAt = Math.max(0, Math.min(FM.addAt, (FM.scene.layers || []).length));
      }
      if (FM.playing && audioTouched(sum) && FM.restartAudioIfPlaying) { try { FM.restartAudioIfPlaying(); } catch (e) {} }
      const pk = sum.projectKeys || {};
      if ((pk.width || pk.height || pk.fps || pk.background) && FM.resizeCanvas) { try { FM.resizeCanvas(); } catch (e) {} }
      if (FM.requestRender) FM.requestRender();
      if (needsTimeline(sum)) scheduleRebuild();
      if (needsInspector(sum)) scheduleInspector();
      if (FM._px1 && FM._px1.friend) { try { FM._px1.friend(); } catch (e) {} }
      if (pk.comments && C.comments && C.comments.onChange) { try { C.comments.onChange(); } catch (e) {} }
      if ((pk.notes || sum.release) && FM.notepad && FM.notepad.onRemote) { try { FM.notepad.onRemote(); } catch (e) {} }
    },
    install: function () {
      if (installed) return;
      installed = true;
      pointers = 0; keyHeld = false; lastLocalChangeAt = 0;
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('pointerup', onPointerUp, true);
      document.addEventListener('pointercancel', onPointerUp, true);
      document.addEventListener('keydown', onKeyDown, true);
      document.addEventListener('keyup', onKeyUp, true);
      document.addEventListener('input', onInput, true);
    },
    uninstall: function () {
      if (!installed) return;
      installed = false;
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('pointercancel', onPointerUp, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
      document.removeEventListener('input', onInput, true);
      pointers = 0; keyHeld = false; pointerInInspector = false;
    },
    persistBase: function (state, pid) {
      const gpid = pid || (C.session && C.session.gpid) || openPid();
      if (!gpid) return false;
      if (FM.storage.unsavedOnScreen && FM.storage.unsavedOnScreen()) return false;
      return FM.storage.collabPut('collab:base:' + gpid, { v: 1, gpid: gpid, epoch: state.epoch, seq: state.seq, cid: state.cid || 0, D: state.D, at: Date.now() });
    },
    readBase: function (gpid) { return FM.storage.collabGet('collab:base:' + (gpid || openPid())); },
    dropBase: function (gpid) { return FM.storage.collabDel('collab:base:' + (gpid || openPid())); },
    saveRoomIds: function (ids, pid) {
      const gpid = pid || (C.session && C.session.gpid) || openPid();
      if (!gpid) return;
      if (ids.length) localStorage.setItem('fm.collab.had.' + gpid, JSON.stringify(ids)); else localStorage.removeItem('fm.collab.had.' + gpid);
    },
    readRoomIds: function (pid) {
      let ids = null;
      try { ids = JSON.parse(localStorage.getItem('fm.collab.had.' + (pid || (C.session && C.session.gpid) || openPid())) || '[]'); } catch (e) {}
      return Array.isArray(ids) ? ids : [];
    },
    stillStored: function (ids, pid) {
      const raw = localStorage.getItem('fm.proj.' + (pid || (C.session && C.session.gpid) || openPid())) || '';
      return ids.filter(function (id) { return raw.indexOf('"id":"' + id + '"') >= 0; });
    },
    installed: function () { return installed; },
    _touch: function () { lastLocalChangeAt = Date.now(); },
    _quiet: function () { lastLocalChangeAt = 0; pointers = 0; keyHeld = false; pointerInInspector = false; }
  };
  const AUDIO_KEYS = ['volume', 'fadeIn', 'fadeOut', 'fadeInLead', 'fadeOutTail', 'audioFx', 'muted', 'solo', 'speed', 'start', 'trimStart', 'duration', 'reversed'];
  function audioTouched(sum) {
    if (sum.structural) return true;
    const keys = sum.paths || [];
    for (let i = 0; i < keys.length; i++) {
      const p = P.fromWire(keys[i]);
      if (!p || p[0] !== 'L' || p.length < 3) continue;
      if (AUDIO_KEYS.indexOf(p[2]) >= 0) return true;
    }
    return false;
  }
  const LAYOUT_KEYS = ['start', 'duration', 'trimStart', 'name', 'visible', 'locked', 'labelColor', 'clipColor', 'parent', 'collapsed'];
  function needsTimeline(sum) {
    if (sum.structural) return true;
    const keys = sum.paths || [];
    for (let i = 0; i < keys.length; i++) {
      const p = P.fromWire(keys[i]);
      if (!p) return true;
      if (p[0] === 'P') continue;
      if (p.length < 3) return true;
      if (LAYOUT_KEYS.indexOf(p[2]) >= 0) return true;
      return true;
    }
    return false;
  }
  function needsInspector(sum) {
    const sel = FM.scene.selectedId, T = FM.simpleTools;
    if (!sel) return !!(T && T.projectPanelStale && T.projectPanelStale());
    return !!(sum.layerIds && sum.layerIds[sel]);
  }

  function scheduleRebuild() {
    const t = Date.now();
    if (t - lastRebuildAt >= 200) { lastRebuildAt = t; doRebuild(); return; }
    if (rebuildPending) return;
    rebuildPending = true;
    setTimeout(function () { rebuildPending = false; lastRebuildAt = Date.now(); doRebuild(); }, 200 - (t - lastRebuildAt));
  }
  function doRebuild() { if (FM.timeline && FM.timeline.rebuild) { try { FM.timeline.rebuild(); } catch (e) {} } }

  function scheduleInspector() {
    if (bridge.interactingInInspector()) {
      if (inspectorPending) return;
      inspectorPending = true;
      setTimeout(function () { inspectorPending = false; scheduleInspector(); }, 250);
      return;
    }
    const t = Date.now();
    if (t - lastInspectorAt >= 500) { lastInspectorAt = t; doInspector(); return; }
    if (inspectorPending) return;
    inspectorPending = true;
    setTimeout(function () { inspectorPending = false; lastInspectorAt = Date.now(); doInspector(); }, 500 - (t - lastInspectorAt));
  }
  function doInspector() { if (FM.inspector && FM.inspector.refresh) { try { FM.inspector.refresh(); } catch (e) {} } }

  function syncCollabBanner() {
    if (C.ui && C.ui.syncBanner) { try { C.ui.syncBanner(); } catch (e) {} }
  }

  C.bridge = bridge;

})(window.FM);
