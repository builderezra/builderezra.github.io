window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function list() {
    const P = FM.scene && FM.scene.project;
    if (!P) return [];
    if (!Array.isArray(P.notes)) P.notes = [];
    return P.notes;
  }
  function uid() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  let popCleanup = null;
  let remindBack = null;
  let sizer = null;
  let folding = null;
  let curScrim = null;
  let liveRefresh = null;
  let fn4Off = null;
  let drawnFor = null;
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function fn4On() {
    const h = document.documentElement, u = h.getAttribute('data-ui');
    return (u === 'cutline' || u === 'light') && h.hasAttribute('data-theme');
  }
  function fn4Desk() { return !!(window.matchMedia && window.matchMedia('(min-width: 701px)').matches); }
  function onScreen(id) { const n = document.getElementById(id), r = n && n.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; }
  function fn4Tops() {
    const H = window.innerHeight || document.documentElement.clientHeight || 844;
    const tl = onScreen('timeline-panel'), tb = onScreen('topbar-m');
    const small = tl && tl.top > H * 0.25 && tl.top < H * 0.85 ? tl.top : H * 475 / 844;
    const big = tb && tb.bottom < small - 120 ? tb.bottom : Math.min(small, H * 99 / 844);
    return { small: Math.round(small), big: Math.round(big) };
  }
  function fn4Column() {
    const W = window.innerWidth, H = window.innerHeight, ip = onScreen('inspector-panel');
    if (document.body.classList.contains('n-line')) {
      const fx = ip ? null : onScreen('fx-browser') || onScreen('afx-browser');
      if (fx) return { left: Math.round(fx.left), top: Math.round(fx.top), width: Math.round(fx.width), height: Math.round(fx.height) };
      const line = onScreen('timeline-panel'), col = line && line.left > 200 ? line.left - 24 : 388;
      return { left: 12, top: 12, width: Math.round(ip ? ip.width : col), height: H - 24, card: true };
    }
    if (ip && document.body.classList.contains('ed-simple')) {
      const rail = parseFloat(getComputedStyle(document.getElementById('inspector-panel')).paddingLeft) || 0;
      if (rail > 0) return { left: Math.round(ip.left + rail), top: Math.round(ip.top), width: Math.round(ip.width - rail > 200 ? ip.width - rail : Math.max(372, Math.min(420, W * 0.292))), height: Math.round(H - ip.top) };
    }
    if (ip) return { left: Math.round(ip.left), top: Math.round(ip.top), width: Math.round(ip.width), height: Math.round(H - ip.top) };
    const tl = onScreen('timeline-panel'), top = Math.round(tl ? tl.top : H * 0.62);
    return { left: 0, top: top, width: Math.round(Math.max(300, Math.min(400, 85 + W * 0.21875))), height: H - top };
  }
  function fn4Place(scrim) {
    if (scrim.classList.contains('np-fn4p')) {
      const c = fn4Column();
      scrim.style.left = c.left + 'px'; scrim.style.top = c.top + 'px'; scrim.style.width = c.width + 'px'; scrim.style.height = c.height + 'px';
      scrim.classList.toggle('np-line', !!c.card);
    } else {
      const t = fn4Tops();
      scrim.style.setProperty('--np-small', t.small + 'px');
      scrim.style.setProperty('--np-big', t.big + 'px');
    }
  }
  function padFull(on) {
    if (document.body.classList.contains('n-pad') === on) return;
    document.body.classList.toggle('n-pad', on);
    if (FM.inspector && FM.inspector._full) FM.inspector._full.ask();
  }
  function padGrow(card, from) {
    if (!(from > 12.5) || !card.animate || document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    card.animate([{ top: (from - 12) + 'px' }, { top: '0px' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function fn4Glue(glue, card, scrim) {
    const TAP = 6, COMMIT = (FM.panelSize && FM.panelSize.COMMIT) || 36;
    let d = null;
    const label = () => {
      const big = card.classList.contains('np-big');
      glue.setAttribute('aria-label', big ? 'Drag down to make notes smaller' : 'Drag up to make notes bigger');
      glue.setAttribute('aria-expanded', big ? 'true' : 'false');
    };
    const set = (big) => {
      card.classList.toggle('np-big', big);
      label();
      if (FM.panelSize && FM.panelSize.remember) FM.panelSize.remember('notes', big);
      card.querySelectorAll('.np-text').forEach(t => t.dispatchEvent(new Event('np-fit')));
    };
    const drop = () => { d = null; card.classList.remove('np-drag'); card.style.top = ''; };
    glue.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      d = { id: e.pointerId, y: e.clientY, top: card.getBoundingClientRect().top, moved: false };
      try { glue.setPointerCapture(e.pointerId); } catch (_) { }
    });
    glue.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dy) < TAP) return;
      d.moved = true;
      const cs = getComputedStyle(scrim), lo = parseFloat(cs.getPropertyValue('--np-big')) || 0, hi = parseFloat(cs.getPropertyValue('--np-small')) || d.top;
      card.classList.add('np-drag');
      card.style.top = Math.max(lo, Math.min(hi, d.top + dy)) + 'px';
    });
    glue.addEventListener('pointerup', e => {
      if (!d || e.pointerId !== d.id) return;
      const moved = d.moved, dy = e.clientY - d.y;
      drop();
      if (!moved) set(!card.classList.contains('np-big'));
      else if (dy <= -COMMIT) set(true);
      else if (dy >= COMMIT) set(false);
    });
    glue.addEventListener('pointercancel', () => { if (d) drop(); });
    glue.addEventListener('click', e => { if (e.detail === 0) set(!card.classList.contains('np-big')); });
    label();
  }
  function liveAuthor() {
    const C = FM.collab, s = C && C.session;
    if (!C || !C.active || !s || s.ended || s.active === false) return null;
    const by = (C.comments && C.comments.author) ? C.comments.author() : null;
    return (by && typeof by.mid === 'string' && by.mid) ? by : null;
  }
  function authorOf(n) {
    const b = n && n.by;
    return (b && typeof b === 'object' && !Array.isArray(b) && typeof b.mid === 'string' && b.mid) ? b : null;
  }
  function face(by) {
    const CM = FM.collab && FM.collab.comments;
    if (!CM || !CM.face) return null;
    const f = CM.face(by);
    f.classList.add('np-face');
    const who = String(typeof by.name === 'string' ? by.name : '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 32) || 'Someone';
    f.title = who + '’s note';
    f.setAttribute('aria-label', 'Written by ' + who);
    return f;
  }
  function pending() {
    return list().filter(n => n && n.remind && String(n.text || '').trim());
  }

  function save() {
    if (FM.stepWaits) FM.stepWaits.delete(save);
    if (FM.history) FM.history.commit();
    if (FM.storage && FM.storage.markDirty) FM.storage.markDirty();
  }
  function dropBlank() {
    const f = document.activeElement, H = FM.history, typing = !!(f && f.classList && f.classList.contains('np-text') && curScrim.contains(f));
    if (typing) { const batch = H ? H.mute() : 0; try { f.blur(); } finally { if (H) H.unmute(batch); } }
    if (FM.collab && FM.collab.readOnly && FM.collab.readOnly()) return;
    const L = list(), me = liveAuthor(), his = n => { const by = authorOf(n); return !me || !!by && by.mid === me.mid; };
    const keep = L.filter(n => !n || String(n.text || '').trim() || !his(n)), gone = keep.length < L.length;
    if (gone) L.splice(0, L.length, ...keep);
    if (gone || typing) save();
  }

  function badge() {
    const due = pending().length > 0;
    ['btn-notes-dot', 'm-notes-dot'].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.classList.toggle('on', due);
    });
  }
  function notesButton() {
    const phone = window.matchMedia('(max-width: 700px)').matches;
    for (const id of (phone ? ['m-notes', 'btn-notes'] : ['btn-notes', 'm-notes'])) {
      const b = document.getElementById(id);
      if (b && b.getBoundingClientRect().width > 0) return b;
    }
    return null;
  }
  function open() {
    if (fn4On() && fn4Desk() && FM.aiChat && FM.aiChat.isOpen()) FM.aiChat.hide();
    if (fn4On() && fn4Desk() && FM.fxSheetOpen && FM.fxSheetOpen() && FM.fxSheetExit) FM.fxSheetExit();
    build(null);
  }
  function aside() { if (curScrim && curScrim.isConnected && curScrim.classList.contains('np-fn4p')) close({ now: true }); }
  function build(old) {
    const at = closeNow(old);
    const F4 = fn4On(), desk = F4 && fn4Desk();
    drawnFor = FM.scene && FM.scene.project;
    const scrim = el('div', 'np-scrim np-up');
    const card = el('div', 'np-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', desk ? 'false' : 'true');
    card.setAttribute('aria-label', 'Project notes');
    const wayIn = F4 && !old;
    let inT = 0;
    const inEnd = () => { clearTimeout(inT); inT = 0; card.classList.remove('np-in'); };
    if (F4) {
      scrim.classList.add('np-fn4-scrim', desk ? 'np-fn4p' : 'np-fn4s');
      card.classList.add('np-fn4');
      if (wayIn) card.classList.add('np-in');
      if (!desk && FM.panelSize && FM.panelSize.isBig && FM.panelSize.isBig('notes')) card.classList.add('np-big');
    }

    const head = el('div', 'np-head');
    head.appendChild(el('div', 'np-title', 'Notes'));
    const body = el('div', 'np-list');
    let stale = false, staleTimer = 0, pressing = false;
    let drawn = false;
    function render() {
      stale = false; clearTimeout(staleTimer);
      if (drawn && card.classList.contains('np-in')) inEnd();
      drawn = true;
      body.innerHTML = '';
      const rows = list();
      if (!rows.length) body.appendChild(el('div', 'np-empty', F4 ? 'Nothing noted yet.' : 'Nothing noted yet'));
      const authored = rows.some(authorOf);
      if (F4) add.style.setProperty('--i', String(rows.length + 1));
      rows.forEach((n, i) => {
        const cur = () => {
          const L = list();
          if (L.indexOf(n) >= 0) return n;
          for (let j = 0; j < L.length; j++) if (L[j] && n.id != null && L[j].id === n.id) return L[j];
          return null;
        };
        const row = el('div', 'np-row');
        if (F4) row.style.setProperty('--i', String(i + 1));
        if (typeof n.id === 'string') row.setAttribute('data-nid', n.id);
        const tick = el('button', 'np-tick' + (n.remind ? ' on' : ''));
        tick.type = 'button';
        tick.setAttribute('role', 'checkbox');
        tick.setAttribute('aria-checked', n.remind ? 'true' : 'false');
        tick.title = n.remind ? 'Remind me when I export' : 'Just a note, will not interrupt';
        tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>';
        tick.addEventListener('click', () => { const c = cur(); if (c) { c.remind = !c.remind; save(); } if (F4) redraw(); else render(); badge(); });
        const ta = el('textarea', 'np-text');
        ta.value = n.text || '';
        ta.rows = 1;
        ta.placeholder = 'Write a note…';
        const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(card.classList.contains('pb-big') || card.classList.contains('np-big') ? 420 : 160, ta.scrollHeight) + 'px'; };
        ta.addEventListener('input', () => { const c = cur(); if (c) c.text = ta.value; grow(); badge(); });
        ta.addEventListener('np-fit', grow);
        ta.addEventListener('change', save);

        const del = el('button', 'np-del', '✕');
        del.type = 'button'; del.title = 'Delete this note';
        if (FM.drawnX) FM.drawnX(del, 18);
        del.addEventListener('click', () => {
          const L = list(), at = L.indexOf(cur());
          if (at >= 0) { L.splice(at, 1); save(); }
          if (F4) redraw(); else render(); badge();
        });
        const by = authorOf(n), f = by ? face(by) : null;
        row.appendChild(tick);
        if (f) row.appendChild(f);
        else if (authored) row.appendChild(el('span', 'np-face-gap'));
        row.append(ta, del);
        body.appendChild(row);
        grow();
      });
    }
    const typing = () => { const f = document.activeElement; return !!(f && f.classList && f.classList.contains('np-text') && card.contains(f)); };
    const unpress = () => {
      window.removeEventListener('pointerup', unpress, true); window.removeEventListener('pointercancel', unpress, true);
      setTimeout(() => { pressing = false; }, 60);
    };
    card.addEventListener('pointerdown', () => { pressing = true; window.addEventListener('pointerup', unpress, true); window.addEventListener('pointercancel', unpress, true); }, true);
    const redraw = () => {
      const sc = body.parentElement && body.parentElement !== card ? body.parentElement : null, a = body.scrollTop, b = card.scrollTop, c = sc ? sc.scrollTop : 0;
      render(); body.scrollTop = a; card.scrollTop = b; if (sc) sc.scrollTop = c;
    };
    const later = () => {
      clearTimeout(staleTimer);
      staleTimer = setTimeout(() => {
        if (!stale || !card.isConnected) return;
        if (typing() || pressing) { later(); return; }
        redraw();
      }, 400);
    };
    liveRefresh = () => {
      if (!card.isConnected) return;
      if (typing() || pressing) { stale = true; later(); return; }
      redraw();
    };

    const add = el('button', 'btn np-add', '+ Add a note');
    if (F4) { add.textContent = ''; add.append(el('span', 'np-add-pl'), el('span', 'np-add-tx', 'Add a note')); }
    add.addEventListener('click', () => {
      const note = { id: uid(), text: '', remind: false };
      const by = liveAuthor();
      if (by) note.by = by;
      list().push(note);
      if (by || !FM.stepWaits) save(); else { FM.stepWaits.add(save); if (FM.storage && FM.storage.markDirty) FM.storage.markDirty(); }
      render();
      const fields = body.querySelectorAll('.np-text');
      if (fields.length) fields[fields.length - 1].focus();
    });

    const actions = el('div', 'np-actions');
    const done = el('button', 'btn np-done', 'Done');
    done.addEventListener('click', close);
    actions.appendChild(done);

    if (F4) {
      const glue = el(desk ? 'i' : 'button', 'np-glue');
      if (desk) glue.setAttribute('aria-hidden', 'true');
      else { glue.type = 'button'; fn4Glue(glue, card, scrim); }
      const paper = el('div', 'np-paper'), rules = el('i', 'np-rules');
      rules.setAttribute('aria-hidden', 'true');
      head.style.setProperty('--i', '0');
      paper.append(body, add, rules);
      card.append(glue, head, paper, actions);
      fn4Place(scrim);
    } else card.append(head, body, add, actions);
    scrim.appendChild(card);
    if (at && at.parent && (!at.next || at.next.parentNode === at.parent)) at.parent.insertBefore(scrim, at.next);
    else document.body.appendChild(scrim);
    curScrim = scrim;
    if (desk && document.body.classList.contains('n-line')) {
      const ip = onScreen('inspector-panel');
      if (wayIn && ip) padGrow(card, ip.top);
      padFull(true);
    }
    if (wayIn) inT = setTimeout(inEnd, 900);
    let downOnScrim = false;
    scrim.addEventListener('pointerdown', e => { downOnScrim = e.target === scrim; });
    scrim.addEventListener('click', e => { if (e.target === scrim && downOnScrim) close(); downOnScrim = false; });
    if (FM.panelSize && !F4) sizer = FM.panelSize.attach(card, {
      key: 'notes', name: 'Notes', button: notesButton,
      parts: () => [body, add, actions],
      onChange: () => body.querySelectorAll('.np-text').forEach(t => t.dispatchEvent(new Event('np-fit')))
    });
    render();
    if (F4) {
      let raf = 0, ro = null;
      const again = () => {
        raf = 0;
        if (!scrim.isConnected) return;
        if (!fn4On() || fn4Desk() !== desk) { build(scrim); return; }
        fn4Place(scrim);
      };
      const soon = () => { if (!raf) raf = requestAnimationFrame(again); };
      window.addEventListener('resize', soon);
      window.addEventListener('fm-look', soon);
      if (desk && window.ResizeObserver) {
        ro = new ResizeObserver(soon);
        ['inspector-panel', 'timeline-panel'].forEach(id => { const n = document.getElementById(id); if (n) ro.observe(n); });
      }
      fn4Off = () => {
        if (raf) cancelAnimationFrame(raf);
        clearTimeout(inT);
        window.removeEventListener('resize', soon);
        window.removeEventListener('fm-look', soon);
        if (ro) ro.disconnect();
      };
      return;
    }
    if (FM.popFrom) popCleanup = FM.popFrom(card, document.getElementById('btn-notes'), { flavour: 'note' });
    if (sizer) sizer.refresh();
  }
  function close(o) {
    liveRefresh = null;
    if (curScrim && curScrim.isConnected && !curScrim.classList.contains('np-closing')) dropBlank();
    if (o && o.now === true) { closeNow(); return; }
    const scrim = curScrim && curScrim.isConnected && !curScrim.classList.contains('np-closing') ? curScrim : null;
    if (scrim && !folding && scrim.classList.contains('np-fn4s') && sheetOut(scrim)) return;
    if (scrim && sizer && sizer.isBig() && !folding) {
      const s = sizer, pc = popCleanup;
      sizer = null; popCleanup = null;
      scrim.classList.add('np-closing'); scrim.classList.remove('np-up');
      folding = s.fold(() => {
        folding = null;
        s.detach();
        if (pc) pc();
        scrim.remove();
        badge();
      });
      badge();
      return;
    }
    closeNow();
  }
  function sheetOut(scrim) {
    const card = scrim.querySelector(':scope > .np-card'), PS = FM.panelSize;
    if (!card || !card.animate || document.hidden || !PS || !PS.fold || PS._reduce || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    const f = document.activeElement;
    if (f && scrim.contains(f) && f.blur) f.blur();
    if (fn4Off) { fn4Off(); fn4Off = null; }
    const gone = () => { folding = null; scrim.remove(); badge(); };
    scrim.classList.add('np-closing'); scrim.classList.remove('np-up');
    if (card.classList.contains('np-big')) {
      const H = window.innerHeight, top = parseFloat(scrim.style.getPropertyValue('--np-small')) || H * 0.56;
      folding = PS.fold(card, { button: notesButton(), small: () => ({ w: card.offsetWidth, h: H - top }), done: gone });
    } else {
      const at = card.getBoundingClientRect().top - card.offsetTop;
      const a = card.animate([{ transform: 'translateY(' + Math.max(0, at).toFixed(1) + 'px)' }, { transform: 'translateY(100%)' }], { duration: 200, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
      let over = false;
      const end = () => { if (over) return; over = true; clearTimeout(t); gone(); };
      const t = setTimeout(end, 600);
      a.onfinish = end;
      folding = { finish: end };
    }
    badge();
    return true;
  }
  function closeNow(old) {
    if (!old) others();
    if (folding) folding.finish();
    if (sizer) { sizer.detach(); sizer = null; }
    if (fn4Off) { fn4Off(); fn4Off = null; }
    curScrim = null;
    padFull(false);
    liveRefresh = null;
    if (popCleanup) { popCleanup(); popCleanup = null; }
    const f = document.activeElement;
    if (f && f.closest && (old ? old.contains(f) : f.closest('.np-scrim')) && f.blur) f.blur();
    let at = null;
    if (old) { at = { parent: old.parentNode, next: old.nextSibling }; old.remove(); }
    else document.querySelectorAll('.np-scrim').forEach(n => n.remove());
    badge();
    return at;
  }
  function others() { if (remindBack) remindBack(); const c = FM.collab && FM.collab.comments; if (c && c.isOpen && c.isOpen()) c.close(); }
  function confirmExport() {
    return new Promise(resolve => {
      const due = pending();
      if (!due.length) { resolve(true); return; }
      const scrim = el('div', 'np-scrim np-up np-remind');
      const card = el('div', 'np-card np-card--remind');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      const head = el('div', 'np-head');
      const title = el('div', 'np-title', '');
      head.appendChild(title);
      card.appendChild(head);
      const ul = el('div', 'np-remind-list');
      const actions = el('div', 'np-actions');
      const back = el('button', 'btn np-back', 'Back');
      const go = el('button', 'btn np-anyway', '');
      const refresh = () => {
        const left = due.filter(n => n.remind).length;
        title.textContent = left === 0 ? 'All clear' :
          left === 1 ? 'Before you export' : 'Before you export: ' + left + ' reminders';
        go.textContent = left === 0 ? 'Export' : 'Export anyway';
        go.classList.toggle('np-anyway', left > 0);
        go.classList.toggle('np-back', left === 0);
      };

      due.forEach(n => {
        const r = el('div', 'np-remind-row');
        const tick = el('button', 'np-remind-tick');
        tick.type = 'button';
        tick.setAttribute('role', 'checkbox');
        tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>';
        const paint = () => {
          const done = !n.remind;
          r.classList.toggle('done', done);
          tick.setAttribute('aria-checked', done ? 'true' : 'false');
          tick.title = done ? 'Still outstanding? Tap to put it back' : 'Tick this off';
        };
        tick.addEventListener('click', () => { n.remind = !n.remind; save(); paint(); refresh(); badge(); });
        r.appendChild(tick);
        r.appendChild(el('span', 'np-remind-text', String(n.text || '').trim()));
        paint();
        ul.appendChild(r);
      });
      card.appendChild(ul);
      const finish = (v) => { remindBack = null; scrim.remove(); badge(); resolve(v); };
      remindBack = () => finish(false);
      back.addEventListener('click', () => finish(false));
      go.addEventListener('click', () => finish(true));
      actions.append(back, go);
      card.appendChild(actions);
      refresh();
      scrim.appendChild(card);
      document.body.appendChild(scrim);
      let downOnScrim = false;
      scrim.addEventListener('pointerdown', e => { downOnScrim = e.target === scrim; });
      scrim.addEventListener('click', e => { if (e.target === scrim && downOnScrim) finish(false); downOnScrim = false; });
    });
  }

  function isOpen() { return !!document.querySelector('.np-scrim:not(.np-closing)'); }
  function toggle() { if (curScrim && curScrim.isConnected && !curScrim.classList.contains('np-closing')) close(); else open(); }
  function escape() {
    if (remindBack) { remindBack(); return true; }
    if (isOpen()) { close(); return true; }
    return false;
  }
  function onRemote() { badge(); if (liveRefresh) liveRefresh(); }
  function sync() {
    badge();
    const P = FM.scene && FM.scene.project;
    if (liveRefresh && P !== drawnFor) { drawnFor = P; liveRefresh(); }
  }
  FM.notepad = { open: open, close: close, aside: aside, isOpen: isOpen, toggle: toggle, escape: escape, pending: pending, confirmExport: confirmExport, sync: sync, onRemote: onRemote };
})(window.FM);
