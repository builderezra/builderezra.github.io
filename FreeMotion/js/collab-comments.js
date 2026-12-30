window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const CM = {};
  const LIM = C.LIMITS || {};
  const MAX_TEXT = LIM.COMMENT || 2000, MAX_COMMENTS = LIM.COMMENTS || 500, MAX_REPLIES = LIM.REPLIES || 200;
  const PALETTE = ['#ff6b6b', '#ff9f43', '#a3e635', '#a78bfa', '#f472b6', '#6366f1', '#d4a373', '#e879f9'];
  const GREY = '#8a8f98';
  const ID_RE = /^[\w.-]{1,64}$/;

  let installed = false;
  let unRebuilt = null;
  let scrim = null, card = null, listEl = null, composer = null;
  let showResolved = false, replyFor = null, replyDraft = '', focusId = null;
  let seen = null, seenPid, seenProj = null, unread = 0;
  function el(tag, cls, text) { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; }
  function btn(cls, text, fn) { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function cleanName(s) { if (FM.collab && FM.collab.ui && FM.collab.ui.cleanName) return FM.collab.ui.cleanName(s); return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, LIM.NAME || 32); }
  function cleanColor(c) { const s = String(c == null ? '' : c).toLowerCase(); return PALETTE.indexOf(s) >= 0 ? s : null; }
  function initials(name) {
    const w = cleanName(name).split(/\s+/).filter(Boolean);
    if (!w.length) return '?';
    return ((Array.from(w[0])[0] || '') + (w.length > 1 ? (Array.from(w[w.length - 1])[0] || '') : '')).toUpperCase();
  }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function rid(prefix) {
    let s = '';
    const a = new Uint8Array(8);
    try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256); }
    for (let i = 0; i < 8; i++) s += (a[i] % 36).toString(36);
    return prefix + s;
  }
  function fmtTime(t) {
    const s = Math.max(0, Math.floor(+t || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function hostNow() {
    const s = C.session;
    const offset = s && !s.isOwner && typeof s.hostOffset === 'number' ? s.hostOffset : 0;
    return Date.now() + offset;
  }
  function ago(at) {
    const m = Math.round((hostNow() - (+at || 0)) / 60000);
    if (!(m >= 1)) return 'just now';
    if (m < 60) return m + ' min ago';
    const h = Math.round(m / 60);
    if (h < 24) return h + ' h ago';
    try { return new Date(+at).toLocaleDateString(); } catch (e) { return ''; }
  }
  function list() {
    const P = FM.scene && FM.scene.project;
    return (P && Array.isArray(P.comments)) ? P.comments : [];
  }
  function ensureList() {
    const P = FM.scene.project;
    if (!Array.isArray(P.comments)) P.comments = [];
    return P.comments;
  }
  function role() { return C.myRole ? C.myRole() : 'owner'; }
  function myMid() { const s = C.session; return (s && C.active && !s.isOwner && s.mid) ? s.mid : 'o'; }
  function me() {
    const p = (C.ui && C.ui.getProfile) ? C.ui.getProfile() : null;
    return { mid: myMid(), name: (p && p.name) || 'You', color: (p && p.color) || GREY };
  }
  function mine(x) { return !!x && isObj(x.by) && x.by.mid === myMid(); }
  CM.canWrite = function () { return role() !== 'viewer'; };
  function canChange(x) { const r = role(); return r === 'owner' || r === 'editor' || (r === 'commenter' && mine(x)); }
  function findComment(id) { const l = list(); for (let i = 0; i < l.length; i++) if (l[i] && l[i].id === id) return l[i]; return null; }
  function layerName(lid) {
    if (typeof lid !== 'string' || !FM.layerById) return null;
    const L = FM.layerById(FM.scene, lid);
    return L ? (L.name || 'Layer') : null;
  }
  function commit() {
    if (FM.history && FM.history.commit) FM.history.commit();
    if (FM.storage && FM.storage.markDirty) FM.storage.markDirty();
  }
  function changed() { CM.paintMarks(); render(); notify(); }
  function notify() { if (C.ui && C.ui.onComments) { try { C.ui.onComments(); } catch (e) {} } }

  CM.count = function () { return list().filter(function (c) { return c && !c.resolved; }).length; };
  CM.list = function () { return list().slice(); };
  const r3 = v => Math.round(v * 1000) / 1000;
  function anchorPin(c) {
    if (!(FM.editor && FM.editor.isSimple && FM.editor.isSimple()) || typeof c.t !== 'number') return;
    const t = c.t, covers = l => l && t >= (+l.start || 0) - 1e-9 && t < (+l.start || 0) + (+l.duration || 0) - 1e-9;
    let layer = c.lid ? FM.layerById(FM.scene, c.lid) : null;
    if (!covers(layer)) {
      layer = null;
      try { const R = FM.spine.read(FM.scene), e = FM.spine.mainAtTime(R, t); if (e && !e.slot) layer = FM.layerById(FM.scene, e.id); } catch (e) { layer = null; }
    }
    delete c.lid; delete c.ls; delete c.lo;
    if (!layer || !ID_RE.test(layer.id)) return;
    c.lid = layer.id;
    const m = FM.media && FM.media.get && FM.media.get(layer.id);
    if (layer.type === 'video' && !layer.audioOnly && m && m.duration > 0) { const v = FM.layerLocalTime(layer, t); if (v != null && isFinite(v)) c.ls = r3(v); }
    else if (FM.fxLocalTime) { const v = FM.fxLocalTime(layer, t); if (isFinite(v)) c.lo = r3(v); }
  }
  CM._anchorPin = anchorPin;
  CM.pinTime = function (c, layers) {
    if (!c || typeof c.t !== 'number' || !isFinite(c.t)) return c && c.t;
    if (!c.lid || (c.ls == null && c.lo == null)) return c.t;
    const scn = Array.isArray(layers) ? { layers: layers } : FM.scene;
    const base = FM.layerById(scn, c.lid); if (!base) return c.t;
    const cands = [base].concat(base.splitOf ? scn.layers.filter(function (l) { return l !== base && l.splitOf === base.splitOf; }) : []);
    let best = null, bd = Infinity;
    for (let i = 0; i < cands.length; i++) {
      const l = cands[i], s = +l.start || 0, d = +l.duration || 0;
      if (c.ls != null && l.type === 'video') {
        const tot = FM.layerSourceAdvance ? FM.layerSourceAdvance(l, d) : d, lo = +l.trimStart || 0, hi = lo + tot;
        if (c.ls >= lo - 1e-6 && c.ls <= hi + 1e-6) {
          let a = s, b = s + d - 1e-6, fa = FM.layerLocalTime(l, a);
          const inc = FM.layerLocalTime(l, b) >= fa;
          for (let k = 0; k < 50; k++) { const mid = (a + b) / 2, v = FM.layerLocalTime(l, mid); if ((v < c.ls) === inc) a = mid; else b = mid; }
          return r3((a + b) / 2);
        }
        const dist = c.ls < lo ? lo - c.ls : c.ls - hi; if (dist < bd) { bd = dist; best = c.ls < lo ? (l.reversed ? s + d : s) : (l.reversed ? s : s + d); }
      } else if (c.lo != null) {
        const off = parseFloat(l.fxTimeOffset); const o0 = isFinite(off) ? off : 0;
        if (c.lo >= o0 - 1e-6 && c.lo < o0 + d) return s + c.lo - o0;
        const dist = c.lo < o0 ? o0 - c.lo : c.lo - (o0 + d); if (dist < bd) { bd = dist; best = c.lo < o0 ? s : s + d; }
      }
    }
    return best != null ? best : c.t;
  };
  FM.remapCommentPins = function (project, oldLayers, map) {
    if (!project || !Array.isArray(project.comments)) return 0;
    let n = 0;
    project.comments.forEach(function (c) {
      if (!c || typeof c !== 'object' || (c.ls == null && c.lo == null && c.cu == null)) return;
      const nid = c.lid && map ? map[c.lid] : null;
      if (typeof nid === 'string') { c.lid = nid; n++; return; }
      const t = CM.pinTime(c, oldLayers);
      if (typeof t === 'number' && isFinite(t)) c.t = t;
      delete c.lid; delete c.ls; delete c.lo; delete c.cu; delete c.co; n++;
    });
    return n;
  };
  CM.add = function (text, opts) {
    const o = opts || {};
    const tx = String(text == null ? '' : text).trim().slice(0, MAX_TEXT);
    if (!tx || !CM.canWrite()) return null;
    const l = ensureList();
    if (l.length >= MAX_COMMENTS) { say('This project has ' + MAX_COMMENTS + ' comments. Delete some first to add another'); return null; }
    const c = { id: rid('c_'), by: me(), at: hostNow(), text: tx, replies: [] };
    if (o.pin !== false) {
      c.t = Math.round((+FM.time || 0) * 1000) / 1000;
      const sel = FM.scene.selectedId;
      if (typeof sel === 'string' && ID_RE.test(sel) && FM.layerById && FM.layerById(FM.scene, sel)) c.lid = sel;
      anchorPin(c);
    }
    l.push(c);
    see(c, null);
    commit(); changed();
    return c.id;
  };
  CM.reply = function (cid, text) {
    const c = findComment(cid);
    const tx = String(text == null ? '' : text).trim().slice(0, MAX_TEXT);
    if (!c || !tx || !CM.canWrite()) return null;
    if (!Array.isArray(c.replies)) c.replies = [];
    if (c.replies.length >= MAX_REPLIES) return null;
    const r = { id: rid('r_'), by: me(), at: hostNow(), text: tx };
    c.replies.push(r);
    see(c, r);
    commit(); changed();
    return r.id;
  };
  CM.resolve = function (cid, on) {
    const c = findComment(cid);
    if (!c || !canChange(c)) return false;
    c.resolved = !!on;
    commit(); changed();
    return true;
  };
  CM.edit = function (cid, rid_, text) {
    const c = findComment(cid);
    if (!c) return false;
    const x = rid_ ? (Array.isArray(c.replies) ? c.replies.filter(function (r) { return r && r.id === rid_; })[0] : null) : c;
    const tx = String(text == null ? '' : text).trim().slice(0, MAX_TEXT);
    if (!x || !tx || !canChange(x)) return false;
    x.text = tx;
    commit(); changed();
    return true;
  };
  CM.remove = function (cid, rid_) {
    const l = list();
    const i = l.findIndex(function (c) { return c && c.id === cid; });
    if (i < 0) return false;
    if (rid_) {
      const rs = Array.isArray(l[i].replies) ? l[i].replies : [];
      const j = rs.findIndex(function (r) { return r && r.id === rid_; });
      if (j < 0 || !canChange(rs[j])) return false;
      rs.splice(j, 1);
    } else {
      if (!canChange(l[i])) return false;
      l.splice(i, 1);
    }
    commit(); changed();
    return true;
  };
  function say(msg) {
    const n = composer && composer.querySelector('.cc-say');
    if (n) { n.textContent = msg; n.classList.remove('hidden'); return; }
    if (FM.toast) FM.toast(msg, 3200);
  }
  function key(c, r) { return r ? 'r:' + c.id + ':' + r.id : 'c:' + c.id; }
  function see(c, r) { if (seen && c && typeof c.id === 'string') seen[key(c, r)] = 1; }
  function eachItem(fn) {
    list().forEach(function (c) {
      if (!isObj(c) || typeof c.id !== 'string') return;
      fn(c, null);
      (Array.isArray(c.replies) ? c.replies : []).forEach(function (r) { if (isObj(r) && typeof r.id === 'string') fn(c, r); });
    });
  }
  function scan() {
    const pid = (FM.storage && FM.storage.openProjectId) ? FM.storage.openProjectId() : null;
    const proj = FM.scene && FM.scene.project;
    if (!seen || pid !== seenPid || proj !== seenProj) {
      if (!seen || pid !== seenPid) unread = 0;
      seen = Object.create(null); seenPid = pid; seenProj = proj;
      eachItem(function (c, r) { seen[key(c, r)] = 1; });
      return [];
    }
    const fresh = [];
    const self = myMid();
    eachItem(function (c, r) {
      const k = key(c, r);
      if (seen[k]) return;
      seen[k] = 1;
      const x = r || c;
      if (!isObj(x.by) || x.by.mid === self) return;
      fresh.push({ name: cleanName(x.by.name) || 'Someone', reply: !!r });
    });
    if (fresh.length && !CM.isOpen()) unread = Math.min(999, unread + fresh.length);
    return fresh;
  }
  function announce(fresh) {
    if (!fresh.length || CM.isOpen() || !FM.toast) return;
    const names = [];
    fresh.forEach(function (f) { if (names.indexOf(f.name) < 0) names.push(f.name); });
    const msg = names.length > 1 ? fresh.length + ' new comments'
      : names[0] + (fresh.every(function (f) { return f.reply; }) ? ' replied' : ' commented');
    const home = FM.home && FM.home.isOpen && FM.home.isOpen();
    FM.toast(msg, 3600, home ? undefined : function () { CM.open(); });
  }
  CM.unread = function () { return installed ? unread : 0; };
  CM.carryUnread = function (pid, n) {
    if (!installed || !(n > 0)) return false;
    scan();
    if (!pid || seenPid !== pid) return false;
    unread = Math.min(999, Math.max(unread, n | 0));
    if (C.ui && C.ui.syncCmt) { try { C.ui.syncCmt(); } catch (e) {} }
    return true;
  };
  const HEAD_HALF = 17;
  CM.atHead = function () {
    if (!installed || !FM.timeline || !FM.timeline.timeToX) return null;
    const pins = list().filter(function (c) { return c && !c.resolved && typeof c.t === 'number' && isFinite(c.t) && typeof c.id === 'string'; });
    if (!pins.length) return null;
    const hx = FM.timeline.timeToX(+FM.time || 0);
    let best = null, bd = HEAD_HALF;
    pins.forEach(function (c) {
      const d = Math.abs(FM.timeline.timeToX(CM.pinTime(c)) - hx);
      if (d <= bd) { bd = d; best = c; }
    });
    return best ? best.id : null;
  };
  CM.syncHead = function () {
    const cl = document.getElementById('tl-centerline');
    if (!cl) return;
    const id = CM.atHead();
    cl.classList.toggle('on-comment', !!id);
    refreshPinLabel();
    const head = document.getElementById('tl-headtap');
    if (id) {
      const c = findComment(id);
      cl.style.setProperty('--cm-peer', cleanColor(c && c.by && c.by.color) || GREY);
      if (head) head.setAttribute('aria-label', 'Open the comment from ' + (cleanName(c && c.by && c.by.name) || 'someone') + ' here');
    } else {
      cl.style.removeProperty('--cm-peer');
      if (head && /^Open the comment/.test(head.getAttribute('aria-label') || '')) head.setAttribute('aria-label', 'Add or remove a benchmark at the playhead');
    }
  };
  CM.paintMarks = function () {
    const at = FM.timeline && FM.timeline.host ? FM.timeline.host() : null, ruler = at && at.simple ? at.inner : document.getElementById('tl-ruler');
    document.querySelectorAll('.tl-cmark').forEach(function (n) { n.remove(); });
    if (installed) scan();
    if (C.ui && C.ui.syncCmt) { try { C.ui.syncCmt(); } catch (e) {} }
    if (!installed || !ruler || !at) return 0;
    const off = at.simple ? 0 : ruler.offsetLeft || 0;
    let n = 0;
    list().forEach(function (c) {
      if (!c || c.resolved || typeof c.t !== 'number' || !isFinite(c.t) || typeof c.id !== 'string') return;
      const m = el('button', 'tl-cmark');
      m.type = 'button';
      m.setAttribute('data-cid', c.id);
      m.style.left = (at.timeToX(CM.pinTime(c)) - off) + 'px';
      m.style.setProperty('--peer', cleanColor(c.by && c.by.color) || GREY);
      const who = cleanName(c.by && c.by.name) || 'Someone';
      m.setAttribute('aria-label', 'Comment from ' + who + ' at ' + fmtTime(CM.pinTime(c)));
      m.title = who + ': ' + String(c.text || '').slice(0, 80);
      m.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      m.addEventListener('click', function (e) { e.stopPropagation(); CM.open({ at: c.id }); });
      ruler.appendChild(m);
      n++;
    });
    CM.syncHead();
    return n;
  };
  CM.isOpen = function () { return !!card && card.isConnected; };
  CM.open = function (opts) {
    const o = opts || {};
    if (!installed) return null;
    if (C.ui && C.ui.close) { try { C.ui.close(); } catch (e) {} }
    CM.close();
    focusId = typeof o.at === 'string' ? o.at : null;
    if (focusId) { const f = findComment(focusId); if (f && f.resolved) showResolved = true; }
    scrim = el('div', 'np-scrim np-up cc-scrim');
    card = el('div', 'np-card cc-card');
    card.id = 'collab-comments';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Comments');
    const head = el('div', 'np-head');
    head.appendChild(el('div', 'np-title cc-title', ''));
    head.appendChild(btn('btn np-done cc-done', 'Done', CM.close));
    card.appendChild(head);
    listEl = el('div', 'cc-list');
    card.appendChild(listEl);
    composer = el('div', 'cc-comp');
    card.appendChild(composer);
    scrim.appendChild(card);
    document.body.appendChild(scrim);
    document.body.classList.add('cc-open');
    scan(); unread = 0;
    if (C.ui && C.ui.syncCmt) { try { C.ui.syncCmt(); } catch (e) {} }
    let downOnScrim = false;
    scrim.addEventListener('pointerdown', function (e) { downOnScrim = e.target === scrim; });
    scrim.addEventListener('click', function (e) { if (e.target === scrim && downOnScrim) CM.close(); downOnScrim = false; });
    card._esc = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); CM.close(); } };
    window.addEventListener('keydown', card._esc, true);
    drawComposer();
    render();
    if (focusId) {
      const t = Array.from(card.querySelectorAll('.cc-c')).filter(function (n) { return n.getAttribute('data-cid') === focusId; })[0];
      if (t) { t.classList.add('cc-focus'); try { t.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    }
    return card;
  };
  CM.close = function () {
    if (card && card._esc) window.removeEventListener('keydown', card._esc, true);
    if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
    document.body.classList.remove('cc-open');
    scrim = card = listEl = composer = null;
    replyFor = null; replyDraft = '';
  };
  function drawComposer() {
    if (!composer) return;
    const was = composer.querySelector('textarea');
    const draft = was ? was.value : '';
    composer.textContent = '';
    composer.classList.toggle('cc-ro', !CM.canWrite());
    if (!CM.canWrite()) {
      composer.appendChild(el('div', 'cc-note', 'Viewers can only read'));
      return;
    }
    const note = el('div', 'cc-note cc-say hidden');
    note.setAttribute('role', 'status');
    composer.appendChild(note);
    const ta = el('textarea', 'cc-input');
    ta.rows = 1;
    ta.maxLength = MAX_TEXT;
    ta.placeholder = 'Add a comment…';
    ta.setAttribute('aria-label', 'Add a comment');
    ta.value = draft;
    const grow = function () { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', grow);
    composer.appendChild(ta);
    const row = el('div', 'cc-comprow');
    const lab = el('label', 'cc-pinbox');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = true;
    lab.appendChild(cb);
    lab.appendChild(el('span', 'cc-pinlabel', pinLabelText()));
    row.appendChild(lab);
    row.appendChild(btn('cc-post', 'Post', function () {
      const v = ta.value;
      if (!v.trim()) { ta.focus(); return; }
      ta.blur();
      if (CM.add(v, { pin: cb.checked })) { ta.value = ''; grow(); note.classList.add('hidden'); }
    }));
    composer.appendChild(row);
  }

  function pinLabelText() {
    const ln = layerName(FM.scene.selectedId);
    return ln ? 'Pin to “' + ln.slice(0, 32) + '” at ' + fmtTime(FM.time) : 'At ' + fmtTime(FM.time) + ' on the timeline';
  }
  function refreshPinLabel() {
    const n = composer && composer.querySelector('.cc-pinlabel');
    if (n) n.textContent = pinLabelText();
  }
  CM._refreshPinLabel = refreshPinLabel;
  function avatar(by) {
    const a = el('span', 'cc-av', initials(by && by.name));
    a.style.background = cleanColor(by && by.color) || GREY;
    return a;
  }
  function byline(x) {
    const top = el('div', 'cc-top');
    top.appendChild(avatar(x.by));
    top.appendChild(el('span', 'cc-name', cleanName(x.by && x.by.name) || 'Someone'));
    if (C.active && x.by && x.by.mid === 'o') top.appendChild(el('span', 'cc-owner', 'Owner'));
    top.appendChild(el('span', 'cc-time', '· ' + ago(x.at)));
    return top;
  }
  function moreMenu(anchor, c, r) {
    const x = r || c;
    const items = [];
    if (canChange(x)) {
      items.push({ label: 'Edit', action: function () {
        if (!FM.ask) return;
        FM.ask({ title: r ? 'Edit reply' : 'Edit comment', input: { value: x.text || '', multiline: true }, ok: 'Save' }).then(function (v) {
          if (v != null && String(v).trim()) CM.edit(c.id, r ? r.id : null, v);
        });
      } });
      items.push({ label: 'Delete', danger: true, action: function () { CM.remove(c.id, r ? r.id : null); } });
    }
    if (!items.length || !FM.contextMenu) return;
    const b = anchor.getBoundingClientRect();
    FM.contextMenu.show(b.left, b.bottom + 4, items, { from: b, opener: anchor });
  }

  function render() {
    if (!listEl || !card) return;
    const all = list().filter(function (c) { return isObj(c) && typeof c.id === 'string'; });
    const open = all.filter(function (c) { return !c.resolved; }).sort(function (a, b) { return (+b.at || 0) - (+a.at || 0); });
    const done = all.filter(function (c) { return c.resolved; }).sort(function (a, b) { return (+b.at || 0) - (+a.at || 0); });
    const title = card.querySelector('.cc-title');
    if (title) title.textContent = open.length ? 'Comments · ' + open.length + ' open' : 'Comments';
    const keepScroll = listEl.scrollTop;
    listEl.textContent = '';
    if (!all.length) listEl.appendChild(el('div', 'cc-empty', 'No comments yet.'));
    open.forEach(function (c) { listEl.appendChild(thread(c)); });
    if (done.length) {
      listEl.appendChild(btn('cc-resolved', done.length + ' resolved: ' + (showResolved ? 'hide' : 'show'), function () { showResolved = !showResolved; render(); }));
      if (showResolved) done.forEach(function (c) { listEl.appendChild(thread(c)); });
    }
    listEl.scrollTop = keepScroll;
  }

  function thread(c) {
    const d = el('div', 'cc-c' + (c.resolved ? ' cc-done' : '') + (c.id === focusId ? ' cc-focus' : ''));
    d.setAttribute('data-cid', c.id);
    d.appendChild(byline(c));
    if (typeof c.t === 'number' && isFinite(c.t)) {
      const ln = layerName(c.lid);
      d.appendChild(btn('cc-pin', (ln ? 'on “' + ln.slice(0, 32) + '” ' : '') + 'at ' + fmtTime(CM.pinTime(c)), function () {
        if (FM.setTime) FM.setTime(CM.pinTime(c));
        if (ln && FM.selectLayer && FM.layerById(FM.scene, c.lid) && !C.readOnly()) FM.selectLayer(c.lid);
        refreshPinLabel();
      }));
    }
    d.appendChild(el('div', 'cc-text', String(c.text || '')));
    (Array.isArray(c.replies) ? c.replies : []).forEach(function (r) {
      if (!isObj(r)) return;
      const rd = el('div', 'cc-reply');
      rd.setAttribute('data-rid', String(r.id || ''));
      const top = byline(r);
      if (canChange(r)) {
        const more = btn('cc-more cc-rmore', '⋯', function () { moreMenu(more, c, r); });
        more.setAttribute('aria-label', 'More for this reply');
        top.appendChild(more);
      }
      rd.appendChild(top);
      rd.appendChild(el('div', 'cc-text', String(r.text || '')));
      d.appendChild(rd);
    });
    const acts = el('div', 'cc-acts');
    if (CM.canWrite()) acts.appendChild(btn('cc-replybtn', 'Reply', function () { replyFor = replyFor === c.id ? null : c.id; replyDraft = ''; render(); focusReply(); }));
    if (canChange(c)) acts.appendChild(btn('cc-resolve', c.resolved ? 'Reopen' : 'Resolve', function () { CM.resolve(c.id, !c.resolved); }));
    if (canChange(c)) {
      const more = btn('cc-more', '⋯', function () { moreMenu(more, c, null); });
      more.setAttribute('aria-label', 'More for this comment');
      acts.appendChild(more);
    }
    if (acts.children.length) d.appendChild(acts);
    if (replyFor === c.id && CM.canWrite()) {
      const box = el('div', 'cc-replybox');
      const ta = el('textarea', 'cc-input cc-replyinput');
      ta.rows = 1; ta.maxLength = MAX_TEXT; ta.placeholder = 'Reply…';
      ta.setAttribute('aria-label', 'Reply');
      ta.value = replyDraft;
      ta.addEventListener('input', function () { replyDraft = ta.value; });
      box.appendChild(ta);
      box.appendChild(btn('cc-post cc-replypost', 'Reply', function () {
        const v = ta.value;
        if (!v.trim()) { ta.focus(); return; }
        ta.blur();
        const cid = replyFor;
        replyFor = null; replyDraft = '';
        CM.reply(cid, v);
      }));
      d.appendChild(box);
    }
    return d;
  }
  function focusReply() { if (!card) return; const t = card.querySelector('.cc-replyinput'); if (t) try { t.focus(); } catch (e) {} }
  CM.onChange = function () { const fresh = installed ? scan() : []; CM.paintMarks(); render(); announce(fresh); notify(); };
  CM.onRole = function () { if (card) { drawComposer(); render(); } };
  CM.install = function () {
    if (installed) return;
    installed = true;
    if (FM.timeline && FM.timeline.onRebuilt) unRebuilt = FM.timeline.onRebuilt(function () { CM.paintMarks(); });
    CM.paintMarks();
  };
  CM.uninstall = function () {
    installed = false;
    seen = null; seenPid = undefined; seenProj = null; unread = 0;
    if (unRebuilt) { try { unRebuilt(); } catch (e) {} unRebuilt = null; }
    CM.close();
    document.querySelectorAll('.tl-cmark').forEach(function (n) { n.remove(); });
    CM.syncHead();
    showResolved = false;
    if (C.ui && C.ui.syncCmt) { try { C.ui.syncCmt(); } catch (e) {} }
  };
  CM.installed = function () { return installed; };
  CM.face = avatar;
  CM.author = me;

  C.comments = CM;

})(window.FM);
