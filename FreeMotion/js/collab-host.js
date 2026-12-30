window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const P = C.path, D = C.diff;
  const canon = P.canon, eq = P.eq, clone = P.clone, cyrb53 = P.cyrb53;
  const LIM = C.LIMITS;
  const hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  const isPlainObject = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };

  const ROLES = { owner: 1, editor: 1, commenter: 1, viewer: 1 };
  function decodeB(b) { return (b && typeof b === 'object' && b.$u === 1) ? undefined : b; }

  function layerOf(op) {
    if (!op) return null;
    if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') return op.id || null;
    const p = op.p;
    return (Array.isArray(p) && p[0] === 'L' && p.length > 1) ? p[1] : null;
  }
  function layerById(doc, id) {
    const arr = doc && doc.layers;
    if (!Array.isArray(arr)) return undefined;
    const i = P.indexOfKey(arr, 'id', id);
    return i < 0 ? undefined : arr[i];
  }
  function anchorOf(arr, field, value) {
    const i = P.indexOfKey(arr, field, value);
    return i > 0 ? arr[i - 1][field] : null;
  }
  function isCommentsPath(p) { return p && p[0] === 'P' && p[1] === 'comments'; }
  function ownsComment(base, p, mid) {
    if (!isCommentsPath(p) || !P.isKeyedSeg(p[2])) return false;
    const list = base && base.project && base.project.comments;
    if (!Array.isArray(list)) return false;
    const ci = P.indexOfKey(list, 'id', P.keyedValue(p[2]));
    if (ci < 0) return false;
    const comment = list[ci];
    if (p[3] === 'replies' && P.isKeyedSeg(p[4])) {
      const rs = comment.replies;
      if (!Array.isArray(rs)) return false;
      const ri = P.indexOfKey(rs, 'id', P.keyedValue(p[4]));
      return ri >= 0 && !!rs[ri].by && rs[ri].by.mid === mid;
    }
    return !!comment.by && comment.by.mid === mid;
  }
  function editorCommentOp(op, base) {
    const p = op.p;
    if (op.o === 'ai') return isCommentInsert(op) && commentKeyOk(op);
    if (op.o === 'ar' || op.o === 'am') return true;
    if (op.o === 's' && p.length === 2) return firstList(op, base);
    if (op.o !== 's' && op.o !== 'd') return false;
    const last = p[p.length - 1];
    if (last !== 'text' && last !== 'resolved') return false;
    return (p.length === 4 && P.isKeyedSeg(p[2])) || (p.length === 6 && P.isKeyedSeg(p[2]) && p[3] === 'replies' && P.isKeyedSeg(p[4]) && last === 'text');
  }
  function firstList(op, base) {
    const have = base && base.project && base.project.comments;
    return Array.isArray(op.v) && !Array.isArray(have);
  }
  function lateList(role, op, base) {
    if (role !== 'editor' && role !== 'commenter') return false;
    if (!op || op.o !== 's' || !Array.isArray(op.p) || op.p.length !== 2 || !isCommentsPath(op.p) || !Array.isArray(op.v)) return false;
    return !!(base && base.project && Array.isArray(base.project.comments));
  }
  function isCommentInsert(op) {
    const p = op && op.p;
    if (!op || op.o !== 'ai' || !Array.isArray(p) || !isCommentsPath(p)) return false;
    return p.length === 2 || (p.length === 4 && P.isKeyedSeg(p[2]) && p[3] === 'replies');
  }
  function commentKeyOk(op) { return P.isKeyedSeg(op.k) && P.keyedField(op.k) === 'id'; }
  function allowed(role, op, base, mid) {
    if (role === 'owner' || role === 'editor') return !isCommentsPath(op.p) || editorCommentOp(op, base);
    if (role !== 'commenter') return false;
    const p = op.p;
    if (op.o === 's' && Array.isArray(p) && p.length === 2 && isCommentsPath(p)) return firstList(op, base);
    if (op.o === 'ai') {
      if (!isCommentInsert(op) || !commentKeyOk(op)) return false;
      const at = p.concat(op.k);
      if (D.valueAt(base, at) !== undefined) return ownsComment(base, at, mid);
      return true;
    }
    if (op.o === 'd') {
      if (!Array.isArray(p) || p.length !== 4 || p[3] !== 'resolved') return false;
      return ownsComment(base, p, mid);
    }
    if (op.o === 's') {
      if (!Array.isArray(p)) return false;
      const last = p[p.length - 1];
      if (last !== 'text' && last !== 'resolved') return false;
      if (p.length !== 4 && p.length !== 6) return false;
      return ownsComment(base, p, mid);
    }
    if (op.o === 'ar') {
      if (!Array.isArray(p)) return false;
      if (p.length !== 3 && p.length !== 5) return false;
      return ownsComment(base, p, mid);
    }
    return false;
  }
  function badValue(v, depth) {
    const d = depth || 0;
    if (d > 32) return 'deep';
    if (v === null) return null;
    const t = typeof v;
    if (t === 'number') return isFinite(v) ? null : 'number';
    if (t === 'string') return v.length > LIM.STRING_LEAF ? 'string' : null;
    if (t === 'boolean') return null;
    if (t !== 'object') return 'type';
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) { const e = badValue(v[i], d + 1); if (e) return e; }
      return null;
    }
    const ks = Object.keys(v);
    for (let i = 0; i < ks.length; i++) {
      if (ks[i] === '__proto__') return 'proto';
      const e = badValue(v[ks[i]], d + 1); if (e) return e;
    }
    return null;
  }
  function badOpValue(op) {
    const v = op.v, p = op.p, pic = FM.storage && FM.storage._safeFillImage;
    const ofLayer = op.o === 's' && p[0] === 'L';
    if (typeof pic === 'function') {
      if (ofLayer && p.length === 3 && p[2] === 'fillImage' && pic(v)) return null;
      if ((op.o === 'li' || (ofLayer && p.length === 2)) && isPlainObject(v) && hasOwn(v, 'fillImage') && pic(v.fillImage)) {
        const ks = Object.keys(v);
        for (let i = 0; i < ks.length; i++) {
          if (ks[i] === '__proto__') return 'proto';
          const e = (ks[i] === 'fillImage') ? null : badValue(v[ks[i]], 1);
          if (e) return e;
        }
        return null;
      }
    }
    return badValue(v, 0);
  }
  function validOp(op) {
    if (!op || typeof op !== 'object') return 'shape';
    const need = C.OP_GRAMMAR[op.o];
    if (!need) return 'kind';
    for (let i = 0; i < need.length; i++) {
      const f = need[i];
      if (f === 'a') continue;
      if (!hasOwn(op, f)) return 'field';
    }
    if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') {
      if (typeof op.id !== 'string' || !P.KEYVAL_RE.test(op.id)) return 'id';
      if (op.o !== 'lr' && op.a != null && (typeof op.a !== 'string' || !P.KEYVAL_RE.test(op.a))) return 'anchor';
    } else {
      if (!P.valid(op.p)) return 'path';
      if (op.p.length < 2) return 'root';
      if (op.p[0] === 'P' && (C.DENY || []).indexOf(op.p[1]) >= 0) return 'path';
      if ((op.o === 's' || op.o === 'd') && P.namesKeyField(op.p)) return 'key';
      if (op.o === 's' && P.isElementPath(op.p) && !isPlainObject(op.v)) return 'element';
      if (op.o === 'ai' && !P.isKeyedSeg(op.k)) return 'k';
      if ((op.o === 'ai' || op.o === 'am') && op.a != null && !P.isKeyedSeg(op.a)) return 'anchor';
      if ((op.o === 'ar' || op.o === 'am') && !P.isKeyedSeg(op.p[op.p.length - 1])) return 'path';
    }
    if (hasOwn(op, 'v')) {
      const e = badOpValue(op);
      if (e) return 'value:' + e;
      if (P.rawSize(op.v) > LIM.OP_VALUE_BYTES) return 'value:size';
    }
    return null;
  }
  function validateTx(tx) {
    if (!tx || typeof tx !== 'object') return 'shape';
    if (!Number.isSafeInteger(tx.cid) || tx.cid < 0) return 'cid';
    if (!Array.isArray(tx.ops)) return 'ops';
    if (tx.ops.length > LIM.TX_OPS) return 'ops:count';
    let bytes = 0;
    for (let i = 0; i < tx.ops.length; i++) {
      const e = validOp(tx.ops[i]);
      if (e) return 'op[' + i + ']:' + e;
      bytes += P.rawSize(tx.ops[i]);
      if (bytes > LIM.TX_BYTES) return 'bytes';
    }
    return null;
  }
  function Host(opts) {
    const o = opts || {};
    const inv = o.invariants;
    if (!inv || typeof inv.layer !== 'function' || typeof inv.project !== 'function' || typeof inv.layers !== 'function') {
      throw new Error('FM.collab.Host needs invariants {layer, project, layers}: without them the host would sequence documents no sanitizer ever saw');
    }
    const now = o.now || function () { return Date.now(); };
    const rand = o.rand || Math.random;

    const base = o.base || { project: {}, layers: [] };
    const members = Object.create(null);
    const leases = Object.create(null);
    const ring = [];
    let ringBytes = 0;
    const lastBy = new Map();
    const lastW = new Map();
    const diag = [];

    const H = {
      base: base,
      epoch: o.epoch || ('e' + Math.floor(rand() * 0x100000000).toString(36)),
      seq: 0,
      ownerMid: o.ownerMid || 'o',
      members: members, leases: leases, ring: ring, lastBy: lastBy, lastW: lastW, diag: diag
    };
    H.ownerSelf = {
      mid: H.ownerMid,
      name: (o.ownerInfo && typeof o.ownerInfo.name === 'string') ? o.ownerInfo.name.slice(0, LIM.NAME) : '',
      color: (o.ownerInfo && /^#[0-9a-f]{6}$/i.test(o.ownerInfo.color || '')) ? o.ownerInfo.color : '#888888'
    };
    function note(e) {
      const last = diag[diag.length - 1];
      if (last && last.what === e.what && last.mid === e.mid && last.why === e.why) {
        last.n = (last.n || 1) + 1; last.t = e.t; return;
      }
      diag.push(e);
      while (diag.length > LIM.DIAG) diag.shift();
    }
    H.join = function (mid, info) {
      const i = info || {};
      members[mid] = {
        mid: mid, role: ROLES[i.role] ? i.role : 'viewer',
        name: typeof i.name === 'string' ? i.name.slice(0, LIM.NAME) : '',
        color: /^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : '#888888',
        lastCid: -1, acks: [], tokens: LIM.TX_BURST, tokenAt: now(), flagged: false,
        fixTokens: LIM.FIX_BURST, fixAt: now()
      };
      return members[mid];
    };
    H.part = function (mid) {
      delete members[mid];
      Object.keys(leases).forEach(function (lid) { if (leases[lid] === mid) delete leases[lid]; });
    };
    H.setRole = function (mid, role) {
      if (!members[mid] || !ROLES[role]) return;
      members[mid].role = role;
      if (role !== 'editor') Object.keys(leases).forEach(function (lid) { if (leases[lid] === mid) delete leases[lid]; });
    };
    H.grantLease = function (lid, mid) { if (!leases[lid]) { leases[lid] = mid; return true; } return leases[lid] === mid; };
    H.releaseLease = function (lid) { delete leases[lid]; };
    function rateDrop(m, cid) {
      const t = now();
      let ack = null;
      if (m.rateNoticeAt == null || t - m.rateNoticeAt >= 250) {
        m.rateNoticeAt = t;
        const tokens = Math.min(LIM.TX_BURST, m.tokens + (t - m.tokenAt) / 1000 * LIM.TX_PER_SEC);
        ack = { t: 'rl', cid: cid, at: Math.max(0, Math.ceil((1 - tokens) * 1000 / LIM.TX_PER_SEC)) };
      }
      return { ack: ack, b: null, dropped: 'rate' };
    }

    function takeToken(m) {
      const t = now();
      const refill = (t - m.tokenAt) / 1000 * LIM.TX_PER_SEC;
      m.tokens = Math.min(LIM.TX_BURST, m.tokens + refill);
      m.tokenAt = t;
      if (m.tokens < 1) return false;
      m.tokens -= 1;
      return true;
    }
    function cas(op) {
      if (op.o === 'lr' || op.o === 'ar') {
        const el = (op.o === 'lr') ? layerById(base, op.id) : D.valueAt(base, op.p);
        if (el === undefined) return 'noop';
        if (op.bh == null) return 'ok';
        return (cyrb53(canon(el)) === op.bh) ? 'ok' : 'clash';
      }
      if (op.o === 'li' || op.o === 'ai') {
        const el = (op.o === 'li') ? layerById(base, op.id) : D.valueAt(base, op.p.concat(op.k));
        if (el === undefined) return 'ok';
        if (!hasOwn(op, 'b')) return 'ok';
        if (eq(el, decodeB(op.b))) return 'ok';
        const want = clone(op.v);
        if (isPlainObject(want)) {
          if (op.o === 'li') want.id = op.id;
          else want[P.keyedField(op.k)] = P.keyedValue(op.k);
          if (eq(el, want)) return 'ok';
        }
        return 'clash';
      }
      if (op.o === 'mv' || op.o === 'am') return 'ok';
      const cur = D.valueAt(base, op.p);
      if (!hasOwn(op, 'b')) return 'ok';
      if (eq(cur, decodeB(op.b))) return 'ok';
      if (op.o === 's' && eq(cur, op.v)) return 'noop';
      if (op.o === 'd' && cur === undefined) return 'noop';
      return 'clash';
    }
    function resolveOp(op, m) {
      const r = { o: op.o };
      if (op.o === 'li' || op.o === 'mv' || op.o === 'lr') {
        r.id = op.id;
        if (op.o !== 'lr') r.a = D.resolveAnchor(base.layers || [], 'id', op.a);
        if (op.o === 'li') r.v = clone(op.v);
        if (op.o === 'lr' && op.f === 1) r.f = 1;
      } else {
        r.p = op.p.slice();
        if (op.o === 's') { r.v = clone(op.v); stampList(r, m); stampNotes(r, m); }
        if (op.o === 'ai') {
          r.k = op.k; r.v = clone(op.v);
          const arr = D.valueAt(base, op.p);
          const field = P.keyedField(op.k);
          r.a = Array.isArray(arr) ? D.resolveAnchor(arr, field, op.a == null ? null : P.keyedValue(op.a)) : null;
          if (r.a != null) r.a = P.keyedSeg(field, r.a);
          stampAuthor(r, m);
          stampNotes(r, m);
        }
        if (op.o === 'am') {
          const arr = D.valueAt(base, op.p.slice(0, -1));
          const field = P.keyedField(op.p[op.p.length - 1]);
          r.a = Array.isArray(arr) ? D.resolveAnchor(arr, field, op.a == null ? null : P.keyedValue(op.a)) : null;
          if (r.a != null) r.a = P.keyedSeg(field, r.a);
        }
      }
      return r;
    }
    const COMMENT_KEYS = { id: 1, by: 1, at: 1, text: 1, lid: 1, t: 1, resolved: 1, replies: 1, ls: 1, lo: 1 };
    const REPLY_KEYS = { id: 1, by: 1, at: 1, text: 1 };
    const gone = new Map();
    function goneKey(isReply, id) { return (isReply ? 'r:' : 'c:') + id; }
    function remember(el, isReply) {
      if (!isPlainObject(el) || typeof el.id !== 'string') return;
      gone.delete(goneKey(isReply, el.id));
      gone.set(goneKey(isReply, el.id), { by: clone(el.by), at: el.at, text: el.text });
      if (!isReply && Array.isArray(el.replies)) el.replies.forEach(function (r) { remember(r, true); });
      while (gone.size > 2000) gone.delete(gone.keys().next().value);
    }
    H._gone = gone;
    function goneRefused(m, op) {
      if (!m || m.role !== 'commenter' || !isCommentInsert(op) || !P.isKeyedSeg(op.k)) return false;
      const was = gone.get(goneKey(op.p.length === 4, P.keyedValue(op.k)));
      return !!was && !(was.by && was.by.mid === m.mid);
    }
    function stampAuthor(r, m) {
      const p = r.p;
      const isComment = isCommentsPath(p) && (p.length === 2 || (p.length === 4 && p[3] === 'replies'));
      if (!isComment || !isPlainObject(r.v)) return;
      const isReply = p.length === 4;
      const cur = D.valueAt(base, p.concat(r.k));
      if (isPlainObject(cur)) {
        const v = clone(cur);
        if (typeof r.v.text === 'string') v.text = r.v.text.slice(0, LIM.COMMENT);
        if (!isReply && hasOwn(r.v, 'resolved')) v.resolved = r.v.resolved === true;
        r.v = v;
        const arr = D.valueAt(base, p);
        const field = P.keyedField(r.k);
        const prev = Array.isArray(arr) ? anchorOf(arr, field, P.keyedValue(r.k)) : null;
        r.a = prev == null ? null : P.keyedSeg(field, prev);
        return;
      }
      sanitizeComment(r.v, m, isReply);
      r.v.id = P.keyedValue(r.k);
      const was = gone.get(goneKey(isReply, r.v.id));
      if (was) restore(r.v, was);
    }
    function restore(v, was) {
      v.by = clone(was.by); v.at = was.at;
      if (typeof was.text === 'string') v.text = was.text;
    }
    function stampList(r, m) {
      if (!isCommentsPath(r.p) || r.p.length !== 2 || !Array.isArray(r.v)) return;
      if (base.project && Array.isArray(base.project.comments)) return;
      const seen = Object.create(null);
      r.v = r.v.filter(function (c) {
        if (!isPlainObject(c) || typeof c.id !== 'string' || !P.KEYVAL_RE.test(c.id) || seen[c.id]) return false;
        seen[c.id] = 1;
        return true;
      }).slice(0, LIM.COMMENTS);
      r.v.forEach(function (c) {
        sanitizeComment(c, m, false);
        const was = gone.get(goneKey(false, c.id));
        if (was) restore(c, was);
      });
    }
    function listToInserts(op) {
      const out = [];
      const have = base.project.comments;
      const seen = Object.create(null);
      let prev = null;
      for (let i = 0; i < have.length; i++) if (have[i] && typeof have[i].id === 'string') { seen[have[i].id] = 1; prev = have[i].id; }
      (op.v || []).forEach(function (c) {
        if (!isPlainObject(c) || typeof c.id !== 'string' || !P.KEYVAL_RE.test(c.id) || seen[c.id]) return;
        seen[c.id] = 1;
        out.push({ o: 'ai', p: ['P', 'comments'], k: P.keyedSeg('id', c.id), a: prev == null ? null : P.keyedSeg('id', prev), v: clone(c) });
        prev = c.id;
      });
      return out;
    }
    function sanitizeComment(v, m, isReply) {
      const keep = isReply ? REPLY_KEYS : COMMENT_KEYS;
      Object.keys(v).forEach(function (k) { if (keep[k] !== 1) delete v[k]; });
      v.text = (typeof v.text === 'string') ? v.text.slice(0, LIM.COMMENT) : '';
      if (typeof v.lid !== 'string' || !P.KEYVAL_RE.test(v.lid)) delete v.lid;
      if (typeof v.t !== 'number' || !isFinite(v.t)) delete v.t;
      ['ls', 'lo'].forEach(function (k) { if (!v.lid || typeof v[k] !== 'number' || !isFinite(v[k]) || v[k] < 0 || v[k] > 86400) delete v[k]; });
      if (v.resolved !== true) delete v.resolved;
      v.by = authorOf(m);
      v.at = now();
      if (isReply) return;
      if (!Array.isArray(v.replies)) { v.replies = []; return; }
      v.replies = v.replies.slice(0, LIM.REPLIES);
      const seen = Object.create(null);
      for (let i = v.replies.length - 1; i >= 0; i--) {
        const rep = v.replies[i];
        if (!isPlainObject(rep) || typeof rep.id !== 'string' || !P.KEYVAL_RE.test(rep.id) || seen[rep.id]) { v.replies.splice(i, 1); continue; }
        seen[rep.id] = 1;
        sanitizeComment(rep, m, true);
        const was = gone.get(goneKey(true, rep.id));
        if (was) restore(rep, was);
      }
    }
    function authorOf(m) {
      return { mid: m ? m.mid : H.ownerMid, name: m ? m.name : '', color: m ? m.color : '#888888' };
    }
    const goneNotes = new Map();
    H._goneNotes = goneNotes;
    function isNotesPath(p) { return Array.isArray(p) && p[0] === 'P' && p[1] === 'notes'; }
    function rememberNote(el) {
      if (!isPlainObject(el) || typeof el.id !== 'string') return;
      goneNotes.delete(el.id);
      goneNotes.set(el.id, isPlainObject(el.by) ? clone(el.by) : null);
      while (goneNotes.size > 2000) goneNotes.delete(goneNotes.keys().next().value);
    }
    function stampNote(v, id, have, m) {
      if (!isPlainObject(v)) return;
      const i = typeof id === 'string' ? P.indexOfKey(have, 'id', id) : -1;
      const cur = i >= 0 ? have[i] : undefined;
      let was;
      if (isPlainObject(cur)) was = isPlainObject(cur.by) ? cur.by : null;
      else if (typeof id === 'string' && goneNotes.has(id)) was = goneNotes.get(id);
      if (was === undefined) v.by = authorOf(m);
      else if (was) v.by = clone(was);
      else delete v.by;
    }
    function stampNotes(r, m) {
      const p = r.p;
      if (!isNotesPath(p) || !base.project) return;
      const have = Array.isArray(base.project.notes) ? base.project.notes : [];
      if (r.o === 'ai' && p.length === 2) {
        stampNote(r.v, P.isKeyedSeg(r.k) && P.keyedField(r.k) === 'id' ? P.keyedValue(r.k) : (isPlainObject(r.v) ? r.v.id : null), have, m);
      } else if (r.o === 's' && p.length === 3 && P.isKeyedSeg(p[2]) && P.keyedField(p[2]) === 'id') {
        stampNote(r.v, P.keyedValue(p[2]), have, m);
      } else if (r.o === 's' && p.length === 2 && Array.isArray(r.v)) {
        const ids = Object.create(null);
        r.v.forEach(function (n) { if (isPlainObject(n) && typeof n.id === 'string') ids[n.id] = 1; });
        have.forEach(function (n) { if (isPlainObject(n) && typeof n.id === 'string' && !ids[n.id]) rememberNote(n); });
        r.v.forEach(function (n) { if (isPlainObject(n)) stampNote(n, n.id, have, m); });
      }
    }
    function ownerMember() {
      return members[H.ownerMid] || H.ownerSelf;
    }
    function overLimit(op) {
      if (op.o === 'li' && (base.layers || []).length >= LIM.LAYERS && P.indexOfKey(base.layers || [], 'id', op.id) < 0) return 'layers';
      if (op.o === 'ai' && isCommentsPath(op.p) && op.p.length === 2) {
        const list = base.project && base.project.comments;
        if (Array.isArray(list) && list.length >= LIM.COMMENTS) return 'comments';
      }
      if (op.o === 'ai' && isCommentsPath(op.p) && op.p.length === 4 && op.p[3] === 'replies') {
        const rs = D.valueAt(base, op.p);
        if (Array.isArray(rs) && rs.length >= LIM.REPLIES) return 'replies';
      }
      if (op.o === 's' && isCommentsPath(op.p)) {
        const last = op.p[op.p.length - 1];
        if (last === 'text' && (typeof op.v !== 'string' || op.v.length > LIM.COMMENT)) return 'comment';
        if (last === 'resolved' && typeof op.v !== 'boolean') return 'comment';
      }
      if (op.o === 'ai' && isCommentsPath(op.p) && commentTooLong(op.v)) return 'comment';
      return null;
    }
    function commentTooLong(v) {
      if (!isPlainObject(v)) return false;
      if (typeof v.text === 'string' && v.text.length > LIM.COMMENT) return true;
      const rs = v.replies;
      if (Array.isArray(rs)) {
        for (let i = 0; i < rs.length; i++) {
          if (isPlainObject(rs[i]) && typeof rs[i].text === 'string' && rs[i].text.length > LIM.COMMENT) return true;
        }
      }
      return false;
    }
    function applyAndFix(ops, m, rejOut, indexOf, resyncOut) {
      const beforeOrder = Array.isArray(base.layers) ? base.layers.slice() : [];
      const beforeLayers = Object.create(null);
      const structuralTx = ops.some(function (op) {
        return op.o === 'li' || op.o === 'lr' || op.o === 'mv' ||
          (op.p && op.p[0] === 'L' && (op.p.length <= 2 || op.p[op.p.length - 1] === 'parent'));
      });
      beforeOrder.forEach(function (l) {
        if (!l) return;
        if (structuralTx || ops.some(function (op) { return layerOf(op) === l.id; })) beforeLayers[l.id] = clone(l);
      });
      const beforeProject = ops.some(function (op) { return op.p && op.p[0] === 'P'; }) ? clone(base.project) : null;
      const beforeGone = new Map(gone), beforeNotes = new Map(goneNotes);
      const accepted = [];
      const touched = Object.create(null);
      let projectTouched = false, structural = false;
      const guest = !!m && m !== ownerMember() && m.mid !== H.ownerMid;
      let cBytes = -1;
      function commentsOver(op) {
        if (!guest || !op || !isCommentsPath(op.p) || !hasOwn(op, 'v')) return false;
        if (cBytes < 0) cBytes = canon((base.project && base.project.comments) || []).length;
        const add = canon(op.v).length + (op.o === 'ai' ? 192 : 0);
        if (cBytes + add > LIM.COMMENT_BYTES) return true;
        cBytes += add;
        return false;
      }
      const rej0 = rejOut.length;
      try {
      for (let i = 0; i < ops.length; i++) {
        if (guest && ops[i].o === 's' && isCommentsPath(ops[i].p) && ops[i].p.length === 2 &&
            base.project && Array.isArray(base.project.comments)) {
          const ins = listToInserts(ops[i]);
          if (resyncOut) resyncOut.push(indexOf(i));
          for (let j = 0; j < ins.length; j++) {
            if (goneRefused(m, ins[j])) continue;
            if (overLimit(ins[j]) || commentsOver(ins[j])) { rejOut.push([indexOf(i), 'limit']); break; }
            const rop = resolveOp(ins[j], m);
            if (D.apply(base, rop) === 'ok') { accepted.push(rop); projectTouched = true; }
          }
          continue;
        }
        if (isCommentsPath(ops[i].p) && ops[i].o === 'ai' && !commentKeyOk(ops[i])) { rejOut.push([indexOf(i), 'bad']); continue; }
        const lim = overLimit(ops[i]) || (commentsOver(ops[i]) ? 'comments' : null);
        if (lim) { rejOut.push([indexOf(i), 'limit']); continue; }
        if (ops[i].o === 'ar' && isCommentsPath(ops[i].p) && (ops[i].p.length === 3 || ops[i].p.length === 5)) {
          remember(D.valueAt(base, ops[i].p), ops[i].p.length === 5);
        }
        if (ops[i].o === 'ar' && isNotesPath(ops[i].p) && ops[i].p.length === 3) rememberNote(D.valueAt(base, ops[i].p));
        const op = resolveOp(ops[i], m);
        const res = D.apply(base, op);
        if (res === 'noop') continue;
        if (res !== 'ok') { rejOut.push([indexOf(i), res === 'gone' ? 'gone' : 'bad']); continue; }
        accepted.push(op);
        const lid = layerOf(op);
        if (lid) touched[lid] = 1;
        if (op.p && op.p[0] === 'P') projectTouched = true;
        if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') structural = true;
        if (op.p && op.p[0] === 'L' && op.p[op.p.length - 1] === 'parent') structural = true;
        if (op.p && op.p[0] === 'L' && op.p.length <= 2) structural = true;
      }
        return { accepted: accepted, fix: invariantFix(touched, projectTouched, structural) };
      } catch (e) {
        note({ t: now(), what: 'invariant-throw', err: String(e && e.message || e).slice(0, 200) });
        if (Array.isArray(base.layers)) {
          base.layers.splice(0, base.layers.length, ...beforeOrder.map(function (l) { return l && beforeLayers[l.id] || l; }));
        }
        if (beforeProject) base.project = beforeProject;
        gone.clear(); beforeGone.forEach(function (v, k) { gone.set(k, v); });
        goneNotes.clear(); beforeNotes.forEach(function (v, k) { goneNotes.set(k, v); });
        const refused = Object.create(null);
        for (let i = rej0; i < rejOut.length; i++) refused[rejOut[i][0]] = 1;
        for (let i = 0; i < ops.length; i++) if (!refused[indexOf(i)]) rejOut.push([indexOf(i), 'bad']);
        return { accepted: [], fix: [] };
      }
    }

    function invariantFix(touched, projectTouched, structural) {
      const out = { ops: [], recs: [] };
      Object.keys(touched).forEach(function (lid) {
        const bl = layerById(base, lid);
        if (!bl) return;
        const c = clone(bl);
        inv.layer(c);
        D.diffNode(['L', lid], bl, c, out);
      });
      if (projectTouched && base.project) {
        const c = clone(base.project);
        inv.project(c);
        D.diffNode(['P'], base.project, c, out);
      }
      if (structural && Array.isArray(base.layers)) {
        const cl = clone(base.layers);
        const order = inv.layers(cl);
        for (let i = 0; i < cl.length; i++) {
          const want = cl[i], have = layerById(base, want.id);
          if (have && !eq(have.parent, want.parent)) {
            const p = ['L', want.id, 'parent'];
            if (want.parent == null && !hasOwn(want, 'parent')) out.ops.push({ o: 'd', p: p });
            else out.ops.push({ o: 's', p: p, v: clone(want.parent) });
            out.recs.push({ p: p, o: 's', b: have ? clone(have.parent) : undefined });
          }
        }
        if (order) orderFix(order, out);
      }
      for (let i = 0; i < out.ops.length; i++) D.apply(base, out.ops[i]);
      return out.ops;
    }
    function orderFix(order, out) {
      const cur = (base.layers || []).map(function (l) { return l && l.id; });
      if (order.length !== cur.length || order.slice().sort().join(',') !== cur.slice().sort().join(',')) {
        note({ t: now(), what: 'order-unexpressible', have: cur.length, want: order.length });
        H.warn = 'order';
        return;
      }
      const idx = Object.create(null);
      for (let i = 0; i < cur.length; i++) idx[cur[i]] = i;
      const seqIdx = order.map(function (id) { return idx[id]; });
      const keep = Object.create(null);
      const lis = D.lisIndices(seqIdx);
      for (let i = 0; i < lis.length; i++) keep[order[lis[i]]] = 1;
      let prev = null;
      for (let i = 0; i < order.length; i++) {
        if (!keep[order[i]]) { out.ops.push({ o: 'mv', id: order[i], a: prev }); out.recs.push({ p: ['L', order[i]], o: 'mv', aBefore: null }); }
        prev = order[i];
      }
    }
    function currentStateOps(op) {
      const out = [];
      if (op.o === 'lr' || op.o === 'mv' || op.o === 'li') {
        const L = layerById(base, op.id);
        if (L) out.push({ o: 'li', id: op.id, a: anchorOf(base.layers, 'id', op.id), v: clone(L) });
        else out.push({ o: 'lr', id: op.id });
        return out;
      }
      if (!Array.isArray(op.p)) return out;
      const p = (op.o === 'ai') ? op.p.concat(op.k) : op.p;
      const cur = D.valueAt(base, p);
      if (cur !== undefined) { out.push(presentOp(p, cur)); return out; }
      let at = p;
      for (let n = 2; n <= p.length; n++) {
        const pre = p.slice(0, n);
        if (D.valueAt(base, pre) === undefined) { at = pre; break; }
      }
      const last = at[at.length - 1];
      if (at.length === 2 && at[0] === 'L') out.push({ o: 'lr', id: last });
      else if (P.isKeyedSeg(last)) out.push({ o: 'ar', p: at });
      else out.push({ o: 'd', p: at });
      return out;
    }
    function presentOp(p, cur) {
      const last = p[p.length - 1];
      if (p.length >= 3 && P.isKeyedSeg(last) && isPlainObject(cur)) {
        const arrPath = p.slice(0, -1);
        const arr = D.valueAt(base, arrPath);
        const field = P.keyedField(last);
        const prev = Array.isArray(arr) ? anchorOf(arr, field, P.keyedValue(last)) : null;
        return { o: 'ai', p: arrPath, k: last, a: prev == null ? null : P.keyedSeg(field, prev), v: clone(cur) };
      }
      return { o: 's', p: p, v: clone(cur) };
    }
    H._presentOp = presentOp;

    function sequence(by, accepted, fix) {
      if (!accepted.length && !fix.length) return null;
      H.seq += 1;
      const ord = D.orderStatementsFor(base, accepted.concat(fix));
      const batch = { t: 'b', seq: H.seq, by: by, ops: accepted, fix: fix };
      if (ord.length) batch.ord = ord;
      const bytes = canon(batch).length;
      ring.push({ seq: H.seq, by: by, ops: accepted, fix: fix, ord: batch.ord, bytes: bytes });
      ringBytes += bytes;
      while (ring.length > LIM.RING_BATCHES || (ringBytes > LIM.RING_BYTES && ring.length > 1)) {
        ringBytes -= ring.shift().bytes;
      }
      H.lastByMid = by;
      const all = accepted.concat(fix);
      for (let i = 0; i < all.length; i++) {
        const op = all[i];
        const k = P.key(op.p || ['L', op.id]);
        lastBy.set(k, by); lastW.set(k, { seq: H.seq, by: by });
        if (lastBy.size > 10000) lastBy.delete(lastBy.keys().next().value);
        if (lastW.size > 10000) lastW.delete(lastW.keys().next().value);
      }
      if (typeof o.live === 'function') { try { o.live(all, by, batch); } catch (e) { note({ t: now(), what: 'live', err: String(e) }); } }
      if (typeof o.afterBatch === 'function') { try { o.afterBatch(batch); } catch (e) {} }
      return batch;
    }
    H.local = function (ops) {
      const rej = [];
      const pass = [];
      const idx = [];
      for (let i = 0; i < (ops || []).length; i++) {
        const op = ops[i];
        if (validOp(op)) { rej.push([i, 'bad']); continue; }
        const lid = layerOf(op);
        if (lid && leases[lid] && leases[lid] !== H.ownerMid && !(op.o === 'lr' && op.f === 1)) { rej.push([i, 'lease']); continue; }
        if (op.o === 'lr' && op.f === 1 && leases[lid]) delete leases[lid];
        pass.push(op); idx.push(i);
      }
      const r = applyAndFix(pass, ownerMember(), rej, function (i) { return idx[i]; });
      const b = sequence(H.ownerMid, r.accepted, r.fix);
      return { b: b, rej: rej };
    };
    function refreshDup(m, tx, ack) {
      const stale = [];
      for (let i = 0; i < tx.ops.length; i++) {
        const op = tx.ops[i];
        if (op.o === 's' || op.o === 'd') {
          if (!Array.isArray(op.p)) continue;
          const cur = D.valueAt(base, op.p);
          if (op.o === 'd' ? cur === undefined : (cur !== undefined && canon(cur) === canon(op.v))) continue;
        }
        stale.push(op);
      }
      if (!stale.length) return ack;
      const ft = now();
      m.fixTokens = Math.min(LIM.FIX_BURST, (m.fixTokens == null ? LIM.FIX_BURST : m.fixTokens) + (ft - (m.fixAt || ft)) / 1000 * LIM.FIX_PER_SEC);
      m.fixAt = ft;
      const fix = (ack.fix || []).slice();
      const seen = Object.create(null);
      let fixN = 0, fixBytes = 0, cut = false;
      stale.forEach(function (op) {
        if (cut) return;
        currentStateOps(op).forEach(function (f) {
          if (cut) return;
          const k = f.o + '|' + P.key(f.o === 'ai' ? f.p.concat(f.k) : (f.p || ['L', f.id]));
          if (seen[k]) return;
          const n = canon(f).length;
          if (n > m.fixTokens || fixN >= LIM.FIX_OPS || fixBytes + n > LIM.FIX_BYTES) { cut = true; return; }
          seen[k] = 1; fix.push(f);
          fixN++; fixBytes += n; m.fixTokens -= n;
        });
      });
      const out = Object.assign({}, ack, { fix: fix });
      delete out.ord;
      if (cut) out.resync = 1;
      return out;
    }
    H.receive = function (mid, tx) {
      const m = members[mid];
      if (!m) return { ack: null, b: null, dropped: 'unknown' };

      const bad = validateTx(tx);
      if (bad) {
        note({ t: now(), mid: mid, what: 'bad-tx', why: bad });
        return { ack: { t: 'ack', cid: (tx && tx.cid) || 0, seq: null, at: H.seq, ops: [], fix: [], rej: [['*', 'bad']], lost: [] }, b: null };
      }
      if (m.rateHole != null && tx.cid > m.rateHole) return rateDrop(m, m.rateHole);
      if (!takeToken(m)) {
        m.flagged = true;
        note({ t: now(), mid: mid, what: 'rate' });
        if (!m.rl) return { ack: null, b: null, dropped: 'rate' };
        if (m.rateHole == null && tx.cid > m.lastCid) { m.rateHole = tx.cid; m.rateNoticeAt = null; }
        return rateDrop(m, m.rateHole != null ? m.rateHole : tx.cid);
      }
      if (tx.cid === m.rateHole) m.rateHole = null;
      if (tx.cid <= m.lastCid) {
        for (let i = m.acks.length - 1; i >= 0; i--) if (m.acks[i].cid === tx.cid) return { ack: refreshDup(m, tx, m.acks[i]), b: null, dup: true };
        return { ack: null, b: null, dup: true };
      }

      const rej = [], lost = [], pass = [], idx = [];
      for (let i = 0; i < tx.ops.length; i++) {
        const op = tx.ops[i];
        if (!allowed(m.role, op, base, mid) && !lateList(m.role, op, base)) { rej.push([i, 'role']); continue; }
        if (goneRefused(m, op)) { rej.push([i, 'role']); continue; }
        const lid = layerOf(op);
        if (lid && leases[lid] && leases[lid] !== mid && !(op.o === 'lr' && op.f === 1)) { rej.push([i, 'lease']); continue; }
        if (tx.q === 1) {
          const c = cas(op);
          if (c === 'clash') { lost.push([i, 'clash']); continue; }
          if (c === 'noop') continue;
        }
        if (op.o === 'lr' && op.f === 1 && leases[lid]) delete leases[lid];
        pass.push(op); idx.push(i);
      }

      const resync = [];
      const r = applyAndFix(pass, m, rej, function (i) { return idx[i]; }, resync);
      const fix = r.fix.slice();
      const seen = Object.create(null);
      const ft = now();
      m.fixTokens = Math.min(LIM.FIX_BURST, (m.fixTokens == null ? LIM.FIX_BURST : m.fixTokens) + (ft - (m.fixAt || ft)) / 1000 * LIM.FIX_PER_SEC);
      m.fixAt = ft;
      let fixN = 0, fixBytes = 0, cut = false;
      rej.concat(lost, resync.map(function (i) { return [i, 'resync']; })).forEach(function (e) {
        if (cut) return;
        const oi = e[0];
        const op = (oi === '*') ? null : tx.ops[oi];
        if (!op) return;
        currentStateOps(op).forEach(function (f) {
          if (cut) return;
          const k = f.o + '|' + P.key(f.o === 'ai' ? f.p.concat(f.k) : (f.p || ['L', f.id]));
          if (seen[k]) return;
          const n = canon(f).length;
          if (fixN >= LIM.FIX_OPS || fixBytes + n > LIM.FIX_BYTES || n > m.fixTokens) { cut = true; return; }
          seen[k] = 1; fix.push(f);
          fixN++; fixBytes += n; m.fixTokens -= n;
        });
      });

      const b = sequence(mid, r.accepted, r.fix);
      m.lastCid = tx.cid;
      const ack = { t: 'ack', cid: tx.cid, seq: b ? b.seq : null, at: H.seq, ops: r.accepted, fix: fix, rej: rej, lost: lost };
      if (b && b.ord) ack.ord = b.ord;
      if (cut) ack.resync = 1;
      const repaired = fix.length > r.fix.length;
      m.acks.push(repaired ? Object.assign({}, ack, { fix: r.fix, resync: 1 }) : ack);
      while (m.acks.length > LIM.ACK_CACHE) m.acks.shift();
      return { ack: ack, b: b };
    };
    H.hash = function () { return cyrb53(canon({ project: base.project, layers: base.layers })); };
    H.snapshot = function () {
      return { t: 'snap', epoch: H.epoch, seq: H.seq, h: H.hash(), D: clone({ project: base.project, layers: base.layers }) };
    };
    H.tail = function (from) {
      if (from > H.seq) return null;
      if (!ring.length) return { t: 'tail', from: from, batches: [] };
      if (from < ring[0].seq - 1) return null;
      const out = [];
      for (let i = 0; i < ring.length; i++) if (ring[i].seq > from) out.push({ t: 'b', seq: ring[i].seq, by: ring[i].by, ops: ring[i].ops, fix: ring[i].fix, ord: ring[i].ord });
      return { t: 'tail', from: from, batches: out };
    };
    H.bumpEpoch = function (e) {
      H.epoch = e || ('e' + Math.floor(rand() * 0x100000000).toString(36));
      H.seq = 0; ring.length = 0; ringBytes = 0;
      Object.keys(members).forEach(function (k) { members[k].lastCid = -1; members[k].acks.length = 0; });
      return H.epoch;
    };

    return H;
  }

  Host.allowed = allowed;
  Host.validateTx = validateTx;
  Host.validOp = validOp;
  Host.layerOf = layerOf;
  Host.decodeB = decodeB;
  C.Host = Host;

})(window.FM);
