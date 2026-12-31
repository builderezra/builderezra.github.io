window.FM = window.FM || {};
(function (FM) {
  'use strict';
  let box = null, name = null, list = null;
  let id = null, project = null, said = '', back = null, timer = 0;

  function el(tag, cls) { const n = document.createElement(tag); if (cls) n.className = cls; return n; }
  const SHAPES = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 10], [16, 9], [2, 1], [19.5, 9], [20, 9], [21, 9]];
  function shapeWords(w, h) {
    const r = Math.max(w, h) / Math.min(w, h);
    let a = Math.round(r * 100) / 100, b = 1, off = 0.01;
    SHAPES.forEach(s => { const d = Math.abs(s[0] / s[1] / r - 1); if (d < off) { off = d; a = s[0]; b = s[1]; } });
    return h > w ? b + ':' + a : a + ':' + b;
  }
  function timeWords(s) {
    if (s < 59.995) return Math.round(s * 100) / 100 + ' s';
    const n = Math.round(s), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, two = v => (v < 10 ? '0' : '') + v;
    return (h ? h + ':' + two(m) : m) + ':' + two(n % 60);
  }
  function byteWords(b) {
    const mb = b / 1048576;
    if (mb >= 1024) return (mb / 1024).toFixed(1) + ' GB';
    if (mb >= 1) return (mb < 100 ? mb.toFixed(1) : Math.round(mb)) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }

  function rowsOf(l, m) {
    const out = [], long = m.anim && m.anim.total > 0 ? m.anim.total : +m.duration || 0;
    if (m.width > 0 && m.height > 0 && !(FM.soundOnly && FM.soundOnly(l))) {
      out.push(['Size', m.width + ' × ' + m.height], ['Aspect ratio', shapeWords(m.width, m.height)]);
      const c = FM.cropOf(l, FM.time);
      if (!c.full) out.push(['Cropped to', Math.round(c.w) + ' × ' + Math.round(c.h)]);
    }
    if (long > 0) out.push(['Length', timeWords(long)]);
    if (m.file && m.file.size > 0) out.push(['File size', byteWords(m.file.size)]);
    out.push(['On the timeline', timeWords(+l.duration || 0) + ' at ' + (FM.scene.project.fps || 30) + ' fps']);
    return out;
  }

  const projectNow = () => (FM.projects && FM.projects.currentId ? FM.projects.currentId() : null);
  function draw() {
    const l = FM.layerById(FM.scene, id);
    if (!l || projectNow() !== project || !FM.fullEditor() || (FM.home && FM.home.isOpen && FM.home.isOpen())) { close(); return; }
    const m = FM.media.get(id);
    if (!m) return;
    const n = (m.file && m.file.name) || l.name || 'Media', r = rowsOf(l, m), now = JSON.stringify([n, r]);
    if (now === said) return;
    said = now;
    name.textContent = n; name.title = n;
    list.textContent = '';
    r.forEach(q => { const a = el('dt'), b = el('dd'); a.textContent = q[0]; b.textContent = q[1]; list.append(a, b); });
  }

  function make() {
    box = el('div', 'media-info'); box.tabIndex = -1;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Media Info');
    const head = el('div', 'mi-head'), x = el('button', 'mi-close');
    name = el('div', 'mi-name'); list = el('dl', 'mi-list');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Close');
    if (FM.drawnX) FM.drawnX(x, 18);
    x.addEventListener('click', () => close(true));
    head.append(name, x); box.append(head, list);
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } });
  }
  function close(restore) {
    if (!box || !box.isConnected) return;
    const had = box.contains(document.activeElement), to = back;
    clearInterval(timer); timer = 0; id = null; said = ''; back = null;
    box.remove();
    if (restore && had && to && to.isConnected) to.focus({ preventScroll: true });
  }

  FM.mediaInfo = {
    show(layer) {
      const stage = document.getElementById('stage'), was = document.activeElement;
      if (!layer || !stage) return;
      if (!box) make();
      if (!box.contains(was)) back = was && was !== document.body ? was : null;
      id = layer.id; project = projectNow(); said = '';
      if (!box.isConnected) stage.appendChild(box);
      draw();
      if (!box.isConnected) return;
      if (!timer) timer = setInterval(draw, 250);
      box.focus({ preventScroll: true });
    },
    close() { close(true); },
    isOpen() { return !!(box && box.isConnected); }
  };
})(window.FM);
