'use strict';

const CACHE = 'freemotion-v1';
const STALE_KEY = 'served-stale-shell';
const NAV_BUDGET_MS = (typeof self.FM_NAV_TIMEOUT_MS === 'number' && self.FM_NAV_TIMEOUT_MS > 0) ? self.FM_NAV_TIMEOUT_MS : 8000;
async function openStore() {
  try { return await caches.open(CACHE); } catch (_) { return null; }
}
async function stored(c, key) {
  try { return await c.match(key); } catch (_) { return undefined; }
}
function inTime(work, times) {
  let timer = null;
  const late = new Promise((r) => { timer = setTimeout(() => r(null), NAV_BUDGET_MS * (times || 1)); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
async function firstOf(a, b) {
  return (await Promise.race([a, b])) || (await a) || (await b) || null;
}
const FONTS = [
  'fonts/stack-sans-notch-latin.woff2?v=35be2d166b',
  'fonts/stack-sans-notch-latin-ext.woff2?v=d35f206eb7',
  'fonts/stack-sans-text-latin.woff2?v=837f252f8e',
  'fonts/stack-sans-text-latin-ext.woff2?v=03fa2832ae',
];

async function precacheFonts() {
  const c = await caches.open(CACHE);
  const want = new Set(FONTS.map((f) => new URL(f, self.location.href).href));
  await Promise.all(Array.from(want).map(async (u) => {
    try {
      if (await c.match(u)) return;
      const res = await fetch(u);
      if (res && res.ok) await fontKeep(c, u, new URL(u).searchParams.get('v'), res);
    } catch (_) { }
  }));
  let keys = [];
  try { keys = await c.keys(); } catch (_) { return; }
  if (!Array.from(want).every((u) => keys.some((r) => r.url === u))) return;
  const dir = new URL('fonts/', self.location.href).href;
  await Promise.all(keys.map((r) => (r.url.indexOf(dir) === 0 && !want.has(r.url) ? Promise.resolve(c.delete(r)).catch(() => {}) : null)));
}
async function fontKeep(c, at, v, res, alg) {
  if (!/^[0-9a-f]{10}$/.test(v || '')) return false;
  const buf = await res.arrayBuffer();
  if ((await picKeyHolds(v, buf, alg)) === false) return false;
  await c.put(at, new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers }));
  return true;
}
async function keep(c, key, u, res) {
  const v = u.searchParams.get('v') || '';
  if (/\/fonts\/|\/sounds\/[^/]+\.m4a$/.test(u.pathname)) return fontKeep(c, key, v, res);
  if (/\/theme-[a-z-]+\.css$/.test(u.pathname) && PIC_HEX.test(v)) return fontKeep(c, key, v, res, 'SHA-1');
  await c.put(key, res);
  return true;
}
function noRoom(err) {
  return !!err && (err.name === 'QuotaExceededError' || /writing data to the file system/i.test(err.message || ''));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(Promise.race([precacheFonts().catch(() => {}), new Promise((r) => setTimeout(r, NAV_BUDGET_MS))]));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = (await inTime(caches.keys())) || [];
      await inTime(Promise.all(keys.map(k => (k.startsWith('freemotion-') && k !== CACHE ? caches.delete(k) : null))));
    } catch (_) {}
    await self.clients.claim();
  })());
});
async function pruneSuperseded(html, c, pageUrl, was) {
  const live = pageFiles(html, pageUrl).live;
  if (!live.size) return;
  const old = was == null ? null : pageFiles(was, pageUrl).live;
  const label = labelOf(html), oldLabel = old ? labelOf(was) : null;
  const manV = (html.match(/<meta name="fm-pics" content="[^"?]*\?v=(\d{13})">/) || [])[1] || label;
  let reqs;
  try { reqs = await c.keys(); } catch (_) { return; }
  const pics = label ? await picPlan(c, reqs, manV, label, pageUrl) : null;
  const sounds = old ? null : await soundPlan(c, live, pageUrl);
  await Promise.all(reqs.map((r) => {
    let u;
    try { u = new URL(r.url); } catch (_) { return null; }
    if (!old && u.pathname.endsWith('/' + WAITS_KEY)) return c.delete(r);
    if (!isVersionedAsset(u)) return null;
    const v = u.searchParams.get('v');
    if (label && /\/tutorials\//.test(u.pathname)) return v === label || (old && (!oldLabel || v === oldLabel)) ? null : c.delete(r);
    if (label && /\/fx-pics\//.test(u.pathname)) return picSuperseded(u, r.url, label, manV, pics) ? c.delete(r) : null;
    if (sounds && u.pathname.indexOf(sounds.dir) === 0 && /\.m4a$/.test(u.pathname)) return sounds.set.get(u.pathname) === u.searchParams.get('v') ? null : c.delete(r);
    const want = live.get(u.pathname);
    if (want == null) return null;
    if (old && (!old.size || old.get(u.pathname) === v)) return null;
    return v === want ? null : c.delete(r);
  }));
}
async function soundPlan(c, live, pageUrl) {
  try {
    const at = new URL('js/sound-list.js', pageUrl), dir = new URL('sounds/', pageUrl).pathname, set = new Map();
    const res = await c.match(at.href + '?v=' + live.get(at.pathname));
    const m = res && /FM\.soundList = (\[[\s\S]*?\n\]);/.exec(await res.clone().text());
    if (m) JSON.parse(m[1]).forEach((s) => s.takes.concat(s.lengths || []).forEach((t) => set.set(dir + t.f + '.m4a', t.v)));
    return set.size ? { dir, set } : null;
  } catch (_) { return null; }
}
const PIC_HEX = /^[0-9a-f]{10}$/, PIC_BUILD = /^\d+\.\d+$/;
async function picReadManifest(c, href, dir, build, needKeys) {
  try {
    const res = await c.match(href);
    const man = res ? await res.clone().json() : null;
    const files = (man && Array.isArray(man.files) ? man.files : []).map(String).filter((f) => /^tiles-[a-z0-9-]+\.js$/.test(f));
    if (!files.length) return null;
    const v = (man.v && typeof man.v === 'object') ? man.v : null;
    if (!v && (needKeys || !build)) return null;
    const set = new Map();
    ['kit.js'].concat(files).forEach((f) => {
      const k = v && Object.prototype.hasOwnProperty.call(v, f) ? String(v[f]) : '';
      const at = PIC_HEX.test(k) ? k : build;
      if (at) set.set(dir + f, at);
    });
    return set;
  } catch (_) { return null; }
}
async function picPlan(c, reqs, manV, label, pageUrl) {
  const plan = { keys: null, whole: false, keep: null, keepSet: null, drop: new Set() };
  let dir;
  try { dir = new URL('fx-pics/', pageUrl).pathname; } catch (_) { return plan; }
  const gone = await picSweep(c, reqs, dir, pageUrl, label);
  const held = new Set(), mans = [];
  reqs.forEach((q) => {
    try {
      const u = new URL(q.url), v = u.searchParams.get('v') || '';
      if (u.pathname.indexOf(dir) !== 0 || gone.has(q.url)) return;
      held.add(u.pathname + '?v=' + v);
      if (u.pathname === dir + 'manifest.json') mans.push({ url: q.url, v: v });
    } catch (_) {}
  });
  const cur = mans.find((m) => m.v === manV);
  if (cur) plan.keys = await picReadManifest(c, cur.url, dir, label, true);
  if (plan.keys) { plan.whole = true; plan.keys.forEach((v, p) => { if (!held.has(p + '?v=' + v)) plan.whole = false; }); }
  if (plan.whole) return plan;
  const others = mans.filter((m) => m.v !== manV).reverse();
  for (const m of others) {
    const set = await picReadManifest(c, m.url, dir, null, true);
    const kit = set ? set.get(dir + 'kit.js') : null;
    if (kit && held.has(dir + 'kit.js?v=' + kit)) { plan.keep = m.url; plan.keepSet = set; break; }
  }
  if (!plan.keys) {
    for (const m of others) {
      if (m.url === plan.keep) continue;
      const dropped = await picReadManifest(c, m.url, dir, null, true);
      if (dropped) dropped.forEach((k, p) => plan.drop.add(p + '?v=' + k));
    }
  }
  return plan;
}
const PIC_SWEPT = 'fm-pics-checked';
async function picSweep(c, reqs, dir, pageUrl, label) {
  const gone = new Set(), todo = [];
  reqs.forEach((q) => {
    try {
      const u = new URL(q.url), v = u.searchParams.get('v') || '';
      if (u.pathname.indexOf(dir) === 0 && /^(?:[0-9a-f]{10}|\d{13})$/.test(v)) todo.push({ url: q.url, v: v });
    } catch (_) {}
  });
  if (!todo.length) return gone;
  let mark;
  try {
    mark = new URL(PIC_SWEPT, pageUrl).href;
    const done = await c.match(mark);
    if (done && (await done.clone().text()) === label) return gone;
  } catch (_) { return gone; }
  if ((await picHash(new ArrayBuffer(0))) === null) return gone;
  let whole = true;
  for (const t of todo) {
    const ok = await picStoredHolds(c, t.url, t.v);
    if (ok === false) {
      try { await c.delete(t.url); gone.add(t.url); } catch (_) { whole = false; }
    } else if (ok !== true) whole = false;
  }
  if (whole) { try { await c.put(mark, new Response(label)); } catch (_) {} }
  return gone;
}
function picSuperseded(u, href, label, manV, plan) {
  const v = u.searchParams.get('v') || '';
  const kept = !!plan.keepSet && plan.keepSet.get(u.pathname) === v;
  if (/\/manifest\.json$/.test(u.pathname)) return v !== manV && href !== plan.keep;
  if (plan.keys) return v !== (plan.keys.get(u.pathname) || label) && !kept;
  return ((PIC_BUILD.test(v) && v !== label) || plan.drop.has(u.pathname + '?v=' + v)) && !kept;
}
async function picAnswer(e, c, req, url) {
  const k = url.searchParams.get('v') || '', man = /\/manifest\.json$/.test(url.pathname);
  const hit = await stored(c, req);
  if (hit && (!man || await picKitHeld(c, url, hit, PIC_BUILD.test(k) ? k : null))) return hit;
  let res = null, buf = null;
  try {
    res = await fetch(req);
    if (res && res.ok) buf = await res.arrayBuffer();
  } catch (err) {
    const old = await picStandIn(c, url, hit);
    if (old) return old;
    throw err;
  }
  if (!buf) return (await picStandIn(c, url, hit)) || res;
  const copy = () => new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers });
  const own = await picKeyHolds(k, buf);
  if (own !== false) {
    keepCacheWorkAlive(e, [c.put(req, copy())]);
    return copy();
  }
  return (await picStandIn(c, url, hit)) || (man ? copy() : Response.error());
}
async function picKeyHolds(k, buf, alg) {
  const hex = /^[0-9a-f]{10}$/.test(k), dec = /^\d{13}$/.test(k);
  if (!hex && !dec) return null;
  const h = await picHash(buf, alg);
  if (h === null) return null;
  return k === (hex ? h : String(parseInt(h, 16)).padStart(13, '0'));
}
async function picStoredHolds(c, href, k) {
  try {
    const res = await c.match(href);
    return res ? await picKeyHolds(k, await res.clone().arrayBuffer()) : null;
  } catch (_) { return null; }
}
async function picHash(buf, alg) {
  let d;
  try {
    if (typeof crypto === 'undefined' || !crypto || !crypto.subtle || typeof crypto.subtle.digest !== 'function') return null;
    d = new Uint8Array(await crypto.subtle.digest(alg || 'SHA-256', buf));
  } catch (_) { return null; }
  let h = '';
  for (let i = 0; i < 5; i++) h += (d[i] < 16 ? '0' : '') + d[i].toString(16);
  return h;
}
async function picKitHeld(c, url, res, build) {
  let man;
  try { man = await res.clone().json(); } catch (_) { return false; }
  const k = man && man.v && typeof man.v === 'object' && man.v['kit.js'] != null ? String(man.v['kit.js']) : '';
  const at = PIC_HEX.test(k) ? k : build;
  if (!at) return true;
  try { return !!(await c.match(new URL('kit.js?v=' + at, url).href)); } catch (_) { return false; }
}
async function picStandIn(c, url, hit) {
  try {
    const dir = url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1), v = url.searchParams.get('v') || '';
    const mans = [], copies = [];
    (await c.keys()).forEach((q) => {
      try {
        const u = new URL(q.url), qv = u.searchParams.get('v') || '';
        if (u.origin !== url.origin) return;
        if (u.pathname === dir + 'manifest.json') mans.push({ url: q.url, v: qv });
        if (u.pathname === url.pathname && qv !== v) copies.push({ url: q.url, v: qv });
      } catch (_) {}
    });
    if (/\/manifest\.json$/.test(url.pathname)) {
      for (let i = mans.length - 1; i >= 0; i--) {
        if (mans[i].v === v) continue;
        const res = await c.match(mans[i].url);
        if (res && await picKitHeld(c, url, res, null) && (await picReadManifest(c, mans[i].url, dir, null, true))) return res;
      }
      return hit || null;
    }
    const sets = [];
    for (const m of mans) {
      const set = await picReadManifest(c, m.url, dir, PIC_BUILD.test(m.v) ? m.v : null, false);
      if (set) sets.push(set);
    }
    const kits = new Set(sets.filter((s) => s.get(url.pathname) === v).map((s) => s.get(dir + 'kit.js')));
    if (kits.size !== 1 || kits.has(undefined)) return null;
    const kit = kits.values().next().value;
    for (let i = copies.length - 1; i >= 0; i--) {
      const cv = copies[i].v;
      if (sets.some((s) => s.get(url.pathname) === cv && s.get(dir + 'kit.js') === kit)) return (await c.match(copies[i].url)) || null;
    }
    return null;
  } catch (_) { return null; }
}

