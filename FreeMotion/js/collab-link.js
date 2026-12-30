window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};

  const CHANNELS = ['ctl', 'pres', 'bulk'];
  function jcopy(v) {
    if (v === undefined) return undefined;
    if (v instanceof ArrayBuffer) return v.slice(0);
    if (ArrayBuffer.isView(v)) return new Uint8Array(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).buffer;
    return JSON.parse(JSON.stringify(v));
  }
  function LoopLink(opts) {
    const o = opts || {};
    const wire = {
      q: [],
      mode: o.mode || 'manual',
      down: Object.create(null),
      n: 0,
      lossyPres: !!o.lossyPres,
      rand: o.rand || Math.random
    };

    function mk(self, peer) {
      const ep = {
        kind: 'loop', self: self, peer: peer, open: true,
        onmessage: null, onclose: null, onopen: null,
        sent: 0, recv: 0, dropped: 0,
        send: function (ch, msg) {
          if (!ep.open) { ep.dropped++; return false; }
          if (CHANNELS.indexOf(ch) < 0) throw new Error('unknown collab channel ' + ch);
          ep.sent++;
          wire.q.push({ n: ++wire.n, to: peer, ch: ch, data: jcopy(msg) });
          if (wire.mode === 'async') schedule();
          return true;
        },
        close: function () {
          if (!ep.open) return;
          ep.open = false;
          if (typeof ep.onclose === 'function') ep.onclose();
        }
      };
      return ep;
    }

    const A = mk(o.aTag || 'a', o.bTag || 'b');
    const B = mk(o.bTag || 'b', o.aTag || 'a');
    const byTag = Object.create(null);
    byTag[A.self] = A; byTag[B.self] = B;

    let armed = false;
    function schedule() {
      if (armed) return;
      armed = true;
      setTimeout(function () { armed = false; pump(); }, 0);
    }
    function pump(rounds) {
      let moved = 0;
      for (let r = 0; r < (rounds || 1); r++) {
        const batch = wire.q.splice(0, wire.q.length);
        if (!batch.length) break;
        for (let i = 0; i < batch.length; i++) {
          const m = batch[i];
          const ep = byTag[m.to];
          if (!ep || !ep.open || wire.down[m.to]) { moved++; continue; }
          if (m.ch === 'pres' && wire.lossyPres && wire.rand() < 0.2) { moved++; continue; }
          ep.recv++;
          moved++;
          if (typeof ep.onmessage === 'function') ep.onmessage(m.ch, m.data, ep);
        }
      }
      return moved;
    }
    function settle(limit) {
      const cap = limit || 200;
      for (let i = 0; i < cap; i++) if (!pump(1)) return i;
      throw new Error('LoopLink.settle: still producing messages after ' + cap + ' rounds: something is echoing');
    }

    return {
      a: A, b: B, wire: wire, pump: pump, settle: settle,
      pending: function () { return wire.q.length; },
      partition: function (tag) {
        wire.down[tag] = true;
        const ep = byTag[tag], other = byTag[tag === A.self ? B.self : A.self];
        if (ep) ep.close();
        if (other) other.close();
      },
      heal: function (tag) {
        delete wire.down[tag];
        [A, B].forEach(function (ep) {
          if (ep.open || wire.down[ep.self]) return;
          ep.open = true;
          if (typeof ep.onopen === 'function') ep.onopen();
        });
      }
    };
  }
  function PostLink(opts) {
    const o = opts || {};
    if (!o.self || !o.peer) throw new Error('PostLink needs {self, peer}');
    const target = o.target || (typeof window !== 'undefined' ? window.parent : null);
    const origin = o.origin || '*';
    const ep = {
      kind: 'post', self: o.self, peer: o.peer, open: true,
      onmessage: null, onclose: null, onopen: null,
      sent: 0, recv: 0, dropped: 0,
      send: function (ch, msg) {
        if (!ep.open || !target) { ep.dropped++; return false; }
        if (CHANNELS.indexOf(ch) < 0) throw new Error('unknown collab channel ' + ch);
        ep.sent++;
        try { target.postMessage({ fmLink: 1, from: ep.self, to: ep.peer, ch: ch, data: msg }, origin); }
        catch (e) { ep.dropped++; return false; }
        return true;
      },
      close: function () {
        if (!ep.open) return;
        ep.open = false;
        window.removeEventListener('message', handler);
        if (typeof ep.onclose === 'function') ep.onclose();
      }
    };
    function handler(e) {
      const d = e && e.data;
      if (!d || d.fmLink !== 1 || d.to !== ep.self || d.from !== ep.peer) return;
      if (CHANNELS.indexOf(d.ch) < 0) return;
      ep.recv++;
      if (typeof ep.onmessage === 'function') ep.onmessage(d.ch, d.data, ep);
    }
    window.addEventListener('message', handler);
    ep._handler = handler;
    return ep;
  }
  const CH_ID = { ctl: 0, pres: 1, bulk: 2 };
  const CTL_HIGH = 1024 * 1024;
  const BULK_HIGH = 4 * 1024 * 1024;
  const CHUNK_TARGET = 16 * 1024;
  const HDR = 12;
  let graceMs = null;
  function linkGrace() { return graceMs != null ? graceMs : ((C.LIMITS && C.LIMITS.LINK_GRACE) || 120000); }
  const MAX_FRAMES = 65536;
  const MAX_REASSEMBLE = { ctl: 16 * 1024 * 1024, pres: 256 * 1024, bulk: 64 * 1024 * 1024 };

  function RtcLink(opts) {
    const o = opts || {};
    if (typeof RTCPeerConnection === 'undefined') throw new Error('this browser has no RTCPeerConnection');
    const pc = new RTCPeerConnection({ iceServers: o.iceServers || [] });
    const S = C.signal;
    const ep = {
      kind: 'rtc', self: o.self || 'me', peer: o.peer || 'them', open: false,
      onmessage: null, onclose: null, onopen: null,
      quiet: null,
      sent: 0, recv: 0, dropped: 0, pc: pc, mk: null,
      fpLocal: null, fpRemote: null
    };

    const chans = Object.create(null);
    let closed = false, openedResolve = null, openedReject = null, msgId = 0, downT = null;
    let stalled = false;
    ep.shed = 0;
    ep.opened = new Promise(function (res, rej) { openedResolve = res; openedReject = rej; });
    ep.opened.catch(function () {});

    function mkChan(name) {
      const init = { negotiated: true, id: CH_ID[name], ordered: true };
      if (name === 'pres') { init.ordered = false; init.maxRetransmits = 0; }
      const dc = pc.createDataChannel(name, init);
      dc.binaryType = 'arraybuffer';
      const st = { dc: dc, q: [], high: name === 'bulk' ? BULK_HIGH : CTL_HIGH, parts: null, waiting: false, gated: false };
      dc.bufferedAmountLowThreshold = Math.floor(st.high / 2);
      dc.onbufferedamountlow = function () {
        st.waiting = false;
        if (st.gated) { st.gated = false; dc.bufferedAmountLowThreshold = Math.floor(st.high / 2); }
        pump(name);
      };
      dc.onmessage = function (e) {
        const q = ep.quiet;
        if (q) {
          const d = e.data;
          q.n = (q.n || 0) + 1;
          q.bytes = (q.bytes || 0) + (typeof d === 'string' ? d.length : (d && d.byteLength) || 0);
          ep.dropped++;
          if (q.n > q.maxN || q.bytes > q.max) { ep.quiet = null; ep.close('flood'); }
          return;
        }
        onFrame(name, e.data);
      };
      dc.onopen = function () {
        pump(name);
        if (CHANNELS.every(function (n) { return chans[n] && chans[n].dc.readyState === 'open'; }) && !ep.open) {
          ep.open = true;
          if (openedResolve) { openedResolve(ep); openedResolve = null; openedReject = null; }
          if (typeof ep.onopen === 'function') ep.onopen();
        }
      };
      if (name === 'ctl') dc.onclose = function () { ep.close('channel'); };
      chans[name] = st;
      return st;
    }

    CHANNELS.forEach(mkChan);
    ep.chunkSize = function () {
      const max = (pc.sctp && pc.sctp.maxMessageSize) || 65536;
      return Math.max(1024, Math.min(CHUNK_TARGET, max - 256));
    };

    function pump(name) {
      const st = chans[name];
      if (!st || closed) return;
      if (stalled) return;
      const dc = st.dc;
      while (st.q.length) {
        if (dc.readyState !== 'open') return;
        const head = st.q[0];
        if (name !== 'bulk' && head.i === 0 && dc.bufferedAmount > 0) {
          if (!st.gated) { st.gated = true; dc.bufferedAmountLowThreshold = 0; }
          return;
        }
        if (dc.bufferedAmount > st.high) { st.waiting = true; return; }
        let frame;
        if (head.kind === 'text') {
          frame = head.parts[head.i++];
          if (head.i >= head.parts.length) st.q.shift();
        } else {
          const size = head.size;
          const off = head.i * size;
          const end = Math.min(off + size, head.bytes.length);
          const buf = new Uint8Array(HDR + (end - off));
          const dv = new DataView(buf.buffer);
          dv.setUint32(0, head.id); dv.setUint32(4, head.i); dv.setUint32(8, head.n);
          buf.set(head.bytes.subarray(off, end), HDR);
          frame = buf.buffer;
          head.i++;
          if (head.i >= head.n) st.q.shift();
        }
        try { dc.send(frame); } catch (e) { ep.dropped++; st.q.length = 0; return; }
      }
    }

    function onFrame(name, data) {
      const st = chans[name];
      if (!st) return;
      if (typeof data === 'string') {
        if (data.charCodeAt(0) === 46) {
          deliver(name, data.slice(1));
          return;
        }
        if (data.charCodeAt(0) !== 70) return;
        const m = data.match(/^F(\d+),(\d+),(\d+),/);
        if (!m) return;
        const id = m[1], i = +m[2], n = +m[3], body = data.slice(m[0].length);
        if (!(n >= 1 && n <= MAX_FRAMES) || !(i >= 0 && i < n)) { ep.dropped++; return; }
        if (!st.parts || st.parts.id !== id) st.parts = { id: id, n: n, got: 0, size: 0, buf: new Array(n) };
        if (i >= st.parts.n || st.parts.buf[i] !== undefined) return;
        if (st.parts.size + body.length > MAX_REASSEMBLE[name]) { st.parts = null; ep.dropped++; return; }
        st.parts.buf[i] = body; st.parts.got++; st.parts.size += body.length;
        if (st.parts.got < st.parts.n) return;
        const whole = st.parts.buf.join('');
        st.parts = null;
        deliver(name, whole);
        return;
      }
      const b = new Uint8Array(data);
      if (b.length < HDR) return;
      const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const id = dv.getUint32(0), i = dv.getUint32(4), n = dv.getUint32(8);
      if (!(n >= 1 && n <= MAX_FRAMES) || !(i < n)) { ep.dropped++; return; }
      if (!st.bin || st.bin.id !== id) st.bin = { id: id, n: n, got: 0, buf: new Array(n), size: 0 };
      if (i >= st.bin.n || st.bin.buf[i] !== undefined) return;
      const part = b.slice(HDR);
      if (st.bin.size + part.length > MAX_REASSEMBLE[name]) { st.bin = null; ep.dropped++; return; }
      st.bin.buf[i] = part; st.bin.got++; st.bin.size += part.length;
      if (st.bin.got < st.bin.n) return;
      const out = new Uint8Array(st.bin.size);
      let at = 0;
      for (let k = 0; k < st.bin.n; k++) { out.set(st.bin.buf[k], at); at += st.bin.buf[k].length; }
      st.bin = null;
      ep.recv++;
      if (typeof ep.onmessage === 'function') ep.onmessage(name, out.buffer, ep);
    }

    function deliver(name, json) {
      let msg = null;
      try { msg = JSON.parse(json); } catch (e) { ep.dropped++; return; }
      ep.recv++;
      if (typeof ep.onmessage === 'function') ep.onmessage(name, msg, ep);
    }

    ep.send = function (ch, msg) {
      if (!ep.open || closed) { ep.dropped++; return false; }
      if (CHANNELS.indexOf(ch) < 0) throw new Error('unknown collab channel ' + ch);
      const st = chans[ch];
      if (!st || st.dc.readyState === 'closing' || st.dc.readyState === 'closed') { ep.dropped++; return false; }
      if (stalled && ch === 'pres') { ep.shed++; return false; }
      ep.sent++;
      if (msg instanceof ArrayBuffer || ArrayBuffer.isView(msg)) {
        const bytes = msg instanceof ArrayBuffer ? new Uint8Array(msg) : new Uint8Array(msg.buffer, msg.byteOffset, msg.byteLength);
        const size = ep.chunkSize() - HDR;
        st.q.push({ kind: 'bin', bytes: bytes, id: ++msgId, i: 0, size: size, n: Math.max(1, Math.ceil(bytes.length / size)) });
      } else {
        const json = JSON.stringify(msg);
        const size = ep.chunkSize();
        if (json.length + 1 <= size) st.q.push({ kind: 'text', parts: ['.' + json], i: 0 });
        else {
          const id = ++msgId;
          const head = 'F' + id + ',0,0,';
          const body = size - head.length - 8;
          const slices = [];
          let at = 0;
          while (at < json.length) {
            let end = Math.min(at + body, json.length);
            if (end < json.length) {
              const c = json.charCodeAt(end - 1);
              if (c >= 0xd800 && c <= 0xdbff) end--;
            }
            if (end <= at) end = Math.min(at + body, json.length);
            slices.push(json.slice(at, end));
            at = end;
          }
          const n = slices.length;
          const parts = [];
          for (let i = 0; i < n; i++) parts.push('F' + id + ',' + i + ',' + n + ',' + slices[i]);
          st.q.push({ kind: 'text', parts: parts, i: 0 });
        }
      }
      pump(ch);
      return true;
    };
    ep.channel = function (ch) { const st = chans[ch]; return st ? st.dc : null; };
    function heldBytes(st) {
      let n = 0;
      for (let k = 0; k < st.q.length; k++) {
        const it = st.q[k];
        if (it.kind === 'text') { for (let j = it.i; j < it.parts.length; j++) n += it.parts[j].length; }
        else n += Math.max(0, it.bytes.length - it.i * it.size);
      }
      return n;
    }
    ep.bufferedAmount = function (ch) { const st = chans[ch || 'bulk']; return st ? st.dc.bufferedAmount + (stalled ? heldBytes(st) : 0) : 0; };
    ep.queued = function (ch) { const st = chans[ch || 'bulk']; return st ? st.q.length : 0; };

    ep.close = function (why) {
      if (closed) return;
      closed = true;
      ep.open = false;
      clearTimeout(downT); downT = null;
      CHANNELS.forEach(function (n) { try { chans[n].dc.close(); } catch (e) {} });
      try { pc.close(); } catch (e) {}
      if (openedReject) { openedReject({ why: why || 'closed' }); openedResolve = null; openedReject = null; }
      if (typeof ep.onclose === 'function') ep.onclose(why || 'closed');
    };
    ep.down = false;
    ep.ondown = null;
    let everUp = false;
    function failedNow() { return pc.connectionState === 'failed' || pc.iceConnectionState === 'failed'; }
    function sayDown(on) {
      if (ep.down === on) return;
      ep.down = on;
      if (typeof ep.ondown === 'function') { try { ep.ondown(on); } catch (e) {} }
    }
    function stalledNow() {
      const i = pc.iceConnectionState, c = pc.connectionState;
      if (c === 'connected') return false;
      return c === 'disconnected' || c === 'failed' || i === 'disconnected' || i === 'failed';
    }
    function watchState() {
      if (closed) return;
      const ice = pc.iceConnectionState;
      if (ice === 'connected' || ice === 'completed' || pc.connectionState === 'connected') everUp = true;
      if (pc.connectionState === 'closed') { ep.close('ice'); return; }
      const was = stalled;
      stalled = everUp && stalledNow();
      if (!was && stalled && chans.pres) { ep.shed += chans.pres.q.length; chans.pres.q.length = 0; }
      if (was && !stalled) CHANNELS.forEach(function (n) { pump(n); });
      if (!failedNow()) {
        if (downT) { clearTimeout(downT); downT = null; }
        sayDown(false);
        return;
      }
      if (!everUp && ice === 'failed') { ep.close('ice'); return; }
      if (!downT) downT = setTimeout(function () { downT = null; if (!closed && failedNow()) ep.close('ice'); else watchState(); }, linkGrace());
      sayDown(true);
    }
    pc.addEventListener('iceconnectionstatechange', watchState);
    pc.addEventListener('connectionstatechange', watchState);
    function gathered() {
      if (pc.iceGatheringState === 'complete') return Promise.resolve();
      return new Promise(function (res) {
        const t = setTimeout(done, (C.LIMITS && C.LIMITS.ICE_GATHER) || 3000);
        function done() { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', onch); res(); }
        function onch() { if (pc.iceGatheringState === 'complete') done(); }
        pc.addEventListener('icegatheringstatechange', onch);
      });
    }

    function localCode(role) {
      ep.fpLocal = S.fingerprintOf(pc.localDescription.sdp);
      const d = S.parseDesc(pc.localDescription.sdp, role);
      if (d && !d.cands.length) throw { why: 'no-candidates' };
      const code = S.encode(pc.localDescription.sdp, role, role === 'offer' ? ep.mk : null);
      if (!code) throw new Error('the local description could not be reduced to a code');
      return code;
    }
    ep.createOffer = function (opts) {
      ep.mk = (opts && opts.key === false) ? null : S.randomBytes(16);
      return pc.createOffer()
        .then(function (d) { return pc.setLocalDescription(d); })
        .then(gathered)
        .then(function () { return localCode('offer'); });
    };
    ep.acceptOffer = function (code) {
      const d = S.decode(code);
      if (!d || d.type !== 'offer') return Promise.reject({ why: 'bad-code' });
      if (!d.cands) return Promise.reject({ why: 'no-candidates' });
      ep.mk = d.mk;
      ep.fpRemote = d.fp;
      return pc.setRemoteDescription({ type: 'offer', sdp: d.sdp })
        .then(function () { return pc.createAnswer(); })
        .then(function (a) { return pc.setLocalDescription(a); })
        .then(gathered)
        .then(function () { return localCode('answer'); })
        .catch(function (e) { return Promise.reject(e && e.why ? e : { why: 'bad-code', err: String(e) }); });
    };

    ep.acceptAnswer = function (code) {
      const d = S.decode(code);
      if (!d || d.type !== 'answer') return Promise.reject({ why: 'bad-code' });
      if (!d.cands) return Promise.reject({ why: 'no-candidates' });
      ep.fpRemote = d.fp;
      return pc.setRemoteDescription({ type: 'answer', sdp: d.sdp })
        .catch(function (e) { return Promise.reject({ why: 'bad-code', err: String(e) }); });
    };

    return ep;
  }

  C.link = { CHANNELS: CHANNELS, LoopLink: LoopLink, PostLink: PostLink, RtcLink: RtcLink, CH_ID: CH_ID, BULK_HIGH: BULK_HIGH, CTL_HIGH: CTL_HIGH,
    grace: linkGrace,
    _grace: function (ms) { graceMs = (ms == null ? null : ms); return linkGrace(); } };

})(window.FM);
