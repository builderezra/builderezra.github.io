window.FM = window.FM || {};
(function (FM) {
  'use strict';

  let scrim = null, card = null, titleEl = null, msgEl = null, input = null, okBtn = null, cancelBtn = null;
  let line = null, area = null;
  let pending = null;
  let returnFocus = null;
  let downOnScrim = false;
  function el(tag, cls, id) { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; return e; }

  function build() {
    scrim = el('div', 'hidden', 'fm-ask');
    card = el('div', 'fm-ask-card');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'fm-ask-title');
    card.setAttribute('aria-describedby', 'fm-ask-msg');
    titleEl = el('div', 'fm-ask-title', 'fm-ask-title');
    msgEl = el('div', 'fm-ask-msg', 'fm-ask-msg');
    input = line = el('input', 'fm-ask-input');
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('enterkeyhint', 'done');
    area = el('textarea', 'fm-ask-input fm-ask-area hidden');
    area.rows = 4;
    area.spellcheck = true;
    const actions = el('div', 'fm-ask-actions');
    cancelBtn = el('button', 'fm-ask-cancel'); cancelBtn.type = 'button';
    okBtn = el('button', 'fm-ask-ok'); okBtn.type = 'button';
    actions.appendChild(cancelBtn); actions.appendChild(okBtn);
    card.appendChild(titleEl); card.appendChild(msgEl); card.appendChild(line); card.appendChild(area); card.appendChild(actions);
    scrim.appendChild(card);
    document.body.appendChild(scrim);

    cancelBtn.addEventListener('click', () => finish(pending ? pending.cancelValue : null));
    okBtn.addEventListener('click', () => finish(answer()));
    scrim.addEventListener('pointerdown', e => { downOnScrim = e.target === scrim; });
    scrim.addEventListener('click', e => { if (e.target === scrim && downOnScrim) finish(null); downOnScrim = false; });
  }

  function answer() { return pending && pending.withInput ? input.value : true; }
  function onKey(e) {
    if (!pending) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); finish(null); return; }
    if (e.key === 'Enter') {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.target === area && !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      finish(e.target === cancelBtn ? pending.cancelValue : answer());
      return;
    }
    if (e.key === 'Tab') {
      const stops = [pending.withInput ? input : null, cancelBtn.classList.contains('hidden') ? null : cancelBtn, okBtn].filter(Boolean);
      const i = stops.indexOf(document.activeElement);
      e.preventDefault();
      stops[(i + (e.shiftKey ? stops.length - 1 : 1) + stops.length) % stops.length].focus();
    }
  }

  function finish(value) {
    if (!pending) return;
    const p = pending; pending = null;
    scrim.classList.add('hidden');
    window.removeEventListener('keydown', onKey, true);
    const back = returnFocus; returnFocus = null;
    if (back && back.isConnected && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch (e) {} }
    p.resolve(value);
  }

  FM.ask = function ask(opts) {
    opts = opts || {};
    if (!scrim) build();
    if (pending) finish(null);
    const withInput = !!opts.input;
    const multi = withInput && !!opts.input.multiline;
    titleEl.textContent = opts.title || '';
    titleEl.classList.toggle('hidden', !opts.title);
    if (FM.lineInto) FM.lineInto(msgEl, opts.message || ''); else msgEl.textContent = opts.message || '';
    msgEl.classList.toggle('hidden', !opts.message);
    line.classList.toggle('hidden', !withInput || multi);
    area.classList.toggle('hidden', !multi);
    input = multi ? area : line;
    input.value = withInput && opts.input.value != null ? String(opts.input.value) : '';
    input.placeholder = withInput && opts.input.placeholder ? String(opts.input.placeholder) : '';
    if (withInput && !multi && opts.input.inputmode) line.setAttribute('inputmode', String(opts.input.inputmode)); else line.removeAttribute('inputmode');
    input.setAttribute('aria-label', opts.message || opts.title || 'Name');
    cancelBtn.textContent = opts.cancel || 'Cancel';
    cancelBtn.classList.toggle('hidden', !!opts.single);
    okBtn.textContent = opts.ok || 'OK';
    okBtn.classList.toggle('danger', !!opts.danger);
    okBtn.classList.toggle('accent', !opts.danger && !opts.plain);
    card.setAttribute('role', withInput ? 'dialog' : 'alertdialog');
    const home = document.getElementById('home-screen');
    const onLightHome = !!home && !home.classList.contains('hidden')
                     && document.documentElement.getAttribute('data-home') === 'light';
    scrim.classList.toggle('fm-ask-light', onLightHome);
    scrim.classList.toggle('fm-ask-has-input', withInput);
    returnFocus = document.activeElement;
    scrim.classList.remove('hidden');
    window.addEventListener('keydown', onKey, true);
    if (withInput) { input.focus(); try { input.select(); } catch (e) {} try { input.setSelectionRange(0, input.value.length); } catch (e) {} }
    else okBtn.focus();
    return new Promise(resolve => { pending = { resolve, withInput, cancelValue: opts.cancelValue === undefined ? null : opts.cancelValue }; });
  };
  FM.ask.isOpen = () => !!pending;
})(window.FM);
