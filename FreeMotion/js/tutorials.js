window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const LEAD = [['Before you start', 'pre'], ['Tip', 'tip'], ['Note', 'note'], ['If it doesn\'t work', 'warn'], ['On a computer', 'desk']];
  function clean(src) {
    const cut = String(src).search(/^#{2,3}\s+Verification/m);
    if (cut >= 0) src = String(src).slice(0, cut);
    return String(src).replace(/<!--[\s\S]*?-->/g, '').split('\n')
      .map(l => l.replace(/<!--.*$/, '').replace(/\s+$/, '')).join('\n');
  }

  function el(tag, cls, parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function inline(parent, text) {
    text.split(/\*\*([^*]+)\*\*/).forEach((s, i) => {
      if (!s) return;
      if (i % 2) el('strong', '', parent, s);
      else parent.appendChild(document.createTextNode(s));
    });
  }

  function lead(line) {
    const l = line.replace(/’/g, '\'');
    for (let i = 0; i < LEAD.length; i++) {
      const key = LEAD[i][0];
      if (l.indexOf(key + ':') === 0) return { label: line.slice(0, key.length), cls: LEAD[i][1], rest: line.slice(key.length + 1).replace(/^\s+/, '') };
    }
    return null;
  }
  function render(src, root) {
    const out = { title: '', intro: '', steps: 0, callouts: 0 };
    let ol = null;
    root.textContent = '';
    clean(src).split('\n').forEach(line => {
      if (!line.trim()) { ol = null; return; }
      let m;
      if ((m = /^#\s+(.*)$/.exec(line))) { out.title = m[1]; inline(el('h2', 'tut-title', root), m[1]); return; }
      if ((m = /^\d+\.\s+(.*)$/.exec(line))) {
        if (!ol) ol = el('ol', 'tut-steps', root);
        out.steps++;
        inline(el('li', '', ol), m[1]);
        return;
      }
      ol = null;
      const ld = lead(line);
      if (ld) {
        const box = el('div', 'tut-callout tut-' + ld.cls, root);
        el('span', 'tut-lab', box, ld.label);
        inline(el('span', 'tut-body', box), ld.rest);
        out.callouts++;
        return;
      }
      const p = el('p', out.intro ? '' : 'tut-intro', root);
      if (!out.intro) out.intro = line;
      inline(p, line);
    });
    return out;
  }
  const LOOK_STEP = /^[ \t]*<!--[ \t]*look (phone|computer):[ \t]*((?:(?!-->)[\s\S])*?)[ \t]*-->[ \t]*(?:\r?\n|$)/gm;
  const LOOK_INSTEAD = /^[^\n]*?<!--[ \t]*look computer instead:[ \t]*((?:(?!-->)[\s\S])*?)[ \t]*-->[^\n]*/gm;
  const LOOK_ANY = /^[^\n]*?<!--[ \t]*look instead:[ \t]*((?:(?!-->)[\s\S])*?)[ \t]*-->[^\n]*/gm;
  const LOOK_PC = '(min-width: 701px)', CAN_POINT = '(any-hover: hover)', CAN_HOLD = '(any-pointer: coarse)';
  function input() {
    const mm = q => !!(window.matchMedia && matchMedia(q).matches);
    return { point: mm(CAN_POINT), hold: mm(CAN_HOLD) };
  }
  function lookSteps(src, dev) {
    src = String(src);
    let show = true;
    if (!dev) {
      const look = (FM.newLook && FM.newLook.on) ? FM.newLook.on() : '';
      if (look !== 'cutline' && look !== 'light') return src;
      dev = (window.matchMedia && matchMedia(LOOK_PC).matches) ? 'computer' : 'phone';
      const can = ((FM.tutorials && FM.tutorials.input) || input)() || {};
      show = dev === 'computer' ? !!can.point : !!can.hold;
    }
    src = src.replace(LOOK_STEP, (m, d, step) => (show && d === dev ? step.replace(/\s+/g, ' ') + '\n' : ''));
    if (dev === 'computer') src = src.replace(LOOK_INSTEAD, (m, step) => step.replace(/\s+/g, ' '));
    return src.replace(LOOK_ANY, (m, line) => line.replace(/\s+/g, ' '));
  }
  let readerOff = null, paned = null;
  function follow(again) {
    const mqs = window.matchMedia ? [LOOK_PC, CAN_POINT, CAN_HOLD].map(q => matchMedia(q)) : [];
    const on = () => again();
    mqs.forEach(mq => { if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on); });
    return () => mqs.forEach(mq => { if (mq.removeEventListener) mq.removeEventListener('change', on); else if (mq.removeListener) mq.removeListener(on); });
  }
  function unread() { if (readerOff) { readerOff(); readerOff = null; } }
  function unpane(pane) { if (paned && (paned.pane === pane || !paned.pane.isConnected)) { paned.off(); paned = null; } }
  const blocks = body => Array.from(body.querySelectorAll(':scope > :not(ol), :scope > ol > li'));
  const kindOf = b => b.tagName + '.' + b.className;
  function topOf(body, sc) {
    const t0 = sc.getBoundingClientRect().top, all = blocks(body), a = all.find(x => x.getBoundingClientRect().bottom > t0 + 1);
    if (!a) return null;
    const kind = kindOf(a);
    return { kind: kind, at: all.filter(x => kindOf(x) === kind).indexOf(a), off: a.getBoundingClientRect().top - t0 };
  }
  function keep(top, body, sc) {
    if (!top) return;
    const same = blocks(body).filter(x => kindOf(x) === top.kind), b = same[Math.min(top.at, same.length - 1)];
    if (b) sc.scrollTop += (b.getBoundingClientRect().top - sc.getBoundingClientRect().top) - top.off;
  }
  function drawn(src, body, sc, still) {
    let words = lookSteps(src), top = null;
    render(words, body);
    const size = () => sc.clientWidth + 'x' + sc.clientHeight;
    let seen = size();
    const mark = () => { const z = size(), fresh = z !== seen; seen = z; if (fresh && top) return; top = topOf(body, sc); };
    sc.addEventListener('scroll', mark, { passive: true });
    const unfollow = follow(() => {
      if (!still()) { off(); return; }
      const now = lookSteps(src);
      if (now === words) return;
      const at = top || topOf(body, sc);
      words = now;
      render(now, body);
      keep(at, body, sc);
    });
    const off = () => { unfollow(); sc.removeEventListener('scroll', mark); };
    return off;
  }
  function ver() {
    const v = document.querySelector('.brand .ver');
    return v ? v.textContent.trim().replace(/^v/, '') : '0';
  }

  let listP = null;
  function list() {
    if (!listP) {
      listP = fetch('tutorials/index.json?v=' + encodeURIComponent(ver()))
        .then(r => { if (!r.ok) throw new Error('tutorials/index.json ' + r.status); return r.json(); })
        .then(a => (Array.isArray(a) ? a : []).filter(e => e && e.file && e.title && !e.hidden))
        .catch(err => { listP = null; throw err; });
    }
    return listP;
  }

  const texts = {};
  function load(file) {
    if (texts[file] != null) return Promise.resolve(texts[file]);
    return fetch('tutorials/' + file + '?v=' + encodeURIComponent(ver()))
      .then(r => { if (!r.ok) throw new Error(file + ' ' + r.status); return r.text(); })
      .then(t => (texts[file] = t));
  }

  const GROUPS = ['Start', 'Look', 'Move', 'Make', 'Share and manage'];
  const MODES = [['full', 'Full editor'], ['simple', 'Simple editor']];

  function card(it, idx, items, first) {
    const c = el('div', 'hm-card tut-card');
    c.setAttribute('role', 'button');
    c.tabIndex = 0;
    c.dataset.tut = it.file;
    const g = GROUPS.indexOf(it.group);
    const th = el('div', 'hm-thumb tut-thumb tut-g' + (g < 0 ? 0 : g), c);
    el('span', 'tut-num', th, String(idx + 1));
    if (first) el('span', 'tut-ribbon', th, 'Start here');
    const body = el('div', 'hm-body', c);
    el('div', 'hm-name', body, it.title);
    el('div', 'hm-meta', body, it.group || '');
    const go = () => open(items, idx);
    c.addEventListener('click', go);
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    return c;
  }
  let fills = 0;
  function fill(grid, query, ctx) {
    unpane();
    const n = ++fills;
    const still = () => n === fills && (!ctx || !ctx.still || ctx.still());
    const empty = (ctx && ctx.emptyState) || ((m, t, l) => el('div', 'hm-empty', null, t + (l ? ': ' + l : '')));
    const look = hu3On();
    list().then(all => {
      if (!still()) return;
      const landed = () => { if (ctx && ctx.landed) ctx.landed(); };
      if (look) { hu3(grid, query, all, empty); landed(); return; }
      const q = String(query || '').trim().toLowerCase();
      const both = MODES.filter(m => all.some(e => (e.mode || 'full') === m[0])).length > 1;
      let shown = 0;
      MODES.forEach(([mode, name]) => {
        const items = all.filter(e => (e.mode || 'full') === mode);
        const hits = items.filter(e => !q || (e.title + ' ' + (e.group || '') + ' ' + name + ' ' + (e.words || '')).toLowerCase().indexOf(q) >= 0);
        if (!hits.length) return;
        if (both) el('div', 'hm-section tut-section', grid, name);
        hits.forEach(e => { grid.appendChild(card(e, items.indexOf(e), items, !q && shown === 0 && items.indexOf(e) === 0)); });
        shown += hits.length;
      });
      if (!shown) grid.appendChild(empty('tutorial', 'No tutorial matches “' + query + '”', 'Try a word like export, text or music.'));
      landed();
    }).catch(() => {
      if (!still()) return;
      grid.appendChild(empty('tutorial', 'Couldn’t load the tutorials', 'Check your connection, then open this tab again.'));
    });
  }
  const HU3_MQ = '(max-width: 700px)', HU3_PC = '(min-width: 1100px)';
  function hu3Pc() { return !!(window.matchMedia && matchMedia(HU3_PC).matches); }
  function hu3On() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()) && !!(window.matchMedia && (matchMedia(HU3_MQ).matches || hu3Pc())); }
  const hu = { mode: 'full', chapter: null, lesson: null };
  const HU3_IC = {
    Start: [['path', { d: 'M6 21V4' }], ['path', { d: 'M6 4.5h10.5l-2 3.5 2 3.5H6' }]],
    Look: [['circle', { cx: '12', cy: '12', r: '4' }], ['path', { d: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4' }]],
    Move: [['circle', { cx: '18', cy: '6', r: '2.5' }], ['path', { d: 'M15.6 7.2C10 9 13 15 7.5 16.6' }], ['circle', { cx: '5.5', cy: '17.5', r: '1.2', class: 'tut-dot' }], ['path', { d: 'M3 11.5h3M2.5 14.5h2.5' }]],
    Make: [['path', { d: 'M14.5 4.5l5 5L9 20H4v-5z' }], ['path', { d: 'M12.5 6.5l5 5' }]],
    'Share and manage': [['path', { d: 'M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z' }], ['path', { d: 'M12 11v5.5M9.5 13.5 12 11l2.5 2.5' }]],
    all: [['path', { d: 'M8.5 6.5h11M8.5 12h11M8.5 17.5h11' }], ['circle', { cx: '4.75', cy: '6.5', r: '1.1', class: 'tut-dot' }], ['circle', { cx: '4.75', cy: '12', r: '1.1', class: 'tut-dot' }], ['circle', { cx: '4.75', cy: '17.5', r: '1.1', class: 'tut-dot' }]],
    next: [['path', { d: 'M9.5 6l6 6-6 6' }]],
    back: [['path', { d: 'M14.5 6l-6 6 6 6' }]],
    down: [['path', { d: 'M7 10l5 5 5-5' }]],
  };
  function huIcon(k, cls) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    [['class', cls], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.6'], ['stroke-linecap', 'round'],
      ['stroke-linejoin', 'round'], ['aria-hidden', 'true'], ['focusable', 'false']].forEach(a => s.setAttribute(a[0], a[1]));
    (HU3_IC[k] || []).forEach(p => { const n = document.createElementNS(NS, p[0]); Object.keys(p[1]).forEach(a => n.setAttribute(a, p[1][a])); s.appendChild(n); });
    return s;
  }
  const lessons = n => n + (n === 1 ? ' lesson' : ' lessons');
  function hu3(grid, query, all, empty) {
    const pc = hu3Pc(), box = el('div', 'tut-hu3' + (pc ? ' tut-pc' : ''), grid);
    const col = pc ? el('div', 'tut-col', box) : box, pane = pc ? el('div', 'tut-pane', box) : null;
    if (pane) { pane.setAttribute('role', 'region'); pane.setAttribute('aria-label', 'Lesson'); }
    if (!draw3(col, query, all, pane)) { box.remove(); grid.appendChild(empty('tutorial', 'No tutorial matches “' + query + '”')); }
  }
  function btn3(cls, parent) { const b = el('button', cls, parent); b.type = 'button'; return b; }
  function byChapter(items) {
    const rank = e => { const g = GROUPS.indexOf(e.group); return g < 0 ? GROUPS.length : g; };
    return items.map((e, n) => [e, n]).sort((a, b) => (rank(a[0]) - rank(b[0])) || (a[1] - b[1])).map(p => p[0]);
  }
  function pane3(pane, items, i, pick) {
    const it = items[i];
    unpane(pane);
    pane.textContent = '';
    if (!it) { delete pane.dataset.tut; return; }
    pane.dataset.tut = it.file;
    const sc = el('div', 'tut-pscroll', pane), wh = el('div', 'tut-wh', sc), ch = items.filter(e => e.group === it.group);
    if (it.group) { el('span', 'tut-wh-c', wh, it.group); el('span', 'tut-wh-s', wh, '·').setAttribute('aria-hidden', 'true'); }
    el('span', 'tut-wh-i', wh, (ch.indexOf(it) + 1) + ' of ' + ch.length);
    if (i === 0) el('span', 'tut-here', wh, 'Start here');
    const body = el('div', 'tut-pbody', sc);
    el('p', 'tut-intro', body, 'Loading…');
    const pn = el('div', 'tut-ppn', pane), pv = btn3('tut-pbtn tut-pprev', pn), nx = btn3('tut-pbtn tut-pnext', pn);
    pv.appendChild(huIcon('back', 'tut-pbtn-ic')); el('span', '', pv, 'Previous');
    el('span', '', nx, 'Next'); nx.appendChild(huIcon('next', 'tut-pbtn-ic'));
    const w = byChapter(items), k = w.indexOf(it);
    pv.disabled = k <= 0;
    nx.disabled = k < 0 || k === w.length - 1;
    pv.addEventListener('click', () => pick(items, items.indexOf(w[k - 1])));
    nx.addEventListener('click', () => pick(items, items.indexOf(w[k + 1])));
    const mine = () => pane.isConnected && pane.dataset.tut === it.file;
    load(it.file).then(src => {
      if (!mine()) return;
      const me = paned = { pane: pane, off: null };
      me.off = drawn(src, body, sc, () => { if (mine()) return true; if (paned === me) paned = null; return false; });
    }).catch(() => { if (mine()) { body.textContent = ''; el('p', 'tut-intro', body, 'Couldn’t load this tutorial. Check your connection.'); } });
  }
  function row3(parent, e, items, line, go) {
    const i = items.indexOf(e), r = btn3('tut-row' + (go !== open && e.file === hu.lesson ? ' tut-on' : ''), parent);
    r.dataset.tut = e.file;
    el('span', 'tut-rn', r, String(i + 1));
    const tx = el('span', 'tut-tx', r);
    el('span', 'tut-tt', tx, e.title);
    if (line || i === 0) {
      const g = el('span', 'tut-g', tx);
      if (line) el('span', 'tut-gw', g, line);
      if (i === 0) el('span', 'tut-here', g, 'Start here');
    }
    r.appendChild(huIcon('next', 'tut-cv'));
    r.addEventListener('click', () => (go || open)(items, i));
  }
  function draw3(box, query, all, pane) {
    box.textContent = '';
    const q = String(query || '').trim().toLowerCase(), of = m => all.filter(e => (e.mode || 'full') === m);
    const have = MODES.filter(m => of(m[0]).length), redraw = () => draw3(box, query, all, pane);
    if (have.length && !have.some(m => m[0] === hu.mode)) hu.mode = have[0][0];
    const items = of(hu.mode);
    const go = pane ? (its, i) => {
      if (!its[i]) return;
      hu.mode = its[i].mode || 'full'; hu.lesson = its[i].file;
      if (hu.chapter && hu.chapter !== '*' && its[i].group && its[i].group !== hu.chapter) hu.chapter = its[i].group;
      redraw();
    } : open;
    if (pane && !items.some(e => e.file === hu.lesson)) hu.lesson = items[0] ? items[0].file : null;
    const done = ok => {
      if (pane) { const i = items.findIndex(e => e.file === hu.lesson); if (i < 0 || pane.dataset.tut !== items[i].file) pane3(pane, items, i, go); }
      return ok;
    };
    if (q) {
      let shown = 0;
      have.forEach(([mode, name]) => {
        const its = of(mode), hits = its.filter(e => (e.title + ' ' + (e.group || '') + ' ' + name + ' ' + (e.words || '')).toLowerCase().indexOf(q) >= 0);
        if (!hits.length) return;
        if (have.length > 1) el('div', 'tut-sub', box, name);
        const rows = el('div', 'tut-rows', box);
        hits.forEach(e => row3(rows, e, its, e.group || '', go));
        shown += hits.length;
      });
      return done(shown > 0);
    }
    if (have.length > 1) {
      const seg = el('div', 'tut-seg', box);
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'Editor');
      have.forEach(([mode, name]) => {
        const b = btn3('tut-seg-b', seg);
        b.dataset.mode = mode;
        b.setAttribute('aria-pressed', mode === hu.mode ? 'true' : 'false');
        el('span', 'tut-seg-w', b, name);
        el('span', 'tut-seg-n', b, String(of(mode).length));
        b.addEventListener('click', () => { hu.mode = mode; hu.chapter = null; redraw(); });
      });
    }
    if (!items.length) return done(true);
    if (hu.chapter && hu.chapter !== '*' && !items.some(e => e.group === hu.chapter)) hu.chapter = null;
    if (pane && hu.chapter && hu.chapter !== '*' && !items.some(e => e.file === hu.lesson && e.group === hu.chapter)) hu.lesson = items.find(e => e.group === hu.chapter).file;
    if (hu.chapter) {
      const head = el('div', 'tut-chead', box), back = btn3('tut-cback', head);
      back.setAttribute('aria-label', 'Back to the chapters');
      back.appendChild(huIcon('back', 'tut-cback-ic'));
      back.addEventListener('click', () => { hu.chapter = null; redraw(); });
      const allOf = hu.chapter === '*', list = allOf ? byChapter(items) : items.filter(e => e.group === hu.chapter);
      el('h2', 'tut-cname', head, allOf ? 'All lessons' : hu.chapter);
      el('span', 'tut-ccount', head, String(list.length));
      const rows = el('div', 'tut-rows', box);
      list.forEach(e => row3(rows, e, items, allOf ? (e.group || '') : '', go));
      return done(true);
    }
    const f = items[0], first = btn3('tut-first' + (pane && f.file === hu.lesson ? ' tut-on' : ''), box);
    first.dataset.tut = f.file;
    el('span', 'tut-nt', first, '1');
    const tx = el('span', 'tut-tx', first);
    el('span', 'tut-tt', tx, f.title);
    const g = el('span', 'tut-g', tx);
    if (f.group) el('span', 'tut-gw', g, f.group);
    el('span', 'tut-here', g, 'Start here');
    first.appendChild(huIcon('next', 'tut-cv'));
    first.addEventListener('click', () => go(items, 0));
    const tiles = el('div', 'tut-tiles', box);
    const tile = (ic, name, n, chapter) => {
      const t = btn3('tut-tile', tiles);
      t.dataset.chapter = chapter;
      t.appendChild(huIcon(ic, 'tut-tile-ic'));
      el('span', 'tut-tile-name', t, name);
      el('span', 'tut-tile-n', t, lessons(n));
      t.addEventListener('click', () => {
        if (pane) { const c = chapter === '*' ? items[0] : items.find(e => e.group === chapter); if (c) hu.lesson = c.file; }
        hu.chapter = chapter; redraw();
        const b = box.querySelector('.tut-cback');
        if (b) try { b.focus({ preventScroll: true }); } catch (_) {}
      });
    };
    GROUPS.forEach(name => { const n = items.filter(e => e.group === name).length; if (n) tile(name, name, n, name); });
    tile('all', 'All lessons', items.length, '*');
    return done(true);
  }
  try {
    const refit = () => {
      if (reader && reader.classList.contains('tut-hb3') && !hb3On()) close();
      if (!(FM.newLook && FM.newLook.on && FM.newLook.on()) || !(FM.home && FM.home.isOpen && FM.home.isOpen() && FM.home.showTab)) return;
      if (document.querySelector('#home-screen .hm-grid > :is(.tut-hu3, .tut-card, .tut-section)')) FM.home.showTab('tutorials');
    };
    [HU3_MQ, HU3_PC].forEach(q => {
      const mq = window.matchMedia && matchMedia(q);
      if (mq) { if (mq.addEventListener) mq.addEventListener('change', refit); else if (mq.addListener) mq.addListener(refit); }
    });
  } catch (_) {}
  let reader = null, scrim = null;
  function close() {
    unpane();
    if (!reader) return;
    unread();
    reader.remove();
    reader = null;
    if (scrim) { scrim.remove(); scrim = null; }
    document.removeEventListener('keydown', onKey, true);
  }
  function hb3On() { return !!(FM.newLook && FM.newLook.on && FM.newLook.on()) && !!(window.matchMedia && matchMedia(HU3_MQ).matches); }
  function dismiss() {
    const r = reader, s = scrim;
    if (!r || !r.classList.contains('tut-hb3')) { close(); return; }
    unread();
    reader = null; scrim = null;
    document.removeEventListener('keydown', onKey, true);
    r.inert = true;
    r.classList.remove('tut-reader');
    r.classList.add('tut-leave');
    if (s) s.classList.add('tut-leave');
    let gone = false;
    const end = () => { if (gone) return; gone = true; r.remove(); if (s) s.remove(); };
    r.addEventListener('animationend', e => { if (e.target === r) end(); });
    setTimeout(end, 400);
  }
  function onKey(e) { if (e.key === 'Escape' && reader) { e.stopPropagation(); dismiss(); } }

  function chevron(parent) {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M15 5l-7 7 7 7');
    s.appendChild(p);
    parent.appendChild(s);
  }

  function open(items, i) {
    const it = items && items[i];
    if (!it) return;
    const host = document.getElementById('home-screen') || document.body;
    const again = !!reader, sheet = hb3On();
    close();
    if (sheet) {
      scrim = el('div', 'tut-scrim' + (again ? '' : ' tut-arrive'), host);
      scrim.setAttribute('aria-hidden', 'true');
      scrim.addEventListener('click', dismiss);
    }
    reader = el('div', 'tut-reader' + (sheet ? ' tut-hb3' : '') + (again ? '' : ' tut-arrive'), host);
    reader.setAttribute('role', 'dialog');
    if (sheet) reader.setAttribute('aria-modal', 'true');
    reader.setAttribute('aria-label', it.title);
    reader.dataset.tut = it.file;
    if (sheet) el('span', 'tut-grab', reader).setAttribute('aria-hidden', 'true');
    if (sheet && FM.sheetPull) FM.sheetPull(reader, { close: () => back.click() });
    const bar = el('div', 'tut-bar', reader);
    const back = el('button', 'tut-back', bar);
    back.type = 'button';
    back.setAttribute('aria-label', 'Back to the tutorials');
    if (sheet) back.appendChild(huIcon('down', 'tut-down-ic')); else chevron(back);
    const mode = MODES.find(m => m[0] === (it.mode || 'full'));
    el('div', 'tut-where', bar, (mode ? mode[1] : '') + ' · ' + (i + 1) + ' of ' + items.length);
    const scroll = el('div', 'tut-scroll', reader);
    const body = el('article', 'tut-article', scroll);
    el('p', 'tut-intro', body, 'Loading…');
    const pn = el('div', 'tut-pn', reader);
    let pv, nx;
    if (sheet) {
      pv = el('button', 'tut-btn tut-prev', pn);
      nx = el('button', 'tut-btn tut-next', pn);
      const pl = el('span', 'tut-bl', pv), nl = el('span', 'tut-bl', nx);
      pl.appendChild(huIcon('back', 'tut-bl-ic')); el('span', '', pl, 'Previous');
      el('span', '', nl, 'Next'); nl.appendChild(huIcon('next', 'tut-bl-ic'));
      if (items[i + 1]) el('small', 'tut-nx-t', nx, items[i + 1].title);
    } else {
      pv = el('button', 'tut-btn tut-prev', pn, '‹ Previous');
      nx = el('button', 'tut-btn tut-next', pn, 'Next ›');
    }
    pv.type = nx.type = 'button';
    pv.disabled = i === 0;
    nx.disabled = i === items.length - 1;
    pv.addEventListener('click', () => open(items, i - 1));
    nx.addEventListener('click', () => open(items, i + 1));
    back.addEventListener('click', dismiss);
    document.addEventListener('keydown', onKey, true);
    const mine = reader;
    load(it.file).then(src => { if (reader === mine) readerOff = drawn(src, body, scroll, () => reader === mine); })
      .catch(() => { if (reader === mine) { body.textContent = ''; el('p', 'tut-intro', body, 'Couldn’t load this tutorial. Check your connection.'); } });
    try { back.focus({ preventScroll: true }); } catch (_) {}
  }
  function startFirst() {
    return list().then(all => {
      const items = all.filter(e => (e.mode || 'full') === 'full');
      if (!items.length) return false;
      hu.mode = 'full'; hu.chapter = null; hu.lesson = items[0].file;
      if (FM.home && FM.home.showTab) FM.home.showTab('tutorials');
      if (!(hu3On() && hu3Pc())) open(items, 0);
      return true;
    });
  }

  FM.tutorials = { render: render, clean: clean, list: list, load: load, fill: fill, open: open, close: close, isOpen: () => !!reader, startFirst: startFirst,
    _hu3: hu };
  FM.tutorials._lookSteps = lookSteps;
  FM.tutorials.input = input;
})(window.FM);
