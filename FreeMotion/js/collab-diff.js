window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const P = C.path;
  const canon = P.canon, eq = P.eq, clone = P.clone, cyrb53 = P.cyrb53;
  const hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];

  function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function present(o, k) { return hasOwn(o, k) && o[k] !== undefined; }
  function syncableKey(k) { return P.syncable(k) && P.isKeySeg(k); }
  function lisIndices(a) {
    const n = a.length;
    if (!n) return [];
    const tails = [], prev = new Array(n);
    for (let i = 0; i < n; i++) prev[i] = -1;
    for (let i = 0; i < n; i++) {
      let lo = 0, hi = tails.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (a[tails[mid]] < a[i]) lo = mid + 1; else hi = mid; }
      if (lo > 0) prev[i] = tails[lo - 1];
      if (lo === tails.length) tails.push(i); else tails[lo] = i;
    }
    const out = [];
    let k = tails[tails.length - 1];
    while (k >= 0) { out.push(k); k = prev[k]; }
    out.reverse();
    return out;
  }
  function nodeAt(root, path, upto) {
    if (!root) return undefined;
    let cur;
    for (let i = 0; i < upto; i++) {
      const s = path[i];
      if (i === 0) { cur = (s === 'P') ? root.project : (s === 'L') ? root.layers : undefined; }
      else if (i === 1 && path[0] === 'L') {
        if (!Array.isArray(cur)) return undefined;
        const idx = P.indexOfKey(cur, 'id', s);
        cur = idx < 0 ? undefined : cur[idx];
      } else if (P.isKeyedSeg(s)) {
        if (!Array.isArray(cur)) return undefined;
        const idx = P.indexOfKey(cur, P.keyedField(s), P.keyedValue(s));
        cur = idx < 0 ? undefined : cur[idx];
      } else {
        if (!cur || typeof cur !== 'object') return undefined;
        cur = cur[s];
      }
      if (cur === undefined) return undefined;
    }
    return cur;
  }
  function valueAt(root, path) {
    if (!Array.isArray(path) || !path.length) return undefined;
    return nodeAt(root, path, path.length);
  }
  function patchObject(dst, src) {
    const dk = Object.keys(dst);
    for (let i = 0; i < dk.length; i++) {
      const k = dk[i];
      if (k.charCodeAt(0) === 95) continue;
      if (!present(src, k)) delete dst[k];
    }
    const sk = Object.keys(src);
    for (let i = 0; i < sk.length; i++) {
      const k = sk[i];
      if (k.charCodeAt(0) === 95 || FORBIDDEN.indexOf(k) >= 0) continue;
      const sv = src[k];
      if (sv === undefined) continue;
      const dv = dst[k];
      if (isPlainObject(sv) && isPlainObject(dv)) patchObject(dv, sv);
      else if (Array.isArray(sv) && Array.isArray(dv)) fillArray(dv, sv);
      else dst[k] = clone(sv);
    }
  }
  function fillArray(dst, src) {
    dst.length = 0;
    for (let i = 0; i < src.length; i++) dst.push(clone(src[i]));
  }
  function clearRuntimeKeys(obj) {
    if (!obj || typeof obj !== 'object') return;
    const ks = Object.keys(obj);
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i];
      if (k.charCodeAt(0) === 95 && k !== '_expanded') delete obj[k];
    }
  }
  function resolveAnchor(arr, field, a) {
    if (a == null) return null;
    return P.indexOfKey(arr, field, a) >= 0 ? a : null;
  }
  function moveAfter(arr, from, a, field) {
    const el = arr.splice(from, 1)[0];
    let at = 0;
    if (a != null) { const ai = P.indexOfKey(arr, field, a); at = ai < 0 ? 0 : ai + 1; }
    arr.splice(at, 0, el);
    return at;
  }
  function apply(target, op, opts) {
    if (!target || !op || typeof op !== 'object') return 'bad';
    const o = opts || {};
    switch (op.o) {
      case 's': return applySet(target, op, o);
      case 'd': return applyDel(target, op, o);
      case 'li': return applyLi(target, op, o);
      case 'lr': return applyLr(target, op, o);
      case 'mv': return applyMv(target, op, o);
      case 'ai': return applyAi(target, op, o);
      case 'ar': return applyAr(target, op, o);
      case 'am': return applyAm(target, op, o);
      default: return 'bad';
    }
  }
  function locate(target, p) {
    if (!P.valid(p)) return null;
    if (p.length === 1) return { kind: 'root', obj: target, key: (p[0] === 'P' ? 'project' : 'layers') };
    const parent = nodeAt(target, p, p.length - 1);
    if (parent === undefined || parent === null) return { kind: 'gone' };
    const last = p[p.length - 1];
    if (p.length === 2 && p[0] === 'L') {
      if (!Array.isArray(parent)) return { kind: 'gone' };
      return { kind: 'keyed', arr: parent, field: 'id', val: last };
    }
    if (P.isKeyedSeg(last)) {
      if (!Array.isArray(parent)) return { kind: 'gone' };
      return { kind: 'keyed', arr: parent, field: P.keyedField(last), val: P.keyedValue(last) };
    }
    if (typeof parent !== 'object' || Array.isArray(parent)) return { kind: 'gone' };
    return { kind: 'obj', obj: parent, key: last };
  }

  function touchedLayer(target, p, o) {
    if (!o.live || p[0] !== 'L' || p.length < 2) return;
    clearRuntimeKeys(nodeAt(target, ['L', p[1]], 2));
  }

  function applySet(target, op, o) {
    const p = op.p;
    const loc = locate(target, p);
    if (!loc) return 'bad';
    if (loc.kind === 'gone') return 'gone';
    if (P.namesKeyField(p)) return 'bad';
    let cur, write;
    if (loc.kind === 'keyed') {
      const idx = P.indexOfKey(loc.arr, loc.field, loc.val);
      if (idx < 0) return 'gone';
      cur = loc.arr[idx];
      if (!isPlainObject(op.v) || !isPlainObject(cur)) return 'bad';
      write = function (v) {
        patchObject(cur, v);
        cur[loc.field] = loc.val;
        return cur;
      };
    } else {
      const holder = loc.obj, key = loc.key;
      if (FORBIDDEN.indexOf(key) >= 0) return 'bad';
      cur = holder[key];
      write = function (v) {
        if (isPlainObject(v) && isPlainObject(cur)) { patchObject(cur, v); return cur; }
        if (Array.isArray(v) && Array.isArray(cur)) { fillArray(cur, v); return cur; }
        return (holder[key] = clone(v));
      };
    }
    if (eq(cur, op.v)) return 'noop';
    const written = write(op.v);
    if (o.live) { clearRuntimeKeys(isPlainObject(written) ? written : null); touchedLayer(target, p, o); }
    return 'ok';
  }

  function applyDel(target, op, o) {
    const p = op.p;
    const loc = locate(target, p);
    if (!loc) return 'bad';
    if (loc.kind === 'gone') return 'gone';
    if (loc.kind !== 'obj') return 'bad';
    if (P.namesKeyField(p)) return 'bad';
    if (!present(loc.obj, loc.key)) return 'noop';
    delete loc.obj[loc.key];
    if (o.live) touchedLayer(target, p, o);
    return 'ok';
  }

  function applyLi(target, op, o) {
    const arr = target.layers;
    if (!Array.isArray(arr)) return 'gone';
    if (typeof op.id !== 'string' || !P.KEYVAL_RE.test(op.id) || !isPlainObject(op.v)) return 'bad';
    const a = resolveAnchor(arr, 'id', op.a);
    const at = (a == null) ? 0 : P.indexOfKey(arr, 'id', a) + 1;
    const cur = P.indexOfKey(arr, 'id', op.id);
    if (cur >= 0) {
      const before = canon(arr[cur]), wasAt = cur;
      patchObject(arr[cur], op.v);
      arr[cur].id = op.id;
      const now = moveAfter(arr, P.indexOfKey(arr, 'id', op.id), a, 'id');
      if (o.live) clearRuntimeKeys(arr[now]);
      return (before === canon(arr[now]) && wasAt === now) ? 'noop' : 'ok';
    }
    const el = clone(op.v);
    el.id = op.id;
    arr.splice(Math.min(at, arr.length), 0, el);
    return 'ok';
  }

  function applyLr(target, op, o) {
    const arr = target.layers;
    if (!Array.isArray(arr)) return 'gone';
    const idx = P.indexOfKey(arr, 'id', op.id);
    if (idx < 0) return 'gone';
    if (o.live && typeof o.teardown === 'function') { try { o.teardown(op.id); } catch (e) {} }
    arr.splice(idx, 1);
    return 'ok';
  }

  function applyMv(target, op, o) {
    const arr = target.layers;
    if (!Array.isArray(arr)) return 'gone';
    const idx = P.indexOfKey(arr, 'id', op.id);
    if (idx < 0) return 'gone';
    const a = resolveAnchor(arr, 'id', op.a);
    if (a === op.id) return 'bad';
    const before = arr.map(function (l) { return l && l.id; }).join(',');
    moveAfter(arr, idx, a, 'id');
    return before === arr.map(function (l) { return l && l.id; }).join(',') ? 'noop' : 'ok';
  }

  function keyedTarget(target, op) {
    const p = op.p;
    if (!P.valid(p)) return null;
    const arr = nodeAt(target, p, p.length);
    return Array.isArray(arr) ? arr : undefined;
  }

  function applyAi(target, op, o) {
    if (!P.isKeyedSeg(op.k) || !isPlainObject(op.v)) return 'bad';
    const arr = keyedTarget(target, op);
    if (arr === null) return 'bad';
    if (arr === undefined) return 'gone';
    const field = P.keyedField(op.k), val = P.keyedValue(op.k);
    const a = (op.a == null) ? null : (P.isKeyedSeg(op.a) ? P.keyedValue(op.a) : null);
    const anchor = resolveAnchor(arr, field, a);
    const cur = P.indexOfKey(arr, field, val);
    if (cur >= 0) {
      const before = canon(arr[cur]), wasAt = cur;
      patchObject(arr[cur], op.v);
      arr[cur][field] = val;
      const now = moveAfter(arr, P.indexOfKey(arr, field, val), anchor, field);
      return (before === canon(arr[now]) && wasAt === now) ? 'noop' : 'ok';
    }
    const el = clone(op.v);
    el[field] = val;
    const at = (anchor == null) ? 0 : P.indexOfKey(arr, field, anchor) + 1;
    arr.splice(Math.min(at, arr.length), 0, el);
    if (o.live) touchedLayer(target, op.p, o);
    return 'ok';
  }

  function applyAr(target, op, o) {
    const p = op.p;
    if (!P.valid(p) || p.length < 2 || !P.isKeyedSeg(p[p.length - 1])) return 'bad';
    const arr = nodeAt(target, p, p.length - 1);
    if (!Array.isArray(arr)) return 'gone';
    const last = p[p.length - 1];
    const idx = P.indexOfKey(arr, P.keyedField(last), P.keyedValue(last));
    if (idx < 0) return 'gone';
    arr.splice(idx, 1);
    if (o.live) touchedLayer(target, p, o);
    return 'ok';
  }

  function applyAm(target, op, o) {
    const p = op.p;
    if (!P.valid(p) || p.length < 2 || !P.isKeyedSeg(p[p.length - 1])) return 'bad';
    const arr = nodeAt(target, p, p.length - 1);
    if (!Array.isArray(arr)) return 'gone';
    const last = p[p.length - 1], field = P.keyedField(last), val = P.keyedValue(last);
    const idx = P.indexOfKey(arr, field, val);
    if (idx < 0) return 'gone';
    const a = (op.a == null) ? null : (P.isKeyedSeg(op.a) ? P.keyedValue(op.a) : null);
    if (a === val) return 'bad';
    const anchor = resolveAnchor(arr, field, a);
    const before = arr.map(function (e) { return e && e[field]; }).join(',');
    moveAfter(arr, idx, anchor, field);
    if (o.live) touchedLayer(target, p, o);
    return before === arr.map(function (e) { return e && e[field]; }).join(',') ? 'noop' : 'ok';
  }
  function applyOrder(target, st) {
    const arr = (st.p == null) ? (target && target.layers) : valueAt(target, st.p);
    if (!Array.isArray(arr)) return 'gone';
    const field = st.f || 'id';
    const rank = Object.create(null);
    const want = st.k || [];
    for (let i = 0; i < want.length; i++) if (want[i] != null) rank[want[i]] = i;
    const slots = [], known = [];
    for (let i = 0; i < arr.length; i++) {
      const k = arr[i] && arr[i][field];
      if (k != null && rank[k] !== undefined) { slots.push(i); known.push(arr[i]); }
    }
    known.sort(function (a, b) { return rank[a[field]] - rank[b[field]]; });
    let changed = false;
    for (let i = 0; i < slots.length; i++) {
      if (arr[slots[i]] !== known[i]) { arr[slots[i]] = known[i]; changed = true; }
    }
    return changed ? 'ok' : 'noop';
  }
  function orderStatementsFor(doc, ops) {
    const want = Object.create(null);
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.o === 'li' || op.o === 'lr' || op.o === 'mv') want['L'] = { p: null, f: 'id' };
      else if (op.o === 'ai') want[P.key(op.p)] = { p: op.p, f: P.keyedField(op.k) };
      else if (op.o === 'ar' || op.o === 'am') {
        const ap = op.p.slice(0, -1);
        want[P.key(ap)] = { p: ap, f: P.keyedField(op.p[op.p.length - 1]) };
      }
    }
    const out = [];
    Object.keys(want).forEach(function (k) {
      const w = want[k];
      const arr = (w.p == null) ? (doc && doc.layers) : valueAt(doc, w.p);
      if (!Array.isArray(arr)) return;
      out.push({ p: w.p, f: w.f, k: arr.map(function (e) { return e && e[w.f]; }) });
    });
    return out;
  }
  function diffDoc(base, live, opts) {
    const o = opts || {};
    const hot = o.hot || null;
    const out = { ops: [], recs: [], orders: [] };
    const bl = (base && base.layers) || [], ll = (live && live.layers) || [];

    const before = out.ops.length;
    const bIdx = Object.create(null);
    for (let i = 0; i < bl.length; i++) if (bl[i] && bl[i].id) bIdx[bl[i].id] = i;
    const lSet = Object.create(null);
    for (let i = 0; i < ll.length; i++) if (ll[i] && ll[i].id) lSet[ll[i].id] = i;
    for (let i = 0; i < bl.length; i++) {
      const L = bl[i];
      if (!L || !L.id || lSet[L.id] !== undefined) continue;
      const anchors = [];
      for (let k = i - 1; k >= 0 && anchors.length < 5; k--) if (bl[k] && bl[k].id) anchors.push(bl[k].id);
      const b = clone(L);
      push(out, { o: 'lr', id: L.id }, { p: ['L', L.id], o: 'lr', b: b, bh: cyrb53(canon(b)), anchors: anchors });
    }
    const common = [], commonBaseIdx = [];
    for (let i = 0; i < ll.length; i++) {
      const L = ll[i];
      if (L && L.id && bIdx[L.id] !== undefined) { common.push(L.id); commonBaseIdx.push(bIdx[L.id]); }
    }
    const keepSet = Object.create(null);
    const lis = lisIndices(commonBaseIdx);
    for (let i = 0; i < lis.length; i++) keepSet[common[lis[i]]] = 1;

    let prev = null;
    for (let i = 0; i < ll.length; i++) {
      const L = ll[i];
      if (!L || !L.id) continue;
      if (bIdx[L.id] === undefined) {
        push(out, { o: 'li', id: L.id, a: prev, v: clone(L) }, { p: ['L', L.id], o: 'li', after: maskLayer(L), afterRaw: canon(L) });
      } else if (!keepSet[L.id]) {
        const bi = bIdx[L.id];
        let aBefore = null;
        for (let k = bi - 1; k >= 0; k--) if (bl[k] && bl[k].id) { aBefore = bl[k].id; break; }
        push(out, { o: 'mv', id: L.id, a: prev }, { p: ['L', L.id], o: 'mv', aBefore: aBefore, aAfter: prev });
      }
      prev = L.id;
    }
    if (out.ops.length > before) out.orders.push({ p: null, f: 'id', k: bl.map(idOf).filter(notNull) });
    for (let i = 0; i < ll.length; i++) {
      const L = ll[i];
      if (!L || !L.id || bIdx[L.id] === undefined) continue;
      if (hot && !hot.has(L.id)) continue;
      diffNode(['L', L.id], bl[bIdx[L.id]], L, out);
    }
    if (!hot || hot.has('P')) diffNode(['P'], (base && base.project) || {}, (live && live.project) || {}, out);

    return out;
  }

  function push(out, op, rec) { out.ops.push(op); out.recs.push(rec); }
  function idOf(l) { return l && l.id; }
  function notNull(x) { return !!x; }

  function diffNode(path, b, l, out) {
    if (path.length >= P.MAX_SEGS) {
      if (!eq(b, l)) push(out, { o: 's', p: path, v: clone(l) }, { p: path, o: 's', b: clone(b) });
      return;
    }
    if (isPlainObject(b) && isPlainObject(l)) return diffObject(path, b, l, out);
    if (Array.isArray(b) && Array.isArray(l)) {
      const key = path[path.length - 1];
      const mb = P.arrayMode(key, b), ml = P.arrayMode(key, l);
      if (mb && mb === ml) return diffKeyed(path, b, l, mb, out);
    }
    if (!eq(b, l)) push(out, { o: 's', p: path, v: clone(l) }, { p: path, o: 's', b: clone(b) });
  }
  function diffObject(path, b, l, out) {
    const bk = Object.keys(b), lk = Object.keys(l);
    for (let i = 0; i < bk.length; i++) {
      const k = bk[i];
      if (!syncableKey(k)) continue;
      const bv = b[k];
      const inB = bv !== undefined, inL = present(l, k);
      if (inB && !inL) { const p = path.concat(k); push(out, { o: 'd', p: p }, { p: p, o: 'd', b: clone(bv) }); }
      else if (!inB && inL) { const p = path.concat(k); push(out, { o: 's', p: p, v: clone(l[k]) }, { p: p, o: 's', b: undefined }); }
      else if (inB && inL) {
        const lv = l[k];
        if ((bv === null || typeof bv !== 'object') && (lv === null || typeof lv !== 'object')) {
          if (!eq(bv, lv)) { const p = path.concat(k); push(out, { o: 's', p: p, v: clone(lv) }, { p: p, o: 's', b: clone(bv) }); }
        } else diffNode(path.concat(k), bv, lv, out);
      }
    }
    for (let i = 0; i < lk.length; i++) {
      const k = lk[i];
      if (hasOwn(b, k) || !syncableKey(k)) continue;
      if (l[k] === undefined) continue;
      const p = path.concat(k);
      push(out, { o: 's', p: p, v: clone(l[k]) }, { p: p, o: 's', b: undefined });
    }
  }

  function diffKeyed(path, b, l, field, out) {
    const seg = function (v) { return P.keyedSeg(field, v); };
    const before = out.ops.length;
    const bIdx = Object.create(null);
    for (let i = 0; i < b.length; i++) bIdx[b[i][field]] = i;
    const lSet = Object.create(null);
    for (let i = 0; i < l.length; i++) lSet[l[i][field]] = i;

    for (let i = 0; i < b.length; i++) {
      const k = b[i][field];
      if (lSet[k] !== undefined) continue;
      const anchors = [];
      for (let j = i - 1; j >= 0 && anchors.length < 5; j--) anchors.push(seg(b[j][field]));
      const was = clone(b[i]);
      const p = path.concat(seg(k));
      push(out, { o: 'ar', p: p }, { p: p, o: 'ar', b: was, bh: cyrb53(canon(was)), anchors: anchors, arr: path });
    }

    const common = [], commonBaseIdx = [];
    for (let i = 0; i < l.length; i++) { const k = l[i][field]; if (bIdx[k] !== undefined) { common.push(k); commonBaseIdx.push(bIdx[k]); } }
    const keepSet = Object.create(null);
    const lis = lisIndices(commonBaseIdx);
    for (let i = 0; i < lis.length; i++) keepSet[common[lis[i]]] = 1;

    let prev = null;
    for (let i = 0; i < l.length; i++) {
      const k = l[i][field];
      if (bIdx[k] === undefined) {
        push(out, { o: 'ai', p: path, k: seg(k), a: prev, v: clone(l[i]) }, { p: path.concat(seg(k)), o: 'ai', arr: path, after: canon(l[i]) });
      } else if (!keepSet[k]) {
        const bi = bIdx[k];
        const aBefore = bi > 0 ? seg(b[bi - 1][field]) : null;
        const p = path.concat(seg(k));
        push(out, { o: 'am', p: p, a: prev }, { p: p, o: 'am', aBefore: aBefore, aAfter: prev, arr: path });
      }
      prev = seg(k);
    }
    if (out.orders && out.ops.length > before) {
      out.orders.push({ p: path.slice(), f: field, k: b.map(function (e) { return e[field]; }) });
    }

    for (let i = 0; i < l.length; i++) {
      const k = l[i][field];
      if (bIdx[k] === undefined) continue;
      diffNode(path.concat(seg(k)), b[bIdx[k]], l[i], out);
    }
  }
  function invert(op, rec, live) {
    if (!op || !rec) return null;
    switch (op.o) {
      case 's':
        return (rec.b === undefined) ? { o: 'd', p: op.p } : { o: 's', p: op.p, v: clone(rec.b) };
      case 'd':
        return { o: 's', p: op.p, v: clone(rec.b) };
      case 'li':
        return { o: 'lr', id: op.id };
      case 'lr':
        return { o: 'li', id: op.id, a: firstSurviving(rec.anchors, live, null, 'id'), v: clone(rec.b) };
      case 'mv':
        return { o: 'mv', id: op.id, a: rec.aBefore == null ? null : rec.aBefore };
      case 'ai':
        return { o: 'ar', p: op.p.concat(op.k) };
      case 'ar':
        return { o: 'ai', p: rec.arr, k: op.p[op.p.length - 1], a: firstSurviving(rec.anchors, live, rec.arr, null), v: clone(rec.b) };
      case 'am':
        return { o: 'am', p: op.p, a: rec.aBefore == null ? null : rec.aBefore };
      default: return null;
    }
  }
  function firstSurviving(anchors, live, arrPath, field) {
    if (!anchors || !anchors.length || !live) return anchors && anchors.length ? anchors[0] : null;
    const arr = arrPath ? nodeAt(live, arrPath, arrPath.length) : (live.layers || []);
    if (!Array.isArray(arr)) return null;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const f = field || (P.isKeyedSeg(a) ? P.keyedField(a) : 'id');
      const v = P.isKeyedSeg(a) ? P.keyedValue(a) : a;
      if (P.indexOfKey(arr, f, v) >= 0) return a;
    }
    return null;
  }
  function invertStep(res) {
    const inv = [];
    for (let i = res.ops.length - 1; i >= 0; i--) {
      const op = res.ops[i], rec = res.recs[i] || {};
      switch (op.o) {
        case 's': inv.push(rec.b === undefined ? { o: 'd', p: op.p } : { o: 's', p: op.p, v: clone(rec.b) }); break;
        case 'd': inv.push({ o: 's', p: op.p, v: clone(rec.b) }); break;
        case 'li': inv.push({ o: 'lr', id: op.id }); break;
        case 'lr': inv.push({ o: 'li', id: op.id, a: null, v: clone(rec.b) }); break;
        case 'ai': inv.push({ o: 'ar', p: op.p.concat(op.k) }); break;
        case 'ar': inv.push({ o: 'ai', p: rec.arr, k: op.p[op.p.length - 1], a: null, v: clone(rec.b) }); break;
        default: break;
      }
    }
    const orders = res.orders || [];
    for (let i = 0; i < orders.length; i++) {
      const ord = orders[i];
      let prev = null;
      for (let j = 0; j < ord.k.length; j++) {
        const k = ord.k[j];
        if (ord.p == null) inv.push({ o: 'mv', id: k, a: prev });
        else inv.push({ o: 'am', p: ord.p.concat(P.keyedSeg(ord.f, k)), a: prev == null ? null : P.keyedSeg(ord.f, prev) });
        prev = k;
      }
    }
    return inv;
  }
  const SM_MEMBERSHIP = ['main', 'stay', 'tail', 'tailEnd', 'twin', 'muteByMode', 'snd', 'cut', 'whole', 'wholeStart', 'wholeEnd'];
  function maskLayer(L) {
    if (!L || typeof L !== 'object') return canon(L);
    const c = clone(L);
    delete c.kb; delete c.by;
    if (c.sm && typeof c.sm === 'object') { SM_MEMBERSHIP.forEach(function (k) { delete c.sm[k]; }); if (!Object.keys(c.sm).length) delete c.sm; }
    return canon(c);
  }

  C.diff = {
    maskLayer: maskLayer,
    diffDoc: diffDoc, diffNode: diffNode, apply: apply, invertStep: invertStep,
    applyOrder: applyOrder, orderStatementsFor: orderStatementsFor,
    valueAt: valueAt, nodeAt: nodeAt, locate: locate,
    patchObject: patchObject, fillArray: fillArray, clearRuntimeKeys: clearRuntimeKeys,
    lisIndices: lisIndices, resolveAnchor: resolveAnchor, moveAfter: moveAfter,
    invert: invert, firstSurviving: firstSurviving
  };

})(window.FM);
