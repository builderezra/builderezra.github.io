window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const P = C.path, D = C.diff;
  const LIM = C.LIMITS;
  const canon = P.canon, eq = P.eq, clone = P.clone, cyrb53 = P.cyrb53;
  const DENY = ['ofTemplate', 'ofTemplateRev', 'ofElement', 'returnTo', 'fromTemplate'];

  function viewOfProject(project) {
    const out = {};
    const ks = Object.keys(project || {});
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i];
      if (DENY.indexOf(k) >= 0) continue;
      if (!P.syncable(k)) continue;
      out[k] = project[k];
    }
    return out;
  }

  function pathOf(op) { return op.p || ['L', op.id]; }
  function commentStamp(op) {
    const p = op && op.p;
    if (!Array.isArray(p) || p[0] !== 'P' || p[1] !== 'comments') return false;
    return op.o === 'ai' || (op.o === 's' && p.length === 2);
  }
  function noteStamp(op) {
    const p = op && op.p;
    return Array.isArray(p) && p.length === 2 && p[0] === 'P' && p[1] === 'notes' && (op.o === 'ai' || op.o === 's');
  }
  function isStructuralOp(op) { return op.o === 'lr' || op.o === 'ar'; }
  function isMoveOp(op) { return op.o === 'li' || op.o === 'mv' || op.o === 'ai' || op.o === 'am'; }
  function layerIdOf(op) {
    if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') return op.id || null;
    const p = op.p;
    return (Array.isArray(p) && p[0] === 'L' && p.length > 1) ? p[1] : null;
  }
  function ownCorrections(base, live, echo, fix) {
    const wrote = Object.create(null);
    for (let i = 0; i < (echo || []).length; i++) {
      const e = echo[i];
      if (e && (e.o === 's' || e.o === 'd') && Array.isArray(e.p)) wrote[P.key(e.p)] = e;
    }
    const out = [];
    for (let j = 0; j < (fix || []).length; j++) {
      const f = fix[j];
      let take = false;
      if (f && (f.o === 's' || f.o === 'd') && Array.isArray(f.p)) {
        const e = wrote[P.key(f.p)];
        if (e) {
          const v = (e.o === 's') ? e.v : undefined;
          take = eq(D.valueAt(live, f.p), v) && eq(D.valueAt(base, f.p), v);
        }
      }
      out.push(take);
    }
    return out;
  }
  const plain1296 = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };
  const listOf = function (v) { return Array.isArray(v) ? v : []; };
  function withValue(op, v) {
    const out = {};
    Object.keys(op).forEach(function (k) { if (k !== '__proto__') out[k] = op[k]; });
    out.v = v;
    return out;
  }
  function checkIn(op, base, seen, echo, also, bare) {
    const st = FM.storage, H = C.Host;
    if (H && typeof H.validOp === 'function' && H.validOp(op)) return null;
    if (atomicReach(op) || otherKey(op)) return null;
    if (!st || typeof st._sanitizeLayers !== 'function' || typeof st._clampProjectDims !== 'function') return op;
    const p = op.p;
    if (op.o === 'li' || (op.o === 's' && Array.isArray(p) && p.length === 2 && p[0] === 'L')) return layerIn(op, base, seen);
    if (!Array.isArray(p)) return op;
    if (op.o === 'ar' || op.o === 'am') { moveSeen(op, base, seen); return op; }
    if (op.o !== 's' && op.o !== 'd' && op.o !== 'ai') return op;
    if (p[0] === 'L' && p.length >= 3) return judgeIn(op, base, seen, false, echo, also, bare);
    if (p[0] === 'P' && p.length >= 2) return judgeIn(op, base, seen, true, echo, also, bare);
    return op;
  }
  function moveSeen(op, base, seen) {
    const p = op.p, inProject = p[0] === 'P';
    if (p.length < 3 || !(inProject || p[0] === 'L')) return;
    const at = inProject ? 'P' : P.key(p.slice(0, 2));
    const holder = (at in seen) ? seen[at] : (inProject ? (base && base.project) : D.valueAt(base, p.slice(0, 2)));
    if (!plain1296(holder)) return;
    const h = clone(holder);
    if (D.apply(inProject ? { project: h } : { layers: [h] }, op) === 'ok') seen[at] = h;
  }
  function sentThis(op, sent) {
    return !!op && (sent || []).some(function (e) {
      return !!e && e.o === op.o && e.id === op.id && e.k === op.k && eq(e.p, op.p) && eq(e.v, op.v);
    });
  }
  function shedBy(full, fit, field) {
    if (!Array.isArray(full) || !Array.isArray(fit) || fit.length >= full.length) return [];
    const left = Object.create(null), named = function (e) { return !!e && typeof e[field] === 'string' && P.KEYVAL_RE.test(e[field]); };
    fit.forEach(function (e) { if (named(e)) left[e[field]] = 1; });
    return full.filter(function (e) { return named(e) && !left[e[field]]; }).map(function (e) { return P.keyedSeg(field, e[field]); });
  }
  function atomicReach(op) {
    const p = op.p, A = P.ATOMIC;
    if (!Array.isArray(p) || !A) return false;
    const atomic = function (k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(A, k); };
    if (op.o === 'ai' && atomic(p[p.length - 1])) return true;
    for (let i = 1; i < p.length; i++) if (P.isKeyedSeg(p[i]) && atomic(p[i - 1])) return true;
    return false;
  }
  function otherKey(op) {
    const p = op.p, K = P.KEYED;
    if (!Array.isArray(p) || !K) return false;
    const other = function (list, seg) {
      return P.isKeyedSeg(seg) && P.keyedField(seg) !== (typeof list === 'string' && Object.prototype.hasOwnProperty.call(K, list) ? K[list] : 'id');
    };
    if (op.o === 'ai' && other(p[p.length - 1], op.k)) return true;
    for (let i = 1; i < p.length; i++) if (other(p[i - 1], p[i])) return true;
    return false;
  }
  function orderFits(st) {
    if (!plain1296(st) || !Array.isArray(st.k)) return false;
    if (!st.k.every(function (k) { return k == null || typeof k === 'string' || typeof k === 'number'; })) return false;
    if (st.p == null) return st.f == null || st.f === 'id';
    return P.valid(st.p) && st.p.length > 1 && (st.f === 'id' || st.f === 'uid') && !atomicReach({ o: 'ai', p: st.p });
  }
  function judgeIn(op, base, seen, inProject, echo, also, bare) {
    const st = FM.storage, p = op.p;
    const at = inProject ? 'P' : P.key(p.slice(0, 2));
    const holder = (at in seen) ? seen[at] : (inProject ? (base && base.project) : D.valueAt(base, p.slice(0, 2)));
    if (!plain1296(holder)) return (echo && echo()) ? op : null;
    const box = function (h) { return inProject ? { project: h } : { layers: [h] }; };
    const scratch = clone(holder);
    const tried = D.apply(box(scratch), op);
    if (tried !== 'ok') return (tried === 'noop' || (echo && echo())) ? op : null;
    const judged = clone(scratch);
    try { if (inProject) st._clampProjectDims(judged); else st._sanitizeLayers([judged]); } catch (e) { return null; }
    const where = (op.o === 'ai') ? p.concat(op.k) : p;
    const wrote = D.valueAt(box(scratch), where), kept = D.valueAt(box(judged), where);
    let out = [];
    if (op.o === 'ai' && kept !== undefined) {
      const full = D.valueAt(box(scratch), p), fit = listOf(D.valueAt(box(judged), p));
      out = shedBy(full, fit, P.keyedField(op.k));
      if (full.length - fit.length > out.length) return null;
    }
    const shed = function (h) { out.forEach(function (k) { const ar = { o: 'ar', p: p.concat(k) }; D.apply(box(h), ar); if (also) also.push(ar); }); return h; };
    const up = where.slice(0, -1), left = (op.o === 'd') ? D.valueAt(box(scratch), up) : undefined;
    const parentLost = left !== undefined && D.valueAt(box(judged), up) === undefined, emptied = parentLost && plain1296(left) && !Object.keys(left).length;
    if (emptied && bare) bare.push(up);
    if ((!parentLost || emptied) && (eq(wrote, kept) || holdsAlready(base, op))) { seen[at] = shed(scratch); return op; }
    const whole = (op.o === 'ai') || (op.o === 's' && op.v !== null && typeof op.v === 'object');
    if (!whole || kept === undefined) return null;
    const fixed = withValue(op, clone(kept));
    const again = clone(holder);
    D.apply(box(again), fixed);
    seen[at] = shed(again);
    return fixed;
  }
  function layerIn(op, base, seen) {
    const v = op.v;
    if (!plain1296(v)) return op;
    const id = (op.o === 'li') ? op.id : op.p[1];
    const note = function (taken) {
      const want = {};
      Object.keys(taken.v).forEach(function (k) { if (k !== '__proto__') want[k] = taken.v[k]; });
      want.id = id;
      seen[P.key(['L', id])] = clone(want);
      return taken;
    };
    if (holdsAlready(base, op)) return note(op);
    const st = FM.storage;
    if (!st || typeof st._sanitizeLayers !== 'function') return null;
    const c = clone(v);
    try { st._sanitizeLayers([c]); } catch (e) { return null; }
    return note(eq(c, v) ? op : withValue(op, c));
  }
  function holdsAlready(base, op) {
    if (op.o === 's') return eq(D.valueAt(base, op.p), op.v);
    if (op.o === 'li') {
      const cur = D.valueAt(base, ['L', op.id]);
      if (cur === undefined || !plain1296(op.v)) return false;
      const want = {};
      Object.keys(op.v).forEach(function (k) { if (k !== '__proto__') want[k] = op.v[k]; });
      want.id = op.id;
      return eq(cur, want);
    }
    return false;
  }
  function admitIncoming(ops, opts, stats, base) {
    if (!Array.isArray(ops)) return { ops: [], opts: opts };
    const echoN = (opts && typeof opts.echoN === 'number' && opts.echoN >= 0) ? opts.echoN : -1;
    const opsN = echoN >= 0 ? echoN : (opts && typeof opts.opsN === 'number') ? opts.opsN : ops.length;
    const out = [], seen = Object.create(null), sent = opts && opts.sent, bare = [];
    let echoKept = 0, changed = false, later = [];
    const take = function (op, echo) {
      const also = [], took = checkIn(op, base, seen, echo, also, bare);
      if (!took) { changed = true; return 0; }
      if (took !== op) { stats.keptIn = (stats.keptIn || 0) + 1; changed = true; }
      if (also.length) { stats.shedIn = (stats.shedIn || 0) + also.length; changed = true; }
      out.push(took); also.forEach(function (ar) { out.push(ar); });
      return 1 + also.length;
    };
    const refuse = function () { stats.refusedIn = (stats.refusedIn || 0) + 1; };
    const askAgain = function () { later.forEach(function (op) { if (!take(op, null)) refuse(); }); later = []; };
    for (let i = 0; i < ops.length; i++) {
      if (i === opsN) askAgain();
      const n = take(ops[i], i < echoN ? function () { return sentThis(ops[i], sent); } : null);
      if (i < echoN) { echoKept += n; if (!n) refuse(); }
      else if (!n) later.push(ops[i]);
    }
    askAgain();
    for (let i = 0; i < bare.length; i++) {
      const p = bare[i], inP = p[0] === 'P', h = seen[inP ? 'P' : P.key(p.slice(0, 2))], v = D.valueAt(inP ? { project: h } : { layers: [h] }, p);
      if (plain1296(v) && !Object.keys(v).length && take({ o: 'd', p: p }, null)) changed = true;
    }
    if (!changed) return { ops: ops, opts: opts };
    return { ops: out, opts: echoN >= 0 ? Object.assign({}, opts, { echoN: echoKept }) : opts };
  }
  function setsParent(op) {
    return !!op && (op.o === 'li' || (op.o === 's' && Array.isArray(op.p) && op.p[0] === 'L' && (op.p.length === 2 || op.p[2] === 'parent')));
  }
  function cleanRoomDoc(D0) {
    const st = FM.storage;
    if (!plain1296(D0) || !plain1296(D0.project) || !Array.isArray(D0.layers)) return null;
    if (!st || typeof st._sanitizeLayers !== 'function' || typeof st._clampProjectDims !== 'function') return D0;
    try {
      const named = function (l) { return plain1296(l) && typeof l.id === 'string' && P.KEYVAL_RE.test(l.id); };
      const out = { project: clone(viewOfProject(D0.project)), layers: clone(D0.layers).filter(named) };
      st._clampProjectDims(out.project);
      st._sanitizeLayers(out.layers);
      if (FM.repairParentCycles) FM.repairParentCycles(out.layers);
      return out;
    } catch (e) { return null; }
  }
  function guestBaseOf(D0, A) {
    const c = cleanRoomDoc(D0);
    const from = (c !== null) ? c : ((A && typeof A.view === 'function') ? A.view() : { project: {}, layers: [] });
    return clone({ project: from.project, layers: from.layers });
  }

  function Session(opts) {
    const o = opts || {};
    const A = o.adapter;
    if (!A || typeof A.doc !== 'function' || typeof A.view !== 'function') {
      throw new Error('FM.collab.Session needs a DocAdapter with doc() and view()');
    }
    const now = o.now || function () { return Date.now(); };
    const isOwner = o.role === 'owner';
    const host = o.host || null;
    if (isOwner && !host) throw new Error('an owner Session needs a Host');

    const S = {
      role: o.role || 'editor',
      mid: o.mid || (isOwner ? 'o' : 'g'),
      isOwner: isOwner,
      host: host,
      hostOffset: null,
      adapter: A,
      base: isOwner ? host.base : (o.base || { project: {}, layers: [] }),
      epoch: isOwner ? host.epoch : (o.epoch || null),
      bs: 0,
      cid: 0,
      online: true,
      active: true,
      othersSeq: 0,
      stats: { tx: 0, batches: 0, skipped: 0, deferredN: 0, adopted: 0, reasserted: 0, structWins: 0, resyncs: 0, queued: 0, forcedN: 0 }
    };
    const outstanding = [];
    let catchingUp = false;
    let catchupCopySeen = false;
    let roomHeard = false;
    let roomHad = [], roomGone = [];
    function keepRoomHad() { if (A.saveRoomIds) { try { A.saveRoomIds(roomHad.concat(roomGone), S.gpid); } catch (e) {} } }
    function ownAgain(ops) {
      const off = function (id) { return ops.some(function (op) { return op.o === 'li' && op.id === id; }); };
      if (!roomHad.concat(roomGone).some(off)) return;
      roomHad = roomHad.filter(function (id) { return !off(id); }); roomGone = roomGone.filter(function (id) { return !off(id); });
      keepRoomHad();
    }
    function noteRoomHad(ops) {
      if (isOwner) return;
      let changed = false;
      ops.forEach(function (op) {
        if (op.o !== 'li' && op.o !== 'lr') return;
        const to = op.o === 'li' ? roomHad : roomGone, from = op.o === 'li' ? roomGone : roomHad, at = from.indexOf(op.id);
        if (at >= 0) { from.splice(at, 1); changed = true; }
        if (to.indexOf(op.id) < 0) { to.push(op.id); changed = true; }
      });
      if (!changed) return;
      if (roomHad.length > LIM.LAYERS) roomHad = roomHad.slice(-LIM.LAYERS);
      if (roomGone.length > LIM.LAYERS) roomGone = roomGone.slice(-LIM.LAYERS);
      keepRoomHad();
    }
    const catchupEcho = Object.create(null);
    function rememberCatchup(ops, cid) {
      if (!catchingUp) return;
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.o !== 's' && op.o !== 'd') continue;
        const k = P.key(op.p), old = catchupEcho[k];
        if (!old || old.cid <= cid) catchupEcho[k] = { cid: cid, op: op };
      }
    }
    function isCatchupEcho(op) {
      if (!catchingUp || (op.o !== 's' && op.o !== 'd')) return false;
      const latest = catchupEcho[P.key(op.p)];
      return !!(latest && latest.op.o === op.o && (op.o === 'd' || eq(latest.op.v, op.v)));
    }
    function endCatchup() {
      catchingUp = false;
      catchupCopySeen = false;
      Object.keys(catchupEcho).forEach(function (k) { delete catchupEcho[k]; });
    }
    const pending = Object.create(null);
    const forceIds = Object.create(null);
    let refusedAt = 0;
    let outboxOps = 0, outboxBytes = 0;
    function enqueue(entry) {
      outstanding.push(entry);
      counted(entry);
    }
    function counted(entry) {
      entry.bytes = canon(entry.ops).length;
      outboxOps += entry.ops.length;
      outboxBytes += entry.bytes;
      if (!S.outboxFull && (outboxOps > LIM.OUTBOX_OPS || outboxBytes > LIM.OUTBOX_BYTES)) {
        S.outboxFull = true;
        keepMyVersion();
        if (A.onOutboxFull) { try { A.onOutboxFull(true); } catch (e) {} }
      }
    }
    let held = Object.create(null);
    let deferred = Object.create(null);
    let forced = [];
    let deferredOrd = null;
    let heldStructural = false;
    let step = newStep();
    const undoStack = [], redoStack = [];
    let recording = true;
    let preSnaps = null, preIdx = -1, preMetas = null;
    let keepIds = null;
    const msgQueue = [];
    let msgQueueBytes = 0, msgQueueGap = false, queueGapSeq = null, firstHeldSeq = null;
    function documentMessage(entry) {
      return ['b', 'tail', 'snap', 'hash'].indexOf(entry.msg.t) !== -1;
    }
    const HELD_NEWEST = ['role', 'settings', 'bye', 'deny', 'ask-no'], HELD_WORD_BYTES = 65536;
    function ackOwed(entry) {
      const cid = entry.msg.cid;
      return outstanding.some(function (e) { return e.cid === cid; }) &&
        !msgQueue.some(function (q) { return q !== entry && q.msg.t === 'ack' && q.msg.cid === cid; });
    }
    function holdMessage(entry) {
      if (isOwner) {
        if (firstHeldSeq === null) firstHeldSeq = entry.seq;
        S.stats.queued++;
        return;
      }
      if (msgQueueGap && documentMessage(entry)) return;
      const newest = HELD_NEWEST.indexOf(entry.msg.t) !== -1, ack = entry.msg.t === 'ack';
      if (!newest && !ack && !documentMessage(entry)) return;
      const bytes = P.rawSize(entry);
      if (newest && bytes > HELD_WORD_BYTES) return;
      if (newest) {
        for (let i = msgQueue.length - 1; i >= 0; i--) {
          if (msgQueue[i].msg.t === entry.msg.t) {
            msgQueueBytes -= P.rawSize(msgQueue[i]);
            msgQueue.splice(i, 1);
          }
        }
      }
      if (!msgQueueGap && (msgQueue.length + 1 > LIM.HELD_MESSAGES || msgQueueBytes + bytes > LIM.HELD_BYTES)) {
        for (let i = msgQueue.length - 1; i >= 0; i--) {
          if (documentMessage(msgQueue[i]) || (msgQueue[i].msg.t === 'ack' && !ackOwed(msgQueue[i]))) msgQueue.splice(i, 1);
        }
        msgQueueBytes = msgQueue.reduce(function (n, e) { return n + P.rawSize(e); }, 0);
        msgQueueGap = true;
        if (queueGapSeq === null) queueGapSeq = S.bs;
        if (documentMessage(entry)) return;
      }
      if (msgQueueGap && ack && (!ackOwed(entry) || msgQueueBytes + bytes > LIM.HELD_BYTES)) return;
      msgQueue.push(entry);
      msgQueueBytes += bytes;
      S.stats.queued++;
    }
    const peers = Object.create(null);
    let link = null;
    let nextMid = Math.max(0, Math.floor(+o.midFloor || 0));
    const grants = Object.create(null);
    let liveness = false, lastHeard = now(), lastPing = 0, pingN = 0, lastTick = 0;
    let quiet = null;
    let hotLast = Object.create(null);
    let lastBatchAt = 0, lastHashAt = 0, resyncAt = [];
    const reports = S.reports = [];

    function newStep() { return { ops: [], recs: [], orders: [], byKey: Object.create(null), cids: [] }; }
    function doc() { return A.doc(); }
    function view() { return A.view(); }
    function offProject() {
      if (!A.doc || A.doc() !== FM.scene) return false;
      if (!S.pid || !FM.storage || !FM.storage.openProjectId) return false;
      if (FM.storage.openProjectId() === S.pid) return false;
      S.stats.offProject = (S.stats.offProject || 0) + 1;
      return true;
    }
    function frozen() { return !!(A.frozen && A.frozen()); }
    function busy() { return !!(A.busy && A.busy()); }
    function interacting() { return !!(A.interacting && A.interacting()); }
    function toast(m, ms) { if (A.toast) try { A.toast(m, ms); } catch (e) {} }
    function liveOpts() { return { live: true, teardown: A.teardown }; }
    function numberLive(op) { if (C.media && C.media.numberFile) C.media.numberFile(S, layerIdOf(op)); }
    function writeLive(op) { numberLive(op); return D.apply(doc(), op, liveOpts()); }
    function sendToHost(msg) {
      if (!link || !link.open) return false;
      return link.send('ctl', msg);
    }
    function sendTo(mid, msg) {
      const ep = peers[mid];
      if (!ep || !ep.open) return false;
      return ep.send('ctl', msg);
    }
    function broadcast(msg, exceptMid) {
      Object.keys(peers).forEach(function (mid) {
        if (mid === exceptMid) return;
        const ep = peers[mid];
        if (ep && ep.open) ep.send('ctl', msg);
      });
    }
    function hotSet() {
      const h = new Set();
      h.add('P');
      const live = view();
      const sel = A.selectedIds ? A.selectedIds() : [];
      for (let i = 0; i < sel.length; i++) h.add(sel[i]);
      Object.keys(hotLast).forEach(function (id) { h.add(id); });
      if (live && live.layers && live.layers.length <= 12) live.layers.forEach(function (l) { if (l && l.id) h.add(l.id); });
      return h;
    }

    function diffNow(scope) {
      const opt = (scope === 'hot') ? { hot: hotSet() } : null;
      return D.diffDoc(S.base, view(), opt);
    }
    function pushLocal(scope) {
      const over = !S.active;
      if (frozen() || busy()) return 0;
      if (S.pid && FM.storage && FM.storage.openProjectId && FM.storage.openProjectId() !== S.pid) return 0;
      if (A.normalizeDerived) A.normalizeDerived();
      P.stampIds(doc());
      let res = diffNow(scope);
      if (!isOwner && catchingUp && res.ops.length) {
        const keepOps = [], keepRecs = [];
        for (let i = 0; i < res.ops.length; i++) if (!isCatchupEcho(res.ops[i])) {
          keepOps.push(res.ops[i]); keepRecs.push(res.recs[i]);
        }
        res.ops = keepOps; res.recs = keepRecs;
      }
      if (!res.ops.length) return 0;
      if (!isOwner) ownAgain(res.ops);
      if (over) {
        if (recording) record(res);
        for (let i = 0; i < res.ops.length; i++) D.apply(S.base, res.ops[i]);
        keepIds = null;
        return res.ops.length;
      }
      if (!isOwner) {
        res = backstop(res);
        if (!res.ops.length) return 0;
        if (S.outboxFull) { revertToBase(res.ops); return 0; }
      }
      for (let i = 0; i < res.ops.length; i++) {
        const op = res.ops[i];
        if (op.o === 'lr' && forceIds[op.id]) { op.f = 1; delete forceIds[op.id]; }
      }

      hotLast = Object.create(null);
      for (let i = 0; i < res.ops.length; i++) {
        const lid = layerIdOf(res.ops[i]);
        if (lid) hotLast[lid] = 1;
      }
      if (C.media && C.media.numberFile) res.ops.forEach(function (op, i) { if (op.o === 'lr' && res.recs[i] && res.recs[i].b) C.media.numberFile(S, op.id, res.recs[i].b); });
      const took = recording ? record(res) : 1;
      if (interacting()) markHeld(res);
      keepIds = null;

      if (isOwner) {
        const r = host.local(res.ops);
        if (r.b) {
          S.epoch = host.epoch;
          broadcast(r.b, null);
          lastBatchAt = now();
          if (r.b.fix && r.b.fix.length) applyIncoming(r.b.fix, { by: S.mid, own: true });
          if (r.b.ord) adoptOrder(r.b.ord);
          for (let i = 0; i < r.b.ops.length; i++) if (commentStamp(r.b.ops[i]) || noteStamp(r.b.ops[i])) D.apply(doc(), r.b.ops[i], liveOpts());
        }
        if (r.rej && r.rej.length) refuseLocal(r.rej, res.ops);
        S.stats.tx++;
        return res.ops.length;
      }
      const ops = res.ops.map(function (op, i) { return withBefore(op, res.recs[i]); });
      for (let i = 0; i < res.ops.length; i++) D.apply(S.base, res.ops[i]);
      S.cid += 1;
      const entry = { cid: S.cid, ops: ops, sent: false, queued: !S.online || catchingUp };
      rememberCatchup(ops, S.cid);
      step.cids.push(S.cid);
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.o === 's' || op.o === 'd') pending[P.key(op.p)] = S.cid;
      }
      if (!took) step.cids.pop();
      enqueue(entry);
      if (S.online) flushOutstanding();
      S.stats.tx++;
      return res.ops.length;
    }
    function backstop(res) {
      const keep = { ops: [], recs: [], orders: res.orders }, bad = [];
      for (let i = 0; i < res.ops.length; i++) {
        if (C.Host.allowed(S.role, res.ops[i], S.base, S.mid)) { keep.ops.push(res.ops[i]); keep.recs.push(res.recs[i]); }
        else bad.push(res.ops[i]);
      }
      if (!bad.length) return res;
      if (bad.some(function (op) { return op.o === 'li' || op.o === 'lr' || op.o === 'mv' || op.o === 'am'; })) {
        keep.orders = (res.orders || []).filter(function (st) { return keep.ops.some(function (op) { return op.o === 'ai' && st.p && P.key(st.p) === P.key(op.p); }); });
      }
      revertToBase(bad);
      if (S.role === 'viewer' || S.role === 'commenter') refusedOnce();
      return keep;
    }
    function withBefore(op, rec) {
      const out = {};
      Object.keys(op).forEach(function (k) { out[k] = op[k]; });
      if (!rec) return out;
      if (op.o === 'lr' || op.o === 'ar') { if (rec.bh != null) out.bh = rec.bh; else if (rec.b !== undefined) out.bh = cyrb53(canon(rec.b)); }
      else if (rec.b === undefined) out.b = { $u: 1 };
      else out.b = clone(rec.b);
      return out;
    }

    let flushTimer = null, flushAt = 0;
    let txTokens = LIM.TX_BURST / 2, txTokenAt = now();
    function clearFlush() {
      if (flushTimer != null) clearTimeout(flushTimer);
      flushTimer = null;
      flushAt = 0;
    }
    S._clearTxFlush = clearFlush;
    S._txRefill = function (n) { txTokens = n == null ? LIM.TX_BURST / 2 : n; txTokenAt = now(); };
    function scheduleFlush(ms) {
      clearFlush();
      flushAt = now() + ms;
      flushTimer = setTimeout(function () {
        clearFlush();
        if (S.active && S.online) flushOutstanding();
      }, ms);
    }
    function flushOutstanding() {
      if (!S.active || !S.online || (flushTimer != null && now() < flushAt)) return;
      for (let i = 0; i < outstanding.length; i++) {
        const e = outstanding[i];
        if (e.sent) continue;
        if (e.guessed && !roomHeard) return;
        const t = now();
        txTokens = Math.min(LIM.TX_BURST / 2, txTokens + (t - txTokenAt) / 1000 * (LIM.TX_PER_SEC / 2));
        txTokenAt = t;
        if (txTokens < 1) { scheduleFlush(Math.ceil((1 - txTokens) * 1000 / (LIM.TX_PER_SEC / 2))); return; }
        txTokens -= 1;
        const q = (e.queued || e.replay) ? 1 : 0;
        const ops = q ? e.ops : e.ops.map(stripBefore);
        if (!sendToHost({ t: 'tx', cid: e.cid, ops: ops, q: q })) { markOffline(); return; }
        e.sent = true;
      }
    }
    function stripBefore(op) {
      if (op.b === undefined && op.bh === undefined) return op;
      const out = {};
      Object.keys(op).forEach(function (k) { if (k !== 'b' && k !== 'bh') out[k] = op[k]; });
      return out;
    }
    function markHeld(res) {
      for (let i = 0; i < res.ops.length; i++) {
        const op = res.ops[i];
        const k = P.key(pathOf(op));
        if (!(k in held)) held[k] = { b: (res.recs[i] && res.recs[i].b !== undefined) ? clone(res.recs[i].b) : undefined };
        if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') heldStructural = true;
      }
    }
    function overlapsHeld(p) {
      const keys = Object.keys(held);
      for (let i = 0; i < keys.length; i++) { const q = P.fromWire(keys[i]); if (q && P.overlaps(p, q)) return true; }
      return false;
    }
    function dropDeferredUnder(p) {
      Object.keys(deferred).forEach(function (k) {
        const q = P.fromWire(k);
        if (q && P.overlaps(p, q)) delete deferred[k];
      });
    }
    function dropHeldUnder(p) {
      Object.keys(held).forEach(function (k) {
        const q = P.fromWire(k);
        if (q && P.overlaps(p, q)) delete held[k];
      });
      dropDeferredUnder(p);
    }
    function release() {
      if (frozen() || busy()) return false;
      let did = false, parents = false;
      Object.keys(deferred).forEach(function (k) {
        const d = deferred[k];
        const p = P.fromWire(k);
        if (!p) return;
        const h = held[k];
        if (h && !eq(D.valueAt(doc(), p), h.b)) {
          S.stats.reasserted++;
          return;
        }
        writeLive(d);
        parents = parents || setsParent(d);
        S.stats.adopted++; did = true;
      });
      for (let i = 0; i < forced.length; i++) { writeLive(forced[i]); parents = parents || setsParent(forced[i]); did = true; }
      if (forced.length) S.stats.forcedN += forced.length;
      if (deferredOrd) { if (!offProject()) D.applyOrder(doc(), deferredOrd); deferredOrd = null; did = true; }
      if (parents && !offProject() && FM.repairParentCycles) FM.repairParentCycles(doc().layers);
      held = Object.create(null);
      deferred = Object.create(null);
      forced = [];
      heldStructural = false;
      if (did && A.afterApply) A.afterApply({ wasSelected: A.selected ? A.selected() : null, paths: [], layerIds: {}, removed: [], structural: true, projectKeys: {}, release: true });
      return did;
    }
    function strictAncestorOfClaimed(p) {
      const seen = Object.keys(pending).concat(Object.keys(held));
      for (let i = 0; i < seen.length; i++) {
        const q = P.fromWire(seen[i]);
        if (q && q.length > p.length && P.overlaps(p, q)) return true;
      }
      return false;
    }
    function overlapsPending(p) {
      const keys = Object.keys(pending);
      for (let i = 0; i < keys.length; i++) { const q = P.fromWire(keys[i]); if (q && P.overlaps(p, q)) return true; }
      return false;
    }
    function laterPending(p, cid) {
      const keys = Object.keys(pending);
      for (let i = 0; i < keys.length; i++) {
        if (pending[keys[i]] <= cid) continue;
        const q = P.fromWire(keys[i]);
        if (q && P.overlaps(p, q)) return true;
      }
      return false;
    }
    function dropPendingUnder(p) {
      Object.keys(pending).forEach(function (k) { const q = P.fromWire(k); if (q && P.overlaps(p, q)) delete pending[k]; });
    }

    function classify(op) {
      if (isStructuralOp(op)) return 'struct';
      if (isMoveOp(op)) return 'move';
      return strictAncestorOfClaimed(pathOf(op)) ? 'struct' : 'leaf';
    }
    function applyIncoming(ops, opts) {
      if (!isOwner) { const kept = admitIncoming(ops, opts, S.stats, S.base); ops = kept.ops; opts = kept.opts; }
      const oo = opts || {};
      if (!oo.own && oo.by !== S.mid) S.othersSeq += ops.length;
      const sum = {
        wasSelected: A.selected ? A.selected() : null,
        paths: [], layerIds: Object.create(null), removed: [], inserted: [],
        structural: false, projectKeys: Object.create(null), by: oo.by || null
      };
      const echoN = (oo.own && typeof oo.echoN === 'number' && oo.echoN >= 0) ? oo.echoN : -1;
      const corrects = (echoN >= 0) ? ownCorrections(S.base, doc(), ops.slice(0, echoN), ops.slice(echoN)) : null;
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        const p = pathOf(op);
        const kind = classify(op);

        if (oo.own) {
          D.apply(S.base, op);
          const later = laterPending(p, oo.cid);
          const corrected = later && !!corrects && i >= echoN && corrects[i - echoN] === true;
          if ((!later || corrected) && (!overlapsHeld(p) || commentStamp(op))) {
            if (corrected) S.stats.corrected = (S.stats.corrected || 0) + 1;
            applyLive(op, sum);
          }
          continue;
        }

        if (kind === 'leaf' && overlapsPending(p)) { S.stats.skipped++; continue; }
        if (kind !== 'struct' && overlapsHeld(p)) {
          if (!offProject()) numberLive(op);
          D.apply(S.base, op);
          deferred[P.key(p)] = op;
          S.stats.deferredN++;
          continue;
        }

        D.apply(S.base, op);
        applyLive(op, sum);
        if (kind === 'struct') {
          dropPendingUnder(p);
          dropHeldUnder(p);
          S.stats.structWins++;
          const lid = layerIdOf(op);
          if (lid && A.cancelGesturesOn) { try { A.cancelGesturesOn(lid); } catch (e) {} }
        }
      }
      if (FM.repairParentCycles && ops.some(setsParent)) {
        if (!isOwner) FM.repairParentCycles(S.base.layers);
        if (!offProject()) FM.repairParentCycles(doc().layers);
      }
      noteRoomHad(ops);
      keepIds = null;
      if (A.afterApply) A.afterApply(sum);
      if (A.autosave && !offProject()) { try { A.autosave(); } catch (e) {} }
      return sum;
    }

    function applyLive(op, sum) {
      if (offProject()) return 'off';
      const removes = (op.o === 'lr');
      const r = writeLive(op);
      if (r === 'ok' || r === 'noop') {
        const p = pathOf(op);
        sum.paths.push(P.key(p));
        const lid = layerIdOf(op);
        if (lid) sum.layerIds[lid] = 1;
        if (removes) sum.removed.push(op.id);
        if (op.o === 'li') sum.inserted.push(op.id);
        if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') sum.structural = true;
        if (p[0] === 'P' && p.length > 1) sum.projectKeys[p[1]] = 1;
      }
      return r;
    }
    function adoptOrder(ord, remote) {
      if (!Array.isArray(ord)) return;
      for (let i = 0; i < ord.length; i++) {
        const st = ord[i];
        if (!orderFits(st)) { S.stats.refusedIn = (S.stats.refusedIn || 0) + 1; continue; }
        D.applyOrder(S.base, st);
        if (remote && heldStructural && st.p == null) { deferredOrd = st; continue; }
        if (!offProject()) D.applyOrder(doc(), st);
      }
    }
    function flushBefore(scope) {
      if (A.flushPendingCommit) { try { A.flushPendingCommit(); } catch (e) {} }
      pushLocal(scope || 'hot');
    }
    S.onMessage = function (ch, msg, fromMid) {
      if (!isOwner) {
        lastHeard = now();
        if (quiet && quiet === link && link.open && !S.online) { quiet = null; S.setOnline(true); }
      }
      if (ch === 'bulk') {
        if (isOwner && !mayOffer(fromMid)) return;
        if (C.media) C.media.onBulk(S, fromMid || (isOwner ? null : 'h'), msg);
        return;
      }
      if (ch === 'pres') { if (C.presence) { try { C.presence.onPres(S, isOwner ? fromMid : 'h', msg); } catch (e) { C.lastError = e; } } return; }
      if (ch !== 'ctl') return;
      if (!msg || typeof msg !== 'object') return;
      if (isOwner) return hostMessage(fromMid, msg);
      return guestMessage(msg);
    };

    function hostMessage(mid, msg) {
      switch (msg.t) {
        case 'hello': return onHello(mid, msg);
        case 'ping': sendTo(mid, { t: 'pong', n: (typeof msg.n === 'number' && isFinite(msg.n)) ? msg.n : 0, hc: now() }); return;
        case 'tx': {
          const r = host.receive(mid, msg);
          if (r.ack) sendTo(mid, r.ack);
          if (r.b) {
            broadcast(r.b, mid);
            lastBatchAt = now();
            const all = r.b.ops.concat(r.b.fix || []);
            if (frozen() || busy() || firstHeldSeq !== null) { if (!offProject()) all.forEach(numberLive); holdMessage({ seq: r.b.seq }); }
            else { applyIncoming(all, { by: mid }); adoptOrder(r.b.ord, true); }
          }
          return;
        }
        case 'ask': return onAsk(mid, msg);
        case 'resync':
          if (!host.members[mid]) { strangerNote(mid, 'resync'); return; }
          S.stats.resyncs++;
          catchUp(mid, null);
          return;
        case 'bye':
          host.part(mid);
          if (peers[mid]) { try { peers[mid].close(); } catch (e) {} }
          delete peers[mid];
          delete grants[mid];
          delete catchBudget[mid];
          askGone(mid);
          if (C.media && C.media.forget) C.media.forget(S, mid);
          if (A.onPeerLeft) { try { A.onPeerLeft(mid, typeof msg.why === 'string' ? msg.why.slice(0, 16) : ''); } catch (e) {} }
          return;
        default:
          if ((msg.t === 'ann' || msg.t === 'mf') && !mayOffer(mid)) return;
          if (C.media && C.media.onCtl(S, mid, msg)) return;
          return;
      }
    }
    function mayOffer(mid) {
      const m = host && mid != null ? host.members[mid] : null;
      return !!m && m.role === 'editor';
    }
    const asks = Object.create(null);
    function onAsk(mid, msg) {
      const m = host.members[mid];
      if (!m) { strangerNote(mid, 'ask'); return; }
      if (msg.w !== 'edit') return;
      if (m.role !== 'viewer' && m.role !== 'commenter') return;
      const a = asks[mid] || (asks[mid] = { open: false, noUntil: 0, told: false });
      if (a.open) return;
      if (now() < a.noUntil) {
        if (!a.told) { a.told = true; sendTo(mid, { t: 'ask-no' }); }
        return;
      }
      if (!A.onAsk) return;
      a.open = true;
      try { if (A.onAsk(mid, { name: typeof m.name === 'string' ? m.name.slice(0, LIM.NAME) : '', role: m.role }) === false) a.open = false; }
      catch (e) { a.open = false; C.lastError = e; }
    }
    S.answerAsk = function (mid, how) {
      const a = isOwner ? asks[mid] : null;
      if (!a || !a.open) return false;
      a.open = false;
      if (how === 'no') { a.noUntil = now() + LIM.ASK_COOLDOWN; a.told = false; sendTo(mid, { t: 'ask-no' }); }
      else if (how === 'timeout') sendTo(mid, { t: 'ask-no', why: 'timeout' });
      return true;
    };
    function askGone(mid) {
      const a = asks[mid];
      if (!a || !a.open) return;
      a.open = false;
      if (A.onAskCancel) { try { A.onAskCancel(mid); } catch (e) {} }
    }
    S._asks = function () { return asks; };
    function onHello(mid, msg) {
      const m = host.members[mid];
      if (!m) { strangerNote(mid, 'hello'); return; }
      m.rl = msg.rl === 1;
      const have = (msg.have && typeof msg.have === 'object') ? msg.have : {};
      if (C.presence) { try { C.presence.onJoin(S, mid); } catch (e) {} }
      const welcome = { t: 'welcome', mid: mid, epoch: host.epoch, seq: host.seq, role: m.role, proto: C.PROTO, schema: C.SCHEMA_REV };
      if (grants[mid]) {
        welcome.rid = grants[mid].rid; welcome.tok = grants[mid].tok;
        if (typeof grants[mid].hub === 'string') welcome.hub = grants[mid].hub;
      }
      if (host.ownerSelf && typeof host.ownerSelf.name === 'string') welcome.hostName = host.ownerSelf.name.slice(0, LIM.NAME);
      sendTo(mid, welcome);
      sendSettings(mid);
      catchUp(mid, have);
    }
    const catchBudget = Object.create(null);
    function catchToken(mid) {
      const t = now();
      let b = catchBudget[mid];
      if (!b) b = catchBudget[mid] = { tokens: LIM.CATCHUP_BURST, at: t, owed: null };
      b.tokens = Math.min(LIM.CATCHUP_BURST, b.tokens + (t - b.at) / LIM.CATCHUP_EVERY);
      b.at = t;
      if (b.tokens < 1) return false;
      b.tokens -= 1;
      return true;
    }
    function catchUp(mid, have) {
      if (!catchToken(mid)) { catchBudget[mid].owed = { have: have }; return false; }
      catchBudget[mid].owed = null;
      sendCopy(mid, have);
      return true;
    }
    function sendCopy(mid, have) {
      if (have && have.epoch === host.epoch) {
        const tail = host.tail(have.seq || 0);
        if (tail) { sendTo(mid, tail); return; }
      }
      sendTo(mid, host.snapshot());
    }
    function serveOwed() {
      const ks = Object.keys(catchBudget);
      for (let i = 0; i < ks.length; i++) {
        const mid = ks[i], b = catchBudget[mid];
        if (!host.members[mid] || !peers[mid]) { delete catchBudget[mid]; continue; }
        if (b.owed && catchToken(mid)) { const o = b.owed; b.owed = null; sendCopy(mid, o.have); }
      }
    }
    S._catchUp = function (mid) { const b = catchBudget[mid]; return b ? { tokens: b.tokens, owed: !!b.owed } : null; };
    let strangerAt = 0, strangerN = 0;
    function strangerNote(mid, what) {
      strangerN++;
      const t = now();
      if (t - strangerAt < 1000) return;
      strangerAt = t;
      reports.push({ what: 'stranger', at: t, mid: mid, msg: what, n: strangerN });
      while (reports.length > 20) reports.shift();
    }

    function guestMessage(msg) {
      if (C.media && C.media.onCtl(S, 'h', msg)) return;
      if (C.presence && C.presence.onCtl(S, 'h', msg)) return;
      if (msg.t === 'pong') {
        const t = now();
        if (lastPing && msg.n === pingN && typeof msg.hc === 'number' && isFinite(msg.hc) && t >= lastPing) {
          const offset = msg.hc - (lastPing + (t - lastPing) / 2);
          S.hostOffset = S.hostOffset == null ? offset : S.hostOffset + (offset - S.hostOffset) / 4;
        }
        return;
      }
      if (msg.t === 'rl') {
        if (!outstanding.some(function (e) { return e.cid === msg.cid; })) return;
        for (let i = 0; i < outstanding.length; i++) {
          if (outstanding[i].cid >= msg.cid) { outstanding[i].sent = false; outstanding[i].replay = true; }
        }
        const at = typeof msg.at === 'number' && isFinite(msg.at) ? msg.at : 50;
        txTokens = 0; txTokenAt = now();
        scheduleFlush(Math.max(50, Math.min(2000, at)));
        return;
      }
      const oldVersion = msg.t === 'deny' && (msg.why === 'host-older' || msg.why === 'guest-older');
      if ((frozen() || busy() || msgQueueGap) && msg.t !== 'welcome' && !oldVersion) { holdMessage({ kind: 'msg', msg: msg }); return; }
      switch (msg.t) {
        case 'welcome':
          S.mid = msg.mid || S.mid;
          S.epoch = msg.epoch;
          S.role = msg.role || S.role;
          if (typeof msg.hostName === 'string' && msg.hostName) S.hostName = msg.hostName.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, LIM.NAME);
          if (A.onWelcome) try { A.onWelcome(msg); } catch (e) {}
          if (C.media && C.media.relink) { try { C.media.relink(S); } catch (e) { C.lastError = e; } }
          return;
        case 'snap': return onSnap(msg);
        case 'tail': {
          listOf(msg.batches).forEach(function (b) { if (plain1296(b)) onBatch(b); });
          queueGapSeq = null;
          catchupCopySeen = roomHeard = true;
          replayOutstanding();
          return;
        }
        case 'b': return onBatch(msg);
        case 'ack': return onAck(msg);
        case 'hash': return onHash(msg);
        case 'role': {
          const r = typeof msg.role === 'string' ? msg.role : '';
          if (r !== 'editor' && r !== 'commenter' && r !== 'viewer') return;
          if (r === S.role) return;
          S.role = r;
          if (A.onRole) try { A.onRole(r); } catch (e) {}
          return;
        }
        case 'settings': {
          const x = msg.s && typeof msg.s === 'object' ? msg.s : {};
          const rs = { roExport: x.roExport !== false, editorsInvite: x.editorsInvite === true, max: (typeof x.max === 'number' && isFinite(x.max)) ? Math.max(2, Math.min(12, Math.round(x.max))) : null };
          if (typeof x.link === 'string' && x.link.length <= 400 && /^https?:\/\/[^\s#]+#j=[A-Za-z0-9_-]{44}$/.test(x.link)) {
            rs.link = x.link;
            rs.ask = x.ask !== false;
            rs.linkRole = (x.linkRole === 'viewer' || x.linkRole === 'commenter') ? x.linkRole : 'editor';
          }
          if (typeof x.owner === 'string') rs.owner = x.owner.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, LIM.NAME);
          S.roomSettings = rs;
          if (rs.owner) S.hostName = rs.owner;
          if (A.onSettings) try { A.onSettings(rs); } catch (e) {}
          return;
        }
        case 'bye':
          if (msg.why === 'paused') { if (link) { try { link.close('paused'); } catch (e) {} } return; }
          S.ended = msg.why || 'ended'; S.active = false; if (A.onEnd) A.onEnd(msg.why); return;
        case 'deny': if (A.onDeny) { try { A.onDeny(typeof msg.why === 'string' ? msg.why.slice(0, 16) : 'auth'); } catch (e) {} } return;
        case 'ask-no': if (A.onAskAnswer) { try { A.onAskAnswer(msg.why === 'timeout' ? 'timeout' : 'no'); } catch (e) {} } return;
        default: return;
      }
    }
    S.askEdit = function () {
      if (isOwner || !S.active || S.ended) return false;
      if (S.role !== 'viewer' && S.role !== 'commenter') return false;
      return !!sendToHost({ t: 'ask', w: 'edit' });
    };

    function onBatch(b) {
      flushBefore();
      S.stats.batches++;
      lastBatchAt = now();
      if (S.bs && b.seq != null && b.seq > S.bs + 1) {
        S.stats.gaps = (S.stats.gaps || 0) + 1;
        sendToHost({ t: 'resync', seq: S.bs, h: S.baseHash() });
      }
      const all = listOf(b.ops).concat(listOf(b.fix));
      applyIncoming(all, { by: b.by, opsN: listOf(b.ops).length });
      adoptOrder(b.ord, true);
      dropGuessed(all);
      S.bs = b.seq;
      persistSoon();
    }
    function dropGuessed(ops) {
      const gone = ops.filter(function (op) { return op && op.o === 'lr'; }).map(function (op) { return op.id; });
      for (let i = outstanding.length - 1; gone.length && i >= 0; i--) {
        const e = outstanding[i], keep = e.guessed ? e.ops.filter(function (op) { return !(op.o === 'li' && gone.indexOf(op.id) >= 0); }) : e.ops;
        if (keep.length === e.ops.length) continue;
        outboxOps -= e.ops.length; outboxBytes -= e.bytes;
        e.ops = keep; e.bytes = keep.length ? canon(keep).length : 0;
        outboxOps += keep.length; outboxBytes += e.bytes;
        if (!keep.length) outstanding.splice(i, 1);
        roomAgain();
      }
    }
    function roomAgain() {
      if (!S.outboxFull || outboxOps > LIM.OUTBOX_OPS || outboxBytes > LIM.OUTBOX_BYTES) return;
      S.outboxFull = false;
      if (A.onOutboxFull) { try { A.onOutboxFull(false); } catch (e) {} }
    }

    function onAck(ack) {
      const pairs = function (v) { return listOf(v).filter(Array.isArray); };
      ack = Object.assign({}, ack, { ops: listOf(ack.ops), fix: listOf(ack.fix), rej: pairs(ack.rej), lost: pairs(ack.lost) });
      const i = outstanding.findIndex(function (e) { return e.cid === ack.cid; });
      const entry = i >= 0 ? outstanding[i] : null;
      if (entry) rememberCatchup(entry.ops, entry.cid);
      if (entry) {
        outboxOps -= entry.ops.length;
        outboxBytes -= entry.bytes;
        outstanding.splice(i, 1);
        roomAgain();
      }
      Object.keys(pending).forEach(function (k) { if (pending[k] <= ack.cid) delete pending[k]; });
      flushBefore();
      applyIncoming(ack.ops.concat(ack.fix), { own: true, cid: ack.cid, echoN: ack.ops.length, sent: entry ? entry.ops : [] });
      adoptOrder(ack.ord);
      if (ack.seq != null) S.bs = Math.max(S.bs, ack.seq);
      if ((ack.lost && ack.lost.length) || (ack.rej && ack.rej.length)) { forceRefused(ack, entry); onClash(ack, entry); }
      const star = !!(entry && entry.ed === 's' && (ack.rej || []).some(function (r) { return r[0] === '*'; }));
      if (star) wholeRefused(ack);
      if (ack.resync === 1 && !star) sendToHost({ t: 'resync', seq: S.bs, h: S.baseHash() });
      if (catchingUp && catchupCopySeen && !outstanding.length) endCatchup();
      persistSoon();
    }

    function wholeRefused(ack) {
      sendToHost({ t: 'resync', seq: S.bs, h: S.baseHash() });
      [undoStack, redoStack].forEach(function (stk) {
        for (let i = stk.length - 1; i >= 0; i--) if (stk[i].cids && stk[i].cids.indexOf(ack.cid) >= 0) stk.splice(i, 1);
      });
      if (A.syncUndoButtons) { try { A.syncUndoButtons(); } catch (e) {} }
      S.stats.wholeRefused = (S.stats.wholeRefused || 0) + 1;
      simpleSay('That change couldn’t be sent to your friends, so it was put back.');
    }
    function simpleSay(text) {
      if (window.FM && FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.spine && FM.spine.say) { try { FM.spine.say(text); return; } catch (e) {} }
      toast(text);
    }
    function forceRefused(ack, entry) {
      if (!entry) return;
      const refused = (ack.rej || []).concat(ack.lost || []);
      for (let i = 0; i < refused.length; i++) {
        const op = (refused[i][0] === '*') ? null : entry.ops[refused[i][0]];
        if (!op) continue;
        const k = P.key(pathOf(op));
        if (!(k in held)) continue;
        delete held[k];
        const p = P.fromWire(k);
        if (!p) continue;
        dropDeferredUnder(p);
        const cur = D.valueAt(S.base, p);
        const last = p[p.length - 1];
        if (cur !== undefined && p.length >= 3 && P.isKeyedSeg(last) && cur && typeof cur === 'object' && !Array.isArray(cur)) {
          const arr = D.valueAt(S.base, p.slice(0, -1));
          const field = P.keyedField(last);
          const at = Array.isArray(arr) ? P.indexOfKey(arr, field, P.keyedValue(last)) : -1;
          forced.push({ o: 'ai', p: p.slice(0, -1), k: last, a: at > 0 ? P.keyedSeg(field, arr[at - 1][field]) : null, v: clone(cur) });
          continue;
        }
        forced.push(cur === undefined ? { o: 'd', p: p } : { o: 's', p: p, v: clone(cur) });
      }
    }
    function onClash(ack, entry) {
      const lost = (ack.lost || []).length, gone = (ack.rej || []).filter(function (r) { return r[1] === 'gone'; }).length;
      const role = (ack.rej || []).filter(function (r) { return r[1] === 'role'; }).length;
      const lease = (ack.rej || []).filter(function (r) { return r[1] === 'lease'; }).length;
      const big = (entry && entry.ed === 's') ? (ack.rej || []).filter(function (r) { return r[1] === 'limit' && r[0] !== '*'; }).length : 0;
      S.clashes = (S.clashes || 0) + lost + gone;
      if (role) toast(S.role === 'viewer' ? 'View only. Ask for edit access' : S.role === 'commenter' ? 'You can only comment in this project' : 'That change to a comment wasn’t allowed, so it was put back');
      else if (lease) leaseToast(ack.rej, entry && entry.ops, 'that layer');
      else if (big) simpleSay('Part of that change was too big to share, so it was put back.');
      if (lost || gone) {
        S.lastClash = { lost: lost, gone: gone, at: now() };
        const mv = S.myVersionKept && (now() - S.myVersionKept.at) < 600000 ? S.myVersionKept : null;
        const said = lost + gone + ' of your offline changes clashed with newer edits and were not applied';
        const keepsNone = !!(A.watchOnly && A.watchOnly());
        if (mv && A.toastAction && A.saveVersion && !keepsNone) {
          try { A.toastAction(said + '. Tap to save your version as a copy', function () { A.saveVersion(mv.D); }, 10000); } catch (e) {}
        } else toast(said);
      }
    }

    function onSnap(snap) {
      const linked = S.online;
      if (!isOwner) {
        const cleanD = cleanRoomDoc(snap && snap.D);
        if (cleanD === null) { S.stats.refusedIn = (S.stats.refusedIn || 0) + 1; return; }
        snap = Object.assign({}, snap, { D: cleanD });
        flushBefore('full');
      }
      queueGapSeq = null;
      const mine = Object.create(null);
      Object.keys(pending).forEach(function (k) { mine[k] = 1; });
      Object.keys(held).forEach(function (k) { mine[k] = 1; });
      S.epoch = snap.epoch;
      S.bs = snap.seq;
      const snapD = snap.D;
      const toBase = D.diffDoc(S.base, snapD);
      for (let i = 0; i < toBase.ops.length; i++) D.apply(S.base, toBase.ops[i]);
      D.orderStatementsFor(snapD, toBase.ops).forEach(function (st) { D.applyOrder(S.base, st); });
      const inRoom = Object.create(null);
      listOf(snapD.layers).forEach(function (l) { if (l) inRoom[l.id] = 1; });
      const left = roomHad.filter(function (id) { return !inRoom[id]; }).map(function (id) { return { o: 'lr', id: id }; });
      dropGuessed(left);
      const unsent = Object.create(null);
      outstanding.forEach(function (e) { e.ops.forEach(function (op) { if (op.o === 'li') unsent[op.id] = 1; }); });
      noteRoomHad(left.concat(toBase.ops.filter(function (op) { return op.o !== 'lr' || !unsent[op.id]; })));
      for (let i = 0; i < outstanding.length; i++) {
        for (let j = 0; j < outstanding[i].ops.length; j++) D.apply(S.base, stripBefore(outstanding[i].ops[j]));
      }
      const loops = !isOwner && FM.repairParentCycles;
      if (loops) FM.repairParentCycles(S.base.layers);
      const toLive = D.diffDoc(view(), S.base);
      const sum = { wasSelected: A.selected ? A.selected() : null, paths: [], layerIds: Object.create(null), removed: [], inserted: [], structural: true, projectKeys: Object.create(null) };
      for (let i = 0; i < toLive.ops.length; i++) {
        const op = toLive.ops[i];
        if (mine[P.key(pathOf(op))]) continue;
        applyLive(op, sum);
      }
      adoptOrder(D.orderStatementsFor(S.base, toLive.ops), true);
      if (loops && !offProject()) FM.repairParentCycles(doc().layers);
      keepIds = null;
      if (A.afterApply) A.afterApply(sum);
      if (A.autosave && !offProject()) { try { A.autosave(); } catch (e) {} }
      if (S.online === linked) catchupCopySeen = roomHeard = true;
      replayOutstanding();
      persistSoon();
      S.stats.snaps = (S.stats.snaps || 0) + 1;
    }
    function replayOutstanding() {
      for (let i = 0; i < outstanding.length; i++) { outstanding[i].sent = false; outstanding[i].replay = true; }
      if (S.online) {
        flushOutstanding();
        if (catchingUp && catchupCopySeen && !outstanding.length) endCatchup();
      }
    }
    S.hash = function () {
      const v = view();
      return cyrb53(canon({ project: viewOfProject(v.project), layers: v.layers }));
    };
    S.baseHash = function () { return cyrb53(canon({ project: S.base.project, layers: S.base.layers })); };

    function onHash(msg) {
      if (Object.keys(pending).length || outstanding.length) return;
      if (frozen() || busy() || Object.keys(held).length) return;
      if (msg.seq !== S.bs) return;
      if (S.baseHash() === msg.h) return;
      if (S.hashPausedUntil && now() < S.hashPausedUntil) return;
      const t = now();
      resyncAt = resyncAt.filter(function (x) { return t - x < LIM.HASH_WINDOW; });
      resyncAt.push(t);
      reports.push({ what: 'resync', at: t, seq: msg.seq, theirs: msg.h, mine: S.baseHash(), epoch: S.epoch, schema: C.SCHEMA_REV, paths: differingPaths(msg) });
      while (reports.length > 20) reports.shift();
      S.stats.resyncs++;
      sendToHost({ t: 'resync', seq: S.bs, h: S.baseHash() });
      if (resyncAt.length >= LIM.HASH_ESCALATE) {
        S.hashPausedUntil = t + LIM.HASH_WINDOW;
        toast('Sync had trouble. A report was saved');
      }
    }
    function differingPaths() {
      const res = D.diffDoc(S.base, view());
      return res.ops.slice(0, 50).map(function (op) { return P.key(pathOf(op)); });
    }
    function maybeHash() {
      if (!isOwner) return;
      const t = now();
      if (t - lastBatchAt < LIM.HASH_IDLE) return;
      if (t - lastHashAt < LIM.HASH_MIN) return;
      lastHashAt = t;
      broadcast({ t: 'hash', seq: host.seq, h: host.hash() }, null);
    }
    let drawn = Object.create(null);
    S.drew = function (was, now) {
      const of = function (l) { return { project: {}, layers: [l] }; };
      D.diffDoc(of(was), of(now)).ops.forEach(function (op) { if (op.o === 's') drawn[P.key(op.p)] = canon(op.v); });
    };
    function record(res) {
      let took = 0;
      for (let i = 0; i < res.ops.length; i++) {
        const op = res.ops[i], rec = res.recs[i] || {};
        const k = P.key(pathOf(op));
        if (k in drawn) {
          const filled = op.o === 's' && drawn[k] === canon(op.v) && step.byKey[k] === undefined;
          delete drawn[k];
          if (filled) continue;
        }
        took++;
        if (op.o === 's' || op.o === 'd') {
          const had = step.byKey[k];
          if (had !== undefined) {
            step.ops[had] = op;
            step.recs[had].after = (op.o === 's') ? clone(op.v) : undefined;
            step.recs[had].o = op.o;
            continue;
          }
          step.byKey[k] = step.ops.length;
          step.ops.push(op);
          step.recs.push({ p: rec.p || pathOf(op), o: op.o, b: rec.b === undefined ? undefined : clone(rec.b), after: (op.o === 's') ? clone(op.v) : undefined });
          continue;
        }
        step.ops.push(op);
        step.recs.push(rec);
      }
      for (let i = 0; i < res.orders.length; i++) step.orders.push(res.orders[i]);
      return took;
    }

    function closeStep(meta) {
      if (!step.ops.length) { step = newStep(); return; }
      const st = { ops: step.ops, recs: step.recs, orders: step.orders };
      if (meta && meta.arr === true) st.arr = true;
      if (meta && typeof meta.label === 'string' && meta.label) st.label = meta.label.slice(0, 80);
      if (meta && meta.ed === 's') {
        st.ed = 's';
        (step.cids || []).forEach(function (cid) { const e = outstanding.find(function (x) { return x.cid === cid; }); if (e) e.ed = 's'; });
      }
      st.cids = (step.cids || []).slice();
      st.seq = S.othersSeq;
      if (meta && Array.isArray(meta.adopt) && meta.adopt.length) st.adopt = meta.adopt.slice(0, 400).map(String);
      undoStack.push(st);
      while (undoStack.length > LIM.UNDO_STEPS) undoStack.shift();
      redoStack.length = 0;
      step = newStep();
      keepIds = null;
    }
    function preSessionStep() {
      if (!preSnaps || preIdx <= 0) return null;
      const to = docOfSnapshot(preSnaps[preIdx]);
      const from = docOfSnapshot(preSnaps[preIdx - 1]);
      const meta = preMetas ? preMetas[preIdx] : null;
      preIdx--;
      if (!to || !from) return null;
      const res = D.diffDoc(from, to);
      res.recs.forEach(function (r, i) { if (res.ops[i].o === 's') r.after = clone(res.ops[i].v); });
      const st = { ops: res.ops, recs: res.recs, orders: res.orders, pre: true };
      if (meta && meta.arr === true) st.arr = true;
      if (meta && typeof meta.label === 'string' && meta.label) st.label = meta.label.slice(0, 80);
      if (meta && meta.ed === 's') st.ed = 's';
      st.seq = 0;
      if (meta && Array.isArray(meta.adopt) && meta.adopt.length) st.adopt = meta.adopt.slice(0, 400).map(String);
      return st;
    }
    function docOfSnapshot(str) {
      try { const s = JSON.parse(str); return { project: viewOfProject(s.project), layers: s.layers }; }
      catch (e) { return null; }
    }
    function whoChanged(pathKey) {
      const by = isOwner ? host.lastBy.get(pathKey) : (S.lastBy && S.lastBy.get(pathKey));
      if (by && by === S.mid) return null;
      if (!by) return 'someone else';
      const m = isOwner ? host.members[by] : null;
      return (m && m.name) || 'someone else';
    }
    function runStep(st, intoRedo) {
      S._softNow = null; S._adoptKept = false;
      const ok = runStep0(st, intoRedo);
      S.lastStep = ok ? { label: st.label || null, ed: st.ed || null, arr: !!st.arr, soft: !!S._softNow, who: S._softNow ? S._softNow.who : null, adoptKept: !!S._adoptKept } : null;
      return ok;
    }
    function adoptHit(list, key) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a === key || key.indexOf(a + '/') === 0) return true;
        if (a.indexOf(key + '/') === 0 && (key === 'P/sm' || /^L\/[^/]+\/sm$/.test(key))) return true;
      }
      return false;
    }
    function simpleOnScreen() { return !!(window.FM && FM.editor && FM.editor.isSimple && FM.editor.isSimple() && FM.spine && FM.spine.say); }
    function runStep0(st, intoRedo) {
      if (st.arr && window.FM && FM.spine && FM.spine.undoGate) {
        const why = FM.spine.undoGate();
        if (why) {
          if (st.pre) preIdx++;
          else (intoRedo ? undoStack : redoStack).push(st);
          if (FM.spine.undoRefused) FM.spine.undoRefused(why);
          return false;
        }
      }
      if (busy()) {
        if (st.pre) preIdx++;
        else (intoRedo ? undoStack : redoStack).push(st);
        toast(intoRedo ? "Can't undo right now" : "Can't redo right now");
        return false;
      }
      if (A.flushPendingCommit) { try { A.flushPendingCommit(); } catch (e) {} }
      pushLocal('hot');
      if (!isOwner && S.active && S.outboxFull) {
        if (st.pre) preIdx++;
        else (intoRedo ? undoStack : redoStack).push(st);
        return false;
      }
      const keepOps = [], keepRecs = [];
      let soft = 0, hardFail = null, undoCids = null;
      for (let i = 0; i < st.ops.length; i++) {
        const op = st.ops[i], rec = st.recs[i] || {};
        const p = rec.p || pathOf(op);
        if (st.adopt && S.othersSeq > (st.seq || 0) && adoptHit(st.adopt, P.key(p))) { S._adoptKept = true; continue; }
        const cur = D.valueAt(S.base, p);
        if (op.o === 's' || op.o === 'd') {
          if (eq(cur, rec.after)) { keepOps.push(op); keepRecs.push(rec); }
          else { soft++; hardFail = hardFail || null; S.lastSoftPath = P.key(p); }
          continue;
        }
        if (op.o === 'li') {
          if (cur !== undefined && D.maskLayer(cur) === rec.after) {
            keepOps.push(op); keepRecs.push(rec);
            if (rec.afterRaw !== undefined && canon(cur) !== rec.afterRaw) { soft++; S.lastSoftPath = P.key(p); }
          }
          else hardFail = P.key(p);
          continue;
        }
        if (op.o === 'lr' || op.o === 'ar') {
          if (cur === undefined) { keepOps.push(op); keepRecs.push(rec); }
          else hardFail = P.key(p);
          continue;
        }
        if (op.o === 'ai') {
          const at = D.valueAt(S.base, op.p.concat(op.k));
          if (at !== undefined) { keepOps.push(op); keepRecs.push(rec); }
          else hardFail = P.key(p);
          continue;
        }
        if (cur !== undefined) { keepOps.push(op); keepRecs.push(rec); }
        else hardFail = P.key(p);
      }
      if (hardFail) {
        const who = whoChanged(hardFail);
        toast(who ? "Can't undo: " + who + ' changed it since' : "Can't undo: it has changed since");
        return false;
      }
      if (st.ed === 's' && S.active && window.FM && FM.spine && FM.spine.blockersForLayers) {
        const lids = Object.create(null); let structural = false;
        for (let i = 0; i < keepOps.length; i++) {
          if (keepOps[i].o === 'li' || keepOps[i].o === 'lr') structural = true;
          const lid = C.Host && C.Host.layerOf ? C.Host.layerOf(keepOps[i]) : null;
          if (lid) lids[lid] = 1;
        }
        const ids = Object.keys(lids);
        if (structural || ids.length > 1) {
          const blocked = FM.spine.blockersForLayers(ids);
          if (blocked) {
            if (st.pre) preIdx++;
            else (intoRedo ? undoStack : redoStack).push(st);
            if (FM.spine.undoBlocked) FM.spine.undoBlocked(blocked);
            return false;
          }
        }
      }
      const inv = D.invertStep({ ops: keepOps, recs: keepRecs, orders: st.orders || [] });
      const sum = { wasSelected: A.selected ? A.selected() : null, paths: [], layerIds: Object.create(null), removed: [], inserted: [], structural: false, projectKeys: Object.create(null) };
      for (let i = 0; i < inv.length; i++) applyLive(inv[i], sum);
      keepIds = null;
      if (A.afterApply) A.afterApply(sum);
      recording = false;
      let res = diffNow('full');
      recording = true;
      const over = !S.active;
      if (!isOwner && !over && res.ops.length) {
        res = backstop(res);
        if (!res.ops.length) {
          if (st.pre) preIdx++;
          else (intoRedo ? undoStack : redoStack).push(st);
          return false;
        }
      }
      if (res.ops.length) {
        if (over) {
          for (let i = 0; i < res.ops.length; i++) D.apply(S.base, res.ops[i]);
        } else if (isOwner) {
          const r = host.local(res.ops);
          if (r.b) { broadcast(r.b, null); lastBatchAt = now(); if (r.b.fix && r.b.fix.length) applyIncoming(r.b.fix, { by: S.mid, own: true }); adoptOrder(r.b.ord); }
        } else {
          const ops = res.ops.map(function (op, i) { return withBefore(op, res.recs[i]); });
          ownAgain(res.ops);
          for (let i = 0; i < res.ops.length; i++) D.apply(S.base, res.ops[i]);
          S.cid += 1;
          for (let i = 0; i < ops.length; i++) if (ops[i].o === 's' || ops[i].o === 'd') pending[P.key(ops[i].p)] = S.cid;
          outstanding.push({ cid: S.cid, ops: ops, sent: false, queued: !S.online || catchingUp, ed: st.ed === 's' ? 's' : undefined });
          counted(outstanding[outstanding.length - 1]);
          rememberCatchup(ops, S.cid);
          undoCids = [S.cid];
          if (S.online) flushOutstanding();
        }
        res.recs.forEach(function (r, i) { if (res.ops[i].o === 's') r.after = clone(res.ops[i].v); });
        const inv = { ops: res.ops, recs: res.recs, orders: res.orders };
        if (st.ed === 's') inv.ed = 's';
        if (st.label) inv.label = st.label;
        if (undoCids) inv.cids = undoCids;
        if (st.arr) inv.arr = true;
        (intoRedo ? redoStack : undoStack).push(inv);
        while (redoStack.length > LIM.UNDO_STEPS) redoStack.shift();
        while (undoStack.length > LIM.UNDO_STEPS) undoStack.shift();
      }
      if (A.autosave && !offProject()) { try { A.autosave(); } catch (e) {} }
      if (soft) {
        const who = whoChanged(S.lastSoftPath);
        S._softNow = { who: who || null };
        if (!simpleOnScreen()) toast(who ? 'Part of this was changed by ' + who + ' since, so it was left alone' : 'Part of this has changed since, so it was left alone');
      }
      return true;
    }

    S.undo = function () {
      const st = undoStack.pop() || preSessionStep();
      if (!st) return false;
      const ok = runStep(st, true);
      if (A.syncUndoButtons) A.syncUndoButtons();
      return ok;
    };
    S.redo = function () {
      const st = redoStack.pop();
      if (!st) return false;
      const ok = runStep(st, false);
      if (A.syncUndoButtons) A.syncUndoButtons();
      return ok;
    };
    S.canUndo = function () { return undoStack.length > 0 || (!!preSnaps && preIdx > 0); };
    S.canRedo = function () { return redoStack.length > 0; };
    S.seedPreSession = function (snaps, metas) { preSnaps = snaps || null; preMetas = metas || null; preIdx = preSnaps ? preSnaps.length - 1 : -1; };
    S._undoDepth = function () { return { undo: undoStack.length, redo: redoStack.length, open: step.ops.length, pre: preIdx }; };
    S.beforeSnap = function () {
      drainQueue();
      release();
      pushLocal('full');
    };
    S.afterCommit = function (meta) { closeStep(meta); };
    S.beforeFlush = function () { release(); pushLocal('full'); S.persist(); };
    S.tick = function (scope) {
      if (!S.active) return 0;
      if (flushTimer != null && now() >= flushAt) { clearFlush(); flushOutstanding(); }
      if (isOwner) serveOwed();
      drainQueue();
      if (!interacting() && (Object.keys(held).length || deferredOrd)) release();
      const n = pushLocal(scope || 'hot');
      maybeHash();
      liveTick();
      if (C.media) { try { C.media.tick(S); } catch (e) { C.lastError = e; } }
      return n;
    };

    function drainQueue() {
      if (frozen() || busy()) return;
      if (firstHeldSeq !== null) {
        const tail = host.tail(firstHeldSeq - 1);
        firstHeldSeq = null;
        if (tail === null) {
          S.stats.resyncs++;
          onSnap(host.snapshot());
        } else {
          for (let i = 0; i < tail.batches.length; i++) {
            const b = tail.batches[i];
            if (b.by === S.mid) continue;
            applyIncoming(b.ops.concat(b.fix || []), { by: b.by });
            adoptOrder(b.ord, true);
          }
        }
        pushLocal('full');
      }
      if (msgQueueGap) {
        msgQueueGap = false;
        S.stats.resyncs++;
        catchingUp = true;
        catchupCopySeen = false;
        outstanding.forEach(function (e) { e.queued = true; rememberCatchup(e.ops, e.cid); });
        sendToHost({ t: 'resync', seq: S.bs, h: S.baseHash() });
        pushLocal('full');
      }
      if (!msgQueue.length) return;
      const q = msgQueue.splice(0, msgQueue.length);
      msgQueueBytes = 0;
      for (let i = 0; i < q.length; i++) {
        guestMessage(q[i].msg);
      }
      pushLocal('full');
    }
    S._queued = function () { return msgQueue.length + (firstHeldSeq === null ? 0 : 1); };
    S._outboxSize = function () { return { ops: outboxOps, bytes: outboxBytes }; };
    let persistTimer = null, persistFails = 0;
    function persistSoon() {
      if (isOwner || !A.persistBase) return;
      if (Object.keys(pending).length || outstanding.length) return;
      if (persistTimer) return;
      persistTimer = setTimeout(function () { persistTimer = null; S.persist(); }, 2000);
    }
    function persistFailed() {
      persistFails++;
      if (persistFails === 3) toast('Your offline backup could not be saved. This device is low on storage');
      if (persistTimer || isOwner || !A.persistBase) return false;
      const wait = Math.min(30000, 2000 * Math.pow(2, Math.min(4, persistFails)));
      persistTimer = setTimeout(function () { persistTimer = null; S.persist(); }, wait);
      return false;
    }
    S.persist = function () {
      if (isOwner || !A.persistBase) return false;
      if (Object.keys(pending).length || outstanding.length) return false;
      const had = roomHad.slice(), gpid = S.gpid;
      const kept = function () {
        persistFails = 0;
        if (!S.active || !(had.length || roomGone.length)) return true;
        roomHad = roomHad.filter(function (id) { return had.indexOf(id) < 0; });
        if (roomGone.length) { try { roomGone = A.stillStored ? listOf(A.stillStored(roomGone, gpid)) : []; } catch (e) {} }
        keepRoomHad();
        return true;
      };
      let r;
      try { r = A.persistBase({ epoch: S.epoch, seq: queueGapSeq !== null ? queueGapSeq : S.bs, cid: S.cid, D: clone({ project: S.base.project, layers: S.base.layers }) }, gpid); }
      catch (e) { return persistFailed(); }
      if (r && typeof r.then === 'function') {
        return r.then(function (ok) { return ok ? kept() : persistFailed(); },
          function () { return persistFailed(); });
      }
      if (r === false) return persistFailed();
      return kept();
    };
    S.recoverOutbox = function (persisted) {
      if (!persisted || !persisted.D) return 0;
      if (!isOwner && A.readRoomIds) { try { roomHad = listOf(A.readRoomIds(S.gpid)).filter(function (id) { return typeof id === 'string'; }); } catch (e) {} }
      const pb = persisted.D;
      S.base = guestBaseOf(pb, A);
      S.epoch = persisted.epoch;
      S.bs = persisted.seq || 0;
      let res = D.diffDoc(S.base, view());
      if (!res.ops.length) return 0;
      if (!isOwner) { res = backstop(res); if (!res.ops.length) return 0; }
      const ops = res.ops.map(function (op, i) { return withBefore(op, res.recs[i]); });
      for (let i = 0; i < res.ops.length; i++) D.apply(S.base, res.ops[i]);
      S.cid += 1;
      for (let i = 0; i < ops.length; i++) if (ops[i].o === 's' || ops[i].o === 'd') pending[P.key(ops[i].p)] = S.cid;
      enqueue({ cid: S.cid, ops: ops, sent: false, queued: true, guessed: true });
      keepMyVersion();
      return ops.length;
    };
    function markOffline() {
      clearFlush();
      if (!S.online) return;
      S.online = false;
      catchingUp = true;
      catchupCopySeen = roomHeard = false;
      for (let i = 0; i < outstanding.length; i++) { outstanding[i].sent = false; outstanding[i].queued = true; }
      for (let i = 0; i < outstanding.length; i++) rememberCatchup(outstanding[i].ops, outstanding[i].cid);
      if (A.onOffline) try { A.onOffline(); } catch (e) {}
    }
    S.setOnline = function (on) {
      if (on === S.online) return;
      if (!on) { markOffline(); return; }
      S.online = true;
      lastHeard = now();
      keepMyVersion();
      sendToHost(helloMsg());
      if (A.onOnline) try { A.onOnline(); } catch (e) {}
    };
    S.myVersion = function () { return clone({ project: view().project, layers: view().layers }); };
    S.myVersionKept = null;
    function keepMyVersion() {
      if (isOwner || !outstanding.some(function (e) { return !e.sent; })) return;
      S.myVersionKept = { D: S.myVersion(), at: now() };
    }
    S.reachable = function (id) {
      if (!keepIds) {
        keepIds = Object.create(null);
        const add = function (l) { if (l && l.id) keepIds[l.id] = 1; };
        (S.base.layers || []).forEach(add);
        const scan = function (stack) {
          for (let i = 0; i < stack.length; i++) {
            const st = stack[i];
            for (let j = 0; j < st.recs.length; j++) {
              const r = st.recs[j];
              if (r && r.b && r.b.id) keepIds[r.b.id] = 1;
              if (st.ops[j] && st.ops[j].id) keepIds[st.ops[j].id] = 1;
            }
          }
        };
        scan(undoStack); scan(redoStack); scan([step]);
      }
      return !!keepIds[id];
    };
    S.setLink = function (ep) {
      const q = quiet;
      quiet = null;
      if (q && q !== ep) { q.onmessage = null; q.onclose = null; try { q.close('replaced'); } catch (e) {} }
      link = ep;
      lastHeard = now();
      if (!ep) return;
      ep.onmessage = function (ch, msg) { S.onMessage(ch, msg, null); };
      ep.onclose = function () { if (link === ep) { if (quiet === ep) quiet = null; markOffline(); } };
      ep.onopen = function () { S.online = true; sendToHost(helloMsg()); };
    };
    S.hello = function (info) {
      const i = info || {};
      return sendToHost(helloMsg({ name: i.name, color: i.color }));
    };
    function helloMsg(extra) {
      const me = S.me || {};
      const m = { t: 'hello', role: S.role, have: { epoch: S.epoch, seq: queueGapSeq === null ? S.bs : queueGapSeq }, proto: C.PROTO, schema: C.SCHEMA_REV, rl: 1 };
      if (typeof me.name === 'string') m.name = me.name;
      if (typeof me.color === 'string') m.color = me.color;
      if (typeof me.mk === 'string') m.mk = me.mk;
      if (me.dev === 'phone' || me.dev === 'pc') m.dev = me.dev;
      if (typeof me.app === 'string') m.app = me.app;
      const x = extra || {};
      Object.keys(x).forEach(function (k) { if (x[k] !== undefined) m[k] = x[k]; });
      return m;
    }
    S._helloMsg = helloMsg;
    S.setLiveness = function (on) { liveness = !!on; lastHeard = now(); lastPing = 0; lastTick = 0; return liveness; };
    function linkGrace() { return (C.link && C.link.grace) ? C.link.grace() : (LIM.LINK_GRACE || 120000); }
    function liveTick() {
      if (!liveness || isOwner || !link || !link.open || (!S.online && quiet !== link)) { lastTick = 0; return; }
      const t = now();
      const gap = lastTick ? t - lastTick : 0;
      lastTick = t;
      if (gap > 2 * LIM.PING) { lastHeard = t; lastPing = t; sendToHost({ t: 'ping', n: ++pingN }); return; }
      const silent = t - lastHeard;
      if (silent > linkGrace()) { quiet = null; try { link.close('silence'); } catch (e) {} return; }
      if (S.online && silent > LIM.OFFLINE_AFTER) { quiet = link; markOffline(); }
      if (t - lastPing >= LIM.PING) { lastPing = t; sendToHost({ t: 'ping', n: ++pingN }); }
    }
    S.addPeer = function (ep, info) {
      if (ep && ep.open === false) return null;
      const i = info || { role: 'editor' };
      const again = (typeof i.mid === 'string' && /^m\d{1,6}$/.test(i.mid) && !peers[i.mid] && +i.mid.slice(1) <= nextMid) ? i.mid : null;
      const mid = again || ('m' + (++nextMid));
      peers[mid] = ep;
      host.join(mid, i);
      if (typeof i.rid === 'string' && typeof i.tok === 'string') grants[mid] = { rid: i.rid, tok: i.tok, hub: typeof i.hub === 'string' ? i.hub : undefined };
      else delete grants[mid];
      ep.onmessage = function (ch, msg) { S.onMessage(ch, msg, mid); };
      ep.onclose = function () { };
      return mid;
    };
    S.midTop = function () { return nextMid; };
    S.setPeerRole = function (mid, role) {
      if (!isOwner || !host.members[mid]) return false;
      host.setRole(mid, role);
      askGone(mid);
      const now_ = host.members[mid].role;
      sendTo(mid, { t: 'role', role: now_ });
      sendSettings(mid);
      return now_ === role;
    };
    S.roomSettings = isOwner ? { roExport: true, editorsInvite: false, max: LIM.PEOPLE_DEFAULT } : null;
    function settingsFor(mid) {
      const rs = S.roomSettings || {};
      const m = host && host.members[mid];
      const out = { roExport: rs.roExport !== false, editorsInvite: rs.editorsInvite === true, max: rs.max || LIM.PEOPLE_DEFAULT };
      if (host && host.ownerSelf && host.ownerSelf.name) out.owner = host.ownerSelf.name;
      if (out.editorsInvite && m && m.role === 'editor' && typeof rs.link === 'string') { out.link = rs.link; out.ask = rs.ask !== false; out.linkRole = rs.linkRole || 'editor'; }
      return out;
    }
    function sendSettings(mid) { if (isOwner && host && host.members[mid]) sendTo(mid, { t: 'settings', s: settingsFor(mid) }); }
    S.setRoomSettings = function (rs) {
      if (!isOwner || !rs || typeof rs !== 'object') return false;
      S.roomSettings = { roExport: rs.roExport !== false, editorsInvite: rs.editorsInvite === true, max: rs.max || LIM.PEOPLE_DEFAULT, link: typeof rs.link === 'string' ? rs.link : null,
        ask: rs.ask !== false, linkRole: (rs.linkRole === 'viewer' || rs.linkRole === 'commenter') ? rs.linkRole : 'editor' };
      Object.keys(peers).forEach(sendSettings);
      return true;
    };
    S._settingsFor = settingsFor;
    S.dropPeer = function (mid) {
      host.part(mid); delete peers[mid]; delete grants[mid]; delete catchBudget[mid];
      askGone(mid);
      if (C.media && C.media.forget) C.media.forget(S, mid);
    };
    S.peerIds = function () { return Object.keys(peers); };
    S.sendMsg = function (mid, msg) { return isOwner ? sendTo(mid, msg) : sendToHost(msg); };
    S.sendBulk = function (mid, buf) {
      const ep = isOwner ? peers[mid] : link;
      if (!ep || !ep.open) return false;
      return ep.send('bulk', buf);
    };
    S.endpoint = function (mid) { return isOwner ? peers[mid] : link; };

    S.stop = function (why) {
      clearFlush();
      S.active = false;
      S.stopWhy = why || (isOwner ? 'ended' : 'left');
      if (C.media) { try { C.media.detach(S); } catch (e) {} }
      if (isOwner) broadcast({ t: 'bye', why: why || 'ended' }, null);
      else sendToHost({ t: 'bye', why: why || 'left' });
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      Object.keys(peers).forEach(function (m) { if (peers[m]) peers[m].close(); delete peers[m]; });
      if (link) { link.close(); link = null; }
    };
    S._pending = function () { return Object.assign(Object.create(null), pending); };
    S._held = function () { return Object.keys(held); };
    S._deferred = function () { return Object.keys(deferred); };
    S._outstanding = function () { return outstanding.map(function (e) { return { cid: e.cid, n: e.ops.length, sent: e.sent }; }); };
    S._release = release;
    S._pushLocal = pushLocal;
    S._forced = function () { return forced.length; };
    S._onClash = onClash;
    function revKey(op) {
      if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') return 'L*';
      if (op.o === 'am') return 'A:' + P.key(op.p.slice(0, -1));
      if (op.o === 'ai') return P.key(op.p.concat(op.k));
      return P.key(op.p);
    }
    function revertToBase(bad) {
      if (!bad || !bad.length) return 0;
      const want = Object.create(null);
      for (let i = 0; i < bad.length; i++) want[revKey(bad[i])] = 1;
      const sum = { wasSelected: A.selected ? A.selected() : null, paths: [], layerIds: Object.create(null), removed: [], inserted: [], structural: false, projectKeys: Object.create(null) };
      const back = D.diffDoc(view(), S.base);
      let n = 0;
      for (let i = 0; i < back.ops.length; i++) {
        const op = back.ops[i];
        if (!want[revKey(op)]) continue;
        applyLive(op, sum);
        n++;
      }
      if (want['L*'] && Array.isArray(S.base.layers)) {
        if (!offProject()) D.applyOrder(doc(), { p: null, f: 'id', k: S.base.layers.map(function (l) { return l && l.id; }) });
        sum.structural = true;
      }
      keepIds = null;
      if (A.afterApply) A.afterApply(sum);
      S.stats.reverted = (S.stats.reverted || 0) + n;
      return n;
    }
    S._revertToBase = revertToBase;
    function refusedOnce() {
      const t = now();
      if (t - refusedAt < 1500) return;
      refusedAt = t;
      toast(S.role === 'viewer' ? 'View only. Ask ' + ownerWord() + ' for edit access' : 'You can comment here. Ask ' + ownerWord() + ' for edit access to change the project', 3000);
    }
    function ownerWord() { return (S.hostName && typeof S.hostName === 'string') ? S.hostName : 'the owner'; }
    function refuseLocal(rej, ops) {
      const bad = [];
      for (let i = 0; i < rej.length; i++) { const op = ops[rej[i][0]]; if (op) bad.push(op); }
      revertToBase(bad);
      if (rej.some(function (x) { return x[1] === 'lease'; })) leaseToast(rej, ops, 'this');
      else toast('That change could not be made, so it was put back');
    }
    function leaseToast(rej, ops, what) {
      const who = holderSaid(rej, ops);
      const r = (rej || []).filter(function (x) { return x[1] === 'lease'; });
      let del = null;
      for (let i = 0; i < r.length; i++) { const op = ops && ops[r[i][0]]; if (op && op.o === 'lr') { del = op.id; break; } }
      if (del && A.toastAction) {
        const L = D.valueAt(S.base, ['L', del]);
        const nm = (L && typeof L.name === 'string' && L.name) ? '“' + L.name.slice(0, 40) + '”' : 'that layer';
        try { A.toastAction(who + ' is editing ' + nm + '. It wasn’t deleted. Tap to delete anyway', function () { S.forceDelete(del); }); } catch (e) {}
        return;
      }
      toast(who + ' is editing ' + (what || 'this'));
    }
    S.forceDelete = function (id) {
      if (typeof id !== 'string') return false;
      forceIds[id] = 1;
      if (A.deleteLayer) { try { A.deleteLayer(id); } catch (e) {} }
      pushLocal('hot');
      return true;
    };
    S._forceIds = function () { return Object.keys(forceIds); };
    function holderSaid(rej, ops) {
      const r = (rej || []).filter(function (x) { return x[1] === 'lease'; })[0];
      const op = r && ops ? ops[r[0]] : null;
      const lid = op ? layerIdOf(op) : null;
      let name = null;
      if (lid && C.presence && C.presence.holderName) { try { name = C.presence.holderName(lid); } catch (e) { name = null; } }
      return name || 'Someone else';
    }

    return S;
  }

  C.Session = Session;
  Session.ownCorrections = ownCorrections;
  C._viewOfProject = viewOfProject;
  C.DENY = DENY;
  const CTRL_ = /[\u0000-\u001f\u007f-\u009f]/g;
  function cleanStr(s, n) { return typeof s === 'string' ? s.replace(CTRL_, '').trim().slice(0, n) : ''; }
  function meOf(o) { return { name: o.name, color: o.color, mk: o.mk, dev: o.dev, app: o.app }; }
  function joinHello(o) {
    const m = { t: 'hello', role: o.role || 'editor', name: o.name, color: o.color, have: { epoch: null, seq: 0 }, proto: C.PROTO, schema: C.SCHEMA_REV, rl: 1 };
    if (typeof o.mk === 'string') m.mk = o.mk;
    if (o.dev === 'phone' || o.dev === 'pc') m.dev = o.dev;
    if (typeof o.app === 'string') m.app = o.app;
    return m;
  }
  function guestGate(w) {
    const g = C.signal && C.signal.schemaGate ? C.signal.schemaGate(w) : null;
    return g === 'host-older' ? 'guest-older' : g === 'guest-older' ? 'host-older' : null;
  }
  function tidyOnArm(A, inv, base) {
    const out = { ops: [], recs: [] };
    const ls = base.layers || [];
    for (let i = 0; i < ls.length; i++) {
      if (!ls[i] || !ls[i].id) continue;
      const c = clone(ls[i]);
      inv.layer(c);
      D.diffNode(['L', ls[i].id], ls[i], c, out);
    }
    if (base.project) {
      const pc = clone(base.project);
      inv.project(pc);
      D.diffNode(['P'], base.project, pc, out);
    }
    const cm = base.project && base.project.comments;
    if (Array.isArray(cm)) {
      const seenC = Object.create(null), want = [];
      let changed = false;
      for (let i = 0; i < cm.length; i++) {
        const c = cm[i];
        if (!c || typeof c !== 'object' || typeof c.id !== 'string') { want.push(c); continue; }
        if (seenC[c.id]) { changed = true; continue; }
        seenC[c.id] = true;
        if (!Array.isArray(c.replies)) { want.push(c); continue; }
        const seenR = Object.create(null), rr = [];
        let cut = false;
        for (let j = 0; j < c.replies.length; j++) {
          const r = c.replies[j];
          if (r && typeof r === 'object' && typeof r.id === 'string') {
            if (seenR[r.id]) { cut = true; continue; }
            seenR[r.id] = true;
          }
          rr.push(r);
        }
        if (!cut) { want.push(c); continue; }
        changed = true;
        const cc = clone(c);
        cc.replies = clone(rr);
        want.push(cc);
      }
      if (changed) {
        out.ops.push({ o: 's', p: ['P', 'comments'], v: clone(want) });
        out.recs.push({ p: ['P', 'comments'], o: 's', b: clone(cm) });
      }
    }
    const cl = clone(base.layers || []);
    if (inv.layers) inv.layers(cl);
    for (let i = 0; i < cl.length; i++) {
      const want = cl[i];
      const j = P.indexOfKey(base.layers || [], 'id', want.id);
      if (j < 0) continue;
      if (!eq((base.layers[j] || {}).parent, want.parent)) {
        out.ops.push({ o: 's', p: ['L', want.id, 'parent'], v: clone(want.parent) });
        out.recs.push({ p: ['L', want.id, 'parent'], o: 's', b: clone(base.layers[j].parent) });
      }
    }
    for (let i = 0; i < out.ops.length; i++) {
      D.apply(base, out.ops[i]);
      D.apply(A.doc(), out.ops[i], { live: true });
    }
    return out.ops.length;
  }
  function midsUsed(doc) {
    let top = 0;
    const see = function (by) {
      const m = by && typeof by.mid === 'string' ? /^m(\d{1,6})$/.exec(by.mid) : null;
      if (m) top = Math.max(top, +m[1]);
    };
    const l = doc && doc.project && Array.isArray(doc.project.comments) ? doc.project.comments : [];
    for (let i = 0; i < l.length; i++) {
      if (!l[i] || typeof l[i] !== 'object') continue;
      see(l[i].by);
      if (Array.isArray(l[i].replies)) for (let j = 0; j < l[i].replies.length; j++) see(l[i].replies[j] && l[i].replies[j].by);
    }
    const n = doc && doc.project && Array.isArray(doc.project.notes) ? doc.project.notes : [];
    for (let i = 0; i < n.length; i++) if (n[i] && typeof n[i] === 'object') see(n[i].by);
    return top;
  }

  C.share = function (opts) {
    const o = opts || {};
    const A = o.adapter || C.bridge;
    const inv = o.invariants || A.invariants();
    if (A.normalizeDerived) A.normalizeDerived();
    const v = A.view();
    const base = clone({ project: v.project, layers: v.layers });
    const tidied = tidyOnArm(A, inv, base);
    const host = C.Host({ base: base, invariants: inv, ownerInfo: o.ownerInfo, now: o.now, rand: o.rand });
    const S = Session({ adapter: A, role: 'owner', mid: 'o', host: host, now: o.now, rand: o.rand, midFloor: Math.max(+o.midFloor || 0, midsUsed(base)) });
    S.tidied = tidied;
    S.pid = (FM.storage && FM.storage.openProjectId) ? FM.storage.openProjectId() : null;
    if (C.media) C.media.install(S, { sid: o.sid || S.pid });
    if (tidied && FM.history && FM.history.commit) FM.history.commit();
    if (FM.history && FM.history._snapshotsUpTo) S.seedPreSession(FM.history._snapshotsUpTo(), FM.history._metasUpTo ? FM.history._metasUpTo() : null);
    C.attach(S, o);
    return S;
  };
  C.sameDeviceCopy = function (D_, exceptPid, spares) {
    const here = FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null;
    const ids = Object.create(null);
    const ls = (D_ && D_.layers) || [];
    for (let i = 0; i < ls.length; i++) if (ls[i] && ls[i].id) ids[ls[i].id] = 1;
    const list = (FM.projects && FM.projects.list()) || [];
    for (let i = 0; i < list.length; i++) {
      const pid = list[i].id;
      if (pid === exceptPid) continue;
      let doc = null;
      try { doc = JSON.parse(localStorage.getItem('fm.proj.' + pid) || 'null'); } catch (e) { doc = null; }
      const sp = ((spares && spares.docs) || []).filter(function (d) { return d.id === pid; })[0];
      const dl = ((doc && doc.layers) || []).concat((sp && sp.doc.layers) || [], (pid === here && FM.scene && FM.scene.layers) || []);
      for (let j = 0; j < dl.length; j++) {
        if (dl[j] && ids[dl[j].id]) return { pid: pid, linked: !!list[i].collab, name: list[i].name };
      }
    }
    return null;
  };
  C.join = function (opts) {
    const o = opts || {};
    const ep = o.link;
    if (!ep) return Promise.reject({ why: 'no-link' });
    const A = o.adapter || C.bridge;
    return new Promise(function (resolve, reject) {
      let welcome = null, settled = false;
      const early = [];
      const timer = setTimeout(function () { if (!settled) { settled = true; reject({ why: 'timeout' }); } },
        o.timeoutMs || (C.LIMITS && C.LIMITS.JOIN_WAIT) || 140000);
      ep.onclose = function () { if (!settled) { settled = true; clearTimeout(timer); reject({ why: 'closed' }); } };
      ep.onmessage = function (ch, msg) {
        if (ch !== 'ctl' || !msg) return;
        if (msg.t === 'welcome') {
          const g = guestGate(msg);
          if (g) { if (!settled) { settled = true; clearTimeout(timer); reject({ why: g, app: cleanStr(msg.app, 16) }); } return; }
          welcome = msg;
          return;
        }
        if (msg.t === 'refused' || msg.t === 'deny') {
          if (!settled) { settled = true; clearTimeout(timer); reject({ why: cleanStr(msg.why, 16) || 'refused', app: cleanStr(msg.app, 16) }); }
          return;
        }
        if (msg.t === 'snap') { finish(msg); return; }
        early.push({ ch: ch, msg: msg });
      };
      ep.send('ctl', joinHello(o));

      function finish(snap) {
        if (settled) return;
        settled = true; clearTimeout(timer);
        Promise.resolve().then(function () {
          snap = Object.assign({}, snap, { D: cleanRoomDoc(snap.D) });
          if (!snap.D) return Promise.reject({ why: 'failed' });
          return FM.storage && FM.storage.spareDocs ? FM.storage.spareDocs(null).catch(function () { return null; }) : { docs: [], all: true };
        }).then(function (spares) {
          const clash = C.sameDeviceCopy(snap.D, null, spares);
          if (!(spares && spares.all) && (!clash || o.onConflict === 'replace' || o.onConflict === 'keepFirst')) return Promise.reject({ why: 'here-busy' });
          if (!clash) return null;
          if (o.onConflict === 'replace') return FM.projects.remove(clash.pid).then(function (r) { return r === false ? Promise.reject({ why: 'here-busy' }) : null; });
          if (o.onConflict === 'keepFirst') return FM.projects.detachLinked(clash.pid).then(function (nid) {
            return C.sameDeviceCopy(snap.D, null, spares) ? Promise.reject({ why: 'same-device', pid: clash.pid }) : null;
          });
          return Promise.reject({ why: 'same-device', pid: clash.pid, linked: clash.linked, name: clash.name });
        }).then(function () {
          if (o.cancelled && o.cancelled()) return Promise.reject({ why: 'cancelled' });
          const gpid = FM.projects.createLinked({
            sid: o.sid, sk: o.sk, code: o.code || null,
            hostName: cleanStr((welcome && welcome.hostName) || o.hostName, 32), hostColor: o.hostColor,
            mid: welcome && welcome.mid, role: (welcome && welcome.role) || o.role || 'editor',
            rid: welcome && typeof welcome.rid === 'string' ? welcome.rid.slice(0, 32) : null,
            tok: welcome && typeof welcome.tok === 'string' ? welcome.tok.slice(0, 64) : null,
            hub: welcome && typeof welcome.hub === 'string' ? welcome.hub.slice(0, 32) : null,
            epoch: snap.epoch, seq: snap.seq, name: o.name
          }, snap.D);
          if (!gpid) return Promise.reject({ why: 'no-room' });
          const tabPid = function () { return FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null; };
          const previous = tabPid();
          return FM.projects.open(gpid).then(function (opened) {
            const cancelled = o.cancelled && o.cancelled();
            if (opened === false || cancelled) {
              const back = cancelled && tabPid() === gpid ? FM.projects.open(previous, { confirmed: true }) : null;
              return Promise.resolve(back).catch(function () {}).then(function () { return FM.projects.remove(gpid); }).catch(function () {}).then(function () { return Promise.reject({ why: cancelled ? 'cancelled' : 'no-room' }); });
            }
            const S = Session({
              adapter: A, role: (welcome && welcome.role) || o.role || 'editor',
              mid: (welcome && welcome.mid) || 'g',
              base: clone({ project: snap.D.project, layers: snap.D.layers }),
              epoch: snap.epoch, now: o.now, rand: o.rand
            });
            S.bs = snap.seq;
            S.gpid = gpid;
            S.pid = gpid;
            S.sid = o.sid || gpid;
            S.me = meOf(o);
            if (C.media) C.media.install(S, { sid: S.sid });
            S.setLink(ep);
            C.attach(S, o);
            for (let i = 0; i < early.length; i++) {
              const m = early[i];
              if (m.msg.t === 'b' && m.msg.seq != null && m.msg.seq <= snap.seq) continue;
              try { S.onMessage(m.ch, m.msg, null); } catch (e) { C.lastError = e; }
            }
            early.length = 0;
            if (ep.open === false && S.active) S.setOnline(false);
            resolve({ gpid: gpid, session: S });
          });
        }).catch(function (e) { reject(e && e.why ? e : { why: 'failed', err: String(e) }); });
      }
    });
  };
  let leaving = 0;
  C.leaving = function () { return leaving > 0; };
  C.leave = function (opts) {
    const o = opts || {};
    const s = C.session;
    if (!s) return Promise.resolve(null);
    if (s.isOwner) { C.end(); return Promise.resolve(null); }
    const gpid = s.gpid || (FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null);
    const card = ((FM.projects && FM.projects.list()) || []).filter(function (p) { return p.id === gpid; })[0];
    if (!card || !card.collab) { s.stop('left'); C.detach(); return Promise.resolve(null); }
    const watchOnly = !!(C.watchOnly && C.watchOnly(gpid));
    const roomSid = (s._media && s._media.sid) || s.sid || (card.collab && card.collab.sid) || null;
    try { if (FM.projects.patchCollab) FM.projects.patchCollab(gpid, { ended: 'left' }); } catch (e) {}
    leaving++;
    s.stop('left');
    C.detach({ holdReload: true });
    const settled = function (v) { leaving = Math.max(0, leaving - 1); C.runPendingReload(); return v; };
    const job = (o.keep === false || watchOnly) ? C.dropCopy(gpid, roomSid) : FM.projects.detachLinked(gpid);
    return Promise.resolve(job).then(settled, function (e) { settled(); throw e; });
  };
  C.dropCopy = function (gpid, sid) {
    if (FM.storage && FM.storage.openProjectId && FM.storage.openProjectId() === gpid && FM.storage.flushSync) {
      try { FM.storage.flushSync(); } catch (e) {}
    }
    return Promise.resolve(FM.projects.remove(gpid)).then(function () {
      if (!sid || !C.media || !C.media.gcParts) return null;
      return Promise.resolve(C.media.gcParts({ sid: sid, force: true })).then(function () { return null; }, function () { return null; });
    });
  };
  C.reopen = function (opts) {
    const o = opts || {};
    const ep = o.link;
    const A = o.adapter || C.bridge;
    const gpid = o.gpid || (FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null);
    return Promise.resolve(A.readBase ? A.readBase(gpid) : null).then(function (stored) {
      if (FM.storage && FM.storage.openProjectId && FM.storage.openProjectId() !== gpid) return null;
      let saved = stored;
      if ((!saved || !saved.D) && o.fallbackLive) {
        const v = A.view();
        saved = { D: clone({ project: v.project, layers: v.layers }), epoch: null, seq: 0, cid: 0 };
      }
      if (!saved || !saved.D) return null;
      const S = Session({ adapter: A, role: o.role || 'editor', mid: o.mid || 'g', base: clone(saved.D), epoch: saved.epoch, now: o.now, rand: o.rand });
      S.gpid = gpid;
      S.pid = gpid;
      S.bs = saved.seq || 0;
      S.cid = saved.cid || 0;
      S.sid = o.sid || saved.sid || gpid;
      if (C.media) C.media.install(S, { sid: S.sid });
      const owed = S.recoverOutbox(saved);
      S.me = meOf(o);
      S.setLink(ep);
      C.attach(S, o);
      ep.send('ctl', S._helloMsg({ name: o.name }));
      if (S.active && ep.open === false) S.setOnline(false);
      return { session: S, owed: owed, gpid: gpid };
    });
  };
  C.end = function (opts) {
    const s = C.session;
    if (!s) return null;
    s.stop('ended');
    C.detach(opts && opts.holdReload ? { holdReload: true } : undefined);
    return s;
  };

})(window.FM);