function isVersionedAsset(url) {
  return url.origin === self.location.origin && url.searchParams.has('v');
}

function keepCacheWorkAlive(e, tasks) {
  const settled = Promise.allSettled(tasks);
  if (e && typeof e.waitUntil === 'function') e.waitUntil(settled);
}
async function refreshFallbackLate(attempts, c, pageUrl) {
  const res = c && await attempts;
  if (!res || !res.ok) return;
  const files = pageFiles(await res.clone().text(), pageUrl);
  await inLine(async () => {
    if (!files.app || (await notHere(files, c)).length) return;
    await c.put('index-fallback', res);
  });
}
let turning = null;
let line = Promise.resolve();
const asking = new Set();
function inLine(job) {
  const done = line.then(job);
  line = done.catch(() => {});
  return done;
}
async function look(t, c, launch) {
  const first = await inLine(() => takeTurn(t, c, launch));
  if (first) { await first(); await look(t, c, launch); }
}

async function takeTurn(t, c, launch) {
  if (turning !== t) return null;
  t.need = null;
  t.got = new Set();
  let was = null;
  try { const kept = await c.match('index-fallback'); if (kept) was = await kept.text(); } catch (_) { was = ''; }
  if (turning !== t) return null;
  if (was && was === t.html) {
    turning = null;
    await pruneSuperseded(t.html, c, t.url, null);
    return null;
  }
  const old = was === null ? null : pageFiles(was, t.url);
  let tight = [];
  if (old && (!was || old.app)) {
    if (!t.files.app) return null;
    const miss = (await notHere(t.files, c, old)).filter((h) => !t.got.has(h));
    const own = miss.filter((h) => !t.files.looks.has(h) && !t.full.has(h));
    const idle = own.length || t.asked ? [] : miss.filter((h) => !t.full.has(h) && !asking.has(h));
    if (idle.length) { t.asked = true; return () => Promise.all(idle.map((h) => bring(h, c, t))); }
    tight = miss.filter((h) => t.full.has(h));
    if (own.length || tight.length < miss.length) {
      t.need = new Set(own.length ? own : miss);
      if (!launch) return null;
      if (!(await waitedLong(c))) {
        if (turning === t) await pruneSuperseded(t.html, c, t.url, was);
        return null;
      }
      tight = [];
    } else {
      if (tight.length && !t.hand) {
        if (!(await takesAny(c))) return null;
        return async () => { t.hand = new Map(); await Promise.all(tight.map(async (h) => { t.hand.set(h, await whole(h)); })); };
      }
      if (tight.some((h) => !t.hand.get(h))) return null;
    }
  }
  if (turning !== t) return null;
  let put = false;
  try { await c.put('index-fallback', t.res.clone()); put = true; }
  catch (err) { if (was !== null && !(noRoom(err) && (await takesAny(c)))) return null; }
  try { await pruneSuperseded(t.html, c, t.url, null); } catch (_) {}
  if (!put && old && old.app && !(await notHere(old, c)).length) {
    if (turning === t) turning = null;
    return null;
  }
  if (!put) {
    try { await c.delete('index-fallback'); await c.put('index-fallback', t.res); put = true; } catch (_) {}
  }
  await Promise.allSettled(tight.map((h) => keep(c, h, new URL(h), t.hand.get(h))));
  if (turning === t) turning = null;
  const more = !put ? [] : Array.from(t.full).filter((h) => t.files.need.has(h) && tight.indexOf(h) < 0);
  return more.length ? () => Promise.all(more.map((h) => bring(h, c, t))) : null;
}
async function takesAny(c) {
  try { await c.put('any-room', new Response('1')); } catch (_) { return false; }
  try { await c.delete('any-room'); } catch (_) {}
  return true;
}
const WAITS_KEY = 'turn-waits', WAITS_MOST = 10, WAITS_DAYS = 3;
async function waitedLong(c) {
  try {
    const had = await c.match(WAITS_KEY), m = /^(\d+) (\d+)$/.exec(had ? await had.text() : '');
    const now = Date.now(), n = m ? +m[1] + 1 : 1, since = m ? +m[2] : now;
    if (n >= WAITS_MOST && Math.abs(now - since) >= WAITS_DAYS * 864e5) return true;
    await c.put(WAITS_KEY, new Response(n + ' ' + since));
  } catch (_) {}
  return false;
}
function arrived(href, c, full) {
  const t = turning;
  if (!t) return null;
  if (full) t.full.add(href);
  else if (!t.need) t.got.add(href);
  if (!t.need || !t.need.has(href)) return null;
  if (!full) t.need.delete(href);
  return Array.from(t.need).every((h) => t.full.has(h)) ? look(t, c, false) : null;
}
function pageFiles(html, pageUrl) {
  const live = new Map(), need = new Set(), looks = new Set();
  const read = (re, look) => {
    let m;
    while ((m = re.exec(html))) {
      try {
        const u = new URL(m[1], pageUrl);
        live.set(u.pathname, u.searchParams.get('v'));
        if (look) looks.add(u.href);
        else if (isVersionedAsset(u) && /\.(?:js|css)$/.test(u.pathname)) need.add(u.href);
      } catch (_) {}
    }
  };
  read(/(?:src|href)="([^"]+\?v=[^"]*)"/g, false);
  read(/'(theme-[a-z-]+\.css\?v=[0-9a-f]{10})'/g, true);
  return { live: live, need: need, looks: looks, app: need.size > 0 };
}
function labelOf(html) {
  return (html.match(/>\s*v(\d+\.\d+)\s*<\/span>/) || [])[1] || null;
}
async function notHere(files, c, had) {
  if (!files.need.size && !files.looks.size) return [];
  const held = new Set((await c.keys()).map((r) => r.url)), path = (h) => h.split('?')[0];
  const paths = new Set(Array.from(held, path));
  const lacks = new Set(Array.from(had ? had.need : []).filter((h) => !held.has(h) && !asking.has(h)).map(path));
  for (const f of [files, had]) if (f && !f.worn) f.worn = Array.from(f.looks).filter((h) => paths.has(path(h)));
  return Array.from(files.need).filter((h) => !lacks.has(path(h))).concat(lacks.size ? [] : files.worn).filter((h) => !held.has(h));
}
async function bring(href, c, t) {
  try {
    const res = await fetch(href);
    if (res && res.ok) await keep(c, href, new URL(href), res);
  } catch (err) { if (noRoom(err)) t.full.add(href); }
}
async function whole(href) {
  try {
    const res = await fetch(href);
    return res && res.ok ? new Response(await res.arrayBuffer(), { status: res.status, statusText: res.statusText, headers: res.headers }) : null;
  } catch (_) { return null; }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const attempts = (async () => {
        try {
          return await fetch(req, { cache: 'no-cache' });
        } catch (_) {
          try { return await fetch(req, { cache: 'no-cache' }); } catch (_2) { return null; }
        }
      })();
      const store = openStore(), failed = {};
      let ready = null;
      store.then((c) => { ready = c; });
      let fresh = await inTime(attempts.then((r) => r || failed)), cached = null;
      const home = new URL('./', self.location.href || url.href).pathname, fails = (r) => !!r && r.status >= 400 && (url.pathname === home || url.pathname === home + 'index.html');
      const late = !fresh;
      if (late || fresh === failed || fails(fresh)) {
        turning = null;
        let copy = null;
        const held = inTime(store.then(async (c) => (copy = c && (await stored(c, 'index-fallback') || await stored(c, req)) || null)), 4);
        let got = fails(fresh) ? fresh : await firstOf(held, attempts);
        if (fails(got)) got = (await held) || got;
        if (got && got === copy) cached = got;
        fresh = cached ? null : got;
      }
      if (fresh && fresh.ok) {
        const t = turning = { res: fresh.clone(), url: req.url, html: '', files: null, need: null, got: new Set(), full: new Set(), asked: false, hand: null };
        const open = inTime(store, 4);
        keepCacheWorkAlive(e, [
          Promise.all([t.res.clone().text(), open]).then(([html, c]) => { t.html = html; t.files = pageFiles(html, t.url); return c && look(t, c, true); }),
          ready ? ready.delete(STALE_KEY) : open.then((c) => c && c.delete(STALE_KEY)),
        ]);
        return fresh;
      }
      if (fresh) return fresh;
      if (!cached) return Response.error();
      if (late) keepCacheWorkAlive(e, [store.then((c) => refreshFallbackLate(attempts, c, req.url))]);
      const note = cached.clone();
      try {
        await inTime((async () => {
          const m = (await note.text()).match(/>\s*(v\d+\.\d+)\s*<\/span>/);
          await (await store).put(STALE_KEY, new Response(m ? m[1] : '?'));
        })());
      } catch (_) { }
      return cached;
    })());
    return;
  }

  if (!isVersionedAsset(url)) return;
  e.respondWith((async () => {
    const store = openStore();
    if (/\/fx-pics\//.test(url.pathname)) {
      const c = await inTime(store);
      return c ? picAnswer(e, c, req, url) : fetch(req);
    }
    const found = store.then((c) => (c ? stored(c, req) : undefined));
    const hit = await inTime(found);
    if (hit) return hit;
    const net = fromNet(e, store, req, url);
    if (hit === undefined) return net;
    return (await firstOf(net.then((r) => (r.ok ? r : null), () => null), found)) || net;
  })());
});
async function fromNet(e, store, req, url) {
  const at = url.href;
  asking.add(at);
  let fresh = null;
  try { fresh = await fetch(req); } finally { if (!fresh || !fresh.ok) asking.delete(at); }
  if (!fresh || !fresh.ok) return fresh;
  const copy = fresh.clone();
  keepCacheWorkAlive(e, [inTime(store).then(async (c) => {
    let full = false;
    try { if (!c || !(await keep(c, req, url, copy))) return null; } catch (err) { if (!noRoom(err)) return null; full = true; } finally { asking.delete(at); }
    return arrived(at, c, full);
  })]);
  return fresh;
}
