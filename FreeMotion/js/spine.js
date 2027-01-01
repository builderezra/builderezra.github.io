window.FM = window.FM || {};
(function (FM) {
  'use strict';
  FM.SM_V = 4;
  const S = FM.spine = FM.spine || {};
  S.SM_V = FM.SM_V;
  const words = () => FM.spineWords || {};
  S.minLen = function (fps) { return Math.max(1 / (fps || 30), 0.1); };
  S.PAST = 1e-3;
  const FLAGS = ['main', 'stay', 'tail', 'twin', 'muteByMode', 'unit', 'cut', 'snd', 'rideVol', 'whole', 'look', 'bg', 'fxl', 'kf', 'over'];
  S.isFxl = l => !!l && l.type === 'shape' && !!l.sm && l.sm.fxl === true && Array.isArray(l.effects) && l.effects.some(f => f && f.type === 'copybg' && f.sm === 1);
  S.isBgFill = f => !!f && f.type === 'fillbehind' && f.sm === 1;
  S.dropBgFill = l => { if (l && Array.isArray(l.effects) && l.effects.some(S.isBgFill)) l.effects = l.effects.filter(f => !S.isBgFill(f)); };
  function dropWhole(sm) { delete sm.whole; delete sm.wholeStart; delete sm.wholeEnd; }
  S.setFlag = function (layer, key, on) {
    if (!layer || FLAGS.indexOf(key) < 0) return false;
    if (on && key === 'tail' && (layer.audioOnly === true || (layer.sm && layer.sm.snd === true))) return false;
    if (on && key === 'main' && (layer.audioOnly === true || layer.type === 'group' || (layer.type === 'text' && Array.isArray(layer.captions)))) return false;
    if (on && key === 'unit' && layer.type !== 'group') return false;
    if (on && key === 'bg' && layer.type !== 'image') return false;
    if (on && key === 'fxl' && layer.type !== 'shape') return false;
    if (on && key === 'over' && layer.sm && layer.sm.main) return false;
    if (on && key === 'rideVol' && !(layer.sm && layer.sm.stay)) return false;
    if (on && key === 'whole' && !(layer.sm && layer.sm.stay === true)) return false;
    if (on) {
      if (!layer.sm || typeof layer.sm !== 'object') layer.sm = {};
      layer.sm[key] = true;
      if (key === 'main') { delete layer.sm.stay; delete layer.sm.tail; delete layer.sm.tailEnd; dropWhole(layer.sm); delete layer.sm.bg; delete layer.sm.over; }
      if (key === 'tail') { if (layer.sm.main) { delete layer.sm.tail; return false; } layer.sm.stay = true; }
      if (key === 'stay' && layer.sm.main) { delete layer.sm.stay; return false; }
      if (key === 'whole') { const s = +layer.start || 0; layer.sm.wholeStart = s; layer.sm.wholeEnd = s + (+layer.duration || 0); }
    } else if (layer.sm) {
      delete layer.sm[key];
      if (key === 'stay') { delete layer.sm.tail; delete layer.sm.tailEnd; delete layer.sm.rideVol; dropWhole(layer.sm); }
      if (key === 'whole') dropWhole(layer.sm);
      if (!Object.keys(layer.sm).length) delete layer.sm;
    }
    return !!(layer.sm && layer.sm[key]) === !!on;
  };
  S.STRIP_ROUTES = ['duplicate', 'paste', 'extract', 'aiClone'];
  S.onCopy = function (copies, route, o) {
    if (route === 'pack') return packCopy(copies, o);
    if (S.STRIP_ROUTES.indexOf(route) < 0) return copies;
    const list = Array.isArray(copies) ? copies : [copies], pic = c => c && (c.type === 'video' || c.type === 'image') && c.audioOnly !== true;
    const bare = route === 'paste' && !list.some(c => pic(c) && !(c.sm && c.sm.over === true)) && !S.read(FM.scene).main.some(e => !e.slot);
    list.forEach(c => {
      if (!c) return;
      delete c.pick;
      S.dropBgFill(c);
      delete c.trIn;
      if (c.sm && typeof c.sm === 'object') {
        delete c.sm.main; delete c.sm.tail; delete c.sm.tailEnd;
        dropWhole(c.sm);
        delete c.sm.look;
        delete c.sm.bg;
        if (bare) delete c.sm.over;
        if (!Object.keys(c.sm).length) delete c.sm;
      }
    });
    return copies;
  };
  function packCopy(copies, o) {
    const el = !!(o && o.element);
    (Array.isArray(copies) ? copies : [copies]).forEach(c => {
      if (!c) return;
      delete c.pick; delete c.by; delete c.trIn;
      S.dropBgFill(c);
      if (c.sm && typeof c.sm === 'object') {
        delete c.sm.main; delete c.sm.tail; delete c.sm.tailEnd; delete c.sm.muteByMode;
        dropWhole(c.sm);
        delete c.sm.look;
        delete c.sm.bg;
        delete c.sm.over;
        if (el) delete c.sm.stay;
        if (!c.sm.stay) delete c.sm.rideVol;
        if (!Object.keys(c.sm).length) delete c.sm;
      }
    });
    return copies;
  }
  S.onSplit = function (head, tail) {
    if (tail && typeof tail === 'object' && 'trIn' in tail) delete tail.trIn;
    const cut = tail ? +tail.start || 0 : 0, over = (l, when, gone) => {
      if (l && Array.isArray(l.effects) && l.effects.some(f => f && f.smw === when)) l.effects = l.effects.filter(f => {
        if (!f || f.smw !== when) return true;
        const t = []; Object.keys(f.params || {}).forEach(k => { const p = f.params[k]; if (p && Array.isArray(p.kf)) p.kf.forEach(q => t.push(q.t)); });
        if (!(t.length && gone(t))) return true;
        if (f.type === 'counter' || f.type === 'odometer') { delete f.smw; return true; }
        return false;
      });
    };
    over(tail, 'start', t => Math.max.apply(null, t) <= cut + 1e-6); over(head, 'end', t => Math.min.apply(null, t) >= cut - 1e-6);
    if (tail && tail.sm && typeof tail.sm === 'object' && ('whole' in tail.sm || 'wholeStart' in tail.sm || 'wholeEnd' in tail.sm || 'look' in tail.sm || 'bg' in tail.sm)) { dropWhole(tail.sm); delete tail.sm.look; delete tail.sm.bg; if (!Object.keys(tail.sm).length) delete tail.sm; }
    if (!head || !head.sm || typeof head.sm !== 'object') return;
    delete head.sm.tail; delete head.sm.tailEnd; dropWhole(head.sm); delete head.sm.look; delete head.sm.bg;
    if (!Object.keys(head.sm).length) delete head.sm;
  };
  FM.TR_KINDS = [
    ['shake', ['shakehit', 'shakeslam', 'shakeboom', 'shakecrash', 'shakedouble', 'shakewhip', 'shakekick', 'shakesteps', 'shakenegative', 'shakeflash', 'shakeblack', 'shakecolour', 'shakequake', 'shakerumble', 'shakebass', 'shaketwist', 'shakespin', 'shakedrift', 'shakerecoil', 'shakeorbit', 'shakeghost', 'shakeslice', 'shakechop', 'shakepin', 'shakesides', 'shakeupdown', 'shake']],
    ['basic', ['crossfade', 'dipblack', 'dipwhite', 'dissolve', 'bright', 'blur']],
    ['slide', ['slideleft', 'slideright', 'slideup', 'slidedown', 'pushleft', 'pushright', 'pushup', 'whip']],
    ['zoom', ['zoomin', 'zoomout', 'zoomblur', 'spin', 'wormhole', 'pop', 'punch', 'squeeze']],
    ['wipe', ['wiperight', 'wipeup', 'split', 'clock', 'iris', 'box', 'diamond', 'heart', 'star', 'blinds', 'softwipe', 'blocks']],
    ['three', ['cube', 'flip', 'swing', 'curl']],
    ['glitch', ['glitch', 'rgbsplit', 'pixelate', 'datamosh', 'vhs', 'static', 'stutter']],
    ['light', ['flash', 'lightleak', 'burst', 'filmburn', 'lensflare', 'bloom', 'bokeh', 'prism']]
  ];
  FM.TR_TYPES = FM.TR_KINDS.reduce((a, g) => a.concat(g[1]), []);
  FM.TR_MIN = 0.1; FM.TR_MAX = 3; FM.TR_DEFAULT = 0.5;
  FM.TR_AFTER = 1.2;
  FM.transitionAfter = function (type, d, inc, out) { return FM.TR_KINDS[0][1].indexOf(type) < 0 || !leavesRest(out, inc) ? 0 : Math.max(0, Math.min(FM.TR_AFTER, 0.75 * inc.duration - d / 2)); };
  const leavesRest = (a, b) => (a.blendMode || 'normal') === (b.blendMode || 'normal') && !(FM.BLEND_MANUAL && FM.BLEND_MANUAL[a.blendMode]);
  const TR_VISUAL = { video: 1, image: 1, shape: 1 };
  const isMainPic = l => !!(l && l.sm && l.sm.main === true && TR_VISUAL[l.type] && l.visible !== false && l.audioOnly !== true);
  const trEps = scene => 0.5 / ((scene.project && scene.project.fps) || 30);
  FM.transitionOutOf = function (scene, inc) {
    const L = scene.layers, e = trEps(scene);
    let out = null;
    for (let j = 0; j < L.length; j++) {
      const o = L[j];
      if (o === inc || !isMainPic(o)) continue;
      if (Math.abs(o.start + o.duration - inc.start) <= e) out = o;
    }
    if (!out) return null;
    for (let j = 0; j < L.length; j++) {
      const o = L[j];
      if (o === inc || o === out || !isMainPic(o)) continue;
      if (o.start < inc.start - e && o.start + o.duration > inc.start + e) return null;
    }
    return out;
  };
  FM.transitionDEff = function (tr, out, inc) { return Math.min(+tr.d || 0, 0.5 * Math.min(out.duration, inc.duration)); };

  FM.transitionAt = function (scene, t) {
    if (!scene || !scene.layers || !scene.project || !scene.project.sm || scene.project.sm.adopted !== true) return null;
    const L = scene.layers; let tail = null;
    for (let i = 0; i < L.length; i++) {
      const inc = L[i], tr = inc && inc.trIn;
      if (!tr || !isMainPic(inc) || FM.TR_TYPES.indexOf(tr.type) < 0 || !(+tr.d > 0)) continue;
      const out = FM.transitionOutOf(scene, inc); if (!out) continue;
      const d = FM.transitionDEff(tr, out, inc), cut = inc.start;
      if (!(d > 1e-9) || t < cut - d / 2 || t >= cut + d / 2 + FM.TR_AFTER) continue;
      const after = FM.transitionAfter(tr.type, d, inc, out); if (t >= cut + d / 2 + after) continue;
      const over = t >= cut + d / 2, p = over ? 1 + Math.min(1, (t - cut - d / 2) / after) : Math.max(0, Math.min(1, (t - (cut - d / 2)) / d));
      const top = L.indexOf(out) < L.indexOf(inc) ? out : inc;
      const r = { out: out, inc: inc, type: tr.type, d: d, cut: cut, p: p, after: after, over: over, top: top, aOut: 1, aInc: 1, dip: null, dipA: 0, kind: null };
      if (tr.type === 'crossfade') { if (top === inc) r.aInc = p; else r.aOut = 1 - p; }
      else if (tr.type !== 'dipblack' && tr.type !== 'dipwhite') r.kind = tr.type;
      else { r.dip = tr.type === 'dipwhite' ? '#ffffff' : '#000000'; r.dipA = 1 - Math.abs(2 * p - 1); if (p < 0.5) r.aInc = 0; else r.aOut = 0; }
      if (over) { if (!tail || r.cut > tail.cut) tail = r; continue; }
      return r;
    }
    return tail;
  };
  FM.handleLocalTime = function (layer, t) {
    const inside = FM.layerLocalTime(layer, t);
    const m = FM.media && FM.media.get ? FM.media.get(layer.id) : null, mdur = m && m.duration > 0 ? m.duration : Infinity;
    const dir = layer.reversed ? -1 : 1;
    let src;
    if (inside != null) src = inside;
    else if (t < layer.start) src = FM.layerLocalTime(layer, layer.start) - dir * (layer.start - t) * FM.speedAt(layer, layer.start);
    else { const e = layer.start + layer.duration - 1e-9; src = FM.layerLocalTime(layer, e) + dir * (t - (layer.start + layer.duration)) * FM.speedAt(layer, e); }
    return Math.max(0, Math.min(mdur, src));
  };
  FM.transitionSeeks = function (scene, t) {
    const tr = FM.transitionAt(scene, t); if (!tr) return [];
    const out = [];
    (tr.over ? [tr.inc] : [tr.out, tr.inc]).forEach(l => { if (l.type === 'video' && FM.layerLocalTime(l, t) == null) out.push({ layer: l, local: FM.handleLocalTime(l, t) }); });
    return out;
  };
  FM.transitionProxy = function (layer, tr, t) {
    const a = layer === tr.out ? tr.aOut : tr.aInc;
    const x = Object.assign({}, layer, { __trA: a });
    if (t < layer.start) { x.duration = layer.duration + (layer.start - t); x.start = t; }
    else if (t >= layer.start + layer.duration) x.duration = t - layer.start + 1e-6;
    return x;
  };
  S.trExtras = function () { return !!(FM.settings && FM.settings.get && FM.settings.get('simpleTransitionExtras') === true); };
  S.itemWord = function (layer, R) {
    const w = words().items || {};
    if (!layer) return '';
    if (R && R.index && R.index.has(layer.id)) return (w.clip || 'Clip') + ' ' + (R.clipNo && R.clipNo.has(layer.id) ? R.clipNo.get(layer.id) : R.index.get(layer.id) + 1);
    if (layer.type === 'text' && Array.isArray(layer.captions)) return w.captions || 'the captions';
    if (layer.type === 'text') { const t = String(layer.text || '').trim().replace(/\s+/g, ' '); return t ? '“' + (t.length > 16 ? t.slice(0, 16) + '…' : t) + '”' : (w.text || 'the text'); }
    const u = R && R.units && R.units[layer.id];
    const k = u ? u.kind : '';
    if (k === 'audio') return S.isSong(layer, u) ? (w.song || 'the song') : (w.sound || 'the sound');
    if (k === 'effect') return S.effectWord(layer);
    if (k === 'block') return w.block || 'the group';
    if (layer.type === 'shape') return layer.shape === 'path' && !layer.closed ? (w.sketch || 'the sketch') : (w.shape || 'the shape');
    if (layer.type === 'image') return w.image || 'the image';
    return w.videoTop || 'the video on top';
  };
  S.effectWord = function (layer) {
    const w = words().items || {}, X = FM.fxRegistry;
    const fx = (layer && Array.isArray(layer.effects)) ? layer.effects.filter(f => f && typeof f.type === 'string' && !(f.type === 'copybg' && S.isFxl(layer))) : [];
    if (fx.length > 1) return w.effects ? w.effects(fx.length) : fx.length + ' effects';
    const e = fx.length === 1 && !(FM.isFxContainer && FM.isFxContainer(fx[0])) && X && X.get ? X.get(fx[0].type) : null;
    return (e && e.label) ? String(e.label) : (w.effect || 'the effect');
  };
  S.itemLabel = function (layer, R) {
    if (layer && layer.type === 'text' && !Array.isArray(layer.captions) && !(R && R.index && R.index.has(layer.id))) {
      const t = String(layer.text || '').trim().replace(/\s+/g, ' ');
      return t || ((words().items || {}).textLabel || 'Text');
    }
    const w = words().items || {}, on = w.onBar || {}, said = S.itemWord(layer, R), k = Object.keys(on).find(x => w[x] === said);
    if (k === 'image' && FM.stickers && FM.stickers.named && FM.stickers.named(layer.name)) return layer.name;
    return k ? on[k] : said;
  };
  S.isSong = function (layer, u) {
    if (!u || u.kind !== 'audio') return false;
    if (u.long) return true;
    const sm = layer && layer.sm;
    return !!(sm && sm.snd === true && sm.stay === true && sm.twin !== true);
  };
  let sink = null;
  S._setSink = function (fn) { sink = typeof fn === 'function' ? fn : null; };
  S.sayOver = null;
  S.say = function (key, opts) {
    const L = words().lines || {};
    const text = (typeof key === 'string' && L[key]) ? L[key] : String(key || '');
    if (S.sayOver) { try { if (S.sayOver(text, opts || {})) return text; } catch (e) {} }
    if (sink) { try { sink(text, opts || {}); } catch (e) {} }
    return text;
  };
  const AUDIO_EXT = /\.(mp3|m4a|aac|wav|webm|weba|ogg|opus|flac|aif|aiff|caf)( copy( \d+)?)?$/i;
  const PIC_EXT = /\.(mp4|mov|m4v|jpg|jpeg|png|gif|heic|webp)( copy( \d+)?)?$/i;
  const KEYING = /^(chromakey|lumakey|removecolor|colorkey|cutout)$/i;
  function smFxProps(l) { const s = new Set(); if (FM.fxListAnimatedProps && Array.isArray(l.effects)) FM.fxListAnimatedProps(l.effects.filter(f => f && f.sm === 1)).forEach(p => s.add(p));
    if (l.sm && l.sm.kf === true && S.keyProps) S.keyProps(l).forEach(k => { const p = (S.canTransform(l) ? l.transform : l)[k]; if (p) s.add(p); });
    if (l.sm && l.sm.follow && l.transform) { s.add(l.transform.x); s.add(l.transform.y); }
    return s; }
  function animProps(l) { try { return FM.animatedProps ? FM.animatedProps(l) : []; } catch (e) { return []; } }
  const fullKeys = l => { const mine = smFxProps(l); return animProps(l).filter(p => !mine.has(p)); };
  function isAnim(p) { return !!(p && typeof p === 'object' && Array.isArray(p.kf) && p.kf.length); }
  function evalP(p, t) { return FM.evalProp ? FM.evalProp(p, t) : (typeof p === 'number' ? p : 0); }
  S.classify = function (scene, o) {
    const L = (scene && Array.isArray(scene.layers)) ? scene.layers : [];
    const P = (scene && scene.project) || {};
    const W = P.width || 1080, H = P.height || 1920, fps = P.fps || 30, eps = 0.5 / fps;
    const adopted = !!(P.sm && P.sm.adopted === true);
    const unlinked = !(o && o.linked) && !!(P.sm && P.sm.unlinked === true);
    const byId = new Map(), z = new Map();
    L.forEach((l, i) => { if (l && l.id != null) { byId.set(l.id, l); z.set(l.id, i); } });
    const own = (o && typeof o.media === 'function') ? o.media : null;
    const hydrating = own ? false : !!(FM.storage && FM.storage.hydrating && FM.storage.hydrating());
    const media = own ? (id => own(id) || null) : (id => (FM.media && FM.media.get) ? FM.media.get(id) : null);
    const isBlockGroup = g => !!g && g.type === 'group' && (
      !!(FM.groupNeedsUnit && FM.groupNeedsUnit(g, g.start || 0)) || !!g.maskGroup ||
      (!(g.sm && g.sm.unit) && !!g.transform && Object.keys(g.transform).some(k => isAnim(g.transform[k]))));
    const anc = new Map();
    function ancestry(l) {
      if (anc.has(l.id)) return anc.get(l.id);
      let block = null, hidden = false, pid = l.parent, hops = 0;
      while (pid && hops++ < 64) {
        const p = byId.get(pid);
        if (!p || p.type !== 'group') break;
        if (p.visible === false) hidden = true;
        if (isBlockGroup(p)) block = p.id;
        pid = p.parent;
      }
      const r = { block: block, hidden: hidden };
      anc.set(l.id, r);
      return r;
    }
    const units = [];
    const membersOf = new Map();
    L.forEach(l => {
      if (!l || l.id == null) return;
      const a = ancestry(l);
      if (a.block) { if (!membersOf.has(a.block)) membersOf.set(a.block, []); membersOf.get(a.block).push(l); return; }
      if (l.type === 'group' && !isBlockGroup(l)) return;
      units.push({ id: l.id, l: l, start: +l.start || 0, end: (+l.start || 0) + Math.max(0, +l.duration || 0), z: z.get(l.id),
                   visible: l.visible !== false && !a.hidden, members: null });
    });
    units.forEach(u => { if (membersOf.has(u.id)) u.members = membersOf.get(u.id); });
    const isMedia = l => l.type === 'video' || l.type === 'image';
    function mediaState(l) {
      if (!isMedia(l)) return 'here';
      if (media(l.id)) return 'here';
      return hydrating ? 'arriving' : 'missing';
    }
    function nativeSize(l, st) {
      const rec = media(l.id), rev = l.mediaRev || 0;
      if (rec && rec.width > 0 && rec.height > 0 && ((rec.rev != null ? rec.rev : rev) === rev)) return { w: rec.width, h: rec.height };
      if (l.srcW > 0 && l.srcH > 0 && (l.srcRev || 0) === rev) return { w: l.srcW, h: l.srcH };
      return null;
    }
    function audioOnlyOf(l, st) {
      if (l.audioOnly === true) return true;
      if (l.type !== 'video') return false;
      const rec = media(l.id);
      if (rec) return !(rec.width > 0 && rec.height > 0);
      if (l.srcW > 0 && l.srcH > 0) return false;
      if (st === 'missing') {
        const nm = String(l.name || '');
        if (AUDIO_EXT.test(nm)) return true;
        if (PIC_EXT.test(nm)) return false;
      }
      return 'unknown';
    }
    function opacityAt(l, t) {
      try { return FM.layerOpacity ? FM.layerOpacity(l, t) : evalP(l.transform.opacity, t); } catch (e) { return 1; }
    }
    function drawsPicture(l) {
      const s = +l.start || 0, d = Math.max(0, +l.duration || 0);
      const ts = [s, s + d / 2, s + Math.max(0, d - 1e-3)];
      const op = l.transform && l.transform.opacity;
      if (isAnim(op)) op.kf.forEach(k => { if (k.t >= s && k.t <= s + d) ts.push(k.t); });
      return ts.some(t => opacityAt(l, t) > 0.02);
    }
    const kinds = new Map(), states = new Map(), aoMap = new Map();
    const faded = new Set();
    const referenced = new Set();
    L.forEach(l => { if (l && l.parent && byId.has(l.parent) && byId.get(l.parent).type !== 'group') referenced.add(l.parent); });
    units.forEach(u => {
      const l = u.l, st = mediaState(l); states.set(u.id, st);
      let k;
      if (l.type === 'camera') k = 'fullOnly';
      else if (l.type === 'null' && !referenced.has(l.id)) k = 'fullOnly';
      else if (l.type === 'group' || l.type === 'null' || /^mask-/.test(l.blendMode || '')) k = 'block';
      else if (l.type === 'adjustment' || S.isFxl(l)) k = 'effect';
      else if (l.type === 'text' && Array.isArray(l.captions)) k = 'captions';
      else if (l.type === 'text') k = 'text';
      else if (l.type === 'shape') k = 'overlay';
      else {
        const ao = audioOnlyOf(l, st); aoMap.set(u.id, ao);
        if (ao === true) k = 'audio';
        else if (!drawsPicture(l)) { k = (l.type === 'video' && !l.muted) ? 'audio' : 'overlay'; faded.add(u.id); }
        else if (ao === 'unknown') k = 'undecided';
        else k = 'overlay';
      }
      kinds.set(u.id, k);
    });
    function fillsFrame(u) {
      const l = u.l, size = nativeSize(l);
      const cx0 = W / 2, cy0 = H / 2;
      if (!size) {
        const x = evalP(l.transform && l.transform.x, u.start), y = evalP(l.transform && l.transform.y, u.start);
        return Math.abs(x - cx0) <= 0.1 * W && Math.abs(y - cy0) <= 0.1 * H;
      }
      if (!FM.worldBox) return false;
      const d = u.end - u.start, samples = [u.start, u.start + d / 2, u.start + Math.max(0, d - 1e-3)];
      for (let i = 0; i < samples.length; i++) {
        let b = null;
        try { b = FM.worldBox(l, samples[i], scene, size); } catch (e) { b = null; }
        if (!b) continue;
        const bw = b.x1 - b.x0, bh = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        const a = (bw >= 0.9 * W || bh >= 0.9 * H) && Math.abs(cx - cx0) <= 0.1 * W && Math.abs(cy - cy0) <= 0.1 * H;
        const iw = Math.max(0, Math.min(W, b.x1) - Math.max(0, b.x0)), ih = Math.max(0, Math.min(H, b.y1) - Math.max(0, b.y0));
        if (a || iw * ih >= 0.9 * W * H) return true;
      }
      return false;
    }
    function seeThrough(l) {
      if (l.blendMode && l.blendMode !== 'normal') return true;
      const op = l.transform && l.transform.opacity;
      if (isAnim(op) ? op.kf.some(k => +k.v < 1) : (typeof op === 'number' && op < 1)) return true;
      if ((l.effects || []).some(f => f && f.enabled !== false && (KEYING.test(f.type || '') || f.type === 'penmask'))) return true;
      if (l.mask && l.mask.enabled !== false && l.mask.enabled) return true;
      if ((l.masks || []).some(m => m && m.enabled !== false)) return true;
      return false;
    }
    const hasOpacityKeyIn = (l, a, b) => { const op = l.transform && l.transform.opacity; return isAnim(op) && op.kf.some(k => +k.v < 1) && op.kf.some(k => k.t >= a - eps && k.t <= b + eps); };
    function isBlend(a, b) {
      const up = a.z < b.z ? a : b;
      return hasOpacityKeyIn(up.l, b.start, a.end);
    }
    const blendMax = (a, b) => 0.5 * Math.min(a.end - a.start, b.end - b.start);
    const overlap = (a, b) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
    const hasSound = l => l.type === 'video' && !l.muted && !(media(l.id) && media(l.id).hasAudio === false);
    const byUid = new Map(units.map(u => [u.id, u]));
    const anomalies = [];
    let mainUnits = [];
    const background = new Set();
    units.forEach(u => { if (u.l.type === 'image' && u.l.sm && u.l.sm.bg === true && kinds.get(u.id) === 'overlay') background.add(u.id); });
    if (adopted) {
      units.forEach(u => {
        const members = u.members || [u.l];
        const flagged = members.some(m => m.sm && m.sm.main === true);
        if (!flagged || background.has(u.id)) return;
        const k = kinds.get(u.id);
        if (k === 'audio' && !faded.has(u.id)) { anomalies.push({ kind: 'mainNoPicture', ids: [u.id] }); return; }
        if (k === 'overlay' || k === 'text' || k === 'undecided' || k === 'block' || (k === 'audio' && faded.has(u.id))) mainUnits.push(u);
      });
    } else {
      const cand = units.filter(u => kinds.get(u.id) === 'overlay' && !background.has(u.id) && !(u.l.sm && u.l.sm.over === true) && isMedia(u.l) && u.end - u.start > 0 && fillsFrame(u));
      let vis = cand.filter(u => u.visible);
      const hid = cand.filter(u => !u.visible);
      vis.forEach(s => {
        const spanned = vis.filter(o => o !== s && o.start >= s.start - eps && o.end <= s.end + eps).sort((a, b) => a.start - b.start);
        if (spanned.length < 2) return;
        if (!spanned.every(o => o.z < s.z)) return;
        for (let i = 1; i < spanned.length; i++) if (spanned[i].start - spanned[i - 1].end > eps) return;
        if (hasSound(s.l)) return;
        background.add(s.id);
      });
      vis = vis.filter(u => !background.has(u.id));
      const stackMember = new Set();
      const plain = vis.filter(u => !seeThrough(u.l) && !fullKeys(u.l).length);
      const groups = [];
      plain.slice().sort((a, b) => a.start - b.start).forEach(u => {
        const g = groups.length ? groups[groups.length - 1] : null;
        if (g && Math.abs(u.start - g[0].start) <= eps) g.push(u); else groups.push([u]);
      });
      groups.forEach(g => {
        if (g.length < 2) return;
        const picks = new Set(g.map(u => u.l.pick && u.l.pick.b).filter(Boolean));
        const onePick = picks.size === 1 && g.every(u => u.l.pick && u.l.pick.b);
        if (onePick || g.length >= 3) g.forEach(u => stackMember.add(u.id));
      });
      const drop = new Set();
      vis.forEach(lo => {
        if (stackMember.has(lo.id)) return;
        vis.forEach(up => {
          if (up === lo || stackMember.has(up.id) || up.z >= lo.z) return;
          if (!(up.start <= lo.start + eps && up.end >= lo.end - eps)) return;
          if (seeThrough(up.l)) drop.add(up.id); else drop.add(lo.id);
        });
      });
      const taken = [];
      vis.filter(u => stackMember.has(u.id)).forEach(u => taken.push(u));
      vis.filter(u => !drop.has(u.id) && !stackMember.has(u.id)).sort((a, b) => b.z - a.z).forEach(u => {
        const hits = taken.filter(t => overlap(t, u) > eps);
        if (hits.length > 1) return;
        if (hits.length === 1) {
          const t = hits[0], a = t.start <= u.start ? t : u, b = a === t ? u : t;
          const lim = isBlend(a, b) ? blendMax(a, b) : Math.min(1, 0.5 * Math.min(t.end - t.start, u.end - u.start));
          if (overlap(t, u) > lim) return;
        }
        taken.push(u);
      });
      hid.forEach(u => { if (!taken.some(t => overlap(t, u) > eps)) taken.push(u); });
      mainUnits = taken;
      const stackIds = Array.from(stackMember);
      if (stackIds.length) anomalies.push({ kind: 'importStack', ids: stackIds });
    }
    const pickI = u => (u.l.pick && Number.isInteger(u.l.pick.i)) ? u.l.pick.i : null;
    mainUnits.sort((a, b) => (a.start - b.start) || ((pickI(a) != null && pickI(b) != null) ? pickI(a) - pickI(b) : 0) || (b.z - a.z) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const mainSet = new Set(mainUnits.map(u => u.id));
    const slotCand = units.filter(u => !mainSet.has(u.id) && kinds.get(u.id) !== 'audio' && kinds.get(u.id) !== 'fullOnly' &&
                                       kinds.get(u.id) !== 'captions' && kinds.get(u.id) !== 'background' && !background.has(u.id) &&
                                       !(u.l.sm && u.l.sm.stay));
    const stretchMembers = (a, b) => slotCand.filter(u => u.start >= a - eps && u.start < b - eps);
    const coveredBy = (a, b) => units.some(u => background.has(u.id) && u.start <= a + eps && u.end >= b - eps);
    const main = [];
    let prev = null;
    mainUnits.forEach((u, i) => {
      let seam;
      if (!prev) {
        if (u.start > eps) {
          const mem = stretchMembers(0, u.start);
          if (mem.length) { main.push({ id: 'slot:' + mem[0].id, slot: true, start: 0, end: u.start, members: mem.map(m => m.id), seam: { kind: 'join', amt: 0 } }); seam = { kind: 'join', amt: 0 }; }
          else seam = { kind: 'gap', amt: u.start, covered: coveredBy(0, u.start) };
        } else if (u.start < -eps) { seam = { kind: 'join', amt: 0 }; anomalies.push({ kind: 'negativeStart', ids: [u.id], amt: -u.start }); }
        else seam = { kind: 'join', amt: 0 };
      } else {
        const diff = prev.end - u.start;
        if (diff >= -1e-9 && diff <= eps) seam = { kind: 'join', amt: 0 };
        else if (diff < -1e-9 && diff >= -eps) { seam = { kind: 'hairline', amt: -diff }; anomalies.push({ kind: 'hairline', ids: [prev.id, u.id], amt: -diff }); }
        else if (diff < -eps) {
          const mem = stretchMembers(prev.end, u.start);
          if (mem.length) { main.push({ id: 'slot:' + mem[0].id, slot: true, start: prev.end, end: u.start, members: mem.map(m => m.id), seam: { kind: 'join', amt: 0 } }); seam = { kind: 'join', amt: 0 }; }
          else { seam = { kind: 'gap', amt: -diff, covered: coveredBy(prev.end, u.start) }; if (!seam.covered) anomalies.push({ kind: 'gap', ids: [prev.id, u.id], amt: -diff }); }
        } else if (diff <= blendMax(prev, u) && isBlend(prev, u)) seam = { kind: 'blend', amt: diff };
        else { seam = { kind: 'overlap', amt: diff }; anomalies.push({ kind: 'overlap', ids: [prev.id, u.id], amt: diff }); }
      }
      main.push({ id: u.id, start: u.start, end: u.end, seam: seam });
      prev = u;
    });
    const clipsOnly = main.filter(e => !e.slot);
    const trackEnd = clipsOnly.length ? clipsOnly[clipsOnly.length - 1].end : 0;
    const index = new Map(clipsOnly.map((e, i) => [e.id, i]));
    const clipNo = new Map();
    { let n = 0, sub = 0, lin = null;
      clipsOnly.forEach(e => {
        const l = byId.get(e.id), k = (l && l.splitOf) || null;
        if (k && k === lin) sub++; else { n++; sub = 0; }
        lin = k;
        clipNo.set(e.id, n + (sub ? (sub < 26 ? String.fromCharCode(97 + sub) : '.' + (sub + 1)) : ''));
      }); }
    const starts = main.map(e => e.start);
    function mainAt(t) {
      let lo = 0, hi = main.length - 1, hit = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (starts[m] - eps <= t) { hit = m; lo = m + 1; } else hi = m - 1; }
      for (let i = hit; i >= 0 && i >= hit - 2; i--) { const e = main[i]; if (e.start - eps <= t && t < e.end - eps) return { e: e, i: i }; }
      return null;
    }
    function isLong(u, i) {
      if (!clipsOnly.length) return false;
      const whole = u.start <= clipsOnly[0].start + eps && u.end >= trackEnd - eps;
      const pastNext = i + 1 < main.length && u.end > main[i + 1].end + eps;
      return whole || pastNext;
    }
    const slotOf = new Map();
    main.forEach(e => { if (e.slot) e.members.forEach(id => slotOf.set(id, e.id)); });
    const R = {
      rev: 0, adopted: adopted, unlinked: unlinked, eps: eps, main: main, trackEnd: trackEnd, index: index, clipNo: clipNo, units: {}, followers: {},
      tail: [], riders: [], fullOnly: [], anomalies: anomalies,
      look: null,
      bg: null,
      bgs: [],
      lanes: { captions: [], text: [], overlay: [], behind: [], audio: [] },
      isMain: id => mainSet.has(id)
    };
    main.forEach(e => { R.followers[e.id] = []; });
    units.forEach(u => {
      const k = mainSet.has(u.id) ? 'main' : (background.has(u.id) ? 'background' : kinds.get(u.id));
      const rec = { kind: k, media: states.get(u.id), host: null, side: 'none', pro: 'none', long: false, section: null, hidden: !u.visible };
      if (k === 'main') rec.section = 'main';
      else if (k === 'fullOnly') R.fullOnly.push(u.id);
      else {
        const stay = !!(u.l.sm && (u.l.sm.stay || u.l.sm.main));
        const isSnd = x => x.audioOnly === true || !!(x.sm && x.sm.snd === true);
        const ownSound = unlinked && u.l.type === 'video' && (() => {
          const h = mainAt(u.start), hl = h && !h.e.slot && byId.get(h.e.id);
          if (!hl) return false;
          if (S.isTwinOf && S.isTwinOf(u.l, hl, eps)) return true;
          if (!(u.l.sm && u.l.sm.twin === true && Math.abs((+u.l.start || 0) - (+hl.start || 0)) <= eps)) return false;
          return !L.some(x => x && x !== hl && x !== u.l && ((S.isTwinOf && S.isTwinOf(u.l, x, eps)) ||
            (x.type === 'video' && !isSnd(x) && !!S.twinTimingOf && S.twinTimingOf(u.l, x, eps))));
        })();
        const off = unlinked && !ownSound;
        if (slotOf.has(u.id)) rec.host = slotOf.get(u.id);
        else if (!stay && k !== 'undecided' && k !== 'background') {
          const hit = mainAt(u.start);
          if (off) {
            if (hit && k !== 'captions') rec.long = (k === 'audio' && !(u.l.sm && u.l.sm.twin) && u.end > hit.e.end + 1.0) || (!hit.e.slot && isLong(u, hit.i));
            else if (!hit && u.start >= trackEnd - eps && clipsOnly.length) R.tail.push(u.id);
          }
          else if (k === 'captions') {
            if (hit && !hit.e.slot && u.end <= hit.e.end + eps) rec.host = hit.e.id; else R.riders.push(u.id);
          } else if (hit) {
            const soundRuns = k === 'audio' && !(u.l.sm && u.l.sm.twin) && u.end > hit.e.end + 1.0;
            rec.long = soundRuns || (!hit.e.slot && isLong(u, hit.i));
            if (!rec.long) rec.host = hit.e.id;
          } else if (u.start >= trackEnd - eps && clipsOnly.length) R.tail.push(u.id);
        }
        if (rec.host && R.followers[rec.host]) R.followers[rec.host].push(u.id);
        const over = clipsOnly.filter(e => Math.min(e.end, u.end) - Math.max(e.start, u.start) > eps);
        if (over.length) {
          const zs = over.map(e => byUid.get(e.id).z);
          rec.side = zs.every(zz => u.z > zz) ? 'behind' : (zs.every(zz => u.z < zz) ? 'front' : 'mixed');
        }
        rec.section = k === 'captions' ? 'captions' : k === 'text' ? 'text' : k === 'audio' ? 'audio'
          : k === 'background' ? 'behind' : k === 'undecided' ? 'main'
          : (rec.side === 'behind' ? 'behind' : 'overlay');
        if (!R.look && u.l.sm && u.l.sm.look === true) { rec.section = 'look'; R.look = u.id; }
        if (k === 'background' && u.l.sm && u.l.sm.bg === true) { R.bgs.push(u.id); if (!R.bg) { rec.section = 'bg'; R.bg = u.id; } }
      }
      if (k === 'block') rec.pro = 'block';
      else if (fullKeys(u.l).length) rec.pro = 'look';
      else if ((u.l.behaviors || []).some(b => b && b.enabled !== false)) rec.pro = 'look';
      if (states.get(u.id) === 'missing' && isMedia(u.l)) anomalies.push({ kind: 'missing', ids: [u.id] });
      if (k === 'undecided') anomalies.push({ kind: 'undecided', ids: [u.id] });
      R.units[u.id] = rec;
    });
    const refsFn = S.refsOf || (() => []);
    const unitIdOf = new Map(); units.forEach(u => { unitIdOf.set(u.id, u.id); (u.members || []).forEach(m => unitIdOf.set(m.id, u.id)); });
    R.unitOf = id => unitIdOf.get(id) || null;
    R.couplings = [];
    L.forEach(x => {
      if (!x || x.id == null) return;
      refsFn(x).forEach(r => {
        const y = byId.get(r.id); if (!y || y === x) return;
        if (r.via === 'parent' && y.type === 'group') return;
        if (r.via === 'twin') return;
        R.couplings.push({ from: x.id, to: r.id, via: r.via, fromUnit: unitIdOf.get(x.id) || null, toUnit: unitIdOf.get(r.id) || null });
      });
    });
    const lineageOf = id => { const v = byId.get(id); if (!v) return []; return v.splitOf ? L.filter(l => l && l.splitOf === v.splitOf) : [v]; };
    R.lineageOf = lineageOf;
    R.lineageAt = (refId, t) => {
      const hit = lineageOf(refId).find(m => (+m.start || 0) <= t + 1e-9 && t < (+m.start || 0) + (+m.duration || 0) - 1e-9);
      return hit || (FM.clipAt ? FM.clipAt(scene, refId, t) : byId.get(refId)) || null;
    };
    const resolve = (c, t) => (c.via === 'parent' || c.via === 'audio') ? R.lineageAt(c.to, t) : byId.get(c.to);
    R.linkTarget = (c, t) => resolve(c, t);
    const startHost = new Map(); Object.keys(R.units).forEach(id => startHost.set(id, R.units[id].host));
    const linkable = (id, rec) => rec && rec.kind !== 'main' && rec.kind !== 'captions' && rec.kind !== 'undecided' && rec.kind !== 'background' && rec.kind !== 'fullOnly' &&
      !rec.long && !(byUid.get(id) && byUid.get(id).l.sm && (byUid.get(id).l.sm.stay || byUid.get(id).l.sm.main || byUid.get(id).l.sm.twin)) && !(rec.host && String(rec.host).indexOf('slot:') === 0) && R.tail.indexOf(id) < 0;
    const unitGroupOf = new Map();
    units.forEach(u => {
      let pid = u.l.parent, hops = 0;
      while (pid && hops++ < 64) {
        const p = byId.get(pid);
        if (!p || p.type !== 'group') break;
        if (p.sm && p.sm.unit === true && !isBlockGroup(p)) { unitGroupOf.set(u.id, p.id); break; }
        pid = p.parent;
      }
    });
    const anchorOfGroup = new Map(), unitLists = new Map();
    unitGroupOf.forEach((gid, uid) => { if (!unitLists.has(gid)) unitLists.set(gid, []); unitLists.get(gid).push(byUid.get(uid)); });
    unitLists.forEach((list, gid) => {
      let a = list.filter(u => u && (mainSet.has(u.id) || (u.members || [u.l]).some(m => m && m.sm && m.sm.main === true)))[0] || null;
      if (!a) { const vis = list.filter(u => u && !(u.l.sm && u.l.sm.stay) && ['audio', 'captions', 'fullOnly'].indexOf(kinds.get(u.id)) < 0); if (vis.length === 1) a = vis[0]; }
      if (!a) a = list.filter(u => u && !(u.l.sm && u.l.sm.stay)).sort((x, y) => (x.start - y.start) || (x.z - y.z))[0] || null;
      if (a) anchorOfGroup.set(gid, a.id);
    });
    const anchorOf = id => { const g = unitGroupOf.get(id), a = g ? anchorOfGroup.get(g) : null; return a && a !== id ? a : null; };
    const unitFollows = (id, rec) => {
      if (!rec || rec.kind === 'main' || rec.kind === 'captions' || rec.kind === 'undecided' || rec.kind === 'background' || rec.kind === 'fullOnly') return false;
      const l = byUid.get(id) && byUid.get(id).l;
      if (l && l.sm && (l.sm.stay || l.sm.main || l.sm.twin)) return false;
      if (rec.host && String(rec.host).indexOf('slot:') === 0) return false;
      return R.tail.indexOf(id) < 0;
    };
    const memo = new Map(), busy = new Set();
    function finalHost(id) {
      if (mainSet.has(id)) return id;
      if (memo.has(id)) return memo.get(id);
      if (busy.has(id)) return null;
      busy.add(id);
      const rec = R.units[id]; let h = rec ? rec.host : null, how = null, longWith = false;
      const a = anchorOf(id);
      if (a && unitFollows(id, rec)) {
        const ah = finalHost(a), ar = R.units[a];
        if (ah && String(ah).indexOf('slot:') !== 0) { h = ah; how = 'unit'; rec.long = false; }
        else if (!ah && ar && ar.long === true) { h = null; longWith = true; rec.long = true; }
      }
      if (!how && !longWith && rec && linkable(id, rec)) {
        const u = byUid.get(id), mine = R.couplings.filter(c => c.fromUnit === id && c.via !== 'matte' && c.toUnit && c.toUnit !== id);
        if (mine.length) {
          const hs = mine.map(c => { const t = resolve(c, u.start); const tu = t && unitIdOf.get(t.id); return tu && tu !== id ? finalHost(tu) : null; });
          if (hs.every(x => x && x === hs[0])) { h = hs[0]; how = 'link'; }
        }
        if (!how && rec.hidden) {
          const users = R.couplings.filter(c => c.toUnit === id && (c.via === 'parent' || c.via === 'follow') && c.fromUnit && c.fromUnit !== id);
          if (users.length) {
            const hs = users.map(c => { const sh = startHost.get(c.fromUnit); return mainSet.has(c.fromUnit) ? c.fromUnit : (sh && String(sh).indexOf('slot:') !== 0 ? sh : null); });
            if (hs.every(x => x && x === hs[0])) { h = hs[0]; how = 'helper'; }
          }
        }
      }
      busy.delete(id); memo.set(id, h);
      if (how && rec) rec.linked = how;
      return h;
    }
    Object.keys(R.units).forEach(id => {
      if (mainSet.has(id)) return;
      const rec = R.units[id], h = finalHost(id);
      if (h !== rec.host) {
        if (rec.host && R.followers[rec.host]) R.followers[rec.host] = R.followers[rec.host].filter(x => x !== id);
        rec.host = h; if (h && R.followers[h]) R.followers[h].push(id);
      }
    });
    R.movesWith = id => (R.units[id] && R.units[id].linked === 'unit') ? anchorOf(id) : null;
    R.unitGroupOf = id => unitGroupOf.get(id) || null;
    R.couplings.forEach(c => {
      if (c.via !== 'parent' || !mainSet.has(c.fromUnit)) return;
      const y = byId.get(c.to), rec = y && R.units[unitIdOf.get(y.id)];
      if (rec && y.type === 'null' && !mainSet.has(y.id)) rec.mover = true;
    });
    const twinOfMain = u => !!(S.isTwinOf && u.l.type === 'video' && main.some(e => !e.slot && byUid.get(e.id) && S.isTwinOf(u.l, byUid.get(e.id).l, eps)));
    const copyOfSound = u => {
      const o = u.l.karaokeOf && byId.get(u.l.karaokeOf), src = o && o !== u.l && !o.karaokeOf && byUid.get(unitIdOf.get(o.id));
      return !!(src && src.l === o && R.units[src.id].section === 'audio' && Math.abs(src.start - u.start) <= eps && Math.abs(src.end - u.end) <= eps);
    };
    Object.keys(R.lanes).forEach(sec => {
      const items = units.filter(u => R.units[u.id].section === sec && sec !== 'main' && !(sec === 'audio' && (twinOfMain(u) || copyOfSound(u))));
      items.sort(sec === 'audio' ? ((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start) : ((a, b) => a.start - b.start || a.z - b.z));
      const lanes = [];
      items.forEach(u => {
        let placed = false;
        for (let i = 0; i < lanes.length && !placed; i++) {
          if (lanes[i].every(o => o.end <= u.start + eps || o.start >= u.end - eps)) { lanes[i].push(u); placed = true; }
        }
        if (!placed) lanes.push([u]);
      });
      R.lanes[sec] = lanes.map(ls => ls.map(u => u.id));
    });
    R.undecidedIds = units.filter(u => kinds.get(u.id) === 'undecided').map(u => u.id);
    return R;
  };
  S.read = function (scene) { return S.classify(scene || FM.scene); };
})(window.FM);
