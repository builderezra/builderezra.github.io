window.FM = window.FM || {};
(function (FM) {
  'use strict';

  var LS_KEY = 'fm.anthropic.key';
  var mem = null;
  try { var stored = localStorage.getItem(LS_KEY); if (stored) mem = stored; } catch (e) {}

  function looksValid(k) { return typeof k === 'string' && /^sk-ant-/.test(k.trim()) && k.trim().length > 20; }

  FM.aiKey = {
    get: function () { return mem; },
    has: function () { return !!mem; },
    looksValid: looksValid,
    set: function (key, remember) {
      mem = (typeof key === 'string') ? key.trim() : null;
      try {
        if (mem && remember) localStorage.setItem(LS_KEY, mem);
        else localStorage.removeItem(LS_KEY);
      } catch (e) {}
      return mem;
    },
    remembered: function () { try { return !!localStorage.getItem(LS_KEY); } catch (e) { return false; } },
    forget: function () {
      mem = null; try { localStorage.removeItem(LS_KEY); } catch (e) {}
      try { if (FM.aiAgent) FM.aiAgent.stop(); if (FM.ai && FM.ai.cancel) FM.ai.cancel(); } catch (e) {}
    },
    masked: function () { if (!mem) return ''; var k = mem.trim(); return k.length <= 12 ? 'sk-ant-…' : (k.slice(0, 7) + '…' + k.slice(-4)); },
  };
})(window.FM);
