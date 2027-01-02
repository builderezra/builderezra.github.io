window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const C = FM.collab = FM.collab || {};
  C.PROTO = 1;
  C.SCHEMA_REV = 61;
  C.active = false;
  C.role = 'owner';
  C.LIMITS = Object.freeze({
    PEOPLE_DEFAULT: 8, PEOPLE_MAX_PC: 12, PEOPLE_MAX_PHONE: 6,
    LAYERS: 2000,
    TX_BYTES: 4 * 1024 * 1024, TX_OPS: 5000, OP_VALUE_BYTES: 2 * 1024 * 1024,
    STRING_LEAF: 200000,
    NAME: 32, COMMENT: 2000, COMMENTS: 500,
    REPLIES: 200,
    DIAG: 500,
    TX_PER_SEC: 30, TX_BURST: 60, PRESENCE_PER_SEC: 30, OFFERS_PER_MIN: 10,
    TICK_PC: 100, TICK_PHONE: 125, BIG_ATOMIC: 8 * 1024, BIG_ATOMIC_HZ: 2, QUIET: 250,
    SWEEP_MIN: 1000, SWEEP_FACTOR: 20,
    COALESCE: 50,
    PING: 2000, OFFLINE_AFTER: 6000, PRESENCE_PURGE: 60000, LEASE_EXPIRY: 30000,
    ICE_GATHER: 3000, ICE_CONNECT: 20000,
    CODE_ANSWER_WAIT: 10 * 60000,
    LINK_GRACE: 120000,
    RING_BATCHES: 2000, RING_BYTES: 8 * 1024 * 1024,
    HASH_IDLE: 2000, HASH_MIN: 10000, HASH_ESCALATE: 3, HASH_WINDOW: 600000,
    OUTBOX_OPS: 5000, OUTBOX_BYTES: 4 * 1024 * 1024,
    HELD_MESSAGES: 1000, HELD_BYTES: 8 * 1024 * 1024,
    UNDO_STEPS: 120,
    CKPT_EVERY: 600000, CKPT_KEEP: 10,
    KNOCK_TIMEOUT: 120000, PENDING_JOIN: 24 * 3600 * 1000,
    ASK_COOLDOWN: 120000,
    JOIN_WAIT: 120000 + 20000,
    ACK_CACHE: 64,
    CATCHUP_BURST: 3, CATCHUP_EVERY: 2000,
    FIX_OPS: 200, FIX_BYTES: 512 * 1024, FIX_BURST: 1024 * 1024, FIX_PER_SEC: 256 * 1024,
    COMMENT_BYTES: 1024 * 1024,
    ENV_PER_SEC: 20, ENV_BURST: 60,
    REVOKED_TELLS: 3,
    RETRY_FAST: 3000, RETRY_FAST_FOR: 120000, RETRY_MID: 10000, RETRY_MID_UNTIL: 600000, RETRY_SLOW: 30000,
    ENV_SKEW: 120000, NONCE_TTL: 600000, OFFERS_ALL_PER_MIN: 30,
    RELAY_UP: 8000,
    ANSWER_WAIT: 6000,
    PJS_HEARTBEAT: 5000, PJS_ID_TAKEN_FOR: 60000, MQTT_KEEPALIVE: 30,
    PENDING_ADMIT: 4,
    CODE_TTL: 30 * 60000
  });
  C.OP_GRAMMAR = Object.freeze({
    s: ['p', 'v'], d: ['p'],
    li: ['id', 'a', 'v'], lr: ['id'], mv: ['id', 'a'],
    ai: ['p', 'k', 'v'], ar: ['p'], am: ['p', 'a']
  });
  C.SCHEMA_FIXTURE = function () {
    return [{
      id: 'fp_1', type: 'text', name: 'Fingerprint', start: 0, duration: 4,
      text: 'Ab', transform: { x: 1, y: 2, scale: 1, rotation: 0, opacity: 1 },
      captions: [{ start: 0, end: 1, text: 'one' }],
      masks: [{ id: 'fpm', mode: 'add', path: [[0, 0], [8, 0], [8, 8]] }, { id: 'fpmo', mode: 'add', own: 1, shape: { k: 'heart', x: 0.1, y: -0.2, z: 1.5, r: 20, a: 1.5 }, path: [[0, 0], [1, 0], [1, 1]] }],
      effects: [{ type: 'blur', enabled: true, params: { radius: 3 } }, { type: 'blur', enabled: true, sm: 1, params: { radius: 2 } }, { type: 'blur', enabled: true, sm: 'x', params: { radius: 1 } }],
      audioFx: [{ type: 'reverb', enabled: true, params: {} }],
      behaviors: [{ type: 'wiggle', prop: 'x', enabled: true, params: {} }],
      speed: { kf: [{ t: 0, v: 1, e: 'linear' }, { t: 2, v: 2, e: 'easeIn' }] },
      sm: { main: 'yes', stay: true, row: 2, future: { a: 1 } }, srcW: 1920, srcH: -4, srcRev: 0, pick: { b: 'pk1', i: 2, x: 1 }
    }, {
      id: 'fp_16', type: 'shape', name: 'S16', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], fillMode: 'media',
      fillImage: 'data:image/png;base64,AAAA),url(a)', fill: { kf: [{ t: 0, v: '#ffffff', e: 'linear' }, { t: 1, v: '#fff,url(a)', e: 'linear' }] }, shapeW: 1e12, shapeH: -5
    }, {
      id: 'fp_17', type: 'text', name: 'S17', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, text: 42, color: 'url(a)', fontSize: 1e9,
      effects: [{ type: 'notyet', enabled: true, params: { a: 1 } }, { type: 'blur', enabled: true, params: { radius: 4, notyet: 2 } }, { type: 'not yet' }]
    }, {
      id: 'fp_18', type: 'text', name: 'S18', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, text: 'd', color: 'oklch(0.7 0.1 200)',
      fontSize: { kf: [{ t: 0, v: 40, e: 'linear' }, { t: 1, v: 50, e: 'linear' }] },
      effects: [{ type: 'blur', enabled: true, params: { radius: 5 }, later: { radius: 9, notyet: 3 } }], fxLater: [{ at: 0, fx: { type: 'blur', enabled: true, params: { radius: 6 } } }, { at: 1, fx: { type: 'notyet2' } }, 7]
    }, {
      id: 'fp_19', type: 'camera', name: 'S19', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, focus: { enabled: 'false', distance: 0 }, fog: { enabled: 'yes' }
    }, {
      id: 'fp_20', type: 'shape', name: 'S20', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], behaviors: [{ type: 'wiggle', prop: 'x', params: { amp: '35.5', freq: 'fast' } }],
      trimPath: { enabled: true, start: '0.25', end: '0.5' }, stroke: { width: 4, color: '#ffffff', dash: { enabled: true, length: '20', gap: '1e9' } }, repeater: { enabled: true, copies: '4', opacity: 'half' }
    }, {
      id: 'fp_21', type: 'audio', name: 'S21', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, audioFx: [{ type: 'reverb', enabled: true, params: { mix: '0.25', decay: 'long' } }]
    }, {
      id: 'fp_22', type: 'shape', name: 'S22', start: 0, duration: 4, loopMode: 'cycle', transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
      masks: [{ id: 'fpm22', mode: 'add', path: { loopMode: 'none', kf: [{ t: 0, v: [[0, 0], [8, 0], [8, 8]], e: 'linear' }, { t: 1, v: [[1, 0], [9, 0], [9, 8]], e: 'linear' }] } }],
      effects: [{ type: 'blur', enabled: true, params: { radius: { loopMode: 'none', kf: [{ t: 0, v: 1, e: 'linear' }, { t: 1, v: 2, e: 'linear' }] } } }]
    }, {
      id: 'fp_23', type: 'video', name: 'S23', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
      speed: { kf: [] }, volume: { kf: [{ t: 'late', v: 1 }] }, trimStart: { kf: [{ t: 0, v: null }] }
    }, {
      id: 'fp_24', type: 'shape', shape: 'star', name: 'S24', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [],
      shp: { points: 99, inner: '45', cleft: 4, round: { kf: [{ t: 0, v: -3, e: 'linear' }, { t: 1, v: 40, e: 'linear' }] } }
    }, {
      id: 'fp_25', type: 'shape', shape: 'heart', name: 'S25', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], shp: { cleft: { kf: [] }, full: 'x' }
    }, {
      id: 'fp_26', type: 'video', name: 'B26', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [],
      beat: { bpm: 'fast', at: [3, 1, null, 1, '2', -4, 2.00004, 1e9], first: 99, every: 3, off: [0, 0, 7, 1.5, -1, 'x'], rev: -3, more: 'x' }
    }, {
      id: 'fp_27', type: 'text', name: 'B27', start: 0, duration: 4, text: 'b', transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], beat: { bpm: 120, at: [0, 0.5, 1], first: 0, every: 4, off: [], rev: 0 }
    }, {
      id: 'fp_2', type: 'text', name: 'Long', start: -1e9, duration: 4, trimStart: 1e12,
      text: 'a b', transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 },
      captions: [{ start: 0, end: 5000, text: 'a b', words: [0, 4000] }],
      masks: [{ id: 'fpm2', mode: 'add', path: { kf: [{ t: 5000, v: [[0, 0], [8, 0], [8, 8]], e: 'linear' }, { t: 1e12, v: [[0, 0], [8, 0], [8, 8]], e: 'linear' }] } }],
      effects: [{ type: 'blur', enabled: true, params: { radius: { kf: [{ t: -1e12, v: 1, e: 'linear' }, { t: 5000, v: 2, e: 'linear' }] } } }]
    }, {
      id: 'fp_3', type: 'shape', name: 'T3', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'dipwhite', d: 3, x: 1 }
    }, {
      id: 'fp_4', type: 'image', name: 'T4', start: 4, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'crossfade', d: 0.1 }
    }, {
      id: 'fp_5', type: 'image', name: 'T5', start: 8, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'wipe', d: 1 }
    }, {
      id: 'fp_6', type: 'video', name: 'T6', start: 12, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'dipblack', d: 3.01 }
    }, {
      id: 'fp_7', type: 'video', name: 'T7', start: 16, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'crossfade', d: 0.09 }
    }, {
      id: 'fp_8', type: 'text', name: 'T8', start: 20, duration: 4, text: 'c', transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'crossfade', d: 1 }
    }, {
      id: 'fp_9', type: 'video', name: 'T9', start: 24, duration: 4, audioOnly: true, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'crossfade', d: 1 }
    }, {
      id: 'fp_10', type: 'image', name: 'T10', start: 28, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: 'crossfade'
    }, {
      id: 'fp_tr1', type: 'image', name: 'TR1', start: 32, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'heart', d: 0.7, x: 1 }
    }, {
      id: 'fp_tr2', type: 'video', name: 'TR2', start: 36, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'wiperight', d: 3 }
    }, {
      id: 'fp_tr3', type: 'video', name: 'TR3', start: 40, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, trIn: { type: 'shakehit', d: 0.5 }
    }, {
      id: 'fp_11', type: 'adjustment', name: 'W11', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, whole: 1 }
    }, {
      id: 'fp_12', type: 'adjustment', name: 'W12', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { main: true, whole: true }
    }, {
      id: 'fp_13', type: 'adjustment', name: 'W13', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { whole: true, wholeStart: 0, wholeEnd: 4 }
    }, {
      id: 'fp_14', type: 'adjustment', name: 'W14', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, whole: true, wholeStart: 'x', wholeEnd: -1 }
    }, {
      id: 'fp_15', type: 'shape', name: 'K15', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, look: 1 }
    }, {
      id: 'fp_bg1', type: 'shape', name: 'B1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, bg: true }
    }, {
      id: 'fp_fx1', type: 'shape', name: 'F1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, sm: { stay: true, fxl: 1 },
      effects: [{ type: 'blur', enabled: true, sm: 1, smw: 'middle', params: { radius: 4 } }, { type: 'blur', enabled: true, smw: 'start', params: { radius: 4 } }, { type: 'levels', enabled: true, sm: 1, match: 7, params: {} }]
    }, {
      id: 'fp_kf1', type: 'shape', name: 'Q1', start: 0, duration: 4, transform: { x: { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 1, v: 5, e: 'bounce', ez: { fam: 'bounce', preset: 'ball', p: { n: 2, h: 0.4 } } }] }, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, kf: 1 }
    }, {
      id: 'fp_fo1', type: 'video', name: 'O1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { main: true, follow: { way: 'x', w: 0.2000001, h: 0.3, p: [0, 0.5, 0.5, 1, 1.00001, 0.6, 9, 1], c: [0.5, 0.25], at: [0.9, 'a'], z: 1 } }
    }, {
      id: 'fp_ov1', type: 'image', name: 'V1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { stay: true, over: 1 }
    }, {
      id: 'fp_ov2', type: 'image', name: 'V2', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], sm: { main: true, over: true }
    }, {
      id: 'fp_co1', type: 'null', name: 'C1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 0.5 }, effects: [], late: 'x', held: { move: [1, 'a', 2], size: [1, 1, 1], turn: 5, more: 1 }
    }, {
      id: 'fp_co2', type: 'null', name: 'C2', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], fades: 1, fadesNot: 3, late: 4, held: { move: [1, 2] }
    }, {
      id: 'fp_tx1', type: 'text', name: 'X1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], text: 'one red word', looks: { of: 'one red word', at: [null, { a: 4, b: 7, color: '#ff0000', size: 150 }, { a: 0, b: 3, color: 'url(a)' }, { a: 5, b: 2 }] }, box: { color: 'url(a)', opacity: 80 }, textAnim: { preset: 'none', out: 'pop' }
    }, {
      id: 'fp_tu1', type: 'shape', shape: 'star', name: 'U1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, effects: [], soft: 3, turns: { into: [{ shape: 'heart' }, 5, { shape: 'nobody' }], at: 9 }
    }, {
      id: 'fp_cm1', type: 'camera', name: 'K1', start: 0, duration: 4, transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, camHand: 300, camDepth: 'x', camLook: { kf: [{ t: 2, v: 'b', e: 'linear' }, { t: 1, v: 'a' }, 5] }, focus: { enabled: true, on: 'a', distance: 0 }
    }];
  };
  const SCHEMA_PROJECT_FIXTURE = function () {
    return { width: 320, height: 240, fps: 30, duration: 4, background: '#000000',
             sm: { v: 1.4, home: 'nope', adopted: 'yes', unlinked: 'yes', mrev: -1, bgBlur: 'x', later: { a: [1, 2] } } };
  };
  C.DERIVED_FIXTURE = function () {
    return {
      project: { width: 320, height: 240, fps: 30, duration: 0, background: '#000000', loopIn: 1, loopOut: 99 },
      layers: [
        { id: 'd1', type: 'shape', name: 'One', start: 0, duration: 4, loopMode: 'loop',
          transform: { x: { kf: [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 9, e: 'linear' }] }, y: 0, scale: 1, rotation: 0, opacity: 1 },
          effects: [{ uid: 'dfx00001', type: 'blur', enabled: true, params: {} }] },
        { id: 'd2', type: 'camera', name: 'Cam', start: 0, duration: 1,
          transform: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 } }
      ]
    };
  };
  C.derivedFingerprint = function () {
    const P = C.path;
    if (!P || !C.bridge || !FM.scene) return null;
    const saved = FM.scene, savedTime = FM.time;
    const fx = C.DERIVED_FIXTURE();
    try {
      FM.scene = fx;
      C.bridge.normalizeDerived();
    } catch (e) { return null; } finally { FM.scene = saved; FM.time = savedTime; }
    return P.canon({ project: C._viewOfProject(fx.project), layers: fx.layers });
  };
  C.schemaFingerprint = function () {
    const P = C.path;
    if (!P || !FM.storage || !FM.storage._sanitizeLayers || !FM.fxRegistry) return null;
    const der = C.derivedFingerprint();
    if (der === null) return null;
    const L = C.SCHEMA_FIXTURE();
    FM.storage._sanitizeLayers(L);
    const PJ = SCHEMA_PROJECT_FIXTURE();
    if (FM.storage._clampProjectDims) FM.storage._clampProjectDims(PJ);
    const defs = (FM.fxRegistry.all() || []).map(function (e) {
      return [e.type, (e.params || []).map(function (p) {
        return [p.key, p.type, p.default, p.legacy, p.min, p.max, p.keyframable !== false ? 1 : 0, (p.options || []).map(function (o) { return o[0]; })];
      })];
    }).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    (FM.fxRegistry.all() || []).forEach(function (e) { (e.params || []).forEach(function (p) { if (p.past) defs.push([e.type + ' ' + p.key, p.past]); }); });
    defs.push(['project background', ['#102030', null, 'url(a)'].map(function (v) {
      const p = { width: 320, height: 240, fps: 30, duration: 4, background: v };
      if (FM.storage._clampProjectDims) FM.storage._clampProjectDims(p);
      return p.background;
    })]);
    const notes = { width: 320, height: 240, fps: 30, duration: 4, notes: [{ id: 'a', text: 'x', remind: 'false' }, { id: 'b', text: 'y', remind: true }] };
    if (FM.storage._clampProjectDims) FM.storage._clampProjectDims(notes);
    defs.push(['project notes', notes.notes]);
    const adefs = FM.audioFxRegistry ? (FM.audioFxRegistry.all() || []).map(function (e) {
      return [e.type, (e.params || []).map(function (p) { return [p.key, p.min, p.max, p.def, p.keyframable !== false ? 1 : 0, p.legacy]; })];
    }).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }) : null;
    defs.push(['shapes', FM.shapeKinds ? Object.keys(FM.shapeKinds).sort().map(function (k) { return [k, FM.shapeKinds[k].sets.map(function (s) { return [s.key, s.min, s.max, s.def, s.step || 0]; })]; }) : null]);
    return P.cyrb53(P.canon(L) + '|' + P.canon(defs) + '|' + P.canon(adefs) + '|' + P.canon(C.OP_GRAMMAR) + '|' + der + '|r' + C.SCHEMA_REV +
                    '|p' + P.canon(PJ) + '|smv' + (FM.SM_V || 0));
  };
  C.SCHEMA_FP = 6524105489822545;
  C.session = null;

  let undoHandover = false;
  let handoverSession = null;
  let ticker = null;
  let pendingReload = false;

  function S() { return C.session; }
  function US() { return C.session || (undoHandover ? handoverSession : null); }

  C.attach = function (session, opts) {
    const o = opts || {};
    const prev = C.session;
    if (prev && prev !== session) { try { prev.stop('replaced'); } catch (e) {} }
    if (ticker) { clearInterval(ticker); ticker = null; }
    C.session = session;
    C.active = true;
    C.role = session.role || 'editor';
    undoHandover = true;
    handoverSession = session;
    if (C.bridge && session.adapter === C.bridge) C.bridge.install();
    if (C.presence) { try { C.presence.attach(session, o); } catch (e) { C.lastError = e; } }
    if (o.autoTick !== false) {
      const ms = (FM.mobile && FM.mobile.isPhone && FM.mobile.isPhone()) ? C.LIMITS.TICK_PHONE : C.LIMITS.TICK_PC;
      ticker = setInterval(function () { try { session.tick('hot'); } catch (e) { C.lastError = e; } }, ms);
    }
    if (FM.history && FM.history.syncButtons) FM.history.syncButtons();
    if (C.ui && C.ui.applyRoleClasses) { try { C.ui.applyRoleClasses(); } catch (e) {} }
    return session;
  };

  C.detach = function (opts) {
    const s = C.session;
    if (s && s._clearTxFlush) s._clearTxFlush();
    C.session = null;
    C.active = false;
    C.role = 'owner';
    if (ticker) { clearInterval(ticker); ticker = null; }
    if (C.bridge) C.bridge.uninstall();
    if (C.presence) { try { C.presence.detach(); } catch (e) {} }
    if (C.ui && C.ui.onDetach) { try { C.ui.onDetach(s); } catch (e) {} }
    if (FM.history && FM.history.syncButtons) FM.history.syncButtons();
    if (!(opts && opts.holdReload)) C.runPendingReload();
    return s;
  };
  C.runPendingReload = function () {
    if (!pendingReload || C.session) return false;
    pendingReload = false;
    try { C._reload(); } catch (e) {}
    return true;
  };
  C.beforeSnap = function () { const s = US(); if (s) s.beforeSnap(); };
  C.drew = function (was, now) { const s = US(); if (s && s.drew) s.drew(was, now); };
  C.afterCommit = function (meta) { const s = US(); if (s) s.afterCommit(meta); };
  C.beforeFlush = function () { const s = S(); if (s) s.beforeFlush(); };
  C.undoActive = function () { return undoHandover; };
  C.undo = function () { const s = US(); return s ? s.undo() : false; };
  C.redo = function () { const s = US(); return s ? s.redo() : false; };
  C.lastStep = function () { const s = US(); return s && s.lastStep ? s.lastStep : null; };
  C.canUndo = function () { const s = US(); return s ? s.canUndo() : false; };
  C.canRedo = function () { const s = US(); return s ? s.canRedo() : false; };
  C.redoDepth = function () { const s = US(); return s && s._undoDepth ? s._undoDepth().redo : 0; };
  C.onReset = function (opts) {
    const s = S();
    if (!s) { undoHandover = false; handoverSession = null; afterReset(); return; }
    if (!(opts && opts.force) && s.pid && FM.storage && FM.storage.openProjectId && FM.storage.openProjectId() === s.pid) return;
    undoHandover = false;
    handoverSession = null;
    if (C.ui && C.ui.beforePause) { try { C.ui.beforePause(s); } catch (e) {} }
    try { s.stop('paused'); } catch (e) {}
    C.detach();
    afterReset();
  };
  function afterReset() { if (C.ui && C.ui.afterReset) { try { C.ui.afterReset(); } catch (e) {} } }
  C.reachable = function (id) { const s = S(); return s ? s.reachable(id) : false; };
  C.isGuest = function () { return !!C.active && C.role !== 'owner'; };
  C.myRole = function () {
    const s = C.session;
    if (!s || !C.active || s.ended || s.active === false) return 'owner';
    return s.isOwner ? 'owner' : (s.role === 'viewer' || s.role === 'commenter' ? s.role : 'editor');
  };
  function roleReadOnly() { const r = C.myRole(); return r === 'viewer' || r === 'commenter'; }
  C.readOnly = function () {
    if (roleReadOnly()) return true;
    const s = C.session;
    return !!(s && C.active && !s.isOwner && !s.ended && s.outboxFull);
  };
  C.canComment = function () { return C.myRole() !== 'viewer'; };
  C.roomSettings = function () { const s = C.session; return (s && s.roomSettings) || {}; };
  C.canExport = function () { return !roleReadOnly() || C.roomSettings().roExport !== false; };
  C.watchOnly = function (pid) {
    const id = pid || (FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null);
    if (!id) return false;
    const s = C.session;
    if (s && !s.isOwner && s.gpid === id && !s.ended && s.active !== false && s.roomSettings) {
      return (s.role === 'viewer' || s.role === 'commenter') && s.roomSettings.roExport === false;
    }
    let card = null;
    try { card = ((FM.projects && FM.projects.list && FM.projects.list()) || []).filter(function (p) { return p && p.id === id; })[0] || null; } catch (e) { card = null; }
    const cx = card && card.collab;
    return !!cx && typeof cx === 'object' && (cx.role === 'viewer' || cx.role === 'commenter') && cx.roExport === false;
  };
  C.othersHere = function () {
    const s = C.session;
    if (!s || !C.active || s.ended || s.active === false) return false;
    return s.isOwner ? !!(s.peerIds && s.peerIds().length) : true;
  };
  C.isLinkedCopy = function (pid) {
    pid = pid || (FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : null);
    let card = null;
    try { card = pid && FM.projects && FM.projects.list ? (FM.projects.list() || []).find(p => p.id === pid) : null; } catch (e) { card = null; }
    return !!(card && card.collab && !card.collab.ended);
  };
  C.othersCanEdit = function () {
    const s = C.session;
    if (!s || !C.active || s.ended || s.active === false) return C.isLinkedCopy();
    if (!s.isOwner) return true;
    const H = s.host, m = H && H.members;
    if (m && Object.keys(m).some(mid => mid !== H.ownerMid && m[mid] && m[mid].role === 'editor')) return true;
    return !!(C.ui && C.ui.roomEditors && C.ui.roomEditors().length);
  };
  C.deferReload = function () {
    pendingReload = true;
    if (C.ui && C.ui.syncBanner) { try { C.ui.syncBanner(); } catch (e) {} }
    return true;
  };
  C._reload = function () {
    if (typeof FM._swReloadWhenIdle === 'function') FM._swReloadWhenIdle();
    else location.reload();
  };
  C._pendingReload = function () { return pendingReload; };
  C._undoHandover = function (v) { if (v !== undefined) { undoHandover = !!v; if (!undoHandover) handoverSession = null; } return undoHandover; };
  const TEST_HOST = /^(127\.0\.0\.1|localhost|[a-z0-9-]+\.localhost)$/;
  C.testMode = function () {
    try {
      return TEST_HOST.test(location.hostname) && /(^|[?&])fmtest=collab(&|$)/.test(location.search);
    } catch (e) { return false; }
  };
  if (C.testMode()) {
    try { if (/(^|[?&])fmwipe=1(&|$)/.test(location.search)) localStorage.clear(); } catch (e) {}
    try { if (!/(^|[?&])fmseed=0(&|$)/.test(location.search)) localStorage.setItem('fm.test.seedProject', '1'); } catch (e) {}
    try {
      const sc = document.createElement('script');
      sc.src = 'tests/collab-agent.js';
      sc.async = false;
      document.head.appendChild(sc);
    } catch (e) {}
  }
  C.stashJoin = function (loc, hist) {
    const L = loc || location;
    let hash = '';
    try { hash = String(L.hash || ''); } catch (e) { return false; }
    const m = /^#j=([A-Za-z0-9_-]{44})(?:&|$)/.exec(hash);
    if (!m) return false;
    try { localStorage.setItem('fm.pendingJoin', JSON.stringify({ j: m[1], at: Date.now() })); } catch (e) { return false; }
    try { (hist || history).replaceState(null, '', String(L.pathname || '') + String(L.search || '')); } catch (e) {}
    return true;
  };
  C.stashJoin();
  window.addEventListener('hashchange', function () {
    if (!C.stashJoin()) return;
    if (C.ui && C.ui.resumePendingJoin) { try { C.ui.resumePendingJoin(); } catch (e) { C.lastError = e; } }
  });

})(window.FM);
