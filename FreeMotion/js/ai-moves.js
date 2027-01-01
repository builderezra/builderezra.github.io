window.FM = window.FM || {};
(function (FM) {
  'use strict';

  const F = () => FM.frames, P = () => FM.scene.project, tidy = v => Math.round(v * 100) / 100;
  const endOf = l => (l.start || 0) + (l.duration || 0);
  function quietly(f) {
    const said = [], toast = FM.toast; FM.toast = m => { if (m) said.push(String(m)); };
    try { f(); } finally { FM.toast = toast; }
    return said.join('. ');
  }
  const inGroup = l => { const up = l.parent && FM.layerById(FM.scene, l.parent); return !!up && up.type === 'group'; };
  function lay(box, key, usual, pts, ease) {
    const p = box[key] === undefined ? usual : box[key], from = pts[0][0], to = pts[pts.length - 1][0], live = FM.isAnimated(p);
    const kf = pts.map(([t, f], i) => ({ t, v: f(Number(FM.evalProp(p, t))), e: i ? (Array.isArray(ease) ? ease[i - 1] : ease) : 'linear' }));
    const rest = live ? p.kf.filter(k => k.t < from - 1e-4 || k.t > to + 1e-4) : [];
    box[key] = { ...(live ? p : {}), kf: rest.concat(kf).sort((a, b) => a.t - b.t) };
  }
  const loops = p => FM.isAnimated(p) && p.loopMode && p.loopMode !== 'none';
  const KINDS = { fade: 0.5, dip: 0.8, flash: 0.4, slide: 0.5, zoom: 0.5, whip: 0.35 }, WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  function box(l, t) {
    const m = FM.media.get(l.id), tr = l.transform || {}, at = (k, usual) => tr[k] === undefined ? usual : Number(FM.evalProp(tr[k], t));
    if ((l.type !== 'video' && l.type !== 'image') || !m || !m.width || at('rotation', 0) || at('skewX', 0) || at('skewY', 0)) return null;
    const s = at('scale', 1), w = m.width * s * at('scaleX', 1) / 2, h = m.height * s * at('scaleY', 1) / 2, x = at('x', 0), y = at('y', 0);
    return [x - w, y - h, x + w, y + h];
  }
  function hides(front, back, t) {
    const f = box(front, t), b = box(back, t), p = P(); if (!f || !b) return true;
    return f[0] <= Math.max(0, b[0]) + 1 && f[1] <= Math.max(0, b[1]) + 1 && f[2] >= Math.min(p.width, b[2]) - 1 && f[3] >= Math.min(p.height, b[3]) - 1;
  }
  function blur(l, type, key, pts, more) {
    if (!FM.fxRegistry.supportsLayer(type, l)) return;
    const made = FM.fxRegistry.newInstance(type, l), params = Object.assign(made.params || {}, more), most = (FM.fxRegistry.paramsOf(type).find(r => r.key === key) || {}).max; params[key] = { kf: pts.map(([t, v]) => ({ t, v: Math.min(v, most === undefined ? v : most), e: 'easeInOut' })) };
    if (!Array.isArray(l.effects)) l.effects = []; l.effects.push({ type, enabled: true, params });
  }
  function transition(o, none, x) {
    const [a, b] = o.between.map(x.find).sort((p, q) => (p ? p.start : 0) - (q ? q.start : 0)); if (!a || !b || a === b) return { why: 'between has to name two layers' };
    const locked = x.held('setProp', a) || x.held('setProp', b); if (locked) return { why: locked };
    if ((a.parent || null) !== (b.parent || null)) return { why: 'the two have to be in the same group, or in none' };
    const kind = o.kind, way = WAYS[o.way] || WAYS.left, S = FM.scene, both = kind === 'fade' || kind === 'slide' || kind === 'whip', s = () => F().first(b.start), e = () => F().off(a), T = n => F().time(n), stretch = (l, t) => l.type !== 'group' && FM.extendClipTo(l, t);
    if (s() > e()) return { why: 'there are ' + tidy(T(s() - e())) + ' s between the two in which neither is there: closeGaps first' };
    if (endOf(b) <= endOf(a) + 1e-6) return { why: 'the second one is over before the first: they do not follow one another' };
    const wish = Math.max(2, F().at(o.seconds || KINDS[kind])), want = Math.max(2, Math.min(wish, Math.floor(Math.min(F().long(a.duration), F().long(b.duration)) * 2 / 3)));
    if (kind === 'slide' || kind === 'whip') { const k = way[0] ? 'x' : 'y'; if (loops(a.transform[k]) || loops(b.transform[k])) return { why: 'one of them has a movement that repeats: take its keys away first (removeKeyframes)' }; }
    if (loops(a.transform[kind === 'zoom' ? 'scale' : 'opacity']) || loops(b.transform[kind === 'zoom' ? 'scale' : 'opacity'])) return { why: 'one of them has a movement that repeats: take its keys away first (removeKeyframes)' };
    let long = want; const front = S.layers.indexOf(b) < S.layers.indexOf(a) ? b : a, back = front === a ? b : a, ids = [a.id, b.id];
    if (both) {
      const miss = () => want - (e() - s());
      if (miss() > 0 && s() > 0) stretch(b, T(Math.max(0, s() - Math.ceil(miss() / 2))));
      if (miss() > 0) stretch(a, T(e() + miss()));
      if (miss() > 0 && s() > 0) stretch(b, T(Math.max(0, s() - miss())));
      long = Math.min(want, e() - s());
      if (long < 2) return { why: 'neither clip has footage left beside the cut, so they cannot overlap: shorten one of them there first, or use dip, flash or zoom, which need none' };
      const t0 = T(s()), t1 = T(s() + long), tm = T(s() + Math.round(long / 2));
      if (kind === 'fade') {
        const part = !hides(front, back, tm);
        if (front === b || part) lay(b.transform, 'opacity', 1, [[t0, () => 0], [t1, v => v]], 'linear');
        if (front === a || part) lay(a.transform, 'opacity', 1, [[t0, v => v], [t1, () => 0]], 'linear');
      } else {
        const k = way[0] ? 'x' : 'y', far = way[0] ? way[0] * P().width : way[1] * P().height, ease = 'easeInOut';
        lay(a.transform, k, 0, [[t0, v => v], [t1, v => v + far]], ease); lay(b.transform, k, 0, [[t0, v => v - far], [t1, v => v]], ease);
        if (kind === 'whip') [a, b].forEach(l => blur(l, 'motionblur', 'distance', [[t0, 0], [tm, Math.min(400, Math.round(Math.abs(far) * 0.16))], [t1, 0]], { angle: way[0] ? 0 : 90, edges: 1 }));
      }
      const d = T(long); [[a, 'fadeOut', 'out'], [b, 'fadeIn', 'in']].forEach(([l, k, which]) => { if (l.type !== 'video') return; FM.fadeSettle(l); const heard = FM.fadeHeard(l, which); l[k] = Math.max(heard, Math.min(d, FM.fadeRoom(l, which))); delete l[which === 'in' ? 'fadeInLead' : 'fadeOutTail']; });
      [a, b].forEach(l => { if (FM.refitGroupsFor) FM.refitGroupsFor(l); });
    } else {
      const cut = front === b ? s() : e(), h = Math.max(1, Math.floor(want / 2)), t0 = T(Math.max(0, cut - h)), tc = T(cut), t1 = T(cut + h);
      if (kind === 'zoom') {
        lay(a.transform, 'scale', 1, [[t0, v => v], [tc, v => Math.min(10, v * 1.6)]], 'easeIn'); lay(b.transform, 'scale', 1, [[tc, v => Math.min(10, v * 1.6)], [t1, v => v]], 'easeOut');
        blur(a, 'zoomblur', 'amount', [[t0, 0], [tc, 0.5]]); blur(b, 'zoomblur', 'amount', [[tc, 0.5], [t1, 0]]);
      } else {
        const l = FM.makeLayer('shape', { shape: 'rect', shapeW: P().width, shapeH: P().height, fill: kind === 'dip' ? '#000000' : '#ffffff', x: P().width / 2, y: P().height / 2, duration: t1 - t0 }), up = kind === 'dip' ? h : Math.max(1, Math.round(h * 0.4));
        l.name = kind === 'dip' ? 'Dip to black' : 'Flash'; l.start = T(Math.max(0, cut - up)); l.duration = t1 - l.start;
        l.transform.opacity = { kf: [{ t: l.start, v: 0, e: 'linear' }, { t: tc, v: 1, e: 'easeIn' }, { t: t1, v: 0, e: 'easeOut' }] };
        const top = m => { for (let n = 0; inGroup(m) && n < 64; n++) m = FM.layerById(S, m.parent); return S.layers.indexOf(m); };
        S.layers.splice(Math.min(top(a), top(b)), 0, l); ids.push(l.id);
      }
    }
    return { ids, note: long < wish ? 'the ' + kind + ' is ' + tidy(T(long)) + ' s long, not ' + tidy(T(wish)) + ': there is no more ' + (long < want ? 'footage beside the cut' : 'of the shorter clip') : '' };
  }
  function pull(list, row, hair) {
    let by = 0, to = -Infinity; const steps = [], out = new Map();
    row.slice().sort((p, q) => p.start - q.start).forEach(m => { if (to > -Infinity && m.start - to > hair) { by += m.start - to; steps.push([m.start, by]); } to = Math.max(to, m.end); });
    list.forEach(m => { let far = 0; steps.forEach(s => { if (m.start >= s[0] - hair) far = s[1]; }); if (far) out.set(m, m.start - far); });
    return { starts: out, gaps: steps.length, seconds: by };
  }
  function closeGaps(o, none, x) {
    const S = FM.scene, top = S.layers.filter(l => !inGroup(l) && l.type !== 'camera'), as = l => ({ l, start: l.start || 0, end: endOf(l) }), all = top.map(as);
    const seen = m => m.l.visible !== false && (m.l.type === 'image' || m.l.type === 'group' || (m.l.type === 'video' && !(FM.soundOnly && FM.soundOnly(m.l))));
    const row = o.refs ? all.filter(m => o.refs.map(x.find).includes(m.l)) : all.filter(seen); if (row.length < 2) return { why: 'there are no two clips in a row to close up' };
    const r = pull(all, row, 0.5 / (P().fps || 30)); let why = ''; r.starts.forEach((t, m) => { why = why || x.held('setProp', m.l) || (m.l.type === 'group' && x.held('deleteLayer', m.l)) || ''; }); if (why) return { why: 'after the gap ' + why };
    r.starts.forEach((t, m) => x.slide(m.l, t));
    return { ids: [...r.starts.keys()].map(m => m.l.id), note: r.gaps ? 'closed ' + r.gaps + (r.gaps > 1 ? ' gaps, ' : ' gap, ') + tidy(r.seconds) + ' s in all' : 'there was no gap' };
  }
  function setSpeed(o, l) {
    if (FM.isAnimated(l.speed)) return { why: 'its speed changes along the clip: give it one speed first (setProp speed)' };
    return FM.retimeTo(l, o.speed) ? {} : { why: 'it cannot be played at another speed' };
  }
  function removeKeyframes(o, l) {
    const e = /^effect:/.test(o.path) ? FM.fxAddrParse(o.path, 'effect', ':') : null, fx = e && FM.fxAt(l, e.path), holder = e ? fx && fx.params : o.path === 'volume' ? l : l.transform, key = e ? e.key : o.path.replace(/^transform\./, '');
    const p = holder && holder[key]; if (!FM.isAnimated(p)) return { why: o.path + ' has no keys' };
    const rest = p.kf.filter(k => k.t < (o.from === undefined ? -Infinity : o.from - 1e-4) || k.t > (o.to === undefined ? Infinity : o.to + 1e-4));
    if (rest.length === p.kf.length) return { why: 'it has no keys between those times' };
    if (rest.length) { p.kf = rest; return {}; }
    holder[key] = FM.evalProp(p, FM.time); return { note: o.path + ' stays at ' + tidy(Number(holder[key])) + ', what it is at the playhead' };
  }
  function keyVolume(o, l) {
    if (l.type !== 'video') return { why: 'volume is for clips and sounds' };
    const kf = o.keys.map(k => ({ t: k.t, v: k.v, e: k.e || 'linear', ...(k.bezPreset ? { bez: FM.EASE_PRESETS[k.bezPreset].slice() } : {}) })).sort((p, q) => p.t - q.t).filter((k, i, all) => !i || k.t - all[i - 1].t > 1e-3);
    l.volume = { kf }; return {};
  }
  function groupLayers(o, none, x) {
    const S = FM.scene, list = o.refs.map(x.find), had = new Set(S.layers), was = [S.selectedId, S.selectedIds, FM.groupContext, FM.selectMode], why = list.map(l => l ? x.held('setProp', l) : 'unknown ref').find(Boolean); if (why) return { why };
    const up = list.every(l => l.parent === list[0].parent) && inGroup(list[0]) ? list[0].parent : null;
    let said; try { said = quietly(() => { S.selectedIds = list.map(l => l.id); S.selectedId = list[0].id; FM.groupContext = up; FM.groupSelection(); }); } finally { [S.selectedId, S.selectedIds, FM.groupContext, FM.selectMode] = was; }
    const g = S.layers.find(l => !had.has(l) && l.type === 'group'); if (!g) return { why: 'they could not be put into one group' + (said ? ': ' + said : '') };
    if (o.name) g.name = o.name; x.refs[o.ref] = g.id; return { ids: list.map(l => l.id), note: /stayed outside|without that motion/.test(said) ? said : '' };
  }
  function ungroup(o, l, x) {
    const locked = x.held('deleteLayer', l); if (locked) return { why: locked };
    const inside = FM.groupHolds ? FM.groupHolds(l.id).map(m => m.id) : [], said = quietly(() => FM.ungroup(l.id));
    return FM.layerById(FM.scene, l.id) ? { why: said || 'it could not be ungrouped' } : { ids: inside, note: said };
  }
  function setCaptions(o, l, x) {
    const C = FM.captions, was = C.isTrack(l), lines = o.segments.map(s => ({ start: s.start, end: s.end, text: s.text }));
    l.captions = o.add && was ? l.captions.concat(lines) : lines; l.text = ''; if (!was) C.settle(l); C.normalize(l);
    l.duration = Math.max(l.duration || 0, ...l.captions.map(c => c.end)); x.line(l); x.grow(l); return {};
  }
  function addMedia(o, none, x) {
    const rec = x.recs && x.recs.shift(), S = FM.scene, p = P(); if (!rec) return { why: 'that file could not be opened' };
    const pic = rec.width > 0 && rec.height > 0;
    if (pic && !p.sizePicked && !S.layers.some(l => !(FM.soundOnly && FM.soundOnly(l)))) { const f = FM.fitProjectSize(rec.width, rec.height); p.width = f.w; p.height = f.h; if (FM.resizeCanvas) FM.resizeCanvas(); }
    const whole = rec.kind === 'video' ? Math.max(0.1, rec.duration || 5) : 0, from = whole ? Math.min(o.trimStart || 0, Math.max(0, whole - 0.1)) : 0, most = whole ? whole - from : Infinity;
    const l = FM.makeLayer(rec.kind, { name: o.name || (rec.file ? rec.file.name.replace(/\.[^.]+$/, '') : 'Clip'), x: o.x === undefined ? p.width / 2 : o.x, y: o.y === undefined ? p.height / 2 : o.y, start: o.start || 0, duration: Math.max(0.1, Math.min(most, o.duration || (whole ? most : FM.defaultLayerDuration()))) });
    if (from) l.trimStart = from;
    if (pic) l.transform.scale = (o.fit === 'fill' ? Math.max : Math.min)(p.width / rec.width, p.height / rec.height) || 1;
    if (o.volume !== undefined && rec.kind === 'video') l.volume = o.volume;
    x.line(l); S.layers.splice(Math.min(o.z || 0, S.layers.length), 0, l); FM.media.set(l.id, rec);
    if (rec.kind === 'video' && rec.el) { rec.el.addEventListener('seeked', () => { if (!FM._exporting && !FM.playing) FM.requestRender(); }); if (FM.wireVideoRepaint) FM.wireVideoRepaint(rec); }
    x.grow(l); x.refs[o.ref] = l.id; return {};
  }
  const sourceAt = (l, t) => { const adv = FM.layerSourceAdvance(l, Math.max(0, t - l.start)); return (l.trimStart || 0) + (l.reversed ? FM.layerSourceAdvance(l, l.duration) - adv : adv); };
  const points = (v, t) => v.kf.some(k => Array.isArray(k.v)) && JSON.parse(JSON.stringify(([...v.kf].reverse().find(k => k.t <= t + 1e-9) || v.kf[0]).v));
  const flat = (v, t) => FM.isAnimated(v) ? points(v, t) || FM.evalProp(v, t) : Array.isArray(v) ? v.map(q => flat(q, t)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, flat(q, t)])) : v;
  async function freeze(o, l, x) {
    const at = FM.snapFrame(o.at), hair = 0.5 / (P().fps || 30), rec = FM.media.get(l.id); if (!rec || !rec.el) return { why: 'its file is not on this device', begun: false };
    if (!(at > l.start + hair && at < endOf(l) - hair)) return { why: 'at has to lie inside the layer', begun: false };
    const got = await FM.captureFramesAt(rec, [sourceAt(l, at)], true), pic = got && got[0]; if (!pic) return { why: 'the picture of that moment could not be read', begun: false };
    const c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0); if (pic.close) pic.close();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95)); if (!blob) return { why: 'the picture of that moment could not be made', begun: false };
    const still = await FM.loadImageFile(new File([blob], (l.name || 'Clip').replace(/[\\/:*?"<>|]/g, ' ') + ' still.jpg', { type: 'image/jpeg' }), { still: true }), S = FM.scene;
    const no = why => { FM.letGoMedia(still); return { why, begun: false }; };
    if (!S.layers.includes(l) || !(at > l.start + hair && at < endOf(l) - hair)) return no('it was changed meanwhile'); const locked = x.held('splitLayer', l); if (locked) return no(locked);
    const cut = await x.cut(l, at); if (cut.why) { FM.letGoMedia(still); return cut; }
    const rest = FM.layerById(FM.scene, cut.id), p = FM.makeLayer('image', { name: 'Still', x: 0, y: 0, start: at, duration: o.seconds }), own = JSON.parse(JSON.stringify(l, FM.jsonReplacer));
    ['transform', 'effects', 'blendMode', 'parent', 'parentMode', 'parentWeight', 'parentFx', 'flipH', 'flipV', 'stroke', 'shadow', 'mask', 'masks', 'colorGrade', 'crop', 'cornerRadius', 'fillGradient'].forEach(k => { if (own[k] !== undefined) p[k] = flat(own[k], at); });
    if (Array.isArray(p.masks)) own.masks.forEach((m, i) => { if (m && m.path) p.masks[i].path = JSON.parse(JSON.stringify(FM.evalMaskPath(m, at))); });
    FM.media.set(p.id, still); x.line(p); FM.scene.layers.splice(FM.scene.layers.indexOf(rest), 0, p); x.slide(rest, at + p.duration); x.grow(rest);
    if (FM.refitGroupsFor) FM.refitGroupsFor(rest);
    if (o.newRef) x.refs[o.newRef] = p.id; if (o.restRef) x.refs[o.restRef] = rest.id; return { why: '', begun: true, ids: [p.id, rest.id] };
  }
  async function detectCaptions(o, none, x) {
    const l = x.find(o.of); if (!l) return { why: 'unknown ref', begun: false }; const p = P(), C = FM.captions;
    const cap = FM.makeLayer('text', { name: o.name || 'Captions', x: p.width / 2, y: Math.round(p.height * C.DOWN), fontSize: Math.round(p.height / C.SIZE_DIV), duration: l.duration }); cap.start = l.start; cap.text = ''; cap.captions = []; cap.captionBg = true; C.giveWrap(cap);
    let r; try { r = await C.detect(cap, l, null, 'source'); } catch (e) { return { why: 'its sound could not be read', begun: false }; }
    if (r.gone || !FM.scene.layers.includes(l)) return { why: 'it was changed meanwhile', begun: false }; if (!r.count) return { why: 'nobody speaks in it, as far as can be heard', begun: false };
    FM.scene.layers.unshift(cap); x.grow(cap); x.refs[o.ref] = cap.id;
    return { why: '', begun: true, ids: [cap.id], note: r.count + ' captions, all blank: they stand where somebody speaks, and the words are not known. The person types them, or gives them to you' };
  }

  const NOW = { transition, closeGaps, setSpeed, removeKeyframes, groupLayers, ungroup, setCaptions, addMedia }, BARE = { transition: 1, closeGaps: 1, groupLayers: 1, addMedia: 1 }, LONG = { freeze, detectCaptions };
  FM.aiMoves = { KINDS, WAYS, pull, sourceAt, bare: BARE, long: LONG, of: o => o.op === 'addKeyframe' && o.path === 'volume' ? keyVolume : Object.prototype.hasOwnProperty.call(NOW, o.op) ? NOW[o.op] : null };
})(window.FM);
