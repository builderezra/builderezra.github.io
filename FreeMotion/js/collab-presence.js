window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const PZ = {};
  const LIM = C.LIMITS || {};
  const P_ = C.path;
  const RATE_PC = 15, RATE_PHONE = 10;
  const HOST_HZ = 15;
  const HEARTBEAT = 2000;
  const OFFLINE_AFTER = LIM.OFFLINE_AFTER || 6000;
  const FADE_AFTER = 10000;
  const PURGE_AFTER = LIM.PRESENCE_PURGE || 60000;
  const LEASE_EXPIRY = LIM.LEASE_EXPIRY || 30000;
  const PTR_IDLE = 5000;
  const TAP_MS = 600;
  const TAP_KEEP = 1200;
  const MAX_SEL = 64, MAX_MSG = 1024;
  const ACCEPT_PER_SEC = LIM.PRESENCE_PER_SEC || 30;
  const FOLLOW_SLACK = 0.4;
  const FOLLOW_STALE = HEARTBEAT + 1000, FOLLOW_FROZEN = 1000;
  const ROSTER_GAP = 500;
  const BUSY_BYTES = 64 * 1024;
  const PR_WRAP = 40;
  const TOOLS = ['text', 'mask', 'points', 'crop', 'fill', 'draw', 'motion', 'touchup', 'track', 'graph'];
  const ACTS = ['drag', 'trim', 'type', 'scrub', 'export'];
  const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const MID_RE = /^[a-z0-9]{1,12}$/;
  const PALETTE = ['#ff6b6b', '#ff9f43', '#a3e635', '#a78bfa', '#f472b6', '#6366f1', '#d4a373', '#e879f9'];
  const GREY = '#8a8f98';
  function table(o) { const t = Object.create(null); Object.keys(o).forEach(function (k) { t[k] = o[k]; }); return t; }
  function own(t, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(t, k) ? t[k] : null; }
  const AF_LABELS = table({
    opacity: 'Opacity', x: 'Position', y: 'Position', scale: 'Scale', scaleX: 'Width', scaleY: 'Height',
    rotation: 'Rotation', skewX: 'Skew', skewY: 'Skew', anchorX: 'Anchor', anchorY: 'Anchor',
    text: 'the text', fill: 'Colour', color: 'Colour', stroke: 'Outline', strokeWidth: 'Outline',
    fontSize: 'Text size', font: 'Font', volume: 'Volume', speed: 'Speed', blend: 'Blending',
    start: 'Timing', duration: 'Timing', trimIn: 'Trim', trimOut: 'Trim', params: 'an effect',
    effects: 'Effects', masks: 'a mask', captions: 'Captions', name: 'the name'
  });
  const PN_LABELS = table({
    color: 'Colouring & Media', border: 'Outline & Shadows', blend: 'Mixing', transform: 'Position / Scale',
    speed: 'Speed', volume: 'Volume', element: 'Element Properties', editgroup: 'Edit Group',
    followers: 'Followers', captions: 'Captions', presets: 'Presets', effects: 'Effects', cameraopts: 'Lens', moves: 'Moves', tts: 'Text to Voice'
  });
  let S = null;
  let autoTick = true;
  let timer = null;
  let now = function () { return Date.now(); };
  const people = Object.create(null);
  let myMid = null;
  let mySeq = 0, lastSent = '', lastSentAt = 0, lastTry = 0;
  let ptr = null, ptrAt = 0;
  let myTap = null, tapK = 0;
  let lastOnline = true;
  let localSig = '';
  const hp = Object.create(null);
  let hostDirty = Object.create(null);
  let lastFan = 0, lastFull = 0, forceFull = false, rosterSig = '';
  let ownerPr = null;
  let mySeqHost = 0;
  let prN = -1;
  let roster = [];
  let hostAt = 0;
  let following = null, followPri = null, followBound = null, followName = '';
  let peopleSig = '';
  let layerEl = null, chipEl = null, inspEl = null, layerHidden = null;
  const boxPool = [], ptrPool = [], headPool = [], edgePool = [];
  let painted = [];
  let drawRaf = 0, edgeRaf = 0;
  let unRebuilt = null;
  const bound = [];
  function el(tag, cls, text) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function on(target, type, fn, opts) { if (!target) return; target.addEventListener(type, fn, opts); bound.push([target, type, fn, opts]); }
  function isId(v) { return typeof v === 'string' && ID_RE.test(v); }
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function cleanName(s) {
    if (C.ui && C.ui.cleanName) return C.ui.cleanName(s);
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 32);
  }
  function cleanColor(c) { const s = String(c == null ? '' : c).toLowerCase(); return PALETTE.indexOf(s) >= 0 ? s : null; }
  function initials(name) {
    const w = cleanName(name).split(/\s+/).filter(Boolean);
    if (!w.length) return '?';
    const a = Array.from(w[0])[0] || '';
    const b = w.length > 1 ? (Array.from(w[w.length - 1])[0] || '') : (Array.from(w[0])[1] || '');
    return (a + (w.length > 1 ? b : '')).toUpperCase() || '?';
  }
  function isPhone() { try { return window.matchMedia('(max-width: 700px)').matches; } catch (e) { return false; } }
  function coarse() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function setting(k) { try { const v = FM.settings && FM.settings.get ? FM.settings.get(k) : undefined; return v === undefined ? true : !!v; } catch (e) { return true; } }
  function toast(m) { if (FM.toast) try { FM.toast(m, 2800); } catch (e) {} }
  const LEASED = [
    ['text', 'textEdit', function (t) { return t.isActive(); }],
    ['mask', 'maskTool', function (t) { return t.isActive(); }],
    ['points', 'pointEdit', function (t) { return t.isActive() && !(t.isEmbedded && t.isEmbedded()); }],
    ['crop', 'cropTool', function (t) { return t.isActive(); }],
    ['motion', 'motionPath', function (t) { return t.isActive(); }],
    ['touchup', 'touchupTool', function (t) { return t.isOpen(); }],
    ['track', 'tracker', function (t) { return t.isPicking(); }],
    ['draw', 'drawTools', function () { return !!(FM.drawTool && FM.drawTool.active); }],
    ['graph', 'graphEditor', function (t) { return t.isActive(); }]
  ];
  const PASSIVE = [
    ['fill', 'fillDrag', function (t) { return t.isActive(); }],
    ['points', 'pointEdit', function (t) { return t.isActive(); }]
  ];
  function probe(list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i], tool = FM[p[1]];
      if (!tool) continue;
      let live = false;
      try { live = !!p[2](tool); } catch (e) { live = false; }
      if (!live) continue;
      let lid = null;
      try { lid = tool.layerId ? tool.layerId() : null; } catch (e) { lid = null; }
      if (!isId(lid)) lid = (FM.scene && isId(FM.scene.selectedId)) ? FM.scene.selectedId : null;
      return { tool: p[0], lid: lid };
    }
    return null;
  }
  function activeTool() { return probe(LEASED); }
  function canvasTaken() {
    if (activeTool() || probe(PASSIVE)) return true;
    try { return !!(FM.inspector && FM.inspector.ownsCanvas && FM.inspector.ownsCanvas()); } catch (e) { return false; }
  }
  function mayLease() { return !!S && (S.isOwner || S.role === 'editor'); }
  function live() { return !!S && S.active !== false && !S.ended && !(!S.isOwner && S.online === false); }
  function sample() {
    const sc = FM.scene || {};
    const sel = (FM.selectionIds ? FM.selectionIds() : (sc.selectedIds || [])).filter(isId).slice(0, MAX_SEL);
    const t = now();
    const tool = activeTool();
    let pn = null;
    try { pn = FM.inspector && FM.inspector.currentView ? FM.inspector.currentView() : null; } catch (e) { pn = null; }
    let act = null;
    if (FM._exporting) act = 'export';
    else if (tool && tool.tool === 'text') act = 'type';
    else if (C.bridge && C.bridge.interacting && C.bridge.interacting()) act = 'drag';
    let af = null;
    if (act === 'drag' && S && S._held) { const h = S._held(); if (h.length) af = String(h[0]).slice(0, 200); }
    let md = null;
    if (S && !S.isOwner && C.media && C.media.pending) {
      try { const m = C.media.pending(S); if (m && m.n > 0) md = clamp(Math.round(m.pct), 0, 99); } catch (e) { md = null; }
    }
    if (myTap && t - myTap.at > TAP_KEEP) myTap = null;
    return {
      st: (typeof document !== 'undefined' && document.visibilityState === 'hidden') ? 'away' : 'here',
      sel: sel,
      pri: isId(sc.selectedId) ? sc.selectedId : null,
      ph: Math.round((+FM.time || 0) * 1000) / 1000,
      pl: FM.playing ? 1 : 0,
      pn: own(PN_LABELS, pn) ? pn : null,
      tool: tool ? tool.tool : null,
      ls: tool && mayLease() ? tool.lid : null,
      act: act,
      af: af,
      c: (ptr && t - ptrAt < PTR_IDLE) ? ptr : null,
      tap: myTap ? myTap.p : null,
      md: md,
      ed: FM.editor && FM.editor.isSimple && FM.editor.isSimple() ? 's' : 'f'
    };
  }
  function cleanPt(p, withK) {
    if (!p || typeof p !== 'object') return null;
    let out = null;
    if (p.s === 'cv' && fin(p.x) && fin(p.y)) out = { s: 'cv', x: clamp(p.x, -1e5, 1e5), y: clamp(p.y, -1e5, 1e5) };
    else if (p.s === 'tl' && fin(p.t)) out = { s: 'tl', t: clamp(p.t, 0, 86400), l: isId(p.l) ? p.l : null };
    if (out && withK) out.k = (typeof p.k === 'number' && isFinite(p.k)) ? Math.floor(p.k) : 0;
    return out;
  }
  function cleanPr(m) {
    if (!m || typeof m !== 'object') return null;
    const sel = Array.isArray(m.sel) ? m.sel.filter(isId).slice(0, MAX_SEL) : [];
    return {
      st: m.st === 'away' ? 'away' : 'here',
      sel: sel,
      pri: isId(m.pri) ? m.pri : null,
      ph: fin(m.ph) ? clamp(Math.round(m.ph * 1000) / 1000, 0, 86400) : 0,
      pl: m.pl ? 1 : 0,
      pn: own(PN_LABELS, m.pn) ? m.pn : null,
      tool: TOOLS.indexOf(m.tool) >= 0 ? m.tool : null,
      ls: isId(m.ls) ? m.ls : null,
      act: ACTS.indexOf(m.act) >= 0 ? m.act : null,
      af: typeof m.af === 'string' ? m.af.slice(0, 200) : null,
      c: cleanPt(m.c, false),
      tap: cleanPt(m.tap, true),
      md: (fin(m.md) && m.md >= 0 && m.md < 100) ? Math.round(m.md) : null,
      ed: m.ed === 's' || m.ed === 'f' ? m.ed : null
    };
  }
  function sig(o) { try { return JSON.stringify(o); } catch (e) { return String(Math.random()); } }
  function fitPr(pr, budget) {
    if (!pr || !Array.isArray(pr.sel) || !pr.sel.length || sig(pr).length <= budget) return pr;
    const head = (pr.pri && pr.sel.indexOf(pr.pri) >= 0) ? [pr.pri] : [];
    const rest = pr.sel.filter(function (id) { return id !== pr.pri; });
    const out = Object.assign({}, pr, { sel: head.slice() });
    let size = sig(out).length;
    for (let i = 0; i < rest.length; i++) {
      const add = rest[i].length + 3;
      if (size + add > budget) break;
      out.sel.push(rest[i]); size += add;
    }
    return out;
  }
  function person(mid) {
    if (!people[mid]) people[mid] = { mid: mid, name: '', color: GREY, dup: 0, role: 'editor', st: 'here', ls: null, pr: null, at: 0, ptrAt: 0, tapK: null, order: 0 };
    return people[mid];
  }
  function takePr(p, pr) {
    const prev = p.pr;
    p.pr = pr;
    p.at = now();
    if (pr.c && (!prev || !prev.c || prev.c.x !== pr.c.x || prev.c.y !== pr.c.y || prev.c.t !== pr.c.t || prev.c.s !== pr.c.s)) p.ptrAt = p.at;
    if (!prev || prev.ph !== pr.ph || prev.pl !== pr.pl) p.phAt = p.at;
    if (pr.tap && pr.tap.k !== p.tapK) {
      p.tapK = pr.tap.k;
      if (!(p.tapAt && p.at - p.tapAt < TAP_MS)) { p.tapAt = p.at; spawnTap(p, pr.tap); }
    }
  }
  let remoteCache = null;
  function remote() {
    if (remoteCache) return remoteCache;
    return Object.keys(people).map(function (k) { return people[k]; })
      .sort(function (a, b) { return (a.order - b.order) || (a.mid < b.mid ? -1 : a.mid > b.mid ? 1 : 0); });
  }
  function hostSilent() { return !!S && !S.isOwner && now() - hostAt > OFFLINE_AFTER; }
  function stateOf(p) {
    if (S && !S.isOwner && (S.online === false || hostSilent())) return 'off';
    if (p.st === 'off' || p.st === 'away') return p.st;
    return 'here';
  }
  function faded(p) {
    if (!p.pr) return true;
    if (S && !S.isOwner && S.online === false) return true;
    return now() - p.at > FADE_AFTER;
  }
  function holderOf(lid) {
    if (!lid || !S) return null;
    if (S.isOwner) return (S.host && S.host.leases[lid]) || null;
    for (let i = 0; i < roster.length; i++) if (roster[i].ls === lid) return roster[i].mid;
    return null;
  }
  function knownName(mid) {
    if (people[mid] && people[mid].name) return people[mid].name;
    for (let i = 0; i < roster.length; i++) if (roster[i].mid === mid && roster[i].name) return roster[i].name;
    return null;
  }
  function nameOf(mid) { return knownName(mid) || 'Someone'; }
  function rate() { return coarse() ? RATE_PHONE : RATE_PC; }
  function checkLease(me) {
    if (!me.ls || !live()) return me;
    const h = holderOf(me.ls);
    if (h && h !== myMid) {
      refuse(me.ls, h);
      me.ls = null; me.tool = null;
      if (me.act === 'type') me.act = null;
    }
    return me;
  }
  let lastRefuse = { lid: null, at: 0 };
  function refuse(lid, by) {
    try { if (FM.cancelGesturesOn) FM.cancelGesturesOn(lid); } catch (e) {}
    const t = now();
    if (lastRefuse.lid === lid && t - lastRefuse.at < 3000) return;
    lastRefuse = { lid: lid, at: t };
    toast(nameOf(by) + ' is editing this. Try again when they’re done');
  }

  function sendMine(force) {
    if (!S) return false;
    const t = now();
    const me = checkLease(sample());
    const s = sig(me);
    const changed = s !== lastSent;
    if (!changed && !force && t - lastSentAt < HEARTBEAT) return false;
    if (!force && t - lastTry < 1000 / rate() - 2) return false;
    lastTry = t;
    mySeq++;
    if (S.isOwner) {
      ownerPr = me;
      hostDirty[myMid] = 1;
      leaseFor(myMid, me.ls);
    } else {
      const body = fitPr(Object.assign({ t: 'pr', n: mySeq }, me), MAX_MSG);
      const ep = S.endpoint ? S.endpoint() : null;
      if (!ep || !ep.open) { lastSent = ''; return false; }
      try { ep.send('pres', body); } catch (e) { return false; }
    }
    lastSent = s;
    lastSentAt = t;
    return true;
  }
  function takeToken(h) {
    const t = now();
    h.tokens = Math.min(ACCEPT_PER_SEC, h.tokens + (t - h.tokenAt) / 1000 * ACCEPT_PER_SEC);
    h.tokenAt = t;
    if (h.tokens < 1) return false;
    h.tokens -= 1;
    return true;
  }
  function hpOf(mid) {
    if (!hp[mid]) hp[mid] = { n: -1, at: now(), tokens: ACCEPT_PER_SEC, tokenAt: now(), joined: now(), ls: null, rs: null, rosterAt: 0 };
    return hp[mid];
  }
  function editorOf(mid) {
    if (mid === myMid) return true;
    const m = S.host.members[mid];
    return !!m && m.role === 'editor';
  }
  function leaseFor(mid, lid) {
    const H = S.host;
    const h = hpOf(mid);
    const old = h.ls;
    if (old === lid && (!lid || editorOf(mid))) return;
    if (old && H.leases[old] === mid) H.releaseLease(old);
    h.ls = null;
    if (!lid) return;
    if (!editorOf(mid)) return;
    if (mid !== myMid && P_ && P_.indexOfKey && P_.indexOfKey(H.base.layers || [], 'id', lid) < 0) return;
    if (H.grantLease(lid, mid)) { h.ls = lid; return; }
    const by = H.leases[lid];
    if (mid === myMid) { refuse(lid, by); return; }
    const ep = S.endpoint(mid);
    if (ep && ep.open) { try { ep.send('ctl', { t: 'lease-no', lid: lid, by: by }); } catch (e) {} }
  }

  function hostPres(mid, msg) {
    if (!msg || msg.t !== 'pr' || !S.host.members[mid]) return;
    const h = hpOf(mid);
    if (!takeToken(h)) return;
    if (typeof msg.n === 'number' && msg.n <= h.n) return;
    const pr = cleanPr(msg);
    if (!pr) return;
    h.n = typeof msg.n === 'number' ? msg.n : h.n;
    h.at = now();
    const p = person(mid);
    takePr(p, pr);
    leaseFor(mid, pr.ls);
    hostDirty[mid] = 1;
    schedule();
  }

  function paletteFor(list) {
    const used = Object.create(null);
    list.forEach(function (r) {
      if (!used[r.color]) { used[r.color] = 1; return; }
      const free = PALETTE.filter(function (c) { return !used[c]; })[0];
      if (free) { r.color = free; used[free] = 1; } else r.dup = 1;
    });
  }
  function hostRoster() {
    const H = S.host;
    const t = now();
    const list = [{ mid: H.ownerMid, name: cleanName(H.ownerSelf.name) || 'Owner', color: cleanColor(H.ownerSelf.color) || PALETTE[0], role: 'owner', st: (document.visibilityState === 'hidden' ? 'away' : 'here'), ls: null, dup: 0 }];
    Object.keys(H.members).sort(function (a, b) { return (hpOf(a).joined - hpOf(b).joined) || (a < b ? -1 : 1); }).forEach(function (mid) {
      const m = H.members[mid];
      const h = hpOf(mid);
      const p = people[mid];
      const silent = t - h.at;
      let st = (p && p.pr && p.pr.st === 'away') ? 'away' : 'here';
      if (silent > OFFLINE_AFTER) st = 'off';
      const ep = S.endpoint(mid);
      if (!ep || ep.open === false || ep.down) st = 'off';
      list.push({ mid: mid, name: cleanName(m.name) || 'Someone', color: cleanColor(m.color) || GREY, role: m.role, st: st, ls: null, dup: 0 });
    });
    paletteFor(list);
    list.forEach(function (r) { r.ls = null; });
    Object.keys(H.leases).forEach(function (lid) {
      const holder = H.leases[lid];
      for (let i = 0; i < list.length; i++) if (list[i].mid === holder) { if (!list[i].ls) list[i].ls = lid; }
    });
    return list;
  }

  function busyOn(ep) {
    const b = ep && typeof ep.bufferedAmount === 'function' ? ep.bufferedAmount('ctl') : (ep && typeof ep.bufferedAmount === 'number' ? ep.bufferedAmount : 0);
    return b > BUSY_BYTES;
  }
  function hostTick(urgent) {
    const H = S.host;
    const t = now();
    Object.keys(people).forEach(function (mid) { if (!H.members[mid]) { delete people[mid]; delete hp[mid]; } });
    Object.keys(H.members).forEach(function (mid) {
      const h = hpOf(mid);
      const silent = t - h.at;
      if (silent > LEASE_EXPIRY && h.ls) { if (H.leases[h.ls] === mid) H.releaseLease(h.ls); h.ls = null; }
      Object.keys(H.leases).forEach(function (lid) { if (H.leases[lid] === mid && silent > LEASE_EXPIRY) H.releaseLease(lid); });
      if (silent > PURGE_AFTER && people[mid] && people[mid].pr) { people[mid].pr = null; schedule(); }
    });
    const list = hostRoster();
    const rs = sig(list);
    list.forEach(function (r, i) {
      if (r.mid === myMid) return;
      const p = person(r.mid);
      p.name = r.name; p.color = r.color; p.dup = r.dup; p.role = r.role; p.st = r.st; p.ls = r.ls; p.order = i;
    });
    if (rs !== rosterSig) { rosterSig = rs; schedule(); }
    const rmsg = { t: 'roster', people: list };
    S.peerIds().forEach(function (mid) {
      const h = hpOf(mid);
      if (h.rs === rs) return;
      if (!urgent && h.rs != null && t - h.rosterAt < ROSTER_GAP) return;
      const ep = S.endpoint(mid);
      if (!ep || !ep.open) return;
      if (!urgent && h.rs != null && busyOn(ep)) return;
      try { ep.send('ctl', rmsg); h.rs = rs; h.rosterAt = t; } catch (e) {}
    });
    let gap = 1000 / HOST_HZ;
    const ids = S.peerIds();
    for (let i = 0; i < ids.length; i++) { if (busyOn(S.endpoint(ids[i]))) { gap *= 2; break; } }
    if (!urgent && t - lastFan < gap - 2) return;
    const full = forceFull || t - lastFull >= HEARTBEAT;
    const dirty = Object.keys(hostDirty);
    if (!full && !dirty.length) return;
    lastFan = t;
    if (full) { lastFull = t; forceFull = false; }
    const all = Object.create(null);
    if (ownerPr) all[myMid] = ownerPr;
    Object.keys(people).forEach(function (mid) { if (people[mid].pr) all[mid] = people[mid].pr; });
    const want = full ? Object.keys(all) : dirty.filter(function (m) { return all[m]; });
    hostDirty = Object.create(null);
    mySeqHost++;
    const fitted = Object.create(null);
    ids.forEach(function (to) {
      const ep = S.endpoint(to);
      if (!ep || !ep.open) return;
      let batch = Object.create(null), size = PR_WRAP;
      const flush = function () {
        if (!Object.keys(batch).length) return;
        try { ep.send('pres', { t: 'PR', n: mySeqHost, full: full ? 1 : 0, m: batch }); } catch (e) {}
        batch = Object.create(null); size = PR_WRAP;
      };
      want.forEach(function (mid) {
        if (mid === to) return;
        const pr = fitted[mid] || (fitted[mid] = fitPr(all[mid], MAX_MSG - PR_WRAP - mid.length - 4));
        const one = sig(pr).length + mid.length + 4;
        if (size + one > MAX_MSG) flush();
        batch[mid] = pr; size += one;
      });
      flush();
    });
  }
  function guestPR(msg) {
    if (!msg || msg.t !== 'PR' || typeof msg.m !== 'object' || !msg.m) return;
    if (!msg.full && typeof msg.n === 'number' && msg.n < prN) return;
    if (typeof msg.n === 'number') prN = msg.n;
    hostAt = now();
    Object.keys(msg.m).slice(0, 64).forEach(function (mid) {
      if (!MID_RE.test(mid) || mid === myMid) return;
      const pr = cleanPr(msg.m[mid]);
      if (pr) takePr(person(mid), pr);
    });
    schedule();
  }
  function guestRoster(msg) {
    if (!Array.isArray(msg.people)) return;
    const list = [];
    msg.people.slice(0, 64).forEach(function (r) {
      if (!r || !MID_RE.test(r.mid || '')) return;
      list.push({
        mid: r.mid, name: cleanName(r.name) || 'Someone', color: cleanColor(r.color) || GREY,
        role: ['owner', 'editor', 'commenter', 'viewer'].indexOf(r.role) >= 0 ? r.role : 'editor',
        st: ['here', 'away', 'off', 'joining'].indexOf(r.st) >= 0 ? r.st : 'here',
        ls: isId(r.ls) ? r.ls : null, dup: r.dup ? 1 : 0
      });
    });
    roster = list;
    hostAt = now();
    const seen = Object.create(null);
    list.forEach(function (r, i) {
      seen[r.mid] = 1;
      if (r.mid === myMid) return;
      const p = person(r.mid);
      p.name = r.name; p.color = r.color; p.dup = r.dup; p.role = r.role; p.st = r.st; p.ls = r.ls; p.order = i;
    });
    Object.keys(people).forEach(function (mid) { if (!seen[mid]) delete people[mid]; });
    schedule();
  }
  PZ.onPres = function (session, fromMid, msg) {
    if (!S || session !== S) return;
    if (S.isOwner) return hostPres(fromMid, msg);
    return guestPR(msg);
  };
  PZ.onCtl = function (session, fromMid, msg) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.t !== 'roster' && msg.t !== 'lease-no') return false;
    if (!S || session !== S || S.isOwner) return true;
    if (msg.t === 'roster') { guestRoster(msg); return true; }
    if (isId(msg.lid)) {
      refuse(msg.lid, MID_RE.test(msg.by || '') ? msg.by : null);
      lastSent = '';
    }
    return true;
  };
  PZ.onJoin = function (session, mid) {
    if (!S || session !== S || !S.isOwner) return;
    const h = hpOf(mid);
    h.at = now();
    h.n = -1;
    h.rs = null;
    forceFull = true;
  };
  PZ.tick = function () {
    if (!S) return;
    if (S.ended || S.active === false) { PZ.detach(); return; }
    if (S.online !== lastOnline) {
      lastOnline = S.online;
      if (S.online) lastSent = '';
      else if (!S.isOwner) {
        roster.forEach(function (r) { r.ls = null; });
        Object.keys(people).forEach(function (k) { people[k].ls = null; });
        tlSig = '';
      }
      schedule();
    }
    sendMine(false);
    if (S.isOwner) hostTick();
    if (following) followTick();
    let nFaded = 0;
    for (const k in people) if (faded(people[k])) nFaded++;
    const ls = (canvasTaken() ? 1 : 0) + '|' + (document.body.className || '') + '|' + ((FM.scene && FM.scene.selectedId) || '') + '|' + hostSilent() + '|' + nFaded;
    if (ls !== localSig) { localSig = ls; schedule(); }
    const t = now();
    for (const k in people) { const p = people[k]; if (p.pr && p.pr.c && p.ptrAt && t - p.ptrAt > PTR_IDLE && !p._idled) { p._idled = true; schedule(); } else if (p.pr && p.pr.c && t - p.ptrAt <= PTR_IDLE) p._idled = false; }
  };
  function host() { return FM.timeline && FM.timeline.host ? FM.timeline.host() : null; }
  function tlTime(clientX, h) {
    if (!h) return null;
    const r = h.inner.getBoundingClientRect();
    const x0 = h.timeToX(0), x1 = h.timeToX(1);
    if (!(x1 > x0)) return null;
    return Math.max(0, (clientX - r.left - x0) / (x1 - x0));
  }
  function pointOf(e) {
    const tgt = e.target;
    if (!tgt || !tgt.closest) return null;
    if (tgt.closest('#canvas-wrap') && FM.eventToProject) {
      const p = FM.eventToProject(e);
      if (fin(p.x) && fin(p.y)) return { s: 'cv', x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
    }
    if (tgt.closest('#timeline, #sm-scroll')) {
      const t = tlTime(e.clientX, host());
      if (t == null) return null;
      const row = tgt.closest('[data-id]');
      const l = row && isId(row.getAttribute('data-id')) ? row.getAttribute('data-id') : null;
      return { s: 'tl', t: Math.round(t * 1000) / 1000, l: l };
    }
    return null;
  }
  function onMove(e) {
    if (e.pointerType !== 'mouse') return;
    const p = pointOf(e);
    ptr = p; ptrAt = now();
  }
  function onLeave(e) { if (e.pointerType === 'mouse') { ptr = null; } }
  function onDown(e) {
    if (e.pointerType === 'mouse') return;
    const p = pointOf(e);
    if (!p) return;
    tapK++;
    p.k = tapK;
    myTap = { p: p, at: now() };
  }
  function onVis() {
    lastSent = '';
    if (!S) return;
    sendMine(true);
    if (S.isOwner && S.host) { forceFull = true; try { hostTick(true); } catch (e) { C.lastError = e; } }
  }

  function install() {
    const stage = document.getElementById('stage');
    const tlp = document.getElementById('timeline-panel');
    [stage, tlp].forEach(function (n) {
      on(n, 'pointermove', onMove, { passive: true });
      on(n, 'pointerleave', onLeave, { passive: true });
      on(n, 'pointerdown', onDown, { passive: true, capture: true });
    });
    on(document, 'visibilitychange', onVis);
    ['timeline', 'sm-scroll'].forEach(function (id) {
      on(document.getElementById(id), 'scroll', function () { if (!edgeRaf) edgeRaf = requestAnimationFrame(function () { edgeRaf = 0; paintHeads(); }); }, { passive: true });
    });
    on(window, 'resize', schedule);
    if (FM.timeline && FM.timeline.onRebuilt) unRebuilt = FM.timeline.onRebuilt(function () { paintTimeline(true); paintHeads(); });
  }
  function schedule() {
    if (!S || drawRaf) return;
    drawRaf = requestAnimationFrame(function () { drawRaf = 0; draw(); });
  }
  function draw() {
    if (!S) return;
    remoteCache = remote();
    try {
      drawCanvas();
      paintTimeline();
      paintHeads();
      drawChip();
      drawInspector();
      tellPanels();
    } finally { remoteCache = null; }
  }
  PZ._draw = draw;
  PZ.onRender = function () { if (S) drawCanvas(); };
  function tellPanels() {
    if (!C.ui || !C.ui.onPeople) return;
    const s = sig(PZ.people());
    if (s === peopleSig) return;
    peopleSig = s;
    try { C.ui.onPeople(); } catch (e) { C.lastError = e; }
  }

  function ensureLayer() {
    if (layerEl && layerEl.isConnected) return layerEl;
    const wrap = document.getElementById('canvas-wrap');
    if (!wrap) return null;
    layerEl = el('div');
    layerEl.id = 'collab-layer';
    layerHidden = null;
    layerEl.setAttribute('aria-hidden', 'true');
    wrap.appendChild(layerEl);
    return layerEl;
  }
  function wrapScale() {
    const wrap = document.getElementById('canvas-wrap');
    const pw = (FM.scene && FM.scene.project && FM.scene.project.width) || 1;
    return wrap ? (wrap.offsetWidth / pw) || 1 : 1;
  }
  function setSt(e, k, v) {
    const m = e._st || (e._st = Object.create(null));
    if (m[k] === v) return;
    m[k] = v;
    if (k.charAt(0) === '-') e.style.setProperty(k, v); else e.style[k] = v;
  }
  function setText(e, v) { if (e.textContent !== v) e.textContent = v; }
  function setAttr(e, k, v) { if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
  function tagFor(host, p, lock) {
    let tag = host.firstChild;
    if (!tag) {
      tag = el('div', 'cb-tag');
      tag.appendChild(el('span', 'cb-ini'));
      tag.appendChild(el('span', 'cb-name'));
      host.appendChild(tag);
    }
    setText(tag.children[0], initials(p.name));
    setText(tag.children[1], cleanName(p.name) || 'Someone');
    tag.classList.toggle('cb-locked', !!lock);
    return tag;
  }
  function placeBox(b, g) {
    setSt(b, 'width', g.w + 'px');
    setSt(b, 'height', g.h + 'px');
    setSt(b, 'left', (g.cx - g.w * g.ax) + 'px');
    setSt(b, 'top', (g.cy - g.h * g.ay) + 'px');
    setSt(b, 'transformOrigin', (g.w * g.ax) + 'px ' + (g.h * g.ay) + 'px');
    let tf = 'rotate(' + g.rot + 'deg)';
    if (g.skewX || g.skewY) {
      const tanX = Math.tan(g.skewX * Math.PI / 180), tanY = Math.tan(g.skewY * Math.PI / 180);
      const sX = g.scaleX || 1e-6, sY = g.scaleY || 1e-6;
      tf += ' matrix(1,' + (sY * tanY / sX) + ',' + (sX * tanX / sY) + ',1,0,0)';
    }
    if (g.shift) tf += ' translate(' + g.shift + 'px,0)';
    setSt(b, 'transform', tf);
  }
  function tagCut(g, R) {
    const a = g.rot * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), sX = g.scaleX || 1e-6, sY = g.scaleY || 1e-6, more = 2.5 * R.p;
    const b = g.skewY ? sY * Math.tan(g.skewY * Math.PI / 180) / sX : 0, k = g.skewX ? sX * Math.tan(g.skewX * Math.PI / 180) / sY : 0;
    return [[-2, -22], [16, -22], [-2, -4], [16, -4]].some(function (o) {
      const x = o[0] * R.p - g.w * g.ax + (g.shift || 0), y = o[1] * R.p - g.h * g.ay, u = x + k * y, v = b * x + y, X = g.cx + c * u - s * v, Y = g.cy + s * u + c * v;
      return X < R.l - more || X > R.r + more || Y < R.t - more || Y > R.b + more;
    });
  }
  function drawCanvas() {
    const L = ensureLayer();
    if (!L) return;
    const taken = canvasTaken();
    if (layerHidden !== taken) { layerHidden = taken; L.classList.toggle('cl-hidden', taken); }
    const showSel = setting('collabSelections'), showPtr = setting('collabCursors');
    const list = (taken || (!showSel && !showPtr)) ? [] : remote().filter(function (p) { return !faded(p); });
    const boxes = [], ptrs = [];
    if (list.length) {
      const t = FM.time || 0;
      const tNow = now();
      const byId = Object.create(null);
      if (showSel) (FM.scene && FM.scene.layers || []).forEach(function (l) { if (l && l.id) byId[l.id] = l; });
      const boxFor = FM.canvasEdit && FM.canvasEdit.boxFor;
      const onLid = Object.create(null);
      let ws = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i], pr = p.pr;
        if (showSel && boxFor) {
          for (let j = 0; j < pr.sel.length; j++) {
            const lid = pr.sel[j];
            const layer = byId[lid];
            if (!layer) continue;
            let g = null;
            try { g = boxFor(layer, t); } catch (e) { g = null; }
            if (!g) continue;
            const k = onLid[lid] = (onLid[lid] || 0) + 1;
            const primary = lid === pr.pri || (!pr.pri && j === 0);
            boxes.push({ p: p, lid: lid, g: g, k: k - 1, primary: primary, lock: primary && (p.ls === lid || holderOf(lid) === p.mid) });
          }
        }
        if (showPtr && pr.c && pr.c.s === 'cv' && tNow - p.ptrAt <= PTR_IDLE) {
          if (!ws) ws = wrapScale();
          ptrs.push({ p: p, x: pr.c.x * ws, y: pr.c.y * ws });
        }
      }
    }
    if (boxes.some(function (d) { return d.primary; })) {
      const S = document.getElementById('stage').getBoundingClientRect(), W = L.parentNode.getBoundingClientRect(), p = 1 / ((FM.viewport && FM.viewport.scale) || 1);
      const R = { l: (S.left - W.left) * p, r: (S.right - W.left) * p, t: (S.top - W.top) * p, b: (S.bottom - W.top) * p, p: p };
      boxes.forEach(function (d) { d.cut = d.primary && tagCut(d.g, R); });
    }
    for (let i = 0; i < boxes.length; i++) {
      const d = boxes[i];
      let b = boxPool[i];
      if (!b) { b = boxPool[i] = el('div', 'cb-box'); L.appendChild(b); }
      setSt(b, 'display', '');
      setAttr(b, 'data-mid', d.p.mid);
      setAttr(b, 'data-id', d.lid);
      setSt(b, '--peer', d.p.color);
      setSt(b, '--k', String(d.k));
      b.classList.toggle('cb-alt', !d.primary);
      b.classList.toggle('cb-dup', !!d.p.dup);
      b.classList.toggle('cb-in', !!d.cut);
      placeBox(b, d.g);
      if (d.primary) setSt(tagFor(b, d.p, d.lock), 'display', '');
      else if (b.firstChild) setSt(b.firstChild, 'display', 'none');
    }
    for (let i = 0; i < ptrs.length; i++) {
      const d = ptrs[i];
      let e = ptrPool[i];
      if (!e) {
        e = ptrPool[i] = el('div', 'cb-ptr');
        e.appendChild(ptrSvg());
        e.appendChild(el('div', 'cb-plabel'));
        L.appendChild(e);
      }
      setSt(e, 'display', '');
      setAttr(e, 'data-mid', d.p.mid);
      setSt(e, '--peer', d.p.color);
      setSt(e, 'transform', 'translate(' + d.x + 'px,' + d.y + 'px)');
      tagFor(e.children[1], d.p, false);
    }
    for (let i = boxes.length; i < boxPool.length; i++) setSt(boxPool[i], 'display', 'none');
    for (let i = ptrs.length; i < ptrPool.length; i++) setSt(ptrPool[i], 'display', 'none');
  }
  function ptrSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('class', 'cb-arrow');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M1 1 L11 5.2 L6.4 6.4 L5.2 11 Z');
    svg.appendChild(path);
    return svg;
  }
  function spawnTap(p, tap) {
    if (!setting('collabCursors')) return;
    requestAnimationFrame(function () {
      if (!S) return;
      const pj = (FM.scene && FM.scene.project) || {};
      let into = null, x = 0, y = 0;
      if (tap.s === 'cv') {
        into = ensureLayer();
        const ds = wrapScale();
        x = clamp(tap.x, 0, pj.width || 0) * ds; y = clamp(tap.y, 0, pj.height || 0) * ds;
      } else {
        const h = host();
        if (!h) return;
        into = h.inner;
        x = h.timeToX(clamp(tap.t, 0, fin(pj.duration) ? pj.duration : 0));
        y = rowY(tap.l, h);
        if (y === null) return;
      }
      if (!into) return;
      const r = el('div', 'cb-tap');
      r.setAttribute('data-mid', p.mid);
      r.style.setProperty('--peer', p.color);
      r.style.left = x + 'px'; r.style.top = y + 'px';
      r.appendChild(el('i'));
      into.appendChild(r);
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, TAP_MS + 60);
    });
  }
  function rowY(lid, h) {
    const c = isId(lid) ? h.els(lid)[0] : null;
    if (!c) return h.rulerH ? h.rulerH + 12 : 30;
    const r = c.getBoundingClientRect(), y = r.top + r.height / 2, box = h.simple && h.rows.contains(c) ? h.rows.getBoundingClientRect() : null;
    if (box && (y < box.top || y > box.bottom)) return null;
    return y - h.inner.getBoundingClientRect().top;
  }
  function clipEls(lid) { const h = isId(lid) ? host() : null; return h ? h.els(lid) : []; }
  function clearPainted() {
    for (let i = 0; i < painted.length; i++) {
      const c = painted[i];
      c.classList.remove('peer-sel');
      c.style.removeProperty('--peer');
      const d = c.querySelector(':scope > .peer-dots'); if (d) d.remove();
      const l = c.querySelector(':scope > .peer-lock'); if (l) l.remove();
    }
    painted = [];
  }
  let tlSig = '';
  function paintTimeline(force) {
    if (!S) return;
    const showSel = setting('collabSelections');
    const want = sig([showSel, remote().map(function (p) { return faded(p) ? [p.mid, p.color, p.ls] : [p.mid, p.color, p.pr.sel, p.ls]; }),
      S.isOwner && S.host ? S.host.leases : null]);
    if (!force && want === tlSig && painted.every(function (c) { return c.isConnected; })) return;
    tlSig = want;
    clearPainted();
    const bySel = Object.create(null), locks = Object.create(null);
    remote().forEach(function (p) {
      if (faded(p)) return;
      if (showSel) p.pr.sel.forEach(function (lid) { (bySel[lid] = bySel[lid] || []).push(p); });
    });
    remote().forEach(function (p) { if (p.ls) locks[p.ls] = p; });
    if (S.isOwner && S.host) Object.keys(S.host.leases).forEach(function (lid) { const m = S.host.leases[lid]; if (m !== myMid && people[m]) locks[lid] = people[m]; });
    const rings = new Map(), locked = new Map();
    Object.keys(bySel).forEach(function (lid) {
      clipEls(lid).forEach(function (c) {
        const ps = rings.get(c) || [];
        bySel[lid].forEach(function (p) { if (ps.indexOf(p) < 0) ps.push(p); });
        rings.set(c, ps);
      });
    });
    Object.keys(locks).forEach(function (lid) { const c = clipEls(lid)[0]; if (c && !locked.has(c)) locked.set(c, locks[lid]); });
    rings.forEach(function (ps, c) {
      c.classList.add('peer-sel');
      c.style.setProperty('--peer', ps[0].color);
      painted.push(c);
      if (c.classList.contains('sm-more')) return;
      const dots = el('span', 'peer-dots');
      ps.slice(0, 2).forEach(function (p) { const i = el('i'); i.style.setProperty('--peer', p.color); i.title = cleanName(p.name); dots.appendChild(i); });
      if (ps.length > 2) dots.appendChild(el('b', null, '+'));
      c.appendChild(dots);
    });
    Object.keys(locks).forEach(function (lid) { clipEls(lid).forEach(function (c) { if (!locked.has(c)) locked.set(c, locks[lid]); }); });
    locked.forEach(function (who, c) {
      if (c.classList.contains('sm-more')) return;
      const lk = el('span', 'peer-lock');
      lk.style.setProperty('--peer', who.color);
      lk.title = (cleanName(who.name) || 'Someone') + ' is editing this';
      lk.appendChild(lockSvg());
      c.appendChild(lk);
      if (painted.indexOf(c) < 0) painted.push(c);
    });
  }
  function lockSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 10 10');
    const a = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    a.setAttribute('d', 'M3 4.5V3.2a2 2 0 0 1 4 0v1.3');
    a.setAttribute('class', 'pl-shackle');
    const b = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    b.setAttribute('x', '1.8'); b.setAttribute('y', '4.4'); b.setAttribute('width', '6.4'); b.setAttribute('height', '4.6'); b.setAttribute('rx', '1');
    svg.appendChild(a); svg.appendChild(b);
    return svg;
  }
  function paintHeads() {
    if (!S) return;
    const at = host(), panel = document.getElementById('timeline-panel');
    if (!at || !panel) return;
    const inner = at.inner, tl = at.scroller, headW = at.headW;
    const vl = tl.scrollLeft + headW, vr = tl.scrollLeft + tl.clientWidth;
    let tlTop = 0, tlLeft = 0; for (let n = tl; n && n !== panel && panel.contains(n); n = n.offsetParent) { tlTop += n.offsetTop; tlLeft += n.offsetLeft; }
    let hi = 0, ei = 0, nl = 0, nr = 0;
    remote().forEach(function (p) {
      if (faded(p)) return;
      const x = at.timeToX(p.pr.ph);
      let h = headPool[hi];
      if (!h || !h.isConnected) { h = headPool[hi] = el('div', 'tl-peerhead'); inner.appendChild(h); }
      else if (h.parentNode !== inner) inner.appendChild(h);
      hi++;
      h.style.display = '';
      h.setAttribute('data-mid', p.mid);
      h.style.setProperty('--peer', p.color);
      h.style.left = x + 'px';
      h.setAttribute('data-ini', initials(p.name));
      const side = x < vl - 1 ? 'left' : x > vr + 1 ? 'right' : null;
      h.classList.toggle('off', !!side);
      if (!side) return;
      let e = edgePool[ei];
      if (!e || !e.isConnected) {
        e = edgePool[ei] = el('button', 'tl-peerchip');
        e.type = 'button';
        e.addEventListener('click', function () {
          const q = people[e.getAttribute('data-mid')];
          if (!q || !q.pr) return;
          if (FM.playing && FM.pause) FM.pause();
          if (FM.setTime) FM.setTime(q.pr.ph);
        });
        panel.appendChild(e);
      }
      ei++;
      e.style.display = '';
      e.setAttribute('data-mid', p.mid);
      e.setAttribute('aria-label', 'Go to where ' + (cleanName(p.name) || 'they') + ' are');
      e.title = 'Go to where ' + (cleanName(p.name) || 'they') + ' are';
      e.style.setProperty('--peer', p.color);
      e.textContent = initials(p.name);
      e.classList.toggle('left', side === 'left');
      e.classList.toggle('right', side === 'right');
      const top = tlTop + 3;
      const n = side === 'left' ? nl++ : nr++;
      e.style.top = top + 'px';
      if (side === 'left') { e.style.left = (tlLeft + headW + 3 + n * 18) + 'px'; e.style.right = ''; }
      else { e.style.right = (panel.clientWidth - tlLeft - tl.clientWidth + 3 + n * 18) + 'px'; e.style.left = ''; }
    });
    for (let i = hi; i < headPool.length; i++) if (headPool[i]) headPool[i].style.display = 'none';
    for (let i = ei; i < edgePool.length; i++) if (edgePool[i]) edgePool[i].style.display = 'none';
  }
  function openPanel() { if (!C.ui) return; if (C.ui.openPeople) C.ui.openPeople(); else if (C.ui.share) C.ui.share(); }
  function drawChip() {
    const stage = document.getElementById('stage');
    if (!stage) return;
    if (!chipEl || !chipEl.isConnected) {
      chipEl = el('button', 'collab-people');
      chipEl.id = 'collab-people';
      chipEl.type = 'button';
      chipEl.addEventListener('click', function (e) { e.stopPropagation(); openPanel(); });
      chipEl._sig = '';
      stage.appendChild(chipEl);
    }
    const hidden = canvasTaken();
    chipEl.classList.toggle('cp-hidden', hidden);
    const list = remote();
    chipEl.classList.toggle('cp-empty', !list.length);
    const s = sig(list.map(function (p) { return [p.mid, p.name, p.color, p.dup, stateOf(p), p.pr ? p.pr.md : null]; }));
    if (s !== chipEl._sig) { chipEl._sig = s; fillChip(list); }
    const key = s + '|' + hidden + '|' + document.body.className + '|' + window.innerWidth;
    if (key !== chipPlaced) { chipPlaced = key; if (C.ui && C.ui.placeBanner) { try { C.ui.placeBanner(); } catch (e) {} } }
  }
  let chipPlaced = '';
  function fillChip(list) {
    chipEl.textContent = '';
    if (!list.length) {
      chipEl.setAttribute('aria-label', 'Who is here');
      chipEl.title = '';
      return;
    }
    const names = list.map(function (p) { return cleanName(p.name) || 'Someone'; });
    chipEl.setAttribute('aria-label', 'Here: ' + names.join(', '));
    chipEl.title = names.join(', ');
    list.slice(0, 3).forEach(function (p) {
      const a = el('span', 'cp-av', initials(p.name));
      a.setAttribute('data-mid', p.mid);
      a.style.setProperty('--peer', p.color);
      const st = stateOf(p);
      a.classList.toggle('away', st !== 'here');
      a.classList.toggle('cp-dup', !!p.dup);
      if (p.pr && p.pr.md != null) { a.classList.add('joining'); a.style.setProperty('--pct', String(p.pr.md)); a.setAttribute('data-pct', p.pr.md + '%'); }
      chipEl.appendChild(a);
    });
    if (list.length > 3) chipEl.appendChild(el('span', 'cp-more', '+' + (list.length - 3)));
  }
  function afLabel(af) {
    const segs = String(af || '').split('/');
    for (let i = segs.length - 1; i >= 2; i--) {
      const k = segs[i];
      if (/^[A-Za-z$][A-Za-z0-9_$]*$/.test(k)) return own(AF_LABELS, k) || 'a setting';
    }
    return null;
  }
  function afLayer(af) { const segs = String(af || '').split('/'); return segs[0] === 'L' ? segs[1] : null; }
  function drawInspector() {
    const panel = document.getElementById('inspector-panel'), insp = document.getElementById('inspector');
    const mine = FM.scene && FM.scene.selectedId;
    let text = null, col = null;
    if (panel && insp && isId(mine)) {
      const here = remote().filter(function (p) { return !faded(p) && p.pr.sel.indexOf(mine) >= 0; });
      if (here.length) {
        const adj = here.filter(function (p) { return p.pr.af && afLayer(p.pr.af) === mine; })[0];
        const first = adj || here[0];
        col = first.color;
        const nm = cleanName(first.name) || 'Someone';
        if (adj) text = nm + ' is adjusting ' + (afLabel(adj.pr.af) || 'this');
        else if (first.ls === mine || holderOf(mine) === first.mid) text = nm + ' is editing this';
        else text = here.length === 1 ? nm + ' is here too' : nm + ' and ' + (here.length - 1) + ' more are here too';
      }
    }
    if (!text) { if (inspEl && inspEl.parentNode) inspEl.parentNode.removeChild(inspEl); return; }
    if (!inspEl) {
      inspEl = el('div', 'collab-insp');
      inspEl.id = 'collab-insp';
      inspEl.setAttribute('role', 'status');
      inspEl.appendChild(el('span', 'ci-dot'));
      inspEl.appendChild(el('span', 'ci-text'));
    }
    if (inspEl.parentNode !== panel || inspEl.nextSibling !== insp) panel.insertBefore(inspEl, insp);
    inspEl.style.setProperty('--peer', col);
    inspEl.children[1].textContent = text;
  }
  function whyNot(p) {
    if (!p) return 'left';
    if (!live()) return 'gone';
    const st = stateOf(p);
    if (st === 'off' || (p.pr && faded(p))) return 'off';
    if (st === 'away') return 'away';
    return null;
  }
  function saidWhy(why, name) {
    return why === 'left' ? name + ' left' : why === 'away' ? name + ' is away'
      : why === 'gone' ? 'the live link dropped' : name + ' went offline';
  }
  PZ.canFollow = function (mid) { return S ? whyNot(people[mid]) : 'gone'; };
  PZ.follow = function (mid) {
    if (!S || !people[mid] || whyNot(people[mid])) return false;
    following = mid;
    followPri = null;
    followName = cleanName(people[mid].name) || 'them';
    if (!followBound) {
      followBound = function (e) {
        if (e.type === 'keydown') return PZ.unfollow();
        const t = e.target;
        if (t && t.closest && t.closest('#stage, #timeline-panel, #inspector-panel') && !t.closest('#collab-people, #collab-banner')) PZ.unfollow();
      };
      window.addEventListener('pointerdown', followBound, true);
      window.addEventListener('keydown', followBound, true);
    }
    followTick();
    if (C.ui && C.ui.syncBanner) C.ui.syncBanner();
    return true;
  };
  PZ.unfollow = function () {
    if (followBound) {
      window.removeEventListener('pointerdown', followBound, true);
      window.removeEventListener('keydown', followBound, true);
      followBound = null;
    }
    const was = following;
    following = null; followPri = null;
    if (was && C.ui && C.ui.syncBanner) C.ui.syncBanner();
    return !!was;
  };
  PZ.following = function () { return following; };
  PZ.followLabel = function (short) { return following ? (short ? 'Watching ' : 'Watching along with ') + (knownName(following) ? cleanName(knownName(following)) : followName || 'them') : null; };
  PZ.heldByOther = function (lid) {
    if (!S || !isId(lid)) return null;
    const h = holderOf(lid);
    return (h && h !== myMid) ? h : null;
  };
  PZ.busyWith = function (mid) {
    const p = S && people[mid];
    if (!p || !p.pr || faded(p)) return null;
    const pr = p.pr;
    if (pr.tool === 'text' || pr.act === 'type') return 'typing';
    if (pr.act === 'drag' || pr.act === 'trim') return 'dragging';
    if (pr.tool === 'motion' || pr.tool === 'graph' || pr.tool === 'points') return 'animating';
    if (p.ls) return 'editing';
    if (S.isOwner && S.host && S.host.leases) { for (const k in S.host.leases) if (S.host.leases[k] === mid) return 'editing'; }
    return null;
  };
  PZ.holderName = function (lid) {
    if (!S || !isId(lid)) return null;
    const h = holderOf(lid);
    if (!h || h === myMid) return null;
    const n = knownName(h);
    return n ? cleanName(n) || null : null;
  };
  function followTick() {
    const p = people[following];
    const why = whyNot(p);
    if (why) {
      const name = (p && cleanName(p.name)) || followName || 'they';
      PZ.unfollow();
      toast('Stopped watching along: ' + saidWhy(why, name));
      return;
    }
    const pr = p.pr;
    if (!pr) return;
    const t = now();
    if (t - p.at > FOLLOW_STALE || (pr.pl && t - (p.phAt || 0) > FOLLOW_FROZEN)) return;
    if (pr.pl && !FM.playing) { if (FM.play) FM.play(); }
    else if (!pr.pl && FM.playing) { if (FM.pause) FM.pause(); }
    const target = (!pr.pl && FM.snapFrame) ? FM.snapFrame(pr.ph) : pr.ph;
    const d = Math.abs((+FM.time || 0) - target);
    const fps = (FM.scene && FM.scene.project && FM.scene.project.fps) || 30;
    if ((pr.pl && d > FOLLOW_SLACK) || (!pr.pl && d > 0.5 / fps)) { if (FM.setTime) FM.setTime(pr.ph, !!pr.pl); }
    if (pr.pri && pr.pri !== followPri && !isPhone()) {
      followPri = pr.pri;
      const c = clipEls(pr.pri)[0], at = host();
      if (c && at && at.rows.contains(c)) {
        const cr = c.getBoundingClientRect(), tr = at.rows.getBoundingClientRect(), top = tr.top + at.rowsFrom;
        if (cr.top < top) at.rows.scrollTop -= (top - cr.top) + 6;
        else if (cr.bottom > tr.bottom) at.rows.scrollTop += (cr.bottom - tr.bottom) + 6;
      }
    }
  }
  PZ.people = function () {
    return remote().map(function (p) {
      let where = null;
      const pr = p.pr;
      if (pr && !faded(p)) {
        const L = pr.pri && FM.layerById ? FM.layerById(FM.scene, pr.pri) : null;
        const bits = [];
        if (L) bits.push('on ‘' + (cleanName(L.name) || 'a layer') + '’');
        if (p.ls || pr.tool) bits.push(pr.tool === 'text' ? 'typing' : 'editing');
        else if (own(PN_LABELS, pr.pn)) bits.push(own(PN_LABELS, pr.pn));
        where = bits.join(' · ') || null;
      }
      return { mid: p.mid, name: cleanName(p.name) || 'Someone', color: p.color, role: p.role, st: stateOf(p), where: where, ed: pr ? pr.ed : null, following: following === p.mid };
    });
  };
  PZ.stateOf = function (mid) { return people[mid] ? stateOf(people[mid]) : null; };
  PZ.PALETTE = PALETTE;
  PZ.initials = initials;
  PZ.attach = function (session, opts) {
    const o = opts || {};
    if (S) PZ.detach();
    if (!session || session.adapter !== C.bridge) return false;
    S = session;
    myMid = S.mid;
    autoTick = o.autoTick !== false;
    mySeq = 0; lastSent = ''; lastSentAt = 0; lastTry = 0; prN = -1; roster = []; tlSig = ''; localSig = '';
    ptr = null; myTap = null; lastOnline = S.online !== false; hostAt = now(); peopleSig = ''; layerHidden = null; chipPlaced = '';
    lastFan = 0; lastFull = 0; forceFull = true; rosterSig = ''; ownerPr = null; hostDirty = Object.create(null);
    install();
    if (autoTick) timer = setInterval(function () { try { PZ.tick(); } catch (e) { C.lastError = e; } }, Math.round(1000 / rate()));
    schedule();
    return true;
  };
  PZ.detach = function () {
    const was = !!S;
    if (timer) { clearInterval(timer); timer = null; }
    if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
    if (edgeRaf) { cancelAnimationFrame(edgeRaf); edgeRaf = 0; }
    PZ.unfollow();
    while (bound.length) { const b = bound.pop(); try { b[0].removeEventListener(b[1], b[2], b[3]); } catch (e) {} }
    if (unRebuilt) { try { unRebuilt(); } catch (e) {} unRebuilt = null; }
    clearPainted();
    [layerEl, chipEl, inspEl].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    headPool.concat(edgePool).forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    document.querySelectorAll('.cb-tap').forEach(function (n) { n.remove(); });
    layerEl = chipEl = inspEl = null;
    boxPool.length = 0; ptrPool.length = 0; headPool.length = 0; edgePool.length = 0;
    Object.keys(people).forEach(function (k) { delete people[k]; });
    Object.keys(hp).forEach(function (k) { delete hp[k]; });
    S = null; myMid = null; roster = []; layerHidden = null; followName = ''; chipPlaced = '';
    if (C.ui && C.ui.placeBanner) { try { C.ui.placeBanner(); } catch (e) {} }
    now = function () { return Date.now(); };
    if (was && peopleSig !== '[]') { peopleSig = '[]'; if (C.ui && C.ui.onPeople) { try { C.ui.onPeople(); } catch (e) {} } }
    return was;
  };
  PZ.attached = function () { return !!S; };
  PZ.refresh = function () { if (!S) return; tlSig = ''; schedule(); };
  PZ._state = function () {
    return { attached: !!S, timer: !!timer, listeners: bound.length + (followBound ? 2 : 0) + (unRebuilt ? 1 : 0), people: Object.keys(people).length, raf: !!drawRaf };
  };
  PZ._clock = function (fn) { now = typeof fn === 'function' ? fn : function () { return Date.now(); }; };
  PZ._person = function (mid) { return people[mid] || null; };
  PZ._sample = function () { return sample(); };

  C.presence = PZ;

})(window.FM);
