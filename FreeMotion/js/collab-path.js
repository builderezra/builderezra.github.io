window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const KEY_RE = /^[A-Za-z$][\w$]{0,63}$/;
  const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];
  const PROTO_NAMES = ['__proto__', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
    'constructor', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString', 'toString', 'valueOf', 'prototype'];
  const NOT_PROTO = '(?!(?:' + PROTO_NAMES.join('|') + ')$)';
  const KEYVAL_RE = new RegExp('^' + NOT_PROTO + '[\\w.-]{1,64}$');
  function escSeg(s) { return String(s).replace(/~/g, '~0').replace(/\//g, '~1'); }
  function unescSeg(s) { return String(s).replace(/~1/g, '/').replace(/~0/g, '~'); }

  function isKeySeg(s) {
    return typeof s === 'string' && KEY_RE.test(s) && FORBIDDEN.indexOf(s) < 0;
  }
  function isKeyedSeg(s) {
    return typeof s === 'string' && (s.charCodeAt(0) === 35) && (s[1] === 'i' || s[1] === 'u') && s[2] === ':' &&
      KEYVAL_RE.test(s.slice(3));
  }
  function keyedField(s) { return s[1] === 'u' ? 'uid' : 'id'; }
  function keyedValue(s) { return s.slice(3); }
  function keyedSeg(field, value) { return (field === 'uid' ? '#u:' : '#i:') + value; }
  const MAX_SEGS = 32;
  function validPath(p) {
    if (!Array.isArray(p) || !p.length || p.length > MAX_SEGS) return false;
    const root = p[0];
    if (root !== 'P' && root !== 'L') return false;
    let i = 1;
    if (root === 'L') {
      if (p.length === 1) return true;
      if (typeof p[1] !== 'string' || !KEYVAL_RE.test(p[1])) return false;
      i = 2;
    }
    for (; i < p.length; i++) {
      const s = p[i];
      if (!isKeySeg(s) && !isKeyedSeg(s)) return false;
    }
    return true;
  }

  function toWire(p) {
    if (!Array.isArray(p)) return '';
    const out = new Array(p.length);
    for (let i = 0; i < p.length; i++) out[i] = escSeg(p[i]);
    return out.join('/');
  }
  function fromWire(s) {
    if (typeof s !== 'string' || !s.length || s.length > 2048) return null;
    const raw = s.split('/');
    const out = new Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = unescSeg(raw[i]);
    return validPath(out) ? out : null;
  }
  function namesKeyField(p) {
    if (!Array.isArray(p) || p.length < 3) return false;
    const last = p[p.length - 1], holder = p[p.length - 2];
    if (p.length === 3 && p[0] === 'L' && last === 'id') return true;
    return isKeyedSeg(holder) && last === keyedField(holder);
  }
  function isElementPath(p) {
    if (!Array.isArray(p) || p.length < 2) return false;
    if (p.length === 2 && p[0] === 'L') return true;
    return isKeyedSeg(p[p.length - 1]);
  }
  function pathKey(p) { return toWire(p); }
  function overlaps(a, b) {
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function canon(v, depth) {
    const d = depth || 0;
    if (d > 64) return '"[deep]"';
    if (v === null) return 'null';
    const t = typeof v;
    if (t === 'number') return isFinite(v) ? JSON.stringify(v === 0 ? 0 : v) : 'null';
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'string') return JSON.stringify(v);
    if (t !== 'object') return undefined;
    if (typeof v.toJSON === 'function') { try { return canon(v.toJSON(), d + 1); } catch (e) { return 'null'; } }
    if (Array.isArray(v)) {
      const parts = new Array(v.length);
      for (let i = 0; i < v.length; i++) { const s = canon(v[i], d + 1); parts[i] = (s === undefined) ? 'null' : s; }
      return '[' + parts.join(',') + ']';
    }
    const keys = Object.keys(v).filter(syncable).sort();
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      const s = canon(v[keys[i]], d + 1);
      if (s !== undefined) out.push(JSON.stringify(keys[i]) + ':' + s);
    }
    return '{' + out.join(',') + '}';
  }
  function syncable(k) { return isKeySeg(k); }
  function eq(a, b) {
    if (a === b) return true;
    const ta = typeof a;
    if (ta === typeof b) {
      if (ta === 'string' || ta === 'boolean') return false;
      if (ta === 'number') return !isFinite(a) && !isFinite(b);
    }
    return canon(a) === canon(b);
  }
  function cyrb53(str, seed) {
    let h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }
  function clone(v, depth) {
    const d = depth || 0;
    if (d > 64) return '[deep]';
    if (v === null || typeof v !== 'object') {
      return (typeof v === 'number' && !isFinite(v)) ? null : v;
    }
    if (Array.isArray(v)) {
      const out = new Array(v.length);
      for (let i = 0; i < v.length; i++) { const c = clone(v[i], d + 1); out[i] = (c === undefined) ? null : c; }
      return out;
    }
    const out = {};
    const keys = Object.keys(v);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!syncable(k)) continue;
      const c = clone(v[k], d + 1);
      if (c !== undefined) out[k] = c;
    }
    return out;
  }
  const KEYED = { effects: 'uid', audioFx: 'uid', behaviors: 'uid', masks: 'id', notes: 'id', comments: 'id', replies: 'id' };
  const ATOMIC = { kf: 1, subs: 1, points: 1, path: 1, captions: 1, markers: 1, bez: 1, crop: 1, stops: 1, segments: 1, cues: 1 };
  function arrayMode(key, arr) {
    if (!Array.isArray(arr)) return null;
    if (Object.prototype.hasOwnProperty.call(ATOMIC, key)) return null;
    const declared = Object.prototype.hasOwnProperty.call(KEYED, key) ? KEYED[key] : null;
    if (declared) return usableKey(arr, declared) ? declared : null;
    if (!arr.length) return null;
    return usableKey(arr, 'id') ? 'id' : null;
  }
  function usableKey(arr, field) {
    const seen = Object.create(null);
    for (let i = 0; i < arr.length; i++) {
      const el = arr[i];
      if (!el || typeof el !== 'object' || Array.isArray(el)) return false;
      const k = el[field];
      if (typeof k !== 'string' || !KEYVAL_RE.test(k)) return false;
      if (seen[k]) return false;
      seen[k] = 1;
    }
    return true;
  }

  function indexOfKey(arr, field, value) {
    for (let i = 0; i < arr.length; i++) { const el = arr[i]; if (el && el[field] === value) return i; }
    return -1;
  }
  const UID_RE = new RegExp('^' + NOT_PROTO + '[a-z0-9]{4,16}$');
  function mintUid(rand) {
    let s = '';
    const r = rand || Math.random;
    while (s.length < 8) s += Math.floor(r() * 0x100000000).toString(36);
    return s.slice(0, 8);
  }
  function stampIds(root, rand) {
    let n = 0;
    walk(root, 0);
    return n;

    function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 24) return;
      if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i], depth + 1); return; }
      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k.charCodeAt(0) === 95) continue;
        const v = node[k];
        if (!v || typeof v !== 'object') continue;
        if (Array.isArray(v) && KEYED[k] === 'uid') stampArray(v);
        walk(v, depth + 1);
      }
    }
    function stampArray(arr) {
      const seen = Object.create(null);
      for (let i = 0; i < arr.length; i++) {
        const el = arr[i];
        if (!el || typeof el !== 'object' || Array.isArray(el)) continue;
        let u = el.uid;
        if (typeof u !== 'string' || !UID_RE.test(u) || seen[u]) {
          do { u = mintUid(rand); } while (seen[u]);
          el.uid = u; n++;
        }
        seen[u] = 1;
      }
    }
  }
  function rawSize(v) { try { const s = JSON.stringify(v); return s === undefined ? 0 : s.length; } catch (e) { return Infinity; } }

  C.path = {
    KEY_RE: KEY_RE, KEYVAL_RE: KEYVAL_RE, KEYED: KEYED, ATOMIC: ATOMIC, UID_RE: UID_RE,
    MAX_SEGS: MAX_SEGS,
    esc: escSeg, unesc: unescSeg,
    isKeySeg: isKeySeg, isKeyedSeg: isKeyedSeg,
    namesKeyField: namesKeyField, isElementPath: isElementPath,
    keyedField: keyedField, keyedValue: keyedValue, keyedSeg: keyedSeg,
    valid: validPath, toWire: toWire, fromWire: fromWire, key: pathKey, overlaps: overlaps,
    canon: canon, rawSize: rawSize, eq: eq, cyrb53: cyrb53, clone: clone, syncable: syncable,
    arrayMode: arrayMode, indexOfKey: indexOfKey,
    mintUid: mintUid, stampIds: stampIds
  };

})(window.FM);
