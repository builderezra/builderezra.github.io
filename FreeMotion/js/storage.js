window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const DB_NAME = 'freemotion', STORE = 'media', SCENE_KEY = 'fm.scene';
  const PROJ_INDEX = 'fm.projects', CUR_KEY = 'fm.currentProject', TPL_INDEX = 'fm.templates', ELEM_INDEX = 'fm.elements';
  let saveTimer = null, thumbTimer = 0;
  let _dirty = false;
  function newId(prefix) { return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function readJSON(key, def) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : def; } catch (e) { return def; } }
  function writeJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { warnQuota(e); return false; } }
  function savedList(key) {
    try { const raw = localStorage.getItem(key), v = raw == null ? [] : JSON.parse(raw); return Array.isArray(v) ? v : null; } catch (e) { return null; }
  }
  function listFor(key) {
    const v = savedList(key); if (v) return v;
    let raw = null;
    try { raw = localStorage.getItem(key); putAside(key, raw); } catch (e) {}
    if (raw == null) return [];
    tellList(key, raw);
    const first = firstOnes(raw), is = listKind(key).is || (e => e.id || e.mid);
    return first.list.filter(is).concat(laterOnes(raw, first.end, is));
  }
  function listedIds(key) {
    try { if (localStorage.getItem(ASIDE + key) != null) return null; } catch (e) { return null; }
    const v = savedList(key); return v ? new Set(v.map(e => e && e.id)) : null;
  }
  function saveList(key, val, quiet) {
    let raw = null;
    try {
      if (!savedList(key)) raw = localStorage.getItem(key);
      if (raw != null && listKind(key).is && !listKind(key).mark) { putAside(key, raw); raw = null; }
    } catch (e) { return false; }
    if (quiet) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return false; } }
    else if (!writeJSON(key, val)) return false;
    if (raw == null) return true;
    try { putAside(key, raw); return true; } catch (e) {}
    try { if (localStorage.getItem(ASIDE + key) == null) localStorage.setItem(ASIDE + key, raw.slice(0, 1)); return true; } catch (e) {}
    try { localStorage.setItem(key, raw); } catch (e) {}
    return false;
  }
  const ASIDE = 'fm.unreadable.', SEEN_KEY = 'fm.unreadableSeen', MEDIA_INDEX = 'fm.medialib';
  const LISTS = {
    'fm.projects': { name: 'projects' },
    'fm.templates': { name: 'templates', files: true }, 'fm.elements': { name: 'elements', files: true }, 'fm.fonts': { name: 'fonts', files: true },
    'fm.medialib': { name: 'imported files', files: true },
    'fm.fxpresets': { name: 'presets', is: e => !!e.name && Array.isArray(e.effects) && !e.params }, 'fm.layerpresets': { name: 'presets', is: e => !!e.name && holds(e.data) },
    'fm.fx.userpresets': { name: 'presets', is: e => !!e.name && !!e.fx && holds(e.params) }, 'fm.afx.userpresets': { name: 'sound presets', is: e => !!e.name && !!e.type && holds(e.params) },
    'fm.afx.uservoices': { name: 'voices', is: e => !!e.name && Array.isArray(e.stack) }, 'fm.sm.looks': { name: 'looks', is: e => !!e.name && holds(e.adjust), mark: true },
    'fm.curves': { name: 'curves', is: e => !!e.name && !!e.kind && !!e.own },
  };
  function holds(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function listKind(key) { return LISTS[key] || {}; }
  function putAside(key, raw) {
    const had = localStorage.getItem(ASIDE + key);
    let text = raw;
    if (raw == null || raw === had) return;
    if (had != null && had.length > 1) { if (had.indexOf(raw) >= 0) return; text = listKind(key).is ? had + '\n' + raw : null; }
    if (text != null) localStorage.setItem(ASIDE + key, text);
    if (_listTold.get(key) !== raw) seenPut(key, false);
  }
  const _telling = new Map(), _listTold = new Map();
  let SEEN_MS = 3000, _backHome = [], _sayDue = false;
  function seenLists() { const v = readJSON(SEEN_KEY, []); return Array.isArray(v) ? v : []; }
  function seenPut(key, on) {
    const was = seenLists(), now = was.filter(k => k !== key); if (on) now.push(key);
    if (!on && now.length === was.length) return;
    try { if (now.length) localStorage.setItem(SEEN_KEY, JSON.stringify(now)); else localStorage.removeItem(SEEN_KEY); } catch (e) {}
  }
  function tellList(key, raw) {
    if (_telling.has(key) || _listTold.get(key) === raw || seenLists().indexOf(key) >= 0) return;
    _telling.set(key, raw); saySoon();
  }
  function saySoon() { if (!_sayDue) { _sayDue = true; whenSeen(sayLists, true); } }
  function listHurt(key) { try { return localStorage.getItem(ASIDE + key) != null || (localStorage.getItem(key) != null && !savedList(key)); } catch (e) { return false; } }
  function sayLists() {
    const due = Array.from(_telling).filter(d => listHurt(d[0])), line = [listLine(due.map(d => d[0])), backLine(_backHome)].filter(Boolean).join(' ');
    _telling.clear(); _backHome = []; _sayDue = false;
    if (!line || !FM.toast) return;
    FM.toast(line, 8000);
    due.forEach(d => _listTold.set(d[0], d[1]));
    if (due.length) setTimeout(() => {
      const t = document.getElementById('toast'), up = !!t && (t.classList.contains('hidden') ? !!(FM.toastPutAway && FM.toastPutAway(line)) : t.textContent === line) && !pageHidden();
      due.forEach(d => { if (_listTold.get(d[0]) !== d[1]) return; if (up) seenPut(d[0], true); else _listTold.delete(d[0]); });
    }, SEEN_MS);
  }
  function backLine(names) {
    if (!names.length) return '';
    const said = names.slice(0, 3).map(n => '“' + cardName(n, 'Untitled') + '”'), last = names.length > 3 ? 'more' : said.length > 1 ? said.pop() : '';
    return (names.length === 1 ? 'A project that was missing from Home is back: ' : names.length + ' projects that were missing from Home are back: ') + said.join(', ') + (last ? ' and ' + last : '') + '.';
  }
  function listLine(keys) {
    const what = []; keys.forEach(k => { const n = listKind(k).name; if (n && k !== PROJ_INDEX && what.indexOf(n) < 0) what.push(n); });
    const last = what.length > 1 ? ' and ' + what.pop() : '';
    return [keys.indexOf(PROJ_INDEX) >= 0 ? 'Your list of projects was damaged, so it was built again from the projects.' : '',
      what.length ? 'Your list' + (last ? 's' : '') + ' of ' + what.join(', ') + last + (last ? ' were' : ' was') + ' damaged, so some may be missing.' : ''].filter(Boolean).join(' ');
  }
  function copyDone(key) { return seenLists().indexOf(key) >= 0 && localStorage.getItem(key) != null && !!savedList(key); }
  function tendLists() {
    Object.keys(LISTS).forEach(key => {
      try {
        const copy = localStorage.getItem(ASIDE + key);
        if (copy == null) return;
        if (!copyDone(key)) { tellList(key, copy); return; }
        if (listKind(key).files) return;
        localStorage.removeItem(ASIDE + key); seenPut(key, false);
      } catch (e) {}
    });
  }
  async function filesAgain(db, key, found) {
    try {
      if (localStorage.getItem(ASIDE + key) == null || !copyDone(key)) return;
      const back = [];
      for (const f of found) if (!FM.media.get(f.id)) { const e = entryAgain(key, f.id, await idbGetMedia(db, f.key, idbGetChecked)); if (e) back.push(e); }
      const list = savedList(key); if (!list) return;
      const of = e => key === MEDIA_INDEX ? e.key : e.id, have = new Set(list.map(e => e && of(e))), more = back.filter(e => !have.has(of(e)) && have.add(of(e)));
      if (more.length && !saveList(key, list.concat(more), true)) return;
      localStorage.removeItem(ASIDE + key); seenPut(key, false);
    } catch (e) {}
  }
  function entryAgain(key, id, rec) {
    if (!rec) return null;
    const L = Array.isArray(rec.layers) ? realLayers(rec) : null, P = rec.project;
    if (key === MEDIA_INDEX) return FM.mediaLib && FM.mediaLib.entryFor ? FM.mediaLib.entryFor(rec, id) : null;
    if (key === FONT_INDEX) return rec.file ? fontCard(id, rec.file) : null;
    if (key === TPL_INDEX) return L && P ? { id: id, name: cardName(P.name, 'Template'), width: P.width, height: P.height, duration: P.duration, thumb: null } : null;
    return L ? { id: id, name: cardName(L[0] && L[0].name, 'Element'), count: L.length, thumb: null } : null;
  }
  function libKnown() { return listedIds(MEDIA_INDEX) !== null; }
  function storedText(id) { try { return localStorage.getItem('fm.proj.' + id); } catch (e) { return null; } }
  function docOf(raw) { try { const d = JSON.parse(raw); return d && d.project ? d : null; } catch (e) { return null; } }
  function unreadableRaw(raw) { return !!raw && !docOf(raw); }
  function unreadableDoc(id) { try { return unreadableRaw(localStorage.getItem('fm.proj.' + id)); } catch (e) { return true; } }
  function unreadableSaid(id, openKept) {
    const idx = readJSON(PROJ_INDEX, []);
    const e = (Array.isArray(idx) && idx.find(p => p && p.id === id)) || {};
    const what = e.templateDraft ? 'Your unfinished edit of this template' : e.elementDraft ? 'Your unfinished edit of this element'
      : e.name ? '“' + String(e.name).slice(0, 80) + '”' : 'That project';
    return what + ' could not be read, so it was not opened. Its stored copy has been kept' + (openKept ? ', and your open project has not been changed.' : '.');
  }
  function unreadableProject(id, raw, openKept) {
    if (!unreadableRaw(raw)) return false;
    try { if (localStorage.getItem('fm.unreadable.' + id) !== raw) localStorage.setItem('fm.unreadable.' + id, raw); } catch (e) {}
    if (FM.toast) FM.toast(unreadableSaid(id, openKept), 6000);
    return true;
  }
  function unreadableName(raw) {
    const m = /"project"\s*:\s*\{\s*"name"\s*:\s*("(?:[^"\\]|\\.){0,400}")/.exec(raw);
    let name = ''; if (m) { try { name = String(JSON.parse(m[1])).replace(/\s+/g, ' ').trim().slice(0, 80); } catch (e) {} }
    return name ? name + ' (unreadable)' : 'Unreadable project';
  }
  function unreadableCard(id, raw, at) {
    return { id: id, name: unreadableName(raw), created: at, modified: at, width: 1080, height: 1920, duration: 0, layers: 0, thumb: null, unreadable: true };
  }
  function indexCardless() {
    const idx = savedList(PROJ_INDEX); if (!idx) return 0;
    const have = new Set(idx.map(p => p && p.id));
    const got = [];
    for (let i = 0; i < localStorage.length; i++) {
      const lk = localStorage.key(i);
      if (!lk || lk.indexOf('fm.proj.') !== 0 || have.has(lk.slice(8))) continue;
      let raw = null; try { raw = localStorage.getItem(lk); } catch (e) { continue; }
      const id = lk.slice(8), d = docOf(raw);
      if (d ? !realLayers(d).length : !raw) continue;
      got.push(d ? cardFromDoc(id, raw) : unreadableCard(id, raw, Date.now()));
      have.add(id);
    }
    got.sort(newestFirst);
    const added = got.length, back = got.filter(c => !c.unreadable && !c.elementDraft && !c.templateDraft).map(c => c.name);
    let wrote = false;
    if (added) { try { localStorage.setItem(PROJ_INDEX, JSON.stringify(got.concat(idx))); wrote = true; } catch (e) {} }
    if (wrote && back.length) { _backHome = _backHome.concat(back); saySoon(); }
    if (wrote && FM.home && FM.home.isOpen && FM.home.isOpen() && FM.home.refresh) { try { FM.home.refresh(); } catch (e) {} }
    return added;
  }
  function oneAt(raw, i) {
    for (let j = i, deep = 0, str = false; j < raw.length; j++) {
      const c = raw[j];
      if (str) { if (c === '\\') j++; else if (c === '"') str = false; }
      else if (c === '"') str = true;
      else if (c === '{') deep++;
      else if (c === '}' && --deep === 0) { try { return { v: JSON.parse(raw.slice(i, j + 1)), end: j + 1 }; } catch (e) { return null; } }
    }
    return null;
  }
  function firstOnes(raw) {
    const list = []; if (raw[0] !== '[') return { list: list, end: 0 };
    for (let i = 1;;) {
      while (raw[i] === ',' || raw[i] <= ' ') i++;
      const e = raw[i] === '{' ? oneAt(raw, i) : null;
      if (!e) return { list: list, end: i };
      list.push(e.v); i = e.end;
    }
  }
  function laterOnes(raw, from, is) {
    const out = [], begins = /\{"/g; let m; begins.lastIndex = from;
    while ((m = begins.exec(raw))) { const e = oneAt(raw, m.index); if (e && is(e.v)) { out.push(e.v); begins.lastIndex = e.end; } }
    return out;
  }
  function cardIn(raw, id) {
    const i = raw.indexOf('{"id":' + JSON.stringify(id)), e = i < 0 ? null : oneAt(raw, i), c = e && e.v;
    return c && c.id === id && c.name && c.width ? c : null;
  }
  function madeAt(id) {
    const m = /^p_([0-9a-z]{8})[0-9a-z]{0,5}$/.exec(id), t = m ? parseInt(m[1], 36) : 0, now = Date.now();
    return t > 1577836800000 && t <= now ? t : now;
  }
  function newestFirst(a, b) { const at = c => +c.created || +c.modified || 0; return at(b) - at(a); }
  function cardFromDoc(id, raw) {
    let d = null; try { d = JSON.parse(raw); } catch (e) {}
    const at = madeAt(id);
    if (!(d && d.project)) return unreadableCard(id, raw, at);
    const P = d.project;
    const c = { id: id, name: cardName(P.name, 'Untitled'), created: at, modified: at, width: P.width || 1080, height: P.height || 1920, fps: P.fps || 30, duration: P.duration || 0, layers: realLayers(d).length, thumb: null };
    if (P.ofElement) { c.elementDraft = true; c.ofElement = P.ofElement; }
    if (P.ofTemplate) { c.templateDraft = true; c.ofTemplate = P.ofTemplate; }
    if (P.fromTemplate) c.fromTemplate = P.fromTemplate;
    return c;
  }
  let _listHeld = null;
  function projectsAgain() {
    try {
      const raw = localStorage.getItem(PROJ_INDEX), ids = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('fm.proj.') === 0) ids.push(k.slice(8)); }
      Object.keys(spareNotes() || {}).forEach(id => { if (ids.indexOf(id) < 0) ids.push(id); });
      const of = ids.join('\n') + '\n' + raw;
      if (!_listHeld || _listHeld.of !== of) {
        const cards = ids.map(id => cardIn(raw, id) || cardFromDoc(id, storedText(id) || '{"project":{}}'));
        cards.sort(newestFirst);
        _listHeld = { of: of, text: JSON.stringify(cards) };
      }
      const out = JSON.parse(_listHeld.text);
      if (saveList(PROJ_INDEX, out, true)) _listHeld = null;
      tellList(PROJ_INDEX, raw);
      return out;
    } catch (e) { return []; }
  }
  function curId() {
    let id = null;
    try { id = localStorage.getItem(CUR_KEY); } catch (e) {}
    return id;
  }
  let boundId = null;
  let _bound = false;
  function tabId() { return _bound ? boundId : curId(); }
  let _going = null;
  function curKey() { const id = tabId(); return id && id !== _going ? 'fm.proj.' + id : null; }
  function landOnHome() {
    try {
      if (!FM.home) return;
      if (FM.home.isOpen && FM.home.isOpen()) { if (FM.home.refresh) FM.home.refresh(); }
      else if (FM.home.open) FM.home.open();
    } catch (e) {}
  }
  let lastRev = 0, _stale = false, _staleWarned = false;
  let _docAt = 0;
  let lastDoc = null;
  function diskRaw() { const id = tabId(); return id ? storedText(id) : null; }
  function revOf(raw) {
    if (!raw) return 0;
    const m = /^\{"rev":(\d+)/.exec(raw);
    return m ? +m[1] : 0;
  }
  function diskRev() { return revOf(diskRaw()); }
  function workOf(raw) { const d = docOf(raw); return d && JSON.stringify([d.project, d.layers || []]); }
  function workHere() { return JSON.stringify([FM.scene.project, FM.scene.layers || []], FM.jsonReplacer); }
  function warnStale() {
    if (_staleWarned) return; _staleWarned = true;
    if (FM.toast) FM.toast('This tab is showing an older copy of the project: newer changes were saved elsewhere. Reload to catch up; nothing here has been saved over them.', 9000);
  }
  let _writeFail = null;
  function writeScene() {
    if (!curKey()) { _writeFail = null; return true; }
    if (_older === '') return true;
    if (_bound && markOf(boundId) !== _seat.mark) robbed(boundId);
    if (_stale) { _writeFail = 'stale'; return false; }
    const raw = diskRaw(), dr = revOf(raw);
    if (dr > _docAt) {
      const mine = workOf(lastDoc);
      if (mine === null || mine !== workOf(raw)) { _stale = true; warnStale(); _writeFail = 'stale'; return false; }
      _docAt = dr; lastRev = Math.max(lastRev, dr); lastDoc = raw;
    }
    const tail = tailNow(), head = '{"rev":' + dr;
    if (_older !== null) {
      if (workHere() === _older) { _writeFail = null; return true; }
      _older = null; _free = _spared = true;
      lastRev = Math.max(lastRev, (spareNotes() || {})[tabId()] || 0);
    }
    if (raw && dr === lastRev && raw.length === head.length + tail.length && raw.startsWith(head) && raw.endsWith(tail)) {
      lastDoc = raw; _writeFail = null; return true;
    }
    const rev = (_spared ? Math.max(dr, lastRev) : dr) + 1, knew = lastRev;
    const str = '{"rev":' + rev + tail;
    try { localStorage.setItem(curKey(), str); }
    catch (e) { return refused(e, rev, str, raw); }
    if (diskRev() !== rev) return refused({ name: 'QuotaExceededError' }, rev, str, raw);
    lastRev = _docAt = rev; lastDoc = str; _writeFail = null;
    if (_spared) spareLanded(knew);
    return true;
  }
  function tailNow() { const body = JSON.stringify(sceneDoc(), FM.jsonReplacer); return body === '{}' ? '}' : ',' + body.slice(1); }
  function unsavedOnScreen() { return _writeFail === 'refused' && !!curKey() && differs(diskRaw()) && !hasIt(); }
  function differs(raw) { try { return workOf(raw) !== workHere(); } catch (e) { return true; } }
  function adoptRev(r, raw) {
    lastRev = _docAt = (typeof r === 'number' && isFinite(r)) ? r : 0; lastDoc = typeof raw === 'string' ? raw : null; _stale = false; _staleWarned = false;
    _writeFail = _kept = _older = _lost = null; _spared = _free = false; _told = ''; _spareFails = 0; clearTimeout(_spareTimer); saveAlarm();
  }
  FM._sceneRevState = function () { return { lastRev, stale: _stale, disk: diskRev() }; };
  function sceneDoc() {
    return { project: FM.scene.project, layers: FM.scene.layers, selectedId: FM.scene.selectedId, selectedIds: FM.scene.selectedIds };
  }
  let _quotaWarned = false;
  let _quotaHits = 0;
  let _dupWhy = null;
  function warnQuota(e) {
    const quota = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
    if (quota) _quotaHits++;
    if (_writeFail === 'refused') return;
    if (quota && !_quotaWarned) { _quotaWarned = true; if (FM.toast) FM.toast('Storage full: autosave paused. Use ' + (FM.cogMark ? FM.cogMark() : 'Settings') + ' → App settings → Save a project file to keep your work.', 5000); }
  }
  const SPARE_DB = 'freemotion-spare', SPARE_STORE = 'docs', SPARE_KEY = 'fm.spare', SPARE_PAD = 2560, SEAT = 'fm.edit.';
  const ME = newId('w'), waitMs = ms => new Promise(r => setTimeout(r, ms));
  let SPARE_WAIT = 5000, _spareRefuse = false;
  const _jobs = new Map();
  let _spareRun = null;
  const _spent = new Map();
  let _kept = null;
  let _spared = false;
  let _older = null;
  let _free = false;
  let _told = '', _spareFails = 0, _spareTimer = null;
  let _lost = null;
  let _seat = null;
  let _wanted = null, _noSeat = null;
  function cardOf(id) { return FM.projects.list().find(p => p && p.id === id) || null; }
  function saidName(id) { return '“' + String((cardOf(id) || {}).name || 'Untitled').slice(0, 80) + '”'; }

  function spareNotes() { try { const v = JSON.parse(localStorage.getItem(SPARE_KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } }
  function spareNotesPut(v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(SPARE_KEY, s.padEnd(SPARE_PAD)); return true; } catch (e) {}
    try { localStorage.setItem(SPARE_KEY, s); return true; }
    catch (e) { const had = !!spareNotes(); try { localStorage.removeItem(SPARE_KEY); } catch (e2) {} if (had) spareUnnoted(); return false; }
  }
  function spareUnnoted() {
    _jobs.forEach(j => { if (j.text && !j.unnoted) j.unnoted = ME; });
    if (_kept && !_kept.unnoted) _kept.unnoted = ME;
    spareTx('readwrite', st => {
      const c = st.openCursor();
      c.onsuccess = () => { const cur = c.result; if (!cur) return; const r = cur.value; if (r && !r.unnoted) { r.unnoted = ME; cur.update(r); } cur.continue(); };
    }).catch(() => {});
  }
  function spareDoubt() {
    const id = tabId();
    if (!id || !_kept || _kept.unnoted === ME || _stale || spareNotes()) return;
    _kept.unnoted = ME;
    spareTx('readwrite', st => { const g = st.get(id); g.onsuccess = () => { const r = g.result; if (r && !r.unnoted) { r.unnoted = ME; st.put(r, id); } }; }).catch(() => {});
  }
  function spareNote(id, rev) { const n = spareNotes(); if (!n) return false; if ((n[id] || 0) === rev) return true; if (rev) n[id] = rev; else delete n[id]; return spareNotesPut(n); }
  function spareTx(mode, run) {
    return new Promise((res, rej) => {
      const r = indexedDB.open(SPARE_DB, 1);
      let out, db = null, tx = null, over = false, t = 0;
      const end = (how, v) => { if (over) return; over = true; clearTimeout(t); if (db) db.close(); how(v); };
      const no = e => end(rej, e || new Error('the spare store did not answer'));
      t = setTimeout(() => { try { tx.abort(); } catch (e) { if (tx) { t = setTimeout(no, SPARE_WAIT); return; } } no(); }, SPARE_WAIT);
      r.onupgradeneeded = () => { r.result.createObjectStore(SPARE_STORE); };
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        db = r.result; if (over) { db.close(); return; }
        try {
          tx = db.transaction(SPARE_STORE, mode); tx.oncomplete = () => end(res, out); tx.onerror = tx.onabort = () => no(tx.error);
          run(tx.objectStore(SPARE_STORE), v => { out = v; });
        } catch (e) { no(e); }
      };
    });
  }
  function spareGet(id) { return spareTx('readonly', (st, say) => { const g = st.get(id); g.onsuccess = () => say(g.result || null); }); }
  async function spareSettled() { while (_spareRun) await _spareRun; }
  async function newest(id) {
    const n = spareNotes(), now = rec => { const raw = storedText(id); return { text: rec ? rec.text : raw, at: revOf(raw), rec: rec || null }; };
    if (n && !n[id]) return now();
    for (let again = !navigator.locks; ; again = false) {
      await spareSettled();
      const rec = await spareGet(id), raw = storedText(id), lost = ((spareNotes() || {})[id] || 0) > (rec ? rec.rev : 0);
      if (lost && again) { await waitMs(SPARE_WAIT * 1.2); continue; }
      if (rec && docOf(raw) && rec.base !== revOf(raw)) return Object.assign(now(), { parted: rec, lost: lost });
      if (rec && !docOf(rec.text)) throw new Error('the spare copy is damaged');
      return Object.assign(now(rec), { lost: lost, maybe: !lost && !!rec && !!rec.unnoted && rec.unnoted !== ME });
    }
  }
  async function docNow(id) {
    if (id === tabId() && !FM.storage.flushSync() && _writeFail === 'refused') return JSON.parse('{"rev":' + lastRev + tailNow());
    try { return docOf((await newest(id)).text); } catch (e) { return null; }
  }
  function refused(e, rev, text, raw) {
    const id = tabId(), base = revOf(raw);
    if (raw && !_spared && workOf(raw) === workOf(text)) { _writeFail = null; return true; }
    _writeFail = 'refused'; warnQuota(e);
    if (_kept && _kept.rev === lastRev && _kept.base === base && madeIn(_kept.text) === madeIn(text)) { lookAgain(); return false; }
    const q = _jobs.get(id); if (q && q.text && q.base === base && madeIn(q.text) === madeIn(text)) return false;
    const n = spareNotes(), free = _free ? 2 : n && !n[id] ? 1 : 0;
    lastRev = rev; _spared = true; const noted = spareNote(id, rev);
    spareJob(id, { rev: rev, base: base, by: ME, text: text, free: free, unnoted: noted ? null : ME });
    return false;
  }
  function madeIn(text) { const a = text.indexOf(','), b = text.lastIndexOf(',"selectedId":'); return text.slice(a, b > a ? b : undefined); }
  function lookAgain() { if (_kept && !_stale && !_jobs.has(tabId())) spareJob(tabId(), Object.assign({}, _kept)); }
  function spareJob(id, j) {
    j.knew = j.knew || _kept || _spent.get(id); j.mark = _seat && _seat.mark;
    if (!j.text && !j.free && j.knew) _spent.set(id, j.knew);
    _jobs.set(id, j); if (!_spareRun) _spareRun = spareWork();
  }
  async function spareWork() {
    while (_jobs.size) {
      const [id, j] = _jobs.entries().next().value;
      let r = { how: 'no' };
      try { r = await (j.text && _spareRefuse ? r : spareTx('readwrite', (st, say) => { const g = st.get(id); g.onsuccess = () => say(spareDo(st, id, g.result, j)); })); } catch (e) {}
      if (_jobs.get(id) === j) _jobs.delete(id);
      if (!r || r.how === 'kept' || r.how === 'theirs') { _spent.delete(id); if (!j.text && id === tabId()) _free = false; } else if (!j.text) spareAgain(id, j);
      try { if (j.text) spareSaid(id, j, r); else if (r && r.how === 'theirs') spareNote(id, r.rev); } catch (e) {}
    }
    _spareRun = null;
  }
  function spareAgain(id, j) {
    const n = j.tries || 0, seat = _seat;
    setTimeout(() => {
      if (_jobs.has(id) || (id === tabId() && _spared)) return;
      const any = j.free === 2 && (id === tabId() ? seat === _seat : !!j.gone && !storedText(id) && !cardOf(id));
      if (any || _spent.has(id)) spareJob(id, { free: any ? 2 : 0, gone: j.gone, knew: _spent.get(id), again: !any, tries: n + 1 });
    }, Math.min(60000, 500 * Math.pow(2, n)));
  }
  function spareDo(st, id, rec, j) {
    if (j.again && !(rec && j.knew && rec.by === j.knew.by && rec.rev === j.knew.rev)) return null;
    const mine = !rec || rec.by === ME || j.free === 2 || (j.free === 1 && rec.base !== j.base) || (!!j.knew && rec.by === j.knew.by && rec.rev === j.knew.rev);
    if (j.text && (markOf(id) !== j.mark || revOf(storedText(id)) !== j.base)) return { how: 'old' };
    if (!mine) return { how: 'theirs', rev: rec.rev };
    if (!j.text) { st.delete(id); return null; }
    if (!rec || rec.text !== j.text || rec.rev !== j.rev || rec.by !== j.by) { rec = { rev: j.rev, base: j.base, by: ME, at: Date.now(), text: j.text }; if (j.unnoted) rec.unnoted = j.unnoted; st.put(rec, id); }
    return { how: 'kept', rec: rec };
  }
  function spareSaid(id, j, r) {
    if (id !== tabId() || _stale || !_spared) return;
    if (r.how === 'kept') {
      _kept = r.rec; _spareFails = 0;
      if (_writeFail === 'refused') spareTell('kept', 'Storage for projects is full. This one is still being kept, in a spare copy. Delete a project you no longer need to make room.', 7000);
    } else if (r.how === 'theirs') { spareNote(id, r.rev); _stale = true; _writeFail = 'stale'; warnStale(); }
    else if (r.how === 'old') FM.storage.flushSync();
    else {
      if (_kept && _kept.rev === j.rev) { _spent.set(id, _kept); _kept = null; _writeFail = 'refused'; }
      if (++_spareFails > 1 && id !== _taking) spareTell('none', 'Storage full: autosave paused. Use ' + (FM.cogMark ? FM.cogMark() : 'the cog') + ' → App settings → Save a project file to keep your work.', 5000);
      clearTimeout(_spareTimer);
      _spareTimer = setTimeout(() => { if (_writeFail === 'refused') FM.storage.flushSync(); }, Math.min(60000, 500 * Math.pow(2, _spareFails)));
    }
    saveAlarm();
  }
  let _taking = null;
  function spareTell(what, msg, ms) { if (_told !== what && FM.toast) FM.toast(msg, ms); _told = what; }
  function saveAlarm() { if (FM.saveAlarm) FM.saveAlarm(_writeFail === 'refused' && _spareFails > 1); }
  function spareLanded(knew) {
    const id = tabId(), free = _free;
    if (free || ((spareNotes() || {})[id] || 0) <= knew) spareNote(id, 0);
    spareJob(id, { free: free ? 2 : 0 });
    _spared = false; _kept = null; _spareFails = 0; _told = ''; clearTimeout(_spareTimer); saveAlarm();
  }
  async function spareForget(id) {
    const n = spareNotes();
    _jobs.delete(id); if (id === tabId()) { _spared = false; _kept = null; }
    if (n && !n[id] && !_spareRun) return;
    await spareSettled(); spareNote(id, 0); spareJob(id, { free: 2, gone: true }); await spareSettled();
  }
  function hasIt() { return !!_kept && !differs(_kept.text); }
  async function onlyHere(how) {
    if (_writeFail !== 'refused') return false;
    await (how && how.noWait ? Promise.race([spareSettled(), waitMs(800)]) : spareSettled());
    return unsavedOnScreen();
  }
  function sayLost() {
    const l = _lost;
    if (!l || l.id !== tabId() || !FM.ask || (FM.home && FM.home.isOpen && FM.home.isOpen())) return;
    _lost = null;
    return FM.ask(l.maybe ? { title: 'The last change may not have been kept', single: true, ok: 'OK', message: 'Storage for projects was so full when you last worked on ' + saidName(l.id) +
      ' that the app could not keep track of its changes. If it closed just after one, that change may be missing: everything before it is here. Delete a project you no longer need to make room.',
    } : { title: 'The last change was not kept', single: true, ok: 'OK', message: 'Storage for projects was full when you last worked on ' + saidName(l.id) + ', and ' +
      (l.some ? 'the last change before the app closed was not kept. Everything before it is here.' : 'what you changed then was not kept. The version before it is here.') + ' Delete a project you no longer need to make room.',
    }).then(v => {
      if (l.id !== tabId()) return;
      if (!v && FM.ask.isOpen && FM.ask.isOpen()) { _lost = l; return; }
      if (l.maybe) return spareTold(l.id, l.maybe);
      spareNote(l.id, _kept || _writeFail === 'refused' ? lastRev : 0);
    });
  }
  function spareTold(id, rev) {
    if (_kept && _kept.rev === rev) delete _kept.unnoted;
    return spareTx('readwrite', st => { const g = st.get(id); g.onsuccess = () => { const r = g.result; if (r && r.rev === rev && r.unnoted) { delete r.unnoted; st.put(r, id); } }; }).catch(() => {});
  }
  function spareLeft(id, rev, lost) {
    if (!id || (lost && lost.id === id)) return null;
    return spareTx('readwrite', st => { const g = st.get(id); g.onsuccess = () => { const r = g.result; if (r && r.unnoted === ME && r.rev === rev) { delete r.unnoted; st.put(r, id); } }; }).catch(() => {});
  }
  async function letGo(id) {
    const free = await takeSeat(id, 0); if (!free) return;
    try {
      await spareSettled(); const was = (spareNotes() || {})[id], rec = await spareGet(id);
      if (was && (spareNotes() || {})[id] === was) spareNote(id, rec ? rec.rev : 0);
    } catch (e) {}
    free();
  }
  async function keepBoth(id, rec) {
    const d = docOf(rec.text);
    if (d && workOf(rec.text) !== workOf(storedText(id))) {
      const name = String((cardOf(id) || {}).name || 'Untitled').slice(0, 80) + ' (kept copy)', made = await FM.projects.duplicateFrom(d, { name: name, srcIds: [id] });
      if (made && FM.home && FM.home.refresh) FM.home.refresh();
      if (FM.ask) await FM.ask(Object.assign(made
        ? { title: 'Two versions of ' + saidName(id), message: 'It was changed in two places, so both are kept. The other one is on Home as “' + name + '”.' }
        : { title: 'No room to open ' + saidName(id), message: 'It was changed in two places, and there is no room to show both. Nothing is lost: delete a project you no longer need, then open it again.' }, { ok: 'OK', single: true }));
      if (!made) return false;
    }
    spareNote(id, 0); spareJob(id, { knew: rec }); await spareSettled();
    return true;
  }
  async function elsewhere() {
    const L = navigator.locks, own = 'fm.here.' + ME;
    try {
      return await L.request(own, async () => {
        const held = (await L.query()).held, here = held.find(l => l.name === own).clientId;
        return new Set(held.filter(l => l.name.startsWith(SEAT) && l.clientId !== here).map(l => l.name.slice(SEAT.length)));
      });
    } catch (e) { return null; }
  }
  async function spareDocs(but, tidy, quick) {
    const n = spareNotes(), out = { docs: [], own: null, all: true }, recs = new Map();
    if (!tidy && n && !Object.keys(n).length) return out;
    const others = await elsewhere(), open = id => id !== but && id !== tabId() && (!others || others.has(id));
    const read = () => spareTx('readonly', st => { const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { recs.set(cur.key, cur.value); cur.continue(); } }; });
    const revs = () => JSON.stringify(Array.from(recs).filter(r => open(r[0])).map(r => [r[0], r[1].rev]));
    const held = m => JSON.stringify(Object.keys(m || {}).filter(open).sort().map(id => [id, m[id]]));
    await spareSettled();
    try {
      await read();
      if ((!others || others.size) && (!n || Object.keys(n).some(id => open(id) && !((recs.get(id) || {}).rev >= n[id])))) {
        if (quick) out.all = false;
        else { const was = revs() + held(n); await waitMs(SPARE_WAIT * 1.2); recs.clear(); await read(); out.all = revs() + held(n && spareNotes()) === was; }
      }
    } catch (e) { out.all = false; return out; }
    if (tidy) await spareTidy(recs);
    recs.forEach((rec, id) => { const d = docOf(rec.text); if (id === but) out.own = d; else if (d) out.docs.push({ id: id, doc: d }); else out.all = false; });
    return out;
  }
  async function spareTidy(recs) {
    const n = spareNotes(), now = {}, spent = [], there = id => !!storedText(id) || !!cardOf(id), idx = [];
    if (!n) recs.forEach((rec, id) => {
      const d = docOf(rec.text), P = d && d.project;
      if (d && !there(id)) idx.push({ id: id, name: P.name || 'Untitled', created: rec.at, modified: rec.at, width: P.width, height: P.height, duration: P.duration, layers: realLayers(d).length, thumb: null });
    });
    if (idx.length && FM.projects.saveIndex(FM.projects.list().concat(idx)) && FM.home && FM.home.refresh) FM.home.refresh();
    recs.forEach((rec, id) => {
      if (there(id) && (!n || n[id] || rec.base === revOf(storedText(id)))) now[id] = Math.max(rec.rev, (n && n[id]) || 0);
      else if (n) spent.push(id);
    });
    Object.keys(n || {}).forEach(id => { if (!now[id] && there(id)) now[id] = n[id]; });
    _jobs.forEach((j, id) => { if (j.text) now[id] = Math.max(now[id] || 0, j.rev); });
    if ((!n || JSON.stringify(n) !== JSON.stringify(now)) && spareNotesPut(now)) _jobs.forEach(j => { j.unnoted = null; });
    if (spent.length) try { await spareTx('readwrite', st => { const m = spareNotes(); if (m) spent.forEach(id => { if (!m[id]) st.delete(id); }); }); } catch (e) {}
  }
  const _seats = new Map();
  let _seatLine = null;
  const _gaveUp = new Set();
  function markOf(id) { try { return localStorage.getItem(SEAT + id); } catch (e) { return null; } }
  function takeSeat(id, ms, force) {
    const L = navigator.locks, had = _seats.get(id), h = { n: 0, free: null, got: null, mark: markOf(id), lost: false };
    const use = s => {
      let out = false; s.n++;
      const back = () => { if (out) return; out = true; if (--s.n) return; if (_seats.get(id) === s) _seats.delete(id); if (s.free) s.free(); };
      back.mark = s.mark; back.lost = () => s.lost; return back;
    };
    if (had) return had.got.then(ok => (!ok ? null : _seats.get(id) === had ? use(had) : takeSeat(id, ms, force)));
    if (!L || !L.request) return Promise.resolve(use(h));
    if (!_seatLine && typeof BroadcastChannel === 'function') { _seatLine = new BroadcastChannel('fm.edit'); _seatLine.addEventListener('message', e => seatAsked(e.data || {})); }
    _seats.set(id, h);
    h.got = new Promise(res => {
      let quiet = 0; const silent = setInterval(() => { if (++quiet === 50) { clearInterval(silent); res(true); } }, 100);
      const gone = () => { if (_seats.get(id) !== h) return; _seats.delete(id); res(false); if (h.n) { h.lost = true; robbed(id); } };
      const ask = left => L.request(SEAT + id, force ? { steal: true } : { ifAvailable: true }, lock => {
        clearInterval(silent);
        if (_seats.get(id) !== h) return;
        if (!lock) { if (left > 0) setTimeout(ask, 50, left - 50); else gone(); return; }
        if (!force) h.mark = markOf(id);
        res(true); return new Promise(free => { h.free = free; });
      }).catch(() => { if (h.free) gone(); else res(true); });
      ask(ms);
    });
    return h.got.then(ok => (ok ? use(h) : null));
  }
  async function whileFree(id, what, run) {
    const free = await takeSeat(id, 300);
    if (!free) { if (FM.toast) FM.toast(saidName(id) + ' is open in another window, so it was not ' + what + '. Close it there first.', 5000); return false; }
    try { return await run(); } finally { free(); }
  }
  const _line = new Map();
  function inLine(id, run) { const p = Promise.resolve(_line.get(id)).then(run, run); _line.set(id, p); return p; }
  async function claim(id, o) {
    const from = tabId(), free = await seatFor(id, o);
    let got = null; if (free && tabId() === from) try { got = await textFor(id, o); } catch (e) {}
    if (got && tabId() === from) return { free: free, got: got };
    if (o.landing) _noSeat = id;
    if (free) free();
    return null;
  }
  async function seatFor(id, o) {
    const free = await takeSeat(id, 300);
    if (free || o.landing || !FM.ask) return free;
    if (o.asking) o.asking();
    if (!o.use && !(await closedCard(saidName(id) + ' is open in another FreeMotion window or tab. Use it here saves it there first, then opens it here.'))) return null;
    const got = await askForSeat(id);
    if (typeof got === 'function') return got;
    await FM.ask({ title: 'Still open in the other window', message: got, ok: 'Home', single: true, plain: true });
    return null;
  }
  function closedCard(message) { return FM.ask({ title: 'Open in another window', message: message, ok: 'Use it here', cancel: 'Home' }).then(v => !!v); }
  async function askForSeat(id) {
    let heard = null;
    const hear = e => { const m = e.data || {}; if (m.to === ME && m.id === id) heard = m.why || heard || ''; };
    const left = () => { if (_seatLine) _seatLine.postMessage({ gaveUp: id, from: ME }); };
    window.addEventListener('pagehide', left);
    if (_seatLine) { _seatLine.addEventListener('message', hear); _seatLine.postMessage({ ask: id, from: ME }); }
    try {
      for (let i = 0; i < 80; i++) {
        const free = await takeSeat(id, 100);
        if (free || heard) return free || heard;
        if (heard === null && i >= 9) { try { localStorage.setItem(SEAT + id, newId('s')); } catch (e) {} return (await takeSeat(id, 0, true)) || 'Try again in a moment.'; }
      }
      if (_seatLine) _seatLine.postMessage({ gaveUp: id, from: ME });
      return 'It is still being saved there. Try again in a moment.';
    } finally { window.removeEventListener('pagehide', left); if (_seatLine) _seatLine.removeEventListener('message', hear); }
  }
  async function seatAsked(m) {
    if (m.gaveUp) { if ((_seats.get(m.gaveUp) || {}).free) _gaveUp.add(m.from + ' ' + m.gaveUp); return; }
    const id = m.ask, say = why => _seatLine.postMessage({ to: m.from, id: id, why: why }), who = m.from + ' ' + id;
    if (!id || !(_seats.get(id) || {}).free) return;
    _gaveUp.delete(who);
    say('');
    let why = '';
    for (let i = 0; i < 3 && id === tabId(); i++) {
      FM.storage.flushSync(); await FM.storage.save(); await spareSettled();
      if (id !== tabId()) return;
      if (_gaveUp.delete(who)) return;
      const idle = FM._swReloadWhenIdle, busy = FM.collab && FM.collab.active ? 'a live session is on' : idle && idle.busy ? idle.busy() : '';
      if (!busy && !onScreenOnly() && !unlandedFiles().length) { await standDown(id, false); return; }
      why = busy ? 'That window is busy: ' + busy + '. It stays open there until that is done.'
        : 'What was changed there last is not saved anywhere yet, so it stays open there. In that window, delete a project you no longer need, or save a project file.';
    }
    if (why) say(why);
  }
  function onScreenOnly() { return differs(_docAt === lastRev || !_kept ? lastDoc : _kept.text); }
  function robbed(id) { if (id !== tabId()) return; _stale = true; _writeFail = 'stale'; setTimeout(() => standDown(id, true), 0); }
  async function standDown(id, taken) {
    if (id !== tabId() || (taken && !_stale)) return;
    const name = saidName(id), only = taken && onScreenOnly(), home = !!(FM.home && FM.home.isOpen && FM.home.isOpen());
    if (!taken) FM.projects.touchCurrent(true);
    boundId = null; clearTimeout(saveTimer); clearTimeout(_spareTimer); _writeFail = null; saveAlarm();
    if (!taken && _spared) { await spareSettled(); await spareLeft(id, lastRev, _lost); }
    if (only && FM.ask && (await FM.ask({ title: name + ' is open in another window now', message: 'Your last changes here are only on this screen. Saving them now would write over what was done there, so keep them as a file.', ok: 'Save a project file', cancel: 'Leave them' }))) {
      try { await FM.storage.exportProjectFile(null); } catch (e) {}
    }
    if (tabId()) return;
    if (FM.hideExport) FM.hideExport();
    await FM.projects.open(null, { confirmed: true, stood: true });
    landOnHome();
    if (home || !FM.ask || !(await closedCard(name + ' is open in another FreeMotion window now.' + (only ? '' : ' Everything you did here is saved.'))) || tabId()) return;
    if ((await FM.projects.open(id, { use: true })) && FM.home) FM.home.close({ push: true });
  }

  function openDB() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  function idbGet(db, key) { return new Promise((res) => { try { const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); } catch (e) { res(null); } }); }
  const LIB_PREFIX = 'lib:';
  function isLibKey(k) { return typeof k === 'string' && k.indexOf(LIB_PREFIX) === 0; }
  function isRef(v) { return !!v && typeof v === 'object' && !v.file && isLibKey(v.ref); }
  async function idbGetMedia(db, key, get) {
    get = get || idbGet;
    const v = await get(db, key);
    if (!isRef(v)) return v;
    const t = await get(db, v.ref);
    if (!t || !t.file) return null;
    return { file: t.file, kind: v.kind || t.kind, rev: v.rev || 0, ref: v.ref };
  }
  function idbGetChecked(db, key) {
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readonly');
      const rq = tx.objectStore(STORE).get(key);
      rq.onsuccess = () => res(rq.result === undefined ? null : rq.result);
      rq.onerror = () => rej(rq.error || new Error('the media read failed'));
      tx.onabort = () => rej(tx.error || new Error('the media read was aborted'));
    });
  }
  async function readChecked(key) {
    const db = await openDB();
    try { return await idbGetMedia(db, key, idbGetChecked); } finally { try { db.close(); } catch (e) {} }
  }
  function heldByAnother(key) {
    if (typeof key !== 'string' || !key) return false;
    try {
      const all = (FM.media && FM.media.all && FM.media.all()) || {};
      for (const id in all) {
        if (id === key) continue;
        const r = all[id];
        if (r && (r.fileKey === key || r.ref === key)) return true;
      }
      const clip = Array.isArray(FM.clipboard) ? FM.clipboard : [];
      for (let i = 0; i < clip.length; i++) { const e = clip[i]; if (e && (e.fileKey === key || e.ref === key || e.stored === key || (e.stored && prevKey(e.stored, e.snapshot && e.snapshot.mediaRev) === key))) return true; }
    } catch (e) { return true; }
    return false;
  }
  function sameFile(a, b) {
    return !!a && !!b && a.size === b.size && (a.type || '') === (b.type || '') && (a.name || '') === (b.name || '') && (a.lastModified || 0) === (b.lastModified || 0);
  }
  const _puts = new Set();
  function putBegin(val) {
    const f = val && val.file, n = (f && typeof f.size === 'number' && isFinite(f.size) && f.size > 0) ? f.size : 0;
    if (!n) return null;
    const q = { bytes: n, at: nowMs() };
    _puts.add(q);
    return q;
  }
  function putEnd(q) { if (q) _puts.delete(q); savesMoved(); }
  function idbPutSharedOnce(db, lk, val) {
    if (!isLibKey(lk) || !val || !val.file) return Promise.resolve(false);
    const qs = putBegin(val);
    return new Promise((res) => {
      let out = false;
      try {
        const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        const g = st.get(lk);
        g.onsuccess = () => {
          const have = g.result;
          if (have && have.file) { out = 'exists'; return; }
          st.put({ file: val.file, kind: val.kind }, lk);
          out = 'written';
        };
        tx.oncomplete = () => { if (out === 'written') storeWrote(); res(out); };
        tx.onerror = () => { warnStore(tx.error, lk); res(false); };
        tx.onabort = () => { warnStore(tx.error, lk); res(false); };
      } catch (e) { warnStore(e, lk); res(false); }
    }).then(out => { putEnd(qs); return out; });
  }
  function idbPutPointer(db, id, ptr) {
    if (!id || isLibKey(id) || !isRef(ptr)) return Promise.resolve(false);
    _verified.delete(id);
    return new Promise((res) => {
      let out = false;
      try {
        const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        const g = st.get(ptr.ref);
        g.onsuccess = () => {
          const t = g.result;
          if (!t || !t.file) return;
          st.put({ ref: ptr.ref, kind: ptr.kind, rev: ptr.rev || 0 }, id);
          out = true;
        };
        tx.oncomplete = () => { if (out) storeWrote(); res(out); };
        tx.onerror = () => { warnStore(tx.error, id); res(false); };
        tx.onabort = () => { warnStore(tx.error, id); res(false); };
      } catch (e) { warnStore(e, id); res(false); }
    });
  }
  function idbPut(db, key, val, quiet) {
    if (isLibKey(key) || isRef(val)) return Promise.resolve(false);
    _verified.delete(key);
    const warn = e => { if (!quiet) warnStore(e, key); };
    const q = putBegin(val);
    return new Promise((res) => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = () => { if (!quietKey(key)) storeWrote(); res(true); }; tx.onerror = () => { warn(tx.error); res(false); }; tx.onabort = () => { warn(tx.error); res(false); }; } catch (e) { warn(e); res(false); } }).then(ok => { putEnd(q); return ok; }); }
  const _storeWarned = new Set();
  function quietKey(key) { return typeof key === 'string' && (key.indexOf('thumb:') === 0 || key.indexOf('libthumb2:') === 0 || key.indexOf('xr:') === 0); }
  function storeWrote() { _storeWarned.clear(); }
  function warnStore(e, key) {
    const quota = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
    if (quota) _quotaHits++;
    if (quietKey(key)) return;
    const what = key == null ? '' : String(key);
    if (_storeWarned.has(what) || !FM.toast) return;
    _storeWarned.add(what);
    const mb = n => (n / 1048576).toFixed(0) + ' MB';
    const say = extra => FM.toast((quota ? 'Not enough storage to save that media.' : 'Could not save that media.') + (extra || '') +
      (quota && FM.storagePersisted === false ? ' This browser has not protected FreeMotion’s storage.' : ''), 6000);
    if (quota && navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(q => say(q && q.quota ? ' Used ' + mb(q.usage || 0) + ' of ' + mb(q.quota) + '.' : '')).catch(() => say(''));
    } else say('');
  }
  FM.storagePersisted = null;
  try {
    if (navigator.storage && navigator.storage.persist && navigator.storage.persisted) {
      navigator.storage.persisted().then(p => p ? true : navigator.storage.persist()).then(p => { FM.storagePersisted = !!p; }).catch(() => {});
    }
  } catch (e) {}
  function idbDel(db, key) {
    if (isLibKey(key)) return Promise.resolve();
    if (heldByAnother(key)) return Promise.resolve();
    _stored.delete(key);
    _verified.delete(key);
    return new Promise((res) => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => res(); tx.onerror = () => res(); tx.onabort = () => res(); } catch (e) { res(); } }); }
  function idbKeys(db) { return new Promise((res) => { try { const rq = db.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys(); rq.onsuccess = () => res(rq.result || []); rq.onerror = () => res([]); } catch (e) { res([]); } }); }
  function idbKeysChecked(db) { return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readonly'), rq = tx.objectStore(STORE).getAllKeys(); rq.onsuccess = () => res(rq.result || []); rq.onerror = tx.onabort = () => rej(rq.error || tx.error || new Error('keys')); }); }
  function ckptLayerIds(v) {
    const out = [];
    const take = (d) => { if (d && Array.isArray(d.layers)) { d.layers.forEach(l => { if (l && typeof l.id === 'string') out.push(l.id); }); return true; } return false; };
    if (v && typeof v === 'object' && take(v)) return out;
    if (typeof v !== 'string') return out;
    try { if (take(JSON.parse(v))) return out; } catch (e) {}
    const re = /"id"\s*:\s*"([^"]{1,64})"/g;
    let m;
    while ((m = re.exec(v))) out.push(m[1]);
    return out;
  }
  FM.storage_ckptLayerIds = ckptLayerIds;
  function repairAndAnnounce(layers, whenLoading) {
    const fixed = FM.repairParentCycles ? FM.repairParentCycles(layers) : null;
    if (!fixed) return null;
    const msg = fixed.length === 1
      ? 'Repaired this project: “' + fixed[0] + '” was parented in a loop'
      : 'Repaired this project: ' + fixed.length + ' layers were parented in a loop';
    sayOnceSeen(msg, 7000, whenLoading);
    try { console.warn('FreeMotion: broke a circular parent link on ' + fixed.join(', ') + '. This project could not have opened otherwise.'); } catch (e) {}
    return fixed;
  }
  function sayOnceSeen(msg, ms, whenLoading) { whenSeen(() => { if (FM.toast) FM.toast(msg, ms); }, whenLoading); }
  function whenSeen(say, whenLoading) {
    let done = false;
    const go = () => { if (done) return; done = true; say(); };
    const sp = whenLoading ? document.getElementById('splash') : null;
    if (sp && !sp.classList.contains('hidden') && !sp.classList.contains('splash-out')) {
      document.addEventListener('fm:splash-dismiss', () => setTimeout(go, 600), { once: true });
      setTimeout(go, 6000);
    } else {
      setTimeout(go, 400);
    }
  }
  let _hydrating = null, _hydratingFor = null;
  function hydrateSceneMedia(opts) {
    const forLayers = FM.scene.layers;
    if (_hydrating && _hydratingFor === forLayers) return _hydrating;
    const start = _hydrating ? _hydrating.catch(function () {}) : Promise.resolve();
    _hydratingFor = forLayers;
    _hydrating = start.then(function () { return _hydrateSceneMedia(opts); })
      .then(function (n) { if (_hydratingFor === forLayers) { _hydrating = null; _hydratingFor = null; } return n; },
            function (e) { if (_hydratingFor === forLayers) { _hydrating = null; _hydratingFor = null; } throw e; });
    return _hydrating;
  }
  async function _hydrateSceneMedia(opts) {
    const onlyMissing = !!(opts && opts.onlyMissing);
    let n = 0;
    const found = [], lacking = [];
    const forProject = tabId();
    try {
      const db = await openDB();
      for (const layer of FM.scene.layers) {
        if (!layer || layer.type === 'text') continue;
        if (onlyMissing && FM.media.get(layer.id)) continue;
        try {
          const rec = await idbGetMedia(db, layer.id);
          if (rec && rec.file) { found.push(layer.id); _stored.set(layer.id, rec.rev || 0); _verified.set(layer.id, rec.rev || 0); }
          else lacking.push(layer);
          if (rec && rec.file) {
            const loaded = rec.kind === 'video' ? await FM.loadVideoFile(rec.file) : await FM.loadImageFile(rec.file);
            if (rec.ref) loaded.ref = rec.ref;
            loaded.fileKey = rec.ref || layer.id;
            loaded.rev = rec.rev || 0;
            FM.media.set(layer.id, loaded);
            if (loaded.kind === 'video') loaded.el.addEventListener('seeked', () => { if (!FM.playing && FM.requestRender) FM.requestRender(); });
            if (FM.wireVideoRepaint) FM.wireVideoRepaint(loaded);
            n++;
          }
        } catch (le) { }
        _released.delete(layer.id);
      }
      db.close();
    } catch (e) { }
    if (tabId() === forProject) { try { reportPending(found, lacking); } catch (e) {} }
    return n;
  }
  function warmReverseCaches() {
    if (FM.makeFrames) FM.makeFrames(true);
  }

  function releaseBlocked() {
    if (FM._exporting) return 'an export is running';
    if (FM._mediaBusy) return 'a media write is in flight';
    if (!(FM.home && FM.home.isOpen && FM.home.isOpen())) return 'the project is not actually left';
    return '';
  }
  const _released = new Set();
  function sceneMediaReleased() {
    if (!_released.size) return false;
    const layers = (FM.scene && FM.scene.layers) || [];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (l && _released.has(l.id) && !FM.media.get(l.id)) return true;
    }
    return false;
  }

  async function releaseSceneMedia() {
    if (releaseBlocked()) return 0;
    let ids = [];
    const layers = FM.scene.layers;
    try {
      const db = await openDB();
      try {
        const keys = new Set(await idbKeys(db));
        for (const layer of layers) {
          if (!layer || layer.type === 'text') continue;
          const id = layer.id;
          if (!FM.media.get(id)) continue;
          if (FM.media.isPinned && FM.media.isPinned(id)) continue;
          if (!keys.has(id)) continue;
          const m = FM.media.get(id);
          if (m && m.ref && !keys.has(m.ref)) continue;
          const want = (m && m.rev != null ? m.rev : layer.mediaRev) || 0;
          if (_stored.get(id) !== want) {
            const rec = await idbGet(db, id);
            if (!rec || (rec.rev || 0) !== want) continue;
          }
          ids.push(id);
        }
      } finally { db.close(); }
    } catch (e) { return 0; }
    if (releaseBlocked()) return 0;
    if (FM.scene.layers !== layers) return 0;
    ids.forEach(id => { FM.media.remove(id); _released.add(id); });
    return ids.length;
  }
  function planBlobWrites() {
    const jobs = [];
    (FM.scene.layers || []).forEach(layer => {
      if (!layer || layer.type === 'text') return;
      const m = FM.media.get(layer.id);
      if (m && m.file) jobs.push({ id: layer.id, file: m.file, kind: m.kind, rev: (m.rev != null ? m.rev : layer.mediaRev) || 0, ref: isLibKey(m.ref) ? m.ref : null });
    });
    return jobs;
  }
  function filesHere(id) {
    if (!id || id !== tabId() || _stale) return null;
    const named = j => j.rev === ((FM.scene.layers.find(l => l && l.id === j.id) || {}).mediaRev || 0);
    return new Map(planBlobWrites().filter(named).map(j => [j.id, { file: j.file, kind: j.kind, rev: j.rev }]));
  }
  const PENDING_KEY = 'fm.mediaPending';
  const _stored = new Map();
  const _verified = new Map();
  const FULL_CHECK_EVERY = 20;
  let _savesSinceFull = 0;
  let _failedLast = false;
  const _toldMissing = new Set();
  const _writing = new Map();
  function writingBegin(jobs) { jobs.forEach(j => _writing.set(j.id, (_writing.get(j.id) || 0) + 1)); }
  function writingEnd(jobs) { jobs.forEach(j => { const c = (_writing.get(j.id) || 1) - 1; if (c > 0) _writing.set(j.id, c); else _writing.delete(j.id); }); }
  function readPending() { const p = readJSON(PENDING_KEY, null); return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {}; }
  function notePending(jobs) {
    const todo = jobs.filter(j => _stored.get(j.id) !== j.rev);
    if (!todo.length) return;
    const pend = readPending(), pid = tabId();
    let changed = false;
    todo.forEach(j => {
      const had = pend[j.id];
      if (had && had.r === j.rev) return;
      const L = FM.layerById ? FM.layerById(FM.scene, j.id) : null;
      pend[j.id] = { p: pid, n: String((L && L.name) || 'A clip').slice(0, 80), r: j.rev };
      changed = true;
    });
    if (changed) writePending(pend);
  }
  function writePending(pend) {
    if (Object.keys(pend).length) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(pend)); return true; } catch (e) { return false; } }
    try { localStorage.removeItem(PENDING_KEY); } catch (e) {}
    return true;
  }
  function strikePending(landed) {
    if (!landed.length) return;
    const pend = readPending();
    let changed = false;
    landed.forEach(x => { _stored.set(x.id, x.rev); if (pend[x.id] && pend[x.id].r === x.rev) { delete pend[x.id]; changed = true; } });
    if (changed) writePending(pend);
  }
  function unlandedFiles() {
    let jobs = []; try { jobs = planBlobWrites(); } catch (e) { return []; }
    return jobs.filter(j => _stored.get(j.id) !== j.rev).map(j => {
      const L = FM.layerById ? FM.layerById(FM.scene, j.id) : null;
      return { id: j.id, rev: j.rev, name: String((L && L.name) || 'A clip').slice(0, 80) };
    });
  }
  async function saveUnseenMedia(jobs) {
    const todo = jobs.filter(j => !_stored.has(j.id));
    if (!todo.length) return;
    try {
      const db = await openDB();
      try {
        for (const job of todo) {
          const existing = await idbGet(db, job.id);
          if (existing !== undefined) continue;
          const asPtr = job.ref ? await idbPutPointer(db, job.id, { ref: job.ref, kind: job.kind, rev: job.rev }) : false;
          const wrote = asPtr || await idbPut(db, job.id, { file: job.file, kind: job.kind, rev: job.rev });
          if (wrote) _stored.set(job.id, job.rev);
        }
      } finally { db.close(); }
    } catch (e) { }
  }
  function reportPending(found, lacking) {
    const pend = readPending();
    let changed = false;
    found.forEach(id => { if (pend[id]) { delete pend[id]; changed = true; } });
    const pid = tabId(), live = new Set((FM.scene.layers || []).map(l => l && l.id));
    try { const d = JSON.parse(diskRaw() || 'null'); if (d && Array.isArray(d.layers)) d.layers.forEach(l => { if (l && l.id) live.add(l.id); }); } catch (e) {}
    let known = null;
    try { known = new Set(((FM.projects && FM.projects.list && FM.projects.list()) || []).map(p => p.id)); } catch (e) { known = null; }
    for (const id in pend) {
      const n = pend[id];
      if (!n || typeof n !== 'object' || (n.p === pid && !live.has(id)) || (known && known.size && !known.has(n.p))) { delete pend[id]; changed = true; }
    }
    if (changed) writePending(pend);
    const empty = lacking.filter(L => pend[L.id] && !_toldMissing.has(L.id) && !_writing.has(L.id));
    if (!empty.length) return [];
    empty.forEach(L => _toldMissing.add(L.id));
    const names = empty.map(L => L.name || pend[L.id].n || 'A clip');
    const msg = names.length === 1
      ? '“' + names[0] + '” never finished saving, so that clip is empty. Add it again'
      : names.length + ' clips never finished saving, so they are empty. Add them again';
    sayOnceSeen(msg, 8000, true);
    try { console.warn('FreeMotion: these clips were on the timeline but their files never finished saving: ' + names.join(', ')); } catch (e) {}
    return names;
  }
  const _saving = new Set();
  let LAND_STALL_MS = 10000;
  let LAND_FLOOR_BPMS = 5 * 1048576 / 1000;
  const LAND_POLL_MS = 250;
  const nowMs = () => ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
  let _savesMovedAt = 0;
  function savesMoved() { _savesMovedAt = nowMs(); }
  const pageHidden = () => { try { return typeof document !== 'undefined' && document.visibilityState === 'hidden'; } catch (e) { return false; } };
  let _hiddenAt = 0;
  function wentHidden() { if (!_hiddenAt) _hiddenAt = nowMs(); }
  function cameBack() {
    if (_hiddenAt) {
      const t = nowMs(), h = _hiddenAt;
      _hiddenAt = 0;
      _puts.forEach(q => { q.at += t - Math.max(q.at, h); });
    }
    savesMoved();
  }
  try {
    document.addEventListener('visibilitychange', () => { if (pageHidden()) wentHidden(); else cameBack(); });
    window.addEventListener('pageshow', () => { cameBack(); });
  } catch (e) {}
  function landDue(since) {
    let due = Math.max(_savesMovedAt, since) + LAND_STALL_MS;
    _puts.forEach(q => { due = Math.max(due, q.at + LAND_STALL_MS + q.bytes / LAND_FLOOR_BPMS); });
    return due;
  }
  function settleOrStall(p, since) {
    return new Promise(resolve => {
      let done = false, timer = null;
      const finish = v => { if (done) return; done = true; clearTimeout(timer); resolve(v); };
      Promise.resolve(p).then(() => finish(true), () => finish(true));
      const look = () => {
        if (done) return;
        if (pageHidden()) wentHidden(); else if (_hiddenAt) cameBack();
        if (pageHidden()) savesMoved();
        if (nowMs() >= landDue(since)) { finish(false); return; }
        timer = setTimeout(look, LAND_POLL_MS);
      };
      timer = setTimeout(look, 0);
    });
  }
  const _prevFiles = new Map();
  function prevKey(id, rev) { return 'prev:' + id + ':' + (rev || 0); }
  const CLIP_KEY = 'clip:last', CLIP_FOR = 7 * 864e5;
  let _clipRun = Promise.resolve(false);
  function clipStays() { let suite = false; try { suite = localStorage.getItem('fm.test.seedProject') === '1'; } catch (e) {} return !suite || !!FM.storage._clipStays; }
  function clipOld(c) { return !(c && typeof c.at === 'number' && Math.abs(Date.now() - c.at) < CLIP_FOR); }
  function clipFiles(c) { const out = []; (c && Array.isArray(c.layers) ? c.layers : []).forEach(e => { if (e && typeof e.stored === 'string' && e.stored) out.push(e.stored, prevKey(e.stored, e.snapshot && e.snapshot.mediaRev)); }); return out; }
  async function clipHeld(db) { const c = await idbGetChecked(db, CLIP_KEY); return new Set(clipOld(c) ? [] : clipFiles(c)); }
  const CLIP_WAIT = 6000;
  function clipTurn(job) {
    _clipRun = _clipRun.then(() => new Promise(done => {
      let over = false; const end = v => { if (!over) { over = true; clearTimeout(t); done(v); } }, t = setTimeout(() => end(false), FM.storage._clipWait || CLIP_WAIT);
      openDB().then(async db => { try { if (!over) end(await job(db, () => over)); } catch (e) { end(false); } finally { try { db.close(); } catch (e) {} } }, () => end(false));
    }));
    return _clipRun;
  }
  FM.storage = {
    keepClip(list) {
      if (!clipStays()) return Promise.resolve(false);
      const layers = (Array.isArray(list) ? list : []).filter(e => e && e.snapshot && e.snapshot.id).map(e => {
        const o = { snapshot: e.snapshot };
        if (e.inside) o.inside = true;
        if (e.kind && e.stored) { o.kind = e.kind; o.stored = e.stored; if (e.ref) o.ref = e.ref; }
        return o;
      });
      return clipTurn(async (db, gone) => {
        if (layers.length && await idbPut(db, CLIP_KEY, { at: Date.now(), layers: layers }, true)) return true;
        if (!gone()) await idbDel(db, CLIP_KEY); return !layers.length;
      });
    },
    async keptClip() {
      if (!clipStays()) return [];
      const c = await this.readMedia(CLIP_KEY), L = !clipOld(c) && Array.isArray(c.layers) ? c.layers : [];
      const whole = e => !!e && typeof e === 'object' && !!e.snapshot && typeof e.snapshot === 'object' && !Array.isArray(e.snapshot) && typeof e.snapshot.id === 'string' && !!e.snapshot.id && typeof e.snapshot.type === 'string';
      if (!L.length || !L.every(whole) || hasUnsafeSceneNesting({}, L)) return [];
      try { sanitizeImportedLayers(L.map(e => e.snapshot)); } catch (e) { return []; }
      return L.map(e => {
        const o = { snapshot: e.snapshot, file: null, kind: null };
        if (e.inside) o.inside = true;
        if ((e.kind === 'video' || e.kind === 'image') && typeof e.stored === 'string' && e.stored) { o.kind = e.kind; o.stored = o.fileKey = e.stored; if (isLibKey(e.ref)) o.ref = e.ref; }
        return o;
      });
    },
    async clipBack() { const c = await this.keptClip(); if (c.length && !(FM.clipboard && FM.clipboard.length)) { FM.clipboard = c; if (FM.quickAdd) FM.quickAdd.paint(); } },
    async clipFile(e) {
      const rev = (e.snapshot && e.snapshot.mediaRev) || 0, put = prevKey(e.stored, rev);
      for (const key of (isLibKey(e.ref) ? [e.ref] : []).concat(e.stored, put)) {
        const m = await this.readMedia(key);
        if (m && m.file && (!m.kind || m.kind === e.kind) && (key !== e.stored || (m.rev || 0) === rev)) return { file: m.file, key: key };
      }
      return null;
    },
    _writeJobs: planBlobWrites,
    _hydrateSceneMedia: hydrateSceneMedia,
    async stashPrevMedia(id, rec, rev, o) {
      if (!id || !rec || !rec.file) return false;
      rev = rev || 0;
      const kept = _prevFiles.get(id);
      if (kept && kept.get(rev) && kept.get(rev).file === rec.file) return true;
      try {
        const db = await openDB();
        const ok = await idbPut(db, prevKey(id, rev), { file: rec.file, kind: rec.kind, rev: rev, at: Date.now() }, !!(o && o.quiet));
        db.close();
        if (ok) { if (!kept) _prevFiles.set(id, new Map()); _prevFiles.get(id).set(rev, { file: rec.file, kind: rec.kind }); }
        return ok;
      } catch (e) { return false; }
    },
    async takePrevMedia(id, rev) {
      if (!id) return null;
      try {
        const db = await openDB();
        let got = null;
        if (rev != null) {
          got = await idbGet(db, prevKey(id, rev));
          const mem = (got && got.file) ? null : (_prevFiles.get(id) || new Map()).get(rev || 0);
          if (mem && mem.file) {
            got = { file: mem.file, kind: mem.kind, rev: rev || 0, at: Date.now() };
            await idbPut(db, prevKey(id, rev), got, true);
          }
        } else {
          const pre = 'prev:' + id + ':';
          for (const k of await idbKeys(db)) {
            if (typeof k !== 'string' || k.indexOf(pre) !== 0) continue;
            const v = await idbGet(db, k);
            if (v && v.file && (!got || (v.at || 0) > (got.at || 0) || ((v.at || 0) === (got.at || 0) && (v.rev || 0) > (got.rev || 0)))) got = v;
          }
        }
        db.close();
        if (got && got.file) { if (!_prevFiles.has(id)) _prevFiles.set(id, new Map()); _prevFiles.get(id).set(got.rev || 0, { file: got.file, kind: got.kind }); }
        return got || null;
      } catch (e) { return null; }
    },
    hasPrevMedia(id, rev) { const kept = _prevFiles.get(id); return !!kept && kept.has(rev || 0); },
    pendingSaves() { return _saving.size; },
    settled() { return Promise.all(Array.from(_saving)).then(() => true, () => true); },
    _landStallMs(ms) { const was = LAND_STALL_MS; if (typeof ms === 'number' && isFinite(ms) && ms > 0) LAND_STALL_MS = ms; return was; },
    _landFloorRate(bpms) { const was = LAND_FLOOR_BPMS; if (typeof bpms === 'number' && isFinite(bpms) && bpms > 0) LAND_FLOOR_BPMS = bpms; return was; },
    async save() {
      let saved = null;
      const running = new Promise(r => { saved = r; });
      running.at = nowMs();
      _saving.add(running);
      let jobs = []; try { jobs = planBlobWrites(); } catch (e) {}
      try {
      writingBegin(jobs);
      let sceneOk = writeScene();
      if (_writeFail === 'stale') { await saveUnseenMedia(jobs); return; }
      try { notePending(jobs); } catch (e) {}
      const warnedBefore = _quotaWarned, pid = tabId(), mark = _seat && _seat.mark;
      const indexOk = FM.projects ? (FM.projects.touchCurrent() !== false) : true;
      if (sceneOk && indexOk && !(_quotaWarned && !warnedBefore)) _quotaWarned = false;
      const failing = _writeFail != null;
      const fullCheck = failing || _failedLast || ++_savesSinceFull >= FULL_CHECK_EVERY;
      _failedLast = failing;
      if (fullCheck) _savesSinceFull = 0;
      if (_verified.size) { const inDoc = new Set(jobs.map(j => j.id)); _verified.forEach((r, id) => { if (!inDoc.has(id)) _verified.delete(id); }); }
      try {
        const db = await openDB().catch(e => { if (jobs.some(j => _stored.get(j.id) !== j.rev)) warnStore(e, 'idb:open'); throw e; });
        savesMoved();
        const landed = [];
        for (const job of jobs) {
          if (pid && markOf(pid) !== mark) break;
          if (!fullCheck && _stored.get(job.id) === job.rev && _verified.get(job.id) === job.rev) { landed.push({ id: job.id, rev: job.rev }); continue; }
          {
            const existing = await idbGet(db, job.id);
            savesMoved();
            if (!existing || (existing.rev || 0) !== job.rev) {
              const asPtr = job.ref ? await idbPutPointer(db, job.id, { ref: job.ref, kind: job.kind, rev: job.rev }) : false;
              let wrote = asPtr;
              if (!wrote) wrote = await idbPut(db, job.id, { file: job.file, kind: job.kind, rev: job.rev });
              savesMoved();
              if (wrote) { landed.push({ id: job.id, rev: job.rev }); _stored.set(job.id, job.rev); }
            } else {
              _verified.set(job.id, job.rev); _stored.set(job.id, job.rev); landed.push({ id: job.id, rev: job.rev });
            }
          }
        }
        strikePending(landed);
        db.close();
      } catch (e) { }
      } finally { writingEnd(jobs); _saving.delete(running); savesMoved(); saved(); }
    },
    flushSync() { if (FM.collab && FM.collab.active) FM.collab.beforeFlush(); clearTimeout(saveTimer); return writeScene(); },
    lastWriteRefused() { return _writeFail === 'refused'; },
    unsavedOnScreen: unsavedOnScreen,
    spareDocs: spareDocs,
    sayLost: sayLost,
    wanted() { const id = _wanted; _wanted = null; return id; },
    _spare: {
      read: spareGet, put(id, rec) { return spareTx('readwrite', st => { if (rec) st.put(rec, id); else st.delete(id); }); }, settled: spareSettled,
      refuse(on) { _spareRefuse = !!on; }, notes: spareNotes, setNotes: spareNotesPut, hasIt: hasIt, state() { return { fails: _spareFails, why: _writeFail, seats: Array.from(_seats.keys()) }; },
      wait(ms) { const was = SPARE_WAIT; if (ms) SPARE_WAIT = ms; return was; },
      asNew() { _bound = false; },
    },
    unlandedFiles: unlandedFiles,

    async removeMedia(id) { try { const db = await openDB(); await idbDel(db, id); db.close(); } catch (e) {} },
    async readMedia(key, opts) { if (opts && opts.strict) return readChecked(key); try { const db = await openDB(); const v = await idbGetMedia(db, key); db.close(); return v; } catch (e) { return null; } },
    async writeMedia(key, val) { try { const db = await openDB(); const ok = await idbPut(db, key, val); db.close(); return ok; } catch (e) { return false; } },
    async shareMedia(mid, rec) {
      if (!mid || typeof mid !== 'string' || !rec || !rec.file) return null;
      const lk = LIB_PREFIX + mid;
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      let db = null;
      try {
        db = await openDB();
        const r = await idbPutSharedOnce(db, lk, { file: rec.file, kind: rec.kind });
        if (!r) return null;
        const t = await idbGet(db, lk);
        if (!t || !t.file) return null;
        if (r === 'exists' && !sameFile(t.file, rec.file)) return null;
        return { key: lk, file: t.file, kind: t.kind || rec.kind, wrote: r === 'written' };
      } catch (e) { return null; }
      finally {
        try { if (db) db.close(); } catch (e) {}
        FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
      }
    },
    openProjectId() { return tabId(); },
    async listMediaKeys(prefix) {
      try {
        const db = await openDB(); const ks = await idbKeys(db); db.close();
        return prefix ? ks.filter(k => typeof k === 'string' && k.indexOf(prefix) === 0) : ks;
      } catch (e) { return []; }
    },
    autosave(opened) { _dirty = true; if (!opened) spareDoubt(); clearTimeout(saveTimer); saveTimer = setTimeout(() => FM.storage.save(), 600); },
    markDirty() { _dirty = true; spareDoubt(); },
    clearDirty() { _dirty = false; },
    async load(id, c, fresh) {
      if (FM.projects) FM.projects.migrate();
      const start = !_bound, again = start && !c && window.FM_FIRST_LOAD === false, had = _seat, left = _spared ? { id: boundId, rev: lastRev, lost: _lost } : {};
      let going = id === undefined ? curId() : id, free = null, got = null;
      if (again) { let own = null; try { own = sessionStorage.getItem('fm.open'); } catch (e) {} if (own && cardOf(own)) going = own; }
      if (c) { free = c.free; got = c.got; c.free = null; }
      else {
        boundId = null; _bound = true;
        if (going) free = await takeSeat(going, again ? 1000 : 300);
        if (free) try { got = await newest(going); } catch (e) {}
        if (going && (!got || got.parted)) { if (free) free(); free = null; if (start) _wanted = going; going = null; }
      }
      if (had) spareSettled().then(() => left.id !== going && spareLeft(left.id, left.rev, left.lost)).then(had);
      _seat = free;
      try { if (going) sessionStorage.setItem('fm.open', going); else if (!start) sessionStorage.removeItem('fm.open'); } catch (e) {}
      boundId = going; _bound = true;
      adoptRev(0);
      if (FM.fonts) FM.fonts.rehydrateAll();
      if (!boundId) return false;
      const raw = diskRaw();
      const spare = got && got.rec && revOf(raw) === got.at ? got.rec : null, text = spare ? spare.text : raw;
      if (!spare && unreadableProject(boundId, raw, false)) { boundId = _seat = null; if (free) free(); return false; }
      const scene = docOf(text); if (!scene) return false;
      adoptRev(spare ? revOf(raw) : scene.rev, raw);
      if (spare) { lastRev = spare.rev; _kept = spare; }
      if (got && got.lost) _lost = { id: boundId, some: !!spare };
      else if (spare && got.maybe) _lost = { id: boundId, some: true, maybe: spare.rev };
      _spared = !!(spare || _lost); if (got && got.older) _older = '';
      if (free && free.lost()) robbed(boundId);
      clampProjectDims(scene.project);
      FM.scene.project = scene.project;
      FM.scene.layers = (Array.isArray(scene.layers) ? scene.layers : []).filter(l => l && typeof l === 'object' && !Array.isArray(l));
      FM.scene.layers.forEach(l => { if (l) { sanitizeMasks(l); sanitizeEffects(l); sanitizeUnsafeValues(l); } });
      repairAndAnnounce(FM.scene.layers, true);
      if (FM.addAtOpened) FM.addAtOpened(boundId);
      { const said = laterSaid(FM.scene.layers); if (said) sayOnceSeen(said, 8000, true); }
      if (fresh) { scene.selectedId = null; scene.selectedIds = []; }
      FM.scene.selectedId = scene.selectedId;
      const liveIds = new Set(FM.scene.layers.map(l => l.id));
      FM.scene.selectedIds = (Array.isArray(scene.selectedIds) ? scene.selectedIds : (scene.selectedId ? [scene.selectedId] : [])).filter(id => liveIds.has(id));
      if (FM.editor && FM.editor.homeFor && FM.editor.homeFor(boundId) === 'simple') { FM.scene.selectedId = null; FM.scene.selectedIds = []; }
      await hydrateSceneMedia();
      if (fresh && FM.sizeCanvas) FM.sizeCanvas(); else if (FM.resizeCanvas) FM.resizeCanvas();
      if (FM.refreshAll) FM.refreshAll();
      if (FM.seekVideosToTime) FM.seekVideosToTime();
      warmReverseCaches();
      return true;
    },
    async clear() {
      if (!curKey()) return;
      try {
        const doc = readJSON(curKey(), null);
        const db = await openDB();
        const libKeys = new Set(FM.mediaLib && FM.mediaLib.keys ? FM.mediaLib.keys() : []);
        let copied = null; try { copied = await clipHeld(db); } catch (e) {}
        if (copied && libKnown()) for (const l of realLayers(doc)) { if (l.id && !libKeys.has(l.id) && !copied.has(l.id)) await idbDel(db, l.id); }
        db.close();
        await spareForget(tabId());
        localStorage.removeItem(curKey());
        if (FM.projects) FM.projects.touchCurrent();
      } catch (e) {}
    },
  };
  function mendLooks() { const k = 'fm.sm.looks'; try { if (localStorage.getItem(k) != null && !savedList(k)) saveList(k, listFor(k), true); } catch (e) {} }
  mendLooks(); FM.storage._mendLooks = mendLooks;
  FM.storage.listFor = listFor; FM.storage.saveList = saveList; FM.storage._seenMs = ms => { const was = SEEN_MS; if (ms > 0) SEEN_MS = ms; return was; };
  function fileToDataURL(file) { return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(file); }); }
  async function dataURLToFile(dataURL, name) { if (typeof dataURL !== 'string' || !/^data:/i.test(dataURL)) return null; const blob = await (await fetch(dataURL)).blob(); return new File([blob], name || 'media', { type: blob.type }); }
  const EMBED_LIMIT = 6 * 1024 * 1024;
  FM.storage.hydrateSceneMedia = hydrateSceneMedia;
  FM.storage.releaseSceneMedia = releaseSceneMedia;
  FM.storage.warmReverseCaches = warmReverseCaches;
  FM.storage.serializeScene = function (scene) { return serializeWith(scene, function (layerId) { return FM.media.get(layerId); }); };
  async function serializeWith(scene, mediaOf) {
    const media = {}, omitted = [];
    for (const layer of scene.layers) {
      if (!layer || layer.type === 'text' || layer.type === 'shape' || layer.type === 'null') continue;
      const m = await mediaOf(layer.id);
      if (!m || !m.file) {
        if (layer.type === 'video' || layer.type === 'image') {
          const name = layer.name || (layer.type === 'video' ? 'a clip' : 'a photo');
          omitted.push({ layer: name, file: name, mb: 0, missing: true });
        }
        continue;
      }
      if (m.file.size > EMBED_LIMIT) {
        omitted.push({ layer: layer.name || layer.type || 'a layer', file: m.file.name || 'a clip', mb: Math.round(m.file.size / 1048576) });
        continue;
      }
      const dataURL = await fileToDataURL(m.file);
      if (dataURL) media[layer.id] = { kind: m.kind, name: m.file.name, dataURL: dataURL };
      else omitted.push({ layer: layer.name || layer.type || 'a layer', file: m.file.name || 'a clip', mb: Math.round(m.file.size / 1048576) });
    }
    const fontPack = await embedFonts(scene.layers);
    return { app: 'freemotion', v: 1, project: scene.project, layers: scene.layers, selectedId: scene.selectedId, selectedIds: scene.selectedIds, media: media, fonts: fontPack.fonts, omitted: omitted, omittedFonts: fontPack.omitted };
  }
  async function embedFonts(layers, limit = FONT_EMBED_LIMIT) {
    const fonts = {}, omitted = [];
    if (!FM.fonts) return { fonts, omitted };
    const used = new Set((layers || []).filter(l => l.type === 'text' && l.fontFamily).map(l => l.fontFamily));
    if (FM.fxFaces) FM.fxFaces(layers).forEach(f => used.add(f));
    for (const f of FM.fonts.list()) {
      if (!f || typeof f.css !== 'string') continue;
      if (!used.has(f.css)) continue;
      used.delete(f.css);
      const file = await FM.fonts.getFile(f.id);
      if (!file) { omitted.push({ name: f.name, css: f.css, missing: true }); continue; }
      if (file.size > limit) { omitted.push({ name: f.name, css: f.css, mb: Math.round(file.size / 1048576), tooBig: true }); continue; }
      let durl = null;
      try { durl = await fileToDataURL(file); } catch (e) {}
      if (durl) fonts[f.id] = { name: f.name, family: f.family, css: f.css, dataURL: durl };
      else omitted.push({ name: f.name, css: f.css, unreadable: true });
    }
    for (const css of used) if (/^FMF[a-z0-9]+(?:,|$)/i.test(css)) omitted.push({ name: css.split(',')[0], css, missing: true });
    return { fonts, omitted };
  }
  function omittedFontSummary(fonts) {
    const names = fonts.slice(0, 2).map(f =>
      ((typeof f.name === 'string' ? f.name : typeof f.css === 'string' ? f.css : 'Custom font').slice(0, 80)) +
      (f.tooBig ? ' (too big)' : f.missing ? ' (not stored)' : ' (could not be read)')).join(', ');
    return fonts.length + (fonts.length === 1 ? ' custom font' : ' custom fonts') + ': ' + names +
      (fonts.length > 2 ? ' and more' : '');
  }
  FM.storage.omittedFontSummary = omittedFontSummary;
  function cardName(n, dflt) {
    const s = String(n == null ? '' : n).trim(), copy = s.length > 200 && / copy$/.test(s) ? ' copy' : '';
    return (s.slice(0, 200 - copy.length).replace(/[\ud800-\udbff]$/, '').trim() + copy) || dflt;
  }
  const realLayers = d => (d && Array.isArray(d.layers) ? d.layers : []).filter(l => l && typeof l === 'object' && !Array.isArray(l));
  const DIM_MAX = 7680;
  function clampProjectDims(p) {
    if (!p) return;
    const numeric = n => (typeof n === 'number' || (typeof n === 'string' && n.trim())) ? Number(n) : NaN;
    const ev = (n, fallback) => {
      const v = numeric(n);
      return isFinite(v) && v > 0 ? Math.max(16, Math.min(DIM_MAX, Math.round(v / 2) * 2)) : fallback;
    };
    if (p.width != null) p.width = ev(p.width, 1080);
    if (p.height != null) p.height = ev(p.height, 1920);
    if (!(p.width >= 16)) p.width = 1080;
    if (!(p.height >= 16)) p.height = 1920;
    const fps = numeric(p.fps), duration = numeric(p.duration);
    p.fps = Math.max(1, Math.min(120, Math.round(fps) || 30));
    p.duration = Math.max(0, Math.min(3600, duration || 0));
    sanitizeProjectFields(p);
  }
  function sanitizeProjectFields(p) {
    if (!p) return;
    if ('markers' in p) {
      if (!Array.isArray(p.markers)) p.markers = [];
      else {
        const out = [];
        for (let i = 0; i < p.markers.length && out.length < 1000; i++) {
          const m = p.markers[i];
          if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'number' || !isFinite(m.t)) continue;
          const k = {};
          let n = 0;
          Object.keys(m).forEach(key => {
            if (n >= 24 || key in Object.prototype) return;
            const v = m[key];
            if (key === 't') { k.t = Math.max(0, Math.min(3600, v)); n++; }
            else if (key === 'thumb') { if (typeof v === 'boolean') { k.thumb = v; n++; } }
            else if (typeof v === 'string') { k[key] = v.slice(0, key === 'label' ? 80 : 200); n++; }
            else if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) { k[key] = v; n++; }
          });
          if (!('t' in k)) k.t = Math.max(0, Math.min(3600, m.t));
          out.push(k);
        }
        if (out.length !== p.markers.length || out.some((k, i) => JSON.stringify(k) !== JSON.stringify(p.markers[i]))) p.markers = out;
      }
    }
    if ('name' in p && typeof p.name !== 'string') delete p.name;
    else if (typeof p.name === 'string' && p.name.length > 200) p.name = p.name.slice(0, 200);
    if ('background' in p && p.background !== null && !(safePaint(p.background) && p.background.length <= 64)) p.background = null;
    ['loopIn', 'loopOut'].forEach(k => { if (k in p && p[k] !== null && !(typeof p[k] === 'number' && isFinite(p[k]))) p[k] = null; });
    if ('thumbPinned' in p && typeof p.thumbPinned !== 'boolean') p.thumbPinned = false;
    sanitizeSmProject(p);
    if ('sizePicked' in p && typeof p.sizePicked !== 'boolean') delete p.sizePicked;
    if ('notes' in p) {
      if (!Array.isArray(p.notes)) p.notes = [];
      else {
        const keep = p.notes.filter(n => n && typeof n === 'object' && !Array.isArray(n) && (n.text == null || typeof n.text === 'string')).slice(0, 500);
        if (keep.length !== p.notes.length) p.notes = keep;
        for (const n of keep) if ('by' in n && !noteAuthorOk(n.by)) delete n.by;
        for (const n of keep) if ('remind' in n && typeof n.remind !== 'boolean') delete n.remind;
      }
    }
    boundComments(p);
  }
  const CMT_MAX = 1000, CMT_REPLIES = 400, CMT_TEXT = 2000, CMT_KEYS = 24;
  const cmtId = v => typeof v === 'string' && /^[\w.-]{1,64}$/.test(v) && !(v in Object.prototype) && v !== 'prototype';
  const cmtNum = v => typeof v === 'number' && isFinite(v);
  const cmtObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const CMT_OK = {
    text: v => typeof v === 'string', at: cmtNum, t: cmtNum, lid: cmtId, resolved: v => typeof v === 'boolean',
    ls: v => cmtNum(v) && v >= 0 && v <= 86400, lo: v => cmtNum(v) && Math.abs(v) <= 86400,
    by: v => cmtObj(v) && cmtId(v.mid) && Object.keys(v).length <= 8 && Object.keys(v).every(k => typeof v[k] === 'string' ? v[k].length <= 200 : typeof v[k] === 'boolean' || cmtNum(v[k]))
  };
  function boundComment(c, isReply) {
    let n = 0;
    Object.keys(c).forEach(k => {
      const v = c[k];
      if (k === 'id' || (k === 'replies' && !isReply)) return;
      if (v === null && k !== 'text') return;
      if (hasOwn(CMT_OK, k)) { if (!CMT_OK[k](v)) delete c[k]; return; }
      if (++n > CMT_KEYS || !(typeof v === 'boolean' || cmtNum(v) || (typeof v === 'string' && v.length <= 200))) delete c[k];
    });
    if (typeof c.text !== 'string') c.text = ''; else if (c.text.length > CMT_TEXT) c.text = c.text.slice(0, CMT_TEXT);
  }
  function boundComments(p) {
    if (!('comments' in p)) return;
    if (!Array.isArray(p.comments)) { delete p.comments; return; }
    const real = (list, max) => { const keep = list.filter(c => cmtObj(c) && cmtId(c.id)).slice(0, max); return keep.length === list.length ? list : keep; };
    const all = real(p.comments, CMT_MAX);
    if (all !== p.comments) p.comments = all;
    for (const c of all) {
      boundComment(c, false);
      if (!('replies' in c)) continue;
      if (!Array.isArray(c.replies)) { c.replies = []; continue; }
      const said = real(c.replies, CMT_REPLIES);
      if (said !== c.replies) c.replies = said;
      said.forEach(r => boundComment(r, true));
    }
  }
  function noteAuthorOk(b) {
    return !!b && typeof b === 'object' && !Array.isArray(b) &&
      typeof b.mid === 'string' && /^[\w.-]{1,64}$/.test(b.mid) &&
      typeof b.name === 'string' && b.name.length <= 200 &&
      typeof b.color === 'string' && /^#[0-9a-f]{6}$/i.test(b.color);
  }
  function safeColor(v) {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    if (!s || s.length > 32) return false;
    if (/^#[0-9a-f]{3,8}$/i.test(s)) return true;
    if (/^(rgb|hsl)a?\(\s*[0-9.,%\s/deg]+\)$/i.test(s)) return true;
    if (/^[a-z]{3,20}$/i.test(s)) return true;
    return false;
  }
  const PAINT_FN = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)$/i;
  function safePaint(v) {
    return typeof v === 'string' && v.length <= 100 && /^[#\w.,%\s/()+-]*$/.test(v) && (v.match(/[\w-]*(?=\()/g) || []).every(f => !f || PAINT_FN.test(f));
  }
  function boundPaint(l, k) {
    const v = l[k];
    if (v == null) return;
    if (!(FM.isAnimated && FM.isAnimated(v))) { if (!safePaint(v)) delete l[k]; return; }
    const kept = v.kf.filter(f => f && typeof f === 'object' && isFinite(+f.t) && safePaint(f.v));
    if (!kept.length) delete l[k];
    else if (kept.length !== v.kf.length) v.kf = kept;
  }
  const AFX_MAX = 16, AFX_MAX_KF = FM.LIMITS.keyframes;
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function easeOk(e) { return typeof e === 'string' && (hasOwn(FM.EASES, e) || hasOwn(FM.EASE_PRESETS, e)); }
  function ownCurve(o) { if (o.e === 'linear' && o.bez && (o.bez[0] !== o.bez[1] || o.bez[2] !== o.bez[3])) o.e = 'custom'; }
  function safeBez(b) { return Array.isArray(b) && b.length === 4 && b.every(n => isFinite(+n)) ? b.map(n => Math.max(-1e4, Math.min(1e4, +n))) : null; }
  const EZ_MAX_P = 12;
  function safeEz(ez) {
    if (!ez || typeof ez !== 'object') return null;
    if (typeof ez.fam !== 'string' || typeof ez.preset !== 'string') return null;
    if (!FM.easePreset || !FM.easePreset(ez.fam, ez.preset)) return null;
    const out = { fam: ez.fam, preset: ez.preset };
    if (ez.p && typeof ez.p === 'object') {
      const p = {};
      Object.keys(ez.p).slice(0, EZ_MAX_P).forEach(k => { const n = +ez.p[k]; if (isFinite(n)) p[k] = n; });
      out.p = p;
    }
    return out;
  }
  function safeKfProp(p, min, max, cap = AFX_MAX_KF) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.kf)) return null;
    const kf = [], TB = clipTimeBound();
    p.kf.slice(0, cap).forEach(k => {
      if (!k || typeof k !== 'object') return;
      const t = +k.t, v = +k.v;
      if (!isFinite(t) || !isFinite(v)) return;
      const o = { t: Math.max(-TB, Math.min(TB, t)), v: Math.max(min, Math.min(max, v)), e: easeOk(k.e) ? k.e : 'linear' };
      const bz = safeBez(k.bez); if (bz) o.bez = bz;
      ownCurve(o);
      const ez = safeEz(k.ez); if (ez) o.ez = ez;
      if (isFinite(+k.ti)) o.ti = Math.max(-1e7, Math.min(1e7, +k.ti));
      if (isFinite(+k.to)) o.to = Math.max(-1e7, Math.min(1e7, +k.to));
      kf.push(o);
    });
    if (!kf.length) return null;
    kf.sort((a, b) => a.t - b.t);
    const out = { kf: kf };
    if (loopKept(p.loopMode, kf.length)) out.loopMode = p.loopMode;
    return out;
  }
  function loopKept(mode, keys) { return mode === 'none' || ((mode === 'cycle' || mode === 'pingpong') && keys >= 2); }
  FM.storage._safeKfProp = safeKfProp;
  const UID_RE = /^[a-z0-9]{4,16}$/;
  function keepUid(src, out) {
    if (src && typeof src.uid === 'string' && UID_RE.test(src.uid)) out.uid = src.uid;
    return out;
  }
  FM.storage._keepUid = keepUid;
  function plainNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    return typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : null;
  }
  function sanitizeAudioFx(l) {
    if (l.audioFx == null) return;
    if (!Array.isArray(l.audioFx)) { delete l.audioFx; return; }
    if (!FM.audioFxRegistry) return;
    l.audioFx = l.audioFx.slice(0, AFX_MAX).map(f => {
      if (!f || typeof f !== 'object') return null;
      const def = FM.audioFxRegistry.get(f.type);
      if (!def) return null;
      const params = {};
      FM.audioFxRegistry.paramsOf(f.type).forEach(pd => {
        const v = f.params && typeof f.params === 'object' ? f.params[pd.key] : undefined;
        const n = plainNum(v);
        if (n !== null) params[pd.key] = Math.max(pd.min, Math.min(pd.max, n));
        else {
          const kfp = pd.keyframable !== false ? safeKfProp(v, pd.min, pd.max) : null;
          params[pd.key] = kfp || (pd.legacy !== undefined ? pd.legacy : pd.def);
        }
      });
      return keepUid(f, { type: def.type, enabled: f.enabled !== false, params: params });
    }).filter(Boolean);
  }
  function numOrKf(v, min, max, def, keyframable) {
    const n = plainNum(v);
    if (n !== null) return Math.max(min, Math.min(max, n));
    if (keyframable) { const kfp = safeKfProp(v, min, max); if (kfp) return kfp; }
    return def;
  }
  function sanitizeTrimRepeater(l) {
    if (l.trimPath != null) {
      const t = l.trimPath;
      if (typeof t !== 'object') delete l.trimPath;
      else l.trimPath = { enabled: t.enabled === true, start: numOrKf(t.start, 0, 1, 0, true), end: numOrKf(t.end, 0, 1, 1, true), offset: numOrKf(t.offset, 0, 1, 0, true) };
    }
    if (l.stroke && l.stroke.dash != null) {
      const d = l.stroke.dash;
      if (typeof d !== 'object') delete l.stroke.dash;
      else l.stroke.dash = { enabled: d.enabled === true, length: numOrKf(d.length, 0, 4000, 12, false), gap: numOrKf(d.gap, 0, 4000, 8, false), offset: numOrKf(d.offset, -1e6, 1e6, 0, true) };
    }
    if (l.repeater != null) {
      const r = l.repeater;
      if (typeof r !== 'object') delete l.repeater;
      else l.repeater = {
        enabled: r.enabled === true,
        copies: numOrKf(r.copies, 1, 50, 3, true),
        offsetX: numOrKf(r.offsetX, -10000, 10000, 40, true), offsetY: numOrKf(r.offsetY, -10000, 10000, 0, true),
        rotation: numOrKf(r.rotation, -3600, 3600, 0, true), scale: numOrKf(r.scale, 0, 10, 1, true),
        opacity: numOrKf(r.opacity, 0, 1, 1, true),
        anchorX: numOrKf(r.anchorX, 0, 1, 0.5, false), anchorY: numOrKf(r.anchorY, 0, 1, 0.5, false),
      };
    }
  }
  const BEH_MAX = 24;
  const BEHAVIOR_PROPS = ['x', 'y', 'scale', 'rotation', 'opacity'];
  const BEHAVIOR_BANDS = ['overall', 'bass', 'mid', 'treble'];
  function sanitizeBehaviors(l) {
    if (l.behaviors == null) return;
    if (!Array.isArray(l.behaviors)) { delete l.behaviors; return; }
    if (!FM.behaviorRegistry || typeof FM.behaviorRegistry.get !== 'function') return;
    l.behaviors = l.behaviors.slice(0, BEH_MAX).map(b => {
      if (!b || typeof b !== 'object') return null;
      if (typeof b.type !== 'string') return null;
      const def = FM.behaviorRegistry.get(b.type);
      if (!def || def.type !== b.type) return null;
      const allowed = Array.isArray(def.props) ? def.props : [];
      if (BEHAVIOR_PROPS.indexOf(b.prop) < 0) return null;
      if (allowed.indexOf('*') < 0 && allowed.indexOf(b.prop) < 0) return null;
      const schema = typeof FM.behaviorRegistry.paramsOf === 'function' ? (FM.behaviorRegistry.paramsOf(b.type) || []) : [];
      const params = {};
      const ak = typeof FM.behaviorRegistry.amountKeyOf === 'function' ? FM.behaviorRegistry.amountKeyOf(b.type) : null;
      const akRange = ak && typeof FM.behaviorRegistry.amountRange === 'function' ? FM.behaviorRegistry.amountRange(b.type, b.prop) : null;
      schema.forEach(pd => {
        if (!pd || typeof pd.key !== 'string') return;
        const v = b.params && typeof b.params === 'object' ? b.params[pd.key] : undefined;
        if (typeof pd.def === 'string') {
          const opts = Array.isArray(pd.options) ? pd.options : (pd.key === 'band' ? BEHAVIOR_BANDS : null);
          if (opts) params[pd.key] = (typeof v === 'string' && opts.indexOf(v) >= 0) ? v : pd.def;
          else params[pd.key] = (typeof v === 'string' && v.length <= 64) ? v : pd.def;
        } else {
          const n = plainNum(v);
          if (n !== null) {
            let min = isFinite(pd.min) ? pd.min : -Infinity, max = isFinite(pd.max) ? pd.max : Infinity;
            if (akRange && pd.key === ak) { min = akRange[0]; max = akRange[1]; }
            params[pd.key] = Math.max(min, Math.min(max, n));
          } else params[pd.key] = pd.def;
        }
      });
      return keepUid(b, { type: def.type, prop: b.prop, enabled: b.enabled !== false, params: params });
    }).filter(Boolean);
  }
  const MASK_MAX = 24, MASK_MAX_PTS = 2000, MASK_MAX_KF = FM.LIMITS.keyframes;
  const MASK_MODES = { add: 1, subtract: 1, intersect: 1 };
  function safeMaskPts(v) {
    if (!Array.isArray(v)) return null;
    const pts = [];
    for (let i = 0; i < v.length && pts.length < MASK_MAX_PTS; i++) {
      const p = v[i];
      if (!Array.isArray(p) || p.length < 2) continue;
      const x = +p[0], y = +p[1];
      if (!isFinite(x) || !isFinite(y)) continue;
      const pt = [Math.max(-1e5, Math.min(1e5, x)), Math.max(-1e5, Math.min(1e5, y))];
      if (p[2]) pt.push(1);
      pts.push(pt);
    }
    return pts;
  }
  function safeMaskPath(path, cap = MASK_MAX_KF) {
    if (path && typeof path === 'object' && !Array.isArray(path) && Array.isArray(path.kf)) {
      const kf = [], TB = clipTimeBound();
      path.kf.slice(0, cap).forEach(k => {
        if (!k || typeof k !== 'object') return;
        const t = +k.t;
        if (!isFinite(t)) return;
        const pts = safeMaskPts(k.v);
        if (!pts || !pts.length) return;
        const o = { t: Math.max(-TB, Math.min(TB, t)), v: pts, e: easeOk(k.e) ? k.e : 'linear' };
        const bz = safeBez(k.bez); if (bz) o.bez = bz;
        ownCurve(o);
        const ez = safeEz(k.ez); if (ez) o.ez = ez;
        kf.push(o);
      });
      if (!kf.length) return null;
      kf.sort((a, b) => a.t - b.t);
      const out = { kf: kf };
      if (loopKept(path.loopMode, kf.length)) out.loopMode = path.loopMode;
      return out;
    }
    return safeMaskPts(path);
  }
  FM.storage._safeMaskPath = safeMaskPath;
  function sanitizeMasks(l) {
    if (l.masks == null) return;
    if (!Array.isArray(l.masks)) { delete l.masks; return; }
    l.masks = l.masks.slice(0, MASK_MAX).map(m => {
      if (!m || typeof m !== 'object') return null;
      const path = safeMaskPath(m.path);
      if (path == null) return null;
      let feather = +m.feather; if (!isFinite(feather)) feather = 0;
      let opacity = +m.opacity; if (!isFinite(opacity)) opacity = 1;
      const shape = m.own === 1 && Array.isArray(path) && FM.masks && FM.masks.cleanShape ? FM.masks.cleanShape(m.shape) : null;
      const out = {
        id: (typeof m.id === 'string' && m.id && m.id.length <= 64) ? m.id : newId('mask'),
        enabled: m.enabled !== false,
        mode: hasOwn(MASK_MODES, m.mode) ? m.mode : 'add',
        feather: Math.max(0, Math.min(500, feather)),
        opacity: Math.max(0, Math.min(1, opacity)),
        invert: m.invert === true,
        closed: m.closed !== false,
        path: shape ? FM.masks.shapePath(shape) : path,
      };
      if (m.own === 1) { out.own = 1; if (shape) out.shape = shape; }
      return out;
    }).filter(Boolean);
  }
  function sanitizeCamera(l) {
    if (FM.film) FM.film.clean(l, safeKfProp);
    if (!l || l.type !== 'camera') { if (l) { delete l.fov; delete l.focus; delete l.fog; } return; }
    const num = (v, lo, hi, dflt) => { const n = +v; return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };
    if (l.fov != null) { const f = +l.fov; if (isFinite(f) && f > 0.5 && f < 179) l.fov = f; else delete l.fov; }
    if (l.focus) {
      const f = l.focus;
      l.focus = { enabled: f.enabled === true, distance: num(f.distance, -100000, 100000, 0), dof: num(f.dof, 1, 100000, 200), blur: num(f.blur, 0, 2, 0.5) };
      if (f.on != null && FM.film) { const on = FM.film.safe(f.on); if (on) l.focus.on = on; }
    }
    if (l.fog) {
      const g = l.fog;
      const near = num(g.near, -100000, 100000, 0), far = num(g.far, -100000, 200000, 2000);
      l.fog = { enabled: g.enabled === true, color: safeColor(g.color) ? g.color : '#ffffff', near: near, far: (far === near ? near + 1 : far) };
    }
  }
  const FX_MAX = 120, FX_ID_MAX = 64, FX_CHILD_MAX = 24;
  function safeFxParam(pd, v) {
    const ty = pd.type;
    if (ty === 'color') {
      if (FM.isAnimated && FM.isAnimated(v)) {
        const kf = (v.kf || []).filter(k => k && typeof k.t === 'number' && isFinite(k.t) && safeColor(k.v));
        return kf.length ? { keep: true, value: Object.assign({}, v, { kf: kf }) } : { keep: false };
      }
      return safeColor(v) ? { keep: true, value: v } : { keep: false };
    }
    if (ty === 'words') return (typeof v === 'string' && v.length <= 240) ? { keep: true, value: v } : { keep: false };
    if (ty === 'layer') return (typeof v === 'string' && v.length <= FX_ID_MAX) ? { keep: true, value: v } : { keep: false };
    if (ty === 'toggle') return (typeof v === 'boolean' || v === 0 || v === 1) ? { keep: true, value: v } : { keep: false };
    if (ty === 'segment') {
      const ok = (pd.options || []).some(o => Array.isArray(o) && (o[0] === v || (isFinite(+o[0]) && isFinite(+v) && +o[0] === +v)));
      return ok ? { keep: true, value: v } : { keep: false };
    }
    const past = +pd.past || 0, min = isFinite(pd.min) ? pd.min - past : -1e7, max = isFinite(pd.max) ? pd.max + past : 1e7;
    if (typeof v === 'number' && isFinite(v)) return { keep: true, value: Math.max(min, Math.min(max, v)) };
    if (typeof v === 'string' && v.trim() !== '' && isFinite(+v)) return { keep: true, value: Math.max(min, Math.min(max, +v)) };
    if (pd.keyframable !== false) { const kfp = safeKfProp(v, min, max); if (kfp) return { keep: true, value: kfp }; }
    return { keep: false };
  }
  const LATER_FX = 24, LATER_KEYS = 40, LATER_BYTES = 65536;
  const laterName = k => typeof k === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(k);
  const laterObj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  function laterCopy(v) { try { const s = JSON.stringify(v); return typeof s === 'string' && s.length <= LATER_BYTES ? JSON.parse(s) : undefined; } catch (e) { return undefined; } }
  function laterType(f) {
    if (!laterObj(f) || !laterName(f.type) || f.type === 'penmask' || f.type === FM.FX_CONTAINER) return '';
    const g = FM.fxRegistry.migrate ? FM.fxRegistry.migrate(f) : f, reg = FM.fxRegistry.get(g.type);
    return reg && typeof reg === 'object' && reg.type === g.type ? '' : f.type;
  }
  function splitLater(box, max) {
    const had = Array.isArray(box.fxLater) ? box.fxLater : [], out = [], wait = [];
    box.effects.slice(0, max).forEach((f, i) => { if (laterType(f)) wait.push({ at: i, fx: f }); else out.push(f); });
    const back = [];
    had.slice(0, LATER_FX).forEach(w => {
      if (!laterObj(w) || !laterObj(w.fx) || typeof w.fx.type !== 'string') return;
      const at = Number.isInteger(w.at) && w.at >= 0 && w.at <= max ? w.at : max;
      if (laterType(w.fx)) wait.push({ at: at, fx: w.fx }); else if (laterName(w.fx.type)) back.push({ at: at, fx: w.fx });
    });
    back.sort((a, b) => a.at - b.at).forEach(w => { out.splice(Math.min(w.at - wait.filter(x => x.at < w.at).length, out.length), 0, w.fx); });
    const keep = [];
    wait.sort((a, b) => a.at - b.at).slice(0, LATER_FX).forEach(w => { const c = laterCopy(w.fx); if (c) keep.push({ at: w.at, fx: c }); });
    if (keep.length) box.fxLater = keep; else delete box.fxLater;
    return out;
  }
  function laterSaid(layers) {
    let n = 0;
    const count = b => {
      if (!b) return;
      if (Array.isArray(b.fxLater)) n += b.fxLater.length;
      (Array.isArray(b.effects) ? b.effects : []).forEach(f => { if (f && Array.isArray(f.fxLater)) n += f.fxLater.length; });
      (Array.isArray(b.captions) ? b.captions : []).forEach(count);
    };
    (layers || []).forEach(count);
    return n ? (n === 1 ? 'An effect in this project needs' : n + ' effects in this project need') + ' a newer version of the app. ' + (n === 1 ? 'It is' : 'They are') + ' kept, and back when you update.' : '';
  }
  function laterParams(f, reg, params) {
    const defs = (reg && reg.params) || [], src = laterObj(f.params) || {}, out = {};
    const had = laterObj(FM.fxRegistry.migrate ? FM.fxRegistry.migrate({ type: f.type, params: laterObj(f.later) || {} }).params : f.later) || {};
    const def = k => defs.filter(pd => pd && pd.key === k)[0];
    let n = 0;
    const keep = (k, v) => { if (hasOwn(out, k) || n >= LATER_KEYS || !laterName(k)) return; const c = laterCopy(v); if (c !== undefined) { out[k] = c; n++; } };
    Object.keys(src).forEach(k => { if (!def(k)) keep(k, src[k]); });
    Object.keys(had).forEach(k => {
      const pd = def(k);
      if (!pd) { keep(k, had[k]); return; }
      if (hasOwn(params, k)) return;
      const r = safeFxParam(pd, had[k]);
      if (r.keep) params[k] = r.value;
    });
    return n ? out : null;
  }
  function sanitizeEffects(l) {
    const seenMarkers = new Set();
    if (l && l.type !== 'camera' && l.motionBlur && typeof l.motionBlur === 'object' && l.motionBlur.enabled) {
      const mb = l.motionBlur;
      if (!Array.isArray(l.effects)) l.effects = [];
      if (!l.effects.some(e => e && e.type === 'objectblur')) {
        const sh = typeof mb.shutter === 'number' && isFinite(mb.shutter) ? Math.max(0, Math.min(12, mb.shutter)) : 0.5;
        const sa = typeof mb.samples === 'number' && isFinite(mb.samples) ? Math.max(2, Math.min(48, Math.round(mb.samples))) : 8;
        l.effects.unshift({ type: 'objectblur', enabled: true, params: { shutter: sh, samples: sa } });
      }
      delete l.motionBlur;
    }
    if (Array.isArray(l.captions)) {
      const WB = clipTimeBound();
      const timed = c => c && typeof c === 'object' && isFinite(parseFloat(c.start)) && isFinite(parseFloat(c.end));
      if (!l.captions.every(timed)) l.captions = l.captions.filter(timed);
      l.captions.forEach(c => {
        ['start', 'end'].forEach(k => { if (typeof c[k] !== 'number') c[k] = parseFloat(c[k]); });
        if (c.words != null && !(Array.isArray(c.words) && c.words.length <= 5000 && c.words.every(v => typeof v === 'number' && isFinite(v) && v >= 0 && v <= WB))) delete c.words;
        if (c.effects == null && c.fxLater == null) return;
        sanitizeEffects(c);
      });
    }
    if (l.effects != null && !Array.isArray(l.effects)) delete l.effects;
    if (l.fxLater != null && l.effects == null) l.effects = [];
    if (l.effects == null) return;
    if (!FM.fxRegistry || typeof FM.fxRegistry.get !== 'function') return;
    const sane = (f, depth) => {
      if (!f || typeof f !== 'object' || typeof f.type !== 'string') return null;
      if (FM.fxRegistry.migrate) f = FM.fxRegistry.migrate(f);
      const container = f.type === FM.FX_CONTAINER && Array.isArray(f.effects);
      if (container && depth > 0) return null;
      if (f.type === 'penmask') {
        if (depth > 0) return null;
        const id = (typeof f.maskId === 'string' && f.maskId && f.maskId.length <= 64) ? f.maskId : '';
        if (!id || !Array.isArray(l.masks) || !l.masks.some(m => m && m.id === id) || seenMarkers.has(id)) return null;
        seenMarkers.add(id);
        return keepUid(f, { type: 'penmask', maskId: id });
      }

      const reg = FM.fxRegistry.get(f.type);
      if (!container && (!reg || typeof reg !== 'object' || reg.type !== f.type)) return null;
      const src = (f.params && typeof f.params === 'object') ? f.params : {};
      const params = {};
      ((reg && reg.params) || []).forEach(pd => {
        if (!pd || typeof pd.key !== 'string') return;
        if (!hasOwn(src, pd.key)) return;
        const r = safeFxParam(pd, src[pd.key]);
        if (r.keep) params[pd.key] = r.value;
      });
      const later = laterParams(f, reg, params);
      const out = keepUid(f, { type: f.type, enabled: f.enabled !== false, params: params });
      if (later) out.later = later;
      if (f.sm === 1 && f.type === 'levels' && typeof f.match === 'string' && f.match && f.match.length <= 64) out.match = f.match;
      if (f.sm === 1 && (f.smw === 'start' || f.smw === 'end')) out.smw = f.smw;
      if (f.sm === 1) out.sm = 1;
      if (container) {
        const box = { effects: f.effects, fxLater: f.fxLater };
        out.effects = splitLater(box, FX_CHILD_MAX).slice(0, FX_CHILD_MAX).map(c => sane(c, depth + 1)).filter(Boolean);
        if (box.fxLater) out.fxLater = box.fxLater;
        if (typeof f.name === 'string' && f.name && f.name.length <= 64) out.name = f.name;
        if (typeof f.fid === 'string' && f.fid.length <= 64 && /^[A-Za-z0-9_-]+$/.test(f.fid)) out.fid = f.fid;
      }
      if (f.iq === 1 && f.type === 'unsharpmask') out.iq = 1;
      return out;
    };
    l.effects = splitLater(l, FX_MAX).slice(0, FX_MAX).map(f => sane(f, 0)).filter(Boolean);
  }
  const FILL_IMAGE_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
  function safeFillImage(v) { return typeof v === 'string' && FILL_IMAGE_RE.test(v); }
  FM.storage._safeFillImage = safeFillImage;
  FM.storage._safePaint = safePaint;
  FM.storage._safeColor = safeColor;
  function sanitizeShapeSets(l) {
    if (l.shp === undefined || !FM.shapeKinds) return;
    const K = l.type === 'shape' && typeof l.shape === 'string' ? FM.shapeKinds[l.shape] : null, own = l.shp;
    if (!K || !own || typeof own !== 'object' || Array.isArray(own)) { delete l.shp; return; }
    const out = {};
    Object.keys(own).forEach(k => { const s = K.sets.find(x => x.key === k); if (!s) return; const v = numOrKf(own[k], s.min, s.max, null, true); if (v != null) out[k] = v; });
    l.shp = out;
  }
  function sanitizeShapeTurns(l) {
    if (l.soft !== undefined) { const v = l.type === 'shape' ? numOrKf(l.soft, 0, 1, null, true) : null; if (v == null) delete l.soft; else l.soft = v; }
    if (l.turns === undefined || !FM.shapeTurn) return;
    const T = l.turns, into = l.type === 'shape' && T && typeof T === 'object' && Array.isArray(T.into) ? T.into.slice(0, FM.shapeTurn.MOST).map(FM.shapeTurn.clean).filter(Boolean) : [];
    if (!into.length) { delete l.turns; return; }
    const at = numOrKf(T.at, 0, into.length, 0, true); l.turns = { into: into, at: at == null ? 0 : at };
  }
  function sanitizeWords(l) {
    const is = o => !!o && typeof o === 'object' && !Array.isArray(o), fit = r => is(r) && Number.isInteger(r.a) && Number.isInteger(r.b) && r.a >= 0 && r.b > r.a;
    const bare = o => { for (const k in o) if (o[k] !== null && typeof o[k] === 'object') delete o[k]; };
    if (l.looks !== undefined) {
      const L = l.looks;
      if (l.type !== 'text' || !is(L) || !Array.isArray(L.at) || (L.of !== undefined && typeof L.of !== 'string')) delete l.looks;
      else {
        if (L.at.length > 4000 || !L.at.every(fit)) L.at = L.at.filter(fit).slice(0, 4000);
        L.at.forEach(r => { boundPaint(r, 'color'); bare(r); });
        if (!L.at.length) delete l.looks;
      }
    }
    if (l.box !== undefined) { if (!is(l.box)) delete l.box; else { boundPaint(l.box, 'color'); bare(l.box); } }
    if (is(l.textAnim) && l.textAnim.out !== undefined) { if (!is(l.textAnim.out)) delete l.textAnim.out; else bare(l.textAnim.out); }
  }
  function sanitizeUnsafeValues(l) {
    if (!l) return;
    if (l.beat !== undefined && FM.beat) FM.beat.clean(l);
    if (l.type === 'null' && FM.lead) FM.lead.clean(l);
    sanitizeShapeSets(l); sanitizeShapeTurns(l); sanitizeWords(l);
    const tr = l.transform;
    if (!tr || typeof tr !== 'object' || Array.isArray(tr) ||
        (Object.getPrototypeOf(tr) !== Object.prototype && Object.getPrototypeOf(tr) !== null)) {
      l.transform = FM.makeLayer(typeof l.type === 'string' && l.type ? l.type : 'shape').transform;
    }
    if (l.fillImage != null && !safeFillImage(l.fillImage)) delete l.fillImage;
    if (l.labelColor != null && !safeColor(l.labelColor)) delete l.labelColor;
    if (l.clipColor != null && !safeColor(l.clipColor)) delete l.clipColor;
    boundPaint(l, 'fill'); boundPaint(l, 'color');
    if (l.clipColorSet != null) l.clipColorSet = !!l.clipColorSet;
    const gradient = l.fillGradient;
    if (!gradient || typeof gradient !== 'object' || Array.isArray(gradient) ||
        (Object.getPrototypeOf(gradient) !== Object.prototype && Object.getPrototypeOf(gradient) !== null)) delete l.fillGradient;
    if (l.fillGradient) {
      if (l.fillGradient.c0 != null && !safeColor(l.fillGradient.c0)) l.fillGradient.c0 = '#3a7bd5';
      if (l.fillGradient.c1 != null && !safeColor(l.fillGradient.c1)) l.fillGradient.c1 = '#0a0c10';
      l.fillGradient.angle = Math.max(0, Math.min(360, +l.fillGradient.angle || 0));
      if (['linear', 'radial', 'angular'].indexOf(l.fillGradient.type) < 0) l.fillGradient.type = 'linear';
    }
    boundLayerSizes(l);
    sanitizeSmLayer(l);
  }
  FM.storage_sanitizeUnsafeValues = sanitizeUnsafeValues;
  const SM_FLAGS = ['main', 'stay', 'tail', 'twin', 'muteByMode', 'unit', 'whole', 'look', 'bg', 'fxl', 'kf', 'over'];
  function smPlain(v, depth) {
    if (v === null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return isFinite(v);
    if (typeof v === 'string') return v.length <= 200;
    if (typeof v !== 'object' || depth >= 3) return false;
    const ks = Object.keys(v);
    if (ks.length > 24) return false;
    if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) return false;
    for (let i = 0; i < ks.length; i++) {
      if (!Array.isArray(v) && (ks[i].charAt(0) === '_' || ks[i] in Object.prototype)) return false;
      if (!smPlain(v[ks[i]], depth + 1)) return false;
    }
    return true;
  }
  function smKeepUnknown(o, k) {
    if (k.charAt(0) === '_' || k in Object.prototype) return false;
    const v = o[k];
    if (!smPlain(v, 0)) return false;
    try { return JSON.stringify(v).length <= 2048; } catch (e) { return false; }
  }
  function isPlainObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype; }
  function sanitizeSmLayer(l) {
    if (!l || typeof l !== 'object') return;
    ['srcW', 'srcH'].forEach(k => { if (k in l && !(typeof l[k] === 'number' && l[k] > 0 && l[k] <= 16384)) delete l[k]; });
    if ('srcRev' in l && !(Number.isInteger(l.srcRev) && l.srcRev >= 0)) delete l.srcRev;
    if ('taken' in l && !(typeof l.taken === 'number' && isFinite(l.taken) && l.taken >= 0 && l.taken <= 8.64e15)) delete l.taken;
    if ('pick' in l) {
      const p = l.pick;
      const ok = isPlainObj(p) && typeof p.b === 'string' && p.b.length > 0 && p.b.length <= 32 && Number.isInteger(p.i) && p.i >= 0 && p.i <= 9999;
      if (!ok) delete l.pick;
      else if (Object.keys(p).length !== 2) l.pick = { b: p.b, i: p.i };
    }
    if ('trIn' in l) {
      const tq = l.trIn, ok = isPlainObj(tq) && (FM.TR_TYPES || ['crossfade', 'dipblack', 'dipwhite']).indexOf(tq.type) >= 0 && typeof tq.d === 'number' && isFinite(tq.d) && tq.d >= 0.1 && tq.d <= 3
        && (l.type === 'video' || l.type === 'image' || l.type === 'shape') && l.audioOnly !== true;
      if (!ok) delete l.trIn;
      else if (Object.keys(tq).length !== 2) l.trIn = { type: tq.type, d: tq.d };
    }
    if (!('sm' in l)) return;
    const sm = l.sm;
    if (!isPlainObj(sm)) { delete l.sm; return; }
    Object.keys(sm).forEach(k => {
      if (SM_FLAGS.indexOf(k) >= 0) { if (sm[k] !== true) delete sm[k]; }
      else if (k === 'tailEnd') { if (!(typeof sm.tailEnd === 'number' && isFinite(sm.tailEnd) && sm.tailEnd >= 0)) delete sm.tailEnd; }
      else if (k === 'wholeStart' || k === 'wholeEnd') { if (!(typeof sm[k] === 'number' && isFinite(sm[k]) && sm[k] >= 0)) delete sm[k]; }
      else if (k === 'follow') { const F = !FM.follow ? sm.follow : l.type === 'video' && l.audioOnly !== true ? FM.follow.clean(sm.follow) : null; if (F) sm.follow = F; else delete sm.follow; }
      else if (!smKeepUnknown(sm, k)) delete sm[k];
    });
    if (sm.main && (l.audioOnly === true || l.type === 'group' || (l.type === 'text' && Array.isArray(l.captions)))) delete sm.main;
    if (sm.main) { delete sm.stay; delete sm.tail; delete sm.tailEnd; delete sm.whole; }
    if (sm.bg && (sm.main || l.type !== 'image')) delete sm.bg;
    if (sm.over && sm.main) delete sm.over;
    if (sm.tail && !sm.stay) sm.stay = true;
    if (sm.whole && !sm.stay) delete sm.whole;
    if (!sm.whole) { delete sm.wholeStart; delete sm.wholeEnd; }
    if (!Object.keys(sm).length) delete l.sm;
  }
  function sanitizeSmProject(p) {
    if (!p || !('sm' in p)) return;
    const sm = p.sm;
    if (!isPlainObj(sm)) { delete p.sm; return; }
    Object.keys(sm).forEach(k => {
      const v = sm[k];
      if (k === 'v') {
        if (typeof v !== 'number' || !isFinite(v)) delete sm.v;
        else { const n = Math.max(1, Math.min(1000, Math.round(v))); if (n !== v) sm.v = n; }
      }
      else if (k === 'adopted' || k === 'muteClips' || k === 'unlinked') { if (v !== true) delete sm[k]; }
      else if (k === 'home') { if (!(typeof v === 'string' && v.length <= 32)) delete sm.home; }
      else if (k === 'mrev') { if (!(Number.isInteger(v) && v >= 0)) delete sm.mrev; }
      else if (k === 'bgBlur') { if (!(typeof v === 'number' && isFinite(v) && v > 0 && v <= 200)) delete sm.bgBlur; }
      else if (!smKeepUnknown(sm, k)) delete sm[k];
    });
    if (!Object.keys(sm).length) delete p.sm;
  }
  FM.storage._sanitizeSm = sanitizeSmLayer;
  FM.storage._sanitizeSmProject = sanitizeSmProject;
  function num(v, lo, hi, dflt) {
    if (v === null || v === undefined || v === '') return dflt;
    v = +v;
    return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
  }
  function clipTimeBound() { return 3600 + FM.LIMITS.duration; }
  function sourceTimeBound() { return FM.LIMITS.duration * FM.LIMITS.speed[1]; }
  function sanitizeTiming(l) {
    if (!l) return;
    l.start = num(l.start, -clipTimeBound(), clipTimeBound(), 0);
    l.duration = num(l.duration, 0.05, FM.LIMITS.duration, 1);
    if (l.trimStart != null && !(FM.isAnimated && FM.isAnimated(l.trimStart))) l.trimStart = num(l.trimStart, 0, sourceTimeBound(), 0);
    const SPD = FM.LIMITS.speed, VOL = FM.LIMITS.volume;
    if (l.speed != null && !(FM.isAnimated && FM.isAnimated(l.speed))) l.speed = num(l.speed, SPD[0], SPD[1], 1);
    if (l.volume != null && !(FM.isAnimated && FM.isAnimated(l.volume))) l.volume = num(l.volume, VOL[0], VOL[1], 1);
  }
  FM.storage._sanitizeTiming = sanitizeTiming;
  function sanitizeKeyframes(node, depth) {
    if (!node || typeof node !== 'object' || (depth || 0) > 8) return;
    if (Array.isArray(node.kf)) {
      const kept = node.kf.filter(function (f) {
        return f && typeof f === 'object' && isFinite(+f.t) && f.v !== null && f.v !== undefined;
      });
      kept.sort(function (a, b) { return (+a.t) - (+b.t); });
      kept.forEach(function (f) { f.t = +f.t; });
      if (!kept.length) delete node.kf;
      else node.kf = kept;
    }
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const v = node[keys[i]];
      if (v && typeof v === 'object') {
        if (Array.isArray(v)) { for (let j = 0; j < v.length; j++) sanitizeKeyframes(v[j], (depth || 0) + 1); }
        else sanitizeKeyframes(v, (depth || 0) + 1);
      }
    }
  }
  FM.storage._sanitizeKeyframes = sanitizeKeyframes;
  const TEXT_MAX = 200000;
  function fitText(v) {
    if (typeof v === 'number' && isFinite(v)) return String(v);
    return typeof v === 'string' ? (v.length > TEXT_MAX ? v.slice(0, TEXT_MAX) : v) : undefined;
  }
  function fitNumber(v, lo, hi) {
    const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() ? Number(v) : NaN);
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : undefined;
  }
  function boundLeaf(l, k, fit) {
    if (!hasOwn(l, k)) return;
    const v = l[k];
    const first = v && Array.isArray(v.kf) ? v.kf.find(f => f && typeof f === 'object' && fit(f.v) !== undefined) : null;
    const w = fit(first ? first.v : v);
    if (w === undefined) delete l[k];
    else if (w !== v) l[k] = w;
  }
  function boundLayerSizes(l) {
    if (!l || typeof l !== 'object') return;
    boundLeaf(l, 'text', fitText);
    boundLeaf(l, 'fontSize', v => fitNumber(v, 1, DIM_MAX));
    boundLeaf(l, 'shapeW', v => fitNumber(v, 1, 32768));
    boundLeaf(l, 'shapeH', v => fitNumber(v, 1, 32768));
  }

  FM.storage._boundLayerSizes = boundLayerSizes;
  function sanitizeImportedLayers(layers) {
    (layers || []).forEach(l => {
      if (!l) return;
      sanitizeKeyframes(l, 0);
      sanitizeMasks(l);
      sanitizeAudioFx(l);
      sanitizeTrimRepeater(l);
      sanitizeBehaviors(l);
      sanitizeEffects(l);
      sanitizeCamera(l);
      sanitizeUnsafeValues(l);
      sanitizeTiming(l);
    });
  }
  function hasInvalidLayerEntries(layers) {
    return layers.some(l => !l || typeof l !== 'object' || Array.isArray(l));
  }
  function hasUnsafeSceneNesting(project, layers) {
    const pending = [[project, 0, false], [layers, 0, false]], active = new WeakSet();
    while (pending.length) {
      const [node, depth, leaving] = pending.pop();
      if (!node || typeof node !== 'object') continue;
      if (leaving) { active.delete(node); continue; }
      if (depth > 64 || active.has(node)) return true;
      active.add(node);
      pending.push([node, depth, true]);
      for (const key of Object.keys(node)) {
        const child = node[key];
        if (child && typeof child === 'object') pending.push([child, depth + 1, false]);
      }
    }
    return false;
  }
  FM.storage._sanitizeEffects = sanitizeEffects;
  FM.storage._sanitizeLayers = sanitizeImportedLayers;
  FM.storage.hydrating = function () { return !!_hydrating; };
  FM.storage.hydrateRun = function () { return _hydrating; };
  FM.storage._reIdLayers = reIdLayers;
  FM.storage._clampProjectDims = clampProjectDims;
  FM.storage._sanitizeProjectFields = sanitizeProjectFields;
  function collabKey(k) {
    if (typeof k !== 'string' || k.indexOf('collab:') !== 0) throw new Error('collab storage keys must start with "collab:", got ' + k);
    return k;
  }
  FM.storage.collabPut = async function (key, val) {
    try { const db = await openDB(); const ok = await idbPut(db, collabKey(key), val); db.close(); return ok; } catch (e) { return false; }
  };
  FM.storage.collabGet = async function (key) {
    try { const db = await openDB(); const v = await idbGet(db, collabKey(key)); db.close(); return v === undefined ? null : v; } catch (e) { return null; }
  };
  FM.storage.collabDel = async function (key) {
    try { const db = await openDB(); await idbDel(db, collabKey(key)); db.close(); return true; } catch (e) { return false; }
  };
  FM.storage.collabKeys = async function (prefix) {
    const p = collabKey(prefix);
    try {
      const db = await openDB(); const ks = await idbKeys(db); db.close();
      return ks.filter(function (k) { return typeof k === 'string' && k.indexOf(p) === 0; }).sort();
    } catch (e) { return []; }
  };
  FM.storage.applyScene = async function (obj, importWarnings, cameFonts, bare) {
    if (!obj || !obj.project || typeof obj.project !== 'object' || Array.isArray(obj.project) || !Array.isArray(obj.layers) || hasInvalidLayerEntries(obj.layers)) return false;
    if (obj.layers.length > 2000) return false;
    if (hasUnsafeSceneNesting(obj.project, obj.layers)) return false;
    clampProjectDims(obj.project);
    sanitizeImportedLayers(obj.layers);
    const re = reIdLayers(obj.layers);
    if (FM.remapCommentPins) FM.remapCommentPins(obj.project, obj.layers, re.map);
    ['ofTemplate', 'ofElement', 'returnTo'].forEach(k => { try { delete obj.project[k]; } catch (e) {} });
    FM.scene.project = obj.project;
    FM.scene.layers = re.layers;
    repairAndAnnounce(FM.scene.layers, false);
    FM.scene.selectedId = (obj.selectedId && re.map[obj.selectedId]) || (re.layers[0] ? re.layers[0].id : null);
    FM.scene.selectedIds = (Array.isArray(obj.selectedIds) ? obj.selectedIds : []).map(id => re.map[id]).filter(Boolean);
    if (!FM.scene.selectedIds.length && FM.scene.selectedId) FM.scene.selectedIds = [FM.scene.selectedId];
    if (FM.fonts && obj.fonts) {
      let missingFonts = 0;
      try { missingFonts = await FM.fonts.applyEmbedded(obj.fonts, cameFonts); }
      catch (e) { missingFonts = 1; }
      if (missingFonts) {
        const warning = missingFonts + (missingFonts === 1 ? ' embedded font could' : ' embedded fonts could') + ' not be restored. Text may use a fallback font.';
        if (Array.isArray(importWarnings)) importWarnings.push(warning);
        else if (FM.toast) FM.toast(warning, 7000);
      }
    }
    const hydratedMediaIds = new Set();
    const unopened = new Map();
    if (obj.media) {
      const layerOf = new Map(re.layers.map(l => [l.id, l]));
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      let db = null;
      try {
      try { db = await openDB(); } catch (e) { db = null; }
      for (const id of Object.keys(obj.media)) {
        const md = obj.media[id], nid = re.map[id];
        if (!nid || !md || (md.kind !== 'video' && md.kind !== 'image')) continue;
        try {
          const file = await dataURLToFile(md.dataURL, md.name);
          if (!file) continue;
          const L = layerOf.get(nid), rev = (L && L.mediaRev) || 0;
          let kept = false;
          try { kept = !!db && await idbPut(db, nid, { file: file, kind: md.kind, rev: rev }, true); } catch (e) { kept = false; }
          if (kept) _stored.set(nid, rev);
          let rec = null;
          try { rec = md.kind === 'video' ? await FM.loadVideoFile(file) : await FM.loadImageFile(file); } catch (e) { rec = null; }
          if (rec) { FM.media.set(nid, rec); hydratedMediaIds.add(id); if (rec.kind === 'video' && rec.el) rec.el.addEventListener('seeked', () => { if (!FM.playing && FM.requestRender) FM.requestRender(); }); if (FM.wireVideoRepaint) FM.wireVideoRepaint(rec); }
          else unopened.set(id, kept);
        } catch (e) {
          if (!hydratedMediaIds.has(id) && !unopened.has(id) && typeof md.dataURL === 'string' && /^data:/i.test(md.dataURL)) unopened.set(id, false);
        }
      }
      } finally {
        try { if (db) db.close(); } catch (e) {}
        FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
      }
    }
    let missingMediaWarning = '';
    try {
      const want = (obj.layers || []).filter(l => l && (l.type === 'video' || l.type === 'image'));
      const blank = want.filter(l => !hydratedMediaIds.has(l.id) && !unopened.has(l.id)).map(l => l.name || l.type);
      if (bare) bare.push(...blank);
      if (blank.length) {
        const om = obj.omitted || [];
        const absent = om.filter(o => o.missing);
        const oversized = om.filter(o => !o.missing);
        const details = [];
        if (absent.length) details.push(absent.slice(0, 2).map(o => o.layer || o.file).join(', ') +
          (absent.length > 2 ? ' and more' : '') + ' not stored when saved');
        if (oversized.length) details.push(oversized.slice(0, 2).map(o => o.file).join(', ') +
          (oversized.length > 2 ? ' and more' : '') + ' too big to embed');
        missingMediaWarning = blank.length + (blank.length === 1 ? ' layer has' : ' layers have') + ' no footage in this file' +
          (details.length ? ' (' + details.join('; ') + ')' : '') +
          ': ' + blank.slice(0, 3).join(', ') + (blank.length > 3 ? ' and more' : '') +
          '. Use Replace media… on ' + (blank.length === 1 ? 'it' : 'each') + ', or restore from a full backup.';
      }
      const shut = want.filter(l => unopened.has(l.id));
      if (shut.length) {
        const names = ls => ls.slice(0, 3).map(l => l.name || l.type).join(', ') + (ls.length > 3 ? ' and more' : '');
        const clips = n => n + (n === 1 ? ' clip in this file' : ' clips in this file') + ' could not be opened on this device';
        const keptL = shut.filter(l => unopened.get(l.id) === true);
        const lostL = shut.filter(l => unopened.get(l.id) !== true);
        if (bare) bare.push(...lostL.map(l => l.name || l.type));
        const notes = [];
        if (keptL.length) notes.push(clips(keptL.length) + ', and ' + (keptL.length === 1 ? 'its' : 'their') + ' footage is kept with the project: ' + names(keptL) + '.');
        if (lostL.length) notes.push(clips(lostL.length) + ', and ' + (lostL.length === 1 ? 'its' : 'their') + ' footage could not be kept here. Keep the file: ' + names(lostL) + '.');
        missingMediaWarning += (missingMediaWarning ? ' ' : '') + notes.join(' ');
      }
    } catch (e) {}
    const missingFonts = Array.isArray(obj.omittedFonts) ? obj.omittedFonts.slice(0, 100).filter(f => f && typeof f === 'object') : [];
    const missingContentWarning = missingMediaWarning +
      (missingMediaWarning && missingFonts.length ? ' ' : '') +
      (missingFonts.length ? 'This file is also missing ' + omittedFontSummary(missingFonts) + '. Text may use a fallback font.' : '');
    if (missingContentWarning) {
      if (Array.isArray(importWarnings)) importWarnings.push(missingContentWarning);
      else if (FM.toast) FM.toast(missingContentWarning, 12000);
    }
    const waits = laterSaid(FM.scene.layers);
    if (waits) { if (Array.isArray(importWarnings)) importWarnings.push(waits); else if (!missingContentWarning && FM.toast) FM.toast(waits, 8000); }

    if (FM.resizeCanvas) FM.resizeCanvas();
    if (FM.refreshAll) FM.refreshAll();
    if (FM.seekVideosToTime) FM.seekVideosToTime();
    if (FM.requestRender) FM.requestRender();
    return true;
  };
  function watchOnlyRefusal(pid) {
    if (!(FM.collab && FM.collab.watchOnly && FM.collab.watchOnly(pid))) return false;
    if (FM.ask) {
      try { FM.ask({ title: 'Exporting is turned off', ok: 'OK', single: true, message: 'The owner of this project has turned off exporting for viewers and commenters, so its project file can’t be saved on this device. You can still watch it here.' }); } catch (e) {}
    }
    return true;
  }
  FM.storage.exportFile = async function () {
    if (watchOnlyRefusal(tabId())) return false;
    let db = null;
    try {
      saveProjectFile(await serializeWith(FM.scene, async function (layerId) {
        const m = FM.media.get(layerId);
        if (m && m.file) return m;
        try { if (!db) db = await openDB(); return (await idbGetMedia(db, layerId)) || m || null; } catch (e) { return m || null; }
      }));
    } finally { try { if (db) db.close(); } catch (e) {} }
  };
  FM.storage.exportProjectFile = async function (projectId) {
    if (watchOnlyRefusal(projectId || null)) return true;
    if (!projectId || projectId === tabId()) {
      await hydrateSceneMedia({ onlyMissing: true });
      await FM.storage.exportFile();
      return true;
    }
    const doc = await docNow(projectId);
    if (!doc || !doc.project) return false;
    const scene = JSON.parse(JSON.stringify(doc));
    clampProjectDims(scene.project);
    scene.layers = realLayers(scene);
    scene.layers.forEach(l => { sanitizeMasks(l); sanitizeEffects(l); sanitizeUnsafeValues(l); });
    const live = new Set(scene.layers.map(l => l.id));
    scene.selectedIds = (Array.isArray(scene.selectedIds) ? scene.selectedIds : (scene.selectedId ? [scene.selectedId] : [])).filter(id => live.has(id));
    const card = ((FM.projects && FM.projects.list()) || []).find(p => p.id === projectId);
    if (card && card.name) scene.project.name = card.name;
    let db = null;
    try { db = await openDB(); } catch (e) { db = null; }
    try {
      saveProjectFile(await serializeWith(scene, async function (layerId) {
        if (!db) return null;
        try { return await idbGetMedia(db, layerId); } catch (e) { return null; }
      }));
    } finally { try { if (db) db.close(); } catch (e) {} }
    return true;
  };
  function safeFileName(name, fallback) {
    const clean = String(name || '').replace(/[\\/:*?"<>|\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
    return Array.from(clean).slice(0, 80).join('').replace(/[\s.]+$/g, '') || fallback;
  }
  FM.storage._safeFileName = safeFileName;
  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  FM.storage.saveUnreadableCopy = function (id) {
    let raw = null;
    try { raw = localStorage.getItem('fm.unreadable.' + id); if (raw == null) raw = localStorage.getItem('fm.proj.' + id); } catch (e) { raw = null; }
    if (raw == null || raw === '') return false;
    const card = ((FM.projects && FM.projects.list()) || []).find(p => p && p.id === id);
    const base = String((card && card.name) || '').replace(/\s*\(unreadable\)\s*$/i, '');
    const name = safeFileName(base, 'project');
    downloadBlob(new Blob([raw], { type: 'text/plain' }), name + ' (unreadable copy).txt');
    if (FM.toast) FM.toast('Copy saved', 2400);
    return true;
  };
  function saveProjectFile(obj) {
    const name = safeFileName(obj.project && obj.project.name, 'project');
    downloadBlob(new Blob([JSON.stringify(obj, FM.jsonReplacer)], { type: 'application/json' }), name + '.fmotion.json');
    const miss = obj.omitted || [];
    const fontMiss = Array.isArray(obj.omittedFonts) ? obj.omittedFonts : [];
    const fontNote = fontMiss.length ? 'WITHOUT ' + omittedFontSummary(fontMiss) + '. Text may use a fallback on another device.' : '';
    if (!miss.length) { if (FM.toast) FM.toast(fontMiss.length ? 'Project file saved ' + fontNote : 'Project file saved', fontMiss.length ? 12000 : undefined); return; }
    const absent = miss.filter(m => m.missing);
    if (absent.length) {
      const names = absent.concat(miss.filter(m => !m.missing)).slice(0, 2).map(m =>
        m.missing ? m.layer + ' (not stored)' : m.file + ' (' + m.mb + ' MB, too big)').join(', ');
      const large = miss.length - absent.length;
      if (FM.toast) FM.toast('Project file saved WITHOUT ' + miss.length + (miss.length === 1 ? ' media file: ' : ' media files: ') +
        names + (miss.length > 2 ? ' and more' : '') + '. ' + absent.length +
        (absent.length === 1 ? ' source file is' : ' source files are') + ' no longer stored on this device. Re-import or replace missing media before relying on this file.' +
        (large ? ' Use Settings → Back up every project to keep oversized clips.' : '') + (fontNote ? ' Also ' + fontNote : ''), 12000);
      return;
    }
    const names = miss.slice(0, 2).map(m => m.file + ' (' + m.mb + ' MB)').join(', ');
    const many = miss.length > 1;
    if (FM.toast) FM.toast('Project file saved WITHOUT ' + miss.length + (many ? ' clips: ' : ' clip: ') +
      names + (miss.length > 2 ? ' and more' : '') + (many ? ' are' : ' is') +
      ' too big to fit in a project file. Use Settings → Back up every project to keep the footage.' + (fontNote ? ' Also ' + fontNote : ''), 12000);
  }
  FM.storage._backupEmbedLimit = 96 * 1024 * 1024;
  FM.storage.buildBackup = async function (onProgress) {
    const idx = (FM.projects && FM.projects.list()) || [];
    const projects = [], skippedProjects = [], skippedMedia = [], skippedFonts = [];
    let drafts = 0;
    for (let i = 0; i < idx.length; i++) {
      const p = idx[i];
      if (onProgress) { try { onProgress(i + 1, idx.length, p.name || 'Untitled'); } catch (e) {} }
      let got = null;
      try { got = await packFromProject(p.id, true); } catch (e) { got = null; }
      if (!got || !got.pack) { skippedProjects.push(p.name || p.id); continue; }
      const pack = got.pack, media = {};
      for (const lid in pack.media) {
        const rec = pack.media[lid];
        if (!rec || !rec.file) continue;
        if (rec.file.size > FM.storage._backupEmbedLimit) {
          skippedMedia.push({ project: p.name || 'Untitled', file: rec.file.name || 'a clip', mb: Math.round(rec.file.size / 1048576) });
          continue;
        }
        const durl = await fileToDataURL(rec.file);
        if (durl) media[lid] = { kind: rec.kind, name: rec.file.name, dataURL: durl };
        else skippedMedia.push({ project: p.name || 'Untitled', file: rec.file.name || 'a clip', mb: Math.round(rec.file.size / 1048576) });
      }
      for (const l of pack.layers || []) {
        if (!l || (l.type !== 'video' && l.type !== 'image')) continue;
        const has = pack.media[l.id];
        if (has && has.file) continue;
        const nm = l.name || (l.type === 'video' ? 'a clip' : 'a photo');
        skippedMedia.push({ project: p.name || 'Untitled', layer: nm, file: nm, mb: 0, missing: true });
      }
      const project = Object.assign({}, pack.project, { name: p.name || pack.project.name || 'Untitled' });
      const fontPack = await embedFonts(pack.layers, FM.storage._backupEmbedLimit);
      fontPack.omitted.forEach(f => skippedFonts.push(Object.assign({ project: project.name }, f)));
      const entry = { app: 'freemotion', v: 1, project: project, layers: pack.layers, media: media, fonts: fontPack.fonts, omittedFonts: fontPack.omitted };
      if (p.elementDraft) entry.draft = 'element';
      else if (p.templateDraft) entry.draft = 'template';
      if (entry.draft) drafts++;
      projects.push(entry);
    }
    return {
      app: 'freemotion', backup: 1, v: 1,
      projects: projects,
      notIncluded: { projects: skippedProjects, media: skippedMedia, fonts: skippedFonts },
      count: projects.length,
      drafts: drafts,
    };
  };
  FM.storage._backupLeftOut = function (o) {
    const left = (o && o.notIncluded && o.notIncluded.projects) || [];
    return left.length ? left.length + (left.length === 1 ? ' project is' : ' projects are') + ' not in this backup: ' + left.slice(0, 3).map(n => '“' + n + '”').join(', ') + (left.length > 3 ? ' and more' : '') + '.' : '';
  };
  FM.storage.backupAll = async function (onProgress) {
    const obj = await FM.storage.buildBackup(onProgress);
    if (!obj.count) return { ok: false, reason: FM.storage._backupLeftOut(obj) || 'There are no projects to back up yet.', report: obj };
    let blob;
    try { blob = new Blob([JSON.stringify(obj, FM.jsonReplacer)], { type: 'application/json' }); }
    catch (e) {
      return { ok: false, reason: 'That is too much to put in one file. Back up a few projects at a time, or shorten the longest ones.', report: obj };
    }
    const stamp = FM.storage._backupStamp ? FM.storage._backupStamp() : 'backup';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'FreeMotion-' + stamp + '.fmbackup.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, count: obj.count, drafts: obj.drafts || 0, notIncluded: obj.notIncluded, bytes: blob.size, report: obj };
  };
  FM.storage._backupStamp = function () {
    const d = new Date();
    const two = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  };
  FM.storage.restoreBackup = async function (obj, onProgress) {
    if (!obj || obj.app !== 'freemotion' || !obj.backup || !Array.isArray(obj.projects)) {
      return { ok: false, reason: 'That is not a FreeMotion backup file.' };
    }
    FM._importing = (FM._importing || 0) + 1;
    try {
    const wasOn = tabId();
    if (FM.projects && FM.projects.confirmLeave && !(await FM.projects.confirmLeave())) {
      return { ok: false, reason: 'Nothing was restored: storage is full and your open project is not saved, so it was kept on screen.' };
    }
    let restored = 0, drafts = 0; const failed = [], bare = [], hits = _quotaHits;
    for (let i = 0; i < obj.projects.length; i++) {
      const one = obj.projects[i];
      const nm = (one && one.project && one.project.name) || 'Untitled';
      if (onProgress) { try { onProgress(i + 1, obj.projects.length, nm); } catch (e) {} }
      const draft = one && (one.draft === 'element' || one.draft === 'template') ? one.draft : null;
      let ok = false; const clips = [];
      try { ok = await FM.storage.importObject(one, null, { quiet: true, draft: draft, confirmed: true, bare: clips }); } catch (e) { ok = false; }
      if (ok) { restored++; if (draft) drafts++; if (clips.length) bare.push(nm); } else failed.push(nm);
    }
    if (FM.projects && tabId() !== wasOn) {
      const back = (wasOn && FM.projects.list().some(p => p.id === wasOn)) ? wasOn : null;
      try { await FM.projects.open(back, { confirmed: true }); } catch (e) {}
    }
    const out = { ok: restored > 0, restored: restored, drafts: drafts, failed: failed, bare: bare, full: _quotaHits !== hits, total: obj.projects.length };
    if (!restored && out.full) out.reason = 'Nothing was restored: storage is full. Delete a project you no longer need, then try again.';
    return out;
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  };
  FM.storage.sceneFileProblem = function (obj) {
    if (!obj || typeof obj !== 'object') return 'That file is not a FreeMotion project.';
    if (obj.app !== 'freemotion') return 'That is not a FreeMotion project file.';
    if (!obj.project) return 'That project file is missing its canvas settings. It may be truncated or only half-downloaded.';
    if (typeof obj.project !== 'object' || Array.isArray(obj.project)) return 'That project file has invalid canvas settings. It may be corrupt or only half-downloaded.';
    if (!Array.isArray(obj.layers)) return 'That project file has no layers list. It may be truncated or only half-downloaded.';
    if (obj.layers.length > 2000) return 'That project has ' + obj.layers.length + ' layers, which is more than FreeMotion will open.';
    if (hasInvalidLayerEntries(obj.layers)) return 'That project file has an invalid layer. It may be corrupt or only half-downloaded.';
    if (hasUnsafeSceneNesting(obj.project, obj.layers)) return 'That project file is nested too deeply to open safely.';
    return null;
  };
  FM.storage.importObject = async function (obj, onDone, opts) {
    const problem = FM.storage.sceneFileProblem(obj);
    if (problem) { if (FM.toast) FM.toast(problem, 5000); return false; }
    FM._importing = (FM._importing || 0) + 1;
    try {
    const kind = opts && opts.draft;
    const was = FM.storage.openProjectId ? FM.storage.openProjectId() : null; let made = null;
    if (FM.projects) {
      const pid = made = await FM.projects.create(Object.assign({ name: (obj.project && obj.project.name ? obj.project.name : 'Imported project'), width: obj.project && obj.project.width, height: obj.project && obj.project.height },
        kind === 'element' ? { elementDraft: true } : kind === 'template' ? { templateDraft: true } : {}, opts && opts.confirmed ? { confirmed: true } : {}));
      if (!pid) return false;
      _taking = made;
    }
    const importWarnings = [], fonts = [], bare = (opts && opts.bare) || null;
    const takeBack = async () => {
      if (made) {
        try { await FM.projects.open(was, { confirmed: true, landing: true }); } catch (e) {}
        try { await FM.projects.remove(made); } catch (e) {}
      }
      for (const id of fonts) try { await FM.fonts.remove(id); } catch (e) {}
    };
    let ok = false;
    try { ok = await FM.storage.applyScene(obj, importWarnings, fonts, bare); }
    catch (e) { if (FM.reportError) { try { FM.reportError('importing a project file', e); } catch (x) {} } }
    if (!ok) {
      await takeBack();
      if (FM.toast) FM.toast('That project file could not be opened.', 5000);
      return false;
    }
    if (FM.history) FM.history.reset();
    FM.storage.markDirty();
    const refused = async () => tabId() === made && !FM.storage.flushSync() && (await onlyHere());
    if (made && (await refused()) && (await refused())) {
      const clips = FM.scene.layers.map(l => l && l.id).filter(Boolean);
      await takeBack();
      for (const id of clips) await FM.storage.removeMedia(id);
      if (FM.toast && !(opts && opts.quiet)) FM.toast('Storage full: no room for “' + cardName(obj.project.name, 'that project') + '”, so it was not imported. Delete a project you no longer need, then try again.', 6000);
      return false;
    }
    const saving = FM.storage.save();
    if (FM.projects) FM.projects.touchCurrent(true);
    if (bare) { await saving; unlandedFiles().forEach(f => bare.push(f.name)); }
    if (FM.toast && !(opts && opts.quiet)) FM.toast(importWarnings.length ? 'Project imported. ' + importWarnings.join(' ') : 'Project imported', importWarnings.length ? 12000 : undefined);
    if (onDone) onDone();
    return true;
    } finally { _taking = null; FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  };
  const LARGE_READ_BYTES = 96 * 1024 * 1024;
  FM.storage.IMPORT_CANCELLED = Object.freeze({ cancelled: true });
  FM.storage.readImportFile = async function (file) {
    if (file.size > LARGE_READ_BYTES) {
      const ok = await FM.ask({ title: 'Open a large file?',
        message: 'This file is ' + (file.size / 1048576).toFixed(1) + ' MB. Reading it may take a while or fail on a phone. Continue?',
        ok: 'Continue', cancel: 'Cancel' });
      if (!ok) return FM.storage.IMPORT_CANCELLED;
    }
    return JSON.parse(await file.text());
  };

  FM.storage.importFile = function (onDone) {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json'; input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0]; input.remove();
      if (!file) return;
      FM._importing = (FM._importing || 0) + 1;
      try {
        let obj = null;
        try { obj = await FM.storage.readImportFile(file); if (obj === FM.storage.IMPORT_CANCELLED) return; }
        catch (e) { if (FM.toast) FM.toast('That file is not readable as a project. It may be truncated.', 5000); return; }
        await FM.storage.importParsed(obj, onDone);
      } catch (e) { if (FM.toast) FM.toast('Could not read that project file'); }
      finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
    });
    document.body.appendChild(input); input.click();
  };
  FM.storage.importParsed = async function (obj, onDone) {
    if (obj && typeof obj === 'object' && (obj.kind === 'template' || obj.kind === 'element')) return FM.storage.importLibraryObject(obj);
    return FM.storage.importObject(obj, onDone);
  };
  FM.storage.importLibraryObject = async function (obj) {
    const kind = obj && obj.kind === 'element' ? 'element' : 'template';
    const store = kind === 'element' ? FM.elements : FM.templates;
    const r = await store.importObject(obj);
    if (!r || !r.id) { if (FM.toast) FM.toast((r && r.why) || ('That ' + kind + ' file could not be added.'), 5000); return false; }
    const tab = kind === 'element' ? 'Elements' : 'Templates';
    if (FM.toast) FM.toast('Added the ' + kind + ' “' + r.name + '” to ' + tab + (r.notes && r.notes.length ? ', but ' + r.notes.join(', and ') + '.' : ''), r.notes && r.notes.length ? 9000 : 3600);
    if (FM.home && FM.home.showTab) FM.home.showTab(kind === 'element' ? 'elements' : 'templates');
    return r.id;
  };
  function reIdLayers(layers) {
    const map = Object.create(null), used = Object.create(null);
    const out = realLayers({ layers: JSON.parse(JSON.stringify(layers, FM.jsonReplacer)) });
    sanitizeImportedLayers(out);
    out.forEach(l => { let id = newId('l'), hit = false; if (FM.hitKind) FM.eachRefFx(l, e => { if (e.type === 'hit') hit = true; }); for (let i = 0; i < 4000 && (used[id] || (hit && FM.hitKind(id) !== FM.hitKind(l.id))); i++) id = newId('l'); used[id] = 1; map[l.id] = id; l.id = id; });
    moveRefs(out, map);
    if (FM.repairParentCycles) FM.repairParentCycles(out);
    return { layers: out, map };
  }
  function landPack(layers) {
    if (FM.fullEditor && FM.fullEditor()) layers.slice().reverse().forEach(l => FM.insertLayer(l));
    else FM.scene.layers = layers.concat(FM.scene.layers);
  }
  function moveRefs(out, map) {
    out.forEach(l => { if (l.parent) l.parent = map[l.parent] || null; });
    const lin = Object.create(null);
    out.forEach(l => { if (l.splitOf) { if (!lin[l.splitOf]) lin[l.splitOf] = l.id; l.splitOf = lin[l.splitOf]; } });
    out.forEach(l => { if (Array.isArray(l.behaviors)) l.behaviors.forEach(b => { if (b && b.params) {
      if (b.params.targetId) b.params.targetId = map[b.params.targetId] || '';
      if (b.params.sourceId) b.params.sourceId = map[b.params.sourceId] || '';
    } }); });
    out.forEach(l => {
      FM.eachRefFx(l, fx => {
        FM.eachFxRef(fx, (k, v) => { fx.params[k] = map[v] || ''; });
        if (typeof fx.match === 'string' && map[fx.match]) fx.match = map[fx.match];
      });
      if (l.karaokeOf) l.karaokeOf = map[l.karaokeOf] || null;
      if (FM.film) FM.film.renamed(l, id => map[id] || '');
    });
    const renamed = (o, deep) => { if (o && typeof o === 'object' && deep < 12) Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string') { if (map[v]) o[k] = map[v]; } else renamed(v, deep + 1); }); };
    const waiting = b => {
      if (!b) return;
      renamed(b.fxLater, 0);
      (Array.isArray(b.effects) ? b.effects : []).forEach(f => { if (f) { renamed(f.later, 0); if (Array.isArray(f.effects)) waiting(f); } });
      (Array.isArray(b.captions) ? b.captions : []).forEach(waiting);
    };
    out.forEach(waiting);
  }
  FM.storage._moveRefs = moveRefs;
  FM.storage._reIdLayers = reIdLayers;
  function packLayers(layers) {
    const media = {};
    layers.forEach(l => {
      const m = FM.media.get(l.id);
      if (m && m.file) media[l.id] = { file: m.file, kind: m.kind };
    });
    return { layers: JSON.parse(JSON.stringify(layers, FM.jsonReplacer)), media: media };
  }
  async function hydratePack(layers, media, idMap, packKey) {
    FM._mediaBusy = (FM._mediaBusy || 0) + 1;
    let db = null;
    try { db = await openDB(); } catch (e) {}
    for (const oldId of Object.keys(media || {})) {
      const newLayerId = idMap[oldId];
      const md = media[oldId];
      if (!newLayerId || !md || !md.file) continue;
      const L = (layers || []).find(l => l && l.id === newLayerId);
      try { if (db) await idbPut(db, newLayerId, { file: md.file, kind: md.kind, rev: (L && L.mediaRev) || 0 }); } catch (e) {}
      try {
        const rec = md.kind === 'video' ? await FM.loadVideoFile(md.file) : await FM.loadImageFile(md.file);
        if (typeof packKey === 'string' && packKey) rec.fileKey = packKey;
        FM.media.set(newLayerId, rec);
        if (rec.kind === 'video' && rec.el) rec.el.addEventListener('seeked', () => { if (!FM.playing && FM.requestRender) FM.requestRender(); });
        if (FM.wireVideoRepaint) FM.wireVideoRepaint(rec);
      } catch (e) { }
    }
    if (db) db.close();
    FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
  }
  function makeThumb() {
    if (sceneMediaReleased()) return null;
    try {
      const P = FM.scene.project;
      const s = Math.min(360 / P.width, 360 / P.height, 1);
      const tw = Math.max(2, Math.round(P.width * s)), th = Math.max(2, Math.round(P.height * s));
      const rs = Math.min(1, 2 * s);
      let src = document.createElement('canvas');
      if (rs < 1) {
        src.width = Math.max(2, Math.round(P.width * rs));
        src.height = Math.max(2, Math.floor(P.height * (src.width / P.width) + 1e-6));
      } else { src.width = P.width; src.height = P.height; }
      const isoWas = FM.isolate;
      const cropHeld = (FM.scene.layers || []).filter(l => l && l._cropEditing);
      const pvWas = FM._fxPreview, cmpWas = FM._fxCompare;
      FM.isolate = null;
      FM._fxPreview = null; FM._fxCompare = null;
      cropHeld.forEach(l => { l._cropEditing = false; });
      try { FM.renderScene(src.getContext('2d'), FM.scene, FM._endInstantTime ? FM._endInstantTime(FM.scene, FM.time) : FM.time); }
      finally { FM.isolate = isoWas; FM._fxPreview = pvWas; FM._fxCompare = cmpWas; cropHeld.forEach(l => { l._cropEditing = true; }); }
      while (src.width >= tw * 2) {
        const half = document.createElement('canvas');
        half.width = Math.max(tw, Math.round(src.width / 2)); half.height = Math.max(th, Math.round(src.height / 2));
        const hg = half.getContext('2d'); hg.imageSmoothingQuality = 'high';
        hg.drawImage(src, 0, 0, half.width, half.height);
        src = half;
      }
      const c = document.createElement('canvas');
      c.width = tw; c.height = th;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, tw, th);
      return c.toDataURL('image/jpeg', 0.8);
    } catch (e) { return null; }
  }
  function liveThumbOf(id) {
    if (!id || id !== tabId()) return null;
    if (FM.scene && FM.scene.project && FM.scene.project.thumbPinned) return null;
    return makeThumb();
  }
  function pickThumbTime(layers) {
    const visibleAt = (t) => layers.reduce((n, l) => n + (!FM.isLayerVisibleAt || FM.isLayerVisibleAt(l, t) ? 1 : 0), 0);
    const now = Math.max(0, FM.time || 0);
    let bestT = now, bestN = visibleAt(now);
    if (bestN === layers.length) return now;
    layers.forEach(l => {
      const st = Math.max(0, +l.start || 0), du = Math.max(0, +l.duration || 0);
      [st + Math.min(0.05, du / 2), st + du / 2, st + Math.max(0, du - 0.05)].forEach(t => {
        if (!isFinite(t) || t < 0) return;
        const n = visibleAt(t);
        if (n > bestN) { bestN = n; bestT = t; }
      });
    });
    return bestT;
  }
  FM._pickThumbTime = pickThumbTime;
  function makeLayerThumb(layers) {
    try {
      if (!layers || !layers.length || !FM.renderScene) return null;
      const P = FM.scene.project;
      const mini = { project: P, layers: layers };
      let src = document.createElement('canvas'); src.width = P.width; src.height = P.height;
      FM.renderScene(src.getContext('2d'), mini, pickThumbTime(layers));
      const s = Math.min(360 / P.width, 360 / P.height, 1);
      const tw = Math.max(2, Math.round(P.width * s)), th = Math.max(2, Math.round(P.height * s));
      while (src.width >= tw * 2) {
        const half = document.createElement('canvas');
        half.width = Math.max(tw, Math.round(src.width / 2)); half.height = Math.max(th, Math.round(src.height / 2));
        const hg = half.getContext('2d'); hg.imageSmoothingQuality = 'high';
        hg.drawImage(src, 0, 0, half.width, half.height);
        src = half;
      }
      const c = document.createElement('canvas');
      c.width = tw; c.height = th;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, tw, th);
      try {
        const px = g.getImageData(0, 0, tw, th).data;
        let brightest = 0;
        for (let i = 0; i < px.length; i += 4) {
          const v = px[i] > px[i + 1] ? (px[i] > px[i + 2] ? px[i] : px[i + 2]) : (px[i + 1] > px[i + 2] ? px[i + 1] : px[i + 2]);
          if (v > brightest) { brightest = v; if (brightest > 12) break; }
        }
        if (brightest <= 12) return null;
      } catch (e) { }
      return c.toDataURL('image/jpeg', 0.8);
    } catch (e) { return null; }
  }
  FM._makeLayerThumb = makeLayerThumb;
  const _thumbCache = new Map();
  function putThumb(id, url) { _thumbCache.set(id, url); openDB().then(db => idbPut(db, 'thumb:' + id, url).then(() => db.close())).catch(() => {}); }
  function delThumb(db, id) { _thumbCache.delete(id); return idbDel(db, 'thumb:' + id); }
  FM.releaseMediaFor = function (id) {
    const m = FM.media.get(id);
    if (!m) return false;
    if (FM.clearFrameCache) FM.clearFrameCache(m);
    if (FM.clearClipStrip) FM.clearClipStrip(m);
    if (FM.dropAudioGraph) FM.dropAudioGraph(m);
    if (m.el && m.el.tagName === 'VIDEO') {
      try { m.el.pause(); } catch (e) {}
      try { m.el.removeAttribute('src'); m.el.load(); } catch (e) {}
    }
    FM.media.remove(id);
    return true;
  };

  FM.releaseProjectMedia = function (layers) {
    (layers || []).forEach(l => FM.releaseMediaFor(l.id));
  };
  FM.releaseUnreachableMedia = function (snapshots) {
    if (FM._mediaBusy) return 0;
    const store = (FM.media && FM.media.all && FM.media.all()) || {};
    const ids = Object.keys(store);
    if (!ids.length) return 0;
    const live = new Set(((FM.scene && FM.scene.layers) || []).map(l => l.id));
    const snaps = snapshots || [];
    let freed = 0;
    ids.forEach(id => {
      if (live.has(id)) return;
      if (FM.media.isPinned && FM.media.isPinned(id)) return;
      for (let i = 0; i < snaps.length; i++) if (snaps[i].indexOf(id) >= 0) return;
      if (FM.collab && FM.collab.reachable && FM.collab.reachable(id)) return;
      if (FM.releaseMediaFor(id)) freed++;
    });
    return freed;
  };
  function askLeave(how) {
    const name = (FM.scene && FM.scene.project && FM.scene.project.name) || 'This project';
    if (!FM.ask) return Promise.resolve(false);
    const why = (how && how.why) || 'Opening another project now throws it away.';
    if (how && how.clipTitle) return FM.ask({
      title: how.clipTitle,
      message: 'The project saved, but the file did not, so it is only on this screen. ' + why + ' To keep it, stay and try again once it has saved, or free some space.',
      ok: how.ok || 'Leave anyway', cancel: 'Stay', danger: true,
    }).then(v => !!v);
    return FM.ask({
      title: 'Storage full: “' + name + '” is not saved',
      message: 'What you changed since it last saved is only on this screen. ' + why + ' To keep it, stay and use ' + (FM.cogMark ? FM.cogMark() : 'Settings') + ' → App settings → Save a project file inside it.',
      ok: (how && how.ok) || 'Leave anyway', cancel: 'Stay', danger: true,
    }).then(v => !!v);
  }
  function unlandedWhy(un, how) {
    const nm = '“' + un[0].name + '”';
    const what = un.length === 1 ? nm + ' has not saved' : un.length + ' clips have not saved (' + nm + ' and ' + (un.length - 1) + ' more)';
    const tail = (how && how.why) || 'Opening another project now throws it away.';
    return { why: what + ': ' + tail.charAt(0).toLowerCase() + tail.slice(1), ok: how && how.ok,
             clipTitle: un.length === 1 ? nm + ' is not saved on this device' : un.length + ' clips are not saved on this device' };
  }
  async function landOrAsk(how) {
    const S = FM.storage;
    if (!unlandedFiles().length) return true;
    if (!(how && how.noWait)) {
      let moving = true;
      if (S.pendingSaves()) {
        const since = Array.from(_saving).reduce((t, p) => Math.max(t, p.at || 0), 0);
        moving = await settleOrStall(S.settled(), since);
      }
      if (moving && unlandedFiles().length) await settleOrStall(S.save(), nowMs());
    }
    const un = unlandedFiles();
    if (un.length) return askLeave(unlandedWhy(un, how));
    if (!S.flushSync() && (await onlyHere(how))) return askLeave(how);
    return true;
  }
  async function textFor(id, o) {
    let got = null; try { got = await newest(id); } catch (e) {}
    if (got && !got.parted) return got;
    if (o.landing) return null;
    if (o.asking) o.asking();
    if (got) return (await keepBoth(id, got.parted)) ? got : null;
    if (!docOf(storedText(id)) || !FM.ask) { if (FM.toast) FM.toast('The newest copy of ' + saidName(id) + ' could not be read just now. Try again in a moment.', 6000); return null; }
    return (await FM.ask({
      title: 'The newest copy of ' + saidName(id) + ' could not be read',
      message: 'Close FreeMotion, open it again and try once more. An older copy can be opened instead, but what you change in it then replaces the newer one.',
      ok: 'Open the older copy', cancel: 'Not now', danger: true,
    })) ? { text: storedText(id), at: revOf(storedText(id)), rec: null, older: true } : null;
  }
  async function renameClosed(id, name) {
    const not = why => { if (FM.toast) FM.toast(why, 6000); return false; };
    let got = null; try { got = await newest(id); } catch (e) {}
    if (!got || got.parted || got.lost) return not('Open ' + saidName(id) + ' first, then it can have a new name.');
    const doc = docOf(got.text), rev = Math.max(got.at, got.rec ? got.rec.rev : 0) + 1;
    if (!doc) return true;
    doc.project.name = name;
    const str = JSON.stringify(Object.assign({ rev: rev }, doc, { rev: rev }), FM.jsonReplacer);
    try { localStorage.setItem('fm.proj.' + id, str); } catch (e) {}
    if (revOf(storedText(id)) === rev) { if (got.rec) { spareNote(id, 0); spareJob(id, { knew: got.rec }); } return true; }
    try { await spareTx('readwrite', st => { st.put(Object.assign({ rev: rev, base: got.at, by: ME, at: Date.now(), text: str }, got.rec && got.rec.unnoted ? { unnoted: got.rec.unnoted } : null), id); }); }
    catch (e) { return not('Storage is full, so ' + saidName(id) + ' could not have a new name. Delete a project you no longer need, then try again.'); }
    spareNote(id, rev);
    return true;
  }
  function moveScene(key) {
    const text = localStorage.getItem(SCENE_KEY), put = k => { try { localStorage.setItem(k, text); return true; } catch (e) { return false; } };
    if (put(key)) return true;
    localStorage.removeItem(SCENE_KEY);
    if (put(key)) return true;
    put(SCENE_KEY); return false;
  }

  FM.projects = {
    list() { return savedList(PROJ_INDEX) || projectsAgain(); },
    async confirmLeave(how) {
      if (!FM.storage.flushSync() && (await onlyHere(how))) return askLeave(how);
      return landOrAsk(how);
    },
    async getThumb(id) {
      if (_thumbCache.has(id)) return _thumbCache.get(id);
      try { const db = await openDB(); const v = await idbGet(db, 'thumb:' + id); db.close(); if (v) { _thumbCache.set(id, v); return v; } } catch (e) {}
      const e = this.list().find(p => p.id === id);
      const legacy = (e && e.thumb) || null;
      if (legacy) _thumbCache.set(id, legacy);
      return legacy;
    },
    async migrateThumbs() {
      try { if (localStorage.getItem('fm.thumbsMigrated')) return; } catch (e) { return; }
      const idx = this.list(); let moved = false;
      try {
        const db = await openDB();
        for (const p of idx) { if (p.thumb) { await idbPut(db, 'thumb:' + p.id, p.thumb); _thumbCache.set(p.id, p.thumb); p.thumb = null; moved = true; } }
        db.close();
      } catch (e) {}
      if (moved) this.saveIndex(idx);
      try { localStorage.setItem('fm.thumbsMigrated', '1'); } catch (e) {}
    },
    health() {
      const n = this.list().length;
      return { count: n, level: n >= 120 ? 'full' : n >= 60 ? 'busy' : 'ok' };
    },
    saveIndex(arr) { return saveList(PROJ_INDEX, arr); },
    currentId() { return curId(); },
    isUnreadable(id) { return !!id && unreadableDoc(id) && !(spareNotes() || {})[id]; },
    migrate() {
      let id = curId();
      const idx = this.list();
      if (id && idx.some(p => p.id === id)) return;
      if (id) {
        const doc = readJSON('fm.proj.' + id, null);
        if (doc && doc.project) {
          idx.unshift({ id: id, name: doc.project.name || 'My project', created: Date.now(), modified: Date.now(), width: doc.project.width, height: doc.project.height, duration: doc.project.duration, layers: (doc.layers || []).length, thumb: null });
          this.saveIndex(idx);
          return;
        }
      }
      const legacy = readJSON(SCENE_KEY, null);
      let seeded = false; try { seeded = localStorage.getItem('fm.test.seedProject') === '1'; } catch (e) {}
      if (!(legacy && legacy.project) && !seeded) { if (id) { try { localStorage.removeItem(CUR_KEY); } catch (e) {} } return; }
      id = newId('p');
      try { localStorage.setItem(CUR_KEY, id); } catch (e) {}
      if (legacy && legacy.project) {
        if (!moveScene('fm.proj.' + id)) { try { localStorage.removeItem(CUR_KEY); } catch (e) {} return; }
        idx.unshift({ id: id, name: legacy.project.name || 'My project', created: Date.now(), modified: Date.now(), width: legacy.project.width, height: legacy.project.height, duration: legacy.project.duration, layers: (legacy.layers || []).length, thumb: null });
        try { localStorage.removeItem(SCENE_KEY); } catch (e) {}
      } else {
        idx.unshift({ id: id, name: 'My project', created: Date.now(), modified: Date.now(), width: 1080, height: 1920, duration: 0, thumb: null });
      }
      this.saveIndex(idx);
    },
    touchCurrent(forceThumb, noThumb) {
      const id = tabId(); if (!id) return true;
      const idx = this.list();
      const e = idx.find(p => p.id === id); if (!e) return true;
      const P = FM.scene.project;
      e.name = P.name || 'Untitled';
      if (!e.created) e.created = e.modified || Date.now();
      if (_dirty) { e.modified = Date.now(); _dirty = false; }
      e.width = P.width; e.height = P.height; e.duration = P.duration; e.fps = P.fps || 30;
      e.layers = FM.scene.layers.length;
      const now = Date.now();
      if (!noThumb && !P.thumbPinned && (forceThumb || (now - thumbTimer > 12000 && !FM.playing))) { thumbTimer = now; const t = makeThumb(); if (t) { e.thumb = null; putThumb(id, t); } }
      return this.saveIndex(idx);
    },
    pinThumbnail() {
      const id = tabId(); if (!id) return false;
      const t = makeThumb(); if (!t) return false;
      const idx = this.list(); const e = idx.find(p => p.id === id);
      if (e) { e.thumb = null; this.saveIndex(idx); }
      putThumb(id, t);
      thumbTimer = Date.now();
      if (FM.scene && FM.scene.project) FM.scene.project.thumbPinned = true;
      return true;
    },
    open(id, opts) { return id ? inLine(id, () => this._open(id, opts)) : this._open(id, opts); },
    async _open(id, opts) {
      if (id === tabId() && !(opts && opts.stood) && (id === null || id === curId())) return true;
      if (id && id === tabId() && _spared && !_stale) { try { localStorage.setItem(CUR_KEY, id); } catch (e) {} return true; }
      if (id && !this.list().some(p => p.id === id)) {
        let doc = null; try { doc = localStorage.getItem('fm.proj.' + id); } catch (e) {}
        if (!doc) { if (FM.toast) FM.toast('That project is no longer on this device', 3200); if (FM.home && FM.home.refresh) FM.home.refresh(); return false; }
      }
      _noSeat = null;
      const own = !id || id === tabId(), c = own ? null : await claim(id, opts || {});
      if (!own && !c) return false;
      try {
      if (!own && !this.list().some(p => p.id === id) && !storedText(id)) {
        if (FM.toast) FM.toast('That project is no longer on this device', 3200); if (FM.home && FM.home.refresh) FM.home.refresh(); return false;
      }
      if (id && !(c && c.got.rec)) {
        try { if (unreadableProject(id, localStorage.getItem('fm.proj.' + id), !!tabId() && !(opts && opts.landing))) return false; }
        catch (e) { if (FM.toast) FM.toast('That project could not be read', 3200); return false; }
      }
      if (FM.tracker && FM.tracker.isPicking && FM.tracker.isPicking()) FM.tracker.cancel();
      if (FM.textEdit) FM.textEdit.stop();
      if (FM.simpleTools && FM.simpleTools.panelKind && FM.simpleTools.panelKind()) FM.simpleTools.closePanel();
      if (FM.pointEdit && FM.pointEdit.isActive && FM.pointEdit.isActive()) FM.pointEdit.stop();
      if (FM.cropTool && FM.cropTool.isActive && FM.cropTool.isActive()) FM.cropTool.stop();
      if (FM.fillDrag && FM.fillDrag.isActive && FM.fillDrag.isActive()) FM.fillDrag.stop();
      if (FM.maskTool && FM.maskTool.isActive && FM.maskTool.isActive()) FM.maskTool.stop();
      if (FM.pause) FM.pause({ unseen: true }); else FM.playing = false;
      if (FM.groupContext && FM.exitGroup) FM.exitGroup(true);
      const flushed = FM.storage.flushSync();
      if (!(opts && opts.confirmed)) {
        const from = tabId();
        if (!flushed && (await onlyHere())) { if (!(await askLeave())) return false; }
        else if (!(await landOrAsk())) return false;
        if (tabId() !== from) return false;
      }
      if (FM.drawTool && FM.drawTool._stop) {
        const here = tabId(); let made = null;
        if (FM.drawTool.onEnd) FM.drawTool.onEnd = lid => { made = lid; };
        FM.drawTool._stop();
        if (made && FM.spine && FM.spine.cmd && !FM.fullEditor()) {
          for (let i = 0; i < 120 && FM.spine.running; i++) await new Promise(r => setTimeout(r, 25));
          try { await FM.spine.cmd.placeDrawing(made); } catch (e) {}
          if (tabId() !== here) return false;
          FM.storage.flushSync(); if (FM.simpleTimeline && FM.simpleTimeline.clearSay) FM.simpleTimeline.clearSay();
        }
      }
      if (FM.spine && FM.spine.queue) FM.spine.queue.length = 0;
      if (unsavedOnScreen()) letGo(tabId());
      this.touchCurrent(true);
      if (FM.collab && FM.collab.onReset) FM.collab.onReset({ force: true });
      FM.releaseProjectMedia(FM.scene.layers);
      _released.clear();
      try { if (id) localStorage.setItem(CUR_KEY, id); else if (!(opts && opts.stood)) localStorage.removeItem(CUR_KEY); } catch (e) {}
      if (FM.resetMotionFlowCache) FM.resetMotionFlowCache();
      if (FM.releaseScratch) FM.releaseScratch();
      if (FM._pruneFillImages) FM._pruneFillImages(true);
      if (FM._resetPlayQuality) FM._resetPlayQuality();
      if (FM.viewport) FM.viewport.reset();
      FM.scene.selectedId = null; FM.scene.selectedIds = []; FM.scene.layers = []; FM.time = 0;
      let ok = false;
      try { ok = await FM.storage.load(id || null, c, true); }
      finally { if (_older === '') _older = workHere(); }
      if (!ok) { FM.scene.project = Object.assign(FM.newScene().project, { name: (this.list().find(p => p.id === id) || {}).name || 'Untitled' }); if (FM.refreshAll) FM.refreshAll(); }
      if (FM.selectLayer && (FM.scene.selectedId || (FM.scene.selectedIds || []).length || FM.selectMode || (FM.isolate && FM.isolate.id) || (FM.textEdit && FM.textEdit.isActive && FM.textEdit.isActive()))) FM.selectLayer(null);
      if (FM.history) FM.history.reset();
      if (FM.warnOversizeProject) FM.warnOversizeProject();
      if (FM.libEditSync) { try { FM.libEditSync(); } catch (e) {} }
      sayLost();
      return true;
      } finally { if (c && c.free) c.free(); }
    },
    async create(opts) {
      opts = opts || {};
      const flushed = FM.storage.flushSync();
      if (!opts.confirmed) {
        const from = tabId();
        if (!flushed && (await onlyHere())) { if (!(await askLeave())) return false; }
        else if (!(await landOrAsk())) return false;
        if (tabId() !== from) return false;
      }
      this.touchCurrent(true);
      const id = newId('p');
      const fresh = FM.newScene();
      fresh.project.name = opts.name || 'Untitled';
      if (opts.width) fresh.project.width = opts.width;
      if (opts.height) fresh.project.height = opts.height;
      if (opts.fps) fresh.project.fps = Math.max(1, Math.min(120, parseInt(opts.fps, 10) || 30));
      if ('background' in opts) fresh.project.background = /^#[0-9a-f]{6}$/i.test(String(opts.background || '')) ? opts.background : null;
      clampProjectDims(fresh.project);
      if (opts.sizePicked) fresh.project.sizePicked = true;
      if (opts.ofElement) fresh.project.ofElement = opts.ofElement;
      const noRoom = () => {
        try { localStorage.removeItem('fm.proj.' + id); } catch (e) {}
        if (FM.toast) FM.toast('Storage full: no room for a new project, so none was made. Delete one you no longer need, then try again.', 6000);
        return false;
      };
      if (!writeJSON('fm.proj.' + id, { project: fresh.project, layers: [], selectedId: null, selectedIds: [] })) return noRoom();
      const idx = this.list().filter(p => !(p && p.id === id));
      const rec = { id: id, name: fresh.project.name, created: Date.now(), modified: Date.now(), width: fresh.project.width, height: fresh.project.height, fps: fresh.project.fps, duration: fresh.project.duration, thumb: null };
      if (opts.elementDraft) rec.elementDraft = true;
      if (opts.ofElement) rec.ofElement = opts.ofElement;
      if (opts.templateDraft) rec.templateDraft = true;
      if (opts.ofTemplate) rec.ofTemplate = opts.ofTemplate;
      if ((opts.libNew === 'element' && opts.elementDraft) || (opts.libNew === 'template' && opts.templateDraft)) rec.libNew = opts.libNew;
      if (opts.editor === 'simple') rec.editor = 'simple';
      idx.unshift(rec);
      if (!this.saveIndex(idx)) return noRoom();
      if (!(await this.open(id, { confirmed: true }))) return false;
      return id;
    },
    async duplicate(id) {
      _dupWhy = null;
      const doc = await docNow(id); if (!doc) return false;
      return (await this.duplicateFrom(doc, { name: ((this.list().find(p => p.id === id) || {}).name || 'Project') + ' copy', srcIds: [id], files: filesHere(id) })) !== null;
    },
    lastDuplicateWhy() { return _dupWhy && typeof _dupWhy === 'object' ? (_quotaHits !== _dupWhy.q0 ? 'space' : 'failed') : _dupWhy; },
    async duplicateFrom(doc, opts) {
      _dupWhy = null;
      const q0 = _quotaHits;
      const failWhy = () => { _dupWhy = _quotaHits !== q0 ? 'space' : 'failed'; };
      opts = opts || {};
      if (!doc || !doc.project) return null;
      const watched = (opts.srcIds || [])[0];
      if (watched && FM.collab && FM.collab.watchOnly && FM.collab.watchOnly(watched)) return null;
      doc = JSON.parse(JSON.stringify(doc));
      const src = (opts.srcIds || []).map(sid => this.list().find(p => p.id === sid)).filter(Boolean)[0] || {};
      const id = (opts.srcIds || [])[0] || null;
      const name = cardName(opts.name || ((src.name || (doc.project && doc.project.name) || 'Project') + ' copy'), 'Project copy');
      const re = reIdLayers(doc.layers || []);
      const nid = newId('p');
      _dupWhy = { q0: q0 };
      const projCopy = Object.assign(JSON.parse(JSON.stringify(doc.project)), { name: name });
      if (FM.remapCommentPins) FM.remapCommentPins(projCopy, doc.layers || [], re.map);
      if (!writeJSON('fm.proj.' + nid, { project: projCopy, layers: re.layers, selectedId: null, selectedIds: [] })) return null;
      _dupWhy = null;
      if (FM.addAtCopied) FM.addAtCopied(id, nid, re.map);
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      const done = (ok) => { FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1); return ok ? nid : null; };
      const idx = this.list().filter(p => !(p && p.id === nid));
      const card = Object.assign({}, src, { id: nid, name: name, created: Date.now(), modified: Date.now(), layers: re.layers.length, thumb: null });
      delete card.collab;
      idx.unshift(card);
      if (!this.saveIndex(idx)) { failWhy(); try { localStorage.removeItem('fm.proj.' + nid); } catch (e) {} return done(false); }
      const wrote = [];
      let whole = true;
      let copyDB = null;
      try {
        const db = copyDB = await openDB();
        for (const oldId of Object.keys(re.map)) {
          let rec = await idbGetMedia(db, oldId, idbGetChecked);
          const here = opts.files && opts.files.get(oldId);
          if (here && here.rev === (((doc.layers || []).find(l => l && l.id === oldId) || {}).mediaRev || 0) && !(rec && (rec.rev || 0) === here.rev)) rec = here;
          if (!rec) continue;
          const val = rec.ref ? { file: rec.file, kind: rec.kind, rev: rec.rev || 0 } : rec;
          if (!(await idbPut(db, re.map[oldId], val))) { whole = false; break; }
          wrote.push(re.map[oldId]);
        }
        if (whole && id) { const th = await idbGet(db, 'thumb:' + id); if (th) { await idbPut(db, 'thumb:' + nid, th); _thumbCache.set(nid, th); } }
      } catch (e) { whole = false; }
      finally { if (copyDB) { try { copyDB.close(); } catch (e) {} } }
      if (whole) return done(true);
      failWhy();
      try { const db = await openDB(); for (const k of wrote) await idbDel(db, k); await delThumb(db, nid); db.close(); } catch (e) {}
      try { localStorage.removeItem('fm.proj.' + nid); } catch (e) {}
      this.saveIndex(this.list().filter(p => p.id !== nid));
      return done(false);
    },
    createLinked(meta, D) {
      if (!D || !cmtObj(D.project) || !Array.isArray(D.layers) || hasUnsafeSceneNesting(D.project, D.layers)) return null;
      const m = meta || {}, ids = new Set();
      const project = JSON.parse(JSON.stringify(D.project));
      const layers = JSON.parse(JSON.stringify(realLayers(D).filter(l => cmtId(l.id) && !ids.has(l.id) && !!ids.add(l.id))));
      sanitizeImportedLayers(layers);
      if (FM.repairParentCycles) FM.repairParentCycles(layers);
      clampProjectDims(project);
      const gpid = newId('p');
      if (!writeJSON('fm.proj.' + gpid, { rev: 1, project: project, layers: layers, selectedId: null, selectedIds: [] })) return null;
      const idx = this.list().filter(p => !(p && p.id === gpid));
      const rec = {
        id: gpid, name: project.name || m.name || 'Shared project',
        created: Date.now(), modified: Date.now(),
        width: project.width, height: project.height, fps: project.fps, duration: project.duration,
        layers: layers.length, thumb: null,
        collab: {
          v: 1, sid: m.sid || null, sk: m.sk || null,
          hostName: m.hostName || '', hostColor: m.hostColor || '#888888',
          mid: m.mid || null, tok: m.tok || null, role: m.role || 'editor',
          rid: m.rid || null, code: m.code || null,
          hub: m.hub || null,
          joined: Date.now(), epoch: m.epoch || null, seq: m.seq || 0, cid: 0
        }
      };
      idx.unshift(rec);
      if (!this.saveIndex(idx)) { try { localStorage.removeItem('fm.proj.' + gpid); } catch (e) {} return null; }
      return gpid;
    },
    patchCollab(id, patch) {
      const idx = this.list();
      const e = idx.find(p => p.id === id);
      if (!e || !e.collab || !patch) return false;
      ['ended', 'seen'].forEach(k => { if (k in patch) e.collab[k] = patch[k]; });
      if (patch.role === 'editor' || patch.role === 'commenter' || patch.role === 'viewer') e.collab.role = patch.role;
      if (typeof patch.roExport === 'boolean') e.collab.roExport = patch.roExport;
      return this.saveIndex(idx);
    },
    async detachLinked(gpid) { return (await whileFree(gpid, 'changed', () => this._detach(gpid))) || null; },
    async _detach(gpid) {
      const doc = await docNow(gpid);
      if (!doc) return null;
      const src = this.list().find(p => p.id === gpid) || {};
      const nid = await this.duplicateFrom(doc, { name: src.name || (doc.project && doc.project.name) || 'Shared project', srcIds: [gpid], files: filesHere(gpid) });
      if (!nid) return null;
      const idx = this.list();
      const e = idx.find(p => p.id === nid);
      if (e) { delete e.collab; this.saveIndex(idx); }
      const wasOpen = tabId() === gpid;
      await this.remove(gpid);
      if (wasOpen && tabId() !== nid) await this.open(nid);
      return nid;
    },
    async rename(id, name) {
      const was = cardOf(id); if (!was) return false;
      name = cardName(name, was.name || 'Untitled');
      const here = () => id === tabId() && !_stale;
      if (!here() && !(await inLine(id, () => here() || whileFree(id, 'renamed', () => renameClosed(id, name))))) return false;
      const idx = this.list(); const e = idx.find(p => p.id === id); if (!e) return false;
      e.name = name; e.modified = Date.now(); this.saveIndex(idx);
      if (id === tabId()) {
        FM.scene.project.name = name;
        if (FM.history && FM.history.renameProject) FM.history.renameProject(name);
        if (FM.refreshAll) FM.refreshAll();
        FM.storage.save();
      }
      return true;
    },
    async discardDraft(id) {
      if (!id || id === tabId()) return false;
      return whileFree(id, 'deleted', () => this._discard(id));
    },
    async _discard(id) {
      const doc = readJSON('fm.proj.' + id, null), sp = await spareDocs(id, false, true);
      try {
        const db = await openDB();
        const libKeys = new Set(FM.mediaLib && FM.mediaLib.keys ? FM.mediaLib.keys() : []);
        let copied = null; try { copied = await clipHeld(db); } catch (e) {}
        if (copied && libKnown()) for (const l of realLayers(doc).concat(realLayers(sp.own))) { if (l.id && !libKeys.has(l.id) && !copied.has(l.id)) await idbDel(db, l.id); }
        await delThumb(db, id);
        db.close();
      } catch (e) {}
      try { localStorage.removeItem('fm.proj.' + id); } catch (e) {}
      await spareForget(id);
      try { localStorage.removeItem('fm.unreadable.' + id); } catch (e) {}
      this.saveIndex(this.list().filter(p => p.id !== id));
      return true;
    },
    async discardDraftAnyway(id) {
      if (!id) return { ok: false, why: 'noid' };
      if (id !== tabId()) return { ok: await this.discardDraft(id), why: '' };
      if (FM.storage && FM.storage.flushSync) FM.storage.flushSync();
      const others = this.list().filter(p => p.id !== id);
      let target = (others.filter(p => !p.elementDraft && !p.templateDraft)[0] || others[0] || {}).id || null;
      if (target && (await this.open(target, { confirmed: true, landing: true })) === false) target = null;
      if (!target) await this.open(null, { confirmed: true });
      const ok = await this.discardDraft(id);
      if (!target) landOnHome();
      return { ok: ok, why: ok ? '' : 'refused' };
    },
    async remove(id, first) { return whileFree(id, 'deleted', () => { if (typeof first === 'function') first(); return this._remove(id); }); },
    async _remove(id) {
      const doc = readJSON('fm.proj.' + id, null), sp = await spareDocs(id, false, true);
      try {
        const db = await openDB();
        const libKeys = new Set(FM.mediaLib && FM.mediaLib.keys ? FM.mediaLib.keys() : []);
        const elsewhere = new Set();
        sp.docs.forEach(d => realLayers(d.doc).forEach(l => { if (l.id) elsewhere.add(l.id); }));
        let known = sp.all && libKnown();
        for (let i = 0; i < localStorage.length; i++) {
          const lk = localStorage.key(i);
          if (!lk || lk.indexOf('fm.proj.') !== 0 || lk.slice(8) === id) continue;
          const d = readJSON(lk, null);
          if (d && Array.isArray(d.layers)) d.layers.forEach(l => { if (l && l.id) elsewhere.add(l.id); });
          if (unreadableDoc(lk.slice(8))) known = false;
        }
        if (id !== tabId()) ((FM.scene && FM.scene.layers) || []).forEach(l => { if (l && l.id) elsewhere.add(l.id); });
        try { (await clipHeld(db)).forEach(lid => elsewhere.add(lid)); } catch (e) { known = false; }
        const ckptPrefix = 'collab:ckpt:' + id + ':';
        let allKeys = [];
        try { allKeys = await idbKeysChecked(db); } catch (e) { known = false; }
        for (const k of allKeys) {
          if (typeof k !== 'string' || k.indexOf('collab:ckpt:') !== 0 || k.indexOf(ckptPrefix) === 0) continue;
          try { ckptLayerIds(await idbGetChecked(db, k)).forEach(lid => elsewhere.add(lid)); } catch (e) { known = false; }
        }
        if (known) for (const l of realLayers(doc).concat(realLayers(sp.own))) { if (l.id && !libKeys.has(l.id) && !elsewhere.has(l.id)) await idbDel(db, l.id); }
        for (const k of allKeys) { if (typeof k === 'string' && k.indexOf(ckptPrefix) === 0) await idbDel(db, k); }
        await idbDel(db, 'collab:base:' + id);
        await delThumb(db, id);
        db.close();
      } catch (e) {}
      try { localStorage.removeItem('fm.collab.host.' + id); } catch (e) {}
      try { localStorage.removeItem('fm.collab.had.' + id); } catch (e) {}
      if (id === tabId()) _going = id;
      try { localStorage.removeItem('fm.proj.' + id); } catch (e) {}
      try { localStorage.removeItem('fm.unreadable.' + id); } catch (e) {}
      this.saveIndex(this.list().filter(p => p.id !== id));
      if (id === tabId()) {
        const rest = this.list().filter(p => !p.elementDraft && !p.templateDraft);
        if (rest.length) {
          if ((await this.open(rest[0].id, { confirmed: true, landing: true })) === false) {
            await this.open(null, { confirmed: true }); landOnHome();
          }
        }
        else { await this.open(null, { confirmed: true }); landOnHome(); }
        try { localStorage.removeItem('fm.proj.' + id); localStorage.removeItem('fm.proj.default'); } catch (e) {}
        _going = null;
      }
      await spareForget(id);
    },
    async pruneOrphans() {
      try {
        if (FM._mediaBusy) return;
        if (FM.exportResume && FM.exportResume.sweep) { try { await FM.exportResume.sweep(); } catch (e) {} }
        const projIds = new Set();
        const spareKeep = async tidy => {
          const o = await elsewhere(), r = o && o.size ? { all: false } : await spareDocs(null, tidy);
          if (r.all) r.docs.forEach(d => projIds.add(d.id));
          return r.all ? new Set(r.docs.flatMap(d => realLayers(d.doc).map(l => l.id))) : null;
        };
        const spared = await spareKeep(true);
        if (!spared) return;
        const collectKeep = () => {
          const keep = new Set();
          for (let i = 0; i < localStorage.length; i++) {
            const lk = localStorage.key(i);
            if (lk && lk.indexOf('fm.proj.') === 0) {
              projIds.add(lk.slice(8));
              const raw = localStorage.getItem(lk);
              let d = null; try { d = raw ? JSON.parse(raw) : null; } catch (e) {}
              if (raw && (!d || !d.project)) return null;
              if (d && Array.isArray(d.layers)) d.layers.forEach(l => { if (l) keep.add(l.id); });
            }
          }
          FM.scene.layers.forEach(l => keep.add(l.id));
          if (FM.mediaLib && FM.mediaLib.keys) FM.mediaLib.keys().forEach(k => keep.add(k));
          return keep;
        };
        const keep = collectKeep();
        indexCardless();
        if (!keep) return;
        const ckptKeep = new Set();
        const packLists = () => [['tpl:', TPL_INDEX], ['elem:', ELEM_INDEX], ['font:', FONT_INDEX]].map(p => ({ head: p[0], list: p[1], ids: listedIds(p[1]) }));
        const packOf = (lists, k) => lists.find(p => typeof k === 'string' && k.indexOf(p.head) === 0);
        const packKept = (p, k) => !p.ids || p.ids.has(k.slice(p.head.length));
        tendLists();
        const packs = packLists();
        const lib = listedIds(MEDIA_INDEX), neverLib = k => /^(prev|libthumb|thumb|tpl|elem|font):/.test(k), found = {};
        const stays = (list, id, key) => { (found[list] = found[list] || []).push({ id: id, key: key }); };
        const db = await openDB();
        const candidates = [];
        let all = null; try { all = await idbKeysChecked(db); } catch (e) {}
        for (const k of all || []) {
          if (typeof k === 'string' && (k.indexOf('libthumb2:') === 0 || k.indexOf('xr:') === 0)) continue;
          if (isLibKey(k)) { if (!lib && !keep.has(k)) stays(MEDIA_INDEX, k, k); continue; }
          if (k === CLIP_KEY) {
            let c; try { c = await idbGetChecked(db, k); } catch (e) { db.close(); return; }
            if (!clipOld(c)) clipFiles(c).forEach(id => ckptKeep.add(id));
            else await clipTurn(async (d, gone) => { if (clipOld(await idbGetChecked(d, CLIP_KEY)) && !gone()) await idbDel(d, CLIP_KEY); return true; });
            continue;
          }
          if (typeof k === 'string' && k.indexOf('collab:') === 0) {
            if (k.indexOf('collab:ckpt:') === 0) {
              let point; try { point = await idbGetChecked(db, k); } catch (e) { db.close(); return; }
              ckptLayerIds(point).forEach(id => ckptKeep.add(id));
            }
            continue;
          }
          const pack = packOf(packs, k);
          if (pack) { if (!packKept(pack, k)) candidates.push(k); else if (!pack.ids) stays(pack.list, k.slice(pack.head.length), k); continue; }
          if (typeof k === 'string' && k.indexOf('thumb:') === 0) { if (projIds.has(k.slice(6))) continue; candidates.push(k); continue; }
          if (keep.has(k) || spared.has(k)) continue;
          if (neverLib(k) || (lib && !lib.has(k))) candidates.push(k); else if (!lib) stays(MEDIA_INDEX, k, k);
        }
        if (all && !FM._mediaBusy) for (const list of [TPL_INDEX, ELEM_INDEX, FONT_INDEX, MEDIA_INDEX]) await filesAgain(db, list, (found[list] || []).filter(f => !ckptKeep.has(f.id)));
        if (candidates.length) {
          if (FM._mediaBusy) { db.close(); return; }
          const spared2 = await spareKeep(false);
          if (!spared2) { db.close(); return; }
          let copied; try { copied = await clipHeld(db); } catch (e) { db.close(); return; }
          const keep2 = collectKeep();
          if (!keep2) { db.close(); indexCardless(); return; }
          const packs2 = packLists(), lib2 = listedIds(MEDIA_INDEX);
          for (const k of candidates) {
            const pack = packOf(packs2, k);
            if (pack && packKept(pack, k)) continue;
            if (!neverLib(k) && (!lib2 || lib2.has(k))) continue;
            if (keep2.has(k) || spared2.has(k) || copied.has(k) || ckptKeep.has(k) || FM.media.get(k)) continue;
            await idbDel(db, k);
          }
        }
        db.close();
      } catch (e) {}
    },
  };
  function elementCanvasOf(P) {
    return (P && P.width > 0 && P.height > 0) ? { width: P.width, height: P.height } : null;
  }
  async function packFromProject(projectId, wantProject, forTemplate) {
    const id = projectId || tabId();
    if (FM.collab && FM.collab.watchOnly && FM.collab.watchOnly(id)) return null;
    const doc = await docNow(id); if (!doc) return null;
    const layers = realLayers(doc);
    const pack = { layers: JSON.parse(JSON.stringify(layers)), media: {} };
    if (wantProject) {
      pack.project = JSON.parse(JSON.stringify(doc.project));
      delete pack.project.notes;
      delete pack.project.fromTemplate;
      delete pack.project.ofTemplate;
      delete pack.project.ofElement;
      delete pack.project.returnTo;
      if (forTemplate && pack.project && pack.project.sm && typeof pack.project.sm === 'object') {
        delete pack.project.sm.unlinked;
        if (!Object.keys(pack.project.sm).length) delete pack.project.sm;
      }
    } else {
      pack.canvas = elementCanvasOf(doc.project);
    }
    let db = null;
    try {
      db = await openDB();
      for (const l of pack.layers) {
        const mem = (id === tabId()) ? FM.media.get(l.id) : null;
        if (mem && mem.file) pack.media[l.id] = { file: mem.file, kind: mem.kind };
        else { const rec = await idbGetMedia(db, l.id, idbGetChecked); if (rec && rec.file) pack.media[l.id] = { file: rec.file, kind: rec.kind }; }
      }
    } catch (e) { return null; } finally { if (db) { try { db.close(); } catch (e) {} } }
    return { pack: pack, srcId: id };
  }
  FM._packFromProject = packFromProject;
  async function startLibDraft(kind, name, size) {
    const returnTo = tabId();
    const w = size && +size.width > 0 ? Math.round(+size.width) : 1080, h = size && +size.height > 0 ? Math.round(+size.height) : 1080;
    const opts = { name: String(name || '').trim() || (kind === 'element' ? 'Element' : 'Template'), width: w, height: h, libNew: kind };
    if (kind === 'element') { opts.elementDraft = true; opts.background = null; }
    else opts.templateDraft = true;
    const pid = await FM.projects.create(opts);
    if (!pid) return pid;
    if (returnTo && returnTo !== pid && FM.scene && FM.scene.project) FM.scene.project.returnTo = returnTo;
    if (FM.history) FM.history.reset();
    if (FM.storage) { FM.storage.markDirty(); await FM.storage.save(); }
    return pid;
  }
  const _libCommitting = new Set();
  async function switchAwayTo(back) {
    if (back && (await FM.projects.open(back, { landing: true })) === false) {
      if (!unreadableDoc(back) && _noSeat !== back) return false;
      back = null;
    }
    if (!back) await FM.projects.open(null, { confirmed: true });
    return !back;
  }
  async function commitLibDraft(kind) {
    const pid = tabId();
    if (!pid || _libCommitting.has(pid)) return null;
    _libCommitting.add(pid);
    try { return await commitLibDraftOnce(kind, pid); } finally { _libCommitting.delete(pid); }
  }
  async function commitLibDraftOnce(kind, pid) {
    const rec = pid && FM.projects.list().find(p => p.id === pid);
    if (!rec || rec.libNew !== kind || rec.ofElement || rec.ofTemplate || !(kind === 'element' ? rec.elementDraft : rec.templateDraft)) return null;
    const P = FM.scene && FM.scene.project;
    if (!P || P.ofElement || P.ofTemplate) return null;
    if (FM.storage && FM.storage.flushSync && !FM.storage.flushSync() && !FM.storage.lastWriteRefused()) return 'kept';
    const name = (String(P.name || '').trim() || String(rec.name || '').trim() || (kind === 'element' ? 'Element' : 'Template')).slice(0, 120);
    const has = (FM.scene.layers || []).length > 0;
    if (has) {
      const live = liveThumbOf(pid);
      if (live) putThumb(pid, live);
      const ok = kind === 'element' ? await FM.elements.saveFromProject(pid, name) : await FM.templates.save(name, pid);
      if (!ok) return 'kept';
      try { const idx = FM.projects.list(); const r = idx.find(p => p.id === pid); if (r) { delete r.libNew; FM.projects.saveIndex(idx); } } catch (e) {}
    }
    if (tabId() !== pid) { await FM.projects.discardDraft(pid); return has ? 'saved' : 'empty'; }
    const list = FM.projects.list().filter(p => !p.elementDraft && !p.templateDraft && p.id !== pid);
    const back = (P.returnTo && list.some(p => p.id === P.returnTo)) ? P.returnTo : (list[0] && list[0].id);
    const home = await switchAwayTo(back);
    await FM.projects.discardDraft(pid);
    if (home) landOnHome();
    return has ? 'saved' : 'empty';
  }
  const LIB_THUMB_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  function libThumbOk(t) { return typeof t === 'string' && t.length <= 600000 && LIB_THUMB_RE.test(t); }
  function saveLibFile(obj, name, kind) {
    const safe = safeFileName(name, kind);
    const blob = new Blob([JSON.stringify(obj, FM.jsonReplacer)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = safe + '.fm' + kind + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function libPackFromFile(obj, wantProject) {
    const kind = wantProject ? 'template' : 'element';
    const problem = FM.storage.sceneFileProblem(obj);
    if (problem) return { why: problem };
    if (obj.kind !== kind) return { why: 'That is not ' + (wantProject ? 'a template' : 'an element') + ' file.' };
    const layers = JSON.parse(JSON.stringify(obj.layers, FM.jsonReplacer));
    sanitizeImportedLayers(layers);
    if (FM.repairParentCycles) FM.repairParentCycles(layers);
    const ids = new Set(layers.map(l => l && l.id).filter(id => typeof id === 'string' && id && id !== '__proto__'));
    const src = (obj.media && typeof obj.media === 'object' && !Array.isArray(obj.media)) ? obj.media : {};
    const media = {}, notes = [];
    for (const id of Object.keys(src)) {
      const md = src[id];
      if (!ids.has(id) || !md || (md.kind !== 'video' && md.kind !== 'image')) continue;
      let file = null;
      try { file = await dataURLToFile(md.dataURL, typeof md.name === 'string' ? md.name.slice(0, 200) : 'media'); } catch (e) { file = null; }
      if (file) media[id] = { file: file, kind: md.kind };
    }
    const blank = layers.filter(l => l && (l.type === 'video' || l.type === 'image') && !media[l.id]).length;
    if (blank) notes.push(blank + (blank === 1 ? ' layer has' : ' layers have') + ' no footage in this file');
    if (FM.fonts && obj.fonts) {
      let missing = 0;
      try { missing = await FM.fonts.applyEmbedded(obj.fonts); } catch (e) { missing = 1; }
      if (missing) notes.push(missing + (missing === 1 ? ' embedded font' : ' embedded fonts') + ' could not be restored');
    }
    const name = ((typeof obj.name === 'string' && obj.name.trim()) || (typeof obj.project.name === 'string' && obj.project.name.trim()) || (wantProject ? 'Template' : 'Element')).slice(0, 120);
    const pack = { layers: layers, media: media };
    if (wantProject) {
      const P = JSON.parse(JSON.stringify(obj.project, FM.jsonReplacer));
      ['notes', 'fromTemplate', 'ofTemplate', 'ofTemplateRev', 'ofElement', 'returnTo'].forEach(k => { delete P[k]; });
      clampProjectDims(P);
      P.name = name;
      pack.project = P;
    } else {
      const dim = v => (typeof v === 'number' && isFinite(v) && v > 0) ? Math.max(16, Math.min(7680, Math.round(v))) : 0;
      const c = (obj.canvas && typeof obj.canvas === 'object') ? { width: dim(obj.canvas.width), height: dim(obj.canvas.height) } : null;
      const cv = (c && c.width && c.height) ? c : elementCanvasOf({ width: dim(obj.project.width), height: dim(obj.project.height) });
      if (cv) pack.canvas = cv;
    }
    return { pack: pack, name: name, thumb: libThumbOk(obj.thumb) ? obj.thumb : null, notes: notes };
  }
  async function libWrite(key, pack, indexKey, card) {
    FM._mediaBusy = (FM._mediaBusy || 0) + 1;
    try {
      let put = false;
      try { const db = await openDB(); put = await idbPut(db, key, pack); db.close(); } catch (e) { put = false; }
      if (!put) return false;
      const idx = listFor(indexKey);
      idx.unshift(card);
      if (!saveList(indexKey, idx)) { try { const db2 = await openDB(); await idbDel(db2, key); db2.close(); } catch (e) {} return false; }
      return true;
    } finally { FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1); }
  }
  function libRename(entry, name) {
    if (!entry || typeof name !== 'string') return;
    const n = name.trim().slice(0, 120);
    if (n && n !== entry.name) entry.name = n;
  }

  FM.templates = {
    list() { return listFor(TPL_INDEX); },
    startNew(name, size) { return startLibDraft('template', name, size); },
    commitNew() { return commitLibDraft('template'); },
    async save(name, projectId) {
      const got = await packFromProject(projectId, true, true);
      if (!got) return false;
      const tid = newId('t');
      const pack = got.pack, id = got.srcId;
      let put = false;
      try {
        const db = await openDB();
        put = await idbPut(db, 'tpl:' + tid, pack);
        db.close();
      } catch (e) { return false; }
      if (!put) return false;
      const idx = this.list();
      const card = (await FM.projects.getThumb(id)) || (id === tabId() ? makeThumb() : null);
      idx.unshift({ id: tid, name: name, width: pack.project.width, height: pack.project.height, duration: pack.project.duration, thumb: card });
      if (!saveList(TPL_INDEX, idx)) { try { const db2 = await openDB(); await idbDel(db2, 'tpl:' + tid); db2.close(); } catch (e) {} return false; }
      return true;
    },
    cardFor(projectId) { const e = FM.projects.list().find(p => p.id === projectId); return (e && e.thumb) || (projectId === tabId() ? makeThumb() : null); },
    async getPack(tid) { try { const db = await openDB(); const p = await idbGet(db, 'tpl:' + tid); db.close(); return p; } catch (e) { return null; } },
    async exportFile(tid) {
      const pack = await this.getPack(tid);
      if (!pack || !pack.layers) return false;
      const meta = this.list().find(t => t.id === tid) || {};
      const project = Object.assign({}, pack.project, { name: meta.name || pack.project.name || 'Template' });
      const obj = await serializeWith({ project: project, layers: pack.layers }, lid => pack.media && pack.media[lid]);
      obj.kind = 'template';
      obj.name = project.name;
      if (libThumbOk(meta.thumb)) obj.thumb = meta.thumb;
      saveLibFile(obj, project.name, 'template');
      return { omitted: obj.omitted, omittedFonts: obj.omittedFonts };
    },
    async importObject(obj) {
      const got = await libPackFromFile(obj, true);
      if (got.why) return got;
      const tid = newId('t');
      const pack = got.pack, P = pack.project;
      const card = { id: tid, name: got.name, width: P.width, height: P.height, duration: P.duration, thumb: got.thumb, count: pack.layers.length };
      return (await libWrite('tpl:' + tid, pack, TPL_INDEX, card)) ? { id: tid, name: got.name, notes: got.notes } : { why: 'There is no room on this device for that template.' };
    },
    async remove(tid) {
      saveList(TPL_INDEX, this.list().filter(t => t.id !== tid));
      try { const db = await openDB(); await idbDel(db, 'tpl:' + tid); db.close(); } catch (e) {}
    },
    async duplicate(tid) {
      const pack = await this.getPack(tid); if (!pack) return false;
      const meta = this.list().find(t => t.id === tid); if (!meta) return false;
      const nid = newId('t');
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      let ok = false;
      try {
        const db = await openDB(); const put = await idbPut(db, 'tpl:' + nid, pack); db.close();
        if (!put) throw new Error('pack refused');
        const idx = this.list();
        idx.unshift(Object.assign({}, meta, { id: nid, name: (meta.name || 'Template') + ' copy' }));
        ok = saveList(TPL_INDEX, idx);
        if (!ok) { try { const db2 = await openDB(); await idbDel(db2, 'tpl:' + nid); db2.close(); } catch (e) {} }
      } catch (e) { ok = false; }
      FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
      return ok;
    },
    async useAsNew(tid, opts) {
      const pack = await this.getPack(tid); if (!pack) return false;
      const meta = this.list().find(t => t.id === tid) || {};
      const pid = await FM.projects.create({ name: (meta.name || 'Template') + ' project', width: pack.project.width, height: pack.project.height, editor: opts && opts.editor });
      if (!pid) return false;
      await this._adopt(pack, { name: FM.scene.project.name, notes: [], fromTemplate: tid }, 'tpl:' + tid);
      try { const idx = FM.projects.list(); const e = idx.find(x => x.id === pid); if (e) { e.fromTemplate = tid; FM.projects.saveIndex(idx); } } catch (e) {}
      if (FM.resizeCanvas) FM.resizeCanvas();
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.reset();
      FM.storage.autosave();
      return pid;
    },
    async _adopt(pack, extra, packKey) {
      const proj = JSON.parse(JSON.stringify(pack.project));
      ['ofTemplate', 'ofElement', 'returnTo', 'fromTemplate'].forEach(k => { delete proj[k]; });
      FM.scene.project = Object.assign(proj, extra || {});
      clampProjectDims(FM.scene.project);
      const re = reIdLayers(pack.layers);
      if (FM.remapCommentPins) FM.remapCommentPins(FM.scene.project, pack.layers, re.map);
      FM.scene.layers = re.layers;
      await hydratePack(re.layers, pack.media, re.map, packKey);
    },
    async openForEdit(tid) {
      const meta = this.list().find(t => t.id === tid);
      if (!meta) return null;
      const pack = await this.getPack(tid);
      if (!pack) return null;
      const rev = meta.rev || 0;
      const existing = FM.projects.list().find(p => p.templateDraft && p.ofTemplate === tid);
      if (existing) {
        if ((await FM.projects.open(existing.id)) === false) return false;
        if ((FM.scene.project.ofTemplateRev || 0) !== rev) {
          await this._adopt(pack, Object.assign({ name: meta.name || 'Template', notes: [], ofTemplate: tid, ofTemplateRev: rev }, FM.scene.project.returnTo ? { returnTo: FM.scene.project.returnTo } : {}), 'tpl:' + tid);
          if (FM.selectLayer) FM.selectLayer(null); FM.scene.selectedIds = [];
          if (FM.resizeCanvas) FM.resizeCanvas(); if (FM.refreshAll) FM.refreshAll(); if (FM.history) FM.history.reset();
          if (FM.storage) { FM.storage.markDirty(); await FM.storage.save(); }
        }
        return existing.id;
      }
      const returnTo = tabId();
      const pid = await FM.projects.create({ name: meta.name || 'Template', width: pack.project.width, height: pack.project.height, templateDraft: true, ofTemplate: tid });
      if (!pid) return false;
      await this._adopt(pack, Object.assign({ name: meta.name || 'Template', notes: [], ofTemplate: tid, ofTemplateRev: rev }, returnTo ? { returnTo: returnTo } : {}), 'tpl:' + tid);
      if (FM.selectLayer) FM.selectLayer(null);
      FM.scene.selectedIds = [];
      if (FM.selectMode) FM.selectMode = false;
      if (FM.syncSelectionChrome) FM.syncSelectionChrome();
      if (FM.resizeCanvas) FM.resizeCanvas();
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.reset();
      if (FM.storage) { FM.storage.markDirty(); await FM.storage.save(); }
      return pid;
    },
    async commitDraft() {
      const P = FM.scene && FM.scene.project;
      const tid = P && P.ofTemplate;
      if (!tid) return false;
      const pid = tabId();
      const rec = pid && FM.projects.list().find(p => p.id === pid);
      if (!rec || !rec.templateDraft || (rec.ofTemplate && rec.ofTemplate !== tid)) return false;
      if (FM.storage && FM.storage.flushSync && !FM.storage.flushSync() && !FM.storage.lastWriteRefused()) return false;
      if (!this.list().some(t => t.id === tid)) return false;
      const live = (FM.scene.layers || []).length;
      if (!live) { const cur = await this.getPack(tid); if (cur && cur.layers && cur.layers.length) return false; }
      const ok = await this.updateFrom(tid, pid, P.name);
      if (!ok) return false;
      if (tabId() !== pid) { await FM.projects.discardDraft(pid); return true; }
      const list = FM.projects.list().filter(p => !p.elementDraft && !p.templateDraft && p.id !== pid);
      const back = (P.returnTo && list.some(p => p.id === P.returnTo)) ? P.returnTo : (list[0] && list[0].id);
      const home = await switchAwayTo(back);
      await FM.projects.discardDraft(pid);
      if (home) landOnHome();
      return true;
    },
    async updateFrom(tid, projectId, name) {
      const idx = this.list();
      const at = idx.findIndex(t => t.id === tid);
      if (at < 0) return false;
      const got = await packFromProject(projectId, true, true);
      if (!got) return false;
      let put = false;
      try {
        const db = await openDB();
        put = await idbPut(db, 'tpl:' + tid, got.pack);
        db.close();
      } catch (e) { return false; }
      if (!put) return false;
      idx[at].count = got.pack.layers.length;
      if (got.pack.project) { idx[at].width = got.pack.project.width; idx[at].height = got.pack.project.height; idx[at].duration = got.pack.project.duration; }
      idx[at].rev = (idx[at].rev || 0) + 1;
      libRename(idx[at], name);
      const th = liveThumbOf(got.srcId) || (await FM.projects.getThumb(got.srcId));
      if (th) idx[at].thumb = th;
      idx.unshift(idx.splice(at, 1)[0]);
      saveList(TPL_INDEX, idx);
      return true;
    },
    async insertInto(tid) {
      const job = FM.jobBegin('templates.insertInto');
      try {
      const pack = await this.getPack(tid); if (!pack) return false;
      const re = reIdLayers(pack.layers);
      const t0 = Math.min.apply(null, re.layers.length ? re.layers.map(l => l.start || 0) : [0]);
      { const F = FM.frames, by = F.here() - F.first(t0); re.layers.forEach(l => F.slide(l, by)); }
      if (FM.scene.layers.some(l => l.type === 'camera')) re.layers = re.layers.filter(l => l.type !== 'camera');
      landPack(re.layers);
      await hydratePack(re.layers, pack.media, re.map, 'tpl:' + tid);
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.commit();
      FM.storage.autosave();
      return true;
      } finally { FM.jobEnd(job); }
    },
  };
  function elementCanvas(pack) {
    const c = pack && pack.canvas;
    if (c && c.width > 0 && c.height > 0) return { width: c.width, height: c.height };
    let maxX = 0, maxY = 0;
    ((pack && pack.layers) || []).forEach(l => {
      if (!l || l.parent || l.type === 'camera' || !l.transform) return;
      const t = l.start || 0;
      const x = +(FM.evalProp ? FM.evalProp(l.transform.x, t) : l.transform.x);
      const y = +(FM.evalProp ? FM.evalProp(l.transform.y, t) : l.transform.y);
      if (isFinite(x)) maxX = Math.max(maxX, x);
      if (isFinite(y)) maxY = Math.max(maxY, y);
    });
    const fits = (w, h) => maxX <= w && maxY <= h;
    if (fits(1080, 1080)) return { width: 1080, height: 1080 };
    if (fits(1080, 1920)) return { width: 1080, height: 1920 };
    if (fits(1920, 1080)) return { width: 1920, height: 1080 };
    return { width: Math.max(1080, Math.ceil(maxX + 120)), height: Math.max(1080, Math.ceil(maxY + 120)) };
  }
  FM._elementCanvas = elementCanvas;
  async function arriveInElement() {
    if (FM.selectLayer) FM.selectLayer(null);
    FM.scene.selectedIds = [];
    if (FM.selectMode) FM.selectMode = false;
    if (FM.syncSelectionChrome) FM.syncSelectionChrome();
    if (FM.refreshAll) FM.refreshAll();
    if (FM.history) FM.history.reset();
    if (FM.storage) { FM.storage.markDirty(); await FM.storage.save(); }
  }

  FM.elements = {
    list() { return listFor(ELEM_INDEX); },
    startNew(name, size) { return startLibDraft('element', name, size); },
    commitNew() { return commitLibDraft('element'); },
    async save(name, layers) {
      if (!layers || !layers.length) return false;
      if (FM.collab && FM.collab.watchOnly && FM.collab.watchOnly(tabId())) return false;
      const eid = newId('e');
      const pack = packLayers(layers);
      pack.canvas = elementCanvasOf(FM.scene.project);
      let put = false;
      try { const db = await openDB(); put = await idbPut(db, 'elem:' + eid, pack); db.close(); } catch (e) { return false; }
      if (!put) return false;
      const idx = this.list();
      idx.unshift({ id: eid, name: name, count: layers.length, thumb: makeLayerThumb(layers) });
      if (!saveList(ELEM_INDEX, idx)) { try { const db2 = await openDB(); await idbDel(db2, 'elem:' + eid); db2.close(); } catch (e) {} return false; }
      return true;
    },
    async getPack(eid) { try { const db = await openDB(); const p = await idbGet(db, 'elem:' + eid); db.close(); return p; } catch (e) { return null; } },
    async exportFile(eid) {
      const pack = await this.getPack(eid);
      if (!pack || !Array.isArray(pack.layers)) return false;
      const meta = this.list().find(e => e.id === eid) || {};
      const name = meta.name || 'Element';
      const c = elementCanvas(pack);
      let end = 0;
      pack.layers.forEach(l => { if (l && !l.parent) end = Math.max(end, (+l.start || 0) + (+l.duration || 0)); });
      const project = Object.assign(FM.newScene().project, { name: name, width: c.width, height: c.height, background: null, duration: Math.round(end * 1000) / 1000 });
      const obj = await serializeWith({ project: project, layers: pack.layers }, lid => pack.media && pack.media[lid]);
      obj.kind = 'element';
      obj.name = name;
      obj.canvas = { width: c.width, height: c.height };
      if (libThumbOk(meta.thumb)) obj.thumb = meta.thumb;
      saveLibFile(obj, name, 'element');
      return { omitted: obj.omitted, omittedFonts: obj.omittedFonts };
    },
    async importObject(obj) {
      const got = await libPackFromFile(obj, false);
      if (got.why) return got;
      if (!got.pack.layers.length) return { why: 'That element file has nothing in it.' };
      const eid = newId('e');
      const card = { id: eid, name: got.name, count: got.pack.layers.length, thumb: got.thumb };
      return (await libWrite('elem:' + eid, got.pack, ELEM_INDEX, card)) ? { id: eid, name: got.name, notes: got.notes } : { why: 'There is no room on this device for that element.' };
    },
    async saveFromProject(projectId, name) {
      const got = await packFromProject(projectId, false);
      if (!got || !got.pack.layers.length) return false;
      const eid = newId('e');
      const pack = got.pack, id = got.srcId;
      let put = false;
      try {
        const db = await openDB();
        put = await idbPut(db, 'elem:' + eid, pack);
        db.close();
      } catch (e) { return false; }
      if (!put) return false;
      const idx = this.list();
      idx.unshift({ id: eid, name: name, count: pack.layers.length, thumb: (await FM.projects.getThumb(id)) || (id === tabId() ? makeThumb() : null) });
      if (!saveList(ELEM_INDEX, idx)) { try { const db2 = await openDB(); await idbDel(db2, 'elem:' + eid); db2.close(); } catch (e) {} return false; }
      return true;
    },
    async openForEdit(eid) {
      const meta = this.list().find(e => e.id === eid);
      if (!meta) return null;
      const existing = FM.projects.list().find(p => p.elementDraft && p.ofElement === eid);
      if (existing) {
        if ((await FM.projects.open(existing.id)) === false) return false;
        if (!(FM.scene.layers || []).length && FM.scene.project && FM.scene.project.ofElement === eid) {
          const pack = await this.getPack(eid);
          if (pack && pack.layers && pack.layers.length) {
            const size = elementCanvas(pack);
            FM.scene.project.width = size.width; FM.scene.project.height = size.height;
            clampProjectDims(FM.scene.project);
            FM.scene.project.background = null;
            if (FM.resizeCanvas) FM.resizeCanvas();
            if (await this.insert(eid)) await arriveInElement();
          }
        }
        return existing.id;
      }
      const pack = await this.getPack(eid);
      if (!pack) return null;
      const size = elementCanvas(pack);
      const returnTo = tabId();
      const pid = await FM.projects.create({ name: meta.name || 'Element', width: size.width, height: size.height, elementDraft: true, ofElement: eid });
      if (!pid) return false;
      FM.scene.project.background = null;
      if (returnTo) FM.scene.project.returnTo = returnTo;
      const ok = await this.insert(eid);
      if (!ok) {
        if (returnTo && returnTo !== pid) { await FM.projects.open(returnTo, { confirmed: true }); await FM.projects.discardDraft(pid); }
        else await FM.projects.discardDraftAnyway(pid);
        return null;
      }
      await arriveInElement();
      return pid;
    },
    async commitDraft() {
      const P = FM.scene && FM.scene.project;
      const eid = P && P.ofElement;
      if (!eid) return false;
      const pid = tabId();
      const rec = pid && FM.projects.list().find(p => p.id === pid);
      if (!rec || !rec.elementDraft || (rec.ofElement && rec.ofElement !== eid)) return false;
      if (FM.storage && FM.storage.flushSync && !FM.storage.flushSync() && !FM.storage.lastWriteRefused()) return false;
      if (!this.list().some(e => e.id === eid)) return false;
      const liveLayers = (FM.scene.layers || []).length;
      if (!liveLayers) { const cur = await this.getPack(eid); if (cur && cur.layers && cur.layers.length) return false; }
      const ok = await this.updateFrom(eid, pid, P.name);
      if (!ok) return false;
      if (tabId() !== pid) { await FM.projects.discardDraft(pid); return true; }
      const list = FM.projects.list().filter(p => !p.elementDraft && !p.templateDraft && p.id !== pid);
      const back = (P.returnTo && list.some(p => p.id === P.returnTo)) ? P.returnTo : (list[0] && list[0].id);
      const home = await switchAwayTo(back);
      await FM.projects.discardDraft(pid);
      if (home) landOnHome();
      return true;
    },
    async updateFrom(eid, projectId, name) {
      const idx = this.list();
      const at = idx.findIndex(e => e.id === eid);
      if (at < 0) return false;
      const got = await packFromProject(projectId, false);
      if (!got || !got.pack.layers.length) return false;
      const pack = got.pack, id = got.srcId;
      let put = false;
      try {
        const db = await openDB();
        put = await idbPut(db, 'elem:' + eid, pack);
        db.close();
      } catch (e) { return false; }
      if (!put) return false;
      idx[at].count = pack.layers.length;
      libRename(idx[at], name);
      const th = liveThumbOf(id) || (await FM.projects.getThumb(id));
      if (th) idx[at].thumb = th;
      idx.unshift(idx.splice(at, 1)[0]);
      saveList(ELEM_INDEX, idx);
      return true;
    },
    async remove(eid) {
      saveList(ELEM_INDEX, this.list().filter(t => t.id !== eid));
      try { const db = await openDB(); await idbDel(db, 'elem:' + eid); db.close(); } catch (e) {}
    },
    async duplicate(eid) {
      const pack = await this.getPack(eid); if (!pack) return false;
      const meta = this.list().find(e => e.id === eid); if (!meta) return false;
      const nid = newId('e');
      FM._mediaBusy = (FM._mediaBusy || 0) + 1;
      let ok = false;
      try {
        const db = await openDB(); const put = await idbPut(db, 'elem:' + nid, pack); db.close();
        if (!put) throw new Error('pack refused');
        const idx = this.list();
        idx.unshift(Object.assign({}, meta, { id: nid, name: (meta.name || 'Element') + ' copy' }));
        ok = saveList(ELEM_INDEX, idx);
        if (!ok) { try { const db2 = await openDB(); await idbDel(db2, 'elem:' + nid); db2.close(); } catch (e) {} }
      } catch (e) { ok = false; }
      FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1);
      return ok;
    },
    async insert(eid) {
      const job = FM.jobBegin('elements.insert');
      try {
      let pack = null;
      try { const db = await openDB(); pack = await idbGet(db, 'elem:' + eid); db.close(); } catch (e) {}
      if (!pack) return false;
      const re = reIdLayers(pack.layers);
      if (FM.scene.layers.some(l => l.type === 'camera')) re.layers = re.layers.filter(l => l.type !== 'camera');
      const t0 = Math.min.apply(null, re.layers.length ? re.layers.map(l => l.start || 0) : [0]);
      { const F = FM.frames, by = F.here() - F.first(t0); re.layers.forEach(l => F.slide(l, by)); }
      landPack(re.layers);
      await hydratePack(re.layers, pack.media, re.map, 'elem:' + eid);
      const full = !!(FM.fullEditor && FM.fullEditor()), of = new Map(re.layers.map(l => [l.id, l]));
      const held = l => { for (let p = of.get(l.parent), n = 0; p && n < 64; p = of.get(p.parent), n++) if (p.type === 'group') return true; return false; }, tops = re.layers.filter(l => !(full && held(l)));
      FM.scene.selectedId = tops[0] ? tops[0].id : FM.scene.selectedId;
      FM.scene.selectedIds = tops.map(l => l.id);
      if (FM.refreshAll) FM.refreshAll();
      if (FM.history) FM.history.commit();
      FM.storage.autosave();
      return true;
      } finally { FM.jobEnd(job); }
    },
  };
  const FONT_INDEX = 'fm.fonts', FONT_EMBED_LIMIT = 4 * 1024 * 1024;
  const FONT_FAMILY = /^FMF[A-Za-z0-9]{1,60}$/;
  const FILE_FONTS = 100, ALL_FONTS = 1000;
  const _fontReg = new Set();
  function fontFileOk(file) {
    if (!file) return false;
    const n = (file.name || '').toLowerCase();
    return /\.(ttf|otf|woff2?|ttc)$/.test(n) || /^font\//.test(file.type || '') || (file.type || '').indexOf('font') >= 0;
  }
  function fontCard(id, file) {
    const family = 'FMF' + id.replace(/[^a-z0-9]/gi, '');
    const name = String(file.name || 'Custom font').replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Custom font';
    return { id: id, name: name, family: family, css: family + ', sans-serif' };
  }
  async function registerFace(family, file) {
    if (!file || !window.FontFace) return false;
    try { const ff = new FontFace(family, await file.arrayBuffer()); await ff.load(); document.fonts.add(ff);
      FM.fonts.faceLoaded();
      return true; }
    catch (e) { return false; }
  }

  FM.fonts = {
    faceLoaded() {
      FM.fontGen = (FM.fontGen || 0) + 1;
      if (FM.requestRender) FM.requestRender();
      return FM.fontGen;
    },
    list() { return listFor(FONT_INDEX); },
    async rehydrateAll() {
      const pending = this.list().filter(f => f && f.id && !_fontReg.has(f.id));
      if (!pending.length) return;
      let any = false;
      try {
        const db = await openDB();
        for (const f of pending) {
          const rec = await idbGet(db, 'font:' + f.id);
          if (rec && rec.file && await registerFace(f.family, rec.file)) { _fontReg.add(f.id); any = true; }
        }
        db.close();
      } catch (e) {}
      if (any && FM.requestRender) FM.requestRender();
    },
    async getFile(id) { try { const db = await openDB(); const r = await idbGet(db, 'font:' + id); db.close(); return r && r.file ? r.file : null; } catch (e) { return null; } },
    async import(file) {
      if (!fontFileOk(file)) { if (FM.toast) FM.toast('Pick a .ttf, .otf or .woff font file'); return null; }
      const id = newId('f');
      const card = fontCard(id, file), family = card.family;
      if (!await registerFace(family, file)) { if (FM.toast) FM.toast("Couldn't read that font file"); return null; }
      _fontReg.add(id);
      let put = false;
      try { const db = await openDB(); put = await idbPut(db, 'font:' + id, { file: file }); db.close(); } catch (e) {}
      if (!put) {
        _fontReg.delete(id);
        if (FM.toast) FM.toast('Storage is full. That font could not be saved');
        return null;
      }
      const idx = this.list(); idx.push(card);
      if (!saveList(FONT_INDEX, idx)) {
        _fontReg.delete(id);
        try { const db2 = await openDB(); await idbDel(db2, 'font:' + id); db2.close(); } catch (e) {}
        if (FM.toast) FM.toast('Storage is full. That font could not be saved');
        return null;
      }
      if (FM.requestRender) FM.requestRender();
      if (FM.toast) FM.toast('Font “' + card.name + '” added');
      return card;
    },
    async remove(id) {
      saveList(FONT_INDEX, this.list().filter(f => f.id !== id));
      try { const db = await openDB(); await idbDel(db, 'font:' + id); db.close(); } catch (e) {}
    },
    pick(onDone) {
      const input = document.createElement('input'); input.type = 'file';
      input.accept = '.ttf,.otf,.woff,.woff2,.ttc,font/*'; input.style.display = 'none';
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0]; input.remove();
        if (!file) return;
        const rec = await this.import(file);
        if (rec && onDone) onDone(rec);
      });
      document.body.appendChild(input); input.click();
    },
    async applyEmbedded(fontsObj, came) {
      if (!fontsObj) return 0;
      if (typeof fontsObj !== 'object' || Array.isArray(fontsObj)) return 1;
      const haveFam = new Set(this.list().map(f => f.family));
      const keys = Object.keys(fontsObj);
      let failed = Math.max(0, keys.length - FILE_FONTS);
      for (const key of keys.slice(0, FILE_FONTS)) {
        const fd = fontsObj[key];
        const name = (fd && typeof fd.name === 'string' && fd.name.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 200)) || 'Imported font';
        if (!fd || typeof fd.family !== 'string' || !FONT_FAMILY.test(fd.family)) { failed++; continue; }
        if (haveFam.has(fd.family)) continue;
        if (this.list().length >= ALL_FONTS) { failed++; continue; }
        let file = null;
        try { file = await dataURLToFile(fd.dataURL, name); } catch (e) {}
        if (!file || !await registerFace(fd.family, file)) { failed++; continue; }
        const nid = newId('f'); _fontReg.add(nid);
        let put = false;
        try { const db = await openDB(); put = await idbPut(db, 'font:' + nid, { file: file }); db.close(); } catch (e) {}
        if (!put) { _fontReg.delete(nid); failed++; continue; }
        const idx = this.list();
        const twice = idx.some(f => f && f.family === fd.family);
        if (!twice) idx.push({ id: nid, name: name, family: fd.family, css: fd.family + ', sans-serif' });
        if (twice || !saveList(FONT_INDEX, idx)) {
          _fontReg.delete(nid); if (!twice) failed++;
          try { const db2 = await openDB(); await idbDel(db2, 'font:' + nid); db2.close(); } catch (e) {}
          if (!twice) continue;
        } else if (came) came.push(nid);
        haveFam.add(fd.family);
      }
      return failed;
    },
  };
  window.addEventListener('pagehide', () => { if (FM.scene) FM.storage.flushSync(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && FM.scene) FM.storage.flushSync(); });
  window.addEventListener('beforeunload', e => {
    if (!FM.scene) return;
    FM.storage.flushSync();
    if (unsavedOnScreen()) { e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') lookAgain(); });
  window.addEventListener('pageshow', e => { if (e.persisted && boundId && !onScreenOnly()) window.location.reload(); });
})(window.FM);
