window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const U = {};
  const PALETTE = ['#ff6b6b', '#ff9f43', '#a3e635', '#a78bfa', '#f472b6', '#6366f1', '#d4a373', '#e879f9'];
  U.PALETTE = PALETTE;
  const ROLES = [['editor', 'Editor', 'can change anything'], ['commenter', 'Commenter', 'can leave notes only'], ['viewer', 'Viewer', 'can only watch']];
  function roleItem(p) { return p[1] + ': ' + p[2]; }

  let installed = false;
  let joinBtn = null;
  let scrim = null, card = null;
  let bannerEl = null, bannerTimer = null;
  let knockQueue = [];
  let pendingKnock = null;
  let hostRoom = null;
  let hostRoomPid = null;
  let relay = null;
  let recon = null;
  let joinFlow = null;
  let joinBusy = 0;
  let wakeLock = null;
  let ridMid = Object.create(null);
  let hostOlder = null;
  let newerClosed = Object.create(null);
  let versionNote = null;
  let resumeT = null;
  let booted = false;
  let bootResume = false;
  let resumeAsk = null;
  let otherTab = null;
  let docWatch = false;
  let ckptTimer = null;
  let ckptSig = null, ckptWhen = 0, lastCkTs = 0;
  let ckptClock = null;
  function el(tag, cls, text) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function btn(cls, text, fn) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (fn) b.addEventListener('click', fn);
    return b;
  }
  function cleanName(s) {
    let t = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, (C.LIMITS && C.LIMITS.NAME) || 32);
    if (/[\ud800-\udbff]$/.test(t)) t = t.slice(0, -1).trim();
    return t;
  }
  function cleanColor(c) {
    const s = String(c == null ? '' : c).toLowerCase();
    return PALETTE.indexOf(s) >= 0 ? s : null;
  }
  U.cleanName = cleanName;
  U.cleanColor = cleanColor;
  let suggested = null;
  function suggestColor() {
    if (!suggested) suggested = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    return suggested;
  }
  U._suggestColor = suggestColor;

  U.getProfile = function () {
    let p = null;
    try { p = JSON.parse(localStorage.getItem('fm.profile') || 'null'); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return null;
    const name = cleanName(p.name), color = cleanColor(p.color);
    if (!name || !color) return null;
    return { mk: typeof p.mk === 'string' ? p.mk : null, name: name, color: color };
  };
  U.setProfile = function (name, color) {
    const n = cleanName(name), c = cleanColor(color);
    if (!n || !c) return null;
    const old = U.getProfile();
    const p = { mk: (old && old.mk) || C.signal.b64url(C.signal.randomBytes(16)), name: n, color: c };
    try { localStorage.setItem('fm.profile', JSON.stringify(p)); } catch (e) {}
    window.dispatchEvent(new Event('fm:profile-change'));
    return p;
  };
  let reopening = false;
  function openCard(id, opts) {
    const o = opts || {};
    reopening = true;
    try { closeCard(); } finally { reopening = false; }
    scrim = el('div', 'collab-scrim');
    card = el('div', 'collab-card fm-ask-card');
    card.id = id;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', o.label || 'Work with friends');
    const home = document.getElementById('home-screen');
    const onLightHome = !!home && !home.classList.contains('hidden')
      && document.documentElement.getAttribute('data-home') === 'light';
    scrim.classList.toggle('collab-light', onLightHome);
    if (o.sheet !== false) card.classList.add('collab-sheet');
    scrim.appendChild(card);
    document.body.appendChild(scrim);
    document.body.classList.add('collab-card-open');
    let downOnScrim = false;
    scrim.addEventListener('pointerdown', function (e) { downOnScrim = e.target === scrim; });
    scrim.addEventListener('click', function (e) { if (e.target === scrim && downOnScrim && o.dismissable !== false) closeCard(); downOnScrim = false; });
    card._esc = function (e) { if (e.key === 'Escape' && o.dismissable !== false) { e.preventDefault(); e.stopPropagation(); closeCard(); } };
    window.addEventListener('keydown', card._esc, true);
    if (o.anchor && FM.popFrom) card._unpop = FM.popFrom(card, o.anchor, { flavour: 'collab' });
    return card;
  }
  function closeCard() {
    if (!card) return;
    if (!reopening && card.id === 'collab-share') abandonSas();
    if (!reopening && card.id === 'collab-share') veilInvite();
    if (card._esc) window.removeEventListener('keydown', card._esc, true);
    if (card._unpop) { try { card._unpop(); } catch (e) {} }
    if (card._onclose) { const f = card._onclose; card._onclose = null; try { f(); } catch (e) {} }
    if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
    scrim = null; card = null;
    document.body.classList.remove('collab-card-open');
  }
  U.close = function () { closeAny(); };
  U.openCard = function (id) { return document.getElementById(id); };
  function bodyOf(c) {
    const b = el('div', 'cs-body cj-body');
    c.appendChild(b);
    return b;
  }
  U.profile = function (opts) {
    const o = opts || {};
    const have = U.getProfile();
    if (have && !o.force) return Promise.resolve(have);
    return new Promise(function (resolve) {
      const c = openCard('collab-profile', { label: 'What should others see?' });
      let done = false;
      c._onclose = function () { if (!done) resolve(null); };
      c.appendChild(el('div', 'fm-ask-title', 'What should others see?'));
      const pb = bodyOf(c);
      const input = el('input', 'fm-ask-input collab-name');
      input.type = 'text';
      input.maxLength = (C.LIMITS && C.LIMITS.NAME) || 32;
      input.placeholder = 'Your name';
      input.setAttribute('aria-label', 'Your name');
      input.setAttribute('enterkeyhint', 'done');
      input.value = (have && have.name) || '';
      pb.appendChild(input);
      const row = el('div', 'collab-swatches');
      let picked = (have && have.color) || suggestColor();
      PALETTE.forEach(function (hex) {
        const s = btn('collab-swatch', '', function () {
          picked = hex;
          row.querySelectorAll('.collab-swatch').forEach(function (x) {
            const on = x === s;
            x.classList.toggle('on', on);
            x.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
        });
        s.style.background = hex;
        s.setAttribute('aria-label', 'Colour ' + hex);
        s.setAttribute('aria-pressed', hex === picked ? 'true' : 'false');
        if (hex === picked) s.classList.add('on');
        row.appendChild(s);
      });
      pb.appendChild(row);
      const err = el('div', 'collab-err hidden');
      pb.appendChild(err);
      const acts = el('div', 'fm-ask-actions');
      acts.appendChild(btn('fm-ask-cancel', 'Cancel', function () { closeCard(); }));
      const cont = btn('fm-ask-ok accent collab-continue', 'Continue', function () {
        const p = U.setProfile(input.value, picked);
        if (!p) {
          err.textContent = cleanName(input.value) ? 'Pick one of the colours.' : 'Type a name so people know who you are.';
          err.classList.remove('hidden');
          input.focus();
          return;
        }
        done = true;
        closeCard();
        resolve(p);
      });
      acts.appendChild(cont);
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopPropagation();
        cont.click();
      });
      c.appendChild(acts);
      input.focus();
      try { input.select(); } catch (e) {}
    });
  };
  function hostKey(pid) { return 'fm.collab.host.' + pid; }
  function loadRoom(pid) {
    let r = null;
    try { r = JSON.parse(localStorage.getItem(hostKey(pid)) || 'null'); } catch (e) { r = null; }
    if (!r || r.v !== 1 || !r.sid) return null;
    r.settings = r.settings || {};
    r.members = (r.members && typeof r.members === 'object') ? r.members : {};
    r.blocked = Array.isArray(r.blocked) ? r.blocked : [];
    r.revoked = (r.revoked && typeof r.revoked === 'object' && !Array.isArray(r.revoked)) ? r.revoked : {};
    r.told = (r.told && typeof r.told === 'object' && !Array.isArray(r.told)) ? r.told : {};
    if (typeof r.codeAt !== 'number') r.codeAt = 0;
    if (typeof r.hub !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(r.hub)) {
      r.hub = C.signal.b64url(C.signal.randomBytes(16));
      saveRoom(pid, r);
    }
    if (!C.signal.normRoomCode(r.code)) {
      r.code = C.signal.newRoomCode();
      r.settings.ask = true;
      saveRoom(pid, r);
    }
    return r;
  }
  function noteMidTop(s) {
    if (!hostRoom || !s || !s.midTop) return;
    const top = s.midTop();
    if (!(top <= (hostRoom.midTop || 0))) hostRoom.midTop = top;
    saveRoom(hostRoomPid || currentPid(), hostRoom);
  }
  function saveRoom(pid, r) {
    if (r && r === hostRoom && hostRoomPid) pid = hostRoomPid;
    try { localStorage.setItem(hostKey(pid), JSON.stringify(r)); } catch (e) {}
  }
  function dropRoom(pid) { try { localStorage.removeItem(hostKey(pid)); } catch (e) {} }
  function hasRoom(pid) { try { return !!localStorage.getItem(hostKey(pid)); } catch (e) { return false; } }
  function hostRoomKeys() {
    const out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('fm.collab.host.') === 0) out.push(k); } } catch (e) {}
    return out;
  }
  function useRoom(pid, create) {
    if (hostRoom && hostRoomPid === pid) return hostRoom;
    hostRoom = loadRoom(pid);
    if (!hostRoom && create) { hostRoom = newRoom(); hostRoomPid = pid; saveRoom(pid, hostRoom); }
    hostRoomPid = hostRoom ? pid : null;
    return hostRoom;
  }
  function newRoom() {
    const r = C.signal.newRoom();
    return {
      v: 1, sid: r.sid, sk: r.sk, code: C.signal.newRoomCode(), codeAt: 0, created: r.created,
      hub: C.signal.b64url(C.signal.randomBytes(16)),
      settings: { ask: true, linkRole: 'editor', editorsInvite: false, roExport: true, max: (C.LIMITS && C.LIMITS.PEOPLE_DEFAULT) || 8 },
      members: {}, blocked: [], revoked: {}
    };
  }
  let codeTtl = null;
  U._codeTtl = function (ms) { codeTtl = (ms == null ? null : ms); return codeTtl; };
  function codeTtlMs() { return codeTtl != null ? codeTtl : ((C.LIMITS && C.LIMITS.CODE_TTL) || 1800000); }
  function codeFresh(r) {
    const room = r || hostRoom;
    return !!room && typeof room.codeAt === 'number' && room.codeAt > 0 && Date.now() - room.codeAt < codeTtlMs();
  }
  function touchCode() {
    if (!hostRoom || C.signal.codesOnly() || !hostRoom.codeAt) return;
    hostRoom.codeAt = Date.now();
    saveRoom(hostRoomPid || currentPid(), hostRoom);
  }
  function showCode() {
    if (!hostRoom || C.signal.codesOnly()) return;
    if (hostRoom.codeAt && !codeFresh()) hostRoom.code = C.signal.newRoomCode();
    hostRoom.codeAt = Date.now();
    saveRoom(hostRoomPid || currentPid(), hostRoom);
  }
  const locks = Object.create(null);
  const releasing = Object.create(null);
  function hostLock(pid) { return 'fm-collab-host-' + pid; }
  function guestLock(gpid) { return 'fm-collab-guest-' + gpid; }
  function takeLock(name) {
    if (locks[name]) return Promise.resolve(true);
    const L = navigator.locks;
    if (!L || typeof L.request !== 'function') return Promise.resolve(true);
    return (releasing[name] || Promise.resolve()).then(function () {
      return new Promise(function (resolve) {
        let answered = false;
        const req = L.request(name, { ifAvailable: true }, function (lock) {
          answered = true;
          if (!lock) { resolve(false); return null; }
          return new Promise(function (release) { locks[name] = { release: release, done: req }; resolve(true); });
        });
        req.catch(function () { if (!answered) resolve(true); });
      });
    });
  }
  function dropLock(name) {
    const l = locks[name];
    if (!l) return;
    delete locks[name];
    const r = releasing[name] = Promise.resolve(l.done).then(function () {}, function () {}).then(function () { if (releasing[name] === r) delete releasing[name]; });
    try { l.release(); } catch (e) {}
  }
  function dropMine(pid) { if (!(C.session && C.session.isOwner && C.session.pid === pid)) dropLock(hostLock(pid)); }
  U._locks = function () { return Object.keys(locks); };
  const OTHER_TAB = 'Sharing is already running in another FreeMotion tab';
  function currentPid() {
    if (FM.storage && FM.storage.openProjectId) return FM.storage.openProjectId();
    return (FM.projects && FM.projects.currentId) ? FM.projects.currentId() : null;
  }
  function projectName() {
    const pid = currentPid();
    const list = (FM.projects && FM.projects.list && FM.projects.list()) || [];
    for (let i = 0; i < list.length; i++) if (list[i].id === pid) return list[i].name || 'this project';
    return (FM.scene && FM.scene.project && FM.scene.project.name) || 'this project';
  }

  function stateLine(s) {
    if (!s) return 'Not sharing';
    const n = s.peerIds ? s.peerIds().length : 0;
    if (!n) return 'Live · waiting for someone';
    return 'Live · ' + n + (n === 1 ? ' person here' : ' people here');
  }

  function memberRows(s) {
    const list = el('ul', 'cs-people');
    const me = U.getProfile() || { name: 'You', color: suggestColor() };
    list.appendChild(personRow(me.name, me.color, 'you', null, null));
    if (!s || !s.host) return list;
    const members = s.host.members || {};
    Object.keys(members).forEach(function (mid) {
      if (mid === s.host.ownerMid) return;
      const m = members[mid];
      list.appendChild(personRow(m.name || 'Someone', m.color || '#888888', m.role, mid, s));
    });
    if (hostRoom && hostRoomPid === ((s && s.pid) || currentPid())) {
      Object.keys(hostRoom.members).forEach(function (rid) {
        const m = memberByRid(rid);
        if (!m) return;
        const mid = ridMid[rid];
        if (mid && members[mid]) return;
        list.appendChild(offlineRow(rid, m));
      });
    }
    return list;
  }
  function offlineRow(rid, m) {
    const li = personRow(m.name || 'Someone', m.color || '#888888', m.role, null, null, { st: 'off' });
    li.setAttribute('data-rid', rid);
    const b = btn('cs-role', labelFor(m.role) + ' ▾', function (e) {
      const r = b.getBoundingClientRect();
      const items = ROLES.map(function (p) {
        return { label: roleItem(p), action: function () { const x = memberByRid(rid); if (x) { x.role = p[0]; saveRoom(hostRoomPid || currentPid(), hostRoom); } redrawShare(); } };
      });
      items.push({ sep: true });
      items.push({ label: 'Forget', action: function () { forgetRid(rid); redrawShare(); } });
      items.push({ label: 'Remove…', danger: true, action: function () { removePerson(null, null, m.name, rid); } });
      FM.contextMenu.show(r.left, r.bottom + 4, items, { from: r, opener: b });
      e.stopPropagation();
    });
    roleChev(b);
    b.setAttribute('aria-label', 'Change what ' + (cleanName(m.name) || 'they') + ' can do');
    li.appendChild(b);
    return li;
  }
  function presenceOf(mid) {
    if (!mid || !C.presence || !C.presence.people) return null;
    const list = C.presence.people();
    for (let i = 0; i < list.length; i++) if (list[i].mid === mid) return list[i];
    return null;
  }
  function statusLine(role, pz) {
    const bits = [role === 'you' ? 'You · Owner' : labelFor(role)];
    if (pz) {
      if (pz.st === 'away') bits.push('away');
      else if (pz.st === 'off') bits.push('offline');
      if (pz.st !== 'off' && pz.ed && FM.editor && FM.editor.isSimple && FM.editor.isSimple()) bits.push(pz.ed === 's' ? 'in Simple' : 'in the Full editor');
      if (pz.st !== 'off' && pz.where) bits.push(pz.where);
      if (pz.following) bits.push('you’re watching along');
    }
    return bits.join(' · ');
  }
  function startFollow(mid, name) {
    if (!C.presence) return false;
    if (C.presence.follow(mid)) { closeAny(); return true; }
    const why = C.presence.canFollow ? C.presence.canFollow(mid) : 'left';
    const who = cleanName(name) || 'They';
    if (FM.toast) FM.toast(why === 'away' ? who + ' is away right now' : why === 'off' ? who + ' is offline right now'
      : why === 'gone' ? 'You’re not connected. Nobody to watch along with' : who + ' has left', 2600);
    U.onPeople();
    return false;
  }
  function followItem(mid, name) {
    const pz = presenceOf(mid);
    if (!pz || !C.presence) return null;
    if (pz.st === 'off' && !pz.following) return null;
    return pz.following
      ? { label: 'Stop watching along', action: function () { C.presence.unfollow(); redrawShare(); } }
      : { label: 'Watch along: your screen follows theirs', action: function () { startFollow(mid, name); } };
  }
  function dotColor(pz, color) { return cleanColor(pz && pz.color) || cleanColor(color) || '#888888'; }

  function personRow(name, color, role, mid, s, pzIn) {
    const li = el('li', 'cs-person');
    if (mid) li.setAttribute('data-mid', mid);
    li.setAttribute('data-role', role || '');
    const pz = pzIn || presenceOf(mid);
    const dot = el('span', 'cs-dot');
    dot.style.background = dotColor(pz, color);
    li.appendChild(dot);
    const txt = el('div', 'cs-ptext');
    txt.appendChild(el('div', 'cs-pname', cleanName(name) || 'Someone'));
    txt.appendChild(el('div', 'cs-prole', statusLine(role, pz)));
    if (pz && pz.st !== 'here') li.classList.add('cs-away');
    li.appendChild(txt);
    if (mid && s) {
      const b = btn('cs-role', labelFor(role) + ' ▾', function (e) {
        const r = b.getBoundingClientRect();
        const items = ROLES.map(function (p) {
          return { label: roleItem(p), action: function () { U.setMemberRole(mid, p[0]); } };
        });
        items.push({ sep: true });
        const f = followItem(mid, name);
        if (f) items.push(f);
        items.push({ label: 'Remove…', danger: true, action: function () { removePerson(s, mid, name); } });
        FM.contextMenu.show(r.left, r.bottom + 4, items, { from: r, opener: b });
        e.stopPropagation();
      });
      roleChev(b);
      b.setAttribute('aria-label', 'Change what ' + (cleanName(name) || 'they') + ' can do');
      li.appendChild(b);
    }
    return li;
  }
  function labelFor(role) {
    if (role === 'owner') return 'Owner';
    for (let i = 0; i < ROLES.length; i++) if (ROLES[i][0] === role) return ROLES[i][1];
    return 'Editor';
  }
  function removePerson(s, mid, name, ridIn) {
    FM.ask({
      title: 'Remove ' + (cleanName(name) || 'them') + '?',
      message: 'They lose the live copy straight away and can’t rejoin from that device, even with a new link. The link and the short code change too, so send the new link to anyone still to join. Their own copy of the project stays on their device.',
      ok: 'Remove', danger: true
    }).then(function (yes) {
      if (!yes) return;
      const rid = ridIn || ridOfMid(mid);
      if (rid) revokeRid(rid);
      if (s && mid) {
        const ep = s._eps && s._eps[mid];
        removing[mid] = true;
        if (ep) { try { ep.send('ctl', { t: 'bye', why: 'removed' }); } catch (e) {} try { ep.close(); } catch (e) {} }
        setTimeout(function () { delete removing[mid]; }, 0);
        s.dropPeer(mid);
      }
      rotateRoom();
      redrawShare();
      if (FM.toast) FM.toast((cleanName(name) || 'They') + ' removed. The link and short code have changed, so the old ones no longer work', 3200);
    });
  }
  function rotateRoom() {
    if (!hostRoom) return;
    const r = C.signal.newRoom();
    hostRoom.sid = r.sid; hostRoom.sk = r.sk; hostRoom.code = C.signal.newRoomCode();
    hostRoom.codeAt = panelRoot() ? Date.now() : 0;
    saveRoom(hostRoomPid || currentPid(), hostRoom);
    stopHostRelay();
    startHostRelay();
    pushSettings();
  }
  function noteRole(mid, role) {
    if (!hostRoom) return;
    Object.keys(ridMid).forEach(function (rid) {
      const m = ridMid[rid] === mid ? memberByRid(rid) : null;
      if (m) { m.role = role; saveRoom(currentPid(), hostRoom); }
    });
  }
  function ridOfMid(mid) {
    let rid = null;
    Object.keys(ridMid).forEach(function (k) { if (ridMid[k] === mid) rid = k; });
    return rid;
  }
  function forgetRid(rid) {
    if (!hostRoom || !memberByRid(rid)) return false;
    delete hostRoom.members[rid];
    delete ridMid[rid];
    saveRoom(hostRoomPid || currentPid(), hostRoom);
    if (relay) syncMemberRooms(relay);
    return true;
  }
  U._forgetRid = forgetRid;
  let waived = Object.create(null);
  function pruneWaived() {
    const s = C.session;
    Object.keys(waived).forEach(function (rid) {
      if (!memberByRid(rid)) { delete waived[rid]; return; }
      if (s && ridMid[rid] && s.peerIds && s.peerIds().indexOf(ridMid[rid]) >= 0) delete waived[rid];
    });
  }
  function hereRid(rid) { const s = C.session; return !!(s && ridMid[rid] && s.peerIds && s.peerIds().indexOf(ridMid[rid]) >= 0); }
  U.roomEditors = function () {
    if (!hostRoom || !hostRoom.members) return [];
    if (hostRoomPid && FM.projects && FM.projects.currentId && hostRoomPid !== FM.projects.currentId()) return [];
    pruneWaived();
    return Object.keys(hostRoom.members).filter(rid => { const m = hostRoom.members[rid]; return !!m && m.role === 'editor' && !waived[rid]; });
  };
  U.offlineEditors = function () {
    return U.roomEditors().filter(function (rid) { return !hereRid(rid); }).map(function (rid) { return { rid: rid, name: cleanName(hostRoom.members[rid].name) || 'Someone' }; });
  };
  U.waiveOffline = function (rids) {
    if (!hostRoom) return 0;
    let n = 0;
    (rids || U.offlineEditors().map(function (e) { return e.rid; })).forEach(function (rid) {
      if (memberByRid(rid) && !hereRid(rid) && !waived[rid]) { waived[rid] = 1; n++; }
    });
    return n;
  };
  U._waived = function () { pruneWaived(); return Object.keys(waived); };
  U._testRoom = function (room, pid, map) {
    const was = { room: hostRoom, pid: hostRoomPid, map: ridMid, waived: waived };
    hostRoom = room; hostRoomPid = pid; ridMid = map || Object.create(null); waived = Object.create(null);
    return was;
  };
  U._testRoomBack = function (was) { hostRoom = was.room; hostRoomPid = was.pid; ridMid = was.map; waived = was.waived; };
  U.setMemberRole = function (who, role) {
    const s = C.session;
    if (!hostRoom || !s || ['editor', 'commenter', 'viewer'].indexOf(role) < 0) return false;
    const m = memberByRid(who);
    if (m) {
      if (hereRid(who)) { const mid = ridMid[who]; s.setPeerRole(mid, role); noteRole(mid, role); }
      else { m.role = role; saveRoom(currentPid(), hostRoom); }
    } else if (s.setPeerRole && s.setPeerRole(who, role) !== false) noteRole(who, role);
    else return false;
    redrawShare();
    return true;
  };
  U.onPeerLeft = function (mid, why) {
    leftWhy[mid] = why || 'left';
    if (why !== 'left' || !hostRoom) return false;
    const rid = ridOfMid(mid);
    if (!rid || !forgetRid(rid)) return false;
    redrawShare();
    paintRelayLine();
    return true;
  };
  function revokeRid(rid) {
    if (!hostRoom) return false;
    const m = memberByRid(rid);
    if (!m) return false;
    hostRoom.blocked = Array.isArray(hostRoom.blocked) ? hostRoom.blocked : [];
    if (hostRoom.blocked.indexOf(rid) < 0) hostRoom.blocked.push(rid);
    if (m.pmk && hostRoom.blocked.indexOf('p:' + m.pmk) < 0) hostRoom.blocked.push('p:' + m.pmk);
    if (hostRoom.blocked.length > 200) hostRoom.blocked.splice(0, hostRoom.blocked.length - 200);
    hostRoom.revoked = hostRoom.revoked || {};
    if (typeof m.tok === 'string') hostRoom.revoked[rid] = m.tok;
    const ks = Object.keys(hostRoom.revoked);
    if (ks.length > 20) ks.slice(0, ks.length - 20).forEach(function (k) { delete hostRoom.revoked[k]; if (hostRoom.told) delete hostRoom.told[k]; });
    delete hostRoom.members[rid];
    delete ridMid[rid];
    saveRoom(hostRoomPid || currentPid(), hostRoom);
    if (relay) syncMemberRooms(relay);
    return true;
  }


  let shareStep = 'main';
  let offerLink = null;
  let connecting = false;
  let shareNote = null;
  function drawNote(head) {
    if (!shareNote) return;
    const o = typeof shareNote === 'string' ? { words: shareNote } : shareNote, line = el('div', 'cs-note', o.words);
    if (o.update) line.appendChild(btn('cj-alt accent', 'Update', function () { U.updateNow(); }));
    head.appendChild(line); shareNote = null;
  }
  let connectWait = null;
  U._connectWait = function (ms) { connectWait = (ms == null ? null : ms); return connectWait; };
  function openedWithin(link) {
    const ms = connectWait != null ? connectWait : ((C.LIMITS && C.LIMITS.ICE_CONNECT) || 20000);
    return new Promise(function (res, rej) {
      let done = false;
      const t = setTimeout(function () { if (done) return; done = true; rej({ why: 'timeout' }); }, ms);
      link.opened.then(
        function (v) { if (done) return; done = true; clearTimeout(t); res(v); },
        function (e) { if (done) return; done = true; clearTimeout(t); rej(e); }
      );
    });
  }
  let pasteWait = null;
  U._pasteWait = function (ms) { pasteWait = (ms == null ? null : ms); return pasteWait; };
  function answeredWithin(link, onStart, onLost) {
    const outer = pasteWait != null ? pasteWait : ((C.LIMITS && C.LIMITS.CODE_ANSWER_WAIT) || 600000);
    const inner = connectWait != null ? connectWait : ((C.LIMITS && C.LIMITS.ICE_CONNECT) || 20000);
    const grace = (C.link && C.link.grace) ? C.link.grace() : ((C.LIMITS && C.LIMITS.LINK_GRACE) || 120000);
    const pc = link.pc;
    return new Promise(function (res, rej) {
      let done = false, tIn = null, tLost = null;
      const tOut = setTimeout(function () { end(rej, { why: 'expired' }); }, outer);
      function end(f, v) {
        if (done) return;
        done = true;
        clearTimeout(tOut); clearTimeout(tIn); clearTimeout(tLost);
        if (pc && pc.removeEventListener) {
          try { pc.removeEventListener('connectionstatechange', check); pc.removeEventListener('iceconnectionstatechange', check); } catch (e) {}
        }
        f(v);
      }
      function check() {
        if (done || !pc) return;
        const st = pc.connectionState;
        if (!tIn && st === 'closed') { end(rej, { why: 'closed' }); return; }
        if (!tIn && (st === 'failed' || link.down === true)) {
          if (!tLost) {
            tLost = setTimeout(function () { end(rej, { why: 'closed' }); }, grace);
            if (onLost) { try { onLost(true); } catch (e) {} }
          }
          return;
        }
        if (tLost) {
          clearTimeout(tLost); tLost = null;
          if (onLost) { try { onLost(false); } catch (e) {} }
        }
        if (tIn || st !== 'connected') return;
        clearTimeout(tOut);
        tIn = setTimeout(function () { end(rej, { why: 'timeout' }); }, inner);
        if (onStart) { try { onStart(); } catch (e) {} }
      }
      if (pc && pc.addEventListener) {
        try { pc.addEventListener('connectionstatechange', check); pc.addEventListener('iceconnectionstatechange', check); } catch (e) {}
      }
      check();
      link.opened.then(function (v) { end(res, v); }, function (e) {
        const w = e && e.why;
        end(rej, !tIn && (w === 'ice' || w === 'channel' || w === 'closed') ? { why: 'closed' } : e);
      });
    });
  }
  U._answeredWithin = answeredWithin;
  const LOST_TOUCH = 'Lost touch with them. This swap code still works if they come back';
  function dropOffer(delayMs) {
    if (sasPending) answerSas('dropped');
    connectingCode = '';
    if (offerLink) {
      const l = offerLink;
      offerLink = null;
      if (delayMs) setTimeout(function () { try { l.close(); } catch (e) {} }, delayMs);
      else { try { l.close(); } catch (e) {} }
    }
    connecting = false;
    shareStep = 'main';
  }
  let fhost = null;
  let fhostShowedCode = false;
  let fhostObs = null;
  let arming = null;
  let pendingLinkRole = null;
  let shrNow = null;
  function friendsDlg() { return document.getElementById('canvas-dialog'); }
  function friendsVisible() {
    if (shrNow && shrNow.host.isConnected) return true;
    const d = friendsDlg();
    if (!d || d.classList.contains('hidden') || !d.classList.contains('cv-fr-big')) return false;
    const f = document.getElementById('cv-friends');
    return !!(f && f.getClientRects().length);
  }
  function fhostLive() { return !!fhost && fhost.isConnected && friendsVisible(); }
  function panelRoot() { return (card && card.id === 'collab-share') ? card : (fhostLive() ? fhost : null); }
  function mountHost(host) {
    if (fhostShowedCode) { fhostShowedCode = false; touchCode(); }
    host.textContent = '';
    return host;
  }
  function watchFriendsHost() {
    if (shrNow) return;
    if (fhostObs || typeof MutationObserver === 'undefined') return;
    const d = friendsDlg();
    if (!d) return;
    fhostObs = new MutationObserver(function () { const dd = friendsDlg(); if (!dd || dd.classList.contains('hidden')) U.friendsClosed(); });
    fhostObs.observe(d, { attributes: true, attributeFilter: ['class'] });
  }
  function closeAny() {
    closeCard();
    if (shrNow) { shrClose(); return; }
    if (fhost) { if (FM.closeCanvasDialog) FM.closeCanvasDialog(); else U.friendsClosed(); }
  }

  function redrawShare() {
    if (card && card.id === 'collab-share') { U.share({ keepStep: true }); return; }
    if (fhostLive()) U.renderFriends(fhost, { keepStep: true });
    else U.friendsBar();
  }
  function ckNow() { return ckptClock ? ckptClock() : Date.now(); }
  function checkpoint(pid, kind) {
    if (!pid || !FM.storage || !FM.storage.collabPut) return Promise.resolve(false);
    const D = { project: C._viewOfProject(FM.scene.project), layers: FM.scene.layers };
    let body;
    try { body = JSON.stringify(D, FM.jsonReplacer); } catch (e) { return Promise.resolve(false); }
    const prefix = 'collab:ckpt:' + pid + ':';
    const ts = Math.max(Math.round(ckNow()), lastCkTs + 1);
    lastCkTs = ts;
    const s = C.session;
    if (s && s.isOwner && s.host) { ckptSig = s.host.epoch + ':' + s.host.seq; ckptWhen = ckNow(); }
    const same = (kind === 'resume' || kind === 'stop') && FM.storage.collabKeys
      ? FM.storage.collabKeys(prefix).then(function (keys) {
        return keys.length ? FM.storage.collabGet(keys[keys.length - 1]).then(function (v) { return v === body; }) : false;
      }).catch(function () { return false; })
      : Promise.resolve(false);
    return same.then(function (dup) {
      if (dup) return true;
      return FM.storage.collabPut(prefix + ts + (kind === 'arm' ? '-arm' : ''), body).then(function () {
        if (!FM.storage.collabKeys) return true;
        return FM.storage.collabKeys(prefix).then(function (keys) {
          const keep = (C.LIMITS && C.LIMITS.CKPT_KEEP) || 10;
          const arms = keys.filter(isArmKey);
          const pinned = arms.length ? arms[arms.length - 1] : null;
          const rest = keys.filter(function (k) { return k !== pinned; });
          const old = rest.slice(0, Math.max(0, rest.length - (pinned ? keep - 1 : keep)));
          return Promise.all(old.map(function (k) { return FM.storage.collabDel(k); })).then(function () { return true; });
        });
      });
    }).catch(function () { return false; });
  }
  function isArmKey(k) { return /-arm$/.test(k); }
  U._checkpoint = checkpoint;
  function oddIds(list) {
    const seen = new Set(), odd = [], KEY = C.path.KEYVAL_RE;
    list.forEach(function (l) {
      if (!l) return;
      const first = !seen.has(l.id), named = typeof l.id === 'string' && KEY.test(l.id);
      seen.add(l.id);
      if (!first || !named) odd.push({ l: l, was: l.id, id: FM.uid('layer'), moves: first, rev: l.mediaRev || 0 });
    });
    return odd;
  }
  async function ownIds(turn) {
    if (!oddIds(FM.scene.layers).length) return 0;
    const pid = currentPid();
    try { await FM.storage.hydrateSceneMedia({ onlyMissing: true }); } catch (e) {}
    if (currentPid() !== pid) return null;
    FM._mediaBusy = (FM._mediaBusy || 0) + 1;
    try { return await giveIds(pid, turn || 0); } finally { FM._mediaBusy = Math.max(0, (FM._mediaBusy || 1) - 1); }
  }
  async function giveIds(pid, turn) {
    const list = FM.scene.layers, anew = oddIds(list), put = [];
    const same = function () { return FM.scene.layers === list && anew.every(function (x) { return (x.l.mediaRev || 0) === x.rev; }); };
    for (let i = 0; i < anew.length; i++) {
      const x = anew[i], filed = !!x.was && x.l.type !== 'text', live = filed ? FM.media.get(x.was) : null;
      let ok = true, opened = true;
      try {
        const src = filed ? (await FM.storage.readMedia(x.was, { strict: true })) || live : null;
        if (src && src.file) { put.push(x.id); ok = await FM.storage.writeMedia(x.id, { file: src.file, kind: src.kind, rev: src.rev || 0 }); }
        if (ok && live && live.file) { opened = false; await FM.reloadMediaTo(x.was, x.id); opened = !!FM.media.get(x.id); }
      } catch (e) { if (opened) ok = false; }
      if (ok && opened && same()) continue;
      anew.forEach(function (y) { if (FM.media.get(y.id)) FM.media.remove(y.id); });
      await Promise.all(put.map(function (id) { return FM.storage.removeMedia(id); }));
      if (currentPid() !== pid) return null;
      if (ok && opened && turn < 2) return ownIds(turn + 1);
      if (FM.toast) FM.toast('Sharing did not start: ' + (!ok ? 'the file of one clip could not be copied. Free some storage, then try again' : !opened ? 'one clip could not be opened. Close and open the project, then try again' : 'the project changed while a clip was being copied. Try again'), 5000);
      return null;
    }
    if (anew.length) {
      anew.forEach(function (x) { x.l.id = x.id; });
      const moved = anew.filter(function (x) { return x.moves && x.was; });
      if (moved.length) {
        const map = Object.create(null), now = function (id) { return map[id] || id; };
        list.forEach(function (l) { if (l) map[l.id] = l.id; });
        moved.forEach(function (x) { map[x.was] = x.id; });
        FM.storage._moveRefs(list, map);
        if (FM.remapCommentPins) FM.remapCommentPins(FM.scene.project, list, map);
        FM.scene.selectedId = now(FM.scene.selectedId); FM.scene.selectedIds = (FM.scene.selectedIds || []).map(now);
        moved.forEach(function (x) { if (FM.media.get(x.was)) FM.media.remove(x.was); });
      }
      if (FM.history) FM.history.forget();
      if (FM.refreshAll) FM.refreshAll();
    }
    return anew.length;
  }
  U._ckptClock = function (fn) { ckptClock = typeof fn === 'function' ? fn : null; return !!ckptClock; };
  function ckptTick() {
    const s = C.session;
    if (!s || !s.isOwner || !s.host) return Promise.resolve(false);
    const every = (C.LIMITS && C.LIMITS.CKPT_EVERY) || 600000;
    if (ckNow() - ckptWhen < every) return Promise.resolve(false);
    if (s.host.epoch + ':' + s.host.seq === ckptSig) return Promise.resolve(false);
    return checkpoint(s.pid || currentPid(), 'tick');
  }
  U._ckptTick = ckptTick;
  function armCkpt() {
    stopCkpt();
    const s = C.session;
    if (s && s.host) ckptSig = s.host.epoch + ':' + s.host.seq;
    ckptWhen = ckNow();
    ckptTimer = setInterval(function () { try { ckptTick(); } catch (e) { C.lastError = e; } }, 30000);
  }
  function stopCkpt() { if (ckptTimer) { clearInterval(ckptTimer); ckptTimer = null; } }
  U._ckptTimer = function () { return !!ckptTimer; };
  function listCheckpoints(pid) {
    if (!pid || !FM.storage || !FM.storage.collabKeys) return Promise.resolve([]);
    const prefix = 'collab:ckpt:' + pid + ':';
    return FM.storage.collabKeys(prefix).then(function (keys) {
      return Promise.all(keys.slice().reverse().map(function (k) {
        return FM.storage.collabGet(k).then(function (v) {
          let d = null;
          try { d = typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { d = null; }
          const ts = parseInt(k.slice(prefix.length), 10);
          if (!d || !d.project || !Array.isArray(d.layers) || !isFinite(ts)) return null;
          return { key: k, ts: ts, arm: isArmKey(k), layers: d.layers.length, w: d.project.width, h: d.project.height };
        });
      }));
    }).then(function (rows) { return rows.filter(Boolean); }, function () { return []; });
  }
  U._listCheckpoints = listCheckpoints;
  function whenLabel(ts) {
    const d = new Date(ts), now = new Date();
    let t = '';
    try { t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { t = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
    if (d.toDateString() === now.toDateString()) return 'Today, ' + t;
    const y = new Date(now.getTime() - 86400000);
    if (d.toDateString() === y.toDateString()) return 'Yesterday, ' + t;
    try { return d.toLocaleDateString() + ', ' + t; } catch (e) { return t; }
  }
  function absLabel(ts) {
    const d = new Date(ts);
    let day = '', t = '';
    try { day = d.toLocaleDateString([], d.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { day = d.toDateString(); }
    try { t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { t = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
    return day + ', ' + t;
  }
  U._absLabel = absLabel;
  function restoreCheckpoint(key, name) {
    return FM.storage.collabGet(key).then(function (v) {
      let d = null;
      try { d = typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { d = null; }
      if (!d || !d.project || !Array.isArray(d.layers)) return null;
      return FM.projects.duplicateFrom(d, { name: name }).then(function (nid) {
        if (!nid) return null;
        try {
          const idx = FM.projects.list();
          const e = idx.find(function (x) { return x.id === nid; });
          if (e) { e.width = d.project.width; e.height = d.project.height; e.fps = d.project.fps; e.duration = d.project.duration; FM.projects.saveIndex(idx); }
        } catch (e) {}
        return nid;
      });
    });
  }
  U._restoreCheckpoint = restoreCheckpoint;
  function pushSettings() {
    const s = C.session;
    if (!s || !s.isOwner || !s.setRoomSettings || !hostRoom) return false;
    const st = hostRoom.settings || {};
    return s.setRoomSettings({ roExport: st.roExport !== false, editorsInvite: !!st.editorsInvite, max: maxPeople(),
      ask: st.ask !== false, linkRole: st.linkRole || 'editor',
      link: C.signal.codesOnly() ? null : C.signal.inviteLink(hostRoom) });
  }
  U._pushSettings = pushSettings;
  function applyRoleClasses() {
    syncLive();
    syncCmt();
    const b = document.body;
    const r = C.myRole ? C.myRole() : 'owner';
    const ro = installed && (r === 'viewer' || r === 'commenter');
    b.classList.toggle('collab-ro', ro);
    b.classList.toggle('collab-commenter', ro && r === 'commenter');
    b.classList.toggle('collab-viewer', ro && r === 'viewer');
    let note = document.getElementById('collab-ro-note');
    if (!ro) { if (note) note.remove(); return; }
    const panel = document.getElementById('inspector-panel'), insp = document.getElementById('inspector');
    if (!panel || !insp || insp.parentNode !== panel) return;
    if (!note) { note = el('div', 'collab-ro-note'); note.id = 'collab-ro-note'; note.setAttribute('role', 'status'); }
    if (note.parentNode !== panel || note.nextSibling !== insp) panel.insertBefore(note, insp);
    const t = r === 'viewer' ? 'View only' : 'Comments only';
    if (note.textContent !== t) note.textContent = t;
  }
  U.applyRoleClasses = applyRoleClasses;
  let liveEl = null;
  function syncLive() {
    const s = C.session, st = document.getElementById('stage');
    let text = null, guest = false;
    if (installed && st && s && C.active && !s.ended) {
      if (s.isOwner) text = 'LIVE';
      else if (s.online !== false) { text = 'Live · ' + hostNameOf(s); guest = true; }
    }
    if (!text) {
      if (liveEl && liveEl.parentNode) liveEl.parentNode.removeChild(liveEl);
      liveEl = null;
      return;
    }
    if (!liveEl) {
      liveEl = el('button', 'collab-live');
      liveEl.id = 'collab-live';
      liveEl.type = 'button';
      liveEl.appendChild(el('i', 'clv-dot'));
      liveEl.appendChild(el('span', 'clv-txt'));
      liveEl.addEventListener('click', function (e) { e.stopPropagation(); U.openPeople(); });
    }
    if (liveEl.parentNode !== st) st.appendChild(liveEl);
    liveEl.classList.toggle('clv-guest', guest);
    const t = liveEl.querySelector('.clv-txt');
    if (t.textContent !== text) t.textContent = text;
    liveEl.setAttribute('aria-label', guest ? 'Live: ' + hostNameOf(s) + '’s project. See who is here, or leave' : 'Live: you are sharing this project. See who is here');
    placeLive();
  }
  function placeLive() {
    const p = liveEl;
    if (!p || !p.parentNode) return;
    const stage = p.parentNode;
    const chip = [document.getElementById('collab-people')].filter(function (n) {
      return n && n.parentNode === stage && n.offsetWidth;
    })[0];
    const sr = stage.getBoundingClientRect();
    const left = chip ? Math.round(chip.getBoundingClientRect().right - sr.left + 6) : 8;
    if (p.style.left !== left + 'px') p.style.left = left + 'px';
    p.style.maxWidth = Math.max(60, Math.round(sr.width) - left - 46) + 'px';
  }
  let cmtEl = null;
  const CMT_SVG = 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5v7a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17h-2A2.5 2.5 0 0 1 3 14.5v-7A2.5 2.5 0 0 1 5.5 5z';
  function syncCmt() {
    const st = document.getElementById('stage');
    const CM = C.comments;
    const s = C.session;
    const live = !!(s && C.active && !s.ended);
    const on = !!(installed && st && CM && CM.installed && CM.installed() && (live || CM.list().length));
    if (!on) {
      if (cmtEl && cmtEl.parentNode) cmtEl.parentNode.removeChild(cmtEl);
      cmtEl = null;
      return;
    }
    if (!cmtEl) {
      cmtEl = el('button', 'collab-cmt');
      cmtEl.id = 'collab-cmt';
      cmtEl.type = 'button';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.9');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', CMT_SVG);
      svg.appendChild(path);
      cmtEl.appendChild(svg);
      cmtEl.appendChild(el('span', 'ccm-n hidden'));
      cmtEl.addEventListener('click', function (e) { e.stopPropagation(); if (C.comments) C.comments.open(); });
    }
    if (cmtEl.parentNode !== st) st.appendChild(cmtEl);
    const n = CM.unread ? CM.unread() : 0, open = CM.count();
    const badge = cmtEl.querySelector('.ccm-n');
    const txt = n ? (n > 99 ? '99+' : String(n)) : '';
    if (badge.textContent !== txt) badge.textContent = txt;
    badge.classList.toggle('hidden', !n);
    const label = n ? 'Comments: ' + n + ' new' : open ? 'Comments: ' + open + ' open' : 'Comments';
    if (cmtEl.getAttribute('aria-label') !== label) { cmtEl.setAttribute('aria-label', label); cmtEl.title = label; }
    placeCmt();
  }
  U.syncCmt = syncCmt;
  function placeCmt() {
    const b = cmtEl;
    if (!b || !b.parentNode) return;
    const stage = b.parentNode;
    const prev = [liveEl, document.getElementById('collab-people')].filter(function (n) {
      return n && n.parentNode === stage && n.offsetWidth;
    })[0];
    const sr = stage.getBoundingClientRect();
    const left = prev ? Math.round(prev.getBoundingClientRect().right - sr.left + 6) : 8;
    if (b.style.left !== left + 'px') b.style.left = left + 'px';
  }
  function hasComments() { return !!(C.comments && C.comments.installed && C.comments.installed() && C.comments.list().length); }

  function roleWords(r) { return r === 'viewer' ? 'a Viewer' : r === 'commenter' ? 'a Commenter' : 'an Editor'; }
  function rememberRights(s) {
    if (!s || s.isOwner || !s.gpid || !FM.projects || !FM.projects.patchCollab) return;
    const patch = { role: s.role };
    if (s.roomSettings) patch.roExport = s.roomSettings.roExport !== false;
    try { FM.projects.patchCollab(s.gpid, patch); } catch (e) {}
  }
  U.onRole = function () {
    rememberRights(C.session);
    setAsk(null);
    applyRoleClasses();
    const s = C.session;
    const root = panelRoot();
    if (root && s && !s.isOwner) drawGuestPanel(s, root === card ? undefined : root);
    U.friendsBar();
    if (C.comments && C.comments.onRole) { try { C.comments.onRole(); } catch (e) {} }
    if (s && !s.isOwner && FM.toast) FM.toast((s.hostName || 'The owner') + ' made you ' + roleWords(s.role), 2600);
  };
  U.onSettings = function () {
    const s = C.session;
    rememberRights(s);
    const root = panelRoot();
    if (root && s && !s.isOwner) drawGuestPanel(s, root === card ? undefined : root);
  };
  U.onComments = function () {
    syncCmt();
    const root = panelRoot();
    if (!root) return;
    const row = root.querySelector('.cs-comments');
    if (!row) return;
    const fresh = commentsRow();
    if (row.querySelector(':scope > .shr-lead')) shrDoor(fresh, SHR_IC.talk);
    row.parentNode.replaceChild(fresh, row);
  };
  function commentsRow() {
    const n = C.comments ? C.comments.count() : 0;
    const b = btn('cs-navrow cs-comments', n ? 'Comments · ' + n + ' open' : 'Comments', function () {
      closeAny();
      if (C.comments) C.comments.open();
    });
    return b;
  }
  U._offer = function () { return offerLink; };

  U.share = function (opts) {
    const o = opts || {};
    if (!U.labsOn()) return Promise.resolve(null);
    if (!o.keepStep) { shareStep = 'main'; veilInvite(); }
    const s = C.session;
    if (s && !s.isOwner) return drawGuestPanel(s);
    if (!s) {
      const lc = cardOf(currentPid());
      if (lc && lc.collab) return Promise.resolve(drawLinkedPanel(lc));
      return armShare().then(function (ok) { return ok ? drawShare() : null; });
    }
    useRoom(s.pid || currentPid(), true);
    showCode();
    startHostRelay();
    return Promise.resolve(drawShare());
  };
  function armShare() {
    if (arming) return arming;
    if (!U.labsOn() || C.session) return Promise.resolve(false);
    const lc = cardOf(currentPid());
    if (lc && lc.collab) return Promise.resolve(false);
    const a = arming = U.profile().then(function (p) {
      if (!p) return false;
      const pid = currentPid();
      return takeLock(hostLock(pid)).then(async function (mine) {
        if (!mine) {
          FM.ask({ title: OTHER_TAB, single: true, ok: 'OK', message: 'This project is being shared from another FreeMotion tab or window. Share from there, or stop sharing there first and try again here.' });
          return false;
        }
        const own = await ownIds();
        if (own === null || C.session || currentPid() !== pid) { dropMine(pid); return false; }
        const had = hasRoom(pid);
        useRoom(pid, true);
        if (pendingLinkRole && hostRoom && hostRoom.settings) { hostRoom.settings.linkRole = pendingLinkRole; saveRoom(pid, hostRoom); }
        pendingLinkRole = null;
        showCode();
        return checkpoint(pid, 'arm').then(function () {
          if (C.session || currentPid() !== pid) {
            dropMine(pid);
            if (!had && !(C.session && C.session.pid === pid)) { dropRoom(pid); if (hostRoomPid === pid) { hostRoom = null; hostRoomPid = null; } }
            return false;
          }
          C.share({ ownerInfo: { name: p.name, color: p.color }, sid: hostRoom.sid, midFloor: hostRoom.midTop || 0 });
          afterArm();
          return true;
        });
      });
    });
    a.then(function () { if (arming === a) arming = null; }, function () { if (arming === a) arming = null; });
    return a;
  }
  function afterArm() {
    forgetPeerNotes();
    if (hostRoom && (hostRoom.paused || hostRoom.coded != null)) { delete hostRoom.paused; delete hostRoom.coded; saveRoom(hostRoomPid || currentPid(), hostRoom); }
    ridMid = Object.create(null); waived = Object.create(null);
    hostOlder = null;
    startHostRelay();
    pushSettings();
    armCkpt();
    watchDoc();
    takeWake();
    keepNote = isPhoneNow() && fhostLive();
    U.syncBanner();
  }
  U.renderFriends = function (host, o) {
    if (!host) return null;
    const b0 = shrNow && host === shrNow.host ? host.querySelector(':scope > .cs-body') : null, at = b0 ? b0.scrollTop : 0, was = host._shrPage;
    const out = drawFriends(host, o);
    if (shrNow && host === shrNow.host) {
      const b = host.querySelector(':scope > .cs-body');
      host._shrPage = frHelp ? '?' : shareStep;
      if (b && b !== b0 && at > 0 && was === host._shrPage) b.scrollTop = at;
    }
    return out;
  };
  function drawFriends(host, o) {
    if (shrNow && host !== shrNow.host) shrClose();
    if (fhost !== host) { fhost = host; fhostShowedCode = false; veilInvite(); frHelp = false; }
    watchFriendsHost();
    if (!(o && o.keepStep)) shareStep = 'main';
    U.friendsBar();
    if (frHelp) return drawFriendsHelp(host);
    if (!U.labsOn()) return drawLabsOff(host);
    const s = C.session;
    if (s && !s.isOwner) return drawGuestPanel(s, host);
    if (s && shrNow && host === shrNow.host && shareStep === 'main') return hl2Live(drawShare(host), s);
    if (s) return drawShare(host);
    const lc = cardOf(currentPid());
    if (lc && lc.collab) return drawLinkedPanel(lc, host);
    if (shrNow && host === shrNow.host) return drawFriendsHL2(host);
    return drawFriendsIdle(host);
  }
  let frHelp = false;
  let keepNote = false;
  function helpButton(host) {
    const q = btn('cs-help', '?', function () { frHelp = true; if (fhost === host && host.isConnected) U.renderFriends(host, { keepStep: true }); });
    q.setAttribute('aria-label', 'How Work with friends works');
    return q;
  }
  function drawFriendsHelp(host) {
    const state = !U.labsOn() ? 'off' : (C.session && !C.session.isOwner) ? 'guest' : C.session ? 'live' : 'idle';
    const kept = host.querySelector('.cs-helpbody');
    if (kept && kept._state === state) return host;
    const c = mountHost(host);
    const head = el('div', 'cs-head');
    const bk = el('div', 'cs-backrow');
    const back = btn('cs-backbtn', '‹', function () { frHelp = false; if (fhost === host && host.isConnected) U.renderFriends(host, { keepStep: true }); });
    back.setAttribute('aria-label', 'Back');
    bk.appendChild(back);
    bk.appendChild(el('h2', 'fm-ask-title', 'How Work with friends works'));
    head.appendChild(bk);
    c.appendChild(head);
    const body = el('div', 'cs-body cs-helpbody');
    body._state = state;
    const art = el('div', 'cs-lesson');
    if (state !== 'guest') art.appendChild(howItWorks(state));
    body.appendChild(art);
    body.appendChild(privacyBlock());
    c.appendChild(body);
    if (FM.tutorials && FM.tutorials.load && FM.tutorials.render) {
      FM.tutorials.load('17-work-with-friends.md').then(function (src) {
        if (!frHelp || fhost !== host || !art.isConnected) return;
        const box = el('div', 'cs-lesson-full');
        FM.tutorials.render(src, box);
        if (!box.querySelector('.tut-steps li')) return;
        if (state === 'idle') art.textContent = '';
        art.appendChild(box);
      }, function () {});
    }
    try { back.focus({ preventScroll: true }); } catch (e) {}
    return c;
  }
  function drawFriendsIdle(host) {
    const c = mountHost(host);
    const head = el('div', 'cs-head cs-head-q');
    head.appendChild(el('h2', 'fm-ask-title', 'Share “' + projectName() + '” live'));
    head.appendChild(el('div', 'cs-state cs-said', stateLine(null)));
    drawNote(head);
    head.appendChild(helpButton(host));
    c.appendChild(head);
    const body = el('div', 'cs-body');
    c.appendChild(body);
    const start = btn('cs-start accent', 'Start sharing', function () {
      start.disabled = true;
      armShare().then(function (ok) {
        if (!ok && !U.getProfile()) shareNote = 'Add a name to start sharing.';
        if (fhost === host && host.isConnected) U.renderFriends(host); else start.disabled = false;
      }, function () { start.disabled = false; });
    });
    body.appendChild(start);
    body.appendChild(joinLinkRow());
    if (hasComments()) body.appendChild(commentsRow());
    c.appendChild(offRow(host));
    const foot = el('div', 'cs-foot');
    foot.appendChild(btn('cs-done', 'Done', function () { closeAny(); }));
    c.appendChild(foot);
    return c;
  }
  function drawLabsOff(host) {
    const c = mountHost(host);
    const head = el('div', 'cs-head cs-head-q');
    head.appendChild(el('h2', 'fm-ask-title', 'Work with friends'));
    head.appendChild(el('div', 'cs-state', 'Off'));
    if (offNote) head.appendChild(el('div', 'cs-note', offNote));
    head.appendChild(helpButton(host));
    c.appendChild(head);
    const body = el('div', 'cs-body');
    c.appendChild(body);
    body.appendChild(joinLinkRow());
    body.appendChild(privacyBlock());
    c.appendChild(offRow(host));
    const foot = el('div', 'cs-foot');
    foot.appendChild(btn('cs-done', 'Done', function () { closeAny(); }));
    c.appendChild(foot);
    return c;
  }
  let offNote = null;
  function howItWorks(state) {
    const ol = el('ol', 'cs-how');
    const steps = ['Send your friend the link', 'Start editing together'];
    if (state !== 'live') steps.unshift(state === 'off' ? 'Go back (‹) and turn on Work with friends at the foot of the block, then tap Start sharing' : 'Tap Start sharing');
    steps.map(function (t, i) { return [String(i + 1), t]; }).forEach(function (x) {
      const li = el('li');
      li.appendChild(el('b', null, x[0]));
      li.appendChild(document.createTextNode(x[1]));
      ol.appendChild(li);
    });
    return ol;
  }
  function joinLinkRow() {
    const b = btn('cs-navrow cs-joinlink', 'Got an invite? Join with what your friend sent', function () { closeAny(); U.joinDoor(); });
    return b;
  }
  function offRow(host, state) {
    const on = U.labsOn();
    const row = switchRow('Work with friends', state || '', on, function (v) {
      if (!FM.settings || !FM.settings.set) return;
      if (v) { FM.settings.set('collabLabs', true); return; }
      Promise.resolve(U.confirmLabsOff ? U.confirmLabsOff() : { ok: true, said: null }).then(function (r) {
        if (!r || !r.ok || !U.labsOn()) return;
        const inBlock = !!host && fhost === host && host.isConnected;
        if (inBlock) offNote = r.said || null;
        FM.settings.set('collabLabs', false);
        if (!inBlock && r.said && FM.toast) FM.toast(r.said, 3200);
      });
    });
    row.classList.add('cs-offrow');
    return row;
  }
  U.friendsClosed = function () {
    if (shrNow) { shrClose(); return; }
    abandonSas();
    if (fhostObs) { try { fhostObs.disconnect(); } catch (e) {} fhostObs = null; }
    if (fhostShowedCode) { fhostShowedCode = false; touchCode(); }
    const b = fhost || document.getElementById('cv-fr-body');
    if (b) b.textContent = '';
    fhost = null;
    veilInvite();
    pendingLinkRole = null;
    offNote = null;
    frHelp = false;
    keepNote = false;
    U.friendsBar();
  };
  let friendsSig = '';
  function friendsHelpKey() {
    const exp = document.getElementById('cv-fr-exp'), was = document.getElementById('cv-fr-q'), on = !!(FM._fullLook && FM._fullLook());
    if (!exp || on === !!was) return;
    if (was) { was.remove(); return; }
    const q = btn('cv-fr-q', '?', function (e) { e.stopPropagation(); frHelp = true; if (fhost && fhost.isConnected) U.renderFriends(fhost, { keepStep: true }); });
    q.id = 'cv-fr-q';
    q.setAttribute('aria-label', 'How Work with friends works');
    exp.parentNode.insertBefore(q, exp);
  }
  U.friendsBar = function () {
    const sub = document.getElementById('cv-fr-sub'), faces = document.getElementById('cv-fr-faces');
    if (!sub || !faces) return;
    friendsHelpKey();
    const s = C.session;
    let live = false, text, tail = '';
    if (!U.labsOn()) text = 'Share live with friends';
    else if (s && s.isOwner) {
      live = true;
      const n = s.peerIds ? s.peerIds().length : 0;
      text = n ? n + (n === 1 ? ' person here' : ' people here') : 'waiting for someone';
    } else if (s) {
      live = !s.ended && s.online !== false;
      text = s.ended ? (C.watchOnly && C.watchOnly(s.gpid) ? 'Ended: watch only, not kept' : 'Ended: your copy stays here') : s.online === false ? 'Offline, reconnecting' : 'shared with you';
    } else {
      const lc = cardOf(currentPid());
      if (lc && lc.collab) text = 'Shared by ' + hostNameFor(lc.id) + ' · not connected';
      else { text = 'Not sharing'; tail = ' · invite people'; }
    }
    const people = (s && U.labsOn() && C.presence && C.presence.people) ? C.presence.people() : [];
    const sig = JSON.stringify([live, text, tail, people.map(function (p) { return [p.name, p.color, p.st]; })]);
    if (sig === friendsSig && sub.firstChild) return;
    friendsSig = sig;
    sub.textContent = '';
    if (live) { sub.appendChild(el('span', 'cv-fr-live', '● Live')); sub.appendChild(document.createTextNode(' · ' + text)); }
    else { sub.textContent = text; if (tail) sub.appendChild(el('span', 'cv-fr-tail', tail)); }
    faces.textContent = '';
    const ini = (C.presence && C.presence.initials) ? C.presence.initials : function (n) { return (cleanName(n).charAt(0) || '?').toUpperCase(); };
    people.slice(0, 3).forEach(function (p) {
      const f = el('span', 'cv-fr-face' + (p.st && p.st !== 'here' ? ' away' : ''), ini(p.name));
      f.style.setProperty('--peer', cleanColor(p.color) || '#888888');
      faces.appendChild(f);
    });
    if (people.length > 3) faces.appendChild(el('span', 'cv-fr-more', '+' + (people.length - 3)));
  };
  U.openPeople = function (from) {
    const homeUp = !!(FM.home && FM.home.isOpen && FM.home.isOpen());
    if (homeUp || !FM.openCanvasDialog) return Promise.resolve(null);
    const d = friendsDlg();
    if (d && !d.classList.contains('hidden')) { if (FM.closeCanvasDialog) FM.closeCanvasDialog(); return Promise.resolve(null); }
    FM.openCanvasDialog({ block: 'friends', from: (from && from.nodeType === 1) ? from : null });
    return Promise.resolve(null);
  };
  const SHR_NS = 'http://www.w3.org/2000/svg';
  const SHR_IC = {
    link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    qr: [['rect', { x: 4, y: 4, width: 6, height: 6, rx: 1 }], ['rect', { x: 14, y: 4, width: 6, height: 6, rx: 1 }], ['rect', { x: 4, y: 14, width: 6, height: 6, rx: 1 }], 'M14 14h2.5v2.5M20 14v6h-3M14 18.5V20'],
    code: [['rect', { x: 3, y: 7, width: 18, height: 10, rx: 2 }], 'M7 12h.01M10.5 12h.01M14 12h.01M17.5 12h.01'],
    person: [['circle', { cx: 12, cy: 8.5, r: 3.6 }], 'M5 20a7 7 0 0 1 14 0'],
    paste: [['rect', { x: 5.5, y: 5, width: 13, height: 16, rx: 2 }], 'M9 5V3.5h6V5', 'M9 11h6M9 15h4'],
    talk: ['M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z'],
    down: ['M7 10l5 5 5-5'],
    next: ['M9 5l7 7-7 7'],
  };
  function shrSvg(parts, cls) {
    const s = document.createElementNS(SHR_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.6');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('class', 'shr-ic' + (cls ? ' ' + cls : ''));
    parts.forEach(function (p) {
      const n = document.createElementNS(SHR_NS, typeof p === 'string' ? 'path' : p[0]);
      if (typeof p === 'string') n.setAttribute('d', p);
      else Object.keys(p[1]).forEach(function (k) { n.setAttribute(k, String(p[1][k])); });
      s.appendChild(n);
    });
    return s;
  }
  function shrPtr(cls) {
    const s = document.createElementNS(SHR_NS, 'svg');
    s.setAttribute('viewBox', '0 0 12 9'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.setAttribute('class', cls);
    [['shr-pf', 'M0 9V7.5L4.6 2.1Q6 .4 7.4 2.1L12 7.5V9z'], ['shr-ps', 'M0 7.5 4.6 2.1Q6 .4 7.4 2.1L12 7.5']].forEach(function (a) {
      const p = document.createElementNS(SHR_NS, 'path'); p.setAttribute('class', a[0]); p.setAttribute('d', a[1]); s.appendChild(p);
    });
    return s;
  }
  function shrOn() { return !!(FM._fullLook && FM._fullLook()); }
  function shrPhone() { return !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches); }
  function shrShown(b) { if (!b || !b.isConnected) return null; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? b : null; }
  U.shareHome = function () {
    if (!shrOn()) return U.openPeople();
    if (FM.home && FM.home.isOpen && FM.home.isOpen()) return Promise.resolve(null);
    if (shrNow) { shrClose(); return Promise.resolve(null); }
    document.querySelectorAll('body > .shr-scrim').forEach(function (k) { k.parentNode.removeChild(k); });
    const dlg = friendsDlg();
    if (dlg && !dlg.classList.contains('hidden') && FM.closeCanvasDialog) FM.closeCanvasDialog();
    const phone = shrPhone();
    const root = el('div', 'shr-scrim shr-arrive');
    const box = el('div', 'shr-hl2 shr-arrive');
    box.id = 'shr-hl2';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Share live');
    const host = el('div', 'shr-host');
    box.appendChild(host);
    shrFrame(box, phone);
    root.appendChild(box);
    if (FM.sheetPull) FM.sheetPull(box, { can: function () { return box.classList.contains('shr-sheet'); }, close: shrClose });
    document.body.appendChild(root);
    const n = shrNow = { root: root, box: box, host: host, phone: phone, src: null, off: [] };
    const again = function (e) { if (shrNow !== n) return; e.preventDefault(); e.stopImmediatePropagation(); shrClose(); };
    const hold = function () {
      n.src = n.phone ? null : shrShown(document.getElementById('btn-settings'));
      if (n.src) { n.src.classList.add('pop-src'); n.src.addEventListener('click', again, true); }
    };
    const letGo = function () { if (n.src) { n.src.classList.remove('pop-src'); n.src.removeEventListener('click', again, true); n.src = null; } };
    hold(); n.off.push(letGo);
    let down = false;
    root.addEventListener('pointerdown', function (e) { down = e.target === root; });
    root.addEventListener('click', function (e) { if (e.target === root && down) shrClose(); down = false; });
    const esc = function (e) {
      if (e.key !== 'Escape' || shrNow !== n || card || document.querySelector('#fm-ask:not(.hidden), #ctx-menu:not(.hidden)')) return;
      e.preventDefault(); e.stopPropagation(); shrClose();
    };
    window.addEventListener('keydown', esc, true);
    n.off.push(function () { window.removeEventListener('keydown', esc, true); });
    const lookGone = function () { if (shrNow === n && !shrOn()) shrClose(); };
    window.addEventListener('fm-look', lookGone);
    n.off.push(function () { window.removeEventListener('fm-look', lookGone); });
    window.addEventListener('resize', shrHang);
    const ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(function () { shrHang(); }) : null;
    if (ro) ro.observe(box);
    n.off.push(function () { window.removeEventListener('resize', shrHang); if (ro) ro.disconnect(); });
    n.off.push(shrTurn(function () {
      if (shrNow !== n || n.phone === shrPhone()) return;
      letGo(); n.phone = !n.phone;
      box.classList.remove('shr-up', 'shr-mid');
      ['--shr-x', '--shr-y', '--shr-ox', 'max-height'].forEach(function (p) { box.style.removeProperty(p); });
      shrFrame(box, n.phone); hold(); shrHang();
    }));
    U.renderFriends(host);
    shrHang();
    if (FM.modalFocus) { try { FM.modalFocus(root, n.src || document.activeElement); } catch (e) {} }
    return Promise.resolve(box);
  };
  function shrFrame(box, phone) {
    box.classList.toggle('shr-sheet', phone); box.classList.toggle('shr-pnl', !phone);
    box.querySelectorAll(':scope > .shr-grab, :scope > .shr-ptr').forEach(function (k) { k.parentNode.removeChild(k); });
    const top = phone ? el('span', 'shr-grab') : shrPtr('shr-ptr');
    top.setAttribute('aria-hidden', 'true');
    box.insertBefore(top, box.firstChild);
  }
  function shrTurn(fn) {
    const mq = window.matchMedia && window.matchMedia('(max-width: 700px)');
    if (!mq || !mq.addEventListener) return function () {};
    mq.addEventListener('change', fn);
    return function () { mq.removeEventListener('change', fn); };
  }
  U._shareSheet = function () { return shrNow ? shrNow.box : null; };
  const SHR_LOW = 320;
  function shrHang() {
    const n = shrNow;
    if (!n) return;
    if (n.phone) { n.box.classList.toggle('shr-low', window.innerHeight - 48 < SHR_LOW); return; }
    const box = n.box, r = shrShown(n.src) ? n.src.getBoundingClientRect() : null;
    box.style.maxHeight = '';
    const w = box.offsetWidth, h = box.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    box.classList.remove('shr-up', 'shr-mid');
    let x, y, room;
    if (!r) {
      room = vh - 24;
      x = Math.max(12, Math.round((vw - w) / 2));
      y = Math.max(12, Math.round((vh - Math.min(h, room)) / 2));
      box.classList.add('shr-mid');
    } else {
      const cx = r.left + r.width / 2, below = vh - r.bottom - 21, above = r.top - 21;
      const up = h > below && above > below;
      room = up ? above : below;
      x = Math.round(Math.min(Math.max(12, cx + 126 - w), vw - w - 12));
      y = Math.round(up ? r.top - 9 - Math.min(h, Math.max(160, room)) : r.bottom + 9);
      if (up) box.classList.add('shr-up');
      box.style.setProperty('--shr-ox', Math.round(Math.min(Math.max(20, cx - x), w - 20)) + 'px');
    }
    box.style.setProperty('--shr-x', x + 'px');
    box.style.setProperty('--shr-y', y + 'px');
    box.style.maxHeight = Math.max(160, room) + 'px';
    box.classList.toggle('shr-low', Math.max(160, room) < SHR_LOW);
  }
  function shrClose() {
    const n = shrNow;
    if (!n) return;
    shrNow = null;
    n.off.forEach(function (f) { try { f(); } catch (e) {} });
    if (n.src) n.src.classList.remove('pop-src');
    if (FM.modalFocus) { try { FM.modalFocus(n.root, null); } catch (e) {} }
    const ghost = n.host.cloneNode(true);
    ghost.querySelectorAll('[id]').forEach(function (k) { k.removeAttribute('id'); });
    if (n.host.parentNode) n.host.parentNode.replaceChild(ghost, n.host);
    U.friendsClosed();
    n.box.inert = true;
    n.root.classList.remove('shr-arrive'); n.box.classList.remove('shr-arrive');
    const gone = function () { if (n.root.parentNode) n.root.parentNode.removeChild(n.root); };
    if (!n.phone || !shrOn()) { gone(); return; }
    n.root.classList.add('shr-leave'); n.box.classList.add('shr-leave');
    n.box.addEventListener('animationend', function (e) { if (e.target === n.box) gone(); });
    setTimeout(gone, 400);
  }
  function shrChev(b) {
    if (!b || !b.firstChild || b.firstChild.nodeType !== 3 || !/▾\s*$/.test(b.firstChild.nodeValue)) return;
    b.firstChild.nodeValue = b.firstChild.nodeValue.replace(/\s*▾\s*$/, '');
    const v = shrSvg(SHR_IC.down, 'shr-chev');
    v.setAttribute('width', '14'); v.setAttribute('height', '14');
    b.appendChild(v);
  }
  function roleChev(b) { if (FM._fullLook && FM._fullLook()) shrChev(b); return b; }
  function shrPick(row) { shrChev(row && row.querySelector('.cs-joinas')); }
  function shrDoor(row, parts) {
    if (row.firstChild && row.firstChild.nodeType === 3) { const words = row.firstChild, t = el('span', 'shr-navt'); row.replaceChild(t, words); t.appendChild(words); }
    row.insertBefore(shrSvg(parts, 'shr-lead'), row.firstChild);
    row.appendChild(shrSvg(SHR_IC.next, 'shr-chev'));
    return row;
  }
  function shrStep(num, label, content, cur) {
    const li = el('li', cur ? 'shr-cur' : 'shr-later');
    li.appendChild(el('span', 'shr-n', num));
    li.appendChild(el('span', 'shr-l', label));
    const cc = el('div', 'shr-c');
    cc.appendChild(content);
    li.appendChild(cc);
    return li;
  }
  function drawFriendsHL2(host) {
    const c = mountHost(host);
    const head = el('div', 'cs-head cs-head-q shr-head');
    head.appendChild(el('h2', 'fm-ask-title', 'Share “' + projectName() + '” live'));
    head.appendChild(el('div', 'cs-state shr-state', stateLine(null)));
    drawNote(head);
    head.appendChild(helpButton(host));
    c.appendChild(head);
    const body = el('div', 'cs-body shr-body');
    c.appendChild(body);
    const cols = el('div', 'shr-cols');
    body.appendChild(cols);
    const steps = el('ol', 'shr-steps');
    cols.appendChild(steps);
    const start = btn('cs-start accent shr-start', 'Start sharing', function () {
      start.disabled = true;
      armShare().then(function (ok) {
        if (!ok && !U.getProfile()) shareNote = 'Add a name to start sharing.';
        if (fhost === host && host.isConnected) U.renderFriends(host); else start.disabled = false;
      }, function () { start.disabled = false; });
    });
    steps.appendChild(shrStep('1', 'Tap Start sharing', start, true));
    const slots = el('div', 'shr-slots');
    slots.setAttribute('aria-hidden', 'true');
    [['Link', SHR_IC.link], ['QR', SHR_IC.qr], ['Short code', SHR_IC.code]].forEach(function (x) {
      const sl = el('span', 'shr-slot');
      sl.appendChild(shrSvg(x[1]));
      sl.appendChild(document.createTextNode(x[0]));
      slots.appendChild(sl);
    });
    steps.appendChild(shrStep('2', 'Send your friend the link', slots));
    const me = U.getProfile();
    const you = el('div', 'shr-you');
    const dot = el('span', 'shr-dot');
    dot.setAttribute('aria-hidden', 'true');
    dot.style.background = (me && cleanColor(me.color)) || suggestColor();
    you.appendChild(dot);
    const yt = el('span', 'shr-ytx');
    yt.appendChild(el('span', 'shr-yname', 'You'));
    yt.appendChild(el('span', 'shr-ysub', me ? me.name : 'Not set up'));
    you.appendChild(yt);
    you.appendChild(btn('shr-setup', me ? 'Change…' : 'Set up…', function () {
      U.profile({ force: true }).then(function () { if (fhost === host && host.isConnected) U.renderFriends(host, { keepStep: true }); });
    }));
    steps.appendChild(shrStep('3', 'Start editing together', you));
    const side = el('div', 'shr-side');
    cols.appendChild(side);
    const jr = joinAsRow({ pending: true });
    shrPick(jr);
    side.appendChild(jr);
    side.appendChild(shrDoor(joinLinkRow(), SHR_IC.link));
    if (hasComments()) side.appendChild(shrDoor(commentsRow(), SHR_IC.talk));
    const off = offRow(host, U.labsOn() ? 'On' : 'Off');
    c.appendChild(off);
    const foot = el('div', 'cs-foot shr-foot');
    foot.appendChild(btn('cs-done', 'Done', function () { closeAny(); }));
    c.appendChild(foot);
    return c;
  }
  function hl2Live(c, s) {
    const body = c && c.querySelector(':scope > .cs-body');
    const people = body && body.querySelector(':scope > .cs-people'), invite = body && body.querySelector(':scope > .cs-invite');
    if (!people || !invite) return c;
    const n = s && s.peerIds ? s.peerIds().length : 0;
    body.classList.add('shr-body');
    const cols = el('div', 'shr-cols'), steps = el('ol', 'shr-steps'), side = el('div', 'shr-side');
    const one = el('li', 'shr-done'), tick = el('span', 'shr-n');
    tick.appendChild(shrSvg(['M7.5 12.4l3 3 6-6.6'], 'shr-tick'));
    one.appendChild(tick);
    one.appendChild(el('span', 'shr-l', 'Tap Start sharing'));
    steps.appendChild(one);
    const said = invite.querySelector(':scope > .cs-rowlabel'), codesOnly = invite.classList.contains('cs-invite-off');
    if (said && !codesOnly) said.parentNode.removeChild(said);
    const two = shrStep('2', codesOnly ? 'Swap codes with your friend' : 'Send your friend the link', invite, !n);
    const door = body.querySelector(':scope > .cs-add');
    if (door) two.querySelector(':scope > .shr-c').appendChild(door);
    steps.appendChild(two);
    people.querySelectorAll('.cs-role').forEach(shrChev);
    steps.appendChild(shrStep('3', 'Start editing together', people, !!n));
    ['.cs-row:not(.cs-joinrow)', '.cs-joinrow', '.cs-comments'].forEach(function (q) { const k = body.querySelector(':scope > ' + q); if (k) side.appendChild(k); });
    const talk = side.querySelector(':scope > .cs-comments');
    if (talk) shrDoor(talk, SHR_IC.talk);
    shrPick(side);
    cols.appendChild(steps);
    cols.appendChild(side);
    body.insertBefore(cols, body.firstChild);
    const says = c.querySelector(':scope > .cs-offrow .cs-stext');
    if (says && !says.querySelector('.cs-shint')) says.appendChild(el('div', 'cs-shint', 'On'));
    return c;
  }

  function drawShare(host) {
    const s = C.session;
    useRoom((s && s.pid) || currentPid(), true);
    if (shareStep === 'main') showCode();
    if (shareStep !== 'code') startHostRelay();
    let c;
    if (host) {
      c = mountHost(host);
      if (shareStep === 'main') fhostShowedCode = true;
    } else {
      c = openCard('collab-share', { label: 'Share this project live', anchor: null });
      if (shareStep === 'main') c._onclose = function () { touchCode(); };
    }
    const head = el('div', 'cs-head');
    const drill = shareStep === 'settings' || shareStep === 'versions';
    if (drill) {
      const bk = el('div', 'cs-backrow');
      const back = btn('cs-backbtn', '\u2039', function () { shareStep = shareStep === 'versions' ? 'settings' : 'main'; redrawShare(); });
      back.setAttribute('aria-label', 'Back');
      bk.appendChild(back);
      bk.appendChild(el('h2', 'fm-ask-title', shareStep === 'versions' ? 'Earlier versions' : 'Sharing settings'));
      head.appendChild(bk);
      if (host && shareStep === 'settings') { head.classList.add('cs-head-q'); head.appendChild(helpButton(host)); }
    } else {
      head.appendChild(el('h2', 'fm-ask-title', 'Share “' + projectName() + '” live'));
      head.appendChild(el('div', 'cs-state cs-said', stateLine(s)));
      if (keepNote && shareStep === 'main') head.appendChild(el('div', 'cs-keepnote', 'Keep FreeMotion open while you share'));
      if (host && shareStep === 'main') { head.classList.add('cs-head-q'); head.appendChild(helpButton(host)); }
    }
    drawNote(head);
    c.appendChild(head);

    const body = el('div', 'cs-body');
    c.appendChild(body);
    if (shareStep === 'code') drawCodeStep(body);
    else if (shareStep === 'settings') drawSettingsStep(body);
    else if (shareStep === 'versions') drawVersionsStep(body);
    else {
      body.appendChild(memberRows(s));
      const relayOn = !C.signal.codesOnly();
      body.appendChild(inviteBlock());
      if (relayOn) body.appendChild(askRow());
      body.appendChild(joinAsRow());
      const addBtn = btn('cs-add', relayOn ? 'Link not working? Swap codes instead' : 'Swap codes with someone', function () { shareStep = 'code'; redrawShare(); });
      body.appendChild(addBtn);
      paintRelayDoors(body);
      if (C.comments && C.comments.installed && C.comments.installed()) body.appendChild(commentsRow());
    }
    if (shareStep !== 'code') c.appendChild(offRow(host));
    const foot = el('div', 'cs-foot');
    if (shareStep !== 'code') {
      const gear = btn('cs-gear' + (drill ? ' on' : ''), '', function () { shareStep = drill ? 'main' : 'settings'; redrawShare(); });
      gear.appendChild(gearSvg());
      gear.setAttribute('aria-label', drill ? 'Back to sharing' : 'Sharing settings');
      gear.setAttribute('aria-pressed', drill ? 'true' : 'false');
      foot.appendChild(gear);
    }
    foot.appendChild(btn('cs-stop', 'Stop sharing', function () {
      FM.ask(stopAsk()).then(function (yes) {
        if (!yes) return;
        stopSharingNow(currentPid());
        if (host) { if (fhost === host && host.isConnected) U.renderFriends(host); }
        else closeCard();
        if (FM.toast) FM.toast('Sharing stopped', 2200);
      });
    }));
    foot.appendChild(btn('cs-done' + (sasPending ? '' : ' accent'), 'Done', function () { if (host) closeAny(); else closeCard(); }));
    c.appendChild(foot);
    return c;
  }
  function stopAsk() {
    return { title: 'Stop sharing?', danger: true, ok: 'Stop sharing',
      message: C.signal.codesOnly() ? 'Everyone keeps their own copy. Any swap code you sent stops working.'
        : 'Everyone keeps their own copy. Your link, short code and any swap code you sent stop working.' };
  }
  function stopSharingNow(pid, o) {
    if (!pid) return false;
    const s = C.session;
    const live = !!(s && s.isOwner && (s.pid || currentPid()) === pid);
    if (live) {
      const saved = (o && o.deleting) ? null : checkpoint(pid, 'stop');
      if (saved) {
        C.end({ holdReload: true });
        const runUpdate = function () { C.runPendingReload(); };
        saved.then(runUpdate, runUpdate);
      } else C.end();
    }
    if (live || !s || (offerLink && offerLink._pid === pid)) dropOffer();
    dropRoom(pid);
    if (hostRoomPid === pid) { hostRoom = null; hostRoomPid = null; }
    U.syncBanner();
    return true;
  }
  function nameOfMid(s, mid) {
    const m = s && s.host && s.host.members ? s.host.members[mid] : null;
    const pz = presenceOf(mid);
    return cleanName((pz && pz.name) || (m && m.name)) || 'Someone';
  }
  U.peopleIn = function (pid) {
    const s = C.session;
    if (!pid || !s || !s.isOwner || !C.active || s.pid !== pid) return [];
    return (s.peerIds ? s.peerIds() : []).map(function (mid) { return nameOfMid(s, mid); });
  };
  U.endForDelete = function (pid) { return U.isSharing(pid) ? stopSharingNow(pid, { deleting: true }) : false; };
  U.isSharing = function (pid) {
    const s = C.session;
    return !!pid && U.labsOn() && ((!!s && s.isOwner && C.active && s.pid === pid) || hasRoom(pid));
  };
  function sharedElsewhere(pid) {
    const s = C.session;
    if (s && s.isOwner && C.active && s.pid === pid) return Promise.resolve(false);
    if (locks[hostLock(pid)]) return Promise.resolve(false);
    const L = navigator.locks;
    if (!L || typeof L.query !== 'function') return Promise.resolve(false);
    return (releasing[hostLock(pid)] || Promise.resolve()).then(function () { return L.query(); }).then(function (q) {
      return ((q && q.held) || []).some(function (h) { return h && h.name === hostLock(pid); });
    }, function () { return false; });
  }
  function toldElsewhere() {
    FM.ask({ title: OTHER_TAB, single: true, ok: 'OK', message: 'This project is being shared from another FreeMotion tab or window. Stop it there.' });
    return false;
  }
  U.stopSharing = function (pid) {
    if (!U.isSharing(pid)) return Promise.resolve(false);
    return sharedElsewhere(pid).then(function (away) {
      if (away) return toldElsewhere();
      return FM.ask(stopAsk()).then(function (yes) {
        if (!yes || !U.isSharing(pid)) return false;
        return sharedElsewhere(pid).then(function (away2) {
          if (away2) return toldElsewhere();
          stopSharingNow(pid);
          if (fhostLive()) U.renderFriends(fhost);
          if (FM.toast) FM.toast('Sharing stopped', 2200);
          return true;
        });
      });
    });
  };

  function gearSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('class', 'cs-gearico'); svg.setAttribute('aria-hidden', 'true');
    const c1 = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c1.setAttribute('cx', '12'); c1.setAttribute('cy', '12'); c1.setAttribute('r', '3');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z');
    svg.appendChild(c1); svg.appendChild(p1);
    return svg;
  }
  function joinAsRow(o) {
    const pending = !!(o && o.pending);
    const row = el('div', 'cs-row cs-joinrow');
    row.appendChild(el('div', 'cs-rowlabel', 'New people join as'));
    const cur = pending ? (pendingLinkRole || 'editor') : ((hostRoom && hostRoom.settings && hostRoom.settings.linkRole) || 'editor');
    const b = btn('cs-role cs-joinas', labelFor(cur) + ' \u25be', function (e) {
      const r = b.getBoundingClientRect();
      FM.contextMenu.show(r.left, r.bottom + 4, ROLES.map(function (p) {
        return { label: roleItem(p) + (p[0] === cur ? '  \u2713' : ''), action: function () {
          if (pending) { pendingLinkRole = p[0]; redrawShare(); return; }
          if (!hostRoom) return;
          hostRoom.settings.linkRole = p[0];
          saveRoom(hostRoomPid || currentPid(), hostRoom);
          pushSettings();
          redrawShare();
        } };
      }), { from: r, opener: b });
      e.stopPropagation();
    });
    roleChev(b);
    b.setAttribute('aria-label', 'New people join as ' + labelFor(cur));
    row.appendChild(b);
    row.appendChild(el('div', 'cs-rowhint', 'Viewers see your notes and reminders too'));
    return row;
  }
  function switchRow(label, hint, on, flip) {
    const row = el('div', 'cs-srow');
    const t = el('div', 'cs-stext');
    t.appendChild(el('div', 'cs-slabel', label));
    if (hint) t.appendChild(el('div', 'cs-shint', hint));
    row.appendChild(t);
    const sw = el('button', 'set-switch cs-switch' + (on ? ' on' : ''));
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
    sw.setAttribute('aria-label', label);
    sw.appendChild(el('span', 'set-knob'));
    sw.addEventListener('click', function () { flip(!on); });
    row.appendChild(sw);
    return row;
  }
  function sgroup(title) {
    const g = el('div', 'cs-sgroup');
    if (title) g.appendChild(el('div', 'cs-sgtitle', title));
    return g;
  }
  function drawSettingsStep(body) {
    const st = hostRoom.settings;
    const you = sgroup('You');
    const me = U.getProfile() || { name: 'You', color: PALETTE[0] };
    const yr = el('div', 'cs-srow');
    const dot = el('span', 'cs-dot'); dot.style.background = cleanColor(me.color) || PALETTE[0];
    yr.appendChild(dot);
    const yt = el('div', 'cs-stext');
    yt.appendChild(el('div', 'cs-slabel', cleanName(me.name) || 'You'));
    yr.appendChild(yt);
    yr.appendChild(btn('cs-role cs-profile', 'Change…', function () {
      U.profile({ force: true }).then(function (p) {
        const ss = C.session;
        if (p && ss && ss.isOwner && ss.host && ss.host.ownerSelf) { ss.host.ownerSelf.name = p.name; ss.host.ownerSelf.color = p.color; pushSettings(); }
        if (C.session && C.session.isOwner) { shareStep = 'settings'; if (fhostLive()) U.renderFriends(fhost, { keepStep: true }); else U.share({ keepStep: true }); }
      });
    }));
    you.appendChild(yr);
    body.appendChild(you);
    const ppl = sgroup('People in this project');
    const inv = switchRow('Editors can invite others', '',
      !!st.editorsInvite, function (v) { st.editorsInvite = v; saveRoom(hostRoomPid || currentPid(), hostRoom); pushSettings(); redrawShare(); });
    if (C.signal.codesOnly()) { inv.classList.add('cs-srow-off'); const sw = inv.querySelector('.cs-switch'); sw.disabled = true; sw.title = 'Swap codes only is on'; }
    ppl.appendChild(inv);
    ppl.appendChild(switchRow('Viewers and commenters can export',
      '',
      st.roExport !== false, function (v) { st.roExport = v; saveRoom(hostRoomPid || currentPid(), hostRoom); pushSettings(); redrawShare(); }));
    const cap = isPhoneNow() ? ((C.LIMITS && C.LIMITS.PEOPLE_MAX_PHONE) || 6) : ((C.LIMITS && C.LIMITS.PEOPLE_MAX_PC) || 12);
    const mr = el('div', 'cs-srow');
    const mt = el('div', 'cs-stext');
    mt.appendChild(el('div', 'cs-slabel', 'Most people at once'));
    mr.appendChild(mt);
    const mb = btn('cs-role cs-max', String(maxPeople()) + ' \u25be', function (e) {
      const r = mb.getBoundingClientRect();
      const items = [];
      for (let n = 2; n <= cap; n++) {
        (function (n) {
          items.push({ label: String(n) + (n === maxPeople() ? '  \u2713' : ''), action: function () { st.max = n; saveRoom(hostRoomPid || currentPid(), hostRoom); pushSettings(); redrawShare(); } });
        })(n);
      }
      FM.contextMenu.show(r.left, r.bottom + 4, items, { from: r, opener: mb });
      e.stopPropagation();
    });
    roleChev(mb);
    mb.setAttribute('aria-label', 'Most people at once: ' + maxPeople());
    mr.appendChild(mb);
    ppl.appendChild(mr);
    body.appendChild(ppl);
    const dev = sgroup('On this device');
    const flipSetting = function (k) { return function (v) { FM.settings.set(k, v); redrawShare(); }; };
    dev.appendChild(switchRow('Show others’ pointers', '', FM.settings.get('collabCursors') !== false, flipSetting('collabCursors')));
    dev.appendChild(switchRow('Show others’ selections', '', FM.settings.get('collabSelections') !== false, flipSetting('collabSelections')));
    dev.appendChild(switchRow('Swap codes only', '', !!FM.settings.get('collabCodesOnly'), function (v) {
      FM.settings.set('collabCodesOnly', v);
      pushSettings();
      shareStep = 'settings';
      redrawShare();
    }));
    body.appendChild(dev);
    const con = sgroup('Connection');
    const line = el('div', 'cs-relay cs-sstatus', C.signal.codesOnly() ? 'Swap codes only' : relayLine());
    if (!C.signal.codesOnly()) { line.id = 'collab-relay-status'; if (relayWarn()) line.classList.add('warn'); }
    con.appendChild(line);
    con.appendChild(btn('cs-slink', C.signal.codesOnly() ? 'Swap codes with someone' : 'Link not working? Swap codes instead', function () { shareStep = 'code'; redrawShare(); }));
    body.appendChild(con);

    const ev = btn('cs-navrow cs-versions-nav', 'Earlier versions…', function () { shareStep = 'versions'; redrawShare(); });
    body.appendChild(ev);
    const ver = document.querySelector('.ver');
    body.appendChild(el('div', 'cs-ver', 'FreeMotion ' + (ver ? ver.textContent.trim() : '')));
  }
  function drawVersionsStep(body, forPid, forName) {
    const pid = forPid || currentPid();
    const pname = forName || projectName();
    const ul = el('ul', 'cs-versions');
    ul.appendChild(el('li', 'cs-vempty', 'Looking…'));
    body.appendChild(ul);
    listCheckpoints(pid).then(function (rows) {
      if (!ul.isConnected) return;
      ul.textContent = '';
      if (!rows.length) { ul.appendChild(el('li', 'cs-vempty', 'No save points yet')); return; }
      rows.forEach(function (r) {
        const li = el('li', 'cs-version');
        li.setAttribute('data-key', r.key);
        const t = el('div', 'cs-stext');
        t.appendChild(el('div', 'cs-slabel', whenLabel(r.ts)));
        t.appendChild(el('div', 'cs-shint', (r.arm ? 'When sharing started · ' : '') + r.layers + (r.layers === 1 ? ' layer' : ' layers') + (r.w && r.h ? ' · ' + r.w + '×' + r.h : '')));
        const said = el('div', 'cs-shint cs-vstatus hidden');
        said.setAttribute('role', 'status');
        t.appendChild(said);
        li.appendChild(t);
        const rb = btn('cs-role cs-restore', 'Restore', function () {
          const nm = pname + ', ' + absLabel(r.ts);
          FM.ask({ title: 'Bring this version back?', ok: 'Make a copy',
            message: 'It becomes a new project on Home called “' + nm + '”, with its clips. “' + pname + '” stays exactly as it is, for you and for everyone in it.' })
            .then(function (yes) {
              if (!yes) return;
              rb.disabled = true; rb.textContent = 'Restoring…';
              said.classList.add('hidden');
              restoreCheckpoint(r.key, nm).then(function (nid) { return nid; }, function () { return null; }).then(function (nid) {
                rb.disabled = false; rb.textContent = 'Restore';
                said.textContent = nid ? 'Saved as “' + nm + '” on Home' : 'Could not bring that version back. The device may be full';
                said.classList.remove('hidden');
                said.classList.toggle('warn', !nid);
                if (nid && FM.home && FM.home.refresh) { try { FM.home.refresh(); } catch (e) {} }
              });
            });
        });
        li.appendChild(rb);
        ul.appendChild(li);
      });
    });
  }
  U.versions = function (pid, name) {
    if (!pid) return null;
    const c = openCard('collab-versions', { label: 'Earlier versions' });
    const head = el('div', 'cs-head');
    head.appendChild(el('h2', 'fm-ask-title', 'Earlier versions of “' + (name || 'this project') + '”'));
    c.appendChild(head);
    const body = el('div', 'cs-body');
    c.appendChild(body);
    drawVersionsStep(body, pid, name || 'this project');
    const foot = el('div', 'cs-foot');
    foot.appendChild(btn('cs-done accent', 'Done', function () { closeCard(); }));
    c.appendChild(foot);
    return c;
  };
  function askRow() {
    const row = el('div', 'cs-row');
    row.appendChild(el('div', 'cs-rowlabel', 'When someone uses the link'));
    const seg = el('div', 'cs-seg');
    [['ask', 'Ask me first'], ['in', 'Let them in']].forEach(function (p) {
      const on = (p[0] === 'ask') === !!(hostRoom && hostRoom.settings.ask);
      const b = btn('cs-segbtn' + (on ? ' on' : ''), p[1], function () {
        if (!hostRoom) return;
        hostRoom.settings.ask = p[0] === 'ask';
        saveRoom(currentPid(), hostRoom);
        pushSettings();
        redrawShare();
      });
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      seg.appendChild(b);
    });
    row.appendChild(seg);
    return row;
  }
  const PRIVACY_PLAIN = 'Your project goes straight from phone to phone, encrypted. A few free online helpers let the phones find each other. They see your internet address, never your project.';
  const PRIVACY_FULL = [
    'Your project, every edit and every clip, goes straight between the devices, encrypted. The helpers below never see your project.',
    'To find each other, the devices use free public services: PeerJS, EMQX and HiveMQ pass the first hello between them, and Google and Cloudflare tell each device its internet address.',
    'Those services see your internet address and when a project is being shared, and so can anyone watching those services.',
    'Anyone with your link or short code can see your internet address just by trying to join, even if you don’t let them in, the way a direct call shows each phone the other’s address.',
    'Swap codes only skips them all: links and short codes stop working, and you swap codes with each person instead.'
  ];
  const CODES_ONLY_HINT = 'No online helpers: links and short codes stop working, and you swap codes with each person instead.';
  U.CODES_ONLY_HINT = CODES_ONLY_HINT;
  let privSeq = 0;
  function privacyBlock(extraCls) {
    const box = el('div', 'cs-privacy' + (extraCls ? ' ' + extraCls : ''));
    box.appendChild(el('div', 'cs-privplain', PRIVACY_PLAIN));
    const more = btn('cs-privmore', 'What gets sent? ›');
    const list = el('ul', 'cs-privfull');
    list.id = 'cs-privfull-' + (++privSeq);
    list.hidden = true;
    PRIVACY_FULL.forEach(function (t) { list.appendChild(el('li', null, t)); });
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', list.id);
    more.addEventListener('click', function (e) {
      e.stopPropagation();
      const open = list.hidden;
      list.hidden = !open;
      more.setAttribute('aria-expanded', open ? 'true' : 'false');
      more.classList.toggle('open', open);
    });
    box.appendChild(more);
    box.appendChild(list);
    return box;
  }
  U.privacyBlock = privacyBlock;
  function isPhoneNow() { return !!(FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone()); }

  function copyPlain(text, said, near, ms) {
    const t = String(text || '');
    if (!t) return;
    function fallback() {
      const box = near && near.closest ? near.closest('.cs-invite') : null;
      if (FM.toast) FM.toast(veiled(box) ? 'Could not copy. Tap the box below to show it, then copy it yourself' : 'Could not copy. It is selected below, copy it yourself', 2800);
      const at = near && near.parentNode;
      if (!at) return;
      let f = at.parentNode ? at.parentNode.querySelector('.cs-copyfield') : null;
      if (!f) {
        f = el('input', 'fm-ask-input cs-copyfield');
        f.type = 'text'; f.readOnly = true;
        f.setAttribute('aria-label', 'Copy this yourself');
        const wrap = el('div', 'cs-copywrap');
        wrap.appendChild(f);
        at.parentNode.insertBefore(wrap, at.nextSibling);
        if (box) onVeilTap(box, f);
      }
      f.value = t;
      paintVeil(box);
      try { f.focus(); f.select(); } catch (e) {}
    }
    try {
      navigator.clipboard.writeText(t).then(function () { if (FM.toast) FM.toast(said || 'Copied', ms || 1800); }, fallback);
    } catch (e) { fallback(); }
  }

  function relayLine() {
    if (C.signal.codesOnly()) return '';
    const r = relay;
    if (!r || !r.rv) return 'Getting your link ready…';
    if (r.status === 'unreachable') return 'Your link can’t get through on this network. Swap codes instead, below.';
    if (r.status === 'reconnecting') return 'Reconnecting… your link and short code work again once it’s back.';
    if (r.status === 'up') {
      const n = C.session && C.session.peerIds ? C.session.peerIds().length : 0;
      return n ? 'Connected · your link and short code are live' : 'Waiting for people · your link and short code are live';
    }
    return 'Getting your link ready…';
  }
  function relayWarn() { return !!relay && (relay.status === 'unreachable' || relay.status === 'reconnecting'); }
  function paintRelayLine() {
    const n = document.getElementById('collab-relay-status');
    if (n) { const t = relayLine(); if (n.textContent !== t) n.textContent = t; n.classList.toggle('warn', relayWarn()); paintRelayDoors(n.closest('.cs-body')); }
  }
  function relayDown() { return !!relay && relay.status === 'unreachable'; }
  function paintRelayDoors(root) {
    if (!root) return;
    const down = relayDown();
    const cl = root.querySelector('.cs-invite .cs-copylink');
    if (cl) cl.classList.toggle('accent', !down);
    const add = root.querySelector(':scope > .cs-add, :scope > .shr-cols .shr-c > .cs-add');
    if (add) add.classList.toggle('accent', down);
  }

  function inviteBlock() {
    const box = el('div', 'cs-invite');
    if (C.signal.codesOnly()) {
      box.classList.add('cs-invite-off');
      box.appendChild(el('div', 'cs-rowlabel', 'Swap codes only is on'));
      return box;
    }
    const link = hostRoom ? C.signal.inviteLink(hostRoom) : null;
    const code = hostRoom ? C.signal.fmtRoomCode(hostRoom.code) : '';
    box.appendChild(el('div', 'cs-rowlabel', 'Send your friend the link'));
    const row = el('div', 'cs-linkrow');
    const cl = btn('cs-copylink accent', 'Copy link', function () {
      if (relayDown()) copyPlain(link, 'Copied, but the link won’t work on this network right now. Swap codes instead, below.', cl, 4200);
      else copyPlain(link, 'Link copied', cl);
    });
    row.appendChild(cl);
    if (navigator.share) {
      row.appendChild(btn('cs-sharelink', 'Share…', function () {
        try { navigator.share({ title: 'Join “' + projectName() + '” in FreeMotion', url: link }).catch(function () {}); } catch (e) {}
      }));
    }
    const qrBtn = btn('cs-qrbtn', 'QR', function () { toggleQr(box, link, qrBtn); });
    qrBtn.setAttribute('aria-pressed', 'false');
    qrBtn.setAttribute('aria-label', 'Show a QR code of the link');
    row.appendChild(qrBtn);
    box.appendChild(row);
    const codeRow = el('div', 'cs-roomrow');
    const cv = el('div', 'cs-roomcode', code);
    cv.id = 'collab-room-code';
    cv.setAttribute('aria-label', 'Short code ' + code.split('').join(' '));
    codeRow.appendChild(cv);
    box._veilKey = veilKeyOf(link, code);
    onVeilTap(box, cv);
    const cc = btn('cs-copycode', 'Copy', function () { copyPlain(code, 'Short code copied', cc); });
    codeRow.appendChild(cc);
    box.appendChild(codeRow);
    const st = el('div', 'cs-relay', relayLine());
    st.id = 'collab-relay-status';
    if (relayWarn()) st.classList.add('warn');
    box.appendChild(st);
    box.appendChild(btn('cs-reset', 'Reset link and short code', resetLink));
    paintVeil(box);
    return box;
  }

  function toggleQr(box, link, qrBtn) {
    const had = box.querySelector('.cs-qr');
    if (had) { had.parentNode.removeChild(had); qrBtn.setAttribute('aria-pressed', 'false'); qrBtn.classList.remove('on'); return; }
    if (!link || !C.qr) return;
    const q = C.qr.encode(link);
    if (!q) return;
    const dpr = Math.max(1, Math.min(3, Math.round(window.devicePixelRatio || 1)));
    const cv = C.qr.toCanvas(q, 4 * dpr, 4);
    cv.className = 'cs-qrimg';
    cv.style.width = cv.style.height = ((q.size + 8) * 4) + 'px';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'QR code of the invite link');
    const wrap = el('div', 'cs-qr');
    const frame = el('div', 'cs-qrframe');
    frame.appendChild(cv);
    wrap.appendChild(frame);
    const row = box.querySelector('.cs-linkrow');
    box.insertBefore(wrap, row ? row.nextSibling : null);
    onVeilTap(box, frame);
    paintVeil(box);
    qrBtn.setAttribute('aria-pressed', 'true');
    qrBtn.classList.add('on');
  }
  let inviteShown = null;
  function veilInvite() { inviteShown = null; }
  function veilKeyOf(link, code) { return String(link || '') + '|' + String(code || ''); }
  function veiled(box) { return !!box && typeof box._veilKey === 'string' && inviteShown !== box._veilKey; }
  function veilButton(n, on, label) {
    if (!n) return;
    if (on) {
      n.setAttribute('role', 'button');
      n.tabIndex = 0;
      n.setAttribute('aria-label', label);
    } else {
      n.removeAttribute('role');
      if (document.activeElement === n) n.tabIndex = -1; else n.removeAttribute('tabindex');
    }
  }
  function paintVeil(box) {
    if (!box) return;
    const on = veiled(box);
    const cv = box.querySelector('.cs-roomcode');
    if (cv) {
      cv.classList.toggle('cs-veiled', on);
      veilButton(cv, on, 'Short code hidden, tap to show');
      if (!on) cv.setAttribute('aria-label', 'Short code ' + cv.textContent.split('').join(' '));
    }
    const qr = box.querySelector('.cs-qr');
    if (qr) {
      qr.classList.toggle('cs-veiled', on);
      const fr = qr.querySelector('.cs-qrframe');
      veilButton(fr, on, 'QR code hidden, tap to show');
      if (fr && !on) fr.removeAttribute('aria-label');
    }
    const cf = box.querySelector('.cs-copyfield');
    if (cf) {
      const w = cf.closest('.cs-copywrap');
      if (w) w.classList.toggle('cs-veiled', on);
      cf.setAttribute('aria-label', on ? 'Hidden, tap to show, then copy it yourself' : 'Copy this yourself');
      if (!on && document.activeElement === cf) { try { cf.select(); } catch (e) {} }
    }
  }
  function onVeilTap(box, n) {
    const show = function () {
      if (!veiled(box)) return false;
      inviteShown = box._veilKey;
      paintVeil(box);
      return true;
    };
    n.addEventListener('click', show);
    n.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.code !== 'Space') return;
      if (show()) { e.preventDefault(); e.stopPropagation(); }
    });
  }
  function resetLink() {
    FM.ask({
      title: 'Reset the link and short code?', danger: true, ok: 'Reset',
      message: 'The old link and short code stop working. People who have already joined keep their place and reconnect as before; anyone still to join will need the new link.'
    }).then(function (yes) {
      if (!yes || !hostRoom) return;
      const r = C.signal.newRoom();
      hostRoom.sid = r.sid; hostRoom.sk = r.sk; hostRoom.code = C.signal.newRoomCode();
      saveRoom(currentPid(), hostRoom);
      stopHostRelay();
      startHostRelay();
      pushSettings();
      veilInvite();
      redrawShare();
      if (FM.toast) FM.toast('New link and short code. The old ones no longer work', 2600);
    });
  }
  function startHostRelay() {
    const s = C.session;
    if (!s || !s.isOwner || !hostRoom || !U.labsOn() || C.signal.codesOnly()) return null;
    const code = codeFresh() ? hostRoom.code : null;
    if (relay && relay.sid === hostRoom.sid && relay.code === code && relay.hub === hostRoom.hub && !relay.stopped) return relay;
    stopHostRelay();
    const r = relay = { pid: currentPid(), sid: hostRoom.sid, code: code, hub: hostRoom.hub, rv: null, status: 'starting',
      admitting: { join: 0, member: 0, revoked: 0 }, stopped: false, hereAt: 0, memberList: [], memberCache: Object.create(null), codeT: null };
    Promise.all([C.signal.linkKeys(hostRoom), code ? C.signal.codeKeys(code) : null, C.signal.hubKeys(hostRoom.hub)]).then(function (ks) {
      if (relay !== r || r.stopped) return;
      r.hubKeys = ks[2];
      return syncMemberRooms(r).then(function () { return ks; });
    }).then(function (ks) {
      if (!ks || relay !== r || r.stopped) return;
      r.rooms = [{ kind: 'link', keys: ks[0] }];
      if (ks[1]) r.rooms.push({ kind: 'code', keys: ks[1] });
      r.rooms.push({ kind: 'hub', keys: ks[2], members: function () { return r.memberList; } });
      if (code) armCodeLapse(r);
      r.rv = C.signal.Rendezvous({
        role: 'host', rooms: r.rooms,
        onEnvelope: function (inner, room, env) { onOffer(r, inner, room, env); },
        onState: function (st, d) {
          if (relay !== r) return;
          if (st.up) r.status = 'up';
          else if (r.status === 'up') r.status = 'reconnecting';
          if (d && d.state === 'up') announce(r);
          paintRelayLine();
        }
      });
      r.rv.start();
      watchDoc();
      r.rv.ready((C.LIMITS && C.LIMITS.RELAY_UP) || 8000).then(function () {
        if (relay !== r) return;
        r.status = 'up'; announce(r); paintRelayLine();
      }, function () {
        if (relay !== r || r.stopped) return;
        if (!r.rv.anyUp()) r.status = 'unreachable';
        paintRelayLine();
      });
    }, function () { if (relay === r) { r.status = 'unreachable'; paintRelayLine(); } });
    return r;
  }
  function announce(r) {
    if (!r || !r.rv || r.stopped) return;
    const t = Date.now();
    if (t - r.hereAt < 1000) return;
    r.hereAt = t;
    r.rv.here();
  }
  function armCodeLapse(r) {
    clearTimeout(r.codeT);
    const left = Math.max(50, (hostRoom ? hostRoom.codeAt : 0) + codeTtlMs() - Date.now() + 20);
    r.codeT = setTimeout(function () {
      if (relay !== r || r.stopped) return;
      { const n = document.getElementById('collab-room-code'); if (n && n.getClientRects().length) { touchCode(); armCodeLapse(r); return; } }
      startHostRelay();
    }, left);
  }
  function syncMemberRooms(r) {
    if (!hostRoom || !r.hubKeys) return Promise.resolve([]);
    const want = [];
    Object.keys(hostRoom.members).forEach(function (rid) {
      const m = memberByRid(rid);
      if (m && typeof m.tok === 'string') want.push({ rid: rid, tok: m.tok, quiet: false });
    });
    Object.keys(hostRoom.revoked || {}).forEach(function (rid) {
      const t = hostRoom.revoked[rid];
      if (told(rid) >= revokedTells()) return;
      if (!memberByRid(rid) && typeof t === 'string' && /^r[0-9a-f]{16}$/.test(rid)) want.push({ rid: rid, tok: t, quiet: true });
    });
    return Promise.all(want.map(function (w) {
      const have = r.memberCache[w.rid];
      if (have && have.tok === w.tok) { have.room.quiet = w.quiet; return have.room; }
      return C.signal.memberKeys(r.hubKeys, w.rid, w.tok).then(function (keys) {
        const room = { kind: 'member', rid: w.rid, keys: keys, quiet: w.quiet };
        r.memberCache[w.rid] = { tok: w.tok, room: room };
        return room;
      }, function () { return null; });
    })).then(function (list) {
      if (relay === r) r.memberList = list.filter(Boolean);
      return r.memberList;
    });
  }
  function revokedTells() { return (C.LIMITS && C.LIMITS.REVOKED_TELLS) || 3; }
  function told(rid) { return (hostRoom && hostRoom.told && +hostRoom.told[rid]) || 0; }
  function stopHostRelay() {
    const r = relay;
    relay = null;
    if (!r) return;
    r.stopped = true;
    clearTimeout(r.codeT);
    if (r.rv) { try { r.rv.stop(); } catch (e) {} }
    unwatchDocIfIdle();
  }
  U._relay = function () { return relay; };
  U._onOffer = onOffer;
  U._room = function () { return hostRoom; };
  U._syncMembers = function () { return relay ? syncMemberRooms(relay) : Promise.resolve([]); };

  function memberByRid(rid) {
    if (!hostRoom || typeof rid !== 'string' || !/^r[0-9a-f]{16}$/.test(rid)) return null;
    return Object.prototype.hasOwnProperty.call(hostRoom.members, rid) ? hostRoom.members[rid] : null;
  }
  function blockedHas(k) { return !!hostRoom && Array.isArray(hostRoom.blocked) && hostRoom.blocked.indexOf(k) >= 0; }
  function maxPeople() {
    const want = +((hostRoom && hostRoom.settings && hostRoom.settings.max) || (C.LIMITS && C.LIMITS.PEOPLE_DEFAULT) || 8);
    const cap = isPhoneNow() ? ((C.LIMITS && C.LIMITS.PEOPLE_MAX_PHONE) || 6) : ((C.LIMITS && C.LIMITS.PEOPLE_MAX_PC) || 12);
    return Math.max(2, Math.min(want, cap));
  }
  function keyFor(mode, mid, room) {
    if (!hostRoom || !C.session || !C.session.isOwner) return { deny: 'ended' };
    if (mode === 'tok') {
      if (!room || room.kind !== 'member' || room.rid !== mid) return { deny: 'auth' };
      if (blockedHas(mid)) return { deny: 'removed', key: room.keys.auth };
      const m = memberByRid(mid);
      const k = m && typeof m.tok === 'string' ? C.signal.fromB64url(m.tok) : null;
      return k && k.length === 16 ? k : { deny: 'auth' };
    }
    if ((mode === 'link' || mode === 'code') && room && room.kind === mode) return room.keys.auth;
    return { deny: 'auth' };
  }
  function onOffer(r, inner, room, env) {
    const s = C.session;
    if (relay !== r || !s || !s.isOwner || !hostRoom) return;
    const revoked = !!(room && room.kind === 'member' && room.quiet);
    const door = revoked ? 'revoked' : room && room.kind === 'member' ? 'member' : 'join';
    if ((r.admitting[door] || 0) >= (revoked ? 1 : ((C.LIMITS && C.LIMITS.PENDING_ADMIT) || 4))) return;
    if (revoked) {
      if (told(room.rid) >= revokedTells()) { syncMemberRooms(r); return; }
      hostRoom.told = hostRoom.told || {};
      hostRoom.told[room.rid] = told(room.rid) + 1;
      saveRoom(hostRoomPid || currentPid(), hostRoom);
      if (told(room.rid) >= revokedTells()) syncMemberRooms(r);
    }
    r.admitting[door] = (r.admitting[door] || 0) + 1;
    const me = U.getProfile() || {};
    C.signal.answer({ rv: r.rv, room: room, offer: inner, env: env, sid: hostRoom.sid, info: { nm: me.name, cl: me.color }, keyFor: keyFor })
      .then(function (res) { return admitRelay(res.link, res.auth, room); })
      .then(function (out) { r.last = out || null; }, function (e) { r.last = (e && e.why) || 'failed'; })
      .then(function () { r.admitting[door]--; });
  }
  function versionLine(mine, name, then) {
    const who = !name || name === 'them' ? '' : name, ask = !who || who === 'The owner' ? 'them' : who;
    return (who ? who + '’s' : 'Their') + ' FreeMotion is ' + (mine ? 'newer' : 'older') + ' than yours. ' + (mine ? 'Update' : 'Ask ' + ask + ' to update') + then;
  }
  function noteNewer(hello) {
    const name = cleanName(hello.name) || 'Someone', key = name + '|' + hello.proto + '.' + hello.schema;
    if (newerClosed[key]) return;
    hostOlder = { name: name, key: key };
    U.syncBanner();
  }
  function admitRelay(link, auth, room) {
    const s = C.session;
    if (!s || !s.isOwner || !hostRoom) { try { link.close(); } catch (e) {} return Promise.resolve('ended'); }
    function deny(why, extra) {
      try { link.send('ctl', Object.assign({ t: 'deny', why: why }, extra || {})); } catch (e) {}
      setTimeout(function () { try { link.close(); } catch (e) {} }, 250);
      return why;
    }
    return awaitHello(link).then(null, function (e) {
      try { link.close(); } catch (x) {}
      return Promise.reject(e);
    }).then(function (hello) {
      link.quiet = { n: 0, bytes: 0, maxN: HELLO_MAX_MSGS, max: HELLO_MAX_BYTES };
      const gate = C.signal.schemaGate(hello);
      if (gate) {
        if (gate === 'host-older') noteNewer(hello);
        return deny(gate, { app: C.signal.appVersion(), schema: C.SCHEMA_REV });
      }
      if (C.session !== s || !hostRoom) return deny('ended');
      const member = auth && auth.mode === 'tok' ? memberByRid(auth.mid) : null;
      const pmk = typeof hello.mk === 'string' ? hello.mk.slice(0, 32) : '';
      if (!member && pmk && blockedHas('p:' + pmk)) return deny('removed');
      const back = member && ridMid[auth.mid] && s.peerIds().indexOf(ridMid[auth.mid]) >= 0;
      if (!back && s.peerIds().length + 1 >= maxPeople()) return deny('full');
      const knock = !member && (room.kind === 'code' || !!hostRoom.settings.ask);
      const dev = hello.dev === 'phone' ? 'phone' : hello.dev === 'pc' ? 'computer' : '';
      const who = cleanName(hello.name) || 'Someone';
      const kp = knock ? U.knock({ name: who, role: hostRoom.settings.linkRole || 'editor', dev: dev, sas: auth && auth.sas, via: room.kind }) : null;
      if (kp) link.onclose = function () { kp.cancel('gone'); };
      return (kp || Promise.resolve(true)).then(function (yes) {
        if (kp) link.onclose = null;
        if (yes === 'paused' || yes === 'ended') return deny(yes);
        if (yes === 'gone' || link.open === false) { noteGone(who); return 'gone'; }
        if (yes !== true) return deny('declined');
        if (C.session !== s || !hostRoom) return deny('ended');
        const backNow = member && ridMid[auth.mid] && s.peerIds().indexOf(ridMid[auth.mid]) >= 0;
        if (!backNow && s.peerIds().length + 1 >= maxPeople()) return deny('full');
        link.quiet = null;
        const rid = member ? auth.mid : 'r' + C.signal.hex(C.signal.randomBytes(8));
        const rec = member || { added: Date.now() };
        rec.name = cleanName(hello.name) || rec.name || 'Someone';
        rec.color = cleanColor(hello.color) || rec.color || PALETTE[0];
        rec.role = member ? (rec.role || 'editor') : (hostRoom.settings.linkRole || 'editor');
        rec.dev = hello.dev === 'phone' ? 'phone' : 'pc';
        rec.tok = member ? rec.tok : C.signal.b64url(C.signal.randomBytes(16));
        if (pmk) rec.pmk = pmk;
        rec.last = Date.now();
        hostRoom.members[rid] = rec;
        saveRoom(currentPid(), hostRoom);
        const old = ridMid[rid];
        let reuse = (member && typeof member.mid === 'string') ? member.mid : null;
        if (old) {
          const ep0 = s._eps && s._eps[old];
          if (ep0) { delete s._eps[old]; ep0.onclose = null; ep0.ondown = null; try { ep0.close(); } catch (e) {} }
          if (s.peerIds().indexOf(old) >= 0) s.dropPeer(old);
          reuse = old;
        }
        const mid = s.addPeer(link, { role: rec.role, name: rec.name, color: rec.color, rid: rid, tok: rec.tok, hub: hostRoom.hub, mid: reuse });
        if (!mid) { noteGone(rec.name); return 'gone'; }
        rec.mid = mid;
        noteMidTop(s);
        if (relay && !member) syncMemberRooms(relay);
        ridMid[rid] = mid;
        delete byCode[mid];
        s._eps = s._eps || Object.create(null);
        s._eps[mid] = link;
        const leaver = rec.name;
        delete downSaid[mid];
        link.onclose = function () {
          if (s._eps && s._eps[mid] === link) { delete s._eps[mid]; try { s.dropPeer(mid); } catch (e) {} saidGone(s, mid, leaver); }
          redrawShare();
          paintRelayLine();
        };
        link.ondown = function (down) { if (s._eps && s._eps[mid] === link) saidDown(s, mid, leaver, down); };
        s.onMessage('ctl', hello, mid);
        (link._buffered || []).forEach(function (m) { try { s.onMessage(m.ch, m.msg, mid); } catch (e) {} });
        link._buffered = null;
        redrawShare();
        paintRelayLine();
        U.syncBanner();
        if (FM.toast) FM.toast(rec.name + (member ? ' is back' : ' joined'), 2400);
        return member ? 'back' : 'in';
      });
    });
  }
  function noteGone(name) {
    shareNote = (cleanName(name) || 'Someone') + ' stopped waiting before they were let in.';
    if (FM.toast) FM.toast((cleanName(name) || 'Someone') + ' stopped waiting', 2400);
    redrawShare();
  }
  function wantWake() {
    const s = C.session;
    if (!s || !isPhoneNow() || !U.labsOn()) return false;
    if (s.isOwner) return true;
    if (s.ended || s.active === false) return false;
    const p = C.media && C.media.pending ? C.media.pending(s) : null;
    return !!(p && p.n > 0);
  }
  U.syncWake = function () {
    if (wantWake()) takeWake();
    else if (wakeLock) dropWake();
  };
  function takeWake() {
    if (!wantWake() || wakeLock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    let p;
    try { p = navigator.wakeLock.request('screen'); } catch (e) { return; }
    wakeLock = { pending: true };
    p.then(function (l) {
      if (!wantWake()) { wakeLock = null; try { l.release(); } catch (e) {} return; }
      wakeLock = l;
      l.addEventListener('release', function () { if (wakeLock === l) wakeLock = null; });
    }, function () { wakeLock = null; });
  }
  function dropWake() {
    const l = wakeLock;
    wakeLock = null;
    if (l && typeof l.release === 'function') { try { l.release(); } catch (e) {} }
  }
  U._wake = function () { return wakeLock; };
  function onVisible() {
    if (document.visibilityState !== 'visible') return;
    if (relay && relay.rv) { relay.rv.kick(); relay.hereAt = 0; announce(relay); }
    takeWake();
    if (recon) recon.kick('visible');
    if (joinFlow && joinFlow.kick) joinFlow.kick();
  }
  function onOnlineEv() {
    if (relay && relay.rv) { relay.rv.kick(); relay.hereAt = 0; announce(relay); }
    if (recon) recon.kick('online');
    if (joinFlow && joinFlow.kick) joinFlow.kick();
  }
  function watchDoc() {
    if (docWatch) return;
    docWatch = true;
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnlineEv);
  }
  function unwatchDocIfIdle() {
    if (!docWatch || relay || recon || joinFlow || (C.session && C.session.isOwner)) return;
    docWatch = false;
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnlineEv);
  }
  U.updateNow = function (pending) {
    const p = typeof pending === 'string' ? { j: pending } : (pending && typeof pending === 'object' ? pending : null);
    if (p && (typeof p.j === 'string' || typeof p.c === 'string')) {
      try { localStorage.setItem('fm.pendingJoin', JSON.stringify(Object.assign({}, p, { at: Date.now() }))); } catch (e) {}
    }
    try { if (FM.storage && FM.storage.flushSync) FM.storage.flushSync(); } catch (e) {}
    if (FM.toast) FM.toast('Updating FreeMotion…', 4000);
    const v = document.querySelector('.ver');
    if (v) v.click();
  };
  function offerPid() { const s = C.session; return (s && s.isOwner && s.pid) || currentPid(); }
  function drawCodeStep(body) {
    if (offerLink && offerLink._pid !== offerPid()) { dropOffer(); shareStep = 'code'; }
    body.appendChild(el('div', 'cs-steplabel', 'Step 1 · send them this swap code'));
    const codeBox = el('div', 'cs-code', 'Making a swap code…');
    codeBox.id = 'collab-offer-code';
    body.appendChild(codeBox);
    const copy = btn('cs-copy', 'Copy swap code', function () { copyText(codeBox.textContent); });
    copy.disabled = true;
    body.appendChild(codeRow(copy, function () { return codeBox.textContent; }));

    body.appendChild(el('div', 'cs-steplabel', 'Step 2 · paste the swap code they send back'));
    const input = el('input', 'fm-ask-input cs-answer');
    input.type = 'text';
    input.spellcheck = false;
    input.autocapitalize = 'characters';
    input.placeholder = 'FM1-…';
    input.setAttribute('aria-label', 'Their swap code');
    body.appendChild(input);
    const status = el('div', 'cs-status');
    status.id = 'collab-code-status';
    body.appendChild(status);
    const connect = btn('cs-connect accent', 'Connect', function () {
      if (connecting || connect.disabled) return;
      if (!offerLink) { status.textContent = 'There’s no swap code here. Go back and start again.'; return; }
      connect.disabled = true;
      status.textContent = 'Connecting…';
      hostConnect(offerLink, input.value, status);
    });
    connect.id = 'collab-code-connect';
    body.appendChild(connect);
    body.appendChild(btn('cs-back', '‹ Back', function () {
      if (sasPending) { abandonSas(); return; }
      if (connecting) dropOffer();
      shareStep = 'main';
      redrawShare();
    }));
    if (connecting) {
      connect.disabled = true;
      input.value = connectingCode || input.value;
      if (sasPending) drawSas(sasPending.sas, status, connect);
      else status.textContent = 'Connecting…';
    }
    if (offerLink) {
      if (offerLink._code) { codeBox.textContent = offerLink._code; copy.disabled = false; enableShare(body); }
      return;
    }
    let link;
    try { link = C.link.RtcLink({ self: 'host', peer: 'guest' }); }
    catch (e) { codeBox.textContent = 'This browser cannot make a direct connection.'; return; }
    offerLink = link;
    link._pid = offerPid();
    link.createOffer().then(function (code) {
      link._code = code;
      if (offerLink !== link) return;
      const live = document.getElementById('collab-offer-code');
      if (!live) return;
      live.textContent = code;
      const cp = live.parentNode.querySelector('.cs-copy');
      if (cp) cp.disabled = false;
      enableShare(live.parentNode);
    }).catch(function (e) {
      if (offerLink !== link) return;
      const live = document.getElementById('collab-offer-code');
      if (!live) return;
      live.textContent = (e && e.why === 'no-candidates')
        ? 'Could not find a way to connect on this network. Try again on Wi-Fi.'
        : 'Could not make a swap code. Close this and try again.';
    });
  }
  function codeRow(copyBtn, getText) {
    if (!navigator.share) return copyBtn;
    const row = el('div', 'cs-linkrow cs-coderow');
    row.appendChild(copyBtn);
    const sh = btn('cs-sharelink cs-sharecode', 'Share…', function () {
      const t = String(getText() || '');
      if (!t || t.indexOf('FM1') !== 0) return;
      try { navigator.share({ text: t }).catch(function () {}); } catch (e) {}
    });
    sh.disabled = copyBtn.disabled;
    row.appendChild(sh);
    return row;
  }
  function enableShare(root) { const sh = root && root.querySelector('.cs-sharecode'); if (sh) sh.disabled = false; }
  function copyText(text) {
    const t = String(text || '');
    if (!t || t.indexOf('FM1') !== 0) return;
    try {
      navigator.clipboard.writeText(t).then(function () { if (FM.toast) FM.toast('Swap code copied', 1800); },
        function () { if (FM.toast) FM.toast('Could not copy. Select the swap code and copy it', 2600); });
    } catch (e) { if (FM.toast) FM.toast('Could not copy. Select the swap code and copy it', 2600); }
  }
  let sasPending = null;
  let connectingCode = '';
  function drawSas(sas, status, connect) {
    status.textContent = '';
    status.appendChild(el('div', 'cs-steplabel', 'Step 3 · check you both see the same 5 characters'));
    status.appendChild(el('div', 'cs-sas', sas));
    status.appendChild(el('div', 'collab-sub', 'Ask them to read out the 5 characters on their screen. Different? Tap They don’t match. Someone else might be trying to get in.'));
    const row = el('div', 'cs-sasacts');
    row.appendChild(btn('cs-sasno', 'They don’t match', function () { answerSas(false); }));
    row.appendChild(btn('cs-sasyes accent', 'They match', function () { answerSas(true); }));
    status.appendChild(row);
    const cn = connect || document.getElementById('collab-code-connect');
    if (cn) cn.classList.add('hidden');
    doneLit(false);
    const show = function () { try { if (row.isConnected) row.scrollIntoView({ block: 'nearest' }); } catch (e) {} };
    show();
    requestAnimationFrame(show);
  }
  function answerSas(v) {
    const p = sasPending;
    if (!p) return;
    sasPending = null;
    doneLit(true);
    p.resolve(v);
  }
  function doneLit(on) {
    const root = panelRoot();
    const d = root && root.querySelector('.cs-foot .cs-done');
    if (d) d.classList.toggle('accent', !!on && !sasPending);
  }
  function abandonSas() { if (sasPending) answerSas('closed'); }
  U._sasPending = function () { return !!sasPending; };
  function confirmSas(sas, status) {
    return new Promise(function (resolve) {
      if (!sas) return resolve(false);
      if (sasPending) answerSas(false);
      sasPending = { sas: sas, resolve: resolve };
      drawSas(sas, liveCodeStatus(status));
    });
  }
  function liveCodeStatus(fallback) {
    const n = document.getElementById('collab-code-status');
    return n && n.isConnected ? n : fallback;
  }
  function hostConnect(link, answerCode, status) {
    const s = C.session;
    if (!s) { status.textContent = 'Sharing stopped.'; return; }
    if (link._pid !== (s.pid || currentPid())) {
      status.textContent = 'That swap code was made for another project. Tap ‹ Back and swap codes again for this one.';
      return;
    }
    connecting = true;
    connectingCode = String(answerCode || '');
    const say = function (t) { liveCodeStatus(status).textContent = t; };
    link.acceptAnswer(answerCode).then(function () {
      say('Connecting…');
      return openedWithin(link);
    }).then(function () {
      say('Checking the swap code…');
      const me = U.getProfile() || {};
      return C.signal.handshake(link, {
        side: 'host', key: link.mk, sid: hostRoom ? hostRoom.sid : '',
        info: { nm: me.name, cl: me.color },
        fpLocal: link.fpLocal, fpRemote: link.fpRemote
      });
    }).then(function (res) {
      const wait = awaitHello(link);
      const asked = confirmSas(res && res.sas, status), mine = sasPending;
      wait.then(function (hello) { if (mine && sasPending === mine && C.signal.schemaGate(hello)) answerSas('version'); }, function () {});
      return asked.then(function (yes) {
        if (yes === 'dropped') return Promise.reject({ why: 'dropped' });
        if (yes === 'closed') return Promise.reject({ why: 'abandoned' });
        if (yes === 'version') return wait;
        if (!yes) return Promise.reject({ why: 'sas' });
        say('Waiting for them…');
        return wait;
      });
    }).then(function (hello) {
      const gate = C.signal.schemaGate(hello);
      if (gate) return Promise.reject({ why: gate, hello: hello });
      return maybeKnock(hello).then(function (allowed) {
        if (!allowed) return Promise.reject({ why: 'denied' });
        const role = (hostRoom && hostRoom.settings.linkRole) || 'editor';
        const who = cleanName(hello.name) || 'Someone';
        const mid = s.addPeer(link, { role: role, name: cleanName(hello.name), color: cleanColor(hello.color) || PALETTE[0] });
        if (!mid) return Promise.reject({ why: 'gone' });
        noteMidTop(s);
        s._eps = s._eps || Object.create(null);
        s._eps[mid] = link;
        delete downSaid[mid];
        byCode[mid] = who;
        link.onclose = function () { if (byCode[mid] === who) delete byCode[mid]; try { s.dropPeer(mid); } catch (e) {} saidGone(s, mid, who); redrawShare(); };
        link.ondown = function (down) { saidDown(s, mid, who, down); };
        s.onMessage('ctl', hello, mid);
        (link._buffered || []).forEach(function (m) { try { s.onMessage(m.ch, m.msg, mid); } catch (e) {} });
        link._buffered = null;
        offerLink = null;
        connecting = false;
        connectingCode = '';
        shareStep = 'main';
        redrawShare();
        U.syncBanner();
        if (FM.toast) FM.toast((cleanName(hello.name) || 'They') + ' joined', 2400);
      });
    }).catch(function (e) {
      connecting = false;
      connectingCode = '';
      if (sasPending) answerSas(false);
      const why = (e && e.why) || '';
      if (why === 'dropped') { try { link.close(); } catch (x) {} return; }
      if (why === 'bad-code') {
        say(codeError(e));
        const cn = document.getElementById('collab-code-connect');
        if (cn) { cn.disabled = false; cn.classList.remove('hidden'); }
        return;
      }
      if (why === 'host-older' || why === 'guest-older') {
        try { link.send('ctl', { t: 'deny', why: why, app: C.signal.appVersion(), schema: C.SCHEMA_REV }); } catch (x) {}
        const mine = why === 'host-older';
        shareNote = { words: versionLine(mine, cleanName(e.hello && e.hello.name), ', then swap codes again.'), update: mine };
        if (mine) noteNewer(e.hello);
        if (offerLink === link) dropOffer(250);
        else setTimeout(function () { try { link.close(); } catch (x) {} }, 250);
        redrawShare();
        return;
      }
      if (why === 'denied' || why === 'sas' || why === 'abandoned') {
        try { link.send('ctl', { t: 'refused', why: 'denied' }); } catch (x) {}
        shareNote = why === 'sas'
          ? 'Stopped: the 5 characters didn’t match. That swap code is used up; swap codes again for a fresh one.'
          : why === 'abandoned' ? 'Not let in. They’ll need a fresh swap code.'
          : 'Not let in. That swap code is used up. Swap codes again for a fresh one.';
        if (why === 'abandoned' && !panelRoot() && FM.toast) FM.toast('Not let in. They’ll need a fresh swap code', 3000);
        if (offerLink === link) dropOffer(250);
        else setTimeout(function () { try { link.close(); } catch (x) {} }, 250);
        redrawShare();
        return;
      }
      shareNote = why === 'gone' ? 'They gave up waiting. That swap code is used up. Swap codes again for a fresh one.' : codeError(e);
      if (offerLink === link) dropOffer();
      else { try { link.close(); } catch (x) {} }
      redrawShare();
    });
  }
  const leftWhy = Object.create(null);
  const removing = Object.create(null);
  const downSaid = Object.create(null);
  const byCode = Object.create(null);
  function forgetPeerNotes() {
    [leftWhy, removing, downSaid, byCode].forEach(function (m) { Object.keys(m).forEach(function (k) { delete m[k]; }); });
  }
  U._peerNotes = function () { return { leftWhy: Object.keys(leftWhy).length, removing: Object.keys(removing).length, downSaid: Object.keys(downSaid).length }; };
  function saidDown(s, mid, name, down) {
    if (!s || s.active === false || C.session !== s) return;
    if (down) {
      if (downSaid[mid]) return;
      downSaid[mid] = 1;
      if (FM.toast) FM.toast((cleanName(name) || 'Someone') + '’s connection dropped', 2600);
    } else {
      if (!downSaid[mid]) return;
      delete downSaid[mid];
      if (FM.toast) FM.toast((cleanName(name) || 'Someone') + ' is back', 2400);
    }
    U.friendsBar();
    redrawShare();
  }
  U._saidDown = saidDown;
  function saidGone(s, mid, name) {
    if (removing[mid]) { delete removing[mid]; delete leftWhy[mid]; delete downSaid[mid]; return; }
    if (downSaid[mid]) { delete downSaid[mid]; delete leftWhy[mid]; U.friendsBar(); return; }
    if (!s || s.active === false || C.session !== s) return;
    setTimeout(function () {
      const why = leftWhy[mid];
      delete leftWhy[mid];
      if (C.session !== s || s.active === false) return;
      if (s.peerIds && s.peerIds().indexOf(mid) >= 0) return;
      if (FM.toast) FM.toast((cleanName(name) || 'Someone') + (why === 'left' || why === 'paused' ? ' left' : '’s connection dropped'), 2600);
      U.friendsBar();
    }, 0);
  }
  U._saidGone = saidGone;

  function codeError(e) {
    const why = (e && e.why) || '';
    if (why === 'bad-code') return 'That swap code did not read. Check you pasted all of it.';
    if (why === 'auth') return 'That swap code didn’t check out. Swap codes again for a fresh one.';
    if (why === 'no-candidates') return 'That swap code has no way to connect on this network. Ask for a fresh one on Wi-Fi.';
    if (why === 'flood') return 'That device sent a flood of data before saying hello, so it was dropped.';
    if (why === 'timeout') return 'They did not answer. Try a fresh swap code.';
    return 'Could not connect. Try a fresh swap code.';
  }
  const HELLO_MAX_MSGS = 32, HELLO_MAX_BYTES = 256 * 1024;
  function awaitHello(link) {
    return new Promise(function (resolve, reject) {
      const buf = [];
      let bytes = 0;
      const timer = setTimeout(function () { link.onmessage = null; link._buffered = null; reject({ why: 'timeout' }); },
        (C.LIMITS && C.LIMITS.ICE_CONNECT) || 20000);
      link._buffered = buf;
      link.onmessage = function (ch, msg) {
        if (ch !== 'ctl' || !msg) return;
        if (msg.t === 'hello') {
          clearTimeout(timer);
          link.onmessage = null;
          resolve(msg);
          return;
        }
        let n;
        if (typeof msg === 'object' && typeof msg.byteLength === 'number') n = msg.byteLength;
        else { try { n = JSON.stringify(msg).length; } catch (e) { n = HELLO_MAX_BYTES + 1; } }
        bytes += n;
        if (buf.length >= HELLO_MAX_MSGS || bytes > HELLO_MAX_BYTES) {
          clearTimeout(timer);
          link.onmessage = null;
          buf.length = 0;
          link._buffered = null;
          try { link.close(); } catch (e) {}
          reject({ why: 'flood' });
          return;
        }
        buf.push({ ch: ch, msg: msg });
      };
      const early = link._early;
      link._early = null;
      if (early) for (let i = 0; i < early.length && typeof link.onmessage === 'function'; i++) link.onmessage(early[i].ch, early[i].msg);
    });
  }
  U._helloCap = function () { return { msgs: HELLO_MAX_MSGS, bytes: HELLO_MAX_BYTES }; };
  function maybeKnock(hello) {
    return Promise.resolve(true);
  }

  function followBtn(f, pz) {
    const t = pz.following ? 'Watching' : 'Watch along';
    if (f.textContent !== t) f.textContent = t;
    f.setAttribute('aria-pressed', pz.following ? 'true' : 'false');
    f.setAttribute('aria-label', (pz.following ? 'Stop watching along with ' : 'Watch along with ') + (cleanName(pz.name) || 'them'));
  }
  U.onPeople = function () {
    U.friendsBar();
    const root = panelRoot();
    if (!root) return;
    const s = C.session;
    if (!s) return;
    const list = (C.presence && C.presence.people) ? C.presence.people() : [];
    const byMid = Object.create(null);
    list.forEach(function (pz) { byMid[pz.mid] = pz; });
    const rows = Array.prototype.slice.call(root.querySelectorAll('.cs-person[data-mid]'));
    if (!s.isOwner) {
      const shown = rows.map(function (r) { return r.getAttribute('data-mid'); }).join();
      if (shown !== list.map(function (pz) { return pz.mid; }).join()) { drawGuestPanel(s, root === card ? undefined : root); return; }
    }
    rows.forEach(function (li) {
      const pz = byMid[li.getAttribute('data-mid')];
      if (!pz) return;
      const role = li.getAttribute('data-role');
      const line = li.querySelector('.cs-prole');
      const t = statusLine(role, pz);
      if (line && line.textContent !== t) line.textContent = t;
      li.classList.toggle('cs-away', pz.st !== 'here');
      const dot = li.querySelector('.cs-dot');
      if (dot) dot.style.background = dotColor(pz, null);
      const f = li.querySelector('.cs-follow');
      if (f) { followBtn(f, pz); f.classList.toggle('hidden', pz.st === 'off'); }
    });
  };
  function drawGuestPanel(s, host) {
    const c = host ? mountHost(host) : openCard('collab-share', { label: 'This shared project' });
    const head = el('div', 'cs-head');
    head.appendChild(el('h2', 'fm-ask-title', 'Shared with you'));
    if (host) { head.classList.add('cs-head-q'); head.appendChild(helpButton(host)); }
    head.appendChild(el('div', 'cs-state', s.ended ? (C.watchOnly && C.watchOnly(s.gpid) ? 'Ended: it was shared with you to watch only, so no copy is kept' : 'Ended: your copy stays on this device')
      : s.online === false ? 'Offline: the live link dropped; your changes are kept here' : 'Live'));
    if (!s.ended) head.appendChild(el('div', 'collab-sub cs-myrole', 'You’re ' + roleWords(s.role)));
    c.appendChild(head);
    const body = el('div', 'cs-body');
    c.appendChild(body);
    const rs = s.roomSettings || {};
    const ro = !s.ended && (s.role === 'viewer' || s.role === 'commenter');
    if (ro && rs.roExport === false) body.appendChild(el('div', 'collab-sub cs-rolehint', 'Exporting is turned off here'));
    if (C.presence && C.presence.people) {
      const list = el('ul', 'cs-people');
      C.presence.people().forEach(function (pz) {
        const li = personRow(pz.name, pz.color, pz.role === 'owner' ? 'owner' : pz.role, null, null, pz);
        li.setAttribute('data-mid', pz.mid);
        const f = btn('cs-role cs-follow', '', function () {
          if (C.presence.following() === pz.mid) { C.presence.unfollow(); U.onPeople(); }
          else startFollow(pz.mid, pz.name);
        });
        followBtn(f, pz);
        f.classList.toggle('hidden', pz.st === 'off');
        li.appendChild(f);
        list.appendChild(li);
      });
      if (list.children.length) {
        body.appendChild(list);
      }
    }
    if (C.comments && C.comments.installed && C.comments.installed()) body.appendChild(commentsRow());
    if (!s.ended && s.role === 'editor' && rs.editorsInvite && typeof rs.link === 'string') {
      const box = el('div', 'cs-invite cs-guestinvite');
      box._veilKey = veilKeyOf(rs.link, '');
      box.appendChild(el('div', 'cs-rowlabel', 'Invite someone'));
      const row = el('div', 'cs-linkrow');
      const gl = btn('cs-copylink accent', 'Copy link', function () { copyPlain(rs.link, 'Link copied', gl); });
      row.appendChild(gl);
      if (navigator.share) {
        row.appendChild(btn('cs-sharelink', 'Share…', function () {
          try { navigator.share({ title: 'Join “' + projectName() + '” in FreeMotion', url: rs.link }).catch(function () {}); } catch (e) {}
        }));
      }
      const qrBtn = btn('cs-qrbtn', 'QR', function () { toggleQr(box, rs.link, qrBtn); });
      qrBtn.setAttribute('aria-pressed', 'false');
      qrBtn.setAttribute('aria-label', 'Show a QR code of the link');
      row.appendChild(qrBtn);
      box.appendChild(row);
      box.appendChild(el('div', 'cs-relay', rs.ask === false
        ? 'They get straight in, as ' + (rs.linkRole === 'viewer' ? 'a Viewer' : rs.linkRole === 'commenter' ? 'a Commenter' : 'an Editor') + '.'
        : (s.hostName || 'The owner') + ' says yes to each person'));
      body.appendChild(box);
    }
    c.appendChild(offRow(host));
    const foot = el('div', 'cs-foot');
    foot.appendChild(btn('cs-stop', 'Leave', function () {
      if (C.watchOnly && C.watchOnly(s.gpid)) { leaveWatching(s.gpid || currentPid(), host); return; }
      const pend = C.media && C.media.pending ? C.media.pending(s) : null;
      const blank = pend ? (pend.n || 0) + (pend.skipped || 0) : 0;
      FM.ask({ title: 'Leave this project?', message: 'You stop getting their changes. Your copy stays on this device. You can delete it from Home if you want.'
        + (blank ? ' ' + (blank === 1 ? '1 clip has' : blank + ' clips have') + ' not arrived yet and will be blank in your copy.' : ''), ok: LEAVE_KEEP, cancel: 'Cancel' })
        .then(function (yes) {
          if (!yes) return;
          if (host) closeAny(); else closeCard();
          return leaveKeeping(s);
        });
    }));
    foot.appendChild(btn('cs-done accent', 'Done', function () { if (host) closeAny(); else closeCard(); }));
    c.appendChild(foot);
    return c;
  }
  const LEAVE_KEEP = 'Leave (keep\u00a0my\u00a0copy)';
  function leaveKeeping(s) {
    const gpid = s && s.gpid;
    const who = hostNameOf(s);
    return copyRoom(gpid).then(function (fits) {
      if (fits === false) {
        return FM.ask({ title: 'Not enough room to keep a copy', danger: true, ok: 'Delete it instead', cancel: 'Stay',
          message: 'Keeping this project as your own copies every clip in it, and this device does not have room for that. You can leave and delete the copy, or stay in the project.' })
          .then(function (del) {
            if (!del) return null;
            return C.leave({ keep: false }).then(function () { U.syncBanner(); if (FM.toast) FM.toast('You left. The copy was deleted from this device', 2600); return null; });
          });
      }
      if (FM.toast) FM.toast('Leaving… copying your clips', 0);
      return carryUnread(C.leave({ keep: true })).then(function (nid) { return nid; }, function () { return null; }).then(function (nid) {
        U.syncBanner();
        if (nid) { if (FM.toast) FM.toast('You left ' + who + '’s project. Your copy is kept', 2600); return nid; }
        if (FM.hideToast) FM.hideToast();
        FM.ask({ title: 'Your copy could not be made your own', ok: 'OK', single: true,
          message: 'You have left, but this device could not finish copying the project. It may be full. The copy stays as it is and will not reconnect; free some space and open it to try again, or delete it from Home.' });
        return null;
      });
    });
  }
  function leaveWatching(pid, host) {
    const s = C.session;
    const live = !!(s && !s.isOwner && s.gpid === pid);
    const who = live ? hostNameOf(s) : hostNameFor(pid);
    return Promise.resolve(FM.ask({ title: 'Leave this project?', danger: true, ok: 'Leave and delete', cancel: 'Cancel',
      message: who + ' shared this with you to watch only, so no copy is kept. Leaving deletes it and its clips from this device.' }))
      .then(function (yes) {
        if (!yes) return false;
        if (host) closeAny(); else closeCard();
        if (recon && recon.gpid === pid) stopRecon();
        const card = cardOf(pid);
        if (!live) joinBusy++;
        const job = live ? C.leave({ keep: false }) : C.dropCopy(pid, card && card.collab && card.collab.sid);
        return Promise.resolve(job).then(function () { return true; }, function () { return false; }).then(function (ok) {
          if (!live) joinBusy = Math.max(0, joinBusy - 1);
          U.syncBanner();
          if (ok && FM.toast) FM.toast('You left. The copy was deleted from this device', 2600);
          return ok;
        });
      });
  }
  function carryUnread(job) {
    const n = C.comments && C.comments.unread ? C.comments.unread() : 0;
    if (!n) return job;
    return Promise.resolve(job).then(function (nid) {
      if (nid && C.comments.carryUnread) { try { C.comments.carryUnread(nid, n); } catch (e) {} }
      return nid;
    });
  }
  function copyRoom(gpid) {
    let need = 0;
    try {
      ((FM.scene && FM.scene.layers) || []).forEach(function (l) {
        const r = l && FM.media.get(l.id);
        if (r && r.file && r.file.size) need += r.file.size;
      });
    } catch (e) {}
    if (!need || !navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (q) {
      if (!q || typeof q.quota !== 'number') return null;
      let free = Math.max(0, q.quota - (q.usage || 0));
      if (U._freeOverride != null) free = U._freeOverride;
      return need <= free;
    }, function () { return null; });
  }
  U._freeOverride = null;
  U.leaveKeep = function (pid, onConfirm) {
    pid = pid || currentPid();
    const s = C.session;
    return FM.ask({ title: 'Leave this project?', message: 'You stop getting their changes. Your copy stays on this device as a project of your own.', ok: LEAVE_KEEP, cancel: 'Cancel' })
      .then(function (yes) {
        if (!yes) return false;
        if (onConfirm) { try { onConfirm(); } catch (e) {} }
        if (s && !s.isOwner && C.active && pid === currentPid()) { leaveKeeping(s); return true; }
        if (recon && recon.gpid === pid) stopRecon();
        if (!FM.projects || !FM.projects.detachLinked) return true;
        try { if (FM.projects.patchCollab) FM.projects.patchCollab(pid, { ended: 'left' }); } catch (e) {}
        joinBusy++;
        carryUnread(FM.projects.detachLinked(pid)).then(function (nid) { return nid; }, function () { return null; }).then(function (nid) {
          joinBusy = Math.max(0, joinBusy - 1); U.syncBanner();
          if (nid) { if (FM.toast) FM.toast('You left. This is now your own copy', 2600); return; }
          FM.ask({ title: 'Your copy could not be made your own', ok: 'OK', single: true,
            message: 'This device could not finish copying the project: it may be full. The copy stays as it is and will not reconnect; free some space and open it to try again, or delete it from Home.' });
        });
        return true;
      });
  };
  function drawLinkedPanel(pc, host) {
    const pid = pc.id;
    const who = hostNameFor(pid);
    const c = host ? mountHost(host) : openCard('collab-share', { label: 'This shared project' });
    c.appendChild(el('h2', 'fm-ask-title', 'Shared with you'));
    const looking = recon && !recon.stopped && recon.gpid === pid;
    const findable = !!reconTarget(pc);
    const ended = pc.collab && pc.collab.ended;
    c.appendChild(el('div', 'cs-state', ended ? (ended === 'left' ? 'Not connected: you left this project'
        : ended === 'removed' ? 'Not connected: ' + who + ' removed you from this project' : 'Not connected: ' + who + ' stopped sharing')
      : looking ? 'Reconnecting to ' + who + '…'
      : !findable ? 'Not connected: this copy joined with a swap code, so it can’t find ' + who + ' by itself'
      : C.signal.codesOnly() ? 'Not connected: Swap codes only is on, so this copy can’t find ' + who + ' by itself'
        : 'Not connected: ' + who + '’s device isn’t reachable right now'));
    c.appendChild(el('div', 'collab-sub', ended
      ? 'This copy could not be made your own yet. The device may be full. It will not reconnect; Leave tries again.'
      : findable ? 'Your changes are kept here'
        : 'Your changes are kept here. Ask ' + who + ' for a new link or swap code'));
    if (hasComments()) c.appendChild(commentsRow());
    c.appendChild(offRow(host));
    const foot = el('div', 'cs-foot');
    foot.appendChild(btn('cs-stop', 'Leave', function () {
      if (C.watchOnly && C.watchOnly(pid)) { leaveWatching(pid, host); return; }
      U.leaveKeep(pid, function () { if (host) closeAny(); else closeCard(); });
    }));
    foot.appendChild(btn('cs-done accent', 'Done', function () { if (host) closeAny(); else closeCard(); }));
    c.appendChild(foot);
    return c;
  }
  const CODE_DOOR = 'the cog → Friends → Start sharing → Swap codes';
  const STEPS = ['Reading the swap code…', 'Connecting…', 'Checking the swap code…',
    'Waiting for them to let you in…', 'Downloading the project…'];
  let joinLink = null;
  U.join = function () {
    if (!U.labsOn()) return Promise.resolve(null);
    if (hj3On()) return Promise.resolve(drawJoinHJ3());
    return U.profile().then(function (p) {
      if (!p) return null;
      return drawJoin(p);
    });
  };

  function drawJoin(profile, opts) {
    const jo = opts || {};
    const c = openCard('collab-join', { label: 'Join a friend’s project' });
    c._onclose = function () {
      if (c._scan) { try { c._scan.stop(); } catch (e) {} c._scan = null; }
      if (joinLink) { try { joinLink.close(); } catch (e) {} joinLink = null; }
      if (joinFlow && joinFlow.cancel) joinFlow.cancel();
      if (jo.fromPending && !c._joined) putAwayPendingJoin();
    };
    c.appendChild(el('h2', 'fm-ask-title', 'Join a friend’s project'));
    const jb = bodyOf(c);
    const canScan = !C.signal.codesOnly() && !!(C.qr && C.qr.reader && (!C.qr.canRead || C.qr.canRead()));
    if (C.signal.codesOnly()) jb.appendChild(el('div', 'collab-sub', 'Swap codes only is on'));
    const fieldRow = el('div', 'cj-fieldrow');
    const input = el('input', 'fm-ask-input cj-code');
    input.type = 'text';
    input.spellcheck = false;
    input.autocapitalize = 'characters';
    input.placeholder = C.signal.codesOnly() ? 'Paste a swap code' : 'Link, short or swap code';
    input.setAttribute('aria-label', C.signal.codesOnly() ? 'Paste a swap code' : 'Link, short code or swap code');
    if (jo.prefill) input.value = jo.prefill;
    fieldRow.appendChild(input);
    fieldRow.appendChild(btn('cj-paste', 'Paste', function () {
      try {
        navigator.clipboard.readText().then(function (t) { input.value = t; }, function () {
          status.textContent = 'Paste it into the box yourself. This browser will not hand it over.';
          try { input.focus(); } catch (e) {}
        });
      } catch (e) { status.textContent = 'Paste it into the box yourself.'; }
    }));
    let scan = null;
    if (canScan) {
      const sb = btn('cj-scan', null, function () { if (scan) { scan.stop(); scan = null; return; } scan = openScanner(c, input, status, go, sb, function () { scan = null; }); });
      sb.setAttribute('aria-label', 'Scan a QR code');
      sb.title = 'Scan a QR code';
      sb.appendChild(scanIcon());
      fieldRow.appendChild(sb);
    }
    jb.appendChild(fieldRow);
    const status = el('div', 'cj-status');
    jb.appendChild(status);
    const back = el('div', 'cj-back hidden');
    const backCode = el('div', 'cs-code');
    back.appendChild(el('div', 'cs-steplabel', 'Now copy this swap code and send it back to them. They paste it in Step 2'));
    back.appendChild(backCode);
    back.appendChild(codeRow(btn('cs-copy', 'Copy swap code', function () { copyText(backCode.textContent); }), function () { return backCode.textContent; }));
    jb.appendChild(back);
    const sasBox = el('div', 'cj-sas hidden');
    jb.appendChild(sasBox);
    const acts = el('div', 'fm-ask-actions');
    acts.appendChild(btn('fm-ask-cancel', 'Cancel', function () { closeCard(); }));
    const go = btn('fm-ask-ok accent cj-go', 'Join', function () {
      go.disabled = true;
      joinAny(input.value, profile, status, back, backCode, go, sasBox);
    });
    acts.appendChild(go);
    c.appendChild(acts);
    if (jo.prefill && jo.fromPending) {
      status.textContent = 'Tap Join to connect to this project.';
      try { go.focus(); } catch (e) {}
    } else input.focus();
    return c;
  }
  function hj3On() {
    return !!(FM.newLook && FM.newLook.on && FM.newLook.on()) && (!!(FM.home && FM.home.isOpen && FM.home.isOpen()) || shrOn());
  }
  U._hj3On = hj3On;
  function drawJoinHJ3(opts) {
    const have = U.getProfile();
    const who = have || {};
    const c = drawJoin(who, opts);
    c._hj3Who = who;
    let phone = shrPhone(), sws = null;
    c.classList.add('cj-hj3');
    const title = c.querySelector(':scope > .fm-ask-title'), body = c.querySelector(':scope > .cj-body'), acts = c.querySelector(':scope > .fm-ask-actions');
    const cancel = acts && acts.querySelector('.fm-ask-cancel'), go = acts && acts.querySelector('.cj-go');
    if (!title || !body || !acts || !cancel || !go) return c;
    const head = el('div', 'cj-head');
    c.insertBefore(head, title);
    if (FM.sheetPull) FM.sheetPull(c, { can: function () { return c.classList.contains('cj-sheet'); }, close: function () { cancel.click(); } });
    const frame = function () {
      c.classList.toggle('cj-sheet', phone); c.classList.toggle('cj-pnl', !phone);
      c.querySelectorAll(':scope > .cj-grab, :scope > .cj-ptr, :scope > .cj-head > .cj-gap').forEach(function (k) { k.parentNode.removeChild(k); });
      const top = phone ? el('span', 'cj-grab') : shrPtr('cj-ptr');
      top.setAttribute('aria-hidden', 'true');
      c.insertBefore(top, head);
      if (phone) head.appendChild(cancel); else acts.insertBefore(cancel, acts.firstChild);
      head.appendChild(title);
      if (phone) head.appendChild(el('span', 'cj-gap'));
      const who = sws && sws.parentNode && c.querySelector('.cj-fold > .cj-who');
      if (who) { if (phone) who.parentNode.insertBefore(sws, who.nextSibling); else who.appendChild(sws); }
    };
    frame();
    const sub = body.querySelector(':scope > .collab-sub');
    if (sub && !C.signal.codesOnly()) sub.parentNode.removeChild(sub);
    const paste = body.querySelector('.cj-paste');
    if (paste) paste.insertBefore(shrSvg(SHR_IC.paste), paste.firstChild);
    if (!have) {
      const fold = el('div', 'cj-fold');
      fold.appendChild(el('div', 'cj-foldt', 'What should others see?'));
      const row = el('div', 'cj-who');
      const av = el('span', 'cj-av');
      av.setAttribute('aria-hidden', 'true');
      av.appendChild(shrSvg(SHR_IC.person));
      row.appendChild(av);
      const name = el('input', 'fm-ask-input cj-name');
      name.type = 'text';
      name.maxLength = (C.LIMITS && C.LIMITS.NAME) || 32;
      name.placeholder = 'Your name';
      name.autocomplete = 'off';
      name.setAttribute('aria-label', 'Your name');
      name.setAttribute('enterkeyhint', 'go');
      row.appendChild(name);
      let picked = suggestColor();
      av.style.background = picked;
      sws = el('div', 'collab-swatches cj-sws');
      sws.setAttribute('role', 'group');
      sws.setAttribute('aria-label', 'Your colour');
      PALETTE.forEach(function (hex) {
        const s = btn('collab-swatch cj-sw' + (hex === picked ? ' on' : ''), '', function () {
          picked = hex;
          av.style.background = hex;
          sws.querySelectorAll('.cj-sw').forEach(function (x) { const on = x === s; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        });
        s.style.background = hex;
        s.setAttribute('aria-label', 'Colour ' + hex);
        s.setAttribute('aria-pressed', hex === picked ? 'true' : 'false');
        sws.appendChild(s);
      });
      fold.appendChild(row);
      if (phone) fold.appendChild(sws); else row.appendChild(sws);
      const err = el('div', 'collab-err cj-err hidden');
      fold.appendChild(err);
      body.insertBefore(fold, body.querySelector(':scope > .cj-status'));
      c.addEventListener('click', function (e) {
        if (!(e.target === go || go.contains(e.target)) || go.disabled || !fold.isConnected) return;
        const p = U.setProfile(name.value, picked);
        if (!p) {
          e.stopPropagation();
          e.preventDefault();
          err.textContent = cleanName(name.value) ? 'Pick one of the colours.' : 'Type a name so people know who you are.';
          err.classList.remove('hidden');
          try { name.focus(); } catch (x) {}
          return;
        }
        err.classList.add('hidden');
        Object.assign(who, p);
      }, true);
      name.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopPropagation();
        go.click();
      });
      if (opts && opts.prefill && opts.fromPending) { try { name.focus(); } catch (x) {} }
    }
    let put = hj3Place(c, phone);
    const still = shrTurn(function () {
      if (phone === shrPhone()) return;
      put(); phone = !phone;
      c.classList.remove('cj-up', 'cj-mid');
      ['--cj-x', '--cj-y', '--cj-ox', '--cj-kb', 'max-height'].forEach(function (p) { c.style.removeProperty(p); });
      frame(); put = hj3Place(c, phone);
    });
    const was = c._onclose;
    c._onclose = function () { still(); put(); if (was) was(); };
    return c;
  }
  function hj3Place(c, phone) {
    const off = [];
    if (phone) {
      const vv = window.visualViewport;
      if (vv) {
        const lift = function () { c.style.setProperty('--cj-kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px'); };
        vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); lift();
        off.push(function () { vv.removeEventListener('resize', lift); vv.removeEventListener('scroll', lift); });
      }
    } else {
      const from = (FM.home && FM.home.isOpen && FM.home.isOpen() && !(FM.settings && FM.settings.isOpen && FM.settings.isOpen())) ? document.getElementById('hm-profile-btn') : null;
      const hang = function () {
        const r = shrShown(from) ? from.getBoundingClientRect() : null;
        c.style.maxHeight = '';
        const w = c.offsetWidth, h = c.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
        c.classList.remove('cj-up', 'cj-mid');
        let x, y, room, ox = w / 2;
        if (!r) { room = vh - 24; x = Math.max(12, Math.round((vw - w) / 2)); y = Math.max(12, Math.round((vh - Math.min(h, room)) / 2)); c.classList.add('cj-mid'); }
        else {
          const cx = r.left + r.width / 2, below = vh - r.bottom - 21, above = r.top - 21;
          const up = h > below && above > below;
          room = up ? above : below;
          x = Math.round(Math.min(Math.max(12, cx + 30 - w), vw - w - 12));
          y = Math.round(up ? r.top - 9 - Math.min(h, Math.max(160, room)) : r.bottom + 9);
          ox = Math.min(Math.max(20, cx - x), w - 20);
          if (up) c.classList.add('cj-up');
        }
        c.style.setProperty('--cj-x', x + 'px');
        c.style.setProperty('--cj-y', y + 'px');
        c.style.setProperty('--cj-ox', Math.round(ox) + 'px');
        c.style.maxHeight = Math.max(160, room) + 'px';
      };
      hang();
      window.addEventListener('resize', hang);
      const ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(function () { hang(); }) : null;
      if (ro) ro.observe(c);
      off.push(function () { window.removeEventListener('resize', hang); if (ro) ro.disconnect(); });
    }
    return function () { off.splice(0).forEach(function (f) { try { f(); } catch (e) {} }); };
  }
  U._camera = function () {
    const md = navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function') return Promise.reject({ why: 'no-camera' });
    return md.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  };
  function scanIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const sv = document.createElementNS(ns, 'svg');
    sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('width', '22'); sv.setAttribute('height', '22'); sv.setAttribute('aria-hidden', 'true');
    ['M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9', 'M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9', 'M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15', 'M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15', 'M7 12h10'].forEach(function (d) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round');
      sv.appendChild(p);
    });
    return sv;
  }
  function openScanner(card, input, status, go, button, onEnd) {
    const box = el('div', 'cj-scanner');
    const vid = el('video', 'cj-scanvid');
    vid.setAttribute('playsinline', ''); vid.muted = true; vid.autoplay = true;
    vid.setAttribute('aria-label', 'Camera view');
    const frame = el('div', 'cj-scanframe');
    box.appendChild(vid); box.appendChild(frame);
    const line = el('div', 'cj-scanline', 'Starting the camera…');
    box.appendChild(line);
    const row = card.querySelector('.cj-fieldrow');
    if (row && row.parentNode) row.parentNode.insertBefore(box, row.nextSibling); else card.appendChild(box);
    button.classList.add('on');
    button.setAttribute('aria-pressed', 'true');
    let stream = null, timer = null, stopped = false, reader = null, lastWrong = 0;
    const api = {
      stop: function () {
        if (stopped) return;
        stopped = true;
        clearTimeout(timer);
        if (stream) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
        try { vid.srcObject = null; } catch (e) {}
        if (box.parentNode) box.parentNode.removeChild(box);
        button.classList.remove('on');
        button.setAttribute('aria-pressed', 'false');
        if (card._scan === api) card._scan = null;
        if (onEnd) onEnd();
      },
      _stream: function () { return stream; }, _reader: function () { return reader; }
    };
    card._scan = api;
    function fail(text) {
      api.stop();
      status.textContent = text;
    }
    function tick() {
      if (stopped) return;
      Promise.resolve(vid.readyState >= 2 ? reader.read(vid) : null).then(function (text) {
        if (stopped) return;
        if (text != null) {
          const k = C.signal.classify(text);
          if (k && (k.kind === 'link' || k.kind === 'code')) {
            input.value = String(text).trim();
            api.stop();
            status.textContent = 'Found an invite: tap Join to connect.';
            go.disabled = false;
            try { go.focus(); } catch (e) {}
            return;
          }
          const t = Date.now();
          if (t - lastWrong > 2500) { lastWrong = t; line.textContent = 'That QR code isn’t a FreeMotion invite. Keep looking.'; }
        }
        timer = setTimeout(tick, 220);
      });
    }
    C.qr.reader().then(function (r) {
      if (stopped) return null;
      reader = r;
      line.textContent = 'Starting the camera…';
      return U._camera();
    }).then(function (st) {
      if (!st) return;
      if (stopped) { try { st.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} return; }
      stream = st;
      vid.srcObject = stream;
      const pl = vid.play && vid.play();
      if (pl && pl.catch) pl.catch(function () {});
      line.textContent = 'Point the camera at the QR code on their screen.';
      tick();
    }, function (e) {
      if (stopped) return;
      const why = e && (e.why || e.name);
      if (why === 'NotAllowedError' || why === 'SecurityError') fail('The camera is turned off for FreeMotion: allow it in your browser’s settings, or paste the link instead.');
      else if (why === 'no-camera' || why === 'NotFoundError' || why === 'OverconstrainedError') fail('This device has no camera FreeMotion can use. Paste the link instead.');
      else if (e instanceof Error && /not pinned/.test(e.message)) fail('This browser can’t read QR codes here yet. Open the link with your camera app, or paste it instead.');
      else if (e instanceof Error && /jsQR/.test(e.message)) fail('The QR reader could not be downloaded. Check the connection, or paste the link instead.');
      else fail('The camera could not start. Paste the link instead.');
    });
    return api;
  }
  const RELAY_NAMES = { pjs: 'PeerJS', mqtt1: 'EMQX', mqtt2: 'HiveMQ' };
  U._connOpts = null;
  U.testConnection = function (opts) {
    const o = Object.assign({}, U._connOpts || {}, opts || {});
    const LIM = C.LIMITS || {};
    const S = C.signal;
    const out = { at: new Date().toISOString(), relays: [], relayGate: null, stun: null, direct: null };
    const relayP = new Promise(function (resolve) {
      const gate = S.relayGate();
      if (!gate.ok) { out.relayGate = gate.why; resolve(); return; }
      S.linkKeys(S.newRoom()).then(function (keys) {
        const t0 = Date.now();
        const upAt = Object.create(null);
        const rv = S.Rendezvous({ role: 'guest', rooms: [{ kind: 'link', keys: keys }] });
        const wait = o.relayWait || LIM.RELAY_UP || 8000;
        let done = false;
        function finish() {
          if (done) return;
          done = true;
          clearInterval(poll);
          const st = rv.state();
          out.relays = st.drivers.map(function (d) { return { name: d.name, label: RELAY_NAMES[d.name] || d.name, up: d.state === 'up', ms: upAt[d.name] == null ? null : upAt[d.name], why: d.state === 'up' ? null : (d.why || (d.state === 'connecting' ? 'timeout' : d.state)) }; });
          try { rv.stop(); } catch (e) {}
          resolve();
        }
        const poll = setInterval(function () {
          const st = rv.state();
          st.drivers.forEach(function (d) { if (d.state === 'up' && upAt[d.name] == null) upAt[d.name] = Date.now() - t0; });
          if (st.drivers.every(function (d) { return d.state === 'up'; }) || Date.now() - t0 >= wait) finish();
        }, 100);
        rv.start();
      }, function () { out.relayGate = 'crypto'; resolve(); });
    });
    const stunP = new Promise(function (resolve) {
      const servers = S.codesOnly() ? [] : (o.iceServers || S.iceServers());
      if (!servers.length) {
        out.stun = { skipped: S.codesOnly() ? 'codes-only' : ((function () { try { return navigator.onLine === false; } catch (e) { return false; } })() ? 'offline' : 'not-allowed') };
        resolve(); return;
      }
      const PC = o.stunPC || window.RTCPeerConnection;
      let pc = null;
      try { pc = new PC({ iceServers: servers }); } catch (e) { out.stun = { error: String(e && e.message || e) }; resolve(); return; }
      const types = Object.create(null);
      let n = 0, finished = false;
      function done() {
        if (finished) return;
        finished = true;
        clearTimeout(t);
        out.stun = { types: Object.assign({}, types), n: n, srflx: !!types.srflx, servers: servers.map(function (x) { return x.urls; }) };
        try { pc.close(); } catch (e) {}
        resolve();
      }
      pc.onicecandidate = function (e) {
        if (!e || !e.candidate) { done(); return; }
        const m = / typ ([a-z]+)/.exec(e.candidate.candidate || '');
        const k = m ? m[1] : 'other';
        types[k] = (types[k] || 0) + 1; n++;
      };
      pc.onicegatheringstatechange = function () { if (pc.iceGatheringState === 'complete') done(); };
      const t = setTimeout(done, o.stunWait || Math.max(LIM.ICE_GATHER || 3000, 4000));
      try { pc.createDataChannel('probe'); } catch (e) {}
      pc.createOffer().then(function (d) { return pc.setLocalDescription(d); }).catch(function (e) { out.stun = { error: String(e && e.message || e) }; finished = true; clearTimeout(t); try { pc.close(); } catch (x) {} resolve(); });
    });
    const directP = new Promise(function (resolve) {
      if (typeof RTCPeerConnection === 'undefined') { out.direct = { ok: false, why: 'This browser has no WebRTC' }; resolve(); return; }
      let a = null, b = null;
      const t0 = Date.now();
      function end(res) { try { a && a.close(); } catch (e) {} try { b && b.close(); } catch (e) {} out.direct = res; resolve(); }
      const guard = setTimeout(function () { end({ ok: false, why: 'timeout' }); }, o.directWait || 15000);
      try { a = C.link.RtcLink({ self: 'a', peer: 'b' }); b = C.link.RtcLink({ self: 'b', peer: 'a' }); }
      catch (e) { clearTimeout(guard); end({ ok: false, why: String(e && e.message || e) }); return; }
      let offer = null, answer = null;
      a.createOffer().then(function (c) { offer = c; return b.acceptOffer(c); })
        .then(function (c) { answer = c; return a.acceptAnswer(c); })
        .then(function () { return Promise.all([a.opened, b.opened]); })
        .then(function () {
          const up = Date.now() - t0;
          const size = o.bytes || 2 * 1024 * 1024;
          const buf = new Uint8Array(size);
          for (let i = 0; i < size; i += 4096) buf[i] = i & 255;
          const t1 = performance.now();
          b.onmessage = function (ch, msg) {
            if (ch !== 'bulk') return;
            const ms = Math.max(1, performance.now() - t1);
            clearTimeout(guard);
            const got = msg && msg.byteLength;
            end({ ok: got === size, why: got === size ? null : 'the test message arrived short (' + got + ' of ' + size + ' bytes)',
              connectMs: up, bytes: size, ms: Math.round(ms), mbps: Math.round(size / 1048576 / (ms / 1000) * 10) / 10,
              maxMessageSize: (a.pc.sctp && a.pc.sctp.maxMessageSize) || null,
              sdpBytes: (a.pc.localDescription && a.pc.localDescription.sdp || '').length, offerCode: (offer || '').length, answerCode: (answer || '').length });
          };
          a.send('bulk', buf.buffer);
        })
        .catch(function (e) { clearTimeout(guard); end({ ok: false, why: (e && (e.why || e.message)) || String(e) }); });
    });
    return Promise.all([relayP, stunP, directP]).then(function () {
      out.lines = connLines(out);
      out.report = connReport(out);
      try { localStorage.setItem('fm.lastConnReport', out.report); } catch (e) {}
      return out;
    });
  };
  function connLines(r) {
    const L = [];
    if (r.relayGate === 'codes-only') L.push({ st: 'skip', text: 'Links: off. Swap codes only is on, so nothing was tried.' });
    else if (r.relayGate) L.push({ st: 'skip', text: 'Links: not tried here (' + (r.relayGate === 'loopback' ? 'a test copy of the app' : r.relayGate) + ').' });
    else if (r.relays.some(function (x) { return x.up; })) L.push({ st: 'ok', text: 'Links work on this network' });
    else L.push({ st: 'no', text: 'Links don’t work on this network. Swap codes instead.' });
    const st = r.stun || {};
    if (st.skipped) L.push({ st: 'skip', text: 'Friends on other networks: not checked (' + (st.skipped === 'codes-only' ? 'Swap codes only is on' : st.skipped === 'offline' ? 'this device is offline' : 'a test copy of the app') + ').' });
    else if (st.error) L.push({ st: 'no', text: 'Friends on other networks: couldn’t check. See the report below.' });
    else if (st.srflx) L.push({ st: 'ok', text: 'Friends on other networks can usually reach you' });
    else L.push({ st: 'no', text: 'Friends on other networks may not reach you. Put both devices on the same Wi-Fi, or turn off mobile data.' });
    const d = r.direct || {};
    if (d.ok) L.push({ st: 'ok', text: 'Live editing works on this device' });
    else L.push({ st: 'no', text: 'Live editing doesn’t start on this device. The report below says why.' });
    return L;
  }
  function connReport(r) {
    const lines = ['FreeMotion connection test · ' + r.at];
    lines.push('storage persisted: ' + (FM.storagePersisted == null ? 'unknown' : FM.storagePersisted));
    if (r.relayGate) lines.push('relays: not tried (' + r.relayGate + ')');
    else lines.push('relays: ' + r.relays.map(function (x) { return x.label + ' ' + (x.up ? 'up ' + x.ms + ' ms' : 'down (' + x.why + ')'); }).join(', '));
    const st = r.stun || {};
    if (st.skipped) lines.push('stun: not tried (' + st.skipped + ')');
    else if (st.error) lines.push('stun: error ' + st.error);
    else lines.push('stun: ' + st.n + ' candidates, ' + Object.keys(st.types || {}).map(function (k) { return k + ' ' + st.types[k]; }).join(', ') + (st.srflx ? '' : ' (no srflx)'));
    const d = r.direct || {};
    if (d.ok) lines.push('webrtc: connected in ' + d.connectMs + ' ms · maxMessageSize ' + d.maxMessageSize + ' · offer SDP ' + d.sdpBytes + ' bytes · codes ' + d.offerCode + '/' + d.answerCode + ' chars · ' + (d.bytes / 1048576) + ' MB in ' + d.ms + ' ms = ' + d.mbps + ' MB/s');
    else lines.push('webrtc: failed (' + d.why + ')');
    try { lines.push('device: ' + navigator.userAgent); } catch (e) {}
    return lines.join('\n');
  }
  function joinAny(text, profile, status, back, backCode, go, sasBox) {
    const k = C.signal.classify(text);
    if (!k) { status.textContent = 'That doesn’t look like a link, a short code or a swap code.'; go.disabled = false; return; }
    if (k.kind === 'conn') return guestJoin(k.code, profile, status, back, backCode, go, sasBox);
    return relayJoin(k, profile, status, go, sasBox);
  }

  function showSas(box, sas, soft) {
    if (!box) return;
    box.textContent = '';
    if (!sas) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (soft) {
      const line = el('div', 'collab-sub cj-softsas');
      line.appendChild(document.createTextNode('If they ask, your screen shows '));
      line.appendChild(el('b', null, sas));
      box.appendChild(line);
      return;
    }
    box.appendChild(el('div', 'cs-steplabel', 'Check you both see the same 5 characters'));
    box.appendChild(el('div', 'cs-sas', sas));
    box.appendChild(el('div', 'collab-sub', 'Read them out to them. If theirs are different, they\u2019ll tap They don\u2019t match. Someone else might be trying to get in.'));
  }
  function standDownEnded() {
    const s = C.session;
    if (!s || s.isOwner || !s.ended) return false;
    try { C.detach(); } catch (e) {}
    return true;
  }
  function relayJoin(target, profile, status, go, sasBox) {
    if (C.signal.codesOnly()) {
      status.textContent = 'Swap codes only is on in Settings → Work with friends, so links and short codes can’t connect. Ask them to swap codes with you, or turn Swap codes only off.';
      go.disabled = false;
      return null;
    }
    standDownEnded();
    if (C.session) { status.textContent = C.session.isOwner ? 'You’re sharing a project right now. Stop sharing it first.' : 'You’re already in a friend’s project. Leave it first.'; go.disabled = false; return null; }
    if (joinFlow && joinFlow.cancel) joinFlow.cancel();
    const LIM = C.LIMITS || {};
    const J = joinFlow = { target: target, stopped: false, rv: null, attempt: null, timer: null, started: Date.now(), tries: 0, step: null, room: null };
    joinBusy++;
    let hostLabel = 'them';
    status.textContent = 'Finding the project…';
    function stop() {
      if (J.stopped) return;
      J.stopped = true;
      joinBusy = Math.max(0, joinBusy - 1);
      clearTimeout(J.timer);
      if (J.attempt) { const a = J.attempt; J.attempt = null; a.cancel(); }
      if (J.rv) { try { J.rv.stop(); } catch (e) {} }
      if (joinFlow === J) joinFlow = null;
      unwatchDocIfIdle();
    }
    J.cancel = stop;
    function fail(e) {
      if (J.stopped && !(e && e.after)) return;
      stop();
      showSas(sasBox, null);
      status.textContent = '';
      status.appendChild(document.createTextNode(relayError(Object.assign({ kind: target.kind }, e || {}), hostLabel)));
      const why = e && e.why;
      if (why === 'relays') status.appendChild(el('div', 'collab-sub cj-althint', 'Ask them to tap ' + CODE_DOOR + ', then paste the swap code they send you here.'));
      if (why === 'guest-older') status.appendChild(btn('cj-alt accent', 'Update', function () { U.updateNow(target.kind === 'code' ? { c: target.code } : (target.j || null)); }));
      go.disabled = false;
    }
    function attempt() {
      if (J.stopped || J.joined || J.attempt || !J.rv) return;
      J.tries++;
      J.step = 'offer';
      const a = J.attempt = C.signal.dial({
        rv: J.rv, room: J.room, key: J.room.keys.auth, mode: target.kind, nm: profile.name, cl: profile.color,
        onStep: function (st, ans) {
          if (J.stopped || J.attempt !== a) return;
          J.step = st;
          if (ans && ans.nm) hostLabel = cleanName(ans.nm) || hostLabel;
          if (st === 'connecting') status.textContent = hostLabel !== 'them' ? 'Connecting to ' + hostLabel + '…' : 'Connecting…';
          if (st === 'auth') status.textContent = 'Checking the invite…';
        }
      });
      a.then(function (res) {
        if (J.attempt !== a || J.stopped) { try { res.link.close(); } catch (e) {} return; }
        J.attempt = null;
        joined(res);
      }, function (e) {
        if (J.attempt !== a || J.stopped) return;
        J.attempt = null;
        const why = (e && e.why) || '';
        const unproven = why === 'auth' || (e && e.deny && !e.proven);
        if (unproven) J.lastDeny = why;
        const retry = unproven || why === 'no-answer' || why === 'timeout' || why === 'ice' || why === 'closed' || why === 'cancelled';
        if (!retry) return fail(e);
        if (Date.now() - J.started > (LIM.RETRY_FAST_FOR || 120000)) return fail({ why: J.lastDeny || (why === 'ice' ? 'ice' : 'no-host') });
        const theirs = hostLabel !== 'them' ? hostLabel + '’s device' : 'their device';
        status.textContent = why === 'ice' || why === 'timeout'
          ? 'Couldn’t connect directly yet. Trying again…'
          : 'Waiting for ' + theirs + ' to answer. Keep this open' + (target.kind === 'code' ? ', and check the short code is right.' : '…');
        J.timer = setTimeout(attempt, LIM.RETRY_FAST || 3000);
      });
    }
    J.kick = function () {
      if (J.stopped || J.joined || !J.rv) return;
      J.rv.kick();
      if (J.attempt) {
        if (J.step !== 'offer' && J.step !== 'offered') return;
        const a = J.attempt; J.attempt = null; a.cancel();
      }
      clearTimeout(J.timer);
      attempt();
    };
    function joined(res) {
      J.joined = true;
      const h = (res.auth && res.auth.host) || {};
      hostLabel = cleanName(res.host && res.host.nm) || cleanName(h.nm) || hostLabel;
      status.textContent = 'Waiting for ' + hostLabel + ' to let you in…';
      showSas(sasBox, res.auth && res.auth.sas, true);
      joinLink = res.link;
      if (J.rv) { try { J.rv.stop(); } catch (e) {} }
      const me = U.getProfile() || profile;
      const joinOpts = {
        cancelled: function () { return J.stopped; },
        link: res.link, role: 'editor', name: me.name, color: me.color, mk: me.mk || undefined,
        dev: isPhoneNow() ? 'phone' : 'pc', app: C.signal.appVersion(), onConflict: 'refuse',
        sid: target.sid || (typeof h.sid === 'string' ? h.sid : null), sk: target.sk || null,
        code: target.kind === 'code' ? target.code : null,
        hostName: hostLabel, hostColor: cleanColor(res.host && res.host.cl) || cleanColor(h.cl) || null
      };
      function done(r) {
        if (J.stopped) return r;
        if (joinLink === res.link) joinLink = null;
        stop();
        clearPendingJoin();
        const s = C.session;
        if (s && !s.isOwner && s.setLiveness) s.setLiveness(true);
        if (s && !s.isOwner && s.gpid) takeLock(guestLock(s.gpid));
        showSas(sasBox, null);
        U.syncBanner();
        if (card) card._joined = true;
        closeCard();
        showEditor();
        if (s && s.online && !s.ended) toastTillTap('You’re in: this copy stays in sync with ' + hostLabel);
        return r;
      }
      function lateFail(e) {
        try { res.link.close(); } catch (x) {}
        if (joinLink === res.link) joinLink = null;
        if (J.stopped) return;
        fail(Object.assign({ after: true }, e || {}));
      }
      C.join(joinOpts).then(done, function (e) {
        if (!J.stopped && e && e.why === 'same-device') { return sameDeviceChoice(e, status, joinOpts, done, lateFail); }
        lateFail(e);
      });
    }
    const keysP = target.kind === 'link' ? C.signal.linkKeys(target) : C.signal.codeKeys(target.code);
    keysP.then(function (keys) {
      if (J.stopped) return;
      J.room = { kind: target.kind, keys: keys };
      J.rv = C.signal.Rendezvous({ role: 'guest', rooms: [J.room], onHere: function () { J.kick(); } });
      J.rv.start();
      watchDoc();
      return J.rv.ready(LIM.RELAY_UP || 8000).then(attempt, function (e) { fail({ why: 'relays', refused: e && e.refused }); });
    }, function (e) { fail(e && e.why ? e : { why: 'bad-link' }); });
    return J;
  }
  function showEditor() {
    try { if (FM.home && FM.home.isOpen && FM.home.isOpen()) FM.home.close(); } catch (e) {}
  }
  let tillTapOff = null;
  function toastTillTap(msg) {
    if (!FM.toast) return;
    if (tillTapOff) tillTapOff();
    FM.toast(msg, 0);
    const t = document.getElementById('toast');
    const off = function () {
      if (tillTapOff === off) tillTapOff = null;
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', off, true);
      if (t && t.textContent === msg && !t.classList.contains('hidden') && FM.hideToast) FM.hideToast();
    };
    tillTapOff = off;
    setTimeout(function () {
      if (tillTapOff !== off) return;
      document.addEventListener('pointerdown', off, true);
      document.addEventListener('keydown', off, true);
    }, 0);
  }
  U._toastTillTap = toastTillTap;
  function sameDeviceChoice(e, status, joinOpts, done, fail) {
    status.textContent = '';
    const name = cleanName(e && e.name);
    status.appendChild(el('div', 'cj-clash', 'You already have this project on this device' + (name ? ' (\u201c' + name + '\u201d)' : '') + '. Which copy do you want?'));
    const row = el('div', 'cj-clashacts');
    function pick(mode) {
      status.textContent = STEPS[4];
      C.join(Object.assign({}, joinOpts, { onConflict: mode })).then(done, fail);
    }
    row.appendChild(btn('cj-clashbtn', 'Keep mine, join fresh', function () { pick('keepFirst'); }));
    row.appendChild(btn('cj-clashbtn accent', 'Replace my copy', function () { pick('replace'); }));
    status.appendChild(row);
  }

  function guestJoin(code, profile, status, back, backCode, go, sasBox) {
    if (!C.signal.isConnCode(code)) {
      status.textContent = 'That doesn’t look like a swap code. It starts with FM1.';
      go.disabled = false;
      return;
    }
    status.textContent = STEPS[0];
    let link;
    try { link = C.link.RtcLink({ self: 'guest', peer: 'host' }); }
    catch (e) { status.textContent = 'This browser cannot make a direct connection.'; go.disabled = false; return; }
    joinLink = link;
    let joinOpts = null;

    function done() {
      status.textContent = STEPS[4];
      joinLink = null;
      const s = C.session;
      if (s && !s.isOwner && s.gpid) takeLock(guestLock(s.gpid));
      if (s && !s.isOwner && s.setLiveness) s.setLiveness(true);
      showSas(sasBox, null);
      U.syncBanner();
      if (card) card._joined = true;
      closeCard();
      showEditor();
      toastTillTap('You’re in: this copy stays in sync');
    }
    function fail(e) {
      try { link.close(); } catch (x) {}
      if (joinLink === link) joinLink = null;
      showSas(sasBox, null);
      back.classList.add('hidden');
      backCode.textContent = '';
      status.textContent = joinError(e, joinOpts && joinOpts.hostName);
      if (e && e.why === 'guest-older') status.appendChild(btn('cj-alt accent', 'Update', function () { U.updateNow(); }));
      go.disabled = false;
    }

    link.acceptOffer(code).then(function (answer) {
      backCode.textContent = answer;
      back.classList.remove('hidden');
      enableShare(back);
      status.textContent = 'Waiting for them to paste your swap code…';
      return answeredWithin(link, function () { status.textContent = STEPS[1]; }, function (lost) {
        status.textContent = lost ? LOST_TOUCH : 'Waiting for them to paste your swap code…';
      });
    }).then(function () {
      status.textContent = STEPS[2];
      return C.signal.handshake(link, {
        side: 'guest', key: link.mk, mode: 'conn',
        fpLocal: link.fpLocal, fpRemote: link.fpRemote
      });
    }).then(function (res) {
      status.textContent = STEPS[3];
      const h = (res && res.host) || {};
      showSas(sasBox, res && res.sas);
      joinOpts = {
        link: link, role: 'editor', name: profile.name, color: profile.color, onConflict: 'refuse',
        sid: h.sid || null, hostName: cleanName(h.nm) || 'them', hostColor: cleanColor(h.cl) || null
      };
      return C.join(joinOpts);
    }).then(done, function (e) {
      if (e && e.why === 'same-device' && joinOpts) return sameDeviceChoice(e, status, joinOpts, done, fail);
      fail(e);
    });
  }

  function joinError(e, host) {
    const why = (e && e.why) || '';
    if (why === 'host-older' || why === 'guest-older') return versionLine(why === 'guest-older', host, ', then swap codes again.');
    if (why === 'bad-code') return 'That swap code did not read. Check you pasted all of it.';
    if (why === 'auth') return 'That swap code didn’t check out. Ask them for a fresh one.';
    if (why === 'denied' || why === 'refused') return 'They did not let you in.';
    if (why === 'same-device') return 'You already have this project on this device.';
    if (why === 'no-candidates') return 'That swap code has no way to connect on this network. Ask for a fresh one on Wi-Fi.';
    if (why === 'no-room') return 'Not enough room on this device. Delete a project and try again.';
    if (why === 'timeout' || why === 'expired') return 'Your swap code timed out. Ask them for a fresh one.';
    if (why === 'closed') return 'The connection dropped while you were waiting. Ask for a fresh swap code and try again.';
    if (why === 'here-busy') return HERE_BUSY + ' Close it there or wait a moment, then swap codes again.';
    return 'Could not join. Ask for a fresh swap code.';
  }
  const HERE_BUSY = 'A project on this device is open in another FreeMotion window, or is still being saved.';
  function relayError(e, host) {
    const why = (e && e.why) || '';
    const who = host && host !== 'them' ? host : '';
    const whose = who ? who + '’s' : 'Their';
    if (why === 'relays') return 'Your link can’t get through on this network.';
    if (why === 'no-host') return e.kind === 'code'
      ? whose + ' device isn’t answering. Check the short code: it works for ' + Math.round(codeTtlMs() / 60000) + ' minutes, or ask them to open the project in FreeMotion, then try again.'
      : whose + ' device isn’t answering. If they reset the link or removed someone, the old link stopped working. Ask ' + (who || 'them') + ' for the new one. Otherwise ask them to open the project in FreeMotion, then try again.';
    if (why === 'ice') return 'Couldn’t connect directly. Put both devices on the same Wi-Fi, or turn off mobile data.';
    if (why === 'auth' || why === 'bad-link' || why === 'bad-code') return 'This invite no longer works. Ask ' + (who || 'them') + ' for a new link.';
    if (why === 'declined' || why === 'denied' || why === 'refused') return (who || 'They') + ' didn’t let you in.';
    if (why === 'full') return 'This project is full. Ask ' + (who || 'them') + ' to make room.';
    if (why === 'removed') return (who || 'The owner') + ' removed you from this project.';
    if (why === 'ended') return (who || 'They') + ' stopped sharing that project.';
    if (why === 'paused') return (who || 'They') + ' switched to another project before letting you in. Try again once they’re back on it.';
    if (why === 'closed') return 'The connection dropped while you were waiting. Tap Join to try again.';
    if (why === 'host-older' || why === 'guest-older') return versionLine(why === 'guest-older', who, ', then tap Join.');
    if (why === 'same-device') return 'You already have this project on this device.';
    if (why === 'no-room') return 'Not enough room on this device. Delete a project and try again.';
    if (why === 'timeout') return (who || 'They') + ' didn’t answer. Try again.';
    if (why === 'here-busy') return HERE_BUSY + ' Close it there or wait a moment, then tap Join again.';
    return 'Could not join. Try again.';
  }

  U._relayError = relayError;
  U._joinError = joinError;
  let knockWait = null;
  U._knockWait = function (ms) { knockWait = (ms == null ? null : ms); return knockWait; };
  U.knock = function (info) {
    let entry = null;
    const p = new Promise(function (resolve) {
      entry = { info: info || {}, resolve: resolve, done: false };
      knockQueue.push(entry);
      pumpKnock();
    });
    p.cancel = function (why) { cancelKnock(entry, why || 'gone'); };
    return p;
  };
  function cancelKnock(k, why) {
    if (!k || k.done) return;
    const i = knockQueue.indexOf(k);
    if (i >= 0) { knockQueue.splice(i, 1); k.done = true; k.resolve(why); return; }
    if (pendingKnock === k && k.answer) k.answer(why);
  }
  function cancelKnocks(why) {
    knockQueue.splice(0).forEach(function (k) { if (!k.done) { k.done = true; k.resolve(why); } });
    if (pendingKnock && pendingKnock.answer) pendingKnock.answer(why);
  }
  U._knocks = function () { return knockQueue.length + (pendingKnock ? 1 : 0); };
  function pumpKnock() {
    if (pendingKnock || !knockQueue.length) return;
    const k = pendingKnock = knockQueue.shift();
    const host = el('div', 'collab-knock');
    host.id = 'collab-knock';
    host.setAttribute('role', 'alertdialog');
    const asking = k.info.kind === 'ask';
    if (asking) host.classList.add('ck-ask');
    const who = (cleanName(k.info.name) || 'Someone') + (k.info.dev ? ' (' + cleanName(k.info.dev) + ')' : '');
    const sp = C.session && C.session.isOwner ? (C.session.pid || currentPid()) : currentPid();
    host.appendChild(el('div', 'ck-text', asking ? who + ' asks to edit “' + nameOfPid(sp) + '”.' : who + ' wants to join “' + nameOfPid(sp) + '” as ' + labelFor(k.info.role) + '.'));
    if (asking) host.appendChild(el('div', 'ck-sas ck-what', 'Allow makes ' + (cleanName(k.info.name) || 'them') + ' an Editor: they can change anything.'));
    if (typeof k.info.sas === 'string' && /^[0-9A-Z]{5}$/.test(k.info.sas)) {
      const line = el('div', 'ck-sas');
      line.appendChild(document.createTextNode('Their screen shows '));
      line.appendChild(el('b', null, k.info.sas));
      line.appendChild(document.createTextNode(k.info.via === 'code' ? ' · came in with the short code' : ''));
      host.appendChild(line);
    }
    const wait = knockWait != null ? knockWait : ((C.LIMITS && C.LIMITS.KNOCK_TIMEOUT) || 120000);
    const mins = Math.round(wait / 60000);
    const span = wait >= 60000 ? mins + (mins === 1 ? ' minute' : ' minutes') : Math.max(1, Math.round(wait / 1000)) + ' seconds';
    host.appendChild(el('div', 'ck-limit', 'No answer in ' + span + (asking ? ' turns it down.' : ' turns them away.')));
    const bar = el('div', 'ck-bar'), fill = el('i');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(fill);
    host.appendChild(bar);
    const acts = el('div', 'ck-acts');
    acts.appendChild(btn('ck-no', asking ? 'Not now' : 'Don’t allow', function () { answer(false); }));
    acts.appendChild(btn('ck-yes accent', asking ? 'Allow' : 'Let in', function () { answer(true); }));
    host.appendChild(acts);
    document.body.appendChild(host);
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still && fill.animate) { try { fill.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: wait, easing: 'linear', fill: 'forwards' }); } catch (e) {} }
    const t = setTimeout(function () {
      shareNote = (cleanName(k.info.name) || 'Someone') + (asking ? ' asked to edit and got no answer. They can ask again.' : ' asked to join and was not let in. The request timed out.');
      const said = shareNote;
      answer(asking ? 'timeout' : false);
      redrawShare();
      if (!panelRoot() && FM.toast) FM.toast(said, 3600);
    }, wait);
    function answer(yes) {
      if (k.done) return;
      k.done = true;
      clearTimeout(t);
      if (host.parentNode) host.parentNode.removeChild(host);
      if (pendingKnock === k) pendingKnock = null;
      k.resolve(yes);
      pumpKnock();
    }
    k.answer = answer;
  }
  const askCards = Object.create(null);
  U.onAsk = function (mid, info) {
    const s = C.session;
    if (!installed || !s || !s.isOwner) return false;
    const name = cleanName(info && info.name) || 'Someone';
    const k = U.knock({ kind: 'ask', name: name, role: info && info.role });
    askCards[mid] = k;
    k.then(function (ans) {
      if (askCards[mid] === k) delete askCards[mid];
      if (C.session !== s) return;
      if (ans !== true) { s.answerAsk(mid, ans === false ? 'no' : ans === 'timeout' ? 'timeout' : 'gone'); return; }
      const m = s.host && s.host.members[mid];
      if (!m || (m.role !== 'viewer' && m.role !== 'commenter')) { s.answerAsk(mid, 'gone'); return; }
      s.answerAsk(mid, 'yes');
      s.setPeerRole(mid, 'editor'); noteRole(mid, 'editor'); redrawShare();
      if (FM.toast) FM.toast(name + ' can edit now', 2400);
    });
    return true;
  };
  U.onAskCancel = function (mid) {
    const k = askCards[mid];
    if (!k) return;
    delete askCards[mid];
    k.cancel('gone');
  };
  let askState = null, askTimer = null;
  function askFor(s) { return askState && askState.s === s ? askState : null; }
  function setAsk(st) {
    askState = st;
    if (askTimer) { clearTimeout(askTimer); askTimer = null; }
    if (!st) return;
    askTimer = setTimeout(function () {
      askTimer = null;
      if (askState !== st) return;
      askState = null;
      U.syncBanner();
    }, Math.max(0, st.until - Date.now()) + 50);
  }
  function askWaiting(s) { const a = askFor(s); return !!a && (a.state === 'open' || Date.now() < a.until); }
  function ownerWord(s, cap) {
    const n = cleanName(s && s.hostName) || cleanName(s && cardOf(s.gpid) && cardOf(s.gpid).collab && cardOf(s.gpid).collab.hostName);
    return n || (cap ? 'The owner' : 'the owner');
  }
  function roleLead(s) { return s.role === 'viewer' ? 'View only' : 'Comments only'; }
  function askBanner(s, short) {
    const lead = roleLead(s);
    const a = askFor(s);
    const brief = short && ownerWord(s).length > 12;
    if (a && a.state === 'open') return U.banner(lead + ' · ' + (brief ? 'asked · waiting' : short ? 'asked ' + ownerWord(s) : 'you asked ' + ownerWord(s) + ' to let you edit'));
    if (a && a.state === 'cool' && Date.now() < a.until) return U.banner(lead + ' · ' + (brief ? 'not now · ask again later' : ownerWord(s, true) + ' said not now'));
    return U.banner(lead, { action: 'Ask to edit', onAction: function () { U.askEdit(); } });
  }
  U.askEdit = function () {
    const s = C.session;
    if (!installed || !s || s.isOwner || !C.active || s.ended) return false;
    if (s.role !== 'viewer' && s.role !== 'commenter') return false;
    if (askWaiting(s)) return false;
    if (!s.askEdit || !s.askEdit()) {
      if (FM.toast) FM.toast('Not connected to ' + ownerWord(s) + ' right now. Ask again once you’re back', 3000);
      return false;
    }
    const wait = (C.LIMITS && C.LIMITS.KNOCK_TIMEOUT) || 120000;
    setAsk({ s: s, state: 'open', until: Date.now() + wait + 30000 });
    if (FM.toast) FM.toast('Asked ' + ownerWord(s) + ' to let you edit', 2600);
    U.syncBanner();
    return true;
  };
  U.onAskAnswer = function (how) {
    const s = C.session;
    if (!s || s.isOwner) return;
    const a = askFor(s);
    if (!a || a.state !== 'open') return;
    if (how === 'timeout') {
      setAsk(null);
      if (FM.toast) FM.toast(ownerWord(s, true) + ' didn’t answer. You can ask again', 3000);
    } else {
      setAsk({ s: s, state: 'cool', until: Date.now() + ((C.LIMITS && C.LIMITS.ASK_COOLDOWN) || 120000) });
      if (FM.toast) FM.toast(ownerWord(s, true) + ' said not now', 3000);
    }
    U.syncBanner();
  };
  U._askState = function () { return askState; };
  U.banner = function (text, opts) {
    const o = opts || {};
    if (!text) return U.hideBanner();
    if (!bannerEl) {
      bannerEl = el('div', 'collab-banner');
      bannerEl.id = 'collab-banner';
      bannerEl.setAttribute('role', 'status');
      const stage = document.getElementById('stage') || document.body;
      stage.appendChild(bannerEl);
    }
    bannerEl.textContent = '';
    bannerEl.appendChild(el('span', 'cb-text', text));
    bannerEl.classList.toggle('warn', !!o.warn);
    bannerEl.classList.toggle('has-x', typeof o.onClose === 'function');
    bannerEl.classList.toggle('has-act', typeof o.onAction === 'function');
    if (typeof o.onAction === 'function') {
      bannerEl.appendChild(btn('cb-act', o.action || 'OK', function (e) { e.stopPropagation(); o.onAction(); }));
    }
    if (typeof o.onClose === 'function') {
      const x = btn('cb-x', '\u00d7', function (e) { e.stopPropagation(); o.onClose(); });
      x.setAttribute('aria-label', o.closeLabel || 'Close');
      if (FM.drawnX) FM.drawnX(x, 18);
      bannerEl.appendChild(x);
    }
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    if (o.ms) bannerTimer = setTimeout(U.hideBanner, o.ms);
    U.placeBanner();
    const act = o.actionShort && bannerEl.querySelector('.cb-act'), tx = bannerEl.querySelector('.cb-text');
    if (act && tx.scrollWidth > tx.clientWidth + 1) { act.textContent = o.actionShort; U.placeBanner(); }
    return bannerEl;
  };
  U.placeBanner = function () {
    placeLive();
    placeCmt();
    const b = bannerEl;
    if (!b || !b.parentNode) return;
    b.style.left = ''; b.style.transform = ''; b.style.maxWidth = ''; b.style.top = '';
    const corner = [document.getElementById('collab-people'), liveEl, cmtEl].filter(function (n) { return n && n.parentNode === b.parentNode && n.offsetWidth; });
    if (!corner.length) return;
    const sr = b.parentNode.getBoundingClientRect(), br = b.getBoundingClientRect();
    let minL = 0, cTop = Infinity, cBot = -Infinity;
    corner.forEach(function (n) { const r = n.getBoundingClientRect(); minL = Math.max(minL, r.right - sr.left + 6); cTop = Math.min(cTop, r.top); cBot = Math.max(cBot, r.bottom); });
    if (br.left - sr.left >= minL || cBot <= br.top || cTop >= br.bottom) return;
    if ((liveEl && corner.indexOf(liveEl) >= 0) || (cmtEl && corner.indexOf(cmtEl) >= 0)) {
      b.style.maxWidth = 'none';
      const need = b.getBoundingClientRect().width;
      b.style.maxWidth = '';
      if (need > sr.width - 46 - minL) { b.style.top = Math.round(cBot - sr.top + 6) + 'px'; b.style.maxWidth = Math.max(60, Math.round(sr.width) - 16) + 'px'; return; }
    }
    b.style.transform = 'none';
    b.style.left = minL + 'px';
    b.style.maxWidth = Math.max(60, sr.width - 46 - minL) + 'px';
  };
  U.hideBanner = function () {
    if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
    if (bannerEl && bannerEl.parentNode) bannerEl.parentNode.removeChild(bannerEl);
    bannerEl = null;
    return null;
  };
  U.syncBanner = function () {
    applyRoleClasses();
    U.friendsBar();
    const s = C.session;
    if (!s || !C.active) {
      if (!s && recon && !recon.stopped && recon.mode === 'reopen' && recon.gpid === currentPid()) {
        const who = hostNameFor(recon.gpid);
        return U.banner(isPhoneNow() ? 'Reconnecting to ' + who + '…' : 'Shared by ' + who + ' · reconnecting… your changes are kept', { warn: true });
      }
      if (!s && otherTab && otherTab === currentPid()) return U.banner('This shared project is open in another FreeMotion tab. It stays in sync there', { warn: true });
      const lc = !s && U.labsOn() ? cardOf(currentPid()) : null;
      if (lc && lc.collab && !lc.collab.ended && !reconTarget(lc)) {
        const who = hostNameFor(lc.id);
        return U.banner(isPhoneNow() ? 'Shared by ' + who + ' · not connected' : 'Shared by ' + who + ' · not connected. Ask for the link or a new swap code to rejoin', { warn: true });
      }
      return U.hideBanner();
    }
    if (s.ended && C.watchOnly && C.watchOnly(s.gpid)) return U.banner(isPhoneNow() ? 'Ended · watch only, not kept' : 'Sharing has ended: it was shared with you to watch only, so no copy is kept', { warn: true });
    if (s.ended) return U.banner(s.ended === 'removed'
      ? (isPhoneNow() ? 'Removed · your copy is kept' : 'You were removed from this project. Your copy stays on this device')
      : s.ended === 'switched'
      ? (isPhoneNow() ? 'Ended · ask for a new swap code' : hostNameOf(s) + ' opened another project. Your copy is kept; ask for a new swap code to rejoin')
      : (isPhoneNow() ? 'Sharing ended · your copy is kept' : 'Sharing has ended: your copy stays on this device'), { warn: true });
    if (!s.isOwner && s.outboxFull) {
      const keepsNone = !!(s.adapter && s.adapter.watchOnly && s.adapter.watchOnly());
      return U.banner(isPhoneNow() ? 'Too many offline changes' : 'Too many offline changes to hold. Editing waits until they are sent', keepsNone ? { warn: true } : {
        warn: true, action: isPhoneNow() ? 'Save mine' : 'Save my version',
        onAction: function () { if (s.adapter && s.adapter.saveVersion) s.adapter.saveVersion(s.myVersion()); }
      });
    }
    const short = isPhoneNow();
    if (!s.isOwner && versionNote) {
      return versionNote.why === 'guest-older'
        ? U.banner(short ? 'Your app is older' : versionLine(true, hostNameOf(s), ' to reconnect'), { warn: true, action: 'Update', onAction: function () { U.updateNow(); } })
        : U.banner(short ? hostNameOf(s) + ' needs to update' : versionLine(false, hostNameOf(s), '. Your copy will come back by itself'), { warn: true });
    }
    if (s.online === false) {
      if (recon && recon.gpid === s.gpid) {
        const n = owedOps(s);
        return U.banner(short
          ? 'Reconnecting to ' + hostNameOf(s) + '…' + (n ? ' (' + n + ' kept)' : '')
          : hostNameOf(s) + ' is offline · reconnecting… your changes are kept' + (n ? ' (' + n + ')' : ''), { warn: true });
      }
      return U.banner(short ? 'Offline · changes kept' : 'Offline: the live link dropped; your changes are kept on this device', { warn: true });
    }
    if (s.isOwner && hostOlder) {
      return U.banner(hostOlder.name + (short ? ' is newer' : ' has a newer FreeMotion'), { warn: true, action: 'Update now', onAction: function () { U.updateNow(); },
        onClose: function () { if (hostOlder) newerClosed[hostOlder.key] = true; hostOlder = null; U.syncBanner(); }, closeLabel: 'Dismiss' });
    }
    const fl = C.presence && C.presence.followLabel ? C.presence.followLabel() : null;
    const follow = { onClose: function () { C.presence.unfollow(); }, closeLabel: 'Stop watching along' };
    if (!s.isOwner && (s.role === 'viewer' || s.role === 'commenter')) {
      if (!fl) return askBanner(s, short);
      const fa = { onClose: follow.onClose, closeLabel: follow.closeLabel };
      if (!askWaiting(s)) { fa.action = 'Ask to edit'; fa.actionShort = 'Ask'; fa.onAction = function () { U.askEdit(); }; }
      return U.banner(roleLead(s) + ' · ' + (short ? C.presence.followLabel(true) : fl), fa);
    }
    if (C._pendingReload && C._pendingReload()) return U.banner('Update ready. It applies once sharing ends');
    if (fl) return U.banner(fl, follow);
    return U.hideBanner();
  };

  function cardOf(pid) {
    const list = (FM.projects && FM.projects.list && FM.projects.list()) || [];
    for (let i = 0; i < list.length; i++) if (list[i].id === pid) return list[i];
    return null;
  }
  function hostNameOf(s) { return hostNameFor(s && s.gpid); }
  function hostNameFor(gpid) {
    const c = gpid ? cardOf(gpid) : null;
    return cleanName(c && c.collab && c.collab.hostName) || 'The owner';
  }
  function owedOps(s) {
    let n = 0;
    try { (s._outstanding ? s._outstanding() : []).forEach(function (e) { n += e.n || 0; }); } catch (e) {}
    return n;
  }
  function reconTarget(card) {
    const c = card && card.collab;
    if (!c || c.ended || typeof c.tok !== 'string' || typeof c.rid !== 'string' || typeof c.hub !== 'string') return null;
    return { hub: c.hub, rid: c.rid, tok: c.tok };
  }
  function stopRecon() {
    const R = recon;
    recon = null;
    if (!R) return;
    R.stopped = true;
    if (!(C.session && !C.session.isOwner && C.session.gpid === R.gpid)) dropLock(guestLock(R.gpid));
    R.awaiting = false;
    clearTimeout(R.timer);
    if (R.attempt) { const a = R.attempt; R.attempt = null; a.cancel(); }
    if (R.rv) { try { R.rv.stop(); } catch (e) {} }
    unwatchDocIfIdle();
    if (R.mode === 'reopen' && !C.session) U.syncBanner();
  }
  U._recon = function () { return recon; };
  let versionWait = 300000;
  U._versionWait = function (ms) { versionWait = ms == null ? 300000 : ms; return versionWait; };

  function startRecon(gpid, mode) {
    if (recon && recon.gpid === gpid && !recon.stopped) { recon.kick('again'); return recon; }
    stopRecon();
    otherTab = null;
    if (!U.labsOn() || C.signal.codesOnly()) return null;
    const t = reconTarget(cardOf(gpid));
    if (!t) return null;
    const LIM = C.LIMITS || {};
    const R = recon = { gpid: gpid, mode: mode, started: Date.now(), timer: null, attempt: null, rv: null, room: null, tries: 0, step: null, stopped: false, last: null };
    function delay() {
      const e = Date.now() - R.started;
      return e < (LIM.RETRY_FAST_FOR || 120000) ? (LIM.RETRY_FAST || 3000)
        : e < (LIM.RETRY_MID_UNTIL || 600000) ? (LIM.RETRY_MID || 10000) : (LIM.RETRY_SLOW || 30000);
    }
    R.delay = function () { return R.forUpdate ? versionWait : delay(); };
    function schedule() { if (R.stopped) return; clearTimeout(R.timer); R.timer = setTimeout(go, R.delay()); }
    R.waitForUpdate = function () { if (R.stopped) return; R.awaiting = false; R.forUpdate = true; schedule(); };
    function go() {
      if (R.stopped || R.attempt || !R.rv) return;
      clearTimeout(R.timer); R.timer = null;
      R.awaiting = false;
      const c = (cardOf(gpid) || {}).collab || {};
      const tok = C.signal.fromB64url(c.tok);
      if (!tok || tok.length !== 16) { stopRecon(); U.syncBanner(); return; }
      R.tries++;
      R.step = 'offer';
      const me = U.getProfile() || {};
      const a = R.attempt = C.signal.dial({
        rv: R.rv, room: R.room, key: tok, mode: 'tok', rid: c.rid, nm: me.name, cl: me.color,
        onStep: function (st) { if (R.attempt === a) R.step = st; }
      });
      a.then(function (res) {
        if (R.attempt !== a || R.stopped) { try { res.link.close(); } catch (e) {} return; }
        R.attempt = null;
        connect(res);
      }, function (e) {
        if (R.attempt !== a || R.stopped) return;
        R.attempt = null;
        const why = (e && e.why) || '';
        R.last = why;
        if ((why === 'removed' || why === 'ended') && e.proven) { stopRecon(); endCopy(gpid, why); return; }
        schedule();
      });
    }
    R.kick = function () {
      if (R.stopped || !R.rv) return;
      R.rv.kick();
      if (R.attempt) {
        if (R.step !== 'offer' && R.step !== 'offered') return;
        const a = R.attempt; R.attempt = null; a.cancel();
      }
      go();
    };
    function connect(res) {
      const s = C.session;
      if (s && !s.isOwner && s.gpid === gpid && !s.ended) {
        R.awaiting = true;
        s.setLink(res.link);
        s.setLiveness(true);
        s.setOnline(true);
        return;
      }
      if (C.session || currentPid() !== gpid) { try { res.link.close(); } catch (e) {} stopRecon(); return; }
      const c = (cardOf(gpid) || {}).collab || {};
      const me = U.getProfile() || {};
      joinBusy++;
      R.awaiting = true;
      C.reopen({
        link: res.link, gpid: gpid, role: c.role || 'editor', mid: c.mid || 'g', sid: c.sid || gpid,
        name: me.name, color: me.color, mk: me.mk || undefined, dev: isPhoneNow() ? 'phone' : 'pc', app: C.signal.appVersion(),
        fallbackLive: true
      }).then(function (r) {
        if (!r) { R.awaiting = false; try { res.link.close(); } catch (e) {} schedule(); return; }
        if (r.session && r.session.setLiveness) r.session.setLiveness(true);
      }, function () { R.awaiting = false; try { res.link.close(); } catch (e) {} schedule(); })
        .then(function () { joinBusy = Math.max(0, joinBusy - 1); });
    }
    function back() {
      if (!R.awaiting || R.stopped) return;
      R.awaiting = false;
      try { if (FM.projects.patchCollab) FM.projects.patchCollab(gpid, { seen: Date.now() }); } catch (e) {}
      versionNote = null;
      stopRecon();
      U.syncBanner();
      if (FM.toast) FM.toast('Back in sync with ' + hostNameOf(C.session), 2200);
    }
    R.back = back;
    takeLock(guestLock(gpid)).then(function (mine) {
      if (R.stopped) return null;
      if (!mine) { stopRecon(); otherTab = gpid; U.syncBanner(); return null; }
      return C.signal.memberRoom(t.hub, t.rid, t.tok);
    }).then(function (room) {
      if (R.stopped || !room) return;
      R.room = room;
      R.rv = C.signal.Rendezvous({ role: 'guest', rooms: [R.room], onHere: function () { R.forUpdate = false; R.kick(); } });
      R.rv.start();
      watchDoc();
      go();
    }, function () { stopRecon(); U.syncBanner(); });
    U.syncBanner();
    return R;
  }
  function endCopy(gpid, why) {
    try { if (FM.projects.patchCollab) FM.projects.patchCollab(gpid, { ended: why }); } catch (e) {}
    const s = C.session;
    if (s && !s.isOwner && s.gpid === gpid) {
      if (!s.ended) {
        s.ended = why === 'removed' ? 'removed' : 'ended';
        s.active = false;
        if (why === 'lost') {
          if (C.presence) { try { C.presence.detach(); } catch (e) {} }
          if (FM.toast) FM.toast('This invite no longer works. Ask ' + hostNameOf(s) + ' for a new link. Your copy stays on this device.', 4200);
        } else if (s.adapter && s.adapter.onEnd) { try { s.adapter.onEnd(s.ended); } catch (e) {} }
      }
      U.syncBanner();
      return null;
    }
    return detachEnded(gpid, why);
  }
  function detachEnded(gpid, why) {
    if (joinBusy || !FM.projects || !FM.projects.detachLinked) return null;
    const card = cardOf(gpid);
    const name = cleanName(card && card.collab && card.collab.hostName) || 'The owner';
    if (C.watchOnly && C.watchOnly(gpid)) {
      joinBusy++;
      return C.dropCopy(gpid, card && card.collab && card.collab.sid).then(function () {
        if (FM.toast) {
          FM.toast((why === 'removed' ? name + ' removed you' : why === 'left' ? 'You left' : why === 'lost' ? 'That shared project can no longer be reached' : name + ' stopped sharing')
            + '. It was shared with you to watch only, so the copy was deleted from this device', 3800);
        }
        return null;
      }, function () { return null; }).then(function (r) { joinBusy = Math.max(0, joinBusy - 1); return r; });
    }
    joinBusy++;
    return FM.projects.detachLinked(gpid).then(function (nid) {
      if (nid && FM.toast) {
        FM.toast(why === 'removed' ? name + ' removed you. This is now your own copy'
          : why === 'left' ? 'You left. This is now your own copy'
          : why === 'lost' ? 'That shared project can no longer be reached. This is now your own copy'
          : name + ' stopped sharing. This is now your own copy', 3800);
      }
      return nid;
    }, function () { return null; }).then(function (r) { joinBusy = Math.max(0, joinBusy - 1); return r; });
  }
  U.onOffline = function () {
    const s = C.session;
    if (!s || s.isOwner || s.ended || s.active === false || !s.gpid || versionNote) return;
    startRecon(s.gpid, 'live');
  };
  U.onEnded = function (why) {
    const s = C.session;
    if (s && !s.isOwner && s.gpid) { try { if (FM.projects.patchCollab) FM.projects.patchCollab(s.gpid, { ended: why === 'removed' ? 'removed' : 'ended' }); } catch (e) {} }
    stopRecon();
  };
  U.onOnline = function () {
    const s = C.session;
    if (recon && recon.mode === 'live' && !recon.awaiting && s && !s.isOwner && s.gpid === recon.gpid) { stopRecon(); U.syncBanner(); }
  };
  U.onWelcome = function () {
    const s = C.session;
    rememberRights(s);
    if (recon && recon.awaiting && s && !s.isOwner && s.gpid === recon.gpid && recon.back) recon.back();
  };
  U.onDeny = function (why) {
    const s = C.session;
    if (!s || s.isOwner) return;
    if (why === 'removed' || why === 'ended') { stopRecon(); endCopy(s.gpid, why); return; }
    if (why === 'guest-older' || why === 'host-older') {
      versionNote = { why: why };
      if (why === 'host-older' && recon && recon.gpid === s.gpid) recon.waitForUpdate(); else stopRecon();
      const ep = s.endpoint ? s.endpoint() : null;
      if (ep) { try { ep.close(); } catch (e) {} }
      U.syncBanner();
    }
  };
  let pauseCoded = null;
  U.beforePause = function (s) {
    pauseCoded = null;
    if (!s || !s.isOwner || !C.active || s.active === false) return;
    let n = 0;
    (s.peerIds ? s.peerIds() : []).forEach(function (mid) {
      if (!Object.prototype.hasOwnProperty.call(byCode, mid)) return;
      n++;
      try { if (s.sendMsg) s.sendMsg(mid, { t: 'bye', why: 'switched' }); } catch (e) {}
    });
    pauseCoded = n;
  };
  U.onDetach = function (s) {
    forgetPeerNotes();
    setAsk(null);
    const coded = pauseCoded; pauseCoded = null;
    if (s && s.isOwner && s.pid && s.stopWhy === 'paused' && hasRoom(s.pid)) {
      const r = useRoom(s.pid, false);
      if (r) { r.paused = Date.now(); if (coded != null) r.coded = coded; else delete r.coded; saveRoom(s.pid, r); }
    }
    applyRoleClasses();
    if (s && s.isOwner && s.pid) dropLock(hostLock(s.pid));
    if (s && !s.isOwner && s.gpid && !(recon && recon.gpid === s.gpid && !recon.stopped)) dropLock(guestLock(s.gpid));
    if (!s || s.isOwner) {
      stopCkpt();
      if (!(s && s.stopWhy === 'paused') || connecting || sasPending) dropOffer();
      stopHostRelay(); dropWake(); ridMid = Object.create(null); waived = Object.create(null); hostOlder = null;
      cancelKnocks(s && s.stopWhy === 'paused' ? 'paused' : 'ended');
    }
    if (recon && (!s || recon.gpid === s.gpid || recon.mode === 'live')) stopRecon();
    if (wakeLock && !wantWake()) dropWake();
    versionNote = null;
    newerClosed = Object.create(null);
    keepNote = false;
    unwatchDocIfIdle();
    if (s && !s.isOwner && s.stopWhy === 'paused' && !s.ended && FM.toast) FM.toast('You left ' + hostNameOf(s) + '’s project. Your copy is kept', 3000);
    U.friendsBar();
    if (fhostLive()) U.renderFriends(fhost);
    U.syncBanner();
  };
  U.afterReset = function () {
    if (!U.labsOn() || resumeT) return;
    resumeT = setTimeout(function () { resumeT = null; try { U.resumeOpen(); } catch (e) { C.lastError = e; } }, 0);
  };
  U.resumeOpen = function () {
    if (!U.labsOn() || !installed) return null;
    if (!booted) return null;
    const fromBoot = bootResume;
    bootResume = false;
    const pid = currentPid();
    if (recon && recon.mode === 'reopen' && recon.gpid !== pid) stopRecon();
    if (!pid || C.session || joinBusy || (C.leaving && C.leaving())) return null;
    const card = cardOf(pid);
    if (card && card.collab) {
      if (card.collab.ended) return detachEnded(pid, card.collab.ended);
      const R = startRecon(pid, 'reopen');
      if (!R) U.syncBanner();
      return R;
    }
    if (FM.home && FM.home.isOpen && FM.home.isOpen() && hasRoom(pid)) {
      if (fromBoot) markPaused(pid);
      return null;
    }
    const room = loadRoom(pid);
    if (room) return (fromBoot && !room.paused) ? resumeHost(pid, room) : askResume(pid);
    U.syncBanner();
    return null;
  };
  function markPaused(pid) {
    const r = loadRoom(pid);
    if (!r || r.paused) return;
    r.paused = Date.now();
    saveRoom(pid, r);
    if (hostRoom && hostRoomPid === pid) hostRoom.paused = r.paused;
  }
  function askResume(pid) {
    if (resumeAsk && resumeAsk.pid === pid) return resumeAsk.p;
    if (!U.getProfile()) return null;
    const still = function () {
      return U.labsOn() && !C.session && currentPid() === pid && hasRoom(pid) && !(FM.home && FM.home.isOpen && FM.home.isOpen());
    };
    const a = { pid: pid, p: null };
    a.p = sharedElsewhere(pid).then(function (away) {
      if (away) { if (FM.toast) FM.toast(OTHER_TAB + '. This one is not sharing', 3600); return null; }
      if (!still()) return null;
      markPaused(pid);
      if (FM.ask.isOpen && FM.ask.isOpen()) return null;
      return FM.ask({
        title: 'Carry on sharing “' + nameOfPid(pid) + '”?',
        message: 'Share again lets people back in with the same link and short code. Not now stops sharing. The old link and short code stop working.',
        ok: 'Share again', cancel: 'Not now', cancelValue: false
      }).then(function (yes) {
        if (yes === true) {
          const r = still() ? loadRoom(pid) : null;
          return r ? resumeHost(pid, r) : null;
        }
        if (yes !== false) return null;
        if (!hasRoom(pid) || (C.session && C.session.isOwner && C.session.pid === pid)) return null;
        stopSharingNow(pid);
        if (fhostLive()) U.renderFriends(fhost);
        if (FM.toast) FM.toast('Sharing stopped. The old link and short code no longer work', 2800);
        return false;
      });
    });
    resumeAsk = a;
    const done = function () { if (resumeAsk === a) resumeAsk = null; };
    a.p.then(done, done);
    return a.p;
  }
  function namesOf(list) {
    return list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  U.switchAsk = function () {
    if (!U.labsOn()) return null;
    const s = C.session;
    if (!s || !C.active || s.active === false) return null;
    const q = { title: 'Open another project?', ok: 'Open anyway', cancel: 'Stay', danger: true };
    if (s.isOwner) {
      const who = (s.peerIds ? s.peerIds() : []).filter(function (mid) { return Object.prototype.hasOwnProperty.call(byCode, mid); })
        .map(function (mid) { return nameOfMid(s, mid); });
      if (!who.length) return null;
      q.message = namesOf(who) + ' joined with a swap code. Opening another project ends it for them; they’ll need a new swap code.';
      return q;
    }
    if (s.ended) return null;
    const card = cardOf(s.gpid);
    if (reconTarget(card) && !C.signal.codesOnly()) return null;
    const host = cleanName(card && card.collab && card.collab.hostName);
    q.message = 'You joined ' + (host ? host + '’s' : 'this') + ' project with a swap code. Opening another project ends it for you; you’ll need a new swap code.';
    return q;
  };
  U.confirmSwitch = function () {
    const q = U.switchAsk();
    return q ? FM.ask(q).then(function (yes) { return !!yes; }) : Promise.resolve(true);
  };
  U.versionPids = function () {
    if (!FM.storage || !FM.storage.collabKeys) return Promise.resolve(new Set());
    return FM.storage.collabKeys('collab:ckpt:').then(function (keys) {
      const out = new Set();
      (keys || []).forEach(function (k) {
        const rest = String(k).slice('collab:ckpt:'.length), i = rest.lastIndexOf(':');
        if (i > 0) out.add(rest.slice(0, i));
      });
      return out;
    }, function () { return new Set(); });
  };
  U.sharedAway = function () {
    const L = navigator.locks;
    if (!L || typeof L.query !== 'function') return Promise.resolve(new Set());
    const letting = Object.keys(releasing).map(function (k) { return releasing[k]; });
    return Promise.all(letting).then(function () { return L.query(); }).then(function (q) {
      const out = new Set(), pre = hostLock('');
      ((q && q.held) || []).forEach(function (h) {
        const n = h && h.name;
        if (typeof n === 'string' && n.indexOf(pre) === 0 && !locks[n]) out.add(n.slice(pre.length));
      });
      return out;
    }, function () { return new Set(); });
  };
  U.afterHomeClose = function () {
    if (!U.labsOn() || !installed || C.session || resumeT) return;
    const pid = currentPid();
    if (!pid || !hasRoom(pid)) return;
    const lc = cardOf(pid);
    if (lc && lc.collab) return;
    U.afterReset();
  };
  function resumeHost(pid, room) {
    const p = U.getProfile();
    if (!p) return null;
    hostRoom = room; hostRoomPid = pid;
    return takeLock(hostLock(pid)).then(async function (mine) {
      if (!mine) { if (FM.toast) FM.toast(OTHER_TAB + '. This one is not sharing', 3600); return false; }
      if ((await ownIds()) === null) { dropMine(pid); return false; }
      return checkpoint(pid, 'resume').then(function () { return true; });
    }).then(function (go) {
      if (!go) return null;
      const homeUp = !!(FM.home && FM.home.isOpen && FM.home.isOpen());
      if (C.session || currentPid() !== pid || !U.labsOn() || homeUp) {
        dropMine(pid);
        return null;
      }
      const coded = typeof room.coded === 'number' ? room.coded : null;
      C.share({ ownerInfo: { name: p.name, color: p.color }, sid: room.sid, midFloor: room.midTop || 0 });
      afterArm();
      const back = Object.keys(room.members || {}).length;
      if (FM.toast) FM.toast(back ? 'Sharing is on again. People can reconnect'
        : coded === 0 ? 'Sharing is on again'
        : 'Sharing is on again. Anyone who joined with a swap code needs a new one', 2600);
      return C.session;
    });
  }
  function readPendingJoin() {
    try {
      const p = JSON.parse(localStorage.getItem('fm.pendingJoin') || 'null');
      if (p && typeof p.at === 'number' && (typeof p.j === 'string' || typeof p.c === 'string')) return p;
    } catch (e) {}
    return null;
  }
  function clearPendingJoin() { try { localStorage.removeItem('fm.pendingJoin'); } catch (e) {} }
  U.pendingJoin = readPendingJoin;
  function putAwayPendingJoin() {
    const p = readPendingJoin();
    if (!p) return false;
    try { localStorage.setItem('fm.pendingJoin', JSON.stringify(Object.assign({}, p, { put: Date.now() }))); } catch (e) {}
    if (FM.toast) FM.toast('Tap the link again when you’re ready', 2800);
    return true;
  }
  U.isIosBrowser = function (nav, standalone) {
    const n = nav || navigator;
    const ua = String(n.userAgent || '');
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1);
    if (!ios) return false;
    const sa = standalone != null ? !!standalone
      : (!!n.standalone || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
    return !sa;
  };
  let iosProbe = null;
  U._iosProbe = function (p) { iosProbe = p || null; return iosProbe; };
  U.afterBoot = function () {
    booted = true;
    bootResume = U.labsOn();
    try { return U.resumePendingJoin(); }
    finally { U.afterReset(); }
  };
  U.markBooted = function () { booted = true; };
  U._booted = function (v) { if (v != null) booted = !!v; return booted; };

  U.resumePendingJoin = function (opts) {
    const o = opts || {};
    const pj = readPendingJoin();
    if (!pj) return null;
    const lim = (C.LIMITS && C.LIMITS.PENDING_JOIN) || 86400000;
    const age = Date.now() - pj.at;
    if (!(age >= -60000 && age < lim)) { clearPendingJoin(); return null; }
    if (pj.put && !o.again) return null;
    const code = typeof pj.c === 'string' ? C.signal.normRoomCode(pj.c) : null;
    const target = code ? { kind: 'code', code: code } : C.signal.roomFromJ(pj.j);
    if (!target) { clearPendingJoin(); return null; }
    const link = code ? C.signal.fmtRoomCode(code) : C.signal.linkFromJ(pj.j);
    const ios = iosProbe ? U.isIosBrowser(iosProbe.nav, iosProbe.standalone) : U.isIosBrowser();
    if (!o.here && ios && !code) return landingCard(link, o);
    if (!U.labsOn()) return labsCard(o);
    standDownEnded();
    if (C.session) {
      clearPendingJoin();
      if (FM.toast) FM.toast(C.session.isOwner ? 'You’re sharing a project right now. Stop sharing it before joining another' : 'You’re in a friend’s project. Leave it before joining another', 3200);
      return null;
    }
    if (hj3On()) return Promise.resolve(drawJoinHJ3({ prefill: link, fromPending: true }));
    return U.profile().then(function (p) {
      if (!p) { putAwayPendingJoin(); return null; }
      return drawJoin(p, { prefill: link, fromPending: true });
    });
  };
  function landingCard(link, o, opts) {
    if (!(opts && opts.app) && freshBrowser()) return freshLandingCard(link, o);
    const c = openCard('collab-landing', { label: 'Open this invite in the FreeMotion app' });
    c.appendChild(el('h2', 'fm-ask-title', 'Open this in your FreeMotion app'));
    const lb = bodyOf(c);
    lb.appendChild(el('div', 'collab-sub', 'Joining in Safari keeps this copy separate from your FreeMotion app.'));
    const steps = el('ol', 'cl-steps');
    steps.appendChild(el('li', null, 'Tap Copy invite'));
    steps.appendChild(el('li', null, 'Open FreeMotion from your Home Screen'));
    steps.appendChild(el('li', null, 'On Home, tap profile → Join a friend’s project, then Paste'));
    lb.appendChild(steps);
    const acts = el('div', 'fm-ask-actions cl-acts');
    acts.appendChild(btn('fm-ask-cancel cl-here', 'Join here in Safari instead', function () {
      closeCard();
      U.resumePendingJoin(Object.assign({}, o || {}, { here: true }));
    }));
    const ci = btn('fm-ask-ok accent cl-copy', 'Copy invite', function () { copyPlain(link, 'Invite copied. Now open FreeMotion from your Home Screen', ci); });
    acts.appendChild(ci);
    c.appendChild(acts);
    return c;
  }
  function freshLandingCard(link, o) {
    const c = openCard('collab-landing', { label: 'Join your friend’s project' });
    c.classList.add('cl-fresh');
    let going = false;
    c._onclose = function () { if (!going) putAwayPendingJoin(); };
    c.appendChild(el('h2', 'fm-ask-title', 'Join your friend’s project'));
    const lb = bodyOf(c);
    lb.appendChild(el('div', 'collab-sub', 'You’ve been invited to edit a FreeMotion project together, live. Tap Join now to open it right here in Safari.'));
    if (!U.labsOn()) lb.appendChild(el('div', 'collab-sub cl-small', 'Joining turns on Work with friends in this browser. You can turn it off any time.'));
    const after = el('div', 'cl-after');
    after.appendChild(el('div', 'cl-after-t', 'Optional, afterwards'));
    after.appendChild(el('div', 'collab-sub', 'Add FreeMotion to your Home Screen: Safari’s share menu, then Add to Home Screen. What you join here stays in Safari.'));
    lb.appendChild(after);
    lb.appendChild(btn('cs-slink cl-haveapp', 'I already have the FreeMotion app', function () { going = true; landingCard(link, o, { app: true }); }));
    const acts = el('div', 'fm-ask-actions cl-acts');
    acts.appendChild(btn('fm-ask-cancel cl-later', 'Not now', function () { closeCard(); }));
    acts.appendChild(btn('fm-ask-ok accent cl-joinnow', 'Join now', function () {
      going = true;
      closeCard();
      if (!U.labsOn() && FM.settings && FM.settings.set) FM.settings.set('collabLabs', true);
      U.resumePendingJoin(Object.assign({}, o || {}, { here: true }));
    }));
    c.appendChild(acts);
    return c;
  }
  U._freshBrowser = function (list, profile) {
    const l = Array.isArray(list) ? list : [];
    if (profile || l.length > 1) return false;
    return !l.some(function (p) { return p && +p.layers > 0; });
  };
  function freshBrowser() {
    if (iosProbe && typeof iosProbe.fresh === 'boolean') return iosProbe.fresh;
    let list = [];
    try { list = (FM.projects && FM.projects.list && FM.projects.list()) || []; } catch (e) {}
    return U._freshBrowser(list, U.getProfile());
  }
  function labsCard(o) {
    const oo = o || {};
    const c = openCard('collab-labs-ask', { label: 'Turn on Work with friends' });
    let keep = false;
    c._onclose = function () { if (!keep && !oo.join) putAwayPendingJoin(); };
    c.appendChild(el('h2', 'fm-ask-title', 'Turn on Work with friends to join'));
    bodyOf(c).appendChild(el('div', 'collab-sub', (oo.join ? 'Join a friend’s project with what they sent you, and edit it together, live. '
      : 'A friend sent you an invite to their project. ') +
      'Work with friends stays off until you turn it on. You can turn it off again any time: right where you share, or in Settings → Work with friends.'));
    const acts = el('div', 'fm-ask-actions');
    acts.appendChild(btn('fm-ask-cancel', 'Not now', function () { closeCard(); }));
    acts.appendChild(btn('fm-ask-ok accent cl-turnon', 'Turn on', function () {
      keep = true;
      closeCard();
      if (FM.settings && FM.settings.set) FM.settings.set('collabLabs', true);
      if (oo.join) U.join(); else U.resumePendingJoin(o);
    }));
    c.appendChild(acts);
    return c;
  }
  let codesOnlyWas = null;
  function syncRelayMode() {
    const co = C.signal.codesOnly();
    const changed = codesOnlyWas !== null && codesOnlyWas !== co;
    codesOnlyWas = co;
    const s = C.session;
    if (co) {
      stopHostRelay();
      stopRecon();
      if (joinFlow && joinFlow.cancel) joinFlow.cancel();
    } else if (s && s.isOwner) startHostRelay();
    else if (s && !s.isOwner && s.online === false && !s.ended && !versionNote) startRecon(s.gpid, 'live');
    if (changed) { pushSettings(); redrawShare(); U.syncBanner(); }
  }
  U.labsOn = function () {
    try { return !!(FM.settings && FM.settings.get && FM.settings.get('collabLabs')); } catch (e) { return false; }
  };
  U.isInstalled = function () { return installed; };
  function sweepShare() {
    const b = document.getElementById('btn-share');
    if (b && b.parentNode) b.parentNode.removeChild(b);
    return null;
  }
  function makeJoinButton() {
    const already = document.getElementById('hm-join-btn');
    if (already) return already;
    const search = document.getElementById('hm-search-btn');
    if (!search || !search.parentNode) return null;
    const b = el('button', 'hm-select-btn hm-join-btn', 'Join');
    b.id = 'hm-join-btn';
    b.type = 'button';
    b.title = 'Join a friend’s project with what they sent you';
    b.setAttribute('aria-label', 'Join a friend’s project');
    b.addEventListener('click', function () { U.joinDoor(); });
    const sel = document.getElementById('hm-select-btn');
    search.parentNode.insertBefore(b, sel && sel.parentNode === search.parentNode ? sel : search.nextSibling);
    return b;
  }
  function syncDoors() {
    sweepShare();
    if (!joinBtn || !joinBtn.isConnected) joinBtn = makeJoinButton();
  }
  U.joinDoor = function () {
    const pj = readPendingJoin();
    const lim = (C.LIMITS && C.LIMITS.PENDING_JOIN) || 86400000;
    if (pj && !C.session && Date.now() - pj.at >= -60000 && Date.now() - pj.at < lim) {
      const r = U.resumePendingJoin({ again: true, here: true });
      if (r) return r;
    }
    if (!U.labsOn()) return labsCard({ join: true });
    return U.join();
  };
  U.install = function () {
    const first = !installed;
    installed = true;
    sweepShare();
    if (C.comments && C.comments.install) { try { C.comments.install(); } catch (e) { C.lastError = e; } }
    applyRoleClasses();
    if (!joinBtn || !joinBtn.isConnected) joinBtn = makeJoinButton();
    return first;
  };

  U.uninstall = function () {
    const was = installed;
    installed = false;
    setAsk(null);
    if (C.comments && C.comments.uninstall) { try { C.comments.uninstall(); } catch (e) {} }
    applyRoleClasses();
    stopCkpt();
    if (!card || (card.id !== 'collab-labs-ask' && card.id !== 'collab-landing')) closeCard();
    U.hideBanner();
    cancelKnocks('ended');
    sweepShare();
    if (tillTapOff) tillTapOff();
    dropOffer();
    shareNote = null;
    if (joinLink) { try { joinLink.close(); } catch (e) {} joinLink = null; }
    stopHostRelay();
    stopRecon();
    if (joinFlow && joinFlow.cancel) joinFlow.cancel();
    dropWake();
    if (resumeT) { clearTimeout(resumeT); resumeT = null; }
    unwatchDocIfIdle();
    return was;
  };
  function plural(names) {
    const q = names.map(function (n) { return '“' + n + '”'; });
    return q.length <= 1 ? q.join('') : q.slice(0, -1).join(', ') + ' and ' + q[q.length - 1];
  }
  function nameOfPid(pid) {
    const c = cardOf(pid);
    const n = String((c && c.name) || '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
    return !n ? 'Untitled' : n.length > 60 ? n.slice(0, 59).trim() + '…' : n;
  }
  U.labsOffPlan = function () {
    const s = C.session;
    const plan = { guestOf: null, live: null, people: [], kept: [] };
    if (s && C.active && !s.isOwner && !s.ended) plan.guestOf = hostNameOf(s);
    if (s && C.active && s.isOwner) {
      plan.live = s.pid || currentPid();
      (s.peerIds ? s.peerIds() : []).forEach(function (mid) { plan.people.push(nameOfMid(s, mid)); });
    }
    hostRoomKeys().forEach(function (k) {
      const pid = k.slice('fm.collab.host.'.length);
      if (pid && pid !== plan.live && cardOf(pid)) plan.kept.push(pid);
    });
    return plan;
  };
  U.confirmLabsOff = function () {
    const plan = U.labsOffPlan();
    const projects = (plan.live ? [plan.live] : []).concat(plan.kept);
    if (!plan.guestOf && !projects.length) return Promise.resolve({ ok: true, said: null });
    let message, said;
    if (plan.guestOf && C.watchOnly && C.watchOnly(C.session && C.session.gpid)) {
      message = 'This leaves ' + plan.guestOf + '’s project. It was shared with you to watch only, so the copy is deleted from this device.';
      said = 'You left ' + plan.guestOf + '’s project. The copy was deleted.';
    } else if (plan.guestOf) {
      message = 'This leaves ' + plan.guestOf + '’s project. Your copy stays on this device.';
      said = 'You left ' + plan.guestOf + '’s project. Your copy is kept.';
    } else {
      const names = projects.map(nameOfPid);
      message = 'This stops sharing ' + plural(names) + (plan.people.length ? ' for ' + plural(plan.people).replace(/[“”]/g, '') : '') +
        '. Your links and short codes stop working, and everyone keeps their own copy.';
      said = 'Sharing stopped: ' + plural(names) + (names.length === 1 ? ' is' : ' are') + ' no longer shared.';
    }
    if (plan.guestOf && projects.length) message += ' It also stops sharing ' + plural(projects.map(nameOfPid)) + '.';
    return heldElsewhere(plan.kept).then(function (away) {
      if (away.length) return labsElsewhere(away);
      return FM.ask({ title: 'Turn off Work with friends?', message: message, ok: 'Turn off', danger: true }).then(function (yes) {
        if (!yes) return { ok: false, said: null };
        return heldElsewhere(U.labsOffPlan().kept).then(function (away2) {
          return away2.length ? labsElsewhere(away2) : { ok: true, said: said };
        });
      });
    });
  };
  function heldElsewhere(pids) {
    if (!pids || !pids.length) return Promise.resolve([]);
    return Promise.all(pids.map(sharedElsewhere)).then(function (r) { return pids.filter(function (p, i) { return !!r[i]; }); });
  }
  function labsElsewhere(pids) {
    const names = pids.map(nameOfPid);
    return Promise.resolve(FM.ask({ title: OTHER_TAB, single: true, ok: 'OK',
      message: plural(names) + (names.length === 1 ? ' is' : ' are') + ' being shared from another FreeMotion tab or window. Stop it there, then turn this off.' }))
      .then(function () { return { ok: false, said: null, elsewhere: pids.slice() }; });
  }
  U.syncLabs = function () {
    if (U.labsOn()) {
      offNote = null;
      const r = U.install();
      if (C.presence && C.presence.refresh) C.presence.refresh();
      syncRelayMode();
      if (fhostLive()) U.renderFriends(fhost);
      return r;
    }
    if (C.active) {
      const s = C.session;
      if (s && !s.isOwner) {
        const who = hostNameOf(s);
        const watched = !!(C.watchOnly && C.watchOnly(s.gpid));
        try {
          Promise.resolve(C.leave({ keep: true })).then(function (nid) { return nid; }, function () { return null; }).then(function (nid) {
            U.syncBanner();
            if (FM.toast) FM.toast(watched ? 'You left ' + who + '’s project. It was shared with you to watch only, so the copy was deleted'
              : nid ? 'You left ' + who + '’s project. Your copy is kept'
              : 'You left ' + who + '’s project. Your copy could not be made your own yet (the device may be full)', 3200);
          });
        } catch (e) {}
      } else {
        const pid = s && s.pid;
        try { C.end(); } catch (e) {}
        dropOffer();
        if (pid) { dropRoom(pid); if (hostRoomPid === pid) { hostRoom = null; hostRoomPid = null; } }
      }
    }
    dropOffer();
    hostRoomKeys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    hostRoom = null; hostRoomPid = null;
    const r = U.uninstall();
    syncDoors();
    if (fhost) U.renderFriends(fhost);
    U.friendsBar();
    return r;
  };

  C.ui = U;

})(window.FM);
