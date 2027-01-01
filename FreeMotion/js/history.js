window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const stack = [];
  const metas = [];
  let commitSeq = 0;
  let index = -1;
  let suppress = false;
  let opening = false;
  let muteDepth = 0, era = 0;
  const docPart = s => { const i = s.lastIndexOf(',"selectedId":'); return i < 0 ? s : s.slice(0, i); };
  function snap() {
    const s = JSON.stringify({ project: FM.scene.project, layers: FM.scene.layers, selectedId: FM.scene.selectedId, selectedIds: FM.scene.selectedIds }, FM.jsonReplacer);
    return index >= 0 && docPart(stack[index]) === docPart(s) ? stack[index] : s;
  }
  function carryOpen(from, to) {
    if (!Array.isArray(from) || !Array.isArray(to)) return;
    for (let i = 0; i < from.length && i < to.length; i++) {
      const a = from[i], b = to[i];
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || a.type !== b.type || a.id !== b.id) continue;
      if (a._expanded) b._expanded = true;
      carryOpen(a.effects, b.effects);
    }
  }
  function keepOpenRows(oldLayers, newLayers) {
    const was = new Map();
    (oldLayers || []).forEach(l => { if (l && l.id) was.set(l.id, l); });
    (newLayers || []).forEach(l => {
      const o = l && was.get(l.id);
      if (!o) return;
      carryOpen(o.effects, l.effects);
      carryOpen(o.audioFx, l.audioFx);
      carryOpen(o.masks, l.masks);
      if (Array.isArray(o.captions) && Array.isArray(l.captions)) o.captions.forEach((c, k) => { if (c && l.captions[k]) carryOpen(c.effects, l.captions[k].effects); });
    });
  }

  function restore(str) {
    const s = JSON.parse(str);
    if (FM.storage && FM.storage._sanitizeLayers) { try { FM.storage._sanitizeLayers(s.layers); } catch (e) {} }
    const wasSelected = FM.scene.selectedId;
    const wasIds = FM.selectionIds ? FM.selectionIds() : (wasSelected ? [wasSelected] : []);
    const hadIds = new Set(FM.scene.layers.map(l => l.id));
    suppress = true;
    const outgoing = FM.scene.layers;
    FM.scene.project = s.project;
    FM.scene.layers = s.layers;
    try { keepOpenRows(outgoing, s.layers); } catch (e) {}
    const alive = id => !!FM.layerById(FM.scene, id);
    const group = id => { const l = FM.layerById(FM.scene, id); return !!l && l.type === 'group'; };
    const freed = wasSelected && !alive(wasSelected) && outgoing.some(l => l.id === wasSelected && l.type === 'group') ? outgoing.filter(l => l.parent === wasSelected && alive(l.id)).map(l => l.id) : [];
    const made = wasSelected && alive(wasSelected) ? FM.layerById(FM.scene, wasSelected).parent : null;
    if (made && !hadIds.has(made) && group(made) && wasIds.every(id => alive(id) && FM.layerById(FM.scene, id).parent === made)) {
      FM.scene.selectedId = made;
      FM.scene.selectedIds = [made];
    } else if (freed.length) {
      FM.scene.selectedId = freed[freed.length - 1];
      FM.scene.selectedIds = freed;
    } else if (wasSelected && alive(wasSelected)) {
      const keep = wasIds.filter(alive);
      FM.scene.selectedId = wasSelected;
      FM.scene.selectedIds = keep.indexOf(wasSelected) >= 0 ? keep : [wasSelected];
    } else if (!wasSelected) {
      const back = FM.scene.layers.filter(l => !hadIds.has(l.id));
      const backIds = new Set(back.map(l => l.id));
      const tops = back.filter(l => !(l.parent && backIds.has(l.parent))).map(l => l.id);
      FM.scene.selectedId = tops.length ? tops[0] : null;
      FM.scene.selectedIds = tops;
    } else {
      FM.scene.selectedId = null;
      FM.scene.selectedIds = [];
    }
    try {
      FM.history._afterExternalChange(freed.length ? FM.scene.selectedId : wasSelected, { pause: true });
      if (FM.resizeCanvas) FM.resizeCanvas();
      FM.refreshAll();
      if (FM.seekVideosToTime) FM.seekVideosToTime();
    } finally {
      suppress = false;
    }
    const now = snap();
    return now === str ? null : now;
  }
  function afterExternalChange(wasSelected, opts) {
    const pause = !opts || opts.pause !== false;
    const ids = FM.scene.selectedIds;
    if (Array.isArray(ids) && ids.some(id => !FM.layerById(FM.scene, id))) {
      FM.scene.selectedIds = ids.filter(id => FM.layerById(FM.scene, id));
    }
    if (wasSelected && !FM.layerById(FM.scene, wasSelected)) {
      FM.scene.selectedId = null;
      FM.scene.selectedIds = [];
      if (FM.cancelGesturesOn) FM.cancelGesturesOn(wasSelected);
    }
    const fb = FM.fxBrowser;
    if (fb && fb.isOpen && fb.isOpen() && fb.layerId && !FM.layerById(FM.scene, fb.layerId())) { try { fb.close(); } catch (e) {} }
    if (FM.restoreReplacedMedia) { try { FM.restoreReplacedMedia(); } catch (e) {} }
    if (FM.groupContext && !FM.scene.layers.some(l => l.id === FM.groupContext && !(FM.heldAround && FM.heldAround(l)))) {
      if (FM.exitGroup) FM.exitGroup(true); else FM.groupContext = null;
    }
    if (FM.maskTool && FM.maskTool.resync) FM.maskTool.resync();
    if (FM._syncViewRail) FM._syncViewRail();
    if (FM.yieldToLock) FM.yieldToLock();
    const t0 = FM.time;
    FM.time = Math.max(0, Math.min((FM.scene.project && FM.scene.project.duration) || 0, FM.time || 0));
    if (FM.time !== t0 && !FM.playing) {
      if (FM.seekVideosToTime) FM.seekVideosToTime();
      if (FM.updateReadout) FM.updateReadout();
    }
    if (pause && FM.playing && FM.pause) FM.pause();
  }
  function syncButtons() {
    const u = document.getElementById('btn-undo'), r = document.getElementById('btn-redo');
    const box = FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive() ? FM.cropTool : FM.touchupTool && FM.touchupTool.isOpen() ? FM.touchupTool : null;
    const collabUndo = !!(FM.collab && FM.collab.undoActive && FM.collab.undoActive());
    const canU = collabUndo && !box ? !!FM.collab.canUndo() : box ? box.canStep(-1) : index > 0;
    const canR = collabUndo && !box ? !!FM.collab.canRedo() : box ? box.canStep(1) : index < stack.length - 1;
    if (u) { u.classList.toggle('is-off', !canU); u.setAttribute('aria-disabled', canU ? 'false' : 'true'); }
    if (r) { r.classList.toggle('is-off', !canR); r.setAttribute('aria-disabled', canR ? 'false' : 'true'); }
    if (FM.inspector && FM.inspector.syncKeyframeNames) FM.inspector.syncKeyframeNames();
  }
  function stepDone(ok, kind, meta) {
    const ran = ok === true;
    let ls = null;
    if (ran) {
      if (meta === undefined) ls = FM.collab && FM.collab.lastStep ? FM.collab.lastStep() : null;
      else if (meta) { ls = { label: meta.label || null, ed: meta.ed || null, arr: !!meta.arr, soft: false, who: null }; if (Array.isArray(meta.at)) ls.at = meta.at.slice(); }
      if (!ls) ls = { label: null, ed: null, arr: false, soft: false, who: null };
    }
    FM.history.lastStep = ls;
    if (ran && FM.spine && FM.spine.undoSaid) { try { FM.spine.undoSaid(ls, kind); } catch (e) {} }
    return ran;
  }
  FM.history = {
    lastStep: null,
    canUndo() { return index > 0; },
    _steps() { return { len: stack.length, index: index }; },
    canRedo() { return index < stack.length - 1; },
    refreshButtons() { syncButtons(); },
    drew(layer, was) {
      const now = JSON.stringify(layer, FM.jsonReplacer);
      if (now === was) return;
      if (FM.collab && FM.collab.drew) { try { FM.collab.drew(JSON.parse(was), JSON.parse(now)); } catch (e) {} }
      const at = index < 0 ? -1 : stack[index].indexOf(was);
      if (at >= 0) stack[index] = stack[index].slice(0, at) + now + stack[index].slice(at + was.length);
    },
    redoDepth() { return index < 0 ? 0 : stack.length - 1 - index; },
    wouldStep() { if (suppress || muteDepth > 0) return false; return !(index >= 0 && stack[index] === snap()); },
    syncButtons: syncButtons,
    _afterExternalChange: afterExternalChange,
    _snapshotsUpTo() { return stack.slice(0, index + 1); },
    _metasUpTo() { return metas.slice(0, index + 1); },
    _metaHere() { return index >= 0 ? metas[index] : null; },
    _commitSeq() { return commitSeq; },
    putBack() { if (index < 0 || suppress) return false; const re = restore(stack[index]); if (re) stack[index] = re; if (FM.releaseUnreachableMedia) { try { FM.releaseUnreachableMedia(stack); } catch (e) {} } if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync(); syncButtons(); return true; },
    joinLast(mark) {
      const a = metas[index - 1], b = metas[index];
      if (!mark || index < 2 || index !== stack.length - 1 || !a || !b || a.ai !== mark || b.ai !== mark) return false;
      stack.splice(index - 1, 1); metas.splice(index - 1, 1); index--;
      if (FM.releaseUnreachableMedia) { try { FM.releaseUnreachableMedia(stack); } catch (e) {} }
      syncButtons(); return true;
    },
    renameProject(name) {
      for (let i = 0; i < stack.length; i++) {
        try {
          const o = JSON.parse(stack[i]);
          if (!o || !o.project || o.project.name === name) continue;
          o.project.name = name;
          stack[i] = JSON.stringify(o, FM.jsonReplacer);
        } catch (e) {}
      }
    },
    reset() {
      opening = true; muteDepth = 0; era++;
      stack.length = 0; metas.length = 0; index = -1; this.commit();
      if (FM.releaseUnreachableMedia) { try { FM.releaseUnreachableMedia(stack); } catch (e) {} }
      if (FM.storage && FM.storage.clearDirty) FM.storage.clearDirty();
      syncButtons();
      if (FM.collab && FM.collab.onReset) FM.collab.onReset();
    },
    forget() {
      const was = muteDepth; muteDepth = 0;
      stack.length = 0; metas.length = 0; index = -1;
      try { this.commit(); } finally { muteDepth = was; }
      if (FM.releaseUnreachableMedia) { try { FM.releaseUnreachableMedia(stack); } catch (e) {} }
      syncButtons();
    },
    mute() { muteDepth++; return era; },
    unmute(of) { if (muteDepth > 0 && (of === undefined || of === era)) muteDepth--; },
    isMuted() { return muteDepth > 0; },
    commit(meta) {
      const opened = opening; opening = false;
      if (suppress) return;
      if (muteDepth > 0) return;
      if (index >= 0 && FM.syncKaraokeTimingFrom && FM.scene.layers.some(l => l && l.karaokeOf)) {
        try {
          if (FM.syncKaraokeTimingFrom(JSON.parse(stack[index]).layers)) {
            if (FM.seekVideosToTime) FM.seekVideosToTime();
            if (FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
            if (FM.requestRender) FM.requestRender();
          }
        } catch (e) { console.warn('Could not synchronize vocal-removed track', e); }
      }
      const cb = FM.collab && (FM.collab.active || !!(FM.collab.undoActive && FM.collab.undoActive()));
      if (cb) FM.collab.beforeSnap();
      const s = snap();
      if (index >= 0 && stack[index] === s) { if (cb) FM.collab.afterCommit(meta); return; }
      let discarded = stack.length > index + 1;
      stack.splice(index + 1);
      stack.push(s);
      metas.splice(index + 1); metas.push(meta && typeof meta === 'object' ? meta : null); commitSeq++;
      index = stack.length - 1;
      if (stack.length > 120) { stack.shift(); metas.shift(); index--; discarded = true; }
      let bytes = 0; for (let i = 0; i < stack.length; i++) bytes += stack[i].length;
      while (bytes > 48000000 && stack.length > 8) { bytes -= stack[0].length; stack.shift(); metas.shift(); index--; discarded = true; }
      if (discarded && FM.releaseUnreachableMedia) { try { FM.releaseUnreachableMedia(stack); } catch (e) {} }
      if (cb) FM.collab.afterCommit(meta);
      if (FM.storage) FM.storage.autosave(opened);
      syncButtons();
    },
    undo() { if (FM.spine && FM.spine.running && FM.spine.queueStep) return FM.spine.queueStep('undo'); if (FM.flushPendingCommit) FM.flushPendingCommit(); if (FM.textEdit && FM.textEdit.flush) FM.textEdit.flush(); if (FM.collab && FM.collab.undoActive && FM.collab.undoActive()) { const ok = FM.collab.undo(); if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync(); stepDone(ok, 'undo'); return ok; } let ran = false, meta = null; if (index > 0) { meta = metas[index]; index--; ran = true; const re = restore(stack[index]); if (re) stack[index] = re; if (FM.storage) FM.storage.autosave(); } if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync(); syncButtons(); return stepDone(ran, 'undo', meta); },
    redo() { if (FM.spine && FM.spine.running && FM.spine.queueStep) return FM.spine.queueStep('redo'); if (FM.flushPendingCommit) FM.flushPendingCommit(); if (FM.textEdit && FM.textEdit.flush) FM.textEdit.flush(); if (FM.collab && FM.collab.undoActive && FM.collab.undoActive()) { const ok = FM.collab.redo(); if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync(); stepDone(ok, 'redo'); return ok; } let ran = false, meta = null; if (index < stack.length - 1) { index++; meta = metas[index]; ran = true; const re = restore(stack[index]); if (re) stack[index] = re; if (FM.storage) FM.storage.autosave(); } if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync(); syncButtons(); return stepDone(ran, 'redo', meta); },
  };
  ['undo', 'redo'].forEach(kind => {
    const run = FM.history[kind];
    FM.history[kind] = function () {
      if (FM.perform && FM.perform.onStep(kind)) return false;
      const ran = run.apply(this, arguments);
      if (ran === true) { try { window.dispatchEvent(new CustomEvent('fm-history', { detail: { kind: kind } })); } catch (e) {} }
      return ran;
    };
  });
})(window.FM);
