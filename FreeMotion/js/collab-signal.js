window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  const S = {};
  function randomBytes(n) {
    const b = new Uint8Array(n);
    (self.crypto || window.crypto).getRandomValues(b);
    return b;
  }
  function hex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }
  function utf8(str) { return new TextEncoder().encode(str); }
  function b64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const B32REV = (function () {
    const m = Object.create(null);
    for (let i = 0; i < B32.length; i++) m[B32[i]] = i;
    m['I'] = 1; m['L'] = 1; m['O'] = 0;
    return m;
  })();

  function b32encode(bytes) {
    let out = '', bits = 0, acc = 0;
    for (let i = 0; i < bytes.length; i++) {
      acc = (acc << 8) | bytes[i]; bits += 8;
      while (bits >= 5) { bits -= 5; out += B32[(acc >>> bits) & 31]; }
    }
    if (bits) out += B32[(acc << (5 - bits)) & 31];
    return out;
  }
  function b32decode(str) {
    const s = String(str == null ? '' : str).toUpperCase().replace(/[\s\-_.]/g, '');
    if (!s.length) return null;
    const out = [];
    let bits = 0, acc = 0;
    for (let i = 0; i < s.length; i++) {
      const v = B32REV[s[i]];
      if (v === undefined) return null;
      acc = (acc << 5) | v; bits += 5;
      if (bits >= 8) { bits -= 8; out.push((acc >>> bits) & 255); }
    }
    return new Uint8Array(out);
  }
  function toCode(bytes) {
    const raw = b32encode(bytes);
    return 'FM1-' + (raw.match(/.{1,5}/g) || []).join('-');
  }
  function fromCode(code) {
    const s = String(code == null ? '' : code).trim().toUpperCase().replace(/[\s\-_.]/g, '');
    if (s.indexOf('FM1') !== 0) return null;
    return b32decode(s.slice(3));
  }
  S.isConnCode = function (s) { return /^\s*FM1[-\s]?/i.test(String(s == null ? '' : s)); };
  S.connCodeIn = function (text) {
    const t = String(text == null ? '' : text);
    const r = /FM1[0-9A-Za-z\s\-_.]*/i.exec(t);
    if (!r) return null;
    let run = r[0].replace(/[\s\-_.]+$/, ''), best = null;
    for (let guard = 0; guard < 512 && run.length > 3; guard++) {
      if (S.decode(run)) best = run;
      else if (best) break;
      const cut = run.search(/\s\S*$/);
      if (cut < 0) break;
      run = run.slice(0, cut).replace(/[\s\-_.]+$/, '');
    }
    if (best) return best;
    const m = /FM1(?:\s*-\s*[0-9A-Za-z]{1,5})+(?![0-9A-Za-z])/i.exec(t);
    if (m) return m[0];
    const u = /FM1[\s-]*[0-9A-Za-z]+/i.exec(t);
    return u ? u[0] : null;
  };
  const SETUPS = ['actpass', 'active', 'passive'];

  function fingerprintOf(sdp) {
    const m = String(sdp || '').match(/^a=fingerprint:sha-256 ([0-9A-Fa-f:]+)/m);
    return m ? m[1].toUpperCase() : null;
  }
  S.fingerprintOf = fingerprintOf;
  function ipv6Bytes(ip) {
    let host;
    try { host = new URL('http://[' + ip + ']/').hostname; } catch (e) { return null; }
    const inner = host.replace(/^\[|\]$/g, '');
    const parts = inner.split('::');
    if (parts.length > 2) return null;
    const head = parts[0] ? parts[0].split(':') : [];
    const tail = parts.length === 2 ? (parts[1] ? parts[1].split(':') : []) : null;
    const groups = [];
    function push(list) {
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        if (/^[0-9a-fA-F]{1,4}$/.test(g)) { groups.push(parseInt(g, 16)); continue; }
        const v4 = g.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
        if (!v4) return false;
        groups.push((+v4[1] << 8) | +v4[2], (+v4[3] << 8) | +v4[4]);
      }
      return true;
    }
    if (!push(head)) return null;
    if (tail) {
      const t = [];
      const before = groups.length;
      if (!push(tail)) return null;
      for (let i = before; i < groups.length; i++) t.push(groups[i]);
      groups.length = before;
      while (groups.length + t.length < 8) groups.push(0);
      for (let i = 0; i < t.length; i++) groups.push(t[i]);
    }
    if (groups.length !== 8) return null;
    const out = new Uint8Array(16);
    for (let i = 0; i < 8; i++) { out[i * 2] = (groups[i] >>> 8) & 255; out[i * 2 + 1] = groups[i] & 255; }
    return out;
  }
  function ipv6Text(b) {
    const g = [];
    for (let i = 0; i < 8; i++) g.push(((b[i * 2] << 8) | b[i * 2 + 1]).toString(16));
    let bi = -1, bl = 0, i = 0;
    while (i < 8) {
      if (g[i] !== '0') { i++; continue; }
      let j = i;
      while (j < 8 && g[j] === '0') j++;
      if (j - i > bl) { bl = j - i; bi = i; }
      i = j;
    }
    if (bl < 2) return g.join(':');
    return g.slice(0, bi).join(':') + '::' + g.slice(bi + bl).join(':');
  }

  const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;

  function addrBytes(ip) {
    const v4 = String(ip).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (v4) {
      const o = [+v4[1], +v4[2], +v4[3], +v4[4]];
      for (let i = 0; i < 4; i++) if (o[i] > 255) return null;
      return { kind: 0, bytes: new Uint8Array(o) };
    }
    const md = String(ip).match(MDNS);
    if (md) {
      const h = (md[1] + md[2] + md[3] + md[4] + md[5]).toLowerCase();
      const out = new Uint8Array(16);
      for (let i = 0; i < 16; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
      return { kind: 2, bytes: out };
    }
    const v6 = ipv6Bytes(ip);
    return v6 ? { kind: 1, bytes: v6 } : null;
  }
  function addrText(kind, b) {
    if (kind === 0) return b[0] + '.' + b[1] + '.' + b[2] + '.' + b[3];
    if (kind === 2) {
      const h = hex(b);
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20) + '.local';
    }
    return ipv6Text(b);
  }
  S.parseDesc = function (sdp, role) {
    const text = String(sdp || '');
    const g = function (re) { const m = text.match(re); return m ? m[1] : null; };
    const ufrag = g(/^a=ice-ufrag:(\S+)/m);
    const pwd = g(/^a=ice-pwd:(\S+)/m);
    const fp = fingerprintOf(text);
    const setup = g(/^a=setup:(\S+)/m);
    if (!ufrag || !pwd || !fp || SETUPS.indexOf(setup) < 0) return null;
    const cands = [];
    const re = /^a=candidate:(\S+) (\d+) (\S+) (\d+) (\S+) (\d+) typ (\S+)/gm;
    let m;
    while ((m = re.exec(text)) && cands.length < 6) {
      if (m[2] !== '1') continue;
      if (!/^udp$/i.test(m[3])) continue;
      if (m[7] !== 'host' && m[7] !== 'srflx') continue;
      const port = +m[6];
      if (!(port > 0 && port < 65536)) continue;
      if (!addrBytes(m[5])) continue;
      cands.push({ t: m[7], ip: m[5], port: port });
    }
    return { v: 1, r: role === 'answer' ? 'a' : 'o', ufrag: ufrag, pwd: pwd, fp: fp, setup: setup, cands: cands };
  };

  S.packDesc = function (d, mk) {
    const uf = utf8(d.ufrag), pw = utf8(d.pwd);
    if (uf.length > 255 || pw.length > 255) return null;
    const fpHex = String(d.fp).replace(/:/g, '');
    if (!/^[0-9A-Fa-f]{64}$/.test(fpHex)) return null;
    const out = [];
    out.push(1);
    out.push((d.r === 'a' ? 1 : 0) | (mk ? 2 : 0) | (SETUPS.indexOf(d.setup) << 2));
    out.push(uf.length); for (let i = 0; i < uf.length; i++) out.push(uf[i]);
    out.push(pw.length); for (let i = 0; i < pw.length; i++) out.push(pw[i]);
    for (let i = 0; i < 32; i++) out.push(parseInt(fpHex.substr(i * 2, 2), 16));
    if (mk) for (let i = 0; i < 16; i++) out.push(mk[i]);
    const cs = (d.cands || []).slice(0, 6);
    out.push(cs.length);
    for (let i = 0; i < cs.length; i++) {
      const a = addrBytes(cs[i].ip);
      if (!a) return null;
      out.push((cs[i].t === 'srflx' ? 1 : 0) | (a.kind << 4));
      for (let j = 0; j < a.bytes.length; j++) out.push(a.bytes[j]);
      out.push((cs[i].port >>> 8) & 255, cs[i].port & 255);
    }
    return new Uint8Array(out);
  };
  S.unpackDesc = function (bytes) {
    const b = bytes;
    if (!b || b.length < 4) return null;
    let i = 0;
    if (b[i++] !== 1) return null;
    const flags = b[i++];
    const setup = SETUPS[(flags >> 2) & 3];
    if (!setup) return null;
    const rd = function (n) { if (i + n > b.length) return null; const s = b.subarray(i, i + n); i += n; return s; };
    const ul = rd(1); if (!ul) return null;
    const uf = rd(ul[0]); if (!uf) return null;
    const pl = rd(1); if (!pl) return null;
    const pw = rd(pl[0]); if (!pw) return null;
    const fp = rd(32); if (!fp) return null;
    let mk = null;
    if (flags & 2) { mk = rd(16); if (!mk) return null; mk = new Uint8Array(mk); }
    const cc = rd(1); if (!cc) return null;
    const n = cc[0];
    if (n > 6) return null;
    const cands = [];
    for (let k = 0; k < n; k++) {
      const h = rd(1); if (!h) return null;
      const kind = h[0] & 15, addrKind = h[0] >> 4;
      if (kind > 1 || addrKind > 2) return null;
      const a = rd(addrKind === 0 ? 4 : 16); if (!a) return null;
      const p = rd(2); if (!p) return null;
      const port = (p[0] << 8) | p[1];
      if (!port) return null;
      cands.push({ t: kind === 1 ? 'srflx' : 'host', ip: addrText(addrKind, a), port: port });
    }
    const ufrag = new TextDecoder().decode(uf), pwd = new TextDecoder().decode(pw);
    if (!/^[A-Za-z0-9+/]{3,256}$/.test(ufrag) || !/^[A-Za-z0-9+/]{20,256}$/.test(pwd)) return null;
    const fpText = (hex(fp).toUpperCase().match(/.{2}/g) || []).join(':');
    return { v: 1, r: (flags & 1) ? 'a' : 'o', ufrag: ufrag, pwd: pwd, fp: fpText, setup: setup, cands: cands, mk: mk };
  };
  S.buildSdp = function (d) {
    const L = ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0',
      'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0'];
    for (let i = 0; i < d.cands.length; i++) {
      const c = d.cands[i];
      L.push('a=candidate:' + (i + 1) + ' 1 udp ' + (2113937151 - i) + ' ' + c.ip + ' ' + c.port +
        ' typ ' + c.t + (c.t === 'srflx' ? ' raddr 0.0.0.0 rport 0' : '') + ' generation 0');
    }
    L.push('a=ice-ufrag:' + d.ufrag, 'a=ice-pwd:' + d.pwd,
      'a=fingerprint:sha-256 ' + d.fp, 'a=setup:' + d.setup,
      'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144');
    return L.join('\r\n') + '\r\n';
  };

  S.encode = function (sdp, role, mk) {
    const d = S.parseDesc(sdp, role);
    if (!d) return null;
    const bytes = S.packDesc(d, role === 'answer' ? null : mk);
    return bytes ? toCode(bytes) : null;
  };
  S.decode = function (code) {
    const bytes = fromCode(code);
    if (!bytes) return null;
    const d = S.unpackDesc(bytes);
    if (!d) return null;
    return { type: d.r === 'a' ? 'answer' : 'offer', sdp: S.buildSdp(d), mk: d.mk, fp: d.fp, cands: d.cands.length };
  };
  function subtle() {
    const c = self.crypto || window.crypto;
    return c && c.subtle ? c.subtle : null;
  }
  S.available = function () { return !!subtle(); };

  S.hkdf = function (ikm, salt, label, bytes) {
    const sub = subtle();
    if (!sub) return Promise.reject(new Error('WebCrypto is not available'));
    return sub.importKey('raw', ikm, 'HKDF', false, ['deriveBits']).then(function (k) {
      return sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: utf8(label) }, k, (bytes || 32) * 8);
    }).then(function (buf) { return new Uint8Array(buf); });
  };

  S.hmac = function (keyBytes, msg) {
    const sub = subtle();
    if (!sub) return Promise.reject(new Error('WebCrypto is not available'));
    return sub.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return sub.sign('HMAC', k, utf8(msg)); })
      .then(function (buf) { return b64url(new Uint8Array(buf)); });
  };
  S.sas = function (key, fpG, fpH) {
    return S.hkdf(key, utf8(String(fpG) + '|' + String(fpH)), 'fm-sas', 3)
      .then(function (b) { return b32encode(b).slice(0, 5); });
  };

  S.randomBytes = randomBytes;
  S.b64url = b64url;
  S.hex = hex;
  S.b32encode = b32encode;
  S.b32decode = b32decode;
  S.toCode = toCode;
  S.fromCode = fromCode;
  S.newRoom = function () {
    return { sid: b64url(randomBytes(16)), sk: b64url(randomBytes(16)), created: Date.now() };
  };
  const AUTH_TIMEOUT = 15000;
  const DENY_WHY = Object.create(null);
  ['auth', 'removed', 'full', 'ended', 'busy'].forEach(function (k) { DENY_WHY[k] = 1; });

  function macFor(which, sid, fpG, fpH, nH, nG) {
    return 'fm-auth-' + which + '|' + sid + '|' + fpG + '|' + fpH + '|' + nH + '|' + nG;
  }
  S.handshake = function (ep, opts) {
    const o = opts || {};
    const isHost = o.side === 'host';
    const fpH = String((isHost ? o.fpLocal : o.fpRemote) || '');
    const fpG = String((isHost ? o.fpRemote : o.fpLocal) || '');
    const sid = String(o.sid || '');
    const key = o.key;
    const keyFor = typeof o.keyFor === 'function' ? o.keyFor : null;
    if ((!key && !keyFor) || !fpH || !fpG) return Promise.reject({ why: 'auth' });
    return new Promise(function (resolve, reject) {
      const prev = ep.onmessage;
      let done = false, nH = null, nG = null, sentAuth3 = false;
      const hostInfo = { sid: sid, nm: '', cl: '' };
      const timer = setTimeout(function () { fail('timeout'); }, o.timeoutMs || AUTH_TIMEOUT);
      function stop() { done = true; clearTimeout(timer); ep.onmessage = prev || null; }
      function fail(why, extra) {
        if (done) return;
        stop();
        try { ep.send('ctl', { t: 'deny', why: DENY_WHY[why] ? why : 'auth' }); } catch (e) {}
        try { ep.close(); } catch (e) {}
        reject(Object.assign({ why: why || 'auth' }, extra || {}));
      }
      function failSigned(why, k) {
        if (done) return;
        stop();
        S.hmac(k, macFor('d-' + why, sid, fpG, fpH, nH, nG)).then(null, function () { return null; }).then(function (mac) {
          try { ep.send('ctl', { t: 'deny', why: DENY_WHY[why] ? why : 'auth', mac: mac || undefined }); } catch (e) {}
          try { ep.close(); } catch (e) {}
          reject({ why: why || 'auth' });
        });
      }
      function ok(v) { if (done) return; stop(); resolve(v || {}); }

      ep.onmessage = function (ch, msg) {
        if (ch !== 'ctl' || !msg || typeof msg !== 'object') return;
        if (isHost && sentAuth3) {
          if (msg.t !== 'deny' && msg.t !== 'auth2') { const q = ep._early = ep._early || []; if (q.length < 8) q.push({ ch: ch, msg: msg }); }
          return;
        }
        if (msg.t === 'deny') {
          const said = DENY_WHY[msg.why] ? msg.why : 'auth';
          if (isHost || typeof msg.mac !== 'string' || !key || !nH || !nG) return fail(said, { deny: true, proven: false });
          const mac = msg.mac;
          S.hmac(key, macFor('d-' + said, hostInfo.sid, fpG, fpH, nH, nG)).then(function (want) {
            fail(said, { deny: true, proven: want.length === mac.length && want === mac });
          }, function () { fail(said, { deny: true, proven: false }); });
          return;
        }
        if (isHost) {
          if (msg.t !== 'auth2' || typeof msg.nG !== 'string' || typeof msg.mac !== 'string') return;
          if (nG !== null) return;
          nG = msg.nG;
          const mode = typeof msg.mode === 'string' ? msg.mode.slice(0, 8) : 'conn';
          const mid = typeof msg.mid === 'string' ? msg.mid.slice(0, 32) : null;
          Promise.resolve(keyFor ? keyFor(mode, mid) : key).then(function (k) {
            if (done) return;
            if (k && k.deny) return (k.key instanceof Uint8Array && k.key.length) ? failSigned(k.deny, k.key) : fail(k.deny);
            if (!(k instanceof Uint8Array) || !k.length) return fail('auth');
            return S.hmac(k, macFor('g', sid, fpG, fpH, nH, nG)).then(function (want) {
              if (want.length !== msg.mac.length || want !== msg.mac) return fail('auth');
              return S.hmac(k, macFor('h', sid, fpG, fpH, nH, nG)).then(function (macH) {
                ep.send('ctl', { t: 'auth3', mac: macH });
                sentAuth3 = true;
                return S.sas(k, fpG, fpH).then(function (sas) { ok({ mode: mode, mid: mid, sas: sas }); });
              });
            });
          }).catch(function () { fail('crypto'); });
          return;
        }
        if (msg.t === 'auth1') {
          if (typeof msg.nH !== 'string') return fail('auth');
          nH = msg.nH;
          nG = b64url(randomBytes(16));
          if (typeof msg.sid === 'string') { hostInfo.sid = msg.sid.slice(0, 64); }
          if (typeof msg.nm === 'string') hostInfo.nm = msg.nm.slice(0, 32);
          if (typeof msg.cl === 'string') hostInfo.cl = msg.cl.slice(0, 7);
          S.hmac(key, macFor('g', hostInfo.sid, fpG, fpH, nH, nG)).then(function (macG) {
            ep.send('ctl', { t: 'auth2', nG: nG, mode: o.mode || 'conn', mid: o.mid || undefined, mac: macG });
          }).catch(function () { fail('crypto'); });
          return;
        }
        if (msg.t === 'auth3') {
          if (typeof msg.mac !== 'string' || !nH || !nG) return fail('auth');
          S.hmac(key, macFor('h', hostInfo.sid, fpG, fpH, nH, nG)).then(function (want) {
            if (want.length !== msg.mac.length || want !== msg.mac) return fail('auth');
            return S.sas(key, fpG, fpH).then(function (sas) { ok({ host: hostInfo, sas: sas }); });
          }).catch(function () { fail('crypto'); });
        }
      };

      if (isHost) {
        nH = b64url(randomBytes(16));
        ep.send('ctl', { t: 'auth1', v: 1, nH: nH, sid: sid, nm: (o.info && o.info.nm) || undefined, cl: (o.info && o.info.cl) || undefined });
      }
    });
  };
  function lim(k, d) { const v = C.LIMITS && C.LIMITS[k]; return typeof v === 'number' ? v : d; }
  function nowMs() { return Date.now(); }
  const CTRL = /[\u0000-\u001f\u007f-\u009f]/g;

  function fromB64url(s) {
    const t = String(s == null ? '' : s);
    if (!t.length || !/^[A-Za-z0-9_-]+$/.test(t) || t.length % 4 === 1) return null;
    let b = t.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    let bin;
    try { bin = atob(b); } catch (e) { return null; }
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  S.fromB64url = fromB64url;
  const ROOM_CODE_LEN = 9;
  S.newRoomCode = function () { return b32encode(randomBytes(6)).slice(0, ROOM_CODE_LEN); };
  S.normRoomCode = function (s) {
    const t = String(s == null ? '' : s).toUpperCase().replace(/[\s\-_.]/g, '');
    if (t.length !== ROOM_CODE_LEN) return null;
    let out = '';
    for (let i = 0; i < t.length; i++) {
      const v = B32REV[t[i]];
      if (v === undefined) return null;
      out += B32[v];
    }
    return out;
  };
  S.fmtRoomCode = function (c) {
    const n = S.normRoomCode(c);
    return n ? n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6) : '';
  };
  const CODE_SALT = 'freemotion-collab-code-v1';
  const codeCache = Object.create(null);
  let codeCacheN = 0;
  S.codeSecret = function (code) {
    const c = S.normRoomCode(code);
    if (!c) return Promise.reject({ why: 'bad-code' });
    if (codeCache[c]) return codeCache[c];
    const sub = subtle();
    if (!sub) return Promise.reject({ why: 'crypto' });
    if (++codeCacheN > 32) { Object.keys(codeCache).forEach(function (k) { delete codeCache[k]; }); codeCacheN = 1; }
    const p = sub.importKey('raw', utf8(c), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8(CODE_SALT), iterations: 200000 }, k, 256); })
      .then(function (buf) { return new Uint8Array(buf); });
    codeCache[c] = p;
    p.catch(function () { delete codeCache[c]; });
    return p;
  };
  S.deriveKeys = function (ikm, salt) {
    const sub = subtle();
    if (!sub) return Promise.reject({ why: 'crypto' });
    return Promise.all([S.hkdf(ikm, salt, 'fm-env', 32), S.hkdf(ikm, salt, 'fm-auth', 32),
      S.hkdf(ikm, salt, 'fm-topic', 16), S.hkdf(ikm, salt, 'fm-pjs', 12)]).then(function (r) {
      return sub.importKey('raw', r[0], { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']).then(function (env) {
        return Object.freeze({ env: env, auth: r[1], topic: hex(r[2]), pjs: 'fmh' + hex(r[3]) });
      });
    });
  };
  S.linkKeys = function (room) {
    const sid = fromB64url(room && room.sid), sk = fromB64url(room && room.sk);
    if (!sid || sid.length !== 16 || !sk || sk.length !== 16) return Promise.reject({ why: 'bad-link' });
    return S.deriveKeys(sk, sid);
  };
  S.codeKeys = function (code) {
    return S.codeSecret(code).then(function (c) { return S.deriveKeys(c, utf8(CODE_SALT)); });
  };
  const HUB_SALT = 'freemotion-collab-hub-v1';
  S.hubKeys = function (hub) {
    const h = fromB64url(hub);
    if (!h || h.length !== 16) return Promise.reject({ why: 'bad-link' });
    return S.deriveKeys(h, utf8(HUB_SALT)).then(function (k) { return Object.freeze({ topic: k.topic, pjs: k.pjs }); });
  };
  S.memberKeys = function (hk, rid, tok) {
    const sub = subtle();
    const t = fromB64url(tok);
    if (!sub || !hk || !hk.topic) return Promise.reject({ why: 'crypto' });
    if (!t || t.length !== 16 || typeof rid !== 'string' || !/^r[0-9a-f]{16}$/.test(rid)) return Promise.reject({ why: 'bad-link' });
    return S.hkdf(t, utf8('fm-member|' + rid), 'fm-menv', 32).then(function (raw) {
      return sub.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    }).then(function (env) { return Object.freeze({ env: env, auth: t, topic: hk.topic, pjs: hk.pjs }); });
  };
  S.memberRoom = function (hub, rid, tok) {
    return S.hubKeys(hub).then(function (hk) { return S.memberKeys(hk, rid, tok); })
      .then(function (keys) { return { kind: 'member', rid: rid, keys: keys }; });
  };
  S.APP_URL = 'https://builderezra.github.io/FreeMotion/';
  S.inviteJ = function (room) {
    const sid = fromB64url(room && room.sid), sk = fromB64url(room && room.sk);
    if (!sid || sid.length !== 16 || !sk || sk.length !== 16) return null;
    const b = new Uint8Array(33);
    b[0] = 1; b.set(sid, 1); b.set(sk, 17);
    return b64url(b);
  };
  S.inviteLink = function (room) { const j = S.inviteJ(room); return j ? S.APP_URL + '#j=' + j : null; };
  S.linkFromJ = function (j) { return /^[A-Za-z0-9_-]{44}$/.test(String(j == null ? '' : j)) ? S.APP_URL + '#j=' + j : null; };
  S.roomFromJ = function (j) {
    if (!/^[A-Za-z0-9_-]{44}$/.test(String(j == null ? '' : j))) return null;
    const b = fromB64url(j);
    if (!b || b.length !== 33 || b[0] !== 1) return null;
    return { sid: b64url(b.subarray(1, 17)), sk: b64url(b.subarray(17, 33)), j: j };
  };
  S.parseInvite = function (text) {
    const s = String(text == null ? '' : text).trim();
    const at = s.indexOf('#');
    if (at < 0) return null;
    const m = /(?:^|&)j=([A-Za-z0-9_-]{44})(?:&|$)/.exec(s.slice(at + 1));
    return m ? S.roomFromJ(m[1]) : null;
  };
  S.classify = function (text) {
    const s = String(text == null ? '' : text).trim();
    if (!s) return null;
    const inv = S.parseInvite(s);
    if (inv) return { kind: 'link', sid: inv.sid, sk: inv.sk, j: inv.j };
    const rc = S.normRoomCode(s);
    if (rc) return { kind: 'code', code: rc };
    const cc = S.connCodeIn(s);
    if (cc && S.isConnCode(cc)) return { kind: 'conn', code: cc };
    return null;
  };
  const TAG_RE = /^[0-9a-f]{16}$/;
  const N_RE = /^[A-Za-z0-9_-]{16}$/;
  const ENV_C_MAX = 4096;
  function cleanInner(x) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    if (x.t !== 'offer' && x.t !== 'answer' && x.t !== 'here') return null;
    if (typeof x.from !== 'string' || !TAG_RE.test(x.from)) return null;
    const to = x.to == null ? null : x.to;
    if (to !== null && (typeof to !== 'string' || !TAG_RE.test(to))) return null;
    if (typeof x.ts !== 'number' || !isFinite(x.ts)) return null;
    const out = { t: x.t, from: x.from, to: to, ts: x.ts };
    if (x.sdp != null) {
      if (typeof x.sdp !== 'string' || x.sdp.length > 1200 || !/^FM1(-[0-9A-Z]{1,5})+$/.test(x.sdp)) return null;
      out.sdp = x.sdp;
    }
    if (x.re != null) {
      if (typeof x.re !== 'string' || !N_RE.test(x.re)) return null;
      out.re = x.re;
    }
    if (typeof x.nm === 'string') out.nm = x.nm.replace(CTRL, '').trim().slice(0, 32);
    if (typeof x.cl === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.cl)) out.cl = x.cl.toLowerCase();
    if (out.t !== 'here' && !out.sdp) return null;
    if (out.t === 'answer' && (!out.to || !out.re)) return null;
    return out;
  }
  S.cleanInner = cleanInner;

  S.seal = function (keys, inner) {
    const sub = subtle();
    if (!sub || !keys || !keys.env) return Promise.reject({ why: 'crypto' });
    const iv = randomBytes(12);
    return sub.encrypt({ name: 'AES-GCM', iv: iv, additionalData: utf8(keys.topic) }, keys.env, utf8(JSON.stringify(inner)))
      .then(function (ct) { return { v: 1, n: b64url(iv), c: b64url(new Uint8Array(ct)) }; });
  };
  S.openEnvelope = function (keys, env) {
    if (!keys || !keys.env || !env || typeof env !== 'object' || env.v !== 1 || typeof env.n !== 'string' || typeof env.c !== 'string') return Promise.resolve(null);
    if (!N_RE.test(env.n) || env.c.length > ENV_C_MAX) return Promise.resolve(null);
    const iv = fromB64url(env.n), ct = fromB64url(env.c);
    if (!iv || iv.length !== 12 || !ct || ct.length < 17) return Promise.resolve(null);
    const sub = subtle();
    if (!sub) return Promise.resolve(null);
    return sub.decrypt({ name: 'AES-GCM', iv: iv, additionalData: utf8(keys.topic) }, keys.env, ct).then(function (pt) {
      let x = null;
      try { x = JSON.parse(new TextDecoder().decode(pt)); } catch (e) { return null; }
      return cleanInner(x);
    }, function () { return null; });
  };
  S.guard = function (opts) {
    const o = opts || {};
    const now = o.now || nowMs;
    const seen = new Map();
    let offers = [];
    const G = {
      rejected: { stale: 0, replay: 0, flood: 0 },
      seen: function (n) { const e = seen.get(n); return e !== undefined && e > now(); },
      check: function (env, inner, kind) {
        const t = now();
        if (Math.abs(inner.ts - t) > lim('ENV_SKEW', 120000)) { G.rejected.stale++; return 'stale'; }
        if (G.seen(env.n)) { G.rejected.replay++; return 'replay'; }
        seen.set(env.n, t + lim('NONCE_TTL', 600000));
        if (seen.size > 2048) {
          seen.forEach(function (exp, k) { if (exp <= t) seen.delete(k); });
          while (seen.size > 2048) seen.delete(seen.keys().next().value);
        }
        if (o.isHost && inner.t === 'offer') {
          const k = kind === 'member' ? 'member' : kind === 'revoked' ? 'revoked' : 'join';
          offers = offers.filter(function (x) { return t - x.t < 60000; });
          let mine = 0, door = 0;
          for (let i = 0; i < offers.length; i++) { if (offers[i].from === inner.from) mine++; if (offers[i].k === k) door++; }
          if (mine >= lim('OFFERS_PER_MIN', 10) || door >= lim('OFFERS_ALL_PER_MIN', 30)) { G.rejected.flood++; return 'flood'; }
          offers.push({ t: t, from: inner.from, k: k });
        }
        return null;
      }
    };
    return G;
  };
  const LOOP_HOST = /^(127\.0\.0\.1|localhost|\[::1\]|::1|[a-z0-9-]+\.localhost)$/i;
  function onLoopback() { try { return LOOP_HOST.test(location.hostname); } catch (e) { return false; } }
  function relayOptIn() { try { return /(^|[?&])fmrelay=1(&|$)/.test(location.search); } catch (e) { return false; } }
  S.codesOnly = function () {
    try { return !!(FM.settings && FM.settings.get && FM.settings.get('collabCodesOnly')); } catch (e) { return false; }
  };
  S.relayGate = function () {
    if (S.codesOnly()) return { ok: false, why: 'codes-only' };
    const WS = window.WebSocket;
    if (typeof WS !== 'function') return { ok: false, why: 'no-ws' };
    if (onLoopback() && !WS.FM_FAKE && !relayOptIn()) return { ok: false, why: 'loopback' };
    return { ok: true, WS: WS };
  };
  S.STUN = Object.freeze([{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]);
  S.iceServers = function () {
    if (S.codesOnly()) return [];
    try { if (navigator.onLine === false) return []; } catch (e) {}
    if (onLoopback() && !relayOptIn()) return [];
    return S.STUN.map(function (s) { return { urls: s.urls }; });
  };
  function mqttVarLen(n) {
    const out = [];
    do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; out.push(b); } while (n > 0);
    return out;
  }
  function mqttStr(s) {
    const u = utf8(s);
    const out = [(u.length >> 8) & 255, u.length & 255];
    for (let i = 0; i < u.length; i++) out.push(u[i]);
    return out;
  }
  function mqttPacket(first, body) {
    const head = [first].concat(mqttVarLen(body.length));
    const out = new Uint8Array(head.length + body.length);
    out.set(head, 0); out.set(body, head.length);
    return out;
  }
  const MQ = S.mqtt = {
    connect: function (clientId, keepalive) {
      const ka = keepalive | 0;
      return mqttPacket(0x10, [0, 4, 77, 81, 84, 84, 4, 2, (ka >> 8) & 255, ka & 255].concat(mqttStr(clientId)));
    },
    subscribe: function (pid, topics) {
      let body = [(pid >> 8) & 255, pid & 255];
      topics.forEach(function (t) { body = body.concat(mqttStr(t)); body.push(0); });
      return mqttPacket(0x82, body);
    },
    publish: function (topic, payload) {
      const t = mqttStr(topic);
      const body = new Uint8Array(t.length + payload.length);
      body.set(t, 0); body.set(payload, t.length);
      return mqttPacket(0x30, body);
    },
    pingreq: function () { return new Uint8Array([0xC0, 0]); },
    disconnect: function () { return new Uint8Array([0xE0, 0]); },
    reader: function (maxBytes) {
      let buf = new Uint8Array(0);
      const cap = maxBytes || 65536;
      return function (chunk) {
        const c = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        if (c.length > cap * 8) return null;
        const nb = new Uint8Array(buf.length + c.length);
        nb.set(buf, 0); nb.set(c, buf.length);
        const out = [];
        let at = 0;
        for (;;) {
          if (nb.length - at < 2) break;
          let len = 0, mul = 1, i = 1, complete = false;
          while (at + i < nb.length && i <= 4) {
            const b = nb[at + i++];
            len += (b & 127) * mul;
            mul *= 128;
            if (!(b & 128)) { complete = true; break; }
          }
          if (!complete) { if (i > 4) return null; break; }
          if (nb.length - at < i + len) break;
          out.push({ type: nb[at] >> 4, flags: nb[at] & 15, body: nb.slice(at + i, at + i + len) });
          at += i + len;
        }
        buf = nb.slice(at);
        if (buf.length > cap) return null;
        return out;
      };
    }
  };
  function backoffFor(fails) { return fails <= 3 ? lim('RETRY_FAST', 3000) : fails <= 10 ? lim('RETRY_MID', 10000) : lim('RETRY_SLOW', 30000); }

  function MqttDriver(o) {
    const d = { name: o.name, kind: 'mqtt', url: o.url, state: 'idle', why: null, frames: 0 };
    let ws = null, started = false, retryT = null, pingT = null, pid = 0, fails = 0, read = null, gen = 0;
    let pingOut = 0, kickT = null;
    const ka = (o.keepalive | 0) || lim('MQTT_KEEPALIVE', 30);
    const clientId = 'fm' + hex(randomBytes(8));
    function set(st, why) {
      const w = why || null;
      if (d.state === st && d.why === w) return;
      d.state = st; d.why = w;
      if (o.onState) o.onState(d);
    }
    function subs() {
      const out = [];
      o.rooms.forEach(function (r) {
        const base = 'fm1/' + r.keys.topic;
        if (o.role === 'host') out.push(base);
        else { out.push(base + '/' + o.tag); out.push(base); }
      });
      return out;
    }
    function teardown() {
      if (pingT) { clearInterval(pingT); pingT = null; }
      if (kickT) { clearTimeout(kickT); kickT = null; }
      pingOut = 0;
      const w = ws; ws = null;
      if (!w) return;
      w.onopen = null; w.onmessage = null; w.onclose = null; w.onerror = null;
      try { if (w.readyState === 1) w.send(MQ.disconnect()); } catch (e) {}
      try { w.close(); } catch (e) {}
    }
    function schedule() {
      if (!started || retryT) return;
      fails++;
      retryT = setTimeout(function () { retryT = null; open(); }, backoffFor(fails));
    }
    function lost(why) { teardown(); if (!started) return; set('down', why); schedule(); }
    function open() {
      if (!started) return;
      teardown();
      const g = S.relayGate();
      if (!g.ok) { set('down', g.why); return; }
      set('connecting');
      const my = ++gen;
      let w;
      try { w = new g.WS(o.url, ['mqtt']); } catch (e) { set('down', 'ws'); schedule(); return; }
      ws = w;
      try { w.binaryType = 'arraybuffer'; } catch (e) {}
      read = MQ.reader(64 * 1024);
      w.onopen = function () { if (my !== gen) return; try { w.send(MQ.connect(clientId, ka)); } catch (e) {} };
      w.onmessage = function (e) {
        if (my !== gen) return;
        const data = e && e.data;
        let bytes = null;
        if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
        else if (data && ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        if (!bytes) return;
        const pk = read(bytes);
        if (pk === null) { lost('malformed'); return; }
        for (let i = 0; i < pk.length && my === gen; i++) handle(pk[i]);
      };
      w.onclose = function () { if (my === gen) lost('closed'); };
      w.onerror = function () { if (my === gen) lost('closed'); };
    }
    function pingWait() { return Math.min(lim('PING_WAIT', 5000), ka * 1000); }
    function ping() {
      if (!ws || ws.readyState !== 1) return;
      if (!pingOut) pingOut = nowMs();
      try { ws.send(MQ.pingreq()); } catch (e) {}
    }
    function handle(p) {
      d.frames++;
      pingOut = 0;
      if (p.type === 2) {
        if (p.body.length < 2 || p.body[1] !== 0) { lost('refused'); return; }
        fails = 0;
        pid = (pid % 65535) + 1;
        try { ws.send(MQ.subscribe(pid, subs())); } catch (e) {}
        if (pingT) clearInterval(pingT);
        const my = gen;
        pingT = setInterval(function () {
          if (my !== gen) return;
          if (pingOut) { if (nowMs() - pingOut >= pingWait()) lost('timeout'); return; }
          ping();
        }, Math.floor(ka * 1000 * 2 / 3));
        set('up');
        return;
      }
      if (p.type !== 3) return;
      const b = p.body;
      if (b.length < 2) return;
      const tl = (b[0] << 8) | b[1];
      if (2 + tl > b.length) return;
      const topic = new TextDecoder().decode(b.subarray(2, 2 + tl));
      let at = 2 + tl;
      if ((p.flags >> 1) & 3) at += 2;
      const payload = b.subarray(at);
      if (payload.length > 8192) return;
      for (let i = 0; i < o.rooms.length; i++) {
        const base = 'fm1/' + o.rooms[i].keys.topic;
        if (topic !== base && topic !== base + '/' + o.tag) continue;
        let env = null;
        try { env = JSON.parse(new TextDecoder().decode(payload)); } catch (e) { return; }
        o.onEnv(env, { room: o.rooms[i], via: d.name });
        return;
      }
    }
    d.start = function () { if (started) return; started = true; fails = 0; open(); };
    d.stop = function () { started = false; gen++; if (retryT) { clearTimeout(retryT); retryT = null; } teardown(); set('idle'); };
    d.kick = function () {
      if (!started || d.state === 'connecting') return;
      if (d.state === 'up') {
        if (kickT) return;
        ping();
        const my = gen;
        kickT = setTimeout(function () { kickT = null; if (my === gen && pingOut) lost('timeout'); }, pingWait());
        return;
      }
      if (retryT) { clearTimeout(retryT); retryT = null; }
      open();
    };
    d.send = function (room, env, meta) {
      if (d.state !== 'up' || !ws) return false;
      const base = 'fm1/' + room.keys.topic;
      try { ws.send(MQ.publish(meta && meta.to ? base + '/' + meta.to : base, utf8(JSON.stringify(env)))); return true; } catch (e) { return false; }
    };
    return d;
  }
  function PeerJsDriver(o) {
    const d = { name: 'pjs', kind: 'pjs', url: o.url, state: 'idle', why: null, frames: 0 };
    let started = false;
    const socks = o.role === 'host'
      ? o.rooms.map(function (r) { return { room: r, id: r.keys.pjs }; })
      : [{ room: null, id: 'fmg' + o.tag }];
    socks.forEach(function (s) { s.ws = null; s.st = 'idle'; s.why = null; s.gen = 0; s.fails = 0; s.retryT = null; s.hbT = null; s.takenAt = 0; s.idTries = 0; });
    function agg() {
      const st = socks.some(function (x) { return x.st === 'up'; }) ? 'up'
        : socks.some(function (x) { return x.st === 'connecting'; }) ? 'connecting' : started ? 'down' : 'idle';
      let w = null;
      if (st === 'down') for (let i = 0; i < socks.length; i++) if (socks[i].why) { w = socks[i].why; break; }
      if (d.state === st && d.why === w) return;
      d.state = st; d.why = w;
      if (o.onState) o.onState(d);
    }
    function teardown(s) {
      if (s.hbT) { clearInterval(s.hbT); s.hbT = null; }
      const w = s.ws; s.ws = null;
      if (!w) return;
      w.onopen = null; w.onmessage = null; w.onclose = null; w.onerror = null;
      try { w.close(); } catch (e) {}
    }
    function schedule(s, ms) {
      if (!started || s.retryT) return;
      s.retryT = setTimeout(function () { s.retryT = null; open(s); }, ms);
    }
    function open(s) {
      if (!started) return;
      teardown(s);
      const g = S.relayGate();
      if (!g.ok) { s.st = 'down'; s.why = g.why; agg(); return; }
      s.st = 'connecting'; s.why = null; agg();
      const my = ++s.gen;
      const url = o.url + '?key=peerjs&id=' + encodeURIComponent(s.id) + '&token=' + hex(randomBytes(8)) + '&version=1.5.4';
      let w;
      try { w = new g.WS(url); } catch (e) { s.st = 'down'; s.why = 'ws'; agg(); s.fails++; schedule(s, backoffFor(s.fails)); return; }
      s.ws = w;
      w.onmessage = function (e) {
        if (my !== s.gen) return;
        if (typeof e.data !== 'string' || e.data.length > 16384) return;
        let m = null;
        try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m && typeof m === 'object') handle(s, m);
      };
      const gone = function () {
        if (my !== s.gen) return;
        teardown(s);
        if (!started) return;
        s.st = 'down'; s.why = s.why || 'closed'; agg();
        s.fails++; schedule(s, backoffFor(s.fails));
      };
      w.onclose = gone; w.onerror = gone;
    }
    function handle(s, m) {
      d.frames++;
      switch (m.type) {
        case 'OPEN':
          s.st = 'up'; s.why = null; s.fails = 0; s.takenAt = 0; s.idTries = 0;
          if (s.hbT) clearInterval(s.hbT);
          s.hbT = setInterval(function () { try { if (s.ws && s.ws.readyState === 1) s.ws.send(JSON.stringify({ type: 'HEARTBEAT' })); } catch (e) {} }, lim('PJS_HEARTBEAT', 5000));
          agg();
          return;
        case 'ID-TAKEN': {
          const t = nowMs();
          teardown(s);
          if (o.role !== 'host') { s.id = 'fmg' + hex(randomBytes(8)); s.st = 'connecting'; agg(); schedule(s, 250); return; }
          if (!s.takenAt) s.takenAt = t;
          if (t - s.takenAt < lim('PJS_ID_TAKEN_FOR', 60000)) {
            s.idTries++;
            s.st = 'connecting'; s.why = 'id-taken'; agg();
            schedule(s, Math.min(8000, 1000 * Math.pow(2, s.idTries - 1)));
          } else { s.st = 'down'; s.why = 'id-taken'; agg(); }
          return;
        }
        case 'ERROR':
          teardown(s);
          s.st = 'down'; s.why = 'error'; agg();
          s.fails++; schedule(s, backoffFor(s.fails));
          return;
        case 'OFFER':
        case 'ANSWER':
          if (m.payload && typeof m.payload === 'object' && m.payload.env && typeof m.src === 'string' && m.src.length <= 64) {
            o.onEnv(m.payload.env, { room: s.room || o.rooms[0], via: 'pjs', pjs: m.src });
          }
          return;
        case 'EXPIRE':
          if (o.onExpire) o.onExpire({ via: 'pjs', dst: typeof m.src === 'string' ? m.src.slice(0, 64) : null });
          return;
        default: return;
      }
    }
    d.start = function () { if (started) return; started = true; socks.forEach(function (s) { s.fails = 0; open(s); }); };
    d.stop = function () {
      started = false;
      socks.forEach(function (s) { s.gen++; if (s.retryT) { clearTimeout(s.retryT); s.retryT = null; } teardown(s); s.st = 'idle'; s.why = null; });
      agg();
    };
    d.kick = function () {
      if (!started) return;
      socks.forEach(function (s) { if (s.st === 'up' || s.st === 'connecting') return; if (s.retryT) { clearTimeout(s.retryT); s.retryT = null; } open(s); });
    };
    d.send = function (room, env, meta) {
      if (o.role === 'host') {
        const dst = meta && meta.pjs;
        if (!dst) return false;
        const s = socks.filter(function (x) { return x.room === room || (x.room && room && x.room.keys.pjs === room.keys.pjs); })[0];
        if (!s || s.st !== 'up' || !s.ws) return false;
        try { s.ws.send(JSON.stringify({ type: 'ANSWER', dst: dst, payload: { env: env } })); return true; } catch (e) { return false; }
      }
      const s = socks[0];
      if (!s || s.st !== 'up' || !s.ws || (meta && meta.to)) return false;
      try { s.ws.send(JSON.stringify({ type: 'OFFER', dst: room.keys.pjs, payload: { env: env } })); return true; } catch (e) { return false; }
    };
    return d;
  }

  S.RELAYS = Object.freeze({
    pjs: 'wss://0.peerjs.com/peerjs',
    mqtt: Object.freeze(['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'])
  });
  S.Rendezvous = function (opts) {
    const o = opts || {};
    const role = o.role === 'host' ? 'host' : 'guest';
    const now = o.now || nowMs;
    const tag = o.tag || hex(randomBytes(8));
    const rooms = (o.rooms || []).filter(function (r) { return r && r.keys; });
    const guard = S.guard({ isHost: role === 'host', now: now });
    const routes = new Map();
    const waiters = [], readers = [];
    let out = [];
    let started = false;
    const R = {
      tag: tag, role: role, rooms: rooms, guard: guard,
      onEnvelope: o.onEnvelope || null, onHere: o.onHere || null, onState: o.onState || null, onExpire: o.onExpire || null,
      stats: { in: 0, dup: 0, bad: 0, sent: 0, delivered: 0 }
    };
    const common = { role: role, rooms: rooms, tag: tag, onEnv: deliver, onState: changed, onExpire: expired, keepalive: o.keepalive };
    const drivers = [PeerJsDriver(Object.assign({ url: S.RELAYS.pjs }, common))]
      .concat(S.RELAYS.mqtt.map(function (u, i) { return MqttDriver(Object.assign({ name: 'mqtt' + (i + 1), url: u }, common)); }));
    R.drivers = drivers;
    function openIn(room, env) {
      if (role !== 'host' || typeof room.members !== 'function') {
        return S.openEnvelope(room.keys, env).then(function (inner) { return inner ? { inner: inner, room: room } : null; });
      }
      const list = (room.members() || []).slice(0, 64);
      let i = 0;
      function next() {
        if (i >= list.length) return Promise.resolve(null);
        const m = list[i++];
        return S.openEnvelope(m.keys, env).then(function (inner) { return inner ? { inner: inner, room: m } : next(); });
      }
      return next();
    }
    const envBucket = new Map();
    function envToken(room) {
      const t = now();
      let b = envBucket.get(room);
      if (!b) { b = { tokens: lim('ENV_BURST', 60), at: t }; envBucket.set(room, b); }
      b.tokens = Math.min(lim('ENV_BURST', 60), b.tokens + (t - b.at) / 1000 * lim('ENV_PER_SEC', 20));
      b.at = t;
      if (b.tokens < 1) return false;
      b.tokens -= 1;
      return true;
    }
    R.stats.throttled = 0;
    function deliver(env, meta) {
      R.stats.in++;
      if (!started) return;
      if (!env || typeof env !== 'object' || typeof env.n !== 'string') { R.stats.bad++; return; }
      if (guard.seen(env.n)) { R.stats.dup++; return; }
      if (!meta || !meta.room || !envToken(meta.room)) { R.stats.throttled++; return; }
      openIn(meta.room, env).then(function (got) {
        if (!started) return;
        if (!got) { R.stats.bad++; return; }
        const inner = got.inner, room = got.room;
        if (inner.from === tag) return;
        if (guard.check(env, inner, room.quiet ? 'revoked' : room.kind)) { R.stats.dup++; return; }
        if (meta.pjs) { routes.set(inner.from, meta.pjs); if (routes.size > 256) routes.delete(routes.keys().next().value); }
        R.stats.delivered++;
        if (role === 'host') { if (inner.t === 'offer' && R.onEnvelope) R.onEnvelope(inner, room, env); return; }
        if (inner.t === 'offer') return;
        if (inner.to && inner.to !== tag) return;
        if (inner.t === 'here') { if (R.onHere) R.onHere(inner, room); return; }
        for (let i = 0; i < waiters.length; i++) {
          if (waiters[i].pred(inner)) { const w = waiters.splice(i, 1)[0]; w.done(inner); return; }
        }
        if (R.onEnvelope) R.onEnvelope(inner, room, env);
      });
    }
    function anyUp() { return drivers.some(function (d) { return d.state === 'up'; }); }
    function dead() {
      return drivers.every(function (d) { return d.state === 'down' && (d.why === 'loopback' || d.why === 'codes-only' || d.why === 'no-ws'); });
    }
    function readyCheck() {
      if (!readers.length) return;
      if (anyUp()) readers.splice(0).forEach(function (r) { r.res(true); });
      else if (dead()) readers.splice(0).forEach(function (r) { r.rej({ why: 'relays', refused: drivers[0].why }); });
    }
    function changed(d) {
      if (d.state === 'up') flush();
      readyCheck();
      if (R.onState) { try { R.onState(R.state(), d); } catch (e) {} }
    }
    function expired(info) { if (R.onExpire) { try { R.onExpire(info); } catch (e) {} } }
    function push(it) {
      drivers.forEach(function (d) {
        if (it.via[d.name] || d.state !== 'up') return;
        if (d.send(it.room, it.env, { to: it.to, pjs: it.to ? (routes.get(it.to) || null) : null })) { it.via[d.name] = 1; R.stats.sent++; }
      });
    }
    function flush() {
      const t = now();
      out = out.filter(function (it) { return t - it.at < it.ttl; });
      out.forEach(push);
    }

    R.send = function (room, inner, ttl) {
      if (!started) return Promise.reject({ why: 'stopped' });
      return S.seal(room.keys, inner).then(function (env) {
        const it = { room: room, env: env, to: inner.to || null, at: now(), via: Object.create(null), ttl: ttl || lim('ANSWER_WAIT', 6000) };
        out.push(it);
        if (out.length > 64) out.shift();
        push(it);
        return env;
      });
    };
    R.here = function () {
      if (!started) return Promise.resolve(0);
      const to = [];
      rooms.forEach(function (r) {
        if (typeof r.members === 'function') (r.members() || []).forEach(function (m) { if (!m.quiet) to.push(m); });
        else to.push(r);
      });
      return Promise.all(to.map(function (r) { return R.send(r, { t: 'here', from: tag, to: null, ts: now() }); }))
        .then(function (a) { return a.length; }, function () { return 0; });
    };
    R.expect = function (pred, ms) {
      let w = null;
      const p = new Promise(function (res, rej) {
        let t = null;
        w = {
          pred: pred,
          done: function (v) { clearTimeout(t); res(v); },
          fail: function (e) { clearTimeout(t); const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); rej(e); }
        };
        t = setTimeout(function () { w.fail({ why: 'no-answer' }); }, ms || lim('ANSWER_WAIT', 6000));
        waiters.push(w);
      });
      p.cancel = function (why) { if (w) w.fail({ why: why || 'cancelled' }); };
      return p;
    };
    R.ready = function (ms) {
      if (anyUp()) return Promise.resolve(true);
      return new Promise(function (res, rej) {
        const r = { res: null, rej: null };
        const t = setTimeout(function () { const i = readers.indexOf(r); if (i >= 0) readers.splice(i, 1); rej({ why: 'relays' }); }, ms || lim('RELAY_UP', 8000));
        r.res = function (v) { clearTimeout(t); res(v); };
        r.rej = function (e) { clearTimeout(t); rej(e); };
        readers.push(r);
        readyCheck();
      });
    };
    R.state = function () {
      const ds = drivers.map(function (d) { return { name: d.name, state: d.state, why: d.why }; });
      return { started: started, up: ds.filter(function (x) { return x.state === 'up'; }).length, drivers: ds };
    };
    R.anyUp = anyUp;
    R.isStarted = function () { return started; };
    R.route = function (t) { return routes.get(t) || null; };
    R.start = function () {
      if (started) return R;
      started = true;
      drivers.forEach(function (d) { d.start(); });
      readyCheck();
      return R;
    };
    R.stop = function () {
      started = false;
      drivers.forEach(function (d) { d.stop(); });
      out = [];
      waiters.slice().forEach(function (w) { w.fail({ why: 'stopped' }); });
      readers.splice(0).forEach(function (r) { r.rej({ why: 'stopped' }); });
      return R;
    };
    R.kick = function () { drivers.forEach(function (d) { d.kick(); }); };
    R._deliver = deliver;
    return R;
  };
  S.openedWithin = function (link, ms) {
    const wait = ms || lim('ICE_CONNECT', 20000);
    return new Promise(function (res, rej) {
      let done = false;
      const t = setTimeout(function () { if (done) return; done = true; rej({ why: 'timeout' }); }, wait);
      link.opened.then(
        function (v) { if (done) return; done = true; clearTimeout(t); res(v); },
        function (e) { if (done) return; done = true; clearTimeout(t); rej(e && e.why === 'ice' ? { why: 'ice' } : (e || { why: 'closed' })); }
      );
    });
  };
  S.dial = function (o) {
    const rv = o.rv;
    let link = null, exp = null, dead = false;
    const p = new Promise(function (res, rej) {
      try { link = C.link.RtcLink({ self: 'guest', peer: 'host', iceServers: S.iceServers() }); }
      catch (e) { rej({ why: 'no-rtc' }); return; }
      function live(v) { if (dead) throw { why: 'cancelled' }; return v; }
      link.createOffer({ key: false }).then(live).then(function (code) {
        return rv.send(o.room, { t: 'offer', from: rv.tag, to: null, ts: nowMs(), sdp: code });
      }).then(live).then(function (env) {
        if (o.onStep) o.onStep('offered');
        exp = rv.expect(function (inner) { return inner.t === 'answer' && inner.to === rv.tag && inner.re === env.n; }, o.wait || lim('ANSWER_WAIT', 6000));
        return exp;
      }).then(live).then(function (ans) {
        if (o.onStep) o.onStep('connecting', ans);
        return link.acceptAnswer(ans.sdp).then(function () { return S.openedWithin(link, o.connectMs); }).then(function () { return ans; });
      }).then(live).then(function (ans) {
        if (o.onStep) o.onStep('auth', ans);
        return S.handshake(link, { side: 'guest', key: o.key, mode: o.mode, mid: o.rid || undefined, fpLocal: link.fpLocal, fpRemote: link.fpRemote })
          .then(function (auth) { const h = (auth && auth.host) || {}; return { link: link, auth: auth, host: { nm: h.nm || '', cl: h.cl || '' } }; });
      }).then(function (v) {
        if (dead) { try { link.close(); } catch (x) {} rej({ why: 'cancelled' }); return; }
        res(v);
      }, function (e) {
        try { if (link) link.close(); } catch (x) {}
        rej(e && e.why ? e : { why: 'failed', err: String(e) });
      });
    });
    p.catch(function () {});
    p.cancel = function () {
      if (dead) return;
      dead = true;
      if (exp && exp.cancel) exp.cancel('cancelled');
      try { if (link) link.close('cancelled'); } catch (e) {}
    };
    return p;
  };
  S.answer = function (o) {
    let link;
    try { link = C.link.RtcLink({ self: 'host', peer: o.offer.from, iceServers: S.iceServers() }); }
    catch (e) { return Promise.reject({ why: 'no-rtc' }); }
    return link.acceptOffer(o.offer.sdp).then(function (code) {
      return o.rv.send(o.room, { t: 'answer', from: o.rv.tag, to: o.offer.from, re: o.env.n, ts: nowMs(), sdp: code });
    }).then(function () { return S.openedWithin(link, o.connectMs); }).then(function () {
      return S.handshake(link, { side: 'host', sid: o.sid, info: o.info, fpLocal: link.fpLocal, fpRemote: link.fpRemote,
        keyFor: function (mode, mid) { return o.keyFor(mode, mid, o.room); } });
    }).then(function (auth) { return { link: link, auth: auth }; }, function (e) {
      try { link.close(); } catch (x) {}
      return Promise.reject(e && e.why ? e : { why: 'failed', err: String(e) });
    });
  };
  S.schemaGate = function (hello) {
    const h = hello || {};
    if (typeof h.proto !== 'number' || typeof h.schema !== 'number') return null;
    if (h.proto > C.PROTO || (h.proto === C.PROTO && h.schema > C.SCHEMA_REV)) return 'host-older';
    if (h.proto < C.PROTO || (h.proto === C.PROTO && h.schema < C.SCHEMA_REV)) return 'guest-older';
    return null;
  };
  S.appVersion = function () {
    try { const v = document.querySelector('.ver'); return v ? String(v.textContent || '').trim().slice(0, 16) : ''; } catch (e) { return ''; }
  };

  C.signal = S;

})(window.FM);
