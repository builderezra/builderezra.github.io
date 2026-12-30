window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const GATED = false;
  const W = () => (FM.spineWords && FM.spineWords.editor) || {};
  let mode = 'full';
  let lastPid = undefined;
  let pendingFx = false;
  let revealWatch = null;
  const listeners = [];

  const body = () => document.body;
  const enabled = () => !GATED || !!(FM.settings && FM.settings.get && FM.settings.get('simpleEditor'));
  const openPid = () => (FM.storage && FM.storage.openProjectId) ? FM.storage.openProjectId() : null;
  const card = pid => { try { return ((FM.projects && FM.projects.list && FM.projects.list()) || []).find(p => p.id === pid) || null; } catch (e) { return null; } };
  const safe = f => { try { return !!f(); } catch (e) { return false; } };
  function homeFor(pid) {
    if (!enabled()) return 'full';
    const c = pid ? card(pid) : null;
    return (c && c.editor === 'simple') ? 'simple' : 'full';
  }
  function forNew() {
    if (!enabled()) return 'full';
    let last = null;
    try { last = localStorage.getItem('fm.editor.last'); } catch (e) {}
    return last === 'simple' ? 'simple' : 'full';
  }
  function remember(pid, ed) {
    try { localStorage.setItem('fm.editor.last', ed); } catch (e) {}
    if (!pid || !FM.projects || !FM.projects.list || !FM.projects.saveIndex) return;
    const idx = FM.projects.list(), e = idx.find(p => p.id === pid);
    if (!e || e.editor === ed) return;
    e.editor = ed;
    FM.projects.saveIndex(idx);
  }
  const click = sel => { const b = document.querySelector(sel); if (!b) return false; b.click(); return true; };
  const HOLDS = [
    { id: 'crop',    live: () => FM.cropTool && FM.cropTool.isActive() && FM.cropTool.changed(),       keep: () => click('#crop-bar .cb-done') },
    { id: 'touchup', live: () => FM.touchupTool && FM.touchupTool.isOpen() && FM.touchupTool.changed(), keep: () => click('#touchup-bar .cb-done') },
    { id: 'pen',     live: () => FM.drawTool && FM.drawTool.active && FM.drawTool.mode === 'vector' && FM.drawTool.points.length > 0,
      keep: () => { if (FM.drawTool.points.length >= 3) return click('#draw-bar .db-done'); if (FM.drawTools) FM.drawTools.stop(); return true; } }
  ];
  const COMMITS = [
    { id: 'text',   live: () => FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive(), close: () => FM.textEdit.stop() },
    { id: 'mask',   live: () => FM.maskTool && FM.maskTool.isActive && FM.maskTool.isActive(), close: () => FM.maskTool.stop() },
    { id: 'points', live: () => FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive(), close: () => FM.pointEdit.stop() },
    { id: 'wheel',  live: () => FM.hasPendingCommit && FM.hasPendingCommit(), close: () => FM.flushPendingCommit() }
  ];
  const QUIET = [
    { id: 'crop',    live: () => FM.cropTool && FM.cropTool.isActive(),    close: () => FM.cropTool.stop() },
    { id: 'touchup', live: () => FM.touchupTool && FM.touchupTool.isOpen(), close: () => FM.touchupTool.close() },
    { id: 'path',    live: () => FM.motionPath && FM.motionPath.isActive && FM.motionPath.isActive(), close: () => FM.motionPath.stop() },
    { id: 'tracker', live: () => FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking(), close: () => FM.tracker.cancel() }
  ];
  const STAYS = ['draw-freehand'];
  FM.editorGuardLists = { HOLDS: HOLDS.map(h => h.id), COMMITS: COMMITS.map(c => c.id), QUIET: QUIET.map(q => q.id).concat(['graph']), STAYS: STAYS, REFUSED: ['voice'] };
  function busyReason() {
    if (FM._exporting) return 'export';
    if (FM.voiceRec && FM.voiceRec.isOpen && FM.voiceRec.isOpen()) return 'recording';
    if ((FM.spine && (FM.spine.running || FM.spine.reading > 0 || (FM.spine.queue && FM.spine.queue.length))) || body().classList.contains('sm-running')) return 'busy';
    if (FM.jobDepth && FM.jobDepth() > 0) return 'busy';
    if ((FM.timeline && FM.timeline.gestureLive && FM.timeline.gestureLive()) || (FM.canvasGestureLive && FM.canvasGestureLive())) return 'drag';
    return '';
  }
  const canRedoNow = () => safe(() => (FM.collab && FM.collab.undoActive && FM.collab.undoActive()) ? FM.collab.canRedo() : FM.history.canRedo());
  const redoCountNow = () => { try { return ((FM.collab && FM.collab.undoActive && FM.collab.undoActive()) ? FM.collab.redoDepth() : FM.history.redoDepth()) || 1; } catch (e) { return 1; } };
  function plan(to) {
    const p = { to: to, refuse: busyReason(), lose: [], steps: 0, writes: ['card.editor', 'fm.editor.last'] };
    HOLDS.forEach(h => { if (safe(h.live)) p.lose.push(h.id); });
    const penDiscard = id => id === 'pen' && FM.drawTool && FM.drawTool.points.length < 3;
    const collabUndo = safe(() => FM.collab && FM.collab.undoActive && FM.collab.undoActive());
    const wouldStep = () => { try { return !FM.history.wouldStep || FM.history.wouldStep(); } catch (e) { return true; } };
    const commitStep = COMMITS.some(c => safe(c.live)) && (collabUndo || wouldStep());
    p.steps = p.lose.filter(id => !penDiscard(id)).length + (commitStep ? 1 : 0);
    if (p.steps && canRedoNow()) p.lose.push('redo');
    return p;
  }
  function warning(p) {
    const w = W().warn || {}, to = p.to === 'simple' ? (W().simple || 'Simple') : (W().full || 'Full');
    const lines = p.lose.map(id => id === 'pen' && FM.drawTool && FM.drawTool.points.length < 3 ? w.penShort(FM.drawTool.points.length) : (id === 'redo' ? w.redo(redoCountNow()) : w[id]));
    const one = p.lose.length === 1 ? p.lose[0] : null;
    return { title: (w.title || 'Switch to ') + to + '?', message: lines.join('\n'),
             ok: one ? ((one === 'pen' && FM.drawTool.points.length < 3) ? w.okAnyway : (w.ok[one] || w.okAnyway)) : w.okSeveral,
             cancel: w.stay || 'Stay' };
  }
  function refuse(kind) {
    const r = (W().refuse || {})[kind] || '';
    window.dispatchEvent(new CustomEvent('fm-editor-refuse', { detail: { kind: kind, text: r } }));
    return false;
  }
  function apply(next, opts) {
    next = next === 'simple' && enabled() ? 'simple' : 'full';
    opts = opts || {};
    if (next === mode && !opts.force) return true;
    if (busyReason() && !opts.force) return false;
    if (HOLDS.some(h => safe(h.live))) return false;
    if (revealWatch) revealWatch();
    COMMITS.forEach(c => { if (safe(c.live)) { try { c.close(); } catch (e) {} } });
    QUIET.forEach(q => { if (safe(q.live)) { try { q.close(); } catch (e) {} } });
    const morph = !opts.quiet && (opts.from === 'cog' || !!opts.morph);
    if (FM.editorMorph) { try { if (morph) FM.editorMorph.capture(mode, next); else FM.editorMorph.forget(); } catch (e) {} }
    const had = document.activeElement;
    mode = next;
    if (FM._stageUnpin) { try { FM._stageUnpin(); } catch (e) {} }
    lastPid = openPid();
    body().classList.toggle('ed-simple', mode === 'simple');
    bandNow();
    if (FM.groupContext && FM.exitGroup) { try { FM.exitGroup(true); } catch (e) {} }
    if (opts.from === 'cog') pendingFx = true; else if (!opts.quiet && !opts.morph) crossfade();
    if (FM.syncSelectionChrome) FM.syncSelectionChrome();
    listeners.forEach(f => { try { f(mode); } catch (e) {} });
    bandNow();
    if (!opts.noRebuild && FM.timeline && FM.timeline.rebuild) FM.timeline.rebuild();
    if (FM._dockSheet) requestAnimationFrame(FM._dockSheet);
    if (!opts.quiet && (!had || had === document.body || !had.isConnected || !had.getClientRects().length)) {
      const c = ['m-settings', 'btn-settings'].map(id => document.getElementById(id)).find(b => b && b.getClientRects().length);
      if (c) { try { c.focus({ preventScroll: true }); } catch (e) {} }
    }
    if (morph && opts.from !== 'cog' && mode === 'full') revealPicked();
    if (morph && opts.from !== 'cog' && !playMorph()) crossfade();
    return true;
  }
  const playMorph = () => { try { return !!(FM.editorMorph && FM.editorMorph.play()); } catch (e) { return false; } };
  const bandNow = () => { if (typeof FM.pcTransportRoom === 'function') { try { FM.pcTransportRoom(); } catch (e) {} } };
  function crossfade() {
    const panel = document.getElementById('timeline-panel');
    if (!panel || (FM.reducedMotion && FM.reducedMotion())) return;
    panel.classList.remove('ed-xfade'); void panel.offsetWidth; panel.classList.add('ed-xfade');
    setTimeout(() => panel.classList.remove('ed-xfade'), 180);
  }
  const REVEAL_ENDS = ['pointerdown', 'wheel', 'keydown'];
  function revealRow(id) {
    const sc = document.getElementById('timeline');
    if (mode !== 'full' || !id || !sc || !sc.clientHeight) return;
    const clip = Array.prototype.find.call(document.querySelectorAll('#tl-tracks .clip[data-id]'), c => c.dataset.id === id);
    const row = clip && clip.closest('.track-row');
    if (!row) return;
    const v = sc.getBoundingClientRect(), ru = document.getElementById('tl-rulerrow'), r = row.getBoundingClientRect();
    const top = Math.max(v.top + sc.clientTop, ru ? ru.getBoundingClientRect().bottom : -Infinity), bottom = v.top + sc.clientTop + sc.clientHeight;
    let d = r.bottom > bottom ? r.bottom - bottom : 0;
    if (r.top - d < top) d = r.top - top;
    if (Math.abs(d) >= 1) sc.scrollTop = Math.max(0, sc.scrollTop + d);
  }
  function revealPicked() {
    if (revealWatch) revealWatch();
    const id = FM.scene && FM.scene.selectedId, sc = document.getElementById('timeline');
    if (!id || !sc) return;
    try { revealRow(id); } catch (e) {}
    if (typeof ResizeObserver === 'undefined') return;
    let timer = 0;
    const ro = new ResizeObserver(() => { if (revealWatch === off && FM.scene && FM.scene.selectedId === id) { try { revealRow(id); } catch (e) {} } });
    const off = () => {
      if (revealWatch !== off) return;
      revealWatch = null;
      clearTimeout(timer);
      try { ro.disconnect(); } catch (e) {}
      REVEAL_ENDS.forEach(k => document.removeEventListener(k, off, true));
    };
    revealWatch = off;
    REVEAL_ENDS.forEach(k => document.addEventListener(k, off, { capture: true, passive: true }));
    timer = setTimeout(off, 1000);
    ro.observe(sc);
  }
  function set(next, opts) {
    const from = mode;
    if (!apply(next, opts)) return false;
    remember(openPid(), mode);
    if (from !== mode) announce();
    return true;
  }
  function announce() {
    const w = W();
    let live = document.getElementById('ed-live');
    if (!live) { live = document.createElement('div'); live.id = 'ed-live'; live.className = 'sm-vh'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); document.body.appendChild(live); }
    if (live) live.textContent = mode === 'simple' ? (w.liveSimple || 'Simple editor') : (w.liveFull || 'Full editor');
  }
  async function request(to, o) {
    to = to === 'simple' ? 'simple' : 'full';
    o = o || {};
    if (to === mode) return true;
    const p = plan(to);
    if (p.refuse) return refuse(p.refuse);
    if (p.lose.length) {
      const ok = FM.ask ? await FM.ask(warning(p)) : false;
      if (!ok) return false;
      const again = plan(to);
      if (again.refuse) return refuse(again.refuse);
      for (const id of again.lose) {
        const h = HOLDS.find(x => x.id === id);
        if (h && !h.keep()) return refuse('unsettled');
      }
    }
    if (o.hop) { if (!apply(to, { morph: true })) return refuse('unsettled'); announce(); return true; }
    return set(to, { from: o.from }) || refuse('unsettled');
  }

  FM.editor = {
    mode: () => mode,
    isSimple: () => mode === 'simple',
    enabled: enabled,
    homeFor: homeFor,
    forNew: forNew,
    plan: plan,
    request: request,
    apply: apply,
    set: set,
    onChange: f => { if (typeof f === 'function') listeners.push(f); },
    afterCogClose() { if (pendingFx) { pendingFx = false; if (!playMorph()) crossfade(); } },
    syncProject() {
      const pid = openPid();
      if (pid === lastPid) return;
      const want = homeFor(pid);
      if (want === mode) { lastPid = pid; return; }
      if (apply(want, { quiet: true, force: true, noRebuild: true })) lastPid = pid;
    },
    async onPreviewFlip() {
      if (!GATED) return;
      body().classList.toggle('sm-on', enabled());
      if (!enabled()) { if (mode !== 'full' && !(await request('full', { from: 'settings' }))) FM.settings.set('simpleEditor', true); }
      else { const want = homeFor(openPid()); if (want !== mode) apply(want, { force: true }); }
    },
    onKey(e) {
      if (mode === 'simple' && e.altKey && !(e.metaKey || e.ctrlKey) && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && FM.spine && FM.spine.cmd && FM.spine.cmd.move) {
        const sel = FM.selectionIds ? FM.selectionIds() : [];
        if (sel.length === 1 && FM.spine.read(FM.scene).isMain(sel[0])) { e.preventDefault(); if (!e.repeat) FM.spine.cmd.move(sel[0], e.code === 'ArrowLeft' ? -1 : 1); return true; }
      }
      if (mode !== 'simple') return false;
      const mod = e.metaKey || e.ctrlKey;
      const S = FM.spine;
      if (!S || !S.cmd) return false;
      const lines = (FM.spineWords && FM.spineWords.lines) || {};
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      const R = S.read(FM.scene);
      const one = ids.length === 1 ? ids[0] : null;
      const t = FM.time || 0;
      const inside = id => { const l = FM.layerById(FM.scene, id); return !!l && t > (+l.start || 0) + 1e-4 && t < (+l.start || 0) + (+l.duration || 0) - 1e-4; };
      const mainTarget = () => {
        if (one && R.isMain(one) && inside(one)) return one;
        const m = S.mainAtTime(R, t);
        if (m && FM.selectLayer && FM.scene.selectedId !== m.id) FM.selectLayer(m.id);
        return m ? m.id : null;
      };
      if (!mod && (e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyS')) {
        if (one && !R.isMain(one) && e.code !== 'KeyS') return false;
        e.preventDefault();
        if (e.repeat) return true;
        if (e.code === 'KeyS') { splitHere(); return true; }
        const id = mainTarget();
        if (!id) { S.say(lines.noClipHere || 'No clip at the playhead'); return true; }
        if (e.code === 'KeyA') S.cmd.trimHead(id); else if (e.code === 'KeyD') S.cmd.trimTail(id); else S.cmd.split(id);
        return true;
      }
      if (!mod && (e.code === 'Backspace' || e.code === 'Delete')) {
        if (QUIET.some(q => q.live())) { e.preventDefault(); return true; }
        const mains = ids.filter(id => R.isMain(id));
        if (!mains.length) return false;
        e.preventDefault();
        if (ids.length > 1) { S.say(lines.deleteOne || 'Delete one clip at a time'); return true; }
        S.cmd.del(mains[0]);
        return true;
      }
      if (mod && (e.key === 'd' || e.key === 'D') && one && R.isMain(one)) { e.preventDefault(); S.cmd.duplicate(one); return true; }
      return false;
    },
    splitHere: () => splitHere(),
    _state: () => ({ mode: mode, lastPid: lastPid, pendingFx: pendingFx })
  };
  function splitHere() {
    const S = FM.spine;
    if (!S || !S.cmd) return;
    const lines = (FM.spineWords && FM.spineWords.lines) || {};
    const ids = FM.selectionIds ? FM.selectionIds() : [];
    const R = S.read(FM.scene), one = ids.length === 1 ? ids[0] : null, t = FM.time || 0;
    if (one && !R.isMain(one)) { S.cmd.split(one); return; }
    const inside = id => { const l = FM.layerById(FM.scene, id); return !!l && t > (+l.start || 0) + 1e-4 && t < (+l.start || 0) + (+l.duration || 0) - 1e-4; };
    let id = (one && inside(one)) ? one : null;
    if (!id) {
      const m = S.mainAtTime(R, t);
      if (m && FM.selectLayer && FM.scene.selectedId !== m.id) FM.selectLayer(m.id);
      id = m ? m.id : null;
    }
    if (!id) { S.say(lines.noClipHere || 'No clip at the playhead'); return; }
    S.cmd.split(id);
  }
  const NP_CLS = 'sm-np-ed';
  let npPick = null, npTouched = false, npOpen = false;
  function npEdPick(ed) {
    npPick = ed; npTouched = true;
    npEdSync();
  }
  function npEdCommit(e) {
    if (!npTouched || !npPick) return;
    const t = e.target;
    const create = e.type === 'click' ? !!(t && t.closest && t.closest('#hm-create'))
      : (e.key === 'Enter' && !!(t && t.id === 'hm-new-name'));
    if (!create) return;
    try { localStorage.setItem('fm.editor.last', npPick); } catch (x) {}
    npTouched = false;
  }
  function npEdSync() {
    const g = document.querySelector('#hm-dialog .' + NP_CLS);
    if (!g) return;
    const now = npPick || forNew();
    g.querySelectorAll('button[data-ed]').forEach(b => {
      const on = b.dataset.ed === now;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  }
  function npEdMount() {
    const dlg = document.getElementById('hm-dialog');
    if (!dlg || dlg.classList.contains('hidden')) { npOpen = false; return; }
    if (!npOpen) { npOpen = true; npPick = forNew(); npTouched = false; }
    const acts = dlg.querySelector('.hm-dlg-actions');
    let g = dlg.querySelector('.' + NP_CLS);
    if (!enabled()) { if (g) g.remove(); return; }
    if (!acts || !acts.parentNode) return;
    if (!g) {
      const w = W();
      g = document.createElement('div');
      g.className = 'hm-fld ' + NP_CLS;
      const l = document.createElement('span'); l.className = 'sm-np-l'; l.textContent = w.title || 'Editor'; l.setAttribute('aria-hidden', 'true');
      const seg = document.createElement('div');
      seg.className = 'sm-np-seg';
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', w.title || 'Editor');
      [['simple', w.simple || 'Simple'], ['full', w.full || 'Full']].forEach(p => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'sm-np-b'; b.dataset.ed = p[0]; b.textContent = p[1];
        b.setAttribute('role', 'radio');
        b.addEventListener('click', e => { e.preventDefault(); npEdPick(p[0]); });
        seg.appendChild(b);
      });
      seg.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault(); e.stopPropagation();
        const next = (npPick || forNew()) === 'simple' ? 'full' : 'simple';
        npEdPick(next);
        const b = seg.querySelector('button[data-ed="' + next + '"]'); if (b) b.focus();
      });
      g.append(l, seg);
      acts.parentNode.insertBefore(g, acts);
    }
    npEdSync();
  }
  function npEdWatch() {
    const dlg = document.getElementById('hm-dialog');
    if (!dlg || typeof MutationObserver !== 'function') return;
    new MutationObserver(npEdMount).observe(dlg, { attributes: true, attributeFilter: ['class'] });
    dlg.addEventListener('click', npEdCommit, true);
    dlg.addEventListener('keydown', npEdCommit, true);
    npEdMount();
  }

  function wire() {
    npEdWatch();
    if (GATED) body().classList.toggle('sm-on', enabled());
    if (GATED && FM.settings && FM.settings.onChange) FM.settings.onChange(() => { if (!!enabled() !== body().classList.contains('sm-on')) FM.editor.onPreviewFlip(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})(window.FM);
