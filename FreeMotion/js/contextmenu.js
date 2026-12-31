window.FM = window.FM || {};
(function (FM) {
  'use strict';
  let menu;
  let openedBy = null;
  let closedOpener = null;
  let lastClick = { t: 0, el: null };
  let returnFocus = null;
  let insidePointerUntil = 0;
  let opener = null;
  function scrubRow(it) {
    const cells = [null].concat(it.swatches);
    const wrap = document.createElement('div'); wrap.className = 'ctx-scrub-wrap';
    if (it.swatchLabel) { const lb = document.createElement('div'); lb.className = 'ctx-swatch-label'; lb.textContent = it.swatchLabel; wrap.appendChild(lb); }
    const row = document.createElement('div'); row.className = 'ctx-scrub'; row.tabIndex = 0;
    row.setAttribute('role', 'slider'); row.setAttribute('aria-label', it.swatchLabel || 'Colours');
    row.setAttribute('aria-valuemin', '0'); row.setAttribute('aria-valuemax', String(cells.length - 1));
    const groove = document.createElement('i'); groove.className = 'ctx-scrub-groove'; row.appendChild(groove);
    const dots = document.createElement('div'); dots.className = 'ctx-scrub-dots'; dots.setAttribute('aria-hidden', 'true');
    cells.forEach(hex => {
      const cell = document.createElement('span'); cell.className = 'ctx-scrub-cell';
      const dot = document.createElement('i'); dot.className = 'ctx-scrub-dot' + (hex ? '' : ' none');
      if (hex) dot.style.background = hex;
      cell.appendChild(dot); dots.appendChild(cell);
    });
    row.appendChild(dots);
    const loupe = document.createElement('span'); loupe.className = 'ctx-scrub-loupe'; loupe.setAttribute('aria-hidden', 'true');
    const big = document.createElement('span'); big.className = 'ctx-scrub-big'; loupe.appendChild(big);
    row.appendChild(loupe);
    wrap.appendChild(row);
    const lower = it.swatches.map(s => String(s).toLowerCase());
    const cur = it.current ? lower.indexOf(String(it.current).toLowerCase()) : -1;
    let at = it.current ? (cur >= 0 ? cur + 1 : -1) : 0;
    function place(i, buzz) {
      const was = at; at = i;
      row.setAttribute('aria-valuenow', String(i)); row.setAttribute('aria-valuetext', cells[i] || 'No colour');
      loupe.style.left = 'calc(10px + (100% - 20px) * ' + ((i + 0.5) / cells.length).toFixed(5) + ')';
      big.className = 'ctx-scrub-big' + (cells[i] ? '' : ' none');
      big.style.background = cells[i] || '';
      loupe.classList.add('on');
      if (buzz && was !== i && navigator.vibrate) { try { navigator.vibrate(4); } catch (e) {} }
    }
    function pick(i) { it.onPick(cells[i]); }
    const cellAt = ev => { const r = dots.getBoundingClientRect(); return Math.max(0, Math.min(cells.length - 1, Math.floor((ev.clientX - r.left) / (r.width / cells.length)))); };
    let down = false;
    row.addEventListener('pointerdown', ev => { down = true; ev.preventDefault(); try { row.setPointerCapture(ev.pointerId); } catch (e) {} place(cellAt(ev), true); });
    row.addEventListener('pointermove', ev => { if (down) { const i = cellAt(ev); if (i !== at) place(i, true); } });
    row.addEventListener('pointerup', ev => { if (!down) return; down = false; const i = cellAt(ev); place(i, false); pick(i); });
    row.addEventListener('pointercancel', () => { down = false; });
    row.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopPropagation(); place(Math.max(0, Math.min(cells.length - 1, Math.max(at, 0) + (ev.key === 'ArrowRight' ? 1 : -1))), true); }
      else if ((ev.key === 'Enter' || ev.key === ' ') && at >= 0) { ev.preventDefault(); ev.stopPropagation(); pick(at); }
    });
    if (at >= 0) place(at, false);
    return wrap;
  }
  function emMark(node, name) {
    const d = FM.drawnIcon ? FM.drawnIcon(name) : null;
    if (!d) return node;
    node.textContent = '';
    node.appendChild(d);
    node.setAttribute('data-em', name);
    return node;
  }
  function emTick(b) {
    const d = FM.drawnIcon ? FM.drawnIcon('check', 'ctx-tick') : null;
    if (!d) { b.insertBefore(document.createTextNode('✓ '), b.firstChild); return; }
    d.setAttribute('data-em', 'check');
    d.removeAttribute('aria-hidden'); d.setAttribute('role', 'img'); d.setAttribute('aria-label', 'Chosen');
    if (b.hasAttribute('aria-label')) b.setAttribute('aria-label', 'Chosen, ' + b.getAttribute('aria-label'));
    const at = b.querySelector(':scope > .ctx-icon-label') || b;
    at.insertBefore(d, at.firstChild);
  }
  function focusTrigger(node) {
    if (!(node instanceof Element)) return null;
    const target = node.closest('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    return target && target.isConnected ? target : null;
  }
  function menuItems() {
    return Array.from(menu.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])'));
  }
  function focusItem(item) {
    if (!item) return;
    menuItems().forEach(n => { n.tabIndex = n === item ? 0 : -1; });
    item.focus({ preventScroll: true });
  }
  function sameTriggerAsLastOpen() {
    if (!closedOpener || !lastClick.el) return false;
    if (performance.now() - lastClick.t > 400) return false;
    const a = closedOpener, b = lastClick.el;
    return a === b || (a.contains && a.contains(b)) || (b.contains && b.contains(a));
  }
  document.addEventListener('pointerdown', (e) => {
    if (!menu || menu.contains(e.target)) return;
    closedOpener = menu.classList.contains('hidden') ? null : openedBy;
    FM.contextMenu.hide();
  });
  document.addEventListener('click', (e) => { lastClick = { t: performance.now(), el: e.target }; }, true);
  window.addEventListener('blur', () => FM.contextMenu.hide());
  window.addEventListener('resize', () => FM.contextMenu.hide());

  function ensure() {
    if (menu) return menu;
    menu = document.createElement('div'); menu.id = 'ctx-menu'; menu.className = 'hidden';
    menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Actions'); menu.tabIndex = -1;
    menu.addEventListener('pointerdown', () => { insidePointerUntil = performance.now() + 500; });
    menu.addEventListener('pointerup', () => { insidePointerUntil = performance.now() + 500; });
    menu.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); FM.contextMenu.hide(true); return;
      }
      const items = menuItems();
      const current = e.target.closest('[role="menuitem"]');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault(); e.stopPropagation();
        const index = items.indexOf(current);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
          : e.key === 'ArrowDown' ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
        focusItem(items[next]); return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && current && current.tagName !== 'BUTTON') {
        e.preventDefault(); e.stopPropagation(); current.click();
      }
      const k = e.key || '';
      if (k !== ' ' && (k.length === 1 || k === 'Delete' || k === 'Backspace')) FM.contextMenu.hide(true);
    });
    menu.addEventListener('focusout', () => queueMicrotask(() => {
      if (menu && !menu.classList.contains('hidden') && !menu.contains(document.activeElement)
          && performance.now() >= insidePointerUntil) FM.contextMenu.hide();
    }));
    document.body.appendChild(menu);
    return menu;
  }
  FM.contextMenu = {
    show(x, y, items, opts) {
      if (opts && opts.opener && opts.opener.isConnected === false && opts.from && !opts.from.width && !opts.from.height) return;
      ensure();
      if (sameTriggerAsLastOpen()) { closedOpener = null; openedBy = null; FM.contextMenu.hide(true); return; }
      closedOpener = null;
      openedBy = (performance.now() - lastClick.t < 400) ? lastClick.el : null;
      if (!menu.contains(document.activeElement)) returnFocus = focusTrigger(openedBy) || focusTrigger(document.activeElement);
      menu.innerHTML = '';
      const tipFrom = (opts && opts.from && document.documentElement.hasAttribute('data-ui')) ? opts.from : null;
      menu.classList.toggle('ctx-pt', !!tipFrom);
      const fitW = (tipFrom && opts.fit) ? tipFrom.width : 0;
      menu.style.width = fitW ? fitW + 'px' : '';
      menu.style.minWidth = fitW ? '0px' : '';
      menu.classList.remove('ctx-tip');
      if (opener) { opener.classList.remove('ctx-opener'); opener = null; }
      if (tipFrom && opts.opener && opts.opener.classList) { opener = opts.opener; opener.classList.add('ctx-opener'); }
      items.forEach(it => {
        if (it.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; s.setAttribute('role', 'separator'); menu.appendChild(s); return; }
        if (it.headEl) { it.headEl.setAttribute('role', 'none'); menu.appendChild(it.headEl); return; }
        if (it.swatches) {
          if (tipFrom) { menu.appendChild(scrubRow(it)); return; }
          if (it.swatchLabel) { const lb = document.createElement('div'); lb.className = 'ctx-swatch-label'; lb.textContent = it.swatchLabel; menu.appendChild(lb); }
          const row = document.createElement('div'); row.className = 'ctx-swatches'; row.setAttribute('role', 'group');
          row.setAttribute('aria-label', it.swatchLabel || 'Colours');
          const small = hex => String(hex || '').toLowerCase();
          const mark = hex => Array.prototype.forEach.call(row.children, b => { const on = b.dataset.hex === small(hex); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
          const none = document.createElement('button'); none.className = 'ctx-swatch ctx-swatch-none'; none.dataset.hex = ''; none.textContent = '✕'; none.title = 'No fill';
          emMark(none, 'nofill');
          none.setAttribute('role', 'menuitem'); none.setAttribute('aria-label', 'No fill'); none.tabIndex = -1;
          none.addEventListener('click', () => { it.onPick(null); mark(null); });
          row.appendChild(none);
          it.swatches.forEach(hex => {
            const b = document.createElement('button'); b.className = 'ctx-swatch'; b.style.background = hex; b.title = hex; b.dataset.hex = small(hex);
            b.setAttribute('role', 'menuitem'); b.setAttribute('aria-label', hex); b.tabIndex = -1;
            b.addEventListener('click', () => { it.onPick(hex); mark(hex); });
            row.appendChild(b);
          });
          mark(it.current);
          menu.appendChild(row); return;
        }
        const b = document.createElement('div'); b.className = 'ctx-item' + (it.danger ? ' danger' : '') + (it.disabled ? ' disabled' : '');
        if (it.arrow && !it.disabled) {
          b.classList.add('ctx-split'); b.setAttribute('role', 'group'); b.setAttribute('aria-label', it.label);
          const lab = document.createElement('span'); lab.className = 'ctx-split-label'; lab.textContent = it.label;
          lab.setAttribute('role', 'menuitem'); lab.tabIndex = -1;
          lab.addEventListener('click', (e) => { e.stopPropagation(); FM.contextMenu.hide(true); it.action(); });
          const arr = document.createElement('button'); arr.className = 'ctx-split-arrow'; arr.type = 'button'; arr.textContent = '▸'; arr.title = it.arrowTitle || 'More…';
          emMark(arr, 'caretRight');
          arr.setAttribute('role', 'menuitem'); arr.setAttribute('aria-label', it.arrowTitle || 'More ' + it.label); arr.tabIndex = -1;
          arr.addEventListener('click', (e) => { e.stopPropagation(); it.arrowAction(); });
          b.appendChild(lab); b.appendChild(arr);
        } else if (it.iconEl) {
          b.classList.add('ctx-item-icon');
          b.appendChild(it.iconEl);
          const lab = document.createElement('span'); lab.className = 'ctx-icon-label'; lab.textContent = it.label;
          b.appendChild(lab);
          b.setAttribute('role', 'menuitem'); b.setAttribute('aria-label', it.label); b.tabIndex = -1;
          if (it.disabled) b.setAttribute('aria-disabled', 'true');
          if (!it.disabled) b.addEventListener('click', () => { FM.contextMenu.hide(true); it.action(); });
        } else {
          b.textContent = it.label;
          b.setAttribute('role', 'menuitem'); b.tabIndex = -1;
          if (it.disabled) b.setAttribute('aria-disabled', 'true');
          if (!it.disabled) b.addEventListener('click', () => { FM.contextMenu.hide(true); it.action(); });
        }
        if (it.checked) emTick(b);
        menu.appendChild(b);
      });
      const home = document.getElementById('home-screen');
      const onLightHome = !!home && !home.classList.contains('hidden')
                       && document.documentElement.getAttribute('data-home') === 'light';
      menu.classList.toggle('ctx-light', onLightHome);
      menu.style.left = '0px'; menu.style.top = y + 'px'; menu.classList.remove('hidden');
      menu.classList.remove('ctx-hinge');
      const natW = menu.getBoundingClientRect().width;
      menu.style.left = x + 'px';
      let r = menu.getBoundingClientRect();
      const alignR = !!opts && typeof opts.right === 'number' && isFinite(opts.right);
      if (alignR) { menu.style.left = Math.max(6, opts.right - natW) + 'px'; r = menu.getBoundingClientRect(); }
      const overR = r.left + natW > window.innerWidth - 6;
      if (overR) menu.style.left = Math.max(6, window.innerWidth - natW - 6) + 'px';
      r = menu.getBoundingClientRect();
      const flipX = alignR || overR, flipY = r.bottom > window.innerHeight;
      const upTop = (alignR && typeof opts.above === 'number') ? opts.above - 4 - r.height : -1;
      if (flipY) menu.style.top = (upTop >= 6 ? upTop : Math.max(6, window.innerHeight - r.height - 6)) + 'px';
      let origin = (flipX ? '100%' : '0%') + ' ' + (flipY ? '100%' : '0%'), up = flipY;
      if (tipFrom) {
        r = menu.getBoundingClientRect();
        const cx = tipFrom.left + tipFrom.width / 2, slide = cx > r.right - 21 ? cx - (r.right - 21) : (cx < r.left + 21 ? cx - (r.left + 21) : 0);
        if (slide) { menu.style.left = Math.max(6, Math.min(window.innerWidth - 6 - r.width, r.left + slide)) + 'px'; r = menu.getBoundingClientRect(); }
        const below = tipFrom.bottom + 9, above = tipFrom.top - 9 - r.height;
        up = below + r.height > window.innerHeight - 6 || (!!opts.up && above >= 6);
        if (!up || above >= 6) {
          menu.style.top = (up ? above : below) + 'px';
          r = menu.getBoundingClientRect();
          const px = Math.round(Math.max(14, Math.min(r.width - 2 - 14 - 12, tipFrom.left + tipFrom.width / 2 - r.left - 1 - 6)) * 10) / 10;
          const tip = document.createElement('span');
          tip.className = 'ctx-pointer'; tip.setAttribute('aria-hidden', 'true'); tip.style.left = px + 'px';
          tip.innerHTML = '<svg viewBox="0 0 12 9" width="12" height="9" focusable="false"><path class="ctx-pt-fill" d="M0 9V7.5L4.6 2.1Q6 .4 7.4 2.1L12 7.5V9z"/><path class="ctx-pt-line" d="M0 7.5 4.6 2.1Q6 .4 7.4 2.1L12 7.5"/></svg>';
          menu.appendChild(tip);
          menu.classList.add('ctx-tip');
          origin = (1 + px + 6) + 'px ' + (up ? '100%' : '0%');
        } else up = flipY;
      }
      menu.style.transformOrigin = origin;
      menu.classList.toggle('ctx-up', up);
      void menu.offsetWidth;
      menu.classList.add('ctx-hinge');
      focusItem(menuItems()[0] || menu);
    },
    hide(restore) {
      if (!menu) return;
      const hadFocus = menu.contains(document.activeElement) || document.activeElement === menu;
      menu.classList.add('hidden');
      if (opener) { opener.classList.remove('ctx-opener'); opener = null; }
      if (hadFocus) {
        if (restore && returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
        else document.activeElement.blur();
      }
    },
    isOpen() { return !!menu && !menu.classList.contains('hidden'); },
  };
})(window.FM);
