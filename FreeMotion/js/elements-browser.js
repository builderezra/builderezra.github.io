window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  let root, grid, searchInput, empty, back, help, art = null, needle = '';

  const find = all => FM.searchRank(all, needle, e => ({ name: e.name })).map(f => f.item);
  function list() { return find((FM.elements && FM.elements.list) ? (FM.elements.list() || []) : []); }

  async function insert(e) {
    close();
    const ok = await FM.elements.insert(e.id);
    if (FM.toast) FM.toast(ok === false ? 'Element data missing. Re-save it from a project' : 'Inserted “' + (e.name || 'element') + '”');
  }

  function tile(e, i) {
    const b = el('button', 'fxb-tile');
    b.title = e.name || 'Element';
    const t = el('div', 'fxb-thumb'); t.dataset.cat = 'object';
    if (e.thumb) {
      const img = el('img', 'elb-thumb-img'); img.src = e.thumb; img.alt = '';
      t.appendChild(img);
    } else {
      t.dataset.h = String((i || 0) % 6);
      t.appendChild(el('span', 'fxb-thumb-glyph', (e.name || '?').slice(0, 1).toUpperCase()));
    }
    b.appendChild(t);
    b.appendChild(el('span', 'fxb-tile-name', e.name || 'Element'));
    b.addEventListener('click', () => insert(e));
    let lp = 0;
    const del = async () => {
      if (!confirm('Delete element “' + (e.name || '') + '”?')) return;
      await FM.elements.remove(e.id);
      draw();
    };
    b.addEventListener('contextmenu', (ev) => { ev.preventDefault(); del(); });
    b.addEventListener('pointerdown', () => { lp = setTimeout(del, 620); });
    ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(k => b.addEventListener(k, () => { if (lp) { clearTimeout(lp); lp = 0; } }));
    return b;
  }
  function emptyState() {
    const wrap = el('div', 'elb-empty');
    const mark = el('div', 'elb-empty-mark');
    mark.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
      + '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>'
      + '<rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>';
    wrap.appendChild(mark);
    wrap.appendChild(el('div', 'elb-empty-title', 'No elements yet'));
    let n = 0;
    try { n = (FM.selectionIds ? FM.selectionIds() : []).length; } catch (e) {}
    if (n) {
      const b = el('button', 'elb-empty-go', 'Save ' + (n === 1 ? 'the selected layer' : 'the ' + n + ' selected layers') + ' as an element');
      b.type = 'button';
      b.addEventListener('click', () => { close(); if (FM.saveElementPrompt) FM.saveElementPrompt(); });
      wrap.appendChild(b);
    } else if (inLook() && FM.scene && FM.scene.layers.length && !FM.groupContext) {
      const all = FM.scene.layers.length, b = el('button', 'elb-empty-go', all === 1 ? 'Save this layer as an element' : 'Save all ' + all + ' layers as an element');
      b.type = 'button';
      b.addEventListener('click', () => { close(); if (FM.saveElementPrompt) FM.saveElementPrompt(true); });
      wrap.appendChild(b);
    }
    return wrap;
  }
  const LESSON = { file: '19-elements.md', title: 'Save a reusable element and drop it into any project' }, inLook = () => !!(FM._fullLook && FM._fullLook());
  function lesson() {
    draw(); root.classList.add('elb-reads'); back.classList.remove('hidden'); help.classList.add('hidden');
    const mine = art = el('div', 'cs-helpbody elb-lesson'), text = el('article', 'cs-lesson'); mine.appendChild(text); grid.parentNode.appendChild(mine);
    if (FM.tutorials && FM.tutorials.load && FM.tutorials.render) FM.tutorials.load(LESSON.file).then(src => { if (mine === art) FM.tutorials.render(src, text); }, () => {});
    back.focus({ preventScroll: true });
  }

  function draw() {
    if (!grid) return;
    if (art) { art.remove(); art = null; root.classList.remove('elb-reads'); back.classList.add('hidden'); }
    grid.textContent = '';
    const items = list();
    items.forEach((e, i) => grid.appendChild(tile(e, i)));
    const all = (FM.elements && FM.elements.list) ? (FM.elements.list() || []) : [];
    empty.textContent = '';
    empty.classList.toggle('hidden', !!items.length);
    if (!items.length) {
      if (all.length) empty.appendChild(el('div', 'elb-nomatch', 'No element matches “' + needle + '”'));
      else empty.appendChild(emptyState());
    }
    if (searchInput) searchInput.classList.toggle('hidden', !all.length);
    help.classList.toggle('hidden', !!all.length || !inLook());
  }

  function build() {
    root = el('div', 'fxb-root hidden'); root.id = 'el-browser';
    const top = el('div', 'fxb-top');
    back = el('button', 'cs-backbtn elb-back hidden'); back.type = 'button'; back.setAttribute('aria-label', 'Back'); back.addEventListener('click', () => { draw(); help.focus({ preventScroll: true }); });
    const arrow = FM.drawnIcon ? FM.drawnIcon('back') : null; if (arrow) back.appendChild(arrow); else back.textContent = '\u2039';
    top.appendChild(back);
    top.appendChild(el('div', 'fxb-title', 'Elements'));
    help = el('button', 'elb-q hidden', '?'); help.type = 'button'; help.setAttribute('aria-label', LESSON.title); help.addEventListener('click', lesson); top.appendChild(help);
    const close_ = el('button', 'fxb-close', '✕');
    close_.type = 'button'; close_.setAttribute('aria-label', 'Close elements');
    if (FM.drawnX) FM.drawnX(close_, 28);
    close_.addEventListener('click', close);
    top.appendChild(close_);
    root.appendChild(top);
    searchInput = el('input', 'fxb-search-input');
    searchInput.type = 'search'; searchInput.placeholder = 'Search elements';
    searchInput.setAttribute('aria-label', 'Search elements');
    searchInput.addEventListener('input', () => { needle = (searchInput.value || '').trim().toLowerCase(); draw(); });
    root.appendChild(searchInput);

    const scroll = el('div', 'fxb-catview-scroll');
    grid = el('div', 'fxb-grid');
    empty = el('div', 'fxb-empty hidden');
    scroll.appendChild(grid); scroll.appendChild(empty);
    root.appendChild(scroll);
    root.addEventListener('pointerdown', (ev) => { if (ev.target === root) close(); });
    const asPanel = () => !!(root && !root.classList.contains('hidden') && root.classList.contains('fxb-b4r'));
    document.addEventListener('keydown', (ev) => {
      if (!asPanel() || (ev.key !== 'Escape' && ev.code !== 'Escape')) return;
      ev.preventDefault(); ev.stopPropagation(); close();
    }, true);
    document.addEventListener('pointerdown', (ev) => {
      if (!asPanel() || (ev.target && root.contains(ev.target))) return;
      if (ev.target && ev.target.closest && ev.target.closest('#am-resizer, #tl-resizer')) return;
      ev.stopPropagation(); close();
    }, true);
    document.body.appendChild(root);
  }

  function close() {
    if (!root) return;
    root.classList.add('hidden');
    if (FM.fxB4r && FM.fxB4r.off) FM.fxB4r.off(root);
  }

  FM.elementsBrowser = {
    open() {
      if (!root) build();
      needle = ''; if (searchInput) searchInput.value = '';
      draw();
      if (FM.fxB4r && FM.fxB4r.on) FM.fxB4r.on(root);
      root.classList.remove('hidden');
      const fine = !window.matchMedia || window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (fine && searchInput) setTimeout(() => searchInput.focus(), 30);
    },
    close: close,
    _match(all, q) { needle = (q || '').trim().toLowerCase(); return find(all || []); },
  };
})(window.FM);
