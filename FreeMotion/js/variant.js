window.FM = window.FM || {};
(function (FM) {
  'use strict';
  const KEY = 'fm.variantLog';
  const PER_NAME = 50;
  const forced = Object.create(null);
  function readLog() {
    try {
      const l = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(l) ? l.filter(function (e) { return e && typeof e.name === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function writeLog(entry) {
    try {
      const log = readLog();
      log.push(entry);
      let same = 0;
      for (let i = log.length - 1; i >= 0; i--) {
        if (log[i].name !== entry.name) continue;
        if (++same > PER_NAME) log.splice(i, 1);
      }
      localStorage.setItem(KEY, JSON.stringify(log));
    } catch (e) { }
  }
  function variant(name, list) {
    if (!list || !list.length) return undefined;
    let pick;
    if (Object.prototype.hasOwnProperty.call(forced, name) && list.indexOf(forced[name]) >= 0) pick = forced[name];
    else pick = list[Math.min(list.length - 1, Math.floor(Math.random() * list.length))];
    variant.last[name] = pick;
    writeLog({ name: String(name), pick: pick, t: Date.now() });
    return pick;
  }
  variant.last = {};
  variant.force = function (name, pick) {
    if (pick === null || pick === undefined) delete forced[name];
    else forced[name] = pick;
  };
  variant.log = readLog;
  variant.KEY = KEY;
  variant.PER_NAME = PER_NAME;
  FM.variant = variant;
})(window.FM);
