window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const ICON = {
    clips: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3 9.7h4.5M3 14.3h4.5M16.5 9.7H21M16.5 14.3H21"/>',
    text: '<path d="M6.4 18.6L12 5.2l5.6 13.4"/><path d="M8.5 14.2h7"/>',
    music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    overlay: '<rect x="3" y="3" width="13" height="13" rx="2"/><rect x="8" y="8" width="13" height="13" rx="2" fill="currentColor" fill-opacity=".22"/>',
    cutend: '<path d="M3.5 12H14M11 9l3 3-3 3"/><path d="M18 5v14"/>',
    split: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.5 15.5M8.5 8.5L20 20"/>',
    hold: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10 9.5v5M14 9.5v5"/>',
    beat: '<path d="M8.4 3h7.2L19 21H5zM12 16.5L18.5 6M6.3 14h11.4"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" stroke="none"/>',
    lift: '<path d="M12 15V5M8 9l4-4 4 4M5 19.5h14"/>',
    drop: '<path d="M12 5v10M8 11l4 4 4-4M5 19.5h14"/>',
    duplicate: '<rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><path d="M7 13V9a2 2 0 0 1 2-2h4"/>',
    crop: '<path d="M6.5 3v14.5H21M3 6.5h14.5V21"/>',
    delete: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    pin: '<path d="M9 3.5h6l-.8 5.5 3.3 3.2H6.5L9.8 9z"/><path d="M12 12.2V20.5"/>',
    forward: '<rect x="3.5" y="10" width="10" height="10" rx="2"/><rect x="10.5" y="4" width="10" height="10" rx="2" fill="currentColor" fill-opacity=".28"/>',
    chev: '<path d="M9.5 6l6 6-6 6"/>',
    backward: '<rect x="10.5" y="4" width="10" height="10" rx="2"/><rect x="3.5" y="10" width="10" height="10" rx="2" fill="currentColor" fill-opacity=".28"/>',
    editwords: '<path d="M4 6h11M9.5 6v12M18 7v11M16 7h4M16 18h4"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    editor: '<rect x="3" y="4" width="10" height="4" rx="1.3"/><rect x="8" y="10" width="13" height="4" rx="1.3"/><rect x="5" y="16" width="9" height="4" rx="1.3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    speed: '<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 17l4-5.5"/><circle cx="12" cy="17" r="1.1" fill="currentColor"/>',
    volume: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.7a4.5 4.5 0 0 1 0 6.6M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    replace: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
    reverse: '<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z"/>',
    soundout: '<path d="M9 5L4.5 8.5H2v7h2.5L9 19z"/><path d="M13 12h8M18 9l3 3-3 3"/>',
    soundback: '<path d="M9 5L4.5 8.5H2v7h2.5L9 19z"/><path d="M21 12h-8M16 9l-3 3 3 3"/>',
    transition: '<rect x="3.5" y="6" width="10" height="12" rx="1.5"/><rect x="10.5" y="6" width="10" height="12" rx="1.5" stroke-dasharray="2.4 2"/>',
    fade: '<path d="M3.5 18.5L20.5 5.5M3.5 18.5V8M7 18.5v-5M10.5 18.5v-3M14 18.5v-1"/>',
    mute: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M16 9.5l4.5 5M20.5 9.5l-4.5 5"/>',
    background: '<path fill-rule="evenodd" d="M5.5 4.5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM8 8.8v6.4h8V8.8z" fill="currentColor" fill-opacity=".34" stroke="none"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><rect x="8" y="8.8" width="8" height="6.4" rx="1"/>',
    sticker: '<path d="M20 13.2V7.4A3.4 3.4 0 0 0 16.6 4H7.4A3.4 3.4 0 0 0 4 7.4v9.2A3.4 3.4 0 0 0 7.4 20h5.8z"/><path d="M20 13.2h-3.4a3.4 3.4 0 0 0-3.4 3.4V20"/><path d="M9 9.1v.5M14.8 9.1v.5M8.3 12.9a3.9 3.9 0 0 0 3.2 2"/>',
    look: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor" stroke="none"/>',
    none: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
    captions: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 11h4M13 11h4M7 15h6M15 15h2"/>',
    findspeech: '<path d="M3 12h1.5M6 9v6M9 6.5v11M12 9.5v5"/><circle cx="17" cy="12.5" r="3.5"/><path d="M19.6 15.1L22 17.5"/>',
    editlines: '<path d="M4 7h11M4 12h8M4 17h5"/><path d="M13 19.5l.8-3.3 5.7-5.7 2.5 2.5-5.7 5.7z"/>',
    style: '<path d="M3.5 18l4.5-12 4.5 12M5.2 13.5h5.6"/><circle cx="17.5" cy="15" r="3"/><path d="M20.5 11.5V18"/>',
    edge: '<rect x="7.5" y="7.5" width="9" height="9" rx="1.8"/><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/>',
    edgeShadow: '<rect x="7.5" y="7.5" width="9" height="9" rx="1.8"/><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" stroke-dasharray="1.5 2.7"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.2 4.2"/>',
    effects: '<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    get template() { return (FM.ICON && FM.ICON.template) || ''; },
    ai: '<path d="M5 5.5h7.5a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5H10L6 20v-3.5H5A2.5 2.5 0 0 1 2.5 14V8A2.5 2.5 0 0 1 5 5.5z"/><path d="M6.5 9.5h6M6.5 12.5h3.5"/><path d="M19.5 2.4l.75 1.85 1.85.75-1.85.75-.75 1.85-.75-1.85-1.85-.75 1.85-.75z"/>',
    change: '<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5"/>',
    fxset: '<path d="M6 4v5M6 13v7M12 4v9M12 17v3M18 4v3M18 11v9"/><circle cx="6" cy="11" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="18" cy="9" r="2"/>',
    strength: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    opacity: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 4h8v8H4zM12 12h8v8h-8z" fill="currentColor" fill-opacity=".45" stroke="none"/>',
    transform: '<rect x="7" y="7" width="10" height="10" rx="1.5" stroke-dasharray="2.4 2"/><path d="M3.5 7.5v-4h4M16.5 3.5h4v4M20.5 16.5v4h-4M7.5 20.5h-4v-4"/>',
    mirror: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9.5 7L4 17h5.5zM14.5 7L20 17h-5.5z"/>',
    flipv: '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M7 9.5L17 4v5.5zM7 14.5L17 20v-5.5z"/>',
    turn: '<rect x="3.5" y="9.5" width="11" height="11" rx="1.5"/><path d="M9 4.5h4.5a6 6 0 0 1 6 6V14"/><path d="M17 11.5l2.5 2.5 2.5-2.5"/>',
    centre: '<circle cx="12" cy="12" r="2.2"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
    reset: '<path d="M5 12a7 7 0 1 0 2.05-4.95"/><path d="M4.5 3.5v4h4"/>',
    fine: '<path d="M4 7h4.2M12.8 7H20M4 12h9.2M17.8 12H20M4 17h2.2M10.8 17H20"/><circle cx="10.5" cy="7" r="2.1"/><circle cx="15.5" cy="12" r="2.1"/><circle cx="8.5" cy="17" r="2.1"/>',
    light: '<path d="M8.2 14.9a6.2 6.2 0 1 1 7.6 0l-1.2 2.5H9.4z"/><path d="M10 20.6h4"/>',
    follow: '<path d="M4 8.6V6.4A2.4 2.4 0 0 1 6.4 4h2.2M15.4 4h2.2A2.4 2.4 0 0 1 20 6.4v2.2M20 15.4v2.2a2.4 2.4 0 0 1-2.4 2.4h-2.2M8.6 20H6.4A2.4 2.4 0 0 1 4 17.6v-2.2"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>',
    cutout: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="4.2" stroke-dasharray="2.45 3.7"/><circle cx="12" cy="9.5" r="2.3" fill="currentColor"/><path d="M7.6 17.4a4.4 4.1 0 0 1 8.8 0z" fill="currentColor"/>',
    mask: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="12" cy="12" r="4.2"/>',
    match: '<path d="M8.2 4.2c2.7 3.2 4.2 5.4 4.2 7.6a4.2 4.2 0 0 1-8.4 0c0-2.2 1.5-4.4 4.2-7.6z"/><path d="M16.6 10.4c2 2.4 3.2 4.2 3.2 5.9a3.2 3.2 0 0 1-6.4 0c0-1.7 1.2-3.5 3.2-5.9z" fill="currentColor" fill-opacity=".34"/>',
    motionblur: '<circle cx="15" cy="12" r="5.5"/><path d="M2.5 8.5h5M2 12h5M2.5 15.5h5"/>',
    smoothskin: '<circle cx="11" cy="13" r="7.5"/><path d="M8 15a3.6 3.6 0 0 0 6 0"/><path d="M19 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    quieter: '<path d="M2.5 12h2l1.5-5 2 10 2-8 1.5 3h2"/><path d="M18.5 5.5v11M15.5 13.5l3 3 3-3"/>',
    soundstyles: '<rect x="7.5" y="3" width="6" height="10.5" rx="3"/><path d="M4.5 10.5a6 6 0 0 0 12 0M10.5 16.5v4M7.5 20.5h6"/><path d="M19.5 3l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z"/>',
    clearvoice: '<rect x="9" y="3" width="6" height="10.5" rx="3"/><path d="M6 10.5a6 6 0 0 0 12 0M12 16.5v4"/><path d="M2.5 8v5M21.5 8v5"/>',
    slide: '<rect x="7" y="3.5" width="10" height="11" rx="1.5"/><path d="M2.5 6v6M21.5 6v6"/><path d="M4 19.5h16M7 17l-3 2.5L7 22M17 17l3 2.5-3 2.5"/>',
    photoadd: '<path d="M14 6.5H5.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V11"/><path d="M3.5 16.5l4-3.6 3.2 2.8 2.3-1.9 5.5 4.6"/><path d="M19.5 2.5v6M16.5 5.5h6"/>',
    mediastack: '<rect x="7" y="7" width="13.5" height="12.5" rx="2.2"/><path d="M16.5 4.5H5.8a2.3 2.3 0 0 0-2.3 2.3V16"/><path d="M7 16.5l3.6-3.2 2.8 2.4 2-1.6 5.1 4.2"/>',
    xvideo: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.3v5.4l4.6-2.7z"/>',
    xgif: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10H8.3a1.3 1.3 0 0 0-1.3 1.3v1.4A1.3 1.3 0 0 0 8.3 14H10v-1.8M12.5 10v4M15 14v-4h2.4M15 12h1.9"/>',
    xpicture: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 4 3.5 2.5-2 4 3.5"/>',
    xsound: '<path d="M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3"/>'
  };
  const svg = n => '<svg viewBox="0 0 24 24" class="sm-ico" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[n] || ICON.more) + '</svg>';
  const W = () => (FM.spineWords && FM.spineWords.tools) || {};
  const phone = window.matchMedia ? window.matchMedia('(max-width: 700px)') : { matches: false };
  const phoneNow = () => !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
  const fingers = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };
  let bar = null, tray = null, tools = null;
  let panelFor = null, lastSig = '', lastSel = null;
  let subFor = null, backTo = '';
  const ROW_KEYS = new Set(['speed', 'volume', 'opacity', 'transform', 'fade', 'transition', 'strength', 'soundstyles', 'slide']);
  let fills = 0, lastPress = null;
  let typing = null, opaType = null;
  let rowN = 0;
  let panelKind = null, lookTab = 'filters', lookDrag = null, lookSeen = '', lookLeft = 0, lookTop = 0, lookFocus = '', stripKey = '', trayPage = '';
  let lookPin = null;
  const PROJECT = '@look';
  let linesSeen = '', linesTop = 0;
  let segDrag = null;
  const isSimple = () => !!(FM.editor && FM.editor.isSimple && FM.editor.isSimple());
  const trExtras = () => !!(FM.spine && FM.spine.trExtras && FM.spine.trExtras());
  function el(tag, cls, text) { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; }
  function place() {
    if (!bar) return;
    const host = phone.matches ? document.getElementById('sm-timeline') : document.getElementById('inspector-panel');
    if (!host) return;
    if (phone.matches) { const sc = document.getElementById('sm-scroll'); if (bar.parentNode !== host || bar.previousElementSibling !== sc) host.insertBefore(bar, sc ? sc.nextSibling : host.firstChild); }
    else if (bar.parentNode !== host || host.lastElementChild !== bar) host.appendChild(bar);
  }
  function home() {
    if (!bar) return;
    const host = document.getElementById('sm-timeline'), sc = document.getElementById('sm-scroll');
    if (host && (bar.parentNode !== host || bar.previousElementSibling !== sc)) host.insertBefore(bar, sc ? sc.nextSibling : host.firstChild);
  }
  function wheelOn(host) {
    host.addEventListener('wheel', e => {
      if (!e.deltaY || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const sc = host.querySelector(':scope > .sm-runbox > .sm-run') || host, max = sc.scrollWidth - sc.clientWidth; if (max <= 0) return;
      const to = Math.max(0, Math.min(max, sc.scrollLeft + e.deltaY));
      if (to === sc.scrollLeft) return;
      e.preventDefault(); sc.scrollLeft = to;
    }, { passive: false });
  }
  function mount() {
    if (bar) return true;
    bar = document.getElementById('sm-bar');
    tray = document.getElementById('sm-tray'); tools = document.getElementById('sm-tools');
    if (!bar || !tray || !tools) { bar = null; return false; }
    bar.addEventListener('input', e => rangeP(e.target));
    if (phone.addEventListener) phone.addEventListener('change', () => {
      choiceOff();
      if (phone.matches && extrasOpen) { extrasOpen = false; extrasMark(); if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); }
      if (phone.matches && addUp()) { backTo = ''; FM.simpleTools.closePanel(); FM.simpleTools.openSub('clips'); }
      aiDock();
      const turned = expSheetUp() || Date.now() - expTurned < 1500; expTurned = 0;
      if (!phone.matches && turned && exportUp() && exportScreenCan()) { backTo = ''; FM.simpleTools.closePanel(); exportScreen(true); }
      lastSig = ''; FM.simpleTools.sync();
    });
    if (FM.editor && FM.editor.onChange) FM.editor.onChange(m => {
      if (m !== 'simple') { if (typing) typing.hold(); home(); subFor = null; pbackSync(null); segUndrag(); choiceOff(); xa2Open = false; xa2Off(); tplHold = 0; extrasOpen = false; extrasSheetOff(); hintSync('off'); barSays('mode', ''); barSays('sub', ''); bar.removeAttribute('data-page'); bar.style.removeProperty('--sm-sheet-b'); }
      if (m !== 'simple') { lookUndrag(); tfxUndrag(); tfxStop(); keyReset(); fxWant = null; fxAt = null; panelFor = null; panelKind = null; }
      if (m === 'simple' && FM.closeOptBar) FM.closeOptBar();
      if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
      if (FM.syncTopBar) FM.syncTopBar();
      if (FM.updateReadout) FM.updateReadout();
    });
    let wasSimple = document.body.classList.contains('ed-simple'), wasSheet = document.body.classList.contains('insp-open'), wasHome = document.body.classList.contains('home-open');
    let wasAi = document.body.classList.contains('aic-open');
    let wasRo = document.body.classList.contains('collab-ro');
    window.addEventListener('resize', () => { if (wasAi) aiDock(); });
    if (window.MutationObserver) new MutationObserver(() => {
      const b = document.body.classList, s = b.contains('ed-simple'), sh = b.contains('insp-open'), hm = b.contains('home-open'), ai = b.contains('aic-open');
      if (ai !== wasAi || (ai && s !== wasSimple)) aiDock();
      if (s && ai !== wasAi) {
        lastSig = ''; FM.simpleTools.sync();
        if (!ai && !phone.matches && !(FM.settings && FM.settings.isOpen && FM.settings.isOpen())) {
          const a = document.activeElement, c = document.getElementById('ai-chat'), n = bar.dataset.mode === 'project' ? tools.querySelector('[data-tool="ai"]') : tray.querySelector('button, input');
          if (n && (!a || a === document.body || (c && c.contains(a)))) n.focus({ preventScroll: true });
        }
      }
      if (s && wasAi && !ai && performance.now() - sheetPressAt < 1000) armShut();
      const ro = b.contains('collab-ro');
      if (s && ai && ro && !wasRo && FM.aiChat && FM.aiChat.hide) {
        FM.aiChat.hide();
        const why = FM.spine && FM.spine.roReason ? FM.spine.roReason() : '';
        if (why) { if (FM.spine.explain) FM.spine.explain(why); else if (FM.spine.say) FM.spine.say(why); }
      }
      if (s && ro !== wasRo && FM.scene && !FM.scene.layers.length && FM.simpleTimeline && FM.simpleTimeline.redraw) FM.simpleTimeline.redraw();
      wasRo = ro;
      wasAi = ai;
      if (s && !wasSimple) requestAnimationFrame(() => { if (FM.refreshPreviewScale) FM.refreshPreviewScale(); if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); });
      if (s && hm && !wasHome) choiceOff();
      if (s && hm && !wasHome && (subFor || extrasOpen)) {
        subFor = null; segUndrag();
        if (extrasOpen) { extrasOpen = false; extrasMark(); if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); }
        extrasSheetOff();
      }
      if (s && hm && !wasHome && (panelKind === 'stickers' || panelFor === PROJECT)) FM.simpleTools.closePanel();
      if (s && wasSheet && !sh && phone.matches && panelKind && (panelKind === 'stickers' || (FM.mobile.dismissed && FM.mobile.dismissed()))) dropPanel();
      if (s && wasSheet && !sh && performance.now() - sheetPressAt < 1000) armShut();
      if (s && (sh !== wasSheet || hm !== wasHome)) { lastSig = ''; FM.simpleTools.sync(); }
      wasSimple = s; wasSheet = sh; wasHome = hm;
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const addSh = document.getElementById('add-sheet');
    if (addSh && window.MutationObserver) new MutationObserver(() => { if (isSimple()) { lastSig = ''; FM.simpleTools.sync(); } }).observe(addSh, { attributes: true, attributeFilter: ['class'] });
    if (FM.settings && FM.settings.onChange) {
      let ex = trExtras(), dm = demoOn();
      FM.settings.onChange(() => {
        const d = demoOn();
        if (d !== dm) {
          dm = d;
          const lk = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
          if (lk) lastSig = '';
          if (isSimple() && (lk || (subFor && subFor.key === 'yourmedia'))) FM.simpleTools.sync();
          if (isSimple() && panelFor && (panelKind === 'match' || panelKind === 'mask' || panelKind === 'light' || panelKind === 'follow' || panelKind === 'cutout' || panelKind === 'fxs' || panelKind === 'stickers') && FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
          if (isSimple() && panelFor === PROJECT && (panelKind === 'bg' || (lk && /^(media|look|add)$/.test(panelKind))) && FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
        }
        const now = trExtras();
        if (now === ex) return;
        ex = now; lastSig = '';
        if (isSimple() && FM.simpleTimeline && FM.simpleTimeline.redraw) FM.simpleTimeline.redraw();
      });
    }
    buildTools();
    const lk = document.getElementById('btn-sm-link');
    if (lk) lk.addEventListener('click', () => { if (isSimple() && FM.spine && FM.spine.cmd && FM.spine.linkMode) FM.spine.cmd.link(!FM.spine.linkMode()); });
    keyWire();
    const xb = document.getElementById('btn-export');
    if (xb) xb.addEventListener('click', e => {
      if (!isSimple()) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (exportUp()) { FM.simpleTools.closePanel(); return; }
      if (FM.exportTurnedOff && FM.exportTurnedOff()) { if (FM.sayExportTurnedOff) FM.sayExportTurnedOff(); return; }
      FM.simpleTools.openExport();
    }, true);
    wheelOn(tray); wheelOn(tools);
    const ipanel = document.getElementById('inspector-panel');
    if (ipanel) ipanel.addEventListener('pointerdown', e => { if (e.isTrusted && isSimple()) sheetPressAt = performance.now(); }, { capture: true, passive: true });
    document.addEventListener('pointerdown', e => { if (!e.isTrusted || !isSimple()) return; const c = document.getElementById('ai-chat'); if (c && e.target && c.contains(e.target)) sheetPressAt = performance.now(); }, { capture: true, passive: true });
    const insp = document.getElementById('inspector');
    if (insp) {
      insp.addEventListener('focusin', e => { if (!isSimple()) return; const t = e.target; lookFocus = (t && t.dataset && t.dataset.look) || ''; });
      insp.addEventListener('scroll', () => {
        if (isSimple() && panelKind === 'bg') bgTop = insp.scrollTop;
        if (!isSimple() || panelKind !== 'look' || !insp.querySelector(':scope > .sm-look')) return;
        lookTop = insp.scrollTop;
        const st = insp.querySelector(':scope > .sm-look.sm-desk > .sm-look-strip');
        if (st) { if (lookPin && Math.abs(insp.scrollTop - lookPin.at) >= 1) lookPin = null; lookLight(st); }
      }, { passive: true });
      document.addEventListener('pointerdown', e => { if (lookFocus && !insp.contains(e.target)) lookFocus = ''; }, true);
    }
    return true;
  }
  function barSays(k, v) {
    if (v) { if (bar.dataset[k] !== v) bar.dataset[k] = v; } else bar.removeAttribute('data-' + k);
    Array.from(bar.classList).forEach(c => { if (c.indexOf(k + '-') === 0 && c !== k + '-' + v) bar.classList.remove(c); });
    if (v) bar.classList.add(k + '-' + v);
  }
  function tool(t) {
    const b = el('button', t.cls || 'sm-tool');
    b.type = 'button'; b.dataset.tool = t.id; if (t.id) b.classList.add('smt-' + t.id);
    b.innerHTML = t.icon === null ? '' : svg(t.icon);
    if (t.label) b.appendChild(el('span', 'sm-tool-l', t.label));
    const face = String(t.label || ''), full = String(t.title || '');
    b.title = full || face;
    b.setAttribute('aria-label', !full ? face : full.toLowerCase().indexOf(face.toLowerCase()) >= 0 ? full : face + ', ' + full);
    if (t.pressed != null) b.setAttribute('aria-pressed', t.pressed ? 'true' : 'false');
    if (t.disabled) b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', e => {
      e.stopPropagation();
      const key = t.key || t.id;
      if (e.detail >= 2 && lastPress && lastPress.fill !== fills && lastPress.key !== key) return;
      if (e.isTrusted && e.detail >= 1 && lastPress && lastPress.key !== key && lastPress.row !== rowN && performance.now() - lastPress.at < 450 &&
          Math.abs(e.clientX - lastPress.x) < 24 && Math.abs(e.clientY - lastPress.y) < 24) return;
      if (e.detail >= 1) lastPress = { key: key, fill: fills, row: rowN, at: performance.now(), x: e.clientX, y: e.clientY };
      if (b.getAttribute('aria-disabled') === 'true') { if (t.rest) t.rest(b, e); else if (t.why && FM.spine) FM.spine.say(t.why); return; }
      t.run(b, e);
    });
    return b;
  }
  function pick(accept, multiple, cb) {
    const inp = el('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple;
    inp.addEventListener('change', () => { const f = Array.from(inp.files || []); if (f.length) cb(f); });
    inp.click();
  }
  function clipsTool() {
    const S = FM.spine, R = S.read(FM.scene), w = W(), t = FM.time || 0, clips = R.main.filter(e => !e.slot);
    const inside = clips.length && t > clips[0].start + R.eps && t < R.trackEnd - R.eps;
    if (!inside) { pick('video/*,image/*,audio/*', true, f => S.cmd.append(f)); return; }
    const j = S.insertIndexAt(R, t);
    const pe = j > 0 ? R.main[j - 1] : null, nm = pe ? S.itemWord(FM.layerById(FM.scene, pe.slot ? pe.members[0] : pe.id), R) : '';
    const after = j === 0 ? w.beforeFirst : (nm ? (w.afterClip || 'After ') + nm : (w.afterCard || 'After the card'));
    S.say(w.addWhere || 'Add clips', { buttons: [
      { label: w.atEnd || 'At the end', fn: () => pick('video/*,image/*,audio/*', true, f => S.cmd.append(f)) },
      { label: after, fn: () => pick('video/*,image/*,audio/*', true, f => S.cmd.insert(f, j)) }
    ] });
  }
  function closeSub() { subFor = null; lastSig = ''; FM.simpleTools.sync(); }
  function clipsRow(R, s, run) {
    const w = W(), S = FM.spine;
    const out = xa2Can() ? [{ id: 'add', label: w.addTool || 'Add', icon: null, title: w.addToolTitle, pressed: xa2Open, run: (b, e) => {
        xa2Open = !xa2Open; lastSig = ''; FM.simpleTools.sync();
        const f = xa2Open && e && e.detail === 0 && xa2Box && xa2Box.querySelector('.sm-xa2-at');
        if (f) f.focus({ preventScroll: true });
      } }]
      : xa2DeskCan() ? [{ id: 'add', label: w.addTool || 'Add', icon: null, title: w.addToolTitle, pressed: addUp(), run: (b, e) => {
        if (!FM.simpleTools.openAdd()) return;
        const f = e && e.detail === 0 && document.querySelector('#inspector > .sm-xa2d .sm-xa2d-tile, #inspector > .sm-xa2d .sm-xa2d-browse');
        if (f) f.focus({ preventScroll: true });
      } }]
      : [{ id: 'addClips', label: w.addClips || 'Add clips', icon: null, run: () => { closeSub(); clipsTool(); } },
         { id: 'extras', label: w.extras || 'Extras', icon: null, title: w.extrasTitle, run: () => FM.simpleTools.openExtras() }];
    if (R.main.some(e => e.seam && !e.seam.covered && (e.seam.kind === 'gap' || e.seam.kind === 'overlap'))) out.push({ id: 'closeAll', label: w.closeAll || 'Close all gaps', icon: null, run: () => { closeSub(); S.cmd.closeAll(); } });
    if (R.main.filter(e => !e.slot && Number.isFinite(+((FM.layerById(FM.scene, e.id) || {}).taken))).length >= 2) out.push({ id: 'sortDate', label: w.sortByDate || 'Sort by date taken', icon: null, run: () => { closeSub(); S.cmd.sortByDate(); } });
    out.forEach(t => run.appendChild(tool(t)));
  }
  function soundRow(R, s, run) {
    const w = W();
    [{ id: 'music', label: w.music || 'Import', icon: null, run: () => { closeSub(); pick('audio/*,video/*', true, f => FM.spine.cmd.addMusic(f)); } },
     { id: 'sfx', label: w.sfx || 'Sound effects', icon: null, run: () => { closeSub(); if (FM.sfx && FM.sfx.open) FM.sfx.open(); } },
     { id: 'voice', label: w.voice || 'Record voice', icon: null, run: () => { closeSub(); if (FM.voiceRec && FM.voiceRec.open) FM.voiceRec.open(); } }]
      .forEach(t => run.appendChild(tool(t)));
  }
  const isCapTrack = l => !!l && l.type === 'text' && Array.isArray(l.captions);
  const capTrackNow = () => FM.spine.captionTrackAt(FM.time || 0) || FM.scene.layers.find(isCapTrack) || null;
  function captionsRow(R, s, run) {
    const w = W(), S = FM.spine;
    const out = [
      { id: 'capType', label: w.typeCaptions || 'Type captions', icon: null, run: () => { closeSub(); S.cmd.captionAdd(); } },
      { id: 'capFind', label: w.findSpeech || 'Find speech', icon: null, title: w.findSpeechTitle, run: () => { closeSub(); S.cmd.findSpeech({ from: null }); } },
      { id: 'capLooks', label: w.capLooksRow || 'Caption looks', icon: null, title: w.capLooksTitle, disabled: !capTrackNow(), why: w.capLooksNone, run: () => FM.simpleTools.openSub('caplooks', null, 'captions') }
    ];
    if (capTrackNow()) out.push({ id: 'capStyleTrack', label: w.capStyle || 'Style', icon: null, title: w.capStyleTitle, run: () => { const T = capTrackNow(); if (!T) return; FM.selectLayer(T.id); FM.simpleTools.openPanel(T.id); } });
    out.forEach(t => run.appendChild(tool(t)));
  }
  function textRow(R, s, run) {
    const w = W();
    [{ id: 'addText', label: w.addText || 'Add text', icon: null, run: () => { closeSub(); FM.spine.cmd.addText(); } },
     { id: 'titleLooks', label: w.titleLooksRow || 'Title looks', icon: null, title: w.titleLooksTitle, run: () => FM.simpleTools.openSub('titlelooks', null, 'text') },
     { id: 'draw', label: w.draw || 'Draw', icon: null, title: w.drawTitle, run: () => { closeSub(); startDrawing(); } }]
      .forEach(t => run.appendChild(tool(t)));
  }
  function startDrawing() {
    if (!FM.startDraw || !FM.drawTool) return;
    FM.drawTool.onEnd = id => { if (id && isSimple() && FM.spine && FM.spine.cmd) FM.spine.cmd.placeDrawing(id); };
    FM.startDraw('freehand');
    if (!FM.drawTool.active) FM.drawTool.onEnd = null;
  }
  function overlayRow(R, s, run) {
    const w = W(), has = FM.spine.libraryVisuals ? FM.spine.libraryVisuals().length > 0 : false;
    const look = !!(FM.newLook && FM.newLook.on && FM.newLook.on());
    [{ id: 'photoVideo', label: w.photoVideo || 'Photo or video', icon: look ? 'photoadd' : null, run: () => { closeSub(); pick('video/*,image/*', true, f => FM.spine.cmd.addOverlay(f)); } },
     { id: 'yourMedia', label: w.yourMedia || 'Your media', icon: look ? 'mediastack' : null, title: w.yourMediaTitle, disabled: !has, why: w.yourMediaNone, run: () => look ? FM.simpleTools.openMedia() : FM.simpleTools.openSub('yourmedia', null, 'overlay') }]
      .forEach(t => run.appendChild(tool(t)));
    if (look && has) { run.appendChild(divEl()); yourMediaFill(R, s, run, 12); }
  }
  function demoOn() { return !!(FM.settings && FM.settings.get && FM.settings.get('demoMode')); }
  function yourMediaFill(R, s, run, max) {
    const w = W(), lib = FM.mediaLib, list = FM.spine.libraryVisuals ? FM.spine.libraryVisuals() : [], hide = demoOn();
    list.slice(0, max || 60).forEach(e => {
      const kindWord = e.kind === 'image' ? (w.aPhoto || 'Photo') : (w.aVideo || 'Video');
      const b = tool({ id: 'media:' + e.mid, cls: 'sm-tool sm-libtile', label: String(hide ? kindWord : (e.name || kindWord)).slice(0, 40), icon: null,
        run: () => { closeSub(); useTile(lib, e.mid); } });
      const im = el('img', 'sm-libtile-img'); im.alt = ''; im.decoding = 'async';
      b.insertBefore(im, b.firstChild);
      if (!hide && lib && lib.getThumb) lib.getThumb(e.mid).then(u => { if (typeof u === 'string' && /^data:image\//.test(u) && im.isConnected) im.src = u; }).catch(() => {});
      run.appendChild(b);
    });
  }
  function mediaSheet(root) {
    const w = W(), lib = FM.mediaLib, list = FM.spine.libraryVisuals ? FM.spine.libraryVisuals() : [], hide = demoOn();
    const box = el('div', 'sm-mds'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.yourMedia || 'Your media');
    const head = el('div', 'sm-mds-head');
    head.append(panelBack(), el('div', 'sm-mds-t', w.yourMedia || 'Your media'));
    if (list.length) head.append(el('span', 'sm-mds-n', String(list.length)));
    if (railOn()) box.classList.add('sm-desk');
    const grid = el('div', 'sm-mds-grid');
    list.slice(0, 120).forEach(e => {
      const kindWord = e.kind === 'image' ? (w.aPhoto || 'Photo') : (w.aVideo || 'Video');
      const b = el('button', 'sm-mds-tile'); b.type = 'button'; b.dataset.tool = 'media:' + e.mid;
      const im = el('img', 'sm-mds-img'); im.alt = ''; im.decoding = 'async';
      const pic = el('span', 'sm-mds-pic'), sec = Math.max(1, Math.round(+e.dur || 0)); pic.append(im);
      if (!hide && e.kind !== 'image' && +e.dur > 0) pic.append(el('span', 'sm-mds-d', Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')));
      b.append(pic, el('span', 'sm-mds-name', (hide ? kindWord : String(e.name || kindWord).replace(FILE_END, '$1')).slice(0, 40)));
      if (!hide && lib && lib.getThumb) lib.getThumb(e.mid).then(u => { if (typeof u === 'string' && /^data:image\//.test(u) && im.isConnected) im.src = u; }).catch(() => {});
      b.addEventListener('click', ev => { ev.stopPropagation(); FM.simpleTools.closePanel(); useTile(lib, e.mid); });
      grid.appendChild(b);
    });
    box.append(head, list.length ? grid : el('p', 'sm-mds-none', w.yourMediaNone || 'Nothing here yet: add a photo or video once and it is kept here'));
    root.appendChild(box);
  }
  function useTile(lib, mid, put) {
    if (!lib || !lib.use) return Promise.resolve(false);
    const S = FM.spine;
    S.reading = (S.reading || 0) + 1;
    let p;
    try { p = Promise.resolve(lib.use(mid, { place: rec => isSimple() ? (put ? put(rec) : S.cmd.addOverlayRec(rec)) : false })); }
    catch (x) { p = Promise.resolve(false); }
    return p.finally(() => { S.reading = Math.max(0, (S.reading || 1) - 1); });
  }
  function titleLooksFill(R, s, run) {
    const S = FM.spine, w = W(), names = w.titleLooks || {};
    (S.TITLE_LOOKS || []).forEach(look => {
      const b = tool({ id: 'title:' + look.key, cls: 'sm-tool sm-caplook', label: names[look.key] || look.key, icon: null,
        run: () => { closeSub(); S.cmd.addText(look.key); } });
      b.insertBefore(capLookSample(look, w.titleLookSample || 'Title'), b.firstChild);
      run.appendChild(b);
    });
  }
  function capLookSample(look, sample) {
    const w = W(), t = look.text, h = look.hl, s = el('span', 'sm-caplook-s');
    s.style.fontFamily = t.fontFamily; s.style.fontWeight = t.bold ? '700' : '400'; s.style.fontStyle = t.italic ? 'italic' : 'normal'; s.style.color = t.color;
    if (t.stroke && t.stroke.enabled) { const r = Math.min(2, Math.max(1, 0.75 + t.stroke.width / 8)).toFixed(2) + 'px ' + t.stroke.color; s.style.textShadow = '0 0 ' + r + ', 0 0 ' + r; }
    if (t.letterSpacing) s.style.letterSpacing = Math.min(3, t.letterSpacing / 4) + 'px';
    const words = String(sample || w.capLookSample || 'Every word').split(' ');
    words.forEach((wd, i) => {
      const on = !!h && i === Math.min(1, words.length - 1), p = el('span', on ? 'sm-caplook-on' : '', wd);
      if (on && h.style === 0) p.style.color = h.color;
      if (on && h.style === 1 && h.unit !== 2) { p.style.background = h.boxcolor; p.style.borderRadius = '4px'; p.style.padding = '0 3px'; }
      if (on && h.style === 2) { p.style.textDecoration = 'underline'; p.style.textDecorationColor = h.color; p.style.textDecorationThickness = '2px'; }
      if (on && h.style === 3) { const g = (h.grow || 120) / 100; p.style.display = 'inline-block'; p.style.transform = 'scale(' + g + ')'; if (lookOn()) p.style.margin = '0 ' + ((g - 1) * 0.7).toFixed(3) + 'em 0 ' + ((g - 1) * 1.75).toFixed(3) + 'em'; }
      s.appendChild(p); if (i < words.length - 1) s.appendChild(document.createTextNode(' '));
    });
    if (h && h.unit === 2) { s.style.background = h.boxcolor; s.style.borderRadius = '4px'; s.style.padding = '1px 5px'; }
    return s;
  }
  const TX_ICO = {
    addText: '<path d="M3.5 7V5h11v2M9 5v14M7 19h4"/><path d="M18 12.5v7M14.5 16h7"/>',
    draw: '<path d="M5 19l.9-4.1L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L9.1 18.1z"/><path d="M14 6.8l3.2 3.2"/>'
  };
  function looksGrid(kind, run) {
    const S = FM.spine, w = W(), caps = kind === 'captions', names = (caps ? w.capLooks : w.titleLooks) || {}, grid = el('div', 'sm-txs-grid' + (caps ? ' sm-txs-caps' : ''));
    ((caps ? S.CAPTION_LOOKS : S.TITLE_LOOKS) || []).forEach(look => {
      const b = el('button', 'sm-txs-look'); b.type = 'button'; b.dataset.tool = (caps ? 'look:' : 'title:') + look.key; b.dataset.look = look.key;
      const plate = el('span', 'sm-txs-plate'); plate.setAttribute('aria-hidden', 'true');
      plate.appendChild(capLookSample(look, caps ? '' : w.titleLookSample || 'Title'));
      b.append(plate, el('span', 'sm-txs-n', names[look.key] || look.key));
      b.addEventListener('click', e => { e.stopPropagation(); run(look.key); });
      grid.appendChild(b);
    });
    return grid;
  }
  function textSheet(root) {
    const w = W(), S = FM.spine;
    const box = el('div', 'sm-txs'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.text || 'Text');
    const head = el('div', 'sm-txs-head');
    head.append(panelBack(), el('div', 'sm-txs-t', w.text || 'Text'));
    const big = el('div', 'sm-txs-big');
    [['addText', w.addText || 'Add text', () => S.cmd.addText()], ['draw', w.draw || 'Draw', () => startDrawing()]].forEach(d => {
      const b = el('button', 'sm-txs-b'); b.type = 'button'; b.dataset.tool = d[0];
      b.innerHTML = '<svg viewBox="0 0 24 24" class="sm-ico" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TX_ICO[d[0]] + '</svg>';
      b.appendChild(el('span', 'sm-txs-bl', d[1]));
      b.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.closePanel(); d[2](); });
      big.appendChild(b);
    });
    box.append(head, big, el('div', 'sm-txs-l', w.titleLooksRow || 'Title looks'), looksGrid('title', key => { FM.simpleTools.closePanel(); S.cmd.addText(key); }));
    root.appendChild(box);
  }
  let capKeyDrawn = '';
  let splitDrawn = null;
  function capLooksFill(R, s, run) {
    const S = FM.spine, w = W(), names = w.capLooks || {}, T = capTrackNow(), cur = T && S.captionLookOf ? S.captionLookOf(T) : '';
    capKeyDrawn = T ? T.id + '/' + cur : '';
    (S.CAPTION_LOOKS || []).forEach(look => {
      const b = tool({ id: 'look:' + look.key, cls: 'sm-tool sm-caplook', label: names[look.key] || look.key, icon: null, pressed: cur === look.key,
        run: () => { const tr = capTrackNow(); if (!tr) { S.say(w.capLooksNone || ''); return; } S.cmd.captionLook(tr.id, look.key); } });
      b.insertBefore(capLookSample(look), b.firstChild);
      run.appendChild(b);
    });
  }
  function buildTools() {
    const w = W();
    tools.textContent = '';
    const run = strip(tools);
    [{ id: 'ai', label: w.ai || 'Ask & edit', icon: 'ai', title: w.aiTitle, run: (b, e) => FM.simpleTools.toggleRail('ai', e) },
     { id: 'clips', label: w.clips || 'Clips', icon: 'clips', title: w.clipsTitle, run: (b, e) => FM.simpleTools.toggleRail('clips', e) },
     { id: 'text', label: w.text || 'Text', icon: 'text', title: w.textTitle, run: (b, e) => FM.simpleTools.toggleRail('text', e) },
     { id: 'stickers', label: w.stickers || 'Stickers', icon: 'sticker', title: w.stickersTitle, run: (b, e) => FM.simpleTools.toggleStickers(e) },
     { id: 'captions', label: w.captions || 'Captions', icon: 'captions', title: w.captionsTitle, run: (b, e) => FM.simpleTools.toggleRail('captions', e) },
     { id: 'sound', label: w.sound || 'Sound', icon: 'music', run: (b, e) => FM.simpleTools.toggleRail('sound', e) },
     { id: 'overlay', label: w.overlay || 'Overlay', icon: 'overlay', run: (b, e) => FM.simpleTools.toggleRail('overlay', e) },
     { id: 'look', label: w.look || 'Look', icon: 'look', title: w.lookTitle, run: (b, e) => FM.simpleTools.toggleLook(null, e) },
     { id: 'effects', label: w.effects || 'Effects', icon: 'effects', title: w.effectsTitle, run: (b, e) => FM.simpleTools.toggleRail('effects', e) },
     { id: 'background', label: w.background || 'Background', icon: 'background', title: w.backgroundTitle, run: (b, e) => FM.simpleTools.toggleBackground(e) },
     { id: 'templates', label: w.templates || 'Templates', icon: 'template', title: w.templatesTitle, run: (b, e) => FM.simpleTools.toggleRail('templates', e) }
    ].forEach(t => { t.run = railGo(t.id, t.run); run.appendChild(tool(t)); });
    edges(run);
  }
  const DIV = { divider: true };
  function secs(groups) {
    const out = [];
    groups.forEach(g => { const t = (g || []).filter(Boolean); if (!t.length) return; if (out.length) out.push(DIV); out.push(...t); });
    return out;
  }
  const openFullT = w => ({ id: 'openFull', label: w.openFull || 'Open in Full', icon: 'editor', run: () => FM.editor && FM.editor.request('full', { hop: true }) });
  function tidy(list) {
    const out = [];
    list.forEach(t => { if (t && t.divider) { if (out.length && !out[out.length - 1].divider) out.push(t); } else if (t) out.push(t); });
    while (out.length && out[out.length - 1].divider) out.pop();
    return out;
  }
  function trayFor(R, id) {
    const list = trayItems(R, id), l = FM.layerById(FM.scene, id);
    if (!l || !list.length || l.type === 'camera' || R.isMain(id) || !(R.trackEnd > 0)) return tidy(list);
    const s = +l.start || 0, e = s + (+l.duration || 0);
    if (!(e > R.trackEnd + FM.spine.PAST && R.trackEnd - s >= FM.spine.minLen(+FM.scene.project.fps || 30))) return tidy(list);
    const w = W(), cut = { id: 'cutEnd', label: w.cutEnd || 'Cut at the end', icon: 'cutend', title: w.cutEndTitle, run: () => FM.spine.cmd.cutAtEnd(id) };
    let at = list.findIndex(t => t.divider);
    if (at < 0) at = list.findIndex(t => t.id === 'delete');
    list.splice(at < 0 ? list.length : at, 0, cut);
    return tidy(list);
  }
  function splitAt(l) { return lineOn(l) === 'in'; }
  function lineOn(l) {
    if (!l) return '';
    const t = FM.snapFrame ? FM.snapFrame(FM.time || 0) : (FM.time || 0), s = +l.start || 0, e = s + (+l.duration || 0), near = 0.5 / ((FM.scene.project && FM.scene.project.fps) || 30) + 1e-6;
    return t >= s && t < e ? 'in' : t >= s - near && t <= e + near ? 'end' : '';
  }
  function trayItems(R, id) {
    const S = FM.spine, w = W(), l = FM.layerById(FM.scene, id), u = R.units[id];
    if (!l) return [];
    const del = { id: 'delete', label: w.delete || 'Delete', icon: 'delete', run: () => { if (R.isMain(id)) S.cmd.del(id); else if (S.cmd.deleteItems) S.cmd.deleteItems([id]); else if (FM.deleteLayer) FM.deleteLayer(id); } };
    const stayOn = !!(l.sm && l.sm.stay);
    const withW = withWords(R, id);
    const linked = !S.linkMode || S.linkMode();
    const stay = { id: 'stay', label: w.stay || 'Stay put', icon: 'pin', title: withW ? (w.stay || 'Stay put') + ' · ' + withW : undefined, pressed: stayOn, disabled: !linked, why: w.stayUnlinked, run: () => S.cmd.stay(id, !stayOn) };
    const splitT = { id: 'split', label: w.split || 'Split', icon: 'split', title: w.splitTitle, disabled: !splitAt(l), why: (FM.spineWords.lines || {}).splitOff, run: () => S.cmd.split(id) };
    const crop = { id: 'crop', label: w.crop || 'Crop', icon: 'crop', run: () => { if (FM.cropTool && FM.cropTool.start) FM.cropTool.start(id); } };
    const isVid = l.type === 'video' && !l.audioOnly && !(l.sm && l.sm.snd === true);
    const speedT = { id: 'speed', label: w.speed || 'Speed', icon: 'speed', run: () => FM.simpleTools.openRow('speed', id) };
    const volumeT = { id: 'volume', label: w.volume || 'Volume', icon: 'volume', run: () => FM.simpleTools.openRow('volume', id) };
    const fadeT = { id: 'fade', label: w.fade || 'Fade', icon: 'fade', run: () => FM.simpleTools.openRow('fade', id) };
    const beatT = { id: 'beat', label: w.beat || 'Beat', icon: 'beat', run: () => FM.simpleTools.openBeat(id) };
    const replaceT = { id: 'replace', label: w.replace || 'Replace', icon: 'replace', run: () => S.cmd.pickReplace(id) };
    const tfOk = !!(S.canTransform && S.canTransform(l));
    const opacityT = tfOk ? { id: 'opacity', label: w.opacity || 'Opacity', icon: 'opacity', run: () => FM.simpleTools.openRow('opacity', id) } : null;
    const transformT = tfOk ? { id: 'transform', label: w.transform || 'Transform', icon: 'transform', title: w.transformTitle, run: () => FM.simpleTools.openRow('transform', id) } : null;
    const again = async p => { const ok = await p; if (FM.layerById(FM.scene, id)) { lastSig = ''; FM.refreshAll(); } return ok; };
    const fxT = (which, icon) => (S.fxToggleOk && S.fxToggleOk(l, which)) ? { id: which, label: w[which], icon: icon, title: w[which + 'Title'], pressed: S.fxToggleOn(l, which),
      run: () => FM.simpleTools.openStrength(which, id) } : null;
    const motionT = fxT('motionBlur', 'motionblur'), skinT = fxT('smoothSkin', 'smoothskin');
    const sndL = S.soundFxTarget ? S.soundFxTarget(R, id) : null, Ln = (FM.spineWords && FM.spineWords.lines) || {};
    const unlock = () => { if (FM.audioFxLive && FM.audioFxLive.resume) { try { FM.audioFxLive.resume(); } catch (e) {} } };
    const qz = sndL && S.quieterState ? S.quieterState(R, id) : null;
    const quietT = qz ? { id: 'quieter', label: w.quieter, icon: 'quieter', title: w.quieterTitle, pressed: qz.on, disabled: qz.blocked, why: Ln.quieterBlocked, rest: () => S.cmd.quieter(id), run: () => again(S.cmd.quieter(id)) } : null;
    const stylesT = sndL ? { id: 'soundStyles', label: w.soundStyles, icon: 'soundstyles', title: w.soundStylesTitle, pressed: !!S.soundStyleOf(sndL), run: () => FM.simpleTools.openRow('soundstyles', id) } : null;
    const clearT = sndL ? { id: 'clearVoice', label: w.clearVoice, icon: 'clearvoice', title: w.clearVoiceTitle, pressed: S.clearVoiceOn(sndL),
      run: () => { unlock(); const t = S.soundFxTarget(S.read(FM.scene), id); S.cmd.clearVoice(id, !(t && S.clearVoiceOn(t))); } } : null;
    const soundSec = [quietT, stylesT, clearT];
    const slSt = S.slideState ? S.slideState(l) : null;
    const slideT = slSt ? { id: 'slide', label: w.slide || 'Slide', icon: 'slide', title: w.slideTitle, disabled: slSt !== 'ok', why: slSt === 'whole' ? Ln.slideWhole : slSt === 'missing' ? Ln.slideMissing : Ln.slideUnknown,
      run: () => FM.simpleTools.openRow('slide', id) } : null;
    if (R.look === id) return secs([[{ id: 'lookOpen', label: w.look || 'Look', icon: 'look', title: w.lookTitle, run: () => FM.simpleTools.openLook() }], [del]]);
    if ((R.bgs || []).indexOf(id) >= 0) return secs([[{ id: 'bgOpen', label: w.background || 'Background', icon: 'background', title: w.backgroundTitle, run: () => FM.simpleTools.openBackground() }], [del]]);
    const addFxT = { id: 'addfx', label: w.addEffect || 'Add effect', icon: 'effects', title: w.addEffectTitle, run: () => FM.simpleTools.openItemEffects(id) };
    if (R.isMain(id)) {
      const i = R.main.findIndex(e => e.id === id), sb = R.main[i].seam, na = R.main[i + 1], sa = na && na.seam;
      const NR = FM.noiseReduction, nrCopy = t => !!(NR && NR.isTwin && NR.isTwin(t));
      const hasTwin = isVid && (R.followers[id] || []).some(f => { const t = FM.layerById(FM.scene, f); return !nrCopy(t) && S.isTwinOf(t, l, R.eps); });
      const soundT = !isVid ? null : hasTwin ? { id: 'putSound', label: w.putSound || 'Put sound back', icon: 'soundback', run: () => again(S.cmd.putSoundBack(id)) }
        : S.canTakeSound(R, id) ? { id: 'takeSound', label: w.takeSound || 'Take sound out', icon: 'soundout', run: () => again(S.cmd.takeSoundOut(id)) } : null;
      const reverseT = isVid ? { id: 'reverse', label: w.reverse || 'Reverse', icon: 'reverse', pressed: !!l.reversed, run: () => S.cmd.reverse(id) } : null;
      const trCut = !S.joinInto ? null : S.joinInto(R, id) ? id : (na && !na.slot && S.joinInto(R, na.id)) ? na.id : null;
      const trT = trCut ? { id: 'transition', key: 'transition:' + trCut, label: w.transition || 'Transition', icon: 'transition', title: w.transitionTitle, run: () => FM.simpleTools.openRow('transition', trCut, null, id) } : null;
      const out = [
        splitT,
        ...(isVid ? [speedT, volumeT] : []),
        ...(l.type === 'video' || l.type === 'image' ? [replaceT] : []),
        addFxT,
        trT, slideT, reverseT, soundT,
        { id: 'lift', label: w.lift || 'Lift off', icon: 'lift', title: w.liftTitle, run: () => S.cmd.lift(id) },
        { id: 'duplicateClip', label: w.duplicate || 'Duplicate', icon: 'duplicate', run: () => S.cmd.duplicate(id) }
      ].filter(Boolean);
      const seamTool = (e, s) => ({ id: 'seam', key: 'seam:' + e.id + ':' + s.kind, label: s.kind === 'gap' ? (w.closeGap || 'Close gap') : (w.fix || 'Fix'), icon: 'check', run: () => S.cmd.closeSeam(e.id) });
      if (sb && (sb.kind === 'gap' || sb.kind === 'overlap') && !sb.covered) out.push(seamTool(R.main[i], sb));
      else if (sa && (sa.kind === 'gap' || sa.kind === 'overlap') && !sa.covered) out.push(seamTool(na, sa));
      if (sb && sb.kind === 'blend' && S.cmd.turnTransition && trExtras()) out.push({ id: 'turnTr', key: 'turnTr:' + id, label: w.turnTr || 'Turn into a transition', icon: 'transition', run: () => S.cmd.turnTransition(id) });
      const matchT = S.matchRefs && (S.matchRefs(R, id).length || S.matchOf(l)) ? { id: 'match', label: w.match || 'Match', icon: 'match', title: w.matchTitle, pressed: !!S.matchOf(l), run: () => FM.simpleTools.openMatch(id) } : null;
      const followT = followTool(l);
      const lightT = lightTool(l);
      const maskT = maskTool(l);
      const cutT = cutTool(l);
      const holdT = isVid && S.cmd.hold ? { id: 'hold', label: w.hold || 'Hold frame', icon: 'hold', disabled: !lineOn(l), why: (FM.spineWords.lines || {}).holdOff, run: () => S.cmd.hold(id) } : null;
      return secs([out, [matchT, opacityT, motionT, skinT, lightT], [crop, transformT, followT], soundSec, [holdT, cutT, maskT], [del]]);
    }
    const k = u ? u.kind : '';
    if (k === 'text') return secs([[splitT, { id: 'editwords', label: w.editWords || 'Edit words', icon: 'editwords', run: () => FM.simpleTools.typeTitle(id, { selectAll: true }) },
      { id: 'style', label: w.style || 'Style', icon: 'style', title: w.styleTitle, pressed: panelFor === id && panelKind === 'more', run: (b, e) => FM.simpleTools.togglePanel(id, e) }]
      .concat(lookOn() ? [{ id: 'sos', label: w.sosTool || 'Outline & shadows', icon: 'edge', run: () => FM.simpleTools.openRow('sos', id) }] : [])
      .concat([addFxT, stay]), [opacityT, transformT], [del]]);
    if (k === 'captions') {
      const stays = !!(l.sm && l.sm.stay);
      return [
        { id: 'editlines', label: w.editLines || 'Edit lines', icon: 'editlines', title: w.editLinesTitle, pressed: panelFor === id && panelKind === 'lines', run: (b, e) => FM.simpleTools.toggleLines(id, e) },
        { id: 'capstyle', label: w.capStyle || 'Style', icon: 'style', title: w.capStyleTitle, run: (b, e) => FM.simpleTools.togglePanel(id, e) },
        { id: 'findspeech', label: w.findSpeech || 'Find speech', icon: 'findspeech', title: w.findSpeechTitle, run: () => S.cmd.findSpeech({ trackId: id }) },
        { id: 'capfollow', label: phone.matches ? (w.capFollowShort || 'Follows') : (w.capFollow || 'Follows the clips'), icon: 'link', title: w.capFollowTitle || w.capFollow || 'Follows the clips', pressed: !stays, disabled: !linked, why: w.stayUnlinked, run: () => { if (stays) S.cmd.captionStay(id, false); } },
        { id: 'capstay', label: phone.matches ? (w.capStayShort || 'Stays') : (w.capStay || 'Stays with the sound'), icon: 'pin', title: w.capStayTitle || w.capStay || 'Stays with the sound', pressed: stays, disabled: !linked, why: w.stayUnlinked, run: () => { if (!stays) S.cmd.captionStay(id, true); } },
        DIV, del];
    }
    const rideT = { id: 'rideVol', label: w.rideVol || 'Follow clips', icon: 'volume', title: w.rideVolTitle || 'Keep volume changes with the clips', pressed: !!(l.sm && l.sm.rideVol), disabled: !linked, why: w.stayUnlinked, run: () => S.cmd.rideVol(id, !(l.sm && l.sm.rideVol)) };
    const hasCurve = !!(FM.isAnimated && (FM.isAnimated(l.volume) || FM.isAnimated(l.transform && l.transform.opacity)));
    if (k === 'audio') return secs([[splitT, volumeT, ...(l.sm && l.sm.twin ? [] : [replaceT]), fadeT, ...(FM.beat && !(l.sm && l.sm.twin) && (l.beat || S.isSong(l, u)) ? [beatT] : []), ...(l.type === 'video' ? [speedT] : []), stay, ...(stayOn && hasCurve ? [rideT] : [])], soundSec.concat([openFullT(w)]), [del]]);
    if (k === 'effect') return segmentTray(id, l, stay);
    if (k === 'block' || k === 'fullOnly') return secs([[openFullT(w)], [del]]);
    if (k === 'undecided') return [];
    const inCard = !!(u && u.host && String(u.host).indexOf('slot:') === 0);
    return secs([[
      splitT,
      ...(inCard ? [] : [{ id: 'into', label: w.into || 'Into row', icon: 'drop', title: w.intoTitle, run: () => S.cmd.intoRow(id) }]),
      ...(l.type === 'video' || l.type === 'image' ? [replaceT] : []),
      addFxT,
      stay,
      ...(isVid ? [speedT, volumeT, slideT] : []),
      { id: 'forward', label: w.forward || 'Forward', icon: 'forward', run: () => S.cmd.z(id, 1) },
      { id: 'backward', label: w.backward || 'Back', icon: 'backward', run: () => S.cmd.z(id, -1) }],
      [opacityT, motionT, lightTool(l)], [crop, transformT, followTool(l)], [cutTool(l), maskTool(l)], [del]]);
  }
  const pct = v => Math.round(v * 100);
  const fmtX = sp => (Math.round(sp * 100) / 100) + '×';
  const put = (run, n) => run.appendChild(n.nodeType ? n : tool(n));
  function speedRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, l = FM.layerById(FM.scene, id);
    if (!l) return;
    if (FM.isAnimated(l.speed)) {
      put(run, el('div', 'sm-quiet', w.speedRamped || 'Speed changes over the clip'));
      put(run, { id: 'oneSpeed', label: w.useOneSpeed || 'Use one speed', icon: 'speed', run: () => S.cmd.useOneSpeed(id) });
      return;
    }
    const rg = S.speedRange(R, id) || { lo: 0.25, hi: 4 }, now = FM.speedAt(l, +l.start || 0), why = (FM.spineWords.lines || {}).speedShort;
    [0.5, 1, 1.5, 2, 3].forEach(sp => put(run, { id: 'sp' + sp, label: sp + '×', icon: null, title: (w.speed || 'Speed') + ' ' + sp + '×', pressed: Math.abs(now - sp) < 1e-6, disabled: sp > rg.hi + 1e-9, why: why,
      run: () => { if (Math.abs(now - sp) > 1e-9) S.cmd.speed(id, sp); } }));
    const d0 = +l.duration || 0, lenAt = sp => (w.newLength || (s => s.toFixed(1) + ' s'))(sp > 0 ? Math.max(0.1, FM.heldSpan(l) / sp) : d0);
    const out = el('span', 'sm-speed-out'), val = el('span', 'sm-speed-v', fmtX(now)), len = el('span', 'sm-len-v', lenAt(now));
    out.append(val, len);
    const rng = el('input', 'sm-speed-r'); rng.type = 'range'; rng.min = String(rg.lo); rng.max = String(rg.hi); rng.step = '0.05';
    rng.value = String(Math.max(rg.lo, Math.min(rg.hi, now))); rng.setAttribute('aria-label', w.speedLabel || 'Speed');
    rng.addEventListener('input', () => { const sp = parseFloat(rng.value); val.textContent = fmtX(sp); len.textContent = lenAt(sp); if (FM.simpleTimeline && FM.simpleTimeline.previewSpeed) FM.simpleTimeline.previewSpeed(id, sp); });
    rng.addEventListener('change', () => { const sp = parseFloat(rng.value); if (FM.simpleTimeline && FM.simpleTimeline.previewSpeed) FM.simpleTimeline.previewSpeed(id, null); if (Math.abs(sp - now) > 1e-9) S.cmd.speed(id, sp); });
    rng.dataset.tool = 'speedLevel';
    run.append(rng, out);
    const r2 = v => Math.round(v * 100) / 100;
    typeValue(run, val, { key: 'speed', id: id, cls: 'sm-speed-in', label: w.speedLabel || 'Speed', shown: fmtX(now),
      now: r2(now), lo: rg.lo, hi: rg.hi, step: 'any', round: r2, set: c => S.cmd.speed(id, c) });
  }
  function volumeRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, tid = S.soundTargetId(R, id), t = tid && FM.layerById(FM.scene, tid);
    if (!t) return;
    const now = (() => { const v = t.volume == null ? 1 : FM.evalProp(t.volume, FM.time); return isFinite(v) ? v : 1; })();
    const val = el('span', 'sm-vol-v', pct(now) + '%');
    const VOL_TOP = Math.max(1, +((FM.LIMITS && FM.LIMITS.volume) || [])[1] || 10), TOP_LOG = Math.log10(VOL_TOP);
    const posOf = v => v <= 1 ? Math.max(0, v) * 100 : Math.min(200, 100 + 100 * Math.log10(Math.min(VOL_TOP, v)) / TOP_LOG);
    const volOf = p => p <= 100 ? Math.max(0, p) / 100 : Math.round(100 * Math.pow(VOL_TOP, (Math.min(200, p) - 100) / 100)) / 100;
    const rng = el('input', 'sm-vol-r'); rng.type = 'range'; rng.min = '0'; rng.max = '200'; rng.step = '1'; rng.value = String(Math.round(posOf(now)));
    rng.setAttribute('aria-label', w.volumeLabel || 'Volume in percent');
    rng.setAttribute('aria-valuetext', pct(now) + '%');
    const soft = () => { let p = parseFloat(rng.value); if (Math.abs(p - 100) <= 4 && Math.abs(posOf(now) - p) > 0.5) { p = 100; rng.value = '100'; } return volOf(p); };
    rng.addEventListener('input', () => { const v = soft(); val.textContent = pct(v) + '%'; rng.setAttribute('aria-valuetext', pct(v) + '%'); const m = FM.media && FM.media.get(t.id); if (m && m.el) { try { m.el.volume = Math.min(1, v); } catch (e) {} } });
    rng.addEventListener('change', () => { const v = soft(); if (Math.abs(v - now) > 0.004) S.cmd.volume(id, v); });
    sureChange(rng);
    if (FM.newLook && FM.newLook.on && FM.newLook.on()) {
      const meter = el('div', 'sm-vol-meter'), bars = el('div', 'sm-vol-bars'), marks = el('div', 'sm-vol-marks');
      for (let i = 0; i < 24; i++) bars.appendChild(el('span', 'sm-vol-bar' + (i < 12 ? '' : ' hi')));
      [2, 5, 10].forEach(v => { const k = el('span', 'sm-vol-mark', String(v * 100)); if (v === 10) k.appendChild(el('span', 'sm-vol-unit', '%')); k.style.setProperty('--sm-f', (posOf(v) / 200).toFixed(4)); marks.appendChild(k); });
      const light = () => {
        const p = parseFloat(rng.value) || 0;
        bars.childNodes.forEach((b, i) => { const lo = i < 12 ? i * 100 / 12 : 100 + (i - 12) * 100 / 12; b.classList.toggle('on', p > lo + 1e-6); b.classList.toggle('at', p > lo + 1e-6 && p <= lo + 100 / 12 + 1e-6); });
      };
      rng.addEventListener('input', light);
      light();
      let fing = null;
      const under = e => {
        const r = rng.getBoundingClientRect(), p = String(Math.max(0, Math.min(200, Math.round((e.clientX - r.left - 10) / Math.max(1, r.width - 20) * 200))));
        if (p !== rng.value) { rng.value = p; rng.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      rng.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      rng.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || fing !== null) return; fing = e.pointerId; try { rng.setPointerCapture(e.pointerId); } catch (err) {} under(e); });
      rng.addEventListener('pointermove', e => { if (e.pointerId === fing) under(e); });
      ['pointerup', 'pointercancel'].forEach(t => rng.addEventListener(t, e => { if (e.pointerId === fing) fing = null; }));
      meter.append(bars, marks, rng);
      run.append(meter, val);
    } else run.append(rng, val);
    rng.dataset.tool = 'volumeLevel';
    typeValue(run, val, { key: 'volume', id: id, cls: 'sm-vol-in', label: w.volumeLabel || 'Volume in percent', shown: pct(now) + '%',
      now: pct(now), lo: 0, hi: Math.round(VOL_TOP * 100), step: '1', round: Math.round, set: c => S.cmd.volume(id, c / 100) });
    put(run, { id: 'mute', label: w.mute || 'Mute', icon: 'mute', pressed: !!t.muted, run: () => S.cmd.mute(id, !t.muted) });
  }
  function opacityRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, l = FM.layerById(FM.scene, id);
    if (!l || !l.transform || !S.canTransform(l)) return;
    const now = Math.round(FM.evalProp(l.transform.opacity == null ? 1 : l.transform.opacity, FM.time || 0) * 100);
    const val = el('span', 'sm-vol-v sm-opa-v', now + '%');
    const rng = el('input', 'sm-vol-r sm-opa-r'); rng.type = 'range'; rng.min = '0'; rng.max = '100'; rng.step = '1'; rng.value = String(now);
    rng.setAttribute('aria-label', w.opacityLabel || 'Opacity in percent');
    rng.addEventListener('input', () => {
      const v = Math.round(parseFloat(rng.value)), Lx = FM.layerById(FM.scene, id);
      val.textContent = v + '%';
      if (!Lx || !Lx.transform) return;
      dragStart(Lx, 'opacity');
      if (Lx.transform.opacity == null) Lx.transform.opacity = 1;
      S.shiftOwn(Lx, 'opacity', v / 100, FM.time || 0, 0, 1);
      segDrag.last = dragShot(Lx, segDrag.ks);
      if (FM.requestRender) FM.requestRender();
    });
    rng.addEventListener('change', () => { const v = Math.round(parseFloat(rng.value)); segUndrag(); if (v !== now) S.cmd.opacity(id, v / 100); });
    rng.dataset.tool = 'opacityLevel';
    run.append(rng, val);
    typeValue(run, val, { key: 'opacity', id: id, cls: 'sm-opa-in', label: w.opacityLabel || 'Opacity in percent', shown: now + '%', ok: w.opacityOk,
      now: now, lo: 0, hi: 100, step: '1', round: Math.round, set: c => S.cmd.opacity(id, c / 100) });
  }
  function typeValue(run, val, o) {
    if (!(FM.newLook && FM.newLook.on && FM.newLook.on())) return;
    const w = W(), mode = o.mode || (o.step === '1' ? 'numeric' : 'decimal');
    val.setAttribute('role', 'button'); val.tabIndex = 0; val.setAttribute('aria-label', o.label + ', ' + o.shown);
    val.dataset.tool = o.key + 'Type';
    const land = v => { const c = Math.max(o.lo, Math.min(o.hi, o.round(v))); if (c !== o.now && FM.layerById(FM.scene, o.id)) o.set(c); };
    const typeIn = text => {
      if (!val.isConnected || run.querySelector('.sm-type-in')) return;
      if (FM.ask && (phone.matches || fingers())) {
        FM.ask({ title: o.label, ok: o.ok || w.opacityOk || 'Set', input: { value: String(o.now), inputmode: mode } }).then(ans => {
          const v = ans == null ? NaN : parseFloat(String(ans).replace(',', '.'));
          if (isFinite(v)) land(v);
        });
        return;
      }
      const inp = el('input', o.cls + ' sm-type-in'); inp.type = 'number'; inp.min = String(o.lo); inp.max = String(o.hi); inp.step = o.step; inp.inputMode = mode; inp.value = text == null ? String(o.now) : text;
      inp.setAttribute('aria-label', o.label);
      let done = false;
      let leaves = false;
      const away = e => {
        if (e.target === inp) return; const at = q => (e.target && e.target.closest ? e.target.closest(q) : null), t = at('.sm-tool');
        if (at('.sm-pback')) { leaves = true; document.addEventListener('pointerup', () => setTimeout(() => end(true), 0), { once: true, capture: true }); return; }
        end(!(t && run.contains(t)) && !at('.sm-fn-x'));
      };
      const box = { id: o.id, key: o.key, keep: () => end(true), hold: () => { const t = inp.value === String(o.now) ? null : inp.value; end(false); return { text: t }; } };
      const end = keep => { if (done) return; done = true; if (typing === box) typing = null; document.removeEventListener('pointerdown', away, true); const v = parseFloat(inp.value); if (inp.isConnected) inp.replaceWith(val); if (keep && isFinite(v)) land(v); };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } });
      inp.addEventListener('blur', () => { if (!leaves) end(true); });
      val.replaceWith(inp); inp.focus({ preventScroll: true }); if (text == null) inp.select();
      typing = box; document.addEventListener('pointerdown', away, true);
    };
    opaType = { id: o.id, key: o.key, open: typeIn };
    val.addEventListener('click', e => { e.stopPropagation(); typeIn(); });
    val.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); typeIn(); } });
  }
  const SOS_SW = ['#000000', '#ffffff', '#f2c14e', '#e23b2e', '#3d7be0'];
  let sosDrag = null, sosPop = null, sosBox = null, sosAway = null;
  const sosName = c => (W().sosColours || {})[c] || c;
  function sosUndrag() {
    if (!sosDrag) return;
    const d = sosDrag, L = FM.layerById && FM.scene ? FM.layerById(FM.scene, d.id) : null;
    sosDrag = null;
    if (L && JSON.stringify(L[d.which]) === d.last) { try { if (d.pre === undefined) delete L[d.which]; else L[d.which] = JSON.parse(d.pre); } catch (e) {} }
    if (FM.requestRender) FM.requestRender();
  }
  function sosPreview(id, which, k, v) {
    const L = FM.layerById(FM.scene, id), S = FM.spine;
    if (!L || L.type !== 'text' || !S.EDGE_DEF) return;
    const cur = L[which];
    if (k === 'color' && cur && S.edgeKeyed(cur.color)) return;
    if (!sosDrag || sosDrag.id !== id || sosDrag.which !== which) { sosUndrag(); sosDrag = { id: id, which: which, pre: cur ? JSON.stringify(cur) : undefined, last: null }; }
    if (!L[which]) L[which] = S.EDGE_DEF[which]();
    const o = L[which];
    o.enabled = true;
    if (k === 'size') FM.shiftProp(o, which === 'stroke' ? 'width' : 'blur', v, FM.time || 0, { min: 0, max: 100 });
    else o.color = v;
    sosDrag.last = JSON.stringify(o);
    if (FM.requestRender) FM.requestRender();
  }
  const sosSafe = c => { const v = String(c == null ? '' : c).trim().toLowerCase(); return /^#[0-9a-f]{3,8}$|^(rgb|hsl)a?\([0-9 .,%/+-]+\)$|^[a-z]{3,20}$/.test(v) ? v : '#000000'; };
  function sosState(l, which) {
    const S = FM.spine, o = l[which] || S.EDGE_DEF[which](), t = FM.time || 0, k = which === 'stroke' ? 'width' : 'blur';
    return {
      on: !!o.enabled,
      color: sosSafe(FM.evalProp(o.color == null ? '#000000' : o.color, t)),
      size: o[k] == null ? (which === 'stroke' ? 6 : 16) : Math.max(0, Math.min(100, Math.round(+FM.evalProp(o[k], t) || 0))),
      kindKeyed: S.edgeKeyed(o.dx) || S.edgeKeyed(o.dy),
      soft: !(+o.dx || +o.dy)
    };
  }
  function sosSwatches(id, which, now, done, own) {
    const w = W(), lab = which === 'stroke' ? (w.sosOutlineColour || 'Outline colour') : (w.sosShadowColour || 'Shadow colour'), hex = /^#[0-9a-f]{6}$/;
    const row = el('div', 'sm-sos-sws');
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', lab);
    const sw = c => {
      const b = el('button', 'sm-sos-c'); b.type = 'button'; b.dataset.c = c; b.dataset.tool = 'sos:' + which + ':c:' + c; b.style.setProperty('--c', c);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(now === c)); b.setAttribute('aria-label', lab + ' ' + sosName(c));
      b.addEventListener('click', e => { e.stopPropagation(); if (done) done(); FM.spine.cmd.edge(id, which, { color: c }); });
      row.appendChild(b);
    };
    SOS_SW.forEach(sw);
    if (own && hex.test(now) && SOS_SW.indexOf(now) < 0) sw(now);
    const add = el('label', 'sm-sos-c sm-sos-add'); add.innerHTML = svg('plus');
    const inp = el('input'); inp.type = 'color'; inp.value = hex.test(now) ? now : '#000000'; inp.dataset.tool = 'sos:' + which + ':add';
    inp.setAttribute('aria-label', lab + ', ' + (w.sosOther || 'another colour'));
    inp.addEventListener('click', e => e.stopPropagation());
    FM.colourPick(inp, v => sosPreview(id, which, 'color', v), v => { sosUndrag(); if (done) done(); if (hex.test(v)) FM.spine.cmd.edge(id, which, { color: v }); }, sosUndrag);
    add.appendChild(inp);
    row.appendChild(add);
    return row;
  }
  function sosKind(id, st) {
    const w = W(), seg = el('div', 'sm-sos-seg');
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', w.sosKindLabel || 'Shadow kind');
    [['soft', w.sosSoft || 'Soft'], ['drop', w.sosDrop || 'Drop']].forEach(k => {
      const b = el('button', 'sm-sos-k', k[1]); b.type = 'button'; b.dataset.kind = k[0]; b.dataset.tool = 'sos:shadow:k:' + k[0];
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String((k[0] === 'soft') === st.soft));
      b.addEventListener('click', e => { e.stopPropagation(); FM.spine.cmd.edge(id, 'shadow', { kind: k[0] }); });
      seg.appendChild(b);
    });
    return seg;
  }
  function sosShut() {
    if (!sosPop && !sosBox) return false;
    sosPop = null;
    if (sosAway) { document.removeEventListener('pointerdown', sosAway, true); sosAway = null; }
    const dot = bar && bar.querySelector('.sm-sos-cb[aria-expanded="true"]');
    if (sosBox) { const f = sosBox.contains(document.activeElement); sosBox.remove(); sosBox = null; if (f && dot) dot.focus({ preventScroll: true }); }
    if (bar) bar.querySelectorAll('.sm-sos-cb[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    return true;
  }
  function sosPopSync(want) {
    if (!want) { if (sosPop || sosBox) sosShut(); return; }
    const l = FM.layerById(FM.scene, sosPop.id);
    if (!l || !bar) { sosShut(); return; }
    const w = W(), id = sosPop.id, which = sosPop.which, now = sosState(l, which).color, key = id + '/' + which + '/' + now;
    if (sosBox && sosBox.isConnected && sosBox.dataset.key === key) return;
    const had = !!(sosBox && sosBox.contains(document.activeElement));
    if (sosBox) sosBox.remove();
    const lab = which === 'stroke' ? (w.sosOutlineColour || 'Outline colour') : (w.sosShadowColour || 'Shadow colour');
    const box = el('div', 'sm-sos-pop'); box.dataset.key = key;
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', lab);
    const h = el('div', 'sm-sos-pt', lab); h.setAttribute('aria-hidden', 'true');
    box.append(h, sosSwatches(id, which, now, () => sosShut(), false));
    box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sosShut(); } });
    bar.appendChild(box); sosBox = box;
    if (had) { const f = box.querySelector('.sm-sos-c[aria-checked="true"]') || box.querySelector('.sm-sos-c'); if (f) f.focus({ preventScroll: true }); }
    if (!sosAway) {
      sosAway = e => { const t = e.target; if (!sosBox || sosBox.contains(t) || (t && t.closest && t.closest('.sm-sos-cb, #sm-tray > .sm-back'))) return; sosShut(); };
      document.addEventListener('pointerdown', sosAway, true);
    }
  }
  const sosWant = (mode, ids) => !!sosPop && mode === 'sub' && !!subFor && subFor.key === 'sos' && subFor.id === sosPop.id && ids.length === 1 && ids[0] === sosPop.id
    && phone.matches && lookOn();
  function sosRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, l = FM.layerById(FM.scene, id);
    if (!l || l.type !== 'text' || Array.isArray(l.captions) || !S.planEdge || !lookOn()) return;
    const desk = railOn(), box = el('div', 'sm-sos' + (desk ? ' sm-sos-desk' : ''));
    if (!desk) {
      const held = lastPress && lastPress.key === 'sos' ? 450 - (performance.now() - lastPress.at) : 0;
      if (held > 0) { box.classList.add('sm-sos-hold'); setTimeout(() => box.classList.remove('sm-sos-hold'), held); }
      const bk = tray && tray.querySelector(':scope > .sm-back');
      if (bk) { const t = (w.backTo || 'Back to') + ' ' + whoOf(R, id) + '’s tools'; bk.setAttribute('aria-label', t); bk.title = t; }
    }
    ['stroke', 'shadow'].forEach((which, i) => {
      const st = sosState(l, which), name = which === 'stroke' ? (w.sosOutline || 'Outline') : (w.sosShadow || 'Shadow');
      const sizeLab = which === 'stroke' ? (w.sosOutlineSize || 'Outline size') : (w.sosShadowSize || 'Shadow size');
      const colLab = which === 'stroke' ? (w.sosOutlineColour || 'Outline colour') : (w.sosShadowColour || 'Shadow colour');
      const ico = which === 'stroke' ? 'edge' : 'edgeShadow', flip = () => S.cmd.edge(id, which, { enabled: !st.on });
      const rng = el('input', 'sm-sos-r'); rng.type = 'range'; rng.min = '0'; rng.max = '100'; rng.step = '1'; rng.value = String(st.size); rng.dataset.tool = 'sos:' + which + ':r';
      rng.setAttribute('aria-label', sizeLab);
      const val = el('button', 'sm-sos-v', String(st.size)); val.type = 'button'; val.dataset.tool = 'sos:' + which + ':v';
      val.setAttribute('aria-label', (which === 'stroke' ? (w.sosTypeOutline || 'Type the outline size') : (w.sosTypeShadow || 'Type the shadow size')) + ', ' + st.size);
      rng.addEventListener('input', () => { const v = Math.round(parseFloat(rng.value)); val.textContent = String(v); sosPreview(id, which, 'size', v); });
      rng.addEventListener('change', () => { const v = Math.round(parseFloat(rng.value)); sosUndrag(); if (isFinite(v) && (v !== st.size || !st.on)) S.cmd.edge(id, which, { size: v }); });
      sureChange(rng);
      val.addEventListener('click', e => {
        e.stopPropagation();
        if (!FM.ask) return;
        FM.ask({ title: sizeLab, ok: w.sosSet || 'Set', input: { value: String(st.size), inputmode: 'numeric' } }).then(ans => {
          const v = ans == null ? NaN : Math.round(parseFloat(String(ans).replace(',', '.')));
          if (isFinite(v) && FM.layerById(FM.scene, id)) S.cmd.edge(id, which, { size: Math.max(0, Math.min(100, v)) });
        });
      });
      const kind = (which === 'shadow' && !st.kindKeyed) ? sosKind(id, st) : null;
      if (desk) {
        const blk = el('div', 'sm-sos-blk' + (st.on ? '' : ' off')); blk.dataset.which = which;
        const hd = el('div', 'sm-sos-hd'), ic = el('span', 'sm-sos-ic'); ic.innerHTML = svg(ico);
        const sw = el('button', 'sm-sos-sw'); sw.type = 'button'; sw.dataset.tool = 'sos:' + which + ':sw'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(st.on)); sw.setAttribute('aria-label', name);
        const tg = el('span', 'sm-sos-tg'); tg.appendChild(el('i')); sw.appendChild(tg);
        sw.addEventListener('click', e => { e.stopPropagation(); flip(); });
        hd.append(ic, el('span', 'sm-sos-nm', name), el('span', 'sm-sos-spc'), sw);
        blk.appendChild(hd);
        const row = (k, ...n) => { const r = el('div', 'sm-sos-row'); r.appendChild(el('span', 'sm-sos-key', k)); n.forEach(x => r.appendChild(x)); blk.appendChild(r); };
        if (kind) row(w.sosKind || 'Kind', kind);
        row(w.sosColour || 'Colour', sosSwatches(id, which, st.color, null, true));
        row(w.sosSize || 'Size', rng, val);
        if (i) box.appendChild(el('i', 'sm-sos-hr'));
        box.appendChild(blk);
        return;
      }
      const ln = el('div', 'sm-sos-ln' + (st.on ? '' : ' off')); ln.dataset.which = which;
      const t = el('button', 'sm-sos-t'); t.type = 'button'; t.dataset.tool = 'sos:' + which + ':t'; t.setAttribute('aria-pressed', String(st.on)); t.setAttribute('aria-label', name);
      t.innerHTML = svg(ico);
      t.appendChild(el('span', 'sm-sos-tl', name));
      t.addEventListener('click', e => { e.stopPropagation(); flip(); });
      const dot = el('button', 'sm-sos-cb'); dot.type = 'button'; dot.dataset.tool = 'sos:' + which + ':cb';
      dot.setAttribute('aria-label', colLab + ', ' + sosName(st.color)); dot.setAttribute('aria-haspopup', 'true');
      dot.setAttribute('aria-expanded', String(!!(sosPop && sosPop.id === id && sosPop.which === which)));
      const d = el('i', 'sm-sos-dot'); d.style.background = st.color; dot.appendChild(d);
      dot.addEventListener('click', e => {
        e.stopPropagation();
        const open = !!(sosPop && sosPop.id === id && sosPop.which === which);
        sosShut();
        if (open) return;
        sosPop = { id: id, which: which };
        sosPopSync(true);
        dot.setAttribute('aria-expanded', 'true');
        const f = e.detail === 0 && sosBox && (sosBox.querySelector('.sm-sos-c[aria-checked="true"]') || sosBox.querySelector('.sm-sos-c'));
        if (f) f.focus({ preventScroll: true });
      });
      ln.append(t, dot, rng, val);
      box.appendChild(ln);
      if (kind) { const sub = el('div', 'sm-sos-ln sm-sos-sub' + (st.on ? '' : ' off')); sub.appendChild(kind); box.appendChild(sub); }
    });
    run.appendChild(box);
  }
  function knobHold(rng, round) {
    const KNOB = FM.newLook && FM.newLook.on && FM.newLook.on() ? 20 : 14;
    let hold = null;
    rng.addEventListener('pointerdown', e => {
      const r = rng.getBoundingClientRect(), v = +rng.value, u = (rng.max - rng.min) / Math.max(1, r.width - KNOB);
      const off = e.clientX - (r.left + KNOB / 2 + (v - rng.min) / u);
      hold = Math.abs(off) <= (e.pointerType === 'mouse' ? KNOB / 2 : 22) ? { id: e.pointerId, x: e.clientX, at: null, v: v, u: u, go: false, mouse: e.pointerType === 'mouse', t0: performance.now() } : null;
    });
    rng.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id) { hold.at = e.clientX; if (Math.abs(hold.at - hold.x) >= 3) hold.go = true; } });
    const letGo = () => { const h = hold; setTimeout(() => { if (hold === h) hold = null; }, 0); };
    rng.addEventListener('pointerup', letGo); rng.addEventListener('pointercancel', letGo);
    return () => {
      if (!hold) return true;
      if (hold.at === null) {
        if (hold.mouse || performance.now() - hold.t0 > 80) { hold = null; return true; }
        rng.value = String(hold.v); return false;
      }
      rng.value = String(round(hold.go ? hold.v + (hold.at - hold.x) * hold.u : hold.v));
      return hold.go;
    };
  }
  function transformRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, l = FM.layerById(FM.scene, id);
    if (!l || !l.transform || !S.canTransform(l)) return;
    put(run, { id: 'mirror', label: w.mirror || 'Mirror', icon: 'mirror', title: w.mirrorTitle, pressed: !!l.flipH, run: () => S.cmd.transform(id, 'flipH') });
    put(run, { id: 'flipv', label: w.flipV || 'Flip', icon: 'flipv', title: w.flipVTitle, pressed: !!l.flipV, run: () => S.cmd.transform(id, 'flipV') });
    put(run, { id: 'turn', label: w.turn || 'Turn', icon: 'turn', title: w.turnTitle, run: () => S.cmd.transform(id, 'turn') });
    const base = S.baseScale(l), now = Math.round(FM.evalProp(l.transform.scale == null ? 1 : l.transform.scale, FM.time || 0) / base * 100);
    put(run, el('div', 'sm-quiet sm-size-l', w.size || 'Size'));
    const val = el('span', 'sm-vol-v sm-size-v', now + '%');
    const rng = el('input', 'sm-vol-r sm-size-r'); rng.type = 'range'; rng.step = '1';
    rng.min = String(Math.max(1, Math.min(10, now))); rng.max = String(Math.max(400, now)); rng.value = String(now);
    rng.setAttribute('aria-label', w.sizeLabel || 'Size in percent');
    const held = knobHold(rng, Math.round);
    sureChange(rng);
    rng.addEventListener('input', () => {
      if (!held()) return;
      const v = Math.round(parseFloat(rng.value)), Lx = FM.layerById(FM.scene, id);
      val.textContent = v + '%';
      if (!Lx || !Lx.transform) return;
      dragStart(Lx, 'scale');
      FM.shiftTransform(Lx, 'scale', base * v / 100, FM.time || 0);
      segDrag.last = dragShot(Lx, segDrag.ks);
      if (FM.requestRender) FM.requestRender();
      if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
    });
    rng.addEventListener('change', () => { const v = Math.round(parseFloat(rng.value)); segUndrag(); if (v !== now) S.cmd.transform(id, 'size', base * v / 100); });
    rng.dataset.tool = 'sizeLevel';
    run.append(rng, val);
    typeValue(run, val, { key: 'transform', id: id, cls: 'sm-size-in', label: w.sizeLabel || 'Size in percent', shown: now + '%',
      now: now, lo: +rng.min, hi: +rng.max, step: '1', round: Math.round, set: c => S.cmd.transform(id, 'size', base * c / 100) });
    put(run, { id: 'centre', label: w.centre || 'Centre', icon: 'centre', title: w.centreTitle, run: () => S.cmd.transform(id, 'centre') });
    put(run, { id: 'tfReset', label: w.reset || 'Reset', icon: 'reset', title: w.resetTitle, run: () => S.cmd.transform(id, 'reset') });
    if (S.cmd.fine) put(run, { id: 'fine', label: w.fine || 'Fine-tune', icon: 'fine', title: w.fineTitle, run: () => FM.simpleTools.openFine(id) });
  }
  function soundStylesRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, L = S.soundFxTarget ? S.soundFxTarget(R, id) : null;
    if (!L) return;
    const now = S.soundStyleOf(L), unlock = () => { if (FM.audioFxLive && FM.audioFxLive.resume) { try { FM.audioFxLive.resume(); } catch (e) {} } };
    put(run, { id: 'style-none', label: w.soundStylesNone || 'None', icon: null, pressed: !now, run: () => S.cmd.soundStyle(id, null) });
    S.soundStyles().forEach(st => put(run, { id: 'style-' + st.key, label: st.name, icon: null, title: st.desc ? st.name + ' · ' + st.desc : st.name, pressed: now === st.key,
      run: () => { unlock(); S.cmd.soundStyle(id, st.key); } }));
  }
  let slideDrag = null;
  function slideUndrag() {
    if (!slideDrag) return;
    const d = slideDrag;
    slideDrag = null;
    d.keep.forEach(k => {
      const L = FM.layerById && FM.scene ? FM.layerById(FM.scene, k.id) : null;
      if (L && L.trimStart === d.at) { if (k.had) L.trimStart = k.pre; else delete L.trimStart; }
    });
    if (FM.seekVideosToTime) FM.seekVideosToTime();
    if (FM.requestRender) FM.requestRender();
  }
  function slideSig(l) {
    const tr = slideDrag && slideDrag.id === l.id ? slideDrag.pre : l.trimStart;
    return [tr, l.duration, !!l.reversed, JSON.stringify(l.speed == null ? 1 : l.speed), FM.spine.slideState ? FM.spine.slideState(l) : ''].join('|');
  }
  function slideShow(L) {
    const t = FM.time || 0, s = +L.start || 0, e = s + (+L.duration || 0), fps = (FM.scene.project && FM.scene.project.fps) || 30;
    if (!((t < s - 1e-9 || t >= e - 1e-9) && FM.setTime)) return;
    const f = Math.ceil(s * fps - 1e-6) / fps;
    FM.setTime(f < e - 1e-9 ? f : s, true);
  }
  function slideRow(R, s, run) {
    const S = FM.spine, w = W(), Ln = (FM.spineWords && FM.spineWords.lines) || {}, id = s.id, l = FM.layerById(FM.scene, id);
    const r = l && S.slideRange ? S.slideRange(l) : null, st = l && S.slideState ? S.slideState(l) : null;
    if (!l || !st) return;
    if (st !== 'ok' || !r) { put(run, el('div', 'sm-quiet', st === 'whole' ? Ln.slideWhole : st === 'missing' ? Ln.slideMissing : Ln.slideUnknown)); return; }
    const rev = !!l.reversed, m = FM.media.get(l.id), look = lookOn(), edge = look ? getComputedStyle(document.documentElement).getPropertyValue('--n-t3').trim() : '';
    const pos = t => rev ? r.max - t : t;
    const back = p => pos(Math.max(0, Math.min(r.max, p)));
    const col = el('div', 'sm-slide-col'), box = el('div', 'sm-slide'), cv = el('canvas', 'sm-slide-film'), out = el('span', 'sm-slide-v');
    const all = el('div', 'sm-slide-all'), part = el('i', 'sm-slide-part');
    box.append(cv, out); all.appendChild(part); col.append(box, all);
    box.dataset.tool = 'slideFilm'; box.setAttribute('aria-label', w.slideLabel || 'Slide the video inside the clip');
    all.dataset.tool = 'slideAll'; all.setAttribute('aria-label', w.slideAll || 'Where in the whole video');
    [box, all].forEach(h => { h.tabIndex = 0; h.setAttribute('role', 'slider'); h.setAttribute('aria-valuemin', '0'); h.setAttribute('aria-valuemax', String(Math.round(r.max * 10) / 10)); });
    const long = 'max(10px, ' + (100 * r.adv / r.src).toFixed(4) + '%)'; part.style.width = long;
    const scaleOf = B => Math.max(0.9 * B / r.src, 0.35 * B / r.adv);
    const fromOf = t => rev ? t + r.adv : t;
    const say = t => {
      const f = (w.slideFrom || (x => 'from ' + x.toFixed(1)))(fromOf(t));
      out.textContent = f;
      [box, all].forEach(h => { h.setAttribute('aria-valuenow', String(Math.round(t * 100) / 100)); h.setAttribute('aria-valuetext', f); });
      part.style.left = 'clamp(0px, calc(' + (100 * (pos(t) + r.adv / 2) / r.src).toFixed(4) + '% - ' + long + ' / 2), calc(100% - ' + long + '))';
    };
    const draw = t => {
      say(t);
      const B = cv.clientWidth || 160, H = cv.clientHeight || 32, dpr = Math.min(2, window.devicePixelRatio || 1);
      const bw = Math.max(1, Math.round(B * dpr)), bh = Math.max(1, Math.round(H * dpr));
      if (cv.width !== bw) cv.width = bw;
      if (cv.height !== bh) cv.height = bh;
      const g = cv.getContext && cv.getContext('2d'); if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, B, H);
      const sc = scaleOf(B), ww = Math.max(2, r.adv * sc), wx = (B - ww) / 2, fx = wx - pos(t) * sc, fw = r.src * sc;
      const frames = (m && m.stripFrames) || [], N = frames.length, aspect = (m && m.width && m.height) ? m.width / m.height : 16 / 9;
      const tileW = Math.max(18, Math.round(H * aspect));
      for (let x = 0; x < fw; x += tileW) {
        const X = fx + x, tw = Math.min(tileW, fw - x);
        if (X + tw < 0 || X > B) continue;
        const frac = (x + tw / 2) / fw, f = N ? frames[Math.min(N - 1, Math.max(0, Math.floor((rev ? 1 - frac : frac) * N)))] : null;
        if (f) { try { g.drawImage(f, X, 0, tw, H); } catch (e) { } }
        else { g.fillStyle = look ? 'rgba(154,144,132,.3)' : 'rgba(120,130,150,.32)'; g.fillRect(X, 0, tw - 1, H); }
        g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(X + tw - 1, 0, 1, H);
      }
      g.fillStyle = look ? 'rgba(12,11,10,.62)' : 'rgba(8,11,16,.62)';
      g.fillRect(0, 0, Math.max(0, wx), H); g.fillRect(wx + ww, 0, Math.max(0, B - wx - ww), H);
      if (look) {
        g.fillStyle = edge || '#9a9084'; g.fillRect(fx - 2, 0, 2, H); g.fillRect(fx + fw, 0, 2, H);
        const ring = (o, lw, ink, rad) => { g.beginPath(); if (g.roundRect) g.roundRect(wx + o, o, ww - 2 * o, H - 2 * o, rad); else g.rect(wx + o, o, ww - 2 * o, H - 2 * o); g.strokeStyle = ink; g.lineWidth = lw; g.stroke(); };
        ring(-0.5, 1, 'rgba(0,0,0,.35)', 5.5); ring(1, 2, '#ffffff', 4); return;
      }
      const atEnd = pos(t) <= 1e-4 || pos(t) >= r.max - 1e-4;
      g.strokeStyle = atEnd ? '#ff9042' : '#4da3ff'; g.lineWidth = 2;
      g.strokeRect(wx + 1, 1, ww - 2, H - 2);
    };
    const hold = (host, at) => host.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const L0 = FM.layerById(FM.scene, id); if (!L0) return;
      e.preventDefault(); e.stopPropagation();
      slideUndrag();
      if (FM.playing && FM.pause) FM.pause();
      slideShow(L0);
      const x0 = e.clientX, pid = e.pointerId, t0 = Math.max(0, +L0.trimStart || 0), how = at(x0, pos(t0), e.pointerType); let going = !how.still;
      const keep = (S.slideMovers ? S.slideMovers(L0) : [L0]).map(x => ({ id: x.id, had: Object.prototype.hasOwnProperty.call(x, 'trimStart'), pre: x.trimStart }));
      slideDrag = { id: id, pid: pid, pre: L0.trimStart, at: L0.trimStart, keep: keep };
      const off = () => { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true); };
      const move = ev => {
        if (ev.pointerId !== pid) return;
        const L2 = FM.layerById(FM.scene, id);
        if (!slideDrag || slideDrag.id !== id || slideDrag.pid !== pid || !L2) { off(); return; }
        if (!going && Math.abs(ev.clientX - x0) < how.still) return;
        going = true;
        const t = back(how.to(ev.clientX));
        slideDrag.keep.forEach(k => { const x = FM.layerById(FM.scene, k.id); if (x) x.trimStart = t; });
        slideDrag.at = t;
        draw(t);
        if (FM.scrubTime) FM.scrubTime(FM.time || 0, true); else if (FM.requestRender) FM.requestRender();
      };
      const end = ev => {
        if (ev.pointerId !== pid) return;
        off();
        if (slideDrag && slideDrag.pid !== pid) return;
        const d = slideDrag && slideDrag.id === id ? slideDrag : null, t = !d ? t0 : going || how.tap == null ? +d.at : back(how.tap), moved = !!d && Math.abs(t - t0) > 1e-6;
        slideUndrag();
        if (ev.type === 'pointerup' && moved) {
          Promise.resolve(S.cmd.slide(id, t)).then(ok => {
            if (ok || !cv.isConnected || slideDrag) return;
            const Lr = FM.layerById(FM.scene, id);
            draw(Lr ? Math.max(0, +Lr.trimStart || 0) : t0);
          }).catch(() => {});
        } else if (cv.isConnected) draw(t0);
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', end, true);
      window.addEventListener('pointercancel', end, true);
      if (how.go) move(e);
    });
    hold(box, (x0, p0) => { const sc = scaleOf(cv.clientWidth || 160); return { to: x => p0 - (x - x0) / sc }; });
    hold(all, (x0, p0, by) => {
      const A = all.getBoundingClientRect(), P = part.getBoundingClientRect(), place = x => (x - A.left) * r.src / (A.width || 160), stray = by === 'touch' ? 12 : 2;
      if (x0 < P.left - stray || x0 > P.right + stray) return { to: x => place(x) - r.adv / 2, go: true };
      const d = place(x0) - p0;
      return { to: x => place(x) - d, still: 3, tap: x0 < P.left || x0 > P.right ? place(x0) - r.adv / 2 : null };
    });
    const step = n => { const Lx = FM.layerById(FM.scene, id); if (Lx) slideShow(Lx); return S.cmd.slideFrames(id, n); };
    box.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation();
      step(e.key === 'ArrowRight' ? 1 : -1);
    });
    box.addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation(); });
    const KEYS = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    all.addEventListener('keydown', e => {
      const n = KEYS.indexOf(e.key); if (n < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation();
      if (n < 2) { step((n ? 1 : -1) * (e.shiftKey ? 10 : 1)); return; }
      const Lx = FM.layerById(FM.scene, id); if (Lx) slideShow(Lx); S.cmd.slide(id, back(n === 2 ? 0 : r.max));
    });
    all.addEventListener('keyup', e => { if (KEYS.indexOf(e.key) >= 0) e.stopPropagation(); });
    run.appendChild(col);
    draw(r.trim);
    requestAnimationFrame(() => { if (cv.isConnected && !slideDrag) draw(r.trim); });
    if (m && m.stripFrames === undefined && FM.buildClipStrip) FM.buildClipStrip(m, 8).then(() => { if (cv.isConnected && !slideDrag) draw(r.trim); }).catch(() => {});
    const p0 = pos(r.trim), endWhy = Ln.slideEnd;
    put(run, { id: 'slidePrev', label: w.slidePrev || '−1 frame', icon: null, title: w.slidePrevTitle, disabled: p0 <= 1e-6, why: endWhy, run: () => step(-1) });
    put(run, { id: 'slideNext', label: w.slideNext || '+1 frame', icon: null, title: w.slideNextTitle, disabled: p0 >= r.max - 1e-6, why: endWhy, run: () => step(1) });
  }
  function fadeRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, tid = S.soundTargetId(R, id), t = tid && FM.layerById(FM.scene, tid);
    if (!t) return;
    [['in', w.fadeIn || 'In'], ['out', w.fadeOut || 'Out']].forEach(f => {
      const cur = () => { const L = FM.layerById(FM.scene, tid); return L ? FM.fadeHeard(L, f[0]) : 0; };
      const l = el('div', 'sm-quiet sm-fade-l', f[1] + ' ' + cur().toFixed(1) + ' s'); l.dataset.fade = f[0];
      put(run, l);
      put(run, Object.assign({ id: 'fade' + f[0] + 'Minus', title: f[1] + ': ' + (w.shorter || 'shorter'), run: () => S.cmd.fade(id, f[0], Math.max(0, cur() - 0.5)) }, stepFace(-1)));
      put(run, Object.assign({ id: 'fade' + f[0] + 'Plus', title: f[1] + ': ' + (w.longer || 'longer'), run: () => S.cmd.fade(id, f[0], cur() + 0.5) }, stepFace(1)));
    });
    if (lookOn()) put(run, fadeStrip(id, tid));
  }
  function fadeSteppers(box) {
    const row = el('div', 'sm-line');
    Array.from(box.querySelectorAll(':scope > .sm-fade-l')).forEach(l => {
      const minus = l.nextElementSibling, plus = minus && minus.nextElementSibling;
      if (!minus || !plus) return;
      const g = el('div', 'sm-fgrp'), stp = el('div', 'sm-stp'), m = /^(.*\S)\s+(\d+(?:\.\d+)?\s*s)$/.exec(l.textContent);
      stp.setAttribute('role', 'group');
      if (l.dataset.fade) stp.dataset.fade = l.dataset.fade;
      if (m) { l.textContent = m[1]; stp.setAttribute('aria-label', m[1] + ' ' + m[2]); stp.append(minus, el('span', 'sm-stp-v', m[2]), plus); }
      else { stp.setAttribute('aria-label', l.textContent); stp.append(minus, plus); }
      g.append(l, stp); row.appendChild(g);
    });
    if (!row.childNodes.length) return;
    const strip = box.querySelector(':scope > .sm-framp');
    if (strip) strip.before(row); else box.appendChild(row);
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function fadeStrip(id, tid) {
    const S = FM.spine, w = W(), box = el('div', 'sm-framp'), L0 = FM.layerById(FM.scene, tid);
    box.setAttribute('role', 'group');
    if (!L0) return box;
    const dur = Math.max(0.1, +L0.duration || 0), r1 = v => Math.round(v * 10) / 10;
    const F0 = FM.fadeWindows(L0, dur); let fi = FM.fadeHeard(L0, 'in'), fo = FM.fadeHeard(L0, 'out'), li = fi > 0 ? F0.lead : 0, lo = fo > 0 ? F0.tail : 0, si = fi > 0 ? F0.fi : 0, so = fo > 0 ? F0.fo : 0, drag = null;
    const sv = document.createElementNS(SVGNS, 'svg');
    sv.setAttribute('aria-hidden', 'true'); sv.setAttribute('focusable', 'false');
    box.appendChild(sv);
    const mk = (tag, cls, at) => { const n = document.createElementNS(SVGNS, tag); if (cls) n.setAttribute('class', cls); Object.keys(at || {}).forEach(k => n.setAttribute(k, String(at[k]))); return n; };
    const secs = v => v.toFixed(1) + (Math.abs(v - 1) < 1e-9 ? ' second' : ' seconds');
    const said = () => box.setAttribute('aria-label', typeof w.fadeStripSaid === 'function' ? w.fadeStripSaid(fi, fo)
      : (w.fadeInSaid || 'Fade in') + ' ' + secs(fi) + ', ' + (w.fadeOutSaid || 'fade out') + ' ' + secs(fo) + '. ' + (w.fadeDrag || 'Drag a corner'));
    let waitT = 0, waits = 0;
    const peaks = (n, Wd) => {
      const L = FM.layerById(FM.scene, tid), m = L && FM.media && FM.media.get(L.id);
      if (!m) return null;
      if (!m.waveform) {
        if (!m._wfPending && FM.getWaveform) FM.getWaveform(m).catch(() => {});
        if (!waitT && waits < 120) waitT = setTimeout(() => { waitT = 0; waits++; if (box.isConnected && !drag) draw(); }, 250);
        return null;
      }
      const P = m.waveform, N = P.length, D = +m.duration;
      if (!N || !(D > 0)) return null;
      const t0 = Math.max(0, +L.trimStart || 0), span = FM.layerSourceAdvance ? FM.layerSourceAdvance(L, +L.duration || 0) : (+L.duration || 0);
      const a = Math.min(1, t0 / D), b = Math.max(a, Math.min(1, (t0 + (span > 0 ? span : 0)) / D));
      const out = new Array(n); let mx = 0;
      for (let i = 0; i < n; i++) {
        let f0 = a + (b - a) * ((2 + 4 * i) / Wd), f1 = a + (b - a) * ((6 + 4 * i) / Wd);
        if (L.reversed) { const g0 = a + b - f1; f1 = a + b - f0; f0 = g0; }
        const j0 = Math.max(0, Math.min(N - 1, Math.floor(f0 * N))), j1 = Math.min(N, Math.max(j0 + 1, Math.ceil(f1 * N)));
        let v = 0; for (let j = j0; j < j1; j++) if (P[j] > v) v = P[j];
        out[i] = v; if (v > mx) mx = v;
      }
      const k = mx > 0.02 ? 1 / mx : 0;
      return out.map(v => v * k);
    };
    function draw() {
      const Wd = box.clientWidth, H = box.clientHeight;
      if (!(Wd > 20 && H > 16)) return;
      sv.setAttribute('viewBox', '0 0 ' + Wd + ' ' + H); sv.setAttribute('width', String(Wd)); sv.setAttribute('height', String(H));
      while (sv.firstChild) sv.removeChild(sv.firstChild);
      const top = 7, bot = H - 7, yOf = g => bot - (bot - top) * g, xOf = t => t / dur * Wd;
      const gain = t => Math.max(0, Math.min(1, fi > 0 ? (t + li) / si : 1, fo > 0 ? (dur - t + lo) / so : 1));
      const ts = [0, dur, Math.min(fi, dur), Math.max(0, dur - fo)];
      const pts = Array.from(new Set(ts.map(t => Math.round(t * 1e6) / 1e6))).sort((p, q) => p - q).map(t => ({ x: xOf(t), y: yOf(gain(t)), full: gain(t) > 1 - 1e-9 }));
      let run = [];
      const shut = () => {
        if (run.length > 1) sv.appendChild(mk('polygon', 'sm-fr-z', { points: [[run[0].x, 0], [run[run.length - 1].x, 0]].concat(run.slice().reverse().map(p => [p.x, p.y])).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') }));
        run = [];
      };
      for (let i = 0; i < pts.length - 1; i++) {
        if (pts[i].full && pts[i + 1].full) { shut(); continue; }
        if (!run.length) run.push(pts[i]);
        run.push(pts[i + 1]);
      }
      shut();
      const n = Math.max(1, Math.floor((Wd - 2) / 4)), pk = peaks(n, Wd), mid = H / 2, hMax = 0.9 * (bot - top);
      const g0 = mk('g', 'sm-fr-w0'), g1 = mk('g', 'sm-fr-w1');
      for (let i = 0; i < n; i++) {
        const x = 3 + 4 * i;
        if (x + 2 > Wd) break;
        const h = Math.max(1, hMax * (pk ? pk[i] : 0)), h1 = Math.max(0.6, h * gain((x + 1) / Wd * dur));
        g0.appendChild(mk('rect', '', { x: x, y: (mid - h / 2).toFixed(1), width: 2, height: h.toFixed(1), rx: 1 }));
        g1.appendChild(mk('rect', '', { x: x, y: (mid - h1 / 2).toFixed(1), width: 2, height: h1.toFixed(1), rx: 1 }));
      }
      sv.append(g0, g1);
      sv.appendChild(mk('polyline', 'sm-fr-env', { points: pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') }));
      const ci = Math.min(fi, dur), co = Math.max(0, dur - fo);
      sv.appendChild(mk('circle', 'sm-fr-h' + (drag && drag.which === 'in' ? ' on' : ''), { cx: xOf(ci).toFixed(1), cy: yOf(gain(ci)).toFixed(1), r: 6 }));
      sv.appendChild(mk('circle', 'sm-fr-h' + (drag && drag.which === 'out' ? ' on' : ''), { cx: xOf(co).toFixed(1), cy: yOf(gain(co)).toFixed(1), r: 6 }));
    }
    const xAt = e => { const r = box.getBoundingClientRect(); return Math.max(0, Math.min(box.clientWidth, e.clientX - r.left - box.clientLeft)); };
    const live = () => {
      const row = box.parentElement, v = row && row.querySelector('.sm-stp[data-fade="' + drag.which + '"] > .sm-stp-v');
      if (v) v.textContent = (drag.which === 'in' ? fi : fo).toFixed(1) + ' s';
    };
    box.addEventListener('pointerdown', e => {
      if (e.button > 0 || drag) return;
      const Wd = box.clientWidth, x = xAt(e);
      if (!(Wd > 20)) return;
      const xi = Math.min(fi, dur) / dur * Wd, xo = Math.max(0, dur - fo) / dur * Wd, di = Math.abs(x - xi), dq = Math.abs(x - xo);
      if (Math.min(di, dq) > 22) return;
      e.preventDefault(); e.stopPropagation();
      const which = di < dq || (di === dq && x < Wd / 2) ? 'in' : 'out';
      try { box.setPointerCapture(e.pointerId); } catch (er) {}
      drag = { which: which, pid: e.pointerId, from: which === 'in' ? fi : fo, li: li, lo: lo, si: si, so: so, x: e.clientX, at: which === 'in' ? xi : xo, both: Math.abs(xo - xi) < 12 ? { in: xi, out: xo } : null, go: false };
      draw();
    });
    box.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pid) return;
      e.preventDefault();
      const dx = e.clientX - drag.x;
      if (!drag.go && Math.abs(dx) < 3) return;
      if (!drag.go && drag.both) { const w = dx < 0 ? 'in' : 'out'; drag.which = w; drag.from = w === 'in' ? fi : fo; drag.at = drag.both[w]; }
      drag.go = true;
      const t = Math.max(0, Math.min(box.clientWidth, drag.at + dx)) / box.clientWidth * dur;
      const most = o => Math.floor(Math.max(0, dur - o) * 10 + 1e-6) / 10;
      const n = drag.which === 'in' ? Math.max(0, Math.min(r1(t), most(fo))) : Math.max(0, Math.min(r1(dur - t), most(fi))), stay = (drag.which === 'in' ? dx > 0 : dx < 0) && n <= drag.from + 1e-9;
      if (drag.which === 'in') { fi = stay ? drag.from : n; li = stay ? drag.li : 0; si = stay ? drag.si : n; }
      else { fo = stay ? drag.from : n; lo = stay ? drag.lo : 0; so = stay ? drag.so : n; }
      draw(); said(); live();
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.pid)) return;
      const d = drag, v = d.which === 'in' ? fi : fo;
      const back = () => { drag = d; if (d.which === 'in') fi = d.from; else fo = d.from; li = d.li; lo = d.lo; si = d.si; so = d.so; live(); drag = null; draw(); said(); };
      if (!e || e.type !== 'pointerup') { back(); return; }
      drag = null;
      if (!(Math.abs(v - d.from) > 1e-9)) { back(); return; }
      Promise.resolve(S.cmd.fade(id, d.which, v)).then(ok => {
        if (ok || !box.isConnected || drag) return;
        const L = FM.layerById(FM.scene, tid), now = L ? FM.fadeHeard(L, d.which) : d.from;
        if (Math.abs(now - v) > 1e-9) { d.from = now; back(); }
      }).catch(() => {});
    };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    box.addEventListener('lostpointercapture', end);
    box.addEventListener('click', e => e.stopPropagation());
    said();
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); return; } if (!drag) draw(); });
      ro.observe(box);
    } else requestAnimationFrame(draw);
    return box;
  }
  function transitionRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id;
    if (!FM.layerById(FM.scene, id)) return;
    const cur = () => { const L = FM.layerById(FM.scene, id); return L && L.trIn ? L.trIn : null; };
    const types = [['none', w.trNone || 'None'], ['crossfade', w.trCrossfade || 'Crossfade'], ['dipblack', w.trDipBlack || 'Dip to black'], ['dipwhite', w.trDipWhite || 'Dip to white']];
    const now = cur() ? cur().type : 'none';
    if (!types.some(t => t[0] === now)) types.push([now, (w.trNames || {})[now] || w.transition || 'Transition']);
    types.forEach(t => put(run, { id: 'tr-' + t[0], label: t[1], icon: null, pressed: now === t[0], run: () => S.cmd.transition(id, t[0]) }));
    if (cur() && trExtras()) {
      put(run, el('div', 'sm-quiet sm-fade-l', (w.trLength || 'Length') + ' ' + cur().d.toFixed(1) + ' s'));
      put(run, Object.assign({ id: 'trMinus', title: w.trShorter || 'Shorter by 0.1 s', run: () => { const c = cur(); if (c) S.cmd.transition(id, c.type, c.d - 0.1); } }, stepFace(-1)));
      put(run, Object.assign({ id: 'trPlus', title: w.trLonger || 'Longer by 0.1 s', run: () => { const c = cur(); if (c) S.cmd.transition(id, c.type, c.d + 0.1); } }, stepFace(1)));
      put(run, { id: 'trAll', label: w.trEvery || 'On every cut', icon: null, run: () => S.cmd.transitionAll(id) });
    }
  }
  const TR_S = 2.4, TR_FROM = 0.2, TR_TO = 0.62, TR_ARROW = '<svg viewBox="0 0 24 24" class="sm-ico" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M12.5 6.5L18 12l-5.5 5.5"/></svg>';
  let trBox = null, trCut = '', trTop = 0, trHold = '', trFocus = '', trRun = null, trWant = null, trWired = false, trTurned = 0;
  function trJoin(id) { const S = FM.spine, R = id && S && S.joinInto && FM.scene ? S.read(FM.scene) : null; return R ? S.joinInto(R, id) : null; }
  const trSheetUp = () => { const n = document.getElementById('inspector-panel'); return panelKind === 'trans' && !!(n && n.classList.contains('open')); };
  function trWire() {
    if (trWired) return;
    trWired = true;
    document.addEventListener('scroll', e => { const n = e.target; if (trBox && trBox.isConnected && n && n.nodeType === 1 && n.contains(trBox)) { trTop = n.scrollTop; trLit(); } }, { capture: true, passive: true });
    document.addEventListener('focusin', e => { const n = e.target; if (n && n.closest && n.closest('#inspector .sm-trs')) trFocus = n.dataset.tool ? '[data-tool="' + n.dataset.tool + '"]' : n.dataset.group ? '.sm-trc-b[data-group="' + n.dataset.group + '"]' : ''; });
  }
  function trKinds(id) {
    const w = W(), names = w.trNames || {}, groups = w.trGroups || {}, L = FM.layerById(FM.scene, id), now = L && L.trIn ? L.trIn.type : 'none';
    trWire();
    if (!trBox) {
      trBox = el('div', 'sm-trk');
      FM.TR_KINDS.forEach((g, i) => {
        const sec = el('div', 'sm-trk-g'), h = el('div', 'sm-trk-h'), grid = el('div', 'sm-trk-r'), ids = i ? g[1] : ['none'].concat(g[1]);
        sec.dataset.group = g[0]; sec.setAttribute('role', 'group'); sec.setAttribute('aria-label', groups[g[0]] || g[0]); h.setAttribute('aria-hidden', 'true');
        h.append(el('span', '', groups[g[0]] || g[0]), el('span', 'sm-trk-n', String(g[1].length)));
        ids.forEach(k => {
          const b = tool({ id: 'tr-' + k, cls: 'sm-tool sm-tr-tile', label: names[k] || k, icon: null, pressed: false, run: () => trPick(k) }), p = el('span', 'sm-tr-pic');
          p.dataset.kind = k; p.setAttribute('aria-hidden', 'true'); p.appendChild(document.createElement('canvas')); b.insertBefore(p, b.firstChild); grid.appendChild(b);
        });
        sec.append(h, grid); trBox.appendChild(sec);
      });
      ['pointerdown', 'wheel'].forEach(t => trBox.addEventListener(t, () => { trHold = ''; }, { passive: true }));
      trMove(trBox);
    }
    const fresh = trCut !== id || trBox._cut !== id;
    trBox._cut = trCut = id; if (fresh) { trTop = 0; trHold = ''; trFocus = ''; }
    trBox.querySelectorAll('.sm-tr-tile').forEach(b => { const on = String(b.dataset.tool === 'tr-' + now); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    return fresh;
  }
  function trMove(box, paint) {
    const n = Math.round(80 * Math.min(2, window.devicePixelRatio || 1)), calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, B = document.body.classList;
    const all = Array.from(box.querySelectorAll('.sm-tr-pic > canvas')), shots = paint ? null : FM.trShots(n, n), seen = new Set(window.IntersectionObserver ? [] : all);
    const draw = (cv, p) => {
      if (cv._p === p) return; cv._p = p;
      const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n);
      if (paint) paint(c, cv, p, n); else FM.trPaint(c, cv.parentNode.dataset.kind, p, shots[0], shots[1], n, n, true, cv._on);
    };
    const on48 = v => Math.round(Math.max(0, v) * 48) / 48, at = (now, cv) => { const u = (now / 1000 / TR_S + cv._i * 0.041) % 1, p = (u - TR_FROM) / (TR_TO - TR_FROM); return calm.matches ? 0.5 : on48(cv._on && p > 1 ? 1 + (u - TR_TO) / (1 - TR_TO) : Math.min(1, p)); };
    const shakes = paint ? [] : FM.TR_KINDS[0][1], real = { d: TR_S * (TR_TO - TR_FROM), after: TR_S * (1 - TR_TO) };
    all.forEach((cv, i) => { cv.width = cv.height = n; cv._i = i; cv._on = shakes.indexOf(cv.parentNode.dataset.kind) < 0 ? null : real; draw(cv, calm.matches ? 0.5 : 0); });
    if (window.IntersectionObserver) {
      const cb = es => { es.forEach(e => { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }); if (seen.size && box._go) box._go(); };
      let io; try { io = new IntersectionObserver(cb, { root: document }); } catch (e) { io = new IntersectionObserver(cb); }
      all.forEach(cv => io.observe(cv));
    }
    let on = false, last = 0;
    const step = now => {
      if (!box.isConnected || !seen.size) { on = false; return; }
      if (calm.matches) { on = false; all.forEach(cv => draw(cv, 0.5)); return; }
      requestAnimationFrame(step);
      if (now - last < 38 || document.hidden || B.contains('fm-playing') || B.contains('fm-moving')) return;
      last = now; seen.forEach(cv => draw(cv, at(now, cv)));
    };
    box._go = () => { if (!on) { on = true; requestAnimationFrame(step); } };
    box._show = () => all.forEach(cv => { const p = cv._p; cv._p = undefined; draw(cv, calm.matches ? 0.5 : p || 0); });
  }
  function trChips() {
    const w = W(), r = el('div', 'sm-trc');
    r.setAttribute('role', 'group'); r.setAttribute('aria-label', w.trKinds || 'Kinds of transition');
    FM.TR_KINDS.forEach(g => {
      const b = el('button', 'sm-trc-b', (w.trGroups || {})[g[0]] || g[0]); b.type = 'button'; b.dataset.group = g[0];
      b.addEventListener('click', e => {
        e.stopPropagation();
        const sec = trBox && trBox.querySelector('.sm-trk-g[data-group="' + g[0] + '"]'), sc = sec && tfxScroller(trBox); if (!sc) return;
        trHold = g[0]; trLit();
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        sc.scrollTo({ top: sc.scrollTop + sec.getBoundingClientRect().top - r.getBoundingClientRect().bottom, behavior: calm ? 'auto' : 'smooth' });
      });
      r.appendChild(b);
    });
    return (trBox._chips = r);
  }
  function rowTo(r, b, lead) {
    if (!(r.scrollWidth > r.clientWidth)) return;
    const q = b.getBoundingClientRect(), x = q.left - r.getBoundingClientRect().left + r.scrollLeft, w = r.clientWidth;
    if (x - lead < r.scrollLeft) r.scrollLeft = b === r.querySelector('.sm-trc-b[data-group]:not([hidden])') ? 0 : x - lead; else if (x + q.width + 16 > r.scrollLeft + w) r.scrollLeft = x + q.width + 16 - w;
  }
  function trLit() {
    const r = trBox && trBox.isConnected ? trBox._chips : null; if (!r) return;
    let key = trHold;
    if (!key) { const line = r.getBoundingClientRect().bottom + 40; key = FM.TR_KINDS[0][0]; trBox.querySelectorAll('.sm-trk-g').forEach(s => { if (s.getBoundingClientRect().top <= line) key = s.dataset.group; }); }
    r.querySelectorAll('.sm-trc-b').forEach(b => {
      const on = b.dataset.group === key; if (on === (b.getAttribute('aria-current') === 'true')) return;
      if (on) { b.setAttribute('aria-current', 'true'); rowTo(r, b, 16); } else b.removeAttribute('aria-current');
    });
  }
  function trSettle(fresh) {
    const put = () => {
      const sc = trBox && trBox.isConnected ? tfxScroller(trBox) : null; if (!sc) return;
      if (fresh) { const on = trBox.querySelector('.sm-tr-tile[aria-pressed="true"]'); if (on) trTop = Math.max(0, sc.scrollTop + on.getBoundingClientRect().top - trBox._chips.getBoundingClientRect().bottom - 40); }
      if (Math.abs(sc.scrollTop - trTop) > 0.5) sc.scrollTop = trTop;
      trLit();
    };
    put(); requestAnimationFrame(put); if (trBox._go) trBox._go();
  }
  function trPick(k) {
    const id = trBox && trBox._cut, me = trWant = {}; if (!id || !FM.layerById(FM.scene, id)) return;
    const has = () => { const L = FM.layerById(FM.scene, id); return !!L && (L.trIn ? L.trIn.type : 'none') === k; }, play = () => { if (trWant === me && k !== 'none' && has()) trPlay(id); };
    if (has()) { play(); return; }
    const done = FM.spine.cmd.transition(id, k);
    if (has()) play(); else Promise.resolve(done).then(play, () => {});
  }
  function trPlay(id) {
    const inc = FM.layerById(FM.scene, id), out = inc && inc.trIn && FM.transitionOutOf ? FM.transitionOutOf(FM.scene, inc) : null; if (!out || !FM.setTime || !FM.requestPlay) return;
    const d = FM.transitionDEff(inc.trIn, out, inc), h = d / 2 + 0.3, e = inc.start + h + (FM.transitionAfter ? FM.transitionAfter(inc.trIn.type, d, inc, out) : 0), a = Math.max(0, inc.start - h), z = Math.min((+FM.scene.project.duration || e) - 0.05, e);
    playPart(a, z);
  }
  function playPart(a, z) {
    if (!FM.setTime || !FM.requestPlay || !(z > a)) return;
    const me = trRun = {};
    if (FM.playing) FM.pause();
    FM.setTime(a);
    let on = false, asked = false;
    const back = () => { asked = true; }; Promise.resolve(FM.requestPlay()).then(back, back);
    const watch = () => {
      if (trRun !== me) return;
      if (FM.playing) on = true; else if (on || asked) { trRun = null; return; }
      if (on && (FM.time >= z || FM.time < a - 0.05)) { trRun = null; if (FM.playing) FM.pause(); return; }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }
  function trFoot(id) {
    const w = W(), S = FM.spine, cur = () => { const L = FM.layerById(FM.scene, id); return L && L.trIn ? L.trIn : null; };
    if (!cur() || !trExtras()) return null;
    const foot = el('div', 'sm-trf'), stp = el('div', 'sm-stp'), v = el('span', 'sm-stp-v'), name = w.trLength || 'Length', set = d => { const c = cur(); if (c) S.cmd.transition(id, c.type, d); };
    const say = d => { const s = d.toFixed(1) + ' s'; v.textContent = s; v.setAttribute('aria-valuenow', d.toFixed(1)); v.setAttribute('aria-valuetext', s); };
    v.tabIndex = 0; v.dataset.tool = 'trLen'; v.setAttribute('role', 'slider'); v.setAttribute('aria-label', name); v.setAttribute('aria-valuemin', String(FM.TR_MIN)); v.setAttribute('aria-valuemax', String(FM.TR_MAX)); say(cur().d);
    let g = null;
    const fit = d => Math.round(Math.max(FM.TR_MIN, Math.min(FM.TR_MAX, d)) * 10) / 10;
    v.addEventListener('pointerdown', e => { if (e.button || !cur()) return; e.stopPropagation(); g = { id: e.pointerId, x: e.clientX, d0: cur().d, d: cur().d }; try { v.setPointerCapture(e.pointerId); } catch (_) {} });
    v.addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; const d = fit(g.d0 + (e.clientX - g.x) / 80); if (d !== g.d) { g.d = d; say(d); } });
    const end = ok => e => { if (!g || e.pointerId !== g.id) return; const q = g; g = null; if (ok && q.d !== q.d0) set(q.d); else say(q.d0); };
    v.addEventListener('pointerup', end(true)); v.addEventListener('pointercancel', end(false));
    v.addEventListener('keydown', e => { const by = /^Arrow(Right|Up)$/.test(e.key) ? 0.1 : /^Arrow(Left|Down)$/.test(e.key) ? -0.1 : 0; if (!by) return; e.preventDefault(); e.stopPropagation(); if (cur()) set(cur().d + by); });
    stp.setAttribute('role', 'group'); stp.setAttribute('aria-label', name + ' ' + v.textContent);
    stp.append(tool(Object.assign({ id: 'trMinus', title: w.trShorter || 'Shorter by 0.1 s', run: () => { if (cur()) set(cur().d - 0.1); } }, stepFace(-1))), v,
      tool(Object.assign({ id: 'trPlus', title: w.trLonger || 'Longer by 0.1 s', run: () => { if (cur()) set(cur().d + 0.1); } }, stepFace(1))));
    foot.append(el('div', 'sm-trf-l', name), stp, tool({ id: 'trAll', label: w.trEvery || 'On every cut', icon: null, run: () => S.cmd.transitionAll(id) }));
    return foot;
  }
  function transSheet(root) {
    const w = W(), S = FM.spine, R = S.read(FM.scene), id = trCut, j = S.joinInto(R, id), word = i => S.itemWord(FM.layerById(FM.scene, i), R);
    const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected, keep = trFocus, fresh = trKinds(id);
    const box = el('div', 'sm-trs'), head = el('div', 'sm-trs-head'), back = panelBack(), of = el('div', 'sm-trs-s'), arrow = el('span', 'sm-trs-a'), foot = trFoot(id);
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.transition || 'Transition');
    back.title = w.backClip || 'Back to the clip’s tools'; back.setAttribute('aria-label', back.title);
    arrow.innerHTML = TR_ARROW;
    if (j) of.append(el('span', '', word(j.out)), arrow, el('span', '', word(j.inc)));
    head.append(back, el('div', 'sm-trs-t', w.transition || 'Transition'), of);
    box.append(head, trChips(), trBox); if (foot) box.appendChild(foot);
    root.appendChild(box);
    trSettle(fresh);
    if (lost && keep && !fresh) { const n = box.querySelector(keep); if (n) n.focus({ preventScroll: true }); }
  }
  function trPlace() {
    const sheet = lookOn() && phone.matches, id = trCut;
    if (panelFor && panelKind === 'trans' && (!sheet || !trJoin(id))) {
      const own = panelFor, go = !sheet && !!trJoin(id) && (trSheetUp() || Date.now() - trTurned < 1500);
      dropPanel(); if (go) FM.simpleTools.openSub('transition', id, null, own !== id ? own : null);
      return true;
    }
    if (sheet && subFor && subFor.key === 'transition' && trJoin(subFor.id)) { FM.simpleTools.openTrans(subFor.id, subFor.of); return true; }
    return false;
  }
  const SUBS = {
    clips:      { fill: clipsRow,      opener: () => 'clips',    word: 'clips' },
    sound:      { fill: soundRow,      opener: () => 'sound',    word: 'sound' },
    captions:   { fill: captionsRow,   opener: () => 'captions', word: 'captions' },
    caplooks:   { fill: capLooksFill,  opener: () => 'capLooks', word: 'capLooksRow' },
    text:       { fill: textRow,       opener: () => 'text',     word: 'text' },
    titlelooks: { fill: titleLooksFill, opener: () => 'titleLooks', word: 'titleLooksRow' },
    overlay:    { fill: overlayRow,    opener: () => 'overlay',  word: 'overlay' },
    yourmedia:  { fill: yourMediaFill, opener: () => 'yourMedia', word: 'yourMedia' },
    effects:    { fill: fxFill,        opener: s => s.id ? 'change' : 'effects', back: 'fxBack', word: 'effects' },
    itemfx:     { fill: itemFxFill,    opener: () => 'addfx',    back: 'fxBack', word: 'addEffect' },
    speed:      { fill: speedRow,      opener: () => 'speed',    word: 'speed' },
    volume:     { fill: volumeRow,     opener: () => 'volume',   word: 'volume' },
    opacity:    { fill: opacityRow,    opener: () => 'opacity',  word: 'opacity' },
    transform:  { fill: transformRow,  opener: () => 'transform', word: 'transform' },
    soundstyles: { fill: soundStylesRow, opener: () => 'soundStyles', word: 'soundStyles' },
    slide:      { fill: slideRow,      opener: () => 'slide',    word: 'slide' },
    fade:       { fill: fadeRow,       opener: () => 'fade',     word: 'fade' },
    transition: { fill: transitionRow, opener: () => 'transition', word: 'transition' },
    strength:   { fill: strengthRow,   opener: () => 'strength', word: 'strength' },
    sos:        { fill: sosRow,        opener: () => 'sos',      word: 'sosRow' }
  };
  function backTool(id, key, word) { return tool({ id: id, key: key, cls: 'sm-tool sm-back', label: word || '', icon: 'back', title: W().back || 'Back', run: () => FM.simpleTools.back() }); }
  const BACK_WORDS = new Set(['captions', 'sound']);
  function backWord(k) { return (FM.newLook && FM.newLook.on && FM.newLook.on() && BACK_WORDS.has(k)) ? (W()[SUBS[k].word] || '') : ''; }
  function stepFace(sign) { return (FM.newLook && FM.newLook.on && FM.newLook.on()) ? { label: '', icon: sign > 0 ? 'plus' : 'minus' } : { label: sign > 0 ? '+' : '−', icon: null }; }
  function itemBack() { return tool({ id: 'itemBack', cls: 'sm-back', label: '', icon: 'back', title: W().backItem || 'Back · nothing selected', run: () => FM.simpleTools.back() }); }
  function panelBack() {
    const b = el('button', 'sm-pback'); b.type = 'button'; b.innerHTML = svg('back');
    b.title = W().back || 'Back'; b.setAttribute('aria-label', b.title);
    b.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.back(); });
    return b;
  }
  function pbackSync(mode) {
    const title = document.querySelector('#inspector-panel > .panel-title');
    const b = title && title.querySelector(':scope > .sm-pback');
    const want = !!title && isSimple() && !phone.matches && mode === 'panel' && (panelKind === 'more' || extrasUp());
    if (want && !b) title.insertBefore(panelBack(), title.firstChild);
    else if (!want && b) b.remove();
  }
  function hintSync() {
    const h = bar && bar.querySelector(':scope > .sm-hint');
    if (h) h.remove();
  }
  let sheetArmAt = -1e9, shutArmAt = -1e9, sheetPressAt = -1e9, sheetOn = false, sheetOff = 0;
  const SHEET_EV = ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'click'];
  const SHEET_OPT = { capture: true, passive: false };
  function sheetListen(on) {
    if (on === sheetOn) return;
    sheetOn = on;
    SHEET_EV.forEach(t => { if (on) window.addEventListener(t, sheetGuard, SHEET_OPT); else window.removeEventListener(t, sheetGuard, SHEET_OPT); });
  }
  function armSheet() {
    if (!isSimple()) return;
    notesOff();
    sheetArmAt = performance.now(); sheetListen(true);
    clearTimeout(sheetOff); sheetOff = setTimeout(() => sheetListen(false), 500);
  }
  function armShut() {
    if (!isSimple() || !phone.matches) return;
    shutArmAt = performance.now(); sheetListen(true);
    clearTimeout(sheetOff); sheetOff = setTimeout(() => sheetListen(false), 500);
  }
  function sheetGuard(e) {
    if (!e.isTrusted) return;
    const now = performance.now(), t = e.target && e.target.nodeType === 1 ? e.target : null;
    const under = ids => !!t && ids.some(id => { const s = document.getElementById(id); return s && s.contains(t); });
    if ((now - sheetArmAt <= 450 && under(['inspector-panel', 'add-sheet'])) || (now - shutArmAt <= 450 && under(['timeline-panel']))) { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }
  }
  function linkSync() {
    const b = document.getElementById('btn-sm-link');
    if (!b || !FM.spine || !FM.spine.linkMode) return;
    const w = W(), on = FM.spine.linkMode(), p = on ? 'true' : 'false', t = on ? (w.linkTitle || 'Link') : (w.linkOffTitle || 'Link'), name = w.link || 'Link';
    if (b.getAttribute('aria-pressed') !== p) b.setAttribute('aria-pressed', p);
    if (b.title !== t) b.title = t;
    if (b.getAttribute('aria-label') !== name) b.setAttribute('aria-label', name);
  }
  const EXPORT_Q = 0.18;
  const EXPORT_KEY = 'fm.sm.export';
  let expP = 0, expFps = 0, expUp = false, expFpsOwn = true, expCustom = 0, posterAt = NaN, posterCv = null;
  const EXP_FMTS = ['video', 'gif', 'picture', 'sound'], EXP_SZ = ['best', 'bal', 'small'], EXP_SZQ = { best: EXPORT_Q, bal: 0.1, small: 0.05 };
  const EXP_GIF_RATES = [15, 30, 50], EXP_GIF_HI = 50;
  let expFmt = 'video', expSz = 'best', expSnd = 'best', expGif = 0;
  const lookOn = () => !!(FM.newLook && FM.newLook.on && FM.newLook.on()) && document.documentElement.hasAttribute('data-theme');
  const expKind = () => lookOn() ? expFmt : 'video';
  const expQ = () => lookOn() ? EXP_SZQ[expSz] : EXPORT_Q;
  const exportUp = () => {
    if (panelFor !== PROJECT || panelKind !== 'export' || (FM.selectionIds ? FM.selectionIds() : []).length) return false;
    if (!phone.matches) return true;
    const s = document.getElementById('inspector-panel');
    return !!(s && s.classList.contains('open'));
  };
  const exportBtn = () => ['m-export', 'btn-export'].map(id => document.getElementById(id)).find(b => b && b.getClientRects().length) || null;
  const expShort = () => { const P = FM.scene.project || {}; return Math.min(+P.width || 0, +P.height || 0); };
  function exportRungs() {
    const short = expShort(), out = [720, 1080, 2160];
    if (short > 0 && out.indexOf(short) < 0) out.push(short);
    return out.sort((a, b) => a - b);
  }
  const EXP_RATES = [30, 60, 120], EXP_FPS_LO = 1, EXP_FPS_HI = 120;
  const expRound = f => Math.round(f * 100) / 100;
  const expIsRate = f => EXP_RATES.some(r => Math.abs(r - f) < 1e-6);
  const expFpsOk = f => typeof f === 'number' && isFinite(f) && f >= EXP_FPS_LO && f <= EXP_FPS_HI;
  const expPf = () => { const f = expRound(+(FM.scene.project || {}).fps || 30); return expFpsOk(f) ? f : 30; };
  function exportEnd() {
    const P = FM.scene.project || {}, R = FM.spine.read(FM.scene), cards = R.trackEnd > 0 ? FM.spine.overrun(R).ends.map(l => (+l.start || 0) + (+l.duration || 0)) : [];
    return R.trackEnd > 0 ? Math.max.apply(null, [R.trackEnd].concat(cards)) : (+P.duration || 0);
  }
  function exportBytes(p, fps, len, q) {
    const P = FM.scene.project || {}, s = p / expShort();
    const br = Math.min(80e6, Math.round((+P.width || 0) * s * (+P.height || 0) * s * fps * (q || expQ())));
    const snd = (FM.projectHasAudio && FM.projectHasAudio()) ? 160e3 : 0;
    return (br + snd) * Math.max(0, len) / 8;
  }
  const expOf = () => expShort() + ' at ' + expPf();
  function exportInit() {
    let mem = null;
    try { mem = JSON.parse(localStorage.getItem(EXPORT_KEY) || 'null'); } catch (e) { mem = null; }
    const rungs = exportRungs(), pf = expPf(), short = expShort(), same = !!mem && mem.of === expOf();
    const own = Math.max.apply(null, rungs.filter(p => p <= short));
    expP = (same && rungs.indexOf(+mem.p) >= 0 && (+mem.p <= short || mem.up === true)) ? +mem.p : own;
    expUp = expP > short;
    const mf = same ? expRound(+mem.fps) : NaN;
    expFpsOwn = !expFpsOk(mf);
    expFps = expFpsOwn ? pf : mf;
    expCustom = !expIsRate(expFps) ? expFps : (!expIsRate(pf) ? pf : 0);
    expFmt = mem && EXP_FMTS.indexOf(mem.fmt) >= 0 ? mem.fmt : 'video';
    expSz = mem && EXP_SZ.indexOf(mem.sz) >= 0 ? mem.sz : 'best';
    expSnd = mem && (mem.snd === 'best' || mem.snd === 'small') ? mem.snd : 'best';
    const mg = same ? expRound(+mem.gfps) : NaN;
    expGif = expFpsOk(mg) && mg <= EXP_GIF_HI ? mg : 0;
  }
  function gifRates() {
    const pf = expPf(), out = EXP_GIF_RATES.slice();
    if (pf <= EXP_GIF_HI && !out.some(r => Math.abs(r - pf) < 1e-6)) out.push(pf);
    return out.sort((a, b) => a - b);
  }
  const gifRate = () => (expGif && gifRates().some(r => Math.abs(r - expGif) < 1e-6)) ? expGif : Math.min(EXP_GIF_HI, expPf());
  function gifDims() {
    const P = FM.scene.project || {}, L = Math.max(+P.width || 0, +P.height || 0), k = L > 640 ? 640 / L : 1;
    return [Math.max(1, Math.round((+P.width || 0) * k)), Math.max(1, Math.round((+P.height || 0) * k))];
  }
  function picDims() {
    const P = FM.scene.project || {}, w = +P.width || 0, h = +P.height || 0;
    let s = expP / expShort();
    if (w * h * s * s > 64e6) s = Math.sqrt(64e6 / (w * h));
    return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
  }
  const soundBytes = (m4a, len) => m4a ? 160e3 * Math.max(0, len) / 8 : 44 + 48000 * 2 * 2 * Math.max(0, len);
  function exportCheck() {
    if (exportRungs().indexOf(expP) < 0 || !expFpsOk(expFps) || (expFpsOwn && Math.abs(expFps - expPf()) > 1e-6) || (expP > expShort() && !expUp)) exportInit();
  }
  function exportKeep() { try { localStorage.setItem(EXPORT_KEY, JSON.stringify({ p: expP, fps: expFpsOwn ? 0 : expFps, up: expP > expShort(), of: expOf(), fmt: expFmt, sz: expSz, snd: expSnd, gfps: expGif })); } catch (e) {} }
  function exportAt() {
    const P = FM.scene.project || {}, t0 = FM._endInstantTime ? FM._endInstantTime(FM.scene, FM.time || 0) : (FM.time || 0);
    return Math.max(0, Math.min(t0, exportEnd() - 1 / (+P.fps || 30)));
  }
  function exportPoster() {
    const P = FM.scene.project || {}, t = exportAt();
    const at = [FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : '', P.width, P.height, t].join('|');
    if (posterCv && posterAt === at && !posterLate) return posterCv;
    const c = posterCv || el('canvas', 'sm-exp-pic');
    c.setAttribute('aria-hidden', 'true');
    posterCv = c; posterAt = at;
    if (!(P.width > 0) || !(P.height > 0)) return c;
    const k = Math.min(260 / P.width, 144 / P.height);
    c.width = Math.max(1, Math.round(P.width * k)); c.height = Math.max(1, Math.round(P.height * k));
    const g = c.getContext('2d');
    if (!g || !FM.renderScene) return c;
    const isoWas = FM.isolate, pvWas = FM._fxPreview, cmpWas = FM._fxCompare, held = (FM.scene.layers || []).filter(l => l && l._cropEditing);
    FM.isolate = null; FM._fxPreview = null; FM._fxCompare = null; held.forEach(l => { l._cropEditing = false; });
    try { g.clearRect(0, 0, c.width, c.height); FM.renderScene(g, FM.scene, t); }
    catch (e) { try { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); } catch (x) {} }
    finally { FM.isolate = isoWas; FM._fxPreview = pvWas; FM._fxCompare = cmpWas; held.forEach(l => { l._cropEditing = true; }); }
    posterLate = posterWaits();
    if (posterLate && posterTries < 25 && !posterT) posterT = setTimeout(posterMoved, 200);
    return c;
  }
  let posterLate = false, posterTries = 0;
  function posterWaits() {
    const t = exportAt();
    return (FM.scene.layers || []).some(l => {
      if (!l || l.type !== 'video' || l.visible === false || !FM.media || FM.layerLocalTime(l, t) == null) return false;
      const m = FM.media.get(l.id);
      return !!(m && m.el && !m.undecodable && m.el.seeking === true);
    });
  }
  let posterT = 0, posterSeen = -1;
  function posterMoved() {
    posterT = 0;
    if (!isSimple() || !exportUp()) { posterSeen = -1; posterTries = 0; return; }
    const t = FM.time || 0;
    if (FM.playing || t !== posterSeen) { posterSeen = t; posterTries = 0; posterT = setTimeout(posterMoved, 200); return; }
    if (posterTries < 25 && posterWaits()) { posterTries++; posterT = setTimeout(posterMoved, 200); return; }
    posterSeen = -1; exportPoster();
  }
  function exportSizeText() {
    const w = W(), k = expKind();
    if (k === 'gif') { const d = gifDims(); return typeof w.exportGifSize === 'function' ? w.exportGifSize(d[0], d[1]) : d[0] + ' × ' + d[1] + ', on a loop'; }
    if (k === 'picture') { const d = picDims(); return typeof w.exportPicSize === 'function' ? w.exportPicSize(d[0], d[1]) : d[0] + ' × ' + d[1] + ' · PNG'; }
    const s = expMB(k === 'sound' ? soundBytes(expSnd === 'small', exportEnd()) : exportBytes(expP, expFps, exportEnd()));
    return typeof w.exportSize === 'function' ? w.exportSize(s) : 'About ' + s;
  }
  function expMB(bytes) {
    const n = bytes / 1e6;
    return !(n > 0) ? '0 KB' : n < 1 ? Math.max(1, Math.round(n * 1000)) + ' KB' : (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + ' MB';
  }
  const expSzName = k => { const w = W(); return k === 'best' ? (w.exportBest || 'Best') : k === 'bal' ? (w.exportBalanced || 'Balanced') : (w.exportSmallest || 'Smallest'); };
  function exportSizeNow(box) {
    const sz = box.querySelector('.sm-exp-size'), all = box.querySelector('.sm-exp-sizes'), scr = box === expScr, k = expKind();
    if (sz && !scr) sz.textContent = exportSizeText();
    else if (sz) {
      const m = k === 'gif' || k === 'picture' ? null : /^(\D*)(.*)$/.exec(exportSizeText());
      sz.textContent = '';
      if (m) sz.append(m[1], el('b', '', m[2]));
    }
    if (all) exportSizes(box, all);
    const dm = box.querySelector('.sm-exp-dim'); if (dm) dm.textContent = expDim();
    if (scr && FM._px1.changed) FM._px1.changed();
  }
  function rateFace(b, n, unit) {
    const f = el('span', 'sm-exp-n', n + ' ');
    f.appendChild(el('small', 'sm-exp-u', unit));
    b.textContent = ''; b.appendChild(f);
  }
  function exportSeg(box, key, label, list, cur, name, pick, o) {
    o = o || {};
    const row = el('div', 'sm-exp-row'); row.dataset.row = key;
    const lab = el('span', 'sm-exp-l', label);
    if (o.unit && !lookOn()) lab.appendChild(el('span', 'sm-exp-unit', o.unit));
    row.appendChild(lab);
    const seg = el('div', 'sm-exp-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', label);
    const same = (a, c) => typeof a === 'number' && typeof c === 'number' ? Math.abs(a - c) < 1e-6 : a === c;
    list.forEach(v => {
      const b = el('button', 'sm-exp-b', name(v)); b.type = 'button'; b.dataset.exp = key + '-' + v;
      if (o.unit && lookOn()) rateFace(b, name(v), o.unit);
      const own = o.own != null && same(v, o.own);
      if (own) b.classList.add('sm-exp-own');
      if (o.spoken) { const s = o.spoken(v, own); b.setAttribute('aria-label', s); b.title = s; }
      b.setAttribute('aria-pressed', same(v, cur) ? 'true' : 'false');
      b.addEventListener('click', e => {
        e.stopPropagation();
        pick(v); exportKeep();
        seg.querySelectorAll('.sm-exp-b').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        exportSizeNow(box);
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    box.appendChild(row);
  }
  function exportFpsRow(box) {
    const w = W(), fpsName = f => typeof w.exportFps === 'function' ? w.exportFps(f) : expRound(f) + ' fps';
    const row = el('div', 'sm-exp-row'); row.dataset.row = 'fps';
    const lab = el('span', 'sm-exp-l', w.exportSmooth || 'Smoothness');
    const unit = w.exportFpsUnit || 'fps';
    if (!lookOn()) lab.appendChild(el('span', 'sm-exp-unit', unit));
    row.appendChild(lab);
    const seg = el('div', 'sm-exp-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', w.exportSmooth || 'Smoothness');
    const pick = (f, focus) => {
      expFps = f; expFpsOwn = false; exportKeep();
      const live = seg.isConnected ? null : expScr || document.querySelector('#inspector > .sm-exp');
      if (live) { exportRows(live); exportSizeNow(live); const k = focus && live.querySelector('[data-exp="' + focus + '"]'); if (k) k.focus({ preventScroll: true }); return; }
      paint(focus);
      exportSizeNow(box);
    };
    const ask = () => {
      if (!FM.ask) return;
      FM.ask({ title: w.exportFpsAsk || 'Frames a second', message: w.exportFpsHint || 'From 1 to 120', ok: w.exportFpsSet || 'Set',
        input: { value: String(expRound(expCustom || expFps)), inputmode: 'numeric' } }).then(ans => {
        if (ans == null) return;
        const n = Math.round(parseFloat(String(ans)));
        if (!expFpsOk(n)) { expSay(w.exportFpsBad || 'Type a number from 1 to 120'); return; }
        if (!expIsRate(n)) expCustom = n;
        pick(n, expIsRate(n) ? 'fps-' + n : 'fps-custom');
      });
    };
    function paint(focus) {
      const pf = expPf(), a = document.activeElement, keep = focus || (a && seg.contains(a) ? a.dataset.exp : '');
      seg.textContent = '';
      EXP_RATES.forEach(f => {
        const b = el('button', 'sm-exp-b', String(f)); b.type = 'button'; b.dataset.exp = 'fps-' + f;
        if (lookOn()) rateFace(b, String(f), unit);
        const own = Math.abs(f - pf) < 1e-6, said = fpsName(f) + (own ? ', ' + (w.exportFpsOwn || 'the project’s own') : '');
        if (own) b.classList.add('sm-exp-own');
        b.setAttribute('aria-label', said); b.title = said;
        b.setAttribute('aria-pressed', Math.abs(f - expFps) < 1e-6 ? 'true' : 'false');
        b.addEventListener('click', e => { e.stopPropagation(); pick(f); });
        seg.appendChild(b);
      });
      const on = !expIsRate(expFps), own = expCustom > 0 && Math.abs(expCustom - pf) < 1e-6;
      const c = el('button', 'sm-exp-b sm-exp-custom', expCustom ? String(expRound(expCustom)) : (w.exportCustom || 'Custom')); c.type = 'button'; c.dataset.exp = 'fps-custom';
      if (expCustom && lookOn()) rateFace(c, String(expRound(expCustom)), unit);
      if (own) c.classList.add('sm-exp-own');
      const said = expCustom ? fpsName(expCustom) + ', ' + (own ? (w.exportFpsOwn || 'the project’s own') : (w.exportCustomSaid || 'your own rate')) : (w.exportCustomTitle || 'Custom: type a rate');
      c.setAttribute('aria-label', said); c.title = said;
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      c.addEventListener('click', e => { e.stopPropagation(); if (expCustom && !on) pick(expCustom); else ask(); });
      seg.appendChild(c);
      if (keep) { const k = seg.querySelector('.sm-exp-b[data-exp="' + keep + '"]'); if (k) k.focus({ preventScroll: true }); }
    }
    paint('');
    row.appendChild(seg);
    box.appendChild(row);
  }
  function exportGo() {
    const w = W(), short = expShort(), to = exportEnd();
    if (!(FM.scene.layers || []).length || !(to > 0)) { expSay(w.exportEmpty || 'Add a clip first, then export it'); return; }
    if (!(short > 0) || !FM.exportSimple) return;
    exportCheck();
    const k = expKind();
    const o = k === 'gif' ? { fmt: 'gif', scale: 1, fps: gifRate(), from: 0, to: to }
      : k === 'picture' ? { fmt: 'frame', scale: expP / short, at: exportAt() }
      : k === 'sound' ? { fmt: 'audio', m4a: expSnd === 'small', from: 0, to: to }
      : { fmt: 'mp4', scale: expP / short, fps: expFps, quality: expQ(), from: 0, to: to };
    exportKeep();
    if (expScr) { FM.exportSimple(Object.assign(o, { gated: true, opener: exportBtn() })); return; }
    FM.simpleTools.closePanel();
    const x = exportBtn(); if (x) x.focus({ preventScroll: true });
    FM.exportSimple(o);
  }
  function exportFmtRow(box) {
    const w = W(), names = { video: w.exportVideo || 'Video', gif: w.exportGif || 'GIF', picture: w.exportPicture || 'Picture', sound: w.exportSound || 'Sound' };
    const row = el('div', 'sm-exp-row sm-exp-fmt'); row.dataset.row = 'fmt';
    const seg = el('div', 'sm-exp-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', w.exportWhat || 'What to save');
    EXP_FMTS.forEach(f => {
      const b = el('button', 'sm-exp-b'); b.type = 'button'; b.dataset.exp = 'fmt-' + f;
      b.innerHTML = svg('x' + f);
      b.appendChild(el('span', 'sm-exp-bt', names[f]));
      b.setAttribute('aria-pressed', f === expFmt ? 'true' : 'false');
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (expFmt !== f) { expFmt = f; exportKeep(); exportRows(box); }
        seg.querySelectorAll('.sm-exp-b').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    box.appendChild(row);
  }
  function exportRows(box) {
    const w = W(), on = lookOn(), kind = expKind(), was = document.activeElement, held = was && box.contains(was) ? was.dataset.exp : '';
    box.querySelectorAll(':scope > .sm-exp-row:not([data-row="fmt"]), :scope > .sm-exp-sizes, :scope > .sm-exp-foot').forEach(n => n.remove());
    const rung = p => typeof w.exportRung === 'function' ? w.exportRung(p) : p + 'p';
    if (kind === 'video' || kind === 'picture') exportSeg(box, 'q', w.exportQuality || 'Quality', exportRungs(), expP, rung, v => { expP = v; expUp = v > expShort(); });
    if (kind === 'video') exportFpsRow(box);
    if (kind === 'gif') {
      const pf = expPf(), own = pf <= EXP_GIF_HI ? pf : null, said = f => typeof w.exportFps === 'function' ? w.exportFps(f) : expRound(f) + ' fps';
      exportSeg(box, 'gfps', w.exportSmooth || 'Smoothness', gifRates(), gifRate(), f => String(expRound(f)), f => { expGif = f; },
        { unit: w.exportFpsUnit || 'fps', own: own, spoken: (f, mine) => said(f) + (mine ? ', ' + (w.exportFpsOwn || 'the project’s own') : '') });
    }
    if (kind === 'video' && on) exportSeg(box, 'sz', w.exportFileSize || 'File size', EXP_SZ, expSz, expSzName, k => { expSz = k; });
    if (kind === 'sound') exportSeg(box, 'snd', w.exportFileSize || 'File size', ['best', 'small'], expSnd, expSzName, k => { expSnd = k; },
      { spoken: k => expSzName(k) + ', ' + (k === 'best' ? (w.exportWav || 'a WAV file') : (w.exportM4a || 'an M4A file')) });
    if (box === expScr && (kind === 'video' || kind === 'sound')) box.appendChild(el('div', 'sm-exp-sizes'));
    const foot = el('div', 'sm-exp-foot');
    const word = kind === 'gif' ? (w.exportGoGif || 'Save GIF') : kind === 'picture' ? (w.exportGoPicture || 'Save picture')
      : kind === 'sound' ? (w.exportGoSound || 'Save sound') : (w.exportGo || 'Save video');
    const go = el('button', 'sm-exp-go', word); go.type = 'button'; go.dataset.exp = 'go';
    go.addEventListener('click', e => { e.stopPropagation(); exportGo(); });
    foot.append(el('div', 'sm-exp-size', exportSizeText()), go);
    box.appendChild(foot);
    if (box === expScr || box.querySelector('.sm-exp-dim')) exportSizeNow(box);
    if (held && !was.isConnected) (box.querySelector('[data-exp="' + held + '"]') || go).focus({ preventScroll: true });
  }
  let expScr = null, expScrSig = '', expTurned = 0;
  const exportScreenCan = () => lookOn() && !phone.matches && !!(FM._px1 && FM._px1.simple);
  const expSay = t => { if (expScr && FM.toast) FM.toast(t); else if (FM.spine && FM.spine.say) FM.spine.say(t); };
  function exportSizes(box, all) {
    const film = expKind() === 'video', len = exportEnd();
    (film ? EXP_SZ : ['best', 'small']).forEach((z, i) => {
      const s = all.children[i] || all.appendChild(el('span')), b = box.querySelector('[data-exp="' + (film ? 'sz-' : 'snd-') + z + '"]');
      s.id = 'sm-exp-sz-' + z; s.textContent = expMB(film ? exportBytes(expP, expFps, len, EXP_SZQ[z]) : soundBytes(z === 'small', len));
      if (b) b.setAttribute('aria-describedby', s.id);
    });
  }
  function exportFacts() {
    const w = W(), P = FM.scene.project || {}, k = expKind(), t = v => typeof w.exportLen === 'function' ? w.exportLen(v) : Math.round(v) + ' s';
    const by = d => d[0] + ' × ' + d[1], fps = f => typeof w.exportFps === 'function' ? w.exportFps(f) : expRound(f) + ' fps', len = t(exportEnd());
    if (k === 'sound') return [w.exportSoundOnly || 'Sound only', expSnd === 'small' ? 'M4A' : 'WAV', [len]];
    if (k === 'picture') return [[by(picDims())], 'PNG', w.exportFrameAt ? w.exportFrameAt(t(exportAt())) : t(exportAt())];
    if (k === 'gif') return [[len], by(gifDims()), fps(gifRate()), w.exportLoops || 'on a loop'];
    const s = expP / expShort(), even = v => Math.max(2, Math.round((+v || 0) * s / 2) * 2);
    return [[len], by([even(P.width), even(P.height)]), fps(expFps)];
  }
  function expDim() { const k = expKind(), f = exportFacts().map(x => Array.isArray(x) ? x[0] : x); return k === 'picture' ? f[0] : k === 'sound' ? f[0] + ' · ' + f[1] : f[1] + ' · ' + f[2]; }
  const expSig = () => { const P = FM.scene.project || {}; return [P.width, P.height, P.fps, exportEnd(), FM.projectHasAudio && FM.projectHasAudio() ? 1 : 0].join('|'); };
  function exportScrSync() {
    if (!expScr || expSig() === expScrSig) return;
    expScrSig = expSig();
    exportCheck(); exportRows(expScr);
    if (FM._px1.changed) FM._px1.changed(true);
  }
  function exportScrLate(n) {
    if (!expScr) return;
    if (n < 25 && posterWaits()) { setTimeout(() => exportScrLate(n + 1), 200); return; }
    if (n && FM._px1.changed) FM._px1.changed(true);
  }
  const expSheetUp = () => { const n = document.getElementById('inspector-panel'); return panelFor === PROJECT && panelKind === 'export' && !!(n && n.classList.contains('open')); };
  function exportScreen(still) {
    const up = () => {
      if (!isSimple() || expScr) return false;
      if (!exportScreenCan()) return FM.simpleTools.openExport();
      exportInit();
      const w = W(), box = expScr = el('div', 'sm-exp sm-exp-x sm-exp-scr');
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.exportTitle || 'Export video');
      exportFmtRow(box); exportRows(box); exportKeys(box);
      expScrSig = expSig();
      const ok = FM._px1.simple({ box, facts: exportFacts, at: exportAt, opener: exportBtn, on: () => isSimple() && lookOn(),
        go: () => box.querySelector('.sm-exp-go'), size: () => box.querySelector('.sm-exp-size'), sync: exportScrSync,
        gone: settings => { expScr = null; if (settings) setTimeout(() => { if (phoneNow() && isSimple() && !expScr) FM.simpleTools.openExport(); }, 0); } }, still);
      if (!ok) expScr = null; else exportScrLate(0);
      return ok;
    };
    FM.exportSimple({ screen: up, opener: exportBtn() });
    return true;
  }
  function exportPanel(root) {
    exportCheck();
    const w = W(), box = el('div', 'sm-exp');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.exportTitle || 'Export video');
    const top = el('div', 'sm-exp-top'), what = el('div', 'sm-exp-what');
    what.append(el('span', 'sm-exp-h', w.exportHead || 'Export'), el('span', 'sm-exp-len', typeof w.exportLen === 'function' ? w.exportLen(exportEnd()) : String(Math.round(exportEnd())) + ' s'));
    if (lookOn()) { what.appendChild(el('span', 'sm-exp-dim', expDim())); box.classList.add('sm-exp-x'); }
    top.append(panelBack(), exportPoster(), what);
    box.appendChild(top);
    if (lookOn()) exportFmtRow(box);
    exportRows(box);
    exportKeys(box);
    root.appendChild(box);
  }
  function exportKeys(box) {
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const a = document.activeElement, seg = a && a.closest ? a.closest('.sm-exp-seg') : null;
        if (seg) {
          const bs = Array.from(seg.querySelectorAll('.sm-exp-b')), i = bs.indexOf(a), n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
          if (n) n.focus({ preventScroll: true });
          e.preventDefault();
        }
      }
      if (/^(Arrow| $|Enter$|Backspace$|Delete$|Home$|End$)/.test(e.key)) e.stopPropagation();
    });
    box.addEventListener('keyup', e => { if (/^(Arrow| $|Enter$|Backspace$|Delete$|Home$|End$)/.test(e.key)) e.stopPropagation(); });
  }
  function divEl() { const d = el('span', 'sm-div'); d.setAttribute('aria-hidden', 'true'); return d; }
  function fillTray(R, ids, one, S, mode) {
    tray.removeAttribute('data-row');
    if (mode === 'project' && !subFor) return;
    const pg = pageKey(ids, mode);
    if (pg !== null) {
      if (pg === 'soundstyles') { tray.setAttribute('aria-label', W().soundStyles || 'Sound styles'); stylesPage(R, one); }
      else if (pg === 'transition') { tray.setAttribute('aria-label', W().transition || 'Transition'); trPage(R); }
      else if (pg === 'itemfx') { tray.setAttribute('aria-label', subFor.key === 'effects' ? W().change || 'Change effect' : W().addEffect || 'Add effect'); itemFxPage(R, one); }
      else if (ids.length) { tray.setAttribute('aria-label', W().clipTools || 'Clip tools'); itemPage(R, one, pg); }
      else { tray.setAttribute('aria-label', W()[SUBS[pg].word] || pg); projPage(R, pg); }
      return;
    }
    if (subFor) {
      const k = subFor.key, d = SUBS[k];
      if (k === 'effects' || k === 'itemfx') tray.setAttribute('data-row', 'effects');
      tray.setAttribute('aria-label', W()[d.word] || k);
      tray.appendChild(backTool(d.back || 'rowBack', 'back:' + k + '/' + (subFor.from || ''), backWord(k)));
      const run = strip(tray);
      d.fill(R, subFor, run);
      if (k === 'fade' && run.querySelector(':scope > .sm-framp')) fadeSteppers(run);
      edges(run);
      return;
    }
    tray.setAttribute('aria-label', W().clipTools || 'Clip tools');
    tray.appendChild(itemBack());
    const run = strip(tray);
    if (ids.length > 1) {
      const w = W();
      run.appendChild(el('div', 'sm-quiet', (w.selected || (n => n + ' selected'))(ids.length)));
      const all = ids.every(id => !R.isMain(id));
      if (all) run.appendChild(tool({ id: 'stay', label: w.stay || 'Stay put', icon: 'pin', disabled: !!(S.linkMode && !S.linkMode()), why: w.stayUnlinked, run: () => S.cmd.stayMany(ids, true) }));
      run.appendChild(divEl());
      run.appendChild(tool({ id: 'delete', label: w.delete || 'Delete', icon: 'delete', run: () => { if (all) { if (S.cmd.deleteItems) S.cmd.deleteItems(ids, true); else if (FM.deleteSelected) FM.deleteSelected(); } else S.say((FM.spineWords.lines || {}).deleteOne || 'Delete one clip at a time'); } }));
      edges(run);
      return;
    }
    const withT = withWords(R, one); if (withT) run.appendChild(withTag(withT));
    trayFor(R, one).forEach(t => run.appendChild(t.divider ? divEl() : tool(t)));
    edges(run);
  }
  function edges(run) {
    const box = run && run.parentNode;
    if (!box || !box.classList) return;
    const max = run.scrollWidth - run.clientWidth;
    box.classList.toggle('sm-more-s', max > 1 && run.scrollLeft > 1);
    box.classList.toggle('sm-more-e', max > 1 && run.scrollLeft < max - 1);
  }
  const runSeen = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => edges(e.target))) : null;
  function strip(parent) {
    const box = el('div', 'sm-runbox'), run = el('div', 'sm-run');
    const fade = side => { const f = el('span', 'sm-fade sm-fade-' + side); f.setAttribute('aria-hidden', 'true'); return f; };
    box.append(run, fade('s'), fade('e'));
    parent.appendChild(box);
    run.addEventListener('scroll', () => edges(run), { passive: true });
    if (runSeen) runSeen.observe(run);
    return run;
  }
  function rangeP(r) {
    if (!r || r.type !== 'range') return;
    if (!(FM.newLook && FM.newLook.on && FM.newLook.on())) {
      if (r.style.getPropertyValue('--sm-p')) r.style.removeProperty('--sm-p');
      if (r.hasAttribute('data-sm-mid')) { r.removeAttribute('data-sm-mid'); r.style.removeProperty('--sm-z'); }
      return;
    }
    const lo = r.min === '' ? 0 : +r.min, hi = r.max === '' ? 100 : +r.max, v = +r.value;
    r.style.setProperty('--sm-p', hi > lo && Number.isFinite(v) ? String(Math.max(0, Math.min(1, (v - lo) / (hi - lo)))) : '0');
    if (hi > lo && lo < 0 && hi > 0) { r.setAttribute('data-sm-mid', ''); r.style.setProperty('--sm-z', String(-lo / (hi - lo))); }
    else if (r.hasAttribute('data-sm-mid')) { r.removeAttribute('data-sm-mid'); r.style.removeProperty('--sm-z'); }
  }
  const rangesP = root => (root || document).querySelectorAll('#sm-bar input[type="range"], .sm-look input[type="range"]').forEach(rangeP);
  window.addEventListener('fm-look', () => {
    rangesP();
    if (!bar || !isSimple()) return;
    if (panelFor && (panelKind === 'text' || panelKind === 'media' || panelKind === 'add' || panelKind === 'tfx') && !(FM.newLook && FM.newLook.on && FM.newLook.on())) { dropPanel(); return; }
    lastSig = ''; FM.simpleTools.sync(); if (panelFor && FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
  });
  function bandWords(layer) {
    if (!layer) return '';
    const id = (layer && layer.id) || ((FM.selectionIds ? FM.selectionIds() : [])[0] || null);
    const R = FM.simpleTimeline && FM.simpleTimeline.read ? FM.simpleTimeline.read() : null;
    return id ? withWords(R, id) : '';
  }
  function hintFollows() {
    const h = document.querySelector('#inspector > .sm-band-hint[data-sel]');
    if (h) { const t = bandWords(true); if (h.textContent !== t) h.textContent = t; }
  }
  function lookUndrag() {
    bgUndrag();
    clipUndrag();
    if (!lookDrag) return;
    const d = lookDrag, L = FM.layerById && FM.scene ? FM.layerById(FM.scene, d.id) : null;
    lookDrag = null;
    if (L && d.last != null && JSON.stringify(L.effects || [], FM.jsonReplacer) === d.last) { try { L.effects = JSON.parse(d.pre); } catch (e) {} }
    if (FM.requestRender) FM.requestRender();
  }
  function lookSections() {
    const F = FM.filters, w = W(), out = [];
    if (!F) return out;
    const valid = list => (list || []).filter(f => f && f.id);
    try {
      const mine = (FM.spine && FM.spine.looksRead ? FM.spine.looksRead() : []).map(r => ({ id: 'look:' + r.id, name: r.name, rec: r }));
      const own = valid(F.custom ? F.custom() : []);
      if (mine.length || own.length) out.push({ key: 'yours', label: w.lookYours || 'Yours', list: mine.concat(own) });
      const fav = valid(F.faves ? F.faves() : []);
      if (fav.length) out.push({ key: 'fav', label: w.lookFaves || 'Favourites', list: fav });
      (F.sections ? F.sections() : []).forEach(s => {
        const list = valid(F.bySection ? F.bySection(s.key) : []);
        if (list.length) out.push({ key: String(s.key), label: String(s.label || s.key), list: list });
      });
      if (!out.length && F.all) { const all = valid(F.all()); if (all.length) out.push({ key: 'all', label: w.lookFilters || 'Filters', list: all }); }
    } catch (e) {}
    return out;
  }
  function lookSlider(L, key, label, lo, qual) {
    const S = FM.spine, w = W(), id = L ? L.id : null, now = S.lookValue(L, key, qual), frag = document.createDocumentFragment();
    const pct = key === 'strength' || key === 'autofix';
    const fmt = v => pct ? v + '%' : (lo === 0 ? String(v) : (v > 0 ? '+' + v : String(v)));
    const op = v => key === 'strength' ? { kind: 'strength', v: v } : key === 'autofix' ? { kind: 'autofix', v: v } : { kind: qual ? 'quality' : 'adjust', key: key, v: v };
    const row = el('div', 'sm-look-row');
    const rng = el('input', 'sm-look-r'); rng.type = 'range'; rng.min = String(lo); rng.max = '100'; rng.step = '1';
    rng.value = String(Math.max(lo, Math.min(100, now))); rng.dataset.key = key; rng.dataset.look = 'r-' + key;
    rng.setAttribute('aria-label', label);
    const val = el('span', 'sm-look-v', fmt(now));
    rng.addEventListener('input', () => {
      const v = Math.round(parseFloat(rng.value)), Lx = id ? FM.layerById(FM.scene, id) : null;
      val.textContent = fmt(v);
      if (!Lx) return;
      if (!lookDrag || lookDrag.id !== id) { lookUndrag(); lookDrag = { id: id, pre: JSON.stringify(Lx.effects || [], FM.jsonReplacer), last: null }; }
      S.lookApply(Lx, op(v));
      lookDrag.last = JSON.stringify(Lx.effects || [], FM.jsonReplacer);
      if (FM.requestRender) FM.requestRender();
    });
    rng.addEventListener('change', () => {
      const v = Math.round(parseFloat(rng.value));
      lookUndrag();
      if (v !== now) S.cmd.projectLook(op(v));
    });
    row.append(el('span', 'sm-look-l', label), rng, val);
    frag.appendChild(row);
    if (S.lookKeyed(L, key, qual)) {
      const n = el('div', 'sm-look-note');
      n.appendChild(el('span', 'sm-look-note-t', w.lookKeyed || ''));
      const full = el('button', 'sm-look-full', w.openFull || 'Open in Full'); full.type = 'button'; full.dataset.look = 'full-' + key;
      full.addEventListener('click', e => { e.stopPropagation(); if (FM.editor && FM.editor.request) FM.editor.request('full', { hop: true }); });
      n.appendChild(full);
      frag.appendChild(n);
    }
    return frag;
  }
  const LAZY_AHEAD_PX = 60;
  function lazyTiles(strip, items, mount) {
    if (typeof IntersectionObserver !== 'function') { items.forEach(it => { try { mount(it); } catch (e) {} }); return null; }
    const byTile = new Map();
    items.forEach(it => {
      const cv = it[0], tile = cv.parentNode;
      if (!tile) return;
      const rest = document.createElement('span');
      rest.className = cv.className + ' sm-th-rest'; rest.setAttribute('aria-hidden', 'true');
      cv.replaceWith(rest);
      byTile.set(tile, { it: it, cv: cv, rest: rest, live: false });
    });
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        const t = byTile.get(en.target); if (!t) return;
        if (en.isIntersecting && !t.live) {
          if (t.rest.parentNode) t.rest.replaceWith(t.cv);
          t.live = true;
          try { mount(t.it); } catch (e) {}
        } else if (!en.isIntersecting && t.live) {
          if (t.cv.parentNode) t.cv.replaceWith(t.rest);
          t.live = false;
        }
      });
    }, { root: lazyRoot || strip, rootMargin: lazyRoot ? LAZY_AHEAD_PX + 'px 0px' : '0px ' + LAZY_AHEAD_PX + 'px 0px ' + LAZY_AHEAD_PX + 'px' });
    byTile.forEach((t, tile) => io.observe(tile));
    return io;
  }
  let lazyRoot = null;
  function lookLight(strip) {
    const box = strip && strip.parentNode, chips = box && box.querySelector(':scope > .sm-look-chips');
    if (!chips) return;
    const groups = Array.from(strip.querySelectorAll(':scope > .sm-grp[data-sec]')), down = groups.length > 0;
    const mid = down ? chips.getBoundingClientRect().bottom + 16 : strip.getBoundingClientRect().left + strip.clientWidth / 2, heads = down ? groups : Array.from(strip.querySelectorAll(':scope > .sm-look-sec'));
    let on = heads.length ? heads[0].dataset.sec : '';
    heads.forEach(h => { const r = h.getBoundingClientRect(); if ((down ? r.top : r.left) <= mid) on = h.dataset.sec; });
    if (down && lookPin) on = lookPin.key;
    let lit = null;
    chips.querySelectorAll(':scope > .sm-look-chip').forEach(c => { const p = c.dataset.sec === on; c.setAttribute('aria-pressed', p ? 'true' : 'false'); if (p) lit = c; });
    if (lit) {
      const cr = lit.getBoundingClientRect(), rr = chips.getBoundingClientRect();
      if (cr.left < rr.left || cr.right > rr.right) chips.scrollLeft += cr.left - rr.left - 8 - (parseFloat(getComputedStyle(chips).paddingLeft) || 0);
    }
  }
  function lookToSection(strip, key) {
    const g = strip.querySelector(':scope > .sm-grp[data-sec="' + CSS.escape(key) + '"]'), sc = document.getElementById('inspector');
    if (g && sc) {
      const chips = strip.parentNode && strip.parentNode.querySelector(':scope > .sm-look-chips'), top = sc.getBoundingClientRect().top + (chips ? chips.offsetHeight : 0);
      sc.scrollTop = Math.max(0, Math.min(sc.scrollHeight - sc.clientHeight, sc.scrollTop + g.getBoundingClientRect().top - top - 8));
      lookTop = sc.scrollTop; lookPin = { key: key, at: sc.scrollTop };
      lookLight(strip);
      return;
    }
    const h = strip.querySelector(':scope > .sm-look-sec[data-sec="' + CSS.escape(key) + '"]');
    if (!h) return;
    const d = h.getBoundingClientRect().left - strip.getBoundingClientRect().left - (parseFloat(getComputedStyle(strip).paddingLeft) || 0) + 2;
    strip.scrollLeft = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + d));
    lookLeft = strip.scrollLeft;
    lookLight(strip);
  }
  function lookFilters(box, L) {
    const w = W(), lk = FM.spine.lookOf(L), cur = lk.filter ? lk.filter.fid : '', secs = lookSections();
    const cvs = [];
    const strip = el('div', 'sm-look-strip');
    strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', w.lookFilters || 'Filters');
    const tile = (fid, name) => {
      const b = el('button', 'sm-look-tile'); b.type = 'button';
      b.dataset.fid = fid; b.dataset.look = 'f-' + (fid || 'none');
      b.setAttribute('aria-pressed', fid === (cur || '') ? 'true' : 'false');
      b.title = name; b.setAttribute('aria-label', name);
      if (fid) {
        const cv = el('canvas', 'sm-look-th'); cv.setAttribute('aria-hidden', 'true');
        b.appendChild(cv);
        cvs.push([cv, fid]);
      } else {
        const n = el('span', 'sm-look-th sm-look-none');
        n.innerHTML = svg('none');
        b.appendChild(n);
      }
      b.appendChild(el('span', 'sm-look-name', name));
      b.addEventListener('click', e => { e.stopPropagation(); if (fid !== (cur || '')) FM.spine.cmd.projectLook({ kind: 'filter', fid: fid || null }); });
      return b;
    };
    const mineTile = r => {
      const wrap = el('div', 'sm-look-mine'); wrap.dataset.rec = r.id;
      const b = el('button', 'sm-look-tile'); b.type = 'button';
      b.dataset.rec = r.id; b.dataset.look = 'rec-' + r.id;
      b.setAttribute('aria-pressed', (FM.spine.lookIs && FM.spine.lookIs(L, r)) ? 'true' : 'false');
      b.title = r.name; b.setAttribute('aria-label', r.name);
      const cv = el('canvas', 'sm-look-th'); cv.setAttribute('aria-hidden', 'true');
      b.appendChild(cv);
      cvs.push([cv, r]);
      b.appendChild(el('span', 'sm-look-name', r.name));
      b.addEventListener('click', e => { e.stopPropagation(); FM.spine.cmd.projectLook({ kind: 'recipe', id: r.id }); });
      const more = el('button', 'sm-look-more'); more.type = 'button'; more.dataset.look = 'recmore-' + r.id;
      more.innerHTML = svg('more');
      more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-label', typeof w.lookMore === 'function' ? w.lookMore(r.name) : 'Options');
      more.addEventListener('click', e => { e.stopPropagation(); lookMineMenu(more, r); });
      wrap.append(b, more);
      return wrap;
    };
    const chips = el('div', 'sm-look-chips');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', w.lookChips || 'Filter sections');
    strip.appendChild(tile('', w.lookNone || 'None'));
    secs.forEach(s => {
      const h = el('div', 'sm-look-sec'); h.dataset.sec = s.key;
      h.appendChild(el('span', 'sm-look-sec-l', s.label));
      strip.appendChild(h);
      s.list.forEach(f => { const t = f.rec ? mineTile(f.rec) : tile(String(f.id), String(f.name || f.id)); t.dataset.sec = s.key; strip.appendChild(t); });
      const c = el('button', 'sm-look-chip', s.label); c.type = 'button'; c.dataset.sec = s.key; c.dataset.look = 'chip-' + s.key;
      c.setAttribute('aria-pressed', 'false');
      c.addEventListener('click', e => { e.stopPropagation(); lookToSection(strip, s.key); });
      chips.appendChild(c);
    });
    strip.addEventListener('scroll', () => { lookLeft = strip.scrollLeft; lookLight(strip); }, { passive: true });
    if (secs.length) box.appendChild(chips);
    box.appendChild(strip);
    const desk = box.classList.contains('sm-desk'), foot = desk ? el('div', 'sm-lfoot') : box;
    if (desk) lookDesk(strip);
    requestAnimationFrame(() => { if (strip.isConnected) lookLight(strip); });
    if (desk) lazyRoot = document.getElementById('inspector');
    try {
      if (FM.fxThumbs && FM.fxThumbs.mountFilter) lazyTiles(strip, cvs, q => {
        if (typeof q[1] === 'string') FM.fxThumbs.mountFilter(q[0], q[1], null);
        else if (FM.fxThumbs.mountStack) FM.fxThumbs.mountStack(q[0], q[1].id, () => FM.spine.lookRecipeEffects(q[1]), q[1].fid);
      });
    } finally { lazyRoot = null; }
    if (lk.filter) foot.appendChild(lookSlider(L, 'strength', w.lookStrength || 'Strength', 0));
    if (lk.filter && lk.filter.fid && FM.newLook && FM.newLook.on && FM.newLook.on() && FM.filters && FM.filters.isFave && FM.filters.toggleFave) {
      const fid = lk.filter.fid, acts = el('div', 'sm-look-acts'), fav = el('button', 'sm-look-fav');
      fav.type = 'button'; fav.dataset.look = 'fav'; fav.setAttribute('aria-pressed', FM.filters.isFave(fid) ? 'true' : 'false');
      fav.innerHTML = '<svg viewBox="0 0 24 24" class="sm-ico" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19.2s-7-4.2-7-9.1A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.1c0 4.9-7 9.1-7 9.1z"/></svg>';
      fav.appendChild(el('span', 'sm-look-fav-l', w.lookFave || 'Favourite'));
      fav.addEventListener('click', e => { e.stopPropagation(); FM.filters.toggleFave(fid); fav.setAttribute('aria-pressed', FM.filters.isFave(fid) ? 'true' : 'false'); if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); });
      acts.appendChild(fav); foot.appendChild(acts);
    }
    if (desk && foot.children.length) box.appendChild(foot);
  }
  function lookDesk(strip) {
    const none = strip.querySelector(':scope > .sm-look-tile[data-fid=""]');
    let grid = null;
    Array.from(strip.children).forEach(n => {
      if (n.classList.contains('sm-look-sec')) {
        const lab = n.querySelector('.sm-look-sec-l'), name = lab ? lab.textContent : String(n.dataset.sec || ''), g = el('div', 'sm-grp'), h = el('div', 'sm-gl', name);
        g.dataset.sec = n.dataset.sec; g.setAttribute('role', 'group'); g.setAttribute('aria-label', name); h.setAttribute('aria-hidden', 'true');
        grid = el('div', 'sm-pg'); g.append(h, grid); n.replaceWith(g);
        if (none && none.parentNode === strip) grid.appendChild(none);
      } else if (grid && n !== none) grid.appendChild(n);
    });
  }
  function lookAdjust(box, L) {
    const w = W(), S = FM.spine;
    const on = !!(S.lookAuto && S.lookAuto(L));
    const autoRow = lookSlider(L, 'autofix', w.lookAutoFix || 'Auto fix', 0), name = autoRow.querySelector('.sm-look-l');
    const tg = el('button', 'sm-look-autob', w.lookAuto || 'Auto'); tg.type = 'button'; tg.dataset.look = 'auto';
    tg.setAttribute('aria-pressed', on ? 'true' : 'false');
    tg.addEventListener('click', e => { e.stopPropagation(); lookUndrag(); S.cmd.projectLook({ kind: 'auto', on: !on }); });
    if (name) name.replaceWith(tg);
    box.appendChild(autoRow);
    const heads = { light: 'adjLight', colour: 'adjColour', finish: 'adjFinish' };
    let g = '';
    (S.LOOK_ADJ || []).forEach(d => {
      if (d.g && d.g !== g) {
        g = d.g;
        const h = el('div', 'sm-look-h', w[heads[g]] || g); h.dataset.g = g;
        h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '3');
        box.appendChild(h);
      }
      box.appendChild(lookSlider(L, d.key, w[d.word] || d.key, d.lo));
    });
    const rs = el('button', 'sm-look-reset', w.lookReset || 'Reset'); rs.type = 'button'; rs.dataset.look = 'reset';
    if (!S.lookOf(L).adjust) rs.setAttribute('aria-disabled', 'true');
    rs.addEventListener('click', e => { e.stopPropagation(); if (rs.getAttribute('aria-disabled') !== 'true') S.cmd.projectLook({ kind: 'reset' }); });
    box.appendChild(rs);
  }
  function qualPic(cv, src, key) {
    const g = cv.getContext('2d'), n = cv.width, h = n / 2; g.fillStyle = '#000000'; g.fillRect(0, 0, n, n); if (!src) return;
    const k = 0.6 * Math.min(src.w, src.h), at = c => c.drawImage(src.el, (src.w - k) / 2, (src.h - k) / 2, k, k, 0, 0, n, n);
    try { at(g); } catch (e) { return; }
    g.save(); g.beginPath(); g.rect(0, 0, h, n); g.clip();
    if (key === 'crisp') {
      let from = cv, m = n; g.imageSmoothingEnabled = true;
      [n / 2, n / 4, n / 9, n / 4].forEach(z => { const c = document.createElement('canvas'); c.width = c.height = Math.round(z); const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, m, m, 0, 0, c.width, c.width); from = c; m = c.width; });
      g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, m, m, 0, 0, n, n);
    } else if (key === 'grain') {
      let s = 7; const z = Math.max(1, Math.round(n / 120));
      for (let y = 0; y < n; y += z) for (let x = 0; x < h; x += z) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (s >> 8) % 200 - 100; g.fillStyle = v < 0 ? 'rgba(0, 0, 0, ' + -v / 190 + ')' : 'rgba(255, 255, 255, ' + v / 190 + ')'; g.fillRect(x, y, z, z); }
    } else { g.fillStyle = 'rgba(0, 0, 0, .5)'; [0, 2, 4].forEach(i => g.fillRect(0, n * i / 5, h, n / 5)); }
    g.restore(); g.fillStyle = '#ffffff'; g.fillRect(h - n / 80, 0, n / 40, n);
  }
  function lookQuality(box, L) {
    const w = W(), S = FM.spine, src = bgShot(), row = el('div', 'sm-ql'), on = [];
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', w.lookQuality || 'Quality');
    S.LOOK_QUAL.forEach(q => {
      const lit = S.lookValue(L, q.key, true) > 0 || S.lookKeyed(L, q.key, true), b = el('button', 'sm-look-tile'), cv = el('canvas', 'sm-look-th'); b.type = 'button';
      b.dataset.look = 'q-' + q.key; b.setAttribute('aria-pressed', lit ? 'true' : 'false');
      cv.width = cv.height = 240; cv.setAttribute('aria-hidden', 'true'); qualPic(cv, src, q.key);
      b.append(cv, el('span', 'sm-look-name', w[q.word] || q.key));
      b.addEventListener('click', e => { e.stopPropagation(); lookUndrag(); S.cmd.projectLook({ kind: 'quality', key: q.key, v: lit ? 0 : q.first, off: lit }); });
      row.appendChild(b); if (lit) on.push(q);
    });
    if (on.length > 2) row.classList.add('sm-ql-low');
    box.appendChild(row);
    on.forEach(q => box.appendChild(lookSlider(L, q.key, on.length > 1 ? w[q.word] || q.key : w.lookStrength || 'Strength', 0, true)));
  }
  const lookWhy = why => { const w = W(); return why === 'name' ? (w.lookSaveName || 'Give it a name') : why === 'full' ? (w.lookSaveFull || 'You have 60 saved looks. Delete one first') : why === 'storage' ? (w.lookSaveStorage || 'No room left on this device. Nothing was saved') : why === 'gone' ? (((FM.spineWords && FM.spineWords.lines) || {}).lookSavedGone || 'That look was deleted') : (w.lookSavePlain || 'Nothing to save yet'); };
  const lookRedraw = () => { if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  function lookSaveAsk(id) {
    const w = W(), S = FM.spine;
    if (!FM.ask || !S.lookSave) return;
    FM.ask({ title: w.lookSaveAsk || 'Save this look', ok: w.lookSave || 'Save', input: { value: S.lookNextName() } }).then(ans => {
      if (ans == null) return;
      const L = id ? FM.layerById(FM.scene, id) : null, res = S.lookSave(L, ans);
      S.say(res.ok ? (typeof w.lookSaved === 'function' ? w.lookSaved(res.recipe.name) : 'Saved') : lookWhy(res.why));
      if (res.ok) { lookLeft = 0; if (railOn()) lookTop = 0; lookRedraw(); }
    });
  }
  function lookMineMenu(btn, r) {
    const w = W(), S = FM.spine, at = btn.getBoundingClientRect();
    if (!FM.contextMenu || !FM.ask) return;
    FM.contextMenu.show(at.left, at.bottom + 4, [
      { label: w.lookRename || 'Rename', action: () => {
        FM.ask({ title: w.lookRenameAsk || 'Rename look', ok: w.lookRename || 'Rename', input: { value: r.name } }).then(ans => {
          if (ans == null) return;
          const res = S.lookRename(r.id, ans);
          if (!res.ok) S.say(lookWhy(res.why));
          lookRedraw();
        });
      } },
      { label: w.lookDelete || 'Delete', danger: true, action: () => {
        FM.ask({ title: typeof w.lookDeleteAsk === 'function' ? w.lookDeleteAsk(r.name) : 'Delete this look?', ok: w.lookDelete || 'Delete', danger: true }).then(yes => {
          if (!yes) return;
          const res = S.lookDelete(r.id);
          if (!res.ok) S.say(lookWhy(res.why));
          lookRedraw();
        });
      } }
    ], { right: at.right, above: at.top });
  }
  function lookLine(text, label, key, fn) {
    const n = el('div', 'sm-look-line'); n.dataset.line = key;
    n.appendChild(el('span', 'sm-look-note-t', text));
    const b = el('button', 'sm-look-full', label); b.type = 'button'; b.dataset.look = 'line-' + key;
    b.addEventListener('click', e => { e.stopPropagation(); fn(); });
    n.appendChild(b);
    return n;
  }
  function lookPanel(root, L) {
    const w = W(), S = FM.spine, box = el('div', 'sm-look');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.look || 'Look');
    box.addEventListener('input', e => rangeP(e.target));
    const desk = railOn();
    if (desk) {
      box.classList.add('sm-desk');
      const head = el('div', 'sm-lhead');
      head.append(el('div', 'sm-lhead-t', w.look || 'Look'), el('span', 'sm-lhead-s', demoOn() ? '' : projName().slice(0, 80)));
      box.appendChild(head);
    }
    const tabs = el('div', 'sm-look-tabs sm-look-tabs3');
    if (!desk) tabs.appendChild(panelBack());
    [['filters', w.lookFilters || 'Filters'], ['adjust', w.lookAdjust || 'Adjust'], ['quality', w.lookQuality || 'Quality']].forEach(t => {
      const b = el('button', 'sm-look-tab', t[1]); b.type = 'button'; b.dataset.tab = t[0]; b.dataset.look = 'tab-' + t[0];
      b.setAttribute('aria-pressed', lookTab === t[0] ? 'true' : 'false');
      b.addEventListener('click', e => { e.stopPropagation(); if (lookTab === t[0]) return; lookUndrag(); lookTab = t[0]; if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); });
      tabs.appendChild(b);
    });
    const sv = el('button', 'sm-look-save', w.lookSave || 'Save'); sv.type = 'button'; sv.dataset.look = 'save';
    if (!(L && S.lookRecipeOf && S.lookRecipeOf(L))) sv.setAttribute('aria-disabled', 'true');
    sv.addEventListener('click', e => { e.stopPropagation(); if (sv.getAttribute('aria-disabled') === 'true') return; lookUndrag(); lookSaveAsk(L.id); });
    tabs.appendChild(sv);
    box.appendChild(tabs);
    const own = S.clipLooks ? S.clipLooks().length : 0;
    if (own) box.appendChild(lookLine(typeof w.lookClipsOwn === 'function' ? w.lookClipsOwn(own) : own + ' clips have their own look',
      typeof w.lookClipsOff === 'function' ? w.lookClipsOff(own) : 'Remove them', 'clipsOff', () => S.cmd.projectLook({ kind: 'clipsOff' })));
    const R = (FM.simpleTimeline && FM.simpleTimeline.read && FM.simpleTimeline.read()) || S.read(FM.scene);
    if (S.lookEndsEarly && S.lookEndsEarly(R)) box.appendChild(lookLine(w.lookEndsEarly || 'The look doesn’t cover the whole video', w.fix || 'Fix', 'fix', () => S.cmd.projectLook({ kind: 'fix' })));
    if (lookTab === 'adjust') lookAdjust(box, L); else if (lookTab === 'quality') lookQuality(box, L); else lookFilters(box, L);
    root.appendChild(box);
  }
  let bgTab = 'colour', bgTop = 0, bgDrag = null, bgBack = '';
  const BG_SW = ['#000000', '#ffffff', '#26262b', '#8a8a92', '#f3ecdf', '#d9c3a0', '#d93a3a', '#f0883e', '#f6d13c', '#00b140', '#1c8c8c', '#2f6fde', '#16264f', '#f2a7c3'], HEX6 = /^#[0-9a-f]{6}$/;
  function bgTry(v) {
    const P = FM.scene.project;
    if (!bgDrag) bgDrag = { P: P, was: P.background };
    bgDrag.last = P.background = v;
    if (FM.requestRender) FM.requestRender();
  }
  function bgUndrag() {
    const d = bgDrag; bgDrag = null;
    if (!d) return;
    if (FM.scene.project === d.P && d.P.background === d.last) d.P.background = d.was;
    if (FM.requestRender) FM.requestRender();
  }
  function bgColours(box, now) {
    const w = W(), names = w.bgNames || {}, lab = w.bgTabColour || 'Colour', on = now.kind !== 'colour' ? '' : now.colour || 'none', row = el('div', 'sm-bg-sws');
    row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', lab);
    const sw = (c, name) => {
      const b = el('button', 'sm-bg-c' + (c === 'none' ? ' sm-bg-clear' : '')); b.type = 'button'; b.dataset.look = 'bgc-' + c; b.title = name;
      if (c !== 'none') b.style.setProperty('--c', c);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on === c ? 'true' : 'false'); b.setAttribute('aria-label', name);
      b.addEventListener('click', e => { e.stopPropagation(); if (on !== c) FM.spine.cmd.background({ kind: 'colour', v: c === 'none' ? null : c }); });
      row.appendChild(b);
    };
    row.addEventListener('keydown', e => {
      const all = Array.from(row.querySelectorAll('button, input')), i = all.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
      if (d && i >= 0) { const n = all[Math.abs(d) === 1 ? (i + d + all.length) % all.length : i + d]; if (n) n.focus({ preventScroll: true }); e.preventDefault(); }
      if (/^(Arrow| $|Enter$)/.test(e.key)) e.stopPropagation();
    });
    row.addEventListener('keyup', e => { if (/^(Arrow| $|Enter$)/.test(e.key)) e.stopPropagation(); });
    BG_SW.forEach(c => sw(c, names[c] || c));
    if (HEX6.test(now.colour || '') && BG_SW.indexOf(now.colour) < 0) sw(now.colour, now.colour);
    sw('none', w.bgNone || 'None');
    const add = el('label', 'sm-bg-c sm-bg-add'); add.innerHTML = svg('plus');
    const inp = el('input'); inp.type = 'color'; inp.value = now.colour || '#000000'; inp.dataset.look = 'bgc-add'; inp.setAttribute('aria-label', w.bgOther || 'Another colour');
    add.title = w.bgOther || 'Another colour';
    inp.addEventListener('click', e => e.stopPropagation());
    FM.colourPick(inp, bgTry, v => { bgUndrag(); if (HEX6.test(v)) FM.spine.cmd.background({ kind: 'colour', v: v }); }, bgUndrag);
    add.appendChild(inp); row.appendChild(add);
    box.appendChild(row);
  }
  function bgShot() {
    const S = FM.spine, clips = S.read(FM.scene).main.filter(e => !e.slot), t = FM.time || 0, e = clips.find(c => t >= c.start && t < c.end) || clips[0];
    const m = e && !demoOn() ? FM.media.get(e.id) : null, late = m && m.el && m.el.readyState < 2, n = late ? m._lastFrame : m && m.el, w = n ? n.videoWidth || n.naturalWidth || n.width : 0, h = n ? n.videoHeight || n.naturalHeight || n.height : 0;
    if (w > 0 && h > 0) return { el: n, w: w, h: h };
    const x = FM.trShots ? FM.trShots(160, 90)[0] : null;
    return x ? { el: x, w: x.width, h: x.height } : null;
  }
  function bgMini(cv, src, v, colour) {
    const g = cv.getContext('2d'), n = cv.width, into = (c, x, k) => { const z = k(n / x.w, n / x.h), dw = x.w * z, dh = x.h * z; try { c.drawImage(x.el, (n - dw) / 2, (n - dh) / 2, dw, dh); } catch (e) {} };
    g.fillStyle = colour || '#000000'; g.fillRect(0, 0, n, n);
    if (!src) return;
    if (v) {
      let from = document.createElement('canvas'); from.width = from.height = n; into(from.getContext('2d'), src, Math.max);
      const lay = (x, k) => { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, k, k); }, to = k => { const c = document.createElement('canvas'); c.width = c.height = k; lay(c.getContext('2d'), k); from = c; };
      const small = Math.max(3, Math.round(n * 9 / (v + 30)));
      for (let k = n / 2; k > small * 1.4; k /= 2) to(Math.round(k));
      to(small); to(small * 3); lay(g, n);
      g.fillStyle = 'rgba(0, 0, 0, .22)'; g.fillRect(0, 0, n, n);
    }
    into(g, src, (a, b) => Math.min(a, b) * 0.84);
  }
  function bgTiles(box, list) {
    const strip = el('div', 'sm-look-strip sm-bg-strip'), put = box.classList.contains('sm-desk') ? el('div', 'sm-pg') : strip;
    list.forEach(t => {
      const b = el('button', 'sm-look-tile'); b.type = 'button'; b.dataset.look = t.key;
      if (t.on != null) b.setAttribute('aria-pressed', t.on ? 'true' : 'false');
      b.append(t.pic, el('span', 'sm-look-name', t.name));
      b.addEventListener('click', e => { e.stopPropagation(); if (!t.on) t.run(); });
      put.appendChild(b);
    });
    if (put !== strip) { const g = el('div', 'sm-grp'); g.appendChild(put); strip.appendChild(g); }
    box.appendChild(strip);
  }
  const bgGlyph = name => { const s = el('span', 'sm-look-th sm-look-none'); s.innerHTML = svg(name); s.setAttribute('aria-hidden', 'true'); return s; };
  function bgBlurs(box, now) {
    const w = W(), src = bgShot(), names = [w.bgLight || 'Light', w.bgMedium || 'Medium', w.bgStrong || 'Strong'];
    bgTiles(box, [[0, w.bgNone || 'None']].concat(FM.spine.BG_BLURS.map((v, i) => [v, names[i]])).map(k => {
      const cv = el('canvas', 'sm-look-th'); cv.width = cv.height = 160; cv.setAttribute('aria-hidden', 'true'); bgMini(cv, src, k[0], now.colour);
      return { key: 'bgb-' + k[0], name: k[1], on: (now.kind === 'blur' ? now.blur : 0) === k[0], pic: cv, run: () => FM.spine.cmd.background({ kind: 'blur', v: k[0] }) };
    }));
  }
  function bgPictures(box, now) {
    const w = W(), lib = FM.mediaLib, hide = demoOn(), word = w.aPhoto || 'Photo', list = (FM.spine.libraryVisuals ? FM.spine.libraryVisuals() : []).filter(e => e.kind === 'image').slice(0, 120);
    bgTiles(box, [
      { key: 'bgp-none', name: w.bgNone || 'None', on: !now.layer, pic: bgGlyph('none'), run: () => FM.spine.cmd.background({ kind: 'pictureOff' }) },
      { key: 'bgp-add', name: w.bgAddPhoto || 'Add a photo', pic: bgGlyph('plus'), run: () => pick('image/*', false, f => FM.spine.cmd.backgroundFile(f)) }
    ].concat(list.map(e => {
      const im = el('img', 'sm-look-th'); im.alt = ''; im.decoding = 'async';
      if (!hide && lib.getThumb) lib.getThumb(e.mid).then(u => { if (typeof u === 'string' && /^data:image\//.test(u) && im.isConnected) im.src = u; }).catch(() => {});
      return { key: 'bgp-' + e.mid, name: (hide ? word : String(e.name || word).replace(FILE_END, '$1')).slice(0, 40), pic: im, run: () => useTile(lib, e.mid, rec => FM.spine.cmd.background({ kind: 'picture', rec: rec }).then(() => true, () => true)).then(ok => { if (!ok) bgAgain(); }) };
    })));
  }
  let keyL = '', keyH = '', keyMany = 0, keySeen = '';
  const keyBtn = () => document.getElementById('btn-sm-key'), graphBtn = () => document.getElementById('btn-sm-graph'), graphUp = () => panelKind === 'graph' && !!panelFor && panelFor === keyL;
  function keySync(R, ids) {
    const l = ids.length === 1 ? FM.layerById(FM.scene, ids[0]) : null, H = l && FM.spine.keyHolder ? FM.spine.keyHolder(l, R) : null;
    keyL = l ? l.id : ''; keyH = H ? H.id : ''; keyMany = ids.length; keyMarks();
  }
  function keyMarks() { keyNow(); if (FM.simpleTimeline && FM.simpleTimeline.keys) FM.simpleTimeline.keys(); }
  function keyReset() { gr = { id: '', part: null, own: '' }; grWant = null; clearTimeout(rowSoon); rowSoon = 0; rowWas = rowOf = keySeen = ''; }
  function keyNow() {
    const k = keyBtn(), g = graphBtn(), S = FM.spine; if (!k || !g || !S || !S.keyAt || !isSimple()) return;
    const w = W(), H = keyH ? FM.layerById(FM.scene, keyH) : null, t = H ? S.keyAt(H, FM.time || 0) : null, on = t != null && S.hasKey(H, t), two = !!H && S.keyParts(H).length > 0, up = graphUp();
    const seen = [t != null, on, two, up].join(); if (seen === keySeen) return; keySeen = seen;
    const say = (b, o) => Object.keys(o).forEach(n => { if (b.getAttribute(n) !== o[n]) b.setAttribute(n, o[n]); });
    say(k, { 'aria-label': w.key || 'Keyframe', 'aria-pressed': String(on), 'aria-disabled': String(t == null), title: (on ? w.keyOut : w.keyAdd) || 'Keyframe' });
    say(g, { 'aria-label': w.graph || 'Graph', 'aria-pressed': String(up), 'aria-disabled': String(!two && !up), title: w.graph || 'Graph' });
  }
  function keyWire() {
    const k = keyBtn(), g = graphBtn(), rests = b => { keyNow(); return b.getAttribute('aria-disabled') === 'true'; }, why = last => FM.spine.say(keyMany > 1 ? 'keyOne' : !keyH ? 'keyWhat' : last);
    if (k) k.addEventListener('click', () => { if (!isSimple() || !keyMany) return; if (rests(k)) why('keyOff'); else FM.spine.cmd.keyHere(keyL); });
    if (g) g.addEventListener('click', () => { if (!isSimple() || !keyMany) return; if (graphUp()) FM.simpleTools.closePanel(); else if (rests(g)) why('graphTwo'); else FM.simpleTools.openGraph(keyL); });
  }
  let rowWas = '', rowOf = '', rowSoon = 0;
  function rowHere() {
    const k = subFor && subFor.key, L = k && subFor.id ? FM.layerById(FM.scene, subFor.id) : null; if (!L) return '';
    const at = p => p && p.kf ? +(+FM.evalProp(p, FM.time || 0) || 0).toFixed(4) : '', T = L.transform || {};
    if (k === 'opacity' || k === 'transform') return [T.x, T.y, T.scale, T.rotation, T.opacity].map(at).join();
    const V = k === 'volume' && rowOf ? FM.layerById(FM.scene, rowOf) : null; return V ? at(V.volume) : '';
  }
  function rowMoved() {
    if (rowSoon || FM.playing || segDrag || rowHere() === rowWas) return;
    rowSoon = setTimeout(() => { rowSoon = 0; if (isSimple() && !FM.playing && !segDrag && rowHere() !== rowWas) FM.simpleTools.sync(); }, 90);
  }
  let gr = { id: '', part: null, own: '' }, grBox = null, grWant = null;
  const GR_LO = -0.7, GR_HI = 1.7;
  const grHolder = l => l && FM.spine.keyHolder ? FM.spine.keyHolder(l, FM.spine.canTransform(l) ? null : FM.spine.read(FM.scene)) : null;
  function grPart(H) {
    const S = FM.spine, t = FM.time || 0, half = FM._halfFrame(), same = q => !!gr.part && Math.abs(q[0] - gr.part[0]) < half && Math.abs(q[1] - gr.part[1]) < half;
    const was = S.keyParts(H).find(same), now = was && (FM.playing || (t >= was[0] - half && t <= was[1] + half)) ? was : S.keyPartAt(H, t);
    if (!now || !same(now)) gr.own = '';
    return (gr.part = now);
  }
  const grAgain = () => { if (panelKind === 'graph' && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  function grMoved() {
    const p = gr.part, H = keyH ? FM.layerById(FM.scene, keyH) : null, t = FM.time || 0, half = FM._halfFrame(); if (panelKind !== 'graph' || FM.playing || !p || !H || (t >= p[0] - half && t <= p[1] + half)) return;
    const q = FM.spine.keyPartAt(H, t); if (q && (q[0] !== p[0] || q[1] !== p[1])) grAgain();
  }
  function graphPanel(root, l) {
    const S = FM.spine, w = W(), names = w.graphs || {}, H = grHolder(l), part = H ? grPart(H) : null; if (!part) return false;
    const is = S.easeOn(H, part), q = is.key; if (!q) return false;
    if (gr.own && gr.own !== 'custom' && is.kind !== gr.own && !(gr.own === 'linear' && is.kind === 'custom')) gr.own = '';
    const shown = grShown(is), mine = shown && grMine(is);
    const box = el('div', 'sm-look sm-mtp sm-kgp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs'), name = gr.own ? (mine ? mine.name : names[gr.own] || gr.own) : w.graph || 'Graph';
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name); head.append(panelBack(), el('span', 'sm-mtp-t', name));
    if (gr.own) {
      const custom = gr.own === 'custom', plain = custom ? 'easeInOut' : gr.own, text = q => JSON.stringify([q.e, q.bez, q.ez]);
      const first = custom ? String(S.easeOwn(q, 'custom')) === String(S.easeOwn(null, 'custom')) : text(q) === text(S.easeAs(plain));
      const key = (look, label, off, run) => { const b = el('button', 'sm-kg-r', label); b.type = 'button'; b.dataset.look = look; if (off) b.setAttribute('aria-disabled', 'true'); b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') run(); }); head.appendChild(b); };
      key('graph-reset', w.reset || 'Reset', first, () => grLand(plain, null)); key('graph-save', w.lookSave || 'Save', !shown || !!mine, grSave);
    } else {
      const s = el('span', 'sm-kg-s'), a = el('span', 'sm-kg-a'); a.innerHTML = TR_ARROW;
      s.append(el('span', '', capTime(part[0])), a, el('span', '', capTime(part[1]))); head.appendChild(s);
    }
    box.append(head, gr.own ? grCurve(is.key) : grEight(is, mine)); root.appendChild(box);
    if (grBox && !gr.own) { grBox._show(); grBox._go(); }
    const ae = document.activeElement, f = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null;
    if (f) f.focus({ preventScroll: true });
    return true;
  }
  const grShown = is => !is.kind || (gr.own === 'custom' && (is.kind === 'bounce' || is.kind === 'elastic')) ? null : FM.spine.curveOf(is.key);
  const grNow = () => { const H = grHolder(FM.layerById(FM.scene, gr.id)), part = H ? grPart(H) : null; return part ? FM.spine.easeOn(H, part) : null; };
  const grMine = is => is && is.kind ? FM.spine.curveKept(is.key) : null;
  const grWhy = why => { const w = W(); return why === 'full' ? w.curveFull || 'You have 60 saved curves. Delete one first' : why === 'storage' ? w.lookSaveStorage || 'No room left on this device. Nothing was saved' : why === 'name' ? w.lookSaveName || 'Give it a name' : w.curveGone || 'That curve was deleted'; };
  const GR_OWN = [0.75, 0, 0.25, 1];
  function grEight(is, mine) {
    const names = W().graphs || {}, S = FM.spine, my = S.curvesRead(), sig = JSON.stringify(my);
    if (!grBox || grBox._sig !== sig) {
      const grid = el('div', 'sm-trk-r' + (1 + my.length + S.GRAPHS.length > 10 ? ' sm-kg-3' : '')), put = (key, kind, label, run, c) => {
        const b = tool({ id: 'graph-' + key, cls: 'sm-tool sm-tr-tile', label: label, icon: null, pressed: false, run: run }), p = el('span', 'sm-tr-pic'), m = el('span', 'sm-kg-m');
        b.dataset.look = 'graph-' + key; p.dataset.kind = kind; p.setAttribute('aria-hidden', 'true'); m.innerHTML = svg('fxset');
        p.append(document.createElement('canvas'), m); b.insertBefore(p, b.firstChild); if (c) { p._own = c.own; grHeld(b, c); } grid.appendChild(b);
      };
      grBox = el('div', 'sm-trk sm-kg'); grBox._sig = sig;
      put('custom', 'custom', names.custom || 'Custom', () => grPick('custom'));
      my.forEach(c => put('my-' + c.id, c.kind, c.name, b => { if (b._held) b._held = false; else grPick(c.kind, c); }, c));
      S.GRAPHS.forEach(k => put(k, k, names[k] || k, () => grPick(k)));
      grBox.appendChild(grid); trMove(grBox, grPaint);
    }
    const lit = 'graph-' + (mine ? 'my-' + mine.id : is.kind);
    grBox.querySelectorAll('.sm-tr-tile').forEach(b => {
      const p = b.querySelector('.sm-tr-pic'), on = b.dataset.look === lit, custom = p.dataset.kind === 'custom', first = custom && !p._own; b.setAttribute('aria-pressed', String(on));
      p._arms = first ? (on ? S.easeOwn(is.key, 'custom') : GR_OWN) : null;
      p._f = S.easeFn(on ? is.key : S.easeAs(p.dataset.kind, first ? GR_OWN : p._own)); p._ink = '';
    });
    return grBox;
  }
  function grPaint(c, cv, p, n) {
    const pic = cv.parentNode, f = pic._f || (() => 0), m = n * 0.13, X = x => m + x * (n - 2 * m), Y = y => n - m - (y + 0.35) / 1.7 * (n - 2 * m);
    if (!pic._ink && pic.isConnected) pic._ink = getComputedStyle(pic).color;
    c.strokeStyle = c.fillStyle = pic._ink || '#8a857c'; c.lineWidth = n * 0.03; c.lineJoin = c.lineCap = 'round';
    c.beginPath(); for (let i = 0; i <= 64; i++) { const x = i / 64; c[i ? 'lineTo' : 'moveTo'](X(x), Y(f(x))); } c.stroke();
    const a = pic._arms;
    if (a) {
      c.globalAlpha = 0.55; c.lineWidth = n * 0.02; c.beginPath(); c.moveTo(X(0), Y(0)); c.lineTo(X(a[0]), Y(a[1])); c.moveTo(X(1), Y(1)); c.lineTo(X(a[2]), Y(a[3])); c.stroke(); c.globalAlpha = 1;
      [0, 2].forEach(i => { c.beginPath(); c.arc(X(a[i]), Y(a[i + 1]), n * 0.065, 0, Math.PI * 2); c.fill(); }); return;
    }
    c.beginPath(); c.arc(X(p), Y(f(p)), n * 0.07, 0, Math.PI * 2); c.fill();
  }
  function grPick(k, c) {
    const is = grNow(), mine = grMine(is); if (!is) return;
    if (c ? !mine || mine.id !== c.id : k !== 'custom' && (mine || is.kind !== k)) { grLand(k, c ? c.own : null, c && c.name); return; }
    grWant = null; if (FM.playing && FM.pause) FM.pause();
    gr.own = k; lookFocus = 'graph-dot-0'; grAgain();
  }
  function grTile() { const own = gr.own, is = grNow(), mine = grMine(is); return 'graph-' + (mine ? 'my-' + mine.id : own === 'custom' || !is ? own : is.kind || own); }
  function grSave() {
    const is = grNow(), w = W(); if (!is || !grShown(is)) return;
    const res = FM.spine.curveSave(is.key); FM.spine.say(res.ok ? (w.curveSaved ? w.curveSaved(res.curve.name) : 'Saved') : grWhy(res.why)); lookFocus = 'graph-save'; grAgain();
  }
  function grHeld(b, c) {
    let t = 0, x = 0, y = 0; const stop = () => { clearTimeout(t); t = 0; };
    b.addEventListener('pointerdown', e => { stop(); b._held = false; if (e.button) return; x = e.clientX; y = e.clientY; t = setTimeout(() => { t = 0; b._held = true; grMenu(b, c); }, 520); });
    b.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 8) stop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => b.addEventListener(k, stop));
    b.addEventListener('contextmenu', e => { e.preventDefault(); if (b._held) return; b._held = !!t; stop(); grMenu(b, c); });
  }
  function grMenu(b, c) {
    const w = W(), S = FM.spine, r = b.getBoundingClientRect(), done = (res, look) => { if (!res.ok) S.say(grWhy(res.why)); lookFocus = look; grAgain(); }; if (!FM.contextMenu || !FM.ask) return;
    FM.contextMenu.show(r.left, r.bottom + 4, [
      { label: w.lookRename || 'Rename', action: () => { FM.ask({ title: w.curveRenameAsk || 'Rename curve', ok: w.lookRename || 'Rename', input: { value: c.name } }).then(to => { if (to != null) done(S.curveRename(c.id, to), 'graph-my-' + c.id); }); } },
      { label: w.lookDelete || 'Delete', danger: true, action: () => { FM.ask({ title: w.lookDeleteAsk ? w.lookDeleteAsk(c.name) : 'Delete this curve?', ok: w.lookDelete || 'Delete', danger: true }).then(yes => { if (yes) done(S.curveDelete(c.id), 'graph-custom'); }); } }
    ], { right: r.right, above: r.top, from: r, opener: b });
  }
  function grLand(kind, own, said) {
    const id = gr.id, part = gr.part, me = grWant = {}; if (!part) return;
    Promise.resolve(FM.spine.cmd.ease(id, part, kind, own, said)).then(ok => {
      const l = FM.layerById(FM.scene, id); if (!ok) { grAgain(); return; }
      if (!l || grWant !== me || panelKind !== 'graph') return;
      playPart(Math.max(part[0], +l.start || 0), Math.min(part[1], (+l.start || 0) + (+l.duration || 0), (+FM.scene.project.duration || part[1]) - 0.05));
    });
  }
  function grDots(kind) {
    const w = W(), into = (v, a, b) => Math.max(a, Math.min(b, v)), pct = v => Math.round(v * 100) + '%';
    const times = (lo, keep) => ({ name: w.graphTimes || 'How many', lo: lo, hi: 8, step: 0.125, now: o => o.n, at: o => ({ x: o.n / 8, y: 0 }), pull: (o, x) => { const n = into(Math.round(x * 8), lo, 8); return Object.assign({}, o, { n: n }, keep ? keep(o, n) : null); }, says: o => String(o.n) });
    if (kind === 'bounce') { const P = FM.easePreset('bounce', 'ball').points[0]; return [{ name: w.graphHigh || 'How high', lo: 4, hi: 80, now: o => Math.round(o.h * 100), at: P.at, pull: P.drag, says: o => pct(o.h) }, times(1)]; }
    if (kind === 'elastic') {
      const past = o => Math.pow(1 - 1 / o.n, 4 * o.d), damp = (n, v) => into(Math.log(into(v, 1e-3, 0.6)) / (4 * Math.log(1 - 1 / n)), 0.15, 3);
      return [{ name: w.graphPast || 'How far past', lo: 0, hi: 60, now: o => Math.round(past(o) * 100), at: o => ({ x: 1 / o.n, y: 1 + past(o) }), pull: (o, x, y) => (o.n < 2 ? o : Object.assign({}, o, { d: damp(o.n, y - 1) })), says: o => pct(past(o)) },
        times(2, (o, n) => (o.n < 2 ? null : { d: damp(n, past(o)) }))];
    }
    return [0, 2].map(i => ({ name: (i ? w.graphIn : w.graphOut) || 'Curve', lo: -65, hi: 165, now: z => Math.round(z[i + 1] * 100), at: z => ({ x: z[i], y: z[i + 1] }),
      pull: (z, x, y) => { const q = z.slice(); q[i] = into(x, 0, 1); q[i + 1] = into(y, -0.65, 1.65); return q; },
      says: z => pct(z[i]) + ', ' + pct(z[i + 1]) }));
  }
  function grCurve(key) {
    const S = FM.spine, kind = gr.own, dots = grDots(kind), arms = kind !== 'bounce' && kind !== 'elastic', box = el('div', 'sm-kgc'), f2 = v => (Math.round(v * 100) / 100).toString(), Y = y => (GR_HI - y) / (GR_HI - GR_LO) * 100;
    box.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="sm-kgc-l"/><path class="sm-kgc-a"/><path class="sm-kgc-c"/></svg>';
    const line = q => box.querySelector('.sm-kgc-' + q), was = S.easeOwn(key, kind); let own = was, pulled = false;
    line('l').setAttribute('d', 'M0 ' + f2(Y(0)) + 'H100M0 ' + f2(Y(1)) + 'H100');
    const knobs = dots.map((q, i) => { const k = el('div', 'sm-kgc-k'); k.tabIndex = 0; k.dataset.look = 'graph-dot-' + i; k.setAttribute('role', 'slider'); k.setAttribute('aria-label', q.name); k.setAttribute('aria-valuemin', q.lo); k.setAttribute('aria-valuemax', q.hi); box.appendChild(k); return k; });
    const draw = () => {
      const f = S.easeFn(pulled || kind === 'custom' ? S.easeAs(kind, own) : key), at = dots.map(q => q.at(own)); let d = '';
      for (let i = 0; i <= 200; i++) d += (i ? 'L' : 'M') + f2(i / 2) + ' ' + f2(Y(f(i / 200)));
      line('c').setAttribute('d', d);
      line('a').setAttribute('d', arms ? 'M0 ' + f2(Y(0)) + 'L' + f2(at[0].x * 100) + ' ' + f2(Y(at[0].y)) + 'M100 ' + f2(Y(1)) + 'L' + f2(at[1].x * 100) + ' ' + f2(Y(at[1].y)) : '');
      knobs.forEach((k, i) => { k.style.left = f2(at[i].x * 100) + '%'; k.style.top = f2(Y(at[i].y)) + '%'; k.setAttribute('aria-valuenow', dots[i].now(own)); k.setAttribute('aria-valuetext', dots[i].says(own)); });
    };
    const land = i => {
      if (!pulled) return;
      const near = v => Math.round(v * 1000) / 1000, z = Array.isArray(own) ? own.map(near) : Object.keys(own).reduce((o, k) => { o[k] = near(own[k]); return o; }, {});
      lookFocus = 'graph-dot-' + i; grLand(kind, z);
    };
    knobs.forEach((k, i) => {
      let pid = null, dx = 0, dy = 0;
      k.addEventListener('pointerdown', e => {
        if (pid !== null || (e.button || 0) > 0) return;
        const r = k.getBoundingClientRect(); pid = e.pointerId; dx = e.clientX - (r.left + r.width / 2); dy = e.clientY - (r.top + r.height / 2);
        try { k.setPointerCapture(pid); } catch (err) {}
        grWant = null; if (FM.playing && FM.pause) FM.pause();
      });
      k.addEventListener('pointermove', e => {
        if (e.pointerId !== pid) return;
        const r = box.getBoundingClientRect(); own = dots[i].pull(own, (e.clientX - dx - r.left) / Math.max(1, r.width), GR_HI - (e.clientY - dy - r.top) / Math.max(1, r.height) * (GR_HI - GR_LO)); pulled = true; draw();
      });
      k.addEventListener('pointerup', e => { if (e.pointerId === pid) { pid = null; land(i); } });
      k.addEventListener('pointercancel', e => { if (e.pointerId === pid) { pid = null; own = was; pulled = false; draw(); } });
      k.addEventListener('keydown', e => {
        const s = (dots[i].step || 0.02) * (e.shiftKey ? 5 : 1), m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (!m) return;
        e.preventDefault(); e.stopPropagation(); const a = dots[i].at(own); own = dots[i].pull(own, a.x + (dots[i].step ? m[0] || m[1] : m[0]), a.y + m[1]); pulled = true; draw();
      });
      k.addEventListener('keyup', e => { if (/^Arrow/.test(e.key)) { e.stopPropagation(); land(i); } });
    });
    draw();
    return box;
  }
  function matchMini(cv, layer, i) {
    const own = demoOn() ? null : FM.spine.matchShots(layer, false, true)[0], x = own || (FM.trShots ? FM.trShots(160, 90)[i % 2] : null), g = cv.getContext('2d'), n = cv.width;
    g.fillStyle = '#000000'; g.fillRect(0, 0, n, n);
    if (x) { const z = Math.max(n / x.width, n / x.height); try { g.drawImage(x, (n - x.width * z) / 2, (n - x.height * z) / 2, x.width * z, x.height * z); } catch (e) {} }
    return !!own;
  }
  let matchAt = { id: '', left: 0 };
  function matchPanel(root, l) {
    const S = FM.spine, w = W(), id = l.id, now = S.matchOf(l), R = S.read(FM.scene), box = el('div', 'sm-look sm-mtp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs'), name = w.matchHead || 'Match colour';
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    head.append(panelBack(), el('span', 'sm-mtp-t', name)); box.appendChild(head);
    const list = S.matchRefs(R, id).map((to, i) => {
      const cv = el('canvas', 'sm-look-th'), L = FM.layerById(FM.scene, to); cv.width = cv.height = 160; cv.setAttribute('aria-hidden', 'true');
      if (!matchMini(cv, L, i) && L.type === 'video' && FM.buildClipStrip && !demoOn()) { const m = FM.media.get(to); if (m && m.stripFrames === undefined) FM.buildClipStrip(m, 8).then(() => { if (cv.isConnected) matchMini(cv, L, i); }).catch(() => {}); }
      return { key: 'mt-' + to, name: S.itemWord(L, R), on: !!now && now.from === to, pic: cv, run: () => S.cmd.match(id, to) };
    });
    bgTiles(box, [{ key: 'mt-none', name: w.matchNone || 'None', on: !now, pic: bgGlyph('none'), run: () => S.cmd.match(id, null) }].concat(list));
    if (now) {
      const row = el('div', 'sm-look-row'), rng = el('input', 'sm-look-r'), val = el('span', 'sm-look-v', now.v + '%'), label = w.matchStrength || 'Strength';
      rng.type = 'range'; rng.min = '0'; rng.max = '100'; rng.step = '1'; rng.value = String(now.v); rng.dataset.look = 'r-match'; rng.setAttribute('aria-label', label); rangeP(rng);
      rng.addEventListener('input', () => {
        const v = Math.round(parseFloat(rng.value)), Lx = FM.layerById(FM.scene, id);
        val.textContent = v + '%'; rangeP(rng);
        if (!S.matchOf(Lx)) return;
        if (!lookDrag || lookDrag.id !== id) { lookUndrag(); lookDrag = { id: id, pre: JSON.stringify(Lx.effects || [], FM.jsonReplacer), last: null }; }
        Lx.effects.filter(S.isMatch).forEach(f => { FM.shiftProp(f.params, 'mix', v, FM.time || 0, { min: 0, max: 100 }); });
        lookDrag.last = JSON.stringify(Lx.effects || [], FM.jsonReplacer);
        if (FM.requestRender) FM.requestRender();
      });
      rng.addEventListener('change', () => { const v = Math.round(parseFloat(rng.value)); lookUndrag(); if (v !== now.v) S.cmd.matchMix(id, v); });
      row.append(el('span', 'sm-look-l', label), rng, val); box.appendChild(row);
    }
    root.appendChild(box);
    const strip = box.querySelector('.sm-look-strip'), on = strip.querySelector('[aria-pressed="true"]'), off = on ? on.offsetLeft - strip.offsetLeft : 0;
    if (matchAt.id !== id) matchAt = { id: id, left: off + 100 > strip.clientWidth ? off - 112 : 0 };
    strip.scrollLeft = matchAt.left;
    strip.addEventListener('scroll', () => { if (strip.isConnected) matchAt = { id: id, left: strip.scrollLeft }; }, { passive: true });
    const ae = document.activeElement, f = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null;
    if (f) f.focus({ preventScroll: true });
  }
  const ON_CLIP = { mask: { look: 'mk-', can: l => !!FM.spine.canMask && FM.spine.canMask(l), of: l => FM.spine.maskOf(l), put: (l, to, op) => FM.spine.maskPut(l, to, op), step: (id, op) => FM.spine.cmd.mask(id, op) } };
  let clipDrag = null, clipRows = [];
  const clipText = (L, on) => JSON.stringify(on.text ? on.text(L) : [L.masks || null, L.effects || []], FM.jsonReplacer), clipHas = (l, on) => !!(on.is || on.of)(l);
  function clipUndrag() {
    if (!clipDrag) return;
    const d = clipDrag, L = FM.layerById && FM.scene ? FM.layerById(FM.scene, d.id) : null; clipDrag = null; if (FM.simpleMarks) FM.simpleMarks.cancel();
    if (L && clipText(L, d.on) === d.last) { const p = JSON.parse(d.pre); if (d.on.back) d.on.back(L, p); else { if (p[0]) L.masks = p[0]; else delete L.masks; L.effects = p[1]; } }
    if (FM.requestRender) FM.requestRender();
  }
  function clipTry(id, op, kind) {
    if (id == null) { clipUndrag(); clipRows.forEach(f => f()); return; }
    const L = FM.layerById(FM.scene, id), on = ON_CLIP[kind], now = on.of(L); if (!now) return;
    if (!clipDrag || clipDrag.id !== id) { lookUndrag(); clipDrag = { id: id, on: on, pre: clipText(L, on), last: '' }; }
    on.put(L, Object.assign({}, now, op), op); clipDrag.last = clipText(L, on); clipRows.forEach(f => f());
    if (FM.requestRender) FM.requestRender();
  }
  function pageRow(id, kind, key, label, lo, hi, say) {
    const read = () => { const n = ON_CLIP[kind].of(FM.layerById(FM.scene, id)); return n ? n[key] : null; }, row = el('div', 'sm-look-row'), rng = el('input', 'sm-look-r'), val = el('span', 'sm-look-v');
    const show = v => { val.textContent = say ? say(v) : String(v); if (say) rng.setAttribute('aria-valuetext', val.textContent); rangeP(rng); }, put = v => { rng.value = String(v); show(v); };
    rng.type = 'range'; rng.min = String(lo); rng.max = String(hi); rng.step = '1'; rng.dataset.look = 'r-' + kind + '-' + key; rng.setAttribute('aria-label', label); put(Math.round(read()));
    rng.addEventListener('input', () => { const v = Math.round(parseFloat(rng.value)); show(v); clipTry(id, { [key]: v }, kind); });
    const back = () => { const n = rng.isConnected ? read() : null; if (n != null && Math.round(n) !== +rng.value) put(Math.round(n)); }; clipRows.push(back);
    rng.addEventListener('change', () => { const v = Math.round(parseFloat(rng.value)); clipUndrag(); Promise.resolve(ON_CLIP[kind].step(id, { [key]: v })).then(back); }); sureChange(rng);
    row.append(el('span', 'sm-look-l', label), rng, val); return row;
  }
  function clipPage(l, kind, name, del) {
    clipRows = []; const S = FM.spine, on = ON_CLIP[kind], box = el('div', 'sm-look sm-mtp sm-mkp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name); box.dataset.page = kind; head.append(panelBack(), el('span', 'sm-mtp-t', name), el('span', 'sm-mk-w', S.itemWord(l, S.read(FM.scene)).replace(/^the (.)/, (m, c) => c.toUpperCase())));
    if (clipHas(l, on)) { const x = el('button', 'sm-fxp-x'); x.type = 'button'; x.dataset.look = on.look + 'off'; x.title = del; x.setAttribute('aria-label', del); x.innerHTML = svg('delete'); x.addEventListener('click', () => on.step(l.id, { off: true })); head.appendChild(x); }
    box.appendChild(head); return box;
  }
  function clipGrid(box, l, kind, list, draw) {
    const on = ON_CLIP[kind], now = on.of(l), desk = railOn(), grid = el('div', 'sm-mk'), src = document.createElement('canvas'), tiles = []; src.width = src.height = 180;
    list.forEach(q => {
      const b = el('button', 'sm-look-tile'), cv = el('canvas', 'sm-look-th'); b.type = 'button'; b.dataset.look = on.look + q[0]; b.setAttribute('aria-pressed', String(!!now && now.k === q[0])); cv.width = 180; cv.height = desk ? 180 : 120; cv.setAttribute('aria-hidden', 'true');
      b.append(cv, el('span', 'sm-look-name', q[1])); b.addEventListener('click', e => { e.stopPropagation(); on.step(l.id, { k: q[0] }); }); grid.appendChild(b); tiles.push([cv, q[0]]);
    });
    const paint = () => { const ok = matchMini(src, on.bare ? on.bare(l) : l, 0); tiles.forEach(t => draw(t[0], src, t[1])); return ok; };
    if (!paint() && l.type === 'video' && FM.buildClipStrip && !demoOn()) { const m = FM.media.get(l.id); if (m && m.stripFrames === undefined) FM.buildClipStrip(m, 8).then(() => { if (grid.isConnected) paint(); }).catch(() => {}); }
    box.appendChild(grid);
  }
  function clipShow(root, box, l, kind) {
    root.appendChild(box); if (FM.simpleMarks) FM.simpleMarks.show(l.id, kind);
    const ae = document.activeElement, f = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null; if (f) f.focus({ preventScroll: true });
  }
  function clipTool(l, kind, label, title) { const on = ON_CLIP[kind]; return on && on.can(l) ? { id: kind, label: label, icon: kind, title: title, pressed: clipHas(l, on), run: () => FM.simpleTools.openOnClip(kind, l.id) } : null; }

  function maskTile(cv, src, k) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.drawImage(src, 0, (h - w) / 2, w, w);
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); FM.buildSubPath(g, FM.masks.shapePath({ k: k, x: 0, y: 0, z: k === 'strip' ? 1 : 1.08, r: k === 'split' ? 12 : 0, a: 1 }), true, p => [w / 2 + p[0] * h, h / 2 + p[1] * h]); g.fill();
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
  }
  const maskTool = l => clipTool(l, 'mask', W().mask || 'Mask', W().maskTitle);
  function maskPanel(root, l) {
    const S = FM.spine, w = W(), id = l.id, now = S.maskOf(l), names = w.maskNames || {}, box = clipPage(l, 'mask', w.maskHead || 'Mask', w.maskDel || 'Take the mask off');
    clipGrid(box, l, 'mask', FM.masks.SHAPES.map(k => [k, names[k] || k]), maskTile);
    if (now) {
      box.appendChild(pageRow(id, 'mask', 'soft', w.maskSoft || 'Soft edge', 0, 100));
      const flip = el('div', 'sm-look-row sm-mk-out'), sw = el('button', 'sm-sos-sw sm-mk-sw'), tg = el('span', 'sm-sos-tg'), out = w.maskOut || 'Inside out'; sw.type = 'button'; sw.dataset.look = 'mk-out'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(now.out)); sw.setAttribute('aria-label', out);
      tg.appendChild(el('i')); sw.appendChild(tg); sw.addEventListener('click', e => { e.stopPropagation(); S.cmd.mask(id, { out: !now.out }); }); flip.append(el('span', 'sm-look-l', out), sw); box.appendChild(flip);
    }
    clipShow(root, box, l, 'mask');
  }
  let fineNow = null;
  const fineAt = (f, p) => (f.key === 'zoom' ? 100 * Math.pow(4, p / 100) : f.hi * (0.3 * p / 100 + 0.7 * Math.pow(p / 100, 3)));
  function finePlace(f, v) {
    if (f.key === 'zoom') return 100 * Math.log(Math.max(0.01, v) / 100) / Math.log(4);
    let a = 0, b = 1000; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (fineAt(f, m) < Math.abs(v)) a = m; else b = m; }
    return v < 0 ? -a : a;
  }
  function fineTryOn(id, key, v) {
    const L = FM.layerById(FM.scene, id); if (!L || !L.transform) return;
    if (!segDrag || segDrag.id !== id || segDrag.key !== 'fine-' + key) {
      segUndrag(); const ks = Array.from(new Set(dragKeys(L, 'x').concat(['x', 'y', 'scale', 'rotation', 'rotationX', 'rotationY'])));
      segDrag = { id: id, key: 'fine-' + key, ks: ks, pre: dragShot(L, ks), last: null };
    }
    FM.spine.finePut(L, key, v); segDrag.last = dragShot(L, segDrag.ks);
    if (FM.requestRender) FM.requestRender();
    if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
  }
  function fineRow(box, id, f, name) {
    const S = FM.spine, row = el('div', 'sm-look-row'), r = el('input', 'sm-look-r'), val = el('span', 'sm-look-v'), one = v => Math.round(v * 10) / 10 || 0;
    const o = { key: 'fine-' + f.key, id: id, cls: 'sm-fn-in', label: name, shown: '', now: f.mid, lo: f.lo, hi: f.hi, step: '0.1', mode: f.lo < 0 ? 'text' : 'decimal', round: one, set: v => S.cmd.fine(id, { key: f.key, v: v }) };
    let now = f.mid, cur = f.mid, down = false, keys = false;
    r.type = 'range'; r.step = '0.5'; r.min = '-100'; r.max = '100'; r.dataset.look = 'r-fine-' + f.key; r.setAttribute('aria-label', name);
    const show = (v, knob) => {
      cur = v; val.textContent = S.fineText(f.key, v); r.setAttribute('aria-valuetext', val.textContent); if (val.hasAttribute('role')) val.setAttribute('aria-label', name + ', ' + val.textContent);
      if (knob) r.value = String(finePlace(f, v)); rangeP(r);
    };
    const land = () => { segUndrag(); if (Math.abs(cur - now) > 1e-6) Promise.resolve(S.cmd.fine(id, { key: f.key, v: cur })).then(ok => { if (!ok && r.isConnected) show(now, true); }); };
    const held = knobHold(r, p => Math.round(p * 2) / 2);
    r.addEventListener('pointerdown', () => { down = true; }); ['pointerup', 'pointercancel'].forEach(n => r.addEventListener(n, () => setTimeout(() => { down = false; }, 0)));
    r.addEventListener('input', () => {
      if (!held()) { rangeP(r); return; }
      const p = +r.value; let v = Math.max(o.lo, Math.min(o.hi, Math.round(fineAt(f, p)))), caught = false;
      if (down && Math.abs(p) < 3) { v = f.mid; caught = true; }
      if (down && f.key === 'turn') { const q = Math.round(v / 90) * 90; if (q && q >= o.lo && Math.abs(v - q) < 3) { v = q; caught = true; } }
      show(v, caught); fineTryOn(id, f.key, v);
    });
    r.addEventListener('change', land); sureChange(r);
    r.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowUp: 1, PageUp: 10, ArrowLeft: -1, ArrowDown: -1, PageDown: -10 }[e.key]; if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); keys = true; show(Math.max(o.lo, Math.min(o.hi, Math.round(cur) + d)), true); fineTryOn(id, f.key, cur);
    });
    const lift = () => { if (keys) { keys = false; land(); } }; r.addEventListener('keyup', lift); r.addEventListener('blur', lift);
    row.append(el('span', 'sm-look-l', name), r, val); box.appendChild(row); let typed = false;
    return n => {
      now = one(n[f.key]); o.now = now; o.shown = S.fineText(f.key, now);
      o.lo = f.key === 'turn' ? f.lo : f.key === 'zoom' ? Math.max(1, Math.min(10, Math.floor(now))) : Math.min(f.lo, Math.floor(now)); o.hi = Math.max(f.hi, Math.ceil(now));
      const end = Math.max(100, Math.ceil(Math.max(Math.abs(finePlace(f, now)), f.key === 'zoom' ? 0 : finePlace(f, Math.max(Math.abs(f.lo), f.hi))))); r.min = String(-end); r.max = String(end);
      if (!typed) { typed = true; typeValue(row, val, o); }
      show(now, true);
    };
  }
  function finePanel(root, l) {
    const S = FM.spine, w = W(), id = l.id, names = w.fineNames || {}, name = w.fine || 'Fine-tune', box = el('div', 'sm-look sm-mtp sm-fnp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs'), x = el('button', 'sm-look-reset sm-fn-x', w.reset || 'Reset');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name); x.type = 'button'; x.dataset.look = 'fn-reset'; x.title = w.fineReset || '';
    x.addEventListener('click', e => { e.stopPropagation(); if (x.getAttribute('aria-disabled') !== 'true') S.cmd.fine(id, { reset: true }); });
    head.append(panelBack(), el('span', 'sm-mtp-t', name), x); box.appendChild(head);
    const rows = S.FINE.map(f => fineRow(box, id, f, names[f.key] || f.key)); let was = '';
    fineNow = () => {
      const L = FM.layerById(FM.scene, id); if (!L || !L.transform || segDrag || !box.isConnected) return;
      const n = S.fineOf(L), k = JSON.stringify(n); if (k === was) return; was = k;
      rows.forEach(r => r(n)); x.setAttribute('aria-disabled', String(!S.FINE.some(f => Math.abs(n[f.key] - f.mid) > 0.005)));
    };
    root.appendChild(box); fineNow();
    const ae = document.activeElement, q = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null; if (q) q.focus({ preventScroll: true });
  }
  ON_CLIP.light = { look: 'lt-', can: l => !!FM.spine.canLight && FM.spine.canLight(l), of: l => FM.spine.lightOf(l), put: (l, to) => FM.spine.lightPut(l, to), step: (id, op) => FM.spine.cmd.light(id, op),
    bare: l => Object.assign({}, l, { effects: (l.effects || []).filter(f => !FM.spine.isLight(f)) }) };
  function lightTile(cv, src, k) {
    const g = cv.getContext('2d', { willReadFrequently: true }), w = cv.width, h = cv.height; g.drawImage(src, 0, (h - w) / 2, w, w);
    const d = g.getImageData(0, 0, w, h); FM.lightOver(d.data, w, h, k); g.putImageData(d, 0, 0);
  }
  const lightTool = l => clipTool(l, 'light', W().light || 'Lighting', W().lightTitle);
  function lightPanel(root, l) {
    const w = W(), id = l.id, box = clipPage(l, 'light', w.light || 'Lighting', w.lightDel || 'Take the light off');
    clipGrid(box, l, 'light', FM.LIGHTS.map(q => [q.k, q.name]), lightTile);
    if (FM.spine.lightOf(l)) box.append(pageRow(id, 'light', 'strength', w.lightStrength || 'Strength', 0, 100), pageRow(id, 'light', 'size', w.lightSize || 'Size', 0, 100), pageRow(id, 'light', 'warmth', w.lightWarmth || 'Warmth', -100, 100, v => (v > 0 ? '+' + v : String(v))));
    clipShow(root, box, l, 'light');
  }
  let foWish = null, foRun = null, foBar = () => {};
  const foHere = l => (foWish && foWish.id === l.id ? foWish : (foWish = { id: l.id, way: 'view', zoom: Math.round(FM.follow.wish(l)), box: FM.spine.followOf(l) ? null : foFirst(l), tried: null, t: FM.time || 0 })), foDraw = () => { if (isSimple() && panelKind === 'follow' && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  function foFirst(l) {
    const sp = FM.maskSpace(l, FM.time || 0), P = FM.scene.project; if (!sp) return { x: 0, y: 0, w: 0.2, h: 0.2 };
    const q = [[0, 0], [P.width, 0], [P.width, P.height], [0, P.height]].map(p => FM.frameToMask(l, p)), side = (k, n) => { const v = q.map(p => p[k]), a = Math.max(-n / 2, Math.min.apply(null, v)), b = Math.min(n / 2, Math.max.apply(null, v)); return b > a ? [a, b] : [-n / 2, n / 2]; };
    const a = side(0, sp.w), b = side(1, sp.h), r = 0.2 * Math.min(a[1] - a[0], b[1] - b[0]); return { x: (a[0] + a[1]) / 2, y: (b[0] + b[1]) / 2, w: r, h: r };
  }
  const foIs = l => (foRun && foRun.id === l.id && !foRun.stop ? foRun : null);
  function foBox(l) {
    const F = FM.spine.followOf(l), t = FM.time || 0, r = foIs(l), q = foHere(l), his = q.box && (!F || Math.abs(q.t - t) < FM._halfFrame());
    return { box: r ? r.box : q.tried || (his ? q.box : (F && FM.follow.boxAt(l, F, t)) || foFirst(l)), run: !!r };
  }
  const foNow = l => { const F = FM.spine.followOf(l), q = foIs(l) || (F ? { way: F.way, zoom: FM.follow.zoom(l) || 100 } : foHere(l)); return Object.assign({ way: q.way, zoom: q.zoom }, foBox(l)); };
  const foFrame = () => { if (FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update(); };
  ON_CLIP.follow = {
    look: 'fo-', can: l => !!FM.spine.canFollow && FM.spine.canFollow(l), is: l => !!FM.spine.followOf(l), of: foNow, open: id => { const l = FM.layerById(FM.scene, id); foWish = null; if (l && lineOn(l) === 'end') foOnto(l); },
    text: L => [L.transform, L.sm || null], back(L, p) { Object.assign(L.transform, p[0]); if (p[1]) L.sm = p[1]; else delete L.sm; foFrame(); },
    put(L, to) {
      const r = foIs(L); if (r) { r.zoom = to.zoom; return; } const K = FM.follow, t = FM.time || 0, F = FM.spine.followOf(L), q = F || K.toFile(L, to.box, t), f = FM.layerLocalTime(L, t); if (!q || (!F && f == null)) return;
      const G = F || { way: to.way, w: q.w, h: q.h, p: [f, q.x, q.y, 1], at: to.way === 'lock' ? K.stand(L, t, [to.box.x, to.box.y]) : [0, 0] }; K.setZoom(L, to.zoom, t); FM.spine.followPut(L, G); foFrame();
    },
    step(id, op) {
      const l = FM.layerById(FM.scene, id); if (!l) return Promise.resolve(false);
      if (op.off) { if (foRun) foRun.stop = true; const F = FM.spine.followOf(l), q = foHere(l); if (F) { q.box = FM.follow.boxAt(l, F, FM.time || 0); q.t = FM.time || 0; } return FM.spine.cmd.follow(id, op); }
      if (!foIs(l) && FM.spine.followOf(l)) return FM.spine.cmd.follow(id, op);
      Object.assign(foIs(l) || foHere(l), op); foDraw(); return Promise.resolve(true);
    },
    hand(id, op, landed) {
      const l = id == null ? null : FM.layerById(FM.scene, id); if (foWish) foWish.tried = null; if (!l || !op) return;
      const q = foHere(l); if (landed) { q.box = op.box; q.t = FM.time || 0; } else q.tried = op.box;
    }
  };
  function foOnto(l) {
    const t = FM.time || 0, q = foWish && foWish.id === l.id ? foWish : null, f = (FM.scene.project && FM.scene.project.fps) || 30, a = +l.start || 0, z = a + (+l.duration || 0); if (FM.layerLocalTime(l, t) != null) return;
    const k = t < a ? Math.ceil(a * f - 1e-6) / f : (Math.ceil(z * f - 1e-6) - 1) / f; FM.setTime(q && q.box && FM.layerLocalTime(l, q.t) != null ? q.t : k >= a && k < z ? k : a, true);
  }
  const foShown = () => new Promise(done => { requestAnimationFrame(done); setTimeout(done, 80); });
  async function followGo(id, anyway) {
    if (foRun) { foRun.stop = true; await foRun.over; if (foRun || FM.simpleTools.marksFor('follow') !== id) return; }
    const S = FM.spine, l = FM.layerById(FM.scene, id), ro = S.roReason && S.roReason(); if (!l) return;
    if (ro) { S.explain(ro, id); return; }
    if (l.locked === true && !anyway) { S.explain('locked', id, () => followGo(id, true)); return; }
    clipUndrag(); if (FM.playing && FM.pause) FM.pause();
    foOnto(l);
    let ended = null; const scene = FM.scene, t0 = FM.time || 0, now = foNow(l), run = foRun = { id: id, way: now.way, zoom: now.zoom, box: now.box, t: t0, share: 0, stop: false, over: new Promise(done => { ended = done; }) }, there = () => FM.scene === scene && !FM.playing && Math.abs((FM.time || 0) - run.t) < 1e-6;
    const his = () => !run.stop && there() && FM.layerById(scene, id) === l && FM.simpleTools.marksFor('follow') === id;
    const rec = FM.media.get(id), shows = () => JSON.stringify([l.start, l.duration, l.trimStart, l.reversed, l.speed], FM.jsonReplacer), film = shows(), mine = () => his() && FM.media.get(id) === rec && shows() === film;
    foDraw(); let r = null;
    try {
      r = await FM.follow.run(l, FM.follow.toFile(l, now.box, t0) || {}, { old: S.followOf(l), stop: () => !mine(), tell: async (share, t, b, i) => {
        run.share = share; foBar(); if (i % 4 || !mine()) return;
        if (b) run.box = FM.follow.toClip(l, b, t) || run.box; FM.scrubTime(t, true); run.t = FM.time; await foShown();
      } });
    } catch (e) { if (FM.reportError) FM.reportError('Keep in frame', e); }
    const ok = his(), kept = !!(r && r.path) && mine(), back = there(); foRun = null; ended();
    if (back) FM.setTime(t0, true);
    if (kept) { if (foWish) foWish.box = null; await S.cmd.follow(id, { path: r.path, way: run.way, zoom: run.zoom, lost: r.lost }, anyway ? { unlock: true } : {}); }
    else {
      if (foWish && foWish.id === id) { foWish.way = run.way; foWish.zoom = run.zoom; }
      if (ok) S.say((FM.spineWords.lines || {}).followNone || 'Could not follow it');
    }
    foDraw();
  }
  const followTool = l => clipTool(l, 'follow', W().follow || 'Keep in frame', W().followTitle);
  function followPanel(root, l) {
    const w = W(), id = l.id, on = ON_CLIP.follow, now = on.of(l), box = clipPage(l, 'follow', w.follow || 'Keep in frame', w.followDel || 'Stop keeping it in frame'), seg = el('div', 'sm-fxp-seg'), go = el('button', 'sm-fo-go' + (now.run ? ' sm-on' : '')), bar = el('i');
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', w.follow || 'Keep in frame');
    [['view', w.followView || 'In view'], ['lock', w.followLock || 'Locked on']].forEach(q => {
      const b = el('button', 'sm-fxp-b', q[1]); b.type = 'button'; b.dataset.look = 'fo-' + q[0]; b.setAttribute('aria-pressed', String(now.way === q[0])); b.addEventListener('click', e => { e.stopPropagation(); if (on.of(l).way !== q[0]) on.step(id, { way: q[0] }); }); seg.appendChild(b);
    });
    go.type = 'button'; go.dataset.look = 'fo-go'; go.append(bar, el('span', '', now.run ? w.followStop || 'Stop' : w.followGo || 'Follow it'));
    const rest = () => { if (foRun && foRun.id === id && foRun.stop) go.setAttribute('aria-disabled', 'true'); }; rest();
    go.addEventListener('click', e => { e.stopPropagation(); const r = foRun && foRun.id === id ? foRun : null; if (!r) followGo(id); else { r.stop = true; rest(); } });
    foBar = () => { bar.style.width = foRun && foRun.id === id ? (foRun.share * 100).toFixed(1) + '%' : ''; }; foBar();
    box.append(seg, pageRow(id, 'follow', 'zoom', w.followZoom || 'Zoom', Math.min(100, Math.floor(now.zoom)), Math.max(300, Math.ceil(now.zoom)), v => v + '%'), go);
    clipShow(root, box, l, 'follow');
  }
  [['motionBlur', 'mb-'], ['smoothSkin', 'sk-']].forEach(k => {
    ON_CLIP[k[0]] = { look: k[1], can: l => !!FM.spine.fxToggleOk && FM.spine.fxToggleOk(l, k[0]), of: l => FM.spine.fxStrengthOf(l, k[0]), put: (l, to) => FM.spine.fxStrengthPut(l, k[0], to), step: (id, op) => FM.spine.cmd.fxStrength(id, k[0], op) };
  });
  function strengthPanel(root, l, which) {
    const w = W(), id = l.id, on = ON_CLIP[which], now = on.of(l), name = w[which]; if (!now) return false;
    const box = clipPage(l, which, name, w[which + 'Del'] || 'Take it off');
    if (now.way) {
      const seg = el('div', 'sm-fxp-seg'), ways = w.blurWays || {}; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', name);
      ['both', 'footage', 'clip'].forEach(k => {
        const b = el('button', 'sm-fxp-b', ways[k] || k); b.type = 'button'; b.dataset.look = on.look + k; b.setAttribute('aria-pressed', String(now.way === k));
        b.addEventListener('click', e => { e.stopPropagation(); if (now.way !== k) on.step(id, { way: k }); }); seg.appendChild(b);
      });
      box.appendChild(seg);
    }
    box.appendChild(pageRow(id, which, 'strength', w.blurStrength || 'Strength', 0, 100)); clipShow(root, box, l, which); return true;
  }
  let cuRun = null, cuTiles = null, cuT = 0;
  const cuLooks = id => !!cuRun && cuRun.id === id && !cuRun.stop, cuDraw = () => { if (isSimple() && panelKind === 'cutout' && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  const cuAt = l => { const a = +l.start || 0; return Math.max(a, Math.min(FM.time || 0, a + (+l.duration || 0) - 0.5 / ((FM.scene.project && FM.scene.project.fps) || 30))); };
  const cuRests = m => !m || m.kind !== 'video' || !m.el || (m.el.readyState >= 2 && !m.el.seeking && !(FM.seekBusy && FM.seekBusy(m)));
  ON_CLIP.cutout = {
    look: 'co-', can: l => !!FM.spine.canCut && FM.spine.canCut(l), of: l => FM.spine.cutOf(l), put: (l, to) => FM.spine.cutPut(l, to),
    open: id => {
      const l = FM.layerById(FM.scene, id); if (l && lineOn(l) === 'end') { foWish = null; foOnto(l); }
      Promise.resolve().then(() => { const n = FM.layerById(FM.scene, id); if (n && !FM.spine.cutOf(n)) cutSeek(id, 'person'); });
    },
    step: (id, op) => (op.k && !FM.spine.cutOf(FM.layerById(FM.scene, id)) ? cutSeek(id, op.k) : FM.spine.cmd.cut(id, op))
  };
  function cuPic(l, t, w, h, k, whole) {
    const cv = document.createElement('canvas'), f = k ? FM.fxRegistry.makeInstance('cutout') : null, q = whole ? 0 : Math.round((+FM.evalProp((l.transform || {}).rotation || 0, t) || 0) / 90), was = [FM.isolate, FM._fxPreview, FM._fxCompare]; cv.width = w; cv.height = h; if (f) f.params.keep = k === 'background' ? 1 : 0;
    const L = Object.assign({}, l, { effects: f ? [f] : [], behaviors: [], wiggle: null, masks: null, mask: null, blendMode: 'normal', parent: null, visible: true, solo: false, trIn: null, sm: null, fillMode: 'none', stroke: null, colorGrade: null }); if (whole) { delete L.crop; L.flipH = L.flipV = false; }
    const z = FM.layerSize(L), s = q % 2 ? Math.max(w / z.h, h / z.w) : Math.max(w / z.w, h / z.h); L.transform = { x: w / 2, y: h / 2, scale: s, rotation: q * 90, opacity: 1, anchorX: 0.5, anchorY: 0.5 };
    FM.isolate = null; FM._fxPreview = null; FM._fxCompare = null;
    try { FM.renderScene(cv.getContext('2d'), { project: Object.assign({}, FM.scene.project, { width: w, height: h, background: null, sm: null }), layers: [L] }, t); } catch (e) {} finally { FM.isolate = was[0]; FM._fxPreview = was[1]; FM._fxCompare = was[2]; }
    return cv;
  }
  async function cutSeek(id, k, anyway) {
    const S = FM.spine, C = FM.cutout, l = FM.layerById(FM.scene, id), ro = S.roReason && S.roReason(), says = FM.spineWords.lines || {}; if (!l) return false;
    if (cuLooks(id)) { cuRun.k = k; cuDraw(); return true; }
    if (cuRun) cuRun.stop = true;
    if (ro) { S.explain(ro, id); return false; }
    if (l.locked === true && !anyway) { S.explain('locked', id, () => cutSeek(id, k, true)); return false; }
    clipUndrag(); if (FM.playing && FM.pause) FM.pause();
    if (FM.layerLocalTime(l, FM.time || 0) == null) foWish = null; foOnto(l);
    const scene = FM.scene, rec = FM.media.get(id), el = rec && rec.el, film = !!el && rec.kind === 'video', run = cuRun = { id: id, k: k, stop: false }, now = cuAt(l), snap = t => (FM.snapFrame ? FM.snapFrame(t) : t), local = t => FM.layerLocalTime(l, t);
    const his = () => cuRun === run && !run.stop && !FM.playing && FM.scene === scene && FM.layerById(scene, id) === l && FM.media.get(id) === rec && FM.simpleTools.marksFor('cutout') === id;
    let at = null, looked = 0; cuDraw();
    const sees = (pic, t) => { const c = FM.cropOf(l, t); looked++; return C.sees(pic, { tok: {}, who: 'seek', turn: FM.quarterOf(l, t, FM.scene), part: c.full ? null : [c.x / rec.width, c.y / rec.height, (c.x + c.w) / rec.width, (c.y + c.h) / rec.height] }); };
    const drawn = t => { const z = Math.min(1, 960 / Math.max(rec.width, rec.height)); return cuPic(l, t, Math.max(1, Math.round(rec.width * z)), Math.max(1, Math.round(rec.height * z)), '', true); };
    try {
      await foShown(); const rests = cuRests(rec);
      if (his() && el && rests && sees(drawn(now), now)) at = now;
      else if (his() && el && (film || rec.anim)) {
        const ts = [0.1, 0.3, 0.5, 0.7, 0.9].map(q => snap((+l.start || 0) + q * (+l.duration || 0))).filter(t => local(t) != null && !(rests && Math.abs(t - now) < 1e-4)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now)); if (!rests) ts.unshift(now);
        if (!film) { for (const t of ts) { if (!his()) break; if (sees(drawn(t), t)) { at = t; break; } await foShown(); } }
        else {
          rec._away = rests;
          try {
            await FM.eachFrameOf(rec, ts.map(local), async (x, i, there) => { if (there && sees(x, ts[i])) { at = ts[i]; return false; } await foShown(); rec._away = true; }, () => !his());
            if (el.seeking) await new Promise(done => { const n = setTimeout(done, 500); el.addEventListener('seeked', () => { clearTimeout(n); done(); }, { once: true }); });
          } finally { rec._away = false; }
        }
      }
    } catch (e) { if (FM.reportError) FM.reportError('Cut out', e); }
    const ok = his(); if (cuRun === run) cuRun = null;
    if (ok && at != null) { const done = await S.cmd.cut(id, { k: run.k }, at === now ? null : at, anyway ? { unlock: true } : {}); cuDraw(); return done; }
    if (ok) S.say(looked ? says.cutNone || 'No person found' : says.cutWait || 'Can’t cut it out yet · it is still loading');
    cuDraw(); return false;
  }
  function cuPaint() {
    const l = cuTiles && FM.scene ? FM.layerById(FM.scene, cuTiles.id) : null; if (!l) return;
    const on = !!FM.spine.cutOf(l), shot = demoOn() && FM.trShots ? FM.trShots(160, 90)[0] : null;
    ['person', 'background'].forEach(k => {
      const cv = cuTiles[k], g = cv.getContext('2d'), w = cv.width, h = cv.height, q = Math.max(4, Math.round(h / 11)), p = demoOn() ? shot : cuPic(l, cuAt(l), w, h, on ? k : ''), s = p ? Math.max(w / p.width, h / p.height) : 0;
      cuSquares(g, w, h, q); if (p) g.drawImage(p, (w - p.width * s) / 2, (h - p.height * s) / 2, p.width * s, p.height * s);
    });
  }
  function cuSquares(g, w, h, q) { g.fillStyle = '#29292b'; g.fillRect(0, 0, w, h); g.fillStyle = '#333336'; for (let y = 0; y * q < h; y++) for (let x = y % 2; x * q < w; x += 2) g.fillRect(x * q, y * q, q, q); }
  function cuSoon(ms) {
    clearTimeout(cuT); cuT = setTimeout(() => {
      if (!cuTiles || !cuTiles.person.isConnected || !isSimple()) return;
      if (FM.playing || cuLooks(cuTiles.id) || !cuRests(FM.media.get(cuTiles.id))) cuSoon(150); else cuPaint();
    }, ms);
  }
  function cuBehind(cv) {
    const now = FM.spine.bgOf(), g = cv.getContext('2d'), n = cv.width, lay = x => { const s = Math.max(n / x.w, n / x.h); try { g.drawImage(x.el, (n - x.w * s) / 2, (n - x.h * s) / 2, x.w * s, x.h * s); } catch (e) {} };
    cuSquares(g, n, n, n / 4);
    if (now.kind === 'colour') { if (now.colour) { g.fillStyle = now.colour; g.fillRect(0, 0, n, n); } return; }
    if (now.kind === 'picture') { const m = now.layer ? FM.media.get(now.layer.id) : null; if (m && m.el && !demoOn()) lay({ el: m.el, w: m.width, h: m.height }); return; }
    const x = bgShot(), c = document.createElement('canvas'); if (!x) return; c.width = c.height = 4; try { c.getContext('2d').drawImage(x.el, 0, 0, 4, 4); } catch (e) { return; } g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; lay({ el: c, w: 4, h: 4 });
  }
  const cutTool = l => clipTool(l, 'cutout', W().cutout || 'Cut out', W().cutoutTitle);
  function cutPanel(root, l) {
    const w = W(), id = l.id, now = FM.spine.cutOf(l), looks = cuLooks(id), box = clipPage(l, 'cutout', w.cutout || 'Cut out', w.cutDel || 'Take the cut-out off'), grid = el('div', 'sm-mk sm-co'), rest = n => { if (!now) { n.classList.add('sm-co-rest'); (n.querySelector('input') || n).disabled = true; } return n; };
    if (!cuTiles || cuTiles.id !== id) { cuTiles = { id: id }; ['person', 'background'].forEach(k => { const cv = cuTiles[k] = el('canvas', 'sm-look-th'); cv.width = cv.height = 0; cv.setAttribute('aria-hidden', 'true'); }); }
    [['person', w.cutPerson || 'Person'], ['background', w.cutBackground || 'Background']].forEach(q => {
      const b = el('button', 'sm-look-tile'); b.type = 'button'; b.dataset.look = 'co-' + q[0]; b.setAttribute('aria-pressed', String(!!now && now.k === q[0])); if (looks && cuRun.k === q[0]) { b.classList.add('sm-busy'); b.setAttribute('aria-busy', 'true'); }
      b.append(cuTiles[q[0]], el('span', 'sm-look-name', q[1])); b.addEventListener('click', e => { e.stopPropagation(); if (!now || now.k !== q[0]) ON_CLIP.cutout.step(id, { k: q[0] }); }); grid.appendChild(b);
    });
    box.append(grid, rest(pageRow(id, 'cutout', 'edge', w.cutEdge || 'Edge', -100, 100, v => (v > 0 ? '+' + v : String(v)))), rest(pageRow(id, 'cutout', 'soft', w.cutSoft || 'Soft edge', 0, 100)));
    if (FM.spine.read(FM.scene).isMain(id)) {
      const bg = el('button', 'sm-look-row sm-co-bg'), dot = el('canvas', 'sm-co-dot'), end = el('span', 'sm-co-end'), name = w.cutBehind || 'Background'; bg.type = 'button'; bg.dataset.look = 'co-bg'; bg.title = w.backgroundTitle || 'What is behind the video';
      dot.width = dot.height = 44; dot.setAttribute('aria-hidden', 'true'); cuBehind(dot); end.innerHTML = svg('chev'); bg.append(el('span', 'sm-look-l', name), dot, end); bg.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.openBackground(id); }); box.appendChild(rest(bg));
    }
    clipShow(root, box, l, 'cutout');
    let fresh = false; ['person', 'background'].forEach(k => { const cv = cuTiles[k], r = cv.getBoundingClientRect(), W2 = Math.round(r.width * 2) || 344, H2 = Math.round(r.height * 2) || 212; if (cv.width !== W2 || cv.height !== H2) { cv.width = W2; cv.height = H2; fresh = true; } });
    if (fresh) cuPaint(); if (!fresh || looks || !cuRests(FM.media.get(id))) cuSoon(0);
  }
  function beatPanel(root, l) {
    const S = FM.spine, w = W(), id = l.id, name = w.beat || 'Beat', box = el('div', 'sm-look sm-mtp sm-btp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs');
    const no = () => S.explain(S.roReason(), id);
    const key = (cls, look, words, face, run) => { const b = el('button', 'sm-fxp-x ' + cls); b.type = 'button'; b.dataset.look = look; b.title = words; b.setAttribute('aria-label', words); b.innerHTML = face; b.addEventListener('click', run); head.appendChild(b); return b; };
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name); head.append(panelBack(), el('span', 'sm-mtp-t', name)); box.appendChild(head); root.appendChild(box);
    if (railOn() && l.name) head.appendChild(el('span', 'sm-btp-s', l.name));
    if (phone.matches) key('sm-btp-play', 'beat-play', w.beatPlay || 'Play / Pause', svg('play') + svg('pause'), e => {
      const a = FM.layerById(FM.scene, id); if (a && !FM.playing && (FM.time < a.start || FM.time > a.start + a.duration - 0.05)) FM.setTime(a.start);
      FM.togglePlay(e);
    });
    const bin = key('sm-btp-bin', 'beat-off', w.beatOff || 'Take the beats off', svg('delete'), () => {
      const why = S.canArrange(id, { look: true }), off = o => { FM.simpleTools.back(); S.cmd.beat(id, null, o); };
      if (why) S.explain(why, id, why === 'locked' ? () => off({ unlock: true }) : null); else off();
    });
    FM.beat.page(l, box, {
      can: a => S.canBeatCut(a), no: no, step: b => { S.cmd.beat(id, b); }, shown: on => { bin.style.visibility = on ? '' : 'hidden'; },
      cut: async () => {
        const was = FM.beat.places(); if (!(await S.cmd.beatCut(id))) return;
        if (phone.matches && panelKind === 'beat') FM.simpleTools.closePanel();
        FM.beat.slide(was); FM.requestPlay();
      }
    });
    box.querySelectorAll('.beat-page button').forEach((b, i) => { b.dataset.look = 'beat-' + i; });
    const ae = document.activeElement, f = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null;
    if (f) f.focus({ preventScroll: true });
  }

  const bgAgain = () => { if (isSimple() && panelFor === PROJECT && panelKind === 'bg' && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); };
  let bgSeen = '', lookShown = '';
  const bgSig = now => { const n = now || FM.spine.bgOf(); return [n.kind, n.blur, n.colour, n.layer ? n.layer.id : ''].join(); };
  const lookSig = () => { const l = FM.spine.lookLayer ? FM.spine.lookLayer() : null; return l ? l.id + JSON.stringify(l.effects || [], FM.jsonReplacer) : ''; };
  function bgPanel(root) {
    const w = W(), now = FM.spine.bgOf(), box = el('div', 'sm-look sm-bgp'), desk = railOn(), name = w.background || 'Background';
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name); bgSeen = bgSig(now);
    if (desk) {
      box.classList.add('sm-desk');
      const head = el('div', 'sm-lhead'); if (bgBack) head.appendChild(panelBack());
      head.append(el('div', 'sm-lhead-t', name), el('span', 'sm-lhead-s', demoOn() ? '' : projName().slice(0, 80)));
      box.appendChild(head);
    }
    const tabs = el('div', 'sm-look-tabs');
    if (!desk) tabs.appendChild(panelBack());
    [['colour', w.bgTabColour || 'Colour'], ['blur', w.bgTabBlur || 'Blur'], ['picture', w.bgTabPicture || 'Picture']].forEach(t => {
      const b = el('button', 'sm-look-tab', t[1]); b.type = 'button'; b.dataset.tab = t[0]; b.dataset.look = 'bgtab-' + t[0];
      b.setAttribute('aria-pressed', bgTab === t[0] ? 'true' : 'false');
      b.addEventListener('click', e => { e.stopPropagation(); if (bgTab === t[0]) return; bgUndrag(); bgTab = t[0]; bgTop = 0; if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); });
      tabs.appendChild(b);
    });
    box.appendChild(tabs);
    (bgTab === 'blur' ? bgBlurs : bgTab === 'picture' ? bgPictures : bgColours)(box, now);
    root.appendChild(box);
  }
  const capTime = t => { t = Math.round(Math.max(0, +t || 0) * 10) / 10; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  function typeLine(id, cue, atEnd) {
    const L = FM.layerById(FM.scene, id);
    if (!L || !cue) return;
    FM.timeline.seekCue(L, cue, true);
    if (FM.textEdit && FM.textEdit.start) FM.textEdit.start(id, atEnd ? { cue: cue } : { selectAll: true, cue: cue });
  }
  function linesPanel(root, L) {
    const w = W(), S = FM.spine, box = el('div', 'sm-cap');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.editLines || 'Edit lines');
    const top = el('div', 'sm-cap-top');
    const add = el('button', 'sm-cap-add', w.capAddLine || 'Add a line here'); add.type = 'button'; add.dataset.cap = 'add';
    add.addEventListener('click', e => { e.stopPropagation(); S.cmd.captionAdd({ id: L.id }); });
    top.append(panelBack(), add);
    box.appendChild(top);
    const list = el('div', 'sm-cap-list'), cues = (FM.captions && FM.captions.cues) ? FM.captions.cues(L) : [];
    list.setAttribute('role', 'list');
    if (!cues.length) list.appendChild(el('div', 'sm-cap-none', w.capNone || 'No lines yet'));
    cues.forEach((c, i) => {
      const row = el('div', 'sm-cap-row'); row.setAttribute('role', 'listitem');
      const at = capTime((+L.start || 0) + (+c.start || 0)), words = String(c.text == null ? '' : c.text).trim();
      const b = el('button', 'sm-cap-t'); b.type = 'button'; b.dataset.cap = 'line-' + i;
      b.appendChild(el('span', 'sm-cap-time', at));
      b.appendChild(el('span', 'sm-cap-w' + (words ? '' : ' sm-cap-empty'), words || (w.capEmpty || 'Empty')));
      b.setAttribute('aria-label', at + ', ' + (words || w.capEmpty || ''));
      b.addEventListener('click', e => { e.stopPropagation(); typeLine(L.id, c); });
      const x = el('button', 'sm-cap-x'); x.type = 'button'; x.dataset.cap = 'x-' + i;
      x.innerHTML = svg('close');
      x.title = w.capRemove || 'Remove this line'; x.setAttribute('aria-label', (w.capRemove || 'Remove this line') + ', ' + at);
      x.addEventListener('click', e => { e.stopPropagation(); S.cmd.captionRemove(L.id, { start: c.start, end: c.end, text: c.text }); });
      row.append(b, x);
      list.appendChild(row);
    });
    box.appendChild(list);
    root.appendChild(box);
  }
  function linesScrollKeep(root) {
    if (root._smCapScroll) return;
    root._smCapScroll = true;
    root.addEventListener('scroll', () => { if (isSimple() && panelKind === 'lines' && root.querySelector(':scope > :is(.sm-cap, .sm-xcap)')) linesTop = root.scrollTop; }, { passive: true });
  }
  const capDesk = () => isSimple() && !phone.matches && lookOn();
  const XC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const XC_ICO = { plus: '<path d="M12 5.5v13M5.5 12h13"/>', check: '<path d="m5.5 12.5 4.2 4.2 8.8-9.4"/>' };
  let capFieldCue = null, capScrollTo = null;
  let capFocusKey = null;
  function capPage(root, L) {
    const w = W(), S = FM.spine, TE = FM.textEdit;
    const typing = TE && TE.inPlaceField ? TE.inPlaceField(L.id) : null, was = capFieldCue;
    const ae = document.activeElement, lost = !ae || ae === document.body || !ae.isConnected;
    capFieldCue = typing ? typing.cue : null;
    const box = el('div', 'sm-xcap'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.editLines || 'Edit lines');
    box.addEventListener('pointerdown', () => { capFocusKey = null; });
    box.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target.closest('[data-cap], [data-look]'); capFocusKey = t ? (t.dataset.cap || t.dataset.look) : null; });
    const hd = el('div', 'sm-xcap-hd'), back = panelBack();
    back.title = w.capBack || 'Back to the caption tools'; back.setAttribute('aria-label', back.title);
    const h = el('div', 'sm-xcap-h');
    h.append(el('span', 'sm-xcap-k', w.capKicker || 'Layer'), el('span', 'sm-xcap-n', w.captions || 'Captions'));
    const aa = el('button', 'sm-xcap-aa', 'Aa'); aa.type = 'button'; aa.dataset.cap = 'style';
    aa.title = w.capStyleBtn || 'Caption style'; aa.setAttribute('aria-label', aa.title);
    aa.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.openPanel(L.id); });
    const done = el('button', 'sm-xcap-done'); done.type = 'button'; done.dataset.cap = 'done';
    done.innerHTML = XC_SVG + XC_ICO.check + '</svg>';
    done.title = w.done || 'Done'; done.setAttribute('aria-label', done.title);
    done.addEventListener('click', e => {
      e.stopPropagation();
      const kb = document.activeElement === done;
      FM.simpleTools.back();
      const n = kb && tray.querySelector('[data-tool="editlines"]');
      if (n) n.focus({ preventScroll: true });
    });
    hd.append(back, h, el('span', 'sm-xcap-sp'), aa, done);
    const cues = (FM.captions && FM.captions.cues) ? FM.captions.cues(L) : [];
    const lc = el('div', 'sm-xcap-col sm-xcap-lc'), lab = el('div', 'sm-xcap-lab', w.capLines || 'Lines');
    lab.appendChild(el('span', 'sm-xcap-cnt', String(cues.length)));
    const list = el('div', 'sm-xcap-lines'); list.setAttribute('role', 'list');
    if (!cues.length) list.appendChild(el('div', 'sm-xcap-none', w.capNone || 'No lines yet'));
    let fieldRow = null, backRow = null;
    cues.forEach((c, i) => {
      const at = capTime((+L.start || 0) + (+c.start || 0)), words = String(c.text == null ? '' : c.text).trim(), edit = !!typing && typing.cue === c;
      const row = el('div', 'sm-xcap-ln' + (edit ? ' edit' : '')); row.setAttribute('role', 'listitem'); row.dataset.line = String(i);
      const b = el(edit ? 'div' : 'button', 'sm-xcap-b');
      b.appendChild(el('span', 'sm-xcap-tm', at));
      if (edit) {
        const f = el('span', 'sm-xcap-w');
        f.appendChild(typing.input);
        b.appendChild(f);
        fieldRow = row;
      } else {
        b.type = 'button'; b.dataset.cap = 'line-' + i;
        b.appendChild(el('span', 'sm-xcap-w' + (words ? '' : ' sm-xcap-empty'), words || (w.capEmpty || 'Empty')));
        b.setAttribute('aria-label', at + ', ' + (words || w.capEmpty || ''));
        b.addEventListener('click', e => { e.stopPropagation(); capType(L, c); });
        if (was && was === c) backRow = b;
      }
      const x = el('button', 'sm-xcap-x'); x.type = 'button'; x.dataset.cap = 'x-' + i;
      x.innerHTML = svg('close');
      x.title = w.capRemove || 'Remove this line'; x.setAttribute('aria-label', x.title + ', ' + at);
      x.addEventListener('click', e => { e.stopPropagation(); capRemove(L, c); });
      row.append(b, x);
      list.appendChild(row);
    });
    const addRow = el('div', 'sm-xcap-ln add'), add = el('button', 'sm-xcap-b'); add.type = 'button'; add.dataset.cap = 'add';
    add.innerHTML = XC_SVG + XC_ICO.plus + '</svg>';
    add.appendChild(el('span', 'sm-xcap-al', w.capAddLine || 'Add a line here'));
    add.addEventListener('click', e => { e.stopPropagation(); capAdd(L); });
    addRow.appendChild(add); list.appendChild(addRow);
    lc.append(lab, list);
    const vl = el('i', 'sm-xcap-vl'); vl.setAttribute('aria-hidden', 'true');
    const kc = el('div', 'sm-xcap-col sm-xcap-kc'), names = w.capLooks || {}, cur = S.captionLookOf ? S.captionLookOf(L) : '';
    const grid = el('div', 'sm-xcap-looks'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', w.capLooksRow || 'Caption looks');
    (S.CAPTION_LOOKS || []).forEach(look => {
      const nm = names[look.key] || look.key, on = cur === look.key;
      const b = el('button', 'sm-xcap-lk' + (on ? ' on' : '')); b.type = 'button'; b.dataset.look = look.key;
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', (w.capLookA || 'Caption look') + ', ' + nm);
      const plate = el('span', 'sm-xcap-plate'); plate.appendChild(capLookSample(look));
      b.append(plate, el('span', 'sm-xcap-nm', nm));
      b.addEventListener('click', e => { e.stopPropagation(); S.cmd.captionLook(L.id, look.key); });
      grid.appendChild(b);
    });
    kc.append(el('div', 'sm-xcap-lab', w.capLooksRow || 'Caption looks'), grid);
    const cols = el('div', 'sm-xcap-cols');
    cols.append(lc, vl, kc);
    box.append(hd, cols);
    root.appendChild(box);
    if (typing) {
      if (fieldRow && typing.focus && document.activeElement !== typing.input) { try { typing.input.focus({ preventScroll: true }); } catch (_) {} }
      if (fieldRow && was !== typing.cue) capScrollTo = fieldRow;
      if (!fieldRow) Promise.resolve().then(() => { const f = TE.inPlaceField(L.id); if (f && !f.input.isConnected) TE.stop(); });
    } else if (lost) {
      if (backRow) capFocusKey = backRow.dataset.cap;
      const k = capFocusKey;
      const n = k && box.querySelector('[data-cap="' + CSS.escape(k) + '"], [data-look="' + CSS.escape(k) + '"]');
      if (n) n.focus({ preventScroll: true });
    }
  }
  function capType(L, c) {
    const TE = FM.textEdit;
    if (TE && TE.inPlaceGo && TE.inPlaceGo(L.id, c)) return;
    typeLine(L.id, c, true);
  }
  function capRemove(L, c) {
    const TE = FM.textEdit, f = TE && TE.inPlaceField ? TE.inPlaceField(L.id) : null;
    if (f && f.cue === c) { if (TE.inPlaceRemove(L.id)) return; TE.stop(); }
    FM.spine.cmd.captionRemove(L.id, { start: c.start, end: c.end, text: c.text });
  }
  function capAdd(L) {
    const TE = FM.textEdit;
    if (TE && TE.inPlaceAdd && TE.inPlaceAdd(L.id)) return;
    FM.spine.cmd.captionAdd({ id: L.id });
  }
  function segmentTray(id, l, stay) {
    const S = FM.spine, w = W(), list = [], one = S.segmentEffect(l) || !(l.effects || []).length;
    if (one) list.push({ id: 'change', label: w.change || 'Change effect', icon: 'change', run: () => FM.simpleTools.openEffects(id) });
    const f = S.segmentEffect(l), P = f ? S.fxPage(l, f) : null;
    if (P && (P.whens.length || P.dials.length)) list.push({ id: 'fxset', label: w.fxSettings || 'Settings', icon: 'fxset', run: () => FM.simpleTools.openFx(id, S.fxRef(l, f)) });
    list.push({ id: 'strength', label: w.strength || 'Strength', icon: 'strength', run: () => FM.simpleTools.openRow('strength', id) });
    list.push(stay);
    if ((l.effects || []).length) list.push(openFullT(w));
    return secs([list, [{ id: 'delete', label: w.delete || 'Delete', icon: 'delete', run: () => S.cmd.deleteEffect(id) }]]);
  }
  function fxTry(seg, cur, type, name) {
    const S = FM.spine, copy = !!seg && S.isFxl(seg), make = S.wholeKind(type) === 'copy' ? () => S.wholeInst(type) : null;
    if (seg && cur === type) return null;
    if (seg && (copy || !make)) return { id: seg.id, type: type, name: name, swap: true, make: copy ? () => S.wholeInst(type) : null };
    const R = S.read ? S.read(FM.scene) : null, t = FM.time || 0, n = seg ? null : fxNow(PROJECT), rest = seg ? seg.id : n && n.q.tried ? n.L.id : null;
    const e = R && (R.main || []).filter(x => x && !x.slot && t >= (+x.start || 0) - 1e-6 && t < x.end)[0];
    return e ? { id: e.id, type: type, name: name, make: make, rest: rest } : null;
  }
  function fxFill(R, s, run) {
    const S = FM.spine, w = W(), seg = s.id ? FM.layerById(FM.scene, s.id) : null;
    const cur = seg ? ((S.segmentEffect(seg) || {}).type || '') : null;
    const cvs = [];
    run.classList.add('sm-fx-run'); run.setAttribute('role', 'group'); run.setAttribute('aria-label', w.effects || 'Effects');
    if (FM.newLook && FM.newLook.on && FM.newLook.on()) { const [own, all] = fxRowAll(); itemFxTiles(run, own, all); if (all.length) itemFxTop(run, all); return; }
    (S.segmentEffects ? S.segmentEffects() : []).forEach(e => {
      const type = String(e.type), name = String(e.label || e.type);
      const b = tool({ id: 'fx:' + type, label: name, icon: null, pressed: cur == null ? null : cur === type,
        run: () => {
          if (seg) { if (cur !== type) { pickTap = true; try { S.cmd.changeEffect(seg.id, type); } finally { pickTap = false; } } return; }
          const t = FM.time || 0, back = !!(document.activeElement && tray.contains(document.activeElement));
          FM.simpleTools.closeEffects();
          if (back) { const a = tools && tools.querySelector('.sm-tool[data-tool="effects"]'); if (a) a.focus({ preventScroll: true }); }
          S.cmd.addEffect(type, t);
        } });
      b.classList.add('sm-fx-tile');
      const cv = el('canvas', 'sm-fx-th'); cv.setAttribute('aria-hidden', 'true');
      b.insertBefore(cv, b.firstChild);
      run.appendChild(b); cvs.push([cv, type]);
    });
    if (FM.fxThumbs && FM.fxThumbs.mount) lazyTiles(run, cvs, p => FM.fxThumbs.mount(p[0], p[1]));
  }
  function fxChips(run, counts) {
    const box = run.parentNode, tr = box && box.parentNode;
    if (!tr) return;
    const names = fxNames();
    const chips = el('div', 'sm-fx-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', W().effects || 'Effects');
    counts.forEach((n, k) => {
      const c = el('button', 'sm-look-chip sm-fx-chip', names.get(k) || k); c.type = 'button'; c.dataset.sec = k; c.setAttribute('aria-pressed', 'false');
      c.appendChild(el('span', 'sm-fx-n', String(n)));
      c.addEventListener('click', e => { e.stopPropagation(); if (findText()) fxType(run, ''); fxToSection(run, k); });
      chips.appendChild(c);
    });
    tr.insertBefore(chips, box);
    run.addEventListener('scroll', () => { if (fxPin && Math.abs(run.scrollLeft - fxPin.at) >= 1) fxPin = null; fxLight(run, fxPin ? fxPin.key : ''); }, { passive: true });
    fxLight(run, fxPin && fxPin.at < 1 ? fxPin.key : '');
  }
  let fxPin = null;
  function fxLight(run, key) {
    const tr = run.closest('#sm-tray'), chips = tr && tr.querySelector(':scope > .sm-fx-chips');
    if (!chips) return;
    const groups = Array.from(run.querySelectorAll(':scope > .sm-grp[data-sec]')), down = groups.length > 0;
    const start = down ? chips.getBoundingClientRect().bottom + 16 : run.getBoundingClientRect().left + 14, heads = down ? groups : Array.from(run.querySelectorAll(':scope > .sm-fx-sec'));
    let on = heads.length ? heads[0].dataset.sec : '';
    if (key) on = key; else heads.forEach(h => { const r = h.getBoundingClientRect(); if ((down ? r.top : r.left) <= start) on = h.dataset.sec; });
    let lit = null;
    chips.querySelectorAll(':scope > .sm-fx-chip').forEach(c => { const p = c.dataset.sec === on; c.setAttribute('aria-pressed', p ? 'true' : 'false'); if (p) lit = c; });
    if (lit) { const cr = lit.getBoundingClientRect(), rr = chips.getBoundingClientRect(); if (cr.left < rr.left || cr.right > rr.right) chips.scrollLeft += cr.left - rr.left - 8; }
  }
  function fxToSection(run, key) {
    const g = run.querySelector(':scope > .sm-grp[data-sec="' + CSS.escape(key) + '"]');
    if (g) {
      const top = tray.getBoundingClientRect().top + Array.from(tray.querySelectorAll(':scope > :is(.sm-fx-find, .sm-fx-chips)')).reduce((h, e) => h + e.offsetHeight, 0);
      tray.scrollTop = Math.max(0, Math.min(tray.scrollHeight - tray.clientHeight, tray.scrollTop + g.getBoundingClientRect().top - top - 8));
      fxPin = { key: key, at: tray.scrollTop, down: true };
      fxLight(run, key);
      return;
    }
    const h = run.querySelector(':scope > .sm-fx-sec[data-sec="' + CSS.escape(key) + '"]');
    if (!h) return;
    const d = h.getBoundingClientRect().left - run.getBoundingClientRect().left;
    run.scrollLeft = Math.max(0, Math.min(run.scrollWidth - run.clientWidth, run.scrollLeft + d - 12));
    fxPin = { key: key, at: run.scrollLeft };
    fxLight(run, key);
  }
  function fxPage(run) {
    const names = fxNames();
    let grid = null;
    Array.from(run.children).forEach(n => {
      if (n.classList.contains('sm-fx-sec')) {
        const k = n.dataset.sec, g = el('div', 'sm-grp'), h = el('div', 'sm-gl');
        g.dataset.sec = k; g.setAttribute('role', 'group'); g.setAttribute('aria-label', names.get(k) || k); h.setAttribute('aria-hidden', 'true');
        grid = el('div', 'sm-pg');
        h.append(el('span', '', names.get(k) || k), el('span', 'sm-gl-n', ''));
        g.append(h, grid); n.replaceWith(g);
      } else if (grid && n.classList.contains('sm-fx-tile')) grid.appendChild(n);
    });
    run.querySelectorAll(':scope > .sm-grp[data-sec]').forEach(g => { g.querySelector('.sm-gl-n').textContent = String(g.querySelectorAll('.sm-fx-tile').length); });
    if (!tray._smFxDown) {
      tray._smFxDown = true;
      tray.addEventListener('scroll', () => {
        const r = /^(effects|itemfx)$/.test(bar.getAttribute('data-page') || '') && tray.querySelector('.sm-fx-run');
        if (!r) return;
        if (fxPin && fxPin.down && Math.abs(tray.scrollTop - fxPin.at) >= 1) fxPin = null;
        fxLight(r, fxPin ? fxPin.key : '');
      }, { passive: true });
    }
    fxLight(run, fxPin && fxPin.down ? fxPin.key : '');
  }
  function fxMark() {
    const b = tools && tools.querySelector('.sm-tool[data-tool="effects"]');
    if (b) b.setAttribute('aria-pressed', (subFor && subFor.key === 'effects' && !subFor.id) || (panelFor === PROJECT && panelKind === 'fxs') ? 'true' : 'false');
  }
  function lookMark() {
    const b = tools && tools.querySelector('.sm-tool[data-tool="look"]');
    if (b) b.setAttribute('aria-pressed', panelFor === PROJECT && panelKind === 'look' ? 'true' : 'false');
    const g = tools && tools.querySelector('.sm-tool[data-tool="background"]');
    if (g) g.setAttribute('aria-pressed', panelFor === PROJECT && panelKind === 'bg' ? 'true' : 'false');
  }
  function fxSig(R, l, one) {
    if (!l || !one) return '';
    const S = FM.spine, t = S.soundFxTarget ? S.soundFxTarget(R, one) : null, N = FM.noiseReduction;
    try { return JSON.stringify([(l.effects || []).map(f => f && [f.type, f.enabled !== false]), t ? [t.id, t.audioFx || null, N && N.state ? N.state(t) : ''] : null], FM.jsonReplacer); }
    catch (e) { return ''; }
  }
  function segSig(l) {
    const a = subFor && (subFor.key === 'effects' || subFor.key === 'itemfx') ? 'fx/' + (subFor.id || '') + (subFor.key === 'itemfx' ? '/on' : '') : '';
    const m = a ? fxNow(subFor.id || PROJECT) : null, c = a ? '/' + (m ? m.L.id + '/' + m.q.ref.i : '') + '/' + fxAsText(subFor.id || PROJECT) : '';
    const b = (l && (l.type === 'adjustment' || FM.spine.isFxl(l))) ? JSON.stringify([(l.effects || []).map(f => f && f.type), l.transform ? l.transform.opacity : 1, l.type]) : '';
    return a + c + '|' + b;
  }
  const dragKeys = (L, k) => FM.spine.keysOn && FM.spine.keysOn(L) ? FM.spine.keyProps(L) : [k], dragShot = (L, ks) => JSON.stringify(ks.map(q => L.transform[q] === undefined ? null : L.transform[q]));
  function segUndrag() {
    slideUndrag();
    sosUndrag();
    tfxUndrag();
    if (!segDrag) return;
    const d = segDrag, k = d.key || 'opacity', L = FM.layerById && FM.scene ? FM.layerById(FM.scene, d.id) : null;
    segDrag = null;
    if (L && L.transform && dragShot(L, d.ks) === d.last) { try { JSON.parse(d.pre).forEach((p, i) => { if (p === null) delete L.transform[d.ks[i]]; else L.transform[d.ks[i]] = p; }); } catch (e) {} }
    if (d.ks.length > 1) keyMarks();
    if (FM.requestRender) FM.requestRender();
    if (k !== 'opacity' && FM.canvasEdit && FM.canvasEdit.update) FM.canvasEdit.update();
  }
  function sureChange(rng) {
    let due = false;
    rng.addEventListener('input', () => { due = true; });
    rng.addEventListener('change', () => { due = false; });
    const up = () => setTimeout(() => { if (due) rng.dispatchEvent(new Event('change', { bubbles: true })); }, 0);
    rng.addEventListener('pointerup', up); rng.addEventListener('pointercancel', up);
  }
  function dragStart(L, key) {
    if (segDrag && segDrag.id === L.id && (segDrag.key || 'opacity') === key) return;
    segUndrag();
    const ks = dragKeys(L, key); segDrag = { id: L.id, key: key, ks: ks, pre: dragShot(L, ks), last: null };
  }
  function strengthRow(R, s, run) {
    const S = FM.spine, w = W(), id = s.id, l = FM.layerById(FM.scene, id);
    if (!l || !S.segmentStrength) return;
    const now = S.segmentStrength(l);
    const val = el('span', 'sm-vol-v sm-str-v', now + '%');
    const rng = el('input', 'sm-vol-r sm-str-r'); rng.type = 'range'; rng.min = '0'; rng.max = '100'; rng.step = '1'; rng.value = String(now);
    rng.setAttribute('aria-label', w.strengthLabel || 'Strength in percent');
    rng.addEventListener('input', () => {
      const v = Math.round(parseFloat(rng.value)), Lx = FM.layerById(FM.scene, id);
      val.textContent = v + '%';
      if (!Lx || !Lx.transform) return;
      if (!segDrag || segDrag.id !== id) { segUndrag(); segDrag = { id: id, ks: ['opacity'], pre: dragShot(Lx, ['opacity']), last: null }; }
      S.segmentStrengthApply(Lx, v);
      segDrag.last = dragShot(Lx, segDrag.ks);
      if (FM.requestRender) FM.requestRender();
    });
    rng.addEventListener('change', () => {
      const v = Math.round(parseFloat(rng.value));
      segUndrag();
      if (v !== now) S.cmd.effectStrength(id, v);
    });
    run.append(rng, val);
  }
  function itemFxFill(R, s, run) {
    const w = W(), all = itemFxAll(s.id);
    run.classList.add('sm-fx-run'); run.setAttribute('role', 'group'); run.setAttribute('aria-label', w.addEffect || 'Add effect');
    itemFxTiles(run, s.id, all);
    if (lookOn() && all.length) itemFxTop(run, all);
  }
  const itemFxAll = id => { const S = FM.spine, L = id ? FM.layerById(FM.scene, id) : null; return !L || !S.itemEffects ? [] : L.type === 'text' ? S.itemEffects(L) : fxAdded(id).concat(fxOffers(id)); };
  function itemFxTiles(run, id, all) {
    const S = FM.spine, w = W(), cvs = [], look = lookOn(), now = look ? fxNow(id) : null, q = look ? findText() : '', list = q ? fxFound(all, q) : all, counts = new Map();
    if (run._smSeen) { run._smSeen.disconnect(); run._smSeen = null; }
    run.textContent = '';
    if (q && !list.length) {
      const n = el('div', 'sm-quiet sm-fx-none', (w.fxNone || (t => 'Nothing found for “' + t + '”'))(q)); n.setAttribute('role', 'status');
      run.appendChild(n); return;
    }
    list.forEach(p => {
      const key = String(p.key);
      if (look) fxSec(run, counts, q ? FX_FOUND : fxSecOf(p));
      const b = tool({ id: 'fx:' + key, label: p.name, icon: null, pressed: look ? fxIsNow(now, p) : p.ref ? true : null,
        run: () => {
          if (look) { if (p.ref) fxChoose(id, p); else fxPick(id, p); return; }
          if (p.ref) { FM.simpleTools.openFx(id, p.ref, id); return; }
          const t = FM.time || 0, back = !!(document.activeElement && tray.contains(document.activeElement));
          FM.simpleTools.closeEffects();
          if (back) { const a = tray.querySelector('.sm-tool[data-tool="addfx"]'); if (a) a.focus({ preventScroll: true }); }
          Promise.resolve(S.cmd.itemEffect(id, key, t)).then(ok => {
            const L = ok && isSimple() ? FM.layerById(FM.scene, id) : null, f = L && L.type !== 'text' && (L.effects || []).filter(x => x && x.type === p.type).pop(), P = f && S.fxPage(L, f);
            if (P && (P.whens.length || P.dials.length)) FM.simpleTools.openFx(id, S.fxRef(L, f), id);
          }, () => {});
        } });
      b.classList.add('sm-fx-tile');
      if (look && !p.ref) tfxAttach(b, () => fxHeld(id, p), () => b.click());
      const cv = el('canvas', 'sm-fx-th'); cv.setAttribute('aria-hidden', 'true');
      b.insertBefore(cv, b.firstChild);
      run.appendChild(b); cvs.push([cv, p]);
    });
    const T = FM.fxThumbs;
    if (T && T.mount) run._smSeen = lazyTiles(run, cvs, c => T.mount(c[0], c[1].type));
  }
  const FX_PRE = 'presets', FX_FOUND = 'found', FX_ON = 'on';
  let fxFind = null;
  let findWatch = null;
  const fxRow = () => !!subFor && (subFor.key === 'itemfx' || subFor.key === 'effects'), fxOnPage = () => fxRow() && /^(itemfx|effects)$/.test(bar.getAttribute('data-page') || '');
  const fxRowAll = () => { const own = subFor.key === 'effects' ? subFor.id || PROJECT : subFor.id; return [own, subFor.key === 'effects' ? fxAdded(own).concat(fxOffers(own)) : itemFxAll(own)]; };
  const findText = () => (fxFind ? String(fxFind.text || '') : '').trim();
  const fxSecOf = p => p.ref ? FX_ON : p.preset ? FX_PRE : p.sec || String(((FM.fxRegistry && FM.fxRegistry.get(p.type)) || {}).category || '');
  function fxNames() {
    const m = new Map(((FM.fxRegistry && FM.fxRegistry.categories && FM.fxRegistry.categories()) || []).map(c => [c.key, c.label])), own = W().fxSections || {};
    Object.keys(own).forEach(k => m.set(k, own[k]));
    return m.set(FX_ON, W().fxOnIt || 'Added').set(FX_PRE, W().fxPresets || 'Presets').set(FX_FOUND, W().fxFound || 'Found');
  }
  function fxSec(run, counts, k) {
    if (!counts.has(k)) { const m = el('span', 'sm-fx-sec'); m.dataset.sec = k; m.setAttribute('aria-hidden', 'true'); run.appendChild(m); counts.set(k, 0); }
    counts.set(k, counts.get(k) + 1);
  }
  function fxFound(all, q) {
    const X = FM.fxRegistry, cat = fxNames();
    return FM.searchRank(all, q, p => {
      const r = (X && X.get(p.type)) || {};
      return { name: p.name, also: (p.preset ? [r.label] : []).concat(r.also || []), cat: cat.get(fxSecOf(p)), desc: (p.preset && p.preset.desc) || r.desc };
    }).map(f => f.item);
  }
  function itemFxTop(run, all) {
    const box = run.parentNode, page = fxOnPage(), open = !!(fxFind && fxFind.open), counts = new Map();
    all.forEach(p => { const k = fxSecOf(p); counts.set(k, (counts.get(k) || 0) + 1); });
    if (page || open) box.parentNode.insertBefore(fxField(run), box);
    else box.parentNode.insertBefore(tool({ id: 'fxFind', key: 'fxFind', cls: 'sm-tool sm-fx-findb', label: '', icon: 'search', title: W().fxSearch || 'Search effects', run: fxFindOpen }), box);
    if (page || !open) fxChips(run, counts);
  }
  function fxField(run) {
    const w = W(), word = w.fxSearch || 'Search effects', out = el('div', 'sm-fx-find'), box = el('div', 'sm-fx-box'), f = el('input', 'sm-fx-q'), x = el('button', 'sm-fx-x');
    box.innerHTML = svg('search');
    f.type = 'text'; f.placeholder = word; f.setAttribute('aria-label', word); f.dataset.tool = 'fxQ'; f.maxLength = 60; f.autocomplete = 'off'; f.spellcheck = false;
    f.setAttribute('autocorrect', 'off'); f.setAttribute('autocapitalize', 'off'); f.setAttribute('enterkeyhint', 'search');
    f.value = fxFind ? String(fxFind.text || '') : '';
    x.type = 'button'; x.innerHTML = svg('close'); x.title = w.fxClear || 'Clear the search'; x.setAttribute('aria-label', x.title); x.hidden = !f.value;
    f.addEventListener('input', () => fxType(run, f.value));
    f.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (f.value) fxType(run, ''); else FM.simpleTools.back(); }
      else if (e.key === 'Enter') { e.preventDefault(); const t = findText() && run.querySelector('.sm-fx-tile'); if (t) t.focus({ preventScroll: true }); else f.blur(); }
    });
    x.addEventListener('pointerdown', e => e.preventDefault());
    x.addEventListener('click', e => { e.stopPropagation(); fxType(run, ''); f.focus({ preventScroll: true }); });
    box.addEventListener('click', e => { if (e.target !== f && !x.contains(e.target)) f.focus({ preventScroll: true }); });
    box.append(f, x); out.appendChild(box);
    return out;
  }
  function fxType(run, text) {
    if (!fxRow()) return;
    const page = fxOnPage(), f = tray.querySelector('.sm-fx-q'), x = tray.querySelector('.sm-fx-x'), had = findText();
    if (!fxFind) fxFind = { key: subFor.key, id: subFor.id, sel: subFor.sel, open: false, text: '', left: 0, top: 0 };
    if (!had) { fxFind.left = run.scrollLeft; fxFind.top = tray.scrollTop; }
    fxFind.text = String(text || '');
    if (f && f.value !== fxFind.text) f.value = fxFind.text;
    if (x) x.hidden = !fxFind.text;
    const q = findText();
    if (q === had) return;
    lazyRoot = page ? tray : null;
    try { itemFxTiles(run, ...fxRowAll()); } finally { lazyRoot = null; }
    fxPin = null;
    if (page) { fxPage(run); tray.scrollTop = q ? 0 : fxFind.top; } else run.scrollLeft = q ? 0 : fxFind.left;
    fxLight(run, ''); edges(run);
  }
  function fxFindOpen() {
    const run = tray.querySelector('.sm-fx-run');
    if (!run || !fxRow()) return;
    fxFind = { key: subFor.key, id: subFor.id, sel: subFor.sel, open: true, text: '', left: run.scrollLeft, top: 0 };
    lastSig = ''; FM.simpleTools.sync();
    const f = tray.querySelector('.sm-fx-q');
    if (f) f.focus({ preventScroll: true });
  }
  function fxFindShut() {
    if (!fxFind || !fxFind.open || !fxRow() || railOn()) return false;
    const left = fxFind.left, inside = tray.contains(document.activeElement);
    fxFind = null; lastSig = ''; FM.simpleTools.sync();
    const run = tray.querySelector('.sm-fx-run'), b = tray.querySelector('.sm-fx-findb');
    if (run) { run.scrollLeft = left; fxPin = null; fxLight(run, ''); edges(run); }
    if (inside && b) b.focus({ preventScroll: true });
    return true;
  }
  function findSync() {
    if (fxFind && !(fxFind.sheet ? (isSimple() && panelKind === 'stickers') || (fxSheetOn() && panelKind === 'fxs' && panelFor === fxFind.id) : fxRow() && subFor.key === fxFind.key && subFor.id === fxFind.id && subFor.sel === fxFind.sel && isSimple() && lookOn())) fxFind = null;
    const on = !!(fxFind && fxFind.open && phone.matches);
    if (on === !!findWatch) return;
    if (!on) { findWatch(); return; }
    const full = window.innerHeight, root = document.documentElement;
    let was = -1;
    const lay = kb => {
      if (kb === was) return;
      was = kb;
      document.body.classList.toggle('sm-find-kb', kb >= 0);
      if (kb >= 0) root.style.setProperty('--sm-kb', kb + 'px'); else root.style.removeProperty('--sm-kb');
      try { if (FM.resizeCanvas) FM.resizeCanvas(); } catch (e) {}
      try { if (FM.canvasEdit && FM.canvasEdit.stageResized) FM.canvasEdit.stageResized(); } catch (e) {}
      if ((panelKind === 'fxs' || panelKind === 'stickers') && FM._dockSheet) FM._dockSheet();
    };
    const look = () => {
      const m = FM.screen.metrics(), ae = document.activeElement, mine = !!(ae && ae.classList && ae.classList.contains('sm-fx-q')), up = Math.max(0, Math.round(m.fixedBottom || 0));
      lay(mine && m.scale < 1.01 && (up > 40 || full - window.innerHeight > 120) ? up : -1);
      if (was >= 0 && FM.screen.unscroll) FM.screen.unscroll();
    };
    const end = FM.screen.watch(look);
    findWatch = () => { end(); findWatch = null; lay(-1); };
    look();
  }
  let fxSel = null;
  let fxShelf = null;
  let fxAt = null;
  let fxWant = null, fxSpot = null, fxWired = false;
  const fxSeg = id => { const l = id && id !== PROJECT ? FM.layerById(FM.scene, id) : null; return l && (l.type === 'adjustment' || FM.spine.isFxl(l)) ? l : null; };
  const fxSheetOn = () => isSimple() && lookOn() && phone.matches;
  const fxLabel = type => String((FM.fxRegistry.get(type) || {}).label || type);
  function fxNow(own) {
    const q = fxSel && fxSel.own === own ? fxSel : null, L = q ? FM.layerById(FM.scene, q.id) : null, f = L ? FM.spine.fxFind(L, q.ref) : null;
    if (q && !f) fxSel = null;
    if (!f) return null;
    q.ref = FM.spine.fxRef(L, f);
    return { L: L, f: f, q: q };
  }
  const fxIsNow = (now, p) => !!now && (p.ref ? p.id === now.L.id && p.ref.i === now.q.ref.i : p.key === now.q.key);
  function fxStart(own, keep) {
    fxWant = null; if (keep) { if (fxSel && fxSel.own !== own) fxSel = null; return; }
    const g = fxSeg(own), f = g ? FM.spine.segmentEffect(g) : null;
    fxSel = f ? { own: own, id: own, ref: FM.spine.fxRef(g, f), key: String(f.type), tried: true } : null; fxSpot = null;
  }
  function fxDeskFoot() { if (!subFor || !/^(effects|itemfx)$/.test(bar.getAttribute('data-page') || '')) return; const foot = fxFoot(subFor.id || PROJECT); if (foot) tray.appendChild(foot); }
  function fxAdded(own) {
    const S = FM.spine, out = [], from = own === PROJECT ? FM.scene.layers.filter(l => l && l.sm && l.sm.whole === true && fxSeg(l.id)) : fxSeg(own) ? [] : [FM.layerById(FM.scene, own)];
    from.forEach(L => { if (L) S.fxOn(L).forEach(f => { const ref = S.fxRef(L, f); out.push({ key: 'on:' + L.id + ':' + ref.i, type: f.type, name: fxLabel(f.type), id: L.id, ref: ref, when: f.smw || '' }); }); });
    return out;
  }
  const fxAsText = own => fxAdded(own).map(p => p.key + p.type + p.when).join(' ');
  function fxOffers(own) {
    const S = FM.spine, whole = own === PROJECT || !!fxSeg(own), L = whole ? null : FM.layerById(FM.scene, own);
    const all = whole ? S.segmentEffects().map(e => ({ key: String(e.type), type: String(e.type), name: String(e.label || e.type), preset: null, sec: FM.simpleFx.of(e.type).sec }))
      : L ? S.itemEffects(L).map(p => ({ key: String(p.key), type: String(p.type), name: String(p.name), preset: p.preset || null, sec: fxSecOf(p) })) : [];
    return all.filter(p => !p.preset).concat(all.filter(p => p.preset));
  }
  const fxHas = (own, p, tried) => fxSeg(own) || p.preset ? null : fxAdded(own).filter(a => a.type === p.type && !(tried && a.id === tried.L.id && a.ref.i === tried.q.ref.i))[0] || null;
  function fxPick(own, p) {
    const S = FM.spine, me = fxWant = {}, now = fxNow(own), seg = fxSeg(own), item = !seg && own !== PROJECT ? FM.layerById(FM.scene, own) : null;
    if (!seg && !item && own !== PROJECT) return;
    if (now && now.q.key === p.key) { fxPlay(); return; }
    const tried = now && (now.q.tried || seg) ? now : null, g = item ? null : seg || (tried ? tried.L : null);
    const on = fxHas(own, p, tried);
    if (on) { fxChoose(own, on); return; }
    const P = tried ? S.fxPage(tried.L, tried.f) : null, had = new Set(FM.scene.layers.map(l => l.id)), t = FM.time || 0;
    const o = { quiet: own === PROJECT, instead: tried && item ? tried.q.ref : null, when: P ? P.when : '', len: P ? P.len : 0 };
    Promise.resolve(item ? S.cmd.itemEffect(item.id, p.key, t, o) : g ? S.cmd.changeEffect(g.id, p.type, o) : S.cmd.addEffect(p.type, t, o)).then(ok => {
      if (!ok || fxWant !== me || !isSimple()) return;
      const L = item ? FM.layerById(FM.scene, item.id) : FM.scene.layers.filter(l => l && !had.has(l.id) && fxSeg(l.id))[0] || (g ? FM.layerById(FM.scene, g.id) : null);
      const f = L ? S.fxOn(L).filter(x => x.type === p.type).pop() : null; if (!f) return;
      const to = seg && L.id !== own ? L.id : own;
      fxSel = { own: to, id: L.id, ref: S.fxRef(L, f), key: p.key, tried: true };
      if (to !== own) FM.simpleTools.openEffects(to, true); else fxDraw();
      fxPlay();
    }, () => {});
  }
  function fxHeld(own, p) {
    const seg = fxSeg(own), n = fxNow(own), tried = n && (n.q.tried || seg) ? n : null; if ((n && n.q.key === p.key) || fxHas(own, p, tried)) return null;
    if (own === PROJECT || seg) return fxTry(seg, seg ? (FM.spine.segmentEffect(seg) || {}).type : '', p.type, p.name);
    return { id: own, type: p.type, name: p.name, make: p.preset ? L => FM.effectPresets.makeInstance(p.preset, +L.start || 0, +L.start || 0) : null, less: tried ? tried.f : null };
  }
  function fxChoose(own, a) { fxWant = null; fxSel = { own: own, id: a.id, ref: a.ref, key: a.type, tried: false }; fxDraw(); fxPlay(); }
  function fxDraw() {
    if (panelKind === 'fxs' && fxShelf && fxShelf.box.isConnected) { fxDress(); return; }
    if (panelKind === 'tfx') { if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); return; }
    lastSig = ''; FM.simpleTools.sync();
  }
  function fxPlay() {
    const S = FM.spine, q = panelKind === 'fx' ? fxAt : fxSel, L = q ? FM.layerById(FM.scene, q.id) : null, f = L ? S.fxFind(L, q.ref) : null; if (!f) return;
    const P = S.fxPage(L, f), s = Math.max(0, +L.start || 0), z = Math.min((+L.start || 0) + (+L.duration || 0), +FM.scene.project.duration || Infinity) - 0.05, t = FM.time || 0;
    if (P.when === 'start') { playPart(s, Math.min(z, s + P.len + 0.4)); return; }
    if (P.when === 'end') { playPart(Math.max(s, z + 0.05 - P.len - 0.4), z); return; }
    const from = fxSpot && t >= fxSpot.a - 0.05 && t <= fxSpot.z + 0.25 ? fxSpot.a : t, a = from >= s && from < z - 0.4 ? from : s;
    fxSpot = { a: a, z: Math.min(z, a + 2) }; playPart(a, fxSpot.z);
  }
  function fxSwitch(L, f, ref) {
    const S = FM.spine, w = W(), P = S.fxPage(L, f), seg = el('div', 'sm-fxp-seg'), words = w.fxWhens || {}, id = L.id;
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', w.fxWhen || 'When');
    P.whens.forEach(k => {
      const b = el('button', 'sm-fxp-b', words[k] || k); b.type = 'button'; b.dataset.look = 'fx-when-' + k; b.dataset.when = k; b.setAttribute('aria-pressed', P.when === k ? 'true' : 'false');
      b.addEventListener('click', e => { e.stopPropagation(); if (P.when === k) { fxPlay(); return; } Promise.resolve(S.cmd.fxWhen(id, ref, k)).then(ok => { if (ok) fxPlay(); }, () => {}); });
      seg.appendChild(b);
    });
    return seg;
  }
  function fxText(L) {
    if (fxNow(L.id)) return;
    const f = FM.spine.fxOn(L).pop(); fxSel = f ? { own: L.id, id: L.id, ref: FM.spine.fxRef(L, f), key: String(f.type), tried: false } : null;
  }
  function fxFoot(own) {
    const n = fxNow(own); if (!n) return null;
    const S = FM.spine, w = W(), P = S.fxPage(n.L, n.f), id = n.L.id, ref = n.q.ref, foot = el('div', 'sm-trf sm-fxf'), name = fxLabel(n.f.type), off = w.fxTakeOff || 'Take it off';
    const bin = tool({ id: 'fxOff', cls: 'sm-tool sm-fxf-x', label: '', icon: 'delete', title: off, run: () => { S.cmd.fxRemove(id, ref); } }); bin.setAttribute('aria-label', off + ', ' + name); foot.appendChild(bin);
    if (P.whens.length) foot.appendChild(fxSwitch(n.L, n.f, ref));
    if (P.whens.length || P.dials.length) { const a = tool({ id: 'fxAdjust', cls: 'sm-tool sm-fxf-a', label: w.fxAdjust || 'Adjust', icon: null, run: () => FM.simpleTools.openFx(id, ref, true) }); a.setAttribute('aria-label', (w.fxAdjust || 'Adjust') + ' ' + name); foot.appendChild(a); }
    return foot;
  }
  function fxTile(p, run) {
    const b = tool({ id: 'fx:' + p.key, cls: 'sm-tool sm-tr-tile', label: p.name, icon: null, pressed: false, run: () => { fxHush(); if (fxShelf) fxShelf.last = b; run(); } }), pic = el('span', 'sm-tr-pic'), cv = el('canvas');
    pic.setAttribute('aria-hidden', 'true'); pic.appendChild(cv); b.insertBefore(pic, b.firstChild); b._p = p; b._cv = cv;
    return b;
  }
  function fxGroup(key, name) {
    const g = el('div', 'sm-trk-g'), h = el('div', 'sm-trk-h'), n = el('span', 'sm-trk-n'), grid = el('div', 'sm-trk-r');
    g.dataset.group = key; g.setAttribute('role', 'group'); g.setAttribute('aria-label', name); h.setAttribute('aria-hidden', 'true'); h.append(el('span', '', name), n); g.append(h, grid); g._n = n; g._grid = grid;
    return g;
  }
  function fxPaint(cvs) { if (!FM.fxThumbs || !FM.fxThumbs.mount || !cvs.length) return null; lazyRoot = document; try { return lazyTiles(fxShelf.box, cvs, c => FM.fxThumbs.mount(c[0], c[1])); } finally { lazyRoot = null; } }
  function fxHush() { const q = document.activeElement; if (q && q.classList.contains('sm-fx-q')) { if (fxFind) fxFind.typing = false; q.blur(); } }
  function fxWire() {
    if (fxWired) return; fxWired = true;
    document.addEventListener('scroll', e => { const sh = shelfUp(); if (sh && (panelKind === 'fxs' || panelKind === 'stickers') && sh.box.isConnected && e.target && e.target.contains && e.target.contains(sh.box)) { sh.top = e.target.scrollTop; fxLit(); } }, { capture: true, passive: true });
  }
  function fxShelfFor(own) {
    const all = fxOffers(own), sig = own + '#' + all.map(p => p.key).join(' ');
    if (fxShelf && fxShelf.sig === sig) return false;
    const names = fxNames(), box = el('div', 'sm-trk sm-fxs'), by = new Map(), cvs = [], added = fxGroup(FX_ON, names.get(FX_ON)), found = fxGroup(FX_FOUND, names.get(FX_FOUND)), none = el('div', 'sm-quiet sm-fx-none');
    added.hidden = found.hidden = none.hidden = true; none.setAttribute('role', 'status'); box.append(none, found, added);
    fxShelf = { own: own, sig: sig, box: box, added: added, found: found, tiles: new Map(), none: none, all: all, top: 0, hold: '', last: null, chips: null, eye: null, anew: true, seen: '' };
    all.forEach(p => {
      if (!by.has(p.sec)) { const g = fxGroup(p.sec, names.get(p.sec) || p.sec); by.set(p.sec, g); box.appendChild(g); }
      const b = fxTile(p, () => fxPick(own, p)); b._home = by.get(p.sec)._grid; b._home.appendChild(b); fxShelf.tiles.set(p.key, b); cvs.push([b._cv, p.type]);
      tfxAttach(b, () => fxHeld(own, p), () => b.click());
    });
    by.forEach(g => { g._n.textContent = String(g._grid.children.length); });
    ['pointerdown', 'wheel'].forEach(t => box.addEventListener(t, () => { fxShelf.hold = ''; }, { passive: true }));
    fxPaint(cvs);
    fxWire();
    return true;
  }
  function fxDress() {
    const sh = fxShelf, now = fxNow(sh.own); sh.seen = fxAsText(sh.own);
    const on = fxAdded(sh.own), sig = on.map(p => p.key + p.type).join(' ');
    if (sh.added._sig !== sig) {
      sh.added._sig = sig; sh.added._grid.textContent = ''; sh.added._n.textContent = String(on.length); sh.added.hidden = !on.length;
      const cvs = on.map(p => { const b = fxTile(p, () => fxChoose(sh.own, b._p)); sh.added._grid.appendChild(b); return [b._cv, p.type]; }); if (sh.eye) sh.eye.disconnect(); sh.eye = fxPaint(cvs);
      if (sh.chips) { const c = sh.chips.querySelector('[data-group="' + FX_ON + '"]'); if (c) c.hidden = !on.length; }
    } else Array.from(sh.added._grid.children).forEach((b, i) => { b._p = on[i]; });
    sh.box.querySelectorAll('.sm-tr-tile').forEach(b => {
      const lit = String(fxIsNow(now, b._p));
      if (b.getAttribute('aria-pressed') !== lit) b.setAttribute('aria-pressed', lit);
    });
    const box = sh.box.parentNode, old = box && box.querySelector(':scope > .sm-trf'), foot = fxFoot(sh.own);
    if (old) old.remove(); if (box && foot) box.appendChild(foot);
    fxSift();
    fxLit();
  }
  const fxLine = (sh, sc) => { const r = sh.chips.getBoundingClientRect(), px = (e, k) => parseFloat(getComputedStyle(e)[k]) || 0; return sc ? Math.min(r.bottom, sc.getBoundingClientRect().top + sc.clientTop + px(sc, 'paddingTop') + px(sh.chips, 'top') + r.height) : r.bottom; };
  function fxTop(sh) {
    const w = W(), r = sh.chips = el('div', 'sm-trc sm-fxc'), word = sh.word || w.fxSearch || 'Search effects', open = !!(fxFind && fxFind.sheet && fxFind.open);
    if (sh.bare) r.appendChild(panelBack());
    if (open) { r.classList.add('sm-fxc-open'); r.appendChild(fxFieldS(word)); return r; }
    const q = el('button', 'sm-trc-b sm-fxc-q'); q.type = 'button'; q.innerHTML = svg('search'); q.title = word; q.setAttribute('aria-label', word);
    q.addEventListener('click', e => { e.stopPropagation(); fxFind = { id: sh.own, sel: '', sheet: true, open: true, typing: true, text: '', left: 0, top: sh.top }; fxSwapTop(); const f = sh.chips.querySelector('.sm-fx-q'); if (f) f.focus({ preventScroll: true }); findSync(); });
    if (!fxFind || !fxFind.sheet) r.append(q);
    r.setAttribute('role', 'group'); r.setAttribute('aria-label', sh.name || w.effects || 'Effects');
    sh.box.querySelectorAll(':scope > .sm-trk-g').forEach(g => {
      if (g === sh.found) return;
      const b = el('button', 'sm-trc-b', g.getAttribute('aria-label')); b.type = 'button'; b.dataset.group = g.dataset.group; b.hidden = g === sh.added && !g._grid.children.length;
      b.addEventListener('click', e => {
        e.stopPropagation(); const sc = tfxScroller(sh.box); if (!sc) return;
        sh.hold = g.dataset.group; fxLit();
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        sc.scrollTo({ top: sc.scrollTop + g.getBoundingClientRect().top - fxLine(sh, sc), behavior: calm ? 'auto' : 'smooth' });
      });
      r.appendChild(b);
    });
    return r;
  }
  function fxSwapTop() { const sh = shelfUp(), old = sh && sh.chips; if (!old || !old.parentNode) return; old.replaceWith(fxTop(sh)); fxSift(); fxLit(); }
  function fxFieldS(word) {
    const w = W(), box = el('div', 'sm-fx-box'), f = el('input', 'sm-fx-q'), x = el('button', 'sm-fx-x');
    box.innerHTML = svg('search');
    f.type = 'text'; f.placeholder = word; f.setAttribute('aria-label', word); f.maxLength = 60; f.autocomplete = 'off'; f.spellcheck = false; f.value = String((fxFind && fxFind.text) || '');
    f.setAttribute('autocorrect', 'off'); f.setAttribute('autocapitalize', 'off'); f.setAttribute('enterkeyhint', 'search');
    x.type = 'button'; x.innerHTML = svg('close'); x.title = w.fxClear || 'Clear the search'; x.setAttribute('aria-label', x.title); x.hidden = !!(fxFind && !fxFind.open && !fxFind.text);
    f.addEventListener('focus', () => { if (fxFind) fxFind.typing = true; }); f.addEventListener('blur', () => { setTimeout(() => { if (fxFind && f.isConnected && document.activeElement !== f) fxFind.typing = false; }, 0); });
    f.addEventListener('input', () => {
      if (!fxFind) return; const sh = shelfUp(), stays = !fxFind.open; if (stays && !fxFind.text) fxFind.top = sh.top;
      fxFind.typing = true; fxFind.text = f.value; if (stays) x.hidden = !f.value; fxSift(); const sc = tfxScroller(sh.box); if (sc) sc.scrollTop = stays && !f.value ? fxFind.top : 0;
    });
    f.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); const t = fxFind && !fxFind.open && fxFind.text ? shelfUp().found._grid.firstChild : null; if (fxFind) fxFind.typing = false; if (t) t.focus({ preventScroll: true }); else f.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); if (!fxFindEnd()) FM.simpleTools.back(); } });
    x.addEventListener('click', e => { e.stopPropagation(); fxFindEnd(); if (f.isConnected) f.focus({ preventScroll: true }); });
    box.append(f, x);
    return box;
  }
  function fxFindEnd() {
    if (!fxFind || !fxFind.sheet) return false;
    const top = fxFind.top, sh = shelfUp();
    if (fxFind.open) { fxFind = null; fxSwapTop(); findSync(); }
    else { if (!fxFind.text) return false; fxFind.text = ''; sh.box.parentNode.querySelectorAll('.sm-fx-q').forEach(f => { f.value = ''; }); sh.box.parentNode.querySelectorAll('.sm-fx-x').forEach(x => { x.hidden = true; }); fxSift(); }
    const sc = sh ? tfxScroller(sh.box) : null; if (sc) sc.scrollTop = top;
    return true;
  }
  function fxSift() {
    const sh = shelfUp(), q = fxFind && fxFind.sheet ? String(fxFind.text || '').trim() : '', hit = q ? (sh.find ? sh.find(q) : fxFound(sh.all, q)).map(p => sh.tiles.get(p.key)) : [], G = sh.found, had = Array.from(G._grid.children);
    if (had.length !== hit.length || hit.some((b, i) => b !== had[i])) {
      if (had.length) sh.tiles.forEach(b => b._home.appendChild(b));
      hit.forEach(b => G._grid.appendChild(b)); G._n.textContent = String(hit.length);
    }
    sh.box.querySelectorAll(':scope > .sm-trk-g').forEach(g => { g.hidden = g === G ? !hit.length : !!q || !g._grid.children.length; });
    if (fxFind && fxFind.sheet && !fxFind.open) sh.chips.hidden = !!q;
    sh.none.hidden = !q || hit.length > 0; if (!sh.none.hidden) sh.none.textContent = (W().fxNone || (t => 'Nothing found for “' + t + '”'))(q);
  }
  function fxLit() {
    const sh = shelfUp(), r = sh && sh.box.isConnected ? sh.chips : null; if (!r || r.classList.contains('sm-fxc-open')) return;
    let key = sh.hold; const line = r.getBoundingClientRect().bottom + 40, groups = Array.from(sh.box.querySelectorAll(':scope > .sm-trk-g')).filter(g => !g.hidden);
    if (!key) { key = groups.length ? groups[0].dataset.group : ''; groups.forEach(g => { if (g.getBoundingClientRect().top <= line) key = g.dataset.group; }); }
    r.querySelectorAll('.sm-trc-b[data-group]').forEach(b => {
      const on = b.dataset.group === key; if (on === (b.getAttribute('aria-current') === 'true')) return;
      if (on) { b.setAttribute('aria-current', 'true'); rowTo(r, b, sh.bare ? 60 : 62); } else b.removeAttribute('aria-current');
    });
  }
  function fxSettle(fresh) {
    const put = stands => {
      const sh = shelfUp(), sc = sh && sh.box.isConnected ? tfxScroller(sh.box) : null; if (!sc) return;
      if (sh.first) { sh.top = Math.max(0, sc.scrollTop + sh.first.getBoundingClientRect().top - sh.chips.getBoundingClientRect().bottom); if (stands) sh.first = null; }
      if (fresh) { const on = sh.box.querySelector('.sm-tr-tile[aria-pressed="true"]'); if (on) sh.top = Math.max(0, sc.scrollTop + on.getBoundingClientRect().top - sh.chips.getBoundingClientRect().bottom - 40); }
      if (Math.abs(sc.scrollTop - sh.top) > 0.5) sc.scrollTop = sh.top;
      fxLit();
    };
    put(false); requestAnimationFrame(() => put(true));
  }
  function fxSheet(root, l) {
    trWire();
    const w = W(), own = l ? l.id : PROJECT, ae = document.activeElement, lost = !ae || ae === document.body || !ae.isConnected, keep = trFocus; fxShelfFor(own);
    const sh = fxShelf, top = sh.top, fresh = sh.anew; sh.anew = false;
    const box = el('div', 'sm-trs sm-fxsh'), head = el('div', 'sm-trs-head'), of = el('div', 'sm-trs-s'), name = w.effects || 'Effects', R = l && !fxSeg(own) ? FM.spine.read(FM.scene) : null;
    of.appendChild(el('span', '', !R ? w.fxAllVideo || 'Whole video' : R.index && R.index.has(own) ? FM.spine.itemWord(l, R) : demoOn() ? '' : String(l.name || '').slice(0, 80)));
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    head.append(panelBack(), el('div', 'sm-trs-t', name), of);
    box.append(head, fxTop(sh), sh.box); root.appendChild(box);
    const last = sh.last, mark = last && last.isConnected && !sh.added.contains(last) ? last : top > 0 ? sh.tiles.values().next().value : null, y = () => mark ? mark.getBoundingClientRect().top - sh.box.getBoundingClientRect().top : 0, y0 = y();
    fxDress(); sh.top = fresh ? top : Math.max(0, top + y() - y0);
    fxSettle(fresh);
    const n = !lost ? null : fxFind && fxFind.sheet && fxFind.typing ? sh.chips.querySelector('.sm-fx-q') : keep && !fresh ? box.querySelector(keep) : null;
    if (n) { n.focus({ preventScroll: true }); if (n.setSelectionRange && n.value) n.setSelectionRange(n.value.length, n.value.length); }
  }
  function fxPlace() {
    if (panelFor && panelKind === 'fxs' && !fxSheetOn()) {
      const own = panelFor, n = document.getElementById('inspector-panel'), up = !!(n && n.classList.contains('open')) || !phone.matches;
      dropPanel(); if (!up || !isSimple()) return true;
      if (own === PROJECT || fxSeg(own)) FM.simpleTools.openEffects(own === PROJECT ? null : own, true); else FM.simpleTools.openItemEffects(own, true);
      return true;
    }
    if (fxSheetOn() && subFor && (subFor.key === 'effects' || (subFor.key === 'itemfx' && !tfxCan(subFor.id)))) { const id = subFor.id; if (subFor.key === 'effects') FM.simpleTools.openEffects(id, true); else FM.simpleTools.openItemEffects(id, true); return true; }
    return false;
  }
  let stk = null;
  const shelfUp = () => panelKind === 'stickers' ? stk : fxShelf;
  function stkTurn() {
    if (panelKind !== 'stickers' || !stk) return;
    const ids = FM.selectionIds ? FM.selectionIds() : [];
    if (ids.length === 1 && stk.had && !stk.had.has(ids[0])) stk.on.add(ids[0]);
    if (!ids.length) panelFor = PROJECT; else if (ids.length === 1 && stk.on.has(ids[0])) panelFor = ids[0];
  }
  const stkBare = s => String(s).replace(/\uFE0F/g, '');
  function stkFound(q) {
    const S = FM.stickers, names = W().stkNames || {}, e = stkBare(q), same = /[^\x00-\u1FFF]/.test(e) ? stk.all.filter(p => e.indexOf(stkBare(S.char(p.code))) >= 0).sort((a, b) => b.code.length - a.code.length) : [];
    return same.length ? same : FM.searchRank(stk.all, q, p => ({ name: p.name, also: p.also, cat: names[p.sec] })).map(f => f.item);
  }
  function stkShelf() {
    if (stk) return stk;
    const w = W(), names = w.stkNames || {}, box = el('div', 'sm-trk sm-fxs'), found = fxGroup(FX_FOUND, w.fxFound || 'Found'), none = el('div', 'sm-quiet sm-fx-none'), yours = fxGroup('yours', w.stkYours || 'Yours'), plus = el('button', 'sm-stk-b sm-stk-add');
    found.hidden = none.hidden = true; none.setAttribute('role', 'status'); box.append(none, found, yours);
    plus.type = 'button'; plus.innerHTML = svg('plus'); plus.title = w.stkAdd || 'Add your own picture'; plus.setAttribute('aria-label', plus.title); plus.dataset.tool = 'stk:add';
    plus.addEventListener('click', e => { e.stopPropagation(); pick('image/*', false, f => stkPut({ file: f[0], name: plus.title }, plus)); });
    stk = { own: PROJECT, box: box, added: null, found: found, none: none, tiles: new Map(), all: FM.stickers.all(), top: 0, hold: '', last: null, chips: null, anew: true, yours: yours, plus: plus, used: [], on: new Set(), had: null, line: Promise.resolve(),
      word: w.stkSearch || 'Search stickers', name: w.stickers || 'Stickers', find: stkFound };
    FM.stickers.SECTIONS.forEach(k => {
      const g = fxGroup(k, names[k] || k), some = stk.all.filter(p => p.sec === k); box.appendChild(g); g._n.textContent = String(some.length);
      some.forEach(p => { const b = stkTile(p, 'stk:' + p.code); b._home = g._grid; g._grid.appendChild(b); stk.tiles.set(p.key, b); });
    });
    box.appendChild(el('p', 'sm-stk-by', w.stkBy || 'Noto Emoji by Google · CC BY 4.0'));
    ['pointerdown', 'wheel'].forEach(t => box.addEventListener(t, () => { stk.hold = ''; }, { passive: true }));
    fxWire();
    return stk;
  }
  function stkTile(p, key) {
    const b = el('button', 'sm-stk-b'), im = el('img'); b.type = 'button'; b.title = p.name; b.setAttribute('aria-label', p.name); b.dataset.tool = key; im.alt = ''; im.decoding = 'async'; im.draggable = false; im.hidden = true; b.appendChild(im); b._p = p;
    b.addEventListener('click', e => {
      e.stopPropagation(); if (e.detail === 2 && stk.last === b) return;
      fxHush(); stk.last = b; stkPut(p, b);
    });
    stkEye(b);
    return b;
  }
  let stkIo = null;
  function stkEye(b) {
    if (typeof IntersectionObserver !== 'function') { stkPic(b); return; }
    if (!stkIo) stkIo = new IntersectionObserver(all => { all.forEach(x => { if (x.isIntersecting) { stkIo.unobserve(x.target); stkPic(x.target); } }); }, { root: document, rootMargin: '160px 0px' });
    stkIo.observe(b);
  }
  function stkPic(b) {
    const p = b._p, im = b.firstChild; if (p.mid && demoOn()) return;
    (p.mid ? stkOwn(p.mid) : FM.stickers.still(p.code)).then(u => { im.src = u; im.hidden = false; const c = b.querySelector('.sm-stk-c'); if (c) c.remove(); b._miss = false; },
      () => { b._miss = true; if (p.code && !b.querySelector('.sm-stk-c')) b.appendChild(el('span', 'sm-stk-c', FM.stickers.char(p.code))); });
  }
  const stkOwns = new Map();
  function stkOwn(mid) {
    if (stkOwns.has(mid)) return stkOwns.get(mid);
    const p = (async () => {
      const f = await FM.mediaLib.getFile(mid); if (!f) throw new Error('no file');
      const r = await FM.loadImageFile(f, { still: true }), k = Math.min(1, 180 / Math.max(r.width, r.height)), c = el('canvas'); c.width = Math.max(1, Math.round(r.width * k)); c.height = Math.max(1, Math.round(r.height * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.el, 0, 0, c.width, c.height); if (r.url) URL.revokeObjectURL(r.url);
      return c.toDataURL('image/png');
    })();
    stkOwns.set(mid, p); p.catch(() => { stkOwns.delete(mid); });
    return p;
  }
  function stkPut(p, b) {
    const S = FM.spine, w = W(), sh = stk, pid = FM.startedIn ? FM.startedIn() : null, at = Math.max(0, FM.time || 0), here = () => isSimple() && (!FM.stillIn || FM.stillIn(pid));
    if (b.classList.contains('sm-busy')) return;
    const ro = S.roReason ? S.roReason() : ''; if (ro) { S.explain(ro); return; }
    const busy = on => { b.classList.toggle('sm-busy', on); if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); };
    busy(true); FM._importing = (FM._importing || 0) + 1;
    Promise.resolve(p.code ? FM.stickers.file(p.code) : p.file || null).then(f => (sh.line = sh.line.then(async () => {
      for (let i = 0; i < 400 && (S.running || S.queue.length); i++) await new Promise(r => setTimeout(r, 25));
      if (!here()) { if (FM.toast) FM.toast(w.stkLeft || 'Not added. You switched projects', 4000); return; }
      let ok = false; sh.had = new Set(FM.scene.layers.map(l => l.id));
      try { ok = p.mid ? await useTile(FM.mediaLib, p.mid, rec => S.cmd.addStickerRec(rec, at)) : await S.cmd.addSticker(f, at, !!p.code); } finally { sh.had = null; }
      if (!ok) return;
      const mine = p.file && FM.mediaLib ? FM.mediaLib.list()[0] : null, x = p.key || (p.mid ? 'm:' + p.mid : mine && mine.kind === 'image' ? 'm:' + mine.mid : '');
      if (!x) return;
      FM.stickers.note(x);
      if (sh.yours.contains(b) && b !== sh.plus) return;
      sh.used = [x].concat(sh.used.filter(y => y !== x));
      if (panelKind === 'stickers' && sh.box.isConnected) { stkDress(); fxSift(); fxSettle(false); }
    }))).catch(e => { if (e && e.away) { if (FM.toast) FM.toast((w.stkAway || (n => n + ' needs a connection the first time'))(p.name)); } else if (FM.reportError) FM.reportError('Add sticker', e); }).finally(() => { FM._importing = Math.max(0, (FM._importing || 1) - 1); busy(false); });
  }
  function stkDress() {
    const sh = stk, w = W(), lib = FM.mediaLib, hide = demoOn(), own = new Map((lib && lib.list ? lib.list() : []).map(e => [e.mid, e]));
    const on = sh.used.map(x => x.charAt(0) === 'c' ? FM.stickers.of(x.slice(2)) : own.has(x.slice(2)) ? { key: x, mid: x.slice(2), name: hide ? w.aPhoto || 'Photo' : String(own.get(x.slice(2)).name || w.aPhoto || 'Photo').replace(/\.\w{2,5}$/, '').slice(0, 80) } : null).filter(Boolean);
    const sig = hide + on.map(p => p.key).join(' '); if (sh.yours._sig === sig) return;
    const m = sh.last && sh.last.isConnected && !sh.yours.contains(sh.last) ? sh.last : sh.top > 0 ? sh.tiles.values().next().value : null, y = () => m ? m.getBoundingClientRect().top - sh.box.getBoundingClientRect().top : 0, y0 = y();
    sh.yours._sig = sig; sh.yours._grid.textContent = ''; sh.yours._grid.appendChild(sh.plus); on.forEach(p => sh.yours._grid.appendChild(stkTile(p, 'stk:y:' + p.key))); sh.yours._n.textContent = on.length ? String(on.length) : '';
    sh.top = Math.max(0, sh.top + y() - y0);
  }
  function stkSheet(root) {
    trWire();
    const sh = stkShelf(), desk = railOn(), fresh = sh.anew, ae = document.activeElement, lost = !ae || ae === document.body || !ae.isConnected, keep = trFocus; sh.anew = false; sh.bare = !lookOn();
    if (desk && !(fxFind && fxFind.sheet)) fxFind = { id: PROJECT, sel: '', sheet: true, open: false, typing: false, text: '', left: 0, top: 0 }; else if (!desk && fxFind && fxFind.sheet && !fxFind.open) fxFind = null;
    const box = el('div', 'sm-trs sm-fxsh sm-stk' + (desk ? ' sm-desk' : '')); box.setAttribute('role', 'group'); box.setAttribute('aria-label', sh.name);
    if (!sh.bare) { const head = el('div', 'sm-trs-head'); head.append(panelBack(), el('div', 'sm-trs-t', sh.name)); box.appendChild(head); }
    if (desk) { const f = el('div', 'sm-fxc sm-stk-f'); f.appendChild(fxFieldS(sh.word)); box.appendChild(f); }
    box.append(fxTop(sh), sh.box); root.appendChild(box);
    stkDress(); fxSift();
    if (fresh) { sh.top = 0; sh.first = desk || sh.used.length ? null : sh.tiles.values().next().value._home.parentNode; }
    fxSettle(false);
    const n = !lost ? null : fxFind && fxFind.sheet && fxFind.typing ? box.querySelector('.sm-fx-q') : keep && !fresh ? box.querySelector(keep) : null;
    if (n) { n.focus({ preventScroll: true }); if (n.setSelectionRange && n.value) n.setSelectionRange(n.value.length, n.value.length); }
  }
  function fxSlide(box, key, label, o) {
    const row = el('div', 'sm-look-row'), rng = el('input', 'sm-look-r'), val = el('span', 'sm-look-v', o.says(o.v));
    rng.type = 'range'; rng.min = String(o.min); rng.max = String(o.max); rng.step = String(o.step); rng.value = String(o.v); rng.dataset.look = 'fx-' + key; rng.setAttribute('aria-label', label); rng.setAttribute('aria-valuetext', o.says(o.v)); rangeP(rng);
    rng.addEventListener('input', () => { const v = parseFloat(rng.value); val.textContent = o.says(v); rng.setAttribute('aria-valuetext', o.says(v)); rangeP(rng); o.show(v); });
    rng.addEventListener('change', () => { const v = parseFloat(rng.value); lookUndrag(); o.land(v); });
    row.append(el('span', 'sm-look-l', label), rng, val); box.appendChild(row);
  }
  function fxTryOn(id, write) {
    const S = FM.spine, L = FM.layerById(FM.scene, id), f = L && fxAt ? S.fxFind(L, fxAt.ref) : null; if (!f) return;
    if (!lookDrag || lookDrag.id !== id) { lookUndrag(); lookDrag = { id: id, pre: JSON.stringify(L.effects || [], FM.jsonReplacer), last: null }; }
    write(L, f);
    lookDrag.last = JSON.stringify(L.effects || [], FM.jsonReplacer);
    if (FM.requestRender) FM.requestRender();
  }
  function fxPanel(root, l) {
    const S = FM.spine, w = W(), id = l.id, f = fxAt && fxAt.id === id ? S.fxFind(l, fxAt.ref) : null; if (!f) return false;
    const P = S.fxPage(l, f), ref = fxAt.ref = S.fxRef(l, f), name = fxLabel(f.type), box = el('div', 'sm-look sm-mtp sm-fxp' + (railOn() ? ' sm-desk' : '')), head = el('div', 'sm-look-tabs');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', name);
    const bin = el('button', 'sm-fxp-x'), off = w.fxTakeOff || 'Take it off'; bin.type = 'button'; bin.dataset.look = 'fx-off'; bin.innerHTML = svg('delete'); bin.title = off; bin.setAttribute('aria-label', off + ', ' + name);
    bin.addEventListener('click', e => {
      e.stopPropagation(); lookUndrag(); const own = fxAt.list;
      Promise.resolve(S.cmd.fxRemove(id, ref)).then(ok => { if (ok && own === PROJECT && isSimple() && !FM.layerById(FM.scene, id) && (!panelFor || panelFor === id) && !subFor) FM.simpleTools.openEffects(null, true); }, () => {});
    });
    head.append(panelBack(), el('span', 'sm-mtp-t', name), bin); box.appendChild(head);
    if (P.whens.length) box.appendChild(fxSwitch(l, f, ref));
    if (P.when === 'start' || P.when === 'end') fxSlide(box, 'len', w.fxLen || 'Length', { v: Math.round(P.len * 100) / 100, min: P.lenMin, max: P.lenMax, step: 0.1, says: v => (Math.round(v * 10) / 10).toFixed(1) + ' s', show: v => fxTryOn(id, (L, g) => S.fxWhenApply(L, g, P.when, v)),
      land: v => { if (Math.abs(v - P.len) > 0.005) Promise.resolve(S.cmd.fxWhen(id, ref, P.when, v)).then(ok => { if (ok) fxPlay(); }, () => {}); } });
    P.dials.forEach(d => {
      if (!d.color) { fxSlide(box, d.key, d.label, { v: d.v, min: d.min, max: d.max, step: d.step, says: v => S.fxSays(d, v), show: v => fxTryOn(id, (L, g) => S.fxDialApply(L, g, d.key, v)), land: v => { if (Math.abs(v - d.v) > 1e-9) S.cmd.fxDial(id, ref, d.key, v); } }); return; }
      const row = el('div', 'sm-look-row'), sw = el('label', 'sm-bg-c sm-fxp-c'), inp = el('input'); sw.style.setProperty('--c', d.v); sw.title = d.label;
      inp.type = 'color'; inp.value = /^#[0-9a-f]{6}$/i.test(d.v) ? d.v : '#ffffff'; inp.dataset.look = 'fx-' + d.key; inp.setAttribute('aria-label', d.label); inp.addEventListener('click', e => e.stopPropagation());
      FM.colourPick(inp, v => { sw.style.setProperty('--c', v); fxTryOn(id, (L, g) => S.fxDialApply(L, g, d.key, v)); }, v => { lookUndrag(); S.cmd.fxDial(id, ref, d.key, v); }, lookUndrag);
      sw.appendChild(inp); row.append(el('span', 'sm-look-l', d.label), sw); box.appendChild(row);
    });
    root.appendChild(box);
    const ae = document.activeElement, g = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? box.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null;
    if (g) g.focus({ preventScroll: true });
    return true;
  }
  function itemFxPage(R, one) {
    const w = W(), who = whoOf(R, one);
    ownHead('itemfx', subFor.key === 'effects' ? w.change || 'Change effect' : w.addEffect || 'Add effect', who, (w.backTo || 'Back to') + ' ' + who + '’s tools');
    const run = strip(tray);
    lazyRoot = tray;
    try { SUBS[subFor.key].fill(R, subFor, run); } finally { lazyRoot = null; }
    fxPage(run);
    edges(run);
  }
  let tfxTab = 'style', tfxKeep = null, tfxDrag = null, tfxPv = null, tfxWired = false;
  const TFX_HOLD_MS = 360, TFX_HOVER_MS = 250, TFX_SLOP = 10;
  const TFX_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  function tfxCan(id) {
    const L = id && FM.scene ? FM.layerById(FM.scene, id) : null;
    return !!(L && L.type === 'text' && !Array.isArray(L.captions) && lookOn() && FM.tfx2 && FM.fxRegistry);
  }
  function tfxHas(L, type) { return !!(L && (L.effects || []).some(e => e && e.type === type)); }
  const tfxWashed = L => !!L && (L.effects || []).some(e => e && e.type === 'gradientoverlay' && e.enabled !== false);
  function tfxUndrag() {
    if (!tfxDrag) return;
    const d = tfxDrag, L = FM.layerById && FM.scene ? FM.layerById(FM.scene, d.id) : null;
    tfxDrag = null;
    if (L && JSON.stringify(L.color) === d.last) { try { L.color = JSON.parse(d.pre); } catch (e) {} if (L === d.L) d.back(); }
    if (FM.requestRender) FM.requestRender();
  }
  function tfxPreviewColour(id, hex) {
    const L = FM.layerById(FM.scene, id); if (!L || !FM.setProp) return;
    if (!tfxDrag || tfxDrag.id !== id) { tfxUndrag(); tfxDrag = { id: id, pre: JSON.stringify(L.color), last: null, L: L, back: FM.tfx2.rest(L) }; }
    FM.setProp(L, 'color', hex, FM.time || 0);
    tfxDrag.last = JSON.stringify(L.color);
    if (FM.requestRender) FM.requestRender();
  }
  function tfxStage(name) {
    const box = el('div', 'fxb-m5-stage'); box.setAttribute('aria-hidden', 'true'); box.dataset.kind = 'simple';
    const live = el('span', 'fxb-m5-live'); live.appendChild(el('i', null)); live.appendChild(document.createTextNode('Trying ' + name));
    box.appendChild(live);
    const m = document.getElementById('main') || document.getElementById('preview');
    const r = m ? m.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, bottom: window.innerHeight };
    let bottom = r.bottom;
    const sh = document.getElementById('inspector-panel');
    if (phone.matches && sh && sh.classList.contains('open')) { const t = sh.getBoundingClientRect().top; if (t > r.top && t < bottom) bottom = t; }
    box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = Math.max(0, bottom - r.top) + 'px';
    document.body.appendChild(box);
    return box;
  }
  function tfxPlay(kind, elm, p) {
    const ran = !!FM.playing || !!tfxOn;
    tfxStay(); tfxStop();
    const L = FM.layerById(FM.scene, p.id), X = FM.fxRegistry;
    let inst = null;
    try { inst = (L && X) ? (p.make ? p.make(L) : X.newInstance(p.type, L)) : null; } catch (e) { inst = null; }
    if (!inst) return;
    if (FM.playing && FM.pause) FM.pause();
    const h = { kind: kind, elm: elm, id: p.id, back: FM.time || 0, timer: 0, stage: null, ran: ran, L: L };
    tfxPv = h;
    const cb = p.swap && FM.spine && FM.spine.isFxl && FM.spine.isFxl(L) ? L.effects.filter(f => f && f.type === 'copybg' && f.sm === 1)[0] : null;
    FM._fxPreview = { id: p.id, list: cb ? [cb, inst] : [inst], swap: !!p.swap, rest: p.rest || null, less: p.less || null };
    elm.classList.add('tfx-held');
    h.stage = tfxStage(p.name);
    const st = +L.start || 0, du = Math.max(0.25, +L.duration || 0), t0 = Date.now();
    const frame = () => {
      h.timer = 0;
      if (tfxPv !== h) return;
      if (!elm.isConnected) { tfxStop(true); return; }
      const a = performance.now();
      if (FM._fxWave) FM._fxWave(Date.now() - t0);
      try { if (FM.setTime) FM.setTime(st + (((Date.now() - t0) / 1000) % du)); } catch (e) { }
      const spent = performance.now() - a;
      if (tfxPv === h) h.timer = setTimeout(frame, Math.min(400, Math.max(1000 / 24 - spent, spent)));
    };
    frame();
  }
  let tfxOn = 0;
  const tfxStay = () => { if (tfxOn) { clearTimeout(tfxOn); tfxOn = 0; } };
  function tfxStop(on) {
    const h = tfxPv; if (!h) return false;
    tfxPv = null;
    if (h.timer) clearTimeout(h.timer);
    if (FM._fxPreview && FM._fxPreview.id === h.id) FM._fxPreview = null;
    if (h.stage && h.stage.parentNode) h.stage.parentNode.removeChild(h.stage);
    if (h.elm) h.elm.classList.remove('tfx-held');
    try { if (FM.setTime) FM.setTime(h.back); else if (FM.refreshCanvas) FM.refreshCanvas(); } catch (e) {}
    if (on && h.ran) {
      tfxStay();
      tfxOn = setTimeout(() => {
        tfxOn = 0;
        if (!FM.playing && FM.layerById(FM.scene, h.id) === h.L && !(FM.home && FM.home.isOpen && FM.home.isOpen()) && Math.abs((FM.time || 0) - h.back) < 1e-3 && FM.requestPlay) FM.requestPlay();
      }, 400);
    }
    return true;
  }
  let tfxAt = null, tfxPick = ['', -1e9];
  function tfxAttach(t, spec, add) {
    let timer = 0, x0 = 0, y0 = 0, pid = null;
    const clear = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const mine = k => !!(tfxPv && tfxPv.elm === t && tfxPv.kind === k);
    const go = kind => { const p = t.isConnected ? spec() : null; if (p) tfxPlay(kind, t, p); };
    t.addEventListener('click', e => {
      if (!t._tfxLift) { tfxStop(); return; }
      t._tfxLift = false; e.stopImmediatePropagation(); e.preventDefault();
    }, true);
    t.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || (e.button && e.button !== 0)) return;
      x0 = e.clientX; y0 = e.clientY; pid = e.pointerId; clear();
      timer = setTimeout(() => { timer = 0; if (pid != null) go('hold'); }, TFX_HOLD_MS);
    });
    t.addEventListener('pointermove', e => {
      if (e.pointerId !== pid || !timer) return;
      if (Math.abs(e.clientX - x0) > TFX_SLOP || Math.abs(e.clientY - y0) > TFX_SLOP) { clear(); pid = null; }
    });
    t.addEventListener('pointerup', e => {
      if (e.pointerId !== pid) return;
      clear(); pid = null;
      if (!mine('hold')) return;
      const at = document.elementFromPoint(e.clientX, e.clientY), on = !!(at && t.contains(at));
      tfxStop(!on);
      if (on) { add(); t._tfxLift = true; setTimeout(() => { t._tfxLift = false; }, 400); }
    });
    t.addEventListener('touchend', e => { if (t._tfxLift && e.cancelable) e.preventDefault(); }, { passive: false });
    t.addEventListener('pointercancel', e => { if (e.pointerId !== pid) return; clear(); pid = null; if (mine('hold')) tfxStop(true); });
    t.addEventListener('contextmenu', e => { if (timer || mine('hold')) e.preventDefault(); });
    t.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      clear();
      if (tfxAt && Math.abs(e.clientX - tfxAt[0]) < 4 && Math.abs(e.clientY - tfxAt[1]) < 4) return;
      tfxAt = null;
      timer = setTimeout(() => { timer = 0; go('hover'); }, TFX_HOVER_MS);
    });
    t.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clear(); if (mine('hover')) tfxStop(true); });
  }
  function tfxTick(t) { const b = el('span', 'tfx-onb'); b.setAttribute('aria-hidden', 'true'); b.innerHTML = FM.tfx2.TICK; t.appendChild(b); }
  function tfxTile(L, type, name) {
    const X = FM.tfx2, has = tfxHas(L, type), id = L.id;
    const t = el('button', 'tfx-tile'); t.type = 'button'; t.dataset.tfx = type; t.setAttribute('aria-pressed', String(has));
    t.setAttribute('aria-label', name + (has ? ', on this text' : ''));
    if (has) { tfxTick(t); const n = fxNow(id); if (n && n.f.type === type) t.setAttribute('aria-current', 'true'); }
    t.appendChild(X.well(type)); t.appendChild(el('span', 'tfx-nm', name));
    const add = e => {
      const k = id + '/' + type, now = (e && e.timeStamp) || performance.now();
      if (tfxPick[0] === k && now - tfxPick[1] < 500) return;
      tfxPick = [k, now];
      const n = has ? fxNow(id) : null, f = n && n.f.type !== type ? FM.spine.fxOn(n.L).filter(x => x.type === type).pop() : null;
      if (f) { fxChoose(id, { id: id, ref: FM.spine.fxRef(n.L, f), type: type }); return; }
      fxSel = null; if (has) FM.spine.cmd.itemEffectOff(id, type); else FM.spine.cmd.itemEffect(id, type, FM.time);
    };
    t.addEventListener('click', e => { e.stopPropagation(); tfxStop(); if (e.detail) tfxAt = [e.clientX, e.clientY]; add(e); });
    tfxAttach(t, () => (has ? null : { id: id, type: type, name: name }), add);
    return t;
  }
  function tfxStrokeTile(L) {
    const on = !!(L.stroke && L.stroke.enabled), id = L.id;
    const t = el('button', 'tfx-tile' + (on ? ' tfx-pk' : '')); t.type = 'button'; t.dataset.tfx = '_stroke'; t.setAttribute('aria-pressed', String(on));
    t.setAttribute('aria-label', 'Outline' + (on ? ', on this text' : ''));
    if (on) tfxTick(t);
    t.appendChild(FM.tfx2.well('_stroke')); t.appendChild(el('span', 'tfx-nm', 'Outline'));
    t.addEventListener('click', e => { e.stopPropagation(); FM.spine.cmd.edge(id, 'stroke', { enabled: !on }); });
    return t;
  }
  function tfxWire() {
    if (tfxWired) return;
    tfxWired = true;
    document.addEventListener('click', e => { if (tfxOn && !(e.target.closest && e.target.closest('.sm-tfx .tfx-tab, .sm-tfx .tfx-ib'))) tfxStay(); }, true);
    document.addEventListener('scroll', e => {
      const n = e.target, box = (panelKind === 'tfx' && tfxKeep) ? document.querySelector('#inspector .sm-tfx') : null;
      if (!box || !n || n.nodeType !== 1) return;
      if (n.classList.contains('tfx-shelf') && box.contains(n)) tfxKeep.left[n.getAttribute('aria-label')] = n.scrollLeft;
      else if (n.contains(box)) tfxKeep.top = n.scrollTop;
    }, { capture: true, passive: true });
    document.addEventListener('focusin', e => {
      const n = e.target, box = (panelKind === 'tfx' && tfxKeep) ? document.querySelector('#inspector .sm-tfx') : null;
      if (box && n && box.contains(n) && n.dataset) tfxKeep.focus = n.dataset.tfx || '';
    });
  }
  function tfxScroller(n) {
    for (let p = n && n.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight) return p;
    }
    return null;
  }
  function tfxSheet(root, L) {
    const S = FM.spine, X = FM.tfx2, id = L.id, key = id + '/' + tfxTab;
    tfxWire(); fxText(L);
    const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
    if (!tfxKeep || tfxKeep.key !== key) tfxKeep = { key: key, top: 0, left: {}, focus: '' };
    const keep = tfxKeep, offer = {};
    (S.itemEffects ? S.itemEffects(L) : []).forEach(p => { if (p && !p.preset) offer[p.key] = p; });
    const box = el('div', 'sm-tfx'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Add an effect to ' + (L.name || 'Text'));
    const head = el('div', 'tfx-head'), srow = el('div', 'tfx-srow');
    const back = panelBack(); back.classList.add('tfx-ib'); back.title = 'Back to the text’s tools'; back.setAttribute('aria-label', back.title); back.dataset.tfx = 'back';
    srow.appendChild(back);
    const t = FM.time || 0, cur = X.hex(FM.evalProp ? FM.evalProp(L.color, t) : L.color), wash = tfxWashed(L), grad = !!FM.fillModeOf && FM.fillModeOf(L) === 'gradient';
    const sws = el('div', 'tfx-sws'); sws.setAttribute('role', 'radiogroup'); sws.setAttribute('aria-label', 'Text colour');
    const pick = el('label', 'tfx-sw pick'); pick.setAttribute('aria-label', 'Pick any colour for the text');
    const ps = el('span'); ps.innerHTML = TFX_PLUS;
    const pin = document.createElement('input'); pin.type = 'color'; pin.className = 'tfx-pick-in'; pin.value = cur; pin.dataset.tfx = 'pick';
    pin.setAttribute('aria-label', 'Pick any colour for the text');
    FM.colourPick(pin, v => tfxPreviewColour(id, v), v => { tfxUndrag(); S.cmd.textColour(id, v); }, tfxUndrag);
    pin.addEventListener('click', e => e.stopPropagation());
    pick.append(ps, pin); sws.appendChild(pick);
    X.SWATCHES.filter(s => !s[2]).forEach(s => {
      const on = !wash && !grad && cur === s[1], b = el('button', 'tfx-sw' + (on ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-label', s[0] + ' text'); b.dataset.hex = s[1]; b.dataset.tfx = 'sw:' + s[1];
      const sp = el('span'); sp.style.setProperty('--c', s[1]); b.appendChild(sp);
      b.addEventListener('click', e => { e.stopPropagation(); S.cmd.textColour(id, s[1]); });
      sws.appendChild(b);
    });
    if (offer.gradientoverlay) {
      const g = el('button', 'tfx-sw grad' + (wash ? ' on' : '')); g.type = 'button'; g.setAttribute('role', 'radio'); g.setAttribute('aria-checked', String(wash));
      g.setAttribute('aria-label', 'Gradient text (Colour Wash)'); g.dataset.tfx = 'grad'; g.appendChild(el('span'));
      g.addEventListener('click', e => { e.stopPropagation(); const l = FM.layerById(FM.scene, id); if (l && !tfxWashed(l)) S.cmd.itemEffect(id, 'gradientoverlay', FM.time); });
      sws.appendChild(g);
    }
    srow.appendChild(sws); head.appendChild(srow);
    const tabs = el('div', 'tfx-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Text effects');
    X.TABS.forEach(tb => {
      const on = tfxTab === tb[0], b = el('button', 'tfx-tab' + (on ? ' on' : ''), tb[1]);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(on)); b.dataset.tab = tb[0]; b.dataset.tfx = 'tab:' + tb[0];
      b.addEventListener('click', e => {
        e.stopPropagation();
        if (tfxTab === tb[0]) return;
        tfxTab = tb[0]; tfxKeep = { key: id + '/' + tfxTab, top: 0, left: {}, focus: 'tab:' + tb[0] };
        tfxStop();
        const p = box.parentNode, l = FM.layerById(FM.scene, id);
        if (p && l) { box.remove(); tfxSheet(p, l); }
      });
      tabs.appendChild(b);
    });
    head.appendChild(tabs);
    const body = el('div', 'tfx-body'); body.setAttribute('role', 'tabpanel');
    X.shelves(tfxTab).forEach(sh => {
      const ids = sh[1].filter((k, i, a) => a.indexOf(k) === i && (k === '_stroke' || offer[k]));
      if (!ids.length) return;
      const lab = el('div', 'tfx-sh', X.label(sh[0])); lab.setAttribute('aria-hidden', 'true'); body.appendChild(lab);
      const shelf = el('div', 'tfx-shelf'); shelf.setAttribute('role', 'group'); shelf.setAttribute('aria-label', sh[0]);
      ids.forEach(k => shelf.appendChild(k === '_stroke' ? tfxStrokeTile(L) : tfxTile(L, k, offer[k].name)));
      wheelOn(shelf);
      body.appendChild(shelf);
    });
    if (!body.children.length) body.appendChild(el('div', 'tfx-none', 'No effects here for this text.'));
    const foot = fxFoot(id); box.append(head, body); if (foot) box.appendChild(foot);
    root.appendChild(box);
    const put = () => {
      if (!box.isConnected) return;
      box.querySelectorAll('.tfx-shelf').forEach(s => { const x = keep.left[s.getAttribute('aria-label')]; if (x) s.scrollLeft = x; });
      const sc = tfxScroller(box); if (sc && keep.top) sc.scrollTop = keep.top;
    };
    put(); requestAnimationFrame(put);
    if (keep.focus && lost) { const n = box.querySelector('[data-tfx="' + CSS.escape(keep.focus) + '"]'); if (n) n.focus({ preventScroll: true }); }
  }
  let extrasOpen = false;
  let extrasKind = 'extras', extrasTab = null;
  const xIco ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    + '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>';
  function extrasTabs(kind) {
    const S = FM.spine, w = W(), all = (FM.addMenu && FM.addMenu._tabs) ? FM.addMenu._tabs() : [];
    const listOf = k => { const t = all.filter(x => x.key === k)[0]; if (!t) return []; try { return (typeof t.options === 'function' ? t.options() : t.options) || []; } catch (e) { return []; } };
    const elIcon = () => { const ce = listOf('object').filter(o => o && o.label === 'Custom elements')[0]; return ce && typeof ce.icon === 'string' ? ce.icon : xIco; };
    if (kind === 'templates') return [
      { key: 'template', options: () => {
        const list = listOf('template').filter(o => o && !o.emptyPanel && o.templateId != null);
        if (!list.length) return [{ emptyPanel: { icon: 'template', title: w.tplNone || 'Save a project as a template from Home' } }];
        return list.map(o => ({ label: o.label, thumb: o.thumb || null, icon: o.icon, add: () => tplPick(o) }));
      } }
    ];
    return [
      { key: 'object', options: () => {
        const list = ((FM.elements && FM.elements.list) ? FM.elements.list() : []) || [], ic = elIcon();
        if (!list.length) return [{ emptyPanel: { mark: '◱', icon: (FM.newLook && FM.newLook.on && FM.newLook.on()) ? 'element' : undefined, title: w.extrasNoElements || 'No elements yet' } }];
        return list.map(e => ({ label: String((e && e.name) || w.extrasElement || 'Element'), thumb: (e && typeof e.thumb === 'string') ? e.thumb : null, icon: ic,
          add: () => { if (S && S.cmd && S.cmd.addElement) S.cmd.addElement(e.id); } }));
      } },
      { key: 'shape', options: () => listOf('shape').map(o => ({ label: o.label, icon: o.icon,
        add: () => { const f = o.add; if (S && S.cmd && S.cmd.addShape) S.cmd.addShape(f && f.shape, f && f.shapeOpts); } })) }
    ];
  }
  function tplAdd(o, pre) {
    const S = FM.spine;
    if (!S || !S.cmd || !S.cmd.addTemplate) return;
    Promise.resolve(S.cmd.addTemplate(o.templateId, pre)).then(ok => {
      if (ok !== true || !isSimple()) return;
      const w = W(), lines = FM.spineWords && FM.spineWords.lines, first = FM.scene.selectedId;
      const text = lines && lines.templateAdded ? lines.templateAdded(o.label, 0) : '';
      if (!text || !FM.templateFill || !FM.templateFill.open) return;
      S.say(text, { buttons: [{ label: w.tplSwap || 'Swap media', fn: () => { FM.templateFill.open(first); } }] });
    }).catch(() => {});
  }
  let tplHold = 0, tplSeq = 0, tplCh = null;
  function tplPick(o) {
    const S = FM.spine;
    if (!S || !S.readPack || !S.cmd || !S.cmd.addTemplate) return;
    const t = FM.time || 0, seq = ++tplSeq;
    tplHold = seq;
    (async () => {
      let pk = null;
      S.reading++;
      try { pk = await S.readPack('template', o.templateId); } catch (e) { pk = null; } finally { S.reading--; }
      if (tplHold === seq) tplHold = 0;
      if (seq !== tplSeq || !isSimple() || !extrasUp() || extrasKind !== 'templates') { if (pk && S.letGoPack) S.letGoPack(pk); return; }
      const R = (pk && !pk.missing) ? S.classify(FM.scene) : null;
      const places = (R && S.packSlots) ? S.packSlots(pk) : [];
      const mine = (places.length && S.myClips) ? S.myClips(R, places.length) : [];
      if (!places.length || !mine.length) { FM.simpleTools.closeExtras(); tplAdd(o, { pk: pk, t: t }); return; }
      choiceOff();
      if (S.holdPack) S.holdPack(pk);
      tplCh = { o: o, pk: pk, places: places, mine: !(S.mineFades && S.mineFades(R, mine.length)), busy: false };
      choiceDraw(null, true);
    })();
  }
  const tplMenu = () => document.querySelector('.addmenu[data-sm="extras"][data-sm-kind="templates"]');
  function choiceDraw(am, focus) {
    am = am || tplMenu();
    const ch = tplCh;
    if (!am || !ch) return false;
    const was = am.querySelector(':scope > .sm-tch'); if (was) was.remove();
    Array.from(am.children).forEach(c => { if (c.dataset.smWas == null) c.dataset.smWas = c.style.display || ''; c.style.display = 'none'; });
    const w = W(), n = ch.places.length, pc = !phone.matches;
    const box = el('div', 'sm-tch');
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', String(ch.o.label || ''));
    box.style.cssText = 'display:flex;flex-direction:column;gap:12px;box-sizing:border-box;width:100%;min-width:0;flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 12px 12px;color:var(--text)';
    const top = el('div', 'sm-tch-top');
    top.style.cssText = 'display:flex;align-items:center;gap:2px;min-height:44px;margin-left:-8px';
    const back = el('button', 'sm-tch-back'); back.type = 'button'; back.setAttribute('aria-label', w.tplBack || 'Back to templates');
    back.style.cssText = 'flex:0 0 44px;width:44px;height:44px;padding:0;border:0;background:transparent;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer';
    back.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    const name = el('div', 'sm-tch-name', String(ch.o.label || ''));
    name.style.cssText = 'flex:1;min-width:0;font-weight:700;font-size:17px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    top.appendChild(back); top.appendChild(name);
    const need = el('div', 'sm-tch-need');
    need.style.cssText = 'display:flex;align-items:center;gap:8px;font-weight:600;font-size:15px';
    need.innerHTML = svg('clips');
    const nic = need.firstElementChild; if (nic) { nic.setAttribute('width', '19'); nic.setAttribute('height', '19'); nic.style.cssText = 'width:19px;height:19px;flex:none;color:var(--accent)'; }
    need.appendChild(el('span', 'sm-tch-need-t', w.tplNeeds ? w.tplNeeds(n) : 'Needs ' + n + ' clips'));
    const row = el('div', 'sm-tch-places');
    row.setAttribute('role', 'list'); if (w.tplPlaces) row.setAttribute('aria-label', w.tplPlaces(n));
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px 8px';
    ch.places.forEach((p, i) => {
      const secs = (Math.round((+p.dur || 0) * 10) / 10).toFixed(1);
      const it = el('div', 'sm-tch-place'); it.setAttribute('role', 'listitem'); if (w.tplPlace) it.setAttribute('aria-label', w.tplPlace(i + 1, secs));
      it.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px';
      const fr = el('span', 'sm-tch-fr', String(i + 1)); fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'width:40px;height:64px;box-sizing:border-box;border-radius:7px;border:1.5px dashed var(--text-faint);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:17px;color:var(--text-dim)';
      const d = el('span', 'sm-tch-d', secs + 's'); d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'font-size:12px;font-weight:600;color:var(--text-dim)';
      it.appendChild(fr); it.appendChild(d); row.appendChild(it);
    });
    const acts = el('div', 'sm-tch-acts');
    acts.style.cssText = 'display:grid;grid-template-columns:' + (ch.mine ? '1fr 1fr' : '1fr') + ';gap:10px' + (pc ? '' : ';position:sticky;bottom:0;margin-top:auto;padding-top:8px;background:var(--panel)');
    const btn = (cls, text, main) => {
      const b = el('button', cls, text); b.type = 'button';
      b.style.cssText = 'min-height:48px;min-width:0;padding:0 10px;border-radius:9px;font:700 15px/1.15 var(--font-ui,system-ui,sans-serif);cursor:pointer;-webkit-tap-highlight-color:transparent;'
        + (main ? 'border:0;background:var(--accent);color:#06231d' : 'border:1px solid var(--line);background:transparent;color:inherit');
      return b;
    };
    const use = btn('sm-tch-use', w.tplUse || 'Use template', !ch.mine), mine = ch.mine ? btn('sm-tch-mine', w.tplMine || 'Use my clips', true) : null;
    acts.appendChild(use); if (mine) acts.appendChild(mine);
    back.addEventListener('click', () => { const b = choiceOff(); const t = b && tplMenu(); if (t) { const f = t.querySelector('.addmenu-card'); if (f) f.focus({ preventScroll: true }); } });
    use.addEventListener('click', () => {
      const c = tplCh; if (!c || c.busy) return;
      tplCh = null; FM.simpleTools.closeExtras();
      tplAdd(c.o, { pk: c.pk, t: FM.time || 0 });
      if (FM.spine && FM.spine.unholdPack) FM.spine.unholdPack(c.pk);
    });
    if (mine) mine.addEventListener('click', async () => {
      const c = tplCh, S = FM.spine; if (!c || c.busy || !S || !S.cmd || !S.cmd.useMyClips) return;
      c.busy = true; S.lastRefusal = null;
      let ok = false;
      try { ok = await S.cmd.useMyClips(c.o.templateId, { pk: c.pk, t: FM.time || 0 }); } catch (e) { ok = false; }
      c.busy = false;
      if (tplCh !== c) return;
      if (ok !== true && S.lastRefusal) { if (S.lastRefusal === 'tplFade') c.mine = false; choiceDraw(null, false); return; }
      tplCh = null; FM.simpleTools.closeExtras();
      if (S.unholdPack) S.unholdPack(c.pk);
    });
    [top].concat(pc ? [acts, need, row] : [need, row, acts]).forEach(x => box.appendChild(x));
    am.appendChild(box);
    if (focus) { try { (mine || use).focus({ preventScroll: true }); } catch (e) {} }
    return true;
  }
  function choiceOff() {
    const c = tplCh; tplCh = null;
    if (c && c.pk && FM.spine && FM.spine.unholdPack) FM.spine.unholdPack(c.pk);
    const am = tplMenu(), box = am && am.querySelector(':scope > .sm-tch');
    if (!am || !box) return false;
    box.remove();
    Array.from(am.children).forEach(x => { if (x.dataset.smWas != null) { x.style.display = x.dataset.smWas; delete x.dataset.smWas; } });
    return true;
  }
  function withWords(R, id) {
    if (!R || !R.movesWith || !id) return '';
    const a = R.movesWith(id), L = a && FM.layerById ? FM.layerById(FM.scene, a) : null;
    if (!L || !FM.spine || !FM.spine.itemWord) return '';
    const f = (FM.spineWords && FM.spineWords.lines && FM.spineWords.lines.movesWith) || (n => 'Moves with ' + n);
    return f(FM.spine.itemWord(L, R));
  }
  function withTag(text) { const s = el('span', 'sm-with', text); s.title = text; return s; }
  function extrasMark() {
    const b = tools && tools.querySelector('.sm-tool[data-tool="clips"]'), t = tools && tools.querySelector('.sm-tool[data-tool="templates"]');
    if (b) b.setAttribute('aria-pressed', extrasOpen && extrasKind !== 'templates' ? 'true' : 'false');
    if (t) t.setAttribute('aria-pressed', extrasOpen && extrasKind === 'templates' ? 'true' : 'false');
  }
  function extrasSheetOff() {
    const grid = document.getElementById('add-grid'), sheet = document.getElementById('add-sheet');
    if (!grid || !grid.querySelector(':scope > .addmenu[data-sm="extras"]')) return;
    if (sheet && sheet.classList.contains('open') && FM.mobile && FM.mobile.closeAdd) FM.mobile.closeAdd();
  }
  function drawExtras(root, title) {
    const w = W(), name = extrasKind === 'templates' ? (w.templates || 'Templates') : (w.extras || 'Extras');
    if (title) title.textContent = name;
    if (!FM.addMenu || !FM.addMenu.render) return false;
    FM.addMenu.render(root, { variant: 'panel', tabs: extrasTabs(extrasKind), tab: extrasTab, host: root, onAfterAdd: () => { if (!tplHold) FM.simpleTools.closeExtras(); } });
    const am = root.querySelector(':scope > .addmenu');
    if (am) { am.dataset.sm = 'extras'; am.dataset.smKind = extrasKind; am.setAttribute('aria-label', name); }
    if (am && tplCh && extrasKind === 'templates') choiceDraw(am);
    extrasTab = null;
    return true;
  }
  let xa2Open = false, xa2Box = null;
  const xa2Can = () => isSimple() && phone.matches && lookOn();
  const XA2_SVG = '<svg viewBox="0 0 24 24" class="sm-xa2-ic" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const XA2_ICO = {
    media: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M3.6 17.2l5-4.4 3.4 2.9 3.1-2.6 5.3 4.4"/>',
    elements: '<path d="M12 2.6l8.2 4.7v9.4L12 21.4l-8.2-4.7V7.3z"/><path d="M3.8 7.3L12 12l8.2-4.7M12 12v9.4"/>',
    shape: '<rect x="4" y="4" width="9" height="9" rx="1.5"/><circle cx="16" cy="16" r="5"/>',
    template: '<path d="M7.5 7.5V5a2 2 0 0 1 2-2H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-1.5"/><rect x="3" y="7.5" width="14.5" height="13.5" rx="2.5"/><path d="M8.6 11.5v5.5l4.5-2.75z"/>'
  };
  function xa2Off() { if (xa2Box) { xa2Box.remove(); xa2Box = null; } }
  function xa2Sync(want) {
    if (!want) { xa2Open = false; xa2Off(); return; }
    if (xa2Box && xa2Box.isConnected) return;
    xa2Box = xa2Draw(); bar.appendChild(xa2Box);
  }
  function xa2Shut() {
    const back = !!(xa2Box && xa2Box.contains(document.activeElement));
    xa2Open = false; xa2Off(); lastSig = ''; FM.simpleTools.sync();
    const n = back && tray.querySelector('[data-tool="add"]'); if (n) n.focus({ preventScroll: true });
  }
  function xa2Draw() {
    const w = W(), box = el('div', 'sm-xa2'); box.id = 'sm-xa2';
    const dim = el('div', 'sm-xa2-dim'); dim.setAttribute('aria-hidden', 'true');
    dim.addEventListener('click', e => { e.stopPropagation(); if (e.isTrusted && e.detail >= 1) armShut(); xa2Shut(); });
    const sh = el('section', 'sm-xa2-sheet'); sh.setAttribute('role', 'group'); sh.setAttribute('aria-label', w.addTool || 'Add');
    const grab = el('i', 'sm-xa2-grab'); grab.setAttribute('aria-hidden', 'true');
    const grid = el('div', 'sm-xa2-grid');
    [['media', w.addMedia || 'Clips & media'], ['elements', w.addElements || 'Elements'], ['shape', w.addShape || 'Shape'], ['template', w.addTemplate || 'Template']].forEach(p => {
      const b = el('button', 'sm-xa2-at'); b.type = 'button'; b.dataset.pick = p[0];
      b.innerHTML = XA2_SVG + XA2_ICO[p[0]] + '</svg>';
      b.appendChild(el('span', 'sm-xa2-nm', p[1]));
      b.addEventListener('click', e => { e.stopPropagation(); if (e.isTrusted && e.detail >= 1) armShut(); xa2Pick(p[0]); });
      grid.appendChild(b);
    });
    sh.append(grab, grid);
    const lib = FM.mediaLib, list = (FM.spine.libraryVisuals ? FM.spine.libraryVisuals() : []).slice(0, 5), hide = demoOn();
    if (list.length) {
      const gl = el('div', 'sm-xa2-gl'); gl.appendChild(el('span', '', w.addRecent || 'Recent'));
      const row = el('div', 'sm-xa2-rec');
      list.forEach(e => {
        const kindWord = e.kind === 'image' ? (w.aPhoto || 'Photo') : (w.aVideo || 'Video');
        const name = hide ? kindWord : String(e.name || kindWord).replace(FILE_END, '$1').slice(0, 40);
        const sec = Math.max(1, Math.round(+e.dur || 0)), len = (!hide && e.kind !== 'image' && +e.dur > 0) ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '';
        const b = el('button', 'sm-xa2-rm'); b.type = 'button'; b.dataset.tool = 'recent:' + e.mid;
        b.setAttribute('aria-label', (w.addOne || 'Add') + ' ' + name + (len ? ', ' + len : '')); b.title = name;
        const th = el('span', 'sm-xa2-th'), im = el('img', 'sm-xa2-img'); im.alt = ''; im.decoding = 'async'; th.appendChild(im);
        if (len) th.appendChild(el('span', 'sm-xa2-d', len));
        b.appendChild(th);
        if (!hide && lib && lib.getThumb) lib.getThumb(e.mid).then(u => { if (typeof u === 'string' && /^data:image\//.test(u) && im.isConnected) im.src = u; }).catch(() => {});
        b.addEventListener('click', ev => { ev.stopPropagation(); if (ev.isTrusted && ev.detail >= 1) armShut(); xa2Open = false; xa2Off(); closeSub(); useTile(lib, e.mid, rec => FM.spine.cmd.addClipRec(rec).then(() => true, () => true)); });
        row.appendChild(b);
      });
      sh.append(gl, row);
    }
    box.append(dim, sh);
    return box;
  }
  function xa2Pick(k) {
    const kb = !!(xa2Box && xa2Box.contains(document.activeElement));
    xa2Open = false; xa2Off();
    if (kb) { const a = tray.querySelector('[data-tool="add"]'); if (a) a.focus({ preventScroll: true }); }
    if (k === 'media') { closeSub(); clipsTool(); return; }
    const r = k === 'template' ? FM.simpleTools.openExtras('templates', null, true) : FM.simpleTools.openExtras('extras', k === 'shape' ? 'shape' : 'object');
    if (r === false) { lastSig = ''; FM.simpleTools.sync(); }
  }
  let addPick = [], addWhere = 'end';
  const xa2DeskCan = () => isSimple() && !phone.matches && lookOn();
  const addUp = () => panelFor === PROJECT && panelKind === 'add';
  const XA2D_ICO = {
    browse: '<path d="M3 7.5V6.2A2.2 2.2 0 0 1 5.2 4h3.6l2.2 2.5h7.8A2.2 2.2 0 0 1 21 8.7v9.1a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    tick: '<path d="M5 12.5l4.2 4.2L19 7"/>'
  };
  function addWheres(R) {
    const S = FM.spine, w = W(), t = FM.time || 0, clips = R.main.filter(e => !e.slot), out = [{ v: 'end', label: w.atEnd || 'At the end' }];
    if (clips.length && t > clips[0].start + R.eps && t < R.trackEnd - R.eps) {
      const j = S.insertIndexAt(R, t), pe = j > 0 ? R.main[j - 1] : null, nm = pe ? S.itemWord(FM.layerById(FM.scene, pe.slot ? pe.members[0] : pe.id), R) : '';
      if (j < R.main.length) out.push({ v: j, label: j === 0 ? (w.beforeFirst || 'Before Clip 1') : (nm ? (w.afterClip || 'After ') + nm : (w.afterCard || 'After the card')) });
    }
    return out;
  }
  function addWhereDraw(seg, wheres) {
    if (!wheres.some(o => o.v === addWhere)) addWhere = addWhere !== 'end' && wheres[1] ? wheres[1].v : 'end';
    seg.dataset.sig = wheres.map(o => o.v + '/' + o.label).join('|');
    seg.textContent = '';
    wheres.forEach(o => {
      const b = el('button', 'sm-xa2d-sb', o.label); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.where = String(o.v);
      b.setAttribute('aria-checked', o.v === addWhere ? 'true' : 'false');
      b.addEventListener('click', e => { e.stopPropagation(); addWhere = o.v; seg.querySelectorAll('.sm-xa2d-sb').forEach(n => n.setAttribute('aria-checked', n === b ? 'true' : 'false')); });
      seg.appendChild(b);
    });
  }
  function addWhereMoved() {
    const seg = document.querySelector('#inspector > .sm-xa2d .sm-xa2d-seg'); if (!seg) return;
    const wheres = addWheres((FM.simpleTimeline && FM.simpleTimeline.read && FM.simpleTimeline.read()) || FM.spine.read(FM.scene));
    if (seg.dataset.sig === wheres.map(o => o.v + '/' + o.label).join('|')) return;
    const held = seg.contains(document.activeElement);
    addWhereDraw(seg, wheres);
    if (held) { const f = seg.querySelector('[aria-checked="true"]'); if (f) f.focus({ preventScroll: true }); }
  }
  function addGoWords(n) {
    const w = W();
    return n < 1 ? (w.addPickNone || 'Pick clips to add') : n === 1 ? (w.addOneClip || 'Add 1 clip') : String(w.addNClips || 'Add {n} clips').replace('{n}', n);
  }
  function addMark(box) {
    box.querySelectorAll('.sm-xa2d-tile').forEach(b => { const on = addPick.indexOf(b.dataset.mid) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    const go = box.querySelector('.sm-xa2d-go');
    if (go) { go.querySelector('.sm-xa2d-gl').textContent = addGoWords(addPick.length); go.setAttribute('aria-disabled', addPick.length ? 'false' : 'true'); }
  }
  function addPanel(root) {
    const S = FM.spine, w = W(), R = S.read(FM.scene), lib = FM.mediaLib, hide = demoOn();
    const list = (S.libraryVisuals ? S.libraryVisuals() : []).slice(0, 120);
    addPick = addPick.filter(mid => list.some(e => e.mid === mid));
    const box = el('div', 'sm-xa2d'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', w.addTool || 'Add');
    const head = el('div', 'sm-xa2d-head');
    head.appendChild(el('span', 'sm-xa2d-t', w.addTool || 'Add'));
    const pn = hide ? '' : projName().slice(0, 60);
    if (pn) head.appendChild(el('span', 'sm-xa2d-to', (w.addTo || 'to ') + pn));
    const x = el('button', 'sm-xa2d-x'); x.type = 'button'; x.innerHTML = svg('close');
    x.title = w.addClose || 'Close'; x.setAttribute('aria-label', x.title);
    x.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.back(); });
    head.append(x);
    const nav = el('div', 'sm-xa2d-nav');
    [['media', w.addMedia || 'Clips & media'], ['elements', w.addElements || 'Elements'], ['shape', w.addShape || 'Shape'], ['template', w.addTemplate || 'Template']].forEach(p => {
      const on = p[0] === 'media', b = el('button', 'sm-xa2d-an' + (on ? ' on' : '')); b.type = 'button'; b.dataset.pick = p[0];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.innerHTML = XA2_SVG + XA2_ICO[p[0]] + '</svg>';
      b.appendChild(el('span', 'sm-xa2d-nm', p[1]));
      if (!on) b.addEventListener('click', e => { e.stopPropagation(); FM.simpleTools.openSub('clips'); xa2Pick(p[0]); });
      nav.appendChild(b);
    });
    const vl = el('i', 'sm-xa2d-vl'); vl.setAttribute('aria-hidden', 'true');
    const col = el('div', 'sm-xa2d-col');
    const hd = el('div', 'sm-xa2d-hd'); hd.appendChild(el('span', 'sm-xa2d-k', w.addRecent || 'Recent'));
    const br = el('button', 'sm-xa2d-browse'); br.type = 'button'; br.dataset.tool = 'browse';
    br.innerHTML = XA2_SVG + XA2D_ICO.browse + '</svg>'; br.appendChild(el('span', '', w.addBrowse || 'Browse files'));
    br.addEventListener('click', e => {
      e.stopPropagation();
      const at = addWhere;
      pick('video/*,image/*,audio/*', true, f => { if (addUp()) FM.simpleTools.closePanel(); return at === 'end' ? S.cmd.append(f) : S.cmd.insert(f, at); });
    });
    hd.appendChild(br);
    col.appendChild(hd);
    if (list.length) {
      const grid = el('div', 'sm-xa2d-grid');
      list.forEach(e => {
        const kindWord = e.kind === 'image' ? (w.aPhoto || 'Photo') : (w.aVideo || 'Video');
        const name = hide ? kindWord : String(e.name || kindWord).replace(FILE_END, '$1').slice(0, 40);
        const sec = Math.max(1, Math.round(+e.dur || 0)), len = (!hide && e.kind !== 'image' && +e.dur > 0) ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '';
        const b = el('button', 'sm-xa2d-tile'); b.type = 'button'; b.dataset.mid = e.mid; b.dataset.tool = 'recent:' + e.mid;
        b.setAttribute('aria-label', name + (len ? ', ' + len : '')); b.title = name;
        const th = el('span', 'sm-xa2d-th'), im = el('img', 'sm-xa2d-img'); im.alt = ''; im.decoding = 'async'; th.appendChild(im);
        if (len) th.appendChild(el('span', 'sm-xa2d-d', len));
        const ck = el('span', 'sm-xa2d-ck'); ck.setAttribute('aria-hidden', 'true'); ck.innerHTML = XA2_SVG + XA2D_ICO.tick + '</svg>';
        th.appendChild(ck);
        b.append(th, el('span', 'sm-xa2d-tn', name));
        if (!hide && lib && lib.getThumb) lib.getThumb(e.mid).then(u => { if (typeof u === 'string' && /^data:image\//.test(u) && im.isConnected) im.src = u; }).catch(() => {});
        b.addEventListener('click', ev => {
          ev.stopPropagation();
          const i = addPick.indexOf(e.mid);
          if (i >= 0) addPick.splice(i, 1); else addPick.push(e.mid);
          addMark(box);
        });
        grid.appendChild(b);
      });
      col.appendChild(grid);
    } else col.appendChild(el('p', 'sm-xa2d-none', w.yourMediaNone || 'Nothing here yet: add a photo or video once and it is kept here'));
    const foot = el('div', 'sm-xa2d-foot');
    const wr = el('div', 'sm-xa2d-where'), wl = w.addWhereLabel || 'Where';
    wr.appendChild(el('span', 'sm-xa2d-lb', wl));
    const seg = el('div', 'sm-xa2d-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', wl);
    addWhereDraw(seg, addWheres(R));
    wr.appendChild(seg);
    foot.appendChild(wr);
    if (list.length) {
      const go = el('button', 'sm-xa2d-go'); go.type = 'button'; go.dataset.tool = 'addPicked';
      go.innerHTML = XA2_SVG + XA2D_ICO.plus + '</svg>'; go.appendChild(el('span', 'sm-xa2d-gl'));
      go.addEventListener('click', e => {
        e.stopPropagation();
        if (!addPick.length) return;
        const mids = addPick.slice(), at = addWhere;
        if (e.isTrusted && e.detail >= 1) armShut();
        addPick = [];
        FM.simpleTools.closePanel();
        useTiles(lib, mids, recs => FM.spine.cmd.addClipRecs(recs, at).then(() => true, () => true));
      });
      foot.appendChild(go);
    }
    col.appendChild(foot);
    box.append(head, nav, vl, col);
    root.appendChild(box);
    addMark(box);
  }
  function useTiles(lib, mids, put) {
    if (!lib || !lib.use || !mids.length) return Promise.resolve(false);
    const S = FM.spine, recs = new Array(mids.length), pid0 = FM.startedIn ? FM.startedIn() : null;
    let open = mids.length, fire;
    const gate = new Promise(r => { fire = r; });
    const settle = () => {
      if (--open > 0) return;
      const got = recs.filter(Boolean);
      if (!got.length || !isSimple() || (FM.stillIn && !FM.stillIn(pid0))) { fire(false); return; }
      Promise.resolve().then(() => put(got)).then(v => fire(v !== false), () => fire(false));
    };
    S.reading = (S.reading || 0) + 1;
    const uses = mids.map((mid, i) => {
      let placed = false, p;
      try { p = Promise.resolve(lib.use(mid, { place: rec => { placed = true; recs[i] = rec; settle(); return gate; } })); }
      catch (x) { p = Promise.resolve(false); }
      return p.then(() => { if (!placed) settle(); }, () => { if (!placed) settle(); });
    });
    return Promise.all(uses).then(() => gate).finally(() => { S.reading = Math.max(0, (S.reading || 1) - 1); });
  }
  let tfLn = null, tfT = 0, tfSeen = null, tfN = 0, tfHooked = false;
  const tfUp = () => isSimple() && !!(FM.templateFill && FM.templateFill.isOpen && FM.templateFill.isOpen());
  function tfClear() {
    clearTimeout(tfT); tfT = 0;
    if (tfSeen) { tfSeen.disconnect(); tfSeen = null; }
    const root = document.getElementById('tpl-fill');
    if (root) root.removeEventListener('pointerdown', tfOff, true);
    if (tfLn) { tfLn.textContent = ''; if (tfLn.parentNode) tfLn.parentNode.removeChild(tfLn); }
  }
  function tfOff(e) { if (tfLn && e && e.target && tfLn.contains(e.target)) return; tfClear(); }
  async function tfAfter(p) {
    try { await p; } catch (e) {}
    const S = FM.spine;
    for (let i = 0; i < 400 && S && (S.running || S.reading > 0 || (S.queue && S.queue.length)); i++) await new Promise(r => setTimeout(r, 25));
    if (FM.templateFill && FM.templateFill.refresh) { try { FM.templateFill.refresh(); } catch (e) {} }
  }
  function tfSay(text, opts) {
    if (!tfUp()) return false;
    opts = opts || {};
    if (opts.live || !text) { tfClear(); return false; }
    const root = document.getElementById('tpl-fill'), rail = root && (root.querySelector(':scope > .tfill-slots') || root.querySelector(':scope > .tfill-lanes'));
    if (!root || !rail) return false;
    if (!tfHooked && FM.editor && FM.editor.onChange) { tfHooked = true; FM.editor.onChange(m => { if (m !== 'simple') tfClear(); }); }
    tfClear();
    if (!tfLn) tfLn = el('div', 'sm-fill-say');
    tfLn.dataset.n = String(++tfN);
    tfLn.appendChild(el('span', 'sm-fill-say-t', String(text)));
    const btns = (opts.buttons || []).slice(0, 2);
    if (opts.full && !btns.length) btns.push({ label: ((FM.spineWords && FM.spineWords.lines) || {}).openFull || 'Open in Full', fn: () => { if (FM.editor) return FM.editor.request('full', { hop: true }); } });
    const t0 = performance.now(), armed = () => performance.now() - t0 >= 400;
    btns.forEach(bd => {
      const b = el('button', 'sm-fill-say-b', bd.label); b.type = 'button'; b.setAttribute('aria-disabled', 'true');
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        if (!armed()) { ev.preventDefault(); return; }
        const at = b.getBoundingClientRect();
        tfClear();
        let r = null;
        try { r = bd.fn(at); } catch (e) { r = null; }
        tfAfter(r);
      });
      tfLn.appendChild(b);
    });
    rail.after(tfLn);
    if (btns.length) setTimeout(() => { if (tfLn && tfLn.isConnected) tfLn.querySelectorAll('.sm-fill-say-b').forEach(b => b.setAttribute('aria-disabled', 'false')); }, 400);
    const live = document.getElementById('sm-live');
    if (live) live.textContent = String(text);
    root.addEventListener('pointerdown', tfOff, true);
    if (window.MutationObserver) { tfSeen = new MutationObserver(() => { if (root.classList.contains('hidden')) tfClear(); }); tfSeen.observe(root, { attributes: true, attributeFilter: ['class'] }); }
    const tick = () => { if (tfLn && tfLn.isConnected && (tfLn.matches(':hover') || tfLn.contains(document.activeElement))) { tfT = setTimeout(tick, 1000); return; } tfClear(); };
    tfT = setTimeout(tick, opts.ms > 0 ? opts.ms : (btns.length ? 10000 : 4000));
    return true;
  }
  let pickTap = false;
  function pickSay(text, opts) {
    if (pickTap && subFor && subFor.key === 'effects' && opts && opts.refusal && !opts.live) { subFor = null; segUndrag(); lastSig = ''; FM.simpleTools.sync(); }
    return tfSay(text, opts);
  }
  if (FM.spine) FM.spine.sayOver = pickSay;
  const extrasUp = () => extrasOpen || !!document.querySelector('#add-sheet.open > #add-grid > .addmenu[data-sm="extras"]');
  const aiUp = () => document.body.classList.contains('aic-open');
  const aiOff = () => { notesOff(); if (aiUp() && FM.aiChat && FM.aiChat.hide) FM.aiChat.hide(); };
  const notesOff = () => { if (FM.notepad && FM.notepad.aside) FM.notepad.aside(); };
  const SAY_VARS = ['--sm-say-l', '--sm-say-w', '--sm-say-b'];
  const AI_VARS = ['--sm-ai-l', '--sm-ai-t', '--sm-ai-w', '--sm-ai-b'];
  let aiSeen = null;
  const sayAt = (r, rw) => [r.left + rw, r.width - rw, Math.max(0, innerHeight - r.top)].forEach((x, i) => { x = Math.round(x) + 'px'; if (bar.style.getPropertyValue(SAY_VARS[i]) !== x) bar.style.setProperty(SAY_VARS[i], x); });
  let saySeen = null;
  function sayDock() {
    if (!bar) return;
    const band = document.getElementById('inspector-panel');
    const up = isSimple() && !phone.matches && !aiUp() && panelFor === PROJECT && panelKind === 'export' && !!band;
    bar.classList.toggle('sm-say-up', up);
    if (up) {
      if (!saySeen && window.ResizeObserver) { saySeen = new ResizeObserver(() => sayDock()); saySeen.observe(band); }
      sayAt(band.getBoundingClientRect(), railW());
      return;
    }
    if (saySeen) { saySeen.disconnect(); saySeen = null; }
    if (!(aiUp() && isSimple() && !phone.matches)) SAY_VARS.forEach(p => bar.style.removeProperty(p));
  }
  function aiDock() {
    const c = document.getElementById('ai-chat'), band = document.getElementById('inspector-panel');
    if (!c) return;
    const on = isSimple() && !phone.matches && aiUp() && !!band;
    if (!on) {
      sayDock();
      AI_VARS.forEach(p => c.style.removeProperty(p));
      if (aiSeen) { aiSeen.disconnect(); aiSeen = null; }
      return;
    }
    const r = band.getBoundingClientRect(), rw = railW();
    if (!aiSeen && window.ResizeObserver) { aiSeen = new ResizeObserver(() => aiDock()); aiSeen.observe(band); }
    if (!(r.width - rw > 0 && r.height > 0)) return;
    const v = [Math.round(r.left + rw), Math.round(r.top), Math.round(r.width - rw), Math.max(0, Math.round(innerHeight - r.bottom))];
    AI_VARS.forEach((p, i) => { if (c.style.getPropertyValue(p) !== v[i] + 'px') c.style.setProperty(p, v[i] + 'px'); });
    if (bar) sayAt(r, rw);
  }
  const railW = () => {
    if (phone.matches || !document.body.classList.contains('ed-simple')) return 0;
    const v = parseFloat(getComputedStyle(document.body).getPropertyValue('--sm-rail'));
    return v > 0 ? v : 0;
  };
  const RAIL_IDS = new Set(['ai', 'clips', 'text', 'stickers', 'captions', 'sound', 'overlay', 'look', 'effects', 'background', 'templates']);
  const RAIL_OF_PANEL = { look: 'look', bg: 'background', stickers: 'stickers', text: 'text', media: 'overlay', add: 'clips' };
  function railSync(mode) {
    if (!tools) return;
    const w = railW();
    if (w) tools.setAttribute('aria-orientation', 'vertical'); else tools.removeAttribute('aria-orientation');
    let on = '';
    if (w && mode !== 'project') {
      if (aiUp()) on = 'ai';
      else if (extrasUp()) on = extrasKind === 'templates' ? 'templates' : 'clips';
      else if (panelFor === PROJECT || panelKind === 'stickers') on = RAIL_OF_PANEL[panelKind] || '';
      else if (subFor) on = RAIL_IDS.has(subFor.key) ? subFor.key : (subFor.from && RAIL_IDS.has(subFor.from) ? subFor.from : '');
    }
    tools.querySelectorAll('.sm-tool').forEach(b => b.classList.toggle('sm-on', !!on && b.dataset.tool === on));
  }
  const railGo = (id, run) => (b, e) => {
    if (id !== 'ai' && railW() && FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
    return run(b, e);
  };
  const railOn = () => {
    if (phone.matches || !isSimple()) return false;
    const h = document.documentElement, ui = h.getAttribute('data-ui');
    return (ui === 'cutline' || ui === 'light') && h.hasAttribute('data-theme');
  };
  const FILE_END = /(.)\.(jpe?g|png|gif|webp|hei[cf]|avif|bmp|tiff?|svg|mp4|m4v|mov|webm|mkv|avi|3gpp?|m2?ts|mpe?g|ogv)$/i;
  const PIC_IDS = new Set(['opacity', 'motionBlur', 'smoothSkin', 'crop', 'transform']), SND_IDS = new Set(['quieter', 'soundStyles', 'clearVoice']);
  function kindOf(R, id, l) {
    const w = W(), u = R.units[id], k = u ? u.kind : '';
    const media = !l ? '' : (l.type === 'video' && !l.audioOnly && !(l.sm && l.sm.snd === true)) ? (w.aVideo || 'Video') : l.type === 'image' ? (w.aPhoto || 'Photo') : '';
    const group = R.isMain(id) ? (w.grpClip || 'Clip') : k === 'text' ? (w.text || 'Text') : k === 'captions' ? (w.captions || 'Captions') : k === 'audio' ? (w.sound || 'Sound')
      : k === 'effect' ? (w.grpEffect || 'Effect') : (w.overlay || 'Overlay');
    return { group: group, type: k === 'audio' ? group : (media || group) };
  }
  function itemHead(R, id, delT) {
    const l = FM.layerById(FM.scene, id), kw = kindOf(R, id, l), head = el('div', 'sm-ihead');
    const name = (!l || demoOn()) ? '' : String(l.name || '').replace(FILE_END, '$1').trim(), sec = Math.max(1, Math.round(+(l && l.duration) || 0));
    head.append(el('div', 'sm-ihead-t', (name || kw.type).slice(0, 80)), el('span', 'sm-ihead-s', kw.type + ' · ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')));
    if (delT) head.appendChild(tool(Object.assign({}, delT, { cls: 'sm-tool sm-ddel' })));
    return head;
  }
  function pageGroups(R, id, list, run, open) {
    const w = W(), first = kindOf(R, id, FM.layerById(FM.scene, id)).group, parts = [[]];
    list.forEach(t => { if (t.divider) parts.push([]); else parts[parts.length - 1].push(t); });
    let grid = null, prev = null;
    const hold = list.find(t => t.id === 'hold');
    if (hold && parts[0].length) { parts.forEach((p, i) => { parts[i] = p.filter(t => t !== hold); }); parts[0].push(hold); }
    const mk = list.filter(t => t.id === 'cutout' || t.id === 'mask'), at = mk.length ? parts.map(p => p.some(t => PIC_IDS.has(t.id))).lastIndexOf(true) : -1;
    if (at >= 0) { parts.forEach((p, i) => { parts[i] = p.filter(t => mk.indexOf(t) < 0); }); parts[at].push(...mk); }
    parts.forEach((sec, i) => {
      if (!sec.length) return;
      const name = sec.some(t => PIC_IDS.has(t.id)) ? (w.grpPicture || 'Picture') : sec.some(t => SND_IDS.has(t.id)) ? (w.sound || 'Sound') : i === 0 ? first : '';
      if (!grid || name !== prev) {
        const g = el('div', 'sm-grp'); g.setAttribute('role', 'group');
        if (name) { g.setAttribute('aria-label', name); const h = el('div', 'sm-gl', name); h.setAttribute('aria-hidden', 'true'); g.appendChild(h); }
        grid = el('div', 'sm-tgc'); g.appendChild(grid); run.appendChild(g); prev = name;
      }
      sec.forEach(t => grid.appendChild(pageTool(t, open)));
    });
  }
  const UNDER = new Set(['speed', 'volume', 'opacity', 'transform', 'slide', 'fade', 'sos']);
  function pageKey(ids, mode) {
    if (!railOn()) return null;
    if (!ids.length) return mode === 'sub' && subFor && RAIL_PAGES.has(subFor.key) && !subFor.from && !subFor.of && (subFor.key !== 'effects' || !subFor.id) ? subFor.key : null;
    if (ids.length !== 1) return null;
    if (mode === 'item') return '';
    if (mode !== 'sub' || !subFor || subFor.from) return null;
    if (subFor.key === 'transition') return (subFor.of || subFor.id) === ids[0] ? 'transition' : null;
    if (subFor.key === 'effects') return subFor.id === ids[0] ? 'itemfx' : null;
    return (UNDER.has(subFor.key) || subFor.key === 'soundstyles' || subFor.key === 'itemfx') && !subFor.of && subFor.id === ids[0] ? subFor.key : null;
  }
  function pageTool(t, open) {
    const on = !!open && t.id === open;
    const b = tool(on ? Object.assign({}, t, { key: t.id + ':shut', run: () => FM.simpleTools.back() }) : t);
    if (UNDER.has(t.id)) { b.setAttribute('aria-expanded', on ? 'true' : 'false'); b.classList.toggle('sm-open', on); }
    return b;
  }
  function itemPage(R, one, open) {
    const page = trayFor(R, one), delT = page.find(t => t.id === 'delete');
    tray.appendChild(itemHead(R, one, delT));
    const run = strip(tray);
    const withT = withWords(R, one); if (withT) run.appendChild(withTag(withT));
    pageGroups(R, one, tidy(page.filter(t => t !== delT)), run, open);
    if (open) {
      const name = W()[SUBS[open].word] || open, sec = el('div', 'sm-csec'), h = el('div', 'sm-gl', name), box = el('div', 'sm-crow');
      sec.setAttribute('role', 'group'); sec.setAttribute('aria-label', name); h.setAttribute('aria-hidden', 'true');
      sec.append(h, box); run.appendChild(sec);
      SUBS[open].fill(R, subFor, box);
      underLay(open, box);
      if (pageShown !== open + ':' + one) requestAnimationFrame(() => {
        if (!sec.isConnected) return;
        const r = sec.getBoundingClientRect(), t = tray.getBoundingClientRect(), foot = r.bottom + (parseFloat(getComputedStyle(run).paddingBottom) || 0);
        if (foot > t.bottom) tray.scrollTop += Math.min(foot - t.bottom, r.top - t.top);
      });
    }
    pageShown = open ? open + ':' + one : '';
    edges(run);
  }
  let pageShown = '';
  const OPT_ROWS = new Set(['sound', 'captions']), RAIL_PAGES = new Set(['sound', 'captions', 'overlay', 'effects']);
  function projName() {
    const live = FM.scene && FM.scene.project && FM.scene.project.name;
    if (live) return String(live);
    const pid = FM.storage && FM.storage.openProjectId ? FM.storage.openProjectId() : (FM.projects && FM.projects.currentId ? FM.projects.currentId() : null);
    const list = (FM.projects && FM.projects.list && FM.projects.list()) || [];
    for (let i = 0; i < list.length; i++) if (list[i].id === pid) return String(list[i].name || '');
    return '';
  }
  function projPage(R, k) {
    const name = W()[SUBS[k].word] || k, head = el('div', 'sm-ihead sm-iproj');
    head.append(el('div', 'sm-ihead-t', name), el('span', 'sm-ihead-s', demoOn() ? '' : projName().slice(0, 80)));
    tray.appendChild(head);
    const run = strip(tray);
    if (k === 'effects') lazyRoot = tray;
    try { SUBS[k].fill(R, subFor, run); } finally { lazyRoot = null; }
    if (k === 'overlay') overLay(run);
    else if (k === 'effects') fxPage(run);
    else run.querySelectorAll(':scope > .sm-tool').forEach(b => {
      const box = el('span', 'sm-oi'); box.setAttribute('aria-hidden', 'true');
      b.classList.add('sm-orow'); b.prepend(box);
      b.insertAdjacentHTML('beforeend', svg('chev'));
      b.lastElementChild.classList.add('sm-chev');
    });
    edges(run);
  }
  const whoOf = (R, id) => { const l = FM.layerById(FM.scene, id); return (((!l || demoOn()) ? '' : String(l.name || '').replace(FILE_END, '$1').trim()) || kindOf(R, id, l).type).slice(0, 80); };
  function ownHead(k, title, sub, backLabel) {
    const head = el('div', 'sm-ihead'), bk = backTool('rowBack', 'back:' + k + '/', '');
    bk.setAttribute('aria-label', backLabel);
    head.append(bk, el('div', 'sm-ihead-t', title), el('span', 'sm-ihead-s', sub));
    tray.appendChild(head);
  }
  function stylesPage(R, one) {
    const w = W(), who = whoOf(R, one);
    ownHead('soundstyles', w.soundStyles || 'Sound styles', who, (w.backTo || 'Back to') + ' ' + who + '’s tools');
    const run = strip(tray), grid = el('div', 'sm-stg');
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', w.soundStyles || 'Sound styles');
    run.appendChild(grid);
    SUBS.soundstyles.fill(R, subFor, grid);
    edges(run);
  }
  function trPage(R) {
    const w = W(), S = FM.spine, id = subFor.id, j = S.joinInto ? S.joinInto(R, id) : null, foot = trFoot(id);
    ownHead('transition', w.transition || 'Transition', j ? whoOf(R, j.out) + ' · ' + whoOf(R, j.inc) : whoOf(R, id), w.backClip || 'Back to the clip’s tools');
    const fresh = trKinds(id);
    tray.append(trChips(), trBox); if (foot) tray.appendChild(foot);
    trSettle(fresh);
  }
  function overLay(run) {
    const w = W(), doors = ['photoVideo', 'yourMedia'].map(t => run.querySelector(':scope > [data-tool="' + t + '"]')).filter(Boolean);
    if (doors.length) { const big = el('div', 'sm-bigs'); doors[0].before(big); big.append(...doors); }
    const tiles = Array.from(run.querySelectorAll(':scope > .sm-libtile'));
    run.querySelectorAll(':scope > .sm-div').forEach(d => d.remove());
    if (!tiles.length) return;
    const list = FM.spine.libraryVisuals ? FM.spine.libraryVisuals() : [], by = new Map(list.map(e => [String(e.mid), e])), hide = demoOn();
    const g = el('div', 'sm-grp'), h = el('div', 'sm-gl'), grid = el('div', 'sm-dmg');
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', w.yourMedia || 'Your media'); h.setAttribute('aria-hidden', 'true');
    h.append(el('span', '', w.yourMedia || 'Your media'), el('span', 'sm-gl-n', String(list.length)));
    g.append(h, grid); tiles[0].before(g);
    tiles.forEach(b => {
      const e = by.get(String(b.dataset.tool).slice(6)), im = b.querySelector(':scope > .sm-libtile-img'), pic = el('span', 'sm-libtile-pic');
      if (im) { im.before(pic); pic.appendChild(im); }
      if (e && !hide && e.kind !== 'image' && +e.dur > 0) { const sec = Math.max(1, Math.round(+e.dur)); pic.appendChild(el('span', 'sm-libtile-d', Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'))); }
      const lab = b.querySelector(':scope > .sm-tool-l'); if (lab && !hide) lab.textContent = lab.textContent.replace(FILE_END, '$1');
      grid.appendChild(b);
    });
  }
  function underLay(k, box) {
    const q = s => box.querySelector(s);
    const line = (...n) => { const d = el('div', 'sm-line'); n.forEach(x => { if (x) d.appendChild(x); }); return d; };
    const ends = (rng, lo, hi) => {
      const wrap = el('div', 'sm-slw'), e = el('div', 'sm-ends');
      e.setAttribute('aria-hidden', 'true'); e.append(el('span', '', lo), el('span', '', hi));
      rng.replaceWith(wrap); wrap.append(rng, e);
      return wrap;
    };
    if (k === 'speed') {
      const sp = Array.from(box.querySelectorAll(':scope > .sm-tool[data-tool^="sp"]')), rng = q('.sm-speed-r'), out = q('.sm-speed-out');
      if (sp.length) { const seg = el('div', 'sm-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', W().speed || 'Speed'); sp[0].before(seg); seg.append(...sp); }
      if (rng && out) box.appendChild(line(ends(rng, fmtX(+rng.min), fmtX(+rng.max)), out));
    } else if (k === 'opacity') {
      const rng = q('.sm-opa-r'), val = q('.sm-opa-v');
      if (rng && val) box.appendChild(line(ends(rng, '0%', '100%'), val));
    } else if (k === 'volume') {
      const val = q('.sm-vol-v');
      if (val) { const big = el('div', 'sm-bigv'); box.prepend(big); big.appendChild(val); }
    } else if (k === 'transform') {
      const tl = ['mirror', 'flipv', 'turn', 'centre', 'tfReset', 'fine'].map(t => q(':scope > [data-tool="' + t + '"]')).filter(Boolean), rng = q('.sm-size-r');
      if (tl.length) box.prepend(line(...tl));
      if (rng) box.appendChild(line(q('.sm-size-l'), rng, q('.sm-size-v')));
    } else if (k === 'slide') {
      const film = q('.sm-slide'), out = q('.sm-slide-v'), prev = q('[data-tool="slidePrev"]'), next = q('[data-tool="slideNext"]');
      if (film && out) { const l1 = line(out, prev, next); film.before(l1); }
    } else if (k === 'fade') fadeSteppers(box);
  }
  function panelUp(ids) {
    stkTurn();
    if (aiUp()) return true;
    if (extrasUp()) return true;
    if (!panelFor) return false;
    if (panelFor === PROJECT ? ids.length > 0 : (ids.length !== 1 || ids[0] !== panelFor)) return false;
    if (!phone.matches) return true;
    const s = document.getElementById('inspector-panel');
    return !!(s && s.classList.contains('open'));
  }
  function modeOf(ids) {
    if (panelUp(ids)) return 'panel';
    if (subFor) return 'sub';
    return ids.length ? 'item' : 'project';
  }
  function dropPanel() { lookUndrag(); tfxUndrag(); tfxStop(); panelFor = null; panelKind = null; lastSig = ''; FM.refreshAll(); }
  function panelBackEl() {
    const sel = ['#inspector-panel > .panel-title > .sm-pback', '#inspector .sm-look-tabs > .sm-pback', '#inspector .sm-cap-top > .sm-pback', '#inspector .sm-xcap-hd > .sm-pback', '#inspector .sm-exp-top > .sm-pback', '#inspector .sm-txs-head > .sm-pback', '#inspector .sm-trs-head > .sm-pback', '#inspector .sm-stk > .sm-trc > .sm-pback', '#inspector .sm-mds-head > .sm-pback', '#inspector .sm-tfx .tfx-srow > .sm-pback', '#inspector-panel.open > #insp-grab', '#add-sheet.open button'];
    for (const s of sel) { const n = document.querySelector(s); if (n && n.getClientRects().length) return n; }
    return null;
  }
  function panelFocus() {
    const go = () => { const n = panelBackEl(); if (n) n.focus({ preventScroll: true }); return !!n; };
    if (go()) return;
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (isSimple() && bar && bar.dataset.mode === 'panel' && (!a || a === document.body || !a.isConnected || bar.contains(a))) go();
    });
  }

  FM.simpleTools = {
    timeMoved() {
      if (!bar || !isSimple()) return;
      if (addUp()) addWhereMoved();
      keyNow(); if (subFor) rowMoved(); if (panelKind === 'graph') grMoved(); if (panelKind === 'fine' && fineNow) fineNow(); if (!clipDrag) clipRows.forEach(f => f()); if (panelKind === 'cutout') cuSoon(250); if (panelKind === 'beat' && FM.beat) FM.beat.tick();
      if (exportUp() && !posterT) posterT = setTimeout(posterMoved, 200);
      if (!subFor) {
        const ids = FM.selectionIds ? FM.selectionIds() : [], l = ids.length === 1 ? FM.layerById(FM.scene, ids[0]) : null;
        if (l && lineOn(l) !== splitDrawn) FM.simpleTools.sync();
        return;
      }
      if (subFor.key !== 'caplooks') return;
      const T = capTrackNow(), k = T ? T.id + '/' + (FM.spine.captionLookOf ? FM.spine.captionLookOf(T) : '') : '';
      if (k !== capKeyDrawn) FM.simpleTools.sync();
    },
    sync() {
      if (!mount()) return;
      const ae = document.activeElement;
      if (!isSimple()) {
        home(); if (lookDrag) lookUndrag(); if (subFor || segDrag) { subFor = null; segUndrag(); } if (tplCh) choiceOff(); extrasOpen = false; xa2Sync(false); sosPopSync(false);
        pbackSync(null); barSays('mode', ''); barSays('sub', ''); bar.removeAttribute('data-page'); bar.style.removeProperty('--sm-sheet-b'); sayDock(); hintSync('off'); findSync();
        return;
      }
      place(); stkTurn();
      if (trPlace() || fxPlace()) return;
      if (FM.textEdit && FM.textEdit.isActive() && FM.textEdit.pageAsk) Promise.resolve().then(FM.textEdit.pageAsk);
      linkSync();
      exportScrSync();
      const S = FM.spine, R = (FM.simpleTimeline && FM.simpleTimeline.read && FM.simpleTimeline.read()) || S.read(FM.scene);
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if (tplCh && ids.length) choiceOff();
      if (extrasOpen && (ids.length || (subFor && subFor.key !== 'clips'))) { extrasOpen = false; extrasMark(); if (!ids.length && FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); }
      const selKey = ids.join(',');
      if (selKey !== lastSel) { if (lastSel !== null && FM.simpleTimeline && FM.simpleTimeline.clearSay) FM.simpleTimeline.clearSay(); lastSel = selKey; }
      if (panelFor && (panelFor === PROJECT ? ids.length > 0 : (ids.length !== 1 || ids[0] !== panelFor))) { panelFor = null; panelKind = null; lookUndrag(); tfxUndrag(); tfxStop(); }
      keySync(R, ids);
      const own = subFor && (subFor.of || subFor.id);
      if (subFor && (subFor.sel !== selKey || (own && (ids.length !== 1 || ids[0] !== own || !FM.layerById(FM.scene, subFor.id))))) { subFor = null; segUndrag(); }
      if (subFor && subFor.key === 'transition' && S.joinInto && !S.joinInto(R, subFor.id)) { subFor = null; segUndrag(); }
      if (subFor && subFor.key === 'sos' && !lookOn()) { subFor = null; segUndrag(); }
      findSync();
      const one = ids.length === 1 ? ids[0] : null, l = one && FM.layerById(FM.scene, one);
      const mode = modeOf(ids);
      barSays('mode', mode);
      const pg = pageKey(ids, mode);
      if (pg !== null) { if (bar.dataset.page !== pg) bar.dataset.page = pg; barSays('sub', ''); }
      else { pageShown = ''; bar.removeAttribute('data-page'); barSays('sub', mode === 'sub' ? subFor.key : ''); }
      if (phone.matches && mode === 'panel' && FM.mobile && FM.mobile.sheetLine) bar.style.setProperty('--sm-sheet-b', Math.max(0, innerHeight - FM.mobile.sheetLine()) + 'px');
      else bar.style.removeProperty('--sm-sheet-b');
      sayDock();
      pbackSync(mode);
      const rowTarget = subFor && subFor.id && ROW_KEYS.has(subFor.key) && FM.spine.soundTargetId ? FM.layerById(FM.scene, FM.spine.soundTargetId(R, subFor.id)) : null;
      rowOf = rowTarget ? rowTarget.id : ''; rowWas = rowHere();
      const rowSig = subFor ? [subFor.key, rowWas, subFor.id || '', subFor.from || '', rowTarget ? [rowTarget.fadeIn, rowTarget.fadeInLead, rowTarget.fadeOut, rowTarget.fadeOutTail, JSON.stringify(rowTarget.volume), JSON.stringify(rowTarget.speed), rowTarget.duration, rowTarget.muted].join('|') : '', (l && (subFor.key === 'opacity' || subFor.key === 'transform')) ? JSON.stringify([l.transform, !!l.flipH, !!l.flipV]) : '', subFor.key === 'captions' ? FM.scene.layers.some(isCapTrack) : '', subFor.key === 'caplooks' ? (() => { const T = capTrackNow(); return T ? T.id + '/' + (FM.spine.captionLookOf ? FM.spine.captionLookOf(T) : '') : ''; })() : '', subFor.key === 'yourmedia' ? (demoOn() ? 'demo' : 'shown') : '', (l && subFor.key === 'slide') ? slideSig(l) : '', (l && subFor.key === 'sos') ? JSON.stringify([l.stroke || null, l.shadow || null]) : '', subFor.key === 'transition' ? JSON.stringify((FM.layerById(FM.scene, subFor.id) || {}).trIn || null) : ''].join('#') : '';
      xa2Sync(xa2Open && xa2Can() && mode === 'sub' && !!subFor && subFor.key === 'clips' && !ids.length);
      sosPopSync(sosWant(mode, ids));
      const sig = [ids.join(','), mode, extrasUp(), xa2Open, subFor ? subFor.key + '/' + (subFor.id || '') + '/' + (subFor.from || '') : '', panelFor, panelKind, rowSig, l ? [l.reversed, l.muted, (R.followers[one] || []).length].join('|') : '', trExtras(), FM.spine.muteMode && FM.spine.muteMode(), FM.spine.linkMode && FM.spine.linkMode(), l ? [l.start, l.duration, l.locked, JSON.stringify(l.sm || null), l.type, l.audioOnly, JSON.stringify(l.trIn || null)].join('|') : '', one && R.units[one] ? R.units[one].kind + '/' + (R.units[one].host || '') + '/' + (R.isMain(one) ? 'm' : 'o') : '', R.main.map(e => e.id + (e.seam ? e.seam.kind : '')).join(','), R.trackEnd, segSig(l), (l && !subFor) ? lineOn(l) : '', fxSig(R, l, one), (l && FM.spine.slideState) ? FM.spine.slideState(l) || '' : ''].join('#');
      splitDrawn = (l && !subFor) ? lineOn(l) : null;
      if (sig === lastSig) return;
      let held = null;
      if (typing) {
        if (mode === 'sub' && subFor && subFor.key === (typing.key || 'opacity') && subFor.id === typing.id) held = typing.hold();
        else { const t = typing; typing = null; t.keep(); FM.simpleTools.sync(); return; }
      }
      lastSig = sig;
      railSync(mode);
      const isP = !!(ae && ae.classList && ae.classList.contains('sm-pback'));
      const hadFocus = !!(ae && ((ae !== tray && tray.contains(ae)) || (ae !== tools && tools.contains(ae)) || isP));
      const focusKey = hadFocus ? (isP ? 'pback' : ((ae.dataset && ae.dataset.tool) || '')) : '';
      FM.simpleTools._fill(R, ids, one, S, mode);
      if (hadFocus && mode === 'panel') panelFocus();
      else if (hadFocus) {
        const row = mode === 'project' ? tools : tray;
        const want = /^(rowBack|fxBack|itemBack|pback)$/.test(focusKey) ? backTo : focusKey;
        const n = (want && row.querySelector('[data-tool="' + CSS.escape(want) + '"]')) || (backTo && row.querySelector('[data-tool="' + CSS.escape(backTo) + '"]')) ||
          (mode === 'project' && row.querySelector('[data-tool="clips"]')) || row.querySelector('button, input');
        if (n) n.focus({ preventScroll: true });
        if (n && focusKey === 'fxQ' && fxFind && fxFind.caret) { try { n.setSelectionRange(fxFind.caret[0], fxFind.caret[1]); } catch (_) {} }
      }
      if (held && opaType && subFor && opaType.id === subFor.id && (opaType.key || 'opacity') === subFor.key) opaType.open(held.text);
      backTo = '';
    },
    _fill(R, ids, one, S, mode) {
      fills++;
      segUndrag();
      const old = tray.querySelector(':scope > .sm-runbox > .sm-run'), key = [ids.join(','), mode, subFor ? subFor.key + '/' + (subFor.id || '') : '', panelFor ? panelKind : ''].join('#');
      const keepLeft = (old && key === stripKey) ? old.scrollLeft : 0, keepTop = key === stripKey ? tray.scrollTop : 0;
      const pg = pageKey(ids, mode), page = pg === '' || UNDER.has(pg) ? 'item#' + ids[0] : key;
      if (page !== trayPage) { trayPage = page; if (tray.scrollTop) tray.scrollTop = 0; }
      if (key !== stripKey) { rowN++; fxPin = null; }
      stripKey = key;
      const fq = tray.querySelector('.sm-fx-q'); if (fq && fxFind && document.activeElement === fq) fxFind.caret = [fq.selectionStart, fq.selectionEnd];
      if (runSeen) tray.querySelectorAll('.sm-run').forEach(r => runSeen.unobserve(r));
      tray.textContent = '';
      tray.classList.toggle('sm-tray-len', !!subFor && ROW_KEYS.has(subFor.key) && !bar.hasAttribute('data-page'));
      try { fillTray(R, ids, one, S, mode); fxDeskFoot(); } finally { hintFollows(); hintSync(mode, R); fxMark(); lookMark(); }
      rangesP(tray);
      if (keepLeft > 0) { const run = tray.querySelector(':scope > .sm-runbox > .sm-run'); if (run) { run.scrollLeft = keepLeft; edges(run); } }
      if (keepTop > 0) tray.scrollTop = keepTop;
    },
    openPanel(id) { lookUndrag(); aiOff(); panelFor = id; panelKind = 'more'; lastSig = ''; if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch(); FM.refreshAll(); armSheet(); },
    closePanel() {
      if (!panelFor) return;
      const ae = document.activeElement, fromBack = !!(ae && ae.classList && ae.classList.contains('sm-pback')), to = backTo;
      dropPanel();
      if (fromBack) {
        lastSig = ''; this.sync();
        const q = to ? '[data-tool="' + CSS.escape(to) + '"]' : '', n = q && (tray.querySelector(q) || tools.querySelector(q));
        if (n) n.focus({ preventScroll: true });
      }
    },
    togglePanel(id, e) { return this._toggle('more', id, e); },
    toggleLook(id, e) { return this._toggle('look', PROJECT, e); },
    toggleBackground(e) { return this._toggle('bg', PROJECT, e); },
    toggleStickers(e) { return this._toggle('stickers', PROJECT, e); },
    _toggle(kind, id, e) {
      stkTurn();
      const sheet = document.getElementById('inspector-panel'), phone = FM.mobile && FM.mobile.isPhone ? FM.mobile.isPhone() : false;
      const own = kind === 'more' && !(panelFor === id && panelKind === kind) ? FM.layerById(FM.scene, id) : null;
      if (own && own.locked && !(e && e.anyway)) { FM.spine.explain('locked', id, () => this._toggle(kind, id, { anyway: true })); return; }
      if (!(panelFor === id && panelKind === kind && (!phone || (sheet && sheet.classList.contains('open'))))) return kind === 'look' ? this.openLook(id) : kind === 'bg' ? this.openBackground() : kind === 'stickers' ? this.openStickers() : kind === 'lines' ? this.openLines(id) : this.openPanel(id);
      if (!(e && e.detail >= 2)) { if (kind === 'stickers') backTo = 'stickers'; this.closePanel(); }
    },
    openLook() {
      if (!isSimple() || !mount()) return;
      const no = FM.spine && FM.spine.openRefusal ? FM.spine.openRefusal('look') : '';
      if (no) { if (panelFor === PROJECT && panelKind === 'look') dropPanel(); if (FM.spine.explain) FM.spine.explain(no); return; }
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'look'; lookTab = 'filters'; lookSeen = ''; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openBackground(from) {
      if (!isSimple() || !mount() || !FM.spine || !FM.spine.bgOf) return;
      bgBack = from || '';
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'bg'; bgTab = FM.spine.bgOf().kind; bgTop = 0; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openStickers() {
      if (!isSimple() || !mount() || !FM.stickers) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      const sh = stkShelf(); sh.anew = true; sh.top = 0; sh.hold = ''; sh.last = null; sh.on = new Set(); sh.used = FM.stickers.used(); fxFind = null;
      sh.tiles.forEach(b => { if (b._miss) stkEye(b); });
      panelFor = PROJECT; panelKind = 'stickers'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openExport() {
      if (!isSimple() || !mount() || !(expShort() > 0) || !FM.exportSimple) return false;
      if (!(FM.scene.layers || []).length || !(exportEnd() > 0)) { const w = W(); if (FM.spine && FM.spine.say) FM.spine.say(w.exportEmpty || 'Add a clip first, then export it'); return false; }
      lookUndrag();
      if (exportScreenCan()) return exportScreen(false);
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      aiOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'export'; exportInit(); posterCv = null; posterAt = NaN; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
      return true;
    },
    exportOpen: () => exportUp() || !!expScr,
    exportScreen: () => expScr,
    turning() { if (isSimple() && expSheetUp()) expTurned = Date.now(); if (isSimple() && trSheetUp()) trTurned = Date.now(); },
    projectPanel() { stkTurn(); return isSimple() && panelFor === PROJECT && (panelKind === 'look' || panelKind === 'bg' || panelKind === 'stickers' || panelKind === 'export' || panelKind === 'text' || panelKind === 'media' || panelKind === 'fxs') && !((FM.selectionIds ? FM.selectionIds() : []).length); },
    openMedia() {
      if (!isSimple() || !mount()) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'media'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openAdd() {
      if (!xa2DeskCan() || !mount()) return false;
      if (addUp()) { this.back(); return false; }
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'add'; addPick = []; addWhere = 'end'; lastSig = '';
      FM.refreshAll(); armSheet();
      return true;
    },
    addOpen: () => addUp() && !!document.querySelector('#inspector > .sm-xa2d'),
    openText() {
      if (!isSimple() || !mount()) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      choiceOff();
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      panelFor = PROJECT; panelKind = 'text'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    drawPanel(root, layer, title) {
      stkTurn();
      if (root && isSimple() && panelKind === 'stickers' && stk && panelFor === (layer ? layer.id : PROJECT)) { lookUndrag(); if (title) title.textContent = ''; stkSheet(root); return true; }
      if (root && !layer && isSimple() && extrasOpen) return drawExtras(root, title);
      if (root && layer && isSimple() && panelKind === 'lines' && panelFor === layer.id) return this._drawLines(root, layer, title);
      if (root && layer && isSimple() && panelKind === 'tfx' && panelFor === layer.id && tfxCan(layer.id)) { if (title) title.textContent = ''; tfxSheet(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'trans' && panelFor === layer.id && trJoin(trCut)) { if (title) title.textContent = ''; transSheet(root); return true; }
      if (root && layer && isSimple() && (panelKind === 'motionBlur' || panelKind === 'smoothSkin') && panelFor === layer.id) {
        lookUndrag(); if (title) title.textContent = '';
        if (!strengthPanel(root, layer, panelKind)) { const id = layer.id, k = panelKind; Promise.resolve().then(() => { if (panelKind === k && panelFor === id) FM.simpleTools.back(); }); }
        return true;
      }
      if (root && layer && isSimple() && panelKind === 'cutout' && panelFor === layer.id) { lookUndrag(); if (title) title.textContent = ''; cutPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'follow' && panelFor === layer.id) { lookUndrag(); if (title) title.textContent = ''; followPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'light' && panelFor === layer.id) { lookUndrag(); if (title) title.textContent = ''; lightPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'mask' && panelFor === layer.id) { lookUndrag(); if (title) title.textContent = ''; maskPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'fine' && panelFor === layer.id && FM.spine.canTransform(layer)) { segUndrag(); lookUndrag(); if (title) title.textContent = ''; finePanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'match' && panelFor === layer.id) { lookUndrag(); if (title) title.textContent = ''; matchPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'beat' && panelFor === layer.id && FM.beat) { lookUndrag(); if (title) title.textContent = ''; beatPanel(root, layer); return true; }
      if (root && layer && isSimple() && panelKind === 'graph' && panelFor === layer.id) {
        lookUndrag(); if (title) title.textContent = '';
        if (!graphPanel(root, layer)) { const id = layer.id; Promise.resolve().then(() => { if (panelKind === 'graph' && panelFor === id) { gr.own = ''; FM.simpleTools.back(); } }); }
        return true;
      }
      if (root && isSimple() && panelKind === 'fxs' && fxSheetOn() && (layer ? panelFor === layer.id : panelFor === PROJECT)) { if (title) title.textContent = ''; fxSheet(root, layer || null); return true; }
      if (root && layer && isSimple() && panelKind === 'fx' && panelFor === layer.id) {
        lookUndrag(); if (title) title.textContent = '';
        if (!fxPanel(root, layer)) { const id = layer.id; Promise.resolve().then(() => { if (panelKind === 'fx' && panelFor === id) FM.simpleTools.back(); }); }
        return true;
      }
      if (root && !layer && isSimple() && panelFor === PROJECT && panelKind === 'export') { if (title) title.textContent = ''; exportPanel(root); return true; }
      if (root && !layer && isSimple() && panelFor === PROJECT && panelKind === 'text') { if (title) title.textContent = ''; textSheet(root); return true; }
      if (root && !layer && isSimple() && panelFor === PROJECT && panelKind === 'media') { if (title) title.textContent = ''; mediaSheet(root); return true; }
      if (root && !layer && xa2DeskCan() && panelFor === PROJECT && panelKind === 'add') { if (title) title.textContent = ''; addPanel(root); return true; }
      if (root && !layer && isSimple() && panelFor === PROJECT && panelKind === 'bg') {
        lookUndrag();
        if (title) title.textContent = '';
        bgPanel(root);
        if (bgTop) root.scrollTop = bgTop;
        const ae = document.activeElement, f = lookFocus && (!ae || ae === document.body || !ae.isConnected) ? root.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]') : null;
        if (f) f.focus({ preventScroll: true });
        return true;
      }
      if (!root || layer || !isSimple() || panelKind !== 'look' || panelFor !== PROJECT) return false;
      lookUndrag();
      if (title) title.textContent = '';
      const view = PROJECT + '/' + lookTab, same = view === lookSeen;
      lookSeen = view;
      if (!same) { lookLeft = 0; lookTop = 0; lookPin = null; }
      lookPanel(root, FM.spine.lookLayer ? FM.spine.lookLayer() : null); lookShown = lookSig();
      rangesP(root);
      if (same) {
        const st = root.querySelector('.sm-look-strip');
        if (st && lookLeft) st.scrollLeft = lookLeft;
        if (lookTop) root.scrollTop = lookTop;
      }
      const ae = document.activeElement;
      if (lookFocus && (!ae || ae === document.body || !ae.isConnected)) {
        const f = root.querySelector('[data-look="' + CSS.escape(lookFocus) + '"]');
        if (f) f.focus({ preventScroll: true });
      }
      return true;
    },
    projectPanelStale() { return this.projectPanel() && ((panelKind === 'bg' && bgSeen !== bgSig()) || (panelKind === 'look' && lookShown !== lookSig()) || (panelKind === 'fxs' && !!fxShelf && fxShelf.seen !== fxAsText(PROJECT))); },
    keyItem: () => keyL, keyHolder: () => keyH, keyMarks: keyMarks,
    panelKind: () => panelKind,
    lookTab: () => lookTab,
    toggleLines(id, e) { return this._toggle('lines', id, e); },
    openLines(id) { lookUndrag(); aiOff(); panelFor = id; panelKind = 'lines'; linesSeen = ''; lastSig = ''; if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch(); FM.refreshAll(); armSheet(); },
    _drawLines(root, layer, title) {
      if (!(layer.type === 'text' && Array.isArray(layer.captions))) return false;
      if (title) title.textContent = '';
      const same = layer.id === linesSeen;
      linesSeen = layer.id;
      if (!same) { linesTop = 0; capFieldCue = null; capScrollTo = null; capFocusKey = null; }
      if (capDesk()) capPage(root, layer); else linesPanel(root, layer);
      linesScrollKeep(root);
      if (same && linesTop) root.scrollTop = linesTop;
      if (capScrollTo) { if (capScrollTo.isConnected) capScrollTo.scrollIntoView({ block: 'nearest' }); capScrollTo = null; }
      return true;
    },
    typeTitle(id, opts) {
      const l = FM.layerById(FM.scene, id); if (!l || !FM.textEdit) return;
      if (lookOn() && !Array.isArray(l.captions)) {
        if (FM.playing && FM.pause) FM.pause();
        if (lineOn(l) !== 'in' && FM.scrubTime) FM.scrubTime((+l.start || 0) + (+l.duration || 0) / 2);
      }
      FM.textEdit.start(id, panelFor === id && panelKind === 'more' ? Object.assign({ anyway: true }, opts) : opts);
    },
    titlePage(id) {
      const p = document.getElementById('inspector-panel'), ids = FM.selectionIds ? FM.selectionIds() : [];
      if (!p || !railOn() || ids.length !== 1 || ids[0] !== id || aiUp() || extrasUp()) return null;
      const r = p.getBoundingClientRect(), c = getComputedStyle(p), t = p.querySelector('.panel-title'), h = t && t.getClientRects().length ? t.getBoundingClientRect() : null;
      const left = r.left + (parseFloat(c.paddingLeft) || 0), top = h ? h.bottom : r.top, right = r.right - (parseFloat(c.borderRightWidth) || 0);
      return right - left >= 240 && r.bottom - top >= 160 ? { left: left, top: top, width: right - left, height: r.bottom - top } : null;
    },
    looksGrid: looksGrid,
    inPlaceFor(L) {
      if (!L || !capDesk() || panelKind !== 'lines' || panelFor !== L.id || !document.querySelector('#inspector > .sm-xcap')) return null;
      const id = L.id;
      return {
        redraw: () => { if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh(); },
        live: () => capDesk() && panelKind === 'lines' && panelFor === id
      };
    },
    openSub(key, id, from, of) {
      if (!SUBS[key] || !isSimple() || !mount()) return;
      if (key === 'transition' && lookOn() && phone.matches && trJoin(id)) { this.openTrans(id, of); return; }
      segUndrag();
      if (panelFor) dropPanel();
      aiOff();
      subFor = { key: key, id: id || null, from: from || null, of: of || null, sel: (FM.selectionIds ? FM.selectionIds() : []).join(',') };
      lastSig = ''; this.sync();
    },
    toggleRail(key, e) {
      const lit = railW() > 0 && (key === 'ai' ? aiUp() : key === 'templates' ? extrasUp() && extrasKind === 'templates' : key === 'text' ? panelKind === 'text' && panelFor === PROJECT
        : key === 'effects' ? (panelKind === 'fxs' && panelFor === PROJECT) || !!(subFor && subFor.key === 'effects' && !subFor.id) : !!subFor && subFor.key === key && !subFor.from && !panelFor);
      if (lit) { if (!(e && e.detail >= 2)) this.back(); return; }
      if (key === 'ai') this.openAi(); else if (key === 'templates') this.openTemplates(); else if (key === 'effects') this.openEffects(null);
      else if (key === 'text' && FM.newLook && FM.newLook.on && FM.newLook.on()) this.openText();
      else this.openSub(key);
    },
    openRow(kind, id, from, of) { this.openSub(kind, id, from, of); },
    openEffects(id, keep) {
      const want = id || null, sheet = document.getElementById('inspector-panel');
      if (!keep && panelKind === 'fxs' && panelFor === (want || PROJECT) && sheet && sheet.classList.contains('open')) { this.closePanel(); return; }
      if (!keep && subFor && subFor.key === 'effects' && subFor.id === want) { this.closeEffects(); return; }
      const no = !want && isSimple() && FM.spine && FM.spine.openRefusal ? FM.spine.openRefusal('effects') : '';
      if (no) { if (FM.spine.explain) FM.spine.explain(no); return; }
      if (fxSheetOn()) { this.openFxSheet(want || PROJECT, keep); return; }
      fxStart(want || PROJECT, keep);
      this.openSub('effects', want);
    },
    closeEffects() { if (!subFor || (subFor.key !== 'effects' && subFor.key !== 'itemfx')) return; subFor = null; lastSig = ''; this.sync(); },
    openItemEffects(id, keep) {
      if (!id || !isSimple()) return;
      if (tfxCan(id)) {
        const sheet = document.getElementById('inspector-panel');
        if (panelFor === id && panelKind === 'tfx' && (!phone.matches || (sheet && sheet.classList.contains('open')))) { this.closePanel(); return; }
        this.openTfx(id, keep); return;
      }
      const sheet = document.getElementById('inspector-panel');
      if (!keep && panelKind === 'fxs' && panelFor === id && sheet && sheet.classList.contains('open')) { this.closePanel(); return; }
      if (!keep && subFor && subFor.key === 'itemfx' && subFor.id === id) { this.closeEffects(); return; }
      if (fxSheetOn()) { this.openFxSheet(id, keep); return; }
      fxStart(id, keep);
      this.openSub('itemfx', id);
    },
    openTfx(id, keep) {
      if (!id || !isSimple() || !mount() || !tfxCan(id)) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      panelFor = id; panelKind = 'tfx'; if (!keep) { tfxTab = 'style'; tfxKeep = null; } lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openMask(id) { this.openOnClip('mask', id); },
    openOnClip(kind, id, again) {
      const l = FM.scene ? FM.layerById(FM.scene, id) : null; if (!isSimple() || !mount() || !FM.spine || !ON_CLIP[kind] || !ON_CLIP[kind].can(l)) return;
      lookUndrag(); aiOff(); if (ON_CLIP[kind].open && !again && (panelKind !== kind || panelFor !== id)) ON_CLIP[kind].open(id);
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      if (!lineOn(l) && FM.scrubTime) FM.scrubTime((+l.start || 0) + (+l.duration || 0) / 2);
      panelFor = id; panelKind = kind; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    marksFor: kind => (isSimple() && panelKind === kind && ON_CLIP[kind] && panelFor && (!phone.matches || document.body.classList.contains('insp-open')) ? panelFor : null),
    followNow: l => foBox(l),
    marksTry(id, op, kind) { const on = ON_CLIP[kind]; if (on && on.hand) on.hand(id, op, false); else clipTry(id, op, kind); },
    marksLand(id, op, kind) { const on = ON_CLIP[kind]; if (on.hand) return on.hand(id, op, true); clipUndrag(); return Promise.resolve(on.step(id, op)).then(ok => { if (!ok) clipRows.forEach(f => f()); return ok; }); },
    openFine(id) {
      const S = FM.spine, l = FM.scene ? FM.layerById(FM.scene, id) : null; if (!isSimple() || !mount() || !S || !S.fineOf || !S.canTransform(l)) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      if (!lineOn(l) && FM.scrubTime) FM.scrubTime((+l.start || 0) + (+l.duration || 0) / 2);
      panelFor = id; panelKind = 'fine'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openStrength(which, id) {
      const S = FM.spine, l = FM.scene ? FM.layerById(FM.scene, id) : null; if (!l || !S) return;
      if (S.fxToggleOn(l, which)) { this.openOnClip(which, id); return; }
      Promise.resolve(S.cmd.fxToggle(id, which, true)).then(ok => { const ids = FM.selectionIds ? FM.selectionIds() : []; if (ok && isSimple() && !panelFor && !subFor && ids.length === 1 && ids[0] === id) this.openOnClip(which, id); });
    },
    openMatch(id) {
      if (!isSimple() || !mount() || !FM.spine || !FM.spine.matchRefs || !(FM.spine.matchRefs(FM.spine.read(FM.scene), id).length || FM.spine.matchOf(FM.layerById(FM.scene, id)))) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      panelFor = id; panelKind = 'match'; lastSig = ''; matchAt = { id: '', left: 0 };
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openBeat(id) {
      const u = FM.spine && FM.scene ? FM.spine.read(FM.scene).units[id] : null; if (!isSimple() || !mount() || !FM.beat || !u || u.kind !== 'audio') return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      panelFor = id; panelKind = 'beat'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openGraph(id) {
      const l = FM.layerById(FM.scene, id), H = isSimple() && mount() ? grHolder(l) : null; if (!H || !FM.spine.keyParts(H).length) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      panelFor = id; panelKind = 'graph'; lastSig = ''; lookFocus = ''; grWant = null; gr = { id: id, part: null, own: '' };
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    openFxSheet(own, keep) {
      if (!fxSheetOn() || !mount()) return;
      lookUndrag(); aiOff(); choiceOff();
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      extrasSheetOff();
      fxStart(own, keep);
      if (!keep && fxShelf) { fxShelf.top = 0; fxShelf.hold = ''; fxShelf.last = null; fxShelf.anew = true; }
      panelFor = own; panelKind = 'fxs'; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if (own === PROJECT) { if (ids.length && FM.selectLayer) FM.selectLayer(null); } else if ((ids.length !== 1 || ids[0] !== own) && FM.selectLayer) FM.selectLayer(own);
      FM.refreshAll(); armSheet();
    },
    openFx(id, ref, list) {
      const S = FM.spine, L = isSimple() && mount() && S && S.fxFind ? FM.layerById(FM.scene, id) : null;
      if (!L || !S.fxFind(L, ref)) return;
      lookUndrag(); aiOff();
      const own = list === true ? (fxSel ? fxSel.own : id) : list || null; if (fxSel) fxSel.tried = false;
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasOpen) { extrasOpen = false; extrasMark(); }
      panelFor = id; panelKind = 'fx'; fxAt = { id: id, ref: ref, list: own }; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== id) && FM.selectLayer) FM.selectLayer(id);
      FM.refreshAll(); armSheet();
    },
    openTrans(id, of) {
      if (!isSimple() || !mount() || !lookOn() || !phone.matches || !trJoin(id)) return;
      lookUndrag(); aiOff();
      if (subFor) { subFor = null; segUndrag(); }
      const own = of || id, ids = FM.selectionIds ? FM.selectionIds() : [];
      if ((ids.length !== 1 || ids[0] !== own) && FM.selectLayer) FM.selectLayer(own);
      if (trBox) trBox._cut = '';
      panelFor = own; panelKind = 'trans'; trCut = id; lastSig = '';
      if (FM.mobile && FM.mobile.unlatch) FM.mobile.unlatch();
      FM.refreshAll(); armSheet();
    },
    fxPick: () => subFor && (subFor.key === 'effects' || subFor.key === 'itemfx') ? { id: subFor.id, sel: subFor.sel, on: subFor.key === 'itemfx' } : null,
    back() {
      if (!mount() || !isSimple()) return;
      const ids = FM.selectionIds ? FM.selectionIds() : [];
      if (modeOf(ids) === 'panel') {
        if (aiUp()) {
          if (FM.aiChat && FM.aiChat.hide) FM.aiChat.hide();
          backTo = ''; lastSig = ''; this.sync();
          const n = bar.dataset.mode === 'project' ? tools.querySelector('[data-tool="ai"]') : tray.querySelector('button, input'); if (n) n.focus({ preventScroll: true });
          return;
        }
        if (extrasUp()) { backTo = (subFor && subFor.key === 'clips' && (xa2Can() || xa2DeskCan())) ? 'add' : extrasKind === 'templates' ? 'templates' : 'extras'; this.closeExtras(); return; }
        if (panelKind === 'export') { backTo = ''; this.closePanel(); const x = exportBtn(); if (x) x.focus({ preventScroll: true }); return; }
        if (panelKind === 'graph') {
          grWant = null; if (gr.own) { lookFocus = grTile(); gr.own = ''; grAgain(); return; }
          backTo = ''; this.closePanel(); const b = graphBtn(); if (b) b.focus({ preventScroll: true }); return;
        }
        if (panelKind === 'fine') { const own = panelFor; backTo = ''; this.closePanel(); this.openRow('transform', own); const run = tray.querySelector('.sm-run'), n = tray.querySelector('[data-tool="fine"]'); if (run) run.scrollLeft = run.scrollWidth; if (n) n.focus({ preventScroll: true }); return; }
        if (panelKind === 'media') { backTo = ''; this.closePanel(); this.openSub('overlay'); const n = tray.querySelector('[data-tool="yourMedia"]'); if (n) n.focus({ preventScroll: true }); return; }
        if (panelKind === 'add') { backTo = ''; this.closePanel(); this.openSub('clips'); const n = tray.querySelector('[data-tool="add"]'); if (n) n.focus({ preventScroll: true }); return; }
        if (panelKind === 'fx' && fxAt && fxAt.list) {
          const own = fxAt.list; if (own === PROJECT || FM.layerById(FM.scene, own)) {
            backTo = ''; if (fxSheetOn() && !tfxCan(own)) { this.openFxSheet(own, true); return; }
            this.closePanel(); if (own === PROJECT && FM.selectLayer) FM.selectLayer(null);
            if (own === PROJECT || fxSeg(own)) this.openEffects(own === PROJECT ? null : own, true); else this.openItemEffects(own, true); return;
          }
        }
        if ((panelKind === 'fxs' || (panelKind === 'stickers' && phone.matches)) && fxFindEnd()) return;
        if (panelKind === 'bg' && bgBack) {
          const own = bgBack; bgBack = '';
          if (ON_CLIP.cutout.can(FM.layerById(FM.scene, own))) { backTo = ''; this.closePanel(); this.openOnClip('cutout', own, true); const n = document.querySelector('#inspector [data-look="co-bg"]'); if (n) n.focus({ preventScroll: true }); return; }
        }
        backTo = panelKind === 'stickers' ? 'stickers' : panelKind === 'fxs' ? (panelFor === PROJECT ? 'effects' : fxSeg(panelFor) ? 'change' : 'addfx') : panelKind === 'fx' ? 'fxset' : panelKind === 'mask' || panelKind === 'light' || panelKind === 'follow' || panelKind === 'cutout' ? panelKind : panelKind === 'motionBlur' || panelKind === 'smoothSkin' ? panelKind : panelKind === 'match' ? 'match' : panelKind === 'beat' ? 'beat' : panelKind === 'trans' ? 'transition' : panelKind === 'look' ? 'look' : panelKind === 'bg' ? 'background' : panelKind === 'text' ? 'text' : panelKind === 'lines' ? 'editlines' : panelKind === 'tfx' ? 'addfx' : panelKind === 'more' ? (tray.querySelector('[data-tool="style"]') ? 'style' : 'capstyle') : '';
        this.closePanel(); return;
      }
      if (xa2Open) { xa2Shut(); return; }
      if (sosShut()) return;
      if (fxFindShut()) return;
      if (subFor) {
        backTo = SUBS[subFor.key].opener(subFor);
        subFor = subFor.from ? { key: subFor.from, id: subFor.id, from: null, of: subFor.of || null, sel: subFor.sel } : null;
        segUndrag(); lastSig = ''; this.sync(); return;
      }
      if (ids.length && FM.selectLayer) { backTo = ''; FM.selectLayer(null); }
    },
    escape() {
      if (!isSimple() || !mount()) return false;
      const ids = FM.selectionIds ? FM.selectionIds() : [], m = modeOf(ids);
      if (m === 'panel' && !phone.matches && panelKind === 'more' && !extrasUp()) {
        const I = FM.inspector;
        if ((I && I.currentView && I.currentView() !== 'home') || FM._mtEasing || FM._volEasing || FM._spdEasing || FM._opaEasing || FM._fxEasing || FM._cropEasing) return false;
      }
      if (m !== 'sub' && !(m === 'panel' && !phone.matches)) return false;
      if (m === 'sub' && railOn() && findText()) { const run = tray.querySelector('.sm-fx-run'); if (run) { fxType(run, ''); return true; } }
      if (m === 'panel' && panelKind === 'stickers' && fxFindEnd()) return true;
      this.back();
      return true;
    },
    mode: () => (bar && bar.dataset.mode) || '',
    subFor: () => subFor && { key: subFor.key, id: subFor.id, from: subFor.from, of: subFor.of || null },
    openAi() {
      if (!isSimple() || !mount() || !FM.aiChat || !FM.aiChat.show) return false;
      const ro = FM.spine && FM.spine.roReason ? FM.spine.roReason() : '';
      if (ro) { if (FM.spine.explain) FM.spine.explain(ro); else if (FM.spine.say) FM.spine.say(ro); return false; }
      if (subFor) { subFor = null; segUndrag(); }
      if (extrasUp()) this.closeExtras();
      if (panelFor) dropPanel();
      const a = document.activeElement;
      if (a && a !== document.body && a.blur && (bar.contains(a) || a.tagName === 'BUTTON')) a.blur();
      FM.aiChat.show();
      aiDock();
      lastSig = ''; this.sync();
      return aiUp();
    },
    aiUp: () => aiUp(),
    openExtras(kind, tab, keep) {
      if (!isSimple() || !mount()) return false;
      aiOff();
      const k = kind === 'templates' ? 'templates' : 'extras';
      if (subFor && ((k === 'templates' && !keep) || subFor.key !== 'clips')) { subFor = null; segUndrag(); }
      if (FM.selectionIds && FM.selectionIds().length && FM.selectLayer) FM.selectLayer(null);
      choiceOff(); tplHold = 0; tplSeq++;
      if (xa2Open) { xa2Open = false; xa2Off(); }
      extrasKind = k; extrasTab = typeof tab === 'string' ? tab : null;
      if (phone.matches) {
        if (!FM.mobile || !FM.mobile.openAdd || !FM.addMenu || !FM.addMenu.render) return false;
        FM.mobile.openAdd();
        const sheet = document.getElementById('add-sheet'), grid = document.getElementById('add-grid');
        if (!sheet || !grid || !sheet.classList.contains('open')) return false;
        FM.addMenu.render(grid, { variant: 'sheet', tabs: extrasTabs(k), tab: extrasTab, onAfterAdd: () => { if (tplHold) return; if (FM.mobile && FM.mobile.closeAdd) FM.mobile.closeAdd(); } });
        extrasTab = null;
        const am = grid.querySelector(':scope > .addmenu'); if (am) { am.dataset.sm = 'extras'; am.dataset.smKind = k; }
        lastSig = ''; this.sync();
        armSheet();
        return true;
      }
      extrasOpen = true; extrasMark();
      if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
      lastSig = ''; this.sync();
      armSheet();
      return true;
    },
    openTemplates() { return this.openExtras('templates'); },
    closeExtras() {
      choiceOff(); tplHold = 0;
      extrasSheetOff();
      if (!extrasOpen) return;
      extrasOpen = false; extrasMark();
      if (FM.inspector && FM.inspector.refresh) FM.inspector.refresh();
      lastSig = ''; this.sync();
    },
    extrasOpen: extrasUp,
    xa2Open: () => !!(xa2Open && xa2Box && xa2Box.isConnected),
    rowFor: () => subFor && ROW_KEYS.has(subFor.key) ? { kind: subFor.key, id: subFor.id, from: subFor.from } : null,
    panelFor: () => panelFor,
    sheetHeld(id) { stkTurn(); return isSimple() && panelFor !== id; },
    bandIdle(layer) { stkTurn(); return isSimple() && !(layer && panelFor === layer.id) && !(!layer && (extrasOpen || panelFor === PROJECT)); },
    bandWords: bandWords,
    _reset() { stk = null; if (stkIo) { stkIo.disconnect(); stkIo = null; } lookUndrag(); segUndrag(); sosShut(); keyReset(); panelFor = null; panelKind = null; lookTab = 'filters'; lookSeen = ''; lookLeft = 0; lookTop = 0; lookFocus = ''; sheetArmAt = -1e9; shutArmAt = -1e9; sheetPressAt = -1e9; lastPress = null; clearTimeout(sheetOff); sheetListen(false); linesSeen = ''; linesTop = 0; subFor = null; backTo = ''; choiceOff(); tplHold = 0; tplSeq++; extrasOpen = false; extrasKind = 'extras'; extrasSheetOff(); pbackSync(null); hintSync('off'); tfClear(); lastSig = ''; stripKey = ''; posterCv = null; posterAt = NaN; },
    ICON: ICON
  };
})(window.FM);
