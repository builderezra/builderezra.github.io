window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const S = FM.spine = FM.spine || {};
  const words = () => FM.spineWords || {};
  const line = (k, a, b, c) => { const v = (words().lines || {})[k]; return typeof v === 'function' ? v(a, b, c) : (v || ''); };
  const fps = () => (FM.scene && FM.scene.project && FM.scene.project.fps) || 30;
  const MINLEN = () => S.minLen(fps());
  const SLACK = 1e-6;
  const isAnim = p => !!(p && typeof p === 'object' && Array.isArray(p.kf));
  S.shiftKeys = function (layer, d) {
    if (!layer || !d || !isFinite(d)) return;
    (FM.timedLists ? FM.timedLists(layer) : FM.animatedProps(layer)).forEach(p => p.kf.forEach(k => { k.t += d; }));
  };
  S.keyCount = function (layer) {
    let n = 0;
    (FM.timedLists ? FM.timedLists(layer) : FM.animatedProps(layer)).forEach(p => { if (p !== layer.speed) n += p.kf.length; });
    return n;
  };
  S.fitMap = function (s, D, D2) {
    const h = Math.min(5, Math.min(D, D2) / 4), e = h;
    return function (t) {
      if (!(D > 0) || !(D2 > 0)) return t;
      if (t <= s + h) return t;
      if (t >= s + D - e) return t + (D2 - D);
      const a0 = s + h, a1 = s + D - e, b1 = s + D2 - e;
      return a0 + (t - a0) * (b1 - a0) / (a1 - a0);
    };
  };
  S.mapLayerKeys = function (layer, g) {
    (FM.timedLists ? FM.timedLists(layer) : FM.animatedProps(layer)).forEach(p => {
      if (p === layer.speed) return;
      p.kf.forEach(k => { k.t = g(k.t); });
    });
  };
  FM.trimClipEdge = function (layer, edge, delta, srcDur) {
    const s0 = +layer.start || 0, d0 = +layer.duration || 0, tr0 = +layer.trimStart || 0;
    const isVid = layer.type === 'video';
    const rev = isVid && !!layer.reversed;
    const ramped = !!(FM.isAnimated && FM.isAnimated(layer.speed));
    const sp = FM.speedAt ? FM.speedAt(layer, s0) : 1;
    const sd = (isFinite(srcDur) && srcDur > 0) ? srcDur : Infinity;
    const floor = Math.min(MINLEN(), d0);
    const keepTrim = isVid ? undefined : layer.trimStart;
    if (edge === 'tail') {
      let nd = Math.max(floor, d0 + delta), tr = tr0;
      if (rev && ramped) {
        if (nd > d0) { nd = Math.max(floor, FM.speedAdvanceSolve(layer, d0, nd, tr0)); tr = Math.max(0, tr0 - FM.speedAdvanceOver(layer, d0, nd)); }
        else tr = tr0 + FM.speedAdvanceOver(layer, nd, d0);
      } else if (rev) {
        let nt = tr0 - (nd - d0) * sp;
        if (nt < 0) { nd = Math.max(floor, d0 + tr0 / sp); nt = 0; }
        tr = nt;
      } else if (isVid && sd < Infinity) {
        nd = Math.min(nd, FM.maxDurForSource(layer, sd - tr0, nd));
      }
      return { start: s0, duration: nd, trimStart: isVid ? tr : keepTrim, landed: nd - d0, fxShift: 0 };
    }
    let dl = delta;
    if (d0 - dl < floor) dl = d0 - floor;
    if (rev) {
      if (sd < Infinity && FM.revHeadGrowLimit) dl = FM.revHeadGrowLimit(layer, dl, sd, tr0);
      return { start: s0 + dl, duration: d0 - dl, trimStart: tr0, landed: dl, fxShift: dl };
    }
    if (!isVid) return { start: s0 + dl, duration: d0 - dl, trimStart: keepTrim, landed: dl, fxShift: dl };
    const srcOf = d => ramped ? FM.headSourceDelta(layer, d) : d * sp;
    let srcD = srcOf(dl);
    if (tr0 + srcD < 0) {
      if (!ramped) dl = -tr0 / sp;
      else { let lo = dl, hi = 0; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (FM.speedAdvanceOver(layer, mid, 0) > tr0) lo = mid; else hi = mid; } dl = hi; }
      srcD = srcOf(dl);
    }
    return { start: s0 + dl, duration: d0 - dl, trimStart: Math.max(0, tr0 + srcD), landed: dl, fxShift: dl };
  };
  const srcDurOf = l => { const m = FM.media && FM.media.get && FM.media.get(l.id); return (m && m.duration > 0) ? m.duration : Infinity; };
  function byIdMap() { return new Map(FM.scene.layers.map(l => [l.id, l])); }
  function unitLayers(id, map) {
    const l = map.get(id); if (!l) return [];
    if (l.type === 'group' && FM.groupDescendants) return [l].concat(FM.groupDescendants(id).filter(Boolean));
    return [l];
  }
  function mainIdx(R, id) { for (let i = 0; i < R.main.length; i++) if (!R.main[i].slot && R.main[i].id === id) return i; return -1; }
  S.mainAtTime = function (R, t) {
    for (let i = R.main.length - 1; i >= 0; i--) { const e = R.main[i]; if (!e.slot && e.start - R.eps <= t && t < e.end - R.eps) return e; }
    return null;
  };
  const isFloatJoin = (R, i) => i > 0 && R.main[i].seam && (R.main[i].seam.kind === 'hairline' || (R.main[i].seam.kind === 'join' && Math.abs(R.main[i - 1].end - R.main[i].start) < 1e-9));
  function blendOwner(a, b, map) { const la = map.get(a.id), lb = map.get(b.id), z = id => FM.scene.layers.findIndex(l => l.id === id); return z(a.id) < z(b.id) ? la : lb; }
  S.twinTimingOf = function (t, c, eps) {
    if (!t || !c || t === c || t.type !== 'video') return false;
    if (!(t.audioOnly === true || (t.sm && t.sm.snd === true))) return false;
    const e = eps == null ? 0.5 / fps() : eps, near = (a, b) => Math.abs((+a || 0) - (+b || 0)) <= e;
    if (!(near(t.start, c.start) && near(t.duration, c.duration) && near(t.trimStart, c.trimStart) && !!t.reversed === !!c.reversed)) return false;
    return JSON.stringify(t.speed == null ? 1 : t.speed) === JSON.stringify(c.speed == null ? 1 : c.speed);
  };
  S.isTwinOf = function (t, c, eps) {
    if (!S.twinTimingOf(t, c, eps)) return false;
    if (t.karaokeOf === c.id) return true;
    const a = FM.media && FM.media.get(t.id), b = FM.media && FM.media.get(c.id), fa = a && a.file, fb = b && b.file;
    return !!(fa && fb && fa.name === fb.name && fa.size === fb.size && fa.type === fb.type);
  };
  function twinsOf(R, c, map) { return (R.followers[c.id] || []).map(id => map.get(id)).filter(t => S.isTwinOf(t, map.get(c.id), R.eps)); }
  S.neverPinned = function (id, R) {
    const u = R.units[id]; if (!u) return true;
    if (u.kind === 'main' || u.kind === 'captions' || u.kind === 'fullOnly' || u.kind === 'undecided') return true;
    if (R.tail.indexOf(id) >= 0) return true;
    if (u.host && String(u.host).indexOf('slot:') === 0) return true;
    if (u.mover || u.linked) return true;
    const l = FM.layerById(FM.scene, id);
    if (l) { const seen = new Set([id]); let cur = l; for (let hops = 0; hops < 8; hops++) { const pid = cur.parent && cur.parent !== cur.id ? cur.parent : null; const pl = pid && FM.layerById(FM.scene, pid); if (!pl || pl.type === 'group' || seen.has(pid)) break; if (R.units[pid] && R.units[pid].mover) return true; seen.add(pid); cur = pl; } }
    return false;
  };
  function tailOk(l, u) {
    if (!l || !u) return false;
    if (u.kind === 'audio' || u.kind === 'captions' || u.kind === 'fullOnly' || u.kind === 'undecided' || u.kind === 'background') return false;
    if (l.audioOnly === true || (l.sm && l.sm.snd === true) || l.type === 'camera') return false;
    if (l.sm && l.sm.look === true) return false;
    if (l.type === 'video' && !l.muted) { const m = FM.media && FM.media.get(l.id); if (!(m && m.hasAudio === false)) return false; }
    return true;
  }
  function setTail(l, end) { if (S.setFlag(l, 'tail', true)) l.sm.tailEnd = end; }
  S.adopt = function (R) {
    const P = FM.scene.project, paths = ['P/sm/adopted', 'P/sm/v'];
    if (!P.sm || typeof P.sm !== 'object' || Array.isArray(P.sm)) P.sm = {};
    P.sm.adopted = true; P.sm.v = FM.SM_V;
    const mainIds = new Set(R.main.filter(e => !e.slot).map(e => e.id));
    FM.scene.layers.forEach(l => {
      if (mainIds.has(l.id)) { if (!(l.sm && l.sm.main)) { S.setFlag(l, 'main', true); paths.push('L/' + l.id + '/sm/main'); } }
      else if (l.sm && l.sm.main) { S.setFlag(l, 'main', false); paths.push('L/' + l.id + '/sm/main'); }
    });
    paths.push.apply(paths, pinUnits(R, true));
    return paths;
  };
  function pinUnits(R, adopting) {
    const map = byIdMap(), out = [];
    const first = R.main.filter(e => !e.slot)[0];
    Object.keys(R.units).forEach(id => {
      const u = R.units[id], l = map.get(id);
      if (!l || S.neverPinned(id, R)) return;
      if (l.sm && (l.sm.stay || l.sm.main)) return;
      const s = +l.start || 0, e = s + (+l.duration || 0);
      const whole = !!first && s <= first.start + R.eps && e >= R.trackEnd - R.eps;
      if (!(whole || u.host == null)) return;
      S.setFlag(l, 'stay', true); out.push('L/' + id + '/sm/stay');
      if (tailOk(l, u) && first && Math.abs(e - R.trackEnd) <= R.eps) { setTail(l, e); out.push('L/' + id + '/sm/tail', 'L/' + id + '/sm/tailEnd'); }
      if (!adopting) S._pinnedNow.push(id);
    });
    return out;
  }
  function keepRow(R, ids0) {
    const was = R.main.filter(e => !e.slot).map(e => e.id); if (!was.length) return null;
    const map = byIdMap(), R2 = S.classify(FM.scene, { linked: true }), row = new Set(was);
    const cuts = new Set(was.map(id => map.get(id)).filter(l => l && l.splitOf).map(l => l.splitOf));
    const half = l => !!l && !ids0.has(l.id) && !!l.splitOf && cuts.has(l.splitOf);
    const lost = was.some(id => map.has(id) && !R2.isMain(id)) || FM.scene.layers.some(l => half(l) && !R2.isMain(l.id));
    const gained = R2.main.some(e => !e.slot && !row.has(e.id) && !half(map.get(e.id)));
    if (!lost && !gained) return null;
    const paths = S.adopt(R);
    FM.scene.layers.forEach(l => { if (half(l) && !(l.sm && l.sm.main)) { S.setFlag(l, 'main', true); paths.push('L/' + l.id + '/sm/main'); } });
    return paths;
  }
  S._pinnedNow = [];
  S.pinStrays = function (R) { S._pinnedNow = []; return pinUnits(R, false); };
  S.fitTails = function (R2, plan, o) {
    o = o || {};
    const end = R2.trackEnd, notes = [], map = byIdMap();
    notes.broken = [];
    if (!R2.main.some(e => !e.slot)) return notes;
    const lineage = new Map();
    FM.scene.layers.forEach(l => {
      if (!(l.sm && l.sm.tail)) return;
      const u = R2.units[l.id];
      if (!tailOk(l, u || { kind: 'overlay' })) { S.setFlag(l, 'tail', false); return; }
      const k = l.splitOf || l.id;
      const prev = lineage.get(k);
      if (!prev || (+l.start || 0) > (+prev.start || 0)) { if (prev) S.setFlag(prev, 'tail', false); lineage.set(k, l); }
      else S.setFlag(l, 'tail', false);
    });
    lineage.forEach(l => {
      const s = +l.start || 0, D = +l.duration || 0, e = s + D;
      const fitted = typeof l.sm.tailEnd === 'number' ? l.sm.tailEnd : e;
      if (Math.abs(e - fitted) > R2.eps && !(plan && plan.resized && plan.resized.has(l.id))) { S.setFlag(l, 'tail', false); S.setFlag(l, 'stay', true); notes.push(line('keepsLength', S.itemWord(l, R2))); return; }
      if (Math.abs(e - end) <= 1e-9) { l.sm.tailEnd = end; return; }
      if (!(end > s + 1e-9)) return;
      let D2 = end - s, tr = l.trimStart;
      if (l.type === 'video') { const r = FM.trimClipEdge(l, 'tail', D2 - D, srcDurOf(l)); D2 = r.duration; tr = r.trimStart; }
      else D2 = Math.max(MINLEN(), D2);
      const g = S.fitMap(s, D, D2);
      const tied = FM.scene.layers.filter(x => x && x !== l && refsOf(x).some(r => r.id === l.id && r.via !== 'twin' && !(r.via === 'parent' && l.type === 'group')));
      const moves = (FM.timedLists ? FM.timedLists(l) : FM.animatedProps(l)).some(pp => pp !== l.speed && pp.kf.some(k => Math.abs(g(k.t) - k.t) > 1e-9));
      const breaks = tied.length > 0 && moves && timeVarying(l);
      if (breaks) { const via = refsOf(tied[0]).filter(r => r.id === l.id)[0].via; if (!notes.broken.some(b => b.via === via)) notes.broken.push({ via: via, id: l.id }); }
      if (!(breaks && !o.anyway)) S.mapLayerKeys(l, g);
      if (plan && plan.touched) plan.touched.add(l.id);
      l.duration = D2; if (l.type === 'video') l.trimStart = tr;
      l.sm.tailEnd = s + D2;
    });
    return notes;
  };
  S.wholeSpans = function () {
    const m = new Map();
    FM.scene.layers.forEach(l => { if (l && l.sm && l.sm.whole === true) { const s = +l.start || 0; m.set(l.id, [s, s + (+l.duration || 0)]); } });
    return m;
  };
  S.fitProjectLayers = function (R2, plan, pre) {
    const clips = R2.main.filter(e => !e.slot), out = [], stead = new Map(((plan && plan.copies) || []).map(c => [c[1], c[0]]));
    out.notes = [];
    const s = clips.length ? clips[0].start : 0, end = R2.trackEnd, span = clips.length > 0 && end - s > 1e-9;
    const C = FM.collab, PZ = C && C.active && C.presence && C.presence.heldByOther ? C.presence : null;
    FM.scene.layers.forEach(l => {
      if (!l || !(l.type === 'adjustment' || S.isFxl(l)) || !(l.sm && l.sm.whole === true) || R2.isMain(l.id)) return;
      if (l.sm.stay !== true) return;
      if (l.locked || (PZ && PZ.heldByOther(l.id))) return;
      const p = pre && (pre.get(l.id) || pre.get(stead.get(l.id))), ws = l.sm.wholeStart, we = l.sm.wholeEnd;
      if (p && typeof ws === 'number' && typeof we === 'number' && (Math.abs(p[0] - ws) > R2.eps || Math.abs(p[1] - we) > R2.eps)) {
        S.setFlag(l, 'whole', false);
        if (plan && plan.touched) plan.touched.add(l.id);
        out.notes.push(line('keepsLength', S.itemWord(l, R2)));
        return;
      }
      if (!span) return;
      const s0 = +l.start || 0, d0 = +l.duration || 0;
      if (Math.abs(s0 - s) <= 1e-9 && Math.abs(s0 + d0 - end) <= 1e-9) {
        if (typeof ws !== 'number' || typeof we !== 'number') { l.sm.wholeStart = s0; l.sm.wholeEnd = s0 + d0; }
        return;
      }
      if (Math.abs(s - s0) > 1e-9) S.shiftKeys(l, s - s0);
      if (d0 > 0) S.mapLayerKeys(l, S.fitMap(s, d0, end - s));
      l.start = s; l.duration = end - s;
      l.sm.wholeStart = s; l.sm.wholeEnd = s + l.duration;
      if (plan && plan.touched) plan.touched.add(l.id);
      out.push(l.id);
    });
    const lk = fitLook(R2, plan, PZ, s, end, span);
    if (lk) out.push(lk);
    fitBackground(R2, plan, PZ, s, end, span).forEach(id => out.push(id));
    FM.scene.layers.forEach(l => {
      if (!l || l.locked || (PZ && PZ.heldByOther(l.id))) return;
      if (S.fitWhen(l)) { if (plan && plan.touched) plan.touched.add(l.id); if (out.indexOf(l.id) < 0) out.push(l.id); }
    });
    return out;
  };
  function refitTransparentGroups(R, only) {
    const L = FM.scene.layers, byParent = new Map();
    L.forEach(l => { if (l.parent) { if (!byParent.has(l.parent)) byParent.set(l.parent, []); byParent.get(l.parent).push(l); } });
    const depth = g => { let n = 0, p = g.parent, m = byIdMap(); while (p && n < 64) { n++; const q = m.get(p); p = q ? q.parent : null; } return n; };
    const emptied = new Set();
    L.filter(g => g.type === 'group' && !R.units[g.id] && (!only || only.has(g.id))).sort((a, b) => depth(b) - depth(a)).forEach(g => {
      const kids = byParent.get(g.id) || [];
      if (!kids.length && g.sm && g.sm.unit === true) { emptied.add(g.id); return; }
      if (!kids.length) {
        const ge = (+g.start || 0) + (+g.duration || 0);
        if (R.trackEnd > 0 && ge > R.trackEnd + 1e-9) g.duration = Math.max(MINLEN(), R.trackEnd - (+g.start || 0));
        return;
      }
      const s = Math.min.apply(null, kids.map(k => +k.start || 0));
      const e = Math.max.apply(null, kids.map(k => (+k.start || 0) + (+k.duration || 0)));
      g.start = s; g.duration = Math.max(MINLEN(), e - s);
    });
    if (emptied.size) FM.scene.layers = FM.scene.layers.filter(l => !emptied.has(l.id));
  }
  function markCuts(touched) {
    const L = FM.scene.layers, sib = new Map();
    L.forEach(l => { if (l.splitOf) { if (!sib.has(l.splitOf)) sib.set(l.splitOf, []); sib.get(l.splitOf).push(l); } });
    sib.forEach(list => {
      list.sort((a, b) => (+a.start || 0) - (+b.start || 0));
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i];
        if (!touched.has(a.id) && !touched.has(b.id)) continue;
        if (Math.abs((+a.start || 0) + (+a.duration || 0) - (+b.start || 0)) >= 1e-3) continue;
        if (!S.continuous(a, b)) S.setFlag(b, 'cut', true);
      }
    });
  }
  S.continuous = function (a, b) {
    if ((a.mediaRev || 0) !== (b.mediaRev || 0) || !!a.reversed !== !!b.reversed) return false;
    const adv = l => FM.layerSourceAdvance ? FM.layerSourceAdvance(l, +l.duration || 0) : (+l.duration || 0);
    return a.reversed ? Math.abs((+b.trimStart || 0) + adv(b) - (+a.trimStart || 0)) <= 1 / 48000
                      : Math.abs((+a.trimStart || 0) + adv(a) - (+b.trimStart || 0)) <= 1 / 48000;
  };
  function newPlan(label) {
    return { label: label, moves: new Map(), lands: new Map(), keyless: new Set(), removes: new Set(), touched: new Set(),
             resized: new Set(), writes: [], pre: [], post: [], arranges: true, adopts: true, time: null, live: null, say: null, sayButtons: null, counts: {},
             mints: false, copies: [] };
  }
  function addMove(p, id, d) { p.moves.set(id, (p.moves.get(id) || 0) + d); p.touched.add(id); }
  function addLand(p, id, t) { p.lands.set(id, t); p.touched.add(id); }
  const refusePlan = (kind, o) => ({ refuse: kind, refuseOpts: o || {} });
  function ripple(p, R, from, dt, skip, prevEnd, landFirst) {
    let acc = 0, last = null, end = null;
    const map = byIdMap();
    for (let i = from; i < R.main.length; i++) {
      const e = R.main[i];
      if (skip.has(e.id)) continue;
      let d = dt + acc, landAt = null;
      const wantLand = !S._noLanding && prevEnd != null && ((i === from && landFirst) || isFloatJoin(R, i));
      if (wantLand) { const prop = e.start + d; if (Math.abs(prevEnd - prop) <= R.eps + 1e-9) { landAt = prevEnd; acc += prevEnd - prop; d = prevEnd - e.start; } }
      if (e.slot) { e.members.forEach(m => { if (!skip.has(m)) addMove(p, m, d); }); prevEnd = e.end + d; }
      else {
        if (landAt != null) addLand(p, e.id, landAt); else addMove(p, e.id, d);
        (R.followers[e.id] || []).forEach(f => { if (!skip.has(f)) addMove(p, f, d); });
        const l = map.get(e.id), ns = landAt != null ? landAt : (+l.start || 0) + d;
        prevEnd = ns + (+l.duration || 0);
        end = prevEnd;
      }
      last = d;
    }
    return { last: last, acc: acc, end: end };
  }
  function tailMove(p, R, newEnd, map) {
    const d = newEnd - R.trackEnd;
    if (!d) return;
    R.tail.forEach(id => { const l = map.get(id); if (!l) return; if (Math.abs((+l.start || 0) - R.trackEnd) < 1e-9) addLand(p, id, newEnd); else addMove(p, id, d); });
  }
  function dispOf(p, map) {
    const out = new Map();
    const set = (id, d) => unitLayers(id, map).forEach(l => out.set(l.id, d));
    p.moves.forEach((d, id) => set(id, d));
    p.lands.forEach((t, id) => { const l = map.get(id); if (l) set(id, t - (+l.start || 0)); });
    p.removes.forEach(id => unitLayers(id, map).forEach(l => out.set(l.id, null)));
    return out;
  }
  function refsOf(l) {
    const out = [];
    if (l.parent) out.push({ id: l.parent, via: 'parent' });
    (l.behaviors || []).forEach(b => { if (b && b.params) { if (b.params.targetId) out.push({ id: b.params.targetId, via: 'follow' }); if (b.params.sourceId) out.push({ id: b.params.sourceId, via: 'audio' }); } });
    if (FM.eachRefFx) FM.eachRefFx(l, fx => { if (FM.eachFxRef) FM.eachFxRef(fx, (k, v) => out.push({ id: v, via: 'matte' })); else if (fx && fx.params && fx.params.source) out.push({ id: fx.params.source, via: 'matte' }); });
    if (l.karaokeOf) out.push({ id: l.karaokeOf, via: 'twin' });
    return out;
  }
  S.refsOf = refsOf;
  const timeVarying = l => !!l && (l.type === 'video' || (FM.animatedProps && FM.animatedProps(l).length > 0) || (l.behaviors || []).some(b => b && b.enabled !== false));
  function addNullMovers(p, R, map) {
    const movers = Object.keys(R.units).filter(id => R.units[id].mover);
    if (!movers.length) return;
    const disp = dispOf(p, map);
    movers.forEach(mid => {
      if (disp.has(mid) || p.removes.has(mid)) return;
      const kids = R.couplings.filter(c => c.via === 'parent' && c.toUnit === mid && R.isMain(c.fromUnit)).map(c => c.fromUnit);
      if (!kids.length) return;
      const ds = kids.map(k => disp.has(k) ? disp.get(k) : 0);
      if (ds.some(d => d === null)) return;
      if (ds.every(d => Math.abs(d - ds[0]) < 1e-9) && Math.abs(ds[0]) > 1e-9) addMove(p, mid, ds[0]);
    });
  }
  function refEnds(x, ref, y) {
    if ((ref.via === 'parent' || ref.via === 'audio') && y.splitOf) {
      const xs = +x.start || 0, xe = xs + (+x.duration || 0);
      const mem = FM.scene.layers.filter(m => m && m.splitOf === y.splitOf && (+m.start || 0) < xe - 1e-9 && (+m.start || 0) + (+m.duration || 0) > xs + 1e-9);
      if (mem.length) return mem;
    }
    return [y];
  }
  function couplingBlock(p, R, map) {
    addNullMovers(p, R, map);
    const disp = dispOf(p, map);
    for (let i = 0; i < FM.scene.layers.length; i++) {
      const x = FM.scene.layers[i];
      const dx = disp.has(x.id) ? disp.get(x.id) : 0;
      if (dx === null) continue;
      const refs = refsOf(x);
      for (let k = 0; k < refs.length; k++) {
        const y0 = map.get(refs[k].id); if (!y0) continue;
        if (refs[k].via === 'parent' && y0.type === 'group') continue;
        const via = refs[k].via, ends = refEnds(x, refs[k], y0), dy0 = disp.has(y0.id) ? disp.get(y0.id) : 0;
        const raise = () => { if (!(p.asks || []).some(a => a.kind === 'slip' && a.via === via)) p.asks = (p.asks || []).concat([{ kind: 'slip', via: via }]); };
        if (dy0 === null) {
          if (via === 'twin') continue;
          const lin = (via === 'parent' || via === 'audio') && y0.splitOf;
          const alive = lin ? R.lineageOf(y0.id).filter(m => m.id !== y0.id && !(disp.has(m.id) && disp.get(m.id) === null)) : [];
          const at = +x.start || 0;
          const surv = alive.find(m => (+m.start || 0) <= at + 1e-9 && at < (+m.start || 0) + (+m.duration || 0) - 1e-9);
          if (!surv) return { kind: 'attached', a: S.itemWord(x, R), b: S.itemWord(y0, R) };
          const from = y0.id, to = surv.id;
          p.writes.push(() => {
            if (via === 'parent') { if (x.parent === from) x.parent = to; }
            else (x.behaviors || []).forEach(b => { if (b && b.params && b.params.sourceId === from) b.params.sourceId = to; });
          });
          p.touched.add(x.id);
        }
        for (let e = 0; e < ends.length; e++) {
          const y = ends[e], dy = disp.has(y.id) ? disp.get(y.id) : 0;
          if (y === y0 && dy0 === null) continue;
          if (dy === null) { raise(); continue; }
          if (Math.abs(dx - dy) > 1e-9 && timeVarying(y)) raise();
        }
      }
    }
    return null;
  }
  const BIG = 1e9, TME = 1e-9, SEAMNUDGE = 1e-3;
  const minCue = () => (FM.captions && FM.captions.MIN_CUE) || 0.10;
  const clone = o => JSON.parse(JSON.stringify(o, FM.jsonReplacer));
  function tmMake(pieces, translation) {
    const P = pieces.filter(p => p.hi > p.lo + 1e-12);
    const img = (p, t) => p.i0 + (t - p.lo) * p.k;
    const find = (t, left) => {
      for (let i = 0; i < P.length; i++) if (left ? (t > P[i].lo + TME && t <= P[i].hi + TME) : (t >= P[i].lo - TME && t < P[i].hi - TME)) return P[i];
      return t <= P[0].lo ? P[0] : P[P.length - 1];
    };
    const m = { pieces: P, translation: !!translation, img: img, find: find };
    m.R = t => img(find(t, false), t);
    m.L = t => img(find(t, true), t);
    m.holes = [];
    for (let j = 0; j + 1 < P.length; j++) if (Math.abs(P[j + 1].i0 - img(P[j], P[j].hi)) > 1e-9) m.holes.push(P[j].hi);
    m.splits = translation ? P.slice(0, -1).map(p => p.hi) : m.holes.slice();
    m.cuts = P.filter(p => p.k === 0).map(p => [p.lo, p.hi]);
    m.scales = P.filter(p => p.k !== 0 && Math.abs(p.k - 1) > 1e-9);
    return m;
  }
  function tmOps(ops) {
    const o = ops.slice().sort((x, y) => x.a - y.a), pieces = [];
    let lo = 0, off = 0;
    o.forEach(op => {
      const len = op.b > op.a ? op.b - op.a : 0;
      pieces.push({ lo: lo, hi: op.a, i0: lo + off, k: 1 });
      if (len > 0) { pieces.push({ lo: op.a, hi: op.b, i0: op.a + off, k: 0 }); lo = op.b; off -= len; }
      else { lo = op.a; off += (op.ins || 0); }
    });
    pieces.push({ lo: lo, hi: BIG, i0: lo + off, k: 1 });
    return tmMake(pieces, false);
  }
  const tmShift = (at, D) => D >= 0 ? tmOps([{ a: at, ins: D }]) : tmOps([{ a: at + D, b: at }]);
  const tmCut = (a, b) => tmOps([{ a: a, b: b }]);
  function tmScale(a, oldLen, newLen) {
    const k = newLen / oldLen;
    return tmMake([{ lo: 0, hi: a, i0: 0, k: 1 }, { lo: a, hi: a + oldLen, i0: a, k: k }, { lo: a + oldLen, hi: BIG, i0: a + newLen, k: 1 }], false);
  }
  function tmPieces(list) {
    return tmMake(list.map(p => ({ lo: p.lo, hi: p.hi, i0: p.lo + p.off, k: 1 })), true);
  }
  S.tm = { make: tmMake, ops: tmOps, shift: tmShift, cut: tmCut, scale: tmScale, pieces: tmPieces };
  const EASE_AS_BEZ = { easeIn: [1 / 3, 0, 2 / 3, 1 / 3], easeOut: [1 / 3, 2 / 3, 2 / 3, 1] };
  function easeBezOf(b) {
    if (b.ez && FM.easeApply && FM.easeApply(b.ez, 0.5) != null) return null;
    if (Array.isArray(b.bez) && b.bez.length === 4 && b.bez.every(Number.isFinite)) return b.bez;
    if (b.e && FM.EASES && Object.prototype.hasOwnProperty.call(FM.EASES, b.e)) return EASE_AS_BEZ[b.e] || null;
    if (b.e && FM.EASE_PRESETS && Object.prototype.hasOwnProperty.call(FM.EASE_PRESETS, b.e)) return FM.EASE_PRESETS[b.e];
    return null;
  }
  function splitBez(z, u) {
    const bx = s => { const m = 1 - s; return 3 * m * m * s * z[0] + 3 * m * s * s * z[2] + s * s * s; };
    let lo = 0, hi = 1, s = u;
    for (let i = 0; i < 60; i++) { s = (lo + hi) / 2; if (bx(s) < u) lo = s; else hi = s; }
    const Lr = (p, q) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
    const P0 = [0, 0], P1 = [z[0], z[1]], P2 = [z[2], z[3]], P3 = [1, 1];
    const A = Lr(P0, P1), Bm = Lr(P1, P2), C = Lr(P2, P3), D = Lr(A, Bm), E = Lr(Bm, C), M = Lr(D, E);
    const ok = n => Math.abs(n) > 1e-6;
    const head = (ok(M[0]) && ok(M[1])) ? [A[0] / M[0], A[1] / M[1], D[0] / M[0], D[1] / M[1]] : null;
    const tx = x => (x - M[0]) / (1 - M[0]), ty = y => (y - M[1]) / (1 - M[1]);
    const tail = (ok(1 - M[0]) && ok(1 - M[1])) ? [tx(E[0]), ty(E[1]), tx(C[0]), ty(C[1])] : null;
    const fin = q => q && q.every(Number.isFinite) ? q.map(n => Math.round(n * 1e9) / 1e9) : null;
    return { head: fin(head), tail: fin(tail), my: M[1] };
  }
  const isArrKf = p => p.kf.some(k => Array.isArray(k.v));
  S.seamKey = function (p, t) {
    const keys = p.kf.slice().sort((x, y) => x.t - y.t), arr = isArrKf(p);
    const b = keys.find(k => k.t >= t - 1e-9), a = keys.slice().reverse().find(k => k.t < t - 1e-9);
    const v = arr ? clone((keys.slice().reverse().find(k => k.t <= t + 1e-9) || keys[0]).v) : FM.evalProp(p, t);
    const plain = x => typeof x === 'number' || typeof x === 'string';
    const z = (a && b && !arr && plain(a.v) && plain(b.v) && b.t - a.t > 1e-9 && !Number.isFinite(a.to) && !Number.isFinite(b.ti)) ? easeBezOf(b) : null;
    let cut = z ? splitBez(z, (t - a.t) / (b.t - a.t)) : null;
    if (cut && typeof a.v === 'string' && !(cut.my >= -1e-9 && cut.my <= 1 + 1e-9)) cut = null;
    const key = { t: t, v: v, e: (b && b.e) || 'linear', split: 1, sb: 1 };
    if (b && b.bez) key.bez = b.bez.slice();
    if (b && b.ez) key.ez = clone(b.ez);
    if (cut && cut.head) key.bez = cut.head.slice();
    return { key: key, nextBez: cut && cut.tail ? cut.tail.slice() : null, next: b || null };
  };
  S.divideSegment = function (p, t1, t2) {
    const keys = p.kf.slice().sort((x, y) => x.t - y.t), arr = isArrKf(p);
    const k1 = keys.find(k => k.t >= t1 - 1e-9), k0 = keys.slice().reverse().find(k => k.t < t1 - 1e-9);
    const same = k0 && k1 && t2 <= k1.t + 1e-9;
    const first = S.seamKey(p, t1), second = S.seamKey(p, t2);
    if (!same || arr || !k1) return { a: first, b: second };
    const plain = x => typeof x === 'number' || typeof x === 'string';
    const z = (plain(k0.v) && plain(k1.v) && k1.t - k0.t > 1e-9 && !Number.isFinite(k0.to) && !Number.isFinite(k1.ti)) ? easeBezOf(k1) : null;
    if (!z) return { a: first, b: second };
    const ca = splitBez(z, (t1 - k0.t) / (k1.t - k0.t)), cb = splitBez(z, (t2 - k0.t) / (k1.t - k0.t));
    if (ca.head) first.key.bez = ca.head.slice();
    first.nextBez = null;
    second.nextBez = cb.tail ? cb.tail.slice() : null;
    second.next = k1;
    return { a: first, b: second };
  };
  function riderKeysProp(p, m, o) {
    o = o || {};
    if (!p || !Array.isArray(p.kf) || !p.kf.length) return;
    if (p.loopMode && p.loopMode !== 'none' && p.kf.length >= 2) return;
    const orig = p.kf.slice().sort((x, y) => x.t - y.t), first = orig[0].t, last = orig[orig.length - 1].t, P = m.pieces;
    const seams = [];
    P.forEach((pc, j) => {
      if (pc.k === 0) {
        if (!(first < pc.hi - 1e-9 && last > pc.lo + 1e-9)) return;
        const d = S.divideSegment({ kf: orig, loopMode: p.loopMode }, pc.lo, pc.hi);
        if (!o.fromCut) seams.push({ t: pc.lo, at: pc.i0, s: d.a, side: 'head' });
        seams.push({ t: pc.hi, at: pc.i0 + SEAMNUDGE, s: d.b, side: 'tail' });
      }
    });
    m.holes.forEach(B => {
      const left = P.find(pc => Math.abs(pc.hi - B) < 1e-9), right = P.find(pc => Math.abs(pc.lo - B) < 1e-9);
      if (!left || !right || left.k === 0 || right.k === 0) return;
      if (!(first < B - 1e-9 && last > B + 1e-9)) return;
      const s = S.seamKey({ kf: orig }, B);
      seams.push({ t: B, at: m.img(left, B), s: s, side: 'head' }, { t: B, at: right.i0, s: s, side: 'tail' });
    });
    if (m.translation) m.splits.forEach(B => {
      if (m.holes.some(h => Math.abs(h - B) < 1e-9)) return;
      const left = P.find(pc => Math.abs(pc.hi - B) < 1e-9), right = P.find(pc => Math.abs(pc.lo - B) < 1e-9);
      if (!left || !right || Math.abs(m.img(left, B) - right.i0) < 1e-9) return;
      if (!(first < B - 1e-9 && last > B + 1e-9)) return;
      const s = S.seamKey({ kf: orig }, B);
      seams.push({ t: B, at: m.img(left, B), s: s, side: 'head' }, { t: B, at: right.i0, s: s, side: 'tail' });
    });
    const out = [];
    orig.forEach(k => {
      const pc = m.find(k.t, false);
      if (pc.k === 0 && k.t > pc.lo + (o.fromCut ? -1e-9 : 1e-9)) return;
      k.t = pc.i0 + (k.t - pc.lo) * (pc.k === 0 ? 0 : pc.k);
      out.push({ key: k, orig: true });
    });
    seams.forEach(sm => {
      const k = Object.assign({}, sm.s.key); k.t = sm.at;
      if (sm.side === 'tail') { k.v = Array.isArray(k.v) ? clone(k.v) : k.v; if (sm.s.nextBez && sm.s.next && !sm.s.next.__dropped) sm.s.next.bez = sm.s.nextBez.slice(); }
      else if (Array.isArray(k.v)) k.v = clone(k.v);
      out.push({ key: k, orig: false, side: sm.side });
    });
    out.sort((x, y) => x.key.t - y.key.t);
    const res = [];
    out.forEach(e => {
      const prev = res[res.length - 1];
      if (prev && Math.abs(prev.key.t - e.key.t) < 1e-6) {
        if (prev.orig && e.orig) { res[res.length - 1] = e; return; }
        if (!prev.orig && !e.orig && JSON.stringify(prev.key.v) === JSON.stringify(e.key.v) && prev.side === 'head' && e.side === 'tail' && Math.abs(e.key.t - prev.key.t) < 1e-9 && e.nudged !== true) { e.key.t = prev.key.t + SEAMNUDGE; res.push(e); return; }
        if (!e.orig || !prev.orig) { e.key.t = Math.max(e.key.t, prev.key.t + SEAMNUDGE); }
      }
      res.push(e);
    });
    const keep = res.filter((e, i) => {
      if (e.orig) return true;
      const a = res[i - 1], b = res[i + 1]; if (!a || !b) return true;
      const same = JSON.stringify(a.key.v) === JSON.stringify(e.key.v) && JSON.stringify(b.key.v) === JSON.stringify(e.key.v);
      const flat = x => !x.key.e || x.key.e === 'linear' || x.key.e === 'hold';
      return !(same && flat(e) && flat(b));
    });
    p.kf = keep.map(e => e.key);
  }
  S.riderKeys = function (what, m, o) {
    const props = Array.isArray(what) ? what : (FM.timedLists ? FM.timedLists(what, { cues: false }) : FM.animatedProps(what));
    props.forEach(p => riderKeysProp(p, m, o));
  };
  S._riderKeysProp = riderKeysProp;
  function captionRider(R, track, m) {
    const MC = minCue(), st0 = +track.start || 0, d0 = +track.duration || 0, cues = FM.captions.cues(track).map(clone);
    const mainStart = R.main.length ? R.main[0].start : 0;
    const s0 = Math.abs(st0 - mainStart) <= R.eps ? mainStart : st0;
    let e0 = st0 + d0; if (Math.abs(e0 - R.trackEnd) <= R.eps) e0 = R.trackEnd;
    let nS, nE;
    if (m.translation) {
      let lo = Infinity, hi = -Infinity;
      m.pieces.forEach(pc => { const a = Math.max(pc.lo, s0), b = Math.min(pc.hi, e0); if (b > a + 1e-9) { lo = Math.min(lo, pc.i0 + (a - pc.lo) * pc.k); hi = Math.max(hi, pc.i0 + (b - pc.lo) * pc.k); } });
      nS = isFinite(lo) ? lo : m.R(s0); nE = isFinite(hi) ? hi : m.L(e0);
    } else { nS = m.R(s0); nE = m.L(e0); }
    nS = Math.max(0, nS); nE = Math.max(nS + MC, nE);
    const parts = [], hiddenHead = nS - st0, hiddenTail = nE - (st0 + d0);
    let dropped = 0;
    cues.forEach(c => {
      const visible = c.end > 1e-9 && c.start < d0 - 1e-9;
      if (!visible) {
        const off = c.start >= d0 - 1e-9 ? hiddenTail : hiddenHead;
        c.start += off; c.end += off; c.__abs = true; c.__hidden = true; parts.push(c); return;
      }
      const as = st0 + c.start, ae = st0 + c.end, cuts = m.splits.filter(B => B > as + 1e-6 && B < ae - 1e-6).sort((a, b) => a - b);
      const bounds = [as].concat(cuts, [ae]);
      for (let i = 0; i + 1 < bounds.length; i++) {
        const ps = bounds[i], pe = bounds[i + 1], part = clone(c);
        const ns = m.R(ps), ne = m.translation ? ns + (pe - ps) : m.L(pe);
        if (cuts.length) { delete part.animFrom; delete part.animTo; }
        if (ne - ns < MC - 1e-9) { dropped++; continue; }
        const fxProps = Array.isArray(part.effects) && part.effects.length && FM.fxListAnimatedProps ? FM.fxListAnimatedProps(part.effects) : [];
        const spansCut = m.cuts.some(cu => cu[1] > ps + 1e-9 && cu[0] < pe - 1e-9);
        const inScale = m.scales.some(pc => ps >= pc.lo - 1e-9 && pe <= pc.hi + 1e-9);
        fxProps.forEach(fp => {
          if (!fp.kf) return;
          if (spansCut || inScale) { if (spansCut) riderKeysProp(fp, m); else fp.kf.forEach(k => { k.t = m.R(k.t); }); }
          else { const d = ns - ps; if (d) fp.kf.forEach(k => { k.t += d; }); }
        });
        part.start = ns; part.end = ne; part.__abs = true; parts.push(part);
      }
    });
    let nS2 = nS, extended = 0;
    parts.forEach(c => { if (c.start < nS2 - 1e-9 && !c.__hidden) nS2 = c.start; });
    if (nS2 < nS - 1e-9) { extended = nS - nS2; }
    const out = parts.map(c => {
      const o = Object.assign({}, c); const hid = c.__hidden;
      delete o.__abs; delete o.__hidden;
      if (hid) { o.start = c.start; o.end = c.end; o.start += st0 - nS2; o.end += st0 - nS2; }
      else { o.start = c.start - nS2; o.end = c.end - nS2; }
      return o;
    }).sort((a, b) => a.start - b.start);
    return { start: nS2, duration: Math.max(MC, nE - nS2), cues: out, dropped: dropped, extended: extended };
  }
  const isCaptionTrack = l => !!l && l.type === 'text' && Array.isArray(l.captions);
  function cameraRider(R, cam, m, anyway) {
    const s = +cam.start || 0, d = +cam.duration || 0;
    if (s === 0) return { ask: false, window: null };
    let ns, ne;
    if (m.translation) {
      const inOne = m.pieces.find(pc => s >= pc.lo - 1e-9 && s + d <= pc.hi + 1e-9);
      if (inOne) { ns = s + (inOne.i0 - inOne.lo); ne = ns + d; }
      else {
        if (!anyway) return { ask: true, window: null };
        let lo = Infinity, hi = -Infinity;
        const cov = [];
        m.pieces.forEach(pc => { const a = Math.max(pc.lo, s), b = Math.min(pc.hi, s + d); if (b > a + 1e-9) { const x0 = pc.i0 + (a - pc.lo), x1 = pc.i0 + (b - pc.lo); cov.push([x0, x1]); lo = Math.min(lo, x0); hi = Math.max(hi, x1); } });
        ns = lo; ne = hi;
        cov.sort((x, y) => x[0] - y[0]);
        const gaps = []; let reach = cov.length ? cov[0][1] : 0;
        cov.slice(1).forEach(c => { if (c[0] > reach + 1e-6) gaps.push([reach, c[0]]); reach = Math.max(reach, c[1]); });
        return { ask: false, window: { start: ns, duration: ne - ns }, gaps: gaps };
      }
    } else { ns = m.R(s); ne = Math.max(ns + minCue(), m.L(s + d)); }
    return { ask: false, window: { start: ns, duration: ne - ns }, gaps: [] };
  }
  function restPairs(cam, gaps) {
    const P = FM.scene.project, rest = { scale: 1, rotation: 0, x: P.width / 2, y: P.height / 2 };
    Object.keys(rest).forEach(prop => {
      const p0 = cam.transform[prop], ev = t => FM.evalProp(p0, t);
      const kf = (p0 && Array.isArray(p0.kf)) ? p0.kf.map(clone) : [];
      const mk = (t, v) => ({ t: t, v: v, e: 'linear', sb: 1, split: 1 });
      gaps.forEach(g => {
        const left = ev(g[0] - 1e-6), right = ev(g[1] + 1e-6);
        kf.push(mk(g[0], left), mk(g[0], rest[prop]), mk(g[1], rest[prop]), mk(g[1], right));
      });
      const idx = kf.map((k, i) => i);
      idx.sort((x, y) => kf[x].t - kf[y].t || x - y);
      cam.transform[prop] = { kf: idx.map(i => kf[i]) };
    });
  }
  function riderPlan(R, map, m, o) {
    o = o || {};
    const caps = (R.riders || []).map(id => map.get(id)).filter(l => isCaptionTrack(l) && !(l.sm && l.sm.stay));
    const cams = (R.fullOnly || []).map(id => map.get(id)).filter(l => l && l.type === 'camera' && !(l.sm && l.sm.stay));
    const capJobs = caps.map(t => ({ t: t, r: captionRider(R, t, m) }));
    const volLayers = R.unlinked ? [] : Object.keys(R.units).map(id => map.get(id)).filter(l => l && R.units[l.id].kind === 'audio' && l.sm && l.sm.stay && l.sm.rideVol && !l.sm.twin);
    const camJobs = [], asks = [];
    cams.forEach(cm => { const r = cameraRider(R, cm, m, R.anyway); if (r.ask) asks.push('camera'); camJobs.push({ cam: cm, r: r }); });
    const keyed = cams.some(cm => (FM.timedLists ? FM.timedLists(cm) : FM.animatedProps(cm)).some(pp => pp.kf.length));
    const dropped = capJobs.reduce((a, j) => a + j.r.dropped, 0);
    return {
      asks: asks, dropped: dropped, moves: keyed,
      attach(plan) {
        loopRider(plan, m);
        if (camJobs.some(j => j.r.gaps && j.r.gaps.length && j.cam.transform.z != null && (FM.isAnimated(j.cam.transform.z) || FM.evalProp(j.cam.transform.z, 0) !== 0))) { plan.refuse = 'cameraRest'; plan.refuseOpts = {}; }
        asks.forEach(a => { plan.asks = (plan.asks || []).concat([{ kind: 'camera' }]); });
        if (dropped) plan.counts.cuesDropped = (plan.counts.cuesDropped || 0) + dropped;
        if (keyed) plan.counts.camera = (plan.counts.camera || 0) + 1;
        if (volLayers.length) plan.writes.push(() => volLayers.forEach(l => S.riderKeys([l.volume, l.transform && l.transform.opacity].filter(p => p && Array.isArray(p.kf)), m)));
        plan.writes.push(() => {
          capJobs.forEach(j => {
            const t = j.t, r = j.r;
            S.riderKeys(t, m);
            t.captions = r.cues; t.start = r.start; t.duration = r.duration;
            if (r.extended && FM.shiftLayerFxClock) FM.shiftLayerFxClock(t, -r.extended);
          });
          camJobs.forEach(j => {
            S.riderKeys(j.cam, m);
            if (j.r.window) { j.cam.start = j.r.window.start; j.cam.duration = j.r.window.duration; }
            if (j.r.gaps && j.r.gaps.length) restPairs(j.cam, j.r.gaps);
          });
        });
      }
    };
  }
  S._riderPlan = riderPlan;
  function loopRider(plan, m) {
    const P = FM.scene.project;
    if (!(P.loopIn != null && P.loopOut != null)) return;
    const a = P.loopIn, b = P.loopOut;
    if (m.translation) {
      const pa = m.find(a, false), pb = m.find(b, true);
      if (pa !== pb) { plan.counts.loopCleared = 1; plan.writes.push(() => { P.loopIn = null; P.loopOut = null; }); return; }
    }
    const na = m.R(a), nb = Math.max(na + 0.01, m.L(b));
    plan.writes.push(() => { P.loopIn = na; P.loopOut = nb; });
  }
  const opacityOf = l => l && l.transform && isAnim(l.transform.opacity) ? l.transform.opacity : null;
  function stripOwned(l, lo, hi, mode) {
    const op = opacityOf(l); if (!op) return false;
    const keys = op.kf.slice().sort((a, b) => a.t - b.t), own = keys.filter(k => k.t >= lo && k.t <= hi), rest = keys.filter(k => !(k.t >= lo && k.t <= hi));
    if (!own.length) return false;
    if (rest.length) op.kf = rest; else l.transform.opacity = (mode === 'in' ? own[own.length - 1] : own[0]).v;
    return true;
  }
  S._stripOwned = stripOwned;
  S.planDelete = function (R, id) {
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], p = R.main[i - 1] || null, n = R.main[i + 1] || null, L = map.get(c.id);
    const plan = newPlan('Delete clip');
    let a = c.start, b = n ? n.start : c.end;
    let dt = -(b - a);
    if (p && c.seam && c.seam.kind === 'blend') {
      const own = blendOwner(p, c, map);
      if (own === L) { if (n) dt = p.end - n.start; plan.counts.fade = 1; }
      else {
        const pl = map.get(p.id), nl = n ? map.get(n.id) : null, amt = c.seam.amt;
        const stays = !!(nl && FM.scene.layers.indexOf(pl) < FM.scene.layers.indexOf(nl) && amt <= Math.min(+pl.duration || 0, +nl.duration || 0) / 2 + 1e-9);
        if (!stays) {
          if (n) dt = p.end - n.start;
          plan.counts.xfade = 1;
          plan.writes.push(() => { stripOwned(pl, c.start - R.eps, p.end + R.eps, 'out'); });
        }
      }
    }
    const removes = [c.id].concat(R.followers[c.id] || []);
    removes.forEach(x => { unitLayers(x, map).forEach(l => plan.removes.add(l.id)); plan.touched.add(x); });
    plan.counts.followers = (R.followers[c.id] || []).filter(x => !S.isTwinOf(map.get(x), L, R.eps)).length;
    if (!R.main.some(e => !e.slot && e.id !== c.id)) {
      FM.scene.layers.forEach(l => {
        if (l && l.sm && l.sm.look === true && !l.locked && !plan.removes.has(l.id)) { plan.removes.add(l.id); plan.touched.add(l.id); plan.counts.look = 1; return; }
        if (l && l.id === R.bg && !l.locked && !plan.removes.has(l.id)) { plan.removes.add(l.id); plan.touched.add(l.id); plan.counts.bg = 1; return; }
        if (!l || !(l.type === 'adjustment' || S.isFxl(l)) || !(l.sm && l.sm.whole === true) || l.locked || plan.removes.has(l.id)) return;
        const s0 = +l.start || 0, e0 = s0 + (+l.duration || 0), ws = l.sm.wholeStart, we = l.sm.wholeEnd;
        if (typeof ws === 'number' && typeof we === 'number' && (Math.abs(s0 - ws) > R.eps || Math.abs(e0 - we) > R.eps)) return;
        plan.removes.add(l.id); plan.touched.add(l.id); plan.counts.followers++;
      });
    }
    const ca = ((plan.counts.fade || plan.counts.xfade) && n) ? p.end : a;
    const ml = MINLEN(), len = b - ca;
    const rd = riderPlan(R, map, tmCut(ca, b)), mcut = tmCut(ca, b);
    const cut = R.unlinked ? [] : Object.keys(R.units).filter(uid => {
      const u = R.units[uid], l = map.get(uid);
      if (!l || !u.long || u.kind === 'captions' || u.kind === 'fullOnly' || u.kind === 'block' || u.kind === 'main') return false;
      if (R.tail.indexOf(uid) >= 0 || (l.sm && l.sm.stay) || l.type === 'group') return false;
      const s = +l.start || 0, e = s + (+l.duration || 0);
      return e > ca + 1e-9 && s < b - 1e-9;
    });
    for (let k = 0; k < cut.length; k++) {
      const l = map.get(cut[k]), s = +l.start || 0, e = s + (+l.duration || 0);
      const keyed = S.keyCount(l) > 0 || (FM.isAnimated && FM.isAnimated(l.speed));
      const media = l.type === 'video';
      if (s >= ca - 1e-9) {
        if (e - b < ml - SLACK) return refusePlan('cutShort', { name: S.itemWord(l, R) });
        plan.keyless.add(l.id); addLand(plan, l.id, ca);
        plan.writes.push(() => {
          const r = media ? FM.trimClipEdge(l, 'head', b - s, srcDurOf(l)) : null;
          if (keyed) S.riderKeys(l, mcut, { fromCut: true });
          if (media) { l.duration = r.duration; l.trimStart = r.trimStart; FM.shiftLayerFxClock(l, r.fxShift); }
          else { l.duration = Math.max(ml, e - b); FM.shiftLayerFxClock(l, b - s); }
        });
      } else if (e <= b + 1e-9) {
        if (ca - s < ml - SLACK) return refusePlan('cutShort', { name: S.itemWord(l, R) });
        plan.touched.add(l.id);
        plan.writes.push(() => { if (keyed) S.riderKeys(l, mcut); l.duration = Math.max(ml, ca - s); });
      } else if (!media) {
        plan.touched.add(l.id);
        plan.writes.push(() => { if (keyed) S.riderKeys(l, mcut); l.duration = Math.max(ml, l.duration - len); });
      } else {
        if (ca - s < ml - SLACK || e - b < ml - SLACK) return refusePlan('cutShort', { name: S.itemWord(l, R) });
        plan.touched.add(l.id);
        plan.pre.push(async () => {
          const t0 = FM.time; FM.time = ca;
          try { await FM.splitLayer(l.id); } finally { if (!gone()) FM.time = t0; }
          const B = FM.scene.layers.find(x => x !== l && x.splitOf && x.splitOf === l.splitOf && Math.abs((+x.start || 0) - ca) < 1e-6);
          if (!B) throw new Error('the cut item did not split');
          const r = FM.trimClipEdge(B, 'head', len, srcDurOf(B));
          B.duration = r.duration; B.trimStart = r.trimStart; FM.shiftLayerFxClock(B, r.fxShift);
          if (keyed) S.riderKeys(B, mcut, { fromCut: true });
          S.setFlag(B, 'stay', true); S.setFlag(l, 'stay', true);
          plan.resized.add(B.id);
        });
      }
      plan.resized.add(l.id);
      plan.counts.cut = (plan.counts.cut || 0) + 1;
    }
    const prevEnd = p ? p.end : null;
    const landFirst = !!(p && (isFloatJoin(R, i) || plan.counts.fade || plan.counts.xfade));
    const rp = ripple(plan, R, i + 1, dt, new Set([c.id]), prevEnd, landFirst);
    const lastClipIdx = (() => { for (let k = R.main.length - 1; k >= 0; k--) if (!R.main[k].slot && k !== i) return k; return -1; })();
    const newEnd = lastClipIdx > i ? (rp.end != null ? rp.end : R.main[lastClipIdx].end + (rp.last == null ? dt : rp.last)) : (lastClipIdx >= 0 ? R.main[lastClipIdx].end : a);
    tailMove(plan, R, newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = n ? a : Math.max(0, newEnd);
    plan.selectNone = true;
    const nf = plan.counts.followers;
    plan.say = nf ? line('deletedWith', nf) : null;
    plan.live = nf ? null : line('deleted');
    if (plan.counts.look) { plan.say = (plan.say || line('deleted')) + ' · ' + line('lookWent'); plan.live = null; }
    if (plan.counts.bg) { plan.say = (plan.say || line('deleted')) + ' · ' + line('bgWent'); plan.live = null; }
    if (plan.counts.cut) plan.say = (plan.say || line('deleted')) + ' · ' + line('keptRunsOn', plan.counts.cut);
    if (plan.counts.fade) plan.say = (plan.say || line('deleted')) + ' · ' + line('fadeWent');
    if (plan.counts.xfade) plan.say = (plan.say || line('deleted')) + ' · ' + line('crossfadeRemoved');
    plan.sayUndo = !!plan.say;
    return plan;
  };
  S.planTrimTail = function (R, id, newDur, o) {
    o = o || {};
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], n = R.main[i + 1] || null, L = map.get(c.id), ml = MINLEN();
    if (L.type === 'group') return refusePlan('trimBlock');
    const d0 = +L.duration || 0;
    if (newDur < d0 - 1e-9 && d0 < ml - SLACK) return refusePlan('alreadyShort');
    if (newDur < ml - SLACK) return refusePlan(o.key ? 'trimEdge' : 'alreadyShort');
    if (n && n.seam && n.seam.kind === 'blend') {
      if (newDur < 2 * n.seam.amt - SLACK) return refusePlan('fadesNext');
    }
    if (i > 0 && c.seam && c.seam.kind === 'blend' && newDur < 2 * c.seam.amt - SLACK) return refusePlan('fadesBefore');
    const r = FM.trimClipEdge(L, 'tail', newDur - d0, srcDurOf(L));
    if (o.typed && Math.abs(r.duration - newDur) > 1 / fps()) return refusePlan(newDur > d0 ? 'shortSource' : 'nothingMore');
    const dt = r.duration - d0;
    if (Math.abs(dt) < 1e-9) return refusePlan(newDur > d0 ? 'shortSource' : 'nothingMore');
    const rd = riderPlan(R, map, tmShift(c.start + d0, dt));
    const plan = newPlan('Trim clip'); plan.touched.add(c.id);
    const twins = twinsOf(R, c, map), twinIds = new Set(twins.map(t => t.id));
    plan.writes.push(() => {
      [L].concat(twins).forEach(x => { x.duration = r.duration; if (x.type === 'video') x.trimStart = r.trimStart; });
    });
    if (n && n.seam && n.seam.kind === 'blend' && blendOwner(c, n, map) === L) plan.writes.push(() => { const op = opacityOf(L); if (op) riderKeysProp(op, tmShift(n.start - R.eps, dt)); });
    twins.forEach(t => plan.touched.add(t.id));
    const newEnd = c.start + r.duration;
    (R.followers[c.id] || []).forEach(fid => {
      if (twinIds.has(fid)) return;
      const f = map.get(fid), u = R.units[fid]; if (!f) return;
      const fs = +f.start || 0, fd = +f.duration || 0;
      if (dt < 0 && fs >= newEnd - R.eps) {
        const s2 = Math.max(c.start, newEnd - fd);
        addLand(plan, fid, s2);
        if (u && u.kind === 'effect' && fs + fd <= c.end + 1e-9) plan.writes.push(() => { f.duration = Math.max(ml, Math.min(fd, newEnd - s2)); });
      } else if (dt < 0 && u && u.kind === 'effect' && fs + fd <= c.end + 1e-9 && fs + fd > newEnd + 1e-9) {
        plan.touched.add(fid); plan.writes.push(() => { f.duration = Math.max(ml, newEnd - fs); });
      } else if (dt < 0 && u && u.kind === 'captions' && fs + fd > newEnd + 1e-9) {
        plan.touched.add(fid); plan.writes.push(() => { f.duration = Math.max(ml, newEnd - fs); });
      }
    });
    const rp = ripple(plan, R, i + 1, dt, new Set([c.id].concat(twins.map(t => t.id))), newEnd, false);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.live = line('trimmed', S.itemWord(L, R));
    plan.pulse = [c.id];
    return plan;
  };
  S.planTrimHead = function (R, id, h, o) {
    o = o || {};
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], p = R.main[i - 1] || null, L = map.get(c.id), ml = MINLEN();
    if (L.type === 'group') return refusePlan('trimBlock');
    const d0 = +L.duration || 0;
    if (h > 0 && d0 < ml - SLACK) return refusePlan('alreadyShort');
    if (d0 - h < ml - SLACK) return refusePlan(o.key ? 'trimEdge' : 'alreadyShort');
    if (p && c.seam && c.seam.kind === 'blend') {
      if (d0 - h < 2 * c.seam.amt - SLACK) return refusePlan('fadesBefore');
    }
    const nx = R.main[i + 1] || null;
    if (nx && nx.seam && nx.seam.kind === 'blend' && d0 - h < 2 * nx.seam.amt - SLACK) return refusePlan('fadesNext');
    const r = FM.trimClipEdge(L, 'head', h, srcDurOf(L));
    const Lnd = r.landed;
    if (o.typed && Math.abs(Lnd - h) > 1 / fps()) return refusePlan(h < 0 ? 'videoStart' : 'nothingMore');
    if (Math.abs(Lnd) < 1e-9) return refusePlan(h < 0 ? 'videoStart' : 'nothingMore');
    const rd = riderPlan(R, map, Lnd > 0 ? tmCut(c.start, c.start + Lnd) : tmShift(c.start, -Lnd));
    const plan = newPlan('Trim clip'); plan.touched.add(c.id);
    const twins = twinsOf(R, c, map), twinIds = new Set(twins.map(t => t.id));
    const ownedHead = (p && c.seam && c.seam.kind === 'blend' && blendOwner(p, c, map) === L && opacityOf(L)) ? opacityOf(L).kf.filter(k => k.t <= p.end + R.eps) : [];
    plan.writes.push(() => {
      [L].concat(twins).forEach(x => {
        x.duration = r.duration; if (x.type === 'video') x.trimStart = r.trimStart;
        FM.shiftLayerFxClock(x, r.fxShift); S.shiftKeys(x, -Lnd);
      });
      ownedHead.forEach(k => { k.t += Lnd; });
    });
    twins.forEach(t => plan.touched.add(t.id));
    const newEnd = c.start + r.duration;
    (R.followers[c.id] || []).forEach(fid => {
      if (twinIds.has(fid)) return;
      const f = map.get(fid), u = R.units[fid]; if (!f) return;
      const fs = +f.start || 0, fd = +f.duration || 0;
      const s2 = Math.max(c.start, fs - Lnd);
      addLand(plan, fid, s2);
      if (u && (u.kind === 'effect' || u.kind === 'captions') && fs + fd <= c.end + 1e-9 && s2 + fd > newEnd + 1e-9) plan.writes.push(() => { f.duration = Math.max(ml, newEnd - s2); });
    });
    const rp = ripple(plan, R, i + 1, -Lnd, new Set([c.id].concat(twins.map(t => t.id))), newEnd, false);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = c.start;
    plan.live = line('trimmed', S.itemWord(L, R));
    plan.pulse = [c.id];
    return plan;
  };
  S.planSplit = function (R, id, t) {
    const map = byIdMap(), L = map.get(id);
    if (!L) return refusePlan('gone');
    const u = R.units[id];
    if ((u && u.kind === 'block') || ['video', 'image', 'text', 'shape'].indexOf(L.type) < 0) return refusePlan('splitBlock');
    t = FM.snapFrame ? FM.snapFrame(t) : t;
    const s = +L.start || 0, e = s + (+L.duration || 0), ml = MINLEN();
    if (t < s || t >= e) return refusePlan('splitOff');
    if (t - s < ml - SLACK || e - t < ml - SLACK) return refusePlan('splitEdge');
    const i = mainIdx(R, id);
    if (inFade(R, i, s, e, t)) return refusePlan('splitFade');
    const plan = newPlan('Split'); plan.arranges = false; plan.adopts = false;
    const twins = i >= 0 ? twinsOf(R, R.main[i], map) : [playingCopyOf(L)].filter(c => c && t > (+c.start || 0) && t < (+c.start || 0) + (+c.duration || 0));
    plan.touched.add(id); twins.forEach(x => plan.touched.add(x.id));
    plan.pre.push(async () => { plan.selectId = (await cutThrough(plan, L, twins, t))[0].id; });
    plan.live = line('split');
    return plan;
  };
  S.planSeam = function (R, entryId) {
    const map = byIdMap(), j = R.main.findIndex(e => e.id === entryId);
    if (j < 0) return refusePlan('gone');
    const e = R.main[j], sm = e.seam;
    if (!sm || (sm.kind !== 'gap' && sm.kind !== 'overlap') || sm.covered) return refusePlan('noSeam');
    const dt = sm.kind === 'gap' ? -sm.amt : sm.amt;
    const prevEnd = j > 0 ? R.main[j - 1].end : 0;
    const rd = riderPlan(R, map, sm.kind === 'gap' ? tmCut(prevEnd, e.start) : tmShift(e.start, dt));
    const plan = newPlan(sm.kind === 'gap' ? 'Close gap' : 'Fix overlap');
    const rp = ripple(plan, R, j, dt, new Set(), prevEnd, true);
    tailMove(plan, R, rp.end != null ? rp.end : R.trackEnd + (rp.last == null ? dt : rp.last), map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    const t = FM.time || 0, lo = Math.min(prevEnd, e.start), hi = Math.max(prevEnd, e.start);
    if (t > lo && t < hi) plan.time = prevEnd;
    plan.live = line(sm.kind === 'gap' ? 'gapClosed' : 'overlapFixed');
    return plan;
  };
  S.planDuplicate = function (R, id) {
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], p = R.main[i - 1] || null, n = R.main[i + 1] || null, L = map.get(c.id);
    if (L.type === 'group') return refusePlan('splitBlock');
    const len = +L.duration || 0, target = (+L.start || 0) + len;
    const rd = riderPlan(R, map, tmShift(target, len));
    const plan = newPlan('Duplicate clip'); plan.touched.add(c.id);
    const fadeInOwned = !!(p && c.seam && c.seam.kind === 'blend' && blendOwner(p, c, map) === L), fadeOutOwned = !!(n && n.seam && n.seam.kind === 'blend' && blendOwner(c, n, map) === L);
    if (fadeOutOwned) plan.writes.push(() => { stripOwned(L, n.start - R.eps, c.end + R.eps, 'out'); });
    const twins = twinsOf(R, c, map);
    plan.pre.push(async () => {
      const dupId = await FM.duplicateLayer(L.id, false, { noSave: true });
      const dup = dupId && FM.layerById(FM.scene, dupId);
      if (!dup) throw new Error('duplicate refused');
      plan.mints = true; plan.copies.push([L.id, dupId]);
      S.setFlag(dup, 'main', true);
      const behind = (Array.isArray(L.effects) ? L.effects : []).filter(S.isBgFill)[0];
      if (behind && bgFillOn(dup, behind.params.blur)) { const f = dup.effects[dup.effects.length - 1]; f.params = JSON.parse(JSON.stringify(behind.params)); if (behind.enabled === false) f.enabled = false; }
      const d = target - (+dup.start || 0); dup.start = target; S.shiftKeys(dup, d);
      if (fadeInOwned) stripOwned(dup, c.start - R.eps + d, p.end + R.eps + d, 'in');
      for (const t of twins) {
        const tid = await FM.duplicateLayer(t.id, true, { noSave: true });
        const td = tid && FM.layerById(FM.scene, tid);
        if (!td) continue;
        plan.copies.push([t.id, tid]);
        const dd = target - (+td.start || 0); td.start = target; S.shiftKeys(td, dd);
        if (td.karaokeOf === L.id) td.karaokeOf = dupId;
      }
      plan.selectId = dupId;
    });
    const rp = ripple(plan, R, i + 1, len, new Set(), target + len, false);
    tailMove(plan, R, rp.end != null ? rp.end : target + len, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = target;
    plan.live = line('duplicated');
    return plan;
  };
  function removeLayers(ids) {
    ids.forEach(id => { try { if (FM.cancelGesturesOn) FM.cancelGesturesOn(id); } catch (e) {} try { if (FM.teardownLayerPlayback) FM.teardownLayerPlayback(id); } catch (e) {} });
    FM.scene.layers = FM.scene.layers.filter(l => !ids.has(l.id));
    if (FM.restartAudioIfPlaying) FM.restartAudioIfPlaying();
  }
  S._applyPlan = function (plan) { return applyPlan(plan); };
  async function applyPlan(plan) {
    for (const op of plan.pre) { await op(plan); stays(); }
    const map = byIdMap();
    plan.writes.forEach(w => w(map));
    const done = new Set();
    new Set([...plan.moves.keys(), ...plan.lands.keys()]).forEach(id => {
      if (plan.removes.has(id)) return;
      const head = map.get(id); if (!head) return;
      const land = plan.lands.has(id) ? plan.lands.get(id) : null;
      const d = land != null ? land - (+head.start || 0) : plan.moves.get(id);
      if (!d && land == null) return;
      unitLayers(id, map).forEach(l => {
        if (done.has(l.id)) return; done.add(l.id);
        if (l === head && land != null) l.start = land; else l.start = (+l.start || 0) + d;
        if (d && !plan.keyless.has(l.id)) S.shiftKeys(l, d);
      });
    });
    if (plan.removes.size) removeLayers(plan.removes);
    plan.post.forEach(f => f(map));
  }
  let batch = 0;
  function beginEdit() {
    const pre = JSON.stringify({ project: FM.scene.project, layers: FM.scene.layers }, FM.jsonReplacer);
    batch = FM.history.mute(); from = FM.startedIn ? FM.startedIn() : null;
    return pre;
  }
  let from = null;
  const gone = () => S.running && !!FM.stillIn && !FM.stillIn(from), stays = () => { if (gone()) throw new Error('the project was left'); };
  function restorePreEdit(pre) {
    if (gone()) return;
    const s = JSON.parse(pre), was = FM.scene.selectedId;
    FM.scene.project = s.project; FM.scene.layers = s.layers;
    if (FM.history._afterExternalChange) FM.history._afterExternalChange(was, { pause: false });
    FM.refreshAll();
    if (FM.storage && FM.storage.autosave) FM.storage.autosave();
  }
  function undoOutside(plan, why) {
    const fs = (plan && plan.unmount) || [];
    fs.forEach(f => { try { f(why); } catch (e) {} });
  }
  S.roReason = function () {
    const C = FM.collab;
    if (!C || !C.readOnly || !C.readOnly()) return '';
    const r = C.myRole ? C.myRole() : '';
    return r === 'viewer' ? 'view' : r === 'commenter' ? 'comment' : 'outbox';
  };
  S.arrangeGate = function () {
    const C = FM.collab;
    if (!C || !C.othersCanEdit || !C.othersCanEdit()) return '';
    const s = C.session;
    if (!s || !C.active) return 'offline';
    if (s.online === false) return 'offline';
    return 'live';
  };
  S.newerSchema = function () { const P = FM.scene && FM.scene.project; return !!(P && P.sm && typeof P.sm.v === 'number' && P.sm.v > FM.SM_V); };
  S.blockers = function (plan) {
    const PZ = FM.collab && FM.collab.presence;
    if (!PZ || !PZ.heldByOther || !(FM.collab.active)) return null;
    const ids = Array.from(plan.touched);
    for (let k = 0; k < ids.length; k++) { const h = PZ.heldByOther(ids[k]); if (h) return { id: ids[k], name: (PZ.holderName && PZ.holderName(ids[k])) || '' }; }
    return null;
  };
  function lockedOf(plan, map) {
    const out = [];
    plan.touched.forEach(id => { if (unitLayers(id, map).some(l => l.locked)) out.push(id); });
    return out;
  }
  function lockedLine(ids, R, map) {
    if (ids.length > 1) return R && ids.every(id => R.isMain(id)) ? line('lockedClips', ids.length) : line('lockedItems', ids.length);
    const id = ids[0], u = R && R.units[id], l = map.get(id);
    if (R && R.isMain(id)) return line('lockedClip');
    if (u && u.kind === 'audio') return S.isSong(l, u) ? line('lockedMusic') : line('lockedSound');
    if (u && (u.kind === 'text' || u.kind === 'captions')) return line('lockedText');
    if (u && u.kind === 'block') return line('lockedBlock');
    return l ? line('lockedClip') : line('lockedItems', 1);
  }
  S.liveInfo = function () {
    const C = FM.collab, s = C && C.session, H = s && s.host;
    const here = (s && s.isOwner && H && H.members) ? Object.keys(H.members).filter(m => m !== H.ownerMid && H.members[m] && H.members[m].role === 'editor').map(m => ({ mid: m, name: H.members[m].name || '' })) : [];
    const away = (s && s.isOwner && C.ui && C.ui.offlineEditors) ? C.ui.offlineEditors() : [];
    return { here: here, away: away };
  };
  S.makeViewer = async function (who) {
    const C = FM.collab, U = C && C.ui, PZ = C && C.presence;
    if (!U || !U.setMemberRole || !who) return false;
    const name = S.nameWord(who.name || ''), busy = PZ && PZ.busyWith ? PZ.busyWith(who.mid) : null;
    if (busy && FM.ask) {
      const yes = await FM.ask({ title: name + ' is ' + (busy === 'editing' ? 'editing' : busy) + ' · make ' + name + ' a Viewer anyway?', message: name + '’s unsent change will be undone.', ok: 'Make Viewer', cancel: 'Not now' });
      if (!yes) return false;
    }
    if (!U.setMemberRole(who.mid, 'viewer')) return false;
    S.say(line('madeViewer', name));
    return true;
  };
  S.arrangeAnyway = async function (away) {
    const C = FM.collab, U = C && C.ui;
    if (!U || !U.waiveOffline || !FM.ask) return false;
    const name = away && away.length === 1 ? S.nameWord(away[0].name) : 'they';
    const yes = await FM.ask({ title: 'Arrange anyway?', message: 'Anything ' + (away && away.length === 1 ? name : 'they') + ' changed offline may land in the wrong place.', ok: 'Arrange anyway', cancel: 'Not now' });
    if (!yes) return false;
    U.waiveOffline(away ? away.map(a => a.rid) : null);
    S.say(line('waivedSaid'));
    return true;
  };
  function refuse(kind, o, R) {
    o = o || {};
    const full = { label: line('openFull'), fn: () => { if (FM.editor && FM.editor.request) FM.editor.request('full', { hop: true }); } };
    let text = '', buttons = [], long = false;
    switch (kind) {
      case 'cantAdd': text = line('cantAdd', o.failed || []); long = true; break;
      case 'locked': text = lockedLine(o.ids || [], R, byIdMap()); if (o.retry) buttons = [{ label: line('doAnyway'), fn: o.retry }]; break;
      case 'live': {
        const C = FM.collab, s = C && C.session;
        if (s && !s.isOwner) { text = line('liveGuest'); buttons = [full]; break; }
        const info = S.liveInfo(), here = info.here, away = info.away;
        const menu = items => at => { if (FM.contextMenu) FM.contextMenu.show(Math.min(at.left, window.innerWidth - 200), at.top - 4, items, { above: true }); };
        const whoMenu = menu([{ label: line('whoCanEdit'), action: () => { if (C.ui && C.ui.openPeople) C.ui.openPeople(); } }, { label: line('openFull'), action: full.fn }]);
        if (here.length) {
          text = here.length === 1 ? line('liveOwner1', S.nameWord(here[0].name)) : line('liveOwnerN', Math.max(2, here.length));
          buttons = [{ label: line('optionsMore'), fn: here.length === 1 ? menu([{ label: line('makeViewer', here[0].name ? S.nameWord(here[0].name) : ''), action: () => S.makeViewer(here[0]) }, { label: line('openFull'), action: full.fn }]) : whoMenu }];
        } else if (away.length) {
          text = away.length === 1 ? line('awayOwner1', S.nameWord(away[0].name)) : line('awayOwnerN', Math.max(2, away.length));
          buttons = away.length === 1 ? [{ label: line('arrangeAnyway'), fn: () => S.arrangeAnyway(away) }] : [{ label: line('optionsMore'), fn: menu([{ label: line('arrangeAnyway'), action: () => S.arrangeAnyway(away) }, { label: line('whoCanEdit'), action: () => { if (C.ui && C.ui.openPeople) C.ui.openPeople(); } }, { label: line('openFull'), action: full.fn }]) }];
        } else { text = line('liveOwnerN', 2); buttons = [full]; }
        break;
      }
      case 'offline': {
        const copy = !!(FM.collab && FM.collab.isLinkedCopy && FM.collab.isLinkedCopy());
        text = copy ? line('offlineCopy') : line('offlineOwner');
        if (copy && FM.collab.ui && FM.collab.ui.leaveKeep) buttons = [{ label: line((window.matchMedia && window.matchMedia('(max-width: 700px)').matches) ? 'makeMineShort' : 'makeMine'), fn: () => FM.collab.ui.leaveKeep() }];
        break;
      }
      case 'view': text = line('view'); break;
      case 'comment': text = line('comment'); break;
      case 'outbox': text = line('outbox'); break;
      case 'newer': text = line('newer'); break;
      case 'waiting': text = line('waiting'); break;
      case 'busy': text = line('busy', o.name ? S.nameWord(o.name) : '', o.id ? S.itemWord(byIdMap().get(o.id), R) : ''); break;
      case 'attached': text = line('attached', o.a, o.b); buttons = [full]; break;
      case 'slip': text = line('slip', o.via); buttons = [full]; break;
      case 'riders': text = line('ridersNext'); buttons = [full]; break;
      case 'camera': text = line('cameraNext'); buttons = [full]; break;
      case 'cutKeys': text = line('cutKeysNext', o.name); buttons = [full]; break;
      case 'fadeOwned': text = line('fadeOwned', o.a, o.b); buttons = [full]; break;
      case 'cutShort': text = line('cutShort', o.name); buttons = [full]; break;
      case 'insertFade': text = line('insertFade', o.a, o.b); break;
      case 'tplFade': text = line('tplFade', o.a, o.b); break;
      default: text = line(kind) || line('failed');
        if (kind === 'splitBlock' || kind === 'trimBlock' || kind === 'liftBlock' || kind === 'slotIntoRow' || kind === 'speedBlock' || kind === 'replaceBlock' || kind === 'replaceInGroup' || kind === 'cameraRest' || kind === 'quieterBlocked' || kind === 'soundFxFull') buttons = [full];
    }
    S.say(text, Object.assign({ buttons: buttons, refusal: kind, ids: o.ids }, long ? { ms: 10000, wrap: true } : {}));
    S.lastRefusal = kind;
    return false;
  }
  function musicTimedOf(plan, R, map) {
    const moved = id => (plan.moves.has(id) && Math.abs(plan.moves.get(id)) > 1e-9) || plan.lands.has(id);
    const texts = Object.keys(R.units).map(id => map.get(id)).filter(l => l && l.type === 'text' && !isCaptionTrack(l) && R.units[l.id] && moved(l.id)
      && !(l.sm && Object.keys(l.sm).length) && !l.parent && !(l.behaviors || []).length && !FM.scene.layers.some(x => refsOf(x).some(r => r.id === l.id)));
    if (!texts.length) return [];
    const sounds = Object.keys(R.units).map(id => map.get(id)).filter(l => l && R.units[l.id].kind === 'audio' && l.sm && l.sm.stay && !(l.sm.twin) && !S.isTwinOf(l, null, R.eps));
    const under = t => sounds.some(a => (+a.start || 0) <= (+t.start || 0) + 1e-9 && (+a.start || 0) + (+a.duration || 0) > (+t.start || 0) + 1e-9);
    const marks = (FM.scene.project.markers || []).map(m => m.t), half = 1 / fps();
    const byStart = texts.slice().sort((a, b) => a.start - b.start), out = new Set();
    byStart.forEach(t => { if (under(t) && marks.some(mt => Math.abs(mt - (+t.start || 0)) <= half)) out.add(t.id); });
    const cutAt = x => R.main.some(e => !e.slot && e.start > x.a + R.eps && e.start < x.b - R.eps);
    const all = Object.keys(R.units).map(id => map.get(id)).filter(l => l && l.type === 'text' && !isCaptionTrack(l) && !(l.sm && Object.keys(l.sm).length)).sort((a, b) => a.start - b.start);
    let run = [];
    const flush = () => { if (run.length >= 3 && cutAt({ a: run[0].start, b: run[run.length - 1].start + run[run.length - 1].duration }) && run.every(t => under(t))) run.forEach(t => { if (texts.indexOf(t) >= 0) out.add(t.id); }); run = []; };
    all.forEach(t => { const last = run[run.length - 1]; if (last && Math.abs((+t.start || 0) - ((+last.start || 0) + (+last.duration || 0))) <= 0.1) run.push(t); else { flush(); run = [t]; } });
    flush();
    return Array.from(out);
  }
  S._musicTimedOf = musicTimedOf;
  function ask(asks, retry, R) {
    const kinds = asks.map(a => a.kind === 'camera' ? 'camera' : a.via);
    const uniq = kinds.filter((v, i) => kinds.indexOf(v) === i);
    const text = uniq.map(v => line('slip', v)).join(' · ');
    const why = uniq.map(v => line('slipWhy', v)).join(' ');
    S.say(text, { buttons: [{ label: line('doAnyway'), fn: retry }, { label: line('whyMore'), fn: () => S.say(why, { buttons: [{ label: line('openFull'), fn: () => { if (FM.editor && FM.editor.request) FM.editor.request('full', { hop: true }); } }] }) }], refusal: 'ask' });
    S.lastRefusal = 'ask';
    return false;
  }
  S.nameWord = function (name) { const n = String(name || '').trim(); return n.length > 10 ? n.slice(0, 10) + '…' : (n || line('someone')); };
  S._refuse = refuse;
  S.running = false;
  S.queue = [];
  S.reading = 0;
  const seq = () => (FM.history && FM.history._commitSeq) ? FM.history._commitSeq() : 0;
  S.queueStep = function (kind) {
    if (S.queue.length >= 4) { S.say(line('wait')); return false; }
    S.queue.push({ kind: kind, seq: seq() + S.queue.filter(q => q.kind === 'edit').length });
    return false;
  };
  S.drain = function () {
    while (S.queue.length && !S.running) {
      if (FM.history && FM.history.isMuted && FM.history.isMuted()) { setTimeout(S.drain, 30); return; }
      if (FM.jobDepth && FM.jobDepth() > 0) { setTimeout(S.drain, 30); return; }
      const e = S.queue.shift();
      if (e.kind !== 'edit' && seq() - e.seq > 1) { S.say(line('skipped')); continue; }
      if (e.kind === 'edit') { S.edit.apply(null, e.args); return; }
      if (e.kind === 'undo') FM.history.undo(); else if (e.kind === 'redo') FM.history.redo();
    }
  };
  S.dragAt = null;
  S.edit = async function (label, makePlan, opts) {
    opts = opts || {};
    if (S.dragAt != null && opts.at0 == null) { opts = Object.assign({}, opts, { at0: +S.dragAt || 0 }); S.dragAt = null; }
    if (S.running) {
      if (S.queue.length < 4) S.queue.push({ kind: 'edit', args: [label, makePlan, opts], seq: seq() });
      else S.say(line('wait'));
      return false;
    }
    S.running = true; document.body.classList.add('sm-running');
    let muted = false;
    try {
      const ro = S.roReason(); if (ro) return refuse(ro);
      if (S.newerSchema()) return refuse('newer');
      const R = S.classify(FM.scene);
      R.anyway = !!opts.anyway;
      const plan = makePlan(R);
      if (!plan) return false;
      if (plan.refuse) return refuse(plan.refuse, plan.refuseOpts, R);
      if (opts.stayIds && opts.stayIds.length) {
        const stayMap = byIdMap();
        opts.stayIds.forEach(id => { plan.moves.delete(id); plan.lands.delete(id); const l = stayMap.get(id); if (l) plan.writes.push(() => { S.setFlag(l, 'stay', true); }); });
      } else if (plan.arranges && (plan.moves.size || plan.lands.size)) { plan.musicTimed = musicTimedOf(plan, R, byIdMap()); plan.rerun = () => S.edit(label, makePlan, Object.assign({}, opts, { stayIds: plan.musicTimed })); }
      if (plan.asks && plan.asks.length && !opts.anyway) return ask(plan.asks, () => S.edit(label, makePlan, Object.assign({}, opts, { anyway: true })), R);
      const gated = !!(plan.arranges || (plan.adopts && !R.adopted));
      if (gated) { const g = S.arrangeGate(); if (g) return refuse(g, {}, R); }
      if (gated && R.anomalies.some(a => a.kind === 'undecided')) return refuse('waiting', {}, R);
      const map = byIdMap();
      const lk = lockedOf(plan, map);
      if (lk.length && !opts.unlock) return refuse('locked', { ids: lk, retry: () => S.edit(label, makePlan, Object.assign({}, opts, { unlock: true })) }, R);
      const b = S.blockers(plan); if (b) return refuse('busy', b, R);
      if (FM.flushPendingCommit) FM.flushPendingCommit();
      if (FM.textEdit && FM.textEdit.flush) FM.textEdit.flush();
      if (FM.playing && FM.pause && !plan.plays) FM.pause();
      const pre = beginEdit(); muted = true;
      const sel0 = FM.scene.selectedId, sels0 = (FM.scene.selectedIds || []).slice();
      const ids0 = new Set(FM.scene.layers.map(l => l.id)), relock = new Set();
      const whole0 = S.wholeSpans();
      let ok = false, notes = [], adoptPaths = null;
      try {
        if (opts.unlock) lk.forEach(id => unitLayers(id, map).forEach(l => { if (l.locked) { l.locked = false; relock.add(l.id); } }));
        const RL = R.unlinked ? S.classify(FM.scene, { linked: true }) : R;
        if (!R.adopted && plan.adopts) adoptPaths = S.adopt(RL);
        if (gated) S.pinStrays(RL);
        const trPre = S.trPairs();
        S.noteWhens();
        const followed = S.followNow();
        await applyPlan(plan);
        S.followAnew(followed, plan.byHand);
        if (!R.adopted && !gated && !S.arrangeGate() && !R.anomalies.some(a => a.kind === 'undecided')) adoptPaths = keepRow(RL, ids0);
        if (plan.outAs) trPre.forEach((out, inc) => { if (out === plan.outAs[0]) trPre.set(inc, plan.outAs[1]); });
        if (plan.inAs && trPre.has(plan.inAs[0])) { trPre.set(plan.inAs[1], trPre.get(plan.inAs[0])); trPre.delete(plan.inAs[0]); }
        if (!plan.keepsTransitions) { const dropped = S.dropStaleTransitions(trPre); if (dropped) plan.counts.trDropped = dropped; }
        const R2 = S.classify(FM.scene);
        if (gated) { notes = S.fitTails(R2, plan, { anyway: !!opts.anyway }); pinTailsAfter(R2); refitTransparentGroups(R2); }
        else if (plan.refitGroups && plan.refitGroups.size) refitTransparentGroups(R2, plan.refitGroups);
        S.fitProjectLayers(R2, plan, whole0).notes.forEach(n => notes.push(n));
        markCuts(plan.touched);
        if (relock.size) relockAfter(relock, ids0, plan);
        ok = true;
      } catch (e) {
        if (FM.reportError && !gone()) { try { FM.reportError('Simple edit failed: ' + label, e); } catch (x) {} }
      } finally { FM.history.unmute(batch); muted = false; }
      if (gone()) { undoOutside(plan, 'failed'); return false; }
      if (!ok) { restorePreEdit(pre); undoOutside(plan, 'failed'); return refuse('failed'); }
      if (notes.broken && notes.broken.length && !opts.anyway) {
        restorePreEdit(pre); undoOutside(plan, 'ask');
        return ask(notes.broken.map(b => ({ kind: 'slip', via: b.via })), () => S.edit(label, makePlan, Object.assign({}, opts, { anyway: true })), R);
      }
      if (plan.selectNone) { FM.scene.selectedId = null; FM.scene.selectedIds = []; }
      else if (plan.selectId && FM.layerById(FM.scene, plan.selectId)) { FM.scene.selectedId = plan.selectId; FM.scene.selectedIds = [plan.selectId]; }
      else if (plan.keepSel && sel0 && FM.layerById(FM.scene, sel0)) { FM.scene.selectedId = sel0; FM.scene.selectedIds = sels0.filter(x => FM.layerById(FM.scene, x)); }
      else if (sel0 && FM.layerById(FM.scene, sel0)) { FM.scene.selectedId = sel0; FM.scene.selectedIds = [sel0]; }
      FM.refreshAll();
      if (plan.time != null && !FM.playing) { const P = FM.scene.project; FM.time = Math.max(0, Math.min(P.duration || 0, plan.time)); if (FM.seekVideosToTime) FM.seekVideosToTime(); if (FM.requestRender) FM.requestRender(); if (FM.timeline && FM.timeline.updatePlayhead) FM.timeline.updatePlayhead(); if (FM.updateReadout) FM.updateReadout(); }
      const meta = adoptPaths ? { label: label, ed: 's', arr: gated, adopt: adoptPaths } : { label: label, ed: 's', arr: gated };
      if (opts.at0 != null) meta.at = [opts.at0, FM.time || 0];
      FM.history.commit(meta);
      if (plan.mints && FM.storage && FM.storage.save) FM.storage.save();
      if (FM.textEdit && FM.textEdit.resync) FM.textEdit.resync();
      if (plan.after) { try { plan.after(); } catch (e) {} }
      speakDone(plan, notes);
      return true;
    } finally {
      if (muted) FM.history.unmute(batch);
      S.running = false; document.body.classList.remove('sm-running');
      S.drain();
    }
  };
  function relockAfter(relock, ids0, plan) {
    const lin = new Set();
    FM.scene.layers.forEach(l => { if (relock.has(l.id) && l.splitOf) lin.add(l.splitOf); });
    const copyOf = new Set((plan.copies || []).filter(pr => relock.has(pr[0])).map(pr => pr[1]));
    FM.scene.layers.forEach(l => {
      if (relock.has(l.id) || copyOf.has(l.id) || (!ids0.has(l.id) && l.splitOf && lin.has(l.splitOf))) l.locked = true;
    });
  }
  function pinTailsAfter(R2) {
    const map = byIdMap();
    (S._pinnedNow || []).forEach(id => {
      const l = map.get(id), u = R2.units[id];
      if (!l || !(l.sm && l.sm.stay) || l.sm.tail || !tailOk(l, u)) return;
      if (Math.abs((+l.start || 0) + (+l.duration || 0) - R2.trackEnd) <= R2.eps) setTail(l, R2.trackEnd);
    });
    S._pinnedNow = [];
  }
  function speakDone(plan, notes) {
    let text = plan.say, live = plan.live;
    const extra = [];
    if (plan.counts.cuesDropped) extra.push(line('cuesShort', plan.counts.cuesDropped));
    if (plan.counts.camera) extra.push(line('cameraMoves'));
    if (plan.counts.loopCleared) extra.push(line('loopCleared'));
    if (plan.counts.trDropped) extra.push(line('trDropped', plan.counts.trDropped));
    if (extra.length) { text = (text || live || '') + ' · ' + extra.join(' · '); }
    if (notes && notes.length) text = (text || live || '') + ' · ' + notes.join(' · ');
    if (plan.musicTimed && plan.musicTimed.length) {
      const n = plan.musicTimed.length, ids = plan.musicTimed.slice();
      S.say((text || live || line('moved0')) + ' · ' + line('movedTexts', n), { buttons: [{ label: line('keepOnMusic'), fn: () => { FM.history.undo(); plan.rerun(); } }, { label: line('undo'), fn: () => FM.history.undo() }] });
      return;
    }
    if (text) S.say(text, Object.assign({ buttons: plan.sayUndo ? [{ label: line('undo'), fn: () => FM.history.undo() }] : [] }, plan.sayLong ? { ms: 10000, wrap: true } : {}));
    else if (live) S.say(live, { live: true, pulse: plan.pulse });
  }
  S.cmd = {
    del(id) { return S.edit('Delete clip', R => S.planDelete(R, id)); },
    trimTail(id, t, o) { t = t == null ? FM.time : t; return S.edit('Trim clip', R => { const L = FM.layerById(FM.scene, id); return L ? S.planTrimTail(R, id, t - (+L.start || 0), o || { key: true }) : refusePlan('gone'); }); },
    trimHead(id, t, o) { t = t == null ? FM.time : t; return S.edit('Trim clip', R => { const L = FM.layerById(FM.scene, id); return L ? S.planTrimHead(R, id, t - (+L.start || 0), o || { key: true }) : refusePlan('gone'); }); },
    split(id, t) { t = t == null ? FM.time : t; return S.edit('Split', R => { const target = id || (S.mainAtTime(R, t) || {}).id; return target ? S.planSplit(R, target, t) : refusePlan('noClipHere'); }); },
    closeSeam(entryId) { return S.edit('Close gap', R => S.planSeam(R, entryId)); },
    duplicate(id) { return S.edit('Duplicate clip', R => S.planDuplicate(R, id)); },
    transition(id, type, d) { return S.edit('Transition', R => S.planTransition(R, id, type, d)); },
    transitionAll(id) { return S.edit('Transition on every cut', R => S.planTransitionAll(R, id)); },
    turnTransition(id) { return S.edit('Turn into a transition', R => S.planTurnIntoTransition(R, id)); }
  };
  S.insertAt = function (layer, slot) {
    const keep = FM.clampAddAt();
    FM.addAt = Math.max(0, Math.min(slot, FM.scene.layers.length));
    FM.insertLayer(layer);
    FM.addAt = keep + (FM.addAt <= keep ? 1 : 0);
    FM.clampAddAt();
    return layer;
  };
  const overlaps = (a, s, e) => (+a.start || 0) < e - 1e-9 && (+a.start || 0) + (+a.duration || 0) > s + 1e-9;
  const isCap = l => l.type === 'text' && Array.isArray(l.captions);
  function slotAbove(s, e, test, fallback, skip) {
    const L = FM.scene.layers;
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (skip && skip.has(l.id)) continue; if (test(l) && overlaps(l, s, e)) return i; }
    return fallback;
  }
  S.bandAnchor = function (kind, s, e, skip) {
    const test = kind === 'text' ? (l => !isCap(l) && l.type !== 'camera' && !(l.audioOnly === true))
                                 : (l => l.type !== 'text' && l.type !== 'camera' && !(l.audioOnly === true) && !(l.sm && l.sm.snd === true));
    const i = slotAbove(s, e, test, -1, skip);
    return i >= 0 ? FM.scene.layers[i].id : null;
  };
  S.clampToTrack = function (R, start, len) {
    const ml = MINLEN(), clips = R.main.filter(e => !e.slot);
    if (!clips.length) return { start: start, duration: len };
    const last = clips[clips.length - 1];
    let s = start;
    if (s >= R.trackEnd - ml) s = Math.max(last.start, R.trackEnd - len);
    return { start: s, duration: Math.max(ml, Math.min(len, R.trackEnd - s)) };
  };
  S.rowAnchor = function (R, j, skip) {
    for (let k = j - 1; k >= 0; k--) if (!R.main[k].slot && R.main[k].id !== skip) return R.main[k].id;
    for (let k = j; k < R.main.length; k++) if (!R.main[k].slot && R.main[k].id !== skip) return R.main[k].id;
    return null;
  };
  S.insertIndexAt = function (R, t) {
    if (!R.main.length) return 0;
    let best = 0, bd = Infinity;
    for (let j = 0; j <= R.main.length; j++) {
      const cut = j === 0 ? R.main[0].start : R.main[j - 1].end;
      const d = Math.abs(t - cut);
      if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && j > best)) { bd = d; best = j; }
    }
    return best;
  };

  const mediaKindOf = f => { const t = String((f && f.type) || ''), n = String((f && f.name) || '').toLowerCase();
    if (/^video\//.test(t) || /\.(mp4|mov|m4v|webm)$/.test(n)) return /^audio\//.test(t) ? 'audio' : 'video';
    if (/^image\//.test(t) || /\.(jpe?g|png|gif|heic|webp)$/.test(n)) return 'image';
    if (/^audio\//.test(t) || /\.(mp3|m4a|aac|wav|ogg|opus|flac|aiff?|caf)$/.test(n)) return 'audio';
    return ''; };
  const readPickedNow = async function (files) {
    const pickedIn = FM.startedIn ? FM.startedIn() : null, out = { clips: [], sounds: [], skipped: 0, failed: [] };
    for (const f of files || []) {
      const k = mediaKindOf(f), name = String((f && f.name) || '').trim();
      const failed = why => { out.skipped++; out.failed.push({ name: name, why: why }); };
      const whyOf = e => /never reported its size or length/.test(String((e && e.message) || '')) ? 'read' : k === 'image' ? 'picture' : k === 'audio' ? 'sound' : 'video';
      if (!k) { failed('type'); continue; }
      try {
        const rec = k === 'image' ? await FM.loadImageFile(f) : await FM.loadVideoFile(f);
        if (!rec) { failed(whyOf(null)); continue; }
        if (FM.stillIn && !FM.stillIn(pickedIn)) { FM.letGoMedia(rec); out.skipped++; continue; }
        const picture = rec.kind === 'image' || (rec.width > 0 && rec.height > 0);
        const len = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : FM.defaultLayerDuration();
        (picture ? out.clips : out.sounds).push({ rec: rec, len: len });
      } catch (e) { failed(whyOf(e)); if (FM.reportError) FM.reportError('reading “' + (f && f.name) + '”', e); }
    }
    return out;
  };
  S.readPicked = async function (files) {
    FM._importing = (FM._importing || 0) + 1;
    try { return await readPickedNow(files); } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
  };
  const failedOf = picked => (picked && Array.isArray(picked.failed)) ? picked.failed : [];
  const refuseAdd = picked => failedOf(picked).length ? refusePlan('cantAdd', { failed: failedOf(picked) }) : refusePlan('nothingAdded');
  function sayFailed(plan, picked) {
    const f = failedOf(picked);
    if (!f.length) return;
    plan.say = (plan.say || plan.live || '') + ' · ' + line('cantAddAlso', f);
    plan.sayLong = true;
  }
  function addRecs(recs, at, pickB, map, sound) {
    const made = [];
    let t = at;
    recs.forEach((it, i) => {
      const l = FM.addMediaLayer(it.rec, { at: t, pick: recs.length > 1 ? { b: pickB, i: i } : null, noSave: true, sound: !!sound });
      if (!l) return;
      if (it.rec.kind !== 'image' && !(it.rec.width > 0 && it.rec.height > 0)) S.setFlag(l, 'snd', true);
      made.push(l); t = (+l.start || 0) + (+l.duration || 0);
    });
    return made;
  }
  const newPickB = () => 'pk' + Date.now().toString(36).slice(-6) + Math.floor(Math.random() * 1296).toString(36);
  function addRowMark() {
    const L = FM.scene.layers, k = FM.clampAddAt(), id = L[k] ? L[k].id : null;
    return () => { const i = id ? FM.scene.layers.findIndex(l => l.id === id) : -1; FM.addAt = i >= 0 ? i : FM.scene.layers.length; FM.clampAddAt(); };
  }
  function isBackdrop(l, vis) {
    if (!l || l.type === 'text' || l.type === 'group') return false;
    if (l.blendMode && l.blendMode !== 'normal') return false;
    if ((l.mask && l.mask.enabled) || (l.masks || []).some(m => m && m.enabled !== false)) return false;
    const s = +l.start || 0, d = +l.duration || 0;
    if (FM.layerOpacity && [s, s + d / 2].some(t => FM.layerOpacity(l, t) < 0.999)) return false;
    const P = FM.scene.project, W = P.width || 1080, H = P.height || 1920;
    let b = null; try { b = FM.worldBox ? FM.worldBox(l, s, FM.scene) : null; } catch (e) { b = null; }
    if (!b) return false;
    const iw = Math.max(0, Math.min(W, b.x1) - Math.max(0, b.x0)), ih = Math.max(0, Math.min(H, b.y1) - Math.max(0, b.y0));
    if (iw * ih < 0.9 * W * H) return false;
    const i = FM.scene.layers.indexOf(l);
    return vis.every(o => o === l || FM.scene.layers.indexOf(o) < i);
  }
  function placeFirstMain(made, s, e, R) {
    const ids = new Set(made.map(l => l.id));
    const vis = FM.scene.layers.filter(l => !ids.has(l.id) && overlaps(l, s, e) && l.type !== 'camera' && l.type !== 'group' &&
      l.audioOnly !== true && !(l.sm && l.sm.snd === true) && !(R.units[l.id] && (R.units[l.id].kind === 'audio' || R.units[l.id].kind === 'fullOnly')));
    if (!vis.length) return;
    const back = vis.filter(l => isBackdrop(l, vis));
    if (back.length) { FM.moveLayers(made.map(l => l.id), back[0].id); return; }
    const L = FM.scene.layers, k = L.indexOf(vis[vis.length - 1]);
    const nx = L.slice(k + 1).find(l => !ids.has(l.id));
    FM.moveLayers(made.map(l => l.id), nx ? nx.id : null);
  }
  S.planAppend = function (R, picked) {
    const map = byIdMap(), clips = picked.clips;
    if (!clips.length && !picked.sounds.length) return refuseAdd(picked);
    const T = R.main.some(e => !e.slot) ? R.trackEnd : 0;
    const sum = clips.reduce((a, c) => a + c.len, 0);
    const rd = clips.length ? riderPlan(R, map, tmShift(T, sum)) : null;
    const plan = newPlan(clips.length > 1 ? 'Add ' + clips.length + ' clips' : 'Add clip');
    if (rd) rd.attach(plan);
    const first0 = R.main.filter(e => !e.slot)[0];
    const wholeUntagged = id => { const l = map.get(id), u = R.units[id];
      if (!l || !first0 || (l.sm && (l.sm.stay || l.sm.main || l.sm.tail)) || S.neverPinned(id, R) || !tailOk(l, u)) return false;
      const s = +l.start || 0; return s <= first0.start + R.eps && s + (+l.duration || 0) >= R.trackEnd - R.eps; };
    plan.arranges = R.tail.length > 0 || (clips.length > 0 && (FM.scene.layers.some(l => l.sm && l.sm.tail === true) || Object.keys(R.units).some(wholeUntagged)));
    R.tail.forEach(id => addMove(plan, id, sum));
    const lastMain = (() => { const m = R.main.filter(e => !e.slot); return m.length ? m[m.length - 1].id : null; })();
    plan.pre.push(async () => {
      const keepRow = addRowMark();
      const made = addRecs(clips, T, newPickB(), map);
      made.forEach(l => { S.setFlag(l, 'main', true); muteIfMode(l); });
      if (made.length && lastMain && FM.layerById(FM.scene, lastMain)) FM.moveLayers(made.map(l => l.id), lastMain);
      else if (made.length) placeFirstMain(made, T, T + sum, R);
      const snd = addRecs(picked.sounds, Math.max(0, Math.min(FM.time || 0, T)), newPickB(), map);
      snd.forEach(l => { S.setFlag(l, 'stay', true); FM.moveLayers([l.id], null); });
      keepRow();
      if (made.length || snd.length) plan.mints = true;
      plan.selectId = made.length ? made[0].id : (snd[0] && snd[0].id);
      plan.made = made.length;
    });
    plan.time = T;
    plan.live = clips.length > 1 ? line('addedN', clips.length) : line('added1');
    sayFailed(plan, picked);
    return plan;
  };
  S.planInsert = function (R, picked, j) {
    const map = byIdMap(), clips = picked.clips;
    if (!clips.length) return S.planAppend(R, picked);
    if (j >= R.main.length) return S.planAppend(R, picked);
    const e = R.main[j];
    if (e.seam && e.seam.kind === 'blend') return refusePlan('insertFade', { a: j, b: j + 1 });
    const at = j === 0 ? R.main[0].start : R.main[j - 1].end;
    const sum = clips.reduce((a, c) => a + c.len, 0);
    const rd = riderPlan(R, map, tmShift(at, sum));
    let newEnd = at; clips.forEach(c => { newEnd = newEnd + c.len; });
    const plan = newPlan(clips.length > 1 ? 'Add ' + clips.length + ' clips' : 'Add clip');
    const rp = ripple(plan, R, j, sum, new Set(), newEnd, true);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    const anchor = S.rowAnchor(R, j);
    plan.pre.push(async () => {
      const keepRow = addRowMark();
      const made = addRecs(clips, at, newPickB(), map);
      made.forEach(l => { S.setFlag(l, 'main', true); muteIfMode(l); });
      if (made.length && anchor) FM.moveLayers(made.map(l => l.id), anchor);
      plan.selectId = made.length ? made[0].id : null;
      const snd = addRecs(picked.sounds, Math.max(0, FM.time || 0), newPickB(), map);
      snd.forEach(l => { S.setFlag(l, 'stay', true); FM.moveLayers([l.id], null); });
      keepRow();
      if (made.length || snd.length) plan.mints = true;
    });
    plan.time = at;
    plan.live = clips.length > 1 ? line('addedN', clips.length) : line('added1');
    sayFailed(plan, picked);
    return plan;
  };
  S.planReorder = function (R, id, j) {
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    if (j === i || j === i + 1 || j < 0 || j > R.main.length) return refusePlan('noMove');
    const c = R.main[i], n = R.main[i + 1] || null, L = map.get(c.id);
    const fades = k => R.main[k] && R.main[k].seam && R.main[k].seam.kind === 'blend';
    if (fades(i) || fades(i + 1) || (j < R.main.length && fades(j))) return refusePlan('sortFade');
    const len = n ? n.start - c.start : (+L.duration || 0);
    const S0 = new Set([c.id].concat(R.followers[c.id] || []));
    const plan = newPlan('Move clip');
    const order = R.main.map((e, k) => k).filter(k => k !== i);
    const at = j > i ? j - 1 : j;
    order.splice(at, 0, i);
    const dOf = k => (k > i && k < j) ? -len : (k >= j && k < i) ? len : 0;
    let prevEnd = null, acc = 0, cStart = null, clipEnd = null;
    order.forEach((k, pos) => {
      const e = R.main[k];
      let ns;
      if (k === i) ns = pos === 0 ? R.main[0].start : prevEnd;
      else {
        const prop = e.start + dOf(k) + acc;
        const gap = prevEnd == null ? null : prop - prevEnd;
        const sk = (k === i + 1 && i > 0) ? R.main[i].seam : e.seam;
        if (gap != null && ((Math.abs(gap) < 1e-9 && gap !== 0) || (gap > 0 && gap <= R.eps && sk && sk.kind === 'hairline'))) { acc += prevEnd - prop; ns = prevEnd; }
        else if (pos > 0 && order[pos - 1] === i && Math.abs(gap) <= R.eps) { acc += prevEnd - prop; ns = prevEnd; }
        else ns = prop;
      }
      const d = ns - e.start;
      if (e.slot) { e.members.forEach(m => { if (d) addMove(plan, m, d); }); prevEnd = e.end + d; }
      else {
        const landed = k === i || ns !== e.start + dOf(k), Lk = map.get(e.id);
        if (landed) addLand(plan, e.id, ns); else if (d) addMove(plan, e.id, d);
        (R.followers[e.id] || []).forEach(f => { if (d) addMove(plan, f, d); });
        if (k === i) cStart = ns;
        prevEnd = (landed ? ns : (+Lk.start || 0) + d) + (+Lk.duration || 0);
        clipEnd = prevEnd;
      }
    });
    plan.touched.add(c.id);
    if (clipEnd != null) tailMove(plan, R, clipEnd, map);
    {
      const s0 = j < R.main.length ? R.main[j].start : R.trackEnd, cOff = cStart - c.start;
      const g = j > i
        ? tmPieces([{ lo: 0, hi: c.start, off: 0 }, { lo: c.start, hi: c.start + len, off: cOff }, { lo: c.start + len, hi: s0, off: -len }, { lo: s0, hi: BIG, off: 0 }])
        : tmPieces([{ lo: 0, hi: s0, off: 0 }, { lo: s0, hi: c.start, off: len }, { lo: c.start, hi: c.start + len, off: cOff }, { lo: c.start + len, hi: BIG, off: 0 }]);
      riderPlan(R, map, g).attach(plan);
    }
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = cStart;
    const newIndex = order.filter(k => !R.main[k].slot).indexOf(i) + 1;
    plan.live = line('moved', S.itemWord(L, R), newIndex, R.main.filter(e => !e.slot).length);
    plan.pulse = [c.id];
    return plan;
  };
  S.moveIndexFor = function (R, id, dir) {
    const i = mainIdx(R, id); if (i < 0) return -1;
    if (dir < 0) { let k = i - 1; while (k >= 0 && R.main[k].slot) k--; return k < 0 ? -1 : k; }
    let k = i + 1; while (k < R.main.length && R.main[k].slot) k++;
    return k >= R.main.length ? -1 : k + 1;
  };
  S.planLift = function (R, id) {
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], p = R.main[i - 1] || null, n = R.main[i + 1] || null, L = map.get(c.id);
    if (L.type === 'group') return refusePlan('liftBlock');
    if ((n && n.seam && n.seam.kind === 'blend') || (p && c.seam && c.seam.kind === 'blend')) return refusePlan('sortFade');
    const rd = riderPlan(R, map, tmCut(c.start, n ? n.start : c.end));
    const plan = newPlan('Lift off');
    const fol = R.followers[c.id] || [];
    const dt = n ? -(n.start - c.start) : 0;
    const prevEnd = p ? p.end : null;
    const rp = ripple(plan, R, i + 1, dt, new Set([c.id].concat(fol)), prevEnd, !!(p && isFloatJoin(R, i)));
    if (n) tailMove(plan, R, rp.end != null ? rp.end : R.trackEnd + (rp.last == null ? dt : rp.last), map);
    else { const lastClip = R.main.filter(e => !e.slot && e.id !== c.id).pop(); tailMove(plan, R, lastClip ? lastClip.end : c.start, map); }
    plan.touched.add(c.id);
    rd.attach(plan);
    plan.post.push(() => {
      S.setFlag(L, 'main', false);
      if (L.sm && L.sm.muteByMode) { S.setFlag(L, 'muteByMode', false); L.muted = false; }
      fol.forEach(fid => { const f = map.get(fid); if (f && !S.isTwinOf(f, L, R.eps)) S.setFlag(f, 'stay', true); });
      const s = +L.start || 0, e = s + (+L.duration || 0), skip = new Set([L.id].concat(fol));
      const idx = slotAbove(s, e, l => l.type !== 'text' && l.type !== 'camera' && !(l.audioOnly === true) && !fol.includes(l.id), -1, skip);
      if (idx >= 0) { const above = FM.scene.layers[idx]; if (above && above.id !== L.id) FM.moveLayers([L.id], above.id); }
    });
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.live = line('lifted');
    plan.pulse = [c.id];
    return plan;
  };
  S.planIntoRow = function (R, id) {
    const map = byIdMap(), o = map.get(id), u = R.units[id];
    if (!o || !u || R.isMain(id)) return refusePlan('gone');
    if (u.host && String(u.host).indexOf('slot:') === 0) return refusePlan('slotIntoRow');
    if (!(o.type === 'video' || o.type === 'image' || o.type === 'shape' || (o.type === 'text' && !isCap(o)))) return refusePlan('cannotMain');
    if (o.audioOnly === true || (o.sm && o.sm.snd === true)) return refusePlan('cannotMain');
    if (u.kind === 'audio') return refusePlan('cannotMain');
    const j = S.insertIndexAt(R, +o.start || 0);
    if (j < R.main.length && R.main[j].seam && R.main[j].seam.kind === 'blend') return refusePlan('insertFade', { a: j, b: j + 1 });
    const seam = j === 0 ? (R.main[0] ? R.main[0].start : 0) : R.main[j - 1].end;
    const len = +o.duration || 0, dO = seam - (+o.start || 0);
    const twins = FM.scene.layers.filter(t => S.isTwinOf(t, o, R.eps));
    const rd = riderPlan(R, map, tmShift(seam, len));
    const plan = newPlan('Put in the clip row');
    rd.attach(plan);
    const rp = ripple(plan, R, j, len, new Set([id].concat(twins.map(t => t.id))), seam + len, true);
    tailMove(plan, R, rp.end != null ? rp.end : seam + len, map);
    addLand(plan, id, seam);
    twins.forEach(t => { plan.moves.delete(t.id); addLand(plan, t.id, (+t.start || 0) + dO); });
    plan.post.push(() => {
      S.setFlag(o, 'main', true); S.setFlag(o, 'stay', false); muteIfMode(o);
      twins.forEach(t => S.setFlag(t, 'stay', false));
      const anchor = S.rowAnchor(R, j, o.id);
      if (anchor) FM.moveLayers([o.id], anchor);
    });
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = seam;
    plan.live = line('intoRow');
    plan.pulse = [id];
    return plan;
  };
  S.planStayMany = function (R, ids, on) {
    const map = byIdMap(), ls = ids.map(id => map.get(id));
    if (!ls.length || ls.some((l, k) => !l || R.isMain(ids[k]))) return refusePlan('gone');
    const plan = newPlan(on ? 'Stay put' : 'Follow clip'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    plan.post.push(() => ls.forEach(l => { S.setFlag(l, 'stay', !!on); if (!on) S.setFlag(l, 'tail', false); }));
    plan.live = on ? line('stays') : line('follows');
    return plan;
  };
  S.planStay = function (R, id, on) { return S.planStayMany(R, [id], on); };
  S.planZ = function (R, id, dir) {
    const map = byIdMap(), l = map.get(id);
    if (!l || R.isMain(id)) return refusePlan('gone');
    const L = FM.scene.layers, i = L.indexOf(l), s = +l.start || 0, e = s + (+l.duration || 0);
    let k = i + (dir > 0 ? -1 : 1);
    while (k >= 0 && k < L.length && !(overlaps(L[k], s, e) && L[k].type !== 'camera')) k += (dir > 0 ? -1 : 1);
    if (k < 0 || k >= L.length || R.isMain(L[k].id)) return refusePlan(dir > 0 ? 'atTop' : 'atBottom');
    const plan = newPlan(dir > 0 ? 'Forward' : 'Back'); plan.arranges = false; plan.adopts = false; plan.touched.add(id);
    const target = L[k];
    plan.post.push(() => { if (dir > 0) FM.moveLayers([id], target.id); else { const nx = FM.scene.layers[FM.scene.layers.indexOf(target) + 1]; FM.moveLayers([id], nx ? nx.id : null); } });
    plan.live = line(dir > 0 ? 'forward' : 'backward');
    return plan;
  };
  S.planCloseAll = function (R) {
    const map = byIdMap(), fps0 = fps();
    const plan = newPlan('Close all gaps');
    let prevEnd = null, acc = 0, closed = 0;
    const tmops = [];
    R.main.forEach((e, k) => {
      let d = acc, ns = e.start + acc;
      const sm = e.seam, hair = !!(sm && sm.kind === 'hairline');
      const pEnd0 = k ? R.main[k - 1].end : 0;
      const frameIn = hair && Math.ceil(pEnd0 * fps0 - 1e-9) !== Math.ceil(e.start * fps0 - 1e-9);
      const movedHair = hair && acc !== 0 && prevEnd != null;
      const fix = sm && !sm.covered && (sm.kind === 'gap' || sm.kind === 'overlap' || frameIn || movedHair || (sm.kind === 'join' && Math.abs((k ? R.main[k - 1].end : e.start) - e.start) < 1e-9 && prevEnd != null));
      if (fix) {
        const target = prevEnd != null ? prevEnd : 0; if (sm.kind === 'gap' || sm.kind === 'overlap' || frameIn) closed++;
        const delta = target - ns;
        if (delta < -1e-9) tmops.push({ a: e.start + delta, b: e.start }); else if (delta > 1e-9) tmops.push({ a: e.start, ins: delta });
        acc += delta; d = acc; ns = target;
      }
      if (e.slot) { e.members.forEach(m => { if (d) addMove(plan, m, d); }); prevEnd = e.end + d; return; }
      if (fix) addLand(plan, e.id, ns); else if (d) addMove(plan, e.id, d);
      (R.followers[e.id] || []).forEach(f => { if (d) addMove(plan, f, d); });
      prevEnd = ns + (+map.get(e.id).duration || 0);
    });
    if (!closed) return refusePlan('noGaps');
    tailMove(plan, R, prevEnd, map);
    riderPlan(R, map, tmOps(tmops)).attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.live = line('gapsClosed', closed);
    return plan;
  };
  S.overrun = function (R) {
    const out = { pictures: [], sounds: [], ends: [] };
    if (!R.main.some(e => !e.slot)) return out;
    FM.scene.layers.forEach(l => {
      if (l.type === 'camera') return;
      const s = +l.start || 0, e = s + (+l.duration || 0);
      if (e <= R.trackEnd + S.PAST) return;
      const u = R.units[l.id] || {};
      if (u.kind === 'audio' || l.audioOnly === true || (l.sm && l.sm.snd === true)) out.sounds.push(l);
      else if (s >= R.trackEnd - 1e-9) out.ends.push(l);
      else if (l.type !== 'group' || R.units[l.id]) out.pictures.push(l);
    });
    return out;
  };
  function cutListAt(l, end) {
    const out = [];
    const walk = x => {
      const s = +x.start || 0, e = s + (+x.duration || 0);
      if (e > end + 1e-9 && s < end - 1e-9) out.push(x);
      if (x.type === 'group') FM.scene.layers.forEach(k => { if (k.parent === x.id) walk(k); });
    };
    walk(l);
    return out;
  }
  function fitLayerToEnd(l, end, keepKeys) {
    const s = +l.start || 0, D = +l.duration || 0;
    let D2 = end - s, tr = l.trimStart;
    if (l.type === 'video') { const r = FM.trimClipEdge(l, 'tail', D2 - D, srcDurOf(l)); D2 = r.duration; tr = r.trimStart; }
    D2 = Math.max(MINLEN(), D2);
    if (!keepKeys) S.mapLayerKeys(l, S.fitMap(s, D, D2));
    l.duration = D2; if (l.type === 'video') l.trimStart = tr;
    if (l.sm && l.sm.tail) l.sm.tailEnd = s + D2;
    if (l.sm && typeof l.sm.wholeEnd === 'number') l.sm.wholeEnd = s + D2;
    return D2;
  }
  function wrapperGroupsOf(cut, R) {
    const out = new Set(), map = byIdMap();
    cut.forEach(x => { let p = x.parent, n = 0; while (p && n++ < 64) { const q = map.get(p); if (!q) break; if (q.type === 'group' && !R.units[q.id]) out.add(q.id); p = q.parent; } });
    return out;
  }
  S.planEndWithVideo = function (R) {
    const o = S.overrun(R);
    if (!o.pictures.length) return refusePlan('nothingToFit');
    const plan = newPlan('End with the video'); plan.arranges = false; plan.adopts = false;
    const cut = [];
    o.pictures.forEach(l => cutListAt(l, R.trackEnd).forEach(x => { if (cut.indexOf(x) < 0) cut.push(x); }));
    cut.forEach(l => plan.touched.add(l.id));
    plan.refitGroups = wrapperGroupsOf(cut, R); plan.refitGroups.forEach(i => plan.touched.add(i));
    plan.writes.push(() => cut.forEach(l => fitLayerToEnd(l, R.trackEnd)));
    plan.live = line('fitted', o.pictures.filter(l => R.units[l.id]).length || o.pictures.length);
    return plan;
  };
  S.planCutAtEnd = function (R, id) {
    const l = byIdMap().get(id);
    if (!l || l.type === 'camera' || R.isMain(id) || !(R.trackEnd > 0) || R.trackEnd - (+l.start || 0) < MINLEN()) return refusePlan('nothingToFit');
    const cut = cutListAt(l, R.trackEnd);
    if (cut.indexOf(l) < 0) return refusePlan('nothingToFit');
    const plan = newPlan('Cut at the end'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    cut.forEach(x => plan.touched.add(x.id));
    plan.refitGroups = wrapperGroupsOf(cut, R); plan.refitGroups.forEach(i => plan.touched.add(i));
    if (l.type === 'group' && R.units[id]) { const past = x => FM.scene.layers.forEach(k => { if (k.parent === x.id) { if ((+k.start || 0) >= R.trackEnd - 1e-9) { plan.removes.add(k.id); plan.touched.add(k.id); } past(k); } }); past(l); }
    const u = R.units[id] || {}, sound = u.kind === 'audio' || l.audioOnly === true || (l.sm && l.sm.snd === true);
    plan.writes.push(() => cut.forEach(x => {
      const D2 = fitLayerToEnd(x, R.trackEnd, true);
      if (x === l && sound) { x.fadeOut = Math.max(+x.fadeOut || 0, Math.min(1, D2)); delete x.fadeOutTail; }
    }));
    plan.live = line('cutEnd', S.itemWord(l, R));
    return plan;
  };
  S.TITLE_LOOKS = [
    { key: 'headline',  text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, anim: { preset: 'fade-up', unit: 'word', durIn: 0.6, durOut: 0, stagger: 0.08 } },
    { key: 'loud',      text: { fontFamily: 'Impact, sans-serif', bold: false, italic: false, color: '#ffffff', letterSpacing: 1, stroke: { enabled: true, width: 8, color: '#000000' } }, anim: { preset: 'pop', unit: 'word', durIn: 0.5, durOut: 0, stagger: 0.1 } },
    { key: 'editorial', text: { fontFamily: 'Georgia, serif', bold: false, italic: true, color: '#f5f0e6', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, anim: { preset: 'fade', unit: 'char', durIn: 0.8, durOut: 0, stagger: 0.03 } },
    { key: 'typed',     text: { fontFamily: 'Courier New, monospace', bold: false, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, anim: { preset: 'typewriter', unit: 'char', durIn: 0.6, durOut: 0, stagger: 0.05 } },
    { key: 'cinema',    text: { fontFamily: 'Palatino, serif', bold: false, italic: false, color: '#ffffff', letterSpacing: 12, stroke: { enabled: false, width: 6, color: '#000000' } }, anim: { preset: 'fade', unit: 'line', durIn: 1.2, durOut: 0, stagger: 0 } },
    { key: 'slidein',   text: { fontFamily: 'Helvetica, Arial, sans-serif', bold: true, italic: false, color: '#ffd23f', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, anim: { preset: 'slide', unit: 'word', durIn: 0.5, durOut: 0, stagger: 0.08 } }
  ];
  S.dressTitle = function (t, look) {
    Object.keys(look.text).forEach(f => { t[f] = f === 'stroke' ? Object.assign({}, look.text.stroke) : look.text[f]; });
    if (FM.tfx2 && FM.tfx2.rest) FM.tfx2.rest(t, true);
    if (FM.fillModeOf && FM.fillModeOf(t) !== 'solid') t.fillMode = 'solid';
    t.textAnim = Object.assign({}, t.textAnim || {}, look.anim); delete t.textAnim.typeIn;
  };
  const wearsText = (L, text) => Object.keys(text).every(f => JSON.stringify(f === 'stroke' ? { enabled: !!(L.stroke && L.stroke.enabled), width: L.stroke && L.stroke.width, color: L.stroke && L.stroke.color } : L[f]) === JSON.stringify(text[f]));
  S.titleLookOf = function (L) {
    const a = L && L.textAnim;
    if (!a || a.typeIn != null || (FM.fillModeOf && FM.fillModeOf(L) !== 'solid') || (L.effects || []).some(e => e && e.type === 'gradientoverlay' && e.enabled !== false)) return '';
    const hit = S.TITLE_LOOKS.find(k => wearsText(L, k.text) && Object.keys(k.anim).every(f => a[f] === k.anim[f]));
    return hit ? hit.key : '';
  };
  S.planAddText = function (R, look) {
    const plan = newPlan('Add text'); plan.arranges = false; plan.adopts = false;
    plan.pre.push(async () => {
      const P = FM.scene.project, c = S.clampToTrack(R, Math.max(0, FM.time || 0), FM.defaultLayerDuration());
      if ((FM.time || 0) > c.start + c.duration - 0.5 / fps()) { const mid = c.start + c.duration / 2; plan.time = FM.snapFrame ? FM.snapFrame(mid) : mid; }
      const t = FM.makeLayer('text', { name: 'Text', x: P.width / 2, y: P.height / 2, fontSize: FM.defaultTextSize(), start: c.start, duration: c.duration });
      if (look) S.dressTitle(t, look);
      const anchor = S.bandAnchor('text', c.start, c.start + c.duration, null);
      S.insertAt(t, anchor ? FM.scene.layers.findIndex(l => l.id === anchor) : 0);
      plan.selectId = t.id; plan.typeInto = t.id;
    });
    plan.after = () => { if (plan.typeInto && FM.textEdit && FM.textEdit.start) FM.textEdit.start(plan.typeInto, { selectAll: true }); };
    plan.live = line('textAdded');
    return plan;
  };
  S.planPlaceDrawing = function (R, id) {
    const l = id ? FM.layerById(FM.scene, id) : null;
    if (!l || l.type !== 'shape' || l.shape !== 'path') return refusePlan('drawingGone');
    const plan = newPlan('Draw'); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => {
      if (R.trackEnd > 0) {
        const c = S.clampToTrack(R, +l.start || 0, +l.duration || 0);
        l.start = c.start;
        if (c.duration > 0 && c.duration < (+l.duration || 0)) l.duration = c.duration;
      }
      const s0 = +l.start || 0, e0 = s0 + (+l.duration || 0), anchor = S.bandAnchor('overlay', s0, e0, new Set([id]));
      if (anchor) FM.moveLayers([id], anchor);
      else {
        const L = FM.scene.layers, words = L.filter(x => x !== l && x.type === 'text' && overlaps(x, s0, e0));
        if (words.length) { const k = L.indexOf(words[words.length - 1]), nx = L.slice(k + 1).find(x => x !== l); FM.moveLayers([id], nx ? nx.id : null); }
      }
    });
    plan.selectId = id;
    plan.live = line('drawingAdded');
    return plan;
  };
  S.libraryVisuals = function () {
    const L = FM.mediaLib;
    return (L && L.list) ? L.list().filter(e => e && e.mid && !(L.isAudio && L.isAudio(e))) : [];
  };
  function placeSticker(l, R) {
    const P = FM.scene.project, w = P.width || 1080, h = P.height || 1920, own = FM.layerSize(l) || {}, k = Math.min(w / 3 / (l.srcW || own.w), 0.4 * h / (l.srcH || own.h)), t = +l.start || 0;
    if (!(k > 0 && isFinite(k)) || !l.transform) return;
    l.transform.scale = k;
    const there = FM.scene.layers.filter(o => o !== l && (o.type === 'image' || o.type === 'video') && !(R.index && R.index.has(o.id)) && overlaps(o, t, t + 1e-3)).map(o => FM.worldBox(o, t, FM.scene)).filter(b => b && b.x1 - b.x0 < 2 * w / 3);
    let best = null;
    for (let i = 0; i < 5 && !(best && !best.n); i++) {
      const x = w / 2 + i * 0.08 * Math.min(w, h), y = h / 2 + i * 0.08 * Math.min(w, h), n = there.filter(b => Math.abs((b.x0 + b.x1) / 2 - x) < 0.01 * w && Math.abs((b.y0 + b.y1) / 2 - y) < 0.01 * h).length;
      if (!best || n < best.n) best = { n: n, x: x, y: y };
    }
    l.transform.x = best.x; l.transform.y = best.y;
  }
  const onTop = (l, R) => { if (l && (l.type === 'image' || l.type === 'video') && l.audioOnly !== true && R.main.some(e => !e.slot)) S.setFlag(l, 'over', true); };
  S.planAddOverlay = function (R, picked, o) {
    const items = picked.clips;
    if (!items.length) return refuseAdd(picked);
    const plan = newPlan(o ? 'Add sticker' : 'Add overlay'); plan.arranges = false; plan.adopts = false;
    plan.pre.push(async () => {
      const keepRow = addRowMark();
      const t0 = Math.max(0, o ? +o.at || 0 : FM.time || 0), made = addRecs(items, t0, newPickB(), null, !!o);
      made.forEach(l => {
        onTop(l, R);
        const c = S.clampToTrack(R, +l.start || 0, +l.duration || 0);
        l.start = c.start;
        if (c.duration < l.duration) { if (l.type === 'video') { const r = FM.trimClipEdge(l, 'tail', c.duration - l.duration, srcDurOf(l)); l.duration = r.duration; l.trimStart = r.trimStart; } else l.duration = c.duration; }
        const s0 = +l.start || 0, e0 = s0 + (+l.duration || 0);
        const anchor = S.bandAnchor('overlay', s0, e0, new Set([l.id]));
        if (anchor) FM.moveLayers([l.id], anchor);
        else {
          const L = FM.scene.layers, words = L.filter(x => x !== l && x.type === 'text' && overlaps(x, s0, e0));
          if (words.length) { const k = L.indexOf(words[words.length - 1]), nx = L.slice(k + 1).find(x => x !== l); FM.moveLayers([l.id], nx ? nx.id : null); }
        }
      });
      keepRow();
      if (o) made.forEach(l => placeSticker(l, R));
      if (made.length) plan.mints = true;
      plan.selectId = made.length ? made[0].id : null;
    });
    plan.live = line(o ? 'stickerAdded' : 'overlayAdded');
    sayFailed(plan, picked);
    return plan;
  };
  S.planAddMusic = function (R, picked) {
    const items = picked.sounds.concat(picked.clips.filter(c => c.rec.kind === 'video'));
    if (!items.length) return refuseAdd(picked);
    const plan = newPlan('Add music'); plan.arranges = false; plan.adopts = false;
    plan.pre.push(async () => {
      const keepRow = addRowMark();
      const made = addRecs(items, Math.max(0, FM.time || 0), newPickB(), null, true);
      made.forEach(l => {
        if (!(l.sm && l.sm.snd)) { l.audioOnly = true; l.transform.opacity = 0; S.setFlag(l, 'snd', true); l.muted = false; }
        S.setFlag(l, 'stay', true); FM.moveLayers([l.id], null);
      });
      keepRow();
      if (made.length) plan.mints = true;
      plan.selectId = made.length ? made[0].id : null;
    });
    plan.live = line('musicAdded');
    sayFailed(plan, picked);
    return plan;
  };
  function afterRead(files, run) {
    return (async () => {
      S.reading++;
      let picked;
      try { picked = await S.readPicked(files); } finally { S.reading--; }
      return run(picked);
    })();
  }
  S.HOLD_LEN = 2;
  function inFade(R, i, s, e, t) {
    for (let k = 1; k < R.main.length; k++) {
      const sm = R.main[k].seam;
      if (sm && (sm.kind === 'blend' || sm.kind === 'overlap') && t >= R.main[k].start - R.eps && t <= R.main[k - 1].end + R.eps) return true;
    }
    if (i < 0) return false;
    const a = i > 0 ? R.main[i].seam : null, z = R.main[i + 1] ? R.main[i + 1].seam : null;
    return !!(z && z.kind === 'blend' && e - t < 2 * z.amt - SLACK) || !!(a && a.kind === 'blend' && t - s < 2 * a.amt - SLACK);
  }
  async function cutThrough(plan, L, twins, t) {
    const t0 = FM.time, halves = [];
    for (const x of [L].concat(twins)) {
      FM.time = t;
      try { await FM.splitLayer(x.id); } finally { if (!gone()) FM.time = t0; }
      const B = FM.scene.layers.find(y => y !== x && y.splitOf && y.splitOf === x.splitOf && Math.abs((+y.start || 0) - t) < 1e-6);
      if (!B) throw new Error('split did not happen');
      halves.push(B);
      if (x.sm && x.sm.tail) S.setFlag(x, 'tail', false);
    }
    halves.slice(1).forEach(Bt => { if (Bt.karaokeOf === L.id) Bt.karaokeOf = halves[0].id; });
    plan.outAs = [L.id, halves[0].id];
    return halves;
  }
  const NOT_STILL = ['splitOf', 'karaokeOf', 'trIn', 'pick', 'sm', 'audioFx', 'audioOnly', 'autoDuck', 'muted', 'beat', 'captions', 'fadeInLead', 'fadeOutTail', 'mediaRev', 'srcRev'];
  const AS_A_STILL = { type: 'image', trimStart: 0, reversed: false, speed: 1, frameBlend: false, volume: 1, fadeIn: 0, fadeOut: 0 };
  const OF_A_FILM = ['motionflow', 'objectblur', 'framestutter', 'moshbloom', 'deflicker', 'temporaldenoise'];
  function heldAt(o, t) {
    if (!o || typeof o !== 'object') return o;
    if (Array.isArray(o.kf)) return o.kf.some(k => k && Array.isArray(k.v)) ? clone((o.kf.slice().reverse().find(k => k.t <= t + 1e-9) || o.kf[0]).v) : FM.evalProp(o, t);
    Object.keys(o).forEach(k => { o[k] = heldAt(o[k], t); });
    return o;
  }
  S.stillOf = function (src, t, rec) {
    const l = FM.cloneLayer(src, true);
    NOT_STILL.forEach(k => { delete l[k]; });
    (Array.isArray(l.masks) ? l.masks : []).forEach(mk => { if (mk && FM.isAnimated(mk.path)) mk.path = clone(FM.evalMaskPath(mk, t)); });
    if (Array.isArray(l.effects)) l.effects = l.effects.filter(f => f && !f.smw && OF_A_FILM.indexOf(f.type) < 0);
    heldAt(l, t); Object.assign(l, AS_A_STILL);
    l.srcW = rec.width; l.srcH = rec.height; l.srcRev = 0;
    const fx = (parseFloat(src.fxTimeOffset) || 0) + t - (+src.start || 0);
    if (fx) l.fxTimeOffset = fx; else delete l.fxTimeOffset;
    return l;
  };
  S.holdSpot = function (R, id, t) {
    const l = FM.layerById(FM.scene, id), i = mainIdx(R, id);
    if (!l || i < 0) return { refuse: 'gone' };
    if (l.type !== 'video' || l.audioOnly === true || (l.sm && l.sm.snd === true)) return { refuse: 'holdWhat' };
    t = FM.snapFrame ? FM.snapFrame(t) : t;
    const s = +l.start || 0, e = s + (+l.duration || 0), ml = MINLEN(), near = 0.5 / fps() + SLACK;
    if (t < s - near || t > e + near) return { refuse: 'holdOff' };
    const cut = t - s >= ml - SLACK && e - t >= ml - SLACK, first = !cut && t - s < ml - SLACK, at = cut ? t : first ? s : e;
    if (inFade(R, cut ? i : -1, s, e, at)) return { refuse: 'holdFade' };
    return { l: l, i: i, t: cut ? t : at, s: s, e: e, cut: cut, first: first, at: at, j: first ? i : i + 1 };
  };
  S.planHold = function (R, id, t, rec) {
    const q = S.holdSpot(R, id, t);
    if (q.refuse) return refusePlan(q.refuse);
    if (!rec) return refusePlan('holdWait');
    const map = byIdMap(), D = S.HOLD_LEN, at = q.at, L = map.get(id), m = tmShift(at, D), rd = riderPlan(R, map, m);
    const plan = newPlan('Hold frame'); plan.touched.add(id); plan.mints = true;
    const twins = twinsOf(R, R.main[q.i], map), own = new Set(twins.map(x => x.id));
    if (q.cut) {
      twins.forEach(x => plan.touched.add(x.id));
      R.main.slice(0, q.i + 1).forEach(en => (R.followers[en.id] || []).forEach(fid => {
        const f = own.has(fid) ? null : map.get(fid);
        if (!f) return;
        const a = +f.start || 0, z = a + (+f.duration || 0);
        if (a >= at - R.eps) addMove(plan, fid, D);
        else if (z > at + R.eps && isCaptionTrack(f)) {
          const r = captionRider(R, f, m); plan.touched.add(fid);
          if (r.dropped) plan.counts.cuesDropped = (plan.counts.cuesDropped || 0) + r.dropped;
          plan.writes.push(() => { S.riderKeys(f, m); f.captions = r.cues; f.start = r.start; f.duration = r.duration; if (r.extended && FM.shiftLayerFxClock) FM.shiftLayerFxClock(f, -r.extended); });
        }
        else if (z > at + R.eps && (f.type === 'text' || f.type === 'shape' || f.type === 'image' || f.type === 'adjustment')) {
          plan.touched.add(fid);
          plan.writes.push(() => { f.duration = (+f.duration || 0) + D; S.riderKeys(f, m); });
        }
      }));
    }
    const end = q.cut ? (at + D) + ((+L.duration || 0) - (at - q.s)) : at + D;
    const rp = ripple(plan, R, q.j, D, new Set(), end, true);
    tailMove(plan, R, rp.end != null ? rp.end : end, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.pre.push(async () => {
      const keepRow = addRowMark(), later = q.cut ? await cutThrough(plan, L, twins, at) : [];
      const still = S.stillOf(later[0] || L, q.t, rec);
      later.forEach(B => { B.start = at + D; S.shiftKeys(B, D); });
      still.start = at; still.duration = D; S.setFlag(still, 'main', true);
      FM.media.set(still.id, rec);
      const k = FM.scene.layers.indexOf(L);
      FM.scene.layers.splice(q.first ? k + 1 : k, 0, still);
      if (!q.cut && !q.first) plan.outAs = [L.id, still.id];
      if (q.first && L.trIn) { still.trIn = L.trIn; delete L.trIn; plan.inAs = [L.id, still.id]; }
      plan.copies.push([L.id, still.id]); plan.selectId = still.id;
      (plan.unmount = plan.unmount || []).push(why => { later.map(B => B.id).concat(why === 'ask' ? [] : [still.id]).forEach(k => { if (!FM.layerById(FM.scene, k)) FM.media.remove(k); }); });
      keepRow();
    });
    plan.time = at; plan.live = line('held');
    return plan;
  };
  S.frameFile = async function (l, t) {
    const m = FM.media.get(l.id);
    if (!m || !m.el || m.el.error || m.kind !== 'video' || !(m.width > 0 && m.height > 0)) return null;
    const s = +l.start || 0, last = s + (+l.duration || 0) - 0.5 / fps();
    const got = await FM.captureFramesAt(m, [FM.layerLocalTime(l, Math.max(s, Math.min(t, last)))], true), pic = got && got[0];
    if (!pic) return null;
    const draw = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: w < 100 }); g.drawImage(pic, 0, 0, w, h); return { c: c, g: g }; };
    const d = draw(32, 32).g.getImageData(0, 0, 32, 32).data, c = draw(m.width, m.height).c;
    let clear = false; for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 250;
    const blob = await new Promise(ok => c.toBlob(ok, clear ? 'image/png' : 'image/jpeg', 0.95));
    c.width = c.height = 0; if (pic.close) pic.close();
    return blob ? new File([blob], (l.name || 'Clip') + (clear ? '.png' : '.jpg'), { type: blob.type }) : null;
  };
  let holding = false;
  S.cmd.hold = async function (id, t) {
    if (holding) return false;
    t = t == null ? FM.time || 0 : t;
    const q = S.holdSpot(S.read(FM.scene), id, t);
    if (q.refuse) return S.edit('Hold frame', () => refusePlan(q.refuse));
    const why = S.canArrange(id); if (why && why !== 'locked') return S.explain(why, id);
    const from = FM.startedIn ? FM.startedIn() : null, of = l => (l ? [FM.media.get(l.id), FM.layerLocalTime(l, Math.max(+l.start || 0, Math.min(q.t, (+l.start || 0) + (+l.duration || 0) - 0.5 / fps())))] : []), was = of(q.l);
    let rec = null;
    holding = true; S.reading++;
    try {
      if (FM.playing && FM.pause) FM.pause();
      const file = await S.frameFile(q.l, q.t), got = file ? await S.readPicked([file]) : null;
      rec = got && got.clips[0] ? got.clips[0].rec : null;
    } catch (e) { if (FM.reportError) FM.reportError('holding a frame', e); } finally { holding = false; S.reading--; if (FM.seekVideosToTime) FM.seekVideosToTime(); }
    if (from && FM.stillIn && !FM.stillIn(from)) { if (rec && FM.letGoMedia) FM.letGoMedia(rec); return false; }
    S.lastRefusal = '';
    const did = await S.edit('Hold frame', R => {
      const now = of(FM.layerById(FM.scene, id)), same = now[0] === was[0] && Math.abs(now[1] - was[1]) < 1e-6;
      return S.planHold(R, id, q.t, same || !now[0] ? rec : null);
    });
    if (!did && rec && S.lastRefusal && ['locked', 'ask'].indexOf(S.lastRefusal) < 0 && FM.letGoMedia) FM.letGoMedia(rec);
    return did;
  };
  const SPEED_LO = 0.25, SPEED_HI = 4, VOL_HI = 10;
  const flatSpan = l => FM.heldSpan(l);
  S.speedRange = function (R, id) {
    const L = FM.layerById(FM.scene, id); if (!L || FM.isAnimated(L.speed)) return null;
    const span = flatSpan(L); let hi = Math.min(SPEED_HI, span / MINLEN());
    const i = mainIdx(R, id);
    if (i >= 0) {
      const c = R.main[i], n = R.main[i + 1];
      if (n && n.seam && n.seam.kind === 'blend') hi = Math.min(hi, span / (2 * n.seam.amt));
      if (i > 0 && c.seam && c.seam.kind === 'blend') hi = Math.min(hi, span / (2 * c.seam.amt));
    }
    return { lo: SPEED_LO, hi: Math.max(SPEED_LO, hi), span: span, now: FM.speedAt(L, +L.start || 0) };
  };
  function speedLength(L, sp) {
    let nd = Math.max(0.1, flatSpan(L) / sp);
    if (L.type === 'video') { const sd = srcDurOf(L); if (isFinite(sd)) nd = Math.max(0.1, Math.min(nd, (sd - (+L.trimStart || 0)) / sp)); }
    return nd;
  }
  function scaleCueKeys(l, k) {
    const base = new Set(FM.animatedProps(l));
    FM.timedLists(l).forEach(p => { if (!base.has(p)) p.kf.forEach(kk => { kk.t = (+l.start || 0) + (kk.t - (+l.start || 0)) * k; }); });
  }
  S.planSpeed = function (R, id, sp) {
    const map = byIdMap(), i = mainIdx(R, id);
    if (i < 0) return refusePlan('gone');
    const c = R.main[i], n = R.main[i + 1] || null, L = map.get(c.id), ml = MINLEN();
    if (L.type === 'group') return refusePlan('speedBlock');
    if (L.type !== 'video') return refusePlan('failed');
    if (FM.isAnimated(L.speed)) return refusePlan('speedRamp');
    if (!(sp > 0) || !isFinite(sp)) return refusePlan('failed');
    const old = FM.speedAt(L, +L.start || 0), d0 = +L.duration || 0;
    if (Math.abs(sp - old) < 1e-9) return refusePlan('nothingChanged');
    const nd = speedLength(L, sp);
    if (nd < ml - SLACK || Math.abs(nd - flatSpan(L) / sp) > 1e-6) return refusePlan('speedShort');
    if (n && n.seam && n.seam.kind === 'blend') {
      if (nd < 2 * n.seam.amt - SLACK) return refusePlan('fadesNext');
      if (blendOwner(c, n, map) === L) return refusePlan('fadeOwned', { a: S.itemWord(L, R), b: S.itemWord(map.get(n.id), R) });
    }
    if (i > 0 && c.seam && c.seam.kind === 'blend') {
      if (nd < 2 * c.seam.amt - SLACK) return refusePlan('fadesBefore');
      if (blendOwner(R.main[i - 1], c, map) === L) return refusePlan('fadeOwned', { a: S.itemWord(map.get(R.main[i - 1].id), R), b: S.itemWord(L, R) });
    }
    const fol = R.followers[c.id] || [];
    const k = nd / d0, dt = nd - d0;
    const rd = riderPlan(R, map, tmScale(c.start, d0, nd));
    const plan = newPlan('Change speed'); plan.touched.add(c.id);
    const twins = twinsOf(R, c, map), twinIds = new Set(twins.map(t => t.id));
    twins.forEach(t => plan.touched.add(t.id));
    plan.writes.push(() => { [L].concat(twins).forEach(x => { FM.setClipSpeed(x, sp); scaleCueKeys(x, k); }); });
    const newEnd = c.start + nd;
    fol.forEach(fid => {
      if (twinIds.has(fid)) return;
      const f = map.get(fid), u = R.units[fid]; if (!f) return;
      const x = (+f.start || 0) - c.start, mv = x * (k - 1);
      if (Math.abs(mv) > 1e-9) addMove(plan, fid, mv);
      if (isCaptionTrack(f)) plan.writes.push(() => {
        f.duration = (+f.duration || 0) * k;
        f.captions = FM.captions.cues(f).map(cu => { const o = clone(cu); o.start *= k; o.end *= k; if (Array.isArray(o.effects) && FM.fxListAnimatedProps) FM.fxListAnimatedProps(o.effects).forEach(pp => pp.kf.forEach(kk => { kk.t = c.start + (kk.t - c.start) * k; })); return o; });
      });
      const fd = +f.duration || 0, fe = c.start + x * k + fd;
      if (u && u.kind === 'effect' && (+f.start || 0) + fd <= c.end + 1e-9 && fe > newEnd + 1e-9) {
        plan.touched.add(fid); plan.writes.push(() => { f.duration = Math.max(ml, newEnd - (c.start + x * k)); });
      }
    });
    const rp = ripple(plan, R, i + 1, dt, new Set([c.id].concat(twins.map(t => t.id))), newEnd, false);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    const t = FM.time || 0;
    if (t >= c.start - 1e-9 && t < c.start + d0 - 1e-9) plan.time = c.start + (t - c.start) * k;
    else if (t >= c.start + d0 - 1e-9) plan.time = t + dt;
    plan.live = line('sped', S.itemWord(L, R), Math.round(sp * 100) / 100);
    plan.pulse = [c.id];
    return plan;
  };
  S.planSpeedItem = function (R, id, sp) {
    const map = byIdMap(), L = map.get(id), u = R.units[id];
    if (!L || !u || R.isMain(id)) return refusePlan('gone');
    if (L.type !== 'video') return refusePlan('failed');
    if (FM.isAnimated(L.speed)) return refusePlan('speedRamp');
    if (!(sp > 0) || !isFinite(sp)) return refusePlan('failed');
    const old = FM.speedAt(L, +L.start || 0);
    if (Math.abs(sp - old) < 1e-9) return refusePlan('nothingChanged');
    const nd = speedLength(L, sp);
    if (nd < MINLEN() - SLACK || Math.abs(nd - flatSpan(L) / sp) > 1e-6) return refusePlan('speedShort');
    const k = nd / (+L.duration || 1);
    const plan = newPlan('Change speed'); plan.arranges = false; plan.adopts = false; plan.touched.add(id);
    plan.writes.push(() => { FM.setClipSpeed(L, sp); scaleCueKeys(L, k); if (L.sm && L.sm.tail) S.setFlag(L, 'tail', false); });
    plan.live = line('sped', S.itemWord(L, R), Math.round(sp * 100) / 100);
    plan.keepSel = true;
    return plan;
  };
  S.planUseOneSpeed = function (R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L || L.type !== 'video') return refusePlan('gone');
    if (!FM.isAnimated(L.speed)) return refusePlan('nothingChanged');
    const fol = R.followers[id] || [];
    if (fol.some(f => R.units[f] && R.units[f].kind === 'captions')) return refusePlan('riders');
    const span = FM.layerSourceAdvance(L, +L.duration || 0), d = +L.duration || 0;
    if (!(span > 0) || !(d > 0)) return refusePlan('failed');
    const twins = R.isMain(id) ? twinsOf(R, R.main[mainIdx(R, id)], map) : [];
    const plan = newPlan('Use one speed'); plan.arranges = false; plan.adopts = false; plan.touched.add(id);
    twins.forEach(t => plan.touched.add(t.id));
    plan.writes.push(() => { [L].concat(twins).forEach(x => { x.speed = span / d; }); });
    plan.live = line('oneSpeed');
    plan.keepSel = true;
    return plan;
  };
  function playingCopyOf(L) {
    const N = FM.noiseReduction, c = (N && N.twinOf && N.twinOf(L)) || (FM.karaokeTwinOf && FM.karaokeTwinOf(L)) || null;
    return c && c !== L ? c : null;
  }
  function soundTarget(R, id, map) {
    const L = map.get(id); if (!L) return null;
    let T = L;
    if (R.isMain(id)) { const t = twinsOf(R, R.main[mainIdx(R, id)], map)[0]; if (t) T = t; }
    return playingCopyOf(T) || T;
  }
  S.soundTargetId = function (R, id) { const t = soundTarget(R, id, byIdMap()); return t ? t.id : null; };
  S.planVolume = function (R, id, v) {
    const map = byIdMap(), L = soundTarget(R, id, map);
    if (!L || !(v >= 0) || !isFinite(v)) return refusePlan('gone');
    const t = FM.time || 0;
    const plan = newPlan('Change volume'); plan.arranges = false; plan.adopts = false; plan.touched.add(L.id); plan.keepSel = true;
    plan.writes.push(() => {
      S.shiftOwn(L, 'volume', v, t, 0, VOL_HI);
      if (v > 0 && L.muted) { L.muted = false; S.setFlag(L, 'muteByMode', false); }
    });
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    plan.live = line('volumeSet', Math.round(v * 100));
    return plan;
  };
  S.planFade = function (R, id, which, sec) {
    const map = byIdMap(), L = soundTarget(R, id, map);
    if (!L || (which !== 'in' && which !== 'out') || !(sec >= 0) || !isFinite(sec)) return refusePlan('gone');
    const key = which === 'in' ? 'fadeIn' : 'fadeOut', now = FM.fadeHeard(L, which), room = FM.fadeRoom ? Math.floor(FM.fadeRoom(L, which) * 10 + 1e-6) / 10 : Math.max(0, +L.duration || 0), s = Math.round(Math.min(sec, room) * 10) / 10;
    if (Math.abs(now - s) < 1e-9 || (sec > now && s < now)) return refusePlan('nothingChanged');
    const plan = newPlan('Change fade'); plan.arranges = false; plan.adopts = false; plan.touched.add(L.id); plan.keepSel = true;
    plan.writes.push(() => { FM.fadeSettle(L); L[key] = s; delete L[which === 'in' ? 'fadeInLead' : 'fadeOutTail']; });
    plan.after = () => { if (FM.reconcileFades) FM.reconcileFades(); };
    plan.live = line('fadeSet', which === 'in' ? 'in' : 'out', s);
    return plan;
  };
  S.planReverse = function (R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L) return refusePlan('gone');
    if (L.type !== 'video') return refusePlan('noReverse');
    const twins = R.isMain(id) ? twinsOf(R, R.main[mainIdx(R, id)], map) : [];
    const on = !L.reversed;
    const plan = newPlan(on ? 'Reverse' : 'Play forwards'); plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    twins.forEach(t => plan.touched.add(t.id));
    plan.writes.push(() => { [L].concat(twins).forEach(x => { x.reversed = on; }); });
    plan.after = async () => {
      if (on && FM.ensureReverseCache) { try { await FM.ensureReverseCache(L); } catch (e) { S.say(line('reverseSlow')); } }
      else if (!on && FM.maybeClearCache) FM.maybeClearCache(L);
      if (FM.requestRender) FM.requestRender();
      if (FM.reconcileAudio) FM.reconcileAudio();
    };
    plan.live = line(on ? 'reversed' : 'forwards');
    return plan;
  };
  const hasSound = L => L && L.type === 'video' && !L.audioOnly && !(L.sm && L.sm.snd === true) && !L.muted && (() => { const m = FM.media && FM.media.get(L.id); return !(m && m.hasAudio === false); })();
  S.canTakeSound = function (R, id) { const L = FM.layerById(FM.scene, id); return !!(L && R.isMain(id) && hasSound(L) && !twinsOf(R, R.main[mainIdx(R, id)], byIdMap()).length); };
  S.planTakeSound = function (R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L || !R.isMain(id)) return refusePlan('gone');
    if (twinsOf(R, R.main[mainIdx(R, id)], map).length) return refusePlan('alreadyOut');
    if (!hasSound(L)) return refusePlan('noSound');
    const plan = newPlan('Take sound out'); plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true; plan.mints = true;
    plan.pre.push(async () => {
      const before = new Set(FM.scene.layers.map(l => l.id));
      await FM.extractAudio(L); stays();
      const dup = FM.scene.layers.find(l => !before.has(l.id));
      if (dup) { S.setFlag(dup, 'twin', true); S.setFlag(dup, 'snd', true); S.setFlag(L, 'muteByMode', false); }
    });
    plan.live = line('soundTaken');
    return plan;
  };
  S.planPutSoundBack = function (R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L || !R.isMain(id)) return refusePlan('gone');
    const N = FM.noiseReduction, isNr = t => !!(N && N.isTwin && N.isTwin(t));
    const twins = twinsOf(R, R.main[mainIdx(R, id)], map).filter(t => !isNr(t));
    if (!twins.length) return refusePlan('noTwin');
    const plan = newPlan('Put sound back'); plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    twins.forEach(t => { plan.touched.add(t.id); plan.removes.add(t.id); const c = N && N.twinOf ? N.twinOf(t) : null; if (c) { plan.touched.add(c.id); plan.removes.add(c.id); } });
    plan.writes.push(() => { L.muted = false; S.setFlag(L, 'muteByMode', false); });
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    plan.live = line('soundBack');
    return plan;
  };
  S.canTransform = function (L) {
    if (!L || !L.transform || L.type === 'audio' || L.type === 'group' || L.type === 'camera' || L.type === 'adjustment' || L.type === 'null') return false;
    if (L.audioOnly === true || L.karaokeOf || (L.sm && (L.sm.snd === true || L.sm.twin === true))) return false;
    return !(L.type === 'text' && Array.isArray(L.captions));
  };
  S.baseScale = function (L) {
    const P = FM.scene.project || {}, m = FM.media && FM.media.get ? FM.media.get(L.id) : null;
    const w = +L.srcW || (m && +m.width) || 0, h = +L.srcH || (m && +m.height) || 0;
    if ((L.type === 'video' || L.type === 'image') && w > 0 && h > 0 && P.width > 0 && P.height > 0) { const f = Math.min(P.width / w, P.height / h); if (isFinite(f) && f > 0) return f; }
    return 1;
  };
  function tfPlan(name, R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L) return { refuse: refusePlan('gone') };
    if (!S.canTransform(L)) return { refuse: refusePlan('noTransform') };
    const plan = newPlan(name); plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    plan.after = () => { if (FM.requestRender) FM.requestRender(); if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); };
    return { L: L, plan: plan };
  }
  S.EDGE_DEF = {
    stroke: () => ({ enabled: false, width: 6, color: '#000000', position: 'outside' }),
    shadow: () => ({ enabled: false, blur: 16, dx: 0, dy: 0, color: '#000000', alpha: 100 })
  };
  S.edgeKeyed = p => p != null && typeof p === 'object';
  S.planEdge = function (R, id, which, patch) {
    const L = FM.layerById(FM.scene, id);
    if (!L) return refusePlan('gone');
    if (L.type !== 'text' || Array.isArray(L.captions) || (which !== 'stroke' && which !== 'shadow') || !patch) return refusePlan('failed');
    const cur = L[which] || S.EDGE_DEF[which](), t = FM.time || 0, sizeKey = which === 'stroke' ? 'width' : 'blur';
    const ev = k => FM.evalProp(cur[k], t), ch = new Set(), hex = /^#[0-9a-f]{6}$/i;
    const size = 'size' in patch ? Math.max(0, Math.min(100, Math.round(+patch.size))) : NaN;
    if ('color' in patch && !(typeof patch.color === 'string' && hex.test(patch.color))) return refusePlan('failed');
    if ('size' in patch && !isFinite(size)) return refusePlan('failed');
    if ('kind' in patch && (which !== 'shadow' || (patch.kind !== 'soft' && patch.kind !== 'drop'))) return refusePlan('failed');
    const on = 'enabled' in patch ? !!patch.enabled : ('color' in patch || 'size' in patch || 'kind' in patch) ? true : !!cur.enabled;
    if (on !== !!cur.enabled) ch.add('enabled');
    if ('color' in patch && String(ev('color') || '').toLowerCase() !== patch.color.toLowerCase()) ch.add('color');
    if ('size' in patch && Math.abs((+ev(sizeKey) || 0) - size) > 1e-6) ch.add('size');
    if ('kind' in patch) {
      if (S.edgeKeyed(cur.dx) || S.edgeKeyed(cur.dy)) return refusePlan('nothingChanged');
      if ((patch.kind === 'soft') !== !(+cur.dx || +cur.dy)) ch.add('kind');
    }
    if (!ch.size) return refusePlan('nothingChanged');
    const plan = newPlan(which === 'stroke' ? 'Change outline' : 'Change shadow');
    plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    plan.writes.push(() => {
      if (!L[which]) L[which] = S.EDGE_DEF[which]();
      const o = L[which];
      if (which === 'shadow' && o.alpha == null) o.alpha = 100;
      if (which === 'stroke' && o.position == null) o.position = 'outside';
      o.enabled = on;
      if (ch.has('color')) FM.setProp(o, 'color', patch.color.toLowerCase(), t);
      if (ch.has('size')) FM.shiftProp(o, sizeKey, size, t, { min: 0, max: 100 });
      if (ch.has('kind')) { if (patch.kind === 'soft') { o.dx = 0; o.dy = 0; } else { o.dx = 8; o.dy = 8; } }
    });
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    const sk = which === 'stroke' ? 'outline' : 'shadow';
    plan.live = ch.has('size') ? line(sk + 'Size', size) : ch.has('kind') ? line(patch.kind === 'soft' ? 'shadowSoft' : 'shadowDrop')
      : ch.has('color') ? line(sk + 'Colour') : line(sk + (on ? 'On' : 'Off'));
    return plan;
  };
  S.planTextColour = function (R, id, hex) {
    const L = FM.layerById(FM.scene, id);
    if (!L) return refusePlan('gone');
    if (L.type !== 'text' || Array.isArray(L.captions) || typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return refusePlan('failed');
    const t = FM.time || 0, c = hex.toLowerCase(), grad = !!FM.fillModeOf && FM.fillModeOf(L) === 'gradient', washed = e => !!e && e.type === 'gradientoverlay' && e.enabled !== false, wash = (L.effects || []).some(washed);
    if (!grad && !wash && String(FM.evalProp(L.color, t) || '').toLowerCase() === c) return refusePlan('nothingChanged');
    const plan = newPlan('Change colour');
    plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    plan.writes.push(() => {
      FM.setProp(L, 'color', c, t);
      if (grad) { L.fillMode = 'solid'; if (L.fillGradient) L.fillGradient.enabled = false; }
      if (wash) L.effects = L.effects.filter(e => !washed(e));
    });
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    plan.live = line('textColour');
    return plan;
  };
  S.planOpacity = function (R, id, v) {
    if (!(v >= 0) || !isFinite(v)) return refusePlan('gone');
    const p = tfPlan('Change opacity', R, id); if (p.refuse) return p.refuse;
    const L = p.L, t = FM.time || 0, want = Math.max(0, Math.min(1, v)), now = FM.evalProp(L.transform.opacity == null ? 1 : L.transform.opacity, t);
    if (Math.abs(now - want) < 0.004) return refusePlan('nothingChanged');
    p.plan.writes.push(() => { if (L.transform.opacity == null) L.transform.opacity = 1; S.shiftOwn(L, 'opacity', want, t, 0, 1); });
    p.plan.live = line('opacitySet', Math.round(want * 100));
    return p.plan;
  };
  S.planTransform = function (R, id, op, val) {
    const p = tfPlan('Transform', R, id); if (p.refuse) return p.refuse;
    const L = p.L, T = L.transform, t = FM.time || 0, P = FM.scene.project || {}, ev = k => FM.evalProp(T[k] == null ? (k === 'scale' ? 1 : 0) : T[k], t);
    let cx = (+P.width || 0) / 2, cy = (+P.height || 0) / 2;
    const base = S.baseScale(L), plan = p.plan;
    const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
    if (L.parent && (op === 'centre' || op === 'reset')) {
      const M = FM.parentChainMatrix ? FM.parentChainMatrix(L, t, FM.scene) : null;
      if (M) {
        const det = M.a * M.d - M.b * M.c;
        if (!(Math.abs(det) > 1e-12)) return refusePlan('noCentre');
        const dx = cx - M.e, dy = cy - M.f;
        cx = (M.d * dx - M.c * dy) / det; cy = (-M.b * dx + M.a * dy) / det;
      }
    }
    if (op === 'flipH' || op === 'flipV') {
      const k = op, on = !L[k];
      plan.writes.push(() => { if (L.type === 'group' && FM.settleGroupPivot) FM.settleGroupPivot(L, FM.scene, t); L[k] = on; });
      plan.live = line(op === 'flipH' ? (on ? 'mirrored' : 'mirrorOff') : (on ? 'flippedV' : 'flipVOff'));
    } else if (op === 'turn') {
      const r0 = ev('rotation'), keyed = FM.isAnimated(T.rotation), r1 = keyed ? r0 + 90 : (((r0 + 90) % 360) + 360) % 360;
      plan.writes.push(() => { FM.shiftTransform(L, 'rotation', r1, t); });
      plan.live = line('turned', Math.round((((r1 % 360) + 360) % 360)));
    } else if (op === 'size') {
      const s = +val;
      if (!(s > 0) || !isFinite(s)) return refusePlan('gone');
      if (near(ev('scale'), s, 1e-4)) return refusePlan('nothingChanged');
      plan.writes.push(() => { FM.shiftTransform(L, 'scale', s, t); });
      plan.live = line('sizeSet', Math.round(s / base * 100));
    } else if (op === 'centre') {
      const k = S.followStand(L), to = k ? k.put([0, 0]) : [cx, cy]; if (!to) return refusePlan('noCentre');
      if (near(ev('x'), to[0], 0.01) && near(ev('y'), to[1], 0.01)) return refusePlan('nothingChanged');
      plan.writes.push(() => { FM.shiftTransform(L, 'x', to[0], t); FM.shiftTransform(L, 'y', to[1], t); }); plan.byHand = id;
      plan.live = line('centred');
    } else if (op === 'reset') {
      const leans = ['rotationX', 'rotationY'].filter(k => !near(ev(k), 0));
      if (!S.followOf(L) && !leans.length && !L.flipH && !L.flipV && near(ev('rotation'), 0) && near(ev('scale'), base, 1e-4) && near(ev('x'), cx, 0.01) && near(ev('y'), cy, 0.01)) return refusePlan('nothingChanged');
      plan.writes.push(() => {
        followOff(L);
        if (L.flipH) L.flipH = false;
        if (L.flipV) L.flipV = false;
        FM.shiftTransform(L, 'rotation', 0, t); FM.shiftTransform(L, 'scale', base, t);
        leans.forEach(k => { FM.shiftTransform(L, k, 0, t); if (T[k] === 0) delete T[k]; });
        FM.shiftTransform(L, 'x', cx, t); FM.shiftTransform(L, 'y', cy, t);
      });
      plan.live = line('tfReset');
    } else return refusePlan('gone');
    return plan;
  };
  const FINE = [{ key: 'zoom', mid: 100, lo: 25, hi: 400 }, { key: 'side', mid: 0, lo: -80, hi: 80, of: 'rotationY' }, { key: 'back', mid: 0, lo: -80, hi: 80, of: 'rotationX' },
    { key: 'turn', mid: 0, lo: -179, hi: 180, of: 'rotation' }, { key: 'across', mid: 0, lo: -100, hi: 100 }, { key: 'down', mid: 0, lo: -100, hi: 100 }];
  S.FINE = FINE;
  const fineEv = (L, k, t) => { const v = L.transform[k], n = +FM.evalProp(v == null ? POSE[k] : v, t); return isFinite(n) ? n : POSE[k]; };
  function fineSpace(L, t) {
    const M = L.parent && FM.parentChainMatrix ? FM.parentChainMatrix(L, t, FM.scene) : null; if (!M) return { to: p => p.slice(), back: p => p };
    const det = M.a * M.d - M.b * M.c;
    return { to: p => [M.a * p[0] + M.c * p[1] + M.e, M.b * p[0] + M.d * p[1] + M.f], back: Math.abs(det) > 1e-12 ? p => { const x = p[0] - M.e, y = p[1] - M.f; return [(M.d * x - M.c * y) / det, (M.a * y - M.b * x) / det]; } : null };
  }
  const fineDeg = r => { const a = ((r % 360) + 360) % 360; return a > 180 ? a - 360 : a; };
  S.fineOf = function (L) {
    const t = FM.time || 0, P = FM.scene.project || {}, kept = S.followStand(L), p = kept ? [(kept.at[0] + 0.5) * P.width, (kept.at[1] + 0.5) * P.height] : fineSpace(L, t).to([fineEv(L, 'x', t), fineEv(L, 'y', t)]), deg = k => fineDeg(fineEv(L, k, t));
    return { zoom: fineEv(L, 'scale', t) / S.baseScale(L) * 100, side: deg('rotationY'), back: deg('rotationX'), turn: deg('rotation'), across: (p[0] / (P.width || 1) - 0.5) * 100, down: (p[1] / (P.height || 1) - 0.5) * 100 };
  };
  S.fineText = (key, v) => (Math.round(v * 10) / 10 || 0) + (key === 'zoom' ? '%' : FINE.find(f => f.key === key).of ? '°' : '');
  S.finePut = function (L, key, v) {
    const t = FM.time || 0, P = FM.scene.project || {}, f = FINE.find(q => q.key === key), put = (k, x) => { if (Math.abs(x - fineEv(L, k, t)) > 1e-9) FM.shiftTransform(L, k, x, t); };
    if (key === 'zoom') put('scale', S.baseScale(L) * v / 100);
    else if (f.of) { const r = fineEv(L, f.of, t); put(f.of, r + v - fineDeg(r)); if (f.of !== 'rotation' && L.transform[f.of] === 0) delete L.transform[f.of]; }
    else {
      const kept = S.followStand(L); if (kept) { const to = kept.at.slice(); to[key === 'across' ? 0 : 1] = v / 100; const q = kept.put(to); if (q) { put('x', q[0]); put('y', q[1]); } return; }
      const sp = fineSpace(L, t), p = sp.to([fineEv(L, 'x', t), fineEv(L, 'y', t)]); if (!sp.back) return;
      p[key === 'across' ? 0 : 1] = (v / 100 + 0.5) * (key === 'across' ? P.width : P.height); const q = sp.back(p); put('x', q[0]); put('y', q[1]);
    }
  };
  S.planFine = function (R, id, op) {
    const p = tfPlan('Fine-tune', R, id); if (p.refuse) return p.refuse;
    const L = p.L, plan = p.plan, now = S.fineOf(L), v = op.key === 'zoom' ? Math.max(1, +op.v) : +op.v;
    const to = op.reset ? FINE.filter(f => Math.abs(now[f.key] - f.mid) > 0.005).map(f => [f.key, f.mid]) : [[op.key, v]];
    if (!to.length || !to.every(q => isFinite(q[1])) || (!op.reset && Math.abs(now[op.key] - v) < 1e-6)) return refusePlan('nothingChanged');
    if (to.some(q => q[0] === 'across' || q[0] === 'down') && !fineSpace(L, FM.time || 0).back) return refusePlan('noCentre');
    plan.writes.push(() => to.forEach(q => S.finePut(L, q[0], q[1]))); if (to.some(q => q[0] === 'across' || q[0] === 'down')) plan.byHand = id;
    plan.live = op.reset ? line('fineReset') : line('fineSet', ((FM.spineWords.tools || {}).fineNames || {})[op.key] || op.key, S.fineText(op.key, v));
    return plan;
  };
  Object.assign(S.cmd, { fine(id, op) { return S.edit('Fine-tune', R => S.planFine(R, id, op)); } });
  S.planMute = function (R, id, on) {
    const map = byIdMap(), L = soundTarget(R, id, map);
    if (!L) return refusePlan('gone');
    if (!!L.muted === !!on) return refusePlan('nothingChanged');
    const plan = newPlan(on ? 'Mute' : 'Sound on'); plan.arranges = false; plan.adopts = false; plan.touched.add(L.id); plan.keepSel = true;
    plan.writes.push(() => { L.muted = !!on; S.setFlag(L, 'muteByMode', false); });
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    plan.live = line(on ? 'mutedOne' : 'unmutedOne');
    return plan;
  };
  Object.assign(S.cmd, {
    opacity(id, v) { return S.edit('Change opacity', R => S.planOpacity(R, id, v)); },
    edge(id, which, patch) { return S.edit(which === 'stroke' ? 'Change outline' : 'Change shadow', R => S.planEdge(R, id, which, patch)); },
    textColour(id, hex) { return S.edit('Change colour', R => S.planTextColour(R, id, hex)); },
    transform(id, op, val) { return S.edit('Transform', R => S.planTransform(R, id, op, val)); },
    mute(id, on) { return S.edit(on ? 'Mute' : 'Sound on', R => S.planMute(R, id, on)); }
  });
  const POSE = { x: 0, y: 0, scale: 1, rotation: 0, rotationX: 0, rotationY: 0, opacity: 1, volume: 1 }, TILTS = ['rotationX', 'rotationY'], halfF = () => FM._halfFrame();
  const keyBox = H => S.canTransform(H) ? H.transform : H;
  S.keyHolder = function (L, R) {
    if (!L || S.isFxl(L) || (L.sm && (L.sm.bg === true || L.sm.look === true))) return null;
    if (S.canTransform(L)) return L;
    return L.type === 'audio' || L.audioOnly === true || (L.sm && (L.sm.snd === true || L.sm.twin === true)) ? soundTarget(R, L.id, byIdMap()) : null;
  };
  S.keyProps = H => S.canTransform(H) ? (S.followOf(H) ? [] : ['x', 'y']).concat(['scale', 'rotation', 'opacity'], TILTS.filter(k => keyBox(H)[k])) : ['volume'];
  S.keysToo = function (from, to) { if ([from, to].every(l => S.keyProps(l)[0] === 'volume')) S.setFlag(to, 'kf', !!(from.sm && from.sm.kf === true)); };
  const keysIn = p => isAnim(p) && p.kf.length > 0, keyedOf = H => S.keyProps(H).map(k => keyBox(H)[k]).filter(keysIn);
  S.keyTimes = function (H) {
    const all = []; keyedOf(H).forEach(p => p.kf.forEach(q => all.push(+q.t || 0)));
    return all.sort((a, b) => a - b).reduce((o, t) => { if (!o.length || t - o[o.length - 1] >= halfF()) o.push(t); return o; }, []);
  };
  S.hasKey = (H, t) => keyedOf(H).some(p => FM.hasKeyframeAt(p, t));
  S.keyAt = function (H, t) {
    const a = FM.snapFrame ? FM.snapFrame(t) : t, near = halfF() + 1e-6, s = +H.start || 0;
    return a >= s - near && a <= s + (+H.duration || 0) + near ? a : null;
  };
  S.keysOn = H => !!(H && H.sm && H.sm.kf === true && FM.editor && FM.editor.isSimple && FM.editor.isSimple() && keyedOf(H).length);
  function keyIn(o, k, t) {
    const p = o[k];
    if (!keysIn(p)) { o[k] = { kf: [{ t: t, v: typeof p === 'number' ? p : POSE[k], e: 'linear' }] }; return true; }
    if (FM.hasKeyframeAt(p, t)) return false;
    const s = S.seamKey(p, t), q = s.key;
    delete q.split; delete q.sb;
    if (!s.next || p.kf.every(z => z.t > t)) { q.e = 'linear'; delete q.bez; delete q.ez; }
    else if (s.nextBez) { s.next.bez = s.nextBez; s.next.e = 'custom'; if (q.bez) q.e = 'custom'; }
    p.kf.push(q); p.kf.sort((a, b) => a.t - b.t);
    return true;
  }
  const poseIn = (H, t) => {
    if (S.canTransform(H) && keyedOf(H).length) TILTS.forEach(k => { const v = keyBox(H)[k]; if (typeof v === 'number' && v) tiltIn(H, k); });
    return S.keyProps(H).reduce((any, k) => keyIn(keyBox(H), k, t) || any, false);
  };
  function poseOut(H, t) {
    const o = keyBox(H);
    S.keyProps(H).forEach(k => {
      const p = o[k], hit = keysIn(p) ? p.kf.filter(q => Math.abs(q.t - t) < halfF()) : [];
      if (!hit.length) return;
      p.kf = p.kf.filter(q => hit.indexOf(q) < 0);
      if (!p.kf.length) o[k] = hit[0].v;
    });
  }
  function tiltIn(H, k) {
    const own = +keyBox(H)[k] || 0;
    const at = t => { for (const p of keyedOf(H)) { const q = p.kf.find(z => Math.abs(z.t - t) < halfF()); if (q) return q; } return null; };
    keyBox(H)[k] = { kf: S.keyTimes(H).map(t => { const q = at(t), m = { t: t, v: own, e: (q && q.e) || 'linear' }; if (q && q.bez) m.bez = q.bez.slice(); if (q && q.ez) m.ez = JSON.parse(JSON.stringify(q.ez)); return m; }) };
  }
  S.keyed = function (H, k, v, t) {
    if (!S.keysOn(H)) return false;
    const late = S.keyProps(H).indexOf(k) < 0; if (late && !(v && TILTS.indexOf(k) >= 0 && S.canTransform(H))) return false;
    const at = S.keyAt(H, t); if (at == null) return false;
    if (late) tiltIn(H, k);
    const fresh = poseIn(H, at);
    keyBox(H)[k].kf.find(q => Math.abs(q.t - at) < halfF()).v = v;
    if (fresh && !S.running && FM.simpleTools && FM.simpleTools.keyMarks) FM.simpleTools.keyMarks();
    return true;
  };
  S.shiftOwn = function (H, k, v, t, lo, hi) {
    const x = Math.max(lo, Math.min(hi, v));
    if (!S.keyed(H, k, x, t)) FM.shiftProp(k === 'volume' ? H : H.transform, k, x, t, { min: lo, max: hi });
  };
  const keyAfter = H => () => { if (FM.requestRender) FM.requestRender(); if (S.canTransform(H)) { if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); } else if (FM.reconcileAudio) FM.reconcileAudio(); };
  function keyPlan(name, L, H) {
    const plan = newPlan(name); plan.arranges = false; plan.adopts = false; plan.touched.add(L.id); plan.touched.add(H.id); plan.keepSel = true; plan.after = keyAfter(H);
    return plan;
  }
  S.planKey = function (R, id) {
    const L = byIdMap().get(id), H = S.keyHolder(L, R);
    if (!L) return refusePlan('gone');
    if (!H) return refusePlan('keyWhat');
    const t = S.keyAt(H, FM.time || 0); if (t == null) return refusePlan('keyOff');
    const out = S.hasKey(H, t), plan = keyPlan(out ? 'Remove keyframe' : 'Add keyframe', L, H);
    plan.writes.push(() => { if (out) poseOut(H, t); else poseIn(H, t); S.setFlag(H, 'kf', keyedOf(H).length > 0); });
    plan.live = line(out ? 'keyGone' : 'keySet');
    return plan;
  };
  S.keyParts = function (H) {
    const T = S.keyTimes(H), s = +H.start || 0, e = s + (+H.duration || 0);
    return T.slice(1).map((b, i) => [T[i], b]).filter(q => Math.min(q[1], e) - Math.max(q[0], s) > halfF() && partKeys(H, q).length > 0);
  };
  S.keyPartAt = function (H, t) {
    const P = S.keyParts(H), half = halfF();
    return P.find(q => t > q[0] + half && t <= q[1] + half) || (P.length && t <= P[0][0] + half ? P[0] : P[P.length - 1]) || null;
  };
  function partKeys(H, part) {
    const m = (part[0] + part[1]) / 2, all = [];
    keyedOf(H).forEach(p => { const i = p.kf.findIndex(q => q.t > m); if (i > 0) all.push({ b: p.kf[i], still: p.kf[i - 1].v === p.kf[i].v }); });
    return all;
  }
  S.GRAPHS = ['easeInOut', 'linear', 'easeIn', 'easeOut', 'overshoot', 'anticipate', 'bounce', 'elastic'];
  const BALL = { n: 3, h: 0.25 }, SPRING = { n: 3, d: 0.8 };
  function putEase(q, kind, own) {
    delete q.bez; delete q.ez; q.e = kind;
    if (kind === 'linear') { if (own) { q.e = 'custom'; q.bez = own.slice(); } }
    else if (kind === 'bounce') { if (own) q.ez = { fam: 'bounce', preset: 'ball', p: { n: own.n, h: own.h } }; }
    else if (kind === 'elastic') { const p = own || SPRING; q.ez = { fam: 'bounce', preset: 'bounce', p: { n: p.n, d: p.d } }; }
    else q.bez = (own || FM.EASE_PRESETS[kind] || FM.EASE_PRESETS.easeInOut).slice();
    return q;
  }
  S.easeAs = (kind, own) => putEase({}, kind, own);
  S.easeFn = function (q) { const p = { kf: [{ t: 0, v: 0 }, { t: 1, v: 1, e: q.e, bez: q.bez, ez: q.ez }] }; return x => FM.evalProp(p, x); };
  const LINE = [1 / 3, 1 / 3, 2 / 3, 2 / 3], SAME = 6e-4;
  const goesAs = (z, k) => k === 'linear' ? Math.abs(z[0] - z[1]) < SAME && Math.abs(z[2] - z[3]) < SAME : FM.EASE_PRESETS[k].every((v, i) => Math.abs(v - z[i]) < SAME);
  function easeKind(q) {
    if (q.e === 'hold') return '';
    if (q.ez && FM.easeApply(q.ez, 0.5) != null) return q.ez.fam !== 'bounce' ? '' : q.ez.preset === 'ball' ? 'bounce' : q.ez.preset === 'bounce' ? 'elastic' : '';
    const named = S.GRAPHS.indexOf(q.e) >= 0;
    if (named && (!Array.isArray(q.bez) || (q.e !== 'linear' && FM.EASE_PRESETS[q.e]))) return q.e;
    if (Array.isArray(q.bez)) return S.GRAPHS.slice(0, 6).find(k => goesAs(q.bez, k)) || 'custom';
    const f = S.easeFn(q); let best = 'linear', off = Infinity;
    S.GRAPHS.slice(0, 6).forEach(k => {
      const g = S.easeFn(S.easeAs(k)); let d = 0;
      for (let i = 1; i < 16; i++) d += Math.abs(f(i / 16) - g(i / 16));
      if (d < off - 1e-9) { off = d; best = k; }
    });
    return best;
  }
  S.easeOn = function (H, part) {
    const all = partKeys(H, part), go = all.filter(q => !q.still), use = go.length ? go : all;
    const ks = use.map(q => { const k = easeKind(q.b), z = k && k !== 'linear' ? S.easeOwn(q.b, k) : null; return z ? k + ' ' + Object.values(z).map(v => Math.round(v * 1000)) : k; });
    return { kind: ks.length && ks.every(k => k === ks[0]) ? ks[0].split(' ')[0] : '', key: use.length ? use[0].b : null };
  };
  S.easeOwn = function (q, kind) {
    if (kind === 'bounce' || kind === 'elastic') return Object.assign({}, kind === 'bounce' ? BALL : SPRING, q && q.ez && easeKind(q) === kind ? q.ez.p : null);
    if (kind === 'custom') return (!q || q.ez ? FM.EASE_PRESETS.easeInOut : Array.isArray(q.bez) ? q.bez : q.e === 'linear' ? LINE : FM.EASE_PRESETS[q.e] || FM.EASE_PRESETS.easeInOut).slice();
    return q && Array.isArray(q.bez) ? q.bez.slice() : kind === 'linear' ? LINE.slice() : FM.EASE_PRESETS[kind].slice();
  };
  S.planEase = function (R, id, part, kind, own, said) {
    const L = byIdMap().get(id), H = S.keyHolder(L, R), ks = H && part ? partKeys(H, part).map(q => q.b) : [];
    if (!ks.length || (S.GRAPHS.indexOf(kind) < 0 && !(kind === 'custom' && own))) return refusePlan('gone');
    if (ks.every(q => JSON.stringify(putEase(clone(q), kind, own)) === JSON.stringify(q))) return refusePlan('nothingChanged');
    const plan = keyPlan('Change graph', L, H);
    plan.writes.push(() => ks.forEach(q => putEase(q, kind, own)));
    plan.live = said || ((FM.spineWords && FM.spineWords.tools.graphs) || {})[kind] || null;
    return plan;
  };
  Object.assign(S.cmd, {
    keyHere(id) { return S.edit('Keyframe', R => S.planKey(R, id)); },
    ease(id, part, kind, own, said) { return S.edit('Change graph', R => S.planEase(R, id, part, kind, own, said)); }
  });
  const CURVES_KEY = 'fm.curves', CURVES_MAX = 60;
  function curveNums(kind, o) {
    const at = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000 : NaN;
    const z = !o || typeof o !== 'object' ? null : kind === 'custom' ? (Array.isArray(o) && o.length === 4 ? o.map((v, i) => i % 2 ? at(v, -1e4, 1e4) : at(v, 0, 1)) : null)
      : kind === 'bounce' ? { n: at(Math.round(o.n), 1, 8), h: at(o.h, 0.04, 0.8) } : kind === 'elastic' ? { n: at(Math.round(o.n), 1, 8), d: at(o.d, 0.15, 3) } : null;
    return z && Object.values(z).every(v => v === v) ? z : null;
  }
  const sameNums = (a, b) => Object.keys(a).every(k => Math.abs(a[k] - b[k]) < SAME), sameCurve = (a, b) => a.kind === b.kind && sameNums(a.own, b.own);
  S.curveOf = function (q) {
    const k = q ? easeKind(q) : '', as = k === 'bounce' ? BALL : k === 'elastic' ? SPRING : null;
    if (!k || (!as && (!Array.isArray(q.bez) || S.GRAPHS.slice(0, 6).some(p => goesAs(q.bez, p))))) return null;
    const own = curveNums(as ? k : 'custom', as ? S.easeOwn(q, k) : q.bez);
    return own && !(as && sameNums(as, own)) ? { kind: as ? k : 'custom', own: own } : null;
  };
  S.curvesRead = function () {
    const list = [];
    FM.storage.listFor(CURVES_KEY).forEach(c => {
      const own = c && typeof c === 'object' ? curveNums(c.kind, c.own) : null, name = own ? lookName(c.name) : '';
      if (name && /^c[a-z0-9]{1,24}$/.test(c.id) && list.length < CURVES_MAX && !list.some(x => x.id === c.id)) list.push({ id: c.id, name: name, kind: c.kind, own: own, v: 1 });
    });
    return list;
  };
  const curvesWrite = (list, c) => FM.storage.saveList(CURVES_KEY, list, true) ? { ok: true, curve: c } : { ok: false, why: 'storage' };
  S.curveKept = function (q) { const c = S.curveOf(q); return (c && S.curvesRead().find(x => sameCurve(x, c))) || null; };
  S.curveSave = function (q, name) {
    const c = S.curveOf(q), list = S.curvesRead(), had = c && list.find(x => sameCurve(x, c)), base = (words().tools || {}).curve || 'Curve';
    if (!c || had) return had ? { ok: true, curve: had } : { ok: false, why: 'plain' };
    if (list.length >= CURVES_MAX) return { ok: false, why: 'full' };
    let id = '', n = 1; while (!id || list.some(x => x.id === id)) id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
    while (list.some(x => x.name === base + ' ' + n)) n++;
    const made = { id: id, name: lookName(name) || base + ' ' + n, kind: c.kind, own: c.own, v: 1 };
    return curvesWrite([made].concat(list), made);
  };
  S.curveRename = function (id, name) {
    const list = S.curvesRead(), c = list.find(x => x.id === id), to = lookName(name);
    if (!c || !to) return { ok: false, why: c ? 'name' : 'gone' };
    c.name = to; return curvesWrite(list, c);
  };
  S.curveDelete = function (id) {
    const list = S.curvesRead(), keep = list.filter(x => x.id !== id);
    return keep.length === list.length ? { ok: false, why: 'gone' } : curvesWrite(keep, null);
  };
  S.beatFrom = function (R, song) {
    const a = +song.start || 0, z = a + (+song.duration || 0), i = R.main.findIndex(e => !e.slot && e.start < z - R.eps && e.end > a + R.eps);
    return i >= 0 && R.main.slice(i).filter(e => !e.slot).length > 1 ? i : -1;
  };
  S.canBeatCut = song => !!song && !!FM.beat && FM.beat.cuts(song).length > 0 && S.beatFrom(S.read(FM.scene), song) >= 0;
  S.planBeatCut = function (R, id) {
    const map = byIdMap(), song = map.get(id), B = FM.beat; if (!song || !B) return refusePlan('gone');
    const W = B.cuts(song), from = S.beatFrom(R, song); if (!W.length || from < 0) return refusePlan('beatNone');
    const all = B.marks(song).filter(k => !k.off).map(k => k.t), plan = newPlan('Cut the clips to the beat'), ops = [], M = R.main, ml = MINLEN(), near = v => Math.abs(v) < 1e-9;
    let end = null, was = null, cut = 0, other = false;
    for (let i = from; i < M.length; i++) {
      const e = M[i], L = e.slot ? null : map.get(e.id), n = M[i + 1] || null, mix = x => x && x.seam && x.seam.kind === 'blend' ? x.seam.amt : 0, over = i > from ? mix(e) : 0, next = mix(n);
      const ns = i === from ? e.start : end - over, d = ns - e.start;
      if (was) { const D = (ns - was.ns) - (e.start - was.start); if (D < -1e-9) ops.push({ a: e.start + D, b: e.start }); else if (D > 1e-9) ops.push({ a: e.start, ins: D }); }
      was = { start: e.start, ns: ns };
      if (e.slot) { if (!near(d)) e.members.forEach(m => addMove(plan, m, d)); end = e.end + d; other = other || !near(d); continue; }
      const d0 = +L.duration || 0, most = srcDurOf(L), T = want => FM.trimClipEdge(L, 'tail', want - d0, most);
      const reach = want => want <= d0 || L.type !== 'video' ? want : Math.max(d0, L.reversed || most < Infinity ? Math.min(want, T(want).duration) : d0);
      const len = L.type === 'group' ? d0 : over + B.lasting(W, all, end == null ? ns : end, d0 - over, want => reach(want + over) - over, Math.max(0, 2 * Math.max(mix(e), next) - over - 1e-6));
      const dt = near(len - d0) ? 0 : len - d0, stop = e.start + d0 + dt;
      if (!near(d)) addLand(plan, e.id, ns);
      const twins = twinsOf(R, e, map), own = new Set(twins.map(t => t.id));
      if (dt) {
        const at = T(len).trimStart;
        plan.touched.add(e.id); twins.forEach(t => plan.touched.add(t.id));
        plan.writes.push(() => { [L].concat(twins).forEach(x => { x.duration = len; if (x.type === 'video') x.trimStart = at; }); });
        if (next && blendOwner(e, n, map) === L) plan.writes.push(() => { const op = opacityOf(L); if (op) riderKeysProp(op, tmShift(n.start - R.eps, dt)); });
      }
      (R.followers[e.id] || []).forEach(f => {
        if (f === id) return;
        const l = map.get(f), u = R.units[f]; if (!l) return;
        const fs = +l.start || 0, fd = +l.duration || 0, inside = fs + fd <= e.end + 1e-9, held = u && (u.kind === 'effect' || u.kind === 'captions');
        if (dt < 0 && !own.has(f) && fs >= stop - R.eps) {
          const s2 = Math.max(e.start, stop - fd); addLand(plan, f, s2 + d);
          if (held && u.kind === 'effect' && inside) plan.writes.push(() => { l.duration = Math.max(ml, Math.min(fd, stop - s2)); });
          return;
        }
        if (dt < 0 && !own.has(f) && held && inside && fs + fd > stop + 1e-9) { plan.touched.add(f); plan.writes.push(() => { l.duration = Math.max(ml, stop - fs); }); }
        if (!near(d)) addMove(plan, f, d);
      });
      end = (near(d) ? +L.start || 0 : ns) + (dt ? len : d0);
      if (W.some(w => Math.abs(w - end) < 0.5 / fps())) cut++;
      other = other || !!dt || !near(d);
      if (!n) { if (dt < 0) ops.push({ a: stop, b: e.end }); else if (dt > 0) ops.push({ a: e.end, ins: dt }); }
    }
    if (!other) return refusePlan('beatDone');
    tailMove(plan, R, end, map);
    riderPlan(R, map, tmOps(ops)).attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.moves.delete(id); plan.lands.delete(id);
    plan.time = M[from].start; plan.live = line('beatCut', cut);
    return plan;
  };
  S.planBeat = function (R, id, b) {
    const L = FM.layerById(FM.scene, id); if (!L || !FM.beat) return refusePlan('gone');
    if (b) { const now = { type: L.type, mediaRev: L.mediaRev }; FM.beat.put(now, b); if (JSON.stringify(now.beat) === JSON.stringify(L.beat)) return null; }
    const plan = newPlan('Beat'); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.plays = true; plan.touched.add(id);
    plan.writes.push(() => { if (b) FM.beat.put(L, b); else FM.beat.reset(L); });
    plan.live = line(b ? 'beatSet' : 'beatGone');
    return plan;
  };
  Object.assign(S.cmd, {
    beat(id, b, o) { return S.edit('Beat', R => S.planBeat(R, id, b), o); },
    beatCut(id) { return S.edit('Cut the clips to the beat', R => S.planBeatCut(R, id)); }
  });
  const FX_TOGGLES = {
    motionBlur: { types: ['motionflow', 'objectblur'], pick: L => (L.type === 'video' && !L.audioOnly ? 'motionflow' : 'objectblur'), name: 'Motion blur', on: 'motionBlurOn', off: 'motionBlurOff', first: 50,
      dials: [{ type: 'motionflow', way: 'footage', key: 'amount', to: s => 1.5 * Math.pow(s / 50, 2), of: a => 50 * Math.sqrt(a / 1.5) },
        { type: 'objectblur', way: 'clip', key: 'shutter', to: s => 0.75 * Math.pow(s / 50, 4), of: a => 50 * Math.pow(a / 0.75, 0.25) }] },
    smoothSkin: { types: ['softskin'], pick: () => 'softskin', name: 'Smooth skin', on: 'smoothSkinOn', off: 'smoothSkinOff', first: 85, dials: [{ type: 'softskin', key: 'amount', to: s => s / 100, of: a => a * 100 }] }
  };
  S.fxToggleOk = function (L, which) {
    const d = FX_TOGGLES[which], X = FM.fxRegistry;
    return !!(d && L && S.canTransform(L) && X && X.supportsLayer && X.supportsLayer(d.pick(L), L));
  };
  S.fxToggleOn = function (L, which) {
    const d = FX_TOGGLES[which];
    return !!(d && L && d.dials.some(q => dialCan(L, q) && dialLit(L, q).length));
  };
  const dialCan = (L, q) => (q.way !== 'footage' || (L.type === 'video' && !L.audioOnly)) && FM.fxRegistry.supportsLayer(q.type, L), dialLit = (L, q) => fxList(L).filter(f => f && f.type === q.type && f.enabled !== false);
  const dialMade = (f, q) => { const p = FM.fxRegistry.makeInstance(q.type).params || {}; return f.sm === 1 && !FM.isAnimated(f.params[q.key]) && Object.keys(p).every(k => k === q.key || f.params[k] === p[k]); };
  S.fxStrengthOf = function (L, which) {
    const d = FX_TOGGLES[which], on = L && d ? d.dials.filter(q => dialCan(L, q) && dialLit(L, q).length) : []; if (!on.length) return null;
    const p = S.fxPage(L, dialLit(L, on[0])[0]).dials.filter(x => x.key === on[0].key)[0], o = { strength: Math.max(0, Math.min(100, on[0].of(Math.max(0, p ? +p.v : 0)))) };
    if (d.dials.length > 1 && d.dials.every(q => dialCan(L, q))) o.way = on.length > 1 ? 'both' : on[0].way;
    return o;
  };
  S.fxStrengthPut = function (L, which, to) {
    const now = S.fxStrengthOf(L, which);
    FX_TOGGLES[which].dials.forEach(q => {
      if (!dialCan(L, q)) return;
      let lit = dialLit(L, q);
      if (!(to.way ? to.way === 'both' || to.way === q.way : now ? lit.length : true)) {
        if (lit.length) { L.effects = fxList(L).filter(f => lit.indexOf(f) < 0 || !dialMade(f, q)); lit.forEach(f => { f.enabled = false; }); }
        return;
      }
      if (!lit.length) {
        let f = fxList(L).filter(x => x && x.type === q.type).pop();
        if (!f) { f = FM.fxRegistry.makeInstance(q.type); f.sm = 1; L.effects = fxList(L).concat([f]); }
        f.enabled = true; lit = [f]; if (FM.isAnimated(f.params[q.key])) return;
      } else if (now && to.strength === now.strength) return;
      lit.forEach(f => S.fxDialApply(L, f, q.key, +q.to(to.strength).toPrecision(6)));
    });
  };
  S.planFxStrength = function (R, id, which, op) {
    const d = FX_TOGGLES[which], L = byIdMap().get(id), now = L && d ? S.fxStrengthOf(L, which) : null;
    if (!now) return refusePlan(L ? 'itemFxGone' : 'gone');
    if (op.off) return S.planFxToggle(R, id, which, false);
    const to = Object.assign({}, now, op); if (!now.way) delete to.way;
    if (to.way === now.way && to.strength === now.strength) return null;
    const plan = newPlan(d.name); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => S.fxStrengthPut(L, which, to));
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    plan.live = op.way ? line('blurWay', op.way) : line('lightStrength', Math.round(to.strength));
    return plan;
  };
  S.planFxToggle = function (R, id, which, on) {
    const d = FX_TOGGLES[which], L = byIdMap().get(id);
    if (!L || !d) return refusePlan('gone');
    if (!S.fxToggleOk(L, which)) return refusePlan('itemFxUnsuited');
    if (!!on === S.fxToggleOn(L, which)) return refusePlan('nothingChanged');
    const plan = newPlan(on ? d.name : d.name + ' off'); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => {
      if (on) { S.fxStrengthPut(L, which, { strength: d.first }); return; }
      for (let i = L.effects.length - 1; i >= 0; i--) if (L.effects[i] && d.types.indexOf(L.effects[i].type) >= 0) L.effects.splice(i, 1);
    });
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    plan.live = line(on ? d.on : d.off);
    return plan;
  };
  S.soundFxTarget = function (R, id) {
    const L = soundTarget(R, id, byIdMap()), A = FM.audioFxRegistry;
    if (!L || !A || !A.supportsLayer || !A.supportsLayer('eq3', L)) return null;
    const m = FM.media && FM.media.get ? FM.media.get(L.id) : null;
    return (m && m.hasAudio === false) ? null : L;
  };
  const CLEAR_VOICE = [
    { type: 'highpass', params: { freq: 90, q: 0.7 } },
    { type: 'eq3', params: { low: -2, mid: 3, midFreq: 3000, midWidth: 1.5, high: 2 } },
    { type: 'compressor', params: { threshold: -24, ratio: 3, attack: 0.01, release: 0.2, knee: 10 } },
    { type: 'deesser', params: {} }
  ];
  function afxStack(stack) {
    const A = FM.audioFxRegistry, out = [];
    for (let i = 0; i < stack.length; i++) {
      const inst = A && A.makeInstance ? A.makeInstance(stack[i].type) : null;
      if (!inst) return null;
      if (FM.audioFxPresets && FM.audioFxPresets.apply) FM.audioFxPresets.apply(inst, { params: stack[i].params });
      out.push(inst);
    }
    return out;
  }
  S.soundStyles = function () {
    const V = FM.audioVoices;
    if (!V || !V.all) return [];
    return (V.mine ? V.mine() : []).concat(V.all()).map(v => ({ key: v.id, name: v.name, desc: v.desc || '', inst: V.instances(v.id) || [] })).filter(s => s.inst.length);
  };
  function sameFx(f, g) {
    if (!f || !g || f.type !== g.type || f.enabled === false || !f.params) return false;
    return FM.audioFxRegistry.paramsOf(g.type).every(p => { const a = f.params[p.key], b = g.params[p.key]; return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-6; });
  }
  function runsOf(list, stacks) {
    const out = [];
    let i = 0;
    while (i < list.length) {
      let best = null;
      stacks.forEach(s => { if (s.inst.length && i + s.inst.length <= list.length && (!best || s.inst.length > best.inst.length) && s.inst.every((g, k) => sameFx(list[i + k], g))) best = s; });
      if (best) { out.push({ at: i, n: best.inst.length, key: best.key }); i += best.inst.length; } else i++;
    }
    return out;
  }
  const afxList = L => (L && Array.isArray(L.audioFx)) ? L.audioFx : [];
  const clearStacks = () => { const inst = afxStack(CLEAR_VOICE); return inst ? [{ key: 'clear', inst: inst }] : []; };
  S.soundStyleOf = function (L) { const r = runsOf(afxList(L), S.soundStyles()); return r.length ? r[0].key : null; };
  S.clearVoiceOn = function (L) { return runsOf(afxList(L), clearStacks()).length > 0; };
  function afxPlan(name, R, id) {
    const L = S.soundFxTarget(R, id);
    if (!L) return { refuse: refusePlan(byIdMap().get(id) ? 'noSoundFx' : 'gone') };
    const plan = newPlan(name); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(L.id);
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    return { L: L, plan: plan };
  }
  const afxRoom = () => (FM.audioVoices && FM.audioVoices.max) || 16;
  function dropRuns(L, runs) { for (let r = runs.length - 1; r >= 0; r--) L.audioFx.splice(runs[r].at, runs[r].n); }
  S.planClearVoice = function (R, id, on) {
    const p = afxPlan(on ? 'Clear voice' : 'Clear voice off', R, id); if (p.refuse) return p.refuse;
    const L = p.L, list = afxList(L), runs = runsOf(list, clearStacks());
    if (!!on === runs.length > 0) return refusePlan('nothingChanged');
    if (on) {
      const add = afxStack(CLEAR_VOICE);
      if (!add) return refusePlan('noSoundFx');
      if (list.length + add.length > afxRoom()) return refusePlan('soundFxFull');
      p.plan.writes.push(() => { if (!Array.isArray(L.audioFx)) L.audioFx = []; add.forEach(f => L.audioFx.push(f)); });
    } else p.plan.writes.push(() => dropRuns(L, runs));
    p.plan.live = line(on ? 'clearVoiceOn' : 'clearVoiceOff');
    return p.plan;
  };
  S.planSoundStyle = function (R, id, key) {
    const p = afxPlan(key ? 'Sound style' : 'No sound style', R, id); if (p.refuse) return p.refuse;
    const L = p.L, list = afxList(L), styles = S.soundStyles(), runs = runsOf(list, styles);
    if (key ? (runs.length === 1 && runs[0].key === key) : !runs.length) return refusePlan('nothingChanged');
    const st = key ? styles.filter(s => s.key === key)[0] : null;
    if (key && !st) return refusePlan('gone');
    const add = st ? st.inst : [], left = list.length - runs.reduce((a, r) => a + r.n, 0);
    if (left + add.length > afxRoom()) return refusePlan('soundFxFull');
    p.plan.writes.push(() => { if (!Array.isArray(L.audioFx)) L.audioFx = []; dropRuns(L, runs); add.forEach(f => L.audioFx.push(f)); });
    p.plan.live = st ? line('soundStyleSet', st.name) : line('soundStyleOff');
    return p.plan;
  };
  S.quieterState = function (R, id) {
    const L = S.soundFxTarget(R, id), N = FM.noiseReduction;
    if (!L || !N || !N.state || !N.toggle) return null;
    const st = N.state(L);
    return { L: L, on: st === 'on' || st === 'twin', blocked: st === 'blocked' };
  };
  function keepCopyEdits(N, L) {
    const cp = N.isTwin && N.isTwin(L) ? L : (N.twinOf ? N.twinOf(L) : null), src = cp && N.sourceOf ? N.sourceOf(cp) : null;
    if (!cp || !src || src === cp) return;
    const js = v => JSON.stringify(v === undefined ? null : v, FM.jsonReplacer), cl = v => (v && typeof v === 'object') ? JSON.parse(js(v)) : v;
    const vol = cp.volume == null ? 1 : cp.volume;
    if (js(src.volume == null ? 1 : src.volume) !== js(vol)) src.volume = cl(vol);
    S.keysToo(cp, src);
    [['fadeIn', 'fadeInLead'], ['fadeOut', 'fadeOutTail']].forEach(([k, s]) => {
      if ((+src[k] || 0) === (+cp[k] || 0) && (+src[s] || 0) === (+cp[s] || 0)) return;
      src[k] = +cp[k] || 0; if (+cp[s] > 0) src[s] = +cp[s]; else delete src[s];
    });
    const fx = Array.isArray(cp.audioFx) ? cp.audioFx : [];
    if (js(Array.isArray(src.audioFx) ? src.audioFx : []) !== js(fx)) src.audioFx = cl(fx);
    cp.twinSourceWasMuted = !!cp.muted;
  }
  S.isMatch = f => !!f && f.type === 'levels' && f.sm === 1 && typeof f.match === 'string';
  const fxList = l => l && Array.isArray(l.effects) ? l.effects : [], matchFx = l => fxList(l).filter(f => S.isMatch(f) && f.enabled !== false)[0] || null;
  const isTint = f => !!f && f.enabled !== false && ((FM.fxRegistry.get(f.type) || {}).category === 'color' || (f.type === FM.FX_CONTAINER && ((f.effects || []).some(isTint) || ['warmth', 'fade'].some(k => !!(f.params || {})[k]))));
  S.matchOf = function (l) {
    const f = matchFx(l), v = f && f.params && f.params.mix != null ? FM.evalProp(f.params.mix, FM.time || 0) : 100;
    return f ? { from: f.match, v: isFinite(v) ? Math.round(Math.max(0, Math.min(100, v))) : 100 } : null;
  };
  const matchable = l => !!l && (l.type === 'video' || l.type === 'image') && l.audioOnly !== true && !(l.sm && l.sm.snd === true);
  S.matchRefs = function (R, id) {
    const map = byIdMap();
    if (!R.isMain(id) || !matchable(map.get(id))) return [];
    return R.main.filter(e => !e.slot && e.id !== id && matchable(map.get(e.id))).map(e => e.id);
  };
  function matchPics(l) {
    const m = l && FM.media.get(l.id);
    if (!m || !m.el) return [];
    const c = FM.cropOf(l, l.start + l.duration / 2), r = c.full ? { x: 0, y: 0, w: 1, h: 1 } : { x: c.x / m.width, y: c.y / m.height, w: c.w / m.width, h: c.h / m.height };
    const as = x => { const w = x ? x.videoWidth || x.naturalWidth || x.width || 0 : 0, h = x ? x.videoHeight || x.naturalHeight || x.height || 0 : 0; return w > 0 && h > 0 ? [{ el: x, x: r.x * w, y: r.y * h, w: r.w * w, h: r.h * h }] : []; };
    if (l.type === 'image') return as(m.el);
    const f = m.stripFrames || [], dur = +m.duration || +m.el.duration || 0;
    if (!f.length) return as(m._lastFrame).concat(m.el.readyState >= 2 ? as(m.el) : []).slice(0, 1);
    const at = x => dur > 0 ? Math.max(0, Math.min(f.length - 1, Math.floor(x / dur * f.length))) : 0, a = +l.trimStart || 0;
    const lo = at(a), hi = at(a + (+l.duration || 0) * (typeof l.speed === 'number' && l.speed > 0 ? l.speed : 1) - 1e-6), n = Math.min(4, hi - lo + 1), out = [];
    for (let i = 0; i < n; i++) out.push.apply(out, as(f[lo + Math.floor((hi - lo + 1) * (i + 0.5) / n)]));
    return out;
  }
  S.matchShots = function (l, own, one) {
    const fx = fxList(l).filter(f => isTint(f) && !(own && S.isMatch(f))), P = FM.scene.project, id = '_match1243', was = [FM.isolate, FM._fxPreview, FM._fxCompare];
    return matchPics(l).filter((q, i, all) => !one || i === all.length >> 1).map(pic => {
      const k = Math.min(1, 160 / Math.max(pic.w, pic.h)), mk = () => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(pic.w * k)); c.height = Math.max(1, Math.round(pic.h * k)); return c; };
      const c = mk(), g = c.getContext('2d', { willReadFrequently: true });
      try { g.drawImage(pic.el, pic.x, pic.y, pic.w, pic.h, 0, 0, c.width, c.height); } catch (e) { return null; }
      if (!fx.length) return c;
      const out = mk(), o = out.getContext('2d', { willReadFrequently: true }), z = Math.max(P.width, P.height) / Math.max(c.width, c.height), w = c.width * z, h = c.height * z;
      const L = FM.makeLayer('image', { x: w / 2, y: h / 2, start: l.start, duration: l.duration }); L.id = id; L.effects = fx;
      FM.media.set(id, { kind: 'image', el: c, width: w, height: h, duration: 0 });
      FM.isolate = null; FM._fxPreview = null; FM._fxCompare = null;
      try {
        FM.renderScene(o, { project: Object.assign({}, P, { width: w, height: h }), layers: [L] }, l.start + l.duration / 2);
        o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in'; o.drawImage(c, 0, 0);
        return out;
      } catch (e) { return c; } finally { FM.isolate = was[0]; FM._fxPreview = was[1]; FM._fxCompare = was[2]; FM.media.remove(id); }
    }).filter(Boolean);
  };
  S.matchStats = function (shots) {
    const H = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    let n = 0;
    shots.forEach(c => {
      let d;
      try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (e) { return; }
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 128) { H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; n++; }
    });
    if (n < 16) return null;
    const at = (b, q) => { let s = 0; for (let v = 0; v < 256; v++) { s += b[v]; if (s >= n * q) return v; } return 255; };
    return H.map(b => [at(b, 0.03), at(b, 0.5), at(b, 0.97)]);
  };
  S.matchLevels = function (a, b) {
    const p = { channel: 0, inblack: 0, inwhite: 255, gamma: 1, outblack: 0, outwhite: 255, skin: 0, mix: 100 }, lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const edge = (lo, hi, ok) => { for (let n = 0; n < 14; n++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; } return hi; };
    ['r', 'g', 'b'].forEach((c, i) => {
      const half = Math.max(3, (a[i][2] - a[i][0]) / 2), am = lim((a[i][0] + a[i][2]) / 2, half, 255 - half), A = [am - half, a[i][1], am + half];
      const to = lim((b[i][2] - b[i][0]) / 2, half * 0.5, half * 2), bm = lim((b[i][0] + b[i][2]) / 2, Math.min(to, 127.5), Math.max(255 - to, 127.5)), dark = Math.max(0, bm - to), light = Math.min(255, bm + to);
      const want = lim((b[i][1] - b[i][0]) / Math.max(1, b[i][2] - b[i][0]), 0.02, 0.98);
      const fit = (ib, iw) => {
        const x = A.map(v => lim((v - ib) / (iw - ib), 0, 1)), at = g => { const f = x.map(u => Math.pow(u, g)); return (f[1] - f[0]) / (f[2] - f[0]); };
        const g = edge(1 / 1.7, 1 / 0.6, q => at(q) <= want), f0 = Math.pow(x[0], g), k = (light - dark) / (Math.pow(x[2], g) - f0);
        return { g: g, ob: dark - k * f0, ow: dark + k * (1 - f0) };
      };
      let ib = 0, iw = 255;
      for (let n = 0; n < 3; n++) {
        ib = fit(0, iw).ob < 0 ? edge(0, A[0], q => fit(q, iw).ob >= 0) : 0;
        iw = fit(ib, 255).ow > 255 ? 255 - edge(0, 255 - A[2], q => fit(ib, 255 - q).ow <= 255) : 255;
      }
      const f = fit(ib, iw), r = v => Math.round(lim(v, 0, 255));
      Object.assign(p, { ['inblack_' + c]: r(ib), ['inwhite_' + c]: r(iw), ['gamma_' + c]: Math.round(100 / f.g) / 100, ['outblack_' + c]: r(f.ob), ['outwhite_' + c]: r(f.ow) });
    });
    return p;
  };
  async function measureMatch(id, from) {
    const both = () => [id, from].map(k => FM.layerById(FM.scene, k));
    for (const l of both()) {
      const m = l && l.type === 'video' ? FM.media.get(l.id) : null;
      if (m && m.stripFrames === undefined && FM.buildClipStrip && !FM.playing) { try { await FM.buildClipStrip(m, 8); } catch (e) {} }
    }
    const [a, b] = both(), x = a && S.matchStats(S.matchShots(a, true)), y = b && S.matchStats(S.matchShots(b));
    return x && y ? S.matchLevels(x, y) : null;
  }
  const matchGone = l => { if (Array.isArray(l.effects)) l.effects = l.effects.filter(f => !S.isMatch(f)); };
  S.planMatch = function (R, id, op) {
    const l = byIdMap().get(id), f = matchFx(l), now = l && S.matchOf(l);
    if (!l || !R.isMain(id)) return refusePlan('gone');
    const plan = newPlan(op.v != null ? 'Match strength' : op.from == null ? 'Match colour off' : 'Match colour');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    if (op.v != null) {
      const v = Math.max(0, Math.min(100, Math.round(+op.v || 0)));
      if (!f) return refusePlan('gone');
      if (now.v === v) return refusePlan('nothingChanged');
      plan.writes.push(() => { FM.shiftProp(f.params, 'mix', v, FM.time || 0, { min: 0, max: 100 }); });
      plan.live = line('matchSet', v);
    } else if (op.from == null) {
      if (!f) return refusePlan('nothingChanged');
      plan.writes.push(() => matchGone(l));
      plan.live = line('matchOff');
    } else {
      if (!byIdMap().get(op.from)) return refusePlan('gone');
      if (!op.p) return refusePlan('matchNoPic');
      let fx = null;
      try { fx = FM.fxRegistry.makeInstance('levels'); } catch (e) { fx = null; }
      if (!fx) return refusePlan('itemFxUnsuited');
      fx.sm = 1; fx.match = String(op.from); Object.assign(fx.params, op.p, now && now.v > 0 ? { mix: now.v } : {});
      plan.writes.push(() => { matchGone(l); const x = fxList(l), i = x.reduce((k, f, j) => isTint(f) ? j + 1 : k, 0); l.effects = x.slice(0, i).concat([fx], x.slice(i)); });
      plan.live = line('matchOn');
    }
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    return plan;
  };
  let matchTurn = 0;
  Object.assign(S.cmd, {
    async match(id, from) {
      const turn = ++matchTurn;
      if (from == null) return S.edit('Match colour off', R => S.planMatch(R, id, { from: null }));
      const here = FM.startedIn ? FM.startedIn() : null; let p = null;
      S.reading++;
      try { p = await measureMatch(id, from); } finally { S.reading--; }
      if (turn !== matchTurn || (here && FM.stillIn && !FM.stillIn(here))) return false;
      return S.edit('Match colour', R => S.planMatch(R, id, { from: from, p: p }));
    },
    matchMix(id, v) { return S.edit('Match strength', R => S.planMatch(R, id, { v: v })); }
  });
  S.MASK_SOFT = 1.6;
  const maskMade = l => (l && Array.isArray(l.masks) ? l.masks : []).filter(m => m && m.own === 1)[0] || null, maskWide = l => { const z = FM.layerSize(l); return FM.masks.cleanShape({ k: 'box', a: (z.w || 1) / (z.h || 1) }).a; }, MASK_KEYS = ['k', 'x', 'y', 'z', 'r', 'soft', 'out'];
  S.canMask = l => !!l && (l.type === 'video' || l.type === 'image') && !(l.sm && l.sm.bg) && !!(FM.masks && FM.masks.shapePath);
  S.maskOf = function (l) {
    const m = maskMade(l), s = m && Array.isArray(m.path) ? m.shape : null; if (!m || m.enabled === false) return null;
    return { id: m.id, k: s ? s.k : '', x: s ? s.x : 0, y: s ? s.y : 0, z: s ? s.z : 1, r: s ? s.r : 0, soft: Math.round((+m.feather || 0) / S.MASK_SOFT), out: m.invert === true };
  };
  S.maskPut = function (l, to, op) {
    let m = maskMade(l); const first = !S.maskOf(l), has = k => !!op && op[k] != null;
    if (!to) {
      if (!m) return;
      l.masks = l.masks.filter(x => x !== m); if (!l.masks.length) delete l.masks;
      l.effects = fxList(l).filter(f => !(f && f.type === 'penmask' && f.maskId === m.id)); return;
    }
    if (!m) { m = FM.masks.make('add'); m.own = 1; l.masks = (Array.isArray(l.masks) ? l.masks : []).concat([m]); }
    if (!fxList(l).some(f => f && f.type === 'penmask' && f.maskId === m.id)) l.effects = [{ type: 'penmask', maskId: m.id }].concat(fxList(l));
    m.enabled = true; m.invert = to.out === true; if (first || has('soft')) m.feather = Math.max(0, Math.min(100, Math.round(+to.soft || 0))) * S.MASK_SOFT;
    if (has('k')) { m.mode = 'add'; m.opacity = 1; }
    if (!to.k || !['k', 'x', 'y', 'z', 'r'].some(has)) return;
    const was = m.shape; m.shape = FM.masks.cleanShape({ k: to.k, x: to.x, y: to.y, z: to.z, r: to.r, a: was && !has('k') ? was.a : maskWide(l) }); m.path = FM.masks.shapePath(m.shape); m.closed = true;
  };
  S.planMask = function (R, id, op) {
    const l = byIdMap().get(id), now = S.maskOf(l); let to = null;
    if (!l) return refusePlan('gone');
    if (!S.canMask(l)) return refusePlan('maskWhat');
    if (op.k) {
      const first = { x: 0, y: 0, z: 1, r: op.k === 'split' ? 12 : 0 }, put = !now || !now.k || now.k === op.k ? first : { x: now.x, y: now.y, z: now.z, r: now.k === 'split' || op.k === 'split' ? first.r : now.r };
      to = Object.assign({ k: op.k, soft: now ? now.soft : 0, out: !!now && now.out }, put);
    } else if (op.off) { if (!now) return refusePlan('nothingChanged'); }
    else { if (!now) return refusePlan('gone'); to = Object.assign({}, now, op); }
    const m = maskMade(l), came = !op.k || !m || ((m.mode || 'add') === 'add' && (m.opacity == null || +m.opacity === 1) && !!m.shape && m.shape.a === maskWide(l));
    if (to && now && came && MASK_KEYS.every(k => to[k] === now[k])) return null;
    const plan = newPlan(op.off ? 'Mask off' : op.soft != null ? 'Soft edge' : op.out != null ? 'Inside out' : 'Mask');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => S.maskPut(l, to, op));
    plan.live = op.off ? line('maskOff') : op.soft != null ? line('maskSoft', to.soft) : op.out != null ? line(to.out ? 'maskOut' : 'maskIn') : op.k ? line('maskOn') : line('maskMoved');
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    return plan;
  };
  Object.assign(S.cmd, { mask(id, op) { return S.edit('Mask', R => S.planMask(R, id, op)); } });
  S.isLight = f => !!f && f.type === 'relight';
  S.canLight = l => !!l && (l.type === 'video' || l.type === 'image') && !(l.sm && l.sm.bg) && !!FM.LIGHTS;
  const lightFx = l => fxList(l).filter(S.isLight)[0] || null, LIGHT = { x: 50, y: 50, strength: 70, size: 55, warmth: 0 }, LIGHT_KEYS = Object.keys(LIGHT);
  S.lightOf = function (l) {
    const f = lightFx(l); if (!f || f.enabled === false) return null;
    const at = (k, d) => { const v = f.params && f.params[k] != null ? +FM.evalProp(f.params[k], FM.time || 0) : NaN; return isFinite(v) ? v : d; };
    return LIGHT_KEYS.reduce((o, k) => { o[k] = at(k, LIGHT[k]); return o; }, { k: (FM.LIGHTS[Math.round(at('kind', 0))] || FM.LIGHTS[0]).k });
  };
  S.lightPut = function (l, to) {
    if (!to) { l.effects = fxList(l).filter(f => !S.isLight(f)); return; }
    const now = S.lightOf(l) || {}; let f = lightFx(l);
    if (!f) {
      f = FM.fxRegistry.makeInstance('relight'); f.sm = 1; const list = fxList(l).slice(); let i = 0; while (list[i] && list[i].type === 'penmask') i++;
      list.splice(i, 0, f); l.effects = list;
    }
    f.enabled = true;
    if (to.k !== now.k) f.params.kind = Math.max(0, FM.LIGHTS.findIndex(q => q.k === to.k));
    LIGHT_KEYS.forEach(k => { if (to[k] !== now[k]) FM.shiftProp(f.params, k, to[k], FM.time || 0, { min: k === 'warmth' ? -100 : 0, max: 100 }); });
  };
  S.planLight = function (R, id, op) {
    const l = byIdMap().get(id), now = S.lightOf(l), lamp = k => FM.LIGHTS.filter(q => q.k === k)[0] || FM.LIGHTS[0]; let to = null;
    if (!l) return refusePlan('gone');
    if (!S.canLight(l)) return refusePlan('lightWhat');
    if (op.k) {
      const L = lamp(op.k), was = now ? lamp(now.k) : null, same = !!now && now.k === L.k, moved = !!now && !same && (now.x !== was.x || now.y !== was.y);
      to = { k: L.k, x: moved ? now.x : L.x, y: moved ? now.y : L.y, strength: now ? now.strength : LIGHT.strength, size: now && !same ? now.size : LIGHT.size, warmth: now ? now.warmth : LIGHT.warmth };
    } else if (op.off) { if (!now) return refusePlan('nothingChanged'); }
    else { if (!now) return refusePlan('gone'); to = Object.assign({}, now, op); }
    if (to && now && ['k'].concat(LIGHT_KEYS).every(k => to[k] === now[k])) return null;
    const plan = newPlan(op.off ? 'Light off' : 'Lighting');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => S.lightPut(l, to));
    plan.live = op.off ? line('lightOff') : op.k ? line('lightOn', lamp(op.k).name) : op.strength != null ? line('lightStrength', to.strength) : op.warmth != null ? line('lightWarmth', to.warmth) : to.size !== now.size ? line('lightSize', Math.round(to.size)) : line('lightMoved');
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    return plan;
  };
  Object.assign(S.cmd, { light(id, op) { return S.edit('Lighting', R => S.planLight(R, id, op)); } });
  S.fineSpace = fineSpace;
  S.followOf = l => (l && l.sm && l.sm.follow) || null;
  S.canFollow = l => !!l && l.type === 'video' && l.audioOnly !== true && !!FM.follow && S.canTransform(l) && (!!S.followOf(l) || S.read(FM.scene).isMain(l.id));
  S.followStand = function (L) {
    const F = S.followOf(L), K = FM.follow, t = FM.time || 0, b = F && K ? K.boxAt(L, F, t) : null, a = b && K.stand(L, t, [b.x, b.y]), m = a && K.stand(L, t); if (!m) return null;
    return { at: a, put: to => K.putAt(L, t, [m[0] + to[0] - a[0], m[1] + to[1] - a[1]]) };
  };
  S.followPut = function (L, to) {
    const F = FM.follow.clean(to), q = F && FM.follow.lie(L, F, FM.scene); if (!q) return false;
    L.transform.x = q.x; L.transform.y = q.y; if (!L.sm) L.sm = {}; L.sm.follow = F; return true;
  };
  function followOff(L, back) {
    const F = S.followOf(L), t = FM.time || 0; if (!F) return;
    L.transform.x = fineEv(L, 'x', t); L.transform.y = fineEv(L, 'y', t); delete L.sm.follow; if (!Object.keys(L.sm).length) delete L.sm;
    if (!back || !FM.follow) return;
    FM.follow.setZoom(L, F.was[0], t); const q = FM.follow.putAt(L, t, [F.was[1], F.was[2]]); if (q) { L.transform.x = q[0]; L.transform.y = q[1]; }
  }
  const followLies = L => JSON.stringify([FM.scene.project.width, FM.scene.project.height, L.flipH, L.flipV, L.reversed, L.speed, L.crop, L.parent, ['scale', 'scaleX', 'scaleY', 'rotation', 'rotationX', 'rotationY', 'skewX', 'skewY'].map(k => L.transform[k])], FM.jsonReplacer);
  const followPart = L => { const s = +L.start || 0, a = FM.layerLocalTime(L, s), b = FM.layerLocalTime(L, s + Math.max(0, (+L.duration || 0) - 1e-4)); return [Math.min(a, b), Math.max(a, b)]; };
  S.followNow = () => (FM.follow ? FM.scene.layers.filter(S.followOf).map(L => ({ id: L.id, F: L.sm.follow, lies: followLies(L), part: followPart(L) })) : []);
  S.followAnew = function (was, hand) {
    was.forEach(w => {
      const L = FM.layerById(FM.scene, w.id), F = S.followOf(L); if (!F || F !== w.F) return;
      const p = followPart(L); if (hand === w.id) S.followPut(L, followAt(L, F)); else if (followLies(L) !== w.lies || p[0] < w.part[0] - 1e-3 || p[1] > w.part[1] + 1e-3) S.followPut(L, F);
    });
  };
  function followAt(L, F) {
    const K = FM.follow, T = L.transform, P = FM.scene.project, t = FM.time || 0, b = K.boxAt(L, F, t), x = T.x, y = T.y, see = () => K.stand(L, t, [b.x, b.y]), a = b ? see() : null, q = a ? K.lie(L, F, FM.scene) : null; if (!q) return F;
    T.x = q.x; T.y = q.y; const p = see(); T.x = x; T.y = y;
    const d = [a[0] - p[0], a[1] - p[1]]; return Math.abs(d[0]) * P.width < 0.5 && Math.abs(d[1]) * P.height < 0.5 ? F : Object.assign({}, F, { at: [F.at[0] + d[0], F.at[1] + d[1]] });
  }
  const inSimple = () => !!(FM.follow && FM.editor && FM.editor.isSimple && FM.editor.isSimple());
  S.followHand = function (L, moved) { const F = S.followOf(L); if (F && inSimple()) S.followPut(L, moved === false ? F : followAt(L, F)); };
  S.followStep = function (L, dx, dy) {
    if (!S.followOf(L) || !inSimple() || L.parent) return false;
    const t = FM.time || 0; [['x', dx], ['y', dy]].forEach(q => { if (q[1]) FM.shiftTransform(L, q[0], fineEv(L, q[0], t) + q[1], t); }); return true;
  };
  S.followKeep = function () {
    const was = inSimple() ? FM.scene.layers.filter(S.followOf).map(L => [L.id, FM.follow.zoom(L)]) : [];
    return () => was.forEach(q => { const L = FM.layerById(FM.scene, q[0]), F = S.followOf(L); if (!F) return; if (q[1] >= 99.5) FM.follow.setZoom(L, q[1], FM.time || 0); S.followPut(L, F); });
  };
  S.planFollow = function (R, id, op) {
    const p = tfPlan('Keep in frame', R, id); if (p.refuse) return p.refuse;
    const L = p.L, plan = p.plan, K = FM.follow, now = S.followOf(L), t = FM.time || 0;
    if (op.off) { if (!now) return refusePlan('nothingChanged'); plan.writes.push(() => followOff(L, true)); plan.live = line('followOff'); return plan; }
    if (!S.canFollow(L)) return refusePlan('followWhat');
    const z = K.zoom(L), lay = F => { if (!S.followPut(L, F)) throw new Error('Keep in frame: there is no film to go by'); }; if (z == null) return refusePlan('followNone');
    const here = F => { const b = K.boxAt(L, F, t); return (b && K.stand(L, t, [b.x, b.y])) || [0, 0]; };
    if (op.path) {
      const F = Object.assign({ way: op.way, at: [0, 0], was: now ? now.was : [z].concat(K.stand(L, t) || [0, 0]) }, op.path); if (now && now.way === op.way) F.at = now.at; else if (op.way === 'lock') F.at = here(F);
      plan.writes.push(() => { K.setZoom(L, op.zoom, t); lay(F); }); plan.live = line(op.way === 'lock' ? 'followLock' : 'followView');
      if (op.lost != null) { plan.time = op.lost; plan.say = line('followLost', op.lost); }
    } else if (!now) return refusePlan('gone');
    else if (op.way) {
      if (op.way === now.way) return null;
      const F = Object.assign({}, now, { way: op.way, at: op.way === 'lock' ? here(now) : [0, 0] }); plan.writes.push(() => lay(F)); plan.live = line(op.way === 'lock' ? 'followLock' : 'followView');
    } else { if (!(Math.abs(op.zoom - z) >= 0.5)) return null; plan.writes.push(() => { K.setZoom(L, op.zoom, t); lay(now); }); plan.live = line('followZoom', Math.round(op.zoom)); }
    return plan;
  };
  Object.assign(S.cmd, { follow(id, op, o) { return S.edit('Keep in frame', R => S.planFollow(R, id, op), o); } });
  S.isCut = f => !!f && f.type === 'cutout';
  S.canCut = l => !!l && (l.type === 'video' || l.type === 'image') && !(l.sm && l.sm.bg) && !!(FM.cutout && FM.cutout.cut);
  const cutFx = l => { const all = fxList(l).filter(S.isCut); return all.filter(f => f.enabled !== false)[0] || all[0] || null; }, CUT = { edge: -100, soft: 0 }, CUT_KEYS = Object.keys(CUT);
  S.cutOf = function (l) {
    const f = cutFx(l); if (!f || f.enabled === false) return null;
    const at = k => { const v = f.params && f.params[k] != null ? +FM.evalProp(f.params[k], FM.time || 0) : 0; return isFinite(v) ? v : 0; };
    return { k: Math.round(at('keep')) === 1 ? 'background' : 'person', edge: at('edge'), soft: at('soft') };
  };
  S.cutPut = function (l, to) {
    if (!to) { l.effects = fxList(l).filter(f => !S.isCut(f)); return; }
    const now = S.cutOf(l) || {}; let f = cutFx(l);
    if (!f) { f = FM.fxRegistry.makeInstance('cutout'); f.sm = 1; const list = fxList(l).slice(); let i = 0; while (list[i] && list[i].type === 'penmask') i++; list.splice(i, 0, f); l.effects = list; }
    f.enabled = true; f.params = f.params || {}; if (to.k !== now.k) fxList(l).filter(q => q === f || (S.isCut(q) && q.enabled !== false)).forEach(q => { (q.params = q.params || {}).keep = to.k === 'background' ? 1 : 0; });
    CUT_KEYS.forEach(k => { if (to[k] !== now[k]) FM.shiftProp(f.params, k, to[k], FM.time || 0, { min: CUT[k], max: 100 }); });
  };
  S.planCut = function (R, id, op, at) {
    const l = byIdMap().get(id), now = S.cutOf(l), to = op.off ? null : Object.assign({ k: 'person', edge: 0, soft: 0 }, now, op);
    if (!l) return refusePlan('gone');
    if (!S.canCut(l)) return refusePlan('cutWhat');
    if (op.off ? !now : !now && !op.k) return refusePlan(op.off ? 'nothingChanged' : 'gone');
    if (to && now && ['k'].concat(CUT_KEYS).every(k => to[k] === now[k])) return null;
    const plan = newPlan(op.off ? 'Cut-out off' : 'Cut out');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => S.cutPut(l, to)); if (at != null && isFinite(at)) plan.time = at;
    plan.live = op.off ? line('cutOff') : op.k ? line(op.k === 'background' ? 'cutBackground' : 'cutPerson') : op.edge != null ? line('cutEdge', to.edge) : line('cutSoft', to.soft);
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    return plan;
  };
  Object.assign(S.cmd, { cut(id, op, at, o) { return S.edit('Cut out', R => S.planCut(R, id, op, at), o); } });

  Object.assign(S.cmd, {
    fxToggle(id, which, on) { const d = FX_TOGGLES[which]; return S.edit(d ? (on ? d.name : d.name + ' off') : 'Effect', R => S.planFxToggle(R, id, which, on)); },
    fxStrength(id, which, op) { const d = FX_TOGGLES[which]; return S.edit(d ? (op.off ? d.name + ' off' : d.name) : 'Effect', R => S.planFxStrength(R, id, which, op)); },
    clearVoice(id, on) { return S.edit(on ? 'Clear voice' : 'Clear voice off', R => S.planClearVoice(R, id, on)); },
    soundStyle(id, key) { return S.edit(key ? 'Sound style' : 'No sound style', R => S.planSoundStyle(R, id, key)); },
    async quieter(id, opts) {
      const ro = S.roReason(); if (ro) return refuse(ro);
      if (S.running) { S.say(line('wait')); return false; }
      const R = S.classify(FM.scene), q = S.quieterState(R, id), N = FM.noiseReduction;
      if (!q) return refuse(FM.layerById(FM.scene, id) ? 'noSoundFx' : 'gone');
      if (q.blocked) return refuse('quieterBlocked');
      if (S.newerSchema()) return refuse('newer', {}, R);
      const map = byIdMap(), ids = [id, q.L.id, q.L.karaokeOf].filter((x, i, a) => x && a.indexOf(x) === i && map.get(x));
      const lk = ids.filter(x => unitLayers(x, map).some(l => l.locked));
      if (lk.length && !(opts && opts.unlock)) return refuse('locked', { ids: lk, retry: () => S.cmd.quieter(id, { unlock: true }) }, R);
      const bk = S.blockers({ touched: new Set(ids) }); if (bk) return refuse('busy', bk, R);
      const jb = !q.on && N.job ? N.job() : null;
      if (jb) return refuse(jb.layerId === q.L.id ? 'quieterBusyHere' : 'quieterBusy');
      if (q.on) keepCopyEdits(N, q.L);
      let ok = false;
      try { ok = await N.toggle(q.L, q.on ? undefined : (N.settingsFor ? N.settingsFor(q.L) : undefined)); } catch (e) { ok = false; }
      if (ok) {
        const tEl = document.getElementById('toast'), said = (!q.on && tEl) ? String(tEl.textContent || '') : '';
        if (FM.hideToast) FM.hideToast();
        const warn = /^No voice found/.test(said) ? 'quieterNoVoice' : /^No clear pauses/.test(said) ? 'quieterNoPauses' : '';
        if (warn) S.say(line(warn), { ms: 8000, wrap: true });
        else S.say(line(q.on ? 'quieterOff' : 'quieterOn'), { live: true });
      }
      return !!ok;
    }
  });
  S.muteMode = function () { const P = FM.scene && FM.scene.project; return !!(P && P.sm && P.sm.muteClips === true); };
  function muteIfMode(l) { if (S.muteMode() && l && l.type === 'video' && !l.audioOnly && !(l.sm && l.sm.snd === true) && !l.muted) { l.muted = true; S.setFlag(l, 'muteByMode', true); } }
  S.planMuteClips = function (R, on) {
    const map = byIdMap(), clips = R.main.filter(e => !e.slot).map(e => map.get(e.id)).filter(Boolean);
    if (!clips.length) return refusePlan('noClipHere');
    const P = FM.scene.project;
    if (!!on === S.muteMode()) return refusePlan('nothingChanged');
    const plan = newPlan(on ? 'Mute clip sound' : 'Clip sound back on'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    clips.forEach(l => plan.touched.add(l.id));
    plan.writes.push(() => {
      if (on) {
        clips.forEach(l => { if (l.type === 'video' && !l.audioOnly && !l.muted) { l.muted = true; S.setFlag(l, 'muteByMode', true); } });
        if (!P.sm || typeof P.sm !== 'object' || Array.isArray(P.sm)) P.sm = {};
        P.sm.muteClips = true;
      } else {
        clips.forEach(l => {
          if (!(l.sm && l.sm.muteByMode)) return;
          const hasTwin = twinsOf(R, R.main[mainIdx(R, l.id)], map).length > 0 || FM.scene.layers.some(t => t.karaokeOf === l.id);
          S.setFlag(l, 'muteByMode', false);
          if (l.muted && !hasTwin) l.muted = false;
        });
        if (P.sm) { delete P.sm.muteClips; if (!Object.keys(P.sm).length) delete P.sm; }
      }
    });
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    plan.live = line(on ? 'clipsMuted' : 'clipsHeard');
    return plan;
  };
  S.linkMode = function () { const P = FM.scene && FM.scene.project; return !(P && P.sm && P.sm.unlinked === true); };
  S.planLink = function (R, on) {
    const P = FM.scene.project;
    if (!!on === S.linkMode()) return refusePlan('nothingChanged');
    const plan = newPlan(on ? 'Link on' : 'Link off'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    plan.writes.push(() => {
      if (!on) {
        if (!P.sm || typeof P.sm !== 'object' || Array.isArray(P.sm)) P.sm = {};
        P.sm.unlinked = true;
      } else if (P.sm) { delete P.sm.unlinked; if (!Object.keys(P.sm).length) delete P.sm; }
    });
    plan.live = line(on ? 'linksOn' : 'linksOff');
    return plan;
  };
  S.CAPTION_LOOKS = [
    { key: 'clean',     text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: true, width: 5, color: '#000000' } }, hl: null },
    { key: 'bold',      text: { fontFamily: 'Impact, sans-serif', bold: false, italic: false, color: '#ffffff', letterSpacing: 1, stroke: { enabled: true, width: 10, color: '#000000' } }, hl: null },
    { key: 'spoken',    text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: true, width: 6, color: '#000000' } }, hl: { unit: 0, style: 0, color: '#ffd23f' } },
    { key: 'wordbox',   text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, hl: { unit: 0, style: 1, boxcolor: '#7c3aed', padding: 12, radius: 14 } },
    { key: 'plate',     text: { fontFamily: 'Helvetica, Arial, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: false, width: 6, color: '#000000' } }, hl: { unit: 2, style: 1, boxcolor: '#111111', padding: 16, radius: 10 } },
    { key: 'underline', text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: true, width: 5, color: '#000000' } }, hl: { unit: 0, style: 2, color: '#ffd23f', padding: 6 } },
    { key: 'pop',       text: { fontFamily: 'Inter, sans-serif', bold: true, italic: false, color: '#ffffff', letterSpacing: 0, stroke: { enabled: true, width: 7, color: '#000000' } }, hl: { unit: 0, style: 3, color: '#ffffff', grow: 125 } },
    { key: 'serif',     text: { fontFamily: 'Georgia, serif', bold: false, italic: true, color: '#f5f0e6', letterSpacing: 0, stroke: { enabled: true, width: 3, color: '#000000' } }, hl: null }
  ];
  const ownHl = L => (Array.isArray(L.effects) ? L.effects : []).filter(e => e && e.type === 'wordhighlight' && e.sm === 1);
  S.captionLookOf = function (L) {
    if (!L) return '';
    const hl = ownHl(L);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const hit = S.CAPTION_LOOKS.filter(k => wearsText(L, k.text)
      && (k.hl ? hl.length === 1 && (() => { const want = Object.assign({ follow: 1 }, k.hl); return Object.keys(want).every(p => same(hl[0].params && hl[0].params[p], want[p])); })() : hl.length === 0))[0];
    return hit ? hit.key : '';
  };
  S.planCaptionLook = function (R, id, key) {
    const L = FM.layerById(FM.scene, id), look = S.CAPTION_LOOKS.filter(x => x.key === key)[0];
    if (!L || L.type !== 'text' || !Array.isArray(L.captions)) return refusePlan('captionGone');
    if (!look) return refusePlan('nothingChanged');
    if (S.captionLookOf(L) === key) return refusePlan('nothingChanged');
    let inst = null;
    if (look.hl) {
      try { inst = FM.fxRegistry.makeInstance('wordhighlight'); } catch (e) { inst = null; }
      if (!inst || !inst.params) return refusePlan('itemFxUnsuited');
      Object.assign(inst.params, { follow: 1 }, look.hl);
      inst.sm = 1;
    }
    const plan = newPlan('Caption look'); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => {
      Object.keys(look.text).forEach(f => { L[f] = f === 'stroke' ? Object.assign({}, look.text.stroke) : look.text[f]; });
      L.effects = (Array.isArray(L.effects) ? L.effects : []).filter(e => !(e && e.type === 'wordhighlight' && e.sm === 1));
      if (inst) L.effects.push(inst);
    });
    plan.live = line('captionLookSet', ((FM.spineWords && FM.spineWords.tools && FM.spineWords.tools.capLooks) || {})[key] || key);
    return plan;
  };
  FM.captionLooks = { list: S.CAPTION_LOOKS, of: S.captionLookOf, plan: S.planCaptionLook };
  S.planReplace = function (R, id, nrec) {
    const map = byIdMap(), L = map.get(id);
    if (!L || !nrec) return refusePlan('gone');
    if (L.type === 'text' || L.type === 'shape' || L.type === 'null' || L.type === 'group' || L.type === 'camera') return refusePlan('replaceBlock');
    const main = R.isMain(id), i = main ? mainIdx(R, id) : -1, ml = MINLEN();
    const d0 = +L.duration || 0;
    let nd = d0;
    if (nrec.kind === 'video' && nrec.duration > 0) {
      const tr = Math.max(0, Math.min(+L.trimStart || 0, nrec.duration - 0.05));
      const avail = FM.maxDurForSource ? FM.maxDurForSource(L, nrec.duration - tr) : (nrec.duration - tr) / (FM.speedAt(L, +L.start || 0) || 1);
      nd = Math.max(0.1, Math.min(d0, avail));
    }
    const dt = nd - d0;
    const plan = newPlan('Replace clip'); plan.touched.add(id); plan.mints = true; plan.keepSel = true; plan.arranges = main && dt < -1e-9; plan.adopts = plan.arranges;
    if (S.matchOf(L)) plan.writes.push(() => matchGone(L));
    if (S.followOf(L)) plan.pre.push(() => followOff(L, true));
    let twins = [];
    if (main) {
      const c = R.main[i], n = R.main[i + 1] || null;
      twins = twinsOf(R, c, map);
      twins.forEach(t => plan.touched.add(t.id));
      if (dt < -1e-9) {
        if (nd < ml - SLACK) return refusePlan('shortSource');
        if (n && n.seam && n.seam.kind === 'blend') {
          if (nd < 2 * n.seam.amt - SLACK) return refusePlan('fadesNext');
          if (blendOwner(c, n, map) === L) return refusePlan('fadeOwned', { a: S.itemWord(L, R), b: S.itemWord(map.get(n.id), R) });
        }
        if (i > 0 && c.seam && c.seam.kind === 'blend' && nd < 2 * c.seam.amt - SLACK) return refusePlan('fadesBefore');
        const rdR = riderPlan(R, map, tmShift(c.start + d0, dt));
        rdR.attach(plan);
        const newEnd = c.start + nd, twinIds = new Set(twins.map(t => t.id));
        (R.followers[c.id] || []).forEach(fid => {
          if (twinIds.has(fid)) return;
          const f = map.get(fid), u = R.units[fid]; if (!f) return;
          const fs = +f.start || 0, fd = +f.duration || 0;
          if (fs >= newEnd - R.eps) {
            const s2 = Math.max(c.start, newEnd - fd); addLand(plan, fid, s2);
            if (u && u.kind === 'effect' && fs + fd <= c.end + 1e-9) plan.writes.push(() => { f.duration = Math.max(ml, Math.min(fd, newEnd - s2)); });
          } else if (u && u.kind === 'effect' && fs + fd <= c.end + 1e-9 && fs + fd > newEnd + 1e-9) {
            plan.touched.add(fid); plan.writes.push(() => { f.duration = Math.max(ml, newEnd - fs); });
          }
        });
        const rp = ripple(plan, R, i + 1, dt, new Set([c.id].concat(twins.map(t => t.id))), newEnd, false);
        tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
        const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
        plan.pulse = [c.id];
      }
    } else if (L.sm && L.sm.tail && Math.abs(dt) > 1e-9) plan.writes.push(() => { S.setFlag(L, 'tail', false); });
    plan.pre.push(async () => {
      FM._importing = (FM._importing || 0) + 1;
      try {
        await FM.swapInMedia(id, nrec, { noSave: true, simple: true });
        for (const t of twins) {
          let r2 = null; try { r2 = nrec.file ? await FM.loadVideoFile(nrec.file) : null; } catch (e) { r2 = null; }
          if (r2 && gone() && FM.letGoMedia) FM.letGoMedia(r2);
          stays(); if (r2) await FM.swapInMedia(t.id, r2, { noSave: true, noLib: true, simple: true });
        }
      } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
    });
    plan.live = line('replaced', S.itemWord(L, R));
    return plan;
  };
  S.planSort = function (R) {
    const map = byIdMap(), clips = R.main.filter(e => !e.slot);
    if (R.main.some(e => e.slot) || R.main.some(e => e.seam && e.seam.kind === 'blend') || clips.some(e => { const l = map.get(e.id); return !l || l.type === 'group'; })) return refusePlan('sortFade');
    const dated = clips.filter(e => Number.isFinite(+map.get(e.id).taken)), undated = clips.filter(e => !Number.isFinite(+map.get(e.id).taken));
    if (dated.length < 2) return refusePlan('inOrder');
    const idx = new Map(clips.map((e, i) => [e.id, i]));
    dated.sort((a, b) => (+map.get(a.id).taken - +map.get(b.id).taken) || (idx.get(a.id) - idx.get(b.id)));
    const order = dated.concat(undated);
    if (order.every((e, i) => e.id === clips[i].id)) return refusePlan('inOrder');
    const plan = newPlan('Sort ' + clips.length + ' clips by date');
    let cursor = clips[0].start, closed = 0;
    const off = new Map();
    order.forEach(e => {
      const ns = cursor, d = ns - e.start, len = e.end - e.start;
      off.set(e.id, d);
      addLand(plan, e.id, ns);
      (R.followers[e.id] || []).forEach(f => { if (d) addMove(plan, f, d); });
      cursor = ns + len;
    });
    clips.forEach((e, i) => { const nx = clips[i + 1]; if (nx && Math.abs(nx.start - e.end) > R.eps) closed++; });
    tailMove(plan, R, cursor, map);
    const pieces = [{ lo: 0, hi: clips[0].start, off: 0 }];
    clips.forEach((e, i) => { const nx = clips[i + 1]; pieces.push({ lo: e.start, hi: nx ? nx.start : BIG, off: off.get(e.id) }); });
    riderPlan(R, map, tmPieces(pieces)).attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = clips[0].start;
    plan.say = line('sorted', clips.length) + (closed ? ' · ' + line('gapsClosed', closed) : '');
    plan.pulse = clips.map(e => e.id);
    return plan;
  };
  S.planRideVol = function (R, id, on) {
    const map = byIdMap(), L = soundTarget(R, id, map);
    if (!L || !(L.sm && L.sm.stay)) return refusePlan('gone');
    if (!!(L.sm && L.sm.rideVol) === !!on) return refusePlan('nothingChanged');
    const plan = newPlan(on ? 'Keep volume with the clips' : 'Leave volume where it is'); plan.arranges = false; plan.adopts = false; plan.touched.add(L.id); plan.keepSel = true;
    plan.writes.push(() => { S.setFlag(L, 'rideVol', !!on); });
    plan.live = line(on ? 'rideVolOn' : 'rideVolOff');
    return plan;
  };
  S.canArrange = function (id, o) {
    const ro = S.roReason(); if (ro) return ro;
    if (S.newerSchema()) return 'newer';
    const g = (o && o.look) ? '' : S.arrangeGate();
    if (g) return g;
    const map = byIdMap(); if (!map.get(id)) return 'gone';
    if (unitLayers(id, map).some(l => l.locked)) return 'locked';
    if (S.blockers({ touched: new Set([id]) })) return 'busy';
    return null;
  };
  S.explain = function (kind, id, retry) { return refuse(kind, { ids: [id], retry: retry }, S.classify(FM.scene)); };
  S.moveTargetFor = function (R, id, tc) {
    const i = mainIdx(R, id); if (i < 0) return -1;
    for (let k = 0; k < R.main.length; k++) {
      const e = R.main[k]; if (e.slot || k === i) continue;
      if (tc < (e.start + e.end) / 2) return k;
    }
    return R.main.length;
  };
  S.planMoveItem = function (R, id, ns) {
    const map = byIdMap(), l = map.get(id), u = R.units[id];
    if (!l || !u || R.isMain(id)) return refusePlan('gone');
    ns = Math.max(0, +ns);
    const d = ns - (+l.start || 0);
    if (!(Math.abs(d) > 1e-6)) return refusePlan('noMove');
    const plan = newPlan('Move item');
    unitLayers(id, map).forEach(m => addMove(plan, m.id, d));
    plan.touched.add(id);
    if (l.sm && l.sm.whole) plan.writes.push(() => { S.setFlag(l, 'whole', false); });
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    plan.time = ns;
    plan.live = line('itemMoved', S.itemWord(l, R), ns);
    plan.pulse = [id];
    return plan;
  };
  S.planTrimItem = function (R, id, side, t) {
    const map = byIdMap(), L = map.get(id), u = R.units[id];
    if (!L || !u || R.isMain(id)) return refusePlan('gone');
    if (L.type === 'group' || L.type === 'camera' || u.kind === 'captions' || u.kind === 'block' || u.kind === 'fullOnly' || u.kind === 'undecided' || (L.sm && L.sm.twin) || S.isTwinOf(L, null, R.eps)) return refusePlan('trimBlock');
    if (side !== 'head' && side !== 'tail') return refusePlan('gone');
    const s = +L.start || 0, d = +L.duration || 0, ml = MINLEN();
    if (side === 'tail' && t - s < ml - SLACK) return refusePlan('trimEdge');
    if (side === 'head' && (s + d) - t < ml - SLACK) return refusePlan('trimEdge');
    const r = FM.trimClipEdge(L, side, side === 'tail' ? t - (s + d) : t - s, srcDurOf(L));
    if (Math.abs(r.landed) < 1e-9) return refusePlan((side === 'tail' ? t > s + d : t < s) ? 'shortSource' : 'nothingMore');
    const plan = newPlan('Trim item'); plan.arranges = false; plan.adopts = false; plan.touched.add(id); plan.keepSel = true;
    plan.writes.push(() => {
      L.duration = r.duration; if (L.type === 'video') L.trimStart = r.trimStart;
      if (side === 'head') { L.start = r.start; if (FM.shiftLayerFxClock) FM.shiftLayerFxClock(L, r.fxShift); }
      if (L.sm && L.sm.whole) S.setFlag(L, 'whole', false);
    });
    plan.after = () => { if (FM.reconcileAudio) FM.reconcileAudio(); };
    plan.live = line('trimmed', S.itemWord(L, R));
    plan.pulse = [id];
    return plan;
  };
  Object.assign(S.cmd, {
    trimItem(id, side, t) { return S.edit('Trim item', R => S.planTrimItem(R, id, side, t)); },
    moveTo(id, j) { return S.edit('Move clip', R => S.planReorder(R, id, j)); },
    moveItem(id, ns) { return S.edit('Move item', R => S.planMoveItem(R, id, ns)); }
  });

  Object.assign(S.cmd, {
    sortByDate() { return S.edit('Sort by date', R => S.planSort(R)); },
    rideVol(id, on) { return S.edit(on ? 'Keep volume with the clips' : 'Leave volume where it is', R => S.planRideVol(R, id, on)); },
    append(files) { return afterRead(files, picked => S.edit('Add clips', R => S.planAppend(R, picked))); },
    insert(files, j) { return afterRead(files, picked => S.edit('Add clips', R => S.planInsert(R, picked, j))); },
    move(id, dir) { return S.edit('Move clip', R => { const j = S.moveIndexFor(R, id, dir); return j < 0 ? refusePlan(dir < 0 ? 'atStart' : 'atEnd') : S.planReorder(R, id, j); }); },
    lift(id) { return S.edit('Lift off', R => S.planLift(R, id)); },
    intoRow(id) { return S.edit('Put in the clip row', R => S.planIntoRow(R, id)); },
    stay(id, on) { return S.edit(on ? 'Stay put' : 'Follow clip', R => S.planStay(R, id, on)); },
    stayMany(ids, on) { ids = ids.slice(); return S.edit(on ? 'Stay put' : 'Follow clip', R => S.planStayMany(R, ids, on)); },
    z(id, dir) { return S.edit(dir > 0 ? 'Forward' : 'Back', R => S.planZ(R, id, dir)); },
    closeAll() { return S.edit('Close all gaps', R => S.planCloseAll(R)); },
    endWithVideo() { return S.edit('End with the video', R => S.planEndWithVideo(R)); },
    cutAtEnd(id) { return S.edit('Cut at the end', R => S.planCutAtEnd(R, id)); },
    addText(lookKey) { const look = lookKey ? S.TITLE_LOOKS.filter(x => x.key === lookKey)[0] || null : null; return S.edit('Add text', R => S.planAddText(R, look)); },
    addOverlay(files) { return afterRead(files, picked => S.edit('Add overlay', R => S.planAddOverlay(R, picked))); },
    addSticker(file, at, ours) { return afterRead([file], picked => { if (ours) picked.clips.forEach(c => { c.rec.sticker = true; }); return S.edit('Add sticker', R => S.planAddOverlay(R, picked, { at: at })); }); },
    addStickerRec(rec, at) { return rec ? S.edit('Add sticker', R => S.planAddOverlay(R, { clips: [{ rec: rec, len: FM.defaultLayerDuration() }], sounds: [], failed: [] }, { at: at })) : Promise.resolve(false); },
    addOverlayRec(rec) {
      if (!rec) return Promise.resolve(false);
      const picture = rec.kind === 'image' || (rec.width > 0 && rec.height > 0);
      const len = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : FM.defaultLayerDuration();
      const picked = picture ? { clips: [{ rec: rec, len: len }], sounds: [], failed: [] } : { clips: [], sounds: [{ rec: rec, len: len }], failed: [] };
      const queued = picture && S.running && S.queue.length < 4;
      const p = S.edit('Add overlay', R => S.planAddOverlay(R, picked));
      return queued ? Promise.resolve(true) : p;
    },
    addClipRec(rec) {
      if (!rec) return Promise.resolve(false);
      const picture = rec.kind === 'image' || (rec.width > 0 && rec.height > 0);
      const len = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : FM.defaultLayerDuration();
      const picked = picture ? { clips: [{ rec: rec, len: len }], sounds: [], failed: [] } : { clips: [], sounds: [{ rec: rec, len: len }], failed: [] };
      const queued = S.running && S.queue.length < 4;
      const p = S.edit('Add clips', R => {
        const t = FM.time || 0, clips = R.main.filter(e => !e.slot);
        const inside = clips.length && t > clips[0].start + R.eps && t < R.trackEnd - R.eps;
        return inside ? S.planInsert(R, picked, S.insertIndexAt(R, t)) : S.planAppend(R, picked);
      });
      return queued ? Promise.resolve(true) : p;
    },
    addClipRecs(recs, where) {
      recs = (recs || []).filter(Boolean);
      if (!recs.length) return Promise.resolve(false);
      const picked = { clips: [], sounds: [], failed: [] };
      recs.forEach(rec => {
        const picture = rec.kind === 'image' || (rec.width > 0 && rec.height > 0);
        const len = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : FM.defaultLayerDuration();
        (picture ? picked.clips : picked.sounds).push({ rec: rec, len: len });
      });
      const queued = S.running && S.queue.length < 4;
      const p = S.edit('Add clips', R => {
        if (where === 'end') return S.planAppend(R, picked);
        if (typeof where === 'number' && where >= 0) return S.planInsert(R, picked, Math.floor(where));
        const t = FM.time || 0, clips = R.main.filter(e => !e.slot);
        const inside = clips.length && t > clips[0].start + R.eps && t < R.trackEnd - R.eps;
        return inside ? S.planInsert(R, picked, S.insertIndexAt(R, t)) : S.planAppend(R, picked);
      });
      return queued ? Promise.resolve(true) : p;
    },
    placeDrawing(id) { return S.edit('Draw', R => S.planPlaceDrawing(R, id)); },
    addMusic(files) { return afterRead(files, picked => S.edit('Add music', R => S.planAddMusic(R, picked))); },
    length(id, newDur) { return S.edit('Trim clip', R => S.planTrimTail(R, id, newDur, { typed: true })); },
    trimStartBy(id, h) { return S.edit('Trim clip', R => S.planTrimHead(R, id, h, { typed: true })); },
    speed(id, sp, plain) {
      return S.edit('Change speed', R => {
        const plan = R.isMain(id) ? S.planSpeed(R, id, sp) : S.planSpeedItem(R, id, sp);
        if (plain && plan && plan.writes) plan.writes.push(() => { const l = FM.layerById(FM.scene, id); if (l && l.frameBlend) l.frameBlend = false; });
        return plan;
      });
    },
    useOneSpeed(id) { return S.edit('Use one speed', R => S.planUseOneSpeed(R, id)); },
    volume(id, v) { return S.edit('Change volume', R => S.planVolume(R, id, v)); },
    fade(id, which, sec) { return S.edit('Change fade', R => S.planFade(R, id, which, sec)); },
    reverse(id) { return S.edit('Reverse', R => S.planReverse(R, id)); },
    takeSoundOut(id) { return S.edit('Take sound out', R => S.planTakeSound(R, id)); },
    putSoundBack(id) { return S.edit('Put sound back', R => S.planPutSoundBack(R, id)); },
    muteClips(on) { return S.edit(on ? 'Mute clip sound' : 'Clip sound back on', R => S.planMuteClips(R, on)); },
    link(on) { return S.edit(on ? 'Link on' : 'Link off', R => S.planLink(R, on)); },
    captionLook(id, key) { return S.edit('Caption look', R => S.planCaptionLook(R, id, key)); },
    replace(id, nrec) { return S.edit('Replace clip', R => S.planReplace(R, id, nrec)); },
    async pickReplace(id) {
      const pid = FM.startedIn ? FM.startedIn() : null;
      const nrec = await FM.pickReplacement(id);
      if (!nrec) return false;
      if (FM.stillIn && !FM.stillIn(pid)) { if (FM.letGoMedia) FM.letGoMedia(nrec); return false; }
      return S.cmd.replace(id, nrec);
    }
  });
  S.blockersForLayers = function (ids) { return S.blockers({ touched: new Set(ids || []) }); };
  S.undoBlocked = function (b) {
    if (FM.editor && FM.editor.isSimple && FM.editor.isSimple()) refuse('busy', b, S.read(FM.scene));
    else if (FM.toast) FM.toast("Can't undo: it has changed since");
  };
  S.undoGate = function () { return S.arrangeGate(); };
  const isPicLayer = l => !!l && (l.type === 'video' || l.type === 'image' || l.type === 'shape') && l.audioOnly !== true;
  S.joinInto = function (R, id, map) {
    const i = mainIdx(R, id);
    if (i < 1) return null;
    const e = R.main[i], prev = R.main[i - 1];
    if (!e || e.slot || !prev || prev.slot || !e.seam || e.seam.kind !== 'join') return null;
    const get = x => (map && map.get) ? map.get(x) : FM.layerById(FM.scene, x);
    if (!isPicLayer(get(prev.id)) || !isPicLayer(get(e.id))) return null;
    return { inc: e.id, out: prev.id };
  };
  function stampSmV() { const P = FM.scene.project; if (P && P.sm && typeof P.sm === 'object' && !(P.sm.v >= FM.SM_V)) P.sm.v = FM.SM_V; }
  S.planTransition = function (R, id, type, d) {
    const map = byIdMap(), L = map.get(id);
    if (!L) return refusePlan('gone');
    if (!S.joinInto(R, id, map)) return refusePlan('noTransition');
    const none = type == null || type === 'none';
    if (!none && FM.TR_TYPES.indexOf(type) < 0) return refusePlan('gone');
    const cur = L.trIn || null;
    const want = (d == null || !isFinite(+d)) ? (cur ? cur.d : FM.TR_DEFAULT) : +d;
    const len = none ? 0 : Math.round(Math.max(FM.TR_MIN, Math.min(FM.TR_MAX, want)) * 10) / 10;
    if (none ? !cur : (cur && cur.type === type && Math.abs(cur.d - len) < 1e-9)) return refusePlan('nothingChanged');
    const plan = newPlan(none ? 'No transition' : 'Transition');
    plan.arranges = false; plan.adopts = true; plan.touched.add(id); plan.keepSel = true; plan.keepsTransitions = true;
    plan.writes.push(() => { if (none) delete L.trIn; else { L.trIn = { type: type, d: len }; stampSmV(); } });
    plan.live = none ? line('trNone') : line('trSet', type, len);
    return plan;
  };
  S.planTransitionAll = function (R, id) {
    const map = byIdMap(), L = map.get(id);
    if (!L || !L.trIn) return refusePlan('gone');
    const tr = { type: L.trIn.type, d: L.trIn.d }, ids = [];
    let cuts = 0;
    R.main.forEach(e => {
      if (e.slot || !S.joinInto(R, e.id, map)) return;
      cuts++;
      const l = map.get(e.id);
      if (e.id !== id && l && !(l.trIn && l.trIn.type === tr.type && l.trIn.d === tr.d)) ids.push(e.id);
    });
    if (!ids.length) return refusePlan('nothingChanged');
    const plan = newPlan('Transition on every cut');
    plan.arranges = false; plan.adopts = true; plan.keepSel = true; plan.keepsTransitions = true;
    ids.forEach(x => plan.touched.add(x));
    plan.writes.push(() => { ids.forEach(x => { const l = map.get(x); if (l) l.trIn = { type: tr.type, d: tr.d }; }); stampSmV(); });
    plan.live = line('trAll', cuts);
    return plan;
  };
  S.planTurnIntoTransition = function (R, id) {
    const map = byIdMap(), j = mainIdx(R, id);
    if (j < 1) return refusePlan('noSeam');
    const e = R.main[j], pe = R.main[j - 1], sm = e.seam;
    if (!sm || sm.kind !== 'blend' || e.slot || pe.slot) return refusePlan('noSeam');
    const La = map.get(pe.id), Lb = map.get(e.id), amt = sm.amt, half = amt / 2;
    if (!La || !Lb || La.type === 'group' || Lb.type === 'group') return refusePlan('splitBlock');
    if (!isPicLayer(La) || !isPicLayer(Lb) || !(amt >= FM.TR_MIN - 1e-9)) return refusePlan('noTransition');
    const owner = blendOwner(pe, e, map), lo = e.start - R.eps, hi = pe.end + R.eps;
    const rA = FM.trimClipEdge(La, 'tail', -half, srcDurOf(La)), rB = FM.trimClipEdge(Lb, 'head', half, srcDurOf(Lb));
    if (Math.abs(rA.duration - (La.duration - half)) > 1e-6 || Math.abs(rB.landed - half) > 1e-6) return refusePlan('nothingMore');
    const plan = newPlan('Turn into a transition'); plan.touched.add(pe.id); plan.touched.add(e.id);
    const twA = twinsOf(R, pe, map), twB = twinsOf(R, e, map), twIds = new Set(twA.concat(twB).map(t => t.id));
    const M = La.start + rA.duration, dB = Lb.start + Lb.duration - M;
    plan.writes.push(() => {
      stripOwned(owner, lo, hi, owner === Lb ? 'in' : 'out');
      [La].concat(twA).forEach(x => { x.duration = rA.duration; if (x.type === 'video') x.trimStart = rA.trimStart; });
      [Lb].concat(twB).forEach(x => { x.start = M; x.duration = dB; if (x.type === 'video') x.trimStart = rB.trimStart; if (FM.shiftLayerFxClock) FM.shiftLayerFxClock(x, rB.fxShift); });
      Lb.trIn = { type: 'crossfade', d: Math.round(Math.min(FM.TR_MAX, Math.max(FM.TR_MIN, amt)) * 10) / 10 };
      stampSmV();
    });
    twA.concat(twB).forEach(t => plan.touched.add(t.id));
    (R.followers[e.id] || []).forEach(fid => {
      if (twIds.has(fid)) return;
      const f = map.get(fid); if (!f) return;
      if ((+f.start || 0) < M - R.eps) addLand(plan, fid, M);
    });
    plan.keepsTransitions = true;
    plan.live = line('trTurned');
    return plan;
  };
  S.trPairs = function () {
    const m = new Map();
    FM.scene.layers.forEach(l => { if (l.trIn) { const o = FM.transitionOutOf ? FM.transitionOutOf(FM.scene, l) : null; m.set(l.id, o ? o.id : null); } });
    return m;
  };
  S.dropStaleTransitions = function (pre) {
    let n = 0;
    FM.scene.layers.forEach(l => {
      if (!l.trIn) return;
      const o = FM.transitionOutOf ? FM.transitionOutOf(FM.scene, l) : null;
      if (!pre.has(l.id) || !o || pre.get(l.id) !== o.id) { delete l.trIn; n++; }
    });
    return n;
  };
  function putPlayhead(t) {
    if (!Number.isFinite(+t) || FM.playing) return;
    FM.time = Math.max(0, Math.min((FM.scene.project && FM.scene.project.duration) || 0, +t));
    if (FM.seekVideosToTime) FM.seekVideosToTime();
    if (FM.timeline && FM.timeline.updatePlayhead) FM.timeline.updatePlayhead();
    if (FM.updateReadout) FM.updateReadout();
    if (FM.requestRender) FM.requestRender();
  }
  S.undoSaid = function (ls, kind) {
    if (ls && Array.isArray(ls.at) && FM.editor && FM.editor.isSimple && FM.editor.isSimple()) putPlayhead(kind === 'redo' ? ls.at[1] : ls.at[0]);
    if (!ls || !(ls.soft || ls.adoptKept) || !(FM.editor && FM.editor.isSimple && FM.editor.isSimple())) return;
    const who = ls.who ? S.nameWord(ls.who) : '';
    let text = !ls.soft ? line('undid') : who ? line('undidExcept', who) : line('undidExceptSome');
    if (ls.adoptKept) text += ' · ' + line('adoptStays');
    S.say(text, { title: ls.soft ? line('undidTitle', ls.label || '', ls.who || '') : text, refusal: 'softUndo',
      buttons: (ls.soft && ls.arr && kind === 'undo') ? [{ label: line('closeGaps'), fn: () => S.cmd.closeAll() }] : [] });
  };
  S.undoRefused = function (why) {
    if (FM.editor && FM.editor.isSimple && FM.editor.isSimple()) refuse(why || 'live');
    else if (FM.toast) FM.toast("Can't undo: it has changed since");
  };
  const ADJ_NAME = 'Adjust';
  const LOOK_ADJ = [
    { key: 'exposure', g: 'light', type: 'exposure', p: 'stops', zero: 0, span: 2, lo: -100, word: 'adjExposure' },
    { key: 'bright', g: 'light', type: 'brightness', p: 'amount', zero: 1, span: 0.5, lo: -100, word: 'adjBright' },
    { key: 'contrast', g: 'light', type: 'contrast', p: 'amount', zero: 1, span: 0.5, lo: -100, word: 'adjContrast' },
    { key: 'highlights', g: 'light', type: 'highlightsshadows', p: 'highlights', zero: 0, span: 100, lo: -100, word: 'adjHighlights' },
    { key: 'shadows', g: 'light', type: 'highlightsshadows', p: 'shadows', zero: 0, span: 100, lo: -100, word: 'adjShadows' },
    { key: 'whites', g: 'light', type: 'highlightsshadows', p: 'whites', zero: 0, span: 100, lo: -100, word: 'adjWhites' },
    { key: 'blacks', g: 'light', type: 'highlightsshadows', p: 'blacks', zero: 0, span: 100, lo: -100, word: 'adjBlacks' },
    { key: 'warmth', g: 'colour', type: 'temperature', p: 'amount', zero: 0, span: 100, lo: -100, word: 'adjWarmth' },
    { key: 'tint', g: 'colour', type: 'temperature', p: 'tint', zero: 0, span: 100, lo: -100, word: 'adjTint' },
    { key: 'sat', g: 'colour', type: 'saturate', p: 'amount', zero: 1, span: 1, lo: -100, word: 'adjSat' },
    { key: 'vibrance', g: 'colour', type: 'vibrance', p: 'amount', zero: 1, span: 1, lo: -100, word: 'adjVibrance' },
    { key: 'fade', g: 'finish', type: 'faded', p: 'amount', zero: 0, span: 1, lo: 0, word: 'adjFade' },
    { key: 'grain', g: 'finish', type: 'filmgrain', p: 'amount', zero: 0, span: 100, lo: 0, word: 'adjGrain' },
    { key: 'sharpen', g: 'finish', type: 'sharpen', p: 'amount', zero: 0, span: 2, lo: 0, word: 'adjSharpen' },
    { key: 'clarity', g: 'finish', type: 'clarity', p: 'clarity', zero: 0, span: 100, lo: -100, word: 'adjClarity' },
    { key: 'vignette', g: 'finish', type: 'vignette', p: 'amount', zero: 0, span: 1, lo: 0, word: 'adjVignette' }
  ];
  S.LOOK_ADJ = LOOK_ADJ;
  const LOOK_QUAL = [{ key: 'crisp', word: 'qualCrisp', first: 60 }, { key: 'grain', word: 'qualGrain', first: 60 }, { key: 'light', word: 'qualLight', first: 100 }];
  S.LOOK_QUAL = LOOK_QUAL;
  S.isQuality = f => !!f && f.type === 'quality' && f.sm === 1;
  const qualDef = key => LOOK_QUAL.find(q => q.key === key) || null;
  const qualAt = (f, key, t) => { const v = f && f.params && f.params[key] != null ? +FM.evalProp(f.params[key], t) : 0; return isFinite(v) ? v : 0; };
  const ADJ_IDENT = { highlightsshadows: { highlights: 0, shadows: 0, whites: 0, blacks: 0, radius: 0 }, temperature: { amount: 0, tint: 0 } };
  const ADJ_RUN = ['autograde', 'brightness', 'contrast', 'saturate', 'exposure', 'highlightsshadows', 'temperature', 'vibrance', 'sharpen', 'clarity', 'faded', 'filmgrain', 'vignette'];
  const lookBox = f => !!(f && f.type === FM.FX_CONTAINER && Array.isArray(f.effects) && f.sm === 1);
  const adjDef = key => LOOK_ADJ.filter(d => d.key === key)[0] || null;
  const adjChild = (box, d) => (box && d) ? (box.effects.filter(c => c && c.type === d.type)[0] || null) : null;
  const adjBusy = (c, d, t) => LOOK_ADJ.some(q => q.type === d.type && q.key !== d.key && c.params && c.params[q.p] != null
    && (FM.isAnimated(c.params[q.p]) || Math.abs(FM.evalProp(c.params[q.p], t) - q.zero) > 1e-9));
  function adjBox(L, lk) {
    if (lk.adjust) return lk.adjust;
    const box = FM.fxRegistry.makeInstance(FM.FX_CONTAINER);
    if (!box) return null;
    box.effects = []; box.name = ADJ_NAME; box.sm = 1;
    L.effects.push(box);
    return box;
  }
  function adjPlace(box, c) {
    const rank = x => { const i = ADJ_RUN.indexOf(x && x.type); return i < 0 ? ADJ_RUN.length : i; };
    let at = box.effects.length;
    while (at > 0 && rank(box.effects[at - 1]) > rank(c)) at--;
    box.effects.splice(at, 0, c);
  }
  const autoChild = box => box ? (box.effects.filter(c => c && c.type === 'autograde')[0] || null) : null;
  S.lookAuto = function (L) { return !!autoChild(S.lookOf(L).adjust); };
  function lookEmptied(L, op) {
    if (!L) return false;
    const sim = { effects: JSON.parse(JSON.stringify(Array.isArray(L.effects) ? L.effects : [], FM.jsonReplacer)) };
    S.lookApply(sim, op);
    const now = S.lookOf(sim);
    return !now.filter && !now.adjust && !now.quality;
  }
  S.lookOf = function (L) {
    const out = { filter: null, adjust: null, quality: null };
    ((L && Array.isArray(L.effects)) ? L.effects : []).forEach(f => {
      if (S.isQuality(f)) out.quality = f;
      if (!lookBox(f)) return;
      if (typeof f.fid === 'string' && f.fid) out.filter = f;
      else if (f.name === ADJ_NAME) out.adjust = f;
    });
    return out;
  };
  S.lookValue = function (L, key, qual) {
    const lk = S.lookOf(L), t = FM.time || 0;
    if (key === 'strength') {
      const s = lk.filter && lk.filter.params ? lk.filter.params.strength : null;
      if (!lk.filter) return 0;
      const v = s == null ? 1 : FM.evalProp(s, t);
      return Math.round((isFinite(v) ? v : 1) * 100);
    }
    if (key === 'autofix') {
      const a = autoChild(lk.adjust);
      if (!a) return 0;
      const v = (a.params && a.params.strength != null) ? FM.evalProp(a.params.strength, t) : 100;
      return Math.round(isFinite(v) ? Math.max(0, Math.min(100, v)) : 100);
    }
    if (qual) return Math.round(Math.max(0, Math.min(100, qualAt(lk.quality, key, t))));
    const d = adjDef(key), c = adjChild(lk.adjust, d);
    if (!c || !c.params || c.params[d.p] == null) return 0;
    const v = FM.evalProp(c.params[d.p], t);
    return isFinite(v) ? Math.round((v - d.zero) / d.span * 100) : 0;
  };
  S.lookKeyed = function (L, key, qual) {
    const lk = S.lookOf(L);
    if (key === 'strength') return !!(lk.filter && lk.filter.params && FM.isAnimated(lk.filter.params.strength));
    if (key === 'autofix') { const a = autoChild(lk.adjust); return !!(a && a.params && FM.isAnimated(a.params.strength)); }
    if (qual) return !!(lk.quality && lk.quality.params && FM.isAnimated(lk.quality.params[key]));
    const d = adjDef(key), c = adjChild(lk.adjust, d);
    return !!(c && c.params && FM.isAnimated(c.params[d.p]));
  };
  S.lookApply = function (L, op) {
    if (!L || !op || !FM.fxRegistry) return false;
    if (!Array.isArray(L.effects)) L.effects = [];
    const lk = S.lookOf(L), t = FM.time || 0;
    if (op.kind === 'strength') {
      const f = lk.filter;
      if (!f) return false;
      if (!f.params || typeof f.params !== 'object') f.params = {};
      FM.shiftProp(f.params, 'strength', Math.max(0, Math.min(1, (+op.v || 0) / 100)), t, { min: 0, max: 1 });
      return true;
    }
    if (op.kind === 'reset') {
      const i = L.effects.indexOf(lk.adjust);
      if (i >= 0) L.effects.splice(i, 1);
      return i >= 0;
    }
    if (op.kind === 'auto' || op.kind === 'autofix') {
      const v = op.kind === 'auto' ? (op.on ? 100 : 0) : Math.max(0, Math.min(100, Math.round(+op.v || 0)));
      let box = lk.adjust, a = autoChild(box);
      const keyedA = !!(a && a.params && FM.isAnimated(a.params.strength));
      if (!v && !keyedA) {
        if (a) box.effects.splice(box.effects.indexOf(a), 1);
        if (box && !box.effects.length) L.effects.splice(L.effects.indexOf(box), 1);
        return !!a;
      }
      if (!a) {
        a = FM.fxRegistry.makeInstance('autograde');
        if (!a) return false;
        if (!a.params || typeof a.params !== 'object') a.params = {};
        a.params.mode = 0;
        box = adjBox(L, lk);
        if (!box) return false;
        adjPlace(box, a);
      }
      FM.shiftProp(a.params, 'strength', v, t, { min: 0, max: 100 });
      return true;
    }
    if (op.kind === 'quality') {
      const q = qualDef(op.key); if (!q) return false;
      const v = op.off ? 0 : Math.max(0, Math.min(100, Math.round(+op.v || 0))), busy = k => !!f && !!f.params && (FM.isAnimated(f.params[k]) || qualAt(f, k, t) > 0); let f = lk.quality;
      if (!v && (op.off || !(f && f.params && FM.isAnimated(f.params[q.key]))) && !LOOK_QUAL.some(o => o !== q && busy(o.key))) { if (f) L.effects.splice(L.effects.indexOf(f), 1); return !!f; }
      if (!f) {
        f = FM.fxRegistry.makeInstance('quality'); if (!f) return false;
        f.sm = 1; L.effects.splice(L.effects.findIndex(e => e && e.type === 'copybg' && e.sm === 1) + 1, 0, f);
      }
      if (!f.params || typeof f.params !== 'object') f.params = {};
      if (op.off) f.params[q.key] = 0; else FM.shiftProp(f.params, q.key, v, t, { min: 0, max: 100 });
      return true;
    }
    if (op.kind !== 'adjust') return false;
    const d = adjDef(op.key);
    if (!d) return false;
    const u = Math.max(d.lo, Math.min(100, Math.round(+op.v || 0)));
    let box = lk.adjust, c = adjChild(box, d);
    const keyed = !!(c && c.params && FM.isAnimated(c.params[d.p]));
    if (!u && !keyed && !(c && adjBusy(c, d, t))) {
      if (c) box.effects.splice(box.effects.indexOf(c), 1);
      if (box && !box.effects.length) L.effects.splice(L.effects.indexOf(box), 1);
      return true;
    }
    if (!c) {
      c = FM.fxRegistry.makeInstance(d.type);
      if (!c) return false;
      if (!c.params || typeof c.params !== 'object') c.params = {};
      const ident = ADJ_IDENT[d.type];
      if (ident) Object.keys(ident).forEach(k => { c.params[k] = ident[k]; });
      box = adjBox(L, lk);
      if (!box) return false;
      adjPlace(box, c);
    }
    if (!c.params || typeof c.params !== 'object') c.params = {};
    const row = (FM.fxRegistry.paramsOf(d.type) || []).filter(q => q && q.key === d.p)[0] || {};
    FM.shiftProp(c.params, d.p, d.zero + u / 100 * d.span, t, { min: row.min, max: row.max });
    return true;
  };
  const LOOKS_KEY = 'fm.sm.looks', LOOKS_MAX = 60, LOOK_NAME_MAX = 40;
  const lookName = s => typeof s === 'string' ? Array.from(s.replace(/\s+/g, ' ').trim()).slice(0, LOOK_NAME_MAX).join('').trim() : '';
  function cleanRecipe(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    const id = (typeof r.id === 'string' && /^l[a-z0-9]{1,24}$/.test(r.id)) ? r.id : '', name = lookName(r.name);
    if (!id || !name) return null;
    const int = (v, lo, hi) => { const n = Math.round(+v); return ((typeof v === 'number' || typeof v === 'string') && isFinite(n)) ? Math.max(lo, Math.min(hi, n)) : 0; };
    const fid = (typeof r.fid === 'string' && /^[^\s\x00-\x1f\x7f]{1,64}$/.test(r.fid)) ? r.fid : null;
    const src = (r.adjust && typeof r.adjust === 'object' && !Array.isArray(r.adjust)) ? r.adjust : {}, adjust = {};
    LOOK_ADJ.forEach(d => { if (Object.prototype.hasOwnProperty.call(src, d.key)) { const u = int(src[d.key], d.lo, 100); if (u) adjust[d.key] = u; } });
    const auto = int(r.auto, 0, 100);
    const qs = (r.quality && typeof r.quality === 'object' && !Array.isArray(r.quality)) ? r.quality : {}, quality = {};
    LOOK_QUAL.forEach(q => { if (Object.prototype.hasOwnProperty.call(qs, q.key)) { const u = int(qs[q.key], 0, 100); if (u) quality[q.key] = u; } });
    if (!fid && !Object.keys(adjust).length && !auto && !Object.keys(quality).length) return null;
    return { id: id, name: name, fid: fid, strength: fid ? (r.strength == null ? 100 : int(r.strength, 0, 100)) : 100, adjust: adjust, auto: auto, quality: quality, v: 1 };
  }
  S.looksRead = function () {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(LOOKS_KEY) || '[]'); } catch (e) { raw = null; }
    const seen = Object.create(null), list = [];
    (Array.isArray(raw) ? raw : []).forEach(x => { const r = cleanRecipe(x); if (r && !seen[r.id] && list.length < LOOKS_MAX) { seen[r.id] = 1; list.push(r); } });
    return list;
  };
  const looksWrite = list => { try { localStorage.setItem(LOOKS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } };
  S.lookRecipeOf = function (L) {
    const lk = S.lookOf(L);
    if (!lk.filter && !lk.adjust && !lk.quality) return null;
    const adjust = {}, quality = {};
    LOOK_QUAL.forEach(q => { const u = S.lookValue(L, q.key, true); if (u) quality[q.key] = u; });
    LOOK_ADJ.forEach(d => { const u = S.lookValue(L, d.key); if (u) adjust[d.key] = u; });
    return { fid: lk.filter ? lk.filter.fid : null, strength: lk.filter ? S.lookValue(L, 'strength') : 100, adjust: adjust, auto: S.lookValue(L, 'autofix'), quality: quality };
  };
  const sameLook = (a, b) => !!a && !!b && (a.fid || null) === (b.fid || null) && (!a.fid || a.strength === b.strength) && (a.auto || 0) === (b.auto || 0)
    && LOOK_ADJ.every(d => (a.adjust[d.key] || 0) === (b.adjust[d.key] || 0)) && LOOK_QUAL.every(q => ((a.quality || {})[q.key] || 0) === ((b.quality || {})[q.key] || 0));
  const lookKeyedAny = L => ['strength', 'autofix'].concat(LOOK_ADJ.map(d => d.key)).some(k => S.lookKeyed(L, k)) || LOOK_QUAL.some(q => S.lookKeyed(L, q.key, true));
  function recipeWrite(L, rec, box, gone) {
    if (!Array.isArray(L.effects)) L.effects = [];
    const now = S.lookOf(L), i = L.effects.indexOf(now.filter);
    if (i >= 0) { if (box) L.effects.splice(i, 1, box); else if (!gone) L.effects.splice(i, 1); }
    else if (box) { const a = L.effects.indexOf(now.adjust); if (a >= 0) L.effects.splice(a, 0, box); else L.effects.push(box); }
    if (box) S.lookApply(L, { kind: 'strength', v: rec.strength });
    if (now.adjust) now.adjust.effects = [];
    LOOK_ADJ.forEach(d => { if (rec.adjust[d.key]) S.lookApply(L, { kind: 'adjust', key: d.key, v: rec.adjust[d.key] }); });
    if (rec.auto) S.lookApply(L, { kind: 'autofix', v: rec.auto });
    if (now.quality) L.effects.splice(L.effects.indexOf(now.quality), 1);
    LOOK_QUAL.forEach(q => { if (rec.quality[q.key]) S.lookApply(L, { kind: 'quality', key: q.key, v: rec.quality[q.key] }); });
    const left = S.lookOf(L).adjust;
    if (left && !left.effects.length) L.effects.splice(L.effects.indexOf(left), 1);
  }
  S.lookSave = function (L, name) {
    if (!lookName(name)) return { ok: false, why: 'name' };
    const vals = S.lookRecipeOf(L);
    if (!vals) return { ok: false, why: 'plain' };
    const list = S.looksRead();
    if (list.length >= LOOKS_MAX) return { ok: false, why: 'full' };
    let id = '';
    for (let i = 0; i < 8 && (!id || list.some(x => x.id === id)); i++) id = 'l' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
    const r = cleanRecipe(Object.assign({ id: id, name: name, v: 1 }, vals));
    if (!r || r.fid !== (vals.fid || null)) return { ok: false, why: 'plain' };
    return looksWrite([r].concat(list)) ? { ok: true, recipe: r } : { ok: false, why: 'storage' };
  };
  S.lookRename = function (id, name) {
    const list = S.looksRead(), i = list.findIndex(x => x.id === id);
    if (i < 0) return { ok: false, why: 'gone' };
    const r = cleanRecipe(Object.assign({}, list[i], { name: name }));
    if (!r) return { ok: false, why: 'name' };
    list[i] = r;
    return looksWrite(list) ? { ok: true, recipe: r } : { ok: false, why: 'storage' };
  };
  S.lookDelete = function (id) {
    const list = S.looksRead(), keep = list.filter(x => x.id !== id);
    if (keep.length === list.length) return { ok: false, why: 'gone' };
    return looksWrite(keep) ? { ok: true } : { ok: false, why: 'storage' };
  };
  S.lookIs = function (L, rec) { const now = L ? S.lookRecipeOf(L) : null; return !!now && !!rec && sameLook(now, rec) && !lookKeyedAny(L); };
  S.lookRecipeEffects = function (rec) {
    const r = cleanRecipe(rec);
    if (!r) return [];
    const made = (r.fid && FM.filters && FM.filters.makeInstance) ? FM.filters.makeInstance(r.fid, 0) : null;
    const tmp = { effects: [] };
    recipeWrite(tmp, r, made, !!r.fid && !made);
    return tmp.effects.filter(f => !S.isQuality(f));
  };
  S.lookNextName = function () {
    const base = (words().tools || {}).myLook || 'My look', used = S.looksRead().map(r => r.name);
    for (let n = 1; n <= LOOKS_MAX + 1; n++) if (used.indexOf(base + ' ' + n) < 0) return base + ' ' + n;
    return base;
  };
  const lookMedia = l => !!l && (l.type === 'video' || l.type === 'image') && l.audioOnly !== true && !(l.sm && (l.sm.snd === true || l.sm.look === true));
  function topLevelOf(l, map) { let p = l, n = 0; while (p && p.parent && n++ < 64) { const q = map.get(p.parent); if (!q || q.type !== 'group') break; p = q; } return p; }
  S.lookSlot = function (look, R) {
    const map = byIdMap(), others = FM.scene.layers.filter(l => l !== look), idx = new Map(others.map((l, i) => [l, i]));
    const RR = R || S.classify(FM.scene), row = id => !!(RR && RR.isMain && RR.isMain(id));
    let best = others.length;
    others.forEach(l => { if (!lookMedia(l) && !row(l.id)) return; const i = idx.get(topLevelOf(l, map)); if (i != null && i < best) best = i; });
    return best;
  };
  S.lookToSlot = function (look) {
    const arr = FM.scene.layers, at = arr.indexOf(look);
    if (at < 0 || look.parent) return false;
    const j = S.lookSlot(look);
    if (j === at) return false;
    arr.splice(at, 1); arr.splice(j, 0, look);
    return true;
  };
  S.lookLayer = function (R) {
    if (R) return R.look ? (FM.layerById(FM.scene, R.look) || null) : null;
    return FM.scene.layers.find(l => l && l.sm && l.sm.look === true) || null;
  };
  function makeLookLayer(w) {
    const P = FM.scene.project, cb = FM.fxRegistry && FM.fxRegistry.makeInstance ? FM.fxRegistry.makeInstance('copybg') : null;
    if (!cb || !w) return null;
    cb.sm = 1;
    const l = FM.makeLayer('shape', { name: 'Look', shape: 'rect', x: P.width / 2, y: P.height / 2, shapeW: P.width, shapeH: P.height, fill: '#000000', start: w.start, duration: w.duration });
    l.effects = [cb];
    return l;
  }
  function lookLift(R, look) {
    const L = FM.scene.layers, map = byIdMap(), j = S.lookSlot(look, R);
    return L.slice(j).filter(l => {
      const u = l && R.units[l.id];
      if (!u || R.isMain(l.id) || lookMedia(l)) return false;
      if (!(u.kind === 'text' || u.kind === 'captions' || (u.kind === 'overlay' && l.type === 'shape'))) return false;
      if (!(u.side === 'front' || u.side === 'mixed')) return false;
      const p = l.parent && map.get(l.parent);
      return !(p && p.type === 'group');
    }).map(l => l.id);
  }
  function fitLook(R2, plan, PZ, s, end, span) {
    const l = R2.look ? byIdMap().get(R2.look) : null;
    if (!l || !(l.sm && l.sm.look === true)) return null;
    if (l.locked || (PZ && PZ.heldByOther(l.id))) return null;
    let moved = false;
    if (span) {
      const s0 = +l.start || 0, d0 = +l.duration || 0;
      if (Math.abs(s0 - s) > 1e-9 || Math.abs(s0 + d0 - end) > 1e-9) {
        if (Math.abs(s - s0) > 1e-9) S.shiftKeys(l, s - s0);
        if (d0 > 0) S.mapLayerKeys(l, S.fitMap(s, d0, end - s));
        l.start = s; l.duration = end - s;
        moved = true;
      }
    }
    const arr = FM.scene.layers, at0 = arr.indexOf(l), above = new Set(at0 > 0 ? arr.slice(0, at0) : []);
    if (S.lookToSlot(l)) {
      moved = true;
      const map = byIdMap(), up = new Set(lookLift(R2, l).filter(id => { const x = map.get(id); return x && above.has(x) && !(PZ && PZ.heldByOther(id)); }));
      if (up.size) {
        const mv = arr.filter(x => up.has(x.id)), rest = arr.filter(x => !up.has(x.id));
        rest.splice(rest.indexOf(l), 0, ...mv);
        arr.length = 0; Array.prototype.push.apply(arr, rest);
        if (plan && plan.touched) up.forEach(id => plan.touched.add(id));
      }
    }
    if (moved && plan && plan.touched) plan.touched.add(l.id);
    return moved ? l.id : null;
  }
  const clipLookBox = f => lookBox(f) && ((typeof f.fid === 'string' && !!f.fid) || f.name === ADJ_NAME);
  S.clipLooks = function () {
    return FM.scene.layers.filter(l => l && !(l.sm && l.sm.look === true) && (l.type === 'video' || l.type === 'image') && Array.isArray(l.effects) && l.effects.some(clipLookBox));
  };
  S.lookEndsEarly = function (R) {
    const L = S.lookLayer(R), w = R ? S.segmentWhole(R) : null;
    if (!L || !w) return false;
    const C = FM.collab, PZ = C && C.active && C.presence && C.presence.heldByOther ? C.presence : null;
    if (L.locked || (PZ && PZ.heldByOther(L.id))) return false;
    const s = +L.start || 0, e = s + (+L.duration || 0);
    return Math.abs(s - w.start) > R.eps || Math.abs(e - (w.start + w.duration)) > R.eps;
  };
  S.openRefusal = function (kind) {
    const R = S.classify(FM.scene), w = S.segmentWhole(R);
    if (kind === 'look') return (!w && !(R.look && FM.layerById(FM.scene, R.look))) ? 'lookNoClip' : '';
    if (kind === 'effects') return w ? '' : 'segmentNoClip';
    return '';
  };
  function projectLookPlan(label, cur) {
    const plan = newPlan(label);
    plan.arranges = false; plan.adopts = false;
    if (cur) plan.touched.add(cur.id);
    return plan;
  }
  function planClipLooksOff() {
    const list = S.clipLooks();
    if (!list.length) return refusePlan('nothingChanged');
    const plan = newPlan('Remove clip looks'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    list.forEach(l => plan.touched.add(l.id));
    plan.writes.push(() => { list.forEach(l => { if (Array.isArray(l.effects)) l.effects = l.effects.filter(f => !clipLookBox(f)); }); });
    plan.live = line('clipLooksOff', list.length);
    return plan;
  }
  S.planProjectLook = function (R, op) {
    if (!op || typeof op !== 'object') return refusePlan('gone');
    if (op.kind === 'clipsOff') return planClipLooksOff();
    const map = byIdMap(), cur = R.look ? (map.get(R.look) || null) : null, w = S.segmentWhole(R);
    if (op.kind === 'fix') {
      if (!cur || !S.lookEndsEarly(R)) return refusePlan('nothingChanged');
      const plan = projectLookPlan('Fit look', cur);
      plan.writes.push(() => { fitLook(R, plan, null, w.start, w.start + w.duration, true); });
      plan.live = line('lookFitted');
      return plan;
    }
    if (!cur && !w) return refusePlan('lookNoClip');
    const lk = S.lookOf(cur), tw = (words().tools || {});
    let label = 'Change look', live = '', box = null, empty = false, rec = null, recGone = false;
    if (op.kind === 'filter') {
      const want = op.fid || null;
      if ((lk.filter ? lk.filter.fid : null) === want) return refusePlan('nothingChanged');
      empty = !want && !lk.adjust && !lk.quality;
    } else if (op.kind === 'strength') {
      if (!lk.filter) return refusePlan('nothingChanged');
      if (S.lookValue(cur, 'strength') === Math.round(+op.v || 0) && !S.lookKeyed(cur, 'strength')) return refusePlan('nothingChanged');
      label = 'Look strength'; live = line('lookStrengthSet', Math.round(+op.v || 0));
    } else if (op.kind === 'reset') {
      if (!lk.adjust) return refusePlan('nothingChanged');
      label = 'Reset adjust'; live = line('adjustReset'); empty = !lk.filter && !lk.quality;
    } else if (op.kind === 'adjust') {
      const d = adjDef(op.key);
      if (!d) return refusePlan('gone');
      if (S.lookValue(cur, d.key) === Math.round(+op.v || 0) && !S.lookKeyed(cur, d.key)) return refusePlan('nothingChanged');
      label = 'Adjust'; live = line('adjustSet', tw[d.word] || d.key, Math.round(+op.v || 0));
      empty = lookEmptied(cur, op);
    } else if (op.kind === 'auto' || op.kind === 'autofix') {
      const v = op.kind === 'auto' ? (op.on ? 100 : 0) : Math.max(0, Math.min(100, Math.round(+op.v || 0)));
      if (S.lookValue(cur, 'autofix') === v && !S.lookKeyed(cur, 'autofix')) return refusePlan('nothingChanged');
      label = 'Auto adjust'; live = !v ? line('autoOff') : (op.kind === 'auto' ? line('autoOn') : line('autoFixSet', v));
      empty = lookEmptied(cur, op);
    } else if (op.kind === 'quality') {
      const q = qualDef(op.key), v = Math.max(0, Math.min(100, Math.round(+op.v || 0)));
      if (!q) return refusePlan('gone');
      if (S.lookValue(cur, q.key, true) === v && !S.lookKeyed(cur, q.key, true)) return refusePlan('nothingChanged');
      label = 'Quality'; live = v ? line('qualitySet', tw[q.word] || q.key, v) : line('qualityOff', tw[q.word] || q.key);
      empty = lookEmptied(cur, op);
    } else if (op.kind === 'recipe') {
      rec = S.looksRead().filter(x => x.id === op.id)[0] || null;
      if (!rec) return refusePlan('lookSavedGone');
      label = 'Saved look';
    } else return refusePlan('gone');
    const L = cur || makeLookLayer(w);
    if (!L) return refusePlan('lookUnsuitedAll');
    if (op.kind === 'recipe') {
      if (rec.fid) {
        const made = FM.filters && FM.filters.makeInstance ? FM.filters.makeInstance(rec.fid, +L.start || 0) : null;
        box = (made && FM.fxRegistry) ? FM.fxRegistry.fitToLayer(made, L) : null;
        if (box) box.sm = 1; else recGone = true;
      }
      if (recGone && !Object.keys(rec.adjust).length && !rec.auto && !Object.keys(rec.quality).length) return refusePlan('lookSavedNoFilter');
      const copy = x => JSON.parse(JSON.stringify(x, FM.jsonReplacer));
      const sim = { effects: copy(Array.isArray(L.effects) ? L.effects : []) };
      recipeWrite(sim, rec, box ? copy(box) : null, recGone);
      const was = cur ? S.lookRecipeOf(cur) : null, then = S.lookRecipeOf(sim);
      if (!then) return refusePlan('lookUnsuitedAll');
      if (was && sameLook(was, then) && !lookKeyedAny(cur)) return refusePlan('nothingChanged');
      live = recGone ? line(Object.keys(rec.quality).length ? 'lookRecipeRest' : 'lookRecipeNoFilter') : line('lookSetAll', rec.name);
    }
    if (op.kind === 'filter') {
      if (op.fid) {
        const def = FM.filters && FM.filters.get ? FM.filters.get(op.fid) : null;
        const made = FM.filters && FM.filters.makeInstance ? FM.filters.makeInstance(op.fid, +L.start || 0) : null;
        box = (made && FM.fxRegistry) ? FM.fxRegistry.fitToLayer(made, L) : null;
        if (!box) return refusePlan('lookUnsuitedAll');
        box.sm = 1;
        live = line('lookSetAll', String((def && def.name) || box.name || op.fid));
      } else live = line('lookOffAll');
    }
    const plan = projectLookPlan(label, cur);
    if (!cur) {
      const lift = lookLift(R, L);
      lift.forEach(id => plan.touched.add(id));
      plan.pre.push(async () => {
        S.setFlag(L, 'stay', true); S.setFlag(L, 'look', true);
        S.insertAt(L, S.lookSlot(L));
        const up = lift.filter(id => FM.layerById(FM.scene, id));
        if (up.length) FM.moveLayers(up, L.id);
      });
    }
    plan.writes.push(() => {
      if (!Array.isArray(L.effects)) L.effects = [];
      if (op.kind === 'filter') {
        const now = S.lookOf(L), i = L.effects.indexOf(now.filter);
        if (i >= 0) { if (box) L.effects.splice(i, 1, box); else L.effects.splice(i, 1); }
        else if (box) { const a = L.effects.indexOf(now.adjust); if (a >= 0) L.effects.splice(a, 0, box); else L.effects.push(box); }
      } else if (op.kind === 'recipe') recipeWrite(L, rec, box, recGone);
      else S.lookApply(L, op);
    });
    if (cur && empty) plan.removes.add(cur.id);
    plan.live = live;
    if (op.kind === 'recipe' && recGone) { plan.say = live; plan.live = null; }
    return plan;
  };
  const projectLookLabel = op => !op ? 'Change look' : op.kind === 'strength' ? 'Look strength' : op.kind === 'reset' ? 'Reset adjust'
    : op.kind === 'adjust' ? 'Adjust' : (op.kind === 'auto' || op.kind === 'autofix') ? 'Auto adjust' : op.kind === 'recipe' ? 'Saved look' : op.kind === 'quality' ? 'Quality' : op.kind === 'clipsOff' ? 'Remove clip looks' : op.kind === 'fix' ? 'Fit look' : 'Change look';
  Object.assign(S.cmd, {
    projectLook(op) { return S.edit(projectLookLabel(op), R => S.planProjectLook(R, op)); }
  });
  S.BG_BLURS = [30, 60, 120];
  const bgBlurNow = () => { const sm = FM.scene.project.sm, v = sm && +sm.bgBlur; return v > 0 ? v : 0; };
  const bgFree = (l, PZ) => !!l && !l.locked && !(PZ && PZ.heldByOther(l.id));
  const bgTakes = l => !!l && l.audioOnly !== true && !(l.sm && l.sm.snd === true) && (l.type === 'video' || l.type === 'image' || l.type === 'group') &&
    !!(FM.fxRegistry && FM.fxRegistry.supportsLayer('fillbehind', l));
  const bgOwn = l => (Array.isArray(l.effects) ? l.effects : []).some(f => f && f.type === 'fillbehind' && f.enabled !== false && !S.isBgFill(f));
  S.hisFx = function (list, to) {
    if (Array.isArray(list) && list.some(S.isBgFill) && !(to && bgBlurNow() && S.read(FM.scene).isMain(to.id))) list.forEach(f => { if (S.isBgFill(f)) delete f.sm; });
    if (Array.isArray(list)) list.forEach(f => { if (S.isMatch(f)) { delete f.sm; delete f.match; } if (f && f.smw) delete f.smw; });
    return list;
  };
  function bgFillOn(l, v) {
    const f = FM.fxRegistry.newInstance ? FM.fxRegistry.newInstance('fillbehind', l) : null;
    if (!f) return false;
    f.sm = 1; f.params.blur = v;
    l.effects = (Array.isArray(l.effects) ? l.effects : []).concat([f]);
    return true;
  }
  S.bgOf = function (R) {
    const r = R || S.read(FM.scene), l = r.bg ? FM.layerById(FM.scene, r.bg) || null : null;
    const v = bgBlurNow(), c = String(FM.scene.project.background || '');
    return { kind: l ? 'picture' : v ? 'blur' : 'colour', layer: l, blur: v, colour: /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null };
  };
  const bgBlind = l => { const m = l && l.type === 'video' && l.audioOnly !== true && !(l.sm && l.sm.snd === true) ? FM.media.get(l.id) : null; return !!m && !(m.width > 0 && m.height > 0) && l.srcW > 0 && l.srcH > 0 && (l.srcRev || 0) === (l.mediaRev || 0); };
  function bgCover(l) {
    const m = FM.media.get(l.id);
    if (!(m && m.width > 0 && m.height > 0)) return false;
    const P = FM.scene.project, W = +P.width || 0, H = +P.height || 0, T = l.transform;
    const box = () => { try { const b = FM.worldBox(l, +l.start || 0, FM.scene); return b && b.x1 - b.x0 > 0 && b.y1 - b.y0 > 0 && isFinite(b.x0 + b.x1 + b.y0 + b.y1) ? b : null; } catch (e) { return null; } };
    if (!T || l.parent || !(W > 0 && H > 0) || ['x', 'y', 'scale', 'rotation'].some(k => FM.isAnimated(T[k]))) return false;
    if (!(Math.abs(+T.scale) > 1e-6)) T.scale = 1;
    let b = box();
    if (!b || b.x0 <= 0.5 && b.y0 <= 0.5 && b.x1 >= W - 0.5 && b.y1 >= H - 0.5) return false;
    T.rotation = 0; b = box();
    if (b) { T.scale *= Math.max(W / (b.x1 - b.x0), H / (b.y1 - b.y0)); b = box(); }
    if (b) { T.x += W / 2 - (b.x0 + b.x1) / 2; T.y += H / 2 - (b.y0 + b.y1) / 2; }
    return true;
  }
  S.coverBackground = function () { const l = S.bgOf().layer; return !!l && !l.locked && bgCover(l); };
  S.covers = function (l, scene) {
    const P = (scene || FM.scene).project, W = +P.width || 0, H = +P.height || 0, T = l && l.transform;
    if (!T || l.type !== 'shape' || l.parent || !(W > 0 && H > 0) || ['x', 'y', 'scale', 'scaleX', 'scaleY'].some(k => FM.isAnimated(T[k])) || ['rotation', 'rotationX', 'rotationY', 'skewX', 'skewY'].some(k => T[k])) return false;
    let b = null; try { b = FM.worldBox(l, +l.start || 0, scene || FM.scene); } catch (e) {}
    return !!b && b.x0 <= 0.5 && b.y0 <= 0.5 && b.x1 >= W - 0.5 && b.y1 >= H - 0.5;
  };
  S.framed = () => FM.scene.layers.filter(l => l && (S.isFxl(l) || (l.sm && l.sm.look === true)) && S.covers(l)).map(l => l.id);
  S.coverFrames = function (ids) {
    const W = +FM.scene.project.width, H = +FM.scene.project.height;
    FM.scene.layers.filter(l => l && l.transform && ids.indexOf(l.id) >= 0).forEach(l => {
      const T = l.transform; l.shapeW = W; l.shapeH = H; T.x = W / 2; T.y = H / 2; T.scale = 1;
      ['scaleX', 'scaleY'].forEach(k => { if (typeof T[k] === 'number') T[k] = 1; });
    });
  };
  function fitBgPicture(R2, plan, PZ, s, end, span) {
    const l = R2.bg ? byIdMap().get(R2.bg) : null;
    if (!bgFree(l, PZ)) return null;
    let moved = false;
    const s0 = +l.start || 0, d0 = +l.duration || 0;
    if (span && !FM.scene.layers.some(bgBlind) && (Math.abs(s0 - s) > 1e-9 || Math.abs(s0 + d0 - end) > 1e-9)) {
      if (Math.abs(s - s0) > 1e-9) S.shiftKeys(l, s - s0);
      if (d0 > 0) S.mapLayerKeys(l, S.fitMap(s, d0, end - s));
      l.start = s; l.duration = end - s;
      moved = true;
    }
    const L = FM.scene.layers, rest = L.filter(x => x !== l), marked = x => x.type === 'image' && !!x.sm && x.sm.bg === true;
    let at = rest.length; while (at > 0 && marked(rest[at - 1])) at--;
    if (!l.parent && L[at] !== l) { L.splice(L.indexOf(l), 1); L.splice(at, 0, l); moved = true; }
    if (bgCover(l)) moved = true;
    return moved ? l.id : null;
  }
  function fitBgBlur(R2, PZ) {
    const v = R2.bg ? 0 : bgBlurNow(), out = [];
    FM.scene.layers.forEach(l => {
      if (!bgFree(l, PZ) || bgBlind(l)) return;
      const has = (Array.isArray(l.effects) ? l.effects : []).filter(S.isBgFill).length;
      if (!(v && R2.isMain(l.id) && bgTakes(l) && !bgOwn(l))) { if (has) { S.dropBgFill(l); out.push(l.id); } return; }
      if (has === 1) return;
      if (has > 1) { let seen = 0; l.effects = l.effects.filter(f => !S.isBgFill(f) || !seen++); out.push(l.id); return; }
      if (bgFillOn(l, v)) out.push(l.id);
    });
    return out;
  }
  function fitBackground(R2, plan, PZ, s, end, span) {
    const out = fitBgBlur(R2, PZ), p = fitBgPicture(R2, plan, PZ, s, end, span);
    if (p) out.push(p);
    if (plan && plan.touched) out.forEach(id => plan.touched.add(id));
    return out;
  }
  S.planBackground = function (R, op) {
    if (!op || typeof op !== 'object') return refusePlan('gone');
    const C = FM.collab, PZ = C && C.active && C.presence && C.presence.heldByOther ? C.presence : null, held = l => !!(PZ && PZ.heldByOther(l.id));
    const P = FM.scene.project, map = byIdMap(), now = S.bgOf(R), pics = (R.bgs || []).map(id => map.get(id)).filter(Boolean), filled = FM.scene.layers.filter(l => l && Array.isArray(l.effects) && l.effects.some(S.isBgFill) && !held(l));
    const plan = newPlan('Background'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    const blurOff = () => {
      filled.forEach(l => plan.touched.add(l.id));
      plan.writes.push(() => { filled.forEach(S.dropBgFill); if (P.sm) { delete P.sm.bgBlur; if (!Object.keys(P.sm).length) delete P.sm; } });
    };
    const picOff = () => pics.forEach(l => { plan.removes.add(l.id); plan.touched.add(l.id); });
    if (op.kind === 'colour') {
      const v = op.v == null ? null : /^#[0-9a-f]{6}$/i.test(String(op.v)) ? String(op.v).toLowerCase() : undefined;
      if (v === undefined) return refusePlan('gone');
      if (now.kind === 'colour' && now.colour === v && !filled.length) return refusePlan('nothingChanged');
      if (now.blur || filled.length) blurOff();
      picOff();
      plan.writes.push(() => { P.background = v; });
      plan.live = v ? line('bgColour') : line('bgNone');
    } else if (op.kind === 'blur') {
      const v = Math.max(0, Math.min(200, Math.round(+op.v || 0)));
      if (now.blur === v && (v ? now.kind === 'blur' : !filled.length)) return refusePlan('nothingChanged');
      if (!v) { blurOff(); plan.live = line('bgBlurOff'); return plan; }
      if (!S.segmentWhole(R)) return refusePlan('bgNoClip');
      picOff();
      const row = R.main.filter(e => !e.slot).map(e => map.get(e.id)).filter(l => bgTakes(l) && !bgOwn(l) && !held(l));
      row.forEach(l => plan.touched.add(l.id));
      plan.writes.push(() => {
        if (!P.sm || typeof P.sm !== 'object' || Array.isArray(P.sm)) P.sm = {};
        P.sm.bgBlur = v;
        row.forEach(l => { const f = (Array.isArray(l.effects) ? l.effects : []).filter(S.isBgFill)[0]; if (f) f.params.blur = v; else bgFillOn(l, v); });
      });
      plan.live = line('bgBlurOn');
    } else if (op.kind === 'picture') {
      const rec = op.rec, w = S.segmentWhole(R);
      if (!rec || rec.kind !== 'image') return refusePlan('nothingAdded');
      if (!w) return refusePlan('bgNoClip');
      if (now.blur || filled.length) blurOff();
      picOff();
      plan.writes.push(() => {
        const l = FM.makeLayer('image', { name: 'Background', x: P.width / 2, y: P.height / 2, start: w.start, duration: w.duration });
        if (rec.width > 0 && rec.height > 0 && rec.width <= 16384 && rec.height <= 16384) { l.srcW = rec.width; l.srcH = rec.height; l.srcRev = l.mediaRev || 0; }
        if (rec.width > 0 && rec.height > 0) l.transform.scale = Math.max(P.width / rec.width, P.height / rec.height);
        S.setFlag(l, 'stay', true); S.setFlag(l, 'bg', true);
        FM.media.set(l.id, rec);
        FM.scene.layers.push(l);
        plan.touched.add(l.id);
        if (FM.mediaLib && rec.file) FM.mediaLib.add(rec, l.id);
      });
      plan.mints = true;
      plan.live = line('bgPicture');
    } else if (op.kind === 'pictureOff') {
      if (!pics.length) return refusePlan('nothingChanged');
      if (now.blur || filled.length) blurOff();
      picOff();
      plan.live = line('bgPictureOff');
    } else return refusePlan('gone');
    return plan;
  };
  Object.assign(S.cmd, {
    background(op) { return S.edit('Background', R => S.planBackground(R, op)); },
    backgroundFile(files) {
      return afterRead(files, picked => S.edit('Background', R => {
        const it = picked.clips.filter(c => c && c.rec && c.rec.kind === 'image')[0];
        return it ? S.planBackground(R, { kind: 'picture', rec: it.rec }) : refusePlan('bgNotPicture');
      }));
    }
  });
  const capLook = (start, duration) => {
    const P = FM.scene.project || {}, W = +P.width || 1080, H = +P.height || 1920;
    const L = FM.makeLayer('text', { name: 'Captions', x: W / 2, y: Math.round(H * 0.82), fontSize: Math.round(H / 22), start: start, duration: duration });
    L.captions = []; L.text = ''; L.captionBg = true;
    if (FM.captions && FM.captions.giveWrap) FM.captions.giveWrap(L);
    return L;
  };
  S.captionTrackAt = function (t) {
    const MC = minCue();
    return FM.scene.layers.find(l => isCaptionTrack(l) && l.visible !== false && (+l.start || 0) - 1e-6 <= t && t < (+l.start || 0) + (+l.duration || 0) - MC + 1e-9) || null;
  };
  S.planCaptionAdd = function (R, t, o) {
    o = o || {};
    const map = byIdMap(), MC = minCue(), P = FM.scene.project || {}, clips = R.main.filter(e => !e.slot);
    let T = o.id ? map.get(o.id) : null;
    if (o.id && !isCaptionTrack(T)) return refusePlan('gone');
    if (!T) T = S.captionTrackAt(t);
    const made = !T;
    let s0, d0;
    if (made) {
      if (clips.length) { s0 = R.main[0].start; d0 = R.trackEnd - s0; }
      else { s0 = 0; d0 = +P.duration > 0 ? +P.duration : 5; }
      s0 = Math.max(0, s0); d0 = Math.max(MC, d0);
    } else { s0 = +T.start || 0; d0 = +T.duration || 0; }
    if (!(d0 >= MC - 1e-9)) return refusePlan('failed');
    const at = (+t || 0) >= s0 + d0 - MC ? Math.max(s0, s0 + d0 - 2) : Math.max(s0, +t || 0);
    if (!made && FM.captions && FM.captions.cueRoom && !FM.captions.cueRoom(T, +(at - s0).toFixed(3))) return refusePlan('nothingChanged');
    const under = S.mainAtTime(R, at), capEnd = under ? Math.min(under.end, s0 + d0) : s0 + d0;
    const plan = newPlan('Add caption'); plan.arranges = false; plan.adopts = false;
    if (!made) plan.touched.add(T.id);
    plan.pre.push(async () => {
      const L = made ? S.insertAt(capLook(s0, d0), 0) : T;
      const i = FM.captions.addCue(L, +(at - (+L.start || 0)).toFixed(3), '');
      const cue = L.captions[i], endL = capEnd - (+L.start || 0);
      if (cue && cue.end > endL + 1e-6 && endL - cue.start >= MC - 1e-9) cue.end = +endL.toFixed(3);
      plan.selectId = L.id; plan.typeInto = { id: L.id, cue: cue };
    });
    plan.after = () => {
      const ti = plan.typeInto, L = ti && FM.layerById(FM.scene, ti.id), c = ti && ti.cue;
      if (!L || !c) return;
      FM.timeline.seekCue(L, c, true);
      if (FM.textEdit && FM.textEdit.start) FM.textEdit.start(L.id, { selectAll: true, cue: c });
    };
    plan.live = line('captionAdded');
    return plan;
  };
  S.planCaptionRemove = function (R, id, cue) {
    const map = byIdMap(), T = map.get(id);
    if (!isCaptionTrack(T) || !cue) return refusePlan('gone');
    const k = T.captions.findIndex(c => c && Math.abs((+c.start || 0) - (+cue.start || 0)) < 1e-6 && Math.abs((+c.end || 0) - (+cue.end || 0)) < 1e-6 && String(c.text == null ? '' : c.text) === String(cue.text == null ? '' : cue.text));
    if (k < 0) return refusePlan('nothingChanged');
    const gone = T.captions[k];
    const plan = newPlan('Remove caption'); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id);
    plan.writes.push(() => { const j = T.captions.indexOf(gone); if (j >= 0) T.captions.splice(j, 1); });
    plan.live = line('captionRemoved');
    return plan;
  };
  S.planCaptionStay = function (R, id, on) {
    const map = byIdMap(), T = map.get(id);
    if (!isCaptionTrack(T)) return refusePlan('gone');
    if (!!(T.sm && T.sm.stay) === !!on) return refusePlan('nothingChanged');
    const plan = newPlan(on ? 'Captions stay with the sound' : 'Captions follow the clips'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    plan.post.push(() => { S.setFlag(T, 'stay', !!on); });
    plan.live = line(on ? 'capStays' : 'capFollows');
    return plan;
  };
  const speechHas = l => !!l && l.type === 'video' && !!(FM.media && FM.media.get && FM.media.get(l.id) && FM.media.get(l.id).file) && !(FM.hasAudioTrack && FM.hasAudioTrack(l) === false);
  S.speechSources = function (R, o) {
    o = o || {};
    const map = byIdMap(), from = o.from ? map.get(o.from) : null;
    if (from && !isCaptionTrack(from) && speechHas(from)) return { only: from.id, group: [], rest: [], trackId: null };
    const T = o.trackId ? map.get(o.trackId) : (isCaptionTrack(from) ? from : null);
    const lo = T ? (+T.start || 0) : -Infinity, hi = T ? lo + (+T.duration || 0) : Infinity;
    const inWin = l => (+l.start || 0) < hi - 1e-9 && (+l.start || 0) + (+l.duration || 0) > lo + 1e-9;
    const all = FM.scene.layers.filter(l => speechHas(l) && inWin(l));
    const group = R.main.filter(e => !e.slot).map(e => map.get(e.id)).filter(l => l && all.indexOf(l) >= 0).map(l => l.id);
    const rest = all.filter(l => group.indexOf(l.id) < 0).sort((a, b) => (+a.start || 0) - (+b.start || 0)).map(l => l.id);
    return { only: null, group: group, rest: rest, trackId: T ? T.id : null };
  };
  S.speechSpans = function (parts, map) {
    map = map || byIdMap();
    const C = FM.captions, MC = minCue(), out = [];
    if (!C || !C.segmentToLocal) return out;
    (parts || []).forEach(p => {
      const L = map.get(p.id);
      if (!L) return;
      (p.segs || []).forEach(s => {
        const r = C.segmentToLocal({ start: 0 }, L, +s.start, +s.end);
        if (r && isFinite(r.a) && isFinite(r.b) && r.b - r.a >= MC - 1e-9) out.push({ a: Math.max(0, r.a), b: r.b, src: p.id });
      });
    });
    return out.sort((x, y) => x.a - y.a || x.b - y.b);
  };
  const staysPut = (R, L) => !!L && !R.isMain(L.id) && (!!(L.sm && L.sm.stay) || !(R.units[L.id] && R.units[L.id].host));
  S.planFindSpeech = function (R, job) {
    const map = byIdMap(), MC = minCue(), clips = R.main.filter(e => !e.slot);
    const spans = S.speechSpans(job && job.parts, map);
    if (!spans.length) return refusePlan('speechMoved');
    const srcs = Array.from(new Set(spans.map(s => s.src))), mains = srcs.filter(id => R.isMain(id));
    const RL = R.unlinked ? S.classify(FM.scene, { linked: true }) : R;
    const stays = !mains.length && srcs.every(id => staysPut(RL, map.get(id)));
    let T = job.trackId ? map.get(job.trackId) : null;
    if (job.trackId && !isCaptionTrack(T)) return refusePlan('gone');
    let s0, e0;
    if (T) { s0 = +T.start || 0; e0 = s0 + (+T.duration || 0); }
    else if (srcs.length === 1) { const L = map.get(srcs[0]); s0 = Math.max(0, +L.start || 0); e0 = (+L.start || 0) + (+L.duration || 0); }
    else if (mains.length && clips.length) { s0 = Math.min(clips[0].start, spans[0].a); e0 = Math.max(R.trackEnd, Math.max.apply(null, spans.map(s => s.b))); }
    else { s0 = Math.min.apply(null, srcs.map(id => +map.get(id).start || 0)); e0 = Math.max.apply(null, srcs.map(id => (+map.get(id).start || 0) + (+map.get(id).duration || 0))); }
    s0 = Math.max(0, s0);
    if (!(e0 - s0 >= MC - 1e-9)) return refusePlan('speechMoved');
    const cues = [];
    spans.forEach(sp => { const a = Math.max(sp.a, s0), b = Math.min(sp.b, e0); if (b - a >= MC - 1e-9) cues.push({ start: +(a - s0).toFixed(3), end: +(b - s0).toFixed(3), text: '' }); });
    if (!cues.length) return refusePlan('speechNotHere');
    const plan = newPlan('Find speech'); plan.arranges = false; plan.adopts = false;
    if (T) plan.touched.add(T.id);
    plan.pre.push(async () => {
      if (T) {
        const old = FM.captions.cues(T).filter(c => c && String(c.text == null ? '' : c.text).trim()), used = new Set();
        cues.forEach(c => {
          let best = -1, ov0 = 0;
          old.forEach((q, i) => { if (used.has(i)) return; const ov = Math.min(c.end, q.end) - Math.max(c.start, q.start); if (ov > ov0) { ov0 = ov; best = i; } });
          if (best >= 0) { c.text = String(old[best].text); if (Array.isArray(old[best].words)) c.words = clone(old[best].words); used.add(best); }
        });
      }
      const L = T || S.insertAt(capLook(s0, e0 - s0), 0);
      L.captions = cues; L.text = '';
      FM.captions.normalize(L);
      if (stays) S.setFlag(L, 'stay', true);
      plan.selectId = L.id;
    });
    const from = srcs.length === 1 ? S.itemWord(map.get(srcs[0]), R) : line('theClips');
    plan.say = stays ? line('speechStays', cues.length, from) : line('speechFound', cues.length, from);
    return plan;
  };
  let hearing = false;
  S.hearing = () => hearing;
  async function hearOne(L, onP) {
    const m = FM.media && FM.media.get ? FM.media.get(L.id) : null;
    if (!m || !m.file) throw new Error('that clip has no media file');
    if (!FM.decodeAudio || !FM.detectSpeech) throw new Error('speech detection unavailable');
    const buf = await FM.decodeAudio(m.file, { rate: 8000 });
    if (!buf) throw new Error('no decodable audio in that clip');
    const res = await FM.detectSpeech(buf, { onProgress: onP });
    const segs = (res && Array.isArray(res.segments) ? res.segments : []).map(s => ({ start: +s.start, end: +s.end })).filter(s => isFinite(s.start) && isFinite(s.end) && s.end > s.start);
    return { id: L.id, segs: segs, stats: (res && res.stats) || {} };
  }
  S.findSpeech = async function (o) {
    if (hearing) { S.say(line('listeningBusy')); return false; }
    const R0 = S.read(FM.scene), src = S.speechSources(R0, o), map0 = byIdMap();
    const queue = src.only ? [src.only] : src.group.concat(src.rest);
    if (!queue.length) { S.say(line('noSoundHere'), { refusal: 'noSound' }); return false; }
    const pid = FM.startedIn ? FM.startedIn() : null;
    const nameOf = id => S.itemWord(map0.get(id), R0) || line('theClips');
    hearing = true; S.reading++;
    let found = [], heard = 0, tried = [], failed = null, musicLike = false;
    try {
      const listen = async (ids, k0, n) => {
        const out = [];
        for (let k = 0; k < ids.length; k++) {
          const L = map0.get(ids[k]);
          if (!L) continue;
          let last = -1;
          S.say(line('listening', 0, k0 + k + 1, n), { ms: 120000 });
          try {
            const r = await hearOne(L, p => { const pc = Math.round((+p || 0) * 100); if (pc >= last + 5) { last = pc; S.say(line('listening', pc, k0 + k + 1, n), { ms: 120000 }); } });
            heard++; tried.push(L.id);
            if (r.stats && typeof r.stats.clipDbStd === 'number' && r.stats.clipDbStd < 3) musicLike = true;
            if (r.segs.length) out.push(r);
          } catch (e) {
            if (!failed) failed = { id: L.id, err: e };
            if (FM.reportError) { try { FM.reportError('finding speech for captions', e); } catch (x) {} }
          }
        }
        return out;
      };
      if (src.only) found = await listen([src.only], 0, 1);
      else {
        const n = src.group.length + src.rest.length;
        found = await listen(src.group, 0, n);
        if (!S.speechSpans(found).length) {
          found = [];
          for (let k = 0; k < src.rest.length && !found.length; k++) {
            const got = await listen([src.rest[k]], src.group.length + k, n);
            if (S.speechSpans(got).length) found = got;
          }
        }
      }
    } finally { hearing = false; S.reading--; }
    if (FM.stillIn && !FM.stillIn(pid)) return false;
    if (FM.simpleTimeline && FM.simpleTimeline.clearSay) FM.simpleTimeline.clearSay();
    if (!S.speechSpans(found).length) {
      const who = src.only ? nameOf(src.only) : (tried.length === 1 ? nameOf(tried[0]) : (src.group.length > 1 ? line('theClips') : nameOf(queue[0])));
      if (!heard && failed) S.say(line('speechFailed', nameOf(failed.id)), { refusal: 'speechFailed' });
      else S.say(musicLike && (src.only || tried.length === 1) ? line('noSpeechMusic', who) : line('noSpeech', who), { refusal: 'noSpeech' });
      return false;
    }
    const parts = found.map(r => ({ id: r.id, segs: r.segs }));
    return S.edit('Find speech', R => S.planFindSpeech(R, { parts: parts, trackId: src.trackId }));
  };
  Object.assign(S.cmd, {
    captionAdd(o) { const t = FM.time || 0; return S.edit('Add caption', R => S.planCaptionAdd(R, t, o)); },
    captionRemove(id, cue) { return S.edit('Remove caption', R => S.planCaptionRemove(R, id, cue)); },
    captionStay(id, on) { return S.edit(on ? 'Captions stay with the sound' : 'Captions follow the clips', R => S.planCaptionStay(R, id, on)); },
    findSpeech(o) { return S.findSpeech(o); }
  });
  const SEG_LEN = 3;
  const segOk = type => {
    const X = FM.fxRegistry, e = X && X.get ? X.get(type) : null;
    return !!(e && !e.hidden && X.gates && X.gates().adjOk.indexOf(type) >= 0);
  };
  S.segmentOk = segOk;
  const SEG_NOOP = { glow: 1, autograde: 1 };
  S.segmentEffects = function () { const X = FM.fxRegistry; return fxSorted().map(t => X.get(t)).filter(e => e && !e.hidden && !SEG_NOOP[e.type] && wholeKind(e.type) && !FM.simpleFx.of(e.type).hidden); };
  const wholeKind = type => segOk(type) ? 'grade' : FM.simpleFx && FM.simpleFx.offers(type, 'whole') ? 'copy' : null;
  function fxSorted() {
    const X = FM.fxRegistry, F = FM.simpleFx; if (!X || !X.all || !F) return [];
    const known = F.order(), all = known.concat(X.all().map(e => e.type).filter(t => known.indexOf(t) < 0)), at = t => { const r = F.of(t); return r ? F.SECTIONS.indexOf(r.sec) : 99; };
    return all.map((t, i) => [t, at(t), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(q => q[0]);
  }
  function makeFxCopy(inst, s, d) {
    const P = FM.scene.project, cb = FM.fxRegistry.makeInstance('copybg');
    const l = FM.makeLayer('shape', { name: segName(inst.type), shape: 'rect', x: P.width / 2, y: P.height / 2, shapeW: P.width, shapeH: P.height, fill: '#000000', start: s, duration: d });
    cb.sm = 1; l.effects = [cb, inst];
    return l;
  }
  function wholeInst(type) {
    const X = FM.fxRegistry, copy = wholeKind(type) === 'copy', inst = copy ? X.forLayer(X.makeInstance(type), null) : X.makeInstance(type);
    if (inst && copy) Object.assign(inst.params, FM.simpleFx.wholeParams(type));
    if (inst) inst.sm = 1;
    return inst;
  }
  const segOwn = L => L && Array.isArray(L.effects) ? L.effects.filter(f => !(f && f.type === 'copybg' && f.sm === 1 && S.isFxl(L))) : [];
  S.wholeKind = wholeKind; S.wholeInst = wholeInst;
  S.segmentEffect = function (L) {
    const fx = segOwn(L);
    if (fx.length !== 1 || !fx[0] || typeof fx[0].type !== 'string' || (FM.isFxContainer && FM.isFxContainer(fx[0]))) return null;
    return fx[0];
  };
  S.segmentStrength = function (L) {
    const op = L && L.transform ? L.transform.opacity : 1;
    const v = op == null ? 1 : FM.evalProp(op, FM.time || 0);
    return Math.round(Math.max(0, Math.min(1, isFinite(v) ? v : 1)) * 100);
  };
  S.segmentKeyed = function (L) { return !!(L && L.transform && FM.isAnimated(L.transform.opacity)); };
  S.segmentStrengthApply = function (L, pct) {
    if (!L || !L.transform || typeof L.transform !== 'object') return false;
    FM.shiftProp(L.transform, 'opacity', Math.max(0, Math.min(1, (+pct || 0) / 100)), FM.time || 0, { min: 0, max: 1 });
    return true;
  };
  S.segmentWhere = function (R, t) {
    const ml = MINLEN(), clips = R.main.filter(e => !e.slot);
    if (!clips.length) return null;
    const last = clips[clips.length - 1];
    const at = (e, s) => ({ start: s, duration: Math.min(SEG_LEN, e.end - s), host: e });
    if (t >= R.trackEnd - ml) return at(last, Math.max(last.start, last.end - SEG_LEN));
    const hit = S.mainAtTime(R, t);
    if (hit && hit.end - t >= ml) return at(hit, Math.max(hit.start, t));
    const next = clips.filter(e => e !== hit && e.start >= t - R.eps)[0];
    return next ? at(next, next.start) : at(last, Math.max(last.start, last.end - SEG_LEN));
  };
  function segmentSlot(R, s, e) {
    const L = FM.scene.layers;
    for (let i = 0; i < L.length; i++) if (R.isMain(L[i].id) && overlaps(L[i], s, e)) return i;
    return 0;
  }
  FM.addEffectSegment = function (inst, start, len, slot) {
    const P = FM.scene.project;
    const l = FM.makeLayer('adjustment', { name: 'Adjustment', x: P.width / 2, y: P.height / 2, start: start, duration: len });
    l.effects = [inst];
    return S.insertAt(l, slot == null ? 0 : slot);
  };
  function segTarget(R, id, map) {
    const L = map.get(id), u = R.units[id];
    return (L && (L.type === 'adjustment' || S.isFxl(L)) && u && u.kind === 'effect') ? L : null;
  }
  function segPlan(label, id) {
    const plan = newPlan(label);
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id); plan.pulse = [id];
    return plan;
  }
  const segName = type => { const e = FM.fxRegistry && FM.fxRegistry.get(type); return String((e && e.label) || type); };
  S.segmentWhole = function (R) {
    const clips = R.main.filter(e => !e.slot);
    if (!clips.length) return null;
    const s = clips[0].start, d = R.trackEnd - s;
    return d > 1e-9 ? { start: s, duration: d } : null;
  };
  function liftOverSegment(R, slot, s, e) {
    const L = FM.scene.layers, map = byIdMap();
    return L.slice(slot).filter(l => {
      const u = l && R.units[l.id];
      if (!u || R.isMain(l.id) || !(u.kind === 'text' || u.kind === 'captions' || u.kind === 'overlay')) return false;
      if (!(u.side === 'front' || u.side === 'mixed') || !overlaps(l, s, e)) return false;
      const p = l.parent && map.get(l.parent);
      return !(p && p.type === 'group');
    }).map(l => l.id);
  }
  S.planAddEffect = function (R, type, t, o) {
    if (!wholeKind(type)) return refusePlan('segmentOnClip');
    const w = S.segmentWhole(R);
    if (!w) return refusePlan('segmentNoClip');
    const plan = newPlan('Add effect'); plan.arranges = false; plan.adopts = false;
    const slot = segmentSlot(R, w.start, w.start + w.duration), lift = liftOverSegment(R, slot, w.start, w.start + w.duration);
    lift.forEach(id => plan.touched.add(id));
    plan.pre.push(async () => {
      const inst = wholeInst(type);
      if (!inst) throw new Error('no such effect: ' + type);
      const copy = wholeKind(type) === 'copy', seg = copy ? S.insertAt(makeFxCopy(inst, w.start, w.duration), slot) : FM.addEffectSegment(inst, w.start, w.duration, slot);
      if (copy) S.setFlag(seg, 'fxl', true);
      S.setFlag(seg, 'stay', true); S.setFlag(seg, 'whole', true);
      const up = lift.filter(id => FM.layerById(FM.scene, id));
      if (up.length) FM.moveLayers(up, seg.id);
      if (o && o.quiet) plan.selectNone = true; else plan.selectId = seg.id;
    });
    plan.live = line('effectAddedWhole', segName(type));
    return plan;
  };
  S.planChangeEffect = function (R, id, type, o) {
    const L = segTarget(R, id, byIdMap());
    if (!L) return refusePlan('effectGone');
    if (!wholeKind(type)) return refusePlan('segmentOnClip');
    const cur = S.segmentEffect(L);
    if (!cur && segOwn(L).length) return refusePlan('effectMany');
    if (cur && cur.type === type) return refusePlan('nothingChanged');
    const plan = segPlan('Change effect', id), as = o && o.when ? o : cur ? S.fxPage(L, cur) : null;
    if (wholeKind(type) === 'copy' && L.type === 'adjustment') {
      plan.keepSel = false; plan.removes.add(id);
      plan.pre.push(async () => {
        const inst = wholeInst(type); if (!inst) throw new Error('no such effect: ' + type);
        const n = makeFxCopy(inst, +L.start || 0, +L.duration || 0);
        if (L.transform) n.transform.opacity = JSON.parse(JSON.stringify(L.transform.opacity == null ? 1 : L.transform.opacity, FM.jsonReplacer));
        n.sm = Object.assign({}, L.sm); S.insertAt(n, Math.max(0, FM.scene.layers.indexOf(L))); S.setFlag(n, 'fxl', true);
        ['visible', 'blendMode', 'mask', 'masks'].forEach(k => { if (L[k] !== undefined) n[k] = JSON.parse(JSON.stringify(L[k], FM.jsonReplacer)); });
        if (L.name && L.name !== 'Adjustment' && !(cur && L.name === segName(cur.type))) n.name = L.name;
        plan.copies.push([id, n.id]);
        fxAsBefore(n, inst, as);
        if (o && o.quiet) plan.selectNone = true; else plan.selectId = n.id;
        plan.pulse = [n.id];
      });
      plan.live = line('effectChanged', segName(type));
      return plan;
    }
    plan.writes.push(() => {
      const inst = L.type === 'adjustment' ? FM.fxRegistry.makeInstance(type) : wholeInst(type);
      if (!inst) throw new Error('no such effect: ' + type);
      inst.sm = 1; fxAsBefore(L, inst, as);
      if (cur && L.name === segName(cur.type)) L.name = segName(type);
      if (!Array.isArray(L.effects)) L.effects = [];
      const i = cur ? L.effects.indexOf(cur) : -1;
      if (i >= 0) L.effects.splice(i, 1, inst); else L.effects.push(inst);
    });
    plan.live = line('effectChanged', segName(type));
    return plan;
  };
  S.planEffectStrength = function (R, id, v) {
    const L = segTarget(R, id, byIdMap());
    if (!L) return refusePlan('effectGone');
    const pct = Math.max(0, Math.min(100, Math.round(+v || 0)));
    if (pct === S.segmentStrength(L) && !S.segmentKeyed(L)) return refusePlan('nothingChanged');
    const plan = segPlan('Effect strength', id);
    plan.writes.push(() => { S.segmentStrengthApply(L, pct); });
    plan.live = line('lookStrengthSet', pct);
    return plan;
  };
  S.planDeleteEffect = function (R, id) {
    const L = segTarget(R, id, byIdMap());
    if (!L) return refusePlan('effectGone');
    const plan = newPlan('Delete effect'); plan.arranges = false; plan.adopts = false;
    plan.removes.add(id); plan.touched.add(id); plan.selectNone = true;
    plan.live = line('effectDeleted');
    return plan;
  };
  Object.assign(S.cmd, {
    addEffect(type, t, o) { t = t == null ? FM.time : t; return S.edit('Add effect', R => S.planAddEffect(R, type, t, o)); },
    changeEffect(id, type, o) { return S.edit('Change effect', R => S.planChangeEffect(R, id, type, o)); },
    effectStrength(id, v) { return S.edit('Effect strength', R => S.planEffectStrength(R, id, v)); },
    deleteEffect(id) { return S.edit('Delete effect', R => S.planDeleteEffect(R, id)); }
  });
  const ITEM_FX_HIDE = { threed: 1, matte: 1, repeat: 1 };
  const ITEM_FX_HIDE_ONE = { fillbehind: 1 };
  const ITEM_FX_KINDS = { main: 1, overlay: 1, text: 1, background: 1 };
  function itemFxTarget(R, id, map) {
    const L = map.get(id), u = R.units[id];
    return (L && u && ITEM_FX_KINDS[u.kind] && !L.audioOnly) ? L : null;
  }
  S.itemEffects = function (L, R) {
    const X = FM.fxRegistry, out = [], seen = {}, F = L && L.type !== 'text' ? FM.simpleFx : null, where = F && (R || S.read(FM.scene)).isMain(L.id) ? 'clip' : 'top', video = !!L && L.type === 'video';
    if (!L || !X || !X.get || !X.supportsLayer || !X.categories || !X.byCategory) return out;
    const ok = type => { const e = X.get(type); return !!(e && !e.hidden && !ITEM_FX_HIDE[e.category] && !ITEM_FX_HIDE_ONE[type] && X.supportsLayer(type, L) && (!F || F.offers(type, where, video))); };
    const add = p => { if (!seen[p.key]) { seen[p.key] = 1; out.push(p); } };
    const P = FM.effectPresets;
    let mine = [];
    try { mine = (P && P.custom) ? (P.custom() || []) : []; } catch (e) { mine = []; }
    const firstOf = {}, lead = [], rest = [];
    (FM.EFFECT_PRESETS || []).forEach(p => { const k = p && p.fx; if (k && !firstOf[k]) { firstOf[k] = 1; lead.push(p); } else rest.push(p); });
    mine.concat(lead, rest).forEach(p => {
      if (p && typeof p.id === 'string' && p.id && typeof p.fx === 'string' && p.fx !== FM.FX_CONTAINER && ok(p.fx)) add({ key: 'p:' + p.id, type: p.fx, name: String(p.name || p.fx), preset: p });
    });
    if (F) fxSorted().forEach(t => { const e = X.get(t); if (e && ok(t)) add({ key: t, type: t, name: String(e.label || t), preset: null, sec: F.of(t).sec }); });
    (X.categories() || []).forEach(c => {
      if (!c || ITEM_FX_HIDE[c.key]) return;
      (X.byCategory(c.key) || []).forEach(e => { if (e && ok(e.type)) add({ key: e.type, type: e.type, name: String(e.label || e.type), preset: null }); });
    });
    return out;
  };
  const fxAsBefore = (L, f, o) => { const P = o && (o.when === 'start' || o.when === 'end') && f.smw !== o.when ? S.fxPage(L, f) : null; if (P && P.whens.indexOf(o.when) >= 0) S.fxWhenApply(L, f, o.when, Math.max(P.lenMin, Math.min(P.lenMax, +o.len || FX_LEN))); };
  S.planItemEffect = function (R, id, key, t, o) {
    const L = itemFxTarget(R, id, byIdMap());
    if (!L) return refusePlan('itemFxGone');
    const pick = S.itemEffects(L).filter(p => p.key === key)[0];
    if (!pick) return refusePlan('itemFxUnsuited');
    const st = +L.start || 0, du = +L.duration || 0, tt = +t || 0;
    const anchor = (tt >= st && tt < st + du - 0.01) ? tt : st;
    let inst = null;
    try { inst = pick.preset ? (FM.effectPresets && FM.effectPresets.makeInstance ? FM.effectPresets.makeInstance(pick.preset, anchor, st) : null) : FM.fxRegistry.newInstance(pick.type, L); } catch (e) { inst = null; }
    if (!inst || !FM.fxRegistry.supportsLayer(inst.type, L)) return refusePlan('itemFxUnsuited');
    inst.sm = 1;
    if (!pick.preset && S.fitWhen.shaped(inst, 'start')) inst.smw = 'start';
    const rest = pick.type === 'gradientoverlay' && L.type === 'text' && FM.tfx2 && FM.tfx2.resting ? FM.tfx2.resting(L) : [];
    const plan = newPlan('Add effect');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id); plan.pulse = [id];
    plan.writes.push(() => { if (rest.length) { rest.forEach(e => { e.enabled = true; delete e._rested; }); return; } if (!Array.isArray(L.effects)) L.effects = [];
      const was = o && o.instead ? S.fxFind(L, o.instead) : null; if (was) L.effects = L.effects.filter(e => e !== was);
      L.effects.push(inst); fxAsBefore(L, inst, o); });
    plan.live = line('itemFxAdded', pick.name, S.itemWord(L, R));
    return plan;
  };
  S.planItemEffectOff = function (R, id, type) {
    const L = itemFxTarget(R, id, byIdMap());
    if (!L) return refusePlan('itemFxGone');
    if (!(L.effects || []).some(e => e && e.type === type)) return refusePlan('nothingChanged');
    const reg = FM.fxRegistry && FM.fxRegistry.get ? FM.fxRegistry.get(type) : null, plan = newPlan('Remove effect');
    plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id); plan.pulse = [id];
    plan.writes.push(() => { L.effects = L.effects.filter(e => !(e && e.type === type)); });
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    plan.live = line('itemFxOff', (reg && reg.label) || type, S.itemWord(L, R));
    return plan;
  };
  const fxVal = (L, f, key, t) => { const p = FM.fxRegistry.paramsOf(f.type).filter(q => q.key === key)[0], v = f.params ? f.params[key] : undefined; return v === undefined ? (p ? (p.legacy !== undefined ? p.legacy : p.default) : 0) : FM.evalProp(v, t == null ? FM.time || 0 : t); };
  const fxEnds = f => FM.simpleFx ? FM.simpleFx.ends(f.type) : [];
  const fxKeys = (f, when) => fxEnds(f).map(e => {
    const p = f.params && f.params[e.key], q = p && Array.isArray(p.kf) ? p.kf : [], x = q.length === 3 ? q[when === 'end' ? 0 : 2] : null;
    return x && x.split && Math.abs(x.v - e.off) < 1e-6 ? q.filter(y => y !== x) : q;
  });
  function fxSet(L, f) {
    if (!f || !f.smw || f.sm !== 1 || !S.fitWhen.shaped(f, f.smw)) return null;
    const s = +L.start || 0, z = s + (+L.duration || 0), k = fxKeys(f, f.smw)[0];
    return Math.abs(f.smw === 'end' ? k[1].t - z : k[0].t - s) < 2e-3 || k[0].t < s || k[1].t > z ? k : null;
  }
  let whenLen = new WeakMap();
  S.noteWhens = function () {
    const C = FM.collab, PZ = C && C.active && C.presence && C.presence.heldByOther ? C.presence : null; whenLen = new WeakMap();
    FM.scene.layers.forEach(l => {
      if (!l || l.locked || (PZ && PZ.heldByOther(l.id)) || !Array.isArray(l.effects)) return;
      l.effects.forEach(f => {
        if (!f || !f.smw) return;
        const k = fxSet(l, f), ends = fxEnds(f); if (!k) { delete f.smw; return; }
        whenLen.set(f, k[1].t - k[0].t); fxKeys(f, f.smw).forEach((q, i) => { f.params[ends[i].key].kf = q; q.forEach(x => { delete x.split; }); });
      });
    });
  };
  S.fitWhen = function (L) {
    const s = +L.start || 0, d = +L.duration || 0; let moved = false;
    (Array.isArray(L.effects) ? L.effects : []).forEach(f => {
      if (!f || !f.smw) return;
      if (f.sm !== 1 || !S.fitWhen.shaped(f, f.smw)) { delete f.smw; moved = true; return; }
      const ends = fxEnds(f), ks = fxKeys(f, f.smw), k = ks[0], len = Math.min(d, whenLen.has(f) && !k.some(q => q.split) ? whenLen.get(f) : k[1].t - k[0].t), a = f.smw === 'start' ? s : s + d - len;
      ks.forEach((q, i) => {
        const p = f.params[ends[i].key]; if (p.kf.length !== q.length) { p.kf = q; moved = true; }
        if (Math.abs(q[0].t - a) > 1e-9 || Math.abs(q[1].t - a - len) > 1e-9) { q[0].t = a; q[1].t = a + len; moved = true; }
      });
    });
    return moved;
  };
  S.fitWhen.shaped = function (f, when) {
    const ends = fxEnds(f), ks = fxKeys(f, when), near = (a, b) => Math.abs(a - b) < 1e-6;
    return ends.length > 0 && ks.every((k, i) => k.length === 2 && k[1].t > k[0].t && near(k[0].t, ks[0][0].t) && near(k[1].t, ks[0][1].t) && near(k[when === 'end' ? 0 : 1].v, ends[i].off));
  };
  S.fxRef = (L, f) => ({ i: L.effects.indexOf(f), type: f.type, uid: f.uid || '' });
  S.fxFind = function (L, ref) {
    const list = L && Array.isArray(L.effects) ? L.effects : [], b = ref ? list[ref.i] : null;
    return !ref ? null : (ref.uid ? list.filter(f => f && f.uid === ref.uid)[0] : null) || (b && b.type === ref.type ? b : null);
  };
  S.fxOn = L => segOwn(L).filter(f => f && f.enabled !== false && FM.fxRegistry.get(f.type) && !FM.fxRegistry.get(f.type).hidden && !(FM.isFxContainer && FM.isFxContainer(f)) && !S.isBgFill(f) && !S.isMatch(f) && !S.isCut(f));
  const FX_LEN = 0.5, FX_LEN_MIN = 0.1, FX_LEN_MAX = 3;
  S.fxPage = function (L, f) {
    const X = FM.simpleFx, ends = fxEnds(f), r = X.of(f.type) || {}, full = f.smw === 'end' ? 1 : 0;
    const k = fxSet(L, f), ks = k ? fxKeys(f, f.smw) : null, d = +L.duration || 0;
    return {
      when: k ? f.smw : ends.some(e => FM.isAnimated((f.params || {})[e.key])) ? '' : 'whole', whens: !ends.length ? [] : r.runs ? ['start', 'end'] : ['whole', 'start', 'end'],
      len: k ? k[1].t - k[0].t : 0, lenMin: Math.min(FX_LEN_MIN, d), lenMax: Math.min(FX_LEN_MAX, d),
      dials: X.dials(f.type).map(p => {
        const i = k ? ends.findIndex(e => e.key === p.key) : -1, v = i >= 0 ? ks[i][full].v : fxVal(L, f, p.key);
        if (p.type === 'color') return { key: p.key, label: p.label, color: true, v: String(v) };
        const lo = p.min, d0 = typeof p.default === 'number' ? p.default : lo, top = lo >= 0 && d0 > lo ? Math.min(p.max, lo + 4 * (d0 - lo)) : p.max;
        return { key: p.key, label: p.label, v: +v, min: Math.min(lo, +v), max: Math.max(top, +v), step: p.step || (p.max - p.min) / 100, unit: p.unit || '', percent: !!p.percent };
      })
    };
  };
  S.fxDialApply = function (L, f, key, v) {
    const p = FM.fxRegistry.paramsOf(f.type).filter(q => q.key === key)[0]; if (!p) return false;
    if (!f.params) f.params = {};
    if (p.type === 'color') {
      if (!/^#[0-9a-f]{6}$/i.test(v)) return false;
      const was = f.params[key]; if (!FM.isAnimated(was)) { f.params[key] = v; return true; }
      const t = FM.snapKfTime(FM.time || 0), k = was.kf.find(q => Math.abs(q.t - t) < 0.5 / fps()); if (k) k.v = v; else { was.kf.push({ t: t, v: v, e: 'linear' }); was.kf.sort((a, b) => a.t - b.t); }
      return true;
    }
    v = Math.max(p.min, Math.min(p.max, +v)); if (!isFinite(v)) return false;
    const i = fxSet(L, f) ? fxEnds(f).findIndex(e => e.key === key) : -1;
    if (i >= 0) fxKeys(f, f.smw)[i][f.smw === 'end' ? 1 : 0].v = v;
    else { if (f.params[key] === undefined) f.params[key] = v; FM.shiftProp(f.params, key, v, FM.time || 0, { min: p.min, max: p.max }); }
    return true;
  };
  const fxTarget = (R, id, map) => itemFxTarget(R, id, map) || segTarget(R, id, map);
  function fxStep(R, id, ref, label) {
    const L = fxTarget(R, id, byIdMap()), f = S.fxFind(L, ref);
    if (!f) return refusePlan('itemFxGone');
    const plan = newPlan(label); plan.arranges = false; plan.adopts = false; plan.keepSel = true; plan.touched.add(id); plan.pulse = [id];
    plan.after = () => { if (FM.requestRender) FM.requestRender(); };
    return { L: L, f: f, plan: plan };
  }
  S.planFxDial = function (R, id, ref, key, v) {
    const q = fxStep(R, id, ref, 'Effect setting'); if (!q.f) return q;
    const now = S.fxPage(q.L, q.f).dials.filter(d => d.key === key)[0];
    if (!now) return refusePlan('itemFxGone');
    if (now.color ? String(v).toLowerCase() === now.v.toLowerCase() : Math.abs(+v - now.v) < 1e-9) return refusePlan('nothingChanged');
    q.plan.writes.push(() => { S.fxDialApply(q.L, q.f, key, v); });
    q.plan.live = line('fxSet', now.label, now.color ? '' : S.fxSays(now, +v));
    return q.plan;
  };
  S.fxSays = (d, v) => d.percent ? Math.round(v * 100) + '%' : (+(+v).toFixed(d.step >= 1 ? 0 : d.step >= 0.1 ? 1 : 2)) + (/^[%°]$/.test(d.unit) ? d.unit : d.unit === 's' ? ' s' : '');
  S.fxWhenApply = function (L, f, when, len) {
    const ends = fxEnds(f), rows = FM.fxRegistry.paramsOf(f.type), s = +L.start || 0, z = s + (+L.duration || 0), ks = fxSet(L, f) ? fxKeys(f, f.smw) : null, at = f.smw === 'end' ? 1 : 0, none = (v, i) => Math.abs(v - ends[i].off) < 1e-6;
    if (!f.params) f.params = {};
    const full = ends.map((e, i) => {
      const p = f.params[e.key]; if (ks) return ks[i][at].v;
      return FM.isAnimated(p) ? p.kf.reduce((a, q) => Math.abs(q.v - e.off) > Math.abs(a - e.off) ? q.v : a, e.off) : fxVal(L, f, e.key);
    });
    if (full.length && full.every(none)) { const p = rows.filter(r => r.key === ends[0].key)[0]; full[0] = Math.abs(p.default - ends[0].off) > 1e-6 ? p.default : p.max; }
    full.forEach((v, i) => {
      const off = ends[i].off;
      f.params[ends[i].key] = when === 'whole' ? v : { kf: when === 'start' ? [{ t: s, v: v, e: 'linear' }, { t: s + len, v: off, e: 'easeOut' }] : [{ t: z - len, v: off, e: 'linear' }, { t: z, v: v, e: 'easeIn' }] };
    });
    f.sm = 1; if (when === 'whole') { delete f.smw; whenLen.delete(f); } else { f.smw = when; whenLen.set(f, len); }
  };
  S.planFxWhen = function (R, id, ref, when, len) {
    const q = fxStep(R, id, ref, 'Effect time'); if (!q.f) return q;
    const pg = S.fxPage(q.L, q.f), n = Math.max(pg.lenMin, Math.min(pg.lenMax, +len || pg.len || Math.min(FX_LEN, (+q.L.duration || 0) / 2)));
    if (pg.whens.indexOf(when) < 0) return refusePlan('itemFxUnsuited');
    if (when === pg.when && (when === 'whole' || Math.abs(n - pg.len) < 1e-9)) return refusePlan('nothingChanged');
    q.plan.writes.push(() => { S.fxWhenApply(q.L, q.f, when, n); });
    q.plan.live = line('fxWhen', when);
    return q.plan;
  };
  S.planFxRemove = function (R, id, ref) {
    const map = byIdMap(), seg = segTarget(R, id, map);
    if (seg && segOwn(seg).length < 2) return S.planDeleteEffect(R, id);
    const q = fxStep(R, id, ref, 'Remove effect'); if (!q.f) return q;
    q.plan.writes.push(() => { q.L.effects = q.L.effects.filter(x => x !== q.f); });
    q.plan.live = line('itemFxOff', segName(q.f.type), S.itemWord(q.L, R));
    return q.plan;
  };
  Object.assign(S.cmd, {
    fxDial(id, ref, key, v) { return S.edit('Effect setting', R => S.planFxDial(R, id, ref, key, v)); },
    fxWhen(id, ref, when, len) { return S.edit('Effect time', R => S.planFxWhen(R, id, ref, when, len)); },
    fxRemove(id, ref) { return S.edit('Remove effect', R => S.planFxRemove(R, id, ref)); }
  });
  S.segmentOver = function (R, id) {
    const u = R && R.units ? R.units[id] : null;
    if (!u || u.kind !== 'effect' || !u.host || String(u.host).indexOf('slot:') === 0) return false;
    const L = FM.layerById(FM.scene, id), e = (R.main || []).filter(x => x.id === u.host)[0];
    if (!L || !e) return false;
    return (+L.start || 0) + (+L.duration || 0) > e.end + R.eps;
  };
  Object.assign(S.cmd, {
    itemEffect(id, key, t, o) { t = t == null ? FM.time : t; return S.edit('Add effect', R => S.planItemEffect(R, id, key, t, o)); },
    itemEffectOff(id, type) { return S.edit('Remove effect', R => S.planItemEffectOff(R, id, type)); }
  });
  const X_NAME = 24;
  const xName = n => { const s = String(n == null ? '' : n).trim().replace(/\s+/g, ' '); return s.length > X_NAME ? s.slice(0, X_NAME) + '…' : s; };
  const xIsCap = l => !!l && l.type === 'text' && Array.isArray(l.captions);
  const xVisual = l => !!l && l.type !== 'group' && l.type !== 'camera' && l.type !== 'null' && l.audioOnly !== true && !(l.sm && l.sm.snd === true) && !xIsCap(l);
  const xSpanOf = ls => {
    if (!ls.length) return { s: 0, e: 0 };
    return { s: Math.min.apply(null, ls.map(l => +l.start || 0)), e: Math.max.apply(null, ls.map(l => (+l.start || 0) + (+l.duration || 0))) };
  };
  function xSlot(R, kind, s, e) {
    const L = FM.scene.layers, at = id => Math.max(0, L.findIndex(l => l.id === id));
    if (kind === 'audio') return L.length;
    if (kind === 'captions') return 0;
    if (kind === 'effect') return segmentSlot(R, s, e);
    if (kind === 'text') { const a = S.bandAnchor('text', s, e, null); return a ? at(a) : 0; }
    const a = S.bandAnchor('overlay', s, e, null);
    if (a) return at(a);
    const words = L.filter(x => x.type === 'text' && overlaps(x, s, e));
    return words.length ? L.indexOf(words[words.length - 1]) + 1 : 0;
  }
  function xSnap(i) {
    const L = FM.scene.layers;
    for (let hop = 0; hop < 64 && i > 0 && i < L.length; hop++) {
      const pid = L[i] && L[i].parent, gi = pid ? L.findIndex(l => l.id === pid && l.type === 'group') : -1;
      if (gi < 0 || gi >= i) break;
      i = gi;
    }
    return i;
  }
  function xShift(layers, d, end) {
    const ml = MINLEN();
    layers.forEach(l => {
      const s0 = +l.start || 0, ns = s0 + d;
      l.start = ns;
      if (d) S.shiftKeys(l, d);
      if (!isFinite(end)) return;
      const len = +l.duration || 0;
      if (ns >= end - ml) {
        const back = Math.max(0, end - ml) - ns;
        l.start = Math.max(0, end - ml);
        if (back) S.shiftKeys(l, back);
      }
      const room = end - (+l.start || 0);
      if ((+l.start || 0) + len > end + 1e-9) {
        if (l.type === 'video') { const r = FM.trimClipEdge(l, 'tail', room - len, srcDurOf(l)); l.duration = r.duration; l.trimStart = r.trimStart; }
        else l.duration = Math.max(ml, room);
      }
    });
  }
  function xGroup(members, name) {
    const sp = xSpanOf(members);
    const g = FM.makeLayer('group', { name: name || 'Group', x: 0, y: 0, start: sp.s, duration: Math.max(MINLEN(), sp.e - sp.s) });
    g.collapsed = true;
    S.setFlag(g, 'unit', true);
    members.forEach(l => { if (!l.parent) l.parent = g.id; });
    return g;
  }
  const xSound = l => !!l && l.type !== 'group' && !xIsCap(l) && (l.audioOnly === true || (l.sm && l.sm.snd === true));
  function xTies(layers) { const v = layers.filter(xVisual).length; return v >= 2 || (v === 1 && layers.some(xSound)); }
  function xWrapAll(layers, name) {
    const caps = layers.filter(xIsCap), rest = layers.filter(l => !xIsCap(l));
    const g = xGroup(rest, name);
    return caps.concat([g], rest);
  }
  function xWrapRuns(layers, mainIds, name) {
    const ok = l => !l.parent && !mainIds.has(l.id) && (xVisual(l) || l.type === 'group') && !(l.sm && l.sm.stay);
    const desc = g => layers.filter(l => { let p = l.parent, h = 0; while (p && h++ < 64) { if (p === g.id) return true; const q = layers.find(x => x.id === p); p = q ? q.parent : null; } return false; });
    const runs = [];
    let cur = [];
    const flush = () => { if (cur.length >= 2) runs.push(cur); cur = []; };
    layers.filter(l => !l.parent).forEach(l => {
      if (!ok(l)) { flush(); return; }
      if (cur.length && Math.abs((+l.start || 0) - (+cur[0].start || 0)) > 1e-6) flush();
      cur.push(l);
    });
    flush();
    const out = layers.slice();
    runs.forEach(run => {
      const span = run.reduce((a, l) => a.concat([l], l.type === 'group' ? desc(l) : []), []);
      const g = xGroup(span.filter(l => run.indexOf(l) >= 0 || l.type !== 'group'), name);
      run.forEach(l => { l.parent = g.id; });
      out.splice(out.indexOf(run[0]), 0, g);
    });
    return out;
  }
  function xTemplateParts(block, mainSet) {
    const byId = new Map(block.map(l => [l.id, l])), idx = l => block.indexOf(l);
    const inGroup = l => { const p = l.parent ? byId.get(l.parent) : null; return !!p && p.type === 'group'; };
    const rootOf = l => { let cur = l; for (let h = 0; h < 64 && inGroup(cur); h++) cur = byId.get(cur.parent); return cur; };
    const units = new Map();
    block.forEach(l => { const r = rootOf(l); if (!units.has(r.id)) units.set(r.id, []); units.get(r.id).push(l); });
    const drawn = ls => ls.filter(l => l.type !== 'group' && l.type !== 'camera' && l.type !== 'null');
    const clips = block.filter(l => mainSet.has(l.id) && l.type !== 'group').map(l => ({ z: idx(l), s: +l.start || 0, e: (+l.start || 0) + (+l.duration || 0) }));
    const row = new Set(), loose = [];
    units.forEach(ls => {
      if (ls.some(l => mainSet.has(l.id))) { ls.forEach(l => row.add(l)); return; }
      const vis = ls.filter(xVisual), cap = ls.some(xIsCap);
      const kind = vis.length ? (vis[0].type === 'text' ? 'text' : vis[0].type === 'adjustment' || S.isFxl(vis[0]) ? 'effect' : 'overlay') : (cap ? 'captions' : 'audio');
      if (vis.length) {
        const d = drawn(ls).length ? drawn(ls) : ls, sp = xSpanOf(d), z = Math.max.apply(null, d.map(idx));
        const over = clips.filter(c => Math.min(c.e, sp.e) - Math.max(c.s, sp.s) > 1e-9);
        if (over.length && !over.every(c => z < c.z)) { ls.forEach(l => row.add(l)); return; }
      }
      loose.push({ layers: ls, kind: kind });
    });
    return { row: block.filter(l => row.has(l)), loose: loose };
  }
  function xPlaceBands(R, loose, mainSet) {
    const isMainNow = id => mainSet.has(id) || R.isMain(id);
    for (let k = loose.length - 1; k >= 0; k--) {
      const u = loose[k], L = FM.scene.layers, vis = u.layers.filter(xVisual), sp = xSpanOf(vis.length ? vis : u.layers);
      let at = 0;
      if (u.kind === 'effect') { for (let i = 0; i < L.length; i++) if (isMainNow(L[i].id) && overlaps(L[i], sp.s, sp.e)) { at = i; break; } }
      else at = xSlot(R, u.kind, sp.s, sp.e);
      FM.scene.layers.splice.apply(FM.scene.layers, [xSnap(at), 0].concat(u.layers));
    }
  }
  function xMount(pk, layers, plan) {
    const ids = new Set(layers.map(l => l.id)), mounted = [], stored = [];
    pk.used = true;
    if (plan) (plan.unmount = plan.unmount || []).push(why => xUnmount(pk, mounted, stored, why));
    pk.recs.forEach((rec, nid) => {
      if (!ids.has(nid)) return;
      rec.fileKey = pk.key;
      FM.media.set(nid, rec); mounted.push(nid);
      if (rec.kind === 'video' && rec.el && !rec._smSeek) { rec._smSeek = true; rec.el.addEventListener('seeked', () => { if (!FM.playing && FM.requestRender) FM.requestRender(); }); }
      if (FM.wireVideoRepaint) FM.wireVideoRepaint(rec);
    });
    pk.lost.forEach(x => { if (ids.has(x.id) && FM.storage && FM.storage.writeMedia) stored.push({ id: x.id, p: FM.storage.writeMedia(x.id, { file: x.file, kind: x.kind }) }); });
  }
  function xUnmount(pk, mounted, stored, why) {
    pk.used = false;
    const drop = () => {
      if (pk.used) return;
      const live = new Set(FM.scene.layers.map(l => l.id));
      mounted.forEach(nid => { if (!live.has(nid) && FM.media.get(nid) === pk.recs.get(nid)) FM.media.remove(nid); });
      stored.forEach(s => { if (!live.has(s.id)) Promise.resolve(s.p).catch(() => {}).then(() => { if (FM.storage && FM.storage.removeMedia && !FM.scene.layers.some(l => l.id === s.id)) FM.storage.removeMedia(s.id); }); });
      xRelease(pk);
    };
    if (why === 'ask') setTimeout(drop, 30000); else drop();
  }
  function xRelease(pk) {
    if (!pk || pk.used || pk.released || !pk.recs) return;
    pk.released = true;
    pk.recs.forEach(rec => { if (FM.letGoMedia && !rec._released) FM.letGoMedia(rec); });
  }
  S.readPack = async function (kind, id) {
    const store = kind === 'template' ? FM.templates : FM.elements;
    const meta = ((store && store.list && store.list()) || []).filter(x => x && x.id === id)[0] || null;
    const name = xName(meta && meta.name);
    if (!store || !store.getPack || !FM.storage || !FM.storage._reIdLayers) return { missing: true, name: name };
    const pickedIn = FM.startedIn ? FM.startedIn() : null;
    let pack = null;
    try { pack = await store.getPack(id); } catch (e) { pack = null; }
    if (!pack || !Array.isArray(pack.layers)) return { missing: true, name: name };
    const re = FM.storage._reIdLayers(pack.layers);
    const recs = new Map(), lost = [];
    FM._importing = (FM._importing || 0) + 1;
    try {
      for (const oldId of Object.keys(pack.media || {})) {
        const nid = re.map[oldId], md = pack.media[oldId];
        if (!nid || !md || !md.file) continue;
        try {
          const rec = md.kind === 'video' ? await FM.loadVideoFile(md.file) : await FM.loadImageFile(md.file);
          if (rec) recs.set(nid, rec); else lost.push({ id: nid, file: md.file, kind: md.kind });
        } catch (e) { lost.push({ id: nid, file: md.file, kind: md.kind }); }
      }
    } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
    const pk = { kind: kind, id: id, key: (kind === 'template' ? 'tpl:' : 'elem:') + id, name: name, project: pack.project || null,
                 layers: re.layers, recs: recs, lost: lost, used: false, released: false, camera: false,
                 mains: [], mainLayerIds: [], flagIds: [], stayIds: [], p0: 0, hold: 0, relT: 0 };
    if (FM.stillIn && !FM.stillIn(pickedIn)) { xRelease(pk); return null; }
    const cams = new Set(pk.layers.filter(l => l && l.type === 'camera').map(l => l.id));
    if (cams.size) {
      pk.camera = true;
      pk.layers = pk.layers.filter(l => !cams.has(l.id));
      pk.layers.forEach(l => { if (l.parent && cams.has(l.parent)) l.parent = null; });
    }
    pk.layers.forEach(l => {
      const rec = recs.get(l.id);
      if (!rec) return;
      if (rec.width > 0 && rec.height > 0) { l.srcW = rec.width; l.srcH = rec.height; l.srcRev = Number.isInteger(l.mediaRev) && l.mediaRev >= 0 ? l.mediaRev : 0; }
      else if (l.type === 'video') S.setFlag(l, 'snd', true);
    });
    if (kind === 'template') {
      const PR = S.classify({ project: pk.project || {}, layers: pk.layers }, { media: nid => recs.get(nid) || null, linked: true });
      const byP = new Map(pk.layers.map(l => [l.id, l]));
      const see = l => !!l && l.type !== 'group' && ((!!l.blendMode && l.blendMode !== 'normal' && !/^mask-/.test(l.blendMode)) || (typeof (l.transform && l.transform.opacity) === 'number' && l.transform.opacity < 1));
      const under = gid => pk.layers.filter(l => { let p = l.parent, h = 0; while (p && h++ < 64) { if (p === gid) return true; const q = byP.get(p); p = q ? q.parent : null; } return false; });
      pk.mains = PR.main.filter(e => !e.slot && byP.has(e.id) && !see(byP.get(e.id))).map(e => e.id);
      pk.mains.forEach(id => {
        const l = byP.get(id);
        if (l.type !== 'group') { pk.mainLayerIds.push(id); pk.flagIds.push(id); return; }
        const kids = under(id);
        pk.mainLayerIds.push(id); kids.forEach(k => pk.mainLayerIds.push(k.id));
        let pics = kids.filter(k => k.type === 'video' || k.type === 'image' || k.type === 'shape');
        if (!pics.length) pics = kids.filter(k => k.type === 'text' && !xIsCap(k));
        pics.forEach(k => pk.flagIds.push(k.id));
      });
      const timed = pk.mainLayerIds.map(i => byP.get(i)).filter(l => l && l.type !== 'group');
      pk.p0 = timed.length ? Math.min.apply(null, timed.map(l => +l.start || 0)) : 0;
      Object.keys(PR.units).forEach(uid => { const u = PR.units[uid], l = byP.get(uid); if (u && l && u.kind === 'audio' && !u.host && !(l.sm && l.sm.twin)) pk.stayIds.push(uid); });
    }
    S.onCopy(pk.layers, 'pack', { element: kind !== 'template' });
    if (kind !== 'template') pk.layers.forEach(l => { if (l.type === 'group' && l.sm && l.sm.unit) S.setFlag(l, 'unit', false); });
    pk.json = JSON.stringify(pk.layers, FM.jsonReplacer);
    pk.layers = null;
    packArm(pk);
    return pk;
  };
  const packMs = () => (S._packLetGoMs > 0 ? S._packLetGoMs : 30000);
  function packArm(pk) { clearTimeout(pk.relT); pk.relT = setTimeout(() => { pk.relT = 0; if (!pk.used && !pk.hold) xRelease(pk); }, packMs()); }
  S.holdPack = function (pk) { if (!pk || pk.missing || !pk.recs || pk.released) return; pk.hold = (pk.hold || 0) + 1; clearTimeout(pk.relT); pk.relT = 0; };
  S.unholdPack = function (pk) { if (!pk || pk.missing || !pk.recs || !(pk.hold > 0)) return; pk.hold--; if (!pk.hold && !pk.used && !pk.released) packArm(pk); };
  S.planAddShape = function (R, kind, o, t) {
    if (!kind || typeof kind !== 'string') return refusePlan('shapeGone');
    o = o || {};
    const name = String(o.name || (kind.charAt(0).toUpperCase() + kind.slice(1)));
    const plan = newPlan('Add shape'); plan.arranges = false; plan.adopts = false;
    plan.pre.push(async () => {
      const P = FM.scene.project, c = S.clampToTrack(R, Math.max(0, +t || 0), FM.defaultLayerDuration());
      const d = Math.round(Math.min(P.width, P.height) / 3), asp = o.aspect || (FM.SHAPE_ASPECT && FM.SHAPE_ASPECT[kind]) || [1, 1];
      const l = FM.makeLayer('shape', { name: name, shape: kind, x: P.width / 2, y: P.height / 2, shapeW: Math.round(d * asp[0]), shapeH: Math.round(d * asp[1]),
        start: c.start, duration: c.duration, extra: o.extra });
      const keepRow = addRowMark();
      FM.scene.layers.splice(xSnap(xSlot(R, 'overlay', c.start, c.start + c.duration)), 0, l);
      keepRow();
      plan.selectId = l.id;
    });
    plan.live = line('shapeAdded');
    return plan;
  };
  function xLoose(R, pk, t, label) {
    const layers0 = JSON.parse(pk.json);
    if (!layers0.length) return refusePlan('packEmpty');
    const sp = xSpanOf(layers0), clips = R.main.filter(e => !e.slot), want = Math.max(0, +t || 0);
    const at = clips.length ? S.clampToTrack(R, want, Math.max(MINLEN(), sp.e - sp.s)).start : want;
    const d = at - sp.s, end = clips.length ? R.trackEnd : Infinity;
    const plan = newPlan(label); plan.arranges = false; plan.adopts = false;
    plan.pre.push(async () => {
      if (pk.released) throw new Error('the pack’s files were let go before it was used');
      const layers = JSON.parse(pk.json), byNew = new Map(layers.map(l => [l.id, l]));
      xShift(layers, d, end);
      pk.stayIds.forEach(id => { const l = byNew.get(id); if (l) S.setFlag(l, 'stay', true); });
      const block = pk.kind === 'template' ? xWrapRuns(layers, new Set(), pk.name) : (xTies(layers) ? xWrapAll(layers, pk.name) : layers);
      block.forEach(l => onTop(l, R));
      const top = block.filter(xVisual)[0] || null, bs = xSpanOf(block);
      const kind = top ? (top.type === 'text' ? 'text' : top.type === 'adjustment' || S.isFxl(top) ? 'effect' : 'overlay') : (block.some(xIsCap) ? 'captions' : 'audio');
      const keepRow = addRowMark();
      FM.scene.layers.splice.apply(FM.scene.layers, [xSnap(xSlot(R, kind, bs.s, bs.e)), 0].concat(block));
      keepRow();
      xMount(pk, block, plan);
      if (pk.recs.size || pk.lost.length) plan.mints = true;
      plan.selectId = top ? top.id : (block[0] ? block[0].id : null);
    });
    return plan;
  }
  S.planAddElement = function (R, pk, t) {
    if (!pk || pk.missing) return refusePlan('packMissing');
    const plan = xLoose(R, pk, t, 'Add element');
    if (plan.refuse) return plan;
    plan.live = line('elementAdded', pk.name);
    if (pk.camera) plan.say = plan.live + ' · ' + line('packCamera');
    return plan;
  };
  S.planAddTemplate = function (R, pk, t) {
    if (!pk || pk.missing) return refusePlan('packMissing');
    if (!pk.mains.length) {
      const loose = xLoose(R, pk, t, 'Add template');
      if (loose.refuse) return loose;
      loose.live = line('templateAdded', pk.name, 0);
      if (pk.camera) loose.say = loose.live + ' · ' + line('packCamera');
      return loose;
    }
    const map = byIdMap(), layers0 = JSON.parse(pk.json), mainSet = new Set(pk.mainLayerIds);
    const j = S.insertIndexAt(R, +t || 0);
    if (j < R.main.length && R.main[j].seam && R.main[j].seam.kind === 'blend') return refusePlan('insertFade', { a: j, b: j + 1 });
    const at = j === 0 ? (R.main[0] ? R.main[0].start : 0) : R.main[j - 1].end;
    let newEnd = at;
    layers0.forEach(l => { if (mainSet.has(l.id) && l.type !== 'group') newEnd = Math.max(newEnd, (at + ((+l.start || 0) - pk.p0)) + (+l.duration || 0)); });
    const span = newEnd - at;
    if (!(span > 0)) return refusePlan('packEmpty');
    const rd = riderPlan(R, map, tmShift(at, span));
    const plan = newPlan('Add template');
    const rp = ripple(plan, R, j, span, new Set(), newEnd, true);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    rd.attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    const anchor = S.rowAnchor(R, j);
    plan.pre.push(async () => {
      if (pk.released) throw new Error('the template’s files were let go before it was used');
      const layers = JSON.parse(pk.json), byNew = new Map(layers.map(l => [l.id, l]));
      layers.forEach(l => { const s0 = +l.start || 0, ns = at + (s0 - pk.p0); l.start = ns; if (ns !== s0) S.shiftKeys(l, ns - s0); });
      pk.flagIds.forEach(id => { const l = byNew.get(id); if (l && S.setFlag(l, 'main', true)) muteIfMode(l); });
      pk.stayIds.forEach(id => { const l = byNew.get(id); if (l) S.setFlag(l, 'stay', true); });
      const block = xWrapRuns(layers, mainSet, pk.name);
      const parts = xTemplateParts(block, mainSet);
      const keepRow = addRowMark();
      const ai = anchor ? FM.scene.layers.findIndex(l => l.id === anchor) : -1;
      FM.scene.layers.splice.apply(FM.scene.layers, [ai >= 0 ? xSnap(ai) : 0, 0].concat(parts.row));
      if (ai < 0) placeFirstMain(parts.row, at, newEnd, R);
      plan.post.push(() => { try { xPlaceBands(R, parts.loose, mainSet); } finally { keepRow(); } });
      xMount(pk, block, plan);
      plan.mints = true;
      plan.selectId = pk.mains[0];
    });
    plan.time = at;
    plan.live = line('templateAdded', pk.name, pk.mains.length);
    if (pk.camera) plan.say = plan.live + ' · ' + line('packCamera');
    return plan;
  };
  const xPic = l => !!l && (l.type === 'video' || l.type === 'image') && l.audioOnly !== true && !(l.sm && l.sm.snd === true);
  S.packSlots = function (pk) {
    if (!pk || pk.missing || !pk.json || !(pk.mains && pk.mains.length)) return [];
    const byP = new Map(JSON.parse(pk.json).map(l => [l.id, l]));
    return pk.mains.map(id => byP.get(id)).filter(xPic).map(l => ({ id: l.id, start: +l.start || 0, dur: +l.duration || 0 }));
  };
  S.myClips = function (R, max) {
    const out = [], map = byIdMap();
    for (let i = 0; R && i < R.main.length && out.length < max; i++) {
      const e = R.main[i], l = e.slot ? null : map.get(e.id), m = l && FM.media && FM.media.get ? FM.media.get(l.id) : null;
      if (!xPic(l) || !m || !m.file || !(m.width > 0 && m.height > 0)) break;
      out.push(l);
    }
    return out;
  };
  S.planUseMyClips = function (R, pk) {
    if (!pk || pk.missing) return refusePlan('packMissing');
    const slots = S.packSlots(pk);
    if (!slots.length) return refusePlan('tplNoPlaces');
    const mine = S.myClips(R, slots.length), n = mine.length;
    if (!n) return refusePlan('tplNoClips');
    const fade = S.mineFades(R, n); if (fade) return refusePlan('tplFade', fade);
    const map = byIdMap(), mainSet = new Set(pk.mainLayerIds);
    const byP = new Map(JSON.parse(pk.json).map(l => [l.id, l]));
    const fills = mine.map((L, k) => {
      const s = slots[k], P0 = byP.get(s.id), m = FM.media.get(L.id), video = m.kind === 'video';
      let tr = 0, nd = s.dur;
      if (video && m.duration > 0) {
        tr = Math.max(0, Math.min(+L.trimStart || 0, m.duration - 0.05));
        const avail = FM.maxDurForSource ? FM.maxDurForSource(P0, m.duration - tr) : (m.duration - tr) / (FM.speedAt(P0, +P0.start || 0) || 1);
        nd = Math.max(0.1, Math.min(s.dur, avail));
      }
      const twins = twinsOf(R, R.main[k], map);
      return { L: L, rec: m, id: s.id, start0: s.start, d0: s.dur, nd: nd, tr: tr, video: video, twins: twins, ear: twins[0] || L };
    });
    const adj = new Map();
    byP.forEach(l => adj.set(l.id, { s: +l.start || 0, d: +l.duration || 0 }));
    fills.slice().sort((a, b) => a.start0 - b.start0).forEach(f => {
      const me = adj.get(f.id), nd = Math.min(f.nd, me.d), cut = me.d - nd, ne = me.s + nd, oe = me.s + me.d;
      if (cut > 1e-9) adj.forEach((x, id) => {
        if (id === f.id) return;
        if (x.s >= ne - 1e-6) x.s -= cut;
        else if (x.s + x.d > ne + 1e-6) x.d = Math.max(MINLEN(), (x.s + x.d > oe + 1e-6 ? x.s + x.d - cut : ne) - x.s);
      });
      me.d = nd; f.nd = nd;
    });
    if (fills.some(f => f.nd < MINLEN() - SLACK)) return refusePlan('shortSource');
    const at = R.main[0].start;
    const toRow = l => at + (adj.get(l.id) ? adj.get(l.id).s : (+l.start || 0)) - pk.p0;
    let newEnd = at;
    byP.forEach(l => { if (mainSet.has(l.id) && l.type !== 'group') newEnd = Math.max(newEnd, toRow(l) + adj.get(l.id).d); });
    if (!(newEnd > at)) return refusePlan('packEmpty');
    const u1 = R.main[n] ? R.main[n].start : R.main[n - 1].end;
    const plan = newPlan('Use my clips');
    const twinIds = new Set(), skip = new Set(mine.map(L => L.id));
    mine.forEach((L, k) => {
      plan.touched.add(L.id);
      unitLayers(L.id, map).forEach(x => plan.removes.add(x.id));
      twinsOf(R, R.main[k], map).forEach(t => { twinIds.add(t.id); plan.touched.add(t.id); unitLayers(t.id, map).forEach(x => plan.removes.add(x.id)); });
    });
    const zi = new Map(FM.scene.layers.map((l, i) => [l.id, i])), sides = [];
    fills.forEach(f => {
      const s0 = toRow(byP.get(f.id));
      (R.followers[f.L.id] || []).forEach(fid => {
        const x = map.get(fid);
        if (!x || twinIds.has(fid) || plan.removes.has(fid)) return;
        const off = Math.max(0, (+x.start || 0) - (+f.L.start || 0)), xd = +x.duration || 0;
        addLand(plan, fid, off < f.nd - R.eps ? s0 + off : Math.max(s0, s0 + f.nd - xd));
        sides.push({ id: fid, z: zi.get(fid), below: zi.get(fid) > zi.get(f.L.id) });
      });
    });
    const rp = ripple(plan, R, n, newEnd - u1, skip, newEnd, true);
    tailMove(plan, R, rp.end != null ? rp.end : newEnd, map);
    const pieces = [{ lo: 0, hi: at, i0: 0, k: 1 }];
    fills.forEach((f, k) => {
      const a = R.main[k].start, b = k + 1 < n ? R.main[k + 1].start : u1, keep = Math.max(0, Math.min(f.nd, b - a)), s0 = toRow(byP.get(f.id));
      pieces.push({ lo: a, hi: a + keep, i0: s0, k: 1 });
      if (a + keep < b) pieces.push({ lo: a + keep, hi: b, i0: s0 + keep, k: 0 });
    });
    pieces.push({ lo: u1, hi: BIG, i0: newEnd, k: 1 });
    riderPlan(R, map, tmMake(pieces, false)).attach(plan);
    const cb = couplingBlock(plan, R, map); if (cb) return refusePlan(cb.kind, cb);
    const anchor = mine[0].id;
    plan.pre.push(async () => {
      if (pk.released) throw new Error('the template’s files were let go before it was used');
      const recs = [];
      (plan.unmount = plan.unmount || []).push(() => recs.forEach(r => { if (FM.media.get(r.id) === r.rec && !FM.layerById(FM.scene, r.id)) FM.media.remove(r.id); if (FM.letGoMedia) FM.letGoMedia(r.rec); }));
      FM._importing = (FM._importing || 0) + 1;
      try {
        for (const f of fills) {
          let r = null;
          try { r = f.video ? await FM.loadVideoFile(f.rec.file) : await FM.loadImageFile(f.rec.file); } catch (e) { r = null; }
          if (r && gone() && FM.letGoMedia) FM.letGoMedia(r);
          stays();
          if (!r) throw new Error('a clip’s footage would not open');
          if (FM._carryStoredFile) FM._carryStoredFile(f.rec, r);
          recs.push({ id: f.id, rec: r, f: f });
        }
      } finally { FM._importing = Math.max(0, (FM._importing || 1) - 1); }
      if (pk.released) throw new Error('the template’s files were let go while his footage opened');
      const layers = JSON.parse(pk.json), byNew = new Map(layers.map(l => [l.id, l]));
      const box = new Map(fills.map(f => { const r0 = pk.recs.get(f.id), L0 = byNew.get(f.id); return [f.id, r0 && r0.width > 0 ? { width: r0.width, height: r0.height } : (L0 && L0.srcW > 0 ? { width: L0.srcW, height: L0.srcH } : null)]; }));
      layers.forEach(l => {
        const s0 = +l.start || 0, ns = toRow(l), a = adj.get(l.id);
        l.start = ns; if (ns !== s0) S.shiftKeys(l, ns - s0);
        if (a && Math.abs(a.d - (+l.duration || 0)) > 1e-12) l.duration = a.d;
      });
      recs.forEach(r => {
        const P = byNew.get(r.id), f = r.f;
        if (!P) return;
        P.duration = f.nd;
        if (f.video) P.trimStart = f.tr;
        P.type = r.rec.kind;
        matchGone(P);
        if (f.L.name) P.name = f.L.name;
        if (FM._fitReplacedMedia) FM._fitReplacedMedia(P, box.get(r.id), r.rec);
        if (r.rec.width > 0 && r.rec.height > 0) { P.srcW = r.rec.width; P.srcH = r.rec.height; P.srcRev = Number.isInteger(P.mediaRev) && P.mediaRev >= 0 ? P.mediaRev : 0; }
        if (f.video && r.rec.kind === 'video') {
          const e = f.ear, v = e.volume, dv = (+P.start || 0) - (+f.L.start || 0);
          P.muted = !!e.muted;
          if (v && typeof v === 'object' && Array.isArray(v.kf)) { const c = JSON.parse(JSON.stringify(v)); c.kf.forEach(k => { k.t += dv; }); P.volume = c; }
          else P.volume = typeof v === 'number' ? v : 1;
          S.setFlag(P, 'muteByMode', !!(e === f.L && e.muted && e.sm && e.sm.muteByMode));
        }
      });
      pk.flagIds.forEach(id => { const l = byNew.get(id); if (l && S.setFlag(l, 'main', true)) muteIfMode(l); });
      pk.stayIds.forEach(id => { const l = byNew.get(id); if (l) S.setFlag(l, 'stay', true); });
      const block = xWrapRuns(layers, mainSet, pk.name), parts = xTemplateParts(block, mainSet);
      const keepRow = addRowMark();
      const ai = FM.scene.layers.findIndex(l => l.id === anchor);
      FM.scene.layers.splice.apply(FM.scene.layers, [ai >= 0 ? xSnap(ai) : 0, 0].concat(parts.row));
      plan.post.push(() => {
        try {
          const row = parts.row, first = row[0], last = row[row.length - 1];
          if (first && last) {
            sides.slice().sort((p, q) => p.z - q.z).filter(sd => !sd.below).concat(sides.slice().sort((p, q) => q.z - p.z).filter(sd => sd.below)).forEach(sd => {
              const L = FM.scene.layers, x = FM.layerById(FM.scene, sd.id), xi = x ? L.indexOf(x) : -1, fi = L.indexOf(first), li = L.indexOf(last);
              if (xi < 0 || fi < 0 || li < 0 || !FM.moveLayers) return;
              const unit = unitLayers(sd.id, byIdMap()).map(l => l.id);
              if (sd.below && xi < fi) { const nx = L.slice(li + 1).find(l => unit.indexOf(l.id) < 0); FM.moveLayers(unit, nx ? nx.id : null); }
              else if (!sd.below && xi > li) FM.moveLayers(unit, first.id);
            });
          }
          xPlaceBands(S.classify(FM.scene), parts.loose, mainSet);
        } finally { keepRow(); }
      });
      const filled = new Set(fills.map(f => f.id)), recs0 = pk.recs, lost0 = pk.lost;
      pk.recs = new Map(Array.from(recs0).filter(e => !filled.has(e[0])));
      pk.lost = lost0.filter(x => !filled.has(x.id));
      try { xMount(pk, block, plan); } finally { pk.recs = recs0; pk.lost = lost0; }
      plan.after = () => filled.forEach(id => { const r0 = recs0.get(id); if (r0 && FM.letGoMedia) FM.letGoMedia(r0); });
      recs.forEach(r => {
        FM.media.set(r.id, r.rec);
        if (r.rec.kind === 'video' && r.rec.el && !r.rec._smSeek) { r.rec._smSeek = true; r.rec.el.addEventListener('seeked', () => { if (!FM.playing && FM.requestRender) FM.requestRender(); }); }
        if (FM.wireVideoRepaint) FM.wireVideoRepaint(r.rec);
      });
      plan.mints = true;
    });
    plan.selectNone = true;
    plan.time = at;
    plan.say = line('clipsPlaced', n) + (pk.camera ? ' · ' + line('packCamera') : '');
    plan.sayUndo = true;
    return plan;
  };
  function xRun(kind, id, label, mk, pre) {
    const t = pre && pre.t != null ? pre.t : (FM.time || 0);
    const go = pk => {
      S.holdPack(pk);
      const p = S.edit(label, R => {
        if (pk.released) { setTimeout(() => { xRun(kind, id, label, mk, { t: t }); }, 0); return null; }
        return mk(R, pk, t);
      });
      Promise.resolve(p).then(() => S.unholdPack(pk), () => S.unholdPack(pk));
      return p;
    };
    if (pre && pre.pk && !pre.pk.missing && !pre.pk.released && !pre.pk.used) return go(pre.pk);
    return (async () => {
      S.reading++;
      let pk = null;
      try { pk = await S.readPack(kind, id); } finally { S.reading--; }
      if (!pk) return false;
      if (pk.missing) return S.edit(label, R => mk(R, pk, t));
      return go(pk);
    })();
  }
  S.letGoPack = function (pk) { if (pk && !pk.missing && pk.recs && !(pk.hold > 0)) xRelease(pk); };
  S.mineFades = function (R, n) {
    for (let k = 1; R && k <= n && k < R.main.length; k++) { const sm = R.main[k].seam; if (sm && sm.kind === 'blend') return { a: k, b: k + 1 }; }
    return null;
  };
  Object.assign(S.cmd, {
    addShape(kind, o, t) { t = t == null ? FM.time : t; return S.edit('Add shape', R => S.planAddShape(R, kind, o, t)); },
    addElement(eid) { return xRun('element', eid, 'Add element', S.planAddElement); },
    addTemplate(tid, pre) { return xRun('template', tid, 'Add template', S.planAddTemplate, pre); },
    useMyClips(tid, pre) { return xRun('template', tid, 'Use my clips', S.planUseMyClips, pre); }
  });
  const xDrawnLeft = (gid, gone) => (FM.groupDescendants ? FM.groupDescendants(gid) : []).filter(d => d && d.type !== 'group' && !gone.has(d.id)).length;
  function unitsEmptiedBy(ids) {
    const gone = new Set();
    (ids || []).forEach(id => {
      const l = FM.layerById(FM.scene, id); if (!l) return;
      gone.add(id);
      if (l.type === 'group' && FM.groupDescendants) FM.groupDescendants(id).forEach(d => { if (d) gone.add(d.id); });
    });
    return FM.scene.layers.filter(g => g && g.type === 'group' && g.sm && g.sm.unit === true && !gone.has(g.id) &&
      xDrawnLeft(g.id, new Set()) > 0 && xDrawnLeft(g.id, gone) === 0).map(g => g.id);
  }
  S.unitsEmptiedBy = unitsEmptiedBy;
  S.planDeleteItems = function (R, ids, many) {
    const live = (ids || []).filter(id => FM.layerById(FM.scene, id) && !R.isMain(id));
    if (!live.length) return refusePlan('gone');
    const wrappers = unitsEmptiedBy(live);
    const plan = newPlan('Delete'); plan.arranges = false; plan.adopts = false; plan.selectNone = true;
    live.forEach(id => plan.touched.add(id));
    plan.pre.push(async () => {
      if (many && FM.deleteSelected) { FM.scene.selectedIds = live.slice(); FM.scene.selectedId = live[0]; FM.deleteSelected(); }
      else live.forEach(id => { if (FM.layerById(FM.scene, id) && FM.deleteLayer) FM.deleteLayer(id); });
      const drop = new Set();
      wrappers.forEach(gid => {
        if (!FM.layerById(FM.scene, gid) || xDrawnLeft(gid, new Set()) > 0) return;
        drop.add(gid);
        (FM.groupDescendants ? FM.groupDescendants(gid) : []).forEach(d => { if (d) drop.add(d.id); });
      });
      if (drop.size) FM.scene.layers = FM.scene.layers.filter(l => !drop.has(l.id));
    });
    return plan;
  };
  Object.assign(S.cmd, {
    deleteItems(ids, many) {
      ids = (ids || []).slice();
      const copies = ids.map(id => FM.layerById(FM.scene, id)).map(L => L && playingCopyOf(L)).filter(c => c && ids.indexOf(c.id) < 0).map(c => c.id);
      if (!copies.length && !unitsEmptiedBy(ids).length) {
        if (many) { if (FM.deleteSelected) FM.deleteSelected(); }
        else if (ids[0] && FM.deleteLayer) FM.deleteLayer(ids[0]);
        return Promise.resolve(true);
      }
      return S.edit('Delete', R => S.planDeleteItems(R, ids.concat(copies), many));
    }
  });
  S.fillLength = function (L, nrec) {
    const d0 = +L.duration || 0;
    if (!(nrec && nrec.kind === 'video' && nrec.duration > 0)) return d0;
    const tr = Math.max(0, Math.min(+L.trimStart || 0, nrec.duration - 0.05));
    const avail = FM.maxDurForSource ? FM.maxDurForSource(L, nrec.duration - tr) : (nrec.duration - tr) / (FM.speedAt(L, +L.start || 0) || 1);
    return Math.max(0.1, Math.min(d0, avail));
  };
  S.planFillReplace = function (R, id, nrec) {
    const L = byIdMap().get(id);
    if (!L || !nrec) return refusePlan('gone');
    const inBlock = !R.isMain(id) && !R.units[id] && (L.type === 'video' || L.type === 'image');
    if (inBlock && S.fillLength(L, nrec) < (+L.duration || 0) - 1e-9) return refusePlan('replaceInGroup');
    return S.planReplace(R, id, nrec);
  };
  Object.assign(S.cmd, {
    async fillReplace(id) {
      const pid = FM.startedIn ? FM.startedIn() : null;
      const nrec = await FM.pickReplacement(id);
      if (!nrec) return false;
      if (FM.stillIn && !FM.stillIn(pid)) { if (FM.letGoMedia) FM.letGoMedia(nrec); return false; }
      return S.edit('Replace clip', R => S.planFillReplace(R, id, nrec));
    }
  });
  const SLIDE_MIN = 0.05;
  const isSlideKind = L => !!L && L.type === 'video' && L.audioOnly !== true && !(L.sm && (L.sm.snd === true || L.sm.twin === true));
  S.slideRange = function (L) {
    if (!isSlideKind(L)) return null;
    const m = FM.media && FM.media.get ? FM.media.get(L.id) : null;
    if (!m || !(m.duration > 0) || !isFinite(m.duration)) return null;
    const d = +L.duration || 0, adv = FM.layerSourceAdvance ? FM.layerSourceAdvance(L, d) : d * FM.speedAt(L, +L.start || 0);
    if (!isFinite(adv) || !(adv > 0)) return null;
    return { src: m.duration, adv: adv, max: Math.max(0, m.duration - adv), trim: Math.max(0, +L.trimStart || 0) };
  };
  S.slideState = function (L) {
    if (!isSlideKind(L)) return null;
    const r = S.slideRange(L);
    if (r) return r.max > SLIDE_MIN ? 'ok' : 'whole';
    const m = FM.media && FM.media.get ? FM.media.get(L.id) : null, hyd = !!(FM.storage && FM.storage.hydrating && FM.storage.hydrating());
    return !m && !hyd ? 'missing' : 'unknown';
  };
  const slideClock = l => [+l.start || 0, +l.duration || 0, +l.trimStart || 0, !!l.reversed, JSON.stringify(l.speed == null ? 1 : l.speed)].join('|');
  function sameClockCopies(src) {
    const k = slideClock(src);
    return FM.scene.layers.filter(c => c && c !== src && c.karaokeOf === src.id && c.type === 'video' && slideClock(c) === k);
  }
  S.slideMovers = function (L, eps) {
    const twins = FM.scene.layers.filter(t => S.isTwinOf(t, L, eps));
    const movers = [L].concat(twins), copies = [];
    movers.forEach(x => sameClockCopies(x).forEach(c => { if (movers.indexOf(c) < 0 && copies.indexOf(c) < 0) copies.push(c); }));
    return movers.concat(copies);
  };
  S.planSlide = function (R, id, ts) {
    const map = byIdMap(), L = map.get(id);
    if (!L) return refusePlan('gone');
    const st = S.slideState(L);
    if (!st) return refusePlan('noSlide');
    if (st !== 'ok') return refusePlan(st === 'whole' ? 'slideWhole' : st === 'missing' ? 'slideMissing' : 'slideUnknown');
    if (typeof ts !== 'number' || !isFinite(ts)) return refusePlan('gone');
    const r = S.slideRange(L), to = Math.max(0, Math.min(r.max, ts));
    if (Math.abs(to - r.trim) < 1e-6) return refusePlan(ts < -1e-9 || ts > r.max + 1e-9 ? 'slideEnd' : 'nothingChanged');
    const all = S.slideMovers(L, R.eps);
    const plan = newPlan('Slide'); plan.arranges = false; plan.adopts = false; plan.keepSel = true;
    all.forEach(x => plan.touched.add(x.id));
    plan.writes.push(() => { all.forEach(x => { x.trimStart = to; }); });
    plan.after = () => { if (FM.seekVideosToTime) FM.seekVideosToTime(); if (FM.requestRender) FM.requestRender(); if (FM.reconcileAudio) FM.reconcileAudio(); };
    const from = L.reversed ? to + r.adv : to;
    plan.live = line('slid', from);
    if ((R.followers[id] || []).some(f => R.units[f] && R.units[f].kind === 'captions')) plan.say = line('slid', from) + ' · ' + line('slideCaptions');
    return plan;
  };
  Object.assign(S.cmd, {
    slide(id, ts) { return S.edit('Slide', R => S.planSlide(R, id, ts)); },
    slideFrames(id, n) {
      return S.edit('Slide', R => {
        const L = FM.layerById(FM.scene, id), r = L ? S.slideRange(L) : null;
        if (!L || !r) return S.planSlide(R, id, NaN);
        return S.planSlide(R, id, r.trim + (L.reversed ? -n : n) / fps());
      });
    }
  });
})(window.FM);
