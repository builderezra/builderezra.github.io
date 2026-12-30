window.FM = window.FM || {};
(function (FM) {
  'use strict';

  function fin(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function rectOf(x) { return (x && typeof x.getBoundingClientRect === 'function') ? x.getBoundingClientRect() : x; }
  function metrics() {
    const vv = window.visualViewport;
    const layoutH = Math.max(0, fin(window.innerHeight, 0));
    const layoutW = Math.max(0, fin(window.innerWidth, 0));
    const visualH = Math.max(0, Math.min(fin(vv && vv.height, layoutH), layoutH));
    const visualW = Math.max(0, Math.min(fin(vv && vv.width, layoutW), layoutW));
    const offsetTop = Math.max(0, Math.min(fin(vv && vv.offsetTop, 0), layoutH - visualH));
    const offsetLeft = Math.max(0, Math.min(fin(vv && vv.offsetLeft, 0), layoutW - visualW));
    const below = Math.max(0, layoutH - visualH - offsetTop);
    return {
      layoutW: layoutW, layoutH: layoutH, visualW: visualW, visualH: visualH,
      offsetTop: offsetTop, offsetLeft: offsetLeft,
      top: offsetTop, bottom: offsetTop + visualH,
      left: offsetLeft, right: offsetLeft + visualW,
      fixedTop: offsetTop, fixedBottom: below,
      hidden: Math.max(0, layoutH - visualH),
      scale: fin(vv && vv.scale, 1) || 1,
      has: !!vv
    };
  }
  function toScreen(layoutY, m) { return layoutY - (m || metrics()).offsetTop; }
  function toLayout(screenY, m) { return screenY + (m || metrics()).offsetTop; }
  function isVisible(el, m) {
    const r = rectOf(el); if (!r) return false;
    m = m || metrics();
    return r.bottom > m.top && r.top < m.bottom;
  }
  function padTop(box, aboveH, m) {
    const r = rectOf(box); if (!r) return 0;
    m = m || metrics();
    return Math.max(0, m.top + (aboveH || 0) - r.top);
  }
  function padBottom(box, belowH, m) {
    const r = rectOf(box); if (!r) return 0;
    m = m || metrics();
    return Math.max(0, r.bottom - (m.bottom - (belowH || 0)));
  }
  function unscroll() {
    if (window.scrollY || window.scrollX) { try { window.scrollTo(0, 0); } catch (_) {} }
  }
  function watch(fn) {
    const vv = window.visualViewport;
    window.addEventListener('resize', fn);
    window.addEventListener('orientationchange', fn);
    if (vv) { vv.addEventListener('resize', fn); vv.addEventListener('scroll', fn); }
    return function () {
      window.removeEventListener('resize', fn);
      window.removeEventListener('orientationchange', fn);
      if (vv) { vv.removeEventListener('resize', fn); vv.removeEventListener('scroll', fn); }
    };
  }

  FM.screen = {
    metrics: metrics,
    toScreen: toScreen, toLayout: toLayout, isVisible: isVisible,
    padTop: padTop, padBottom: padBottom,
    unscroll: unscroll, watch: watch
  };
})(window.FM);
