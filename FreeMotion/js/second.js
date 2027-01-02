(function () {
  const FAMILIES = [
    ['cam', '.cam-tab'], ['mt', '.mt-mode'], ['fill', '.fill-tab'], ['grad', '.grad-type'], ['bs', '.bs-sw'], ['align', '.te-tx2-seg > button'], ['pen', '.n-td-brush'],
    ['rub', '.n-td-erase'], ['point', ':is(.n-td-curve, .n-td-corner, .n-tm-smooth, .n-tm-corner, .pts-seg > .pep-btn)'], ['mirror', '.n-td-mir'], ['touch', '.n-sg'],
    ['crop', '.n-tc-sh > button'], ['make', '.xa-kind'], ['loop', '#vb-loop'], ['snap', ':is(#vb-snap, #btn-snap)'], ['onion', '#vb-onion'], ['guides', '#vb-guides'],
    ['camera', '#vb-camera'], ['opts', '#btn-opts'], ['parent', ':is(#btn-parent, #m-dup)'], ['gear', '.cs-gear'], ['all', '.tfx-tab.all'], ['ratio', ':is(.hm-aspect, .aspect-chip)'],
    ['rad', '.shp-box.shp-rad'], ['ix', '.set-ixrow'], ['msx', ':is(.msx-rl, .msx-chip)'], ['afx', '.afxb-rail-btn']
  ];
  const STAY = 700;
  let timer = 0;
  document.addEventListener('click', function (e) {
    const root = document.documentElement, t = e.target;
    if (!root.hasAttribute('data-ui') || !t || !t.closest) return;
    const f = FAMILIES.find(function (x) { return t.closest(x[1]); });
    if (!f) return;
    root.setAttribute('data-sec', f[0]);
    clearTimeout(timer); timer = setTimeout(function () { root.removeAttribute('data-sec'); }, STAY);
  }, true);
})();
