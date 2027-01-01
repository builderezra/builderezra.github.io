window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const LATE = 30, num = v => typeof v === 'number' && isFinite(v);
  const root = l => l.splitOf || l.id;
  const all = scene => ((scene || FM.scene || {}).layers || []).filter(Boolean);
  const is = l => !!l && l.type === 'null';
  const halves = (C, scene) => { const id = root(C), its = all(scene).filter(l => l.type === 'null' && root(l) === id); return its.length ? its : [C]; };
  const known = C => C.leadAs ? FM.layerById(FM.scene, C.leadAs) || C : C;
  function place(C, kid, scene) {
    const ids = new Set(halves(known(C), (scene && scene.of) || scene).map(l => l.id)), S = all((scene && scene.of) || scene), id = kid.lateAs || kid.id, at = S.find(l => l.id === id), me = at ? root(at) : id, seen = new Set(); ids.add(C.id);
    for (let i = 0; i < S.length; i++) { const r = root(S[i]); if (r === me) return seen.size; if (ids.has(S[i].parent)) seen.add(r); }
    return 0;
  }
  const lateOf = C => (num(C.late) ? Math.max(0, Math.min(LATE, C.late)) : 0);
  function late(C, kid, scene) { const n = is(C) ? lateOf(C) : 0; if (!n) return 0; const S = scene || FM.scene; return n * place(C, kid, S) / ((S && S.project && S.project.fps) || 30); }
  const HOLDS = { move: ['x', 'y', 'z'], size: ['scale', 'scaleX', 'scaleY'], turn: ['rotation'] };
  function seen(C) {
    const h = C.held; if (!is(C) || !h) return C;
    const tr = Object.assign({}, C.transform), off = [];
    Object.keys(HOLDS).forEach(k => { if (h[k] == null) return; const v = [].concat(h[k]); HOLDS[k].forEach((p, i) => { if (num(v[i])) { tr[p] = v[i]; off.push(p); } }); });
    return Object.assign({}, C, { transform: tr, behaviors: (C.behaviors || []).filter(b => !b || off.indexOf(b.prop) < 0) });
  }
  function passed(C, at, D) {
    const h = C.held; if (!is(C) || !h || !D) return D;
    const m = D.m, c = Math.cos(D.turn), s = Math.sin(D.turn), x = at[4], y = at[5], size = h.size == null, turn = h.turn == null;
    const A = size ? (turn ? m.slice(0, 4) : [c * m[0] + s * m[1], c * m[1] - s * m[0], c * m[2] + s * m[3], c * m[3] - s * m[2]]) : turn ? [c, s, -s, c] : [1, 0, 0, 1];
    const to = h.move == null ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y];
    return { m: A.concat(to[0] - A[0] * x - A[2] * y, to[1] - A[1] * x - A[3] * y), turn: turn ? D.turn : 0 };
  }
  const said = C => { const o = (C.transform || {}).opacity; return JSON.stringify(o == null ? 1 : o, (k, v) => (k === 't' ? undefined : v)); };
  const alive = C => C.fadesNot == null || said(C) !== C.fadesNot;
  const set = FM.setTransform;
  if (set) FM.setTransform = function (layer, key) { if (key === 'opacity' && is(layer) && layer.fadesNot !== undefined) halves(layer).forEach(h => { delete h.fadesNot; }); return set.apply(this, arguments); };
  function up(layer, t, scene, on) {
    const S = scene || (FM._sceneDrawn && FM._sceneDrawn()) || FM.scene, been = new Set([layer.id]); let kid = layer, pid = layer.parent, tt = t;
    while (pid && !been.has(pid)) {
      been.add(pid); const hit = FM._frameLayer && FM._frameLayer(S, pid); let pl = hit && !hit.splitOf ? hit : FM.clipAt(S, pid, tt); if (!pl || pl.type === 'group') return;
      if (is(pl)) { const d = late(pl, kid, S); if (d) { tt -= d; pl = FM.clipAt(S, pid, tt) || pl; } if (alive(pl)) on(pl, tt); }
      kid = pl; pid = pl.parent;
    }
  }
  function fade(layer, t, scene) {
    if (!layer || !layer.parent || layer.__trA === null) return 1;
    let a = 1;
    up(layer, t, scene, (C, tt) => { const v = FM.evalProp((C.transform || {}).opacity, tt), o = FM.behaviorValue ? FM.behaviorValue(C, 'opacity', v, tt) : v; if (num(o)) a *= Math.max(0, Math.min(1, o)); });
    return a;
  }
  const own = FM.layerOpacity;
  if (own) FM.layerOpacity = (layer, t) => { const a = own(layer, t); return a > 0 && layer.parent ? a * fade(layer, t) : a; };
  function dims(layer, t, scene) { let y = false; if (layer && layer.parent) up(layer, t, scene, C => { const o = (C.transform || {}).opacity; if (FM.isAnimated(o) || (num(o) && o < 0.999) || (C.behaviors || []).some(b => b && b.enabled !== false && b.prop === 'opacity')) y = true; }); return y; }
  const level = (l, scene) => { const S = scene || FM.scene, been = new Set(); let p = l.parent; while (p && !been.has(p)) { been.add(p); const pl = FM.layerById(S, p); if (!pl) return null; if (pl.type === 'group') return pl.id; p = pl.parent; } return null; };
  const follows = (C, l) => !!l.parent && halves(C).some(h => h.id === l.parent);
  const once = list => { const been = new Set(); return list.filter(l => { const r = root(l); if (been.has(r)) return false; been.add(r); return true; }); };
  const others = C => { const at = level(C); return once(all().filter(l => root(l) !== root(C) && l.type !== 'audio' && !l.audioOnly && (follows(C, l) || level(l) === at))); };
  const followers = C => once(all().filter(l => follows(C, l)));
  const count = C => { const n = followers(C).length; return !n ? 'None' : n === 1 ? '1 layer' : n + ' layers'; };
  const why = (C, l) => (FM.maySteer && !FM.maySteer(l) || l.locked ? 'Locked' : !follows(C, l) && all().some(h => root(h) === root(l) && FM.isAncestor(FM.scene, h.id, C.id)) ? 'Leads this one' : '');
  function says(C, l) { if (follows(C, l) || !l.parent) return ''; const p = FM.layerById(FM.scene, l.parent); return p && p.type !== 'group' ? p.name || '' : ''; }
  function put(C, l, want) {
    let note = ''; all().filter(h => root(h) === root(l)).forEach(h => { if (follows(C, h) !== want) note = FM.relinkParent(h, want ? C.id : level(C)) || note; });
    return note;
  }
  const passes = (C, k) => !(C.held && C.held[k] != null);
  const where = l => FM._layerCTM({ id: '__lead', lateAs: l.id, parent: l.parent, parentFx: l.parentFx, _calm: true, transform: { x: 0, y: 0, rotation: 0, scale: 1 } }, FM.time, FM.scene);
  const same = (a, b) => !a || !b || ['a', 'b', 'c', 'd', 'e', 'f'].every(k => Math.abs(a[k] - b[k]) < 1e-7);
  function pass(C, k, on) {
    if (passes(C, k) === on) return '';
    const t = FM.time, now = FM.clipAt(FM.scene, C.id, t) || C, tr = now.transform || {}, val = p => { const v = FM.evalProp(tr[p], t), o = tr[p] == null ? (p.indexOf('scale') ? 0 : 1) : v; return FM.behaviorValue ? FM.behaviorValue(now, p, o, t) : o; };
    const kids = all().filter(l => follows(C, l)), was = kids.map(where), old = JSON.parse(JSON.stringify(now)); let note = '';
    halves(C).forEach(h => {
      const held = Object.assign({}, h.held); if (on) delete held[k]; else held[k] = k === 'turn' ? val('rotation') : HOLDS[k].map(val);
      if (Object.keys(held).length) h.held = held; else delete h.held;
    });
    const moved = kids.filter((l, i) => !same(was[i], where(l))); if (!moved.length) return '';
    old.id = C.id + ':was'; old.leadAs = C.id; delete old.splitOf; const S = FM.scene.layers; S.push(old);
    try { moved.forEach(l => { const p = l.parent; let plan = null; l.parent = old.id; try { plan = FM._planParentBake(l, p, t); } finally { l.parent = p; } if (plan) plan.apply(); else if (l.transform) note = '“' + (l.name || 'Layer') + '” could not keep its place'; }); } finally { const i = S.indexOf(old); if (i >= 0) S.splice(i, 1); }
    return note;
  }
  const setLate = (C, n) => { const v = Math.max(0, Math.min(LATE, Math.round(+n || 0))); halves(C).forEach(h => { if (v) h.late = v; else delete h.late; }); };
  function clean(l) {
    if (!is(l)) return;
    if (l.late !== undefined && !(num(l.late) && l.late > 0)) delete l.late;
    if (l.held !== undefined) {
      const h = l.held, out = {}; if (h && typeof h === 'object') Object.keys(HOLDS).forEach(k => { const v = [].concat(h[k]); if (v.length === HOLDS[k].length && v.every(num)) out[k] = k === 'turn' ? v[0] : v; });
      if (Object.keys(out).length) l.held = out; else delete l.held;
    }
    if (l.fadesNot !== undefined && typeof l.fadesNot !== 'string') delete l.fadesNot;
    if (l.fades === undefined) { l.fades = 1; const o = (l.transform || {}).opacity; if ((o != null && o !== 1) || (Array.isArray(l.behaviors) && l.behaviors.some(b => b && b.enabled !== false && b.prop === 'opacity'))) l.fadesNot = said(l); }
  }
  function page(C, body, h) {
    const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const drawn = () => { FM.requestRender(); if (FM.canvasEdit) FM.canvasEdit.update(); }, live = () => FM.layerById(FM.scene, C.id) || C;
    const wrap = mk('div', 'lead-page'), ticks = mk('div', 'lead-ticks'), row = mk('div', 'prop-row lead-pass'), keys = mk('div', 'lead-keys');
    const end = note => { if (FM.timeline) FM.timeline.rebuild(); drawn(); h.commit(); if (note && FM.toast) FM.toast(note, 5000); };
    const list = FM.layerTicks(ticks, { name: 'Followers', empty: 'No other layer here', layers: () => others(live()), on: l => follows(live(), l), why: l => why(live(), l), says: l => says(live(), l), tap: (l, want) => end(put(live(), l, want)) });
    row.appendChild(mk('label', null, 'Passes on')); keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'Passes on');
    const all3 = [['move', 'Movement'], ['size', 'Size'], ['turn', 'Turning']].map(p => {
      const b = mk('button', 'lead-key', p[1]); b.type = 'button'; keys.appendChild(b); b._sync = () => b.setAttribute('aria-pressed', String(passes(live(), p[0])));
      b.addEventListener('click', () => { end(pass(live(), p[0], !passes(live(), p[0]))); b._sync(); }); b._sync(); return b;
    });
    row.appendChild(keys);
    const later = h.rangeRow('One after the other (frames)', () => lateOf(live()), v => { setLate(live(), v); drawn(); }, 0, LATE, 1);
    wrap.append(ticks, row, later); body.appendChild(wrap);
    wrap._sync = () => { list.sync(); all3.forEach(b => b._sync()); };
  }
  function dim(body, from) {
    const rest = Array.from(body.children).slice(from), box = document.createElement('div'), say = document.createElement('p'); if (!rest.length) return;
    say.className = 'lead-none'; say.textContent = 'Blending: no picture'; box.className = 'lead-dim'; box.setAttribute('aria-disabled', 'true'); box.inert = true; box.setAttribute('inert', ''); rest.forEach(n => box.appendChild(n)); body.append(say, box);
  }

  FM.lead = { late: late, place: place, seen: seen, passed: passed, fade: fade, dims: dims, others: others, followers: followers, count: count, why: why, says: says, put: put, passes: passes, pass: pass, setLate: setLate, clean: clean, page: page, dim: dim };
})(window.FM);
